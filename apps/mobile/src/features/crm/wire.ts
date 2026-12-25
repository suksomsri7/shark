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

// ───────────────────────── C4: วันนี้ · ลูกค้า · บริษัท · สาย ─────────────────────────
// 🔴 รูปคำตอบอ่านจากโค้ดเซิร์ฟเวอร์ (ops/contacts.ts · ops/companies.ts · ops/activities.ts · ops/native-records.ts · contacts-shared.ts · companies-shared.ts)

export type Owner = { id: string; name: string; me: boolean };

export type LeadStatus = "NEW" | "CONTACTED" | "QUALIFIED" | "UNQUALIFIED" | "NURTURE";
export const LEADS: readonly LeadStatus[] = ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "NURTURE"];

/** op activities.list (งานค้าง · ของฉัน) — แถวที่ผูกกับผู้ติดต่อ/ดีล */
export type ApiTodayActivity = ApiActivity & { contactId: string | null; contactName: string | null; companyName: string | null; dealId: string | null; dealTitle: string | null };
export type TodayTask = { id: string; title: string; at: string | null; contactId: string | null; contactName: string | null; companyName: string | null; dealId: string | null; dealTitle: string | null };
export const todayOf = (items: ApiTodayActivity[]): TodayTask[] =>
  items
    .filter((x) => !x.doneAt && x.type !== "NOTE")
    .map((x) => ({ id: x.id, title: x.title, at: x.dueAt ?? x.startAt, contactId: x.contactId ?? null, contactName: x.contactName ?? null, companyName: x.companyName ?? null, dealId: x.dealId ?? null, dealTitle: x.dealTitle ?? null }));

/** ลูกค้าหนึ่งคนในรายการ (op contacts.list / contacts.search) */
export type ApiPerson = {
  id: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
  jobTitle?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  leadStatus?: LeadStatus | null;
  ownerUserId?: string | null;
  ownerName?: string | null;
  tags?: string[] | null;
  sourceKind?: string | null;
  archivedAt?: string | null;
  createdAt?: string | null;
  marketingOptOut?: boolean;
  trackingOptOut?: boolean;
};
export type Person = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  /** ตัวเลขที่โทรได้ · null = ไม่มี หรือถูกปิดตามสิทธิ์ */
  phone: string | null;
  phoneHidden: boolean;
  /** ที่แสดงตามที่คำตอบให้ (ถูกปิด = รูปที่ปิดแล้วจากเซิร์ฟเวอร์) */
  phoneText: string | null;
  email: string | null;
  emailHidden: boolean;
  lead: LeadStatus;
  source: string | null;
  ownerId: string | null;
  ownerName: string | null;
  tags: string[];
  archived: boolean;
  jobTitle: string | null;
  createdAt: string | null;
};
const blank = (x: string | null | undefined): string | null => (x && x.trim() ? x.trim() : null);
export const personOf = (x: ApiPerson): Person => {
  const phone = blank(x.phone);
  const email = blank(x.email);
  const tel = dialable(phone);
  return {
    id: x.id,
    name: x.name,
    firstName: blank(x.firstName),
    lastName: blank(x.lastName),
    company: blank(x.companyName),
    phone: tel,
    phoneHidden: !!phone && !tel,
    phoneText: phone,
    email,
    emailHidden: !!email && email.includes("***@"),
    lead: x.leadStatus ?? "NEW",
    source: x.sourceKind ?? null,
    ownerId: x.ownerUserId ?? null,
    ownerName: blank(x.ownerName),
    tags: x.tags ?? [],
    archived: !!x.archivedAt,
    jobTitle: blank(x.jobTitle),
    createdAt: x.createdAt ?? null,
  };
};
export type ApiPeople = { items: ApiPerson[]; nextCursor: string | null };

/** บริษัทในรายการ (op companies.list) — 🔴 openDealCount ในรายการเป็นตัวเลขแคชของเซิร์ฟเวอร์ (หน้ารายตัวใช้ kpis) */
export type ApiFirm = { id: string; name: string; industry?: string | null; openDealCount?: number; archivedAt?: string | null; ownerUserId?: string | null };
export type Firm = { id: string; name: string; industry: string | null; openDeals: number; archived: boolean; ownerId: string | null };
export const firmOf = (x: ApiFirm): Firm => ({ id: x.id, name: x.name, industry: blank(x.industry), openDeals: x.openDealCount ?? 0, archived: !!x.archivedAt, ownerId: x.ownerUserId ?? null });
export type ApiFirms = { items: ApiFirm[]; total: number; nextCursor: string | null };

export type DealRow = { id: string; title: string; stage: string; kind: StageKind; valueSatang: number };
export type ConsentChannel = { channel: string; label: string; granted: boolean | null };

export type ApiContact360 = {
  contact: ApiPerson;
  owner: { id: string; name: string } | null;
  company: { id: string; name: string } | null;
  deals: { id: string; title: string; stageName: string; kind: StageKind; valueSatang: number }[];
  timeline: unknown[];
  consent: { memberLinked: boolean; optOut: boolean; trackingOptOut: boolean; channels: { channel: string; label: string; granted: boolean | null }[] };
};
export type ContactFull = Person & {
  companyId: string | null;
  deals: DealRow[];
  moves: number;
  optOut: boolean;
  trackingOptOut: boolean;
  memberLinked: boolean;
  channels: ConsentChannel[];
  /** เปิดอยู่ ⇒ ผู้ดูแลที่แสดง */
  owner: string | null;
};
export const contactOf = (d: ApiContact360): ContactFull => {
  const p = personOf(d.contact);
  return {
    ...p,
    companyId: d.company?.id ?? d.contact.companyId ?? null,
    company: d.company?.name ?? p.company,
    ownerId: d.owner?.id ?? p.ownerId,
    owner: d.owner?.name ?? p.ownerName,
    deals: d.deals.map((x) => ({ id: x.id, title: x.title, stage: x.stageName, kind: x.kind, valueSatang: x.valueSatang })),
    moves: d.timeline?.length ?? 0,
    optOut: !!d.contact.marketingOptOut,
    trackingOptOut: !!d.contact.trackingOptOut,
    memberLinked: !!d.consent?.memberLinked,
    channels: (d.consent?.channels ?? []).map((x) => ({ channel: x.channel, label: x.label, granted: x.granted })),
  };
};
export type ContactFetch = { contact: ContactFull; tasks: Task[] | null };

export type ApiCompany360 = {
  company: { id: string; name: string; industry?: string | null; archivedAt?: string | null; ownerUserId?: string | null; phone?: string | null; email?: string | null };
  owner: { id: string; name: string } | null;
  kpis: { openDealCount: number; wonDealCount: number; wonValueSatang: number; outstandingSatang: number };
  contacts: { contactId: string; name: string; roleLabel: string; jobTitle: string | null; isPrimary: boolean; channel: "LINE" | "EMAIL" | "PHONE" | null }[];
  deals: { id: string; title: string; stageName: string; kind: StageKind; valueSatang: number }[];
  documents: unknown[];
  timeline: unknown[];
  accountLinked: boolean;
};
export type CompanyFull = {
  id: string;
  name: string;
  industry: string | null;
  phoneText: string | null;
  emailText: string | null;
  archived: boolean;
  ownerId: string | null;
  owner: string | null;
  openDeals: number;
  wonValueSatang: number;
  outstandingSatang: number;
  accountLinked: boolean;
  people: { id: string; name: string; role: string; main: boolean; canCall: boolean }[];
  deals: DealRow[];
  docs: number;
  moves: number;
};
export const companyOf = (d: ApiCompany360): CompanyFull => ({
  id: d.company.id,
  name: d.company.name,
  industry: blank(d.company.industry),
  phoneText: blank(d.company.phone),
  emailText: blank(d.company.email),
  archived: !!d.company.archivedAt,
  ownerId: d.owner?.id ?? d.company.ownerUserId ?? null,
  owner: d.owner?.name ?? null,
  openDeals: d.kpis.openDealCount,
  wonValueSatang: d.kpis.wonValueSatang,
  outstandingSatang: d.kpis.outstandingSatang,
  accountLinked: !!d.accountLinked,
  people: d.contacts.map((x) => ({ id: x.contactId, name: x.name, role: [x.jobTitle ?? x.roleLabel].filter(Boolean).join(""), main: x.isPrimary, canCall: x.channel === "PHONE" })),
  deals: d.deals.map((x) => ({ id: x.id, title: x.title, stage: x.stageName, kind: x.kind, valueSatang: x.valueSatang })),
  docs: d.documents?.length ?? 0,
  moves: d.timeline?.length ?? 0,
});

/** op contacts.create — created:false = มีคนนี้อยู่แล้ว (เบอร์/อีเมลตรง) · `duplicates` = เจอเพราะอะไร · `contact` = คนเดิม */
export type ApiCreated = { contactId: string; created: boolean; contact: ApiPerson; duplicates: { contactId: string; reason: "PHONE" | "EMAIL" }[] };
export type Created = { id: string; created: boolean; existing: Person | null; reason: "PHONE" | "EMAIL" | null };
export const createdOf = (r: ApiCreated): Created => ({ id: r.contactId, created: r.created, existing: r.created ? null : personOf(r.contact), reason: r.duplicates?.[0]?.reason ?? null });

/** op activities.calls.prompt */
export type CallPrompt = { contact: { id: string; name: string }; deal: { id: string; title: string } | null; outcomes: string[]; directions: ("OUT" | "IN")[] };

/** ชื่อ + ช่องเดียวที่ใส่เบอร์หรืออีเมล → ช่องของ contacts.create · ชื่อแยกที่ช่องว่างแรก */
export function leadBody(name: string, contact: string): { firstName: string; lastName?: string; phone?: string; email?: string } {
  const n = name.trim().replace(/\s+/g, " ");
  const sp = n.indexOf(" ");
  const c = contact.trim();
  return { firstName: sp < 0 ? n : n.slice(0, sp), ...(sp < 0 ? {} : { lastName: n.slice(sp + 1) }), ...(!c ? {} : c.includes("@") ? { email: c } : { phone: c }) };
}
/** เบอร์หรืออีเมลที่พิมพ์ถูกรูปไหม (ว่าง = ยังไม่ถูก — ต้องมีอย่างใดอย่างหนึ่ง) */
export function contactTypedOk(raw: string): boolean {
  const c = raw.trim();
  return c.includes("@") ? /^\S+@\S+\.\S+$/.test(c) : dialable(c) !== null;
}
