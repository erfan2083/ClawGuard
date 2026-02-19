use serde::{Deserialize, Serialize};

/// Severity of a check result.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CheckStatus {
    Pass,
    Warn,
    Fail,
    Unknown,
}

/// A single security check definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckDefinition {
    pub id: String,
    pub category: String,
    pub title: String,
    pub description: String,
    pub risk_if_failed: String,
    pub remediation: String,
    pub weight: u32,
}

/// Result of running a single check.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub id: String,
    pub category: String,
    pub title: String,
    pub status: CheckStatus,
    pub detail: String,
    pub risk_if_failed: String,
    pub remediation: String,
    pub weight: u32,
    pub commands_run: Vec<String>,
}

/// The overall security report.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityReport {
    pub score: u32,
    pub max_score: u32,
    pub percentage: u32,
    pub rating: String,
    pub rating_color: String,
    pub checks: Vec<CheckResult>,
    pub timestamp: String,
}

impl SecurityReport {
    pub fn compute(checks: Vec<CheckResult>) -> Self {
        let max_score: u32 = checks.iter().map(|c| c.weight).sum();
        let earned: u32 = checks
            .iter()
            .map(|c| match c.status {
                CheckStatus::Pass => c.weight,
                CheckStatus::Warn => c.weight / 2,
                _ => 0,
            })
            .sum();

        let percentage = if max_score > 0 {
            (earned * 100) / max_score
        } else {
            0
        };

        let (rating, rating_color) = match percentage {
            85..=100 => ("Secure".to_string(), "#22c55e".to_string()),
            60..=84 => ("Moderate Risk".to_string(), "#f59e0b".to_string()),
            _ => ("Exposed".to_string(), "#ef4444".to_string()),
        };

        SecurityReport {
            score: earned,
            max_score,
            percentage,
            rating,
            rating_color,
            checks,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }
}

/// Returns all check definitions for the MVP.
pub fn get_check_definitions() -> Vec<CheckDefinition> {
    vec![
        CheckDefinition {
            id: "tailscale_installed".to_string(),
            category: "Private Network".to_string(),
            title: "Tailscale installed and active".to_string(),
            description: "Tailscale provides a private WireGuard mesh network so your server is only reachable by authorized devices.".to_string(),
            risk_if_failed: "Server may be accessible from the public internet without VPN protection.".to_string(),
            remediation: "Install Tailscale and join your tailnet. See the Tailscale step for instructions.".to_string(),
            weight: 15,
        },
        CheckDefinition {
            id: "ssh_via_tailnet".to_string(),
            category: "Private Network".to_string(),
            title: "SSH accessible via Tailscale IP".to_string(),
            description: "SSH should listen only on the Tailscale interface, not on public IPs.".to_string(),
            risk_if_failed: "SSH exposed on public internet allows brute-force and credential attacks.".to_string(),
            remediation: "Configure sshd ListenAddress to your Tailscale IP in /etc/ssh/sshd_config.".to_string(),
            weight: 15,
        },
        CheckDefinition {
            id: "ssh_root_disabled".to_string(),
            category: "SSH Hardening".to_string(),
            title: "Root login disabled".to_string(),
            description: "Disabling root SSH login prevents direct root access and requires sudo for privilege escalation.".to_string(),
            risk_if_failed: "Root login allows attackers with the key to gain immediate full system control.".to_string(),
            remediation: "Set 'PermitRootLogin no' in /etc/ssh/sshd_config and use the SSH Hardening step.".to_string(),
            weight: 12,
        },
        CheckDefinition {
            id: "ssh_password_disabled".to_string(),
            category: "SSH Hardening".to_string(),
            title: "Password authentication disabled".to_string(),
            description: "Key-only authentication prevents brute-force password attacks.".to_string(),
            risk_if_failed: "Password auth exposes SSH to brute-force and credential-stuffing attacks.".to_string(),
            remediation: "Set 'PasswordAuthentication no' in /etc/ssh/sshd_config.".to_string(),
            weight: 12,
        },
        CheckDefinition {
            id: "ssh_listen_tailnet".to_string(),
            category: "SSH Hardening".to_string(),
            title: "SSH listens only on Tailscale interface".to_string(),
            description: "Restricting sshd to the Tailscale IP ensures it cannot be reached from the public internet.".to_string(),
            risk_if_failed: "SSH listening on 0.0.0.0 or public IPs is reachable by anyone on the internet.".to_string(),
            remediation: "Set 'ListenAddress <tailscale-ip>' in /etc/ssh/sshd_config.".to_string(),
            weight: 14,
        },
        CheckDefinition {
            id: "openclaw_gateway_localhost".to_string(),
            category: "OpenClaw".to_string(),
            title: "OpenClaw gateway bound to 127.0.0.1".to_string(),
            description: "The OpenClaw gateway must bind to localhost to prevent public access.".to_string(),
            risk_if_failed: "Gateway on 0.0.0.0 allows anyone to interact with your AI agent.".to_string(),
            remediation: "Configure OpenClaw gateway to bind to 127.0.0.1 in its configuration.".to_string(),
            weight: 14,
        },
        CheckDefinition {
            id: "openclaw_dashboard_localhost".to_string(),
            category: "OpenClaw".to_string(),
            title: "Dashboard not publicly exposed".to_string(),
            description: "The OpenClaw dashboard must only be accessible via SSH tunnel, never directly from the internet.".to_string(),
            risk_if_failed: "Public dashboard exposes your agent's controls and data to attackers.".to_string(),
            remediation: "Ensure dashboard binds to 127.0.0.1 and access it only through an SSH tunnel.".to_string(),
            weight: 10,
        },
        CheckDefinition {
            id: "openclaw_nonroot".to_string(),
            category: "OpenClaw".to_string(),
            title: "OpenClaw runs as non-root user".to_string(),
            description: "Running services as non-root limits the blast radius if the service is compromised.".to_string(),
            risk_if_failed: "A compromised root-level service gives attackers full system control.".to_string(),
            remediation: "Create a dedicated user (e.g., 'clawadmin') and run OpenClaw under that user.".to_string(),
            weight: 10,
        },
        CheckDefinition {
            id: "secrets_permissions".to_string(),
            category: "Secrets".to_string(),
            title: "Secret files have safe permissions".to_string(),
            description: "Files containing API keys, tokens, and .env files must be readable only by their owner (chmod 600).".to_string(),
            risk_if_failed: "World-readable secrets allow any user on the system to steal credentials.".to_string(),
            remediation: "Run: chmod 600 on all .env files and secret-containing files.".to_string(),
            weight: 8,
        },
    ]
}
