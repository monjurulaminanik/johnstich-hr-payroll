import { NextRequest, NextResponse } from "next/server";
import {
  dayCount,
  ensureLeaveBalancesForEmployee,
  listLeaveApplications,
  listLeaveBalances,
  listLeaveTypes,
  reviewLeaveApplication,
  upsertLeaveApplication,
  upsertLeaveType,
} from "@/lib/hrm-store";
import type { LeaveApplication, LeaveStatus, LeaveType } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const view = searchParams.get("view") || "applications";
  const employeeId = searchParams.get("employeeId") || undefined;
  const status = searchParams.get("status") as LeaveStatus | null;
  const year = Number(searchParams.get("year") || new Date().getFullYear());

  if (view === "types") {
    return NextResponse.json({ leaveTypes: await listLeaveTypes(true) });
  }
  if (view === "balances") {
    if (employeeId) await ensureLeaveBalancesForEmployee(employeeId, year);
    return NextResponse.json({
      balances: await listLeaveBalances(employeeId, year),
      leaveTypes: await listLeaveTypes(),
    });
  }

  const applications = await listLeaveApplications({
    employeeId,
    status: status || undefined,
  });
  return NextResponse.json({
    applications,
    leaveTypes: await listLeaveTypes(),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.action === "upsert-type") {
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });
    const id = body.id || slugId("lt", body.code || name);
    const leaveType: LeaveType = {
      id,
      name,
      code: body.code || "other",
      paid: body.paid !== false,
      annualQuota: Number(body.annualQuota) || 0,
      carryForward: Boolean(body.carryForward),
      status: body.status === "inactive" ? "inactive" : "active",
    };
    await upsertLeaveType(leaveType);
    return NextResponse.json({ leaveType });
  }

  if (body.action === "review") {
    if (!body.id || !["approved", "rejected", "cancelled"].includes(body.status)) {
      return NextResponse.json({ error: "id and status required" }, { status: 400 });
    }
    const app = await reviewLeaveApplication(
      body.id,
      body.status,
      body.reviewedBy || "admin",
      body.reviewNote
    );
    if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ application: app });
  }

  // Default: create/update application
  const employeeId = String(body.employeeId || "");
  const leaveTypeId = String(body.leaveTypeId || "");
  const fromDate = String(body.fromDate || "");
  const toDate = String(body.toDate || fromDate);
  if (!employeeId || !leaveTypeId || !fromDate) {
    return NextResponse.json(
      { error: "employeeId, leaveTypeId, fromDate required" },
      { status: 400 }
    );
  }
  const days = Number(body.days) || dayCount(fromDate, toDate);
  const id = body.id || slugId("leave", `${employeeId}-${fromDate}-${Date.now()}`);
  const application: LeaveApplication = {
    id,
    employeeId,
    leaveTypeId,
    fromDate,
    toDate,
    days,
    reason: String(body.reason || "").trim(),
    status: (body.status as LeaveStatus) || "pending",
    appliedAt: body.appliedAt || new Date().toISOString(),
    reviewedAt: body.reviewedAt,
    reviewedBy: body.reviewedBy,
    reviewNote: body.reviewNote,
  };
  await ensureLeaveBalancesForEmployee(employeeId, Number(fromDate.slice(0, 4)));
  await upsertLeaveApplication(application);
  return NextResponse.json({ application });
}
