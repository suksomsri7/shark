// คำตอบของประตูแอป (/api/mobile/v1/crm) → ข้อมูลของจอ — 🔴 ที่เดียวที่รู้รูปคำตอบของเซิร์ฟเวอร์ (สัญญา: C2a-notes.md · ยังรอผู้ตรวจอิสระ อาจขยับ)
import type { Board } from "./dealsStore";
import type { Deal, Task } from "./dealStore";
import type { DealCard, Stage, StageKind } from "./model";

type ApiStage = { id: string; name: string; kind: StageKind };
type ApiCard = { id: string; title: string; companyName: string | null; contactName: string | null; valueSatang: number; ownerName: string | null; stale?: boolean; stalledAt: string | null; nextActivityAt: string | null; kind: StageKind };
export type ApiBoard = { pipeline: { id: string }; columns: { stageId: string; name: string; kind: StageKind; count: number; sumSatang: number; cards: ApiCard[] }[] };

const joined = (...x: (string | null | undefined)[]) => x.filter((s): s is string => !!s?.trim()).join(" · ");

const cardOf = (k: ApiCard): DealCard => ({
  id: k.id,
  title: k.title,
  who: joined(k.companyName, k.contactName),
  valueSatang: k.valueSatang,
  owner: k.ownerName,
  stalledAt: k.stalledAt,
  nextAt: k.nextActivityAt,
  kind: k.kind,
});
export const boardOf = (b: ApiBoard): Board => ({
  pipelineId: b.pipeline.id,
  cols: b.columns.map((x) => ({ id: x.stageId, name: x.name, kind: x.kind, count: x.count, sumSatang: x.sumSatang, cards: x.cards.map(cardOf) })),
});

const stageOf = (s: ApiStage): Stage => ({ id: s.id, name: s.name, kind: s.kind });
export type ApiDeal = {
  deal: { id: string; title: string; valueSatang: number; stageId: string; expectedCloseAt: string | null; nextStep: string | null };
  stages: ApiStage[];
  lines: unknown[];
  timeline: { kind?: string }[];
  company: { name: string } | null;
  contact: { id: string; name: string };
  owner: { name: string } | null;
  lostReason: { label: string } | null;
};
/** เซิร์ฟเวอร์ใส่กิจกรรมในไทม์ไลน์แค่ 30 รายการล่าสุด ⇒ ถึงเพดาน = มี + ต่อท้าย */
const TIMELINE_ACTS = 30;
const movesOf = (x: ApiDeal["timeline"]) => `${x.length}${x.filter((i) => i.kind === "ACTIVITY").length >= TIMELINE_ACTS ? "+" : ""}`;

export const dealOf = (d: ApiDeal): Deal => ({
  id: d.deal.id,
  title: d.deal.title,
  valueSatang: d.deal.valueSatang,
  stageId: d.deal.stageId,
  stages: d.stages.map(stageOf),
  contact: { id: d.contact.id, name: d.contact.name },
  company: d.company?.name ?? null,
  nextStep: d.deal.nextStep,
  closeAt: d.deal.expectedCloseAt,
  owner: d.owner?.name ?? null,
  lines: d.lines?.length ?? 0,
  moves: movesOf(d.timeline ?? []),
  lostReason: d.lostReason?.label ?? null,
});

export type ApiActivity = { id: string; type: string; title: string; dueAt: string | null; startAt: string | null; doneAt: string | null };
/** งานที่ต้องทำ = ชนิดงาน หรือมีกำหนดเวลา (อีเมล/แชทที่ระบบเก็บไว้เฉย ๆ ไม่ใช่งาน) */
export const tasksOf = (items: ApiActivity[]): Task[] =>
  items.filter((x) => !x.doneAt && x.type !== "NOTE" && (x.type === "TASK" || !!x.dueAt || !!x.startAt)).map((x) => ({ id: x.id, title: x.title, at: x.dueAt ?? x.startAt }));

export type StageField = { key: string; label: string; type: string | null; choices: { value: string; label: string }[]; fillable: boolean };
export type LostReason = { id: string; label: string };

/** ช่องที่ขั้นยังขาด · [] = อ่านรายชื่อไม่ออก ⇒ จอแสดงข้อความของเซิร์ฟเวอร์แทนการเปิดแผ่น — TODO(ฐาน): ตอนนี้ซองของ 409 ไม่มี `details` จึงแยกจาก hint "missing: a, b" */
export function missingOf(e: unknown): string[] {
  const hint = typeof e === "object" && e !== null ? (e as { hint?: unknown }).hint : null;
  const m = typeof hint === "string" ? /^missing:\s*(.+)$/.exec(hint.trim()) : null;
  return m ? m[1]!.split(",").map((x) => x.trim()).filter(Boolean) : [];
}

/** เบอร์ที่โทรได้จริง — เบอร์ที่เซิร์ฟเวอร์ปิดตามสิทธิ์ ("xxxxxxx123") = null */
export function dialable(phone: unknown): string | null {
  if (typeof phone !== "string" || !/^[+\d][\d\s().-]*$/.test(phone.trim())) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 3 ? digits : null;
}

/** ลูกค้าในผลค้น */
export type Found = { id: string; name: string; company: string | null };
export type ApiFound = { id: string; name: string; companyName: string | null };
export const foundOf = (x: ApiFound): Found => ({ id: x.id, name: x.name, company: x.companyName });

/** สายงานขายที่ดีลใหม่จะลง + ขั้นแรกที่เปิดอยู่ */
export type ApiPipeline = { id: string; isDefault: boolean; archivedAt: string | null; stages: (ApiStage & { sortOrder: number })[] };
export function startOf(list: ApiPipeline[], wanted: string | null): { pipelineId: string; stage: string } | null {
  const live = list.filter((p) => !p.archivedAt);
  const p = live.find((x) => x.id === wanted) ?? live.find((x) => x.isDefault) ?? live[0];
  const stage = p ? [...p.stages].sort((a, b) => a.sortOrder - b.sortOrder).find((s) => s.kind === "OPEN") : null;
  return p && stage ? { pipelineId: p.id, stage: stage.name } : null;
}

/** ชื่อระบบบนหัวจอ: ชื่อที่ร้านตั้ง · ไม่ได้ตั้ง (ว่าง หรือเป็นป้ายจากทะเบียนระบบ) = "CRM" (มติเจ้าของ 25 ธ.ค.) */
export function systemTitle(label: string | null | undefined): string {
  const s = label?.trim() ?? "";
  return !s || s === "CRM (ลูกค้า/ดีล)" ? "CRM" : s;
}
