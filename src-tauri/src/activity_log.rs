use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::AppHandle;

static LOG: once_cell::sync::Lazy<Mutex<Vec<LogEntry>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(Vec::new()));

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub timestamp: String,
    pub level: LogLevel,
    pub category: String,
    pub message: String,
    /// The command that was run, if any. Secrets are redacted.
    pub command: Option<String>,
    /// Raw output (truncated for display).
    pub output: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LogLevel {
    Info,
    Warn,
    Error,
    Command,
    DryRun,
}

pub fn init_log(_app: &AppHandle) {
    // Clear any stale entries on startup
    if let Ok(mut log) = LOG.lock() {
        log.clear();
        log.push(LogEntry {
            timestamp: Utc::now().to_rfc3339(),
            level: LogLevel::Info,
            category: "System".to_string(),
            message: "ClawGuard started".to_string(),
            command: None,
            output: None,
        });
    }
}

pub fn add_entry(level: LogLevel, category: &str, message: &str, command: Option<&str>, output: Option<&str>) {
    if let Ok(mut log) = LOG.lock() {
        log.push(LogEntry {
            timestamp: Utc::now().to_rfc3339(),
            level,
            category: category.to_string(),
            message: redact_secrets(message),
            command: command.map(|c| redact_secrets(c)),
            output: output.map(|o| {
                let redacted = redact_secrets(o);
                // Truncate very long output for the log
                if redacted.len() > 2000 {
                    format!("{}... [truncated]", &redacted[..2000])
                } else {
                    redacted
                }
            }),
        });
    }
}

pub fn get_entries() -> Vec<LogEntry> {
    if let Ok(log) = LOG.lock() {
        log.clone()
    } else {
        Vec::new()
    }
}

/// Pre-compiled regex patterns for secret redaction.
static SECRET_PATTERNS: once_cell::sync::Lazy<[(regex::Regex, &str); 2]> =
    once_cell::sync::Lazy::new(|| [
        (regex::Regex::new(r"(?i)(password|passwd|secret|token|api_key|apikey)\s*[=:]\s*\S+").unwrap(), "$1=***REDACTED***"),
        (regex::Regex::new(r"(?i)(Authorization:\s*Bearer\s+)\S+").unwrap(), "${1}***REDACTED***"),
    ]);

/// Redact potential secrets from log strings.
fn redact_secrets(input: &str) -> String {
    let mut result = input.to_string();
    for (re, replacement) in SECRET_PATTERNS.iter() {
        result = re.replace_all(&result, *replacement).to_string();
    }
    result
}
