import { NextResponse } from "next/server";
import { getHeadcountStats } from "@/lib/store";
import { listNotifications } from "@/lib/hrm-store";

export const dynamic = "force-dynamic";

/** Lightweight nav stats — replaces full /api/dashboard in AppShell */
export async function GET() {
  const [counts, notifications] = await Promise.all([
    getHeadcountStats(),
    listNotifications(20, true).catch(() => []),
  ]);
  return NextResponse.json({
    employees: counts.employees,
    wagesCount: counts.wagesCount,
    salaryCount: counts.salaryCount,
    unread: Array.isArray(notifications) ? notifications.length : 0,
  });
}
