// @ts-nocheck — HRAPI-LIVE D (จอ HR เดิม): เปิดทุกหน้า เก็บสถานะ/console/5xx/ล้นแนวนอน/คีย์ดิบ + ภาพ
import { writeFileSync } from "node:fs";
import { BASE, ck, closeBrowser, context, E, finish, HR, note, problems, RUN, shot, sleep } from "./hrapi-live-lib.mts";
const S = `/app/sys/${HR}`, nf = E.employees.namfon, wk = E.roster?.week ?? E.rosterWeek;
const mon = (() => { const d = new Date(E.dates.today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
const PAGES = {
  owner: [["hub", S], ["employees", `${S}/hr/employees`], ["employee-detail", `${S}/hr/employees/${nf}`], ["roster-week", `${S}/hr/roster?week=${mon}&unit=all`], ["leave", `${S}/hr/leave`], ["attendance", `${S}/hr/attendance?view=day`], ["attendance-month", `${S}/hr/attendance?view=month&employee=${nf}`], ["requests", `${S}/hr/requests`], ["payroll", `${S}/hr/payroll`], ["payroll-bank", `${S}/hr/payroll?bank=${E.paidRun.id}#hr-bank`], ["slip", `${S}/payroll/${E.paidRun.id}/slip/${nf}`], ["settings", `${S}/hr/settings`], ["reports", `${S}/hr/reports?report=payroll-month&period=2026-11`], ["law", `${S}/hr/settings/law`], ["approvals", "/app/approvals"], ["api-settings", "/app/settings/api"]],
  manager: [["employees", `${S}/hr/employees`], ["roster-week", `${S}/hr/roster?week=${mon}&unit=all`], ["requests", `${S}/hr/requests`], ["payroll", `${S}/hr/payroll`]],
  payroll: [["payroll", `${S}/hr/payroll`], ["slip", `${S}/payroll/${E.paidRun.id}/slip/${nf}`]],
  staff: [["me-today", "/app/me/hr"], ["me-week", "/app/me/hr/week"], ["me-requests", "/app/me/hr/requests"], ["me-pay", "/app/me/hr/pay"], ["me-slip", `/app/me/hr/pay/${E.paidRun.id}`], ["me-profile", "/app/me/hr/profile"], ["me-leave-form", "/app/me/hr/requests?form=leave"], ["employees-refused", `${S}/hr/employees`]],
};
const RAW = /\b(?:hr|common|approval|ai|settings|payroll)\.[a-z][A-Za-z]*(?:\.[A-Za-z]+)+/g;
const rows = [];
for (const [who, pages] of Object.entries(PAGES)) for (const vp of who === "staff" ? [{ w: 390, h: 844, t: "m" }] : who === "owner" ? [{ w: 1440, h: 900, t: "d" }, { w: 390, h: 844, t: "m" }] : [{ w: 1440, h: 900, t: "d" }]) {
  const ctx = await context(who, vp);
  for (const [k, p] of pages) {
    const page = await ctx.newPage(); const n0 = problems.length;
    const r = await page.goto(BASE + p, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => ({ status: () => 0, e: e.message }));
    await sleep(600);
    const text = await page.evaluate(() => document.body.innerText);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const row = { who, vp: vp.t, k, st: r.status(), url: page.url().replace(BASE, ""), over, raw: [...new Set(text.match(RAW) ?? [])], shark: (text.match(/.{0,20}\b(?:Shark|SHARK)\b.{0,20}/g) ?? []).slice(0, 5), eng: [...new Set(text.split("\n").map((l) => l.trim()).filter((l) => /^[A-Za-z][A-Za-z ,.'-]{6,}$/.test(l)))].slice(0, 12), problems: problems.slice(n0) };
    rows.push(row); note(row);
    await shot(page, `hr-${who}-${vp.t}-${k}`, true).catch(() => shot(page, `hr-${who}-${vp.t}-${k}`));
    ck(`${who}/${vp.t}/${k}`, row.st === (k === "employees-refused" ? 404 : 200) && row.over <= 0 && !row.raw.length && !row.problems.some((x) => x.type !== "console" || !/404/.test(x.text)), `${row.st} over=${over}`);
    await page.close();
  }
  await ctx.close();
}
writeFileSync(`${RUN}/screens.json`, JSON.stringify(rows, null, 1));
await closeBrowser(); await finish("screens");
