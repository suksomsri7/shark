// QC TAXOPT F2 — วิธีปัด VAT ต่อบรรทัด (LINE · ค่าเริ่ม = พฤติกรรมเดิม) / ต่อเอกสาร (DOCUMENT · ใหม่) ต่อสมุด
//
// ใบงาน: ledger/wo-notes/TAXOPT.md §F2 · กฎ: skill shark-thai-law common-vat-invoice.md §20 [V] (ป.86/2542 ข้อ 4(6) ปัดครึ่งขึ้นที่ทศนิยมที่สาม
//   · ราคารวม VAT ถอดด้วย r/(100+r)) · ต่อบรรทัด/ต่อเอกสาร ไม่พบกฎ [U]
// ฟิกซ์เจอร์ของตัวเอง (ร้านทิ้ง "QC TAXOPT F2" — บัญชี VAT 7% · สร้างเอง ลบตอนจบ · KEEP=1 = เก็บไว้ดู)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC ของเลน> pnpm exec tsx scripts/qc-acc-v2-taxopt-f2.mts   (F2_ONLY=R,D รันเฉพาะส่วน)
//
// เฉลยมือ (สตางค์ · 7% · ปัดครึ่งขึ้น · เกลี่ย = largest remainder เศษเท่ากันบรรทัดแรกได้ก่อน):
//   R1 EXCLUDE 3 × 1,050: LINE 1,050×7% = 73.5 → 74 × 3 = 222 · DOCUMENT 3,150×7% = 220.5 → 221 → เกลี่ย 221/3 = 73.67 ⇒ [74, 74, 73]
//   R2 INCLUDE 3 × 1,000: LINE 1,000×7/107 = 65.42 → 65 × 3 = 195 (สุทธิ 935 ×3) · DOCUMENT 3,000×7/107 = 196.26 → 196 ⇒ [66, 65, 65] · สุทธิ [934, 935, 935]
//   R3 EXCLUDE ผสม 1,050@7 · 2,050@7 · 5,000 ยกเว้น · 3,000@0 · 150@7 · ส่วนลดท้ายบิล 1,110 (เกลี่ยตามฐาน ⇒ [104, 202, 493, 296, 15])
//      หลังส่วนลด [946, 1,848, 4,507, 2,704, 135] · LINE 66.22→66 · 129.36→129 · 9.45→9 = 204 · DOCUMENT (946+1,848+135)=2,929 ×7% = 205.03 → 205 ⇒ [66, 129, –, –, 10]
//      grand LINE 10,140+204 = 10,344 · DOCUMENT 10,345
//   R4 INCLUDE ผสม 1,000@7 · 2,000@7 · 5,000 ยกเว้น · 3,000@0 · 1,500@7 · ส่วนลด 700 (⇒ [56, 112, 280, 168, 84])
//      หลังส่วนลด [944, 1,888, 4,720, 2,832, 1,416] · LINE 61.76→62 · 123.51→124 · 92.64→93 = 279 · DOCUMENT 4,248×7/107 = 277.91 → 278
//      เกลี่ย 278 ตาม [944, 1,888, 1,416]: 61.78 · 123.55 · 92.67 → floor 61 · 123 · 92 (276) เศษ 2 → .78 · .67 ⇒ [62, 123, 93] · grand 11,800 ทั้งสองแบบ
//      ฐาน 7% (สุทธิ) LINE 882+1,764+1,323 = 3,969 · DOCUMENT 882+1,765+1,323 = 3,970 ⇒ ฐาน 7% + ยกเว้น 4,720 + 0% 2,832 + VAT = 11,800
//   R0 float: EXCLUDE 35% × 90 = 31.5 → 32 (float 90×0.35 = 31.4999… → 31) · INCLUDE 20% × 3 = 3×20/120 = 0.5 → 1 (เดิมปัดสุทธิ 2.5→3 ⇒ VAT 0)
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-taxopt-f2");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 900)}`}`);
};
const eq = (id: string, n: string, act: unknown, exp: unknown) => chk(id, n, JSON.stringify(act) === JSON.stringify(exp), exp, act);
const ONLY = (process.env.F2_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const KEEP = process.env.KEEP === "1";

const T: Any = await import("@/lib/modules/account/totals" as string);
const STS: Any = await import("@/lib/modules/account/sales-tax-shared" as string);
const L = (amount: number, vatRateBp: number) => ({ description: "x", qty: 1, unitPrice: amount, vatRateBp });
const R3 = [L(1050, 700), L(2050, 700), L(5000, -1), L(3000, 0), L(150, 700)];
const R4 = [L(1000, 700), L(2000, 700), L(5000, -1), L(3000, 0), L(1500, 700)];
const ct = (lines: Any[], vatMode: string, vatRounding: string | undefined, discountAmount = 0) => T.computeTotals({ lines, discountAmount, vatMode, vatRegistered: true, vatRateBp: 700, vatRounding });
const sumV = (t: Any) => t.lines.reduce((s: number, l: Any) => s + l.vat, 0);

// ═══ R ตัวคิดบริสุทธิ์ (totals.ts) ═══
if (on("R")) {
  console.log("\n── R ตัวคิดบริสุทธิ์ ──");
  // R0 float → จำนวนเต็ม (§20 [V])
  const fx = ct([L(90, 3500)], "EXCLUDE", undefined);
  const legacyEx = Math.round(90 * (3500 / 10000));
  eq("R0.1", "EXCLUDE 35% × 90: ปัดครึ่งขึ้นตรงตัว 31.5 → 32 (สูตร float เดิม Math.round(90×0.35) = 31)", [fx.vatAmount, legacyEx], [32, 31]);
  const fi = ct([L(3, 2000)], "INCLUDE", undefined);
  const legacyIn = 3 - Math.round(3 / 1.2);
  eq("R0.2", "INCLUDE 20% × 3: VAT = 3×20/120 = 0.5 → 1 (§20 ปัดที่ VAT · เดิมปัดสุทธิ 2.5→3 ⇒ VAT 0)", [fi.vatAmount, fi.lines[0].net, legacyIn], [1, 2, 0]);
  // R0.3 ที่ 7% สูตรใหม่ (LINE) = สูตร float เดิมทุกค่า — สุ่ม 200,000 เอกสาร (บรรทัด/ส่วนลด/อัตราผสม · ทั้งสองโหมดราคา)
  const legacy = (lines: Any[], vatMode: string, disc: number) => {
    const bases = lines.map((l) => Math.max(0, Math.round(l.qty * l.unitPrice) - (l.discount || 0)));
    const sum = bases.reduce((a: number, b: number) => a + b, 0);
    const dd = Math.min(Math.max(0, disc), sum);
    const alloc = T.allocateProportional(dd, bases);
    let vat = 0;
    let grand = 0;
    let net = 0;
    lines.forEach((l, i) => {
      const ab = Math.max(0, bases[i] - alloc[i]);
      const rate = l.vatRateBp > 0 ? l.vatRateBp / 10000 : 0;
      let n = ab;
      let v = 0;
      if (rate > 0) {
        if (vatMode === "INCLUDE") {
          n = Math.round(ab / (1 + rate));
          v = ab - n;
          grand += ab;
        } else {
          v = Math.round(ab * rate);
          grand += ab + v;
        }
      } else grand += ab;
      vat += v;
      net += n;
    });
    return [net + dd, vat, grand];
  };
  // mulberry32 (เมล็ดคงที่ ⇒ ซ้ำได้) — LCG mod 2^31 เดิมบิตต่ำวนสั้น (rnd(2) ได้ 0 ตลอด) ใช้ไม่ได้
  let seed = 20261219 >>> 0;
  const rnd = (n: number) => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
  let diff = 0;
  let firstDiff: Any = null;
  for (let k = 0; k < 200_000; k++) {
    const n = 1 + rnd(6);
    const lines = Array.from({ length: n }, () => ({ description: "", qty: 1 + rnd(5), unitPrice: rnd(3_000_000), discount: rnd(4) === 0 ? rnd(500) : 0, vatRateBp: [700, 700, 700, 0, -1][rnd(5)] }));
    const mode = rnd(2) ? "INCLUDE" : "EXCLUDE";
    const disc = rnd(3) === 0 ? rnd(100_000) : 0;
    const a = legacy(lines, mode, disc);
    const t = T.computeTotals({ lines, discountAmount: disc, vatMode: mode, vatRegistered: true, vatRateBp: 700 });
    if (a[0] !== t.subTotal || a[1] !== t.vatAmount || a[2] !== t.grandTotal) {
      diff++;
      firstDiff ??= { lines, mode, disc, a, t: [t.subTotal, t.vatAmount, t.grandTotal] };
    }
  }
  eq("R0.3", "ที่ 7%: LINE (จำนวนเต็ม) = สูตร float เดิมทุกเอกสาร — สุ่ม 200,000 ใบ (ไม่ส่ง vatRounding = เดิม)", [diff, firstDiff], [0, null]);
  eq("R0.4", "ไม่ส่ง vatRounding / null / LINE ให้ผลเดียวกัน", [ct(R3, "EXCLUDE", undefined, 1110).vatAmount, ct(R3, "EXCLUDE", null as never, 1110).vatAmount, ct(R3, "EXCLUDE", "LINE", 1110).vatAmount], [204, 204, 204]);

  const r1l = ct([L(1050, 700), L(1050, 700), L(1050, 700)], "EXCLUDE", "LINE");
  const r1d = ct([L(1050, 700), L(1050, 700), L(1050, 700)], "EXCLUDE", "DOCUMENT");
  eq("R1.1", "EXCLUDE 3 × 1,050: LINE 222 · VAT บรรทัด [74,74,74] · grand 3,372", [r1l.vatAmount, r1l.lines.map((l: Any) => l.vat), r1l.grandTotal], [222, [74, 74, 74], 3372]);
  eq("R1.2", "EXCLUDE 3 × 1,050: DOCUMENT 221 · เกลี่ย [74,74,73] · Σ บรรทัด = หัว · grand 3,371 · subTotal 3,150", [r1d.vatAmount, r1d.lines.map((l: Any) => l.vat), sumV(r1d), r1d.grandTotal, r1d.subTotal], [221, [74, 74, 73], 221, 3371, 3150]);
  const r2l = ct([L(1000, 700), L(1000, 700), L(1000, 700)], "INCLUDE", "LINE");
  const r2d = ct([L(1000, 700), L(1000, 700), L(1000, 700)], "INCLUDE", "DOCUMENT");
  eq("R2.1", "INCLUDE 3 × 1,000: LINE 195 · สุทธิ [935,935,935] · subTotal 2,805 · grand 3,000", [r2l.vatAmount, r2l.lines.map((l: Any) => l.net), r2l.subTotal, r2l.grandTotal], [195, [935, 935, 935], 2805, 3000]);
  eq("R2.2", "INCLUDE 3 × 1,000: DOCUMENT 196 · VAT [66,65,65] · สุทธิ [934,935,935] · subTotal 2,804 · grand 3,000", [r2d.vatAmount, r2d.lines.map((l: Any) => l.vat), r2d.lines.map((l: Any) => l.net), r2d.subTotal, r2d.grandTotal], [196, [66, 65, 65], [934, 935, 935], 2804, 3000]);
  const r3l = ct(R3, "EXCLUDE", "LINE", 1110);
  const r3d = ct(R3, "EXCLUDE", "DOCUMENT", 1110);
  eq("R3.1", "EXCLUDE ผสม + ส่วนลด 1,110: เกลี่ยส่วนลด [104,202,493,296,15] (เดิม)", r3d.lines.map((l: Any) => l.docDiscount), [104, 202, 493, 296, 15]);
  eq("R3.2", "EXCLUDE ผสม: LINE 204 [66,129,0,0,9] · grand 10,344", [r3l.vatAmount, r3l.lines.map((l: Any) => l.vat), r3l.grandTotal], [204, [66, 129, 0, 0, 9], 10344]);
  eq("R3.3", "EXCLUDE ผสม: DOCUMENT 205 [66,129,0,0,10] · grand 10,345 · subTotal 11,250 · ยกเว้น/0% ไม่มี VAT", [r3d.vatAmount, r3d.lines.map((l: Any) => l.vat), r3d.grandTotal, r3d.subTotal], [205, [66, 129, 0, 0, 10], 10345, 11250]);
  const r4l = ct(R4, "INCLUDE", "LINE", 700);
  const r4d = ct(R4, "INCLUDE", "DOCUMENT", 700);
  eq("R4.1", "INCLUDE ผสม + ส่วนลด 700: LINE 279 [62,124,0,0,93] · grand 11,800", [r4l.vatAmount, r4l.lines.map((l: Any) => l.vat), r4l.grandTotal], [279, [62, 124, 0, 0, 93], 11800]);
  eq("R4.2", "INCLUDE ผสม: DOCUMENT 278 [62,123,0,0,93] · สุทธิ [882,1765,4720,2832,1323] · grand 11,800", [r4d.vatAmount, r4d.lines.map((l: Any) => l.vat), r4d.lines.map((l: Any) => l.net), r4d.grandTotal], [278, [62, 123, 0, 0, 93], [882, 1765, 4720, 2832, 1323], 11800]);
  // กลุ่มอัตรา (ใบพิมพ์/ฟอร์ม/e-Tax) ต้องตามสำเนาบนเอกสาร
  const g = (r: string) => T.docVatRateGroups({ lines: R4.map((l) => ({ amount: l.unitPrice, vatRateBp: l.vatRateBp })), discountAmount: 700, vatMode: "INCLUDE", vatRegistered: true, vatRateBp: 700, vatRounding: r });
  eq("R5.1", "docVatRateGroups DOCUMENT: 7% ฐาน 3,970 VAT 278 · 0% 2,832 · ยกเว้น 4,720 (รวม 11,800 = grand)", g("DOCUMENT"), [{ rateBp: 700, base: 3970, vat: 278 }, { rateBp: 0, base: 2832, vat: 0 }, { rateBp: -1, base: 4720, vat: 0 }]);
  eq("R5.2", "docVatRateGroups LINE: 7% ฐาน 3,969 VAT 279 (เดิม)", g("LINE")[0], { rateBp: 700, base: 3969, vat: 279 });
  const cd = T.computeDocTotals({ lines: [1050, 1050, 1050].map((u) => ({ qty: 1, unitPriceSatang: u, vatRateBp: 700 })), priceMode: "EXCL_VAT", vatRegistered: true, vatRateBp: 700, vatRounding: "DOCUMENT" });
  eq("R5.3", "computeDocTotals (ฟอร์ม V2) ส่งวิธีปัดต่อ: DOCUMENT 221 · กลุ่ม 7% VAT 221 · ตัวอักษร = grand", [cd.vatAmount, cd.rateGroups[0].vat, cd.grandTotal, cd.grandTotalWords], [221, 221, 3371, T.bahtText(3371)]);
  const rg = STS.rateGroupsOf({ vatMode: "INCLUDE", discountAmount: 700, grandTotal: 11800, lines: R4.map((l) => ({ amount: l.unitPrice, vatRateBp: l.vatRateBp })), vatRounding: "DOCUMENT" }, 278, 700);
  eq("R5.4", "รายงานภาษีขาย rateGroupsOf: VAT = GL 278 · ฐาน 7% = 11,800 − 7,552 − 278 = 3,970", rg.map((p: Any) => [p.rateBp, p.base, p.vat]), [[700, 3970, 278], [0, 2832, 0], [-1, 4720, 0]]);
  // R6 คุณสมบัติ DOCUMENT: Σ VAT บรรทัด = หัว · ต่อกลุ่มอัตรา = ปัดครึ่งขึ้น(Σ ฐาน × r) · VAT บรรทัด ≥ 0 · สุทธิ ≥ 0 — สุ่ม 50,000 ใบ
  let bad = 0;
  let firstBad: Any = null;
  for (let k = 0; k < 50_000; k++) {
    const n = 1 + rnd(8);
    const lines = Array.from({ length: n }, () => ({ description: "", qty: 1 + rnd(3), unitPrice: rnd(rnd(2) ? 2_000 : 2_000_000), vatRateBp: [700, 700, 1000, 0, -1][rnd(5)] }));
    const mode = rnd(2) ? "INCLUDE" : "EXCLUDE";
    const disc = rnd(3) === 0 ? rnd(50_000) : 0;
    const t = T.computeTotals({ lines, discountAmount: disc, vatMode: mode, vatRegistered: true, vatRateBp: 700, vatRounding: "DOCUMENT" });
    const byRate = new Map<number, number>();
    lines.forEach((l, i) => {
      if (l.vatRateBp > 0) byRate.set(l.vatRateBp, (byRate.get(l.vatRateBp) ?? 0) + t.lines[i].base - t.lines[i].docDiscount);
    });
    let expVat = 0;
    for (const [bp, s] of byRate) expVat += Number(mode === "INCLUDE" ? (BigInt(2 * s * bp) + BigInt(10000 + bp)) / BigInt(2 * (10000 + bp)) : (BigInt(2 * s * bp) + BigInt(10000)) / BigInt(20000));
    const ok = sumV(t) === t.vatAmount && t.vatAmount === expVat && t.lines.every((l: Any) => l.vat >= 0 && l.net >= 0) && (mode === "INCLUDE" ? t.grandTotal === t.subTotal - t.lines.reduce((q: number, l: Any) => q + l.docDiscount, 0) + t.vatAmount : true);
    if (!ok) {
      bad++;
      firstBad ??= { lines, mode, disc, vat: t.vatAmount, expVat, sum: sumV(t) };
    }
  }
  eq("R6.1", "DOCUMENT สุ่ม 50,000 ใบ (7% · 10% · 0% · ยกเว้น · ส่วนลด · สองโหมดราคา): Σ VAT บรรทัด = หัว = Σ ปัดครึ่งขึ้นต่อกลุ่ม", [bad, firstBad], [0, null]);
  eq("R6.2", "allocateExact: เศษเท่ากันบรรทัดแรกได้ก่อน · น้ำหนัก 0 ไม่ได้ส่วน", typeof T.allocateExact === "function" ? [T.allocateExact(2, [1, 1, 1]), T.allocateExact(5, [0, 3, 0, 3]), T.allocateExact(0, [1, 2])] : "missing allocateExact", [[1, 1, 0], [0, 3, 0, 2], [0, 0]]);
}

// ═══ D ฐานข้อมูล (ร้านทิ้ง) ═══
const TENANT_NAME = "QC TAXOPT F2";
let tid = "";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
  await prisma.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', 'on', false)`).catch(() => undefined);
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
try {
  if (on("D")) {
    console.log("\n── D ฐานข้อมูล: ร้าน QC TAXOPT F2 ──");
    const acc: Any = await import("@/lib/modules/account/service" as string);
    const gl: Any = await import("@/lib/modules/account/gl" as string);
    const exp: Any = await import("@/lib/modules/account/expense" as string);
    const PVW: Any = await import("@/lib/modules/account/print-view" as string);
    const DD: Any = await import("@/lib/modules/account/doc-detail" as string);
    const STR: Any = await import("@/lib/modules/account/sales-tax-report" as string);
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const ak: Any = await import("@/lib/api-keys/service" as string);
    const scopes: Any = await import("@/lib/api-keys/scopes" as string);
    const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
    for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
    const stamp = Date.now().toString(36);
    tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-taxopt-f2-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
    const owner = (await prisma.user.findFirst({ where: { email: "qc-taxopt-f2@qc.local" } })) ?? (await prisma.user.create({ data: { email: "qc-taxopt-f2@qc.local", name: "เจ้าของ F2" } }));
    await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    const S = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี F2")).id;
    const ctx = { tenantId: tid, systemId: S };
    await acc.saveSettings(tid, S, { orgPrefix: "บริษัท", orgName: "ปัดเศษ จำกัด", taxId: "0105566088888", branchCode: "00000", branchName: "สำนักงานใหญ่", address: "8 ถ.ปัด", vatRegistered: true, vatRateBp: 700 });
    await gl.ensureAccounting(ctx);
    const cust = await acc.createContact({ tenantId: tid, systemId: S, kind: "CUSTOMER", legalType: "COMPANY", name: "บริษัท ผู้ซื้อ จำกัด", taxId: "0105566099999", branchCode: "00000", address: "9 ถ.ซื้อ" });
    const vend = await acc.createContact({ tenantId: tid, systemId: S, kind: "VENDOR", legalType: "COMPANY", name: "บริษัท ผู้ขาย จำกัด", taxId: "0105566011111", branchCode: "00000", address: "1 ถ.ขาย" });
    const L3 = [1050, 1050, 1050].map((u, i) => ({ description: `รายการ ${i + 1}`, qty: 1, unitPrice: u, vatRateBp: 700, lineKind: "GOODS" }));
    const today = new Date();
    const mkDoc = (docType: string, extra: Any = {}) => acc.createDocument({ tenantId: tid, systemId: S, docType, contactId: cust.id, vatMode: "EXCLUDE", issueDate: today, dueDate: today, lines: L3, createdById: owner.id, ...extra });
    const row = (id: string) => prisma.accountDocument.findUnique({ where: { id }, select: { subTotal: true, vatAmount: true, grandTotal: true, vatRounding: true, status: true } });
    const pick = (r: Any) => [r.subTotal, r.vatAmount, r.grandTotal, r.vatRounding];

    const s0 = await acc.getSettings(tid, S);
    const col = await prisma.accountSettings.findFirst({ where: { systemId: S }, select: { vatRounding: true } });
    eq("D1.1", "สมุดใหม่: ค่าเริ่ม LINE (คอลัมน์ + view) — ไม่มีอะไรเปลี่ยนกับสมุดเดิม", [s0.vatRounding, col?.vatRounding], ["LINE", "LINE"]);
    const invLine = await mkDoc("INVOICE");
    eq("D1.2", "ใบแจ้งหนี้ใต้ LINE: 3,150 / 222 / 3,372 · สำเนา LINE", pick(await row(invLine.id)), [3150, 222, 3372, "LINE"]);

    // D2 เปลี่ยนเป็น DOCUMENT
    const sv = await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    const audit = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "account.settings.vatRounding" }, orderBy: { createdAt: "desc" } });
    eq("D2.1", "ตั้ง DOCUMENT: บันทึก + AuditLog ผู้กดจริง before LINE → after DOCUMENT", [sv, (await acc.getSettings(tid, S)).vatRounding, audit?.actorId === owner.id, (audit?.before as Any)?.vatRounding, (audit?.after as Any)?.vatRounding], [{ ok: true, changed: true }, "DOCUMENT", true, "LINE", "DOCUMENT"]);
    eq("D2.2", "ตั้งค่าเดิมซ้ำ = ไม่เขียน (changed false) · ค่าแปลก = ปฏิเสธ", [await acc.setVatRounding(ctx, "DOCUMENT", owner.id), (await acc.setVatRounding(ctx, "BOGUS", owner.id)).ok], [{ ok: true, changed: false }, false]);
    const invDoc = await mkDoc("TAX_INVOICE"); // ใบกำกับเต็มรูป: VAT ลง 2200 ตอนออก (ใบแจ้งหนี้พัก VAT รอใบกำกับ)
    eq("D2.3", "ใบกำกับภาษีใหม่ใต้ DOCUMENT: 3,150 / 221 / 3,371 · สำเนา DOCUMENT", pick(await row(invDoc.id)), [3150, 221, 3371, "DOCUMENT"]);
    // D3 ร่างเดิมที่สร้างใต้ LINE → บันทึกอีกครั้งหลังเปลี่ยน = คิดใหม่ตามสมุด
    const up = await acc.updateDocument(tid, S, invLine.id, { note: "บันทึกอีกครั้ง" });
    eq("D3.1", "ร่าง (สร้างใต้ LINE) บันทึกหลังเปลี่ยนเป็น DOCUMENT ⇒ คิดใหม่ 221 · สำเนา DOCUMENT", [up.ok, pick(await row(invLine.id))], [true, [3150, 221, 3371, "DOCUMENT"]]);
    // D4 ออกใบ DOCUMENT แล้วเปลี่ยนสมุดกลับ LINE: ใบที่ออกแล้วไม่เปลี่ยน · GL · พิมพ์ · หน้ารายละเอียด
    const iss = await acc.issueDocument(tid, S, invDoc.id);
    await acc.setVatRounding(ctx, "LINE", owner.id);
    eq("D4.1", "ออกใบ DOCUMENT แล้วสมุดกลับเป็น LINE: ใบที่ออกแล้วยัง 221 / DOCUMENT", [iss.ok, pick(await row(invDoc.id)).slice(1)], [true, [221, 3371, "DOCUMENT"]]);
    const je = await prisma.accountJournalEntry.findMany({ where: { systemId: S, refId: invDoc.id }, include: { lines: { include: { account: { select: { code: true } } } } } });
    const by: Record<string, number> = {};
    for (const e of je) for (const l of e.lines) by[l.account.code] = (by[l.account.code] ?? 0) + l.credit - l.debit;
    eq("D4.2", "JV ใบกำกับภาษี (ref ใบนี้): Cr 2200 = 221 · ทุก JV สมดุล", [by["2200"], je.every((e: Any) => e.lines.reduce((t: number, l: Any) => t + l.debit - l.credit, 0) === 0), je.length > 0], [221, true, true]);
    const pv = await PVW.loadPrintView(tid, S, invDoc.id);
    const vr = (pv?.view ?? pv)?.totals?.vatRows ?? [];
    eq("D4.3", "ใบพิมพ์ (ที่มาของ PDF/e-Tax): แถว VAT = 221", vr.filter((r: Any) => r.kind === "vat").map((r: Any) => r.satang), [221]);
    // D5 ใบลดหนี้เต็มใบอ้างใบ DOCUMENT ขณะสมุดเป็น LINE ⇒ ใช้วิธีของใบต้นทาง ⇒ ยอดเท่าใบเดิมพอดี
    const cn = await mkDoc("CREDIT_NOTE", { sourceDocId: invDoc.id, adjustReason: "ยกเลิกบริการทั้งหมด" });
    eq("D5.1", "ใบลดหนี้เต็มใบ (ต้นทาง DOCUMENT · สมุด LINE): 3,150 / 221 / 3,371 = ใบเดิม · สำเนา DOCUMENT", pick(await row(cn.id)), [3150, 221, 3371, "DOCUMENT"]);
    // กลับด้าน: ใบ LINE + สมุด DOCUMENT
    const invL2 = await mkDoc("INVOICE");
    await acc.issueDocument(tid, S, invL2.id);
    await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    const cn2 = await mkDoc("CREDIT_NOTE", { sourceDocId: invL2.id, adjustReason: "ยกเลิกบริการทั้งหมด" });
    eq("D5.2", "ใบลดหนี้เต็มใบ (ต้นทาง LINE · สมุด DOCUMENT): 3,150 / 222 / 3,372 = ใบเดิม · สำเนา LINE", pick(await row(cn2.id)), [3150, 222, 3372, "LINE"]);
    const up2 = await acc.updateDocument(tid, S, cn2.id, { note: "แก้ร่าง" });
    eq("D5.3", "แก้ร่างใบลดหนี้ภายหลัง: ยังใช้วิธีของใบต้นทาง (222 · LINE)", [up2.ok, pick(await row(cn2.id))], [true, [3150, 222, 3372, "LINE"]]);
    const dn = await mkDoc("DEBIT_NOTE", { sourceDocId: invDoc.id, adjustReason: "คิดราคาขาด" });
    eq("D5.4", "ใบเพิ่มหนี้อ้างใบ DOCUMENT: วิธีของต้นทาง (221 · DOCUMENT)", pick(await row(dn.id)).slice(1), [221, 3371, "DOCUMENT"]);
    // D6 ราคารวม VAT + ส่วนลด + อัตราผสม (ฝั่งขาย) ใต้ DOCUMENT
    const mixLines = [
      { description: "ก", qty: 1, unitPrice: 1000, vatRateBp: 700, lineKind: "GOODS" },
      { description: "ข", qty: 1, unitPrice: 2000, vatRateBp: 700, lineKind: "GOODS" },
      { description: "ค ยกเว้น", qty: 1, unitPrice: 5000, vatRateBp: -1, lineKind: "GOODS" },
      { description: "ง 0%", qty: 1, unitPrice: 3000, vatRateBp: 0, lineKind: "GOODS" },
      { description: "จ", qty: 1, unitPrice: 1500, vatRateBp: 700, lineKind: "GOODS" },
    ];
    const inc = await mkDoc("TAX_INVOICE", { vatMode: "INCLUDE", discountAmount: 700, lines: mixLines });
    eq("D6.1", "INCLUDE ผสม + ส่วนลด 700 ใต้ DOCUMENT: VAT 278 · grand 11,800 · subTotal 12,222 (สุทธิ 11,522 + ส่วนลด 700)", pick(await row(inc.id)), [12222, 278, 11800, "DOCUMENT"]);
    const det = await DD.getDocDetailData(tid, S, inc.id);
    eq("D6.2", "หน้ารายละเอียด: มูลค่าก่อน VAT ต่อบรรทัด (ก่อนส่วนลดท้ายบิล · วิธีของใบ) 1,000×… DOCUMENT", det.lines.map((l: Any) => l.netBeforeVat), (() => { const t = T.computeTotals({ lines: mixLines.map((l) => ({ ...l, description: "" })), discountAmount: 0, vatMode: "INCLUDE", vatRegistered: true, vatRateBp: 0, vatRounding: "DOCUMENT" }); return t.lines.map((b: Any) => b.net); })());
    await acc.issueDocument(tid, S, inc.id);
    const pv2 = await PVW.loadPrintView(tid, S, inc.id);
    const rows2 = ((pv2?.view ?? pv2)?.totals?.vatRows ?? []).map((r: Any) => [r.key, r.satang]);
    eq("D6.3", "ใบพิมพ์ใบผสม: ฐาน 7% 3,970 · 0% 2,832 · ยกเว้น 4,720 · VAT 278 (รวม = 11,800)", rows2, [["base-700", 3970], ["base-0", 2832], ["base--1", 4720], ["vat-700", 278]]);
    // D7 ฝั่งซื้อ (ค่าใช้จ่าย) ใต้ DOCUMENT
    const ex = await exp.createExpenseDoc({ tenantId: tid, systemId: S, docType: "EXPENSE", contactId: vend.id, vatMode: "EXCLUDE", issueDate: today, dueDate: today, lines: L3.map((l) => ({ ...l, lineKind: null })), createdById: owner.id });
    // ORACLE-EDIT (TAXOPT-REVIEW ข้อ 10 · มติผู้คุม): เดิมคาด 221 · DOCUMENT — ฝั่งซื้อ/ค่าใช้จ่ายปัดต่อบรรทัดเสมอ (ภาษีซื้อต้องตรงใบกำกับผู้ขาย · CVI §17)
    eq("D7.1", "บันทึกค่าใช้จ่ายใต้ DOCUMENT ⇒ ต่อบรรทัดเสมอ: 3,150 / 222 / 3,372 · สำเนา LINE (ฝั่งซื้อไม่ใช้วิธีปัดของสมุด)", pick(await row(ex.id)), [3150, 222, 3372, "LINE"]);
    await acc.setVatRounding(ctx, "LINE", owner.id);
    const exUp = await exp.updateExpenseDoc(tid, S, ex.id, { note: "แก้" });
    eq("D7.2", "แก้ร่างค่าใช้จ่ายหลังสมุดกลับ LINE ⇒ 222 · LINE", [exUp.ok, pick(await row(ex.id))], [true, [3150, 222, 3372, "LINE"]]);
    await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    // D8 REST (= เครื่องมือ AI · ทะเบียน op เดียวกัน)
    const k = await ak.createApiKey({ tenantId: tid }, `F2 ${stamp}`, { scopes: scopes.expandBundles(["issue-and-collect"]), systemId: S, createdById: owner.id });
    const call = async (method: string, path: string, body?: unknown) => {
      const headers: Record<string, string> = { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", "idempotency-key": `f2-${Date.now()}-${Math.random().toString(16).slice(2)}` };
      const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const res = await route[method]!(req, { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
      const text = await res.text();
      let parsed: Any = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { _raw: text };
      }
      return { status: res.status, body: parsed };
    };
    const ymd = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const r = await call("POST", "/documents", { type: "INVOICE", contactId: cust.id, issueDate: ymd, dueDate: ymd, vatMode: "EXCLUDE", lines: [1, 2, 3].map((i) => ({ description: `API ${i}`, qty: 1, unitPriceSatang: 1050, vatRateBp: 700 })) });
    const rid = r.body?.data?.id;
    eq("D8.1", "REST POST /documents ใต้ DOCUMENT: 200 · VAT 221 · grand 3,371 · สำเนา DOCUMENT (AI ใช้ op เดียวกัน)", [r.status, r.body?.data?.grandTotalSatang, rid ? pick(await row(rid)) : null], [200, 3371, [3150, 221, 3371, "DOCUMENT"]]);
    // D9 รายงานภาษีขายของเดือน: แถวใบ DOCUMENT = 3,150 / 221 · ใบลดหนี้ที่ยังร่าง ไม่มีแถว
    const M = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
    const rep = await STR.salesTaxReport(ctx, M, {});
    const invNo = (await prisma.accountDocument.findUnique({ where: { id: invDoc.id }, select: { docNo: true } }))?.docNo;
    const incNo = (await prisma.accountDocument.findUnique({ where: { id: inc.id }, select: { docNo: true } }))?.docNo;
    const rowsOf = (no: string) => rep.rows.filter((x: Any) => x.docNo === no).map((x: Any) => [x.base, x.vat]);
    eq("D9.1", "รายงานภาษีขาย: ใบ DOCUMENT 3,150 / 221 · ใบผสม (ฐานรวมทุกอัตรา 11,522 / 278) · ภาษีรวม = GL 2200", [rowsOf(invNo), rowsOf(incNo).reduce((s: number[], x: number[]) => [s[0] + x[0], s[1] + x[1]], [0, 0]), rep.total.vat === rep.glVat], [[[3150, 221]], [11522, 278], true]);

    // ═══ รอบแก้ (TAXOPT-REVIEW) ═══
    await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    // D10 ข้อ 10 — ฝั่งซื้อทุกชนิดคิดต่อบรรทัด (สมุด DOCUMENT)
    const inSide: Any[] = [];
    for (const dt of ["PURCHASE", "EXPENSE", "PURCHASE_ORDER"]) {
      const d = await exp.createExpenseDoc({ tenantId: tid, systemId: S, docType: dt, contactId: vend.id, vatMode: "EXCLUDE", issueDate: today, dueDate: today, lines: L3.map((l) => ({ ...l, lineKind: null })), createdById: owner.id });
      inSide.push([dt, ...pick(await row(d.id))]);
    }
    eq("D10.1", "สมุด DOCUMENT: บันทึกซื้อ · ค่าใช้จ่าย · ใบสั่งซื้อ = ต่อบรรทัด 3,150 / 222 / 3,372 · สำเนา LINE (เท่าก่อน TAXOPT)", inSide, ["PURCHASE", "EXPENSE", "PURCHASE_ORDER"].map((dt) => [dt, 3150, 222, 3372, "LINE"]));
    const outQ = await mkDoc("QUOTATION");
    eq("D10.2", "positive control: ใบเสนอราคา (ฝั่งขาย) ใต้ DOCUMENT = 221 · DOCUMENT", pick(await row(outQ.id)), [3150, 221, 3371, "DOCUMENT"]);
    // D11 ข้อ 11 — ใบลดหนี้บางส่วนหลายใบของใบ DOCUMENT ไม่เกิน VAT ใบเดิม
    const ti = await mkDoc("TAX_INVOICE");
    await acc.issueDocument(tid, S, ti.id);
    const cns: Any[] = [];
    for (let i = 0; i < 3; i++) {
      const c = await acc.createDocument({ tenantId: tid, systemId: S, docType: "CREDIT_NOTE", contactId: cust.id, vatMode: "EXCLUDE", issueDate: today, dueDate: today, lines: [L3[i]], createdById: owner.id, sourceDocId: ti.id, adjustReason: `คืนรายการ ${i + 1}`, adjustReasonCode: "CN_SERVICE_DEFECT" });
      const r = await acc.issueDocument(tid, S, c.id);
      const x = await row(c.id);
      cns.push([r.ok, x.vatAmount, x.grandTotal]);
    }
    eq("D11.1", "ใบกำกับ 3 × 1,050 (VAT 221) · ใบลดหนี้ทีละรายการ 3 ใบ ⇒ VAT 74 · 74 · 73 (ใบสุดท้ายถูกตัดให้ Σ = 221) · ยอด 1,124 · 1,124 · 1,123 (Σ 3,371 = ใบเดิม)", cns, [[true, 74, 1124], [true, 74, 1124], [true, 73, 1123]]);
    const jCn = await prisma.accountJournalEntry.findMany({ where: { systemId: S, refId: { in: (await prisma.accountDocument.findMany({ where: { systemId: S, docType: "CREDIT_NOTE", sourceDocId: ti.id }, select: { id: true } })).map((d: Any) => d.id) } }, include: { lines: { include: { account: { select: { code: true } } } } } });
    let cn2200 = 0;
    for (const e of jCn) for (const l of e.lines) if (l.account.code === "2200") cn2200 += l.debit - l.credit;
    eq("D11.2", "JV ใบลดหนี้ทั้งสาม: Dr 2200 รวม 221 (= VAT ใบเดิม · ไม่เกิน)", cn2200, 221);
    // D12 ข้อ 5 — เอกสารของหอ = ต่อบรรทัดเสมอ (ตรงบิลค่าเช่า) · ยิงซ้ำหลังเปลี่ยนวิธีปัดไม่ชน
    const DC: Any = await import("@/lib/modules/dorm/calc" as string);
    const unit = await prisma.businessUnit.create({ data: { tenantId: tid, type: "DORM", name: "หอ F2", slug: `f2-dorm-${stamp}`, status: "ACTIVE" } });
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: S, linkedKind: "BUSINESS", linkedId: unit.id } });
    const bill = DC.computeBill({ lines: [1050, 1050, 1050].map((a, i) => ({ code: `ELEC${i}`, labelTh: `ค่าไฟ ${i}`, amountSatang: a, taxKind: "VAT7" })), vat: { registered: true, pricesIncludeVat: false } });
    const dIn = { tenantId: tid, systemId: S, unitId: unit.id, docType: "INVOICE", refType: "DormBill", refId: `f2-${stamp}`, lines: L3.map((l) => ({ description: l.description, qty: 1, unitPrice: l.unitPrice, vatRateBp: 700 })), vatMode: "EXCLUDE", issueDate: today, dueDate: today, draft: false, note: null, adjustReason: null, sourceDocId: null, createdById: owner.id, resolveContactId: async () => cust.id };
    const d1 = await acc.dormUpsertDocument(dIn);
    eq("D12.1", "สมุด DOCUMENT: ใบแจ้งหนี้ที่หอสร้าง = ต่อบรรทัด 3,150 / 222 / 3,372 · สำเนา LINE · ตรงบิลค่าเช่า computeBill ทุกสตางค์", [d1.ok, d1.subTotal, d1.vatAmount, d1.grandTotal, d1.ok ? (await row(d1.docId)).vatRounding : null, bill.vatSatang, bill.totalSatang], [true, 3150, 222, 3372, "LINE", 222, 3372]);
    await acc.setVatRounding(ctx, "LINE", owner.id);
    const d2 = await acc.dormUpsertDocument(dIn);
    await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    const d3 = await acc.dormUpsertDocument(dIn);
    eq("D12.2", "ยิงซ้ำเลขอ้างอิงเดิมหลังเปลี่ยนวิธีปัด (LINE แล้ว DOCUMENT) ⇒ ใบเดิม created:false ทั้งสองครั้ง (ไม่ใช่ IDEMPOTENCY_CONFLICT)", [d2.ok, d2.created, d2.docId === d1.docId, d3.ok, d3.created, d3.docId === d1.docId], [true, false, true, true, false, true]);
  }
} catch (e) {
  chk("FATAL", "ชุดทดสอบล้มกลางทาง", false, "no throw", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 6).join("\n")}` : String(e));
} finally {
  if (tid && !KEEP) await purgeTenant(tid).catch((e: unknown) => console.log("purge fail", e));
  const bad = cks.filter((c) => !c.ok);
  console.log(`\nสรุป TAXOPT F2: ผ่าน ${cks.length - bad.length}/${cks.length}${bad.length ? ` · ตก ${bad.map((c) => c.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-acc-v2-taxopt-f2", passed: cks.length - bad.length, total: cks.length, failed: bad.map((c) => c.id) })}`);
  await prisma.$disconnect();
  process.exit(bad.length ? 1 : 0);
}
