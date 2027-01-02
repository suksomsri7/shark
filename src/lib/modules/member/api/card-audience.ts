// card-audience.ts — บรรทัด "กลุ่มเป้าหมาย" ของการ์ดยืนยันแคมเปญ + คำเตือนเมื่อกลุ่มกว้างขึ้น
//   🔴 แสดงจากสิ่งที่จะถูกบันทึกจริง (`audienceChange` ตัวเดียวกับช่องเสียบ API) ไม่ใช่จากค่าที่ผู้เรียกส่ง · นับด้วยเงื่อนไขเดียวกับตัวส่ง
//   🔴 จำนวนนับทั้งระบบสมาชิก ⇒ ไม่อยู่ในฉบับที่คืน AI ภายนอก (`pub`) และไม่แสดงให้คนที่ถูกจำกัดสาขา
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { isUnitScoped, type MemberActor } from "../access";
import { MemberInputError } from "../errors";
import { listSegmentFields } from "../segments";
import { describeDefinition, parseDefinition } from "../segments-shared";
import { audienceChange, audienceHash, audienceProblem, audienceWhere, frozenAudience, isEveryone, UNREADABLE_TH, type FrozenAudience } from "./campaign-audience";

type Ask = {
  create: boolean;
  input: Record<string, unknown>;
  /** `segmentJson` ของแคมเปญที่กำลังแก้ · `undefined` = อ่านใบเดิมไม่ได้ */
  stored: unknown;
  tenantId: string;
  systemId: string;
  /** คนที่จะเห็นการ์ด — กลุ่มส่วนตัวของคนอื่น = ไม่บอกเงื่อนไข */
  viewers: readonly { userId?: string | null; role: string; unitAccess: string[] }[];
  /** ตัวทำความสะอาดข้อความที่คนพิมพ์ (`say` ของการ์ด) */
  clean: (v: string) => string;
};

const th = (n: number): string => n.toLocaleString("th-TH");
const baht = (satang: number): string => th(satang / 100);

async function describe(ctx: { tenantId: string; systemId: string }, a: FrozenAudience, clean: Ask["clean"]): Promise<string> {
  if (isEveryone(a)) return "สมาชิกทุกคน";
  if (a.legacy) {
    const { tier, minSpentSatang, inactiveDays } = a.legacy;
    return [
      ...(tier !== undefined ? [`ระดับ ${clean(tier)}`] : []),
      ...(minSpentSatang !== undefined ? [`ยอดซื้อขั้นต่ำ ${baht(minSpentSatang)} บาท`] : []),
      ...(inactiveDays !== undefined ? [`ไม่มีความเคลื่อนไหวอย่างน้อย ${th(inactiveDays)} วัน`] : []),
    ].join(" · ");
  }
  const defs = await listSegmentFields({ ...ctx, actorUserId: null });
  // ค่าเงินในเงื่อนไขเก็บเป็นสตางค์ แต่ตัวเขียนประโยคต่อท้ายด้วย "บาท"
  const money = new Set(defs.filter((d) => d.kind === "money").map((d) => d.key));
  const definition = { groups: parseDefinition(a.definition).groups.map((g) => ({ conditions: g.conditions.map((c) => (money.has(c.field) && Number.isFinite(Number(c.value)) ? { ...c, value: baht(Number(c.value)) } : c)) })) };
  return clean(describeDefinition(defs, definition));
}

const UNKNOWN_TH = "ไม่ทราบกลุ่มเป้าหมาย — เปิดดูก่อนอนุมัติ";
const UNKNOWN = `⚠ ${UNKNOWN_TH}`;
const ALL = "⚠ จะส่งถึงสมาชิกทุกคน";
const WIDER = "⚠ กลุ่มเป้าหมายกว้างขึ้น";
const CHANGED = "⚠ กลุ่มเป้าหมายเปลี่ยน — ไม่ใช่กลุ่มเดิม";
const CHANGED_BLIND = "⚠ กลุ่มเป้าหมายเปลี่ยน — อ่านกลุ่มเดิมไม่ได้ จึงเทียบให้ไม่ได้";

type Scope = { tenantId: string; systemId: string };
const members = async (ctx: Scope, where: Prisma.CustomerWhereInput): Promise<number> => tenantDb(ctx).customer.count({ where });

/** คำเตือน: `pub` = ฉบับที่คืน AI ภายนอก (ไม่มีจำนวนคน — จำนวนนับทั้งระบบ) */
export type AudienceWarning = { text: string; pub: string };
export type AudienceCard = { text: string; warn: AudienceWarning[]; /** กลุ่มที่บันทึกไว้ + ลายนิ้วมือของเงื่อนไขที่การ์ดแสดง — ตอนลงมือต้องยังเป็นเงื่อนไขนี้ (`segmentUnchanged`) */ seen?: { segmentId: string; hash: string }; /** จำนวนคนที่ `text` บอก (คนที่ถูกจำกัดสาขาไม่เห็น) */ people?: number };

const segmentRow = (ctx: Scope, id: string) => tenantDb(ctx).memberSegment.findFirst({ where: { id }, select: { name: true, definition: true, scope: true, ownerUserId: true } });

/** เงื่อนไขของกลุ่มที่บันทึกไว้ยังตรงกับที่การ์ดแสดงไหม */
export async function segmentUnchanged(ctx: Scope, seen: { segmentId: string; hash: string }): Promise<boolean> {
  const seg = await segmentRow(ctx, seen.segmentId);
  try {
    return !!seg && audienceHash(frozenAudience({ definition: seg.definition })) === seen.hash;
  } catch {
    return false;
  }
}

export async function audienceCard({ create, input, stored, tenantId, systemId, viewers, clean }: Ask): Promise<AudienceCard> {
  const ctx = { tenantId, systemId };
  const change = audienceChange(input);
  const keep = !!change.keep && !create;
  const same = (text: string): AudienceWarning => ({ text, pub: text });
  // คนที่ถูกจำกัดสาขาไม่เห็นจำนวนของทั้งระบบ
  const numbers = viewers.length > 0 && !viewers.some((v) => isUnitScoped(v as MemberActor));
  if (keep && stored === undefined) return { text: UNKNOWN_TH, warn: [same(UNKNOWN)] };
  let next: unknown = stored, segmentId: string | null = null;
  if (!change.keep && change.segmentId !== undefined) {
    const seg = await segmentRow(ctx, change.segmentId);
    if (!seg || (seg.scope === "PRIVATE" && viewers.some((v) => v.userId !== seg.ownerUserId))) return { text: "ดูกลุ่มนี้ไม่ได้ — ไม่มีกลุ่มนี้ หรือเป็นกลุ่มส่วนตัวของคนอื่น", warn: [same(UNKNOWN)] };
    next = { name: seg.name, definition: seg.definition };
    segmentId = change.segmentId;
  } else if (!change.keep) next = { definition: change.definition };
  else if (create) next = { definition: { groups: [] } };

  try {
    const after = frozenAudience(next), where = await audienceWhere(ctx, after);
    const what = await describe(ctx, after, clean);
    const n = await members(ctx, where), total = await members(ctx, await audienceWhere(ctx, { name: null, definition: { groups: [] } }));
    // กลุ่มเดิมอ่านไม่ออก = ไม่มีตัวเทียบ
    const before = create || keep ? null : await (async () => { const a = frozenAudience(stored), w = await audienceWhere(ctx, a); return { hash: audienceHash(a), n: await members(ctx, w), both: await members(ctx, { AND: [where, w] }) }; })().catch(() => null);
    const how = keep ? "คงเดิม" : !before ? "" : n > before.n ? "กว้างขึ้น" : n < before.n ? "แคบลง" : before.hash === audienceHash(after) ? "คงเดิม" : "เปลี่ยน";
    const size = numbers ? ` · ตอนนี้ ${th(n)} คน${keep ? " (คงเดิม)" : before ? ` (เดิม ${th(before.n)} คน)` : ""}` : how ? ` · (${how})` : "";
    const text = `${!after.legacy && after.name ? `กลุ่ม "${clean(after.name)}": ` : ""}${what}${size}`;
    const warn = keep
      ? []
      : isEveryone(after) || (total > 0 && n === total)
        ? [same(ALL)]
        : create
          ? []
          : before && n > before.n
            ? [{ text: numbers ? `${WIDER} จาก ${th(before.n)} เป็น ${th(n)} คน` : WIDER, pub: WIDER }]
            : !before
              ? [same(CHANGED_BLIND)]
              : before.hash !== audienceHash(after) && (n === before.n || before.both < n) // แคบลงโดยไม่มีคนใหม่ = ไม่เตือน
                ? [same(CHANGED)]
                : [];
    return { text, warn, ...(numbers ? { people: n } : {}), ...(segmentId ? { seen: { segmentId, hash: audienceHash(after) } } : {}) };
  } catch (e) {
    if (e instanceof MemberInputError) return e.message === UNREADABLE_TH ? { text: UNREADABLE_TH, warn: [same("⚠ อ่านกลุ่มเป้าหมายไม่ออก — คำสั่งนี้จะไม่สำเร็จ ต้องส่งกลุ่มใหม่มาด้วย")] } : { text: `เงื่อนไขใช้ไม่ได้ — ${clean(e.message)}`, warn: [same("⚠ เงื่อนไขกลุ่มใช้ไม่ได้ — คำสั่งนี้จะไม่สำเร็จ")] };
    return { text: "ระบบอ่านกลุ่มเป้าหมายไม่ได้ — เปิดดูก่อนอนุมัติ", warn: [same(UNKNOWN)] };
  }
}

export type AudienceView = { kind: "everyone" | "definition" | "segment" | "legacy" | "unreadable"; definition?: unknown; summary_th: string };

/** กลุ่มที่จะใช้ส่งจริงของแคมเปญหนึ่งใบ (คำตอบของ `GET /campaigns/{id}`) — ไม่โยนเมื่อกลุ่มใช้ไม่ได้ */
export async function audienceView(ctx: Scope, segmentJson: unknown): Promise<AudienceView> {
  const frozen = (segmentJson ?? {}) as { definition?: unknown; segmentId?: unknown };
  const problem = await audienceProblem(ctx, segmentJson);
  const definition = frozen.definition !== undefined && frozen.definition !== null ? { definition: frozen.definition } : {};
  if (problem) return { kind: "unreadable", ...definition, summary_th: problem === UNREADABLE_TH ? problem : `กลุ่มเป้าหมายใช้ไม่ได้ — ${problem}` };
  const a = frozenAudience(segmentJson);
  const what = await describe(ctx, a, (v) => v);
  return { kind: isEveryone(a) ? "everyone" : a.legacy ? "legacy" : typeof frozen.segmentId === "string" && frozen.segmentId ? "segment" : "definition", ...definition, summary_th: !a.legacy && a.name ? `กลุ่ม "${a.name}": ${what}` : what };
}
