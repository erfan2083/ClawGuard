import { useState, useCallback } from "react";
import type { ConnectionConfig, WizardStep, SecurityReport, CompletedSteps } from "./types";
import { Sidebar } from "./components/Sidebar";
import { SecurityScoreBar } from "./components/SecurityScoreBar";
import { LogPanel } from "./components/LogPanel";
import { ConnectionStep } from "./steps/ConnectionStep";
import { PreflightStep } from "./steps/PreflightStep";
import { TailscaleStep } from "./steps/TailscaleStep";
import { SshHardeningStep } from "./steps/SshHardeningStep";
import { FirewallStep } from "./steps/FirewallStep";
import { OpenClawStep } from "./steps/OpenClawStep";
import { DashboardStep } from "./steps/DashboardStep";
import { DataIsolationStep } from "./steps/DataIsolationStep";
import { ReportStep } from "./steps/ReportStep";

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif',
    color: "#e4e4e7",
    background: "#09090b",
    overflow: "hidden",
  },
  main: {
    display: "flex",
    flex: 1,
    overflow: "hidden",
  },
  content: {
    flex: 1,
    overflow: "auto",
    padding: "24px 32px",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 24px",
    background: "#18181b",
    borderBottom: "1px solid #27272a",
  },
  logo: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  logoIcon: {
    width: 28,
    height: 28,
    background: "#3b82f6",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#fff",
    fontWeight: 700,
    fontSize: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: 600,
    color: "#f4f4f5",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  dryRunToggle: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: 12,
    color: "#a1a1aa",
    cursor: "pointer",
  },
  logToggle: {
    padding: "4px 12px",
    borderRadius: 4,
    border: "1px solid #27272a",
    background: "transparent",
    color: "#a1a1aa",
    cursor: "pointer",
    fontSize: 12,
  },
};

function App() {
  const [currentStep, setCurrentStep] = useState<WizardStep>("connection");
  const [connected, setConnected] = useState(false);
  const [config, setConfig] = useState<ConnectionConfig>({
    host: "",
    port: 22,
    username: "",
    key_path: "",
  });
  const [report, setReport] = useState<SecurityReport | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [dryRun, setDryRun] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<CompletedSteps>({});
  const [dataIsolationChecked, setDataIsolationChecked] = useState<Record<string, boolean>>({});

  const updateConfig = useCallback((updates: Partial<ConnectionConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  const markComplete = useCallback((step: WizardStep) => {
    setCompletedSteps((prev) => ({ ...prev, [step]: true }));
  }, []);

  const handleToggleDryRun = useCallback(async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const newVal = !dryRun;
      await invoke("set_dry_run", { enabled: newVal });
      setDryRun(newVal);
    } catch {
      setDryRun(!dryRun);
    }
  }, [dryRun]);

  const renderStep = () => {
    switch (currentStep) {
      case "connection":
        return (
          <ConnectionStep
            config={config}
            updateConfig={updateConfig}
            connected={connected}
            setConnected={setConnected}
            onNext={() => setCurrentStep("preflight")}
            onComplete={() => markComplete("connection")}
          />
        );
      case "preflight":
        return (
          <PreflightStep
            config={config}
            onNext={() => setCurrentStep("tailscale")}
            onComplete={() => markComplete("preflight")}
          />
        );
      case "tailscale":
        return (
          <TailscaleStep
            config={config}
            onNext={() => setCurrentStep("ssh-hardening")}
            onComplete={() => markComplete("tailscale")}
          />
        );
      case "ssh-hardening":
        return (
          <SshHardeningStep
            config={config}
            onNext={() => setCurrentStep("firewall")}
            onComplete={() => markComplete("ssh-hardening")}
          />
        );
      case "firewall":
        return (
          <FirewallStep
            config={config}
            onNext={() => setCurrentStep("openclaw")}
            onComplete={() => markComplete("firewall")}
          />
        );
      case "openclaw":
        return (
          <OpenClawStep
            config={config}
            onNext={() => setCurrentStep("dashboard")}
            onComplete={() => markComplete("openclaw")}
          />
        );
      case "dashboard":
        return (
          <DashboardStep
            config={config}
            onNext={() => setCurrentStep("data-isolation")}
            onComplete={() => markComplete("dashboard")}
          />
        );
      case "data-isolation":
        return (
          <DataIsolationStep
            onNext={() => setCurrentStep("report")}
            onComplete={() => markComplete("data-isolation")}
            checked={dataIsolationChecked}
            setChecked={setDataIsolationChecked}
          />
        );
      case "report":
        return (
          <ReportStep
            config={config}
            report={report}
            setReport={(r) => {
              setReport(r);
              markComplete("report");
            }}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div style={styles.app}>
      <div style={styles.header}>
        <div style={styles.logo}>
          <div style={styles.logoIcon}>CG</div>
          <span style={styles.title}>ClawGuard</span>
        </div>
        <div style={styles.headerRight}>
          <label style={styles.dryRunToggle} onClick={handleToggleDryRun}>
            <input
              type="checkbox"
              checked={dryRun}
              onChange={() => {}}
              style={{ marginRight: 4 }}
            />
            Dry Run Mode
          </label>
          <button style={styles.logToggle} onClick={() => setShowLog(!showLog)}>
            {showLog ? "Hide Log" : "Activity Log"}
          </button>
        </div>
      </div>
      <div style={styles.main}>
        <Sidebar
          currentStep={currentStep}
          setCurrentStep={setCurrentStep}
          connected={connected}
          completedSteps={completedSteps}
        />
        <div style={styles.content}>{renderStep()}</div>
        {showLog && <LogPanel />}
      </div>
      <SecurityScoreBar report={report} />
    </div>
  );
}

export default App;
