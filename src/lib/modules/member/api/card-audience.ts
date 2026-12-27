// card-audience.ts — บรรทัด "กลุ่มเป้าหมาย" ของการ์ดยืนยันแคมเปญ + คำเตือนเมื่อกลุ่มกว้างขึ้น
//   🔴 แสดงจากสิ่งที่จะถูกบันทึกจริง (`audienceChange` ตัวเดียวกับช่องเสียบ API) ไม่ใช่จากค่าที่ผู้เรียกส่ง · นับด้วยเงื่อนไขเดียวกับตัวส่ง
import { tenantDb } from "@/lib/core/db";
import { MemberInputError } from "../errors";
import { listSegmentFields } from "../segments";
import { describeDefinition, parseDefinition } from "../segments-shared";
import { audienceChange, audienceWhere, frozenAudience, isEveryone, type FrozenAudience } from "./campaign-audience";

type Ask = {
  create: boolean;
  input: Record<string, unknown>;
  /** `segmentJson` ของแคมเปญที่กำลังแก้ */
  stored: unknown;
  tenantId: string;
  systemId: string;
  /** คนที่จะเห็นการ์ด — กลุ่มส่วนตัวของคนอื่น = ไม่บอกเงื่อนไข */
  viewers: readonly { userId?: string | null }[];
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

const UNKNOWN = "⚠ ไม่ทราบกลุ่มเป้าหมาย — เปิดดูก่อนอนุมัติ";

/** ตอนบันทึก กลุ่มที่นิยามเสียถูกอ่านเป็น "ทุกคน" (`segments.ts` `safeDefinition`) — การ์ดต้องบอกตามนั้น */
const readable = (raw: unknown): unknown => { try { return parseDefinition(raw); } catch { return { groups: [] }; } };

const count = async (ctx: { tenantId: string; systemId: string }, a: FrozenAudience): Promise<number> => tenantDb(ctx).customer.count({ where: await audienceWhere(ctx, a) });

export async function audienceCard({ create, input, stored, tenantId, systemId, viewers, clean }: Ask): Promise<{ text: string; warn: string[] }> {
  const ctx = { tenantId, systemId };
  const change = audienceChange(input);
  const keep = !!change.keep && !create;
  let next: unknown = stored;
  if (!change.keep && change.segmentId !== undefined) {
    const seg = await tenantDb(ctx).memberSegment.findFirst({ where: { id: change.segmentId }, select: { name: true, definition: true, scope: true, ownerUserId: true } });
    if (!seg || (seg.scope === "PRIVATE" && viewers.some((v) => v.userId !== seg.ownerUserId))) return { text: "ดูกลุ่มนี้ไม่ได้ — ไม่มีกลุ่มนี้ หรือเป็นกลุ่มส่วนตัวของคนอื่น", warn: [UNKNOWN] };
    next = { name: seg.name, definition: readable(seg.definition) };
  } else if (!change.keep) next = { definition: change.definition };
  else if (create) next = { definition: { groups: [] } };

  try {
    const after = frozenAudience(next);
    const what = await describe(ctx, after, clean);
    const n = await count(ctx, after);
    const before = create || keep ? null : await (async () => count(ctx, frozenAudience(stored)))().catch(() => null); // กลุ่มเดิมอ่านไม่ออก = ไม่มีตัวเทียบ
    const text = `${!after.legacy && after.name ? `กลุ่ม "${clean(after.name)}": ` : ""}${what} · ตอนนี้ ${th(n)} คน${keep ? " (คงเดิม)" : before !== null ? ` (เดิม ${th(before)} คน)` : ""}`;
    const warn = keep ? [] : isEveryone(after) ? ["⚠ จะส่งถึงสมาชิกทุกคน"] : before !== null && n > before ? [`⚠ กลุ่มเป้าหมายกว้างขึ้น จาก ${th(before)} เป็น ${th(n)} คน`] : [];
    return { text, warn };
  } catch (e) {
    if (e instanceof MemberInputError) return { text: `เงื่อนไขใช้ไม่ได้ — ${clean(e.message)}`, warn: ["⚠ เงื่อนไขกลุ่มใช้ไม่ได้ — แคมเปญนี้จะส่งไม่ได้"] };
    return { text: "ระบบอ่านกลุ่มเป้าหมายไม่ได้ — เปิดดูก่อนอนุมัติ", warn: [UNKNOWN] };
  }
}
