// app-gateway.ts — ประตูของแอป Lekha เข้าทะเบียน op เดียวกับ REST (native B1)
//
//   REST  `/api/v1/<module>/<path>`         คีย์ API       → dispatch(…, requireApi)
//   แอป   `/api/mobile/v1/<module>/<path>`  คนที่ล็อกอิน    → dispatch(…, ด่านในไฟล์นี้)
//
// 🔴 ที่นี่มีแค่ "ด่านตัวตน": session + Membership สด → ระบบ → เงื่อนไขของโมดูล → เพดานอัตรา → สิทธิ์
//    ทุกอย่างหลังจากนั้น (ตรวจ input · confirm/reason · กันซ้ำ · handler · audit · ซอง) คือ `dispatch.ts` ตัวเดิม ห้ามเขียนซ้ำ
// 🔴 ไม่รับคีย์ API (token ถูกค้นในตาราง Session เท่านั้น) และไม่เรียก `cfg.altAuth` — เลนลูกค้า/สาธารณะ/พอร์ทัลไม่มีในประตูนี้
// 🔴 รายชื่อโมดูลและเงื่อนไขเฉพาะโมดูลอยู่ที่ `app-modules.ts`

import { requireMobile, type MobileGate } from "@/lib/mobile/auth";
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { actorCanOp, type ApiActor } from "./actor";
import { dispatch, matchOpIn } from "./dispatch";
import { rateKindOf, type ApiMethod, type ApiOp } from "./op";
import { API_RATE_LIMITS, HEADER_SYSTEM, requestIpOf, type ApiModuleConfig, type FrontDoor, type RequireResult } from "./require";
import { fail, newRequestId, type ApiErrorCode } from "./respond";

/** ชื่อช่องทางที่ลง `AuditLog.after.keyName` (ตัวคนอยู่ที่ actorId) */
export const APP_ACTOR_NAME = "แอป Lekha";
export const APP_DENY_TH = "บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน";

export type AppRefusalInput = { req: Request; op: ApiOp; actor: ApiActor; requestId: string };

/** โมดูลหนึ่งต่อเข้าประตูแอปอย่างไร */
export type AppModule = {
  ops: readonly ApiOp[];
  cfg: ApiModuleConfig;
  /** ผู้กระทำแบบคนของโมดูล (ตัวเดียวกับที่ใช้ตอนคนกดยืนยันข้อเสนอ — ผูก `can()` จาก Membership) */
  personActor: (at: { tenantId: string; systemId: string; userId: string; membership: MembershipCtx }) => ApiActor;
  /** op ที่ไม่ใช่ของคนในร้าน (เลนลูกค้า/สาธารณะ/พอร์ทัล) ⇒ ประตูนี้ตอบเหมือนไม่มี path นั้น */
  exclude?: (op: ApiOp) => boolean;
  /** เงื่อนไขเพิ่มของโมดูลก่อนถึง handler (หลังผ่านสิทธิ์ของ op แล้ว) — คืน Response = ปฏิเสธ */
  refuse?: (a: AppRefusalInput) => Promise<Response | null> | Response | null;
  /** เพดานขนาด body (ไบต์) ของ op — null = ไม่จำกัดเหมือน REST ของโมดูลนั้น */
  bodyCap?: (op: ApiOp | null) => number | null;
  /** หลังงานเขียนสำเร็จ (สถานะ < 400) */
  afterWrite?: () => void;
};

/**
 * op ที่ประตูนี้เปิด — กันสองชั้น: รายการของโมดูล + op ที่ประกาศ `idempotency: "optional"`
 * (ตามสัญญาใน `op.ts` ค่านี้ใช้กับเลนสาธารณะเท่านั้น ⇒ เลนใหม่ที่ลืมใส่ในรายการก็ยังไม่หลุดออกมา)
 */
export function appOpsOf(m: AppModule): ApiOp[] {
  return m.ops.filter((o) => o.idempotency !== "optional" && !m.exclude?.(o));
}

type Refusal = Extract<RequireResult, { ok: false }>;
const no = (status: number, code: ApiErrorCode, th: string, en: string, requestId: string, extra?: Parameters<typeof fail>[5]): Refusal => ({
  ok: false,
  response: fail(status, code, th, en, requestId, extra),
});

const tooMany = (requestId: string, retryAfter: number, th: string, en: string): Refusal =>
  no(429, "rate_limited", `${th} — กรุณารออีก ${retryAfter} วินาทีแล้วลองใหม่`, en, requestId, { headers: { "Retry-After": String(retryAfter) } });

/** `requireMobile` ปฏิเสธ → ซองเดียวกับ REST · `details[0].message` = เหตุผลคงที่ให้แอปแยกทางเดิน */
async function refuseIdentity(req: Request, g: Extract<MobileGate, { ok: false }>, requestId: string): Promise<Refusal> {
  if (g.status === 401) {
    // เพดานแบบเดียวกับคีย์ผิดของ REST (30 ครั้ง/นาที/IP · นับเฉพาะ token ที่ใช้ไม่ได้ · ไม่รู้ IP = ไม่นับ) — คนละถังกับคีย์
    const ip = requestIpOf(req);
    const bad = ip === "unknown" ? { ok: true as const } : await checkRateLimitDb(`app:badtoken:${ip}`, { limit: 30, windowMs: 60_000 });
    if (!bad.ok) return tooMany(requestId, bad.retryAfterSec ?? 60, "ส่งข้อมูลเข้าสู่ระบบที่ใช้ไม่ได้ถี่เกินไป", "Too many requests with an invalid session from this address.");
    return no(401, "unauthorized", "ยังไม่ได้เข้าสู่ระบบ หรือการเข้าสู่ระบบหมดอายุแล้ว — เข้าสู่ระบบใหม่", "Missing, expired or revoked app session.", requestId);
  }
  const th =
    g.error === "missing_tenant" ? "ยังไม่ได้เลือกร้าน — เลือกร้านแล้วลองใหม่"
    : g.error === "suspended" ? "ร้านนี้ถูกระงับหรือปิดการใช้งานแล้ว"
    : "คุณไม่ได้เป็นสมาชิกของร้านนี้";
  return no(403, "forbidden", th, "This session cannot act in the requested shop.", requestId, { details: [{ path: "X-Tenant-Id", message: g.error }] });
}

/** ด่านตัวตนของประตูแอป (เสียบแทน `requireApi`) */
function requireAppPerson(m: AppModule): FrontDoor {
  return async (req, op, cfg, requestId) => {
    // ── 1. คน + ร้าน (อ่านสดทุกคำขอ) ──
    const g = await requireMobile(req);
    if (!g.ok) return refuseIdentity(req, g, requestId);
    const { tenantId } = g.ctx;
    const userId = g.user.id;

    // ── 2. ระบบ: บังคับส่งเสมอ · ของร้านนี้ + ชนิดของโมดูล · ไม่เจอด้วยเหตุใดก็ตอบเหมือนกัน (ไม่บอกว่ามีอยู่ในร้านอื่น) ──
    const wanted = req.headers.get(HEADER_SYSTEM)?.trim();
    if (!wanted) return no(400, "system_required", "ยังไม่ได้ระบุว่าจะทำงานกับระบบไหน", "Send the X-Shark-System header with the AppSystem id.", requestId);
    const system = await tenantDb({ tenantId }).appSystem.findFirst({ where: { id: wanted, type: cfg.systemType }, select: { id: true } });
    if (!system) return no(403, "system_mismatch", "ระบบที่ระบุใช้กับร้านนี้ไม่ได้", "The requested system is not available in this shop.", requestId);

    // ── 3. ผู้กระทำ ──
    const membership: MembershipCtx = {
      role: g.membership.role,
      unitAccess: Array.isArray(g.membership.unitAccess) ? (g.membership.unitAccess as string[]) : [],
      permissions: (g.membership.permissions ?? {}) as Record<string, unknown>,
    };
    const actor: ApiActor = {
      ...m.personActor({ tenantId, systemId: system.id, userId, membership }),
      via: "app",
      keyName: APP_ACTOR_NAME,
      denyMessageTh: APP_DENY_TH,
    };
    const allowed = actorCanOp(actor, op);

    // ── 4. เงื่อนไขของโมดูล ก่อนเพดาน (ลำดับเดียวกับประตูรุ่นของ CRM ใน REST) · คนไม่มีสิทธิ์ไม่ได้คำตอบของขั้นนี้ ──
    if (allowed) {
      const refused = await m.refuse?.({ req, op, actor, requestId });
      if (refused) return { ok: false, response: refused };
    }

    // ── 5. เพดานอัตรา ต่อ คน × ร้าน × โมดูล × ชนิดงาน (ตัวเลขของโมดูล) · ก่อนสิทธิ์เหมือน REST ──
    const kind = rateKindOf(op);
    const spec = (cfg.rateLimits ?? API_RATE_LIMITS)[kind];
    const rl = await checkRateLimitDb(`${cfg.rateNs}:api:${kind}:u:${userId}:${tenantId}`, spec);
    if (!rl.ok) return tooMany(requestId, rl.retryAfterSec ?? Math.ceil(spec.windowMs / 1000), "ทำรายการถี่เกินไป", "Too many requests for this user in this shop.");

    // ── 6. สิทธิ์ ──
    if (!allowed) return no(403, "scope_missing", APP_DENY_TH, "Your account does not have the permission required for this operation.", requestId, { hint: `ต้องการสิทธิ์ ${op.action}` });
    return { ok: true, actor, requestId, rateRemaining: Math.max(0, spec.limit - (rl.count ?? 0)), rateLimit: spec.limit };
  };
}

/** อ่าน body ไม่เกิน `cap` ไบต์ — เกิน = null (ตัดกลางทาง ไม่อ่านทั้งก้อน) */
async function withinCap(req: Request, cap: number): Promise<Request | null> {
  if (Number(req.headers.get("content-length") ?? 0) > cap) return null;
  if (!req.body) return req;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return new Request(req.url, { method: req.method, headers: req.headers, body: Buffer.concat(chunks) });
}

export async function dispatchApp(m: AppModule, method: ApiMethod, req: Request, path: string[]): Promise<Response> {
  const ops = appOpsOf(m);
  let r = req;
  const cap = method === "GET" ? null : (m.bodyCap?.(matchOpIn(ops, method, path)?.op ?? null) ?? null);
  if (cap !== null) {
    const capped = await withinCap(req, cap);
    if (!capped) return fail(413, "payload_too_large" as ApiErrorCode, `ข้อมูลที่ส่งมาใหญ่เกิน ${Math.round(cap / 1024 / 1024)} MB ต่อคำขอ — แบ่งส่งเป็นหลายครั้ง`, `Request body exceeds ${cap} bytes.`, newRequestId());
    r = capped;
  }
  const res = await dispatch(ops, method, r, { path }, m.cfg, requireAppPerson(m));
  if (method !== "GET" && res.status < 400) m.afterWrite?.();
  return res;
}
