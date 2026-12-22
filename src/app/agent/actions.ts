"use server";
// app/agent/actions.ts — server action ของพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a · SN-2)
// 🔴 ทุก export = agentAction(…) / agentPublicAction(…) เท่านั้น (ด่าน Host/Origin/เซสชันอยู่ในตัวห่อ · fitness F-AG6)
// 🔴 ไม่รับโทเค็นเซสชันจากอินพุต · ไม่คืนโทเค็นใด ๆ · อินพุตเลือกเฉพาะคีย์ที่รู้จักก่อนส่งให้บริการ (คีย์อื่นจากคำขอถูกตัดทิ้ง)
// 🔴 ผลล้มของบริการส่งต่อตรงตัว (OC-7) — จอแปลข้อความเอง (รอบ b)
// รอบ b: สมัคร/ถอน · เชิญเพื่อน (ไม่คืนโทเค็นเชิญ) · จัดการทีมด้วย "ลำดับ + ลายนิ้วมือ" (id ผู้ใช้ไม่ออกจากเซิร์ฟเวอร์) · ลบตัวเอง/ปิดเอเจนซี่ · ภาษา
import { setUiLocaleAction } from "@/i18n/locale-actions";
import {
  agentAcceptInvite,
  agentApply,
  agentTeam,
  agentWithdraw,
  closeMyIdentity,
  createTeammateInvite,
  disableTeammate,
  eraseTeammate,
  portalBook,
  portalCancelRequest,
  portalConfirm,
  portalCreateApiKey,
  portalCreateWebhook,
  portalDeleteWebhook,
  portalHold,
  portalPaxPrepare,
  portalPaxSave,
  portalQuote,
  portalRelease,
  portalRevokeApiKey,
  portalSetLogo,
  portalTestWebhook,
  portalUpdateWebhook,
  portalWebhookDeliveries,
  requestAgentLoginCode,
  selectAgentAccount,
  setTeammateRole,
  verifyAgentLoginCode,
} from "@/lib/platform/agent-auth";
import {
  type AgentReq,
  agentAction,
  agentPublicAction,
  agentWebMeta,
  clearAgentSession,
  safeNext,
  setAgentSession,
  withAgentToken,
} from "@/lib/platform/agent-web";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const str = (v: unknown, max: number): string => (typeof v === "string" && v.length <= max ? v : "");
const NOT_FOUND = { ok: false as const, code: "NOT_FOUND" as const };
/** ผลล้มที่ส่งให้จอ: เฉพาะ code · reason · retryAfterSec (ไม่มีข้อความ/ค่าอื่นของบริการ) */
type Fail = { ok: false; code: string; reason?: string; retryAfterSec?: number };
/** INVITE_INVALID รูปเดียวเสมอ (ไม่มี reason — ไม่บอกว่าหมดอายุ/ใช้แล้ว/ร้านอื่น) */
const pass = (r: Fail): Fail =>
  r.code === "INVITE_INVALID" ? { ok: false, code: r.code } : { ok: false, code: r.code, ...(r.reason !== undefined ? { reason: r.reason } : {}), ...(typeof r.retryAfterSec === "number" ? { retryAfterSec: r.retryAfterSec } : {}) };
const ROLES = ["OWNER", "ADMIN", "SALES", "ACCOUNTING"] as const;
type Role = (typeof ROLES)[number];
const roleOf = (v: unknown): Role | null => (typeof v === "string" && (ROLES as readonly string[]).includes(v) ? (v as Role) : null);
const PAYEES = ["TH_JURISTIC", "TH_FOUNDATION", "TH_PERSON", "FOREIGN"] as const;
/** รุ่นประกาศของร้านที่จอแสดง (ต้องตรงกับ AGENCY_APPLY_PRIVACY_NOTICE_VERSION ของบริการ — ไม่ตรง ⇒ บริการตอบ VALIDATION ไม่บันทึก) */
const APPLY_NOTICE_VERSION = "agency-apply-v1";
type Application = Parameters<typeof agentApply>[1]["application"];
/** ช่องเสริม: ว่าง ⇒ ไม่ส่ง (บริการถือว่าไม่ได้แจ้ง) */
const opt = (v: unknown, max: number): string | undefined => {
  const s = str(v, max).trim();
  return s ? s : undefined;
};

/** ขอรหัสทางอีเมล — ผลรูปเดียวกันไม่ว่ามีบัญชีหรือไม่ (บริการ) */
export const agentRequestCodeAction = agentPublicAction(async ({ meta }, input) => {
  return requestAgentLoginCode({ email: str(rec(input).email, 320) }, meta);
});

/** ยืนยันรหัส → ตั้งคุกกี้ session (หมุน: session เดิมของคุกกี้ถูกเพิกถอนใน setAgentSession) → { ok:true, next } */
export const agentVerifyCodeAction = agentPublicAction(async ({ meta }, input) => {
  const i = rec(input);
  const v: { email: string; codeId: string; code: string; signup?: { agencyName: string; ownerName: string }; teammateInvite?: string; teammateName?: string } = {
    email: str(i.email, 320),
    codeId: str(i.codeId, 64),
    code: str(i.code, 16),
  };
  if (i.signup !== undefined) {
    const s = rec(i.signup);
    v.signup = { agencyName: str(s.agencyName, 200), ownerName: str(s.ownerName, 200) };
  }
  if (i.teammateInvite !== undefined) v.teammateInvite = str(i.teammateInvite, 1024);
  if (i.teammateName !== undefined) v.teammateName = str(i.teammateName, 200);
  const r = await verifyAgentLoginCode(v, meta);
  if (!r.ok) return pass(r);
  await setAgentSession(r.token, r.expiresAt);
  return { ok: true as const, next: safeNext(i.next) };
});

/** ออกจากระบบเครื่องนี้ — เพิกถอน session ของคุกกี้ (ถ้ามี) + ลบคุกกี้ · ไม่ต้องมีเซสชันที่ใช้ได้ (คุกกี้ค้างก็ลบได้) */
export const agentLogoutAction = agentPublicAction(async () => {
  await clearAgentSession("this");
  return { ok: true as const };
});

/** ออกจากระบบทุกเครื่องของผู้ใช้ + ลบคุกกี้ · session ตายแล้ว ⇒ เพิกถอนใบของคุกกี้ (ถ้ามี) + ลบคุกกี้ค้าง แล้วตอบ FORBIDDEN SESSION (r1 ข้อ 6) */
export const agentLogoutAllAction = agentPublicAction(async ({ req }) => {
  if (!req) {
    await clearAgentSession("this");
    return { ok: false as const, code: "FORBIDDEN" as const, reason: "SESSION" };
  }
  const r = await clearAgentSession("all");
  return r.ok ? { ok: true as const } : r;
});

/** เลือกร้าน (คำใบ้ UI) — ไม่ผ่านทุกกรณี ⇒ NOT_FOUND รูปเดียว · ไม่คืน id ภายใน */
export const agentSelectShopAction = agentAction(async (req, input) => {
  const shop = str(rec(input).shop, 80);
  if (!shop) return { ...NOT_FOUND };
  const r = await withAgentToken(req, (t) => selectAgentAccount(t, { shopSlug: shop }));
  if (r.ok) return { ok: true as const, role: r.role, status: r.status };
  if (r.code === "FORBIDDEN" || r.code === "BUSY") return r.reason === undefined ? { ok: false as const, code: r.code } : { ok: false as const, code: r.code, reason: r.reason };
  return { ...NOT_FOUND };
});

/** รับคำเชิญของร้าน — โทเค็นเชิญมาทาง body ของ POST เท่านั้น (หน้าอ่านจาก fragment) · ผลไม่มี id บัญชี */
export const agentAcceptInviteAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = str(i.shop, 80);
  if (!shop) return { ...NOT_FOUND };
  const inviteToken = i.inviteToken === undefined ? undefined : str(i.inviteToken, 1024);
  const meta = await agentWebMeta();
  const r = await withAgentToken(req, (t) => agentAcceptInvite(t, inviteToken === undefined ? { shopSlug: shop } : { shopSlug: shop, inviteToken }, meta));
  if (!r.ok) return pass(r);
  return { ok: true as const, status: r.status, replayed: r.replayed };
});

// ═══════════════ รอบ b ═══════════════

/** สมัครกับร้าน — ต้องติ๊กรับทราบประกาศของร้าน (ack) · รุ่นประกาศใส่ที่เซิร์ฟเวอร์ · ช่องเสริมที่ว่างไม่ส่ง · ผลไม่มี id บัญชี */
export const agentApplyAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = str(i.shop, 80);
  if (!shop) return { ...NOT_FOUND };
  if (i.ack !== true) return { ok: false as const, code: "VALIDATION", reason: "ACK" };
  const a = rec(i.application);
  const c = rec(a.contact);
  const payeeType = PAYEES.find((p) => p === a.payeeType);
  if (!payeeType) return { ok: false as const, code: "VALIDATION" };
  const application: Application = {
    legalName: str(a.legalName, 400).trim(),
    payeeType,
    contact: { name: str(c.name, 400).trim() },
    consentVersion: APPLY_NOTICE_VERSION,
  };
  const taxId = opt(a.taxId, 40);
  const branchCode = opt(a.branchCode, 10);
  const country = payeeType === "FOREIGN" ? opt(a.country, 4)?.toUpperCase() : undefined;
  const phone = opt(c.phone, 80);
  const email = opt(c.email, 400);
  const lineId = opt(c.lineId, 128);
  const licenceNo = opt(a.licenceNo, 80);
  const licenceExpiry = opt(a.licenceExpiry, 10);
  if (taxId) application.taxId = taxId;
  if (branchCode) application.branchCode = branchCode;
  if (country) application.country = country;
  if (a.vatRegistered === true) application.vatRegistered = true;
  if (phone) application.contact.phone = phone;
  if (email) application.contact.email = email;
  if (lineId) application.contact.lineId = lineId;
  if (licenceNo) application.licenceNo = licenceNo;
  if (licenceExpiry) application.licenceExpiry = licenceExpiry;
  const meta = await agentWebMeta();
  const r = await withAgentToken(req, (t) => agentApply(t, { shopSlug: shop, application }, meta));
  if (!r.ok) return pass(r);
  return { ok: true as const, status: r.status, replayed: r.replayed };
});

/** ถอนใบสมัคร (PENDING) — ผลไม่มี id บัญชี */
export const agentWithdrawAction = agentAction(async (req, input) => {
  const shop = str(rec(input).shop, 80);
  if (!shop) return { ...NOT_FOUND };
  const meta = await agentWebMeta();
  const r = await withAgentToken(req, (t) => agentWithdraw(t, { shopSlug: shop }, meta));
  if (!r.ok) return pass(r);
  return { ok: true as const, status: r.status };
});

/** เชิญเพื่อนร่วมทีม — บริการส่งจดหมายเอง · 🔴 โทเค็นเชิญไม่ออกจากเซิร์ฟเวอร์ (คืนแค่เวลาหมดอายุ) */
export const agentTeamInviteAction = agentAction(async (req, input) => {
  const i = rec(input);
  const role = roleOf(i.role);
  if (!role) return { ok: false as const, code: "VALIDATION" };
  const meta = await agentWebMeta();
  const r = await withAgentToken(req, (t) => createTeammateInvite(t, { email: str(i.email, 320).trim(), role }, meta));
  if (!r.ok) return pass(r);
  return { ok: true as const, expiresAt: r.expiresAt };
});

/**
 * จัดการสมาชิกทีม (เปลี่ยนบทบาท · ปิดการใช้งาน · ลบ) — จอส่ง "ลำดับในรายชื่อ + ชื่อ + บทบาท + สถานะ" ที่เห็น (ไม่มี id ผู้ใช้ในจอ)
 * เซิร์ฟเวอร์อ่านทีมสดแล้วต้องตรงทุกช่อง ⇒ ไม่ตรง (มีคนแก้ก่อน) = STALE · ตัวเองทำผ่านเมนูนี้ไม่ได้ (ใช้ "ลบบัญชีผู้ใช้ของฉัน") · สิทธิ์ตัดสินในบริการ
 */
export const agentTeamMemberAction = agentAction(async (req, input) => {
  const i = rec(input);
  const at = typeof i.at === "number" && Number.isInteger(i.at) && i.at >= 0 && i.at < 500 ? i.at : -1;
  const op = i.op === "role" || i.op === "disable" || i.op === "erase" ? i.op : null;
  const to = roleOf(i.to);
  if (at < 0 || !op || (op === "role" && !to)) return { ok: false as const, code: "VALIDATION" };
  const team = await withAgentToken(req, (t) => agentTeam(t));
  if (!team.ok) return pass(team);
  const m = team.items[at];
  if (!m || m.me || m.displayName !== str(i.name, 200) || m.role !== i.role || m.status !== i.status) return { ok: false as const, code: "STALE" };
  // r1 (ผู้ตรวจ): ลายนิ้วมือซ้ำกับแถวอื่นในรายชื่อสด ⇒ ไม่รู้แน่ว่าเป็นคนไหน ⇒ STALE ไม่ทำอะไร
  if (team.items.filter((x) => x.displayName === m.displayName && x.role === m.role && x.status === m.status).length > 1) return { ok: false as const, code: "STALE", reason: "AMBIGUOUS" };
  const target = { targetUserId: m.agentUserId };
  const r =
    op === "role" && to
      ? await withAgentToken(req, (t) => setTeammateRole(t, { ...target, role: to }))
      : op === "disable"
        ? await withAgentToken(req, (t) => disableTeammate(t, target))
        : await withAgentToken(req, (t) => eraseTeammate(t, target));
  return r.ok ? { ok: true as const } : pass(r);
});

/** คำยืนยันการลบที่จอให้พิมพ์ (ไทย/อังกฤษ — ตรงกับ agent.json dlg.eraseWord) */
const ERASE_WORDS = new Set(["ลบ", "DELETE"]);
/** ลบบัญชีผู้ใช้ของตัวเอง (ยืนยัน 2 ชั้น · confirm ต้องเป็น true + คำที่พิมพ์ต้องตรง ตรวจที่เซิร์ฟเวอร์) — สำเร็จ ⇒ ลบคุกกี้ (session ถูกลบในบริการแล้ว) */
export const agentEraseMeAction = agentAction(async (req, input) => {
  const i = rec(input);
  if (i.confirm !== true || !ERASE_WORDS.has(str(i.word, 20).trim())) return { ok: false as const, code: "VALIDATION", reason: "CONFIRM_WORD" };
  const team = await withAgentToken(req, (t) => agentTeam(t));
  if (!team.ok) return pass(team);
  const me = team.items.find((x) => x.me);
  if (!me) return { ok: false as const, code: "STALE" };
  const target = { targetUserId: me.agentUserId };
  const r = await withAgentToken(req, (t) => eraseTeammate(t, target));
  if (!r.ok) return pass(r);
  await clearAgentSession("this");
  return { ok: true as const };
});

/** ปิดเอเจนซี่ถาวร (OWNER) — ต้องพิมพ์ชื่อเอเจนซี่ให้ตรง (ชั้นที่ 2) · สำเร็จ ⇒ ลบคุกกี้ */
export const agentCloseAgencyAction = agentAction(async (req, input) => {
  const typed = str(rec(input).name, 200).trim();
  if (!typed || typed !== req.me.identity.displayName.trim()) return { ok: false as const, code: "VALIDATION", reason: "CONFIRM_NAME" };
  const r = await withAgentToken(req, (t) => closeMyIdentity(t, { confirm: true }));
  if (!r.ok) return pass(r);
  await clearAgentSession("this");
  return { ok: true as const };
});

/** ภาษาหน้าจอ ไทย/อังกฤษ (ก่อน/หลังเข้าระบบ) — ผ่านด่าน Host/Origin เหมือน action อื่น · ตั้งคุกกี้ภาษาเดิมของแอป */
export const agentSetLocaleAction = agentPublicAction(async (_ctx, input) => {
  const r = await setUiLocaleAction({ locale: str(rec(input).locale, 4) });
  return r.ok ? { ok: true as const } : { ok: false as const, code: "VALIDATION" };
});

// ═══════════════ TRIPS A2.1 รอบ b ▸ จองแทนลูกค้าในพอร์ทัลมือถือ ═══════════════
// 🔴 ร้าน = ชื่อย่อจาก path ของหน้าที่ผ่าน requireAgentShop (ส่งมาเป็นข้อความ) — บริการ portal* ตรวจซ้ำทุกคำขอว่าเป็นร้านของบัญชีนี้ (ไม่ใช่ ⇒ NOT_FOUND) ·
//    รหัสรอบ/hold ของร้านอื่นที่ส่งผ่านชื่อย่อร้านนี้ ⇒ NOT_FOUND (ขอบเขตบังคับในบริการ)
// 🔴 ไม่รับ now/deps/meta/scope/ช่องทาง/รหัสบัญชีจากลูกข่าย — เลือกเฉพาะคีย์ที่รู้จัก · คีย์ฟอร์มต้องเป็นรูปที่หน้าสุ่มให้ (22 ตัว) ·
//    ยอดส่งร้านที่คาดไว้ = ตัวเลขจาก portalQuote ที่จอแสดง (บริการตัดสิน PRICE_CHANGED ใต้ล็อก)
// 🔴 ผลที่ส่งให้จอ = ช่องที่จอใช้เท่านั้น (ไม่มีข้อความดิบของบริการ — จอแปลจากรหัส)
const FORM_KEY_RE = /^[A-Za-z0-9_-]{22}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const idIn = (v: unknown): string => (typeof v === "string" && ID_RE.test(v) ? v : "");
const shopIn = (v: unknown): string => (typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : "");
type PaxIn = { paxTypeId: string; qty: number }[];
/** ผู้เดินทางตามประเภท: ≤ 20 แถว · จำนวน 1–500 · ประเภทซ้ำ/ผิดรูป ⇒ null */
function paxIn(v: unknown): PaxIn | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > 20) return null;
  const out: PaxIn = [];
  for (const x of v) {
    const r = rec(x);
    const id = idIn(r.paxTypeId);
    const qty = r.qty;
    if (!id || typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 500 || out.some((o) => o.paxTypeId === id)) return null;
    out.push({ paxTypeId: id, qty });
  }
  return out;
}
type BookerIn = { name: string; phone?: string; email?: string };
function bookerIn(v: unknown): BookerIn | null {
  const r = rec(v);
  const name = str(r.name, 120).trim();
  if (!name) return null;
  const b: BookerIn = { name };
  const phone = opt(r.phone, 40);
  const email = opt(r.email, 200);
  if (phone) b.phone = phone;
  if (email) b.email = email;
  return b;
}
const remitIn = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 2_147_483_647 ? v : null);
const BAD = { ok: false as const, code: "VALIDATION" as const, reason: "BAD_INPUT" };
/** ผลล้มของพอร์ทัล: pass() + cause ของทางถือ (SOLD_OUT · HOLD_LIMIT · QUOTA · CLOSED) ถ้าบริการส่งมา */
type PFail = Fail & { cause?: string };
const pfail = (r: Fail & { cause?: unknown }): PFail => ({ ...pass(r), ...(typeof r.cause === "string" ? { cause: r.cause } : {}) });

type Num = number | null;
/** "3 ตัวเลข" + บรรทัดย่อย — คัดช่องจากผล portalQuote (รายการช่องอนุญาต · ไม่ส่งทั้งก้อน) */
export type PortalNumbers = {
  collectFromCustomerSatang: Num; remitToShopSatang: Num; agentEarnsSatang: Num; commissionSatang: Num; commissionVatSatang: number; whtSatang: number; whtGrossUp: boolean;
  whtRemitter: string; passThroughSatang: number; mode: string | null; rateBp: Num; fixedSatang: Num; payMethod: string | null; creditLeftSatang: Num; creditLeftAfterSatang: Num;
  overdue: boolean; bookable: boolean; blockReason: string | null; warnings: string[];
};
const nOrNull = (v: unknown): Num => (typeof v === "number" && Number.isSafeInteger(v) ? v : null);
const nOr0 = (v: unknown): number => (typeof v === "number" && Number.isSafeInteger(v) ? v : 0);
const sOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
function numbersOut(v: unknown): PortalNumbers {
  const n = rec(v);
  return {
    collectFromCustomerSatang: nOrNull(n.collectFromCustomerSatang), remitToShopSatang: nOrNull(n.remitToShopSatang), agentEarnsSatang: nOrNull(n.agentEarnsSatang), commissionSatang: nOrNull(n.commissionSatang),
    commissionVatSatang: nOr0(n.commissionVatSatang), whtSatang: nOr0(n.whtSatang), whtGrossUp: n.whtGrossUp === true, whtRemitter: typeof n.whtRemitter === "string" ? n.whtRemitter : "NONE",
    passThroughSatang: nOr0(n.passThroughSatang), mode: sOrNull(n.mode), rateBp: nOrNull(n.rateBp), fixedSatang: nOrNull(n.fixedSatang), payMethod: sOrNull(n.payMethod),
    creditLeftSatang: nOrNull(n.creditLeftSatang), creditLeftAfterSatang: nOrNull(n.creditLeftAfterSatang), overdue: n.overdue === true, bookable: n.bookable === true,
    blockReason: sOrNull(n.blockReason), warnings: Array.isArray(n.warnings) ? n.warnings.filter((w): w is string => typeof w === "string") : [],
  };
}
export type PortalQuoteOut = { ok: true; numbers: PortalNumbers; expectedRemitSatang: Num; bookable: boolean; blockReason: string | null; canSell: boolean; requestFirst: boolean; agentLeft: number };
function quoteOut(r: Rec): PortalQuoteOut {
  const n = numbersOut(r.numbers);
  return { ok: true, numbers: n, expectedRemitSatang: nOrNull(r.expectedRemitSatang), bookable: r.bookable === true, blockReason: sOrNull(r.blockReason), canSell: r.canSell === true, requestFirst: r.requestFirst === true, agentLeft: nOr0(r.agentLeft) };
}
/** ผลการจองที่จอใช้ */
export type PortalBookOut = { ok: true; status: string; code: string | null; remitSatang: Num; creditLeftSatang: Num; warning: string | null; duplicated: boolean; expiresAt: string | null };

/** ดูราคา (3 ตัวเลข + วงเงินก่อน/หลังจอง) — ไม่ถือ ไม่เขียนฐาน */
export const agentPortalQuoteAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), departureId = idIn(i.departureId), pax = paxIn(i.pax);
  if (!shop || !departureId || !pax) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalQuote(t, { shopSlug: shop, departureId, pax }));
  return r.ok ? quoteOut(r as unknown as Rec) : pfail(r);
});

/**
 * จองแทนลูกค้า "ยืนยันเลย" = ถือ → ยืนยัน ในคำขอเดียว (คีย์ฟอร์มเดิม ⇒ ผลเดิม) ·
 * ยืนยันไม่ผ่านหลังถือแล้ว ⇒ ผลล้ม + hold (ที่ยังถืออยู่) · ราคาเปลี่ยน ⇒ แนบใบเสนอราคาใหม่ให้จอแสดงและขอให้ยืนยันอีกครั้ง (ไม่ยืนยันเงียบ)
 */
export const agentPortalBookAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), departureId = idIn(i.departureId), pax = paxIn(i.pax), booker = bookerIn(i.booker), remit = remitIn(i.expectedRemitSatang);
  const formKey = typeof i.formKey === "string" && FORM_KEY_RE.test(i.formKey) ? i.formKey : "";
  if (!shop || !departureId || !pax || !booker || remit === null || !formKey) return { ...BAD };
  const agentRef = opt(i.agentRef, 64);
  const r = await withAgentToken(req, (t) => portalBook(t, { shopSlug: shop, departureId, pax, booker, ...(agentRef ? { agentRef } : {}), expectedRemitSatang: remit, formKey }));
  if (r.ok) return bookOut(r as unknown as Rec);
  const f = r as unknown as Rec;
  const holdId = typeof f.holdId === "string" ? f.holdId : undefined;
  const out: PFail & { holdId?: string; quote?: PortalQuoteOut } = { ...pfail(r), ...(holdId ? { holdId } : {}) };
  return withFreshQuote(req, out, shop, departureId, pax);
});

/**
 * ผลล้มที่เกี่ยวกับเงิน (ราคาเปลี่ยน · วงเงิน/กระเป๋าไม่พอ · ยอดค้างเลยกำหนด) ⇒ แนบใบเสนอราคาสดของบริการ (ตัวเลขและวงเงินล่าสุด) ·
 * จอใช้ใบนี้แทนใบเดิมทุกกรณี — ไม่ถอยกลับไปตัวเลขเก่า (รอบแก้ F1)
 */
const MONEY_FAILS = new Set(["PRICE_CHANGED", "CREDIT_LIMIT", "WALLET_INSUFFICIENT", "OVERDUE"]);
async function withFreshQuote<T extends PFail & { quote?: PortalQuoteOut }>(req: AgentReq, out: T, shop: string, departureId: string, pax: PaxIn): Promise<T> {
  if (!MONEY_FAILS.has(out.code)) return out;
  const q = await withAgentToken(req, (t) => portalQuote(t, { shopSlug: shop, departureId, pax }));
  if (q.ok) out.quote = quoteOut(q as unknown as Rec);
  return out;
}

/** ยืนยัน hold ที่ถืออยู่ (หลังราคาเปลี่ยน/วงเงินไม่พอแล้วแก้ไขได้) — คีย์ฟอร์มเดิม ⇒ ผลเดิม */
export const agentPortalConfirmAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), holdId = idIn(i.holdId), pax = paxIn(i.pax), booker = bookerIn(i.booker), remit = remitIn(i.expectedRemitSatang);
  const formKey = typeof i.formKey === "string" && FORM_KEY_RE.test(i.formKey) ? i.formKey : "";
  if (!shop || !holdId || !pax || !booker || remit === null || !formKey) return { ...BAD };
  const agentRef = opt(i.agentRef, 64);
  const r = await withAgentToken(req, (t) => portalConfirm(t, { shopSlug: shop, holdId, pax, booker, ...(agentRef ? { agentRef } : {}), expectedRemitSatang: remit, formKey }));
  if (r.ok) return bookOut(r as unknown as Rec);
  // รอบแก้ F1: ราคาเปลี่ยนอีกครั้ง/วงเงินไม่พอหลังยืนยันซ้ำ ⇒ ใบเสนอราคาสด (รอบ = departureId ของฟอร์ม · บริการตรวจขอบเขตเอง)
  const departureId = idIn(i.departureId);
  const out: PFail & { holdId?: string; quote?: PortalQuoteOut } = { ...pfail(r), holdId };
  return departureId ? withFreshQuote(req, out, shop, departureId, pax) : out;
});

/** ถือที่ไว้ก่อน (ยังไม่ตัดวงเงิน) / ส่งคำขอ (สินค้าต้องขอก่อน) — จำนวนที่นั่ง · คีย์ฟอร์มเดิม ⇒ hold เดิม */
export const agentPortalHoldAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), departureId = idIn(i.departureId);
  const qty = typeof i.qty === "number" && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 50 ? i.qty : 0;
  const formKey = typeof i.formKey === "string" && FORM_KEY_RE.test(i.formKey) ? i.formKey : "";
  if (!shop || !departureId || !qty || !formKey) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalHold(t, { shopSlug: shop, departureId, qty, formKey }));
  if (!r.ok) return pfail(r);
  // คีย์ฟอร์มเดิมแต่ที่ถือนั้นถูกใช้/หมดเวลา/ปล่อยไปแล้ว (เช่นรีเฟรชหลังจอง) ⇒ ไม่ใช่ "ถือแล้ว" — ให้จอเริ่มฟอร์มใหม่
  if (r.status !== "HELD" && r.status !== "REQUESTED") return { ok: false as const, code: "FORM_USED", reason: String(r.status) };
  return { ok: true as const, status: r.status, holdId: r.holdId, expiresAt: r.expiresAt, requested: r.status === "REQUESTED" };
});

/** ปล่อยที่ที่ถือไว้ */
export const agentPortalReleaseAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), holdId = idIn(i.holdId);
  if (!shop || !holdId) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalRelease(t, { shopSlug: shop, holdId }));
  return r.ok ? { ok: true as const } : pfail(r as Fail);
});

/** ถอนคำขอ "ต้องขอก่อน" ที่ร้านยังไม่ตอบ */
export const agentPortalCancelRequestAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), requestId = idIn(i.requestId);
  if (!shop || !requestId) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalCancelRequest(t, { shopSlug: shop, requestId }));
  return r.ok ? { ok: true as const } : pfail(r as Fail);
});

function bookOut(r: Rec): PortalBookOut {
  return {
    ok: true, status: typeof r.status === "string" ? r.status : "", code: typeof r.code === "string" ? r.code : null, remitSatang: nOrNull(r.remitSatang), creditLeftSatang: nOrNull(r.creditLeftSatang),
    warning: typeof r.warning === "string" ? r.warning : null, duplicated: r.duplicated === true, expiresAt: typeof r.holdExpiresAt === "string" ? r.holdExpiresAt : null,
  };
}

// ═══════════════ TRIPS A2.2 รอบ b ▸ รายชื่อผู้เดินทาง (เตรียมช่อง · บันทึกทีละคน) · โลโก้บนวอเชอร์ ═══════════════
// 🔴 รหัสการจองจาก URL ของหน้า (รูปเดียวกับบริการ) · ช่องผู้เดินทางเลือกเฉพาะคีย์ที่รู้จัก · ไม่ส่ง health/guardian/isMinorDeclared/docNumber:null เลย
// 🔴 คีย์กันซ้ำของการบันทึกมาจากจอ (สุ่มต่อการกดบันทึก) · rev ที่คาดไว้ = rev ที่จอได้จาก portalBooking (บริการตัดสินภายใต้ CAS)
const CODE_IN_RE = /^[A-Za-z0-9_-]{1,40}$/;
const IDEM_IN_RE = /^[A-Za-z0-9_-]{8,90}$/;
const codeIn = (v: unknown): string => (typeof v === "string" && CODE_IN_RE.test(v) ? v : "");
const PAX_TEXT_KEYS = ["fullName", "nationality", "dob", "sex", "docType", "docNumber", "docExpiry", "phone", "birthPlace", "certLevel", "lastDiveAt", "finSize", "pickupHotel"] as const;
type PaxFieldsIn = Record<string, string | number | null>;
/** ช่องผู้เดินทางจากจอ: คีย์ที่รู้จักเท่านั้น · ข้อความ ≤ 200 ตัว · ค่าว่าง ⇒ null (ล้าง) ยกเว้นเลขเอกสาร (ไม่ส่งเลย) · จำนวนครั้งที่ดำ = จำนวนเต็ม */
function paxFieldsIn(v: unknown): PaxFieldsIn | null {
  const r = rec(v);
  const out: PaxFieldsIn = {};
  for (const k of PAX_TEXT_KEYS) {
    if (!(k in r)) continue;
    const x = r[k];
    if (x === null || x === "") {
      if (k === "docNumber") continue;
      out[k] = null;
      continue;
    }
    if (typeof x !== "string" || x.length > 200) return null;
    out[k] = x;
  }
  if ("diveCount" in r) {
    const x = r.diveCount;
    if (x === null || x === "") out.diveCount = null;
    else if (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 100_000) out.diveCount = x;
    else return null;
  }
  return Object.keys(out).length ? out : null;
}
/** ผลล้มของทางผู้เดินทาง: pass() + rev ล่าสุด (มีคนแก้ก่อน) + รายชื่อช่องที่ผิด */
type PaxFail = Fail & { rev?: number | null; fields?: string[] };
const paxFail = (r: Fail & { rev?: unknown; fields?: unknown }): PaxFail => ({
  ...pass(r),
  ...(typeof r.rev === "number" || r.rev === null ? { rev: r.rev as number | null } : {}),
  ...(Array.isArray(r.fields) ? { fields: r.fields.filter((x): x is string => typeof x === "string").slice(0, 20) } : {}),
});

/** เปิดช่องรายชื่อให้ครบตามที่นั่ง (ทำซ้ำได้ผลเดิม) */
export const agentPortalPaxPrepareAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), code = codeIn(i.code);
  if (!shop || !code) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalPaxPrepare(t, { shopSlug: shop, code }));
  return r.ok ? { ok: true as const, created: r.created } : paxFail(r as Fail);
});

/** บันทึกผู้เดินทางหนึ่งคน (ผู้เขียน = เอเจนซี่) */
export const agentPortalPaxSaveAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), code = codeIn(i.code), passengerId = idIn(i.passengerId), fields = paxFieldsIn(i.fields);
  const rev = typeof i.expectedRev === "number" && Number.isInteger(i.expectedRev) && i.expectedRev >= 0 && i.expectedRev <= 2_147_483_647 ? i.expectedRev : -1;
  const key = typeof i.idempotencyKey === "string" && IDEM_IN_RE.test(i.idempotencyKey) ? i.idempotencyKey : "";
  if (!shop || !code || !passengerId || !fields || rev < 0 || !key) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalPaxSave(t, { shopSlug: shop, code, passengerId, expectedRev: rev, idempotencyKey: key, fields }));
  return r.ok ? { ok: true as const, rev: r.rev, formStatus: r.formStatus } : paxFail(r as Fail);
});

/** ตั้งโลโก้บนวอเชอร์ (FormData: shop + file) — ชนิด/ขนาดจริงตรวจที่บริการ (ลายเซ็นไฟล์) · ไฟล์ใหญ่เกินมากไม่อ่านเข้าหน่วยความจำ */
const LOGO_READ_MAX = 1024 * 1024;
export const agentPortalSetLogoAction = agentAction(async (req, input) => {
  if (!(input instanceof FormData)) return { ...BAD };
  const shop = shopIn(input.get("shop"));
  const file = input.get("file");
  if (!shop || !(file instanceof File) || file.size === 0) return { ...BAD };
  if (file.size > LOGO_READ_MAX) return { ok: false as const, code: "VALIDATION" as const, reason: "LOGO_SIZE" };
  const data = new Uint8Array(await file.arrayBuffer());
  // MINOR-8: เบราว์เซอร์ไม่บอกชนิด ⇒ ประกาศเป็นรูปภาพ (ชนิดจริงตัดสินจากลายเซ็นไฟล์ที่บริการ)
  const contentType = typeof file.type === "string" && file.type ? file.type.slice(0, 100) : "image/*";
  const r = await withAgentToken(req, (t) => portalSetLogo(t, { shopSlug: shop, file: { contentType, data } }));
  return r.ok ? { ok: true as const } : pass(r as Fail);
});

// ═══════════════ TRIPS A2.4 รอบ b-จอ ▸ คีย์ API ของเอเจนซี่ (/agent/[shop]/developers) ═══════════════
// 🔴 ไม่เชื่อจอ: บทบาท OWNER/ADMIN · สวิตช์ agency.api.enabled · บัญชี ACTIVE · เพดาน 5 คีย์ · คีย์เป็นของบัญชีนี้ — บริการตรวจซ้ำทุกครั้ง (ประตู portalCall)
// 🔴 ผลสร้าง = คีย์ดิบครั้งเดียว + ชื่อ/last4 เท่านั้น (ไม่มี id/แฮช/วันที่) · ผลล้มผ่าน pass() (ไม่มีข้อความดิบ) · ไม่ log อะไรเลย
const API_KEY_NAME_MAX = 200; // ตัดอินพุตยาวผิดปกติก่อนถึงบริการ (บริการตัดสิน ≤ 80 หลัง trim)
export const agentPortalApiKeyCreateAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop);
  const name = str(i.name, API_KEY_NAME_MAX);
  const ttlDays = i.ttlDays === 90 ? 90 : i.ttlDays === 365 ? 365 : null;
  const formKey = typeof i.formKey === "string" && FORM_KEY_RE.test(i.formKey) ? i.formKey : "";
  if (!shop || !name || !ttlDays || !formKey) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalCreateApiKey(t, { shopSlug: shop, name, ttlDays, formKey }));
  if (!r.ok) return pass(r as Fail);
  const o = r as { rawKey?: unknown; name?: unknown; last4?: unknown };
  return {
    ok: true as const,
    name: typeof o.name === "string" ? o.name : "",
    last4: typeof o.last4 === "string" ? o.last4 : "",
    ...(typeof o.rawKey === "string" ? { rawKey: o.rawKey } : { replayed: true as const }),
  };
});
export const agentPortalApiKeyRevokeAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop);
  const id = idIn(i.id);
  if (!shop || !id) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalRevokeApiKey(t, { shopSlug: shop, id }));
  return r.ok ? { ok: true as const } : pass(r as Fail);
});

// ═══════════════ A2.4 c2 — webhook ของเอเจนซี่ ═══════════════
// 🔴 บทบาท · สวิตช์ agency.webhook.enabled · เจ้าของฮุค · เพดาน · ปลายทาง = บริการตัดสินทุกครั้ง · ที่นี่เลือกเฉพาะช่องที่รู้จัก (ช่องเกินถูกทิ้ง)
// 🔴 secret ออกครั้งเดียวจากผลสร้าง · ผลทดสอบ/รายการส่งคืนเฉพาะรหัสของชุดปิด (จอแปลเป็นข้อความ) · ไม่คืนเวลาที่ใช้
const WEBHOOK_URL_MAX = 600; // ตัดอินพุตยาวผิดปกติ (บริการตัดสิน ≤ 500)
const eventsIn = (v: unknown): string[] => (Array.isArray(v) && v.length <= 20 && v.every((x) => typeof x === "string" && x.length <= 80) ? (v as string[]) : []);
type WebhookEvents = Parameters<typeof portalCreateWebhook>[1]["events"];
export const agentPortalWebhookCreateAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop);
  const url = str(i.url, WEBHOOK_URL_MAX);
  const events = eventsIn(i.events);
  const formKey = typeof i.formKey === "string" && FORM_KEY_RE.test(i.formKey) ? i.formKey : "";
  if (!shop || !events.length || !formKey) return { ...BAD };
  if (!url) return { ok: false as const, code: "VALIDATION" as const, reason: "URL" };
  const r = await withAgentToken(req, (t) => portalCreateWebhook(t, { shopSlug: shop, url, events: events as WebhookEvents, formKey }));
  if (!r.ok) return pass(r as Fail);
  return "secret" in r && typeof r.secret === "string" ? { ok: true as const, secret: r.secret } : { ok: true as const, replayed: true as const };
});
export const agentPortalWebhookUpdateAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), id = idIn(i.id), events = eventsIn(i.events);
  const active = typeof i.active === "boolean" ? i.active : undefined;
  if (!shop || !id || (i.events === undefined ? active === undefined : !events.length)) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalUpdateWebhook(t, { shopSlug: shop, id, ...(events.length ? { events: events as WebhookEvents } : {}), ...(active === undefined ? {} : { active }) }));
  return r.ok ? { ok: true as const } : pass(r as Fail);
});
export const agentPortalWebhookDeleteAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), id = idIn(i.id);
  if (!shop || !id) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalDeleteWebhook(t, { shopSlug: shop, id }));
  return r.ok ? { ok: true as const } : pass(r as Fail);
});
export const agentPortalWebhookTestAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), id = idIn(i.id);
  if (!shop || !id) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalTestWebhook(t, { shopSlug: shop, id }));
  return r.ok ? { ok: true as const, delivered: r.delivered, responseCode: r.responseCode, error: r.error } : pass(r as Fail);
});
export const agentPortalWebhookDeliveriesAction = agentAction(async (req, input) => {
  const i = rec(input);
  const shop = shopIn(i.shop), id = idIn(i.id);
  if (!shop || !id) return { ...BAD };
  const r = await withAgentToken(req, (t) => portalWebhookDeliveries(t, { shopSlug: shop, id }));
  if (!r.ok) return pass(r as Fail);
  return { ok: true as const, items: r.items.map((x) => ({ type: x.type, status: x.status, attempts: x.attempts, responseCode: x.responseCode, error: x.error, at: x.at })) };
});
