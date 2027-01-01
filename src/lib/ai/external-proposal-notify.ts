// external-proposal-notify.ts — แจ้งคนที่ "กดอนุมัติได้จริง" เมื่อ AI ภายนอกสร้างข้อเสนอ (มติเจ้าของ 23 ธ.ค. 2026 ข้อ 4 · ใบงาน H1 ข้อ 6 · รอบแก้ H1-R1)
//
// เรียกหลังสร้างข้อเสนอจากทุกประตูของ AI ภายนอก: MCP (`mcp/server.ts` · `modules/account/api/mcp.ts`) และ REST `/api/v1/ai/tools/<name>` — ไม่ขึ้นกับสวิตช์ AI ของเราเอง
// ผู้รับ: ผู้เข้าข่าย → ตรวจด้วย `approvableIdsFor` (กติกาเดียวกับ canApprove ของกล่องรวม) ต้องกดอนุมัติใบใหม่นี้ได้
//   • ห้องของคีย์ API (`k~…`) = OWNER/MANAGER ของร้าน ∪ สมาชิกห้อง (ถ้ามีแถวห้อง) — วันนี้ด่านมองเห็นของห้องคีย์ให้เฉพาะ OWNER ⇒ MANAGER ไม่ผ่านการตรวจ
//   • ห้องของการเชื่อม OAuth (`u~<userId>~…` ที่มีแถวการเชื่อม) = คนที่เชื่อมคนเดียว · ห้องอื่น = ไม่แจ้ง
// กลุ่มที่รวบ ("ห้อง" ของการเชื่อมต่อ): คีย์ = ทุกห้องของคีย์ใบนั้น (ประตู REST เปิดห้องใหม่ทุกคำขอ) · OAuth = ห้องของการเชื่อม
//
// ลำดับ (H1-R1 M1–M3): ใบยังค้างไหม → **จองช่อง 5 นาทีก่อน** (ถังในฐาน — ข้าม instance) → นับยอดใหม่ใต้ล็อกของกลุ่ม แล้วเขียนใบ
//   • ได้ช่อง = หาผู้รับ + เขียนใบในแอป + push · ไม่ได้ช่อง = แก้ยอดใบของช่วงนี้ (ไม่หาผู้รับ ไม่ push) · ไม่พบใบ (ผู้ชนะยังไม่เขียน/ใบหาย) = หาผู้รับ + เขียนใบ ไม่ push
//   • ใบผูกกับกลุ่ม+ช่วงเวลา+ผู้รับ ด้วยรหัสแถวที่คำนวณได้ (`cardPrefix`) — พร้อมกันกี่คำขอก็ใบเดียวต่อคน · ไม่ใช้หัวข้อ/ชื่อหาใบ
//   • ยอดบนใบ/push = จำนวนรายการที่ยังรออยู่ของกลุ่ม ณ ตอนถือล็อก ⇒ คนเขียนสุดท้ายเห็นครบทุกใบที่เกิดก่อนหน้า
// ข้อความมีแค่ชื่อการเชื่อมต่อ (ปิดเบอร์/อีเมล/เลขยาว) + จำนวน — ไม่มีเนื้อข้อเสนอ/ชื่อคน/ยอดเงิน · ค่าตั้งแจ้งเตือนชนิด "approval" = OFF ⇒ ไม่แจ้งเลย
// 🔴 ไม่ throw เด็ดขาด (ข้อเสนอเกิดแล้ว — แจ้งไม่ได้ต้องไม่ทำให้คำตอบล้ม)
import { createHash } from "node:crypto";
import { after } from "next/server";
import { prisma, tenantDb } from "@/lib/core/db";
import { errDetail, logOps } from "@/lib/core/ops";
import { checkRateLimitDb, refundRateLimitDb } from "@/lib/core/rate-limit-db";
import { conversationCreatorOf, likePrefix } from "./conversation-owner";
import { EXTERNAL_NOTICE_ID_PREFIX } from "./external-notice-id"; // H2-R1 ◂
import { isGrantRoom, roomOriginOf } from "./grant-room-origins";
import { confirmKindField } from "./kind-tables";
import { isKeyRoomConversation } from "./key-room-pending";
import { approvableCounts, approvableIdsFor } from "./secretary/inbox";
import { notifyModesFor, notifyUser, type NotifyDeps } from "./secretary/notify";

export const EXTERNAL_PROPOSAL_WINDOW_MS = 5 * 60_000;
export const EXTERNAL_PROPOSAL_TITLE = "มีรายการรออนุมัติ";
/** ลิงก์กล่องรออนุมัติของแอป (push-register.ts รู้จัก) */
export const EXTERNAL_PROPOSAL_LINK = "/secretary/inbox";
const NAME_MAX = 40;

export type ExternalProposalNotice = { tenantId: string; conversationId: string; proposalIds: readonly string[]; planIds?: readonly string[]; post?: NotifyDeps["post"] };

/** ชื่อการเชื่อมต่อที่แสดงบนจอล็อกได้ — คนตั้งเอง/แอปภายนอกส่งมา ⇒ ปิดเบอร์/อีเมล/เลขยาว · บรรทัดเดียว · สั้น */
export function safeConnectionName(raw: string | null | undefined): string {
  // H1-R1 (L1) ▸ อักขระล่องหน (zero-width · soft hyphen · ตัวคุมทิศทาง) ตัดทิ้งก่อน — ไม่งั้นคั่นกลางเบอร์/อีเมลแล้วตัวปิดมองไม่เห็น · ขึ้นบรรทัด/แท็บ = ช่องว่าง ◂
  const clean = String(raw ?? "").replace(/\s+/g, " ").replace(/[\p{C}\p{Default_Ignorable_Code_Point}]+/gu, "");
  // ปิดทั้งก้อน (ตัวปิดของ CRM เหลือเลขท้ายกับโดเมนอีเมลไว้ — ไม่พอสำหรับจอล็อก)
  const s = clean.replace(/\S+@\S+/g, "•••").replace(/\p{Nd}(?:[\s().-]{0,2}\p{Nd}){5,}/gu, "•••").replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, NAME_MAX).join("").trim();
}

const bodyOf = (name: string, n: number) => `AI ภายนอก ${name ? `${name} ` : ""}ส่งรายการรออนุมัติ ${n} รายการ`;

/** กลุ่มที่รวบแจ้งเตือน + เงื่อนไขบทสนทนาของกลุ่ม · null = ไม่ใช่ห้องของ AI ภายนอก (ห้องคีย์ตัดสินจากรหัส · ห้อง OAuth 1 query) */
type Bundle = { id: string; conv: { startsWith: string } | { equals: string }; owner: string | null };
async function bundleOf(tenantId: string, conversationId: string): Promise<Bundle | null> {
  const creator = conversationCreatorOf(conversationId);
  if (creator?.kind === "member") return (await isGrantRoom(tenantId, creator.id, conversationId)) ? { id: conversationId, conv: { equals: conversationId }, owner: creator.id } : null;
  if (creator?.kind !== "apiKey" || !isKeyRoomConversation(conversationId)) return null;
  const prefix = `k~${creator.id}~`;
  return { id: prefix, conv: { startsWith: likePrefix(prefix) }, owner: null };
}

/** ผู้เข้าข่ายก่อนตรวจสิทธิ์ (กว้างกว่าผลจริงได้ แต่ไม่ข้ามร้าน) */
async function candidatesOf(tenantId: string, b: Bundle): Promise<string[]> {
  if (b.owner) return [b.owner];
  const [staff, room] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId, role: { in: ["OWNER", "MANAGER"] }, acceptedAt: { not: null } }, select: { userId: true } }),
    tenantDb({ tenantId }).aiRoomMember.findMany({ where: { room: { conversationId: b.conv } }, select: { userId: true } }),
  ]);
  return [...new Set([...staff, ...room].map((x) => x.userId))];
}

/** รหัสแถวของใบ = กลุ่ม + ช่วงเวลา + ผู้รับ ⇒ พร้อมกันกี่ทางก็แถวเดียว และหาใบของกลุ่มได้โดยไม่ต้องอ่านข้อความ */
const cardPrefix = (tenantId: string, b: Bundle, windowStart: Date) => `${EXTERNAL_NOTICE_ID_PREFIX}${createHash("sha256").update(`${tenantId}\u0000${b.id}\u0000${windowStart.getTime()}`).digest("hex").slice(0, 24)}-`;

/** ถือล็อกของกลุ่ม → นับรายการที่ยังรออยู่ → เขียน (นับหลังได้ล็อก ⇒ ยอดไม่ย้อนกลับเมื่อหลายคำขอเขียนพร้อมกัน) · ไม่มีใบค้าง = 0 ไม่เขียน */
async function underLock(tenantId: string, b: Bundle, write: (tx: Tx, n: number) => Promise<void>): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`approval-notify:${tenantId}:${b.id}`}, 0))`;
    const live = { tenantId, status: "PENDING" as const, expiresAt: { gt: new Date() } };
    const n =
      (await tx.aiProposal.count({ where: { ...live, conversationId: b.conv, OR: [{ resultNote: null }, { NOT: { resultNote: { startsWith: "WORKING#" } } }] } })) +
      (await tx.aiPlan.count({ where: { ...live, conversationId: b.conv } }));
    if (n > 0) await write(tx, n);
    return n;
  });
}
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** แจ้งผู้อนุมัติของข้อเสนอชุดนี้ — คืนรายชื่อคนที่แจ้ง (push หรือแก้ยอดใบเดิม) · ไม่ throw */
export async function notifyExternalProposals(input: ExternalProposalNotice): Promise<{ notified: string[]; pushed: boolean }> {
  const none = { notified: [] as string[], pushed: false };
  const { tenantId, conversationId } = input;
  const idsOf = (l?: readonly string[]) => [...new Set(l ?? [])].filter((x) => typeof x === "string" && x);
  try {
    const ids = idsOf(input.proposalIds);
    const planIds = idsOf(input.planIds);
    if (!tenantId || !conversationId || ids.length + planIds.length === 0) return none;
    const bundle = await bundleOf(tenantId, conversationId);
    if (!bundle) return none;
    // ใบต้องเป็นของร้านและห้องนี้จริง และยังรออยู่ (ผู้เรียกส่งรหัสผิดร้าน/ถูกตัดสินไปแล้ว = ออกทันที ไม่กินช่อง)
    const db = tenantDb({ tenantId });
    const live = { conversationId, status: "PENDING" as const };
    const fresh = new Set([
      ...(ids.length ? await db.aiProposal.findMany({ where: { id: { in: ids }, ...live }, select: { id: true } }) : []),
      ...(planIds.length ? await db.aiPlan.findMany({ where: { id: { in: planIds }, ...live }, select: { id: true } }) : []),
    ].map((r) => r.id));
    if (fresh.size === 0) return none;

    const slotKey = `approval-notify:${bundle.id}`;
    const slot = await checkRateLimitDb(slotKey, { limit: 1, windowMs: EXTERNAL_PROPOSAL_WINDOW_MS });
    // ถังในฐานล่ม (fail-open · ไม่มี windowStart) = ใช้ช่วงคงที่ของนาฬิกา ⇒ ยังได้ใบเดียวต่อช่วง และ notifyUser ยังกันซ้ำในโปรเซส
    const windowStart = slot.windowStart ?? new Date(Math.floor(Date.now() / EXTERNAL_PROPOSAL_WINDOW_MS) * EXTERNAL_PROPOSAL_WINDOW_MS);
    const prefix = cardPrefix(tenantId, bundle, windowStart);

    if (!slot.ok) {
      // อยู่ในช่วงรวบ: แก้ยอดบนใบของช่วงนี้ + กลับเป็นยังไม่อ่าน — ไม่สแกนกล่อง ไม่หาผู้รับใหม่ ไม่ push
      const cards = await prisma.appNotification.findMany({ where: { tenantId, createdAt: { gte: new Date(windowStart.getTime() - EXTERNAL_PROPOSAL_WINDOW_MS) }, id: { startsWith: prefix } }, select: { id: true, recipientUserId: true, body: true } });
      if (cards.length > 0) {
        const modes = await notifyModesFor(tenantId, cards.map((c) => c.recipientUserId ?? ""), "approval");
        const on = cards.filter((c) => c.recipientUserId && modes.get(c.recipientUserId) !== "OFF");
        if (on.length === 0) return none;
        const n = await underLock(tenantId, bundle, async (tx, count) => {
          // ชื่อการเชื่อมต่อเหมือนกันทุกใบของช่วงนี้ — เปลี่ยนเฉพาะตัวเลขท้ายข้อความ
          await tx.appNotification.updateMany({ where: { tenantId, id: { in: on.map((c) => c.id) } }, data: { body: on[0]!.body.replace(/\d+ รายการ$/, `${count} รายการ`), readAt: null } });
        });
        return n > 0 ? { notified: on.map((c) => c.recipientUserId!), pushed: false } : none;
      }
    }

    const candidates = await candidatesOf(tenantId, bundle);
    const can = await approvableIdsFor(tenantId, candidates, bundle.conv);
    const able = candidates.filter((u) => [...fresh].some((id) => can.get(u)?.has(id)));
    const modes = able.length ? await notifyModesFor(tenantId, able, "approval") : new Map<string, string>();
    const recipients = able.filter((u) => modes.get(u) !== "OFF");
    if (recipients.length === 0) {
      if (slot.ok) await refundRateLimitDb(slotKey, slot.windowStart); // ไม่มีผู้รับ = คืนช่อง (ใบถัดไปที่มีผู้รับยัง push ได้)
      return none;
    }
    const name = safeConnectionName((await roomOriginOf(tenantId, bundle.owner ?? "", conversationId))?.name);
    let body = "";
    const n = await underLock(tenantId, bundle, async (tx, count) => {
      body = bodyOf(name, count);
      const rows = recipients.map((u) => ({ id: `${prefix}${u}`, tenantId, recipientUserId: u, title: EXTERNAL_PROPOSAL_TITLE, body }));
      await tx.appNotification.createMany({ data: rows, skipDuplicates: true });
      await tx.appNotification.updateMany({ where: { tenantId, id: { in: rows.map((r) => r.id) } }, data: { body, readAt: null } }); // ใบที่อีกคำขอในช่วงเดียวกันเขียนไว้ก่อน
    });
    if (n === 0) {
      if (slot.ok) await refundRateLimitDb(slotKey, slot.windowStart);
      return none;
    }
    if (!slot.ok) return { notified: recipients, pushed: false };
    const approvals = await approvableCounts(tenantId, recipients).catch(() => null); // badge ของผู้รับทุกคน นับครั้งเดียว
    for (const u of recipients) {
      // notifyUser ไม่ throw · dedupeKey ต่อกลุ่มต่อช่วง (ชั้นที่สองในโปรเซส)
      await notifyUser(u, tenantId, "approval", { title: EXTERNAL_PROPOSAL_TITLE, body, data: { link: EXTERNAL_PROPOSAL_LINK, kind: "approval" } }, { dedupeKey: prefix, approvals: approvals?.get(u), ...(input.post ? { post: input.post } : {}) });
    }
    return { notified: recipients, pushed: true };
  } catch (e) {
    await logOps("WARN", "ai", "external-proposal: แจ้งผู้อนุมัติไม่สำเร็จ", { tenantId, detail: errDetail(e) }).catch(() => {});
    return none;
  }
}

/** แจ้งหลังตอบ (`after()` — ไม่หน่วงคำตอบ) · นอกคำขอ (สคริปต์/ข้อสอบ) `after()` โยน ⇒ รอจนจบ */
export async function scheduleExternalProposalNotice(input: ExternalProposalNotice): Promise<void> {
  try {
    after(() => notifyExternalProposals(input));
  } catch {
    await notifyExternalProposals(input);
  }
}

/** ข้อเสนอชุดนี้มีใบสองชั้นที่ส่งถึงลูกค้าจริงไหม — ประตู MCP และ REST บอก AI ภายนอกเหมือนกัน · อ่านไม่ได้ = ไม่บอก (ข้อเสนอเกิดแล้ว คำตอบต้องไม่ล้ม) */
export async function sendsToCustomer(tenantId: string, proposalIds: readonly string[]): Promise<boolean> {
  if (proposalIds.length === 0) return false;
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({ where: { id: { in: [...proposalIds] } }, select: { kind: true, risk: true, payload: true } }).catch(() => []);
  return rows.some((r) => confirmKindField(r).confirmKind === "send");
}

/** H1-R1 (L5) ▸ รหัสข้อเสนอ/แผนในผลของ runTool (`proposalId` · `proposals[].proposalId` · `planId`) — ไม่มี/ไม่ใช่ JSON = ว่าง */
export function pendingIdsOf(raw: string): { proposalIds: string[]; planIds: string[] } {
  const out = { proposalIds: [] as string[], planIds: [] as string[] };
  try {
    const p = JSON.parse(raw) as Record<string, unknown> | null;
    if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.error === "string") return out;
    const list = Array.isArray(p.proposals) ? p.proposals.map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>).proposalId : null)) : [];
    out.proposalIds = [p.proposalId, ...list].filter((x): x is string => typeof x === "string" && !!x);
    if (typeof p.planId === "string" && p.planId) out.planIds = [p.planId];
  } catch {}
  return out;
}
