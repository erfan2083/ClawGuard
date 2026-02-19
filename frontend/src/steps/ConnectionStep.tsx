import { useState } from "react";
import type { ConnectionConfig, ConnectionResult } from "../types";

interface Props {
  config: ConnectionConfig;
  updateConfig: (updates: Partial<ConnectionConfig>) => void;
  connected: boolean;
  setConnected: (v: boolean) => void;
  onNext: () => void;
}

const s: Record<string, React.CSSProperties> = {
  container: { maxWidth: 600 },
  h2: { fontSize: 20, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 },
  desc: { color: "#a1a1aa", fontSize: 13, marginBottom: 24, lineHeight: 1.5 },
  formGroup: { marginBottom: 16 },
  label: { display: "block", fontSize: 12, fontWeight: 500, color: "#a1a1aa", marginBottom: 6 },
  input: {
    width: "100%",
    padding: "8px 12px",
    borderRadius: 6,
    border: "1px solid #27272a",
    background: "#18181b",
    color: "#f4f4f5",
    fontSize: 13,
    outline: "none",
    boxSizing: "border-box" as const,
  },
  row: { display: "flex", gap: 12 },
  btnPrimary: {
    padding: "8px 20px",
    borderRadius: 6,
    border: "none",
    background: "#3b82f6",
    color: "#fff",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
    marginTop: 8,
  },
  btnSecondary: {
    padding: "8px 20px",
    borderRadius: 6,
    border: "1px solid #27272a",
    background: "transparent",
    color: "#a1a1aa",
    fontWeight: 500,
    fontSize: 13,
    cursor: "pointer",
    marginTop: 8,
    marginLeft: 8,
  },
  result: {
    marginTop: 16,
    padding: "12px 16px",
    borderRadius: 6,
    fontSize: 12,
    fontFamily: "monospace",
    lineHeight: 1.5,
  },
  successResult: {
    background: "#22c55e12",
    border: "1px solid #22c55e30",
    color: "#86efac",
  },
  errorResult: {
    background: "#ef444412",
    border: "1px solid #ef444430",
    color: "#fca5a5",
  },
  warn: {
    marginTop: 16,
    padding: "10px 14px",
    borderRadius: 6,
    background: "#f59e0b10",
    border: "1px solid #f59e0b30",
    color: "#fcd34d",
    fontSize: 12,
    lineHeight: 1.5,
  },
  fileInput: {
    padding: "6px 12px",
    borderRadius: 6,
    border: "1px solid #27272a",
    background: "#18181b",
    color: "#a1a1aa",
    fontSize: 12,
    cursor: "pointer",
  },
};

export function ConnectionStep({ config, updateConfig, connected, setConnected, onNext }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ConnectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTest = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("test_connection", {
        host: config.host,
        port: config.port,
        username: config.username,
        keyPath: config.key_path,
      })) as ConnectionResult;
      setResult(res);
      setConnected(res.success);
    } catch (e: any) {
      setError(String(e));
      setConnected(false);
    }
    setLoading(false);
  };

  const handleBrowseKey = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const path = await open({
        title: "Select SSH Private Key",
        directory: false,
        multiple: false,
      });
      if (path) {
        updateConfig({ key_path: path as string });
      }
    } catch {
      // dialog not available in dev mode
    }
  };

  const isTailscaleIp = config.host.startsWith("100.");

  return (
    <div style={s.container}>
      <h2 style={s.h2}>Step 1: Server Connection</h2>
      <p style={s.desc}>
        Connect to your VPS using SSH key authentication. ClawGuard does not support password
        authentication — this is by design for security. If your server only allows passwords,
        you must first add an SSH key manually.
      </p>

      <div style={s.formGroup}>
        <label style={s.label}>Server Hostname / IP</label>
        <input
          style={s.input}
          placeholder="e.g., 100.x.y.z (Tailscale IP preferred)"
          value={config.host}
          onChange={(e) => updateConfig({ host: e.target.value })}
        />
        {config.host && !isTailscaleIp && config.host !== "localhost" && (
          <div style={s.warn}>
            This does not appear to be a Tailscale IP (100.x.x.x). Using a public IP means your
            SSH connection is going over the public internet. After setting up Tailscale, switch
            to your Tailscale IP.
          </div>
        )}
      </div>

      <div style={s.row}>
        <div style={{ ...s.formGroup, flex: 1 }}>
          <label style={s.label}>SSH Username</label>
          <input
            style={s.input}
            placeholder="e.g., root or your username"
            value={config.username}
            onChange={(e) => updateConfig({ username: e.target.value })}
          />
          {config.username === "root" && (
            <div style={{ ...s.warn, marginTop: 8 }}>
              Connecting as root works for initial setup, but ClawGuard will guide you to create
              a non-root user and disable root login.
            </div>
          )}
        </div>
        <div style={{ ...s.formGroup, width: 100 }}>
          <label style={s.label}>Port</label>
          <input
            style={s.input}
            type="number"
            value={config.port}
            onChange={(e) => updateConfig({ port: parseInt(e.target.value) || 22 })}
          />
        </div>
      </div>

      <div style={s.formGroup}>
        <label style={s.label}>SSH Private Key</label>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            style={{ ...s.input, flex: 1 }}
            placeholder="~/.ssh/id_ed25519"
            value={config.key_path}
            onChange={(e) => updateConfig({ key_path: e.target.value })}
          />
          <button style={s.fileInput} onClick={handleBrowseKey}>
            Browse
          </button>
        </div>
      </div>

      <div>
        <button
          style={{
            ...s.btnPrimary,
            opacity: loading ? 0.6 : 1,
          }}
          onClick={handleTest}
          disabled={loading || !config.host || !config.username || !config.key_path}
        >
          {loading ? "Testing..." : "Test Connection"}
        </button>
        {connected && (
          <button style={s.btnSecondary} onClick={onNext}>
            Continue to Preflight Audit
          </button>
        )}
      </div>

      {result && (
        <div style={{ ...s.result, ...s.successResult }}>
          <div>Connected successfully!</div>
          <div>User: {result.whoami}</div>
          <div>System: {result.uname}</div>
        </div>
      )}
      {error && (
        <div style={{ ...s.result, ...s.errorResult }}>
          <div>Connection failed</div>
          <div>{error}</div>
          <div style={{ marginTop: 8, color: "#fde68a" }}>
            Troubleshooting: Ensure your SSH key file path is correct, the server is reachable,
            and key-based auth is enabled on the server.
          </div>
        </div>
      )}
    </div>
  );
}
