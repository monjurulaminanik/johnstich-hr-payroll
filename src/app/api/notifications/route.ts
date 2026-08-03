import { NextRequest, NextResponse } from "next/server";
import {
  createNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/hrm-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const unreadOnly = new URL(req.url).searchParams.get("unread") === "1";
  const notifications = await listNotifications(80, unreadOnly);
  return NextResponse.json({
    notifications,
    unread: notifications.filter((n) => !n.read).length,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.action === "read") {
    await markNotificationRead(body.id, true);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "read-all") {
    await markAllNotificationsRead();
    return NextResponse.json({ ok: true });
  }

  if (!body.title || !body.kind) {
    return NextResponse.json({ error: "title and kind required" }, { status: 400 });
  }
  const notification = await createNotification({
    kind: body.kind,
    title: body.title,
    body: body.body || "",
    employeeId: body.employeeId,
    href: body.href,
  });
  return NextResponse.json({ notification });
}
