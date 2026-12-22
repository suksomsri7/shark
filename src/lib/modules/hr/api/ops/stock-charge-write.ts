// ops/stock-charge-write.ts — หักค่าของ/ค่าเสียหายของพนักงาน: ยื่น · ถอน (ผู้อนุมัติ) · ถอนคำขอของตัวเอง · บันทึกว่าคืนเงินแล้ว (ใบ HRAPI-8 · P28–P30) + คำขอที่ฉันยื่น (อ่าน)
//   บริการ (stock-charge.ts) ตรวจคีย์ · สาขา/ขอบเขตค่าจ้าง · แถวของตัวเอง · หนังสือยินยอม · สิทธิ์ตัดสต็อก เองทุกข้อ — ที่นี่ตรวจล่วงหน้าด้วยบริการตัวเดียวกัน (dryRun)
//   🔴 หนังสือยินยอม (พ.ร.บ.คุ้มครองแรงงาน ม.76/77): ของพนักงาน เซ็นบนกระดาษ · ช่อง signedConsentOnFile + เลขที่ + วันที่ = "ผู้ยื่นรับรองว่ามีหนังสือนั้นอยู่" แบบเดียวกับช่องติ๊กบนหน้าจอ
//      คนที่กดยืนยัน (2 ชั้น) เป็นผู้รับรองและถูกบันทึกเป็นผู้บันทึก · ไม่มี = บริการปฏิเสธ ไม่สร้างอะไร · ไม่มี op ใดบันทึกความยินยอมแทนพนักงาน
//   ถอนแยกเป็นสอง op เพราะหน้าจอยอมสองกลุ่มที่ด่านต่างกัน: ผู้อนุมัติรายการเงินเดือน (เห็นเงินเดือน) · ผู้ยื่นที่ถอนคำขอของตัวเองขณะรออนุมัติ (ไม่ต้องเห็นเงินเดือน ⇒ การ์ดไม่มียอดที่คิดจากต้นทุน)
//   ผู้ยื่นที่ไม่เห็นเงินเดือน: ไม่เห็นต้นทุนสินค้า/ยอดที่คิดจากต้นทุน (เท่าหน้าจอ)
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, nothingWritten, withExtra } from "@/lib/api/respond";
import { canReadInventory } from "@/lib/core/rbac";
import { auditPayRead, hrExpected, hrOpViewer } from "../actor";
import type { HrViewer } from "../access";
import { CARD_EXACT_MSG, cardExact, CONSENT_LAW_TH, dayTh, DRAFT_V2_TH, info, isPerson, must, ONE_OFF, periodTh, personTh, refuse, targetOf } from "../adjust-card";
import { hrForbidden, hrNotFound } from "../http-errors";
import { bahtTh, defineHrOp, HR_DAY, line, payView, privateLine, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeMyFiled, serializeStockRequested, serializeStockWithdrawn } from "../serialize-adjust";
import { adjustPersonAs, type AdjustPersonFacts } from "../../adjustment-facts-gated";
import { codeFromTable, memberOfViewer } from "../../gated-common";
import {
  canSeeStockCharges, canTakeStock, markStockRefundRepaid, myFiledStockCharges, requestStockCharge, STOCK_MAX_SATANG, STOCK_TEXT, stockChargeFacts, withdrawStockCharge,
  type StockChargeFacts, type StockChargeInput, type StockWithdrawEffect,
} from "../../stock-charge";

const TEST = "qc-hr-api-8";
const SKILL = "hr_payroll";
const ID = z.string().min(1).max(64);
const D = { kind: "write", action: "hr.payroll.write", test: TEST } as const;
const CHARGE_ID = { chargeId: { description: "Id of the stock charge." } };
const HOW_CONFIRMED = "Proposal only: a person confirms it in the app.";
const KIND_TH = { ISSUE: "เบิกของ", DAMAGE: "ค่าเสียหาย" } as const;

/** คำปฏิเสธของบริการ (ข้อความคงที่ STOCK_TEXT) → รหัส · มองไม่เห็น/ไม่มีสิทธิ์ = ไม่พบ */
const CODES: Readonly<Record<string, string>> = { NO_ACCESS: "NOT_FOUND", SELF: "SELF_DECISION", CONSENT: "CONSENT_REQUIRED", WITHDRAWN: "ALREADY_WITHDRAWN", CHANGED: "STALE", DRAFT_REFUSED: "STALE", INV_ACCESS: "FORBIDDEN", WITHDRAW_PERM: "FORBIDDEN", REPAY_PERM: "FORBIDDEN", ENDED: "EMPLOYEE_ENDED", STOCK: "NOT_ENOUGH_STOCK", REFUND_FILED: "REFUND_FILED" };
/** ล้มกลางทาง: แถวค้างขึ้นที่หน้าเงินเดือนหลัง 10 นาที (openStockClaims) — เปิดดูทันทีจะไม่เห็น ⇒ ต้องบอกเวลาและห้ามยื่นซ้ำ (ข้อเสนอใหม่ = คีย์ใหม่ = ตัดสต็อกอีกครั้ง) */
const STUCK_TH = "รายการที่ค้างจะขึ้นที่หน้าเงินเดือน หัวข้อหักค่าของ หลังผ่านไป 10 นาที — อย่ายื่นซ้ำ ให้ผู้ดูแลเงินเดือนตรวจรายการนั้นก่อน";
const LEFT_TH = { STOCK: "ตัดสต็อกออกจากคลังแล้ว แต่สร้างรายการหักเงินไม่สำเร็จ", MAYBE_STOCK: "ล้มระหว่างตัดสต็อก ของอาจถูกตัดออกจากคลังไปแล้ว", CLAIM: "บันทึกไม่สำเร็จกลางทาง (ยังไม่ได้ตัดสต็อก)" } as const;
function stockRefused(r: { reason: string; code?: string; left?: keyof typeof LEFT_TH }): never {
  const k = codeFromTable(STOCK_TEXT, r.reason);
  // ล้มกลางทาง (ตัดสต็อกแล้ว/จองแล้ว) = ไม่บอกว่า "ยังไม่ได้เขียนอะไร" — รวมคำปฏิเสธที่มีเหตุผล (งวดหาย · พนักงานพ้นสภาพ) ซึ่งเกิดหลังตัดสต็อก
  if (r.left || r.reason === STOCK_TEXT.failed)
    throw new ApiError(503, "upstream_unavailable", `${LEFT_TH[r.left ?? "MAYBE_STOCK"]}${r.reason === STOCK_TEXT.failed ? "" : ` (${r.reason})`} · ${STUCK_TH}`, "The charge stopped halfway and stock may already be taken. The open row appears in the stock charge section of the payroll page after 10 minutes. Do not file it again.", `code=${r.left === "STOCK" ? "STOCK_TAKEN" : (r.code ?? "FAILED")}`);
  return refuse((k && (CODES[k] ?? k)) || r.code || "REFUSED", r.reason);
}
/** คำปฏิเสธที่เป็นเรื่องสิทธิ์ของคนนี้ (ไม่ใช่สถานะของข้อมูล) — คนอื่นกดได้ ⇒ ข้อเสนอคงอยู่ */
const NO_RIGHT: ReadonlySet<string> = new Set([STOCK_TEXT.self, STOCK_TEXT.invAccess, STOCK_TEXT.withdrawPerm, STOCK_TEXT.repayPerm]);
const noRight = (th: string): never => { throw hrForbidden(th, "The acting person may not do this for this employee. See message_th."); };

// ═════════════ ยื่น (P28) ═════════════
type AskInput = { employeeId: string; kind: "ISSUE" | "DAMAGE"; inventorySystemId?: string; itemId?: string; qty?: number; takeStock?: boolean; amountSatang?: number; description?: string; signedConsentOnFile: boolean; consentRef: string; consentSignedOn: string };
const asked = (c: HrTargetCtx) => c.input as unknown as AskInput;
const argsOf = (i: AskInput, requestKey: string): StockChargeInput => ({
  requestKey, employeeId: i.employeeId, kind: i.kind, inventorySystemId: i.inventorySystemId, itemId: i.itemId, qty: i.qty, takeStock: i.takeStock === true, amountSatang: i.amountSatang, description: i.description,
  consent: { confirmed: i.signedConsentOnFile === true, ref: i.consentRef, at: i.consentSignedOn },
});
const dry = async (c: HrTargetCtx, v: HrViewer) => requestStockCharge(c.ctx, v, argsOf(asked(c), `dry-${randomUUID()}`), { dryRun: true });
/** สิทธิ์ของผู้กระทำ — ต้องมาก่อนอ่านสินค้า: สะพานรัน basis ก่อน target ⇒ ถ้าอยู่แค่ใน target คนที่อ่านคลังไม่ได้จะลองรหัส/จำนวนแล้วรู้ว่ามีสินค้าและต้นทุนเท่าไร (HRAPI-78 · F3) */
function assertMayAsk(c: HrTargetCtx, v: HrViewer, p: AdjustPersonFacts): void {
  if (!isPerson(c.actor)) return;
  if (p.self) noRight(STOCK_TEXT.self);
  // หน้าจอแสดงคลัง/สินค้าเฉพาะผู้อ่านคลังได้ ⇒ ชื่อสินค้าไม่หลุดจากการลอง id
  if (asked(c).itemId && !canReadInventory(memberOfViewer(v))) noRight(STOCK_TEXT.invAccess);
  if (asked(c).takeStock && !canTakeStock(v)) noRight(STOCK_TEXT.invAccess);
}
/** ผู้กระทำเห็นยอดที่คิดจากต้นทุนไหม (ระบุยอดเอง = ไม่ใช่ความลับ) */
const seesAmount = (c: HrTargetCtx, v: HrViewer, p: AdjustPersonFacts): boolean => asked(c).amountSatang !== undefined || (canSeeStockCharges(v) && p.payView);
const COST_BASED: ReadonlySet<string> = new Set([STOCK_TEXT.amount, STOCK_TEXT.noCost]);
const HIDDEN_COST_TH = "ใช้ต้นทุนของสินค้านี้เป็นยอดหักไม่ได้ — ระบุยอดหักเอง หรือให้ผู้ดูแลเงินเดือนยื่นแทน";
async function planOf(c: HrTargetCtx, v: HrViewer) {
  const p = await adjustPersonAs(c.ctx, v, asked(c).employeeId);
  must(p);
  assertMayAsk(c, v, p);
  const r = await dry(c, v);
  // เหตุที่มาจากต้นทุน (ไม่มีต้นทุน · เกินเพดาน) = ข้อความเดียวสำหรับคนที่ไม่เห็นยอด
  if (!r.ok && COST_BASED.has(r.reason) && !seesAmount(c, v, p)) refuse("NOT_AVAILABLE", HIDDEN_COST_TH);
  if (!r.ok) stockRefused(r);
  return { ...r, person: p };
}
/** ผู้ยื่นที่ไม่เห็นเงินเดือนต้องไม่รู้ยอดที่คิดจากต้นทุน — ไม่อยู่บนการ์ดและไม่อยู่ในข้อมูลของข้อเสนอ */
const HIDDEN_AMOUNT = -1;
const create = defineHrOp({
  ...D,
  id: "stockCharges.create",
  method: "POST",
  path: "/payroll/stock-charges",
  summary: `Ask to take the cost of goods issued to an employee (ISSUE) or damaged by them (DAMAGE) from their pay. Send itemId with inventorySystemId and qty, or a description with amountSatang. takeStock true also takes the goods out of stock at once and is not undone later. The deduction waits for a pay approver. Refused unless the employee has already signed a consent letter: give its number and signing date. ${HOW_CONFIRMED}`,
  label: "ยื่นหักค่าของ/ค่าเสียหาย",
  tool: { name: "hr_stock_charges_create", skill: SKILL, risk: "DESTRUCTIVE", hint: "Never assume the consent: ask the user whether the signed letter exists, its number and its date." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payadjust.request"],
    noPayGate: "the form asks only for the request key; the item cost is hidden from people who cannot see pay",
    private: true,
    target: async (c) => {
      const v = await hrOpViewer(c.actor);
      const p = await adjustPersonAs(c.ctx, v, asked(c).employeeId);
      if (p.ok && isPerson(c.actor)) {
        assertMayAsk(c, v, p);
        const r = await dry(c, v);
        if (!r.ok && NO_RIGHT.has(r.reason)) noRight(r.reason);
        if (!r.ok && r.reason === STOCK_TEXT.noAccess) return { ok: false };
      }
      return targetOf(p, () => personTh(p as AdjustPersonFacts));
    },
    card: async (_i, c) => {
      const i = asked(c);
      const v = await hrOpViewer(c.actor);
      const plan = await planOf(c, v);
      const p = plan.person;
      const sees = seesAmount(c, v, p);
      const amount = i.amountSatang !== undefined ? bahtTh(i.amountSatang) : sees ? `${bahtTh(plan.amountSatang)} (${i.qty} × ต้นทุน ${bahtTh(plan.unitCostSatang)})` : "จำนวน × ต้นทุนสินค้า — ผู้ดูแลเงินเดือนจะเห็นยอด";
      const lines: HrCardLine[] = [
        line("employeeId", "พนักงาน", personTh(p)),
        line("kind", "ชนิด", `หักเงิน · ${KIND_TH[i.kind]} · ${ONE_OFF}`),
        ...(i.itemId ? [line(["itemId", "inventorySystemId"], "สินค้า", `${typed(plan.itemName) ?? "ไม่ทราบชื่อ"} · รหัส ${i.itemId} · คลัง ${i.inventorySystemId}`), line("qty", "จำนวน", `${i.qty} ชิ้น`)] : []),
        ...(i.description === undefined ? [] : [line("description", "รายละเอียด", typed(i.description))]),
        i.amountSatang !== undefined ? line("amountSatang", "ยอดหัก", amount) : info(`ยอดหัก: ${amount}`),
        info(`เข้างวด: ${periodTh(plan.periodKey)}`),
        ...(i.takeStock === undefined ? [] : [line("takeStock", "ตัดสต็อก", i.takeStock ? "ตัดออกจากคลังทันทีที่ยืนยัน — ถอนรายการภายหลังไม่คืนของเข้าคลัง" : "ไม่ตัด")]),
        line(["signedConsentOnFile", "consentRef", "consentSignedOn"], "หนังสือยินยอมที่พนักงานลงนามแล้ว", `เลขที่/ที่เก็บ ${typed(i.consentRef) ?? "ไม่มี"} · ลงนาม ${dayTh(i.consentSignedOn)}`),
        info("ผู้กดยืนยันเป็นผู้รับรองว่ามีหนังสือยินยอมฉบับนี้จริง — ถ้ายังไม่ได้เซ็น อย่ายืนยัน"),
        info("หลังยืนยันยังเป็น รออนุมัติ — ยังไม่หักเงินจนกว่าผู้อนุมัติรายการเงินเดือนจะอนุมัติ"),
        info(CONSENT_LAW_TH),
        info("หนังสือยินยอมที่บันทึกนี้ปลดเพดานตามกฎหมาย 10% ต่อประเภท และ 20% รวม — ระบบจะใช้เพดานของร้านแทน (เครื่องคิดรุ่น 1 ไม่มีเพดาน)"),
      ];
      return lines;
    },
    basis: async (c) => {
      const v = await hrOpViewer(c.actor);
      const plan = await planOf(c, v);
      return { amountSatang: seesAmount(c, v, plan.person) ? plan.amountSatang : HIDDEN_AMOUNT, periodKey: plan.periodKey };
    },
    expect: ["amountSatang", "periodKey"],
    doneTh: (d) => { const p = (d as { period?: string }).period; return `ยื่นรายการหักแล้ว${p ? ` — เข้างวด ${p}` : ""} · รอผู้อนุมัติรายการเงินเดือน`; }, // งวดจริงที่เขียน (รอบใหม่แทรกหลังตัดสต็อก = ต่างจากการ์ดได้)
  },
  input: z
    .object({
      employeeId: ID.describe("Employee id (from hr_employees_list)."),
      kind: z.enum(["ISSUE", "DAMAGE"]).describe("ISSUE = goods given to the employee, DAMAGE = goods broken or lost."),
      inventorySystemId: ID.optional().describe("Inventory system of the item. Send with itemId."),
      itemId: ID.optional().describe("Product id in that inventory. Leave out for damage without a product."),
      qty: z.number().int().min(1).max(999).optional().describe("Pieces. Required with itemId."),
      takeStock: z.boolean().optional().describe("Required with itemId. true = also take the goods out of stock now."),
      amountSatang: z.number().int().min(1).max(STOCK_MAX_SATANG).optional().describe("Amount to take from pay, in satang (max 50,000 baht). Leave out to use qty x item cost."),
      description: z.string().trim().min(1).max(120).optional().describe("What happened. Required without itemId."),
      signedConsentOnFile: z.boolean().describe("true only when the user told you the employee has signed the consent letter. false is refused."),
      consentRef: z.string().trim().max(80).refine(cardExact, CARD_EXACT_MSG).describe("Number or place of the signed consent letter."),
      consentSignedOn: HR_DAY.describe("Day the employee signed it, YYYY-MM-DD."),
    })
    .strict()
    .refine((v) => !v.itemId || (!!v.inventorySystemId && v.qty !== undefined && v.takeStock !== undefined), { message: "ระบุสินค้าแล้วต้องส่ง inventorySystemId, qty และ takeStock ด้วย", path: ["itemId"] })
    .refine((v) => !!v.itemId || (v.inventorySystemId === undefined && v.qty === undefined && v.takeStock === undefined), { message: "inventorySystemId, qty, takeStock ใช้คู่กับ itemId เท่านั้น", path: ["itemId"] })
    .refine((v) => !!v.itemId || (v.description !== undefined && v.amountSatang !== undefined), { message: "ไม่ระบุสินค้า ต้องส่ง description และ amountSatang", path: ["description"] }),
  auditTarget: ({ data }) => chargeTarget(data),
  async handler({ actor, input, idempotencyKey }) {
    const e = hrExpected<{ amountSatang: number; periodKey: string }>(actor);
    const viewer = await hrOpViewer(actor);
    const args = argsOf(input, `api-${idempotencyKey ?? randomUUID()}`);
    const file = () => requestStockCharge(ctxOf(actor), viewer, args, { expect: { periodKey: e.periodKey, ...(e.amountSatang === HIDDEN_AMOUNT ? {} : { amountSatang: e.amountSatang }) } });
    const first = await file();
    // ข้อเสนอกดซ้ำไม่ได้ และคีย์นี้ไม่มีใครส่งได้อีก ⇒ ล้มกลางทาง = ลองต่อด้วยคีย์เดิมหนึ่งครั้ง (บริการทำต่อจากแถวจอง ไม่ตัดสต็อกซ้ำ)
    const r = !first.ok && first.reason === STOCK_TEXT.failed ? await file() : first;
    if (!r.ok) stockRefused({ ...r, left: r.left ?? (first.ok ? undefined : first.left) });
    return serializeStockRequested(r);
  },
});
const chargeTarget = (data: unknown): { targetType: string; targetId: string } | null => {
  const id = (data as { chargeId?: unknown } | null)?.chargeId;
  return typeof id === "string" ? { targetType: "HrStockCharge", targetId: id } : null;
};

// ═════════════ แถวที่มีอยู่ ═════════════
const factsOf = async (c: HrTargetCtx) => stockChargeFacts(c.ctx, await hrOpViewer(c.actor), c.params.chargeId ?? "");
async function chargeOf(c: HrTargetCtx): Promise<StockChargeFacts> {
  const r = await factsOf(c);
  if (!r.ok) stockRefused(r);
  return r;
}
const chargeTargetOf = (check: (f: StockChargeFacts, person: boolean) => string | null) => async (c: HrTargetCtx) => {
  const r = await factsOf(c);
  if (!r.ok) return r.reason === STOCK_TEXT.noAccess ? { ok: false as const } : noRight(r.reason);
  const no = check(r, isPerson(c.actor));
  if (no) noRight(no);
  return { ok: true as const, label: `${KIND_TH[r.kind]} ของ ${typed(r.employeeName) ?? "ไม่มีชื่อ"}` };
};
const STATUS_TH: Readonly<Record<string, string>> = { PENDING: "รออนุมัติ", APPROVED: "อนุมัติแล้ว", PAID: "หักในรอบที่จ่ายแล้ว", REJECTED: "ไม่อนุมัติ", WITHDRAWN: "ถอนแล้ว", CANCELLING: "กำลังยกเลิก", CANCELLED: "ยกเลิกแล้ว", REFUND_OWED: "ค้างคืนพนักงาน", REPAID: "คืนเงินแล้ว", REMOVED: "ถูกลบที่หน้าเงินเดือน" };
const goodsTh = (f: StockChargeFacts): string => `${KIND_TH[f.kind]} · ${typed(f.itemName) ?? typed(f.description) ?? "ไม่ระบุ"}${f.qty === null ? "" : ` × ${f.qty}`}`;
const chargeLines = (f: StockChargeFacts, money: boolean): HrCardLine[] => [
  info(`พนักงาน: ${typed(f.employeeName) ?? "ไม่มีชื่อ"}`),
  info(`รายการ: หักเงิน · ${goodsTh(f)}`),
  ...(money ? [info(`ยอดหัก: ${bahtTh(f.amountSatang)}`)] : []),
  info(`สถานะ: ${STATUS_TH[f.status] ?? f.status}${f.periodKey ? ` · งวด ${periodTh(f.periodKey)}` : ""}`),
];
const EFFECT_TH: Readonly<Record<StockWithdrawEffect, (f: StockChargeFacts) => string>> = {
  NONE: () => "รายการหักถูกปิดไปก่อนแล้ว — บันทึกว่าถอนเท่านั้น ไม่กระทบเงินเดือน",
  REJECTED: () => "ปิดคำขอที่ยังรออนุมัติ — ไม่หักเงิน",
  CANCELLED: () => "ยกเลิกรายการที่อนุมัติแล้วแต่ยังไม่เข้ารอบ — ไม่หักเงิน",
  DRAFT_BOUND: (f) => `เอาออกจากรอบร่างงวด ${f.runPeriodKey} และคำนวณรอบร่างใหม่ทันที — ยอดสุทธิของคนนี้เพิ่มตามยอดหัก`,
  // HR-SCREENFIX-1223 ▸ B3: ค้างคืน = ที่หักจริง · ส่วนที่ยังไม่ได้หักถูกยกเลิก (dropLines) ◂
  RUN_LOCKED: (f) => (f.share?.owedSatang === 0
    ? `รอบงวด ${f.runPeriodKey} อนุมัติหรือจ่ายแล้ว แต่ยังไม่ได้หักเงินของรายการนี้เลย — ยกเลิกรายการ ไม่มีเงินต้องคืน`
    : `รอบงวด ${f.runPeriodKey} อนุมัติหรือจ่ายแล้ว จึงไม่แก้เงินเดือน — บันทึกว่าร้านค้างคืนพนักงาน ${bahtTh(f.share?.owedSatang ?? f.amountSatang)} ให้คืนนอกเงินเดือน แล้วบันทึกว่าคืนแล้ว`),
  RESUME: () => "การถอนก่อนหน้านี้ค้างกลางทาง — ทำต่อให้จบ",
};
/** HR-SCREENFIX-1223 ▸ B3: หักจริงแค่บางส่วน ⇒ ส่วนที่เหลือ (รวมที่ยกไปงวดหลัง) ถูกยกเลิกพร้อมการถอน */
const dropLines = (f: StockChargeFacts): HrCardLine[] => (f.share && f.share.dropSatang > 0 ? [info(`หักจริงแล้ว ${bahtTh(f.share.owedSatang)} จาก ${bahtTh(f.amountSatang)} (ติดเพดานหัก) · อีก ${bahtTh(f.share.dropSatang)} ที่ยังไม่ได้หักถูกยกเลิก ไม่หักงวดถัดไป`)] : []);
const OWED_NONE = -1;
/** รายการที่ถอนไปก่อน HR-SCREENFIX-1223: ยอดค้างคืนที่บันทึกคือยอดเต็ม ทั้งที่หักจริงแค่บางส่วน และส่วนที่ยกไปยังถูกหักต่อ (การ์ดบันทึกว่าคืนแล้ว · HRAPI-78 · F1) */
function trailLines(f: StockChargeFacts): HrCardLine[] {
  const t = f.trail;
  if (!t || t.restSatang <= 0) return [];
  const rest = t.carry
    ? `อีก ${bahtTh(t.restSatang)} ยกไปงวด ${t.carry.periodKey} (${t.carry.runStatus === "PAID" || t.carry.runStatus === "APPROVED" ? "เข้ารอบแล้ว" : "รอหัก"}) — การถอนนี้ไม่หยุดส่วนที่ยกไป พนักงานยังถูกหักต่อ ยอดค้างคืนจึงเป็นยอดเต็ม`
    : `อีก ${bahtTh(t.restSatang)} ไม่ได้หักและไม่มีงวดถัดไปให้หัก — ยอดค้างคืนที่ระบบบันทึกเกินที่หักจริง คืนจริงไม่ควรเกิน ${bahtTh(t.takenSatang)}`;
  return [info(`หักจริงในรอบนั้น ${bahtTh(t.takenSatang)} จาก ${bahtTh(f.amountSatang)} (ติดเพดานหัก) · ${rest}`)];
}
const trailBasis = (f: StockChargeFacts) => ({ taken: f.trail?.takenSatang ?? -1, carry: f.trail?.carry ? `${f.trail.carry.periodKey}|${f.trail.carry.runStatus ?? ""}` : "" });
const DONE_TH: Readonly<Record<string, string>> = { REJECTED: "ถอนคำขอแล้ว — ไม่หักเงิน", CANCELLED: "ยกเลิกรายการหักแล้ว — ไม่หักเงิน", REFUND_OWED: "บันทึกยอดค้างคืนพนักงานแล้ว — คืนนอกเงินเดือน แล้วบันทึกว่าคืนแล้ว", NOOP: "บันทึกว่าถอนแล้ว — รายการหักถูกปิดไปก่อนหน้านี้" };
const withdrawDone = (d: unknown): string => DONE_TH[(d as { outcome?: string }).outcome ?? ""] ?? "ถอนรายการแล้ว";
const assertWithdrawable = (f: StockChargeFacts): StockWithdrawEffect => (f.effect === "RUN_LOCKED" && f.refundFiled ? refuse("REFUND_FILED", STOCK_TEXT.refundFiled) : f.share?.blocked ? refuse(f.share.blocked.why === "DRAFT" ? "CARRY_IN_DRAFT" : "POSTING", f.share.blocked.why === "DRAFT" ? STOCK_TEXT.carryDraft : STOCK_TEXT.posting) /* HR-SCREENFIX-1223 ◂ */ : f.effect) ?? (f.status === "CANCELLING" ? refuse("IN_PROGRESS", "รายการนี้กำลังถูกถอนอยู่ — รอสักครู่แล้วลองใหม่") : refuse("ALREADY_WITHDRAWN", STOCK_TEXT.withdrawn));
const withdrawBasis = async (c: HrTargetCtx) => {
  const f = await chargeOf(c);
  return { amountSatang: f.amountSatang, effect: assertWithdrawable(f), status: f.status, run: f.runPeriodKey ?? "", draftV2: f.draftV2, owedSatang: f.share?.owedSatang ?? OWED_NONE /* HR-SCREENFIX-1223 ◂ */, ...trailBasis(f) };
};
const WITHDRAW_INPUT = z.object({ reason: z.string().trim().max(120).optional().describe("Optional reason, kept with the charge.") }).strict();
async function doWithdraw(actor: Parameters<typeof hrExpected>[0], chargeId: string, reason: string | undefined, money: boolean) {
  const e = hrExpected<{ amountSatang: number; effect: string; owedSatang: number }>(actor);
  const r = await withdrawStockCharge(ctxOf(actor), await hrOpViewer(actor), chargeId, { reason, expect: { amountSatang: e.amountSatang, effect: e.effect as StockWithdrawEffect, ...(e.owedSatang === OWED_NONE ? {} : { owedSatang: e.owedSatang }) } });
  if (!r.ok) stockRefused(r);
  return serializeStockWithdrawn(chargeId, r, money);
}
const withdraw = defineHrOp({
  ...D,
  id: "stockCharges.withdraw",
  method: "POST",
  path: "/payroll/stock-charges/{chargeId}/withdraw",
  summary: `Take back a stock charge as a pay approver, at any stage: waiting or approved = nothing is deducted; in a draft run = removed and the run recomputed; in an approved or paid run = payroll stays, the shop owes the employee what was really deducted (REFUND_OWED, to be paid outside payroll) and the part not deducted yet is cancelled; while that part sits in a draft run it is refused until the draft is deleted. Stock already taken is not returned. ${HOW_CONFIRMED}`,
  label: "ถอนรายการหักค่าของ",
  tool: { name: "hr_stock_charges_withdraw", skill: SKILL, risk: "DESTRUCTIVE", hint: "The card says what will happen to pay." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payadjust.approve"],
    personGate: payView,
    private: true,
    params: CHARGE_ID,
    target: chargeTargetOf((f, person) => (person && !f.approver ? STOCK_TEXT.withdrawPerm : null)),
    card: async (i, c) => {
      const f = await chargeOf(c);
      const effect = assertWithdrawable(f);
      return [...chargeLines(f, true), info(`หลังยืนยัน: ${EFFECT_TH[effect](f)}`), ...(effect === "RUN_LOCKED" ? dropLines(f) : []), ...(effect === "DRAFT_BOUND" && f.draftV2 ? [info(DRAFT_V2_TH)] : []), ...(f.takeStock ? [info("ของที่ตัดสต็อกไปแล้วไม่ถูกคืนเข้าคลัง")] : []), ...(i.reason === undefined ? [] : [privateLine("reason", "เหตุผล", i.reason)])];
    },
    basis: withdrawBasis,
    expect: ["amountSatang", "effect", "owedSatang"],
    doneTh: withdrawDone,
  },
  input: WITHDRAW_INPUT,
  handler: ({ actor, params, input }) => doWithdraw(actor, params.chargeId ?? "", input.reason, true),
  auditTarget: ({ data }) => chargeTarget(data),
});
const withdrawMine = defineHrOp({
  ...D,
  id: "stockCharges.withdrawMine",
  method: "POST",
  path: "/payroll/stock-charges/{chargeId}/withdraw-mine",
  summary: `Take back a stock charge the confirming person filed themselves while it still waits for approval. Nothing is deducted. Works without the right to see pay, so no amount is shown. Stock already taken is not returned. ${HOW_CONFIRMED}`,
  label: "ถอนคำขอหักค่าของที่ฉันยื่น",
  tool: { name: "hr_stock_charges_withdraw_mine", skill: SKILL, hint: "Ids come from hr_stock_charges_mine. Approvers use hr_stock_charges_withdraw." },
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "closes the person's own waiting request: no money moves and it can be filed again" },
    personKeys: ["hr.payadjust.request"],
    noPayGate: "the requester may take back their own waiting request without the right to see pay; the card shows no amount",
    private: true,
    params: CHARGE_ID,
    target: chargeTargetOf((f, person) => (person && !f.requestedByViewer ? STOCK_TEXT.withdrawPerm : null)),
    card: async (i, c) => {
      const f = await chargeOf(c);
      if (assertWithdrawable(f) !== "REJECTED") refuse("ALREADY_DECIDED", "รายการนี้ไม่ได้รออนุมัติแล้ว — ให้ผู้อนุมัติรายการเงินเดือนเป็นผู้ถอน");
      return [...chargeLines(f, false), info(`หลังยืนยัน: ${EFFECT_TH.REJECTED(f)}`), ...(f.takeStock ? [info("ของที่ตัดสต็อกไปแล้วไม่ถูกคืนเข้าคลัง")] : []), ...(i.reason === undefined ? [] : [privateLine("reason", "เหตุผล", i.reason)])];
    },
    // ยอดเงินไม่อยู่ในข้อมูลของข้อเสนอ (ผู้ยื่นอาจไม่เห็นเงินเดือน) — ยอดของแถวแก้ในที่เดิมไม่ได้
    basis: async (c) => ({ effect: assertWithdrawable(await chargeOf(c)) }),
    expect: ["effect"],
    doneTh: withdrawDone,
  },
  input: WITHDRAW_INPUT,
  async handler({ actor, params, input }) {
    const e = hrExpected<{ effect: string }>(actor);
    const viewer = await hrOpViewer(actor);
    const f = await stockChargeFacts(ctxOf(actor), viewer, params.chargeId ?? "");
    if (!f.ok) stockRefused(f);
    if (!f.requestedByViewer) noRight(STOCK_TEXT.withdrawPerm);
    const r = await withdrawStockCharge(ctxOf(actor), viewer, f.id, { reason: input.reason, expect: { amountSatang: f.amountSatang, effect: e.effect as StockWithdrawEffect } });
    if (!r.ok) stockRefused(r);
    return serializeStockWithdrawn(f.id, r, false);
  },
  auditTarget: ({ data }) => chargeTarget(data),
});

const repaid = defineHrOp({
  ...D,
  id: "stockCharges.repaid",
  method: "POST",
  path: "/payroll/stock-charges/{chargeId}/repaid",
  summary: `Record that the shop has paid back, outside payroll, the amount it owes an employee for a withdrawn stock charge (status REFUND_OWED). Moves no money by itself. Needs a proof number. Cannot be undone. ${HOW_CONFIRMED}`,
  label: "บันทึกว่าคืนเงินค่าของแล้ว",
  tool: { name: "hr_stock_charges_mark_repaid", skill: SKILL, risk: "DESTRUCTIVE", hint: "Only after the user says the money was really paid back." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payadjust.approve"],
    personGate: payView,
    params: CHARGE_ID,
    target: chargeTargetOf((f, person) => (person && !f.approver ? STOCK_TEXT.repayPerm : null)),
    card: async (i, c) => {
      const f = await chargeOf(c);
      const owed = owedOf(f);
      return [
        ...chargeLines(f, false),
        info(`ยอดที่บันทึกว่าคืนแล้ว: ${bahtTh(owed)} (คืนนอกเงินเดือน ไม่ใช่เงินได้)`),
        // หน้าจอมีป้ายแดงเรื่องนี้ (stock-charge-ui returnedAfterReversal)
        ...(f.returnedAfterReversal ? [info(`ระวัง: รอบที่หักเงินก้อนนี้ถูกกลับรายการแล้ว และรายการหัก${f.runPeriodKey ? `เข้ารอบงวด ${f.runPeriodKey} อีกครั้ง` : "กลับไปรอเข้ารอบจ่ายถัดไป"} — พนักงานจะถูกหักอีก ตรวจก่อนบันทึกว่าคืนแล้ว`)] : []),
        ...(f.refundFiled ? [info("ระวัง: มีการคืนเงินรายการนี้ผ่านเงินเดือนด้วย — ตรวจว่าไม่ได้คืนเงินก้อนเดียวกันสองครั้ง")] : []),
        ...trailLines(f),
        line("proofRef", "หลักฐานการคืนเงิน", typed(i.proofRef)),
        info("ระบบไม่ได้โอนเงินให้ — ยืนยันเมื่อคืนเงินพนักงานจริงแล้วเท่านั้น · แก้กลับไม่ได้"),
      ];
    },
    basis: async (c) => { const f = await chargeOf(c); return { owedSatang: owedOf(f), status: f.status, returned: f.returnedAfterReversal, run: f.runPeriodKey ?? "", refundFiled: f.refundFiled, ...trailBasis(f) }; },
    expect: ["owedSatang"],
    doneTh: "บันทึกการคืนเงินแล้ว",
  },
  input: z.object({ proofRef: z.string().trim().min(1).max(80).refine(cardExact, CARD_EXACT_MSG).describe("Number or place of the proof of payment, e.g. a transfer slip number.") }).strict(),
  async handler({ actor, params, input }) {
    const e = hrExpected<{ owedSatang: number }>(actor);
    const chargeId = params.chargeId ?? "";
    const r = await markStockRefundRepaid(ctxOf(actor), await hrOpViewer(actor), chargeId, { ref: input.proofRef }, { expect: { owedSatang: e.owedSatang } });
    if (!r.ok) stockRefused(r);
    if (r.replayed) refuse("ALREADY_REPAID", ALREADY_REPAID_TH); // คนอื่นบันทึกไปก่อน (หลักฐานเดิมคงอยู่) — ไม่ใช่ผลของการกดครั้งนี้
    return { chargeId, status: "REPAID", repaidAt: r.repaidAt, owedSatang: e.owedSatang };
  },
  auditTarget: ({ data }) => chargeTarget(data),
});
const ALREADY_REPAID_TH = "รายการนี้บันทึกว่าคืนเงินไปแล้ว";
const owedOf = (f: StockChargeFacts): number => (f.repaid ? refuse("ALREADY_REPAID", ALREADY_REPAID_TH) : (f.status === "REFUND_OWED" && f.owedSatang !== null ? f.owedSatang : refuse("NOT_OWED", STOCK_TEXT.notOwed)));

// ═════════════ คำขอที่ฉันยื่น (อ่าน) ═════════════
/** เพดานของตัวอ่าน myFiledStockCharges */
const MINE_CAP = 100;
const mine = defineHrOp({
  id: "stockCharges.mine",
  method: "GET",
  path: "/payroll/stock-charges/mine",
  kind: "read",
  action: "hr.payrun.read",
  summary: "Stock charges the asking person filed that still wait for approval (they can take these back). No amounts. It is about a person, so API keys get 403 person_required; keys use the stock charge list. Audited.",
  label: "คำขอหักค่าของที่ฉันยื่น",
  tool: { name: "hr_stock_charges_mine", skill: SKILL, hint: "For people who may file charges but cannot see pay." },
  hr: { personKeys: ["hr.payadjust.request"], noPayGate: "the requester sees their own waiting requests without the right to see pay; no amounts are returned" },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    if (!isPerson(actor)) throw nothingWritten(new ApiError(403, "person_required", "รายการนี้เป็นคำขอของแต่ละคน ต้องดูด้วยบัญชีของตัวเองในแอป คีย์ API ดูแทนไม่ได้", "This lists what one person filed and needs that person's own account. API keys cannot read it."));
    const rows = await myFiledStockCharges(ctxOf(actor), await hrOpViewer(actor));
    if (!rows) throw hrNotFound();
    await auditPayRead(actor, "hr.api.stock_charges.read", "HrStockCharge", "mine", { count: rows.length });
    const out = rows.map(serializeMyFiled);
    return rows.length >= MINE_CAP ? withExtra(out, { truncated: true }) : out;
  },
});

export const STOCK_CHARGE_WRITE_OPS: HrApiOp[] = [create, withdraw, withdrawMine, repaid, mine];
