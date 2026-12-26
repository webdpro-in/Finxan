//! Linked spreadsheets. finxan reads them and never writes to them.
//! The page can't name a file or an address: the person picks one in a system window or in their browser,
//! and only this file remembers which one it was.
use crate::net;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use calamine::{open_workbook_auto_from_rs, Data, Reader};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::io::{Cursor, Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant, UNIX_EPOCH};

type Res<T> = Result<T, String>;
const MAX_BYTES: usize = 25 * 1024 * 1024;
const MAX_ROWS: usize = 1000;
const MAX_COLS: usize = 60;
const SHEET_MIME: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const TOO_BIG: &str = "That file is larger than 25 MB. Save the sheet you need as a smaller file.";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Link {
    File { path: PathBuf },
    Google { id: String, name: String, mime: String },
    Microsoft { id: String, name: String, url: String },
}

#[derive(Serialize, Debug)]
pub struct Sheet {
    pub name: String,
    pub rows: Vec<Vec<String>>,
}
#[derive(Serialize, Debug)]
pub struct Book {
    pub kind: &'static str,
    pub name: String,
    pub modified: String,
    pub sheets: Vec<Sheet>,
}

// ---- Which spreadsheet belongs to which workspace ----

fn links_file(dir: &Path) -> PathBuf {
    dir.join("sheet-links.json")
}
fn links(dir: &Path) -> BTreeMap<String, Link> {
    std::fs::read_to_string(links_file(dir)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}
fn keep(dir: &Path, all: &BTreeMap<String, Link>) -> Res<()> {
    let part = dir.join("sheet-links.part");
    let text = serde_json::to_string(all).map_err(|_| "Could not save the link".to_string())?;
    std::fs::write(&part, text).and_then(|_| std::fs::rename(&part, links_file(dir))).map_err(|_| "Could not save the link".to_string())
}
pub fn set_link(dir: &Path, workspace: &str, link: Link) -> Res<()> {
    let mut all = links(dir);
    all.insert(workspace.into(), link);
    keep(dir, &all)
}
pub fn link(dir: &Path, workspace: &str) -> Res<Link> {
    links(dir).remove(workspace).ok_or_else(|| "No spreadsheet is connected".to_string())
}
pub fn unlink(dir: &Path, workspace: &str) -> Res<()> {
    let mut all = links(dir);
    if all.remove(workspace).is_some() {
        keep(dir, &all)?;
    }
    for kind in ["google", "microsoft"] {
        net::delete_token(&format!("sheet:{kind}:{workspace}"))?;
    }
    Ok(())
}

// ---- Reading ----

/// Excel keeps about 15 digits. Rounding to that gives the number the person sees, not 0.30000000000000004.
fn number(v: f64) -> String {
    if !v.is_finite() {
        return String::new();
    }
    let r: f64 = format!("{v:.14e}").parse().unwrap_or(v);
    r.to_string()
}
fn cell(d: &Data) -> String {
    match d {
        Data::Float(v) => number(*v),
        Data::Int(v) => v.to_string(),
        Data::String(s) => s.trim().chars().take(200).collect(),
        Data::DateTimeIso(s) => s.chars().take(10).collect(),
        Data::DateTime(t) => t.as_datetime().map(|d| d.date().to_string()).unwrap_or_default(),
        Data::Bool(b) => b.to_string(),
        // An Excel error such as #REF! must never be read as a number.
        Data::Error(e) => format!("#{e:?}"),
        _ => String::new(),
    }
}
fn csv(text: &str) -> Vec<Vec<String>> {
    let (mut rows, mut row, mut cur, mut quoted) = (vec![], vec![], String::new(), false);
    let mut it = text.trim_start_matches('\u{feff}').chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '"' if quoted && it.peek() == Some(&'"') => {
                cur.push('"');
                it.next();
            }
            '"' => quoted = !quoted,
            ',' if !quoted => row.push(std::mem::take(&mut cur).trim().to_string()),
            '\n' if !quoted => {
                row.push(std::mem::take(&mut cur).trim().to_string());
                rows.push(std::mem::take(&mut row));
            }
            _ => cur.push(c),
        }
    }
    if !cur.is_empty() || !row.is_empty() {
        row.push(cur.trim().to_string());
        rows.push(row);
    }
    for r in &mut rows {
        r.truncate(MAX_COLS);
    }
    rows.truncate(MAX_ROWS);
    rows
}
pub fn parse(name: &str, bytes: Vec<u8>) -> Res<Vec<Sheet>> {
    if name.to_lowercase().ends_with(".csv") {
        return Ok(vec![Sheet { name: "Sheet1".into(), rows: csv(&String::from_utf8_lossy(&bytes)) }]);
    }
    let bad = |_| "finxan couldn't read that file. If it has a password, remove it, or save it again as .xlsx.".to_string();
    let mut book = open_workbook_auto_from_rs(Cursor::new(bytes)).map_err(bad)?;
    let names = book.sheet_names().to_vec();
    let mut out = vec![];
    for name in names.into_iter().take(40) {
        let Ok(range) = book.worksheet_range(&name) else { continue };
        // Cells keep their real position, so a link to C7 still means C7 when the first rows are empty.
        let Some((last_row, last_col)) = range.end() else {
            out.push(Sheet { name, rows: vec![] });
            continue;
        };
        let rows = (0..=last_row.min(MAX_ROWS as u32 - 1)).map(|r| (0..=last_col.min(MAX_COLS as u32 - 1)).map(|c| range.get_value((r, c)).map(cell).unwrap_or_default()).collect()).collect();
        out.push(Sheet { name, rows });
    }
    if out.is_empty() { Err("That file has no sheets finxan can read".into()) } else { Ok(out) }
}

fn file_name(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}
fn file_modified(path: &Path) -> Res<String> {
    let gone = |_| format!("{} isn't where it was. If you moved or renamed it, choose it again.", file_name(path));
    let t = std::fs::metadata(path).map_err(gone)?.modified().map_err(|_| "Could not check the file".to_string())?;
    Ok(t.duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or_default().to_string())
}

pub async fn modified(dir: &Path, workspace: &str) -> Res<String> {
    match link(dir, workspace)? {
        Link::File { path } => file_modified(&path),
        Link::Google { id, .. } => cloud("google")?.google_info(&cloud("google")?.token(workspace).await?, &id).await.map(|i| i.2),
        Link::Microsoft { id, .. } => cloud("microsoft")?.microsoft_info(&cloud("microsoft")?.token(workspace).await?, &id).await.map(|i| i.2),
    }
}
pub async fn read(dir: &Path, workspace: &str) -> Res<Book> {
    match link(dir, workspace)? {
        Link::File { path } => {
            let modified = file_modified(&path)?;
            let name = file_name(&path);
            if std::fs::metadata(&path).map(|m| m.len() as usize > MAX_BYTES).unwrap_or(false) {
                return Err(TOO_BIG.into());
            }
            let bytes = std::fs::read(&path).map_err(|_| format!("finxan couldn't open {name}. Check that it's downloaded to this computer and that finxan may read that folder."))?;
            Ok(Book { kind: "file", sheets: parse(&name, bytes)?, name, modified })
        }
        Link::Google { id, .. } => {
            let c = cloud("google")?;
            let token = c.token(workspace).await?;
            let (name, mime, modified) = c.google_info(&token, &id).await?;
            Ok(Book { kind: "google", sheets: parse("book.xlsx", c.google_bytes(&token, &id, &mime).await?)?, name, modified })
        }
        Link::Microsoft { id, .. } => {
            let c = cloud("microsoft")?;
            let token = c.token(workspace).await?;
            let (name, _, modified) = c.microsoft_info(&token, &id).await?;
            let sheets = parse(&name, c.microsoft_bytes(&token, &id).await?)?;
            Ok(Book { kind: "microsoft", sheets, name, modified })
        }
    }
}
/// What to hand to the system so the sheet opens where the person edits it.
pub fn target(dir: &Path, workspace: &str) -> Res<std::ffi::OsString> {
    Ok(match link(dir, workspace)? {
        Link::File { path } => path.into_os_string(),
        Link::Google { id, mime, .. } if mime == GOOGLE_SHEET => format!("https://docs.google.com/spreadsheets/d/{id}/edit").into(),
        Link::Google { id, .. } => format!("https://drive.google.com/file/d/{id}/view").into(),
        Link::Microsoft { url, .. } => microsoft_page(&url)?.into(),
    })
}
fn microsoft_page(url: &str) -> Res<String> {
    let u = reqwest::Url::parse(url).map_err(|_| "Microsoft gave an address finxan can't open".to_string())?;
    let host = u.host_str().unwrap_or_default();
    let known = ["sharepoint.com", "live.com", "onedrive.com", "office.com", "1drv.ms", "cloud.microsoft"].iter().any(|h| host == *h || host.ends_with(&format!(".{h}")));
    if u.scheme() == "https" && known { Ok(u.into()) } else { Err("Microsoft gave an address finxan can't open".into()) }
}

// ---- Google and Microsoft sign-in ----

const GOOGLE_SHEET: &str = "application/vnd.google-apps.spreadsheet";

/// Public app IDs, set when finxan is built. They are not secrets, and there is no secret to leak.
struct Cloud {
    google: bool,
    id: String,
    auth: String,
    token: String,
    api: String,
}
pub fn ready(kind: &str) -> bool {
    cloud(kind).is_ok()
}
fn cloud(kind: &str) -> Res<Cloud> {
    let (google, id) = match kind {
        "google" => (true, option_env!("FINXAN_GOOGLE_CLIENT_ID")),
        "microsoft" => (false, option_env!("FINXAN_MICROSOFT_CLIENT_ID")),
        _ => return Err("Unknown spreadsheet service".into()),
    };
    let id = id.filter(|s| !s.is_empty()).ok_or("This build of finxan can't sign in to that service yet")?.to_string();
    Ok(if google {
        Cloud { google, id, auth: "https://accounts.google.com/o/oauth2/v2/auth".into(), token: "https://oauth2.googleapis.com/token".into(), api: "https://www.googleapis.com/drive/v3".into() }
    } else {
        let root = "https://login.microsoftonline.com/common/oauth2/v2.0";
        Cloud { google, id, auth: format!("{root}/authorize"), token: format!("{root}/token"), api: "https://graph.microsoft.com/v1.0".into() }
    })
}

/// A new sign-in, or Cancel, ends the one that is waiting.
static TURN: AtomicU64 = AtomicU64::new(0);
pub fn cancel() {
    TURN.fetch_add(1, Ordering::SeqCst);
}
fn random() -> Res<String> {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).map_err(|_| "Could not start a secure sign-in".to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(b))
}
fn safe_id(id: &str) -> Res<()> {
    if !id.is_empty() && id.len() < 200 && id.chars().all(|c| c.is_ascii_alphanumeric() || "-_!.".contains(c)) { Ok(()) } else { Err("That file could not be identified".into()) }
}

/// Waits for the browser to come back to this computer with the answer. Anything without the right `state` is ignored.
fn wait(listener: &TcpListener, state: &str, turn: u64, limit: Duration) -> Res<BTreeMap<String, String>> {
    listener.set_nonblocking(true).map_err(|_| "Could not start the sign-in".to_string())?;
    let end = Instant::now() + limit;
    while Instant::now() < end {
        if TURN.load(Ordering::SeqCst) != turn {
            return Err("Sign-in cancelled".into());
        }
        let Ok((mut s, _)) = listener.accept() else {
            std::thread::sleep(Duration::from_millis(100));
            continue;
        };
        let _ = s.set_nonblocking(false);
        let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
        let mut buf = [0u8; 16384];
        let n = s.read(&mut buf).unwrap_or(0);
        let line = String::from_utf8_lossy(&buf[..n]).lines().next().unwrap_or_default().to_string();
        let path = line.split(' ').nth(1).unwrap_or("/");
        let q: BTreeMap<String, String> = reqwest::Url::parse(&format!("http://127.0.0.1{path}")).map(|u| u.query_pairs().into_owned().collect()).unwrap_or_default();
        let mine = q.get("state").is_some_and(|s| s == state);
        let body = if mine { "<!doctype html><meta charset=utf-8><title>finxan</title><body style='font:18px system-ui;padding:15vh 10vw'><h1>You can go back to finxan</h1><p>This tab can be closed.</p>" } else { "" };
        let _ = write!(s, "HTTP/1.1 {}\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", if mine { "200 OK" } else { "404 Not Found" }, body.len());
        if mine {
            return Ok(q);
        }
    }
    Err("The sign-in took too long. Try again.".into())
}

#[derive(Serialize, Debug)]
pub struct Choice {
    pub id: String,
    pub name: String,
    pub modified: String,
}

impl Cloud {
    fn sign_in_url(&self, redirect: &str, state: &str, verifier: &str) -> Res<String> {
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier));
        let mut u = reqwest::Url::parse(&self.auth).map_err(|_| "Could not start the sign-in".to_string())?;
        u.query_pairs_mut().extend_pairs([("client_id", self.id.as_str()), ("redirect_uri", redirect), ("response_type", "code"), ("state", state), ("code_challenge", &challenge), ("code_challenge_method", "S256")]);
        if self.google {
            // Google shows its own file chooser, and finxan gets access to the chosen file only.
            u.query_pairs_mut().extend_pairs([("scope", "https://www.googleapis.com/auth/drive.file"), ("access_type", "offline"), ("prompt", "consent"), ("trigger_onepick", "true"), ("mimetypes", &format!("{GOOGLE_SHEET},{SHEET_MIME}"))]);
        } else {
            u.query_pairs_mut().extend_pairs([("scope", "offline_access Files.Read"), ("prompt", "select_account")]);
        }
        Ok(u.into())
    }
    async fn exchange(&self, form: &[(&str, &str)]) -> Res<Value> {
        let r = net::send(net::client(30)?.post(&self.token).form(form)).await?;
        if r.status == 200 { Ok(r.body) } else { Err("The sign-in didn't finish, or access was removed. Connect the spreadsheet again.".into()) }
    }
    /// Returns the picked file id for Google. Microsoft has no chooser, so it returns None and a list follows.
    async fn sign_in(&self, workspace: &str, open: impl FnOnce(&str) -> Res<()>, limit: Duration) -> Res<Option<String>> {
        let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1;
        let listener = TcpListener::bind("127.0.0.1:0").map_err(|_| "Could not start the sign-in".to_string())?;
        let port = listener.local_addr().map_err(|_| "Could not start the sign-in".to_string())?.port();
        let redirect = format!("http://{}:{port}", if self.google { "127.0.0.1" } else { "localhost" });
        let (state, verifier) = (random()?, random()?);
        open(&self.sign_in_url(&redirect, &state, &verifier)?)?;
        let q = tauri::async_runtime::spawn_blocking(move || wait(&listener, &state, turn, limit)).await.map_err(|_| "The sign-in stopped".to_string())??;
        if q.contains_key("error") {
            return Err("Access wasn't given, so nothing was connected".into());
        }
        let code = q.get("code").ok_or("The sign-in didn't finish. Try again.")?;
        let picked = q.get("picked_file_ids").and_then(|v| v.split(',').next()).filter(|v| !v.is_empty()).map(str::to_string);
        if self.google {
            safe_id(picked.as_deref().ok_or("No sheet was chosen, so nothing was connected")?)?;
        }
        let body = self.exchange(&[("client_id", &self.id), ("grant_type", "authorization_code"), ("code", code), ("redirect_uri", &redirect), ("code_verifier", &verifier)]).await?;
        let refresh = body["refresh_token"].as_str().ok_or("The service didn't allow finxan to stay connected. Try again.")?;
        net::set_token(&self.key(workspace), refresh)?;
        Ok(picked)
    }
    fn key(&self, workspace: &str) -> String {
        format!("sheet:{}:{workspace}", if self.google { "google" } else { "microsoft" })
    }
    async fn token(&self, workspace: &str) -> Res<String> {
        let old = net::token(&self.key(workspace))?;
        let mut form = vec![("client_id", self.id.as_str()), ("grant_type", "refresh_token"), ("refresh_token", old.as_str())];
        if !self.google {
            form.push(("scope", "offline_access Files.Read"));
        }
        let body = self.exchange(&form).await?;
        // Microsoft replaces the refresh token each time.
        if let Some(new) = body["refresh_token"].as_str().filter(|n| *n != old) {
            net::set_token(&self.key(workspace), new)?;
        }
        body["access_token"].as_str().map(str::to_string).ok_or_else(|| "The service didn't give access. Connect the spreadsheet again.".into())
    }
    async fn json(&self, token: &str, path: &str) -> Res<Value> {
        let r = net::send(net::client(30)?.get(format!("{}{path}", self.api)).bearer_auth(token)).await?;
        match r.status {
            200 => Ok(r.body),
            401 | 403 => Err("finxan no longer has access to that sheet. Connect it again.".into()),
            404 => Err("That sheet can't be found. It may have been deleted or moved.".into()),
            429 => Err("The service is busy. finxan will try again shortly.".into()),
            s => Err(format!("The service answered with an error ({s}). Try again later.")),
        }
    }
    async fn google_info(&self, token: &str, id: &str) -> Res<(String, String, String)> {
        safe_id(id)?;
        let v = self.json(token, &format!("/files/{id}?fields=name,mimeType,modifiedTime&supportsAllDrives=true")).await?;
        Ok((text(&v["name"]), text(&v["mimeType"]), text(&v["modifiedTime"])))
    }
    async fn google_bytes(&self, token: &str, id: &str, mime: &str) -> Res<Vec<u8>> {
        let mut u = reqwest::Url::parse(&format!("{}/files/{id}{}", self.api, if mime == GOOGLE_SHEET { "/export" } else { "" })).map_err(|_| "That sheet can't be found".to_string())?;
        if mime == GOOGLE_SHEET { u.query_pairs_mut().append_pair("mimeType", SHEET_MIME) } else { u.query_pairs_mut().append_pair("alt", "media").append_pair("supportsAllDrives", "true") };
        download(net::client(60)?.get(u).bearer_auth(token)).await?.map_err(|_| "Google didn't send the sheet. Try again.".into())
    }
    async fn microsoft_info(&self, token: &str, id: &str) -> Res<(String, String, String)> {
        safe_id(id)?;
        let v = self.json(token, &format!("/me/drive/items/{id}?$select=name,webUrl,lastModifiedDateTime")).await?;
        Ok((text(&v["name"]), text(&v["webUrl"]), text(&v["lastModifiedDateTime"])))
    }
    async fn microsoft_files(&self, token: &str) -> Res<Vec<Choice>> {
        let v = self.json(token, "/me/drive/root/search(q='.xlsx')?$select=id,name,lastModifiedDateTime&$top=100").await?;
        let mut list: Vec<Choice> = v["value"].as_array().into_iter().flatten().map(|f| Choice { id: text(&f["id"]), name: text(&f["name"]), modified: text(&f["lastModifiedDateTime"]) }).filter(|f| f.name.to_lowercase().ends_with(".xlsx") && safe_id(&f.id).is_ok()).collect();
        list.sort_by(|a, b| b.modified.cmp(&a.modified));
        Ok(list)
    }
    async fn microsoft_bytes(&self, token: &str, id: &str) -> Res<Vec<u8>> {
        let lost = "Microsoft didn't send the file. Try again.".to_string();
        match download(net::client(60)?.get(format!("{}/me/drive/items/{id}/content", self.api)).bearer_auth(token)).await? {
            Ok(bytes) => Ok(bytes),
            // The file itself lives at a one-time address. The access token is not sent there.
            Err(Some(next)) if next.starts_with("https://") || cfg!(test) => download(net::client(60)?.get(next)).await?.map_err(|_| lost),
            Err(_) => Err(lost),
        }
    }
}
fn text(v: &Value) -> String {
    v.as_str().unwrap_or_default().chars().take(2000).collect()
}
/// The bytes, or the address the service redirected to.
async fn download(req: reqwest::RequestBuilder) -> Res<Result<Vec<u8>, Option<String>>> {
    let mut r = req.send().await.map_err(|_| "Could not reach the service. Check your internet connection.".to_string())?;
    if r.status().is_redirection() {
        return Ok(Err(r.headers().get("location").and_then(|v| v.to_str().ok()).map(str::to_string)));
    }
    if !r.status().is_success() {
        return Ok(Err(None));
    }
    let mut out = vec![];
    while let Some(part) = r.chunk().await.map_err(|_| "The download stopped. Try again.".to_string())? {
        out.extend_from_slice(&part);
        if out.len() > MAX_BYTES {
            return Err(TOO_BIG.into());
        }
    }
    Ok(Ok(out))
}

/// Signs in. Google links the chosen sheet at once; Microsoft returns the person's Excel files to choose from.
pub async fn connect(dir: &Path, workspace: &str, kind: &str, open: impl FnOnce(&str) -> Res<()>) -> Res<Vec<Choice>> {
    let c = cloud(kind)?;
    let picked = c.sign_in(workspace, open, Duration::from_secs(300)).await?;
    let token = c.token(workspace).await?;
    if let Some(id) = picked.filter(|_| c.google) {
        let (name, mime, _) = c.google_info(&token, &id).await?;
        set_link(dir, workspace, Link::Google { id, name, mime })?;
        return Ok(vec![]);
    }
    c.microsoft_files(&token).await
}
pub async fn choose(dir: &Path, workspace: &str, id: &str) -> Res<()> {
    let c = cloud("microsoft")?;
    let (name, url, _) = c.microsoft_info(&c.token(workspace).await?, id).await?;
    set_link(dir, workspace, Link::Microsoft { id: id.into(), name, url })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("finxan-sheet-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn numbers_read_as_excel_shows_them() {
        assert_eq!(number(0.1 + 0.2), "0.3");
        assert_eq!(number(6000000.0), "6000000");
        assert_eq!(number(1234567.89), "1234567.89");
        assert_eq!(number(1e15), "1000000000000000");
        assert_eq!(number(f64::NAN), "");
        assert!(cell(&Data::Error(calamine::CellErrorType::Ref)).starts_with('#'));
    }

    #[test]
    fn a_real_excel_file_keeps_cell_positions() {
        let sheets = parse("budget.xlsx", include_bytes!("../tests/budget.xlsx").to_vec()).unwrap();
        assert_eq!(sheets[0].name, "Budget");
        assert_eq!(sheets[0].rows[2][1], "Cash in bank");
        assert_eq!(sheets[0].rows[2][2], "6000000");
        assert_eq!(sheets[0].rows[4][2], "800000.55");
        assert_eq!(sheets[0].rows[5][2], "2026-01-31");
        assert!(parse("x.xlsx", b"not a workbook".to_vec()).is_err());
    }

    #[test]
    fn csv_quotes_and_line_ends() {
        assert_eq!(csv("a,\"b,\"\"c\"\"\"\r\n1,2"), vec![vec!["a", "b,\"c\""], vec!["1", "2"]]);
    }

    #[test]
    fn a_file_link_follows_changes_and_can_be_removed() {
        let dir = temp("file");
        let file = dir.join("n.csv");
        std::fs::write(&file, "Cash,5").unwrap();
        set_link(&dir, "w1", Link::File { path: file.clone() }).unwrap();
        let get = || tauri::async_runtime::block_on(read(&dir, "w1"));
        assert_eq!(get().unwrap().sheets[0].rows[0][1], "5");
        std::fs::write(&file, "Cash,9").unwrap();
        assert_eq!(get().unwrap().sheets[0].rows[0][1], "9");
        assert!(tauri::async_runtime::block_on(read(&dir, "w2")).is_err(), "another workspace has no access");
        std::fs::remove_file(&file).unwrap();
        assert!(get().unwrap_err().contains("choose it again"));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn only_microsoft_pages_open() {
        assert!(microsoft_page("https://contoso-my.sharepoint.com/x").is_ok());
        for bad in ["http://onedrive.live.com/x", "https://evil.test/sharepoint.com", "https://notsharepoint.com/", "file:///etc/passwd"] {
            assert!(microsoft_page(bad).is_err(), "{bad}");
        }
    }

    /// A stand-in for Google and Microsoft on this computer, which records every request.
    fn stand_in() -> (String, Arc<Mutex<Vec<String>>>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let root = format!("http://{}", l.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(vec![]));
        let (log, me) = (seen.clone(), root.clone());
        std::thread::spawn(move || {
            for s in l.incoming() {
                let mut s = s.unwrap();
                let _ = s.set_read_timeout(Some(Duration::from_millis(150)));
                let (mut got, mut buf) = (vec![], [0u8; 8192]);
                while let Ok(n) = s.read(&mut buf) {
                    if n == 0 { break }
                    got.extend_from_slice(&buf[..n]);
                    let t = String::from_utf8_lossy(&got).to_lowercase();
                    if let Some(h) = t.find("\r\n\r\n") {
                        let need = t.lines().find_map(|l| l.strip_prefix("content-length: ")).and_then(|v| v.trim().parse::<usize>().ok()).unwrap_or(0);
                        if got.len() >= h + 4 + need { break }
                    }
                }
                let req = String::from_utf8_lossy(&got).into_owned();
                let path = req.split(' ').nth(1).unwrap_or("").to_string();
                log.lock().unwrap().push(req);
                let book = include_bytes!("../tests/budget.xlsx").to_vec();
                let (code, extra, body): (&str, String, Vec<u8>) = if path.starts_with("/token") {
                    ("200 OK", String::new(), br#"{"access_token":"ACCESS","refresh_token":"REFRESH2"}"#.to_vec())
                } else if path.contains("/content") {
                    ("302 Found", format!("Location: {me}/blob\r\n"), vec![])
                } else if path.contains("/export") || path == "/blob" {
                    ("200 OK", String::new(), book)
                } else if path.contains("search") {
                    ("200 OK", String::new(), br#"{"value":[{"id":"A1","name":"Old.xlsx","lastModifiedDateTime":"2025-01-01"},{"id":"B2","name":"New.xlsx","lastModifiedDateTime":"2026-01-01"},{"id":"C3","name":"notes.txt","lastModifiedDateTime":"2026-02-01"}]}"#.to_vec())
                } else {
                    ("200 OK", String::new(), br#"{"name":"Budget","mimeType":"application/vnd.google-apps.spreadsheet","modifiedTime":"t1","webUrl":"https://onedrive.live.com/x","lastModifiedDateTime":"t2"}"#.to_vec())
                };
                let _ = write!(s, "HTTP/1.1 {code}\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n", body.len());
                let _ = s.write_all(&body);
            }
        });
        (root, seen)
    }
    /// Plays the browser: answers the sign-in address the way the real service would.
    fn browser(answer: &'static str) -> impl FnOnce(&str) -> Res<()> {
        move |url: &str| {
            let u = reqwest::Url::parse(url).unwrap();
            let q: BTreeMap<String, String> = u.query_pairs().into_owned().collect();
            assert_eq!(q["code_challenge_method"], "S256");
            let to = q["redirect_uri"].replace("localhost", "127.0.0.1").replace("http://", "");
            let state = q["state"].clone();
            std::thread::spawn(move || {
                for s in ["forged".to_string(), state] {
                    let mut c = std::net::TcpStream::connect(&to).unwrap();
                    write!(c, "GET /?state={s}&{answer} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
                    let _ = c.read_to_string(&mut String::new());
                }
            });
            Ok(())
        }
    }

    #[test]
    fn sign_in_reads_one_google_sheet_and_a_microsoft_file() {
        let (root, seen) = stand_in();
        let make = |google| Cloud { google, id: "APP".into(), auth: format!("{root}/auth"), token: format!("{root}/token"), api: root.clone() };
        tauri::async_runtime::block_on(async {
            let g = make(true);
            let limit = Duration::from_secs(5);
            assert_eq!(g.sign_in("t", browser("code=CODE&picked_file_ids=FILE1"), limit).await.unwrap().unwrap(), "FILE1");
            let token = g.token("t").await.unwrap();
            let (_, mime, _) = g.google_info(&token, "FILE1").await.unwrap();
            assert_eq!(parse("b.xlsx", g.google_bytes(&token, "FILE1", &mime).await.unwrap()).unwrap()[0].rows[2][2], "6000000");
            assert!(g.sign_in("t", browser("error=access_denied"), limit).await.unwrap_err().contains("wasn't given"));
            assert!(g.sign_in("t", browser("code=CODE"), limit).await.unwrap_err().contains("No sheet"));

            let m = make(false);
            assert!(m.sign_in("t", browser("code=CODE"), limit).await.unwrap().is_none());
            let token = m.token("t").await.unwrap();
            let files = m.microsoft_files(&token).await.unwrap();
            assert_eq!(files.iter().map(|f| f.name.as_str()).collect::<Vec<_>>(), ["New.xlsx", "Old.xlsx"]);
            assert_eq!(parse("b.xlsx", m.microsoft_bytes(&token, "B2").await.unwrap()).unwrap()[0].name, "Budget");
            assert!(m.microsoft_info(&token, "../../users").await.is_err());
        });
        let seen = seen.lock().unwrap();
        for r in seen.iter() {
            assert!(r.starts_with("GET ") || r.starts_with("POST /token"), "finxan only reads: {}", r.lines().next().unwrap());
            assert!(!r.contains("client_secret"));
        }
        assert!(seen.iter().any(|r| r.contains("code_verifier=")));
        assert!(!seen.iter().find(|r| r.starts_with("GET /blob")).unwrap().to_lowercase().contains("authorization"), "the token stays with Microsoft Graph");
    }
}
