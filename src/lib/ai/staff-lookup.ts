// staff-lookup.ts — หาพนักงานจากคำที่ผู้ช่วย (รวม AI ภายนอก/คีย์ API) ส่งมา: รหัส · ชื่อ (บางส่วนได้) · อีเมลทั้งตัว
//
// 🔴 อีเมลบางส่วนต้องตอบเหมือน "ไม่มีคนนี้" ทุกกรณี — ไม่งั้นไล่เดาอีเมลพนักงานทีละท่อนได้จากว่าเจอหรือไม่เจอ
//    คนที่ตั้งชื่อเป็นอีเมลก็เช่นกัน: ชื่อแบบนั้นจับคู่ได้เฉพาะเมื่อตรงทั้งตัว
import { ciContains, ciEquals } from "@/lib/core/ci-equals";
import { prisma } from "@/lib/core/db";
import { looksLikeEmail, shownStaffName } from "@/lib/core/staff-name";

/** `name` = ชื่อที่แสดงได้ ("ผู้ใช้" เมื่อไม่มีชื่อ/ชื่อเป็นอีเมล) */
export type FoundStaff = { userId: string; name: string };

export async function findStaff(tenantId: string, want: string): Promise<FoundStaff[]> {
  const w = want.trim();
  if (!w) return [];
  const rows = await prisma.membership.findMany({
    where: { tenantId, OR: [{ userId: w }, { user: { name: ciContains(w) } }, { user: { email: ciEquals(w) } }] },
    orderBy: { createdAt: "asc" },
    select: { userId: true, user: { select: { name: true, email: true } } },
  });
  const same = (s: string | null) => (s ?? "").trim().toLowerCase() === w.toLowerCase();
  const byId = rows.find((r) => r.userId === w);
  return (byId ? [byId] : rows.filter((r) => same(r.user.email) || same(r.user.name) || !looksLikeEmail(r.user.name))).map((r) => ({ userId: r.userId, name: shownStaffName(r.user.name) }));
}
