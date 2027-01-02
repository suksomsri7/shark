// คำตอบของประตูแอป (/api/mobile/v1/crm) → ข้อมูลของจอ — 🔴 ที่เดียวที่รู้รูปคำตอบของเซิร์ฟเวอร์ (สัญญา: C2a-notes.md · ยังรอผู้ตรวจอิสระ อาจขยับ)
import { approvalsOf, linesWait, type ApiApproval } from "./approvals";
import type { Board } from "./dealsStore";
import type { Deal, Forecast, Task } from "./dealStore";
import { eraseFields, type EraseFields } from "./erase";
import type { DealCard, Stage, StageKind, Totals } from "./model";
import { canOf, type ActCan, type BoardCan, type CompanyCan, type ContactCan, type DealCan } from "./viewerCan";

type ApiStage = { id: string; name: string; kind: StageKind };
type ApiCard = { id: string; title: string; companyName: string | null; contactName: string | null; valueSatang: number; ownerName: string | null; stale?: boolean; stalledAt: string | null; nextActivityAt: string | null; kind: StageKind; /** C2b */ closedAt?: string | null; nextActivity?: { type: string; at: string | null } | null };
export type ApiBoard = { pipeline: { id: string }; columns: { stageId: string; name: string; kind: StageKind; count: number; sumSatang: number; cards: ApiCard[]; /** C2b */ nextCursor?: string | null }[]; /** C2b */ viewerCan?: unknown; totals?: { openCount: number; openSumSatang: number; wonThisMonthCount: number; wonThisMonthSatang: number } };

const joined = (...x: (string | null | undefined)[]) => x.filter((s): s is string => !!s?.trim()).join(" · ");

const cardOf = (k: ApiCard): DealCard => ({
  id: k.id,
  title: k.title,
  who: joined(k.companyName, k.contactName),
  valueSatang: k.valueSatang,
  owner: k.ownerName,
  stalledAt: k.stalledAt,
  // 🔴 `nextActivityAt` ไม่มีใครเขียน (null เสมอ) — ใช้เมื่อ `nextActivity` ไม่มาเท่านั้น
  nextAt: k.nextActivity === undefined ? k.nextActivityAt : (k.nextActivity?.at ?? null),
  ...(k.nextActivity?.at ? { nextType: k.nextActivity.type } : {}),
  ...(k.closedAt ? { closedAt: k.closedAt } : {}),
  kind: k.kind,
});
/** op deals.list ของขั้นเดียว */
export type ApiCards = { items: ApiCard[]; nextCursor: string | null };
export const cardsOf = (r: ApiCards): { cards: DealCard[]; next: string | null } => ({ cards: r.items.map(cardOf), next: r.nextCursor });
const totalsOf = (t: ApiBoard["totals"]): { totals?: Totals } => (t ? { totals: { openCount: t.openCount, openSumSatang: t.openSumSatang, wonCount: t.wonThisMonthCount, wonSatang: t.wonThisMonthSatang } } : {});
export const boardOf = (b: ApiBoard): Board => ({
  pipelineId: b.pipeline.id,
  ...canOf<BoardCan>(b.viewerCan),
  ...totalsOf(b.totals),
  cols: b.columns.map((x) => ({ id: x.stageId, name: x.name, kind: x.kind, count: x.count, sumSatang: x.sumSatang, cards: x.cards.map(cardOf), ...(x.nextCursor === undefined ? {} : { next: x.nextCursor }) })),
});

const stageOf = (s: ApiStage): Stage => ({ id: s.id, name: s.name, kind: s.kind });
type ApiLine = { id: string; productId: string | null; name: string; qty: number; unitPriceSatang: number; discountBp: number; vatRateBp: number | null; note: string | null; amountSatang: number; priceChanged?: boolean };
type ApiDoc = { id: string; docType: string; docNo: string | null; status: string; grandTotal: number };
export type ApiDeal = {
  deal: { id: string; title: string; valueSatang: number; stageId: string; expectedCloseAt: string | null; nextStep: string | null; pipelineId?: string; ownerUserId?: string | null; forecastCategory?: Forecast; discountBp?: number; hasPendingLines?: boolean; quotationDocId?: string | null; invoiceDocId?: string | null };
  pipeline?: { id: string; name: string };
  stages: ApiStage[];
  lines: ApiLine[];
  subtotalSatang?: number;
  discountSatang?: number;
  docs?: ApiDoc[];
  /** C2b */
  linesRev?: string;
  quotationDiffers?: boolean;
  history?: { id: string; fromStageName: string | null; toStageName: string; byName: string | null; enteredAt: string }[];
  timeline: { kind?: string }[];
  company: { name: string } | null;
  contact: { id: string; name: string; /** C2b */ phone?: string | null };
  owner: { name: string } | null;
  lostReason: { label: string } | null;
  // ── C2b (เซิร์ฟเวอร์รุ่นก่อนไม่ส่ง) ──
  viewerCan?: unknown;
  approvals?: ApiApproval[];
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
  contact: { id: d.contact.id, name: d.contact.name, ...telOf(d.contact.phone) },
  company: d.company?.name ?? null,
  nextStep: d.deal.nextStep,
  closeAt: d.deal.expectedCloseAt,
  owner: d.owner?.name ?? null,
  lines: d.lines?.length ?? 0,
  pipelineId: d.pipeline?.id ?? d.deal.pipelineId ?? null,
  pipeline: d.pipeline?.name ?? null,
  ownerId: d.deal.ownerUserId ?? null,
  forecast: d.deal.forecastCategory ?? null,
  items: (d.lines ?? []).map((x) => ({ id: x.id, name: x.name, qty: x.qty, unitSatang: x.unitPriceSatang, discountBp: x.discountBp ?? 0, vatBp: x.vatRateBp ?? null, note: x.note ?? null, productId: x.productId ?? null, amountSatang: x.amountSatang, priceChanged: !!x.priceChanged })),
  discountBp: d.deal.discountBp ?? 0,
  subtotalSatang: d.subtotalSatang ?? 0,
  discountSatang: d.discountSatang ?? 0,
  docs: (d.docs ?? []).map((x) => ({ id: x.id, type: x.docType, no: x.docNo ?? null, status: x.status, totalSatang: x.grandTotal })),
  hasDocs: !!(d.deal.quotationDocId || d.deal.invoiceDocId),
  waitingApproval: linesWait(!!d.deal.hasPendingLines, approvalsOf(d.approvals).approvals),
  quoteDiffers: !!d.quotationDiffers,
  history: (d.history ?? []).map((x) => ({ id: x.id, from: x.fromStageName, to: x.toStageName, by: x.byName, at: x.enteredAt })),
  moves: movesOf(d.timeline ?? []),
  lostReason: d.lostReason?.label ?? null,
  ...canOf<DealCan>(d.viewerCan),
  ...approvalsOf(d.approvals),
  ...(d.linesRev ? { linesRev: d.linesRev } : {}),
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

/** รูปที่เซิร์ฟเวอร์ใช้ปิดเบอร์ตามสิทธิ์ (serialize.ts maskContactValue: "xxxxxxx123") */
export const isMasked = (phone: string): boolean => /^x+\d{0,3}$/i.test(phone.trim());
/** เบอร์ที่โทรได้จริง — ถูกปิดตามสิทธิ์ = null · มีเบอร์ต่อ/เบอร์ที่สองต่อท้าย ("02-123-4567 ต่อ 12") = ใช้เบอร์หลัก */
export function dialable(phone: unknown): string | null {
  if (typeof phone !== "string" || isMasked(phone)) return null;
  const main = /^[+(\d][\d\s().-]*/.exec(phone.trim())?.[0] ?? "";
  const digits = main.replace(/[^\d+]/g, "");
  if (digits.replace("+", "").length > 15) return null; // ยาวเกินเบอร์จริง (สองเบอร์ติดกัน) = ไม่เดาว่าเบอร์ไหน
  return digits.length >= (main.trim() === phone.trim() ? 3 : 9) ? digits : null;
}
/** เบอร์ที่มากับแถว (C2b ข้อ 4) · `noTel` = เซิร์ฟเวอร์บอกแล้วว่าโทรไม่ได้ */
export type Tel = { tel?: string; noTel?: true };
/** โทรได้ = `{ tel }` ใช้โทรได้เลย · null/ถูกปิดตามสิทธิ์ (มี x)/อ่านไม่ออก = `{ noTel }` ⇒ ไม่มีปุ่มโทร · ช่องไม่มา (เซิร์ฟเวอร์รุ่นก่อน) = {} ⇒ มีปุ่ม ขอเบอร์ตอนกดแบบเดิม
 *  🔴 อยู่ในหน่วยความจำของจอเท่านั้น ห้ามเก็บถาวร */
export function telOf(phone: unknown): Tel {
  if (phone === undefined) return {};
  const tel = dialable(phone);
  return tel ? { tel } : { noTel: true };
}
/** วาดปุ่มโทรไหม */
export const canRing = (x: Tel): boolean => !x.noTel;
/** เบอร์ที่ขอมาตอนกดโทร (op contacts.get) */
export type PhoneRead = { tel: string } | { why: "none" | "hidden" | "unreadable" };
export function phoneRead(phone: unknown): PhoneRead {
  const tel = dialable(phone);
  if (tel) return { tel };
  if (typeof phone !== "string" || !phone.trim()) return { why: "none" };
  return { why: isMasked(phone) ? "hidden" : "unreadable" };
}

/** ลูกค้าในผลค้น */
export type Found = { id: string; name: string; company: string | null };
export type ApiFound = { id: string; name: string; companyName: string | null };
export const foundOf = (x: ApiFound): Found => ({ id: x.id, name: x.name, company: x.companyName });

/** สายงานขายที่ดีลใหม่จะลง + ขั้นแรกที่เปิดอยู่ */
export type ApiPipeline = { id: string; name: string; isDefault: boolean; archivedAt: string | null; stages: (ApiStage & { sortOrder: number })[] };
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
export type ApiTodayActivity = ApiActivity & { contactId: string | null; contactName: string | null; companyName: string | null; dealId: string | null; dealTitle: string | null; /** C2b */ contactPhone?: string | null };
export type TodayTask = { id: string; title: string; at: string | null; contactId: string | null; contactName: string | null; companyName: string | null; dealId: string | null; dealTitle: string | null } & Tel;
export const todayOf = (items: ApiTodayActivity[]): TodayTask[] =>
  items
    .filter((x) => !x.doneAt && x.type !== "NOTE")
    .map((x) => ({ id: x.id, title: x.title, at: x.dueAt ?? x.startAt, contactId: x.contactId ?? null, contactName: x.contactName ?? null, companyName: x.companyName ?? null, dealId: x.dealId ?? null, dealTitle: x.dealTitle ?? null, ...telOf(x.contactPhone) }));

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
  /** D-E3 */
  awaitingErase?: boolean;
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
  /** รอลบข้อมูลส่วนบุคคล (ไม่มี = ไม่รอ หรือเซิร์ฟเวอร์รุ่นก่อน) */
  awaitingErase?: true;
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
    phoneHidden: !!phone && isMasked(phone),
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
    ...(x.awaitingErase === true ? { awaitingErase: true as const } : {}),
  };
};
/** แถวลูกค้าใหม่ในจอวันนี้: ไม่เก็บเบอร์ — รู้แค่ว่ามีให้โทรไหม แล้วขอเบอร์ตอนกด (แถวงานใช้ telOf) */
export type Lead = { id: string; name: string; source: string | null; createdAt: string | null; canCall: boolean };
export const leadOf = (x: ApiPerson): Lead => {
  const p = personOf(x);
  return { id: p.id, name: p.name, source: p.source, createdAt: p.createdAt, canCall: !!p.phone };
};
export type ApiPeople = { items: ApiPerson[]; nextCursor: string | null; /** C2b */ seesOthers?: boolean };
/** หน้าของรายการลูกค้า/บริษัท · `others` = มีสิทธิ์ดูของคนอื่น (ไม่มา = ไม่มีคีย์) */
export const pageOf = <A, T>(r: { items: A[]; nextCursor: string | null; seesOthers?: boolean }, one: (x: A) => T): { items: T[]; next: string | null; others?: boolean } => ({ items: r.items.map(one), next: r.nextCursor, ...(typeof r.seesOthers === "boolean" ? { others: r.seesOthers } : {}) });

/** เท่าที่คนเปิดเห็น (0 = ไม่มี หรือไม่มีสิทธิ์อ่าน) */
export type FirmSeen = { people: number; openDeals: number; openValueSatang: number };
/** บริษัทในรายการ (op companies.list) — 🔴 openDealCount ในรายการเป็นตัวเลขแคชทั้งระบบ ใช้เมื่อ `seen` ไม่มาเท่านั้น */
export type ApiFirm = { id: string; name: string; industry?: string | null; openDealCount?: number; archivedAt?: string | null; ownerUserId?: string | null; /** C2b */ seen?: { contactCount: number; openDealCount: number; openValueSatang: number } };
export type Firm = { id: string; name: string; industry: string | null; openDeals: number; archived: boolean; ownerId: string | null; seen?: FirmSeen };
export const firmOf = (x: ApiFirm): Firm => ({ id: x.id, name: x.name, industry: blank(x.industry), openDeals: x.openDealCount ?? 0, archived: !!x.archivedAt, ownerId: x.ownerUserId ?? null, ...(x.seen ? { seen: { people: x.seen.contactCount, openDeals: x.seen.openDealCount, openValueSatang: x.seen.openValueSatang } } : {}) });
export type ApiFirms = { items: ApiFirm[]; total: number; nextCursor: string | null; /** C2b */ seesOthers?: boolean };

export type DealRow = { id: string; title: string; stage: string; kind: StageKind; valueSatang: number };
export type ConsentChannel = { channel: string; label: string; granted: boolean | null; /** บันทึกล่าสุดเมื่อไร (ใช้กันเขียนทับ) */ at?: string | null };

/** การรับ/ไม่รับข่าวสารครั้งล่าสุด */
export type Marketing = { granted: boolean; source: string; at: string };
export const TIER_COLORS = ["SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE"] as const;
export type TierColor = (typeof TIER_COLORS)[number];
/** สมาชิกที่ผูกกับลูกค้า (ระบบสมาชิก) · 🔴 ตัวเดียวที่บอกว่าแสดงแถวสมาชิกไหม (ไม่ใช่ consent.memberLinked) · null = ไม่ได้ผูก หรือคนเปิดไม่มีสิทธิ์ดูสมาชิก (เซิร์ฟเวอร์ไม่บอกว่าอันไหน) */
export type MemberLink = {
  customerId: string;
  systemId: string | null;
  memberCode: string | null;
  name: string | null;
  tierName: string | null;
  /** ชื่อสีที่ร้านเลือกให้ระดับ (ชุดปิด · จอแปลงเป็นสีของธีมที่ format.ts tierDot) · ชื่ออื่น = null */
  tierColor: TierColor | null;
  /** null = ไม่รู้ (เซิร์ฟเวอร์รุ่นก่อนไม่ส่ง) ⇒ ไม่แสดงแต้ม · 0 = ไม่มีแต้ม หรือร้านไม่มีระบบแต้ม (แยกไม่ได้) */
  points: number | null;
  /** ACTIVE / SUSPENDED (ปิดหรือรวมแล้ว = missing) */
  status: string | null;
  phoneMasked: string | null;
  /** ผูกไว้แต่ไม่พบในระบบสมาชิกแล้ว */
  missing?: true;
};
const str = (x: unknown): string | null => (typeof x === "string" ? blank(x) : null);
/** ค่าผิดชนิด = ถือว่าไม่มี · ไม่มีรหัสสมาชิกของระบบ = ไม่มีแถว · เซิร์ฟเวอร์รุ่นก่อนบอก "ไม่พบ" ด้วย systemId: null */
export const memberOf = (x: unknown): MemberLink | null => {
  if (!x || typeof x !== "object") return null;
  const m = x as Record<string, unknown>;
  const customerId = str(m.customerId);
  if (!customerId) return null;
  const systemId = str(m.systemId);
  const color = str(m.tierColor);
  return {
    customerId,
    systemId,
    memberCode: str(m.memberCode),
    name: str(m.name),
    tierName: str(m.tierName),
    tierColor: TIER_COLORS.find((k) => k === color) ?? null,
    points: typeof m.points === "number" && Number.isFinite(m.points) ? m.points : null,
    status: str(m.status),
    phoneMasked: str(m.phoneMasked),
    ...(m.missing === true || !systemId ? { missing: true as const } : {}),
  };
};
/** หน้าสมาชิกในแอป · null = เปิดไม่ได้ */
export const memberHref = (m: MemberLink) => (m.missing || !m.systemId ? null : { pathname: "/member/[customerId]" as const, params: { customerId: m.customerId, sys: m.systemId } });
export type ApiContact360 = {
  contact: ApiPerson;
  owner: { id: string; name: string } | null;
  company: { id: string; name: string } | null;
  deals: { id: string; title: string; stageName: string; kind: StageKind; valueSatang: number }[];
  timeline: unknown[];
  consent: { /** C2b · null = ไม่เคยบันทึก */ marketing?: Marketing | null; memberLinked: boolean; optOut: boolean; emailBounced?: boolean; trackingOptOut: boolean; channels: ConsentChannel[] };
  /** รูปตรวจใน memberOf (ช่อง points tierColor status missing มากับ C13) */
  member?: unknown;
  /** C2b */
  viewerCan?: unknown;
  /** D-E3 (รูปตรวจใน erase.ts eraseFields) */
  erased?: unknown;
  erasedAt?: unknown;
  erasure?: unknown;
  erasePreview?: unknown;
};
export type ContactFull = Person & EraseFields & {
  member: MemberLink | null;
  companyId: string | null;
  deals: DealRow[];
  moves: string;
  optOut: boolean;
  trackingOptOut: boolean;
  memberLinked: boolean;
  /** อีเมลเคยเด้ง = ส่งไม่ถึงแม้ยินยอม */
  emailBounced: boolean;
  channels: ConsentChannel[];
  /** เปิดอยู่ ⇒ ผู้ดูแลที่แสดง */
  owner: string | null;
  /** ธงสิทธิ์ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  can?: ContactCan;
  /** null = ไม่เคยถาม · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน (แยก "ยืนยันเอง" กับ "ไม่เคยถาม" ไม่ได้) */
  marketing?: Marketing | null;
};
/** เซิร์ฟเวอร์ใส่ความเคลื่อนไหวของลูกค้า/บริษัทแค่ 50 รายการล่าสุด */
const TIMELINE_360 = 50;
const capped = (n: number) => `${n}${n >= TIMELINE_360 ? "+" : ""}`;
export const contactOf = (d: ApiContact360): ContactFull => {
  const p = personOf(d.contact);
  return {
    ...p,
    member: memberOf(d.member),
    companyId: d.company?.id ?? d.contact.companyId ?? null,
    company: d.company?.name ?? p.company,
    ownerId: d.owner?.id ?? p.ownerId,
    owner: d.owner?.name ?? p.ownerName,
    deals: d.deals.map((x) => ({ id: x.id, title: x.title, stage: x.stageName, kind: x.kind, valueSatang: x.valueSatang })),
    moves: capped(d.timeline?.length ?? 0),
    optOut: d.consent?.optOut ?? !!d.contact.marketingOptOut, // แหล่งเดียวกับหน้าเว็บ (consents.current)
    trackingOptOut: d.consent?.trackingOptOut ?? !!d.contact.trackingOptOut,
    memberLinked: !!d.consent?.memberLinked,
    emailBounced: !!d.consent?.emailBounced,
    channels: (d.consent?.channels ?? []).map((x) => ({ channel: x.channel, label: x.label, granted: x.granted, ...(x.at === undefined ? {} : { at: x.at }) })),
    ...canOf<ContactCan>(d.viewerCan),
    ...(d.consent?.marketing === undefined ? {} : { marketing: d.consent.marketing }),
    ...eraseFields(d),
  };
};
/** `acts` = ธงของงาน/โน้ตจาก activities.list ของลูกค้าคนนี้ */
export type ContactFetch = { contact: ContactFull; tasks: Task[] | null; acts?: ActCan };

export type ApiCompany360 = {
  company: { id: string; name: string; industry?: string | null; archivedAt?: string | null; ownerUserId?: string | null; phone?: string | null; email?: string | null };
  owner: { id: string; name: string } | null;
  kpis: { /** C2b */ openValueSatang?: number; openDealCount: number; wonDealCount: number; wonValueSatang: number; outstandingSatang: number };
  contacts: { contactId: string; name: string; roleLabel: string; jobTitle: string | null; isPrimary: boolean; channel: "LINE" | "EMAIL" | "PHONE" | null; /** C2b */ phone?: string | null }[];
  deals: { id: string; title: string; stageName: string; kind: StageKind; valueSatang: number }[];
  documents: unknown[];
  timeline: unknown[];
  accountLinked: boolean;
  /** C2b */
  viewerCan?: unknown;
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
  /** มูลค่าดีลที่เปิดอยู่ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
  openValueSatang?: number;
  wonValueSatang: number;
  outstandingSatang: number;
  accountLinked: boolean;
  people: ({ id: string; name: string; role: string; main: boolean; /** มีปุ่มโทร */ canCall: boolean } & Tel)[];
  deals: DealRow[];
  docs: number;
  moves: string;
  can?: CompanyCan;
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
  ...(d.kpis.openValueSatang === undefined ? {} : { openValueSatang: d.kpis.openValueSatang }),
  wonValueSatang: d.kpis.wonValueSatang,
  outstandingSatang: d.kpis.outstandingSatang,
  accountLinked: !!d.accountLinked,
  people: d.contacts.map((x) => ({ id: x.contactId, name: x.name, role: [x.jobTitle ?? x.roleLabel].filter(Boolean).join(""), main: x.isPrimary, canCall: x.phone === undefined ? x.channel !== null : canRing(telOf(x.phone)), ...telOf(x.phone) })),
  deals: d.deals.map((x) => ({ id: x.id, title: x.title, stage: x.stageName, kind: x.kind, valueSatang: x.valueSatang })),
  docs: d.documents?.length ?? 0,
  moves: capped(d.timeline?.length ?? 0),
  ...canOf<CompanyCan>(d.viewerCan),
});

/** op contacts.create — created:false = มีคนนี้อยู่แล้ว (เบอร์/อีเมลตรง) · `duplicates` = เจอเพราะอะไร · `contact` = คนเดิม */
export type ApiCreated = { contactId: string; created: boolean; contact: ApiPerson; duplicates: { contactId: string; reason: "PHONE" | "EMAIL" }[] };
export type Created = { id: string; created: boolean; existing: Person | null; reason: "PHONE" | "EMAIL" | null };
export const createdOf = (r: ApiCreated): Created => ({ id: r.contactId, created: r.created, existing: r.created ? null : personOf(r.contact), reason: r.duplicates?.[0]?.reason ?? null });

/** op companies.create ตามโค้ดจริง (companies.ts createCompany):
 *  ชื่อ/โดเมนคล้ายกัน = **เพิ่มแล้ว** (`created: true`) + `candidates` ที่อาจเป็นรายเดียวกัน
 *  ตัวตนเดียวกัน (เลขภาษี) = **ไม่ได้เพิ่ม** (`created: false`) + `duplicateOf` = บริษัทเดิม · `candidates` ว่าง */
/** · C2b ส่ง `force: false` แล้วเจอชื่อคล้าย = **ยังไม่ได้เพิ่ม** (`companyId: null`) + `candidates` พร้อมชื่อ */
export type ApiCompanyCreated = { companyId: string | null; created: boolean; duplicateOf: string | null; candidates: { companyId: string; name?: string | null; reason?: string }[] };
export type CompanyCreated = { kind: "created"; id: string } | { kind: "similar"; id: string; like: string[] } | { kind: "exists"; id: string } | { kind: "ask"; like: { id: string; name: string | null }[] };
export function companyCreatedOf(r: ApiCompanyCreated): CompanyCreated {
  if (r.companyId === null) return { kind: "ask", like: (r.candidates ?? []).map((x) => ({ id: x.companyId, name: blank(x.name) })) };
  if (!r.created) return { kind: "exists", id: r.duplicateOf ?? r.companyId };
  const like = (r.candidates ?? []).map((x) => x.companyId).filter((x) => x !== r.companyId);
  return like.length ? { kind: "similar", id: r.companyId, like } : { kind: "created", id: r.companyId };
}

/** ร้านตั้งช่องบังคับเองและฟอร์มในแอปไม่มีช่องนั้น (field-errors-shared.ts requiredCustomMessage) → ชื่อช่อง */
export function missingFieldOf(e: unknown): string | null {
  const x = typeof e === "object" && e !== null ? (e as { status?: unknown; detail?: unknown }) : {};
  return x.status === 422 && typeof x.detail === "string" ? (/^ช่อง "(.+)" เป็นข้อมูลที่ต้องกรอก/.exec(x.detail.trim())?.[1] ?? null) : null;
}

/** op activities.calls.prompt */
export type CallPrompt = { contact: { id: string; name: string }; deal: { id: string; title: string } | null; outcomes: string[]; directions: ("OUT" | "IN")[]; /** C2b */ canUpdateContact?: boolean };

/** คำนำหน้าที่เว้นวรรคก่อนชื่อ — รายการเดียวกับเซิร์ฟเวอร์ (contacts.ts HONORIFIC_SPACED · ใช้เฉพาะทางเข้าเก่า `contacts.create` ไม่แยกให้) */
const HONORIFIC = new Set(["นางสาว", "นาง", "นาย", "น.ส.", "ด.ช.", "ด.ญ.", "เด็กชาย", "เด็กหญิง", "คุณ", "ดร.", "นพ.", "พญ.", "ทพ.", "ทพญ.", "mr.", "mr", "mrs.", "mrs", "ms.", "ms", "miss", "dr.", "dr"]);
/** ชื่อ + ช่องเดียวที่ใส่เบอร์หรืออีเมล → ช่องของ contacts.create · คำนำหน้าแยกเป็น titleTh แล้วชื่อแยกที่ช่องว่างแรก */
export function leadBody(name: string, contact: string): { titleTh?: string; firstName: string; lastName?: string; phone?: string; email?: string } {
  const full = name.trim().replace(/\s+/g, " ");
  const at = full.indexOf(" ");
  const title = at > 0 && HONORIFIC.has(full.slice(0, at).toLowerCase()) ? full.slice(0, at) : null;
  const n = title ? full.slice(at + 1) : full;
  const sp = n.indexOf(" ");
  const c = contact.trim();
  return { ...(title ? { titleTh: title } : {}), firstName: sp < 0 ? n : n.slice(0, sp), ...(sp < 0 ? {} : { lastName: n.slice(sp + 1) }), ...(!c ? {} : c.includes("@") ? { email: c } : { phone: c }) };
}
/** เบอร์หรืออีเมลที่พิมพ์ถูกรูปไหม (ว่าง = ยังไม่ถูก — ต้องมีอย่างใดอย่างหนึ่ง) */
export function contactTypedOk(raw: string): boolean {
  const c = raw.trim();
  return c.includes("@") ? /^\S+@\S+\.\S+$/.test(c) : /^[+\d][\d\s().-]*$/.test(c) && dialable(c) !== null;
}
/** ลูกค้า/บริษัทที่เปิดดูอยู่ → แถวเดียวกันในรายการ (รายการไม่ต้องโหลดใหม่ทั้งชุดหลังแก้หนึ่งคน) */
export const personRow = (c: ContactFull): Person => ({
  id: c.id, name: c.name, firstName: c.firstName, lastName: c.lastName, company: c.company, phone: c.phone, phoneHidden: c.phoneHidden, phoneText: c.phoneText, email: c.email, emailHidden: c.emailHidden,
  lead: c.lead, source: c.source, ownerId: c.ownerId, ownerName: c.owner, tags: c.tags, archived: c.archived, jobTitle: c.jobTitle, createdAt: c.createdAt, ...(c.erasure ? { awaitingErase: true as const } : {}),
});
export const firmRow = (d: CompanyFull): Firm => ({ id: d.id, name: d.name, industry: d.industry, openDeals: d.openDeals, archived: d.archived, ownerId: d.ownerId, ...(d.openValueSatang === undefined ? {} : { seen: { people: d.people.length, openDeals: d.openDeals, openValueSatang: d.openValueSatang } }) });

// ───────────────────────── C5: ค้นหาทั้งระบบ · แถบเวลา ─────────────────────────
/** op search — ไม่เกิน 10 ต่อกลุ่ม · 🔴 คำตอบไม่บอกว่าเจอเพราะช่องไหน และจอห้ามบอกเอง (คนที่ดูเบอร์/อีเมลไม่ได้ เซิร์ฟเวอร์ค้นจากชื่ออย่างเดียว) */
export type ApiSearch = {
  contacts: { id: string; name: string; companyName: string | null }[];
  companies: { id: string; name: string; industry: string | null }[]; // openDealCount = ตัวเลขทั้งระบบ ไม่ใช่ที่คนนี้เห็น จึงไม่แสดง
  deals: { id: string; title: string; stageName: string; valueSatang: number; contactName: string | null }[];
};
export type Hit = { kind: "contact" | "company" | "deal"; id: string; title: string; sub: string | null; valueSatang: number | null };
export const hitsOf = (r: ApiSearch): Hit[] => [
  ...(r.contacts ?? []).map((x): Hit => ({ kind: "contact", id: x.id, title: x.name, sub: blank(x.companyName), valueSatang: null })),
  ...(r.deals ?? []).map((x): Hit => ({ kind: "deal", id: x.id, title: x.title, sub: joined(x.contactName, x.stageName) || null, valueSatang: x.valueSatang })),
  ...(r.companies ?? []).map((x): Hit => ({ kind: "company", id: x.id, title: x.name, sub: blank(x.industry), valueSatang: null })),
];

/** op activities.list (ไม่ส่ง status = เพิ่มล่าสุดก่อน) */
export type ApiAct = ApiActivity & { body: string | null; direction: "IN" | "OUT" | null; outcome: string | null; ownerName: string | null; createdAt: string; unverifiedFrom?: boolean };
export type Act = { id: string; type: string; title: string; body: string | null; direction: "IN" | "OUT" | null; outcome: string | null; by: string | null; createdAt: string; startAt: string | null; dueAt: string | null; done: boolean; unverified: boolean };
export const actOf = (x: ApiAct): Act => ({ id: x.id, type: x.type, title: x.title, body: blank(x.body), direction: x.direction ?? null, outcome: blank(x.outcome), by: blank(x.ownerName), createdAt: x.createdAt, startAt: x.startAt ?? null, dueAt: x.dueAt ?? null, done: !!x.doneAt, unverified: !!x.unverifiedFrom });
