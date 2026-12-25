// ประตูแอปของ CRM — /api/mobile/v1/crm/* (CONTRACT 8.1 · สัญญา: ledger/native-plan/crm/briefs/C2a-notes.md)
// TODO(B5): เปลี่ยนไปใช้ตัวเรียก API กลางเมื่อฐานส่ง — จุดเดียวคือฟังก์ชัน `send` ข้างล่าง (เหตุผลเดียวกับ features/kanban/api.ts)
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getToken } from "@/src/lib/session";
import type { Board } from "./dealsStore";
import type { DealFetch } from "./dealStore";
import type { MoveBody } from "./moves";
import { CALL_MS, codeOf, inProgress, statusOf, withDeadline } from "./net";
import { crmTranslate } from "./strings";
import { boardOf, dealOf, dialable, foundOf, systemTitle, tasksOf, type ApiActivity, type ApiBoard, type ApiDeal, type ApiFound, type ApiPipeline, type Found, type LostReason, type StageField } from "./wire";

export class CrmApiError extends ApiError {
  constructor(
    status: number,
    code: string,
    messageTh?: string,
    readonly messageEn?: string,
    readonly hint?: string,
  ) {
    super(status, code, messageTh);
  }
}

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง (Hermes ไม่มี crypto.randomUUID · ใช้กันซ้ำเท่านั้น ไม่ใช่ความลับ) */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `crm-${Date.now().toString(36)}-${r()}${r()}`;
}

/** ร้าน + ระบบ CRM ที่เปิดอยู่ — จับไว้ตอนเปิดจอ (สลับร้านกลางทาง คำสั่งที่ค้างต้องไปร้านเดิม) */
export type Scope = { tenantId: string; systemId: string };
type Method = "GET" | "POST" | "PUT";
type CallOpts = { query?: Record<string, string | undefined>; body?: unknown; key?: string };

const call = <T,>(scope: Scope, method: Method, path: string, o: CallOpts = {}): Promise<T> => withDeadline(CALL_MS, (signal) => send<T>(scope, method, path, o, signal));

async function send<T>(scope: Scope, method: Method, path: string, o: CallOpts, signal: AbortSignal): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": scope.systemId, "x-tenant-id": scope.tenantId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const q = Object.entries(o.query ?? {}).flatMap(([k, v]) => (v ? [[k, v]] : []));
  const qs = q.length ? `?${new URLSearchParams(q).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/crm${path}${qs}`, { method, headers, signal, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string; hint?: string } } | null;
  if (!res.ok || !json) throw new CrmApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en, json?.error?.hint);
  return json.data as T;
}

/** ขาดสิทธิ์ของปุ่มนั้น (ไม่ใช่แค่ดีลใบนี้) */
export const isDenied = (e: unknown): boolean => codeOf(e) === "scope_missing";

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
  const own = lang === "en" ? (e instanceof CrmApiError ? e.messageEn : undefined) : e.detail;
  // ข้อความที่เขียนให้ผู้เชื่อมต่อ API ห้ามถึงจอ
  return own && !/\b(GET|POST|PATCH|PUT|DELETE) \/|API key|confirm: true/.test(own) ? own : crmTranslate(lang, e.status === 403 ? "noRight" : "failed");
}

/** เปิดจอไม่สำเร็จ — `offline` = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีคำตอบกลับมาเลย) */
export type LoadFail = { text: string; offline: boolean };
export function loadFail(e: unknown): LoadFail {
  const down = e instanceof ApiError && e.status >= 500;
  return { text: down ? crmTranslate(getLang(), "loadFailed") : crmErrorText(e), offline: !(e instanceof ApiError) };
}

const id = encodeURIComponent;
type Items<T> = { items: T[] };

export const crmApi = {
  /** op deals.board — ไม่ส่ง owner = ทุกดีลที่คนนี้เห็น */
  board: async (s: Scope, owner?: string): Promise<Board> => boardOf(await call<ApiBoard>(s, "GET", "/deals/board", { query: { owner } })),
  /** op deals.owners.list → รหัสของตัวเอง (null = ไม่อยู่ในรายชื่อ) */
  me: async (s: Scope): Promise<string | null> => (await call<Items<{ id: string; me: boolean }>>(s, "GET", "/deals/owners")).items.find((x) => x.me)?.id ?? null,
  /** op deals.get + activities.list (งานที่ค้างของดีล · อ่านไม่ได้ = ไม่แสดงหมวดงาน) */
  deal: async (s: Scope, dealId: string): Promise<DealFetch> => {
    const [d, a] = await Promise.all([
      call<ApiDeal>(s, "GET", `/deals/${id(dealId)}`),
      call<Items<ApiActivity>>(s, "GET", "/activities", { query: { dealId, status: "pending", take: "100" } }).catch((e: unknown) => {
        if (statusOf(e) === 403) return null;
        throw e;
      }),
    ]);
    return { deal: dealOf(d), tasks: a ? tasksOf(a.items) : null };
  },
  /** op contacts.get — ใช้เบอร์อย่างเดียว · มองไม่เห็น/ถูกปิด = null · 🔴 ไม่เก็บลงเครื่อง */
  phone: async (s: Scope, contactId: string): Promise<string | null> => dialable((await call<{ contact?: { phone?: string | null } }>(s, "GET", `/contacts/${id(contactId)}`)).contact?.phone),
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
