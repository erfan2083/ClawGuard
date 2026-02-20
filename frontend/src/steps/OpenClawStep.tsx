import { useState } from "react";
import type { ConnectionConfig, OpenClawStatus } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { CommandBlock } from "../components/CommandBlock";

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
  card: {
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "16px", marginTop: 16,
  },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
  info: {
    padding: "12px", borderRadius: 6, background: "#3b82f610", border: "1px solid #3b82f630",
    color: "#93c5fd", fontSize: 12, lineHeight: 1.5, marginTop: 16,
  },
};

export function OpenClawStep({ config, onNext, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<OpenClawStatus | null>(null);
  const [installCmds, setInstallCmds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("check_openclaw", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as OpenClawStatus;
      setStatus(res);
      onComplete();
      if (!res.installed) {
        const cmds = (await invoke("get_openclaw_install_commands")) as string[];
        setInstallCmds(cmds);
      }
    } catch (e: any) { setError(String(e)); }
    setLoading(false);
  };

  const getBindStatus = (binding: string): "Pass" | "Warn" | "Fail" | "Unknown" => {
    if (!binding || binding === "NO_GATEWAY") return "Unknown";
    if (binding.includes("127.0.0.1") && !binding.includes("0.0.0.0")) return "Pass";
    if (binding.includes("0.0.0.0") || binding.includes(":::")) return "Fail";
    return "Warn";
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 6: OpenClaw Secure Setup</h2>
      <p style={s.desc}>
        Verify that OpenClaw is installed and configured securely: running as a non-root user,
        gateway bound to localhost, dashboard not exposed, and secrets with proper permissions.
      </p>

      <div style={s.info}>
        <strong>Security Requirements:</strong><br />
        1. OpenClaw must run as a non-root user<br />
        2. Gateway must bind to 127.0.0.1 (localhost only)<br />
        3. Dashboard must not be exposed on public interfaces<br />
        4. .env and secret files must have chmod 600 permissions
      </div>

      <div style={{ marginTop: 16 }}>
        <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={check} disabled={loading}>
          {loading ? "Checking..." : "Check OpenClaw Status"}
        </button>
        <button style={s.btnNext} onClick={onNext}>Continue</button>
      </div>

      {error && <div style={s.error}>{error}</div>}

      {status && (
        <div style={s.card}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 12 }}>
            OpenClaw Status
          </h3>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Installed</span>
            <StatusBadge status={status.installed ? "Pass" : "Fail"} />
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Running</span>
            <StatusBadge status={status.running ? "Pass" : "Unknown"} />
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Service User</span>
            <span style={{ fontFamily: "monospace", color: "#f4f4f5", fontSize: 12 }}>
              {status.service_user || "N/A"}
              {status.service_user === "root" && (
                <StatusBadge status="Fail" />
              )}
            </span>
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Gateway Binding</span>
            <StatusBadge status={getBindStatus(status.gateway_binding)} />
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Secret Permissions</span>
            <span style={{ fontFamily: "monospace", color: "#d4d4d8", fontSize: 11 }}>
              {status.env_permissions || "No .env found"}
            </span>
          </div>
        </div>
      )}

      {installCmds && !status?.installed && (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 8 }}>
            Installation Guide
          </h3>
          <p style={{ color: "#a1a1aa", fontSize: 12, marginBottom: 8 }}>
            Follow these steps to install OpenClaw securely on your VPS.
          </p>
          <CommandBlock commands={installCmds} title="OpenClaw Secure Installation" />
        </div>
      )}

      <div style={{ ...s.info, marginTop: 16 }}>
        <strong>Telegram Bot Channel:</strong> OpenClaw supports Telegram as a bot
        communication channel. This is recommended for the MVP. Configure your Telegram bot
        token in OpenClaw's .env file and ensure the token file has chmod 600 permissions.
      </div>
    </div>
  );
}
