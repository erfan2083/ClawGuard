import { useState } from "react";
import type { ConnectionConfig, TailscaleStatus } from "../types";
import { CommandBlock } from "../components/CommandBlock";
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
  card: {
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "16px", marginTop: 20,
  },
  statusRow: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    marginBottom: 10,
  },
  info: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#3b82f610", border: "1px solid #3b82f630", color: "#93c5fd", fontSize: 12,
    lineHeight: 1.5,
  },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
};

export function TailscaleStep({ config, onNext, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<TailscaleStatus | null>(null);
  const [installCmds, setInstallCmds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("check_tailscale", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as TailscaleStatus;
      setStatus(res);
      if (res.installed && res.running) onComplete();
      if (!res.installed) {
        const cmds = (await invoke("get_tailscale_install_commands")) as string[];
        setInstallCmds(cmds);
      }
    } catch (e: any) {
      setError(String(e));
    }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 3: Private Network (Tailscale)</h2>
      <p style={s.desc}>
        Tailscale creates a private WireGuard mesh network (tailnet) so your VPS is only
        accessible to devices you authorize. This is the foundation of your server's security —
        all further steps depend on it.
      </p>

      <div style={s.info}>
        <strong>Why Tailscale?</strong> Only devices authorized in your tailnet can see or
        connect to your server. This removes your VPS from the public internet attack surface
        entirely.
      </div>

      <div style={{ marginTop: 20 }}>
        <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={check} disabled={loading}>
          {loading ? "Checking..." : "Check Tailscale Status"}
        </button>
        <button style={s.btnNext} onClick={onNext}>Continue</button>
      </div>

      {error && <div style={s.error}>{error}</div>}

      {status && (
        <div style={s.card}>
          <div style={s.statusRow}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Installed</span>
            <StatusBadge status={status.installed ? "Pass" : "Fail"} />
          </div>
          <div style={s.statusRow}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Running</span>
            <StatusBadge status={status.running ? "Pass" : "Fail"} />
          </div>
          <div style={s.statusRow}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>Tailscale IP</span>
            <span style={{ color: "#f4f4f5", fontFamily: "monospace", fontSize: 13 }}>
              {status.tailscale_ip || "Not available"}
            </span>
          </div>

          {status.running && status.tailscale_ip && (
            <div style={{ ...s.info, marginTop: 12 }}>
              Tailscale is active. Your server's private IP is{" "}
              <strong>{status.tailscale_ip}</strong>. Use this IP for all further connections to
              keep traffic off the public internet.
            </div>
          )}
        </div>
      )}

      {installCmds && !status?.installed && (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 }}>
            Install Tailscale
          </h3>
          <p style={{ color: "#a1a1aa", fontSize: 12, marginBottom: 8 }}>
            Run these commands on your VPS to install and start Tailscale. Follow the
            authentication URL to join your tailnet.
          </p>
          <CommandBlock commands={installCmds} title="Tailscale Installation" />
        </div>
      )}
    </div>
  );
}
