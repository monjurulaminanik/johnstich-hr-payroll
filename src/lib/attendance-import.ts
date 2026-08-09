import * as XLSX from "xlsx";
import type { Employee } from "./types";

export type ParsedAttRow = {
  empNo: string;
  acNo: string;
  name: string;
  department: string;
  date: string; // YYYY-MM-DD
  clockIn: string; // HH:mm
  clockOut: string;
  nDays: number;
  otHours: number;
  late: string;
  early: string;
  workTime: string;
  raw: Record<string, unknown>;
};

function cell(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    if (row[k] != null && String(row[k]).trim() !== "") return String(row[k]).trim();
    const found = Object.keys(row).find((x) => x.toLowerCase() === k.toLowerCase());
    if (found && row[found] != null && String(row[found]).trim() !== "") {
      return String(row[found]).trim();
    }
  }
  return "";
}

function parseDate(raw: string): string | null {
  if (!raw) return null;
  // DD/MM/YYYY or D/M/YYYY
  const m1 = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m1) {
    const d = Number(m1[1]);
    const mo = Number(m1[2]);
    const y = Number(m1[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
  // YYYY-MM-DD
  const m2 = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;
  // Excel serial
  const n = Number(raw);
  if (Number.isFinite(n) && n > 20000 && n < 80000) {
    const epoch = new Date(Date.UTC(1899, 11, 30));
    epoch.setUTCDate(epoch.getUTCDate() + Math.floor(n));
    return epoch.toISOString().slice(0, 10);
  }
  return null;
}

function parseTime(raw: string): string {
  if (!raw) return "";
  const m = String(raw).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function num(raw: string): number {
  if (!raw || raw === "") return 0;
  const n = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Parse ZKTeco / BioTime attendance export (.xls/.xlsx/.csv) */
export function parseAttendanceWorkbook(buffer: ArrayBuffer | Buffer): ParsedAttRow[] {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const out: ParsedAttRow[] = [];

  for (const row of rows) {
    const empNo = cell(row, "Emp No.", "Emp No", "EmpNo", "Employee No", "Card No", "cardNo");
    const acNo = cell(row, "AC-No.", "AC-No", "AC No", "User ID", "Device ID");
    const name = cell(row, "Name", "Employee", "Employee Name");
    const dateRaw = cell(row, "Date", "Att Date", "Attendance Date");
    const date = parseDate(dateRaw);
    if (!date) continue;
    if (!empNo && !acNo && !name) continue;

    const otHours =
      num(cell(row, "NDays_OT", "NDays OT", "OT Hours", "OT")) +
      num(cell(row, "WeekEnd_OT", "Weekend OT")) +
      num(cell(row, "Holiday_OT", "Holiday OT"));

    // OT Time as HH:mm → hours
    const otTime = cell(row, "OT Time", "OTTime");
    let otFromTime = 0;
    const otm = otTime.match(/^(\d{1,2}):(\d{2})$/);
    if (otm) otFromTime = Number(otm[1]) + Number(otm[2]) / 60;

    let nDays = num(cell(row, "NDays", "N Days", "Real time", "Real Time"));
    if (!nDays) {
      const clockIn = cell(row, "Clock In", "Check In", "In");
      if (clockIn) nDays = 1;
    }

    out.push({
      empNo,
      acNo,
      name,
      department: cell(row, "Department", "Section", "Dept"),
      date,
      clockIn: parseTime(cell(row, "Clock In", "Check In", "In")),
      clockOut: parseTime(cell(row, "Clock Out", "Check Out", "Out")),
      nDays,
      otHours: otHours || otFromTime,
      late: cell(row, "Late"),
      early: cell(row, "Early"),
      workTime: cell(row, "Work Time", "ATT_Time", "ATT Time"),
      raw: row,
    });
  }
  return out;
}

export function detectMonths(rows: ParsedAttRow[]): Array<{ year: number; month: number; count: number }> {
  const map = new Map<string, number>();
  for (const r of rows) {
    const [y, m] = r.date.split("-").map(Number);
    const key = `${y}-${m}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .map(([k, count]) => {
      const [y, m] = k.split("-").map(Number);
      return { year: y, month: m, count };
    })
    .sort((a, b) => (a.year === b.year ? a.month - b.month : a.year - b.year));
}

function normName(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Match device Emp No / AC-No / Name → employee id */
export function matchEmployee(
  row: ParsedAttRow,
  employees: Employee[]
): Employee | undefined {
  const byCard = (code: string) =>
    code
      ? employees.find((e) => e.cardNo && e.cardNo.replace(/^0+/, "") === code.replace(/^0+/, ""))
      : undefined;

  const hit = byCard(row.empNo) || byCard(row.acNo);
  if (hit) return hit;

  if (row.name) {
    const n = normName(row.name);
    const exact = employees.find((e) => normName(e.name) === n);
    if (exact) return exact;
    const partial = employees.find(
      (e) => normName(e.name).includes(n) || n.includes(normName(e.name))
    );
    if (partial) return partial;
  }
  return undefined;
}

export type MonthlyAgg = {
  employeeId: string;
  present8: number;
  present12: number;
  leave: number;
  absent: number;
  otHours: number;
  days: number;
};

/** Aggregate daily ZKTeco rows into payroll monthly sheet fields */
export function aggregateMonthly(
  rows: ParsedAttRow[],
  employeeIdByKey: Map<string, string>,
  monthDays: number
): MonthlyAgg[] {
  const byEmp = new Map<
    string,
    { present8: number; present12: number; otHours: number; daySet: Set<string> }
  >();

  for (const r of rows) {
    const key = r.empNo || r.acNo || r.name;
    const employeeId = employeeIdByKey.get(key);
    if (!employeeId) continue;

    let bucket = byEmp.get(employeeId);
    if (!bucket) {
      bucket = { present8: 0, present12: 0, otHours: 0, daySet: new Set() };
      byEmp.set(employeeId, bucket);
    }
    if (bucket.daySet.has(r.date)) {
      // same day duplicate — take max nDays / add OT only once carefully
      bucket.otHours += r.otHours;
      continue;
    }
    bucket.daySet.add(r.date);
    bucket.otHours += r.otHours;

    const nd = r.nDays > 0 ? r.nDays : r.clockIn ? 1 : 0;
    // Long ATT_Time / OT → treat as 12H day when work roughly >= 10h
    const workH = (() => {
      const m = r.workTime.match(/^(\d{1,2}):(\d{2})$/);
      return m ? Number(m[1]) + Number(m[2]) / 60 : 0;
    })();
    if (workH >= 10 || nd >= 1.2) {
      bucket.present12 += Math.min(1, Math.round(nd) || 1);
    } else {
      bucket.present8 += nd;
    }
  }

  const result: MonthlyAgg[] = [];
  for (const [employeeId, b] of byEmp) {
    const present8 = Math.round(b.present8 * 100) / 100;
    const present12 = Math.round(b.present12 * 100) / 100;
    const paid = present8 + present12;
    result.push({
      employeeId,
      present8,
      present12,
      leave: 0,
      absent: Math.max(0, Math.round((monthDays - paid) * 100) / 100),
      otHours: Math.round(b.otHours * 100) / 100,
      days: b.daySet.size,
    });
  }
  return result;
}

export function rowMatchKey(r: ParsedAttRow) {
  return r.empNo || r.acNo || r.name;
}
