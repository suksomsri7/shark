// erase-hold.ts — "ผู้ติดต่อคนนี้รอลบข้อมูลส่วนบุคคลอยู่ไหม" + การตรวจ/ปิดแถวคำขอใต้ล็อก (ใบ ง-E1/E2)
//
// แหล่งความจริง = แถว `CrmImportJob` kind CONTACT_ERASE ที่ยังไม่จบ (`ERASE_OPEN_STATUSES`) — ไม่มีธงบนแถวผู้ติดต่อ ⇒ ยกเลิกแล้วทุกอย่างกลับเอง
// 🔴 ลำดับล็อก: แถวผู้ติดต่อก่อน แล้วค่อยแถวคำขอ — ตัวเขียนที่ต้องกันชนถือล็อกแถวผู้ติดต่อก่อนเรียก `awaitingEraseIds(…, tx)`
// แยกไฟล์จาก erase-wait.ts/privacy.ts เพราะบริการผู้ติดต่อ/ลำดับ/พอร์ทัลถามที่นี่ และ privacy.ts import บริการเหล่านั้น (กันวง)
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { CONTACT_ERASE_KIND, ERASE_OPEN_STATUSES } from "./privacy-shared";

type Tx = Prisma.TransactionClient;
const OPEN: string[] = [...ERASE_OPEN_STATUSES];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** ข้อความปฏิเสธเดียวกันทุกทาง — `what` = สิ่งที่ผู้ใช้กำลังทำ */
export const eraseHoldMessage = (what: string): string => `ผู้ติดต่อนี้อยู่ระหว่างรอลบข้อมูลส่วนบุคคล จึง${what}ไม่ได้ — ยกเลิกคำขอลบก่อน แล้วลองอีกครั้ง`;

/** ผู้ติดต่อในชุดนี้ที่มีคำขอลบค้างอยู่ (ขอบเขตร้าน) */
export async function awaitingEraseIds(tenantId: string, ids: readonly (string | null | undefined)[], db: Pick<Tx, "$queryRaw"> = prisma): Promise<Set<string>> {
  const want = [...new Set(ids.filter((x): x is string => typeof x === "string" && !!x))];
  if (!tenantId || want.length === 0) return new Set();
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT j."options"->>'contactId' AS "id" FROM "CrmImportJob" j
     WHERE j."tenantId" = ${tenantId} AND j."kind" = ${CONTACT_ERASE_KIND} AND j."status" = ANY(${OPEN}::text[])
       AND j."options"->>'contactId' = ANY(${want}::text[])`;
  return new Set(rows.map((r) => r.id));
}

export async function isAwaitingErase(tenantId: string, contactId: string): Promise<boolean> {
  return (await awaitingEraseIds(tenantId, [contactId])).has(contactId);
}

/** ล็อกแถวผู้ติดต่อแบบใช้ร่วม (ชนกับ FOR UPDATE ของการขอลบ/ลบจริง · ไม่ชนกันเอง) */
export async function holdContactInTx(tx: Tx, tenantId: string, contactId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${contactId} AND "tenantId" = ${tenantId} FOR SHARE`;
}

/** แจ้งในแอปถึงเจ้าของร้านทุกคน (+ คนที่เกี่ยวข้อง: ผู้ดูแลผู้ติดต่อ · ผู้ขอเดิม — เฉพาะที่ยังเป็นคนของร้าน) ใน tx เดียวกับเหตุการณ์ — 🔴 ห้ามมีชื่อ/เบอร์ลูกค้าในข้อความ (X8) */
export async function notifyEraseInTx(tx: Tx, tenantId: string, also: readonly (string | null | undefined)[], title: string, body: string): Promise<void> {
  const ids = also.filter((x): x is string => !!x);
  const people = await tx.membership.findMany({
    where: { tenantId, acceptedAt: { not: null }, OR: [{ role: "OWNER" }, ...(ids.length ? [{ userId: { in: ids } }] : [])] },
    select: { userId: true },
  });
  const to = [...new Set(people.map((p) => p.userId))];
  if (to.length) await tx.appNotification.createMany({ data: to.map((recipientUserId) => ({ tenantId, recipientUserId, title, body })) });
}

// ───────────────────────── ใบจองของตัวรัน ─────────────────────────

/** คำขอที่ตัวรันจองแล้ว + ค่าที่จดไว้ตอนขอ · `lease` = ค่า leaseUntil ที่รอบนี้ตั้ง (นาฬิกาไม่อยู่ในนี้ — ตรวจกับเวลาจริงใต้ล็อก) */
export type EraseClaim = {
  jobId: string;
  tenantId: string;
  systemId: string;
  contactId: string;
  requestedById: string | null;
  reason: string;
  memberAllowed: boolean;
  memberCustomerIds: string[];
  lease: Date;
};
/** เหตุที่ไม่ลบ: CANCELLED ถูกยกเลิก · LOST ใบจองไม่ใช่ของรอบนี้แล้ว · NOT_DUE ยังไม่ถึงกำหนด · ALREADY_ERASED ถูกลบไปแล้วจากทางอื่น · HELD (อายุเก็บ) มีคำขอรออยู่ */
export type EraseStop = "CANCELLED" | "LOST" | "NOT_DUE" | "ALREADY_ERASED" | "HELD";

/** กำหนดลบของแถวคำขอ (อ่านไม่ออก = null — ถือว่ายังไม่ถึงกำหนดเสมอ) */
export function dueAtOf(options: unknown): Date | null {
  const raw = isObj(options) ? options.dueAt : null;
  const t = typeof raw === "string" ? Date.parse(raw) : Number.NaN;
  return Number.isNaN(t) ? null : new Date(t);
}

/**
 * 🔴 นาฬิกาของข้อสอบเท่านั้น: `deps.__testClock` — ทางเดียวที่ระยะรอ 7 วันใช้เวลาอื่นนอกจากเวลาจริง · ไม่อยู่ในชนิดของ deps ใด
 * ⇒ ผู้เรียกปกติส่งไม่ได้โดยไม่ตั้งใจ · บนเซิร์ฟเวอร์จริง (NODE_ENV production) ไม่มีผล · ตัวรันรับเฉพาะเมื่อระบุ `tenantIds` ด้วย
 */
export function eraseTestClock(deps: unknown): Date | null {
  if (process.env.NODE_ENV === "production" || !isObj(deps)) return null;
  const t = deps.__testClock;
  return t instanceof Date && !Number.isNaN(t.getTime()) ? t : null;
}

/** ตรวจใบจองใต้ล็อกแถวคำขอ (ผู้เรียกถือ FOR UPDATE ของแถวผู้ติดต่อแล้ว) — null = ลบได้ · `now` = เวลาจริงตอนได้ล็อก */
export async function checkEraseClaimInTx(tx: Tx, claim: EraseClaim, now: Date): Promise<EraseStop | null> {
  await tx.$queryRaw`SELECT "id" FROM "CrmImportJob" WHERE "id" = ${claim.jobId} FOR UPDATE`;
  const job = await tx.crmImportJob.findFirst({
    where: { id: claim.jobId, tenantId: claim.tenantId, systemId: claim.systemId, kind: CONTACT_ERASE_KIND },
    select: { status: true, leaseUntil: true, options: true },
  });
  if (!job) return "LOST";
  if (job.status === "CANCELLED") return "CANCELLED";
  if (job.status !== "RUNNING" || job.leaseUntil?.getTime() !== claim.lease.getTime()) return "LOST";
  if (!isObj(job.options) || job.options.contactId !== claim.contactId) return "LOST";
  const due = dueAtOf(job.options);
  return due && due.getTime() <= now.getTime() ? null : "NOT_DUE";
}

/**
 * ปิดคำขอที่ค้างของผู้ติดต่อชุดนี้เป็น DONE ใน tx ของการลบ + ล้างเหตุผลที่พิมพ์ไว้ (มักมีข้อมูลลูกค้า) ออกจากทุกคำขอของเขา
 * ผู้เรียกถือ FOR UPDATE ของแถวผู้ติดต่อแล้ว · ล็อกแถวคำขอเรียง id
 */
export async function closeEraseRequestsInTx(tx: Tx, a: { tenantId: string; systemId: string; contactIds: readonly string[]; closedBy: string; at: Date }): Promise<void> {
  const at = Prisma.sql`(${a.at.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
  const mine = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "CrmImportJob"
     WHERE "tenantId" = ${a.tenantId} AND "systemId" = ${a.systemId} AND "kind" = ${CONTACT_ERASE_KIND} AND "options"->>'contactId' = ANY(${[...a.contactIds]}::text[])
     ORDER BY "id" FOR UPDATE`;
  if (mine.length === 0) return;
  const ids = mine.map((r) => r.id);
  await tx.$executeRaw`
    UPDATE "CrmImportJob" SET "status" = 'DONE', "leaseUntil" = NULL, "error" = NULL, "finishedAt" = ${at}, "updatedAt" = ${at},
           "result" = (CASE WHEN jsonb_typeof("result") = 'object' THEN "result" ELSE '{}'::jsonb END) || jsonb_build_object('closedBy', ${a.closedBy}::text)
     WHERE "id" = ANY(${ids}::text[]) AND "status" = ANY(${OPEN}::text[])`;
  await tx.$executeRaw`UPDATE "CrmImportJob" SET "options" = "options" - 'reason' WHERE "id" = ANY(${ids}::text[])`;
}
