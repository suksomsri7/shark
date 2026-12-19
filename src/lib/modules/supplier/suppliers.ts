// ─────────────────────────────────────────────────────────────
// supplier/suppliers.ts — ทะเบียนผู้ให้บริการต่อร้าน: รายการ · ดู · สร้าง · แก้ · เก็บ · คืน (ไม่มีลบ) · RUN TRIPS S1.1 a1
// ใบ ledger/trips-briefs/S1.1-current.md §2 · S1.1.md §2.1 §4 · สัญญาที่ข้อสอบตรึง ledger/wo-notes/trips-S1.1a1-oracle.md §2
// แบบแผน: (ctx, input: unknown) → { ok: true, … } | { ok: false, code, message } ไม่ throw ผลธุรกิจ
// 🔴 ห้าม import โมดูล trips (CC :106) — ด่านหน่วย TRIPS เขียนเองแบบ trips/pickup.ts tripsUnitGate · อ่านตาราง TripProduct ตรง (SQL ใส่ tenantId)
// 🔴 ช่องติดต่อ (เบอร์/อีเมล/LINE/ชื่อผู้ติดต่อ) = ข้อมูลบุคคล: ไม่ส่งเข้า Party · ไม่ลง audit (บอกแค่ว่าเปลี่ยน)
// ล็อก: แก้/เก็บ/คืน = แถวผู้ให้บริการ FOR UPDATE (ชนกับ FOR SHARE ของ trips setProductSupplier/createProduct) · 40P01/40001 ลองซ้ำ 1 ครั้ง ⇒ BUSY
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { findOrCreate as partyFindOrCreate } from "@/lib/modules/party";
import {
  CREATE_SUPPLIER,
  DEFAULT_SELLER_ROLE,
  LIST_SUPPLIERS,
  SUPPLIER_REF,
  UPDATE_SUPPLIER,
  cleanPaymentTerms,
  partyKindOfPayee,
  sameInstant,
  supplierFail,
  termsForAudit,
  type SupplierContact,
  type SupplierDTO,
  type SupplierFail,
  type SupplierListItem,
  type SupplierPayeeType,
  type SupplierPaymentTerms,
  type SupplierSellerRole,
  type SupplierStatus,
} from "./suppliers-core";

type Tx = Prisma.TransactionClient;
type Ctx = { tenantId: string; actorUserId: string };
type Res<T extends object> = Promise<({ ok: true } & T) | SupplierFail>;
const TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;
const isFail = (x: unknown): x is SupplierFail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// ═══════════════ ด่าน (สมาชิกภาพสด → หน่วย TRIPS ที่เข้าได้ → สิทธิ์) ═══════════════
const VIEW_ANY = ["trips.supplier.view", "trips.supplier.edit"] as const;
const EDIT = "trips.supplier.edit";
const CTX = z.object({ tenantId: z.string().min(1).max(100), actorUserId: z.string().min(1).max(100) });
const UNIT_REF = z.object({ unitId: z.string().min(1).max(100) });
type Gate = { tenantId: string; unitId: string; actorUserId: string; canEdit: boolean; db: ReturnType<typeof tenantDb> };

async function gate(ctx: unknown, input: unknown, level: "view" | "edit"): Promise<Gate | SupplierFail> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return supplierFail("NOT_FOUND");
  const u = UNIT_REF.safeParse(input);
  if (!u.success) return supplierFail("INVALID_INPUT");
  const { tenantId, actorUserId } = c.data;
  const tdb = tenantDb({ tenantId });
  const mem = await tdb.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return supplierFail("NOT_FOUND");
  const m: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await tdb.businessUnit.findFirst({ where: { id: u.data.unitId, tenantId, status: "ACTIVE" }, select: { id: true, type: true } });
  if (!unit || !canAccessUnit(m, unit.id)) return supplierFail("NOT_FOUND");
  if (unit.type !== "TRIPS") return supplierFail("UNIT_NOT_TRIPS");
  const can = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  const canEdit = can(EDIT);
  const allowed = level === "edit" ? canEdit : VIEW_ANY.some(can);
  if (!allowed) return supplierFail("FORBIDDEN");
  return { tenantId, unitId: unit.id, actorUserId, canEdit, db: tenantDb({ tenantId, unitId: unit.id }) };
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> | SupplierFail {
  const r = schema.safeParse(input);
  return r.success ? r.data : supplierFail("INVALID_INPUT");
}

// ═══════════════ ธุรกรรม ═══════════════
const errCodes = (e: unknown): string => {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  while (stack.length && out.length < 50) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    for (const [k, v] of Object.entries(cur as Record<string, unknown>)) {
      if (typeof v === "string" && (k === "code" || k === "originalCode" || k === "message")) out.push(v);
      else if (v && typeof v === "object") stack.push(v);
    }
  }
  if (e instanceof Error) out.push(e.message);
  return out.join(" ");
};
const isRetryable = (e: unknown): boolean => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return true;
  return /40P01|40001|deadlock|could not serialize/i.test(errCodes(e));
};
const isUnique = (e: unknown): boolean => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return true;
  return /\b23505\b|P2002|Unique constraint/i.test(errCodes(e));
};
/** ธุรกรรมของร้าน (+หน่วยสำหรับ audit) · 40P01/40001 ⇒ ลองใหม่ 1 ครั้ง แล้ว BUSY · รหัสซ้ำ (รวมยิงพร้อมกัน) ⇒ CODE_TAKEN */
async function runTx<T>(g: Gate, fn: (tx: Tx) => Promise<T>): Promise<T | SupplierFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await g.db.$transaction(async (t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (isUnique(e)) return supplierFail("CODE_TAKEN");
      if (!isRetryable(e)) throw e;
      if (attempt >= 1) return supplierFail("BUSY");
    }
  }
}

/** audit ในธุรกรรมเดียวกัน — ไม่มีช่องติดต่อ/หมายเหตุ (บอกแค่ว่าเปลี่ยน) */
async function audit(tx: Tx, g: Gate, action: string, targetId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null): Promise<void> {
  await tx.auditLog.create({
    data: {
      tenantId: g.tenantId,
      unitId: g.unitId,
      actorType: "USER",
      actorId: g.actorUserId,
      action,
      targetType: "TripSupplier",
      targetId,
      ...(before ? { before: before as Prisma.InputJsonValue } : {}),
      ...(after ? { after: after as Prisma.InputJsonValue } : {}),
    },
  });
}

// ═══════════════ อ่าน ═══════════════
type Row = {
  id: string;
  code: string | null;
  name: string;
  payeeType: string;
  status: string;
  defaultChannel: string | null;
  paymentTerms: unknown;
  contact: unknown;
  vatRegistered: boolean | null;
  sellerRole: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};
const SELECT = {
  id: true,
  code: true,
  name: true,
  payeeType: true,
  status: true,
  defaultChannel: true,
  paymentTerms: true,
  contact: true,
  vatRegistered: true,
  sellerRole: true,
  note: true,
  createdAt: true,
  updatedAt: true,
} as const;

const readContact = (v: unknown): SupplierContact | null => {
  if (!isRec(v)) return null;
  const out: SupplierContact = {};
  for (const k of ["email", "phone", "lineId", "person"] as const) if (typeof v[k] === "string" && v[k] !== "") out[k] = v[k] as string;
  return Object.keys(out).length ? out : null;
};
const readTerms = (v: unknown): SupplierPaymentTerms | null => {
  if (!isRec(v) || typeof v.timing !== "string" || typeof v.days !== "number") return null;
  const out = { timing: v.timing, days: v.days } as SupplierPaymentTerms;
  if (typeof v.depositBp === "number") out.depositBp = v.depositBp;
  if (typeof v.note === "string") out.note = v.note;
  return out;
};

/** จำนวนสินค้าที่ผูก (ทุกหน่วยของร้าน) — อ่านตาราง TripProduct ตรง (ไม่ import trips · แบบ agency/rates.ts productOf) */
async function productCounts(g: Gate, ids: readonly string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await g.db.$queryRaw<{ supplierId: string; n: number }[]>`
    SELECT "supplierId", count(*)::int AS n FROM "TripProduct"
    WHERE "tenantId" = ${g.tenantId} AND "supplierId" = ANY(${[...ids]}::text[])
    GROUP BY "supplierId"`;
  return new Map(rows.map((r) => [r.supplierId, Number(r.n)]));
}

const listItem = (r: Row, count: number): SupplierListItem => ({
  id: r.id,
  name: r.name,
  code: r.code,
  status: r.status as SupplierStatus,
  payeeType: r.payeeType as SupplierPayeeType,
  sellerRole: r.sellerRole as SupplierSellerRole,
  defaultChannel: r.defaultChannel,
  vatRegistered: r.vatRegistered,
  hasContact: readContact(r.contact) !== null,
  productCount: count,
  updatedAt: r.updatedAt.toISOString(),
});
/** r1: contact/paymentTerms/note เฉพาะผู้มีสิทธิ์แก้ (ข้อมูลบุคคล · ข้อความอิสระ) */
const dto = (r: Row, count: number, canEdit: boolean): SupplierDTO => ({
  ...listItem(r, count),
  ...(canEdit ? { contact: readContact(r.contact), paymentTerms: readTerms(r.paymentTerms), note: r.note } : {}),
  createdAt: r.createdAt.toISOString(),
});
const LIST_CAP = 500;

/** รายการผู้ให้บริการของร้าน — q ค้นชื่อ/รหัส · status กรอง · canEdit ให้จอซ่อนปุ่ม */
export async function listSuppliers(ctx: Ctx, input: unknown): Res<{ items: SupplierListItem[]; canEdit: boolean; truncated: boolean }> {
  const g = await gate(ctx, input, "view");
  if (isFail(g)) return g;
  const p = parse(LIST_SUPPLIERS, input);
  if (isFail(p)) return p;
  const q = p.q ?? "";
  const rows = await g.db.tripSupplier.findMany({
    where: {
      tenantId: g.tenantId,
      ...(p.status ? { status: p.status } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: SELECT,
    take: LIST_CAP + 1,
  });
  const truncated = rows.length > LIST_CAP; // r1: ชนเพดาน ⇒ จอบอกให้ค้นแคบลง (ยังไม่มีแบ่งหน้า)
  const page = truncated ? rows.slice(0, LIST_CAP) : rows;
  const counts = await productCounts(g, page.map((r) => r.id));
  return { ok: true, items: page.map((r) => listItem(r, counts.get(r.id) ?? 0)), canEdit: g.canEdit, truncated };
}

export async function getSupplier(ctx: Ctx, input: unknown): Res<{ supplier: SupplierDTO; canEdit: boolean }> {
  const g = await gate(ctx, input, "view");
  if (isFail(g)) return g;
  const p = parse(SUPPLIER_REF, input);
  if (isFail(p)) return p;
  const r = await g.db.tripSupplier.findFirst({ where: { id: p.supplierId, tenantId: g.tenantId }, select: SELECT });
  if (!r) return supplierFail("NOT_FOUND");
  const counts = await productCounts(g, [r.id]);
  return { ok: true, supplier: dto(r, counts.get(r.id) ?? 0, g.canEdit), canEdit: g.canEdit };
}

// ═══════════════ เขียน ═══════════════
/** ค่าที่ลง audit: ไม่มี contact/note/paymentTerms.note (ข้อมูลบุคคล/ข้อความอิสระ — r1 ข้อ 4) */
type AuditView = { name?: string; code?: string | null; payeeType?: string; defaultChannel?: string | null; paymentTerms?: Omit<SupplierPaymentTerms, "note"> | null; vatRegistered?: boolean | null; sellerRole?: string; status?: string };

export async function createSupplier(ctx: Ctx, input: unknown): Res<{ id: string }> {
  const g = await gate(ctx, input, "edit");
  if (isFail(g)) return g;
  const p = parse(CREATE_SUPPLIER, input);
  if (isFail(p)) return p;
  const contact = p.contact ?? null;
  const paymentTerms = p.paymentTerms ? cleanPaymentTerms(p.paymentTerms) : null;
  const note = p.note?.trim() ? p.note.trim() : null;
  const sellerRole = p.sellerRole ?? DEFAULT_SELLER_ROLE;
  const out = await runTx(g, async (tx) => {
    // Party ชื่อ + ชนิดเท่านั้น (แบบ agency/accounts.ts:538 · ไม่ส่งเบอร์/อีเมล ⇒ ไม่ไปรวมกับ Party ลูกค้า) · ในธุรกรรมเดียว (ล้ม ⇒ ไม่มี Party ค้าง)
    const party = await partyFindOrCreate(g.tenantId, { name: p.name, kind: partyKindOfPayee(p.payeeType) }, tx);
    const row = await tx.tripSupplier.create({
      data: {
        tenantId: g.tenantId,
        code: p.code ?? null,
        name: p.name,
        partyId: party.id,
        payeeType: p.payeeType,
        status: "ACTIVE",
        defaultChannel: p.defaultChannel ?? null,
        paymentTerms: paymentTerms === null ? Prisma.DbNull : (paymentTerms as Prisma.InputJsonValue),
        contact: contact === null ? Prisma.DbNull : (contact as Prisma.InputJsonValue),
        vatRegistered: p.vatRegistered ?? null,
        sellerRole,
        note,
      },
      select: { id: true },
    });
    const after: AuditView & { hasContact: boolean; hasNote: boolean; termsNoteChanged: boolean } = {
      name: p.name,
      code: p.code ?? null,
      payeeType: p.payeeType,
      defaultChannel: p.defaultChannel ?? null,
      paymentTerms: termsForAudit(paymentTerms),
      termsNoteChanged: paymentTerms?.note !== undefined,
      vatRegistered: p.vatRegistered ?? null,
      sellerRole,
      status: "ACTIVE",
      hasContact: contact !== null,
      hasNote: note !== null,
    };
    await audit(tx, g, "trips.supplier.create", row.id, null, after);
    return row.id;
  });
  if (isFail(out)) return out;
  return { ok: true, id: out };
}

type Locked = { id: string; status: string; updatedAt: Date };
async function lockSupplier(tx: Tx, g: Gate, supplierId: string): Promise<Locked | null> {
  const rows = await tx.$queryRaw<Locked[]>`
    SELECT id, status, "updatedAt" FROM "TripSupplier" WHERE id = ${supplierId} AND "tenantId" = ${g.tenantId} FOR UPDATE`;
  return rows[0] ?? null;
}

const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (isRec(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x)) ?? "null";

/** แก้ช่อง (ไม่ส่ง = คงเดิม · null = ล้าง) · expectedUpdatedAt ไม่ตรง ⇒ STATE_CONFLICT · ไม่เปลี่ยนสถานะ (ใช้ archive/restore) */
export async function updateSupplier(ctx: Ctx, input: unknown): Res<{ id: string }> {
  const g = await gate(ctx, input, "edit");
  if (isFail(g)) return g;
  const p = parse(UPDATE_SUPPLIER, input);
  if (isFail(p)) return p;
  const out = await runTx(g, async (tx): Promise<string | SupplierFail> => {
    const lk = await lockSupplier(tx, g, p.supplierId);
    if (!lk) return supplierFail("NOT_FOUND");
    if (!sameInstant(p.expectedUpdatedAt, lk.updatedAt)) return supplierFail("STATE_CONFLICT");
    const cur = await tx.tripSupplier.findFirst({ where: { id: lk.id, tenantId: g.tenantId }, select: SELECT });
    if (!cur) return supplierFail("NOT_FOUND");
    const next = {
      name: p.name,
      code: p.code === undefined ? undefined : p.code,
      payeeType: p.payeeType,
      defaultChannel: p.defaultChannel === undefined ? undefined : p.defaultChannel,
      paymentTerms: p.paymentTerms === undefined ? undefined : p.paymentTerms === null ? null : cleanPaymentTerms(p.paymentTerms),
      vatRegistered: p.vatRegistered === undefined ? undefined : p.vatRegistered,
      sellerRole: p.sellerRole,
      contact: p.contact === undefined ? undefined : p.contact,
      note: p.note === undefined ? undefined : p.note?.trim() ? p.note.trim() : null,
    };
    const curView: Record<string, unknown> = { ...cur, contact: readContact(cur.contact), paymentTerms: readTerms(cur.paymentTerms) };
    const changed = (Object.keys(next) as (keyof typeof next)[]).filter((k) => next[k] !== undefined && canon(curView[k]) !== canon(next[k]));
    if (!changed.length) return lk.id;
    const data: Prisma.TripSupplierUpdateManyMutationInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const k of changed) {
      if (k === "contact" || k === "note") {
        after[k === "contact" ? "contactChanged" : "noteChanged"] = true;
      } else if (k === "paymentTerms") {
        const b = curView.paymentTerms as SupplierPaymentTerms | null, a = next.paymentTerms ?? null;
        before.paymentTerms = termsForAudit(b);
        after.paymentTerms = termsForAudit(a);
        if ((b?.note ?? null) !== (a?.note ?? null)) after.termsNoteChanged = true;
      } else {
        before[k] = curView[k];
        after[k] = next[k];
      }
      const v = next[k];
      if (k === "contact" || k === "paymentTerms") data[k] = v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue);
      else (data as Record<string, unknown>)[k] = v;
    }
    const n = await tx.tripSupplier.updateMany({ where: { id: lk.id, tenantId: g.tenantId }, data });
    if (n.count !== 1) return supplierFail("STATE_CONFLICT");
    await audit(tx, g, "trips.supplier.update", lk.id, before, after);
    return lk.id;
  });
  if (isFail(out)) return out;
  return { ok: true, id: out };
}

/** เก็บ/คืน — FOR UPDATE แถวผู้ให้บริการ · สถานะเดิมอยู่แล้ว ⇒ ok ไม่เขียน/ไม่ audit · สินค้าที่ผูกอยู่ไม่ถูกแตะ (ผูกใหม่ไม่ได้ ⇒ SUPPLIER_ARCHIVED ฝั่ง trips) */
async function setStatus(ctx: Ctx, input: unknown, to: SupplierStatus, action: string): Res<{ id: string; status: SupplierStatus }> {
  const g = await gate(ctx, input, "edit");
  if (isFail(g)) return g;
  const p = parse(SUPPLIER_REF, input);
  if (isFail(p)) return p;
  const out = await runTx(g, async (tx): Promise<string | SupplierFail> => {
    const lk = await lockSupplier(tx, g, p.supplierId);
    if (!lk) return supplierFail("NOT_FOUND");
    if (lk.status === to) return lk.id;
    const n = await tx.tripSupplier.updateMany({ where: { id: lk.id, tenantId: g.tenantId, status: lk.status }, data: { status: to } });
    if (n.count !== 1) return supplierFail("STATE_CONFLICT");
    await audit(tx, g, action, lk.id, { status: lk.status }, { status: to });
    return lk.id;
  });
  if (isFail(out)) return out;
  return { ok: true, id: out, status: to };
}

export async function archiveSupplier(ctx: Ctx, input: unknown): Res<{ id: string; status: SupplierStatus }> {
  return setStatus(ctx, input, "ARCHIVED", "trips.supplier.archive");
}

export async function restoreSupplier(ctx: Ctx, input: unknown): Res<{ id: string; status: SupplierStatus }> {
  return setStatus(ctx, input, "ACTIVE", "trips.supplier.restore");
}
