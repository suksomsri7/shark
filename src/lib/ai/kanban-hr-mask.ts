// kanban-hr-mask.ts — บอร์ดงานกับข้อมูลงานบุคคล ในสายตาของแอปที่คนเชื่อมโดยไม่ได้ติ๊กงานบุคคล (HRAPI-FINAL-FIX · B1)
//
// ข้อมูล HR เข้ามาอยู่บนบอร์ดสองทาง:
//   1) ลิงก์ของการ์ด (`HR_LEAVE` = "ใบลาของ <ชื่อ>" + ช่วงวัน · `HR_EMPLOYEE` = ชื่อ ตำแหน่ง พ้นสภาพ)
//   2) การ์ดที่ระบบเปิดเองจากงานบุคคล — ชื่อการ์ดมีชื่อคน ประเภทการลา (ลาป่วย) วันที่ ครบทดลองงาน ออกจากงาน
//      (platform/kanban-bridges.ts `hrleave:` · platform/hr-lifecycle-bridges.ts `hrlife:` `hrtask:`)
//   3) การ์ดตามคำขออนุมัติ (`approval:<คำขอ>` — "คำขออนุมัติ: ใบลา" มอบให้ผู้ยื่น + ความเห็นผลอนุมัติ) เมื่อคำขอเป็นของงานบุคคล (HRAPI-INT-3 X1)
// แอปแบบนั้น: ไม่เห็นลิงก์ · การ์ดแบบ 2 หายจากรายการ · เปิดตรง ๆ = ปฏิเสธ · ชื่อการ์ดที่ยังโผล่ในข้อความอื่น = แทนด้วยคำกลาง
//   การ์ดที่คนเขียนเอง (แม้ผูกใบลาไว้) = ยังเห็นชื่อการ์ดตามสิทธิ์บอร์ด · คนในแอปและคีย์ API ไม่ผ่านไฟล์นี้ (kanban ตรวจสิทธิ์เดิม)
import { prisma } from "@/lib/core/db";
import { likeStartsWith } from "@/lib/core/ci-equals";
import { isHrApprovalEntity } from "@/lib/modules/hr/api/caller";

/** `approvals` = คำขออนุมัติของงานบุคคล (กติกาเดียวกับ approvals_pending: ไม่มีทั้งหัวข้อพนักงานและเวลา) */
export type HrOnBoardHide = { leave: boolean; people: boolean; approvals: boolean };
const APPROVAL = "approval:";
export const HR_CARD_HIDDEN_TH = "(การ์ดงานบุคคล — แอปนี้ไม่ได้รับอนุญาตให้เห็น)";
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
const CARD_ID_KEYS = ["cardId", "id"] as const;

/** ข้อความทุกตัวในผล (รหัสการ์ด · ชื่อการ์ด) — ใช้หาการ์ดงานบุคคลที่ติดมา */
function stringsOf(v: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof v === "string") out.add(v);
  else if (Array.isArray(v)) for (const x of v) stringsOf(x, out);
  else if (isObj(v)) for (const x of Object.values(v)) stringsOf(x, out);
  return out;
}

/** `requests` = คำขออนุมัติของงานบุคคลที่ผลเอ่ยถึง (การ์ดที่คนผูกลิงก์คำขอเอง) */
export type HrCards = { ids: ReadonlySet<string>; titles: readonly string[]; requests: ReadonlySet<string> };
/** การ์ดที่ระบบเปิดจากงานบุคคล ในบรรดาที่ `values` เอ่ยถึง (รหัสหรือชื่อ) */
export async function hrCardsIn(tenantId: string, hide: HrOnBoardHide, values: unknown): Promise<HrCards> {
  const strings = [...stringsOf(values)].filter((s) => s.length > 0 && s.length <= 300);
  if (!strings.length || (!hide.leave && !hide.people && !hide.approvals)) return { ids: new Set(), titles: [], requests: new Set() };
  const src = [...(hide.leave ? ["hrleave:"] : []), ...(hide.people ? ["hrlife:", "hrtask:"] : []), ...(hide.approvals ? [APPROVAL] : [])];
  const found = await prisma.kanbanCard.findMany({
    where: { tenantId, AND: [{ OR: src.map((p) => ({ sourceKey: likeStartsWith(p) })) }, { OR: [{ id: { in: strings } }, { title: { in: strings } }] }] },
    select: { id: true, title: true, sourceKey: true },
  });
  const reqOf = (k: string | null): string | null => (k?.startsWith(APPROVAL) ? k.slice(APPROVAL.length) : null);
  const reqs = [...new Set([...found.flatMap((r) => reqOf(r.sourceKey) ?? []), ...(hide.approvals ? strings : [])])];
  const kinds = new Map((reqs.length ? await prisma.approvalRequest.findMany({ where: { tenantId, id: { in: reqs } }, select: { id: true, entityType: true } }) : []).map((r) => [r.id, r.entityType]));
  // คำขอที่หาไม่เจอแล้ว = ไม่รู้ชนิด ⇒ ซ่อน
  const rows = found.filter((r) => { const q = reqOf(r.sourceKey); return q === null || isHrApprovalEntity(kinds.get(q) ?? "Hr"); });
  return { ids: new Set(rows.map((r) => r.id)), titles: [...new Set(rows.map((r) => r.title))].sort((a, b) => b.length - a.length), requests: new Set([...kinds].filter(([, t]) => isHrApprovalEntity(t)).map(([id]) => id)) };
}

/** ชื่อการ์ดงานบุคคลในข้อความ → คำกลาง */
export const hideHrTitles = (s: string, cards: HrCards): string => cards.titles.reduce((t, title) => (title ? t.split(title).join(HR_CARD_HIDDEN_TH) : t), s);

/**
 * ตัดการ์ด/ลิงก์งานบุคคลออกจากผลของเครื่องมือบอร์ดงาน — null = ผลทั้งก้อนคือการ์ดงานบุคคลใบนั้นเอง (ผู้เรียกปฏิเสธ)
 *   `total` = ตัดออกเสมอ: จำนวนที่ค้นเจอบอกได้ว่ามีใบลาของใคร แม้ไม่ส่งการ์ด
 */
export function withoutHrCards(value: unknown, hide: HrOnBoardHide, cards: HrCards): unknown {
  const hidden = (o: Obj): boolean => CARD_ID_KEYS.some((k) => typeof o[k] === "string" && cards.ids.has(o[k] as string)) || [o.title, o["งาน"]].some((t) => typeof t === "string" && cards.titles.includes(t));
  const link = (o: Obj): boolean => (hide.leave && (o.linkType ?? o.type) === "HR_LEAVE") || (hide.people && (o.linkType ?? o.type) === "HR_EMPLOYEE") || (hide.approvals && (o.linkType ?? o.type) === "APPROVAL_REQUEST" && (typeof o.linkId !== "string" || cards.requests.has(o.linkId)));
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return hideHrTitles(v, cards);
    if (Array.isArray(v)) return v.filter((x) => !(isObj(x) && (hidden(x) || link(x)))).map(walk);
    if (!isObj(v)) return v;
    return Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== "total" && !(isObj(x) && hidden(x))).map(([k, x]) => [k, walk(x)]));
  };
  return isObj(value) && hidden(value) ? null : walk(value);
}
