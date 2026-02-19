import type { CheckStatus } from "../types";

const STATUS_COLORS: Record<CheckStatus, string> = {
  Pass: "#22c55e",
  Warn: "#f59e0b",
  Fail: "#ef4444",
  Unknown: "#71717a",
};

const STATUS_BG: Record<CheckStatus, string> = {
  Pass: "#22c55e18",
  Warn: "#f59e0b18",
  Fail: "#ef444418",
  Unknown: "#71717a18",
};

interface Props {
  status: CheckStatus;
}

export function StatusBadge({ status }: Props) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 600,
        color: STATUS_COLORS[status],
        background: STATUS_BG[status],
      }}
    >
      {status}
    </span>
  );
}
