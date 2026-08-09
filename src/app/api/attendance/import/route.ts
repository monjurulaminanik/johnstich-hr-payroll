import { NextRequest, NextResponse } from "next/server";
import {
  deleteAttendanceImport,
  listAttendanceImports,
  previewAttendanceImport,
  runAttendanceImport,
} from "@/lib/attendance-import-store";
import { listPeriods } from "@/lib/store";
import { periodLabel } from "@/lib/payroll";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const periodId = searchParams.get("periodId") || undefined;
  const [imports, periods] = await Promise.all([
    listAttendanceImports(periodId),
    listPeriods(),
  ]);
  return NextResponse.json({ imports, periods });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action || "import";
    const filename = String(body.filename || "attendance.xls");
    const base64 = String(body.fileBase64 || "");
    if (!base64) {
      return NextResponse.json({ error: "fileBase64 required" }, { status: 400 });
    }
    const buffer = Buffer.from(base64.replace(/^data:.*?;base64,/, ""), "base64");

    if (action === "preview") {
      const preview = await previewAttendanceImport(buffer);
      return NextResponse.json({ ok: true, preview });
    }

    if (action === "import") {
      const year = Number(body.year);
      const month = Number(body.month);
      if (!year || !month || month < 1 || month > 12) {
        return NextResponse.json(
          { error: "year and month required (pick the month to sync)" },
          { status: 400 }
        );
      }
      const result = await runAttendanceImport({
        buffer,
        filename,
        year,
        month,
        syncMonthly: body.syncMonthly !== false,
        createdBy: "admin",
      });
      return NextResponse.json({
        ok: true,
        ...result,
        message: `Imported ${result.batch.punchesCreated} punches for ${periodLabel(year, month)}. ${
          result.batch.matchedEmployees
        } employees matched${
          result.periodCreated ? " · new payroll period created" : ""
        }${result.payrollRegenerated ? " · monthly sheet + payroll synced" : ""}.`,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Import failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const result = await deleteAttendanceImport(id);
    return NextResponse.json({
      ...result,
      message: `Deleted import history · removed ${result.punchesRemoved} punches${
        result.payrollRegenerated ? " · period rebuilt" : ""
      }.`,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Delete failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
