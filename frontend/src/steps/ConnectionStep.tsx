import { useState, useEffect } from "react";
import type { ConnectionConfig, ConnectionResult, ServerProfile } from "../types";

interface Props {
  config: ConnectionConfig;
  updateConfig: (updates: Partial<ConnectionConfig>) => void;
  connected: boolean;
  setConnected: (v: boolean) => void;
  onNext: () => void;
  onComplete: () => void;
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
  profileCard: {
    background: "#18181b",
    border: "1px solid #27272a",
    borderRadius: 6,
    padding: "16px",
    marginBottom: 20,
  },
  profileItem: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 12px",
    borderBottom: "1px solid #1a1a1e",
    cursor: "pointer",
    fontSize: 13,
    color: "#d4d4d8",
  },
  profileDelete: {
    padding: "2px 8px",
    borderRadius: 4,
    border: "1px solid #ef444430",
    background: "transparent",
    color: "#ef4444",
    fontSize: 11,
    cursor: "pointer",
  },
  btnSave: {
    padding: "6px 14px",
    borderRadius: 6,
    border: "1px solid #22c55e30",
    background: "transparent",
    color: "#22c55e",
    fontWeight: 500,
    fontSize: 12,
    cursor: "pointer",
    marginTop: 8,
    marginLeft: 8,
  },
};

export function ConnectionStep({ config, updateConfig, connected, setConnected, onNext, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ConnectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ServerProfile[]>([]);
  const [profileName, setProfileName] = useState("");
  const [showSaveProfile, setShowSaveProfile] = useState(false);

  useEffect(() => {
    loadProfiles();
  }, []);

  const loadProfiles = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("load_profiles")) as ServerProfile[];
      setProfiles(res);
    } catch {
      // Not in Tauri environment
    }
  };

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
      if (res.success) onComplete();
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

  const handleSaveProfile = async () => {
    if (!profileName.trim()) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("save_profile", {
        name: profileName,
        host: config.host,
        port: config.port,
        username: config.username,
        keyPath: config.key_path,
        isTailscaleIp: config.host.startsWith("100."),
      });
      setProfileName("");
      setShowSaveProfile(false);
      await loadProfiles();
    } catch (e: any) {
      setError("Failed to save profile: " + String(e));
    }
  };

  const handleLoadProfile = (profile: ServerProfile) => {
    updateConfig({
      host: profile.host,
      port: profile.port,
      username: profile.username,
      key_path: profile.key_path,
    });
  };

  const handleDeleteProfile = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("delete_profile", { id });
      await loadProfiles();
    } catch {
      // ignore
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

      {profiles.length > 0 && (
        <div style={s.profileCard}>
          <div style={{ fontSize: 12, fontWeight: 500, color: "#a1a1aa", marginBottom: 8 }}>
            Saved Profiles
          </div>
          {profiles.map((p) => (
            <div
              key={p.id}
              style={s.profileItem}
              onClick={() => handleLoadProfile(p)}
            >
              <div>
                <span style={{ fontWeight: 500 }}>{p.name}</span>
                <span style={{ color: "#71717a", marginLeft: 8, fontSize: 11 }}>
                  {p.username}@{p.host}:{p.port}
                </span>
                {p.is_tailscale_ip && (
                  <span style={{ color: "#22c55e", marginLeft: 6, fontSize: 10 }}>Tailscale</span>
                )}
              </div>
              <button
                style={s.profileDelete}
                onClick={(e) => handleDeleteProfile(p.id, e)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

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
        {connected && !showSaveProfile && (
          <button style={s.btnSave} onClick={() => setShowSaveProfile(true)}>
            Save Profile
          </button>
        )}
        {connected && (
          <button style={s.btnSecondary} onClick={onNext}>
            Continue to Preflight Audit
          </button>
        )}
      </div>

      {showSaveProfile && (
        <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
          <input
            style={{ ...s.input, width: 200 }}
            placeholder="Profile name (e.g., My VPS)"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSaveProfile()}
          />
          <button
            style={{ ...s.btnSave, marginTop: 0, marginLeft: 0 }}
            onClick={handleSaveProfile}
            disabled={!profileName.trim()}
          >
            Save
          </button>
          <button
            style={{ ...s.fileInput, marginTop: 0 }}
            onClick={() => setShowSaveProfile(false)}
          >
            Cancel
          </button>
        </div>
      )}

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
