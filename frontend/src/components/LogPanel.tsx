import { useState, useEffect } from "react";
import type { LogEntry } from "../types";

const styles: Record<string, React.CSSProperties> = {
  panel: {
    width: 340,
    minWidth: 340,
    background: "#0c0c0e",
    borderLeft: "1px solid #27272a",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  header: {
    padding: "10px 14px",
    borderBottom: "1px solid #27272a",
    fontSize: 12,
    fontWeight: 600,
    color: "#a1a1aa",
  },
  list: {
    flex: 1,
    overflow: "auto",
    padding: "8px",
  },
  entry: {
    padding: "6px 8px",
    borderBottom: "1px solid #1a1a1e",
    fontSize: 11,
    fontFamily: "monospace",
  },
  timestamp: {
    color: "#52525b",
    fontSize: 10,
  },
  levelBadge: {
    display: "inline-block",
    padding: "1px 5px",
    borderRadius: 3,
    fontSize: 10,
    fontWeight: 600,
    marginRight: 6,
  },
  commandBlock: {
    background: "#18181b",
    padding: "4px 8px",
    borderRadius: 4,
    marginTop: 4,
    fontSize: 10,
    color: "#a1a1aa",
    fontFamily: "monospace",
    whiteSpace: "pre-wrap",
    wordBreak: "break-all",
    maxHeight: 80,
    overflow: "auto",
  },
};

const LEVEL_COLORS: Record<string, string> = {
  Info: "#3b82f6",
  Warn: "#f59e0b",
  Error: "#ef4444",
  Command: "#8b5cf6",
  DryRun: "#06b6d4",
};

export function LogPanel() {
  const [entries, setEntries] = useState<LogEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    const fetchLog = async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const log = (await invoke("get_activity_log")) as LogEntry[];
        if (!cancelled) setEntries(log);
      } catch {
        // not in Tauri context
      }
    };
    fetchLog();
    const interval = setInterval(fetchLog, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return (
    <div style={styles.panel}>
      <div style={styles.header}>Activity Log ({entries.length} entries)</div>
      <div style={styles.list}>
        {[...entries].reverse().map((entry, i) => (
          <div key={i} style={styles.entry}>
            <div>
              <span
                style={{
                  ...styles.levelBadge,
                  color: LEVEL_COLORS[entry.level] || "#a1a1aa",
                  background: `${LEVEL_COLORS[entry.level] || "#a1a1aa"}18`,
                }}
              >
                {entry.level}
              </span>
              <span style={{ color: "#d4d4d8" }}>{entry.message}</span>
            </div>
            <div style={styles.timestamp}>
              {entry.category} — {new Date(entry.timestamp).toLocaleTimeString()}
            </div>
            {entry.command && <div style={styles.commandBlock}>$ {entry.command}</div>}
            {entry.output && (
              <div style={styles.commandBlock}>{entry.output}</div>
            )}
          </div>
        ))}
        {entries.length === 0 && (
          <div style={{ color: "#52525b", fontSize: 11, padding: 12 }}>
            No log entries yet.
          </div>
        )}
      </div>
    </div>
  );
}
