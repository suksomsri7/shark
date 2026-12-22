"use server";

// Server actions ตั้งค่า API key ฝั่งร้าน (WO-0061)
// tenantId ดึงจาก session (requireTenant) เท่านั้น — ห้ามรับจาก client
// ตรวจสิทธิ์ด้วย evaluate (module "api" · action api.key.create / api.key.revoke) — ไม่ผ่าน = ข้อความไทย ไม่ throw (รอบแก้ MCP A2)

import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/core/context";
import { assertCan } from "@/lib/core/rbac";
import { createApiKey, revokeApiKey } from "@/lib/api-keys/service";

const SETTINGS_PATH = "/app/settings/api";

type Auth = Awaited<ReturnType<typeof requireTenant>>;
/** ผู้ใช้นี้มีสิทธิ์ของโมดูล api ไหม (OWNER/MANAGER ผ่าน · STAFF ต้องมีสิทธิ์ตรง) — ด่าน assertCan เดิม แต่ไม่ปล่อยให้ throw ถึงหน้า
 *  รอบแก้ MCP (A2) ▸ เดิม ForbiddenError หลุดออกไป ⇒ พนักงานที่ไม่มีสิทธิ์กดแล้วได้หน้าพัง · ตอนนี้ทุก action ตอบข้อความไทย */
function apiKeyCan(auth: Auth, action: "api.key.create" | "api.key.revoke"): boolean {
  try {
    assertCan(
      {
        role: auth.active.role,
        unitAccess: auth.active.unitAccess as string[],
        permissions: auth.active.permissions as Record<string, unknown>,
      },
      { module: "api", action },
    );
    return true;
  } catch {
    return false;
  }
}
const NO_PERMISSION = "บัญชีนี้ไม่มีสิทธิ์จัดการคีย์ API ของร้าน — ขอให้เจ้าของร้านทำให้ หรือเปิดสิทธิ์ให้ก่อน";

export type CreateKeyState =
  | { status: "idle" }
  | { status: "ok"; rawKey: string; name: string }
  | { status: "error"; message: string };

// สร้างคีย์ใหม่ — คืน rawKey เพื่อให้ UI โชว์ครั้งเดียว (หลังจากนี้ดูไม่ได้อีก)
export async function createKeyAction(
  _prev: CreateKeyState,
  formData: FormData,
): Promise<CreateKeyState> {
  const auth = await requireTenant();
  if (!(apiKeyCan(auth, "api.key.create"))) return { status: "error", message: NO_PERMISSION };
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { status: "error", message: "กรุณาตั้งชื่อคีย์ให้จำง่าย เช่น ระบบบัญชี" };
  try {
    const { rawKey } = await createApiKey({ tenantId: auth.active.tenantId }, name);
    revalidatePath(SETTINGS_PATH);
    return { status: "ok", rawKey, name };
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : "สร้างคีย์ไม่สำเร็จ" };
  }
}

// เพิกถอนคีย์ (ผ่าน ConfirmDialog)
export async function revokeKeyAction(formData: FormData): Promise<void> {
  const auth = await requireTenant();
  if (!(apiKeyCan(auth, "api.key.revoke"))) return; // ปุ่มนี้ไม่แสดงให้คนที่ไม่มีสิทธิ์ (page.tsx) — ยิงตรงมา = ไม่ทำอะไร ไม่ทำให้หน้าพัง
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await revokeApiKey({ tenantId: auth.active.tenantId }, id);
  revalidatePath(SETTINGS_PATH);
}

// Leka MCP (19 ธ.ค.) ▸ เปิด/ปิดการใช้คีย์นี้กับผู้ช่วย AI ภายนอกทาง MCP (`ApiKey.mcpEnabledAt`) — ปลายทางกลาง /api/v1/mcp (และ /api/v1/account/mcp ของคีย์บัญชี)
//   ด่านเดียวกับการออกคีย์ (`api.key.create` · แบบ setKeyMcpAction ของหน้าการเชื่อมต่อบัญชี) · tenant จาก session เท่านั้น · คีย์ที่เพิกถอนแล้ว = ไม่แก้
//   รอบแก้ MCP (A2) ▸ ไม่มีสิทธิ์ / คีย์ของร้านอื่น / คีย์ที่เพิกถอนแล้ว = { ok:false, message } (ไม่ throw)
const ACCOUNT_KEY_ELSEWHERE = "คีย์นี้เป็นของระบบบัญชี — เปิด/ปิด MCP ที่หน้า การเชื่อมต่อ ของระบบบัญชี";
export type McpToggleResult = { ok: true } | { ok: false; message: string };
export async function setKeyMcpGeneralAction(fd: FormData): Promise<McpToggleResult> {
  const auth = await requireTenant();
  if (!(apiKeyCan(auth, "api.key.create"))) return { ok: false, message: NO_PERMISSION };
  const id = String(fd.get("id") ?? "");
  const on = String(fd.get("enabled") ?? "") === "1";
  if (!id) return { ok: false, message: "ไม่รู้ว่าจะตั้งค่าคีย์ไหน" };
  const tenantId = auth.active.tenantId;
  // คีย์ของระบบบัญชี: สวิตช์เดียวกับหน้า "การเชื่อมต่อ" ของระบบบัญชี ซึ่งต้องมีสิทธิ์ตั้งค่าบัญชีด้วย ⇒ ให้เปิด/ปิดที่หน้านั้นที่เดียว (ไม่ให้ด่านที่นี่อ่อนกว่า)
  const { accountManagedKey } = await import("@/lib/modules/account/connections");
  if (await accountManagedKey(tenantId, id)) return { ok: false, message: ACCOUNT_KEY_ELSEWHERE };
  const { tenantDb } = await import("@/lib/core/db");
  const res = await tenantDb({ tenantId }).apiKey.updateMany({ where: { id, revokedAt: null }, data: { mcpEnabledAt: on ? new Date() : null } });
  if (res.count !== 1) return { ok: false, message: "ไม่พบคีย์นี้ หรือคีย์ถูกเพิกถอนแล้ว" };
  const { writeAudit } = await import("@/lib/core/audit");
  await writeAudit({ tenantId, actorId: auth.user.id, action: "api.key.mcp", targetType: "ApiKey", targetId: id, after: { mcpEnabled: on } });
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}

// Leka MCP phase 2 (20 ธ.ค.) ▸ ตัดการเชื่อมของแอปที่เชื่อมด้วย OAuth (Claude ฯลฯ) — การเชื่อม + โทเคนทุกใบใช้ไม่ได้ทันที
//   ด่าน: ของตัวเองเสมอ · เจ้าของร้าน (OWNER) ตัดของทุกคนในร้านได้ (ตรวจใน revokeConnection) · ร้านจาก session เท่านั้น
//   ไม่ต้องมีสิทธิ์ api.key.* — การเชื่อมเป็นของคนนั้นเอง (เหมือนออกจากระบบอุปกรณ์ของตัวเอง)
export async function revokeConnectionAction(fd: FormData): Promise<void> {
  const auth = await requireTenant();
  const id = String(fd.get("id") ?? "");
  if (!id) return;
  const { revokeConnection } = await import("@/lib/oauth/grants");
  await revokeConnection(auth.active.tenantId, id, { userId: auth.user.id, role: auth.active.role });
  revalidatePath(SETTINGS_PATH);
}
