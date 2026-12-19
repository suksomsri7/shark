// QC ACC T6.13 — ส่งออกงบตามผังสำหรับกรอก DBD e-Filing (แบบ 1 / แบบ 2 ตามประกาศรายการย่อ 2566) · design note ledger/wo-notes/T6.13.md
// ฟิกซ์เจอร์ของตัวเอง (ร้าน "QC T6.13 ผังงบ DBD" สร้าง/ลบเอง · KEEP=1 = เก็บไว้)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-dbd-export.mts
//
// เฉลยมือ (บาท · ปีบัญชี ม.ค.–ธ.ค. · บัญชีร้านตั้งเอง 4960 รายได้ค่าเช่า (INCOME) · 7100 ค่าใช้จ่ายพิเศษ (EXPENSE))
//   2025: ทุน 1010/3000 100,000 · ซื้อสินค้าเชื่อ 1200/2100 20,000 · ขาย 1010/4000 50,000 · ต้นทุน 5000/1200 12,000 · เงินเดือน 6000/1010 10,000
//         โฆษณา 6300/1010 3,000 · ซื้ออุปกรณ์ 1610/1010 30,000 · ค่าเสื่อม 6800/1619 2,000
//     กำไรขาดทุน 2025: PL1 50,000 · PL3 12,000 · GP 38,000 · PL4 3,000 · PL5 12,000 · PL12 23,000
//     งบฐานะ 31 ธ.ค. 2025: 1.1 107,000 · 1.6 8,000 · 2.10 28,000 · A 143,000 · 3.2 20,000 · 5.1.2.2 100,000 · 5.4.2 23,000 · LE 143,000
//   2026: จ่ายเจ้าหนี้ 2100/1010 20,000 · บริการเชื่อ 1100/4030 40,000 · ดอกเบี้ยรับ 1010/4910 500 · ขาดทุนอัตราแลกเปลี่ยน 6915/1010 300
//         พักรายการ 9999/1010 1,200 · ปันผล 3800/1010 5,000 · ค่าเช่ารับ 1010/4960 2,000 · ค่าใช้จ่ายพิเศษ 7100/1010 700
//         ค่าเสื่อม 6800/1619 2,000 · ภาษีเงินได้ 6990/2130 4,000
//     กำไรสุทธิตามสมุด 2026 = 40,000 + 500 + 2,000 − 300 − 700 − 2,000 − 4,000 = 35,500
//     ตามผัง (ก่อนจับคู่เพิ่ม): PL1 40,000 · PL2 2,500 · BX 42,500 · PL5 2,000 · PL6 300 · TX 2,300 · PL8 40,200 · PL11 4,000 · PL12 36,200 (+ 7100 −700 ไม่จับคู่)
//     งบฐานะ 31 ธ.ค. 2026: 1.1 82,300 · 1.3 40,000 · 1.6 8,000 · 2.10 26,000 · A 156,300 (+ 9999 1,200 ไม่จับคู่ = สมุด 157,500)
//                         3.10 4,000 · 5.1.2.2 100,000 · 5.4.2 = −5,000 + (23,000 + 35,500) = 53,500 · LE 157,500
//     หลังร้านจับคู่ 9999→BS:1.9 · 7100→PL:6: 1.9 1,200 · A 157,500 = LE · PL6 1,000 · TX 3,000 · PL8 39,500 · PL12 35,500 · ตรวจผ่านทุกข้อ
//   ห้างหุ้นส่วนจดทะเบียน (แบบ 1): 5.1 100,000 · 5.3 53,500
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-dbd-export");
import { readFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const KEEP = process.env.KEEP === "1";
const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const coa: Any = await import("@/lib/modules/account/coa" as string);
const LV: Any = await import("@/lib/modules/account/legal-values" as string);
const D: Any = await import("@/lib/modules/account/dbd-export" as string);
const DS: Any = await import("@/lib/modules/account/dbd-export-shared" as string);
const W: Any = await import("@/lib/core/settings/legal/warnings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.13 ผังงบ DBD";
const B = 100;

async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

const line = (x: Any, key: string) => [...x.bs, ...x.pl].find((l: Any) => l.key === key);
const cur = (x: Any, key: string) => line(x, key)?.current;
const pri = (x: Any, key: string) => line(x, key)?.prior;
const check = (x: Any, id: string) => x.checks.find((c: Any) => c.id === id);

let tid = "";
const users: string[] = [];
try {
  // ═══ P0 ส่วนคำนวณล้วน (ไม่แตะฐาน) ═══
  const f2 = DS.dbdLines("2");
  const f1 = DS.dbdLines("1");
  const items2 = DS.itemLineKeys("2");
  chk("P0.1", "แบบ 2: งบฐานะ 1.1–1.10 · 2.1–2.16 · 3.1–3.10 · 4.1–4.8 + ส่วนของผู้ถือหุ้น 10 บรรทัด = 54 บรรทัดรับยอด", f2.bs.filter((l: Any) => l.kind === "item").length === 54, 54, f2.bs.filter((l: Any) => l.kind === "item").length);
  chk("P0.2", "แบบ 1: ส่วนของผู้เป็นหุ้นส่วน 5.1–5.5 (49 บรรทัดรับยอด) · ไม่มี 5.1.2.2", f1.bs.filter((l: Any) => l.kind === "item").length === 49 && !DS.itemLineKeys("1").includes("BS:5.1.2.2") && DS.itemLineKeys("1").includes("BS:5.1"), 49, f1.bs.filter((l: Any) => l.kind === "item").length);
  chk("P0.3", "งบกำไรขาดทุน 2.7: บรรทัด 1 3 2 4 5 6 7 9 11 + รวม GP BX TX 8 10 12 ตามลำดับแบบ", f2.pl.map((l: Any) => l.no).join() === "1,3,GP,2,BX,4,5,6,TX,7,8,9,10,11,12", "1,3,GP,2,BX,4,5,6,TX,7,8,9,10,11,12", f2.pl.map((l: Any) => l.no).join());
  chk("P0.4", "ชื่อบรรทัดตามแบบ: 1.1 เงินสดและรายการเทียบเท่าเงินสด · 2.10 ที่ดิน อาคารและอุปกรณ์ · PL3 ต้นทุนขายหรือต้นทุนการให้บริการ", line({ bs: f2.bs.map((l: Any) => ({ ...l, key: DS.lineKey(l) })), pl: [] }, "BS:1.1")?.nameTh === "เงินสดและรายการเทียบเท่าเงินสด" && f2.bs.find((l: Any) => l.no === "2.10")?.nameTh === "ที่ดิน อาคารและอุปกรณ์" && f2.pl.find((l: Any) => l.no === "3")?.nameTh === "ต้นทุนขายหรือต้นทุนการให้บริการ", "ตามแบบ", null);
  const r = (code: string, type: string, rows: Any[] = [], form = "2") => DS.resolveDbdLine(form, code, type, rows);
  chk("P0.5", "ค่าเริ่ม: 1010→1.1 · 1109→1.3 · 1619→2.10 · 2130→3.10 · 4910→PL2 · 6315→PL4 · 6915→PL6 · 6990→PL11", r("1010", "ASSET").line === "BS:1.1" && r("1109", "ASSET").line === "BS:1.3" && r("1619", "ASSET").line === "BS:2.10" && r("2130", "LIABILITY").line === "BS:3.10" && r("4910", "INCOME").line === "PL:2" && r("6315", "EXPENSE").line === "PL:4" && r("6915", "EXPENSE").line === "PL:6" && r("6990", "EXPENSE").line === "PL:11", "ตามตาราง", [r("1010", "ASSET"), r("6915", "EXPENSE")]);
  chk("P0.6", "ไม่จับคู่: 9999 พักรายการ · 3100 ในบริษัท · 7100 นอกช่วง", r("9999", "ASSET").line === null && r("3100", "EQUITY").line === null && r("7100", "EXPENSE").line === null && r("3100", "EQUITY", [], "1").line === "BS:5.1", null, [r("9999", "ASSET"), r("3100", "EQUITY")]);
  const shop = [{ form: "2", from: "6000", to: "6999", line: "PL:6" }, { form: "2", from: "6800", to: null, line: "PL:5" }];
  chk("P0.7", "แถวของร้านชนะค่าเริ่มต้น · รหัสเดียวชนะช่วง (6000–6999→PL6 แต่ 6800→PL5)", r("6100", "EXPENSE", shop).line === "PL:6" && r("6100", "EXPENSE", shop).source === "SHOP" && r("6800", "EXPENSE", shop).line === "PL:5", "PL6/PL5", [r("6100", "EXPENSE", shop), r("6800", "EXPENSE", shop)]);
  const bad1 = r("1010", "ASSET", [{ form: "2", from: "1010", to: null, line: "PL:2" }]);
  const bad2 = r("1010", "ASSET", [{ form: "2", from: "1010", to: null, line: "BS:3.2" }]);
  const bad3 = r("1010", "ASSET", [{ form: "1", from: "1010", to: null, line: "BS:1.9" }]);
  chk("P0.8", "ด่าน: สินทรัพย์→บรรทัดกำไรขาดทุน = ไม่จับคู่ + เหตุผล · สินทรัพย์→ฝั่งหนี้สิน = ไม่จับคู่ · แถวแบบ 1 ไม่มีผลกับแบบ 2", bad1.line === null && /งบกำไรขาดทุน/.test(bad1.reason) && bad2.line === null && /หนี้สิน/.test(bad2.reason) && bad3.line === "BS:1.1", "ไม่จับคู่", [bad1, bad2, bad3]);
  chk("P0.9", "กำไรสะสมของระบบ (@RE) ลงบรรทัดกำไรสะสมเสมอ (แบบ 2 5.4.2 · แบบ 1 5.3)", r("@RE", "VIRTUAL").line === "BS:5.4.2" && r("@RE", "VIRTUAL", [], "1").line === "BS:5.3", "5.4.2/5.3", null);
  chk("P0.10", "items แบบ 2 มีทุกบรรทัดของค่าเริ่มต้น", DS.defaultDbdMapping("2").every((m: Any) => items2.includes(m.line)) && DS.defaultDbdMapping("1").every((m: Any) => DS.itemLineKeys("1").includes(m.line)), true, null);

  // ═══ ฟิกซ์เจอร์ ═══
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t613-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t613-${stamp}@qc.local`, name: "เจ้าของ T6.13" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.13")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "บริษัท ทดสอบผังงบ จำกัด", vatRegistered: false, taxId: "0105561006131", branchCode: "00000" });
  await gl.ensureAccounting(ctx);
  await coa.createLedger(ctx, { code: "4960", name: "รายได้ค่าเช่า", type: "INCOME" });
  await coa.createLedger(ctx, { code: "7100", name: "ค่าใช้จ่ายพิเศษ", type: "EXPENSE" });
  const ids: Record<string, string> = {};
  for (const c of ["1010", "1100", "1200", "1610", "1619", "2100", "2130", "3000", "3800", "4000", "4030", "4910", "4960", "5000", "6000", "6300", "6800", "6915", "6990", "7100", "9999"]) ids[c] = (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: c }, select: { id: true } }))?.id;
  chk("F0.1", "ผังมีบัญชีที่ใช้ครบ 21 บัญชี", Object.values(ids).every(Boolean), 21, Object.entries(ids).filter(([, v]) => !v).map(([k]) => k));
  const jv = (date: string, dr: string, cr: string, baht: number) =>
    gl.postManualJV(ctx, { date: new Date(`${date}T12:00:00+07:00`), memo: `QC T6.13 ${dr}/${cr}`, lines: [{ accountId: ids[dr], debit: baht * B, credit: 0 }, { accountId: ids[cr], debit: 0, credit: baht * B }] });
  for (const [d, dr, cr, b] of [
    ["2025-01-15", "1010", "3000", 100_000], ["2025-03-01", "1200", "2100", 20_000], ["2025-06-15", "1010", "4000", 50_000], ["2025-06-15", "5000", "1200", 12_000],
    ["2025-07-15", "6000", "1010", 10_000], ["2025-08-01", "6300", "1010", 3_000], ["2025-09-01", "1610", "1010", 30_000], ["2025-12-31", "6800", "1619", 2_000],
    ["2026-02-01", "2100", "1010", 20_000], ["2026-04-10", "1100", "4030", 40_000], ["2026-05-10", "1010", "4910", 500], ["2026-06-01", "6915", "1010", 300],
    ["2026-07-01", "9999", "1010", 1_200], ["2026-08-01", "3800", "1010", 5_000], ["2026-09-01", "1010", "4960", 2_000], ["2026-10-01", "7100", "1010", 700],
    ["2026-12-31", "6800", "1619", 2_000], ["2026-12-31", "6990", "2130", 4_000],
  ] as [string, string, string, number][]) await jv(d, dr, cr, b);

  // ═══ D1 บริษัท (ประเภทผู้ประกอบการ = บริษัทจำกัด) ก่อนจับคู่เพิ่ม ═══
  const ek = await LV.saveBookTax(actor, ctx, { entityKind: "COMPANY" }, "QC T6.13");
  chk("D1.0", "ตั้งประเภทผู้ประกอบการ = บริษัทจำกัด", ek.ok !== false, true, ek);
  const x = await D.dbdExport(ctx, "2026-12");
  chk("D1.1", "แบบ 2 จากประเภทผู้ประกอบการ · ป้ายร่าง · ชื่อ 'ไม่ใช่ไฟล์ยื่น'", x.form === "2" && x.formChosen === "ENTITY" && x.draft === true && x.draftLabelTh === "ร่างสำหรับผู้ทำบัญชี/ผู้สอบบัญชี" && x.titleTh === "ส่งออกงบตามผังสำหรับกรอก DBD e-Filing — ไม่ใช่ไฟล์ยื่น", "2/ENTITY", [x.form, x.formChosen, x.titleTh]);
  chk("D1.2", "งวด: กำไรขาดทุน 2026-01 ถึง 2026-12 · เทียบ 2025-01 ถึง 2025-12", x.currentLabel === "2026-01 ถึง 2026-12" && x.priorLabel === "2025-01 ถึง 2025-12", "2026/2025", [x.currentLabel, x.priorLabel]);
  chk("D1.3", "งบฐานะ 2026: 1.1 82,300 · 1.3 40,000 · 1.6 8,000 · 2.10 26,000 · A 156,300", cur(x, "BS:1.1") === 82_300 * B && cur(x, "BS:1.3") === 40_000 * B && cur(x, "BS:1.6") === 8_000 * B && cur(x, "BS:2.10") === 26_000 * B && cur(x, "BS:1") === 130_300 * B && cur(x, "BS:A") === 156_300 * B, 156_300 * B, ["BS:1.1", "BS:1.3", "BS:1.6", "BS:2.10", "BS:A"].map((k) => cur(x, k)));
  chk("D1.4", "หนี้สิน/ส่วนของผู้ถือหุ้น 2026: 3.2 0 · 3.10 4,000 · 5.1.2.2 100,000 · 5.4.2 53,500 · LE 157,500", cur(x, "BS:3.2") === 0 && cur(x, "BS:3.10") === 4_000 * B && cur(x, "BS:L") === 4_000 * B && cur(x, "BS:5.1.2.2") === 100_000 * B && cur(x, "BS:5.4.2") === 53_500 * B && cur(x, "BS:LE") === 157_500 * B, 157_500 * B, ["BS:3.10", "BS:5.1.2.2", "BS:5.4.2", "BS:LE"].map((k) => cur(x, k)));
  chk("D1.5", "งบฐานะเทียบ 2025: 1.1 107,000 · 1.6 8,000 · 2.10 28,000 · A 143,000 · 3.2 20,000 · 5.4.2 23,000 · LE 143,000", pri(x, "BS:1.1") === 107_000 * B && pri(x, "BS:1.6") === 8_000 * B && pri(x, "BS:2.10") === 28_000 * B && pri(x, "BS:A") === 143_000 * B && pri(x, "BS:3.2") === 20_000 * B && pri(x, "BS:5.4.2") === 23_000 * B && pri(x, "BS:LE") === 143_000 * B, 143_000 * B, ["BS:1.1", "BS:A", "BS:3.2", "BS:5.4.2", "BS:LE"].map((k) => pri(x, k)));
  chk("D1.6", "กำไรขาดทุน 2026: 1 40,000 · 2 2,500 · GP 40,000 · BX 42,500 · 5 2,000 · 6 300 · TX 2,300 · 8 40,200 · 11 4,000 · 12 36,200", cur(x, "PL:1") === 40_000 * B && cur(x, "PL:2") === 2_500 * B && cur(x, "PL:GP") === 40_000 * B && cur(x, "PL:BX") === 42_500 * B && cur(x, "PL:5") === 2_000 * B && cur(x, "PL:6") === 300 * B && cur(x, "PL:TX") === 2_300 * B && cur(x, "PL:8") === 40_200 * B && cur(x, "PL:10") === 40_200 * B && cur(x, "PL:11") === 4_000 * B && cur(x, "PL:12") === 36_200 * B, 36_200 * B, x.pl.map((l: Any) => [l.no, l.current]));
  chk("D1.7", "กำไรขาดทุนเทียบ 2025: 1 50,000 · 3 12,000 · GP 38,000 · 4 3,000 · 5 12,000 · 12 23,000", pri(x, "PL:1") === 50_000 * B && pri(x, "PL:3") === 12_000 * B && pri(x, "PL:GP") === 38_000 * B && pri(x, "PL:4") === 3_000 * B && pri(x, "PL:5") === 12_000 * B && pri(x, "PL:12") === 23_000 * B, 23_000 * B, x.pl.map((l: Any) => [l.no, l.prior]));
  chk("D1.8", "บัญชีที่รวมอยู่: 1.1 = 1010 · 2.10 = 1610 1619 · PL2 = 4910 4960", line(x, "BS:1.1").accounts.join() === "1010" && line(x, "BS:2.10").accounts.join() === "1610,1619" && line(x, "PL:2").accounts.join() === "4910,4960", "ตามบัญชี", [line(x, "BS:2.10").accounts, line(x, "PL:2").accounts]);
  const un = x.unmapped.map((u: Any) => `${u.code}:${u.current / B}`).join();
  chk("D1.9", "ยังไม่จับคู่: 7100 700 (กำไรขาดทุน) · 9999 1,200 (งบฐานะ) + เหตุผล", un === "7100:700,9999:1200" && x.unmapped.every((u: Any) => u.reason === "ยังไม่ได้จับคู่บรรทัด"), "7100:700,9999:1200", x.unmapped);
  chk("D1.10", "ตรวจ: A (156,300 + 1,200 = สมุด 157,500) ผ่าน · L ผ่าน · E ผ่าน · NP (36,200 − 700 = 35,500) ผ่าน · NPBS ผ่าน · TB ผ่าน", ["C.TB", "C.A", "C.L", "C.E", "C.NP", "C.NPBS", "P.TB", "P.A", "P.L", "P.E", "P.NP", "P.NPBS"].every((k) => check(x, k)?.ok) && check(x, "C.A").expected === 157_500 * B && check(x, "C.NP").expected === 35_500 * B, "ผ่าน", x.checks.filter((c: Any) => !c.ok));
  chk("D1.11", "ตรวจไม่ผ่านตามจริง: งบฐานะตามผังไม่สมดุล (156,300 ≠ 157,500) · มีบัญชีไม่จับคู่ 2 · ภาพรวมไม่ผ่าน", !check(x, "C.BAL").ok && check(x, "C.BAL").expected === 156_300 * B && check(x, "C.BAL").actual === 157_500 * B && !check(x, "UNMAPPED").ok && check(x, "UNMAPPED").actual === 2 && x.ok === false, "ไม่ผ่าน", [check(x, "C.BAL"), check(x, "UNMAPPED")]);
  chk("D1.12", "งวดก่อนตามผังสมดุล (ไม่มีบัญชีไม่จับคู่ในปี 2025)", check(x, "P.BAL").ok, true, check(x, "P.BAL"));
  chk("D1.13", "ส่วนของเจ้าของ (รูปแบบ SHARK): ปลายงวด = งบฐานะ · กำไรของงวด = 35,500 · งวดก่อนด้วย", check(x, "C.EQ").ok && check(x, "C.EQNP").ok && check(x, "C.EQNP").actual === 35_500 * B && check(x, "P.EQ").ok && check(x, "P.EQNP").ok && x.equity.reconciled && x.equity.profitMatches, "ผ่าน", [check(x, "C.EQ"), check(x, "C.EQNP")]);
  const wc = x.warnings.map((w: Any) => w.code).join();
  chk("D1.14", "คำเตือน: DBD_EXPORT_NOT_FILING + STATEMENT_DRAFT_FOR_ACCOUNTANT (บริษัท = ไม่มี DBD_EXPORT_ENTITY_UNCONFIRMED)", wc === "DBD_EXPORT_NOT_FILING,STATEMENT_DRAFT_FOR_ACCOUNTANT", "2 codes", wc);
  const wNF = x.warnings[0];
  chk("D1.15", "ถ้อยคำ: ไม่ใช่ไฟล์ยื่น · อัปโหลดไม่ได้ · ผู้สอบบัญชี · ไม่ยื่นแทน · ไม่มี path/ป้ายภายในในข้อความที่ผู้ใช้เห็น", /ไม่ใช่ไฟล์ยื่น/.test(wNF.messageTh) && /อัปโหลดเข้า DBD e-Filing ไม่ได้/.test(wNF.messageTh) && /ผู้สอบบัญชีรับอนุญาต/.test(wNF.messageTh) && /ไม่ยื่นแทน/.test(wNF.messageTh) && !/references\/|\.md|\[V\]/.test(`${wNF.messageTh} ${W.legalWarningRefTh(wNF)}`) && W.LEGAL_WARNINGS.DBD_EXPORT_NOT_FILING.tag === "V", "ถ้อยคำ", [wNF.messageTh, W.legalWarningRefTh(wNF)]);

  // ═══ D2 แผ่น CSV ═══
  const sheets = D.dbdExportSheets(x);
  chk("D2.1", "5 แผ่น: bs pl equity unmapped checks", sheets.map((s: Any) => s.id).join() === "bs,pl,equity,unmapped,checks", "5", sheets.map((s: Any) => s.id));
  chk("D2.2", "ทุกแผ่นบรรทัดแรก = ป้ายร่าง · บรรทัดสอง = ไม่ใช่ไฟล์ยื่น", sheets.every((s: Any) => s.preamble[0] === "ร่างสำหรับผู้ทำบัญชี/ผู้สอบบัญชี" && /ไม่ใช่ไฟล์ยื่น/.test(s.preamble[1])), "ป้าย", sheets.map((s: Any) => s.preamble.slice(0, 2)));
  const bsSheet = sheets[0];
  const r11 = bsSheet.rows.find((row: Any) => row[0] === "1.1");
  chk("D2.3", "แผ่นงบฐานะ: หัว = เลขบรรทัด · รายการ · งวดนี้ · งวดก่อน · บัญชี · แถว 1.1 = 82300 / 107000 / 1010", bsSheet.headers.length === 5 && r11 && r11[2] === 82_300 && r11[3] === 107_000 && r11[4] === "1010", ["1.1", "...", 82_300, 107_000, "1010"], r11);
  chk("D2.4", "แผ่นยังไม่จับคู่ 2 แถว · แผ่นส่วนของเจ้าของระบุว่าเป็นรูปแบบของ SHARK", sheets[3].rows.length === 2 && /รูปแบบของ SHARK/.test(sheets[2].preamble.join(" ")), 2, sheets[3].rows);
  chk("D2.5", "ไม่มีคำว่า 'ไฟล์ยื่น DBD' หรือ XBRL ที่อ้างว่าอัปโหลดได้ในแผ่นใด", !sheets.some((s: Any) => /ไฟล์ยื่น DBD|ไฟล์ XBRL/.test(JSON.stringify(s))), "ไม่มี", null);

  // ═══ D3 ค่าตั้งการจับคู่ของร้าน (มีผล) ═══
  const badSave = await D.saveDbdMapping(actor, ctx, [{ form: "1", from: "9999", to: null, line: "BS:5.1.2.2" }]);
  const badRange = await D.saveDbdMapping(actor, ctx, [{ form: "2", from: "7200", to: "7100", line: "PL:6" }]);
  const dupSave = await D.saveDbdMapping(actor, ctx, [{ form: "2", from: "7100", to: null, line: "PL:6" }, { form: "2", from: "7100", to: null, line: "PL:5" }]);
  chk("D3.1", "ปฏิเสธ: บรรทัดไม่มีในแบบ · ช่วงกลับด้าน · แถวซ้ำ", badSave.ok === false && /ไม่มีบรรทัด/.test(badSave.reason) && badRange.ok === false && dupSave.ok === false, "ปฏิเสธ 3", [badSave, badRange, dupSave]);
  const save = await D.saveDbdMapping(actor, ctx, [{ form: "2", from: "9999", to: null, line: "BS:1.9" }, { form: "2", from: "7100", to: null, line: "PL:6" }]);
  chk("D3.2", "บันทึก 2 แถว (9999→BS:1.9 · 7100→PL:6)", save.ok === true && save.rows.length === 2, 2, save);
  const y = await D.dbdExport(ctx, "2026-12");
  chk("D3.3", "หลังจับคู่: 1.9 1,200 · A 157,500 = LE · PL6 1,000 · TX 3,000 · 8 39,500 · 12 35,500", cur(y, "BS:1.9") === 1_200 * B && cur(y, "BS:A") === 157_500 * B && cur(y, "BS:LE") === 157_500 * B && cur(y, "PL:6") === 1_000 * B && cur(y, "PL:TX") === 3_000 * B && cur(y, "PL:8") === 39_500 * B && cur(y, "PL:12") === 35_500 * B, 35_500 * B, [cur(y, "BS:A"), cur(y, "PL:12")]);
  chk("D3.4", "หลังจับคู่: ไม่มีบัญชีค้าง · ตรวจผ่านทุกข้อ · shopRows 2", y.unmapped.length === 0 && y.ok === true && y.checks.every((c: Any) => c.ok) && y.shopRows.length === 2, "ผ่านทุกข้อ", y.checks.filter((c: Any) => !c.ok));

  // ═══ D4 ห้างหุ้นส่วนจดทะเบียน (แบบ 1) · ยังไม่ระบุประเภท ═══
  await LV.saveBookTax(actor, ctx, { entityKind: "JURISTIC_PARTNERSHIP" }, "QC T6.13");
  const p = await D.dbdExport(ctx, "2026-12");
  chk("D4.1", "ห้างหุ้นส่วนจดทะเบียน → แบบ 1: 5.1 100,000 · 5.3 53,500 · ไม่มี 5.1.2.2", p.form === "1" && p.formChosen === "ENTITY" && cur(p, "BS:5.1") === 100_000 * B && cur(p, "BS:5.3") === 53_500 * B && !line(p, "BS:5.1.2.2"), "แบบ 1", [p.form, cur(p, "BS:5.1"), cur(p, "BS:5.3")]);
  chk("D4.2", "แถวจับคู่ของร้านเป็นของแบบ 2 ⇒ แบบ 1 ยังมี 9999 · 7100 ค้าง (แยกต่อแบบ)", p.unmapped.map((u: Any) => u.code).join() === "7100,9999" && !p.ok, "7100,9999", p.unmapped.map((u: Any) => u.code));
  chk("D4.3", "แบบ 1: งบฐานะตามผัง (ไม่รวมที่ค้าง) LE 157,500 · A 156,300 · ส่วนของเจ้าของตามผัง + ค้าง = สมุด", cur(p, "BS:LE") === 157_500 * B && cur(p, "BS:A") === 156_300 * B && check(p, "C.E").ok && check(p, "C.A").ok, "สมุด", [cur(p, "BS:A"), cur(p, "BS:LE")]);
  await LV.saveBookTax(actor, ctx, { entityKind: "UNSET" }, "QC T6.13");
  const u = await D.dbdExport(ctx, "2026-12");
  chk("D4.4", "ยังไม่ระบุประเภท → แบบ 2 + คำเตือน DBD_EXPORT_ENTITY_UNCONFIRMED (ไม่บล็อก)", u.form === "2" && u.formChosen === "DEFAULT" && u.warnings.some((w: Any) => w.code === "DBD_EXPORT_ENTITY_UNCONFIRMED") && u.ok === true, "แบบ 2 + เตือน", [u.form, u.formChosen, u.warnings.map((w: Any) => w.code)]);
  const forced = await D.dbdExport(ctx, "2026-12", { form: "1", compare: false });
  chk("D4.5", "เลือกแบบเอง (form=1) · compare=false ⇒ ไม่มีงวดก่อน", forced.form === "1" && forced.formChosen === "REQUEST" && forced.priorLabel === null && forced.bs.every((l: Any) => l.prior === null) && !forced.checks.some((c: Any) => c.id.startsWith("P.")), "แบบ 1 ไม่เทียบ", [forced.form, forced.priorLabel]);
  const mid = await D.dbdExport(ctx, "2026-06", { form: "2" });
  chk("D4.6", "ณ 2026-06: กำไรขาดทุน 2026-01..06 · กำไรงวด = กำไรปีนี้ในงบฐานะ · ทุกข้อผ่าน", mid.currentLabel === "2026-01 ถึง 2026-06" && check(mid, "C.NPBS").ok && check(mid, "C.NP").ok && mid.ok, true, mid.checks.filter((c: Any) => !c.ok));

  // ═══ D5 จอ / ทะเบียน ═══
  const page = src("src/app/app/sys/[id]/account/reports/dbd/page.tsx");
  const idx = src("src/app/app/sys/[id]/account/reports/page.tsx");
  chk("D5.1", "หน้ารวมรายงาน: การ์ด DBD เป็นลิงก์จริง · ไม่มี 'เร็ว ๆ นี้' ของ DBD", /reports\/dbd/.test(idx) && /data-testid="reports-dbd"/.test(idx) && !/reports-dbd-soon/.test(idx) && !/เร็ว ๆ นี้/.test(idx), "ลิงก์จริง", null);
  chk("D5.2", "หน้า: ป้ายร่าง (ReportHeader draft) · ชื่อไม่ใช่ไฟล์ยื่น · ตรวจกระทบยอด · ตัวแก้จับคู่ · ปุ่ม CSV", /ReportHeader draft/.test(page) && /dbd-not-filing/.test(page) && /dbd-checks/.test(page) && /addDbdMapRowAction/.test(page) && /CsvSheetButtons/.test(page), "ครบ", null);
  chk("D5.3", "ทะเบียนสิทธิ์ route + ค่าตั้งในทะเบียนค่าตั้ง", /"reports\/dbd\/page\.tsx": "account\.report\.view"/.test(src("src/lib/modules/account/guard.ts")) && /"account\.dbd\.lineMapping"/.test(src("src/lib/core/settings/defs/account.ts")), "ครบ", null);
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? `${e.message.slice(0, 400)}\n${e.stack?.split("\n").slice(1, 5).join("\n")}` : String(e));
} finally {
  if (tid && !KEEP) await purgeTenant(tid).catch(() => undefined);
  for (const u of KEEP ? [] : users) await prisma.user.delete({ where: { id: u } }).catch(() => undefined);
  await prisma.$disconnect();
}
const failed = cks.filter((c) => !c.ok);
console.log(`\nJSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((f) => f.id) })}`);
process.exit(failed.length ? 1 : 0);
