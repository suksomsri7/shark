// ถ่ายภาพหน้าจอจริงของงานบัญชี V2 — เดสก์ท็อป 1440×900 + มือถือ 390×844 (fullPage)
//
// ใช้:
//   bash scripts/acc-v2-serve.sh                       # ต้องมีเซิร์ฟเวอร์ก่อน (production build)
//   pnpm exec tsx scripts/visual-acc-v2.mts 0.1        # ถ่ายหน้าของ WO 0.1
//   pnpm exec tsx scripts/visual-acc-v2.mts 0.1 --assert   # + อ่านตัวเลขจาก data-testid มาเทียบเฉลย
//   bash scripts/acc-v2-serve.sh stop
//
// 🔴 ชื่อไฟล์จงใจไม่ขึ้นต้นด้วย `qc-` — ชุดนี้ต้องมี build + เซิร์ฟเวอร์ + chromium ซึ่ง CI ไม่มี
//    (บทเรียน 31 ส.ค.: ตั้งชื่อ qc-* แล้ว qc:all แดงถาวร)
// 🔴 session ที่ mint ต้องถูกลบทิ้งเสมอ — ปักธง userAgent = "qc-visual-acc-v2"
// 🔴 ชื่อคุกกี้ผูกกับ APP_ENV: dev/http = `shark_session` · https = `__Host-shark_session`

import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
// tsconfig ไม่ได้เปิด allowImportingTsExtensions → import แบบ static ที่ลงท้าย .mts จะ typecheck ไม่ผ่าน
// ⇒ โหลดแบบ dynamic (tsx resolve ตอนรันได้ปกติ) แล้วประกาศชนิดไว้เอง
const accEnv = (await import("./acc-v2-env.mts" as string)) as {
  loadQcEnv: () => { databaseUrl: string; host: string };
  QC: {
    tenantName: string;
    tenantSlug: string;
    ownerEmail: string;
    ownerName: string;
    expectedPath: string;
    shotsDir: string;
    today: string;
    asOfIso: string;
  };
};
const { loadQcEnv, QC } = accEnv;

loadQcEnv();

const WO = (process.argv[2] ?? "0.1").replace(/^-+/, "");
const ASSERT = process.argv.includes("--assert");
/** WO 9.3 Part F — วัดเวลาโหลดหน้าจริง (ปิดไว้เป็นค่าเริ่มต้น: ทำให้ทุกหน้าโหลด 2 รอบ = ช้าขึ้นเท่าตัว) */
const PERF_TIMING = process.env.PERF_TIMING === "1";
const PERF_MS_BUDGET = 1500;
const pageTimings: { name: string; path: string; device: string; ms: number }[] = [];
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3215";

if (!existsSync(QC.expectedPath)) {
  console.error(`❌ ไม่พบเฉลย ${QC.expectedPath} — รัน seed ก่อน`);
  process.exit(2);
}
const E = JSON.parse(readFileSync(QC.expectedPath, "utf8"));
const SYS: string = E.systemId;

// ─────────── fixture ของ WO 1.3: "ร่าง" ใบแจ้งหนี้คุณณัฐพล 3 บรรทัดตาม g1 ───────────
// ต้องมีร่างจริงในฐานข้อมูล ภาพหน้า `/edit` ถึงจะมีตัวเลขให้ดู (ฟอร์มเปล่าพิสูจน์อะไรไม่ได้)
// สร้างผ่าน `createDocument` **ตัวเดียวกับที่ saveDraftAction เรียก** → ตัวเลขบนจอ = ตัวเลขที่ระบบคิดจริง
// สร้างใหม่ทุกครั้งที่ถ่าย แล้วลบทิ้งใน finally — DB QC กลับสภาพเดิมเป๊ะหลังรัน
// 🔴 ร่างนี้เป็น "ของชั่วคราวของกล้อง" — ต้องลบทิ้งเสมอเมื่อถ่ายเสร็จ ไม่งั้นตัวนับแท็บของ WO 1.1
//    (เฉลย acc-v2-expected.json: IV ทั้งหมด 51 · ร่าง 3) จะเพี้ยนไป 1 ใบ แล้ว qc-acc-v2-list ตกทันที
const FIXTURE_REF = "QC-VISUAL-1.3";
let fixtureDraftId = "";
let cleanupFixture: (() => Promise<void>) | null = null;
if (WO === "1.3") {
  const { prisma: db } = await import("@/lib/core/db");
  cleanupFixture = async () => {
    const stale = await db.accountDocument.findMany({
      where: { systemId: SYS, docType: "INVOICE", status: "DRAFT", reference: FIXTURE_REF },
      select: { id: true },
    });
    if (stale.length === 0) return;
    const ids = stale.map((d) => d.id);
    await db.accountDocumentLine.deleteMany({ where: { documentId: { in: ids } } });
    await db.accountAttachment.deleteMany({ where: { documentId: { in: ids } } });
    await db.accountDocument.deleteMany({ where: { id: { in: ids } } });
    console.log(`ลบร่าง fixture ของ WO 1.3 ${ids.length} ใบ (ตัวนับแท็บกลับเท่าเฉลย)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน
  const svc = await import("@/lib/modules/account/service");
  {
    const totals = svc.computeDocTotals({
      lines: [
        { qty: 2, unitPriceSatang: 990_000, vatRateBp: 700, whtRateBp: 300 },
        { qty: 2, unitPriceSatang: 120_000, vatRateBp: 700 },
        { qty: 1, unitPriceSatang: 107_103, vatRateBp: 700 },
      ],
      priceMode: "EXCL_VAT",
      vatRegistered: true,
      vatRateBp: 700,
    });
    const draft = await svc.createDocument({
      tenantId: E.tenantId,
      systemId: SYS,
      docType: "INVOICE",
      contactId: E.fixtures.contactNattapholId,
      issueDate: new Date(`${QC.today}T00:00:00.000Z`),
      dueDate: new Date("2026-10-14T00:00:00.000Z"),
      vatMode: totals.vatMode,
      vatTiming: "ON_ISSUE",
      lines: [
        { description: "ทริปสิมิลัน 3 วัน 2 คืน\nรวมอาหาร 6 มื้อ + ที่พักบนเรือ 2 คืน", qty: 2, unitName: "คน", unitPrice: 990_000, vatRateBp: 700 },
        { description: "ค่าเช่าอุปกรณ์ดำน้ำ", qty: 2, unitName: "วัน", unitPrice: 120_000, vatRateBp: 700 },
        { description: "เสื้อ SIAM DIVE", qty: 1, unitName: "ตัว", unitPrice: 107_103, vatRateBp: 700 },
      ],
      createdById: E.ownerUserId,
    });
    await svc.applyEditorExtras(E.tenantId, SYS, draft.id, {
      reference: FIXTURE_REF,
      priceMode: "EXCL_VAT",
      discountMode: "AMOUNT",
      salesUserId: null,
      tags: ["ทริปดำน้ำ", "ลูกค้าประจำ"],
      internalNote: "ลูกค้าจองผ่านไลน์ · ยืนยันที่นั่งแล้ว 18 ก.ย.",
      autoTaxInvoice: true,
      whtAmount: totals.whtTotal,
      lineWht: [
        { whtIncomeType: "M40_8", whtRateBp: 300 },
        { whtIncomeType: null, whtRateBp: null },
        { whtIncomeType: null, whtRateBp: null },
      ],
    });
    fixtureDraftId = draft.id;
  }
  console.log(`[fixture 1.3] ร่างใบแจ้งหนี้คุณณัฐพล = ${fixtureDraftId}\n`);
}

// ─────────── fixture ของ WO 1.4: ใบแจ้งหนี้ 24,900 (ออกแล้ว) + ร่างใบเสร็จที่อ้างถึง (ภาพ g2) ───────────
// ต้องเป็นของจริงในฐานข้อมูล ตัวเลขบนจอถึงจะพิสูจน์อะไรได้ — สร้างผ่าน service ตัวเดียวกับที่ action เรียก
// 🔴 ลบทิ้งเสมอใน finally: ใบแจ้งหนี้ที่ออกแล้วจะไปเพิ่มตัวนับแท็บของ WO 1.1 (เฉลย IV ทั้งหมด 51 ใบ)
const FIXTURE_REF_14 = "QC-VISUAL-1.4";
let fx14 = { invoiceId: "", receiptId: "", invoiceNo: "" };
if (WO === "1.4") {
  const { prisma: db } = await import("@/lib/core/db");
  const svc = await import("@/lib/modules/account/service");
  cleanupFixture = async () => {
    const stale = await db.accountDocument.findMany({
      where: { systemId: SYS, reference: FIXTURE_REF_14 },
      select: { id: true },
    });
    // ใบเสร็จ/เอกสารลูกที่อ้างใบแจ้งหนี้ fixture ต้องไปด้วย (relation + sourceDocId)
    const ids = stale.map((d) => d.id);
    const children = ids.length
      ? await db.accountDocument.findMany({ where: { systemId: SYS, sourceDocId: { in: ids } }, select: { id: true } })
      : [];
    const all = [...ids, ...children.map((c) => c.id)];
    if (all.length === 0) return;
    await db.accountJournalLine.deleteMany({ where: { entry: { systemId: SYS, refId: { in: all } } } });
    await db.accountJournalEntry.deleteMany({ where: { systemId: SYS, refId: { in: all } } });
    await db.accountDocumentPayment.deleteMany({ where: { documentId: { in: all } } });
    await db.accountDocumentRelation.deleteMany({ where: { OR: [{ fromId: { in: all } }, { toId: { in: all } }] } });
    await db.accountDocumentLine.deleteMany({ where: { documentId: { in: all } } });
    await db.accountDocument.updateMany({ where: { id: { in: all } }, data: { sourceDocId: null } });
    await db.accountDocument.deleteMany({ where: { id: { in: all } } });
    console.log(`ลบ fixture ของ WO 1.4 ${all.length} ใบ (ตัวนับแท็บ WO 1.1 กลับเท่าเฉลย)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน
  const inv = await svc.createDocument({
    tenantId: E.tenantId,
    systemId: SYS,
    docType: "INVOICE",
    contactId: E.fixtures.contactNattapholId,
    issueDate: new Date(`${QC.today}T00:00:00.000Z`),
    dueDate: new Date("2026-10-14T00:00:00.000Z"),
    vatMode: "EXCLUDE",
    vatTiming: "ON_ISSUE",
    lines: [
      { description: "ทริปสิมิลัน 3 วัน 2 คืน", qty: 2, unitName: "คน", unitPrice: 990_000, vatRateBp: 700 },
      { description: "ค่าเช่าอุปกรณ์ดำน้ำ", qty: 2, unitName: "วัน", unitPrice: 120_000, vatRateBp: 700 },
      { description: "เสื้อ SIAM DIVE", qty: 1, unitName: "ตัว", unitPrice: 107_103, vatRateBp: 700 },
    ],
    createdById: E.ownerUserId,
  });
  await svc.applyEditorExtras(E.tenantId, SYS, inv.id, {
    reference: FIXTURE_REF_14,
    priceMode: "EXCL_VAT",
    discountMode: "AMOUNT",
    salesUserId: null,
    tags: [],
    internalNote: null,
    autoTaxInvoice: false,
    whtAmount: 0,
    lineWht: [],
  });
  const issued = await svc.issueDocument(E.tenantId, SYS, inv.id);
  if (!issued.ok) throw new Error("fixture 1.4: ออกใบแจ้งหนี้ไม่สำเร็จ — " + issued.reason);
  const conv = await svc.convertDocument(E.tenantId, SYS, inv.id, "RECEIPT", E.ownerUserId);
  if (!conv.ok) throw new Error("fixture 1.4: แปลงเป็นใบเสร็จไม่สำเร็จ — " + conv.reason);
  fx14 = { invoiceId: inv.id, receiptId: conv.newId, invoiceNo: issued.docNo };
  console.log(`[fixture 1.4] ใบแจ้งหนี้ ${issued.docNo} = ${inv.id} · ร่างใบเสร็จ = ${conv.newId}\n`);
}

// ─────────── fixture ของ WO 1.5: หน้าเอกสาร V2 — ใช้ของที่ seed ไว้แล้วล้วน (อ่านอย่างเดียว ไม่สร้าง/ไม่ลบ) ───────────
// ใบแจ้งหนี้โรงแรมสิมิลันวิว (E.fixtures.invSimilanViewId — PARTIAL 124,500 / paid 62,250 · seed-acc-v2-qc.mts)
// + บันทึกค่าใช้จ่าย "ค่าน้ำมันเรือ มิ.ย." (PAID เต็มจำนวน) — ไม่มี id ผูกใน acc-v2-expected.json (ยังไม่ต้องใช้ที่อื่น)
// จึงหาแบบ deterministic ด้วย docType+desc ที่ seed สร้างซ้ำได้ทุกครั้งเหมือนกัน (idempotent seed)
let fx15 = { expensePaidId: "" };
if (WO === "1.5") {
  const { prisma: db } = await import("@/lib/core/db");
  const exp = await db.accountDocument.findFirst({
    where: {
      systemId: SYS,
      docType: "EXPENSE",
      status: "PAID",
      lines: { some: { description: { contains: "ค่าน้ำมันเรือ มิ.ย." } } },
    },
    select: { id: true, docNo: true },
  });
  if (!exp) throw new Error('fixture 1.5: ไม่พบบันทึกค่าใช้จ่าย "ค่าน้ำมันเรือ มิ.ย." (PAID) — รัน seed-acc-v2-qc ก่อน');
  fx15 = { expensePaidId: exp.id };
  console.log(`[fixture 1.5] ใบแจ้งหนี้โรงแรมสิมิลันวิว = ${E.fixtures.invSimilanViewId} · บันทึกค่าใช้จ่าย ${exp.docNo} = ${exp.id}\n`);
}


// ─────────── fixture ของ WO 1.7: ใบวางบิลรวม (§5.2 K) ───────────
// ต้องมีของจริงในฐานข้อมูล ภาพถึงจะพิสูจน์อะไรได้: ผู้ติดต่อชั่วคราว 1 ราย + ใบแจ้งหนี้ 6 ใบ
//   • 3 ใบแรก → เข้าใบวางบิล (ใช้ถ่ายหน้ารายละเอียด "เอกสารในกลุ่ม")
//   • 3 ใบหลัง → ปล่อยว่าง (ใช้ถ่ายฟอร์มสร้างที่ติ๊กครบ 3 ใบ + แถบ bulk ที่ติ๊ก 2 ใบ)
// 🔴 ลบทิ้งเสมอใน finally — ใบแจ้งหนี้ที่ออกแล้วจะไปเพิ่มตัวนับแท็บของ WO 1.1 (เฉลย IV ทั้งหมด 51 ใบ)
const FIXTURE_REF_17 = "QC-VISUAL-1.7";
let fx17 = { contactId: "", bnId: "", bnDocNo: "", freeIds: [] as string[], freeDocNos: [] as string[], freeSum: 0, groupSum: 0 };
if (WO === "1.7") {
  const { prisma: db } = await import("@/lib/core/db");
  const svc = await import("@/lib/modules/account/service");
  const grp = await import("@/lib/modules/account/group");
  cleanupFixture = async () => {
    const stale = await db.accountDocument.findMany({
      where: { systemId: SYS, OR: [{ reference: FIXTURE_REF_17 }, { note: FIXTURE_REF_17 }] },
      select: { id: true },
    });
    const ids = stale.map((d) => d.id);
    if (ids.length) {
      await db.accountJournalLine.deleteMany({ where: { entry: { systemId: SYS, refId: { in: ids } } } });
      await db.accountJournalEntry.deleteMany({ where: { systemId: SYS, refId: { in: ids } } });
      await db.accountDocumentPayment.deleteMany({ where: { documentId: { in: ids } } });
      await db.accountDocumentRelation.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } });
      await db.accountDocumentLine.deleteMany({ where: { documentId: { in: ids } } });
      await db.accountDocument.updateMany({ where: { id: { in: ids } }, data: { sourceDocId: null } });
      await db.accountDocument.deleteMany({ where: { id: { in: ids } } });
    }
    const del = await db.accountContact.deleteMany({ where: { systemId: SYS, note: FIXTURE_REF_17 } });
    console.log(`ลบ fixture ของ WO 1.7 ${ids.length} ใบ + ผู้ติดต่อชั่วคราว ${del.count} ราย (ตัวนับแท็บ WO 1.1 กลับเท่าเฉลย)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน

  const contact = await svc.createContact({
    tenantId: E.tenantId,
    systemId: SYS,
    kind: "CUSTOMER",
    legalType: "COMPANY",
    name: "บจก. อันดามัน ทราเวล (QC วางบิลรวม)",
    note: FIXTURE_REF_17,
  });
  const dayPlus = (n: number) => {
    const d = new Date(`${QC.today}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  };
  const mkIv = async (priceSatang: number, dueOffset: number) => {
    const d = await svc.createDocument({
      tenantId: E.tenantId,
      systemId: SYS,
      docType: "INVOICE",
      contactId: contact.id,
      issueDate: new Date(`${QC.today}T00:00:00.000Z`),
      dueDate: dayPlus(dueOffset),
      vatMode: "EXCLUDE",
      vatTiming: "ON_ISSUE",
      note: FIXTURE_REF_17,
      lines: [{ description: "ทริปดำน้ำหมู่เกาะสิมิลัน", qty: 1, unitName: "งาน", unitPrice: priceSatang, discount: 0, vatRateBp: 700 }],
      createdById: E.ownerUserId,
    });
    const r = await svc.issueDocument(E.tenantId, SYS, d.id);
    if (!r.ok) throw new Error("fixture 1.7: ออกใบแจ้งหนี้ไม่สำเร็จ — " + r.reason);
    return d.id;
  };
  const g1 = await mkIv(8_640_000, 5);
  const g2 = await mkIv(4_800_000, 12);
  const g3 = await mkIv(2_490_000, 19);
  const f1 = await mkIv(6_230_000, 7);
  const f2 = await mkIv(3_840_000, 14);
  const f3 = await mkIv(1_550_000, 21);
  const bn = await grp.createGroupDoc(E.tenantId, SYS, {
    docType: "BILLING_NOTE",
    contactId: contact.id,
    issueDate: QC.today,
    dueDate: dayPlus(20).toISOString().slice(0, 10),
    note: FIXTURE_REF_17,
    childIds: [g1, g2, g3],
    createdById: E.ownerUserId,
  });
  if (!bn.ok) throw new Error("fixture 1.7: ออกใบวางบิลรวมไม่สำเร็จ — " + bn.reason);
  const freeDocs = await db.accountDocument.findMany({
    where: { id: { in: [f1, f2, f3] } },
    select: { id: true, docNo: true, grandTotal: true },
  });
  const byId = new Map(freeDocs.map((d) => [d.id, d]));
  fx17 = {
    contactId: contact.id,
    bnId: bn.id,
    bnDocNo: bn.docNo,
    freeIds: [f1, f2, f3],
    freeDocNos: [f1, f2, f3].map((id) => byId.get(id)?.docNo ?? ""),
    freeSum: freeDocs.reduce((s, d) => s + d.grandTotal, 0),
    groupSum: bn.total,
  };
  console.log(`[fixture 1.7] ใบวางบิล ${bn.docNo} = ${bn.id} · ใบแจ้งหนี้ว่าง 3 ใบ รวม ${fx17.freeSum / 100} บาท\n`);
}

// ─────────── WO 1.8: ตัวช่วยนำเข้า CSV — ไฟล์ 20 แถว (18 ok + 2 err: วันที่ผิด/ยอดติดลบ) ───────────
// เฉลย WO 1.8 (BLUEPRINT §1): "นำเข้า 20 แถว (2 แถวผิด) → 18 ร่าง + 2 error ชี้บรรทัด"
// เพื่อให้ 18 แถวได้สถานะ "ok" ล้วน (ไม่ใช่ "warn: ผู้ติดต่อไม่พบ") ต้องมีผู้ติดต่อ 18 รายนี้อยู่ในระบบก่อนอัปโหลดไฟล์
// 🔴 เอกสารที่นำเข้าจริงตอนกดชัตเตอร์เป็นร่าง INVOICE จริง — ถ้าไม่ลบทิ้ง ตัวนับแท็บ IV ของ WO 1.1 (เฉลย 51/3/12/2/29/4/1)
//    จะเพี้ยนไป +18 ทันที ⇒ cleanupFixture ลบทั้งเอกสาร (source=IMPORT) และผู้ติดต่อชั่วคราว (note=FIXTURE_REF_18)
const FIXTURE_REF_18 = "QC-VISUAL-1.8";
// 🔴 ต้องอยู่ใต้ /root/ ไม่ใช่ /tmp/ — chromium ตัวนี้คือ snap (strict confinement) มี /tmp ส่วนตัวของมันเอง
//    elementHandle.uploadFile("/tmp/...") จะเห็นไฟล์ "มีอยู่" ฝั่ง input.files แต่พออ่านเนื้อไฟล์จริง (File.text())
//    จะได้ DOMException NotFoundError เงียบ ๆ (ดู reference_snap_chromium_headless.md) — วางไว้ใต้โฟลเดอร์โปรเจกต์แทน
//
// 🔴 Fable QC รอบ 1: spec เดียวกันวนถ่ายทั้ง desktop+mobile ด้วยไฟล์เดียวกัน — ขั้น ⑤ (กดนำเข้าจริง) ทำ 2 รอบ
//    ด้วย refId เดิม (fileHash เดียวกัน) ⇒ รอบมือถือชนกับ idempotency ของรอบเดสก์ท็อป (สร้างใหม่ 0 · ข้าม 20)
//    แก้: แยกไฟล์คนละชุดต่อ device (คนละ "เลขอ้างอิง"/ผู้ติดต่อ) + spec ผลลัพธ์แยก onlyDevice ต่อไฟล์
const COA_CASH_ID: string = (E.coa?.samples ?? []).find((r: { code: string }) => r.code === "1000-01")?.id ?? ""; // WO 6.1 — บัญชีลูกของช่องทาง "เงินสด" (สถานะเดียวกับ f8)
// WO 6.2 — fixture ของภาพสมุดรายวัน/สินทรัพย์ (มาจากคีย์ wo62 ที่ seed เขียนด้วย SQL — ไม่ฮาร์ดโค้ด id)
const WO62 = (E.wo62 ?? {}) as {
  fixtures?: Record<string, string>;
  assets?: { id: string; code: string }[];
  periods?: { closed: string[]; open: string };
};
const JV_FLAGGED_ID: string = WO62.fixtures?.flaggedJvId ?? "";
const ASSET_ID: string = WO62.assets?.[0]?.id ?? "";
const PERIOD_OPEN: string = WO62.periods?.open ?? "2026-09";
const PERIOD_CLOSED: string = WO62.periods?.closed?.[0] ?? "2026-08";
// id บัญชี 2 ตัวสำหรับ flow กรอก modal ให้ถึงสถานะ "สมดุล" ตาม g16 (อ่านจาก DB — ไม่ฮาร์ดโค้ด id)
// 🔴 อ่านอย่างเดียว ไม่เขียนอะไรเลย · flow ก็ไม่กดปุ่มบันทึก (ตัวนับใบสำคัญของเฉลยห้ามขยับ)
let jv62 = { expenseId: "", cashId: "" };
if (WO === "6.2") {
  const { prisma: db62 } = await import("@/lib/core/db");
  const rows62 = await db62.accountLedger.findMany({
    where: { systemId: SYS, code: { in: ["6900", "1000"] } },
    select: { id: true, code: true },
  });
  jv62 = {
    expenseId: rows62.find((r) => r.code === "6900")?.id ?? "",
    cashId: rows62.find((r) => r.code === "1000")?.id ?? "",
  };
  if (!jv62.expenseId || !jv62.cashId) throw new Error("fixture 6.2: ไม่พบบัญชี 6900/1000 — รัน seed-acc-v2-qc ก่อน");
}
const FIXTURE_CSV_COA_IMPORT = "scripts/fixtures/acc-v2/coa-import.csv"; // WO 6.1 — ผังบัญชี 10 บัญชี (ซ้ำ 1 · นอกช่วง 1) · ภาพขั้นตรวจสอบเท่านั้น (ไม่กดนำเข้าจริง)
const FIXTURE_CSV_RECONCILE_PREVIEW = "scripts/fixtures/acc-v2/kbank-preview-sample.csv"; // WO 5.3 — ไฟล์ตัวอย่างของภาพ preview (preview ไม่เขียน DB)
const FIXTURE_CSV_PATH_18 = `${QC.shotsDir}/1.8-fixture-a.csv`; // ใช้เดสก์ท็อป (และ preview ทั้งคู่ device — preview ไม่สร้างอะไรจริง)
const FIXTURE_CSV_PATH_18_MOBILE = `${QC.shotsDir}/1.8-fixture-b.csv`; // ใช้มือถือเท่านั้น (คนละชุดข้อมูล กันชนกับรอบเดสก์ท็อป)
const FIXTURE_ATTACH_DIR = "scripts/fixtures/acc-v2/attach"; // WO 7.1 — pdf/jpg/png ตัวอย่าง (ดู wo-notes/7.1.md)
if (WO === "1.8") {
  const { prisma: db } = await import("@/lib/core/db");
  const svc = await import("@/lib/modules/account/service");
  const IS18 = await import("@/lib/modules/account/import-shared");
  cleanupFixture = async () => {
    const delDocs = await db.accountDocument.deleteMany({ where: { systemId: SYS, source: "IMPORT" } });
    const delContacts = await db.accountContact.deleteMany({ where: { systemId: SYS, note: FIXTURE_REF_18 } });
    console.log(`ลบ fixture ของ WO 1.8: เอกสารนำเข้า ${delDocs.count} ใบ + ผู้ติดต่อชั่วคราว ${delContacts.count} ราย (ตัวนับแท็บ WO 1.1 กลับเท่าเฉลย)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน

  const headers18 = IS18.IMPORT_FIELDS.documents_revenue.map((f: { aliases: string[] }) => f.aliases[0]);
  mkdirSync(QC.shotsDir, { recursive: true });

  const seedFixtureSet = async (refPrefix: string, nameSuffix: string, path: string) => {
    for (let i = 1; i <= 18; i++) {
      await svc.createContact({
        tenantId: E.tenantId,
        systemId: SYS,
        kind: "CUSTOMER",
        legalType: "COMPANY",
        name: `ลูกค้า QC ภาพ ${nameSuffix}${i}`,
        note: FIXTURE_REF_18,
      });
    }
    const rows: string[][] = [];
    for (let i = 1; i <= 18; i++) {
      rows.push([`${refPrefix}-${i}`, "IV", QC.today, `ลูกค้า QC ภาพ ${nameSuffix}${i}`, "", `สินค้า QC ${i}`, "1", "ชิ้น", "1000", "0", "7", ""]);
    }
    rows.push([`${refPrefix}-BAD-DATE`, "IV", "01-09-2026", `ลูกค้า QC ภาพ ${nameSuffix} วันที่ผิด`, "", "สินค้า", "1", "ชิ้น", "100", "0", "7", ""]);
    rows.push([`${refPrefix}-NEG`, "IV", QC.today, `ลูกค้า QC ภาพ ${nameSuffix} ยอดลบ`, "", "สินค้า", "1", "ชิ้น", "-100", "0", "7", ""]);
    const csv = "﻿" + [headers18.join(","), ...rows.map((r) => r.join(","))].join("\n") + "\n";
    writeFileSync(path, csv, "utf8");
  };
  await seedFixtureSet("QCVIS-A", "A", FIXTURE_CSV_PATH_18);
  await seedFixtureSet("QCVIS-B", "B", FIXTURE_CSV_PATH_18_MOBILE);
  console.log(`[fixture 1.8] เขียนไฟล์ตัวอย่าง 2 ชุด (คนละ device — กัน idempotency ชนกัน) + ผู้ติดต่อ 36 ราย\n`);
}

// ─────────── fixture ของ WO 7.1: อัปโหลดจริง 3 ไฟล์ผ่าน modal (§12) ───────────
// ภาพ "documents-upload-modal" ต้องกดอัปโหลดจริงผ่าน uploadAttachmentsAction (server action จริง — ไม่ใช่หลอกตา)
// ⇒ เพิ่มแถวจริงใน AccountAttachment ของร้าน QC ⇒ ตัวนับแท็บ (เฉลย attachments.total=6) จะเพี้ยนถ้าไม่ลบทิ้ง
// 🔴 ลบทิ้งเสมอใน finally ด้วย fileName ตรงตัว (ชื่อไฟล์ fixture ต้นทาง — ไม่ชนกับชื่อไฟล์จริงที่ seed ตั้งให้ 6 แถวเดิม)
const FIXTURE_ATTACH_NAMES = ["bill-ptt.jpg", "photo.png", "receipt.pdf"];
if (WO === "7.1") {
  const { prisma: db } = await import("@/lib/core/db");
  cleanupFixture = async () => {
    const del = await db.accountAttachment.deleteMany({ where: { systemId: SYS, fileName: { in: FIXTURE_ATTACH_NAMES } } });
    if (del.count) console.log(`ลบ fixture ของ WO 7.1: ไฟล์ที่อัปโหลดผ่านภาพ ${del.count} แถว (ตัวนับแท็บกลับเท่าเฉลย 6)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน
}

// ─────────── fixture ของ WO 1.9: เอกสารประจำ 2 กฎ + แจ้งเตือน 3 รายการ ───────────
// ต้องมีของจริงในฐานข้อมูล ภาพถึงจะพิสูจน์อะไรได้ (หน้ารายการเปล่า = ภาพ empty state ไม่ใช่ตาราง)
// 🔴 ลบทิ้งเสมอใน finally — กฎที่ค้างไว้จะถูก cron/ปุ่ม "สร้างรอบที่ถึงกำหนด" หยิบไปออกเอกสารจริง
//    และแจ้งเตือนที่ค้างจะไปเพิ่มตัวนับกระดิ่งของชุด QC อื่น
const FIXTURE_REF_19 = "QC-VISUAL-1.9";
let fx19 = { ruleMonthlyId: "", ruleWeeklyId: "" };
if (WO === "1.9") {
  const { prisma: db } = await import("@/lib/core/db");
  const svc = await import("@/lib/modules/account/service");
  const rs = await import("@/lib/modules/account/recurring-shared");
  // ACC T0.2 ▸ ชุดอัตรา VAT จากตารางค่ากฎหมาย (สมุดไม่มีแถวร้าน = 700/0/−1 เหมือนเดิม) ◂
  const lvr = await import("@/lib/modules/account/legal-values");
  const vatRuleQc = lvr.vatRuleFrom(lvr.EMPTY_BOOK_LEGAL, new Date());
  cleanupFixture = async () => {
    const rules = await db.accountRecurringRule.findMany({
      where: { systemId: SYS, name: { startsWith: FIXTURE_REF_19 } },
      select: { id: true },
    });
    const ids = rules.map((r) => r.id);
    if (ids.length > 0) {
      const runs = await db.accountRecurringRun.findMany({ where: { ruleId: { in: ids } }, select: { documentId: true } });
      const docIds = runs.map((r) => r.documentId);
      await db.accountRecurringRun.deleteMany({ where: { ruleId: { in: ids } } });
      if (docIds.length > 0) {
        await db.accountDocumentLine.deleteMany({ where: { documentId: { in: docIds } } });
        await db.accountDocument.deleteMany({ where: { id: { in: docIds } } });
      }
      await db.accountRecurringRule.deleteMany({ where: { id: { in: ids } } });
    }
    const noti = await db.appNotification.deleteMany({ where: { tenantId: E.tenantId, body: { contains: FIXTURE_REF_19 } } });
    console.log(`ลบ fixture ของ WO 1.9: กฎ ${ids.length} ตัว + แจ้งเตือน ${noti.count} รายการ`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน

  const tplLine = (name: string, priceSatang: number) => ({
    name,
    description: "",
    qty: 1,
    unitName: "เดือน",
    unitPriceSatang: priceSatang,
    vatRateBp: 700,
    discountSatang: 0,
    productId: null,
    accountId: null,
  });
  const mk = async (name: string, freq: "MONTHLY" | "WEEKLY", lineName: string, price: number, dayOfMonth: number | null, weekday: number | null, autoApprove: boolean) => {
    const res = await svc.createRecurringRule(
      E.tenantId,
      SYS,
      {
        name: `${FIXTURE_REF_19} ${name}`,
        docType: "INVOICE",
        contactId: E.fixtures.contactNattapholId,
        template: rs.parseRecurringTemplate({ priceMode: "EXCL_VAT", lines: [tplLine(lineName, price)], dueDays: 7 }, vatRuleQc),
        frequency: freq,
        dayOfMonth,
        weekday,
        // วันที่เริ่มเป็นอนาคตเสมอ → ยังไม่ถึงรอบ ⇒ fixture ไม่ไปสร้างเอกสารจริงใส่ตัวนับแท็บของ WO 1.1
        startDate: new Date(Date.now() + 20 * 86_400_000),
        endDate: null,
        leadDays: 0,
        autoApprove,
        active: true,
      },
      E.ownerUserId,
      { canIssue: true, userId: E.ownerUserId }, // audit 1214 R6: ผู้สั่งค่าเริ่มต้นปิด — fixture ใช้เจ้าของ QC (มีสิทธิ์ออก)
    );
    if (!res.ok) throw new Error(`fixture 1.9: สร้างกฎ "${name}" ไม่สำเร็จ — ${res.reason}`);
    return res.id;
  };
  fx19 = {
    ruleMonthlyId: await mk("ค่าเช่าสำนักงาน", "MONTHLY", "ค่าเช่าสำนักงาน", 1_500_000, 1, null, false),
    ruleWeeklyId: await mk("ค่าบริการดูแลระบบ", "WEEKLY", "ค่าบริการดูแลระบบรายสัปดาห์", 350_000, null, 1, true),
  };

  // แจ้งเตือน 3 รายการของ "ศูนย์แจ้งเตือน" — จ่าหน้าถึงเจ้าของ QC โดยตรง (G11 · ไม่ใช่ประกาศทั้งร้าน)
  for (const [title, body] of [
    ["ครบกำหนดพรุ่งนี้", "ใบแจ้งหนี้ IV-2026-09-0042 · คุณณัฐพล — ต้องเก็บ ฿24,900.00"],
    ["พ้นกำหนดชำระแล้ว", "ใบแจ้งหนี้ IV-2026-08-0031 · โรงแรมสิมิลันวิว — ต้องเก็บ ฿62,250.00"],
    ["เช็คถึงกำหนด", "เช็คจ่าย 0012345 ธนาคารกสิกรไทย ฿18,000.00 — ถึงกำหนดในอีก 2 วัน"],
  ] as const) {
    await db.appNotification.create({
      data: { tenantId: E.tenantId, recipientUserId: E.ownerUserId, title, body: `${body} · ${FIXTURE_REF_19}` },
    });
  }
  console.log(`[fixture 1.9] กฎเอกสารประจำ 2 ตัว + แจ้งเตือน 3 รายการ\n`);
}

// ─────────── fixture ของ WO 3.3: ค่าที่ใช้ยิงสถานะ "เตือนซ้ำ" ของ modal (§7.2) ───────────
// ต้องเป็นชื่อ+เบอร์ของผู้ติดต่อที่ **มีอยู่จริงใน DB QC** ไม่ใช่ค่าที่พิมพ์ทิ้งไว้ในสคริปต์
// (ค่า hardcode = ระเบิดเวลาเมื่อ seed เปลี่ยน — บทเรียน feedback_oracle_rots_over_time)
// ไม่สร้าง/ไม่ลบข้อมูลอะไรเลย: อ่านอย่างเดียว ⇒ ตัวนับผู้ติดต่อ 63 ไม่ขยับ
let fx33 = { dupName: "", dupPhone: "", dupCode: "" };
if (WO === "3.3") {
  const { prisma: db } = await import("@/lib/core/db");
  const c = await db.accountContact.findFirst({
    where: { systemId: SYS, name: "ปิยธิดา อินสุ่ม", archivedAt: null },
    select: { name: true, phone: true, code: true },
  });
  if (!c?.phone) throw new Error('fixture 3.3: ไม่พบผู้ติดต่อ "ปิยธิดา อินสุ่ม" ที่มีเบอร์ — รัน seed-acc-v2-qc ก่อน');
  fx33 = { dupName: c.name, dupPhone: c.phone, dupCode: c.code ?? "" };
  const before = await db.accountContact.count({ where: { systemId: SYS } });
  const startedAt = new Date();
  console.log(`[fixture 3.3] ผู้ติดต่อที่จะใช้ยิงสถานะเตือนซ้ำ = ${c.code ?? "(ยังไม่ backfill เลขที่)"} ${c.name} · ผู้ติดต่อก่อนถ่าย ${before} ราย\n`);
  // 🔴 ตาข่ายกันพลาด: ภาพ "เตือนซ้ำ" ต้องกดปุ่มบันทึกจริง ถ้า flow เพี้ยนแล้วบันทึกสำเร็จ จะได้ผู้ติดต่อเกินมา
  //    ⇒ ลบทุกแถวที่เกิดหลังกล้องเริ่มทำงานเสมอ (ตัวนับ 63 ของ acc-v2-expected.json ห้ามขยับเด็ดขาด)
  cleanupFixture = async () => {
    const extra = await db.accountContact.findMany({
      where: { systemId: SYS, createdAt: { gte: startedAt } },
      select: { id: true, name: true, partyId: true },
    });
    if (extra.length === 0) return;
    await db.accountContactGroupMember.deleteMany({ where: { contactId: { in: extra.map((e) => e.id) } } });
    await db.accountContact.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
    const pids = extra.map((e) => e.partyId).filter((x): x is string => !!x);
    if (pids.length > 0) await db.party.deleteMany({ where: { id: { in: pids }, tenantId: E.tenantId } });
    console.log(`⚠️  ลบผู้ติดต่อที่เกิดระหว่างถ่ายภาพ ${extra.length} ราย (flow เตือนซ้ำบันทึกทะลุ) — ตัวนับกลับเป็น ${before}`);
  };
}

// ─────────── fixture ของ WO 9.1: มือถือทำงานได้จริง — ใบสั่งซื้อ "รออนุมัติ" สำหรับภาพ "อนุมัติ (confirm)" ───────────
// seed ไม่มี PO ค้างรออนุมัติอยู่แล้ว (ทุกใบใน seed จบสถานะแล้ว) ⇒ สร้างชั่วคราวแบบเดียวกับ WO 1.3/1.4/1.7
// (g17/g18/g19/g20/f11-f14/สรุปยอด/รับชำระ ใช้ข้อมูลที่ seed ไว้แล้วล้วน ไม่ต้องสร้างเพิ่ม)
let fx91Po = "";
let fx91Draft = "";
let fx91AwaitingPay = "";
// ─────────── fixture ของ WO 9.4: ความง่าย — 1 ไฟล์แนบทิ้งไว้ยิง unlink (พิสูจน์ undo toast จริง)
// + 1 ระบบบัญชีว่างเปล่า (พิสูจน์ empty state จริง) — คนละของกับ SYS ที่ทุกชุดทดสอบอื่นพึ่งพา
let fx94 = { emptySystemId: "", attachmentId: "", documentId: "" };
if (WO === "9.4") {
  const { prisma: db } = await import("@/lib/core/db");
  const system = await import("@/lib/modules/system/service");
  const attachment = await import("@/lib/modules/account/attachment");
  const REF_94 = "QC-VISUAL-9.4";
  cleanupFixture = async () => {
    const staleDocs = await db.accountDocument.findMany({ where: { systemId: SYS, reference: REF_94 }, select: { id: true } });
    const ids = staleDocs.map((d) => d.id);
    // 🔴 บั๊กที่เจอจริง: flow ของหน้า documents กด "แยกออกจากเอกสาร" (unlink) ระหว่างถ่ายภาพ ⇒ พอถึงตรงนี้
    //    ไฟล์แนบ documentId เป็น null ไปแล้ว — where:{documentId:{in:ids}} จะหาไม่เจอ ทิ้งไฟล์ลอยค้างไว้ในร้าน QC
    //    จริงทุกรอบที่รัน (นับได้ 2 ไฟล์ค้างจากการรันซ้อมก่อนแก้จุดนี้ — ลบมือแล้ว) ⇒ ลบด้วยชื่อไฟล์ตรง ๆ แทน
    const staleAttByDoc = ids.length ? await db.accountAttachment.findMany({ where: { documentId: { in: ids } }, select: { id: true } }) : [];
    const staleAttByName = await db.accountAttachment.findMany({ where: { systemId: SYS, fileName: "qc-undo-demo.pdf" }, select: { id: true } });
    const attIds = [...new Set([...staleAttByDoc, ...staleAttByName].map((a) => a.id))];
    if (attIds.length) await db.accountAttachment.deleteMany({ where: { id: { in: attIds } } });
    if (ids.length) {
      await db.accountDocumentLine.deleteMany({ where: { documentId: { in: ids } } });
      await db.accountDocument.deleteMany({ where: { id: { in: ids } } });
    }
    const staleSys = await db.appSystem.findMany({ where: { tenantId: E.tenantId, name: { contains: REF_94 } }, select: { id: true } });
    if (staleSys.length) await db.appSystem.deleteMany({ where: { id: { in: staleSys.map((s) => s.id) } } });
    console.log(`ลบ fixture ของ WO 9.4 (${ids.length} เอกสาร · ${attIds.length} ไฟล์แนบ · ${staleSys.length} ระบบว่างเปล่า)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน
  const doc = await db.accountDocument.create({
    data: { tenantId: E.tenantId, systemId: SYS, docType: "EXPENSE", status: "DRAFT", grandTotal: 0, reference: REF_94 },
  });
  const att = await attachment.createAttachment({
    tenantId: E.tenantId,
    systemId: SYS,
    documentId: doc.id,
    fileName: "qc-undo-demo.pdf",
    fileUrl: "https://example.com/qc-undo-demo.pdf",
  });
  if (!att.ok) throw new Error("fixture 9.4: สร้างไฟล์แนบไม่สำเร็จ — " + att.reason);
  fx94.documentId = doc.id;
  fx94.attachmentId = att.id;
  const emptySys = await system.createSystem(E.tenantId, "ACCOUNT", `ว่างเปล่า ${REF_94}`);
  fx94.emptySystemId = emptySys.id;
  console.log(`[fixture 9.4] ไฟล์แนบสาธิต unlink = ${fx94.attachmentId} · ระบบว่างเปล่า = ${fx94.emptySystemId}\n`);
}
if (WO === "9.1") {
  const { prisma: db } = await import("@/lib/core/db");
  const expense = await import("@/lib/modules/account/expense");
  // g17/ปุ่มรับชำระ: ใช้ของที่ seed ไว้แล้วล้วน (ไม่สร้างใหม่) — หาแบบ dynamic กันผูกกับ id ที่เฉลยไม่มี
  const draft = await db.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "DRAFT" }, select: { id: true } });
  fx91Draft = draft?.id ?? "";
  const awaitingPay = await db.accountDocument.findFirst({ where: { systemId: SYS, docType: "INVOICE", status: "AWAITING_PAYMENT" }, select: { id: true } });
  fx91AwaitingPay = awaitingPay?.id ?? "";
  const REF_91 = "QC-VISUAL-9.1";
  cleanupFixture = async () => {
    const stale = await db.accountDocument.findMany({ where: { systemId: SYS, reference: REF_91 }, select: { id: true } });
    if (stale.length === 0) return;
    const ids = stale.map((d) => d.id);
    await db.accountDocumentLine.deleteMany({ where: { documentId: { in: ids } } });
    await db.accountDocument.deleteMany({ where: { id: { in: ids } } });
    console.log(`ลบ fixture ของ WO 9.1 ${ids.length} ใบ (ตัวนับแท็บ WO 1.1/1.2 กลับเท่าเฉลย)`);
  };
  await cleanupFixture(); // กันซากจากรอบที่ล้มกลางคัน
  const vendor = await db.accountContact.findFirst({ where: { systemId: SYS, kind: "VENDOR", archivedAt: null } });
  if (!vendor) throw new Error("fixture 9.1: ไม่พบผู้ขายใน tenant QC");
  const po = await expense.createPurchaseOrder({
    tenantId: E.tenantId,
    systemId: SYS,
    docType: "PURCHASE_ORDER",
    contactId: vendor.id,
    issueDate: new Date(`${QC.today}T00:00:00.000Z`),
    lines: [{ description: "อุปกรณ์ดำน้ำสำหรับสต็อกไตรมาสหน้า", qty: 1, unitName: "ชุด", unitPrice: 4_500_000, vatRateBp: 700 }],
    createdById: E.ownerUserId,
  });
  await db.accountDocument.update({ where: { id: po.id }, data: { reference: REF_91 } });
  const submitted = await expense.submitForApproval(E.tenantId, SYS, po.id);
  if (!submitted.ok) throw new Error("fixture 9.1: ส่งอนุมัติ PO ไม่สำเร็จ — " + submitted.reason);
  fx91Po = po.id;
  console.log(`[fixture 9.1] ใบสั่งซื้อรออนุมัติ ${submitted.docNo} = ${fx91Po}\n`);
}

// ─────────── รายการหน้าต่อ WO (เติมทีละ WO ตาม BLUEPRINT §3) ───────────
// expect = ข้อความที่ต้องเจอบนหน้า (ว่าง = ไม่ตรวจ) — พิสูจน์ว่าเปิดถูกหน้า **และต่อ DB QC จริง**
// (Next โหลด .env ของ prod ให้อัตโนมัติตอน build/start แต่ไม่ทับ env ที่ส่งเข้ามา → ต้องมีหลักฐานจากหน้าจอ)
type PageSpec = {
  name: string;
  path: string;
  note?: string;
  expect?: string[];
  /** 🔴 10.1 WO 6.1: ข้อความที่ "ต้องไม่มี" บนหน้า — ใช้ยืนยันว่าคีย์ดิบ (เช่น "AR"/"AP"/"VAT_INPUT") ถูกแทนที่
   *  ด้วยป้ายไทยแล้วจริง ไม่ใช่แค่ป้ายไทยโผล่มาเพิ่มข้าง ๆ คีย์ดิบเดิมที่ยังหลงเหลืออยู่ */
  expectAbsent?: string[];
  /** selector ที่ต้องคลิกหลังหน้าโหลด/hydrate เสร็จ (ทำตามลำดับ) — ใช้เปิด dropdown/sheet ก่อนถ่ายภาพ */
  click?: string[];
  /** selector ที่ต้อง hover (ไม่คลิก) หลัง click ครบ — ใช้เปิด flyout ระดับ 2 บนเดสก์ท็อปโดยไม่ navigate ออกจากหน้า */
  hover?: string[];
  /** เวลารอ (ms) หลัง click/hover ครบ ก่อนถ่ายภาพ — ค่าเริ่มต้น 300 (ตาม WO 0.4 "wait 300ms") */
  waitAfterClick?: number;
  /** จำกัดให้ถ่าย/ตรวจเฉพาะอุปกรณ์นี้ (ไม่ระบุ = ทั้ง 2) — ใช้กับ interaction ที่มีความหมายแค่ device เดียว
   *  เช่น hover flyout (เดสก์ท็อปเท่านั้น) / sheet ชั้น 2 (มือถือเท่านั้น) */
  onlyDevice?: "desktop" | "mobile";
  /** คุกกี้เพิ่มเฉพาะหน้านี้ (เช่น `acc_mode=easy` เพื่อถ่ายโหมดง่าย) — ตั้งก่อนโหลดหน้า */
  extraCookies?: { name: string; value: string }[];
  /** WO 1.4: ลำดับการกรอกฟอร์มก่อนถ่าย (คลิก/พิมพ์สลับกันได้ — `click` ทำก่อนทั้งหมด)
   *  ใช้สร้างสถานะบนจอแบบเดียวกับภาพ g2 (ขั้นสูง · 2 กล่อง · เปิดถูกหัก ณ ที่จ่าย) โดยผ่าน UI จริง */
  flow?: FlowStep[];
  /** WO 1.4: สถานะที่ต้อง "จริงบนจอ" ก่อนกดชัตเตอร์ — ไม่ผ่าน = ตกด่าน + ไม่ถ่ายภาพหลอกตา
   *  (บทเรียน Fable รอบ 1: flow คลิกพลาดเงียบ ๆ แล้วได้ภาพที่ไม่ใช่สถานะเฉลย g2) */
  expectBeforeShot?: { sel: string; kind: "value" | "text"; equals: string }[];
  /** ทำให้แถบ sticky เรนเดอร์ในสายน้ำปกติชั่วคราวก่อนถ่าย fullPage
   *  เหตุผล: fullPage screenshot วาด element `position:sticky` ไว้ที่ "ขอบล่าง viewport ปัจจุบัน"
   *  ⇒ หน้าที่ยาวกว่า 1 จอ แถบปุ่มจะไปทับเนื้อหากลางหน้าในภาพ ทั้งที่บนจอจริงไม่ทับ
   *  (ความ sticky ยังถูกตรวจแยกด้วย `stickyBarVisible` ก่อนสั่ง unstick) */
  unstickForShot?: string[];
  /** WO 3.3: คลี่ modal (overlay `fixed` + เนื้อหา `overflow-y-auto`) ให้ยืดเต็มความสูงก่อนถ่าย fullPage
   *  เหตุผล: modal สูงกว่า 90vh ⇒ ภาพ fullPage จะได้แค่ครึ่งบน ทำให้ด่าน parity กับ g5 ตรวจไม่ได้จริง
   *  (ความ "เลื่อนได้ในตัว" ถูกพิสูจน์แยกด้วย qc-acc-v2-contact-modal + การเปิดบนจอจริง) */
  expandModalForShot?: string;
};

type FlowStep =
  | { click: string }
  | { fill: string; value: string }
  | { select: string; value: string }
  | { waitFor: string }
  /** WO 3.3: ยืนยันว่าค่าที่พิมพ์ลงช่อง "ถึงจริง" ก่อนจะไปขั้นถัดไป — ไม่ตรง = **หยุด flow ทั้งชุด**
   *  เหตุผล: ขั้นถัดไปมักเป็นการกดปุ่มที่ "เขียนข้อมูลจริง" (เช่น บันทึกผู้ติดต่อ) ถ้าค่าที่พิมพ์หล่น
   *  จะได้ภาพผิดสถานะ **และ** ทิ้งขยะไว้ใน DB QC (เจอจริง 4 ก.ย.: สร้างผู้ติดต่อเกินมา 1 ราย → ตัวนับ 63 เพี้ยน) */
  | { assertValue: string; equals: string }
  /** WO 1.8: อัปโหลดไฟล์เข้า <input type="file"> ผ่าน DevTools (puppeteer ElementHandle.uploadFile)
   *  WO 7.1: filePath รับหลายไฟล์ได้ (array) — input ที่มี `multiple` เลือกได้ทีเดียวหลายไฟล์จริงเหมือนผู้ใช้จริง */
  | { upload: string; filePath: string | string[] };
const PAGES: Record<string, PageSpec[]> = {
  "0.1": [
    { name: "hub", path: `/app/sys/${SYS}`, note: "หน้าแรกระบบบัญชี (AccountContent)", expect: ["บัญชี", E.tenantName] },
    { name: "invoice-list", path: `/app/sys/${SYS}/account/docs/INVOICE`, note: "หน้ารายการใบแจ้งหนี้ (เฟรม f3)", expect: ["ใบแจ้งหนี้", E.fixtures.invNattapholDocNo] },
    { name: "account-root", path: `/app/sys/${SYS}/account`, note: "⚠️ ยังไม่มี page.tsx → 404 (ลิงก์ '← ระบบบัญชี' ใน layout ตายอยู่ — ยังไม่ถูกแก้หลัง WO 0.2 → ส่งต่อ WO 0.4 shell V2)" },
  ],
  // WO 0.4 (Shell V2): แถบเมนู 9 หมวด + dropdown 2 ระดับ (เดสก์ท็อป) / bottom sheet 2 ชั้น (มือถือ) + breadcrumb
  // "account-root" ของ 0.1 คือ "hub" ที่นี่ — ตอนนี้มี page.tsx แล้ว (แก้บั๊ก 404 ledger/wo-notes/0.1.md ข้อ 8)
  // WO 1.7 — ใบวางบิลรวม/ใบรวมจ่าย (§5.2 K) · แถบ bulk ตาม f3-invoice-list-menu.png
  "1.7": [
    {
      name: "invoice-list-bulk",
      path: `/app/sys/${SYS}/account/docs/INVOICE?contact=${fx17.contactId}`,
      note: 'หน้ารายการใบแจ้งหนี้ ติ๊ก 2 แถว → แถบ bulk "เลือก 2 รายการ · ออกใบวางบิลรวม" (f3-invoice-list-menu.png)',
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "desktop", // แถบ bulk มาจาก checkbox ในตาราง — การ์ดมือถือ (f13) ไม่มี checkbox ตามแบบ
      flow: [
        { waitFor: `[data-testid="row-${fx17.freeDocNos[0]}"]` },
        { click: `[data-testid="row-${fx17.freeDocNos[0]}"] input[type="checkbox"]` },
        { click: `[data-testid="row-${fx17.freeDocNos[1]}"] input[type="checkbox"]` },
      ],
      expectBeforeShot: [{ sel: '[data-testid="list-docs-bulk-bar"]', kind: "text", equals: "เลือก 2 รายการ" }],
    },
    {
      name: "bn-new",
      path: `/app/sys/${SYS}/account/docs/BILLING_NOTE/new?ids=${fx17.freeIds.join(",")}`,
      note: "ฟอร์มใบวางบิลรวม (§5.2 K) ติ๊กใบแจ้งหนี้ไว้ 3 ใบ + รวมยอดที่เลือก",
      expect: ["ออกใบวางบิลรวม", "รวมยอดที่เลือก"],
    },
    {
      name: "bn-detail",
      path: `/app/sys/${SYS}/account/docs/BILLING_NOTE/${fx17.bnId}`,
      note: 'หน้าเอกสารใบวางบิล — ตาราง "เอกสารในกลุ่ม" แทนตารางสินค้า + ปุ่มดำ "รับชำระ"',
      expect: [fx17.bnDocNo, "รับชำระ"],
    },
  ],
  "0.5": [
    { name: "gallery", path: `/app/sys/${SYS}/account/dev-components`, note: "gallery ส่วนประกอบกลาง V2 (เทียบ f3/g1/g5/g17/g18)", expect: ["บัญชี"] },
  ],
  "0.4": [
    { name: "hub", path: `/app/sys/${SYS}/account`, note: "หน้า hub บัญชี — แก้ 404 เดิม (WO 0.1 บันทึกไว้เป็นข้อ 8)", expect: ["บัญชี"] },
    { name: "invoice-list", path: `/app/sys/${SYS}/account/docs/INVOICE`, note: "หน้ารายการใบแจ้งหนี้ (เฟรม f3) ใต้แถบเมนู V2", expect: ["ใบแจ้งหนี้"] },
    {
      name: "menu-open",
      path: `/app/sys/${SYS}/account`,
      note: 'เปิดหมวด "รายรับ" — เดสก์ท็อป = dropdown 2 ระดับ (f2) · มือถือ = bottom sheet (f12/g18)',
      expect: ["บัญชี"],
      click: ['[data-testid="acc-menu-revenue"]'],
      waitAfterClick: 300,
    },
    {
      name: "menu-flyout",
      path: `/app/sys/${SYS}/account`,
      note: 'คลิก "รายรับ" แล้ว hover "ใบแจ้งหนี้" — เปิด flyout ระดับ 2 (f2 พาเนลขวา: +สร้าง ปุ่มดำ/สถานะพร้อมตัวนับ/ดูทั้งหมด/ล่าสุด)',
      expect: ["บัญชี"],
      onlyDevice: "desktop",
      click: ['[data-testid="acc-menu-revenue"]'],
      hover: ['[data-testid="acc-item-INVOICE"]'],
      waitAfterClick: 300,
    },
    {
      name: "sheet-l2",
      path: `/app/sys/${SYS}/account`,
      note: 'แตะ "รายรับ" แล้วแตะ "ใบแจ้งหนี้ (ใบส่งของ)" — sheet ชั้น 2 พร้อมปุ่มย้อนกลับ (g18)',
      expect: ["บัญชี"],
      onlyDevice: "mobile",
      click: ['[data-testid="acc-menu-revenue"]', '[data-testid="acc-item-INVOICE"]'],
      waitAfterClick: 300,
    },
  ],
  // WO 1.1 (DocListPage): หน้ารายการทุกชนิด — เทียบ f3-invoice-list.png (เดสก์ท็อป) + f13-m-invoice-list.png (มือถือ)
  // ตัวเลขแท็บของ INVOICE ต้องตรง acc-v2-expected.json.invoiceTabs เป๊ะ (ASSERT_MAP ด้านล่าง) · size=20 ให้ตรงกับ
  // pageCount ที่คาด (51 ใบ / 20 = 3 หน้า → "หน้า 1/3")
  "1.1": [
    {
      name: "invoice-list",
      path: `/app/sys/${SYS}/account/docs/INVOICE?size=20`,
      note: "หน้ารายการใบแจ้งหนี้ default tab ทั้งหมด (f3) — ตัวนับแท็บ + pagination หน้า 1/3",
      expect: ["ใบแจ้งหนี้", "หน้า 1/3"],
    },
    {
      name: "invoice-list-overdue",
      path: `/app/sys/${SYS}/account/docs/INVOICE?tab=overdue`,
      note: "แท็บพ้นกำหนด (f3 — แถวสีแดง)",
      expect: ["พ้นกำหนด"],
    },
    {
      name: "quotation-list",
      path: `/app/sys/${SYS}/account/docs/QUOTATION`,
      note: "หน้ารายการใบเสนอราคา (§5.1: เลขที่/ลูกค้า/วันที่ออก/ใช้ได้ถึง/มูลค่าสุทธิ/สถานะ)",
      expect: ["ใบเสนอราคา"],
    },
    {
      name: "expense-list",
      path: `/app/sys/${SYS}/account/expense`,
      note: "หน้ารายการบันทึกค่าใช้จ่าย (ฝั่งจ่าย — listExpenseDocsPaged)",
      expect: ["บันทึกค่าใช้จ่าย"],
    },
    {
      name: "po-list",
      path: `/app/sys/${SYS}/account/po`,
      note: "หน้ารายการใบสั่งซื้อ (§5.1: เลขที่/ผู้ขาย/วันที่/มูลค่าสุทธิ/สถานะ)",
      expect: ["ใบสั่งซื้อ"],
    },
    {
      name: "goods-issue-list",
      path: `/app/sys/${SYS}/account/goods-issue`,
      note: "หน้ารายการใบเบิกสินค้า PRR (เลขที่/วันที่/สาเหตุการเบิก/จำนวนที่เบิก/สถานะ)",
      expect: ["ใบเบิกสินค้า"],
    },
  ],
  // WO 1.3 (DocEditorV2): ฟอร์มเอกสารเต็มหน้า — เทียบ g1-invoice-form.png (เดสก์ท็อป) ·
  // g1-invoice-form-menu.png (เมนูอนุมัติเปิด) · g17-invoice-form.png (มือถือ accordion + แถบยอดติดล่าง)
  "1.3": [
    {
      name: "invoice-form-new",
      path: `/app/sys/${SYS}/account/docs/INVOICE/new`,
      note: "ฟอร์มสร้างใบแจ้งหนี้ (ฟอร์มเปล่า) — stepper QT/IV/RE/TX · ส่วนหัว · รายการ · สรุปยอด · หมายเหตุ ×2 · แนบไฟล์ · แถบปุ่มท้าย",
      expect: ["สร้างใบแจ้งหนี้", "ส่วนหัวเอกสาร", "สรุปยอด"],
    },
    {
      name: "invoice-form",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fixtureDraftId}/edit`,
      note: "ฟอร์มแก้ไขร่าง (fixture คุณณัฐพล 3 บรรทัดตาม g1) — ตัวเลขจริงจาก DB QC",
      // ⚠️ ชื่อผู้ติดต่ออยู่ใน input.value ไม่ใช่ข้อความบนหน้า → ตรวจใน checks13 ด้วย contactName แทน
      expect: ["แก้ไขใบแจ้งหนี้", "฿24,900.00"],
    },
    {
      name: "invoice-form-menu",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fixtureDraftId}/edit`,
      note: 'กดปุ่มดำ "อนุมัติใบแจ้งหนี้ ▾" — เมนู 4 ทางเลือก (g1-invoice-form-menu.png — เดสก์ท็อปเท่านั้น: WO 9.1 รอบ 2 มือถือเปลี่ยนเป็นปุ่มอนุมัติตรง + ⋯ แยก ไม่มีเมนูนี้อีกต่อไป)',
      expect: ["แก้ไขใบแจ้งหนี้"],
      onlyDevice: "desktop",
      click: ['[data-testid="btn-approve-menu"]'],
      waitAfterClick: 300,
    },
    {
      name: "invoice-form-easy",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fixtureDraftId}/edit`,
      note: 'โหมดง่าย (cookie acc_mode=easy) — ต้องซ่อน บัญชี · ประเภทราคา · หัก ณ ที่จ่าย (BLUEPRINT §0.3-1)',
      expect: ["แก้ไขใบแจ้งหนี้", "฿24,900.00"],
      extraCookies: [{ name: "acc_mode", value: "easy" }],
    },
  ],
  // ─── WO 1.4 · ส่วน D (เงินมัดจำ) + F (รับชำระเงิน) — ภาพตายตัว g2-receipt-payment.png ───
  "1.4": [
    {
      name: "receipt-payment",
      path: `/app/sys/${SYS}/account/docs/RECEIPT/${fx14.receiptId}/edit`,
      note: 'ฟอร์มใบเสร็จรับเงิน โหมด "ขั้นสูง" 2 ครั้ง (14,900 ธนาคาร + 9,301.87 เงินสด + ถูกหัก ณ ที่จ่าย 698.13) = เฉลย g2',
      expect: ["ใบเสร็จรับเงิน", "รับชำระเงิน", "ครั้งที่ 1"],
      // สร้างสถานะบนจอผ่าน UI จริง (ไม่ยัด state): ขั้นสูง → แก้ยอดครั้งที่ 1 → เพิ่มครั้งที่ 2 → เปิดถูกหัก ณ ที่จ่าย
      // (เปิด toggle แล้วระบบเติมให้เอง: ภาษี 3% ของฐาน 23,271.03 = 698.13 · เงินรับจริง 10,000 − 698.13)
      flow: [
        { click: '[data-testid="pay-mode-advanced"]' },
        { fill: '[data-testid="pay-amount-1"]', value: "14900.00" },
        { click: '[data-testid="btn-add-payment"]' },
        { waitFor: '[data-testid="pay-box-2"]' },
        { click: '[data-testid="pay-wht-toggle-2"]' },
        // ช่อง "จำนวนภาษี" โผล่เฉพาะเมื่อ toggle ติดจริง → ใช้เป็นตัวยืนยันว่าคลิกเข้า ไม่ใช่เดาเวลา
        { waitFor: '[data-testid="pay-wht-amount-2"]' },
        { select: '[data-testid="pay-wht-type-2"]', value: "M40_8" },
        { fill: '[data-testid="pay-wht-rate-2"]', value: "3" },
        { fill: '[data-testid="pay-amount-2"]', value: "9301.87" },
      ],
      // ต้องเป็นสถานะเฉลย g2 ทั้ง 2 ขนาดจอก่อนถ่าย (ไม่ผ่าน = ตกด่าน ไม่ใช่ภาพผ่าน ๆ)
      expectBeforeShot: [
        { sel: '[data-testid="pay-amount-1"]', kind: "value", equals: "14,900.00" },
        { sel: '[data-testid="pay-amount-2"]', kind: "value", equals: "9,301.87" },
        { sel: '[data-testid="pay-wht-amount-2"]', kind: "value", equals: "698.13" },
        { sel: '[data-testid="pay-total-2"]', kind: "text", equals: "฿10,000.00" },
        { sel: '[data-testid="pay-outstanding"]', kind: "text", equals: "฿0.00" },
        { sel: '[data-testid="pay-summary-paid"]', kind: "text", equals: "฿24,201.87" },
        { sel: '[data-testid="pay-summary-wht"]', kind: "text", equals: "฿698.13" },
      ],
      unstickForShot: ['[data-testid="editor-actions"]'],
      waitAfterClick: 500,
    },
    {
      name: "invoice-detail-payment",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fx14.invoiceId}`,
      note: 'หน้าใบแจ้งหนี้ + แผง "รับชำระ" ที่เปิดใน SlideOver (§5.3 ทำรายการ → §5.2 F)',
      expect: ["รับชำระ"],
      click: ['[data-testid="btn-open-payment"]'],
      waitAfterClick: 1200,
    },
  ],
  // WO 1.5 — หน้าเอกสาร V2 (§5.3) เทียบ g4-invoice-detail.png (desktop) + f14-m-doc-detail.png (mobile)
  "1.5": [
    {
      name: "invoice-detail",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures.invSimilanViewId}`,
      note: "ใบแจ้งหนี้โรงแรมสิมิลันวิว — ชำระบางส่วน (g4) · แท็บ รายละเอียด",
      expect: [E.fixtures.invSimilanViewDocNo, "ชำระบางส่วน"],
    },
    {
      name: "invoice-detail-payments-tab",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures.invSimilanViewId}?tab=payments`,
      note: "แท็บ การชำระเงิน + preview สมุดรายวัน (g4 ล่าง)",
      expect: [E.fixtures.invSimilanViewDocNo],
    },
    {
      name: "expense-detail",
      path: `/app/sys/${SYS}/account/expense/${fx15.expensePaidId}`,
      note: "หน้าเอกสาร V2 ฝั่งรายจ่าย — บันทึกค่าใช้จ่ายที่ชำระแล้ว (ยืนยันว่าฝั่งจ่ายใช้คอมโพเนนต์เดียวกัน)",
      expect: ["ชำระเงินแล้ว"],
    },
  ],
  // WO 1.6 — wizard เอกสารปรับปรุงหนี้ (§5.2 J) เทียบ g3-creditnote-wizard.png
  // ใช้ IV โรงแรมสิมิลันวิวที่ seed ไว้แล้วตรง ๆ (PARTIAL 124,500 / ค้างชำระ 62,250) — ไม่ต้องสร้าง/ลบ fixture เพิ่ม
  "1.6": [
    {
      name: "cn-wizard-step1",
      path: `/app/sys/${SYS}/account/docs/CREDIT_NOTE/new?contactId=${E.fixtures.contactSimilanViewId}`,
      note: "ขั้น ① เลือกเอกสารอ้างอิง (g3) — ตัวกรองผู้ติดต่อ = โรงแรมสิมิลันวิว + เลือกแถว IV",
      expect: ["สร้างใบลดหนี้", "เลือกเอกสารอ้างอิง", E.fixtures.invSimilanViewDocNo],
      // เดสก์ท็อป = แถวตาราง [data-testid="ref-row-…"] · มือถือ = การ์ด [data-testid="ref-card-…"] (คนละ element กัน
      // ชนกันตอนอ่านค่า — ใส่ทั้งคู่ไว้ที่นี่ ตัวที่มองไม่เห็น (`hidden`/`md:hidden`) puppeteer จะคลิกไม่ติดแล้วข้ามไปเอง)
      click: [
        `[data-testid="ref-row-${E.fixtures.invSimilanViewDocNo}"]`,
        `[data-testid="ref-card-${E.fixtures.invSimilanViewDocNo}"]`,
      ],
      waitAfterClick: 300,
    },
    {
      name: "cn-wizard-step2",
      path: `/app/sys/${SYS}/account/docs/CREDIT_NOTE/new?ref=${E.fixtures.invSimilanViewId}`,
      note: "ขั้น ② ฟอร์มใบลดหนี้พรีฟิลจากเอกสารอ้างอิง — cap-line ต้องโชว์ค้างชำระ 62,250.00 (g3 ขั้น 2)",
      expect: ["สร้างใบลดหนี้", E.fixtures.invSimilanViewDocNo],
    },
  ],
  // WO 6.1 — ผังบัญชี V2 (§11.1) เทียบ f8-chart-of-accounts.png (+ f8-chart-of-accounts-menu.png = เมนู "บัญชี" ของ shell)
  // WO 6.2 — สมุดรายวัน V2 (g16) + รายงาน drill-down + ปิดงวดเช็กลิสต์ + ตารางค่าเสื่อม
  "6.2": [
    {
      name: "journal-list",
      path: `/app/sys/${SYS}/account/journal?from=2026-09-01&to=2026-09-30`,
      note: "หน้าบัญชีรายวัน สถานะเดียวกับ g16-journal.png — แท็บตามสมุด + ตัวกรองแถวเดียว (preset ช่วงวันที่) + ตาราง 9 คอลัมน์ + ⚑ + แถวสรุป + แบ่งหน้าในการ์ด",
      expect: [
        "บัญชีรายวัน",
        "พิมพ์รายงาน",
        "สร้างสมุดรายวัน",
        // ตีกลับรอบ 2: ช่วงวันที่ต้องเป็น preset สั้น ๆ ตามเฟรม (1 ก.ย.–30 ก.ย. = "เดือนนี้" ทั้งเดือน)
        "เดือนนี้",
        "ทั้งหมด",
        "ซื้อ",
        "ขาย",
        "จ่าย",
        "รับ",
        "ทั่วไป",
        "ช่วงวันที่",
        "สมุด",
        "วันที่",
        "เลขที่ JV",
        "คำอธิบาย",
        "อ้างอิงเอกสาร",
        "เดบิต",
        "เครดิต",
        "ผู้บันทึก",
        "รวมเดบิต",
        "รวมเครดิต",
        "จ่ายค่าเช่าสำนักงาน",
        "พักรายการ",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "journal-modal",
      path: `/app/sys/${SYS}/account/journal?new=1&from=2026-09-01&to=2026-09-30`,
      note: 'modal "สร้างสมุดรายวัน" — เทียบ g16-journal-modal.png (วันที่ · สมุด · เลขที่ JV อัตโนมัติ · คำอธิบาย · บรรทัดรายการ · แถบสมดุล · แนบไฟล์ · ยกเลิก/บันทึกร่าง/อนุมัติ)',
      expect: [
        "สร้างสมุดรายวัน",
        "วันที่",
        "สมุด",
        "เลขที่ JV",
        "อัตโนมัติ · แก้ไม่ได้",
        "คำอธิบาย",
        "บรรทัดรายการ",
        "บัญชี",
        "ผู้ติดต่อ",
        "เพิ่มบรรทัด",
        "แนบไฟล์",
        "ลากไฟล์มาวาง หรือเลือกไฟล์แนบ",
        "ยกเลิก",
        "บันทึกร่าง",
        "อนุมัติ",
      ],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="jv-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "journal-modal-balanced",
      path: `/app/sys/${SYS}/account/journal?new=1&from=2026-09-01&to=2026-09-30`,
      note: 'modal สถานะ "สมดุล" ตาม g16-journal-modal.png — กรอก 2 บรรทัด 5,000/5,000 แล้วแถบล่างต้องขึ้น "สมดุล" และปุ่มอนุมัติกดได้',
      expect: ["สร้างสมุดรายวัน", "บรรทัดรายการ"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="jv-modal"]',
      flow: [
        { waitFor: '[data-testid="jv-account-0"]' },
        { fill: '[data-testid="jv-memo"]', value: "ค่าใช้จ่ายเบ็ดเตล็ดเดือน ก.ย." },
        { select: '[data-testid="jv-account-0"]', value: jv62.expenseId },
        { select: '[data-testid="jv-account-1"]', value: jv62.cashId },
        { fill: '[data-testid="jv-debit-0"]', value: "5000" },
        { fill: '[data-testid="jv-credit-1"]', value: "5000" },
      ],
      // แถบล่างต้องขึ้น "สมดุล" จริงก่อนกดชัตเตอร์ — ไม่งั้นได้ภาพผิดสถานะเหมือนบทเรียน WO 1.4
      expectBeforeShot: [{ sel: '[data-testid="jv-balance-state"]', kind: "text", equals: "สมดุล" }],
      // 🔴 ไม่กดปุ่มบันทึก — ภาพนี้ต้องไม่เขียน DB (ตัวนับใบสำคัญของเฉลยห้ามขยับ)
    },
    {
      name: "journal-entry",
      path: `/app/sys/${SYS}/account/journal/${JV_FLAGGED_ID}`,
      note: "หน้ารายละเอียดใบสำคัญ (drill-down ชั้นที่ ③) — ธง ⚑ + ปุ่มกลับรายการ + ตารางบรรทัด + งวด",
      expect: ["สมุด", "ผู้บันทึก", "บัญชี", "เดบิต", "เครดิต", "รวม", "งวด", "กลับรายการ"],
      onlyDevice: "desktop",
    },
    {
      name: "reports-trial-balance",
      path: `/app/sys/${SYS}/account/reports/trial-balance?from=2026-08&to=2026-09&cmp=1`,
      note: "งบทดลอง + แถบเครื่องมือร่วม (§11.3) + คอลัมน์เทียบงวดก่อน + ตัวเลขคลิกได้ (drill-down)",
      expect: [
        "งบทดลอง",
        "ตั้งแต่",
        "ถึง",
        "เทียบงวดก่อน",
        "สาขา",
        "พิมพ์",
        "PDF",
        "Excel",
        "รหัส",
        "ชื่อบัญชี",
        "งวดก่อน",
        "คลิกตัวเลขเพื่อดูที่มา",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "reports-ledger-drill",
      path: `/app/sys/${SYS}/account/ledger?code=6800&from=2026-06-01&to=2026-08-31`,
      note: "ปลายทาง drill-down ชั้นที่ ② — บัญชีแยกประเภท 6800 ค่าเสื่อมราคา (ยอดยกมา/เคลื่อนไหว/ยกไป)",
      expect: ["บัญชีแยกประเภท", "ยอดยกมา", "ใบสำคัญ", "เดบิต", "เครดิต", "คงเหลือ", "ยกไป"],
      onlyDevice: "desktop",
    },
    {
      name: "periods-checklist",
      path: `/app/sys/${SYS}/account/periods?p=${PERIOD_OPEN}`,
      note: "หน้าปิดงวด (§11.4) — เช็กลิสต์ 4 ข้อของงวดที่ปิดไม่ได้ + ตารางงวด (ส.ค. ปิดแล้ว · ก.ย. เปิดอยู่)",
      expect: [
        "ปิดงวดบัญชี",
        "เช็กลิสต์ก่อนปิดงวด",
        "บัญชีพักรายการ (9999) เคลียร์แล้ว",
        "ไม่มีใบสำคัญที่ต้องตรวจ",
        "กระทบยอดธนาคารครบทุกช่องทาง",
        "ยื่น ภ.พ.30 ของงวดแล้ว",
        "บังคับ",
        "เตือน",
        "เดือน",
        "สถานะ",
        "ปิดโดย",
        "ปิดแล้ว",
        "เปิดอยู่",
        "สิงหาคม 2026",
        "กันยายน 2026",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "periods-checklist-closed",
      path: `/app/sys/${SYS}/account/periods?p=${PERIOD_CLOSED}`,
      note: "เช็กลิสต์ของงวดที่ปิดแล้ว (ทุกข้อผ่าน) — สถานะที่ 2 ของหน้าปิดงวด",
      expect: ["เช็กลิสต์ก่อนปิดงวด", PERIOD_CLOSED, "งวดนี้ปิดแล้ว", "เปิดงวดใหม่"],
      onlyDevice: "desktop",
    },
    {
      name: "assets-register",
      path: `/app/sys/${SYS}/account/assets`,
      note: "ทะเบียนสินทรัพย์ V2 (§11.5) — ตาราง 9 คอลัมน์ + สรุป 4 กล่อง + ปุ่มคิดค่าเสื่อมงวดนี้",
      expect: [
        "ทะเบียนสินทรัพย์",
        "ขึ้นทะเบียนสินทรัพย์",
        "คิดค่าเสื่อมงวดนี้",
        "รหัส",
        "ชื่อ",
        "หมวด",
        "วันที่ได้มา",
        "ต้นทุน",
        "ค่าเสื่อมสะสม",
        "มูลค่าสุทธิ",
        "สถานะ",
        "ทำรายการ",
        "FA-0001",
        "FA-0002",
        "ใช้งาน",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "assets-depreciation-preview",
      path: `/app/sys/${SYS}/account/assets?dep=1&period=${PERIOD_OPEN}`,
      note: 'พรีวิวก่อนกด "คิดค่าเสื่อมงวดนี้" (§11.5 "preview ก่อน") — ยอดต่อสินทรัพย์ + ยอดรวมที่จะลงบัญชี',
      expect: ["ตรวจก่อนลงบัญชี", "ค่าเสื่อมงวดนี้", "พร้อมลงบัญชี", "รวม", "ยืนยันลงบัญชีค่าเสื่อมงวด"],
      onlyDevice: "desktop",
      // 🔴 ไม่กดปุ่มยืนยัน — ภาพนี้ต้องไม่ลงบัญชีจริง (เฉลยค่าเสื่อม 6 แถวห้ามขยับ)
    },
    {
      name: "asset-detail",
      path: `/app/sys/${SYS}/account/assets/${ASSET_ID}`,
      note: "หน้าสินทรัพย์ + **ตารางค่าเสื่อมรายงวด** (§11.5 ของที่ 'มีข้อมูลแล้วแต่ไม่เคยแสดง')",
      expect: [
        "FA-0001",
        "ต้นทุน",
        "ค่าเสื่อมสะสม",
        "มูลค่าสุทธิ",
        "มูลค่าซาก",
        "วันที่ได้มา",
        "วันเริ่มคิดค่าเสื่อม",
        "อายุการใช้งาน",
        "ตารางค่าเสื่อมรายงวด",
        "งวด",
        "ใบสำคัญ",
        "2026-06",
        "2026-07",
        "2026-08",
        "ขาย / ตัดจำหน่าย",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "journal-mobile",
      path: `/app/sys/${SYS}/account/journal?from=2026-09-01&to=2026-09-30`,
      note: "บัญชีรายวันบนมือถือ 390 — ตารางเลื่อนแนวนอนได้ ไม่ล้นจอ",
      expect: ["บัญชีรายวัน", "ทั้งหมด", "เลขที่ JV", "รวมเดบิต"],
      onlyDevice: "mobile",
    },
    {
      name: "journal-modal-mobile",
      path: `/app/sys/${SYS}/account/journal?new=1&from=2026-09-01&to=2026-09-30`,
      note: "modal สร้างสมุดรายวันบนมือถือ 390 — ต้องกลายเป็นแผ่นเต็มจอ (sheetOnMobile) ไม่ใช่กล่องลอยที่ล้น",
      expect: ["สร้างสมุดรายวัน", "บรรทัดรายการ", "แนบไฟล์", "อนุมัติ"],
      onlyDevice: "mobile",
      expandModalForShot: '[data-testid="jv-modal"]',
      waitAfterClick: 400,
    },
  ],
  // ─────────── WO 8.3 — สิทธิ์ผู้ใช้งาน (§9.4 · g13) + การเชื่อมต่อ (§9.5 · g14/g14-menu) ───────────
  "8.3": [
    {
      name: "settings-permissions-matrix",
      path: `/app/sys/${SYS}/account/settings/permissions?s=matrix`,
      note: "ตั้งค่า › สิทธิ์ผู้ใช้งาน › สิทธิ์การใช้งาน — เทียบ g13 (ปุ่มบทบาท · ตาราง 8×7 · แถวเพดานอนุมัติ)",
      expect: [
        "ตั้งค่า",
        "สิทธิ์ผู้ใช้งาน",
        "ผู้ใช้งาน",
        "สิทธิ์การใช้งาน",
        "การเชื่อมต่อ",
        "กำหนดสิทธิ์แต่ละบทบาทต่อหมวดงาน",
        "เจ้าของ",
        "ผู้จัดการ",
        "พนักงานขาย",
        "ผู้อนุมัติ",
        "+ เพิ่มบทบาท",
        "บทบาทระบบ (เจ้าของ) แก้ไม่ได้",
        "หมวด",
        "ดู",
        "สร้าง/แก้ไข",
        "อนุมัติ",
        "รับ/จ่ายเงิน",
        "ยกเลิก/กลับรายการ",
        "ปิดงวด",
        "ตั้งค่า",
        "รายรับ",
        "รายจ่าย",
        "ผู้ติดต่อ",
        "สินค้า",
        "การเงิน",
        "บัญชี",
        "คลังเอกสาร",
        "เพดานอนุมัติ",
        "อนุมัติเอกสารได้ไม่เกิน",
        "ต่อรายการ (เว้นว่าง = ไม่จำกัด)",
        "บันทึก",
        "ยกเลิก",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-permissions-matrix-approver",
      path: `/app/sys/${SYS}/account/settings/permissions?s=matrix&r=role2`,
      note: "บทบาท 'ผู้อนุมัติ' — ช่องเพดานอนุมัติมีค่า 50,000.00 จริง (เหมือน g13)",
      // ค่า 50,000.00 อยู่ใน `value` ของช่องกรอก ไม่ใช่ข้อความบนหน้า → ตรวจที่บล็อก assert (matrix-cap)
      expect: ["ผู้อนุมัติ", "เพดานอนุมัติ", "อนุมัติเอกสารได้ไม่เกิน"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-permissions-users",
      path: `/app/sys/${SYS}/account/settings/permissions?s=users`,
      note: "ตั้งค่า › สิทธิ์ผู้ใช้งาน › ผู้ใช้งาน — ตารางคนที่มีสิทธิ์บัญชี + ปุ่มเชิญผู้ใช้",
      expect: [
        "ผู้ใช้งาน",
        "เชิญผู้ใช้",
        "ชื่อ",
        "อีเมล",
        "บทบาท",
        "สิทธิ์บัญชี (สรุป)",
        "เพดานอนุมัติ",
        "ทำรายการ",
        "ปนัดดา ขายดี",
        "วิชัย ผู้อนุมัติ",
        "฿50,000.00",
        "ไม่จำกัด",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-connections",
      path: `/app/sys/${SYS}/account/settings/connections?s=shark`,
      note: "ตั้งค่า › การเชื่อมต่อ › ระบบใน SHARK — เทียบ g14 (การ์ด 2 คอลัมน์ · ชิปสถานะ · toggle · บัญชีที่ใช้ · แถบกติกา)",
      expect: [
        "การเชื่อมต่อ · ระบบใน SHARK",
        "สมุดบัญชีเล่มนี้รับข้อมูลจากระบบต่อไปนี้อัตโนมัติ",
        "ระบบใน SHARK",
        "e-Tax Invoice",
        "เร็ว ๆ นี้",
        "แอปภายนอก/API",
        "หน้าร้าน (POS)",
        "สมาชิก",
        "CRM",
        "แชทลูกค้า",
        "คลังสินค้า",
        "พนักงานและเงินเดือน",
        "จอง/ทริป",
        "โรงแรม",
        "เชื่อมแล้ว",
        "ยังไม่เชื่อม",
        "ยังไม่มีระบบ",
        "สร้างผู้ติดต่ออัตโนมัติ",
        "ซิงก์ราคา/ต้นทุน",
        "ลงบัญชีอัตโนมัติ",
        "(ปิดอยู่)",
        "บัญชีที่ใช้",
        "แก้ไข",
        "เชื่อม",
        "เปิดระบบก่อน",
        "กติกาความปลอดภัย:",
        "ระบบที่ยังไม่เชื่อมจะไม่ลงบัญชีให้ (ไม่เชื่อม = ไม่ลงบัญชีให้)",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-connections-menu",
      path: `/app/sys/${SYS}/account/settings/connections?s=shark`,
      note: "เมนู ⋯ ของการ์ด POS — เทียบ g14-menu (ดูรายการที่ลง · ตัดการเชื่อม)",
      click: ['[data-testid="conn-menu-POS"] button'],
      waitAfterClick: 400,
      expect: ["ดูรายการที่ลง", "ตัดการเชื่อม"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-connections-api",
      path: `/app/sys/${SYS}/account/settings/connections?s=api`,
      note: "ตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API — คีย์ API · webhook (เหตุการณ์บัญชี) · Zapier/Make · bank feed 🕓",
      expect: [
        "คีย์ API",
        "ชื่อคีย์",
        "ตัวขึ้นต้น",
        "สร้างคีย์",
        "Webhook (แจ้งเหตุการณ์บัญชีไปยังระบบอื่น)",
        "ปลายทาง",
        "เหตุการณ์",
        "เมื่ออนุมัติเอกสารบัญชี",
        "เมื่อบันทึกรับ/จ่ายเงิน",
        "เมื่อใบแจ้งหนี้ถูกชำระครบ",
        "เมื่อปิดงวดบัญชี",
        "ยิงทดสอบ",
        "การส่งล่าสุด",
        "เชื่อมกับแอปอื่น",
        "bank feed",
        "เร็ว ๆ นี้",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-permissions-mobile",
      path: `/app/sys/${SYS}/account/settings/permissions?s=users`,
      note: "มือถือ 390: ตารางผู้ใช้งานกลายเป็นการ์ด (§13) — ต้องไม่ล้นแนวนอน",
      expect: ["ผู้ใช้งาน", "ปนัดดา ขายดี", "เพดานอนุมัติ", "หัวข้อตั้งค่า"],
      onlyDevice: "mobile",
    },
    {
      name: "settings-connections-mobile",
      path: `/app/sys/${SYS}/account/settings/connections?s=shark`,
      note: "มือถือ 390: การ์ดการเชื่อมต่อเรียง 1 คอลัมน์ — ต้องไม่ล้นแนวนอน",
      expect: ["ระบบใน SHARK", "หน้าร้าน (POS)", "เชื่อมแล้ว", "กติกาความปลอดภัย:"],
      onlyDevice: "mobile",
    },
  ],

  // ─────────── WO 8.2 — นโยบายบัญชี (§9.3 · ไม่มีเฟรม → ใช้ภาษาภาพของ f10 เหมือน 8.1) ───────────
  "8.2": [
    {
      name: "settings-policy-fiscal",
      path: `/app/sys/${SYS}/account/settings/policy?s=fiscal`,
      note: "หน้าตั้งค่า › นโยบายบัญชี › ปีบัญชี — โครงเดียวกับ f10 (เมนูซ้าย w-280 · การ์ดขวา max-w-2xl · ปุ่มบันทึก sticky) · เมนูย่อยเรียงตาม §9.3",
      expect: [
        "ตั้งค่า",
        "ข้อมูลกิจการ",
        "เอกสารและเลขที่",
        "นโยบายบัญชี",
        "ปีบัญชี",
        "ภาษีมูลค่าเพิ่ม (VAT)",
        "หัก ณ ที่จ่ายเริ่มต้น",
        "ประเภทราคาเริ่มต้น",
        "ล็อกข้อมูลก่อนวันที่",
        "การสร้างชื่อซ้ำ",
        "บัญชีรายรับ/รายจ่ายเริ่มต้น",
        "การออกเอกสารต่อ",
        "นิยามลูกค้าประจำ",
        "ปิดงวดอัตโนมัติ",
        "รายงานทางอีเมล",
        "Smart Insight",
        "เร็ว ๆ นี้",
        "เดือนเริ่มปีบัญชี",
        "เมษายน",
        "วันปิดงวดของแต่ละเดือน (ไม่บังคับ)",
        "ปีบัญชี 2026 (เม.ย. 2026–มี.ค. 2027)",
        "บันทึกการตั้งค่า",
        "ยกเลิก",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-policy-lock",
      path: `/app/sys/${SYS}/account/settings/policy?s=lock`,
      note: "หัวข้อ 'ล็อกข้อมูลก่อนวันที่' — ช่องวันที่ + หมายเหตุสีแดงบอกว่าล็อกอยู่ + ปุ่มปลดล็อก",
      expect: [
        "ล็อกข้อมูลก่อนวันที่",
        "ปิดไม่ให้ใครบันทึก แก้ไข หรือยกเลิกรายการย้อนหลังก่อนวันที่กำหนด",
        "31 ส.ค. 2026",
        "ปลดล็อก",
        "การดูรายงานย้อนหลังไม่กระทบ",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-policy-wht",
      path: `/app/sys/${SYS}/account/settings/policy?s=wht`,
      note: "หัวข้อ 'หัก ณ ที่จ่ายเริ่มต้น' — ตารางประเภทเงินได้ 8 แถว + อัตรา + บัญชีที่ผูก",
      expect: [
        "หัก ณ ที่จ่ายเริ่มต้น",
        "ประเภทเงินได้",
        "อัตรา (%)",
        "บัญชีค่าใช้จ่ายที่ใช้อัตรานี้",
        "40(5) ค่าเช่าทรัพย์สิน",
        "40(8) ค่าบริการ/อื่นๆ",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-policy-convert",
      path: `/app/sys/${SYS}/account/settings/policy?s=convert`,
      note: "หัวข้อ 'การออกเอกสารต่อ' — ปลายทางเริ่มต้น + สวิตช์คัดลอกหมายเหตุ/แท็ก (แถวสวิตช์แบบเดียวกับการ์ดกฎอัตโนมัติของ f10)",
      expect: [
        "การออกเอกสารต่อ",
        "จากใบเสนอราคา ไปที่",
        "ใบรับเงินมัดจำ",
        "จากใบสั่งซื้อ ไปที่",
        "คัดลอกหมายเหตุไปเอกสารใหม่",
        "คัดลอกแท็กไปเอกสารใหม่",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-policy-email",
      path: `/app/sys/${SYS}/account/settings/policy?s=email`,
      note: "หัวข้อ 'รายงานทางอีเมล' — สวิตช์รายวัน/รายสัปดาห์ + ช่องผู้รับ",
      expect: ["รายงานทางอีเมล", "สรุปรายวัน", "สรุปรายสัปดาห์", "ส่งถึงใคร", "รายงานมีแต่ตัวเลขรวม"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-policy-menu-mobile",
      path: `/app/sys/${SYS}/account/settings/policy`,
      note: "มือถือ 390: ยังไม่เลือกหัวข้อย่อย = เห็นรายการหัวข้อเต็มความกว้าง",
      expect: ["ตั้งค่า", "นโยบายบัญชี", "ปีบัญชี", "ล็อกข้อมูลก่อนวันที่", "รายงานทางอีเมล"],
      onlyDevice: "mobile",
    },
    {
      name: "settings-policy-lock-mobile",
      path: `/app/sys/${SYS}/account/settings/policy?s=lock`,
      note: "มือถือ 390: เนื้อหาหัวข้อ 'ล็อกข้อมูลก่อนวันที่' + ปุ่มย้อนกลับ — ต้องไม่ล้นแนวนอน",
      expect: ["ล็อกข้อมูลก่อนวันที่", "หัวข้อตั้งค่า", "ปลดล็อก"],
      onlyDevice: "mobile",
    },
  ],

  // ─────────── WO 8.1 — ตั้งค่าเอกสาร (§9.2 · เฟรม f10-settings.png / f10-settings-menu.png) ───────────
  "8.1": [
    {
      name: "settings-numbering",
      path: `/app/sys/${SYS}/account/settings/documents?s=numbering`,
      note: "หน้าตั้งค่า › เอกสารและเลขที่ › รูปแบบเลขที่เอกสาร — เทียบ f10-settings.png (เมนูซ้าย w-280 · ตาราง 6 คอลัมน์ · การ์ดกฎอัตโนมัติ 4 สวิตช์ · ปุ่มท้ายการ์ด)",
      expect: [
        "ตั้งค่า",
        "ข้อมูลกิจการ",
        "เอกสารและเลขที่",
        "รูปแบบเลขที่เอกสาร",
        "ข้อความท้ายเอกสาร",
        "ลิงก์สาธารณะและ QR",
        "นโยบายบัญชี",
        "สิทธิ์ผู้ใช้งาน",
        "การเชื่อมต่อ",
        "แพ็กเกจและการใช้งาน",
        "ตัวอย่างเลขถัดไปอัปเดตทันทีเมื่อแก้รูปแบบ",
        "ชนิดเอกสาร",
        "คำนำหน้า",
        "รูปแบบ",
        "รีเซ็ตเลข",
        "ตัวอย่างเลขถัดไป",
        "ใบเสนอราคา",
        "ใบแจ้งหนี้",
        "ใบเสร็จรับเงิน",
        "ใบกำกับภาษีขาย",
        "บันทึกค่าใช้จ่าย",
        "ใบสั่งซื้อ (PO)",
        "กฎอัตโนมัติของเอกสาร",
        "ออกใบกำกับภาษีอัตโนมัติเมื่อรับชำระ",
        "เปิดลิงก์สาธารณะให้ลูกค้าขอใบกำกับภาษีเอง",
        "ล็อกเลขที่เอกสารเมื่อออกแล้ว",
        "เตือนเมื่อเลขที่เอกสารข้ามลำดับ",
        "คืนค่าเริ่มต้น",
        "บันทึกการตั้งค่า",
        "ยกเลิก",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "settings-menu",
      path: `/app/sys/${SYS}/account/settings/documents?s=numbering`,
      note: 'เปิดเมนู "ตั้งค่า" บนแถบเมนู — เทียบ f10-settings-menu.png (6 รายการ · แพ็กเกจฯ จาง + ป้าย "เร็ว ๆ นี้")',
      expect: ["ข้อมูลกิจการ", "เอกสารและเลขที่", "นโยบายบัญชี", "สิทธิ์ผู้ใช้งาน", "การเชื่อมต่อ", "แพ็กเกจและการใช้งาน", "เร็ว ๆ นี้"],
      onlyDevice: "desktop",
      click: ['[data-testid="acc-menu-settings"]'],
      waitAfterClick: 300,
    },
    {
      name: "settings-tags",
      path: `/app/sys/${SYS}/account/settings/documents?s=tags`,
      note: "หัวข้อย่อย แท็ก (§9.2) — รายการแท็กพร้อมจุดสี · ชนิดเอกสารที่ใช้ได้ · จำนวนใบที่ติดแท็ก · ปุ่มเพิ่มแท็ก",
      expect: ["กลุ่มจัดประเภท (แท็ก)", "เพิ่มแท็ก", "ทริปสิมิลัน", "ลูกค้าองค์กร", "ทุกชนิดเอกสาร", "แก้ไข", "เก็บเข้ากรุ"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-print",
      path: `/app/sys/${SYS}/account/settings/documents?s=print`,
      note: "หัวข้อย่อย เทมเพลตพิมพ์ (§9.2) — เลือกเทมเพลต 3 แบบ · ภาษา TH/EN · ฟิลด์ที่แสดง · ปุ่มดูตัวอย่าง",
      expect: ["รายงานเอกสาร (เทมเพลตพิมพ์)", "เทมเพลต", "ภาษาบนเอกสาร", "ฟิลด์ที่แสดงบนเอกสาร", "ดูตัวอย่าง", "โลโก้กิจการ", "ตราประทับ", "ลายเซ็น", "รูปสินค้า"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-print-preview",
      path: `/app/sys/${SYS}/account/settings/documents?s=print`,
      note: "modal ดูตัวอย่างเอกสารพิมพ์ — iframe หน้าพิมพ์ตัวจริงของเอกสารจริง (ไม่ใช่ภาพจำลอง)",
      expect: ["ตัวอย่างเอกสารพิมพ์"],
      onlyDevice: "desktop",
      click: ['[data-testid="print-preview-open"]'],
      waitAfterClick: 900,
    },
    {
      name: "settings-org",
      path: `/app/sys/${SYS}/account/settings`,
      note: "หน้าตั้งค่า › ข้อมูลกิจการ (§9.1 ของเดิม) หลัง restyle เข้าโครง f10 — เมนูซ้าย w-280 + ฟอร์มขวา max-w-2xl",
      expect: ["ตั้งค่า", "ข้อมูลกิจการ", "เอกสารและเลขที่", "ชื่อกิจการ", "เลขผู้เสียภาษี", "บันทึกการตั้งค่า", "โลโก้ ตราประทับ ลายเซ็น"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-menu-mobile",
      path: `/app/sys/${SYS}/account/settings/documents`,
      note: "มือถือ 390: ยังไม่เลือกหัวข้อย่อย = เห็นรายการหัวข้อเต็มความกว้าง (accordion) ไม่มีเนื้อหาแทรก",
      expect: ["ตั้งค่า", "ข้อมูลกิจการ", "เอกสารและเลขที่", "รูปแบบเลขที่เอกสาร", "นโยบายบัญชี"],
      onlyDevice: "mobile",
    },
    {
      name: "settings-numbering-mobile",
      path: `/app/sys/${SYS}/account/settings/documents?s=numbering`,
      note: "มือถือ 390: เลือกหัวข้อย่อยแล้ว = เห็นเฉพาะเนื้อหา + ปุ่มย้อนกลับ · ตารางเลื่อนแนวนอนได้ ไม่ล้นจอ",
      expect: ["ตั้งค่า", "หัวข้อตั้งค่า", "รูปแบบเลขที่เอกสาร", "กฎอัตโนมัติของเอกสาร"],
      onlyDevice: "mobile",
    },
  ],
  "6.1": [
    {
      name: "chart-of-accounts",
      path: `/app/sys/${SYS}/account/accounts?a=${COA_CASH_ID}`,
      note: "หน้าผังบัญชี สถานะเดียวกับ f8 — ต้นไม้กางถึงบัญชีเงินสด · แผงขวา รหัส·ชื่อ + ป้าย + ฟิลด์ + ยอด + เคลื่อนไหวล่าสุด 5 แถว",
      expect: [
        "ผังบัญชี",
        "รายการบัญชี",
        "ย่อ/ขยายทั้งหมด",
        "สินทรัพย์ (1)",
        "หนี้สิน (2)",
        "ส่วนของเจ้าของ (3)",
        "รายได้ (4)",
        "ต้นทุนขาย (5)",
        "ค่าใช้จ่าย (6)",
        "ดูบัญชีแยกประเภท",
        "เปิดใช้งาน",
        "ผูกกับบัญชีเงิน",
        "ผังบัญชีหลัก",
        "ผังบัญชีรอง",
        "ผังบัญชีย่อย",
        "ประเภทบัญชี",
        "อัตราหัก ณ ที่จ่ายเริ่มต้น",
        "ประเภทภาษี",
        "คำอธิบาย",
        "ยอดคงเหลือ ณ",
        "เคลื่อนไหวเดือนนี้",
        "เคลื่อนไหวล่าสุด",
        "ดูทั้งหมด",
        "แก้ไขบัญชี",
        "นำเข้าผังบัญชี",
        "พิมพ์",
        "เพิ่มบัญชีเงิน",
        "เพิ่มบัญชี",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "chart-of-accounts-menu",
      path: `/app/sys/${SYS}/account/accounts?a=${COA_CASH_ID}`,
      note: 'เปิดเมนู "บัญชี" บนแถบเมนู — เทียบ f8-chart-of-accounts-menu.png (ผังบัญชี/สมุดรายวัน/บัญชีแยกประเภท/งบ 5 ตัว/ภาษี/ปิดงวด/สินทรัพย์/อายุหนี้)',
      expect: ["ผังบัญชี", "สมุดรายวัน", "บัญชีแยกประเภท", "งบทดลอง", "ปิดงวดบัญชี"],
      onlyDevice: "desktop",
      click: ['[data-testid="acc-menu-accounting"]'],
      waitAfterClick: 300,
    },
    {
      name: "chart-add-modal",
      path: `/app/sys/${SYS}/account/accounts?new=1`,
      note: 'modal "เพิ่มบัญชี" (§11.1) — หมวดย่อย · รหัส + คำใบ้ช่วงรหัส · ประเภท (สืบทอด) · ชื่อ TH/EN · WHT · ภาษี · คำอธิบาย',
      expect: ["เพิ่มบัญชี", "หมวดย่อย", "รหัสบัญชี", "รหัสต้องอยู่ในช่วง", "ประเภทบัญชี", "ชื่อบัญชี (ไทย)", "ชื่อบัญชี (อังกฤษ)", "อัตราหัก ณ ที่จ่ายเริ่มต้น", "ประเภทภาษี (ฝั่งซื้อ)", "คำอธิบาย", "บันทึก"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="coa-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "chart-import-preview",
      path: `/app/sys/${SYS}/account/import/chart-of-accounts`,
      note: "ขั้น ③ ตรวจสอบของการนำเข้าผังบัญชี — ไฟล์ 10 บัญชี (8 ผ่าน · 2 ผิด: รหัสซ้ำ 4910 · รหัสนอกช่วง 6410)",
      expect: ["นำเข้าผังบัญชี"],
      onlyDevice: "desktop",
      flow: [
        { upload: 'input[type="file"]', filePath: FIXTURE_CSV_COA_IMPORT },
        { waitFor: '[data-testid="import-map-code"]' },
        { click: '[data-testid="btn-goto-preview"]' },
        { waitFor: '[data-testid="import-count-err"]' },
      ],
      expectBeforeShot: [
        { sel: '[data-testid="import-count-ok"]', kind: "text", equals: "พร้อมนำเข้า 8" },
        { sel: '[data-testid="import-count-err"]', kind: "text", equals: "ผิดพลาด 2" },
      ],
    },
    {
      name: "chart-print",
      path: `/app/sys/${SYS}/account/accounts/print`,
      note: "หน้าพิมพ์ผังบัญชี (ปุ่ม 'พิมพ์' ของ f8) — ตารางแบนเรียงตามรหัส + หมวด/หมวดรอง/หมวดย่อย + ยอดคงเหลือ",
      expect: ["ผังบัญชี", "รหัส", "ชื่อบัญชี", "หมวดรอง", "หมวดย่อย", "ยอดคงเหลือ", "กลับไปผังบัญชี"],
      onlyDevice: "desktop",
    },
    {
      name: "chart-mapping",
      path: `/app/sys/${SYS}/account/accounts/mapping`,
      note: "หน้าผูกบัญชีอัตโนมัติ (§7.10) ที่ย้ายออกจากหน้าผังบัญชีเดิม — เข้าจากแผงขวาของบัญชีที่ระบบใช้",
      // 🔴 10.1 WO 6.1: WO 9.4 เปลี่ยนคีย์ดิบ (AR/AP/VAT_INPUT/SUSPENSE) เป็นป้ายไทยผ่าน mappingKeyLabel()
      // (src/lib/modules/account/coa.ts) — ยืนยันทั้ง "เจอป้ายไทย" และ "ไม่เจอคีย์ดิบเดิม" (verify ตรงกับ
      // หน้าจริง 5 ก.ย.: /app/sys/.../account/accounts/mapping ไม่มี AR/AP/VAT_INPUT/SUSPENSE หลงเหลือแล้ว)
      expect: ["การผูกบัญชีอัตโนมัติ", "ลูกหนี้การค้า", "เจ้าหนี้การค้า", "ภาษีซื้อ", "บัญชีพักรายการ", "บันทึก"],
      expectAbsent: ["AR", "AP", "VAT_INPUT", "SUSPENSE"],
      onlyDevice: "desktop",
    },
    {
      name: "ledger-page",
      path: `/app/sys/${SYS}/account/ledger?account=${COA_CASH_ID}&from=2026-09-01&to=2026-09-30`,
      note: "ปลายทางลิงก์ 'ดูบัญชีแยกประเภท' — ยอดยกมา/เคลื่อนไหว/ยอดยกไป (WO 6.1 รอบ 2: รวมทุกสถานะแล้ว)",
      expect: ["บัญชีแยกประเภท", "ยอดยกมา", "เคลื่อนไหวในงวด", "เดบิต", "เครดิต"],
      onlyDevice: "desktop",
    },
    {
      name: "chart-tree-mobile",
      path: `/app/sys/${SYS}/account/accounts`,
      note: "มือถือ 390 — ยังไม่เลือกบัญชี = เห็นต้นไม้เต็มจอ (แบบลิสต์ accordion ตาม f13) ไม่มีคอลัมน์ขวาเบียด",
      expect: ["ผังบัญชี", "รายการบัญชี", "สินทรัพย์ (1)", "หนี้สิน (2)"],
      onlyDevice: "mobile",
    },
    {
      name: "chart-detail-mobile",
      path: `/app/sys/${SYS}/account/accounts?a=${COA_CASH_ID}`,
      note: "มือถือ 390 — เลือกบัญชีแล้ว = แผ่นรายละเอียดเต็มจอ + ลิงก์ย้อนกลับ (ต้นไม้ซ่อน)",
      expect: ["กลับไปรายการบัญชี", "ดูบัญชีแยกประเภท", "ยอดคงเหลือ ณ", "เคลื่อนไหวล่าสุด"],
      onlyDevice: "mobile",
    },
  ],
  // WO 1.8 — ตัวช่วยนำเข้า CSV (§8.5): อัปโหลดไฟล์ตัวอย่างจริงผ่าน uploadFile() แล้วเดินสเต็ปเปอร์ด้วย DOM
  // ① อัปโหลด → ② จับคู่คอลัมน์ (auto-match ผ่านแล้ว ใช้ค่าเริ่มต้น) → ③ ตรวจสอบ (ถ่ายภาพ) → ④⑤ กดนำเข้า (ถ่ายภาพผลลัพธ์)
  "1.8": [
    {
      name: "import-documents-preview",
      path: `/app/sys/${SYS}/account/import/documents?side=revenue`,
      note: "ขั้น ③ ตรวจสอบ — ไฟล์ตัวอย่าง 20 แถว (18 ok · 2 err: วันที่ผิด/ยอดติดลบ) ผ่าน uploadFile จริง",
      expect: ["นำเข้าเอกสารรายรับ"],
      flow: [
        { upload: 'input[type="file"]', filePath: FIXTURE_CSV_PATH_18 },
        { waitFor: '[data-testid="import-map-ref"]' },
        { click: '[data-testid="btn-goto-preview"]' },
        { waitFor: '[data-testid="import-count-err"]' },
      ],
      expectBeforeShot: [
        { sel: '[data-testid="import-count-ok"]', kind: "text", equals: "18" },
        { sel: '[data-testid="import-count-warn"]', kind: "text", equals: "0" },
        { sel: '[data-testid="import-count-err"]', kind: "text", equals: "2" },
      ],
    },
    {
      // เดสก์ท็อป+มือถือรัน "กดนำเข้าจริง" คนละไฟล์ (FIXTURE_CSV_PATH_18 vs _MOBILE) — ไฟล์เดียวกันจะชน
      // idempotency (refId เดิม) พอถึงรอบที่สอง ⇒ ได้ "สร้างใหม่ 0" แทน 18 (ดูคอมเมนต์เหนือ FIXTURE_CSV_PATH_18)
      name: "import-documents-result",
      path: `/app/sys/${SYS}/account/import/documents?side=revenue`,
      note: 'ขั้น ⑤ สรุปผล (เดสก์ท็อป) — ติ๊ก "ข้ามแถวที่ผิดพลาด" (ค่าเริ่มต้น) แล้วกดนำเข้า → 18 ร่างสำเร็จ (ลบทิ้งใน cleanupFixture)',
      expect: [],
      onlyDevice: "desktop",
      flow: [
        { upload: 'input[type="file"]', filePath: FIXTURE_CSV_PATH_18 },
        { waitFor: '[data-testid="import-map-ref"]' },
        { click: '[data-testid="btn-goto-preview"]' },
        { waitFor: '[data-testid="btn-import-run"]' },
        { click: '[data-testid="btn-import-run"]' },
        { waitFor: '[data-testid="import-result"]' },
      ],
      expectBeforeShot: [{ sel: '[data-testid="import-result"]', kind: "text", equals: "สร้างใหม่ 18 รายการ" }],
    },
    {
      name: "import-documents-result",
      path: `/app/sys/${SYS}/account/import/documents?side=revenue`,
      note: 'ขั้น ⑤ สรุปผล (มือถือ) — ไฟล์คนละชุดกับเดสก์ท็อป กันชน idempotency',
      expect: [],
      onlyDevice: "mobile",
      flow: [
        { upload: 'input[type="file"]', filePath: FIXTURE_CSV_PATH_18_MOBILE },
        { waitFor: '[data-testid="import-map-ref"]' },
        { click: '[data-testid="btn-goto-preview"]' },
        { waitFor: '[data-testid="btn-import-run"]' },
        { click: '[data-testid="btn-import-run"]' },
        { waitFor: '[data-testid="import-result"]' },
      ],
      expectBeforeShot: [{ sel: '[data-testid="import-result"]', kind: "text", equals: "สร้างใหม่ 18 รายการ" }],
    },
  ],
  // WO 7.2 — กล่องขาเข้า + AI อ่านบิล (§12 · g15-documents-inbox.png เดสก์ท็อป / g20-inbox.png มือถือ)
  "7.2": [
    {
      name: "inbox",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note:
        "กล่องขาเข้า สถานะเริ่มต้น — เทียบ g15 (เดสก์ท็อป: แท็บ ยังไม่เชื่อมต่อ/เชื่อมต่อแล้ว · แถบอีเมล+ที่มา+ค้นหา · " +
        "การ์ด thumb ใหญ่ + แผง AI อ่านได้ (ผู้ขาย/ยอด/วันที่/VAT/เลขที่ใบกำกับ + จุดความมั่นใจ) · ปุ่ม 3 ปุ่ม · แผงขวา) " +
        "และ g20 (มือถือ: ปุ่มถ่ายบิล + สรุป AI บรรทัดเดียว + ปุ่ม 3 ปุ่มแถวเดียว)",
      // ข้อความที่ต้องมี **ทั้ง 2 ขนาด** เท่านั้น — ป้ายที่เป็นของเดสก์ท็อปล้วน (แถว label ของแผง AI ·
      // ปุ่มชื่อยาว) อยู่ในภาพ inbox-desktop-side · ของมือถือล้วนอยู่ใน inbox-mobile-capture
      expect: [
        "กล่องขาเข้า",
        "ยังไม่เชื่อมต่อ",
        "เชื่อมต่อแล้ว",
        "AI อ่านได้",
        "VAT",
        "AI อ่านไม่ได้",
        "สร้างบันทึกค่าใช้จ่าย",
        "ปตท. สถานีบริการฉลอง",
        "฿1,240.00",
      ],
    },
    {
      name: "inbox-desktop-side",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note: 'แผงขวาของ g15 ("เอกสารที่สร้างจากกล่องขาเข้าเดือนนี้" + "วิธีส่งบิลเข้ากล่อง") + แถบตัวกรองที่มี inbox@',
      expect: [
        "เอกสารที่สร้างจากกล่องขาเข้าเดือนนี้",
        "ประหยัดเวลา",
        "วิธีส่งบิลเข้ากล่อง",
        "ส่งรูปบิลเข้า LINE OA ของร้าน",
        "ถ่ายรูปบิลผ่านแอป SHARK แล้วอัปโหลด",
        "ส่งเข้าอีเมล:",
        "ที่มา:",
        "อ่านด้วย AI ทั้งหมด",
        // แถว label ของแผง AI + ปุ่มชื่อเต็ม (เดสก์ท็อปเท่านั้น — g15)
        "ผู้ขาย",
        "ยอด",
        "เลขที่ใบกำกับ",
        "ผู้ส่ง:",
        "แนบกับเอกสารที่มี",
        "ไม่ใช่เอกสารบัญชี",
        "อ่านด้วย AI",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "inbox-mobile-capture",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note: "มือถือ g20: หัวเรื่อง + บรรทัดรอง + ปุ่มดำ ถ่ายบิล + ลิงก์ หรืออัปโหลดจากเครื่อง",
      // g20: ปุ่มบนการ์ดใช้ป้ายสั้น "แนบ"/"ไม่ใช่" + แผง AI สรุปบรรทัดเดียว
      expect: ["ไฟล์ที่ยังไม่ผูกเอกสาร", "ถ่ายบิล", "หรืออัปโหลดจากเครื่อง", "แนบ", "ไม่ใช่", "· VAT ฿81.12"],
      onlyDevice: "mobile",
    },
    {
      name: "inbox-create-sheet",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note:
        'แผ่นยืนยัน "สร้างบันทึกค่าใช้จ่าย" ของบิล ปตท. — รูปบิลคู่กับค่าที่จะบันทึก (แก้ได้ทุกช่อง) + รายการในบิล ' +
        "(เปิดอย่างเดียว ไม่กดยืนยัน — ไม่งั้นตัวนับของชุดข้อมูล QC จะเพี้ยน)",
      expect: [
        "สร้างบันทึกค่าใช้จ่ายจากบิล",
        "ผู้ขาย",
        "เลขผู้เสียภาษี",
        "เลขที่ใบกำกับ",
        "วันที่บนบิล",
        "ชนิดเอกสาร",
        "ยอดรวมทั้งสิ้น",
        "VAT ในยอดนี้",
        "ยอดก่อน VAT",
        "รายการในบิล",
        "สร้างร่างค่าใช้จ่าย",
      ],
      click: [`[data-testid="inbox-create-${E.inbox?.ids?.done ?? ""}"]`],
      waitAfterClick: 400,
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="inbox-create-sheet"]',
    },
    {
      // พิสูจน์เส้นทางจากหน้าคลังเอกสาร (WO 7.1): ปุ่ม "+ สร้าง/แนบเอกสาร" ชี้มา `?create=<id>`
      // แล้วต้องเปิดแผ่นยืนยันของไฟล์นั้นให้เองทันทีที่หน้าโหลด (ไม่ต้องกดซ้ำ)
      name: "inbox-create-from-documents",
      path: `/app/sys/${SYS}/account/documents/inbox?create=${E.inbox?.ids?.done ?? ""}`,
      note: 'เปิดหน้าด้วย ?create=<id> (ลิงก์จากหน้าคลังเอกสาร) → แผ่นยืนยันเปิดเองพร้อมค่าที่ AI อ่านได้',
      expect: ["สร้างบันทึกค่าใช้จ่ายจากบิล", "ยอดก่อน VAT", "สร้างร่างค่าใช้จ่าย"],
      onlyDevice: "desktop",
      waitAfterClick: 300,
      expandModalForShot: '[data-testid="inbox-create-sheet"]',
    },
    {
      name: "inbox-create-sheet-mobile",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note: "แผ่นยืนยันบนมือถือ (sheet เต็มจอ · §13) — ปุ่มบนการ์ดมือถือคือปุ่มแรกของแถว 3 ปุ่ม",
      expect: ["สร้างบันทึกค่าใช้จ่ายจากบิล", "ยอดรวมทั้งสิ้น", "สร้างร่างค่าใช้จ่าย"],
      click: [`[data-testid="inbox-create-m-${E.inbox?.ids?.done ?? ""}"]`],
      waitAfterClick: 400,
      onlyDevice: "mobile",
      expandModalForShot: '[data-testid="inbox-create-sheet"]',
    },
  ],
  // WO 7.1 — คลังเอกสาร V2 (§12 · f9-documents.png / f9-documents-menu.png)
  "7.1": [
    {
      name: "documents-list",
      path: `/app/sys/${SYS}/account/documents`,
      note: "หน้าคลังเอกสาร สถานะเริ่มต้น (แท็บทั้งหมด) — เทียบ f9-documents.png: แถบอัปโหลด · แท็บ+badge · ตัวกรองบรรทัดเดียว · ตาราง 6 คอลัมน์ · footer ในการ์ด",
      expect: [
        "คลังเอกสาร",
        "กล่องขาเข้า",
        "อัปโหลดไฟล์",
        "ลากไฟล์มาวางที่นี่",
        "ทั้งหมด",
        "ยังไม่ออกเอกสาร",
        "ออกเอกสารแล้ว",
        "วันที่อัปโหลด",
        "ประเภท",
        "ผู้อัปโหลด",
        "ผู้อัปโหลด:",
        "โฟลเดอร์:",
        "ไฟล์",
        // "ค้นหาชื่อไฟล์, ผู้นำเข้า" = placeholder (ไม่อยู่ใน innerText ตามธรรมเนียมไฟล์นี้) · "เอกสารที่ผูก" =
        // หัวคอลัมน์เดสก์ท็อปเท่านั้น (การ์ดมือถือไม่มีหัวคอลัมน์) — ยืนยันแยกด้วย data-testid ด้านล่างแทน
      ],
    },
    {
      name: "documents-row-menu",
      path: `/app/sys/${SYS}/account/documents?tab=unlinked`,
      note: 'เปิดเมนู "ทำรายการ ▾" ของไฟล์ยังไม่ผูก (unlinked3) — เทียบ f9-documents-menu.png',
      expect: ["ดูตัวอย่างไฟล์", "สร้างเอกสารจากไฟล์", "แนบกับเอกสารที่มีอยู่", "เปลี่ยนประเภท", "ย้ายโฟลเดอร์", "ดาวน์โหลด", "ลบไฟล์"],
      onlyDevice: "desktop",
      click: [`[data-testid="attachment-row-menu-${E.attachments?.ids?.unlinked3 ?? ""}"] button`],
      waitAfterClick: 300,
    },
    {
      // WO 7.1 round 2 — พิสูจน์บั๊กที่แก้แล้ว: unlinked1 คือแถว "ท้ายสุด" ของแท็บทั้งหมด (สร้างก่อนสุด ⇒ เรียง
      // created desc มาอยู่ล่างสุด) — ก่อนแก้ (PortalMenu) เมนูของแถวนี้ถูกตัดเหลือ 2/7 รายการ (ดู wo-notes/7.1.md
      // ข้อ "บั๊กที่พบระหว่างทำ") หลังแก้ต้องเห็นครบ 7 รายการเหมือนแถวอื่นทุกประการ
      name: "documents-row-menu-last",
      path: `/app/sys/${SYS}/account/documents`,
      note: 'เปิดเมนู "ทำรายการ ▾" ของแถวท้ายสุดในตาราง (unlinked1) — พิสูจน์ว่า dropdown ไม่ถูกตัดอีกต่อไป (บั๊ก overflow-x-auto ที่แก้ด้วย PortalMenu)',
      expect: ["ดูตัวอย่างไฟล์", "สร้างเอกสารจากไฟล์", "แนบกับเอกสารที่มีอยู่", "เปลี่ยนประเภท", "ย้ายโฟลเดอร์", "ดาวน์โหลด", "ลบไฟล์"],
      onlyDevice: "desktop",
      click: [`[data-testid="attachment-row-menu-${E.attachments?.ids?.unlinked1 ?? ""}"] button`],
      waitAfterClick: 300,
    },
    {
      name: "documents-grid",
      path: `/app/sys/${SYS}/account/documents?view=grid`,
      note: "มุมมอง grid (§12 list/grid toggle) — การ์ดใหญ่ thumb เต็มความกว้าง",
      expect: ["คลังเอกสาร", "ทั้งหมด"],
      onlyDevice: "desktop",
    },
    {
      name: "documents-upload-modal",
      path: `/app/sys/${SYS}/account/documents?upload=1`,
      note: 'modal "อัปโหลดไฟล์" — อัปโหลดจริง 3 ไฟล์ (pdf/jpg/png) ผ่าน uploadAttachmentsAction แล้วดูรายการความคืบหน้า (ลบทิ้งใน cleanupFixture)',
      expect: ["อัปโหลดไฟล์", "ลากไฟล์มาวาง หรือ", "เลือกไฟล์", "โฟลเดอร์ (ไม่บังคับ)"],
      onlyDevice: "desktop",
      flow: [
        {
          upload: '[data-testid="documents-upload-modal-input"]',
          filePath: [`${FIXTURE_ATTACH_DIR}/receipt.pdf`, `${FIXTURE_ATTACH_DIR}/bill-ptt.jpg`, `${FIXTURE_ATTACH_DIR}/photo.png`],
        },
        { waitFor: '[data-testid="attachment-upload-progress"]' },
        { waitFor: '[data-testid="attachment-upload-ok"]' },
      ],
    },
    {
      name: "documents-attach-modal",
      path: `/app/sys/${SYS}/account/documents`,
      note: 'modal "แนบกับเอกสารที่มีอยู่" (เปิดจากปุ่ม "+ สร้าง/แนบเอกสาร" ในตาราง)',
      expect: ["แนบกับเอกสารที่มีอยู่"], // ช่องค้นหาเป็น placeholder เท่านั้น — ไม่อยู่ใน innerText
      onlyDevice: "desktop",
      click: ['[data-testid="attachment-link-cell-btn"]', '[data-testid="attachment-attach-existing"]'],
      waitAfterClick: 300,
    },
  ],
  // WO 1.9 — เอกสารประจำ (§0.3 ข้อ 7) + ศูนย์แจ้งเตือน (§0.3 ข้อ 4)
  "1.9": [
    {
      name: "recurring-list",
      path: `/app/sys/${SYS}/account/recurring`,
      note: "หน้ารายการเอกสารประจำ — ต้องเห็น 2 กฎ พร้อมความถี่/รอบถัดไป/สถานะ",
      expect: ["เอกสารประจำ", "ค่าเช่าสำนักงาน", "ค่าบริการดูแลระบบ", "ทุกเดือน", "ทุกสัปดาห์"],
    },
    {
      name: "recurring-form",
      path: `/app/sys/${SYS}/account/recurring/${fx19.ruleMonthlyId}/edit`,
      note: "ฟอร์มเอกสารประจำ — การ์ดตารางเวลา + ผู้ติดต่อ + ตารางรายการ (ฟอร์ม §5.2 ที่ตัดวันที่ออก)",
      expect: ["แก้ไขเอกสารประจำ", "ตารางเวลา", "ความถี่", "วันที่เริ่ม", "รายการในแม่แบบ"],
    },
    {
      name: "notifications",
      path: "/app/notifications",
      note: "ศูนย์แจ้งเตือน — ต้องเห็นแถวเตือน 3 รายการที่ WO 1.9 เขียน",
      expect: ["ศูนย์แจ้งเตือน", "ครบกำหนดพรุ่งนี้", "พ้นกำหนดชำระแล้ว", "เช็คถึงกำหนด"],
    },
  ],
  // WO 2.2 — หน้าหลัก V2 (§4) เทียบ f1 (เดสก์ท็อป) + f2 (dropdown "+ สร้างเอกสาร") + f11 (มือถือ)
  // ไม่ต้องมี fixture พิเศษ — ตัวเลขทั้งหมดมาจากชุด seed เดิมที่ qc-acc-v2-dashboard.mts (WO 2.1) ยืนยันแล้ว
  "2.2": [
    {
      name: "hub",
      path: `/app/sys/${SYS}/account`,
      note: "หน้าหลัก V2 เต็มหน้า — KPI 4 · กราฟรายรับ-รายจ่าย + อายุหนี้ · โดนัท 2 ใบ + เงินคุณอยู่ไหน · เอกสารที่ออก · งานที่รอคุณ + เอกสารล่าสุด · 3 การ์ดอันดับ · บัญชีที่ติดตาม (f1)",
      expect: [
        "หน้าหลัก",
        "ค้างรับ (ลูกหนี้)",
        "ค้างจ่าย (เจ้าหนี้)",
        "เงินคงเหลือรวม",
        "ภาพรวมรายรับและรายจ่าย",
        "รอรับชำระ / รอชำระ",
        "อายุหนี้ 5 ช่วง",
        "รายได้เดือนนี้",
        "ค่าใช้จ่ายเดือนนี้",
        "เงินคุณอยู่ไหน",
        "เอกสารที่ออก",
        "งานที่รอคุณ",
        "เอกสารล่าสุด",
        "ขายอะไรดีสุด",
        "ขายใครได้มากที่สุด",
        "รายได้อะไรมากที่สุด",
        "บัญชีเงินที่ติดตาม",
        "บัญชีที่ติดตาม",
      ],
    },
    {
      name: "hub-create-open",
      path: `/app/sys/${SYS}/account`,
      note: 'ปุ่มดำ "+ สร้างเอกสาร ▾" เปิด dropdown 2 คอลัมน์ (รายรับ | รายจ่าย) — เทียบ f2',
      expect: ["หน้าหลัก", "รายรับ", "รายจ่าย"],
      // 2 selector = เดสก์ท็อป + มือถือ (คอมโพเนนต์เดียวกันเรนเดอร์ 2 ชุดซ่อนด้วย CSS — testid แยกกันตาม
      // DashCreateMenu.tsx กันคลิกโดนปุ่มที่ซ่อนอยู่อีก breakpoint เหมือน ref-row-/ref-card- ของ WO 1.6)
      click: ['[data-testid="btn-create-doc"]', '[data-testid="btn-create-doc-m"]'],
      waitAfterClick: 300,
    },
    {
      name: "hub-checklist",
      path: `/app/sys/${SYS}/account?checklist=1`,
      note: "บังคับโชว์เช็กลิสต์เริ่มต้น 5 ขั้นด้วย ?checklist=1 (tenant QC ทำครบทุกข้อแล้ว ปกติจะซ่อน — สำหรับถ่ายภาพ QC เท่านั้น)",
      expect: ["เริ่มต้นใช้งานบัญชี", "ตั้งค่ากิจการ", "เพิ่มช่องทางเงิน", "เพิ่มลูกค้า/สินค้า", "ออกเอกสารใบแรก", "เชื่อมระบบ"],
    },
  ],
  // WO 2.3 — "ดูภาพรวม" รายรับ/รายจ่าย (§6) เทียบ f4-expense-overview.png (+ -menu.png)
  // ไม่ต้องมี fixture พิเศษ — ตัวเลขทั้งหมดมาจากชุด seed เดิมที่ acc-v2-expected-dashboard.mts (คีย์ "overview") ยืนยันแล้ว
  "2.3": [
    {
      name: "revenue-overview",
      path: `/app/sys/${SYS}/account/overview/revenue`,
      note: "ดูภาพรวมรายรับ — กราฟแท่งซ้อน 12 เดือน + 4 ตัวเลข · เอกสารที่ออก · ขายอะไรดีสุด/ขายใคร/รายได้อะไร · ลูกหนี้ที่ติดตาม",
      expect: [
        "ภาพรวมรายรับ",
        "รายรับรายเดือน",
        "ชำระแล้ว",
        "รอชำระ",
        "พ้นกำหนด",
        "เอกสารที่ออก",
        "ขายอะไรดีสุด",
        "ขายใครได้มากที่สุด",
        "รายได้อะไรมากที่สุด",
        "ลูกหนี้ที่ติดตาม",
      ],
    },
    {
      name: "expense-overview",
      path: `/app/sys/${SYS}/account/overview/expense`,
      note: "ดูภาพรวมรายจ่าย — ตรง f4 เป๊ะ: กราฟแท่งซ้อน + 4 ตัวเลข · เอกสารที่ออก 4 ชนิด · จ่ายให้ใคร/จ่ายค่าอะไร · เจ้าหนี้ที่ติดตาม",
      expect: [
        "ภาพรวมรายจ่าย",
        "ค่าใช้จ่ายรายเดือน",
        "ชำระแล้ว",
        "รอชำระ",
        "พ้นกำหนด",
        "เอกสารที่ออก",
        "คุณจ่ายให้ใครมากที่สุด",
        "คุณจ่ายค่าอะไรมากที่สุด",
        "เจ้าหนี้ที่ติดตาม",
      ],
    },
    {
      name: "expense-overview-menu",
      path: `/app/sys/${SYS}/account/overview/expense`,
      note: 'คลิกแท็บ "รายจ่าย" เปิด dropdown — เทียบ f4-expense-overview-menu.png ("ดูภาพรวม" ต้องเป็นลิงก์ใช้ได้ ไม่จาง)',
      expect: ["ภาพรวมรายจ่าย", "ดูภาพรวม", "ใบสั่งซื้อ"],
      onlyDevice: "desktop",
      click: ['[data-testid="acc-menu-expense"]'],
      waitAfterClick: 300,
    },
  ],
  // WO 4.3 — หน้าสินค้า/บริการ V2 (§8.1–8.4) เทียบ f6-products.png · f6-products-menu.png · g8-product-modal.png · g12-goods-issue-form.png
  "4.3": [
    {
      name: "products-list",
      path: `/app/sys/${SYS}/account/products`,
      note: "หน้ารายการสินค้า แท็บ 'สินค้า' (f6-products.png) — แท็บชนิด 3 · การ์ดสินค้าที่ติดตาม · ตาราง 9 คอลัมน์ · ท้ายตาราง มูลค่าสต็อกรวม + แบ่งหน้า",
      // เดสก์ท็อปมีตารางจริง → ตรวจหัวคอลัมน์ตาม f6 แยกอีกชุดด้านล่าง (products-list-cols)
      // หัวคอลัมน์ ("จำนวนคงเหลือ" ฯลฯ) มีเฉพาะตารางเดสก์ท็อป — มือถือเป็นการ์ด (f13 pattern) ⇒ ตรวจคำที่มีทั้ง 2 จอ
      expect: ["สินค้า/บริการ", "สินค้าที่ติดตาม", "ทั้งหมด", "ปิดใช้งาน"],
    },
    {
      name: "products-list-cols",
      path: `/app/sys/${SYS}/account/products`,
      note: "ตรวจหัวคอลัมน์ 9 ช่องของตารางเดสก์ท็อปตรงตาม f6 (มือถือใช้การ์ด จึงตรวจเฉพาะจอกว้าง)",
      expect: ["รหัส", "ชื่อสินค้า", "หมวด", "หน่วย", "จำนวนคงเหลือ", "ต้นทุน/หน่วย", "ราคาขาย/หน่วย", "VAT", "มูลค่าสต็อกรวม"],
      onlyDevice: "desktop",
    },
    {
      name: "products-list-service",
      path: `/app/sys/${SYS}/account/products?type=service`,
      note: "แท็บ 'บริการ' — คอลัมน์คงเหลือต้องเป็นป้าย 'ไม่ติดตามสต็อก'",
      expect: ["สินค้า/บริการ", "ไม่ติดตามสต็อก"],
    },
    {
      name: "products-list-bundle",
      path: `/app/sys/${SYS}/account/products?type=bundle`,
      note: "แท็บ 'รายการจัดชุด' — ชุดที่ seed สร้างไว้ต้องโผล่",
      expect: ["สินค้า/บริการ", "ชุดดำน้ำตื้นครบเซ็ต"],
    },
    {
      name: "products-list-menu",
      path: `/app/sys/${SYS}/account/products`,
      note: "เปิดเมนู 'ทำรายการ' ของแถวแรก — เทียบ f6-products-menu.png (แก้ไขสินค้า/เบิกสินค้า/รับเข้าคลัง/ปรับต้นทุน/ดูความเคลื่อนไหว | ปิดใช้งาน)",
      expect: ["สินค้า/บริการ"],
      onlyDevice: "desktop",
      click: ['[data-testid^="product-row-actions-"] button.btn-sm'],
      waitAfterClick: 300,
    },
    {
      name: "product-modal-basic",
      path: `/app/sys/${SYS}/account/products?new=1&mtab=basic`,
      note: 'modal "เพิ่มสินค้า" แท็บ พื้นฐาน (g8) — รหัส auto · ประเภท 3 ตัวเลือก · ชื่อ/หน่วย/ราคา/บัญชีรายได้',
      expect: ["เพิ่มสินค้า", "พื้นฐาน", "ขั้นสูง", "ประเภท", "รายการจัดชุด", "ราคาขาย/หน่วย (บาท)"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="product-modal"]',
      waitAfterClick: 400,
    },
    ...(["info", "price", "accounting", "opening", "links"] as const).map((atab) => ({
      name: `product-modal-adv-${atab}`,
      path: `/app/sys/${SYS}/account/products?new=1&mtab=advanced&atab=${atab}`,
      note: `modal ขั้นสูง แท็บซ้าย "${atab}" (g8) — การ์ดสรุป "ข้อมูลสินค้า (ย่อ)" + เนื้อหาของแท็บ`,
      expect: ["เพิ่มสินค้า", "ขั้นสูง", "ข้อมูลสินค้า (ย่อ)"],
      onlyDevice: "desktop" as const,
      expandModalForShot: '[data-testid="product-modal"]',
      waitAfterClick: 400,
    })),
    {
      name: "product-modal-mobile",
      path: `/app/sys/${SYS}/account/products?new=1&mtab=advanced&atab=links`,
      note: "modal บนมือถือ 390 = แผ่นเต็มจอ (SPEC §13) — ต้องไม่ล้นแนวนอน",
      expect: ["เพิ่มสินค้า", "การเชื่อมต่อกับระบบอื่น"],
      onlyDevice: "mobile",
      expandModalForShot: '[data-testid="product-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "units",
      path: `/app/sys/${SYS}/account/units`,
      note: "หน้าหน่วยนับ (§8.3) — ตาราง รหัส PU/SU · ไทย · อังกฤษ · ชนิด · ใช้กับสินค้า n + ฟอร์มเพิ่มหน่วย",
      expect: ["หน่วยนับ", "ชื่ออังกฤษ", "ใช้กับสินค้า", "เพิ่มหน่วย"],
    },
    {
      name: "goods-issue-form",
      path: `/app/sys/${SYS}/account/goods-issue/new`,
      note: "ฟอร์มใบเบิกสินค้า PRR — เทียบ g12-goods-issue-form.png ทุกบล็อก",
      expect: [
        "สร้างใบเบิกสินค้า",
        "ข้อมูลทั่วไป",
        "สาเหตุการเบิก",
        "รายการที่เบิก",
        "ค่าใช้จ่ายที่ปรับปรุง",
        "มูลค่าต้นทุน",
        "แนบไฟล์",
        "อนุมัติใบเบิกสินค้า",
      ],
    },
    {
      name: "cost-adjust-form",
      path: `/app/sys/${SYS}/account/cost-adjustment/new`,
      note: "ฟอร์มใบปรับต้นทุนสินค้า CA (§8.4) — สินค้า · ต้นทุนเดิม readonly · ต้นทุนใหม่ · เหตุผล · บัญชีคู่",
      expect: ["สร้างใบปรับต้นทุนสินค้า", "ต้นทุนเดิม/หน่วย", "ต้นทุนใหม่/หน่วย (บาท)", "เหตุผลการปรับ", "บัญชีคู่"],
    },
    {
      name: "cost-adjust-list",
      path: `/app/sys/${SYS}/account/cost-adjustment`,
      note: "รายการใบปรับต้นทุนสินค้า — ใบที่ seed สร้างไว้ต้องโผล่พร้อมผลต่าง",
      expect: ["ใบปรับต้นทุนสินค้า"],
    },
  ],
  // WO 5.1 — ช่องทางการเงิน V2 (§10.1) เทียบ g9-finance-channels.png (list) + g9-finance-channels-modal.png (modal ขั้นสูง)
  "5.1": [
    {
      name: "finance-list",
      path: `/app/sys/${SYS}/account/finance`,
      note: "หน้าช่องทางการเงิน (g9) — หัว 'ทั้งหมด 4 ช่องทาง · ยอดตามบัญชีแยกประเภท ณ … · รวม …' · แถบแท็บย่อย · การ์ดจัดกลุ่ม 4 กลุ่ม",
      // "ย่อ/ขยายทั้งหมด"/"โอนระหว่างช่องทาง" เป็นปุ่ม `hidden md:inline-flex` (เดสก์ท็อปเท่านั้น) —
      // มือถือย้ายเข้าเมนู "เพิ่มเติม" (RowActions overflow ปิดอยู่ ไม่ใช่ข้อความบนหน้า) เหมือน f6/ProductsPanel
      // 🔴 10.1 WO 5.1 (verify ก่อนแก้ 5 ก.ย.): "รวม ฿1,284,560.00" ไม่ใช่แค่ "seed โต" — ยอดรวมหน้านี้คิด "ณ วันนี้"
      // จากนาฬิกาเครื่องจริง (financeBalances asOfCutoff, WO 6.1 รอบ 2) ไม่ใช่ยอด "สุดท้าย" ของ finance.total ใน
      // expected.json (ซึ่งรวม transaction ที่ลงวันที่อนาคตของเดือนนี้ไปแล้วทั้งหมด) — ตรวจบนเครื่องจริง (5 ก.ย.) ได้
      // "฿1,164,420.00" ซึ่งจะขยับทุกวันจนถึงสิ้นเดือน ⇒ ผูกกับตัวเลขคงที่ตัวไหนก็เน่าเหมือนกัน (เหมือน kpi-cash ของ
      // 2.2) — ยอดกลุ่ม/ยอดรวม "ณ วันนี้" ที่ถูกต้องมีเฉลยอิสระ pinned-asOf ตรวจอยู่แล้วที่ qc-acc-v2-finance.mts
      // FN1.3–1.6/FN13 (เรียก financeBalances ตรง ๆ ด้วย asOf ที่ตรึงไว้) — หน้านี้ตรวจแค่ค่าที่ asOf-independent
      expect: [
        "เงินสด/ธนาคาร/e-Wallet",
        "ทั้งหมด 4 ช่องทาง",
        "เพิ่มช่องทาง",
        "เงินสด",
        "ออมทรัพย์",
        "e-Wallet",
        "สำรองรับ-จ่าย",
        "CSH001",
        "BSV001",
        "EWL001",
        "PTY001",
        "กสิกรไทย ออมทรัพย์",
        "พร้อมเพย์",
        "เงินสดย่อย",
      ],
    },
    {
      name: "finance-list-desktop-actions",
      path: `/app/sys/${SYS}/account/finance`,
      note: "ปุ่มหัวกระดาษที่โชว์เฉพาะเดสก์ท็อป (มือถือย้ายเข้าเมนู 'เพิ่มเติม')",
      expect: ["ย่อ/ขยายทั้งหมด", "โอนระหว่างช่องทาง"],
      onlyDevice: "desktop",
    },
    {
      name: "finance-list-menu",
      path: `/app/sys/${SYS}/account/finance`,
      note: "เปิดเมนู 'ทำรายการ' ของการ์ดแรก — เทียบเมนู ⋮ (statement · โอน · แก้ไข · ปิดใช้งาน)",
      expect: ["เงินสด/ธนาคาร/e-Wallet", "ดูความเคลื่อนไหว", "โอน", "แก้ไข", "ปิดใช้งาน"],
      onlyDevice: "desktop",
      click: ['[data-testid^="finance-row-actions-"] button'],
      waitAfterClick: 300,
    },
    {
      name: "finance-modal-basic",
      path: `/app/sys/${SYS}/account/finance?new=1`,
      note: 'modal "เพิ่มช่องทางการเงิน" แท็บพื้นฐาน — รหัส auto · ชื่อ · ประเภท 4 ตัวเลือก · ข้อมูลธนาคาร',
      expect: ["เพิ่มช่องทางการเงิน", "พื้นฐาน", "ขั้นสูง", "ประเภท", "ธนาคาร", "e-Wallet", "สำรองรับ-จ่าย"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="finance-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "finance-modal-advanced",
      path: `/app/sys/${SYS}/account/finance?new=1`,
      note: 'modal ขั้นสูง (g9-finance-channels-modal.png) — คำอธิบาย · toggle ใช้รับ/จ่าย/แสดงบนเอกสาร · ยอดยกมาหลายรายการ · เลขบัญชี GL ที่จะสร้าง',
      expect: ["เพิ่มช่องทางการเงิน", "ขั้นสูง", "ใช้รับเงิน", "ใช้จ่ายเงิน", "แสดงบนเอกสาร", "ยอดยกมา", "เพิ่มยอดยกมา", "ระบบจะสร้างบัญชี"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="finance-modal"]',
      click: ['[data-testid="finance-modal-tab-advanced"]', '[data-testid="finance-type-BANK"]', '[data-testid="finance-opening-add"]'],
      waitAfterClick: 300,
    },
    {
      name: "finance-modal-mobile",
      path: `/app/sys/${SYS}/account/finance?new=1`,
      note: "modal บนมือถือ 390 = แผ่นเต็มจอ (SPEC §13) — ต้องไม่ล้นแนวนอน",
      expect: ["เพิ่มช่องทางการเงิน", "พื้นฐาน", "ขั้นสูง"],
      onlyDevice: "mobile",
      expandModalForShot: '[data-testid="finance-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "finance-transfer-modal",
      path: `/app/sys/${SYS}/account/finance?transfer=1`,
      note: "modal โอนระหว่างช่องทาง — จากบัญชี/ไปบัญชี/จำนวนเงิน/วันที่/หมายเหตุ",
      expect: ["โอนระหว่างช่องทาง", "จากบัญชี", "ไปบัญชี", "จำนวนเงิน", "โอนเงิน"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="finance-transfer-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "finance-list-mobile",
      path: `/app/sys/${SYS}/account/finance`,
      note: "หน้าช่องทางการเงินบนมือถือ 390 — การ์ดเรียงเต็มความกว้าง ไม่ล้นแนวนอน",
      expect: ["เงินสด/ธนาคาร/e-Wallet", "CSH001", "BSV001"],
      onlyDevice: "mobile",
    },
  ],
  // WO 5.3 — กระทบยอดธนาคาร (§10.2) เทียบ g10-bank-reconcile.png
  "5.3": [
    {
      name: "reconcile",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.periodKey}`,
      note: "หน้ากระทบยอดธนาคาร (g10) — 4 ไทล์ · ตารางซ้าย statement / ขวารายการในระบบ · คู่ที่แนะนำถูกเลือกไว้ · แถบท้าย tooltip + ปุ่มยืนยัน (ปิดอยู่)",
      expect: [
        "กระทบยอดธนาคาร",
        "นำเข้ารายการเดินบัญชี (CSV)",
        "ยอดตามรายการเดินบัญชี (statement)",
        "ยอดในระบบ",
        "ส่วนต่าง",
        "จับคู่แล้ว",
        "จับคู่รายการ",
        "รายการจากธนาคาร (statement)",
        "รายการในระบบ",
        "สร้างรายการจากแถวนี้ (ค่าธรรมเนียม/ดอกเบี้ย)",
        "ข้าม",
        "แนะนำจับคู่",
        "รอจับคู่",
        "ยอดและวันที่ตรงกัน ±1 วัน",
        "รายการที่กระทบยอดแล้ว",
        "เหลือรายการรอจับคู่",
        "ส่วนต่างต้องเป็น 0 ก่อนยืนยัน",
        "ยืนยันกระทบยอดเดือนนี้",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "reconcile-import-modal",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.periodKey}&import=1`,
      note: "modal นำเข้ารายการเดินบัญชี (CSV) — เลือกรูปแบบธนาคาร + ไฟล์ + คำอธิบายรูปแบบวันที่/วงเล็บ",
      expect: ["นำเข้ารายการเดินบัญชี (CSV)", "รูปแบบไฟล์ของธนาคาร", "ไฟล์ CSV ที่ดาวน์โหลดจากธนาคาร", "ตรวจสอบไฟล์"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="reconcile-import-modal"]',
      waitAfterClick: 400,
    },
    {
      // ขั้น "ตรวจสอบไฟล์" ของโมดัลนำเข้า — อัปโหลดไฟล์จริงผ่าน uploadFile() แล้วกดตรวจสอบ
      // 🔴 preview เป็น read-only (previewStatement ไม่เขียน DB) ⇒ ยิงภาพนี้ไม่กระทบเฉลย/ยอดใด ๆ
      // ไฟล์ตัวอย่าง 4 แถว: 3 แถวใหม่ในเดือน ก.ย. + 1 แถววันที่อ่านไม่ออก (โชว์ error ต่อแถวตาม §10.2 ข้อ 20)
      name: "reconcile-import-preview",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.periodKey}&import=1`,
      note: "โมดัลนำเข้า CSV ขั้นตรวจสอบ — สรุปจำนวน (อ่านได้/นำเข้าใหม่/ซ้ำ/นอกเดือน/อ่านไม่ออก) + ตาราง 20 แถวแรก + error ต่อแถว",
      expect: ["อ่านได้", "นำเข้าใหม่", "ซ้ำ (ข้าม)", "นอกเดือนที่เลือก (ข้าม)", "อ่านไม่ออก", "รูปแบบที่ใช้อ่าน"],
      onlyDevice: "desktop",
      flow: [
        { upload: 'input[type="file"]', filePath: FIXTURE_CSV_RECONCILE_PREVIEW },
        { click: '[data-testid="reconcile-import-check"]' },
        { waitFor: '[data-testid="reconcile-import-preview"]' },
      ],
      expectBeforeShot: [{ sel: '[data-testid="reconcile-import-new"]', kind: "text", equals: "3" }],
      expandModalForShot: '[data-testid="reconcile-import-modal"]',
      waitAfterClick: 500,
    },
    {
      name: "reconcile-balanced",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.prev?.periodKey}`,
      note: "สถานะ 'ส่วนต่าง 0 · จับคู่ครบ' ของเดือนก่อน — ปุ่มยืนยันกระทบยอดเปิดใช้ได้ (ไม่มี tooltip)",
      expect: ["กระทบยอดธนาคาร", "ตรงกันแล้ว", "จับคู่ครบทุกรายการแล้ว", "ยืนยันกระทบยอดเดือนนี้"],
      onlyDevice: "desktop",
    },
    {
      name: "reconcile-mobile",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.periodKey}`,
      note: "มือถือ 390 — ไทล์ 2 คอลัมน์ + ลิสต์ statement (แตะแถวเพื่อเปิดแผ่นเลือกคู่)",
      expect: ["กระทบยอดธนาคาร", "ส่วนต่าง", "จับคู่แล้ว", "จับคู่รายการ"],
      onlyDevice: "mobile",
    },
    {
      name: "reconcile-mobile-sheet",
      path: `/app/sys/${SYS}/account/finance/reconcile?channel=${E.bankReconcile?.financeId}&month=${E.bankReconcile?.periodKey}`,
      note: "มือถือ 390 — แตะแถว statement → bottom sheet แสดงรายการในระบบที่ยอดตรงกัน + ปุ่มจับคู่/สร้างรายการ/ข้าม",
      expect: ["รายการในระบบที่เข้าคู่ได้", "สร้างรายการจากแถวนี้", "ข้าม"],
      onlyDevice: "mobile",
      click: ['[data-testid="reconcile-m-line-9"]'],
      waitAfterClick: 500,
    },
  ],
  // WO 5.4 — WHT 2 ขา V2 + เช็ค V2 (§10.4–5) เทียบ g11-wht-deduct.png
  "5.4": [
    {
      name: "wht-deducted",
      path: `/app/sys/${SYS}/account/wht?tab=deduct`,
      note: "หน้าภาษีหัก ณ ที่จ่าย (เราหักผู้ขาย) — ตรง g11: subtabs การเงิน · h1+tile เครดิตปีนี้+ปุ่ม · StatusTabs · filter · ตาราง 9 คอลัมน์ · ผลรวมท้าย",
      expect: [
        "ภาษีหัก ณ ที่จ่ายที่หักไว้ (จ่ายผู้ขาย)",
        // ORACLE-EDIT ACCOUNT-FIX B5/A5: ไทล์เครดิตถูกหักอยู่ฝั่ง "ถูกหัก" เท่านั้น · ปุ่ม ภ.ง.ด. ชี้หน้าแบบของงวด (นำส่ง/CSV) · แท็บ "e-WHT (เร็ว ๆ นี้)" เอาออก
        "พิมพ์รายงาน",
        "นำส่ง / CSV",
        "ทั้งหมด",
        "ปกติ",
        "ยกเลิก",
        "วันที่ชำระ",
        "เอกสารลำดับที่",
        "ชื่อผู้ขาย",
        "อ้างอิงเอกสาร",
        "ประเภทเงินได้",
        "การนำส่ง",
        "ผลรวม",
      ],
      onlyDevice: "desktop",
    },
    {
      name: "wht-deducted-selected",
      path: `/app/sys/${SYS}/account/wht?tab=deduct`,
      note: "ติ๊ก 2 แถว → แถบ bulk สีฟ้าอ่อน 'เลือก 2 รายการ' + ปุ่มดำ '✓ ทำเครื่องหมายนำส่งแล้ว' ทางขวา (g11)",
      expect: ["เลือก 2 รายการ", "ทำเครื่องหมายนำส่งแล้ว"],
      onlyDevice: "desktop",
      click: [
        `[data-testid="wht-row-${E.whtV2?.deductCertIds?.[0]}"] input[type="checkbox"]`,
        `[data-testid="wht-row-${E.whtV2?.deductCertIds?.[1]}"] input[type="checkbox"]`,
      ],
      waitAfterClick: 400,
      expectBeforeShot: [{ sel: '[data-testid="wht-table-bulk-count"]', kind: "text", equals: "เลือก 2 รายการ" }],
    },
    {
      name: "wht-received",
      path: `/app/sys/${SYS}/account/wht?tab=credit`,
      note: "หน้าภาษีถูกหักไว้ (ลูกค้าหักเรา) — กระจก g11: ไม่มีคอลัมน์การนำส่ง/ปุ่มส่งออก ภ.ง.ด.",
      expect: ["ภาษีถูกหักไว้ที่ได้รับมา (จากลูกค้า)", "เครดิตภาษีถูกหักสะสมปีนี้", "ชื่อผู้ซื้อ (ลูกค้า)"],
      onlyDevice: "desktop",
    },
    {
      name: "wht-mark-filed-modal",
      path: `/app/sys/${SYS}/account/wht?tab=deduct`,
      note: "ติ๊กแถวหัก 1 ใบ (บล็อก bulk bar g11 'เลือก n รายการ') → กดทำเครื่องหมายนำส่งแล้ว → modal สรุปแบบ/งวด/ยอด",
      expect: ["ทำเครื่องหมายนำส่งแล้ว", "แบบ", "งวด", "จำนวนใบ", "ฐานเงินได้รวม", "ภาษีที่หักรวม", "ยืนยันทำเครื่องหมายนำส่งแล้ว"],
      onlyDevice: "desktop",
      click: [
        `[data-testid="wht-row-${E.whtV2?.deductCertIds?.[1]}"] input[type="checkbox"]`,
        '[data-testid="wht-table-bulk-action-0"]',
      ],
      waitAfterClick: 500,
      expandModalForShot: '[data-testid="wht-mark-filed-modal"]',
    },
    {
      name: "cheque-received",
      path: `/app/sys/${SYS}/account/cheque?dir=IN`,
      note: "หน้าเช็ครับ (§10.4 — ไม่มีเฟรม) — 2 ไทล์สรุป · StatusTabs ทุกสถานะ · ตาราง 7 คอลัมน์",
      expect: ["เช็ครับ", "รอเรียกเก็บ", "ครบกำหนดใน 7 วัน", "เลขที่เช็ค", "ธนาคาร", "วันที่บนเช็ค", "ผู้ติดต่อ", "อ้างอิงเอกสาร", "สถานะ"],
      onlyDevice: "desktop",
    },
    {
      name: "cheque-paid-menu",
      path: `/app/sys/${SYS}/account/cheque?dir=OUT`,
      note: "หน้าเช็คจ่าย — เปิดเมนู ⋯ แถวที่ยังไม่ตัดบัญชี (ตัดบัญชี/ยกเลิก)",
      expect: ["เช็คจ่าย", "เช็คจ่ายรอตัด", "ตัดบัญชี", "ยกเลิก"],
      onlyDevice: "desktop",
      click: [`[data-testid="cheque-row-actions-${E.chequeV2?.outPendingId}"] button`],
      waitAfterClick: 400,
    },
    {
      name: "wht-deducted-mobile",
      path: `/app/sys/${SYS}/account/wht?tab=deduct`,
      note: "มือถือ 390 — StatusTabs pill + filter + การ์ดแถว 3 บรรทัด",
      expect: ["ภาษีหัก ณ ที่จ่ายที่หักไว้ (จ่ายผู้ขาย)", "เครดิตภาษีถูกหักสะสมปีนี้"],
      onlyDevice: "mobile",
    },
    {
      name: "cheque-received-mobile",
      path: `/app/sys/${SYS}/account/cheque?dir=IN`,
      note: "มือถือ 390 — ไทล์ 2 คอลัมน์ + การ์ดแถวเช็ค",
      expect: ["เช็ครับ", "รอเรียกเก็บ"],
      onlyDevice: "mobile",
    },
  ],
  // WO 5.5 — PromptPay ลิงก์ชำระเงิน (§0.3 ข้อ 5) — ไม่มีเฟรมออกแบบ ⇒ ใช้ภาษาภาพของ g4 (หน้าเอกสาร) + g5/g8 (โมดัลกลาง)
  "5.5": [
    {
      name: "invoice-pay-link-modal",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures?.invNattapholId}`,
      note: 'หน้าใบแจ้งหนี้ + โมดัล "ลิงก์ชำระเงิน / QR พร้อมเพย์" เปิดอยู่ (มีคำขอ QR นิ่งค้างอยู่ ⇒ เห็น QR ทันที)',
      expect: ["ลิงก์ชำระเงิน / QR พร้อมเพย์", "ยอดที่ต้องชำระ", "ลิงก์สำหรับส่งให้ลูกค้า", "คัดลอก", "เงินเข้าที่", "ใช้ได้ถึง"],
      onlyDevice: "desktop",
      // ORACLE-EDIT ACCOUNT-FIX B1: ลิงก์ชำระเงินย้ายเข้าเมนู "ส่ง ▾" ⇒ เปิดเมนูก่อน
      click: ['[data-testid="doc-send-menu-btn"]', '[data-testid="btn-pay-link"]'],
      waitAfterClick: 900,
      expectBeforeShot: [{ sel: '[data-testid="pay-link-status"]', kind: "text", equals: "รอชำระ" }],
      expandModalForShot: '[data-testid="pay-link-modal"]',
    },
    {
      name: "invoice-pay-requests",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures?.invNattapholId}?tab=payments`,
      note: 'แท็บ "การชำระเงิน" — ตารางลิงก์ชำระเงินพร้อมชิปสถานะ + ปุ่ม "ยืนยันรับเงินแล้ว" (QR นิ่ง) / "ยกเลิกลิงก์"',
      expect: ["ลิงก์ชำระเงิน / QR พร้อมเพย์", "QR พร้อมเพย์", "รอชำระ", "ยืนยันรับเงินแล้ว", "ยกเลิกลิงก์", "ใช้ได้ถึง"],
      onlyDevice: "desktop",
    },
    {
      name: "pay-public",
      path: `/pay/${E.promptPay?.staticPending?.token}`,
      note: "หน้าจ่ายเงินสาธารณะ /pay/<token> — ชื่อกิจการ · เลขที่เอกสาร · ยอด · QR · ขั้นตอน 3 ข้อ · วันหมดอายุ (ไม่มีข้อมูลลูกค้า)",
      expect: ["ชำระเงินให้", "ใบแจ้งหนี้", "สแกนด้วยแอปธนาคาร", "เปิดแอปธนาคาร", "ลิงก์นี้ใช้ได้ถึง"],
    },
    {
      name: "pay-public-paid",
      path: `/pay/${E.promptPay?.beam?.token}`,
      note: 'หน้าจ่ายเงินสาธารณะ สถานะ "จ่ายแล้ว" (ลูกค้าจ่ายผ่านลิงก์แล้ว — webhook ยืนยันแล้ว)',
      expect: ["จ่ายแล้ว", "ได้รับเงินเรียบร้อยแล้ว"],
    },
  ],
  // WO 5.2 — ภาพรวมการเงิน + ปฏิทินเงินเข้า-ออก + สำรองรับ/จ่าย (§10.2–§10.3) เทียบ f7-finance-overview.png (+ -menu.png)
  "5.2": [
    {
      name: "finance-overview",
      path: `/app/sys/${SYS}/account/finance/overview`,
      note: "หน้าดูภาพรวมการเงิน (f7) — บัญชีเงินที่ติดตาม · 6 ไทล์ · ปฏิทินเดือน · กระทบยอดธนาคาร (สรุป) · เงินคุณอยู่ไหน",
      expect: [
        "การเงิน",
        "บัญชีเงินที่ติดตาม",
        "ตารางเงินเข้า-ออก",
        "เงินเข้า",
        "เงินออก",
        "ค้างรับเกินกำหนด",
        "ค้างจ่ายเกินกำหนด",
        "คาดว่าจะเข้า",
        "คาดว่าจะออก",
        "กระทบยอดธนาคาร",
        // 🔴 10.1 WO 5.2: FinanceOverviewPanel.tsx บรรทัด ~297 โชว์ "นำเข้า statement" เฉพาะตอนยังไม่เคยนำเข้า
        // statement ของช่วงนั้น (statementBalanceSatang == null) — fixture seed ของ QC นำเข้า statement เดือน
        // ปัจจุบันไว้แล้ว ⇒ ปุ่มจริงบนหน้าคือ "จับคู่รายการ" (verify ตรงกับหน้าจริง 5 ก.ย. — ไม่ใช่การเปลี่ยนป้ายถาวร)
        "จับคู่รายการ",
        "รายการที่กระทบยอดแล้ว",
        "เงินคุณอยู่ไหน",
      ],
    },
    {
      name: "finance-overview-day",
      path: `/app/sys/${SYS}/account/finance/overview`,
      note: "คลิกวันที่ 2026-09-20 ในปฏิทิน (ค่าจอดรถ ค้างเบิก ที่ seed ใส่ไว้) → modal รายการวันนั้น",
      // round 2 (coordinator feedback): หัว panel ต้องเป็นวันที่ไทย "20 ก.ย. 2026" ไม่ใช่ ISO "2026-09-20" ดิบ
      expect: ["20 ก.ย. 2026", "฿300.00"],
      onlyDevice: "desktop",
      click: ['[data-testid="fov-day-2026-09-20"]'],
      waitAfterClick: 400,
    },
    {
      name: "finance-overview-mobile",
      path: `/app/sys/${SYS}/account/finance/overview`,
      note: "หน้าดูภาพรวมการเงินบนมือถือ 390 — ไทล์ 2 คอลัมน์ · ปฏิทินเป็นรายการวันแบบเลื่อน",
      expect: ["การเงิน", "บัญชีเงินที่ติดตาม", "เงินเข้า", "เงินออก"],
      onlyDevice: "mobile",
    },
    {
      name: "petty-cash-list",
      path: `/app/sys/${SYS}/account/finance/petty-cash`,
      note: "หน้าสำรองรับ/จ่าย (§10.3) — ตาราง ชื่อ·ผู้ถือ·วงเงิน·คงเหลือ·เติมล่าสุด",
      // 🔴 10.1 WO 5.2 (verify ก่อนแก้ 5 ก.ย.): "฿29,700.00" เดิมคือยอดคงเหลือ "สุดท้าย" ของ pettyCash.balance ใน
      // expected.json (หลังเติม 10 ก.ย. + เบิกชดเชย 12 ก.ย.) — แต่ financeBalances() คิด "ณ วันนี้" จริงจากนาฬิกาเครื่อง
      // (asOfCutoff, WO 6.1 รอบ 2) ไม่ใช่ QC.today เสมือน ⇒ ก่อนถึงวันที่ transaction จริง ยอดบนหน้าจะยังเป็นยอดยกมา
      // (opening) เท่านั้น — ตรวจแล้วบนเครื่องจริง (5 ก.ย.) หน้าโชว์ "฿20,000.00" = pettyCash opening ไม่ใช่ balance
      // สุดท้าย ⇒ ห้ามผูกกับค่าจาก JSON ตรง ๆ (คีย์ไหนก็ตาม) เพราะจะเป็นข้อสอบเน่าตามเวลาเหมือนที่ 2.2 เคยเจอ
      // (kpi-cash) — ยอด "ณ วันนี้" ที่ถูกต้องมีเฉลยอิสระ pinned-asOf อยู่แล้วที่ qc-acc-v2-finance-overview.mts FO4.2
      expect: ["เงินสดย่อย", "PTY001"],
    },
    {
      name: "petty-cash-topup-modal",
      path: `/app/sys/${SYS}/account/finance/petty-cash?topup=${E.pettyCash?.id}`,
      note: 'modal "เติมเงิน" — จากช่องทาง/จำนวนเงิน/วันที่/หมายเหตุ',
      expect: ["เติมเงิน", "จากช่องทาง", "จำนวนเงิน", "วันที่"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="petty-topup-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "petty-cash-reimburse-modal",
      path: `/app/sys/${SYS}/account/finance/petty-cash?reimburse=${E.pettyCash?.id}`,
      note: 'modal "เบิกชดเชย" — รายการค้างเบิก (ค่าจอดรถ ฿300 ที่ seed ใส่ไว้) + เลือกช่องทางโอนเข้าชดเชย',
      expect: ["เบิกชดเชย", "฿300.00", "จากช่องทาง"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="petty-reimburse-modal"]',
      waitAfterClick: 600,
    },
    {
      name: "petty-cash-mobile",
      path: `/app/sys/${SYS}/account/finance/petty-cash`,
      note: "หน้าสำรองรับ/จ่ายบนมือถือ 390 — การ์ดแทนตาราง",
      expect: ["เงินสดย่อย", "PTY001"],
      onlyDevice: "mobile",
    },
  ],
  // WO 3.2 — หน้าผู้ติดต่อ V2 (§7.1/§7.4) เทียบ f5-contacts.png + f5-contacts-menu.png (เดสก์ท็อป) · f13 pattern (มือถือ)
  "3.2": [
    {
      name: "contacts-list",
      path: `/app/sys/${SYS}/account/contacts`,
      note: "หน้ารายการผู้ติดต่อ default (f5-contacts.png) — คอลัมน์ซ้าย 63/41/12/22/5 + ตาราง + pagination",
      // "กลุ่มมาตรฐาน"/"กลุ่มกำหนดเอง"/"ที่มา" เป็นหัวข้อในการ์ดซ้าย (เดสก์ท็อปเท่านั้น hidden md:flex) — มือถือใช้
      // แถบชิปเลื่อนแนวนอนแทน (ไม่มีหัวข้อกำกับกลุ่ม) ⇒ ไม่เช็คคำเหล่านี้ตรงนี้เพราะ expect ใช้ร่วมทั้ง 2 อุปกรณ์
      // (ตัวเลขกลุ่มยืนยันด้วย ASSERT_MAP ทั้งสองอุปกรณ์แล้ว — "ลูกค้าประจำ" ยังเจอได้บนมือถือผ่านชิป)
      expect: ["ผู้ติดต่อ", "ลูกค้าประจำ"],
    },
    {
      name: "contacts-list-menu",
      path: `/app/sys/${SYS}/account/contacts`,
      note: 'เปิด dropdown "ทำรายการ" ของแถวแรก — เทียบ f5-contacts-menu.png (สร้างใบเสนอราคา/ใบแจ้งหนี้/ใบเสร็จ/บันทึกค่าใช้จ่าย/ดูประวัติ/แก้ไข/เพิ่มเข้ากลุ่ม/ปิดใช้งาน)',
      expect: ["ผู้ติดต่อ"],
      onlyDevice: "desktop",
      click: ['[data-testid^="contact-row-actions-"] button.btn-sm'],
      waitAfterClick: 300,
    },
    {
      name: "contacts-list-group",
      path: `/app/sys/${SYS}/account/contacts?group=vendor`,
      note: "เลือกกลุ่ม 'ผู้ขาย' จากแถบซ้าย — ตัวนับ/หัวตาราง 'กลุ่ม: ผู้ขาย 22 รายชื่อ' ต้องตรงเฉลย",
      expect: ["ผู้ติดต่อ", "ผู้ขาย"],
    },
    {
      name: "contacts-overview",
      path: `/app/sys/${SYS}/account/contacts/overview`,
      note: "ดูภาพรวมผู้ติดต่อ (§7.4) — ลูกค้าใหม่เดือนนี้/กลับมาซื้อ + 3 การ์ด top 10",
      expect: ["ดูภาพรวมผู้ติดต่อ", "ลูกค้าใหม่เดือนนี้", "ลูกค้าที่กลับมาซื้อ", "10 อันดับยอดซื้อ", "10 อันดับค้างชำระ", "ผู้ขาย 10 อันดับยอดจ่าย"],
    },
  ],
  // WO 3.4 — โปรไฟล์ผู้ติดต่อ 360° (§7.1 · g6/g19 · f5-contacts-menu) + รวมผู้ติดต่อซ้ำ (§7.3 · g7)
  "3.4": [
    {
      name: "contact-profile-panel",
      path: `/app/sys/${SYS}/account/contacts?q=${encodeURIComponent("ปิยธิดา")}`,
      note: "คลิกแถว → แผงโปรไฟล์ 360° เลื่อนเข้าขวา w-560 — เทียบ f5-contacts-menu.png (หัว avatar+ชื่อ+เลขที่ · แท็บ · chip · ข้อมูล · KPI 2 ช่อง · อายุหนี้แนวนอน · เอกสาร 5 ล่าสุด · ปุ่มท้าย)",
      expect: ["ผู้ติดต่อ", "ปิยธิดา อินสุ่ม", "อายุหนี้ของรายนี้", "สร้างใบแจ้งหนี้"],
      onlyDevice: "desktop",
      // คลิกที่เซลล์ "ประเภท" (chip — ไม่ใช่ลิงก์) เพื่อให้ handler ของแถวทำงาน ไม่ใช่พาไปหน้าเต็ม
      click: ['[data-testid^="contact-row-"] td:nth-child(4)'],
      waitAfterClick: 1200,
    },
    {
      name: "contact-profile-page",
      path: `/app/sys/${SYS}/account/contacts/${E.contactProfile?.contactId ?? ""}`,
      note: "หน้าโปรไฟล์เต็ม — เดสก์ท็อปเทียบ g6-contact-360.png · มือถือเทียบ g19-contact-360.png",
      expect: ["ปิยธิดา อินสุ่ม", "อายุหนี้ของรายนี้", "ข้อมูล", "เอกสาร", "การเชื่อมต่อ", "สร้างใบแจ้งหนี้"],
    },
    {
      name: "contact-profile-links",
      path: `/app/sys/${SYS}/account/contacts/${E.contactProfile?.contactId ?? ""}`,
      note: 'หน้าโปรไฟล์เต็ม แท็บ "การเชื่อมต่อ" (g6 วาดสถานะนี้) — การ์ด สมาชิก/CRM/แชท/POS + การ์ด "ข้อมูล" คอลัมน์ขวา',
      expect: ["การเชื่อมต่อ", "สมาชิก", "CRM"],
      click: ['[data-testid="profile-tab-links"]'],
      waitAfterClick: 1000,
    },
    {
      name: "contact-merge-list",
      path: `/app/sys/${SYS}/account/contacts/merge`,
      note: "หน้ารวมผู้ติดต่อซ้ำ — เทียบ g7-contact-merge.png (การ์ดคู่ซ้าย + ตารางเทียบขวา + แถบสรุปหลังรวม + ปุ่ม ข้าม/รวมผู้ติดต่อ)",
      expect: ["รวมผู้ติดต่อซ้ำ", "เลขภาษีตรงกัน", "หลังรวม", "รวมผู้ติดต่อ"],
    },
    {
      name: "contact-merge-confirm",
      path: `/app/sys/${SYS}/account/contacts/merge`,
      note: "modal ยืนยันก่อนรวม — เทียบกล่องกลางจอของ g7 (หัวข้อ + ข้อความ + ยกเลิก/ยืนยันรวม)",
      expect: ["รวมผู้ติดต่อ 2 รายเป็นรายเดียว?", "ยืนยันรวม"],
      onlyDevice: "desktop",
      click: ['[data-testid="merge-submit"]'],
      waitAfterClick: 600,
    },
  ],
  // WO 3.3 — modal เพิ่ม/แก้ไขผู้ติดต่อ (§7.2) เทียบ g5-contact-modal.png (เฟรมนี้วาดสถานะแท็บ "ขั้นสูง")
  // เปิดด้วย query `?new=1` (ปุ่ม "+ เพิ่มผู้ติดต่อ" ไปที่นี่จริง) + `?tab=` เลือกแท็บให้ภาพนิ่ง
  "3.3": [
    {
      name: "contact-modal-basic",
      path: `/app/sys/${SYS}/account/contacts?new=1&tab=basic`,
      note: 'modal "เพิ่มผู้ติดต่อ" แท็บ พื้นฐาน — ต้องไม่มีบล็อกขั้นสูง (เครดิตเทอม/เชื่อมกับ) โผล่',
      expect: ["เพิ่มผู้ติดต่อ", "พื้นฐาน", "ขั้นสูง", "เลขทะเบียน 13 หลัก", "ประเภทสำนักงาน", "ช่องทางติดต่อ"],
      onlyDevice: "desktop",
      expandModalForShot: '[data-testid="contact-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "contact-modal-advanced",
      path: `/app/sys/${SYS}/account/contacts?new=1&tab=advanced`,
      note: "modal แท็บ ขั้นสูง — สถานะเดียวกับ g5 (เครดิตเทอม · WHT · บัญชีเฉพาะราย · กลุ่ม/แท็ก · เชื่อมกับ)",
      // ("ยังไม่พบดีลที่ตรงกัน"/"ยังไม่เชื่อม" ของช่อง CRM/แชท เป็น **placeholder** ตรงตาม g5 ⇒ ไม่อยู่ใน innerText)
      expect: ["เพิ่มผู้ติดต่อ", "เครดิตเทอม (วัน)", "หัก ณ ที่จ่ายเริ่มต้น — อัตรา", "เชื่อมกับ", "ผู้ดูแล (พนักงาน)", "แท็ก"],
      expandModalForShot: '[data-testid="contact-modal"]',
      waitAfterClick: 400,
    },
    {
      name: "contact-modal-duplicate",
      path: `/app/sys/${SYS}/account/contacts?new=1&tab=basic`,
      note: 'สถานะ "เตือนซ้ำ" (§7.2) — กรอกชื่อ+เบอร์ของผู้ติดต่อที่มีอยู่แล้วแล้วกดบันทึก → แถบเตือน + ลิงก์ "เปิด C000xx" + toast',
      expect: ["เพิ่มผู้ติดต่อ"],
      onlyDevice: "desktop",
      flow: [
        { fill: '[data-testid="contact-name"]', value: fx33.dupName },
        { fill: '[data-testid="contact-phone"]', value: fx33.dupPhone },
        // 🔴 ยืนยันว่าค่าถึงช่องครบก่อนกด "เพิ่ม" — ไม่ครบ = หยุด (ไม่งั้นจะสร้างผู้ติดต่อจริงเกินมา 1 ราย)
        { assertValue: '[data-testid="contact-name"]', equals: fx33.dupName },
        { assertValue: '[data-testid="contact-phone"]', equals: fx33.dupPhone },
        { click: '[data-testid="contact-modal-submit"]' },
        { waitFor: '[data-testid="contact-dup-banner"]' },
      ],
      expectBeforeShot: [{ sel: '[data-testid="contact-dup-banner"]', kind: "text", equals: "มีอยู่แล้ว" }],
      expandModalForShot: '[data-testid="contact-modal"]',
      waitAfterClick: 400,
    },
  ],
  // WO 9.1 — มือถือทำงานได้จริง (§13 · เฟรม g17-g20 มือถือ 390 + f11-f14 รอบ 1 + payment sheet/approve confirm)
  // หน้าที่แก้จริงใน WO นี้: DocDetailPage รายการมือถือ (f14) + report ตาราง sticky คอลัมน์แรก + ปุ่มหลัก ≥40px
  // ที่เหลือ (g17/f11/f12/f13/g19/g20) เป็นด่าน regression ยืนยันว่ายังตรงแบบหลัง WO นี้ ไม่ใช่หน้าที่แก้ใหม่
  "9.1": [
    {
      name: "invoice-form-mobile",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fx91Draft}/edit`,
      note: "ฟอร์มใบแจ้งหนี้มือถือ (g17) — accordion + แถบยอด sticky + ปุ่มท้าย 2 ปุ่ม+⋯ · ตรวจซ้ำหลังปรับความสูงปุ่มอนุมัติ/บันทึกร่างเป็น ≥40px",
      expect: ["แก้ไขใบแจ้งหนี้"],
      onlyDevice: "mobile",
      // แถบล่างมือถือ (WO 9.1 รอบ 2) อยู่ในกล่อง sticky เดียวกับแถบเดสก์ท็อป — ปลดให้อยู่ในสายเนื้อหาปกติก่อนถ่าย
      // fullPage กันวาดทับแถวส่วนหัว/หมายเหตุที่อยู่ต่ำกว่าจอแรก (บทเรียนเดิม WO 1.5 — สติ๊กกี้ elements วาดผิดตำแหน่ง)
      unstickForShot: ['[data-testid="editor-actions-m"]'],
    },
    {
      name: "sheet-l1-mobile",
      path: `/app/sys/${SYS}/account`,
      note: "bottom sheet ระดับ 1 มือถือ (f12) — แตะหมวด รายรับ",
      expect: ["บัญชี"],
      onlyDevice: "mobile",
      click: ['[data-testid="acc-menu-revenue"]'],
      waitAfterClick: 300,
    },
    {
      name: "sheet-l2-mobile",
      path: `/app/sys/${SYS}/account`,
      note: "bottom sheet ระดับ 2 มือถือ (g18) — แตะ รายรับ แล้วแตะ ใบแจ้งหนี้",
      expect: ["บัญชี"],
      onlyDevice: "mobile",
      click: ['[data-testid="acc-menu-revenue"]', '[data-testid="acc-item-INVOICE"]'],
      waitAfterClick: 300,
    },
    {
      name: "invoice-list-mobile",
      path: `/app/sys/${SYS}/account/docs/INVOICE`,
      note: "หน้ารายการใบแจ้งหนี้มือถือ (f13) — การ์ด 3 บรรทัด + FAB เหนือ orb",
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "mobile",
    },
    {
      name: "doc-detail-mobile",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures.invSimilanViewId}`,
      note: "หน้าเอกสารมือถือ (f14) — WO 9.1 แก้: รายการเป็นลิสต์ย่อ (ชื่อ·จำนวน×ราคา·ยอด) แทนตารางเลื่อนแนวนอนของ 1.5",
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "mobile",
    },
    {
      name: "contact-profile-mobile",
      path: `/app/sys/${SYS}/account/contacts/${E.contactProfile?.contactId ?? ""}`,
      note: "โปรไฟล์ผู้ติดต่อมือถือเต็มจอ (g19)",
      expect: ["อายุหนี้ของรายนี้"],
      onlyDevice: "mobile",
    },
    {
      name: "inbox-mobile",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note: "กล่องขาเข้ามือถือ (g20) — ปุ่มถ่ายบิลเต็มกว้าง ≥40px + FAB ลอยเหนือ orb",
      expect: ["กล่องขาเข้า"],
      onlyDevice: "mobile",
    },
    {
      name: "payment-sheet-mobile",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${fx91AwaitingPay}`,
      note: "แผ่นรับชำระเต็มจอมือถือ (จาก modal ของ 1.4 → SlideOver เต็มจอ) — ปุ่มบันทึกการชำระ ≥40px",
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "mobile",
      click: ['[data-testid="btn-open-payment"]'],
      waitAfterClick: 500,
    },
    {
      name: "approve-confirm-mobile",
      path: `/app/sys/${SYS}/account/po/${fx91Po}`,
      note: 'แผ่นยืนยัน bottom-sheet มือถือ (ใช้รูปแบบเดียวกับ "อนุมัติ" — ตัวอย่างจาก ConfirmDialog "ไม่อนุมัติ" PO เพราะปุ่มอนุมัติจริงยิง action ตรงไม่ผ่าน confirm sheet)',
      expect: ["ใบสั่งซื้อ"],
      onlyDevice: "mobile",
      click: ['[data-testid="reject-po-trigger"]'],
      waitAfterClick: 400,
    },
  ],
  // WO 9.4 — ความง่าย (BLUEPRINT §3 แถว 9.4): 20 หน้าที่ใช้บ่อยที่สุด · เดสก์ท็อปเท่านั้น (eye-check ตา ไม่ใช่
  // parity กับเฟรมเก่า) — 4 หน้าโชว์สถานะพิเศษแทนหน้าเปล่า: หน้าหลัก (แผงสร้างด่วน ⌘K เปิดอยู่) · คลังเอกสาร
  // (toast "เลิกทำ" หลังแยกไฟล์ทิ้ง — ใช้ fx94 ไม่แตะไฟล์ที่ชุดทดสอบอื่นพึ่งพา) · WHT (tooltip (?) เปิดอยู่) ·
  // ผู้ติดต่อ (ชี้ไประบบว่างเปล่า fx94.emptySystemId แทน SYS จริง → เห็น EmptyState จริง)
  "9.4": [
    {
      name: "home",
      path: `/app/sys/${SYS}/account`,
      note: "หน้าหลัก — เปิดแผง \"สร้างด่วน\" (⌘K) ทับอยู่ (คลิกผ่านปุ่ม + สร้างเอกสาร → ลิงก์ท้าย dropdown)",
      expect: ["บัญชี"],
      onlyDevice: "desktop",
      click: ['[data-testid="btn-create-doc"]', '[data-testid="create-doc-menu-quickcreate-link"]'],
      waitAfterClick: 400,
    },
    {
      name: "invoice-list",
      path: `/app/sys/${SYS}/account/docs/INVOICE`,
      note: "หน้ารายการใบแจ้งหนี้",
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "desktop",
    },
    {
      name: "doc-detail",
      path: `/app/sys/${SYS}/account/docs/INVOICE/${E.fixtures.invNattapholId}`,
      note: "หน้าเอกสารใบแจ้งหนี้ 1 ใบ",
      expect: ["ใบแจ้งหนี้"],
      onlyDevice: "desktop",
    },
    {
      name: "editor",
      path: `/app/sys/${SYS}/account/docs/INVOICE/new`,
      note: "ฟอร์มสร้างใบแจ้งหนี้ใหม่",
      expect: ["สร้างใบแจ้งหนี้"],
      onlyDevice: "desktop",
    },
    {
      name: "contacts",
      path: `/app/sys/${fx94.emptySystemId}/account/contacts`,
      note: "empty state จริง — ระบบว่างเปล่าที่สร้างทิ้งไว้เฉพาะ WO 9.4 (ยังไม่มีผู้ติดต่อเลย)",
      expect: ["ผู้ติดต่อ"],
      onlyDevice: "desktop",
    },
    {
      name: "contact-profile",
      path: `/app/sys/${SYS}/account/contacts/${E.fixtures.contactNattapholId}`,
      note: "โปรไฟล์ผู้ติดต่อ 360°",
      expect: ["อายุหนี้ของรายนี้"],
      onlyDevice: "desktop",
    },
    {
      name: "products",
      path: `/app/sys/${SYS}/account/products`,
      note: "หน้ารายการสินค้า/บริการ",
      expect: ["สินค้า"],
      onlyDevice: "desktop",
    },
    {
      name: "finance",
      path: `/app/sys/${SYS}/account/finance`,
      note: "หน้าช่องทางการเงิน",
      expect: ["การเงิน"],
      onlyDevice: "desktop",
    },
    {
      name: "finance-overview",
      path: `/app/sys/${SYS}/account/finance/overview`,
      note: "ภาพรวมการเงิน",
      expect: ["ภาพรวม"],
      onlyDevice: "desktop",
    },
    {
      name: "reconcile",
      path: `/app/sys/${SYS}/account/finance/reconcile`,
      note: "กระทบยอดธนาคาร",
      expect: ["กระทบยอด"],
      onlyDevice: "desktop",
    },
    {
      name: "wht",
      path: `/app/sys/${SYS}/account/wht`,
      note: "หน้าหัก ณ ที่จ่าย — เปิด tooltip (?) หัวคอลัมน์ \"ประเภทเงินได้\"",
      expect: ["หัก ณ ที่จ่าย"],
      onlyDevice: "desktop",
      click: ['[data-testid="col-help-income"]'],
      waitAfterClick: 300,
    },
    {
      name: "journal",
      path: `/app/sys/${SYS}/account/journal`,
      note: "สมุดรายวัน",
      expect: ["สมุดรายวัน"],
      onlyDevice: "desktop",
    },
    {
      name: "coa",
      path: `/app/sys/${SYS}/account/accounts`,
      note: "ผังบัญชี",
      expect: ["ผังบัญชี"],
      onlyDevice: "desktop",
    },
    {
      name: "reports",
      path: `/app/sys/${SYS}/account/reports`,
      note: "งบและรายงาน (หน้ารวม)",
      expect: ["งบและรายงาน"],
      onlyDevice: "desktop",
    },
    {
      name: "periods",
      path: `/app/sys/${SYS}/account/periods`,
      note: "ปิดงวด",
      expect: ["ปิดงวด"],
      onlyDevice: "desktop",
    },
    {
      name: "assets",
      path: `/app/sys/${SYS}/account/assets`,
      note: "ทะเบียนสินทรัพย์",
      expect: ["สินทรัพย์"],
      onlyDevice: "desktop",
    },
    {
      name: "documents",
      path: `/app/sys/${SYS}/account/documents`,
      note: 'คลังเอกสาร — คลิก "ทำรายการ" ของไฟล์สาธิต (fx94) → "แยกออกจากเอกสาร" → toast "เลิกทำ" ล่างจอ',
      expect: ["คลังเอกสาร"],
      onlyDevice: "desktop",
      click: [
        `[data-testid="attachment-row-menu-${fx94.attachmentId}"] button`,
        `[data-testid="attachment-row-menu-${fx94.attachmentId}-item-1"]`,
      ],
      waitAfterClick: 600,
    },
    {
      // ตีกลับรอบ 2 — อีกตัวอย่างจริงของ toast "เลิกทำ" (นอกเหนือจากปักหมุด/แยกไฟล์): ยกเลิกร่างที่หน้าเอกสาร 1 ใบ
      name: "expense-cancel-draft-toast",
      path: `/app/sys/${SYS}/account/expense/${fx94.documentId}`,
      note: 'หน้าเอกสารร่าง (fx94) — คลิก "⋯" → "ยกเลิกร่าง" → ยืนยัน → toast "เลิกทำ" ล่างจอ',
      expect: ["บันทึกค่าใช้จ่าย"],
      onlyDevice: "desktop",
      click: [
        `[data-testid="doc-more-actions"] button`,
        `[data-testid="doc-more-actions-danger-trigger"]`,
        `[data-testid="doc-more-actions-danger-sheet"] button[type="submit"]`,
      ],
      waitAfterClick: 800,
    },
    {
      name: "inbox",
      path: `/app/sys/${SYS}/account/documents/inbox`,
      note: "กล่องขาเข้า",
      expect: ["กล่องขาเข้า"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-numbering",
      path: `/app/sys/${SYS}/account/settings/documents`,
      note: "ตั้งค่าเอกสารและเลขที่",
      expect: ["เลขที่"],
      onlyDevice: "desktop",
    },
    {
      name: "help",
      path: `/app/sys/${SYS}/account/help`,
      note: "คู่มือเริ่มต้นในแอป 1 หน้า (deliverable F)",
      expect: ["เริ่มใช้บัญชี SHARK"],
      onlyDevice: "desktop",
    },
  ],

  // ─────────── WO A2 — หน้าตั้งค่าคีย์ API ของบัญชี (bundle/scope/ttl/หมุน) — สัญญา ledger/ACCOUNT-API-RUN.md §A2 ───────────
  "api-A2": [
    {
      name: "settings-api-keys",
      path: `/app/sys/${SYS}/account/settings/connections?s=api`,
      note: "ตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API — ฟอร์มสร้างคีย์ผูกสมุดบัญชี (bundle 5 ชุด · วันหมดอายุ · ลิงก์คู่มือนักพัฒนา) + แถวคีย์ที่ seed ไว้",
      expect: ["คีย์ API", "สร้างคีย์", "ออกเอกสารและรับเงิน", "ไม่หมดอายุ", "/developers/account"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-api-keys-scopes",
      path: `/app/sys/${SYS}/account/settings/connections?s=api`,
      note: "กดปุ่ม 'ดู/แก้สิทธิ์รายตัว' กาง checklist — เห็นสิทธิ์ที่ bundle ออกเอกสารและรับเงิน (ค่าเริ่มต้น) ติ๊กไว้ให้",
      click: ['[data-testid="api-key-scopes-toggle"]'],
      waitAfterClick: 400,
      expect: ["ซ่อนสิทธิ์รายตัว", "ดูเอกสารบัญชี"],
      onlyDevice: "desktop",
    },
    {
      name: "settings-api-keys-mobile",
      path: `/app/sys/${SYS}/account/settings/connections?s=api`,
      note: "มือถือ 390: แถวคีย์พับเป็นบรรทัดซ้อน (label:value) แทนตารางกว้าง — ต้องไม่ล้นแนวนอน",
      expect: ["คีย์ API", "สร้างคีย์"],
      onlyDevice: "mobile",
    },
  ],
};

// ─────────── ตารางตัวเลขที่อ่านจาก data-testid (ว่างไว้ก่อน — WO ถัดไปเติม) ───────────
// รูปแบบ: { page: { "testid": ค่าที่คาดหวังเป็นสตางค์ | สตริง } }
// WO 2.3 — แปลงสตางค์ → ข้อความบาท 2 ตำแหน่งทศนิยม แบบเดียวกับ formatBaht({decimals:true}) ที่ overview-ui.tsx ใช้จริง
const bahtStr = (satang: number) => "฿" + (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
// WO 5.3: ตัวเลขติดลบบนหน้าจอใช้ `formatBaht` = "−฿237.65" (ขีดลบอยู่หน้าสัญลักษณ์ · เป็น U+2212)
const bahtSignedStr = (satang: number) =>
  (satang < 0 ? "−฿" : "฿") + (Math.abs(satang) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** รูปแบบเงินเดียวกับ formatBaht ของ UI (ใช้สร้างค่าที่คาดหวังจากเฉลยที่เป็นสตางค์) */
const baht = (satang: number, decimals = false) =>
  (satang < 0 ? "−฿" : "฿") +
  (Math.abs(satang) / 100).toLocaleString("th-TH", decimals ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined);

const ASSERT_MAP: Record<string, Record<string, Record<string, number | string>>> = {
  // 🔴 WO 6.1 รอบ 2 — ยอดเงินบนหน้าจอคิด "ณ วันนี้" (asOf = นาฬิกาเครื่องตอนถ่ายภาพ) ส่วนเฉลยตรึงที่
  //    QC.today (30 ก.ย. 2026) ⇒ **ห้าม pin ตัวเลขยอดคงเหลือ/ยอดกลุ่มในภาพ** (จะต่างกันตามวันที่รัน)
  //    ความถูกต้องของตัวเลขพิสูจน์ในข้อสอบ (qc-acc-v2-coa T3/T14 · finance FN1/FN2 · seed-check O8)
  //    ที่ส่ง asOf = QC.today เข้าไปตรง ๆ · ภาพเหลือหน้าที่ตรวจ "โครง/ป้าย/จำนวนรายการ"

  // WO 6.1 — ยอดคงเหลือ/เคลื่อนไหวเดือนนี้/จำนวนบัญชี ต้องตรงเฉลย SQL อิสระ (คีย์ coa เขียนตอน seed)
  // WO 6.2 — ตัวเลขที่ pin ได้ต้อง "ไม่ขึ้นกับวันที่ถ่ายภาพ" (บทเรียน 6.1 รอบ 2)
  //   • ตัวนับแท็บ/จำนวนรายการของช่วง ก.ย. คงที่เพราะช่วงวันที่ตรึงใน URL
  //   • ยอดรวมเดบิต/เครดิตของช่วงนั้นก็คงที่ด้วยเหตุผลเดียวกัน (คิดจากช่วงใน URL ไม่ใช่ "วันนี้")
  "6.2": {
    "journal-list": {
      "journal-total-count": `รวม ${E.wo62?.septRange?.entries ?? 0} รายการ`,
      "journal-sum-debit": bahtStr(E.wo62?.septRange?.debit ?? 0),
      "journal-sum-credit": bahtStr(E.wo62?.septRange?.credit ?? 0),
    },
    "periods-checklist": {
      "checklist-SUSPENSE-detail": `ยังคงเหลือ ${(Math.abs(E.wo62?.suspense9999 ?? 0) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท (ด้านเครดิต)`,
      "checklist-NEEDS_REVIEW-detail": "ยังมี 1 รายการรอตรวจ",
    },
    "assets-register": {
      "asset-count": `${(E.wo62?.assets ?? []).length} รายการ`,
      "asset-accum-FA-0001": baht(E.wo62?.assets?.[0]?.accumDepreciation ?? 0, true),
      "asset-nbv-FA-0001": baht(E.wo62?.assets?.[0]?.netBookValue ?? 0, true),
    },
    "assets-depreciation-preview": {
      "dep-preview-total": baht(E.wo62?.depreciationPreviewSept ?? 0, true),
    },
    "asset-detail": {
      "asset-accum": baht(E.wo62?.assets?.[0]?.accumDepreciation ?? 0, true),
      "asset-nbv": baht(E.wo62?.assets?.[0]?.netBookValue ?? 0, true),
      "dep-total": baht(E.wo62?.assets?.[0]?.accumDepreciation ?? 0, true),
    },
  },
  // WO 8.3 — ค่าบนหน้าสิทธิ์/การเชื่อมต่อ ต้องเป็นค่าที่ seed ตั้งไว้จริง
  "8.3": {
    "settings-permissions-matrix-approver": {
      // เพดานอนุมัติของบทบาท "ผู้อนุมัติ" (5,000,000 สตางค์ = ฿50,000.00 · เกณฑ์ผ่าน BLUEPRINT 8.3)
      "matrix-cap": ((E.permissions?.approverCapSatang ?? 0) / 100).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    },
    "settings-permissions-users": {
      [`user-cap-${E.permissions?.memberships?.["approver@siamdive-qc.test"] ?? ""}`]: `฿${(
        (E.permissions?.approverCapSatang ?? 0) / 100
      ).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      [`user-cap-${E.permissions?.memberships?.["sales@siamdive-qc.test"] ?? ""}`]: "ไม่จำกัด",
    },
    "settings-connections": {
      // ชิปสถานะของการ์ด POS/HR — พิสูจน์ว่าหน้าอ่าน AccountSystemLink จริง ไม่ใช่ข้อความตายตัว
      // ORACLE-EDIT ACCOUNT-FIX A6: สวิตช์ "ลงบัญชีอัตโนมัติ" ไม่มีผล (การลงบัญชีขึ้นกับเชื่อม/ตัดเท่านั้น) ⇒ ไม่แสดงบนจอแล้ว
      "conn-toggle-CHAT-inboxFromChat": "on",
    },
  },
  // WO 8.2 — ค่าบนหน้านโยบายต้องเป็นค่าที่ seed ตั้งไว้จริง (เฉลย policy)
  "8.2": {
    "settings-policy-fiscal": {
      "policy-fy-label": `รอบปัจจุบัน: ${E.policy?.fiscalYearLabel ?? ""}`,
      "policy-close-day": `${E.policy?.periodCloseDay ?? ""}`,
      "policy-fy-month": `${E.policy?.fiscalYearStartMonth ?? ""}`,
    },
    "settings-policy-lock": {
      // 🔴 ช่องวันที่ใช้ `DateInput` ⇒ สิ่งที่ผู้ใช้เห็นต้องเป็น "31 ส.ค. 2026" ไม่ใช่ "08/31/2026" ของเบราว์เซอร์
      //    (ค่า ISO ที่ส่งเข้าฟอร์มอยู่ใน hidden input · ค่าที่เก็บจริงตรวจแล้วที่ qc-acc-v2-policy P15.5)
      "policy-lock-date": `${E.policy?.lockBeforeDateTh ?? ""}`,
    },
    "settings-policy-email": {
      // ค่าอยู่ใน <textarea> — อ่านผ่าน .value (ตัวอ่าน testid รองรับแล้ว)
      "policy-email-recipients": `${(E.policy?.emailReportRecipients ?? []).join("\n")}`,
      "policy-email-weekly": E.policy?.emailReportWeekly ? "on" : "off",
      "policy-email-daily": E.policy?.emailReportDaily ? "on" : "off",
    },
    "settings-policy-convert": {
      "policy-convert-qt": `${E.policy?.convertQtTo ?? ""}`,
      "policy-convert-po": `${E.policy?.convertPoTo ?? ""}`,
    },
  },
  // WO 8.1 — ตัวอย่างเลขถัดไปบนตาราง ต้องเป็นเลขที่ระบบจะออกจริง (รูปแบบที่ seed ตั้งไว้)
  "8.1": {
    "settings-numbering": {
      // ORACLE-EDIT (audit 1214 รอบ 2 · B): ใบแจ้งหนี้/ค่าใช้จ่ายใช้รูปแบบเริ่มต้นแล้ว · ใบเสนอราคา = ตัวอย่างร้านตั้งเอง
      "numbering-example-INVOICE": "IV-2026-",
      "numbering-example-QUOTATION": "QO-2026-",
      "numbering-example-EXPENSE": "EX-2026-",
    },
  },
  "6.1": {
    "chart-of-accounts": {
      // จำนวนบัญชีไม่ขึ้นกับวันที่ ⇒ pin ได้ · ยอดเงินไม่ pin (ดูหมายเหตุหัวตาราง)
      "coa-total": `${E.coa?.activeAccounts ?? 0} บัญชี`,
    },
  },
  // WO 7.2 — กล่องขาเข้า: ค่าที่ AI อ่านได้บนการ์ดต้องตรงเฉลย inbox.ptt (เฟรม g15)
  "7.2": {
    inbox: {
      [`inbox-vendor-${E.inbox?.ids?.done ?? ""}`]: `${E.inbox?.ptt?.vendorName ?? ""}`,
      [`inbox-total-${E.inbox?.ids?.done ?? ""}`]: "฿1,240.00",
      [`inbox-vat-${E.inbox?.ids?.done ?? ""}`]: "฿81.12",
      [`inbox-invno-${E.inbox?.ids?.done ?? ""}`]: `${E.inbox?.ptt?.invoiceNo ?? ""}`,
      [`inbox-date-${E.inbox?.ids?.done ?? ""}`]: "22 ส.ค. 2026",
      "tab-unlinked-count": `${E.inbox?.unlinked ?? 0}`,
    },
    "inbox-desktop-side": {
      "inbox-docs-month": `${E.inbox?.docsFromInboxThisMonth ?? 0}`,
      "inbox-email-address": `${E.inbox?.inboxEmail ?? ""}`,
    },
    "inbox-create-sheet": {
      "inbox-create-subtotal": "฿1,158.88",
    },
  },
  // WO 7.1 — คลังเอกสาร V2: ตัวนับแท็บต้องตรงเฉลย attachments (บล็อก 8.11 ของ seed)
  "7.1": {
    "documents-list": {
      "tab-all-count": `${E.attachments?.total ?? 0}`,
      "tab-unlinked-count": `${E.attachments?.unlinked ?? 0}`,
      "tab-linked-count": `${E.attachments?.linked ?? 0}`,
    },
  },
  // WO 1.4: ตัวเลขบนจอต้องตรงเฉลย g2 เป๊ะ (14,900 + 9,301.87 + WHT 698.13 = 24,900 · ค้าง 0)
  "1.4": {
    "receipt-payment": {
      "pay-head-total": "฿24,900.00",
      "pay-summary-doc": "฿24,900.00",
      "pay-summary-paid": "฿24,201.87",
      "pay-summary-wht": "฿698.13",
      "pay-outstanding": "฿0.00",
      "pay-total-2": "฿10,000.00",
      "tot-grand": "฿24,900.00",
    },
  },
  // WO 1.5: หน้าเอกสาร V2 — ตัวเลข/ป้ายต้องตรงเฉลย g4 (ground truth = acc-v2-expected.json.invSimilanView*)
  "1.5": {
    "invoice-detail": {
      "doc-grand": "฿124,500.00",
      "doc-outstanding": "฿62,250.00",
      "doc-status": "ชำระบางส่วน",
      "related-RE": "ใบเสร็จ",
      // ไทม์ไลน์ 4 ก้าว (ร่าง·รอชำระ·ชำระบางส่วน·ชำระแล้ว) — มี testid ครบ 4 ตัว = 4 ก้าวจริง
      // + ก้าวที่ 3 (ชำระบางส่วน) เป็นก้าวปัจจุบัน (มีโน้ต "รับชำระ n" เฉพาะ state=current เท่านั้น)
      // + ก้าวที่ 4 (ชำระแล้ว) ยังไม่ถึง = แสดง "—"
      "timeline-draft": "ร่าง",
      "timeline-awaiting": "รอชำระ",
      "timeline-partial": "รับชำระ 1",
      "timeline-paid": "—",
    },
    "invoice-detail-payments-tab": {
      "pay-row-1": "62,250.00",
      "jv-line-1": "124,500.00",
      "jv-line-2": "116,355.14",
      "jv-line-3": "8,144.86",
    },
  },
  // WO 1.6 — cap-line ขั้น ② ต้องโชว์ค้างชำระของ IV โรงแรมสิมิลันวิว = 62,250.00 (ground truth เดียวกับ WO 1.5)
  "1.6": {
    "cn-wizard-step2": {
      "cap-line": "62,250.00",
      "ref-chip": E.fixtures.invSimilanViewDocNo,
    },
  },
  // WO 1.7: ตัวเลขบนจอต้องเท่ากับยอดของ fixture จริง (คำนวณตอนรัน — ดูบล็อก ASSERT WO 1.7 ด้านล่าง)
  "1.7": {},
  "0.1": {},
  "0.4": {},
  "0.5": {},
  // WO 1.1: ตัวนับแท็บของ INVOICE ต้องตรง acc-v2-expected.json.invoiceTabs เป๊ะ (ground truth = f3-invoice-list.png)
  "1.1": {
    "invoice-list": {
      "tab-all-count": E.invoiceTabs.all,
      "tab-draft-count": E.invoiceTabs.draft,
      "tab-awaiting-count": E.invoiceTabs.awaiting,
      "tab-partial-count": E.invoiceTabs.partial,
      "tab-paid-count": E.invoiceTabs.paid,
      "tab-overdue-count": E.invoiceTabs.overdue,
      "tab-cancelled-count": E.invoiceTabs.cancelled,
    },
  },
  // WO 1.3: ตัวเลขในบล็อกสรุปยอดต้องตรงเฉลย g1 เป๊ะ (ground truth = g1-invoice-form.png)
  //   24,900.00 = 23,271.03 + VAT 1,628.97 · ยอดที่ต้องชำระ 24,306.00 = 24,900 − WHT 594 (ยังไม่หักมัดจำ — WO 1.4)
  "1.3": {
    "invoice-form": {
      "tot-sub": "฿23,271.03",
      "tot-vat": "฿1,628.97",
      "tot-grand": "฿24,900.00",
      "tot-wht": "594.00",
      "tot-due": "฿24,306.00",
      "tot-words": "สองหมื่นสี่พันเก้าร้อยบาทถ้วน",
    },
    // โหมดง่ายซ่อน "ช่องกรอก" เท่านั้น — ยอดต้องเท่าเดิมเป๊ะ (สูตรเดียว computeDocTotals)
    "invoice-form-easy": {
      "tot-grand": "฿24,900.00",
      "tot-due": "฿24,306.00",
    },
  },
  // WO 2.2 — ตัวเลข KPI/โดนัท ต้องตรงเฉลย f1/dashboardSnapshot เป๊ะ (ground truth เดียวกับ WO 2.1)
  // 🔴 kpi-overdue: DESIGN-SPEC-V2 §4 ข้อ 2 กำหนดให้ "พ้นกำหนด (รับ+จ่าย)" รวมทั้ง 2 ฝั่ง — ของจริงจาก
  //    dashboardSnapshot = 6 ใบ/฿205,900.00 (ลูกหนี้พ้นกำหนด 4 ใบ/฿128,400 ตาม f1 + เจ้าหนี้พ้นกำหนด 2 ใบ/฿77,500
  //    ที่ f1 รอบ 1 ยังไม่ได้วาด) — ถ้า WO ระบุ "4" เฉย ๆ นั่นคือฝั่งลูกหนี้อย่างเดียว (ก่อนรวม 2 ฝั่งตามสเปครอบ 2)
  //    ยึดเลขรวมตามสเปคที่อนุมัติแล้ว (ledger/wo-notes/2.2.md มีบันทึกความต่างนี้ไว้ให้ Fable ตรวจ)
  //
  // 🔴 WO 9.3 — ข้อสอบชุดนี้เคยฮาร์ดโค้ดเลขเป็นสตริง ("฿486,300.00" ฯลฯ) = สแนปช็อตของ seed ตอน WO 2.2
  //    พอ WO หลัง ๆ เติมข้อมูล seed (WHT_CERT / มัดจำ / ใบรอตรวจ) เลขจริงขยับ แต่ข้อสอบไม่ขยับตาม
  //    ⇒ ตก 10 ข้อทั้งที่หน้าถูก (`qc-acc-v2-home` 87 + `qc-acc-v2-dashboard` 174 เขียวบน DB ก้อนเดียวกัน)
  //    แก้เป็น "อ่านจากเฉลยอิสระ" `acc-v2-expected.json` ที่ `acc-v2-expected-dashboard.mts` เขียนด้วย SQL
  //    คนละสำนวน — เฉลยเดียวกับที่ WO 2.1/2.2 ใช้ ⇒ seed เปลี่ยนเมื่อไหร่ เฉลยขยับตามเอง ไม่เน่า
  "2.2": {
    hub: {
      "kpi-receivable": bahtStr(E.receivable ?? 0),
      "kpi-payable": bahtStr(E.payable ?? 0),
      // DESIGN-SPEC-V2 §4 ข้อ 2: "พ้นกำหนด" = รับ + จ่าย (ไม่ใช่ฝั่งลูกหนี้อย่างเดียว)
      "kpi-overdue": bahtStr(
        (E.dashboard?.arap?.receivable?.overdueAmount ?? 0) + (E.dashboard?.arap?.payable?.overdueAmount ?? 0),
      ),
      // "kpi-cash" (ยอดเงินรวม) = ยอด ณ วันนี้แล้ว ⇒ ตรวจใน qc-acc-v2-home/dashboard ที่ส่ง now = QC.today
    },
  },
  // WO 2.3 — ov-total/ov-paid/ov-awaiting/ov-overdue ต้องตรงเฉลยอิสระ (acc-v2-expected.json.overview
  // เขียนโดย scripts/acc-v2-expected-dashboard.mts ด้วย SQL คนละสำนวน — ไม่ใช่การเทียบโค้ดกับตัวเอง)
  "2.3": {
    "revenue-overview": {
      "ov-total": bahtStr(E.overview?.revenue?.series?.total?.grand ?? 0),
      "ov-paid": bahtStr(E.overview?.revenue?.series?.total?.paid ?? 0),
      "ov-awaiting": bahtStr(E.overview?.revenue?.series?.total?.awaiting ?? 0),
      "ov-overdue": bahtStr(E.overview?.revenue?.series?.total?.overdue ?? 0),
    },
    "expense-overview": {
      "ov-total": bahtStr(E.overview?.expense?.series?.total?.grand ?? 0),
      "ov-paid": bahtStr(E.overview?.expense?.series?.total?.paid ?? 0),
      "ov-awaiting": bahtStr(E.overview?.expense?.series?.total?.awaiting ?? 0),
      "ov-overdue": bahtStr(E.overview?.expense?.series?.total?.overdue ?? 0),
    },
  },
  // WO 3.2 — ตัวนับกลุ่ม/หน้าผู้ติดต่อ ต้องตรง acc-v2-expected.json.contacts เป๊ะ (เฉลย SQL อิสระ — acc-v2-expected-contacts.mts)
  // WO 3.4 — ตัวเลขบนโปรไฟล์ 360° ต้องตรงเฉลย (คีย์ contactProfile — SQL ดิบใน acc-v2-expected-contact-profile.mts)
  "3.4": {
    "contact-profile-page": {
      "kpi-outstanding": baht(E.contactProfile?.outstandingSatang ?? 0, true),
      "kpi-paid-year": baht(E.contactProfile?.paidThisYearSatang ?? 0, true),
      // 🔴 ใช้ `agingNow` (คิดจากนาฬิกาเครื่อง) ไม่ใช่ `aging` (คิดจาก QC.today = 2026-09-30 ของดีไซน์)
      //    — หน้าเว็บจริงคิด bucket จาก new Date() ⇒ ถ้าเทียบกับชุดตรึงจะตกคนละช่องกันโดยไม่ใช่บั๊ก
      "aging-col-d1_30": baht(E.contactProfile?.agingNow?.d1_30 ?? 0),
      "aging-col-notDue": baht(E.contactProfile?.agingNow?.notDue ?? 0),
    },
    "contact-profile-panel": {
      "kpi-outstanding": baht(E.contactProfile?.outstandingSatang ?? 0, true),
      "aging-d1_30": baht(E.contactProfile?.agingNow?.d1_30 ?? 0),
      "aging-notDue": baht(E.contactProfile?.agingNow?.notDue ?? 0),
    },
  },
  // WO 4.3 — ตัวนับแท็บชนิด/ยอดรวม ต้องตรงเฉลยของ seed (คีย์ productsByType เขียนจาก seed-acc-v2-qc.mts)
  "4.3": {
    "products-list": {
      "product-type-goods-count": E.productsByType?.GOODS ?? 0,
      "product-type-service-count": E.productsByType?.SERVICE ?? 0,
      "product-type-bundle-count": E.productsByType?.BUNDLE ?? 0,
      "products-total": E.productsByType?.GOODS ?? 0,
    },
  },
  // WO 5.1 — ยอดกลุ่ม/ยอดต่อช่องทาง ต้องตรงเฉลย seed เป๊ะ (คีย์ finance/financeGroups/financeAccounts)
  "5.1": {
    // (WO 6.1 รอบ 2: ยอดกลุ่มคิด ณ วันนี้แล้ว — ย้ายไปตรวจใน qc-acc-v2-finance FN1.3–1.6 ที่ตรึง asOf ได้)
    "finance-list": {},
  },
  // WO 5.3 — 4 ไทล์ของหน้ากระทบยอด ต้องตรงเฉลย fixture (คิดด้วย SQL อิสระใน generator)
  "5.3": {
    reconcile: {
      "reconcile-tile-statement": bahtSignedStr(E.bankReconcile?.statementClosingSatang ?? 0),
      "reconcile-tile-system": bahtSignedStr(E.bankReconcile?.systemClosingSatang ?? 0),
      "reconcile-tile-diff": bahtSignedStr(E.bankReconcile?.differenceBeforeSatang ?? 0),
      "reconcile-tile-matched": `${E.bankReconcile?.expectMatched ?? 0}/${E.bankReconcile?.rowCount ?? 0}`,
    },
    "reconcile-balanced": {
      "reconcile-tile-diff": bahtSignedStr(0),
      "reconcile-tile-matched": `${E.bankReconcile?.prev?.rowCount ?? 0}/${E.bankReconcile?.prev?.rowCount ?? 0}`,
    },
  },
  // WO 5.4 — เครดิตภาษีปีนี้ + ไทล์เช็ค ต้องตรงเฉลย seed เป๊ะ (คีย์ whtV2/chequeV2 — SQL อิสระใน qc-acc-v2-wht-cheque.mts)
  "5.4": {
    // ORACLE-EDIT ACCOUNT-FIX B5: ไทล์นี้อยู่ฝั่ง "ถูกหัก" เท่านั้น (wht-received)
    "wht-received": { "wht-credit-year-amount": bahtStr(E.whtV2?.creditWhtTotalSatang ?? 0) },
    "cheque-received": { "cheque-tile-pending": bahtStr(850_000), "cheque-tile-duesoon": "1" },
    "cheque-paid-menu": { "cheque-tile-pending": bahtStr(950_000) },
  },
  // WO 5.5 — ยอดบนโมดัล/หน้าสาธารณะ ต้องตรงเฉลย seed เป๊ะ (คีย์ promptPay — id/ยอดเขียนตอน seed)
  "5.5": {
    "invoice-pay-link-modal": {
      "pay-link-amount": bahtStr(E.promptPay?.staticPending?.amountSatang ?? 0),
      "pay-link-status": "รอชำระ",
    },
    "pay-public": {
      "pay-amount": bahtStr(E.promptPay?.staticPending?.amountSatang ?? 0),
    },
    "pay-public-paid": {
      "pay-amount": bahtStr(E.promptPay?.beam?.amountSatang ?? 0),
    },
  },
  // WO 5.2 — 6 ไทล์/ยอดรวม "เงินคุณอยู่ไหน"/ยอดคงเหลือสำรองจ่าย ต้องตรงเฉลย seed เป๊ะ
  "5.2": {
    "finance-overview": {
      "fov-tile-inflow": bahtStr(E.dashboard?.calendar?.tiles?.inflow?.amount ?? 0),
      "fov-tile-outflow": bahtStr(E.dashboard?.calendar?.tiles?.outflow?.amount ?? 0),
      "fov-tile-overdue-receivable": bahtStr(E.dashboard?.calendar?.tiles?.overdueReceivable?.amount ?? 0),
      "fov-tile-overdue-payable": bahtStr(E.dashboard?.calendar?.tiles?.overduePayable?.amount ?? 0),
      // "fov-cash-total"/"petty-balance-*" = ยอดเงิน ณ วันนี้ ⇒ ตรวจในข้อสอบ (finance-overview FO4) แทนภาพ
    },
    "petty-cash-list": {},
  },
  "3.2": {
    "contacts-list": {
      "group-all-count": E.contacts?.all ?? 0,
      "group-customer-count": E.contacts?.customer ?? 0,
      "group-regular-count": E.contacts?.regular ?? 0,
      "group-vendor-count": E.contacts?.vendor ?? 0,
      "group-archived-count": E.contacts?.archived ?? 0,
    },
    "contacts-list-group": {
      "group-total": E.contacts?.vendor ?? 0,
    },
    "contacts-overview": {
      "ov-new-customers": E.contactsOverview?.newCustomersThisMonth ?? 0,
      "ov-returning-customers": E.contactsOverview?.returningCustomers ?? 0,
    },
  },
};

const specs = PAGES[WO];
if (!specs) {
  console.error(`❌ ยังไม่ได้ประกาศรายการหน้าของ WO "${WO}" ใน scripts/visual-acc-v2.mts`);
  process.exit(2);
}

const OUT = `${QC.shotsDir}/${WO}`;
mkdirSync(OUT, { recursive: true });

const { sha256 } = await import("@/lib/core/hash");

// listDocumentsPaged: ใช้ยืนยันตัวนับใน flyout เมนู V2 ตรงกับ query จริงของหน้ารายการ (แหล่งอิสระ ไม่ใช่เช็คตัวเองกับตัวเอง)
// เป็น optional เหมือน prisma ด้านล่าง — ถ้า worktree กำลังถูกแก้ค้างโดย WO อื่นจน import พัง ให้ข้ามเช็คนี้ไปเงียบ ๆ
// (ไม่ควรบล็อกกล้องถ่ายรูป) แต่พิมพ์เตือนให้เห็นว่าข้ามไปทำไม
let listDocumentsPaged: ((tenantId: string, systemId: string, input: Record<string, unknown>) => Promise<{ total: number }>) | null = null;
try {
  listDocumentsPaged = (await import("@/lib/modules/account/service")).listDocumentsPaged as unknown as typeof listDocumentsPaged;
} catch (e) {
  console.warn(`⚠️  โหลด listDocumentsPaged ไม่ได้ (${e instanceof Error ? e.message.split("\n")[0] : e}) — ข้ามเช็คตัวนับ flyout กับ DB ตรง ๆ`);
}

// prisma: ปกติใช้ตัวเดียวกับแอป (`@/lib/core/db`) — ตัวนั้นมี boot assert ว่า "ทุก model ใน schema
// ต้องลงทะเบียนใน scope.ts" ซึ่งจะโยนถ้า worktree กำลังถูกแก้ค้างอยู่โดย WO อื่น (schema เปลี่ยนแล้ว
// แต่ยังไม่ `prisma generate`) — สคริปต์นี้เป็น "กล้องถ่ายรูป" ไม่ควรถูกบล็อกด้วยเหตุนั้น
// ⇒ ล้มเมื่อไหร่ ให้ต่อ DB ตรงแทน **พร้อมเตือนเสียงดัง** (ไม่ใช่เงียบ ๆ)
let prisma: {
  user: { findUnique: (a: unknown) => Promise<{ id: string } | null> };
  session: {
    create: (a: unknown) => Promise<unknown>;
    deleteMany: (a: unknown) => Promise<{ count: number }>;
    count: (a: unknown) => Promise<number>;
  };
  $disconnect: () => Promise<void>;
};
try {
  prisma = (await import("@/lib/core/db")).prisma as unknown as typeof prisma;
} catch (e) {
  console.warn(
    `⚠️  โหลด @/lib/core/db ไม่ได้ (${e instanceof Error ? e.message.split("\n")[0] : e})\n` +
      `   → worktree น่าจะถูกแก้ค้างโดย WO อื่นอยู่ · ต่อ DB QC ตรงแทนเพื่อถ่ายภาพให้จบ\n`,
  );
  const { PrismaClient } = await import("@prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  }) as unknown as typeof prisma;
}

const UA = "qc-visual-acc-v2";
const owner = await prisma.user.findUnique({ where: { email: QC.ownerEmail }, select: { id: true } });
if (!owner) {
  console.error(`❌ ไม่พบผู้ใช้ ${QC.ownerEmail} — รัน seed ก่อน`);
  process.exit(2);
}
const token = "accv2" + Math.random().toString(36).slice(2) + Date.now().toString(36);
const ttl = new Date(Date.now() + 60 * 60 * 1000);
await prisma.session.create({
  data: { userId: owner.id, tokenHash: sha256(token), userAgent: UA, idleExpiresAt: ttl, expiresAt: ttl },
});

let failures = 0;
try {
  const pptr = await import(
    "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string
  );
  const browser = await pptr.default.launch({
    executablePath: "/usr/bin/chromium-browser",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-accv2-${process.pid}`],
  });
  try {
    const https = BASE.startsWith("https:");
    const host = new URL(BASE).hostname;
    const cookies = https
      ? [
          { name: "__Host-shark_session", value: token, url: BASE, path: "/", secure: true },
          { name: "shark_tenant", value: E.tenantId, url: BASE, path: "/", secure: true },
        ]
      : [
          { name: "shark_session", value: token, domain: host, path: "/" },
          { name: "shark_tenant", value: E.tenantId, domain: host, path: "/" },
        ];

    for (const spec of specs) {
      const line: string[] = [];
      for (const [device, w, h] of [
        ["desktop", 1440, 900],
        ["mobile", 390, 844],
      ] as const) {
        if (spec.onlyDevice && spec.onlyDevice !== device) continue; // interaction นี้มีความหมายแค่ device เดียว
        const page = await browser.newPage();
        // tsx/esbuild ห่อฟังก์ชันที่ส่งเข้า page.evaluate ด้วย __name(...) ซึ่งเบราว์เซอร์ไม่มี → ฉีด shim
        await page.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
        await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
        const extra = (spec.extraCookies ?? []).map((c) =>
          https ? { name: c.name, value: c.value, url: BASE, path: "/", secure: true } : { name: c.name, value: c.value, domain: host, path: "/" },
        );
        const pageCookies = [...cookies, ...extra];
        await page.setCookie(...pageCookies);
        // สถานะ HTTP อ่านจาก fetch ตรง ๆ — ไม่ผูกกับ puppeteer เพราะ waitUntil อาจ timeout
        // ทั้งที่หน้าเรนเดอร์เรียบร้อยแล้ว (หน้ารายการมี stream/suspense) → เคยได้ status 0 หลอก
        const status = await fetch(`${BASE}${spec.path}`, {
          headers: { cookie: pageCookies.map((c) => `${c.name}=${c.value}`).join("; ") },
          redirect: "manual",
        })
          .then((r) => r.status)
          .catch(() => 0);
        // WO 9.3 (Part F): PERF_TIMING=1 → วัดเวลาโหลดหน้าจริง (HTTP + เรนเดอร์ฝั่งเซิร์ฟเวอร์)
        //   วัด "รอบที่ 2" เสมอ — รอบแรกของแต่ละ path บน production build ยังต้องคอมไพล์/อุ่น route
        //   ไม่ใช่เวลาที่ผู้ใช้จริงเจอ (งบ 1.5 วิ ตาม BLUEPRINT §3 แถว 9.3 คือหน้าที่อุ่นแล้ว)
        if (PERF_TIMING) {
          await page.goto(`${BASE}${spec.path}`, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
        }
        const tNav = performance.now();
        const navOk = await page
          .goto(`${BASE}${spec.path}`, { waitUntil: "domcontentloaded", timeout: 60_000 })
          .then(() => true)
          .catch(() => false);
        if (PERF_TIMING) pageTimings.push({ name: spec.name, path: spec.path, device, ms: Math.round(performance.now() - tNav) });
        await new Promise((r) => setTimeout(r, 1500)); // ให้ hydrate/สตรีมจบก่อนถ่าย

        // WO 1.4: ลำดับกรอกฟอร์ม (คลิก/พิมพ์) — MoneyInput ยืนยันค่าเมื่อ blur ⇒ ต้องกด Tab ทุกครั้งหลังพิมพ์
        // เลื่อน element เข้ากลางจอก่อนเสมอ — บนมือถือแถบปุ่มท้าย/แถบยอดบังปุ่มได้ ⇒ page.click() จะพลาด
        const center = (sel: string) =>
          page.evaluate((s: string) => {
            const el = document.querySelector(s) as HTMLElement | null;
            if (!el) return false;
            el.scrollIntoView({ block: "center" });
            return true;
          }, sel);
        // WO 0.4: เปิด dropdown/sheet ก่อนถ่าย (เดสก์ท็อป=dropdown 2 ระดับ · มือถือ=bottom sheet — คลิกปุ่มเดียวกัน
        // AccountTabBar ตัดสินพฤติกรรมจาก matchMedia ตอนคลิกเอง ไม่ต้องแยกโค้ดที่นี่)
        // WO 1.6 รอบ 4 (Fable QC ภาพจริงมือถือ): เปลี่ยนจาก page.click(sel) (คลิกจริงที่พิกัดกลาง element) → scrollIntoView
        // + คลิกผ่าน DOM (`el.click()`) เหมือน spec.flow ด้านล่าง — page.click() คลิกที่พิกัด (x,y) เฉย ๆ ไม่ตรวจว่า
        // "จุดนั้นบนจอจริง ๆ เป็นของ element นี้ไหม" ⇒ บนมือถือที่แถบปุ่มท้าย sticky ทับการ์ดใบสุดท้าย พิกัดนั้นโดนแถบดักไปเงียบ ๆ
        // (ไม่ error เพราะ puppeteer เข้าใจว่าคลิกสำเร็จ) — el.click() เรียก handler ตรง ๆ ไม่ผ่านการตรวจจุดบนจอเลย
        for (const sel of spec.click ?? []) {
          if (!(await center(sel))) continue; // ไม่พบ element (เช่น อีก breakpoint ที่ไม่ได้ render) — ข้ามเงียบ ๆ ตามเดิม
          await page.evaluate((s: string) => (document.querySelector(s) as HTMLElement | null)?.click(), sel).catch(() => {});
        }
        const flowFail = (msg: string) => {
          failures++;
          console.log(`  ❌ [${spec.name}/${device}] flow: ${msg}`);
        };
        let flowAborted = false;
        for (const step of spec.flow ?? []) {
          if (flowAborted) break;
          if ("assertValue" in step) {
            let got = "";
            let hit = false;
            for (let i = 0; i < 15 && !hit; i++) {
              got = await page.evaluate((sl: string) => (document.querySelector(sl) as HTMLInputElement | null)?.value ?? "(ไม่พบ)", step.assertValue);
              hit = got === step.equals;
              if (!hit) await new Promise((r) => setTimeout(r, 200));
            }
            if (!hit) {
              flowFail(`ค่าที่พิมพ์ใน ${step.assertValue} = ${JSON.stringify(got)} ไม่ตรง ${JSON.stringify(step.equals)} — หยุด flow (กันเขียนข้อมูลผิดลง DB)`);
              flowAborted = true;
            }
            continue;
          }
          if ("waitFor" in step) {
            let seen = false;
            for (let i = 0; i < 40 && !seen; i++) {
              seen = await page.evaluate((s: string) => !!document.querySelector(s), step.waitFor);
              if (!seen) await new Promise((r) => setTimeout(r, 200));
            }
            if (!seen) flowFail(`รอ ${step.waitFor} ไม่ขึ้นภายใน 8 วิ`);
            continue;
          }
          if ("click" in step) {
            if (!(await center(step.click))) {
              flowFail(`ไม่พบปุ่ม ${step.click}`);
              continue;
            }
            // คลิกผ่าน DOM (React รับ event จาก el.click() ปกติ) — ไม่ติดปัญหา element ถูกแถบ sticky บัง
            await page.evaluate((s: string) => (document.querySelector(s) as HTMLElement).click(), step.click);
          } else if ("select" in step) {
            if (!(await center(step.select))) {
              flowFail(`ไม่พบ select ${step.select}`);
              continue;
            }
            await page.select(step.select, step.value).catch(() => flowFail(`เลือกค่าใน ${step.select} ไม่ได้`));
          } else if ("upload" in step) {
            // WO 1.8: <input type="file"> มักถูกซ่อนด้วย .hidden (dropzone คลิกที่ <label> ครอบ) — เลือกด้วย $()
            // ตรง ๆ แทน center()/click() (ไม่ต้องมองเห็นบนจอก็อัปโหลดผ่าน DevTools ได้จริง)
            const input = await page.$(step.upload);
            if (!input) {
              flowFail(`ไม่พบ input[type=file] ${step.upload}`);
              continue;
            }
            const filePaths = Array.isArray(step.filePath) ? step.filePath : [step.filePath];
            await input.uploadFile(...filePaths).catch((e: unknown) => flowFail(`อัปโหลดไฟล์ไม่สำเร็จ: ${e instanceof Error ? e.message : e}`));
          } else {
            if (!(await center(step.fill))) {
              flowFail(`ไม่พบช่องกรอก ${step.fill}`);
              continue;
            }
            // MoneyInput ยืนยันค่าเมื่อ blur ⇒ ต้องพิมพ์จริง (React onChange) แล้วกด Tab
            await page.click(step.fill, { clickCount: 3 }).catch(() => flowFail(`คลิกช่อง ${step.fill} ไม่ได้`));
            // delay 25ms/ตัว — controlled input ของ React เรนเดอร์ใหม่ทุกตัวอักษร พิมพ์รัวไม่มี delay
            // ทำให้ตัวอักษรหล่นจริง (บทเรียน WO 3.3: "ปิยธิดา อินสุ่ม" → "ปิยธิดาอินสุ่ม" · "076100019" → "0")
            await page.keyboard.type(step.value, { delay: 25 }).catch(() => flowFail(`พิมพ์ใน ${step.fill} ไม่ได้`));
            await page.keyboard.press("Tab").catch(() => {});
          }
          await new Promise((r) => setTimeout(r, 250));
        }
        // hover (ไม่ใช่ click) — เปิด flyout ระดับ 2 บนเดสก์ท็อปโดยไม่ navigate ออกจากรายการ (Link ของแถวระดับ 1 มี href จริง)
        for (const sel of spec.hover ?? []) {
          await page.hover(sel).catch(() => {});
        }
        if (spec.click?.length || spec.hover?.length || spec.flow?.length)
          await new Promise((r) => setTimeout(r, spec.waitAfterClick ?? 300));
        // Fable QC รอบ 2: page.hover() ของ puppeteer เรียก scrollIntoViewIfNeeded ก่อนเสมอ — ถ้า element ที่ hover
        // เคยโดน overflow ของ ancestor บัง (ดู AccountTabBar แก้แล้ว) จะสกอลหน้าไปตำแหน่งแปลก ๆ ก่อนถ่าย ⇒ รีเซ็ตกลับ 0
        // เสมอก่อนถ่ายภาพ (fullPage screenshot ควรไม่ขึ้นกับตำแหน่งสกอลอยู่แล้ว แต่กันไว้สองชั้น)
        await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});

        // WO 1.4 (ตีกลับข้อ 2): วัดของจริงว่าแถบปุ่มท้ายทับเนื้อหาไหม — ต้องวัด **ก่อน** unstick
        // เลื่อนสุดหน้าแล้วเทียบ: ก้นการ์ดสุดท้าย (แนบไฟล์) ต้องอยู่เหนือขอบบนของแถบปุ่ม
        // 🔴 บั๊ก Fable QC WO 1.5 รอบ 1: ของเดิม return ก่อน scrollTo(0,0) เมื่อหน้าไม่มี sec-attachments/editor-actions
        //    (ทุกหน้า DocDetailPage ไม่มี 2 testid นี้เลย) ⇒ หน้าค้างสกอลไปสุดล่างตอนถ่าย fullPage → Topbar/NavDrawer
        //    (fixed) ถูกวาดผิดตำแหน่งกลางภาพ ⇒ ต้อง scrollTo(0,0) เสมอไม่ว่าจะเจอ element หรือไม่
        const tailClear = await page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
          const tail = document.querySelector('[data-testid="sec-attachments"]');
          // 🔴 10.1 WO 1.4: มี 2 แถบปุ่มท้ายคนละ testid ซ่อนกันด้วย CSS ตาม breakpoint เดียวกับ DashCreateMenu
          // (editor-actions = เดสก์ท็อป `hidden md:block` · editor-actions-m = มือถือ `md:hidden`) — querySelector
          // ตัวที่ถูกซ่อนได้ rect เป็น 0 ทั้งแท่งเสมอ (barTop=0) ⇒ ต้องเลือกตัวที่ "เห็นจริงบนจอ" ไม่ใช่ตัวแรกที่เจอ
          const bars = [
            document.querySelector('[data-testid="editor-actions-m"]'),
            document.querySelector('[data-testid="editor-actions"]'),
          ];
          const bar = bars.find((el): el is Element => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          const result = tail && bar ? { tailBottom: Math.round(tail.getBoundingClientRect().bottom), barTop: Math.round(bar.getBoundingClientRect().top) } : null;
          window.scrollTo(0, 0); // ต้องรันเสมอ — ห้าม return ก่อนบรรทัดนี้
          return result;
        });

        // 🔴 ด่านก่อนกดชัตเตอร์: สถานะบนจอต้อง "เป็นเฉลยจริง" ก่อน ไม่งั้นภาพหลอกตา (บทเรียน 1.4 รอบ 1)
        for (const want of spec.expectBeforeShot ?? []) {
          let got = "";
          let hit = false;
          for (let i = 0; i < 40 && !hit; i++) {
            got = await page.evaluate(
              (o: { sel: string; kind: string }) => {
                const el = document.querySelector(o.sel);
                if (!el) return "(ไม่พบ element)";
                if (o.kind === "value") return (el as HTMLInputElement).value ?? "";
                // ป้ายของช่อง = ข้อความใน <label> ที่ห่ออยู่ (PaymentSection ใช้ label ห่อ input)
                // 🔴 SVG element (เช่น data-testid บน <rect>/<circle>/<text> ของกราฟ WO 2.2) ไม่มี .innerText
                // (คุณสมบัตินี้มีเฉพาะ HTMLElement) — ต้อง fallback ไป .textContent ไม่งั้น .trim() พังเงียบ ๆ
                return ((el as HTMLElement).innerText ?? el.textContent ?? "").trim();
              },
              { sel: want.sel, kind: want.kind },
            );
            hit = got.includes(want.equals);
            if (!hit) await new Promise((r) => setTimeout(r, 200));
          }
          if (!hit) failures++;
          console.log(
            `  ${hit ? "✅" : "❌"} [${spec.name}/${device}] ก่อนถ่าย: ${want.sel} (${want.kind}) = ${JSON.stringify(got)} (ต้องมี ${JSON.stringify(want.equals)})`,
          );
        }
        // แถบ sticky → static เฉพาะตอนถ่าย (ดูเหตุผลที่ PageSpec.unstickForShot)
        // 🔴 Fable QC WO 1.5 รอบ 1: ต้องขอบเขตอยู่ใน [data-testid="doc-editor-v2"] เท่านั้น — ห้าม .closest(".sticky")
        //    จากตัว document ตรง ๆ (ถ้าแถบเมนู Topbar/NavDrawer ของแอปดันมี class "sticky" ด้วยจะโดนแก้ผิดตัว)
        for (const sel of spec.unstickForShot ?? []) {
          await page
            .evaluate((s: string) => {
              const scope = document.querySelector('[data-testid="doc-editor-v2"]');
              if (!scope) return;
              const el = scope.querySelector(s)?.closest<HTMLElement>(".sticky");
              if (el && scope.contains(el)) el.style.position = "static";
            }, sel)
            .catch(() => {});
        }

        // WO 3.3 — คลี่ modal ให้สูงเต็มก่อนถ่าย (ดูเหตุผลที่ PageSpec.expandModalForShot)
        if (spec.expandModalForShot) {
          await page
            .evaluate((sel: string) => {
              const dlg = document.querySelector<HTMLElement>(sel);
              if (!dlg) return;
              const overlay = dlg.parentElement;
              if (overlay instanceof HTMLElement) {
                overlay.style.position = "absolute";
                overlay.style.top = "0";
                overlay.style.height = "auto";
                overlay.style.alignItems = "flex-start";
              }
              dlg.style.maxHeight = "none";
              dlg.style.height = "auto";
              for (const el of Array.from(dlg.querySelectorAll<HTMLElement>(".overflow-y-auto"))) {
                el.style.overflow = "visible";
                el.style.maxHeight = "none";
              }
            }, spec.expandModalForShot)
            .catch(() => {});
          await new Promise((r) => setTimeout(r, 200));
        }

        // กันล้ำ: รีเซ็ตสกอลกลับ 0 อีกชั้นก่อนกดชัตเตอร์เสมอ (ไม่ว่าจะ click/hover/flow หรือแค่ path ตรง ๆ อย่าง WO 1.5)
        // + รอ 200ms ให้ layout/paint นิ่งก่อนถ่าย (กัน fixed Topbar/NavDrawer เพี้ยนตำแหน่งใน fullPage screenshot)
        await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
        await new Promise((r) => setTimeout(r, 200));

        const file = `${OUT}/${spec.name}-${device}.png`;
        await page.screenshot({ path: file, fullPage: true });
        const probe = await page.evaluate(() => {
          // เช็ค "เปิดอยู่จริงบนจอ" ด้วย getBoundingClientRect + computed style — **ห้ามใช้ offsetParent**
          // (offsetParent เป็น null เสมอสำหรับ position:fixed ตามสเปก แม้ element จะมองเห็นได้จริง ๆ บนจอ —
          // บทเรียน VR-6.2 ที่ Fable เจอ: sheet ของ AccountTabBar เป็น `fixed inset-0` ⇒ offsetParent เช็คพลาดเสมอ)
          const isVisible = (el: Element | null): boolean => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return false;
            const cs = getComputedStyle(el);
            return cs.visibility !== "hidden" && cs.display !== "none";
          };
          const rectOf = (el: Element | null) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
          };
          const tabbarEl = document.querySelector('[data-testid="acc-tabbar"]');
          const dropdownEl = document.querySelector('[data-testid="acc-dropdown"]');
          return {
            title: document.title,
            h1: document.querySelector("h1")?.textContent?.trim() ?? "",
            // WO 6.1 รอบ 2: เดิมตัดที่ 20,000 ตัว — หน้ายาว (เช่น ผูกบัญชีอัตโนมัติ 32 คีย์) ทำให้ตรวจ
            //   ข้อความท้ายหน้าไม่เจอทั้งที่มีอยู่จริง · textContent เก็บข้อความที่ไม่ได้เรนเดอร์ด้วยจึงใช้ innerText เหมือนเดิม แค่ขยายเพดาน
            all: (document.body.innerText ?? "").slice(0, 200000),
            text: (document.querySelector("main")?.textContent ?? document.body.textContent ?? "").slice(0, 4000),
            overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
            viewportH: window.innerHeight,
            // 🔴 WO 2.2: testid บน SVG (<rect>/<circle>/<text> ของกราฟ/โดนัท) ไม่มี .innerText (HTMLElement เท่านั้น)
            // → fallback .textContent เสมอ กัน TypeError "Cannot read properties of undefined (reading 'trim')"
            // 🔴 WO 8.2: ช่องกรอก (input/select/textarea) เก็บค่าไว้ที่ `.value` ไม่ใช่ข้อความบนหน้า
            //    ถ้าอ่านแต่ innerText จะได้ "" แล้วข้อสอบที่ตรวจ "ค่าที่ตั้งไว้จริง" จะเขียวหลอกไม่ได้—แดงเสมอ
            //    (ก่อนหน้านี้เลี่ยงด้วยการตรวจแต่ข้อความ ⇒ ตรวจค่าในฟอร์มไม่ได้เลย)
            testids: Object.fromEntries(
              [...document.querySelectorAll("[data-testid]")].map((el) => {
                const tag = el.tagName;
                const val =
                  tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA"
                    ? ((el as HTMLInputElement).type === "checkbox"
                        ? (el as HTMLInputElement).checked
                          ? "on"
                          : "off"
                        : ((el as HTMLInputElement).value ?? ""))
                    : ((el as HTMLElement).innerText ?? el.textContent ?? "");
                return [el.getAttribute("data-testid") ?? "", String(val).trim()];
              }),
            ),
            // WO 0.4 shell V2: ตัวเลขโครงสร้างเมนู — อ่านแยกจาก testids ตรง ๆ เพราะต้อง "นับ" ไม่ใช่อ่านข้อความ
            acc: {
              hasTabbar: !!tabbarEl,
              menuCount: document.querySelectorAll('[data-testid^="acc-menu-"]').length,
              breadcrumbText: document.querySelector('[data-testid="acc-breadcrumb"]')?.textContent?.trim() ?? "",
              // ลิงก์ระดับ 1 ที่เปิดอยู่ (dropdown เดสก์ท็อป หรือ sheet มือถือ) — href="#" ต้องมีชิป "เร็ว ๆ นี้" กำกับเสมอ
              badDeadLink: (() => {
                const scopes = [
                  ...document.querySelectorAll('[role="menu"]'),
                  ...document.querySelectorAll(".fixed.inset-0"),
                ];
                for (const scope of scopes) {
                  for (const a of scope.querySelectorAll("a[href]")) {
                    const href = a.getAttribute("href") ?? "";
                    const hasChip = (a.textContent ?? "").includes("เร็ว ๆ นี้");
                    if (href === "#" && !hasChip) return a.textContent?.trim() ?? "(ไม่มีข้อความ)";
                  }
                }
                return null;
              })(),
              dropdownVisible: isVisible(dropdownEl),
              flyoutVisible: isVisible(document.querySelector('[data-testid="acc-flyout"]')),
              sheetL1Visible: isVisible(document.querySelector('[data-testid="acc-sheet-l1"]')),
              sheetL2Visible: isVisible(document.querySelector('[data-testid="acc-sheet-l2"]')),
              sheetL2HasBackArrow: (() => {
                const sheet = document.querySelector('[data-testid="acc-sheet-l2"]');
                if (!sheet) return false;
                return [...sheet.querySelectorAll("button")].some((b) => (b.getAttribute("aria-label") ?? "") === "ย้อนกลับ");
              })(),
              // Fable QC รอบ 2 ข้อ 1: dropdown ต้องอยู่ใต้แถบเมนูพอดี ไม่ทะลุขอบล่างจอ
              tabbarRect: rectOf(tabbarEl),
              dropdownRect: rectOf(dropdownEl),
            },
            // WO 1.3 ฟอร์มเอกสาร V2 — นับแถวรายการ + สถานะเมนูอนุมัติ + ความกว้างจริงของหน้า
            editor: {
              hasForm: !!document.querySelector('[data-testid="doc-editor-v2"]'),
              lineRows: [...document.querySelectorAll("[data-testid]")].filter((el) =>
                /^line-\d+$/.test(el.getAttribute("data-testid") ?? ""),
              ).length,
              lineCards: [...document.querySelectorAll("[data-testid]")].filter((el) =>
                /^line-m-\d+$/.test(el.getAttribute("data-testid") ?? ""),
              ).length,
              approveMenuVisible: isVisible(document.querySelector('[data-testid="approve-menu"]')),
              stickyBarVisible: isVisible(document.querySelector('[data-testid="editor-actions"]')),
              // WO 9.1 รอบ 2 (§13 · g17): มือถือมีแถบปุ่มท้ายของตัวเอง (editor-actions-m) แยกจากเดสก์ท็อป
              // (editor-actions ถูกซ่อนด้วย `hidden md:block` บนมือถือโดยตั้งใจ — ไม่ใช่หาย)
              stickyBarVisibleM: isVisible(document.querySelector('[data-testid="editor-actions-m"]')),
              approveBtnMVisible: isVisible(document.querySelector('[data-testid="btn-approve-m"]')),
              scrollWidth: document.documentElement.scrollWidth,
              // ตารางรายการต้อง "พอดีการ์ด" — scrollWidth ≤ clientWidth แปลว่าไม่มีคอลัมน์ไหนถูกตัด
              tableFits: (() => {
                const el = document.querySelector('[data-testid="line-table-wrap"]') as HTMLElement | null;
                if (!el) return null;
                return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
              })(),
              // ชื่อผู้ติดต่ออยู่ใน value ของ input (ไม่ใช่ text) — ไม้บรรทัดต้องอ่านจากตรงนี้
              contactName: (document.querySelector('[data-testid="contact-picker"] input') as HTMLInputElement | null)?.value ?? "",
              // วันที่ต้องอ่านเป็นไทย ค.ศ. ไม่ใช่รูปแบบเบราว์เซอร์ (09/30/2026)
              issueDateText: (document.querySelector('[data-testid="fld-issue"]') as HTMLInputElement | null)?.value ?? "",
              // โหมดนักบัญชี = ต้องมีคอลัมน์ บัญชี + หัก ณ ที่จ่าย และช่อง ประเภทราคา
              hasPriceMode: !!document.querySelector('[data-testid="fld-pricemode"]'),
              hasAccountCol: !!document.querySelector('[data-testid="line-0-account"]'),
              hasWhtCol: !!document.querySelector('[data-testid="line-0-wht-type"]'),
              // ไม่มีอะไรถูกแถบปุ่มท้ายทับ: ก้นบล็อกแท็กต้องอยู่เหนือขอบบนของแถบ (หลังเลื่อนสุดหน้า)
              tagsBottom: (() => {
                const el = document.querySelector('[data-testid="fld-tags"]');
                return el ? el.getBoundingClientRect().bottom : null;
              })(),
              barTop: (() => {
                const el = document.querySelector('[data-testid="editor-actions"]');
                return el ? el.getBoundingClientRect().top : null;
              })(),
            },
            // WO 1.4 ส่วน D/F — โครงของบล็อก "รับชำระเงิน" ตาม g2
            pay: {
              hasSection: !!document.querySelector('[data-testid="pay-section"]'),
              hasHeadCard: !!document.querySelector('[data-testid="pay-head"]'),
              hasDepositSection: !!document.querySelector('[data-testid="deposit-section"]'),
              advancedOn:
                document.querySelector('[data-testid="pay-mode-advanced"]')?.getAttribute("aria-pressed") === "true",
              boxes: document.querySelectorAll('[data-testid^="pay-box-"]').length,
              whtOn2:
                document.querySelector('[data-testid="pay-wht-toggle-2"]')?.getAttribute("aria-checked") === "true",
              certHint: !!document.querySelector('[data-testid="pay-cert-hint-2"]'),
              slideOverVisible: isVisible(document.querySelector('[data-testid="payment-slideover"]')),
              hasRecordButton: !!document.querySelector('[data-testid="btn-record-payments"]'),
              // ป้ายช่องเงินของกล่องที่เปิดถูกหัก ณ ที่จ่าย ต้องเปลี่ยนเป็น "จำนวนเงินรับจริง" ตาม g2
              amountLabel2:
                document.querySelector('[data-testid="pay-amount-2"]')?.closest("label")?.textContent?.trim() ?? "",
              amount1:
                (document.querySelector('[data-testid="pay-amount-1"]') as HTMLInputElement | null)?.value ?? "",
              amount2:
                (document.querySelector('[data-testid="pay-amount-2"]') as HTMLInputElement | null)?.value ?? "",
              whtAmount2:
                (document.querySelector('[data-testid="pay-wht-amount-2"]') as HTMLInputElement | null)?.value ?? "",
            },
            // WO 1.7 — เอกสารกลุ่ม (BN/CP · §5.2 K): แถบ bulk · ฟอร์มเลือกใบลูก · ตาราง "เอกสารในกลุ่ม"
            group: {
              bulkBarText: document.querySelector('[data-testid="list-docs-bulk-bar"]')?.textContent?.trim() ?? "",
              bulkActionText: document.querySelector('[data-testid="list-docs-bulk-action-0"]')?.textContent?.trim() ?? "",
              bulkActionDisabled: (() => {
                const el = document.querySelector('[data-testid="list-docs-bulk-action-0"]');
                if (!el) return null;
                return el.tagName === "BUTTON" ? (el as HTMLButtonElement).disabled : false;
              })(),
              hasEditor: !!document.querySelector('[data-testid="group-editor"]'),
              // เดสก์ท็อป = แถวตาราง (child-row-…) · มือถือ = การ์ด (child-card-…) — นับเฉพาะที่มองเห็นจริง
              childRows: [...document.querySelectorAll('[data-testid^="child-row-"], [data-testid^="child-card-"]')].filter(isVisible).length,
              // แถวที่ "ติ๊กได้จริง" กับ "ถูกล็อก (อยู่ในใบวางบิลอื่นแล้ว)" — fixture จงใจมีทั้ง 2 แบบอย่างละ 3
              childEligible: [...document.querySelectorAll('[data-eligible="1"]')].filter(isVisible).length,
              childBlocked: [...document.querySelectorAll('[data-eligible="0"]')].filter(isVisible).length,
              childSelected: [...document.querySelectorAll('[data-testid^="child-row-"][data-selected="1"], [data-testid^="child-card-"][data-selected="1"]')].filter(isVisible).length,
              tableRows: document.querySelectorAll('[data-testid="group-table"] tbody tr').length,
              summary: document.querySelector('[data-testid="group-summary"]')?.textContent?.trim() ?? "",
              summaryM: document.querySelector('[data-testid="group-summary-m"]')?.textContent?.trim() ?? "",
              selectedCount: document.querySelector('[data-testid="group-selected-count"]')?.textContent?.trim() ?? "",
              total: document.querySelector('[data-testid="group-total"]')?.textContent?.trim() ?? "",
              hasChildrenTable: !!document.querySelector('[data-testid="group-children"]'),
              groupChildCount: document.querySelectorAll('[data-testid^="group-child-"]').length,
              childrenCountLabel: document.querySelector('[data-testid="group-children-count"]')?.textContent?.trim() ?? "",
              childrenOutstanding: document.querySelector('[data-testid="group-children-outstanding"]')?.textContent?.trim() ?? "",
              primaryAction: document.querySelector('[data-testid="btn-primary-action"]')?.textContent?.trim() ?? "",
            },
            // WO 1.6 — wizard เอกสารปรับปรุงหนี้ (CN/DN/CNR/DNR/RPR · §5.2 J · g3)
            // 🔴 ตาราง (เดสก์ท็อป [data-testid^="ref-row-"]) กับการ์ด (มือถือ [data-testid^="ref-card-"]) เป็นคนละ
            //    element กัน (breakpoint คนละตัวซ่อน/โชว์) — อ่านค่าต้องกรอง "ที่มองเห็นอยู่จริง" เท่านั้น ไม่งั้นตัวที่ถูก
            //    `display:none` (ของอีก breakpoint) จะมาปนแล้วนับซ้ำ/อ่านค่าจาก element ที่ผู้ใช้มองไม่เห็น
            wizard: {
              hasStep1: !!document.querySelector('[data-testid="adjust-wizard-step1"]'),
              rowCount: [...document.querySelectorAll('[data-testid^="ref-row-"], [data-testid^="ref-card-"]')].filter(
                isVisible,
              ).length,
              selectedRowTestId:
                [...document.querySelectorAll('[data-testid^="ref-row-"][data-selected="1"], [data-testid^="ref-card-"][data-selected="1"]')]
                  .find(isVisible)
                  ?.getAttribute("data-testid") ?? "",
              btnNextDisabled: (() => {
                const el = document.querySelector('[data-testid="btn-next"]');
                return el ? el.tagName === "BUTTON" && (el as HTMLButtonElement).disabled : null;
              })(),
              hasCapLine: !!document.querySelector('[data-testid="cap-line"]'),
              hasReasonSelect: !!document.querySelector('[data-testid="reason-select"]'),
              hasRefChip: !!document.querySelector('[data-testid="ref-chip"]'),
              hasWizardStep: !!document.querySelector('[data-testid="wizard-step"]'),
            },
            // WO 1.9 — เอกสารประจำ (รายการ/ฟอร์ม) + ศูนย์แจ้งเตือน
            recurring: {
              hasTable: !!document.querySelector('[data-testid="recurring-table"]'),
              ruleRows: [...document.querySelectorAll('[data-testid^="rec-row-"]')].filter(isVisible).length,
              statusLabels: [...document.querySelectorAll('[data-testid^="rec-status-"]')].map((el) => el.textContent?.trim() ?? ""),
              nextRuns: [...document.querySelectorAll('[data-testid^="rec-next-"]')].map((el) => el.textContent?.trim() ?? ""),
              hasForm: !!document.querySelector('[data-testid="recurring-form"]'),
              hasScheduleCard: !!document.querySelector('[data-testid="card-schedule"]'),
              hasLineTable: !!document.querySelector('[data-testid="card-lines"]'),
              // ฟอร์มเอกสารประจำต้อง **ไม่มี** ช่องวันที่ออก/ครบกำหนดของเอกสาร (นั่นคือของ DocEditorV2)
              hasIssueDateField: !!document.querySelector('[data-testid="fld-issue"]'),
              nextPreview: document.querySelector('[data-testid="rec-next-preview"]')?.textContent?.trim() ?? "",
              frequency: (document.querySelector('[data-testid="rec-frequency"]') as HTMLSelectElement | null)?.value ?? "",
              ruleName: (document.querySelector('[data-testid="rec-name"]') as HTMLInputElement | null)?.value ?? "",
              // ศูนย์แจ้งเตือน: นับแถวจากป้ายหัวข้อที่ WO 1.9 เขียน
              notiRows: ["ครบกำหนดพรุ่งนี้", "พ้นกำหนดชำระแล้ว", "เช็คถึงกำหนด"].filter((t) =>
                (document.body.innerText ?? "").includes(t),
              ).length,
            },
            // WO 2.2 — หน้าหลัก V2 (§4): กราฟ/โดนัท/เมนูสร้างเอกสาร/เช็กลิสต์/จานสี
            dash: {
              hasHome: !!document.querySelector('[data-testid="dash-home"]'),
              barRevenueCount: document.querySelectorAll('[data-testid^="bar-revenue-"]').length,
              createMenuVisible:
                isVisible(document.querySelector('[data-testid="create-doc-menu"]')) ||
                isVisible(document.querySelector('[data-testid="create-doc-menu-m"]')),
              checklistVisible: isVisible(document.querySelector('[data-testid="dash-checklist"]')),
              pendingRowCount: document.querySelectorAll('[data-testid^="pending-row-"]').length,
              pinnedFinanceCount: document.querySelectorAll('[data-testid^="pinned-finance-card-"]').length,
              pinnedLedgerCount: document.querySelectorAll('[data-testid^="pinned-ledger-card-"]').length,
              donutCenter: document.querySelector('[data-testid="donut-center"]')?.textContent?.trim() ?? "",
              // ผลรวมแถบอายุหนี้ (อ่านจากข้อความ "฿n,nnn" ท้ายแต่ละแถว) — เทียบกับยอดค้างรับ/ค้างจ่ายจริง
              agingSum: [...document.querySelectorAll('[data-testid^="aging-"]')].reduce((sum, el) => {
                const matches = (el.textContent ?? "").match(/฿[\d,]+(\.\d+)?/g) ?? [];
                const last = matches[matches.length - 1] ?? "";
                return sum + (Number(last.replace(/[฿,]/g, "")) || 0);
              }, 0),
              // จานสี: ทุก fill/stroke ของ SVG ในหน้าหลักต้องอยู่ในโทเคนที่อนุญาต (accent/เทา/danger/none) เท่านั้น
              paletteViolations: (() => {
                const PALETTE = new Set([
                  "#1d4ed8", "#0a0a0a", "#404040", "#737373", "#a3a3a3", "#d4d4d4", "#e5e5e5", "#b91c1c", "#ffffff",
                  "none", "transparent", "currentcolor",
                ]);
                const root = document.querySelector('[data-testid="dash-home"]');
                if (!root) return ["(ไม่พบ dash-home)"];
                const bad: string[] = [];
                root.querySelectorAll("svg *").forEach((el) => {
                  for (const attr of ["fill", "stroke"]) {
                    const v = (el.getAttribute(attr) ?? "").toLowerCase().trim();
                    if (!v || PALETTE.has(v)) continue;
                    bad.push(`${el.tagName}[${attr}=${v}]`);
                  }
                });
                return bad;
              })(),
            },
          };
        });
        line.push(`${device} HTTP ${status} · ${w}px · ล้นแนวนอน ${probe.overflow}px${navOk ? "" : " · nav timeout"}`);

        // กันถ่ายหน้า login/404 มาแล้วนึกว่าผ่าน: ต้อง HTTP 200 + เจอข้อความที่ประกาศไว้ครบ
        for (const want of spec.expect ?? []) {
          const ok = status === 200 && probe.all.includes(want);
          if (!ok) failures++;
          console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] HTTP ${status} · เจอ "${want}" บนหน้า${ok ? "" : ` — title="${probe.title}" h1="${probe.h1}"`}`);
        }
        // 🔴 10.1 WO 6.1: ต้อง "ไม่เจอ" คีย์ดิบ — กันป้ายไทยแค่โผล่เพิ่มข้าง ๆ คีย์เดิมที่ยังไม่ถูกแทนที่จริง
        for (const unwanted of spec.expectAbsent ?? []) {
          const ok = status === 200 && !probe.all.includes(unwanted);
          if (!ok) failures++;
          console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] HTTP ${status} · ต้องไม่เจอ "${unwanted}" บนหน้า${ok ? "" : ` — title="${probe.title}" h1="${probe.h1}"`}`);
        }
        if (ASSERT) {
          const want = ASSERT_MAP[WO]?.[spec.name] ?? {};
          for (const [tid, expected] of Object.entries(want)) {
            const got = probe.testids[tid];
            const ok = String(got ?? "").includes(String(expected));
            if (!ok) failures++;
            console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] data-testid="${tid}" = ${JSON.stringify(got)} (คาด ${JSON.stringify(expected)})`);
          }
        }

        // WO 1.3 ฟอร์มเอกสาร V2 — โครงสร้างที่ต้องตรง g1 / g1-menu / g17
        if (ASSERT && WO === "1.3") {
          const want = spec.name === "invoice-form-new" ? "สร้างใบแจ้งหนี้" : "แก้ไขใบแจ้งหนี้";
          const checks13: [boolean, string][] = [
            [probe.editor.hasForm, `มีฟอร์ม [data-testid="doc-editor-v2"] บนหน้า`],
            [probe.h1.includes(want), `h1 มีคำว่า "${want}" (เจอ "${probe.h1}")`],
            // WO 9.1 รอบ 2: มือถือมีแถบปุ่มท้ายแยกของตัวเอง (editor-actions-m) — เดสก์ท็อปยังเป็น editor-actions เดิม
            device === "desktop"
              ? [probe.editor.stickyBarVisible, `แถบปุ่มท้าย [data-testid="editor-actions"] เห็นอยู่บนจอ (§5.2 I)`]
              : [probe.editor.stickyBarVisibleM, `แถบปุ่มท้ายมือถือ [data-testid="editor-actions-m"] เห็นอยู่บนจอ (g17 §13)`],
            [
              probe.editor.scrollWidth <= w,
              `ไม่ล้นแนวนอน: scrollWidth ${probe.editor.scrollWidth} ≤ ${w} (g17 มือถือ 390)`,
            ],
          ];
          const n = device === "desktop" ? probe.editor.lineRows : probe.editor.lineCards;
          if (spec.name !== "invoice-form-new") {
            // ฟอร์มเปล่ามี 1 บรรทัดว่าง — เฉพาะ fixture เท่านั้นที่ต้องได้ 3 บรรทัดตาม g1
            checks13.push([n === 3, `รายการ 3 บรรทัดตาม g1 (เจอ ${n} — ${device === "desktop" ? "แถวตาราง" : "การ์ดมือถือ"})`]);
            checks13.push([
              probe.editor.contactName.includes("คุณณัฐพล รุ่งเรือง"),
              `ช่องผู้ติดต่อมีชื่อ "คุณณัฐพล รุ่งเรือง" (input.value = "${probe.editor.contactName}")`,
            ]);
            checks13.push([
              /[ก-๙]/.test(probe.editor.issueDateText),
              `วันที่ออกอ่านเป็นไทย ไม่ใช่รูปแบบเบราว์เซอร์ (เจอ "${probe.editor.issueDateText}")`,
            ]);
          } else {
            checks13.push([n === 1, `ฟอร์มเปล่าเริ่มด้วยบรรทัดว่าง 1 บรรทัด (เจอ ${n})`]);
          }
          // Fable QC ภาพจริง 3 ก.ย. ข้อ 1: ตารางรายการเคยถูกตัด (VAT/ก่อนภาษี/🗑 หาย) — ต้องพอดีการ์ดเสมอ
          if (device === "desktop") {
            const tf = probe.editor.tableFits;
            checks13.push([
              !!tf && tf.scrollWidth <= tf.clientWidth + 1,
              `ตารางรายการพอดีการ์ด: scrollWidth ${tf?.scrollWidth ?? "?"} ≤ clientWidth ${tf?.clientWidth ?? "?"}`,
            ]);
          }
          // ข้อ 5: แถบปุ่มท้ายต้องไม่ทับบล็อกแท็ก (มีที่ว่างให้เลื่อนพ้นเสมอ)
          if (probe.editor.tagsBottom !== null && probe.editor.barTop !== null) {
            checks13.push([
              probe.editor.tagsBottom <= probe.editor.barTop + 1,
              `แถบปุ่มท้ายไม่ทับแถว "แท็ก" (ก้นแท็ก ${probe.editor.tagsBottom.toFixed(0)} ≤ หัวแถบ ${probe.editor.barTop.toFixed(0)})`,
            ]);
          }
          // ข้อ 2/7: โหมดเริ่มต้น = นักบัญชี (คอลัมน์ครบตาม g1) · หน้า *-easy = โหมดง่าย (ซ่อน 3 อย่าง)
          if (spec.name === "invoice-form-easy") {
            // 🔴 ข้อสอบเชิงลบต้องมี positive control: ถ้าหน้าไม่โหลด "ไม่เจอช่อง" จะผ่านหลอก ๆ
            //    ⇒ ผูกกับ hasForm เสมอ (ฟอร์มต้องขึ้นจริงก่อน ค่อยพูดได้ว่า "ซ่อนแล้ว")
            const f = probe.editor.hasForm;
            checks13.push([f && !probe.editor.hasPriceMode, `โหมดง่าย: ฟอร์มขึ้นจริง + ซ่อนช่อง "ประเภทราคา"`]);
            checks13.push([f && !probe.editor.hasAccountCol, `โหมดง่าย: ฟอร์มขึ้นจริง + ซ่อนคอลัมน์ "บัญชี"`]);
            checks13.push([f && !probe.editor.hasWhtCol, `โหมดง่าย: ฟอร์มขึ้นจริง + ซ่อนคอลัมน์ "หัก ณ ที่จ่าย"`]);
          } else {
            checks13.push([probe.editor.hasPriceMode, `โหมดนักบัญชี (ค่าเริ่มต้น): มีช่อง "ประเภทราคา" (g1)`]);
            if (spec.name !== "invoice-form-new" || device === "desktop") {
              checks13.push([probe.editor.hasAccountCol, `โหมดนักบัญชี: มีคอลัมน์ "บัญชี" (g1)`]);
              checks13.push([probe.editor.hasWhtCol, `โหมดนักบัญชี: มีคอลัมน์ "หัก ณ ที่จ่าย" (g1)`]);
            }
          }
          if (spec.name === "invoice-form-menu") {
            checks13.push([probe.editor.approveMenuVisible, `กด "อนุมัติใบแจ้งหนี้ ▾" แล้วเมนู [data-testid="approve-menu"] ต้องเปิด (g1-invoice-form-menu.png)`]);
            for (const label of ["อนุมัติและพิมพ์", "อนุมัติและรับชำระ"]) {
              checks13.push([probe.all.includes(label), `เมนูอนุมัติมีตัวเลือก "${label}"`]);
            }
            // ACCOUNT-FIX A2 — "อนุมัติและส่งอีเมล" ถูกเอาออก (ยังไม่มีระบบส่งเอกสารทางอีเมล)
            checks13.push([!probe.all.includes("อนุมัติและส่งอีเมล"), `เมนูอนุมัติไม่มีตัวเลือก "อนุมัติและส่งอีเมล"`]);
          }
          for (const [ok, label] of checks13) {
            if (!ok) failures++;
            console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 1.4 ส่วน D/F — โครงต้องตรง g2 (ไล่ทีละองค์ประกอบ) + ตัวเลขที่ผู้ใช้เห็นจริง
        if (ASSERT && WO === "1.4") {
          const c: [boolean, string][] = [];
          if (spec.name === "receipt-payment") {
            c.push([probe.editor.hasForm, `ฟอร์มใบเสร็จขึ้นจริง (positive control ของด่านที่เหลือ)`]);
            c.push([probe.pay.hasHeadCard, `การ์ดหัว g2: เลขที่เอกสาร · ผู้ติดต่อ · อ้างอิงใบแจ้งหนี้ · ยอด`]);
            c.push([probe.all.includes(`อ้างอิงใบแจ้งหนี้`), `การ์ดหัวมีป้าย "อ้างอิงใบแจ้งหนี้"`]);
            c.push([probe.all.includes(fx14.invoiceNo), `การ์ดหัวโชว์เลขใบแจ้งหนี้ต้นทาง ${fx14.invoiceNo}`]);
            c.push([probe.pay.hasSection, `มีบล็อก "รับชำระเงิน" [data-testid="pay-section"]`]);
            c.push([probe.pay.hasDepositSection, `มีการ์ด "เงินมัดจำ" (ส่วน D) พร้อมปุ่ม "+ เลือกเงินมัดจำ"`]);
            c.push([probe.all.includes("+ เลือกเงินมัดจำ"), `ปุ่ม "+ เลือกเงินมัดจำ" อยู่บนหน้า (§5.2 D)`]);
            c.push([probe.pay.advancedOn, `สลับเป็นโหมด "ขั้นสูง" แล้วปุ่มถูกกดค้าง (aria-pressed)`]);
            c.push([probe.pay.boxes === 2, `มีกล่องการรับชำระ 2 ครั้งตาม g2 (เจอ ${probe.pay.boxes})`]);
            c.push([probe.pay.whtOn2, `ครั้งที่ 2 เปิด "ถูกหัก ณ ที่จ่าย"`]);
            c.push([probe.pay.amountLabel2.includes("จำนวนเงินรับจริง"), `เปิดถูกหัก ณ ที่จ่ายแล้วป้ายช่องเงินเป็น "จำนวนเงินรับจริง" (g2) — เจอ "${probe.pay.amountLabel2}"`]);
            c.push([probe.pay.amount1 === "14,900.00", `ครั้งที่ 1 จำนวนเงิน 14,900.00 (เจอ "${probe.pay.amount1}")`]);
            c.push([probe.pay.amount2 === "9,301.87", `ครั้งที่ 2 จำนวนเงินรับจริง 9,301.87 (เจอ "${probe.pay.amount2}")`]);
            c.push([probe.pay.whtAmount2 === "698.13", `ครั้งที่ 2 จำนวนภาษี 698.13 (เจอ "${probe.pay.whtAmount2}")`]);
            c.push([probe.pay.certHint, `มีแถบ "สร้างเอกสารหัก ณ ที่จ่าย … ให้อัตโนมัติ" ใต้กล่องครั้งที่ 2 (g2)`]);
            c.push([probe.all.includes("ยอดคงค้างหลังชำระ"), `มีป้าย "ยอดคงค้างหลังชำระ"`]);
            c.push([probe.all.includes("เพิ่มการรับชำระ"), `มีปุ่ม "+ เพิ่มการรับชำระ"`]);
            c.push([probe.editor.scrollWidth <= w, `ไม่ล้นแนวนอน: scrollWidth ${probe.editor.scrollWidth} ≤ ${w}`]);
            c.push([
              !!tailClear && tailClear.tailBottom <= tailClear.barTop,
              `แถบปุ่มท้ายไม่ทับเนื้อหา: ก้นการ์ด "แนบไฟล์" ${tailClear?.tailBottom} ≤ ขอบบนแถบ ${tailClear?.barTop} (เลื่อนสุดหน้า)`,
            ]);
          }
          if (spec.name === "invoice-detail-payment") {
            c.push([probe.pay.slideOverVisible, `กด "รับชำระ" แล้วแผง SlideOver ต้องเปิดอยู่จริงบนจอ`]);
            c.push([probe.pay.hasSection, `ในแผงมีบล็อกรับชำระตัวเดียวกับฟอร์มใบเสร็จ (g2)`]);
            c.push([probe.pay.hasRecordButton, `แผงมีปุ่ม "บันทึกการชำระ" [data-testid="btn-record-payments"]`]);
            c.push([probe.editor.scrollWidth <= w, `ไม่ล้นแนวนอน: scrollWidth ${probe.editor.scrollWidth} ≤ ${w}`]);
          }
          for (const [okc, label] of c) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 1.5 หน้าเอกสาร V2 — มือถือ (f14) ต้องไม่ล้นแนวนอนบนความกว้าง 390
        if (ASSERT && WO === "1.5" && device === "mobile") {
          const ok15 = probe.overflow === 0;
          if (!ok15) failures++;
          console.log(`  ${ok15 ? "✅" : "❌"} [${spec.name}/${device}] ไม่ล้นแนวนอน: scrollWidth เกิน ${probe.overflow}px (ต้อง 0)`);
        }

        // WO 1.6 — wizard เอกสารปรับปรุงหนี้ (§5.2 J) เทียบ g3-creditnote-wizard.png
        if (ASSERT && WO === "1.6") {
          const c16: [boolean, string][] = [];
          if (spec.name === "cn-wizard-step1") {
            c16.push([probe.wizard.hasStep1, `ขั้น ① ขึ้นจริง [data-testid="adjust-wizard-step1"]`]);
            c16.push([probe.wizard.hasWizardStep, `มีสเต็ปเปอร์ [data-testid="wizard-step"]`]);
            c16.push([probe.wizard.rowCount >= 1, `ตารางมีแถวอย่างน้อย 1 แถว (เจอ ${probe.wizard.rowCount})`]);
            c16.push([
              // เดสก์ท็อป = ref-row-… (ตาราง) · มือถือ = ref-card-… (การ์ด) — ตัวที่มองเห็นอยู่ต้องถูกเลือกไว้เท่านั้น
              probe.wizard.selectedRowTestId === `ref-row-${E.fixtures.invSimilanViewDocNo}` ||
                probe.wizard.selectedRowTestId === `ref-card-${E.fixtures.invSimilanViewDocNo}`,
              `หลังคลิกแล้วแถว/การ์ด IV ${E.fixtures.invSimilanViewDocNo} ถูกไฮไลต์เลือกไว้ (data-selected="1") — เจอ "${probe.wizard.selectedRowTestId}"`,
            ]);
            c16.push([probe.wizard.btnNextDisabled === false, `ปุ่ม "ถัดไป" เปิดใช้งานหลังเลือกแถว (btn-next ไม่ disabled)`]);
            if (device === "mobile") c16.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          if (spec.name === "cn-wizard-step2") {
            c16.push([probe.editor.hasForm, `ขั้น ② เป็นฟอร์มเดียวกับ DocEditorV2 [data-testid="doc-editor-v2"]`]);
            c16.push([probe.wizard.hasWizardStep, `มีสเต็ปเปอร์ [data-testid="wizard-step"] (① เลือกเอกสาร ✓ · ② current)`]);
            c16.push([probe.wizard.hasRefChip, `มี chip อ้างอิงเอกสารเดิม [data-testid="ref-chip"]`]);
            c16.push([probe.wizard.hasCapLine, `มีบรรทัดเพดาน [data-testid="cap-line"]`]);
            c16.push([probe.testids["cap-line"]?.includes("62,250.00") ?? false, `cap-line มีข้อความ "62,250.00" (เจอ "${probe.testids["cap-line"]}")`]);
            c16.push([probe.wizard.hasReasonSelect, `มีช่องเลือกเหตุผล [data-testid="reason-select"]`]);
            if (device === "mobile") c16.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          for (const [okc, label] of c16) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 1.7 — ใบวางบิลรวม/ใบรวมจ่าย (§5.2 K) เทียบ f3-invoice-list-menu.png + ตัวเลขจริงจาก fixture
        if (ASSERT && WO === "1.7") {
          const money = (satang: number) => "฿" + (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
          const c17: [boolean, string][] = [];
          if (spec.name === "invoice-list-bulk") {
            c17.push([probe.group.bulkBarText.includes("เลือก 2 รายการ"), `แถบ bulk ขึ้นข้อความ "เลือก 2 รายการ" (เจอ "${probe.group.bulkBarText}")`]);
            c17.push([probe.group.bulkActionText.includes("ออกใบวางบิลรวม"), `ปุ่มแรกของแถบ bulk = "ออกใบวางบิลรวม" (เจอ "${probe.group.bulkActionText}")`]);
            c17.push([probe.group.bulkActionDisabled === false, `เลือกใบของลูกค้ารายเดียวกันที่ยังค้างชำระ → ปุ่มใช้งานได้จริง (ไม่ใช่ปุ่มจาง)`]);
          }
          if (spec.name === "bn-new") {
            // fixture จงใจสร้าง IV 6 ใบของลูกค้ารายเดียว: 3 ใบว่าง (ติ๊กได้) + 3 ใบที่อยู่ในใบวางบิลแล้ว (ล็อกไว้
            // พร้อมเหตุผล) ⇒ ไม้บรรทัดต้องวัด "ติ๊กได้ 3 / ล็อก 3" ไม่ใช่ "ตารางมี 3 แถว"
            c17.push([probe.group.hasEditor, `ฟอร์มกลุ่มขึ้นจริง [data-testid="group-editor"] (positive control ของด่านที่เหลือ)`]);
            c17.push([probe.group.childEligible === 3, `ใบที่ติ๊กได้ 3 ใบ (เจอ ${probe.group.childEligible})`]);
            c17.push([probe.group.childBlocked === 3, `ใบที่อยู่ในใบวางบิลอื่นแล้วถูกล็อก 3 ใบ (เจอ ${probe.group.childBlocked})`]);
            c17.push([probe.group.childSelected === 3, `ติ๊กไว้ครบ 3 ใบจากปุ่ม bulk (เจอ ${probe.group.childSelected})`]);
            c17.push([probe.group.selectedCount === "3", `บรรทัดสรุปบอก "เลือก 3 รายการ" (เจอ "${probe.group.selectedCount}")`]);
            c17.push([
              probe.group.total.includes(money(fx17.freeSum)),
              `"รวมยอดที่เลือก" = ผลรวมยอดค้างจริงของ 3 ใบ ${money(fx17.freeSum)} (เจอ "${probe.group.total}")`,
            ]);
            // แถบปุ่มท้าย: สรุปอยู่ซ้ายปุ่มบนเดสก์ท็อป · เป็นบรรทัดเหนือปุ่มบนมือถือ
            const bar = device === "desktop" ? probe.group.summary : probe.group.summaryM;
            c17.push([bar.includes("เลือก 3 รายการ") && bar.includes(money(fx17.freeSum)), `แถบปุ่มท้ายสรุป "เลือก 3 รายการ · รวม ${money(fx17.freeSum)}" (เจอ "${bar}")`]);
            if (device === "mobile") c17.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          if (spec.name === "bn-detail") {
            c17.push([probe.group.hasChildrenTable, `หน้าเอกสารแสดงตาราง "เอกสารในกลุ่ม" [data-testid="group-children"]`]);
            c17.push([probe.group.tableRows === 3, `[data-testid="group-table"] มี 3 แถว = ใบแจ้งหนี้ลูก 3 ใบ (เจอ ${probe.group.tableRows})`]);
            c17.push([probe.h1 === fx17.bnDocNo, `h1 = เลขที่ใบวางบิล ${fx17.bnDocNo} (เจอ "${probe.h1}")`]);
            c17.push([probe.group.childrenCountLabel === "3", `หัวตารางบอกจำนวน 3 ใบ (เจอ "${probe.group.childrenCountLabel}")`]);
            c17.push([
              probe.group.childrenOutstanding.includes(money(fx17.groupSum)),
              `ยอดค้างรวมของกลุ่ม = ${money(fx17.groupSum)} (เจอ "${probe.group.childrenOutstanding}")`,
            ]);
            c17.push([
              (probe.testids["doc-grand"] ?? "").includes(money(fx17.groupSum)),
              `ยอดสุทธิบนหัวเอกสาร = ${money(fx17.groupSum)} (เจอ "${probe.testids["doc-grand"]}")`,
            ]);
            c17.push([probe.group.primaryAction.includes("รับชำระ"), `ปุ่มดำหลัก = "รับชำระ" (เจอ "${probe.group.primaryAction}")`]);
            if (device === "mobile") c17.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          for (const [okc, label] of c17) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 1.8 — ตัวช่วยนำเข้า CSV (§8.5): ไฟล์ 20 แถว (18 ok + 2 err) → ตัวนับตรงเฉลย + เหตุผล error เห็นบนจอ
        if (ASSERT && WO === "1.8") {
          const c18: [boolean, string][] = [];
          if (spec.name === "import-documents-preview") {
            c18.push([(probe.testids["import-count-ok"] ?? "").includes("18"), `ตัวนับ "พร้อมนำเข้า" = 18 (เจอ "${probe.testids["import-count-ok"]}")`]);
            c18.push([(probe.testids["import-count-warn"] ?? "").includes("0"), `ตัวนับ "เตือน" = 0 (เจอ "${probe.testids["import-count-warn"]}")`]);
            c18.push([(probe.testids["import-count-err"] ?? "").includes("2"), `ตัวนับ "ผิดพลาด" = 2 (เจอ "${probe.testids["import-count-err"]}")`]);
            c18.push([probe.all.includes("วันที่ผิดรูปแบบ"), `เหตุผล error "วันที่ผิดรูปแบบ" ขึ้นบนจอจริง (ไม่ใช่แค่ในผลลัพธ์ preview ที่ไม่โชว์)`]);
            c18.push([probe.all.includes("ยอดติดลบ"), `เหตุผล error "ยอดติดลบ" ขึ้นบนจอจริง`]);
            if (device === "mobile") c18.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          if (spec.name === "import-documents-result") {
            c18.push([(probe.testids["import-result"] ?? "").includes("สร้างใหม่ 18 รายการ"), `สรุปผล "สร้างใหม่ 18 รายการ" (เจอ "${probe.testids["import-result"]}")`]);
            if (device === "mobile") c18.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          }
          for (const [okc, label] of c18) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 1.9 — เอกสารประจำ (§0.3 ข้อ 7) + ศูนย์แจ้งเตือน (§0.3 ข้อ 4)
        if (ASSERT && WO === "1.9") {
          const c19: [boolean, string][] = [];
          if (spec.name === "recurring-list") {
            c19.push([probe.recurring.hasTable, "มีตารางเอกสารประจำจริง (ไม่ใช่ empty state)"]);
            c19.push([probe.recurring.ruleRows === 2, `ตารางมีกฎ 2 แถว (เจอ ${probe.recurring.ruleRows})`]);
            c19.push([
              probe.recurring.statusLabels.every((t: string) => t === "ทำงานอยู่"),
              `สถานะทุกแถวเป็นไทย "ทำงานอยู่" (เจอ ${JSON.stringify(probe.recurring.statusLabels)})`,
            ]);
            c19.push([
              probe.recurring.nextRuns.every((t: string) => /^\d{1,2} [ก-๙.]+ \d{4}$/.test(t)),
              `คอลัมน์ "รอบถัดไป" เป็นวันที่ไทย ค.ศ. (เจอ ${JSON.stringify(probe.recurring.nextRuns)})`,
            ]);
            c19.push([!probe.all.includes("MONTHLY") && !probe.all.includes("WEEKLY"), "ไม่มีชื่อ enum ดิบโผล่บนจอ"]);
          }
          if (spec.name === "recurring-form") {
            c19.push([probe.recurring.hasForm, "เปิดฟอร์มเอกสารประจำได้จริง"]);
            c19.push([probe.recurring.hasScheduleCard, 'มีการ์ด "ตารางเวลา"']);
            c19.push([probe.recurring.hasLineTable, 'มีการ์ด "รายการในแม่แบบ" (ตารางตัวเดียวกับฟอร์มเอกสาร)']);
            c19.push([!probe.recurring.hasIssueDateField, "ฟอร์มไม่มีช่องวันที่ออกเอกสาร (แม่แบบไม่มีวันที่ — ตามสเปค WO)"]);
            c19.push([
              probe.recurring.nextPreview.includes("รอบถัดไป"),
              `แสดง "รอบถัดไป" ให้ผู้ใช้เห็น (เจอ "${probe.recurring.nextPreview}")`,
            ]);
            c19.push([
              probe.recurring.ruleName.includes("ค่าเช่าสำนักงาน"),
              `ชื่อกฎถูกเติมกลับเข้าฟอร์ม (เจอ "${probe.recurring.ruleName}")`,
            ]);
            c19.push([probe.recurring.frequency === "MONTHLY", `ความถี่ที่เลือกไว้ถูกเติมกลับ (เจอ "${probe.recurring.frequency}")`]);
          }
          if (spec.name === "notifications") {
            c19.push([probe.recurring.notiRows === 3, `ศูนย์แจ้งเตือนแสดงแถวเตือนครบ 3 ชนิด (เจอ ${probe.recurring.notiRows})`]);
          }
          if (device === "mobile") c19.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
          for (const [okc, label] of c19) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 2.2 — หน้าหลัก V2 (§4) เทียบ f1/f2/f11 + ตัวเลขจริงจาก dashboardSnapshot (เฉลยเดียวกับ WO 2.1)
        if (ASSERT && WO === "2.2") {
          const c22: [boolean, string][] = [];
          if (spec.name === "hub") {
            c22.push([probe.dash.hasHome, `หน้าหลัก V2 ขึ้นจริง [data-testid="dash-home"] (positive control ของด่านที่เหลือ)`]);
            c22.push([probe.dash.barRevenueCount === 12, `กราฟมีแท่งรายได้ครบ 12 เดือน (เจอ ${probe.dash.barRevenueCount})`]);
            // 🔴 ห้ามเช็คด้วย !!probe.testids[tid] — <rect> ของ SVG มี .textContent = "" (ไม่ใช่ undefined) เสมอ
            // ⇒ ค่าว่างเป็น falsy หลอกว่า "ไม่เจอ" ทั้งที่ element มีจริง ต้องเช็คว่า key มีอยู่ใน object แทน
            c22.push([
              "bar-revenue-2026-09" in probe.testids,
              `มีแท่งของเดือน ก.ย. 2026 [data-testid="bar-revenue-2026-09"] (5 เดือนที่มีข้อมูลจริงตาม wo-notes/2.1.md คือ พ.ค.–ก.ย.)`,
            ]);
            // 🔴 WO 9.3: อ่านจากเฉลยอิสระทุกตัว ห้ามฮาร์ดโค้ดเลข (seed โตขึ้นทุก WO → ข้อสอบเน่า)
            const incomeMonth = E.dashboard?.categories?.income?.total ?? 0;
            const agingTotal = E.dashboard?.arap?.receivable?.aging?.totalSatang ?? 0;
            const pendingTotal = E.dashboard?.pending?.total ?? 0;
            c22.push([
              probe.dash.donutCenter.includes(bahtStr(incomeMonth).replace("฿", "").replace(/\.\d+$/, "")),
              `ศูนย์กลางโดนัทรายได้เดือนนี้ = ยอดรวมรายได้เดือนปัจจุบันตามเฉลย ${bahtStr(incomeMonth)} (เจอ "${probe.dash.donutCenter}")`,
            ]);
            c22.push([
              Math.abs(probe.dash.agingSum - agingTotal / 100) < 1,
              `ผลรวมแถบอายุหนี้ (ฝั่งลูกหนี้ค่าเริ่มต้น) = ยอดค้างรับรวมตามเฉลย ${bahtStr(agingTotal)} (เจอ ${probe.dash.agingSum})`,
            ]);
            c22.push([
              probe.dash.pendingRowCount === pendingTotal,
              `งานที่รอคุณแสดงเฉพาะแถวที่ค้างจริง (เฉลย pending.total=${pendingTotal} → ${pendingTotal} แถว) — เจอ ${probe.dash.pendingRowCount}`,
            ]);
            c22.push([
              probe.dash.pinnedFinanceCount === 3,
              `บัญชีเงินที่ติดตาม 3 การ์ด (กสิกรไทย/เงินสด/พร้อมเพย์ ตาม seed) — เจอ ${probe.dash.pinnedFinanceCount}`,
            ]);
            c22.push([probe.dash.pinnedLedgerCount === 2, `บัญชีที่ติดตาม (ผังบัญชี) 2 การ์ด (4000/5000 ตาม seed) — เจอ ${probe.dash.pinnedLedgerCount}`]);
            c22.push([
              probe.dash.paletteViolations.length === 0,
              `SVG ในหน้าหลักใช้สีในโทเคนเท่านั้น (accent/เทา/danger/none) — เจอนอกโทเคน: ${JSON.stringify(probe.dash.paletteViolations)}`,
            ]);
            if (device === "mobile") {
              c22.push([w <= 390, `กล้องถ่ายที่ความกว้างมือถือมาตรฐาน 390px (ใช้จริง ${w}px)`]);
              c22.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px (f11)`]);
            }
          }
          if (spec.name === "hub-create-open") {
            c22.push([probe.dash.createMenuVisible, `กด "+ สร้างเอกสาร ▾" แล้วเมนู [data-testid="create-doc-menu"] ต้องเปิดค้างอยู่ (f2)`]);
          }
          if (spec.name === "hub-checklist") {
            c22.push([probe.dash.checklistVisible, `?checklist=1 บังคับให้เช็กลิสต์ [data-testid="dash-checklist"] โชว์แม้ tenant ทำครบแล้ว (สำหรับถ่ายภาพ QC)`]);
          }
          for (const [okc, label] of c22) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 2.3 — "ดูภาพรวม" รายรับ/รายจ่าย (§6): แท่งซ้อน 5 กลุ่มที่มีข้อมูลจริง (พ.ค.–ก.ย. ตาม wo-notes/2.1.md)
        // + ป้ายไทยล้วน + มือถือไม่ล้น + dropdown เปิดอยู่ในภาพเมนู (reuse ด่านเดียวกับ WO 0.4)
        if (ASSERT && WO === "2.3") {
          const c23: [boolean, string][] = [];
          if (spec.name === "revenue-overview" || spec.name === "expense-overview") {
            c23.push(["ov-total" in probe.testids, `หน้ามีตัวเลข [data-testid="ov-total"] จริง`]);
            // 🔴 ห้ามเช็คด้วย !!probe.testids[tid] — <rect> ของ SVG มี .textContent = "" เสมอ (บทเรียนเดียวกับ WO 2.2)
            c23.push([
              "stack-paid-2026-09" in probe.testids,
              `มีแท่งของเดือน ก.ย. 2026 [data-testid="stack-paid-2026-09"] (5 เดือนที่มีข้อมูลจริงคือ พ.ค.–ก.ย. ตาม wo-notes/2.1.md)`,
            ]);
            c23.push([
              "stack-paid-2026-05" in probe.testids,
              `มีแท่งของเดือน พ.ค. 2026 (ต้นช่วงข้อมูลจริง 5 เดือน)`,
            ]);
            const barGroups = new Set(
              Object.keys(probe.testids)
                .filter((k) => k.startsWith("stack-paid-"))
                .map((k) => k.replace("stack-paid-", "")),
            ).size;
            c23.push([barGroups === 12, `กราฟมี 12 กลุ่มแท่งซ้อน (1 ต่อเดือน) — เจอ ${barGroups}`]);
            c23.push([/^฿[\d,]+\.\d{2}$/.test(probe.testids["ov-total"] ?? ""), `ov-total เป็นเงินรูปแบบ ฿n,nnn.nn (เจอ "${probe.testids["ov-total"]}")`]);
            if (device === "mobile") {
              c23.push([w <= 390, `กล้องถ่ายที่ความกว้างมือถือมาตรฐาน 390px (ใช้จริง ${w}px)`]);
              c23.push([probe.overflow === 0, `มือถือไม่ล้นแนวนอน (390px) — เจอล้น ${probe.overflow}px`]);
            }
          }
          if (spec.name === "expense-overview-menu") {
            c23.push([probe.acc.dropdownVisible, `คลิก "รายจ่าย" แล้ว dropdown [data-testid="acc-dropdown"] ต้องเปิดค้างอยู่ (f4-menu)`]);
            c23.push([
              (probe.testids["acc-item-EXPENSE_OVERVIEW"] ?? "").includes("ดูภาพรวม"),
              `รายการ "ดูภาพรวม" ในเมนูเป็นลิงก์ใช้ได้ (ไม่จาง ไม่ใช่ href="#") — เจอ "${probe.testids["acc-item-EXPENSE_OVERVIEW"]}"`,
            ]);
          }
          for (const [okc, label] of c23) {
            if (!okc) failures++;
            console.log(`  ${okc ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }
        }

        // WO 0.4 shell V2 — เช็คโครงสร้างเมนู (ทุกหน้าที่มี layout บัญชี จะมี tabbar/breadcrumb เหมือนกัน)
        if (ASSERT && WO === "0.4") {
          const checks: [boolean, string][] = [
            [probe.acc.hasTabbar, `แถบเมนู [data-testid="acc-tabbar"] มีอยู่จริง`],
            [probe.acc.menuCount === 9, `แถบเมนูมี 9 หมวด (เจอ ${probe.acc.menuCount})`],
            [probe.acc.breadcrumbText.startsWith("บัญชี"), `breadcrumb ขึ้นต้นด้วย "บัญชี" (เจอ "${probe.acc.breadcrumbText}")`],
            [probe.acc.badDeadLink === null, `ไม่มีลิงก์ href="#" ที่ไม่มีชิป "เร็ว ๆ นี้"${probe.acc.badDeadLink ? ` (เจอ "${probe.acc.badDeadLink}")` : ""}`],
          ];
          if (spec.name === "hub") checks.push([status === 200 && probe.h1.length > 0, `account root คืน 200 + มี h1 (h1="${probe.h1}")`]);
          // เช็คที่มาจากบั๊กที่ Fable เจอตอนตรวจภาพจริงรอบ 2: dropdown เปิดด้วยคลิกไม่ค้าง (ปิดเองก่อนถ่าย)
          if (spec.name === "menu-open") {
            if (device === "desktop") checks.push([probe.acc.dropdownVisible, `คลิก "รายรับ" แล้ว dropdown [data-testid="acc-dropdown"] ต้องเปิดค้างอยู่ (rect > 0 + visible)`]);
            else checks.push([probe.acc.sheetL1Visible, `แตะ "รายรับ" แล้ว bottom sheet ชั้น 1 ต้องเปิดอยู่`]);
          }
          if (spec.name === "menu-flyout") {
            checks.push([probe.acc.dropdownVisible, `dropdown ระดับ 1 ยังเปิดอยู่ขณะ hover เข้ารายการ`]);
            checks.push([probe.acc.flyoutVisible, `hover "ใบแจ้งหนี้" แล้ว flyout ระดับ 2 [data-testid="acc-flyout"] ต้องเปิด (f2 พาเนลขวา)`]);
            // Fable QC รอบ 2 ข้อ 1: dropdown ต้องอยู่ใต้แถบเมนูพอดี (top ≥ ก้นแถบเมนู) และไม่ทะลุขอบล่างจอ
            if (probe.acc.tabbarRect && probe.acc.dropdownRect) {
              const tb = probe.acc.tabbarRect;
              const dd = probe.acc.dropdownRect;
              checks.push([
                dd.top >= tb.bottom - 1, // เผื่อ 1px ปัดเศษ subpixel
                `dropdown.top (${dd.top.toFixed(1)}) ≥ แถบเมนู.bottom (${tb.bottom.toFixed(1)})`,
              ]);
              checks.push([
                dd.bottom <= probe.viewportH + 1,
                `dropdown.bottom (${dd.bottom.toFixed(1)}) ≤ ความสูงจอ (${probe.viewportH})`,
              ]);
            } else {
              checks.push([false, `อ่าน getBoundingClientRect ของแถบเมนู/dropdown ไม่ได้ (element หาย)`]);
            }
          }
          if (spec.name === "sheet-l2") {
            checks.push([probe.acc.sheetL2Visible, `แตะ "ใบแจ้งหนี้" แล้ว sheet ชั้น 2 [data-testid="acc-sheet-l2"] ต้องเปิด (g18)`]);
            checks.push([probe.acc.sheetL2HasBackArrow, `sheet ชั้น 2 ต้องมีปุ่มย้อนกลับ (‹) ในหัว`]);
          }
          for (const [ok, label] of checks) {
            if (!ok) failures++;
            console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] ${label}`);
          }

          // Fable QC รอบ 2 ข้อ 2: ตัวนับใน flyout ต้องตรงกับ tabCounts จริงของหน้ารายการ (แหล่งเดียวกัน ไม่ใช่สูตรที่สอง)
          // เทียบ DOM (badge ที่ AccountTabBar เรนเดอร์จาก accountFlyoutCounts()) กับผลลัพธ์ตรงจาก listDocumentsPaged()
          // ที่ query DB จริงด้วยฟิลเตอร์เดียวกับหน้ารายการ (excludeOverdue) — เป็นแหล่งอิสระคนละทาง ไม่ใช่เช็คฟังก์ชันกับตัวเอง
          if (spec.name === "menu-flyout" && device === "desktop" && listDocumentsPaged) {
            const ldp = listDocumentsPaged; // alias เพื่อให้ TS narrow ทะลุ Promise.all ได้ (let ไม่ narrow ข้าม closure)
            const awaiting: { total: number } = await ldp(E.tenantId, SYS, { docType: "INVOICE", status: "AWAITING_PAYMENT", excludeOverdue: true, pageSize: 1 });
            const overdue: { total: number } = await ldp(E.tenantId, SYS, { docType: "INVOICE", status: "OVERDUE", pageSize: 1 });
            const all: { total: number } = await ldp(E.tenantId, SYS, { docType: "INVOICE", status: "ALL", pageSize: 1 });
            const domChecks: [string, number][] = [
              ["acc-count-INVOICE:awaiting", awaiting.total],
              ["acc-count-INVOICE:overdue", overdue.total],
              ["acc-count-INVOICE:all", all.total],
            ];
            for (const [tid, expected] of domChecks) {
              const got = probe.testids[tid];
              const ok = String(got ?? "") === String(expected);
              if (!ok) failures++;
              console.log(`  ${ok ? "✅" : "❌"} [${spec.name}/${device}] [data-testid="${tid}"] = ${JSON.stringify(got)} · listDocumentsPaged() ตรงจาก DB = ${expected}`);
            }
          }
        }
        await page.close();
      }
      console.log(`📸 ${spec.name.padEnd(14)} ${spec.path}\n   ${line.join(" | ")}${spec.note ? `\n   ${spec.note}` : ""}`);
      console.log(`   ${OUT}/${spec.name}-desktop.png · ${OUT}/${spec.name}-mobile.png`);
    }
  } finally {
    await browser.close();
  }
} finally {
  if (cleanupFixture) await cleanupFixture();
  const { count } = await prisma.session.deleteMany({ where: { userAgent: UA } });
  const left = await prisma.session.count({ where: { userAgent: UA } });
  console.log(`\nลบ session ทดสอบ ${count} แถว · เหลือค้าง ${left} (ต้องเป็น 0)`);
  await prisma.$disconnect();
}

// WO 9.3 Part F — ตารางเวลาโหลดหน้าจริง (เปิดด้วย PERF_TIMING=1)
if (PERF_TIMING && pageTimings.length > 0) {
  console.log(`\n⏱  เวลาโหลดหน้า (รอบที่ 2 · เซิร์ฟเวอร์อุ่นแล้ว) — งบ ${PERF_MS_BUDGET} ms/หน้า`);
  const head = `   ${"หน้า".padEnd(34)} ${"อุปกรณ์".padEnd(8)} ${"ms".padStart(6)}  ผล`;
  console.log(head);
  console.log("   " + "─".repeat(head.length - 3));
  let over = 0;
  for (const t of pageTimings) {
    const okMs = t.ms < PERF_MS_BUDGET;
    if (!okMs) over++;
    console.log(`   ${t.name.padEnd(34)} ${t.device.padEnd(8)} ${String(t.ms).padStart(6)}  ${okMs ? "PASS" : "FAIL"}`);
  }
  const worst = [...pageTimings].sort((a, b) => b.ms - a.ms)[0];
  console.log(`   ช้าที่สุด: ${worst.name} (${worst.device}) ${worst.ms} ms · เกินงบ ${over}/${pageTimings.length} หน้า`);
  if (over > 0) failures += over;
}

console.log(`\n===== VISUAL ACC V2 · WO ${WO} =====`);
console.log(failures === 0 ? `ผ่านทั้งหมด · ภาพอยู่ที่ ${OUT}/` : `ตก ${failures} ข้อ`);
process.exit(failures > 0 ? 1 : 0);
