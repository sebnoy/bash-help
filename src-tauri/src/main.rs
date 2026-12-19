// Sous Windows, évite d'ouvrir une console derrière l'application.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
mod linux;

use std::fs::OpenOptions;
use std::io::Write;
#[cfg(target_os = "linux")]
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::webview::PageLoadEvent;
use tauri::{Manager, WebviewWindowBuilder};

/// Écrit les favoris dans le dossier Téléchargements, sans jamais remplacer un fichier.
#[tauri::command]
fn save_favorites(app: tauri::AppHandle, json: String) -> Result<String, String> {
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| e.to_string())?;
    for n in 1..1000 {
        let suffix = if n == 1 { String::new() } else { format!("-{n}") };
        let path = dir.join(format!("bash-help-favoris{suffix}.json"));
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                file.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
                return Ok(path.display().to_string());
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("trop de sauvegardes".into())
}

/// Un nom de manuel ordinaire : ni chemin, ni option.
#[cfg(target_os = "linux")]
fn is_page_name(name: &str) -> bool {
    name.len() < 80
        && name.starts_with(|c: char| c.is_ascii_alphanumeric())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || "._+-".contains(c))
}

/// Renvoie le premier manuel trouvé (nom, texte). Lance seulement « man », jamais la commande.
#[cfg(target_os = "linux")]
#[tauri::command(async)]
fn read_manual(pages: Vec<String>, lang: String) -> Option<(String, String)> {
    let locale = if lang == "fr" { "fr_FR.UTF-8" } else { "C.UTF-8" };
    pages.into_iter().filter(|p| is_page_name(p)).find_map(|page| {
        let output = Command::new("man")
            .args(["-L", locale, "-E", "UTF-8", "-S", "1:8:6", "--nh", "--nj", "-P", "cat", "--", &page])
            .env("MANWIDTH", "120")
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .ok()?;
        let text = String::from_utf8_lossy(&output.stdout).into_owned();
        (output.status.success() && !text.trim().is_empty()).then_some((page, text))
    })
}

/// Windows n'a pas de manuels « man » : rien à lire.
#[cfg(not(target_os = "linux"))]
#[tauri::command(async)]
fn read_manual(pages: Vec<String>, lang: String) -> Option<(String, String)> {
    let _ = (pages, lang);
    None
}

/// « bash-help --selection » explique le texte sélectionné dans une autre fenêtre.
const SELECTION: &str = "--selection";
const EXPLAIN_SELECTION: &str = "globalThis.bashHelpSelection?.()";

fn main() {
    let pending = AtomicBool::new(std::env::args().any(|a| a == SELECTION));
    tauri::Builder::default()
        // Un second lancement ramène la fenêtre déjà ouverte.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                // Sous Wayland, seule une fenêtre qui s'affiche peut passer au premier plan.
                let _ = window.hide();
                let _ = window.show();
                let _ = window.set_focus();
                if args.iter().any(|a| a == SELECTION) {
                    let _ = window.eval(EXPLAIN_SELECTION);
                }
            }
        }))
        .invoke_handler(tauri::generate_handler![
            save_favorites,
            read_manual,
            #[cfg(target_os = "linux")]
            linux::read_selection,
            #[cfg(target_os = "linux")]
            linux::shortcut_keys,
            #[cfg(target_os = "linux")]
            linux::set_shortcut
        ])
        .setup(move |app| {
            let config = app.config().app.windows[0].clone();
            WebviewWindowBuilder::from_config(app.handle(), &config)?
                .enable_clipboard_access() // nécessaire au bouton « Copier »
                .on_page_load(move |window, page| {
                    if page.event() == PageLoadEvent::Finished && pending.swap(false, Ordering::Relaxed) {
                        let _ = window.eval(EXPLAIN_SELECTION);
                    }
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("impossible de lancer bash-help");
}
