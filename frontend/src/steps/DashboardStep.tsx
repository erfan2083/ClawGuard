import { useState, useEffect } from "react";
import type { ConnectionConfig, TunnelStatus } from "../types";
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
  btnStop: {
    padding: "8px 20px", borderRadius: 6, border: "1px solid #ef4444",
    background: "transparent", color: "#ef4444", fontWeight: 600, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
  },
  btnNext: {
    padding: "8px 20px", borderRadius: 6, border: "1px solid #27272a",
    background: "transparent", color: "#a1a1aa", fontWeight: 500, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
  },
  btnOpen: {
    padding: "8px 20px", borderRadius: 6, border: "none",
    background: "#16a34a", color: "#fff", fontWeight: 600, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
  },
  card: {
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "16px", marginTop: 16,
  },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  warn: {
    padding: "12px", borderRadius: 6, background: "#ef444412", border: "1px solid #ef444430",
    color: "#fca5a5", fontSize: 12, lineHeight: 1.5, marginBottom: 16,
  },
  info: {
    padding: "12px", borderRadius: 6, background: "#3b82f610", border: "1px solid #3b82f630",
    color: "#93c5fd", fontSize: 12, lineHeight: 1.5, marginTop: 16,
  },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
};

export function DashboardStep({ config, onNext, onComplete }: Props) {
  const [tunnelStatus, setTunnelStatus] = useState<TunnelStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollStatus = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const status = (await invoke("get_tunnel_status")) as TunnelStatus;
      setTunnelStatus(status);
    } catch { /* not in tauri */ }
  };

  useEffect(() => {
    pollStatus();
    const interval = setInterval(pollStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const startTunnel = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("start_ssh_tunnel", {
        sshHost: config.host,
        sshPort: config.port,
        sshUser: config.username,
        sshKeyPath: config.key_path,
        localPort: 18789,
        remotePort: 18789,
      })) as TunnelStatus;
      setTunnelStatus(res);
      if (res.running) onComplete();
    } catch (e: any) { setError(String(e)); }
    setLoading(false);
  };

  const stopTunnel = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("stop_ssh_tunnel");
      setTunnelStatus(null);
    } catch (e: any) { setError(String(e)); }
  };

  const openDashboard = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-shell");
      await open("http://localhost:18789");
    } catch {
      window.open("http://localhost:18789", "_blank");
    }
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 7: Dashboard Access</h2>
      <p style={s.desc}>
        The OpenClaw dashboard must never be exposed to the public internet. Access it securely
        through an SSH tunnel that forwards localhost:18789 on your machine to localhost:18789
        on the server.
      </p>

      <div style={s.warn}>
        <strong>Never expose the dashboard publicly.</strong> The dashboard provides full control
        over your AI agent. It must only be accessible through an SSH tunnel via Tailscale.
      </div>

      <div style={s.card}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 12 }}>
          SSH Tunnel
        </h3>
        <div style={s.row}>
          <span style={{ color: "#a1a1aa", fontSize: 13 }}>Status</span>
          <StatusBadge status={tunnelStatus?.running ? "Pass" : "Fail"} />
        </div>
        {tunnelStatus?.running && (
          <>
            <div style={s.row}>
              <span style={{ color: "#a1a1aa", fontSize: 13 }}>Local Port</span>
              <span style={{ fontFamily: "monospace", color: "#f4f4f5", fontSize: 12 }}>
                localhost:{tunnelStatus.local_port}
              </span>
            </div>
            <div style={s.row}>
              <span style={{ color: "#a1a1aa", fontSize: 13 }}>PID</span>
              <span style={{ fontFamily: "monospace", color: "#a1a1aa", fontSize: 12 }}>
                {tunnelStatus.pid}
              </span>
            </div>
          </>
        )}

        <div style={{ marginTop: 12 }}>
          {!tunnelStatus?.running ? (
            <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={startTunnel} disabled={loading}>
              {loading ? "Starting..." : "Start Secure Tunnel"}
            </button>
          ) : (
            <>
              <button style={s.btnOpen} onClick={openDashboard}>
                Open Dashboard
              </button>
              <button style={s.btnStop} onClick={stopTunnel}>
                Stop Tunnel
              </button>
            </>
          )}
          <button style={s.btnNext} onClick={onNext}>Continue</button>
        </div>
      </div>

      {error && <div style={s.error}>{error}</div>}

      <div style={s.info}>
        <strong>How it works:</strong> ClawGuard runs an SSH tunnel equivalent to:<br />
        <code style={{ fontSize: 11 }}>
          ssh -N -L 18789:127.0.0.1:18789 {config.username}@{config.host}
        </code><br />
        This makes the dashboard available at{" "}
        <code style={{ fontSize: 11 }}>http://localhost:18789</code> on your machine while
        keeping it completely hidden from the internet.
      </div>
    </div>
  );
}
