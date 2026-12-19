// tools-queue.ts — เครื่องมืออ่านของระบบบัตรคิว (MCP batch A · 16 ธ.ค.) · สกิล `booking` (คู่กับ queue_waiting / queue_issue_ticket)
//
// ประตูเว็บที่เลียนแบบ: หน้าคิว `/app/u/[unitSlug]/queue` = `requireUnit` (canAccessUnit) + กิจการชนิด QUEUE เท่านั้น — ไม่มีคีย์อ่าน
//   ⇒ tool-access.ts แถว BRANCH (แบบ queue_waiting) · ขอบเขตแถว = `visibleUnitsOf(ctx, "QUEUE")` (actorBranches)
//   ข้อมูลบนหน้า: กระดาน (getBoard) · ประเภทคิว · เคาน์เตอร์ · ชื่อผู้ติดต่อของบัตรที่กำลังเรียก — ไม่คืนเบอร์/อีเมล/โทเค็นสาธารณะของบัตร
// service ของคิวโหลดตอนเรียก (ทะเบียนต้องโหลดได้ในโหมดไร้ env — F10)

import { prisma } from "@/lib/core/db";
import { QUEUE_STATUS_LABEL } from "@/lib/ui/status-labels";
import type { AiTool, ToolCtx } from "./tools";
import { bkkDateTime, isDay, json, noUnitMessage, readTool, str, unitsPartialNote, visibleUnitsOf } from "./tools-read-kit";

const svc = () => import("@/lib/modules/queue/service");
const UNIT_ARG = { type: "string", description: "Queue point (BusinessUnit id) filter. Absent = every queue point you can see." } as const;
const st = (s: string) => QUEUE_STATUS_LABEL[s] ?? s;
const queueUnits = (ctx: ToolCtx, unitId: string) => visibleUnitsOf(ctx, "QUEUE", unitId || undefined);

const board = readTool(
  {
    name: "queue_board",
    description: "Live queue board for today per queue point (กระดานคิว): counts waiting/serving/done/skipped, each counter with the ticket it is serving, and the waiting and skipped ticket numbers in call order (first 40).",
    parameters: { type: "object", properties: { unitId: UNIT_ARG }, additionalProperties: false },
  },
  async (ctx, a) => {
    const units = await queueUnits(ctx, str(a.unitId, 60));
    if (units.length === 0) return noUnitMessage("จุดออกบัตรคิว", str(a.unitId, 60));
    const { getBoard } = await svc();
    const MAX = 40;
    const out = [];
    for (const u of units) {
      const b = await getBoard({ tenantId: ctx.tenantId, unitId: u.id });
      out.push({
        unitId: u.id,
        จุดคิว: u.name,
        วันที่: b.businessDate,
        จำนวน: { รอ: b.counts.waiting, กำลังให้บริการ: b.counts.serving, เสร็จ: b.counts.done, ข้าม: b.counts.skipped, ทั้งวัน: b.counts.total },
        เคาน์เตอร์: b.counterCards.map((c) => ({
          ชื่อ: c.counter.name,
          สถานะ: c.counter.status === "OPEN" ? "เปิด" : "ปิด",
          ...(c.current ? { บัตรปัจจุบัน: c.current.number, สถานะบัตร: st(c.current.status), ...(c.current.contactName ? { ชื่อ: c.current.contactName } : {}) } : {}),
        })),
        คิวรอ: b.waiting.slice(0, MAX).map((t) => ({ หมายเลข: t.number, ประเภท: t.type?.name ?? null })),
        ...(b.waiting.length > MAX ? { คิวรอถูกตัด: true } : {}),
        ข้ามไว้: b.skipped.slice(0, MAX).map((t) => t.number),
      });
    }
    return json({ กระดานคิว: out, ...unitsPartialNote(units) });
  },
);

const setup = readTool(
  {
    name: "queue_setup",
    description: "Queue types and counters per queue point (ประเภทคิว/เคาน์เตอร์): type name, ticket prefix, priority, online/kiosk issuing, average service minutes; counter name, open/closed and which types it serves.",
    parameters: { type: "object", properties: { unitId: UNIT_ARG }, additionalProperties: false },
  },
  async (ctx, a) => {
    const units = await queueUnits(ctx, str(a.unitId, 60));
    if (units.length === 0) return noUnitMessage("จุดออกบัตรคิว", str(a.unitId, 60));
    const { listTypes, listCounters } = await svc();
    const out = [];
    for (const u of units) {
      const qctx = { tenantId: ctx.tenantId, unitId: u.id };
      const [types, counters] = await Promise.all([listTypes(qctx), listCounters(qctx)]);
      out.push({
        unitId: u.id,
        จุดคิว: u.name,
        ประเภทคิว: types.map((t) => ({ ชื่อ: t.name, prefix: t.prefix, ลำดับความสำคัญ: t.priority, ออกบัตรออนไลน์: t.onlineIssuable, ออกจากตู้: t.kioskIssuable, นาทีเฉลี่ย: t.avgServiceMinFallback, ...(t.status !== "ACTIVE" ? { สถานะ: t.status === "HIDDEN" ? "ซ่อน" : t.status } : {}) })),
        เคาน์เตอร์: counters.map((c) => ({ ชื่อ: c.name, รหัส: c.code, สถานะ: c.status === "OPEN" ? "เปิด" : "ปิด", รับประเภท: c.types.map((x) => x.type.name) })),
      });
    }
    return json({ ตั้งค่าคิว: out, ...unitsPartialNote(units) });
  },
);

const ticketStatus = readTool(
  {
    name: "queue_ticket_status",
    description: "Status of one of today's queue tickets by its number (e.g. A012): status, type, counter, issue/call times, how many are ahead and a rough wait estimate while waiting.",
    parameters: { type: "object", properties: { number: { type: "string", description: "Ticket number as printed, e.g. A012." }, unitId: UNIT_ARG }, required: ["number"], additionalProperties: false },
  },
  async (ctx, a) => {
    const number = str(a.number, 20).toUpperCase();
    if (!number) return json({ error: "ต้องระบุหมายเลขบัตรคิว" });
    const units = await queueUnits(ctx, str(a.unitId, 60));
    if (units.length === 0) return noUnitMessage("จุดออกบัตรคิว", str(a.unitId, 60));
    const { businessDateOf, getTicketStatus } = await svc();
    const day = businessDateOf();
    const rows = await prisma.queueTicket.findMany({
      where: { tenantId: ctx.tenantId, unitId: { in: units.map((u) => u.id) }, businessDate: day, number },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { type: { select: { name: true } }, counter: { select: { name: true } } },
    });
    if (rows.length === 0) return json({ ข้อความ: `ไม่พบบัตรคิว ${number} ของวันนี้ (${day}) ในจุดคิวที่คุณดูได้` });
    const unitName = new Map(units.map((u) => [u.id, u.name]));
    const out = [];
    for (const t of rows) {
      // ลำดับ/เวลารอ = ตัวคำนวณเดียวกับหน้าสถานะบัตรของลูกค้า (getTicketStatus) — ใช้โทเค็นภายในเซิร์ฟเวอร์เท่านั้น ไม่คืนออกไป
      const live = t.status === "WAITING" ? await getTicketStatus(t.unitId, t.publicToken) : null;
      out.push({
        หมายเลข: t.number,
        จุดคิว: unitName.get(t.unitId) ?? null,
        สถานะ: st(t.status),
        ประเภท: t.type?.name ?? null,
        ...(t.counter ? { เคาน์เตอร์: t.counter.name } : {}),
        ออกบัตร: bkkDateTime(t.createdAt),
        ...(t.calledAt ? { เรียก: bkkDateTime(t.calledAt) } : {}),
        ...(t.doneAt ? { เสร็จ: bkkDateTime(t.doneAt) } : {}),
        ...(live ? { คิวข้างหน้า: live.position, ประมาณนาที: live.estimateMin } : {}),
        ...(t.contactName ? { ชื่อ: t.contactName } : {}),
      });
    }
    return json({ วันที่: day, บัตรคิว: out, ...unitsPartialNote(units) });
  },
);

const todayStats = readTool(
  {
    name: "queue_day_stats",
    description: "Queue numbers for one business day per queue point (สถิติคิวรายวัน): tickets by status, by type and by channel, and average minutes from issue to call for called tickets. Default today.",
    parameters: { type: "object", properties: { date: { type: "string", description: "YYYY-MM-DD. Absent = today." }, unitId: UNIT_ARG }, additionalProperties: false },
  },
  async (ctx, a) => {
    const units = await queueUnits(ctx, str(a.unitId, 60));
    if (units.length === 0) return noUnitMessage("จุดออกบัตรคิว", str(a.unitId, 60));
    const { businessDateOf } = await svc();
    const day = isDay(a.date) ? a.date : businessDateOf();
    // MCP batch A fix ▸ นับในฐาน (groupBy/aggregate) แทนการอ่านทีละแถว — อ่านอย่างเดียว · ไม่มีเพดานแถว ◂
    const out = [];
    for (const u of units) {
      const where = { tenantId: ctx.tenantId, unitId: u.id, businessDate: day };
      const [byS, byT, byC, avg] = await Promise.all([
        prisma.queueTicket.groupBy({ by: ["status"], where, _count: { _all: true } }),
        prisma.queueTicket.groupBy({ by: ["typeId"], where, _count: { _all: true } }),
        prisma.queueTicket.groupBy({ by: ["channel"], where, _count: { _all: true } }),
        prisma.$queryRaw<{ avg_min: number | null }[]>`SELECT AVG(EXTRACT(EPOCH FROM ("calledAt" - "createdAt")) / 60.0)::float8 AS avg_min FROM "QueueTicket" WHERE "tenantId" = ${ctx.tenantId} AND "unitId" = ${u.id} AND "businessDate" = ${day} AND "calledAt" IS NOT NULL`,
      ]);
      const typeIds = byT.map((r) => r.typeId);
      const typeName = new Map((typeIds.length ? await prisma.queueType.findMany({ where: { tenantId: ctx.tenantId, id: { in: typeIds } }, select: { id: true, name: true } }) : []).map((t) => [t.id, t.name]));
      const byStatus: Record<string, number> = {};
      const byType: Record<string, number> = {};
      const byChannel: Record<string, number> = {};
      let total = 0;
      for (const r of byS) {
        byStatus[st(r.status)] = (byStatus[st(r.status)] ?? 0) + r._count._all;
        total += r._count._all;
      }
      for (const r of byT) {
        const tn = typeName.get(r.typeId) ?? "ไม่ระบุ";
        byType[tn] = (byType[tn] ?? 0) + r._count._all;
      }
      for (const r of byC) byChannel[r.channel] = (byChannel[r.channel] ?? 0) + r._count._all;
      const avgMin = avg[0]?.avg_min;
      out.push({ unitId: u.id, จุดคิว: u.name, ทั้งหมด: total, ตามสถานะ: byStatus, ตามประเภท: byType, ตามช่องทาง: byChannel, รอเฉลี่ยนาที: typeof avgMin === "number" && Number.isFinite(avgMin) ? Math.round(avgMin * 10) / 10 : null });
    }
    return json({ วันที่: day, สถิติคิว: out, ...unitsPartialNote(units) });
  },
);

/** เครื่องมืออ่านของระบบบัตรคิว 4 ตัว — ลงทะเบียนใน tools.ts ด้วย `...queueReadTools()` */
export function queueReadTools(): AiTool[] {
  return [board, setup, ticketStatus, todayStats];
}
