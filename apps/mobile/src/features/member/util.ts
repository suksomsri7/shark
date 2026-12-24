// ตัวช่วยของจอสมาชิก: จัดรูปตัวเลข/วันที่ (ไม่พึ่ง Intl) · ที่เก็บ "เปิดล่าสุด" · หาระบบสมาชิก · เปิดแบบเว็บ
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { useLang, type Lang } from "@/src/i18n";
import { memberSystemId } from "./api";
import { mbTranslate } from "./strings";

export const fmtNum = (n: number): string => String(Math.round(Number.isFinite(n) ? n : 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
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

// ───────── "เปิดล่าสุด" เก็บในเครื่อง (ต่อกิจการ · เฉพาะรหัสสมาชิก) ─────────
const RECENT_MAX = 8;
const rkey = (tenantId: string | null) => `lekha_member_recent_${tenantId ?? "-"}`;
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
export async function loadRecent(tenantId: string | null): Promise<string[]> {
  try {
    const v = JSON.parse((await kvGet(rkey(tenantId))) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
export async function pushRecent(tenantId: string | null, id: string): Promise<void> {
  const cur = await loadRecent(tenantId);
  await kvSet(rkey(tenantId), JSON.stringify([id, ...cur.filter((x) => x !== id)].slice(0, RECENT_MAX)));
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
