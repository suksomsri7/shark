// ที่เก็บธีมสีของผู้ใช้ (22 ธ.ค. 2026): คลังธีมของฉัน · ธีมหลักของแอป · ธีมแยกตามระบบ · ระบบที่เปิดอยู่ (scope)
//   เก็บในเครื่อง (เว็บ = localStorage · มือถือ = expo-secure-store) คีย์ "lekaa_themes" — ยังไม่ผูกกับบัญชี (รุ่นแรก)
//   scope = คีย์ช่องของแถบบน (NavTile.key: "team" "calendar" "home" หรือ key ของระบบ) — SecTopBar ตั้งตอนจออยู่หน้า
//   จอที่ไม่มีแถบบน (ห้องแชทเต็มจอ ฯลฯ) ใช้ scope ล่าสุดต่อ ⇒ สีไม่กระโดดตอนเข้าหน้าย่อยของระบบเดียวกัน
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { MONO_ID, MONO_THEME, isHex, isTone, type CustomTheme } from "@/src/theme/custom";

export type ThemeState = {
  /** ธีมที่ผู้ใช้สร้าง (ไม่รวม "ขาวดำ" ซึ่งมีเสมอ) */
  themes: CustomTheme[];
  mainId: string;
  perSystem: boolean;
  bySystem: Record<string, string>;
  scope: string | null;
};

const KEY = "lekaa_themes";
const MAX_THEMES = 24;
let state: ThemeState = { themes: [], mainId: MONO_ID, perSystem: false, bySystem: {}, scope: null };
const listeners = new Set<() => void>();

function parse(raw: string | null): Partial<ThemeState> | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const themes = (Array.isArray(v.themes) ? v.themes : [])
      .filter((x): x is CustomTheme => !!x && typeof x.id === "string" && x.id !== MONO_ID && typeof x.name === "string" && isHex(x.accent) && isTone(x.tone))
      .slice(0, MAX_THEMES);
    const ids = new Set([MONO_ID, ...themes.map((x) => x.id)]);
    const bySystem: Record<string, string> = {};
    if (v.bySystem && typeof v.bySystem === "object") for (const [k, id] of Object.entries(v.bySystem as Record<string, unknown>)) if (typeof id === "string" && ids.has(id)) bySystem[k] = id;
    return { themes, mainId: typeof v.mainId === "string" && ids.has(v.mainId) ? v.mainId : MONO_ID, perSystem: v.perSystem === true, bySystem };
  } catch {
    return null;
  }
}

function set(next: Partial<ThemeState>, persist = true) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
  if (!persist) return;
  const raw = JSON.stringify({ themes: state.themes, mainId: state.mainId, perSystem: state.perSystem, bySystem: state.bySystem });
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(KEY, raw);
    } else {
      void SecureStore.setItemAsync(KEY, raw).catch(() => {});
    }
  } catch {
    // เก็บไม่ได้ก็ยังใช้ค่าในหน่วยความจำต่อได้
  }
}

if (Platform.OS === "web") {
  try {
    const p = parse(typeof localStorage === "undefined" ? null : localStorage.getItem(KEY));
    if (p) state = { ...state, ...p };
  } catch {
    // ใช้ค่าเริ่มต้น
  }
} else {
  SecureStore.getItemAsync(KEY)
    .then((raw) => {
      const p = parse(raw);
      if (p) set(p, false);
    })
    .catch(() => {});
}

export const getThemeState = () => state;
export const subscribeThemeState = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function useThemeState(): ThemeState {
  return useSyncExternalStore(subscribeThemeState, getThemeState, getThemeState);
}

export const themeById = (s: ThemeState, id: string | null | undefined): CustomTheme => s.themes.find((x) => x.id === id) ?? MONO_THEME;
/** ธีมของช่องระบบ (ไม่ได้ตั้งแยก/ปิดธีมแยก = ธีมหลัก) */
export const themeForSystem = (s: ThemeState, key: string | null | undefined): CustomTheme => themeById(s, s.perSystem && key && s.bySystem[key] ? s.bySystem[key] : s.mainId);
/** ธีมที่จอใช้อยู่ตอนนี้ */
export const activeTheme = (s: ThemeState): CustomTheme => themeForSystem(s, s.scope);

export function setThemeScope(key: string | null) {
  if (state.scope !== key) set({ scope: key }, false);
}
export function saveTheme(th: CustomTheme) {
  if (th.id === MONO_ID) return;
  const at = state.themes.findIndex((x) => x.id === th.id);
  if (at < 0 && state.themes.length >= MAX_THEMES) return;
  set({ themes: at < 0 ? [...state.themes, th] : state.themes.map((x, i) => (i === at ? th : x)) });
}
export function deleteTheme(id: string) {
  if (id === MONO_ID) return;
  const bySystem = Object.fromEntries(Object.entries(state.bySystem).filter(([, v]) => v !== id));
  set({ themes: state.themes.filter((x) => x.id !== id), mainId: state.mainId === id ? MONO_ID : state.mainId, bySystem });
}
export const setMainTheme = (id: string) => set({ mainId: id });
export const setPerSystem = (on: boolean) => set({ perSystem: on });
export function setSystemTheme(key: string, id: string | null) {
  const bySystem = { ...state.bySystem };
  if (id) bySystem[key] = id;
  else delete bySystem[key];
  set({ bySystem });
}
export const newThemeId = () => "t" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
export const canAddTheme = (s: ThemeState) => s.themes.length < MAX_THEMES;
