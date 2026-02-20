interface Props {
  onNext: () => void;
  onComplete: () => void;
  checked: Record<string, boolean>;
  setChecked: (val: Record<string, boolean>) => void;
}

const s: Record<string, React.CSSProperties> = {
  h2: { fontSize: 20, fontWeight: 600, color: "#f4f4f5", marginBottom: 4 },
  desc: { color: "#a1a1aa", fontSize: 13, marginBottom: 24, lineHeight: 1.5 },
  btn: {
    padding: "8px 20px", borderRadius: 6, border: "none", background: "#3b82f6",
    color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer", marginTop: 20,
  },
  card: {
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "16px", marginTop: 16,
  },
  checkItem: {
    display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 0",
    borderBottom: "1px solid #1a1a1e", fontSize: 13,
  },
  checkbox: { marginTop: 2, accentColor: "#3b82f6" },
  checkLabel: { color: "#f4f4f5", fontWeight: 500 },
  checkDesc: { color: "#a1a1aa", fontSize: 12, marginTop: 2 },
  warn: {
    padding: "12px", borderRadius: 6, background: "#f59e0b10", border: "1px solid #f59e0b30",
    color: "#fcd34d", fontSize: 12, lineHeight: 1.5,
  },
  scoreCard: {
    background: "#18181b", border: "1px solid #27272a", borderRadius: 6,
    padding: "16px", marginTop: 16, display: "flex", alignItems: "center",
    justifyContent: "space-between",
  },
};

interface ChecklistItem {
  id: string;
  title: string;
  description: string;
}

const CHECKLIST: ChecklistItem[] = [
  {
    id: "dedicated_account",
    title: "Use a dedicated email/Google account for the bot",
    description:
      "Create a brand-new Gmail/Drive account for OpenClaw. Do not connect your primary personal or work accounts.",
  },
  {
    id: "manual_forwarding",
    title: "Prefer manual forwarding of relevant emails only",
    description:
      "Instead of giving the bot full mailbox access, manually forward only the emails you want it to process.",
  },
  {
    id: "api_spend_limit",
    title: "Set a hard monthly spend limit on API keys",
    description:
      "If using API keys (OpenAI, Anthropic, etc.), set a hard monthly budget cap to prevent runaway costs from prompt injection or loops.",
  },
  {
    id: "minimal_permissions",
    title: "Grant minimal permissions to connected services",
    description:
      "Only grant the bot access to the specific services and scopes it needs. Avoid broad OAuth scopes.",
  },
  {
    id: "review_bot_actions",
    title: "Regularly review bot action logs",
    description:
      "Periodically check what actions the bot has taken to catch unexpected behavior early.",
  },
];

export function DataIsolationStep({ onNext, onComplete, checked, setChecked }: Props) {
  const toggle = (id: string) => {
    const next = { ...checked, [id]: !checked[id] };
    setChecked(next);
    const completed = Object.values(next).filter(Boolean).length;
    if (completed >= CHECKLIST.length) onComplete();
  };

  const total = CHECKLIST.length;
  const completed = Object.values(checked).filter(Boolean).length;
  const score = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={s.h2}>Step 8: Data Isolation & Prompt Injection Defense</h2>
      <p style={s.desc}>
        These are advisory best practices to minimize the data exposed to your AI agent and
        reduce the impact of prompt injection attacks. Check each item as you complete it.
      </p>

      <div style={s.warn}>
        <strong>Why this matters:</strong> AI agents with access to your primary email, calendar,
        or cloud storage can be manipulated via prompt injection in incoming messages. Isolating
        the bot's access limits the blast radius.
      </div>

      <div style={s.card}>
        {CHECKLIST.map((item) => (
          <div key={item.id} style={s.checkItem}>
            <input
              type="checkbox"
              style={s.checkbox}
              checked={!!checked[item.id]}
              onChange={() => toggle(item.id)}
            />
            <div>
              <div style={s.checkLabel}>{item.title}</div>
              <div style={s.checkDesc}>{item.description}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={s.scoreCard}>
        <div>
          <span style={{ color: "#a1a1aa", fontSize: 13 }}>Data Isolation Score</span>
        </div>
        <span
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: score >= 80 ? "#22c55e" : score >= 40 ? "#f59e0b" : "#ef4444",
          }}
        >
          {score}%
        </span>
      </div>
      <div style={{ color: "#52525b", fontSize: 11, marginTop: 4 }}>
        {completed}/{total} items confirmed. This is a self-reported advisory score.
      </div>

      <button style={s.btn} onClick={onNext}>
        Continue to Security Report
      </button>
    </div>
  );
}
