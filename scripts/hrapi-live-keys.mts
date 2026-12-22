// @ts-nocheck — HRAPI-LIVE C1a: คีย์ 4 ชุด → tools/list ขนาดต่อสกิล · อ่านพื้นที่ละ 1+ · REST ตรง (C3)
import { writeFileSync } from "node:fs";
import { ck, E, finish, HR, issue, logTo, mcp, note, P, rest, RUN, T, BASE } from "./hrapi-live-lib.mts";
const log = logTo("keys");
const keys = {};
for (const b of ["hr-read", "hr-operate", "hr-admin", "hr-payroll-manage"]) keys[b] = await issue(`LIVE ${b}`, b);
writeFileSync(`${RUN}/keys.json`, JSON.stringify(keys), { mode: 0o600 });
const { SKILLS } = await import("@/lib/ai/skills" as string);
const skillOf = Object.fromEntries(SKILLS.flatMap((s) => s.tools.map((t) => [t, s.id])));
const size = (ts) => Buffer.byteLength(JSON.stringify(ts), "utf8");
const all = new Map();
for (const [b, k] of Object.entries(keys)) {
  const m = await mcp(k.rawKey, b, log);
  const ts = await m.list();
  for (const t of ts) all.set(t.name, t);
  const per = {};
  for (const t of ts) (per[skillOf[t.name] ?? "(base)"] ??= []).push(t);
  note({ key: b, tools: ts.length, bytes: size(ts), tokens: Math.round(size(ts) / 4), per: Object.fromEntries(Object.entries(per).map(([s, x]) => [s, `${x.length}/${size(x)}B/~${Math.round(size(x) / 4)}tok`])) });
  ck(`list-${b}`, ts.length > 0 && !ts.some((t) => t.name.startsWith("hr_me_")), `${ts.length} tools, no hr_me_*`);
  if (b === "hr-read") ck("list-hr-read-no-write", !ts.some((t) => /^hr_.*(create|update|decide|publish|approve|pay$|revoke|delete)/.test(t.name)), ts.filter((t) => t.name.startsWith("hr_")).map((t) => t.name).join(","));
  if (b !== "hr-payroll-manage") ck(`list-${b}-no-pay`, !ts.some((t) => skillOf[t.name] === "hr_payroll"), "");
  if (b === "hr-payroll-manage") {
    const e1 = E.employees.namfon;
    for (const [a, n, args] of [["payroll", "hr_payroll_runs_list", {}], ["payroll", "hr_payroll_runs_get", { runId: E.paidRun.id }], ["payroll", "hr_payslips_get", { runId: E.paidRun.id, employeeId: e1 }], ["payroll", "hr_pay_adjustments_list", {}], ["payroll", "hr_bank_settings_get", {}]]) { const r = await m.call(n, args); ck(`read ${a} ${n}`, r.ok, r.text.slice(0, 500)); }
  }
  if (b === "hr-admin") for (const [a, n, args] of [["employees", "hr_employees_list", {}], ["employees", "hr_employees_get", { employeeId: E.employees.namfon }], ["roster", "hr_roster_list", { from: E.dates.today, to: E.dates.today }], ["leave", "hr_leaves_list", {}], ["attendance", "hr_attendance_day", { day: E.dates.today }], ["requests", "hr_requests_list", {}], ["settings", "hr_settings_get", {}]]) { const r = await m.call(n, args); ck(`read ${a} ${n}`, r.ok, r.text.slice(0, 500)); }
  if (b === "hr-read") { const r = await m.call("hr_payslips_get", { runId: E.paidRun.id, employeeId: E.employees.namfon }); ck("read-only key: payslip refused", !r.ok, r.text); const w = await m.call("hr_roster_publish", { from: E.dates.today, to: E.dates.today }); ck("read-only key: write refused", !w.ok, w.text); }
  await m.close();
}
writeFileSync(`${RUN}/tools.json`, JSON.stringify([...all.values()], null, 1));
// ── C3 REST ตรง ──
const k = keys["hr-payroll-manage"].rawKey;
const n0 = await P.hrPayrollRun.count({ where: { tenantId: T } });
const a = await rest(log, k, "POST", "/payroll/runs", { period: "2026-12", payDate: "2026-12-30" });
ck("REST tier3 = 403 human_confirmation_required", a.st === 403 && a.text.includes("human_confirmation_required") && (await P.hrPayrollRun.count({ where: { tenantId: T } })) === n0, a.text);
const me = await rest(log, k, "GET", "/me");
ck("REST /me = 403 person_required", me.st === 403 && me.text.includes("person_required"), me.text);
const me2 = await rest(log, k, "POST", "/me/leaves", { policyId: "x", fromDate: "2027-01-05", toDate: "2027-01-05" });
ck("REST POST /me/leaves = 403 person_required", me2.st === 403 && me2.text.includes("person_required"), me2.text);
const l = await rest(log, keys["hr-read"].rawKey, "GET", "/employees"); ck("REST GET /employees 200", l.st === 200, l.text.slice(0, 300));
const bad = await fetch(`${BASE}/api/v1/hr/employees`); ck("REST no key = 401", bad.status === 401, await bad.text());
await finish("keys");
