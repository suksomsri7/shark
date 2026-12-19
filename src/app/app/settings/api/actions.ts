"use server";

// Server actions ตั้งค่า API key ฝั่งร้าน (WO-0061)
// tenantId ดึงจาก session (requireTenant) เท่านั้น — ห้ามรับจาก client
// ตรวจสิทธิ์ผ่าน assertCan (module "api" · action api.key.create / api.key.revoke)

import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/core/context";
import { assertCan } from "@/lib/core/rbac";
import { createApiKey, revokeApiKey } from "@/lib/api-keys/service";

const SETTINGS_PATH = "/app/settings/api";

function assertApiKeyCan(auth: Awaited<ReturnType<typeof requireTenant>>, action: string): void {
  assertCan(
    {
      role: auth.active.role,
      unitAccess: auth.active.unitAccess as string[],
      permissions: auth.active.permissions as Record<string, unknown>,
    },
    { module: "api", action },
  );
}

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
  assertApiKeyCan(auth, "api.key.create");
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
  assertApiKeyCan(auth, "api.key.revoke");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await revokeApiKey({ tenantId: auth.active.tenantId }, id);
  revalidatePath(SETTINGS_PATH);
}

// Leka MCP (19 ธ.ค.) ▸ เปิด/ปิดการใช้คีย์นี้กับผู้ช่วย AI ภายนอกทาง MCP (`ApiKey.mcpEnabledAt`) — ปลายทางกลาง /api/v1/mcp (และ /api/v1/account/mcp ของคีย์บัญชี)
//   ด่านเดียวกับการออกคีย์ (`api.key.create` · แบบ setKeyMcpAction ของหน้าการเชื่อมต่อบัญชี) · tenant จาก session เท่านั้น · คีย์ที่เพิกถอนแล้ว = ไม่แก้
export type McpToggleResult = { ok: true } | { ok: false; reason: string };
export async function setKeyMcpGeneralAction(fd: FormData): Promise<McpToggleResult> {
  const auth = await requireTenant();
  assertApiKeyCan(auth, "api.key.create");
  const id = String(fd.get("id") ?? "");
  const on = String(fd.get("enabled") ?? "") === "1";
  if (!id) return { ok: false, reason: "ไม่รู้ว่าจะตั้งค่าคีย์ไหน" };
  const tenantId = auth.active.tenantId;
  const { tenantDb } = await import("@/lib/core/db");
  const res = await tenantDb({ tenantId }).apiKey.updateMany({ where: { id, revokedAt: null }, data: { mcpEnabledAt: on ? new Date() : null } });
  if (res.count !== 1) return { ok: false, reason: "ไม่พบคีย์นี้ หรือคีย์ถูกเพิกถอนแล้ว" };
  const { writeAudit } = await import("@/lib/core/audit");
  await writeAudit({ tenantId, actorId: auth.user.id, action: "api.key.mcp", targetType: "ApiKey", targetId: id, after: { mcpEnabled: on } });
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}
