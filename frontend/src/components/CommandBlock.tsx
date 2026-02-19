import { useState } from "react";

interface Props {
  commands: string[];
  title?: string;
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    background: "#0c0c0e",
    border: "1px solid #27272a",
    borderRadius: 6,
    overflow: "hidden",
    marginTop: 12,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 12px",
    background: "#18181b",
    borderBottom: "1px solid #27272a",
    fontSize: 12,
    color: "#a1a1aa",
  },
  copyBtn: {
    padding: "2px 8px",
    borderRadius: 4,
    border: "1px solid #3f3f46",
    background: "transparent",
    color: "#a1a1aa",
    cursor: "pointer",
    fontSize: 11,
  },
  code: {
    padding: "12px",
    fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
    fontSize: 12,
    lineHeight: 1.6,
    color: "#d4d4d8",
    whiteSpace: "pre-wrap",
    overflowX: "auto",
  },
};

export function CommandBlock({ commands, title }: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const text = commands.filter((c) => !c.startsWith("#") && c.trim()).join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <span>{title || "Commands"}</span>
        <button style={styles.copyBtn} onClick={handleCopy}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <div style={styles.code}>
        {commands.map((cmd, i) => (
          <div key={i} style={{ color: cmd.startsWith("#") ? "#6b7280" : "#d4d4d8" }}>
            {cmd}
          </div>
        ))}
      </div>
    </div>
  );
}
