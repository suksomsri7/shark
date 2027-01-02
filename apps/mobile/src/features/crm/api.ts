// ประตูแอปของ CRM — /api/mobile/v1/crm/* (CONTRACT 8.1 · สัญญา: ledger/native-plan/crm/briefs/C2a-notes.md)
// TODO(B5): เปลี่ยนไปใช้ตัวเรียก API กลางเมื่อฐานส่ง — จุดเดียวคือฟังก์ชัน `send` ข้างล่าง (เหตุผลเดียวกับ features/kanban/api.ts)
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getToken } from "@/src/lib/session";
import type { Board } from "./dealsStore";
import type { Deal, DealFetch, Forecast } from "./dealStore";
import type { MoveBody } from "./moves";
import { eraseOps } from "./erase";
import type { ConsentWas } from "./expected";
import { answeredUnsure, CALL_MS, codeOf, inProgress, isClash, keyring, statusOf, unsureOf, withDeadline } from "./net";
import { crmTranslate } from "./strings";
import { canOf, type ActCan } from "./viewerCan";
import { actOf, boardOf, cardsOf, companyCreatedOf, companyOf, contactOf, createdOf, dealOf, firmOf, foundOf, hitsOf, leadOf, missingFieldOf, pageOf, personOf, phoneRead, systemTitle, tasksOf, todayOf, type Act, type ApiAct, type ApiActivity, type ApiBoard, type ApiCards, type ApiCompany360, type ApiCompanyCreated, type ApiContact360, type ApiCreated, type ApiDeal, type ApiFirms, type ApiFound, type ApiPeople, type ApiPipeline, type ApiSearch, type ApiTodayActivity, type CallPrompt, type CompanyCreated, type CompanyFull, type ContactFetch, type Created, type Found, type Hit, type Lead, type LeadStatus, type LostReason, type Owner, type PhoneRead, type StageField, type TodayTask } from "./wire";

export class CrmApiError extends ApiError {
  constructor(
    status: number,
    code: string,
    messageTh?: string,
    readonly messageEn?: string,
    readonly hint?: string,
    /** คำตอบเดิมที่เซิร์ฟเวอร์จำไว้กับรหัสกันซ้ำ (net.ts isReplay) */
    readonly replayed = false,
  ) {
    super(status, code, messageTh);
  }
}

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง (Hermes ไม่มี crypto.randomUUID · ใช้กันซ้ำเท่านั้น ไม่ใช่ความลับ) */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `crm-${Date.now().toString(36)}-${r()}${r()}`;
}

const keys = keyring(newKey);
/** ส่งคำสั่งเขียนหนึ่งเนื้อ (`sent` = ใคร+อะไร+เนื้อ): ยังไม่รู้ผลแล้วกดใหม่ = คีย์เดิม แม้ปิดแผ่น/ปิดจอไปแล้ว (ไม่ได้ของซ้ำ) */
export async function keyed<R>(sent: unknown, go: (key: string) => Promise<R>, /** ช่องที่คำสั่งนี้ "ตั้งค่า" (net.ts keyring) */ slot: string | null = null): Promise<R> {
  const key = keys.keyFor(sent, slot);
  try {
    const r = await go(key);
    keys.settled(sent);
    return r;
  } catch (e) {
    keys.settled(sent, e);
    throw e;
  }
}

export const forgetKeys = (slot: string): void => keys.forget(slot);

/** ร้าน + ระบบ CRM ที่เปิดอยู่ — จับไว้ตอนเปิดจอ (สลับร้านกลางทาง คำสั่งที่ค้างต้องไปร้านเดิม) */
export type Scope = { tenantId: string; systemId: string };
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type CallOpts = { query?: Record<string, string | undefined>; body?: unknown; key?: string; /** ยกเลิกคำขอ (คำค้นเก่า) */ signal?: AbortSignal; /** เพดานเวลาของคำสั่งที่เซิร์ฟเวอร์ใช้เวลานาน */ ms?: number };

const call = <T,>(scope: Scope, method: Method, path: string, o: CallOpts = {}): Promise<T> => withDeadline(o.ms ?? CALL_MS, (signal) => send<T>(scope, method, path, o, signal), o.signal);

async function send<T>(scope: Scope, method: Method, path: string, o: CallOpts, signal: AbortSignal): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": scope.systemId, "x-tenant-id": scope.tenantId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const q = Object.entries(o.query ?? {}).flatMap(([k, v]) => (v ? [[k, v]] : []));
  const qs = q.length ? `?${new URLSearchParams(q).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/crm${path}${qs}`, { method, headers, signal, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string; hint?: string } } | null;
  if (!res.ok || !json) throw new CrmApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en, json?.error?.hint, res.headers?.get("Idempotent-Replayed") === "true");
  return json.data as T;
}

/** ขาดสิทธิ์ของปุ่มนั้น (ไม่ใช่แค่ดีลใบนี้) */
export const isDenied = (e: unknown): boolean => codeOf(e) === "scope_missing";

/** คำสั่งรายการตอบว่าง แต่ตัวตั้งของมันมองไม่เห็น = ไม่พบ หรือไม่มีสิทธิ์ดู (รูปเดียวกับ 404 ของเซิร์ฟเวอร์) */
export const notSeen = (): Error => new CrmApiError(404, "not_found");

/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา (ข้อความของเซิร์ฟเวอร์มาก่อน) */
export function crmErrorText(e: unknown): string {
  const lang = getLang();
  if (!(e instanceof ApiError)) return crmTranslate(lang, "offline");
  if (e.status === 401) return crmTranslate(lang, "signedOut");
  if (isDenied(e)) return crmTranslate(lang, "noRight");
  // รหัสกันกดซ้ำเป็นเรื่องภายใน — ห้ามข้อความเทคนิคของเซิร์ฟเวอร์หลุดถึงจอ
  if (inProgress(e)) return crmTranslate(lang, "stillWorking");
  if (e.code === "idempotency_outcome_unknown") return crmTranslate(lang, "notSure");
  if (e.code.startsWith("idempotency_") || e.status >= 500) return crmTranslate(lang, "failed");
  // ช่องที่ร้านบังคับเองแต่ฟอร์มในแอปยังไม่มี: บอกชื่อช่องและทางไปต่อ
  const field = missingFieldOf(e);
  if (field) return crmTranslate(lang, "needOnWeb", { field });
  const own = (lang === "en" ? (e instanceof CrmApiError ? e.messageEn : undefined) : e.detail)?.replace(" (รวมผู้ติดต่อได้จากเมนู …)", ""); // เมนูนั้นมีแค่บนเว็บ
  // ข้อความที่เขียนให้ผู้เชื่อมต่อ API ห้ามถึงจอ
  return own && !/\b(GET|POST|PATCH|PUT|DELETE) \/|API key|confirm: true/.test(own) ? own : crmTranslate(lang, e.status === 403 ? "noRight" : "failed");
}

/** คำสั่งเขียนล้ม → ข้อความ + รู้ผลแน่ไหม · ไม่รู้ผล = ห้ามพูดว่ายังไม่ได้บันทึก */
export type Why = { text: string; unsure: boolean; /** 404: ไม่พบใบที่สั่ง */ missing?: true; /** `expected` ไม่ตรง: มีคนเปลี่ยนไปก่อน ไม่มีอะไรถูกเขียน (expected.ts) */ clash?: true };
export const whyOf = (e: unknown): Why => (unsureOf(e) ? { text: crmTranslate(getLang(), "unsure"), unsure: true } : { text: crmErrorText(e), unsure: false, ...(statusOf(e) === 404 ? { missing: true as const } : {}), ...(isClash(e) ? { clash: true as const } : {}) });

/** ข้อความในแถบเมื่อล้ม · `wrote` = เป็นคำสั่งเขียน: คำตอบที่ไม่บอกผล = "ยังไม่รู้ว่าบันทึกสำเร็จไหม" · โหลดข้อมูลล้ม = ข้อความเดิม */
export const failText = (e: unknown, wrote: boolean | undefined): string => (wrote && answeredUnsure(e) ? crmTranslate(getLang(), "unsure") : crmErrorText(e));

/** เปิดจอไม่สำเร็จ — `offline` = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีคำตอบกลับมาเลย) */
/** `missing` = 404: ไม่พบ หรือไม่มีสิทธิ์ดู (ลองใหม่ก็ได้ผลเดิม) */
export type LoadFail = { text: string; offline: boolean; missing?: boolean; /** 403: ไม่มีสิทธิ์ (ลองใหม่ก็ได้ผลเดิม) */ denied?: boolean };
export function loadFail(e: unknown): LoadFail {
  const down = e instanceof ApiError && e.status >= 500;
  return { text: down ? crmTranslate(getLang(), "loadFailed") : crmErrorText(e), offline: !(e instanceof ApiError), missing: statusOf(e) === 404, denied: statusOf(e) === 403 };
}

const id = encodeURIComponent;
/** งานของดีล/ลูกค้าอ่านไม่ได้ = จอไม่มีหมวดงาน · 404 = มองไม่เห็นตัวลูกค้า/ดีล ซึ่งคำสั่งหลักตอบเองอยู่แล้ว */
const noTasks = (e: unknown): boolean => statusOf(e) === 403 || statusOf(e) === 404;
type ListAsk = { q?: string; owner?: string; cursor?: string; /** รวมที่เก็บเข้าคลัง */ archived?: boolean; /** เฉพาะที่เก็บเข้าคลัง (ส่งได้เฉพาะเซิร์ฟเวอร์รุ่น C2b) */ only?: boolean; take?: number };
const listQuery = (a: ListAsk) => ({ q: a.q || undefined, owner: a.owner, cursor: a.cursor, includeArchived: a.archived && !a.only ? "true" : undefined, archivedOnly: a.only ? "true" : undefined, take: String(a.take ?? 30) });
type Items<T> = { items: T[] };

export const crmApi = {
  /** op deals.board — ไม่ส่ง owner = ทุกดีลที่คนนี้เห็น */
  board: async (s: Scope, owner?: string): Promise<Board> => boardOf(await call<ApiBoard>(s, "GET", "/deals/board", { query: { owner } })),
  /** op deals.list — ใบถัดไปของขั้นหนึ่งบนกระดาน (เรียงแบบเดียวกับกระดาน) */
  stagePage: async (s: Scope, q: { pipelineId: string; stage: string; cursor: string; owner?: string }) => cardsOf(await call<ApiCards>(s, "GET", "/deals", { query: { pipelineId: q.pipelineId, stage: q.stage, sort: "-stageEnteredAt", cursor: q.cursor, owner: q.owner, take: "60" } })),
  /** op deals.owners.list → รหัสของตัวเอง (null = ไม่อยู่ในรายชื่อ) */
  me: async (s: Scope): Promise<string | null> => (await call<Items<{ id: string; me: boolean }>>(s, "GET", "/deals/owners")).items.find((x) => x.me)?.id ?? null,
  /** op deals.get + activities.list (งานที่ค้างของดีล · อ่านไม่ได้ = ไม่แสดงหมวดงาน) */
  deal: async (s: Scope, dealId: string): Promise<DealFetch> => {
    const [d, a] = await Promise.all([
      call<ApiDeal>(s, "GET", `/deals/${id(dealId)}`),
      call<Items<ApiActivity>>(s, "GET", "/activities", { query: { dealId, status: "pending", take: "100" } }).catch((e: unknown) => {
        if (noTasks(e)) return null;
        throw e;
      }),
    ]);
    return { deal: dealOf(d), tasks: a ? tasksOf(a.items) : null };
  },
  /** op contacts.get — ใช้เบอร์อย่างเดียว · 🔴 เรียกตอนกดโทรเท่านั้น (เปิดดูหนึ่งครั้ง = ร่องรอยการเข้าดูหนึ่งแถว) ไม่เก็บค่าไว้ */
  phone: async (s: Scope, contactId: string): Promise<PhoneRead> => phoneRead((await call<{ contact?: { phone?: string | null } }>(s, "GET", `/contacts/${id(contactId)}`)).contact?.phone),
  /** op deals.move */
  move: (s: Scope, dealId: string, body: MoveBody, key: string) => call<unknown>(s, "PUT", `/deals/${id(dealId)}/stage`, { key, body }),
  /** op activities.complete */
  complete: (s: Scope, activityId: string, key: string) => call<unknown>(s, "POST", `/activities/${id(activityId)}/complete`, { key, body: {} }),
  /** op activities.log (โน้ต) — หัวเรื่องบังคับ ≤ 300: ใช้บรรทัดแรก · ข้อความเต็มอยู่ใน body */
  note: (s: Scope, dealId: string, text: string, key: string) => call<unknown>(s, "POST", "/activities", { key, body: { type: "NOTE", title: text.split("\n")[0]!.trim().slice(0, 120), body: text, dealId } }),
  /** op deals.lostReasons.list */
  lostReasons: async (s: Scope): Promise<LostReason[]> => (await call<Items<LostReason>>(s, "GET", "/deals/lost-reasons")).items,
  /** op deals.stageFields.list */
  stageFields: async (s: Scope): Promise<StageField[]> => (await call<Items<StageField>>(s, "GET", "/deals/stage-fields")).items,
  /** op pipelines.list */
  pipelines: async (s: Scope): Promise<ApiPipeline[]> => (await call<Items<ApiPipeline>>(s, "GET", "/pipelines")).items,
  /** op contacts.search */
  findContacts: async (s: Scope, q: string): Promise<Found[]> => (await call<Items<ApiFound>>(s, "GET", "/contacts/search", { query: { q, take: "20" } })).items.map(foundOf),
  /** op deals.create */
  create: (s: Scope, body: NewDeal, key: string) => call<{ dealId: string }>(s, "POST", "/deals", { key, body }),
  // ───────── C4 ─────────
  /** op deals.owners.list */
  owners: async (s: Scope): Promise<Owner[]> => (await call<Items<Owner>>(s, "GET", "/deals/owners")).items,
  /** op activities.list (scope=mine · status=overdue|today) — `more` = ยังมีเกิน 100 */
  todayTasks: async (s: Scope, status: "overdue" | "today"): Promise<{ items: TodayTask[]; more: boolean; can?: ActCan }> => {
    const r = await call<{ items: ApiTodayActivity[]; nextCursor: string | null; viewerCan?: unknown }>(s, "GET", "/activities", { query: { scope: "mine", status, take: "100" } });
    return { items: todayOf(r.items), more: !!r.nextCursor, ...canOf<ActCan>(r.viewerCan) };
  },
  /** op contacts.list (owner=ตัวเอง · leadStatus=NEW) — ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ */
  newLeads: async (s: Scope, owner: string): Promise<{ items: Lead[]; more: boolean }> => {
    const r = await call<ApiPeople>(s, "GET", "/contacts", { query: { owner, leadStatus: "NEW", take: "20" } });
    return { items: r.items.map(leadOf), more: !!r.nextCursor };
  },
  /** op contacts.list */
  people: async (s: Scope, q: ListAsk, signal?: AbortSignal) => pageOf(await call<ApiPeople>(s, "GET", "/contacts", { query: listQuery(q), signal }), personOf),
  /** op companies.list */
  firms: async (s: Scope, q: ListAsk, signal?: AbortSignal) => pageOf(await call<ApiFirms>(s, "GET", "/companies", { query: listQuery(q), signal }), firmOf),
  /** op contacts.get + activities.list (งานค้างของลูกค้า · อ่านไม่ได้ = ไม่แสดงหมวดงาน) · ส่ง `tasks` มา = ใช้ชุดเดิม ไม่ถามงานซ้ำ */
  contact: async (s: Scope, contactId: string, tasks?: ContactFetch["tasks"], /** ธงของงานชุดเดิม */ acts?: ActCan): Promise<ContactFetch> => {
    const get = call<ApiContact360>(s, "GET", `/contacts/${id(contactId)}`);
    if (tasks !== undefined) return { contact: contactOf(await get), tasks, ...(acts ? { acts } : {}) };
    const [c, a] = await Promise.all([
      get,
      call<Items<ApiActivity> & { viewerCan?: unknown }>(s, "GET", "/activities", { query: { contactId, status: "pending", take: "100" } }).catch((e: unknown) => {
        if (noTasks(e)) return null;
        throw e;
      }),
    ]);
    const can = canOf<ActCan>(a?.viewerCan).can;
    return { contact: contactOf(c), tasks: a ? tasksOf(a.items) : null, ...(can ? { acts: can } : {}) };
  },
  /** โหลดลูกค้าที่เปิดอยู่ซ้ำ · `self` = ถามเฉพาะตัวลูกค้า งานและธงของงานใช้ชุดบนจอ */
  contactPart: (s: Scope, contactId: string, part: "all" | "self", prev: ContactFetch | null | undefined): Promise<ContactFetch> => (part === "self" && prev ? crmApi.contact(s, contactId, prev.tasks, prev.acts) : crmApi.contact(s, contactId)),
  /** op companies.get */
  company: async (s: Scope, companyId: string): Promise<CompanyFull> => companyOf(await call<ApiCompany360>(s, "GET", `/companies/${id(companyId)}`)),
  /** op contacts.create — คืนคนเดิมเมื่อเบอร์/อีเมลตรง (created:false) · force = บันทึกเป็นคนใหม่ */
  createLead: async (s: Scope, body: Record<string, unknown>, key: string): Promise<Created> => createdOf(await call<ApiCreated>(s, "POST", "/contacts", { key, body })),
  /** op companies.create — ความหมายของคำตอบอยู่ที่ wire.ts companyCreatedOf */
  createCompany: async (s: Scope, body: { name: string; force?: boolean }, key: string): Promise<CompanyCreated> => companyCreatedOf(await call<ApiCompanyCreated>(s, "POST", "/companies", { key, body })),
  /** op contacts.update */
  updateContact: (s: Scope, contactId: string, body: Record<string, unknown>, key: string) => call<unknown>(s, "PATCH", `/contacts/${id(contactId)}`, { key, body }),
  /** op contacts.setLeadStatus · `expected` = สถานะที่เห็น (expected.ts) */
  setLead: (s: Scope, contactId: string, leadStatus: LeadStatus, key: string, expected?: LeadStatus) => call<unknown>(s, "PUT", `/contacts/${id(contactId)}/lead-status`, { key, body: { leadStatus, ...(expected ? { expected } : {}) } }),
  /** op contacts.setTags */
  setTags: (s: Scope, contactId: string, body: { add?: string[]; remove?: string[] }, key: string) => call<{ tags?: string[] }>(s, "PUT", `/contacts/${id(contactId)}/tags`, { key, body }),
  /** op contacts.assign */
  assignContact: (s: Scope, contactId: string, userId: string | null, key: string) => call<unknown>(s, "PUT", `/contacts/${id(contactId)}/owner`, { key, body: { userId } }),
  /** op contacts.setOptOut / contacts.setTrackingOptOut — ต้องส่ง source: STAFF */
  setOptOut: (s: Scope, contactId: string, optOut: boolean, key: string) => call<{ marketingOptOut?: boolean }>(s, "PUT", `/contacts/${id(contactId)}/opt-out`, { key, body: { optOut, source: "STAFF" } }),
  setTracking: (s: Scope, contactId: string, optOut: boolean, key: string) => call<{ trackingOptOut?: boolean }>(s, "PUT", `/contacts/${id(contactId)}/tracking-opt-out`, { key, body: { optOut, source: "STAFF" } }),
  /** op contacts.consents.set · `expected` = ค่า+เวลาที่เห็น (expected.ts) */
  setConsent: (s: Scope, contactId: string, channel: string, granted: boolean, key: string, expected?: ConsentWas) => call<{ channel?: string; granted?: boolean; at?: string | null }>(s, "PUT", `/contacts/${id(contactId)}/consents`, { key, body: { channel, granted, ...(expected ? { expected } : {}) } }),
  /** op contacts.archive / contacts.restore (ต้อง confirm + เหตุผล) */
  archiveContact: (s: Scope, contactId: string, reason: string, key: string) => call<unknown>(s, "POST", `/contacts/${id(contactId)}/archive`, { key, body: { confirm: true, reason } }),
  restoreContact: (s: Scope, contactId: string, reason: string, key: string) => call<unknown>(s, "POST", `/contacts/${id(contactId)}/restore`, { key, body: { confirm: true, reason } }),
  /** ลบข้อมูลส่วนบุคคลแบบรอ 7 วัน (erase.ts) */
  ...eraseOps(call),
  /** op companies.update */
  updateCompany: (s: Scope, companyId: string, body: Record<string, unknown>, key: string) => call<unknown>(s, "PATCH", `/companies/${id(companyId)}`, { key, body }),
  /** op companies.setOwner — visible:false = โอนแล้วตัวเองมองไม่เห็น */
  setCompanyOwner: (s: Scope, companyId: string, userId: string, key: string) => call<{ visible: boolean }>(s, "PUT", `/companies/${id(companyId)}/owner`, { key, body: { userId } }),
  /** op companies.archive / companies.restore */
  archiveCompany: (s: Scope, companyId: string, reason: string, key: string) => call<unknown>(s, "POST", `/companies/${id(companyId)}/archive`, { key, body: { confirm: true, reason } }),
  restoreCompany: (s: Scope, companyId: string, reason: string, key: string) => call<unknown>(s, "POST", `/companies/${id(companyId)}/restore`, { key, body: { confirm: true, reason } }),
  /** op activities.log (TASK) — งานติดตามใหม่ · ต้องผูก ผู้ติดต่อ/ดีล/บริษัท อย่างน้อยหนึ่ง */
  newTask: (s: Scope, body: { type: "CALL" | "MEETING" | "TASK"; title: string; dueAt: string; contactId?: string; dealId?: string }, key: string) => call<unknown>(s, "POST", "/activities", { key, body }),
  /** op activities.log (NOTE) ของลูกค้า/บริษัท */
  noteOn: (s: Scope, on: { contactId?: string; companyId?: string }, text: string, key: string) => call<unknown>(s, "POST", "/activities", { key, body: { type: "NOTE", title: text.split("\n")[0]!.trim().slice(0, 120), body: text, ...on } }),
  /** op activities.calls.prompt */
  callPrompt: (s: Scope, contactId: string, dealId?: string) => call<CallPrompt>(s, "GET", "/activities/calls/prompt", { query: { contactId, dealId } }),
  /** op activities.calls.log — รหัสกันซ้ำสร้างตอนเปิดแผ่น ส่งซ้ำข้ามวันก็ยังแถวเดียว */
  callLog: (s: Scope, body: Record<string, unknown>, key: string) => call<{ activityId: string }>(s, "POST", "/activities/calls", { key, body }),
  // ───────── C5 ส่วน ก ─────────
  /** op search — ลูกค้า/บริษัท/ดีล ไม่เกิน 10 ต่อกลุ่ม */
  search: async (s: Scope, q: string, signal?: AbortSignal): Promise<Hit[]> => hitsOf(await call<ApiSearch>(s, "GET", "/search", { query: { q, take: "10" }, signal })),
  /** op activities.list (ไม่ส่ง status = เพิ่มล่าสุดก่อน) — แถบเวลาของดีล/ลูกค้า · `told` = เซิร์ฟเวอร์รุ่นที่ตอบ 404 เองเมื่อมองไม่เห็นลูกค้า/ดีล ⇒ "ว่าง" = ว่างจริง */
  activities: async (s: Scope, q: { dealId?: string; contactId?: string; type?: string; cursor?: string; /** เฉพาะแถวที่เราเป็นคนบันทึก */ scope?: "mine" }, signal?: AbortSignal): Promise<{ items: Act[]; next: string | null; told?: true }> => {
    const r = await call<{ items: ApiAct[]; nextCursor: string | null; viewerCan?: unknown }>(s, "GET", "/activities", { query: { ...q, take: "30" }, signal });
    return { items: r.items.map(actOf), next: r.nextCursor, ...(r.viewerCan ? { told: true as const } : {}) };
  },
  /** op contacts.brief — เห็นลูกค้าคนนี้ไหม (การ์ดย่อ ไม่มีเบอร์/อีเมล · ไม่ใช่การเปิดดูข้อมูลติดต่อ) */
  seesContact: async (s: Scope, contactId: string, signal?: AbortSignal): Promise<boolean> => (await call<Items<unknown>>(s, "GET", "/contacts/brief", { query: { ids: contactId }, signal })).items.length > 0,
  /** op deals.get อย่างเดียว (อ่านของจริงก่อนแทนที่รายการสินค้าทั้งชุด) */
  dealNow: async (s: Scope, dealId: string): Promise<Deal> => dealOf(await call<ApiDeal>(s, "GET", `/deals/${id(dealId)}`)),
  /** op deals.update — เฉพาะช่องที่แก้ */
  updateDeal: (s: Scope, dealId: string, body: { title?: string; valueSatang?: number; expectedCloseAt?: string | null; forecastCategory?: Forecast }, key: string) => call<unknown>(s, "PATCH", `/deals/${id(dealId)}`, { key, body }),
  /** op deals.reassign — 409 approval_required = ยื่นคำขอแล้ว ดีลยังไม่เปลี่ยน */
  assignDeal: (s: Scope, dealId: string, ownerUserId: string, key: string) => call<unknown>(s, "PUT", `/deals/${id(dealId)}/owner`, { key, body: { ownerUserId } }),
  /** op deals.pipeline.set (ผู้จัดการขึ้นไป) — ไปขั้นแรกของสายงานใหม่ */
  setPipeline: (s: Scope, dealId: string, pipelineId: string, key: string) => call<unknown>(s, "PUT", `/deals/${id(dealId)}/pipeline`, { key, body: { pipelineId } }),
  /** op deals.reopen (ผู้จัดการขึ้นไป · ต้อง confirm + เหตุผล) */
  reopenDeal: (s: Scope, dealId: string, body: { stageId: string; reason: string }, key: string) => call<unknown>(s, "POST", `/deals/${id(dealId)}/reopen`, { key, body: { confirm: true, ...body } }),
  /** op deals.delete (ต้อง confirm + เหตุผล) */
  deleteDeal: (s: Scope, dealId: string, reason: string, key: string) => call<unknown>(s, "DELETE", `/deals/${id(dealId)}`, { key, body: { confirm: true, reason } }),
  /** op deals.quote / deals.invoice — created:false = มีใบเดิมอยู่แล้ว · 🔴 เนื้อคงที่ต่อดีล (dealMoney.ts DOC_BODY) รหัสกันซ้ำจึงคงเดิมเมื่อไม่รู้ผล */
  issueDoc: (s: Scope, dealId: string, doc: "quote" | "invoice", body: object, key: string) => call<{ created?: boolean }>(s, "POST", `/deals/${id(dealId)}/${doc === "quote" ? "quotation" : "invoice"}`, { key, body }),
  /** op deals.lines.set — แทนที่ทั้งชุด · 409 approval_required = ยื่นขออนุมัติแล้ว รายการเดิมยังใช้อยู่ */
  setLines: (s: Scope, dealId: string, body: object, key: string) => call<unknown>(s, "PUT", `/deals/${id(dealId)}/lines`, { key, body }),
};
/** ช่องที่ไม่ใช้ห้ามส่ง (null นับว่าส่ง) */
export type NewDeal = { pipelineId: string; title: string; contactId: string; valueSatang?: number; expectedCloseAt?: string };

export type CrmSystem = { id: string; title: string };
/** ระบบ CRM ของร้าน (ทะเบียนเดียวกับแถบบน · GET secretary/systems) — ยังไม่มี op กลางที่คืน systemId ให้แอป */
export async function crmSystems(tenantId: string): Promise<CrmSystem[]> {
  const r = await withDeadline(CALL_MS, () => api<{ items?: { code: string; href: string; label: string }[] }>("/api/mobile/secretary/systems", { tenantId }));
  return (r.items ?? []).flatMap((x) => {
    const m = x.code === "CRM" ? /^\/app\/sys\/([^/?#]+)/.exec(x.href) : null;
    return m ? [{ id: decodeURIComponent(m[1]!), title: systemTitle(x.label) }] : [];
  });
}

/** เปิดด้วยระบบที่รู้ · ไม่รู้ (ลิงก์ตรง) = ไล่ระบบ CRM ของร้านจนเจอ — เข้าไม่ได้/ไม่พบ/ยังเป็นรุ่นเดิม = ไประบบถัดไป */
export async function openIn<T>(tenantId: string, sys: string | null, go: (s: Scope) => Promise<T>): Promise<{ systemId: string; value: T }> {
  if (sys) return { systemId: sys, value: await go({ tenantId, systemId: sys }) };
  let last: unknown = new ApiError(404, "not_found", crmTranslate(getLang(), "noSystem"));
  for (const x of await crmSystems(tenantId)) {
    try {
      return { systemId: x.id, value: await go({ tenantId, systemId: x.id }) };
    } catch (e) {
      if (statusOf(e) !== 404 && statusOf(e) !== 403 && codeOf(e) !== "crm_v2_disabled") throw e;
      last = e;
    }
  }
  throw last;
}

/** ร้าน + ระบบ CRM ที่เปิดใช้ + รหัสของตัวเอง + ชื่อระบบบนหัวจอ — จอใหม่ทุกจอเริ่มจากตรงนี้ (op deals.owners.list เป็นตัวพิสูจน์ว่าเปิดระบบได้) */
export type Home = { scope: Scope; me: string | null; title: string };
export async function resolveHome(tenantId: string, sys: string | null): Promise<Home> {
  const r = await openIn(tenantId, sys, (s) => crmApi.me(s));
  const title = await crmSystems(tenantId).then((all) => all.find((x) => x.id === r.systemId)?.title ?? "CRM", () => "CRM");
  return { scope: { tenantId, systemId: r.systemId }, me: r.value, title };
}
