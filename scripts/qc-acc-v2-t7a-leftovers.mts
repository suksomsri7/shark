// QC ACC T7a (เลน 1 · 19 พ.ย.) — ของเก็บตก T5: ใบตัดหนี้สูญไม่ใช่ "ชำระแล้ว" (แท็บ/ตัวนับ flyout/โปรไฟล์ผู้ติดต่อ/หน้าหลัก) · ช่องสาขาบนฟอร์มเอกสาร
//   ร้านทดสอบแยก (ลบตอนจบ · KEEP=1 = เก็บไว้ดูหน้าจอ)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-t7a-leftovers.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-t7a-leftovers");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown, sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 900)}`}`);
};
const eq = (id: string, n: string, act: unknown, exp: unknown, sev: Sev = "CRITICAL") => chk(id, n, JSON.stringify(act) === JSON.stringify(exp), exp, act, sev);
const KEEP = process.env.KEEP === "1";
const F: Any = await import("./qc-acc-v2-wht-fixture.mts" as string);
const acc: Any = await import("@/lib/modules/account/service" as string);
const BD: Any = await import("@/lib/modules/account/bad-debt" as string);
const TABS: Any = await import("@/lib/modules/account/list-tabs" as string);
const CP: Any = await import("@/lib/modules/account/contact-profile" as string);
const DASH: Any = await import("@/lib/modules/account/dashboard" as string);
const BR: Any = await import("@/lib/modules/account/branches" as string);
const clock: Any = await import("@/lib/modules/account/clock" as string);

async function invoice(S: Any, contactId: string, ymd: string, satang: number) {
  const iv = await acc.createDocument({ tenantId: S.tid, systemId: S.SYS, docType: "INVOICE", contactId, issueDate: new Date(`${ymd}T10:00:00+07:00`), dueDate: new Date(`${ymd}T10:00:00+07:00`), vatMode: "NONE", lines: [{ description: "ค่าบริการ", qty: 1, unitPrice: satang, vatRateBp: 0 }], createdById: S.owner.id });
  const r = await acc.issueDocument(S.tid, S.SYS, iv.id, { ack: { codes: ["SALE_WITHOUT_VAT_REGISTERED", "TAX_INVOICE_NOT_VAT_REGISTERED", "BUYER_TAX_ID_MISSING"], actorId: S.owner.id } });
  if (r && r.ok === false) throw new Error(`issue ${ymd}: ${r.reason}`);
  return iv.id as string;
}

let tid = "";
let prisma: Any = null;
try {
  const S = await F.setupWhtShop("QC T7a ของเก็บตก", "qc-t7a-left");
  tid = S.tid;
  prisma = S.prisma;
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(clock.accountNow()).slice(0, 7);
  const d = (n: number) => `${ym}-${String(n).padStart(2, "0")}`;
  const ack = { codes: ["BAD_DEBT_TAX_CONDITIONS"], actorId: S.owner.id, via: "test" };
  // ใบ A ตัดหนี้สูญทั้งใบ · ใบ B รับเงินครบ · ใบ C รับครึ่ง + ตัดส่วนที่เหลือ (ตัดหนี้สูญบางส่วน)
  const A = await invoice(S, S.cust.id, d(1), 100_000);
  const B = await invoice(S, S.cust.id, d(1), 200_000);
  const C = await invoice(S, S.cust.id, d(1), 300_000);
  await acc.recordPayment(S.tid, S.SYS, B, { paidAt: new Date(`${d(2)}T11:00:00+07:00`), channel: "TRANSFER", financeAccountId: S.bank.id, amount: 200_000, createdById: S.owner.id, idempotencyKey: `t7a-b-${S.tid}` });
  await acc.recordPayment(S.tid, S.SYS, C, { paidAt: new Date(`${d(2)}T11:00:00+07:00`), channel: "TRANSFER", financeAccountId: S.bank.id, amount: 150_000, createdById: S.owner.id, idempotencyKey: `t7a-c-${S.tid}` });
  const wa = await BD.writeOffBadDebt(S.ctx, { documentId: A, date: new Date(`${d(3)}T12:00:00+07:00`), createdById: S.owner.id, ack });
  const wc = await BD.writeOffBadDebt(S.ctx, { documentId: C, date: new Date(`${d(3)}T12:00:00+07:00`), createdById: S.owner.id, ack });
  eq("L0", "ตั้งต้น: ตัดหนี้สูญ A ทั้งใบ · C ส่วนที่เหลือ → ทั้งสองใบสถานะในฐาน PAID", [wa.ok, wa.status, wc.ok, wc.status], [true, "PAID", true, "PAID"]);

  const tabs = TABS.LIST_TABS.INVOICE;
  const counts = await acc.computeListTabCounts(S.tid, S.SYS, "INVOICE", tabs, {});
  eq("L1.1", "ตัวนับแท็บใบแจ้งหนี้: ชำระแล้ว 1 (ใบ B) · ตัดหนี้สูญ 2 (A, C) · ทั้งหมด 3", [counts.paid, counts.bad_debt, counts.all], [1, 2, 3]);
  const sum = tabs.filter((t: Any) => t.key !== "all").reduce((n: number, t: Any) => n + (counts[t.key] ?? 0), 0);
  eq("L1.2", "ผลรวมทุกแท็บ (ไม่รวม 'ทั้งหมด') = ทั้งหมด — ไม่มีใบหายหรือนับซ้ำ", sum, counts.all);
  const page = async (key: string) => (await acc.listDocumentsPaged(S.tid, S.SYS, { docType: "INVOICE", ...TABS.tabToFilter("INVOICE", key), pageSize: 50, skipStatusCounts: true })).rows.map((r: Any) => r.id).sort();
  eq("L1.3", "รายการแท็บชำระแล้ว = B · แท็บตัดหนี้สูญ = A, C (ตัวกรองเดียวกับตัวนับ)", [await page("paid"), await page("bad_debt")], [[B], [A, C].sort()]);
  const tabDef = tabs.find((t: Any) => t.key === "bad_debt");
  eq("L1.4", "แท็บตัดหนี้สูญซ่อนเมื่อไม่มีรายการ (ร้านทั่วไปเห็นชุดแท็บตามแบบ f3)", [tabDef?.label, tabDef?.hideWhenZero], ["ตัดหนี้สูญ", true]);
  const legacy = await acc.listDocuments(S.tid, S.SYS, "INVOICE", { tab: "paid", take: 50 });
  eq("L1.5", "listDocuments(tab=paid) แบบเดิมก็ไม่นับใบตัดหนี้สูญ", legacy.map((r: Any) => r.id), [B]);
  const fly = await acc.accountFlyoutCounts(S.tid, S.SYS);
  eq("L1.6", "ตัวนับเมนู flyout: INVOICE:paid 1 · พ้นกำหนดไม่รับใบตัดหนี้สูญ (0)", [fly["INVOICE:paid"], fly["INVOICE:overdue"]], [1, 0]);

  const prof = await CP.contactProfile(S.ctx, S.cust.id, { base: "/x", asOf: clock.accountNow() });
  const lab = (id: string) => prof.recentDocs.find((r: Any) => r.id === id)?.statusLabel;
  eq("L2.1", "โปรไฟล์ผู้ติดต่อ (เอกสารล่าสุด): A/C 'ตัดหนี้สูญ' (งบ query เต็ม — จำนวนแยกทั้งใบ/บางส่วนไม่ได้) · B 'ชำระแล้ว'", [lab(A), lab(C), lab(B)], ["ตัดหนี้สูญ", "ตัดหนี้สูญ", acc.STATUS_LABEL.PAID]);
  const profDocs = await CP.contactProfile(S.ctx, S.cust.id, { base: "/x", asOf: clock.accountNow(), tab: "docs" });
  const lab2 = (id: string) => profDocs.docsTab?.rows.find((r: Any) => r.id === id)?.statusLabel;
  eq("L2.2", "โปรไฟล์ผู้ติดต่อ (แท็บเอกสาร): ป้ายเดียวกัน", [lab2(A), lab2(C), lab2(B)], ["ตัดหนี้สูญ", "ตัดหนี้สูญ", acc.STATUS_LABEL.PAID]);
  const recent = await DASH.recentDocuments(S.ctx, 10);
  const lab3 = (id: string) => recent.find((r: Any) => r.id === id)?.statusLabel;
  eq("L2.3", "หน้าหลัก (เอกสารล่าสุด): A/C 'ตัดหนี้สูญ' · B 'ชำระแล้ว'", [lab3(A), lab3(C), lab3(B)], ["ตัดหนี้สูญ", "ตัดหนี้สูญ", acc.STATUS_LABEL.PAID]);

  // ── ช่องสาขาบนฟอร์ม (ตัวเดียวกับ REST/เลขา) ──
  const none = await BR.loadBranches(S.ctx);
  eq("L3.1", "ร้านไม่มีสาขา → ไม่มีรายการให้เลือก (ฟอร์มไม่แสดงช่อง)", none.branches.length, 0);
  const sv = await BR.saveBranches(S.ownerActor, S.ctx, { branches: [{ code: "00001", name: "สาขาภูเก็ต" }] });
  const setup = await BR.loadBranches(S.ctx);
  eq("L3.2", "ตั้งสาขา 00001 → ตัวเลือกของฟอร์ม = สำนักงานใหญ่ + สาขา 00001", [sv.ok, setup.all.map((b: Any) => b.code), BR.branchLabelTh(setup.all[1])], [true, ["00000", "00001"], "สาขาที่ 00001 (สาขาภูเก็ต)"]);
  const draft = await acc.createDocument({ tenantId: S.tid, systemId: S.SYS, docType: "INVOICE", contactId: S.cust.id, issueDate: new Date(`${d(5)}T10:00:00+07:00`), vatMode: "NONE", lines: [{ description: "x", qty: 1, unitPrice: 1000, vatRateBp: 0 }], createdById: S.owner.id });
  const set1 = await BR.setDocumentBranch(S.ctx, draft.id, "00001");
  const set0 = await BR.setDocumentBranch(S.ctx, A, "00001");
  eq("L3.3", "ร่างตั้งสาขาได้ · ใบที่ออกเลขแล้วเปลี่ยนสาขาไม่ได้", [set1.ok, set1.branchCode, set0.ok], [true, "00001", false]);
  const home = await BR.setDocumentBranch(S.ctx, draft.id, "00000");
  eq("L3.4", "เลือกสำนักงานใหญ่ (สาขาตั้งต้น) = เก็บ null", [home.ok, (await prisma.accountDocument.findFirst({ where: { id: draft.id }, select: { branchCode: true } })).branchCode], [true, null]);
} catch (e) {
  chk("X", "ไม่มี exception", false, "no error", String((e as Error)?.stack ?? e));
} finally {
  if (prisma) await F.keepOrPurge(prisma, tid, KEEP);
  if (prisma) await prisma.$disconnect();
}

const fl = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7a ของเก็บตก =====\nผ่าน ${cks.length - fl.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - fl.length, findings: fl.map((c) => c.id) })}`);
process.exit(fl.length ? 1 : 0);
