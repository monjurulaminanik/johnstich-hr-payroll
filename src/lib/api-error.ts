import { NextResponse } from "next/server";

export function jsonError(err: unknown, status = 500) {
  const message = err instanceof Error ? err.message : "Server error";
  console.error("[api]", message);
  return NextResponse.json({ error: message }, { status });
}
