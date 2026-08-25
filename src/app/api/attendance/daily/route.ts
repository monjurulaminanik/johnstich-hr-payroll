import { NextRequest, NextResponse } from "next/server";
import { listPunches, upsertPunch } from "@/lib/hrm-store";
import { getAppMeta } from "@/lib/store";
import { mergeZktecoConfig, publicZktecoView } from "@/lib/zkteco";
import { jsonError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const from =
      searchParams.get("from") || new Date().toISOString().slice(0, 10);
    const to = searchParams.get("to") || from;
    const employeeId = searchParams.get("employeeId") || undefined;
    const [punches, meta] = await Promise.all([
      listPunches(from, to, employeeId),
      getAppMeta(),
    ]);
    const zktecoCfg = mergeZktecoConfig(meta.settings.zkteco);

    return NextResponse.json({
      punches,
      from,
      to,
      zkteco: publicZktecoView(zktecoCfg),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.employeeId || !body.date) {
      return NextResponse.json(
        { error: "employeeId and date required" },
        { status: 400 }
      );
    }
    const punch = await upsertPunch(body);
    return NextResponse.json({ punch });
  } catch (err) {
    return jsonError(err);
  }
}
