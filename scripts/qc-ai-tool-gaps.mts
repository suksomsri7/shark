// QC — ช่องสิทธิ์ 3 เรื่องของเครื่องมือ AI (ใบงาน AIGAP · 27 ธ.ค. 2026)
//
// สัญญาที่ข้อสอบนี้พิสูจน์ (ทุกข้อลบมีตัวคุมบวก — คนที่ควรทำได้ยังทำได้และได้ข้อมูลจริง):
//   [AIGAP-1] low_stock — อ่านได้เฉพาะคนที่เปิดหน้าคลังได้ (`canReadInventory` · ตัวเดียวกับ inventory/guard.ts และ inventory_*)
//   [AIGAP-2] today_appointments · upcoming_schedule (ส่วนนัด) — กิจการคิวแถวเดียวต้องผ่าน `lineAccess(m).view` แบบ booking_appointments ·
//             ส่วนเข้าพัก/วันลาของ upcoming_schedule ไม่เปลี่ยน
//   [AIGAP-3] ข้อเสนอ booking_create_appointment · queue_issue_ticket — คนยืนยันทำได้เฉพาะสาขาที่ปุ่มเว็บให้ทำ
//             (canBookingAction bookForCustomerAction · queue.ticket.issue @unit) · ข้อความไม่เปิดชื่อสาขาที่เข้าไม่ได้ ·
//             ครอบ executeProposal (คนกด) · runKind · executePlan
//
// ทางเรียก = ของจริง: เครื่องมือผ่าน `runTool` (ตัวเดียวกับ MCP/REST/แชท · ส่ง access จาก getAccess) · ข้อเสนอสร้างด้วยเครื่องมือเองแล้วยืนยันด้วย executeProposal
//   รอบ 2: ชื่อสาขาซ้อนกันไม่ลงผิดสาขา · ร้านหลายสาขาต้องระบุ · บอกชื่อสาขาบนการ์ด/ผล · คนไม่มีสิทธิ์กดแล้วใบยังรอ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh --vps qc qc-ai-tool-gaps (ฐาน QC เท่านั้น)
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-tool-gaps"); // 🔴 กัน prod

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const ta = await import("@/lib/ai/tool-access");
const actorMod = await import("@/lib/ai/actor");
const props = await import("@/lib/ai/proposals");
const plans = await import("@/lib/ai/plans");
const owner$ = await import("@/lib/ai/conversation-owner");
const mcp = await import("@/lib/mcp/tools");
const { getAccess } = await import("@/lib/ai/secretary/access");
const { canReadInventory } = await import("@/lib/core/rbac");

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "", sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ได้: ${(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 500)}`}`);
};

type M = { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, unknown> };
type Actor = Parameters<typeof tools.runTool>[0]["actor"];
type J = Record<string, unknown>;
const parse = (s: string): J => {
  try {
    return JSON.parse(s) as J;
  } catch {
    return {};
  }
};
const isErr = (s: string) => typeof parse(s).error === "string";

// ชื่อเป็นตัวอักษรล้วน — ตัวปิดเลขยาวของ runTool ต้องไม่ทำให้ "ไม่เห็นชื่อ" กลายเป็นผ่านปลอม
const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const DAY = 86_400_000;
const bkkDay = (n: number) => new Date(Date.now() + 7 * 3_600_000 + n * DAY).toISOString().slice(0, 10);
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
let tid = "";

try {
  // ═════════════════════════ ตั้งร้าน ═════════════════════════
  const t = await prisma.tenant.create({ data: { name: "QC AIGAP", slug: `qc-aigap-${stamp}` } });
  tid = t.id;
  const mkUnit = (type: "BOOKING" | "QUEUE" | "HOTEL" | "CLINIC", name: string) =>
    prisma.businessUnit.create({ data: { tenantId: tid, type, name, slug: `aigap-${type.toLowerCase()}-${stamp}-${Math.random().toString(36).slice(2, 7)}` } });
  // ลำดับการสร้าง = ลำดับใน resolveUnit (createdAt)
  const bkA = await mkUnit("BOOKING", "นัดเหนือ");
  const bkB = await mkUnit("BOOKING", "นัดใต้ลับ"); // กิจการแบบเดิม คนละสาขา (ข้อเสนอ)
  const bkL = await mkUnit("BOOKING", "นัดแถวเดียว"); // เปิดคิวแถวเดียว (การอ่าน)
  const qA = await mkUnit("QUEUE", "คิวเหนือ");
  const qB = await mkUnit("QUEUE", "คิวใต้ลับ");
  // ชื่อซ้อนกัน (รอบ 2) — "สาขา 10" เกิดก่อน "สาขา 1": จับแบบบางส่วนตัวแรกจะได้ผิดสาขาแม้เจ้าของพิมพ์ชื่อตรงตัว
  const bk10 = await mkUnit("BOOKING", "สาขา 10");
  const bk1 = await mkUnit("BOOKING", "สาขา 1");
  const q10 = await mkUnit("QUEUE", "สาขา 10");
  const q1 = await mkUnit("QUEUE", "สาขา 1");
  // รอบ 3 — "สาขา 2" ปิดไปแล้ว (ARCHIVED) เหลือ "สาขา 20" · สองสาขาชื่อเดียวกัน
  const mkClosed = async (type: "BOOKING" | "QUEUE", name: string) => prisma.businessUnit.update({ where: { id: (await mkUnit(type, name)).id }, data: { status: "ARCHIVED" } });
  await mkClosed("BOOKING", "สาขา 2");
  const bk20 = await mkUnit("BOOKING", "สาขา 20");
  const bkD1 = await mkUnit("BOOKING", "ชื่อซ้ำกัน");
  const bkD2 = await mkUnit("BOOKING", "ชื่อซ้ำกัน");
  await mkClosed("QUEUE", "สาขา 2");
  const q20 = await mkUnit("QUEUE", "สาขา 20");
  const qD1 = await mkUnit("QUEUE", "ชื่อซ้ำกัน");
  const qD2 = await mkUnit("QUEUE", "ชื่อซ้ำกัน");
  const hotel = await mkUnit("HOTEL", "ที่พักรวม");
  const roomType = await prisma.hotelRoomType.create({ data: { tenantId: tid, unitId: hotel.id, name: "ห้องวิว" } });

  const seat: Record<string, { svc: string; staff: string }> = {};
  for (const u of [bkA, bkB, bkL, bk10, bk1, bk20, bkD1, bkD2]) {
    const s = await prisma.bookingService.create({ data: { tenantId: tid, unitId: u.id, name: "ตัดผม", durationMin: 30, priceSatang: 50000, depositSatang: 10000 } });
    const f = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: u.id, name: "ช่างกลาง" } });
    seat[u.id] = { svc: s.id, staff: f.id };
  }
  for (const u of [qA, qB, q10, q1, q20, qD1, qD2]) await prisma.queueType.create({ data: { tenantId: tid, unitId: u.id, code: "GENERAL", name: "ทั่วไป", prefix: "A" } });

  const appt = (unitId: string, name: string, day: string, o: { status?: "CONFIRMED" | "CANCELLED"; depositSatang?: number; hhmm?: string } = {}) =>
    prisma.appointment.create({
      data: {
        tenantId: tid, unitId, staffId: seat[unitId]!.staff, serviceId: seat[unitId]!.svc, startAt: at(day, o.hhmm ?? "12:00"), endAt: at(day, "23:00"),
        customerName: name, customerPhone: "081-234-5678", status: o.status ?? "CONFIRMED", depositSatang: o.depositSatang ?? 0,
      },
    });
  await appt(bkA.id, "วันนี้ลูกค้าเหนือ", bkkDay(0));
  await appt(bkL.id, "วันนี้ลูกค้าแถวเดียว", bkkDay(0));
  await appt(bkL.id, "วันนี้ยกเลิกแถวเดียว", bkkDay(0), { status: "CANCELLED", depositSatang: 10000, hhmm: "13:00" });
  await appt(bkA.id, "พรุ่งนี้ลูกค้าเหนือ", bkkDay(1));
  await appt(bkL.id, "พรุ่งนี้ลูกค้าแถวเดียว", bkkDay(1));
  await appt(bkL.id, "พรุ่งนี้ยกเลิกแถวเดียว", bkkDay(1), { status: "CANCELLED", depositSatang: 10000, hhmm: "13:00" });
  await prisma.hotelReservation.create({
    data: { tenantId: tid, unitId: hotel.id, roomTypeId: roomType.id, guestName: "แขกพักจริง", checkInDate: new Date(`${bkkDay(2)}T00:00:00Z`), checkOutDate: new Date(`${bkkDay(3)}T00:00:00Z`), code: `AIGAP${stamp}`.toUpperCase().slice(0, 16) } as never,
  });
  const hr = await prisma.appSystem.create({ data: { tenantId: tid, type: "HR", name: "พนักงาน" } });
  const emp = await prisma.hrEmployee.create({ data: { tenantId: tid, systemId: hr.id, name: "พนักงานลาจริง", unitId: bkA.id } });
  await prisma.hrLeave.create({ data: { tenantId: tid, systemId: hr.id, employeeId: emp.id, type: "PERSONAL", fromDate: new Date(`${bkkDay(2)}T00:00:00Z`), toDate: new Date(`${bkkDay(2)}T00:00:00Z`), status: "APPROVED" } });

  const inv = await prisma.appSystem.create({ data: { tenantId: tid, type: "INVENTORY", name: "คลัง" } });
  await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: "LOWSKU", name: "ของใกล้หมดจริง", onHand: 2, reorderPoint: 10 } });

  const OWNER: M = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const settings = await import("@/lib/core/settings/service");
  const set = (await settings.setSettings({ ...OWNER, userId: "u-owner" } as never, { tenantId: tid }, [{ key: "booking.queue.singleLine", scope: "UNIT", scopeId: bkL.id, value: true }] as never)) as { ok?: boolean };
  const { lineSettingsOf } = await import("@/lib/modules/booking/planner-run");
  const { lineAccess } = await import("@/lib/modules/booking/line-access");

  // ═════════════════════════ คน ═════════════════════════
  const CAL = { "calendar.event.read": true };
  const STAFF_A: M = { role: "STAFF", unitAccess: [bkA.id, qA.id], permissions: { ...CAL, "booking.appointment.create": true, "queue.ticket.issue": true, "inventory.item.read": true, "booking.queue.operate": true } };
  const STAFF_AB: M = { ...STAFF_A, unitAccess: [bkA.id, bkB.id, qA.id, qB.id] };
  const STAFF_10: M = { ...STAFF_A, unitAccess: [bk10.id, q10.id] };
  const STAFF_20: M = { ...STAFF_A, unitAccess: [bk20.id, q20.id] };
  const STAFF_DUP: M = { ...STAFF_A, unitAccess: [bkD1.id, bkD2.id, qD1.id, qD2.id] };
  const STAFF_DUP2: M = { ...STAFF_A, unitAccess: [bkD2.id, qD2.id] };
  const MGR_A: M = { role: "MANAGER", unitAccess: [bkA.id, qA.id], permissions: {} };
  const NO_UNIT_OF_TYPE: M = { ...STAFF_A, unitAccess: [hotel.id] };
  const NO_INV: M = { role: "STAFF", unitAccess: [bkA.id], permissions: { ...CAL, "booking.queue.operate": true } };
  const INV_WRITER: M = { role: "STAFF", unitAccess: [bkA.id], permissions: { "inventory.movement.receive": true } };
  const NO_LINE: M = { role: "STAFF", unitAccess: [bkA.id, bkL.id, hotel.id], permissions: { ...CAL, "hr.leave.read": true, "booking.appointment.create": true } };
  const NO_LINE_STAR: M = { ...NO_LINE, unitAccess: ["*"] };
  const NO_LINE_ONLY: M = { ...NO_LINE, unitAccess: [bkL.id] };
  const LINE: M = { ...NO_LINE, permissions: { ...NO_LINE.permissions, "booking.queue.operate": true } };
  const who = (id: string, m: M): Actor => actorMod.aiMemberActor(tid, id, m);
  const generalKey = actorMod.aiApiKeyActor({ tenantId: tid, keyId: "k-general", scopes: [], systemId: null });

  const access = await getAccess(tid);
  const run = (actor: Actor, name: string, args: J = {}, conversationId?: string) => tools.runTool({ tenantId: tid, actor, access, ...(conversationId ? { conversationId } : {}) }, name, args);

  chk("AIGAP-0.1", "ฉากถูก: แถวเดียวเปิดจริงเฉพาะสาขาแถวเดียว · NO_LINE เข้าสาขาได้แต่ lineAccess.view = false · LINE = true",
    set.ok === true && !!(await lineSettingsOf(tid, bkL.id)) && !(await lineSettingsOf(tid, bkA.id)) && !lineAccess(NO_LINE, bkL.id).view && !lineAccess(NO_LINE_STAR, bkL.id).view && lineAccess(LINE, bkL.id).view, set);
  chk("AIGAP-0.2", "ฉากถูก: NO_INV เปิดหน้าคลังไม่ได้ (canReadInventory) · STAFF_A/INV_WRITER เปิดได้", !canReadInventory(NO_INV) && canReadInventory(STAFF_A) && canReadInventory(INV_WRITER));

  // ═════════════════════════ 1) low_stock ═════════════════════════
  console.log("── AIGAP-1: low_stock ──");
  {
    const seen = (s: string) => s.includes("ของใกล้หมดจริง") && s.includes("LOWSKU");
    const o = await run(who("u-owner", OWNER), "low_stock");
    chk("AIGAP-1.1", "[คุม] เจ้าของร้านได้ชื่อ/รหัส/คงเหลือจริง", seen(o), o);
    const a = await run(who("u-a", STAFF_A), "low_stock");
    chk("AIGAP-1.2", "[คุม] พนักงานที่มี inventory.item.read ได้ข้อมูลจริง", seen(a), a);
    const w = await run(who("u-w", INV_WRITER), "low_stock");
    chk("AIGAP-1.3", "[คุม] พนักงานที่มีแค่ inventory.movement.receive ได้ข้อมูลจริง (เท่าหน้าเว็บ)", seen(w), w);
    const n = await run(who("u-n", NO_INV), "low_stock");
    chk("AIGAP-1.4", "พนักงานที่ไม่มีสิทธิ์คลังเรียก low_stock = ปฏิเสธ ไม่มีชื่อ/รหัสสินค้า", isErr(n) && !n.includes("ของใกล้หมดจริง") && !n.includes("LOWSKU"), n);
    const n2 = await run(who("u-n", NO_INV), "inventory_search_items", { query: "ของใกล้หมด" });
    chk("AIGAP-1.5", "[คุม] คนเดียวกันเรียก inventory_search_items = ปฏิเสธอยู่แล้ว (เครื่องมือคู่กันกั้นไว้)", isErr(n2), n2);
    const surface = (m: M) => mcp.personSurfaceVerdict("low_stock", { tenantId: tid, actor: who("u-s", m) as never, access, openedSystemTypes: ["INVENTORY", "HR"], propose: true, grantSkills: null });
    chk("AIGAP-1.6", "MCP (OAuth) ไม่ยื่น low_stock ให้คนที่ไม่มีสิทธิ์คลัง", !surface(NO_INV).ok, surface(NO_INV));
    chk("AIGAP-1.7", "[คุม] MCP (OAuth) ยังยื่น low_stock ให้คนที่มีสิทธิ์คลัง", surface(STAFF_A).ok && surface(OWNER).ok, [surface(STAFF_A), surface(OWNER)]);
    const k = await run(generalKey, "low_stock");
    chk("AIGAP-1.8", "[คุม] คีย์ API กลางยังอ่าน low_stock ได้ตามเดิม (เท่า inventory_search_items)", seen(k) && ta.toolVerdict(generalKey, "inventory_search_items").ok, k);
  }

  // ═════════════════════════ 2) นัด (อ่าน) ═════════════════════════
  console.log("── AIGAP-2: today_appointments · upcoming_schedule ──");
  {
    const base = await run(who("u-nl", NO_LINE), "booking_appointments", {});
    chk("AIGAP-2.1", "[คุม] booking_appointments: คนที่ไม่ผ่าน lineAccess ไม่เห็นนัดสาขาแถวเดียว แต่เห็นสาขาเหนือ (ตัวอ้างอิง)", base.includes("ลูกค้าเหนือ") && !base.includes("แถวเดียว"), base);

    for (const [i, tool, near, line, gone] of [
      ["1", "today_appointments", "วันนี้ลูกค้าเหนือ", "วันนี้ลูกค้าแถวเดียว", "วันนี้ยกเลิกแถวเดียว"],
      ["2", "upcoming_schedule", "พรุ่งนี้ลูกค้าเหนือ", "พรุ่งนี้ลูกค้าแถวเดียว", "พรุ่งนี้ยกเลิกแถวเดียว"],
    ] as const) {
      const id = (n: number) => `AIGAP-2.${i}${n}`;
      const o = await run(who("u-owner", OWNER), tool);
      chk(id(1), `[คุม] ${tool}: เจ้าของร้านเห็นนัดทั้งสองสาขา`, o.includes(near) && o.includes(line), o);
      const l = await run(who("u-l", LINE), tool);
      chk(id(2), `[คุม] ${tool}: พนักงานที่ผ่าน lineAccess เห็นนัดสาขาแถวเดียว`, l.includes(near) && l.includes(line), l);
      const k = await run(generalKey, tool);
      chk(id(3), `[คุม] ${tool}: คีย์ API กลางเห็นทั้งร้านตามเดิม`, k.includes(near) && k.includes(line), k);
      const n = await run(who("u-nl", NO_LINE), tool);
      chk(id(4), `${tool}: คนที่ไม่ผ่าน lineAccess ไม่ได้ชื่อลูกค้าของสาขาแถวเดียว`, !n.includes(line), n);
      chk(id(5), `[คุม] ${tool}: คนเดียวกันยังเห็นนัดของสาขาแบบเดิม`, !isErr(n) && n.includes(near), n);
      const s = await run(who("u-nls", NO_LINE_STAR), tool);
      chk(id(6), `${tool}: unitAccess "*" ก็ไม่ข้ามด่าน lineAccess (และยังเห็นสาขาแบบเดิม)`, !s.includes(line) && s.includes(near), s);
      const c = await run(who("u-nl", NO_LINE), tool, { includeCancelled: true });
      chk(id(7), `${tool} includeCancelled: ไม่ได้ชื่อลูกค้า/สถานะมัดจำของสาขาแถวเดียว`, !c.includes(gone) && !c.includes(line) && c.includes(near), c);
      const co = await run(who("u-l", LINE), tool, { includeCancelled: true });
      chk(id(8), `[คุม] ${tool} includeCancelled: คนที่ผ่าน lineAccess เห็นนัดที่ยกเลิก + มัดจำ`, co.includes(gone) && co.includes("มัดจำ"), co);
      const only = await run(who("u-nlo", NO_LINE_ONLY), tool);
      chk(id(9), `${tool}: คนที่มีแต่สาขาแถวเดียว ไม่ได้ชื่อลูกค้า และคำตอบบอกว่าดูนัดไม่ได้ (ไม่ใช่ "ไม่มีนัด" เฉย ๆ)`, !only.includes("ลูกค้าแถวเดียว") && (isErr(only) || Array.isArray(parse(only).ข้าม)), only);
    }
    // รอบ 2 (R3) refund_booking_deposit: การ์ดมีชื่อลูกค้า + ยอด ⇒ ต้องผ่านด่านดูนัดของสาขาเดียวกัน (หน้าเว็บสาขาแถวเดียว = notFound ทั้งคิวมัดจำ)
    const due = await prisma.appointment.create({ data: { tenantId: tid, unitId: bkL.id, staffId: seat[bkL.id]!.staff, serviceId: seat[bkL.id]!.svc, startAt: at(bkkDay(-3), "09:00"), endAt: at(bkkDay(-3), "09:30"), customerName: "ค้างคืนแถวเดียว", customerPhone: "1", status: "CANCELLED", depositSatang: 10000, depositPaidAt: new Date() } });
    const refund = async (uid: string, m: M, appointmentId: string) => {
      const a = who(uid, { ...m, permissions: { ...m.permissions, "booking.deposit.refund": true } });
      const conv = (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: tid, actor: a }), tenantId: tid, title: "refund" } })).id;
      const text = await run(a, "refund_booking_deposit", { appointmentId }, conv);
      return { text, card: (await prisma.aiProposal.findFirst({ where: { conversationId: conv }, select: { summary: true } }))?.summary ?? "" };
    };
    const rl = await refund("u-l", LINE, due.id);
    chk("AIGAP-2.41", "[คุม] refund_booking_deposit: คนที่ดูคิวสาขาแถวเดียวได้ = เสนอได้ การ์ดมีชื่อลูกค้า", !isErr(rl.text) && rl.card.includes("ค้างคืนแถวเดียว"), rl);
    const rn = await refund("u-nl", NO_LINE, due.id);
    const rx = await refund("u-nl", NO_LINE, "no-such-appointment");
    chk("AIGAP-2.42", "refund_booking_deposit: คนที่ไม่ผ่าน lineAccess = ไม่พบนัด (ข้อความเดียวกับรหัสที่ไม่มีจริง) ไม่มีการ์ด", isErr(rn.text) && rn.card === "" && rn.text === rx.text, [rn, rx]);

    const n = parse(await run(who("u-nl", NO_LINE), "upcoming_schedule"));
    const o = parse(await run(who("u-owner", OWNER), "upcoming_schedule"));
    chk("AIGAP-2.31", "[คุม] upcoming_schedule: ส่วนเข้าพักเหมือนเดิม (คนที่เข้าสาขาที่พักได้ = เท่าเจ้าของ)", JSON.stringify(n.การเข้าพัก).includes("แขกพักจริง") && JSON.stringify(n.การเข้าพัก) === JSON.stringify(o.การเข้าพัก), [n.การเข้าพัก, o.การเข้าพัก]);
    chk("AIGAP-2.32", "[คุม] upcoming_schedule: ส่วนวันลาเหมือนเดิม (มี hr.leave.read + สาขาเดียวกัน = เท่าเจ้าของ)", JSON.stringify(n.วันลา).includes("พนักงานลาจริง") && JSON.stringify(n.วันลา) === JSON.stringify(o.วันลา), [n.วันลา, o.วันลา]);
  }

  // ═════════════════════════ 3) ข้อเสนอ (เขียน) ═════════════════════════
  console.log("── AIGAP-3: ข้อเสนอสร้างนัด / ออกบัตรคิว ──");
  let slot = 0;
  const convOf = async (actor: Actor) =>
    (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "aigap" } })).id;
  const kinds = [
    {
      n: 1, kind: "booking_create_appointment" as const, near: bkA, far: bkB, u1: bk1, u10: bk10, dup2: bkD2, secret: ["นัดใต้ลับ", "นัดแถวเดียว", "สาขา 1"],
      args: (customer: string, unitName?: string): J => ({ serviceName: "ตัดผม", dateStr: bkkDay(5 + Math.floor(slot / 24)), startMin: 540 + 30 * (slot++ % 24), customerName: customer, customerPhone: "0812345678", ...(unitName ? { unitName } : {}) }),
      count: (customer: string, unitId?: string) => prisma.appointment.count({ where: { tenantId: tid, customerName: customer, ...(unitId ? { unitId } : {}) } }),
    },
    {
      n: 2, kind: "queue_issue_ticket" as const, near: qA, far: qB, u1: q1, u10: q10, dup2: qD2, secret: ["คิวใต้ลับ", "สาขา 1"],
      args: (customer: string, unitName?: string): J => ({ customerName: customer, ...(unitName ? { unitName } : {}) }),
      count: (customer: string, unitId?: string) => prisma.queueTicket.count({ where: { tenantId: tid, contactName: customer, ...(unitId ? { unitId } : {}) } }),
    },
  ];
  for (const k of kinds) {
    const id = (n: number | string) => `AIGAP-3.${k.n}${String(n).padStart(2, "0")}`;
    const clean = (s: string) => !k.secret.some((x) => s.includes(x));
    /** AIGAP2 ▸ เครื่องมือปฏิเสธสาขาที่ไม่ระบุ/ไม่ตรงตั้งแต่ตอนเสนอแล้ว ⇒ สร้างใบแบบเดียวกันตรง ๆ (ใบเก่าที่ค้างอยู่ · คนอื่นเสนอ) เพื่อตรวจด่านของคนกดต่อ — ปฏิเสธเรื่องอื่น = ไม่สร้างให้ */
    const stale = async (out: J, args: J, conversationId: string) =>
      typeof out.suggestion === "string" && /unitName|ชื่อสาขาซ้ำกัน/.test(out.suggestion) ? props.createProposal({ tenantId: tid }, { conversationId, kind: k.kind, summary: "ใบค้าง", payload: args }) : null;
    /** ผู้ยืนยันสั่ง AI เอง → เครื่องมือสร้างข้อเสนอในห้องของเขา → เขากดยืนยัน (ทางของแอปที่เชื่อม OAuth) */
    const confirm = async (uid: string, m: M, args: J): Promise<{ ok: boolean; note: string; status?: string }> => {
      const actor = who(uid, m);
      const conversationId = await convOf(actor);
      const out = parse(await run(actor, k.kind, args, conversationId));
      const p = (await prisma.aiProposal.findFirst({ where: { tenantId: tid, kind: k.kind, conversationId }, select: { id: true } })) ?? (await stale(out, args, conversationId));
      if (!p) return { ok: false, note: `NO_PROPOSAL ${JSON.stringify(out)}` };
      const r = await props.executeProposal(m, { tenantId: tid }, p.id, { userId: uid });
      return { ok: r.ok, note: r.note, status: (await prisma.aiProposal.findUniqueOrThrow({ where: { id: p.id }, select: { status: true } })).status };
    };
    const direct = async (m: M, args: J): Promise<{ ok: boolean; note: string }> => {
      try {
        return { ok: true, note: await props.runKind(m, tid, k.kind, args, `aigap-${stamp}-${Math.random()}`, "u-direct") };
      } catch (e) {
        return { ok: false, note: e instanceof Error ? e.message : String(e) };
      }
    };

    // ตัวคุมบวก
    const c1 = await confirm("u-a", STAFF_A, k.args("คุมพนักงานเหนือ", k.near.name));
    chk(id(1), `[คุม] ${k.kind}: พนักงานสาขาเหนือยืนยันของสาขาเหนือ = เกิดในสาขาเหนือ`, c1.ok && (await k.count("คุมพนักงานเหนือ", k.near.id)) === 1, c1);
    const c2 = await confirm("u-owner", OWNER, k.args("คุมเจ้าของใต้", k.far.name));
    chk(id(2), `[คุม] ${k.kind}: เจ้าของร้านยืนยันของสาขาใต้ = เกิดในสาขาใต้`, c2.ok && (await k.count("คุมเจ้าของใต้", k.far.id)) === 1, c2);
    const c3 = await confirm("u-ab", STAFF_AB, k.args("คุมสองสาขา", k.far.name));
    chk(id(3), `[คุม] ${k.kind}: พนักงานที่เข้าได้ทั้งสองสาขายืนยันสาขาใต้ = เกิดในสาขาใต้`, c3.ok && (await k.count("คุมสองสาขา", k.far.id)) === 1, c3);
    const c4 = await direct(STAFF_A, k.args("คุมรันไคนด์", k.near.name));
    chk(id(4), `[คุม] ${k.kind}: runKind ของพนักงานสาขาเหนือ = เกิดในสาขาเหนือ`, c4.ok && (await k.count("คุมรันไคนด์", k.near.id)) === 1, c4);
    const c5 = await confirm("u-owner", OWNER, k.args("ไม่มีสาขานี้", "สาขาไม่มีจริง"));
    chk(id(5), `[คุม] ${k.kind}: เจ้าของพิมพ์ชื่อผิด = ไม่พบ + ยังได้รายชื่อครบทุกสาขา`, !c5.ok && c5.note.includes(k.near.name) && c5.note.includes(k.far.name), c5);
    const c6 = await confirm("u-owner", OWNER, k.args("ไม่ระบุสาขา"));
    chk(id(6), `[คุม] ${k.kind}: เจ้าของไม่ระบุสาขา (หลายสาขา) = ให้ระบุ + รายชื่อครบ ไม่เกิดอะไร`, !c6.ok && c6.note.includes(k.far.name) && (await k.count("ไม่ระบุสาขา")) === 0, c6);

    // ข้อลบ
    const x1 = await confirm("u-a", STAFF_A, k.args("ข้ามสาขากดยืนยัน", k.far.name));
    chk(id(11), `${k.kind}: พนักงานสาขาเหนือยืนยันข้อเสนอที่ชี้สาขาใต้ = ไม่เกิดอะไรในร้าน`, !x1.ok && (await k.count("ข้ามสาขากดยืนยัน")) === 0, x1);
    const x2 = await direct(STAFF_A, k.args("ข้ามสาขารันไคนด์", k.far.name));
    chk(id(12), `${k.kind}: runKind ข้ามสาขา = ไม่เกิดอะไรในร้าน`, !x2.ok && (await k.count("ข้ามสาขารันไคนด์")) === 0, x2);
    const x3 = await confirm("u-m", MGR_A, k.args("ข้ามสาขาผู้จัดการ", k.far.name));
    chk(id(13), `${k.kind}: ผู้จัดการที่คุมเฉพาะสาขาเหนือ ยืนยันสาขาใต้ = ไม่เกิดอะไรในร้าน`, !x3.ok && (await k.count("ข้ามสาขาผู้จัดการ")) === 0, x3);
    // แผนหลายขั้น (ทางเดียวที่ runKind ถูกเรียกจริง)
    const pa = who("u-a", STAFF_A);
    const plan = await plans.createPlan({ tenantId: tid }, { conversationId: await convOf(pa), title: "แผน", steps: [{ kind: k.kind, summary: "ขั้นเดียว", payload: k.args("ข้ามสาขาแผน", k.far.name) }] });
    const x4 = await plans.executePlan(STAFF_A, { tenantId: tid }, plan.id, { userId: "u-a" });
    chk(id(14), `${k.kind}: แผน (executePlan → runKind) ข้ามสาขา = ไม่เกิดอะไรในร้าน`, !x4.ok && x4.results.length === 1 && (await k.count("ข้ามสาขาแผน")) === 0, x4);

    // ชื่อสาขา
    const n1 = await confirm("u-a", STAFF_A, k.args("ชื่อไม่มีจริง", "สาขาไม่มีจริง"));
    chk(id(15), `${k.kind}: พิมพ์ชื่อที่ไม่มีจริง — ข้อความมีเฉพาะสาขาที่คนนั้นเข้าได้`, !n1.ok && n1.note.includes(k.near.name) && clean(n1.note), n1);
    const n2 = await direct(STAFF_A, k.args("ชื่อไม่มีจริงรันไคนด์", "สาขาไม่มีจริง"));
    chk(id(16), `${k.kind}: runKind ชื่อที่ไม่มีจริง — ข้อความมีเฉพาะสาขาที่คนนั้นเข้าได้`, !n2.ok && n2.note.includes(k.near.name) && clean(n2.note), n2);
    chk(id(17), `${k.kind}: ชี้สาขาที่เข้าไม่ได้ = ข้อความเดียวกับสาขาที่ไม่มีจริง (แยกไม่ออก)`, !x1.ok && !n1.ok && x1.note.replaceAll(k.far.name, "@") === n1.note.replaceAll("สาขาไม่มีจริง", "@"), [x1.note, n1.note]);
    // รอบ 2: คนสั่งกับคนกดอาจเป็นคนละคน ⇒ ร้านหลายสาขาต้องระบุเสมอ (ร้านสาขาเดียวลงเลย = qc-ai-phase-b1 B1-2.1 B1-4.1)
    const n3 = await confirm("u-a", STAFF_A, k.args("ไม่ระบุพนักงานเหนือ"));
    chk(id(18), `${k.kind}: ไม่ระบุสาขาในร้านหลายสาขา = ให้ระบุ (แม้ทำได้สาขาเดียว) · รายชื่อมีเฉพาะสาขาที่ทำได้`, !n3.ok && n3.note.includes("กรุณาระบุ") && n3.note.includes(k.near.name) && clean(n3.note) && (await k.count("ไม่ระบุพนักงานเหนือ")) === 0, n3);
    const n4 = await confirm("u-z", NO_UNIT_OF_TYPE, k.args("ไม่มีสาขาเลย", k.far.name));
    // ── รอบ 2 (R1ก) ชื่อซ้อนกัน ──
    const o1 = await confirm("u-ten", STAFF_10, k.args("ซ้อนชื่อผิดสาขา", "สาขา 1"));
    chk(id(21), `${k.kind}: ระบุ "สาขา 1" แต่คนกดทำได้แค่ "สาขา 10" = ไม่เกิดอะไรในร้าน`, !o1.ok && (await k.count("ซ้อนชื่อผิดสาขา")) === 0, o1);
    const o2 = await confirm("u-ten", STAFF_10, k.args("ซ้อนชื่อไม่มีจริง", "สาขาไม่มีจริง"));
    chk(id(22), `${k.kind}: ข้อความของข้อก่อน = เดียวกับชื่อที่ไม่มีจริง`, !o1.ok && !o2.ok && o1.note.replace('"สาขา 1"', "@") === o2.note.replace('"สาขาไม่มีจริง"', "@"), [o1.note, o2.note]);
    const o3 = await confirm("u-ten", STAFF_10, k.args("ซ้อนชื่อถูกสาขา", "สาขา 10"));
    chk(id(23), `[คุม] ${k.kind}: คนเดียวกันระบุ "สาขา 10" = เกิดในสาขา 10`, o3.ok && (await k.count("ซ้อนชื่อถูกสาขา", k.u10.id)) === 1, o3);
    const o4 = await confirm("u-owner", OWNER, k.args("เจ้าของชื่อตรงตัว", " สาขา 1 "));
    chk(id(24), `${k.kind}: เจ้าของพิมพ์ชื่อตรงตัว "สาขา 1" = ลงสาขา 1 ไม่ใช่สาขา 10`, o4.ok && (await k.count("เจ้าของชื่อตรงตัว", k.u1.id)) === 1, o4);
    // รอบ 3: ร้านหลายสาขารับเฉพาะชื่อตรงตัว — คำบางส่วนทุกแบบ = เหมือนชื่อที่ไม่มีจริง
    const sameAsGhost = (note: string, said: string, ghost: string) => note.replace(`"${said}"`, "@") === ghost.replace('"สาขาไม่มีจริง"', "@");
    const o5 = await confirm("u-owner", OWNER, k.args("เจ้าของชื่อกำกวม", "สาขา"));
    chk(id(25), `${k.kind}: คำที่ตรงหลายสาขา = ไม่พบ (ข้อความเดียวกับชื่อที่ไม่มีจริง) ไม่เดา`, !o5.ok && sameAsGhost(o5.note, "สาขา", c5.note) && (await k.count("เจ้าของชื่อกำกวม")) === 0, [o5, c5]);
    const o6 = await confirm("u-ten", STAFF_10, k.args("พนักงานชื่อกำกวม", "สาขา"));
    chk(id(26), `${k.kind}: คำที่ตรงหลายสาขาแต่ทำได้สาขาเดียว = ไม่พบ (ข้อความเดียวกัน) ไม่ลง`, !o6.ok && sameAsGhost(o6.note, "สาขา", o2.note) && (await k.count("พนักงานชื่อกำกวม")) === 0, [o6, o2]);
    const o7 = await confirm("u-a", STAFF_A, k.args("บางส่วนไม่ซ้ำ", "เหนือ"));
    chk(id(27), `${k.kind}: ร้านหลายสาขา คำบางส่วนที่ตรงสาขาเดียว = ไม่พบ ไม่ลง ใบยังรอ`, !o7.ok && o7.status === "PENDING" && sameAsGhost(o7.note, "เหนือ", n1.note) && (await k.count("บางส่วนไม่ซ้ำ")) === 0, [o7, n1]);
    const o8 = await confirm("u-a", STAFF_A, k.args("บางส่วนสาขาอื่น", "ใต้"));
    chk(id(28), `${k.kind}: คำบางส่วนที่ตรงเฉพาะสาขาที่ทำไม่ได้ = เหมือนชื่อที่ไม่มีจริง`, !o8.ok && o8.note.replace('"ใต้"', "@") === n1.note.replace('"สาขาไม่มีจริง"', "@") && (await k.count("บางส่วนสาขาอื่น")) === 0, [o8.note, n1.note]);
    // ── รอบ 3 (S1) สาขาที่ระบุปิดไปแล้ว / ไม่มีจริง แต่เป็นส่วนหนึ่งของชื่อสาขาอื่น ──
    const g1 = await confirm("u-twenty", STAFF_20, k.args("สาขาปิดแล้ว", "สาขา 2"));
    chk(id(41), `${k.kind}: ระบุ "สาขา 2" (ปิดไปแล้ว) = ไม่ลง "สาขา 20" · ใบยังรอ`, !g1.ok && g1.status === "PENDING" && (await k.count("สาขาปิดแล้ว")) === 0, g1);
    const g2 = await confirm("u-owner", OWNER, k.args("สาขาปิดแล้วเจ้าของ", "สาขา 2"));
    chk(id(42), `${k.kind}: เจ้าของระบุ "สาขา 2" (ปิดไปแล้ว) = ไม่ลง "สาขา 20" · ใบยังรอ`, !g2.ok && g2.status === "PENDING" && (await k.count("สาขาปิดแล้วเจ้าของ")) === 0, g2);
    const g3 = await confirm("u-owner", OWNER, k.args("ไม่มีจริงบางส่วน", "ขา 20"));
    chk(id(43), `${k.kind}: ชื่อที่ไม่มีจริงแต่อยู่ในชื่อสาขาอื่น = ไม่ลง · runKind ก็ไม่ลง`, !g3.ok && !(await direct(OWNER, k.args("ไม่มีจริงบางส่วน", "ขา 20"))).ok && (await k.count("ไม่มีจริงบางส่วน")) === 0, g3);
    const g4 = await confirm("u-twenty", STAFF_20, k.args("ระบุชื่อเต็ม", "สาขา 20"));
    chk(id(44), `[คุม] ${k.kind}: ระบุ "สาขา 20" เต็ม = ลงได้`, g4.ok && (await k.count("ระบุชื่อเต็ม")) === 1, g4);
    // ── รอบ 3 (S2) ชื่อซ้ำกันทุกตัวอักษร ──
    const d1 = await confirm("u-dup", STAFF_DUP, k.args("ชื่อซ้ำสองสาขา", "ชื่อซ้ำกัน"));
    chk(id(45), `${k.kind}: สองสาขาชื่อเดียวกันและทำได้ทั้งคู่ = ไม่เดา บอกว่าชื่อซ้ำ · ใบยังรอ`, !d1.ok && d1.status === "PENDING" && d1.note.includes("ชื่อซ้ำกัน") && d1.note.includes("เปลี่ยนชื่อสาขา") && (await k.count("ชื่อซ้ำสองสาขา")) === 0, d1);
    const d2 = await confirm("u-dup2", STAFF_DUP2, k.args("ชื่อซ้ำสาขาเดียว", "ชื่อซ้ำกัน"));
    chk(id(46), `[คุม] ${k.kind}: ชื่อซ้ำแต่ทำได้สาขาเดียว = ลงสาขานั้น`, d2.ok && (await k.count("ชื่อซ้ำสาขาเดียว", k.dup2.id)) === 1, d2);
    // ── รอบ 3 (S3) ใบนี้แก้ชื่อสาขาไม่ได้ ──
    chk(id(47), `${k.kind}: "ไม่พบ" และ "มีหลายสาขา" บอกให้สั่งใหม่พร้อมชื่อสาขาเต็ม`, [n1.note, n3.note, c5.note, c6.note].every((x) => /สั่งใหม่.*ชื่อสาขาเต็ม/.test(x)), [n1.note, n3.note]);
    // ── รอบ 2 (R1ค) บอกชื่อสาขา ──
    chk(id(31), `${k.kind}: ข้อความสำเร็จบอกชื่อสาขาที่ลงจริง (ทั้งกดยืนยันและ runKind)`, c1.ok && c1.note.includes(k.near.name) && c4.ok && c4.note.includes(k.near.name), [c1.note, c4.note]);
    // ── รอบ 2 (R2) คนที่ไม่มีสิทธิ์สาขากด = ใบไม่ตาย · ห้องเลขาร่วม: ผู้จัดการสาขาเหนือกดก่อน แล้วเจ้าของกด ──
    const mgr = who("u-m", MGR_A);
    const room = await convOf(mgr);
    await prisma.aiRoom.create({ data: { conversationId: room, tenantId: tid, startedById: "u-m", title: "ห้องร่วม", members: { create: [{ tenantId: tid, userId: "u-m", addedById: "u-m" }] } } });
    // AIGAP2 ▸ เครื่องมือไม่รับสาขาที่ผู้เสนอเข้าไม่ได้แล้ว ⇒ ตอนเสนอเขายังคุมสองสาขา แล้วถูกลดเหลือสาขาเหนือก่อนกด
    await run(who("u-m", { ...MGR_A, unitAccess: [...MGR_A.unitAccess, k.far.id] }), k.kind, k.args("ใบไม่ตาย", k.far.name), room);
    const card = await prisma.aiProposal.findFirstOrThrow({ where: { tenantId: tid, conversationId: room, kind: k.kind } });
    chk(id(32), `${k.kind}: การ์ดข้อเสนอบอกชื่อสาขาที่ AI ระบุ`, card.summary.includes(k.far.name), card.summary);
    const statusOf = async (pid: string) => (await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { status: true } })).status;
    const p1 = await props.executeProposal(MGR_A, { tenantId: tid }, card.id, { userId: "u-m" });
    chk(id(33), `${k.kind}: ผู้จัดการที่ทำสาขานั้นไม่ได้กด = ปฏิเสธ ใบยังรอ (PENDING) ไม่เกิดอะไร`, !p1.ok && (await statusOf(card.id)) === "PENDING" && (await k.count("ใบไม่ตาย")) === 0 && clean(p1.note.replace(`"${k.far.name}"`, "")), [p1, await statusOf(card.id)]);
    const p2 = await props.executeProposal(OWNER, { tenantId: tid }, card.id, { userId: "u-owner" });
    const p3 = await props.executeProposal(OWNER, { tenantId: tid }, card.id, { userId: "u-owner" });
    chk(id(34), `${k.kind}: เจ้าของกดใบเดียวกันต่อ = สำเร็จในสาขาที่ระบุ · กดซ้ำ = ไม่เกิดซ้ำ`, p2.ok && !p3.ok && (await k.count("ใบไม่ตาย", k.far.id)) === 1 && (await k.count("ใบไม่ตาย")) === 1, [p2, p3]);
    const ghost = await prisma.aiProposal.findMany({ where: { tenantId: tid, kind: k.kind, payload: { path: ["customerName"], string_starts_with: "ชื่อไม่มีจริง" } }, select: { status: true } });
    const hidden = await prisma.aiProposal.findMany({ where: { tenantId: tid, kind: k.kind, payload: { path: ["customerName"], equals: "ข้ามสาขากดยืนยัน" } }, select: { status: true } });
    chk(id(35), `${k.kind}: สถานะใบของสาขาที่เข้าไม่ได้ = เดียวกับชื่อที่ไม่มีจริง (สถานะไม่บอกใบ้ว่าสาขามีอยู่)`, ghost.length === 1 && hidden.length === 1 && ghost[0]!.status === hidden[0]!.status && ghost[0]!.status === "PENDING", [ghost, hidden]);

    chk(id(19), `${k.kind}: คนที่ไม่มีสาขาชนิดนี้เลย = ไม่เกิดอะไร ไม่เปิดชื่อสาขาใด`, !n4.ok && (await k.count("ไม่มีสาขาเลย")) === 0 && !n4.note.includes(k.near.name) && !n4.note.replace(`"${k.far.name}"`, "").includes(k.far.name), n4);

    // ── รอบ 3: ร้านเหลือสาขาเดียวของชนิดนี้ (ปิดสาขาอื่นของร้านทดสอบ) = ไม่มีทางผิดสาขา ⇒ คำบางส่วน/ไม่ระบุ ยังใช้ได้ ──
    await prisma.businessUnit.updateMany({ where: { tenantId: tid, type: k.n === 1 ? "BOOKING" : "QUEUE", id: { not: k.near.id } }, data: { status: "ARCHIVED" } });
    const s1 = await confirm("u-a", STAFF_A, k.args("สาขาเดียวบางส่วน", "เหนือ"));
    chk(id(51), `[คุม] ${k.kind}: ร้านสาขาเดียว + คำบางส่วน = ลงได้`, s1.ok && (await k.count("สาขาเดียวบางส่วน", k.near.id)) === 1, s1);
    const s2 = await confirm("u-a", STAFF_A, k.args("สาขาเดียวไม่ระบุ"));
    chk(id(52), `[คุม] ${k.kind}: ร้านสาขาเดียว + ไม่ระบุ = ลงได้`, s2.ok && (await k.count("สาขาเดียวไม่ระบุ", k.near.id)) === 1, s2);
    const s3 = await confirm("u-a", STAFF_A, k.args("สาขาเดียวชื่อผิด", k.far.name));
    chk(id(53), `[คุม] ${k.kind}: ร้านสาขาเดียว + ชื่อที่ไม่เกี่ยว = ไม่พบ ไม่ลง`, !s3.ok && s3.note.includes("ไม่พบ") && (await k.count("สาขาเดียวชื่อผิด")) === 0, s3);
    // เหลือสาขาเดียว แต่ชื่อที่ระบุเป็นชื่อเต็มของที่อื่นในร้าน (ปิดไปแล้ว · คนละชนิด) = ตั้งใจหมายถึงที่นั่น ⇒ ห้ามลงสาขานี้แทน
    const gone = await mkClosed(k.n === 1 ? "BOOKING" : "QUEUE", "เหนือ");
    const s4 = await confirm("u-owner", OWNER, k.args("สาขาเดียวแต่ชื่อที่ปิดแล้ว", "เหนือ"));
    chk(id(54), `${k.kind}: เหลือสาขาเดียว + ระบุชื่อเต็มของสาขาที่ปิดแล้ว = ไม่ลงสาขาที่เหลือ · ใบยังรอ`, !s4.ok && s4.status === "PENDING" && (await k.count("สาขาเดียวแต่ชื่อที่ปิดแล้ว")) === 0, s4);
    await prisma.businessUnit.delete({ where: { id: gone.id } }); // รอบของอีก kind ใช้คำว่า "เหนือ" เป็นคำบางส่วน
    if (k.n === 1) await mkUnit("HOTEL", "หนือ");
    const s5 = await confirm("u-owner", OWNER, k.args("สาขาเดียวแต่ชื่อต่างชนิด", "หนือ"));
    chk(id(55), `${k.kind}: เหลือสาขาเดียว + ระบุชื่อเต็มของกิจการคนละชนิด = ไม่ลงสาขาที่เหลือ`, !s5.ok && (await k.count("สาขาเดียวแต่ชื่อต่างชนิด")) === 0, s5);
  }

  // AIGAP2 ▸ รอบก่อนส่วนนี้ตรึงพฤติกรรมเดิมของ kind อื่น (คลินิก/ร้านอาหาร) ไว้ — ใบงาน AIGAP2 ให้ kind เหล่านี้ใช้กติกาเดียวกับนัด/บัตรคิวแล้ว:
  //   301 302 = ข้อความเดิม + "ใบนี้แก้ชื่อสาขาไม่ได้…" · 303 = เดิมทุกตัวอักษร · 304 = ชื่อตรงตัวลงสาขานั้น (เดิมลงตัวแรกที่ชื่อมีคำนี้ = ผิดสาขา)
  const AGAIN = " · ใบนี้แก้ชื่อสาขาไม่ได้ ให้สั่งใหม่พร้อมชื่อสาขาเต็ม";
  {
    const c1 = await mkUnit("CLINIC", "คลินิก 10");
    const c2 = await mkUnit("CLINIC", "คลินิก 1");
    const say = async (kind: "clinic_create_patient" | "restaurant_close_bill", payload: J): Promise<string> => {
      try {
        return await props.runKind(OWNER, tid, kind, payload, `aigap-${stamp}-${Math.random()}`, "u-owner");
      } catch (e) {
        return `ERR ${e instanceof Error ? e.message : String(e)}`;
      }
    };
    const a = await say("clinic_create_patient", { name: "คนไข้", phone: "1", unitName: "ไม่มีจริง" });
    chk("AIGAP-3.301", "[คุม] kind อื่น: ชื่อไม่มีจริง = ไม่พบ + รายชื่อ + ให้สั่งใหม่", a === `ERR ไม่พบคลินิก "ไม่มีจริง" — ที่มี: คลินิก 10, คลินิก 1${AGAIN}`, a);
    const b = await say("clinic_create_patient", { name: "คนไข้", phone: "1" });
    chk("AIGAP-3.302", "[คุม] kind อื่น: ไม่ระบุสาขา = ให้ระบุ + รายชื่อ + ให้สั่งใหม่", b === `ERR มีหลายสาขา กรุณาระบุคลินิก — ที่มี: คลินิก 10, คลินิก 1${AGAIN}`, b);
    const c = await say("restaurant_close_bill", { tableName: "1" });
    chk("AIGAP-3.303", "[คุม] kind อื่น: ร้านไม่มีหน่วยชนิดนี้ = ข้อความเดิมทุกตัวอักษร", c === "ERR ยังไม่มีร้านอาหารในร้าน", c);
    await say("clinic_create_patient", { name: "คนไข้ซ้อน", phone: "1", unitName: "คลินิก 1" });
    const hit = await prisma.patientRecord.findMany({ where: { tenantId: tid, name: "คนไข้ซ้อน" }, select: { unitId: true } });
    chk("AIGAP-3.304", "kind อื่น: ระบุ \"คลินิก 1\" ตรงตัว = ลงคลินิก 1 ไม่ใช่คลินิก 10", hit.length === 1 && hit[0]!.unitId === c2.id && c1.id !== c2.id, hit);
  }

  // สภาพของ MCP วันนี้ (บันทึกไว้อ่าน ไม่ใช่ข้อสอบ): เครื่องมือไหนถูกยื่นในร้านที่เปิดระบบตามที่หน้าเว็บสร้างได้
  const opened = (await prisma.appSystem.findMany({ where: { tenantId: tid, active: true }, select: { type: true } })).map((s) => s.type as string);
  const surf = (n: string, types: string[]) => { const v = mcp.personSurfaceVerdict(n, { tenantId: tid, actor: who("u-owner", OWNER) as never, access, openedSystemTypes: types, propose: true, grantSkills: null }); return v.ok ? "ยื่น" : (v as { code: string }).code; };
  for (const n of ["low_stock", "today_appointments", "upcoming_schedule", "booking_create_appointment", "queue_issue_ticket"]) console.log(`  ℹ️ MCP OAuth (เจ้าของร้าน · ระบบ ${opened.join("+")}): ${n} = ${surf(n, opened)} · ถ้ามี AppSystem BOOKING = ${surf(n, [...opened, "BOOKING"])}`);
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 900)}` : String(e));
} finally {
  // ลบเฉพาะแถวของร้านที่ข้อสอบนี้สร้าง (รหัสร้านเดียว) — ไม่มีรหัสร้าน = ไม่ลบอะไรเลย
  if (tid) {
    const left = async (): Promise<string[]> => {
      const tables = await prisma.$queryRaw<{ t: string }[]>`SELECT table_name AS t FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tenantId' AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE')`;
      const names = tables.map((r) => r.t).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
      if (names.length === 0) return [];
      const rows = await prisma.$queryRawUnsafe<{ t: string; n: bigint }[]>(`SELECT * FROM (${names.map((n) => `SELECT '${n}' AS t, count(*) AS n FROM "${n}" WHERE "tenantId" = $1`).join(" UNION ALL ")}) x WHERE n > 0`, tid);
      return rows.map((r) => r.t);
    };
    const P = prisma as unknown as Record<string, { deleteMany?: (a: unknown) => Promise<unknown> }>;
    let rest = await left();
    for (let round = 0; round < 6 && rest.length > 0; round++) {
      for (const table of rest) {
        try {
          await P[table[0]!.toLowerCase() + table.slice(1)]?.deleteMany?.({ where: { tenantId: tid } });
        } catch {
          /* ลำดับ FK — รอบถัดไปเก็บ */
        }
      }
      rest = await left();
    }
    let err = "";
    try {
      await prisma.tenant.delete({ where: { id: tid } });
    } catch (e) {
      err = (e as Error).message.slice(0, 200);
    }
    chk("AIGAP-0.9", "เก็บกวาดร้านทดสอบครบ (ไม่เหลือแถวในตารางใด)", rest.length === 0 && !err, `${rest.join(",")} ${err}`, "MAJOR");
  }
  await prisma.$disconnect();
}

const failed = cks.filter((c) => !c.ok);
const bySev = (s: Sev) => failed.filter((c) => c.sev === s).length;
console.log(`\n===== QC AI tool gaps =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${bySev("CRITICAL")} · MAJOR ${bySev("MAJOR")} · MINOR ${bySev("MINOR")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(failed.length > 0 ? 1 : 0);
