// user-preferences.ts — "ค่าที่เป็นของคน ไม่ใช่ของร้าน" (B3 · เดิมอยู่ที่ modules/kanban/preferences.ts ของ K1.14)
//
// ทำไมย้ายมาที่ core: ตอน K1.14 มีค่าเดียว (`kanbanShortcuts`) เลยอยู่ในโมดูลบอร์ดงานได้
// พอ B3 เพิ่ม `navCollapsed` (ย่อ/ขยายแถบเมนูของโครงแอป ซึ่งไม่ใช่ของโมดูลไหนเลย) ก้อน Json
// เดียวกันเริ่มมีเจ้าของ 2 คน ⇒ ถ้าปล่อยให้ 2 ที่เขียนกันเอง วันหนึ่งจะมีใครเขียนทับทั้งก้อน
// แล้วลบค่าของอีกฝั่งทิ้งเงียบ ๆ (บทเรียนเดียวกับ outbox/consumer) — จึงมี "ที่เดียว" ที่รู้จัก
// รูปร่างของ prefs ทั้งหมด และ `src/lib/modules/kanban/preferences.ts` เหลือเป็นทางผ่าน
//
// เก็บที่ `User.prefs` (Json · ไมเกรชัน `20260929000000_kanban_v2_k`) — เป็นตัวตนข้าม tenant
// เหมือนตัว User เอง (คนเดียวเปิด 3 ร้าน ต้องไม่ต้องตั้งค่า 3 รอบ)
//
// 🔴 ทำไมเก็บใน DB ไม่ใช่ localStorage: มันคือค่าของ **คน** ไม่ใช่ของ **เครื่อง**
//    คนที่ปิดปุ่มลัดเพราะใช้โปรแกรมอ่านหน้าจอ ต้องปิดครั้งเดียวแล้วปิดทุกเครื่อง

import { prisma } from "./db";

/**
 * K2.11 — ความถี่ "อีเมลแจ้งเตือน" ของบอร์ดงาน
 * - `OFF` = ไม่ส่งอีเมลเลย (ยังได้ใบในแอปเหมือนเดิม — ปิดอีเมลไม่ใช่ปิดการแจ้งเตือน)
 * - `HOURLY` = รวมใบที่ยังไม่อ่านส่งเป็นฉบับเดียวทุกชั่วโมง (ค่าเริ่มต้น — เงียบพอที่จะไม่กวน)
 * - `INSTANT` = ส่งทันทีทีละใบ
 */
export type KanbanEmailMode = "OFF" | "HOURLY" | "INSTANT";
/** K2.11 — ความถี่ "อีเมลสรุปงาน" (digest) — คนละเรื่องกับอีเมลแจ้งเตือนรายใบข้างบน */
export type KanbanDigestMode = "OFF" | "DAILY" | "WEEKLY";

const EMAIL_MODES: readonly KanbanEmailMode[] = ["OFF", "HOURLY", "INSTANT"];
const DIGEST_MODES: readonly KanbanDigestMode[] = ["OFF", "DAILY", "WEEKLY"];

export type UserPreferences = {
  /** true = ปุ่มลัดคีย์บอร์ดของบอร์ดงานทำงาน (ค่าเริ่มต้น · K1.14) */
  kanbanShortcuts: boolean;
  /** true = ย่อแถบเมนูซ้ายเป็นรางไอคอน 56px (ค่าเริ่มต้น false = แถบเต็ม 288px · B3) */
  navCollapsed: boolean;
  /** K2.11: ความถี่อีเมลแจ้งเตือนของบอร์ดงาน (ค่าเริ่มต้น HOURLY) */
  kanbanEmailMode: KanbanEmailMode;
  /** K2.11: ความถี่อีเมลสรุปงานของบอร์ดงาน (ค่าเริ่มต้น DAILY) */
  kanbanDigest: KanbanDigestMode;
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = Object.freeze({
  kanbanShortcuts: true,
  navCollapsed: false,
  kanbanEmailMode: "HOURLY" as KanbanEmailMode,
  kanbanDigest: "DAILY" as KanbanDigestMode,
});

/**
 * อ่านค่าที่ผู้ใช้ตั้งไว้จาก Json ดิบ — ค่าที่ไม่รู้จัก/พังรูป = ใช้ค่าเริ่มต้น
 * (หน้าจอห้ามพังเพราะ prefs เพี้ยน · array/สตริง/null → ค่าเริ่มต้นทั้งชุด)
 */
export function parsePreferences(raw: unknown): UserPreferences {
  const src = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    kanbanShortcuts:
      typeof src.kanbanShortcuts === "boolean" ? src.kanbanShortcuts : DEFAULT_USER_PREFERENCES.kanbanShortcuts,
    navCollapsed: typeof src.navCollapsed === "boolean" ? src.navCollapsed : DEFAULT_USER_PREFERENCES.navCollapsed,
    // K2.11: ค่าที่ไม่รู้จัก (พิมพ์มือ/ของเก่า/สตริงแปลก) → ค่าเริ่มต้น ไม่ใช่ throw —
    // prefs เพี้ยนต้องไม่ทำให้ cron อีเมลของทั้งระบบล้มเพราะคนเดียว
    kanbanEmailMode: EMAIL_MODES.includes(src.kanbanEmailMode as KanbanEmailMode)
      ? (src.kanbanEmailMode as KanbanEmailMode)
      : DEFAULT_USER_PREFERENCES.kanbanEmailMode,
    kanbanDigest: DIGEST_MODES.includes(src.kanbanDigest as KanbanDigestMode)
      ? (src.kanbanDigest as KanbanDigestMode)
      : DEFAULT_USER_PREFERENCES.kanbanDigest,
  };
}

export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  if (!userId) return { ...DEFAULT_USER_PREFERENCES };
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { prefs: true } });
  return parsePreferences(row?.prefs ?? null);
}

/**
 * เขียนทับเฉพาะคีย์ที่ส่งมา — **ไม่เขียนทับทั้งก้อน**
 * (prefs ของโมดูลอื่นอยู่ใน Json เดียวกัน · เขียนทั้งก้อน = ลบของคนอื่นทิ้งเงียบ ๆ)
 */
export async function setUserPreferences(
  userId: string,
  patch: Partial<UserPreferences>,
): Promise<UserPreferences> {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { prefs: true } });
  const current =
    row?.prefs !== null && typeof row?.prefs === "object" && !Array.isArray(row?.prefs)
      ? (row.prefs as Record<string, unknown>)
      : {};
  const next = { ...current, ...patch };
  await prisma.user.update({ where: { id: userId }, data: { prefs: next } });
  return parsePreferences(next);
}

// ─────────────────────────────────────────────────────────────
// แถบบนแอปเลขา (เจ้าของอนุมัติแบบ topbar2 · 17 พ.ย.) — ลำดับไอคอนระบบ "ต่อคน ต่อร้าน"
//   เก็บที่ prefs.secSystemOrder = { [tenantId]: string[] } (คีย์ของ navSystems + "home") · ไม่มีไมเกรชัน (ใช้ User.prefs เดิม)
//   เจ้าของ/พนักงานแต่ละคนมีลำดับของตัวเอง · ลบแอปติดตั้งใหม่ยังอยู่ · เมนูเว็บไม่อ่านค่านี้ (ลำดับเว็บไม่เปลี่ยน)
//   🔴 เขียนด้วย UPDATE เดียวแบบ jsonb (ไม่อ่าน-แล้ว-เขียนทั้งก้อน) — คีย์อื่นใน prefs และร้านอื่นของคนเดียวกันไม่ถูกทับ
//   ไม่อยู่ใน UserPreferences (หน้าตั้งค่าเว็บไม่ต้องรู้จัก) · ค่าพังรูป = [] (ใช้ลำดับทะเบียน)
// ─────────────────────────────────────────────────────────────
export const SYSTEM_ORDER_MAX = 200;
const ORDER_KEY_RE = /^[A-Za-z0-9_:-]{1,80}$/;

/** ลำดับที่บันทึกของร้านนี้จาก prefs ดิบ (pure) — ไม่ใช่ array/คีย์แปลก = ตัดทิ้ง · ซ้ำ = ตัวแรก */
export function parseSystemOrder(raw: unknown, tenantId: string): string[] {
  const src = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const all = src.secSystemOrder !== null && typeof src.secSystemOrder === "object" && !Array.isArray(src.secSystemOrder) ? (src.secSystemOrder as Record<string, unknown>) : {};
  const list = all[tenantId];
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const k of list) if (typeof k === "string" && ORDER_KEY_RE.test(k) && !out.includes(k)) out.push(k);
  return out.slice(0, SYSTEM_ORDER_MAX);
}

export async function getSystemOrder(userId: string, tenantId: string): Promise<string[]> {
  if (!userId || !tenantId) return [];
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { prefs: true } });
  return parseSystemOrder(row?.prefs ?? null, tenantId);
}

/** บันทึกลำดับของร้านนี้ (แทนที่ทั้งรายการของร้านนี้เท่านั้น) — ผู้เรียกกรองคีย์ให้เหลือของร้านนี้ก่อน */
export async function setSystemOrder(userId: string, tenantId: string, keys: readonly string[]): Promise<string[]> {
  const clean: string[] = [];
  for (const k of keys) if (ORDER_KEY_RE.test(k) && !clean.includes(k)) clean.push(k);
  const list = JSON.stringify(clean.slice(0, SYSTEM_ORDER_MAX));
  await prisma.$executeRaw`
    UPDATE "User" SET
      "prefs" = jsonb_set(
        CASE WHEN jsonb_typeof("prefs") = 'object' THEN "prefs" ELSE '{}'::jsonb END,
        '{secSystemOrder}',
        (CASE WHEN jsonb_typeof("prefs"->'secSystemOrder') = 'object' THEN "prefs"->'secSystemOrder' ELSE '{}'::jsonb END)
          || jsonb_build_object(${tenantId}::text, ${list}::jsonb),
        true),
      "updatedAt" = NOW()
    WHERE "id" = ${userId}`;
  return JSON.parse(list) as string[];
}

// ─────────────────────────────────────────────────────────────
// ธีมสีของแอป Lekaa (22 ธ.ค. · เจ้าของสั่ง "ธีมผูกกับบัญชี") — คลังธีมของฉัน · ธีมหลัก · ธีมแยกตามระบบ
//   เก็บที่ prefs.appTheme (ต่อคน ข้ามร้าน/ข้ามเครื่อง · ไม่มีไมเกรชัน ใช้ User.prefs เดิม) · เขียนด้วย jsonb_set คีย์เดียว
//   รูปเดียวกับ apps/mobile/src/lib/custom-theme-store.ts · ค่าพังรูป = null (แอปใช้ค่าในเครื่อง/ค่าเริ่มต้น)
// ─────────────────────────────────────────────────────────────
export const APP_THEME_MAX = 24;
export const APP_THEME_TONES = ["gray", "white", "cream", "mist"] as const;
export type AppThemeItem = { id: string; name: string; accent: string; tone: (typeof APP_THEME_TONES)[number] };
export type AppThemePrefs = { themes: AppThemeItem[]; mainId: string; perSystem: boolean; bySystem: Record<string, string> };
const THEME_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const THEME_HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** ธีมของผู้ใช้จาก prefs ดิบ (pure) — ไม่มี/พังรูป = null · รายการที่พัง = ตัดทิ้ง · การอ้างถึงธีมที่ไม่มี = ตัดทิ้ง */
export function parseAppTheme(raw: unknown): AppThemePrefs | null {
  const src = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const v = src.appTheme;
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const themes: AppThemeItem[] = [];
  for (const x of Array.isArray(o.themes) ? o.themes : []) {
    if (x === null || typeof x !== "object") continue;
    const t = x as Record<string, unknown>;
    if (typeof t.id !== "string" || !THEME_ID_RE.test(t.id) || t.id === "mono" || themes.some((y) => y.id === t.id)) continue;
    if (typeof t.accent !== "string" || !THEME_HEX_RE.test(t.accent)) continue;
    if (!(APP_THEME_TONES as readonly string[]).includes(t.tone as string)) continue;
    themes.push({ id: t.id, name: typeof t.name === "string" ? t.name.slice(0, 24) : "", accent: t.accent.toLowerCase(), tone: t.tone as AppThemeItem["tone"] });
    if (themes.length >= APP_THEME_MAX) break;
  }
  const ids = new Set(["mono", ...themes.map((x) => x.id)]);
  const bySystem: Record<string, string> = {};
  if (o.bySystem !== null && typeof o.bySystem === "object" && !Array.isArray(o.bySystem)) {
    for (const [k, id] of Object.entries(o.bySystem as Record<string, unknown>)) {
      if (ORDER_KEY_RE.test(k) && typeof id === "string" && ids.has(id) && Object.keys(bySystem).length < SYSTEM_ORDER_MAX) bySystem[k] = id;
    }
  }
  return { themes, mainId: typeof o.mainId === "string" && ids.has(o.mainId) ? o.mainId : "mono", perSystem: o.perSystem === true, bySystem };
}

export async function getAppTheme(userId: string): Promise<AppThemePrefs | null> {
  if (!userId) return null;
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { prefs: true } });
  return parseAppTheme(row?.prefs ?? null);
}

/** บันทึกธีมของผู้ใช้ (แทนที่ทั้งก้อน appTheme เท่านั้น — คีย์อื่นใน prefs ไม่แตะ) · คืนค่าที่เก็บจริงหลังกรอง */
export async function setAppTheme(userId: string, value: unknown): Promise<AppThemePrefs> {
  const clean = parseAppTheme({ appTheme: value }) ?? { themes: [], mainId: "mono", perSystem: false, bySystem: {} };
  const json = JSON.stringify(clean);
  await prisma.$executeRaw`
    UPDATE "User" SET
      "prefs" = jsonb_set(CASE WHEN jsonb_typeof("prefs") = 'object' THEN "prefs" ELSE '{}'::jsonb END, '{appTheme}', ${json}::jsonb, true),
      "updatedAt" = NOW()
    WHERE "id" = ${userId}`;
  return clean;
}
