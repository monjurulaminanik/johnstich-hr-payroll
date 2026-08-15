import type { Employee } from "./types";

export type AdmsAttLine = {
  pin: string;
  dateTime: string; // YYYY-MM-DD HH:mm:ss
  status: number;
  verify: number;
};

export function normalizeDevicePin(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return String(raw || "").trim();
  return digits.replace(/^0+/, "") || "0";
}

function padDateTime(dateTime: string): string | null {
  const m = dateTime
    .replace("T", " ")
    .match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return `${m[1]} ${m[2].padStart(2, "0")}:${m[3]}${m[4] ? `:${m[4]}` : ":00"}`;
}

function kvMap(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of line.split(/[\t;,]+/)) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim().toLowerCase().replace(/[\s_]/g, "");
    out[key] = part.slice(eq + 1).trim();
  }
  return out;
}

function lineFromParts(parts: string[]): AdmsAttLine | null {
  if (parts.length < 2) return null;
  const pin = String(parts[0] || "").trim();
  let dateTime = "";
  let status = 0;
  let verify = 1;
  if (parts.length >= 3 && /\d{4}-\d{2}-\d{2}/.test(parts[1])) {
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
    return null;
  }
  const normalized = padDateTime(dateTime);
  if (!pin || !normalized) return null;
  return { pin, dateTime: normalized, status, verify };
}

/** Parse ZKTeco ATTLOG body (tab, space, PIN= key-value, or XML-ish rows). */
export function parseAttLogBody(body: string): AdmsAttLine[] {
  const text = String(body || "").replace(/^\uFEFF/, "");
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: AdmsAttLine[] = [];
  const seen = new Set<string>();

  const push = (row: AdmsAttLine | null) => {
    if (!row) return;
    const key = `${row.pin}::${row.dateTime}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(row);
  };

  for (const line of lines) {
    if (/^(OK|GET OPTION|ATTLOGStamp|OPERLOGStamp)/i.test(line)) continue;

    if (/=/.test(line) && /pin|userid|enrollnumber/i.test(line)) {
      const kv = kvMap(line);
      const pin = kv.pin || kv.userid || kv.enrollnumber || kv.userpin || kv.badgenumber || "";
      const dateTime =
        kv.datetime || kv.time || kv.timestamp || kv.checktime || kv.punchtime || "";
      const normalized = padDateTime(dateTime);
      if (pin && normalized) {
        push({
          pin: pin.trim(),
          dateTime: normalized,
          status: Number(kv.status ?? kv.inoutline ?? 0) || 0,
          verify: Number(kv.verify ?? kv.verifymode ?? 1) || 1,
        });
        continue;
      }
    }

    const xmlPin = line.match(/<(?:PIN|pin|UserId|userid)>([^<]+)<\//i);
    const xmlTime = line.match(
      /<(?:DateTime|datetime|Time)>([^<]+)<\//i
    );
    if (xmlPin && xmlTime) {
      const normalized = padDateTime(xmlTime[1]);
      if (normalized) {
        push({ pin: xmlPin[1].trim(), dateTime: normalized, status: 0, verify: 1 });
        continue;
      }
    }

    const parts = line.includes("\t") ? line.split("\t") : line.split(/\s+/);
    push(lineFromParts(parts));
  }

  return out;
}

export function matchEmployeeByPin(
  pin: string,
  employees: Employee[]
): Employee | undefined {
  const p = normalizeDevicePin(pin);
  if (!p) return undefined;

  const exact = employees.filter((e) => {
    const card = normalizeDevicePin(e.cardNo);
    const bio = normalizeDevicePin(e.biometricPin || "");
    return card === p || bio === p || e.id === pin || e.cardNo === pin;
  });
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    return exact.find((e) => e.status === "active") || exact[0];
  }

  // Unique suffix/prefix only when PIN is long enough to avoid collisions (1031 vs 31).
  if (p.length >= 4) {
    const fuzzy = employees.filter((e) => {
      const card = normalizeDevicePin(e.cardNo);
      const bio = normalizeDevicePin(e.biometricPin || "");
      if (!card && !bio) return false;
      return (
        (card && (card.endsWith(p) || p.endsWith(card))) ||
        (bio && (bio.endsWith(p) || p.endsWith(bio)))
      );
    });
    if (fuzzy.length === 1) return fuzzy[0];
  }

  return undefined;
}
