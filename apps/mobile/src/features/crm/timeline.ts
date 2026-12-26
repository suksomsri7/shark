// แถบเวลาของดีล/ลูกค้า (op activities.list + ประวัติขั้นจาก deals.get) — แปลงเป็นแถวของจอ · ล้วน ไม่แตะ React
import { dayOfIso, dayOfMs, hhmm, type CalLang } from "@/src/lib/cal-date";
import { dayText, whenText } from "./format";
import type { StageMove } from "./dealStore";
import type { CrmKey, CrmT } from "./strings";
import type { Act } from "./wire";

/** ตัวกรองที่มีคำสั่งรองรับ (`type`) — "ไฟล์" ของแบบยังไม่มีคำสั่ง */
export const FILTERS = ["all", "NOTE", "CALL"] as const;
export type Filter = (typeof FILTERS)[number];
/** ตัวกรอง → คำค้นของ PagedSearch (เปลี่ยนตัวกรอง = ผลชุดใหม่ ของเก่าไม่ค้างเหมือนเป็นผลของตัวกรองใหม่) */
export const wordOf = (f: Filter): string => (f === "all" ? "" : f);

export type Entry = { at: string; id: string } & ({ kind: "act"; act: Act } | { kind: "stage"; move: StageMove });
/** รวมกิจกรรมกับการย้ายขั้น ใหม่สุดก่อน
 *  🔴 ยังโหลดไม่หมด (`more`) = แสดงการย้ายขั้นเฉพาะช่วงเวลาที่โหลดกิจกรรมแล้ว — ไม่งั้นแถวเก่าโผล่ก่อน แล้วกิจกรรมที่โหลดทีหลังแทรกเหนือขึ้นไป */
export function mergeTimeline(acts: readonly Act[], moves: readonly StageMove[], more: boolean, filter: Filter): Entry[] {
  const rows: Entry[] = acts.map((act) => ({ kind: "act", id: act.id, at: act.createdAt, act }));
  if (filter !== "all") return rows;
  const last = acts[acts.length - 1]?.createdAt;
  const seen = moves.filter((x) => !more || (last !== undefined && x.at >= last));
  return [...rows, ...seen.map((move): Entry => ({ kind: "stage", id: move.id, at: move.at, move }))].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** "วันนี้ 10:12" · "ศ. 19 ธ.ค. 16:40" · ปีอื่น = มีปี */
export function atText(iso: string, now: number, lang: CalLang): string {
  const day = dayOfIso(iso);
  if (!day) return "";
  return day.slice(0, 4) === dayOfMs(now).slice(0, 4) ? whenText(iso, now, lang, true) : `${dayText(day, now, lang, true)} ${hhmm(iso)}`;
}

const TYPES = new Set(["CALL", "MEETING", "EMAIL", "LINE", "TASK", "NOTE", "CHAT", "SMS", "WHATSAPP", "VISIT", "WEB", "PORTAL"]);
export type ActLine = { by: string; meta: string; title: string | null; body: string | null };
const flat = (x: string) => x.replace(/\s+/g, " ").trim();
/** หัวเรื่องซ้ำกับต้นเนื้อไหม — โน้ตจากแอป: หัวเรื่อง = บรรทัดแรกของเนื้อ (ตัดที่ 120 ตัว) ⇒ ไม่แสดงซ้ำ · โน้ตจากเว็บ: กรอกคนละช่อง ⇒ ต้องเห็นทั้งคู่ */
const titleInBody = (title: string, body: string | null): boolean => !!body && flat(body).startsWith(flat(title));
/** หัวแถว "ธนา  โทรออก · รับสาย · วันนี้ 10:12" + เนื้อ */
export function actLine(x: Act, now: number, lang: CalLang, t: CrmT): ActLine {
  const kind = x.type === "CALL" && x.direction ? t(x.direction === "OUT" ? "dirOut" : "dirIn") : TYPES.has(x.type) ? t(`act_${x.type}` as CrmKey) : t("activity");
  const todo = x.type === "TASK" || (!!x.dueAt && x.type !== "NOTE");
  const state = !todo ? null : x.done ? t("done") : x.dueAt ? t("actDue", { when: atText(x.dueAt, now, lang) }) : null;
  const at = (x.type === "CALL" || x.type === "MEETING" || x.type === "VISIT") && x.startAt ? x.startAt : x.createdAt;
  const body = x.body?.trim() || null;
  const title = x.title.trim() || null;
  const same = !!title && titleInBody(title, body);
  return { by: x.by ?? t("bySystem"), meta: [kind, x.outcome, state, x.unverified ? t("actUnverified") : null, atText(at, now, lang)].filter(Boolean).join(" · "), title: same ? null : title, body };
}
export function moveLine(x: StageMove, now: number, lang: CalLang, t: CrmT): string {
  const text = x.from ? t(x.by ? "stageMoved" : "stageMovedNoBy", { by: x.by ?? "", from: x.from, to: x.to }) : t(x.by ? "dealStarted" : "dealStartedNoBy", { by: x.by ?? "", to: x.to });
  return `${text} · ${atText(x.at, now, lang)}`;
}

/** ข้อความจอว่างตามตัวกรอง */
export const emptyOf = (f: Filter): { title: CrmKey; sub: CrmKey } => (f === "all" ? { title: "tlEmpty", sub: "tlEmptySub" } : { title: `tlEmpty_${f}`, sub: `tlEmptySub_${f}` });
