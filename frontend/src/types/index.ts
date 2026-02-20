export type CheckStatus = "Pass" | "Warn" | "Fail" | "Unknown";

export interface CheckResult {
  id: string;
  category: string;
  title: string;
  status: CheckStatus;
  detail: string;
  risk_if_failed: string;
  remediation: string;
  weight: number;
  commands_run: string[];
}

export interface SecurityReport {
  score: number;
  max_score: number;
  percentage: number;
  rating: string;
  rating_color: string;
  checks: CheckResult[];
  timestamp: string;
}

export interface ConnectionResult {
  success: boolean;
  whoami: string;
  uname: string;
  message: string;
}

export interface ServerProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  key_path: string;
  is_tailscale_ip: boolean;
}

export interface PreflightResult {
  os_info: string;
  uname: string;
  current_user: string;
  listening_ports: string;
  ssh_config: string;
  tailscale_status: string;
  openclaw_status: string;
  checks: CheckResult[];
}

export interface TailscaleStatus {
  installed: boolean;
  running: boolean;
  tailscale_ip: string | null;
  status_output: string;
}

export interface SshConfigInfo {
  permit_root_login: string;
  password_authentication: string;
  listen_address: string;
  raw_config: string;
}

export interface HardeningPreview {
  commands: string[];
  explanation: string[];
  new_user: string | null;
  tailscale_ip: string | null;
}

export interface HardeningResult {
  success: boolean;
  message: string;
  steps: StepResult[];
  rolled_back: boolean;
}

export interface StepResult {
  description: string;
  command: string;
  success: boolean;
  output: string;
}

export interface FirewallResult {
  listening_ports: string;
  public_exposure: ExposureCheck[];
  guidance: string[];
}

export interface ExposureCheck {
  port: string;
  binding: string;
  exposed: boolean;
  service: string;
}

export interface OpenClawStatus {
  installed: boolean;
  running: boolean;
  service_user: string;
  gateway_binding: string;
  dashboard_binding: string;
  env_permissions: string;
  details: string;
}

export interface TunnelStatus {
  running: boolean;
  local_port: number | null;
  remote_host: string | null;
  remote_port: number | null;
  pid: number | null;
}

export interface LogEntry {
  timestamp: string;
  level: "Info" | "Warn" | "Error" | "Command" | "DryRun";
  category: string;
  message: string;
  command: string | null;
  output: string | null;
}

export interface ConnectionConfig {
  host: string;
  port: number;
  username: string;
  key_path: string;
}

export type WizardStep =
  | "connection"
  | "preflight"
  | "tailscale"
  | "ssh-hardening"
  | "firewall"
  | "openclaw"
  | "dashboard"
  | "data-isolation"
  | "report";

export type CompletedSteps = Partial<Record<WizardStep, boolean>>;
