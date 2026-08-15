"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, X, Wifi, WifiOff, Save, RefreshCw } from "lucide-react";
import type { AttendancePunch, Employee } from "@/lib/types";
import { formatDate } from "@/lib/format";
import type { ZktecoConfig, ZktecoConnStatus } from "@/lib/zkteco";
import { readResponseJson } from "@/lib/read-json";

type ZktecoView = {
  status: ZktecoConnStatus;
  statusLabel: string;
  statusColor: string;
  statusTone: string;
  message: string;
  lastCheckedAt?: string;
};

type UnmatchedPunch = {
  id: string;
  pin: string;
  dateTime: string;
  sn: string;
  createdAt: string;
};

type ZktecoOptions = {
  deviceModels: { value: string; label: string }[];
  connectionModes: { value: string; label: string; hint: string }[];
};

const emptyForm: ZktecoConfig = {
  enabled: false,
  connectionMode: "adms",
  deviceModel: "",
  deviceIp: "",
  devicePort: 4370,
  deviceSerial: "",
  commKey: "",
  apiBaseUrl: "",
  apiKey: "",
  apiUsername: "",
  apiPassword: "",
  lastStatus: "not_configured",
};

export default function DailyAttendancePage() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [punches, setPunches] = useState<AttendancePunch[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [zkView, setZkView] = useState<ZktecoView | null>(null);
  const [zkForm, setZkForm] = useState<ZktecoConfig>(emptyForm);
  const [zkOptions, setZkOptions] = useState<ZktecoOptions>({
    deviceModels: [],
    connectionModes: [],
  });
  const [zkBusy, setZkBusy] = useState(false);
  const [zkMsg, setZkMsg] = useState("");
  const [loadError, setLoadError] = useState("");
  const [unmatched, setUnmatched] = useState<UnmatchedPunch[]>([]);
  const [pinMap, setPinMap] = useState<Record<string, string>>({});
  const [configOpen, setConfigOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: "",
    date: today,
    checkIn: "08:00",
    checkOut: "20:00",
  });

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const [pRes, eRes, zRes] = await Promise.all([
        fetch(`/api/attendance/daily?from=${from}&to=${to}`),
        fetch("/api/employees"),
        fetch("/api/zkteco"),
      ]);
      const pData = await readResponseJson<{
        punches?: AttendancePunch[];
        zkteco?: ZktecoView;
        error?: string;
      }>(pRes);
      const eData = await readResponseJson<{
        employees?: Employee[];
        error?: string;
      }>(eRes);
      const zData = await readResponseJson<{
        config?: ZktecoConfig;
        view?: ZktecoView;
        options?: ZktecoOptions;
        unmatched?: UnmatchedPunch[];
        error?: string;
      }>(zRes);
      if (!pRes.ok || !eRes.ok || !zRes.ok) {
        setLoadError(
          pData.error || eData.error || zData.error || "Failed to load attendance"
        );
      }
      setPunches(pData.punches || []);
      setZkView(pData.zkteco || zData.view || null);
      setUnmatched(zData.unmatched || []);
      setEmployees(
        (eData.employees || []).filter((e: Employee) => e.status === "active")
      );
      if (zData.config) setZkForm(zData.config);
      if (zData.options) {
        setZkOptions({
          deviceModels: zData.options.deviceModels || [],
          connectionModes: zData.options.connectionModes || [],
        });
      }
    } catch (err) {
      setPunches([]);
      setLoadError(err instanceof Error ? err.message : "Failed to load attendance");
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  async function savePunch(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/attendance/daily", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setModalOpen(false);
    load();
  }

  async function saveZkteco() {
    setZkBusy(true);
    setZkMsg("");
    try {
      const res = await fetch("/api/zkteco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", config: zkForm }),
      });
      const data = await readResponseJson<{
        error?: string;
        config?: ZktecoConfig;
        view?: ZktecoView;
      }>(res);
      if (!res.ok) {
        setZkMsg(data.error || "Save failed");
        return;
      }
      if (data.config) setZkForm(data.config);
      if (data.view) setZkView(data.view);
      setZkMsg("ZKTeco settings saved.");
    } catch (err) {
      setZkMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setZkBusy(false);
    }
  }

  async function testZkteco() {
    setZkBusy(true);
    setZkMsg("");
    setZkView((v) =>
      v
        ? {
            ...v,
            status: "testing",
            statusLabel: "Testing…",
            statusColor: "#f59e0b",
            statusTone: "warn",
            message: "Checking device / API…",
          }
        : v
    );
    try {
      const res = await fetch("/api/zkteco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", config: zkForm }),
      });
      const data = await readResponseJson<{
        config?: ZktecoConfig;
        view?: ZktecoView;
      }>(res);
      if (data.config) setZkForm(data.config);
      if (data.view) setZkView(data.view);
      setZkMsg(data.view?.message || data.config?.lastMessage || "");
    } catch (err) {
      setZkMsg(err instanceof Error ? err.message : "Test failed");
    } finally {
      setZkBusy(false);
    }
  }

  async function mapUnmatchedPin(pin: string) {
    const employeeId = pinMap[pin] || employees[0]?.id;
    if (!employeeId) {
      setZkMsg("Select an employee for this device PIN");
      return;
    }
    setZkBusy(true);
    setZkMsg("");
    try {
      const res = await fetch("/api/zkteco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "map-pin", pin, employeeId }),
      });
      const data = await readResponseJson<{
        error?: string;
        accepted?: number;
        unmatched?: UnmatchedPunch[];
        view?: ZktecoView;
      }>(res);
      if (!res.ok) {
        setZkMsg(data.error || "Could not map PIN");
        return;
      }
      setUnmatched(data.unmatched || []);
      if (data.view) setZkView(data.view);
      setZkMsg(
        `Linked device PIN ${pin} — ${data.accepted || 0} punch(es) added to daily attendance.`
      );
      await load();
    } catch (err) {
      setZkMsg(err instanceof Error ? err.message : "Could not map PIN");
    } finally {
      setZkBusy(false);
    }
  }

  function empName(id: string) {
    return employees.find((e) => e.id === id)?.name || id;
  }

  const modeHint =
    zkOptions.connectionModes.find((m) => m.value === zkForm.connectionMode)?.hint || "";

  return (
    <div>
      <div className="page-head">
        <div>
          <p>Daily punches</p>
          <h1>Daily attendance</h1>
          <p>
            Additive check-in/out with late/early/absent detection. Monthly Excel attendance
            sheet for payroll is unchanged —{" "}
            <Link href="/attendance" style={{ color: "var(--cyan, #0096d6)" }}>
              open monthly sheet
            </Link>
            {" · "}
            <Link href="/attendance/import" style={{ color: "var(--cyan, #0096d6)" }}>
              import device Excel
            </Link>
            .
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setForm({
              employeeId: employees[0]?.id || "",
              date: today,
              checkIn: "08:00",
              checkOut: "20:00",
            });
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> Record punch
        </button>
      </div>

      {loadError && (
        <p className="error" role="alert" style={{ marginBottom: 16 }}>
          {loadError}
        </p>
      )}

      {zkView && (
        <div className={`zk-status-bar zk-tone-${zkView.statusTone}`}>
          <div className="zk-status-main">
            <span
              className="zk-status-dot"
              style={{ background: zkView.statusColor }}
              aria-hidden
            />
            <div>
              <div className="zk-status-title">
                {zkView.status === "connected" || zkView.status === "configured" ? (
                  <Wifi size={16} />
                ) : (
                  <WifiOff size={16} />
                )}
                <strong>ZKTeco</strong>
                <span
                  className="zk-status-pill"
                  style={{
                    color: zkView.statusColor,
                    borderColor: zkView.statusColor,
                  }}
                >
                  {zkView.statusLabel}
                </span>
              </div>
              <p className="zk-status-msg">{zkView.message}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setConfigOpen((o) => !o)}
          >
            {configOpen ? "Hide options" : "Device / API options"}
          </button>
        </div>
      )}

      {unmatched.length > 0 && (
        <section
          className="panel"
          style={{ marginBottom: "1rem", borderColor: "rgba(245,158,11,0.45)" }}
        >
          <div className="panel-head">
            <h2>Unmatched device PINs ({unmatched.length})</h2>
          </div>
          <div className="panel-body">
            <p style={{ marginTop: 0, color: "var(--ink-soft)", fontSize: "0.9rem" }}>
              The device sent these punches but the PIN is not any employee Card No, so they
              were not added to the table. Link each PIN to the correct person.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Device PIN</th>
                    <th>Punch time</th>
                    <th>Employee</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {unmatched.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.pin}</strong>
                      </td>
                      <td>{u.dateTime}</td>
                      <td>
                        <select
                          value={pinMap[u.pin] || ""}
                          onChange={(e) =>
                            setPinMap((m) => ({ ...m, [u.pin]: e.target.value }))
                          }
                        >
                          <option value="">Select employee…</option>
                          {employees.map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.name} · card {e.cardNo}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={zkBusy || !pinMap[u.pin]}
                          onClick={() => mapUnmatchedPin(u.pin)}
                        >
                          Link PIN
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {zkMsg && (
        <p style={{ margin: "0 0 1rem", color: "var(--ink-soft)" }}>{zkMsg}</p>
      )}

      {configOpen && (
        <section className="panel" style={{ marginBottom: "1rem" }}>
          <div className="panel-head">
            <h2>ZKTeco biometric sync</h2>
          </div>
          <div className="panel-body">
            <p style={{ marginTop: 0, color: "var(--ink-soft)", fontSize: "0.9rem" }}>
              Choose how the fingerprint / face device talks to HR. Fill model + credentials,
              save, then test connection — status colour updates live.
            </p>

            {zkForm.connectionMode === "adms" && (
              <div
                className="alert"
                style={{
                  background: "rgba(34,197,94,0.08)",
                  borderColor: "rgba(34,197,94,0.28)",
                }}
              >
                <strong>ADMS device setup (VPS)</strong>
                <ol style={{ margin: "0.45rem 0 0", paddingLeft: "1.2rem", lineHeight: 1.5 }}>
                  <li>
                    Device menu → Cloud / ADMS → Server URL ={" "}
                    <code style={{ fontWeight: 700 }}>
                      {typeof window !== "undefined"
                        ? window.location.origin
                        : "https://johnstich.dawatit.online"}
                    </code>{" "}
                    only (no path — device adds <code>/iclock/cdata</code>)
                  </li>
                  <li>
                    <strong>Do not use a GitHub URL.</strong> github.com cannot receive
                    fingerprint punches. Use the live site{" "}
                    <code>https://johnstich.dawatit.online</code>
                  </li>
                  <li>
                    Serial Number = physical device SN on the back label —{" "}
                    <em>not</em> an email
                  </li>
                  <li>
                    Each user PIN on the device must equal employee <strong>Card No</strong>{" "}
                    in HR. If PIN is different, map it in the unmatched list below.
                  </li>
                  <li>
                    Device IP <code>192.168.x.x</code> is factory LAN — the VPS cannot pull
                    it. Only ADMS push works.
                  </li>
                  <li>
                    Old punches stored on the device before ADMS was online are not
                    auto-sent. Import USB Excel from{" "}
                    <Link href="/attendance/import">Import attendance</Link>, or punch again.
                  </li>
                  <li>
                    Check-out / work minutes fill in after the <strong>second</strong> punch
                    the same day.
                  </li>
                </ol>
                <p style={{ margin: "0.5rem 0 0", fontSize: "0.85rem" }}>
                  Test endpoint:{" "}
                  <a
                    href="/iclock/test"
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontWeight: 700 }}
                  >
                    /iclock/test
                  </a>{" "}
                  → should say OK
                </p>
              </div>
            )}

            <label className="zk-toggle">
              <input
                type="checkbox"
                checked={zkForm.enabled}
                onChange={(e) => setZkForm({ ...zkForm, enabled: e.target.checked })}
              />
              Enable auto attendance sync
            </label>

            <div className="form-grid" style={{ marginTop: "1rem" }}>
              <div className="field">
                <label>Connection mode</label>
                <select
                  value={zkForm.connectionMode}
                  onChange={(e) =>
                    setZkForm({
                      ...zkForm,
                      connectionMode: e.target.value as ZktecoConfig["connectionMode"],
                    })
                  }
                >
                  {zkOptions.connectionModes.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {modeHint && (
                  <small style={{ color: "var(--ink-soft)", display: "block", marginTop: 4 }}>
                    {modeHint}
                  </small>
                )}
              </div>

              <div className="field">
                <label>Device model</label>
                <select
                  value={zkForm.deviceModel}
                  onChange={(e) => setZkForm({ ...zkForm, deviceModel: e.target.value })}
                >
                  {zkOptions.deviceModels.map((m) => (
                    <option key={m.value || "blank"} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {(zkForm.connectionMode === "pull" || zkForm.connectionMode === "adms") && (
                <>
                  <div className="field">
                    <label>Device IP</label>
                    <input
                      placeholder="192.168.1.201"
                      value={zkForm.deviceIp}
                      onChange={(e) => setZkForm({ ...zkForm, deviceIp: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Port</label>
                    <input
                      type="number"
                      value={zkForm.devicePort}
                      onChange={(e) =>
                        setZkForm({ ...zkForm, devicePort: Number(e.target.value) || 4370 })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Device serial (SN)</label>
                    <input
                      placeholder="Real SN from device sticker (not email)"
                      value={zkForm.deviceSerial}
                      onChange={(e) => setZkForm({ ...zkForm, deviceSerial: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Comm key</label>
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder="Device communication key"
                      value={zkForm.commKey}
                      onChange={(e) => setZkForm({ ...zkForm, commKey: e.target.value })}
                    />
                  </div>
                </>
              )}

              {zkForm.connectionMode === "biotime" && (
                <>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label>API base URL</label>
                    <input
                      placeholder="https://biotime.example.com"
                      value={zkForm.apiBaseUrl}
                      onChange={(e) => setZkForm({ ...zkForm, apiBaseUrl: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>API key</label>
                    <input
                      type="password"
                      autoComplete="off"
                      value={zkForm.apiKey}
                      onChange={(e) => setZkForm({ ...zkForm, apiKey: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>API username</label>
                    <input
                      value={zkForm.apiUsername}
                      onChange={(e) => setZkForm({ ...zkForm, apiUsername: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>API password</label>
                    <input
                      type="password"
                      autoComplete="off"
                      value={zkForm.apiPassword}
                      onChange={(e) => setZkForm({ ...zkForm, apiPassword: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginTop: "1.1rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={zkBusy}
                onClick={saveZkteco}
              >
                <Save size={16} /> Save credentials
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={zkBusy}
                onClick={testZkteco}
              >
                <RefreshCw size={16} /> Test connection
              </button>
            </div>
            {zkMsg && <p className="zk-inline-msg">{zkMsg}</p>}
          </div>
        </section>
      )}

      <div className="toolbar">
        <div className="field">
          <label>From</label>
          <input type="date" className="select-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label>To</label>
          <input type="date" className="select-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>In</th>
                <th>Out</th>
                <th>Status</th>
                <th className="num">Late (min)</th>
                <th className="num">Work (min)</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {punches.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.date)}</td>
                  <td>
                    <strong>{empName(p.employeeId)}</strong>
                  </td>
                  <td>{p.checkIn || "—"}</td>
                  <td>{p.checkOut || "—"}</td>
                  <td>
                    <span
                      className={`badge ${
                        p.status === "present"
                          ? "badge-success"
                          : p.status === "late"
                            ? "badge-gold"
                            : "badge-muted"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="num">{p.lateMinutes}</td>
                  <td className="num">{p.workMinutes}</td>
                  <td>{p.source}</td>
                </tr>
              ))}
              {!punches.length && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state">No daily punches in range.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <div className="modal" role="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Record punch</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={savePunch}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="field">
                    <label>Employee</label>
                    <select
                      required
                      value={form.employeeId}
                      onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    >
                      {employees.slice(0, 100).map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Date</label>
                    <input
                      type="date"
                      required
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Check-in (HH:mm)</label>
                    <input
                      value={form.checkIn}
                      onChange={(e) => setForm({ ...form, checkIn: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Check-out (HH:mm)</label>
                    <input
                      value={form.checkOut}
                      onChange={(e) => setForm({ ...form, checkOut: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
