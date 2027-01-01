// แผ่นกิจการ — 17 พ.ย. (เจ้าของอนุมัติแบบ topbar2 จอ 2–4): "แผ่นดึงลงจากขอบบน" แทนชีตล่างเดิม (bizsheet4 · 14 พ.ย.)
// เปิดจาก: แตะไอคอนกิจการ (BizIcon ซ้ายสุดของแถบบน SecTopBar) หรือ "ลากแถบบนลง" (แผ่นตามนิ้ว) · open("switch") = เริ่มที่มุมมองเปลี่ยนกิจการ (แถว "สลับกิจการ" ใน /secretary/settings)
// หน้าตา: แผ่นเดียวต่อเนื่องกับแถบบน (สำเนาแถบวางตรงตำแหน่งเดิมบนแผ่น ⇒ แถบยังเห็นอยู่ด้านบน) · มุมล่างมน 32 · ที่จับล่าง · พื้นมืดใต้แผ่น
//   ปิด = ดันแผ่นขึ้น · แตะพื้นมืด · แตะไอคอนกิจการบนแผ่น · ปุ่มย้อนของ Android · เปิดระบบ/ไปหน้าอื่น
// ① "ระบบของร้าน" (systems): หัว = BizIcon วงกลม + ชื่อกิจการ + "คุณเป็น<บทบาท>" · ขวา 2 ปุ่มกลม (เหมือนเดิม)
//     ⚙ = /business/<tenantId>/settings (OWNER/MANAGER · BIZ_SETTING_ROLES) · บทบาทอื่น (STAFF) ⚙ = /secretary/settings (เลขาของฉัน)
//     ⇄ = ไปมุมมองเปลี่ยนกิจการ
//   ป้าย "ระบบของร้าน" + ลิงก์ "จัดลำดับ" ขวา · ตาราง 4 คอลัมน์ = ช่อง "หน้าหลัก" + ทุกระบบของกิจการ active (store กลาง ./navSystems ← GET secretary/systems
//     ทะเบียนเดียวกับเมนูเว็บ · เรียงตามลำดับของผู้ใช้คนนี้ในร้านนี้) · ไอคอน Feather + สีของระบบ (ธีม c.navSys) · badge แดง = แชทลูกค้าที่ยังไม่อ่าน
//   แตะช่อง = ปิดแผ่น → เหมือนแตะไอคอนเดียวกันบนแถบบน (useOpenSystem: ระบบเว็บ = หน้าระบบ ?open= · แชทลูกค้า = จอ native /customers)
//   จัดลำดับ (จอ 4): กดค้างที่ช่อง หรือแตะ "จัดลำดับ" ⇒ หัวขวาเป็นปุ่มดำ "เสร็จ" · ป้าย = "ลากไอคอนเพื่อจัดลำดับ" · ลากช่องไปวาง
//     (ช่องที่ลาก = ยกขึ้น ขยาย 1.18 มีเงา · ตำแหน่งที่จะวาง = กรอบเส้นประ) · แถบบน "เรียงตามทันทีระหว่างลาก" (setLiveOrder) · "เสร็จ" = บันทึก (PUT systems/order)
//     ปิดแผ่นระหว่างจัดลำดับ = บันทึกเหมือนกด "เสร็จ" (ลำดับที่เห็นบนแถบตอนนั้นคือสิ่งที่เก็บ) · บันทึกล้ม = ข้อความ + โหลดลำดับเดิมกลับ
//   โหลดใหม่ทุกครั้งที่เปิดแผ่น (badge สด) · แคชต่อผู้ใช้+กิจการวาดทันที · ล้ม = ข้อความ + ลองใหม่ (ช่อง "หน้าหลัก" ยังกดได้)
// ② "เปลี่ยนกิจการ" (switch): ‹ กลับ ① · หัว + "เลือกกิจการที่จะทำงาน" · แถวกิจการ (BizIcon วงกลม · ชื่อ · บทบาท หรือ "ใช้อยู่ตอนนี้")
//     แถวที่ใช้อยู่ = กรอบเข้ม + วงกลมทึบมี ✓ · อื่น = วงกลมว่าง · แตะ = switchTenant เดิมของ 1.0 (src/lib/auth-context)
//     → ปิด stack ของโซน (dismissAll) → หน้าเลขา /secretary ของกิจการนั้น · แถวเส้นประ "+ เพิ่มกิจการใหม่" → /business/new (G1)
// BusinessSwitcherHost ครอบ Stack ของโซน (secretary/customers/business _layout + หน้าระบบ index) → SecTopBar เรียก useBusinessSwitcher()
//   ท่าลากลงอยู่ที่แถบบน (SecTopBar) — ขับ `drag.progress` (0 = ปิด · 1 = เปิดสุด) ของ Host นี้ตรงบนเธรด UI · ปล่อยนิ้ว = settle(เปิด/ปิด)
// วาดเป็น View absolute ทับทั้งจอ (Modal ของ RN-web ไม่เรนเดอร์ใน headless) · เปิดอยู่ = ซ่อนปุ่มลอย Lekaa (useLekaaSuppress)
// 17 พ.ย. (เจ้าของสั่งจากเครื่องจริง: ทีม/ปฏิทิน จัดลำดับได้ · เว้นที่เหนือแถวแรก): ตารางมีช่อง "ทีม" "ปฏิทิน" (ช่องในตัว ./navSystems แบบ "home"
//   · badge ทีม/ปฏิทิน · ลากจัดได้ · แตะ = จอ native ของโซน + ปิดแผ่น) · ช่อง "home" ชื่อ "Dashboard" ไอคอน grid
//   ตารางเว้นที่เหนือแถวแรก GRID_TOP (badge ของช่องแถวแรกเคยโดน ScrollView ตัดขอบบน · รวมตอนช่องถูกยกขยาย 1.18 ในโหมดจัดลำดับ)
//   ข้อความ "ยังไม่ได้เปิดระบบ" = ไม่มีช่องที่เป็นระบบของร้าน (ไม่นับช่องในตัว)
// 22 ธ.ค. (เจ้าของสั่ง): ⚙ ต่อกิจการ(ที่กล่าวถึงข้างบน/ข้างล่าง)ถูกถอดแล้ว — ตั้งค่ารวมอยู่หน้าเดียว /secretary/settings (โทรศัพท์ = ปุ่ม "ตั้งค่า" ท้ายแผ่น) · ▦ ต่อกิจการก็ถอด → เหนือ ⚙ บนราง / ท้ายแผ่นบนโทรศัพท์ (กิจการที่ใช้อยู่)
// 12 ธ.ค. (เจ้าของอนุมัติภาพ biz-switch-v2 · /root/mockups/biz-switch-v2/v2.png):
//   ① หัว "ระบบของร้าน" เหลือปุ่ม ⇄ อย่างเดียว (⚙ ย้ายไปแถวกิจการใน ②)
//   ② ไม่มีแถว "‹ เปลี่ยนกิจการ" (กลับ ① = แตะไอคอนกิจการบนแผ่น/ปัดขึ้นแล้วเปิดใหม่) · ไม่มีวงกลมเลือก (ที่ใช้อยู่ = กรอบเข้ม)
//     แต่ละแถว: ▦ = มุมมอง ③ ของกิจการนั้น · ⚙ = ตั้งค่ากิจการนั้น (OWNER/MANAGER) · STAFF = ⚙ เฉพาะแถวที่ใช้อยู่ → เลขาของฉัน
//     ล่างสุด: "ออกจากระบบ" ลิงก์ตัวเล็กสีเทา (เจ้าของสั่ง: ไม่เด่น ไม่ชวนออก) · แตะ 2 ครั้ง (แบบหน้าบัญชี acct.logoutAgain)
// 12 ธ.ค. รอบ 2 (เจ้าของสั่งจากเครื่องจริง): "แตะไอคอนกิจการ = ขึ้นหน้ากิจการ ② เลย · แผ่น ① ระบบของร้าน ไม่เอาแล้ว"
//   ⇒ ตัดมุมมอง ① + ตาราง/จัดลำดับออกทั้งหมด · เปิดแผ่นทุกทาง (แตะ/ลากแถบลง/open("switch")) = ② · ลำดับแถบบนที่บันทึกไว้ยังใช้ (navSystems) แต่ไม่มีที่จัดลำดับในแอปแล้ว
//   ③ "catalog": ‹ กลับ ② · "ระบบของ <ชื่อ>" + เปิดอยู่ n จาก 24 · ตาราง 24 ระบบ (SystemCatalogGrid ← GET/POST secretary/systems/catalog)
//     แตะระบบที่ปิด = เปิดทันที · แตะระบบที่เปิด = การ์ดยืนยันกลางแผ่น ④ (ปิด = เจ้าของเท่านั้น · ไม่ลบข้อมูล) · สำเร็จ + เป็นกิจการ active ⇒ โหลดแถบบนใหม่
import { getOwnAi, secretaryHomeNow } from "@/src/lib/own-ai";
import { webRoute } from "@/src/lib/native-systems";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector, ScrollView } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useWideScreen } from "@/src/components/ui/page";
import { LekaaLoader } from "@/src/components/brand/LekaaLoader";
import { Text } from "@/src/components/ui/text";
import { Icon } from "@/src/components/airy";
import { useLekaaSuppress } from "@/src/components/lekaa/core";
import { useAuth } from "@/src/lib/auth-context";
import { BIZ_SETTING_ROLES, getSystemCatalog, setSystemOn, type CatalogItem } from "@/src/api/secretary";
import { apiErrorText } from "@/src/api/client";
import { SystemCatalogGrid } from "./SystemCatalogGrid";
import { BizIcon, SecTopBar, type SecTopBarProps } from "./SecTopBar";
import { SYS_ICON, loadNavSystems, navKey } from "./navSystems";
import { useT, type I18nKey } from "@/src/i18n";
import { glassStyle, shadow, useTheme } from "@/src/theme/index";
import { radii, spacing, type as T } from "@/src/theme/tokens";

/** มุมมองของแผ่น: "switch" = กิจการ (ปริยาย) · "catalog" = เปิด/ปิดระบบของกิจการที่กด ▦ (12 ธ.ค.) */
export type SheetView = "switch" | "catalog";
/** ตำแหน่งแถบบนบนจอ (measureInWindow) */
export type BarRect = { x: number; y: number; w: number; h: number };
/** เปิดจากแถบบน: props ของแถบ (วาดสำเนาบนแผ่น) + ตัววัดตำแหน่งแถบ */
export type PanelOpen = { bar?: SecTopBarProps; measure?: (cb: (r: BarRect) => void) => void };
/** ท่าลากลงของแถบบน: progress 0..1 (เธรด UI) · travel = ระยะลากที่เปิดสุด (px) · settle = ปล่อยนิ้ว */
export type PanelDrag = { progress: SharedValue<number>; travel: SharedValue<number>; settle: (open: boolean) => void };
/** โหมดจัดลำดับแถบบน (12 ธ.ค. แบบ A): Host วาดแถบดำ "ลากไอคอนเพื่อจัดลำดับ · เสร็จ" ใต้แถบบน + พื้นมืดใต้นั้น (แตะ = เสร็จ) · null = ปิด */
export type EditOverlay = { measure: (cb: (r: BarRect) => void) => void; onDone: () => void } | null;
/** open(view | PanelOpen) — ปริยาย = หน้ากิจการ · open("catalog") = เปิด/ปิดระบบของกิจการที่ใช้อยู่ (22 ธ.ค. · ปุ่ม ⊞ เหนือ ⚙ บนราง) */
type Switcher = { open: (v?: SheetView | PanelOpen) => void; begin: (o: PanelOpen) => void; close: () => void; visible: boolean; drag: PanelDrag | null; edit: (o: EditOverlay) => void };
const Ctx = createContext<Switcher | null>(null);
const NOOP: Switcher = { open: () => {}, begin: () => {}, close: () => {}, visible: false, drag: null, edit: () => {} };

/** เปิด/ปิดแผ่นกิจการ · นอก Host (เช่น gallery) = ไม่ทำอะไร */
export function useBusinessSwitcher(): Switcher {
  return useContext(Ctx) ?? NOOP;
}

const OPEN_MS = 260;
const isOpts = (v: unknown): v is PanelOpen => !!v && typeof v === "object" && ("bar" in v || "measure" in v);

/** ครอบ Stack ของโซน — แผ่นอยู่ชั้นบนสุดของโซนนั้น */
export function BusinessSwitcherHost({ children }: { children?: ReactNode }) {
  const hostRef = useRef<View>(null);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [start, setStart] = useState<SheetView>("switch");
  const [bar, setBar] = useState<{ props: SecTopBarProps; top: number; left: number; width: number } | null>(null);
  const [hostH, setHostH] = useState(0);
  const progress = useSharedValue(0);
  const travel = useSharedValue(360);
  const barBottom = useSharedValue(0);
  const fullH = useSharedValue(420);

  /** วางสำเนาแถบบนแผ่นให้ตรงแถบจริง (พิกัดเทียบ Host) */
  const place = useCallback(
    (o?: PanelOpen) => {
      if (!o?.bar || !o.measure || !hostRef.current) {
        setBar(null);
        barBottom.value = 0;
        return;
      }
      const props = o.bar;
      const measure = o.measure;
      hostRef.current.measureInWindow((hx, hy) =>
        measure((r) => {
          const top = r.y - hy;
          setBar({ props, top, left: r.x - hx, width: r.w });
          barBottom.value = top + r.h;
          travel.value = Math.max(1, fullH.value - barBottom.value);
        }),
      );
    },
    [barBottom, travel, fullH],
  );
  const unmount = useCallback(() => setMounted(false), []);
  const animate = useCallback(
    (to: 0 | 1) => {
      progress.value = withTiming(to, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) }, (fin) => {
        if (fin && to === 0) scheduleOnRN(unmount);
      });
    },
    [progress, unmount],
  );
  const open = useCallback(
    (v?: SheetView | PanelOpen) => {
      setStart(v === "catalog" ? "catalog" : "switch");
      place(isOpts(v) ? v : undefined);
      setMounted(true);
      setVisible(true);
      animate(1);
    },
    [place, animate],
  );
  // ลากแถบลง: วางแผ่นไว้ก่อน (progress ตามนิ้ว) — ยังไม่ถือว่าเปิดจนปล่อยนิ้ว
  const begin = useCallback(
    (o: PanelOpen) => {
      setStart("switch");
      place(o);
      setMounted(true);
    },
    [place],
  );
  const settle = useCallback(
    (isOpen: boolean) => {
      setVisible(isOpen);
      animate(isOpen ? 1 : 0);
    },
    [animate],
  );
  const close = useCallback(() => {
    setVisible(false);
    animate(0);
  }, [animate]);
  const drag = useMemo<PanelDrag>(() => ({ progress, travel, settle }), [progress, travel, settle]);
  // ── โหมดจัดลำดับแถบบน: วัดขอบล่างของแถบ (เทียบ Host) แล้ววางแถบดำ/พื้นมืดใต้นั้น — แถบบนเองไม่ถูกบัง (ลากได้) ──
  const [editO, setEditO] = useState<{ top: number; left: number; width: number; onDone: () => void } | null>(null);
  const edit = useCallback((o: EditOverlay) => {
    if (!o) return setEditO(null);
    const host = hostRef.current;
    if (!host) return;
    host.measureInWindow((hx, hy) => o.measure((r) => setEditO({ top: r.y - hy + r.h, left: r.x - hx, width: r.w, onDone: o.onDone })));
  }, []);
  const value = useMemo(() => ({ open, begin, close, visible, drag, edit }), [open, begin, close, visible, drag, edit]);
  return (
    <Ctx.Provider value={value}>
      <View ref={hostRef} style={styles.host} collapsable={false} onLayout={(e: LayoutChangeEvent) => setHostH(e.nativeEvent.layout.height)}>
        {children}
        {editO ? <ReorderOverlay {...editO} /> : null}
        {mounted ? (
          <TopPanel
            visible={visible}
            onClose={close}
            onSettle={settle}
            startView={start}
            bar={bar}
            hostH={hostH}
            progress={progress}
            travel={travel}
            barBottom={barBottom}
            fullH={fullH}
          />
        ) : null}
      </View>
    </Ctx.Provider>
  );
}

/** แถบดำ "ลากไอคอนเพื่อจัดลำดับ · เสร็จ" + พื้นมืดใต้แถบบน (แบบ reorder.png A2) — ซ่อนปุ่มลอย Lekaa ระหว่างจัด */
function ReorderOverlay({ top, left, width, onDone }: { top: number; left: number; width: number; onDone: () => void }) {
  const { c } = useTheme();
  const t = useT();
  useLekaaSuppress(true);
  return (
    <View testID="sec-reorder" style={[StyleSheet.absoluteFill, { top }]} pointerEvents="box-none">
      <Pressable testID="sec-reorder-dim" accessibilityRole="button" accessibilityLabel={t("sec.panel.done")} onPress={onDone} style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
      <View style={[styles.reBar, { left, width, backgroundColor: c.text }]}>
        <Text style={[styles.reT, { color: c.surface }]} numberOfLines={1}>
          {t("sec.panel.dragHint")}
        </Text>
        <Pressable testID="sec-reorder-done" accessibilityRole="button" hitSlop={8} onPress={onDone} style={[styles.rePill, { backgroundColor: c.surface }]}>
          <Text style={[styles.doneT, { color: c.text }]}>{t("sec.panel.done")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const ROLE_KEYS: Record<string, I18nKey> = { OWNER: "sec.role.OWNER", MANAGER: "sec.role.MANAGER", STAFF: "sec.role.STAFF" };

function TopPanel({
  visible,
  onClose,
  onSettle,
  startView,
  bar,
  hostH,
  progress,
  travel,
  barBottom,
  fullH,
}: {
  visible: boolean;
  onClose: () => void;
  onSettle: (open: boolean) => void;
  startView: SheetView;
  bar: { props: SecTopBarProps; top: number; left: number; width: number } | null;
  hostH: number;
  progress: SharedValue<number>;
  travel: SharedValue<number>;
  barBottom: SharedValue<number>;
  fullH: SharedValue<number>;
}) {
  const { c } = useTheme();
  const t = useT();
  const wide = useWideScreen();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, tenants, activeTenantId, switchTenant, signOut } = useAuth();
  const [view, setView] = useState<SheetView>(startView);
  const [overflow, setOverflow] = useState(false);
  useLekaaSuppress(true); // แผ่นเปิดอยู่ = ซ่อนปุ่มลอย Lekaa (ไม่บังแผ่น)

  // ── ③ เปิด/ปิดระบบ (12 ธ.ค.) ──
  const [cat, setCat] = useState<{ tenantId: string; name: string } | null>(null);
  const [catItems, setCatItems] = useState<CatalogItem[] | null>(null);
  const [catErr, setCatErr] = useState<string | null>(null);
  const [catBusy, setCatBusy] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState<CatalogItem | null>(null);
  const [catRole, setCatRole] = useState<string>("");
  const [outArmed, setOutArmed] = useState(false);
  useEffect(() => {
    if (!visible) {
      setConfirmOff(null);
      setOutArmed(false);
    }
  }, [visible]);
  const openCatalog = useCallback((tenantId: string, name: string) => {
    setCat({ tenantId, name });
    setCatItems(null);
    setCatErr(null);
    setConfirmOff(null);
    setView("catalog");
    getSystemCatalog(tenantId)
      .then((r) => {
        setCatItems(r.items);
        setCatRole(r.role);
      })
      .catch((e) => setCatErr(apiErrorText(e)));
  }, []);
  const active = tenants.find((x) => x.tenantId === activeTenantId);
  const activeName = active?.name ?? "";
  // เปิดแผ่นใหม่ = เริ่มที่หน้ากิจการ (หรือหน้าเปิด/ปิดระบบ เมื่อเปิดจากปุ่ม ⊞)
  useEffect(() => {
    if (!visible) return;
    if (startView === "catalog" && activeTenantId) openCatalog(activeTenantId, activeName);
    else setView("switch");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, startView]);
  const toggleSystem = useCallback(
    (x: CatalogItem, on: boolean) => {
      if (!cat) return;
      setConfirmOff(null);
      setCatErr(null);
      setCatBusy(x.code);
      setSystemOn(cat.tenantId, x.code, on)
        .then((r) => {
          setCatItems(r.items);
          // กิจการที่ใช้อยู่ ⇒ แถบบน/ตาราง ① เปลี่ยนตามทันที
          if (cat.tenantId === activeTenantId) void loadNavSystems(navKey(user?.id, activeTenantId), true);
        })
        .catch((e) => setCatErr(apiErrorText(e)))
        .finally(() => setCatBusy(null));
    },
    [cat, activeTenantId, user?.id],
  );
  const tapCatalog = useCallback(
    (x: CatalogItem) => {
      if (!x.on) return toggleSystem(x, true);
      if (catRole !== "OWNER") return setCatErr(t("sec.cat.ownerOnly"));
      setConfirmOff(x);
    },
    [toggleSystem, catRole, t],
  );
  const closeAll = onClose;
  const settleAll = onSettle;
  // R-S2.1f: ปุ่มย้อนของ Android ปิดแผ่นก่อน (ไม่ย้อนจอข้างหลัง)
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeAll();
      return true;
    });
    return () => sub.remove();
  }, [visible, closeAll]);


  function go(path: string) {
    closeAll();
    router.navigate(path);
  }
  // R-S2.1c: สลับสำเร็จ ⇒ ปิด stack ของโซน (ห้อง/ตั้งค่าของกิจการเดิมไม่ค้าง) แล้วไปหน้าเลขาของกิจการนั้น (bizsheet4 ขั้น 3)
  async function pick(id: string) {
    if (id === activeTenantId) {
      closeAll();
      if (!getOwnAi()) router.navigate(webRoute("/app", String(Date.now()))); // ร้านที่ใช้อยู่ = หน้าหลักของร้าน (เปิด AI ของเรา = ปิดแผ่นอย่างเดียวแบบเดิม)
      return;
    }
    await switchTenant(id);
    closeAll();
    if (router.canDismiss()) router.dismissAll();
    router.navigate(secretaryHomeNow());
  }

  // ── ท่าดันขึ้นปิด (แผ่นตามนิ้ว) — 1 gesture ต่อ GestureDetector 1 ตัว (หัว · ตาราง · ที่จับ) · ตารางปิดท่านี้เมื่อจัดลำดับ/เนื้อหายาวต้องเลื่อน ──
  const closePan = useCallback(
    (enabled: boolean) =>
      Gesture.Pan()
        .activeOffsetY(-12)
        .failOffsetX([-20, 20])
        .enabled(enabled)
        .onUpdate((e) => {
          progress.value = Math.min(1, Math.max(0, 1 + e.translationY / Math.max(1, travel.value)));
        })
        .onEnd((e) => {
          scheduleOnRN(settleAll, !(progress.value < 0.65 || e.velocityY < -700));
        }),
    [progress, travel, settleAll],
  );
  const panHead = useMemo(() => closePan(visible), [closePan, visible]);
  const panBody = useMemo(() => closePan(visible && !overflow), [closePan, visible, overflow]);
  const panGrab = useMemo(() => closePan(visible), [closePan, visible]);

  const top = bar ? bar.top + 52 : insets.top + spacing.md;
  const maxH = Math.max(0, hostH - 24);
  const panelStyle = useAnimatedStyle(() => ({ height: barBottom.value + progress.value * Math.max(0, fullH.value - barBottom.value) }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <View testID="sec-switcher" style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, dimStyle]}>
        <Pressable testID="sec-switcher-dim" onPress={closeAll} accessibilityRole="button" accessibilityLabel={t("sec.panel.close")} style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
      </Animated.View>
      <Animated.View testID="sec-panel" style={[styles.panel, { backgroundColor: c.topPanel.bg }, shadow(c.topPanel.shadow), panelStyle]}>
        <View
          style={[styles.content, { maxHeight: maxH || undefined }]}
          onLayout={(e: LayoutChangeEvent) => {
            const h = e.nativeEvent.layout.height;
            fullH.value = h;
            travel.value = Math.max(1, h - barBottom.value);
          }}
        >
          <GestureDetector gesture={panHead}>
            <View style={{ paddingTop: top }}>
              {bar ? (
                <View style={[styles.barCopy, { top: bar.top, left: bar.left, width: bar.width }]}>
                  <SecTopBar {...bar.props} testID="sec-panel-bar" inPanel />
                </View>
              ) : null}
              {view === "catalog" && cat ? (
                <View style={[styles.pad, styles.head]}>
                  <Pressable
                    testID="sec-cat-back"
                    accessibilityRole="button"
                    accessibilityLabel={t("sec.sheet.back")}
                    hitSlop={6}
                    onPress={() => {
                      setConfirmOff(null);
                      if (startView === "catalog") closeAll(); // เข้าจากปุ่ม ⊞ ตรง ๆ = กลับไปจอเดิม
                      else setView("switch");
                    }}
                    style={[styles.round, { backgroundColor: c.chip.bg }]}
                  >
                    <Icon name="chevron-left" size={20} color={c.text} />
                  </Pressable>
                  <View style={styles.flex}>
                    <Text testID="sec-cat-title" style={[styles.bizName, { color: c.text }]} numberOfLines={1}>
                      {t("sec.cat.title", { name: cat.name })}
                    </Text>
                    {catItems ? (
                      <Text style={[styles.meta, { color: c.textMuted }]} numberOfLines={1}>
                        {t("sec.cat.count", { n: catItems.filter((x) => x.on).length, total: catItems.length })}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <View style={styles.switchTop} />
              )}
            </View>
          </GestureDetector>

          <GestureDetector gesture={panBody}>
            <ScrollView
              style={styles.scroll}
              scrollEnabled={overflow}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.pad}
              onContentSizeChange={(_w, h) => setOverflow(maxH > 0 && h + top + 40 > maxH)}
            >
              {view === "catalog" ? (
                <View testID="sec-cat-body">
                  {catItems ? <SystemCatalogGrid items={catItems} busy={catBusy} onTap={tapCatalog} /> : null}
                  {!catItems && !catErr ? <LekaaLoader testID="sec-cat-loading" style={[styles.state, styles.loaderC]} size={40} /> : null}
                  {catErr ? (
                    <Text testID="sec-cat-error" style={[styles.meta, styles.state, { color: c.bad.fg }]}>
                      {catErr}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <View testID="sec-sheet-switcher">
                  <Text style={[styles.sub, { color: c.textMuted }]}>{t("sec.switch.sub")}</Text>
                  {tenants.map((row) => {
                    const on = row.tenantId === activeTenantId;
                    const rk = ROLE_KEYS[row.role];
                    return (
                      <Pressable
                        testID={`sec-switch-tenant-${row.tenantId}`}
                        key={row.tenantId}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => void pick(row.tenantId)}
                        style={[glassStyle(c, radii.sugg), styles.row, on && { borderWidth: 2, borderColor: c.text }]}
                      >
                        <BizIcon tenantId={row.tenantId} sz={40} chevron={false} />
                        <View style={styles.flex}>
                          <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                            {row.name}
                          </Text>
                          <Text style={[styles.meta, { color: c.textMuted }]} numberOfLines={1}>
                            {[on ? t("sec.switch.active") : null, rk ? t(rk) : row.role].filter(Boolean).join(" · ")}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable testID="sec-switch-add" accessibilityRole="button" onPress={() => go("/business/new")} style={[styles.row, styles.add, { borderColor: c.divider }]}>
                    <Icon name="plus" size={18} color={c.textMuted} />
                    <Text style={[styles.name, styles.flex, { color: c.textDim }]}>{t("sec.switch.add")}</Text>
                  </Pressable>
                  {/* 22 ธ.ค.: ⚙ ต่อกิจการเอาออก — ตั้งค่ามีทางเข้าเดียว (จอกว้าง = ⚙ ล่างสุดของราง · โทรศัพท์ = ปุ่มนี้) */}
                  <View style={styles.foot}>
                    {!wide && active && BIZ_SETTING_ROLES.includes(active.role) ? (
                      <Pressable testID="sec-switch-systems" accessibilityRole="button" accessibilityLabel={t("sec.switch.systems", { name: activeName })} hitSlop={8} onPress={() => openCatalog(active.tenantId, activeName)} style={styles.out}>
                        <Icon name="grid" size={14} color={c.text} />
                        <Text style={[styles.outT, { color: c.text }]}>{t("bizset.sys.title")}</Text>
                      </Pressable>
                    ) : null}
                    {wide ? null : (
                      <Pressable testID="sec-switch-settings" accessibilityRole="button" hitSlop={8} onPress={() => go("/secretary/settings")} style={styles.out}>
                        <Icon name="settings" size={14} color={c.text} />
                        <Text style={[styles.outT, { color: c.text }]}>{t("sec.title.settings")}</Text>
                      </Pressable>
                    )}
                    <Pressable
                      testID="sec-switch-logout"
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => {
                        if (!outArmed) return setOutArmed(true);
                        closeAll();
                        void signOut();
                      }}
                      style={styles.out}
                    >
                      <Icon name="log-out" size={13} color={outArmed ? c.bad.fg : c.textMuted} />
                      <Text style={[styles.outT, { color: outArmed ? c.bad.fg : c.textMuted }]}>{outArmed ? t("acct.logoutAgain") : t("acct.logout")}</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </ScrollView>
          </GestureDetector>
          <View style={styles.grabSpace} />
        </View>
        <GestureDetector gesture={panGrab}>
          <View testID="sec-sheet-grab" style={[styles.grabZone, { backgroundColor: c.topPanel.bg }]}>
            <View style={[styles.grab, { backgroundColor: c.sheet.grab }]} />
          </View>
        </GestureDetector>
        {confirmOff ? (
          <View testID="sec-cat-confirm" style={StyleSheet.absoluteFill}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("sec.cat.cancel")} onPress={() => setConfirmOff(null)} style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
            <View style={[styles.confirm, { backgroundColor: c.topPanel.bg }, shadow(c.topPanel.shadow)]}>
              <View style={[styles.cfIc, { backgroundColor: ((c.navSys as Record<string, { fg: string; bg: string }>)[confirmOff.code] ?? c.navSys.other).bg }]}>
                <Icon name={SYS_ICON[confirmOff.code] ?? "package"} size={26} color={((c.navSys as Record<string, { fg: string; bg: string }>)[confirmOff.code] ?? c.navSys.other).fg} />
              </View>
              <Text style={[styles.bizName, styles.center, { color: c.text }]}>{t("sec.cat.offTitle", { name: confirmOff.label })}</Text>
              <Text style={[styles.meta, styles.center, { color: c.textDim }]}>{t("sec.cat.offBody")}</Text>
              <View style={styles.btns}>
                <Pressable testID="sec-cat-confirm-cancel" accessibilityRole="button" onPress={() => setConfirmOff(null)} style={[styles.btn, { backgroundColor: c.chip.bg }]}>
                  <Text style={[styles.doneT, { color: c.text }]}>{t("sec.cat.cancel")}</Text>
                </Pressable>
                <Pressable testID="sec-cat-confirm-off" accessibilityRole="button" onPress={() => toggleSystem(confirmOff, false)} style={[styles.btn, { backgroundColor: c.danger.bg }]}>
                  <Text style={[styles.doneT, { color: c.danger.fg }]}>{t("sec.cat.offBtn")}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  loaderC: { alignSelf: "center" },
  host: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  // แผ่น (.drop): ชิดขอบบน เต็มกว้าง มุมล่างมน 32 · สำเนาแถบบนวางตรงที่เดิม (barCopy) · เนื้อหาขอบข้าง 18
  panel: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden", borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  content: { position: "absolute", left: 0, right: 0, top: 0 },
  barCopy: { position: "absolute", height: 52 },
  pad: { paddingHorizontal: 18 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  bizName: { fontSize: T.h, fontWeight: "700", lineHeight: 22 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  doneT: { fontSize: T.sub, fontWeight: "700" },
  state: { marginTop: spacing.lg },
  grabSpace: { height: 30 },
  grabZone: { position: "absolute", left: 0, right: 0, bottom: 0, height: 26, alignItems: "center", justifyContent: "flex-end", paddingBottom: 9 },
  grab: { width: 40, height: 5, borderRadius: 3 },
  sub: { fontSize: T.cap, lineHeight: 18, marginTop: spacing.md, marginBottom: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  add: { borderWidth: 1.5, borderStyle: "dashed", borderRadius: radii.sugg, paddingVertical: spacing.lg },
  switchTop: { height: 8 },
  reBar: { position: "absolute", top: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 16, paddingLeft: 16, paddingRight: 8, paddingVertical: 8, gap: 10 },
  reT: { flex: 1, fontSize: T.sub, lineHeight: 20 },
  rePill: { paddingHorizontal: 16, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  foot: { flexDirection: "row", justifyContent: "center", gap: 26, flexWrap: "wrap", marginTop: spacing.lg },
  out: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.sm },
  outT: { fontSize: T.cap - 1, lineHeight: 18 },
  confirm: { position: "absolute", left: 24, right: 24, top: "30%", borderRadius: 24, padding: 22, gap: 10 },
  center: { textAlign: "center" },
  cfIc: { alignSelf: "center", width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  btns: { flexDirection: "row", gap: 10, marginTop: 8 },
  btn: { flex: 1, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  name: { fontSize: T.body, fontWeight: "600", lineHeight: 22 },
  meta: { fontSize: T.cap, lineHeight: 18 },
});
