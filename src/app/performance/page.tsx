"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { Employee, PerformanceReview } from "@/lib/types";

export default function PerformancePage() {
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [form, setForm] = useState({
    employeeId: "",
    periodLabel: "2026-Q2",
    kpiScore: 75,
    supervisorRating: 4,
    comments: "",
  });
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [rRes, eRes] = await Promise.all([
      fetch("/api/performance"),
      fetch("/api/employees"),
    ]);
    const rData = await rRes.json();
    const eData = await eRes.json();
    setReviews(rData.reviews || []);
    const emps = (eData.employees || []).filter((e: Employee) => e.status === "active");
    setEmployees(emps);
    setForm((f) => ({ ...f, employeeId: f.employeeId || emps[0]?.id || "" }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setMessage(
      `Saved · attendance score ${data.review?.attendanceScore} · overall ${data.review?.overallScore}`
    );
    load();
  }

  function empName(id: string) {
    return employees.find((e) => e.id === id)?.name || id;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Evaluation</p>
          <h1>Performance</h1>
          <p>
            KPI score, supervisor rating (1–5), and attendance score from the latest payroll
            period.
          </p>
        </div>
      </div>

      {message && <div className="alert">{message}</div>}

      <section className="panel">
        <div className="panel-head">
          <h2>New review</h2>
        </div>
        <form onSubmit={save} style={{ padding: "1rem" }}>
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
              <label>Period</label>
              <input
                value={form.periodLabel}
                onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
              />
            </div>
            <div className="field">
              <label>KPI score (0–100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.kpiScore}
                onChange={(e) => setForm({ ...form, kpiScore: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Supervisor rating (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                step={0.5}
                value={form.supervisorRating}
                onChange={(e) =>
                  setForm({ ...form, supervisorRating: Number(e.target.value) })
                }
              />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Comments</label>
              <input
                value={form.comments}
                onChange={(e) => setForm({ ...form, comments: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ marginTop: "0.75rem" }}>
            <Plus size={16} /> Save review
          </button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>Reviews</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Period</th>
                <th className="num">KPI</th>
                <th className="num">Supervisor</th>
                <th className="num">Attendance</th>
                <th className="num">Overall</th>
                <th>Comments</th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{empName(r.employeeId)}</strong>
                  </td>
                  <td>{r.periodLabel}</td>
                  <td className="num">{r.kpiScore}</td>
                  <td className="num">{r.supervisorRating}</td>
                  <td className="num">{r.attendanceScore}</td>
                  <td className="num">
                    <strong>{r.overallScore}</strong>
                  </td>
                  <td>{r.comments || "—"}</td>
                </tr>
              ))}
              {!reviews.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">No performance reviews yet.</div>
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
