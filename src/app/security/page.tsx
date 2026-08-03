"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Shield } from "lucide-react";
import type { AppNotification, AuditEntry, RoleDef } from "@/lib/types";
import { formatDate } from "@/lib/format";

export default function SecurityPage() {
  const [tab, setTab] = useState<"notifications" | "audit" | "roles">("notifications");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const [nRes, sRes] = await Promise.all([
      fetch("/api/notifications"),
      fetch(`/api/security?view=${tab === "roles" ? "roles" : "audit"}`),
    ]);
    const nData = await nRes.json();
    const sData = await sRes.json();
    setNotifications(nData.notifications || []);
    if (tab === "roles") {
      setRoles(sData.roles || []);
      setNote(sData.note || "");
    } else {
      setAudit(sData.audit || []);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  async function markAll() {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read-all" }),
    });
    load();
  }

  async function markOne(id: string) {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", id }),
    });
    load();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>System</p>
          <h1>Notifications &amp; security</h1>
          <p>
            In-app alerts, CUD audit trail, and RBAC role scaffolding. Demo admin login is
            unchanged.
          </p>
        </div>
        {tab === "notifications" && (
          <button type="button" className="btn btn-secondary" onClick={markAll}>
            Mark all read
          </button>
        )}
      </div>

      <div className="toolbar" style={{ gap: "0.5rem" }}>
        <button
          type="button"
          className={`btn ${tab === "notifications" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("notifications")}
        >
          <Bell size={16} /> Notifications
        </button>
        <button
          type="button"
          className={`btn ${tab === "audit" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("audit")}
        >
          Audit trail
        </button>
        <button
          type="button"
          className={`btn ${tab === "roles" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("roles")}
        >
          <Shield size={16} /> Roles
        </button>
      </div>

      {tab === "notifications" && (
        <section className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Kind</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id} style={{ opacity: n.read ? 0.65 : 1 }}>
                    <td>{formatDate(n.createdAt.slice(0, 10))}</td>
                    <td>
                      <span className="badge badge-muted">{n.kind}</span>
                    </td>
                    <td>
                      <strong>{n.title}</strong>
                      <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>{n.body}</div>
                    </td>
                    <td>{n.read ? "Read" : "Unread"}</td>
                    <td>
                      {!n.read && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => markOne(n.id)}
                        >
                          Mark read
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!notifications.length && (
                  <tr>
                    <td colSpan={5}>
                      <div className="empty-state">
                        No notifications yet — late punches and leave events will appear here.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "audit" && (
        <section className="panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Actor</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id}>
                    <td>{a.createdAt.replace("T", " ").slice(0, 19)}</td>
                    <td>{a.action}</td>
                    <td>
                      {a.entity} · {a.entityId.slice(0, 24)}
                    </td>
                    <td>{a.actor}</td>
                    <td>{a.detail || "—"}</td>
                  </tr>
                ))}
                {!audit.length && (
                  <tr>
                    <td colSpan={5}>
                      <div className="empty-state">Audit log empty.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "roles" && (
        <section className="panel">
          {note && <div className="alert">{note}</div>}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>ID</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.label}</strong>
                    </td>
                    <td>
                      <code>{r.id}</code>
                    </td>
                    <td>{r.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
