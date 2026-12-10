"use server";
// app/agent/actions.ts — server action ของพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a · SN-2)
// 🔴 ทุก export = agentAction(…) / agentPublicAction(…) เท่านั้น (ด่าน Host/Origin/เซสชันอยู่ในตัวห่อ · fitness F-AG6)
// 🔴 ไม่รับโทเค็นเซสชันจากอินพุต · ไม่คืนโทเค็นใด ๆ · อินพุตเลือกเฉพาะคีย์ที่รู้จักก่อนส่งให้บริการ (คีย์อื่นจากคำขอถูกตัดทิ้ง)
// 🔴 ผลล้มของบริการส่งต่อตรงตัว (OC-7) — จอแปลข้อความเอง (รอบ b)
import {
  agentAcceptInvite,
  requestAgentLoginCode,
  selectAgentAccount,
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
  if (!r.ok) return r;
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
  if (!r.ok) return r;
  return { ok: true as const, status: r.status, replayed: r.replayed };
});
