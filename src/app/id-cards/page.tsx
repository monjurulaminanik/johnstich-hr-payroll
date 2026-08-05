"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Printer, Search } from "lucide-react";
import type { Employee } from "@/lib/types";
import { formatDate } from "@/lib/format";

function qrUrl(text: string) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(text)}`;
}

export default function IdCardsPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Employee | null>(null);
  const [company, setCompany] = useState("JHONSTITCH KNITTING & DYEING");
  const printRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const [eRes, sRes] = await Promise.all([
      fetch("/api/employees"),
      fetch("/api/settings"),
    ]);
    const eData = await eRes.json();
    const sData = await sRes.json();
    const list = (eData.employees || []).filter((e: Employee) => e.status === "active");
    setEmployees(list);
    setCompany(sData.company?.name || company);
    setSelected((prev) => {
      if (prev) {
        const refreshed = list.find((e: Employee) => e.id === prev.id);
        return refreshed || list[0] || null;
      }
      return list[0] || null;
    });
  }, [company]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    if (!s) return employees.slice(0, 80);
    return employees
      .filter(
        (e) =>
          e.name.toLowerCase().includes(s) ||
          e.cardNo.includes(s) ||
          e.designation.toLowerCase().includes(s)
      )
      .slice(0, 80);
  }, [employees, q]);

  const payload = selected
    ? JSON.stringify({
        id: selected.id,
        cardNo: selected.cardNo,
        name: selected.name,
        company: "Jhonstitch",
      })
    : "";

  function printCard() {
    if (!selected || !printRef.current) return;
    const html = printRef.current.innerHTML;
    const w = window.open("", "_blank", "noopener,noreferrer,width=480,height=720");
    if (!w) {
      window.print();
      return;
    }
    w.document.write(`<!DOCTYPE html><html><head><title>ID Card — ${selected.name}</title>
      <style>
        @page { size: auto; margin: 8mm; }
        body { margin: 0; font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; background: #fff; }
        img { max-width: 100%; }
      </style></head><body>${html}
      <script>window.onload=function(){setTimeout(function(){window.print();},250)}</script>
      </body></html>`);
    w.document.close();
  }

  return (
    <div className="id-cards-page">
      <div className="page-head no-print">
        <div>
          <p>Identity</p>
          <h1>Employee ID card</h1>
          <p>Photo syncs from Employee module. Use Print / PDF for a clean card printout.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={printCard}
          disabled={!selected}
        >
          <Printer size={16} /> Print / PDF
        </button>
      </div>

      <div className="toolbar no-print">
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <label>Search</label>
          <div style={{ position: "relative" }}>
            <Search
              size={16}
              style={{ position: "absolute", left: 12, top: 13, color: "#6b828c" }}
            />
            <input
              className="search-input"
              style={{ maxWidth: "100%", paddingLeft: 36 }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name or card…"
            />
          </div>
        </div>
      </div>

      <div
        className="no-print"
        style={{ display: "grid", gridTemplateColumns: "minmax(220px, 280px) 1fr", gap: "1rem" }}
      >
        <section className="panel" style={{ maxHeight: 520, overflow: "auto" }}>
          <div className="panel-head">
            <h2>Employees</h2>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: "0.5rem" }}>
            {filtered.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{
                    width: "100%",
                    justifyContent: "flex-start",
                    background: selected?.id === e.id ? "rgba(0,150,214,0.12)" : undefined,
                  }}
                  onClick={() => setSelected(e)}
                >
                  <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    {e.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={e.photoUrl}
                        alt=""
                        width={32}
                        height={40}
                        style={{ objectFit: "cover", borderRadius: 4 }}
                      />
                    ) : (
                      <span
                        style={{
                          width: 32,
                          height: 40,
                          borderRadius: 4,
                          background: "#e8eef1",
                          display: "inline-block",
                        }}
                      />
                    )}
                    <span>
                      <strong>{e.name}</strong>
                      <div style={{ fontSize: "0.72rem", color: "#6b828c" }}>
                        {e.cardNo} · {e.designation}
                      </div>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <div className="id-card-preview">
          <div ref={printRef}>
            {selected && (
              <div
                className="id-card"
                style={{
                  width: 340,
                  minHeight: 210,
                  margin: "0 auto",
                  borderRadius: 12,
                  overflow: "hidden",
                  background: "linear-gradient(135deg, #0b1f2a 0%, #123447 55%, #0096d6 160%)",
                  color: "#fff",
                  boxShadow: "0 12px 40px rgba(11,31,42,0.35)",
                  fontFamily: "var(--font-sans, 'Source Sans 3', sans-serif)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 14px",
                    background: "rgba(196,30,90,0.92)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-256.png" alt="" width={36} height={36} style={{ borderRadius: 6 }} />
                  <div>
                    <div
                      style={{
                        fontFamily: "var(--font-display, Sora, sans-serif)",
                        fontWeight: 700,
                        fontSize: 13,
                      }}
                    >
                      Jhonstitch
                    </div>
                    <div style={{ fontSize: 10, opacity: 0.9 }}>Knitting &amp; Dyeing · Employee ID</div>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "88px 1fr 72px", gap: 12, padding: 14 }}>
                  <div
                    style={{
                      width: 88,
                      height: 110,
                      borderRadius: 8,
                      background: "rgba(255,255,255,0.12)",
                      border: "1px dashed rgba(255,255,255,0.35)",
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      textAlign: "center",
                    }}
                  >
                    {selected.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selected.photoUrl}
                        alt={selected.name}
                        width={88}
                        height={110}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <span style={{ padding: 6 }}>No photo — upload in Employees</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                    <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{selected.name}</div>
                    <div>{selected.designation}</div>
                    <div style={{ opacity: 0.85 }}>{selected.departmentName || selected.section}</div>
                    <div style={{ marginTop: 8 }}>
                      Card <strong>{selected.cardNo || "—"}</strong>
                    </div>
                    <div>
                      {selected.category === "officer" ? "Officer" : "Labour"} · Joined{" "}
                      {formatDate(selected.joiningDate)}
                    </div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrUrl(payload)}
                      alt="QR"
                      width={72}
                      height={72}
                      style={{ background: "#fff", borderRadius: 6, padding: 4 }}
                    />
                    <div style={{ fontSize: 9, marginTop: 4, opacity: 0.8 }}>Scan ID</div>
                  </div>
                </div>
                <div
                  style={{
                    padding: "8px 14px",
                    fontSize: 9,
                    opacity: 0.75,
                    borderTop: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  {company}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
