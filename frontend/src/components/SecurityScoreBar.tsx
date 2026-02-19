import type { SecurityReport } from "../types";

interface Props {
  report: SecurityReport | null;
}

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 24px",
    background: "#18181b",
    borderTop: "1px solid #27272a",
    fontSize: 13,
  },
  scoreSection: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  scoreLabel: {
    color: "#a1a1aa",
  },
  scoreBadge: {
    padding: "2px 10px",
    borderRadius: 4,
    fontWeight: 600,
    fontSize: 12,
  },
  progressOuter: {
    width: 200,
    height: 6,
    borderRadius: 3,
    background: "#27272a",
    overflow: "hidden",
  },
  progressInner: {
    height: "100%",
    borderRadius: 3,
    transition: "width 0.5s ease",
  },
  noReport: {
    color: "#52525b",
    fontStyle: "italic" as const,
  },
};

export function SecurityScoreBar({ report }: Props) {
  if (!report) {
    return (
      <div style={styles.bar}>
        <span style={styles.noReport}>
          Security Score: Run checks to see your security posture
        </span>
      </div>
    );
  }

  return (
    <div style={styles.bar}>
      <div style={styles.scoreSection}>
        <span style={styles.scoreLabel}>Security Score</span>
        <div style={styles.progressOuter}>
          <div
            style={{
              ...styles.progressInner,
              width: `${report.percentage}%`,
              background: report.rating_color,
            }}
          />
        </div>
        <span
          style={{
            ...styles.scoreBadge,
            color: report.rating_color,
            background: `${report.rating_color}18`,
          }}
        >
          {report.percentage}% — {report.rating}
        </span>
      </div>
      <span style={{ color: "#52525b", fontSize: 11 }}>
        {report.checks.filter((c) => c.status === "Pass").length}/{report.checks.length} checks
        passed
      </span>
    </div>
  );
}
