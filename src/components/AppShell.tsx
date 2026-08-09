"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Wallet,
  FileSpreadsheet,
  BarChart3,
  Settings,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Building2,
  CalendarDays,
  Palmtree,
  Clock3,
  Timer,
  IdCard,
  LineChart,
  UserCircle,
  Bell,
  Fingerprint,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/ess", label: "ESS / Me", icon: UserCircle },
    ],
  },
  {
    label: "People & time",
    items: [
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/masters", label: "Org masters", icon: Building2 },
      { href: "/id-cards", label: "ID cards", icon: IdCard },
      { href: "/attendance", label: "Attendance", icon: FileSpreadsheet },
      { href: "/attendance/import", label: "Import attendance", icon: Upload },
      { href: "/attendance/daily", label: "Daily punches", icon: Fingerprint },
      { href: "/roster", label: "Shift & roster", icon: Clock3 },
      { href: "/leave", label: "Leave", icon: Palmtree },
      { href: "/holidays", label: "Holidays", icon: CalendarDays },
      { href: "/overtime", label: "Overtime", icon: Timer },
    ],
  },
  {
    label: "Compensation",
    items: [
      { href: "/payroll", label: "Payroll", icon: Wallet },
      { href: "/performance", label: "Performance", icon: LineChart },
      { href: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/security", label: "Alerts & security", icon: Bell },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

interface User {
  email: string;
  name: string;
  role: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [headcount, setHeadcount] = useState("202");
  const [unread, setUnread] = useState(0);

  const isLogin = pathname === "/login";

  useEffect(() => {
    if (isLogin) return;
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d) setUser(d.user);
      });
    return () => {
      cancelled = true;
    };
  }, [isLogin]);

  useEffect(() => {
    if (isLogin) return;
    let cancelled = false;
    // Lightweight counts when entering the app (not on every route change)
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        if (d.employees) setHeadcount(String(d.employees));
        setUnread(d.unread || 0);
      });
    return () => {
      cancelled = true;
    };
  }, [isLogin]);

  if (isLogin) {
    return <>{children}</>;
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "AD";

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand-block">
          <div className="brand-logo-wrap">
            <Image
              src="/logo-256.png"
              alt="Jhonstitch Knitting & Dyeing"
              width={44}
              height={44}
              className="brand-logo"
              priority
            />
          </div>
          <div>
            <p className="brand-name">Jhonstitch</p>
            <p className="brand-sub">HRM Suite</p>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <nav className="nav-list" aria-label="Main">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              <p className="nav-group-label">{group.label}</p>
              {group.items.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : item.href === "/attendance"
                      ? pathname === "/attendance"
                      : pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-link ${active ? "active" : ""}`}
                    onClick={() => setOpen(false)}
                  >
                    <span className="nav-icon-wrap">
                      <Icon size={18} strokeWidth={1.75} />
                    </span>
                    <span>{item.label}</span>
                    {item.href === "/security" && unread > 0 && (
                      <span className="badge badge-gold" style={{ marginLeft: "auto", fontSize: 10 }}>
                        {unread}
                      </span>
                    )}
                    {active && unread === 0 && <span className="nav-active-dot" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-brand">
            <Image
              src="/logo-256.png"
              alt=""
              width={36}
              height={36}
              className="sidebar-footer-logo"
            />
            <div>
              <p className="mill-chip">Knitting & Dyeing</p>
              <p className="mill-loc">Khadun · Rupshi · Narayanganj</p>
            </div>
          </div>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="menu-btn"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={22} strokeWidth={1.75} />
          </button>
          <div className="topbar-brand">
            <Image
              src="/logo-256.png"
              alt="Jhonstitch"
              width={34}
              height={34}
              className="topbar-logo"
            />
            <div className="topbar-title">
              <span className="topbar-eyebrow">Jhonstitch HRM</span>
              <strong>People & Pay</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="topbar-pill">
              <span className="topbar-pill-dot" />
              {headcount} people · Live
            </div>

            <div className="user-menu">
              <button
                type="button"
                className="user-menu-btn"
                onClick={() => setUserOpen((v) => !v)}
                aria-expanded={userOpen}
              >
                <span className="user-avatar">{initials}</span>
                <span className="user-info">
                  <strong>{user?.name || "Admin"}</strong>
                  <small>{user?.email || "admin@gmail.com"}</small>
                </span>
                <ChevronDown size={16} className={userOpen ? "rotated" : ""} />
              </button>
              {userOpen && (
                <>
                  <button
                    type="button"
                    className="user-menu-backdrop"
                    onClick={() => setUserOpen(false)}
                    aria-label="Close menu"
                  />
                  <div className="user-dropdown">
                    <button type="button" className="user-dropdown-item" onClick={logout}>
                      <LogOut size={16} />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
