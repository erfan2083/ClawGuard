import type { WizardStep, CompletedSteps } from "../types";

interface SidebarProps {
  currentStep: WizardStep;
  setCurrentStep: (step: WizardStep) => void;
  connected: boolean;
  completedSteps: CompletedSteps;
}

const STEPS: { id: WizardStep; label: string; number: number }[] = [
  { id: "connection", label: "Connection", number: 1 },
  { id: "preflight", label: "Preflight Audit", number: 2 },
  { id: "tailscale", label: "Private Network", number: 3 },
  { id: "ssh-hardening", label: "SSH Hardening", number: 4 },
  { id: "firewall", label: "Firewall Check", number: 5 },
  { id: "openclaw", label: "OpenClaw Setup", number: 6 },
  { id: "dashboard", label: "Dashboard Access", number: 7 },
  { id: "data-isolation", label: "Data Isolation", number: 8 },
  { id: "report", label: "Security Report", number: 9 },
];

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: 220,
    minWidth: 220,
    background: "#18181b",
    borderRight: "1px solid #27272a",
    padding: "16px 0",
    overflowY: "auto",
  },
  stepItem: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 16px",
    cursor: "pointer",
    fontSize: 13,
    color: "#71717a",
    transition: "all 0.15s",
    borderLeft: "3px solid transparent",
  },
  stepItemActive: {
    color: "#f4f4f5",
    background: "#27272a",
    borderLeftColor: "#3b82f6",
  },
  stepItemDisabled: {
    opacity: 0.4,
    cursor: "not-allowed",
  },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: "50%",
    border: "1.5px solid #3f3f46",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 11,
    fontWeight: 600,
    flexShrink: 0,
  },
  stepNumberActive: {
    background: "#3b82f6",
    borderColor: "#3b82f6",
    color: "#fff",
  },
  stepNumberCompleted: {
    background: "#22c55e",
    borderColor: "#22c55e",
    color: "#fff",
  },
};

export function Sidebar({ currentStep, setCurrentStep, connected, completedSteps }: SidebarProps) {
  return (
    <div style={styles.sidebar}>
      {STEPS.map((step) => {
        const isActive = currentStep === step.id;
        const isDisabled = step.id !== "connection" && !connected;
        const isCompleted = !!completedSteps[step.id];
        return (
          <div
            key={step.id}
            style={{
              ...styles.stepItem,
              ...(isActive ? styles.stepItemActive : {}),
              ...(isDisabled ? styles.stepItemDisabled : {}),
            }}
            onClick={() => !isDisabled && setCurrentStep(step.id)}
          >
            <div
              style={{
                ...styles.stepNumber,
                ...(isActive ? styles.stepNumberActive : {}),
                ...(!isActive && isCompleted ? styles.stepNumberCompleted : {}),
              }}
            >
              {isCompleted && !isActive ? "\u2713" : step.number}
            </div>
            <span>{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}
