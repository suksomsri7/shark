// ระบบของร้านบนแถบบน + แผ่นดึงลง (เจ้าของอนุมัติแบบ topbar2 · 17 พ.ย.) — store กลางเดียวของแอป
//   แถบบนทุกจอ (SecTopBar · แถบเลื่อนไอคอนระบบ) และแผ่นดึงลง (BusinessSwitcherSheet · ตาราง "ระบบของร้าน") อ่านชุดเดียวกันจากที่นี่
//   ⇒ ลากจัดลำดับในแผ่น = `setLiveOrder` ทุกครั้งที่ตำแหน่งวางเปลี่ยน → แถบบนเรียงตามทันที (ไม่ต้องรอ "เสร็จ") · "เสร็จ" = `saveNavOrder` (PUT systems/order)
//   ที่มา: GET secretary/systems (items เรียงตามลำดับของผู้ใช้แล้ว + `order` รวมช่อง "home") · เซิร์ฟเวอร์รุ่นเก่าไม่มี `order` = หน้าหลักขึ้นก่อน
//   แคชต่อ "ผู้ใช้ + กิจการ" (วาดทันทีตอนเปลี่ยนจอ · คนละคนบนเครื่องเดียว = คนละลำดับ) · โหลดใหม่: ครั้งแรก/ทุกครั้งที่เข้ากิจการ + รายการเก่าเกิน 5 นาที (ดู B4/F3 ข้างล่าง) + เปิด/ปิดระบบในแผ่น · พลาด = คงของเดิม (แถบยังมีทีม/ปฏิทิน/?)
//   ไอคอน Feather ตามรหัสระบบ (SYS_ICON) · สีจากธีม c.navSys[รหัส] (light/dark · ห้าม hex ในไฟล์นี้)
// 17 พ.ย. (เจ้าของสั่งจากเครื่องจริง: ทีม/ปฏิทิน จัดลำดับได้ · เว้นที่เหนือแถวแรก): ปุ่มโซน "ทีม" (/secretary/staff) "ปฏิทิน" (/secretary/calendar)
//   เป็นช่องในตัว (built-in) แบบเดียวกับ "home" — อยู่ในลำดับเดียวกัน · อยู่ในตารางของแผ่น · ลากจัดได้ · badge = badges.team / badges.calendar (store โซน)
//   ลำดับที่ไม่มี 2 คีย์นี้ (ไม่เคยบันทึก/บันทึกก่อน 17 พ.ย./เซิร์ฟเวอร์รุ่นเก่า) = ขึ้นหน้าสุด ทีม → ปฏิทิน (กติกาเดียวกับ orderNavKeys ของเซิร์ฟเวอร์)
//   แตะ = จอ native ของโซน (useOpenSystem รู้จักรหัส TEAM/CALENDAR) · สีธีม c.navSys.TEAM / CALENDAR
//   ช่อง "home" (คีย์/href /app เดิม) ชื่อใหม่ "Dashboard" (th/en · sec.sheet.home) ไอคอน grid · ระบบรหัสที่ไม่รู้จัก = package แทน grid
// B4/F3 (โครงการ native): แถวอาจมี native: true (สวิตช์ต่อระบบต่อร้านของแพลตฟอร์ม) ⇒ ค่าเก่าต้องไม่ค้าง: โหลดใหม่เมื่อเข้าร้าน (สลับร้าน) และเมื่อรายการเก่าเกิน 5 นาที
//   โดยตรวจอายุ 3 จังหวะ: จอที่มีแถบบนได้ focus (รวมจอที่ mount ค้างใน Drawer) · แตะไอคอนระบบ (useOpenSystem — การแตะครั้งนั้นใช้ค่าที่มี ครั้งถัดไปได้ค่าใหม่) · กลับเข้าแอป
//   ระหว่างรอหลังสลับร้าน = WebView (กติกา navLoadPlan ใน src/lib/native-systems.ts)
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import type { IconName } from "@/src/components/airy";
import { secGet, secPut, type NavSystemRow } from "@/src/api/secretary";
import { useAuth } from "@/src/lib/auth-context";
import { navLoadPlan, withoutNative } from "@/src/lib/native-systems";
import { useZoneBadgeCounts, type ZoneCounts } from "@/src/api/secretary";
import { useT } from "@/src/i18n";
import { useOwnAi } from "@/src/lib/own-ai";
import { themePalette, useTheme } from "@/src/theme/index";
import { MONO_ID } from "@/src/theme/custom";
import { themeForSystem, useThemeState } from "@/src/lib/custom-theme-store";

export const HOME_KEY = "home";
export const TEAM_KEY = "team";
export const CAL_KEY = "calendar";
/** ช่องที่ขาดจากลำดับที่บันทึก ⇒ ขึ้นหน้าสุดตามนี้ (ผู้ใช้เดิมเห็นแถบเหมือนเดิมจนจัดเอง) — ตรงกับ NAV_FRONT_KEYS ของเซิร์ฟเวอร์ */
const FRONT_KEYS = [TEAM_KEY, CAL_KEY] as const;
/** ช่องในตัวของแอป (ไม่ใช่ระบบของร้าน): ทีม ปฏิทิน หน้าหลัก */
export const BUILTIN_KEYS: readonly string[] = [TEAM_KEY, CAL_KEY, HOME_KEY];
/** รหัสของช่องที่เปิดจอ native (href = เส้นทางในแอป ไม่ใช่หน้าเว็บ) */
export const NATIVE_CODES: readonly string[] = ["TEAM", "CALENDAR", "APPROVALS", "SETTINGS"];
/** 12 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — ไม่แสดงบนแถบบนและแผ่นดึงลง (ลำดับที่บันทึกไว้ไม่ถูกแตะ) · เปิดคืน = ลบคีย์ออกจากชุดนี้
 *  ระบบ "การจัดการ (Page)" ซ่อนที่ทะเบียนเซิร์ฟเวอร์ (src/lib/systems.ts status coming_soon) · ปุ่ม ? ซ่อนที่ SecTopBar (SHOW_HELP) */
export const HIDDEN_NAV_KEYS: ReadonlySet<string> = new Set([HOME_KEY, CAL_KEY]);

/** ไอคอน Feather ของแต่ละรหัสระบบ (ใกล้ภาพในแบบที่สุดที่ Feather มี) — รหัสใหม่ที่ยังไม่รู้จัก = package (17 พ.ย. เดิม grid · grid เป็นของ Dashboard แล้ว) */
export const SYS_ICON: Record<string, IconName> = {
  HOME: "grid", // 17 พ.ย. (เจ้าของสั่ง): ช่อง "home" = Dashboard ไอคอน grid
  HOTEL: "key",
  RESTAURANT: "coffee",
  SHOP: "shopping-bag",
  BOOKING: "clock", // 17 พ.ย.: ไม่ซ้ำกับช่องปฏิทิน (calendar)
  QUEUE: "credit-card", // แบบ topbar2 = บัตรคิว (รูปตั๋ว)
  TICKET: "tag",
  MEMBER: "user",
  REWARD: "gift",
  COUPON: "percent",
  POINT: "star",
  CHAT: "message-square",
  MEETING: "message-circle",
  ACCOUNT: "file-text",
  KANBAN: "clipboard",
  POS: "shopping-cart",
  CRM: "target",
  KB: "book-open",
  HR: "briefcase", // 17 พ.ย. (เจ้าของสั่งจากเครื่องจริง): ไอคอนซ้ำกับสมาชิก (รูปคน) ⇒ พนักงาน HR = กระเป๋าเอกสาร
  INVENTORY: "box",
  MARKETING: "volume-2",
  RENTAL: "truck",
  SCHOOL: "award",
  CLINIC: "activity",
  PAGES: "layout",
  TOUR: "map", // 14 ธ.ค. ป้าย "เร็ว ๆ นี้" (TRIPS)
  LIVEABOARD: "anchor",
};

export const APPROVALS_KEY = "approvals";
export const SETTINGS_KEY = "settings";
/** รหัสช่องคงที่ของเมนูใหม่ (AI ของเราปิด) — เปิดเป็นจอ native */
export type NavTile = { pinned?: boolean; key: string; label: string; icon: IconName; fg: string; bg: string; badge: number; href: string; code: string };

type Entry = { items: NavSystemRow[]; order: string[]; /** เวลาที่โหลดสำเร็จ */ at: number };
type State = { cache: Record<string, Entry>; failed: Record<string, boolean>; live: string[] | null; v: number };
let state: State = { cache: {}, failed: {}, live: null, v: 0 };
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<void>>();
/** คีย์ที่ใช้อยู่ล่าสุด — ต่างจากคีย์ที่ขอ = เพิ่งสลับร้าน/ผู้ใช้ */
let current: string | null = null;
let watching = false;
function emit(next: Partial<State>) {
  state = { ...state, ...next, v: state.v + 1 };
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** ลำดับเต็ม (รวม ทีม/ปฏิทิน/"home") จากคำตอบ — ไม่มี `order` (เซิร์ฟเวอร์รุ่นเก่า) = ทีม ปฏิทิน หน้าหลัก แล้วตาม items
 *  ทีม/ปฏิทินที่ไม่อยู่ใน `order` = หน้าสุด · คีย์อื่นที่ขาด = ต่อท้าย (🔴 กติกาเดียวกับ orderNavKeys ใน src/lib/core/nav-systems.ts) */
export function fullOrder(items: readonly NavSystemRow[], order: readonly string[] | undefined): string[] {
  const keys = [...BUILTIN_KEYS, ...items.map((x) => x.key)];
  const have = new Set(keys);
  const kept = new Set(order ?? []);
  const out: string[] = [];
  for (const k of FRONT_KEYS) if (!kept.has(k)) out.push(k);
  for (const k of order ?? []) if (have.has(k) && !out.includes(k)) out.push(k);
  for (const k of keys) if (!out.includes(k)) out.push(k);
  return out;
}

/** H3-R1: ลากจัดลำดับตอนมีช่องปัก — เรียงเฉพาะคีย์ที่ลากได้ลงในช่องเดิมของลำดับเต็ม (คีย์ที่ปัก/ซ่อนไม่ขยับ) */
export function mergeMovedOrder(full: readonly string[], moved: readonly string[]): string[] {
  const set = new Set(moved.filter((k) => full.includes(k)));
  const next = moved.filter((k) => set.has(k));
  let i = 0;
  return full.map((k) => (set.has(k) ? next[i++]! : k));
}

/** คีย์แคช = ผู้ใช้ + กิจการ */
export function navKey(userId: string | null | undefined, tenantId: string | null | undefined): string | null {
  return tenantId ? `${userId ?? ""}|${tenantId}` : null;
}

/** โหลดระบบของกิจการ active (ซ้ำซ้อนกันได้ = ใช้คำขอเดียว) · `force` = โหลดแม้แคชยังใหม่ · key = navKey(ผู้ใช้, กิจการ) · null = ออกจากระบบ */
export function loadNavSystems(key: string | null, force = false): Promise<void> {
  if (!watching) {
    watching = true;
    AppState.addEventListener("change", (s) => {
      if (s === "active") void loadNavSystems(current);
    });
  }
  const cached = key ? state.cache[key] : undefined;
  const plan = key ? navLoadPlan({ key, current, at: cached?.at, now: Date.now() }) : null;
  current = key;
  if (!key || !plan) return Promise.resolve();
  const tenantId = key;
  if (plan.strip && cached) emit({ cache: { ...state.cache, [tenantId]: { ...cached, items: withoutNative(cached.items) } } });
  if (!force && !plan.load) return Promise.resolve();
  const running = inflight.get(tenantId);
  if (running) return running;
  // ระบุร้านของคีย์นี้เอง — สลับร้านระหว่างส่งคำขอ คำตอบของอีกร้านจะไม่ลงแคชผิดคีย์
  const p = secGet("secretary/systems", undefined, { tenantId: key.slice(key.indexOf("|") + 1) })
    .then((r) => {
      const items = Array.isArray(r?.items) ? r.items : [];
      emit({ cache: { ...state.cache, [tenantId]: { items, order: fullOrder(items, r?.order), at: Date.now() } }, failed: { ...state.failed, [tenantId]: false } });
    })
    .catch(() => emit({ failed: { ...state.failed, [tenantId]: true } }))
    .finally(() => inflight.delete(tenantId));
  inflight.set(tenantId, p);
  return p;
}

/** แถวของระบบที่ href นี้ชี้ (ร้านที่ใช้อยู่) */
export function navRowOf(key: string | null, href: string): NavSystemRow | undefined {
  return key ? state.cache[key]?.items.find((x) => x.href === href) : undefined;
}

/** ระหว่างลากในแผ่น: ลำดับชั่วคราว (แถบบนเรียงตามทันที) · null = เลิก (กลับลำดับที่บันทึก) */
export function setLiveOrder(keys: string[] | null) {
  emit({ live: keys });
}

/** "เสร็จ": บันทึกลำดับของผู้ใช้คนนี้ในกิจการนี้ (PUT systems/order) — เขียนแคชก่อน (ไม่กระพริบ) · ล้ม = โยนให้ผู้เรียกบอกผู้ใช้ */
export async function saveNavOrder(key: string, keys: string[]): Promise<void> {
  const tenantId = key;
  const cur = state.cache[tenantId];
  if (cur) emit({ cache: { ...state.cache, [tenantId]: { ...cur, order: fullOrder(cur.items, keys) } }, live: null });
  else emit({ live: null });
  const r = await secPut("secretary/systems/order", { keys });
  const now = state.cache[tenantId];
  if (now && Array.isArray(r?.order)) emit({ cache: { ...state.cache, [tenantId]: { ...now, order: fullOrder(now.items, r.order) } } });
}

/** ระบบของกิจการ active เป็นช่องพร้อมวาด (ลำดับของผู้ใช้ · ระหว่างลาก = ลำดับชั่วคราว) — โหลดเองครั้งแรกของกิจการ
 *  `zoneBadges` ใส่มา = badge ทีม/ปฏิทินจากค่านี้ (props `badges` ของแถบบน) · ไม่ใส่ = store โซนกลาง (useZoneBadgeCounts) */
export function useNavTiles(zoneBadges?: Partial<ZoneCounts>): { tiles: NavTile[]; loaded: boolean; failed: boolean; order: string[]; key: string | null } {
  const { c, scheme } = useTheme();
  // 22 ธ.ค. (ธีมสี): ไอคอนของแต่ละระบบ = สีหลักของธีมที่ระบบนั้นใช้ (ไม่ได้ตั้งแยก = ธีมหลัก) · เลิกสีประจำระบบ c.navSys.*.fg
  const themes = useThemeState();
  const shared = useZoneBadgeCounts();
  const teamN = (zoneBadges ?? shared).team ?? 0;
  const calN = (zoneBadges ?? shared).calendar ?? 0;
  const apprN = (zoneBadges ?? shared).secretary ?? 0; // = badges.approvals
  const ownAi = useOwnAi();
  const t = useT();
  const { user, activeTenantId } = useAuth();
  const key = navKey(user?.id, activeTenantId);
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  // จอใน Drawer/Stack mount ค้าง ⇒ ผูกกับ focus ไม่ใช่ mount (รายการยังใหม่ = ไม่ยิง)
  useFocusEffect(
    useCallback(() => {
      void loadNavSystems(key);
    }, [key]),
  );
  const entry = key ? s.cache[key] : undefined;
  const failed = !!(key && s.failed[key]);
  return useMemo(() => {
    const items = entry?.items ?? [];
    // ยังไม่โหลด/โหลดพลาด = ช่องในตัว (ทีม ปฏิทิน หน้าหลัก) ⇒ แถบยังมีทีม/ปฏิทิน/?
    const order = s.live && entry ? fullOrder(items, s.live) : (entry?.order ?? fullOrder([], undefined));
    const byKey = new Map(items.map((x) => [x.key, x]));
    const tiles: NavTile[] = [];
    const fgOf = (tileKey: string) => {
      const th = themeForSystem(themes, tileKey);
      return th.id === MONO_ID ? c.tab.fg : themePalette(scheme, th).accent;
    };
    // ใบ H3 (AI ของเราปิด): ปักหน้าสุด 4 ช่อง [รออนุมัติ · ปฏิทิน · แชทลูกค้า (ถ้าร้านเปิด) · ทีม] → ระบบของร้าน (ลำดับเดิม) · ช่องในตัวเดิม (ทีม/ปฏิทิน/หน้าหลัก) ไม่อยู่ในลำดับอีก
    if (!ownAi) {
      const mk = (key: string, label: string, icon: IconName, code: string, badge: number, href: string): NavTile => ({
        pinned: true, key, label, icon, fg: fgOf(key), bg: (c.navSys as Record<string, { fg: string; bg: string }>)[code]?.bg ?? c.navSys.other.bg, badge, href, code,
      });
      const chat = items.find((x) => x.code === "CHAT");
      tiles.push(mk(APPROVALS_KEY, t("ownai.nav.approvals"), "check-circle", "APPROVALS", apprN, "/secretary/inbox"));
      tiles.push(mk(CAL_KEY, t("cal.zone"), "calendar", "CALENDAR", calN, "/secretary/calendar"));
      if (chat) tiles.push({ pinned: true, key: chat.key, label: chat.label, icon: SYS_ICON.CHAT ?? "message-square", fg: fgOf(chat.key), bg: (c.navSys as Record<string, { fg: string; bg: string }>)[chat.code]?.bg ?? c.navSys.other.bg, badge: chat.badge, href: chat.href, code: chat.code });
      tiles.push(mk(TEAM_KEY, t("sec.zone.team"), "users", "TEAM", teamN, "/secretary/staff"));
      for (const k of order) {
        if (BUILTIN_KEYS.includes(k) || k === chat?.key) continue;
        const x = byKey.get(k);
        if (!x) continue;
        const look = (c.navSys as Record<string, { fg: string; bg: string }>)[x.code] ?? c.navSys.other;
        tiles.push({ key: x.key, label: x.label, icon: SYS_ICON[x.code] ?? "package", fg: fgOf(x.key), bg: look.bg, badge: x.badge, href: x.href, code: x.code });
      }
      return { tiles, loaded: !!entry, failed, order, key };
    }
    for (const k of order) {
      if (HIDDEN_NAV_KEYS.has(k)) continue;
      if (k === HOME_KEY) {
        const look = c.navSys.HOME;
        tiles.push({ key: HOME_KEY, label: t("sec.sheet.home"), icon: "grid", fg: fgOf(HOME_KEY), bg: look.bg, badge: 0, href: "/app", code: "HOME" });
        continue;
      }
      if (k === TEAM_KEY) {
        const look = c.navSys.TEAM;
        tiles.push({ key: TEAM_KEY, label: t("sec.zone.team"), icon: "users", fg: fgOf(TEAM_KEY), bg: look.bg, badge: teamN, href: "/secretary/staff", code: "TEAM" });
        continue;
      }
      if (k === CAL_KEY) {
        const look = c.navSys.CALENDAR;
        tiles.push({ key: CAL_KEY, label: t("cal.zone"), icon: "calendar", fg: fgOf(CAL_KEY), bg: look.bg, badge: calN, href: "/secretary/calendar", code: "CALENDAR" });
        continue;
      }
      const x = byKey.get(k);
      if (!x) continue;
      const look = (c.navSys as Record<string, { fg: string; bg: string }>)[x.code] ?? c.navSys.other;
      tiles.push({ key: x.key, label: x.label, icon: SYS_ICON[x.code] ?? "package", fg: fgOf(x.key), bg: look.bg, badge: x.badge, href: x.href, code: x.code });
    }
    return { tiles, loaded: !!entry, failed, order, key };
  }, [entry, s.live, failed, c, scheme, themes, t, key, teamN, calN, apprN, ownAi]);
}

/** ช่องที่ "เปิดอยู่" ตามพาธเว็บในหน้าระบบ — href ที่ยาวที่สุดที่เป็นต้นพาธ (/app เปล่า = หน้าหลักเท่านั้น) */
export function activeTileKey(tiles: readonly NavTile[], path: string | undefined | null): string | null {
  if (!path) return null;
  const p = path.split("?")[0]!.replace(/\/+$/, "") || "/";
  let best: NavTile | null = null;
  for (const x of tiles) {
    if (NATIVE_CODES.includes(x.code)) continue; // ทีม/ปฏิทิน = จอ native ไม่ใช่หน้าเว็บ
    const h = x.href.replace(/\/+$/, "");
    const hit = x.key === HOME_KEY ? p === h : p === h || p.startsWith(`${h}/`);
    if (hit && (!best || h.length > best.href.length)) best = x;
  }
  return best?.key ?? null;
}

/** QC/ทดสอบ: ล้าง store (เปลี่ยนผู้ใช้) */
export function resetNavSystems() {
  inflight.clear();
  current = null;
  emit({ cache: {}, failed: {}, live: null });
}
