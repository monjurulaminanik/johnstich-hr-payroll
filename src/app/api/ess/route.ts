import { NextRequest, NextResponse } from "next/server";
import { getEmployee, listEmployees, getPayrollRun, listPeriods } from "@/lib/store";
import {
  ensureLeaveBalancesForEmployee,
  listLeaveApplications,
  listLeaveBalances,
  listLeaveTypes,
  listPunches,
  listRoster,
  listShifts,
  listPerformance,
} from "@/lib/hrm-store";

export const dynamic = "force-dynamic";

/**
 * ESS self-service — scope by employeeId query (demo admin can view any).
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  let employeeId = searchParams.get("employeeId") || "";

  const employees = await listEmployees(false);
  if (!employeeId) {
    employeeId = employees[0]?.id || "";
  }
  const employee = employeeId ? await getEmployee(employeeId) : undefined;
  if (!employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const year = new Date().getFullYear();
  const month = new Date().getMonth() + 1;
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;

  await ensureLeaveBalancesForEmployee(employeeId, year);
  const periods = await listPeriods();
  const periodId = periods[0]?.id;
  const run = periodId ? await getPayrollRun(periodId) : undefined;
  const payslip = run?.lines.find((l) => l.employeeId === employeeId) || null;

  const [balances, leaveTypes, applications, punches, roster, shifts, reviews] =
    await Promise.all([
      listLeaveBalances(employeeId, year),
      listLeaveTypes(),
      listLeaveApplications({ employeeId }),
      listPunches(from, to, employeeId),
      listRoster(from, to, employeeId),
      listShifts(),
      listPerformance(undefined, employeeId),
    ]);

  return NextResponse.json({
    employee,
    directory: employees.map((e) => ({
      id: e.id,
      name: e.name,
      cardNo: e.cardNo,
      designation: e.designation,
    })),
    balances,
    leaveTypes,
    applications,
    punches,
    roster,
    shifts,
    payslip,
    periodId,
    performance: reviews,
  });
}
