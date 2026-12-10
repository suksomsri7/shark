"use client";
// TRIPS L1.2 b1 ▸ ชิ้นส่วนร่วมของผังเรือ (ใช้ต่อใน b2 ตัวสร้างผัง) — รูป VM ของหน้า · ผังส่งให้ saveDraft จาก VM (แถวเดิมถือ id + กุญแจ · OC-2) · ป้ายเวอร์ชัน · รหัสเตียงตามกุญแจ
//   🔴 pure/แสดงผลเท่านั้น · ไม่คิดกติกาผัง (validatePlan อยู่ที่บริการ) · b2: แก้แถวใน VM แล้วส่ง planPayloadOf(vm ที่แก้) + แถวใหม่ (tempId) ผ่าน saveDraftAction
import { useTranslations } from "next-intl";
import type { DeckPlanVM, PinnedDepartureDTO } from "@/lib/modules/trips";
import type { VerLabel, VerVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";

export type { DeckPlanVM, VerVM, VerLabel };
/** หน้าผังส่งให้จอ: VM ของเวอร์ชันที่เปิดดู + เวอร์ชันทั้งหมด + ข้อมูลเรือ (getVessel) */
export type DeckPlanPageVM = {
  vm: DeckPlanVM;
  versions: VerVM[];
  vessel: { id: string; code: string; name: unknown; status: string; updatedAt: string; maxGuests: number; licenceCapacity: number | null; photos: number; resourceId: string | null; stale: number };
  /** berthKey → "C8 เตียง 1" ของทุกเวอร์ชันที่เผยแพร่ (ใช้แสดงเตียงที่กระทบในกล่องเผยแพร่/เลิกใช้) */
  berthCodes: Record<string, { cabin: string; berth: string }>;
  /** ทริปที่ตรึงไว้ผังเดิม (getVessel · ถาวร) */
  pinned: PinnedDepartureDTO[];
  today: string;
  canEdit: boolean;
  canPublish: boolean;
};

/** ผังของ VM → อินพุต plan ของ saveDraft (แถวเดิมครบทุกช่อง · ไม่มีแถวใหม่) */
export function planPayloadOf(vm: Pick<DeckPlanVM, "decks" | "cabins" | "berths">) {
  return {
    decks: vm.decks.map((d) => ({ id: d.id, name: d.name, sortOrder: d.sortOrder, canvas: d.canvas, areas: d.areas, backgroundFileId: d.backgroundFileId })),
    cabins: vm.cabins.map((c) => ({ id: c.id, cabinKey: c.cabinKey, deckId: c.deckId, code: c.code, cabinTypeId: c.cabinTypeId, bedType: c.bedType, sellPerBerth: c.sellPerBerth, sortOrder: c.sortOrder, layout: c.layout })),
    berths: vm.berths.map((b) => ({ id: b.id, berthKey: b.berthKey, sortKey: b.sortKey, cabinId: b.cabinId, code: b.code, sortOrder: b.sortOrder, bedKind: b.bedKind, sellable: b.sellable })),
  };
}

/** ข้อความป้ายเวอร์ชัน (ภาพ 09b §3) */
export function useVerLabel() {
  const t = useTranslations("trips.vessels.plan");
  return (l: VerLabel) => t(l === "inUse" ? "lInUse" : l === "pending" ? "lPending" : l === "draft" ? "lDraft" : l === "retired" ? "lRetired" : "lPast");
}

/** "1–2" / "1 2 4" จากรหัสเตียงที่เรียงแล้ว */
export function codeRange(codes: readonly string[]): string {
  const xs = [...new Set(codes)];
  if (xs.length <= 1) return xs.join("");
  const nums = xs.map((c) => (/^\d+$/.test(c) ? Number(c) : NaN));
  if (nums.every((n) => !Number.isNaN(n))) {
    const s = [...nums].sort((a, b) => a - b);
    if (s[s.length - 1]! - s[0]! === s.length - 1) return `${s[0]}–${s[s.length - 1]}`;
  }
  return xs.join(" ");
}
