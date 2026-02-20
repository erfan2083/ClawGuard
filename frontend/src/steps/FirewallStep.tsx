import { useState } from "react";
import type { ConnectionConfig, FirewallResult } from "../types";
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
    padding: "16px", marginTop: 16,
  },
  warn: {
    padding: "12px", borderRadius: 6, background: "#f59e0b10", border: "1px solid #f59e0b30",
    color: "#fcd34d", fontSize: 12, lineHeight: 1.5, marginBottom: 8,
  },
  info: {
    padding: "12px", borderRadius: 6, background: "#3b82f610", border: "1px solid #3b82f630",
    color: "#93c5fd", fontSize: 12, lineHeight: 1.5, marginTop: 16,
  },
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 12 },
  th: {
    textAlign: "left" as const, padding: "8px 12px", borderBottom: "1px solid #27272a",
    color: "#71717a", fontWeight: 500, fontSize: 11,
  },
  td: { padding: "8px 12px", borderBottom: "1px solid #1a1a1e", color: "#d4d4d8" },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
  guidanceItem: {
    padding: "8px 0", borderBottom: "1px solid #1a1a1e", fontSize: 12, color: "#d4d4d8",
    display: "flex", alignItems: "flex-start", gap: 8,
  },
  bullet: { color: "#3b82f6", fontWeight: 700, flexShrink: 0 },
};

export function FirewallStep({ config, onNext, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FirewallResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("check_firewall", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as FirewallResult;
      setResult(res);
      onComplete();
    } catch (e: any) { setError(String(e)); }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 5: Firewall Check</h2>
      <p style={s.desc}>
        ClawGuard verifies which ports are publicly exposed on your server. It does not
        automate provider-specific firewall rules — instead it provides clear guidance for your
        hosting provider's firewall panel.
      </p>

      <div style={s.info}>
        <strong>Note:</strong> Provider firewalls (Hostinger, DigitalOcean, AWS Security Groups,
        etc.) must be configured manually through their web panel. ClawGuard checks
        server-level exposure and gives guidance.
      </div>

      <div style={{ marginTop: 16 }}>
        <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={check} disabled={loading}>
          {loading ? "Checking..." : "Check Port Exposure"}
        </button>
        <button style={s.btnNext} onClick={onNext}>Continue</button>
      </div>

      {error && <div style={s.error}>{error}</div>}

      {result && (
        <>
          {result.public_exposure.length > 0 && (
            <div style={{ ...s.warn, marginTop: 16 }}>
              {result.public_exposure.length} port(s) are bound to public interfaces (0.0.0.0 or ::).
              These may be accessible from the internet if the provider firewall allows them.
            </div>
          )}

          {result.public_exposure.length > 0 && (
            <div style={s.card}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 12 }}>
                Publicly Bound Ports
              </h3>
              <table style={s.table}>
                <thead>
                  <tr>
                    <th style={s.th}>Port</th>
                    <th style={s.th}>Binding</th>
                    <th style={s.th}>Service</th>
                    <th style={s.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.public_exposure.map((e, i) => (
                    <tr key={i}>
                      <td style={s.td}>{e.port}</td>
                      <td style={{ ...s.td, fontFamily: "monospace" }}>{e.binding}</td>
                      <td style={s.td}>{e.service}</td>
                      <td style={s.td}><StatusBadge status="Warn" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.public_exposure.length === 0 && (
            <div style={{ ...s.card, borderColor: "#22c55e30" }}>
              <StatusBadge status="Pass" />
              <span style={{ marginLeft: 8, color: "#86efac", fontSize: 13 }}>
                No services found bound to public interfaces.
              </span>
            </div>
          )}

          <div style={{ ...s.card, marginTop: 16 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 12 }}>
              Firewall Guidance
            </h3>
            {result.guidance.map((g, i) => (
              <div key={i} style={s.guidanceItem}>
                <span style={s.bullet}>{i + 1}.</span>
                <span>{g}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
