"use server";
// ─────────────────────────────────────────────────────────────
// agency/media-actions.ts — server action ของจอ "สื่อการขายสำหรับเอเจนซี่" ของร้าน (RUN TRIPS A2.4a · ใบ A2.4 §2)
// 🔴 ส่งออกเฉพาะ async function · ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า (requireUnit) — ไม่รับ tenantId/unitId/ผู้กระทำจากฟอร์ม
// 🔴 สิทธิ์/ขอบเขตตัดสินที่บริการ (agency/media.ts) จากสมาชิกภาพสดทุกครั้ง · ผลล้ม = { ok:false, code, reason? } ไม่ throw
// 🔴 Next อ่าน body ของ action ทั้งก้อนก่อนถึงโค้ดนี้ (เพดาน serverActions.bodySizeLimit 12mb ใน next.config) — ด่านขนาดตรงนี้แค่ปฏิเสธก่อนคัดลอกเป็น Uint8Array/ส่งบริการ
//    ชนิดจริงตัดสินจากเนื้อไฟล์ที่บริการ · ชื่อไฟล์ของผู้ส่งไม่ถูกส่งต่อ
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { AGENT_MEDIA_MAX_BYTES, addAgentMedia, moveAgentMedia, removeAgentMedia, updateAgentMedia } from "./media";

export type AgentMediaActionResult = { ok: true } | { ok: false; code: string; reason?: string };

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** ร้าน/ผู้ใช้/หน่วยจาก session + ด่านสิทธิ์ชั้นแรก agency.media.manage (บริการตรวจซ้ำจากสมาชิกภาพสดเสมอ) — ไม่มีสิทธิ์ ⇒ allowed false */
async function ctxOf(unitSlug: unknown) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  let allowed = true;
  try {
    assertCan(m, { module: "agency", action: "agency.media.manage" });
  } catch (err) {
    if (!(err instanceof ForbiddenError)) throw err;
    allowed = false;
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, allowed };
}
const FORBIDDEN: AgentMediaActionResult = { ok: false, code: "FORBIDDEN" };
const out = (r: { ok: true } | { ok: false; code: string; reason?: string }): AgentMediaActionResult => (r.ok ? { ok: true } : { ok: false, code: r.code, ...(r.reason ? { reason: r.reason } : {}) });
const text = (fd: FormData, k: string): string | undefined => {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
};

/** เพิ่มสื่อ — FormData: file · titleTh · titleEn? · captionTh? · captionEn? · productId? (ว่าง = สื่อทั่วไป) */
export async function addAgentMediaAction(unitSlug: string, fd: unknown): Promise<AgentMediaActionResult> {
  if (!(fd instanceof FormData)) return { ok: false, code: "VALIDATION", reason: "BAD_INPUT" };
  const { ctx, unitId, allowed } = await ctxOf(unitSlug);
  if (!allowed) return FORBIDDEN;
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "VALIDATION", reason: "MEDIA_FILE" };
  // body ทั้งก้อนอยู่ในหน่วยความจำแล้ว (Next) — ปฏิเสธก่อนคัดลอกซ้ำ · เพดานจริงของบริการ 8 MB
  if (file.size > AGENT_MEDIA_MAX_BYTES) return { ok: false, code: "VALIDATION", reason: "MEDIA_SIZE" };
  const data = new Uint8Array(await file.arrayBuffer());
  const contentType = typeof file.type === "string" && file.type ? file.type.slice(0, 100) : "application/octet-stream";
  const productId = text(fd, "productId");
  const opt = (k: string) => {
    const v = text(fd, k);
    return v !== undefined && v.trim() !== "" ? { [k]: v } : {};
  };
  const r = await addAgentMedia(ctx, {
    unitId,
    ...(productId ? { productId } : {}),
    titleTh: text(fd, "titleTh") ?? "",
    ...opt("titleEn"),
    ...opt("captionTh"),
    ...opt("captionEn"),
    file: { contentType, data },
  });
  return out(r);
}

/** แก้ชื่อ/คำบรรยาย/ซ่อน-แสดง — input: { id, titleTh?, titleEn?, captionTh?, captionEn?, active? } */
export async function updateAgentMediaAction(unitSlug: string, input: unknown): Promise<AgentMediaActionResult> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug);
  if (!allowed) return FORBIDDEN;
  const i = isRec(input) ? input : {};
  const pick: Record<string, unknown> = {};
  for (const k of ["id", "titleTh", "titleEn", "captionTh", "captionEn"]) if (typeof i[k] === "string") pick[k] = i[k];
  if (typeof i.active === "boolean") pick.active = i.active;
  return out(await updateAgentMedia(ctx, { ...pick, unitId }));
}

/** เลื่อนลำดับ — input: { id, dir: "up" | "down" } */
export async function moveAgentMediaAction(unitSlug: string, input: unknown): Promise<AgentMediaActionResult> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug);
  if (!allowed) return FORBIDDEN;
  const i = isRec(input) ? input : {};
  return out(await moveAgentMedia(ctx, { unitId, id: typeof i.id === "string" ? i.id : "", dir: i.dir }));
}

/** ลบ — input: { id } */
export async function removeAgentMediaAction(unitSlug: string, input: unknown): Promise<AgentMediaActionResult> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug);
  if (!allowed) return FORBIDDEN;
  const i = isRec(input) ? input : {};
  return out(await removeAgentMedia(ctx, { unitId, id: typeof i.id === "string" ? i.id : "" }));
}
