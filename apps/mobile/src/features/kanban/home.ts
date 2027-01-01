// หน้าแรกของบอร์ดงาน — ข้อมูลและสูตรล้วน (ไม่แตะ React/เครือข่าย · ข้อสอบ: apps/mobile/qc/kanban-k5b-logic.mjs)
import { addDays, dayOfIso, dayOfMs, hhmm, shortDate, weekdayOf, type CalLang } from "@/src/lib/cal-date";
import { dueChip, type DueChip } from "./due";
import type { NewTask } from "./homeStore";
import { kbTranslate } from "./strings";

/** `ord` = ลำดับที่เซิร์ฟเวอร์ส่งมา (งานที่ไม่กำหนดวันเรียงตามนี้ · ย้อนกลับแล้วกลับมาที่เดิม) */
export type HomeTask = { id: string; title: string; boardId: string; boardName: string; columnName: string; dueAt: string | null; systemId: string; ord: number; /** ทำเสร็จได้ไหม (เซิร์ฟเวอร์รุ่นใหม่บอกต่อการ์ด) */ can?: boolean };
export type InboxSource = "MANUAL" | "CHAT" | "EMAIL" | "FORM" | "AI";
export type InboxItem = { id: string; title: string; note: string | null; source: InboxSource; createdAt: string; systemId: string };
export type HomeBoard = { id: string; name: string; unitId: string | null; starred: boolean; cardCount: number; systemId: string; /** ช่องของเซิร์ฟเวอร์รุ่นใหม่: ชื่อสาขา · งานค้าง/เลยกำหนด · เพิ่มการ์ดได้ไหม */ unitName?: string; count?: { open: number; late: number }; can?: boolean };
/** ที่เก็บของงานใหม่: คอลัมน์บนบอร์ด · null = กล่องงานเข้า */
export type Place = { systemId: string; boardId: string; boardName: string; columnId: string; columnName: string };

/** ที่เก็บที่จำ/เลือกไว้ใช้ได้เมื่อบอร์ดอยู่ในรายการล่าสุดของระบบเดียวกันและรู้แน่ว่าเพิ่มการ์ดได้ — เก็บเข้าคลัง ถูกลบ หมดสิทธิ์ หรือยังไม่รู้ = งานเข้า (null)
 *  🔴 เซิร์ฟเวอร์ยังยอมสร้างการ์ดในบอร์ดที่เก็บแล้ว ⇒ ต้องกันที่นี่ · ชื่อบอร์ดใช้ของล่าสุด */
export function usablePlace(p: Place | null, boards: readonly Pick<HomeBoard & { add: boolean | null }, "id" | "systemId" | "name" | "add">[] | null): Place | null {
  const b = p && boards?.find((x) => x.id === p.boardId && x.systemId === p.systemId && x.add === true);
  return b ? { ...p, boardName: b.name } : null;
}

/** ช่องในแผ่นจดงาน → งานที่จะส่ง · `note` = งานเข้ารับรายละเอียดได้ · "titleOnly" = พิมพ์รายละเอียดไว้แต่ปลายทางคืองานเข้าของเซิร์ฟเวอร์รุ่นที่รับแค่ชื่อ ⇒ ยังไม่ให้บันทึก รายละเอียดจะหาย */
export function newTaskOf(to: Place | null, f: { title: string; dueAt: string | null; assigneeUserId: string | null; detail: string | null }, note = false): NewTask | "titleOnly" {
  const title = f.title.trim();
  const description = f.detail?.trim() || null;
  if (to) return { title, dueAt: f.dueAt, assigneeUserId: f.assigneeUserId, description };
  return description && !note ? "titleOnly" : { title, dueAt: null, assigneeUserId: null, description };
}

export type GroupKey = "overdue" | "today" | "week" | "later" | "none";
const ORDER: GroupKey[] = ["overdue", "today", "week", "later", "none"];

/** บอร์ดที่ไม่ติดดาว แยกตามสาขา (ลำดับตามที่เซิร์ฟเวอร์ส่ง) · ไม่รู้ชื่อสาขา = หัวรวม (`name` null) */
export function byBranch<T extends Pick<HomeBoard, "unitId" | "unitName">>(rows: readonly T[]): { key: string; name: string | null; rows: T[] }[] {
  const out = new Map<string, { key: string; name: string | null; rows: T[] }>();
  for (const b of rows) {
    if (!b.unitId) continue;
    const key = b.unitName ? b.unitId : "branch";
    if (!out.has(key)) out.set(key, { key, name: b.unitName ?? null, rows: [] });
    out.get(key)!.rows.push(b);
  }
  return [...out.values()];
}

/** สูตรเดียวกับ `dueBucketOf` ของเซิร์ฟเวอร์ (kanban/filters.ts): เลยเวลา → วันนี้ → จันทร์–อาทิตย์นี้ → ถัดไป · ปฏิทินไทยเสมอ
 *  คิดซ้ำที่แอปเพราะจอเปิดค้างข้ามเที่ยงคืน/ข้ามเวลาส่งได้ โดยไม่โหลดใหม่ */
export function groupOf(dueAt: string | null, now: number): GroupKey {
  const at = dueAt ? Date.parse(dueAt) : NaN;
  if (!Number.isFinite(at)) return "none";
  if (at < now) return "overdue";
  const today = dayOfMs(now);
  const day = dayOfMs(at);
  if (day === today) return "today";
  return day <= addDays(today, (7 - weekdayOf(today)) % 7) ? "week" : "later";
}

/** กลุ่มที่มีงานเท่านั้น · ในกลุ่มเรียงตามกำหนดส่ง แล้วตามลำดับของเซิร์ฟเวอร์ */
export function groupTasks<T extends Pick<HomeTask, "dueAt" | "ord">>(tasks: readonly T[], now: number): { key: GroupKey; rows: T[] }[] {
  const at = (t: T) => (t.dueAt ? Date.parse(t.dueAt) : Infinity);
  const sorted = [...tasks].sort((a, b) => (at(a) === at(b) ? a.ord - b.ord : at(a) - at(b)));
  return ORDER.map((key) => ({ key, rows: sorted.filter((t) => groupOf(t.dueAt, now) === key) })).filter((g) => g.rows.length > 0);
}

/** ชิปท้ายแถว (แบบ Main.png): "เลย 2 วัน" · "18:00" / "วันนี้" · "พรุ่งนี้" · "พฤ. 26" · ไกลกว่านั้น "2 ม.ค." */
export function taskChip(dueAt: string | null, now: number, lang: CalLang): DueChip | null {
  const base = dueChip(dueAt, null, now, lang);
  if (!base || !dueAt || base.tone === "late") return base;
  const day = dayOfIso(dueAt);
  const today = dayOfMs(now);
  if (day === today) return { text: hhmm(dueAt) === "23:59" ? kbTranslate(lang, "today") : hhmm(dueAt), tone: "plain" };
  if (day === addDays(today, 1)) return base;
  const [wd, d, mon] = shortDate(day, lang).split(" ");
  return { text: groupOf(dueAt, now) === "week" ? `${wd} ${d}` : `${d} ${mon}`, tone: "plain" };
}

/** ชิปของแถวที่ไม่มีหัวกลุ่ม "วันนี้" ให้อ่านคู่กัน (ค้นหา · รายการของบอร์ด): เสร็จ = วันที่เสร็จ · วันนี้ = "วันนี้ 18:00" */
export function rowChip(dueAt: string | null, completedAt: string | null, now: number, lang: CalLang): DueChip | null {
  return completedAt || (dueAt && dayOfIso(dueAt) === dayOfMs(now)) ? dueChip(dueAt, completedAt, now, lang) : taskChip(dueAt, now, lang);
}

/** เวลาของงานเข้า: "14 นาทีที่แล้ว" · "2 ชั่วโมงที่แล้ว" · "เมื่อวาน" · "21 ธ.ค." */
export function agoText(iso: string, now: number, lang: CalLang): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return kbTranslate(lang, "justNow");
  if (min < 60) return kbTranslate(lang, "minutesAgo", { n: min });
  const day = dayOfMs(at);
  const today = dayOfMs(now);
  if (day === today) return kbTranslate(lang, "hoursAgo", { n: Math.floor(min / 60) });
  if (day === addDays(today, -1)) return kbTranslate(lang, "yesterday");
  const full = shortDate(day, lang);
  return full.slice(full.indexOf(" ") + 1);
}

/** แท็บบอร์ดว่าง · `shelf` = มีบอร์ดในคลังที่กู้ได้ (ไม่ใช่ร้านที่ยังไม่เคยมีบอร์ด) */
export const noBoardsText = (shelf: boolean, canMake: boolean) =>
  shelf ? ({ title: "noBoardsLive", sub: canMake ? "noBoardsShelfMake" : "noBoardsShelf" } as const) : ({ title: "noBoards", sub: canMake ? "noBoardsMine" : "noBoardsSub" } as const);
