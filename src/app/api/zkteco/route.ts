import { NextResponse } from "next/server";
import { getAppMeta, updateMeta } from "@/lib/store";
import { jsonError } from "@/lib/api-error";
import {
  DEFAULT_ZKTECO_CONFIG,
  mergeZktecoConfig,
  publicZktecoView,
  testZktecoConnection,
  type ZktecoConfig,
  ZKTECO_CONNECTION_MODES,
  ZKTECO_DEVICE_MODELS,
} from "@/lib/zkteco";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function readConfig(): Promise<ZktecoConfig> {
  const meta = await getAppMeta();
  return mergeZktecoConfig(meta.settings.zkteco);
}

async function writeConfig(cfg: ZktecoConfig) {
  const meta = await getAppMeta();
  await updateMeta({
    settings: {
      ...meta.settings,
      zkteco: cfg,
    },
  });
}

export async function GET() {
  try {
    const cfg = await readConfig();
    return NextResponse.json({
      config: cfg,
      view: publicZktecoView(cfg),
      options: {
        deviceModels: ZKTECO_DEVICE_MODELS,
        connectionModes: ZKTECO_CONNECTION_MODES,
        defaults: DEFAULT_ZKTECO_CONFIG,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body.action || "save";

  if (action === "save") {
    const current = await readConfig();
    const next = mergeZktecoConfig({
      ...current,
      ...body.config,
      enabled: Boolean(body.config?.enabled),
      devicePort: Number(body.config?.devicePort) || 4370,
    });

    if (!next.enabled) {
      next.lastStatus = "disabled";
      next.lastMessage = "ZKTeco biometric sync is disabled.";
    } else if (next.lastStatus === "disabled" || next.lastStatus === "not_configured") {
      next.lastStatus = "configured";
      next.lastMessage =
        "Credentials saved. Click Test connection to verify device / API reachability.";
    }

    next.lastCheckedAt = new Date().toISOString();
    await writeConfig(next);

    return NextResponse.json({
      ok: true,
      config: next,
      view: publicZktecoView(next),
    });
  }

  if (action === "test") {
    const current = await readConfig();
    const candidate = body.config
      ? mergeZktecoConfig({ ...current, ...body.config })
      : current;

    const result = await testZktecoConnection(candidate);
    const next: ZktecoConfig = {
      ...candidate,
      lastStatus: result.status,
      lastMessage: result.message,
      lastCheckedAt: new Date().toISOString(),
    };
    await writeConfig(next);

    return NextResponse.json({
      ok: result.status === "connected" || result.status === "configured",
      config: next,
      view: publicZktecoView(next),
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return jsonError(err);
  }
}
