// ─────────────────────────────────────────────────────────────
// trips/agent-ledger.ts — ตัวเขียนสมุดบัญชีเอเจนซี่แหล่งเดียว + คำอนุมัติคืน/ปรับยอด + ตัวอ่าน · RUN TRIPS A1.5a1
// ใบสั่ง ledger/trips-briefs/A1.5.md §1.1 §1.4 §1.10 §4.2 §5.1 §5.3 (มติ §9 §10 ชนะ)
//
// 🔴 เจ้าของคำสั่ง (§5.1 · มติ Q-1) — ห้ามเขียนตารางเหล่านี้จากไฟล์อื่น:
//    AgentLedgerEntry  INSERT — ไฟล์นี้เท่านั้น (ต่อท้ายอย่างเดียว · ไม่มี UPDATE/DELETE ในโค้ด · ตัวกัน agent_ledger_entry_guard ในฐาน)
//    AgentBalance      INSERT (หัวสมุดแบบ lazy ON CONFLICT DO NOTHING) / UPDATE คำสั่งเดียวใต้ FOR UPDATE — ไฟล์นี้เท่านั้น (+ agency/accounts.ts createMany เดิม)
//    AgentCommission   ไม่แตะในรอบ a1 — INSERT/UPDATE = trips/agency-booking.ts · trips/agency-cancel.ts (a3/a4)
//    SellBasket        ไม่แตะในรอบ a1 — ตะกร้ายืนยันของเอเจนซี่ = trips/agency-booking.ts (a3)
//    AuditLog          แถว `agency.approval.consumed` (การใช้คำอนุมัติครั้งเดียว) — ไฟล์นี้ · audit USER ของบริการร้าน = agency/agent-money.ts (a2)
// 🔴 คำอนุมัติสองขั้น (มติ §12 U-1): ผู้เรียกเรียก verifyAgentLedgerApproval (นอก tx · facade approval) แล้วส่งใบพิสูจน์ในรายการ (`approval`) —
//    ตัวเขียนไม่เรียก facade และไม่ขอการเชื่อมต่ออื่นเลย (ยกเว้น logOps ของทาง INTEGRITY)
// 🔴 ลำดับล็อก (§4.1 · มติ §11 R-4 · §12 U-1): ผู้กระทำ STAFF/SYSTEM → L0 AgentAccount อ่านไม่ล็อก → ใบพิสูจน์ (บริสุทธิ์ + อ่าน ApprovalRequest บน tx) →
//    หัวสมุด INSERT ON CONFLICT → 2f หัวสมุด FOR UPDATE (หลังชั้นอื่นทั้งหมดของผู้เรียก) → กันซ้ำ → guard → SAVEPOINT → advisory approval:<id> + แถว consumed (tx เดียวกัน) →
//    UPDATE หัวสมุด → INSERT รายการ (คืนไม่ครบ ⇒ ROLLBACK TO SAVEPOINT แล้วโยน) · ขณะถือ 2f ไม่ขอการเชื่อมต่อที่สอง (ยกเว้น logOps ของทาง INTEGRITY) · ไม่มีทางใดถือ 2f แล้วขอชั้นต่ำกว่า
// 🔴 replay (มติ §11 R-7): คีย์เดิม + ทุกช่องเดิม ⇒ entries[].replayed = true + id/seq ของแถวเดิม · balanceSatang/lastSeq = ค่าปัจจุบันของหัวสมุด (ไม่ใช่ค่าหลังรายการเดิม)
// 🔴 ตัวเขียนไม่ตรวจสถานะบัญชี (มติ §10 ข้อ 10) — ตรวจแค่บัญชีอยู่ร้านเดียวกัน · ประตูสถานะ = บริการ a2 / ทางยืนยัน a3
// 🔴 คีย์กันซ้ำเก็บตามที่ได้รับทุกตัวอักษร (มติ §10 ข้อ 3) — ผู้เรียกเติม prefix (st: charge: pay:rem: cxl:) · ค่าผิดรูป ⇒ VALIDATION + field ก่อนแตะฐาน
// 🔴 ไม่ใช้ prisma ดิบ (F5) · ไม่ import agency · ไม่ลงบัญชี V2 (§3) · ไม่มี any
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { requestBindings, submitForApproval } from "@/lib/modules/approval";
import type { SellResult } from "@/lib/core/sellable";
import { CapacityAbort, asTx, parseCtx, sellFail, type Ctx, type Failure, type Tx } from "./capacity";
import { FACADE_KINDS, INT4_MAX, KIND_SIGN, LEDGER_REASON_TH, MONEY_IN_KINDS, REASON_CODES, REASON_MAX, TENDERS, agentLedgerEntityId, referenceOk, type LedgerKind } from "./agent-ledger-core";
import { allocateStatements, allocationLeftoverOf } from "./agent-statement-core"; // TRIPS A1.6a1 ◂

type Rec = Record<string, unknown>;
type Code = Failure["code"];
const fail = (code: Code, reason?: string, extra: Rec = {}): Failure => sellFail(code, reason ? { reason, ...extra } : Object.keys(extra).length ? extra : undefined, reason ? LEDGER_REASON_TH[reason] : undefined);
function abort(code: Code, reason?: string, extra: Rec = {}): never {
  throw new CapacityAbort(code, reason ? { reason, ...extra } : Object.keys(extra).length ? extra : undefined);
}
const APPROVAL_CONSUMED = "agency.approval.consumed";
const ENTITY_TYPE: Readonly<Record<string, string>> = { REFUND_TO_AGENT: "agency.ledger.refund", ADJUSTMENT: "agency.ledger.adjust" };
/** ชนิดของการจอง (§1.1 · เขียนได้จากใน modules/trips เท่านั้น — a3/a4) · ช่องอ้างอิงบังคับต่อชนิด = เงาของ refs/cancel/bookingref/unit CHECK */
const BOOKING_REFS: Readonly<Partial<Record<LedgerKind, readonly string[]>>> = {
  CHARGE: ["bookingId", "unitId"], CHARGE_PASS_THROUGH: ["bookingId", "unitId"], CANCELLATION: ["bookingId", "unitId", "refEntryId"],
  COMMISSION_NETTED: ["bookingId", "unitId", "commissionId"], COMMISSION_VAT: ["bookingId", "unitId", "commissionId"], WHT_GROSSUP: ["bookingId", "unitId", "commissionId"],
};
const FIELDS = ["kind", "amountSatang", "unitId", "tender", "reference", "receivedAt", "approvalId", "reasonCode", "reason", "idempotencyKey", "bookingKind", "bookingId", "commissionId", "refEntryId", "approval"] as const;
/** ช่องที่ชนิดนั้นใช้ได้ (นอกเหนือ kind/amountSatang/idempotencyKey/unitId) — ช่องอื่นที่มีค่า ⇒ VALIDATION REFS */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  PAYMENT: ["tender", "reference", "receivedAt"], WALLET_TOPUP: ["tender", "reference", "receivedAt"], REFUND_TO_AGENT: ["tender", "reference", "receivedAt", "approvalId", "reasonCode", "reason", "approval"],
  ADJUSTMENT: ["approvalId", "reasonCode", "reason", "approval"],
};

export type LedgerEntryIn = {
  kind: string; amountSatang: number; idempotencyKey: string; unitId?: string | null; tender?: string | null; reference?: string | null; receivedAt?: Date | string | null;
  approvalId?: string | null; reasonCode?: string | null; reason?: string | null; bookingKind?: string | null; bookingId?: string | null; commissionId?: string | null; refEntryId?: string | null; approval?: ApprovalProof | null;
};
/** ใบพิสูจน์คำอนุมัติ (มติ §12 U-1) — ได้จาก verifyAgentLedgerApproval ที่ผู้เรียกเรียก "ก่อนเปิด tx" · ข้อมูลล้วน */
export type ApprovalProof = { approvalId: string; entityId: string; decidedById: string };
type Entry = { kind: LedgerKind; amountSatang: number; idempotencyKey: string; unitId: string | null; tender: string | null; reference: string | null; receivedAt: Date | null;
  approvalId: string | null; reasonCode: string | null; reason: string | null; bookingKind: string | null; bookingId: string | null; commissionId: string | null; refEntryId: string | null; proof: ApprovalProof | null };
export type LedgerGuard = (before: { balanceSatang: bigint }) => string | null;
/** replayed: true ⇒ id/seq = แถวเดิม · balanceSatang/lastSeq = หัวสมุดปัจจุบันเสมอ (ทั้งครั้งแรกและ replay · R-7) */
export type PostLedgerValue = { entries: { id: string; seq: number; kind: string; amountSatang: number; replayed: boolean }[]; balanceSatang: number; lastSeq: number };

/** ตรวจรูปทั้งชุดก่อนแตะฐาน (§4.2) — ลำดับ: จำนวน → ชนิด → ยอด → ศูนย์ → เครื่องหมาย → ช่องอ้างอิง → รูปค่า · คืนรายการที่ทำให้เป็นรูปเดียว */
function shapeOf(raw: unknown, bookingKinds: boolean): Entry[] {
  const list = (raw as Rec | null)?.entries;
  if (!Array.isArray(list) || list.length < 1 || list.length > (bookingKinds ? 6 : 4)) return abort("VALIDATION", undefined, { field: "entries" });
  const out: Entry[] = [];
  for (const it of list as unknown[]) {
    const e = (it !== null && typeof it === "object" ? it : {}) as Rec;
    const has = (k: string) => e[k] !== undefined && e[k] !== null;
    const kind = String(e.kind ?? "") as LedgerKind;
    // TRIPS A1.5a3 ▸ ทางการจอง: PAYMENT ที่มี bookingId (รับยอดส่ง · pay:rem:) = ชนิดของการจอง (facade ยังปฏิเสธ) ◂
    const bookPay = bookingKinds && kind === "PAYMENT" && has("bookingId");
    const facade = !bookPay && (FACADE_KINDS as readonly string[]).includes(kind);
    if (!facade && !bookPay && !(bookingKinds && BOOKING_REFS[kind])) abort("VALIDATION", "KIND_NOT_ALLOWED", { field: "kind" });
    const extra = Object.keys(e).find((k) => !(FIELDS as readonly string[]).includes(k) && e[k] !== undefined);
    if (extra) abort("VALIDATION", undefined, { field: extra });
    const amt = e.amountSatang;
    if (typeof amt !== "number" || !Number.isInteger(amt) || Math.abs(amt) > INT4_MAX) abort("VALIDATION", undefined, { field: "amountSatang" });
    const amount = amt as number;
    if (amount === 0) abort("VALIDATION", "ZERO", { field: "amountSatang" });
    const sign = KIND_SIGN[kind];
    if ((sign === 1 && amount < 0) || (sign === -1 && amount > 0)) abort("VALIDATION", "SIGN", { field: "amountSatang" });
    const need = facade ? [...(MONEY_IN_KINDS.includes(kind) ? ["tender", "receivedAt", "unitId"] : []), ...(ENTITY_TYPE[kind] ? ["approvalId", "reasonCode"] : []), ...(kind === "ADJUSTMENT" ? ["reason"] : [])] : bookPay ? ["bookingId", "unitId", "tender", "receivedAt"] : (BOOKING_REFS[kind] ?? []);
    const miss = need.find((k) => !has(k));
    if (miss) abort("VALIDATION", "REFS", { field: miss });
    const okExtra = facade ? ALLOWED[kind] : bookPay ? ["tender", "reference", "receivedAt", "bookingKind", "bookingId"] : ["bookingKind", "bookingId", "commissionId", "refEntryId"];
    const stray = ["tender", "reference", "receivedAt", "approvalId", "reasonCode", "reason", "bookingKind", "bookingId", "commissionId", "refEntryId", "approval"].find((k) => has(k) && !okExtra.includes(k));
    if (stray) abort("VALIDATION", "REFS", { field: stray });
    const str = (k: string, max: number) => {
      if (!has(k)) return null;
      if (typeof e[k] !== "string" || !(e[k] as string).trim() || (e[k] as string).length > max) abort("VALIDATION", undefined, { field: k });
      return e[k] as string;
    };
    const tender = str("tender", 20), reference = str("reference", 40), reasonCode = str("reasonCode", 40), reason = str("reason", REASON_MAX);
    if (tender !== null && !(TENDERS as readonly string[]).includes(tender)) abort("VALIDATION", undefined, { field: "tender" });
    if (reference !== null && !referenceOk(reference)) abort("VALIDATION", "REFERENCE_FORMAT", { field: "reference" });
    if (reasonCode !== null && !(REASON_CODES as readonly string[]).includes(reasonCode)) abort("VALIDATION", undefined, { field: "reasonCode" });
    const at = has("receivedAt") ? new Date(e.receivedAt as string | Date) : null;
    if (at && !Number.isFinite(at.getTime())) abort("VALIDATION", undefined, { field: "receivedAt" });
    const key = e.idempotencyKey;
    if (typeof key !== "string" || !/^[\x21-\x7e]{1,200}$/.test(key)) abort("VALIDATION", undefined, { field: "idempotencyKey" });
    if (has("bookingKind") && e.bookingKind !== "TRIP") abort("VALIDATION", undefined, { field: "bookingKind" });
    if (facade && ENTITY_TYPE[kind] && !has("approval")) abort("VALIDATION", "REFS", { field: "approval" }); // U-1: ใบพิสูจน์จาก verifyAgentLedgerApproval (ตรวจหลังรูปค่าอื่น)
    const pr = (has("approval") ? e.approval : null) as Rec | null;
    if (pr !== null && (typeof pr !== "object" || !["approvalId", "entityId", "decidedById"].every((k) => typeof pr[k] === "string" && (pr[k] as string).length > 0 && (pr[k] as string).length <= 200) || pr.approvalId !== e.approvalId)) abort("VALIDATION", undefined, { field: "approval" });
    const proof = pr ? { approvalId: String(pr.approvalId), entityId: String(pr.entityId), decidedById: String(pr.decidedById) } : null;
    out.push({ kind, amountSatang: amount, idempotencyKey: key as string, unitId: str("unitId", 128), tender, reference, receivedAt: at, approvalId: str("approvalId", 128), reasonCode, reason,
      bookingKind: has("bookingId") ? "TRIP" : null, bookingId: str("bookingId", 128), commissionId: str("commissionId", 128), refEntryId: str("refEntryId", 128), proof });
  }
  if (new Set(out.map((x) => x.idempotencyKey)).size !== out.length) abort("VALIDATION", undefined, { field: "idempotencyKey" });
  return out;
}
const same = (a: Entry, r: Rec, agentAccountId: string) =>
  r.agentAccountId === agentAccountId && r.kind === a.kind && Number(r.amountSatang) === a.amountSatang && (r.unitId ?? null) === a.unitId && (r.tender ?? null) === a.tender &&
  (r.reference ?? null) === a.reference && (r.receivedAt instanceof Date ? r.receivedAt.getTime() : null) === (a.receivedAt?.getTime() ?? null) && (r.approvalId ?? null) === a.approvalId &&
  (r.reasonCode ?? null) === a.reasonCode && (r.reason ?? null) === a.reason && (r.bookingId ?? null) === a.bookingId && (r.commissionId ?? null) === a.commissionId && (r.refEntryId ?? null) === a.refEntryId;

/** หัวสมุดเพี้ยน (M-3) ⇒ OpsEvent ERROR (การเชื่อมต่อแยก — อยู่รอดหลัง rollback) แล้ว STATE_CONFLICT INTEGRITY */
async function integrity(tenantId: string, agentAccountId: string, what: string, extra: Rec = {}): Promise<never> {
  await logOps("ERROR", "trips.agent-ledger", `agent ledger INTEGRITY ${what} ${agentAccountId}`, { tenantId, detail: JSON.stringify({ rule: what, agentAccountId, ...extra }) });
  return abort("STATE_CONFLICT", "INTEGRITY");
}
/** ชนิดของ unique ที่ชน (23505) ในสาย error ของ Prisma/adapter/pg (เดินทุกข้อความ) · ไม่ใช่ unique ⇒ null */
function uniqueHit(e: unknown): "SEQ" | "IDEM" | "OTHER" | null {
  const seen = new Set<unknown>(), parts: string[] = [], stack: unknown[] = [e];
  while (stack.length && seen.size < 64) {
    const x = stack.pop();
    if (!x || typeof x !== "object" || seen.has(x)) continue;
    seen.add(x);
    for (const k of Object.getOwnPropertyNames(x)) { const v = (x as Rec)[k]; if (typeof v === "string") parts.push(v); else if (v && typeof v === "object") stack.push(v); }
  }
  const s = parts.join(" ");
  if (!/23505|P2002|duplicate key value|Unique constraint/i.test(s)) return null;
  return /AgentLedgerEntry_agentAccountId_seq_key|agentAccountId,seq/.test(s) ? "SEQ" : /AgentLedgerEntry_tenantId_idempotencyKey_key|tenantId,idempotencyKey/.test(s) ? "IDEM" : "OTHER";
}

/** แกนตัวเขียน (§4.2) — รายการผ่าน shapeOf แล้วเท่านั้น · ทางเข้า = postAgentLedgerInTx (facade) / postBookingLedgerInTx (ภายใน trips · a3/a4) */
async function writeLedgerInTx(t: Tx, c: Ctx, agentAccountId: string, entries: Entry[], guard?: LedgerGuard): Promise<PostLedgerValue> {
  const tenantId = c.tenantId;
  if (c.actor.kind !== "STAFF" && c.actor.kind !== "SYSTEM") abort("FORBIDDEN"); // R-3
  if (c.actor.kind !== "STAFF" && entries.some((e) => e.approvalId !== null)) abort("FORBIDDEN", "APPROVAL_STAFF_ONLY");
  const actorId = c.actor.kind === "STAFF" ? c.actor.userId : `system:${c.actor.job}`;
  // L0: บัญชีของร้านนี้ (ไม่ล็อก · ไม่พบ ⇒ NOT_FOUND และไม่สร้างหัวสมุดให้ id ร้านอื่น)
  const acc = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AgentAccount" WHERE "id" = ${agentAccountId} AND "tenantId" = ${tenantId}`;
  if (!acc.length) abort("NOT_FOUND");
  const units = [...new Set(entries.map((e) => e.unitId).filter((u): u is string => u !== null))];
  if (units.length) {
    const n = await t.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "BusinessUnit" WHERE "tenantId" = ${tenantId} AND "id" = ANY(${units}::text[])`;
    if ((n[0]?.n ?? 0) !== units.length) abort("VALIDATION", undefined, { field: "unitId" });
  }
  // TRIPS A1.5a3 ▸ m-7: ช่องอ้างอิงของการจองต้องเป็นของร้าน + บัญชีนี้ (ไม่ตรง/ไม่มี ⇒ STATE_CONFLICT REFS_OWNER ข้อความเดียว) ◂
  for (const e of entries) {
    if (e.bookingId === null) continue;
    const own = await t.$queryRaw<{ b: boolean; c: boolean; r: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM "TripBooking" x WHERE x."id" = ${e.bookingId} AND x."tenantId" = ${tenantId} AND x."agentAccountId" = ${agentAccountId} AND x."unitId" = ${e.unitId}) AS "b",
        (${e.commissionId}::text IS NULL OR EXISTS (SELECT 1 FROM "AgentCommission" x WHERE x."id" = ${e.commissionId} AND x."tenantId" = ${tenantId} AND x."agentAccountId" = ${agentAccountId} AND x."bookingId" = ${e.bookingId})) AS "c",
        (${e.refEntryId}::text IS NULL OR EXISTS (SELECT 1 FROM "AgentLedgerEntry" x WHERE x."id" = ${e.refEntryId} AND x."tenantId" = ${tenantId} AND x."agentAccountId" = ${agentAccountId} AND x."bookingId" = ${e.bookingId})) AS "r"`;
    if (!own[0]?.b || !own[0].c || !own[0].r) abort("STATE_CONFLICT", "REFS_OWNER");
  }
  // U-1: ใบพิสูจน์ตรวจบน tx นี้เท่านั้น (ไม่เรียก facade/ไม่ขอการเชื่อมต่อที่สอง) ก่อนแตะหัวสมุด — ใต้ 2f เหลือ advisory + แถว consumed
  const approvals = [...entries].filter((x) => x.approvalId !== null).sort((a, b) => String(a.approvalId).localeCompare(String(b.approvalId)));
  for (const e of approvals) await proofCheckTx(t, c, agentAccountId, e);
  await t.$executeRaw`INSERT INTO "AgentBalance" ("agentAccountId", "tenantId", "updatedAt") VALUES (${agentAccountId}, ${tenantId}, ${c.clock.iso}::timestamp) ON CONFLICT ("agentAccountId") DO NOTHING`;
  // L1 = ชั้น 2f
  const head = (await t.$queryRaw<{ b: string; lastSeq: number; version: number }[]>`
    SELECT "balanceSatang"::text AS "b", "lastSeq", "version" FROM "AgentBalance" WHERE "agentAccountId" = ${agentAccountId} AND "tenantId" = ${tenantId} FOR UPDATE`)[0];
  if (!head) return integrity(tenantId, agentAccountId, "HEAD_TENANT");
  // L2 กันซ้ำทุกคีย์ของชุด (ทั้งร้าน)
  const keys = entries.map((e) => e.idempotencyKey);
  const found = await t.$queryRaw<Rec[]>`SELECT * FROM "AgentLedgerEntry" WHERE "tenantId" = ${tenantId} AND "idempotencyKey" = ANY(${keys}::text[])`;
  if (found.length) {
    const byKey = new Map(found.map((r) => [String(r.idempotencyKey), r]));
    if (found.length !== entries.length || !entries.every((e) => { const r = byKey.get(e.idempotencyKey); return r !== undefined && same(e, r, agentAccountId); })) abort("IDEMPOTENCY_CONFLICT");
    return { entries: entries.map((e) => { const r = byKey.get(e.idempotencyKey) as Rec; return { id: String(r.id), seq: Number(r.seq), kind: e.kind, amountSatang: e.amountSatang, replayed: true }; }), balanceSatang: Number(head.b), lastSeq: head.lastSeq };
  }
  const ahead = await t.$queryRaw<{ seq: number }[]>`SELECT "seq" FROM "AgentLedgerEntry" WHERE "agentAccountId" = ${agentAccountId} AND "seq" > ${head.lastSeq} LIMIT 1`;
  if (ahead.length) return integrity(tenantId, agentAccountId, "SEQ", { lastSeq: head.lastSeq });
  // guard ใต้ 2f (มติ §10 ข้อ 12) — บริสุทธิ์ · เหตุ ⇒ STATE_CONFLICT ไม่มีแถว
  const why = guard ? guard({ balanceSatang: BigInt(head.b) }) : null;
  if (why) abort("STATE_CONFLICT", why);
  // R-4: SAVEPOINT ครอบ consumed + UPDATE หัวสมุด + INSERT — ผู้เรียกที่จับ CapacityAbort แล้วทำต่อไม่ได้หัวสมุด/คำอนุมัติเพี้ยน
  await t.$executeRaw`SAVEPOINT agent_ledger_write`;
  const undo = async () => { await t.$executeRaw`ROLLBACK TO SAVEPOINT agent_ledger_write`; };
  for (const e of approvals) await consumeApprovalTx(t, c, agentAccountId, e);
  // L4 หัวสมุด (รุ่นซ้ำซ้อนใต้ FOR UPDATE = เข็มขัด)
  const sum = entries.reduce((s, e) => s + BigInt(e.amountSatang), BigInt(0));
  const upd = await t.$queryRaw<{ b: string; lastSeq: number }[]>`
    UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + ${sum.toString()}::bigint, "lastSeq" = "lastSeq" + ${entries.length}, "version" = "version" + 1, "updatedAt" = ${c.clock.iso}::timestamp
    WHERE "agentAccountId" = ${agentAccountId} AND "tenantId" = ${tenantId} AND "version" = ${head.version} RETURNING "balanceSatang"::text AS "b", "lastSeq"`;
  if (!upd[0]) {
    await undo();
    return integrity(tenantId, agentAccountId, "VERSION");
  }
  // L5 รายการ seq = lastSeq−n+1 … lastSeq · คีย์ที่ผู้อื่นเพิ่งได้ (คนละเอเจนซี่ · คนละล็อก) ⇒ ON CONFLICT ⇒ IDEMPOTENCY_CONFLICT
  const ids = entries.map(() => `ale_${randomUUID().replace(/-/g, "")}`);
  const first = upd[0].lastSeq - entries.length + 1;
  const rows = entries.map((e, i) => Prisma.sql`(${ids[i]}, ${tenantId}, ${agentAccountId}, ${e.unitId}, ${first + i}, ${e.kind}, ${e.amountSatang}, ${e.bookingKind}, ${e.bookingId}, ${e.commissionId},
    ${e.refEntryId}, ${e.approvalId}, ${e.reason}, ${e.idempotencyKey}, ${actorId}, ${c.clock.iso}::timestamp, ${e.tender}, ${e.reference}, ${e.receivedAt?.toISOString() ?? null}::timestamp, ${e.reasonCode})`);
  let inserted: { id: string }[];
  try {
    inserted = await t.$queryRaw<{ id: string }[]>`INSERT INTO "AgentLedgerEntry" ("id", "tenantId", "agentAccountId", "unitId", "seq", "kind", "amountSatang", "bookingKind", "bookingId", "commissionId",
      "refEntryId", "approvalId", "reason", "idempotencyKey", "actorId", "createdAt", "tender", "reference", "receivedAt", "reasonCode")
      VALUES ${Prisma.join(rows)} ON CONFLICT ("tenantId", "idempotencyKey") DO NOTHING RETURNING "id"`;
  } catch (e) {
    await undo().catch(() => undefined);
    const hit = uniqueHit(e);
    if (hit === "SEQ") return integrity(tenantId, agentAccountId, "SEQ_23505", { lastSeq: head.lastSeq });
    if (hit === "IDEM") abort("IDEMPOTENCY_CONFLICT");
    throw e;
  }
  if (inserted.length !== entries.length) {
    await undo();
    abort("IDEMPOTENCY_CONFLICT");
  }
  await t.$executeRaw`RELEASE SAVEPOINT agent_ledger_write`;
  return { entries: entries.map((e, i) => ({ id: ids[i], seq: first + i, kind: e.kind, amountSatang: e.amountSatang, replayed: false })), balanceSatang: Number(upd[0].b), lastSeq: upd[0].lastSeq };
}

/**
 * U-1 ใน tx: entityId คิดซ้ำจากรายการ = ใบพิสูจน์ (บริสุทธิ์) · แถว ApprovalRequest ของร้านนี้มีจริง + APPROVED + ผูกตรง ·
 * ผู้ตัดสินจริง = ApprovalDecision ล่าสุดของคำขอ (มติ §13 A-12 · ไม่เชื่อ decidedById ในใบพิสูจน์) ≠ ผู้บันทึก — คิวรีอ่านเดียวบน tx
 */
async function proofCheckTx(t: Tx, c: Ctx, agentAccountId: string, e: Entry): Promise<void> {
  const p = e.proof as ApprovalProof;
  const entityId = agentLedgerEntityId({ kind: e.kind, tenantId: c.tenantId, agentAccountId, unitId: e.unitId, amountSatang: e.amountSatang, reasonCode: String(e.reasonCode), idempotencyKey: e.idempotencyKey });
  if (p.entityId !== entityId) abort("FORBIDDEN", "APPROVAL_MISMATCH");
  if (c.actor.kind !== "STAFF") abort("FORBIDDEN", "APPROVAL_STAFF_ONLY");
  const row = (await t.$queryRaw<{ status: string; entityType: string; entityId: string; unitId: string | null; amountSatang: number | null; decided: boolean; self: boolean }[]>`
    SELECT r."status"::text AS "status", r."entityType", r."entityId", r."unitId", r."amountSatang",
      EXISTS (SELECT 1 FROM "ApprovalDecision" x WHERE x."requestId" = r."id" AND x."tenantId" = r."tenantId") AS "decided",
      EXISTS (SELECT 1 FROM "ApprovalDecision" x WHERE x."requestId" = r."id" AND x."tenantId" = r."tenantId" AND x."decidedById" = ${c.actor.userId}) AS "self"
    FROM "ApprovalRequest" r WHERE r."id" = ${p.approvalId} AND r."tenantId" = ${c.tenantId}`)[0];
  if (!row) abort("NOT_FOUND");
  if (row.status !== "APPROVED" || !row.decided) abort("FORBIDDEN", "APPROVAL_NOT_APPROVED");
  if (row.entityType !== ENTITY_TYPE[e.kind] || row.entityId !== entityId || (row.unitId ?? null) !== e.unitId || row.amountSatang !== Math.abs(e.amountSatang)) abort("FORBIDDEN", "APPROVAL_MISMATCH");
  if (row.self) abort("FORBIDDEN", "APPROVAL_SELF"); // มติ §15 W-1: ผู้บันทึกต้องไม่ใช่ผู้ตัดสินคนใดของคำขอ (หลายขั้น)
}
/** §1.10 ใช้ครั้งเดียว (ใต้ 2f · tx เดียวกัน): advisory approval:<id> → ไม่มีแถว agency.approval.consumed ⇒ เขียนแถวนั้น · มี ⇒ APPROVAL_USED */
async function consumeApprovalTx(t: Tx, c: Ctx, agentAccountId: string, e: Entry): Promise<void> {
  const id = e.approvalId as string;
  const userId = c.actor.kind === "STAFF" ? c.actor.userId : null;
  await t.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips.booking.v1'), hashtext(${`approval:${id}`}))`;
  const used = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AuditLog" WHERE "action" = ${APPROVAL_CONSUMED} AND "tenantId" = ${c.tenantId} AND "targetId" = ${id} LIMIT 1`;
  if (used.length) abort("FORBIDDEN", "APPROVAL_USED");
  await t.auditLog.create({
    data: { tenantId: c.tenantId, unitId: e.unitId ?? c.unitId, actorType: userId ? "USER" : "SYSTEM", actorId: userId, action: APPROVAL_CONSUMED, targetType: "ApprovalRequest", targetId: id,
      after: { agentAccountId, kind: e.kind, amountSatang: e.amountSatang } },
  });
}

/**
 * facade (§5.3): บันทึกรายการของร้าน 1–4 รายการ (WALLET_TOPUP PAYMENT REFUND_TO_AGENT ADJUSTMENT) ใน tx ของผู้เรียก — ผู้เรียกถือชั้นอื่นทั้งหมดก่อนเรียก (นี่คือ 2f)
 * ผลพลาด ⇒ โยน CapacityAbort (rollback ทั้ง tx ของผู้เรียก) · guard (มติ §10 ข้อ 12) ส่งได้ทาง opts หรือช่อง input.guard
 */
export async function postAgentLedgerInTx(tx: unknown, ctx: unknown, input: unknown, opts?: { guard?: LedgerGuard }): Promise<PostLedgerValue> {
  const t = asTx(tx);
  const p = parseCtx(ctx);
  if (!p.ok) return abort(p.code, typeof p.details?.reason === "string" ? p.details.reason : undefined);
  const raw = (input !== null && typeof input === "object" ? input : {}) as Rec;
  const extra = Object.keys(raw).find((k) => !["agentAccountId", "entries", "guard"].includes(k));
  if (extra || typeof raw.agentAccountId !== "string" || !raw.agentAccountId.trim() || raw.agentAccountId.length > 128) abort("VALIDATION", undefined, { field: extra ?? "agentAccountId" });
  const entries = shapeOf(raw, false);
  const guard = opts?.guard ?? (typeof raw.guard === "function" ? (raw.guard as LedgerGuard) : undefined);
  return writeLedgerInTx(t, p.c, raw.agentAccountId as string, entries, guard);
}
/** TRIPS A1.5a3 ▸ เลขอ้างอิงนี้เคยอยู่ในสมุดของเอเจนซี่นี้ (คำเตือน REFERENCE_SEEN · ไม่บล็อก · OQ132) — อ่านบน tx ของผู้เรียก ◂ */
export async function referenceSeenTx(t: Tx, tenantId: string, agentAccountId: string, reference: string | null | undefined): Promise<boolean> {
  if (!reference) return false;
  const r = await t.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "AgentLedgerEntry" WHERE "tenantId" = ${tenantId} AND "agentAccountId" = ${agentAccountId} AND "reference" = ${reference} LIMIT 1`;
  return r.length > 0;
}
/** ชนิดของการจอง (ชุด CHARGE · PAYMENT ของรับยอดส่ง · CANCELLATION) — ผู้เรียกใน modules/trips เท่านั้น (a3/a4) · ไม่ส่งออกจาก index */
export async function postBookingLedgerInTx(t: Tx, c: Ctx, agentAccountId: string, entries: LedgerEntryIn[], guard?: LedgerGuard): Promise<PostLedgerValue> {
  return writeLedgerInTx(t, c, agentAccountId, shapeOf({ entries }, true), guard);
}

// ═══════════════ §1.10 ตรวจคำอนุมัติก่อนเปิด tx (มติ §12 U-1) ═══════════════
const VERIFY = z.object({ agentAccountId: z.string().trim().min(1).max(128), entry: z.object({ kind: z.enum(["REFUND_TO_AGENT", "ADJUSTMENT"]), amountSatang: z.number().int().min(-INT4_MAX).max(INT4_MAX),
  unitId: z.string().trim().min(1).max(128).nullable().optional(), approvalId: z.string().trim().min(1).max(128), reasonCode: z.enum(REASON_CODES), idempotencyKey: z.string().regex(/^[\x21-\x7e]{1,200}$/) }) });
/**
 * ผู้เรียก (บริการ a2) เรียก "ก่อนเปิด tx" ที่จะเรียก postAgentLedgerInTx — อ่านผ่าน facade approval (นอก tx): ผูกคำขอ · APPROVED · ตรงรายการ (entityId R-1) · ผู้อนุมัติ ≠ ผู้บันทึก (STAFF)
 * ผล = ใบพิสูจน์ { approvalId, entityId, decidedById } ⇒ ใส่ในรายการเป็น `approval` · คำอนุมัติร้านอื่น/ไม่มี ⇒ NOT_FOUND
 */
export async function verifyAgentLedgerApproval(ctx: unknown, input: unknown): Promise<SellResult<ApprovalProof>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (c.actor.kind !== "STAFF") return fail("FORBIDDEN", "APPROVAL_STAFF_ONLY");
  const v = VERIFY.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: v.error.issues[0]?.path.join(".") || "(root)" });
  const { agentAccountId, entry: e } = v.data;
  const id = e.approvalId;
  const bind = (await requestBindings({ tenantId: c.tenantId }, [id]))[id];
  if (!bind) return fail("NOT_FOUND");
  if (bind.status !== "APPROVED") return fail("FORBIDDEN", "APPROVAL_NOT_APPROVED");
  const entityId = agentLedgerEntityId({ kind: e.kind, tenantId: c.tenantId, agentAccountId, unitId: e.unitId ?? null, amountSatang: e.amountSatang, reasonCode: e.reasonCode, idempotencyKey: e.idempotencyKey });
  if (bind.entityType !== ENTITY_TYPE[e.kind] || bind.entityId !== entityId || (bind.unitId ?? null) !== (e.unitId ?? null) || bind.amountSatang !== Math.abs(e.amountSatang)) return fail("FORBIDDEN", "APPROVAL_MISMATCH");
  // มติ §15 W-1: ผู้ตัดสินคนใดของคำขอ (ทุกขั้น) = ผู้บันทึก ⇒ APPROVAL_SELF — อ่านนอก tx (tenantDb · facade approval ไม่มีตัวอ่านทุกคำตัดสิน)
  const dec = (await (tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx).$queryRaw<{ last: string | null; self: boolean }[]>`
    SELECT (SELECT x."decidedById" FROM "ApprovalDecision" x WHERE x."requestId" = ${id} AND x."tenantId" = ${c.tenantId} ORDER BY x."createdAt" DESC, x."id" DESC LIMIT 1) AS "last",
      EXISTS (SELECT 1 FROM "ApprovalDecision" x WHERE x."requestId" = ${id} AND x."tenantId" = ${c.tenantId} AND x."decidedById" = ${c.actor.userId}) AS "self"`)[0];
  if (!dec?.last) return fail("FORBIDDEN", "APPROVAL_NOT_APPROVED");
  if (dec.self) return fail("FORBIDDEN", "APPROVAL_SELF");
  return { ok: true, value: { approvalId: id, entityId, decidedById: dec.last } };
}

// ═══════════════ §1.10 ขอคำอนุมัติ ═══════════════
const REQ = z.strictObject({ agentAccountId: z.string().trim().min(1).max(128), kind: z.enum(["REFUND_TO_AGENT", "ADJUSTMENT"]), unitId: z.string().trim().min(1).max(128).nullable().optional(),
  amountSatang: z.number().int().min(-INT4_MAX).max(INT4_MAX), reasonCode: z.enum(REASON_CODES), idempotencyKey: z.string().regex(/^[\x21-\x7e]{1,200}$/) });
/** ขอคำอนุมัติคืนยอด/ปรับยอด (STAFF · idempotencyKey = คีย์ของรายการสมุดที่จะบันทึกด้วยคำอนุมัตินี้ · R-1) — ร้านไม่มีนโยบาย (autoApproved) ⇒ FORBIDDEN APPROVAL_POLICY_REQUIRED (ค่าปลอดภัย OQ120 OQ122) */
export async function requestAgentLedgerApproval(ctx: unknown, input: unknown): Promise<SellResult<{ requestId: string; entityId: string }>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (c.actor.kind !== "STAFF") return fail("FORBIDDEN");
  const v = REQ.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  const i = v.data;
  if (i.amountSatang === 0 || (i.kind === "REFUND_TO_AGENT" && i.amountSatang < 0)) return fail("VALIDATION", i.amountSatang === 0 ? "ZERO" : "SIGN", { field: "amountSatang" });
  if (i.kind === "REFUND_TO_AGENT" && !i.unitId) return fail("VALIDATION", "REFS", { field: "unitId" });
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const acc = await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AgentAccount" WHERE "id" = ${i.agentAccountId} AND "tenantId" = ${c.tenantId}`;
  const unit = i.unitId ? await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BusinessUnit" WHERE "id" = ${i.unitId} AND "tenantId" = ${c.tenantId}` : [{ id: "" }];
  if (!acc.length || !unit.length) return fail("NOT_FOUND");
  const entityId = agentLedgerEntityId({ kind: i.kind, tenantId: c.tenantId, agentAccountId: i.agentAccountId, unitId: i.unitId ?? null, amountSatang: i.amountSatang, reasonCode: i.reasonCode, idempotencyKey: i.idempotencyKey });
  const r = await submitForApproval({ tenantId: c.tenantId }, { entityType: ENTITY_TYPE[i.kind], entityId, unitId: i.unitId ?? null, amountSatang: Math.abs(i.amountSatang), requestedById: c.actor.userId });
  if (!("requestId" in r)) return fail("FORBIDDEN", "APPROVAL_POLICY_REQUIRED");
  return { ok: true, value: { requestId: r.requestId, entityId } };
}

// ═══════════════ ตัวอ่าน (§5.3 · STAFF/SYSTEM · บัญชีร้านอื่น = NOT_FOUND ข้อความเดียวกับไม่มี) ═══════════════
async function readerOf(ctx: unknown, agentAccountId: unknown): Promise<{ db: Tx; c: Ctx; acc: string } | Failure> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  if (p.c.actor.kind !== "STAFF" && p.c.actor.kind !== "SYSTEM") return fail("FORBIDDEN");
  if (typeof agentAccountId !== "string" || !agentAccountId.trim() || agentAccountId.length > 128) return fail("VALIDATION", undefined, { field: "agentAccountId" });
  const db = tenantDb({ tenantId: p.c.tenantId, unitId: p.c.unitId }) as unknown as Tx;
  const acc = await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AgentAccount" WHERE "id" = ${agentAccountId} AND "tenantId" = ${p.c.tenantId}`;
  return acc.length ? { db, c: p.c, acc: agentAccountId } : fail("NOT_FOUND");
}
// ═══════════════ TRIPS A1.6a1 ▸ ใบแจ้งยอด: ผูก/ปลด statementId · ยอดเรียกเก็บ (ใบสั่ง A1.6 §2.4 · มติ R1‴ R3 R5 R6 R10 · F1–F5) ═══════════════
// 🔴 ตัวเขียนสมุด (writeLedgerInTx) ไม่รู้จักใบ — ไม่ refresh สถานะใบ (R6) · ไม่ตั้ง settledAt (R3) · ไม่มี settlesStatementId (R5)
// 🔴 ผูก/ปลดเรียกได้เฉพาะผู้ถือ 2f ของเอเจนซี่นั้น (lockLedgerHeadInTx) — แถว AgentStatement + ตัวนับ ST:* = ลูกของ 2f (R10)
/** 2f: ล็อกหัวสมุด (FOR UPDATE · ไม่สร้างหัวสมุด) · ไม่มีหัวสมุด ⇒ null (ยังไม่มีรายการ) */
export async function lockLedgerHeadInTx(t: Tx, tenantId: string, agentAccountId: string): Promise<{ balanceSatang: bigint; lastSeq: number } | null> {
  const h = (await t.$queryRaw<{ b: string; lastSeq: number }[]>`
    SELECT "balanceSatang"::text AS "b", "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = ${agentAccountId} AND "tenantId" = ${tenantId} FOR UPDATE`)[0];
  return h ? { balanceSatang: BigInt(h.b), lastSeq: h.lastSeq } : null;
}
/** ผูกแถวที่ยังไม่ผูก (seq ≤ maxSeq · createdAt < periodEnd) เข้าใบ — คืนจำนวนแถวที่ผูก (ผู้เรียกเทียบกับที่ SELECT ไว้) */
export async function bindStatementEntriesInTx(t: Tx, c: Ctx, i: { agentAccountId: string; statementId: string; maxSeq: number; periodEnd: Date }): Promise<number> {
  const r = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentLedgerEntry" SET "statementId" = ${i.statementId}
    WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${i.agentAccountId} AND "statementId" IS NULL AND "seq" <= ${i.maxSeq} AND "createdAt" < ${i.periodEnd.toISOString()}::timestamp
    RETURNING "id"`;
  return r.length;
}
/** ปลดทุกแถวของใบที่ VOID แล้ว (ตัวกันในฐานยอมเฉพาะเมื่อใบเดิม VOID) — คืนจำนวนแถว · กรอง agentAccountId ให้ใช้ดัชนี (agentAccountId, statementId) (F1) */
export async function unbindVoidStatementInTx(t: Tx, c: Ctx, i: { agentAccountId: string; statementId: string }): Promise<number> {
  const r = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentLedgerEntry" SET "statementId" = NULL WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${i.agentAccountId} AND "statementId" = ${i.statementId}
      AND EXISTS (SELECT 1 FROM "AgentStatement" s WHERE s."id" = ${i.statementId} AND s."tenantId" = ${c.tenantId} AND s."agentAccountId" = ${i.agentAccountId} AND s."status" = 'VOID')
    RETURNING "id"`;
  return r.length;
}
export type StatementBillingRow = { id: string; status: string; version: number; chargeSatang: number; paidSatang: number; dueAt: Date };
const CS_SQL = Prisma.sql`('CHARGE', 'CHARGE_PASS_THROUGH', 'COMMISSION_NETTED', 'COMMISSION_VAT', 'WHT_GROSSUP')`;
/**
 * ยอดเรียกเก็บของเอเจนซี่ในคิวรีเดียว (snapshot เดียว · m-6 · ยอดรวมคิดใน SQL · F2) ตาม R1‴ (มติรอบ 4):
 *  แถวเปิด = statementId IS NULL (ดัชนี unbilled) ∪ แถวของใบร่างใบเดียว (R2 · ดัชนี agentAccountId+statementId)
 *  เดบิตเปิดสุทธิ = Σ แถวเปิดที่เป็นชุด CHARGE / ยอดบวก / CANCELLATION ≤ 0 ของการจองที่ชุด CHARGE เปิด + Σ CANCELLATION ≤ 0 ที่ผูกใบออกแล้วของการจองที่ชุด CHARGE เปิด (m-2)
 *  charge_k = Σ ชุด CHARGE + ยอดบวก ที่ผูกใบ k + Σ CANCELLATION ≤ 0 (ผูกที่ใดก็ได้) ของการจองที่ชุด CHARGE ผูกใบ k · B = max(0, balance − เดบิตเปิดสุทธิ)
 *  ทุกซับคิวรีของสมุดกรอง agentAccountId (F1) · ไม่ส่งแถวสมุดออกมา
 */
export async function statementBillingOfTx(t: Tx, tenantId: string, agentAccountId: string): Promise<{ balanceSatang: number; billedSatang: number; openDebitSatang: number; statements: StatementBillingRow[] }> {
  const r = (await t.$queryRaw<{ bal: string | null; od: string; sts: { id: string; status: string; version: number; charge: string; paid: string; dueAt: string }[] }[]>`
    WITH d AS (
      SELECT s."id" FROM "AgentStatement" s WHERE s."tenantId" = ${tenantId} AND s."agentAccountId" = ${agentAccountId} AND s."status" = 'DRAFT'
    ), op AS (
      SELECT e."kind", e."amountSatang", e."bookingId" FROM "AgentLedgerEntry" e WHERE e."agentAccountId" = ${agentAccountId} AND e."statementId" IS NULL AND e."tenantId" = ${tenantId}
      UNION ALL
      SELECT e."kind", e."amountSatang", e."bookingId" FROM "AgentLedgerEntry" e JOIN d ON e."statementId" = d."id" WHERE e."agentAccountId" = ${agentAccountId} AND e."tenantId" = ${tenantId}
    ), ob AS (
      SELECT DISTINCT op."bookingId" FROM op WHERE op."bookingId" IS NOT NULL AND op."kind" IN ${CS_SQL}
    ), iss AS (
      SELECT s."id", s."status", s."version", s."paidSatang", s."dueAt", s."periodTo", s."createdAt" FROM "AgentStatement" s
      WHERE s."tenantId" = ${tenantId} AND s."agentAccountId" = ${agentAccountId} AND s."status" IN ('ISSUED', 'PARTIAL', 'PAID')
    )
    SELECT (SELECT b."balanceSatang"::text FROM "AgentBalance" b WHERE b."agentAccountId" = ${agentAccountId} AND b."tenantId" = ${tenantId}) AS "bal",
      ((SELECT COALESCE(sum(op."amountSatang"), 0) FROM op WHERE op."kind" IN ${CS_SQL} OR op."amountSatang" > 0 OR (op."kind" = 'CANCELLATION' AND op."bookingId" IN (SELECT ob."bookingId" FROM ob)))
        + (SELECT COALESCE(sum(c."amountSatang"), 0) FROM "AgentLedgerEntry" c JOIN iss ON c."statementId" = iss."id"
            WHERE c."agentAccountId" = ${agentAccountId} AND c."kind" = 'CANCELLATION' AND c."amountSatang" <= 0 AND c."bookingId" IN (SELECT ob."bookingId" FROM ob)))::text AS "od",
      COALESCE((SELECT json_agg(json_build_object('id', iss."id", 'status', iss."status", 'version', iss."version", 'paid', iss."paidSatang"::text,
          'dueAt', to_char(iss."dueAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'charge', ((SELECT COALESCE(sum(e."amountSatang"), 0) FROM "AgentLedgerEntry" e
                       WHERE e."agentAccountId" = ${agentAccountId} AND e."statementId" = iss."id" AND (e."kind" IN ${CS_SQL} OR e."amountSatang" > 0))
                   + (SELECT COALESCE(sum(c."amountSatang"), 0) FROM "AgentLedgerEntry" c
                       WHERE c."agentAccountId" = ${agentAccountId} AND c."kind" = 'CANCELLATION' AND c."amountSatang" <= 0
                         AND c."bookingId" IN (SELECT x."bookingId" FROM "AgentLedgerEntry" x WHERE x."agentAccountId" = ${agentAccountId} AND x."statementId" = iss."id" AND x."kind" IN ${CS_SQL})))::text)
          ORDER BY iss."periodTo", iss."createdAt", iss."id") FROM iss), '[]'::json) AS "sts"`)[0];
  const bal = Number(r?.bal ?? 0);
  return {
    balanceSatang: bal, billedSatang: Math.max(0, bal - Number(r?.od ?? 0)), openDebitSatang: Number(r?.od ?? 0), // A1.6a2: เดบิตเปิดสุทธิ = unbilled ของรายงานอายุ (ตัวอ่านเพิ่ม · สูตรเดิม)
    statements: (r?.sts ?? []).map((s) => ({ id: s.id, status: s.status, version: Number(s.version), chargeSatang: Number(s.charge), paidSatang: Number(s.paid), dueAt: new Date(s.dueAt) })),
  };
}
/** การกระจายของใบ ณ ตอนอ่าน (R6) · ยอดเหลือหลังกระจาย ⇒ leftoverSatang > 0 (F5 · ผู้เรียกตัดสิน INTEGRITY) */
export async function statementAllocationOfTx(t: Tx, tenantId: string, agentAccountId: string): Promise<{ balanceSatang: number; openDebitSatang: number; billedSatang: number; leftoverSatang: number; rows: (StatementBillingRow & { allocSatang: number; calcPaidSatang: number; calcStatus: string })[] }> {
  const f = await statementBillingOfTx(t, tenantId, agentAccountId);
  const charges = f.statements.map((s) => ({ id: s.id, chargeSatang: s.chargeSatang }));
  const al = allocateStatements(f.billedSatang, charges);
  return { balanceSatang: f.balanceSatang, openDebitSatang: f.openDebitSatang, billedSatang: f.billedSatang, leftoverSatang: allocationLeftoverOf(f.billedSatang, charges), rows: f.statements.map((s, i) => ({ ...s, allocSatang: al[i]!.allocSatang, calcPaidSatang: al[i]!.paidSatang, calcStatus: al[i]!.status })) };
}
/** F5: ยอดเหลือหลังกระจาย = ข้อมูลเพี้ยน ⇒ OpsEvent ERROR + STATE_CONFLICT INTEGRITY (ทางเขียน) */
export async function statementIntegrityTx(tenantId: string, agentAccountId: string, leftoverSatang: number): Promise<void> {
  if (leftoverSatang > 0) await integrity(tenantId, agentAccountId, "STATEMENT_LEFTOVER", { leftoverSatang });
}
/**
 * ค้างเกินกำหนด (§1.2 · มติ §10 ข้อ 14 · A1.6 R6 · OA-12) = มีใบ ISSUED/PARTIAL/PAID ที่ alloc > 0 และ dueAt < now
 * F2: ไม่มีใบออกแล้วที่ dueAt < now ⇒ false ทันที (ไม่อ่านสมุด · ครอบเอเจนซี่จ่ายทันที/กระเป๋า) · ไม่งั้นคิดจากยอดเรียกเก็บ (R1‴) + allocateStatements — ไม่อ่านแคช
 * ยอดเหลือหลังกระจาย (F5 · ไม่ควรเกิด) ⇒ OpsEvent ERROR และถือว่าค้าง (ทางอ่าน/ด่านยืนยัน ไม่โยน)
 */
export async function agentOverdueOfTx(t: Tx, tenantId: string, agentAccountId: string, now: Date): Promise<boolean> {
  const due = await t.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "AgentStatement" WHERE "tenantId" = ${tenantId} AND "agentAccountId" = ${agentAccountId}
    AND "status" IN ('ISSUED', 'PARTIAL', 'PAID') AND "dueAt" < ${now.toISOString()}::timestamp LIMIT 1`;
  if (!due.length) return false;
  const a = await statementAllocationOfTx(t, tenantId, agentAccountId);
  if (a.leftoverSatang > 0) {
    await logOps("ERROR", "trips.agent-ledger", `agent statement INTEGRITY STATEMENT_LEFTOVER ${agentAccountId}`, { tenantId, detail: JSON.stringify({ rule: "STATEMENT_LEFTOVER", agentAccountId, leftoverSatang: a.leftoverSatang }) });
    return true;
  }
  return a.rows.some((s) => s.allocSatang > 0 && s.dueAt.getTime() < now.getTime());
}
// ◂ TRIPS A1.6a1
export type AgentLedgerFacts = { balanceSatang: number; lastSeq: number; lastEntryAt: Date | null; overdue: boolean; pendingDocs: number };
export async function agentLedgerFactsOf(ctx: unknown, input: unknown): Promise<SellResult<AgentLedgerFacts>> {
  const r = await readerOf(ctx, (input as Rec | null)?.agentAccountId);
  if ("ok" in r) return r;
  // มติ §15 W-4: unitIds (ผู้จำกัดหน่วย) ⇒ pendingDocs นับเฉพาะหน่วยเหล่านั้น
  const uRaw = (input as Rec | null)?.unitIds;
  const unitIds = Array.isArray(uRaw) && uRaw.every((u) => typeof u === "string") ? (uRaw as string[]) : null;
  const head = (await r.db.$queryRaw<{ b: string; lastSeq: number }[]>`SELECT "balanceSatang"::text AS "b", "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = ${r.acc} AND "tenantId" = ${r.c.tenantId}`)[0];
  const agg = (await r.db.$queryRaw<{ at: Date | null; docs: number }[]>`SELECT max("createdAt") AS "at", count(*) FILTER (WHERE "accountDocId" IS NULL AND "kind" IN ('PAYMENT', 'WALLET_TOPUP', 'REFUND_TO_AGENT') AND (${unitIds}::text[] IS NULL OR "unitId" = ANY(${unitIds}::text[])))::int AS "docs"
    FROM "AgentLedgerEntry" WHERE "agentAccountId" = ${r.acc} AND "tenantId" = ${r.c.tenantId}`)[0];
  return { ok: true, value: { balanceSatang: Number(head?.b ?? 0), lastSeq: head?.lastSeq ?? 0, lastEntryAt: agg?.at ?? null, overdue: await agentOverdueOfTx(r.db, r.c.tenantId, r.acc, r.c.clock.now), pendingDocs: agg?.docs ?? 0 } };
}
const DOCS = z.object({ unitIds: z.array(z.string().min(1).max(128)).max(200).optional(), cursor: z.string().max(200).nullable().optional(), limit: z.number().int().min(1).max(200).default(100) });
export type PendingLedgerDoc = { entryId: string; agentAccountId: string; seq: number; kind: string; amountSatang: number; unitId: string | null; tender: string | null; receivedAt: Date | null; createdAt: Date };
/** คิวเอกสารเงินเอเจนซี่รอออก (§3.1 · ดัชนี docs_pending): แถวรับ/เติม/คืนที่ accountDocId ว่างของร้านนี้ · เรียง createdAt, id · cursor = id ของแถวสุดท้าย */
export async function pendingLedgerDocsOf(ctx: unknown, input: unknown): Promise<SellResult<{ rows: PendingLedgerDoc[]; nextCursor: string | null }>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  if (p.c.actor.kind !== "STAFF" && p.c.actor.kind !== "SYSTEM") return fail("FORBIDDEN");
  const v = DOCS.safeParse(input ?? {});
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  const { unitIds, cursor, limit } = v.data;
  const db = tenantDb({ tenantId: p.c.tenantId, unitId: p.c.unitId }) as unknown as Tx;
  const rows = await db.$queryRaw<PendingLedgerDoc[]>`
    SELECT e."id" AS "entryId", e."agentAccountId", e."seq", e."kind", e."amountSatang", e."unitId", e."tender", e."receivedAt", e."createdAt" FROM "AgentLedgerEntry" e
    WHERE e."tenantId" = ${p.c.tenantId} AND e."accountDocId" IS NULL AND e."kind" IN ('PAYMENT', 'WALLET_TOPUP', 'REFUND_TO_AGENT')
      ${unitIds ? Prisma.sql`AND e."unitId" = ANY(${unitIds}::text[])` : Prisma.empty}
      ${cursor ? Prisma.sql`AND (e."createdAt", e."id") > (SELECT c."createdAt", c."id" FROM "AgentLedgerEntry" c WHERE c."id" = ${cursor} AND c."tenantId" = ${p.c.tenantId})` : Prisma.empty}
    ORDER BY e."createdAt", e."id" LIMIT ${limit + 1}`;
  const page = rows.slice(0, limit);
  return { ok: true, value: { rows: page, nextCursor: rows.length > limit ? (page.at(-1)?.entryId ?? null) : null } };
}
const PAGE = z.object({ agentAccountId: z.string(), beforeSeq: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(100).default(50), unitIds: z.array(z.string().min(1).max(128)).max(200).optional() });
export type AgentLedgerRow = { id: string; seq: number; kind: string; amountSatang: number; unitId: string | null; bookingId: string | null; bookingCode: string | null; commissionId: string | null;
  tender: string | null; reference: string | null; receivedAt: Date | null; reasonCode: string | null; createdAt: Date; statementId: string | null };
export async function agentLedgerPageOf(ctx: unknown, input: unknown): Promise<SellResult<{ rows: AgentLedgerRow[]; nextBeforeSeq: number | null }>> {
  const v = PAGE.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  const r = await readerOf(ctx, v.data.agentAccountId);
  if ("ok" in r) return r;
  const { beforeSeq, limit, unitIds } = v.data;
  const rows = await r.db.$queryRaw<AgentLedgerRow[]>`
    SELECT e."id", e."seq", e."kind", e."amountSatang", e."unitId", e."bookingId", b."code" AS "bookingCode", e."commissionId", e."tender", e."reference", e."receivedAt", e."reasonCode", e."createdAt", e."statementId"
    FROM "AgentLedgerEntry" e LEFT JOIN "TripBooking" b ON b."id" = e."bookingId" AND b."tenantId" = e."tenantId"
    WHERE e."agentAccountId" = ${r.acc} AND e."tenantId" = ${r.c.tenantId} ${beforeSeq ? Prisma.sql`AND e."seq" < ${beforeSeq}` : Prisma.empty}
      ${unitIds ? Prisma.sql`AND e."unitId" = ANY(${unitIds}::text[])` : Prisma.empty}
    ORDER BY e."seq" DESC LIMIT ${limit + 1}`;
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  return { ok: true, value: { rows: page, nextBeforeSeq: more ? (page.at(-1)?.seq ?? null) : null } };
}
