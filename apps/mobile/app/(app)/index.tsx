// หน้าแรกหลัง login = dashboard ของกิจการ (WebView /app) — เปิดด้วย one-time code (60 วิ ใช้ครั้งเดียว)
// ⚠️ ห้ามใส่ Bearer/token ใน URL หรือ header ของ WebView เด็ดขาด — ส่งแค่ ?code=
// 14 พ.ย. (เจ้าของสั่ง): แถบบน native แบบหน้าเลขา (SecTopBar zone="systems") อยู่เหนือ WebView · UA เพิ่ม "SharkTopBar/1" ⇒ เว็บไม่วาดแถบบนของตัวเอง
//   1 ม.ค. 2570 (โครงจอใหม่ 2B): โทรศัพท์ = แถบเมนูย้ายลงล่างบนพื้นเทา · หัวจอ native เหลือไอคอนกิจการ + ชื่อระบบ
//   ไม่มีปุ่มลอย "เลขา AI" แล้ว (เข้าเลขาจากแถบบน)
// 14 พ.ย. รอบ 3 (bizsheet4): ไม่มีปุ่มระบบบนแถบบนแล้ว (zone="systems" = ไม่มีปุ่มโซนใดทึบ) · เว็บปิดท่าปัดขอบซ้ายเมื่อมี SharkTopBar
//   เข้าระบบจากชีตกิจการ (แตะไอคอนกิจการ → ตาราง "เปิดระบบ") ⇒ navigate("/", { open: <href>, t }) → WebView ไปพาธนั้น (OPEN_PATH_RE รับ /app เปล่าด้วย = หน้าหลัก)
//   สลับกิจการจากชีต ⇒ ไปหน้าเลขา /secretary (WebView ยัง reload ตาม activeTenantId เมื่อกลับมา)
//   แอปเปิดครั้งแรกไปหน้าเลขา (/secretary) ไม่ใช่จอนี้ (app/_layout.tsx) · SafeAreaView กันชนติ่งจอ
// UA ต่อท้าย "SharkApp/1" → ฝั่งเว็บซ่อน orb ของตัวเอง (กัน orb ซ้อน) · ปุ่ม orb AI ลอยมุมล่างขวา → /sessions
// เปลี่ยนกิจการ (activeTenantId) → ขอ code ใหม่ reload อัตโนมัติ
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { AnimatedOrb } from "@/src/components/ui/orb";
import { LekaaLoader } from "@/src/components/brand/LekaaLoader";
import { WebView } from "react-native-webview";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, apiErrorText, BASE_URL } from "@/src/api/client";
import { getOwnAi, useOwnAi } from "@/src/lib/own-ai";
import { useAuth } from "@/src/lib/auth-context";
import { C, R, S } from "@/src/theme";
import { themePalette, useTheme } from "@/src/theme/index";
import { useWideScreen } from "@/src/components/ui/page";
import { useKeyboardOpen } from "@/src/components/airy/Screen";
import { PhoneNavCtx, RAIL_W, RailCtx } from "@/src/components/ui/rail";
import { NAV_H, navPad, SHEET_GAP, SHEET_GAP_PHONE, SHEET_RADIUS, SHEET_RADIUS_PHONE } from "@/src/components/ui/shell";
import { activeTheme, useThemeState } from "@/src/lib/custom-theme-store";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { activeTileKey, useNavTiles } from "@/src/components/secretary/navSystems";
import { PhoneHead } from "@/src/components/secretary/PhoneHead";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { refreshZoneBadges, useSecretaryZone, type PageContext } from "@/src/api/secretary";
import { useLekaaPageContext } from "@/src/components/lekaa/core";

// M3.11 — จอ native อื่น (สรุปสมาชิก: ใช้สิทธิ์/ให้แต้ม/ออก voucher) ขอให้เปิดหน้าเว็บของร้านใน WebView นี้
// ด้วย `?open=/app/...&t=<nonce>` · รับเฉพาะพาธใต้ /app ของโดเมนเดียวกัน (กันพาไปเว็บอื่นด้วยพารามิเตอร์)
// 14 พ.ย.: รับ "/app" เปล่า (ช่อง "หน้าหลัก" ของชีตกิจการ) + ตัว %XX (slug ที่ encodeURI แล้ว) · ยังห้าม "." (กัน ..) · ":" (กัน scheme) — เปิดได้แค่โดเมนเดียวกันเสมอ
const OPEN_PATH_RE = /^\/app(\/[A-Za-z0-9_\-%/]*)?(\?[A-Za-z0-9_=&\-%]*)?$/;

/** ข้อความ page-context ของเว็บ → PageContext (ตัดสตริงยาว · ค่าแปลก = ทิ้ง · เซิร์ฟเวอร์ตรวจ entity ใหม่ด้วยสิทธิ์ผู้สั่งอยู่แล้ว) */
function webPageContext(d: { system?: unknown; systemId?: unknown; path?: unknown; title?: unknown; entity?: unknown }): PageContext | null {
  const s = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : undefined);
  const path = s(d.path, 300);
  if (!path || !path.startsWith("/app")) return null;
  const e = d.entity && typeof d.entity === "object" ? (d.entity as Record<string, unknown>) : null;
  const type = s(e?.type, 40);
  const id = s(e?.id, 80);
  return {
    route: "index",
    path,
    system: s(d.system, 40),
    systemId: s(d.systemId, 64),
    title: s(d.title, 120),
    ...(type && id ? { entity: { type, id, label: s(e?.label, 120) } } : {}),
  };
}

export default function DashboardScreen() {
  useSecretaryZone(); // secretary/me + badge ของแถบบน (focus/foreground)
  useEffect(() => {
    void refreshZoneBadges();
  }, []);
  const router = useRouter();
  const { tenants, activeTenantId, signOut, switchTenant } = useAuth();
  const { open, t: openNonce } = useLocalSearchParams<{ open?: string; t?: string }>();
  const webRef = useRef<WebView>(null);
  const [webReady, setWebReady] = useState(false);
  const openedKey = useRef("");
  // Lekaa FAB (17 พ.ย. · ปิดข้อค้างของ handoff ข้อ 1): หน้าเว็บที่เปิดอยู่จากข้อความ {ev:"page-context"} ของ AppShell → ปุ่ม Lekaa ส่งไปกับคำสั่งแรก
  //   ยังไม่ได้ข้อความ = null (Host เดาจากเส้นทาง "/" = หน้าหลักร้าน) · path ใช้ไฮไลต์ไอคอนระบบที่เปิดอยู่บนแถบบนด้วย (แบบ topbar2)
  const [webCtx, setWebCtx] = useState<PageContext | null>(null);
  useLekaaPageContext(webCtx);
  useEffect(() => setWebCtx(null), [activeTenantId]);

  // 22 ธ.ค. (ธีมสี): หน้าเว็บในแอปใช้สีหลักของธีมที่เปิดอยู่ — ตั้งตัวแปร --color-accent ที่ <html> (inline ชนะ ThemeRoot ของเว็บ)
  //   เว็บเป็นพื้นสว่างเสมอ ⇒ ใช้สีของธีมในโหมดสว่าง · โหลดหน้าใหม่ = injectedJavaScript · เปลี่ยนธีม/สลับระบบ = injectJavaScript
  const { c: th } = useTheme();
  const wide = useWideScreen();
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const webAccent = themePalette("light", activeTheme(useThemeState())).accent;
  const accentJs = `try{document.documentElement.style.setProperty("--color-accent",${JSON.stringify(webAccent)});}catch(e){} true;`;
  useEffect(() => {
    webRef.current?.injectJavaScript(accentJs);
  }, [accentJs]);

  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orbBusy, setOrbBusy] = useState(false);
  // 🔴 เจ้าของสั่ง 2 ก.ย. (รอบสอง): ซ่อน orb "ทุกหน้า" ไปก่อน — ไม่ลบโค้ด เผื่อเปิดคืน
  //    (สัญญาณ chat-fullscreen จากเว็บยังรับไว้ตามเดิม จะได้ไม่ต้องรื้อตอนเปิดกลับ)
  const ORB_HIDDEN_FOR_NOW = true;
  const [hideOrb, setHideOrb] = useState(false);

  // แตะ orb ครั้งแรก = ให้ AI ทักพาตั้งค่า (welcome) · มีห้องแล้ว/พลาด → เข้ารายการห้องเดิม
  const openAssistant = useCallback(async () => {
    if (orbBusy) return;
    setOrbBusy(true);
    try {
      const res = await api<{ existing: boolean; conversationId?: string; choices?: string[] }>(
        "/api/mobile/chat/welcome",
        { body: {} },
      );
      if (!res.existing && res.conversationId) {
        const chips = encodeURIComponent(JSON.stringify(res.choices ?? []));
        router.push(`/(app)/chat/${res.conversationId}?chips=${chips}`);
      } else {
        router.push("/sessions");
      }
    } catch {
      router.push("/sessions"); // ออฟไลน์/พลาด → fallback รายการห้อง
    } finally {
      setOrbBusy(false);
    }
  }, [orbBusy, router]);

  const requestCode = useCallback(async () => {
    setError(null);
    setLoading(true);
    setCode(null);
    setWebReady(false);
    try {
      const res = await api<{ code: string }>("/api/mobile/webview-session", { body: {} });
      setCode(res.code);
    } catch (e) {
      setError(apiErrorText(e));
      setLoading(false);
    }
  }, []);

  // ขอ code ใหม่ทุกครั้งที่เปลี่ยนกิจการ (code ผูก tenant + ใช้ครั้งเดียว)
  useEffect(() => {
    void requestCode();
  }, [requestCode, activeTenantId]);

  const uri = code ? `${BASE_URL}/api/mobile/webview-exchange?code=${code}` : null;

  // เปิดพาธที่จอ native ขอ (หลัง WebView เข้า /app แล้วเท่านั้น — cookie session ของเว็บพร้อมใช้)
  useEffect(() => {
    const path = typeof open === "string" ? open : "";
    const key = `${path}|${openNonce ?? ""}`;
    if (!path || !webReady || openedKey.current === key || !OPEN_PATH_RE.test(path)) return;
    openedKey.current = key;
    webRef.current?.injectJavaScript(`window.location.assign(${JSON.stringify(path)}); true;`);
  }, [open, openNonce, webReady]);

  // เว็บใน WebView logout เอง → cookie เว็บตายแต่แอปยัง login → กัน webview ค้างหน้า error
  // เทียบด้วย pathname ของ host shark.in.th เท่านั้น (อย่า includes ตรง ๆ กันชนกับ path อื่นที่มีคำว่า login)
  const onShouldStartLoadWithRequest = useCallback(
    (req: { url: string }) => {
      let path: string;
      let search: string;
      try {
        const u = new URL(req.url);
        if (u.host !== new URL(BASE_URL).host) return true; // host อื่น (เช่น gateway) ปล่อยผ่าน
        path = u.pathname;
        search = u.search;
      } catch {
        return true;
      }
      if (path === "/onboarding") {
        // ปุ่ม "เพิ่มกิจการ" ในเมนูเว็บชี้ /onboarding — ในแอปใช้ DNA Wizard native
        router.push("/dna");
        return false;
      }
      if (path === "/app") {
        // เมนูเว็บสลับกิจการ → redirect /app?switched=<tenantId> — sync กิจการ active ฝั่ง native
        // Hermes URL.searchParams ไม่ครบ → ดึงด้วย regex เอง
        const m = /(?:\?|&)switched=([^&]+)/.exec(search);
        if (m) {
          const tenantId = m[1];
          // กันวน: switchTenant เปลี่ยน activeTenantId → useEffect requestCode reload อยู่แล้ว
          if (tenantId !== activeTenantId) void switchTenant(tenantId);
          return true; // ให้หน้า /app โหลดต่อ
        }
      }
      if (path === "/login") {
        if (search.includes("err=code")) {
          void requestCode(); // code หมดอายุ — ขอใหม่แล้วโหลดซ้ำ
        } else {
          void signOut(); // session เว็บจบ — logout ฝั่ง native (gate พาไปจอ login แอปเอง)
        }
        return false;
      }
      if (path === "/") {
        void signOut(); // logout เว็บ redirect กลับ landing root — session เว็บจบ
        return false;
      }
      return true; // /app/*, /api/mobile/webview-exchange ฯลฯ โหลดตามปกติ
    },
    [requestCode, signOut, router, activeTenantId, switchTenant],
  );

  // โครงจอใหม่ 2B (โทรศัพท์): หน้าเว็บอยู่ในแผ่นขาวเหมือนจอแอป · หัวจอ = ไอคอนกิจการ + ชื่อระบบที่เปิดอยู่ · เมนู = แถบล่างบนพื้นเทา
  const insets = useSafeAreaInsets();
  const { tiles } = useNavTiles();
  const typing = useKeyboardOpen(shell);
  const nav = shell && !hideOrb && !typing;
  const here = tiles.find((x) => x.key === activeTileKey(tiles, webCtx?.path));
  const shop = tenants.find((x) => x.tenantId === activeTenantId)?.name ?? "";
  const navBar = <SecTopBar zone="systems" center="none" activePath={webCtx?.path ?? "/app"} />;

  return (
    <BusinessSwitcherHost>
    <SafeAreaView style={[styles.screen, { backgroundColor: wide || shell ? th.shell.bg : th.bg.base }]} edges={["top", "left", "right"]}>
      {wide || shell || hideOrb ? null : <View style={[styles.bar, { backgroundColor: th.bg.base }]}>{navBar}</View>}
      {/* 22 ธ.ค. จอกว้าง: รางไอคอนซ้าย + หน้าระบบเป็นแผ่นขาวมุมมนบนพื้นธีม (ภาพร่าง rail2) */}
      <View style={wide ? styles.wideRow : !shell ? styles.flex : [styles.phone, { paddingBottom: nav ? navPad(insets.bottom) + NAV_H : Math.max(insets.bottom, SHEET_GAP_PHONE) }]}>
      {wide && !hideOrb ? (
        <RailCtx.Provider value={true}>
          <View style={styles.rail}>{navBar}</View>
        </RailCtx.Provider>
      ) : null}
      <View style={wide ? styles.sheet : shell ? [styles.sheet, styles.sheetPhone, { backgroundColor: th.bg.base }] : styles.flex}>
      {!shell || hideOrb ? null : <PhoneHead flush title={here?.label ?? shop} />}
      <View style={styles.flex}>
        {uri && (
          <WebView
            ref={webRef}
            source={{ uri }}
            applicationNameForUserAgent="SharkApp/1 SharkTopBar/1"
            injectedJavaScript={accentJs}
            onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
            style={styles.webview}
            onMessage={(ev) => {
              // สัญญาจากเว็บ (AppShell): {ev:"chat-fullscreen", on:boolean} · (NavDrawer): {ev:"open-ai"}
              try {
                const d = JSON.parse(ev.nativeEvent.data) as { ev?: string; on?: boolean; system?: unknown; systemId?: unknown; path?: unknown; title?: unknown; entity?: unknown };
                if (d.ev === "page-context") {
                  setWebCtx(webPageContext(d));
                  return;
                }
                if (d.ev === "chat-fullscreen") {
                  // 15 พ.ย. (เจ้าของสั่ง): เลิกใช้หน้าแชทลูกค้าแบบเว็บในแอป — เว็บเข้ากล่องแชทเต็มจอเมื่อไหร่ = ถอยหน้าเว็บ แล้วไปจอแชท native
                  if (d.on === true) {
                    webRef.current?.goBack();
                    router.navigate("/customers");
                  } else setHideOrb(false);
                }
                if (d.ev === "open-ai" && getOwnAi()) void openAssistant(); // ปิด AI ของเรา = ไม่ทำอะไร (ใบ H3) // เมนูเว็บ "ผู้ช่วย AI" (แอปปิดเมนูสไลด์แล้ว 6 ก.ย.)
                // M3.11 — จอสมาชิกของพนักงาน (ค้น/สแกน QR · ประทับ PIN) · ฝั่งเว็บส่ง {ev:"open-member"} เมื่อพร้อม (หนี้ใน wo-notes)
                if (d.ev === "open-member") router.push("/member");
              } catch {
                // ข้อความอื่นที่ไม่ใช่ของเรา — เงียบ
              }
            }}
            onLoadEnd={(ev) => {
              setLoading(false);
              // ถึงหน้า /app ของร้านแล้ว (ผ่าน webview-exchange) = พร้อมรับคำขอ "เปิดพาธ" จากจอ native
              try {
                if (new URL(ev.nativeEvent.url).pathname.startsWith("/app")) setWebReady(true);
              } catch {
                // url แปลก — ไม่ถือว่าพร้อม
              }
            }}
            onError={() => {
              setError("เปิดระบบงานไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
              setLoading(false);
            }}
            onHttpError={() => {
              setError("เปิดระบบงานไม่สำเร็จ ลองใหม่อีกครั้ง");
              setLoading(false);
            }}
          />
        )}

        {loading && !error && (
          <View style={styles.overlay}>
            <LekaaLoader size={72} testID="home-loading" />
          </View>
        )}

        {error && (
          <View style={styles.overlay}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={requestCode} style={styles.retryBtn}>
              <Text style={styles.retryText}>ลองใหม่</Text>
            </Pressable>
          </View>
        )}

        {/* ปุ่ม orb AI ลอยมุมล่างขวา (native) — หมุนช้า+เต้นหัวใจ (AnimatedOrb) · glow อยู่ในตัว png */}
        {!loading && !error && !hideOrb && !ORB_HIDDEN_FOR_NOW && (
        <Pressable onPress={openAssistant} disabled={orbBusy} hitSlop={16} style={styles.orb}>
          <AnimatedOrb size={64} />
          {orbBusy && (
            <View style={styles.orbSpinner}>
              <ActivityIndicator color="#ffffff" size="small" />
            </View>
          )}
        </Pressable>
        )}

      </View>
      </View>
      </View>
      {nav ? <PhoneNavCtx.Provider value={true}>{navBar}</PhoneNavCtx.Provider> : null}
    </SafeAreaView>
    </BusinessSwitcherHost>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1, backgroundColor: C.bg },
  bar: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 4, backgroundColor: C.bg },
  phone: { flex: 1, paddingHorizontal: SHEET_GAP_PHONE },
  webview: { flex: 1, backgroundColor: C.bg },
  wideRow: { flex: 1, flexDirection: "row", paddingTop: 4 }, // ระยะเดียวกับ AiryScreen — รางไม่กระโดดตอนสลับจอ
  rail: { width: RAIL_W, paddingTop: 6, paddingBottom: 10 },
  sheet: { flex: 1, backgroundColor: C.bg, borderRadius: SHEET_RADIUS, overflow: "hidden", marginRight: SHEET_GAP, marginBottom: SHEET_GAP },
  sheetPhone: { borderRadius: SHEET_RADIUS_PHONE, marginRight: 0, marginBottom: 0 },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: S.lg,
    padding: S.xl,
  },
  errorText: { color: C.textDim, fontSize: 15, textAlign: "center" },
  retryBtn: { backgroundColor: C.blue, borderRadius: R.md, paddingHorizontal: S.xl, paddingVertical: S.md, minHeight: 44, justifyContent: "center" },
  retryText: { color: "#ffffff", fontSize: 15, fontFamily: "IBMPlexSansThai_700Bold" },
  // ปุ่ม orb ลอย — รูป orb.png มี glow ในตัว ไม่ต้องมีพื้นวงกลม/เงา container
  orb: {
    position: "absolute",
    right: S.lg,
    bottom: S.lg,
  },
  // spinner เล็กทับ orb ระหว่างรอ welcome (ห้ามค้างเงียบ)
  orbSpinner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
