mod db;
mod net;
mod sheet;
mod speech;
mod voice;

use db::{Db, Payment, Workspace};
use std::sync::Mutex;
use tauri::{Emitter, Manager, State};

type Res<T> = Result<T, String>;
/// Holds the open database, or the reason it could not be opened, so the UI can explain it.
struct Store(Mutex<Result<Db, String>>);

fn with<T>(s: &State<Store>, run: impl FnOnce(&mut Db) -> Res<T>) -> Res<T> {
    let mut guard = s.0.lock().map_err(|_| "The local database is busy. Restart finxan.".to_string())?;
    match guard.as_mut() {
        Ok(db) => run(db),
        Err(why) => Err(why.clone()),
    }
}

#[tauri::command]
fn workspaces(s: State<Store>) -> Res<Vec<Workspace>> {
    with(&s, |d| d.workspaces())
}
#[tauri::command]
fn save_workspace(s: State<Store>, workspace: Workspace) -> Res<()> {
    with(&s, |d| d.save_workspace(&workspace))
}
#[tauri::command]
fn delete_workspace(app: tauri::AppHandle, s: State<Store>, id: String) -> Res<()> {
    // Remove the key first: if that fails, the workspace stays and the user can try again.
    net::delete_secret(&format!("stripe:{id}"))?;
    sheet::unlink(&data_dir(&app)?, &id)?;
    with(&s, |d| d.delete_workspace(&id))
}
#[tauri::command]
fn setting(s: State<Store>, key: String) -> Res<Option<String>> {
    with(&s, |d| d.setting(&key))
}
#[tauri::command]
fn save_setting(s: State<Store>, key: String, value: String) -> Res<()> {
    with(&s, |d| d.save_setting(&key, &value))
}
#[tauri::command]
fn payments(s: State<Store>, workspace: String) -> Res<Vec<Payment>> {
    with(&s, |d| d.payments(&workspace))
}
#[tauri::command]
fn sync_states(s: State<Store>, workspace: String) -> Res<Vec<(String, String)>> {
    with(&s, |d| d.sync_states(&workspace))
}
#[tauri::command]
fn save_payments(s: State<Store>, workspace: String, provider: String, records: Vec<Payment>, state: String) -> Res<usize> {
    with(&s, |d| d.save_payments(&workspace, &provider, &records, &state))
}
#[tauri::command]
fn delete_payments(s: State<Store>, workspace: String, provider: String) -> Res<()> {
    with(&s, |d| d.delete_payments(&workspace, &provider))
}

#[tauri::command(async)]
fn set_stripe_key(workspace: String, value: String) -> Res<()> {
    net::set_secret(&format!("stripe:{workspace}"), &value)
}
#[tauri::command(async)]
fn has_stripe_key(workspace: String) -> Res<bool> {
    net::has_secret(&format!("stripe:{workspace}"))
}
#[tauri::command(async)]
fn delete_stripe_key(workspace: String) -> Res<()> {
    net::delete_secret(&format!("stripe:{workspace}"))
}
#[tauri::command]
async fn stripe_get(workspace: String, resource: String, query: Vec<(String, String)>) -> Res<net::Reply> {
    net::stripe_get(&workspace, &resource, query).await
}

#[tauri::command(async)]
fn set_ai_key(provider: String, base: Option<String>, value: String) -> Res<()> {
    net::set_secret(&net::ai_key_name(&provider, base.as_deref())?, &value)
}
#[tauri::command(async)]
fn has_ai_key(provider: String, base: Option<String>) -> Res<bool> {
    net::has_secret(&net::ai_key_name(&provider, base.as_deref())?)
}
#[tauri::command(async)]
fn delete_ai_key(provider: String, base: Option<String>) -> Res<()> {
    net::delete_secret(&net::ai_key_name(&provider, base.as_deref())?)
}
#[tauri::command]
async fn ai_request(provider: String, base: Option<String>, action: String, body: Option<serde_json::Value>) -> Res<net::Reply> {
    net::ai_request(&provider, base.as_deref(), &action, body).await
}

fn data_dir(app: &tauri::AppHandle) -> Res<std::path::PathBuf> {
    app.path().app_data_dir().map_err(|_| "Could not find the finxan data folder".to_string())
}
/// Opens the system's own file window. Returns false when the person closes it without choosing.
#[tauri::command]
async fn sheet_pick(app: tauri::AppHandle, workspace: String) -> Res<bool> {
    use tauri_plugin_dialog::DialogExt;
    let dialog = app.dialog().file().add_filter("Spreadsheets", &["xlsx", "xlsm", "xlsb", "xls", "ods", "csv"]);
    let Some(file) = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_file()).await.map_err(|_| "The file window closed".to_string())? else { return Ok(false) };
    let path = file.into_path().map_err(|_| "finxan can't use that file".to_string())?;
    let dir = data_dir(&app)?;
    sheet::unlink(&dir, &workspace)?;
    sheet::set_link(&dir, &workspace, sheet::Link::File { path })?;
    Ok(true)
}
#[tauri::command]
async fn sheet_read(app: tauri::AppHandle, workspace: String) -> Res<sheet::Book> {
    sheet::read(&data_dir(&app)?, &workspace).await
}
#[tauri::command]
async fn sheet_modified(app: tauri::AppHandle, workspace: String) -> Res<String> {
    sheet::modified(&data_dir(&app)?, &workspace).await
}
#[tauri::command]
fn sheet_open(app: tauri::AppHandle, workspace: String) -> Res<()> {
    open_path(&sheet::target(&data_dir(&app)?, &workspace)?)
}
#[tauri::command(async)]
fn sheet_unlink(app: tauri::AppHandle, workspace: String) -> Res<()> {
    sheet::unlink(&data_dir(&app)?, &workspace)
}
#[tauri::command]
fn sheet_ready(kind: String) -> bool {
    sheet::ready(&kind)
}
#[tauri::command]
async fn sheet_connect(app: tauri::AppHandle, workspace: String, kind: String) -> Res<Vec<sheet::Choice>> {
    sheet::connect(&data_dir(&app)?, &workspace, &kind, |url| open_path(url.as_ref())).await
}
#[tauri::command]
async fn sheet_choose(app: tauri::AppHandle, workspace: String, id: String) -> Res<()> {
    sheet::choose(&data_dir(&app)?, &workspace, &id).await
}
#[tauri::command]
fn sheet_cancel() {
    sheet::cancel()
}

/// Writes a report to the Downloads folder. Never overwrites: adds a number instead.
#[tauri::command]
fn save_report(app: tauri::AppHandle, name: String, bytes: Vec<u8>) -> Res<String> {
    let dir = app.path().download_dir().map_err(|_| "Could not find your Downloads folder".to_string())?;
    let stem: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' { c } else { '-' }).take(80).collect();
    for i in 0..1000 {
        let file = dir.join(if i == 0 { format!("{stem}.pdf") } else { format!("{stem}-{i}.pdf") });
        match std::fs::OpenOptions::new().write(true).create_new(true).open(&file) {
            Ok(mut f) => {
                use std::io::Write;
                f.write_all(&bytes).map_err(|_| "Could not write the report".to_string())?;
                return Ok(file.to_string_lossy().into_owned());
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("finxan could not write to your Downloads folder".into()),
        }
    }
    Err("Too many reports with this name. Clear some from Downloads.".into())
}

/// Writes the names-removed copy that the Claude add-on reads, or deletes it when sharing is off.
#[tauri::command]
fn share_with_claude(app: tauri::AppHandle, json: Option<String>) -> Res<()> {
    let file = app.path().app_data_dir().map_err(|_| "Could not find the finxan data folder".to_string())?.join("claude-share.json");
    match json {
        Some(text) => {
            serde_json::from_str::<serde_json::Value>(&text).map_err(|_| "Nothing was shared, because the data was not valid".to_string())?;
            let part = file.with_extension("part");
            std::fs::write(&part, text).and_then(|_| std::fs::rename(&part, &file)).map_err(|_| "Could not save the shared copy".to_string())
        }
        None => match std::fs::remove_file(&file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err("Could not delete the shared copy".into()),
            _ => Ok(()),
        },
    }
}

/// Only these can be opened outside the app. The page never supplies an address.
fn external(what: &str) -> Res<&'static str> {
    match what {
        "chatgpt" => Ok("https://chatgpt.com/"),
        "claude" => Ok("https://claude.ai/new"),
        "claude-download" => Ok("https://claude.com/download"),
        _ => Err("finxan can't open that".into()),
    }
}
fn open_path(target: &std::ffi::OsStr) -> Res<()> {
    #[cfg(target_os = "macos")]
    let mut cmd = std::process::Command::new("/usr/bin/open");
    #[cfg(target_os = "windows")]
    let mut cmd = {
        // Unlike explorer, this opens long web addresses with & in them as well as files.
        let mut c = std::process::Command::new("rundll32");
        c.arg("url.dll,FileProtocolHandler");
        c
    };
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg(target).spawn().map(drop).map_err(|_| "Your computer couldn't open it".to_string())
}
#[tauri::command]
fn open_external(what: String) -> Res<()> {
    open_path(external(&what)?.as_ref())
}
/// Saves the add-on that ships inside finxan to Downloads and opens it, so Claude shows its own install screen.
#[tauri::command]
fn open_claude_addon(app: tauri::AppHandle) -> Res<String> {
    let from = app.path().resolve("finxan.mcpb", tauri::path::BaseDirectory::Resource).map_err(|_| "The Claude add-on is missing from this build".to_string())?;
    let to = app.path().download_dir().map_err(|_| "Could not find your Downloads folder".to_string())?.join("finxan.mcpb");
    std::fs::copy(&from, &to).map_err(|_| "Could not save the Claude add-on to Downloads".to_string())?;
    open_path(to.as_os_str())?;
    Ok(to.to_string_lossy().into_owned())
}

type Talk = std::sync::Arc<voice::Voice>;
async fn off_main<T: Send + 'static>(v: State<'_, Talk>, run: impl FnOnce(&voice::Voice) -> Res<T> + Send + 'static) -> Res<T> {
    let v = v.inner().clone();
    tauri::async_runtime::spawn_blocking(move || run(&v)).await.map_err(|_| "The voice stopped unexpectedly".to_string())?
}
#[tauri::command]
fn voice_ready(v: State<Talk>) -> bool {
    v.ready()
}
/// Finishes when the text has been spoken, or as soon as it is stopped.
#[tauri::command]
async fn voice_say(v: State<'_, Talk>, lang: String, voice: String, speed: f32, text: String) -> Res<()> {
    off_main(v, move |v| v.say(&lang, &voice, speed, &text)).await
}
#[tauri::command]
fn voice_hush(v: State<Talk>) {
    v.hush()
}
#[tauri::command]
async fn voice_listen(app: tauri::AppHandle, v: State<'_, Talk>) -> Res<()> {
    off_main(v, move |v| v.listen(move |level| drop(app.emit("voice-level", level)))).await
}
#[tauri::command]
async fn voice_heard(v: State<'_, Talk>, lang: String) -> Res<String> {
    off_main(v, move |v| v.heard(&lang)).await
}
#[tauri::command]
async fn voice_cancel(v: State<'_, Talk>) -> Res<()> {
    off_main(v, |v| { v.cancel(); Ok(()) }).await
}

/// True only when this build has an updater signing key, so the UI can say so instead of failing.
#[tauri::command]
fn updates_configured(app: tauri::AppHandle) -> bool {
    app.config().plugins.0.get("updater").and_then(|u| u.get("pubkey")).and_then(|k| k.as_str()).is_some_and(|k| !k.is_empty())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let db = std::fs::create_dir_all(&dir).map_err(|_| "finxan could not create its data folder".to_string()).and_then(|_| Db::open(&dir.join("finxan.db")));
            app.manage(Store(Mutex::new(db)));
            let voices = app.path().resource_dir()?.join("voice");
            let beside = std::env::current_exe()?.parent().map(std::path::Path::to_path_buf).unwrap_or_default();
            app.manage(Talk::new(voice::Voice::new(voices, voice::helper(&beside))));
            let handle = app.handle().clone();
            voice::watch_fn(move |down| drop(handle.emit("talk-key", down)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            workspaces, save_workspace, delete_workspace, setting, save_setting, payments, sync_states, save_payments, delete_payments,
            set_stripe_key, has_stripe_key, delete_stripe_key, stripe_get, set_ai_key, has_ai_key, delete_ai_key, ai_request, save_report, share_with_claude, open_external, open_claude_addon, sheet_pick, sheet_read, sheet_modified, sheet_open, sheet_unlink, sheet_ready, sheet_connect, sheet_choose, sheet_cancel, updates_configured,
            voice_ready, voice_say, voice_hush, voice_listen, voice_heard, voice_cancel
        ])
        .run(tauri::generate_context!())
        .expect("finxan could not start");
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_known_places_open() {
        for ok in ["chatgpt", "claude", "claude-download"] {
            assert!(super::external(ok).unwrap().starts_with("https://"));
        }
        for bad in ["https://evil.test", "file:///etc/passwd", "", "calc"] {
            assert!(super::external(bad).is_err());
        }
    }
}
