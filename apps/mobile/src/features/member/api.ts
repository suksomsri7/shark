// ชั้นเรียกคำสั่งของจอสมาชิก (native M5a) — ทางเข้าแอป /api/mobile/v1/member/* (CONTRACT 8.1)
// ทำไมไม่ใช้ `api()` ของ client.ts ตรง ๆ: ใส่ header เพิ่มไม่ได้ (X-Shark-System · Idempotency-Key) และอ่านซองข้อผิดพลาด
//   { error: { code, message_th, message_en } } ไม่ได้ — แบบเดียวกับ features/kanban/api.ts (ดู REQUESTS: ขอตัวเรียกกลาง B5)
// ทุกคำสั่งมีรหัสคำสั่งเป็นค่าคงที่ใน `OP` (ตัวตรวจ ปุ่ม→คำสั่ง ค้นหาได้)
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getTenantId, getToken } from "@/src/lib/session";
import { mbTranslate } from "./strings";

type OpDef = { id: string; method: "GET" | "POST"; path: string };
const def = (id: string, method: OpDef["method"], path: string): OpDef => ({ id, method, path });

export const OP = {
  search: def("members.search", "GET", "/members/search"),
  brief: def("members.brief", "GET", "/members/brief"),
  get: def("members.get", "GET", "/members/{id}"),
  create: def("members.create", "POST", "/members"),
  layout: def("fields.layout", "GET", "/fields/layout"),
  stampProgress: def("stamps.progress", "GET", "/members/{id}/stamps"),
  stampCards: def("stamps.cards.list", "GET", "/stamps/cards"),
  stampAdd: def("stamps.add", "POST", "/members/{id}/stamps"),
  stampVoid: def("stamps.void", "POST", "/stamps/events/{id}/void"),
  quoteEarn: def("points.quoteEarn", "POST", "/points/quote-earn"),
  credit: def("points.credit", "POST", "/members/{id}/points/credit"),
  redemptions: def("rewards.redemptions.list", "GET", "/rewards/redemptions"),
  lookup: def("rewards.redemptions.lookup", "GET", "/rewards/redemptions/lookup"),
  fulfil: def("rewards.fulfil", "POST", "/rewards/redemptions/{id}/fulfil"),
  cancel: def("rewards.cancel", "POST", "/rewards/redemptions/{id}/cancel"),
  wallet: def("wallet.get", "GET", "/members/{id}/wallet"),
} as const;

export class MemberApiError extends ApiError {
  messageEn?: string;
  /** `error.hint` ของเซิร์ฟเวอร์ เช่น pin_required · pin_incorrect */
  hint?: string;
  constructor(status: number, code: string, messageTh?: string, messageEn?: string, hint?: string) {
    super(status, code, messageTh);
    this.messageEn = messageEn;
    this.hint = hint;
  }
}

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง · ลองใหม่ของการกดเดิมใช้ตัวเดิม */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `mb-${Date.now().toString(36)}-${r()}${r()}`;
}

type CallOpts = { systemId: string; params?: Record<string, string>; query?: Record<string, string>; body?: unknown; key?: string };

async function call<T>(op: OpDef, o: CallOpts): Promise<T> {
  const [token, tenantId] = await Promise.all([getToken(), getTenantId()]);
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": o.systemId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (tenantId) headers["x-tenant-id"] = tenantId;
  if (op.method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const path = op.path.replace(/\{(\w+)\}/g, (_m, k: string) => encodeURIComponent(o.params?.[k] ?? ""));
  const qs = o.query ? `?${new URLSearchParams(o.query).toString()}` : "";
  const res = await fetch(`${BASE_URL}/api/mobile/v1/member${path}${qs}`, { method: op.method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string; hint?: string } } | null;
  if (!res.ok || !json) throw new MemberApiError(res.status, json?.error?.code ?? "error", json?.error?.message_th, json?.error?.message_en, json?.error?.hint);
  return json.data as T;
}

/** 403/404 จากทางเข้า = ยังไม่มีสิทธิ์ (หรือคำสั่งยังไม่เปิดให้แอป) — ไม่ใช่จอพัง */
export function isDenied(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 403 || e.status === 404);
}

/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา */
export function mbErrorText(e: unknown): string {
  const lang = getLang();
  if (!(e instanceof ApiError)) return mbTranslate(lang, "offline");
  if (e.status === 401) return mbTranslate(lang, "signedOut");
  if (isDenied(e)) return mbTranslate(lang, "denied");
  const own = lang === "en" ? (e instanceof MemberApiError ? e.messageEn : undefined) : e.detail;
  return own || mbTranslate(lang, "failed");
}

// ───────── ชนิดของคำตอบ (เฉพาะช่องที่จอใช้ · ไม่ใช้ partyId / referredById / attribution) ─────────
export type Tier = { name: string; color?: string } | null;
export type MemberRow = { id: string; memberCode: string; name: string; phoneMasked: string; tier: Tier; points: number };
export type MemberFull = { id: string; memberCode: string; name: string; phoneMasked: string; tier: Tier; points: number };
export type WalletReward = { redemptionId: string; rewardName: string; qrCode: string; expiresAt: string | null };
export type Wallet = { points: number; rewards: WalletReward[]; giftSatang: number; giftCount: number };
export type StampCard = { id: string; name: string; slots: number; pinRequired: boolean; rewardKind: string; rewardPoints: number | null; active: boolean; staffOk: boolean };
export type StampProg = { cardId: string; stamps: number; slots: number; cycle: number };
export type Quote = { points: number; breakdown: { kind: string; points: number; note?: string }[] };
export type Redemption = { id: string; code: string; qrCode: string | null; rewardName: string; memberName: string; status: string; createdAt: string; expiresAt: string | null };
export type FieldDef = { id: string; key: string; label: string; type: string; required: boolean; isSystem: boolean; systemKey: string | null; sensitive: boolean; options: { choices?: { value: string; label: string }[] } };
export type Section = { id: string; key: string; label: string; sensitive: boolean; fields: FieldDef[] };

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const rowOf = (m: Raw): MemberRow => ({
  id: String(m.id),
  memberCode: String(m.memberCode ?? ""),
  name: String(m.name ?? ""),
  phoneMasked: String(m.phoneMasked ?? ""),
  tier: m.tier ? { name: String(m.tier.name), color: m.tier.color } : null,
  points: Number(m.points ?? 0),
});

export const memberApi = {
  /** op members.search */
  search: async (systemId: string, q: string): Promise<MemberRow[]> => {
    const r = await call<{ items: Raw[] }>(OP.search, { systemId, query: { q, take: "20" } });
    return (r.items ?? []).map(rowOf);
  },
  /** op members.brief — ป้ายของรายการ "เปิดล่าสุด" */
  brief: async (systemId: string, ids: string[]): Promise<MemberRow[]> => {
    if (ids.length === 0) return [];
    const r = await call<{ items: Raw[] }>(OP.brief, { systemId, query: { ids: ids.join(",") } });
    return (r.items ?? []).map(rowOf);
  },
  /** op members.get — เก็บเฉพาะช่องที่จอใช้ */
  get: async (systemId: string, id: string): Promise<MemberFull> => {
    const r = await call<Raw>(OP.get, { systemId, params: { id } });
    const p = r.profile ?? {};
    return { id: String(p.id ?? id), memberCode: String(p.memberCode ?? ""), name: String(p.name ?? ""), phoneMasked: String(p.phoneMasked ?? ""), tier: p.tier ? { name: String(p.tier.name), color: p.tier.color } : null, points: Number(r.stats?.points ?? 0) };
  },
  /** op wallet.get */
  wallet: async (systemId: string, id: string): Promise<Wallet> => {
    const r = await call<Raw>(OP.wallet, { systemId, params: { id } });
    const gifts = (Array.isArray(r.giftCards) ? r.giftCards : []).filter((g: Raw) => String(g.status ?? "ACTIVE").toUpperCase() === "ACTIVE");
    return {
      points: Number(r.points?.balance ?? 0),
      rewards: (Array.isArray(r.rewardsPending) ? r.rewardsPending : []).map((x: Raw) => ({ redemptionId: String(x.redemptionId), rewardName: String(x.rewardName ?? ""), qrCode: String(x.qrCode ?? ""), expiresAt: x.expiresAt ?? null })),
      giftSatang: gifts.reduce((s: number, g: Raw) => s + Number(g.balanceSatang ?? 0), 0),
      giftCount: gifts.length,
    };
  },
  /** op stamps.progress */
  stampProgress: async (systemId: string, id: string): Promise<StampProg[]> => {
    const r = await call<{ items: Raw[] }>(OP.stampProgress, { systemId, params: { id } });
    return (r.items ?? []).map((p) => ({ cardId: String(p.cardId), stamps: Number(p.stamps ?? 0), slots: Number(p.slots ?? 0), cycle: Number(p.cycle ?? 1) }));
  },
  /** op stamps.cards.list */
  stampCards: async (systemId: string): Promise<StampCard[]> => {
    const r = await call<{ items: Raw[] }>(OP.stampCards, { systemId });
    return (r.items ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ""),
      slots: Number(c.slots ?? 0),
      pinRequired: c.pinRequired === true,
      rewardKind: String(c.rewardKind ?? ""),
      rewardPoints: c.rewardKind === "POINTS" && Number(c.rewardConfig?.points) > 0 ? Number(c.rewardConfig.points) : null,
      active: c.active !== false,
      staffOk: c.ruleConfig?.allowStaffScan !== false,
    }));
  },
  /** op stamps.add */
  stampAdd: (systemId: string, id: string, cardId: string, pin: string | null, key: string) =>
    call<{ stamps: number; cycle: number; completed: boolean; eventId: string }>(OP.stampAdd, { systemId, params: { id }, key, body: { cardId, ...(pin ? { byPin: pin } : {}) } }),
  /** op stamps.void */
  stampVoid: (systemId: string, eventId: string, key: string) => call<{ voided: number }>(OP.stampVoid, { systemId, params: { id: eventId }, key, body: {} }),
  /** op points.quoteEarn — จำนวนแต้มคิดที่เซิร์ฟเวอร์เท่านั้น */
  quoteEarn: async (systemId: string, customerId: string, baht: number): Promise<Quote> => {
    const r = await call<Raw>(OP.quoteEarn, { systemId, body: { customerId, cart: { lines: [], netSatang: Math.round(baht * 100) } } });
    return { points: Number(r.points ?? 0), breakdown: Array.isArray(r.breakdown) ? r.breakdown.map((b: Raw) => ({ kind: String(b.kind ?? ""), points: Number(b.points ?? 0), note: typeof b.note === "string" ? b.note : undefined })) : [] };
  },
  /** op points.credit — คืน applied (มียอดคงเหลือ) หรือ pending (เข้าสายอนุมัติ) */
  credit: async (systemId: string, id: string, points: number, reason: string, key: string): Promise<{ pending: boolean; balance: number | null }> => {
    const r = await call<Raw>(OP.credit, { systemId, params: { id }, key, body: { points, reason } });
    return r.pending === true ? { pending: true, balance: null } : { pending: false, balance: typeof r.balance === "number" ? r.balance : null };
  },
  /** op rewards.redemptions.list */
  pending: async (systemId: string): Promise<Redemption[]> => {
    const r = await call<{ items: Raw[] } | Raw[]>(OP.redemptions, { systemId, query: { status: "PENDING", take: "100" } });
    const items = Array.isArray(r) ? r : ((r as { items?: Raw[] }).items ?? []);
    return items.map(redOf);
  },
  /** op rewards.redemptions.lookup — ไม่พบ = null */
  lookup: async (systemId: string, code: string): Promise<{ row: Redemption; status: string } | null> => {
    const r = await call<Raw | null>(OP.lookup, { systemId, query: { code } });
    if (!r?.redemption) return null;
    const row: Redemption = { id: String(r.redemption.id), code, qrCode: null, rewardName: String(r.reward?.name ?? ""), memberName: String(r.member?.name ?? ""), status: String(r.redemption.status), createdAt: String(r.redemption.createdAt ?? ""), expiresAt: r.redemption.expiresAt ?? null };
    return { row, status: row.status };
  },
  /** op rewards.fulfil */
  fulfil: (systemId: string, id: string, key: string) => call<{ ok: true }>(OP.fulfil, { systemId, params: { id }, key, body: {} }),
  /** op rewards.cancel */
  cancel: (systemId: string, id: string, reason: string, key: string) => call<{ ok: true }>(OP.cancel, { systemId, params: { id }, key, body: { reason } }),
  /** op fields.layout */
  layout: async (systemId: string): Promise<Section[]> => {
    const r = await call<{ sections: Raw[] }>(OP.layout, { systemId });
    return (r.sections ?? []).map((s) => ({
      id: String(s.id),
      key: String(s.key),
      label: String(s.label ?? ""),
      sensitive: s.sensitive === true,
      fields: (Array.isArray(s.fields) ? s.fields : []).map((f: Raw) => ({ id: String(f.id), key: String(f.key), label: String(f.label ?? ""), type: String(f.type), required: f.required === true, isSystem: f.isSystem === true, systemKey: f.systemKey ?? null, sensitive: f.sensitive === true, options: f.options ?? {} })),
    }));
  },
  /** op members.create — created:false = เบอร์/อีเมลซ้ำ (มี duplicate) */
  create: async (systemId: string, body: Record<string, unknown>, key: string): Promise<{ created: boolean; customerId: string; duplicate: MemberRow | null }> => {
    const r = await call<Raw>(OP.create, { systemId, key, body });
    return { created: r.created === true, customerId: String(r.customerId ?? r.duplicate?.id ?? ""), duplicate: r.duplicate ? rowOf(r.duplicate) : null };
  },
  /** สแกนบัตร: ใช้ทางเดิมจนกว่าจะมีคำสั่งแทน (ข้อยกเว้นเดียวของ /api/mobile/member/*) */
  scan: async (token: string): Promise<{ id: string }> => {
    const r = await api<{ member: { id: string } }>("/api/mobile/member/scan", { body: { token } });
    return { id: r.member.id };
  },
};

const redOf = (x: Raw): Redemption => ({ id: String(x.id), code: String(x.code ?? ""), qrCode: x.qrCode ?? null, rewardName: String(x.rewardName ?? ""), memberName: String(x.memberName ?? ""), status: String(x.status ?? "PENDING"), createdAt: String(x.createdAt ?? ""), expiresAt: x.expiresAt ?? null });

// ───────── ระบบสมาชิกของร้าน (ทะเบียนเดียวกับแถบบน · GET secretary/systems) ─────────
export async function memberSystemId(): Promise<string | null> {
  const r = await api<{ items?: { code: string; href: string }[] }>("/api/mobile/secretary/systems");
  for (const x of r.items ?? []) {
    const m = x.code === "MEMBER" ? /^\/app\/sys\/([^/?#]+)/.exec(x.href) : null;
    if (m) return decodeURIComponent(m[1]!);
  }
  return null;
}
