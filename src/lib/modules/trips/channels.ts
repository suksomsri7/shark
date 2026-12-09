// ─────────────────────────────────────────────────────────────
// trips/channels.ts — ตัวโหลด VM ของจอ "หน้าจองและช่องทาง" · RUN TRIPS W3.2a (ใบ W3.2 §3.1 · มติ S7 S10 S11 · OC-8)
// 🔴 อ่านอย่างเดียว · ไม่ยิงเครือข่าย · ไม่แตะรายงาน T1.7 (report-core / reports) — ยอดขายตามช่องทางให้จอลิงก์ไป รายงาน › ช่องทาง
// 🔴 เห็นจอ = มีสิทธิ์ trips ใดก็ได้ (แท็บ channels · screens.ts) · token/หลักฐานเฉพาะผู้มี trips.settings.edit (canEdit)
// 🔴 "เปิดดู" = SUM(views) ของ TripLinkStat ของหน่วย ในช่วงวัน · linkId ว่าง แยกตามช่อง WEB/EMBED/LIFF · linkId มีค่า รวมเป็น AGENT_LINK
//    นับเฉพาะหน้าสินค้า (หน้าร้านไม่นับ · note "productOnly") · การจองจากเว็บที่ฝังนับรวมใน "เว็บ"
// ─────────────────────────────────────────────────────────────
import { PERMISSIONS } from "@/lib/core/permissions";
import { bookProductUrl, bookShopUrl } from "@/components/trips/trips-shared";
import { utcToLocal, normalizeTimezone } from "./departures-core";
import {
  CHANNEL_VIEW_KEYS,
  EMBED_DOMAIN_CAP,
  EMBED_MSG,
  EMBED_PENDING_GIVE_UP_MS,
  EMBED_PENDING_PER_TENANT,
  channelViewRangeOf,
  embedErrorForScreen,
  embedProofOf,
  type ChannelViewKey,
  type EmbedProof,
} from "./embed-domains-core";
import { EMBED_ROW_SELECT } from "./embed-domains";
import { tripsUnitGate, type TripsUnitGate } from "./pickup";
import { fromOfDays, isChannelViewDays } from "./channels-core";

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const TRIPS_ALL = PERMISSIONS.filter((p) => p.module === "trips").map((p) => p.key);
const PRODUCT_CAP = 50;

export type TripsChannelsFailCode = "FORBIDDEN" | "NOT_FOUND" | "INVALID_INPUT" | "UNIT_NOT_TRIPS" | "RANGE_TOO_LARGE";
export type TripsChannelsFail = { ok: false; code: TripsChannelsFailCode; message: string };
const fail = (code: TripsChannelsFailCode): TripsChannelsFail => ({
  ok: false,
  code,
  message: EMBED_MSG[code] ?? (code === "FORBIDDEN" ? "บัญชีนี้ยังไม่ได้รับสิทธิ์ดูหน้านี้" : code === "INVALID_INPUT" ? "ช่วงวันยังไม่ถูกต้อง — ตรวจวันเริ่มและวันสิ้นสุด" : "ไม่พบหน่วยนี้"),
});

export type TripsChannelsDomainVM = {
  host: string;
  status: string;
  method: string | null;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  /** W3.2b: ตรวจอัตโนมัติครั้งถัดไป (null = หยุดตรวจเอง: FAILED/EXPIRED) */
  nextCheckAt: string | null;
  /** W3.2b: เส้นตายของ PENDING (pendingSince + 48 ชม.) · สถานะอื่น ⇒ null */
  pendingUntil: string | null;
  /** S7: BLOCKED_ADDRESS/DNS_FAIL/TLS/TIMEOUT ⇒ UNREACHABLE */
  lastError: string | null;
  failStreak: number;
  /** S10 "เพิ่มโดย" (ชื่อสมาชิกของร้าน · ไม่พบ ⇒ null) */
  addedBy: string | null;
  createdAt: string;
  /** เฉพาะ canEdit */
  proof?: EmbedProof;
};
export type TripsChannelsVM = {
  /** slug ร้าน (data-shop ของโค้ดฝัง) — มีแม้ไม่มีต้นทางแพลตฟอร์ม */
  shopSlug: string;
  /** เขตเวลาของหน่วย (จอแสดงเวลาตรวจตามเวลาร้าน) */
  timezone: string;
  /** S11: ต้นทางแพลตฟอร์มจาก appOrigin() — ว่าง ⇒ null (จอไม่วาด QR) */
  shopUrl: string | null;
  products: { slug: string; name: string; url: string | null }[];
  /** โดเมนร้านเอง (Tenant.customDomain) เฉพาะ domainStatus ACTIVE */
  customDomainUrl: string | null;
  canEdit: boolean;
  /** scriptUrl = null เมื่อ appOrigin() ว่าง (ไม่สร้างโค้ดพาธสัมพัทธ์) · pendingShop = แถว PENDING ทั้งร้าน (ทุกหน่วย · K1) */
  /** verifiedShop = แถว VERIFIED ทั้งร้าน (ทุกหน่วย) — โค้ดแบบทั้งร้านฝังได้บนเว็บที่ยืนยันในหน่วยใดก็ได้ (openBookEmbed วนทุกหน่วย) · แบบระบุทริปใช้เฉพาะหน่วยของทริป */
  embed: { scriptUrl: string | null; domains: TripsChannelsDomainVM[]; cap: number; pendingShop: number; pendingShopCap: number; verifiedShop: number };
  views: { from: string; to: string; days: number | null; rows: { key: ChannelViewKey; views: number }[]; note: "productOnly" };
};

/** origin ของแอป — ตรรกะเดียวกับ onboarding.ts/notify.ts (APP_URL → NEXT_PUBLIC_APP_URL · ไม่อ่าน Host ของคำขอ) */
function appOrigin(): string {
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const u = new URL(raw.trim());
      if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
    } catch {
      /* ค่าเพี้ยน — ลองตัวถัดไป */
    }
  }
  return "";
}
const titleOf = (v: unknown): string => (isRec(v) ? (typeof v.th === "string" && v.th ? v.th : typeof v.en === "string" ? v.en : "") : "");

/**
 * VM ของจอ /trips/channels (§3.1) — ctx = {tenantId, actorUserId} · input = {unitId, from?, to?} (YYYY-MM-DD วันของร้าน · ค่าเริ่ม 30 วันล่าสุด · ≤ 92 วัน)
 * FORBIDDEN (ไม่มีสิทธิ์ trips ใด) · NOT_FOUND (หน่วยเข้าไม่ได้/ร้านอื่น) · INVALID_INPUT · RANGE_TOO_LARGE
 */
export async function loadTripsChannelsVM(ctx: unknown, input: unknown, opts?: { now?: Date }): Promise<{ ok: true; vm: TripsChannelsVM } | TripsChannelsFail> {
  const gr = await tripsUnitGate(ctx, input);
  const gf = gr as { ok?: unknown; code?: unknown };
  if (gf.ok === false) return fail(String(gf.code) as TripsChannelsFailCode);
  const g = gr as TripsUnitGate;
  if (!g.canAny(TRIPS_ALL)) return fail("FORBIDDEN");
  const now = opts?.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
  const inp = isRec(input) ? input : {};
  const unit = await g.db.businessUnit.findFirst({ where: { id: g.unitId, tenantId: g.tenantId }, select: { settings: true } });
  const tz = normalizeTimezone(isRec(unit?.settings) ? unit.settings.timezone : null);
  const today = utcToLocal(tz, now).ymd;
  // W3.2b D5: days 7/30/90 (ไม่ส่ง from) ⇒ ช่วง N วันล่าสุดถึงวันนี้ของร้าน
  const days = isChannelViewDays(inp.days) && (inp.from === undefined || inp.from === null || inp.from === "") ? inp.days : null;
  const range = channelViewRangeOf({ from: days ? fromOfDays(today, days) : inp.from, to: inp.to }, today);
  if (!range.ok) return fail(range.code);
  const canEdit = g.can("trips.settings.edit");

  const tenant = await g.db.tenant.findFirst({ where: { id: g.tenantId }, select: { slug: true, customDomain: true, domainStatus: true } });
  const slug = tenant?.slug ?? "";
  const origin = appOrigin();
  const products = await g.db.tripProduct.findMany({
    where: { tenantId: g.tenantId, unitId: g.unitId, status: "ACTIVE", productType: "TOUR" },
    orderBy: [{ slug: "asc" }],
    take: PRODUCT_CAP,
    select: { slug: true, title: true },
  });

  const rows = await g.db.tripEmbedDomain.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId }, orderBy: { host: "asc" }, take: EMBED_DOMAIN_CAP * 2, select: { ...EMBED_ROW_SELECT, pendingSince: true } });
  const userIds = [...new Set(rows.map((r) => r.createdById))];
  const members = userIds.length
    ? await g.db.membership.findMany({ where: { tenantId: g.tenantId, userId: { in: userIds } }, select: { userId: true, user: { select: { name: true } } } })
    : [];
  const nameOf = new Map(members.map((m) => [m.userId, m.user?.name ?? null]));
  const domains: TripsChannelsDomainVM[] = rows.map((r) => ({
    host: r.host,
    status: r.status,
    method: r.method,
    verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
    lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
    nextCheckAt: r.nextCheckAt ? r.nextCheckAt.toISOString() : null,
    pendingUntil: r.status === "PENDING" ? new Date((r.pendingSince ?? r.createdAt).getTime() + EMBED_PENDING_GIVE_UP_MS).toISOString() : null,
    lastError: embedErrorForScreen(r.lastError),
    failStreak: r.failStreak,
    addedBy: nameOf.get(r.createdById) ?? null,
    createdAt: r.createdAt.toISOString(),
    ...(canEdit ? { proof: embedProofOf(r.host, r.token) } : {}),
  }));

  // K1: PENDING รวมทุกหน่วยของร้าน (เท่าตัวนับเพดานของบริการ) + VERIFIED ของหน่วยทัวร์ที่เปิดอยู่ (ชุดเดียวกับที่ openBookEmbed วนเมื่อไม่ระบุทริป)
  //     คำสั่งดิบกรอง tenantId ตรง (tenantDb ของ gate ผูกหน่วย) · นับอย่างเดียว ไม่อ่านแถวหน่วยอื่น
  const pend = await g.db.$queryRaw<{ n: number; v: number }[]>`SELECT count(*) FILTER (WHERE d."status" = 'PENDING')::int AS "n", count(*) FILTER (WHERE d."status" = 'VERIFIED' AND b."type" = 'TRIPS' AND b."status" = 'ACTIVE')::int AS "v"
    FROM "TripEmbedDomain" d JOIN "BusinessUnit" b ON b."id" = d."unitId" AND b."tenantId" = d."tenantId" WHERE d."tenantId" = ${g.tenantId}`;
  const sums = await g.db.$queryRaw<{ k: string; v: string }[]>`
    SELECT CASE WHEN "linkId" IS NOT NULL THEN 'AGENT_LINK' ELSE "channel" END AS "k", COALESCE(SUM("views"), 0)::text AS "v"
    FROM "TripLinkStat"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "day" >= ${range.from}::date AND "day" <= ${range.to}::date
    GROUP BY 1`;
  const byKey = new Map(sums.map((s) => [s.k, Number(s.v)]));
  const vm: TripsChannelsVM = {
    shopSlug: slug,
    timezone: tz,
    shopUrl: origin && slug ? bookShopUrl(origin, slug) : null,
    products: products.map((p) => ({ slug: p.slug, name: titleOf(p.title), url: origin && slug ? bookProductUrl(origin, slug, p.slug) : null })),
    customDomainUrl: tenant?.customDomain && tenant.domainStatus === "ACTIVE" && slug ? `https://${tenant.customDomain}/book/${encodeURIComponent(slug)}` : null,
    canEdit,
    embed: { scriptUrl: origin ? `${origin}/embed.js` : null, domains, cap: EMBED_DOMAIN_CAP, pendingShop: pend[0]?.n ?? 0, pendingShopCap: EMBED_PENDING_PER_TENANT, verifiedShop: pend[0]?.v ?? 0 },
    views: { from: range.from, to: range.to, days, rows: CHANNEL_VIEW_KEYS.map((key) => ({ key, views: byKey.get(key) ?? 0 })), note: "productOnly" },
  };
  return { ok: true, vm };
}
