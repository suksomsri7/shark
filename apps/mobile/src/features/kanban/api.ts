// ประตูแอปของบอร์ดงาน — /api/mobile/v1/kanban/* (CONTRACT 8.1)
// TODO(B5): เปลี่ยนไปใช้ตัวเรียก API กลางเมื่อฐานส่ง — จุดเดียวคือฟังก์ชัน `call` ข้างล่าง
//   ทำไมไม่ใช้ `api()` ของ client.ts ตรง ๆ: ใส่ header เพิ่มไม่ได้ (X-Shark-System · Idempotency-Key) และอ่าน error แบบ { error: "รหัส" }
//   แต่ซองของประตูนี้คือ { error: { code, message_th, message_en } }
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getTenantId, getToken } from "@/src/lib/session";
import type { Anchors, BoardRole, KbCard, KbColumn } from "./model";
import { kbTranslate } from "./strings";

export class KanbanApiError extends ApiError {
  messageEn?: string;
  constructor(status: number, code: string, messageTh?: string, messageEn?: string) {
    super(status, code, messageTh);
    this.messageEn = messageEn;
  }
}

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง (Hermes ไม่มี crypto.randomUUID · ใช้กันซ้ำเท่านั้น ไม่ใช่ความลับ) */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `kb-${Date.now().toString(36)}-${r()}${r()}`;
}

type CallOpts = { systemId: string; query?: Record<string, string>; body?: unknown; key?: string };

async function call<T>(method: "GET" | "POST", path: string, o: CallOpts): Promise<T> {
  const [token, tenantId] = await Promise.all([getToken(), getTenantId()]);
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": o.systemId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (tenantId) headers["x-tenant-id"] = tenantId;
  if (method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const qs = o.query ? `?${new URLSearchParams(o.query).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/kanban${path}${qs}`, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string } } | null;
  if (!res.ok || !json) throw new KanbanApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en);
  return json.data as T;
}

/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา (ข้อความของเซิร์ฟเวอร์มาก่อน เช่น "คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน") */
export function kbErrorText(e: unknown): string {
  const lang = getLang();
  if (!(e instanceof ApiError)) return kbTranslate(lang, "offline");
  if (e.status === 401) return kbTranslate(lang, "signedOut");
  const own = lang === "en" ? (e instanceof KanbanApiError ? e.messageEn : undefined) : e.detail;
  return own || kbTranslate(lang, "failed");
}

/** เปิดจอไม่สำเร็จ — `offline` = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีคำตอบกลับมาเลย) */
export type KbLoadFail = { text: string; offline: boolean };
export function kbLoadFail(e: unknown): KbLoadFail {
  const down = e instanceof ApiError && e.status >= 500; // เซิร์ฟเวอร์ล้ม: ข้อความกลาง ๆ ไม่ใช้ข้อความระบบ
  return { text: down ? kbTranslate(getLang(), "loadFailed") : kbErrorText(e), offline: !(e instanceof ApiError) };
}

const id = encodeURIComponent;

// ───────── ชนิดของคำตอบ (src/lib/modules/kanban/api/serialize.ts — เฉพาะช่องที่จอใช้) ─────────
export type ApiBoard = { id: string; name: string; unitId: string | null; cardCount: number; starred: boolean };
type ApiCard = KbCard & { columnId: string };
type ApiColumn = Omit<KbColumn, "cards"> & { cards: ApiCard[] };
type ApiBoardOpen = ApiBoard & { role: BoardRole; columns: ApiColumn[] };
type ApiTable = { rows: { assignees: { userId: string; name: string }[] }[] };

// 🔴 ตัด description ทิ้งตั้งแต่ตรงนี้ (ค่าที่คืนอาจเป็น HTML — ห้ามเรนเดอร์)
const slim = (k: ApiCard): KbCard => ({
  id: k.id,
  title: k.title,
  dueAt: k.dueAt ?? null,
  completedAt: k.completedAt ?? null,
  labels: Array.isArray(k.labels) ? k.labels : [],
  assigneeUserId: k.assigneeUserId ?? null,
});

export const kanbanApi = {
  /** op boards.list */
  boards: (systemId: string) => call<ApiBoard[]>("GET", "/boards", { systemId }),
  /** op boards.get */
  board: async (systemId: string, boardId: string): Promise<{ id: string; name: string; role: BoardRole; columns: KbColumn[] }> => {
    const b = await call<ApiBoardOpen>("GET", `/boards/${id(boardId)}`, { systemId });
    return { id: b.id, name: b.name, role: b.role, columns: b.columns.map((x) => ({ id: x.id, name: x.name, isDoneColumn: x.isDoneColumn, cards: x.cards.map(slim) })) };
  },
  /** op labels.list — ใช้สีของป้าย (boards.get คืนแค่ชื่อป้าย) */
  labels: (systemId: string, boardId: string) => call<{ name: string; color: string }[]>("GET", `/boards/${id(boardId)}/labels`, { systemId }),
  /** op boards.table — ใช้ชื่อผู้รับผิดชอบ (boards.get คืนแค่ userId) */
  people: async (systemId: string, boardId: string): Promise<{ userId: string; name: string }[]> => {
    const r = await call<ApiTable>("GET", `/boards/${id(boardId)}/table`, { systemId, query: { pageSize: "500" } });
    return r.rows.flatMap((x) => x.assignees);
  },
  /** op cards.move */
  move: (systemId: string, cardId: string, toColumnId: string, anchors: Anchors, key: string) =>
    call<{ columnId: string; completedAt: string | null }>("POST", `/cards/${id(cardId)}/move`, { systemId, key, body: { toColumnId, ...anchors } }),
  /** op cards.create */
  create: async (systemId: string, boardId: string, columnId: string, title: string, key: string): Promise<KbCard> =>
    slim(await call<ApiCard>("POST", `/boards/${id(boardId)}/cards`, { systemId, key, body: { columnId, title } })),
};

export type KanbanSystem = { id: string; label: string };

/** ระบบบอร์ดงานของร้านที่เปิดอยู่ (ทะเบียนเดียวกับแถบบน · GET secretary/systems) — ยังไม่มี op กลางที่คืน systemId ให้แอป */
export async function kanbanSystems(): Promise<KanbanSystem[]> {
  const r = await api<{ items?: { code: string; href: string; label: string }[] }>("/api/mobile/secretary/systems");
  return (r.items ?? []).flatMap((x) => {
    const m = x.code === "KANBAN" ? /^\/app\/sys\/([^/?#]+)/.exec(x.href) : null;
    return m ? [{ id: decodeURIComponent(m[1]!), label: x.label }] : [];
  });
}
