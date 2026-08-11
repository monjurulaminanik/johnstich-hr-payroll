import type { AttendancePunch, Employee } from "./types";
import { getAppMeta, listEmployees, updateMeta } from "./store";
import { collections } from "./mongo";
import { mergeZktecoConfig } from "./zkteco";
import { writeAudit } from "./hrm-store";

export type AdmsAttLine = {
  pin: string;
  dateTime: string; // YYYY-MM-DD HH:mm:ss
  status: number;
  verify: number;
};

/** Parse ZKTeco ATTLOG body (tab or space separated lines) */
export function parseAttLogBody(body: string): AdmsAttLine[] {
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: AdmsAttLine[] = [];
  for (const line of lines) {
    // pin\tdatetime\tstatus\tverify\t...
    const parts = line.includes("\t") ? line.split("\t") : line.split(/\s+/);
    if (parts.length < 2) continue;
    const pin = String(parts[0] || "").trim();
    let dateTime = "";
    let status = 0;
    let verify = 1;
    if (parts.length >= 3 && /\d{4}-\d{2}-\d{2}/.test(parts[1])) {
      // pin + date + time separately
      if (/^\d{1,2}:\d{2}/.test(parts[2] || "")) {
        dateTime = `${parts[1]} ${parts[2]}`.slice(0, 19);
        status = Number(parts[3] ?? 0) || 0;
        verify = Number(parts[4] ?? 1) || 1;
      } else {
        dateTime = parts[1].slice(0, 19);
        status = Number(parts[2] ?? 0) || 0;
        verify = Number(parts[3] ?? 1) || 1;
      }
    } else if (/\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}/.test(parts[1])) {
      dateTime = parts[1].replace("T", " ").slice(0, 19);
      status = Number(parts[2] ?? 0) || 0;
      verify = Number(parts[3] ?? 1) || 1;
    } else {
      continue;
    }
    if (!pin || !dateTime) continue;
    // normalize time to HH:mm:ss
    const m = dateTime.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!m) continue;
    dateTime = `${m[1]} ${m[2].padStart(2, "0")}:${m[3]}${m[4] ? `:${m[4]}` : ":00"}`;
    out.push({ pin, dateTime, status, verify });
  }
  return out;
}

function matchByPin(pin: string, employees: Employee[]): Employee | undefined {
  const p = pin.replace(/^0+/, "");
  return employees.find(
    (e) =>
      (e.cardNo && e.cardNo.replace(/^0+/, "") === p) ||
      e.cardNo === pin ||
      e.id === pin
  );
}

function hhmm(dt: string): string {
  const m = dt.match(/\s(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

function dateOnly(dt: string): string {
  return dt.slice(0, 10);
}

/**
 * Ingest ATTLOG lines into daily punches (source=zkteco).
 * Same-day: earliest = checkIn, latest = checkOut.
 */
export async function ingestAdmsAttLog(
  sn: string,
  body: string
): Promise<{ accepted: number; unmatched: number; samples: string[] }> {
  const lines = parseAttLogBody(body);
  if (!lines.length) return { accepted: 0, unmatched: 0, samples: [] };

  const meta = await getAppMeta();
  const cfg = mergeZktecoConfig(meta.settings.zkteco);
  if (cfg.enabled && cfg.deviceSerial) {
    const configured = cfg.deviceSerial.trim().toLowerCase();
    if (sn && configured && sn.trim().toLowerCase() !== configured) {
      // Still accept if SN blank on request, but warn via meta
      await updateMeta({
        settings: {
          ...meta.settings,
          zkteco: {
            ...cfg,
            lastMessage: `SN mismatch: device ${sn} ≠ configured ${cfg.deviceSerial}`,
            lastCheckedAt: new Date().toISOString(),
            lastStatus: "error",
          },
        },
      });
      // Don't hard-fail — many factories mistype SN; log and continue matching employees
    }
  }

  const employees = await listEmployees(true);
  const c = await collections();
  const now = new Date().toISOString();
  let accepted = 0;
  let unmatched = 0;
  const samples: string[] = [];

  // Group by pin+date
  const groups = new Map<string, AdmsAttLine[]>();
  for (const line of lines) {
    const emp = matchByPin(line.pin, employees);
    if (!emp) {
      unmatched++;
      if (samples.length < 10) samples.push(`PIN ${line.pin} @ ${line.dateTime}`);
      continue;
    }
    const key = `${emp.id}::${dateOnly(line.dateTime)}`;
    const arr = groups.get(key) || [];
    arr.push(line);
    groups.set(key, arr);
  }

  for (const [key, group] of groups) {
    const [employeeId, date] = key.split("::");
    const times = group
      .map((g) => g.dateTime)
      .sort((a, b) => a.localeCompare(b));
    const checkIn = hhmm(times[0]);
    const checkOut = times.length > 1 ? hhmm(times[times.length - 1]) : "";

    const existing = await c.punches.findOne({ _id: key });
    let inTime = checkIn;
    let outTime = checkOut;
    if (existing?.checkIn) {
      // merge: keep earliest in, latest out
      const all = [existing.checkIn, existing.checkOut, checkIn, checkOut]
        .filter(Boolean)
        .map((t) => (t!.length === 5 ? `${date} ${t}:00` : `${date} ${t}`));
      all.sort();
      inTime = hhmm(all[0]);
      outTime = all.length > 1 ? hhmm(all[all.length - 1]) : "";
    }

    const inMin = (() => {
      const m = inTime.match(/^(\d{2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    })();
    const outMin = (() => {
      const m = outTime.match(/^(\d{2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    })();
    const lateMinutes = Math.max(0, inMin - (8 * 60 + 30)); // vs 08:30
    const workMinutes = outMin > inMin ? outMin - inMin : 0;
    const status = lateMinutes > 0 ? "late" : "present";

    const punch: AttendancePunch = {
      id: key,
      employeeId,
      date,
      checkIn: inTime,
      checkOut: outTime,
      status,
      lateMinutes,
      earlyMinutes: 0,
      workMinutes,
      source: "zkteco",
      notes: `ADMS SN=${sn || "?"} · ${group.length} event(s)`,
    };

    await c.punches.replaceOne(
      { _id: key },
      { ...punch, _id: key, updatedAt: now } as AttendancePunch & { _id: string; updatedAt: string },
      { upsert: true }
    );
    accepted += group.length;
  }

  try {
    await writeAudit(
      "create",
      "zkteco_attlog",
      sn || "device",
      "device",
      `${accepted} punches, ${unmatched} unmatched`
    );
  } catch {
    /* optional */
  }

  const fresh = await getAppMeta();
  const z = mergeZktecoConfig(fresh.settings.zkteco);
  await updateMeta({
    settings: {
      ...fresh.settings,
      zkteco: {
        ...z,
        enabled: true,
        lastStatus: "connected",
        lastCheckedAt: now,
        lastMessage: `Last device push ${now.slice(11, 19)} UTC · accepted ${accepted}${
          unmatched ? `, unmatched ${unmatched}` : ""
        }.`,
      },
    },
  });

  return { accepted, unmatched, samples };
}

/** Plain-text OK responses expected by ZKTeco firmware */
export function admsOk(extra = ""): Response {
  const text = extra ? `OK\n${extra}` : "OK";
  return new Response(text, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
