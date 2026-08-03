"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import type { Department, Designation } from "@/lib/types";

export default function MastersPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [tab, setTab] = useState<"departments" | "designations">("departments");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Partial<Department> | null>(null);
  const [editingDesig, setEditingDesig] = useState<Partial<Designation> | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [dRes, gRes] = await Promise.all([
      fetch("/api/departments?all=1"),
      fetch("/api/designations?all=1"),
    ]);
    const dData = await dRes.json();
    const gData = await gRes.json();
    setDepartments(dData.departments || []);
    setDesignations(gData.designations || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveDept(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDept?.name) return;
    setSaving(true);
    await fetch("/api/departments", {
      method: editingDept.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingDept),
    });
    setSaving(false);
    setModalOpen(false);
    setEditingDept(null);
    setMessage("Department saved");
    load();
  }

  async function saveDesig(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDesig?.name) return;
    setSaving(true);
    await fetch("/api/designations", {
      method: editingDesig.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingDesig),
    });
    setSaving(false);
    setModalOpen(false);
    setEditingDesig(null);
    setMessage("Designation saved");
    load();
  }

  async function removeDept(id: string) {
    if (!confirm("Deactivate this department?")) return;
    await fetch(`/api/departments?id=${id}`, { method: "DELETE" });
    load();
  }

  async function removeDesig(id: string) {
    if (!confirm("Deactivate this designation?")) return;
    await fetch(`/api/designations?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Organization</p>
          <h1>Departments &amp; designations</h1>
          <p>
            Masters used by employee records. Existing Excel sections were migrated into
            departments automatically.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (tab === "departments") {
              setEditingDept({ name: "", code: "", status: "active" });
              setEditingDesig(null);
            } else {
              setEditingDesig({ name: "", status: "active" });
              setEditingDept(null);
            }
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> Add {tab === "departments" ? "department" : "designation"}
        </button>
      </div>

      {message && <div className="alert">{message}</div>}

      <div className="toolbar" style={{ gap: "0.5rem" }}>
        <button
          type="button"
          className={`btn ${tab === "departments" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("departments")}
        >
          Departments ({departments.filter((d) => d.status === "active").length})
        </button>
        <button
          type="button"
          className={`btn ${tab === "designations" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setTab("designations")}
        >
          Designations ({designations.filter((d) => d.status === "active").length})
        </button>
      </div>

      <section className="panel">
        <div className="table-wrap">
          {tab === "departments" ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {departments.map((d) => (
                  <tr key={d.id} style={{ opacity: d.status === "inactive" ? 0.55 : 1 }}>
                    <td>{d.code}</td>
                    <td>
                      <strong>{d.name}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          d.status === "active" ? "badge-success" : "badge-muted"
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ minHeight: 36, padding: "0.3rem 0.55rem" }}
                          onClick={() => {
                            setEditingDept(d);
                            setEditingDesig(null);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                        {d.status === "active" && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{
                              minHeight: 36,
                              padding: "0.3rem 0.55rem",
                              color: "#b42318",
                            }}
                            onClick={() => removeDept(d.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!departments.length && (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-state">
                        No departments yet — open Employees once to auto-migrate from sections.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {designations.map((d) => (
                  <tr key={d.id} style={{ opacity: d.status === "inactive" ? 0.55 : 1 }}>
                    <td>
                      <strong>{d.name}</strong>
                    </td>
                    <td>
                      {departments.find((x) => x.id === d.departmentId)?.name || "—"}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          d.status === "active" ? "badge-success" : "badge-muted"
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ minHeight: 36, padding: "0.3rem 0.55rem" }}
                          onClick={() => {
                            setEditingDesig(d);
                            setEditingDept(null);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                        {d.status === "active" && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{
                              minHeight: 36,
                              padding: "0.3rem 0.55rem",
                              color: "#b42318",
                            }}
                            onClick={() => removeDesig(d.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!designations.length && (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-state">
                        No designations yet — open Employees once to auto-migrate.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3>
                {editingDept
                  ? editingDept.id
                    ? "Edit department"
                    : "Add department"
                  : editingDesig?.id
                    ? "Edit designation"
                    : "Add designation"}
              </h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            {editingDept && (
              <form onSubmit={saveDept}>
                <div className="modal-body">
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="deptName">Name</label>
                      <input
                        id="deptName"
                        required
                        value={editingDept.name || ""}
                        onChange={(e) =>
                          setEditingDept({ ...editingDept, name: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="deptCode">Code</label>
                      <input
                        id="deptCode"
                        value={editingDept.code || ""}
                        onChange={(e) =>
                          setEditingDept({ ...editingDept, code: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="deptStatus">Status</label>
                      <select
                        id="deptStatus"
                        value={editingDept.status || "active"}
                        onChange={(e) =>
                          setEditingDept({
                            ...editingDept,
                            status: e.target.value === "inactive" ? "inactive" : "active",
                          })
                        }
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </form>
            )}
            {editingDesig && (
              <form onSubmit={saveDesig}>
                <div className="modal-body">
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="desigName">Name</label>
                      <input
                        id="desigName"
                        required
                        value={editingDesig.name || ""}
                        onChange={(e) =>
                          setEditingDesig({ ...editingDesig, name: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="desigDept">Department (optional)</label>
                      <select
                        id="desigDept"
                        value={editingDesig.departmentId || ""}
                        onChange={(e) =>
                          setEditingDesig({
                            ...editingDesig,
                            departmentId: e.target.value || undefined,
                          })
                        }
                      >
                        <option value="">Any</option>
                        {departments
                          .filter((d) => d.status === "active")
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="desigStatus">Status</label>
                      <select
                        id="desigStatus"
                        value={editingDesig.status || "active"}
                        onChange={(e) =>
                          setEditingDesig({
                            ...editingDesig,
                            status: e.target.value === "inactive" ? "inactive" : "active",
                          })
                        }
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
