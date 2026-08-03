"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Employee, LeaveApplication, LeaveBalance, LeaveType, PayrollLine, PerformanceReview, RosterEntry, Shift } from "@/lib/types";
import { formatBDTCurrency, formatDate } from "@/lib/format";

export default function EssPage() {
  const [employeeId, setEmployeeId] = useState("");
  const [directory, setDirectory] = useState<
    Array<{ id: string; name: string; cardNo: string; designation: string }>
  >([]);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [payslip, setPayslip] = useState<PayrollLine | null>(null);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [performance, setPerformance] = useState<PerformanceReview[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (id?: string) => {
    setLoading(true);
    const params = id ? `?employeeId=${id}` : "";
    const res = await fetch(`/api/ess${params}`);
    const data = await res.json();
    if (!res.ok) {
      setLoading(false);
      return;
    }
    setDirectory(data.directory || []);
    setEmployee(data.employee);
    setEmployeeId(data.employee?.id || "");
    setBalances(data.balances || []);
    setLeaveTypes(data.leaveTypes || []);
    setApplications(data.applications || []);
    setRoster(data.roster || []);
    setShifts(data.shifts || []);
    setPayslip(data.payslip || null);
    setPeriodId(data.periodId || null);
    setPerformance(data.performance || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function typeName(id: string) {
    return leaveTypes.find((t) => t.id === id)?.name || id;
  }
  function shiftLabel(id: string) {
    const s = shifts.find((x) => x.id === id);
    return s ? `${s.code} ${s.startTime}–${s.endTime}` : id;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Self service</p>
          <h1>My workspace (ESS)</h1>
          <p>
            Profile, leave balance, roster, and latest payslip. Demo admin can switch employee
            view; APIs are scoped by employeeId.
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="field" style={{ minWidth: 260 }}>
          <label>View as employee</label>
          <select
            className="select-input"
            value={employeeId}
            onChange={(e) => load(e.target.value)}
          >
            {directory.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.cardNo})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <div className="alert">Loading ESS…</div>}

      {employee && !loading && (
        <>
          <section className="panel">
            <div className="panel-head">
              <h2>My profile</h2>
              <Link href={`/id-cards`} className="btn btn-secondary">
                ID card
              </Link>
            </div>
            <div className="form-grid" style={{ padding: "1rem" }}>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Name</div>
                <strong>{employee.name}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Card</div>
                <strong>{employee.cardNo}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Designation</div>
                <strong>{employee.designation}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Department</div>
                <strong>{employee.departmentName || employee.section}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Category</div>
                <strong>{employee.category === "officer" ? "Officer" : "Labour"}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Joined</div>
                <strong>{formatDate(employee.joiningDate)}</strong>
              </div>
            </div>
          </section>

          <section className="panel" style={{ marginTop: "1rem" }}>
            <div className="panel-head">
              <h2>Leave balance</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th className="num">Entitled</th>
                    <th className="num">Used</th>
                    <th className="num">Pending</th>
                    <th className="num">Left</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.map((b) => (
                    <tr key={b.id}>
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
            {applications.length > 0 && (
              <div style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b828c" }}>
                Latest application: {typeName(applications[0].leaveTypeId)} ·{" "}
                {formatDate(applications[0].fromDate)} → {formatDate(applications[0].toDate)} ·{" "}
                {applications[0].status}
              </div>
            )}
          </section>

          <section className="panel" style={{ marginTop: "1rem" }}>
            <div className="panel-head">
              <h2>My roster (this month)</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Shift</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.slice(0, 31).map((r) => (
                    <tr key={r.id}>
                      <td>{formatDate(r.date)}</td>
                      <td>{shiftLabel(r.shiftId)}</td>
                    </tr>
                  ))}
                  {!roster.length && (
                    <tr>
                      <td colSpan={2}>
                        <div className="empty-state">No roster assigned this month.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" style={{ marginTop: "1rem" }}>
            <div className="panel-head">
              <h2>Latest payslip {periodId ? `(${periodId})` : ""}</h2>
              {periodId && payslip && (
                <Link
                  href={`/payslips/${periodId}/${employee.id}`}
                  className="btn btn-secondary"
                >
                  Full payslip
                </Link>
              )}
            </div>
            {payslip ? (
              <div className="form-grid" style={{ padding: "1rem" }}>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Paid days</div>
                  <strong>{payslip.paidDays}</strong>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Gross / total salary</div>
                  <strong>{formatBDTCurrency(payslip.totalSalary)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>OT amount</div>
                  <strong>{formatBDTCurrency(payslip.otAmount)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#6b828c" }}>Net payable</div>
                  <strong>{formatBDTCurrency(payslip.netPayable)}</strong>
                </div>
              </div>
            ) : (
              <div className="empty-state">No payslip for latest period.</div>
            )}
          </section>

          <section className="panel" style={{ marginTop: "1rem" }}>
            <div className="panel-head">
              <h2>My performance</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th className="num">Overall</th>
                    <th className="num">KPI</th>
                    <th className="num">Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {performance.map((p) => (
                    <tr key={p.id}>
                      <td>{p.periodLabel}</td>
                      <td className="num">
                        <strong>{p.overallScore}</strong>
                      </td>
                      <td className="num">{p.kpiScore}</td>
                      <td className="num">{p.attendanceScore}</td>
                    </tr>
                  ))}
                  {!performance.length && (
                    <tr>
                      <td colSpan={4}>
                        <div className="empty-state">No reviews yet.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
