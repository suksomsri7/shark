// ─────────────────────────────────────────────────────────────
// trips/onboarding-labels.ts — มติรอบ 8 V11 (T1.9b): ป้ายไทยของค่าตั้งที่จอตัวช่วยใช้ ส่งมากับ VM / ผลของบริการ
//   จอ client ไม่ import ทะเบียนค่าตั้ง (getDef · defs) อีก — บริการอ่านทะเบียนแล้วส่งเฉพาะป้ายที่จอต้องใช้
// 🔴 pure: import type เท่านั้น · ไม่มี side effect · ไม่แตะฐาน
// ─────────────────────────────────────────────────────────────
import type { SettingDef } from "@/lib/core/settings/types";

/** ป้ายของคีย์ค่าตั้ง: ชื่อ · ป้าย enum · ป้ายช่องของตาราง (เช่น trips.pax.fields) · ป้ายตัวเลือกของรายการ (เช่น customerLocales) */
export type SetupLabels = { label: string; enums: Record<string, string>; fields: Record<string, string>; options: Record<string, string> };

export function setupLabelsOf(def: SettingDef | undefined): SetupLabels | null {
  if (!def) return null;
  const fields = Object.fromEntries(Object.entries(def.tableTh?.fields ?? {}).map(([k, c]) => [k, c.labelTh]));
  return { label: def.labelTh, enums: def.enumLabelsTh ?? {}, fields, options: def.tableTh?.item?.options ?? {} };
}

/** คีย์ → ป้าย (คีย์ที่ไม่มีในทะเบียนข้าม · จอถอยไปแสดงคีย์) */
export function setupLabelMapOf(keys: readonly string[], get: (key: string) => SettingDef | undefined): Record<string, SetupLabels> {
  const out: Record<string, SetupLabels> = {};
  for (const k of keys) {
    const l = setupLabelsOf(get(k));
    if (l) out[k] = l;
  }
  return out;
}
