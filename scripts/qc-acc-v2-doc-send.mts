// QC ACC T6.1 (เลน 2 · T6b) — ส่งเอกสารถึงลูกค้า (อีเมล · LINE) · แม่แบบ · บันทึกการส่ง · เปิดลิงก์แล้ว · เตือนชำระอัตโนมัติ
// design note ledger/wo-notes/T6.1.md · ร้านของตัวเอง "QC T6.1 ส่งเอกสาร" (สร้าง/ลบเอง)
// 🔴 ไม่มีอะไรออกจากเครื่อง: ลบกุญแจ Resend/ที่เก็บไฟล์/AI ออกจาก env ก่อน import · ช่องทางนอก production = ตัวจับ (CAPTURE) เสมอ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-doc-send.mts
//
// เฉลยมือ (สตางค์ · VAT 7% แยกนอก):
//   IV1: 2 × 50,000 ⇒ ฐาน 100,000 · VAT 7,000 · รวม 107,000 · ครบกำหนด 2026-09-10 · ข้อความไทย "ยอด 1,070.00 บาท"
//   รับชำระ 40,000 ⇒ ค้าง 67,000 ⇒ เตือนชำระ "ยอดค้างชำระ 670.00 บาท กำหนดชำระ 2026-09-10"
//   เตือนอัตโนมัติ offsets [-3, 1, 7] · max 2:
//     2026-09-07 10:00 ⇒ D-3 (ส่ง) · ซ้ำวันเดิม ⇒ 0 · 2026-09-09 ⇒ ยังเป็น D-3 ที่ส่งแล้ว ⇒ 0 · 2026-09-11 ⇒ D+1 (ส่ง · ครบ 2) · 2026-09-17 ⇒ หยุด (ครบ 2)
//     2026-09-07 21:30 (ช่วงห้ามส่ง 20:00–08:00) ⇒ ข้ามรอบ · ไม่มีอะไรส่ง
//   หยุดเตือน: โต้แย้ง · ลูกค้าขอไม่รับ · ชำระครบ · ตัดหนี้สูญ (ช่อง BAD_DEBT)
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-doc-send");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const DS: Any = await import("@/lib/modules/account/doc-send" as string);
const HOLD: Any = await import("@/lib/modules/account/collection-hold" as string); // ACC merge T6×T7.9 ◂
const TR: Any = await import("@/lib/modules/account/doc-send-transport" as string);
const SET: Any = await import("@/lib/core/settings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.1 ส่งเอกสาร";
const ORIGIN = "https://shark.in.th";
const bkk = (s: string) => new Date(`${s}+07:00`);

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
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t61-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t61-${stamp}@qc.local`, name: "เจ้าของ T6.1" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.1")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านส่งเอกสาร", vatRegistered: true, vatRateBp: 700, taxId: "0105561000061", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "บริษัท ลูกค้า จำกัด", email: "buyer-t61@qc.local", taxId: "0105561999061", branchCode: "00000", address: "2 ถนนทดสอบ" });
  const noMail = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "PERSON", name: "ลูกค้าไม่มีอีเมล" });
  const mk = async (contactId: string, due: string, qty = 2) => {
    const d = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId, issueDate: bkk("2026-09-01T12:00:00"), dueDate: bkk(`${due}T00:00:00`), vatMode: "EXCLUDE", lines: [{ description: "บริการ", qty, unitPrice: 50_000, vatRateBp: 700 }] });
    const r = await acc.issueDocument(tid, SYS, d.id);
    if (r && r.ok === false) throw new Error(`issue: ${r.reason}`);
    return d.id as string;
  };
  const iv1 = await mk(cust.id, "2026-09-10");
  const docNo1 = (await prisma.accountDocument.findFirst({ where: { id: iv1 }, select: { docNo: true } })).docNo;

  // ── S1 บริบท + ดูตัวอย่าง ──
  const sc0 = await DS.sendContext(ctx, iv1, ORIGIN);
  chk("S1.1", "ส่งได้ · อีเมลพร้อม (ตัวจับ) · LINE ใช้ไม่ได้: ร้านไม่มีระบบแชท · ยังไม่มีลิงก์", sc0.blockReason === null && sc0.email.available && sc0.email.transport === "CAPTURE" && !sc0.line.available && /ยังไม่ได้เชื่อม LINE OA/.test(sc0.line.reason) && sc0.link === null, "ok", sc0);
  const pv = await DS.previewDocSend(ctx, iv1, { purpose: "DOCUMENT", language: "TH", channel: "EMAIL" }, ORIGIN);
  const tok0 = (await prisma.accountDocument.findFirst({ where: { id: iv1 }, select: { publicToken: true } })).publicToken;
  chk("S1.2", "ดูตัวอย่าง: หัวเรื่อง/เนื้อความแม่แบบไทย · ยอด 1,070.00 · ไม่สร้างลิงก์", pv.subject === `ใบแจ้งหนี้ ${docNo1} จาก ร้านส่งเอกสาร` && pv.body.includes("ยอด 1,070.00 บาท") && pv.body.includes("ระบบสร้างลิงก์เอกสารให้ตอนส่ง") && tok0 === null, "ok", { pv, tok0 });
  const pvEn = await DS.previewDocSend(ctx, iv1, { purpose: "DOCUMENT", language: "EN", channel: "EMAIL" }, ORIGIN);
  chk("S1.3", "แม่แบบอังกฤษ: Invoice · THB 1,070.00", /^Invoice /.test(pvEn.subject) && pvEn.body.includes("THB 1,070.00"), "EN", pvEn);

  // ── S2 ส่งอีเมล ──
  const before = TR.CAPTURED_DOC_SENDS.length;
  const s1 = await DS.sendDocToCustomer(ctx, iv1, { channel: "EMAIL", purpose: "DOCUMENT", language: "TH", actorId: owner.id }, ORIGIN);
  const cap = TR.CAPTURED_DOC_SENDS.slice(before);
  const tok1 = (await prisma.accountDocument.findFirst({ where: { id: iv1 }, select: { publicToken: true } })).publicToken;
  chk("S2.1", "ส่งสำเร็จ (ตัวจับ 1 ฉบับ) · ถึงอีเมลผู้ติดต่อ · ลิงก์ /r/<token> สร้างตอนส่ง", s1.ok && s1.send.status === "SENT" && s1.send.transport === "CAPTURE" && cap.length === 1 && cap[0].to === "buyer-t61@qc.local" && !!tok1 && cap[0].text.includes(`${ORIGIN}/r/${tok1}`), "SENT", { s1, cap });
  const aud = await prisma.auditLog.count({ where: { tenantId: tid, action: "account.doc.send.document", targetId: iv1 } });
  chk("S2.2", "AuditLog account.doc.send.document 1 แถว", aud === 1, 1, aud);
  // ไม่มีช่องทางส่งอีเมล (เหมือน production ที่ยังไม่ตั้ง)
  TR.setDocTransportsForTests({ mail: TR.noneMail });
  const sNone = await DS.sendDocToCustomer(ctx, iv1, { channel: "EMAIL", purpose: "DOCUMENT", actorId: owner.id }, ORIGIN);
  const scNone = await DS.sendContext(ctx, iv1, ORIGIN);
  TR.setDocTransportsForTests({ mail: null });
  chk("S2.3", "ไม่มีช่องทาง: ส่งไม่สำเร็จ แถว FAILED + เหตุผล 'ยังไม่มีช่องทางส่งอีเมล' · จอบอกเหตุผลเดียวกัน", !sNone.ok && sNone.send?.status === "FAILED" && /ยังไม่มีช่องทางส่งอีเมล/.test(sNone.reason) && !scNone.email.available && /ยังไม่มีช่องทางส่งอีเมล/.test(scNone.email.reason), "FAILED", { sNone, e: scNone.email });
  const ivNo = await mk(noMail.id, "2026-09-15", 1);
  const sNoMail = await DS.sendDocToCustomer(ctx, ivNo, { channel: "EMAIL", purpose: "DOCUMENT", actorId: owner.id }, ORIGIN);
  chk("S2.4", "ผู้ติดต่อไม่มีอีเมล = เหตุผลไทย ไม่มีแถว", !sNoMail.ok && /ยังไม่มีอีเมล/.test(sNoMail.reason) && (await prisma.accountDocSend.count({ where: { documentId: ivNo } })) === 0, "reason", sNoMail);
  const draft = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 100, vatRateBp: 700 }] });
  const sDraft = await DS.sendDocToCustomer(ctx, draft.id, { channel: "EMAIL", purpose: "DOCUMENT", actorId: owner.id }, ORIGIN);
  chk("S2.5", "ร่าง = ส่งไม่ได้ (ต้องออกเอกสารก่อน)", !sDraft.ok && /ต้องออกเอกสารก่อน/.test(sDraft.reason), "reason", sDraft);

  // ── S3 เปิดลิงก์แล้ว ──
  const opened = await DS.noteDocLinkOpened(tid, SYS, iv1);
  const log1 = await DS.listDocSends(ctx, iv1);
  chk("S3.1", "เปิดลิงก์ = แถวที่ส่งสำเร็จได้ openedAt (1 แถว · FAILED ไม่ถูกแตะ)", opened === 1 && log1.filter((x: Any) => x.openedAt).length === 1 && log1.find((x: Any) => x.status === "FAILED").openedAt === null, 1, { opened, log1 });
  chk("S3.2", "เปิดซ้ำ = ไม่นับซ้ำ", (await DS.noteDocLinkOpened(tid, SYS, iv1)) === 0, 0, "");

  // ── S4 LINE ──
  const chatSys = await sysSvc.createSystem(tid, "CHAT", "แชท T6.1");
  await prisma.accountContact.update({ where: { id: cust.id }, data: { partyId: null } }); // ผู้ติดต่อที่ยังไม่ผูกลูกค้า
  const scL0 = await DS.sendContext(ctx, iv1, ORIGIN);
  chk("S4.1", "มีระบบแชทแล้ว แต่ผู้ติดต่อยังไม่ผูกลูกค้า = LINE ใช้ไม่ได้ (เหตุผล)", !scL0.line.available && /ยังไม่ได้เชื่อมกับลูกค้า/.test(scL0.line.reason), "reason", scL0.line);
  const party = await prisma.party.create({ data: { tenantId: tid, name: "บริษัท ลูกค้า จำกัด", kind: "COMPANY" } }).catch(async () => prisma.party.create({ data: { tenantId: tid, name: "บริษัท ลูกค้า จำกัด" } }));
  await prisma.accountContact.update({ where: { id: cust.id }, data: { partyId: party.id } });
  const bL = TR.CAPTURED_DOC_SENDS.length;
  const sL = await DS.sendDocToCustomer(ctx, iv1, { channel: "LINE", purpose: "REMINDER", actorId: owner.id }, ORIGIN);
  const capL = TR.CAPTURED_DOC_SENDS.slice(bL);
  chk("S4.2", "ส่ง LINE (ตัวจับ) ถึง party ของผู้ติดต่อ · ข้อความเตือนชำระ ค้าง 1,070.00", sL.ok && capL.length === 1 && capL[0].channel === "LINE" && capL[0].partyId === party.id && capL[0].text.includes("ยอดค้างชำระ 1,070.00 บาท"), "LINE", { sL, capL });
  void chatSys;

  // ── S5 แม่แบบของร้าน ──
  await SET.setSettings(actor, { tenantId: tid }, [{ key: "account.send.templates", scope: "ACCOUNT_BOOK", scopeId: SYS, value: [{ purpose: "DOCUMENT", language: "TH", subject: "ส่ง {docNo}", body: "สวัสดี {customer} ยอด {amount} {link}" }] }]);
  const pvT = await DS.previewDocSend(ctx, iv1, { purpose: "DOCUMENT", language: "TH", channel: "EMAIL" }, ORIGIN);
  chk("S5.1", "แม่แบบของร้านมีผล (ตัวแปรแทนครบ) · แม่แบบอื่นยังเป็นของระบบ", pvT.subject === `ส่ง ${docNo1}` && pvT.body === `สวัสดี บริษัท ลูกค้า จำกัด ยอด 1,070.00 ${ORIGIN}/r/${tok1}` && (await DS.loadTemplates(ctx)).find((t: Any) => t.purpose === "REMINDER" && t.language === "TH").subject.startsWith("แจ้งเตือนการชำระเงิน"), "shop tpl", pvT);
  chk("S5.2", "renderTemplate: ตัวแปรที่ไม่รู้จักคงไว้ · บรรทัดว่างเกินยุบ", DS.renderTemplate("{x} {docNo}\n\n\n\nก", { docNo: "A" }) === "{x} A\n\nก", "ok", DS.renderTemplate("{x} {docNo}\n\n\n\nก", { docNo: "A" }));

  // ── S6 ปุ่มเตือนชำระเดิม (sendPaymentReminder) ผ่านช่องทางเดียวกัน ──
  await acc.recordPayment(tid, SYS, iv1, { amount: 40_000, paidAt: bkk("2026-09-02T12:00:00"), channel: "TRANSFER" });
  const bR = TR.CAPTURED_DOC_SENDS.length;
  const rem = await acc.sendPaymentReminder(tid, SYS, iv1, { actorId: owner.id, origin: ORIGIN });
  const capR = TR.CAPTURED_DOC_SENDS.slice(bR);
  const rowR = await prisma.accountDocSend.findFirst({ where: { documentId: iv1, purpose: "REMINDER", channel: "EMAIL" }, orderBy: { createdAt: "desc" } });
  chk("S6.1", "เตือนชำระเดิม: ตัวจับ 1 ฉบับ ค้าง 670.00 · บันทึกการส่ง SENT · ไม่ยิง Resend", rem.ok && capR.length === 1 && capR[0].text.includes("มียอดค้างชำระ ฿670.00") && rowR?.status === "SENT" && rowR.transport === "CAPTURE", "SENT", { rem, capR, rowR });

  // ── S7 เตือนอัตโนมัติ ──
  const st0 = await DS.loadReminderSettings(ctx);
  const sumOff = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-07T10:00:00"), ORIGIN);
  chk("S7.1", "ค่าเริ่มปิด · offsets [-3,1,7] · max 3 · 20:00–08:00 · อีเมล · ปิด = ไม่ทำอะไร", st0.enabled === false && JSON.stringify(st0.offsets) === "[-3,1,7]" && st0.maxCount === 3 && st0.quietStart === "20:00" && st0.quietEnd === "08:00" && st0.channel === "EMAIL" && sumOff.books === 0 && sumOff.sent === 0, "off", { st0, sumOff });
  await SET.setSettings(actor, { tenantId: tid }, [
    { key: "account.reminders.enabled", scope: "ACCOUNT_BOOK", scopeId: SYS, value: true },
    { key: "account.reminders.maxCount", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 2 },
  ]);
  const autoRows = async () => prisma.accountDocSend.findMany({ where: { documentId: iv1, ruleKey: { not: null } }, orderBy: { createdAt: "asc" }, select: { ruleKey: true, status: true } });
  const q = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-07T21:30:00"), ORIGIN);
  chk("S7.2", "ช่วงห้ามส่ง 21:30 = ข้ามรอบ ไม่มีแถว", q.skippedQuiet === 1 && q.sent === 0 && (await autoRows()).length === 0, "quiet", q);
  const a1 = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-07T10:00:00"), ORIGIN);
  const a1b = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-07T15:00:00"), ORIGIN);
  const a2 = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-09T10:00:00"), ORIGIN);
  const rowsA = await autoRows();
  // iv1 (ครบ 09-10) D-3 · ivNo (ครบ 09-15 · ไม่มีอีเมล) = ไม่มีช่องทาง (ข้าม)
  chk("S7.3", "09-07 = D-3 ส่ง 1 · ใบไม่มีอีเมล = ข้าม (ไม่มีช่องทาง) · รันซ้ำวันเดิม/09-09 = 0", a1.sent === 1 && a1.skippedNoChannel === 0 && a1b.sent === 0 && a2.sent === 0 && JSON.stringify(rowsA) === JSON.stringify([{ ruleKey: "D-3", status: "SENT" }]), "D-3", { a1, a1b, a2, rowsA });
  const a3 = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-11T10:00:00"), ORIGIN);
  const a4 = await DS.runAutoRemindersForBook(ctx, bkk("2026-09-17T10:00:00"), ORIGIN);
  const cand = (await DS.collectionCandidates(ctx, bkk("2026-09-17T10:00:00"))).find((c: Any) => c.documentId === iv1);
  chk("S7.4", "09-11 = D+1 ส่ง (รวม 2) · 09-17 = หยุด (ครบ 2 ครั้ง) · collectionCandidates บอกเหตุ", a3.sent === 1 && a4.sent === 0 && (await autoRows()).length === 2 && cand.ruleKey === null && /ครบ 2 ครั้ง/.test(cand.stopReason), "max", { a3, a4, cand });
  const capAuto = TR.CAPTURED_DOC_SENDS.filter((m: Any) => m.channel === "EMAIL" && m.to === "buyer-t61@qc.local" && /แจ้งเตือนการชำระเงิน/.test(m.subject));
  chk("S7.5", "ข้อความเตือนอัตโนมัติ: ค้าง 670.00 กำหนดชำระ 2026-09-10", capAuto.length >= 2 && capAuto.slice(-1)[0].text.includes("ยอดค้างชำระ 670.00 บาท กำหนดชำระ 2026-09-10"), "text", capAuto.slice(-1));
  // หยุดเตือน: โต้แย้ง / ไม่รับ / ชำระครบ / ตัดหนี้สูญ
  const iv2 = await mk(cust.id, "2026-10-10");
  const c2 = async () => (await DS.collectionCandidates(ctx, bkk("2026-10-07T10:00:00"))).find((c: Any) => c.documentId === iv2);
  const k0 = await c2();
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): "โต้แย้ง" (setDocDispute · disputedAt) รวมเป็น "พักการตามหนี้" ของ T7.9 (setCollectionHold · collectionHoldAt) — ธงเดียว · เหตุผลหยุดเตือนเป็น "พักการตามหนี้: <เหตุผล>"
  await HOLD.setCollectionHold(ctx, iv2, { hold: true, reason: "ยอดไม่ตรง", actorId: owner.id });
  const k1 = await c2();
  await HOLD.setCollectionHold(ctx, iv2, { hold: false, actorId: owner.id });
  await DS.setContactReminderOptOut(ctx, cust.id, true, owner.id);
  const k2 = await c2();
  await DS.setContactReminderOptOut(ctx, cust.id, false, owner.id);
  await acc.recordPayment(tid, SYS, iv2, { amount: 107_000, paidAt: bkk("2026-10-05T12:00:00"), channel: "TRANSFER" });
  const k3 = await c2();
  chk("S7.6", "ก่อนหยุด = D-3 · พักการตามหนี้ = หยุด (บอกเหตุผล) · ไม่รับเตือน = หยุด · ชำระครบ = ไม่อยู่ในรายการ", k0?.ruleKey === "D-3" && /พักการตามหนี้: ยอดไม่ตรง/.test(k1?.stopReason ?? "") && /ขอไม่รับ/.test(k2?.stopReason ?? "") && k3 === undefined, "stops", { k0, k1, k2, k3 });
  const bd = DS.reminderStopReason({ status: "PARTIAL", payments: [{ channel: "BAD_DEBT" }], collectionHoldAt: null, collectionHoldReason: null, contact: { reminderOptOut: false }, dueDate: new Date() });
  chk("S7.7", "ตัดหนี้สูญ (การชำระช่อง BAD_DEBT) = หยุด", bd === "ตัดหนี้สูญแล้ว", "ตัดหนี้สูญแล้ว", bd);
  chk("S7.8", "inQuietHours: 21:00 ใน · 07:59 ใน · 08:00 นอก · ช่วงเท่ากัน = ไม่มีช่วง", DS.inQuietHours(bkk("2026-09-01T21:00:00"), "20:00", "08:00") && DS.inQuietHours(bkk("2026-09-01T07:59:00"), "20:00", "08:00") && !DS.inQuietHours(bkk("2026-09-01T08:00:00"), "20:00", "08:00") && !DS.inQuietHours(bkk("2026-09-01T12:00:00"), "09:00", "09:00"), true, "");
  chk("S7.9", "dueRuleKey: ตามหลังเกิน 2 วัน = ไม่ส่งย้อน", DS.dueRuleKey(bkk("2026-09-10T00:00:00"), bkk("2026-09-14T10:00:00"), [1], new Set()) === null && DS.dueRuleKey(bkk("2026-09-10T00:00:00"), bkk("2026-09-13T10:00:00"), [1], new Set()) === "D+1", "null/D+1", "");
  // แบ่งหน้า: 3 ใบ pageSize 1
  const all1 = await DS.collectionCandidates(ctx, bkk("2026-09-20T10:00:00"), { pageSize: 1 });
  const allN = await DS.collectionCandidates(ctx, bkk("2026-09-20T10:00:00"));
  chk("S7.10", "collectionCandidates แบ่งหน้า (ขนาด 1) ได้ครบเท่าหน้าเดียว", all1.length === allN.length && allN.length >= 2, allN.length, all1.length);
  // รอบใหญ่ runAccountReminders เรียกเตือนอัตโนมัติด้วย (ผลใน LAST_AUTO_REMINDERS)
  await acc.runAccountReminders(bkk("2026-09-25T10:00:00"), { tenantId: tid, systemId: SYS });
  chk("S7.11", "runAccountReminders เรียกรอบเตือนอัตโนมัติของสมุด (books 1)", acc.LAST_AUTO_REMINDERS.books === 1, 1, acc.LAST_AUTO_REMINDERS);

  // ── S8 ไม่มีอะไรออกจากเครื่อง ──
  chk("S8.1", "ไม่มีแถวการส่งที่ transport ไม่ใช่ CAPTURE/NONE", (await prisma.accountDocSend.count({ where: { tenantId: tid, transport: { notIn: ["CAPTURE", "NONE"] } } })) === 0, 0, "");
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) await purgeTenant(tid);
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6.1 ส่งเอกสาร: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
