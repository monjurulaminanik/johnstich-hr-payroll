import { NextRequest, NextResponse } from "next/server";
import {
  bulkAssignRoster,
  listRoster,
  listShifts,
  listShiftSwaps,
  seedRosterDemoWeek,
  upsertRosterEntry,
  upsertShift,
  upsertShiftSwap,
} from "@/lib/hrm-store";
import type { RosterEntry, Shift, ShiftSwap } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const view = searchParams.get("view") || "roster";
  const from =
    searchParams.get("from") ||
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const to =
    searchParams.get("to") ||
    new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10);
  const employeeId = searchParams.get("employeeId") || undefined;

  if (view === "shifts") {
    return NextResponse.json({ shifts: await listShifts(true) });
  }
  if (view === "swaps") {
    return NextResponse.json({
      swaps: await listShiftSwaps(),
      shifts: await listShifts(),
    });
  }

  return NextResponse.json({
    roster: await listRoster(from, to, employeeId),
    shifts: await listShifts(),
    from,
    to,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.action === "upsert-shift") {
    const code = body.code || "A";
    const id = body.id || slugId("shift", code);
    const shift: Shift = {
      id,
      code,
      name: String(body.name || code),
      startTime: body.startTime || "08:00",
      endTime: body.endTime || "20:00",
      crossMidnight: Boolean(body.crossMidnight),
      status: body.status === "inactive" ? "inactive" : "active",
    };
    await upsertShift(shift);
    return NextResponse.json({ shift });
  }

  if (body.action === "assign") {
    const employeeIds: string[] = body.employeeIds || (body.employeeId ? [body.employeeId] : []);
    if (!employeeIds.length || !body.from || !body.to || !body.shiftId) {
      return NextResponse.json(
        { error: "employeeIds, from, to, shiftId required" },
        { status: 400 }
      );
    }
    const count = await bulkAssignRoster(employeeIds, body.from, body.to, body.shiftId);
    return NextResponse.json({ ok: true, count });
  }

  if (body.action === "upsert-entry") {
    const entry: RosterEntry = {
      id: body.id || `${body.employeeId}::${body.date}`,
      employeeId: body.employeeId,
      date: body.date,
      shiftId: body.shiftId,
      notes: body.notes || "",
    };
    await upsertRosterEntry(entry);
    return NextResponse.json({ entry });
  }

  if (body.action === "swap") {
    const id = body.id || slugId("swap", `${body.requesterId}-${body.date}`);
    const swap: ShiftSwap = {
      id,
      requesterId: body.requesterId,
      targetId: body.targetId,
      date: body.date,
      requesterShiftId: body.requesterShiftId,
      targetShiftId: body.targetShiftId,
      status: body.status || "pending",
      reason: body.reason || "",
      createdAt: body.createdAt || new Date().toISOString(),
    };
    await upsertShiftSwap(swap);
    return NextResponse.json({ swap });
  }

  if (body.action === "seed-demo") {
    const count = await seedRosterDemoWeek();
    return NextResponse.json({ ok: true, count });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
