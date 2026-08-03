import { NextRequest, NextResponse } from "next/server";
import { deleteHoliday, listHolidays, upsertHoliday } from "@/lib/hrm-store";
import type { Holiday, HolidayType } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

const TYPES: HolidayType[] = ["government", "company", "festival", "special"];

export async function GET(req: NextRequest) {
  const yearParam = new URL(req.url).searchParams.get("year");
  const year = yearParam ? Number(yearParam) : undefined;
  const holidays = await listHolidays(year && !Number.isNaN(year) ? year : undefined);
  return NextResponse.json({ holidays });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  const date = String(body.date || "").trim();
  if (!name || !date) {
    return NextResponse.json({ error: "Name and date required" }, { status: 400 });
  }
  const type: HolidayType = TYPES.includes(body.type) ? body.type : "company";
  const id = body.id || slugId("hol", `${date}-${name}`);
  const holiday: Holiday = {
    id,
    name,
    date,
    endDate: body.endDate || undefined,
    type,
    paid: body.paid !== false,
    notes: body.notes || "",
    year: Number(date.slice(0, 4)),
  };
  await upsertHoliday(holiday);
  return NextResponse.json({ holiday });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const existing = (await listHolidays()).find((h) => h.id === body.id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const holiday: Holiday = {
    ...existing,
    ...body,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    date: body.date || existing.date,
    type: TYPES.includes(body.type) ? body.type : existing.type,
    paid: body.paid !== undefined ? Boolean(body.paid) : existing.paid,
    year: Number((body.date || existing.date).slice(0, 4)),
  };
  await upsertHoliday(holiday);
  return NextResponse.json({ holiday });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteHoliday(id);
  return NextResponse.json({ ok: true });
}
