// ตัวช่วยของจอสมาชิก: จัดรูปตัวเลข/วันที่ (ไม่พึ่ง Intl) · ที่เก็บ "เปิดล่าสุด" · หาระบบสมาชิก · เปิดแบบเว็บ
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { useLang, type Lang } from "@/src/i18n";
import { memberApi, memberSystemId, type Quote, type Unit } from "./api";
import { mbTranslate } from "./strings";

export const fmtNum = (n: number): string => String(Math.round(Number.isFinite(n) ? n : 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** ช่องกรอกยอดเงิน: ตัวเลข + จุดทศนิยม ≤2 ตำแหน่ง · ใส่จุลภาคคั่นหลักพันให้ขณะพิมพ์ */
export function fmtAmountInput(raw: string): string {
  const clean = raw.replace(/[^\d.]/g, "");
  const [i = "", ...rest] = clean.split(".");
  const int = i.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest.length ? `${int || "0"}.${rest.join("").slice(0, 2)}` : int;
}
/** ข้อความในช่องยอดเงิน → สตางค์ (จำนวนเต็ม) · ไม่ใช่ตัวเลข = 0 */
export function amountToSatang(text: string): number {
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
export const fmtBaht = (satang: number): string => `฿${fmtNum(satang / 100)}`;

const TH_M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const EN_M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000;
const bkk = (t: number) => new Date(t + 7 * 3_600_000);

/** "วันนี้" · "เมื่อวาน" · "20 ธ.ค." ตามเวลาไทย */
export function whenText(iso: string | null | undefined, lang: Lang): string {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(t)) return "";
  const d = bkk(t);
  const dayNo = (x: Date) => Math.floor(x.getTime() / DAY);
  const diff = dayNo(bkk(Date.now())) - dayNo(d);
  if (diff === 0) return mbTranslate(lang, "today1");
  if (diff === 1) return mbTranslate(lang, "yesterday");
  return lang === "en" ? `${EN_M[d.getUTCMonth()]} ${d.getUTCDate()}` : `${d.getUTCDate()} ${TH_M[d.getUTCMonth()]}`;
}
export const useWhen = () => {
  const lang = useLang();
  return useCallback((iso: string | null | undefined) => whenText(iso, lang), [lang]);
};

export function tierLine(t: (k: "tierLine" | "points", v?: Record<string, string | number>) => string, tier: { name: string } | null, points: number, withPhone?: string): string {
  const parts: string[] = [];
  if (withPhone) parts.push(withPhone);
  if (tier) parts.push(t("tierLine", { tier: tier.name }));
  parts.push(`${fmtNum(points)} ${t("points")}`);
  return parts.join(" · ");
}

// ───────── "เปิดล่าสุด" เก็บในเครื่อง (ต่อ บัญชีผู้ใช้+ร้าน+ระบบสมาชิก · เฉพาะรหัสสมาชิก) ─────────
const RECENT_MAX = 8;
/** แยกต่อ บัญชีผู้ใช้ + ร้าน + ระบบสมาชิก (SecureStore รับเฉพาะ a-z A-Z 0-9 . - _) */
export const recentScope = (userId: string | null | undefined, tenantId: string | null, systemId: string): string => `${userId ?? "-"}_${tenantId ?? "-"}_${systemId}`.replace(/[^\w.-]/g, "_");
const rkey = (scope: string) => `lekha_member_recent_${scope}`;
async function kvGet(k: string): Promise<string | null> {
  try {
    return Platform.OS === "web" ? (typeof localStorage === "undefined" ? null : localStorage.getItem(k)) : await SecureStore.getItemAsync(k);
  } catch {
    return null;
  }
}
async function kvSet(k: string, v: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(k, v);
    } else await SecureStore.setItemAsync(k, v);
  } catch {
    /* เก็บไม่ได้ = ไม่มีรายการล่าสุด ไม่กระทบงาน */
  }
}
export async function loadRecent(scope: string): Promise<string[]> {
  try {
    const v = JSON.parse((await kvGet(rkey(scope))) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
const KEY_INDEX = "lekha_member_local_keys"; // รายการคีย์ที่จอสมาชิกเขียนไว้ (SecureStore เรียกดูรายชื่อคีย์ไม่ได้) — ไว้ล้างตอนออกจากระบบ
async function remember(k: string): Promise<void> {
  try {
    const cur = JSON.parse((await kvGet(KEY_INDEX)) ?? "[]") as unknown;
    const list = Array.isArray(cur) ? cur.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(k)) await kvSet(KEY_INDEX, JSON.stringify([...list, k]));
  } catch {
    /* ไม่กระทบงาน */
  }
}
export async function pushRecent(scope: string, id: string): Promise<void> {
  const cur = await loadRecent(scope);
  await kvSet(rkey(scope), JSON.stringify([id, ...cur.filter((x) => x !== id)].slice(0, RECENT_MAX)));
  await remember(rkey(scope));
}
/** ล้างของจอสมาชิกที่เก็บในเครื่อง (เปิดล่าสุด · สาขาล่าสุด) — ให้จุดออกจากระบบของแอปเรียก (ดู REQUESTS) · คีย์แยกต่อบัญชีอยู่แล้ว จึงไม่ปนข้ามบัญชีแม้ยังไม่เรียก */
export async function clearMemberLocal(): Promise<void> {
  try {
    const cur = JSON.parse((await kvGet(KEY_INDEX)) ?? "[]") as unknown;
    for (const k of Array.isArray(cur) ? cur : []) if (typeof k === "string") await kvSet(k, "");
    await kvSet(KEY_INDEX, "[]");
  } catch {
    /* ไม่กระทบงาน */
  }
}

// ───────── ระบบสมาชิกของร้าน ─────────
export type SysState = { systemId: string | null; loading: boolean; error: unknown };
/** `sys` จากพารามิเตอร์ของจอ · ไม่มี = หาเองจากทะเบียนระบบของร้าน */
export function useMemberSystem(sys?: string): SysState & { reload: () => void } {
  const { activeTenantId } = useAuth();
  const [st, setSt] = useState<SysState>({ systemId: sys || null, loading: !sys, error: null });
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (sys) {
      setSt({ systemId: sys, loading: false, error: null });
      return;
    }
    const my = ++seq.current;
    setSt((s) => ({ ...s, loading: true, error: null }));
    try {
      const id = await memberSystemId();
      if (my === seq.current) setSt({ systemId: id, loading: false, error: null });
    } catch (e) {
      if (my === seq.current) setSt({ systemId: null, loading: false, error: e });
    }
  }, [sys]);
  useEffect(() => {
    void load();
  }, [load, activeTenantId]);
  return { ...st, reload: () => void load() };
}

/** เปิดหน้าเว็บของระบบสมาชิกในแอป (WebView หน้าระบบ) — รอ useOpenAsWeb ของฐาน (ดู REQUESTS) */
export function useOpenWeb(systemId: string | null) {
  const router = useRouter();
  return useCallback(
    (sub = "") => {
      if (!systemId) return;
      router.navigate({ pathname: "/", params: { open: `/app/sys/${systemId}/member${sub}`, t: String(Date.now()) } });
    },
    [router, systemId],
  );
}

// ───────── สาขาที่ทำรายการได้ (units.mine) + จำสาขาล่าสุดต่อ บัญชี+ร้าน+ระบบ ─────────
export type UnitPick = {
  items: Unit[];
  /** สาขาที่เลือก (ค่าที่จะส่ง) · null = ไม่ส่ง (โหลดไม่ได้ หรือไม่มีสาขา) */
  unitId: string | null;
  setUnit: (id: string) => void;
  /** แสดงตัวเลือกเมื่อมีมากกว่า 1 สาขา (สาขาเดียว = ส่งให้เองโดยไม่ถาม) */
  show: boolean;
  /** ต้องเลือก (ถูกจำกัดสาขา + หลายสาขา) */
  scoped: boolean;
  loaded: boolean;
  reload: () => void;
};
export function useUnits(systemId: string | null): UnitPick {
  const { activeTenantId, user } = useAuth();
  const [st, setSt] = useState<{ items: Unit[]; scoped: boolean; loaded: boolean }>({ items: [], scoped: false, loaded: false });
  const [pick, setPick] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = systemId ? `lekha_member_unit_${recentScope(user?.id, activeTenantId, systemId)}` : "";
  useEffect(() => {
    if (!systemId) return;
    let live = true;
    void (async () => {
      try {
        const [u, last] = await Promise.all([memberApi.units(systemId), kvGet(key)]);
        if (!live) return;
        setSt({ items: u.items, scoped: u.scoped, loaded: true });
        setPick(u.items.find((x) => x.id === last)?.id ?? u.items[0]?.id ?? null);
      } catch {
        if (live) setSt({ items: [], scoped: false, loaded: true }); // ถามสาขาไม่ได้ = ไม่ส่ง (ถ้าเซิร์ฟเวอร์ 422 ค่อยเรียกใหม่)
      }
    })();
    return () => {
      live = false;
    };
  }, [systemId, key, nonce]);
  const setUnit = useCallback(
    (id: string) => {
      setPick(id);
      if (key) void kvSet(key, id).then(() => remember(key));
    },
    [key],
  );
  return { items: st.items, unitId: pick, setUnit, show: st.items.length > 1, scoped: st.scoped, loaded: st.loaded, reload: () => setNonce((n) => n + 1) };
}

/** กติกาแต้มจากตัวเลขของคำตอบ quote-earn (ไม่ตัดข้อความ): บาทต่อ 1 แต้ม (null = บอกไม่ได้แน่) + แต้มเพิ่มจากระดับสมาชิก
 *  base.points ปัดเศษลง ⇒ สตางค์/แต้ม ต้องอยู่ในช่วง (base.satang/(points+1), base.satang/points] · เลือกค่าที่เป็นบาทเต็มถ้ามีค่าเดียว */
export function earnRule(q: Quote): { bahtPerPoint: number | null; tierPoints: number } {
  const { satang, points } = q.base;
  let bahtPerPoint: number | null = null;
  if (points > 0 && satang > 0) {
    const lo = satang / (points + 1);
    const hi = satang / points;
    const all: number[] = [];
    for (let n = Math.floor(lo) + 1; n <= Math.floor(hi) && all.length < 400; n++) all.push(n);
    const whole = all.filter((n) => n % 100 === 0);
    const pick = whole.length === 1 ? whole[0] : all.length === 1 ? all[0] : undefined;
    bahtPerPoint = pick ? pick / 100 : null;
  }
  const tierPoints = q.breakdown.filter((b) => b.kind === "TIER_MULTIPLIER").reduce((s, b) => s + b.points, 0);
  return { bahtPerPoint, tierPoints };
}
export const fmtRate = (n: number): string => (Number.isInteger(n) ? fmtNum(n) : String(Number(n.toFixed(2))));
/** รหัสวันที่เวลาไทย YYYY-MM-DD */
export const bkkDay = (): string => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
