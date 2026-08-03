# John Stitch HRM — Phase 1 Audit (2026-08-04)

## Cross-repo connection

```
hr-payroll-mobile (Expo)
    │  HTTPS + Bearer JWT
    ▼
hr-payroll (Next.js API on Vercel)
    │  MONGODB_URI
    ▼
MongoDB Atlas (single central DB: johnstich_hr)
```

Mobile is an **admin read-only companion**, not ESS. Same Mongo via web API.

## Module status (web `hr-payroll`) — verified 2026-08-04 follow-up

`npx tsc --noEmit` clean · nav routes in `AppShell` · smoke: login + holidays/leave/roster/OT/performance/ess/security/daily attendance APIs → 200 · local `http://localhost:3000`

| Module | Status | Action |
|--------|--------|--------|
| 1. Employee Management | Yes (extended) | ✅ `/employees` + `/masters` (dept / designation) · Officer·Labour |
| 2. Employee ID Card | Yes | ✅ `/id-cards` (client-side; no dedicated API) |
| 3. Attendance Management | Partial+ | ✅ `/attendance` monthly + `/attendance/daily` + ZKTeco config UI (`/api/zkteco`) |
| 4. Shift & Roster | Yes | ✅ `/roster` + `/api/roster` |
| 5. Leave Management | Yes | ✅ `/leave` + `/api/leave` (payroll paid-days still via attendance sheet) |
| 6. Holiday Management | Yes | ✅ `/holidays` + `/api/holidays` |
| 7. Overtime Management | Yes (extended) | ✅ `/overtime` + `/api/overtime` · payroll OT hours unchanged |
| 8. Payroll Management | Yes | ✅ Light polish (earnings/deductions clarity) |
| 9. Performance Management | Yes | ✅ `/performance` + `/api/performance` |
| 10. Self Service ESS | Yes (web) | ✅ `/ess` + `/api/ess` |
| 11. Reports & Analytics | Yes (extended) | ✅ Leave/OT/dept stats + payroll |
| 12. Notifications & Alerts | Yes (scaffolding) | ✅ `/security` + `/api/security` · audit + roles list |

## Cross-cutting

| Item | Status |
|------|--------|
| Central MongoDB | ✅ Yes |
| Auth (demo admin + JWT) | Partial — RBAC roles listed, not enforced |
| ZKTeco | Config UI + status colours; live punch sync after device credentials |
| Audit trail | ✅ Basic CUD log |
| Backup | ❌ Seed wipe only |
| Email/SMS/Bank | ❌ Bank Excel export only |

## Confirm later

1. ESS on **web** is started (`/ess`); mobile ESS still optional.
2. ZKTeco live punch webhook / BioTime token exchange once factory device model is confirmed.
