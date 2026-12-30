// ตัวช่วยของจอสมาชิก: จัดรูปตัวเลข/วันที่ (ไม่พึ่ง Intl) · ที่เก็บ "เปิดล่าสุด" · หาระบบสมาชิก · เปิดแบบเว็บ
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/src/lib/auth-context";
import { useLang, type Lang } from "@/src/i18n";
import { pinBind, earnDeniedVersion, earnKey, isEarnDenied, markEarnDenied, memberApi, memberSystemId, subscribeEarnDenied, type Quote, type Unit } from "./api";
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

/** เงินที่ต้องเห็นเศษสตางค์ (ยอดบัตรของขวัญ · ยอดรับเงิน) */
export const fmtMoney = (satang: number): string => (satang % 100 === 0 ? fmtBaht(satang) : `฿${fmtNum(Math.floor(satang / 100))}.${String(satang % 100).padStart(2, "0")}`);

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
/** วันหมดอายุ: "31 ธ.ค." · คนละปีกับวันนี้ = ใส่ปี (ไทย พ.ศ. · อังกฤษ ค.ศ.) */
export function dayText(iso: string | null | undefined, lang: Lang): string {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(t)) return "";
  const d = bkk(t);
  const y = d.getUTCFullYear();
  const yr = y === bkk(Date.now()).getUTCFullYear() ? "" : lang === "en" ? `, ${y}` : ` ${y + 543}`;
  return lang === "en" ? `${EN_M[d.getUTCMonth()]} ${d.getUTCDate()}${yr}` : `${d.getUTCDate()} ${TH_M[d.getUTCMonth()]}${yr}`;
}
export const useDay = () => {
  const lang = useLang();
  return useCallback((iso: string | null | undefined) => dayText(iso, lang), [lang]);
};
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

/** แผ่นนี้ยังไม่ถูกถอดไหม — แผงของแท็บเล็ตถูกสร้างใหม่เมื่อสลับร้าน: คำตอบที่มาถึงแผ่นที่ถูกถอดแล้วไม่มีใครเห็น ห้ามใช้ล้างรายการที่ตรึง (เปิดแผ่นใหม่ = "ตรวจอีกครั้ง" รหัสเดิม) */
export function useAlive(): { current: boolean } {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  return alive;
}

// ───────── ระบบสมาชิกของร้าน ─────────
export type SysState = { systemId: string | null; loading: boolean; error: unknown };
/** `sys` จากพารามิเตอร์ของจอ · ไม่มี = หาเองจากทะเบียนระบบของร้าน */
export function useMemberSystem(sys?: string): SysState & { reload: () => void } {
  const { activeTenantId, user } = useAuth();
  pinBind(user?.id, activeTenantId); // รายการตรึงแยกกล่องตามผู้ใช้+ร้าน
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

// ───────── สาขาที่ทำรายการได้ (units.mine) + จำสาขาล่าสุดต่อ บัญชี+ร้าน+ระบบ ─────────
export type UnitPick = {
  items: Unit[];
  /** สาขาที่เลือก (ค่าที่จะส่ง) · null = ยังไม่เลือก (หลายสาขาและไม่เคยเลือกบนเครื่องนี้) หรือไม่มีสาขา */
  unitId: string | null;
  setUnit: (id: string) => void;
  /** แสดงตัวเลือกเมื่อมีมากกว่า 1 สาขา (สาขาเดียว = ส่งให้เองโดยไม่ถาม) */
  show: boolean;
  /** ต้องเลือก (ถูกจำกัดสาขา + หลายสาขา) */
  scoped: boolean;
  loaded: boolean;
  /** โหลดรายชื่อสาขาไม่ได้ — บอกในจอ + ลองใหม่ */
  failed: boolean;
  /** ต้องเลือกสาขาก่อนทำรายการ (หลายสาขาแต่ยังไม่มีชิปไหนถูกเลือก) */
  needPick: boolean;
  /** ปุ่มทำรายการใช้ไม่ได้: ยังโหลดไม่เสร็จ · โหลดไม่ได้ · ต้องเลือกสาขา */
  blocked: boolean;
  reload: () => void;
};
export function useUnits(systemId: string | null): UnitPick {
  const { activeTenantId, user } = useAuth();
  pinBind(user?.id, activeTenantId);
  const [st, setSt] = useState<{ items: Unit[]; scoped: boolean; loaded: boolean; failed: boolean }>({ items: [], scoped: false, loaded: false, failed: false });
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
        setSt({ items: u.items, scoped: u.scoped, loaded: true, failed: false });
        // สาขาเดียว = ส่งให้เอง · หลายสาขา = ใช้เฉพาะค่าที่เคยเลือกเองบนเครื่องนี้ (ห้ามเลือกสาขาแรกให้)
        setPick(u.items.length === 1 ? u.items[0]!.id : (u.items.find((x) => x.id === last)?.id ?? null));
      } catch {
        if (live) setSt({ items: [], scoped: false, loaded: true, failed: true });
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
  const show = st.items.length > 1;
  const needPick = show && !pick;
  return { items: st.items, unitId: pick, setUnit, show, scoped: st.scoped, loaded: st.loaded, failed: st.failed, needPick, blocked: !st.loaded || st.failed || needPick, reload: () => (setSt((x) => ({ ...x, loaded: false, failed: false })), setNonce((n) => n + 1)) };
}

/** ผู้ใช้นี้ให้แต้มได้ไหม — true จนกว่าจะเคยได้ 403 จากคำสั่งคิดแต้ม/ให้แต้ม (จำตลอด session ของแอป) */
export function useEarnAllowed(systemId: string | null): { allowed: boolean; deny: () => void } {
  const { activeTenantId, user } = useAuth();
  pinBind(user?.id, activeTenantId);
  const k = earnKey(activeTenantId, systemId ?? "-", user?.id);
  useSyncExternalStore(subscribeEarnDenied, earnDeniedVersion, earnDeniedVersion);
  return { allowed: !isEarnDenied(k), deny: useCallback(() => markEarnDenied(k), [k]) };
}

/** แต้มเพิ่มจากระดับสมาชิกในคำตอบ quote-earn (ข้อความกติกาใช้ `satangPerPoint` ของเซิร์ฟเวอร์ ไม่คำนวณย้อน) */
export const tierBonus = (q: Quote): number => q.breakdown.filter((b) => b.kind === "TIER_MULTIPLIER").reduce((s, b) => s + b.points, 0);
export const fmtRate = (n: number): string => (Number.isInteger(n) ? fmtNum(n) : String(Number(n.toFixed(2))));
/** รหัสวันที่เวลาไทย YYYY-MM-DD */
export const bkkDay = (): string => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
