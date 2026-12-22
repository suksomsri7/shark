"use server";

// /oauth/connections — ตัดการเชื่อมของแอปที่เชื่อมด้วย OAuth จากเบราว์เซอร์ทั่วไป (รอบแก้ 20 ธ.ค. · A15)
//   ด่านเดียวกับหน้า ตั้งค่า › API (revokeConnection: ของตัวเองเสมอ · OWNER ตัดของทุกคนในร้าน) · ร้านต้องเป็นสมาชิกภาพของ session (ไม่เชื่อค่าในฟอร์ม)
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/core/context";
import { revokeConnection } from "@/lib/oauth/grants";
import { CONNECTIONS_PATH } from "@/lib/oauth/return-to";

export async function revokeMyConnectionAction(fd: FormData): Promise<void> {
  const auth = await requireAuth();
  const id = String(fd.get("id") ?? "");
  const tenantId = String(fd.get("tenantId") ?? "");
  const m = auth.memberships.find((x) => x.tenantId === tenantId);
  if (!id || !m) return;
  await revokeConnection(tenantId, id, { userId: auth.user.id, role: m.role });
  revalidatePath(CONNECTIONS_PATH);
}
