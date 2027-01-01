// tools-write-booking.ts — เครื่องมือ "เสนอ" ของนัดหมายและบัตรคิว (MCP batch B · 16 ธ.ค.) · สกิล `booking`
//
// ทุกตัว = ข้อเสนอ (kind ใน kind-tables BATCH_B_KINDS) → คนกดยืนยัน → proposals-batch-b.ts → service ของปุ่มเว็บ
// ด่านผู้เสนอ (นอกจากคีย์ของ kind ที่ tool-access ตรวจแล้ว):
//   นัด  — แถวต้องอยู่ในกิจการที่ผู้เสนอ "เห็นนัด" (apptUnitVisible = ตัวเดียวกับ booking_get_appointment) + `canBookingAction`
//          ของปุ่มนั้นที่สาขานั้น (เปลี่ยนสถานะ = คีย์รายสถานะของ STATUS_KEYS)
//   ร้านรับจอง (วันพิเศษ/บริการ) — กิจการ BOOKING ที่เปิดได้ (requireUnit) + canBookingAction
//   คิว  — กิจการ QUEUE ที่เปิดได้ + `evaluate(queue.ticket.<ปุ่ม>, unitId)` · บัตรระบุด้วยหมายเลขของวันนี้ (แบบ queue_ticket_status)
// สรุปสร้างจากค่าในฐาน (ชื่อลูกค้า/บริการ/เวลา/หมายเลขบัตร) — ไม่ใช้ข้อความของโมเดล

import { card } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { prisma } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { apptUnitVisible, BOOKING_STATUS_FROM, BOOKING_STATUS_TH, closureStateOf, QUEUE_FROM, QUEUE_STATUS_TH, RESCHEDULE_NOTIFY_NOTE } from "./proposals-batch-b";
import type { BatchBKind } from "./kind-tables";
import { maskName } from "./mask-name"; // AIGAP2 ◂
import type { AiTool, ToolCtx } from "./tools";
import { bkkDateTime, hhmm, isDay, json, str, todayBkk, visibleUnitsOf } from "./tools-read-kit";
import { NOT_ALLOWED, PROPOSAL_NOTE, proposeB, proposerMembership, proposerPasses, writeTool } from "./tools-write-kit";

const bookingAccess = () => import("@/lib/modules/booking/access");
const UNIT_ARG = { type: "string", description: "Branch (BusinessUnit id). Needed only when you can see more than one." } as const;

/** "HH:MM" → นาทีจากเที่ยงคืน · ผิดรูป = null */
function minOf(v: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(str(v, 5));
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h <= 24 && mi < 60 && h * 60 + mi <= 1440 ? h * 60 + mi : null;
}

/** กิจการชนิดนี้ที่ผู้เสนอเปิดได้: ระบุ unitId = ต้องเห็น · ไม่ระบุ = ต้องมีอย่างเดียว */
async function pickUnit(ctx: ToolCtx, type: "BOOKING" | "QUEUE", unitId: string): Promise<{ id: string; name: string } | string> {
  const units = await visibleUnitsOf(ctx, type, unitId || undefined);
  const label = type === "BOOKING" ? "ร้านรับจอง" : "จุดออกบัตรคิว";
  if (units.length === 0) return json({ error: unitId ? `ไม่พบ${label}นี้ หรือคุณไม่มีสิทธิ์ดูสาขานี้` : `ยังไม่มี${label}ที่คุณดูได้` });
  if (units.length > 1) return json({ error: `มี${label}มากกว่าหนึ่งแห่ง — ระบุ unitId`, ตัวเลือก: units.slice(0, 20).map((u) => ({ unitId: u.id, ชื่อ: u.name })) });
  return units[0]!;
}

async function loadAppt(ctx: ToolCtx, id: string) {
  if (!id) return null;
  const a = await prisma.appointment.findFirst({
    where: { tenantId: ctx.tenantId, id },
    select: { id: true, unitId: true, status: true, kind: true, startAt: true, staffId: true, customerName: true, service: { select: { name: true } }, staff: { select: { name: true } } },
  });
  if (!a || !(await apptUnitVisible(proposerMembership(ctx), ctx.tenantId, a.unitId))) return null;
  const u = await prisma.businessUnit.findFirst({ where: { tenantId: ctx.tenantId, id: a.unitId }, select: { name: true } });
  return { ...a, unit: { name: u?.name ?? "" } };
}
const NO_APPT = json({ error: "ไม่พบนัดนี้ในสาขาที่คุณดูได้" });

// ─────────────────────────── นัดหมาย ───────────────────────────

const setStatus = writeTool(
  {
    name: "booking_set_appointment_status",
    description: `Propose confirming an appointment (CONFIRMED, from pending) or checking the customer in (ARRIVED, from pending/confirmed/late) (ยืนยันนัด / ลูกค้ามาถึง). Cancel, no-show and done are not offered here. Get appointmentId from booking_appointments. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { appointmentId: { type: "string" }, status: { type: "string", enum: ["CONFIRMED", "ARRIVED"] } },
      required: ["appointmentId", "status"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const status = a.status === "CONFIRMED" || a.status === "ARRIVED" ? a.status : null;
    if (!status) return json({ error: "สถานะต้องเป็น CONFIRMED หรือ ARRIVED" });
    const appt = await loadAppt(ctx, str(a.appointmentId, 60));
    if (!appt) return NO_APPT;
    const { canBookingAction } = await bookingAccess();
    if (!proposerPasses(ctx, (m) => canBookingAction(m, appt.unitId, "setStatusAction", { status }))) return NOT_ALLOWED;
    if (!BOOKING_STATUS_FROM[status].includes(appt.status)) {
      return json({ error: `นัดนี้อยู่ในสถานะ "${BOOKING_STATUS_TH[appt.status] ?? appt.status}" จึงเปลี่ยนเป็น "${BOOKING_STATUS_TH[status]}" ไม่ได้` });
    }
    const summary = card`เปลี่ยนนัดของ ${maskName(appt.customerName)} (${appt.service?.name ?? "บริการ"} ${bkkDateTime(appt.startAt)} · ${appt.unit.name}) จาก "${BOOKING_STATUS_TH[appt.status]}" เป็น "${BOOKING_STATUS_TH[status]}"`;
    return proposeB(ctx, "booking_set_status", summary, { appointmentId: appt.id, unitId: appt.unitId, status, fromStatus: appt.status });
  },
);

const reschedule = writeTool(
  {
    name: "booking_reschedule_appointment",
    description: `Propose moving an appointment to another day/time and optionally another provider (เลื่อนนัด), exactly like dragging it on the shop calendar: opening hours, leave, clashes and resources are checked when confirmed. The system does not message the customer directly (the shop's own automation rules for rescheduled bookings, if any, still run) — tell the user to inform the customer. Check free times with booking_available_slots first. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: {
        appointmentId: { type: "string" },
        date: { type: "string", description: "New date YYYY-MM-DD (Thailand time)." },
        time: { type: "string", description: "New start time HH:MM." },
        staffId: { type: "string", description: "New provider id (booking_list_staff). Absent = keep the current provider." },
      },
      required: ["appointmentId", "date", "time"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const date = str(a.date, 10);
    const startMin = minOf(a.time);
    if (!isDay(date)) return json({ error: "วันที่ต้องเป็น YYYY-MM-DD" });
    if (startMin === null || startMin >= 1440) return json({ error: "เวลาต้องเป็น HH:MM" });
    if (date < todayBkk()) return json({ error: "เลื่อนไปวันที่ผ่านมาแล้วไม่ได้" });
    const appt = await loadAppt(ctx, str(a.appointmentId, 60));
    if (!appt) return NO_APPT;
    const { canBookingAction } = await bookingAccess();
    if (!proposerPasses(ctx, (m) => canBookingAction(m, appt.unitId, "moveAppointmentAction"))) return NOT_ALLOWED;
    if (appt.kind !== "BOOKED" || !["PENDING", "CONFIRMED", "LATE"].includes(appt.status)) {
      return json({ error: `เลื่อนได้เฉพาะนัดล่วงหน้าที่ยังไม่มาถึง (นัดนี้: ${BOOKING_STATUS_TH[appt.status] ?? appt.status})` });
    }
    const staffId = str(a.staffId, 60);
    let staffName = appt.staff?.name ?? null;
    if (staffId) {
      const st = await prisma.bookingStaff.findFirst({ where: { tenantId: ctx.tenantId, unitId: appt.unitId, id: staffId, active: true }, select: { name: true } });
      if (!st) return json({ error: "ไม่พบผู้ให้บริการนี้ในสาขาของนัด" });
      staffName = st.name;
    }
    const summary = card`เลื่อนนัดของ ${maskName(appt.customerName)} (${appt.service?.name ?? "บริการ"} · ${appt.unit.name}) จาก ${bkkDateTime(appt.startAt)}${appt.staff?.name ? ` กับ ${appt.staff.name}` : ""} เป็น ${date} ${hhmm(startMin)}${staffName ? ` กับ ${staffName}` : ""} · ${RESCHEDULE_NOTIFY_NOTE}`;
    return proposeB(ctx, "booking_reschedule", summary, {
      appointmentId: appt.id, unitId: appt.unitId, dateStr: date, startMin, ...(staffId ? { staffId } : {}), expectStartAt: appt.startAt.toISOString(), expectStaffId: appt.staffId,
    });
  },
);

const addClosure = writeTool(
  {
    name: "booking_add_closure",
    description: `Propose a holiday (closed all day) or special opening hours for one date at a booking branch (เพิ่มวันหยุด/เวลาพิเศษ). Replaces an existing special day on that date. Existing appointments on that day are NOT cancelled or notified (the summary says how many there are). ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: {
        unitId: UNIT_ARG,
        date: { type: "string", description: "YYYY-MM-DD." },
        closed: { type: "boolean", description: "true (default) = closed all day; false = open with special hours." },
        open: { type: "string", description: "HH:MM, when closed=false." },
        close: { type: "string", description: "HH:MM, when closed=false." },
        note: { type: "string", description: "Short note shown to staff, e.g. the holiday name." },
      },
      required: ["date"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const date = str(a.date, 10);
    if (!isDay(date)) return json({ error: "วันที่ต้องเป็น YYYY-MM-DD" });
    if (date < todayBkk()) return json({ error: "ตั้งวันพิเศษย้อนหลังไม่ได้" });
    const closed = a.closed !== false;
    const openMin = closed ? null : minOf(a.open);
    const closeMin = closed ? null : minOf(a.close);
    if (!closed && (openMin === null || closeMin === null || openMin >= closeMin)) return json({ error: "เวลาพิเศษต้องมี open และ close (HH:MM) โดย open ก่อน close" });
    const unit = await pickUnit(ctx, "BOOKING", str(a.unitId, 60));
    if (typeof unit === "string") return unit;
    const { canBookingAction } = await bookingAccess();
    if (!proposerPasses(ctx, (m) => canBookingAction(m, unit.id, "addClosureAction"))) return NOT_ALLOWED;
    const [existing, appts] = await Promise.all([
      closureStateOf(ctx.tenantId, unit.id, date),
      prisma.appointment.count({ where: { tenantId: ctx.tenantId, unitId: unit.id, startAt: { gte: new Date(`${date}T00:00:00+07:00`), lt: new Date(new Date(`${date}T00:00:00+07:00`).getTime() + 86_400_000) }, status: { notIn: ["CANCELLED", "NO_SHOW"] } } }),
    ]);
    const note = str(a.note, 200);
    const what = closed ? "ปิดทั้งวัน" : `เปิดพิเศษ ${hhmm(openMin!)}–${hhmm(closeMin!)}`;
    const summary = card`ตั้งวันพิเศษ ${date} ของ ${unit.name}: ${what}${note ? ` (หมายเหตุ: "${note}")` : ""}${existing ? " · แทนค่าเดิมของวันนั้น" : ""}${appts > 0 ? ` · ⚠ วันนั้นมีนัดอยู่ ${appts} รายการ — ระบบไม่ยกเลิกและไม่แจ้งลูกค้าให้` : ""}`;
    // expectClosure = วันพิเศษของวันนั้นตอนเสนอ (null = ไม่มี) — ตอนกดต้องยังเหมือนเดิม ไม่งั้นการ์ด ("แทนค่าเดิม" หรือไม่) ไม่ตรงความจริง
    return proposeB(ctx, "booking_add_closure", summary, { unitId: unit.id, date, closed, ...(closed ? {} : { openMin, closeMin }), ...(note ? { note } : {}), expectClosure: existing });
  },
);

const removeClosure = writeTool(
  {
    name: "booking_remove_closure",
    description: `Propose removing the holiday/special hours of one date at a booking branch (ลบวันหยุด/เวลาพิเศษ) so the normal weekly hours apply again. See booking_closures. Needs a second confirmation. ${PROPOSAL_NOTE}`,
    parameters: { type: "object", properties: { unitId: UNIT_ARG, date: { type: "string", description: "YYYY-MM-DD." } }, required: ["date"], additionalProperties: false },
  },
  async (ctx, a) => {
    const date = str(a.date, 10);
    if (!isDay(date)) return json({ error: "วันที่ต้องเป็น YYYY-MM-DD" });
    const unit = await pickUnit(ctx, "BOOKING", str(a.unitId, 60));
    if (typeof unit === "string") return unit;
    const { canBookingAction } = await bookingAccess();
    if (!proposerPasses(ctx, (m) => canBookingAction(m, unit.id, "removeClosureAction"))) return NOT_ALLOWED;
    const row = await prisma.bookingClosure.findFirst({ where: { tenantId: ctx.tenantId, unitId: unit.id, date }, select: { id: true, closed: true, openMin: true, closeMin: true } });
    if (!row) return json({ error: `${unit.name} ไม่มีวันพิเศษในวันที่ ${date}` });
    const what = row.closed ? "วันหยุด" : `เวลาพิเศษ ${row.openMin != null ? hhmm(row.openMin) : "?"}–${row.closeMin != null ? hhmm(row.closeMin) : "?"}`;
    return proposeB(ctx, "booking_remove_closure", card`ลบ${what}ของวันที่ ${date} (${unit.name}) — กลับไปใช้เวลาทำการปกติ`, { unitId: unit.id, closureId: row.id, date });
  },
);

const NO_SERVICE = json({ error: "ไม่พบบริการนี้ในแคตตาล็อกสินค้า/บริการของร้านรับจองที่คุณดูได้ (ต้องเป็นรายการชนิดบริการที่ยังไม่เก็บถาวร · บริการที่ไม่ได้มาจากแคตตาล็อกเปิด/ปิดได้ที่หน้าตั้งค่าบริการของร้านรับจอง)" });

const serviceOffered = writeTool(
  {
    name: "booking_set_service_offered",
    description: `Propose turning online/staff booking of a catalogue service on or off at one booking branch (เปิด/ปิดรับจองบริการ). Give serviceId from booking_list_services to switch an offered service off, or itemId (a SERVICE item from inventory_search_items) plus unitId to start offering it. Name, price, duration and deposit always come from the catalogue item. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { serviceId: { type: "string" }, itemId: { type: "string" }, unitId: UNIT_ARG, offered: { type: "boolean" } },
      required: ["offered"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    if (typeof a.offered !== "boolean") return json({ error: "ต้องระบุ offered (true/false)" });
    const offered = a.offered;
    const serviceId = str(a.serviceId, 60);
    let unitId = str(a.unitId, 60);
    let itemId = str(a.itemId, 60);
    // ไม่พบ / ไม่ได้มาจากแคตตาล็อก / อยู่สาขาที่มองไม่เห็น = ข้อความเดียวกัน (ไม่บอกว่ามีบริการ id นี้ในสาขาอื่น)
    if (serviceId) {
      const svc = await prisma.bookingService.findFirst({ where: { tenantId: ctx.tenantId, id: serviceId }, select: { unitId: true, itemId: true } });
      if (!svc || !svc.itemId) return NO_SERVICE;
      unitId = svc.unitId;
      itemId = svc.itemId;
    }
    if (!itemId) return json({ error: "ต้องระบุ serviceId หรือ itemId" });
    const unit = await pickUnit(ctx, "BOOKING", unitId);
    if (typeof unit === "string") return serviceId ? NO_SERVICE : unit;
    const { canBookingAction } = await bookingAccess();
    if (!proposerPasses(ctx, (m) => canBookingAction(m, unit.id, "setServiceOfferedAction"))) return NOT_ALLOWED;
    const item = await prisma.invItem.findFirst({ where: { tenantId: ctx.tenantId, id: itemId, kind: "SERVICE", archivedAt: null }, select: { name: true, priceSatang: true, durationMin: true } });
    if (!item) return NO_SERVICE;
    const cur = await prisma.bookingService.findFirst({ where: { tenantId: ctx.tenantId, unitId: unit.id, itemId }, select: { active: true } });
    if ((cur?.active ?? false) === offered) return json({ error: `บริการ "${item.name}" ${offered ? "เปิดรับจอง" : "ปิดรับจอง"}ที่ ${unit.name} อยู่แล้ว` });
    const summary = card`${offered ? "เปิด" : "ปิด"}รับจองบริการ "${item.name}" (${(item.priceSatang / 100).toLocaleString("th-TH")} บาท · ${item.durationMin ?? 30} นาที) ที่ ${unit.name}`;
    return proposeB(ctx, "booking_set_service_offered", summary, { unitId: unit.id, itemId, offered, serviceName: item.name });
  },
);

// ─────────────────────────── บัตรคิว ───────────────────────────

const QUEUE_KEY_OF: Record<string, string> = {
  queue_call_next: "queue.ticket.callNext", queue_recall: "queue.ticket.recall", queue_skip: "queue.ticket.skip", queue_serve: "queue.ticket.serve",
  queue_mark_done: "queue.ticket.done", queue_cancel_ticket: "queue.ticket.cancel", queue_recall_skipped: "queue.ticket.recallSkipped", queue_transfer: "queue.ticket.transfer",
};

/** เคาน์เตอร์ของจุดคิว (ไม่เก็บถาวร) ด้วย id หรือชื่อ */
async function findCounter(tenantId: string, unitId: string, want: string) {
  const { listCounters } = await import("@/lib/modules/queue/service");
  const all = await listCounters({ tenantId, unitId });
  const w = want.trim().toLowerCase();
  const hits = all.filter((c) => c.id === want || c.name.toLowerCase() === w || c.code?.toLowerCase() === w);
  return { hit: hits.length === 1 ? hits[0]! : null, names: all.map((c) => c.name) };
}

/** บัตรคิวของวันนี้ด้วยหมายเลข ในจุดคิวที่ผู้เสนอเห็น (ซ้ำหลายจุด = ขอ unitId) */
async function findTicket(ctx: ToolCtx, number: string, unitId: string) {
  const units = await visibleUnitsOf(ctx, "QUEUE", unitId || undefined);
  if (units.length === 0) return json({ error: unitId ? "ไม่พบจุดออกบัตรคิวนี้ หรือคุณไม่มีสิทธิ์ดูสาขานี้" : "ยังไม่มีจุดออกบัตรคิวที่คุณดูได้" });
  const { businessDateOf } = await import("@/lib/modules/queue/service");
  const rows = await prisma.queueTicket.findMany({
    where: { tenantId: ctx.tenantId, unitId: { in: units.map((u) => u.id) }, businessDate: businessDateOf(), number },
    select: { id: true, unitId: true, number: true, status: true, contactName: true, type: { select: { name: true } }, counter: { select: { name: true } } },
    take: 5,
  });
  if (rows.length === 0) return json({ error: `ไม่พบบัตรคิว ${number} ของวันนี้ในจุดคิวที่คุณดูได้` });
  if (rows.length > 1) return json({ error: `หมายเลข ${number} มีมากกว่าหนึ่งจุดคิว — ระบุ unitId`, ตัวเลือก: rows.map((r) => ({ unitId: r.unitId, จุดคิว: units.find((u) => u.id === r.unitId)?.name ?? null })) });
  const t = rows[0]!;
  return { ...t, unitName: units.find((u) => u.id === t.unitId)?.name ?? "" };
}

function ticketTool(name: string, kind: BatchBKind, verb: string, desc: string, needsCounter: boolean): AiTool {
  return writeTool(
    {
      name,
      description: `${desc} Identify the ticket by today's number as printed (e.g. A012; see queue_board).${needsCounter ? " counter = counter name or id (queue_setup)." : ""} ${PROPOSAL_NOTE}`,
      parameters: {
        type: "object",
        properties: { number: { type: "string" }, unitId: UNIT_ARG, ...(needsCounter ? { counter: { type: "string" } } : {}) },
        required: needsCounter ? ["number", "counter"] : ["number"],
        additionalProperties: false,
      },
    },
    async (ctx, a) => {
      const number = str(a.number, 20).toUpperCase();
      if (!number) return json({ error: "ต้องระบุหมายเลขบัตรคิว" });
      const t = await findTicket(ctx, number, str(a.unitId, 60));
      if (typeof t === "string") return t;
      if (!proposerPasses(ctx, (m) => evaluate(m, { module: "queue", action: QUEUE_KEY_OF[kind]!, unitId: t.unitId }))) return NOT_ALLOWED;
      if (!(QUEUE_FROM[kind] ?? []).includes(t.status)) return json({ error: `บัตร ${t.number} อยู่ในสถานะ "${QUEUE_STATUS_TH[t.status] ?? t.status}" จึง${verb}ไม่ได้` });
      let counter: { id: string; name: string } | null = null;
      if (needsCounter) {
        const c = await findCounter(ctx.tenantId, t.unitId, str(a.counter, 60));
        if (!c.hit) return json({ error: "ไม่พบเคาน์เตอร์นี้ในจุดคิวของบัตร", เคาน์เตอร์ที่มี: c.names.slice(0, 30) });
        counter = c.hit;
      }
      const summary = card`${verb}บัตรคิว ${t.number}${t.type?.name ? ` (${t.type.name})` : ""}${t.contactName ? ` ของ ${t.contactName}` : ""} · ${t.unitName}${counter ? ` → ${counter.name}` : ""} (ตอนนี้: ${QUEUE_STATUS_TH[t.status] ?? t.status})`;
      return proposeB(ctx, kind, summary, { unitId: t.unitId, ticketId: t.id, number: t.number, expectStatus: t.status, ...(counter ? { counterId: counter.id } : {}) });
    },
  );
}

const callNext = writeTool(
  {
    name: "queue_call_next",
    description: `Propose calling the next waiting ticket to a counter (เรียกคิวถัดไป), the same as the counter's Call next button: highest priority first, then oldest. The counter must be open. ${PROPOSAL_NOTE}`,
    parameters: { type: "object", properties: { counter: { type: "string", description: "Counter name or id (queue_setup)." }, unitId: UNIT_ARG }, required: ["counter"], additionalProperties: false },
  },
  async (ctx, a) => {
    const unit = await pickUnit(ctx, "QUEUE", str(a.unitId, 60));
    if (typeof unit === "string") return unit;
    if (!proposerPasses(ctx, (m) => evaluate(m, { module: "queue", action: "queue.ticket.callNext", unitId: unit.id }))) return NOT_ALLOWED;
    const c = await findCounter(ctx.tenantId, unit.id, str(a.counter, 60));
    if (!c.hit) return json({ error: "ไม่พบเคาน์เตอร์นี้", เคาน์เตอร์ที่มี: c.names.slice(0, 30) });
    if (c.hit.status !== "OPEN") return json({ error: `เคาน์เตอร์ ${c.hit.name} ปิดอยู่ — เปิดเคาน์เตอร์ก่อนเรียกคิว` });
    return proposeB(ctx, "queue_call_next", card`เรียกคิวถัดไปที่ ${c.hit.name} (${unit.name})`, { unitId: unit.id, counterId: c.hit.id });
  },
);

/** เครื่องมือเสนอของนัด 5 + คิว 8 — ลงทะเบียนใน tools.ts ด้วย `...bookingWriteTools()` */
export function bookingWriteTools(): AiTool[] {
  return [
    setStatus, reschedule, addClosure, removeClosure, serviceOffered,
    callNext,
    ticketTool("queue_recall_ticket", "queue_recall", "เรียกซ้ำ", "Propose announcing a called ticket again (เรียกซ้ำ).", false),
    ticketTool("queue_skip_ticket", "queue_skip", "ข้าม", "Propose skipping a called ticket whose customer did not come (ข้ามคิว); it can be recalled later with queue_recall_skipped.", false),
    ticketTool("queue_serve_ticket", "queue_serve", "เริ่มให้บริการ", "Propose marking a called ticket as being served (เริ่มให้บริการ).", false),
    ticketTool("queue_mark_done", "queue_mark_done", "ปิดว่าเสร็จ", "Propose marking a called or in-service ticket as done (เสร็จ).", false),
    ticketTool("queue_cancel_ticket", "queue_cancel_ticket", "ยกเลิก", "Propose cancelling a ticket that is waiting, called, being served or skipped (ยกเลิกบัตรคิว). Needs a second confirmation.", false),
    ticketTool("queue_recall_skipped", "queue_recall_skipped", "เรียกกลับ", "Propose calling a skipped ticket again to a counter (เรียกคิวที่ข้ามกลับมา).", true),
    ticketTool("queue_transfer_ticket", "queue_transfer", "โอน", "Propose sending a called or in-service ticket back to waiting for another counter (โอนคิว), keeping its number.", true),
  ];
}
