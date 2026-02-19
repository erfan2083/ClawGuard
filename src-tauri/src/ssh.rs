use serde::{Deserialize, Serialize};
use ssh2::Session;
use std::io::Read;
use std::net::TcpStream;
use std::path::Path;
use std::time::Duration;

/// Represents an SSH connection configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SshConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub key_path: String,
}

/// Result of executing a remote command.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub command: String,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub success: bool,
}

/// Errors that can occur during SSH operations.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SshError {
    pub message: String,
    pub detail: Option<String>,
}

impl std::fmt::Display for SshError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)?;
        if let Some(ref detail) = self.detail {
            write!(f, ": {}", detail)?;
        }
        Ok(())
    }
}

impl From<ssh2::Error> for SshError {
    fn from(e: ssh2::Error) -> Self {
        SshError {
            message: "SSH error".to_string(),
            detail: Some(e.to_string()),
        }
    }
}

impl From<std::io::Error> for SshError {
    fn from(e: std::io::Error) -> Self {
        SshError {
            message: "I/O error".to_string(),
            detail: Some(e.to_string()),
        }
    }
}

/// Create an SSH session to the given host using key-based authentication.
pub fn connect(config: &SshConfig) -> Result<Session, SshError> {
    let addr = format!("{}:{}", config.host, config.port);
    let tcp = TcpStream::connect_timeout(
        &addr.parse().map_err(|e: std::net::AddrParseError| SshError {
            message: "Invalid address".to_string(),
            detail: Some(e.to_string()),
        })?,
        Duration::from_secs(10),
    )?;

    let mut sess = Session::new()?;
    sess.set_tcp_stream(tcp);
    sess.handshake()?;

    let key_path = Path::new(&config.key_path);
    if !key_path.exists() {
        return Err(SshError {
            message: "SSH key file not found".to_string(),
            detail: Some(format!("Path: {}", config.key_path)),
        });
    }

    sess.userauth_pubkey_file(&config.username, None, key_path, None)
        .map_err(|e| SshError {
            message: "Authentication failed".to_string(),
            detail: Some(format!(
                "Could not authenticate as '{}' with key '{}': {}",
                config.username, config.key_path, e
            )),
        })?;

    if !sess.authenticated() {
        return Err(SshError {
            message: "Authentication failed".to_string(),
            detail: Some("Session not authenticated after key auth attempt".to_string()),
        });
    }

    Ok(sess)
}

/// Execute a command on a remote server via an existing SSH session.
pub fn exec_command(session: &Session, command: &str) -> Result<CommandResult, SshError> {
    let mut channel = session.channel_session()?;
    channel.exec(command)?;

    let mut stdout = String::new();
    channel.read_to_string(&mut stdout)?;

    let mut stderr = String::new();
    channel.stderr().read_to_string(&mut stderr)?;

    channel.wait_close()?;
    let exit_code = channel.exit_status()?;

    Ok(CommandResult {
        command: command.to_string(),
        stdout: stdout.trim().to_string(),
        stderr: stderr.trim().to_string(),
        exit_code,
        success: exit_code == 0,
    })
}

/// Execute multiple commands and return all results.
pub fn exec_commands(
    session: &Session,
    commands: &[&str],
) -> Result<Vec<CommandResult>, SshError> {
    let mut results = Vec::new();
    for cmd in commands {
        results.push(exec_command(session, cmd)?);
    }
    Ok(results)
}

/// Read a remote file's contents.
pub fn read_remote_file(session: &Session, path: &str) -> Result<String, SshError> {
    let result = exec_command(session, &format!("cat {}", path))?;
    if result.success {
        Ok(result.stdout)
    } else {
        Err(SshError {
            message: format!("Failed to read file: {}", path),
            detail: Some(result.stderr),
        })
    }
}

/// Check file permissions (returns octal string like "600").
pub fn check_file_permissions(session: &Session, path: &str) -> Result<String, SshError> {
    let result = exec_command(session, &format!("stat -c '%a' {} 2>/dev/null", path))?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(SshError {
            message: format!("Failed to check permissions for: {}", path),
            detail: Some(result.stderr),
        })
    }
}

/// Check the owner of a file.
pub fn check_file_owner(session: &Session, path: &str) -> Result<String, SshError> {
    let result = exec_command(session, &format!("stat -c '%U' {} 2>/dev/null", path))?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(SshError {
            message: format!("Failed to check owner for: {}", path),
            detail: Some(result.stderr),
        })
    }
}
