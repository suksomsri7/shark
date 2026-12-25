// app-gateway.ts — ประตูของแอป Lekha เข้าทะเบียน op เดียวกับ REST (native B1)
//
//   REST  `/api/v1/<module>/<path>`         คีย์ API       → dispatch(…, requireApi)
//   แอป   `/api/mobile/v1/<module>/<path>`  คนที่ล็อกอิน    → dispatch(…, ด่านในไฟล์นี้)
//
// 🔴 ที่นี่มีแค่ "ด่านตัวตน": session + Membership สด → เพดานอัตรา → ระบบ → สิทธิ์ → เงื่อนไขของโมดูล
//    ทุกอย่างหลังจากนั้น (ตรวจ input · confirm/reason · กันซ้ำ · handler · audit · ซอง) คือ `dispatch.ts` ตัวเดิม ห้ามเขียนซ้ำ
// 🔴 ไม่รับคีย์ API (token ถูกค้นในตาราง Session เท่านั้น) และไม่เรียก `cfg.altAuth` — เลนลูกค้า/สาธารณะ/พอร์ทัลไม่มีในประตูนี้
// 🔴 op เปิดเฉพาะที่ตารางของโมดูลตัดสินแล้ว (`app-access.ts`) — นอกนั้น 404 เหมือนไม่มี op
// 🔴 รายชื่อโมดูลอยู่ที่ `app-modules.ts`

import { requireMobile, type MobileGate } from "@/lib/mobile/auth";
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { actorCanOp, type ApiActor } from "./actor";
import { appOpsOf, meetsAppRequirements, type AppAccessTable, type AppOp } from "./app-access";
import { dispatch, matchOpIn } from "./dispatch";
import { rateKindOf, type ApiMethod, type ApiOp } from "./op";
import { API_RATE_LIMITS, HEADER_SYSTEM, requestIpOf, type ApiModuleConfig, type FrontDoor, type RequireResult } from "./require";
import { fail, failBody, mapError, newRequestId, type ApiErrorCode } from "./respond";

/** ชื่อช่องทางที่ลง `AuditLog.after.keyName` (ตัวคนอยู่ที่ actorId) */
export const APP_ACTOR_NAME = "แอป Lekha";
export const APP_DENY_TH = "บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน";

/** ค่าตั้งของโมดูลที่ประตูแอป · `systemType: null` = คำสั่งระดับร้าน ไม่มีใบ AppSystem (B2f · ประกาศได้เฉพาะโมดูลที่ไม่มีระบบของตัวเองจริง — ห้ามใช้ผ่อนด่านให้โมดูลอื่น) */
export type AppModuleConfig = Omit<ApiModuleConfig, "systemType"> & { systemType: ApiModuleConfig["systemType"] | null };

/** โมดูลหนึ่งต่อเข้าประตูแอปอย่างไร */
export type AppModule = {
  ops: readonly ApiOp[];
  cfg: AppModuleConfig;
  /** ผู้กระทำแบบคนของโมดูล (ตัวเดียวกับที่ใช้ตอนคนกดยืนยันข้อเสนอ — ผูก `can()` จาก Membership) */
  personActor: (at: { tenantId: string; systemId: string; userId: string; membership: MembershipCtx }) => ApiActor;
  /** ตารางตัดสินราย op (`src/lib/modules/<โมดูล>/api/app-access.ts`) */
  access: AppAccessTable;
  /** เงื่อนไขของ "ระบบ" ก่อนถึง handler (หลังผ่านสิทธิ์ของ op แล้ว) — คืน Response = ปฏิเสธ */
  refuse?: (a: { op: ApiOp; actor: ApiActor; requestId: string }) => Promise<Response | null> | Response | null;
  /** เพดานขนาด body (ไบต์) ของ op — null = ไม่จำกัดเหมือน REST ของโมดูลนั้น */
  bodyCap?: (op: ApiOp | null) => number | null;
  /** หลังงานเขียนสำเร็จ (สถานะ < 400) */
  afterWrite?: () => void;
};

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

    // ── 2. เพดานอัตรา ต่อ คน × ร้าน × โมดูล × ชนิดงาน (ตัวเลขของโมดูล) · ก่อนคำตอบปฏิเสธทุกชนิดหลังรู้ตัวคน ──
    const kind = rateKindOf(op);
    const spec = (cfg.rateLimits ?? API_RATE_LIMITS)[kind];
    const rl = await checkRateLimitDb(`${cfg.rateNs}:api:${kind}:u:${userId}:${tenantId}`, spec);
    if (!rl.ok) return tooMany(requestId, rl.retryAfterSec ?? Math.ceil(spec.windowMs / 1000), "ทำรายการถี่เกินไป", "Too many requests for this user in this shop.");

    // ── 3. ระบบ: บังคับส่งเสมอ · ของร้านนี้ + ชนิดของโมดูล · ไม่เจอด้วยเหตุใดก็ตอบเหมือนกัน (ไม่บอกว่ามีอยู่ในร้านอื่น) ──
    //    คำสั่งระดับร้าน (`systemType: null`) = ไม่มีใบระบบ · หัวที่ติดมาถูกเมิน
    let systemId = "";
    if (m.cfg.systemType !== null) {
      if (!m.cfg.systemType) throw new Error(`app-gateway: โมดูล ${m.cfg.module} ไม่ได้ประกาศ systemType`); // ว่าง = ไม่กรองชนิด รับระบบใดก็ได้ (B2-R6 B-5)
      const wanted = req.headers.get(HEADER_SYSTEM)?.trim();
      if (!wanted) return no(400, "system_required", "ยังไม่ได้ระบุว่าจะทำงานกับระบบไหน", "Send the X-Shark-System header with the AppSystem id.", requestId);
      const system = await tenantDb({ tenantId }).appSystem.findFirst({ where: { id: wanted, type: m.cfg.systemType }, select: { id: true } });
      if (!system) return no(403, "system_mismatch", "ระบบที่ระบุใช้กับร้านนี้ไม่ได้", "The requested system is not available in this shop.", requestId);
      systemId = system.id;
    }

    // ── 4. ผู้กระทำ + สิทธิ์ (ของปุ่มเว็บ ตามตาราง) ──
    const membership: MembershipCtx = {
      role: g.membership.role,
      unitAccess: Array.isArray(g.membership.unitAccess) ? (g.membership.unitAccess as string[]) : [],
      permissions: (g.membership.permissions ?? {}) as Record<string, unknown>,
    };
    const actor: ApiActor = {
      ...m.personActor({ tenantId, systemId, userId, membership }),
      via: "app",
      keyName: APP_ACTOR_NAME,
      denyMessageTh: APP_DENY_TH,
    };
    if (!actorCanOp(actor, op)) return no(403, "scope_missing", APP_DENY_TH, "Your account does not have the permission required for this operation.", requestId, { hint: `ต้องการสิทธิ์ ${op.action}` });
    if (!meetsAppRequirements(actor, op)) return no(403, "scope_missing", APP_DENY_TH, "This also needs a shop-level permission.", requestId);

    // ── 5. เงื่อนไขของระบบ (คนไม่มีสิทธิ์ไม่ได้คำตอบของขั้นนี้) ──
    const refused = await m.refuse?.({ op, actor, requestId });
    if (refused) return { ok: false, response: refused };
    return { ok: true, actor, requestId, rateRemaining: Math.max(0, spec.limit - (rl.count ?? 0)), rateLimit: spec.limit, beforeRun: (op as AppOp).beforeRun };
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

async function run(m: AppModule, method: ApiMethod, req: Request, path: string[]): Promise<Response> {
  const ops = appOpsOf(m);
  // จับคู่กับทะเบียนเต็มก่อน: path ของ op ที่ยังไม่เปิด = 404 (ไม่ใช่ 405 และไม่ตกไปเข้า op อื่นที่ path กว้างกว่า)
  const matched = matchOpIn(m.ops, method, path)?.op ?? null;
  if (matched && !ops.some((o) => o.id === matched.id)) return fail(404, "not_found", m.cfg.messages.notFoundTh, m.cfg.messages.notFoundEn, newRequestId());
  let r = req;
  const cap = method === "GET" ? null : (m.bodyCap?.(matched) ?? null);
  if (cap !== null) {
    const capped = await withinCap(req, cap);
    if (!capped) return fail(413, "payload_too_large" as ApiErrorCode, `ข้อมูลที่ส่งมาใหญ่เกิน ${Math.round(cap / 1024 / 1024)} MB ต่อคำขอ — แบ่งส่งเป็นหลายครั้ง`, `Request body exceeds ${cap} bytes.`, newRequestId());
    r = capped;
  }
  const res = await dispatch(ops, method, r, { path }, m.cfg as ApiModuleConfig, requireAppPerson(m)); // แกนกลางใช้แค่ข้อความ/ชื่อถัง — ชนิดระบบถูกอ่านในด่านข้างบนเท่านั้น
  if (method !== "GET" && res.status < 400) m.afterWrite?.();
  return res;
}

/** ทางเข้าเดียวของ route — โหลดโมดูลแล้วเดินประตู · error ที่หลุดนอก `dispatch` (โหลดโมดูล · path ถอดรหัสไม่ได้ · body ขาดกลางทาง) ได้ซองเดียวกัน */
export async function dispatchApp(load: () => Promise<AppModule> | null, method: ApiMethod, req: Request, path: string[]): Promise<Response> {
  const requestId = newRequestId();
  try {
    const m = await load();
    if (!m) return fail(404, "not_found", "ไม่พบปลายทางนี้", "No operation matches this path.", requestId);
    return await run(m, method, req, path);
  } catch (e) {
    const x = mapError(e);
    return new Response(JSON.stringify(failBody(x.code, x.message_th, x.message_en, requestId)), { status: x.status, headers: { "content-type": "application/json; charset=utf-8", "X-Request-Id": requestId } });
  }
}
