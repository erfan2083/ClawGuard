use crate::policy::{CheckResult, CheckStatus, get_check_definitions};
use crate::ssh::{self, SshError};
use ssh2::Session;

/// Run all security checks against the server and return results.
pub fn run_all_checks(session: &Session) -> Result<Vec<CheckResult>, SshError> {
    let defs = get_check_definitions();
    let mut results = Vec::new();

    for def in &defs {
        let result = match def.id.as_str() {
            "tailscale_installed" => check_tailscale_installed(session, def),
            "ssh_via_tailnet" => check_ssh_via_tailnet(session, def),
            "ssh_root_disabled" => check_ssh_root_disabled(session, def),
            "ssh_password_disabled" => check_ssh_password_disabled(session, def),
            "ssh_listen_tailnet" => check_ssh_listen_tailnet(session, def),
            "openclaw_gateway_localhost" => check_openclaw_gateway(session, def),
            "openclaw_dashboard_localhost" => check_openclaw_dashboard(session, def),
            "openclaw_nonroot" => check_openclaw_nonroot(session, def),
            "secrets_permissions" => check_secrets_permissions(session, def),
            _ => CheckResult {
                id: def.id.clone(),
                category: def.category.clone(),
                title: def.title.clone(),
                status: CheckStatus::Unknown,
                detail: "Check not implemented".to_string(),
                risk_if_failed: def.risk_if_failed.clone(),
                remediation: def.remediation.clone(),
                weight: def.weight,
                commands_run: vec![],
            },
        };
        results.push(result);
    }

    Ok(results)
}

fn check_tailscale_installed(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd = "tailscale status 2>/dev/null && tailscale ip -4 2>/dev/null";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) if r.success => CheckResult {
            id: def.id.clone(),
            category: def.category.clone(),
            title: def.title.clone(),
            status: CheckStatus::Pass,
            detail: format!("Tailscale is active. Output:\n{}", r.stdout),
            risk_if_failed: def.risk_if_failed.clone(),
            remediation: def.remediation.clone(),
            weight: def.weight,
            commands_run: vec![cmd.to_string()],
        },
        _ => CheckResult {
            id: def.id.clone(),
            category: def.category.clone(),
            title: def.title.clone(),
            status: CheckStatus::Fail,
            detail: "Tailscale is not installed or not running.".to_string(),
            risk_if_failed: def.risk_if_failed.clone(),
            remediation: def.remediation.clone(),
            weight: def.weight,
            commands_run: vec![cmd.to_string()],
        },
    }
}

fn check_ssh_via_tailnet(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    // Check if the connected IP is a Tailscale IP (100.x.x.x range)
    let cmd = "tailscale ip -4 2>/dev/null";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) if r.success => {
            let ts_ip = r.stdout.trim().to_string();
            if ts_ip.starts_with("100.") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("Tailscale IP detected: {}", ts_ip),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Warn,
                    detail: format!("Tailscale IP '{}' does not look like a standard CGNAT range.", ts_ip),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        _ => CheckResult {
            id: def.id.clone(),
            category: def.category.clone(),
            title: def.title.clone(),
            status: CheckStatus::Fail,
            detail: "Could not determine Tailscale IP. Tailscale may not be active.".to_string(),
            risk_if_failed: def.risk_if_failed.clone(),
            remediation: def.remediation.clone(),
            weight: def.weight,
            commands_run: vec![cmd.to_string()],
        },
    }
}

fn check_ssh_root_disabled(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd = "grep -i '^PermitRootLogin' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || echo 'NOT_FOUND'";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = r.stdout.to_lowercase();
            if output.contains("permitrootlogin no") || output.contains("permitrootlogin prohibit-password") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("Root login is disabled.\n{}", r.stdout),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else if output.contains("not_found") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Warn,
                    detail: "PermitRootLogin not explicitly set (defaults may vary by OS).".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!("Root login appears to be enabled.\n{}", r.stdout),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn check_ssh_password_disabled(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd = "grep -i '^PasswordAuthentication' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || echo 'NOT_FOUND'";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = r.stdout.to_lowercase();
            if output.contains("passwordauthentication no") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("Password authentication is disabled.\n{}", r.stdout),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else if output.contains("not_found") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Warn,
                    detail: "PasswordAuthentication not explicitly set. Many distros default to 'yes'.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!("Password authentication appears enabled.\n{}", r.stdout),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn check_ssh_listen_tailnet(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd_listen = "grep -i '^ListenAddress' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || echo 'NOT_FOUND'";
    let cmd_ts_ip = "tailscale ip -4 2>/dev/null || echo 'NO_TAILSCALE'";
    let listen_res = ssh::exec_command(session, cmd_listen);
    let ts_res = ssh::exec_command(session, cmd_ts_ip);

    let commands = vec![cmd_listen.to_string(), cmd_ts_ip.to_string()];

    match (listen_res, ts_res) {
        (Ok(listen), Ok(ts)) => {
            let listen_out = listen.stdout.to_lowercase();
            let ts_ip = ts.stdout.trim().to_string();

            if listen_out.contains("not_found") || listen_out.contains("0.0.0.0") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!(
                        "SSH is listening on all interfaces or ListenAddress not set.\nListenAddress config: {}\nTailscale IP: {}",
                        listen.stdout, ts_ip
                    ),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: if ts_ip.starts_with("100.") {
                        format!("Set 'ListenAddress {}' in /etc/ssh/sshd_config", ts_ip)
                    } else {
                        def.remediation.clone()
                    },
                    weight: def.weight,
                    commands_run: commands,
                }
            } else if !ts_ip.is_empty() && ts_ip.starts_with("100.") && listen_out.contains(&ts_ip) {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("SSH listens only on Tailscale IP: {}", ts_ip),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: commands,
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Warn,
                    detail: format!(
                        "SSH ListenAddress is set but may not be restricted to Tailscale.\nConfig: {}\nTailscale IP: {}",
                        listen.stdout, ts_ip
                    ),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: commands,
                }
            }
        }
        _ => CheckResult {
            id: def.id.clone(),
            category: def.category.clone(),
            title: def.title.clone(),
            status: CheckStatus::Unknown,
            detail: "Could not check SSH listen addresses.".to_string(),
            risk_if_failed: def.risk_if_failed.clone(),
            remediation: def.remediation.clone(),
            weight: def.weight,
            commands_run: commands,
        },
    }
}

fn check_openclaw_gateway(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    // Check if OpenClaw gateway is listening and on which address
    let cmd = "ss -tuln 2>/dev/null | grep -E ':(18789|3000|8080)' || echo 'NO_OPENCLAW_PORTS'";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = &r.stdout;
            if output.contains("NO_OPENCLAW_PORTS") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Unknown,
                    detail: "OpenClaw gateway ports not detected. OpenClaw may not be running.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: "Install and configure OpenClaw first, then re-check.".to_string(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else if output.contains("127.0.0.1") && !output.contains("0.0.0.0") && !output.contains(":::") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("OpenClaw gateway is bound to localhost only.\n{}", output),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!("OpenClaw gateway may be publicly accessible!\n{}", output),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn check_openclaw_dashboard(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd = "ss -tuln 2>/dev/null | grep -E ':18789' || echo 'NO_DASHBOARD_PORT'";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = &r.stdout;
            if output.contains("NO_DASHBOARD_PORT") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Unknown,
                    detail: "Dashboard port 18789 not detected. OpenClaw may not be running.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else if output.contains("127.0.0.1:18789") && !output.contains("0.0.0.0:18789") && !output.contains(":::18789") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: "Dashboard binds to 127.0.0.1:18789 only (localhost). Access via SSH tunnel.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!("Dashboard appears publicly exposed!\n{}", output),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn check_openclaw_nonroot(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    let cmd = "ps -eo user,comm 2>/dev/null | grep -i 'openclaw\\|open-claw\\|open_claw' || systemctl show openclaw --property=User 2>/dev/null || echo 'NOT_FOUND'";
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = &r.stdout;
            if output.contains("NOT_FOUND") || output.trim().is_empty() {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Unknown,
                    detail: "OpenClaw process not found. It may not be installed or running.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else if output.contains("root") {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Fail,
                    detail: format!("OpenClaw appears to be running as root!\n{}", output),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Pass,
                    detail: format!("OpenClaw is running as a non-root user.\n{}", output),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn check_secrets_permissions(
    session: &Session,
    def: &crate::policy::CheckDefinition,
) -> CheckResult {
    // Check common locations for .env and secret files
    let cmd = r#"find /home /opt /srv -name '.env' -o -name '*.env' -o -name 'secrets.*' -o -name '*.key' 2>/dev/null | head -20 | while read f; do stat -c '%a %U %n' "$f" 2>/dev/null; done || echo 'NO_SECRETS_FOUND'"#;
    let res = ssh::exec_command(session, cmd);
    match res {
        Ok(r) => {
            let output = &r.stdout;
            if output.contains("NO_SECRETS_FOUND") || output.trim().is_empty() {
                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: CheckStatus::Unknown,
                    detail: "No secret files found to check.".to_string(),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            } else {
                // Parse permissions and check they are 600 or stricter
                let mut all_safe = true;
                let mut details = Vec::new();
                for line in output.lines() {
                    let parts: Vec<&str> = line.splitn(3, ' ').collect();
                    if parts.len() >= 3 {
                        let perms = parts[0];
                        let owner = parts[1];
                        let file = parts[2];
                        let safe = perms == "600" || perms == "400" || perms == "700";
                        if !safe {
                            all_safe = false;
                        }
                        details.push(format!(
                            "{} {} {} {}",
                            if safe { "PASS" } else { "FAIL" },
                            perms,
                            owner,
                            file
                        ));
                    }
                }

                CheckResult {
                    id: def.id.clone(),
                    category: def.category.clone(),
                    title: def.title.clone(),
                    status: if all_safe {
                        CheckStatus::Pass
                    } else {
                        CheckStatus::Fail
                    },
                    detail: details.join("\n"),
                    risk_if_failed: def.risk_if_failed.clone(),
                    remediation: def.remediation.clone(),
                    weight: def.weight,
                    commands_run: vec![cmd.to_string()],
                }
            }
        }
        Err(e) => make_error_result(def, &e.to_string(), cmd),
    }
}

fn make_error_result(
    def: &crate::policy::CheckDefinition,
    error: &str,
    cmd: &str,
) -> CheckResult {
    CheckResult {
        id: def.id.clone(),
        category: def.category.clone(),
        title: def.title.clone(),
        status: CheckStatus::Unknown,
        detail: format!("Error running check: {}", error),
        risk_if_failed: def.risk_if_failed.clone(),
        remediation: def.remediation.clone(),
        weight: def.weight,
        commands_run: vec![cmd.to_string()],
    }
}

/// Run preflight audit — a subset of checks + OS detection + listening ports.
pub fn run_preflight(session: &Session) -> Result<PreflightResult, SshError> {
    // OS detection
    let os_info = ssh::exec_command(session, "cat /etc/os-release 2>/dev/null | head -5")?;
    let uname = ssh::exec_command(session, "uname -a")?;
    let whoami = ssh::exec_command(session, "whoami")?;

    // Listening ports
    let ports = ssh::exec_command(session, "ss -tuln 2>/dev/null")?;

    // SSH config
    let ssh_config = ssh::exec_command(
        session,
        "grep -E '^(PermitRootLogin|PasswordAuthentication|ListenAddress)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null || echo 'Could not read sshd_config'",
    )?;

    // Tailscale
    let tailscale = ssh::exec_command(session, "tailscale status 2>/dev/null && echo '---TSIP---' && tailscale ip -4 2>/dev/null || echo 'TAILSCALE_NOT_FOUND'")?;

    // OpenClaw
    let openclaw = ssh::exec_command(
        session,
        "systemctl is-active openclaw 2>/dev/null || ps aux | grep -i openclaw | grep -v grep || echo 'OPENCLAW_NOT_FOUND'",
    )?;

    // Run security checks
    let checks = run_all_checks(session)?;

    Ok(PreflightResult {
        os_info: os_info.stdout,
        uname: uname.stdout,
        current_user: whoami.stdout,
        listening_ports: ports.stdout,
        ssh_config: ssh_config.stdout,
        tailscale_status: tailscale.stdout,
        openclaw_status: openclaw.stdout,
        checks,
    })
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PreflightResult {
    pub os_info: String,
    pub uname: String,
    pub current_user: String,
    pub listening_ports: String,
    pub ssh_config: String,
    pub tailscale_status: String,
    pub openclaw_status: String,
    pub checks: Vec<CheckResult>,
}
