// แถบบนของแอปเลขา 3 โซน (แบบ §10 "แถบบนทุกหน้า" · sec-k.jpg · มติ 14/16 · R1 R2) — ขยาย components/airy/TopBar
// ซ้าย 3 ปุ่มโซน: เลขา (message-circle → /secretary) · ลูกค้า (inbox → /customers) · ทีม (users → /secretary/staff)
// 15 พ.ย. (เจ้าของสั่ง): ตัดปุ่ม "ลูกค้า" ออกจากแถบบน — ซ้ำกับช่อง "แชทลูกค้า" ในแผ่นเปิดระบบ (แตะช่องนั้น = จอแชท native /customers ไม่ใช่เว็บ)
//   ปุ่มของโซนปัจจุบัน = พื้นทึบสีโซน (accent / zone.customers / zone.team ใน src/theme) · badge ต่อปุ่ม (≤ 99 · มีจุดเมื่อ > 0)
// ขวา: ? (help-circle → /secretary/help) + ปุ่ม + ตามโซน: เลขา → /secretary/new · ลูกค้า = ไม่มี + · ทีม → /secretary/staff/invite
// กลาง: ชื่อกิจการ active (จาก /api/mobile/me) + ลูกศรเล็ก แตะ = ตัวสลับกิจการ (BusinessSwitcherSheet) · `center="none"` = ว่าง (จอ A1/C3 วางชื่อใหญ่เอง)
// 14 พ.ย. (เจ้าของสั่ง): ชื่อกิจการย้ายเป็นไอคอนกิจการ (BizIcon) ซ้ายสุดของแถบ แตะ = ตัวสลับกิจการ · ไอคอนเลขา = รูปคน (user)
// 14 พ.ย. รอบ 2 (เจ้าของสั่ง): ซ้าย = [กิจการ] [เลขา][ลูกค้า][ทีม][ระบบ][?] · ขวา = ปุ่ม + อย่างเดียว (ปุ่มระบบถูกเอาออกในรอบ 3)
// 14 พ.ย. รอบ 3 (เจ้าของอนุมัติแบบ bizsheet4): เอาปุ่มระบบ (grid) ออก ⇒ ซ้าย = [กิจการ] [เลขา][ลูกค้า][ทีม][?] · ขวา = +
//   ไอคอนกิจการเป็น "วงกลม" ทุกที่ (แถบบน/ชีต/รายการ) · แตะ = ชีตกิจการ (BusinessSwitcherSheet: เปิดระบบ ⚙ ⇄) — เข้าระบบของเว็บจากตารางในชีตนั้น
//   zone="systems" = หน้าระบบ (WebView) ⇒ ไม่มีปุ่มโซนใดทึบ และไม่มีปุ่ม +
// ไม่มีรูปโปรไฟล์ · ไอคอน Feather เท่านั้น (R-UI2) · badges ไม่ส่งมา ⇒ อ่าน store กลาง useZoneBadgeCounts (src/api/secretary.ts) พลาด = 0
// CAL2.1 (มติ M1 · แบบ cal-1.png จอ 2): ปุ่มปฏิทิน (calendar → /secretary/calendar) ถัดจาก "ทีม" · badge แดง = badges.calendar (เรื่องวันนี้ที่ยังไม่เสร็จ)
//   zone="calendar" = จอปฏิทิน (ปุ่มปฏิทินทึบสี accent แบบเดียวกับเลขา) · ช่องปุ่มซ้ายแคบลงเป็น 6 (จอ ≥ 375 ไม่ล้น)
// S2.14 badge 3 ไอคอนจาก `GET secretary/badges` เส้นเดียว: เลขา = approvals (กิจการนี้) · ลูกค้า = customers (ห้องที่ยังไม่อ่าน) ·
//   ทีม = team.invites + team.help + team.support · โหลดที่ layout ของโซน (focus/foreground) + หลัง action (scheduleZoneBadges) · ปุ่ม ? ทุกจอที่มีแถบนี้
// 17 พ.ย. (เจ้าของอนุมัติแบบ topbar2 · /root/mockups/topbar-systems): แถบบน = ทุกระบบที่ร้านเปิด + แผ่นดึงลงแทนชีตล่าง
//   ซ้าย = ไอคอนกิจการ (อยู่กับที่ ไม่เลื่อน) · ถัดไป = แถบเลื่อนแนวนอนแถวเดียว (ไม่มีแถบเลื่อน): [ทีม][ปฏิทิน] (คงที่ ลำดับเดิม badge เดิม)
//     → ไอคอนกลม 1 ปุ่มต่อ 1 ระบบที่เปิด (ชุดเดียวกับตารางในแผ่น รวม "หน้าหลัก" · ลำดับที่ผู้ใช้จัดเอง ต่อคน ต่อร้าน) → [?] ท้ายสุด
//     ยาวเกินจอ = ขอบขวาจาง (เลื่อนแล้ว = ขอบซ้ายจางด้วย) · ปุ่ม + ของโซน (ถ้าจอนั้นมี) อยู่กับที่ทางขวานอกแถบเลื่อน
//   ไอคอนระบบ = สีของระบบนั้น (ธีม c.navSys · สว่าง/มืด) · ระบบที่เปิดอยู่ = วงกลมทึบเข้มไอคอนขาว (แบบเดียวกับโซนที่ active) · แชทลูกค้าคง badge ยังไม่อ่าน
//     แตะ = เหมือนแตะช่องเดียวกันในตาราง (ระบบเว็บ = หน้าระบบ "/" ?open= · แชทลูกค้าที่อ่านได้ = จอ native /customers)
//     "เปิดอยู่": หน้าระบบ (zone="systems") = ช่องที่ href ตรงพาธเว็บ (`activePath` จากข้อความ page-context) · โซนลูกค้า = ระบบแชทช่องแรก
//   แตะไอคอนกิจการ หรือ "ลากแถบบนลง" = แผ่นดึงลงจากขอบบน (BusinessSwitcherSheet · แถบนี้ยังเห็นอยู่บนแผ่น) · ลำดับ/รายการระบบอ่านจาก store กลาง ./navSystems
//   (ลากจัดลำดับในแผ่น = แถบนี้เรียงตามทันที) · badge ทุกปุ่มบนแถบ = แดง (แบบ topbar2 · เดิมทีม = ส้ม) · testID เดิม sec-top-* คงไว้ · ใหม่: sec-top-strip · sec-top-sys-<key> · sec-top-fade-l/-r
// 17 พ.ย. (เจ้าของสั่งจากเครื่องจริง: ทีม/ปฏิทิน จัดลำดับได้ · เว้นที่เหนือแถวแรก): เลิกปุ่มโซนคงที่ [ทีม][ปฏิทิน] หน้าแถบ
//   ⇒ แถบเลื่อน = ลำดับของผู้ใช้ล้วน (ทีม/ปฏิทิน = ช่องในตัวของ ./navSystems แบบ "home" · ผู้ใช้เดิม = ทีม ปฏิทิน หน้าสุดเหมือนเดิม) · ไอคอนกิจการซ้ายสุดนอกลำดับ · ? ท้ายสุดนอกลำดับ
//   ช่องที่เปิดอยู่: โซนทีม = ช่องทีม · โซนปฏิทิน = ช่องปฏิทิน → วงกลมทึบเข้ม (c.accent) เหมือนทุกช่อง (เลิกพื้นม่วง zone.team) · badge ทีม/ปฏิทินเดิม (props badges / store โซน)
//   testID เดิมคงไว้: sec-top-team · sec-top-calendar (+ -badge) · ช่องอื่น sec-top-sys-<key> · ปุ่มโซนเดิมไม่ได้ซ่อนตามสิทธิ์ (ตัวกรอง custOk ใช้กับ "ลูกค้า" ที่ถอดไปแล้ว) ⇒ ทุกคนมี 2 ช่องนี้เหมือนเดิม
//   ช่อง "home" ชื่อ "Dashboard" ไอคอน grid (เจ้าของสั่งวันเดียวกัน)
// 12 ธ.ค. (เจ้าของเลือกแบบ A · /root/mockups/biz-switch-v2/reorder.png): จัดลำดับบนแถบนี้เลย (แผ่นระบบของร้านถูกตัดออก)
//   กดค้างไอคอน ~0.4 วิ = โหมดจัดลำดับ + ลากต่อได้ทันที (./SysStrip) · Host วาดแถบดำ "ลากไอคอนเพื่อจัดลำดับ · เสร็จ" + พื้นมืดใต้แถบ (switcher.edit)
//   ระหว่างจัด: ไอคอนกิจการจาง แตะไม่ได้ · ไม่มี + · ท่าลากแถบลงปิด · "เสร็จ"/แตะพื้นมืด = บันทึก (saveNavOrder · PUT systems/order) · ออกจากจอระหว่างจัด = บันทึกเหมือนกัน
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { PhoneNavCtx, RailCtx } from "@/src/components/ui/rail";
import { useIsFocused, usePathname, useRouter } from "expo-router";
import { setThemeScope } from "@/src/lib/custom-theme-store";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { Icon, IconBtn, type IconName } from "@/src/components/airy";
import { useAuth } from "@/src/lib/auth-context";
import { useOwnAi } from "@/src/lib/own-ai";
import { BIZ_SETTING_ROLES, useZoneBadgeCounts } from "@/src/api/secretary";
import { useT, type I18nKey } from "@/src/i18n";
import { F, bgImage, linear, shadow, useTheme, type ZoneKey } from "@/src/theme/index";
import { size, type as T } from "@/src/theme/tokens";
import { useBusinessSwitcher } from "./BusinessSwitcherSheet";
import { APPROVALS_KEY, CAL_KEY, HOME_KEY, SETTINGS_KEY, TEAM_KEY, activeTileKey, loadNavSystems, mergeMovedOrder, saveNavOrder, setLiveOrder, useNavTiles, type NavTile } from "./navSystems";
import { PhoneNav } from "./PhoneNav";
import { SysStrip } from "./SysStrip";
/** 12 ธ.ค. (เจ้าของสั่ง): ปุ่ม ? (ช่วยเหลือ) ยังไม่เปิดให้บริการ — ซ่อนจากแถบบน · เปิดคืน = true */
const SHOW_HELP = false;
import { useOpenSystem } from "./openSystem";
// 15 พ.ย. (เจ้าของอนุมัติแบบ fab6 · Lekaa FAB): ถอดไอคอนเลขา (คน) ⇒ แถบ = [กิจการ][ทีม][ปฏิทิน][?] · สั่งงานใหม่/รายการงาน = ปุ่มลอย Lekaa (ไม่มี + ของโซนเลขาแล้ว)
import { useCalSheet } from "@/src/components/calendar/AddCalSheet";

export type SecZone = ZoneKey | "systems" | "calendar"; // "secretary" | "customers" | "team" | "systems" (หน้าระบบ WebView · ไม่มีปุ่มโซนใดทึบ) | "calendar" (CAL2.1)
export type ZoneBadges = { secretary?: number; customers?: number; team?: number; calendar?: number };

/** testID เดิมของปุ่มโซน (fixture QC เดิมยังหาเจอ) — ช่องอื่น = sec-top-sys-<key> */
const LEGACY_ID: Record<string, string> = { [TEAM_KEY]: "sec-top-team", [CAL_KEY]: "sec-top-calendar" };

/** ปุ่ม + ของแต่ละโซน (ลูกค้า/ระบบ = ไม่มี) */
const PLUS: Record<SecZone, { path: string; label: I18nKey } | null> = {
  secretary: null, // Lekaa FAB: งานใหม่เข้าจากแผ่น Lekaa
  customers: null,
  systems: null,
  calendar: { path: "/secretary/calendar", label: "cal.plus.cal" },
  team: { path: "/secretary/team/add", label: "sec.top.invite" }, // B27: เพิ่มคนด้วยเบอร์ (จอเชิญ SMS เดิมถอดแล้ว)
};

/** ตัวเลขบน badge: 0 = ไม่แสดง · เกิน 99 = "99+" */
export function badgeText(n: number | undefined): string | null {
  if (!n || n <= 0) return null;
  return n > 99 ? "99+" : String(Math.floor(n));
}

/** ตำแหน่งเลื่อนของรางซ้าย (ร่วมทุกจอ · จำระหว่างที่แอปเปิดอยู่) */
let railY = 0;

export type SecTopBarProps = {
  zone: SecZone;
  /** ใส่มา = ใช้ค่านี้ (ไม่ดึงเอง) */
  badges?: ZoneBadges;
  /** เดิม: "tenant" = ชื่อกิจการกลางแถบ — topbar2 ไม่มีที่ว่างกลางแถบแล้ว (แถบเลื่อนเต็มกว้าง) ค่านี้ไม่มีผล คงไว้ให้จอเดิมคอมไพล์ได้ */
  center?: "tenant" | "none";
  testID?: string;
  /** false = ซ่อนปุ่ม + ของโซน (เช่น STAFF ในโซนทีม = อ่านอย่างเดียว · S2.10) */
  showPlus?: boolean;
  /** S2.15 จอช่วยเหลือ (H1): ปุ่ม ? ทึบ · ไม่มีปุ่มโซนใดทึบ (แบบ sec-h.jpg หน้า 1) */
  helpOn?: boolean;
  /** help-cases (15 พ.ย.): ปุ่ม + ของจอนั้นเอง (จอช่วยเหลือ = แจ้งปัญหาใหม่) — ใส่มา = แทนเส้นทางของโซน */
  onPlus?: () => void;
  plusLabel?: I18nKey;
  /** topbar2: พาธเว็บของหน้าระบบที่เปิดอยู่ (zone="systems") — ไฮไลต์ไอคอนระบบนั้น */
  activePath?: string | null;
  /** ภายใน: สำเนาแถบที่วาดบนแผ่นดึงลง (แตะไอคอนกิจการ = ปิดแผ่น · ไม่มีท่าลากลง) */
  inPanel?: boolean;
};

export function SecTopBar(props: SecTopBarProps) {
  const { zone, badges, testID = "sec-top", showPlus = true, helpOn = false, onPlus, plusLabel, activePath, inPanel = false } = props;
  const { c } = useTheme();
  const rail = useContext(RailCtx);
  const phoneNav = useContext(PhoneNavCtx);
  const { tenants, activeTenantId } = useAuth();
  const canSystems = BIZ_SETTING_ROLES.includes(tenants.find((x) => x.tenantId === activeTenantId)?.role ?? ""); // ⊞ เปิด/ปิดระบบ = เจ้าของ/ผู้จัดการ
  const pathname = usePathname();
  const inSettings = pathname.startsWith("/secretary/settings");
  const ownAi = useOwnAi();
  const t = useT();
  const router = useRouter();
  const switcher = useBusinessSwitcher();
  const calSheet = useCalSheet(); // CAL2.6: + ของโซนเลขา = แผ่นเลือก (สั่งงาน / เพิ่มเตือน/นัด) · โซนปฏิทิน = แผ่นเพิ่มเตือนตรง · นอก Host = เส้นเดิม
  const shared = useZoneBadgeCounts(); // R-S2.1e: store กลาง (โหลดที่ layout ของโซน) ไม่ยิงต่อ mount
  const counts = badges ?? shared;
  const plus = !showPlus ? null : onPlus ? { path: "", label: plusLabel ?? PLUS[zone]?.label ?? "sec.top.new" } : PLUS[zone];
  const { tiles, loaded: navLoaded, order: navOrder, key: navK } = useNavTiles(counts);
  // H3-R2 (เจ้าของสั่ง 25 ธ.ค. · AI ของเราปิด): โทรศัพท์ = ⚙ ตั้งค่า ปักขวาสุดนอกแถบเลื่อน เห็นตลอด (แท็บเล็ตมี ⚙ ท้ายรางเดิม) · เปิด = แถบเดิมทุกอย่าง
  const pinSettings = !ownAi && !rail;
  const openSystem = useOpenSystem();
  const activeKey = helpOn
    ? null
    : !ownAi && inSettings
      ? SETTINGS_KEY
      : !ownAi && pathname.startsWith("/secretary/inbox")
        ? APPROVALS_KEY
    : zone === "systems"
      ? activeTileKey(tiles, activePath)
      : zone === "customers"
        ? (tiles.find((x) => x.code === "CHAT")?.key ?? null)
        : zone === "team"
          ? TEAM_KEY
          : zone === "calendar"
            ? CAL_KEY
            : null;

  // 22 ธ.ค. (ธีมแยกตามระบบ): จอที่อยู่หน้า = บอกที่เก็บธีมว่าเปิดระบบไหนอยู่ ⇒ สีทั้งจอเป็นธีมของระบบนั้น
  //   (จอที่ไม่มีแถบบน เช่น ห้องแชทเต็มจอ ใช้ค่าล่าสุดต่อ) · โซนเลขา/ตั้งค่า (activeKey = null) = ธีมหลัก
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) setThemeScope(activeKey === APPROVALS_KEY || activeKey === SETTINGS_KEY ? null : activeKey);
  }, [focused, activeKey]);
  // รางซ้าย: แต่ละจอมีรางของตัวเอง ⇒ จำตำแหน่งเลื่อนร่วมกัน เปลี่ยนหน้าแล้วรางไม่เด้งกลับบนสุด
  const railRef = useRef<ScrollView>(null);
  const [railAt] = useState(() => ({ x: 0, y: railY })); // เฟรมแรกของจอใหม่ = ตำแหน่งเดิม (สลับระบบแล้วรางไม่กระตุก)
  useEffect(() => {
    if (focused) railRef.current?.scrollTo({ y: railY, animated: false });
  }, [focused]);

  // ── เปิดแผ่น: แตะไอคอนกิจการ / ลากแถบลง — ส่งตำแหน่งแถบ (วางสำเนาบนแผ่นตรงที่เดิม) + props ของแถบ ──
  const rowRef = useRef<View>(null);
  const measure = useCallback((cb: (r: { x: number; y: number; w: number; h: number }) => void) => {
    const v = rowRef.current;
    if (!v) return cb({ x: 0, y: 0, w: 0, h: 0 });
    v.measureInWindow((x, y, w, h) => cb({ x, y, w, h }));
  }, []);
  const panelOpts = useMemo(() => ({ bar: { ...props, inPanel: true }, measure }), [props, measure]);
  const openPanel = useCallback(() => (inPanel ? switcher.close() : switcher.open(panelOpts)), [inPanel, switcher, panelOpts]);
  const beginDrag = useCallback(() => switcher.begin(panelOpts), [switcher, panelOpts]);
  const drag = switcher.drag;
  // ── จัดลำดับบนแถบ (12 ธ.ค. แบบ A) ──
  const [editing, setEditing] = useState(false);
  const canEdit = !!drag && !inPanel; // ใบ H3: ช่องปัก (รออนุมัติ·ปฏิทิน·แชท·ทีม) ลากไม่ได้ (SysStrip) — ระบบของร้านจัดลำดับได้เหมือนเดิม
  const liveRef = useRef<string[] | null>(null);
  const editRef = useRef(false);
  const finishEdit = useCallback(() => {
    if (!editRef.current) return;
    editRef.current = false;
    setEditing(false);
    switcher.edit(null);
    const keys = liveRef.current;
    liveRef.current = null;
    if (!navK || !keys) return setLiveOrder(null);
    saveNavOrder(navK, keys).catch(() => void loadNavSystems(navK, true));
  }, [switcher, navK]);
  const startEdit = useCallback(() => {
    if (editRef.current) return;
    editRef.current = true;
    setEditing(true);
    switcher.edit({ measure, onDone: finishEdit });
  }, [switcher, measure, finishEdit]);
  const orderRef = useRef({ order: navOrder, tiles });
  orderRef.current = { order: navOrder, tiles };
  const onMove = useCallback((all: string[]) => {
    const { order, tiles: cur } = orderRef.current;
    const pinned = new Set(cur.filter((x) => x.pinned).map((x) => x.key));
    // ไม่มีช่องปัก (AI ของเราเปิด) = ลำดับที่ลากตรง ๆ แบบเดิม · มีช่องปัก = เรียงเฉพาะช่องที่ลากได้ลงที่เดิม (ทีม/แชท/ปฏิทินในลำดับที่เก็บไม่ขยับ)
    const keys = pinned.size ? mergeMovedOrder(order, all.filter((k) => !pinned.has(k))) : all;
    liveRef.current = keys;
    setLiveOrder(keys);
  }, []);
  // ออกจากจอระหว่างจัด = บันทึก (ไม่ทิ้งแถบดำค้างบน Host)
  const finishRef = useRef(finishEdit);
  finishRef.current = finishEdit;
  useEffect(() => () => finishRef.current(), []);

  const pan = useMemo(() => {
    const g = Gesture.Pan().activeOffsetY(12).failOffsetX([-14, 14]).enabled(!!drag && !inPanel && !editing);
    if (!drag) return g;
    const { progress, travel, settle } = drag;
    return g
      .onStart(() => {
        scheduleOnRN(beginDrag);
      })
      .onUpdate((e) => {
        progress.value = Math.min(1, Math.max(0, e.translationY / Math.max(1, travel.value)));
      })
      .onEnd((e) => {
        scheduleOnRN(settle, progress.value > 0.35 || e.velocityY > 700);
      });
  }, [drag, inPanel, beginDrag, editing]);

  // ── ขอบจางของแถบเลื่อน ──
  const [box, setBox] = useState({ w: 0, cw: 0, x: 0 });
  const onScrollX = useCallback((x: number) => setBox((b) => (Math.abs(b.x - x) < 1 ? b : { ...b, x })), []);
  const onContentW = useCallback((w: number) => setBox((b) => ({ ...b, cw: w })), []);
  const fadeL = box.x > 1;
  const fadeR = box.cw > box.w + 1 && box.x < box.cw - box.w - 1;

  // โครงจอใหม่ 2B (โทรศัพท์ · ภาพร่าง shell-5): แถบล่าง — ตัวเปิด/ช่องที่เปิดอยู่/badge ชุดเดียวกับราง · ตั้งค่าเป็นช่องท้ายในแผ่น ⋯ · ไอคอนกิจการและ + อยู่ในแผ่นขาว (PhoneHead · ui/Fab)
  if (phoneNav && !inPanel) {
    const settings: NavTile = { key: SETTINGS_KEY, code: "SETTINGS", label: t("sec.title.settings"), icon: "settings", fg: c.tab.fg, bg: c.box, badge: 0, href: "/secretary/settings" };
    // หน้าหลักร้าน (WebView /app): ช่องแรกในแผ่น ⋯ — โทรศัพท์ไม่มีปุ่มกลับบนหน้าแรกของระบบ และ iPhone ไม่มีปุ่มย้อนของเครื่อง
    const home: NavTile = { key: HOME_KEY, code: "HOME", label: t("sec.nav.home"), icon: "home", fg: c.tab.fg, bg: c.box, badge: 0, href: "/app" };
    const atHome = zone === "systems" && activeTileKey([home, ...tiles], activePath) === HOME_KEY;
    return <PhoneNav testID={testID} home={home} atHome={atHome} loaded={navLoaded} tiles={[...tiles, settings]} activeKey={inSettings ? SETTINGS_KEY : activeKey} onOpen={(x) => openSystem(x.href, x.code)} badgeOf={badgeText} />;
  }

  // 22 ธ.ค. (จอกว้าง · ภาพร่าง rail2/rail3): รางไอคอนแนวตั้งด้านซ้าย — [กิจการ] · ระบบที่เปิดใช้ (เลื่อนขึ้นลง) · [+ ของโซน] · [ตั้งค่า]
  //   แตะไอคอนกิจการ = แผ่นกิจการ · ไม่มีท่าลากแถบลง/กดค้างจัดลำดับ (จัดลำดับทำบนโทรศัพท์ หรือจอแคบ)
  if (rail && !inPanel) {
    return (
      <View ref={rowRef} testID={testID} style={styles.rail} collapsable={false}>
        <BizIcon testID="sec-top-biz" onPress={() => switcher.open()} />
        <ScrollView
          ref={railRef}
          contentOffset={railAt}
          testID="sec-top-strip"
          style={styles.railScroll}
          contentContainerStyle={styles.railStrip}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={64}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y; // อ่านทันที (บทเรียน build 28)
            if (focused) railY = Math.max(0, y);
          }}
          onContentSizeChange={() => railRef.current?.scrollTo({ y: railY, animated: false })}
        >
          {tiles.map((x) => {
            const on = x.key === activeKey;
            const id = LEGACY_ID[x.key] ?? `sec-top-sys-${x.key}`;
            const badge = badgeText(x.badge);
            return (
              <View key={x.key}>
                <Pressable
                  testID={id}
                  accessibilityRole="button"
                  accessibilityLabel={badge ? `${x.label} · ${t("sec.sheet.unread", { n: x.badge })}` : x.label}
                  accessibilityState={{ selected: on }}
                  hitSlop={3}
                  onPress={() => openSystem(x.href, x.code)}
                  style={[styles.btn, on && { backgroundColor: c.accent }]}
                >
                  <Icon name={x.icon} color={on ? c.onAccent : x.fg} />
                </Pressable>
                {badge ? (
                  <View testID={`${id}-badge`} pointerEvents="none" style={[styles.railBadge, { backgroundColor: c.danger.bg, borderColor: c.shell.bg }]}>
                    <Text style={[styles.railBadgeT, { color: c.danger.fg }]}>{badge}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
          {/* 22 ธ.ค. (เจ้าของสั่ง): ⊞ ⚙ ไม่ตรึง — เลื่อนไปกับไอคอนระบบ เป็น 2 ปุ่มท้ายสุด (ไอคอนน้อยกว่าจอ = ชิดล่างราง) */}
          <View style={styles.railEnd}>
            {canSystems ? (
              <Pressable testID="sec-rail-systems" accessibilityRole="button" accessibilityLabel={t("bizset.sys.title")} hitSlop={3} onPress={() => switcher.open("catalog")} style={styles.btn}>
                <Icon name="grid" color={c.tab.fg} />
              </Pressable>
            ) : null}
            <Pressable testID="sec-rail-settings" accessibilityRole="button" accessibilityLabel={t("sec.title.settings")} hitSlop={3} accessibilityState={{ selected: inSettings }} onPress={() => router.navigate("/secretary/settings")} style={[styles.btn, inSettings && { backgroundColor: c.accent }]}>
              <Icon name="settings" color={inSettings ? c.onAccent : c.tab.fg} />
            </Pressable>
          </View>
        </ScrollView>
        {plus ? (
          <IconBtn
            testID="sec-top-new"
            icon="plus"
            label={t(plus.label)}
            onPress={() => {
              if (onPlus) onPlus();
              else if (calSheet && zone === "secretary") calSheet.openPlus();
              else if (calSheet && zone === "calendar") calSheet.openAdd();
              else if (zone !== "calendar") router.push(plus.path);
            }}
          />
        ) : null}
      </View>
    );
  }

  return (
    <GestureDetector gesture={pan}>
      <View ref={rowRef} testID={testID} style={styles.bar} collapsable={false}>
        <View style={editing ? styles.faded : undefined} pointerEvents={editing ? "none" : "auto"}>
          <BizIcon testID="sec-top-biz" onPress={openPanel} />
        </View>
        <View style={styles.stripBox} onLayout={(e: LayoutChangeEvent) => {
          // 17 พ.ย. (build 28 พังตอนเข้าแชทลูกค้า): อ่านค่าจาก event ทันที — บนเครื่องจริง nativeEvent เป็น null แล้วตอนตัวอัปเดต state ทำงานทีหลัง
          const w = e.nativeEvent.layout.width;
          setBox((b) => ({ ...b, w }));
        }}>
          <SysStrip
            testID="sec-top-strip"
            label={t("sec.top.systems")}
            tiles={tiles}
            activeKey={activeKey}
            editing={editing}
            canEdit={canEdit}
            onOpen={(x) => openSystem(x.href, x.code)}
            onLongStart={startEdit}
            onMove={onMove}
            badgeOf={badgeText}
            onScrollX={onScrollX}
            onContentW={onContentW}
          />
          {SHOW_HELP ? <StripBtn testID="sec-top-help" icon="help-circle" on={helpOn} label={t("sec.top.help")} onPress={helpOn ? undefined : () => router.push("/secretary/help")} /> : null}
          {fadeL ? <View testID="sec-top-fade-l" pointerEvents="none" style={[styles.fade, styles.fadeL, bgImage(inPanel ? linear(c.topPanel.panelFade, c.topPanel.bg, 270) : linear(c.topPanel.fade, c.topPanel.fadeTo, 270))]} /> : null}
          {fadeR ? <View testID="sec-top-fade-r" pointerEvents="none" style={[styles.fade, styles.fadeR, bgImage(inPanel ? linear(c.topPanel.panelFade, c.topPanel.bg, 90) : linear(c.topPanel.fade, c.topPanel.fadeTo, 90))]} /> : null}
        </View>
        {plus && !editing ? (
          <IconBtn
            testID="sec-top-new"
            icon="plus"
            label={t(plus.label)}
            onPress={() => {
              if (onPlus) onPlus();
              else if (calSheet && zone === "secretary") calSheet.openPlus();
              else if (calSheet && zone === "calendar") calSheet.openAdd();
              else if (zone !== "calendar") router.push(plus.path);
            }}
          />
        ) : null}
        {pinSettings ? (
          <View style={editing ? styles.faded : undefined} pointerEvents={editing ? "none" : "auto"}>
            <StripBtn testID={`sec-top-sys-${SETTINGS_KEY}`} icon="settings" color={c.tab.fg} on={inSettings} label={t("sec.title.settings")} onPress={() => openSystem("/secretary/settings", "SETTINGS")} />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** ปุ่มกลมบนแถบเลื่อน (แบบ topbar2 .btn): พื้นขาวเงาบาง (เงากระจกเดิมฟุ้ง 30px โดนขอบแถบเลื่อนตัดเป็นแผ่นเทา) · `on` = ทึบเข้ม ไอคอนขาว (17 พ.ย. เลิกสีโซน) */
function StripBtn({ testID, icon, color, on = false, label, onPress }: { testID: string; icon: IconName; color?: string; on?: boolean; label: string; onPress?: () => void }) {
  const { c } = useTheme();
  const bg = c.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      hitSlop={4}
      onPress={onPress}
      style={[styles.btn, { backgroundColor: on ? bg : c.topPanel.btn }, shadow(c.topPanel.btnShadow)]}
    >
      <Icon name={icon} color={on ? c.onAccent : (color ?? c.icon)} />
    </Pressable>
  );
}

/** สีพื้นไอคอนกิจการ: สีแบรนด์ของร้าน (branding.accent) · ไม่มี = เลือกจากชุดสีตามชื่อ (คงที่ต่อร้าน) */
//   ชุดสี = ธีม c.biz.palette (17 พ.ย. ย้ายออกจากไฟล์นี้ · ค่าเดิม)
export function bizColor(name: string, accent: string | null | undefined, palette: readonly string[]): string {
  if (accent) return accent;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length] ?? palette[0] ?? "";
}
/** ตัวย่อ 2 ตัว: หลายคำ = อักษรแรกของ 2 คำแรก ("SIAM DIVE CENTER" → SD) · คำเดียว = 2 ตัวแรก ("GoodFood" → GO) */
export function bizInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) {
    const caps = words[0].match(/[A-Z]/g);
    return (caps && caps.length >= 2 ? caps.slice(0, 2).join("") : Array.from(words[0]).slice(0, 2).join("")).toUpperCase();
  }
  return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
}

/** ไอคอนกิจการ "วงกลม" (โลโก้ร้าน หรือ ตัวย่อบนสีแบรนด์ · bizsheet4) · `tenantId` ไม่ใส่ = กิจการที่ใช้อยู่ · `chevron` = ลูกศรเล็กมุมล่าง (แถบบน) */
export function BizIcon({ tenantId, onPress, testID, sz = size.iconBtn, chevron = true }: { tenantId?: string; onPress?: () => void; testID?: string; sz?: number; chevron?: boolean }) {
  const { c } = useTheme();
  const t = useT();
  const { tenants, activeTenantId } = useAuth();
  const row = tenants.find((x) => x.tenantId === (tenantId ?? activeTenantId));
  const name = row?.name ?? t("sec.tenant.fallback");
  const logo = row?.branding?.logoUrl ?? row?.logoUrl ?? null; // ธีมมือถือก่อน · ปิดธีม = โลโก้ร้านจาก /me (ตั้งค่ากิจการ)
  const bg = bizColor(name, row?.branding?.accent, c.biz.palette);
  const fg = row?.branding?.accentFg ?? c.biz.fg;
  const box = { width: sz, height: sz, borderRadius: sz / 2 };
  const body = (
    <View style={[styles.biz, box, { backgroundColor: logo ? c.surface : bg }]}>
      {logo ? <Image source={{ uri: logo }} style={box} resizeMode="cover" /> : <Text style={[styles.bizT, { color: fg, fontSize: Math.round(sz * 0.34) }]}>{bizInitials(name)}</Text>}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${name} · ${t("sec.top.switch")}`} hitSlop={Math.max(0, (size.iconBtn - sz) / 2)} onPress={onPress} style={{ width: sz, height: sz }}>
      {body}
      {chevron ? (
        <View pointerEvents="none" style={[styles.bizChev, { backgroundColor: c.surface, shadowColor: c.biz.chevShadow }]}>
          <Icon name="chevron-down" size={11} color={c.text} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** ชื่อกิจการ active + ลูกศรลง · `big` = หัวใหญ่ของ A1/C3 (ใต้แถบบน) */
export function TenantTitle({ onPress, big = false, testID }: { onPress?: () => void; big?: boolean; testID?: string }) {
  const { c } = useTheme();
  const t = useT();
  const switcher = useBusinessSwitcher();
  const { tenants, activeTenantId } = useAuth();
  const name = tenants.find((x) => x.tenantId === activeTenantId)?.name ?? t("sec.tenant.fallback");
  return (
    <Pressable
      testID={testID ?? (big ? "sec-tenant" : "sec-top-tenant")}
      accessibilityRole="button"
      accessibilityLabel={t("sec.top.switch")}
      onPress={onPress ?? (() => switcher.open())}
      style={[styles.tenant, big && styles.tenantBig]}
    >
      <Text style={[big ? styles.bigT : styles.smallT, { color: c.text }]} numberOfLines={1}>
        {name}
      </Text>
      <Icon name="chevron-down" size={big ? 22 : 14} color={c.iconDim} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // topbar2: [กิจการ] + แถบเลื่อน (ปุ่มกลม 44 ห่าง 6 · แบบ .btn/.in gap 6) + [+] · ขอบจาง 34
  bar: { height: 52, flexDirection: "row", alignItems: "center", gap: 6 },
  rail: { flex: 1, alignItems: "center", gap: 8 },
  railScroll: { flex: 1, alignSelf: "stretch" },
  railStrip: { flexGrow: 1, alignItems: "center", gap: 4, paddingVertical: 6 },
  railEnd: { marginTop: "auto", alignItems: "center", gap: 4 },
  railBadge: { position: "absolute", top: -2, right: -4, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  railBadgeT: { fontSize: 10.5, fontWeight: "700", lineHeight: 13 },
  stripBox: { flex: 1, minWidth: 0, alignSelf: "stretch", justifyContent: "center", marginVertical: -8 },
  strip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 12, paddingRight: 4, paddingLeft: 2 },
  faded: { opacity: 0.35 },
  btn: { width: size.iconBtn, height: size.iconBtn, borderRadius: size.iconBtn / 2, alignItems: "center", justifyContent: "center" },
  fade: { position: "absolute", top: 0, bottom: 0, width: 34 },
  fadeL: { left: 0 },
  fadeR: { right: 0 },
  biz: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  bizT: { fontWeight: "800", letterSpacing: 0.3 },
  bizChev: { position: "absolute", right: -3, bottom: -3, width: 17, height: 17, borderRadius: 9, alignItems: "center", justifyContent: "center", shadowOpacity: 0.18, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  tenant: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  tenantBig: { gap: 6, alignSelf: "flex-start" },
  smallT: { fontSize: T.sub, fontWeight: "600", flexShrink: 1 },
  bigT: { fontSize: F.title, fontWeight: "700", letterSpacing: -0.8, lineHeight: 36, flexShrink: 1 },
});
