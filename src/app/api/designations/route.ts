import { NextRequest, NextResponse } from "next/server";
import {
  listDesignations,
  upsertDesignation,
  deleteDesignation,
} from "@/lib/store";
import type { Designation } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const includeInactive = new URL(req.url).searchParams.get("all") === "1";
  const designations = await listDesignations(includeInactive);
  return NextResponse.json({ designations });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ error: "Name required" }, { status: 400 });
  }
  const id = body.id || slugId("desig", name);
  const designation: Designation = {
    id,
    name,
    departmentId: body.departmentId || undefined,
    status: body.status === "inactive" ? "inactive" : "active",
  };
  await upsertDesignation(designation);
  return NextResponse.json({ designation });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  if (!body.id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  const existing = (await listDesignations(true)).find((d) => d.id === body.id);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const designation: Designation = {
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    departmentId:
      body.departmentId !== undefined ? body.departmentId || undefined : existing.departmentId,
    status: body.status === "inactive" ? "inactive" : "active",
  };
  await upsertDesignation(designation);
  return NextResponse.json({ designation });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteDesignation(id);
  return NextResponse.json({ ok: true });
}
