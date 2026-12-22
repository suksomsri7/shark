// ธีม Airy ของเลขา AI — ทางเข้าเดียวของสี/ขนาดสำหรับจอใหม่ (components/airy/** + app/(app)/secretary/**)
// useTheme() = โหมดจาก theme-store (system|light|dark) ∩ โหมดของเครื่อง · ThemeProvider บังคับโหมดให้ลูกได้ (เช่น gallery แสดงทั้งสองโหมด)
// จอ 1.0 ยังใช้ src/theme.ts (C/R/S เดิม) — ไฟล์นี้ไม่เปลี่ยนจอ 1.0
import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import { Platform, useColorScheme, type ViewStyle } from "react-native";
import { useThemeMode, type ThemeMode } from "@/src/lib/theme-store";
import { light, legacyLight, type Palette, type SysKey, type ZoneKey } from "./light";
import { dark } from "./dark";
import { applyCustomTheme, customersPalette, type CustomTheme } from "./custom";
import { activeTheme, useThemeState } from "@/src/lib/custom-theme-store";
import { tokens, radii, spacing, type, size, cardGap, cardPad, type Tokens } from "./tokens";

export { light, dark, legacyLight, tokens, radii, spacing, type, size, cardGap, cardPad };
export type { Palette, SysKey, ZoneKey, Tokens, ThemeMode };

export type Theme = {
  /** โหมดที่ใช้จริงหลังรวมกับเครื่อง */
  scheme: "light" | "dark";
  /** ชุดสี */
  c: Palette;
  /** ขนาด */
  t: Tokens;
};

const ThemeCtx = createContext<Theme | null>(null);

// 22 ธ.ค.: ชุดสี = ชุดฐาน (สว่าง/มืด) + ธีมที่ผู้ใช้เลือก (ธีมหลัก หรือธีมของระบบที่เปิดอยู่ · src/lib/custom-theme-store)
//   แคชต่อ (โหมด · สีหลัก · โทนพื้น) ⇒ ทุกจอได้ object เดียวกัน ไม่สร้างใหม่ทุกครั้งที่วาด
const cache = new Map<string, Theme>();
function build(scheme: "light" | "dark", th: CustomTheme): Theme {
  const k = `${scheme}|${th.accent}|${th.tone}`;
  let v = cache.get(k);
  if (!v) {
    v = { scheme, c: applyCustomTheme(scheme === "dark" ? dark : light, th), t: tokens };
    if (cache.size > 80) cache.clear();
    cache.set(k, v);
  }
  return v;
}

/** ชุดสีของธีมหนึ่งในโหมดที่ระบุ (ไอคอนระบบบนแถบบน · สีที่ส่งให้หน้าเว็บในแอป) */
export const themePalette = (scheme: "light" | "dark", th: CustomTheme): Palette => build(scheme, th).c;

/** โหมดที่ใช้จริง: override จาก store ชนะ · "system" = ตามเครื่อง */
function useResolvedScheme(force?: "light" | "dark"): "light" | "dark" {
  const mode = useThemeMode();
  const sys = useColorScheme();
  if (force) return force;
  if (mode === "light" || mode === "dark") return mode;
  return sys === "dark" ? "dark" : "light";
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeCtx);
  const scheme = useResolvedScheme();
  const th = activeTheme(useThemeState());
  return ctx ?? build(scheme, th);
}

/** ชุดสีของธีมที่ระบุ (ตัวอย่างในหน้าธีมสี) — ไม่ขึ้นกับธีมที่ใช้อยู่ */
export function usePaletteOf(th: CustomTheme): Palette {
  return build(useResolvedScheme(), th).c;
}

/** ครอบจอ/ส่วนของจอ · `mode` = บังคับโหมด (ไม่ใส่ = ตาม store + เครื่อง) · `theme` = บังคับธีม (ตัวอย่างสด) */
export function ThemeProvider({ mode, theme, children }: { mode?: "light" | "dark"; theme?: CustomTheme; children?: ReactNode }) {
  const scheme = useResolvedScheme(mode);
  const cur = activeTheme(useThemeState());
  const value = build(scheme, theme ?? cur);
  return createElement(ThemeCtx.Provider, { value }, children);
}

/** ครอบจอโซนแชทลูกค้า: สีเฉพาะโซน (รอรับเรื่อง/ตัวเลข/แถบแจ้ง/วงกลมชื่อ) ตามสีหลักของธีม — ดู customersPalette */
export function CustomersThemeProvider({ children }: { children?: ReactNode }) {
  const cur = useTheme();
  const value = useMemo(() => ({ ...cur, c: customersPalette(cur.c) }), [cur]);
  return createElement(ThemeCtx.Provider, { value }, children);
}

// ───────── ตัวช่วยสไตล์ (สร้าง CSS string จากโทเคน — คอมโพเนนต์ไม่ต้องมีสีฝัง) ─────────

/** พื้นไล่สี: เว็บ = backgroundImage · มือถือ = experimental_backgroundImage (RN 0.86 new arch) */
export function bgImage(css: string): ViewStyle {
  return (Platform.OS === "web" ? { backgroundImage: css } : { experimental_backgroundImage: css }) as ViewStyle;
}

/** เงา CSS (RN 0.76+ และ react-native-web รับ string เดียวกัน) */
export function shadow(css: string): ViewStyle {
  return { boxShadow: css } as ViewStyle;
}

export const linear = (from: string, to: string, angle = 135) => `linear-gradient(${angle}deg, ${from}, ${to})`;

/** พื้นจอ .screen */
export function screenBg(c: Palette): ViewStyle {
  if (c.bg.spots.length === 0) return { backgroundColor: c.bg.base }; // ธีมพื้นเรียบ (ไม่มีวงไล่สี)
  const spots = c.bg.spots.map((s) => `radial-gradient(${s.w}px ${s.h}px at ${s.x} ${s.y}, ${s.color} 0%, transparent 70%)`).join(", ");
  return { backgroundColor: c.bg.base, ...bgImage(spots) };
}

/** กระจก .gl: พื้นไล่ + ขอบ + เงา (+ blur บนเว็บ) */
export function glassStyle(c: Palette, radius: number = radii.card): ViewStyle {
  const web = Platform.OS === "web" ? ({ backdropFilter: "blur(24px) saturate(180%)" } as ViewStyle) : null;
  return {
    borderRadius: radius,
    borderWidth: 1.5,
    borderColor: c.glass.border,
    ...bgImage(linear(c.glass.fillFrom, c.glass.fillTo)),
    ...shadow(c.glass.shadow),
    ...web,
  };
}

/** S2.14 F1: แถบรองใต้ของลอยล่าง — ไล่จากใสด้านบนเป็นพื้นจอทึบ (การ์ดที่เลื่อนผ่านไม่ทะลุขึ้นมาข้างปุ่ม/ช่องพิมพ์) */
export function dockStyle(c: Palette): ViewStyle {
  return bgImage(`linear-gradient(180deg, ${c.dock.fade} 0%, ${c.dock.solid} 34%, ${c.dock.solid} 100%)`);
}

/** S2.14 F1: ช่องพิมพ์ลอย = พื้นทึบ (surface ของแถบ) + ขอบ/เงาแบบกระจก — ไม่โปร่งเหมือน .gl */
export function solidBarStyle(c: Palette, radius: number = radii.input): ViewStyle {
  return { borderRadius: radius, borderWidth: 1.5, borderColor: c.glass.border, backgroundColor: c.dock.bar, ...shadow(c.glass.shadow) };
}

/** ลูกแก้ว .ao.o1 */
export function orbStyle(c: Palette, d: number): ViewStyle {
  const o = c.orb;
  const img = [
    `radial-gradient(circle at 30% 25%, ${o.hi} 0%, ${o.hi} 8%, transparent 24%)`,
    `radial-gradient(circle at 72% 75%, ${o.c1}, transparent 62%)`,
    `radial-gradient(circle at 22% 70%, ${o.c2}, transparent 60%)`,
    `radial-gradient(circle, ${o.coreIn}, ${o.coreMid} 72%, ${o.coreOut})`,
  ].join(", ");
  return { width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: o.border, ...bgImage(img), ...shadow(o.shadow) };
}

/** วงรอบจุดสถานะ (.run/.wait box-shadow 0 0 0 4px) */
export function haloStyle(color: string, halo: number = size.halo): ViewStyle {
  return shadow(`0px 0px 0px ${halo}px ${color}`);
}

/** สีพื้นของปุ่มไอคอน active ตามโซน (มติ 16) */
export function zoneColor(c: Palette, zone: ZoneKey): string {
  return zone === "secretary" ? c.accent : c.zone[zone];
}

// ───────── สเกลของจอเลขา (RESOLUTIONS §F R-UI1 · ย้ายจากไฟล์จอมาไว้ที่ธีมในใบ S2.1) ─────────
// จอในภาพแบบกว้าง 536 px = 1.37× ของเครื่อง 390 dp ⇒ ตำแหน่ง/ระยะแนวตั้ง = ค่าในแบบ × 0.73 (`F.v(px)`)
// ตัวอักษรของ C3 (S0.2) ≈ 0.85 ของแบบ — ชุดค่าที่ภาพคู่ C3 ผ่านแล้ว (`F.title` ฯลฯ) · จอใหม่ใช้ `type` ของ tokens
export const F = {
  /** ตัวคูณตำแหน่ง/ระยะแนวตั้งจากแบบ */
  k: 0.73,
  /** px ของแบบ → dp ของแอป (ปัดเป็นจำนวนเต็ม) */
  v: (px: number) => Math.round(px * 0.73),
  title: 30,
  sub: 14,
  h2: 22,
  p: 14,
  row: 14,
  rowSub: 12,
} as const;
