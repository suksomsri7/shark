// campaign-audience.ts — กลุ่มเป้าหมายของแคมเปญ: ตัวอ่านเดียวของตัวส่ง (marketing/campaigns.ts) · ช่องเสียบ API · การ์ดยืนยัน
//   ทำไม: `segmentJson` ที่แช่แข็งไว้มีสองรูป — v2 `{ definition, segmentId?, name? }` และรุ่นแรก `{ tier, minSpentSatang, inactiveDays, memberSystemId }`
//   🔴 อ่านรูปรุ่นแรกไม่ออกแล้วถือว่า "ไม่มีเงื่อนไข" = ส่งถึงสมาชิกทุกคน ⇒ ห้ามอ่าน `segmentJson` เองที่อื่น
import { MemberTier, type Prisma } from "@prisma/client";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { MemberInputError } from "../errors";
import { evaluateSegment } from "../segments";
import { parseDefinition } from "../segments-shared";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {});
const given = (v: unknown): boolean => v !== undefined && v !== null;

// ───────────────────────── สิ่งที่ผู้เรียกส่งมา → จะเปลี่ยนกลุ่มอย่างไร ─────────────────────────

export type AudienceInput = { segmentId?: unknown; definition?: unknown };
export type AudienceChange = { keep: true } | { keep?: undefined; segmentId: string } | { keep?: undefined; segmentId?: undefined; definition: unknown };

export const ONE_AUDIENCE_TH = "ส่งกลุ่มที่บันทึกไว้ (segmentId) และเงื่อนไขที่ตั้งเอง (definition) มาพร้อมกันไม่ได้ — เลือกอย่างเดียว";

const segmentIdOf = (input: AudienceInput): string => (typeof input.segmentId === "string" ? input.segmentId.trim() : "");

/** ส่งมาทั้งสองทาง = ไม่รู้ว่าตั้งใจส่งถึงใคร */
export const twoAudiences = (input: AudienceInput): boolean => segmentIdOf(input) !== "" && given(input.definition);

/** ไม่ส่งกลุ่มมา = `keep` · `segmentId: null` โดยไม่มีเงื่อนไข = ตั้งใจให้เป็นทุกคน */
export function audienceChange(input: AudienceInput): AudienceChange {
  const segmentId = segmentIdOf(input);
  if (segmentId) return { segmentId };
  if (given(input.definition)) return { definition: input.definition };
  return input.segmentId === null ? { definition: { groups: [] } } : { keep: true };
}

export function requireOneAudience(input: AudienceInput): void {
  if (twoAudiences(input)) throw nothingWritten(new ApiError(422, "unprocessable", ONE_AUDIENCE_TH, "Send either segmentId or definition, not both."));
}

// ───────────────────────── กลุ่มที่แช่แข็งไว้ → เงื่อนไขค้นหา ─────────────────────────

export type LegacyRule = { tier?: string; minSpentSatang?: number; inactiveDays?: number };
export type FrozenAudience = { name: string | null; definition: unknown; legacy?: undefined } | { legacy: LegacyRule };

const UNREADABLE_TH = "อ่านเงื่อนไขกลุ่มเป้าหมายที่บันทึกไว้ไม่ได้ — เลือกกลุ่มเป้าหมายใหม่ก่อนส่ง";

/** ค่าที่อ่านไม่ออก = โยน (ไม่ส่งใคร) ไม่ใช่ข้ามเงื่อนไข */
export function frozenAudience(segmentJson: unknown): FrozenAudience {
  const seg = rec(segmentJson);
  if (given(seg.definition)) return { name: typeof seg.name === "string" ? seg.name : null, definition: seg.definition };
  const legacy: LegacyRule = {};
  if (given(seg.tier) && seg.tier !== "") {
    if (typeof seg.tier !== "string") throw new MemberInputError(UNREADABLE_TH);
    legacy.tier = seg.tier;
  }
  for (const k of ["minSpentSatang", "inactiveDays"] as const) {
    if (!given(seg[k])) continue;
    const n = Number(seg[k]);
    if (!Number.isFinite(n)) throw new MemberInputError(UNREADABLE_TH);
    legacy[k] = n;
  }
  return { legacy };
}

/** ไม่มีเงื่อนไขเลย หรือมีกลุ่มย่อยที่ว่าง = สมาชิกทุกคน (กติกาเดียวกับ `evaluateSegment`) */
export function isEveryone(a: FrozenAudience): boolean {
  if (a.legacy) return Object.keys(a.legacy).length === 0;
  const { groups } = parseDefinition(a.definition);
  return groups.length === 0 || groups.some((g) => g.conditions.length === 0);
}

const DAY_MS = 86_400_000;

/** กติการุ่นแรก — ความหมายเดียวกับ `marketing/rules.ts` `matchesSegment` (ข้อสอบ AU.1 เทียบกันทุกเงื่อนไข): ระดับแบบเดิม · ยอดซื้อสะสม · ไม่มีความเคลื่อนไหวตาม `updatedAt` */
function legacyWhere(rule: LegacyRule, now: Date): Prisma.CustomerWhereInput {
  if (rule.tier !== undefined && !Object.hasOwn(MemberTier, rule.tier)) return { id: { in: [] } };
  return {
    ...(rule.tier !== undefined ? { tier: rule.tier as MemberTier } : {}),
    ...(rule.minSpentSatang !== undefined ? { totalSpentSatang: { gte: Math.ceil(rule.minSpentSatang) } } : {}),
    ...(rule.inactiveDays !== undefined ? { updatedAt: { lte: new Date(now.getTime() - rule.inactiveDays * DAY_MS) } } : {}),
  };
}

export async function audienceWhere(ctx: { tenantId: string; systemId: string; actorUserId?: string | null }, a: FrozenAudience): Promise<Prisma.CustomerWhereInput> {
  if (!a.legacy) return evaluateSegment({ ...ctx, actorUserId: ctx.actorUserId ?? null }, a.definition);
  return { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, status: { not: "MERGED" }, ...legacyWhere(a.legacy, new Date()) };
}

// ───────────────────────── ช่องทาง/ข้อความของใบรุ่นแรก ─────────────────────────

const LEGACY_TITLE = "ข่าวสารจากร้าน";

/** ใบรุ่นแรกเก็บช่องทางเดียว + ข้อความเดียว (`channel` · `message`) — อ่านเป็นรูป v2 ⇒ แก้ช่องอื่นได้โดยข้อความเดิมไม่หาย · ใบ v2 คืนตามเดิม */
export function campaignMessage(row: { channel?: string | null; message?: string | null; channels?: string[]; content?: unknown }): { channels: string[]; content: unknown } {
  const channels = row.channels ?? [];
  if (channels.length > 0 || !row.channel || Object.keys(rec(row.content)).length > 0) return { channels, content: row.content };
  const text = row.message ?? "";
  const content = !text.trim() ? {} : row.channel === "EMAIL" ? { email: { subject: LEGACY_TITLE, body: text } } : row.channel === "PUSH" ? { push: { title: LEGACY_TITLE, body: text } } : row.channel === "SMS" ? { sms: text } : { line: text };
  return { channels: [row.channel], content };
}
