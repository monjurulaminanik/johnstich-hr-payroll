import { NextRequest, NextResponse } from "next/server";
import { listPunches, upsertPunch } from "@/lib/hrm-store";
import { getDbSnapshot } from "@/lib/store";
import { mergeZktecoConfig, publicZktecoView } from "@/lib/zkteco";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const from =
    searchParams.get("from") || new Date().toISOString().slice(0, 10);
  const to = searchParams.get("to") || from;
  const employeeId = searchParams.get("employeeId") || undefined;
  const punches = await listPunches(from, to, employeeId);

  const db = await getDbSnapshot();
  const zktecoCfg = mergeZktecoConfig(db.settings.zkteco);

  return NextResponse.json({
    punches,
    from,
    to,
    zkteco: publicZktecoView(zktecoCfg),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.employeeId || !body.date) {
    return NextResponse.json(
      { error: "employeeId and date required" },
      { status: 400 }
    );
  }
  const punch = await upsertPunch(body);
  return NextResponse.json({ punch });
}
