"use server";

// assistant-daily-actions.ts — ACC T7.5 การ์ด "งานวันนี้ของเลขา" บนหน้าหลักบัญชี
//   โหลดเองหลังหน้าเปิด (คำขอของตัวเอง · ไม่เพิ่มงบคำสั่งของหน้าหลัก) · อ่านอย่างเดียว
import { loadAccountSystem } from "./guard";
import { dailyDigest, type DailyDigest } from "./assistant-daily";

export async function loadDailyDigestAction(systemId: string): Promise<{ ok: true; digest: DailyDigest } | { ok: false; reason: string }> {
  try {
    const { tenantId } = await loadAccountSystem(String(systemId ?? ""), { can: "account.report.view" });
    const digest = await dailyDigest({ tenantId, systemId }, { base: `/app/sys/${systemId}/account` });
    return { ok: true, digest };
  } catch {
    return { ok: false, reason: "โหลดสรุปงานวันนี้ไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
}
