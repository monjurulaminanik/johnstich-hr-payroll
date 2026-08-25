import dns from "dns";
import { promises as dnsPromises } from "dns";
import { MongoClient, Db, type Collection } from "mongodb";
import type {
  AllowanceDefaults,
  AttendanceEntry,
  AttendancePunch,
  AppNotification,
  AuditEntry,
  CompanyInfo,
  Department,
  Designation,
  Employee,
  EmployeeCategory,
  Holiday,
  LeaveApplication,
  LeaveBalance,
  LeaveType,
  OtDailyLog,
  OtPolicy,
  PayrollLine,
  PayrollPeriod,
  PayrollRun,
  PerformanceReview,
  RosterEntry,
  Shift,
  ShiftSwap,
} from "./types";

// Windows / some ISPs break MongoDB SRV lookups — force public resolvers
try {
  dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
} catch {
  /* ignore */
}

const DEFAULT_DB = "johnstich_hr";

/** Fix `...mongodb.net/appName=X` (missing `?`) and default the HR database name. */
export function normalizeMongoUri(raw: string): string {
  let uri = raw.trim();
  uri = uri.replace(
    /^(mongodb(?:\+srv)?:\/\/[^/?]+)\/appName=([^/?#]+)$/i,
    `$1/${DEFAULT_DB}?appName=$2`
  );
  uri = uri.replace(
    /^(mongodb(?:\+srv)?:\/\/[^/?]+)\?(.*)$/i,
    `$1/${DEFAULT_DB}?$2`
  );
  if (/^(mongodb(?:\+srv)?:\/\/[^/?]+)\/?$/i.test(uri)) {
    uri = uri.replace(/\/?$/, `/${DEFAULT_DB}`);
  }
  return uri;
}

const RAW_URI = process.env.MONGODB_URI
  ? normalizeMongoUri(process.env.MONGODB_URI)
  : undefined;

if (!RAW_URI && process.env.NODE_ENV !== "production") {
  console.warn("[mongo] MONGODB_URI is not set — add it to .env.local");
}

function databaseNameFromUri(uri: string): string {
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)/i);
  const name = match?.[1] ? decodeURIComponent(match[1]) : "";
  return name && name !== "test" ? name : DEFAULT_DB;
}

/** Convert mongodb+srv:// to mongodb:// using Google DNS (avoids ECONNREFUSED on SRV). */
async function resolveConnectionUri(uri: string): Promise<string> {
  if (!uri.startsWith("mongodb+srv://")) return uri;

  const match = uri.match(/^mongodb\+srv:\/\/([^@]+)@([^/?]+)\/?([^?]*)(\?.*)?$/);
  if (!match) return uri;

  const [, auth, host, dbName, query = ""] = match;
  const srvHost = `_mongodb._tcp.${host}`;

  const records = await dnsPromises.resolveSrv(srvHost);
  if (!records.length) throw new Error(`No SRV records for ${srvHost}`);

  let replicaSet = "";
  let authSource = "admin";
  try {
    const txt = await dnsPromises.resolveTxt(host);
    const joined = txt.flat().join("");
    const txtParams = new URLSearchParams(joined);
    replicaSet = txtParams.get("replicaSet") || "";
    authSource = txtParams.get("authSource") || "admin";
  } catch {
    /* TXT optional if query already has params */
  }

  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  if (replicaSet && !params.has("replicaSet")) params.set("replicaSet", replicaSet);
  if (!params.has("authSource")) params.set("authSource", authSource);
  params.set("tls", "true");
  if (!params.has("retryWrites")) params.set("retryWrites", "true");
  if (!params.has("w")) params.set("w", "majority");

  const hosts = records
    .map((r) => `${r.name.replace(/\.$/, "")}:${r.port || 27017}`)
    .join(",");
  const database = dbName && dbName !== "test" ? dbName : DEFAULT_DB;
  return `mongodb://${auth}@${hosts}/${database}?${params.toString()}`;
}

export interface AppMetaDoc {
  _id: "app";
  company: CompanyInfo;
  allowances: AllowanceDefaults;
  settings: {
    otDivisor: number;
    currency: string;
    roundTo: number;
    zkteco?: import("./zkteco").ZktecoConfig;
  };
  updatedAt: string;
}

export type EmployeeDoc = Employee & { _id: string; updatedAt: string };
export type DepartmentDoc = Department & { _id: string; updatedAt: string };
export type DesignationDoc = Designation & { _id: string; updatedAt: string };
export type HolidayDoc = Holiday & { _id: string; updatedAt: string };
export type LeaveTypeDoc = LeaveType & { _id: string; updatedAt: string };
export type LeaveApplicationDoc = LeaveApplication & { _id: string; updatedAt: string };
export type LeaveBalanceDoc = LeaveBalance & { _id: string; updatedAt: string };
export type ShiftDoc = Shift & { _id: string; updatedAt: string };
export type RosterEntryDoc = RosterEntry & { _id: string; updatedAt: string };
export type ShiftSwapDoc = ShiftSwap & { _id: string; updatedAt: string };
export type AttendancePunchDoc = AttendancePunch & { _id: string; updatedAt: string };
export type AttendanceImportDoc = import("./types").AttendanceImportBatch & {
  _id: string;
};
export type ZktecoUnmatchedDoc = {
  _id: string;
  pin: string;
  dateTime: string;
  sn: string;
  createdAt: string;
  resolved?: boolean;
};
export type OtPolicyDoc = OtPolicy & { _id: string; updatedAt: string };
export type OtDailyLogDoc = OtDailyLog & { _id: string; updatedAt: string };
export type PerformanceReviewDoc = PerformanceReview & { _id: string; updatedAt: string };
export type AppNotificationDoc = AppNotification & { _id: string };
export type AuditEntryDoc = AuditEntry & { _id: string };
export type PeriodDoc = PayrollPeriod & { _id: string };
export type AttendanceDoc = AttendanceEntry & {
  _id: string;
  periodId: string;
  updatedAt: string;
};
export type PayrollRunDoc = {
  _id: string;
  periodId: string;
  lines: PayrollLine[];
  generatedAt: string;
};

export function inferCategory(payType?: string, category?: EmployeeCategory): EmployeeCategory {
  if (category === "officer" || category === "labour") return category;
  return payType === "salary" ? "officer" : "labour";
}

declare global {
  var __johnstichMongo: {
    client: MongoClient;
    db: Db;
    promise: Promise<Db>;
  } | undefined;
}

function attendanceKey(periodId: string, employeeId: string) {
  return `${periodId}::${employeeId}`;
}

export { attendanceKey };

export async function getDb(): Promise<Db> {
  if (!RAW_URI) {
    throw new Error(
      "MONGODB_URI is missing. Set it in .env.local (and Vercel env vars)."
    );
  }

  if (global.__johnstichMongo?.db) {
    return global.__johnstichMongo.db;
  }

  if (!global.__johnstichMongo?.promise) {
    global.__johnstichMongo = {
      client: undefined as unknown as MongoClient,
      db: undefined as unknown as Db,
      promise: (async () => {
        try {
          const uri = await resolveConnectionUri(RAW_URI);
          const client = new MongoClient(uri, {
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 20000,
          });
          await client.connect();
          const db = client.db(databaseNameFromUri(uri));
          global.__johnstichMongo!.client = client;
          global.__johnstichMongo!.db = db;
          return db;
        } catch (err) {
          global.__johnstichMongo = undefined;
          throw err;
        }
      })(),
    };
  }

  return global.__johnstichMongo!.promise;
}

export async function collections() {
  const db = await getDb();
  return {
    meta: db.collection<AppMetaDoc>("meta"),
    employees: db.collection<EmployeeDoc>("employees"),
    departments: db.collection<DepartmentDoc>("departments"),
    designations: db.collection<DesignationDoc>("designations"),
    holidays: db.collection<HolidayDoc>("holidays"),
    leaveTypes: db.collection<LeaveTypeDoc>("leave_types"),
    leaveApplications: db.collection<LeaveApplicationDoc>("leave_applications"),
    leaveBalances: db.collection<LeaveBalanceDoc>("leave_balances"),
    shifts: db.collection<ShiftDoc>("shifts"),
    roster: db.collection<RosterEntryDoc>("roster"),
    shiftSwaps: db.collection<ShiftSwapDoc>("shift_swaps"),
    punches: db.collection<AttendancePunchDoc>("attendance_punches"),
    attendanceImports: db.collection<AttendanceImportDoc>("attendance_imports"),
    zktecoUnmatched: db.collection<ZktecoUnmatchedDoc>("zkteco_unmatched"),
    otPolicies: db.collection<OtPolicyDoc>("ot_policies"),
    otDaily: db.collection<OtDailyLogDoc>("ot_daily"),
    performance: db.collection<PerformanceReviewDoc>("performance_reviews"),
    notifications: db.collection<AppNotificationDoc>("notifications"),
    audit: db.collection<AuditEntryDoc>("audit_log"),
    periods: db.collection<PeriodDoc>("periods"),
    attendance: db.collection<AttendanceDoc>("attendance"),
    runs: db.collection<PayrollRunDoc>("payroll_runs"),
  };
}

export async function ensureIndexes() {
  const c = await collections();
  await Promise.all([
    c.employees.createIndex({ status: 1, section: 1, name: 1 }),
    c.employees.createIndex({ cardNo: 1 }),
    c.employees.createIndex({ biometricPin: 1 }),
    c.employees.createIndex({ payType: 1 }),
    c.employees.createIndex({ category: 1 }),
    c.employees.createIndex({ departmentId: 1 }),
    c.departments.createIndex({ name: 1 }, { unique: true }),
    c.departments.createIndex({ status: 1 }),
    c.designations.createIndex({ name: 1 }, { unique: true }),
    c.designations.createIndex({ status: 1 }),
    c.holidays.createIndex({ date: 1 }),
    c.holidays.createIndex({ year: 1, type: 1 }),
    c.leaveTypes.createIndex({ code: 1 }),
    c.leaveApplications.createIndex({ employeeId: 1, status: 1 }),
    c.leaveApplications.createIndex({ fromDate: 1, toDate: 1 }),
    c.leaveBalances.createIndex(
      { employeeId: 1, leaveTypeId: 1, year: 1 },
      { unique: true }
    ),
    c.shifts.createIndex({ code: 1 }, { unique: true }),
    c.roster.createIndex({ employeeId: 1, date: 1 }, { unique: true }),
    c.roster.createIndex({ date: 1 }),
    c.shiftSwaps.createIndex({ status: 1, date: 1 }),
    c.punches.createIndex({ employeeId: 1, date: 1 }, { unique: true }),
    c.punches.createIndex({ date: 1, status: 1 }),
    c.punches.createIndex({ importId: 1 }),
    c.zktecoUnmatched.createIndex({ pin: 1, resolved: 1 }),
    c.zktecoUnmatched.createIndex({ createdAt: -1 }),
    c.attendanceImports.createIndex({ periodId: 1, createdAt: -1 }),
    c.otPolicies.createIndex({ active: 1 }),
    c.otDaily.createIndex({ employeeId: 1, date: 1 }, { unique: true }),
    c.otDaily.createIndex({ date: 1 }),
    c.performance.createIndex({ employeeId: 1, periodLabel: 1 }, { unique: true }),
    c.notifications.createIndex({ createdAt: -1 }),
    c.notifications.createIndex({ read: 1 }),
    c.audit.createIndex({ createdAt: -1 }),
    c.audit.createIndex({ entity: 1, entityId: 1 }),
    c.periods.createIndex({ year: -1, month: -1 }),
    c.attendance.createIndex({ periodId: 1, employeeId: 1 }, { unique: true }),
    c.runs.createIndex({ periodId: 1 }, { unique: true }),
  ]);
}

export function toEmployee(doc: EmployeeDoc): Employee {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return {
    ...rest,
    id: _id,
    category: inferCategory(rest.payType, rest.category),
    departmentName: rest.departmentName || rest.section || "",
  };
}

export function toDepartment(doc: DepartmentDoc): Department {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toDesignation(doc: DesignationDoc): Designation {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toHoliday(doc: HolidayDoc): Holiday {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toLeaveType(doc: LeaveTypeDoc): LeaveType {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toLeaveApplication(doc: LeaveApplicationDoc): LeaveApplication {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toLeaveBalance(doc: LeaveBalanceDoc): LeaveBalance {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toShift(doc: ShiftDoc): Shift {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toRosterEntry(doc: RosterEntryDoc): RosterEntry {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toShiftSwap(doc: ShiftSwapDoc): ShiftSwap {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toPunch(doc: AttendancePunchDoc): AttendancePunch {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toOtPolicy(doc: OtPolicyDoc): OtPolicy {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toOtDaily(doc: OtDailyLogDoc): OtDailyLog {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toPerformance(doc: PerformanceReviewDoc): PerformanceReview {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, updatedAt: _u, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toNotification(doc: AppNotificationDoc): AppNotification {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toAudit(doc: AuditEntryDoc): AuditEntry {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toPeriod(doc: PeriodDoc): PayrollPeriod {
  const { _id, ...rest } = doc;
  return { ...rest, id: _id };
}

export function toAttendance(doc: AttendanceDoc): AttendanceEntry {
  return {
    employeeId: doc.employeeId,
    present12: doc.present12,
    present8: doc.present8,
    leave: doc.leave,
    absent: doc.absent,
    otHours: doc.otHours,
    advance: doc.advance,
    canteen: doc.canteen,
    earnedOverride: doc.earnedOverride ?? null,
  };
}

export function toRun(doc: PayrollRunDoc): PayrollRun {
  return {
    periodId: doc.periodId,
    lines: doc.lines,
    generatedAt: doc.generatedAt,
  };
}

export type MetaCollection = Collection<AppMetaDoc>;
