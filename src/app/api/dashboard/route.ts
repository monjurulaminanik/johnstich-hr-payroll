import { NextResponse } from "next/server";
import {
  listPeriods,
  getSections,
  getPayrollRun,
  getHeadcountStats,
  getAppMeta,
  listEmployees,
} from "@/lib/store";
import { summarizeLines } from "@/lib/payroll";

export const dynamic = "force-dynamic";

export async function GET() {
  const [meta, periods, counts, sections] = await Promise.all([
    getAppMeta(),
    listPeriods(),
    getHeadcountStats(),
    getSections(),
  ]);

  const activePeriod = periods[0];
  const run = activePeriod ? await getPayrollRun(activePeriod.id) : undefined;
  // Do not auto-generate payroll on dashboard — keeps GET fast
  const summary = run ? summarizeLines(run.lines) : null;

  const attendanceRate =
    run && run.lines.length
      ? run.lines.reduce((s, l) => s + l.paidDays / Math.max(l.monthDays, 1), 0) /
        run.lines.length
      : 0;

  // Only 8 recent employees (projection via list + slice)
  const recent = (await listEmployees()).slice(0, 8);

  return NextResponse.json({
    company: meta.company,
    period: activePeriod || null,
    storage: "mongodb",
    stats: {
      employees: counts.employees,
      wagesCount: counts.wagesCount,
      salaryCount: counts.salaryCount,
      sections: sections.length,
      netPayable: summary?.grand.netPayable || 0,
      otAmount: summary?.grand.otAmount || 0,
      totalSalary: summary?.grand.totalSalary || 0,
      advances: summary?.grand.advance || 0,
      attendanceRate,
      wagesNet: summary?.byPayType?.wages?.netPayable || 0,
      salaryNet: summary?.byPayType?.salary?.netPayable || 0,
      payrollReady: Boolean(run),
    },
    sectionBreakdown: summary?.bySection || [],
    byPayType: summary?.byPayType || null,
    recentEmployees: recent,
  });
}
