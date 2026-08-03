import { NextRequest, NextResponse } from "next/server";
import {
  attendanceScoreForEmployee,
  listPerformance,
  upsertPerformance,
} from "@/lib/hrm-store";
import type { PerformanceReview } from "@/lib/types";
import { slugId } from "@/lib/format";
import { listPeriods } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const periodLabel = searchParams.get("period") || undefined;
  const employeeId = searchParams.get("employeeId") || undefined;
  const reviews = await listPerformance(periodLabel, employeeId);
  return NextResponse.json({ reviews });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.action === "attendance-score") {
    const periods = await listPeriods();
    const periodId = body.periodId || periods[0]?.id;
    if (!body.employeeId || !periodId) {
      return NextResponse.json({ error: "employeeId/period required" }, { status: 400 });
    }
    const score = await attendanceScoreForEmployee(body.employeeId, periodId);
    return NextResponse.json({ score, periodId });
  }

  if (!body.employeeId || !body.periodLabel) {
    return NextResponse.json(
      { error: "employeeId and periodLabel required" },
      { status: 400 }
    );
  }

  let attendanceScore = Number(body.attendanceScore);
  if (!Number.isFinite(attendanceScore)) {
    const periods = await listPeriods();
    const periodId = periods[0]?.id;
    attendanceScore = periodId
      ? await attendanceScoreForEmployee(body.employeeId, periodId)
      : 80;
  }

  const id =
    body.id || slugId("perf", `${body.employeeId}-${body.periodLabel}`);
  const review: PerformanceReview = {
    id,
    employeeId: body.employeeId,
    periodLabel: body.periodLabel,
    kpiScore: Number(body.kpiScore) || 0,
    supervisorRating: Number(body.supervisorRating) || 3,
    attendanceScore,
    overallScore: Number(body.overallScore) || 0,
    comments: body.comments || "",
    reviewedBy: body.reviewedBy || "admin",
    reviewedAt: body.reviewedAt || new Date().toISOString(),
  };
  const saved = await upsertPerformance(review);
  return NextResponse.json({ review: saved });
}
