import { useState } from "react";
import type { ConnectionConfig, SshConfigInfo, HardeningPreview, HardeningResult } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { CommandBlock } from "../components/CommandBlock";

interface Props {
  config: ConnectionConfig;
  onNext: () => void;
  onComplete: () => void;
}

const USERNAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/;

const s: Record<string, React.CSSProperties> = {
  h2: { fontSize: 20, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 },
  desc: { color: "#a1a1aa", fontSize: 13, marginBottom: 24, lineHeight: 1.5 },
  btn: {
    padding: "8px 20px", borderRadius: 6, border: "none", background: "#3b82f6",
    color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
  },
  btnDanger: {
    padding: "8px 20px", borderRadius: 6, border: "1px solid #ef4444",
    background: "transparent", color: "#ef4444", fontWeight: 600, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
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
  input: {
    padding: "8px 12px", borderRadius: 6, border: "1px solid #27272a",
    background: "#18181b", color: "#f4f4f5", fontSize: 13, outline: "none", width: 200,
  },
  label: { display: "block", fontSize: 12, fontWeight: 500, color: "#a1a1aa", marginBottom: 6 },
  warn: {
    padding: "12px", borderRadius: 6, background: "#f59e0b10", border: "1px solid #f59e0b30",
    color: "#fcd34d", fontSize: 12, lineHeight: 1.5, marginTop: 16,
  },
  success: {
    padding: "12px", borderRadius: 6, background: "#22c55e12", border: "1px solid #22c55e30",
    color: "#86efac", fontSize: 12, lineHeight: 1.5, marginTop: 16,
  },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
  stepList: { listStyle: "none", padding: 0, margin: "12px 0" },
  stepItem: {
    padding: "8px 12px", borderBottom: "1px solid #1a1a1e", fontSize: 12,
    display: "flex", alignItems: "center", gap: 8,
  },
};

export function SshHardeningStep({ config, onNext, onComplete }: Props) {
  const [sshConfig, setSshConfig] = useState<SshConfigInfo | null>(null);
  const [preview, setPreview] = useState<HardeningPreview | null>(null);
  const [result, setResult] = useState<HardeningResult | null>(null);
  const [newUser, setNewUser] = useState("clawadmin");
  const [loading, setLoading] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fetchConfig = async () => {
    setLoading("config");
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("get_ssh_config", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as SshConfigInfo;
      setSshConfig(res);
    } catch (e: any) { setError(String(e)); }
    setLoading("");
  };

  const fetchPreview = async () => {
    setLoading("preview");
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("preview_ssh_hardening", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
        newUsername: newUser,
      })) as HardeningPreview;
      setPreview(res);
    } catch (e: any) { setError(String(e)); }
    setLoading("");
  };

  const usernameValid = USERNAME_RE.test(newUser);

  const apply = async () => {
    if (!usernameValid) {
      setError("Username must be 1-32 alphanumeric characters, hyphens, or underscores (cannot start with hyphen).");
      return;
    }
    let confirmed = false;
    try {
      const { confirm: tauriConfirm } = await import("@tauri-apps/plugin-dialog");
      confirmed = await tauriConfirm(
        "This will apply SSH hardening. A rollback will be attempted automatically if validation fails. Continue?",
        { title: "Confirm SSH Hardening", kind: "warning" }
      );
    } catch {
      confirmed = window.confirm("This will apply SSH hardening. A rollback will be attempted automatically if validation fails. Continue?");
    }
    if (!confirmed) return;
    setLoading("apply");
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("apply_ssh_hardening", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
        newUsername: newUser,
      })) as HardeningResult;
      setResult(res);
      if (res.success) onComplete();
    } catch (e: any) { setError(String(e)); }
    setLoading("");
  };

  const rollback = async () => {
    let confirmed = false;
    try {
      const { confirm: tauriConfirm } = await import("@tauri-apps/plugin-dialog");
      confirmed = await tauriConfirm(
        "This will remove ClawGuard SSH hardening and reload sshd. Continue?",
        { title: "Confirm Rollback", kind: "warning" }
      );
    } catch {
      confirmed = window.confirm("This will remove ClawGuard SSH hardening and reload sshd. Continue?");
    }
    if (!confirmed) return;
    setLoading("rollback");
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const msg = await invoke("rollback_ssh_hardening", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      });
      try {
        const { message: tauriMessage } = await import("@tauri-apps/plugin-dialog");
        await tauriMessage(String(msg), { title: "Rollback Result" });
      } catch {
        window.alert(msg);
      }
    } catch (e: any) {
      try {
        const { message: tauriMessage } = await import("@tauri-apps/plugin-dialog");
        await tauriMessage("Rollback error: " + String(e), { title: "Error", kind: "error" });
      } catch {
        window.alert("Rollback error: " + String(e));
      }
    }
    setLoading("");
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 4: SSH Hardening</h2>
      <p style={s.desc}>
        Lock down SSH access: disable root login, disable password authentication, and restrict
        SSH to listen only on your Tailscale IP. ClawGuard uses a "safe apply" process — it
        validates the configuration before committing and automatically rolls back if validation
        fails.
      </p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button style={{ ...s.btn, opacity: loading === "config" ? 0.6 : 1 }} onClick={fetchConfig} disabled={!!loading}>
          {loading === "config" ? "Loading..." : "Check Current SSH Config"}
        </button>
        <button style={s.btnNext} onClick={onNext}>Continue</button>
      </div>

      {error && <div style={s.error}>{error}</div>}

      {sshConfig && (
        <div style={s.card}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 12 }}>Current SSH Configuration</h3>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>PermitRootLogin</span>
            <StatusBadge status={sshConfig.permit_root_login === "no" ? "Pass" : "Fail"} />
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>PasswordAuthentication</span>
            <StatusBadge status={sshConfig.password_authentication === "no" ? "Pass" : "Fail"} />
          </div>
          <div style={s.row}>
            <span style={{ color: "#a1a1aa", fontSize: 13 }}>ListenAddress</span>
            <span style={{ color: "#f4f4f5", fontFamily: "monospace", fontSize: 12 }}>
              {sshConfig.listen_address}
            </span>
          </div>

          <div style={{ marginTop: 20 }}>
            <label style={s.label}>New non-root username</label>
            <input style={s.input} value={newUser} onChange={(e) => setNewUser(e.target.value)} placeholder="clawadmin" />
            {newUser && !usernameValid && (
              <div style={{ color: "#ef4444", fontSize: 11, marginTop: 4 }}>
                Only letters, numbers, hyphens, underscores (1-32 chars, cannot start with hyphen).
              </div>
            )}
          </div>

          <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
            <button style={{ ...s.btn, opacity: loading === "preview" ? 0.6 : 1 }} onClick={fetchPreview} disabled={!!loading || !usernameValid}>
              {loading === "preview" ? "Generating..." : "Preview Changes"}
            </button>
            <button style={s.btnDanger} onClick={rollback} disabled={!!loading}>
              Emergency Rollback
            </button>
          </div>
        </div>
      )}

      {preview && (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 8 }}>
            Changes to Apply
          </h3>
          {preview.explanation.map((exp, i) => (
            <div key={i} style={{ color: "#a1a1aa", fontSize: 12, marginBottom: 4, paddingLeft: 12, borderLeft: "2px solid #3b82f6" }}>
              {exp}
            </div>
          ))}
          {preview.tailscale_ip && (
            <div style={{ color: "#86efac", fontSize: 12, marginTop: 8 }}>
              SSH will be restricted to Tailscale IP: {preview.tailscale_ip}
            </div>
          )}
          <CommandBlock commands={preview.commands} title="Commands (review before applying)" />
          <div style={s.warn}>
            <strong>Safe Apply Process:</strong> ClawGuard will backup your current config, apply
            changes, validate with sshd -t, and reload. If validation fails, changes are
            automatically rolled back. Your existing session will not be disconnected.
          </div>
          <button style={{ ...s.btn, marginTop: 16, background: "#16a34a", opacity: loading === "apply" ? 0.6 : 1 }} onClick={apply} disabled={!!loading}>
            {loading === "apply" ? "Applying..." : "Apply SSH Hardening (Safe Apply)"}
          </button>
        </div>
      )}

      {result && (
        <div style={result.success ? s.success : s.error}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>
            {result.success ? "SSH Hardening Applied Successfully" : "SSH Hardening Failed"}
          </div>
          <div>{result.message}</div>
          {result.rolled_back && (
            <div style={{ marginTop: 8, color: "#fcd34d" }}>
              Changes were automatically rolled back to prevent lockout.
            </div>
          )}
          <ul style={s.stepList}>
            {result.steps.map((step, i) => (
              <li key={i} style={s.stepItem}>
                <StatusBadge status={step.success ? "Pass" : "Fail"} />
                <span>{step.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
