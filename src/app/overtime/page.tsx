"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { Employee, OtDailyLog, OtPolicy } from "@/lib/types";
import { formatDate } from "@/lib/format";

export default function OvertimePage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [policies, setPolicies] = useState<OtPolicy[]>([]);
  const [daily, setDaily] = useState<OtDailyLog[]>([]);
  const [monthly, setMonthly] = useState<Array<{ employeeId: string; otHours: number }>>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [form, setForm] = useState({
    employeeId: "",
    date: now.toISOString().slice(0, 10),
    otHours: 2,
    notes: "",
  });

  const load = useCallback(async () => {
    const [dRes, mRes, eRes] = await Promise.all([
      fetch(`/api/overtime?year=${year}&month=${month}`),
      fetch(`/api/overtime?view=monthly&year=${year}&month=${month}`),
      fetch("/api/employees"),
    ]);
    const dData = await dRes.json();
    const mData = await mRes.json();
    const eData = await eRes.json();
    setDaily(dData.daily || []);
    setPolicies(dData.policies || []);
    setMonthly(mData.monthly || []);
    const emps = (eData.employees || []).filter((e: Employee) => e.status === "active");
    setEmployees(emps);
    setForm((f) => ({ ...f, employeeId: f.employeeId || emps[0]?.id || "" }));
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveLog(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/overtime", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    load();
  }

  function empName(id: string) {
    return employees.find((e) => e.id === id)?.name || id;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Extra hours</p>
          <h1>Overtime</h1>
          <p>
            OT policy and daily/monthly reports. Payroll still uses OT hours from the monthly
            attendance sheet (Excel formula path unchanged).
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="field">
          <label>Month</label>
          <select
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
          <label>Year</label>
          <select
            className="select-input"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>OT policy</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th className="num">After hours</th>
                <th className="num">Multiplier</th>
                <th>Labour only</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td className="num">{p.afterHours}</td>
                  <td className="num">{p.rateMultiplier}</td>
                  <td>{p.labourOnly ? "Yes" : "No"}</td>
                  <td>
                    <span className={`badge ${p.active ? "badge-success" : "badge-muted"}`}>
                      {p.active ? "Active" : "Off"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Log daily OT</h2>
        </div>
        <form onSubmit={saveLog} style={{ padding: "1rem" }}>
          <div className="form-grid">
            <div className="field">
              <label>Employee</label>
              <select
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              >
                {employees.slice(0, 100).map((e) => (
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
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>OT hours</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={form.otHours}
                onChange={(e) => setForm({ ...form, otHours: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Notes</label>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ marginTop: "0.75rem" }}>
            <Plus size={16} /> Save OT log
          </button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Daily OT report</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th className="num">Hours</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.id}>
                  <td>{formatDate(d.date)}</td>
                  <td>{empName(d.employeeId)}</td>
                  <td className="num">{d.otHours}</td>
                  <td>{d.notes || "—"}</td>
                </tr>
              ))}
              {!daily.length && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state">No daily OT logs this month.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Monthly OT totals</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th className="num">Total OT hours</th>
              </tr>
            </thead>
            <tbody>
              {monthly
                .sort((a, b) => b.otHours - a.otHours)
                .map((m) => (
                  <tr key={m.employeeId}>
                    <td>{empName(m.employeeId)}</td>
                    <td className="num">{m.otHours}</td>
                  </tr>
                ))}
              {!monthly.length && (
                <tr>
                  <td colSpan={2}>
                    <div className="empty-state">No monthly totals yet.</div>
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
