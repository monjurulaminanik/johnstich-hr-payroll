"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import type { Employee, RosterEntry, Shift, ShiftSwap } from "@/lib/types";
import { formatDate } from "@/lib/format";

function monthRange(year: number, month: number) {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { from, to };
}

export default function RosterPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [assign, setAssign] = useState({
    employeeId: "",
    shiftId: "",
    from: "",
    to: "",
  });
  const [swapForm, setSwapForm] = useState({
    requesterId: "",
    targetId: "",
    date: new Date().toISOString().slice(0, 10),
    requesterShiftId: "",
    targetShiftId: "",
    reason: "",
  });
  const [message, setMessage] = useState("");

  const { from, to } = useMemo(() => monthRange(year, month), [year, month]);

  const load = useCallback(async () => {
    setLoading(true);
    const [rosterRes, swapRes, empRes] = await Promise.all([
      fetch(`/api/roster?from=${from}&to=${to}`),
      fetch("/api/roster?view=swaps"),
      fetch("/api/employees"),
    ]);
    const rosterData = await rosterRes.json();
    const swapData = await swapRes.json();
    const empData = await empRes.json();
    setRoster(rosterData.roster || []);
    setShifts(rosterData.shifts || []);
    setSwaps(swapData.swaps || []);
    const emps = (empData.employees || []).filter((e: Employee) => e.status === "active");
    setEmployees(emps);
    setAssign((a) => ({
      ...a,
      employeeId: a.employeeId || emps[0]?.id || "",
      shiftId: a.shiftId || (rosterData.shifts || [])[0]?.id || "",
      from: a.from || from,
      to: a.to || to,
    }));
    setLoading(false);
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  function shiftLabel(id: string) {
    const s = shifts.find((x) => x.id === id);
    return s ? `${s.code} ${s.startTime}–${s.endTime}` : id;
  }
  function empName(id: string) {
    return employees.find((e) => e.id === id)?.name || id;
  }

  async function runAssign(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "assign",
        employeeIds: [assign.employeeId],
        from: assign.from,
        to: assign.to,
        shiftId: assign.shiftId,
      }),
    });
    const data = await res.json();
    setMessage(`Assigned ${data.count || 0} roster days`);
    load();
  }

  async function seedDemo() {
    const res = await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seed-demo" }),
    });
    const data = await res.json();
    setMessage(`Seeded demo week: ${data.count || 0} entries (first 20 employees)`);
    load();
  }

  async function submitSwap(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "swap", ...swapForm, status: "pending" }),
    });
    setMessage("Shift swap requested");
    load();
  }

  async function approveSwap(swap: ShiftSwap) {
    await fetch("/api/roster", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "swap", ...swap, status: "approved" }),
    });
    setMessage("Swap approved — roster updated");
    load();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Shifts</p>
          <h1>Shift &amp; roster</h1>
          <p>
            Shift A 08:00–20:00, Shift B 20:00–08:00, weekly/monthly assignment, and swap
            requests.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={seedDemo}>
          <RefreshCw size={16} /> Seed demo week
        </button>
      </div>

      {message && <div className="alert">{message}</div>}

      <div className="toolbar">
        <div className="field">
          <label htmlFor="month">Month</label>
          <select
            id="month"
            className="select-input"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(2000, i, 1).toLocaleString("en", { month: "long" })}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="year">Year</label>
          <select
            id="year"
            className="select-input"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <span className="badge badge-muted">
          {loading ? "…" : `${roster.length} assignments`} · {from} → {to}
        </span>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Defined shifts</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Start</th>
                <th>End</th>
                <th>Cross midnight</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="badge badge-teal">{s.code}</span>
                  </td>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td>{s.startTime}</td>
                  <td>{s.endTime}</td>
                  <td>{s.crossMidnight ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Assign shift</h2>
        </div>
        <form onSubmit={runAssign} style={{ padding: "1rem" }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="aEmp">Employee</label>
              <select
                id="aEmp"
                value={assign.employeeId}
                onChange={(e) => setAssign({ ...assign, employeeId: e.target.value })}
              >
                {employees.slice(0, 80).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="aShift">Shift</label>
              <select
                id="aShift"
                value={assign.shiftId}
                onChange={(e) => setAssign({ ...assign, shiftId: e.target.value })}
              >
                {shifts
                  .filter((s) => s.code !== "OFF")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="aFrom">From</label>
              <input
                id="aFrom"
                type="date"
                value={assign.from}
                onChange={(e) => setAssign({ ...assign, from: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="aTo">To</label>
              <input
                id="aTo"
                type="date"
                value={assign.to}
                onChange={(e) => setAssign({ ...assign, to: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ marginTop: "0.75rem" }}>
            <Plus size={16} /> Assign range
          </button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Roster ({year}-{String(month).padStart(2, "0")})</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>Shift</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {roster.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{formatDate(r.date)}</td>
                  <td>
                    <strong>{empName(r.employeeId)}</strong>
                  </td>
                  <td>
                    <span className="badge badge-muted">{shiftLabel(r.shiftId)}</span>
                  </td>
                  <td>{r.notes || "—"}</td>
                </tr>
              ))}
              {!loading && !roster.length && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state">
                      No roster entries this month. Assign a shift or seed a demo week.
                    </div>
                  </td>
                </tr>
              )}
              {roster.length > 200 && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state">Showing first 200 of {roster.length}…</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Shift swap</h2>
        </div>
        <form onSubmit={submitSwap} style={{ padding: "1rem" }}>
          <div className="form-grid">
            <div className="field">
              <label>Requester</label>
              <select
                value={swapForm.requesterId}
                onChange={(e) => setSwapForm({ ...swapForm, requesterId: e.target.value })}
              >
                <option value="">Select…</option>
                {employees.slice(0, 80).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Target</label>
              <select
                value={swapForm.targetId}
                onChange={(e) => setSwapForm({ ...swapForm, targetId: e.target.value })}
              >
                <option value="">Select…</option>
                {employees.slice(0, 80).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                value={swapForm.date}
                onChange={(e) => setSwapForm({ ...swapForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Requester shift</label>
              <select
                value={swapForm.requesterShiftId}
                onChange={(e) =>
                  setSwapForm({ ...swapForm, requesterShiftId: e.target.value })
                }
              >
                <option value="">Select…</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Target shift</label>
              <select
                value={swapForm.targetShiftId}
                onChange={(e) => setSwapForm({ ...swapForm, targetShiftId: e.target.value })}
              >
                <option value="">Select…</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Reason</label>
              <input
                value={swapForm.reason}
                onChange={(e) => setSwapForm({ ...swapForm, reason: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ marginTop: "0.75rem" }}>
            Request swap
          </button>
        </form>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Requester</th>
                <th>Target</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {swaps.map((s) => (
                <tr key={s.id}>
                  <td>{formatDate(s.date)}</td>
                  <td>{empName(s.requesterId)}</td>
                  <td>{empName(s.targetId)}</td>
                  <td>
                    <span className="badge badge-muted">{s.status}</span>
                  </td>
                  <td>
                    {s.status === "pending" && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => approveSwap(s)}
                      >
                        Approve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!swaps.length && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">No swap requests.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
