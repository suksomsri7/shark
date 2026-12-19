// ─────────────────────────────────────────────────────────────
// agency/links-vm.ts — ตัวโหลดจอ "ลิงก์ขายของเอเจนซี่" ของร้าน `/app/u/<หน่วย>/trips/agents/links` · RUN TRIPS A1.8b (ใบ A1.8 §2 รอบ b · มติผู้คุม รอบ 5 D1–D11 · ภาพ 04b)
// รายการลิงก์ (สถานะที่คิดแล้ว · URL เต็มจาก appOrigin · ผู้สร้าง/ผู้เพิกถอน · โหมดราคาของบัญชี) · ข้อมูลฟอร์มสร้าง (A24/A38 ที่ resolve ต่อบัญชี · พนักงานขายของเอเจนซี่)
//   · ผลของลิงก์ (ตัวอ่าน linkResults ของรอบ a + ช่วงเดือนตามวันเดินทาง · การ์ดใบแจ้งยอดเครดิตผ่าน facade A1.6 ของ agency)
// 🔴 อ่านอย่างเดียว · ด่านสิทธิ์ = ตัวเดียวกับบริการลิงก์ (agentLinkGateOf: agency.account.view หรือ agency.link.manage) · การมองเห็นบัญชีตาม listAgentLinks
// 🔴 ไม่คิดเงินใหม่ — ตัวเลขผลทุกตัวมาจาก linkResults (รอบ a) · ไม่มีชื่อ/เบอร์ลูกค้า (OQ158) · ไม่ส่ง id ผู้ใช้/รหัสผ่านใด ๆ
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { resolveSettingsMany, type ScopeRefs } from "@/lib/core/settings";
import { AGENCY_ID_RE } from "./accounts-core";
import { tenantDb } from "@/lib/core/db";
import { AGENT_ACCOUNT_LINKABLE, AGENT_LINK_SELECT, agentLinkGateOf, linkUnitOf, type AgentLinkFail, type AgentLinkGate } from "./links";

type TripsMod = typeof import("@/lib/modules/trips");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export type AgentLinkStatus = "ACTIVE" | "EXPIRED" | "REVOKED" | "SUSPENDED";
export type AgentLinkScopeVM = { kind: "SHOP" | "UNIT" | "PRODUCT"; unitName: string | null; productTitleTh: string | null; productTitleEn: string | null; productSlug: string | null };
export type AgentLinkRowVM = {
  id: string;
  version: number;
  code: string;
  /** URL เต็ม (appOrigin + /book/<ร้าน>[/t/<ทริป>]?a=<รหัส>) · ไม่มีต้นทาง ⇒ null */
  url: string | null;
  agentId: string;
  agentName: string;
  agentCode: string;
  /** อัตราคอมฯ ที่แสดงบนจอร้าน (ข้อความ "15") · null = ไม่ทราบ/ราคาเน็ต */
  ratePct: string | null;
  net: boolean;
  showBrand: boolean;
  scope: AgentLinkScopeVM;
  /** "5" = 5% ของราคาขาย · null = ไม่มีส่วนลด */
  discountPct: string | null;
  expiresAt: string | null;
  status: AgentLinkStatus;
  createdAt: string;
  createdBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  /** TRIPS A1.8b รอบแก้ ▸ หมดอายุแล้ว (คงสถานะที่แสดงตามลำดับ 04b · D7 ไม่มีปุ่มเพิกถอนทุกกรณี) ◂ */
  expired: boolean;
  /** TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 2: canManage ∧ ยังไม่เพิกถอน ∧ ยังไม่หมดอายุ ∧ (ไม่ถูกจำกัดหน่วย ∨ หน่วยของลิงก์ ∈ หน่วยที่ดูแล) — กติกาเดียวกับบริการ ◂ */
  canRevoke: boolean;
  /** TRIPS A1.8b รอบแก้ ▸ ลิงก์ตั้งส่วนลดไว้แต่ร้านปิด A24 (ของหน่วยนี้) ⇒ "ส่วนลดปิดอยู่" ◂ */
  discountOff: boolean;
};
export type AgentOptionVM = {
  id: string;
  name: string;
  code: string;
  status: string;
  ratePct: string | null;
  net: boolean;
  /** บัญชีออกลิงก์ได้ไหม (ACTIVE/PENDING/SUSPENDED ตามบริการ · ใช้ได้จริงเมื่อ ACTIVE) */
  linkable: boolean;
  cap: { enabled: boolean; capPct: number };
  expiryDays: number;
  /** TRIPS A1.8b รอบแก้ ▸ ค่าตั้งของลิงก์ "ทั้งร้าน" = หน่วยอ้างอิงเดียวกับบริการ (หน่วยแรกที่บัญชีรับ → หน่วยทัวร์แรกของร้าน) — เพดานในฟอร์ม = เพดานที่บริการใช้จริง ◂ */
  shop: { cap: { enabled: boolean; capPct: number }; expiryDays: number };
  sales: { id: string; name: string }[];
};
export type AgentLinkResultsRange = "prev" | "this" | "next";
export type AgentLinkResultRowVM = {
  code: string;
  linkId: string;
  travelDate: string;
  saleSatang: number;
  discountSatang: number;
  commissionSatang: number;
  status: string;
  bucket: "DUE" | "AWAITING" | "NONE";
  /** คำอธิบายใต้สถานะ: ยกเลิก (ร้านเก็บไว้ % / คืนเต็ม / ยังไม่จ่าย) · ไม่มาตามนัดจ่ายครบ */
  note: { kind: "KEPT" | "KEPT_NO_COMM"; pct: number } | { kind: "REFUND_FULL" | "UNPAID" | "PAID_FULL" } | null;
};
export type AgentLinkResultsVM = {
  agentId: string;
  linkId: string | null;
  range: AgentLinkResultsRange;
  from: string;
  to: string;
  links: { linkId: string; code: string; views: number; bookings: number; pax: number; discountSatang: number; dueSatang: number; awaitingSatang: number }[];
  totals: { views: number; bookings: number; pax: number; discountSatang: number; dueSatang: number; dueBookings: number; awaitingSatang: number };
  rows: AgentLinkResultRowVM[];
  /** TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 4: หมายเหตุท้ายตารางตามแถวที่มีจริง — ยกเลิกแล้วค่าคอมฯ ยังมีผลตามส่วน / ยกเลิกแล้วร้านดึงค่าคอมฯ คืน ◂ */
  footnote: { cancelKeptComm: boolean; cancelNoComm: boolean };
  /** ใบแจ้งยอดเครดิตล่าสุดของเอเจนซี่ (A1.6 · ผู้มีสิทธิ์ดูสมุดเอเจนซี่เท่านั้น) · ไม่มี ⇒ null */
  statement: { code: string; outstandingSatang: number } | null;
};
export type AgentLinksVM = {
  unit: { id: string; slug: string; name: string; tz: string };
  today: string;
  canManage: boolean;
  unrestricted: boolean;
  /** ชื่อหน่วยที่ผู้ใช้ดูแล (ผู้ถูกจำกัดหน่วย · ป้าย scope-note) */
  scopeUnits: string[];
  hasOrigin: boolean;
  links: AgentLinkRowVM[];
  agents: AgentOptionVM[];
  products: { id: string; slug: string; titleTh: string; titleEn: string | null }[];
  results: AgentLinkResultsVM | null;
};

const ID = z.string().regex(AGENCY_ID_RE);
const IN = z.strictObject({ unitId: ID, agentId: ID.optional(), linkId: ID.optional(), range: z.enum(["prev", "this", "next"]).optional() });

/** origin ของแอป — ตรรกะเดียวกับ trips/channels.ts (APP_URL → NEXT_PUBLIC_APP_URL · ไม่อ่าน Host ของคำขอ · ไม่ฝังโดเมน) */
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
const i18nOf = (v: unknown, k: "th" | "en"): string | null => (isRec(v) && typeof v[k] === "string" && (v[k] as string).trim() ? (v[k] as string).trim() : null);
const iso = (d: Date | null): string | null => (d instanceof Date ? d.toISOString() : null);
/** bp ⇒ "5" / "2.5" (ไม่มีศูนย์ท้าย) */
export const pctTextOfBp = (bp: number): string => String(Math.round(bp) / 100);
function localYmd(at: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}
/** ช่วงเดือนตามวันเดินทาง (เดือนก่อน/นี้/หน้า ของวันนี้ตามเขตเวลาร้าน) */
export function monthRangeOf(today: string, range: AgentLinkResultsRange): { from: string; to: string } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1 + (range === "prev" ? -1 : range === "next" ? 1 : 0);
  const first = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
}
/** สถานะที่คิดแล้ว (04b §6 ข้อ 1): REVOKED > SUSPENDED > EXPIRED > ACTIVE */
export function agentLinkStatusOf(l: { active: boolean; revokedAt: Date | string | null; expiresAt: Date | string | null }, accStatus: string, now: Date): AgentLinkStatus {
  if (l.revokedAt !== null || !l.active) return "REVOKED";
  if (accStatus !== "ACTIVE") return "SUSPENDED";
  const exp = l.expiresAt === null ? null : new Date(l.expiresAt).getTime();
  if (exp !== null && !(exp > now.getTime())) return "EXPIRED";
  return "ACTIVE";
}
/** คำอธิบายใต้สถานะของแถวผล (จอ · ไม่ใช่เงินใหม่) */
export function resultNoteOf(r: { status: string; baseSatang: number; receivedNonPtSatang: number; refundedNonPtSatang: number; effectiveCommissionSatang: number }): AgentLinkResultRowVM["note"] {
  const kept = Math.max(0, Math.min(r.receivedNonPtSatang - r.refundedNonPtSatang, r.baseSatang));
  if (r.status === "CANCELLED") {
    if (r.receivedNonPtSatang === 0) return { kind: "UNPAID" };
    if (kept === 0) return { kind: "REFUND_FULL" };
    // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 4: ข้อความตามค่าคอมฯ ที่มีผลจริง — ร้านตั้งดึงคอมฯ คืนเมื่อยกเลิก (คอมฯ มีผล 0) ⇒ "ไม่มีค่าคอมฯ" ไม่ใช่ "ยังมีผลตามส่วน" ◂
    return { kind: r.effectiveCommissionSatang > 0 ? "KEPT" : "KEPT_NO_COMM", pct: r.baseSatang > 0 ? Math.round((kept * 100) / r.baseSatang) : 0 };
  }
  if (r.status === "NO_SHOW" && r.baseSatang > 0 && kept >= r.baseSatang) return { kind: "PAID_FULL" };
  return null;
}

type Acc = { id: string; code: string; legalName: string; status: string; tierId: string | null; unitIds: string[]; identityId: string | null };
type Facts = Omit<AgentOptionVM, "id" | "name" | "code" | "status" | "linkable">;
const capOf = (v: unknown): { enabled: boolean; capPct: number } => (isRec(v) && typeof v.capPct === "number" ? { enabled: v.enabled === true, capPct: v.capPct } : { enabled: false, capPct: 0 });
const daysOf = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 365);
async function accountFacts(g: AgentLinkGate, accs: Acc[], unitId: string, productIds: string[], now: Date): Promise<Map<string, Facts>> {
  const out = new Map<string, Facts>();
  if (!accs.length) return out;
  // TRIPS A1.8b รอบแก้ ▸ หน่วยอ้างอิงของลิงก์ทั้งร้าน = กติกาเดียวกับ createAgentLink (หน่วยแรกที่บัญชีรับ → หน่วยทัวร์แรกของร้าน) ◂
  const firstUnit = (await g.db.businessUnit.findFirst({ where: { tenantId: g.tenantId, type: "TRIPS", status: "ACTIVE" }, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }))?.id ?? unitId;
  const refOf = (a: Acc, u: string): ScopeRefs => ({ unitId: u, agentId: a.id, ...(a.tierId ? { agentTierId: a.tierId } : {}) });
  const refsList: ScopeRefs[] = accs.flatMap((a) => [refOf(a, unitId), refOf(a, a.unitIds[0] ?? firstUnit)]);
  const set = await resolveSettingsMany({ tenantId: g.tenantId }, ["agency.comm.discountFromCommission", "agency.link.defaultExpiryDays", "agency.tier.table", "agency.price.defaultModel"], refsList, now);
  const tiers = await g.db.agentTier.findMany({ where: { tenantId: g.tenantId }, select: { id: true, code: true } });
  const tierCode = new Map(tiers.map((t) => [t.id, t.code]));
  const ids = accs.map((a) => a.id);
  const tierIds = [...new Set(accs.map((a) => a.tierId).filter((x): x is string => !!x))];
  const pctRows = productIds.length
    ? await g.db.$queryRaw<{ owner: string; valueBp: number }[]>`
        SELECT COALESCE(c."agentAccountId", c."tierId") AS "owner", r."valueBp" FROM "AgentRate" r JOIN "AgentRateCard" c ON c."id" = r."rateCardId" AND c."tenantId" = r."tenantId"
        WHERE r."tenantId" = ${g.tenantId} AND c."status" = 'ACTIVE' AND r."active" AND r."mode" = 'COMMISSION_PCT' AND r."valueBp" IS NOT NULL AND r."productId" = ANY(${productIds}::text[])
          AND ((c."ownerKind" = 'AGENT' AND c."agentAccountId" = ANY(${ids}::text[])) OR (c."ownerKind" = 'TIER' AND c."tierId" = ANY(${tierIds}::text[])))`
    : [];
  // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7 (m-7): การ์ด NET/MARKUP ของทุกบัญชีในคิวรีเดียว (เงื่อนไขเดียวกับ hasNetRates ของบริการ · ไม่กรองทริป) ◂
  const netOwners = new Set(
    (
      await g.db.$queryRaw<{ owner: string }[]>`
        SELECT DISTINCT COALESCE(c."agentAccountId", c."tierId") AS "owner" FROM "AgentRate" r JOIN "AgentRateCard" c ON c."id" = r."rateCardId" AND c."tenantId" = r."tenantId"
        WHERE r."tenantId" = ${g.tenantId} AND c."status" = 'ACTIVE' AND r."active" AND r."mode" IN ('NET', 'MARKUP')
          AND ((c."ownerKind" = 'AGENT' AND c."agentAccountId" = ANY(${ids}::text[])) OR (c."ownerKind" = 'TIER' AND c."tierId" = ANY(${tierIds}::text[])))`
    ).map((r) => r.owner),
  );
  // พนักงานขายของเอเจนซี่ = สมาชิกบัญชีที่ใช้งานอยู่ (ตารางของร้าน) · ชื่อ/สถานะของผู้ใช้เอเจนซี่ผ่านทางเข้า entry.ts เท่านั้น (F17)
  const mem = await g.db.agentAccountMember.findMany({ where: { tenantId: g.tenantId, agentAccountId: { in: ids }, active: true }, select: { agentAccountId: true, agentUserId: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 2000 });
  const entry = await import("./entry");
  const usable = await entry.usableAgentUserIds(mem.map((m) => m.agentUserId));
  const names = await entry.agentUserDisplayNames([...usable]);
  const members = mem.filter((m) => usable.has(m.agentUserId)).map((m) => ({ agentAccountId: m.agentAccountId, id: m.agentUserId, name: names.get(m.agentUserId) ?? "" }));
  for (let k = 0; k < accs.length; k++) {
    const a = accs[k]!;
    const s = set[2 * k] ?? {};
    const sh = set[2 * k + 1] ?? {};
    const model = s["agency.price.defaultModel"]?.value;
    const net = model === "NET" || model === "MARKUP" || netOwners.has(a.id) || (a.tierId !== null && netOwners.has(a.tierId));
    const own = [...new Set(pctRows.filter((r) => r.owner === a.id).map((r) => r.valueBp))];
    const tier = [...new Set(pctRows.filter((r) => a.tierId !== null && r.owner === a.tierId).map((r) => r.valueBp))];
    const table = s["agency.tier.table"]?.value;
    const code = a.tierId ? tierCode.get(a.tierId) : undefined;
    const row = isRec(table) && code ? table[code] : undefined;
    const tierPct = isRec(row) && typeof row.tourPct === "number" ? String(row.tourPct) : null;
    const ratePct = net ? null : own.length === 1 ? pctTextOfBp(own[0]!) : own.length === 0 && tier.length === 1 ? pctTextOfBp(tier[0]!) : own.length === 0 && tier.length === 0 ? tierPct : null;
    out.set(a.id, {
      ratePct, net,
      cap: capOf(s["agency.comm.discountFromCommission"]?.value), expiryDays: daysOf(s["agency.link.defaultExpiryDays"]?.value),
      shop: { cap: capOf(sh["agency.comm.discountFromCommission"]?.value), expiryDays: daysOf(sh["agency.link.defaultExpiryDays"]?.value) },
      sales: members.filter((m) => m.agentAccountId === a.id).map((m) => ({ id: m.id, name: m.name })),
    });
  }
  return out;
}

/** TRIPS A1.8b รอบแก้ ▸ URL เต็มของลิงก์ (ต้นทางแอป + /book/<ร้าน>[/t/<ทริป>]?a=<รหัส>) — ตัวเดียวของจอและผลของ action สร้าง (มติรอบ 6 ข้อ 7) · ไม่มีต้นทาง ⇒ null ◂ */
export function agentLinkUrlOf(origin: string, tenantSlug: string | null, productSlug: string | null, code: string): string | null {
  if (!origin || !tenantSlug) return null;
  return `${origin}/book/${encodeURIComponent(tenantSlug)}${productSlug ? `/t/${encodeURIComponent(productSlug)}` : ""}?a=${encodeURIComponent(code)}`;
}
/** URL ของลิงก์ที่เพิ่งสร้าง (action) — อ่าน slug ร้าน/ทริปของร้านนี้ */
export async function agentLinkUrlFor(tenantId: string, link: { code: string; productId: string | null }): Promise<string | null> {
  const origin = appOrigin();
  if (!origin || !AGENCY_ID_RE.test(tenantId)) return null;
  const db = tenantDb({ tenantId });
  const t = (await db.$queryRaw<{ slug: string }[]>`SELECT "slug" FROM "Tenant" WHERE "id" = ${tenantId}`)[0]?.slug ?? null;
  const p = link.productId ? ((await db.$queryRaw<{ slug: string }[]>`SELECT "slug" FROM "TripProduct" WHERE "id" = ${link.productId} AND "tenantId" = ${tenantId}`)[0]?.slug ?? null) : null;
  return agentLinkUrlOf(origin, t, p, link.code);
}

/**
 * ตัวโหลดจอลิงก์ขาย (agency.account.view หรือ agency.link.manage) — D8: ลิงก์ทั้งร้าน + ของหน่วยนี้/ทริปของหน่วยนี้ · บัญชีที่ผู้ใช้มองเห็น
 * results: agentId (ไม่ส่ง ⇒ บัญชีแรกที่มีลิงก์) · linkId (ต้องเป็นลิงก์ของบัญชีนั้น) · range (ค่าเริ่ม เดือนนี้)
 */
export async function loadAgentLinksVM(ctx: { tenantId: string; actorUserId: string }, input: unknown, opts: { now?: Date } = {}): Promise<{ ok: true; vm: AgentLinksVM } | AgentLinkFail> {
  const gr = await agentLinkGateOf(ctx);
  if ("ok" in gr) return gr;
  const g = gr;
  if (!g.canRead) return { ok: false, code: "FORBIDDEN", message: "ไม่มีสิทธิ์ดูลิงก์ขาย" };
  const p = IN.safeParse(input);
  if (!p.success) return { ok: false, code: "VALIDATION", message: "ข้อมูลไม่ถูกต้อง", reason: "BAD_INPUT" };
  const i = p.data;
  const now = opts.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
  const unit = await g.db.businessUnit.findFirst({ where: { id: i.unitId, tenantId: g.tenantId, type: "TRIPS" }, select: { id: true, slug: true, name: true, settings: true } });
  if (!unit || (!g.unrestricted && !g.member.unitAccess.includes(unit.id))) return { ok: false, code: "NOT_FOUND", message: "ไม่พบหน่วยนี้" };
  const trips: TripsMod = await import("@/lib/modules/trips");
  const tz = trips.normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : undefined);
  const today = localYmd(now, tz);
  const tenant = (await g.db.$queryRaw<{ slug: string }[]>`SELECT "slug" FROM "Tenant" WHERE "id" = ${g.tenantId}`)[0] ?? null;
  const origin = appOrigin();

  const products = await g.db.$queryRaw<{ id: string; slug: string; title: unknown; status: string; productType: string }[]>`
    SELECT "id", "slug", "title", "status", "productType"::text AS "productType" FROM "TripProduct" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${unit.id} AND "status" <> 'ARCHIVED' ORDER BY "createdAt", "id" LIMIT 200`;
  const prodOf = new Map(products.map((x) => [x.id, x]));
  const allAccs = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, status: { not: "CLOSED" } }, select: { id: true, code: true, legalName: true, status: true, tierId: true, unitIds: true, identityId: true }, orderBy: [{ legalName: "asc" }, { id: "asc" }], take: 500 });
  const seeAcc = (a: { unitIds: string[] }) => g.unrestricted || a.unitIds.length === 0 || a.unitIds.some((u) => g.member.unitAccess.includes(u));
  const accs = allAccs.filter((a) => seeAcc(a) && (a.unitIds.length === 0 || a.unitIds.includes(unit.id)));
  const accOf = new Map(allAccs.filter(seeAcc).map((a) => [a.id, a]));

  const raw = await g.db.agentLink.findMany({ where: { tenantId: g.tenantId }, select: AGENT_LINK_SELECT, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 500 });
  // D8: ทั้งร้าน หรือหน่วยนี้ หรือทริปของหน่วยนี้ · บัญชีที่มองเห็น (กติกาเดียวกับ listAgentLinks)
  const linksRaw = raw.filter((l) => accOf.has(l.agentAccountId) && (l.unitId === unit.id || (l.unitId === null && (l.productId === null || prodOf.has(l.productId)))));
  const linkAccIds = [...new Set(linksRaw.map((l) => l.agentAccountId))];
  const factsAccs = [...new Map([...accs, ...linkAccIds.map((id) => accOf.get(id)!).filter(Boolean)].map((a) => [a.id, a])).values()];
  const facts = await accountFacts(g, factsAccs, unit.id, products.map((x) => x.id), now);
  const userIds = [...new Set(linksRaw.flatMap((l) => [l.createdById, l.revokedById]).filter((x): x is string => !!x))];
  const members = userIds.length ? await g.db.membership.findMany({ where: { tenantId: g.tenantId, userId: { in: userIds } }, select: { userId: true, user: { select: { name: true } } } }) : [];
  const userName = new Map(members.map((m) => [m.userId, m.user?.name ?? null]));
  const unitNames = new Map((await g.db.businessUnit.findMany({ where: { tenantId: g.tenantId }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 3: "ขายราคาปลีก ไม่มีค่าคอมฯ" ตัดสินด้วยสูตรเดียวกับตัวคิดราคาของลิงก์ (linkSellsAsCommission) — เฉพาะแถวที่ใช้ได้ ·
  //   ลิงก์ทริป = ทริปนั้น · ลิงก์ทั้งร้าน/หน่วย = ไม่มีทริปใดของหน่วยนี้ที่ขายแบบค่าคอมฯ (สูงสุด 20 ทริป) · ผลขึ้นกับบัญชี+ทริป ⇒ จำผลต่อคู่ ◂
  const rates = await import("./rates");
  const sellsMemo = new Map<string, boolean | null>();
  const sells = async (accId: string, linkId: string, productId: string): Promise<boolean | null> => {
    const k = `${accId}|${productId}`;
    if (!sellsMemo.has(k)) sellsMemo.set(k, await rates.linkSellsAsCommission({ tenantId: g.tenantId, productId, linkId, at: now }));
    return sellsMemo.get(k) ?? null;
  };
  const activeProducts = products.filter((x) => x.status === "ACTIVE").slice(0, 20).map((x) => x.id);
  /** ไม่มีรอบให้คิดเลย (ทุกทริปตอบ null) ⇒ ใช้ป้ายเดิมจากการ์ด NET/MARKUP ของบัญชี */
  const retailOnly = async (l: (typeof linksRaw)[number], fallback: boolean): Promise<boolean> => {
    let known = false;
    for (const pid of l.productId ? [l.productId] : activeProducts) {
      const v = await sells(l.agentAccountId, l.id, pid);
      if (v === true) return false;
      if (v === false) known = true;
    }
    return known ? true : fallback;
  };
  const links: AgentLinkRowVM[] = [];
  for (const l of linksRaw) {
    const a = accOf.get(l.agentAccountId)!;
    const f = facts.get(a.id);
    const pr = l.productId ? prodOf.get(l.productId) : undefined;
    const scope: AgentLinkScopeVM = l.productId
      ? { kind: "PRODUCT", unitName: unitNames.get(l.unitId ?? unit.id) ?? null, productTitleTh: i18nOf(pr?.title, "th"), productTitleEn: i18nOf(pr?.title, "en"), productSlug: pr?.slug ?? null }
      : l.unitId
        ? { kind: "UNIT", unitName: unitNames.get(l.unitId) ?? null, productTitleTh: null, productTitleEn: null, productSlug: null }
        : { kind: "SHOP", unitName: null, productTitleTh: null, productTitleEn: null, productSlug: null };
    const status = agentLinkStatusOf(l, a.status, now);
    const expired = l.expiresAt !== null && !(l.expiresAt.getTime() > now.getTime());
    const linkUnit = linkUnitOf({ unitId: l.unitId, productUnitId: l.productId ? (prodOf.has(l.productId) ? unit.id : null) : null });
    links.push({
      id: l.id,
      version: l.version,
      code: l.code,
      url: agentLinkUrlOf(origin, tenant?.slug ?? null, pr?.slug ?? null, l.code),
      agentId: a.id,
      agentName: a.legalName,
      agentCode: a.code,
      ratePct: f?.ratePct ?? null,
      net: status === "ACTIVE" ? await retailOnly(l, f?.net ?? false) : (f?.net ?? false),
      showBrand: l.showBrand,
      scope,
      discountPct: l.discountBp && l.discountBp > 0 ? pctTextOfBp(l.discountBp) : null,
      expiresAt: iso(l.expiresAt),
      status,
      createdAt: iso(l.createdAt) ?? "",
      createdBy: l.createdById ? (userName.get(l.createdById) ?? null) : null,
      revokedAt: iso(l.revokedAt),
      revokedBy: l.revokedById ? (userName.get(l.revokedById) ?? null) : null,
      expired,
      canRevoke: g.canManage && status !== "REVOKED" && !expired && (g.unrestricted || (linkUnit !== null && g.member.unitAccess.includes(linkUnit))),
      discountOff: !!l.discountBp && l.discountBp > 0 && !(f?.cap.enabled ?? false),
    });
  }
  const agents: AgentOptionVM[] = factsAccs
    .map((a) => {
      const f = facts.get(a.id)!;
      return { id: a.id, name: a.legalName, code: a.code, status: a.status, linkable: AGENT_ACCOUNT_LINKABLE.includes(a.status) && (a.unitIds.length === 0 || a.unitIds.includes(unit.id)), ...f };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "th") || x.id.localeCompare(y.id));
  const scopeUnits = g.unrestricted ? [] : g.member.unitAccess.map((u) => unitNames.get(u)).filter((x): x is string => !!x);

  // ── ผลของลิงก์ ──
  let results: AgentLinkResultsVM | null = null;
  const agentId = i.agentId && linkAccIds.includes(i.agentId) ? i.agentId : (links[0]?.agentId ?? null);
  if (agentId) {
    const range = i.range ?? "this";
    const { from, to } = monthRangeOf(today, range);
    const mine = links.filter((l) => l.agentId === agentId);
    const linkId = i.linkId && mine.some((l) => l.id === i.linkId) ? i.linkId : null;
    const ids = linkId ? [linkId] : mine.map((l) => l.id);
    const r = ids.length ? await trips.linkResults(ctx, { linkIds: ids, from, to }) : { ok: true as const, links: [], rows: [] };
    if (r.ok) {
      // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 5: ตาราง = ชุดเดียวกับไทล์ (การจองที่มีผล + ยกเลิกแล้ว) — ถือที่/หมดเวลาถือ/รอร้านยืนยัน ไม่อยู่ในตาราง/CSV ◂
      const rows: AgentLinkResultRowVM[] = r.rows.filter((x) => trips.linkResultRowShown(x.status)).map((x) => ({
        code: x.code, linkId: x.linkId, travelDate: x.travelDate, saleSatang: x.saleSatang, discountSatang: x.discountSatang, commissionSatang: x.effectiveCommissionSatang, status: x.status,
        bucket: x.bucket ?? "NONE", note: resultNoteOf(x),
      }));
      const rl = r.links;
      const sum = (f: (l: (typeof rl)[number]) => number) => rl.reduce((s, l) => s + f(l), 0);
      let statement: AgentLinkResultsVM["statement"] = null;
      try {
        const agency = await import("./agent-money-statement");
        const st = await agency.listAgentStatements(ctx, { agentAccountId: agentId, limit: 5 }, { now });
        const last = st.ok ? st.rows.find((s) => s.status !== "VOID" && s.status !== "DRAFT") : undefined;
        if (last && last.outstandingSatang !== 0) statement = { code: last.code, outstandingSatang: last.outstandingSatang };
      } catch {
        statement = null;
      }
      results = {
        agentId, linkId, range, from, to,
        links: r.links.map((l) => ({ linkId: l.linkId, code: l.code, views: l.views, bookings: l.bookings, pax: l.pax, discountSatang: l.discountGivenSatang, dueSatang: l.dueSatang, awaitingSatang: l.awaitingSatang })),
        totals: { views: sum((l) => l.views), bookings: sum((l) => l.bookings), pax: sum((l) => l.pax), discountSatang: sum((l) => l.discountGivenSatang), dueSatang: sum((l) => l.dueSatang), dueBookings: rows.filter((x) => x.bucket === "DUE").length, awaitingSatang: sum((l) => l.awaitingSatang) },
        rows,
        footnote: { cancelKeptComm: rows.some((x) => x.note?.kind === "KEPT"), cancelNoComm: rows.some((x) => x.status === "CANCELLED" && x.commissionSatang === 0) },
        statement,
      };
    }
  }
  return {
    ok: true,
    vm: {
      unit: { id: unit.id, slug: unit.slug, name: unit.name, tz },
      today,
      canManage: g.canManage,
      unrestricted: g.unrestricted,
      scopeUnits,
      hasOrigin: origin !== "",
      links,
      agents,
      products: products.filter((x) => x.status === "ACTIVE" && x.productType !== "LIVEABOARD").map((x) => ({ id: x.id, slug: x.slug, titleTh: i18nOf(x.title, "th") ?? x.slug, titleEn: i18nOf(x.title, "en") })), // TRIPS L1.5a1b ▸ M6: ไม่มีสินค้าเรือ ◂
      results,
    },
  };
}

/** CSV ของผล (ช่วง/ลิงก์เดียวกับจอ) — ตัวอ่าน exportLinkResultsCsv ของรอบ a · กติกาการมองเห็นเดียวกับจอ */
export async function exportAgentLinkResultsCsv(ctx: { tenantId: string; actorUserId: string }, input: unknown, opts: { now?: Date } = {}): Promise<{ ok: true; csv: string; filename: string } | { ok: false; code: string; message: string }> {
  const r = await loadAgentLinksVM(ctx, input, opts);
  if (!r.ok) return { ok: false, code: r.code, message: r.message };
  const res = r.vm.results;
  if (!res) return { ok: false, code: "NOT_FOUND", message: "ไม่มีลิงก์ของเอเจนซี่นี้" };
  const ids = res.linkId ? [res.linkId] : r.vm.links.filter((l) => l.agentId === res.agentId).map((l) => l.id);
  const trips: TripsMod = await import("@/lib/modules/trips");
  const c = await trips.exportLinkResultsCsv(ctx, { linkIds: ids, from: res.from, to: res.to }, { shownOnly: true }); // TRIPS A1.8b รอบแก้ ▸ ข้อ 5: ชุดเดียวกับตาราง ◂
  return c.ok ? c : { ok: false, code: c.code, message: c.messageTh };
}
