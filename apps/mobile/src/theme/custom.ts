// ธีมสีที่ผู้ใช้ปรับเอง (22 ธ.ค. 2026 · เจ้าของอนุมัติภาพร่าง /root/mockups/lekaa-rail rail2–rail5)
//   ค่าเริ่มต้น = "ขาวดำ" (พื้นเทากลาง · แผ่นขาว · จุดเน้นดำ) · ผู้ใช้สร้างธีมของตัวเองได้หลายแบบ · ตั้งแยกต่อระบบได้
//   ธีม = สีหลัก (accent) + โทนพื้น (tone) — ชุดสีเต็มได้จาก applyCustomTheme(ชุดฐาน สว่าง/มืด, ธีม)
//   โหมดมืด (ตั้งค่าบัญชี → ธีม) ยังคุมแยก: มืด = ชุด dark เดิม + สีหลักของธีม (ธีมขาวดำ = สีหลักของชุด dark)
// สีอยู่ได้แค่ในโฟลเดอร์ theme ⇒ ชุดสีสำเร็จ/โทนพื้นอยู่ไฟล์นี้
import type { Palette } from "./light";

export type ToneKey = "gray" | "white" | "cream" | "mist";
export type CustomTheme = { id: string; name: string; accent: string; tone: ToneKey };

export const MONO_ID = "mono";
export const MONO_ACCENT = "#1a1a18";
export const MONO_THEME: CustomTheme = { id: MONO_ID, name: "", accent: MONO_ACCENT, tone: "gray" };

/** สีหลักสำเร็จ (แถบสีในหน้าแก้ไขธีม) — key = คีย์ข้อความ theme.color.<key> */
export const ACCENTS: readonly { key: string; hex: string }[] = [
  { key: "black", hex: MONO_ACCENT },
  { key: "gray", hex: "#6b6b66" },
  { key: "blue", hex: "#1877f2" },
  { key: "sea", hex: "#0e7490" },
  { key: "green", hex: "#1f9e4b" },
  { key: "lime", hex: "#6a9a12" },
  { key: "yellow", hex: "#c98a00" },
  { key: "orange", hex: "#f2762e" },
  { key: "red", hex: "#e5484d" },
  { key: "pink", hex: "#e0559a" },
  { key: "purple", hex: "#7c5cdb" },
  { key: "indigo", hex: "#4654d8" },
];

/** โทนพื้น: base = พื้นโครงหลังแผ่น · sheet = แผ่นเนื้อหา · box = กล่อง/รายการในแผ่น
 *  1 ม.ค. 2570 (โครงจอใหม่): gray = ค่าในภาพร่าง · white เดิมเป็นพื้นขาวกล่องเทา ⇒ แผ่นขาวกล่องเทาเท่าเดิม พื้นโครงเทาจางพอเห็นขอบแผ่น */
export const TONES: Record<ToneKey, { base: string; sheet: string; box: string }> = {
  gray: { base: "#ebebe8", sheet: "#ffffff", box: "#f5f5f3" },
  white: { base: "#f6f6f5", sheet: "#ffffff", box: "#f4f4f2" },
  cream: { base: "#f3efe6", sheet: "#fffdf8", box: "#f7f3ea" },
  mist: { base: "#e6efef", sheet: "#ffffff", box: "#f0f5f5" },
};
export const TONE_KEYS: readonly ToneKey[] = ["gray", "white", "cream", "mist"];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);
export const isTone = (v: unknown): v is ToneKey => typeof v === "string" && v in TONES;

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;

/** ปรับอ่อน–เข้ม: step -2..2 (ลบ = ผสมขาว · บวก = ผสมดำ) */
export const SHADE_STEPS: readonly number[] = [-2, -1, 0, 1, 2];
export function shade(hex: string, step: number): string {
  const [r, g, b] = rgb(hex);
  const k = Math.min(Math.abs(step), 2) * 0.2;
  const to = step < 0 ? 255 : 0;
  return toHex(r + (to - r) * k, g + (to - g) * k, b + (to - b) * k);
}

/** ตัวอักษรบนสีหลัก: ขาว/ดำ ตามความสว่าง (WCAG relative luminance) */
export function onColor(hex: string): string {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#16161c" : "#ffffff";
}

/** ชุดสีเต็มของธีม — ฐาน = light/dark เดิม (คีย์ครบเท่าเดิม) แล้วทับเฉพาะค่าที่ธีมคุม */
export function applyCustomTheme(base: Palette, th: CustomTheme): Palette {
  const mono = th.accent.toLowerCase() === MONO_ACCENT;
  if (base.isDark) {
    if (mono) return base; // ขาวดำในโหมดมืด = ชุด dark เดิม (จุดเน้นขาว)
    const on = onColor(th.accent);
    return {
      ...base,
      accent: th.accent,
      onAccent: on,
      zone: { ...base.zone, secretary: th.accent, customers: th.accent, team: th.accent, onZone: on },
      team: { ...base.team, unreadBg: th.accent, unreadFg: on },
      bubbleUser: { from: th.accent, to: th.accent, fg: on },
    };
  }
  const tone = TONES[th.tone] ?? TONES.gray;
  const on = onColor(th.accent);
  const clear = alpha(tone.sheet, 0);
  return {
    ...base,
    bg: { base: tone.sheet, spots: [] },
    shell: { ...base.shell, bg: tone.base },
    box: tone.box,
    surface: "#ffffff",
    glass: { fillFrom: tone.box, fillTo: tone.box, border: "rgba(0,0,0,0.04)", shadow: "0px 0px 0px rgba(0,0,0,0)" },
    text: "#1a1a18",
    icon: "#1a1a18",
    accent: th.accent,
    onAccent: on,
    accentShadow: `0px 8px 20px ${alpha(th.accent, 0.22)}`,
    tabShadow: `0px 4px 10px ${alpha(th.accent, 0.18)}`,
    zone: { ...base.zone, secretary: th.accent, customers: th.accent, team: th.accent, onZone: on },
    team: { ...base.team, unreadBg: th.accent, unreadFg: on, tagBg: alpha(th.accent, 0.1), tagFg: mono ? "#55554f" : th.accent },
    bubbleUser: { from: th.accent, to: th.accent, fg: on },
    bubbleOther: { from: tone.box, to: tone.box, fg: "#1a1a18" },
    inputBg: tone.box,
    dock: { fade: clear, solid: tone.sheet, bar: "#ffffff" },
    chip: { bg: "rgba(0,0,0,0.06)", fg: "#55554f" },
    tab: { fg: "#55554f" },
    seg: { ...base.seg, track: "rgba(0,0,0,0.06)" },
    btnOff: { bg: "rgba(0,0,0,0.12)", fg: "#8a8a85" },
    sheet: { from: "#ffffff", to: "#ffffff", grab: "#d1d1cc" },
    sysTag: { bg: "rgba(0,0,0,0.06)", fg: "#55554f" },
    topPanel: { ...base.topPanel, panelFade: clear, bg: tone.sheet, fade: clear, fadeTo: tone.sheet, link: mono ? "#1a1a18" : th.accent },
    divider: "rgba(0,0,0,0.08)",
  };
}

/** โซนแชทลูกค้า (22 ธ.ค. · เจ้าของสั่งจากเครื่องจริง "หน้านี้สีควรเปลี่ยนตามธีม"): รอรับเรื่อง · ตัวเลข · แถบแจ้ง · ป้าย AI/เว็บแชท · วงกลมชื่อ = สีหลักของธีม
 *  🔴 ใช้เฉพาะโซนลูกค้า (CustomersThemeProvider) — จออื่นยังใช้สีเตือน/อนุมัติ/ผิดพลาดเดิม · ป้าย LINE/FB ฯลฯ คงสีแบรนด์ช่องทาง */
export function customersPalette(p: Palette): Palette {
  const fg = p.isDark && p.accent.toLowerCase() !== "#f2f2f7" ? shade(p.accent, -2) : p.accent; // โหมดมืด: ตัวหนังสือสีหลักอ่อนลงให้อ่านออก
  const on = p.onAccent;
  const sys = Object.fromEntries(Object.keys(p.sys).map((k) => [k, p.accent])) as unknown as Palette["sys"];
  return {
    ...p,
    sys,
    onSys: on,
    zone: { ...p.zone, customers: p.accent, onZone: on },
    status: { ...p.status, wait: p.accent, waitHalo: alpha(p.accent, 0.2) },
    warn: { bg: alpha(p.accent, 0.12), fg },
    channel: { ...p.channel, WEBCHAT: p.accent },
    cust: { ...p.cust, bannerBg: alpha(p.accent, 0.12), bannerFg: fg, ai: fg, aiBg: alpha(p.accent, 0.08), aiBorder: alpha(p.accent, 0.5), waiting: p.accent },
  };
}
