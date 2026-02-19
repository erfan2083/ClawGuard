import { useState } from "react";
import type { ConnectionConfig, SecurityReport, CheckResult } from "../types";
import { StatusBadge } from "../components/StatusBadge";

interface Props {
  config: ConnectionConfig;
  report: SecurityReport | null;
  setReport: (r: SecurityReport) => void;
}

const s: Record<string, React.CSSProperties> = {
  h2: { fontSize: 20, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 },
  desc: { color: "#a1a1aa", fontSize: 13, marginBottom: 24, lineHeight: 1.5 },
  btn: {
    padding: "8px 20px", borderRadius: 6, border: "none", background: "#3b82f6",
    color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
  },
  btnExport: {
    padding: "8px 20px", borderRadius: 6, border: "1px solid #27272a",
    background: "transparent", color: "#a1a1aa", fontWeight: 500, fontSize: 13,
    cursor: "pointer", marginLeft: 8,
  },
  scoreCard: {
    textAlign: "center" as const, padding: "32px", marginTop: 24,
    background: "#18181b", border: "1px solid #27272a", borderRadius: 12,
  },
  scoreNumber: {
    fontSize: 64, fontWeight: 700, lineHeight: 1,
  },
  scoreLabel: {
    fontSize: 14, marginTop: 8,
  },
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 12, marginTop: 24 },
  th: {
    textAlign: "left" as const, padding: "10px 12px", borderBottom: "2px solid #27272a",
    color: "#71717a", fontWeight: 500, fontSize: 11, textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
  },
  td: { padding: "10px 12px", borderBottom: "1px solid #1a1a1e", color: "#d4d4d8" },
  remediationCell: {
    padding: "10px 12px", borderBottom: "1px solid #1a1a1e",
    color: "#fcd34d", fontSize: 11,
  },
  error: {
    marginTop: 16, padding: "12px", borderRadius: 6,
    background: "#ef444412", border: "1px solid #ef444430", color: "#fca5a5", fontSize: 12,
  },
  detailToggle: {
    cursor: "pointer", color: "#3b82f6", fontSize: 11, marginTop: 2,
    display: "inline-block",
  },
  detailBlock: {
    background: "#0c0c0e", padding: "8px", borderRadius: 4,
    fontSize: 11, fontFamily: "monospace", color: "#a1a1aa",
    whiteSpace: "pre-wrap" as const, marginTop: 4, maxHeight: 100, overflow: "auto",
  },
};

function CheckRow({ check }: { check: CheckResult }) {
  const [open, setOpen] = useState(false);
  return (
    <tr>
      <td style={s.td}><StatusBadge status={check.status} /></td>
      <td style={s.td}>{check.category}</td>
      <td style={s.td}>
        {check.title}
        <br />
        <span style={s.detailToggle} onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Details"}
        </span>
        {open && <div style={s.detailBlock}>{check.detail}</div>}
      </td>
      <td style={s.remediationCell}>
        {check.status !== "Pass" ? check.remediation : ""}
      </td>
    </tr>
  );
}

export function ReportStep({ config, report, setReport }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = (await invoke("generate_security_report", {
        host: config.host, port: config.port,
        username: config.username, keyPath: config.key_path,
      })) as SecurityReport;
      setReport(res);
    } catch (e: any) { setError(String(e)); }
    setLoading(false);
  };

  const exportReport = async (format: string) => {
    if (!report) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const content = (await invoke("export_report", {
        report,
        format,
      })) as string;

      // Download the file
      const blob = new Blob([content], { type: format === "json" ? "application/json" : "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clawguard-report-${new Date().toISOString().split("T")[0]}.${format === "json" ? "json" : "txt"}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      alert("Export failed: " + String(e));
    }
  };

  return (
    <div>
      <h2 style={s.h2}>Step 9: Security Report</h2>
      <p style={s.desc}>
        Generate a comprehensive security report showing your server's current posture. The
        score is deterministic and based on actual checks — not estimates.
      </p>

      <div>
        <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={generate} disabled={loading}>
          {loading ? "Generating..." : "Generate Security Report"}
        </button>
        {report && (
          <>
            <button style={s.btnExport} onClick={() => exportReport("text")}>
              Export TXT
            </button>
            <button style={s.btnExport} onClick={() => exportReport("json")}>
              Export JSON
            </button>
          </>
        )}
      </div>

      {error && <div style={s.error}>{error}</div>}

      {report && (
        <>
          <div style={s.scoreCard}>
            <div style={{ ...s.scoreNumber, color: report.rating_color }}>
              {report.percentage}%
            </div>
            <div
              style={{
                ...s.scoreLabel,
                color: report.rating_color,
                fontWeight: 600,
              }}
            >
              {report.rating}
            </div>
            <div style={{ color: "#71717a", fontSize: 12, marginTop: 8 }}>
              {report.score} / {report.max_score} points
            </div>
            <div style={{ color: "#52525b", fontSize: 11, marginTop: 4 }}>
              Generated: {new Date(report.timestamp).toLocaleString()}
            </div>
          </div>

          <table style={s.table}>
            <thead>
              <tr>
                <th style={{ ...s.th, width: 70 }}>Status</th>
                <th style={{ ...s.th, width: 120 }}>Category</th>
                <th style={s.th}>Check</th>
                <th style={{ ...s.th, width: 200 }}>Remediation</th>
              </tr>
            </thead>
            <tbody>
              {report.checks.map((check) => (
                <CheckRow key={check.id} check={check} />
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: 24, padding: 16, background: "#18181b", borderRadius: 6, border: "1px solid #27272a" }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: "#f4f4f5", marginBottom: 8 }}>
              Score Breakdown
            </h3>
            <div style={{ fontSize: 12, color: "#a1a1aa", lineHeight: 1.6 }}>
              <div style={{ color: "#22c55e" }}>85-100%: Secure — defense-in-depth is properly configured</div>
              <div style={{ color: "#f59e0b" }}>60-84%: Moderate Risk — some security layers are missing</div>
              <div style={{ color: "#ef4444" }}>&lt;60%: Exposed — critical security issues need immediate attention</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
