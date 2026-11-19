// ACC T6.7 (เลน 2) — โครงการ / ศูนย์ต้นทุน: รายชื่อ (ค่าตั้ง) · ตั้งบนเอกสาร/บรรทัด (ร่างเท่านั้น) · design note ledger/wo-notes/T6.7.md
//   มิติไปถึงบรรทัดสมุดรายวันตอนลงบัญชี (gl.ts Book.docDim / effDim) — บรรทัดที่ลงแล้วไม่ถูกเขียนทับ (ด่านฐานข้อมูล)
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
import { resolveBookSettings, setSettings, type SettingsActor } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, DIMENSION_ROW_SCHEMA, type DimensionRow } from "@/lib/core/settings/defs/account";
import { writeAudit } from "@/lib/core/audit";
import { runAccountTx } from "./gl";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

type Ctx = { tenantId: string; systemId: string };
export type Dimensions = { projects: DimensionRow[]; costCentres: DimensionRow[] };

function rowsOf(raw: unknown): DimensionRow[] {
  return Array.isArray(raw) ? raw.map((x) => DIMENSION_ROW_SCHEMA.safeParse(x)).filter((p) => p.success).map((p) => p.data!) : [];
}

export async function loadDimensions(ctx: Ctx): Promise<Dimensions> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.projects, ACCOUNT_SETTING_KEYS.costCentres], ctx.systemId);
  return { projects: rowsOf(r[ACCOUNT_SETTING_KEYS.projects]?.value), costCentres: rowsOf(r[ACCOUNT_SETTING_KEYS.costCentres]?.value) };
}

export async function saveDimensions(actor: SettingsActor, ctx: Ctx, patch: { projects?: unknown[]; costCentres?: unknown[] }): Promise<{ ok: true; dimensions: Dimensions } | { ok: false; reason: string }> {
  const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
  for (const [k, key, label] of [["projects", ACCOUNT_SETTING_KEYS.projects, "โครงการ"], ["costCentres", ACCOUNT_SETTING_KEYS.costCentres, "ศูนย์ต้นทุน"]] as const) {
    const list = patch[k];
    if (list === undefined) continue;
    const parsed = list.map((x) => DIMENSION_ROW_SCHEMA.safeParse(x));
    const bad = parsed.findIndex((p) => !p.success);
    if (bad >= 0) return { ok: false, reason: `${label}แถวที่ ${bad + 1}: ${parsed[bad]!.error!.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง"}` };
    const codes = parsed.map((p) => p.data!.code);
    if (new Set(codes).size !== codes.length) return { ok: false, reason: `รหัส${label}ซ้ำกัน` };
    changes.push({ key, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: parsed.map((p) => p.data!) });
  }
  if (changes.length) {
    const res = await setSettings(actor, { tenantId: ctx.tenantId }, changes);
    if (!res.ok) return { ok: false, reason: "บันทึกไม่สำเร็จ" };
  }
  return { ok: true, dimensions: await loadDimensions(ctx) };
}

/** ตรวจรหัส (ว่าง = ไม่ระบุ) — ต้องอยู่ในรายชื่อและยังใช้อยู่ */
export function checkDimCode(list: DimensionRow[], code: string | null | undefined, label: string): { ok: true; code: string | null } | { ok: false; reason: string } {
  const c = (code ?? "").trim();
  if (!c) return { ok: true, code: null };
  const row = list.find((r) => r.code === c);
  if (!row) return { ok: false, reason: `ไม่พบ${label}รหัส "${c}" ในค่าตั้ง` };
  if (row.active === false) return { ok: false, reason: `${label} "${c}" ปิดใช้งานแล้ว` };
  return { ok: true, code: c };
}

export type DocDimInput = { projectCode?: string | null; costCentreCode?: string | null; lines?: { lineId: string; projectCode?: string | null; costCentreCode?: string | null }[] };

/** ตั้งมิติของเอกสารร่าง (และบรรทัด) — เอกสารที่ออกแล้ว/ลงบัญชีแล้วเปลี่ยนไม่ได้ (กลับรายการแล้วออกใหม่) */
export async function setDocumentDimensions(ctx: Ctx, docId: string, input: DocDimInput, actorId?: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const doc = await dbOf(ctx).accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, status: true, lines: { select: { id: true } } } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (doc.status !== "DRAFT" && doc.status !== "AWAITING_APPROVAL" && doc.status !== "APPROVED") return { ok: false, reason: "ตั้งโครงการ/ศูนย์ต้นทุนได้เฉพาะเอกสารที่ยังไม่ออก (รายการที่ลงบัญชีแล้วแก้ไม่ได้ — กลับรายการแล้วออกใหม่)" };
  const dims = await loadDimensions(ctx);
  const data: { projectCode?: string | null; costCentreCode?: string | null } = {};
  if (input.projectCode !== undefined) {
    const r = checkDimCode(dims.projects, input.projectCode, "โครงการ");
    if (!r.ok) return r;
    data.projectCode = r.code;
  }
  if (input.costCentreCode !== undefined) {
    const r = checkDimCode(dims.costCentres, input.costCentreCode, "ศูนย์ต้นทุน");
    if (!r.ok) return r;
    data.costCentreCode = r.code;
  }
  const lineIds = new Set(doc.lines.map((l) => l.id));
  const lineData: { id: string; projectCode?: string | null; costCentreCode?: string | null }[] = [];
  for (const l of input.lines ?? []) {
    if (!lineIds.has(l.lineId)) return { ok: false, reason: "บรรทัดไม่อยู่ในเอกสารนี้" };
    const d: { id: string; projectCode?: string | null; costCentreCode?: string | null } = { id: l.lineId };
    if (l.projectCode !== undefined) {
      const r = checkDimCode(dims.projects, l.projectCode, "โครงการ");
      if (!r.ok) return r;
      d.projectCode = r.code;
    }
    if (l.costCentreCode !== undefined) {
      const r = checkDimCode(dims.costCentres, l.costCentreCode, "ศูนย์ต้นทุน");
      if (!r.ok) return r;
      d.costCentreCode = r.code;
    }
    lineData.push(d);
  }
  await runAccountTx(async (tx) => {
    if (Object.keys(data).length) await tx.accountDocument.update({ where: { id: doc.id }, data });
    for (const { id, ...d } of lineData) if (Object.keys(d).length) await tx.accountDocumentLine.update({ where: { id }, data: d });
  });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorId ?? null, actorType: "USER", action: "account.doc.dimensions", targetType: "AccountDocument", targetId: doc.id, after: { ...data, lines: lineData.length } });
  return { ok: true };
}
