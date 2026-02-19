import { useState, useCallback } from "react";
import type { ConnectionConfig } from "../types";

export function useConnection() {
  const [config, setConfig] = useState<ConnectionConfig>({
    host: "",
    port: 22,
    username: "",
    key_path: "",
  });
  const [connected, setConnected] = useState(false);

  const updateConfig = useCallback((updates: Partial<ConnectionConfig>) => {
    setConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  return { config, updateConfig, connected, setConnected };
}
