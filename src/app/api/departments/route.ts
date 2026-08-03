import { NextRequest, NextResponse } from "next/server";
import {
  listDepartments,
  upsertDepartment,
  deleteDepartment,
} from "@/lib/store";
import type { Department } from "@/lib/types";
import { slugId } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const includeInactive = new URL(req.url).searchParams.get("all") === "1";
  const departments = await listDepartments(includeInactive);
  return NextResponse.json({ departments });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ error: "Name required" }, { status: 400 });
  }
  const id = body.id || slugId("dept", name);
  const department: Department = {
    id,
    name,
    code: String(body.code || name.slice(0, 4).toUpperCase()).trim(),
    status: body.status === "inactive" ? "inactive" : "active",
  };
  await upsertDepartment(department);
  return NextResponse.json({ department });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  if (!body.id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  const existing = (await listDepartments(true)).find((d) => d.id === body.id);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const department: Department = {
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    code: body.code !== undefined ? String(body.code).trim() : existing.code,
    status: body.status === "inactive" ? "inactive" : "active",
  };
  await upsertDepartment(department);
  return NextResponse.json({ department });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await deleteDepartment(id);
  return NextResponse.json({ ok: true });
}
