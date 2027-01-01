// Drawer ของโซนในกิจการ — สลับกิจการ/เพิ่มกิจการ/เมนู/ออกจากระบบ
// กติกาเจ้าของ: บนสุด=ชื่อกิจการ active + ▾ กางรายการ · ปุ่ม + เพิ่มกิจการ → /dna
//               ไม่มีปุ่ม X ปิด (ปิดด้วยแตะข้างนอก/สไลด์) · ล่างสุด=อีเมล + ออกจากระบบ (ยืนยัน 2 จังหวะ)
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, ScrollView } from "react-native";
import { Text } from "@/src/components/ui/text";
import { Drawer } from "expo-router/drawer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { useAuth } from "@/src/lib/auth-context";
import { getOwnAi, useOwnAi } from "@/src/lib/own-ai";
import { registerPush, conversationIdFromNotification } from "@/src/lib/push-register";
// S2.6 เลขา AI ▸ แตะแจ้งเตือนของเลขา (data.link /secretary/… · /customers/<id>) → สลับกิจการตาม data.tenantId แล้วเปิดจอ · badge ไอคอนแอป ◂
import { handleSecretaryPush, makePushWaiter, openLastSecretaryPush, syncAppBadge, type SecretaryPushDeps } from "@/src/lib/push-register";
import { fetchAppBadge } from "@/src/api/secretary";
import { useRef } from "react";
import { AppState } from "react-native";
// CRM C3.7 ▸ แตะแจ้งเตือนของ CRM (data.link จาก crmNotifLink) → จอ CRM ในแอป (ตัวแปลงบริสุทธิ์) ◂
import { crmRouteFromLink } from "@/src/lib/crm-link";
import { C, R, S } from "@/src/theme";
// Lekaa FAB (15 พ.ย. เจ้าของอนุมัติแบบ fab6) ▸ ปุ่มลอย Lekaa + แผ่น Lekaa ครอบทุกจอในกิจการ (ติดตั้งครั้งเดียวที่นี่ · ฮุกต่อจอใน src/components/lekaa/core.tsx) ◂
import { syncAccountThemes } from "@/src/lib/custom-theme-store";
import { setZoneShop, zoneRouter } from "@/src/lib/zone-stack";
import { LekaaFabHost } from "@/src/components/lekaa/LekaaFab";

// type ของ props ระหว่าง expo-router/drawer กับ @react-navigation/drawer ชนกัน (identity ซ้ำสองแพ็กเกจ)
// → ประกาศเฉพาะ structural type ที่ใช้จริง (closeDrawer/navigate) พอ — ปลอด any และไม่ผูก identity ใคร
type DrawerNav = { closeDrawer: () => void; navigate: (name: string) => void };
function DrawerBody(props: { navigation: DrawerNav }) {
  const { navigation } = props;
  const { tenants, activeTenantId, user, switchTenant, signOut } = useAuth();
  const ownAi = useOwnAi();
  // 22 ธ.ค.: ธีมสีผูกกับบัญชี — เข้าระบบ/เปลี่ยนบัญชีแล้วดึงธีมของบัญชีมาใช้
  useEffect(() => {
    void syncAccountThemes(user?.id);
  }, [user?.id]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

  const active = tenants.find((t) => t.tenantId === activeTenantId);

  async function pickTenant(id: string) {
    if (id !== activeTenantId) await switchTenant(id);
    setExpanded(false);
    navigation.closeDrawer();
  }

  function addBusiness() {
    setExpanded(false);
    navigation.closeDrawer();
    router.push("/dna");
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.md }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        style={styles.flex}
      >
        {/* ── กิจการ active + ▾ ── */}
        <Pressable onPress={() => setExpanded((e) => !e)} style={styles.tenantHead}>
          <View style={styles.flex}>
            <Text style={styles.tenantLabel}>กิจการ</Text>
            <Text style={styles.tenantName} numberOfLines={1}>
              {active?.name ?? "กิจการของฉัน"}
            </Text>
          </View>
          <Text style={styles.caret}>{expanded ? "▴" : "▾"}</Text>
        </Pressable>

        {expanded && (
          <View style={styles.tenantList}>
            {tenants.map((t) => {
              const on = t.tenantId === activeTenantId;
              return (
                <Pressable
                  key={t.tenantId}
                  onPress={() => void pickTenant(t.tenantId)}
                  style={({ pressed }) => [styles.tenantRow, pressed && styles.rowPressed]}
                >
                  <Text style={[styles.tenantRowText, on && styles.tenantRowOn]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  {on && <Text style={styles.check}>✓</Text>}
                </Pressable>
              );
            })}
            <Pressable
              onPress={addBusiness}
              style={({ pressed }) => [styles.tenantRow, pressed && styles.rowPressed]}
            >
              <Text style={styles.addText}>+ เพิ่มกิจการ</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.divider} />

        {/* ── เมนู ── */}
        <Pressable
          onPress={() => navigation.navigate("index")}
          style={({ pressed }) => [styles.menuItem, pressed && styles.rowPressed]}
        >
          <Text style={styles.menuText}>ระบบงาน</Text>
        </Pressable>
        {ownAi ? (
          <Pressable
            onPress={() => navigation.navigate("sessions")}
            style={({ pressed }) => [styles.menuItem, pressed && styles.rowPressed]}
          >
            <Text style={styles.menuText}>ผู้ช่วย AI</Text>
          </Pressable>
        ) : null}
        {/* M3.11 — จอสมาชิกของพนักงาน (ค้น/สแกน QR → สรุป → ประทับสแตมป์) · โซน app/(app)/member */}
        <Pressable
          testID="drawer-member"
          onPress={() => navigation.navigate("member")}
          style={({ pressed }) => [styles.menuItem, pressed && styles.rowPressed]}
        >
          <Text style={styles.menuText}>สมาชิก</Text>
        </Pressable>
        {/* CRM C3.7 ▸ ดีลของฉัน · งานวันนี้ · บันทึกสายหลังวางสาย · สแกนนามบัตร (ภาพ 13) · โซน app/(app)/crm ◂ */}
        <Pressable
          testID="drawer-crm"
          onPress={() => navigation.navigate("crm")}
          style={({ pressed }) => [styles.menuItem, pressed && styles.rowPressed]}
        >
          <Text style={styles.menuText}>CRM ขาย</Text>
        </Pressable>
      </ScrollView>

      {/* ── ล่างสุด: อีเมล + ออกจากระบบ ── */}
      <View style={styles.bottom}>
        <Text style={styles.email} numberOfLines={1}>
          {user?.email ?? ""}
        </Text>
        <Pressable
          onPress={() => {
            if (!confirmOut) {
              setConfirmOut(true);
              return;
            }
            void signOut(); // gate เด้งไป /login เอง
          }}
          style={({ pressed }) => [styles.logout, confirmOut && styles.logoutArmed, pressed && styles.rowPressed]}
        >
          <Text style={styles.logoutText}>
            {confirmOut ? "แน่ใจไหม? แตะอีกครั้งเพื่อออก" : "ออกจากระบบ"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function AppLayout() {
  const router = useRouter();
  // S2.6 ▸ สถานะล่าสุดของ auth ให้ตัวจัดการแจ้งเตือน (listener ผูกครั้งเดียว · อ่านค่าสดผ่าน ref) ◂
  const { ready: secReady, activeTenantId: secActive, tenants: secTenants, switchTenant: secSwitch } = useAuth();
  const secDeps = useRef<SecretaryPushDeps>({ activeTenantId: null, tenantIds: [], switchTenant: secSwitch, push: (href) => router.push(href) });
  secDeps.current = { activeTenantId: secActive, tenantIds: secTenants.map((x) => x.tenantId), switchTenant: secSwitch, push: (href) => router.push(href) };
  useEffect(() => {
    if (secTenants.length > 0) openLastSecretaryPush(secDeps.current);
    if (!secActive) return;
    void syncAppBadge(fetchAppBadge);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void syncAppBadge(fetchAppBadge);
    });
    return () => sub.remove();
  }, [secActive, secTenants.length]);
  // H3-R1: แตะแจ้งเตือนก่อน /me ตอบ ⇒ รอรู้ค่าสวิตช์ AI ของเราก่อนเลือกปลายทาง (เฉพาะใบที่ขึ้นกับสวิตช์)
  const openPush = useRef<(resp: Notifications.NotificationResponse) => void>(() => {});
  const waiter = useRef(makePushWaiter((resp) => openPush.current(resp)));
  // ลงทะเบียน push ครั้งเดียวหลังเข้าโซนกิจการ + แตะแจ้งเตือน → เปิดห้องแชทที่เกี่ยว
  useEffect(() => {
    void registerPush();
    openPush.current = (resp) => {
      // S2.6 ▸ ลิงก์ของเลขามาก่อน (ห้องเลขาส่ง conversationId มาด้วยเพื่อ build เก่า — build นี้เปิดห้องเลขา ไม่ใช่ /chat) ◂
      if (handleSecretaryPush(resp, secDeps.current)) return;
      const cid = conversationIdFromNotification(resp);
      if (cid) {
        router.push(getOwnAi() ? `/chat/${cid}` : "/"); // ใบ H3: AI ของเราปิด = ไม่มีห้องแชท AI → หน้าแรก
        return;
      }
      // CRM C3.7 ▸ ใบแจ้งเตือนของ CRM (push ส่ง data.link = ลิงก์เว็บ) → จอ CRM ในแอป · ลิงก์ที่ไม่ใช่ CRM = ไม่ทำอะไร ◂
      const link = (resp.notification.request.content.data as { link?: unknown } | undefined)?.link;
      const crm = typeof link === "string" ? crmRouteFromLink(link) : null;
      if (crm) router.push(crm);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => waiter.current.tap(resp));
    return () => sub.remove();
  }, [router]);
  useEffect(() => setZoneShop(secActive), [secActive]);
  useEffect(() => {
    if (secReady) waiter.current.ready(); // ต้องอยู่หลัง effect ข้างบน (openPush ตั้งแล้ว)
  }, [secReady]);
  return (
    <LekaaFabHost>
    <Drawer
      UNSTABLE_router={zoneRouter}
      drawerContent={(props) => <DrawerBody {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: "front",
        drawerStyle: { backgroundColor: C.surface, width: 300 },
        overlayColor: "rgba(0,0,0,0.6)",
        swipeEdgeWidth: 60,
        // 🔴 เจ้าของสั่ง 6 ก.ย. 2026 (iPad build #24): เมนูสไลด์ของแอปซ้ำกับเมนู ☰ ของเว็บ → ใช้เมนูเว็บเป็นเมนูเดียว
        //    ปิดท่าสไลด์ (เมนูนี้ยังอยู่ในโค้ด เผื่อเปิดคืน) · "ผู้ช่วย AI" ไปอยู่ในเมนูเว็บ → เว็บส่ง {ev:"open-ai"} มาที่ index.tsx
        swipeEnabled: false,
      }}
    >
      {/* S2.1 เลขา AI ▸ เพิ่มจอของโซนเลขา/ลูกค้า/สร้างกิจการ (Stack ของตัวเองในแต่ละโฟลเดอร์) · ไม่ย้าย/ไม่ลบของ 1.0
          "index" ต้องอยู่ลำดับแรก: expo-router วางจอที่ประกาศไว้ก่อนจอที่เหลือ → ไม่ประกาศ = drawer ย้อนกลับ (firstRoute) ไปโซนเลขาแทนหน้าแรก ◂ */}
      <Drawer.Screen name="index" />
      <Drawer.Screen name="secretary" options={{ headerShown: false }} />
      <Drawer.Screen name="customers" options={{ headerShown: false }} />
      <Drawer.Screen name="business" options={{ headerShown: false }} />
    </Drawer>
    </LekaaFabHost>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.surface },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: S.md },

  tenantHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: S.md,
    paddingHorizontal: S.sm,
  },
  tenantLabel: { color: C.textFaint, fontSize: 12 },
  tenantName: { color: C.text, fontSize: 22, fontFamily: "IBMPlexSansThai_700Bold", marginTop: 2 },
  caret: { color: C.textDim, fontSize: 20, paddingHorizontal: S.sm },

  tenantList: {
    backgroundColor: C.bg,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: S.xs,
    marginBottom: S.sm,
  },
  tenantRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: S.md,
    paddingHorizontal: S.md,
  },
  rowPressed: { backgroundColor: C.surfaceHi },
  tenantRowText: { color: C.textDim, fontSize: 15, flex: 1 },
  tenantRowOn: { color: C.text, fontFamily: "IBMPlexSansThai_700Bold" },
  check: { color: C.blueHi, fontSize: 16, fontWeight: "800", paddingLeft: S.sm },
  addText: { color: C.blueHi, fontSize: 15, fontFamily: "IBMPlexSansThai_700Bold" },

  divider: { height: 1, backgroundColor: C.border, marginVertical: S.md },

  menuItem: { paddingVertical: S.md, paddingHorizontal: S.sm, borderRadius: R.sm },
  menuText: { color: C.text, fontSize: 16, fontWeight: "600" },

  bottom: { paddingHorizontal: S.lg, paddingTop: S.md, borderTopWidth: 1, borderTopColor: C.border },
  email: { color: C.textDim, fontSize: 13, marginBottom: S.sm },
  logout: {
    borderWidth: 1,
    borderColor: C.danger,
    borderRadius: R.md,
    paddingVertical: S.md,
    alignItems: "center",
  },
  logoutArmed: { backgroundColor: C.dangerDim },
  logoutText: { color: C.danger, fontSize: 15, fontFamily: "IBMPlexSansThai_700Bold" },
});
