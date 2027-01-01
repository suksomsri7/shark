// สถานะ auth กลางของแอป — token/กิจการ active/รายชื่อกิจการ + bootstrap จาก SecureStore ตอนเปิดแอป
// กติกา flow (คำสั่งเจ้าของ): เปิดแอปบังคับ login → มี token แต่ไม่มีกิจการ → DNA Wizard สร้างกิจการแรก
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { api, ApiError } from "@/src/api/client";
import {
  clearSession,
  getCachedBrand,
  getTenantId,
  getToken,
  setCachedBrand,
  setTenantId,
  setToken,
} from "@/src/lib/session";
import { currentPushToken, resetPushRegistration } from "@/src/lib/push-register";
import { clearSignedUp, dropHeldCode, markSignedUp } from "@/src/lib/post-signup";
import { setOwnAi } from "@/src/lib/own-ai";
import { setZoneShop } from "@/src/lib/zone-stack";

// ธีมกิจการต่อ membership — ตรงกับ `branding` ที่ /api/mobile/me ส่งมา (null เมื่อร้านไม่ได้เปิด applyMobile)
export type Branding = {
  displayName: string;
  logoUrl: string | null;
  accent: string;
  accentFg: string;
  navTone: "LIGHT" | "BRAND" | "DARK";
};

/** กลับเข้าแอป = อ่านค่าสวิตช์ใหม่ ไม่ถี่กว่านี้ */
const SWITCH_REFRESH_MS = 5 * 60_000;

export type TenantRow = {
  tenantId: string;
  name: string;
  role: string;
  /** โลโก้ร้าน (ตั้งค่ากิจการ 14 พ.ย.) — มีเสมอแม้ร้านปิดธีมมือถือ · เซิร์ฟเวอร์รุ่นเก่าไม่ส่ง = undefined (ใช้ branding.logoUrl) */
  logoUrl?: string | null;
  /** ประเภทธุรกิจ (TENANT_TYPES) · null = ยังไม่เลือก */
  businessType?: string | null;
  branding?: {
    displayName: string;
    logoUrl: string | null;
    accent: string;
    accentFg: string;
    navTone: "LIGHT" | "BRAND" | "DARK";
  } | null;
};
// phone: null = บัญชีเดิมยังไม่ผูกเบอร์ → ยามพาไป /phone (R8 · S2.12) · ไม่มีฟิลด์ = ไม่บังคับ
// email: null = บัญชีที่สมัครด้วยเบอร์ (อีเมล placeholder · R-S1.19a) · pendingEmail = อีเมลที่ยังไม่ยืนยัน
// appleLinked: true = อีเมลซ่อนของ Apple (S1.14b) · null/ไม่มีฟิลด์ = ไม่ทราบ (ไม่ใช่ false)
type Me = { features?: { ownAi?: boolean } | null; user: { id: string; email: string | null; name: string | null; phone?: string | null; pendingEmail?: string | null; appleLinked?: boolean | null }; memberships: TenantRow[] };

type AuthState = {
  ready: boolean; // bootstrap จาก SecureStore เสร็จหรือยัง (ก่อน ready อย่าเพิ่ง redirect)
  token: string | null;
  user: Me["user"] | null;
  tenants: TenantRow[];
  activeTenantId: string | null;
  activeBranding: Branding | null; // ธีมของกิจการ active — ก่อน ready คือค่าที่แคชไว้ (กันกะพริบ) หลัง ready คือของจริง
  signIn: (token: string, opts?: { freshSignup?: boolean }) => Promise<void>;
  signOut: () => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
  refreshMe: () => Promise<boolean>; // false = โหลด /me ไม่สำเร็จ (ออฟไลน์/token ตาย)
};

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setTok] = useState<string | null>(null);
  const [user, setUser] = useState<Me["user"] | null>(null);
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [activeTenantId, setActive] = useState<string | null>(null);
  // ธีมที่แคชไว้ตอนบูต (จาก SecureStore) — ใช้ก่อน ready เท่านั้น กัน UI กะพริบน้ำเงิน→สีแบรนด์
  const [cachedBranding, setCachedBranding] = useState<Branding | null>(null);

  const loadMe = useCallback(async (): Promise<Me | null> => {
    try {
      const me = await api<Me>("/api/mobile/me", { tenant: false });
      setUser(me.user);
      setTenants(me.memberships);
      setOwnAi(me.features?.ownAi); // ไม่มีช่อง/false = ปิด (ใบ H3)
      return me;
    } catch (e) {
      // 28 พ.ย. (เจ้าของเจอ): token หมดอายุ (ครบ 90 วัน/ไม่ใช้ 30 วัน) → /me 401 → tenants ว่าง → Gate เคยพาเข้า /dna
      // "ตั้งค่ากิจการใหม่" ทั้งที่มีร้าน · 401 = ล้าง token ในเครื่อง ⇒ Gate พาไป /login
      if (e instanceof ApiError && e.status === 401) {
        resetPushRegistration();
        await clearSession();
        setOwnAi(false);
        setTok(null); setUser(null); setTenants([]); setActive(null);
      }
      return null; // ออฟไลน์ — user ยัง null ⇒ Gate ไม่พาเข้า /dna (ดู app/_layout.tsx)
    }
  }, []);

  // bootstrap: อ่านธีมที่แคชไว้ก่อน (เฟรมแรกไม่กะพริบ) → token+tenant จาก SecureStore → ดึง me → เลือกกิจการ active ให้ valid เสมอ
  useEffect(() => {
    (async () => {
      try {
        const raw = await getCachedBrand();
        if (raw) setCachedBranding(JSON.parse(raw) as Branding | null);
      } catch {
        /* แคชเพี้ยน/ยังไม่เคยมี — ใช้ปริยาย C.blue ระหว่างรอ /me */
      }

      const t = await getToken();
      if (t) {
        setTok(t);
        const me = await loadMe();
        if (me) {
          const saved = await getTenantId();
          const valid = me.memberships.find((m) => m.tenantId === saved) ?? me.memberships[0] ?? null;
          if (valid) { await setTenantId(valid.tenantId); setActive(valid.tenantId); }
        }
      }
      setReady(true);
    })();
  }, [loadMe]);

  // ธีมจริงของกิจการ active (จาก /me) — ก่อน ready ให้เชื่อค่าที่แคชไว้แทน (เลี่ยงกะพริบระหว่างรอเน็ต)
  const realBranding = useMemo(
    () => tenants.find((t) => t.tenantId === activeTenantId)?.branding ?? null,
    [tenants, activeTenantId],
  );
  const activeBranding = ready ? realBranding : cachedBranding;

  // เขียนทับแคชทุกครั้งที่ธีมจริงเปลี่ยน (สลับกิจการ/ร้านแก้ธีม/login ใหม่) — รอบหน้าเปิดแอปจะไม่กะพริบ
  useEffect(() => {
    if (!ready) return;
    setCachedBrand(JSON.stringify(realBranding)).catch(() => {
      /* เขียนแคชพลาด (พื้นที่เก็บเต็ม ฯลฯ) — ไม่กระทบการใช้งานจริง แค่รอบหน้าอาจกะพริบ */
    });
  }, [ready, realBranding]);

  const signIn = useCallback(async (newToken: string, opts?: { freshSignup?: boolean }) => {
    clearSignedUp(); // ธงของรอบก่อน (บัญชีอื่น) ห้ามติดมา · S2.12
    await setToken(newToken); // ลง SecureStore ก่อน — loadMe ใช้ token จาก store ได้ทันที
    const me = await loadMe();
    const first = me?.memberships[0] ?? null;
    if (first) { await setTenantId(first.tenantId); setActive(first.tenantId); }
    if (opts?.freshSignup && me) markSignedUp(me.user.id); // S2.12: ยามพาไป C1 เฉพาะผู้ใช้คนนี้
    // ตั้ง state token เป็นลำดับสุดท้าย — Gate ต้องเห็น token พร้อมรายชื่อกิจการครบในเฟรมเดียว
    // (บั๊กเจ้าของเจอ: setTok ก่อน loadMe → เสี้ยววิที่ tenants ยัง [] → โดนเด้งเข้า /dna ทั้งที่มีกิจการ)
    setTok(newToken);
  }, [loadMe]);

  const signOut = useCallback(async () => {
    // ส่ง expoToken ไปด้วย → เซิร์ฟเวอร์ลบทะเบียนเครื่องนี้ทิ้ง
    // (ไม่ส่ง = เครื่องที่ออกจากระบบแล้วยังได้รับแจ้งเตือนของบัญชีเดิมต่อไป)
    let expoToken: string | null = null;
    try { expoToken = await currentPushToken(); } catch { /* ไม่มี token ก็ออกได้ */ }
    try {
      await api("/api/mobile/auth/logout", { body: expoToken ? { expoToken } : {}, tenant: false });
    } catch { /* ออฟไลน์ก็ออกได้ */ }
    resetPushRegistration();
    clearSignedUp();
    dropHeldCode();
    await clearSession();
    setOwnAi(false);
    setTok(null); setUser(null); setTenants([]); setActive(null);
  }, []);

  const switchTenant = useCallback(async (tenantId: string) => {
    await setTenantId(tenantId);
    setZoneShop(tenantId); // ก่อน setActive: แจ้งเตือนสั่งเปิดจอต่อทันทีหลังบรรทัดนี้
    setActive(tenantId);
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await loadMe();
    // กิจการใหม่เพิ่งสร้าง → ถ้ายังไม่มี active ให้ตั้งตัวแรก
    if (me && !activeTenantId && me.memberships[0]) {
      await setTenantId(me.memberships[0].tenantId);
      setActive(me.memberships[0].tenantId);
    }
    return !!me;
  }, [loadMe, activeTenantId]);

  // H3-R1: กลับเข้าแอป (≥ 5 นาทีจากครั้งก่อน) ⇒ อ่าน /me ใหม่ "เฉพาะค่าสวิตช์ AI ของเรา"
  //   ไม่เรียก refreshMe: ไม่แตะผู้ใช้/รายชื่อกิจการ/กิจการ active และไม่ออกจากระบบเมื่อ 401 — ล้ม = คงค่าเดิม
  useEffect(() => {
    if (!ready || !token) return;
    let live = true;
    let last = Date.now();
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active" || Date.now() - last < SWITCH_REFRESH_MS) return;
      last = Date.now();
      api<Me>("/api/mobile/me", { tenant: false })
        .then((me) => {
          if (live) setOwnAi(me.features?.ownAi); // ออกจากระบบ/เปลี่ยนบัญชีระหว่างรอ = ทิ้งผล
        })
        .catch(() => {});
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [ready, token]);

  const value = useMemo(
    () => ({ ready, token, user, tenants, activeTenantId, activeBranding, signIn, signOut, switchTenant, refreshMe }),
    [ready, token, user, tenants, activeTenantId, activeBranding, signIn, signOut, switchTenant, refreshMe],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth ต้องอยู่ใต้ AuthProvider");
  return v;
}
