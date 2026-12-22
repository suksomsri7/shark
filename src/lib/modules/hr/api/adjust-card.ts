// adjust-card.ts — บรรทัดเงิน/คำปฏิเสธบนการ์ดของรายการเพิ่ม/หัก · หักค่าของ · ยอดยกมาต้นปี (ใบ HRAPI-8)
//   (payroll-card.ts เป็นของใบ HRAPI-7 — ตัวช่วยเล็ก ๆ ที่ซ้ำกันรวมได้หลังรวมสาขา)
//   ยอดบนการ์ดอ่านจากแถว/ผลตรวจล่วงหน้า (dryRun) ของบริการตัวเดียวกับที่จะเขียน ไม่คิดเอง
import type { ApiActor } from "@/lib/api/actor";
import { nothingWritten } from "@/lib/api/respond";
import type { AdjustmentFacts } from "../adjustment-facts-gated";
import type { GatedFail } from "../gated-common";
import { isAddKind } from "../payroll-rules";
import type { AdjustExpect } from "../payroll";
import { dayLabel, periodLabel } from "../period-label";
import type { HrViewer } from "./access";
import { hrForbidden, hrNotFound, hrResultRefusal } from "./http-errors";
import { typed } from "./card";
import { bahtTh, type HrBasis, type HrCardLine, type HrTarget } from "./op";

export const periodTh = (k: string): string => `${periodLabel(k, "th")} (${k})`;
export const dayTh = (d: string): string => `${dayLabel(d, "th")} (${d})`;
/** บรรทัดที่ไม่ใช่ช่องของ input */
export const info = (th: string): HrCardLine => ({ f: [], th });
/** คน (ผู้สั่ง/ผู้กด) ไม่ใช่คีย์ — กติกา "ของตัวเอง" ตัดสินกับคนเท่านั้น (คีย์ทำในนามผู้ออก แต่คนกดคือคนที่ถูกตรวจ) */
export const isPerson = (a: ApiActor): boolean => a.kind !== "apikey";

// ── คำปฏิเสธ ──
const HIDDEN: ReadonlySet<string> = new Set(["NOT_FOUND", "NOT_FOUND_OR_PAY_SCOPE", "OTHER_BRANCH", "BRANCH_UNASSIGNED"]);
/** ปฏิเสธด้วยรหัสของบริการ (ยังไม่ได้เขียนอะไร) · มองไม่เห็น = 404 เดียวกับไม่มี */
export function refuse(code: string, reason?: string): never {
  if (HIDDEN.has(code)) throw hrNotFound();
  throw nothingWritten(hrResultRefusal({ ok: false, code: code === "ACTOR_REQUIRED" || code === "ALL_BRANCHES_REQUIRED" ? "FORBIDDEN" : code, ...(reason ? { reason } : {}) }));
}
export function must<T extends object>(r: T | GatedFail): asserts r is Exclude<T, { ok: false }> {
  if ((r as { ok?: unknown }).ok !== false) return;
  const f = r as GatedFail;
  refuse(f.code ?? "REFUSED", f.reason);
}
/** ผลของตัวอ่านที่มีด่าน → เป้าหมายของข้อเสนอ: มองไม่เห็น = ok:false (ข้อเสนอคงอยู่) · หายไปแล้ว = gone (ลงมือแล้วล้มครั้งเดียว) */
export function targetOf(r: { ok: true } | GatedFail, label: () => string): HrTarget {
  if (r.ok === false) {
    if (r.code === "NOT_FOUND") return { ok: false, gone: true };
    if (HIDDEN.has(r.code)) return { ok: false };
    refuse(r.code, r.reason);
  }
  return { ok: true, label: label() };
}
export const personTh = (p: { employeeName: string; unitName: string | null }): string => `${typed(p.employeeName) ?? "ไม่มีชื่อ"}${p.unitName ? ` · ${typed(p.unitName) ?? ""}` : ""}`;

/** เลขที่หนังสือ/หลักฐานที่คนรับรอง: ต้องแสดงบนการ์ดได้ตรงทุกตัว (การ์ดตัดอักขระจัดรูปแบบ) ⇒ มีอักขระที่ถูกตัด = ไม่รับ — คนรับรองค่าที่ถูกเก็บจริง (HRAPI-78 · N3) */
export const cardExact = (s: string): boolean => s === "" || typed(s) === `«${s}»`;
export const CARD_EXACT_MSG = { message: "เลขที่เอกสารใช้อักขระ * _ # | ~ \\ [ ] { } < > « » ` หรือเว้นวรรคซ้อนกันไม่ได้ — การ์ดยืนยันแสดงไม่ครบ ใส่เฉพาะตัวอักษร ตัวเลข ขีด และจุด" };
/** ลบ/ถอนรายการที่อยู่ในรอบร่างรุ่น 2 (HRAPI-78 · F6) */
export const DRAFT_V2_TH = "รอบร่างนี้ใช้เครื่องคิดรุ่น 2: ระบบดึงข้อมูลล่าสุดมาคิดใหม่ทั้งรอบ (ยอดของคนอื่นอาจเปลี่ยน) และผู้กดยืนยันจะนับเป็นผู้สร้างรอบ จึงอนุมัติรอบนี้เองไม่ได้ (เว้นเจ้าของร้าน)";
/** งวดเก่ากว่ารอบล่าสุดของคนนี้ = อาจไม่มีรอบมารับรายการ (HRAPI-78 · F5) */
export const oldPeriodLines = (period: string, latestRun: string | null): HrCardLine[] =>
  latestRun && period < latestRun ? [info(`ระวัง: งวด ${period} เก่ากว่ารอบจ่ายล่าสุดของคนนี้ (${latestRun}) — ถ้าไม่มีใครสร้างรอบของงวด ${period} รายการนี้จะไม่ถูกจ่ายหรือหัก`)] : [];
const OWN_MONEY_TH = "เป็นเงินเดือนของคุณเอง";
export const ownMoneyLines = (own: boolean): HrCardLine[] => (own ? [info(`ระวัง: ${OWN_MONEY_TH}`)] : []);

// ── รายการเพิ่ม/หัก ──
export const KIND_TH: Readonly<Record<string, string>> = { OT: "ค่าโอที", COMMISSION: "ค่าคอมมิชชัน", BONUS: "โบนัส", ALLOWANCE: "เบี้ย/สวัสดิการ", DEDUCTION: "หักเงิน", ADVANCE: "เบิกล่วงหน้า", REFUND: "คืนเงินที่หักไว้" };
/** เพิ่มเข้าเงินที่จ่าย (REFUND = คืนเงินที่หัก) */
export const isPlus = (kind: string): boolean => isAddKind(kind) || kind === "REFUND";
export const signTh = (kind: string): string => (isPlus(kind) ? "รายการเพิ่ม" : "รายการหัก");
export const signedBaht = (kind: string, satang: number): string => `${isPlus(kind) ? "+" : "-"}${bahtTh(satang)}`;
export const ONE_OFF = "ครั้งเดียว ไม่ใช่รายการประจำทุกเดือน";
/** หักค่าจ้างต้องมีหนังสือยินยอมของลูกจ้าง (พ.ร.บ.คุ้มครองแรงงาน ม.76/77 — ข้อความเดียวกับหน้า "หักค่าของ") */
export const CONSENT_LAW_TH = "หักค่าจ้างต้องมีหนังสือยินยอมที่พนักงานลงนาม (พ.ร.บ.คุ้มครองแรงงาน ม.76/77) · เกิน 10% ต่อรายการ หรือรวมเกิน 1 ใน 5 ของเงินงวดนั้น หักได้เมื่อพนักงานยินยอมไว้เท่านั้น";
const STATUS_TH: Readonly<Record<string, string>> = { PENDING: "รออนุมัติ", APPROVED: "อนุมัติแล้ว", REJECTED: "ไม่อนุมัติ" };
const RUN_TH: Readonly<Record<string, string>> = { DRAFT: "ร่าง", APPROVED: "อนุมัติแล้ว", PAID: "จ่ายแล้ว", REVERSED: "กลับรายการแล้ว" };
const SOURCE_TH: Readonly<Record<string, string>> = { OT_REQUEST: "คำขอโอที", LATE_RULE: "กฎหักมาสาย", ABSENT_RULE: "กฎหักขาดงาน", INVENTORY_ISSUE: "หักค่าของ/ค่าเสียหาย" };

/** บรรทัดของรายการที่มีอยู่แล้ว (ทุกการ์ดของแถวเดิมใช้ชุดเดียวกัน) · `who` = บอกผู้ยื่นว่าเป็นผู้กดเองไหม */
export function adjustmentLines(f: AdjustmentFacts, person: boolean): HrCardLine[] {
  const source = f.fromCrm ? "ค่าคอมมิชชันจาก CRM" : f.sourceType && SOURCE_TH[f.sourceType];
  return [
    info(`พนักงาน: ${personTh(f)}${f.employeeEnded ? " · พ้นสภาพแล้ว" : ""}`),
    info(`รายการ: ${signTh(f.kind)} · ${KIND_TH[f.kind] ?? f.kind}${f.hours !== null ? ` · ${f.hours} ชั่วโมง` : ""} · ${ONE_OFF}`),
    info(`จำนวนเงิน: ${signedBaht(f.kind, f.amountSatang)}`),
    info(`งวด: ${periodTh(f.periodKey)} · สถานะ ${STATUS_TH[f.status] ?? f.status}${f.runStatus ? ` · อยู่ในรอบงวด ${f.runPeriodKey} (${RUN_TH[f.runStatus] ?? f.runStatus})` : " · ยังไม่เข้ารอบจ่าย"}`),
    info(`ผู้ยื่น: ${typed(f.requesterName) ?? (f.sourceType || f.fromCrm ? "ระบบ" : "ไม่ทราบ")}${person && f.requestedByViewer ? " (คุณเป็นผู้ยื่นเอง)" : ""}`),
    ...ownMoneyLines(person && f.ownRow),
    ...(source ? [info(`ที่มา: ${source}`)] : []),
    ...(f.hasNote ? [info("มีหมายเหตุของผู้ยื่น — อ่านได้ที่หน้าเงินเดือน")] : []),
    ...(f.kind === "DEDUCTION" ? [info(f.consent ? `หนังสือยินยอมให้หัก: มี${f.consent.ref ? ` เลขที่ ${typed(f.consent.ref) ?? ""}` : ""} · ${dayTh(f.consent.day)}` : "หนังสือยินยอมให้หัก: ระบบไม่มีบันทึก — ตรวจเอกสารของพนักงานก่อน")] : []),
  ];
}
/** ลายนิ้วมือของแถวที่คนเห็น — `amountSatang`/`status`/`periodKey`/`runId`/`landsIn` ถูกส่งต่อให้บริการเทียบเอง */
export type AdjustBasis = Exclude<HrBasis, string> & { status: string; amountSatang: number; periodKey: string; runId: string; landsIn: string };
export const adjustmentBasis = (f: AdjustmentFacts, landsIn: string): AdjustBasis => ({
  status: f.status, amountSatang: f.amountSatang, periodKey: f.periodKey, runId: f.runId ?? "", landsIn, runStatus: f.runStatus ?? "", kind: f.kind, fromStock: f.fromStock, draftV2: f.draftV2, consent: f.consent ? `${f.consent.ref ?? ""}|${f.consent.day}` : "", draftNet: f.draftNetSatang ?? "",
});
export const ADJUST_EXPECT = ["status", "amountSatang", "periodKey", "runId", "landsIn"] as const;
export const toExpect = (e: AdjustBasis, lands: boolean): AdjustExpect => ({ status: e.status, amountSatang: e.amountSatang, periodKey: e.periodKey, runId: e.runId || null, ...(lands ? { landsIn: e.landsIn } : {}) });

export const SELF_TH = {
  requester: "คุณเป็นผู้ยื่นรายการนี้เอง — ให้เจ้าของร้านหรือผู้มีสิทธิ์อนุมัติคนอื่นตัดสิน",
  own: "รายการนี้เป็นเงินของคุณเอง — ให้เจ้าของร้านหรือผู้มีสิทธิ์อนุมัติคนอื่นทำแทน",
} as const;
const SELF_EN = "The acting person cannot decide on their own request or their own pay. The owner or another approver must do it.";
/** กติกาของตัวเอง (เจ้าของร้านยกเว้น) — กติกาเดียวกับบริการ แต่ตรวจก่อนจองข้อเสนอ ⇒ ข้อเสนอคง PENDING ให้คนอื่นกด */
export function assertNotSelf(actor: ApiActor, v: HrViewer, f: AdjustmentFacts, act: "APPROVE" | "REJECT" | "CANCEL" | "MOVE"): void {
  if (!isPerson(actor) || v.role === "OWNER") return;
  const add = isAddKind(f.kind);
  if ((act === "APPROVE" || act === "REJECT") && f.requestedByViewer) throw hrForbidden(SELF_TH.requester, SELF_EN);
  if (!f.ownRow) return;
  if (act === "REJECT" && add) return;
  if (act === "CANCEL" && f.status === "PENDING" && f.requestedByViewer && add) return;
  throw hrForbidden(SELF_TH.own, SELF_EN);
}
