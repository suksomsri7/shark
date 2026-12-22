// access.ts — "คน" ทำ op ของ HR ได้ไหม (HRAPI-0 · มติ R2/R4) — ตัวตัดสินเดียวของเครื่องมือผู้ช่วย · ด่านกดยืนยัน · ตัวรัน op
//
// `op.action` = scope ของ "คีย์ API" (บางตัวไม่มีคนถือได้เลย — API_KEY_ONLY_PERMISSIONS) ⇒ คนต้องตัดสินด้วย **ด่านของหน้าจอ** ไม่ใช่ชื่อ scope:
//   hr.employee.read → หน้าทะเบียนพนักงาน (hrPageAccessOf.register) · hr.roster.read → ผู้อ่านตารางกะ (canReadRoster)
//   hr.payroll.read · hr.payrun.read → ผู้ดูเงินเดือน (canViewPayroll — MANAGER ไม่ผ่านเอง · แคบกว่า evaluate โดยตั้งใจ)
//   hr.payroll.* · hr.payadjust.* → คีย์ RBAC **และ** ผู้ดูเงินเดือน (เท่าหน้าจอ — payroll-actions.ts) · ยกเว้น op ที่ประกาศ `noPayGate` (ขอปรับเงิน)
//   scope งานเขียนของคีย์ (hr.*.write · hr.time.* · hr.files.read …) ไม่แปลงเป็นคีย์ของคนให้ ⇒ op ต้องประกาศ `personKeys` เอง (ไม่ประกาศ = โหลดไม่ขึ้น)
//   op ของตัวพนักงานเอง (`person`) → ไม่มีคีย์ RBAC · ต้องเป็นบัญชีที่ผูกกับพนักงาน (actor.ts hrSelfEmployee — อ่านฐานข้อมูล)
// 🔴 ห้าม import ของที่ลาก `@/lib/env` (ทะเบียน AI โหลดไฟล์นี้ในโหมดไร้ env — fitness F10)
import { canViewPayroll, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { API_KEY_ONLY_PERMISSIONS } from "@/lib/core/permissions";
import type { ApiOp } from "@/lib/api/op";
import { hrPageAccessOf, type HrViewer } from "../privacy";
import { canReadRoster } from "../roster-board";
import { hrScopeOf, isAllBranches } from "../scope";
import type { HrCardLine } from "./card";

export type { HrViewer } from "../privacy";

/**
 * ช่องทางของ op (มติ R1): `rest+tool` = REST ด้วยคีย์ + เครื่องมือผู้ช่วย/MCP · `tool` = เสนอให้คนยืนยันเท่านั้น (คีย์ยิง REST ตรง = 403
 * human_confirmation_required) · `rest` = REST เท่านั้น (ไฟล์ · ของที่ไม่ให้ผู้ช่วยเห็น)
 */
export type HrChannel = "rest+tool" | "tool" | "rest";
/** `covers` = ช่องของ input ที่ label บอกครบแล้ว (ไม่ต้องมีบรรทัดซ้ำใน `card`) */
export type HrTarget = { ok: true; label: string; covers?: readonly string[] } | { ok: false; gone?: boolean };
/** ตัวเลข/ลายนิ้วมือที่คนเห็นตอนกด — สตริง = ลายนิ้วมือ · object = ค่าที่ handler ส่งต่อให้บริการเทียบเอง (`hrExpected`) */
export type HrBasis = string | Readonly<Record<string, string | number | boolean | null>>;
export type HrOpMeta = {
  /** บังคับทุก op ที่ไม่ใช่การอ่าน */
  channel: HrChannel;
  /** ของ "ตัวพนักงานเอง" — คีย์ API (REST และ MCP) = 403 person_required · action = HR_SELF_ACTION · ไม่มี personKeys */
  person: boolean;
  /** scope ที่คีย์ต้องถือเพิ่มจาก `action` */
  needs: readonly string[];
  /** ระดับของงานเขียน (มติ R1) — บังคับทุก op ที่ไม่ใช่การอ่าน · 3 = เสนอให้คนยืนยันเท่านั้น */
  tier?: 1 | 2 | 3;
  /** การอ่านที่ต้องส่งเนื้อคำขอ (POST) และ **ไม่เขียนอะไรเลย** — เช่น คำนวณให้ดูก่อน */
  preview?: true;
  /** คีย์ RBAC ของปุ่มจริง (มีตัวใดตัวหนึ่ง) — บังคับทุก op เขียน และ op อ่านที่ scope ไม่มีด่านหน้าจอให้แปลง */
  personKeys?: readonly string[];
  /** กติกาของหน้าจอที่คีย์ตัวเดียวบอกไม่ได้ (ตรวจเพิ่มจาก personKeys) — งานเขียนเงินเดือน/ไฟล์ ต้องมี (`payView` · `allBranches` · `ownerOnly` · `gates(...)`) */
  personGate?: (v: HrViewer) => boolean;
  /** งานเขียนฝั่งเงินที่หน้าจอ **ไม่** บังคับให้เห็นเงินเดือน (ขอปรับเงินเท่านั้น) — เหตุผล ≥ 10 ตัวอักษร แทน personGate */
  noPayGate?: string;
  /** Tier 3 ที่ยืนยันชั้นเดียวพอ — ต้องบอกเหตุผล (ไม่ประกาศ = ต้องเป็น danger หรือ tool.risk "DESTRUCTIVE") */
  risk?: { level: "NORMAL"; reason: string };
  /**
   * ยกระดับเป็นยืนยันสองชั้น "รายใบ" (HRAPI-10-FIX · F3): จริง = ข้อเสนอใบนี้ risk DESTRUCTIVE แม้ op ประกาศ NORMAL — ใช้เมื่อความเสี่ยงขึ้นกับคน/ค่า
   *   (เช่น เจ้าของร้านทำแล้วมีผลทันที คนอื่นเป็นแค่คำขอ) · ลดระดับไม่ได้ · ตัดสินครั้งเดียวตอนเสนอ ⇒ สิ่งที่ใช้ตัดสินต้องอยู่ใน `basis` ด้วย
   */
  escalate?: (c: HrTargetCtx) => Promise<boolean>;
  /** คำตอบ/การ์ดมีตัวเลขเงิน ⇒ คนใช้ได้เฉพาะแชทส่วนตัว · ไม่ระบุ = op ที่แตะ scope เงินเดือน/ไฟล์ (สะพานสแกนผลซ้ำอีกชั้น) */
  money?: boolean | ((c: HrTargetCtx) => boolean);
  /** ข้อความส่วนตัวที่ไม่ใช่เงิน (บันทึก/ใบเตือน/คะแนน/เหตุผล) ในคำตอบหรือบนการ์ด — บังคับเมื่อ `exposes` หรือ input มีช่องข้อความอิสระ (op.ts) */
  private?: HrPrivate;
  /** ช่องข้อความส่วนตัวที่ขึ้นการ์ดเต็ม เพราะผู้กดต้องอ่านก่อนลงชื่อ (เช่น เหตุผลยกเลิกใบ) — ใช้ได้เฉพาะ op ที่ `private: true` (แชทส่วนตัวเท่านั้น) */
  cardShows?: readonly string[];
  /** ชื่อช่องในรายการต้องห้าม (output.ts) ที่ op นี้ตั้งใจส่งออก */
  exposes?: readonly string[];
  /** ช่องข้อความที่ต้องถึงผู้อ่านครบ (HRAPI-10-FIX · F2) — ไม่ถูกตัดที่ 500 ตัวเหมือนช่องอื่น · op ต้องคุมความยาวเองให้อยู่ใน 8 KB และบอกเมื่อส่งไม่ครบ */
  whole?: readonly string[];
  /** เครื่องมือเขียนมือของเดิมที่ครอบ op นี้ให้ "คน" แล้ว ⇒ เครื่องมือของทะเบียนยื่นให้คีย์ API เท่านั้น (คนไม่เห็นของซ้ำ) */
  handTool?: string;
  /** คำอธิบาย/ค่าที่ใช้ได้ของตัวแปรใน path (JSON Schema) — ให้โมเดลไม่ต้องเดา */
  params?: Readonly<Record<string, Record<string, unknown>>>;
  /** ข้อเสนอ (บังคับ): ของที่จะถูกแตะ ในสายตาของผู้กระทำ — label ขึ้นหัวการ์ด · ok:false = มองไม่เห็น/ไม่มีสิทธิ์ (`gone` = ข้อมูลหายไปหลังเสนอ) */
  target?: (c: HrTargetCtx) => Promise<HrTarget>;
  /** ข้อเสนอ (บังคับ): บรรทัดไทยของ **ทุกช่อง** ใน input (เดิม → ใหม่ เมื่ออ่านค่าเดิมได้) — ช่องที่ไม่มีบรรทัด = เสนอไม่ได้ */
  card?: (input: Record<string, unknown>, c: HrTargetCtx) => readonly HrCardLine[] | Promise<readonly HrCardLine[]>;
  /** ข้อเสนอ (บังคับใน Tier 3): ข้อมูลที่ใช้ตัดสินใจ — ตอนยืนยันไม่ตรงกับตอนเสนอ = ข้อมูลเปลี่ยน ไม่เขียนอะไร */
  basis?: (c: HrTargetCtx) => Promise<HrBasis>;
  /** เรื่องเงินของ **คนกดยืนยัน** เอง (มีเงินเดือนในรอบ/เป็นเงินเดือนตัวเอง) — การ์ดทำตอนเสนอในสายตาผู้เสนอ (คีย์/คนอื่น) จึงไม่รู้ · คืนบรรทัดไทย หรือ null (HRAPI-78 · NOTE 5) */
  ownTh?: (c: HrTargetCtx) => Promise<string | null>;
  /** ชื่อค่าใน `basis` ที่ handler ต้องหยิบด้วย `hrExpected(actor)` ส่งให้บริการเทียบในธุรกรรมเดียวกับการเขียน (บังคับกับอนุมัติ/จ่าย/กลับรายการ) */
  expect?: readonly string[];
  /** ข้อความไทยเมื่อยืนยันแล้วทำสำเร็จ (ไม่ระบุ = "<label>เรียบร้อยแล้ว") — ฟังก์ชัน = จากผลดิบของ handler (เช่น "อนุมัติแล้ว แต่ยังไม่ลงบัญชี") */
  doneTh?: string | ((data: unknown) => string);
};
/**
 * ข้อความส่วนตัวออกให้คนได้เฉพาะแชทส่วนตัว (HRAPI-1-FIX · B1) — คีย์ API ไม่เกี่ยว (ไม่มีห้อง):
 *   `true` / ฟังก์ชัน = ห้องที่มีคนอื่น → ปฏิเสธทั้งคำสั่ง (ข้อความเดียวกับเรื่องเงิน)
 *   `{ strip }` = การอ่านเท่านั้น: ห้องที่มีคนอื่น → ตัดช่องชื่อเหล่านี้ทุกชั้น แล้วบอกว่า `withheld`
 *   `{ none }`  = ช่องที่ดูเหมือนข้อความอิสระ แต่ไม่ใช่เรื่องของคน — บอกเหตุผล ≥ 10 ตัวอักษร
 */
export type HrPrivate = true | ((c: HrTargetCtx) => boolean) | { strip: readonly string[] } | { none: string };
export type HrTargetCtx = { actor: import("@/lib/api/actor").ApiActor; ctx: { tenantId: string; systemId: string }; params: Record<string, string>; input: Record<string, unknown> };
export type HrApiOp = ApiOp & { readonly hr: HrOpMeta };

/** action ของทุก op ที่เป็น "ของตัวพนักงานเอง" — ไม่มีคีย์/คนถือได้ (ไม่อยู่ในชุดใด) · ด่านจริง = บัญชีผูกกับพนักงาน */
export const HR_SELF_ACTION = "hr.self.use";
/** scope/คีย์ที่แตะเงินเดือนหรือไฟล์เงินเดือน */
export const isHrPayKey = (k: string): boolean => /^hr\.(payroll|payrun|payadjust|files)\./.test(k);
const NEEDS_PAY_VIEW = /^hr\.(payroll|payadjust)\./;

/** คนถือสิทธิ์ที่ตรงกับ scope/คีย์นี้ไหม (ด่านของหน้าจอ) · `noPay` = op ที่ประกาศ noPayGate */
export function hrPersonCan(v: HrViewer | null | undefined, key: string, opts: { noPay?: boolean } = {}): boolean {
  if (!isRealPerson(v)) return false;
  if (key === "hr.employee.read") return hrPageAccessOf(v).register;
  if (key === "hr.roster.read") return canReadRoster(v);
  if (key === "hr.payroll.read" || key === "hr.payrun.read") return canViewPayroll(v);
  if (API_KEY_ONLY_PERMISSIONS.has(key)) return false; // scope ของคีย์ ไม่มีคนถือ — op ต้องประกาศ personKeys
  if (NEEDS_PAY_VIEW.test(key) && !opts.noPay && !canViewPayroll(v)) return false; // MANAGER ผ่าน evaluate ทุกคีย์ แต่ไม่ใช่ผู้ดูเงินเดือน
  return evaluate(v, { module: "hr", action: key });
}
const isRealPerson = (v: HrViewer | null | undefined): v is HrViewer => !!v && !!v.userId && !v.userId.startsWith("apikey:");

// ── ด่านสำเร็จรูปของ `personGate` ──
export const payView = (v: HrViewer): boolean => canViewPayroll(v);
export const allBranches = (v: HrViewer): boolean => isAllBranches(hrScopeOf(v));
export const ownerOnly = (v: HrViewer): boolean => v.role === "OWNER";
/** ต้องผ่านทุกด่าน เช่น `gates(payView, allBranches)` = รอบเงินเดือน */
export const gates = (...g: ((v: HrViewer) => boolean)[]) => (v: HrViewer): boolean => g.length > 0 && g.every((f) => f(v) === true);

/** คีย์ของคนกดยืนยัน (ตัวแรก = คีย์หลักของตารางข้อเสนอ) · ของตัวพนักงานเอง = HR_SELF_ACTION (ไม่ใช่คีย์ RBAC) */
export function hrPersonKeysOf(op: Pick<HrApiOp, "action" | "hr">): readonly string[] {
  return op.hr.person ? [HR_SELF_ACTION] : (op.hr.personKeys ?? [op.action]);
}

/** คนนี้ทำ op นี้ได้ไหม (ระดับร้าน — สาขา/แถวตรวจใน op/บริการ · ของตัวพนักงานเอง: ผูกกับพนักงานไหม ตรวจที่ assertHrSelf) */
export function hrPersonCanOp(v: HrViewer | null | undefined, op: Pick<HrApiOp, "action" | "hr">): boolean {
  if (!isRealPerson(v)) return false;
  if (!op.hr.person && !hrPersonKeysOf(op).some((k) => hrPersonCan(v, k, { noPay: !!op.hr.noPayGate }))) return false;
  return op.hr.personGate ? op.hr.personGate(v) === true : true;
}

/** scope ที่ไม่มีด่านหน้าจอให้แปลง — op อ่านที่เปิดเป็นเครื่องมือด้วย scope เหล่านี้ต้องประกาศ personKeys (op เขียนต้องประกาศเสมอ) */
const MAPPED_READS: ReadonlySet<string> = new Set(["hr.employee.read", "hr.roster.read", "hr.payrun.read"]);
export const hrScopeNeedsPersonKeys = (action: string): boolean => API_KEY_ONLY_PERMISSIONS.has(action) && !MAPPED_READS.has(action);

/** op ที่แตะ scope เงินเดือน/ไฟล์ (ของคีย์หรือของคน) */
export const isHrPayOp = (op: Pick<HrApiOp, "action" | "hr">): boolean => [op.action, ...op.hr.needs, ...(op.hr.personKeys ?? [])].some(isHrPayKey);

/** Membership ของคนใน actor ของ AI → ผู้ดูของ HR */
export const hrViewerFrom = (m: MembershipCtx, userId: string): HrViewer => ({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? [...m.unitAccess] : [], permissions: { ...(m.permissions ?? {}) }, userId });
