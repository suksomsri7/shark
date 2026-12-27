// campaign-audience.ts — กลุ่มเป้าหมายของแคมเปญ: ตัวอ่านเดียวของตัวส่ง (marketing/campaigns.ts) · ช่องเสียบ API · การ์ดยืนยัน
//   ทำไม: `segmentJson` ที่แช่แข็งไว้มีสองรูป — v2 `{ definition, segmentId?, name? }` และรุ่นแรก `{ tier, minSpentSatang, inactiveDays, memberSystemId }`
//   🔴 อ่านรูปรุ่นแรกไม่ออกแล้วถือว่า "ไม่มีเงื่อนไข" = ส่งถึงสมาชิกทุกคน ⇒ ห้ามอ่าน `segmentJson` เองที่อื่น
import { MemberTier, type Prisma } from "@prisma/client";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { sha256 } from "@/lib/core/hash";
import { MemberInputError } from "../errors";
import { evaluateSegment } from "../segments";
import { parseDefinition } from "../segments-shared";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const rec = (v: unknown): Rec => (isRec(v) ? v : {});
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

/** ช่องของแคมเปญที่ผู้เรียกส่งมาเองจริง ๆ (ไม่นับ `definition: null` ลอย ๆ ซึ่งแปลว่าคงกลุ่มเดิม) */
export function sentFields(input: Record<string, unknown>): string[] {
  const keep = audienceChange(input).keep === true;
  return Object.keys(input).filter((k) => input[k] !== undefined && k !== "expectedUpdatedAt" && k !== "expectedVoucherMark" && !(keep && (k === "segmentId" || k === "definition")));
}

/** 🔴 ส่ง "สาระการส่ง" มาเอง (เวลา · ผู้รับ · voucher · ช่องทาง · ข้อความ — ทุกช่องยกเว้นชื่อ) = ผู้เรียกรับผิดชอบการส่งใบที่ตั้งเวลาไว้แทนคนเดิม · แก้ชื่ออย่างเดียว = คนเดิม */
export const takesOver = (sent: readonly string[]): boolean => sent.some((k) => k !== "name");

export function requireOneAudience(input: AudienceInput): void {
  if (twoAudiences(input)) throw nothingWritten(new ApiError(422, "unprocessable", ONE_AUDIENCE_TH, "Send either segmentId or definition, not both."));
}

// ───────────────────────── กลุ่มที่แช่แข็งไว้ → เงื่อนไขค้นหา ─────────────────────────

export type LegacyRule = { tier?: string; minSpentSatang?: number; inactiveDays?: number };
export type FrozenAudience = { name: string | null; definition: unknown; legacy?: undefined } | { legacy: LegacyRule };

export const UNREADABLE_TH = "อ่านกลุ่มเป้าหมายไม่ออก — ต้องตั้งกลุ่มใหม่ก่อนส่ง หรือสร้างแคมเปญใหม่";

/** กลุ่มเป้าหมายใช้ส่งไม่ได้ — REST ตอบ 422 ชี้ช่อง `definition` (`audience422`) */
export class AudienceError extends MemberInputError {}

/** `memberSystemId` = เจ้าของใบรุ่นเก่า · `firstGen` = ใบจากหน้าการตลาดรุ่นแรกที่ถูกแก้แล้ว · `voucherMark` = แบบ voucher ตอนที่ผู้รับผิดชอบยืนยัน (marketing/campaigns.ts) — ไม่ใช่เงื่อนไขของกลุ่ม */
const MARKS = ["memberSystemId", "firstGen", "voucherMark"];
const FROZEN_KEYS = ["definition", "segmentId", "name", ...MARKS];
const LEGACY_KEYS = ["tier", "minSpentSatang", "inactiveDays", ...MARKS];
const only = (o: Rec, keys: string[]): boolean => Object.keys(o).every((k) => keys.includes(k));
/** ไม่มีกลุ่มย่อย หรือมีกลุ่มย่อยที่ว่าง = สมาชิกทุกคน (กติกาเดียวกับ `evaluateSegment`) */
const everyGroup = (groups: { conditions: unknown[] }[]): boolean => groups.length === 0 || groups.some((g) => g.conditions.length === 0);

/** ตีความเป็น "ทุกคน" ได้เฉพาะเมื่อไม่มีคีย์อื่นที่ตัวอ่านกำลังจะทิ้ง (`{ groups: [], tags: ["VIP"] }`) */
function readable(definition: unknown): boolean {
  try {
    if (!everyGroup(parseDefinition(definition).groups)) return true;
  } catch {
    return false;
  }
  return only(definition as Rec, ["groups"]) && (definition as { groups: Rec[] }).groups.every((g) => only(g, ["conditions"]));
}

/** 🔴 อ่านไม่ออก (รูปแปลก · คีย์ที่ไม่รู้จัก · มีชื่อกลุ่มแต่ไม่มีเงื่อนไข) = โยน (ไม่ส่งใคร) ไม่ใช่ข้ามเงื่อนไข — ข้าม = ส่งถึงทุกคน */
export function frozenAudience(segmentJson: unknown): FrozenAudience {
  if (!isRec(segmentJson)) throw new AudienceError(UNREADABLE_TH);
  const seg = segmentJson;
  if (given(seg.definition)) {
    if (!only(seg, FROZEN_KEYS) || !readable(seg.definition)) throw new AudienceError(UNREADABLE_TH);
    return { name: typeof seg.name === "string" ? seg.name : null, definition: seg.definition };
  }
  if (!only(seg, LEGACY_KEYS)) throw new AudienceError(UNREADABLE_TH);
  const legacy: LegacyRule = {};
  if (given(seg.tier) && seg.tier !== "") {
    if (typeof seg.tier !== "string") throw new AudienceError(UNREADABLE_TH);
    legacy.tier = seg.tier;
  }
  for (const k of ["minSpentSatang", "inactiveDays"] as const) {
    if (!given(seg[k])) continue;
    const n = Number(seg[k]);
    if (!Number.isFinite(n)) throw new AudienceError(UNREADABLE_TH);
    legacy[k] = n;
  }
  return { legacy };
}

/** ไม่มีเงื่อนไขเลย = สมาชิกทุกคน */
export const isEveryone = (a: FrozenAudience): boolean => (a.legacy ? Object.keys(a.legacy).length === 0 : everyGroup(parseDefinition(a.definition).groups));

const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : isRec(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);

/** ลายนิ้วมือของเงื่อนไข (ไม่รวมชื่อกลุ่ม) — เงื่อนไขเดียวกัน = ค่าเดียวกัน */
export const audienceHash = (a: FrozenAudience): string => sha256(JSON.stringify(sorted(a.legacy ? { legacy: a.legacy } : parseDefinition(a.definition))));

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

/** เหตุที่กลุ่มนี้ใช้ส่งไม่ได้ (รูปอ่านไม่ออก · ฟิลด์/ตัวเปรียบเทียบที่ร้านไม่มี) · null = ใช้ได้ */
export async function audienceProblem(ctx: { tenantId: string; systemId: string; actorUserId?: string | null }, segmentJson: unknown): Promise<string | null> {
  try {
    await audienceWhere(ctx, frozenAudience(segmentJson));
    return null;
  } catch (e) {
    if (e instanceof MemberInputError) return e.message;
    throw e;
  }
}

/** ชั้น REST: กลุ่มใช้ไม่ได้ = 422 ชี้ช่อง (ข้อความของฟิลด์อาจมีคำที่ตัวแปลงกลางเดาเป็นรหัสอื่น) */
export async function audience422<T>(run: Promise<T>): Promise<T> {
  try {
    return await run;
  } catch (e) {
    if (!(e instanceof AudienceError)) throw e;
    throw nothingWritten(new ApiError(422, "unprocessable", e.message, "The audience cannot be used. Send a valid segmentId or definition.", undefined, [{ path: "definition", message: e.message }]));
  }
}

// ───────────────────────── ช่องทาง/ข้อความของใบรุ่นแรก ─────────────────────────

/** ใบจากหน้าการตลาดรุ่นแรก (คอลัมน์ `channels` ว่าง หรือเคยว่างแล้วถูกแก้ = `segmentJson.firstGen`) — แก้ได้ แต่ส่งไม่ได้ · ใช้กับแถวดิบ ก่อน `campaignMessage` เติมช่องทาง */
export const isFirstGen = (row: { channels?: string[] | null; segmentJson?: unknown }): boolean => (row.channels ?? []).length === 0 || rec(row.segmentJson).firstGen === true;

/** ลายนิ้วมือของแบบ voucher ที่ผู้รับผิดชอบการส่งยืนยันไว้ (`describeTemplate().mark`) · ไม่มี = ใบที่ตั้งเวลาก่อนมีด่านนี้ */
export const voucherMark = (segmentJson: unknown): string | null => { const v = rec(segmentJson).voucherMark; return typeof v === "string" && v ? v : null; };

const LEGACY_TITLE = "ข่าวสารจากร้าน";

/** ใบรุ่นแรกเก็บช่องทางเดียว + ข้อความเดียว (`channel` · `message`) — อ่านเป็นรูป v2 ⇒ แก้ช่องอื่นได้โดยข้อความเดิมไม่หาย · ใบ v2 คืนตามเดิม */
export function campaignMessage(row: { channel?: string | null; message?: string | null; channels?: string[]; content?: unknown }): { channels: string[]; content: unknown } {
  const channels = row.channels ?? [];
  if (channels.length > 0 || !row.channel || Object.keys(rec(row.content)).length > 0) return { channels, content: row.content };
  const text = row.message ?? "";
  const content = !text.trim() ? {} : row.channel === "EMAIL" ? { email: { subject: LEGACY_TITLE, body: text } } : row.channel === "PUSH" ? { push: { title: LEGACY_TITLE, body: text } } : row.channel === "SMS" ? { sms: text } : { line: text };
  return { channels: [row.channel], content };
}
