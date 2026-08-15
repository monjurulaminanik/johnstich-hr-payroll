import { NextRequest } from "next/server";
import { admsOk, ingestAdmsAttLog, parseAttLogBody } from "@/lib/zkteco-adms";
import { getAppMeta, updateMeta } from "@/lib/store";
import { mergeZktecoConfig } from "@/lib/zkteco";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * ZKTeco ADMS / Push protocol endpoint.
 * Device config Server URL should be: https://YOUR-DOMAIN  (firmware appends /iclock/cdata)
 */
export async function GET(req: NextRequest) {
  const sn = req.nextUrl.searchParams.get("SN") || req.nextUrl.searchParams.get("sn") || "";
  const options = req.nextUrl.searchParams.get("options") || "";

  // Heartbeat / options handshake
  if (options === "all" || req.nextUrl.searchParams.has("options")) {
    try {
      const meta = await getAppMeta();
      const cfg = mergeZktecoConfig(meta.settings.zkteco);
      await updateMeta({
        settings: {
          ...meta.settings,
          zkteco: {
            ...cfg,
            enabled: true,
            connectionMode: "adms",
            deviceSerial: cfg.deviceSerial || sn,
            lastStatus: "connected",
            lastCheckedAt: new Date().toISOString(),
            lastMessage:
              cfg.lastMessage && /push|unmatched|accepted/i.test(cfg.lastMessage)
                ? cfg.lastMessage
                : `Device heartbeat SN=${sn || "?"} — waiting for ATTLOG punches.`,
          },
        },
      });
    } catch {
      /* ignore meta errors during handshake */
    }
    // Minimal ADMS options reply
    return new Response(
      [
        "GET OPTION FROM: " + (sn || "UNKNOWN"),
        "ATTLOGStamp=None",
        "OPERLOGStamp=None",
        "ATTPHOTOStamp=None",
        "ErrorDelay=30",
        "Delay=10",
        "TransTimes=00:00;14:00",
        "TransInterval=1",
        "TransFlag=1111000000",
        "TimeZone=6",
        "Realtime=1",
        "Encrypt=0",
      ].join("\n"),
      { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } }
    );
  }

  return admsOk();
}

export async function POST(req: NextRequest) {
  const sn = req.nextUrl.searchParams.get("SN") || req.nextUrl.searchParams.get("sn") || "";
  const table = (req.nextUrl.searchParams.get("table") || "").toUpperCase();
  const body = await req.text();

  const parsed = parseAttLogBody(body);
  const looksLikeAtt = table === "ATTLOG" || (!table && parsed.length > 0);

  if (looksLikeAtt && parsed.length > 0) {
    try {
      const result = await ingestAdmsAttLog(sn, body);
      // Firmware expects OK even if some PINs unmatched
      return admsOk(
        result.unmatched
          ? `Accepted=${result.accepted} Unmatched=${result.unmatched}`
          : undefined
      );
    } catch (e) {
      console.error("ADMS ATTLOG error", e);
      return new Response("ERROR", { status: 500, headers: { "Content-Type": "text/plain" } });
    }
  }

  // OPERLOG / other tables — acknowledge
  return admsOk();
}
