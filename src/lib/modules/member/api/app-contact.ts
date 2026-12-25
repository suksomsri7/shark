// app-contact.ts — "คนนี้ดูฟิลด์นี้ได้ไหม" และการปิดเบอร์/อีเมลที่หลุดอยู่ในชื่อ/ข้อความ ของประตูแอป (native B1-R3 · B1-R4)
//
// สมาชิกที่สมัครด้วยเบอร์/อีเมลอย่างเดียวมี `name` = เบอร์/อีเมลนั้น และไทม์ไลน์การผูกช่องทางมีชื่อที่ลูกค้าตั้งเป็นเบอร์
// 🔴 คำตัดสินใช้ `evaluateSensitiveAccess` ตัวเดียวกับหน้าโปรไฟล์ · ร้านที่ไม่ได้ตั้งเบอร์/อีเมลเป็นอ่อนไหว = ไม่ปิด (เท่าหน้าเว็บ)

import type { ApiActor } from "@/lib/api/actor";
import { ApiError } from "@/lib/api/respond";
import type { AppGuard } from "@/lib/api/app-access";
import { isUnitScoped } from "../access";
import { prisma } from "../db";
import { listLayout } from "../fields";
import { evaluateSensitiveAccess, type SensitiveTarget } from "../privacy";
import { briefFor } from "../profile";
import { listSavedViews } from "../views";
import { memberActorOf, memberCtxOf } from "./actor";
import { maskExternalId } from "./serialize";

// ───────────────────────── คำตัดสินต่อฟิลด์ ─────────────────────────

type Target = Pick<SensitiveTarget, "targetType" | "targetId"> | null;
export type Subject = { id: string; homeUnitId: string | null };
/** ถามแบบไม่เจาะจงคน (ตัวกรอง/การเรียงของรายชื่อ) — นโยบาย "เฉพาะสาขาเดียวกัน" ของคนที่จำกัดสาขา = ไม่ผ่าน */
const NOBODY: Subject = { id: "", homeUnitId: null };

export type Viewer = {
  /** true = ดูค่าได้ · false = ฟิลด์อ่อนไหวที่ดูไม่ได้ · null = ร้านไม่มีฟิลด์ชื่อนี้ (นับฟิลด์ที่เก็บถาวรด้วย) */
  can: (key: string, who: Subject) => Promise<boolean | null>;
  /** key ของฟิลด์ที่ชี้ไปสมาชิกอีกคน (LOOKUP → CUSTOMER) */
  memberLinks: () => Promise<Set<string>>;
};

export function viewerOf(actor: ApiActor): Viewer {
  const [ctx, me] = [memberCtxOf(actor), memberActorOf(actor)];
  const cache = new Map<string, Promise<boolean>>();
  const load = async () => {
    const all = (await listLayout(ctx, { includeArchived: true })).sections.flatMap((s) => s.fields.map((f) => ({ s, f })));
    return {
      targets: new Map(all.map(({ s, f }): [string, Target] => [f.key, s.sensitive ? { targetType: "SECTION", targetId: s.id } : f.sensitive ? { targetType: "FIELD", targetId: f.id } : null])),
      links: new Set(all.filter(({ f }) => f.type === "LOOKUP" && f.options.target === "CUSTOMER").map(({ f }) => f.key)),
    };
  };
  let layout: ReturnType<typeof load> | null = null;
  return {
    memberLinks: async () => (await (layout ??= load())).links,
    can: async (key, who) => {
      const target = (await (layout ??= load())).targets.get(key);
      if (target === undefined) return null;
      if (target === null) return true;
      // คำตอบขึ้นกับตัวสมาชิกแค่ "สาขาหลัก" (`sameUnitOnly`) และเฉพาะผู้เรียกที่จำกัดสาขา
      const id = `${target.targetType}:${target.targetId}:${isUnitScoped(me) ? who.homeUnitId : ""}`;
      let hit = cache.get(id);
      if (!hit) cache.set(id, (hit = evaluateSensitiveAccess(ctx, me, { ...target, customerId: who.id }).then((d) => d.allowed)));
      return hit;
    },
  };
}

// ───────────────────────── ปิดค่าในข้อความ ─────────────────────────

/** รูปมาตรฐานสำหรับ "จับ": เต็มความกว้าง → ปกติ (ไม่แตะอักษรไทย — NFKC แยกสระอำ) · เลขไทย → อารบิก · ตัดอักษรล่องหน */
const plain = (t: string): string =>
  t.replace(/[^฀-๿]+/gu, (s) => s.normalize("NFKC")).replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).replace(/\p{Cf}/gu, "");

/** ทำงานบนรูปมาตรฐาน — ไม่เจออะไร = คืนข้อความเดิมทุกตัวอักษร */
function onPlain(text: string, fn: (t: string) => string): string {
  const p = plain(text);
  const out = fn(p);
  return out === p ? text : out;
}

const esc = (s: string) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
/** ตัวคั่นระหว่างเลขของเบอร์ที่รู้ค่า (อะไรก็ได้ที่ไม่ใช่ตัวอักษร/เลข) */
const GAP = "[^\\p{L}\\p{N}]{0,20}";
const AT = "\\s*(?:@|[(\\[{]\\s*at\\s*[)\\]}]|\\sat\\s)\\s*";
const DOT = "(?:\\.|\\s*[(\\[{]\\s*dot\\s*[)\\]}]\\s*|\\sdot\\s)";

function coverRaw(t: string, rawValue: string): string {
  const raw = plain(rawValue).trim();
  if (!raw) return t;
  let out = t.replace(new RegExp(esc(raw), "giu"), maskExternalId);
  const [local, domain] = raw.split("@");
  if (domain !== undefined) {
    out = out.replace(new RegExp(`${esc(local!)}${AT}${domain.split(".").map(esc).join(DOT)}`, "giu"), maskExternalId);
    // ส่วนหน้าอย่างเดียว: เฉพาะที่ดูเป็นชื่อบัญชี (มีเลข/จุด/ขีด) — คำล้วนอย่าง "somchai" มักเป็นชื่อคนจริง ปิดแล้วชื่อหายทั้งร้าน
    if (local!.length >= 5 && /[\d._%+-]/.test(local!)) out = out.replace(new RegExp(`(?<![A-Za-z0-9])${esc(local!)}(?![A-Za-z0-9])`, "giu"), maskExternalId);
    return out;
  }
  const core = raw.replace(/\D/g, "").replace(/^(?:0066|66|0)0?/, "");
  return core.length < 7 ? out : out.replace(new RegExp(`(?:(?:\\+|00)?66${GAP})?(?:0${GAP})?${core.split("").join(GAP)}`, "gu"), maskExternalId);
}

/** ปิดค่าดิบค่าหนึ่งในข้อความ — ไม่แยกตัวพิมพ์ · ค่าที่เป็นเบอร์: เขียนคั่น/ขึ้นต้น 0, 66, +66/ไม่มี 0 นำ ก็นับ */
export const cover = (text: string, raw: string): string => onPlain(text, (t) => coverRaw(t, raw));

/** รูปของเบอร์ (ต่างประเทศขึ้นด้วย + หรือ 00 · ไทยขึ้นด้วย 0/66 · มือถือที่ไม่มี 0 นำ) และอีเมล · 02–05/07 มี 9 หลักเท่านั้น ⇒ เลขเอกสาร 10 หลักอย่าง POS-0241220001 ไม่ถูกแตะ — จับค่าเก่าที่ไม่ตรงกับค่าปัจจุบันของสมาชิกแล้ว */
const PHONE_SHAPE = /(?<!\d)(?:(?:\+|00[\s().-]{0,5})[1-9](?:[\s().-]{0,5}\d){6,14}|(?:66|0)[\s().-]{0,5}(?:0[\s().-]{0,5})?(?:[2-57](?:[\s().-]{0,5}\d){7}|[689](?:[\s().-]{0,5}\d){7,8})|[689](?:[.-]?\d){8})(?!\d)/gu;
const EMAIL_SHAPE = /[\p{L}\p{N}._%+-]+\s*(?:@|[([{]\s*at\s*[)\]}])\s*[\p{L}\p{N}-]+(?:(?:\.|\s*[([{]\s*dot\s*[)\]}]\s*)[\p{L}\p{N}-]+)+/giu;

/** ค่าติดต่อที่ผู้เรียกดูไม่ได้ (null = ดูได้ ไม่ต้องปิด) · `also` = ค่าดิบอื่นที่ปิดเฉพาะที่ตรงกัน (เบอร์สำรอง) */
export type HiddenContact = { phone: string[] | null; email: string[] | null; also?: string[] };

export function coverContact(text: string, hidden: HiddenContact): string {
  return onPlain(text, (t) => {
    let out = [...(hidden.phone ?? []), ...(hidden.email ?? []), ...(hidden.also ?? [])].reduce(coverRaw, t);
    if (hidden.phone) out = out.replace(PHONE_SHAPE, maskExternalId);
    if (hidden.email) out = out.replace(EMAIL_SHAPE, maskExternalId);
    return out;
  });
}

/** ปิดเฉพาะค่าดิบของสมาชิกเอง ไม่เดาจากรูป — ใช้กับค่าของฟิลด์อื่น (เบอร์ฉุกเฉินที่ร้านไม่ได้ตั้งอ่อนไหวต้องยังอยู่) */
export function coverOwn(text: string, hidden: HiddenContact): string {
  return onPlain(text, (t) => [...(hidden.phone ?? []), ...(hidden.email ?? []), ...(hidden.also ?? [])].reduce(coverRaw, t));
}

const NO_CONTACT: HiddenContact = { phone: [], email: [] };

/** ค่าติดต่อที่ผู้เรียกดูไม่ได้ ของสมาชิกแต่ละคน (อ่านค่าดิบเอง — คำตอบของ op ไม่มี) · ไม่รู้จัก id = ปิดตามรูปไว้ก่อน */
export async function hiddenContacts(actor: ApiActor, viewer: Viewer, ids: string[]): Promise<(id: string) => HiddenContact> {
  const ctx = memberCtxOf(actor);
  const list = await prisma.customer.findMany({ where: { id: { in: ids }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId }, select: { id: true, homeUnitId: true, phone: true, phone2: true, email: true } });
  const out = new Map<string, HiddenContact>();
  const values = (v: string | null): string[] => (v ? [v] : []);
  for (const c of list) {
    const denied = async (key: string) => (await viewer.can(key, c)) === false;
    out.set(c.id, { phone: (await denied("phone")) ? values(c.phone) : null, email: (await denied("email")) ? values(c.email) : null, also: (await denied("phone2")) ? values(c.phone2) : [] });
  }
  return (id) => out.get(id) ?? NO_CONTACT;
}

const NO_NAME = "สมาชิกไม่มีชื่อ";
/** ชื่อที่มีเบอร์/อีเมลที่ผู้เรียกดูไม่ได้ → รหัสสมาชิก */
export function shownName(name: unknown, memberCode: unknown, hidden: HiddenContact): string {
  const n = String(name ?? "");
  return coverContact(n, hidden) === n ? n : String(memberCode || NO_NAME);
}

/** ชื่อของสมาชิกปลายทาง (ฟิลด์ LOOKUP) ที่ผู้เรียกมองเห็น — ไม่อยู่ในผล = มองไม่เห็น/ไม่มีจริง (แยกไม่ออกโดยตั้งใจ) */
export async function linkedNames(actor: ApiActor, viewer: Viewer, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const seen = await briefFor(memberCtxOf(actor), memberActorOf(actor), ids);
  const hidden = await hiddenContacts(actor, viewer, seen.map((b) => b.id));
  return new Map(seen.map((b) => [b.id, shownName(b.name, b.memberCode, hidden(b.id))]));
}

// ───────────────────────── ตัวกรองของรายชื่อ ─────────────────────────

/**
 * กรองด้วยฟิลด์อ่อนไหว = ถามค่าได้ทีละคำถาม (กรองแล้วดูว่าใครโผล่) ⇒ ต้องดูค่าฟิลด์นั้นได้
 * 🔴 ตรวจทั้งที่ส่งมาและของมุมมองที่บันทึกไว้ **เสมอ** — ห้ามเดาว่าตัวไหนทับตัวไหน (บริการทิ้งคีย์บางตัวแล้วกลับไปใช้ของมุมมอง)
 * เรียงตามชื่อ = เรียงตามเบอร์/อีเมลดิบของคนไม่มีชื่อ ⇒ คนที่ดูเบอร์/อีเมลไม่ได้เรียงแบบนี้ไม่ได้
 */
export const filterableByCaller: AppGuard = async ({ actor, input }) => {
  const viewer = viewerOf(actor);
  const own = Object.keys(input).filter((k) => k.startsWith("f."));
  const odd: string[] = [];
  for (const path of own) if ((await viewer.can(path.slice(2), NOBODY)) === null) odd.push(path);
  if (odd.length > 0) {
    throw new ApiError(422, "validation", "ตัวกรองอ้างฟิลด์ที่ไม่มีในระบบสมาชิกนี้", "The filter names a field this member system does not have.", undefined, odd.slice(0, 20).map((path) => ({ path, message: "ไม่มีฟิลด์นี้" })));
  }
  const refuse = (path: string, th: string, en: string) => new ApiError(403, "scope_missing", th, en, undefined, [{ path, message: "ใช้ข้อมูลอ่อนไหวไม่ได้" }]);
  const view = typeof input.viewId === "string" ? (await listSavedViews(memberCtxOf(actor), memberActorOf(actor))).find((v) => v.id === input.viewId) : undefined;
  const saved = (view?.filters ?? {}) as { f?: Record<string, unknown>; source?: unknown };
  const asked = [
    ...own.map((path) => ({ key: path.slice(2), path })),
    ...Object.keys(saved.f ?? {}).map((key) => ({ key, path: "viewId" })),
    ...(input.source ? [{ key: "source", path: "source" }] : []),
    ...(saved.source ? [{ key: "source", path: "viewId" }] : []),
  ];
  for (const { key, path } of asked) {
    if ((await viewer.can(key, NOBODY)) !== false) continue;
    throw refuse(path, "ตัวกรองนี้ใช้ข้อมูลอ่อนไหวที่บัญชีของคุณดูไม่ได้ — ขอสิทธิ์ดูข้อมูลอ่อนไหวจากเจ้าของร้านก่อน", "This filter uses a sensitive field the account cannot read.");
  }
  if ((input.sort ?? view?.sort) === "name" && ((await viewer.can("phone", NOBODY)) === false || (await viewer.can("email", NOBODY)) === false)) {
    throw refuse(input.sort ? "sort" : "viewId", "เรียงตามชื่อไม่ได้เมื่อบัญชีของคุณดูเบอร์หรืออีเมลของสมาชิกไม่ได้ — เรียงตามรหัสสมาชิกหรือวันที่แทน", "Sorting by name is not available to an account that cannot read phone or email.");
  }
};
