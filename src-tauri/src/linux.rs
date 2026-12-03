//! Texte sélectionné et raccourci clavier GNOME.

use std::path::Path;
use std::process::Command;
use std::sync::mpsc;
use std::time::Duration;

/// Texte sélectionné dans une autre fenêtre (celui que colle le clic du milieu).
#[tauri::command(async)]
pub fn read_selection(app: tauri::AppHandle) -> Option<String> {
    let (tx, rx) = mpsc::channel();
    app.run_on_main_thread(move || {
        let primary = gtk::Clipboard::get(&gtk::gdk::SELECTION_PRIMARY);
        primary.request_text(move |_, text| {
            let _ = tx.send(text.map(|t| t.to_string()));
        });
    })
    .ok()?;
    rx.recv_timeout(Duration::from_secs(1)).ok()?
}

const SCHEMA: &str = "org.gnome.settings-daemon.plugins.media-keys";
const PATH: &str = "/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/bash-help/";

fn gsettings(args: &[&str]) -> Result<String, String> {
    let output = Command::new("gsettings").args(args).output().map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
    }
}

/// « ['/a/', '/b/'] » ou « @as [] ».
fn parse_list(text: &str) -> Vec<String> {
    text.split('\'').skip(1).step_by(2).map(String::from).collect()
}

fn format_list(list: &[String]) -> String {
    let items: Vec<String> = list.iter().map(|p| format!("'{p}'")).collect();
    format!("[{}]", items.join(", "))
}

/// Touches du raccourci, vide s'il est désactivé, ou None hors de GNOME.
#[tauri::command(async)]
pub fn shortcut_keys() -> Option<String> {
    if !std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default().contains("GNOME") {
        return None;
    }
    let list = parse_list(&gsettings(&["get", SCHEMA, "custom-keybindings"]).ok()?);
    if !list.iter().any(|p| p == PATH) {
        return Some(String::new());
    }
    let keys = gsettings(&["get", &format!("{SCHEMA}.custom-keybinding:{PATH}"), "binding"]).ok()?;
    Some(keys.trim_matches('\'').to_string())
}

/// Ajoute ou retire le raccourci, sans toucher aux autres raccourcis de l'utilisateur.
#[tauri::command(async)]
pub fn set_shortcut(on: bool) -> Result<(), String> {
    let mut list = parse_list(&gsettings(&["get", SCHEMA, "custom-keybindings"])?);
    let entry = format!("{SCHEMA}.custom-keybinding:{PATH}");
    list.retain(|p| p != PATH);
    if on {
        let installed = "/usr/bin/bash-help";
        let program = if Path::new(installed).exists() {
            installed.to_string()
        } else {
            std::env::current_exe().map_err(|e| e.to_string())?.display().to_string()
        };
        gsettings(&["set", &entry, "name", "bash-help"])?;
        gsettings(&["set", &entry, "command", &format!("{program} --selection")])?;
        gsettings(&["set", &entry, "binding", "<Super>b"])?;
        list.push(PATH.to_string());
    }
    gsettings(&["set", SCHEMA, "custom-keybindings", &format_list(&list)])?;
    if !on {
        for key in ["name", "command", "binding"] {
            gsettings(&["reset", &entry, key])?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_other_shortcuts() {
        assert!(parse_list("@as []").is_empty());
        let list = parse_list("['/a/', '/b/']");
        assert_eq!(list, ["/a/", "/b/"]);
        assert_eq!(format_list(&list), "['/a/', '/b/']");
        assert_eq!(format_list(&[]), "[]");
    }
}
