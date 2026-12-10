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
  requestAgentLoginCode,
  selectAgentAccount,
  setTeammateRole,
  verifyAgentLoginCode,
} from "@/lib/platform/agent-auth";
import {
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
