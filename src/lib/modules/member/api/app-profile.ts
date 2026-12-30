// app-profile.ts — คำตอบเรื่องสมาชิกทางประตูแอป ประกอบจากรายชื่อช่องที่หน้าเว็บแสดงให้คนเดียวกัน (native B1-R2…R4)
//
// 🔴 ทุกชั้นประกอบด้วย `pick` จากรายชื่อช่อง — ช่องที่บริการเพิ่มทีหลังไม่ออกจนกว่าจะมีคนเติมที่นี่ (ข้อสอบ APPGW-13.9/13.10 ตรึงรายชื่อไว้)
//    ตัดทั้งช่อง: `partyId` · `referredById` · `attribution` · `history[].data` (id/ข้อมูลภายในที่หน้าเว็บไม่วาด)
// 🔴 `getMember360` ตัดสินฟิลด์อ่อนไหวให้ `sections` แล้ว แต่ `profile` · `identities` · `history` คืนค่าดิบ ⇒ ใช้คำตัดสินชุดเดิมจาก `sections`:
//    ช่องของ `profile` ออกได้ต่อเมื่อฟิลด์ชื่อเดียวกันแสดงอยู่ · ฟิลด์ที่ร้านไม่มีในเลย์เอาต์ = เว็บไม่แสดง = null
// `name` อยู่ที่หัวหน้าเว็บเสมอ แต่ถ้ามีเบอร์/อีเมลที่คนนี้ดูไม่ได้ → รหัสสมาชิก (`app-contact.ts`)

import type { AppOpen } from "@/lib/api/app-access";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { briefFor } from "../profile";
import { memberActorOf, memberCtxOf } from "./actor";
import { cover, coverContact, coverOwn, hiddenContacts, linkedNames, shownName, viewerOf, type HiddenContact } from "./app-contact";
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

/** ไทม์ไลน์ (ทุกโมดูล — Journey เขียนโค้ด voucher ลงแถวของตัวเอง): โค้ด voucher/เลขบัตรกำนัล · id ของช่องทาง · เบอร์/อีเมลที่ดูไม่ได้ ในข้อความปิดบัง (เข้มกว่าแท็บประวัติบนเว็บ) */
function historyRow(h: Row, externalIds: string[], hidden: HiddenContact): Row {
  const d = (h.data ?? {}) as Row;
  // `data.code` ของโมดูลอื่นไม่ใช่โค้ดที่ใช้แลก (แถวซื้อออนไลน์ = เลขออเดอร์) — โค้ด voucher ในข้อความของทุกแถวจับด้วย CODE ข้างล่าง
  const codes = (h.module === "voucher" || h.module === "giftcard" ? [d.code, d.number] : []).filter((c): c is string => typeof c === "string" && c.length >= 4);
  const hide = (v: unknown): unknown => {
    if (typeof v !== "string") return null;
    const s = [...codes, ...externalIds].reduce((t, c) => t.replaceAll(c, maskExternalId(c)), v);
    return coverContact(s.replace(CODE, maskExternalId), hidden);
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
  const viewer = viewerOf(actor);
  const who = { id, homeUnitId: typeof p.homeUnitId === "string" ? p.homeUnitId : null };
  const stored = (await hiddenContacts(actor, viewer, [id]))(id);
  const denied = async (k: "phone" | "email") => ((await viewer.can(k, who)) === false ? [...new Set([...(stored[k] ?? []), ...text(k)])] : null);
  const hidden: HiddenContact = { phone: await denied("phone"), email: await denied("email"), also: stored.also };
  const own = (v: unknown): unknown => (typeof v === "string" ? coverOwn(v, hidden) : v);
  const linkKeys = await viewer.memberLinks();
  const linkIds = rows(m.sections).filter((s) => s.visible === true).flatMap((s) => rows(s.fields)).filter((f) => linkKeys.has(String(f.key)) && f.hidden === false && typeof f.value === "string").map((f) => f.value as string);
  const linked = await linkedNames(actor, viewer, linkIds);

  const sections = rows(m.sections).map((s): Row => ({
    ...pick(s, ["id", "key", "label", "sensitive", "isSystem", "sortOrder", "columns", "visible"]),
    fields: s.visible !== true ? [] : rows(s.fields).map((f): Row => {
      const head = pick(f, ["id", "key", "label", "type"]);
      const display = typeof f.display === "string" ? f.display : "";
      if (f.hidden !== false) return { ...head, hidden: true, value: null, display: "ซ่อน" };
      // ชี้ไปสมาชิกอีกคน: คำตัดสินเป็นของสมาชิกปลายทาง ไม่ใช่ของคนนี้
      if (linkKeys.has(String(f.key)) && f.value) {
        const name = linked.get(String(f.value));
        return { ...head, hidden: false, value: name === undefined ? null : f.value, display: name ?? "ซ่อน" };
      }
      // ปิดบังเพราะเห็นได้จากสวิตช์ "เห็นทุกสาขา" เท่านั้น (`contact-mask.ts`): บริการปิดแล้ว จอต้องรู้ว่าเป็นค่าปิดบัง ไม่ใช่ค่าว่าง
      if (f.masked === true) return { ...head, hidden: false, masked: true, value: null, display: own(display) };
      const value = Array.isArray(f.value) ? strings(f.value) : f.value !== null && typeof f.value === "object" ? null : f.value;
      const itself = f.key === "phone" || f.key === "email" || f.key === "phone2"; // ฟิลด์ของมันเอง: `hidden` ตัดสินแล้ว
      return { ...head, hidden: false, value: itself ? value : Array.isArray(value) ? value.map(own) : own(value), display: itself ? display : own(display) };
    }),
  }));
  const shown = new Set(sections.flatMap((s) => rows(s.fields)).filter((f) => f.hidden === false).map((f) => f.key));
  const externalIds = rows(m.identities).map((i) => String(i.externalId ?? "")).filter((x) => x.length >= 6);
  /** ชื่อของช่องทางเข้มกว่าข้อความอื่น: มี id ของช่องทาง หรือเบอร์/อีเมลที่โปรไฟล์ไม่แสดง (รวมร้านที่ไม่มีฟิลด์นั้น) = null */
  const unshown = (["phone", "email"] as const).filter((k) => !shown.has(k)).flatMap(text);
  const channelName = (v: unknown, externalId: string): unknown =>
    typeof v === "string" && [externalId, ...unshown].reduce(cover, coverContact(v, hidden)) !== v ? null : (v ?? null);
  const tier = (m.tier ?? {}) as Row;

  return {
    profile: {
      ...pick(p, PROFILE),
      name: shownName(p.name, p.memberCode, hidden),
      ...Object.fromEntries(BY_SECTION.map((k) => [k, shown.has(k) ? (k === "phone" || k === "email" ? (p[k] ?? null) : (own(p[k]) ?? null)) : null])),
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

const LIST_TIER = ["id", "key", "name", "color"] as const;

/** แถวสมาชิกในรายการ/การ์ดย่อ — ช่องรวมของ `MemberListRow` กับ `MemberBrief` (ช่องที่แถวไม่มี = ไม่ออก) */
async function memberRows(actor: Parameters<Filter>[1]["actor"], items: unknown): Promise<Row[]> {
  const list = rows(items);
  const viewer = viewerOf(actor);
  const hidden = await hiddenContacts(actor, viewer, list.map((r) => String(r.id ?? "")));
  const linkKeys = await viewer.memberLinks();
  const cells = (r: Row) => Object.entries((r.listFields ?? {}) as Row).filter((e): e is [string, string] => typeof e[1] === "string");
  const linked = await linkedNames(actor, viewer, list.flatMap(cells).filter(([k]) => linkKeys.has(k)).map(([, v]) => v));
  return list.map((r) => {
    const mine = hidden(String(r.id ?? ""));
    // คอลัมน์ LOOKUP → สมาชิกอื่น: บริการใส่ id มา ⇒ ชื่อของปลายทางที่เห็นได้ · มองไม่เห็น = ไม่มีคีย์นี้
    const listFields = (): Row => Object.fromEntries(cells(r).flatMap(([k, v]) => (linkKeys.has(k) ? (linked.has(v) ? [[k, linked.get(v)!]] : []) : [[k, coverOwn(v, mine)]])));
    return {
      ...pick(r, ["id", "memberCode", "phoneMasked", "status", "points", "spent12mSatang", "visits12m", "lastActivityAt"]),
      name: shownName(r.name, r.memberCode, mine),
      tier: pickOrNull(r.tier, LIST_TIER),
      ...("tags" in r ? { tags: strings(r.tags) } : {}),
      ...("homeUnit" in r ? { homeUnit: pickOrNull(r.homeUnit, ["id", "name"]) } : {}),
      ...("listFields" in r ? { listFields: listFields() } : {}),
      ...("upgradeHint" in r ? { upgradeHint: pickOrNull(r.upgradeHint, ["nextTierName", "shortfallSatang"]) } : {}),
    };
  });
}

/** `members.list` · `members.search` · `members.brief` */
export const namesAsAllowed: Filter = async (data, { actor }) => ({ items: await memberRows(actor, (data as Row).items), ...pick(data, ["total", "page", "take"]) });

/** การ์ดย่อของสมาชิกคนเดียว (`members.setTags`) */
export const briefAsAllowed: Filter = async (data, { actor }) => (await memberRows(actor, [data]))[0];

/**
 * `members.create`: ไม่คืน `partyId` (id ภายใน) · เจอคนซ้ำที่ผู้เรียกมองไม่เห็น (สาขาอื่น) = 409 ไม่มีการ์ด ไม่มี id
 * (บริการคืนการ์ดของคนซ้ำโดยไม่ตรวจสาขา — ยังไม่ได้เขียนอะไรในทางนี้ ⇒ `nothingWritten`)
 */
export const createdAsAllowed: Filter = async (data, { actor }) => {
  const d = data as Row;
  const head = pick(d, ["created", "customerId", "memberCode"]);
  if (d.created === true) return head;
  const seen = await briefFor(memberCtxOf(actor), memberActorOf(actor), [String(d.customerId ?? "")]);
  if (seen.length === 0) {
    throw nothingWritten(new ApiError(409, "duplicate", "เบอร์/อีเมลนี้เป็นสมาชิกอยู่แล้ว ให้ผู้จัดการตรวจ", "A member with this phone or email already exists. Ask a manager to check."));
  }
  return { ...head, duplicate: (await memberRows(actor, seen))[0] };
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
