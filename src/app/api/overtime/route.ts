import { NextRequest, NextResponse } from "next/server";
import {
  listOtDaily,
  listOtPolicies,
  monthlyOtReport,
  upsertOtDaily,
  upsertOtPolicy,
} from "@/lib/hrm-store";
import type { OtDailyLog, OtPolicy } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const view = searchParams.get("view") || "daily";
  const year = Number(searchParams.get("year") || new Date().getFullYear());
  const month = Number(searchParams.get("month") || new Date().getMonth() + 1);
  const from =
    searchParams.get("from") ||
    `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(year, month, 0).getDate();
  const to =
    searchParams.get("to") ||
    `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  const employeeId = searchParams.get("employeeId") || undefined;

  if (view === "policies") {
    return NextResponse.json({ policies: await listOtPolicies() });
  }
  if (view === "monthly") {
    return NextResponse.json(await monthlyOtReport(year, month));
  }

  return NextResponse.json({
    daily: await listOtDaily(from, to, employeeId),
    policies: await listOtPolicies(),
    from,
    to,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.action === "upsert-policy") {
    const id = body.id || slugId("otpol", body.name || "default");
    const policy: OtPolicy = {
      id,
      name: String(body.name || "OT policy"),
      afterHours: Number(body.afterHours) || 8,
      rateMultiplier: Number(body.rateMultiplier) || 1,
      labourOnly: body.labourOnly !== false,
      active: body.active !== false,
    };
    await upsertOtPolicy(policy);
    return NextResponse.json({ policy });
  }

  if (!body.employeeId || !body.date) {
    return NextResponse.json(
      { error: "employeeId and date required" },
      { status: 400 }
    );
  }
  const log: OtDailyLog = {
    id: body.id || `${body.employeeId}::${body.date}`,
    employeeId: body.employeeId,
    date: body.date,
    otHours: Number(body.otHours) || 0,
    notes: body.notes || "",
  };
  await upsertOtDaily(log);
  return NextResponse.json({ log });
}
