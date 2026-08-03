"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Check, X } from "lucide-react";
import type { Employee, LeaveApplication, LeaveType } from "@/lib/types";
import { formatDate } from "@/lib/format";

export default function LeavePage() {
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employeeId: "",
    leaveTypeId: "",
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: "",
  });
  const [balancesEmp, setBalancesEmp] = useState("");
  const [balances, setBalances] = useState<
    Array<{ leaveTypeId: string; entitled: number; used: number; pending: number }>
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    const [leaveRes, empRes] = await Promise.all([
      fetch(`/api/leave?${params}`),
      fetch("/api/employees"),
    ]);
    const leaveData = await leaveRes.json();
    const empData = await empRes.json();
    setApplications(leaveData.applications || []);
    setLeaveTypes(leaveData.leaveTypes || []);
    setEmployees((empData.employees || []).filter((e: Employee) => e.status === "active"));
    setLoading(false);
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadBalances(employeeId: string) {
    setBalancesEmp(employeeId);
    if (!employeeId) {
      setBalances([]);
      return;
    }
    const res = await fetch(`/api/leave?view=balances&employeeId=${employeeId}`);
    const data = await res.json();
    setBalances(data.balances || []);
  }

  async function submitApp(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await fetch("/api/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    setModalOpen(false);
    load();
    if (form.employeeId === balancesEmp) loadBalances(form.employeeId);
  }

  async function review(id: string, next: "approved" | "rejected") {
    await fetch("/api/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review", id, status: next, reviewedBy: "admin" }),
    });
    load();
    if (balancesEmp) loadBalances(balancesEmp);
  }

  function empName(id: string) {
    return employees.find((e) => e.id === id)?.name || id;
  }
  function typeName(id: string) {
    return leaveTypes.find((t) => t.id === id)?.name || id;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Time off</p>
          <h1>Leave management</h1>
          <p>
            Leave types, applications, approval workflow, and balances. Paid-day payroll
            integration stays on the monthly attendance sheet for now.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setForm({
              employeeId: employees[0]?.id || "",
              leaveTypeId: leaveTypes[0]?.id || "",
              fromDate: new Date().toISOString().slice(0, 10),
              toDate: new Date().toISOString().slice(0, 10),
              reason: "",
            });
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> New application
        </button>
      </div>

      <div className="toolbar">
        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            className="select-input"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="field" style={{ minWidth: 220 }}>
          <label htmlFor="balEmp">Balance lookup</label>
          <select
            id="balEmp"
            className="select-input"
            value={balancesEmp}
            onChange={(e) => loadBalances(e.target.value)}
          >
            <option value="">Select employee…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {balancesEmp && (
        <section className="panel" style={{ marginBottom: "1rem" }}>
          <div className="panel-head">
            <h2>Balances — {empName(balancesEmp)}</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th className="num">Entitled</th>
                  <th className="num">Used</th>
                  <th className="num">Pending</th>
                  <th className="num">Remaining</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.leaveTypeId}>
                    <td>{typeName(b.leaveTypeId)}</td>
                    <td className="num">{b.entitled}</td>
                    <td className="num">{b.used}</td>
                    <td className="num">{b.pending}</td>
                    <td className="num">{Math.max(0, b.entitled - b.used - b.pending)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>{loading ? "Loading…" : `${applications.length} applications`}</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type</th>
                <th>From</th>
                <th>To</th>
                <th className="num">Days</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{empName(a.employeeId)}</strong>
                    <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>{a.reason || "—"}</div>
                  </td>
                  <td>{typeName(a.leaveTypeId)}</td>
                  <td>{formatDate(a.fromDate)}</td>
                  <td>{formatDate(a.toDate)}</td>
                  <td className="num">{a.days}</td>
                  <td>
                    <span
                      className={`badge ${
                        a.status === "approved"
                          ? "badge-success"
                          : a.status === "pending"
                            ? "badge-gold"
                            : "badge-muted"
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td>
                    {a.status === "pending" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ minHeight: 36, padding: "0.3rem 0.55rem", color: "#0a7a4a" }}
                          onClick={() => review(a.id, "approved")}
                          title="Approve"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ minHeight: 36, padding: "0.3rem 0.55rem", color: "#b42318" }}
                          onClick={() => review(a.id, "rejected")}
                          title="Reject"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && !applications.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">No leave applications yet.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Leave types</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Code</th>
                <th>Paid</th>
                <th className="num">Annual quota</th>
                <th>Carry forward</th>
              </tr>
            </thead>
            <tbody>
              {leaveTypes.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.name}</strong>
                  </td>
                  <td>{t.code}</td>
                  <td>{t.paid ? "Yes" : "No"}</td>
                  <td className="num">{t.annualQuota || "—"}</td>
                  <td>{t.carryForward ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>New leave application</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitApp}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="emp">Employee</label>
                    <select
                      id="emp"
                      required
                      value={form.employeeId}
                      onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    >
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="lt">Leave type</label>
                    <select
                      id="lt"
                      required
                      value={form.leaveTypeId}
                      onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}
                    >
                      {leaveTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="from">From</label>
                    <input
                      id="from"
                      type="date"
                      required
                      value={form.fromDate}
                      onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="to">To</label>
                    <input
                      id="to"
                      type="date"
                      required
                      value={form.toDate}
                      onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                    />
                  </div>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="reason">Reason</label>
                    <input
                      id="reason"
                      value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Submitting…" : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
