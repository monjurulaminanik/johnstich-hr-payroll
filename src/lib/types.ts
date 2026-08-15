export type HourFactor = 11.5 | 11 | "same";
export type PayType = "wages" | "salary";
/** Officer ≈ salary staff; Labour ≈ wages / factory floor */
export type EmployeeCategory = "officer" | "labour";

export interface CompanyInfo {
  name: string;
  address: string;
  brandShort: string;
}

export interface AllowanceDefaults {
  medical: number;
  conveyance: number;
  food: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  status: "active" | "inactive";
}

export interface Designation {
  id: string;
  name: string;
  departmentId?: string;
  status: "active" | "inactive";
}

export interface Employee {
  id: string;
  cardNo: string;
  name: string;
  bankAccount: string;
  designation: string;
  section: string;
  /** Linked department master (section often maps 1:1) */
  departmentId?: string;
  departmentName?: string;
  designationId?: string;
  /** Officer / Labour — defaults from payType if missing */
  category: EmployeeCategory;
  joiningDate: string; // ISO date
  payType: PayType;
  salary12: number;
  hourFactor: HourFactor;
  medical: number;
  conveyance: number;
  food: number;
  status: "active" | "inactive";
  phone?: string;
  notes?: string;
  photoUrl?: string;
  /** ZKTeco device user PIN when it differs from cardNo */
  biometricPin?: string;
}

export interface AttendanceEntry {
  employeeId: string;
  present12: number;
  present8: number;
  leave: number;
  absent: number;
  otHours: number;
  advance: number;
  canteen: number;
  /** Rare Excel overrides (e.g. partial joining advance pay) */
  earnedOverride?: number | null;
}

export interface PayrollPeriod {
  id: string;
  label: string;
  year: number;
  month: number; // 1-12
  monthDays: number;
  status: "draft" | "finalized";
  createdAt: string;
  finalizedAt?: string;
}

export interface PayrollLine {
  employeeId: string;
  cardNo: string;
  name: string;
  bankAccount: string;
  designation: string;
  section: string;
  payType: PayType;
  salary12: number;
  salary8: number;
  basic: number;
  houseRent: number;
  medical: number;
  conveyance: number;
  food: number;
  monthDays: number;
  present12: number;
  present8: number;
  leave: number;
  absent: number;
  paidDays: number;
  totalSalary: number;
  otRate: number;
  otHours: number;
  otAmount: number;
  advance: number;
  canteen: number;
  netPayable: number;
}

export interface PayrollRun {
  periodId: string;
  lines: PayrollLine[];
  generatedAt: string;
}

/** Holiday Management */
export type HolidayType = "government" | "company" | "festival" | "special";

export interface Holiday {
  id: string;
  name: string;
  date: string; // ISO YYYY-MM-DD
  endDate?: string; // optional multi-day
  type: HolidayType;
  paid: boolean;
  notes?: string;
  year: number;
}

/** Leave Management */
export type LeaveTypeCode = "casual" | "sick" | "annual" | "unpaid" | "maternity" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveType {
  id: string;
  name: string;
  code: LeaveTypeCode;
  paid: boolean;
  annualQuota: number;
  carryForward: boolean;
  status: "active" | "inactive";
}

export interface LeaveApplication {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
  entitled: number;
  used: number;
  pending: number;
}

/** Shift & Roster */
export type ShiftCode = "A" | "B" | "OFF" | "GENERAL";

export interface Shift {
  id: string;
  code: ShiftCode;
  name: string;
  startTime: string; // HH:mm
  endTime: string;
  crossMidnight: boolean;
  status: "active" | "inactive";
}

export interface RosterEntry {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  shiftId: string;
  notes?: string;
}

export interface ShiftSwap {
  id: string;
  requesterId: string;
  targetId: string;
  date: string;
  requesterShiftId: string;
  targetShiftId: string;
  status: LeaveStatus;
  reason?: string;
  createdAt: string;
}

/** Daily attendance punches (additive — does not replace monthly Excel sheet) */
export type PunchStatus = "present" | "late" | "early_leave" | "absent" | "holiday" | "leave";

export interface AttendancePunch {
  id: string;
  employeeId: string;
  date: string;
  checkIn?: string; // ISO datetime or HH:mm
  checkOut?: string;
  shiftId?: string;
  status: PunchStatus;
  lateMinutes: number;
  earlyMinutes: number;
  workMinutes: number;
  source: "manual" | "zkteco" | "import";
  notes?: string;
  /** Batch id when source is import (Excel/CSV) */
  importId?: string;
}

/** History of Excel/CSV attendance uploads */
export interface AttendanceImportBatch {
  id: string;
  filename: string;
  periodId: string;
  year: number;
  month: number;
  rowCount: number;
  matchedEmployees: number;
  unmatchedRows: number;
  punchesCreated: number;
  monthlySynced: boolean;
  createdAt: string;
  createdBy: string;
  unmatchedSamples: string[];
}
export interface OtPolicy {
  id: string;
  name: string;
  afterHours: number; // default 8
  rateMultiplier: number; // e.g. 1 for standard garment formula
  labourOnly: boolean;
  active: boolean;
}

export interface OtDailyLog {
  id: string;
  employeeId: string;
  date: string;
  otHours: number;
  notes?: string;
}

/** Performance */
export interface PerformanceReview {
  id: string;
  employeeId: string;
  periodLabel: string; // e.g. 2026-Q2
  kpiScore: number; // 0-100
  supervisorRating: number; // 1-5
  attendanceScore: number; // 0-100
  overallScore: number;
  comments?: string;
  reviewedBy?: string;
  reviewedAt: string;
}

/** Notifications & audit */
export type NotificationKind =
  | "late"
  | "missing_punch"
  | "leave_approval"
  | "shift_change"
  | "holiday"
  | "payroll"
  | "birthday"
  | "policy"
  | "system";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  employeeId?: string;
  read: boolean;
  createdAt: string;
  href?: string;
}

export interface AuditEntry {
  id: string;
  action: "create" | "update" | "delete";
  entity: string;
  entityId: string;
  actor: string;
  detail?: string;
  createdAt: string;
}

export type AppRole =
  | "administrator"
  | "hr_manager"
  | "hr_executive"
  | "payroll_officer"
  | "dept_manager"
  | "supervisor"
  | "employee"
  | "accounts"
  | "management";

export interface RoleDef {
  id: AppRole;
  label: string;
  description: string;
}

export interface AppDatabase {
  company: CompanyInfo;
  allowances: AllowanceDefaults;
  employees: Employee[];
  periods: PayrollPeriod[];
  attendance: Record<string, AttendanceEntry[]>; // keyed by periodId
  runs: Record<string, PayrollRun>;
  settings: {
    otDivisor: number;
    currency: string;
    roundTo: number;
    zkteco?: import("./zkteco").ZktecoConfig;
  };
}
