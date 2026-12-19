// ─────────────────────────────────────────────────────────────
// agency/media.ts — คลังสื่อการขายของเอเจนซี่ · RUN TRIPS A2.4a (ใบ ledger/trips-briefs/A2.4-current.md §2 ข้อ 12 · A2.4.md §2 · OQ280)
//   ฝั่งร้าน (ctx = ร้าน + ผู้ใช้จาก session): ตัวโหลดจอ · เพิ่ม (อัปโหลด) · แก้ชื่อ/คำบรรยาย/ซ่อน · เลื่อนลำดับ · ลบ
//   ฝั่งเอเจนซี่: agentMediaListOf (ผู้เรียก = agent-portal.ts portalMediaOf หลังประตูพอร์ทัล + ถังอ่าน)
// 🔴 สิทธิ์ร้าน: จัดการ = agency.media.manage · อ่าน = agency.media.manage | agency.account.view · ตรวจจากสมาชิกภาพสดทุกคำขอ
//    หน่วยของหน้าต้องเป็นหน่วย TRIPS ACTIVE ที่ผู้ใช้เข้าถึงได้ · สื่อของสินค้า = สินค้าของหน่วยนี้ · สื่อทั่วไป (ไม่ผูกสินค้า) แก้/ลบได้เฉพาะผู้ใช้ที่ไม่จำกัดหน่วย
//    รายการ/id ที่ไม่อยู่ในขอบเขตของหน้า ⇒ NOT_FOUND (ไม่บอกว่ามีจริง)
// 🔴 ไฟล์: ชนิดจากเนื้อไฟล์ (sniff + โครงสร้างรูป/ท้าย PDF) ไม่เชื่อชนิด/ชื่อที่ผู้ส่งประกาศ · jpeg png webp pdf ≤ 8 MB (ผู้คุมรับรอง) · ภาพด้านใด > 10,000 px / PDF มี /JavaScript /JS /OpenAction /Launch ⇒ INVALID_FILE
//    ชื่อไฟล์ของผู้ส่งไม่ถูกใช้/เก็บเลย (ที่เก็บตั้งชื่อสุ่ม t/<ร้าน>/attachment/<uuid>.<ext>) · FileKind ATTACHMENT สาธารณะ (สื่อสำหรับเผยแพร่ · Q7)
//    ≤ 200 รายการต่อร้าน (ล็อก advisory ต่อร้านใน tx) · อัปโหลดสำเร็จแต่บันทึกแถวล้ม ⇒ ลบไฟล์ทิ้ง
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น · audit ใน tx เดียวกับการเขียน · บริการไม่ throw (guarded)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { sniffedAttachmentType } from "@/lib/storage/sniff";
import { deleteFileAsset, isPrivateFileUrl, uploadFile, type DeleteDeps, type UploadDeps } from "@/lib/storage/service";
import { AGENCY_ID_RE, agencyFail, type AgencyFail } from "./accounts-core";
import { portalLogoTypeOf } from "./portal-core";
import { agencyTx, guarded, halt, parseIn, trips } from "./requests";

type Tx = Prisma.TransactionClient;
export type AgentMediaCtx = { tenantId: string; actorUserId: string };
export type AgentMediaOpts = { now?: Date; storage?: { put?: UploadDeps["put"]; del?: DeleteDeps["del"]; purge?: DeleteDeps["purge"] } };
/** ตัวฉีดที่เก็บของข้อสอบ (server action ไม่ส่ง ⇒ ที่เก็บจริง) */
const delDeps = (o: AgentMediaOpts): DeleteDeps | undefined => (o.storage?.del || o.storage?.purge ? { ...(o.storage.del ? { del: o.storage.del } : {}), ...(o.storage.purge ? { purge: o.storage.purge } : {}) } : undefined);
export type AgentMediaKind = "IMAGE" | "PDF";
export const AGENT_MEDIA_MAX_BYTES = 8 * 1024 * 1024;
export const AGENT_MEDIA_MAX_ROWS = 200;
export const AGENT_MEDIA_TYPES: ReadonlySet<string> = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
export const AGENT_MEDIA_TITLE_MAX = 120;
export const AGENT_MEDIA_CAPTION_MAX = 1000;

const ID = z.string().regex(AGENCY_ID_RE);
const CTX = z.strictObject({ tenantId: ID, actorUserId: ID });
// อักขระควบคุม/ทิศทางข้อความ (กันข้อความกลับด้าน/ซ่อน) — คำบรรยายยอมขึ้นบรรทัด (\n) เท่านั้น
const BAD_TITLE = /[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;
const BAD_CAPTION = /[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;
const title = (max: number, bad: RegExp) => z.string().max(max * 2).transform((s) => s.replace(/\r\n?/g, "\n").trim()).refine((s) => s.length <= max && !bad.test(s));
const TITLE = title(AGENT_MEDIA_TITLE_MAX, BAD_TITLE);
const CAPTION = title(AGENT_MEDIA_CAPTION_MAX, BAD_CAPTION);
const FILE = z.strictObject({ contentType: z.string().trim().min(1).max(100), data: z.instanceof(Uint8Array), name: z.string().max(255).optional() });
const ADD = z.strictObject({ unitId: ID, productId: ID.optional(), titleTh: TITLE.refine((s) => s.length > 0), titleEn: TITLE.optional(), captionTh: CAPTION.optional(), captionEn: CAPTION.optional(), file: FILE });
const UPDATE = z.strictObject({ unitId: ID, id: ID, titleTh: TITLE.refine((s) => s.length > 0).optional(), titleEn: TITLE.optional(), captionTh: CAPTION.optional(), captionEn: CAPTION.optional(), active: z.boolean().optional() });
const MOVE = z.strictObject({ unitId: ID, id: ID, dir: z.enum(["up", "down"]) });
const REMOVE = z.strictObject({ unitId: ID, id: ID });
const LOAD = z.strictObject({ unitId: ID });

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const textOf = (v: unknown, k: "th" | "en"): string => (isRec(v) && typeof v[k] === "string" ? (v[k] as string) : "");

// ═══════════════ ไฟล์ ═══════════════
/** ชนิดจริงของไฟล์สื่อ — sniff (ตระกูลเดียวกับที่ประกาศ) ∩ ชนิดที่รับ ∩ โครงสร้างจริง (รูป: หัวไฟล์ครบ · PDF: มี %%EOF ท้ายไฟล์) · null = ไม่รับ
 *  (ไฟล์ที่ชนิดถูกแต่อันตราย — มิติภาพเกิน/PDF มีสคริปต์ — ตัดสินแยกที่ agentMediaDangerOf) */
export function agentMediaTypeOf(data: Uint8Array, declared: string): string | null {
  const real = sniffedAttachmentType(data, declared);
  if (!real || !AGENT_MEDIA_TYPES.has(real)) return null;
  if (real === "application/pdf") {
    const tail = Buffer.from(data.subarray(Math.max(0, data.length - 2048))).toString("latin1");
    return tail.includes("%%EOF") ? real : null;
  }
  return portalLogoTypeOf(data) === real ? real : null;
}
export const AGENT_MEDIA_MAX_DIMENSION = 10_000;
/** มิติภาพจากหัวไฟล์ (PNG IHDR · JPEG SOFn · WebP VP8/VP8L/VP8X) — อ่านไม่ได้ ⇒ null */
export function agentMediaDimsOf(b: Uint8Array, type: string): { w: number; h: number } | null {
  const u16be = (i: number) => (b[i]! << 8) + b[i + 1]!;
  const u16le = (i: number) => b[i]! + (b[i + 1]! << 8);
  const u24le = (i: number) => b[i]! + (b[i + 1]! << 8) + (b[i + 2]! << 16);
  const u32be = (i: number) => (b[i]! << 24 >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
  if (type === "image/png") return b.length >= 24 ? { w: u32be(16), h: u32be(20) } : null;
  if (type === "image/jpeg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1]!;
      if (m === 0xff) { i++; continue; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd9)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: u16be(i + 5), w: u16be(i + 7) };
      if (m === 0xda) return null; // ถึงข้อมูลภาพก่อนเจอ SOF
      i += 2 + u16be(i + 2);
    }
    return null;
  }
  if (type === "image/webp" && b.length >= 30) {
    const chunk = String.fromCharCode(...b.slice(12, 16));
    if (chunk === "VP8X") return { w: u24le(24) + 1, h: u24le(27) + 1 };
    if (chunk === "VP8 ") return { w: u16le(26) & 0x3fff, h: u16le(28) & 0x3fff };
    if (chunk === "VP8L") { const v = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
  }
  return null;
}
const PDF_ACTIVE = ["/JavaScript", "/JS", "/OpenAction", "/Launch"];
/** ไฟล์ชนิดถูกแต่อันตรายแบบถูก ๆ: ภาพมิติอ่านไม่ได้/เป็น 0/ด้านใดเกิน 10,000 px · PDF ที่มีชื่อ /JavaScript /JS /OpenAction /Launch ในไฟล์ (ค้นตรงตัว — ชื่อที่เข้ารหัส #xx ไม่จับ · หนี้) ⇒ true */
export function agentMediaDangerOf(data: Uint8Array, type: string): boolean {
  if (type === "application/pdf") {
    const s = Buffer.from(data).toString("latin1");
    return PDF_ACTIVE.some((k) => s.includes(k));
  }
  const d = agentMediaDimsOf(data, type);
  return !d || d.w < 1 || d.h < 1 || d.w > AGENT_MEDIA_MAX_DIMENSION || d.h > AGENT_MEDIA_MAX_DIMENSION;
}
const kindOf = (contentType: string): AgentMediaKind => (contentType === "application/pdf" ? "PDF" : "IMAGE");

// ═══════════════ ด่านร้าน ═══════════════
type Gate = { tenantId: string; userId: string; unitId: string; unrestricted: boolean; canManage: boolean };
async function gateOf(ctx: unknown, unitId: string): Promise<Gate> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return halt("FORBIDDEN");
  const { tenantId, actorUserId } = c.data;
  const db = tenantDb({ tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return halt("FORBIDDEN");
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const can = (action: string) => evaluate(member, { module: "agency", action });
  const canManage = can("agency.media.manage");
  if (!canManage && !can("agency.account.view")) return halt("FORBIDDEN");
  const unrestricted = member.role === "OWNER" || member.unitAccess.includes("*");
  const u = await db.businessUnit.findFirst({ where: { id: unitId, tenantId, type: "TRIPS", status: "ACTIVE" }, select: { id: true } });
  if (!u || (!unrestricted && !member.unitAccess.includes(unitId))) return halt("NOT_FOUND");
  return { tenantId, userId: actorUserId, unitId, unrestricted, canManage };
}
const manageOrStop = (g: Gate): void => {
  if (!g.canManage) halt("FORBIDDEN");
};

type Row = { id: string; productId: string | null; fileId: string; title: unknown; sortOrder: number; active: boolean; createdAt: Date; productUnitId: string | null; productTitle: unknown; cdnUrl: string | null; contentType: string | null; bytes: number | null };
/** สื่อในขอบเขตของหน้า: ทั่วไป + ของสินค้าในหน่วยนี้ · เรียง sortOrder, createdAt, id */
async function rowsOf(db: ReturnType<typeof tenantDb> | Tx, tenantId: string, unitId: string): Promise<Row[]> {
  return db.$queryRaw<Row[]>`
    SELECT m."id", m."productId", m."fileId", m."title", m."sortOrder", m."active", m."createdAt",
           p."unitId" AS "productUnitId", p."title" AS "productTitle", f."cdnUrl", f."contentType", f."bytes"
      FROM "AgentMediaAsset" m
      LEFT JOIN "TripProduct" p ON p."id" = m."productId" AND p."tenantId" = m."tenantId"
      LEFT JOIN "FileAsset" f ON f."id" = m."fileId" AND f."tenantId" = m."tenantId"
     WHERE m."tenantId" = ${tenantId} AND (m."productId" IS NULL OR p."unitId" = ${unitId})
     ORDER BY m."sortOrder", m."createdAt", m."id"`;
}
/** แถวเดียวในขอบเขตของหน้า (ไม่อยู่ ⇒ NOT_FOUND) + ด่านสื่อทั่วไป (ผู้ใช้จำกัดหน่วยแก้ไม่ได้ ⇒ FORBIDDEN) */
async function rowIn(tx: Tx, g: Gate, id: string, write: boolean): Promise<Row> {
  const r = (await rowsOf(tx, g.tenantId, g.unitId)).find((x) => x.id === id);
  if (!r) return halt("NOT_FOUND");
  if (write && r.productId === null && !g.unrestricted) return halt("FORBIDDEN", "GENERAL_MEDIA_UNRESTRICTED_ONLY");
  return r;
}
const audit = (tx: Tx, g: Gate, action: string, targetId: string, after: Record<string, unknown>) =>
  tx.auditLog.create({ data: { tenantId: g.tenantId, actorType: "USER", actorId: g.userId, action, targetType: "AgentMediaAsset", targetId, after: after as Prisma.InputJsonValue } });
const lockTenant = (tx: Tx, tenantId: string) => tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${"agency:media:"}::text || ${tenantId}::text))) l`;

// ═══════════════ VM ของจอร้าน ═══════════════
export type AgentMediaItemVM = {
  id: string; title: { th: string; en: string }; caption: { th: string; en: string }; kind: AgentMediaKind; url: string | null; bytes: number;
  product: { id: string; title: { th: string; en: string } } | null; active: boolean; createdAt: string; canEdit: boolean;
};
export type AgentMediaVM = { canManage: boolean; unrestricted: boolean; items: AgentMediaItemVM[]; products: { id: string; title: { th: string; en: string } }[]; total: number; max: number; maxBytes: number };
const titleVM = (v: unknown) => ({ th: textOf(v, "th"), en: textOf(v, "en") });
const captionVM = (v: unknown) => ({ th: isRec(v) ? str(v.captionTh) : "", en: isRec(v) ? str(v.captionEn) : "" });
const urlOf = (r: { cdnUrl: string | null }): string | null => (r.cdnUrl && !isPrivateFileUrl(r.cdnUrl) ? r.cdnUrl : null);

export async function loadAgentMediaVM(ctx: AgentMediaCtx, input: { unitId: string }): Promise<{ ok: true; vm: AgentMediaVM } | AgencyFail> {
  return guarded("loadAgentMediaVM", ctx?.tenantId, async () => {
    const i = parseIn(LOAD, input);
    const g = await gateOf(ctx, i.unitId);
    const db = tenantDb({ tenantId: g.tenantId });
    const rows = await rowsOf(db, g.tenantId, g.unitId);
    const total = await db.agentMediaAsset.count({ where: { tenantId: g.tenantId } });
    // TripProduct = แกนหน่วย (tenantDb ไม่มี unitId ⇒ ใช้ SQL ดิบที่กรอง tenantId + unitId เอง)
    const prods = await db.$queryRaw<{ id: string; title: unknown }[]>`
      SELECT "id", "title" FROM "TripProduct" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" <> 'ARCHIVED' ORDER BY "id" LIMIT 500`;
    const items: AgentMediaItemVM[] = rows.map((r) => ({
      id: r.id, title: titleVM(r.title), caption: captionVM(r.title), kind: kindOf(r.contentType ?? ""), url: urlOf(r), bytes: Number(r.bytes ?? 0),
      product: r.productId ? { id: r.productId, title: titleVM(r.productTitle) } : null, active: r.active, createdAt: r.createdAt.toISOString(),
      canEdit: g.canManage && (r.productId !== null || g.unrestricted),
    }));
    return { ok: true as const, vm: { canManage: g.canManage, unrestricted: g.unrestricted, items, products: prods.map((p) => ({ id: p.id, title: titleVM(p.title) })), total, max: AGENT_MEDIA_MAX_ROWS, maxBytes: AGENT_MEDIA_MAX_BYTES } };
  });
}

// ═══════════════ เพิ่ม ═══════════════
export async function addAgentMedia(ctx: AgentMediaCtx, input: unknown, opts: AgentMediaOpts = {}): Promise<{ ok: true; id: string } | AgencyFail> {
  return guarded("addAgentMedia", ctx?.tenantId, async () => {
    const i = parseIn(ADD, input);
    const g = await gateOf(ctx, i.unitId);
    manageOrStop(g);
    if (i.productId === undefined && !g.unrestricted) return halt("FORBIDDEN", "GENERAL_MEDIA_UNRESTRICTED_ONLY");
    const data = i.file.data;
    if (data.length < 8 || data.length > AGENT_MEDIA_MAX_BYTES) return halt("VALIDATION", "MEDIA_SIZE");
    const real = agentMediaTypeOf(data, i.file.contentType);
    if (!real) return halt("VALIDATION", "MEDIA_TYPE");
    if (agentMediaDangerOf(data, real)) return halt("VALIDATION", "INVALID_FILE");
    const db = tenantDb({ tenantId: g.tenantId });
    if (i.productId !== undefined) {
      const p = await db.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripProduct" WHERE "id" = ${i.productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" <> 'ARCHIVED'`;
      if (!p.length) return halt("VALIDATION", "MEDIA_PRODUCT");
    }
    if ((await db.agentMediaAsset.count({ where: { tenantId: g.tenantId } })) >= AGENT_MEDIA_MAX_ROWS) return halt("VALIDATION", "MEDIA_LIMIT");
    const put = opts.storage?.put;
    const up = await uploadFile({ tenantId: g.tenantId }, { kind: "ATTACHMENT", filename: "agent-media", contentType: real, data, maxBytes: AGENT_MEDIA_MAX_BYTES }, put ? { put } : undefined);
    if (!up.ok) return halt("BUSY", "UPLOAD_FAILED");
    const titleJson = { th: i.titleTh, en: i.titleEn ?? "", ...(i.captionTh ? { captionTh: i.captionTh } : {}), ...(i.captionEn ? { captionEn: i.captionEn } : {}) };
    try {
      const id = await agencyTx(g.tenantId, async (tx) => {
        await lockTenant(tx, g.tenantId);
        const n = await tx.agentMediaAsset.count({ where: { tenantId: g.tenantId } });
        if (n >= AGENT_MEDIA_MAX_ROWS) return halt("VALIDATION", "MEDIA_LIMIT");
        const top = await tx.agentMediaAsset.aggregate({ where: { tenantId: g.tenantId }, _max: { sortOrder: true } });
        const row = await tx.agentMediaAsset.create({
          data: { tenantId: g.tenantId, productKind: i.productId ? "TRIP" : null, productId: i.productId ?? null, fileId: up.assetId, title: titleJson, sortOrder: (top._max.sortOrder ?? -1) + 1, active: true },
          select: { id: true },
        });
        await audit(tx, g, "agency.media.added", row.id, { unitId: g.unitId, productId: i.productId ?? null, contentType: real, bytes: data.length });
        return row.id;
      });
      return { ok: true as const, id };
    } catch (e) {
      // ลบไฟล์ที่อัปแล้วแต่บันทึกแถวไม่ได้ (แพ้เพดาน/ฐานล้ม) — ลบล้ม = WARN (ไฟล์กำพร้า · ไม่มีตัวกวาด = หนี้)
      try {
        const d = await deleteFileAsset({ tenantId: g.tenantId }, up.assetId, delDeps(opts));
        if (!d.ok) throw new Error("delete");
      } catch {
        await logOps("WARN", "agency.media", "ลบไฟล์สื่อการขายที่บันทึกไม่สำเร็จไม่ได้ (ไฟล์กำพร้า)", { tenantId: g.tenantId, detail: JSON.stringify({ fileAssetId: up.assetId }) }).catch(() => undefined);
      }
      throw e;
    }
  });
}

// ═══════════════ แก้ · ซ่อน ═══════════════
export async function updateAgentMedia(ctx: AgentMediaCtx, input: unknown): Promise<{ ok: true } | AgencyFail> {
  return guarded("updateAgentMedia", ctx?.tenantId, async () => {
    const i = parseIn(UPDATE, input);
    const g = await gateOf(ctx, i.unitId);
    manageOrStop(g);
    await agencyTx(g.tenantId, async (tx) => {
      const r = await rowIn(tx, g, i.id, true);
      const prev = isRec(r.title) ? r.title : {};
      const next: Record<string, unknown> = { th: str(prev.th), en: str(prev.en) };
      if (str(prev.captionTh)) next.captionTh = str(prev.captionTh);
      if (str(prev.captionEn)) next.captionEn = str(prev.captionEn);
      if (i.titleTh !== undefined) next.th = i.titleTh;
      if (i.titleEn !== undefined) next.en = i.titleEn;
      for (const [k, v] of [["captionTh", i.captionTh], ["captionEn", i.captionEn]] as const) if (v !== undefined) { if (v) next[k] = v; else delete next[k]; }
      await tx.agentMediaAsset.updateMany({ where: { id: r.id, tenantId: g.tenantId }, data: { title: next as Prisma.InputJsonValue, ...(i.active !== undefined ? { active: i.active } : {}) } });
      await audit(tx, g, "agency.media.updated", r.id, { unitId: g.unitId, ...(i.active !== undefined ? { active: i.active } : {}), fields: Object.keys(i).filter((k) => !["unitId", "id"].includes(k)) });
    });
    return { ok: true as const };
  });
}

// ═══════════════ เลื่อนลำดับ ═══════════════
/**
 * สลับ sortOrder กับรายการข้างเคียงในรายการของหน้านี้ — เขียนแค่สองแถว (ร้านหลายหน่วยไม่ชนลำดับกัน) · ขอบบน/ล่าง = ไม่เปลี่ยน (ok)
 * ผู้ใช้จำกัดหน่วย: แถวที่เลื่อนและแถวข้างเคียงต้องเป็นสื่อของสินค้า (ข้างเคียงเป็นสื่อทั่วไป ⇒ FORBIDDEN · ไม่ข้ามไปแถวถัดไป — ผู้ดูแลทุกหน่วยจัดลำดับรอบสื่อทั่วไปเอง)
 * รายการของหน้ามีแค่ สื่อทั่วไป + สื่อสินค้าในหน่วยนี้ ⇒ ข้างเคียงไม่มีทางเป็นสื่อของหน่วยอื่น
 */
export async function moveAgentMedia(ctx: AgentMediaCtx, input: unknown): Promise<{ ok: true } | AgencyFail> {
  return guarded("moveAgentMedia", ctx?.tenantId, async () => {
    const i = parseIn(MOVE, input);
    const g = await gateOf(ctx, i.unitId);
    manageOrStop(g);
    await agencyTx(g.tenantId, async (tx) => {
      await lockTenant(tx, g.tenantId);
      await rowIn(tx, g, i.id, true);
      const rows = await rowsOf(tx, g.tenantId, g.unitId);
      const k = rows.findIndex((r) => r.id === i.id);
      const j = i.dir === "up" ? k - 1 : k + 1;
      if (j < 0 || j >= rows.length) return;
      const a = rows[k]!, b = rows[j]!;
      if (b.productId === null && !g.unrestricted) return halt("FORBIDDEN", "GENERAL_MEDIA_UNRESTRICTED_ONLY");
      // ค่าเท่ากัน (ลำดับตัดสินด้วย createdAt/id) ⇒ ดันแถวที่ต้องอยู่หลังไป +1 (ไม่ติดลบ · CHECK sortOrder ≥ 0)
      const [sa, sb] = a.sortOrder !== b.sortOrder ? [b.sortOrder, a.sortOrder] : i.dir === "down" ? [a.sortOrder + 1, a.sortOrder] : [a.sortOrder, a.sortOrder + 1];
      await tx.agentMediaAsset.updateMany({ where: { id: a.id, tenantId: g.tenantId }, data: { sortOrder: sa } });
      await tx.agentMediaAsset.updateMany({ where: { id: b.id, tenantId: g.tenantId }, data: { sortOrder: sb } });
      await audit(tx, g, "agency.media.moved", i.id, { unitId: g.unitId, dir: i.dir });
    });
    return { ok: true as const };
  });
}

// ═══════════════ ลบ ═══════════════
/** ลบแถว (tx + audit) แล้วลบไฟล์ทั้งสองซีก (deleteFileAsset) · ลบไฟล์ล้ม = WARN (แถวหายแล้ว · ไม่มีใครอ้างไฟล์) */
export async function removeAgentMedia(ctx: AgentMediaCtx, input: unknown, opts: AgentMediaOpts = {}): Promise<{ ok: true } | AgencyFail> {
  return guarded("removeAgentMedia", ctx?.tenantId, async () => {
    const i = parseIn(REMOVE, input);
    const g = await gateOf(ctx, i.unitId);
    manageOrStop(g);
    const fileId = await agencyTx(g.tenantId, async (tx) => {
      const r = await rowIn(tx, g, i.id, true);
      await tx.agentMediaAsset.deleteMany({ where: { id: r.id, tenantId: g.tenantId } });
      await audit(tx, g, "agency.media.removed", r.id, { unitId: g.unitId, productId: r.productId });
      return r.fileId;
    });
    try {
      const d = await deleteFileAsset({ tenantId: g.tenantId }, fileId, delDeps(opts));
      if (!d.ok) throw new Error("delete");
    } catch {
      await logOps("WARN", "agency.media", "ลบไฟล์สื่อการขายไม่สำเร็จ", { tenantId: g.tenantId, detail: JSON.stringify({ fileAssetId: fileId }) }).catch(() => undefined);
    }
    return { ok: true as const };
  });
}

// ═══════════════ ฝั่งเอเจนซี่ ═══════════════
export type AgentMediaItem = { id: string; title: { th: string; en: string }; caption: { th: string; en: string }; kind: AgentMediaKind; url: string; bytes: number; product: { id: string; title: { th: string; en: string } } | null };
/**
 * สื่อที่บัญชีเห็น (ผู้เรียกผ่านประตู + ถังแล้ว): active · ไฟล์สาธารณะของร้านนี้ · ทั่วไป หรือสินค้า ACTIVE ที่บัญชีขายได้
 * (ชุดเดียวกับแค็ตตาล็อกพอร์ทัล: หน่วย TRIPS ACTIVE · ไม่ใช่ Liveaboard · THB · agentAccountAdmits) · productId = กรองสินค้าเดียว (สินค้าที่มองไม่เห็น ⇒ รายการว่าง)
 */
export async function agentMediaListOf(a: { tenantId: string; status: string; unitIds: readonly string[] }, productId: string | null): Promise<{ items: AgentMediaItem[]; products: { id: string; title: { th: string; en: string } }[] }> {
  const rows = await tenantDb({ tenantId: a.tenantId }).$queryRaw<(Row & { productStatus: string | null; productType: string | null; currency: string | null; unitOk: boolean | null })[]>`
    SELECT m."id", m."productId", m."fileId", m."title", m."sortOrder", m."active", m."createdAt",
           p."unitId" AS "productUnitId", p."title" AS "productTitle", p."status" AS "productStatus", p."productType" AS "productType", p."currency" AS "currency",
           (u."id" IS NOT NULL) AS "unitOk", f."cdnUrl", f."contentType", f."bytes"
      FROM "AgentMediaAsset" m
      JOIN "FileAsset" f ON f."id" = m."fileId" AND f."tenantId" = m."tenantId" AND f."kind" = 'ATTACHMENT'
      LEFT JOIN "TripProduct" p ON p."id" = m."productId" AND p."tenantId" = m."tenantId"
      LEFT JOIN "BusinessUnit" u ON u."id" = p."unitId" AND u."tenantId" = m."tenantId" AND u."type" = 'TRIPS' AND u."status" = 'ACTIVE'
     WHERE m."tenantId" = ${a.tenantId} AND m."active"
     ORDER BY m."sortOrder", m."createdAt", m."id"
     LIMIT ${AGENT_MEDIA_MAX_ROWS}`;
  const t = await trips();
  const sellable = (r: (typeof rows)[number]) =>
    r.productId !== null && r.productStatus === "ACTIVE" && r.productType !== "LIVEABOARD" && r.currency === "THB" && r.unitOk === true && r.productUnitId !== null && t.agentAccountAdmits({ status: a.status, unitIds: a.unitIds }, r.productUnitId);
  const seen = rows.filter((r) => (r.productId === null || sellable(r)) && urlOf(r) !== null && AGENT_MEDIA_TYPES.has(r.contentType ?? ""));
  const products = [...new Map(seen.filter((r) => r.productId !== null).map((r) => [r.productId as string, { id: r.productId as string, title: titleVM(r.productTitle) }])).values()];
  const items = seen
    .filter((r) => productId === null || r.productId === productId)
    .map((r) => ({ id: r.id, title: titleVM(r.title), caption: captionVM(r.title), kind: kindOf(r.contentType ?? ""), url: urlOf(r) as string, bytes: Number(r.bytes ?? 0), product: r.productId ? { id: r.productId, title: titleVM(r.productTitle) } : null }));
  return { items, products };
}
export { agencyFail as agentMediaFail };
