"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Upload,
  FileSpreadsheet,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  History,
  CalendarRange,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import type { AttendanceImportBatch, PayrollPeriod } from "@/lib/types";
import { formatDate } from "@/lib/format";

type Preview = {
  rowCount: number;
  months: Array<{ year: number; month: number; count: number }>;
  matchedRows: number;
  unmatchedRows: number;
  matchedEmployees: number;
  unmatchedSamples: string[];
  sample: Array<{
    empNo: string;
    acNo: string;
    name: string;
    date: string;
    clockIn: string;
    clockOut: string;
    nDays: number;
    otHours: number;
    matched: boolean;
  }>;
};

function monthName(year: number, month: number) {
  return new Date(year, month - 1, 1).toLocaleString("en", {
    month: "long",
    year: "numeric",
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const b64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(b64);
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export default function AttendanceImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [imports, setImports] = useState<AttendanceImportBatch[]>([]);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [historyPeriod, setHistoryPeriod] = useState("");

  const loadHistory = useCallback(async () => {
    const q = historyPeriod ? `?periodId=${historyPeriod}` : "";
    const res = await fetch(`/api/attendance/import${q}`);
    const data = await res.json();
    setImports(data.imports || []);
    setPeriods(data.periods || []);
  }, [historyPeriod]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function runPreview(f: File) {
    setBusy(true);
    setError("");
    setMessage("");
    setPreview(null);
    try {
      const fileBase64 = await fileToBase64(f);
      const res = await fetch("/api/attendance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", filename: f.name, fileBase64 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Preview failed");
        return;
      }
      setPreview(data.preview);
      if (data.preview.months?.length) {
        const last = data.preview.months[data.preview.months.length - 1];
        setYear(last.year);
        setMonth(last.month);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  }

  function onPick(f: File | null) {
    if (!f) return;
    const ok =
      /\.(xlsx|xls|csv)$/i.test(f.name) ||
      f.type.includes("sheet") ||
      f.type.includes("excel") ||
      f.type.includes("csv");
    if (!ok) {
      setError("Please upload .xls, .xlsx or .csv (ZKTeco / BioTime attendance export).");
      return;
    }
    setFile(f);
    runPreview(f);
  }

  async function doImport() {
    if (!file || !year || !month) {
      setError("Select a file and target month first.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const fileBase64 = await fileToBase64(file);
      const res = await fetch("/api/attendance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import",
          filename: file.name,
          fileBase64,
          year,
          month,
          syncMonthly: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed");
        return;
      }
      setMessage(data.message || "Import complete");
      await loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  async function removeBatch(id: string, label: string) {
    if (!confirm(`Delete import “${label}” and rebuild that month from remaining history?`)) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/attendance/import?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Delete failed");
        return;
      }
      setMessage(data.message || "Deleted");
      await loadHistory();
    } finally {
      setBusy(false);
    }
  }

  const matchRate = useMemo(() => {
    if (!preview?.rowCount) return 0;
    return Math.round((preview.matchedRows / preview.rowCount) * 100);
  }, [preview]);

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Device Excel / CSV</p>
          <h1>Attendance import</h1>
          <p>
            Upload ZKTeco / BioTime attendance sheets month by month. Punches sync to daily
            attendance and the payroll monthly sheet — history can be deleted any time.
          </p>
        </div>
        <Link href="/attendance" className="btn btn-secondary">
          Monthly sheet <ArrowRight size={16} />
        </Link>
      </div>

      {message && (
        <div className="alert" style={{ borderColor: "rgba(34,197,94,0.35)" }}>
          {message}{" "}
          {year && month ? (
            <Link href={`/attendance`} style={{ fontWeight: 700 }}>
              Open attendance
            </Link>
          ) : null}
        </div>
      )}
      {error && (
        <div className="alert" style={{ background: "rgba(239,68,68,0.08)", color: "#b91c1c" }}>
          {error}
        </div>
      )}

      <div className="att-import-grid">
        <section className="panel att-upload-panel">
          <div className="panel-head">
            <h2>
              <Upload size={18} style={{ display: "inline", marginRight: 8, verticalAlign: -3 }} />
              Upload sheet
            </h2>
          </div>
          <div className="panel-body">
            <div
              className={`att-dropzone ${dragging ? "dragging" : ""} ${file ? "has-file" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                onPick(e.dataTransfer.files?.[0] || null);
              }}
            >
              <div className="att-drop-icon">
                <FileSpreadsheet size={32} />
              </div>
              <strong>Drop attendance Excel / CSV here</strong>
              <p>ZKTeco format: Emp No, Name, Date, Clock In/Out, NDays, OT…</p>
              <label className="btn btn-primary" style={{ marginTop: "0.75rem", cursor: "pointer" }}>
                Choose file
                <input
                  type="file"
                  accept=".xls,.xlsx,.csv,application/vnd.ms-excel,text/csv"
                  hidden
                  onChange={(e) => onPick(e.target.files?.[0] || null)}
                />
              </label>
              {file && (
                <p className="att-file-name">
                  {file.name} · {(file.size / 1024).toFixed(1)} KB
                </p>
              )}
            </div>

            {preview && (
              <>
                <div className="att-preview-stats">
                  <div>
                    <span>Rows</span>
                    <strong>{preview.rowCount}</strong>
                  </div>
                  <div>
                    <span>Matched</span>
                    <strong style={{ color: "#1a7f37" }}>{preview.matchedRows}</strong>
                  </div>
                  <div>
                    <span>Unmatched</span>
                    <strong style={{ color: preview.unmatchedRows ? "#b45309" : undefined }}>
                      {preview.unmatchedRows}
                    </strong>
                  </div>
                  <div>
                    <span>Match rate</span>
                    <strong>{matchRate}%</strong>
                  </div>
                </div>

                <div className="field" style={{ marginTop: "1rem" }}>
                  <label>
                    <CalendarRange size={14} style={{ display: "inline", marginRight: 6 }} />
                    Target month (next month = new period auto-created)
                  </label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                    {preview.months.map((m) => (
                      <button
                        key={`${m.year}-${m.month}`}
                        type="button"
                        className={`att-month-chip ${
                          year === m.year && month === m.month ? "active" : ""
                        }`}
                        onClick={() => {
                          setYear(m.year);
                          setMonth(m.month);
                        }}
                      >
                        {monthName(m.year, m.month)}
                        <span>{m.count} rows</span>
                      </button>
                    ))}
                  </div>
                </div>

                {preview.unmatchedSamples.length > 0 && (
                  <div className="att-unmatched">
                    <AlertTriangle size={16} />
                    <div>
                      <strong>Unmatched samples</strong>
                      <p>{preview.unmatchedSamples.join(" · ")}</p>
                      <small>Match uses Emp No / AC-No → Card No, then employee name.</small>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: "1.1rem", width: "100%" }}
                  disabled={busy || !year || !month}
                  onClick={doImport}
                >
                  {busy ? (
                    <>
                      <RefreshCw size={16} className="spin" /> Syncing…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} /> Import &amp; sync {monthName(year, month)}
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>
              <History size={18} style={{ display: "inline", marginRight: 8, verticalAlign: -3 }} />
              Import history
            </h2>
            <select
              className="select-input"
              value={historyPeriod}
              onChange={(e) => setHistoryPeriod(e.target.value)}
              style={{ maxWidth: 180 }}
            >
              <option value="">All months</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="panel-body" style={{ padding: 0 }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>File</th>
                    <th>Month</th>
                    <th className="num">Punches</th>
                    <th className="num">Staff</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {imports.map((imp) => (
                    <tr key={imp.id}>
                      <td>{formatDate(imp.createdAt)}</td>
                      <td>
                        <strong style={{ fontSize: "0.88rem" }}>{imp.filename}</strong>
                        {imp.unmatchedRows > 0 && (
                          <div style={{ fontSize: "0.72rem", color: "#b45309" }}>
                            {imp.unmatchedRows} unmatched
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-teal">{monthName(imp.year, imp.month)}</span>
                      </td>
                      <td className="num">{imp.punchesCreated}</td>
                      <td className="num">{imp.matchedEmployees}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          title="Delete this history batch"
                          disabled={busy}
                          onClick={() => removeBatch(imp.id, imp.filename)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!imports.length && (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty-state">No imports yet — upload a month sheet.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {preview?.sample?.length ? (
        <section className="panel" style={{ marginTop: "1rem" }}>
          <div className="panel-head">
            <h2>Preview rows</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Emp</th>
                  <th>Name</th>
                  <th>Date</th>
                  <th>In</th>
                  <th>Out</th>
                  <th className="num">NDays</th>
                  <th className="num">OT</th>
                  <th>Match</th>
                </tr>
              </thead>
              <tbody>
                {preview.sample.map((r, i) => (
                  <tr key={i}>
                    <td>{r.empNo || r.acNo}</td>
                    <td>{r.name}</td>
                    <td>{r.date}</td>
                    <td>{r.clockIn || "—"}</td>
                    <td>{r.clockOut || "—"}</td>
                    <td className="num">{r.nDays}</td>
                    <td className="num">{r.otHours}</td>
                    <td>
                      <span className={`badge ${r.matched ? "badge-success" : "badge-gold"}`}>
                        {r.matched ? "OK" : "Missing"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
