// app-profile.ts — คำตอบเรื่องสมาชิกทางประตูแอป ประกอบจากรายชื่อช่องที่หน้าเว็บแสดงให้คนเดียวกัน (native B1-R2 · B1-R3)
//
// 🔴 ทุกชั้นประกอบด้วย `pick` จากรายชื่อช่อง — ช่องที่บริการเพิ่มทีหลังไม่ออกจนกว่าจะมีคนเติมที่นี่ (ข้อสอบ APPGW-13.9/13.10 ตรึงรายชื่อไว้)
//    ตัดทั้งช่อง: `partyId` · `referredById` · `attribution` · `history[].data` (id/ข้อมูลภายในที่หน้าเว็บไม่วาด)
// 🔴 `getMember360` ตัดสินฟิลด์อ่อนไหวให้ `sections` แล้ว แต่ `profile` · `identities` · `history` คืนค่าดิบ ⇒ ใช้คำตัดสินชุดเดิมจาก `sections`:
//    ช่องของ `profile` ออกได้ต่อเมื่อฟิลด์ชื่อเดียวกันแสดงอยู่ · ฟิลด์ที่ร้านไม่มีในเลย์เอาต์ = เว็บไม่แสดง = null
// `name` อยู่ที่หัวหน้าเว็บเสมอ แต่ถ้ามีเบอร์/อีเมลที่คนนี้ดูไม่ได้ → รหัสสมาชิก (`app-contact.ts`)

import type { AppOpen } from "@/lib/api/app-access";
import { cover, coverContact, coverNames, fieldGate, type HiddenContact } from "./app-contact";
import { maskExternalId } from "./serialize";

type Filter = NonNullable<AppOpen["filter"]>;
type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
/** เฉพาะช่องที่ระบุ และเฉพาะค่าเดี่ยว — ช่องที่เป็น object/รายการต้องประกอบเอง (null คงเป็น null) */
function pick(v: unknown, keys: readonly string[]): Row {
  const r = (v ?? {}) as Row;
  return Object.fromEntries(keys.filter((k) => r[k] !== undefined && (r[k] === null || typeof r[k] !== "object")).map((k) => [k, r[k]]));
}
const pickOrNull = (v: unknown, keys: readonly string[]): Row | null => (v ? pick(v, keys) : null);

/** ช่องของ `profile` ที่เว็บแสดงผ่าน `sections` เท่านั้น (ชื่อเดียวกับ key ของฟิลด์ระบบ) */
const BY_SECTION = ["firstName", "lastName", "nickname", "phone", "email", "birthDate", "gender", "source"] as const;
const PROFILE = ["id", "memberCode", "phoneMasked", "status", "ownerUserId", "ownerName", "homeUnitId", "referralCode", "createdAt"] as const;
const TIER = ["id", "key", "name", "color"] as const;

/** รูปโค้ดของ voucher (`V-…`) และเลขบัตรกำนัล (`GC-…`) — แถว "ได้รับ voucher" มีโค้ดในข้อความอย่างเดียว ไม่มีใน `data` */
const CODE = /\b(?:V|GC)-[A-Z0-9]{4,}\b/g;

/** ไทม์ไลน์: โค้ด voucher/เลขบัตรกำนัล · id ของช่องทาง · เบอร์/อีเมลที่ดูไม่ได้ ในข้อความปิดบัง (เข้มกว่าแท็บประวัติบนเว็บ) */
function historyRow(h: Row, externalIds: string[], hidden: HiddenContact): Row {
  const d = (h.data ?? {}) as Row;
  const codes = h.module === "voucher" || h.module === "giftcard" ? [d.code, d.number].filter((c): c is string => typeof c === "string" && c.length > 0) : null;
  const hide = (v: unknown): unknown => {
    if (typeof v !== "string") return null;
    let s = [...(codes ?? []), ...externalIds].reduce((t, c) => t.replaceAll(c, maskExternalId(c)), v);
    if (codes) s = s.replace(CODE, maskExternalId);
    return coverContact(s, hidden);
  };
  return {
    ...pick(h, ["id", "at", "kind", "module", "type"]),
    title: hide(h.title),
    summary: hide(h.summary),
    badge: hide(h.badge),
    ref: pickOrNull(h.ref, ["type", "id", "href"]),
    unit: pickOrNull(h.unit, ["id", "name"]),
    actor: pickOrNull(h.actor, ["id", "name"]),
  };
}

export const profileAsOnWeb: Filter = async (data, { actor }) => {
  const m = data as Row;
  const p = (m.profile ?? {}) as Row;
  const id = String(p.id ?? "");
  const text = (k: string): string[] => (typeof p[k] === "string" && p[k] ? [p[k] as string] : []);
  const gate = fieldGate(actor);
  const hidden: HiddenContact = { phone: (await gate("phone", id)) === false ? text("phone") : null, email: (await gate("email", id)) === false ? text("email") : null };
  /** ค่าดิบที่ปิดในค่าของฟิลด์อื่น (ชื่อจริงที่กรอกเป็นเบอร์) */
  const raw = [...(hidden.phone ?? []), ...(hidden.email ?? [])];
  const coverRaw = (v: unknown): unknown => (typeof v === "string" ? raw.reduce(cover, v) : v);

  const sections = rows(m.sections).map((s): Row => ({
    ...pick(s, ["id", "key", "label", "sensitive", "isSystem", "sortOrder", "columns", "visible"]),
    fields: s.visible !== true ? [] : rows(s.fields).map((f): Row => {
      const own = f.key === "phone" || f.key === "email"; // ฟิลด์ของมันเอง: `hidden` ตัดสินแล้ว
      const value = Array.isArray(f.value) ? strings(f.value) : f.value !== null && typeof f.value === "object" ? null : f.value;
      return {
        ...pick(f, ["id", "key", "label", "type"]),
        hidden: f.hidden !== false,
        value: f.hidden !== false ? null : own ? value : Array.isArray(value) ? value.map(coverRaw) : coverRaw(value),
        display: own ? f.display : coverRaw(f.display),
      };
    }),
  }));
  const shown = new Set(sections.flatMap((s) => rows(s.fields)).filter((f) => f.hidden === false).map((f) => f.key));
  const name = String(p.name ?? "");
  const externalIds = rows(m.identities).map((i) => String(i.externalId ?? "")).filter((x) => x.length >= 6);
  /** ชื่อของช่องทางเข้มกว่าข้อความอื่น: มี id ของช่องทาง หรือเบอร์/อีเมลที่โปรไฟล์ไม่แสดง (รวมร้านที่ไม่มีฟิลด์นั้น) = null */
  const unshown = (["phone", "email"] as const).filter((k) => !shown.has(k)).flatMap(text);
  const channelName = (v: unknown, own: string): unknown =>
    typeof v === "string" && [own, ...unshown].reduce(cover, coverContact(v, hidden)) !== v ? null : (v ?? null);
  const tier = (m.tier ?? {}) as Row;

  return {
    profile: {
      ...pick(p, PROFILE),
      name: coverContact(name, hidden) === name ? name : p.memberCode,
      ...Object.fromEntries(BY_SECTION.map((k) => [k, shown.has(k) ? (k === "phone" || k === "email" ? (p[k] ?? null) : (coverRaw(p[k]) ?? null)) : null])),
      tags: strings(p.tags),
      owner: pickOrNull(p.owner, ["name"]),
      homeUnit: pickOrNull(p.homeUnit, ["id", "name"]),
      tier: pickOrNull(p.tier, TIER),
    },
    sections,
    stats: pick(m.stats, ["spent12mSatang", "visits12m", "points", "totalSpentSatang", "visitCount", "lastActivityAt", "vouchers", "reviewAvg"]),
    tier: { current: pickOrNull(tier.current, TIER), next: pickOrNull(tier.next, TIER), progressToNext: pickOrNull(tier.progressToNext, ["field", "current", "target", "pct"]) },
    identities: rows(m.identities).map((i) => ({
      ...pick(i, ["id", "channel", "channelLabel", "verified", "linkedBy", "linkedAt", "lastSeenAt"]),
      externalId: maskExternalId(String(i.externalId ?? "")),
      displayName: channelName(i.displayName, String(i.externalId ?? "")),
    })),
    consents: rows(m.consents).map((c) => pick(c, ["channel", "channelLabel", "granted", "source", "policyVersion", "grantedAt", "revokedAt"])),
    connections: pick(m.connections, ["chat", "crm", "account", "kanbanCards"]),
    counters: pick(m.counters, ["reviewAvg", "visits"]),
    history: rows(m.history).map((h) => historyRow(h, externalIds, hidden)),
    ...pick(m, ["mergedIntoId"]),
    referrals: pick(m.referrals, ["code", "referred", "converted"]),
  };
};

/** `members.list` · `members.search` · `members.brief`: `{ items, … }` ที่แต่ละแถวมี id · name · memberCode */
export const namesAsAllowed: Filter = async (data, { actor }) => {
  const d = data as Row & { items: unknown[] };
  return { ...d, items: await coverNames(actor, d.items) };
};

/**
 * voucher ของสมาชิกหนึ่งคน = ช่องที่การ์ด Voucher ในแท็บ "กระเป๋าสิทธิ์" (`components/member/MemberWallet.tsx`) กับหน้า "โปรโมชัน › Voucher" วาด
 * 🔴 โค้ดปิดบังทุกบทบาท: แท็บกระเป๋าสิทธิ์ไม่แสดงโค้ดให้ใครเลย
 */
export const vouchersAsOnWeb: Filter = (data) => {
  const d = data as Row;
  return {
    items: rows(d.items).map((v) => ({ ...pick(v, ["id", "name", "kind", "value", "origin", "status", "expiresAt", "usedAt"]), code: maskExternalId(String(v.code ?? "")) })),
    ...pick(d, ["total"]),
  };
};
