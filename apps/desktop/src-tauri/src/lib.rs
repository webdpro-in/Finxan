mod db;
mod net;

use db::{Db, Payment, Workspace};
use std::sync::Mutex;
use tauri::{Manager, State};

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
fn delete_workspace(s: State<Store>, id: String) -> Res<()> {
    // Remove the key first: if that fails, the workspace stays and the user can try again.
    net::delete_secret(&format!("stripe:{id}"))?;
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

/// True only when this build has an updater signing key, so the UI can say so instead of failing.
#[tauri::command]
fn updates_configured(app: tauri::AppHandle) -> bool {
    app.config().plugins.0.get("updater").and_then(|u| u.get("pubkey")).and_then(|k| k.as_str()).is_some_and(|k| !k.is_empty())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let db = std::fs::create_dir_all(&dir).map_err(|_| "finxan could not create its data folder".to_string()).and_then(|_| Db::open(&dir.join("finxan.db")));
            app.manage(Store(Mutex::new(db)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            workspaces, save_workspace, delete_workspace, setting, save_setting, payments, sync_states, save_payments, delete_payments,
            set_stripe_key, has_stripe_key, delete_stripe_key, stripe_get, set_ai_key, has_ai_key, delete_ai_key, ai_request, save_report, updates_configured
        ])
        .run(tauri::generate_context!())
        .expect("finxan could not start");
}
