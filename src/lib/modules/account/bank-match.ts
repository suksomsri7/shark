// bank-match.ts — ACC T6.3 (เลน 2 · T6b) ▸ จับคู่ statement อัตโนมัติชั้นที่สอง (ต่อจาก reconcile.autoMatch)
// design note: ledger/wo-notes/T6.3.md
//
// - ความมั่นใจ 0–100 ต่อข้อเสนอ: ยอดตรง (ฐาน) + วันที่ใกล้ + เลขอ้างอิง/เลขเอกสารในรายละเอียด + ชื่อผู้โอนที่ร้านยืนยันแล้ว (alias)
// - แถวที่ไม่มีคู่ในสมุดรายวัน → ข้อเสนอ: เอกสารค้างชำระที่ยอดตรง (DOCUMENT) · ค่าธรรมเนียม (FEE) · ดอกเบี้ย (INTEREST) · โอนระหว่างบัญชีของร้าน (TRANSFER)
// - กดรับ 1 ครั้ง = ทำรายการ + จับคู่ · กดย้อน = ยกเลิกการจับคู่ (ด่านสมุดรายวัน T4.4 ยอมแก้แค่ reconciledAt/reconciledStatementLineId)
// - เรียนรู้: รับข้อเสนอที่มีผู้ติดต่อ = จำชื่อผู้โอนของแถวนั้นเป็นของผู้ติดต่อรายนั้น (AccountBankContactAlias)
// - ธนาคารเชื่อมตรง (bank feed / API) = อินเทอร์เฟซเท่านั้น ยังไม่มีผู้ให้บริการที่เปิด (`BANK_FEED_PROVIDERS` ว่าง)
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { autoMatch, createEntryFromLine, listSystemEntries, manualMatch, unmatch, MATCH_DAY_WINDOW, type ReconcileCtx } from "./reconcile";

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = ReconcileCtx;
const DAY = 86_400_000;
const dayDiff = (a: Date, b: Date) => Math.round(Math.abs(Math.floor((a.getTime() + 7 * 3600_000) / DAY) - Math.floor((b.getTime() + 7 * 3600_000) / DAY)));

// ─────────────────────────────── ธนาคารเชื่อมตรง (อินเทอร์เฟซ) ───────────────────────────────

/** ผู้ให้บริการดึงรายการเดินบัญชีอัตโนมัติ (ยังไม่มีตัวที่เปิด — ต้องมีสัญญากับธนาคาร/ผู้ให้บริการ และกุญแจของร้าน) */
export interface BankFeedProvider {
  readonly id: string;
  readonly bankCode: string;
  fetchStatement(input: { financeId: string; from: Date; to: Date }): Promise<{ txDate: Date; amountSatang: number; description: string; refNo: string | null; balanceAfterSatang: number | null }[]>;
}
export const BANK_FEED_PROVIDERS: readonly BankFeedProvider[] = [];

// ─────────────────────────────── ชื่อผู้โอน (alias) ───────────────────────────────

const NOISE = /\b(transfer|trf|tfr|from|to|promptpay|pp|mobile|internet|banking|k plus|scb easy|x\d+|acc|ac|no|ref)\b|โอนเงิน|รับโอน|โอน|จาก|ไป|พร้อมเพย์|ค่า|เงิน|บัญชี|เลขที่|หมายเลข|นาย|นาง|นางสาว|บจก\.?|บริษัท|จำกัด|หจก\.?/gi;
/** ชื่อผู้โอนจากรายละเอียดรายการ (ตัวพิมพ์เล็ก · ไม่มีตัวเลข/คำทั่วไป) — "" = หาไม่ได้ */
export function normalizeAlias(description: string): string {
  return description
    .toLowerCase()
    .replace(/[0-9]+/g, " ")
    .replace(NOISE, " ")
    .replace(/[^\p{L}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export async function learnAlias(ctx: Ctx, contactId: string, description: string, source: "LEARNED" | "MANUAL" = "LEARNED"): Promise<string | null> {
  const alias = source === "MANUAL" ? description.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 80) : normalizeAlias(description);
  if (alias.length < 3) return null;
  const db = dbOf(ctx);
  const cur = await db.accountBankContactAlias.findFirst({ where: { systemId: ctx.systemId, alias } });
  if (cur) {
    // ชื่อเดียวกันถูกยืนยันเป็นผู้ติดต่ออื่น = ผู้ติดต่อล่าสุดชนะ (คนกดยืนยันเอง)
    await db.accountBankContactAlias.update({ where: { id: cur.id }, data: { contactId, hits: cur.contactId === contactId ? cur.hits + 1 : 1, source: source === "MANUAL" ? "MANUAL" : cur.source } });
  } else {
    await db.accountBankContactAlias.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, contactId, alias, source } });
  }
  return alias;
}

export async function listAliases(ctx: Ctx, contactId?: string | null) {
  return dbOf(ctx).accountBankContactAlias.findMany({ where: { systemId: ctx.systemId, ...(contactId ? { contactId } : {}) }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 500, select: { id: true, contactId: true, alias: true, source: true, hits: true, updatedAt: true } });
}

export async function removeAlias(ctx: Ctx, aliasId: string, actorId: string | null): Promise<boolean> {
  const r = await dbOf(ctx).accountBankContactAlias.deleteMany({ where: { id: aliasId, systemId: ctx.systemId } });
  if (r.count) await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.reconcile.alias.remove", targetType: "AccountBankContactAlias", targetId: aliasId });
  return r.count > 0;
}

// ─────────────────────────────── คะแนนความมั่นใจ ───────────────────────────────

/** pure — ความมั่นใจของคู่ (ยอดตรงแล้ว) จากระยะวัน + เลขอ้างอิง + ชื่อ */
export function confidenceOf(input: { days: number; refHit: boolean; nameHit: boolean; ambiguous: boolean }): number {
  let c = 50;
  c += input.days === 0 ? 30 : input.days === 1 ? 20 : input.days <= MATCH_DAY_WINDOW ? 10 : 0;
  if (input.refHit) c += 15;
  if (input.nameHit) c += 15;
  if (input.ambiguous && !input.refHit && !input.nameHit) c -= 20;
  return Math.max(0, Math.min(100, c));
}

const FEE_RE = /ค่าธรรมเนียม|ค่าบริการ|\bfee\b|\bcharge\b|\bcomm\b|service charge/i;
const INTEREST_RE = /ดอกเบี้ย|\binterest\b|\bint\b/i;
const OPEN = ["AWAITING_PAYMENT", "PARTIAL"] as const;

type LineRow = { id: string; txDate: Date; description: string; refNo: string | null; amountSatang: number; status: string; suggestedLineId: string | null; financeId: string; statementId: string };

/**
 * รอบจับคู่ของ T6.3: เรียก autoMatch เดิม (จับคู่วันตรง + แนะนำ ±3 วัน) แล้วเติมความมั่นใจ/เหตุผล และข้อเสนอของแถวที่ไม่มีคู่
 * ไม่จับคู่เองเพิ่ม (แถวที่ยังไม่แน่ใจ = ข้อเสนอให้คนกด)
 */
export async function smartMatch(ctx: Ctx, statementId: string, userId: string | null): Promise<{ ok: true; matched: number; suggested: number; proposals: number; unmatched: number } | { ok: false; reason: string }> {
  const base = await autoMatch(ctx, statementId, userId);
  if (!base.ok) return base;
  const db = dbOf(ctx);
  const st = await db.accountBankStatement.findFirst({ where: { id: statementId, systemId: ctx.systemId }, select: { financeId: true, periodKey: true } });
  if (!st) return { ok: false, reason: "ไม่พบรายการเดินบัญชีที่นำเข้า" };
  const fin = await db.accountFinance.findFirst({ where: { id: st.financeId, systemId: ctx.systemId }, select: { ledgerAccountId: true } });
  const lines = (await db.accountBankStatementLine.findMany({ where: { systemId: ctx.systemId, statementId, status: { in: ["UNMATCHED", "SUGGESTED"] } }, orderBy: [{ txDate: "asc" }, { seq: "asc" }], select: { id: true, txDate: true, description: true, refNo: true, amountSatang: true, status: true, suggestedLineId: true, financeId: true, statementId: true } })) as LineRow[];
  const system = fin?.ledgerAccountId ? await listSystemEntries(ctx, { ledgerAccountId: fin.ledgerAccountId, periodKey: st.periodKey }) : [];
  const aliases = await db.accountBankContactAlias.findMany({ where: { systemId: ctx.systemId }, select: { alias: true, contactId: true } });
  const docIds = [...new Set(system.map((s) => s.documentId).filter((x): x is string => !!x))];
  const docContacts = new Map((await db.accountDocument.findMany({ where: { id: { in: docIds }, systemId: ctx.systemId }, select: { id: true, contactId: true } })).map((d) => [d.id, d.contactId]));
  const contactsOf = (desc: string): Set<string> => {
    const a = normalizeAlias(desc);
    return new Set(a ? aliases.filter((x) => a.includes(x.alias) || x.alias.includes(a)).map((x) => x.contactId) : []);
  };
  const otherFin = await db.accountFinance.findMany({ where: { systemId: ctx.systemId, id: { not: st.financeId } }, select: { id: true, name: true, accountNo: true } });
  const otherLines = otherFin.length ? await db.accountBankStatementLine.findMany({ where: { systemId: ctx.systemId, financeId: { in: otherFin.map((f) => f.id) }, status: { in: ["UNMATCHED", "SUGGESTED"] } }, select: { financeId: true, amountSatang: true, txDate: true } }) : [];
  let proposals = 0;
  const takenSys = new Set<string>();
  // ข้อเสนอเดิม (ยอดตรง ±3 วัน): ให้คะแนนทุกคู่ แล้วแจกจากแถวที่มั่นใจที่สุดก่อน (ชื่อ/เลขเอกสารตรงได้ก่อน — ไม่ใช่ตามลำดับวันที่)
  const scoreOf = (l: LineRow, s: (typeof system)[number], nCands: number) => {
    const names = contactsOf(l.description);
    const descLow = `${l.description} ${l.refNo ?? ""}`.toLowerCase();
    const refHit = !!(s.documentNo && descLow.includes(s.documentNo.toLowerCase())) || !!(l.refNo && s.docNo && s.docNo.toLowerCase() === l.refNo.toLowerCase());
    const cid = s.documentId ? docContacts.get(s.documentId) ?? null : null;
    const nameHit = !!cid && names.has(cid);
    const days = dayDiff(s.date, l.txDate);
    return { s, refHit, nameHit, days, c: confidenceOf({ days, refHit, nameHit, ambiguous: nCands > 1 }) };
  };
  const candsOf = (l: LineRow) => system.filter((s) => s.amountSatang === l.amountSatang && !s.reconciled && dayDiff(s.date, l.txDate) <= MATCH_DAY_WINDOW && !takenSys.has(s.lineId));
  const sugg = lines.filter((l) => l.status === "SUGGESTED");
  const best0 = new Map(sugg.map((l) => { const cs = candsOf(l); return [l.id, Math.max(0, ...cs.map((s) => scoreOf(l, s, cs.length).c))]; }));
  for (const l of [...sugg].sort((x, y) => (best0.get(y.id) ?? 0) - (best0.get(x.id) ?? 0))) {
    const cands = candsOf(l);
    const best = cands.map((s) => scoreOf(l, s, cands.length)).sort((a, b) => b.c - a.c || a.days - b.days)[0];
    if (!best) {
      await db.accountBankStatementLine.update({ where: { id: l.id }, data: { status: "UNMATCHED", suggestedLineId: null, suggestedEntryId: null, suggestedHint: null, suggestedConfidence: null } });
      l.status = "UNMATCHED";
      continue;
    }
    takenSys.add(best.s.lineId);
    const why = [`ยอดตรง`, best.days === 0 ? "วันเดียวกัน" : `ห่าง ${best.days} วัน`, best.refHit ? "เลขเอกสารตรง" : null, best.nameHit ? "ชื่อผู้โอนตรงกับผู้ติดต่อที่เคยยืนยัน" : null, cands.length > 1 ? `มีตัวเลือก ${cands.length} รายการ` : null].filter(Boolean).join(" · ");
    await db.accountBankStatementLine.update({ where: { id: l.id }, data: { suggestedLineId: best.s.lineId, suggestedEntryId: best.s.entryId, suggestedHint: why, suggestedConfidence: best.c, suggestedKind: null, suggestedDocumentId: null, suggestedFinanceId: null } });
  }
  for (const l of lines) {
    if (l.status !== "UNMATCHED") continue;
    const names = contactsOf(l.description);
    const descLow = `${l.description} ${l.refNo ?? ""}`.toLowerCase();
    // ไม่มีคู่ในสมุดรายวัน → ข้อเสนอสร้างรายการ
    let kind: string | null = null;
    let docId: string | null = null;
    let finId: string | null = null;
    let conf = 0;
    let why = "";
    const abs = Math.abs(l.amountSatang);
    const docs = await db.accountDocument.findMany({
      // audit 1214 S3-H1 ▸ หัวกลุ่ม (ใบวางบิล/ใบรวมจ่าย) ไม่ใช่ตัวเลือก — รับ/จ่ายผ่านปุ่มของกลุ่ม ◂
      where: { systemId: ctx.systemId, tenantId: ctx.tenantId, direction: l.amountSatang > 0 ? "OUT" : "IN", status: { in: [...OPEN] }, docType: { notIn: ["BILLING_NOTE", "COMBINED_PAYMENT"] } },
      select: { id: true, docNo: true, grandTotal: true, paidTotal: true, contactId: true },
      orderBy: { issueDate: "desc" },
      take: 300,
    });
    const docHits = docs.filter((d) => d.grandTotal - d.paidTotal === abs).map((d) => ({ d, refHit: !!(d.docNo && descLow.includes(d.docNo.toLowerCase())), nameHit: !!d.contactId && names.has(d.contactId) }));
    docHits.sort((a, b) => Number(b.refHit) + Number(b.nameHit) - (Number(a.refHit) + Number(a.nameHit)));
    if (docHits[0] && (docHits.length === 1 || docHits[0].refHit || docHits[0].nameHit)) {
      const h = docHits[0];
      kind = "DOCUMENT";
      docId = h.d.id;
      conf = Math.min(95, 40 + (docHits.length === 1 ? 15 : 0) + (h.refHit ? 25 : 0) + (h.nameHit ? 25 : 0));
      why = [`ยอดตรงกับยอดค้างของ ${h.d.docNo ?? "เอกสาร"}`, h.refHit ? "เลขเอกสารอยู่ในรายละเอียด" : null, h.nameHit ? "ชื่อผู้โอนตรงกับผู้ติดต่อที่เคยยืนยัน" : null, docHits.length > 1 ? `มีเอกสารยอดเท่ากัน ${docHits.length} ใบ` : null].filter(Boolean).join(" · ");
    } else if (l.amountSatang < 0 && FEE_RE.test(l.description)) {
      kind = "FEE";
      conf = 80;
      why = "รายละเอียดเป็นค่าธรรมเนียม/ค่าบริการธนาคาร";
    } else if (l.amountSatang > 0 && INTEREST_RE.test(l.description)) {
      kind = "INTEREST";
      conf = 80;
      why = "รายละเอียดเป็นดอกเบี้ยรับ";
    } else {
      const twin = otherLines.find((o) => o.amountSatang === -l.amountSatang && dayDiff(o.txDate, l.txDate) <= 1);
      const byNo = otherFin.find((f) => f.accountNo && f.accountNo.replace(/\D/g, "").length >= 4 && descLow.replace(/\D/g, "").includes(f.accountNo.replace(/\D/g, "").slice(-4)));
      const f = twin ? otherFin.find((x) => x.id === twin.financeId) : byNo;
      if (f) {
        kind = "TRANSFER";
        finId = f.id;
        conf = twin && byNo?.id === f.id ? 90 : twin ? 75 : 60;
        why = twin ? `มีรายการยอดตรงข้ามในบัญชี ${f.name} (ห่างไม่เกิน 1 วัน)` : `รายละเอียดมีเลขท้ายบัญชี ${f.name}`;
      }
    }
    if (kind) proposals += 1;
    await db.accountBankStatementLine.update({ where: { id: l.id }, data: { suggestedKind: kind, suggestedDocumentId: docId, suggestedFinanceId: finId, suggestedConfidence: kind ? conf : null, suggestedHint: kind ? why : null } });
  }
  const after = await db.accountBankStatementLine.groupBy({ by: ["status"], where: { systemId: ctx.systemId, statementId }, _count: { _all: true } });
  const n = (s: string) => after.find((r) => r.status === s)?._count._all ?? 0;
  return { ok: true, matched: n("MATCHED"), suggested: n("SUGGESTED"), proposals, unmatched: n("UNMATCHED") };
}

/** กดรับข้อเสนอของแถว (1 คลิก) — จับคู่/สร้างรายการแล้วจับคู่ · เรียนรู้ชื่อผู้โอนเมื่อมีผู้ติดต่อ */
export async function acceptProposal(ctx: Ctx, lineId: string, userId: string | null, can?: (action: string) => boolean): Promise<{ ok: true; action: string } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const l = await db.accountBankStatementLine.findFirst({ where: { id: lineId, systemId: ctx.systemId }, include: { statement: { select: { confirmedAt: true } } } });
  if (!l) return { ok: false, reason: "ไม่พบแถวรายการเดินบัญชี" };
  if (l.statement.confirmedAt) return { ok: false, reason: "เดือนนี้ยืนยันกระทบยอดแล้ว — เปิดกลับก่อน" };
  let action: string;
  let contactId: string | null = null;
  if (l.status === "SUGGESTED" && l.suggestedLineId) {
    const r = await manualMatch(ctx, { lineId, journalLineId: l.suggestedLineId, userId });
    if (!r.ok) return r;
    if (l.suggestedEntryId) {
      const e = await db.accountJournalEntry.findFirst({ where: { id: l.suggestedEntryId, systemId: ctx.systemId }, select: { refType: true, refId: true } });
      let docId: string | null = e?.refType === "AccountDocument" ? e.refId : null;
      if (e?.refType === "AccountDocumentPayment" && e.refId) docId = (await db.accountDocumentPayment.findFirst({ where: { id: e.refId, systemId: ctx.systemId }, select: { documentId: true } }))?.documentId ?? null;
      if (docId) contactId = (await db.accountDocument.findFirst({ where: { id: docId, systemId: ctx.systemId }, select: { contactId: true } }))?.contactId ?? null;
    }
    action = "MATCH";
  } else if (l.status === "UNMATCHED" && (l.suggestedKind === "FEE" || l.suggestedKind === "INTEREST")) {
    const r = await createEntryFromLine(ctx, { lineId, kind: l.suggestedKind as "FEE" | "INTEREST", userId });
    if (!r.ok) return r;
    action = l.suggestedKind;
  } else if (l.status === "UNMATCHED" && l.suggestedKind === "DOCUMENT" && l.suggestedDocumentId) {
    // audit 1214 S2-A (R3 กลาง 8) ▸ รับข้อเสนอ = บันทึกรับ/จ่ายเงินจริง ⇒ ต้องมีสิทธิ์บันทึกรับ/จ่าย + ดูเอกสารฝั่งนั้น (ไม่ใช่แค่สิทธิ์กระทบยอด) ◂
    if (can && !can("account.payment.record")) return { ok: false, reason: "ข้อเสนอนี้จะบันทึกรับ/จ่ายเงินของเอกสาร — ต้องมีสิทธิ์ \"บันทึกรับ/จ่ายเงิน\" ด้วย (ให้ผู้มีสิทธิ์เป็นผู้กดรับ หรือจับคู่เอง)" };
    const doc = await db.accountDocument.findFirst({ where: { id: l.suggestedDocumentId, systemId: ctx.systemId }, select: { id: true, grandTotal: true, paidTotal: true, contactId: true, status: true, docType: true } });
    if (doc && can) {
      const { docSideAction } = await import("./doc-side");
      if (!can(docSideAction("account.doc.view", doc.docType))) return { ok: false, reason: "ไม่พบเอกสารที่เสนอ" };
    }
    if (doc && (doc.docType === "BILLING_NOTE" || doc.docType === "COMBINED_PAYMENT")) return { ok: false, reason: "ข้อเสนอนี้ชี้ไปที่ใบวางบิล/ใบรวมจ่าย — รับ/จ่ายชำระผ่านปุ่มของกลุ่ม แล้วจับคู่รายการใหม่" }; // S3-H1 ◂
    if (!doc || !(OPEN as readonly string[]).includes(doc.status) || doc.grandTotal - doc.paidTotal !== Math.abs(l.amountSatang)) return { ok: false, reason: "เอกสารที่เสนอไม่มียอดค้างเท่าแถวนี้แล้ว — กดจับคู่ใหม่" };
    const { recordPayment } = await import("./service");
    // audit 1214 รอบ 2 (C8) ▸ เอกสารนี้มีคำขอ QR นิ่งที่รอชำระยอดเท่ากันในช่องทางนี้คำขอเดียว = คนยืนยันข้อเสนอของคำขอนั้น
    //   ⇒ บันทึกด้วยคีย์ของคำขอ (pp-req · กันซ้ำกับปุ่มยืนยันรับเงินของคำขอ) แล้วปิดคำขอ ◂
    const reqs = await db.accountPaymentRequest.findMany({ where: { systemId: ctx.systemId, documentId: doc.id, financeId: l.financeId, status: "PENDING", method: "PROMPTPAY_STATIC", amountSatang: Math.abs(l.amountSatang) }, select: { id: true } });
    const ppReq = reqs.length === 1 ? reqs[0]! : null;
    const { requestPaymentKey } = await import("./payment-request");
    const r = await recordPayment(ctx.tenantId, ctx.systemId, doc.id, { amount: Math.abs(l.amountSatang), paidAt: l.txDate, financeAccountId: l.financeId, createdById: userId, idempotencyKey: ppReq ? requestPaymentKey(ppReq.id) : `stmt-line:${l.id}`, note: `จากรายการเดินบัญชี ${l.description}`.slice(0, 200), ...(ppReq ? { channel: "PROMPTPAY" as const, paymentRequestId: ppReq.id } : {}) });
    if (!r.ok) return r;
    if (ppReq) await db.accountPaymentRequest.updateMany({ where: { id: ppReq.id, status: "PENDING" }, data: { status: "PAID", paidAt: l.txDate, paidAmountSatang: Math.abs(l.amountSatang), paymentId: r.paymentId ?? null, statementLineId: l.id } });
    contactId = doc.contactId;
    await autoMatch(ctx, l.statementId, userId);
    action = "PAYMENT";
  } else if (l.status === "UNMATCHED" && l.suggestedKind === "TRANSFER" && l.suggestedFinanceId) {
    // audit 1214 S2-A (R3 กลาง 8) ▸ โอนระหว่างบัญชีของร้าน = งานของผู้ดูแลช่องทางการเงิน ◂
    if (can && !can("account.finance.manage")) return { ok: false, reason: "ข้อเสนอนี้จะบันทึกโอนเงินระหว่างบัญชี — ต้องมีสิทธิ์ \"จัดการช่องทางการเงิน\" ด้วย" };
    const { transferBetweenFinance } = await import("./finance");
    const out = l.amountSatang < 0;
    const r = await transferBetweenFinance(ctx.tenantId, ctx.systemId, { transferId: `stmt-${l.id}`, fromId: out ? l.financeId : l.suggestedFinanceId, toId: out ? l.suggestedFinanceId : l.financeId, amount: Math.abs(l.amountSatang), date: l.txDate, note: `โอนระหว่างบัญชี (จากรายการเดินบัญชี)`, createdById: userId });
    if (!r.ok) return r;
    await autoMatch(ctx, l.statementId, userId);
    action = "TRANSFER";
  } else return { ok: false, reason: "แถวนี้ไม่มีข้อเสนอที่กดรับได้" };
  if (contactId) await learnAlias(ctx, contactId, l.description);
  await writeAudit({ tenantId: ctx.tenantId, actorId: userId, action: "account.reconcile.accept_proposal", targetType: "AccountBankStatementLine", targetId: lineId, after: { action, confidence: l.suggestedConfidence, kind: l.suggestedKind } });
  return { ok: true, action };
}

/** ย้อนการจับคู่ของแถว (1 คลิก) — แถวที่สร้างรายการแล้ว (CREATED) ย้อนด้วยการกลับรายการใบสำคัญที่หน้าสมุดรายวัน */
export async function undoMatch(ctx: Ctx, lineId: string, userId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  return unmatch(ctx, { lineId, userId });
}
