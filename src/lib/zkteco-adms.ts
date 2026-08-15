import type { AttendancePunch, Employee } from "./types";
import { getAppMeta, listEmployees, updateMeta, upsertEmployee } from "./store";
import { collections } from "./mongo";
import { mergeZktecoConfig } from "./zkteco";
import { writeAudit } from "./hrm-store";
import {
  matchEmployeeByPin,
  parseAttLogBody,
  type AdmsAttLine,
} from "./zkteco-attlog";

export type { AdmsAttLine };
export { parseAttLogBody, matchEmployeeByPin };

export type UnmatchedPunch = {
  id: string;
  pin: string;
  dateTime: string;
  sn: string;
  createdAt: string;
};

function hhmm(dt: string): string {
  const m = dt.match(/\s(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

function dateOnly(dt: string): string {
  return dt.slice(0, 10);
}

async function unmatchedCol() {
  const c = await collections();
  return c.zktecoUnmatched;
}

export async function listUnmatchedPunches(limit = 80): Promise<UnmatchedPunch[]> {
  const col = await unmatchedCol();
  const docs = await col
    .find({ resolved: { $ne: true } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return docs.map((d) => ({
    id: d._id,
    pin: d.pin,
    dateTime: d.dateTime,
    sn: d.sn,
    createdAt: d.createdAt,
  }));
}

async function saveUnmatched(sn: string, line: AdmsAttLine) {
  const col = await unmatchedCol();
  const id = `${line.pin}::${line.dateTime}`;
  const now = new Date().toISOString();
  await col.updateOne(
    { _id: id },
    {
      $set: {
        pin: line.pin,
        dateTime: line.dateTime,
        sn: sn || "",
        createdAt: now,
        resolved: false,
      },
    },
    { upsert: true }
  );
}

async function clearUnmatched(pin: string, dateTime?: string) {
  const col = await unmatchedCol();
  if (dateTime) {
    await col.deleteOne({ _id: `${pin}::${dateTime}` });
    return;
  }
  await col.deleteMany({ pin });
}

/**
 * Ingest ATTLOG lines into daily punches (source=zkteco).
 * Same-day: earliest = checkIn, latest = checkOut.
 */
export async function ingestAdmsAttLog(
  sn: string,
  body: string
): Promise<{ accepted: number; unmatched: number; parsed: number; samples: string[] }> {
  const lines = parseAttLogBody(body);
  if (!lines.length) {
    const meta = await getAppMeta();
    const cfg = mergeZktecoConfig(meta.settings.zkteco);
    await updateMeta({
      settings: {
        ...meta.settings,
        zkteco: {
          ...cfg,
          lastStatus: "connected",
          lastCheckedAt: new Date().toISOString(),
          lastMessage: `Device push ${sn || "?"} — 0 ATTLOG rows parsed (${body.length} bytes).`,
        },
      },
    });
    return { accepted: 0, unmatched: 0, parsed: 0, samples: [] };
  }

  const meta = await getAppMeta();
  const cfg = mergeZktecoConfig(meta.settings.zkteco);
  if (cfg.enabled && cfg.deviceSerial) {
    const configured = cfg.deviceSerial.trim().toLowerCase();
    if (sn && configured && sn.trim().toLowerCase() !== configured) {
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
    }
  }

  const employees = await listEmployees(true);
  const c = await collections();
  const now = new Date().toISOString();
  let accepted = 0;
  let unmatched = 0;
  const samples: string[] = [];

  const groups = new Map<string, AdmsAttLine[]>();
  for (const line of lines) {
    const emp = matchEmployeeByPin(line.pin, employees);
    if (!emp) {
      unmatched++;
      await saveUnmatched(sn, line);
      if (samples.length < 10) samples.push(`PIN ${line.pin} @ ${line.dateTime}`);
      continue;
    }
    await clearUnmatched(line.pin, line.dateTime);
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
    const lateMinutes = Math.max(0, inMin - (8 * 60 + 30));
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
      { ...punch, _id: key, updatedAt: now } as AttendancePunch & {
        _id: string;
        updatedAt: string;
      },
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
  const sampleNote = samples.length ? ` · ${samples[0]}` : "";
  await updateMeta({
    settings: {
      ...fresh.settings,
      zkteco: {
        ...z,
        enabled: true,
        lastStatus: "connected",
        lastCheckedAt: now,
        lastMessage: `Last device push ${now.slice(11, 19)} UTC · accepted ${accepted}${
          unmatched ? `, unmatched ${unmatched}${sampleNote}` : ""
        }.`,
      },
    },
  });

  return { accepted, unmatched, parsed: lines.length, samples };
}

/** Save device PIN on an employee, then replay stored unmatched punches for that PIN. */
export async function mapDevicePinToEmployee(
  pin: string,
  employeeId: string
): Promise<{ accepted: number; unmatched: number }> {
  const employees = await listEmployees(true);
  const emp = employees.find((e) => e.id === employeeId);
  if (!emp) throw new Error("Employee not found");

  const next: Employee = { ...emp, biometricPin: String(pin).trim() };
  await upsertEmployee(next);

  const col = await unmatchedCol();
  const pending = await col
    .find({ pin: String(pin).trim(), resolved: { $ne: true } })
    .toArray();
  if (!pending.length) {
    return { accepted: 0, unmatched: 0 };
  }

  const body = pending
    .map((d) => `${d.pin}\t${d.dateTime}\t0\t1`)
    .join("\n");
  const sn = pending[0]?.sn || "";
  const result = await ingestAdmsAttLog(sn, body);
  if (result.unmatched === 0) {
    await col.deleteMany({ pin: String(pin).trim() });
  }
  return { accepted: result.accepted, unmatched: result.unmatched };
}

/** Plain-text OK responses expected by ZKTeco firmware */
export function admsOk(extra = ""): Response {
  const text = extra ? `OK\n${extra}` : "OK";
  return new Response(text, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
