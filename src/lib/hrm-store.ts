/**
 * HRM extension store — holidays, leave, shifts/roster.
 * Uses same native Mongo driver + collections() pattern as store.ts.
 */
import type {
  Holiday,
  HolidayType,
  LeaveApplication,
  LeaveBalance,
  LeaveStatus,
  LeaveType,
  AttendancePunch,
  PunchStatus,
  OtPolicy,
  OtDailyLog,
  PerformanceReview,
  AppNotification,
  AuditEntry,
  RosterEntry,
  Shift,
  ShiftSwap,
  RoleDef,
} from "./types";
import { slugId } from "./format";
import {
  collections,
  toHoliday,
  toLeaveApplication,
  toLeaveBalance,
  toLeaveType,
  toRosterEntry,
  toShift,
  toShiftSwap,
  toPunch,
  toOtPolicy,
  toOtDaily,
  toPerformance,
  toNotification,
  toAudit,
  type HolidayDoc,
  type LeaveApplicationDoc,
  type LeaveBalanceDoc,
  type LeaveTypeDoc,
  type RosterEntryDoc,
  type ShiftDoc,
  type ShiftSwapDoc,
  type AttendancePunchDoc,
  type OtPolicyDoc,
  type OtDailyLogDoc,
  type PerformanceReviewDoc,
  type AppNotificationDoc,
  type AuditEntryDoc,
} from "./mongo";
import { ensureAppReady, listEmployees } from "./store";

const DEFAULT_LEAVE_TYPES: Omit<LeaveType, "id">[] = [
  {
    name: "Casual Leave",
    code: "casual",
    paid: true,
    annualQuota: 10,
    carryForward: false,
    status: "active",
  },
  {
    name: "Sick Leave",
    code: "sick",
    paid: true,
    annualQuota: 14,
    carryForward: false,
    status: "active",
  },
  {
    name: "Annual Leave",
    code: "annual",
    paid: true,
    annualQuota: 14,
    carryForward: true,
    status: "active",
  },
  {
    name: "Unpaid Leave",
    code: "unpaid",
    paid: false,
    annualQuota: 0,
    carryForward: false,
    status: "active",
  },
];

const DEFAULT_SHIFTS: Omit<Shift, "id">[] = [
  {
    code: "A",
    name: "Shift A (Day)",
    startTime: "08:00",
    endTime: "20:00",
    crossMidnight: false,
    status: "active",
  },
  {
    code: "B",
    name: "Shift B (Night)",
    startTime: "20:00",
    endTime: "08:00",
    crossMidnight: true,
    status: "active",
  },
  {
    code: "GENERAL",
    name: "General (Office)",
    startTime: "09:00",
    endTime: "17:00",
    crossMidnight: false,
    status: "active",
  },
  {
    code: "OFF",
    name: "Off / Rest",
    startTime: "00:00",
    endTime: "00:00",
    crossMidnight: false,
    status: "active",
  },
];

const BD_2026_HOLIDAYS: Array<{
  name: string;
  date: string;
  type: HolidayType;
  paid?: boolean;
}> = [
  { name: "Shahid Day / International Mother Language Day", date: "2026-02-21", type: "government" },
  { name: "Independence Day", date: "2026-03-26", type: "government" },
  { name: "Bengali New Year (Pohela Boishakh)", date: "2026-04-14", type: "festival" },
  { name: "May Day", date: "2026-05-01", type: "government" },
  { name: "Eid-ul-Fitr (approx)", date: "2026-03-20", type: "festival" },
  { name: "Eid-ul-Adha (approx)", date: "2026-05-28", type: "festival" },
  { name: "National Mourning Day", date: "2026-08-15", type: "government" },
  { name: "Victory Day", date: "2026-12-16", type: "government" },
  { name: "Christmas Day", date: "2026-12-25", type: "festival" },
  { name: "Company Foundation Day", date: "2026-06-15", type: "company", paid: true },
];

async function ensureHrmDefaults() {
  await ensureAppReady();
  const c = await collections();
  const now = new Date().toISOString();

  if ((await c.leaveTypes.countDocuments()) === 0) {
    const docs: LeaveTypeDoc[] = DEFAULT_LEAVE_TYPES.map((t) => {
      const id = slugId("lt", t.code);
      return { ...t, id, _id: id, updatedAt: now };
    });
    await c.leaveTypes.insertMany(docs);
  }

  if ((await c.shifts.countDocuments()) === 0) {
    const docs: ShiftDoc[] = DEFAULT_SHIFTS.map((s) => {
      const id = slugId("shift", s.code);
      return { ...s, id, _id: id, updatedAt: now };
    });
    await c.shifts.insertMany(docs);
  }

  if ((await c.holidays.countDocuments()) === 0) {
    const docs: HolidayDoc[] = BD_2026_HOLIDAYS.map((h) => {
      const id = slugId("hol", `${h.date}-${h.name}`);
      return {
        id,
        _id: id,
        name: h.name,
        date: h.date,
        type: h.type,
        paid: h.paid !== false,
        year: Number(h.date.slice(0, 4)),
        notes: "",
        updatedAt: now,
      };
    });
    await c.holidays.insertMany(docs);
  }

  if ((await c.otPolicies.countDocuments()) === 0) {
    const id = "ot-default";
    await c.otPolicies.insertOne({
      _id: id,
      id,
      name: "Standard garment OT (after 8H)",
      afterHours: 8,
      rateMultiplier: 1,
      labourOnly: true,
      active: true,
      updatedAt: now,
    });
  }
}

function dayCount(from: string, to: string): number {
  const a = new Date(from + "T00:00:00");
  const b = new Date(to + "T00:00:00");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  return Math.floor((b.getTime() - a.getTime()) / 86400000) + 1;
}

// ─── Holidays ───────────────────────────────────────────────

export async function listHolidays(year?: number): Promise<Holiday[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter = year ? { year } : {};
  const docs = await c.holidays.find(filter).toArray();
  return docs.map(toHoliday).sort((a, b) => a.date.localeCompare(b.date));
}

export async function upsertHoliday(holiday: Holiday): Promise<Holiday> {
  await ensureHrmDefaults();
  const c = await collections();
  const now = new Date().toISOString();
  const doc: HolidayDoc = {
    ...holiday,
    year: holiday.year || Number(holiday.date.slice(0, 4)),
    _id: holiday.id,
    updatedAt: now,
  };
  await c.holidays.replaceOne({ _id: holiday.id }, doc, { upsert: true });
  return toHoliday(doc);
}

export async function deleteHoliday(id: string) {
  await ensureHrmDefaults();
  const c = await collections();
  await c.holidays.deleteOne({ _id: id });
}

// ─── Leave types / applications / balances ──────────────────

export async function listLeaveTypes(includeInactive = false): Promise<LeaveType[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter = includeInactive ? {} : { status: "active" as const };
  return (await c.leaveTypes.find(filter).toArray())
    .map(toLeaveType)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function upsertLeaveType(lt: LeaveType): Promise<LeaveType> {
  await ensureHrmDefaults();
  const c = await collections();
  const doc: LeaveTypeDoc = {
    ...lt,
    _id: lt.id,
    updatedAt: new Date().toISOString(),
  };
  await c.leaveTypes.replaceOne({ _id: lt.id }, doc, { upsert: true });
  return lt;
}

export async function listLeaveApplications(filters?: {
  employeeId?: string;
  status?: LeaveStatus;
}): Promise<LeaveApplication[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, string> = {};
  if (filters?.employeeId) filter.employeeId = filters.employeeId;
  if (filters?.status) filter.status = filters.status;
  return (await c.leaveApplications.find(filter).toArray())
    .map(toLeaveApplication)
    .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
}

export async function upsertLeaveApplication(
  app: LeaveApplication
): Promise<LeaveApplication> {
  await ensureHrmDefaults();
  const c = await collections();
  const days = app.days || dayCount(app.fromDate, app.toDate);
  const normalized = { ...app, days };
  const doc: LeaveApplicationDoc = {
    ...normalized,
    _id: app.id,
    updatedAt: new Date().toISOString(),
  };
  await c.leaveApplications.replaceOne({ _id: app.id }, doc, { upsert: true });

  // Refresh balance pending/used for this employee+type+year
  await refreshLeaveBalance(app.employeeId, app.leaveTypeId, Number(app.fromDate.slice(0, 4)));

  return normalized;
}

export async function reviewLeaveApplication(
  id: string,
  status: "approved" | "rejected" | "cancelled",
  reviewedBy: string,
  reviewNote?: string
): Promise<LeaveApplication | null> {
  await ensureHrmDefaults();
  const c = await collections();
  const existing = await c.leaveApplications.findOne({ _id: id });
  if (!existing) return null;

  const updated: LeaveApplication = {
    ...toLeaveApplication(existing),
    status,
    reviewedAt: new Date().toISOString(),
    reviewedBy,
    reviewNote: reviewNote || "",
  };
  await upsertLeaveApplication(updated);
  return updated;
}

export async function listLeaveBalances(
  employeeId?: string,
  year = new Date().getFullYear()
): Promise<LeaveBalance[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, string | number> = { year };
  if (employeeId) filter.employeeId = employeeId;
  return (await c.leaveBalances.find(filter).toArray()).map(toLeaveBalance);
}

export async function ensureLeaveBalancesForEmployee(
  employeeId: string,
  year = new Date().getFullYear()
): Promise<LeaveBalance[]> {
  await ensureHrmDefaults();
  const types = await listLeaveTypes();
  const c = await collections();
  const now = new Date().toISOString();
  const balances: LeaveBalance[] = [];

  for (const t of types) {
    const id = `${employeeId}::${t.id}::${year}`;
    const existing = await c.leaveBalances.findOne({ _id: id });
    if (existing) {
      balances.push(toLeaveBalance(existing));
      continue;
    }
    const bal: LeaveBalanceDoc = {
      _id: id,
      id,
      employeeId,
      leaveTypeId: t.id,
      year,
      entitled: t.annualQuota,
      used: 0,
      pending: 0,
      updatedAt: now,
    };
    await c.leaveBalances.insertOne(bal);
    balances.push(toLeaveBalance(bal));
  }
  return balances;
}

async function refreshLeaveBalance(
  employeeId: string,
  leaveTypeId: string,
  year: number
) {
  const c = await collections();
  const apps = await c.leaveApplications
    .find({ employeeId, leaveTypeId })
    .toArray();
  const inYear = apps.filter((a) => a.fromDate.startsWith(String(year)));
  const used = inYear
    .filter((a) => a.status === "approved")
    .reduce((s, a) => s + (a.days || 0), 0);
  const pending = inYear
    .filter((a) => a.status === "pending")
    .reduce((s, a) => s + (a.days || 0), 0);

  const types = await listLeaveTypes(true);
  const lt = types.find((t) => t.id === leaveTypeId);
  const id = `${employeeId}::${leaveTypeId}::${year}`;
  const doc: LeaveBalanceDoc = {
    _id: id,
    id,
    employeeId,
    leaveTypeId,
    year,
    entitled: lt?.annualQuota ?? 0,
    used,
    pending,
    updatedAt: new Date().toISOString(),
  };
  await c.leaveBalances.replaceOne({ _id: id }, doc, { upsert: true });
}

// ─── Shifts & roster ────────────────────────────────────────

export async function listShifts(includeInactive = false): Promise<Shift[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter = includeInactive ? {} : { status: "active" as const };
  return (await c.shifts.find(filter).toArray()).map(toShift);
}

export async function upsertShift(shift: Shift): Promise<Shift> {
  await ensureHrmDefaults();
  const c = await collections();
  const doc: ShiftDoc = {
    ...shift,
    _id: shift.id,
    updatedAt: new Date().toISOString(),
  };
  await c.shifts.replaceOne({ _id: shift.id }, doc, { upsert: true });
  return shift;
}

export async function listRoster(from: string, to: string, employeeId?: string) {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, unknown> = {
    date: { $gte: from, $lte: to },
  };
  if (employeeId) filter.employeeId = employeeId;
  return (await c.roster.find(filter).toArray())
    .map(toRosterEntry)
    .sort((a, b) => a.date.localeCompare(b.date) || a.employeeId.localeCompare(b.employeeId));
}

export async function upsertRosterEntry(entry: RosterEntry): Promise<RosterEntry> {
  await ensureHrmDefaults();
  const c = await collections();
  const id = entry.id || `${entry.employeeId}::${entry.date}`;
  const normalized = { ...entry, id };
  const doc: RosterEntryDoc = {
    ...normalized,
    _id: id,
    updatedAt: new Date().toISOString(),
  };
  await c.roster.replaceOne({ _id: id }, doc, { upsert: true });
  return normalized;
}

export async function bulkAssignRoster(
  employeeIds: string[],
  from: string,
  to: string,
  shiftId: string
): Promise<number> {
  let count = 0;
  const start = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    for (const employeeId of employeeIds) {
      await upsertRosterEntry({ id: `${employeeId}::${date}`, employeeId, date, shiftId });
      count++;
    }
  }
  return count;
}

export async function listShiftSwaps(status?: LeaveStatus): Promise<ShiftSwap[]> {
  await ensureHrmDefaults();
  const c = await collections();
  const filter = status ? { status } : {};
  return (await c.shiftSwaps.find(filter).toArray())
    .map(toShiftSwap)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function upsertShiftSwap(swap: ShiftSwap): Promise<ShiftSwap> {
  await ensureHrmDefaults();
  const c = await collections();
  const doc: ShiftSwapDoc = {
    ...swap,
    _id: swap.id,
    updatedAt: new Date().toISOString(),
  };
  await c.shiftSwaps.replaceOne({ _id: swap.id }, doc, { upsert: true });

  if (swap.status === "approved") {
    await upsertRosterEntry({
      id: `${swap.requesterId}::${swap.date}`,
      employeeId: swap.requesterId,
      date: swap.date,
      shiftId: swap.targetShiftId,
      notes: "Swap approved",
    });
    await upsertRosterEntry({
      id: `${swap.targetId}::${swap.date}`,
      employeeId: swap.targetId,
      date: swap.date,
      shiftId: swap.requesterShiftId,
      notes: "Swap approved",
    });
  }

  return swap;
}

export async function seedRosterDemoWeek(): Promise<number> {
  const employees = (await listEmployees(false)).slice(0, 20);
  const shifts = await listShifts();
  const shiftA = shifts.find((s) => s.code === "A");
  const shiftB = shifts.find((s) => s.code === "B");
  if (!shiftA || !shiftB || !employees.length) return 0;

  const today = new Date();
  const from = new Date(today);
  from.setDate(today.getDate() - today.getDay() + 1); // Monday
  const to = new Date(from);
  to.setDate(from.getDate() + 6);

  let n = 0;
  for (let i = 0; i < employees.length; i++) {
    const shiftId = i % 2 === 0 ? shiftA.id : shiftB.id;
    n += await bulkAssignRoster(
      [employees[i].id],
      from.toISOString().slice(0, 10),
      to.toISOString().slice(0, 10),
      shiftId
    );
  }
  return n;
}

export { dayCount };

// ─── Daily punches (additive) ───────────────────────────────

function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function detectPunchStatus(
  checkIn?: string,
  checkOut?: string,
  shiftStart = "08:00",
  shiftEnd = "20:00",
  grace = 15
): Pick<AttendancePunch, "status" | "lateMinutes" | "earlyMinutes" | "workMinutes"> {
  if (!checkIn && !checkOut) {
    return { status: "absent", lateMinutes: 0, earlyMinutes: 0, workMinutes: 0 };
  }
  const inMin = checkIn ? parseHm(checkIn.slice(0, 5) === checkIn ? checkIn : checkIn.slice(11, 16) || checkIn) : 0;
  // Support both HH:mm and ISO
  const normIn = checkIn?.includes("T") ? checkIn.slice(11, 16) : checkIn;
  const normOut = checkOut?.includes("T") ? checkOut.slice(11, 16) : checkOut;
  const cin = normIn ? parseHm(normIn) : 0;
  const cout = normOut ? parseHm(normOut) : 0;
  const start = parseHm(shiftStart);
  const end = parseHm(shiftEnd);
  const lateMinutes = normIn ? Math.max(0, cin - start - grace) : 0;
  let earlyMinutes = 0;
  let workMinutes = 0;
  if (normIn && normOut) {
    workMinutes = cout >= cin ? cout - cin : 24 * 60 - cin + cout;
    earlyMinutes = Math.max(0, end - grace - cout);
  }
  let status: PunchStatus = "present";
  if (lateMinutes > 0) status = "late";
  else if (earlyMinutes > 0) status = "early_leave";
  void inMin;
  return { status, lateMinutes, earlyMinutes, workMinutes };
}

export async function listPunches(from: string, to: string, employeeId?: string) {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, unknown> = { date: { $gte: from, $lte: to } };
  if (employeeId) filter.employeeId = employeeId;
  return (await c.punches.find(filter).toArray())
    .map(toPunch)
    .sort((a, b) => b.date.localeCompare(a.date) || a.employeeId.localeCompare(b.employeeId));
}

export async function upsertPunch(input: Partial<AttendancePunch> & {
  employeeId: string;
  date: string;
}): Promise<AttendancePunch> {
  await ensureHrmDefaults();
  const c = await collections();
  const shifts = await listShifts();
  const shift = shifts.find((s) => s.id === input.shiftId) || shifts.find((s) => s.code === "A");
  const detected = detectPunchStatus(
    input.checkIn,
    input.checkOut,
    shift?.startTime || "08:00",
    shift?.endTime || "20:00"
  );
  const id = input.id || `${input.employeeId}::${input.date}`;
  const punch: AttendancePunch = {
    id,
    employeeId: input.employeeId,
    date: input.date,
    checkIn: input.checkIn || "",
    checkOut: input.checkOut || "",
    shiftId: input.shiftId || shift?.id,
    status: input.status || detected.status,
    lateMinutes: input.lateMinutes ?? detected.lateMinutes,
    earlyMinutes: input.earlyMinutes ?? detected.earlyMinutes,
    workMinutes: input.workMinutes ?? detected.workMinutes,
    source: input.source || "manual",
    notes: input.notes || "",
    importId: input.importId,
  };
  const doc: AttendancePunchDoc = {
    ...punch,
    _id: id,
    updatedAt: new Date().toISOString(),
  };
  await c.punches.replaceOne({ _id: id }, doc, { upsert: true });
  await writeAudit("update", "attendance_punch", id, "admin", `${punch.date} ${punch.status}`);
  if (punch.status === "late" || punch.status === "absent") {
    await createNotification({
      kind: punch.status === "late" ? "late" : "missing_punch",
      title: punch.status === "late" ? "Late attendance" : "Absent / missing punch",
      body: `Employee ${punch.employeeId} — ${punch.date}`,
      employeeId: punch.employeeId,
      href: "/attendance/daily",
    });
  }
  return punch;
}

// ─── Overtime ───────────────────────────────────────────────

export async function listOtPolicies(): Promise<OtPolicy[]> {
  await ensureHrmDefaults();
  const c = await collections();
  return (await c.otPolicies.find({}).toArray()).map(toOtPolicy);
}

export async function upsertOtPolicy(policy: OtPolicy): Promise<OtPolicy> {
  await ensureHrmDefaults();
  const c = await collections();
  const doc: OtPolicyDoc = {
    ...policy,
    _id: policy.id,
    updatedAt: new Date().toISOString(),
  };
  await c.otPolicies.replaceOne({ _id: policy.id }, doc, { upsert: true });
  await writeAudit("update", "ot_policy", policy.id, "admin", policy.name);
  return policy;
}

export async function listOtDaily(from: string, to: string, employeeId?: string) {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, unknown> = { date: { $gte: from, $lte: to } };
  if (employeeId) filter.employeeId = employeeId;
  return (await c.otDaily.find(filter).toArray())
    .map(toOtDaily)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function upsertOtDaily(log: OtDailyLog): Promise<OtDailyLog> {
  await ensureHrmDefaults();
  const c = await collections();
  const id = log.id || `${log.employeeId}::${log.date}`;
  const normalized = { ...log, id };
  const doc: OtDailyLogDoc = {
    ...normalized,
    _id: id,
    updatedAt: new Date().toISOString(),
  };
  await c.otDaily.replaceOne({ _id: id }, doc, { upsert: true });
  return normalized;
}

export async function monthlyOtReport(year: number, month: number) {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  const logs = await listOtDaily(from, to);
  const byEmp = new Map<string, number>();
  for (const l of logs) {
    byEmp.set(l.employeeId, (byEmp.get(l.employeeId) || 0) + l.otHours);
  }
  return {
    from,
    to,
    daily: logs,
    monthly: [...byEmp.entries()].map(([employeeId, otHours]) => ({ employeeId, otHours })),
  };
}

// ─── Performance ────────────────────────────────────────────

export async function listPerformance(periodLabel?: string, employeeId?: string) {
  await ensureHrmDefaults();
  const c = await collections();
  const filter: Record<string, string> = {};
  if (periodLabel) filter.periodLabel = periodLabel;
  if (employeeId) filter.employeeId = employeeId;
  return (await c.performance.find(filter).toArray())
    .map(toPerformance)
    .sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
}

export async function upsertPerformance(
  review: PerformanceReview
): Promise<PerformanceReview> {
  await ensureHrmDefaults();
  const c = await collections();
  const overall = Number(
    (
      review.kpiScore * 0.4 +
      (review.supervisorRating / 5) * 100 * 0.35 +
      review.attendanceScore * 0.25
    ).toFixed(1)
  );
  const normalized = { ...review, overallScore: review.overallScore || overall };
  const doc: PerformanceReviewDoc = {
    ...normalized,
    _id: review.id,
    updatedAt: new Date().toISOString(),
  };
  await c.performance.replaceOne({ _id: review.id }, doc, { upsert: true });
  await writeAudit("update", "performance", review.id, review.reviewedBy || "admin");
  return normalized;
}

export async function attendanceScoreForEmployee(
  employeeId: string,
  periodId: string
): Promise<number> {
  await ensureAppReady();
  const c = await collections();
  const att = await c.attendance.findOne({
    _id: `${periodId}::${employeeId}`,
  });
  if (!att) return 70;
  const period = await c.periods.findOne({ _id: periodId });
  const days = period?.monthDays || 30;
  const present = (att.present12 || 0) + (att.present8 || 0) + (att.leave || 0);
  return Math.min(100, Math.round((present / days) * 100));
}

// ─── Notifications & audit ──────────────────────────────────

export async function listNotifications(limit = 50, unreadOnly = false) {
  await ensureHrmDefaults();
  const c = await collections();
  const filter = unreadOnly ? { read: false } : {};
  return (await c.notifications.find(filter).sort({ createdAt: -1 }).limit(limit).toArray()).map(
    toNotification
  );
}

export async function createNotification(
  input: Omit<AppNotification, "id" | "read" | "createdAt"> & { read?: boolean }
): Promise<AppNotification> {
  await ensureHrmDefaults();
  const c = await collections();
  const id = slugId("ntf", `${input.kind}-${Date.now()}`);
  const n: AppNotificationDoc = {
    _id: id,
    id,
    kind: input.kind,
    title: input.title,
    body: input.body,
    employeeId: input.employeeId,
    href: input.href,
    read: input.read ?? false,
    createdAt: new Date().toISOString(),
  };
  await c.notifications.insertOne(n);
  return toNotification(n);
}

export async function markNotificationRead(id: string, read = true) {
  await ensureHrmDefaults();
  const c = await collections();
  await c.notifications.updateOne({ _id: id }, { $set: { read } });
}

export async function markAllNotificationsRead() {
  await ensureHrmDefaults();
  const c = await collections();
  await c.notifications.updateMany({ read: false }, { $set: { read: true } });
}

export async function writeAudit(
  action: AuditEntry["action"],
  entity: string,
  entityId: string,
  actor = "admin",
  detail?: string
) {
  try {
    await ensureAppReady();
    const c = await collections();
    const id = slugId("aud", `${entity}-${entityId}-${Date.now()}`);
    const doc: AuditEntryDoc = {
      _id: id,
      id,
      action,
      entity,
      entityId,
      actor,
      detail: detail || "",
      createdAt: new Date().toISOString(),
    };
    await c.audit.insertOne(doc);
  } catch {
    /* never block primary ops */
  }
}

export async function listAudit(limit = 100) {
  await ensureHrmDefaults();
  const c = await collections();
  return (await c.audit.find({}).sort({ createdAt: -1 }).limit(limit).toArray()).map(toAudit);
}

export function listRoles(): RoleDef[] {
  return [
    { id: "administrator", label: "Administrator", description: "Full system access" },
    { id: "hr_manager", label: "HR Manager", description: "HR policies, approvals, masters" },
    { id: "hr_executive", label: "HR Executive", description: "Day-to-day employee & leave ops" },
    { id: "payroll_officer", label: "Payroll Officer", description: "Attendance sheet & payroll runs" },
    { id: "dept_manager", label: "Department Manager", description: "Dept roster, leave, performance" },
    { id: "supervisor", label: "Supervisor", description: "Shift, attendance flags, ratings" },
    { id: "employee", label: "Employee (ESS)", description: "Self-service profile & payslip" },
    { id: "accounts", label: "Accounts", description: "Bank transfer & statutory views" },
    { id: "management", label: "Management", description: "Reports and insights only" },
  ];
}
