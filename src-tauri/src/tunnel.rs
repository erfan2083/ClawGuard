use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::Mutex;

static TUNNEL: once_cell::sync::Lazy<Mutex<Option<TunnelState>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(None));

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TunnelConfig {
    pub local_port: u16,
    pub remote_host: String,
    pub remote_port: u16,
    pub ssh_user: String,
    pub ssh_host: String,
    pub ssh_key_path: String,
    pub ssh_port: u16,
}

struct TunnelState {
    config: TunnelConfig,
    pid: u32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TunnelStatus {
    pub running: bool,
    pub local_port: Option<u16>,
    pub remote_host: Option<String>,
    pub remote_port: Option<u16>,
    pub pid: Option<u32>,
}

/// Start an SSH tunnel in the background.
pub fn start_tunnel(config: TunnelConfig) -> Result<TunnelStatus, String> {
    // Stop existing tunnel first
    let _ = stop_tunnel();

    let forward = format!(
        "{}:{}:{}",
        config.local_port, config.remote_host, config.remote_port
    );

    let mut cmd = Command::new("ssh");
    cmd.arg("-N")
        .arg("-L")
        .arg(&forward)
        .arg("-i")
        .arg(&config.ssh_key_path)
        .arg("-p")
        .arg(config.ssh_port.to_string())
        .arg("-o")
        .arg("StrictHostKeyChecking=accept-new")
        .arg("-o")
        .arg("ExitOnForwardFailure=yes")
        .arg(format!("{}@{}", config.ssh_user, config.ssh_host));

    let child = cmd.spawn().map_err(|e| format!("Failed to start SSH tunnel: {}", e))?;
    let pid = child.id();

    if let Ok(mut tunnel) = TUNNEL.lock() {
        *tunnel = Some(TunnelState {
            config: config.clone(),
            pid,
        });
    }

    // Give the tunnel a moment to establish
    std::thread::sleep(std::time::Duration::from_millis(500));

    // Check if process is still running
    let running = is_process_running(pid);

    Ok(TunnelStatus {
        running,
        local_port: Some(config.local_port),
        remote_host: Some(config.remote_host),
        remote_port: Some(config.remote_port),
        pid: Some(pid),
    })
}

/// Stop the running SSH tunnel.
pub fn stop_tunnel() -> Result<(), String> {
    if let Ok(mut tunnel) = TUNNEL.lock() {
        if let Some(state) = tunnel.take() {
            kill_process(state.pid);
        }
    }
    Ok(())
}

/// Get the current tunnel status.
pub fn get_status() -> TunnelStatus {
    if let Ok(tunnel) = TUNNEL.lock() {
        if let Some(ref state) = *tunnel {
            let running = is_process_running(state.pid);
            return TunnelStatus {
                running,
                local_port: Some(state.config.local_port),
                remote_host: Some(state.config.remote_host.clone()),
                remote_port: Some(state.config.remote_port),
                pid: Some(state.pid),
            };
        }
    }
    TunnelStatus {
        running: false,
        local_port: None,
        remote_host: None,
        remote_port: None,
        pid: None,
    }
}

fn is_process_running(pid: u32) -> bool {
    #[cfg(unix)]
    {
        unsafe { libc::kill(pid as i32, 0) == 0 }
    }
    #[cfg(not(unix))]
    {
        // On Windows, use tasklist or similar
        Command::new("tasklist")
            .arg("/FI")
            .arg(format!("PID eq {}", pid))
            .output()
            .map(|o| String::from_utf8_lossy(&o.stdout).contains(&pid.to_string()))
            .unwrap_or(false)
    }
}

fn kill_process(pid: u32) {
    #[cfg(unix)]
    {
        unsafe {
            libc::kill(pid as i32, libc::SIGTERM);
        }
    }
    #[cfg(not(unix))]
    {
        let _ = Command::new("taskkill")
            .arg("/PID")
            .arg(pid.to_string())
            .arg("/F")
            .output();
    }
}
