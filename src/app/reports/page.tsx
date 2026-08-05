"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Printer, Filter } from "lucide-react";
import { formatBDTCurrency } from "@/lib/format";
import { downloadExcel, round2 } from "@/lib/excel";
import { ExcelDownloadButton } from "@/components/ExcelDownloadButton";
import type { PayrollLine } from "@/lib/types";

type ReportTab = "payroll" | "bank";

export default function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>("payroll");
  const [periodId, setPeriodId] = useState("");
  const [periodLabel, setPeriodLabel] = useState("");
  const [periods, setPeriods] = useState<Array<{ id: string; label: string }>>([]);
  const [lines, setLines] = useState<PayrollLine[]>([]);
  const [company, setCompany] = useState({ name: "", address: "" });
  const [section, setSection] = useState("");
  const [payType, setPayType] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch("/api/payroll").then((r) => r.json()), fetch("/api/settings").then((r) => r.json())]).then(
      ([payroll, settings]) => {
        setPeriods(payroll.periods || []);
        if (payroll.periods?.[0]) {
          setPeriodId(payroll.periods[0].id);
          setPeriodLabel(payroll.periods[0].label);
        }
        setCompany(settings.company || { name: "", address: "" });
      }
    );
  }, []);

  useEffect(() => {
    if (!periodId) return;
    setLoading(true);
    fetch(`/api/payroll?periodId=${periodId}`)
      .then((r) => r.json())
      .then((d) => {
        setLines(d.run?.lines || []);
        setPeriodLabel(d.period?.label || periodId);
        setLoading(false);
      });
  }, [periodId]);

  const sections = useMemo(
    () => [...new Set(lines.map((l) => l.section).filter(Boolean))].sort(),
    [lines]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return lines.filter((l) => {
      if (section && l.section !== section) return false;
      if (payType === "wages" || payType === "salary") {
        if ((l.payType || "wages") !== payType) return false;
      }
      if (!s) return true;
      return (
        l.name.toLowerCase().includes(s) ||
        l.cardNo.includes(s) ||
        (l.bankAccount || "").includes(s) ||
        l.designation.toLowerCase().includes(s)
      );
    });
  }, [lines, section, payType, q]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (a, l) => ({
        gross: a.gross + l.totalSalary + l.otAmount,
        deductions: a.deductions + l.advance + l.canteen,
        net: a.net + l.netPayable,
        otHours: a.otHours + l.otHours,
      }),
      { gross: 0, deductions: 0, net: 0, otHours: 0 }
    );
  }, [filtered]);

  function exportPayrollExcel() {
    const rows = filtered.map((l, i) => ({
      SL: i + 1,
      "Employee Name": l.name,
      "Employee ID": l.cardNo,
      Department: l.section,
      Designation: l.designation,
      "Pay Period": periodLabel,
      "Gross Pay": round2(l.totalSalary + l.otAmount),
      Deductions: round2(l.advance + l.canteen),
      "Net Pay": round2(l.netPayable),
      "OT Hours": l.otHours,
      "OT Amount": round2(l.otAmount),
      "Bank Account": l.bankAccount || "",
    }));
    downloadExcel(`Jhonstitch-Payroll-Summary-${periodId}`, [{ name: "Payroll Summary", rows }]);
  }

  function exportBankExcel() {
    const rows = filtered.map((l, i) => ({
      Serial: i + 1,
      "Employee Name": l.name,
      "Bank Account Number": l.bankAccount || "",
      Amount: round2(l.netPayable),
    }));
    rows.push({
      Serial: "" as unknown as number,
      "Employee Name": "TOTAL",
      "Bank Account Number": "",
      Amount: round2(totals.net),
    });
    downloadExcel(`Jhonstitch-Bank-Payroll-${periodId}`, [{ name: "Bank Payroll", rows }]);
  }

  function printReport() {
    window.print();
  }

  return (
    <div>
      <div className="page-head no-print">
        <div>
          <p>Payroll reports</p>
          <h1>Reports</h1>
          <p>
            Tabular payroll summary and bank transfer list — filter, then export Excel or print PDF.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
          {tab === "payroll" ? (
            <ExcelDownloadButton
              onClick={exportPayrollExcel}
              label="Excel"
              disabled={!filtered.length}
            />
          ) : (
            <ExcelDownloadButton
              onClick={exportBankExcel}
              label="Excel"
              disabled={!filtered.length}
            />
          )}
          <button type="button" className="btn btn-primary" onClick={printReport} disabled={!filtered.length}>
            <Printer size={16} /> Print / PDF
          </button>
        </div>
      </div>

      <div className="report-tabs no-print">
        <button
          type="button"
          className={`report-tab ${tab === "payroll" ? "active" : ""}`}
          onClick={() => setTab("payroll")}
        >
          <FileSpreadsheet size={16} /> Payroll summary
        </button>
        <button
          type="button"
          className={`report-tab ${tab === "bank" ? "active" : ""}`}
          onClick={() => setTab("bank")}
        >
          <Download size={16} /> Bank payroll
        </button>
      </div>

      <div className="toolbar no-print" style={{ alignItems: "end" }}>
        <div className="field">
          <label htmlFor="period">Period</label>
          <select
            id="period"
            className="select-input"
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sectionFilter">
            <Filter size={12} style={{ display: "inline", marginRight: 4 }} />
            Department
          </label>
          <select
            id="sectionFilter"
            className="select-input"
            value={section}
            onChange={(e) => setSection(e.target.value)}
          >
            <option value="">All departments</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="payTypeFilter">Pay type</label>
          <select
            id="payTypeFilter"
            className="select-input"
            value={payType}
            onChange={(e) => setPayType(e.target.value)}
          >
            <option value="">All</option>
            <option value="wages">Wages</option>
            <option value="salary">Salary</option>
          </select>
        </div>
        <div className="field" style={{ flex: 1, minWidth: 160 }}>
          <label htmlFor="q">Search</label>
          <input
            id="q"
            className="select-input"
            placeholder="Name, card, bank…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <div className="report-print-header print-only">
        <h1>{company.name || "JHONSTITCH KNITTING & DYEING"}</h1>
        <p>{company.address}</p>
        <h2>{tab === "bank" ? "Bank Payroll" : "Payroll Summary Report"} — {periodLabel}</h2>
        <p>
          Prepared {new Date().toLocaleDateString("en-GB")} · Showing {filtered.length} of {lines.length}{" "}
          employees
        </p>
      </div>

      {loading ? (
        <div className="loading">Loading payroll report…</div>
      ) : tab === "payroll" ? (
        <section className="panel report-sheet">
          <div className="panel-head no-print">
            <h2>Payroll summary</h2>
            <span className="badge badge-muted">{filtered.length} rows</span>
          </div>
          <div className="table-wrap">
            <table className="data-table report-table">
              <thead>
                <tr>
                  <th>SL</th>
                  <th>Employee Name</th>
                  <th>Employee ID</th>
                  <th>Department</th>
                  <th>Pay Period</th>
                  <th className="num">Gross Pay</th>
                  <th className="num">Deductions</th>
                  <th className="num">Net Pay</th>
                  <th className="num">OT Hours</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l, i) => (
                  <tr key={l.employeeId}>
                    <td>{i + 1}</td>
                    <td>
                      <strong>{l.name}</strong>
                    </td>
                    <td>{l.cardNo}</td>
                    <td>{l.section}</td>
                    <td>{periodLabel}</td>
                    <td className="num">{formatBDTCurrency(l.totalSalary + l.otAmount)}</td>
                    <td className="num">{formatBDTCurrency(l.advance + l.canteen)}</td>
                    <td className="num">
                      <strong>{formatBDTCurrency(l.netPayable)}</strong>
                    </td>
                    <td className="num">{l.otHours}</td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-state">No rows match filters.</div>
                    </td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={5}>
                      <strong>Total</strong>
                    </td>
                    <td className="num">
                      <strong>{formatBDTCurrency(totals.gross)}</strong>
                    </td>
                    <td className="num">
                      <strong>{formatBDTCurrency(totals.deductions)}</strong>
                    </td>
                    <td className="num">
                      <strong>{formatBDTCurrency(totals.net)}</strong>
                    </td>
                    <td className="num">
                      <strong>{totals.otHours}</strong>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : (
        <section className="panel report-sheet">
          <div className="panel-head no-print">
            <h2>Bank payroll</h2>
            <span className="badge badge-muted">
              Serial · Name · Account · Amount · Excel &amp; PDF
            </span>
          </div>
          <div className="table-wrap">
            <table className="data-table report-table bank-table">
              <thead>
                <tr>
                  <th>Serial</th>
                  <th>Employee Name</th>
                  <th>Bank Account Number</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l, i) => (
                  <tr key={l.employeeId}>
                    <td>{i + 1}</td>
                    <td>
                      <strong>{l.name}</strong>
                    </td>
                    <td>{l.bankAccount || "—"}</td>
                    <td className="num">
                      <strong>{formatBDTCurrency(l.netPayable)}</strong>
                    </td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-state">No rows match filters.</div>
                    </td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={3}>
                      <strong>Total transfer</strong>
                    </td>
                    <td className="num">
                      <strong>{formatBDTCurrency(totals.net)}</strong>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
