use crate::activity_log::{self, LogLevel};
use crate::checks::{self, PreflightResult};
use crate::policy::SecurityReport;
use crate::profile::{self, ServerProfile};
use crate::ssh::{self, SshConfig};
use crate::tunnel::{self, TunnelConfig, TunnelStatus};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};

static DRY_RUN: AtomicBool = AtomicBool::new(false);

/// Validate a username to prevent command injection.
/// Only allows alphanumeric chars, hyphens, underscores, 1-32 chars.
fn validate_username(username: &str) -> Result<(), String> {
    if username.is_empty() || username.len() > 32 {
        return Err("Username must be between 1 and 32 characters.".to_string());
    }
    if !username.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Username may only contain letters, numbers, hyphens, and underscores.".to_string());
    }
    if username.starts_with('-') {
        return Err("Username must not start with a hyphen.".to_string());
    }
    Ok(())
}

// ─── Connection ───────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct ConnectionResult {
    pub success: bool,
    pub whoami: String,
    pub uname: String,
    pub message: String,
}

#[tauri::command]
pub fn test_connection(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<ConnectionResult, String> {
    activity_log::add_entry(
        LogLevel::Info,
        "Connection",
        &format!("Testing SSH connection to {}@{}:{}", username, host, port),
        None,
        None,
    );

    let config = SshConfig {
        host: host.clone(),
        port,
        username: username.clone(),
        key_path: key_path.clone(),
    };

    if DRY_RUN.load(Ordering::Relaxed) {
        activity_log::add_entry(
            LogLevel::DryRun,
            "Connection",
            "DRY RUN: Would connect via SSH and run: whoami, uname -a",
            Some(&format!("ssh -i {} -p {} {}@{}", key_path, port, username, host)),
            None,
        );
        return Ok(ConnectionResult {
            success: true,
            whoami: "(dry run)".to_string(),
            uname: "(dry run)".to_string(),
            message: "Dry run mode — no actual connection made.".to_string(),
        });
    }

    let session = ssh::connect(&config).map_err(|e| {
        activity_log::add_entry(
            LogLevel::Error,
            "Connection",
            &format!("Connection failed: {}", e),
            None,
            None,
        );
        e.to_string()
    })?;

    let whoami = ssh::exec_command(&session, "whoami").map_err(|e| e.to_string())?;
    let uname = ssh::exec_command(&session, "uname -a").map_err(|e| e.to_string())?;

    activity_log::add_entry(
        LogLevel::Command,
        "Connection",
        "Connection successful",
        Some("whoami && uname -a"),
        Some(&format!("{}\n{}", whoami.stdout, uname.stdout)),
    );

    let msg = format!("Connected as {} to {}", whoami.stdout, host);
    Ok(ConnectionResult {
        success: true,
        whoami: whoami.stdout,
        uname: uname.stdout,
        message: msg,
    })
}

// ─── Profiles ─────────────────────────────────────────────────

#[tauri::command]
pub fn save_profile(
    name: String,
    host: String,
    port: u16,
    username: String,
    key_path: String,
    is_tailscale_ip: bool,
) -> Result<ServerProfile, String> {
    let profile = ServerProfile {
        id: uuid::Uuid::new_v4().to_string(),
        name,
        host,
        port,
        username,
        key_path,
        is_tailscale_ip,
    };
    profile::save(&profile)?;
    activity_log::add_entry(
        LogLevel::Info,
        "Profile",
        &format!("Saved profile: {}", profile.name),
        None,
        None,
    );
    Ok(profile)
}

#[tauri::command]
pub fn load_profiles() -> Result<Vec<ServerProfile>, String> {
    profile::load_all()
}

#[tauri::command]
pub fn delete_profile(id: String) -> Result<(), String> {
    profile::delete(&id)?;
    activity_log::add_entry(
        LogLevel::Info,
        "Profile",
        &format!("Deleted profile: {}", id),
        None,
        None,
    );
    Ok(())
}

// ─── Preflight Audit ──────────────────────────────────────────

#[tauri::command]
pub fn run_preflight_audit(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<PreflightResult, String> {
    activity_log::add_entry(
        LogLevel::Info,
        "Preflight",
        "Starting preflight audit (read-only)",
        None,
        None,
    );

    let config = SshConfig { host, port, username, key_path };

    if DRY_RUN.load(Ordering::Relaxed) {
        activity_log::add_entry(
            LogLevel::DryRun,
            "Preflight",
            "DRY RUN: Would run read-only audit commands",
            None,
            None,
        );
        return Err("Dry run mode — preflight audit requires a real connection.".to_string());
    }

    let session = ssh::connect(&config).map_err(|e| e.to_string())?;
    let result = checks::run_preflight(&session).map_err(|e| e.to_string())?;

    activity_log::add_entry(
        LogLevel::Info,
        "Preflight",
        &format!("Preflight audit complete. {} checks run.", result.checks.len()),
        None,
        None,
    );

    Ok(result)
}

// ─── Tailscale ────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct TailscaleStatus {
    pub installed: bool,
    pub running: bool,
    pub tailscale_ip: Option<String>,
    pub status_output: String,
}

#[tauri::command]
pub fn check_tailscale(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<TailscaleStatus, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    let status = ssh::exec_command(&session, "tailscale status 2>&1").map_err(|e| e.to_string())?;
    let ip = ssh::exec_command(&session, "tailscale ip -4 2>/dev/null").map_err(|e| e.to_string())?;

    let installed = !status.stdout.contains("command not found") && !status.stderr.contains("command not found");
    let running = status.success && installed;
    let tailscale_ip = if ip.success && !ip.stdout.is_empty() {
        Some(ip.stdout.trim().to_string())
    } else {
        None
    };

    activity_log::add_entry(
        LogLevel::Command,
        "Tailscale",
        &format!(
            "Tailscale check: installed={}, running={}, IP={:?}",
            installed, running, tailscale_ip
        ),
        Some("tailscale status && tailscale ip -4"),
        Some(&status.stdout),
    );

    Ok(TailscaleStatus {
        installed,
        running,
        tailscale_ip,
        status_output: status.stdout,
    })
}

#[tauri::command]
pub fn get_tailscale_install_commands() -> Vec<String> {
    vec![
        "# Install Tailscale on Ubuntu/Debian".to_string(),
        "curl -fsSL https://tailscale.com/install.sh | sh".to_string(),
        "".to_string(),
        "# Start and authenticate Tailscale".to_string(),
        "sudo tailscale up".to_string(),
        "".to_string(),
        "# Verify Tailscale is working".to_string(),
        "tailscale status".to_string(),
        "tailscale ip -4".to_string(),
    ]
}

// ─── SSH Hardening ────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct SshConfigInfo {
    pub permit_root_login: String,
    pub password_authentication: String,
    pub listen_address: String,
    pub raw_config: String,
}

#[tauri::command]
pub fn get_ssh_config(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<SshConfigInfo, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    let raw = ssh::exec_command(
        &session,
        "cat /etc/ssh/sshd_config 2>/dev/null",
    )
    .map_err(|e| e.to_string())?;

    let mut permit_root = "not set".to_string();
    let mut password_auth = "not set".to_string();
    let mut listen_addr = "not set (defaults to 0.0.0.0)".to_string();

    for line in raw.stdout.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('#') || trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_lowercase();
        if lower.starts_with("permitrootlogin") {
            permit_root = trimmed.split_whitespace().nth(1).unwrap_or("unknown").to_string();
        } else if lower.starts_with("passwordauthentication") {
            password_auth = trimmed.split_whitespace().nth(1).unwrap_or("unknown").to_string();
        } else if lower.starts_with("listenaddress") {
            listen_addr = trimmed.split_whitespace().nth(1).unwrap_or("unknown").to_string();
        }
    }

    Ok(SshConfigInfo {
        permit_root_login: permit_root,
        password_authentication: password_auth,
        listen_address: listen_addr,
        raw_config: raw.stdout,
    })
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HardeningPreview {
    pub commands: Vec<String>,
    pub explanation: Vec<String>,
    pub new_user: Option<String>,
    pub tailscale_ip: Option<String>,
}

#[tauri::command]
pub fn preview_ssh_hardening(
    host: String,
    port: u16,
    username: String,
    key_path: String,
    new_username: String,
) -> Result<HardeningPreview, String> {
    validate_username(&new_username)?;

    let config = SshConfig {
        host: host.clone(),
        port,
        username,
        key_path,
    };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    // Get Tailscale IP
    let ts_ip_result = ssh::exec_command(&session, "tailscale ip -4 2>/dev/null")
        .map_err(|e| e.to_string())?;
    let ts_ip = if ts_ip_result.success && !ts_ip_result.stdout.is_empty() {
        Some(ts_ip_result.stdout.trim().to_string())
    } else {
        None
    };

    let mut commands = Vec::new();
    let mut explanation = Vec::new();

    // 1. Create non-root user
    commands.push(format!("sudo adduser --disabled-password --gecos '' {}", new_username));
    commands.push(format!("sudo usermod -aG sudo {}", new_username));
    explanation.push(format!("Create user '{}' with sudo access (no password login).", new_username));

    // 2. Copy SSH key to new user
    commands.push(format!("sudo mkdir -p /home/{}/.ssh", new_username));
    commands.push(format!("sudo cp ~/.ssh/authorized_keys /home/{}/.ssh/authorized_keys", new_username));
    commands.push(format!("sudo chown -R {}:{} /home/{}/.ssh", new_username, new_username, new_username));
    commands.push(format!("sudo chmod 700 /home/{}/.ssh", new_username));
    commands.push(format!("sudo chmod 600 /home/{}/.ssh/authorized_keys", new_username));
    explanation.push(format!("Copy your SSH public key to the new user so you can log in as '{}'.", new_username));

    // 3. Harden sshd_config via drop-in file
    let dropin_content = if let Some(ref ip) = ts_ip {
        format!(
            "# ClawGuard SSH Hardening (applied {})\nPermitRootLogin no\nPasswordAuthentication no\nListenAddress {}\n",
            chrono::Utc::now().format("%Y-%m-%d %H:%M UTC"),
            ip
        )
    } else {
        format!(
            "# ClawGuard SSH Hardening (applied {})\nPermitRootLogin no\nPasswordAuthentication no\n",
            chrono::Utc::now().format("%Y-%m-%d %H:%M UTC")
        )
    };

    commands.push("sudo mkdir -p /etc/ssh/sshd_config.d".to_string());
    commands.push(format!(
        "echo '{}' | sudo tee /etc/ssh/sshd_config.d/99-clawguard.conf",
        dropin_content.trim()
    ));
    explanation.push("Create a drop-in config to disable root login, disable passwords, and bind SSH to Tailscale IP.".to_string());

    // 4. Validate config before reloading
    commands.push("sudo sshd -t".to_string());
    explanation.push("Validate the new SSH configuration (does not apply yet).".to_string());

    // 5. Reload sshd
    commands.push("sudo systemctl reload sshd".to_string());
    explanation.push("Reload SSH daemon to apply changes. Existing connections stay alive.".to_string());

    activity_log::add_entry(
        LogLevel::Info,
        "SSH Hardening",
        "Generated SSH hardening preview",
        None,
        Some(&commands.join("\n")),
    );

    Ok(HardeningPreview {
        commands,
        explanation,
        new_user: Some(new_username),
        tailscale_ip: ts_ip,
    })
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HardeningResult {
    pub success: bool,
    pub message: String,
    pub steps: Vec<StepResult>,
    pub rolled_back: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StepResult {
    pub description: String,
    pub command: String,
    pub success: bool,
    pub output: String,
}

#[tauri::command]
pub fn apply_ssh_hardening(
    host: String,
    port: u16,
    username: String,
    key_path: String,
    new_username: String,
) -> Result<HardeningResult, String> {
    validate_username(&new_username)?;

    if DRY_RUN.load(Ordering::Relaxed) {
        activity_log::add_entry(
            LogLevel::DryRun,
            "SSH Hardening",
            "DRY RUN: Would apply SSH hardening changes",
            None,
            None,
        );
        return Ok(HardeningResult {
            success: true,
            message: "Dry run — no changes applied.".to_string(),
            steps: vec![],
            rolled_back: false,
        });
    }

    let config = SshConfig {
        host: host.clone(),
        port,
        username: username.clone(),
        key_path: key_path.clone(),
    };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;
    let mut steps = Vec::new();

    // Step 0: Backup current sshd_config
    let backup_cmd = "sudo cp /etc/ssh/sshd_config /etc/ssh/sshd_config.clawguard.bak";
    let backup = ssh::exec_command(&session, backup_cmd).map_err(|e| e.to_string())?;
    steps.push(StepResult {
        description: "Backup sshd_config".to_string(),
        command: backup_cmd.to_string(),
        success: backup.success,
        output: format!("{}\n{}", backup.stdout, backup.stderr),
    });
    if !backup.success {
        return Ok(HardeningResult {
            success: false,
            message: "Failed to backup sshd_config. Aborting.".to_string(),
            steps,
            rolled_back: false,
        });
    }

    // Step 1: Create user
    let user_check = ssh::exec_command(&session, &format!("id {} 2>/dev/null", new_username))
        .map_err(|e| e.to_string())?;
    if !user_check.success {
        let create_cmd = format!(
            "sudo adduser --disabled-password --gecos '' {} && sudo usermod -aG sudo {}",
            new_username, new_username
        );
        let create = ssh::exec_command(&session, &create_cmd).map_err(|e| e.to_string())?;
        steps.push(StepResult {
            description: format!("Create user '{}'", new_username),
            command: create_cmd,
            success: create.success,
            output: format!("{}\n{}", create.stdout, create.stderr),
        });
    } else {
        steps.push(StepResult {
            description: format!("User '{}' already exists", new_username),
            command: format!("id {}", new_username),
            success: true,
            output: user_check.stdout,
        });
    }

    // Step 2: Copy SSH keys
    let key_cmds = format!(
        "sudo mkdir -p /home/{u}/.ssh && sudo cp ~/.ssh/authorized_keys /home/{u}/.ssh/authorized_keys 2>/dev/null; sudo chown -R {u}:{u} /home/{u}/.ssh && sudo chmod 700 /home/{u}/.ssh && sudo chmod 600 /home/{u}/.ssh/authorized_keys",
        u = new_username
    );
    let key_result = ssh::exec_command(&session, &key_cmds).map_err(|e| e.to_string())?;
    steps.push(StepResult {
        description: "Copy SSH keys to new user".to_string(),
        command: key_cmds,
        success: key_result.success,
        output: format!("{}\n{}", key_result.stdout, key_result.stderr),
    });

    // Step 3: Get Tailscale IP
    let ts_ip_result = ssh::exec_command(&session, "tailscale ip -4 2>/dev/null")
        .map_err(|e| e.to_string())?;
    let ts_ip = if ts_ip_result.success && !ts_ip_result.stdout.is_empty() {
        ts_ip_result.stdout.trim().to_string()
    } else {
        String::new()
    };

    // Step 4: Write drop-in config
    let dropin = if !ts_ip.is_empty() {
        format!(
            "# ClawGuard SSH Hardening\\nPermitRootLogin no\\nPasswordAuthentication no\\nListenAddress {}",
            ts_ip
        )
    } else {
        "# ClawGuard SSH Hardening\\nPermitRootLogin no\\nPasswordAuthentication no".to_string()
    };
    let dropin_cmd = format!(
        "sudo mkdir -p /etc/ssh/sshd_config.d && echo -e '{}' | sudo tee /etc/ssh/sshd_config.d/99-clawguard.conf",
        dropin
    );
    let dropin_result = ssh::exec_command(&session, &dropin_cmd).map_err(|e| e.to_string())?;
    steps.push(StepResult {
        description: "Write SSH hardening config".to_string(),
        command: dropin_cmd,
        success: dropin_result.success,
        output: format!("{}\n{}", dropin_result.stdout, dropin_result.stderr),
    });

    // Step 5: Validate config
    let validate_cmd = "sudo sshd -t 2>&1";
    let validate = ssh::exec_command(&session, validate_cmd).map_err(|e| e.to_string())?;
    steps.push(StepResult {
        description: "Validate SSH configuration".to_string(),
        command: validate_cmd.to_string(),
        success: validate.success,
        output: format!("{}\n{}", validate.stdout, validate.stderr),
    });

    if !validate.success {
        // Rollback
        let rollback_cmd = "sudo rm -f /etc/ssh/sshd_config.d/99-clawguard.conf";
        let _ = ssh::exec_command(&session, rollback_cmd);
        activity_log::add_entry(
            LogLevel::Error,
            "SSH Hardening",
            "SSH config validation failed. Rolled back changes.",
            Some(validate_cmd),
            Some(&validate.stderr),
        );
        return Ok(HardeningResult {
            success: false,
            message: format!("SSH config validation failed: {}. Changes rolled back.", validate.stderr),
            steps,
            rolled_back: true,
        });
    }

    // Step 6: Reload sshd
    let reload_cmd = "sudo systemctl reload sshd 2>&1 || sudo systemctl reload ssh 2>&1";
    let reload = ssh::exec_command(&session, reload_cmd).map_err(|e| e.to_string())?;
    steps.push(StepResult {
        description: "Reload SSH daemon".to_string(),
        command: reload_cmd.to_string(),
        success: reload.success,
        output: format!("{}\n{}", reload.stdout, reload.stderr),
    });

    if !reload.success {
        // Rollback on reload failure
        let rollback_cmd = "sudo rm -f /etc/ssh/sshd_config.d/99-clawguard.conf && sudo systemctl reload sshd 2>/dev/null || sudo systemctl reload ssh 2>/dev/null";
        let _ = ssh::exec_command(&session, rollback_cmd);
        activity_log::add_entry(
            LogLevel::Error,
            "SSH Hardening",
            "SSH reload failed. Rolled back changes.",
            Some(reload_cmd),
            Some(&reload.stderr),
        );
        return Ok(HardeningResult {
            success: false,
            message: "SSH daemon reload failed. Changes rolled back.".to_string(),
            steps,
            rolled_back: true,
        });
    }

    activity_log::add_entry(
        LogLevel::Info,
        "SSH Hardening",
        "SSH hardening applied successfully",
        None,
        None,
    );

    Ok(HardeningResult {
        success: true,
        message: "SSH hardening applied and validated successfully.".to_string(),
        steps,
        rolled_back: false,
    })
}

#[tauri::command]
pub fn rollback_ssh_hardening(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<String, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    let rollback_cmd = "sudo rm -f /etc/ssh/sshd_config.d/99-clawguard.conf && sudo systemctl reload sshd 2>/dev/null || sudo systemctl reload ssh 2>/dev/null";
    let result = ssh::exec_command(&session, rollback_cmd).map_err(|e| e.to_string())?;

    activity_log::add_entry(
        LogLevel::Warn,
        "SSH Hardening",
        "SSH hardening rolled back",
        Some(rollback_cmd),
        Some(&result.stdout),
    );

    if result.success {
        Ok("Rollback successful. ClawGuard hardening config removed.".to_string())
    } else {
        Err(format!("Rollback may have failed: {}", result.stderr))
    }
}

// ─── Firewall ─────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct FirewallResult {
    pub listening_ports: String,
    pub public_exposure: Vec<ExposureCheck>,
    pub guidance: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExposureCheck {
    pub port: String,
    pub binding: String,
    pub exposed: bool,
    pub service: String,
}

#[tauri::command]
pub fn check_firewall(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<FirewallResult, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    let ss_result = ssh::exec_command(&session, "ss -tuln 2>/dev/null")
        .map_err(|e| e.to_string())?;

    let mut exposure = Vec::new();
    for line in ss_result.stdout.lines().skip(1) {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 5 {
            let local_addr = parts[4];
            let is_public = local_addr.starts_with("0.0.0.0:") || local_addr.starts_with("*:") || local_addr.starts_with(":::");
            if is_public {
                let port_str = local_addr.rsplit(':').next().unwrap_or("?");
                exposure.push(ExposureCheck {
                    port: port_str.to_string(),
                    binding: local_addr.to_string(),
                    exposed: true,
                    service: detect_service(port_str),
                });
            }
        }
    }

    let guidance = vec![
        "Set your VPS firewall to 'Default DROP all inbound'.".to_string(),
        "Allow UDP port 41641 for Tailscale WireGuard traffic.".to_string(),
        "Do NOT open port 22 publicly — SSH should go through Tailscale.".to_string(),
        "Do NOT open port 18789 or any OpenClaw ports publicly.".to_string(),
        "Check your hosting provider's firewall panel (Hostinger, DigitalOcean, etc.) — ClawGuard cannot automate provider firewalls.".to_string(),
    ];

    activity_log::add_entry(
        LogLevel::Command,
        "Firewall",
        &format!("Firewall check: {} publicly exposed ports found", exposure.len()),
        Some("ss -tuln"),
        Some(&ss_result.stdout),
    );

    Ok(FirewallResult {
        listening_ports: ss_result.stdout,
        public_exposure: exposure,
        guidance,
    })
}

fn detect_service(port: &str) -> String {
    match port {
        "22" => "SSH".to_string(),
        "80" => "HTTP".to_string(),
        "443" => "HTTPS".to_string(),
        "3000" => "Possible web app / OpenClaw".to_string(),
        "8080" => "HTTP alt / Possible gateway".to_string(),
        "18789" => "OpenClaw Dashboard".to_string(),
        _ => "Unknown".to_string(),
    }
}

// ─── OpenClaw ─────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct OpenClawStatus {
    pub installed: bool,
    pub running: bool,
    pub service_user: String,
    pub gateway_binding: String,
    pub dashboard_binding: String,
    pub env_permissions: String,
    pub details: String,
}

#[tauri::command]
pub fn check_openclaw(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<OpenClawStatus, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;

    // Check if OpenClaw is installed
    let installed_check = ssh::exec_command(
        &session,
        "which openclaw 2>/dev/null || ls /opt/openclaw/bin/openclaw 2>/dev/null || systemctl list-unit-files | grep openclaw || echo 'NOT_INSTALLED'",
    ).map_err(|e| e.to_string())?;
    let installed = !installed_check.stdout.contains("NOT_INSTALLED");

    // Check if running
    let running_check = ssh::exec_command(
        &session,
        "systemctl is-active openclaw 2>/dev/null || ps aux | grep -i openclaw | grep -v grep | head -3 || echo 'NOT_RUNNING'",
    ).map_err(|e| e.to_string())?;
    let running = !running_check.stdout.contains("NOT_RUNNING") && !running_check.stdout.contains("inactive");

    // Service user
    let user_check = ssh::exec_command(
        &session,
        "systemctl show openclaw --property=User 2>/dev/null || ps -eo user,comm | grep -i openclaw | grep -v grep | awk '{print $1}' | head -1 || echo 'unknown'",
    ).map_err(|e| e.to_string())?;

    // Gateway binding
    let gateway_check = ssh::exec_command(
        &session,
        "ss -tuln | grep -E ':(18789|3000|8080)' || echo 'NO_GATEWAY'",
    ).map_err(|e| e.to_string())?;

    // Env permissions
    let env_check = ssh::exec_command(
        &session,
        "find /opt/openclaw /home -name '.env' -exec stat -c '%a %U %n' {} \\; 2>/dev/null | head -5 || echo 'NO_ENV'",
    ).map_err(|e| e.to_string())?;

    activity_log::add_entry(
        LogLevel::Command,
        "OpenClaw",
        &format!("OpenClaw check: installed={}, running={}", installed, running),
        None,
        Some(&format!(
            "Install: {}\nRunning: {}\nUser: {}\nGateway: {}\nEnv: {}",
            installed_check.stdout,
            running_check.stdout,
            user_check.stdout,
            gateway_check.stdout,
            env_check.stdout
        )),
    );

    Ok(OpenClawStatus {
        installed,
        running,
        service_user: user_check.stdout.trim().to_string(),
        gateway_binding: gateway_check.stdout.trim().to_string(),
        dashboard_binding: gateway_check.stdout.trim().to_string(),
        env_permissions: env_check.stdout.trim().to_string(),
        details: format!(
            "Installed: {}\nRunning: {}\nUser: {}\nGateway: {}\nSecrets: {}",
            installed_check.stdout.trim(),
            running_check.stdout.trim(),
            user_check.stdout.trim(),
            gateway_check.stdout.trim(),
            env_check.stdout.trim()
        ),
    })
}

#[tauri::command]
pub fn get_openclaw_install_commands() -> Vec<String> {
    vec![
        "# Create a dedicated user for OpenClaw (if not done already)".to_string(),
        "sudo adduser --system --group --home /opt/openclaw openclaw".to_string(),
        "".to_string(),
        "# Install OpenClaw (follow the official instructions)".to_string(),
        "# Visit: https://openclaw.dev/docs/install".to_string(),
        "".to_string(),
        "# After installation, ensure it binds to localhost only:".to_string(),
        "# Edit /opt/openclaw/.env or the relevant config file:".to_string(),
        "#   HOST=127.0.0.1".to_string(),
        "#   GATEWAY_HOST=127.0.0.1".to_string(),
        "#   DASHBOARD_HOST=127.0.0.1".to_string(),
        "".to_string(),
        "# Set correct permissions on secrets".to_string(),
        "sudo chmod 600 /opt/openclaw/.env".to_string(),
        "sudo chown openclaw:openclaw /opt/openclaw/.env".to_string(),
        "".to_string(),
        "# Start OpenClaw".to_string(),
        "sudo systemctl enable openclaw".to_string(),
        "sudo systemctl start openclaw".to_string(),
    ]
}

// ─── Dashboard / Tunnel ───────────────────────────────────────

#[tauri::command]
pub fn start_ssh_tunnel(
    ssh_host: String,
    ssh_port: u16,
    ssh_user: String,
    ssh_key_path: String,
    local_port: u16,
    remote_port: u16,
) -> Result<TunnelStatus, String> {
    activity_log::add_entry(
        LogLevel::Info,
        "Tunnel",
        &format!(
            "Starting SSH tunnel: localhost:{} -> 127.0.0.1:{} via {}",
            local_port, remote_port, ssh_host
        ),
        Some(&format!(
            "ssh -N -L {}:127.0.0.1:{} -i {} -p {} {}@{}",
            local_port, remote_port, ssh_key_path, ssh_port, ssh_user, ssh_host
        )),
        None,
    );

    tunnel::start_tunnel(TunnelConfig {
        local_port,
        remote_host: "127.0.0.1".to_string(),
        remote_port,
        ssh_user,
        ssh_host,
        ssh_key_path,
        ssh_port,
    })
}

#[tauri::command]
pub fn stop_ssh_tunnel() -> Result<(), String> {
    activity_log::add_entry(
        LogLevel::Info,
        "Tunnel",
        "Stopping SSH tunnel",
        None,
        None,
    );
    tunnel::stop_tunnel()
}

#[tauri::command]
pub fn get_tunnel_status() -> TunnelStatus {
    tunnel::get_status()
}

// ─── Security Report ──────────────────────────────────────────

#[tauri::command]
pub fn generate_security_report(
    host: String,
    port: u16,
    username: String,
    key_path: String,
) -> Result<SecurityReport, String> {
    let config = SshConfig { host, port, username, key_path };
    let session = ssh::connect(&config).map_err(|e| e.to_string())?;
    let checks = checks::run_all_checks(&session).map_err(|e| e.to_string())?;
    let report = SecurityReport::compute(checks);

    activity_log::add_entry(
        LogLevel::Info,
        "Report",
        &format!(
            "Security report generated: {}% ({})",
            report.percentage, report.rating
        ),
        None,
        None,
    );

    Ok(report)
}

#[tauri::command]
pub fn export_report(report: SecurityReport, format: String) -> Result<String, String> {
    match format.as_str() {
        "json" => serde_json::to_string_pretty(&report)
            .map_err(|e| format!("Serialization error: {}", e)),
        "text" => {
            let mut out = String::new();
            out.push_str("╔══════════════════════════════════════════════════╗\n");
            out.push_str("║          ClawGuard Security Report               ║\n");
            out.push_str("╚══════════════════════════════════════════════════╝\n\n");
            out.push_str(&format!("Generated: {}\n", report.timestamp));
            out.push_str(&format!(
                "Score: {}/{} ({}%)\n",
                report.score, report.max_score, report.percentage
            ));
            out.push_str(&format!("Rating: {}\n\n", report.rating));
            out.push_str("─── Detailed Results ───\n\n");

            for check in &report.checks {
                let status_str = match check.status {
                    crate::policy::CheckStatus::Pass => "PASS",
                    crate::policy::CheckStatus::Warn => "WARN",
                    crate::policy::CheckStatus::Fail => "FAIL",
                    crate::policy::CheckStatus::Unknown => " ?? ",
                };
                out.push_str(&format!(
                    "[{}] {} ({})\n",
                    status_str, check.title, check.category
                ));
                out.push_str(&format!("      {}\n", check.detail.lines().next().unwrap_or("")));
                if matches!(check.status, crate::policy::CheckStatus::Fail | crate::policy::CheckStatus::Warn) {
                    out.push_str(&format!("      Fix: {}\n", check.remediation));
                }
                out.push('\n');
            }

            Ok(out)
        }
        _ => Err("Unsupported format. Use 'json' or 'text'.".to_string()),
    }
}

// ─── Activity Log ─────────────────────────────────────────────

#[tauri::command]
pub fn get_activity_log() -> Vec<activity_log::LogEntry> {
    activity_log::get_entries()
}

// ─── Dry Run Mode ─────────────────────────────────────────────

#[tauri::command]
pub fn set_dry_run(enabled: bool) -> bool {
    DRY_RUN.store(enabled, Ordering::Relaxed);
    activity_log::add_entry(
        if enabled { LogLevel::DryRun } else { LogLevel::Info },
        "System",
        &format!("Dry run mode: {}", if enabled { "ENABLED" } else { "DISABLED" }),
        None,
        None,
    );
    enabled
}

#[tauri::command]
pub fn get_dry_run() -> bool {
    DRY_RUN.load(Ordering::Relaxed)
}
