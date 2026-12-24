// app-profile.ts — คำตอบของ `members.get` ทางประตูแอป ตัดให้เหลือเท่าที่หน้าโปรไฟล์บนเว็บแสดงให้คนเดียวกัน (native B1-R2 · R2-M2)
//
// `getMember360` ตัดสินฟิลด์อ่อนไหวให้ `sections` แล้ว แต่ `profile` · `identities` · `history.data` คืนค่าดิบ (หน้าเว็บไม่วาดช่องพวกนี้)
// 🔴 ใช้คำตัดสินชุดเดิมจาก `sections` ไม่ตัดสินใหม่: ช่องของ `profile` ออกได้ต่อเมื่อฟิลด์ชื่อเดียวกันแสดงอยู่ใน `sections`
//    ฟิลด์ที่ร้านไม่มีในเลย์เอาต์ = เว็บไม่แสดง = null (ปิดไว้ก่อน)
// ชื่อเต็ม · รหัสสมาชิก · แท็ก · ผู้ดูแล · สาขา อยู่ที่หัวหน้าเว็บเสมอ · `phoneMasked` เท่าตารางรายชื่อ ⇒ คงไว้

import { maskExternalId } from "./serialize";

type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

/** ช่องของ `profile` ที่เว็บแสดงผ่าน `sections` เท่านั้น (ชื่อเดียวกับ key ของฟิลด์ระบบ) */
const BY_SECTION = ["firstName", "lastName", "nickname", "phone", "email", "birthDate", "gender", "source"] as const;

/** รูปโค้ดของ voucher (`V-…`) และเลขบัตรกำนัล (`GC-…`) — แถว "ได้รับ voucher" มีโค้ดในข้อความอย่างเดียว ไม่มีใน `data` */
const CODE = /\b(?:V|GC)-[A-Z0-9]{4,}\b/g;

/** ไทม์ไลน์: เว็บไม่ส่ง `data` ออก (`toHistoryPageView`) · โค้ด voucher/เลขบัตรกำนัลในข้อความปิดบัง (เข้มกว่าแท็บประวัติบนเว็บ) */
function historyRow({ data, ...h }: Row): Row {
  if (h.module !== "voucher" && h.module !== "giftcard") return h;
  const d = (data ?? {}) as Row;
  const codes = [d.code, d.number].filter((c): c is string => typeof c === "string" && c.length > 0);
  const hide = (v: unknown) => (typeof v === "string" ? codes.reduce((s, c) => s.replaceAll(c, maskExternalId(c)), v).replace(CODE, maskExternalId) : v);
  return { ...h, title: hide(h.title), summary: hide(h.summary) };
}

export function profileAsOnWeb(data: unknown): unknown {
  const m = data as Row & { profile: Row };
  const shown = new Set(rows(m.sections).filter((s) => s.visible === true).flatMap((s) => rows(s.fields)).filter((f) => f.hidden === false).map((f) => f.key));
  const denied = BY_SECTION.filter((k) => !shown.has(k));
  /** ชื่อที่แสดงของช่องทางอาจเป็นเบอร์/อีเมล/id ของช่องทางเอง */
  const secrets = (["phone", "email"] as const).filter((k) => denied.includes(k)).map((k) => m.profile[k]).filter((v): v is string => typeof v === "string" && v.length > 0);
  const digits = (s: string) => s.replace(/\D/g, "").replace(/^(66|0)/, "");
  const leaks = (name: string, raw: string) => name.includes(raw) || (digits(raw).length >= 7 && digits(name).includes(digits(raw)));
  return {
    ...m,
    profile: { ...m.profile, ...Object.fromEntries(denied.map((k) => [k, null])) },
    identities: rows(m.identities).map((i) => {
      const raw = String(i.externalId ?? "");
      const name = typeof i.displayName === "string" && [raw, ...secrets].some((s) => s !== "" && leaks(i.displayName as string, s)) ? null : i.displayName;
      return { ...i, externalId: maskExternalId(raw), displayName: name };
    }),
    attribution: shown.has("source") ? m.attribution : { first: null, last: null },
    history: rows(m.history).map(historyRow),
  };
}
