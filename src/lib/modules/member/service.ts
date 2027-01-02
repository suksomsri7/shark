import { randomCode } from "@/lib/core/hash";
import { resolvePublicUnit } from "@/lib/core/storefront";
import { prisma, tenantDb } from "@/lib/core/db";
import { ciEquals } from "@/lib/core/ci-equals"; // CRM C5.5-fix2 ◂
import { cell, columnIndex, type CsvTable, type ImportSummary } from "@/lib/core/csv";
import type { Customer, MemberTier, Prisma, PrismaClient } from "@prisma/client";
// WO 3.1 — Party (INTEGRATION-MAP §F.1/§F.7): findOrCreate คือทางเข้าที่แชท (maybeAutoLinkMember)
// เรียกอยู่แล้ว ⇒ hook ที่นี่พอ ครอบคลุมแชทโดยไม่ต้องแตะ chat/** · เรียกผ่าน facade เท่านั้น (F2.2)
import * as party from "@/lib/modules/party";
import { changesCustomerKey, goneWhileWaiting, holdConsentChain, holdConsents, isErased, LEGACY_CONSENT_CHANNELS, lockCustomer, lockWritable, NOT_ERASED, notWritable, notYetQuitOf, retryTxConflict } from "./consent-lock";
import { MemberConflictError, MemberForbiddenError } from "./errors";
import { writeAudit } from "@/lib/core/audit";
import { getChannel } from "@/lib/core/channels";
import type { MemberActor } from "./access";
import { mayHandleValue } from "./visibility";

// Member (แกนกลาง CRM) — service ที่โมดูลอื่นเรียก (contract 2.6/2.7)
// รับ client optional เพื่อ join transaction ของผู้เรียก (Booking/POS)

type Client = PrismaClient | Prisma.TransactionClient;

// tier จากยอดสะสม (สตางค์) — ค่า hardcode เดิม (คงไว้ให้ callsite เก่า/ข้อสอบเก่าใช้ได้)
export function computeTier(totalSpentSatang: number): MemberTier {
  if (totalSpentSatang >= 3_000_000) return "PLATINUM";
  if (totalSpentSatang >= 1_000_000) return "GOLD";
  if (totalSpentSatang >= 300_000) return "SILVER";
  return "MEMBER";
}

// ─────────────────────────── ระดับสมาชิกกำหนดเอง (MemberTierConfig) ───────────────────────────
// เจ้าของร้านตั้งชื่อ + ยอดขั้นต่ำของแต่ละระดับได้เอง (SILVER/GOLD/PLATINUM) · ไม่ตั้ง = ค่า default เดิม
// scope: tenant (เกณฑ์ชุดเดียวใช้ทั้งร้าน) — ลูกค้าเลื่อนระดับอัตโนมัติตามยอดสะสม

export type TierName = "SILVER" | "GOLD" | "PLATINUM";
export type TierConfigRow = { tier: TierName; label: string; minSpendSatang: number };

// ลำดับระดับจากต่ำ→สูง (ใช้จัดเรียงผลลัพธ์ + วนคำนวณให้ deterministic)
const TIER_ORDER: TierName[] = ["SILVER", "GOLD", "PLATINUM"];

// ค่า default เดิม (สตางค์) — ตรงกับ computeTier hardcode
const DEFAULT_TIER_CONFIG: TierConfigRow[] = [
  { tier: "SILVER", label: "SILVER", minSpendSatang: 300_000 },
  { tier: "GOLD", label: "GOLD", minSpendSatang: 1_000_000 },
  { tier: "PLATINUM", label: "PLATINUM", minSpendSatang: 3_000_000 },
];

// อ่านเกณฑ์ระดับของร้าน (ผ่าน tenantDb) — ไม่ครบ 3 ระดับ = เติมด้วยค่า default ต่อระดับ
export async function getTierConfig(ctx: { tenantId: string }): Promise<TierConfigRow[]> {
  const rows = await tenantDb(ctx).memberTierConfig.findMany();
  const byTier = new Map(rows.map((r) => [r.tier as TierName, r]));
  return TIER_ORDER.map((tier) => {
    const r = byTier.get(tier);
    if (r) return { tier, label: r.label, minSpendSatang: r.minSpendSatang };
    return DEFAULT_TIER_CONFIG.find((d) => d.tier === tier) as TierConfigRow;
  });
}

// tier จากยอดสะสม (สตางค์) ตาม config ของร้าน (pure) — ใช้แทน computeTier ในจุดบันทึกยอด
export function computeTierFor(totalSpentSatang: number, config: TierConfigRow[]): MemberTier {
  const min = (t: TierName) =>
    config.find((c) => c.tier === t)?.minSpendSatang ??
    (DEFAULT_TIER_CONFIG.find((d) => d.tier === t) as TierConfigRow).minSpendSatang;
  if (totalSpentSatang >= min("PLATINUM")) return "PLATINUM";
  if (totalSpentSatang >= min("GOLD")) return "GOLD";
  if (totalSpentSatang >= min("SILVER")) return "SILVER";
  return "MEMBER";
}

// ชื่อระดับที่แสดงผล (helper) — MEMBER = "สมาชิก" · อื่น ๆ ใช้ label จาก config
export function tierLabel(config: TierConfigRow[], tier: MemberTier): string {
  if (tier === "MEMBER") return "สมาชิก";
  return config.find((c) => c.tier === tier)?.label ?? tier;
}

// บันทึกเกณฑ์ระดับ (validate + upsert find→update/create + recompute ลูกค้าทุกคนของร้าน)
export async function setTierConfig(ctx: { tenantId: string }, rows: TierConfigRow[]): Promise<void> {
  const byTier = new Map(rows.map((r) => [r.tier, r]));
  const ordered = TIER_ORDER.map((t) => byTier.get(t));
  if (ordered.some((r) => !r)) throw new Error("ต้องกำหนดครบทั้ง 3 ระดับ (SILVER, GOLD, PLATINUM)");
  const [silver, gold, platinum] = ordered as TierConfigRow[];

  for (const r of [silver, gold, platinum]) {
    if (!r.label.trim()) throw new Error("ชื่อระดับห้ามว่าง");
    if (!Number.isFinite(r.minSpendSatang) || r.minSpendSatang < 0) {
      throw new Error("ยอดขั้นต่ำต้องเป็นจำนวนไม่ติดลบ");
    }
  }
  if (!(silver.minSpendSatang < gold.minSpendSatang && gold.minSpendSatang < platinum.minSpendSatang)) {
    throw new Error("ยอดขั้นต่ำต้องเรียงจากน้อยไปมาก: SILVER < GOLD < PLATINUM");
  }

  // upsert แบบ find→update/create (tenantDb().upsert ใช้กับ compound-unique ไม่ได้ · create ใส่ tenantId ตรง ๆ)
  const db = tenantDb(ctx);
  for (const r of [silver, gold, platinum]) {
    const label = r.label.trim();
    const minSpendSatang = Math.round(r.minSpendSatang);
    const existing = await db.memberTierConfig.findFirst({ where: { tier: r.tier } });
    if (existing) {
      await db.memberTierConfig.update({ where: { id: existing.id }, data: { label, minSpendSatang } });
    } else {
      await db.memberTierConfig.create({
        data: { tenantId: ctx.tenantId, tier: r.tier, label, minSpendSatang },
      });
    }
  }

  // recompute tier ลูกค้าทุกคนของร้าน (updateMany เป็นช่วง ๆ ตามเกณฑ์ — deterministic)
  await recomputeAllTiers(ctx.tenantId, await getTierConfig(ctx));
}

// อัปเดต tier ลูกค้าทั้ง tenant ตาม config ใหม่ (แบ่งเป็นช่วงยอดสะสม)
async function recomputeAllTiers(tenantId: string, config: TierConfigRow[]): Promise<void> {
  const min = (t: TierName) => config.find((c) => c.tier === t)?.minSpendSatang ?? 0;
  const s = min("SILVER");
  const g = min("GOLD");
  const p = min("PLATINUM");
  await prisma.customer.updateMany({ where: { tenantId, totalSpentSatang: { lt: s } }, data: { tier: "MEMBER" } });
  await prisma.customer.updateMany({ where: { tenantId, totalSpentSatang: { gte: s, lt: g } }, data: { tier: "SILVER" } });
  await prisma.customer.updateMany({ where: { tenantId, totalSpentSatang: { gte: g, lt: p } }, data: { tier: "GOLD" } });
  await prisma.customer.updateMany({ where: { tenantId, totalSpentSatang: { gte: p } }, data: { tier: "PLATINUM" } });
}

// รหัสสมาชิก 6 ตัว (ตัดตัวสับสน 0/O/1/I)
const CODE_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXY3456789";
// ใช้ crypto — รหัสสมาชิกใช้อ้างตัวที่หน้าร้าน (เดาได้ = สวมสิทธิ์สะสม/ใช้แต้มคนอื่น)
function randCode(): string {
  return randomCode(6, CODE_ALPHABET);
}
/**
 * รหัสสมาชิกที่ยังไม่มีใครใช้ในระบบสมาชิกนี้ (สุ่ม → ตรวจ → ลองใหม่ ≤ 6 ครั้ง)
 * 🔴 export ตั้งแต่ M1.4 เพื่อให้ `profile.createMember` ใช้ **ตัวสร้างเดียวกัน** กับทางเข้าเดิม
 *    (ถ้าต่างคนต่างสุ่ม รูปแบบรหัสของร้านเดียวกันจะไม่เหมือนกันแล้วแต่ว่าสมัครจากทางไหน)
 */
export async function uniqueMemberCode(client: Client, memberSystemId: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const code = randCode();
    const exists = await client.customer.findFirst({ where: { memberSystemId, memberCode: code } });
    if (!exists) return code;
  }
  return randCode() + randCode().slice(0, 2);
}

function normEmail(e?: string | null) {
  return e?.trim().toLowerCase() || null;
}
function normPhone(p?: string | null) {
  return p?.trim() || null;
}

// ── contract 2.6 findOrCreate (dedup by phone→email ต่อ tenant) ──
export async function findOrCreate(
  input: {
    tenantId: string;
    memberSystemId: string;
    phone?: string;
    email?: string;
    name?: string;
    source: "AUTO" | "STAFF" | "SELF" | "IMPORT";
    consents?: string[];
  },
  client: Client = prisma,
): Promise<Customer> {
  const { memberSystemId } = input;
  const phone = normPhone(input.phone);
  const email = normEmail(input.email);
  let c = (phone && (await client.customer.findFirst({ where: { memberSystemId, phone } }))) || null;
  if (!c && email) {
    c = await client.customer.findFirst({ where: { memberSystemId, email } });
  }
  // ชื่อที่ใช้แทน Party ได้ (Party.name บังคับกรอก — ใช้เบอร์/อีเมลแทนถ้าไม่มีชื่อ) — ว่างทั้งหมด = ข้าม Party
  const partyName = input.name?.trim() || phone || email || "";
  if (c) {
    // WO 3.1 — สมาชิกเก่าที่ยังไม่มี partyId (สร้างก่อน WO นี้) → เติมให้ (backfill on read)
    if (!c.partyId && partyName) {
      const partyId = await party.safeFindOrCreate(input.tenantId, {
        name: partyName,
        phone: phone ?? c.phone,
        email: email ?? c.email,
        kind: "PERSON",
      });
      if (partyId) {
        // ทางร้อน: เงื่อนไขในคำสั่งแทนการล็อก · ลบข้อมูลไประหว่างทาง = ผูกไม่ได้ ⇒ ค้นใหม่ (เบอร์/อีเมลหลุดจากรหัสนั้นแล้ว จึงได้สมาชิกใหม่ ไม่วน)
        const linked = await client.customer.updateMany({ where: { id: c.id, ...NOT_ERASED }, data: { partyId } });
        if (linked.count === 0) return findOrCreate(input, client);
        c = { ...c, partyId };
      }
    }
    return c;
  }
  const memberCode = await uniqueMemberCode(client, memberSystemId);
  const marketing = !!input.consents?.includes("marketing");
  // WO 3.1 (MAP §F.1) — สมาชิกใหม่เชื่อม Party ทันที · ล้มเหลว = partyId null (ไม่ throw)
  const partyId = partyName
    ? await party.safeFindOrCreate(input.tenantId, { name: partyName, phone, email, kind: "PERSON" })
    : null;
  return client.customer.create({
    data: {
      tenantId: input.tenantId,
      memberSystemId,
      memberCode,
      name: input.name?.trim() || null,
      phone,
      email,
      marketingConsent: marketing,
      consentAt: input.consents?.length ? new Date() : null,
      partyId,
    },
  });
}

// ── แก้ไขข้อมูลสมาชิก (backoffice) — scope tenant · กันเบอร์/อีเมลชนสมาชิกอื่นในระบบเดียวกัน ──
// patch: field ที่ไม่ส่ง = คงค่าเดิม (undefined = ไม่แตะ) · ส่ง null/"" = ล้างค่า
// ใครแก้ใครได้ = ด่าน "แก้ไขได้" เดียวกับ `profile.ts updateMember` (สังกัดสาขาตน · ไม่ถามสวิตช์) · ไม่ได้ = ไม่พบ (รอบ 16) · คนเดียวกันนี้ลงเป็นหลักฐานเมื่อการแก้ถอนความยินยอม
// กติกา: ต้องเหลือชื่อหรือเบอร์อย่างน้อย 1 อย่าง · เบอร์/อีเมลซ้ำสมาชิกอื่น (memberSystem เดียวกัน) → throw ไทย
export async function updateCustomer(
  ctx: { tenantId: string },
  actor: MemberActor,
  customerId: string,
  patch: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    marketingConsent?: boolean;
  },
) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, tenantId: ctx.tenantId },
  });
  const mayEdit = (systemId: string, tx?: Prisma.TransactionClient) => mayHandleValue({ tenantId: ctx.tenantId, systemId }, actor, { customerId }, tx);
  if (!existing || !(await mayEdit(existing.memberSystemId))) throw new Error("ไม่พบสมาชิกนี้");

  // ค่าหลังแก้ของแถวนี้ · ช่องที่ไม่ส่งมา = ค่าของแถวเอง
  // อีเมลต่างจากของเดิมแค่ตัวพิมพ์ = ไม่ได้เปลี่ยน ⇒ คงค่าเดิม (เขียนตัวเล็กทับ = ข้อมูลเก่าสองคนที่ต่างแค่ตัวพิมพ์กลายเป็นอีเมลเดียวกัน แล้วการค้นจับคนผิด)
  const edited = (row: { name: string | null; phone: string | null; email: string | null }) => ({
    name: patch.name !== undefined ? patch.name?.trim() || null : row.name,
    phone: patch.phone !== undefined ? normPhone(patch.phone) : row.phone,
    email: patch.email !== undefined && normEmail(patch.email) !== normEmail(row.email) ? normEmail(patch.email) : row.email,
  });
  const { name, phone, email } = edited(existing);

  if (!name && !phone) throw new Error("ต้องมีชื่อหรือเบอร์อย่างน้อย 1 อย่าง");

  // กันชนกับสมาชิกอื่นในระบบสมาชิกเดียวกัน (ยกเว้นตัวเอง)
  if (phone && phone !== existing.phone) {
    const dupPhone = await prisma.customer.findFirst({
      where: { memberSystemId: existing.memberSystemId, phone, id: { not: customerId } },
    });
    if (dupPhone) throw new Error("เบอร์นี้มีสมาชิกอื่นในระบบใช้แล้ว");
  }
  if (email && email !== existing.email) {
    const dupEmail = await prisma.customer.findFirst({
      where: { memberSystemId: existing.memberSystemId, email: ciEquals(email), id: { not: customerId } },
    });
    if (dupEmail) throw new Error("อีเมลนี้มีสมาชิกอื่นในระบบใช้แล้ว");
  }

  // marketingConsent: เปลี่ยนจากไม่ยินยอม→ยินยอม = ประทับเวลา · ถอนยินยอม = ล้างเวลา
  // ไม่ส่งมา = ไม่แตะธงเลย (เขียนค่าที่อ่านไว้กลับไป = ทับการถอนที่เพิ่งบันทึก)
  const consentPatch = (live: { marketingConsent: boolean }, granted: boolean | undefined): { marketingConsent?: boolean; consentAt?: Date | null } =>
    granted === undefined ? {} : !granted ? { marketingConsent: false, consentAt: null } : { marketingConsent: true, ...(live.marketingConsent ? {} : { consentAt: new Date() }) };

  const changesKey = (row: Customer) => changesCustomerKey(row, { phone: edited(row).phone });
  const stillMine = async (tx: Prisma.TransactionClient) => {
    if (!(await mayEdit(existing.memberSystemId, tx))) throw new Error("ไม่พบสมาชิกนี้"); // ถูกย้ายสาขาระหว่างรอ
  };
  /** 🔴 `live` = แถวสดที่ล็อกไว้แล้วใน `tx` นี้ */
  const save = async (tx: Prisma.TransactionClient, live: Customer, granted: boolean | undefined) => {
    const next = edited(live);
    // WO 3.1 — เติม partyId ให้สมาชิกเก่าที่ยังไม่มี · สร้างใน tx นี้: บันทึกไม่ผ่านต้องไม่เหลือตัวตนกลางที่มีชื่อ/เบอร์ค้างอยู่โดยไม่มีเจ้าของ
    const partyName = next.name || next.phone || next.email || "";
    const partyId = live.partyId ?? (partyName ? await party.safeFindOrCreate(ctx.tenantId, { name: partyName, phone: next.phone, email: next.email, kind: "PERSON" }, tx) : null);
    if (!partyId && partyName) throw new MemberConflictError("บันทึกข้อมูลสมาชิกไม่สำเร็จชั่วคราว ระบบยังไม่ได้เปลี่ยนอะไร — ลองบันทึกอีกครั้ง"); // ฐานผิดพลาดใน tx ⇒ ธุรกรรมนี้ใช้ต่อไม่ได้แล้ว
    return tx.customer.update({ where: { id: customerId }, data: { ...next, ...consentPatch(live, granted), partyId } });
  };
  if (patch.marketingConsent === false && existing.marketingConsent) {
    // เอาติ๊กออก = พนักงานบันทึกว่าลูกค้าขอเลิกรับ ⇒ ถอนทุกช่องที่ยังยินยอม (ตัวส่งข้อความอ่านแถว ไม่ได้อ่านธงนี้)
    // มติเจ้าของ 1 ม.ค.: LINE · อีเมล · SMS ต้องมีแถวถอนจริงครบทั้งสามช่องเสมอ แม้ลูกค้าไม่เคยมีรายการรายช่องทาง (ช่องอื่นไม่สร้างให้)
    const { setConsent } = await import("./privacy"); // โหลดตอนใช้ — privacy ลากโมดูลอนุมัติ/แต้มมาด้วย
    const consentCtx = { tenantId: ctx.tenantId, systemId: existing.memberSystemId, actorUserId: actor.userId || null };
    const { row, audits } = await retryTxConflict(() =>
      prisma.$transaction(async (tx) => {
        const chain = await holdConsentChain(tx, consentCtx, customerId);
        const live = await lockCustomer(tx, customerId, changesKey);
        await stillMine(tx);
        // ถูกปิด/รวม/ลบระหว่างรอ: ข้อมูลในฟอร์มไม่เขียน แต่การขอเลิกรับยังต้องมีผล (ที่คนที่เก็บไว้ถ้าถูกรวม) · ลบแล้วและไม่เหลือใครให้ถอน = ไม่ทำอะไรเลย
        const survivor = chain.length > 1 && !isErased(chain[chain.length - 1]!);
        if (!live || (isErased(live) && !survivor)) throw notWritable();
        const consentOnly = isErased(live) || goneWhileWaiting(existing, live);
        const ids = chain.map((c) => c.id);
        const ownerId = ids[ids.length - 1] ?? customerId;
        // ทุกแถวที่ยังไม่มีหลักฐานการถอนจริง ไม่ใช่แค่ที่ยินยอมอยู่ — ช่องที่ไม่ได้ติ๊กตอนสมัครก็เพิ่งถูกขอเลิกรับพร้อมกัน
        const unquit = new Map<string, Awaited<ReturnType<typeof notYetQuitOf>>>();
        for (const id of ids) unquit.set(id, await notYetQuitOf(tx, consentCtx, id));
        const rows = (await tx.memberConsent.findMany({ where: { customerId: { in: ids } }, orderBy: { channel: "asc" } })).filter((r) => getChannel(r.channel)?.canConsent);
        const open = rows.filter((r) => unquit.get(r.customerId)?.(r));
        const opened = new Set(open.map((r) => r.channel));
        const settled = new Set(rows.filter((r) => r.customerId === ownerId && !open.includes(r)).map((r) => r.channel));
        const quit = [...new Set([...opened, ...LEGACY_CONSENT_CHANNELS.filter((c) => !settled.has(c))])].sort();
        // ช่องที่ถอนจริงไว้ก่อนแล้ว: ไม่แตะแถว (หลักฐานเดิมคงอยู่) แต่ประวัติบอกว่าครั้งนี้ใครสั่งไม่รับ
        const alreadyRefused = [...settled].filter((c) => !quit.includes(c));
        const audits: { targetId: string; after: Record<string, unknown> }[] = [];
        for (const channel of quit) {
          await setConsent(consentCtx, actor, customerId, { channel, granted: false, source: "STAFF" }, tx);
          const touched = new Set([ownerId, ...open.filter((r) => r.channel === channel).map((r) => r.customerId)]);
          for (const targetId of touched) audits.push({ targetId, after: { channel, granted: false, source: "STAFF" } });
        }
        // ธงดับไปแล้วระหว่างรอคิว (ลูกค้าถอนเอง / กดซ้อน) = คนอื่นเป็นคนเอาออก ไม่ลงหลักฐานซ้ำ
        if (chain.some((c) => c.marketingConsent)) {
          // หนึ่งบรรทัดต่อการกดหนึ่งครั้ง · ลูกค้าเห็นข้อความนี้ในประวัติของตัวเอง
          await tx.memberActivity.create({
            data: { tenantId: ctx.tenantId, customerId: ownerId, module: "member", type: "MARKETING_FLAG_OFF", summary: "ร้านบันทึกว่าไม่รับข่าวสาร", data: { source: "STAFF", requestedCustomerId: customerId, channels: quit, alreadyRefused }, actorUserId: actor.userId || null },
          });
          if (audits.length === 0 || alreadyRefused.length > 0) {
            audits.push({ targetId: ownerId, after: { marketingConsent: false, channels: [], alreadyRefused, source: "STAFF", ...(ownerId === customerId ? {} : { requestedCustomerId: customerId }) } });
          }
        }
        await tx.customer.updateMany({ where: { id: { in: ids }, marketingConsent: true }, data: { marketingConsent: false, consentAt: null } });
        return { row: consentOnly ? null : await save(tx, live, false), audits };
      }, { timeout: 30_000, maxWait: 15_000 }),
    );
    for (const a of audits) await writeAudit({ tenantId: ctx.tenantId, actorId: actor.userId || null, action: "member.privacy.consent", targetType: "Customer", ...a });
    if (!row) throw new MemberConflictError("บันทึกไม่รับข่าวสารแล้ว แต่ข้อมูลอื่นยังไม่ได้บันทึก เพราะสมาชิกคนนี้ถูกปิด ลบข้อมูล หรือรวมกับสมาชิกอีกคนไปแล้ว — เปิดหน้าสมาชิกใหม่แล้วตรวจอีกครั้ง");
    return row;
  }
  // ธงไม่ได้ติ๊กอยู่แล้วและส่งมาว่าไม่ติ๊ก = ไม่มีอะไรเปลี่ยน ⇒ ไม่เขียนธง (ลูกค้าที่ยินยอมแทรกตอนนี้ `setConsent` ตั้งธงให้ตรงแถวไว้แล้ว)
  // ไม่เข้าคิวความยินยอม: แตะแถว Customer แถวเดียว ล็อกแถวก็พอกันการลบข้อมูล/การรวม และไม่ต้องรอคนที่ถือคิวอยู่
  if (patch.marketingConsent !== true) {
    return retryTxConflict(() =>
      prisma.$transaction(async (tx) => {
        const live = await lockWritable(tx, existing, changesKey);
        await stillMine(tx);
        return save(tx, live, undefined);
      }, { timeout: 30_000, maxWait: 15_000 }),
    );
  }
  // ติ๊กเพิ่ม = ตั้งธงอย่างเดียว ไม่เปิดความยินยอมรายช่องทางให้เอง
  // ฟอร์มที่เปิดค้างส่งค่าติ๊กเก่ามาได้: ลูกค้าที่มีบันทึกรายช่องทางและถอนครบแล้ว ธงรวมต้องไม่กลับเป็น "ยินยอม"
  return retryTxConflict(() =>
    prisma.$transaction(async (tx) => {
      await holdConsents(tx, ctx.tenantId, [customerId]);
      const live = await lockWritable(tx, existing, changesKey);
      await stillMine(tx);
      const rows = await tx.memberConsent.findMany({ where: { customerId, channel: { in: [...LEGACY_CONSENT_CHANNELS] } }, select: { granted: true } });
      return save(tx, live, rows.length > 0 && !rows.some((r) => r.granted) ? false : true);
    }, { timeout: 30_000, maxWait: 15_000 }),
  );
}

// ── Public storefront (สมัครสมาชิกเอง · no-auth) ──
// resolve unit จาก slug → หา "ระบบสมาชิก" (AppSystem type=MEMBER) ที่ผูก unit นั้น
// unit ประเภทใดก็ได้ (MEMBER เป็น feature ไม่ใช่ UnitType) ขอเพียง ACTIVE + มีระบบสมาชิกผูก + ระบบ active
export async function resolveMemberUnit(tenantSlug: string, unitSlug: string) {
  // คิวรีเดียวสำหรับ tenant+unit (เดิมยิงเรียงกัน 2 ครั้ง) — ระบบสมาชิกยังต้องเช็คต่ออีกชั้น
  const resolved = await resolvePublicUnit(tenantSlug, unitSlug);
  if (!resolved) return null;
  const { tenant, unit } = resolved;
  // ดึงระบบสมาชิกมาพร้อม link ในคิวรีเดียว (เดิมแยกเป็น 2 คิวรีเรียงกัน)
  const link = await prisma.appSystemUnit.findUnique({
    where: { tenantId_unitId_type: { tenantId: tenant.id, unitId: unit.id, type: "MEMBER" } },
    include: { system: true },
  });
  const system = link?.system;
  if (!system || system.tenantId !== tenant.id || !system.active) return null;
  return { tenant, unit, memberSystemId: system.id, systemName: system.name };
}

// ── contract 2.7 activity.log ──
export async function logActivity(
  input: {
    tenantId: string;
    customerId: string;
    unitId?: string;
    module: string;
    type: string;
    refType?: string;
    refId?: string;
    summary: string;
  },
  client: Client = prisma,
) {
  await client.memberActivity.create({ data: input });
}

// ── นับการมาใช้บริการ (จำนวนครั้ง) ──
export async function recordVisit(tenantId: string, customerId: string, client: Client = prisma) {
  const c = await client.customer.findFirst({ where: { id: customerId, tenantId } });
  if (!c) return;
  await client.customer.update({
    where: { id: customerId },
    data: { visitCount: { increment: 1 } },
  });
}

/**
 * เพดานของคอลัมน์ `Customer.totalSpentSatang` (Int ของ Postgres = ฿21,474,836.47)
 * 🔴 AUDIT L15: ขยายเป็น BigInt ต้องมี migration (run นี้ห้ามทำ) ⇒ กันไว้ที่เพดานแทน
 *    ทะลุแล้ว "บวกไม่ขึ้น" ยังดีกว่าคำสั่งล้มทั้งชุด (คิวค้าง = แต้ม/ระดับของทั้งร้านหยุด)
 */
const MAX_TOTAL_SPENT_SATANG = 2_147_483_647;

// ── บันทึกยอดใช้จ่าย (เรียกโดย POS createSale) → อัปเดต tier ──
export async function recordSpend(
  tenantId: string,
  customerId: string,
  amountSatang: number,
  client: Client = prisma,
) {
  const c = await client.customer.findFirst({ where: { id: customerId, tenantId }, select: { id: true, tierDefId: true } });
  if (!c) return;
  // 🔴 AUDIT H5: บวกแบบ atomic (`increment`) — ห้าม "อ่าน → บวกในแอป → เขียน" อีก
  //    สองคิวที่ drain คนละอินสแตนซ์อ่านค่าเดียวกันแล้วเขียนทับกัน = ยอดของบิลหนึ่งหายเงียบ ๆ
  // 🔴 AUDIT L15: เงื่อนไข `lte เพดาน - ยอดที่จะบวก` ทำให้ "บวกแล้วทะลุ" ไม่เข้าเงื่อนไข (นับ 0 แถว)
  //    ⇒ ไปเข้าทางด้านล่างที่ตรึงไว้ที่เพดาน + ส่งเสียงให้ร้านรู้
  // 🔴 ขา VOID ส่งยอดติดลบมา ⇒ ขอบบนต้องไม่เกินเพดานเอง ไม่งั้นค่าที่ส่งเข้า query ทะลุชนิด Int ของคอลัมน์
  //    แล้วฐานข้อมูลปฏิเสธทั้งคำสั่ง (คืนยอดตอนยกเลิกบิลล้มเงียบ ๆ — จับได้ตอน qc-member-m2.8 S2.3)
  const ceiling = amountSatang > 0 ? MAX_TOTAL_SPENT_SATANG - amountSatang : MAX_TOTAL_SPENT_SATANG;
  const grew = await client.customer.updateMany({
    where: { id: customerId, tenantId, totalSpentSatang: { lte: ceiling } },
    data: { totalSpentSatang: { increment: amountSatang } },
  });
  if (grew.count === 0) {
    const row = await client.customer.findFirst({ where: { id: customerId, tenantId }, select: { totalSpentSatang: true } });
    if (!row) return; // สมาชิกถูกลบระหว่างทาง = ไม่มีใครให้บวกแล้ว
    if (row.totalSpentSatang !== MAX_TOTAL_SPENT_SATANG) {
      await client.customer.updateMany({ where: { id: customerId, tenantId }, data: { totalSpentSatang: MAX_TOTAL_SPENT_SATANG } });
    }
    const { logOps } = await import("@/lib/core/ops");
    await logOps(
      "WARN",
      "member",
      `ยอดใช้จ่ายสะสมของสมาชิกชนเพดานของระบบแล้ว — ตรึงไว้ที่ ฿21,474,836.47 (สมาชิก ${customerId})`,
      { tenantId, detail: `customerId=${customerId} addSatang=${amountSatang} cap=${MAX_TOTAL_SPENT_SATANG}` },
    );
  }
  // 🔴 M2.x (10 ก.ย. 2569): ถ้าสมาชิกอยู่ในระบบสมาชิก v2 (มี tierDefId) ห้ามเขียน `tier` จากยอดสะสมแบบ v1
  //    — ระดับ v2 เป็นของ tiers.ts (applyTierChange/runTierReview) เท่านั้น · เขียนทับที่นี่ทำให้
  //    Customer.tier กับ tierDef.legacyTier ไม่ตรงกันเงียบ ๆ (พบจริงระหว่าง M2.2/M2.4/M2.5 · qc-member-m1.9 S7.3)
  if (c.tierDefId) return;
  // 🔴 AUDIT H5: ระดับ v1 ต้องคิดจากยอด "หลังบวก" ที่อ่านกลับมาจริง (ไม่ใช่ค่าที่แอปคำนวณเอง)
  const after = await client.customer.findFirst({ where: { id: customerId, tenantId }, select: { totalSpentSatang: true } });
  if (!after) return;
  // ใช้เกณฑ์ระดับของร้าน (ไม่ใช่ค่า hardcode) — เจ้าของกำหนดชื่อ+ยอดขั้นต่ำเองได้
  const config = await getTierConfig({ tenantId });
  await client.customer.updateMany({
    where: { id: customerId, tenantId, tierDefId: null },
    data: { tier: computeTierFor(after.totalSpentSatang, config) },
  });
}

// ── dashboard: list + search ──
export async function listCustomers(tenantId: string, search?: string) {
  const q = search?.trim();
  return prisma.customer.findMany({
    where: {
      tenantId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              { memberCode: { contains: q.toUpperCase() } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

// ── นำเข้าลูกค้าจาก CSV (WO Wave6-A) — reuse findOrCreate (dedup เบอร์→อีเมล) ──
// header ที่รองรับ (ไทย/อังกฤษ) — normalize ตัดช่องว่าง/พิมพ์เล็กแล้วเทียบ
const MEMBER_COLS = {
  name: ["name", "ชื่อ", "ชื่อลูกค้า", "ชื่อสมาชิก", "ชื่อ-นามสกุล", "ชื่อนามสกุล", "fullname"],
  phone: ["phone", "เบอร์", "เบอร์โทร", "เบอร์โทรศัพท์", "โทรศัพท์", "โทร", "tel", "mobile", "phoneno", "phonenumber"],
  email: ["email", "อีเมล", "อีเมล์", "e-mail", "mail"],
};

// นำเข้าทีละแถว: ต้องมีชื่อหรือเบอร์อย่างน้อย 1 · ตรวจซ้ำ (เบอร์→อีเมล) = ข้าม · ที่เหลือ findOrCreate
// ctx.systemId = memberSystemId (Customer เป็น member-scoped)
export async function importCustomers(
  ctx: { tenantId: string; systemId: string },
  table: CsvTable,
): Promise<ImportSummary> {
  const iName = columnIndex(table.headers, MEMBER_COLS.name);
  const iPhone = columnIndex(table.headers, MEMBER_COLS.phone);
  const iEmail = columnIndex(table.headers, MEMBER_COLS.email);
  const summary: ImportSummary = { created: 0, skipped: 0, errors: [] };

  for (let r = 0; r < table.rows.length; r++) {
    const rowNo = r + 2; // +1 header, +1 = เลขแถวแบบ 1-based ที่ผู้ใช้เห็นใน Excel
    const row = table.rows[r];
    const name = cell(row, iName);
    const phone = normPhone(cell(row, iPhone));
    const email = normEmail(cell(row, iEmail));
    if (!name && !phone) {
      summary.errors.push({ row: rowNo, reason: "ต้องมีชื่อหรือเบอร์อย่างน้อย 1 อย่าง" });
      continue;
    }
    try {
      // ตรวจซ้ำแบบเดียวกับ findOrCreate (เบอร์ก่อน แล้วอีเมล) เพื่อแยกนับ created/skipped
      let existing =
        (phone && (await prisma.customer.findFirst({ where: { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, phone } }))) ||
        null;
      if (!existing && email) {
        existing = await prisma.customer.findFirst({
          where: { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, email },
        });
      }
      if (existing) {
        summary.skipped += 1;
        continue;
      }
      await findOrCreate({
        tenantId: ctx.tenantId,
        memberSystemId: ctx.systemId,
        name: name || undefined,
        phone: phone || undefined,
        email: email || undefined,
        source: "IMPORT",
      });
      summary.created += 1;
    } catch (e) {
      summary.errors.push({ row: rowNo, reason: e instanceof Error ? e.message.slice(0, 120) : "เกิดข้อผิดพลาด" });
    }
  }
  return summary;
}

/**
 * CRM C5.5-fix14 ▸ ขอบเขตแถว Customer ที่ผู้ถาม (`MemberLinkViewer`) อ่านได้ — ตัวตัดสินเดียวของการอ่าน "ตาม Party" จากโมดูลอื่น
 *   (การ์ดสมาชิก/POS ในโปรไฟล์ · ป้าย/ตัวนับ/ตัวกรอง "สมาชิก" ในรายการผู้ติดต่อ · รหัสสมาชิกในหน้ารวมผู้ติดต่อซ้ำ):
 *   - ไม่ส่ง/null/อ่านโมดูลสมาชิกไม่ได้ (`canReadMember`) ⇒ `null` = ไม่มีแถวเลย (ผู้เรียกตอบเหมือน "ไม่ใช่สมาชิก" ไม่ยิง query)
 *   - `"system"` / ผู้ดูที่ไม่ถูกจำกัดสาขา ⇒ `{}` (ทั้งระบบ)
 *   - ผู้ดูที่ถูกจำกัดสาขา ⇒ `actorScopeWhere` ของหน้ารายชื่อสมาชิก (`list.ts` — homeUnitId ในสิทธิ์ หรือเคยซื้อ/จอง/ใช้บริการที่สาขาตน
 *     = ด่านเดียวกับ `profile.assertVisible`/`briefFor` ในรูป where) ⇒ 1 query ไม่โหลดแต้ม/ระดับ (งบ query ของหน้า WO 3.4 ≤ 12)
 *   - ลูกค้าเอง (CUSTOMER) ⇒ แถวของตัวเองเท่านั้น (ข้อแรกของ `assertVisible`)
 */
async function memberLinkScope(viewer: MemberLinkViewer | undefined): Promise<Prisma.CustomerWhereInput | null> {
  if (viewer === undefined || viewer === null) return null;
  if (viewer === "system") return {};
  const { canReadMember } = await import("./access");
  if (!canReadMember(viewer)) return null;
  if (viewer.role === "CUSTOMER") return viewer.customerId ? { id: viewer.customerId } : null;
  const { actorScopeWhere } = await import("./list"); // dynamic: list → profile → service = วง import (เหตุผลเดียวกับ visibleCustomerIds)
  return actorScopeWhere(viewer) ?? {};
}

/**
 * CRM C5.5-fix14 r4 (รีวิว RV14-12) ▸ id สมาชิก (Customer.id ของทุกระบบสมาชิกในร้าน) ชุดนี้ ตัวไหนที่ผู้ดูเห็นได้ — สำหรับโมดูลอื่นที่ถือ
 *   "ลิงก์ไปสมาชิก" ไว้ในแถวของตัวเอง (CRM `memberCustomerId`: รายการ · การ์ดย่อ · CSV · ผลของทางเขียน) · กติกาเดียวกับ `memberLinkScope`:
 *   อ่านโมดูลสมาชิกไม่ได้ ⇒ ชุดว่าง **ไม่ยิง query** · ผู้ดูทุกสาขา/`"system"` ⇒ ทุก id ที่ส่งมา **ไม่ยิง query** (เหมือนเดิมทุกไบต์) ·
 *   ผู้ดูที่ถูกจำกัดสาขา/ลูกค้าเอง ⇒ query เดียว (ขอบเขตสาขา = `actorScopeWhere`) — ผู้เรียกเรียกครั้งเดียวต่อหน้า
 */
export async function memberIdsVisibleTo(
  tenantId: string,
  viewer: MemberLinkViewer | undefined,
  ids: readonly (string | null | undefined)[],
): Promise<Set<string>> {
  const uniq = [...new Set(ids.filter((x): x is string => typeof x === "string" && x.length > 0))];
  if (uniq.length === 0) return new Set();
  const scope = await memberLinkScope(viewer);
  if (!scope) return new Set();
  if (Object.keys(scope).length === 0) return new Set(uniq);
  const rows = await prisma.customer.findMany({ where: { AND: [{ tenantId, id: { in: uniq } }, scope] }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

/**
 * WO 3.2 — หน้าผู้ติดต่อบัญชี: ป้าย "สมาชิก" (badge) มาจากแถว Customer ที่ partyId เดียวกับ AccountContact
 * (Party = ตัวตนกลางระดับ tenant จาก WO 3.1) · 1 query ไม่ N+1 (account/contacts-list.ts เรียกครั้งเดียวต่อหน้า)
 * เส้น import account→member ได้รับอนุมัติล่วงหน้าตามใบสั่งงาน WO 3.2 (อ่านอย่างเดียว)
 * CRM C5.5-fix14 ▸ ตามสิทธิ์ผู้ถาม (`memberLinkScope` · fail-closed): ไม่มีสิทธิ์ = ชุดว่าง ⇒ ป้าย/ตัวนับ/ตัวกรอง "สมาชิก" เหมือนไม่มีใครเป็นสมาชิก ◂
 */
export async function listPartyIdsWithCustomer(
  tenantId: string,
  memberSystemId: string,
  partyIds: string[],
  viewer?: MemberLinkViewer,
): Promise<Set<string>> {
  if (partyIds.length === 0) return new Set();
  const scope = await memberLinkScope(viewer);
  if (!scope) return new Set();
  const rows = await tenantDb({ tenantId, systemId: memberSystemId }).customer.findMany({
    where: { AND: [{ partyId: { in: partyIds } }, scope] },
    select: { partyId: true },
  });
  return new Set(rows.map((r) => r.partyId).filter((x): x is string => !!x));
}

/**
 * WO 3.4 — หน้า "รวมผู้ติดต่อซ้ำ" (g7 แถว "เชื่อมกับสมาชิก" แสดง "#M-00087")
 * คืน map partyId → รหัสสมาชิก · 1 query · อ่านอย่างเดียว
 * CRM C5.5-fix14 ▸ ตามสิทธิ์ผู้ถาม (`memberLinkScope` · fail-closed): ไม่มีสิทธิ์ = map ว่าง (ไม่มีป้ายรหัสสมาชิก) ◂
 */
export async function findMemberCodesByPartyIds(
  tenantId: string,
  memberSystemId: string,
  partyIds: string[],
  viewer?: MemberLinkViewer,
): Promise<Map<string, string>> {
  if (partyIds.length === 0) return new Map();
  const scope = await memberLinkScope(viewer);
  if (!scope) return new Map();
  const rows = await tenantDb({ tenantId, systemId: memberSystemId }).customer.findMany({
    where: { AND: [{ partyId: { in: partyIds } }, scope] },
    select: { partyId: true, memberCode: true, id: true },
  });
  const out = new Map<string, string>();
  for (const r of rows) if (r.partyId && !out.has(r.partyId)) out.set(r.partyId, r.memberCode ?? r.id.slice(-6));
  return out;
}

/**
 * WO 3.4 — การ์ด "สมาชิก"/"POS" ในแท็บ **การเชื่อมต่อ** ของโปรไฟล์ผู้ติดต่อ 360° (SPEC §7.1 · ภาพ g6)
 * อ่านอย่างเดียว · 1 query · คืนสมาชิกที่ผูก Party เดียวกับผู้ติดต่อบัญชี (ไม่มี = null)
 * `visitCount`/`totalSpentSatang` = ยอดสะสมหน้าร้าน (POS เรียก `recordSpend`/`recordVisit` ตอนปิดบิล)
 * CRM C5.5-fix14 (S4) ▸ ตามสิทธิ์ของผู้ถาม (`memberLinkScope` · กติกาเดียวกับ `findCustomersForLink`) · **fail-closed**:
 *   ไม่ส่ง/null/อ่านโมดูลสมาชิกไม่ได้/มองไม่เห็นตามขอบเขตสาขา = null (ตอบเหมือน "ไม่มีสมาชิกผูก" — ไม่บอกว่ามีอยู่) ·
 *   ผู้ถามที่มีสิทธิ์ได้แถวเดิมทุกไบต์ (แถวเก่าสุดที่เขามองเห็น) · `"system"` = งานระบบ ◂
 */
export async function findCustomerByPartyId(
  tenantId: string,
  memberSystemId: string,
  partyId: string,
  viewer?: MemberLinkViewer,
): Promise<{
  id: string;
  memberCode: string | null;
  name: string | null;
  tier: MemberTier;
  totalSpentSatang: number;
  visitCount: number;
} | null> {
  const scope = await memberLinkScope(viewer);
  if (!scope) return null; // ไม่ต้องยิง query เลย
  return tenantDb({ tenantId, systemId: memberSystemId }).customer.findFirst({
    where: { AND: [{ partyId }, scope] },
    select: { id: true, memberCode: true, name: true, tier: true, totalSpentSatang: true, visitCount: true },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * CRM C5.5-fix14 r3 (รีวิว RV14-3) — โมดูลอื่นรวมตัวตน (Party `fromPartyId` → `toPartyId`, เช่นรวมผู้ติดต่อบัญชี):
 * แถวสมาชิกของ Party ที่ถูกรวมทิ้ง **ย้ายตามไป** Party ที่เหลือ ในธุรกรรมของผู้เรียก (กติกา party.mergeParties: "ผู้เรียกย้ายข้อมูลของโมดูลตัวเอง")
 *   - r4 (RV14-14): นับ/ย้ายเฉพาะสมาชิกที่ยังใช้อยู่ (ไม่ใช่ MERGED/CLOSED) — แถวที่ถูกรวมไปแล้ว/ปิด(ลบข้อมูล)แล้วอยู่กับ Party เดิม
 *     (ไม่ใช่ "สมาชิกของคนนี้" อีกต่อไป: MERGED ชี้ไปตัวที่รวมแล้ว · CLOSED = ลบ/ปิดตาม PDPA — ไม่ควรโผล่บนการ์ดของผู้ติดต่อที่เหลือ)
 *     และไม่นับเป็น "มีสมาชิกอยู่แล้ว" บน Party ปลายทาง (สมาชิกที่ปิดแล้วต้องไม่บังสมาชิกตัวจริงของอีกฝั่ง)
 *   - ต่อระบบสมาชิก: Party ปลายทาง**ยังไม่มี**สมาชิกในระบบนั้น ⇒ ย้าย · **มีอยู่แล้ว** ⇒ ไม่แตะทั้งสองแถว (ไม่รวมสมาชิกให้เงียบ ๆ —
 *     สมาชิกของตัวรองยังอยู่กับ Party เดิม เปิดได้จากหน้าสมาชิก; รวมสมาชิกซ้ำเป็นงานของหน้ารวมสมาชิก)
 *   - งานระบบ (ไม่ขึ้นกับผู้กด — ผู้ที่มองไม่เห็นสมาชิกก็ต้องไม่ทำให้ลิงก์หาย) · SQL คำสั่งเดียว (อะตอมมิก · ไม่ผ่าน tenantDb ของผู้เรียก
 *     ที่ผูกระบบของโมดูลอื่นไว้) · คืนจำนวนที่ย้าย — ผู้เรียก**ห้าม**แสดงต่อผู้ใช้ (บอกว่ามีสมาชิกอยู่)
 */
export async function followPartyMerge(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
  tenantId: string,
  fromPartyId: string,
  toPartyId: string,
): Promise<number> {
  if (!tenantId || !fromPartyId || !toPartyId || fromPartyId === toPartyId) return 0;
  return tx.$executeRaw`
    UPDATE "Customer" c SET "partyId" = ${toPartyId}, "updatedAt" = now()
     WHERE c."tenantId" = ${tenantId} AND c."partyId" = ${fromPartyId}
       AND c."status" NOT IN ('MERGED', 'CLOSED')
       AND NOT EXISTS (SELECT 1 FROM "Customer" k WHERE k."tenantId" = ${tenantId} AND k."memberSystemId" = c."memberSystemId" AND k."partyId" = ${toPartyId}
                         AND k."status" NOT IN ('MERGED', 'CLOSED'))`;
}

/**
 * WO 3.3 — บล็อก "เชื่อมกับ › สมาชิก" ของ modal ผู้ติดต่อ (SPEC §7.2 · ภาพ g5)
 * หาสมาชิกที่ "น่าจะเป็นคนเดียวกัน" กับผู้ติดต่อบัญชี จากเบอร์ (ทุกรูปแบบที่ผู้เรียกส่งมา) / อีเมล / partyId
 * อ่านอย่างเดียว · 1 query · จำกัด 5 แถว (แค่พอโชว์การ์ดให้คนกดยืนยัน ไม่ใช่หน้ารายชื่อ)
 * เส้น import account→member อนุมัติไว้แล้วใน fitness.mts (WO 3.2)
 */
/**
 * C5.4 (hunter H2) — "ใครถาม" ของทางที่โมดูลอื่น (บัญชี) อ่าน/ผูกสมาชิก · **fail-closed** (กระจกของ `CrmLinkViewer` ฝั่ง CRM)
 *   - `MemberActor` = คน/คีย์ของทางที่กดได้ ⇒ อ่าน: `canReadMember` + มองเห็นตามขอบเขตสาขา (`briefFor`) · ผูก: `member.customer.update` + มองเห็น
 *   - `null` หรือ **ไม่ส่ง** = ไม่มีสิทธิ์ฝั่งสมาชิก ⇒ ไม่มีแถว / ผูกไม่ได้ · `"system"` = งานระบบที่ต้องประกาศชัด ๆ
 */
export type MemberLinkViewer = import("./access").MemberActor | "system" | null;

// CRM C5.5-G1 ▸ export ให้เครื่องมือรุ่นแรกของผู้ช่วย AI (`ai/tools.ts` customer_search · customer_points) กรองด้วยตัวตัดสินเดียวกัน ◂
export async function visibleCustomerIds(tenantId: string, memberSystemId: string, viewer: import("./access").MemberActor, ids: string[]): Promise<Set<string>> {
  const { canReadMember } = await import("./access");
  if (!canReadMember(viewer) || ids.length === 0) return new Set();
  const { briefFor } = await import("./profile"); // dynamic: profile → service (uniqueMemberCode) = วง import
  const briefs = await briefFor({ tenantId, systemId: memberSystemId, actorUserId: viewer.userId || null }, viewer, ids);
  return new Set(briefs.map((b) => b.id));
}

export async function findCustomersForLink(
  tenantId: string,
  memberSystemId: string,
  keys: { phoneVariants?: string[]; email?: string | null; partyId?: string | null },
  viewer?: MemberLinkViewer,
): Promise<
  { id: string; memberCode: string | null; name: string | null; phone: string | null; email: string | null; partyId: string | null }[]
> {
  const or: Prisma.CustomerWhereInput[] = [];
  const phones = [...new Set((keys.phoneVariants ?? []).map((p) => p.trim()).filter(Boolean))];
  if (phones.length > 0) or.push({ phone: { in: phones } });
  // CRM C5.5-fix2 ▸ hunter 2a (prod-live): `equals … insensitive` = ILIKE — `a_b@`/`%@โดเมน` เคยคืนสมาชิกคนอื่นในบล็อก "คนเดียวกันไหม" ◂
  if (keys.email?.trim()) or.push({ email: ciEquals(keys.email.trim()) });
  if (keys.partyId) or.push({ partyId: keys.partyId });
  if (or.length === 0) return [];
  if (viewer === undefined || viewer === null) return []; // C5.4 (H2): fail-closed
  const rows = await tenantDb({ tenantId, systemId: memberSystemId }).customer.findMany({
    where: { OR: or },
    select: { id: true, memberCode: true, name: true, phone: true, email: true, partyId: true },
    orderBy: { createdAt: "asc" },
    take: 5,
  });
  if (viewer === "system") return rows;
  const visible = await visibleCustomerIds(tenantId, memberSystemId, viewer, rows.map((r) => r.id));
  // native M5a ▸ เห็นเพราะสวิตช์ "เห็นทุกสาขา" ⇒ ชื่อที่เป็นเบอร์/อีเมลปิดบัง (ผู้เรียกเอาไปทำป้าย) · phone/email คงค่าดิบให้ผู้เรียกเทียบเหตุผลเท่านั้น ห้ามส่งออกจอ ◂
  const { ownMemberIds } = await import("./list");
  const { maskContactText } = await import("./contact-mask");
  const own = await ownMemberIds({ tenantId, systemId: memberSystemId }, viewer, [...visible]);
  return rows.filter((r) => visible.has(r.id)).map((r) => (own && !own.has(r.id) && r.name ? { ...r, name: maskContactText(r.name) } : r));
}

/**
 * WO 3.3 — ปุ่ม "ใช่ คนเดียวกัน": ผูกสมาชิกรายนี้เข้ากับ Party เดียวกับผู้ติดต่อบัญชี
 * 🔴 เขียนผ่านฟังก์ชันนี้เท่านั้น (โมดูลอื่นห้าม update Customer ตรง ๆ) · ผูก tenant+ระบบสมาชิกเสมอ
 * คืน true เมื่อมีแถวถูกอัปเดตจริง (id ของร้านอื่น = 0 แถว = false ไม่ใช่ throw — กัน IDOR เงียบ ๆ)
 */
export async function setCustomerPartyId(
  tenantId: string,
  memberSystemId: string,
  customerId: string,
  partyId: string,
  viewer?: MemberLinkViewer,
): Promise<boolean> {
  // C5.4 (hunter H2) — กระจกของ CRM `setContactPartyId`: สิทธิ์ `member.customer.update` + มองเห็น (มองไม่เห็น = false เหมือนไม่มี) ·
  //   ไม่เขียนทับ Party อื่น (หลังตามสายการรวม) = MemberConflictError · เขียนแบบมีเงื่อนไขบน partyId ที่อ่านมา
  if (viewer === undefined || viewer === null) throw new MemberForbiddenError();
  const db = tenantDb({ tenantId, systemId: memberSystemId });
  const row = await db.customer.findFirst({ where: { id: customerId }, select: { id: true, partyId: true, name: true, status: true } });
  if (!row || isErased(row)) return false;
  if (viewer !== "system") {
    if (!(await visibleCustomerIds(tenantId, memberSystemId, viewer, [customerId])).has(customerId)) return false;
    const { hasMemberPerm } = await import("./access");
    if (!hasMemberPerm(viewer, "member.customer.update")) {
      throw new MemberForbiddenError("บัญชีนี้ยังไม่ได้รับสิทธิ์ \"แก้ไขข้อมูลสมาชิก\" — ขอให้เจ้าของร้านเปิดสิทธิ์ให้ แล้วลองอีกครั้ง");
    }
  }
  const conflict = () =>
    new MemberConflictError("สมาชิกรายนี้ผูกกับบุคคลอื่นอยู่แล้ว ระบบจึงไม่ผูกทับให้ — ถ้าเป็นคนเดียวกันจริง ให้รวมรายชื่อซ้ำก่อน แล้วค่อยเชื่อมอีกครั้ง");
  if (row.partyId && row.partyId !== partyId) {
    const [have, want] = await Promise.all([party.resolveCanonical(tenantId, row.partyId), party.resolveCanonical(tenantId, partyId)]);
    if (have !== want) throw conflict();
  }
  const res = await db.customer.updateMany({ where: { id: customerId, partyId: row.partyId, ...NOT_ERASED }, data: { partyId } });
  if (res.count === 0) throw conflict();
  return true;
}

export async function getProfile(tenantId: string, id: string) {
  const customer = await prisma.customer.findFirst({ where: { id, tenantId } });
  if (!customer) return null;
  const activities = await prisma.memberActivity.findMany({
    where: { tenantId, customerId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return { customer, activities };
}
