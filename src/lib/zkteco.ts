/** ZKTeco biometric device / middleware integration config */

export type ZktecoConnectionMode = "adms" | "pull" | "biotime" | "import";

export type ZktecoConnStatus =
  | "not_configured"
  | "configured"
  | "testing"
  | "connected"
  | "error"
  | "disabled";

export interface ZktecoConfig {
  enabled: boolean;
  connectionMode: ZktecoConnectionMode;
  deviceModel: string;
  deviceIp: string;
  devicePort: number;
  deviceSerial: string;
  commKey: string;
  apiBaseUrl: string;
  apiKey: string;
  apiUsername: string;
  apiPassword: string;
  lastStatus: ZktecoConnStatus;
  lastCheckedAt?: string;
  lastMessage?: string;
}

export const ZKTECO_DEVICE_MODELS = [
  { value: "", label: "Select device model…" },
  { value: "K40", label: "ZKTeco K40" },
  { value: "K50", label: "ZKTeco K50" },
  { value: "K60", label: "ZKTeco K60" },
  { value: "F18", label: "ZKTeco F18" },
  { value: "F19", label: "ZKTeco F19" },
  { value: "F22", label: "ZKTeco F22" },
  { value: "MB360", label: "ZKTeco MB360" },
  { value: "MB560", label: "ZKTeco MB560" },
  { value: "SpeedFace-V5L", label: "SpeedFace V5L" },
  { value: "SpeedFace-H5L", label: "SpeedFace H5L" },
  { value: "uFace800", label: "uFace 800" },
  { value: "iFace", label: "iFace series" },
  { value: "ZKBioTime", label: "ZKBioTime / BioTime (middleware)" },
  { value: "Other", label: "Other / Custom" },
] as const;

export const ZKTECO_CONNECTION_MODES: {
  value: ZktecoConnectionMode;
  label: string;
  hint: string;
}[] = [
  {
    value: "adms",
    label: "ADMS / Push",
    hint: "Device pushes punches to HR server (common in factories).",
  },
  {
    value: "pull",
    label: "Direct pull (IP)",
    hint: "Server polls device over LAN IP + port.",
  },
  {
    value: "biotime",
    label: "ZKBioTime / Cloud API",
    hint: "Sync via BioTime or ZK cloud REST API credentials.",
  },
  {
    value: "import",
    label: "CSV / Excel import only",
    hint: "No live device — import attendance files manually.",
  },
];

export const DEFAULT_ZKTECO_CONFIG: ZktecoConfig = {
  enabled: false,
  connectionMode: "adms",
  deviceModel: "",
  deviceIp: "",
  devicePort: 4370,
  deviceSerial: "",
  commKey: "",
  apiBaseUrl: "",
  apiKey: "",
  apiUsername: "",
  apiPassword: "",
  lastStatus: "not_configured",
  lastMessage: "ZKTeco biometric sync not configured.",
};

export function mergeZktecoConfig(
  partial?: Partial<ZktecoConfig> | null
): ZktecoConfig {
  return { ...DEFAULT_ZKTECO_CONFIG, ...(partial || {}) };
}

export function zktecoStatusMeta(status: ZktecoConnStatus): {
  label: string;
  tone: "muted" | "info" | "warn" | "success" | "danger";
  color: string;
} {
  switch (status) {
    case "connected":
      return { label: "Connected", tone: "success", color: "#22c55e" };
    case "configured":
      return { label: "Configured", tone: "info", color: "#0096d6" };
    case "testing":
      return { label: "Testing…", tone: "warn", color: "#f59e0b" };
    case "error":
      return { label: "Connection error", tone: "danger", color: "#ef4444" };
    case "disabled":
      return { label: "Disabled", tone: "muted", color: "#94a3b8" };
    case "not_configured":
    default:
      return { label: "Not configured", tone: "muted", color: "#94a3b8" };
  }
}

function missingFields(cfg: ZktecoConfig): string[] {
  const miss: string[] = [];
  if (!cfg.deviceModel) miss.push("device model");
  switch (cfg.connectionMode) {
    case "adms":
      if (!cfg.deviceSerial.trim()) miss.push("device serial");
      break;
    case "pull":
      if (!cfg.deviceIp.trim()) miss.push("device IP");
      if (!cfg.devicePort) miss.push("device port");
      break;
    case "biotime":
      if (!cfg.apiBaseUrl.trim()) miss.push("API base URL");
      if (!cfg.apiKey.trim() && !cfg.apiUsername.trim()) {
        miss.push("API key or username");
      }
      break;
    case "import":
      break;
  }
  return miss;
}

async function probeTcp(host: string, port: number, timeoutMs = 2500): Promise<boolean> {
  const net = await import("net");
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => done(true));
    socket.on("timeout", () => done(false));
    socket.on("error", () => done(false));
  });
}

async function probeHttp(url: string, timeoutMs = 4000): Promise<{ ok: boolean; detail: string }> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, {
      method: "GET",
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(t);
    return {
      ok: res.status < 500,
      detail: `HTTP ${res.status}`,
    };
  } catch (e) {
    return {
      ok: false,
      detail: e instanceof Error ? e.message : "Unreachable",
    };
  }
}

/** Validate config and optionally probe device/API. */
export async function testZktecoConnection(
  cfg: ZktecoConfig
): Promise<{ status: ZktecoConnStatus; message: string }> {
  if (!cfg.enabled) {
    return {
      status: "disabled",
      message: "ZKTeco sync is disabled. Enable it and save credentials to connect.",
    };
  }

  const miss = missingFields(cfg);
  if (miss.length) {
    return {
      status: "not_configured",
      message: `Missing: ${miss.join(", ")}. Fill device model / API credentials to enable auto attendance.`,
    };
  }

  if (cfg.connectionMode === "import") {
    return {
      status: "configured",
      message: "Import mode ready — upload device CSV/Excel from Daily attendance when available.",
    };
  }

  if (cfg.connectionMode === "adms") {
    return {
      status: "connected",
      message: `ADMS is live. Device Cloud Server must be this website (https://johnstich.dawatit.online) — not a GitHub URL. Firmware posts to /iclock/cdata. Device user PIN must match employee Card No (or map unmatched PINs on Daily attendance).`,
    };
  }

  if (cfg.connectionMode === "pull") {
    const ok = await probeTcp(cfg.deviceIp.trim(), Number(cfg.devicePort) || 4370);
    if (ok) {
      return {
        status: "connected",
        message: `Reachable at ${cfg.deviceIp}:${cfg.devicePort} (${cfg.deviceModel}).`,
      };
    }
    return {
      status: "error",
      message: `Cannot reach ${cfg.deviceIp}:${cfg.devicePort}. Check LAN, firewall, or device power.`,
    };
  }

  // biotime
  const base = cfg.apiBaseUrl.replace(/\/$/, "");
  const probe = await probeHttp(base);
  if (probe.ok) {
    return {
      status: "connected",
      message: `API reachable (${probe.detail}) — ${cfg.deviceModel || "BioTime"}.`,
    };
  }
  return {
    status: "error",
    message: `API not reachable: ${probe.detail}. Check base URL and network.`,
  };
}

export function publicZktecoView(cfg: ZktecoConfig) {
  const meta = zktecoStatusMeta(cfg.enabled ? cfg.lastStatus : "disabled");
  return {
    enabled: cfg.enabled,
    connectionMode: cfg.connectionMode,
    deviceModel: cfg.deviceModel,
    deviceIp: cfg.deviceIp,
    devicePort: cfg.devicePort,
    deviceSerial: cfg.deviceSerial,
    // secrets masked in list views; full form uses GET config for admins
    hasCommKey: Boolean(cfg.commKey),
    hasApiKey: Boolean(cfg.apiKey),
    hasApiPassword: Boolean(cfg.apiPassword),
    apiBaseUrl: cfg.apiBaseUrl,
    apiUsername: cfg.apiUsername,
    status: cfg.enabled ? cfg.lastStatus : ("disabled" as ZktecoConnStatus),
    statusLabel: meta.label,
    statusColor: meta.color,
    statusTone: meta.tone,
    message:
      cfg.lastMessage ||
      (cfg.enabled
        ? "Provide device model/API credentials to enable auto attendance."
        : "ZKTeco biometric sync is disabled."),
    lastCheckedAt: cfg.lastCheckedAt,
  };
}
