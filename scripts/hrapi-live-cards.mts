// @ts-nocheck — HRAPI-LIVE C1b + D: เสนอผ่านลูกข่าย MCP จริง (คีย์) → คนกดบนแผงเลขาบนเว็บจริง (เจ้าของร้าน) → เทียบฐาน
import { readFileSync } from "node:fs";
import { BASE, cardOf, ck, closeBrowser, context, E, finish, HR, lastProposal, logTo, mcp, note, openAi, P, problems, rest, RUN, shot, sleep, T } from "./hrapi-live-lib.mts";
const keys = JSON.parse(readFileSync(`${RUN}/keys.json`, "utf8"));
const log = logTo("cards");
const pay = await mcp(keys["hr-payroll-manage"].rawKey, "key-payroll", log);
const adm = await mcp(keys["hr-admin"].rawKey, "key-admin", log);
const NAMES = (await P.hrEmployee.findMany({ where: { tenantId: T } })).flatMap((e) => [e.name, e.nickname]).filter((x) => x && x.length > 2);
const ctx = await context("owner", { w: 1280, h: 1000 }); const page = await ctx.newPage();
const st = async (id) => (await P.aiProposal.findUnique({ where: { id } }))?.status;
const { hrOpKindLabel } = await import("@/lib/modules/hr/api/tools" as string);
/** เสนอ + ตรวจคำตอบถึงผู้เรียก (ชื่องานเท่านั้น) */
async function propose(m, tool, args) {
  const t0 = new Date(); const r = await m.call(tool, args);
  const p = r.ok ? await P.aiProposal.findFirst({ where: { tenantId: T, createdAt: { gte: new Date(+t0 - 2000) } }, orderBy: { createdAt: "desc" } }) : null;
  if (!ck(`${tool}: เสนอได้`, r.ok && p, r.text)) return null;
  const bare = r.text.replaceAll(hrOpKindLabel(p.kind) ?? "\0", ""); const leaked = NAMES.filter((n) => bare.includes(n)); const money = /\d{1,3}(,\d{3})+(\.\d\d)?|\d+\.\d\d|฿|บาท/.exec(r.text.replace(p.id, ""))?.[0];
  ck(`${tool}: ผู้เรียกได้แต่ชื่องาน`, !leaked.length && !money, `${leaked} ${money ?? ""} | ${r.text}`);
  note(`CARD[${tool}] risk=${p.risk}\n${p.summary}`);
  return p;
}
/** เปิดแผง → การ์ด → (ภาพ) → กด · two = คาดว่าสองชั้น */
async function press(p, name, { two = false, reject = false, shots = true } = {}) {
  await openAi(page); const c = await cardOf(page, p.id);
  if (!ck(`${name}: การ์ดบนเว็บครบทุกบรรทัด`, !!c)) { await shot(page, `card-${name}-MISSING`); return null; }
  await c.scrollIntoViewIfNeeded(); await sleep(300); if (shots) { await shot(page, `card-${name}`); await shot(page, `card-${name}-only`, false, c); }
  const btns = c.locator("button"); const label = await btns.nth(0).innerText();
  if (reject) { await btns.nth(1).click(); await sleep(4000); await shot(page, `card-${name}-rejected`); return { label, st: await st(p.id) }; }
  ck(`${name}: ชั้นยืนยัน ${two ? "สอง" : "หนึ่ง"}`, two ? !/ยืนยันทำเลย/.test(label) : /ยืนยันทำเลย/.test(label), label);
  await btns.nth(0).click();
  if (two) {
    await sleep(1500); const l2 = await btns.nth(0).innerText(); ck(`${name}: กดครั้งแรกยังไม่ทำ`, (await st(p.id)) === "PENDING" && /อีกครั้ง/.test(l2) && !/ลบถาวร/.test(l2), l2); if (shots) await shot(page, `card-${name}-armed`, false, c);
    await btns.nth(0).click();
  }
  for (let i = 0; i < 60; i++) { await sleep(700); if ((await btns.nth(0).innerText().catch(() => "")) !== "กำลังทำ…") break; }
  await sleep(1200); const body = await page.evaluate(() => document.body.innerText); await shot(page, `card-${name}-after`);
  const row = await P.aiProposal.findUnique({ where: { id: p.id } }); note(`${name}: ${row.status} · ${String(row.resultNote ?? "").slice(0, 400)}`);
  return { st: row.status, body, note: row.resultNote };
}
const done = (n, r, more = true, d = "") => ck(`${n}: ทำแล้ว + ผลในฐาน`, r?.st === "EXECUTED" && more, `${r?.st} ${JSON.stringify(d).slice(0, 500)}`);
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean); const on = (s) => !ONLY.length || ONLY.includes(s);
const emp = E.employees;

if (on("emp")) { // 1 แก้พนักงาน
  const e0 = await P.hrEmployee.findUnique({ where: { id: emp.prae } });
  const p = await propose(adm, "hr_employees_update", { employeeId: emp.prae, position: "หัวหน้าบาริสต้า", nickname: "แพรว", code: "0812345678" });
  if (p) { const r = await press(p, "employee-update"); const e1 = await P.hrEmployee.findUnique({ where: { id: emp.prae } }); done("employee-update", r, e1.position === "หัวหน้าบาริสต้า" && e1.nickname === "แพรว" && e1.code === "0812345678", [e0.position, e1.position, e1.code]); }
}
if (on("stale")) { // การ์ดเก่า: แก้ระเบียนหลังเสนอ
  const p = await propose(adm, "hr_employees_update", { employeeId: emp.ton, position: "ผู้ช่วยผู้จัดการ" });
  if (p) { await P.hrEmployee.update({ where: { id: emp.ton }, data: { position: "ตำแหน่งที่คนอื่นเพิ่งแก้" } }); const r = await press(p, "stale-employee"); const e1 = await P.hrEmployee.findUnique({ where: { id: emp.ton } }); ck("stale: ปฏิเสธ ไม่เขียนทับ + ข้อความไทย", r?.st !== "EXECUTED" && e1.position === "ตำแหน่งที่คนอื่นเพิ่งแก้", `${r?.st} ${r?.note ?? ""} | ${(r?.body ?? "").split("\n").filter((l) => /เปลี่ยน|ใหม่|ไม่/.test(l)).slice(-4).join(" / ")}`); }
}
if (on("roster")) { // 2 ร่างกะ (REST ตรง tier 2) → เสนอประกาศ
  const sh = await P.hrShift.findFirst({ where: { tenantId: T, systemId: HR, active: true, OR: [{ unitId: null }, { unitId: E.units.huahin }] } });
  const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  const c = await rest(log, keys["hr-operate"].rawKey, "POST", "/roster/entries", { employeeId: emp.prae, date: day, shiftId: sh.id }); ck("REST ร่างกะ (tier 2) ทำได้ตรง", c.st < 300, `${c.st} ${c.text.slice(0, 300)}`);
  const p = await propose(adm, "hr_roster_publish", { from: day, to: day });
  if (p) { const r = await press(p, "roster-publish"); const n = await P.hrRosterEntry.findMany({ where: { tenantId: T, employeeId: emp.prae, date: new Date(`${day}T00:00:00Z`) } }); done("roster-publish", r, n.length === 1 && !!n[0].publishedAt, n.map((x) => x.publishedAt)); }
}
if (on("leave")) { // 3 ตัดสินใบลา
  const p = await propose(adm, "hr_leaves_decide", { leaveId: E.leaves.pending, decision: "APPROVED" });
  if (p) { const r = await press(p, "leave-decide"); const l = await P.hrLeave.findUnique({ where: { id: E.leaves.pending } }); done("leave-decide", r, l.status === "APPROVED" && l.decidedById === E.users.owner.userId, [l.status, l.decidedById]); }
}
if (on("corr")) { // 4 แก้เวลา
  const c0 = await P.hrTimeCorrection.findFirst({ where: { tenantId: T, status: "PENDING" } }); const n0 = await P.hrAttendance.count({ where: { tenantId: T } });
  const p = await propose(adm, "hr_corrections_decide", { correctionId: c0.id, decision: "APPROVED" });
  if (p) { const r = await press(p, "correction-decide"); const c1 = await P.hrTimeCorrection.findUnique({ where: { id: c0.id } }); done("correction-decide", r, c1.status !== "PENDING", [c1.status, n0, await P.hrAttendance.count({ where: { tenantId: T } })]); }
}
if (on("settings")) { // 5 ค่าตั้ง (สองชั้น) + ปฏิเสธ
  const p = await propose(adm, "hr_ot_policy_update", { afterHours: 12, otRoundMin: 30 });
  if (p) { const r = await press(p, "settings-ot", { two: true }); const s = await adm.call("hr_settings_get"); done("settings-ot", r, /"afterHours":\s*12/.test(s.text) && /"otRoundMin":\s*30/.test(s.text), s.text.slice(0, 300)); }
  const q = await propose(adm, "hr_holidays_create", { date: "2027-02-14", name: "วันครบรอบร้าน «ปิด» พิเศษ" }) ?? await propose(adm, "hr_holidays_create", { date: "2027-02-14", name: "วันครบรอบร้าน" });
  if (q) { const n0 = await P.hrHoliday.count({ where: { tenantId: T } }); const r = await press(q, "holiday", { reject: true }); ck("holiday: ปฏิเสธ → ไม่เขียน", /REJECT|CANCEL/.test(r?.st) && (await P.hrHoliday.count({ where: { tenantId: T } })) === n0, r?.st); }
}
if (on("adj")) { // 6 เงินเพิ่ม: เสนอ vs ฟอร์มบนจอ
  const per = "2026-12"; const pick = (a) => { const { id, createdAt, updatedAt, approvedAt, note: _n, ...x } = a; return JSON.stringify(x, (k, v) => (typeof v === "bigint" ? Number(v) : v)); };
  const p = await propose(pay, "hr_pay_adjustments_create", { employeeId: emp.bow, period: per, kind: "BONUS", amountSatang: 123450, note: "โบนัสยอดขายเดือน ธ.ค." });
  if (p) {
    const r = await press(p, "pay-adjust-create"); const a = await P.hrPayAdjustment.findFirst({ where: { tenantId: T, employeeId: emp.bow, periodKey: per }, orderBy: { createdAt: "desc" } });
    done("pay-adjust-create", r, a?.amountSatang === 123450 && a.status === "PENDING", a && pick(a));
    await page.goto(`${BASE}/app/sys/${HR}/hr/payroll?view=adjust`, { waitUntil: "networkidle" }); const f = page.locator("form", { has: page.locator('select[name="kind"]') }).first();
    await f.locator('select[name="employeeId"]').selectOption(emp.bow); await f.locator('select[name="kind"]').selectOption("BONUS"); await f.locator('input[name="amountBaht"]').fill("1234.50"); await f.locator('input[name="periodKey"]').fill(per).catch(() => {}); await f.locator('input[name="note"]').fill("โบนัสยอดขายเดือน ธ.ค."); await f.locator('button[type="submit"]').click(); await sleep(5000); await shot(page, "screen-pay-adjust-form");
    const b = await P.hrPayAdjustment.findFirst({ where: { tenantId: T, employeeId: emp.bow, periodKey: per, id: { not: a.id } }, orderBy: { createdAt: "desc" } });
    ck("pay-adjust-create: แถวเท่ากับที่ฟอร์มบนจอเขียน", b && pick(a) === pick(b) && a.note === b.note, `${pick(a)} || ${b && pick(b)}`);
    const q = await propose(pay, "hr_pay_adjustments_approve", { adjustmentId: a.id });
    if (q) { const r2 = await press(q, "pay-adjust-approve", { two: true }); const a2 = await P.hrPayAdjustment.findUnique({ where: { id: a.id } }); done("pay-adjust-approve", r2, a2.status === "APPROVED", a2.status); }
    const x = await propose(pay, "hr_pay_adjustments_reject", { adjustmentId: b.id }); if (x) { const r3 = await press(x, "pay-adjust-reject"); done("pay-adjust-reject", r3, (await P.hrPayAdjustment.findUnique({ where: { id: b.id } })).status === "REJECTED"); }
  }
}
if (on("run")) { // 7 รอบเงินเดือน: เสนอสร้าง → เก็บแถว → เสนอลบ → สร้างบนจอ → เทียบ → เสนออนุมัติ → เสนอจ่าย
  const snap = async () => { const r = await P.hrPayrollRun.findFirst({ where: { tenantId: T, periodKey: "2026-12" }, orderBy: { createdAt: "desc" } }); if (!r) return null; const it = await P.hrPayrollItem.findMany({ where: { runId: r.id }, orderBy: { employeeId: "asc" } }); const s = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k]) => !/^(id|runId|createdAt|updatedAt|.*At)$/.test(k))), (k, v) => (typeof v === "bigint" ? Number(v) : v)); return { id: r.id, r, n: it.length, body: s(r) + it.map(s).join("\n") }; };
  const p = await propose(pay, "hr_payroll_runs_create", { period: "2026-12", payDate: "2026-12-23" });
  if (p) {
    const r = await press(p, "run-create"); const s1 = await snap(); done("run-create", r, s1?.r.status === "DRAFT", s1 && [s1.r.status, s1.n]);
    const d = await propose(pay, "hr_payroll_runs_delete", { runId: s1.id }); if (d) { const rd = await press(d, "run-delete", { two: true }); done("run-delete", rd, (await snap()) === null); }
    await page.goto(`${BASE}/app/sys/${HR}/hr/payroll`, { waitUntil: "networkidle" }); const f = page.getByTestId("hr-payroll-create"); await f.locator('input[name="periodKey"]').fill("2026-12"); await f.locator('input[name="payDate"]').fill("2026-12-23"); await shot(page, "screen-run-create-form"); await f.locator('button[type="submit"], button').last().click(); await sleep(7000); await shot(page, "screen-run-created", true);
    const s2 = await snap(); ck("run-create: รอบ+แถวพนักงานเท่ากับที่ปุ่มบนจอสร้าง", s2 && s1.body === s2.body, s2 ? `${s1.n}/${s2.n} คน · สุทธิ ${s1.r.totalNetSatang}/${s2.r.totalNetSatang}` : "ไม่เกิดรอบ"); if (s2 && s1.body !== s2.body) note(`A ${s1.body.slice(0, 900)}\nB ${s2.body.slice(0, 900)}`);
    if (s2) {
      const a = await propose(pay, "hr_payroll_runs_approve", { runId: s2.id }); if (a) { const ra = await press(a, "run-approve", { two: true }); const s3 = await snap(); done("run-approve", ra, s3.r.status === "APPROVED", [s3.r.status, s3.r.journalEntryId]); }
      const y = await propose(pay, "hr_payroll_runs_pay", { runId: s2.id }); if (y) { const ry = await press(y, "run-pay", { two: true }); const s4 = await snap(); done("run-pay", ry, s4.r.status === "PAID", s4.r.status); }
    }
  }
}
if (on("runcmp")) { // เทียบแถวสร้างผ่านข้อเสนอ กับ สร้างบนจอ (งวด 2027-01) ช่องต่อช่อง
  const per = "2027-01"; const get = async () => { const r = await P.hrPayrollRun.findFirst({ where: { tenantId: T, periodKey: per }, orderBy: { createdAt: "desc" } }); if (!r) return null; const it = await P.hrPayrollItem.findMany({ where: { runId: r.id }, orderBy: { employeeId: "asc" } }); return { r, it }; };
  const p = await propose(pay, "hr_payroll_runs_create", { period: per, payDate: "2027-01-29" }); const r = await press(p, "runcmp-create", { shots: false }); const a = await get(); done("runcmp-create", r, !!a);
  const dlt = async (id) => { const d = await propose(pay, "hr_payroll_runs_delete", { runId: id }); await press(d, "runcmp-delete", { two: true, shots: false }); }; await dlt(a.r.id);
  await page.goto(`${BASE}/app/sys/${HR}/hr/payroll`, { waitUntil: "networkidle" }); const f = page.getByTestId("hr-payroll-create"); await f.locator('input[name="periodKey"]').fill(per); await f.locator('input[name="payDate"]').fill("2027-01-29"); await f.locator("button").last().click(); await sleep(7000); const b = await get();
  const J = (v) => JSON.stringify(v, (k, x) => (k === "computedAt" ? undefined : typeof x === "bigint" ? Number(x) : x)); const diff = []; const cmp = (n, x, y) => { for (const k of Object.keys(x)) if (J(x[k]) !== J(y?.[k])) diff.push(`${n}.${k}: ${J(x[k])?.slice(0, 160)} ≠ ${J(y?.[k])?.slice(0, 160)}`); };
  cmp("run", a.r, b?.r); a.it.forEach((x, i) => cmp(`item${i}`, x, b?.it[i])); const real = diff.filter((d) => !/\.(id|runId|createdAt|updatedAt):/.test(d)); note(real.slice(0, 12)); ck("runcmp: ต่างกันแค่ id/เวลา", b && !real.length, `${real.length} ช่อง`);
  if (b) await dlt(b.r.id);
}
if (on("bank")) { // 8 ไฟล์โอน → ดาวน์โหลดผ่าน REST
  const p = await propose(pay, "hr_bank_files_create", { runId: E.paidRun.id, format: "CSV" });
  if (p) {
    const r = await press(p, "bank-file", { two: true }); const f = await P.hrBankFile.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "desc" } }); done("bank-file", r, !!f, f && { id: f.id, status: f.status });
    if (f) { const d = await rest(log, keys["hr-payroll-manage"].rawKey, "GET", `/payroll/bank-files/${f.id}/content`); const x = d.body?.data ?? d.body; const txt = Buffer.from(x?.contentBase64 ?? "", "base64").toString("utf8"); ck("REST ดาวน์โหลดไฟล์ที่สร้างแล้ว (base64)", d.st === 200 && !!x?.filename && txt.length > 50, `${d.st} ${x?.filename} ${x?.contentType} ${txt.length}B หัวตาราง: ${txt.split("\n")[0]}`); const no = await rest(log, keys["hr-admin"].rawKey, "GET", `/payroll/bank-files/${f.id}/content`); ck("REST ดาวน์โหลดด้วยคีย์ที่ไม่มี scope = 403", no.st === 403, no.text.slice(0, 200)); }
  }
}
if (on("profile")) { // 9 ข้อมูลผู้จ่าย (เลข 13 หลักขึ้นต้น 0)
  const p = await propose(pay, "hr_filing_profile_update", { taxId: "0105536000315".slice(0, 12) + ((11 - ([..."010553600031"].reduce((a, d, i) => a + d * (13 - i), 0) % 11)) % 10), employerName: "บริษัท บ้านกาแฟสวนผึ้ง จำกัด", employerAddress: "99 ถ.เพชรเกษม หัวหิน ประจวบคีรีขันธ์ 77110", signerName: "สมชาย ใจดี" });
  if (p) { const r = await press(p, "filing-profile", { two: true }); done("filing-profile", r); }
  const q = await propose(pay, "hr_bank_profile_update", { debitBankCode: "004", debitAccountNo: "0123456789" }); if (q) { const r = await press(q, "bank-profile", { two: true }); done("bank-profile", r); }
}
if (on("warn")) { // 10 ใบเตือนให้พนักงานเห็น
  const p = await propose(adm, "hr_notes_create", { employeeId: emp.namfon, kind: "WRITTEN_WARNING", title: "มาสายบ่อย", body: "เดือนนี้มาสาย 4 ครั้ง ขอให้มาก่อนเวลาเริ่มกะ 10 นาที\nถ้าสายอีกจะพิจารณาตามระเบียบ" });
  if (p) { const r = await press(p, "warning-create", { two: true }); const n = await P.hrReviewNote.findFirst({ where: { tenantId: T, employeeId: emp.namfon }, orderBy: { createdAt: "desc" } }); done("warning-create", r, n?.kind === "WRITTEN_WARNING", n && [n.kind, n.visibleToEmployee]); }
}
if (on("cert")) { // 11 50 ทวิ (ต้องรันหลัง offboard น้ำฝน) + เตรียมชื่อแยก
  const fp = await propose(pay, "hr_filing_person_update", { employeeId: emp.namfon, title: "นางสาว", firstName: "น้ำฝน", lastName: "ทดสอบ" }); if (fp) { const r = await press(fp, "filing-person"); done("filing-person", r); }
  const nid = "110170123456"; await P.hrEmployee.update({ where: { id: emp.namfon }, data: { nationalId: nid + ((11 - ([...nid].reduce((a, d, i) => a + d * (13 - i), 0) % 11)) % 10), subdistrict: "หัวหิน", district: "หัวหิน", province: "ประจวบคีรีขันธ์", postcode: "77110" } }); // seed ไม่มีเลขบัตร/ที่อยู่ครบ
  const p = await propose(pay, "hr_tax_certs_create", { employeeId: emp.namfon, taxYear: 2026, kind: "LEAVER" });
  if (p) { const r = await press(p, "taxcert-50twi", { two: true }); const c = await P.hrTaxCertificate.findFirst({ where: { tenantId: T }, orderBy: { issuedAt: "desc" } }); done("taxcert-50twi", r, !!c, c && { id: c.id, st: c.status, no: c.docNo ?? c.number });
    if (c) { const d = await rest(log, keys["hr-payroll-manage"].rawKey, "GET", `/payroll/tax-certs/${c.id}/pdf`); const x = d.body?.data ?? d.body; const b = Buffer.from(x?.contentBase64 ?? "", "base64"); ck("REST ดาวน์โหลด 50 ทวิ = PDF จริง", d.st === 200 && b.subarray(0, 4).toString() === "%PDF", `${d.st} ${x?.filename} ${b.length}B`); } }
}
note({ problems }); await pay.c.close(); await adm.c.close(); await closeBrowser(); await finish(`cards${ONLY.length ? "-" + ONLY.join("_") : ""}`);
