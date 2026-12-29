use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::io::{Cursor, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_notification::NotificationExt;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct AppRuntime {
    child: Arc<Mutex<Option<Child>>>,
    child_stdin: Arc<Mutex<Option<ChildStdin>>>,
    allow_exit: Arc<AtomicBool>,
    tray_hint_shown: Arc<AtomicBool>,
    /// Port and password of the last local ArchiSteamFarm we talked to, so quitting can close it cleanly.
    last_ipc: Arc<Mutex<(u16, Option<String>)>>,
    http: reqwest::Client,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SteamSearchItem {
    app_id: u32,
    name: String,
    tiny_image: String,
    header_image: String,
    #[serde(default)]
    art_image: String,
    #[serde(default)]
    hero_image: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AsfStatusInfo {
    folder: String,
    exe_path: String,
    installed: bool,
    config_dir: String,
    global_config_exists: bool,
    bot_configs: Vec<String>,
    process_running: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AsfApiResult {
    ok: bool,
    status: u16,
    body: String,
}

fn data_dir() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .or_else(dirs::data_local_dir)
        .ok_or_else(|| "Could not find your Windows app data folder.".to_string())?;
    let dir = base.join("TimeTurner");
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create app folder: {e}"))?;
    Ok(dir)
}

fn default_asf_dir() -> Result<PathBuf, String> {
    let dir = data_dir()?.join("asf");
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create ArchiSteamFarm folder: {e}"))?;
    Ok(dir)
}

fn asf_exe_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "ArchiSteamFarm.exe"
    } else {
        "ArchiSteamFarm"
    }
}

fn resolve_asf_dir(custom_path: Option<String>) -> Result<PathBuf, String> {
    if let Some(p) = custom_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }
    default_asf_dir()
}

fn kill_managed_child(
    child_arc: &Arc<Mutex<Option<Child>>>,
    stdin_arc: &Arc<Mutex<Option<ChildStdin>>>,
) {
    if let Ok(mut stdin_guard) = stdin_arc.lock() {
        *stdin_guard = None;
    }
    if let Ok(mut guard) = child_arc.lock() {
        if let Some(mut proc) = guard.take() {
            let _ = proc.kill();
            let _ = proc.wait();
        }
    }
}

fn is_child_alive(
    child_arc: &Arc<Mutex<Option<Child>>>,
    stdin_arc: &Arc<Mutex<Option<ChildStdin>>>,
) -> bool {
    if let Ok(mut guard) = child_arc.lock() {
        if let Some(proc) = guard.as_mut() {
            match proc.try_wait() {
                Ok(None) => return true,
                _ => {
                    *guard = None;
                    if let Ok(mut stdin_guard) = stdin_arc.lock() {
                        *stdin_guard = None;
                    }
                    return false;
                }
            }
        }
    }
    false
}

/// ArchiSteamFarm counts every forced kill as a crash and refuses to start after a few of them,
/// so always ask it to exit and give it time to finish before falling back to a kill.
async fn shutdown_engine(runtime: &AppRuntime, port: u16, ipc_password: Option<String>) {
    let base = format!("http://127.0.0.1:{port}/Api/ASF");
    let with_auth = |req: reqwest::RequestBuilder| match ipc_password.as_deref() {
        Some(pw) if !pw.is_empty() => req.header("Authentication", pw),
        _ => req,
    };

    let managed = is_child_alive(&runtime.child, &runtime.child_stdin);
    let accepted = with_auth(runtime.http.post(format!("{base}/Exit")))
        .timeout(Duration::from_secs(3))
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false);

    if accepted {
        let deadline = Instant::now() + Duration::from_secs(12);
        while Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(250)).await;
            let gone = if managed {
                !is_child_alive(&runtime.child, &runtime.child_stdin)
            } else {
                // Not started by us: wait until it stops answering instead.
                runtime
                    .http
                    .get(&base)
                    .timeout(Duration::from_secs(1))
                    .send()
                    .await
                    .is_err()
            };
            if gone {
                break;
            }
        }
    }

    kill_managed_child(&runtime.child, &runtime.child_stdin);
}

async fn shutdown_and_exit(app: AppHandle) {
    // The window uses this moment to save logged hours.
    let _ = app.emit("app-quitting", ());
    if let Some(runtime) = app.try_state::<AppRuntime>() {
        runtime.allow_exit.store(true, Ordering::SeqCst);
        if is_child_alive(&runtime.child, &runtime.child_stdin) {
            let (port, password) = runtime
                .last_ipc
                .lock()
                .map(|g| g.clone())
                .unwrap_or((1242, None));
            shutdown_engine(&runtime, port, password).await;
        } else {
            tokio::time::sleep(Duration::from_millis(400)).await;
        }
    }
    app.exit(0);
}

/// Writes through a temporary file so a crash or power cut never leaves a half-written file behind.
fn write_atomic(path: &Path, content: &str) -> std::io::Result<()> {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    fs::write(&tmp, content)?;
    fs::rename(&tmp, path)
}

#[tauri::command]
fn get_app_data_dir() -> Result<String, String> {
    Ok(data_dir()?.to_string_lossy().to_string())
}

#[tauri::command]
fn load_json_store(name: String) -> Result<Option<String>, String> {
    let safe = sanitize_store_name(&name)?;
    let path = data_dir()?.join(format!("{safe}.json"));
    if !path.exists() {
        return Ok(None);
    }
    let content =
        fs::read_to_string(&path).map_err(|e| format!("Could not read saved {safe} data: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_json_store(name: String, content: String) -> Result<(), String> {
    let safe = sanitize_store_name(&name)?;
    let path = data_dir()?.join(format!("{safe}.json"));
    write_atomic(&path, &content).map_err(|e| format!("Could not save {safe} data: {e}"))?;
    Ok(())
}

fn sanitize_store_name(name: &str) -> Result<String, String> {
    let cleaned: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if cleaned.is_empty() {
        return Err("Invalid storage name.".to_string());
    }
    Ok(cleaned)
}

fn list_bot_configs(config_dir: &Path) -> Vec<String> {
    let mut names = Vec::new();
    if let Ok(entries) = fs::read_dir(config_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                if !["ASF", "example", "minimal"]
                    .iter()
                    .any(|skip| stem.eq_ignore_ascii_case(skip))
                {
                    names.push(stem.to_string());
                }
            }
        }
    }
    names.sort();
    names
}

/// Looks in the usual places for an ArchiSteamFarm folder that already has an account file.
#[tauri::command]
async fn find_existing_asf() -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(|| {
        let mut roots: Vec<PathBuf> = [
            dirs::download_dir(),
            dirs::desktop_dir(),
            dirs::document_dir(),
            dirs::home_dir(),
            dirs::data_local_dir(),
        ]
        .into_iter()
        .flatten()
        .collect();
        for var in ["ProgramFiles", "ProgramFiles(x86)", "SystemDrive"] {
            if let Ok(v) = std::env::var(var) {
                // "C:" alone means "current folder on C:", so point at the drive root.
                roots.push(PathBuf::from(if var == "SystemDrive" { format!("{v}\\") } else { v }));
            }
        }

        let mut found: Vec<String> = Vec::new();
        let mut budget: u32 = 6000;
        for root in roots {
            scan_for_asf(&root, 2, &mut budget, &mut found);
        }
        found
    })
    .await
    .map_err(|e| format!("Could not look for an existing ArchiSteamFarm: {e}"))
}

fn scan_for_asf(dir: &Path, depth: u8, budget: &mut u32, found: &mut Vec<String>) {
    if *budget == 0 {
        return;
    }
    *budget -= 1;
    if dir.join(asf_exe_name()).is_file() && !list_bot_configs(&dir.join("config")).is_empty() {
        let text = dir.to_string_lossy().to_string();
        if !found.contains(&text) {
            found.push(text);
        }
        return;
    }
    if depth == 0 {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                scan_for_asf(&entry.path(), depth - 1, budget, found);
            }
        }
    }
}

#[tauri::command]
fn is_engine_running(runtime: State<'_, AppRuntime>) -> bool {
    is_child_alive(&runtime.child, &runtime.child_stdin)
}

/// Last lines of ArchiSteamFarm's own log file, readable even when it failed to start.
#[tauri::command]
fn read_asf_log_tail(custom_path: Option<String>, lines: usize) -> Result<Vec<String>, String> {
    let path = resolve_asf_dir(custom_path)?.join("log.txt");
    if !path.exists() {
        return Ok(vec![]);
    }
    let read = || -> std::io::Result<Vec<u8>> {
        let mut file = fs::File::open(&path)?;
        let len = file.metadata()?.len();
        file.seek(SeekFrom::Start(len.saturating_sub(96 * 1024)))?;
        let mut buf = Vec::new();
        file.read_to_end(&mut buf)?;
        Ok(buf)
    };
    let buf = read().map_err(|e| format!("Could not read the ArchiSteamFarm log: {e}"))?;
    let text = String::from_utf8_lossy(&buf);
    let all: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    Ok(all[all.len().saturating_sub(lines)..]
        .iter()
        .map(|l| l.to_string())
        .collect())
}

/// Forgets the saved Steam session of one profile so a new sign-in really starts from scratch.
/// Everything else in the file (for example an imported authenticator) is kept.
#[tauri::command]
fn reset_bot_session(custom_path: Option<String>, bot_name: String) -> Result<(), String> {
    let cleaned = Path::new(&bot_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid profile name.".to_string())?;
    let path = resolve_asf_dir(custom_path)?
        .join("config")
        .join(format!("{cleaned}.db"));
    let Ok(text) = fs::read_to_string(&path) else {
        return Ok(());
    };
    let Ok(mut db) = serde_json::from_str::<Value>(&text) else {
        return Ok(());
    };
    if let Some(map) = db.as_object_mut() {
        let before = map.len();
        for key in ["BackingAccessToken", "BackingRefreshToken", "BackingSteamGuardData"] {
            map.remove(key);
        }
        if map.len() != before {
            write_atomic(&path, &db.to_string())
                .map_err(|e| format!("Could not clear the old Steam session: {e}"))?;
        }
    }
    Ok(())
}

/// The Steam app on this PC remembers which login name belongs to which Steam ID.
#[tauri::command]
fn find_steam_login(steam_id: String) -> Option<String> {
    let mut roots: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("reg")
            .args(["query", r"HKCU\Software\Valve\Steam", "/v", "SteamPath"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout).to_string();
            if let Some((_, value)) = text.split_once("REG_SZ") {
                roots.push(PathBuf::from(value.trim()));
            }
        }
        for var in ["ProgramFiles(x86)", "ProgramFiles"] {
            if let Ok(v) = std::env::var(var) {
                roots.push(PathBuf::from(v).join("Steam"));
            }
        }
    }
    if let Some(home) = dirs::home_dir() {
        roots.push(home.join(".steam").join("steam"));
    }
    roots.iter().find_map(|root| {
        let text = fs::read_to_string(root.join("config").join("loginusers.vdf")).ok()?;
        account_name_from_vdf(&text, &steam_id)
    })
}

fn account_name_from_vdf(text: &str, steam_id: &str) -> Option<String> {
    let block = text.split_once(&format!("\"{steam_id}\""))?.1;
    let block = block.split_once('}')?.0;
    block.lines().find_map(|line| {
        let parts: Vec<&str> = line.split('"').collect();
        (parts.len() >= 4 && parts[1].eq_ignore_ascii_case("AccountName") && !parts[3].is_empty())
            .then(|| parts[3].to_string())
    })
}

#[tauri::command]
fn detect_asf(
    custom_path: Option<String>,
    runtime: State<'_, AppRuntime>,
) -> Result<AsfStatusInfo, String> {
    let dir = resolve_asf_dir(custom_path)?;
    let exe = dir.join(asf_exe_name());
    let config_dir = dir.join("config");
    let global_config_exists = config_dir.join("ASF.json").exists();
    let bot_configs = list_bot_configs(&config_dir);

    Ok(AsfStatusInfo {
        folder: dir.to_string_lossy().to_string(),
        exe_path: exe.to_string_lossy().to_string(),
        installed: exe.exists(),
        config_dir: config_dir.to_string_lossy().to_string(),
        global_config_exists,
        bot_configs,
        process_running: is_child_alive(&runtime.child, &runtime.child_stdin),
    })
}

#[tauri::command]
async fn download_asf(
    custom_path: Option<String>,
    runtime: State<'_, AppRuntime>,
) -> Result<String, String> {
    let target_dir = resolve_asf_dir(custom_path)?;
    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Could not prepare ArchiSteamFarm folder: {e}"))?;

    if is_child_alive(&runtime.child, &runtime.child_stdin) {
        return Err("Stop ArchiSteamFarm before updating it.".to_string());
    }

    let release: Value = runtime
        .http
        .get("https://api.github.com/repos/JustArchiNET/ArchiSteamFarm/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Could not reach GitHub to check the latest ArchiSteamFarm: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Could not read release info from GitHub: {e}"))?;

    let tag = release
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("latest")
        .to_string();

    let assets = release
        .get("assets")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "GitHub release did not list downloadable files.".to_string())?;

    let asset_name = if cfg!(target_os = "windows") {
        if cfg!(target_arch = "aarch64") {
            "ASF-win-arm64.zip"
        } else {
            "ASF-win-x64.zip"
        }
    } else {
        "ASF-linux-x64.zip"
    };

    let download_url = assets
        .iter()
        .find(|a| a.get("name").and_then(|n| n.as_str()) == Some(asset_name))
        .and_then(|a| a.get("browser_download_url"))
        .and_then(|u| u.as_str())
        .ok_or_else(|| format!("Could not find {asset_name} in ArchiSteamFarm {tag}."))?
        .to_string();

    let bytes = runtime
        .http
        .get(&download_url)
        // The archive is large; the short default timeout would cut slow connections off half-way.
        .timeout(Duration::from_secs(20 * 60))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Download failed: {e}"))?
        .bytes()
        .await
        .map_err(|e| format!("Could not read downloaded file: {e}"))?;

    let target_clone = target_dir.clone();
    tokio::task::spawn_blocking(move || extract_zip(&bytes, &target_clone))
        .await
        .map_err(|e| format!("Extraction task failed: {e}"))??;

    Ok(format!(
        "Installed ArchiSteamFarm {tag} into {}",
        target_dir.to_string_lossy()
    ))
}

fn extract_zip(bytes: &[u8], target_dir: &Path) -> Result<(), String> {
    let reader = Cursor::new(bytes);
    let mut archive =
        zip::ZipArchive::new(reader).map_err(|e| format!("Could not open downloaded zip: {e}"))?;

    for i in 0..archive.len() {
        let mut file = archive
            .by_index(i)
            .map_err(|e| format!("Could not read zip entry: {e}"))?;
        let outpath = match file.enclosed_name() {
            Some(path) => target_dir.join(path),
            None => continue,
        };

        if file.is_dir() {
            fs::create_dir_all(&outpath)
                .map_err(|e| format!("Could not create folder inside ASF dir: {e}"))?;
        } else {
            if let Some(parent) = outpath.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Could not create parent folder: {e}"))?;
            }
            let mut outfile = fs::File::create(&outpath)
                .map_err(|e| format!("Could not write {}: {e}", outpath.display()))?;
            std::io::copy(&mut file, &mut outfile)
                .map_err(|e| format!("Could not extract {}: {e}", outpath.display()))?;
        }
    }

    Ok(())
}

#[tauri::command]
fn start_asf(
    custom_path: Option<String>,
    clear_crash_guard: bool,
    runtime: State<'_, AppRuntime>,
) -> Result<String, String> {
    if is_child_alive(&runtime.child, &runtime.child_stdin) {
        return Ok("ArchiSteamFarm is already running.".to_string());
    }

    let dir = resolve_asf_dir(custom_path)?;
    let exe = dir.join(asf_exe_name());
    if !exe.exists() {
        return Err(format!(
            "ArchiSteamFarm was not found at {}. Download it first or choose your existing folder.",
            exe.display()
        ));
    }

    fs::create_dir_all(dir.join("config"))
        .map_err(|e| format!("Could not create config folder: {e}"))?;

    // Older Time Turner versions killed ArchiSteamFarm too early, which left it believing it had crashed.
    // Only a start requested by the user clears that; automatic restarts leave the protection in place.
    if clear_crash_guard {
        let _ = fs::remove_file(dir.join("config").join("ASF.crash"));
    }

    let mut cmd = Command::new(&exe);
    // Without this ArchiSteamFarm replaces itself with a new process that Time Turner can no longer
    // stop or answer sign-in prompts for. Time Turner restarts it instead.
    cmd.arg("--no-restart");
    // Keep stdin piped so ASF's Console.ReadLine() login/QR/Steam Guard prompts stay alive
    // instead of instantly receiving EOF (which caused ASF to disconnect and stop in a loop).
    cmd.current_dir(&dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start ArchiSteamFarm: {e}"))?;

    let stdin = child.stdin.take();

    if let Ok(mut stdin_guard) = runtime.child_stdin.lock() {
        *stdin_guard = stdin;
    }
    if let Ok(mut guard) = runtime.child.lock() {
        *guard = Some(child);
    }

    Ok("ArchiSteamFarm started quietly in the background.".to_string())
}

#[tauri::command]
fn send_asf_stdin(value: String, runtime: State<'_, AppRuntime>) -> Result<bool, String> {
    let mut guard = runtime
        .child_stdin
        .lock()
        .map_err(|_| "Could not access ArchiSteamFarm input stream.".to_string())?;
    if let Some(stdin) = guard.as_mut() {
        let payload = format!("{value}\r\n");
        stdin
            .write_all(payload.as_bytes())
            .map_err(|e| format!("Could not send response to ArchiSteamFarm: {e}"))?;
        stdin
            .flush()
            .map_err(|e| format!("Could not flush response to ArchiSteamFarm: {e}"))?;
        Ok(true)
    } else {
        Ok(false)
    }
}

#[tauri::command]
async fn stop_asf(
    port: u16,
    ipc_password: Option<String>,
    runtime: State<'_, AppRuntime>,
) -> Result<(), String> {
    shutdown_engine(&runtime, port, ipc_password).await;
    Ok(())
}

#[tauri::command]
fn write_asf_config_file(
    custom_path: Option<String>,
    file_name: String,
    json_content: String,
) -> Result<String, String> {
    let dir = resolve_asf_dir(custom_path)?;
    let config_dir = dir.join("config");
    fs::create_dir_all(&config_dir)
        .map_err(|e| format!("Could not create ASF config folder: {e}"))?;

    let cleaned = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid settings file name.".to_string())?;
    if !cleaned.ends_with(".json") {
        return Err("Settings file must end with .json.".to_string());
    }

    // Validate JSON before saving
    serde_json::from_str::<Value>(&json_content)
        .map_err(|e| format!("The settings file has a formatting error: {e}"))?;

    let dest = config_dir.join(cleaned);
    if dest.exists() {
        // Keep the very first version forever, plus the most recent one.
        let original = config_dir.join(format!("{cleaned}.original.bak"));
        if !original.exists() {
            let _ = fs::copy(&dest, &original);
        }
        let backup = config_dir.join(format!("{cleaned}.bak"));
        let _ = fs::copy(&dest, &backup);
    }
    write_atomic(&dest, &json_content)
        .map_err(|e| format!("Could not save {}: {e}", dest.display()))?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
fn read_asf_config_file(
    custom_path: Option<String>,
    file_name: String,
) -> Result<Option<String>, String> {
    let dir = resolve_asf_dir(custom_path)?;
    let cleaned = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid settings file name.".to_string())?;
    let path = dir.join("config").join(cleaned);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| format!("Could not read {}: {e}", path.display()))?;
    // Notepad and other editors may add an invisible marker that JSON parsers reject.
    Ok(Some(content.trim_start_matches('\u{feff}').to_string()))
}

#[tauri::command]
fn read_external_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("Could not open file: {e}"))
}

#[tauri::command]
fn write_external_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| format!("Could not save file: {e}"))
}

#[tauri::command]
async fn asf_request(
    port: u16,
    method: String,
    path: String,
    body: Option<String>,
    ipc_password: Option<String>,
    timeout_seconds: Option<u64>,
    runtime: State<'_, AppRuntime>,
) -> Result<AsfApiResult, String> {
    if let Ok(mut last) = runtime.last_ipc.lock() {
        *last = (port, ipc_password.clone());
    }
    let normalized = if path.starts_with('/') {
        path
    } else {
        format!("/{path}")
    };
    let url = format!("http://127.0.0.1:{port}{normalized}");

    let mut builder = match method.to_uppercase().as_str() {
        "POST" => runtime.http.post(&url),
        "DELETE" => runtime.http.delete(&url),
        "PUT" => runtime.http.put(&url),
        _ => runtime.http.get(&url),
    };

    builder = builder.timeout(Duration::from_secs(timeout_seconds.unwrap_or(6)));

    if let Some(pw) = ipc_password.filter(|s| !s.is_empty()) {
        builder = builder.header("Authentication", pw);
    }

    if let Some(payload) = body {
        builder = builder
            .header("Content-Type", "application/json")
            .body(payload);
    }

    let response = builder
        .send()
        .await
        .map_err(|e| format!("Could not reach ArchiSteamFarm on port {port}: {e}"))?;

    let status = response.status().as_u16();
    let ok = response.status().is_success();
    let text = response
        .text()
        .await
        .unwrap_or_else(|_| json!({"Success": false, "Message": "Empty response"}).to_string());

    Ok(AsfApiResult {
        ok,
        status,
        body: text,
    })
}

#[tauri::command]
async fn search_steam_games(
    query: String,
    runtime: State<'_, AppRuntime>,
) -> Result<Vec<SteamSearchItem>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(vec![]);
    }

    let resp: Value = runtime
        .http
        .get("https://store.steampowered.com/api/storesearch/")
        .query(&[("term", trimmed), ("l", "english"), ("cc", "US")])
        .timeout(Duration::from_secs(8))
        .send()
        .await
        .map_err(|e| format!("Could not search Steam right now: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Could not read Steam search results: {e}"))?;

    let items = resp
        .get("items")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut out = Vec::new();
    for item in items.into_iter().take(15) {
        let app_id = item.get("id").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        if app_id == 0 {
            continue;
        }
        let name = item
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Game")
            .to_string();
        let tiny_image = item
            .get("tiny_image")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let header_image = format!(
            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{app_id}/header.jpg"
        );
        out.push(SteamSearchItem {
            app_id,
            name,
            tiny_image,
            header_image,
            art_image: String::new(),
            hero_image: String::new(),
        });
    }

    Ok(out)
}

/// Looks up the real names and artwork for game numbers found in a settings file.
/// Games Steam does not know (or cannot answer for right now) are simply left out.
#[tauri::command]
async fn lookup_steam_games(
    app_ids: Vec<u32>,
    runtime: State<'_, AppRuntime>,
) -> Result<Vec<SteamSearchItem>, String> {
    // One request for all games, including sharper artwork
    let mut out = fetch_store_items(&runtime.http, &app_ids)
        .await
        .unwrap_or_default();
    // Fall back to the store page of each game that is still missing
    let missing: Vec<u32> = app_ids
        .into_iter()
        .filter(|id| !out.iter().any(|item| item.app_id == *id))
        .collect();
    for chunk in missing.chunks(4) {
        let mut tasks = Vec::new();
        for &app_id in chunk {
            let http = runtime.http.clone();
            tasks.push(tokio::spawn(async move {
                let resp: Value = http
                    .get("https://store.steampowered.com/api/appdetails")
                    .query(&[
                        ("appids", app_id.to_string().as_str()),
                        ("filters", "basic"),
                        ("l", "english"),
                    ])
                    .timeout(Duration::from_secs(8))
                    .send()
                    .await
                    .ok()?
                    .json()
                    .await
                    .ok()?;
                parse_app_details(app_id, &resp)
            }));
        }
        for task in tasks {
            if let Ok(Some(item)) = task.await {
                out.push(item);
            }
        }
    }
    Ok(out)
}

async fn fetch_store_items(http: &reqwest::Client, app_ids: &[u32]) -> Option<Vec<SteamSearchItem>> {
    let ids: Vec<Value> = app_ids.iter().map(|id| json!({ "appid": id })).collect();
    let input = json!({
        "ids": ids,
        "context": { "language": "english", "country_code": "US" },
        "data_request": { "include_assets": true }
    });
    let resp: Value = http
        .get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/")
        .query(&[("input_json", input.to_string())])
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;
    Some(parse_store_items(&resp))
}

fn parse_store_items(resp: &Value) -> Vec<SteamSearchItem> {
    let items = resp["response"]["store_items"].as_array();
    items
        .into_iter()
        .flatten()
        .filter_map(|item| {
            let name = item["name"].as_str()?.trim().to_string();
            if name.is_empty() {
                return None;
            }
            let assets = &item["assets"];
            let url = |keys: &[&str]| -> String {
                let format = assets["asset_url_format"].as_str().unwrap_or("");
                let file = keys.iter().find_map(|k| assets[*k].as_str()).unwrap_or("");
                if format.is_empty() || file.is_empty() {
                    return String::new();
                }
                format!(
                    "https://shared.fastly.steamstatic.com/store_item_assets/{}",
                    format.replace("${FILENAME}", file)
                )
            };
            Some(SteamSearchItem {
                app_id: u32::try_from(item["appid"].as_u64()?).ok()?,
                name,
                tiny_image: String::new(),
                header_image: url(&["header"]),
                art_image: url(&["main_capsule_2x", "main_capsule", "header_2x"]),
                hero_image: url(&["library_hero"]),
            })
        })
        .collect()
}

fn parse_app_details(app_id: u32, resp: &Value) -> Option<SteamSearchItem> {
    let data = resp.get(app_id.to_string())?.get("data")?;
    let name = data.get("name")?.as_str()?.trim().to_string();
    if name.is_empty() {
        return None;
    }
    let header_image = data
        .get("header_image")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    Some(SteamSearchItem {
        app_id,
        name,
        tiny_image: String::new(),
        header_image,
        art_image: String::new(),
        hero_image: String::new(),
    })
}

#[tauri::command]
fn show_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    let _ = app.notification().builder().title(&title).body(&body).show();
    Ok(())
}

#[cfg(target_os = "windows")]
mod power {
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    const ES_CONTINUOUS: u32 = 0x8000_0000;

    #[link(name = "kernel32")]
    extern "system" {
        fn SetThreadExecutionState(flags: u32) -> u32;
    }
    #[link(name = "powrprof")]
    extern "system" {
        fn SetSuspendState(hibernate: u8, force: u8, wakeup_events_disabled: u8) -> u8;
    }

    /// Windows ties this to the calling thread, so it must always be the same, long-lived one.
    pub fn keep_awake(on: bool) {
        let flags = if on { ES_CONTINUOUS | ES_SYSTEM_REQUIRED } else { ES_CONTINUOUS };
        unsafe {
            SetThreadExecutionState(flags);
        }
    }

    pub fn sleep() -> bool {
        unsafe { SetSuspendState(0, 0, 0) != 0 }
    }
}

#[tauri::command]
fn set_keep_awake(app: AppHandle, on: bool) -> Result<(), String> {
    app.run_on_main_thread(move || {
        #[cfg(target_os = "windows")]
        power::keep_awake(on);
        #[cfg(not(target_os = "windows"))]
        let _ = on;
    })
    .map_err(|e| format!("Could not change the sleep setting: {e}"))
}

#[tauri::command]
fn show_main_window(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
async fn sleep_pc() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // Returns only after the PC wakes up again
        let slept = tokio::task::spawn_blocking(power::sleep)
            .await
            .unwrap_or(false);
        if slept {
            return Ok(());
        }
    }
    Err("Windows could not put this PC to sleep.".to_string())
}

/// Closes ArchiSteamFarm first, then asks Windows to shut down. Without the force option, programs with
/// unsaved work can still hold the shutdown up.
#[tauri::command]
async fn shut_down_pc(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string());
        let exe = Path::new(&root).join("System32").join("shutdown.exe");
        if !exe.exists() {
            return Err("Windows could not shut this PC down.".to_string());
        }
        let _ = app.emit("app-quitting", ());
        if let Some(runtime) = app.try_state::<AppRuntime>() {
            if is_child_alive(&runtime.child, &runtime.child_stdin) {
                let (port, password) = runtime
                    .last_ipc
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or((1242, None));
                shutdown_engine(&runtime, port, password).await;
            }
        }
        let accepted = Command::new(exe)
            .args(["/s", "/t", "0"])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if accepted {
            shutdown_and_exit(app).await;
            return Ok(());
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = app;
    Err("Windows did not accept the shutdown.".to_string())
}

#[tauri::command]
async fn quit_app(app: AppHandle) {
    shutdown_and_exit(app).await;
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", "Open Time Turner", true, None::<&str>)?;
    let resume_item = MenuItem::with_id(app, "resume", "Start / Resume", true, None::<&str>)?;
    let pause_item = MenuItem::with_id(app, "pause", "Pause all games", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item =
        MenuItem::with_id(app, "quit", "Quit Time Turner completely", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&open_item, &resume_item, &pause_item, &sep, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .tooltip("Time Turner")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
            "resume" => {
                let _ = app.emit("tray-action", "resume");
            }
            "pause" => {
                let _ = app.emit("tray-action", "pause");
            }
            "quit" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
                tauri::async_runtime::spawn(shutdown_and_exit(app.clone()));
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = reqwest::Client::builder()
        .user_agent("TimeTurner/2.3 (https://github.com/jmguardianx-dev/Time-Turner)")
        .timeout(Duration::from_secs(15))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let child = Arc::new(Mutex::new(None));
    let child_stdin = Arc::new(Mutex::new(None));
    let allow_exit = Arc::new(AtomicBool::new(false));
    let tray_hint_shown = Arc::new(AtomicBool::new(false));

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppRuntime {
            child: child.clone(),
            child_stdin: child_stdin.clone(),
            allow_exit: allow_exit.clone(),
            tray_hint_shown: tray_hint_shown.clone(),
            last_ipc: Arc::new(Mutex::new((1242, None))),
            http,
        })
        .setup(|app| {
            setup_tray(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let should_exit = app
                    .try_state::<AppRuntime>()
                    .map(|s| s.allow_exit.load(Ordering::SeqCst))
                    .unwrap_or(false);

                if !should_exit {
                    api.prevent_close();
                    let _ = window.hide();
                    if let Some(state) = app.try_state::<AppRuntime>() {
                        if !state.tray_hint_shown.swap(true, Ordering::SeqCst) {
                            let _ = app
                                .notification()
                                .builder()
                                .title("Time Turner is still running")
                                .body("Minimized near your Windows clock. Right-click the hourglass icon anytime to reopen or quit.")
                                .show();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_data_dir,
            load_json_store,
            save_json_store,
            detect_asf,
            find_existing_asf,
            is_engine_running,
            read_asf_log_tail,
            reset_bot_session,
            find_steam_login,
            download_asf,
            start_asf,
            send_asf_stdin,
            stop_asf,
            write_asf_config_file,
            read_asf_config_file,
            read_external_file,
            write_external_file,
            asf_request,
            search_steam_games,
            lookup_steam_games,
            show_notification,
            set_keep_awake,
            show_main_window,
            sleep_pc,
            shut_down_pc,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Time Turner");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_login_name_for_the_right_steam_id() {
        let vdf = "\"users\"\n{\n\t\"111\"\n\t{\n\t\t\"AccountName\"\t\t\"first\"\n\t}\n\t\"222\"\n\t{\n\t\t\"AccountName\"\t\t\"second\"\n\t\t\"PersonaName\"\t\t\"Nick\"\n\t}\n}";
        assert_eq!(account_name_from_vdf(vdf, "222").as_deref(), Some("second"));
        assert_eq!(account_name_from_vdf(vdf, "333"), None);
    }

    #[test]
    fn reads_store_details_and_skips_unknown_games() {
        let ok = json!({"620": {"success": true, "data": {"name": "Portal 2", "header_image": "https://x/h.jpg"}}});
        assert_eq!(parse_app_details(620, &ok).unwrap().name, "Portal 2");
        assert!(parse_app_details(1, &json!({"1": {"success": false}})).is_none());
    }

    #[test]
    fn picks_the_sharpest_artwork_and_skips_unknown_games() {
        let resp = json!({"response": {"store_items": [
            {"appid": 1, "name": "New", "assets": {"asset_url_format": "steam/apps/1/${FILENAME}?t=5",
                "header": "header.jpg", "main_capsule_2x": "ab/c_2x.jpg", "main_capsule": "c.jpg", "library_hero": "hero.jpg"}},
            {"appid": 2, "name": "Old", "assets": {"asset_url_format": "steam/apps/2/${FILENAME}", "header": "header.jpg", "main_capsule": "c.jpg"}},
            {"appid": 3, "success": 42}
        ]}});
        let items = parse_store_items(&resp);
        let base = "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps";
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].art_image, format!("{base}/1/ab/c_2x.jpg?t=5"));
        assert_eq!(items[0].hero_image, format!("{base}/1/hero.jpg?t=5"));
        assert_eq!(items[1].art_image, format!("{base}/2/c.jpg"));
        assert_eq!(items[1].hero_image, "");
    }
}
