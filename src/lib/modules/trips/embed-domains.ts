// ─────────────────────────────────────────────────────────────
// trips/embed-domains.ts — บริการ "โดเมนฝังที่ยืนยันเจ้าของแล้ว" + ตัวหาหลักฐาน · RUN TRIPS W3.2a
// ใบ ledger/trips-briefs/W3.2.md §3–§4 + มติผู้คุม รอบ 1 (S1–S11) + รอบ 2 (OC-1…OC-12)
//
// 🔴 ผู้ใช้ไม่เคยทำให้เซิร์ฟเวอร์ยิงออก: เพิ่ม/ลบ/ขอตรวจ แค่เขียนแถว (ขอตรวจ = ตั้ง nextCheckAt) · การยิงอยู่ในงาน trips.embedDomainVerify (trips/jobs.ts)
// 🔴 S1: ยิง HTTP ผ่าน outboundFetch ของ webhooks/service.ts เท่านั้น ด้วย transport "pinned" ทุกครั้ง (ไม่ขึ้นกับ APP_ENV · ตัวส่งตรึง IP กัน DNS rebinding)
//    ไม่มีตัวยิง/socket ของตัวเองในไฟล์นี้ · แปลงชื่อด้วย Resolver ของ c-ares + ตัวจับเวลาของเราเอง (S2 · K1) ใช้กับ "ด่านก่อนยิง" (lookup ของ outboundFetch)
//    ตอนต่อ socket จริง pinnedFetch ยังแปลงชื่อเองด้วย getaddrinfo (dns.lookup) แล้วตรวจ IP ภายใน + ตรึง IP อีกชั้น (MINOR-9 — ไม่ใช่ "ไม่ใช้ dns.lookup เลย")
//    ตัวยิง/ตัวแปลงชื่อฉีดได้ผ่าน deps (ชุดตรวจ · ค่าเริ่ม = ของจริง)
// 🔴 S7: ผลเก็บเป็นรหัสเท่านั้น — ไม่เก็บข้อความข้อผิดพลาด/เนื้อหาที่ดึงมา
// 🔴 สิทธิ์: เพิ่ม/ลบ/ขอตรวจ = trips.settings.edit ของหน่วย (tripsUnitGate · สมาชิกภาพสด) · ทุกคิวรีกรอง tenantId+unitId (tenantDb)
// ─────────────────────────────────────────────────────────────
import { Resolver } from "node:dns/promises";
import { Prisma } from "@prisma/client";
import { OutboundBlockedError, isPrivateAddress, outboundFetch } from "@/lib/webhooks/service";
import { privateTargetsAllowed } from "@/lib/webhooks/private-targets";
import {
  EMBED_ADD_PER_DAY,
  EMBED_CHECK_MIN_GAP_MS,
  EMBED_CHECK_PER_HOUR,
  EMBED_DOMAIN_CAP,
  EMBED_FETCH_TIMEOUT_MS,
  EMBED_HOST_DNS_TIMEOUT_MS,
  EMBED_MAX_BYTES,
  EMBED_MSG,
  EMBED_PENDING_PER_TENANT,
  EMBED_SCAN_BYTES,
  EMBED_TXT_DNS_TIMEOUT_MS,
  EMBED_VERIFY_UA,
  embedErrorForScreen,
  embedHostProblem,
  embedProofOf,
  embedTxtNameOf,
  fetchErrorCodeOf,
  metaVerdictOf,
  newEmbedToken,
  normalizeEmbedHost,
  txtErrorIsTransient,
  txtVerdictOf,
  type EmbedProof,
  type EmbedVerifyCode,
  type EmbedVerifyResult,
} from "./embed-domains-core";
import { tripsUnitGate, type TripsUnitGate } from "./pickup";

type Tx = Prisma.TransactionClient;
const TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;
const TARGET = "TripEmbedDomain";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export type EmbedDomainFailCode = "FORBIDDEN" | "NOT_FOUND" | "INVALID_INPUT" | "UNIT_NOT_TRIPS" | "INVALID_HOST" | "PLATFORM_HOST" | "CAP_REACHED" | "PENDING_CAP" | "TOO_SOON" | "BUSY";
export type EmbedDomainFail = { ok: false; code: EmbedDomainFailCode; message: string; retryAfterSec?: number };
const fail = (code: EmbedDomainFailCode, retryAfterSec?: number): EmbedDomainFail => ({
  ok: false,
  code,
  message: EMBED_MSG[code] ?? (code === "PENDING_CAP" ? PENDING_CAP_MSG : code === "FORBIDDEN" ? "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" : "ทำรายการไม่สำเร็จ — ลองอีกครั้ง"),
  ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
});
/** W3.2b D1: เพดาน PENDING ทั้งร้าน (คนละรหัสกับ CAP_REACHED ต่อหน่วย) */
const PENDING_CAP_MSG = `ทั้งร้านมีเว็บรอยืนยันพร้อมกันครบ ${EMBED_PENDING_PER_TENANT} รายการแล้ว — ยืนยันหรือลบรายการที่ค้างก่อน`;
type Opts = { now?: Date };
const nowOf = (o?: Opts): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());

// ═══════════════ รูปแถวที่ส่งออก ═══════════════
export type EmbedDomainRowView = {
  host: string;
  status: string;
  method: string | null;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  failStreak: number;
  /** S7 · K2: รหัสสำหรับจอ (BLOCKED_ADDRESS/DNS_FAIL/TLS/TIMEOUT ⇒ UNREACHABLE) */
  lastError: string | null;
  createdAt: string;
  /** เฉพาะผู้มีสิทธิ์แก้ (token ไม่ออกนอกจอผู้มีสิทธิ์) */
  proof?: EmbedProof;
};
export const EMBED_ROW_SELECT = {
  id: true, host: true, token: true, status: true, method: true, verifiedAt: true, lastCheckedAt: true, nextCheckAt: true,
  failStreak: true, lastError: true, createdById: true, createdAt: true,
} as const;
export type EmbedDomainDbRow = {
  id: string; host: string; token: string; status: string; method: string | null; verifiedAt: Date | null; lastCheckedAt: Date | null;
  nextCheckAt: Date | null; failStreak: number; lastError: string | null; createdById: string; createdAt: Date;
};
const iso = (d: Date | null) => (d ? d.toISOString() : null);
export function embedRowViewOf(r: EmbedDomainDbRow, withProof: boolean): EmbedDomainRowView {
  return {
    host: r.host, status: r.status, method: r.method, verifiedAt: iso(r.verifiedAt), lastCheckedAt: iso(r.lastCheckedAt), nextCheckAt: iso(r.nextCheckAt),
    failStreak: r.failStreak, lastError: embedErrorForScreen(r.lastError), createdAt: r.createdAt.toISOString(),
    ...(withProof ? { proof: embedProofOf(r.host, r.token) } : {}),
  };
}

// ═══════════════ ด่าน + ธุรกรรม ═══════════════
async function editGate(ctx: unknown, input: unknown): Promise<TripsUnitGate | EmbedDomainFail> {
  const g = await tripsUnitGate(ctx, input);
  const gf = g as { ok?: unknown; code?: unknown };
  if (gf.ok === false) return fail(String(gf.code) as EmbedDomainFailCode);
  const gate = g as TripsUnitGate;
  return gate.can("trips.settings.edit") ? gate : fail("FORBIDDEN");
}
const isFailOf = (x: unknown): x is EmbedDomainFail => isRec(x) && x.ok === false;
class Abort extends Error {
  constructor(readonly f: EmbedDomainFail) {
    super(f.code);
  }
}
/** ธุรกรรมใต้ advisory lock ต่อร้าน (เพดานหน่วย/อัตรา/PENDING ทั้งร้าน K1 นับในธุรกรรมเดียวกับการเขียน) */
async function locked<T>(g: TripsUnitGate, fn: (tx: Tx) => Promise<T>): Promise<T | EmbedDomainFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await g.db.$transaction(async (t) => {
        const tx = t as unknown as Tx;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`trips-embed-domain:${g.tenantId}`}, 0))`;
        return fn(tx);
      }, TX_OPTS);
    } catch (e) {
      if (e instanceof Abort) return e.f;
      const code = e instanceof Prisma.PrismaClientKnownRequestError ? e.code : "";
      if ((code === "P2034" || code === "P2002") && attempt === 0) continue;
      if (code === "P2034" || code === "P2028") return fail("BUSY");
      throw e;
    }
  }
}
/** S8: นับการกระทำของหน่วยในหน้าต่างเวลา (AuditLog.createdAt = เวลาจริง) — เกิน ⇒ TOO_SOON + retryAfterSec */
async function rateGate(tx: Tx, g: TripsUnitGate, action: string, windowMs: number, max: number): Promise<void> {
  const since = new Date(Date.now() - windowMs);
  const where = { tenantId: g.tenantId, unitId: g.unitId, action, createdAt: { gt: since } };
  const n = await tx.auditLog.count({ where });
  if (n < max) return;
  const first = await tx.auditLog.findFirst({ where, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const wait = first ? Math.ceil((first.createdAt.getTime() + windowMs - Date.now()) / 1000) : Math.ceil(windowMs / 1000);
  throw new Abort(fail("TOO_SOON", Math.max(1, wait)));
}
/** K1(3): PENDING รวมทั้งร้าน (ทุกหน่วย) ≤ 20 — กันร้านเดียวยึดคิวตรวจของทั้งแพลตฟอร์ม */
async function pendingGate(tx: Tx, g: TripsUnitGate): Promise<void> {
  // คำสั่งดิบ: tenantDb ของ gate ผูกหน่วย (scope unit) ⇒ count ผ่าน delegate จะนับแค่หน่วยนี้ — ที่นี่ต้องนับทุกหน่วยของร้าน (กรอง tenantId ตรง)
  const rows = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "TripEmbedDomain" WHERE "tenantId" = ${g.tenantId} AND "status" = 'PENDING'`;
  const n = rows[0]?.n ?? 0;
  // W3.2b D1: รหัสแยก PENDING_CAP (ทั้งร้าน) — CAP_REACHED คงไว้สำหรับเพดานต่อหน่วย
  if (n >= EMBED_PENDING_PER_TENANT) throw new Abort(fail("PENDING_CAP"));
}
async function audit(tx: Tx, g: TripsUnitGate, action: string, targetId: string, after: Record<string, unknown>): Promise<void> {
  await tx.auditLog.create({
    data: { tenantId: g.tenantId, unitId: g.unitId, actorType: "USER", actorId: g.actorUserId, action, targetType: TARGET, targetId, after: after as Prisma.InputJsonValue },
  });
}

// ═══════════════ เพิ่ม / ลบ / ขอตรวจ ═══════════════
export type AddEmbedDomainValue = { ok: true; existed: boolean; row: EmbedDomainRowView };
/**
 * เพิ่มโดเมน (สถานะ PENDING · token ใหม่ · ตรวจครั้งแรก +1 นาที) — host ซ้ำในหน่วย ⇒ แถวเดิม `existed:true` (ไม่สร้าง token ใหม่)
 * เพดาน 20/หน่วย + อัตรา 30 ครั้ง/หน่วย/วัน นับในธุรกรรมเดียวกับ insert ใต้ล็อกของหน่วย
 */
export async function addEmbedDomain(ctx: unknown, input: unknown, opts?: Opts): Promise<AddEmbedDomainValue | EmbedDomainFail> {
  const g = await editGate(ctx, input);
  if (isFailOf(g)) return g;
  const h = normalizeEmbedHost(isRec(input) ? input.host : undefined);
  if (!h.ok) return fail(h.code);
  const now = nowOf(opts);
  return locked(g, async (tx) => {
    const old = await tx.tripEmbedDomain.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, host: h.host }, select: EMBED_ROW_SELECT });
    if (old) return { ok: true as const, existed: true, row: embedRowViewOf(old, true) };
    await rateGate(tx, g, "trips.embed_domain.add", DAY, EMBED_ADD_PER_DAY);
    const n = await tx.tripEmbedDomain.count({ where: { tenantId: g.tenantId, unitId: g.unitId } });
    if (n >= EMBED_DOMAIN_CAP) throw new Abort(fail("CAP_REACHED"));
    await pendingGate(tx, g);
    const row = await tx.tripEmbedDomain.create({
      data: {
        tenantId: g.tenantId, unitId: g.unitId, host: h.host, token: newEmbedToken(), status: "PENDING", method: null, failStreak: 0, softFails: 0,
        pendingSince: now, nextCheckAt: new Date(now.getTime() + 60_000), createdById: g.actorUserId,
      },
      select: EMBED_ROW_SELECT,
    });
    await audit(tx, g, "trips.embed_domain.add", row.id, { host: row.host });
    return { ok: true as const, existed: false, row: embedRowViewOf(row, true) };
  });
}

export type RemoveEmbedDomainValue = { ok: true; removed: boolean };
/** ลบโดเมน (ไม่มี = ok เฉย ๆ) — บัตรฝังที่ออกไปแล้วใช้ต่อได้ ≤ 12 ชม. (N2 · จอบอก) */
export async function removeEmbedDomain(ctx: unknown, input: unknown, _opts?: Opts): Promise<RemoveEmbedDomainValue | EmbedDomainFail> {
  const g = await editGate(ctx, input);
  if (isFailOf(g)) return g;
  const h = normalizeEmbedHost(isRec(input) ? input.host : undefined);
  const host = h.ok ? h.host : typeof (isRec(input) ? input.host : null) === "string" ? String((input as Record<string, unknown>).host).trim().toLowerCase() : "";
  if (!host) return { ok: true, removed: false };
  return locked(g, async (tx) => {
    const row = await tx.tripEmbedDomain.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, host }, select: { id: true, host: true, status: true } });
    if (!row) return { ok: true as const, removed: false };
    const d = await tx.tripEmbedDomain.deleteMany({ where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId } });
    if (d.count !== 1) return { ok: true as const, removed: false };
    await audit(tx, g, "trips.embed_domain.remove", row.id, { host: row.host, status: row.status });
    return { ok: true as const, removed: true };
  });
}

export type RequestEmbedCheckValue = { ok: true; nextCheckAt: string };
/**
 * ขอตรวจ = ตั้ง nextCheckAt = now (ไม่ยิงเอง) · ห่างจากตรวจครั้งล่าสุด < 60 วิ ⇒ TOO_SOON · รอคิวอยู่แล้ว ⇒ ok ไม่เปลี่ยนเวลา
 * FAILED ⇒ PENDING (token เดิม · เริ่มนับ 48 ชม. ใหม่) · EXPIRED ⇒ PENDING **token ใหม่** (S4) · ≤ 20 ครั้ง/หน่วย/ชม. (S8)
 */
export async function requestEmbedDomainCheck(ctx: unknown, input: unknown, opts?: Opts): Promise<RequestEmbedCheckValue | EmbedDomainFail> {
  const g = await editGate(ctx, input);
  if (isFailOf(g)) return g;
  const h = normalizeEmbedHost(isRec(input) ? input.host : undefined);
  if (!h.ok) return fail("NOT_FOUND");
  const now = nowOf(opts);
  return locked(g, async (tx) => {
    const row = await tx.tripEmbedDomain.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, host: h.host }, select: { id: true, token: true, status: true, lastCheckedAt: true, nextCheckAt: true } });
    if (!row) throw new Abort(fail("NOT_FOUND"));
    if (row.lastCheckedAt) {
      const gap = now.getTime() - row.lastCheckedAt.getTime();
      if (gap < EMBED_CHECK_MIN_GAP_MS) throw new Abort(fail("TOO_SOON", Math.max(1, Math.ceil((EMBED_CHECK_MIN_GAP_MS - gap) / 1000))));
    }
    const queued = (row.status === "PENDING" || row.status === "VERIFIED") && row.nextCheckAt !== null && row.nextCheckAt.getTime() <= now.getTime();
    if (queued) return { ok: true as const, nextCheckAt: row.nextCheckAt!.toISOString() };
    await rateGate(tx, g, "trips.embed_domain.check", HOUR, EMBED_CHECK_PER_HOUR);
    const restart = row.status === "FAILED" || row.status === "EXPIRED";
    if (restart) await pendingGate(tx, g);
    const token = row.status === "EXPIRED" ? newEmbedToken() : row.token;
    const u = await tx.tripEmbedDomain.updateMany({
      where: { id: row.id, tenantId: g.tenantId, unitId: g.unitId, token: row.token, status: row.status },
      data: restart
        ? { status: "PENDING", token, method: null, verifiedAt: null, failStreak: 0, softFails: 0, pendingSince: now, nextCheckAt: now, lastError: row.status === "EXPIRED" ? null : undefined }
        : { nextCheckAt: now },
    });
    if (u.count !== 1) throw new Abort(fail("BUSY"));
    await audit(tx, g, "trips.embed_domain.check", row.id, { host: h.host, from: row.status, newToken: row.status === "EXPIRED" });
    return { ok: true as const, nextCheckAt: now.toISOString() };
  });
}

// ═══════════════ ตัวหาหลักฐาน (S1 · S6) ═══════════════
export type EmbedVerifyDeps = {
  /** ระเบียน TXT ของชื่อ (chunk ต่อระเบียน) — ค่าเริ่ม = Resolver ของ c-ares timeout 3 วิ tries 1 */
  resolveTxt?: (name: string) => Promise<string[][]>;
  /** ที่อยู่ IP ของ host — ค่าเริ่ม = Resolver resolve4+resolve6 timeout 2 วิ tries 1 */
  resolveHost?: (host: string) => Promise<string[]>;
  /** ตัวยิงฉีด (ชุดตรวจเท่านั้น) — ส่งต่อให้ outboundFetch · ไม่ส่ง = ตัวส่งตรึง IP */
  fetchFn?: typeof fetch;
  /** signal ของงาน — ถูกตัด ⇒ ABORTED */
  signal?: AbortSignal;
};
async function defaultResolveTxt(name: string): Promise<string[][]> {
  const resolver = new Resolver({ timeout: EMBED_TXT_DNS_TIMEOUT_MS, tries: 1 });
  return resolver.resolveTxt(name);
}
async function defaultResolveHost(host: string): Promise<string[]> {
  const resolver = new Resolver({ timeout: EMBED_HOST_DNS_TIMEOUT_MS, tries: 1 });
  const [a, b] = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
  return [...(a.status === "fulfilled" ? a.value : []), ...(b.status === "fulfilled" ? b.value : [])];
}
const ABORTED = Symbol("aborted");
type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
/**
 * รอ promise หรือ signal หรือตัวจับเวลาของเราเอง (K1 · ไม่พึ่ง timeout ต่อ nameserver ของ c-ares) — อันไหนก่อน
 * หมดเวลา ⇒ { ok:false, error: {code:"ETIMEOUT"} } · promise ที่ค้างอยู่ถูกจับ reject ทิ้ง (ไม่มี unhandled rejection)
 */
function guarded<T>(signal: AbortSignal | undefined, p: Promise<T>, timeoutMs?: number): Promise<Settled<T> | typeof ABORTED> {
  const settled = p.then(
    (value): Settled<T> => ({ ok: true, value }),
    (error: unknown): Settled<T> => ({ ok: false, error }),
  );
  if (signal?.aborted) return Promise.resolve(ABORTED);
  if (!signal && timeoutMs === undefined) return settled;
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (v: Settled<T> | typeof ABORTED) => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(v);
    };
    const onAbort = () => done(ABORTED);
    signal?.addEventListener("abort", onAbort, { once: true });
    if (timeoutMs !== undefined) timer = setTimeout(() => done({ ok: false, error: Object.assign(new Error("step timeout"), { code: "ETIMEOUT" }) }), timeoutMs);
    void settled.then(done);
  });
}
const no = (code: EmbedVerifyCode, transient = false): EmbedVerifyResult => ({ ok: false, code, transient });
const cancelBody = (res: Response) => {
  try {
    void res.body?.cancel().catch(() => undefined);
  } catch {
    /* อ่านแล้ว/ปิดแล้ว */
  }
};
/** อ่าน body ทีละก้อน: เกิน 2 MB ⇒ TOO_LARGE · เก็บข้อความเฉพาะ 256 KB แรก */
async function readHead(res: Response): Promise<{ ok: true; text: string } | { ok: false }> {
  const body = res.body;
  if (!body) return { ok: true, text: "" };
  const reader = body.getReader();
  const keep: Uint8Array[] = [];
  let kept = 0;
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > EMBED_MAX_BYTES) {
      void reader.cancel().catch(() => undefined);
      return { ok: false };
    }
    if (kept < EMBED_SCAN_BYTES) {
      const part = value.subarray(0, EMBED_SCAN_BYTES - kept);
      keep.push(part);
      kept += part.byteLength;
    }
  }
  const buf = new Uint8Array(kept);
  let o = 0;
  for (const c of keep) {
    buf.set(c, o);
    o += c.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(buf) };
}
async function metaCheck(host: string, token: string, deps: EmbedVerifyDeps): Promise<EmbedVerifyResult> {
  const addrs = await guarded(deps.signal, (deps.resolveHost ?? defaultResolveHost)(host), EMBED_HOST_DNS_TIMEOUT_MS);
  if (addrs === ABORTED) return no("ABORTED");
  const list = addrs.ok && Array.isArray(addrs.value) ? addrs.value.filter((a): a is string => typeof a === "string" && a.length > 0) : [];
  if (list.length === 0) return no("DNS_FAIL", true);
  if (list.some((a) => isPrivateAddress(a))) return no("BLOCKED_ADDRESS");
  // K5: สวิตช์ WEBHOOK_ALLOW_PRIVATE (นอก production) ทำให้ pinnedLookup ยอม IP ภายใน ⇒ ไม่ยิงเลย (ตัวยิงฉีดของชุดตรวจไม่ต่อเครือข่าย จึงยกเว้น)
  if (privateTargetsAllowed() && !deps.fetchFn) return no("BLOCKED_ADDRESS");
  // S1: URL ตายตัว https://<host>/ · GET · ไม่ตาม redirect (outboundFetch) · ตัวส่งตรึง IP ทุกครั้ง · 5 วิ · ≤ 2 MB · ไม่บีบอัด · ไม่มีคุกกี้/Authorization
  const sent = outboundFetch(
    `https://${host}/`,
    {
      method: "GET",
      timeoutMs: EMBED_FETCH_TIMEOUT_MS,
      maxBytes: EMBED_MAX_BYTES,
      headers: { "user-agent": EMBED_VERIFY_UA, accept: "text/html", "accept-encoding": "identity" },
    },
    { transport: "pinned", lookup: async () => list, fetchFn: deps.fetchFn },
  );
  const r = await guarded(deps.signal, sent);
  if (r === ABORTED) return no("ABORTED");
  if (!r.ok) {
    if (r.error instanceof OutboundBlockedError) return no("BLOCKED_ADDRESS");
    const c = fetchErrorCodeOf(r.error);
    return no(c.code, c.transient);
  }
  const res = r.value;
  if (res.status >= 300 && res.status < 400) {
    cancelBody(res);
    return no("REDIRECT");
  }
  if (res.status < 200 || res.status >= 300) {
    cancelBody(res);
    return no("HTTP_STATUS", res.status >= 500);
  }
  const enc = (res.headers.get("content-encoding") ?? "").trim().toLowerCase();
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if ((enc && enc !== "identity") || type !== "text/html") {
    cancelBody(res);
    return no("NOT_HTML");
  }
  const body = await guarded(deps.signal, readHead(res));
  if (body === ABORTED) return no("ABORTED");
  if (!body.ok) {
    const c = fetchErrorCodeOf(body.error);
    return no(c.code, c.transient);
  }
  if (!body.value.ok) return no("TOO_LARGE");
  const v = metaVerdictOf(body.value.text, token);
  return v === "MATCH" ? { ok: true, method: "META" } : no(v === "MISMATCH" ? "TOKEN_MISMATCH" : "META_MISSING");
}
/**
 * ตรวจหลักฐานของโดเมน (S6): TXT `_shark-embed.<host>` ก่อน (ไม่ยิง HTTP) · ไม่ผ่าน ⇒ meta ใน `<head>` ของ `https://<host>/`
 * คืน `{ok:true, method}` | `{ok:false, code, transient}` — ไม่ throw · host ต้องเป็นรูปมาตรฐานที่ผ่าน S5 (ไม่ผ่าน ⇒ ไม่แตะเครือข่าย)
 */
export async function verifyEmbedHost(host: string, token: string, deps?: EmbedVerifyDeps): Promise<EmbedVerifyResult> {
  const d: EmbedVerifyDeps = { ...(deps ?? {}) };
  // K7: ตัวยิงฉีดได้เฉพาะนอก production (ชุดตรวจ) — production ใช้ตัวส่งตรึง IP เสมอแม้มีผู้ส่ง fetchFn มา
  if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") delete d.fetchFn;
  try {
    const bad = typeof host === "string" ? embedHostProblem(host) : "INVALID_HOST";
    if (bad) return { ok: false, code: bad, transient: false };
    if (typeof token !== "string" || token.length === 0) return no("TOKEN_MISMATCH");
    if (d.signal?.aborted) return no("ABORTED");
    const txt = await guarded(d.signal, (d.resolveTxt ?? defaultResolveTxt)(embedTxtNameOf(host)), EMBED_TXT_DNS_TIMEOUT_MS);
    if (txt === ABORTED) return no("ABORTED");
    const tv = txt.ok ? txtVerdictOf(txt.value, token) : "MISSING";
    if (tv === "MATCH") return { ok: true, method: "TXT" };
    const meta = await metaCheck(host, token, d);
    if (meta.ok || meta.code === "ABORTED") return meta;
    // K3: TXT ล้มแบบไม่แน่ใจ (timeout/SERVFAIL…) + meta ไม่ผ่าน ⇒ DNS_FAIL ชั่วคราว (ไม่ตัดสินว่าไม่มีหลักฐาน)
    if (!txt.ok && txtErrorIsTransient(txt.error)) return no("DNS_FAIL", true);
    if (meta.code === "META_MISSING" && tv === "MISMATCH") return no("TOKEN_MISMATCH");
    return meta;
  } catch {
    return no("OTHER", true);
  }
}
