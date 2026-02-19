# ClawGuard

Secure deployment assistant for OpenClaw on VPS infrastructure. ClawGuard provides step-by-step guidance, automated verification, and limited safe automation to help users deploy and operate OpenClaw with defense-in-depth security.

## Architecture

- **Desktop GUI**: Tauri v2 (Rust backend + React/TypeScript frontend)
- **SSH**: Key-based authentication only via `ssh2` crate (no passwords)
- **Policy Engine**: Deterministic check system with Pass/Warn/Fail scoring
- **Security Model**: Guide + Verify + Partially Automate (no unsafe shortcuts)

## Wizard Steps

1. **Connection** — SSH key-based connection to VPS
2. **Preflight Audit** — Read-only security scan of current server state
3. **Private Network** — Tailscale verification and installation guidance
4. **SSH Hardening** — Safe-apply with automatic rollback on failure
5. **Firewall Check** — Port exposure verification with provider guidance
6. **OpenClaw Setup** — Installation guide and secure configuration verification
7. **Dashboard Access** — SSH tunnel manager (never exposes dashboard publicly)
8. **Data Isolation** — Advisory checklist for prompt injection defense
9. **Security Report** — Deterministic 0-100 score with remediation steps

## Security Checks

| Check | Category | Weight |
|-------|----------|--------|
| Tailscale installed and active | Private Network | 15 |
| SSH via Tailscale IP | Private Network | 15 |
| Root login disabled | SSH Hardening | 12 |
| Password auth disabled | SSH Hardening | 12 |
| SSH listens on tailnet only | SSH Hardening | 14 |
| Gateway bound to 127.0.0.1 | OpenClaw | 14 |
| Dashboard not publicly exposed | OpenClaw | 10 |
| OpenClaw runs as non-root | OpenClaw | 10 |
| Secret file permissions (600) | Secrets | 8 |

## Prerequisites

- [Rust](https://rustup.rs/) (stable)
- [Node.js](https://nodejs.org/) >= 18
- Linux: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`
- macOS: Xcode Command Line Tools
- Windows: Microsoft Visual C++ Build Tools

## Development

```bash
# Install frontend dependencies
cd frontend && npm install && cd ..

# Run in development mode
cargo tauri dev

# Build for production
cargo tauri build
```

## Security Principles

1. Security-first defaults — no unsafe shortcuts
2. No root password storage — SSH keys only
3. No public exposure of OpenClaw UI/dashboard
4. Full transparency — all commands shown before execution with activity log
5. Safe Apply — SSH config changes validated before committing, automatic rollback on failure
6. Provider-specific steps are guided, not automated
