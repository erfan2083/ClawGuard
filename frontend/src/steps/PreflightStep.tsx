import { useState } from "react";
import type { ConnectionConfig, PreflightResult, CheckResult } from "../types";
import { StatusBadge } from "../components/StatusBadge";

interface Props {
  config: ConnectionConfig;
  onNext: () => void;
  onComplete: () => void;
}

const s: Record<string, React.CSSProperties> = {
  h2: { fontSize: 20, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 },
  desc: { color: "#a1a1aa", fontSize: 13, marginBottom: 24, lineHeight: 1.5 },
  btn: {
    padding: "8px 20px", borderRadius: 6, border: "none", background: "#3b82f6",
    color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
  },
  btnNext: {
    padding: "8px 20px", borderRadius: 6, border: "1px solid #27272a",
    background: "transparent", color: "#a1a1aa", fontWeight: 500, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
  },
  infoGrid: {
    display: "grid", gridTemplateColumns: "140px 1fr", gap: "6px 12px",
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "14px 16px", marginBottom: 20, fontSize: 12,
  },
  infoLabel: { color: "#71717a", fontWeight: 500 },
  infoValue: { color: "#d4d4d8", fontFamily: "monospace" },
  table: {
    width: "100%", borderCollapse: "collapse" as const, marginTop: 20,
    fontSize: 12,
  },
  th: {
    textAlign: "left" as const, padding: "8px 12px", borderBottom: "1px solid #27272a",
    color: "#71717a", fontWeight: 500, fontSize: 11,
  },
  td: {
    padding: "8px 12px", borderBottom: "1px solid #1a1a1e", color: "#d4d4d8",
  },
  collapsible: {
    background: "#0c0c0e", padding: "8px 12px", borderRadius: 4,
    fontSize: 11, fontFamily: "monospace", color: "#a1a1aa",
    whiteSpace: "pre-wrap" as const, marginTop: 4, maxHeight: 120, overflow: "auto",
  },
  toggle: {
    cursor: "pointer", color: "#3b82f6", fontSize: 11, marginTop: 4,
    display: "inline-block",
  },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
};

function CheckRow({ check }: { check: CheckResult }) {
  const [open, setOpen] = useState(false);
  return (
    <tr>
      <td style={s.td}><StatusBadge status={check.status} /></td>
      <td style={s.td}>{check.category}</td>
      <td style={s.td}>
        <div>{check.title}</div>
        <span style={s.toggle} onClick={() => setOpen(!open)}>
          {open ? "Hide details" : "Show details"}
        </span>
        {open && (
          <div style={s.collapsible}>
            <div>{check.detail}</div>
            {check.status !== "Pass" && (
              <div style={{ color: "#fcd34d", marginTop: 6 }}>
                Remediation: {check.remediation}
              </div>
            )}
            {check.commands_run.length > 0 && (
              <div style={{ marginTop: 6, color: "#6b7280" }}>
                Commands: {check.commands_run.join("; ")}
              </div>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

export function PreflightStep({ config, onNext, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PreflightResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("run_preflight_audit", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as PreflightResult;
      setResult(res);
      onComplete();
    } catch (e: any) {
      setError(String(e));
    }
    setLoading(false);
  };

  return (
    <div>
      <h2 style={s.h2}>Step 2: Preflight Audit</h2>
      <p style={s.desc}>
        This read-only audit scans your server's current security posture without making any
        changes. It detects OS, SSH configuration, Tailscale status, listening ports, and
        OpenClaw setup.
      </p>

      <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={runAudit} disabled={loading}>
        {loading ? "Running Audit..." : "Run Preflight Audit"}
      </button>
      <button style={s.btnNext} onClick={onNext}>Skip to Next Step</button>

      {error && <div style={s.error}>{error}</div>}

      {result && (
        <>
          <div style={{ ...s.infoGrid, marginTop: 20 }}>
            <span style={s.infoLabel}>OS Info</span>
            <span style={s.infoValue}>{result.os_info.split("\n")[0]}</span>
            <span style={s.infoLabel}>Kernel</span>
            <span style={s.infoValue}>{result.uname}</span>
            <span style={s.infoLabel}>Current User</span>
            <span style={s.infoValue}>{result.current_user}</span>
            <span style={s.infoLabel}>SSH Config</span>
            <span style={s.infoValue}>{result.ssh_config}</span>
            <span style={s.infoLabel}>Tailscale</span>
            <span style={s.infoValue}>
              {result.tailscale_status.includes("TAILSCALE_NOT_FOUND")
                ? "Not installed"
                : "Active"}
            </span>
            <span style={s.infoLabel}>OpenClaw</span>
            <span style={s.infoValue}>
              {result.openclaw_status.includes("OPENCLAW_NOT_FOUND")
                ? "Not installed / not running"
                : "Detected"}
            </span>
          </div>

          <h3 style={{ fontSize: 15, fontWeight: 600, color: "#f4f4f5", marginTop: 24, marginBottom: 8 }}>
            Security Checks
          </h3>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={{ ...s.th, width: 70 }}>Status</th>
                <th style={{ ...s.th, width: 130 }}>Category</th>
                <th style={s.th}>Check</th>
              </tr>
            </thead>
            <tbody>
              {result.checks.map((check) => (
                <CheckRow key={check.id} check={check} />
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
