// QC ACC T6.9 (เลน 2 · T6b) — ตลาดออนไลน์: จับคอลัมน์เอง → ตรวจ → ร่าง → ลงบัญชี (ยอดขายเต็ม · ค่าธรรมเนียม · ยอดโอน) · ภาษีซื้อเมื่อมีใบกำกับ · ผลต่าง · กันซ้ำ · ยกเลิก
// design note ledger/wo-notes/T6.9.md · ร้านของตัวเอง "QC T6.9 ตลาดออนไลน์"
// 🔴 ไฟล์ในข้อสอบนี้ "สร้างเองสำหรับข้อสอบ" — ไม่ใช่รูปแบบจริงของแพลตฟอร์มใด (ระบบไม่มีรูปแบบสำเร็จรูปที่ยืนยันแล้ว)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-marketplace.mts
//
// เฉลยมือ (สตางค์ · VAT 7% รวมในราคา · ปัดครึ่งขึ้น):
//   A1 1,070.00 · ส่วนลดแพลตฟอร์ม 50.00 · คอม 53.50 · ค่าบริการ 21.40 · โอน 995.10
//   A2   535.00 · ส่วนลดร้าน 35.00 · คอม 25.00 · ค่าบริการ 10.00 · โอน 465.00
//   A3   214.00 · คอม 10.70 · ค่าบริการ 4.28 · ค่าขนส่ง 32.10 · โอน 166.92
//   ยอดขาย 181,900 · ส่วนลดร้าน 3,500 · ฐาน (รวม VAT) 178,400 · ภาษีขาย 178,400×7/107 = 11,671.03 → 11,671 · รายได้ 166,729
//   ค่าธรรมเนียม (คอม 8,920 + บริการ 3,568) = 12,488 · ค่าขนส่ง 3,210 · โอน 162,702 · ผลต่าง 0
//   ใบกำกับค่าธรรมเนียม RECEIVED ⇒ ภาษีซื้อ 12,488×7/107 = 816.97 → 817 · ค่าขนส่ง 3,210×7/107 = 210 ⇒ Dr 6520 11,671 · 6530 3,000 · 1150 1,027
//   ไฟล์ 2: A1 (ซ้ำ ข้าม) + A4 ขาย 100.00 คอม 5.00 โอน 90.00 ⇒ ผลต่าง 5.00 ค้างพัก ⇒ ต้องติ๊กยืนยัน MKT_PAYOUT_DIFFERENCE
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-marketplace");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]|ถูกกฎหมาย/;
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const MK: Any = await import("@/lib/modules/account/marketplace" as string);
const fin: Any = await import("@/lib/modules/account/finance" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.9 ตลาดออนไลน์";
const HEAD = "Order ID,Order Date,Item Price,Seller Voucher,Platform Voucher,Commission Fee,Service Fee,Shipping Fee,Payout";
const FILE1 = [HEAD, 'A1,01/09/2026,"1,070.00",0,50.00,53.50,21.40,0,995.10', "A2,02/09/2026,535.00,35.00,0,25.00,10.00,0,465.00", "A3,02/09/2026,214.00,0,0,10.70,4.28,32.10,166.92"].join("\n");
const FILE2 = [HEAD, 'A1,01/09/2026,"1,070.00",0,50.00,53.50,21.40,0,995.10', "A4,03/09/2026,100.00,0,0,5.00,0,0,90.00"].join("\n");
const MAP = { orderId: "Order ID", orderDate: "Order Date", sale: "Item Price", voucherSeller: "Seller Voucher", voucherPlatform: "Platform Voucher", commission: "Commission Fee", platformFee: "Service Fee", shipping: "Shipping Fee", payout: "Payout" };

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

let tid = "";
const users: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t69-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t69-${stamp}@qc.local`, name: "เจ้าของ T6.9" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.9")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านขายออนไลน์", vatRegistered: true, vatRateBp: 700, taxId: "0105561000069", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const bank = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคารรับเงินแพลตฟอร์ม", bankName: "ทดสอบ", accountNo: "123-4-56789-0" });
  const bankLedger = (await prisma.accountFinance.findFirst({ where: { id: bank.id }, select: { ledgerAccountId: true } })).ledgerAccountId;

  // ── M1 ไม่มีการจับคอลัมน์ / ตรวจการจับ ──
  const noMap = await MK.previewSettlement(ctx, "SHOPEE", FILE1);
  chk("M1.1", "ยังไม่จับคอลัมน์ = เหตุผลไทย (ไม่มีรูปแบบสำเร็จรูป)", noMap.ok === false && /ยังไม่ได้จับคอลัมน์/.test(noMap.reason) && Object.keys(MK.VERIFIED_PRESETS).length === 0, "reason", noMap);
  const bad = await MK.saveMapping(ctx, "SHOPEE", { columns: { orderId: "Order ID" } }, owner.id);
  chk("M1.2", "ขาดคอลัมน์ยอดขาย = บันทึกไม่ได้", bad.ok === false && /ยอดขาย/.test(bad.reason), "reason", bad);
  const saved = await MK.saveMapping(ctx, "SHOPEE", { columns: MAP, bankFinanceId: bank.id, feeTaxInvoice: "PENDING" }, owner.id);
  chk("M1.3", "บันทึกการจับคอลัมน์ + บัญชีรับเงิน", saved.ok === true, true, saved);

  // ── M2 ตรวจไฟล์ (ยอดมือ) ──
  const pv = await MK.previewSettlement(ctx, "SHOPEE", FILE1);
  const t = pv.totals;
  chk("M2.1", "ยอดรวม: ขาย 181,900 · ส่วนลดร้าน 3,500 · ฐาน 178,400 · ภาษีขาย 11,671 · ค่าธรรมเนียม 12,488 · ขนส่ง 3,210 · โอน 162,702 · ผลต่าง 0",
    pv.newRows === 3 && t.sale === 181_900 && t.voucherSeller === 3_500 && t.voucherPlatform === 5_000 && t.saleNet === 178_400 && t.outputVat === 11_671 && t.fees === 12_488 && t.commission === 8_920 && t.platformFee === 3_568 && t.shipping === 3_210 && t.payout === 162_702 && t.difference === 0 && t.feeInputVat === 0, "hand", t);
  const codes = pv.warnings.map((w: Any) => w.code).sort();
  chk("M2.2", "คำเตือน: ยอดขายเต็ม · ไม่มีรูปแบบยืนยัน · ภาษีซื้อรอใบกำกับ · หัก ณ ที่จ่าย · ส่วนลด (ไม่มีผลต่าง)", JSON.stringify(codes) === JSON.stringify(["MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_GROSS_SALES_BASE", "MKT_PRESET_NOT_VERIFIED", "MKT_VOUCHER_FUNDER", "MKT_WHT_ON_PLATFORM_FEE"]), "5 codes", codes);
  const W: Any = await import("@/lib/core/settings/legal/warnings" as string);
  const defs = ["MKT_GROSS_SALES_BASE", "MKT_FEE_INPUT_VAT_NEEDS_INVOICE", "MKT_WHT_ON_PLATFORM_FEE", "MKT_VOUCHER_FUNDER", "MKT_PAYOUT_DIFFERENCE", "MKT_PRESET_NOT_VERIFIED"].map((c) => W.LEGAL_WARNINGS[c]);
  chk("M2.3", "ป้าย: ฐานเต็ม [U] · ภาษีซื้อ [V] · หัก ณ ที่จ่าย [U] · ส่วนลด [U] · ผลต่าง/รูปแบบ = ค่าเริ่มต้นของระบบ [S] · ข้อความ [U] มีคำต่อท้ายค่าเริ่มของระบบ · ไม่มี path ภายใน",
    defs.map((d: Any) => d.tag).join(",") === "U,V,U,U,S,S" && pv.warnings.filter((w: Any) => w.tag === "U").every((w: Any) => w.messageTh.endsWith(W.SYSTEM_DEFAULT_SUFFIX_TH ?? "")) && pv.warnings.every((w: Any) => !FORBID.test(`${w.messageTh} ${w.lawTh ?? ""}`)), "tags", defs.map((d: Any) => d.tag));
  const p = MK.parseSettlementCsv("Order ID,Item Price\nX1,abc\nX1,10\n", { orderId: "Order ID", sale: "Item Price" });
  chk("M2.4", "แถวอ่านไม่ออก/เลขคำสั่งซื้อซ้ำในไฟล์ = รายงานต่อแถว", p.errors.length === 1 && p.rows.length === 1 && p.rows[0].payout === 1000, "1 err", p);

  // ── M3 นำเข้าเป็นร่าง + กันซ้ำ ──
  const im1 = await MK.importSettlement(ctx, "SHOPEE", { fileName: "shopee-sep.csv", text: FILE1 }, owner.id);
  const jvBefore = await prisma.accountJournalEntry.count({ where: { systemId: SYS } });
  chk("M3.1", "นำเข้าเป็นร่าง 3 คำสั่งซื้อ · ยังไม่มีใบสำคัญใหม่", im1.ok && im1.rows === 3 && (await prisma.accountMarketplaceImport.findFirst({ where: { id: im1.importId } })).status === "DRAFT" && (await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "AccountMarketplaceImport" } })) === 0, "draft", im1);
  const again = await MK.importSettlement(ctx, "SHOPEE", { fileName: "shopee-sep.csv", text: FILE1 }, owner.id);
  chk("M3.2", "ไฟล์เดิมซ้ำ = ปฏิเสธ", again.ok === false && /นำเข้าไปแล้ว/.test(again.reason), "dup", again);

  // ── M4 ลงบัญชี (ภาษีซื้อยังไม่ได้ใบกำกับ) ──
  const post1 = await MK.postImport(ctx, im1.importId, { date: new Date("2026-09-03T12:00:00+07:00") }, owner.id);
  const e1 = post1.ok ? await prisma.accountJournalEntry.findFirst({ where: { id: post1.entryId }, include: { lines: { include: { account: { select: { code: true } } } } } }) : null;
  const byCode = (e: Any) => {
    const m: Record<string, { dr: number; cr: number }> = {};
    for (const l of e?.lines ?? []) {
      const k = l.account.code;
      m[k] = m[k] ?? { dr: 0, cr: 0 };
      m[k].dr += l.debit;
      m[k].cr += l.credit;
    }
    return m;
  };
  const m1 = byCode(e1);
  const bankCode = (await prisma.accountLedger.findFirst({ where: { id: bankLedger } })).code;
  chk("M4.1", "ใบสำคัญ: Dr 1141 178,400 / Cr 4000 166,729 · Cr 2200 11,671 · Dr 6520 12,488 · Dr 6530 3,210 · Dr ธนาคาร 162,702 · พักคงเหลือ 0 · ไม่มีภาษีซื้อ",
    post1.ok && m1["1141"]?.dr === 178_400 && m1["1141"]?.cr === 12_488 + 3_210 + 162_702 && m1["4000"]?.cr === 166_729 && m1["2200"]?.cr === 11_671 && m1["6520"]?.dr === 12_488 && m1["6530"]?.dr === 3_210 && m1[bankCode]?.dr === 162_702 && !m1["1150"], "hand", m1);
  const led = await prisma.accountLedger.findMany({ where: { systemId: SYS, code: { in: ["1141", "6520", "6530"] } }, select: { code: true, name: true } });
  const mapRows = await prisma.accountMapping.findMany({ where: { systemId: SYS, key: { in: ["MKT_CLEARING_SHOPEE", "MKT_FEE", "MKT_SHIPPING"] } } });
  chk("M4.2", "บัญชีใหม่ 1141/6520/6530 + mapping สร้างในสมุดนี้เมื่อใช้ครั้งแรก", led.length === 3 && mapRows.length === 3, 3, { led, n: mapRows.length });
  chk("M4.3", "ลงซ้ำ = ปฏิเสธ (ลงบัญชีแล้ว) · ใบสำคัญ 1 ใบ", (await MK.postImport(ctx, im1.importId, {}, owner.id)).ok === false && (await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "AccountMarketplaceImport", refId: im1.importId } })) === 1, 1, "");
  void jvBefore;

  // ── M5 ยกเลิก (กลับรายการ) → นำเข้าใหม่ + ใบกำกับค่าธรรมเนียม RECEIVED ──
  const v1 = await MK.voidImport(ctx, im1.importId, "ไฟล์ผิดงวด", owner.id);
  const rev = await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, reversalOfId: post1.entryId } });
  chk("M5.1", "ยกเลิกที่ลงแล้ว = ใบกลับรายการ · เลขคำสั่งซื้อถูกปล่อย", v1.ok && !!rev && (await prisma.accountMarketplaceRow.count({ where: { importId: im1.importId } })) === 0, "reversed", { v1, rev: !!rev });
  const im2 = await MK.importSettlement(ctx, "SHOPEE", { fileName: "shopee-sep-v2.csv", text: FILE1 }, owner.id);
  await MK.setImportFeeInvoice(ctx, im2.importId, "RECEIVED", owner.id);
  const post2 = await MK.postImport(ctx, im2.importId, {}, owner.id);
  const m2 = byCode(await prisma.accountJournalEntry.findFirst({ where: { id: post2.entryId }, include: { lines: { include: { account: { select: { code: true } } } } } }));
  const e2 = await prisma.accountJournalEntry.findFirst({ where: { id: post2.entryId } });
  chk("M5.2", "นำเข้าใหม่ได้หลังยกเลิก · ได้ใบกำกับ ⇒ Dr 6520 11,671 · 6530 3,000 · 1150 1,027 · วันที่ลง = วันคำสั่งซื้อล่าสุด (2026-09-02)",
    im2.ok && post2.ok && m2["6520"]?.dr === 11_671 && m2["6530"]?.dr === 3_000 && m2["1150"]?.dr === 1_027 && new Date(e2.date.getTime() + 7 * 3600_000).toISOString().slice(0, 10) === "2026-09-02", "hand", m2);

  // ── M6 ไฟล์ที่ 2: ซ้ำบางแถว + ผลต่างยอดโอน (ต้องยืนยัน) ──
  const pv2 = await MK.previewSettlement(ctx, "SHOPEE", FILE2);
  chk("M6.1", "A1 ซ้ำ (ข้าม) · A4 ใหม่ · ผลต่าง 500 · มีคำเตือนผลต่าง", pv2.newRows === 1 && pv2.duplicateRows === 1 && pv2.totals.difference === 500 && pv2.warnings.some((w: Any) => w.code === "MKT_PAYOUT_DIFFERENCE" && w.ack), "diff", pv2.totals);
  const im3 = await MK.importSettlement(ctx, "SHOPEE", { fileName: "shopee-a4.csv", text: FILE2 }, owner.id);
  const noAck = await MK.postImport(ctx, im3.importId, {}, owner.id);
  const withAck = await MK.postImport(ctx, im3.importId, { acknowledge: ["MKT_PAYOUT_DIFFERENCE"] }, owner.id);
  const m3 = byCode(await prisma.accountJournalEntry.findFirst({ where: { id: withAck.entryId }, include: { lines: { include: { account: { select: { code: true } } } } } }));
  chk("M6.2", "ไม่ติ๊ก = ไม่ลง · ติ๊กแล้ว = ลง · พักค้าง Dr−Cr = 500", noAck.ok === false && noAck.warnings?.[0]?.code === "MKT_PAYOUT_DIFFERENCE" && withAck.ok && m3["1141"].dr - m3["1141"].cr === 500, 500, { noAck, m3 });
  const imps = await MK.listImports(ctx);
  chk("M6.3", "รายการนำเข้า 3 (ยกเลิก 1 · ลงแล้ว 2)", imps.length === 3 && imps.filter((i: Any) => i.status === "POSTED").length === 2 && imps.filter((i: Any) => i.status === "VOIDED").length === 1, 3, imps.map((i: Any) => i.status));
  const aud = await prisma.auditLog.count({ where: { tenantId: tid, action: { startsWith: "account.marketplace." } } });
  chk("M6.4", "AuditLog ทุกขั้น (mapping · import ×3 · post ×2 · void · fee_invoice)", aud >= 8, ">=8", aud);
  chk("M7.1", "API ของแพลตฟอร์ม = อินเทอร์เฟซเท่านั้น (ไม่มีตัวที่เปิด)", MK.MARKETPLACE_API_PROVIDERS.length === 0, 0, MK.MARKETPLACE_API_PROVIDERS.length);
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) await purgeTenant(tid);
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6.9 ตลาดออนไลน์: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
