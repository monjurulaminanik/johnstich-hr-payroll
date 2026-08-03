import { NextResponse } from "next/server";
import { listAudit, listRoles } from "@/lib/hrm-store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const view = new URL(req.url).searchParams.get("view") || "audit";
  if (view === "roles") {
    return NextResponse.json({
      roles: listRoles(),
      note: "Demo login remains administrator (admin@gmail.com). RBAC scaffolding only — enforcement deferred.",
    });
  }
  const audit = await listAudit(150);
  return NextResponse.json({ audit });
}
