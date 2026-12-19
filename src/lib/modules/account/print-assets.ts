// ACC T6.6 (เลน 2) — รูปตราประทับ/ลายเซ็นของใบพิมพ์: อัปโหลด (PNG/JPEG ≤ 1 MB) · ชื่อ/ตำแหน่งผู้ลงนาม · ตั้งแม่แบบต่อชนิด/ต่อเอกสาร
//   skill common-consumer-contract-esign §ม.9 [V]: สแกนลายเซ็นเป็นลายมือชื่ออิเล็กทรอนิกส์ประเภท 1 ได้ · T-SIGN-01 แก้ไม่ได้หลังเซ็น
//     ⇒ รูปที่ใช้กับใบที่ออกแล้วถูกตรึงใน sellerSnapshot.images ตอนออก (seller-snapshot.ts) · เปลี่ยนรูปที่นี่มีผลกับใบใหม่เท่านั้น
//   storage ปิด (ไม่มี env ของที่เก็บไฟล์) ⇒ เก็บเป็น data URL ในค่าตั้ง (≤ 300 KB) — ไม่มีไฟล์หาย ไม่ต้องพึ่งบริการนอก
import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { storageEnabled, uploadFile } from "@/lib/storage/service";
import type { Prisma } from "@prisma/client";
import { freezeUnsnappedDocs, SNAPSHOT_SETTINGS_SELECT, snapshotSettingsFromRow } from "./seller-snapshot";
import { getDocSettings, saveDocSettings } from "./doc-settings";
import { isPrintLanguage, isPrintTemplate, type PrintLanguage, type PrintTemplate } from "./settings-schema";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

type Ctx = { tenantId: string; systemId: string };
const MAX_BYTES = 1_000_000;
const DATA_URL_MAX = 300_000;
const TYPES = new Set(["image/png", "image/jpeg"]);

export async function saveSignatureImage(ctx: Ctx, kind: "stamp" | "signature", file: { data: Uint8Array; contentType: string; filename: string } | null, actorId?: string | null): Promise<{ ok: true; url: string | null } | { ok: false; reason: string }> {
  let url: string | null = null;
  if (file) {
    if (!TYPES.has(file.contentType)) return { ok: false, reason: "รับเฉพาะไฟล์ PNG หรือ JPEG" };
    // audit 1214 S2-A (R2 ต่ำ) ▸ ตรวจไบต์จริง (ไม่เชื่อชนิดที่ประกาศ) — PNG \x89PNG · JPEG FF D8 FF ◂
    const d = file.data;
    const isPng = d.length > 8 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
    const isJpeg = d.length > 3 && d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
    if ((file.contentType === "image/png" && !isPng) || (file.contentType === "image/jpeg" && !isJpeg)) return { ok: false, reason: "ไฟล์ไม่ใช่รูป PNG/JPEG จริง" };
    if (file.data.length > MAX_BYTES) return { ok: false, reason: "ไฟล์ใหญ่เกิน 1 MB" };
    if (storageEnabled()) {
      const r = await uploadFile({ tenantId: ctx.tenantId }, { kind: "LOGO", filename: file.filename || `${kind}.png`, contentType: file.contentType, data: file.data, maxBytes: MAX_BYTES });
      if (!r.ok) return { ok: false, reason: r.error };
      url = r.cdnUrl;
    } else {
      if (file.data.length > DATA_URL_MAX) return { ok: false, reason: "ยังไม่ได้ตั้งที่เก็บไฟล์ — รูปต้องไม่เกิน 300 KB" };
      url = `data:${file.contentType};base64,${Buffer.from(file.data).toString("base64")}`;
    }
  }
  // เขียนเฉพาะ docConfig.<stampUrl|signatureUrl> (saveSettings เป็นการเขียนทั้งแถว — ห้ามใช้แบบส่งช่องเดียว)
  // T2.9 ▸ ตรึงใบที่ออกแล้วแต่ยังไม่ตรึงด้วยค่าเดิมก่อนเปลี่ยนรูป
  const row = await dbOf(ctx).accountSettings.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, ...SNAPSHOT_SETTINGS_SELECT } });
  if (!row) return { ok: false, reason: "ยังไม่ได้ตั้งค่ากิจการ" };
  await freezeUnsnappedDocs(dbOf(ctx), ctx.systemId, snapshotSettingsFromRow(row));
  const cfg = { ...((row.docConfig ?? {}) as Record<string, unknown>), [kind === "stamp" ? "stampUrl" : "signatureUrl"]: url };
  await dbOf(ctx).accountSettings.update({ where: { id: row.id }, data: { docConfig: cfg as Prisma.InputJsonValue } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorId ?? null, actorType: "USER", action: `account.print.${kind}`, targetType: "AccountSettings", targetId: ctx.systemId, after: { set: !!url, stored: url?.startsWith("data:") ? "inline" : url ? "storage" : "removed" } });
  return { ok: true, url };
}

/** แม่แบบ/ภาษาต่อชนิดเอกสาร + ผู้ลงนาม (บันทึกผ่าน saveDocSettings — ตรึงใบเก่าก่อนเขียนตาม T2.9) */
export async function savePrintTemplates(ctx: Ctx, patch: { template?: PrintTemplate; language?: PrintLanguage; byType?: Record<string, { template?: string | null; language?: string | null }>; signerName?: string; signerTitle?: string; fxRefByTemplate?: Record<string, boolean> }): Promise<{ ok: true } | { ok: false; reason: string }> {
  const cur = await getDocSettings(ctx);
  // ACC T6 Job 0 ข้อ 5 ▸ คอลัมน์ราคาสกุลต่างประเทศ (อ้างอิง) ต่อแม่แบบ ◂
  const fxRef = { ...cur.print.fxRefByTemplate };
  for (const [t, on] of Object.entries(patch.fxRefByTemplate ?? {})) {
    if (!isPrintTemplate(t)) return { ok: false, reason: `แม่แบบไม่ถูกต้อง: ${t}` };
    fxRef[t] = on === true;
  }
  const byType = { ...cur.print.byType };
  for (const [dt, v] of Object.entries(patch.byType ?? {})) {
    if (!/^[A-Z_]{2,40}$/.test(dt)) return { ok: false, reason: `ชนิดเอกสารไม่ถูกต้อง: ${dt}` };
    if (v.template != null && !isPrintTemplate(v.template)) return { ok: false, reason: `แม่แบบไม่ถูกต้อง: ${v.template}` };
    if (v.language != null && !isPrintLanguage(v.language)) return { ok: false, reason: "ภาษาใบพิมพ์มีได้เฉพาะไทยหรืออังกฤษ" };
    const next = { ...(v.template ? { template: v.template as PrintTemplate } : {}), ...(v.language ? { language: v.language as PrintLanguage } : {}) };
    if (Object.keys(next).length) byType[dt] = next;
    else delete byType[dt];
  }
  if (patch.template !== undefined && !isPrintTemplate(patch.template)) return { ok: false, reason: "แม่แบบไม่ถูกต้อง" };
  if (patch.language !== undefined && !isPrintLanguage(patch.language)) return { ok: false, reason: "ภาษาใบพิมพ์มีได้เฉพาะไทยหรืออังกฤษ" };
  const r = await saveDocSettings(ctx, {
    print: {
      ...cur.print,
      template: patch.template ?? cur.print.template,
      language: patch.language ?? cur.print.language,
      byType,
      signerName: patch.signerName !== undefined ? patch.signerName.trim().slice(0, 80) : cur.print.signerName,
      signerTitle: patch.signerTitle !== undefined ? patch.signerTitle.trim().slice(0, 80) : cur.print.signerTitle,
      fxRefByTemplate: fxRef,
    },
  });
  return r.ok ? { ok: true } : { ok: false, reason: "reason" in r ? String(r.reason) : "บันทึกไม่สำเร็จ" };
}

/** แม่แบบ/ภาษาของเอกสารใบเดียว (ทุกสถานะ — เป็นรูปแบบการแสดง เนื้อหาตามกฎหมายที่ตรึงไว้ไม่เปลี่ยน) · null = ตามชนิด/สมุด */
export async function setDocumentPrintTemplate(ctx: Ctx, docId: string, input: { template?: string | null; language?: string | null }, actorId?: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (input.template != null && !isPrintTemplate(input.template)) return { ok: false, reason: "แม่แบบไม่ถูกต้อง" };
  if (input.language != null && !isPrintLanguage(input.language)) return { ok: false, reason: "ภาษาใบพิมพ์มีได้เฉพาะไทยหรืออังกฤษ" };
  const doc = await dbOf(ctx).accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  const data: { printTemplate?: string | null; printLanguage?: string | null } = {};
  if (input.template !== undefined) data.printTemplate = input.template;
  if (input.language !== undefined) data.printLanguage = input.language;
  await dbOf(ctx).accountDocument.update({ where: { id: doc.id }, data });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorId ?? null, actorType: "USER", action: "account.doc.print-template", targetType: "AccountDocument", targetId: doc.id, after: data });
  return { ok: true };
}

/** ACC T6 Job 0 ข้อ 1 (เลน 2) ▸ แม่แบบ/ภาษาที่ตั้งไว้ของเอกสารใบเดียว (เมนูพิมพ์ของหน้าเอกสาร) */
export async function docPrintChoice(ctx: Ctx, docId: string): Promise<{ printTemplate: string | null; printLanguage: string | null } | null> {
  return tenantDb(ctx).accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { printTemplate: true, printLanguage: true } });
}
