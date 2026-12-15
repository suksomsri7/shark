// ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — ตัวโหลด/บันทึก · ส่วนคำนวณล้วนอยู่ payment-file-shared.ts · design note ledger/wo-notes/T6.10.md
//   ต้นทาง: ใบรวมจ่าย (ใบลูกทุกใบที่ยังค้าง) หรือเลือกบันทึกซื้อ/ค่าใช้จ่ายที่ค้างจ่ายเอง
//   ยอดโอน = ยอดค้าง − ภาษีหัก ณ ที่จ่ายที่คาด (ค่าเริ่มของแผงจ่าย T3: บรรทัดที่ติดธงหัก · อัตราของบรรทัด/ตาราง · ผู้ขายเป็นตัวแทนหักภาษี = 0 · ไม่ถึงขั้นต่ำ = 0)
//   🔴 ระบบไม่ส่งไฟล์ไปธนาคาร ไม่โอนเงิน ไม่บันทึกการจ่าย — "จ่ายแล้ว" มาจากการบันทึกจ่ายจริง + กระทบยอดกับรายการเดินบัญชี (T6.3)
import { createHash } from "node:crypto";
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
import { resolveBookSettings, setSettings, type SettingsActor } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, PAYFILE_TEMPLATE_SCHEMA, type PayfileTemplate } from "@/lib/core/settings/defs/account";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { writeAudit } from "@/lib/core/audit";
import { paymentPanelData } from "./payment";
import { groupPanelData } from "./group";
import { whtForRemaining, minimumCheck } from "./wht-calc";
import { accountNow } from "./clock";
import { buildPayfile, checkPayee, PAYFILE_DEFAULT_TEMPLATE, type PayfileBuildError, type PayfileItem } from "./payment-file-shared";

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = { tenantId: string; systemId: string };
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

// ── แม่แบบ ──
export async function loadPayfileSettings(ctx: Ctx): Promise<{ templates: PayfileTemplate[]; debitAccount: string }> {
  const K = ACCOUNT_SETTING_KEYS;
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [K.payfileTemplates, K.payfileDebitAccount], ctx.systemId);
  const raw = r[K.payfileTemplates]?.value;
  const shop = Array.isArray(raw) ? raw.map((x) => PAYFILE_TEMPLATE_SCHEMA.safeParse(x)).filter((p) => p.success).map((p) => p.data!) : [];
  const templates = shop.some((t) => t.id === PAYFILE_DEFAULT_TEMPLATE.id) ? shop : [PAYFILE_DEFAULT_TEMPLATE, ...shop];
  const debit = r[K.payfileDebitAccount]?.value;
  return { templates, debitAccount: typeof debit === "string" ? debit : "" };
}

export async function savePayfileTemplates(actor: SettingsActor, ctx: Ctx, list: unknown[], debitAccount?: string): Promise<{ ok: true; templates: PayfileTemplate[] } | { ok: false; reason: string }> {
  const parsed = list.map((x) => PAYFILE_TEMPLATE_SCHEMA.safeParse(x));
  const bad = parsed.findIndex((p) => !p.success);
  if (bad >= 0) {
    const iss = parsed[bad]!.error!.issues[0];
    return { ok: false, reason: `แม่แบบที่ ${bad + 1}: ${iss?.path?.join(".") ?? ""} ${iss?.message ?? "ข้อมูลไม่ถูกต้อง"}`.trim() };
  }
  const rows = parsed.map((p) => p.data!);
  const ids = rows.map((r) => r.id);
  if (new Set(ids).size !== ids.length) return { ok: false, reason: "รหัสแม่แบบซ้ำกัน" };
  for (const t of rows) if (t.layout === "FIXED" && t.columns.some((c) => !c.width)) return { ok: false, reason: `แม่แบบ ${t.id}: ความกว้างคงที่ต้องกำหนดความกว้างทุกคอลัมน์` };
  const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [{ key: ACCOUNT_SETTING_KEYS.payfileTemplates, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: rows }];
  if (debitAccount !== undefined) changes.push({ key: ACCOUNT_SETTING_KEYS.payfileDebitAccount, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: debitAccount });
  const res = await setSettings(actor, { tenantId: ctx.tenantId }, changes);
  if (!res.ok) return { ok: false, reason: "บันทึกไม่สำเร็จ (ตรวจเลขบัญชีต้นทาง: ตัวเลขและขีดเท่านั้น)" };
  return { ok: true, templates: (await loadPayfileSettings(ctx)).templates };
}

// ── บัญชีรับเงินของผู้ติดต่อ ──
export type PayeeBank = { payBankCode: string | null; payBankName: string | null; payAccountNo: string | null; payAccountName: string | null };
export async function setContactPayeeBank(ctx: Ctx, contactId: string, input: Partial<PayeeBank>, actorId?: string | null): Promise<{ ok: true; payee: PayeeBank & { complete: boolean; missing: string[] } } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const c = await db.accountContact.findFirst({ where: { id: contactId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true } });
  if (!c) return { ok: false, reason: "ไม่พบผู้ติดต่อ" };
  const t = (v: string | null | undefined, max: number) => (v === undefined ? undefined : (v ?? "").trim().slice(0, max) || null);
  const data = { payBankCode: t(input.payBankCode, 10), payBankName: t(input.payBankName, 80), payAccountNo: t(input.payAccountNo, 30), payAccountName: t(input.payAccountName, 120) };
  if (data.payAccountNo && !/^[0-9 -]+$/.test(data.payAccountNo)) return { ok: false, reason: "เลขบัญชีใช้ได้เฉพาะตัวเลข ช่องว่าง และขีด" };
  const upd = await db.accountContact.update({ where: { id: contactId }, data, select: { payBankCode: true, payBankName: true, payAccountNo: true, payAccountName: true } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actorId ?? null, action: "account.contact.payee_bank", targetType: "AccountContact", targetId: contactId, after: { fields: Object.keys(data).filter((k) => (data as Record<string, unknown>)[k] !== undefined) } });
  const chk = checkPayee(upd);
  return { ok: true, payee: { ...upd, complete: chk.ok, missing: chk.missing } };
}

// ── รายการที่จะใส่ในไฟล์ ──
export type PayfileCandidate = {
  documentId: string;
  docNo: string | null;
  docLabel: string;
  contactId: string | null;
  contactName: string;
  grossSatang: number;
  whtSatang: number;
  whtRateBp: number;
  whtNote: string;
  amountSatang: number;
  payee: PayeeBank & { complete: boolean; missing: string[] };
  taxId: string | null;
  email: string | null;
  /** อยู่ในไฟล์รายการโอนอื่นที่ยังไม่ยกเลิก */
  inBatches: string[];
  problem: string | null;
};

/** ภาษีหัก ณ ที่จ่ายที่คาดของยอดค้างทั้งก้อน — ค่าเริ่มเดียวกับแผงจ่าย (T3) · ปรับได้ตอนบันทึกจ่ายจริง */
async function expectedWht(ctx: Ctx, docId: string) {
  const p = await paymentPanelData(ctx.tenantId, ctx.systemId, docId);
  if (!p) return null;
  const w = p.wht;
  let rate = 0;
  let note = "ไม่มีรายการที่ติดธงหัก ณ ที่จ่าย";
  if (w) {
    if (w.agent) note = "ผู้ขายเป็นตัวแทนหักภาษี — ร้านไม่หัก";
    else if (w.base.full <= 0) note = "ไม่มีฐานเงินได้ที่ต้องหัก";
    else if (w.docCode || (w.docRateBp ?? 0) > 0) {
      const code = w.docCode ?? w.defaultCode;
      const cell = w.rates[code]?.normal;
      rate = w.docRateBp ?? (cell && cell.method === "RATE" && cell.value !== null ? cell.value : 0);
      note = `อัตรา ${(rate / 100).toFixed(2).replace(/\.00$/, "")}% ของฐานก่อน VAT`;
      if (minimumCheck(w.contractTotal, w.minSatang, cell?.method === "PROGRESSIVE") === "BELOW") {
        rate = 0;
        note = "ยอดไม่ถึงขั้นต่ำที่ต้องหัก";
      }
    }
  }
  const r = w && rate > 0 ? whtForRemaining(p.outstanding, rate, w.base.full, w.grandTotal, w.paidBefore) : { wht: 0, cash: p.outstanding, base: 0 };
  return { p, rate, note, wht: r.wht, cash: r.cash };
}

async function activeBatchesOf(ctx: Ctx, docIds: string[], exceptFileId?: string): Promise<Map<string, string[]>> {
  const rows = await dbOf(ctx).accountPaymentFileItem.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId: { in: docIds }, file: { status: { not: "VOIDED" }, ...(exceptFileId ? { id: { not: exceptFileId } } : {}) } },
    select: { documentId: true, file: { select: { batchNo: true } } },
  });
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.documentId, [...(m.get(r.documentId) ?? []), r.file.batchNo]);
  return m;
}

export async function payfileCandidates(ctx: Ctx, input: { groupId?: string | null; docIds?: string[] }): Promise<{ ok: true; candidates: PayfileCandidate[]; groupDocNo: string | null } | { ok: false; reason: string }> {
  let ids = [...new Set(input.docIds ?? [])];
  let groupDocNo: string | null = null;
  if (input.groupId) {
    const g = await groupPanelData(ctx.tenantId, ctx.systemId, input.groupId);
    if (!g || g.docType !== "COMBINED_PAYMENT") return { ok: false, reason: "ไม่พบใบรวมจ่าย" };
    groupDocNo = g.docNo;
    ids = [...new Set([...ids, ...g.children.filter((c) => c.outstanding > 0).map((c) => c.id)])];
  }
  if (!ids.length) return { ok: false, reason: "ยังไม่ได้เลือกรายการที่จะจ่าย" };
  if (ids.length > 500) return { ok: false, reason: "เลือกได้ไม่เกิน 500 รายการต่อไฟล์" };
  const db = dbOf(ctx);
  const batches = await activeBatchesOf(ctx, ids);
  const out: PayfileCandidate[] = [];
  for (const id of ids) {
    const e = await expectedWht(ctx, id);
    if (!e) {
      out.push({ documentId: id, docNo: null, docLabel: "", contactId: null, contactName: "—", grossSatang: 0, whtSatang: 0, whtRateBp: 0, whtNote: "", amountSatang: 0, payee: { payBankCode: null, payBankName: null, payAccountNo: null, payAccountName: null, complete: false, missing: [] }, taxId: null, email: null, inBatches: [], problem: "ไม่พบเอกสาร" });
      continue;
    }
    const { p } = e;
    const doc = await db.accountDocument.findFirst({ where: { id: p.targetDocId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { contactId: true, contact: { select: { name: true, taxId: true, email: true, payBankCode: true, payBankName: true, payAccountNo: true, payAccountName: true } } } });
    const ct = doc?.contact ?? null;
    const payee = { payBankCode: ct?.payBankCode ?? null, payBankName: ct?.payBankName ?? null, payAccountNo: ct?.payAccountNo ?? null, payAccountName: ct?.payAccountName ?? null };
    const chk = checkPayee(payee);
    let problem: string | null = null;
    if (p.direction !== "IN") problem = "เป็นเอกสารฝั่งรับเงิน — ไฟล์รายการโอนใช้กับรายการที่ร้านต้องจ่าย";
    else if (!p.canRecord || p.outstanding <= 0) problem = "ไม่มียอดค้างจ่าย";
    else if (!doc?.contactId) problem = "เอกสารไม่มีผู้ติดต่อ (ผู้รับเงิน)";
    out.push({
      documentId: p.targetDocId,
      docNo: p.targetDocNo,
      docLabel: p.docLabel,
      contactId: doc?.contactId ?? null,
      contactName: ct?.name ?? p.contactName,
      grossSatang: p.outstanding,
      whtSatang: e.wht,
      whtRateBp: e.rate,
      whtNote: e.note,
      amountSatang: e.cash,
      payee: { ...payee, complete: chk.ok, missing: chk.missing },
      taxId: ct?.taxId ?? null,
      email: ct?.email ?? null,
      inBatches: batches.get(p.targetDocId) ?? [],
      problem,
    });
  }
  return { ok: true, candidates: out, groupDocNo };
}

// ── ตัวอย่าง / สร้างไฟล์ ──
export type PayfileInput = { groupId?: string | null; docIds?: string[]; templateId?: string; payDate?: string; acknowledge?: string[] };
export type PayfilePreview = {
  templateId: string;
  templateName: string;
  payDate: string;
  candidates: PayfileCandidate[];
  included: PayfileItem[];
  excluded: { documentId: string; docNo: string | null; reason: string }[];
  count: number;
  totalSatang: number;
  errors: PayfileBuildError[];
  fileName: string;
  content: string;
  warnings: LegalWarning[];
  groupDocNo: string | null;
};

async function nextBatchNo(ctx: Ctx, payDate: string): Promise<string> {
  const prefix = `PF${payDate.slice(0, 4)}${payDate.slice(5, 7)}-`;
  // เลขชุดผูกเดือนของวันที่โอน ⇒ นับไฟล์ที่วันที่โอนอยู่เดือนเดียวกัน (ไม่ค้นด้วยคำนำหน้า — fitness F15.4)
  const [y, m] = payDate.split("-").map(Number);
  const from = new Date(Date.UTC(y!, m! - 1, 1));
  const to = new Date(Date.UTC(y!, m!, 1));
  const n = await dbOf(ctx).accountPaymentFile.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, payDate: { gte: from, lt: to } } });
  return `${prefix}${String(n + 1).padStart(4, "0")}`;
}

export async function previewPayfile(ctx: Ctx, input: PayfileInput, batchNo?: string): Promise<{ ok: true; preview: PayfilePreview } | { ok: false; reason: string }> {
  const { templates, debitAccount } = await loadPayfileSettings(ctx);
  const t = templates.find((x) => x.id === (input.templateId ?? PAYFILE_DEFAULT_TEMPLATE.id));
  if (!t) return { ok: false, reason: "ไม่พบแม่แบบไฟล์" };
  const payDate = input.payDate && YMD.test(input.payDate) ? input.payDate : bkkYmd(accountNow());
  const c = await payfileCandidates(ctx, input);
  if (!c.ok) return c;
  const included: PayfileItem[] = [];
  const excluded: PayfilePreview["excluded"] = [];
  const warnings: LegalWarning[] = [legalWarning("PAYFILE_CUSTOM_FORMAT", { template: t.name })];
  const incompletePayees = new Set<string>();
  for (const x of c.candidates) {
    if (x.problem) {
      excluded.push({ documentId: x.documentId, docNo: x.docNo, reason: x.problem });
      continue;
    }
    if (!x.payee.complete) {
      excluded.push({ documentId: x.documentId, docNo: x.docNo, reason: `ข้อมูลบัญชีผู้รับไม่ครบ: ${x.payee.missing.join(" · ")}` });
      // audit 1214 H-17 — ผู้รับรายเดียวหลายใบ = แบนเนอร์เดียว (เดิมซ้ำทีละใบ) · รายการที่ถูกตัดยังแยกทีละใบใน excluded
      const payeeKey = `${x.contactId ?? x.contactName}|${x.payee.missing.join(" · ")}`;
      if (!incompletePayees.has(payeeKey)) {
        incompletePayees.add(payeeKey);
        warnings.push(legalWarning("PAYFILE_PAYEE_INCOMPLETE", { payee: x.contactName, missing: x.payee.missing.join(" · ") }));
      }
      continue;
    }
    if (x.amountSatang <= 0) {
      excluded.push({ documentId: x.documentId, docNo: x.docNo, reason: "ยอดโอนหลังหักภาษีเป็น 0" });
      continue;
    }
    included.push({
      seq: included.length + 1,
      documentId: x.documentId,
      docNo: x.docNo,
      contactId: x.contactId!,
      payeeName: x.payee.payAccountName!.trim(),
      bankCode: x.payee.payBankCode,
      bankName: x.payee.payBankName,
      accountNo: x.payee.payAccountNo!.trim(),
      taxId: x.taxId,
      email: x.email,
      grossSatang: x.grossSatang,
      whtSatang: x.whtSatang,
      amountSatang: x.amountSatang,
      reference: x.docNo ?? "",
    });
  }
  const dupDocs = c.candidates.filter((x) => x.inBatches.length && included.some((i) => i.documentId === x.documentId));
  if (dupDocs.length) warnings.push(legalWarning("PAYFILE_DUPLICATE", { docs: dupDocs.map((d) => d.docNo ?? d.documentId).join(", "), batch: [...new Set(dupDocs.flatMap((d) => d.inBatches))].join(", ") }));
  const built = buildPayfile(t, included, { batchNo: batchNo ?? "PREVIEW", payDate, debitAccount });
  return {
    ok: true,
    preview: { templateId: t.id, templateName: t.name, payDate, candidates: c.candidates, included, excluded, count: built.count, totalSatang: built.totalSatang, errors: built.errors, fileName: built.fileName, content: built.content, warnings, groupDocNo: c.groupDocNo },
  };
}

export type PayfileView = {
  id: string;
  batchNo: string;
  templateId: string;
  templateName: string;
  payDate: string;
  groupDocId: string | null;
  storedStatus: string;
  status: "PREPARED" | "SENT" | "PAID" | "VOIDED";
  itemCount: number;
  totalSatang: number;
  fileName: string;
  contentSha256: string;
  createdAt: string;
  sentAt: string | null;
  sentNote: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  items: { seq: number; documentId: string; docNo: string | null; payeeName: string; bankName: string | null; bankCode: string | null; accountNo: string; grossSatang: number; whtSatang: number; amountSatang: number; paid: boolean; reconciled: boolean }[];
};

/** สร้างไฟล์และเก็บไว้ (สถานะ "สร้างไฟล์แล้ว") — รายการที่อยู่ในไฟล์อื่นที่ยังไม่ยกเลิกต้องกดยืนยัน (PAYFILE_DUPLICATE) */
export async function preparePayfile(ctx: Ctx, input: PayfileInput, actorId?: string | null): Promise<{ ok: true; file: PayfileView } | { ok: false; reason: string; warnings?: LegalWarning[] }> {
  const payDate = input.payDate && YMD.test(input.payDate) ? input.payDate : bkkYmd(accountNow());
  const batchNo = await nextBatchNo(ctx, payDate);
  const pr = await previewPayfile(ctx, { ...input, payDate }, batchNo);
  if (!pr.ok) return pr;
  const p = pr.preview;
  if (!p.included.length) return { ok: false, reason: `ไม่มีรายการที่ใส่ในไฟล์ได้ — ${p.excluded.map((e) => `${e.docNo ?? "?"}: ${e.reason}`).join(" · ") || "ไม่มีรายการ"}` };
  if (p.errors.length) return { ok: false, reason: `ไฟล์ไม่ผ่านการตรวจ: ${p.errors.slice(0, 5).map((e) => `${e.seq ? `แถว ${e.seq} ` : ""}${e.field}: ${e.reason}`).join(" · ")}` };
  const dup = p.warnings.filter((w) => w.code === "PAYFILE_DUPLICATE");
  if (dup.length && !(input.acknowledge ?? []).includes("PAYFILE_DUPLICATE")) return { ok: false, reason: "รายการบางใบอยู่ในไฟล์รายการโอนอื่นแล้ว", warnings: dup };
  const { templates } = await loadPayfileSettings(ctx);
  const t = templates.find((x) => x.id === p.templateId)!;
  const sha = createHash("sha256").update(p.content, "utf8").digest("hex");
  const db = dbOf(ctx);
  const created = await db.accountPaymentFile.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      batchNo,
      templateId: t.id,
      template: t as unknown as Prisma.InputJsonValue,
      payDate: new Date(`${p.payDate}T00:00:00.000Z`),
      groupDocId: input.groupId ?? null,
      status: "PREPARED",
      itemCount: p.count,
      totalSatang: p.totalSatang,
      content: p.content,
      fileName: p.fileName,
      contentSha256: sha,
      createdById: actorId ?? null,
      items: {
        create: p.included.map((i) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, seq: i.seq, documentId: i.documentId, docNo: i.docNo, contactId: i.contactId, payeeName: i.payeeName, bankCode: i.bankCode, bankName: i.bankName, accountNo: i.accountNo, grossSatang: i.grossSatang, whtSatang: i.whtSatang, amountSatang: i.amountSatang })),
      },
    },
    select: { id: true },
  });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actorId ?? null, action: "account.payfile.prepare", targetType: "AccountPaymentFile", targetId: created.id, after: { batchNo, count: p.count, totalSatang: p.totalSatang, sha256: sha, ack: dup.length ? ["PAYFILE_DUPLICATE"] : [] } });
  return { ok: true, file: (await getPayfile(ctx, created.id))! };
}

/** จ่ายแล้ว/กระทบยอดแล้ว ต่อใบ — การจ่าย (ไม่ยกเลิก) หลังวันสร้างไฟล์ที่ JV ถูกจับคู่กับรายการเดินบัญชี (T6.3) */
async function paidState(ctx: Ctx, items: { documentId: string }[], since: Date): Promise<Map<string, { paid: boolean; reconciled: boolean }>> {
  const db = dbOf(ctx);
  const ids = items.map((i) => i.documentId);
  const pays = await db.accountDocumentPayment.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId: { in: ids }, voidedAt: null, createdAt: { gte: since } }, select: { documentId: true, entryId: true } });
  const entryIds = [...new Set(pays.map((p) => p.entryId).filter((x): x is string => !!x))];
  const matched = entryIds.length ? new Set((await db.accountBankStatementLine.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, matchedEntryId: { in: entryIds } }, select: { matchedEntryId: true } })).map((r) => r.matchedEntryId!)) : new Set<string>();
  const docs = await db.accountDocument.findMany({ where: { id: { in: ids }, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, grandTotal: true, paidTotal: true } });
  const m = new Map<string, { paid: boolean; reconciled: boolean }>();
  for (const d of docs) {
    const ps = pays.filter((p) => p.documentId === d.id);
    const paid = ps.length > 0 && d.paidTotal >= d.grandTotal;
    m.set(d.id, { paid, reconciled: paid && ps.every((p) => !!p.entryId && matched.has(p.entryId)) });
  }
  return m;
}

export async function getPayfile(ctx: Ctx, id: string): Promise<PayfileView | null> {
  const f = await dbOf(ctx).accountPaymentFile.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, include: { items: { orderBy: { seq: "asc" } } } });
  if (!f) return null;
  const st = await paidState(ctx, f.items, f.createdAt);
  const items = f.items.map((i) => ({ seq: i.seq, documentId: i.documentId, docNo: i.docNo, payeeName: i.payeeName, bankName: i.bankName, bankCode: i.bankCode, accountNo: i.accountNo, grossSatang: i.grossSatang, whtSatang: i.whtSatang, amountSatang: i.amountSatang, paid: st.get(i.documentId)?.paid ?? false, reconciled: st.get(i.documentId)?.reconciled ?? false }));
  const status: PayfileView["status"] = f.status === "VOIDED" ? "VOIDED" : items.length && items.every((i) => i.reconciled) ? "PAID" : f.status === "SENT" ? "SENT" : "PREPARED";
  const tpl = f.template as { name?: string };
  return {
    id: f.id,
    batchNo: f.batchNo,
    templateId: f.templateId,
    templateName: tpl?.name ?? f.templateId,
    payDate: f.payDate.toISOString().slice(0, 10),
    groupDocId: f.groupDocId,
    storedStatus: f.status,
    status,
    itemCount: f.itemCount,
    totalSatang: f.totalSatang,
    fileName: f.fileName,
    contentSha256: f.contentSha256,
    createdAt: f.createdAt.toISOString(),
    sentAt: f.sentAt?.toISOString() ?? null,
    sentNote: f.sentNote,
    voidedAt: f.voidedAt?.toISOString() ?? null,
    voidReason: f.voidReason,
    items,
  };
}

export async function payfileContent(ctx: Ctx, id: string): Promise<{ fileName: string; content: string; sha256: string } | null> {
  const f = await dbOf(ctx).accountPaymentFile.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { fileName: true, content: true, contentSha256: true } });
  return f ? { fileName: f.fileName, content: f.content, sha256: f.contentSha256 } : null;
}

export async function listPayfiles(ctx: Ctx, opts: { limit?: number } = {}): Promise<PayfileView[]> {
  const rows = await dbOf(ctx).accountPaymentFile.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, orderBy: { createdAt: "desc" }, take: Math.min(100, Math.max(1, opts.limit ?? 50)), select: { id: true } });
  const out: PayfileView[] = [];
  for (const r of rows) {
    const v = await getPayfile(ctx, r.id);
    if (v) out.push(v);
  }
  return out;
}

/** ผู้ใช้ทำเครื่องหมายว่าส่งไฟล์ให้ธนาคารเองแล้ว (ระบบไม่ได้ส่ง) — เฉพาะไฟล์สถานะ "สร้างแล้ว" */
export async function markPayfileSent(ctx: Ctx, id: string, note: string | null, actorId?: string | null): Promise<{ ok: true; file: PayfileView } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const f = await db.accountPaymentFile.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { status: true } });
  if (!f) return { ok: false, reason: "ไม่พบไฟล์รายการโอน" };
  if (f.status !== "PREPARED") return { ok: false, reason: f.status === "SENT" ? "ทำเครื่องหมายว่าส่งแล้วไปก่อนหน้านี้" : "ไฟล์นี้ถูกยกเลิกแล้ว" };
  await db.accountPaymentFile.update({ where: { id }, data: { status: "SENT", sentAt: accountNow(), sentById: actorId ?? null, sentNote: note?.trim().slice(0, 300) || null } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actorId ?? null, action: "account.payfile.mark_sent", targetType: "AccountPaymentFile", targetId: id, after: { note: note ?? null } });
  return { ok: true, file: (await getPayfile(ctx, id))! };
}

export async function voidPayfile(ctx: Ctx, id: string, reason: string, actorId?: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const f = await db.accountPaymentFile.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { status: true } });
  if (!f) return { ok: false, reason: "ไม่พบไฟล์รายการโอน" };
  if (f.status === "VOIDED") return { ok: false, reason: "ยกเลิกไปแล้ว" };
  const r = reason.trim();
  if (r.length < 3) return { ok: false, reason: "ระบุเหตุผลการยกเลิก" };
  await db.accountPaymentFile.update({ where: { id }, data: { status: "VOIDED", voidedAt: accountNow(), voidedById: actorId ?? null, voidReason: r.slice(0, 300) } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actorId ?? null, action: "account.payfile.void", targetType: "AccountPaymentFile", targetId: id, after: { reason: r } });
  return { ok: true };
}

/** บันทึกซื้อ/ค่าใช้จ่ายที่ยังค้างจ่าย (ฝั่งร้านจ่าย) ให้เลือกใส่ไฟล์ — ไม่รวมใบรวมจ่าย (เลือกใบรวมจ่ายผ่าน ?group=) */
export async function listPayableDocs(ctx: Ctx, opts: { limit?: number } = {}): Promise<{ id: string; docNo: string | null; docType: string; contactName: string | null; dueDate: string | null; outstanding: number; inBatches: string[] }[]> {
  const rows = await dbOf(ctx).accountDocument.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, direction: "IN", status: { in: ["AWAITING_PAYMENT", "PARTIAL"] }, docType: { notIn: ["COMBINED_PAYMENT", "BILLING_NOTE"] } },
    orderBy: [{ dueDate: "asc" }, { issueDate: "asc" }],
    take: Math.min(200, Math.max(1, opts.limit ?? 100)),
    select: { id: true, docNo: true, docType: true, dueDate: true, grandTotal: true, paidTotal: true, contact: { select: { name: true } } },
  });
  const batches = await activeBatchesOf(ctx, rows.map((r) => r.id));
  return rows
    .map((r) => ({ id: r.id, docNo: r.docNo, docType: r.docType, contactName: r.contact?.name ?? null, dueDate: r.dueDate ? bkkYmd(r.dueDate) : null, outstanding: Math.max(0, r.grandTotal - r.paidTotal), inBatches: batches.get(r.id) ?? [] }))
    .filter((r) => r.outstanding > 0);
}
