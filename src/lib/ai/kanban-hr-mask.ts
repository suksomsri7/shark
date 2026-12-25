// kanban-hr-mask.ts — บอร์ดงานกับข้อมูลงานบุคคล ในสายตาของแอปที่คนเชื่อมโดยไม่ได้ติ๊กงานบุคคล (HRAPI-FINAL-FIX · B1)
//
// ข้อมูล HR เข้ามาอยู่บนบอร์ดสองทาง:
//   1) ลิงก์ของการ์ด (`HR_LEAVE` = "ใบลาของ <ชื่อ>" + ช่วงวัน · `HR_EMPLOYEE` = ชื่อ ตำแหน่ง พ้นสภาพ)
//   2) การ์ดที่ระบบเปิดเองจากงานบุคคล — ชื่อการ์ดมีชื่อคน ประเภทการลา (ลาป่วย) วันที่ ครบทดลองงาน ออกจากงาน
//      (platform/kanban-bridges.ts `hrleave:` · platform/hr-lifecycle-bridges.ts `hrlife:` `hrtask:`)
//   3) การ์ดตามคำขออนุมัติ (`approval:<คำขอ>` — "คำขออนุมัติ: ใบลา" มอบให้ผู้ยื่น + ความเห็นผลอนุมัติ) เมื่อคำขอเป็นของงานบุคคล (HRAPI-INT-3 X1)
// แอปแบบนั้น: ไม่เห็นลิงก์ · การ์ดแบบ 2 หายจากรายการ · เปิดตรง ๆ = ปฏิเสธ · ชื่อการ์ดที่เซิร์ฟเวอร์เติมในสรุปข้อเสนอ = แทนด้วยคำกลาง
//   การ์ดที่คนเขียนเอง (แม้ผูกใบลาไว้) = ยังเห็นชื่อการ์ดตามสิทธิ์บอร์ด · คนในแอปและคีย์ API ไม่ผ่านไฟล์นี้ (kanban ตรวจสิทธิ์เดิม)
import { prisma } from "@/lib/core/db";
import { ENTITY_TYPES } from "@/lib/modules/approval/labels";
import { isHrApprovalEntity } from "@/lib/modules/hr/api/caller";
import { hrCardTitleKinds } from "@/lib/platform/hr-card-titles";

/** `approvals` = คำขออนุมัติของงานบุคคล (กติกาเดียวกับ approvals_pending: ไม่มีทั้งหัวข้อพนักงานและเวลา) */
export type HrOnBoardHide = { leave: boolean; people: boolean; approvals: boolean };
const APPROVAL = "approval:";
export const HR_CARD_HIDDEN_TH = "(การ์ดงานบุคคล — แอปนี้ไม่ได้รับอนุญาตให้เห็น)";
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
const CARD_ID_KEYS = ["cardId", "id"] as const;

/**
 * รหัสในช่องรหัสของผล (การ์ด · ปลายทางของลิงก์)
 * 🔴 H1: ห้ามหาการ์ดด้วยชื่อหรือข้อความอื่นในผล — ข้อความเป็นของที่ผู้เรียกพิมพ์เองได้ ⇒ เดาชื่อถูกแล้วถูกปิด = ยืนยันว่าใครลาวันไหน
 */
function idsOf(v: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(v)) for (const x of v) idsOf(x, out);
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) if (typeof x === "string") { if (k === "id" || k === "cardId" || k === "linkId") out.add(x); } else idsOf(x, out);
  return out;
}

/** `copied` = ใบที่เซิร์ฟเวอร์สร้างจากเทมเพลต/กฎอัตโนมัติ (ชื่ออาจถูกคัดมาจากใบอื่น) */
type Origin = { id: string; title: string; sourceKey: string | null; copied: boolean; from: string[] };
/**
 * การ์ดตามรหัส + ใบที่มันแตกออกมา: ต้นฉบับของใบสะท้อน · แม่ของงานประจำ · ใบที่ถูกทำสำเนา · ใบที่ใช้บันทึกเทมเพลต · ใบที่กฎอัตโนมัติคัดชื่อมา
 *   (ชื่อเดิมติดมาแต่ `sourceKey` ไม่ติดมา) · เทมเพลตการ์ดรุ่นที่ใบใหม่ยังไม่จดต้นทาง = หาด้วยชื่อเทมเพลต
 */
async function originsOf(tenantId: string, ids: string[]): Promise<Origin[]> {
  const rows = await prisma.kanbanCard.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, title: true, sourceKey: true, mirrorOfId: true, recurrenceParentId: true, sourceType: true, sourceId: true } });
  if (!rows.length) return [];
  const born = await prisma.kanbanActivity.findMany({ where: { tenantId, cardId: { in: rows.map((r) => r.id) }, type: "CARD_CREATED" }, select: { cardId: true, data: true } });
  const templateIds = rows.flatMap((r) => (r.sourceType === "TEMPLATE" && r.sourceId ? [r.sourceId] : []));
  const templates = templateIds.length ? await prisma.kanbanCardTemplate.findMany({ where: { tenantId, id: { in: templateIds } }, select: { id: true, name: true, boardId: true } }) : [];
  const saved = templates.length ? await prisma.kanbanActivity.findMany({ where: { tenantId, type: "BOARD_UPDATED", cardId: { not: null }, OR: templates.map((t) => ({ boardId: t.boardId, data: { path: ["cardTemplateCreated"], equals: t.name } })) }, select: { boardId: true, cardId: true, data: true } }) : [];
  const text = (d: unknown, k: string): string | null => (isObj(d) && typeof d[k] === "string" ? (d[k] as string) : null);
  return rows.map((r) => {
    const t = r.sourceType === "TEMPLATE" ? templates.find((x) => x.id === r.sourceId) : undefined;
    return {
      id: r.id, title: r.title, sourceKey: r.sourceKey, copied: r.sourceKey === null && (r.sourceType === "TEMPLATE" || r.sourceType === "AUTOMATION"),
      from: [r.mirrorOfId, r.recurrenceParentId, ...born.filter((a) => a.cardId === r.id).flatMap((a) => [text(a.data, "duplicatedFromCardId"), text(a.data, "copiedFromCardId")]), ...(t ? saved.filter((a) => a.boardId === t.boardId && text(a.data, "cardTemplateCreated") === t.name).map((a) => a.cardId) : [])].filter((x): x is string => !!x),
    };
  });
}

/** `titles` = ชื่อของการ์ดงานบุคคลตามรหัส · `requests` = คำขออนุมัติของงานบุคคลที่ผลเอ่ยถึง (การ์ดที่คนผูกลิงก์คำขอเอง) */
export type HrCards = { ids: ReadonlySet<string>; titles: ReadonlyMap<string, string>; requests: ReadonlySet<string> };
const MAX_DEPTH = 20;
/** ส่วนหลัง "คำขออนุมัติ: " เป็นชนิดของงานบุคคลไหม (ป้ายไทย หรือรหัสชนิดที่ยังไม่มีป้าย) */
const HR_ENTITY_LABELS = ENTITY_TYPES.filter((e) => isHrApprovalEntity(e.value)).map((e) => e.label);
const isHrEntityText = (s: string): boolean => HR_ENTITY_LABELS.some((l) => s.startsWith(l)) || isHrApprovalEntity(s);
/** การ์ดที่ระบบเปิดจากงานบุคคล และใบที่แตกออกจากมัน ในบรรดารหัสที่ `values` มี */
export async function hrCardsIn(tenantId: string, hide: HrOnBoardHide, values: unknown): Promise<HrCards> {
  const asked = [...idsOf(values)];
  if (!asked.length || (!hide.leave && !hide.people && !hide.approvals)) return { ids: new Set(), titles: new Map(), requests: new Set() };
  const cards = new Map<string, Origin>();
  let next = asked;
  for (let depth = 0; next.length && depth <= MAX_DEPTH; depth++) {
    const got = await originsOf(tenantId, next);
    for (const c of got) cards.set(c.id, c);
    next = [...new Set(got.flatMap((c) => c.from))].filter((id) => !cards.has(id));
  }
  const src = [...(hide.leave ? ["hrleave:"] : []), ...(hide.people ? ["hrlife:", "hrtask:"] : [])];
  const reqOf = (k: string | null): string | null => (hide.approvals && k?.startsWith(APPROVAL) ? k.slice(APPROVAL.length) : null);
  const reqs = hide.approvals ? [...new Set([...[...cards.values()].flatMap((c) => reqOf(c.sourceKey) ?? []), ...asked])] : [];
  const kinds = new Map((reqs.length ? await prisma.approvalRequest.findMany({ where: { tenantId, id: { in: reqs } }, select: { id: true, entityType: true } }) : []).map((r) => [r.id, r.entityType]));
  // ใบที่เซิร์ฟเวอร์คัดชื่อมาโดยไม่เหลือรหัสต้นทาง (เกิดก่อนมีการจด): ดูแต่รูปแบบของชื่อ ไม่ถามว่ามีใบลาจริงไหม ⇒ เดาถูกหรือผิดถูกตัดเหมือนกัน
  const looksHr = (title: string): boolean => { const k = hrCardTitleKinds(title, isHrEntityText); return (hide.leave && k.leave) || (hide.people && k.people) || (hide.approvals && k.approvals); };
  // คำขอที่หาไม่เจอแล้ว = ไม่รู้ชนิด ⇒ ซ่อน
  const own = (c: Origin): boolean => { const q = reqOf(c.sourceKey); if (q !== null) return isHrApprovalEntity(kinds.get(q) ?? "Hr"); return src.some((p) => c.sourceKey?.startsWith(p)) || (c.copied && looksHr(c.title)); };
  // ไล่ต้นทางไม่สุด (`next` ที่เหลือ) = ไม่รู้ที่มา ⇒ ซ่อน
  const hr = new Set([...[...cards.values()].filter(own).map((c) => c.id), ...next]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of cards.values()) if (!hr.has(c.id) && c.from.some((id) => hr.has(id))) { hr.add(c.id); grew = true; }
  }
  return { ids: hr, titles: new Map([...hr].flatMap((id) => { const c = cards.get(id); return c ? [[id, c.title] as const] : []; })), requests: new Set([...kinds].filter(([, t]) => isHrApprovalEntity(t)).map(([id]) => id)) };
}

/**
 * สรุปข้อเสนอที่ชี้การ์ดงานบุคคล → ปิดเฉพาะชื่อที่เซิร์ฟเวอร์เติมจากรหัส (`การ์ด "#12 <ชื่อ>"` ตัวแรก — `summarize` ใน kanban-ops.ts)
 *   ที่เหลือคือข้อความที่ผู้เรียกพิมพ์มาเอง — คืนตามเดิมเสมอ แม้ตรงกับชื่อการ์ด (ปิด = บอกว่าเดาถูก)
 *   หาตำแหน่งชื่อไม่เจอ (ชื่อเปลี่ยนระหว่างนั้น · รูปสรุปเปลี่ยน) = คืนคำกลางทั้งก้อน
 */
export async function hideHrTarget(tenantId: string, hide: HrOnBoardHide, summary: string, payload: Obj): Promise<string> {
  const id = isObj(payload.params) ? payload.params.id : null;
  const title = typeof id === "string" ? (await hrCardsIn(tenantId, hide, { id })).titles.get(id) : undefined;
  if (title === undefined) return summary;
  const head = /^[^"]*การ์ด "(?:#\d+ )?/.exec(summary)?.[0];
  if (!head || !summary.startsWith(title, head.length)) return HR_CARD_HIDDEN_TH;
  return head + HR_CARD_HIDDEN_TH + summary.slice(head.length + title.length);
}

/**
 * ตัดการ์ด/ลิงก์งานบุคคลออกจากผลของเครื่องมือบอร์ดงาน (แถวต้องมี `id`/`cardId` — แถวที่ไม่มีรหัสให้ผู้เรียกตัดก่อน) — null = ผลทั้งก้อนคือการ์ดงานบุคคลใบนั้นเอง (ผู้เรียกปฏิเสธ)
 *   `total` = ตัดออกเสมอ: จำนวนที่ค้นเจอบอกได้ว่ามีใบลาของใคร แม้ไม่ส่งการ์ด
 */
export function withoutHrCards(value: unknown, hide: HrOnBoardHide, cards: HrCards): unknown {
  const hidden = (o: Obj): boolean => CARD_ID_KEYS.some((k) => typeof o[k] === "string" && cards.ids.has(o[k] as string));
  const link = (o: Obj): boolean => (hide.leave && (o.linkType ?? o.type) === "HR_LEAVE") || (hide.people && (o.linkType ?? o.type) === "HR_EMPLOYEE") || (hide.approvals && (o.linkType ?? o.type) === "APPROVAL_REQUEST" && (typeof o.linkId !== "string" || cards.requests.has(o.linkId)));
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.filter((x) => !(isObj(x) && (hidden(x) || link(x)))).map(walk);
    if (!isObj(v)) return v;
    return Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== "total" && !(isObj(x) && hidden(x))).map(([k, x]) => [k, walk(x)]));
  };
  return isObj(value) && hidden(value) ? null : walk(value);
}
