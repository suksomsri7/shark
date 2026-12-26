// lost-answer.ts — ส่งรหัสเดิมซ้ำหลัง "งานสำเร็จแล้วแต่คำตอบหาย" ต้องได้ผลเดิม ไม่ใช่ 409 `idempotency_outcome_unknown` (native M5b รอบแก้ที่หนึ่ง · P3)
//
// แถวกันซ้ำของแกนกลางไม่รู้ว่างานสำเร็จไหมเมื่อเครื่องตาย/ฐานหลุดหลังบริการ commit: ตอบ "กำลังทำอยู่" 6 นาที แล้ว "ไม่รู้ผล — ส่งใหม่ด้วยรหัสใหม่" 24 ชม.
// ⇒ หน้าร้านทำตามแล้วขายซ้ำ เก็บเงินลูกค้าสองรอบ · บริการของชุดนี้กันซ้ำเองด้วยรหัสเดียวกัน จึงตอบแทนได้ว่าเกิดแล้วหรือยัง
// วิธี: ก่อนถึงแถวกันซ้ำ (guard ของทางเข้าแอป) ถ้าแถวของรหัสนี้ค้างไม่มีผล/ไม่รู้ผล **และ** บริการมีผลของรหัสนี้แล้ว → เติมผลนั้นลงแถวเดิม
//   แล้วให้แกนกลางตอบซ้ำตามปกติ (ยังตรวจว่าเนื้อคำขอตรงกัน) · ค่าที่คืนครั้งเดียว (PIN · เลขเต็ม) ไม่มีในผลที่เติม
// 🔴 บริการยังไม่มีผล = ไม่แตะแถว (คำขอเดิมอาจยังวิ่งอยู่ หรือไม่เคยเกิด — ห้ามเดา)
// 🔴 เฉพาะทางเข้าแอป — คีย์ API ไม่มี guard ก่อนแถวกันซ้ำ (คำขอถึงฐานใน REQUESTS.md)

import { createHash } from "node:crypto";
import type { AppGuard } from "@/lib/api/app-access";
import { idempotencyOwnerOf } from "@/lib/api/actor";
import { okBody } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";

type Ctx = Parameters<AppGuard>[0];

/** สูตรเดียวกับ `serviceIdempotencyKey` ของ `lib/api/dispatch.ts` (ทางเข้าแอป) — เพี้ยนไป = หาแถวไม่เจอ คำตอบกลับเป็นแบบเดิม (ข้อสอบ M5B-7.16) */
const serviceKeyOf = (owner: string, systemId: string, raw: string): string => `app-${createHash("sha256").update(`${owner}:${systemId}:${raw}`).digest("hex").slice(0, 40)}`;

const isUnknown = (body: unknown): boolean => (body as { error?: { code?: unknown } } | null)?.error?.code === "idempotency_outcome_unknown";

export async function restoreLostAnswer({ actor, idempotencyKey, requestId }: Ctx, resultOf: (key: string) => Promise<Record<string, unknown> | null>): Promise<void> {
  const owner = idempotencyOwnerOf(actor);
  if (actor.via !== "app" || !owner || !idempotencyKey) return;
  const db = tenantDb({ tenantId: actor.tenantId });
  const open = (await db.apiIdempotency.findMany({
    where: { keyId: owner, expiresAt: { gt: new Date() }, OR: [{ status: null }, { status: 409 }] },
    select: { id: true, idemKey: true, status: true, responseJson: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  })) as { id: string; idemKey: string; status: number | null; responseJson: unknown; createdAt: Date }[];
  const row = open.find((r) => serviceKeyOf(owner, actor.systemId, r.idemKey) === idempotencyKey);
  if (!row || (row.status !== null && !isUnknown(row.responseJson))) return;
  const data = await resultOf(idempotencyKey);
  if (!data) return;
  // เทียบสถานะเดิมในคำสั่งเขียน: คำขอแรกที่ยังวิ่งอยู่เขียนผลจริงไปก่อน = ไม่ทับ
  await db.apiIdempotency.updateMany({
    where: { id: row.id, status: row.status, createdAt: row.createdAt },
    data: { status: 200, responseJson: JSON.parse(JSON.stringify(okBody(data, requestId))) as never },
  });
}
