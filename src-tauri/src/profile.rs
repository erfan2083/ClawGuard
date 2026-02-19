use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerProfile {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub key_path: String,
    pub is_tailscale_ip: bool,
}

/// Get the profiles storage directory.
fn profiles_dir() -> Result<PathBuf, String> {
    let dir = dirs::config_dir()
        .ok_or("Could not determine config directory")?
        .join("clawguard")
        .join("profiles");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create profiles dir: {}", e))?;
    Ok(dir)
}

/// Save a server profile to disk.
pub fn save(profile: &ServerProfile) -> Result<(), String> {
    let dir = profiles_dir()?;
    let path = dir.join(format!("{}.json", profile.id));
    let json = serde_json::to_string_pretty(profile)
        .map_err(|e| format!("Serialization error: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write profile: {}", e))?;

    // Set restrictive permissions on the profile file (no secrets stored, but good practice)
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = fs::Permissions::from_mode(0o600);
        let _ = fs::set_permissions(&path, perms);
    }

    Ok(())
}

/// Load all saved profiles.
pub fn load_all() -> Result<Vec<ServerProfile>, String> {
    let dir = profiles_dir()?;
    let mut profiles = Vec::new();

    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed to read profiles dir: {}", e))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            let data = fs::read_to_string(&path)
                .map_err(|e| format!("Failed to read profile file: {}", e))?;
            if let Ok(profile) = serde_json::from_str::<ServerProfile>(&data) {
                profiles.push(profile);
            }
        }
    }
    Ok(profiles)
}

/// Delete a saved profile.
pub fn delete(id: &str) -> Result<(), String> {
    let dir = profiles_dir()?;
    let path = dir.join(format!("{}.json", id));
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to delete profile: {}", e))?;
    }
    Ok(())
}
