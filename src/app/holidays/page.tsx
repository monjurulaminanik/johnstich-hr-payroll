"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Holiday, HolidayType } from "@/lib/types";
import { formatDate } from "@/lib/format";

const TYPE_LABEL: Record<HolidayType, string> = {
  government: "Government",
  company: "Company",
  festival: "Festival",
  special: "Special",
};

export default function HolidaysPage() {
  const yearNow = new Date().getFullYear();
  const [year, setYear] = useState(yearNow);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Partial<Holiday>>({
    name: "",
    date: `${yearNow}-01-01`,
    type: "company",
    paid: true,
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/holidays?year=${year}`);
    const data = await res.json();
    setHolidays(data.holidays || []);
    setLoading(false);
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  const byMonth = useMemo(() => {
    const map = new Map<number, Holiday[]>();
    for (const h of holidays) {
      const m = Number(h.date.slice(5, 7));
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(h);
    }
    return map;
  }, [holidays]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await fetch("/api/holidays", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    setModalOpen(false);
    load();
  }

  async function remove(id: string) {
    if (!confirm("Delete this holiday?")) return;
    await fetch(`/api/holidays?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Calendar</p>
          <h1>Holiday management</h1>
          <p>Government, company, festival, and special holidays for the mill calendar.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setForm({
              name: "",
              date: `${year}-01-01`,
              type: "company",
              paid: true,
            });
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> Add holiday
        </button>
      </div>

      <div className="toolbar">
        <div className="field">
          <label htmlFor="year">Year</label>
          <select
            id="year"
            className="select-input"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[yearNow - 1, yearNow, yearNow + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <span className="badge badge-muted">{holidays.length} holidays</span>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>{loading ? "Loading…" : `${year} holiday calendar`}</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Name</th>
                <th>Type</th>
                <th>Paid</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {holidays.map((h) => (
                <tr key={h.id}>
                  <td>{formatDate(h.date)}</td>
                  <td>
                    <strong>{h.name}</strong>
                    {h.notes ? (
                      <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>{h.notes}</div>
                    ) : null}
                  </td>
                  <td>
                    <span className="badge badge-muted">{TYPE_LABEL[h.type]}</span>
                  </td>
                  <td>
                    <span className={`badge ${h.paid ? "badge-success" : "badge-muted"}`}>
                      {h.paid ? "Paid" : "Unpaid"}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: 36, padding: "0.3rem 0.55rem" }}
                        onClick={() => {
                          setForm(h);
                          setModalOpen(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: 36, padding: "0.3rem 0.55rem", color: "#b42318" }}
                        onClick={() => remove(h.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && !holidays.length && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">No holidays for {year}.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <div className="panel-head">
          <h2>By month</h2>
        </div>
        <div className="form-grid" style={{ padding: "1rem" }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <div key={m} style={{ minHeight: 72 }}>
              <strong style={{ fontSize: "0.85rem" }}>
                {new Date(year, m - 1, 1).toLocaleString("en", { month: "long" })}
              </strong>
              <ul style={{ margin: "0.35rem 0 0", paddingLeft: "1.1rem", fontSize: "0.8rem" }}>
                {(byMonth.get(m) || []).map((h) => (
                  <li key={h.id}>
                    {h.date.slice(8)} · {h.name}
                  </li>
                ))}
                {!byMonth.get(m)?.length && (
                  <li style={{ color: "#6b828c", listStyle: "none", marginLeft: "-1.1rem" }}>—</li>
                )}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{form.id ? "Edit holiday" : "Add holiday"}</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={save}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="hName">Name</label>
                    <input
                      id="hName"
                      required
                      value={form.name || ""}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="hDate">Date</label>
                    <input
                      id="hDate"
                      type="date"
                      required
                      value={form.date || ""}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="hType">Type</label>
                    <select
                      id="hType"
                      value={form.type || "company"}
                      onChange={(e) =>
                        setForm({ ...form, type: e.target.value as HolidayType })
                      }
                    >
                      {(Object.keys(TYPE_LABEL) as HolidayType[]).map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="hPaid">Paid day</label>
                    <select
                      id="hPaid"
                      value={form.paid === false ? "0" : "1"}
                      onChange={(e) => setForm({ ...form, paid: e.target.value === "1" })}
                    >
                      <option value="1">Paid</option>
                      <option value="0">Unpaid</option>
                    </select>
                  </div>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="hNotes">Notes</label>
                    <input
                      id="hNotes"
                      value={form.notes || ""}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
