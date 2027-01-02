// QC — ปิดช่องข้ามสาขาของข้อเสนอที่เหลือ (ใบงาน AIGAP2 · 28 ธ.ค. 2026) · ต่อจาก qc-ai-tool-gaps (AIGAP)
//
// สัญญา (ทุกข้อลบมีตัวคุมบวก — นับแถวในฐาน ไม่ใช่ดูแค่ข้อความ):
//   [AIGAP2-1] kind ที่เลือกสาขาจากชื่อ (ที่พัก · โรงเรียน · คลินิก · เช่า · ปิดบิลร้านอาหาร · เปิดบิล POS): คนกดทำได้เฉพาะสาขาที่ปุ่มเว็บให้ทำ · ไม่เดาชื่อ
//   [AIGAP2-2] kind ที่หาแถวทั้งร้าน (ออเดอร์ร้านออนไลน์ · ค่าเรียน · ตั๋ว · ยกเลิกนัด/การจอง · คืนมัดจำ): แถวของสาขาที่ทำไม่ได้ = เหมือนไม่มี · ตรงหลายสาขา = ไม่เลือกเอง
//   [AIGAP2-3] เครื่องมือเสนอ: ร้านหลายสาขาไม่ระบุ/ระบุไม่ตรง = บอกตั้งแต่ตอนเสนอ ไม่สร้างใบ · รายชื่อเฉพาะสาขาที่ผู้เสนอเห็น
//   [AIGAP2-4] แผนหลายขั้น: ขั้นใดผิดสาขา = ไม่ทำสักขั้น แผนยังรอ
//   [AIGAP2-7] (รอบ 2 · ผู้ตรวจอิสระ) เลขตั๋วซ้ำที่ใบหนึ่งจ่ายแล้ว · ผู้เสนอกับคนกดคนละสาขา · ผู้เสนอไม่พบแถว = ไม่สร้างใบ · แผนนักเรียนคนละคน · ชื่อสาขาซ้ำ
//   [AIGAP2-8] (รอบ 3) ค่าเรียนตรึงแถว/คอร์ส · แผนตรึงแบบใบเดี่ยวและไม่เชื่อ pin ที่ AI ใส่ · POS ที่เลือกสาขาไม่ได้ · ข้อความไม่คืนชื่อดิบ · เงินเกิดหนึ่งบิลถูกสาขา
//   [AIGAP2-9] (รอบ 4) การ์ดแผน = ค่าจริงที่เซิร์ฟเวอร์เขียน (ยอดตรงบิล) · คอร์ส/รอบชื่อตรงตัวชนะ · ช่องที่ไม่ใช้ไม่ถูกแสดง · สมาชิกที่ผู้เสนอไม่เห็น · กดพร้อมกัน/แถวถูกย้าย-ลบ
//   [AIGAP2-10] (รอบ 5) การ์ดแผน = ค่าที่บันทึกจริง: เลขถูกปัดก่อนแสดง · คอร์ส/รอบ/ราคาถูกตรึง · ชื่อที่ AI พิมพ์ปลอมบรรทัดราคาไม่ได้ · ขั้นรับเงินใช้รหัสจากขั้นสมัคร
//   [AIGAP2-17] (FOLLOW1) ชื่อที่พบไม่ตรงที่ขอ · สาขาผูก POS บอกตั้งแต่เสนอ · สมาชิกของบิล = กติกา registerMemberGate · memberCode · เก็บเฉพาะรายการที่ตรวจยอด · โควตาผลค้น
//   [AIGAP2-18] (FOLLOW2) ส่วนลดระดับสมาชิกบนการ์ด = ยอดบิลจริง ตรึงยอด · บันทึกผลล้มหลังงานสำเร็จไม่ทำให้ใบ FAILED · ค้นบิลด้วยคีย์ก่อนตัดสินว่าล้ม · รหัสซ้ำบอกเหตุจริง
//   [AIGAP2-5] queue_waiting: บัตรของสาขาคิวแถวเดียวต้องผ่านด่านจอคิวของสาขานั้น
//   ไม่ผ่าน = ใบคง PENDING ให้คนที่มีสิทธิ์กดต่อ · ข้อความ/สถานะของ "สาขาต้องห้าม" = เท่ากับ "ไม่มีจริง" ทุกตัวอักษร
// ข้อเสนอในข้อ 1–2 สร้างตรงด้วย createProposal (ใบเก่าที่ค้างอยู่/ใบจากทางอื่น) — ด่านต้องอยู่ที่คนกด ไม่ใช่ที่เครื่องมืออย่างเดียว
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh --vps qc qc-ai-proposal-branch-gaps (ฐาน QC เท่านั้น)
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-proposal-branch-gaps"); // 🔴 กัน prod

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const actorMod = await import("@/lib/ai/actor");
const props = await import("@/lib/ai/proposals");
const plans = await import("@/lib/ai/plans");
const owner$ = await import("@/lib/ai/conversation-owner");
const { getAccess } = await import("@/lib/ai/secretary/access");
const sys = await import("@/lib/modules/system/service");
type Loose = Record<string, (...a: unknown[]) => Promise<Record<string, unknown>>>;
const shopSvc = (await import("@/lib/modules/shop/service")) as unknown as Loose;
const queueSvc = (await import("@/lib/modules/queue/service")) as unknown as Loose;
const menu = (await import("@/lib/modules/restaurant/menu")) as unknown as Loose;
const rtable = (await import("@/lib/modules/restaurant/table")) as unknown as Loose;
const rorder = (await import("@/lib/modules/restaurant/order")) as unknown as Loose;

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "", sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ได้: ${(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 600)}`}`);
};
type M = { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, unknown> };
type Actor = Parameters<typeof tools.runTool>[0]["actor"];
type J = Record<string, unknown>;
type UT = "HOTEL" | "SCHOOL" | "CLINIC" | "RENTAL" | "RESTAURANT" | "SHOP" | "TICKET" | "BOOKING" | "QUEUE";
type Kind = Parameters<typeof props.runKind>[2];
type Res = { ok: boolean; note: string; status: string; pid: string };
const parse = (s: string): J => {
  try {
    return JSON.parse(s) as J;
  } catch {
    return {};
  }
};
const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const bkkDay = (n: number) => new Date(Date.now() + 7 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const GHOST = "สาขาไม่มีจริง";
let tid = "";
/** ร้านที่ข้อสอบนี้สร้าง (เก็บกวาดเฉพาะรายการนี้) */
const tids: string[] = [];
let seq = 0;
/** ป้ายที่ไม่เป็นส่วนหนึ่งของกันและกัน (เครื่องมือบางตัวจับคำบางส่วน) */
const tag = () => `TG${String(++seq).padStart(3, "0")}X`;

try {
  const t = await prisma.tenant.create({ data: { name: "QC AIGAP2", slug: `qc-aigap2-${stamp}` } });
  tid = t.id;
  tids.push(tid);
  const mk = (type: UT, name: string) => prisma.businessUnit.create({ data: { tenantId: tid, type, name, slug: `ag2-${type.toLowerCase()}-${stamp}-${Math.random().toString(36).slice(2, 7)}` } });
  const TYPES: UT[] = ["HOTEL", "SCHOOL", "CLINIC", "RENTAL", "RESTAURANT", "SHOP", "TICKET", "BOOKING", "QUEUE"];
  type U = { id: string; name: string };
  const near: Record<string, U> = {}, far: Record<string, U> = {}, u10: Record<string, U> = {}, u1: Record<string, U> = {};
  for (const ty of TYPES) {
    // สาขาใต้เกิดก่อน (ตัวแรกที่เจอเมื่อหาทั้งร้าน) · "สาขา 10" เกิดก่อน "สาขา 1" (ตัวแรกของการจับคำบางส่วน)
    far[ty] = await mk(ty, `${ty} ใต้ลับ`);
    near[ty] = await mk(ty, `${ty} เหนือ`);
    u10[ty] = await mk(ty, `${ty} สาขา 10`);
    u1[ty] = await mk(ty, `${ty} สาขา 1`);
  }
  const all4 = (ty: UT) => [far[ty]!, near[ty]!, u10[ty]!, u1[ty]!];
  const dupA = await mk("SHOP", "ชื่อซ้ำต่างชนิด"); // ผูก POS
  await mk("HOTEL", "ชื่อซ้ำต่างชนิด"); // ไม่ผูก POS

  // ── POS ผูกสาขาขาย/โรงเรียน/ตั๋ว · ร้านอาหารไม่ผูก (ทางปิดบิลเดิม) ──
  const posSys = (await sys.createSystem(tid, "POS", "POS กลาง")) as { id: string };
  for (const ty of ["SHOP", "SCHOOL", "TICKET"] as UT[]) for (const u of all4(ty)) await sys.linkUnit(tid, posSys.id, u.id);
  await sys.linkUnit(tid, posSys.id, dupA.id);

  // ── ของในแต่ละสาขา ──
  const room: Record<string, string> = {};
  for (const u of all4("HOTEL")) {
    room[u.id] = (await prisma.hotelRoomType.create({ data: { tenantId: tid, unitId: u.id, name: "ห้องวิว" } })).id;
    for (const n of ["101", "102"]) await prisma.hotelRoom.create({ data: { tenantId: tid, unitId: u.id, roomTypeId: room[u.id]!, number: n } });
  }
  const cls: Record<string, string> = {};
  for (const u of all4("SCHOOL")) {
    const c = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId: u.id, name: "ว่ายน้ำ", priceSatang: 10000 } });
    cls[u.id] = (await prisma.schoolClass.create({ data: { tenantId: tid, unitId: u.id, courseId: c.id, name: "รอบเช้า" } })).id;
  }
  for (const u of all4("RENTAL")) await prisma.rentalAsset.create({ data: { tenantId: tid, unitId: u.id, name: "เรือยาง", dailyRateSatang: 1000 } });
  const kitchen: Record<string, { zone: string; item: string }> = {};
  for (const u of all4("RESTAURANT")) {
    await menu.ensureDefaultStations!(tid, u.id);
    const st = (await menu.listStations!(tid, u.id)) as unknown as { id: string }[];
    const cat = await menu.createCategory!(tid, u.id, { name: "จานเดียว" });
    const it = await menu.createItem!(tid, u.id, { categoryId: cat.id, stationId: st[0]!.id, name: "ข้าว", basePrice: 5000 });
    kitchen[u.id] = { zone: String((await rtable.createZone!(tid, u.id, "ในร้าน")).id), item: String(it.id) };
  }
  const openTable = async (unitId: string, name: string) => {
    const tb = await rtable.createTable!(tid, unitId, { zoneId: kitchen[unitId]!.zone, name, seats: 2 });
    const s = await rtable.openSession!(tid, unitId, tb.id, { guestCount: 1 });
    await rorder.createOrder!({ tenantId: tid, unitId, type: "DINE_IN", sessionId: s.id, cart: [{ menuItemId: kitchen[unitId]!.item, qty: 1, choiceIds: [] }], placedByUserId: "qc" });
  };
  const prod: Record<string, string> = {};
  for (const u of [far.SHOP!, near.SHOP!]) prod[u.id] = String((await shopSvc.createProduct!({ tenantId: tid, unitId: u.id }, { name: "เสื้อ", priceSatang: 20000 })).id);

  // ── คน ──
  const ids = (...m: Record<string, U>[]) => m.flatMap((x) => TYPES.map((ty) => x[ty]!.id));
  const KEYS = {
    "hotel.reservation.create": true, "hotel.reservation.cancel": true, "school.enrollment.create": true, "school.enrollment.pay": true, "clinic.patient.create": true,
    "rental.booking.create": true, "restaurant.checkout.create": true, "shop.order.confirm": true, "shop.order.refund": true, "ticket.order.markPaid": true,
    "booking.appointment.setStatus": true, "booking.appointment.create": true, "booking.deposit.refund": true, "queue.ticket.issue": true, "pos.sale.create": true, "pos.sale.priceOverride": true,
  };
  const OWNER: M = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const STAFF_A: M = { role: "STAFF", unitAccess: ids(near), permissions: KEYS };
  const STAFF_10: M = { role: "STAFF", unitAccess: ids(u10), permissions: KEYS };
  const MGR_A: M = { role: "MANAGER", unitAccess: ids(near), permissions: {} };
  const MGR_ALL: M = { role: "MANAGER", unitAccess: ["*"], permissions: {} };
  const who = (id: string, m: M): Actor => actorMod.aiMemberActor(tid, id, m);
  let access = await getAccess(tid);
  const convOf = async (actor: Actor) => (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "aigap2" } })).id;
  const sharedRoom = async () => {
    const id = await convOf(who("u-m", MGR_A));
    await prisma.aiRoom.create({ data: { conversationId: id, tenantId: tid, startedById: "u-m", title: "ห้องร่วม", members: { create: [{ tenantId: tid, userId: "u-m", addedById: "u-m" }] } } });
    return id;
  };
  const statusOf = async (pid: string) => (await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { status: true } })).status;
  const press = async (uid: string, m: M, pid: string): Promise<Res> => {
    const r = await props.executeProposal(m, { tenantId: tid }, pid, { userId: uid, confirm2x: true });
    return { ok: r.ok, note: r.note, status: await statusOf(pid), pid };
  };
  /** ใบที่ไม่มี pin ของเซิร์ฟเวอร์ = ใบที่เสนอก่อนขึ้นระบบ (รอบ 8 · ข้อ A: งานกลุ่มเงิน/แถวต้องถูกปฏิเสธ คง PENDING) */
  const confirmOld = async (uid: string, m: M, kind: Kind, payload: J, conversationId?: string): Promise<Res> => {
    const p = await props.createProposal({ tenantId: tid }, { conversationId: conversationId ?? (await convOf(who(uid, m))), kind, summary: "ข้อสอบ", payload });
    return press(uid, m, p.id);
  };
  const STALE = /เสนอก่อนระบบปรับปรุง.*สั่งใหม่/;
  /** pin ที่เซิร์ฟเวอร์จะใส่ถ้าเจ้าของเสนอ (ค้นจากฐานตรง ๆ ไม่ผ่านโค้ดที่กำลังตรวจ) · ไม่พบ = รหัสที่ไม่มีจริง · กำกวม/ไม่ระบุสาขา = ไม่มี pin */
  const pinsFor = async (kind: Kind, p: J): Promise<J> => {
    const name = typeof p.unitName === "string" ? p.unitName.trim() : "";
    const unitOf = async (type?: UT): Promise<string | null> => {
      if (!name) return null;
      let us = await prisma.businessUnit.findMany({ where: { tenantId: tid, name, ...(type ? { type } : {}) }, select: { id: true } });
      if (us.length > 1 && kind === "pos_create_sale") {
        const l = await prisma.appSystemUnit.findMany({ where: { tenantId: tid, type: "POS", unitId: { in: us.map((u) => u.id) } }, select: { unitId: true } });
        us = us.filter((u) => l.some((x) => x.unitId === u.id));
      }
      return us.length === 1 ? us[0]!.id : us.length === 0 ? "no-such-unit" : null;
    };
    if (kind === "restaurant_close_bill" || kind === "pos_create_sale") {
      const u = await unitOf(kind === "restaurant_close_bill" ? "RESTAURANT" : undefined);
      if (kind === "pos_create_sale" || !u) return u ? { unitId: u } : {};
      // รอบ 10 · H1: ใบปิดโต๊ะตรึงโต๊ะ + รอบบิล + ยอด
      const s0 = await prisma.tableSession.findFirst({ where: { tenantId: tid, unitId: u, status: "OPEN", table: { name: String(p.tableName) } }, select: { id: true, tableId: true } });
      const due = s0 ? (await prisma.restaurantOrderItem.findMany({ where: { order: { sessionId: s0.id }, saleId: null }, select: { lineTotal: true } })).reduce((a, x) => a + x.lineTotal, 0) : 0;
      return { unitId: u, tableId: s0?.tableId ?? "no-such", sessionId: s0?.id ?? "no-such", totalSatang: due };
    }
    if (kind === "school_enroll") {
      const u = await unitOf("SCHOOL");
      if (!u) return {};
      const c = await prisma.schoolCourse.findFirst({ where: { tenantId: tid, unitId: u, name: String(p.courseName) }, select: { id: true, priceSatang: true } });
      const k = c && (await prisma.schoolClass.findFirst({ where: { tenantId: tid, courseId: c.id }, orderBy: { createdAt: "asc" }, select: { id: true } }));
      return { unitId: u, courseId: c?.id ?? "no-such", classId: k?.id ?? "no-such", priceSatang: c?.priceSatang ?? 0 };
    }
    const rowsOf: Partial<Record<Kind, () => Promise<{ id: string; unitId: string }[]>>> = {
      shop_confirm_order: () => prisma.shopOrder.findMany({ where: { tenantId: tid, code: String(p.orderCode) }, select: { id: true, unitId: true } }),
      shop_refund_order: () => prisma.shopOrder.findMany({ where: { tenantId: tid, code: String(p.orderCode) }, select: { id: true, unitId: true } }),
      ticket_mark_paid: () => prisma.ticketOrder.findMany({ where: { tenantId: tid, orderNo: String(p.orderNo), status: "PENDING" }, select: { id: true, unitId: true } }),
      school_mark_paid: () => prisma.schoolEnrollment.findMany({ where: { tenantId: tid, studentPhone: String(p.studentPhone), status: "ENROLLED" }, select: { id: true, unitId: true } }),
    };
    const find = rowsOf[kind];
    if (!find) return {};
    let rows = await find();
    if (name) {
      const us = await prisma.businessUnit.findMany({ where: { tenantId: tid, name }, select: { id: true } });
      rows = rows.filter((x) => us.some((u) => u.id === x.unitId));
    }
    if (rows.length > 1) return {};
    const row = rows[0] ?? { id: "no-such", unitId: "no-such-unit" };
    return { unitId: row.unitId, ...(kind === "ticket_mark_paid" ? { orderId: row.id } : kind === "school_mark_paid" ? { enrollmentId: row.id } : {}) };
  };
  const confirm = async (uid: string, m: M, kind: Kind, payload: J, conversationId?: string): Promise<Res> => confirmOld(uid, m, kind, { ...payload, ...(await pinsFor(kind, payload)) }, conversationId);
  const direct = async (m: M, kind: Kind, payload: J): Promise<{ ok: boolean; note: string }> => {
    try {
      return { ok: true, note: await props.runKind(m, tid, kind, payload, `ag2-${stamp}-${Math.random()}`, "u-direct") };
    } catch (e) {
      return { ok: false, note: e instanceof Error ? e.message : String(e) };
    }
  };
  const run = (actor: Actor, name: string, args: J, conversationId?: string) => tools.runTool({ tenantId: tid, actor, access, ...(conversationId ? { conversationId } : {}) }, name, args);
  /** ให้เครื่องมือเสนอ → {คำตอบ, ใบที่เกิด} */
  const offer = async (actor: Actor, name: string, args: J, inConv?: string) => {
    const conv = inConv ?? (await convOf(actor));
    const text = await run(actor, name, args, conv);
    const row = await prisma.aiProposal.findFirst({ where: { conversationId: conv }, select: { id: true, summary: true } });
    return { text, err: typeof parse(text).error === "string", card: row?.summary ?? "", pid: row?.id ?? "" };
  };
  const mask = (s: string, said: string) => s.replaceAll(said, "@");
  const same = (a: Res, saidA: string, b: Res, saidB: string) => !a.ok && !b.ok && mask(a.note, saidA) === mask(b.note, saidB) && a.status === b.status;

  // ═════════════════════════ 1) kind ที่เลือกสาขาจากชื่อ ═════════════════════════
  console.log("── AIGAP2-1: เลือกสาขาจากชื่อ ──");
  let day = 3;
  type G1 = { n: number; kind: Kind; ty: UT; args: (tg: string, unitName?: string) => Promise<J>; count: (tg: string, unitId?: string) => Promise<number> };
  const nm = (unitName?: string): J => (unitName === undefined ? {} : { unitName });
  const at = (unitId?: string) => ({ tenantId: tid, ...(unitId ? { unitId } : {}) });
  const G1S: G1[] = [
    { n: 1, kind: "hotel_create_reservation", ty: "HOTEL",
      args: async (tg, u) => { day += 1; return { roomTypeName: "ห้องวิว", guestName: tg, checkInDate: bkkDay(day), checkOutDate: bkkDay(day + 1), ...nm(u) }; },
      count: (tg, u) => prisma.hotelReservation.count({ where: { ...at(u), guestName: tg } }) },
    { n: 2, kind: "school_enroll", ty: "SCHOOL",
      args: async (tg, u) => ({ courseName: "ว่ายน้ำ", studentName: tg, studentPhone: `08${tg}`, ...nm(u) }),
      count: (tg, u) => prisma.schoolEnrollment.count({ where: { ...at(u), studentName: tg } }) },
    { n: 3, kind: "clinic_create_patient", ty: "CLINIC",
      args: async (tg, u) => ({ name: tg, phone: "0810000000", ...nm(u) }),
      count: (tg, u) => prisma.patientRecord.count({ where: { ...at(u), name: tg } }) },
    { n: 4, kind: "rental_create_booking", ty: "RENTAL",
      args: async (tg, u) => { day += 1; return { assetName: "เรือยาง", customerName: tg, customerPhone: "0810000000", startDate: bkkDay(day), endDate: bkkDay(day + 1), ...nm(u) }; },
      count: (tg, u) => prisma.rentalBooking.count({ where: { ...at(u), customerName: tg } }) },
    { n: 5, kind: "restaurant_close_bill", ty: "RESTAURANT",
      args: async (tg, u) => { for (const x of all4("RESTAURANT")) await openTable(x.id, tg); return { tableName: tg, payMethod: "CASH", ...nm(u) }; },
      count: (tg, u) => prisma.tableSession.count({ where: { ...at(u), status: "CLOSED", table: { name: tg } } }) },
  ];
  for (const k of G1S) {
    const id = (n: number) => `AIGAP2-1.${k.n}${String(n).padStart(2, "0")}`;
    const A = near[k.ty]!, B = far[k.ty]!;
    const clean = (s: string, said = "") => { const x = said ? mask(s, said) : s; return ![B, u10[k.ty]!, u1[k.ty]!].some((u) => x.includes(u.name)); };
    let g = tag();
    const c1 = await confirm("u-a", STAFF_A, k.kind, await k.args(g, A.name));
    chk(id(1), `[คุม] ${k.kind}: พนักงานสาขาเหนือ ทำของสาขาเหนือ = เกิดที่สาขาเหนือที่เดียว`, c1.ok && (await k.count(g, A.id)) === 1 && (await k.count(g)) === 1, c1);
    g = tag();
    const c2 = await confirm("u-owner", OWNER, k.kind, await k.args(g, B.name));
    chk(id(2), `[คุม] ${k.kind}: เจ้าของ ทำของสาขาใต้ = เกิดที่สาขาใต้`, c2.ok && (await k.count(g, B.id)) === 1 && (await k.count(g)) === 1, c2);
    g = tag();
    const c3 = await confirm("u-m", MGR_A, k.kind, await k.args(g, A.name));
    chk(id(3), `[คุม] ${k.kind}: ผู้จัดการสาขาเหนือ ทำของสาขาเหนือ = เกิด`, c3.ok && (await k.count(g, A.id)) === 1, c3);

    g = tag();
    const x1 = await confirm("u-a", STAFF_A, k.kind, await k.args(g, B.name));
    chk(id(11), `${k.kind}: พนักงานสาขาเหนือ ยืนยันของสาขาใต้ = ไม่เกิดอะไรในร้าน · ใบยังรอ`, !x1.ok && (await k.count(g)) === 0 && x1.status === "PENDING", x1);
    g = tag();
    const x2 = await confirm("u-m", MGR_A, k.kind, await k.args(g, B.name), await sharedRoom());
    chk(id(12), `${k.kind}: ผู้จัดการที่คุมเฉพาะสาขาเหนือ ยืนยันของสาขาใต้ = ไม่เกิดอะไร · ใบยังรอ`, !x2.ok && (await k.count(g)) === 0 && x2.status === "PENDING", x2);
    const x2b = await press("u-owner", OWNER, x2.pid);
    const x2c = await press("u-owner", OWNER, x2.pid);
    chk(id(13), `${k.kind}: เจ้าของกดใบเดียวกันต่อ = สำเร็จที่สาขาใต้ · กดซ้ำไม่เกิดซ้ำ`, !x2.ok && x2b.ok && !x2c.ok && (await k.count(g, B.id)) === 1 && (await k.count(g)) === 1, [x2b, x2c]);
    g = tag();
    const x3 = await direct(STAFF_A, k.kind, await k.args(g, B.name));
    chk(id(14), `${k.kind}: runKind ข้ามสาขา = ไม่เกิดอะไร (ชั้นสอง)`, !x3.ok && (await k.count(g)) === 0, x3);
    const g0 = tag();
    const gh = await confirm("u-a", STAFF_A, k.kind, await k.args(g0, GHOST));
    chk(id(15), `${k.kind}: สาขาต้องห้าม = ข้อความและสถานะเดียวกับชื่อที่ไม่มีจริง · ไม่มีชื่อสาขาอื่นหลุด`, same(x1, B.name, gh, GHOST) && gh.note.includes(A.name) && clean(gh.note) && clean(x1.note, B.name), [x1, gh]);
    g = tag();
    const x4 = await confirm("u-a", STAFF_A, k.kind, await k.args(g));
    // ORACLE-EDIT (รอบ 8 · A): งานกลุ่มที่ต้องมี pin — ใบที่ไม่ระบุสาขาคือใบก่อนขึ้นระบบ ⇒ ให้สั่งใหม่
    const pinnedKind = k.kind === "school_enroll" || k.kind === "restaurant_close_bill";
    chk(id(16), `${k.kind}: ไม่ระบุสาขาในร้านหลายสาขา = ${pinnedKind ? "ใบเก่า ให้สั่งใหม่" : "ให้ระบุ · รายชื่อเฉพาะสาขาที่ทำได้"} · ใบยังรอ`, !x4.ok && x4.status === "PENDING" && (pinnedKind ? STALE.test(x4.note) : x4.note.includes(A.name)) && clean(x4.note) && (await k.count(g)) === 0, x4);
    g = tag();
    const x5 = await confirm("u-ten", STAFF_10, k.kind, await k.args(g, u1[k.ty]!.name));
    chk(id(17), `${k.kind}: ระบุ "สาขา 1" แต่คนกดทำได้แค่ "สาขา 10" = ไม่เกิดอะไร (ไม่จับคำบางส่วน)`, !x5.ok && (await k.count(g)) === 0, x5);
    g = tag();
    const x6 = await confirm("u-owner", OWNER, k.kind, await k.args(g, u1[k.ty]!.name));
    chk(id(18), `${k.kind}: เจ้าของระบุ "สาขา 1" ตรงตัว = ลงสาขา 1 ไม่ใช่สาขา 10`, x6.ok && (await k.count(g, u1[k.ty]!.id)) === 1 && (await k.count(g)) === 1, x6);
    g = tag();
    const x7 = await confirm("u-ten", STAFF_10, k.kind, await k.args(g, u10[k.ty]!.name));
    chk(id(4), `[คุม] ${k.kind}: คนเดียวกันระบุ "สาขา 10" เต็ม = ลงสาขา 10`, x7.ok && (await k.count(g, u10[k.ty]!.id)) === 1, x7);
    g = tag();
    const x8 = await confirm("u-owner", OWNER, k.kind, await k.args(g, "เหนือ"));
    chk(id(19), `${k.kind}: คำบางส่วนในร้านหลายสาขา = ไม่เดา ไม่เกิดอะไร · เจ้าของยังได้รายชื่อครบ`, !x8.ok && (await k.count(g)) === 0 && [A, B, u10[k.ty]!, u1[k.ty]!].every((u) => x8.note.includes(u.name)), x8);
  }

  // ── เปิดบิล POS: มีด่านสาขาแล้ว — ปิดเฉพาะชื่อสาขาหลุด + การเดาคำบางส่วน ──
  {
    const id = (n: number) => `AIGAP2-1.6${String(n).padStart(2, "0")}`;
    const kind: Kind = "pos_create_sale";
    const A = near.SHOP!, B = far.SHOP!;
    const secret = [...TYPES.flatMap((ty) => [far[ty]!, u10[ty]!, u1[ty]!].map((u) => u.name)), "ชื่อซ้ำต่างชนิด"];
    const clean = (s: string, said = "") => { const x = said ? mask(s, said) : s; return !secret.some((n) => x.includes(n)); };
    const args = (tg: string, u?: string): J => ({ lines: [{ name: tg, qty: 1, unitPriceSatang: 1000 }], payType: "CASH", ...nm(u) });
    const count = (tg: string, unitId?: string) => prisma.posSale.count({ where: { ...at(unitId), lines: { some: { name: tg } } } });
    let g = tag();
    const c1 = await confirm("u-a", STAFF_A, kind, args(g, A.name));
    chk(id(1), "[คุม] pos_create_sale: พนักงานสาขาเหนือ เปิดบิลสาขาเหนือ = เกิดที่เดียว", c1.ok && (await count(g, A.id)) === 1 && (await count(g)) === 1, c1);
    g = tag();
    const c2 = await confirm("u-owner", OWNER, kind, args(g, B.name));
    chk(id(2), "[คุม] pos_create_sale: เจ้าของเปิดบิลสาขาใต้ = เกิดที่สาขาใต้", c2.ok && (await count(g, B.id)) === 1, c2);
    g = tag();
    const c3 = await confirm("u-owner", OWNER, kind, args(g, "ชื่อซ้ำต่างชนิด"));
    chk(id(3), "[คุม] pos_create_sale: ชื่อตรงกันสองกิจการแต่ผูก POS แห่งเดียว = ลงแห่งที่ผูก (ผลเดิม)", c3.ok && (await count(g, dupA.id)) === 1, c3);
    g = tag();
    const c4 = await confirm("u-owner", OWNER, kind, args(g, near.HOTEL!.name));
    chk(id(4), "[คุม] pos_create_sale: กิจการที่ไม่ผูก POS = ปฏิเสธด้วยข้อความเดิมทุกตัวอักษร", !c4.ok && c4.status === "FAILED" && c4.note === "ไม่พบจุดขายนี้ในสาขาที่คุณดูแล — ผู้กดยืนยันต้องเข้าถึงสาขานั้นและสาขาต้องผูกระบบขายหน้าร้าน" && (await count(g)) === 0, c4);
    const g1 = tag();
    const x1 = await confirm("u-a", STAFF_A, kind, args(g1, B.name));
    const gh = await confirm("u-a", STAFF_A, kind, args(tag(), GHOST));
    chk(id(11), "[คุม] pos_create_sale: เปิดบิลข้ามสาขา = ไม่มีบิล (ด่านเดิม)", !x1.ok && (await count(g1)) === 0, x1);
    chk(id(12), "pos_create_sale: ชื่อที่ไม่มีจริง = ไม่เปิดชื่อกิจการของสาขาอื่น", !gh.ok && gh.note.includes(A.name) && clean(gh.note), gh);
    chk(id(13), "pos_create_sale: สาขาต้องห้าม = ข้อความและสถานะเดียวกับชื่อที่ไม่มีจริง", same(x1, B.name, gh, GHOST), [x1, gh]);
    g = tag();
    const x2 = await confirm("u-a", STAFF_A, kind, args(g));
    const x2d = await direct(STAFF_A, kind, args(g));
    // ORACLE-EDIT (รอบ 8 · A): ใบที่ไม่ระบุสาขา = ใบก่อนขึ้นระบบ ⇒ ให้สั่งใหม่ · ข้อความ "ให้ระบุ" ยังตรวจที่ชั้นลงมือ
    chk(id(14), "pos_create_sale: ไม่ระบุสาขา = ใบเก่า ให้สั่งใหม่ ใบยังรอ · ชั้นลงมือ = ให้ระบุ รายชื่อเฉพาะที่เข้าได้", !x2.ok && x2.status === "PENDING" && STALE.test(x2.note) && !x2d.ok && x2d.note.includes("กรุณาระบุ") && x2d.note.includes(A.name) && clean(x2d.note) && (await count(g)) === 0, [x2, x2d]);
    g = tag();
    const x3 = await confirm("u-owner", OWNER, kind, args(g, u1.SHOP!.name));
    chk(id(15), "pos_create_sale: เจ้าของระบุ \"สาขา 1\" ตรงตัว = ลงสาขา 1 ไม่ใช่สาขา 10", x3.ok && (await count(g, u1.SHOP!.id)) === 1 && (await count(g)) === 1, x3);
    g = tag();
    const x4 = await confirm("u-owner", OWNER, kind, args(g, "SHOP ใต้"));
    chk(id(16), "pos_create_sale: คำบางส่วนในร้านหลายสาขา = ไม่เดา ไม่มีบิล", !x4.ok && (await count(g)) === 0, x4);
    // การ์ดตอนเสนอ
    const cOwn = await offer(who("u-a", STAFF_A), kind, args("กาแฟ", A.name));
    chk(id(21), "[คุม] การ์ด pos_create_sale: สาขาที่ผู้เสนอเข้าได้ = แสดงชื่อสาขา", cOwn.card.includes(`สาขา: ${A.name}`), cOwn);
    const cHid = await offer(who("u-a", STAFF_A), kind, args("กาแฟ", "SHOP ใต้"));
    chk(id(22), "การ์ด pos_create_sale: คำบางส่วนของสาขาที่เข้าไม่ได้ ไม่เปิดชื่อเต็ม", clean(cHid.card), cHid);
    const cFar = await offer(who("u-a", STAFF_A), kind, args("กาแฟ", B.name));
    const cGh = await offer(who("u-a", STAFF_A), kind, args("กาแฟ", GHOST));
    chk(id(23), "การ์ด pos_create_sale: ชื่อเต็มของสาขาที่เข้าไม่ได้ = การ์ดเดียวกับชื่อที่ไม่มีจริง", mask(cFar.card, B.name) === mask(cGh.card, GHOST) && cGh.card !== "", [cFar.card, cGh.card]);
    const cNest = await offer(who("u-owner", OWNER), kind, args("กาแฟ", u1.SHOP!.name));
    chk(id(24), "การ์ด pos_create_sale: \"สาขา 1\" ไม่แสดงเป็นสาขา 10", cNest.card.includes(`สาขา: ${u1.SHOP!.name}\n`), cNest);
    const cNo = await offer(who("u-owner", OWNER), kind, args("กาแฟ"));
    // รอบ 3: เดิมตรึงว่าได้การ์ด "ยังไม่ได้ระบุ…ยืนยันไม่ได้" — ใบแบบนั้นผู้จัดการที่เข้าได้สาขาเดียวกดแล้วเปิดบิลได้จริง จึงปฏิเสธตั้งแต่ตอนเสนอเหมือน kind อื่น
    chk(id(25), "pos_create_sale: ร้านหลายสาขาไม่ระบุสาขา = บอกให้ระบุตั้งแต่ตอนเสนอ ไม่สร้างใบ", cNo.err && cNo.pid === "" && cNo.text.includes(A.name) && cNo.text.includes(B.name), cNo);
  }

  // ═════════════════════════ 2) kind ที่หาแถวทั้งร้าน ═════════════════════════
  console.log("── AIGAP2-2: หาแถวทั้งร้าน ──");
  const shopOrder = async (unitId: string, code: string, paid: boolean) => {
    const o = await shopSvc.createOrder!({ tenantId: tid, unitId }, { customerName: "ลูกค้า", customerPhone: "1", lines: [{ productId: prod[unitId], qty: 1 }] });
    if (paid) await shopSvc.confirmOrderPaid!({ tenantId: tid, unitId }, o.id);
    await prisma.shopOrder.update({ where: { id: String(o.id) }, data: { code } });
  };
  const enrollment = (unitId: string, tg: string) => prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId, classId: cls[unitId]!, studentName: tg, studentPhone: `08${tg}`, priceSatang: 10000 } });
  const evs: Record<string, string> = {};
  for (const u of [far.TICKET!, near.TICKET!]) evs[u.id] = (await prisma.ticketEvent.create({ data: { tenantId: tid, unitId: u.id, name: "คอนเสิร์ต", startAt: new Date(Date.now() + 86_400_000) } })).id;
  const seats: Record<string, { s: string; f: string }> = {};
  for (const u of [far.BOOKING!, near.BOOKING!]) seats[u.id] = {
    s: (await prisma.bookingService.create({ data: { tenantId: tid, unitId: u.id, name: "ตัดผม", durationMin: 30, priceSatang: 1000 } })).id,
    f: (await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: u.id, name: "ช่าง" } })).id,
  };
  const appt = async (unitId: string, status: "CONFIRMED" | "CANCELLED") => {
    day += 1;
    return (await prisma.appointment.create({ data: { tenantId: tid, unitId, staffId: seats[unitId]!.f, serviceId: seats[unitId]!.s, startAt: new Date(`${bkkDay(day)}T10:00:00+07:00`), endAt: new Date(`${bkkDay(day)}T10:30:00+07:00`), customerName: "นัดลับ", customerPhone: "1", status, ...(status === "CANCELLED" ? { depositSatang: 1000, depositPaidAt: new Date() } : {}) } })).id;
  };
  type G2 = { n: number; kind: Kind; ty: UT; secret: string; make: (unitId: string, tg: string) => Promise<string>; args: (ref: string) => J; done: (tg: string, ref: string, unitId?: string) => Promise<number>; multi: boolean };
  const G2S: G2[] = [
    { n: 1, kind: "shop_confirm_order", ty: "SHOP", secret: "", multi: true, make: async (u, g) => (await shopOrder(u, g, false), g), args: (r) => ({ orderCode: r }),
      done: (g, _r, u) => prisma.shopOrder.count({ where: { ...at(u), code: g, status: "PAID" } }) },
    { n: 2, kind: "shop_refund_order", ty: "SHOP", secret: "", multi: true, make: async (u, g) => (await shopOrder(u, g, true), g), args: (r) => ({ orderCode: r }),
      done: (g, _r, u) => prisma.shopOrder.count({ where: { ...at(u), code: g, status: "REFUNDED" } }) },
    { n: 3, kind: "school_mark_paid", ty: "SCHOOL", secret: "", multi: true, make: async (u, g) => (await enrollment(u, g), `08${g}`), args: (r) => ({ studentPhone: r }),
      done: (g, _r, u) => prisma.schoolEnrollment.count({ where: { ...at(u), studentName: g, status: "PAID" } }) },
    { n: 4, kind: "ticket_mark_paid", ty: "TICKET", secret: "ผู้ซื้อลับ", multi: true,
      make: async (u, g) => (await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: u, eventId: evs[u]!, orderNo: g, buyerName: "ผู้ซื้อลับ", totalSatang: 5000 } }), g), args: (r) => ({ orderNo: r }),
      done: (g, _r, u) => prisma.ticketOrder.count({ where: { ...at(u), orderNo: g, status: "PAID" } }) },
    { n: 5, kind: "cancel_appointment", ty: "BOOKING", secret: "นัดลับ", multi: false, make: (u) => appt(u, "CONFIRMED"), args: (r) => ({ appointmentId: r }),
      done: (_g, r, u) => prisma.appointment.count({ where: { ...at(u), id: r, status: "CANCELLED" } }) },
    { n: 6, kind: "cancel_reservation", ty: "HOTEL", secret: "แขกลับ", multi: false,
      make: async (u, g) => { day += 1; return (await prisma.hotelReservation.create({ data: { tenantId: tid, unitId: u, code: g, status: "CONFIRMED", guestName: "แขกลับ", roomTypeId: room[u]!, checkInDate: new Date(`${bkkDay(day)}T00:00:00Z`), checkOutDate: new Date(`${bkkDay(day + 1)}T00:00:00Z`) } })).id; },
      args: (r) => ({ reservationId: r }), done: (_g, r, u) => prisma.hotelReservation.count({ where: { ...at(u), id: r, status: "CANCELLED" } }) },
  ];
  for (const k of G2S) {
    const id = (n: number) => `AIGAP2-2.${k.n}${String(n).padStart(2, "0")}`;
    const A = near[k.ty]!, B = far[k.ty]!;
    let g = tag();
    let r = await k.make(A.id, g);
    const c1 = await confirm("u-a", STAFF_A, k.kind, k.args(r));
    chk(id(1), `[คุม] ${k.kind}: พนักงานสาขาเหนือ ทำแถวของสาขาเหนือ = สำเร็จ`, c1.ok && (await k.done(g, r, A.id)) === 1, c1);
    g = tag();
    r = await k.make(B.id, g);
    const c2 = await confirm("u-owner", OWNER, k.kind, k.args(r));
    chk(id(2), `[คุม] ${k.kind}: เจ้าของทำแถวของสาขาใต้ = สำเร็จ`, c2.ok && (await k.done(g, r, B.id)) === 1, c2);
    g = tag();
    r = await k.make(B.id, g);
    const x1 = await confirm("u-a", STAFF_A, k.kind, k.args(r));
    chk(id(11), `${k.kind}: พนักงานสาขาเหนือ ทำแถวของสาขาใต้ = แถวไม่เปลี่ยน · ใบยังรอ`, !x1.ok && (await k.done(g, r)) === 0 && x1.status === "PENDING", x1);
    const no = tag();
    const gh = await confirm("u-a", STAFF_A, k.kind, k.args(no));
    chk(id(15), `${k.kind}: แถวของสาขาต้องห้าม = ข้อความและสถานะเดียวกับรหัสที่ไม่มีจริง`, same(x1, r, gh, no) && (!k.secret || !x1.note.includes(k.secret)) && !x1.note.includes(B.name), [x1, gh]);
    g = tag();
    r = await k.make(B.id, g);
    const x2 = await confirm("u-m", MGR_A, k.kind, k.args(r), await sharedRoom());
    chk(id(12), `${k.kind}: ผู้จัดการที่คุมเฉพาะสาขาเหนือ ทำแถวของสาขาใต้ = แถวไม่เปลี่ยน · ใบยังรอ`, !x2.ok && (await k.done(g, r)) === 0 && x2.status === "PENDING", x2);
    const x2b = await press("u-owner", OWNER, x2.pid);
    chk(id(13), `${k.kind}: เจ้าของกดใบเดียวกันต่อ = สำเร็จ`, !x2.ok && x2b.ok && (await k.done(g, r, B.id)) === 1, x2b);
    g = tag();
    r = await k.make(B.id, g);
    const x3 = await direct(STAFF_A, k.kind, k.args(r));
    chk(id(14), `${k.kind}: runKind ข้ามสาขา = แถวไม่เปลี่ยน (ชั้นสอง)`, !x3.ok && (await k.done(g, r)) === 0, x3);
    if (!k.multi) continue;
    // รหัสเดียวกันสองสาขา (สร้างสาขาเหนือก่อน แล้วสาขาใต้ใหม่กว่า — และกลับกันในข้อถัดไป)
    const flip: Res[] = [];
    let moved = 0, right = 0;
    for (const order of [[A, B], [B, A]]) {
      g = tag();
      for (const u of order) r = await k.make(u!.id, g);
      const y = await confirm("u-a", STAFF_A, k.kind, k.args(r));
      flip.push(y);
      moved += await k.done(g, r, B.id);
      right += await k.done(g, r, A.id);
    }
    // ORACLE-EDIT (รอบ 8 · A): ใบที่ไม่มี pin และรหัสซ้ำสองสาขา = ไม่เดาจากสิทธิ์คนกด (เดิม: ลงของสาขาเหนือ — การ์ดไม่ได้บอกว่าสาขาไหน)
    chk(id(16), `${k.kind}: ใบเก่า รหัสเดียวกันมีสองสาขา พนักงานสาขาเหนือกด = ไม่แตะแถวใดเลย ให้สั่งใหม่ ใบยังรอ`, moved === 0 && right === 0 && flip.every((y) => !y.ok && y.status === "PENDING" && STALE.test(y.note)), [flip, moved, right]);
    g = tag();
    for (const u of [A, B]) r = await k.make(u.id, g);
    const o1 = await confirm("u-owner", OWNER, k.kind, k.args(r));
    chk(id(17), `${k.kind}: รหัสเดียวกันสองสาขาและทำได้ทั้งคู่ = ไม่เลือกเอง ไม่มีแถวใดเปลี่ยน · ใบยังรอ`, !o1.ok && (await k.done(g, r)) === 0 && o1.status === "PENDING", o1);
    const o2 = await direct(OWNER, k.kind, k.args(r));
    chk(id(18), `${k.kind}: ชั้นลงมือบอกว่ามีหลายสาขา พร้อมชื่อสาขาที่ทำได้`, !o2.ok && o2.note.includes(A.name) && o2.note.includes(B.name) && (await k.done(g, r)) === 0, o2);
    const picked: Res[] = [];
    let hit = 0;
    for (const u of [A, B]) {
      g = tag();
      for (const v of [A, B]) r = await k.make(v.id, g);
      picked.push(await confirm("u-owner", OWNER, k.kind, { ...k.args(r), unitName: u.name }));
      hit += (await k.done(g, r, u.id)) === 1 && (await k.done(g, r)) === 1 ? 1 : 0;
    }
    chk(id(19), `${k.kind}: ระบุชื่อสาขามาด้วย = ลงสาขาที่ระบุ (ทั้งสองทาง)`, hit === 2, picked);
    g = tag();
    r = await k.make(B.id, g);
    const w1 = await confirm("u-a", STAFF_A, k.kind, { ...k.args(r), unitName: B.name });
    const w2 = await confirm("u-a", STAFF_A, k.kind, { ...k.args(r), unitName: GHOST });
    chk(id(20), `${k.kind}: ระบุชื่อสาขาต้องห้าม = เหมือนชื่อสาขาที่ไม่มีจริง`, same(w1, B.name, w2, GHOST) && w1.status === "PENDING" && (await k.done(g, r)) === 0, [w1, w2]);
  }
  // คืนมัดจำ: service ตรวจสิทธิ์สดอยู่แล้ว (เงินไม่ข้ามสาขา) — ตรวจเฉพาะ "ใบไม่ตาย + แยกไม่ออกจากไม่พบ" · การคืนเงินจริงอยู่ใน qc-sec-s1.12
  {
    const kind: Kind = "booking_refund_deposit";
    const hid = await appt(far.BOOKING!.id, "CANCELLED");
    const own = await appt(near.BOOKING!.id, "CANCELLED");
    const x = await confirm("u-m", MGR_A, kind, { appointmentId: hid }); // งานเงิน: ด่านผู้อนุมัติให้เจ้าของ/ผู้จัดการกดเท่านั้น
    const gh = await confirm("u-m", MGR_A, kind, { appointmentId: "no-such-appointment" });
    chk("AIGAP2-2.711", "booking_refund_deposit: นัดของสาขาต้องห้าม = ใบยังรอ · ข้อความเดียวกับรหัสที่ไม่มีจริง", same(x, hid, gh, "no-such-appointment") && x.status === "PENDING", [x, gh]);
    const c = await confirm("u-m", MGR_A, kind, { appointmentId: own });
    chk("AIGAP2-2.701", "[คุม] booking_refund_deposit: นัดของสาขาตัวเอง = ผ่านด่านสาขาไปถึงบริการคืนมัดจำ (ไม่ใช่ \"ไม่พบนัดหมายนี้\")", c.note !== gh.note, c);
  }

  // ═════════════════════════ 3) ปฏิเสธตั้งแต่ตอนเสนอ ═════════════════════════
  console.log("── AIGAP2-3: ตอนเสนอ ──");
  const toolArgs: { n: number; name: string; ty: UT; a: J }[] = [
    { n: 1, name: "hotel_create_reservation", ty: "HOTEL", a: { roomTypeName: "ห้องวิว", guestName: "คุณพัก", checkInDate: bkkDay(90), checkOutDate: bkkDay(91) } },
    { n: 2, name: "school_enroll", ty: "SCHOOL", a: { courseName: "ว่ายน้ำ", studentName: "น้อง", studentPhone: "081" } },
    { n: 3, name: "clinic_create_patient", ty: "CLINIC", a: { name: "คนไข้", phone: "081" } },
    { n: 4, name: "rental_create_booking", ty: "RENTAL", a: { assetName: "เรือยาง", customerName: "ลูกค้า", customerPhone: "081", startDate: bkkDay(90), endDate: bkkDay(91) } },
    { n: 5, name: "restaurant_close_bill", ty: "RESTAURANT", a: { tableName: "A1" } },
    { n: 6, name: "booking_create_appointment", ty: "BOOKING", a: { serviceName: "ตัดผม", dateStr: bkkDay(9), startMin: 600, customerName: "ลูกค้า", customerPhone: "081" } },
    { n: 7, name: "queue_issue_ticket", ty: "QUEUE", a: {} },
  ];
  const apiKey = await prisma.apiKey.create({ data: { tenantId: tid, name: "คีย์กลาง", keyHash: `ag2-${stamp}`, prefix: "ag2" } });
  const generalKey = actorMod.aiApiKeyActor({ tenantId: tid, keyId: apiKey.id, scopes: [], systemId: null });
  const defs = tools.toolRegistry();
  for (const u of [near.RESTAURANT!, far.RESTAURANT!]) await openTable(u.id, "A1"); // รอบ 10 · H1: เสนอปิดโต๊ะได้เฉพาะโต๊ะที่มีบิลค้าง
  for (const k of toolArgs) {
    const id = (n: number) => `AIGAP2-3.${k.n}${String(n).padStart(2, "0")}`;
    const A = near[k.ty]!, B = far[k.ty]!;
    const clean = (s: string, said = "") => { const x = said ? mask(s, said) : s; return ![B, u10[k.ty]!, u1[k.ty]!].some((u) => x.includes(u.name)); };
    const sa = who("u-a", STAFF_A);
    const c1 = await offer(sa, k.name, { ...k.a, unitName: A.name });
    chk(id(1), `[คุม] ${k.name}: ระบุชื่อเต็มของสาขาที่เข้าได้ = เสนอได้`, !c1.err && c1.pid !== "", c1);
    chk(id(5), `${k.name}: การ์ดบอกชื่อสาขาที่จะลง`, c1.card.includes(A.name), c1);
    const x1 = await offer(sa, k.name, k.a);
    chk(id(11), `${k.name}: ร้านหลายสาขาไม่ระบุสาขา = บอกให้ระบุชื่อเต็ม ไม่สร้างใบ · รายชื่อเฉพาะสาขาที่ผู้เสนอเข้าได้`, x1.err && x1.pid === "" && x1.text.includes(A.name) && clean(x1.text), x1);
    const x2 = await offer(sa, k.name, { ...k.a, unitName: B.name });
    const x3 = await offer(sa, k.name, { ...k.a, unitName: GHOST });
    chk(id(12), `${k.name}: ระบุสาขาที่เข้าไม่ได้ = ไม่สร้างใบ · คำตอบเดียวกับชื่อที่ไม่มีจริง`, x2.err && x2.pid === "" && x3.err && mask(x2.text, B.name) === mask(x3.text, GHOST) && clean(x2.text, B.name), [x2, x3]);
    const x4 = await offer(who("u-owner", OWNER), k.name, { ...k.a, unitName: "เหนือ" });
    chk(id(13), `${k.name}: คำบางส่วน = ไม่สร้างใบ · เจ้าของได้รายชื่อครบ`, x4.err && x4.pid === "" && x4.text.includes(A.name) && x4.text.includes(B.name), x4);
    const c2 = await offer(generalKey, k.name, { ...k.a, unitName: B.name });
    chk(id(2), `[คุม] ${k.name}: คีย์ API กลางเสนอสาขาใดก็ได้เหมือนเดิม`, !c2.err && c2.pid !== "", c2);
    const def = JSON.stringify(defs.find((d) => d.def.name === k.name)?.def.parameters ?? {});
    chk(id(14), `${k.name}: คำอธิบาย unitName บอกให้ใช้ชื่อเต็มตรงตัว`, def.includes("ชื่อเต็มตรงตัว"), def.slice(0, 300), "MINOR");
  }
  // รหัสออเดอร์/นักเรียนที่ตรงหลายสาขา
  for (const [n, name, kind] of [[8, "shop_confirm_order", G2S[0]!], [9, "school_mark_paid", G2S[2]!]] as const) {
    const A = near[kind.ty]!, B = far[kind.ty]!;
    const g = tag();
    let r = "";
    for (const u of [A, B]) r = await kind.make(u.id, g);
    const x = await offer(who("u-owner", OWNER), name, kind.args(r));
    chk(`AIGAP2-3.${n}11`, `${name}: รหัสตรงหลายสาขาที่ผู้เสนอเข้าได้ = ให้ระบุสาขา ไม่สร้างใบ`, x.err && x.pid === "" && x.text.includes(A.name) && x.text.includes(B.name), x);
    const y = await offer(who("u-a", STAFF_A), name, kind.args(r));
    const pressed = y.pid ? await press("u-a", STAFF_A, y.pid) : null;
    chk(`AIGAP2-3.${n}12`, `${name}: ผู้เสนอเข้าได้สาขาเดียว = เสนอได้ การ์ดบอกสาขา ลงสาขานั้น`, !y.err && y.card.includes(A.name) && !y.card.includes(B.name) && pressed?.ok === true && (await kind.done(g, r, A.id)) === 1 && (await kind.done(g, r, B.id)) === 0, [y, pressed]);
    const g2 = tag();
    for (const u of [A, B]) r = await kind.make(u.id, g2);
    const z = await offer(who("u-owner", OWNER), name, { ...kind.args(r), unitName: B.name });
    const zp = z.pid ? await press("u-owner", OWNER, z.pid) : null;
    chk(`AIGAP2-3.${n}13`, `${name}: ระบุสาขา = เสนอได้ การ์ดบอกสาขา ลงสาขานั้นที่เดียว`, !z.err && z.card.includes(B.name) && zp?.ok === true && (await kind.done(g2, r, B.id)) === 1 && (await kind.done(g2, r)) === 1, [z, zp]);
  }
  // คีย์ API กลางเสนอ → เจ้าของกด = สำเร็จ · คนไม่ใช่เจ้าของกด = ไม่พบ
  {
    const g = tag();
    const p1 = await offer(generalKey, "clinic_create_patient", { name: g, phone: "0810000000", unitName: far.CLINIC!.name });
    const n1 = p1.pid ? await press("u-mall", MGR_ALL, p1.pid) : null;
    const before = await prisma.patientRecord.count({ where: { tenantId: tid, name: g } });
    const o1 = p1.pid ? await press("u-owner", OWNER, p1.pid) : null;
    chk("AIGAP2-3.021", "[คุม] คีย์กลางเสนอเพิ่มผู้ป่วย → ผู้จัดการทุกสาขากด = ไม่พบ · เจ้าของกด = เกิดที่สาขาที่ระบุ", n1?.ok === false && n1.note.includes("ไม่พบข้อเสนอนี้") && before === 0 && o1?.ok === true && (await prisma.patientRecord.count({ where: { tenantId: tid, unitId: far.CLINIC!.id, name: g } })) === 1, [p1, n1, o1]);
    const h = tag();
    await shopOrder(far.SHOP!.id, h, false);
    const p2 = await offer(generalKey, "shop_confirm_order", { orderCode: h });
    const n2 = p2.pid ? await press("u-mall", MGR_ALL, p2.pid) : null;
    const b2 = await prisma.shopOrder.count({ where: { tenantId: tid, code: h, status: "PAID" } });
    const o2 = p2.pid ? await press("u-owner", OWNER, p2.pid) : null;
    chk("AIGAP2-3.022", "[คุม] คีย์กลางเสนอรับเงินออเดอร์ → ผู้จัดการทุกสาขากด = ไม่พบ · เจ้าของกด = รับเงิน", n2?.ok === false && n2.note.includes("ไม่พบข้อเสนอนี้") && b2 === 0 && o2?.ok === true && (await prisma.shopOrder.count({ where: { tenantId: tid, code: h, status: "PAID" } })) === 1, [p2, n2, o2]);
  }

  // ═════════════════════════ 4) แผนหลายขั้น ═════════════════════════
  console.log("── AIGAP2-4: แผน ──");
  {
    const step = (tg: string, u: string) => ({ kind: "clinic_create_patient", summary: tg, payload: { name: tg, phone: "0810000000", unitName: u } });
    const cnt = (tg: string) => prisma.patientRecord.count({ where: { tenantId: tid, name: tg } });
    const planStatus = async (pid: string) => (await prisma.aiPlan.findUniqueOrThrow({ where: { id: pid }, select: { status: true } })).status;
    const [a, b] = [tag(), tag()];
    const plan = await plans.createPlan({ tenantId: tid }, { conversationId: await sharedRoom(), title: "แผน", steps: [step(a, near.CLINIC!.name), step(b, far.CLINIC!.name)] });
    const x = await plans.executePlan(MGR_A, { tenantId: tid }, plan.id, { userId: "u-m" });
    chk("AIGAP2-4.11", "แผนที่มีขั้นของสาขาต้องห้าม = ไม่ทำสักขั้น · แผนยังรอ", !x.ok && (await cnt(a)) === 0 && (await cnt(b)) === 0 && (await planStatus(plan.id)) === "PENDING", [x, await planStatus(plan.id)]);
    chk("AIGAP2-4.12", "แผน: คำตอบบอกขั้นและเหตุ โดยไม่เปิดชื่อสาขาอื่น", x.results.length === 1 && x.results[0]!.note.includes("ไม่พบ") && !x.results[0]!.note.includes(u10.CLINIC!.name), x);
    const y = await plans.executePlan(OWNER, { tenantId: tid }, plan.id, { userId: "u-owner" });
    chk("AIGAP2-4.13", "แผนเดียวกัน เจ้าของกดต่อ = ทำครบทุกขั้น", y.ok && (await cnt(a)) === 1 && (await cnt(b)) === 1, y);
    const c = tag();
    const p2 = await plans.createPlan({ tenantId: tid }, { conversationId: await sharedRoom(), title: "แผน", steps: [step(c, near.CLINIC!.name)] });
    const z = await plans.executePlan(MGR_A, { tenantId: tid }, p2.id, { userId: "u-m" });
    chk("AIGAP2-4.01", "[คุม] แผนของสาขาตัวเอง = ทำได้", z.ok && (await cnt(c)) === 1, z);
    // ขั้นหลังใช้ของที่ขั้นก่อนเพิ่งสร้าง — ด่านก่อนเริ่มต้องไม่ขวาง
    const d = tag();
    const p3 = await plans.createPlan({ tenantId: tid }, { conversationId: await sharedRoom(), title: "แผน", steps: [
      { kind: "school_enroll", summary: "สมัคร", pinned: true, payload: await (async () => { const p = { courseName: "ว่ายน้ำ", studentName: d, studentPhone: `08${d}`, unitName: near.SCHOOL!.name }; return { ...p, ...(await pinsFor("school_enroll", p)) }; })() },
      { kind: "school_mark_paid", summary: "รับเงิน", pinned: true, payload: { studentPhone: `08${d}`, unitId: near.SCHOOL!.id, fromStep: 0 } },
    ] as never }); // ORACLE-EDIT (รอบ 8 · A): แผนที่เซิร์ฟเวอร์ตรึงแล้ว
    const w = await plans.executePlan(MGR_A, { tenantId: tid }, p3.id, { userId: "u-m" });
    chk("AIGAP2-4.02", "[คุม] แผนสมัครเรียนแล้วรับชำระคนเดียวกัน = ทำได้ทั้งสองขั้น", w.ok && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: d, status: "PAID" } })) === 1, w);
  }

  // ═════════════════════════ 5) queue_waiting ═════════════════════════
  console.log("── AIGAP2-5: queue_waiting ──");
  {
    const settings = await import("@/lib/core/settings/service");
    const line = near.BOOKING!;
    const set = (await settings.setSettings({ ...OWNER, userId: "u-owner" } as never, { tenantId: tid }, [{ key: "booking.queue.singleLine", scope: "UNIT", scopeId: line.id, value: true }] as never)) as { ok?: boolean };
    const issue = async (unitId: string, prefix: string) => {
      const ty = await prisma.queueType.create({ data: { tenantId: tid, unitId, code: `G${prefix}`, name: `ประเภท${prefix}`, prefix } });
      return queueSvc.issueTicket!({ tenantId: tid, unitId, typeId: ty.id, channel: "STAFF", actorType: "STAFF" });
    };
    await issue(near.QUEUE!.id, "N");
    await issue(line.id, "L");
    const NO_LINE: M = { role: "STAFF", unitAccess: ids(near), permissions: { "queue.ticket.issue": true } };
    const LINE: M = { ...NO_LINE, permissions: { "booking.queue.operate": true } };
    const ask = (uid: string, m: M) => run(who(uid, m), "queue_waiting", {});
    const o = await ask("u-owner", OWNER), l = await ask("u-l", LINE), n = await ask("u-nl", NO_LINE);
    chk("AIGAP2-5.01", "[คุม] queue_waiting: เจ้าของและคนที่ดูจอแถวเดียวได้ เห็นบัตรทั้งสองกิจการ", set.ok === true && [o, l].every((s) => s.includes("ประเภทN") && s.includes("ประเภทL")), [o, l]);
    chk("AIGAP2-5.02", "[คุม] queue_waiting: คนที่ดูจอแถวเดียวไม่ได้ ยังเห็นบัตรของกิจการบัตรคิว", n.includes("ประเภทN"), n);
    chk("AIGAP2-5.12", "queue_waiting: สาขาที่ถูกตัดมีบอกในช่อง \"ข้าม\" (ไม่ใช่ \"ไม่มีคิว\") · คนที่เห็นครบไม่มีช่องนี้", JSON.stringify(parse(n).ข้าม ?? "").includes(line.name) && parse(o).ข้าม === undefined && parse(l).ข้าม === undefined, [n, o]);
    chk("AIGAP2-5.11", "queue_waiting: คนที่ดูจอแถวเดียวไม่ได้ ไม่เห็นบัตรของสาขาแถวเดียว (หน้าเว็บพาไปจอที่ต้องผ่าน lineAccess)", !n.includes("ประเภทL"), n);
  }

  // ═════════════════════════ 7) รอบ 2 ═════════════════════════
  console.log("── AIGAP2-7: รอบ 2 (ผู้ตรวจอิสระ) ──");
  {
    const mgrOf = (...unitIds: string[]): M => ({ role: "MANAGER", unitAccess: unitIds, permissions: {} });
    /** ห้องที่ผู้จัดการสองสาขาเห็นร่วมกัน (ผู้เสนอ u-p · คนกด u-q) */
    const pairRoom = async (p: M) => {
      const id = await convOf(who("u-p", p));
      await prisma.aiRoom.create({ data: { conversationId: id, tenantId: tid, startedById: "u-p", title: "ห้องคู่", members: { create: ["u-p", "u-q"].map((userId) => ({ tenantId: tid, userId, addedById: "u-p" })) } } });
      return id;
    };
    /** u-p เสนอผ่านเครื่องมือ → u-q (คนละสาขา) กด → u-p กดเอง */
    const cross = async (p: M, q: M, name: string, args: J, countOf: () => Promise<number>) => {
      const c = await offer(who("u-p", p), name, args, await pairRoom(p));
      const x = c.pid ? await press("u-q", q, c.pid) : null;
      const after = await countOf();
      const y = c.pid ? await press("u-p", p, c.pid) : null;
      return { c, x, after, y, held: c.pid !== "" && x?.ok === false && x.status === "PENDING" && after === 0 && y?.ok === true };
    };
    const TA = near.TICKET!, TB = far.TICKET!, SA = near.SHOP!, SB = far.SHOP!;
    const ticket = (u: string, orderNo: string, status: "PENDING" | "PAID", buyerName: string) => prisma.ticketOrder.create({ data: { tenantId: tid, unitId: u, eventId: evs[u]!, orderNo, buyerName, totalSatang: 123400, status } });
    const paid = (orderNo: string, u: string) => prisma.ticketOrder.count({ where: { tenantId: tid, unitId: u, orderNo, status: "PAID" } });
    const own = who("u-owner", OWNER);

    // R1 ตั๋ว
    let g = tag();
    await ticket(TA.id, g, "PENDING", "คุณเหนือ");
    let c = await offer(who("u-m", MGR_A), "ticket_mark_paid", { orderNo: g });
    let r: Res | null = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-7.01", "[คุม] ตั๋ว: เสนอผ่านเครื่องมือแล้วกด = จ่ายเฉพาะใบนั้น", r?.ok === true && (await paid(g, TA.id)) === 1, [c, r]);
    chk("AIGAP2-7.10", "ตั๋ว: การ์ดบอกสาขา ผู้ซื้อ และยอด", c.card.includes(TA.name) && c.card.includes("คุณเหนือ") && c.card.includes("1,234"), c);
    g = tag();
    await ticket(TA.id, g, "PAID", "คุณเหนือ");
    await ticket(TB.id, g, "PENDING", "คุณใต้");
    c = await offer(own, "ticket_mark_paid", { orderNo: g });
    chk("AIGAP2-7.11", "ตั๋ว: เลขซ้ำสองสาขา ใบหนึ่งจ่ายแล้ว = ตอนเสนอให้ระบุสาขา ไม่สร้างใบ", c.err && c.pid === "" && c.text.includes(TA.name) && c.text.includes(TB.name), c);
    r = await confirmOld("u-owner", OWNER, "ticket_mark_paid", { orderNo: g });
    const d12 = await direct(OWNER, "ticket_mark_paid", { orderNo: g });
    chk("AIGAP2-7.12", "ตั๋ว: ใบที่ไม่ตรึงสาขา เลขซ้ำและใบหนึ่งจ่ายแล้ว = ไม่รับเงินของอีกสาขา ใบยังรอ · ชั้นลงมือบอกให้ระบุสาขา", !r.ok && r.status === "PENDING" && !d12.ok && d12.note.includes("กรุณาระบุสาขา") && (await paid(g, TB.id)) === 0, r);
    c = await offer(own, "ticket_mark_paid", { orderNo: g, unitName: TA.name });
    chk("AIGAP2-7.13", "ตั๋ว: ระบุสาขาที่ใบจ่ายแล้ว = ไม่พบใบที่รอชำระ ไม่สร้างใบ", c.err && c.pid === "" && (await paid(g, TB.id)) === 0, c);
    c = await offer(own, "ticket_mark_paid", { orderNo: g, unitName: TB.name });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-7.14", "ตั๋ว: ระบุสาขาที่ยังรอ = การ์ดบอกสาขานั้น และจ่ายเฉพาะใบนั้น", c.card.includes(TB.name) && c.card.includes("คุณใต้") && r?.ok === true && (await paid(g, TB.id)) === 1, [c, r]);
    g = tag();
    await ticket(TA.id, g, "PENDING", "คุณเหนือ");
    await ticket(TB.id, g, "PENDING", "คุณใต้");
    const d15 = await direct(OWNER, "ticket_mark_paid", { orderNo: g });
    chk("AIGAP2-7.15", "ตั๋ว: เลขซ้ำและรอทั้งคู่ = ข้อความบอกให้ระบุสาขา (ไม่ใช่ \"ระบุเลขให้ชัด\")", !d15.ok && d15.note.includes("กรุณาระบุสาขา") && d15.note.includes(TA.name) && d15.note.includes(TB.name), d15);
    let z = await cross(mgrOf(TA.id), mgrOf(TB.id), "ticket_mark_paid", { orderNo: g }, () => paid(g, TB.id));
    chk("AIGAP2-7.16", "ตั๋ว: ผู้จัดการเหนือเสนอ ผู้จัดการใต้กด = ไม่รับเงินของใต้ ใบยังรอ · ผู้จัดการเหนือกด = ลงของเหนือ", z.held && (await paid(g, TA.id)) === 1 && (await paid(g, TB.id)) === 0, z);
    g = tag();
    await shopOrder(SA.id, g, false);
    await shopOrder(SB.id, g, false);
    const sp = (u: string, status: "PAID" | "REFUNDED") => prisma.shopOrder.count({ where: { tenantId: tid, unitId: u, code: g, status } });
    z = await cross(mgrOf(SA.id), mgrOf(SB.id), "shop_confirm_order", { orderCode: g }, () => sp(SB.id, "PAID"));
    chk("AIGAP2-7.02", "[คุม] ออเดอร์ร้านออนไลน์: ผู้จัดการเหนือเสนอ ผู้จัดการใต้กด = ไม่ลงของใต้ ใบยังรอ · ผู้จัดการเหนือกด = ลงของเหนือ", z.held && (await sp(SA.id, "PAID")) === 1 && (await sp(SB.id, "PAID")) === 0, z);
    g = tag();
    await shopOrder(SA.id, g, true);
    await shopOrder(SB.id, g, true);
    c = await offer(own, "shop_refund_order", { orderCode: g, unitName: SB.name });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-7.03", "[คุม] คืนเงินออเดอร์ผ่านเครื่องมือจริง: คืนเฉพาะสาขาที่ระบุ อีกสาขายัง PAID", c.card.includes(SB.name) && r?.ok === true && (await sp(SB.id, "REFUNDED")) === 1 && (await sp(SA.id, "PAID")) === 1, [c, r]);

    // R2 ผู้เสนอไม่พบแถว
    for (const [i, name, k] of [[1, "shop_confirm_order", G2S[0]!], [2, "shop_refund_order", G2S[1]!], [3, "school_mark_paid", G2S[2]!], [4, "ticket_mark_paid", G2S[3]!]] as const) {
      const h = tag(), no = tag();
      const ref = await k.make(far[k.ty]!.id, h);
      const x = await offer(who("u-a", STAFF_A), name, k.args(ref));
      const gh = await offer(who("u-a", STAFF_A), name, k.args(ref.replace(h, no)));
      chk(`AIGAP2-7.2${i}`, `${name}: ผู้เสนอไม่มีสิทธิ์สาขาของแถว = ไม่สร้างใบ · คำตอบเดียวกับรหัสที่ไม่มีจริง`, x.err && x.pid === "" && gh.err && gh.pid === "" && x.text.replaceAll(h, "@") === gh.text.replaceAll(no, "@"), [x, gh]);
      const u1x = await offer(who("u-a", STAFF_A), name, { ...k.args(ref), unitName: far[k.ty]!.name });
      const u2x = await offer(who("u-a", STAFF_A), name, { ...k.args(ref), unitName: GHOST });
      chk(`AIGAP2-7.3${i}`, `${name}: ระบุชื่อสาขาที่เข้าไม่ได้ = ไม่สร้างใบ · คำตอบเดียวกับชื่อสาขาที่ไม่มีจริง`, u1x.err && u1x.pid === "" && u2x.pid === "" && mask(u1x.text, far[k.ty]!.name) === mask(u2x.text, GHOST), [u1x, u2x]);
      const ky = await offer(generalKey, name, k.args(ref));
      chk(`AIGAP2-7.0${i + 3}`, `[คุม] ${name}: คีย์ API กลางเสนอแถวของสาขาใดก็ได้`, !ky.err && ky.pid !== "", ky);
    }
    const two = tag();
    for (const n of ["ก", "ข"]) await prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: near.SCHOOL!.id, classId: cls[near.SCHOOL!.id]!, studentName: `น้อง${n}`, studentPhone: two } });
    const m1 = await offer(who("u-a", STAFF_A), "school_mark_paid", { studentPhone: two });
    const m2 = await offer(who("u-a", STAFF_A), "school_mark_paid", { studentPhone: two, unitName: near.SCHOOL!.name });
    chk("AIGAP2-7.25", "school_mark_paid: เบอร์เดียวหลายคน = บอกตั้งแต่ตอนเสนอว่าหลายคน (ทั้งระบุ/ไม่ระบุสาขา) ไม่สร้างใบ", [m1, m2].every((x) => x.err && x.pid === "" && x.text.includes("หลายคน")), [m1, m2]);

    // R3 แผน
    const enrollStep = (n: string, u: string) => ({ kind: "school_enroll", summary: "สมัคร", payload: { courseName: "ว่ายน้ำ", studentName: n, studentPhone: `08${n}`, unitName: u } });
    const payStep = (n: string) => ({ kind: "school_mark_paid", summary: "รับเงิน", payload: { studentPhone: `08${n}` } });
    const plan = async (uid: string, m: M, steps: ReturnType<typeof enrollStep | typeof payStep>[], room = false) => {
      const pinnedSteps = [];
      for (const [i, st] of steps.entries()) {
        const from = steps.slice(0, i).findIndex((q) => q.kind === "school_enroll" && q.payload.studentPhone === st.payload.studentPhone);
        const pins = st.kind === "school_mark_paid" && from >= 0 ? { unitId: (await pinsFor("school_enroll", steps[from]!.payload as J)).unitId, fromStep: from } : await pinsFor(st.kind as Kind, st.payload as J);
        pinnedSteps.push({ ...st, payload: { ...st.payload, ...pins }, pinned: true });
      }
      const p = await plans.createPlan({ tenantId: tid }, { conversationId: room ? await sharedRoom() : await convOf(who(uid, m)), title: "แผน", steps: pinnedSteps as never });
      const x = await plans.executePlan(m, { tenantId: tid }, p.id, { userId: uid });
      return { x, status: (await prisma.aiPlan.findUniqueOrThrow({ where: { id: p.id }, select: { status: true } })).status };
    };
    const rows = (n: string) => prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: n } });
    let [a, b] = [tag(), tag()];
    await enrollment(far.SCHOOL!.id, b);
    let q = await plan("u-m", MGR_A, [enrollStep(a, near.SCHOOL!.name), payStep(b)], true);
    chk("AIGAP2-7.41", "แผน [สมัคร ก ที่เหนือ → รับเงิน ข ที่ใต้] ผู้จัดการเหนือกด = ไม่ทำสักขั้น แผนยังรอ", !q.x.ok && (await rows(a)) === 0 && q.status === "PENDING", q);
    a = tag();
    q = await plan("u-e", { role: "STAFF", unitAccess: [near.SCHOOL!.id], permissions: { "school.enrollment.create": true } }, [enrollStep(a, near.SCHOOL!.name), payStep(a)]);
    chk("AIGAP2-7.42", "แผน [สมัคร → รับเงินคนเดียวกัน] คนกดไม่มีสิทธิ์รับเงิน = ไม่ทำสักขั้น แผนยังรอ", !q.x.ok && (await rows(a)) === 0 && q.status === "PENDING", q);
    a = tag();
    await enrollment(far.SCHOOL!.id, a);
    q = await plan("u-owner", OWNER, [enrollStep(a, near.SCHOOL!.name), payStep(a)]);
    // ORACLE-EDIT (รอบ 8 · A): แผนที่ตรึงแล้วรู้แถวแน่นอน (เดิมทดสอบแผนที่ไม่ตรึง ซึ่งตอนนี้ถูกปฏิเสธทั้งแผน — ข้อ 13.2x)
    chk("AIGAP2-7.43", "แผน [สมัครที่เหนือ → รับเงิน] แต่คนเดียวกันค้างที่ใต้อยู่แล้ว = รับเงินรายการที่เพิ่งสมัคร ไม่แตะของที่ใต้", q.x.ok && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: a, unitId: near.SCHOOL!.id, status: "PAID" } })) === 1 && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, unitId: far.SCHOOL!.id, studentPhone: `08${a}`, status: "ENROLLED" } })) === 1, q);

    // R4 ชื่อสาขาชนิดเดียวกันซ้ำ
    const DUP = "สาขาแฝด";
    const twins: Record<string, [U, U]> = {};
    for (const ty of ["CLINIC", "SHOP", "QUEUE"] as UT[]) twins[ty] = [await mk(ty, DUP), await mk(ty, DUP)];
    for (const u of twins.SHOP!) await sys.linkUnit(tid, posSys.id, u.id);
    for (const u of twins.QUEUE!) await prisma.queueType.create({ data: { tenantId: tid, unitId: u.id, code: "GENERAL", name: "ทั่วไป", prefix: "A" } });
    const dupKinds: [number, string, UT, (n: string) => J, (n: string, u: string) => Promise<number>][] = [
      [1, "clinic_create_patient", "CLINIC", (n) => ({ name: n, phone: "0810000000" }), (n, u) => prisma.patientRecord.count({ where: { tenantId: tid, unitId: u, name: n } })],
      [2, "queue_issue_ticket", "QUEUE", (n) => ({ customerName: n }), (n, u) => prisma.queueTicket.count({ where: { tenantId: tid, unitId: u, contactName: n } })],
      [3, "pos_create_sale", "SHOP", (n) => ({ lines: [{ name: n, qty: 1, unitPriceSatang: 1000 }], payType: "CASH" }), (n, u) => prisma.posSale.count({ where: { tenantId: tid, unitId: u, lines: { some: { name: n } } } })],
    ];
    for (const [i, name, ty, args, cnt] of dupKinds) {
      const [t1, t2] = twins[ty]!;
      const n = tag();
      const d = await cross(mgrOf(t1.id), mgrOf(t2.id), name, { ...args(n), unitName: DUP }, () => cnt(n, t2.id));
      chk(`AIGAP2-7.5${i}`, `${name}: สองสาขาชื่อเดียวกัน ผู้เสนอเข้าได้แต่สาขาแรก คนกดเข้าได้แต่สาขาที่สอง = ไม่ลงสาขาที่สอง ใบยังรอ · ผู้เสนอกดเอง = ลงสาขาแรก`, d.held && (await cnt(n, t1.id)) === 1 && (await cnt(n, t2.id)) === 0, d);
      const old = tag();
      const o = await confirm("u-q", mgrOf(t2.id), name as Kind, { ...args(old), unitName: DUP });
      chk(`AIGAP2-7.7${i}`, `[คุม] ${name}: ใบเก่าที่ไม่ตรึงสาขา ชื่อซ้ำแต่คนกดเข้าได้สาขาเดียว = ${name === "pos_create_sale" ? "ให้สั่งใหม่ (รอบ 8 · A)" : "ลงสาขานั้นเหมือนเดิม"}`, name === "pos_create_sale" ? !o.ok && o.status === "PENDING" && STALE.test(o.note) && (await cnt(old, t2.id)) === 0 : o.ok && (await cnt(old, t2.id)) === 1, o);
    }
    const dd = await offer(own, "clinic_create_patient", { name: "x", phone: "1", unitName: DUP });
    chk("AIGAP2-7.54", "ชื่อสาขาซ้ำและเข้าได้ทั้งคู่: คำแนะนำไม่วนบอกให้ระบุชื่อเต็มตรงตัว", dd.err && dd.pid === "" && !String(parse(dd.text).suggestion ?? "").includes("ชื่อเต็มตรงตัว"), dd);
    const leak = defs.filter((d) => ["clinic_create_patient", "queue_issue_ticket", "pos_create_sale", "hotel_create_reservation", "school_enroll", "rental_create_booking", "restaurant_close_bill", "booking_create_appointment", "shop_confirm_order", "shop_refund_order", "school_mark_paid", "ticket_mark_paid"].includes(d.def.name) && /unitId|orderId/.test(JSON.stringify(d.def.parameters)));
    chk("AIGAP2-7.61", "[คุม] schema ของเครื่องมือไม่มี unitId/orderId ให้ AI กรอก", leak.length === 0, leak.map((d) => d.def.name));
    const inj = await offer(own, "clinic_create_patient", { name: tag(), phone: "1", unitName: near.CLINIC!.name, unitId: far.CLINIC!.id });
    const pl = inj.pid ? ((await prisma.aiProposal.findUniqueOrThrow({ where: { id: inj.pid }, select: { payload: true } })).payload as J) : {};
    chk("AIGAP2-7.62", "AI ใส่ unitId มาเอง = ไม่มีผล ใบตรึงสาขาตามชื่อที่เซิร์ฟเวอร์ตรวจ", pl.unitId === near.CLINIC!.id, [inj, pl]);
  }

  // ═════════════════════════ 8) รอบ 3 ═════════════════════════
  console.log("── AIGAP2-8: รอบ 3 ──");
  {
    const own = who("u-owner", OWNER);
    const mgrOf = (...unitIds: string[]): M => ({ role: "MANAGER", unitAccess: unitIds, permissions: {} });
    const pairRoom = async (p: M) => {
      const id = await convOf(who("u-p", p));
      await prisma.aiRoom.create({ data: { conversationId: id, tenantId: tid, startedById: "u-p", title: "ห้องคู่", members: { create: ["u-p", "u-q"].map((userId) => ({ tenantId: tid, userId, addedById: "u-p" })) } } });
      return id;
    };
    const sales = (unitId: string, satang: number) => prisma.posSale.count({ where: { tenantId: tid, unitId, grandTotalSatang: satang } });
    const allSales = (satang: number) => prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: satang } });

    // ── T1 ค่าเรียน ──
    const S = near.SCHOOL!, S2 = far.SCHOOL!;
    const course = async (unitId: string, name: string) => (await prisma.schoolClass.create({ data: { tenantId: tid, unitId, courseId: (await prisma.schoolCourse.create({ data: { tenantId: tid, unitId, name, priceSatang: 1 } })).id, name: "รอบบ่าย" } })).id;
    const art = await course(S.id, "ศิลปะ"), music = await course(S.id, "ดนตรี");
    const enr = (o: { unitId?: string; classId: string; name: string; phone: string; satang: number; status?: "ENROLLED" | "PAID" }) =>
      prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: o.unitId ?? S.id, classId: o.classId, studentName: o.name, studentPhone: o.phone, priceSatang: o.satang, status: o.status ?? "ENROLLED" } });
    const est = async (id: string) => (await prisma.schoolEnrollment.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
    const pay = (args: J) => offer(who("u-m", MGR_A), "school_mark_paid", args);
    let ph = tag();
    await enr({ classId: art, name: `พี่${ph}`, phone: ph, satang: 71100, status: "PAID" });
    const sib = await enr({ classId: music, name: `น้อง${ph}`, phone: ph, satang: 71200 });
    let c = await pay({ studentName: `พี่${ph}`, studentPhone: ph });
    chk("AIGAP2-8.11", "ค่าเรียน: พี่จ่ายแล้ว น้องค้าง เบอร์เดียวกัน สั่งรับเงินของพี่ = ไม่พบ ไม่สร้างใบของน้อง", c.err && c.pid === "" && c.text.includes("ไม่พบ"), c);
    c = await pay({ studentName: `น้อง${ph}`, studentPhone: ph });
    chk("AIGAP2-8.12", "ค่าเรียน: การ์ดบอกชื่อนักเรียน คอร์ส ยอด สาขา", [`น้อง${ph}`, "ดนตรี", "712", S.name].every((x) => c.card.includes(x)), c);
    let r: Res | null = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-8.01", "[คุม] ค่าเรียน: กดแล้วรับเงินของน้อง · บิล POS เกิดหนึ่งใบ ยอดและสาขาถูก", r?.ok === true && (await est(sib.id)) === "PAID" && (await sales(S.id, 71200)) === 1 && (await allSales(71200)) === 1, r);
    ph = tag();
    const e1 = await enr({ classId: art, name: ph, phone: ph, satang: 72100 });
    c = await pay({ studentPhone: ph });
    await prisma.schoolEnrollment.update({ where: { id: e1.id }, data: { status: "PAID", paidAt: new Date() } });
    const e2 = await enr({ classId: music, name: ph, phone: ph, satang: 72200 });
    r = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-8.13", "ค่าเรียน: เสนอคอร์ส A → เคาน์เตอร์รับ A แล้ว → สมัครคอร์ส B → กดใบเดิม = ไม่รับเงิน B · ใบยังรอ", c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await est(e2.id)) === "ENROLLED" && (await allSales(72200)) === 0, [c, r]);
    ph = tag();
    const m1 = await enr({ classId: art, name: ph, phone: ph, satang: 73100 });
    const m2 = await enr({ classId: music, name: ph, phone: ph, satang: 73200 });
    c = await pay({ studentPhone: ph });
    chk("AIGAP2-8.14", "ค่าเรียน: คนเดียวค้างสองคอร์ส = ถามกลับว่าคอร์สไหน ไม่สร้างใบ", c.err && c.pid === "" && c.text.includes("ศิลปะ") && c.text.includes("ดนตรี"), c);
    r = await confirmOld("u-m", MGR_A, "school_mark_paid", { studentPhone: ph });
    chk("AIGAP2-8.15", "ค่าเรียน: ใบเก่าที่ไม่ตรึงแถวและตรงสองคอร์ส = ไม่เลือกเอง ใบยังรอ", !r.ok && r.status === "PENDING" && (await est(m1.id)) === "ENROLLED" && (await est(m2.id)) === "ENROLLED", r);
    c = await pay({ studentPhone: ph, courseName: "ศิลปะ" });
    r = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-8.16", "ค่าเรียน: ระบุคอร์ส = รับเงินคอร์สนั้นที่เดียว (ไม่ใช่รายการล่าสุด)", r?.ok === true && (await est(m1.id)) === "PAID" && (await est(m2.id)) === "ENROLLED" && (await allSales(73100)) === 1 && (await allSales(73200)) === 0, [c, r]);
    ph = tag();
    for (let i = 1; i <= 7; i++) await enr({ classId: art, name: `คน${i} kid${i}@mail.com`, phone: ph, satang: 100 });
    c = await pay({ studentPhone: ph });
    chk("AIGAP2-8.17", "ค่าเรียน: หลายคนเบอร์เดียวกัน = ให้ระบุชื่อ (ไม่ใช่ \"ระบุเบอร์ให้ชัด\") · ไม่เกิน 5 ชื่อ · อีเมลถูกปิด", c.err && c.text.includes("ชื่อนักเรียน") && !c.text.includes("ระบุเบอร์ให้ชัด") && !/kid\d@mail\.com/.test(c.text) && (c.text.match(/คน\d/g) ?? []).length === 5, c);
    ph = tag();
    await enr({ classId: art, name: ph, phone: ph, satang: 100 });
    await enr({ unitId: S2.id, classId: cls[S2.id]!, name: ph, phone: ph, satang: 100 });
    r = { ...(await direct(OWNER, "school_mark_paid", { studentPhone: ph })), status: "", pid: "" };
    chk("AIGAP2-8.18", "ค่าเรียน: ใบที่ตรงหลายสาขา บอกให้สั่งใหม่เหมือน kind อื่น", !r.ok && /สั่งใหม่.*ชื่อสาขาเต็ม/.test(r.note), r);

    // ── ตั๋ว ──
    const TA = near.TICKET!, TB = far.TICKET!;
    const ticket = (u: string, orderNo: string, status: "PENDING" | "PAID" | "CANCELLED", satang: number, buyerName = "ผู้ซื้อ") => prisma.ticketOrder.create({ data: { tenantId: tid, unitId: u, eventId: evs[u]!, orderNo, buyerName, totalSatang: satang, status } });
    const tst = async (id: string) => (await prisma.ticketOrder.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
    let g = tag();
    await ticket(TA.id, g, "CANCELLED", 81100);
    let tb = await ticket(TB.id, g, "PENDING", 81200);
    c = await offer(own, "ticket_mark_paid", { orderNo: g });
    chk("AIGAP2-8.02", "[คุม] ตั๋ว: เลขซ้ำที่อีกใบยกเลิกแล้ว = ให้ระบุสาขา ไม่สร้างใบ", c.err && c.pid === "", c);
    c = await offer(own, "ticket_mark_paid", { orderNo: g, unitName: TB.name });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-8.03", "[คุม] ตั๋ว: บิล POS เกิดหนึ่งใบ ยอดและสาขาถูก", r?.ok === true && (await tst(tb.id)) === "PAID" && (await sales(TB.id, 81200)) === 1 && (await allSales(81200)) === 1 && (await allSales(81100)) === 0, r);
    for (const [i, st] of [[4, "PAID"], [5, "CANCELLED"]] as const) {
      g = tag();
      tb = await ticket(TB.id, g, "PENDING", 82000 + i);
      c = await offer(own, "ticket_mark_paid", { orderNo: g });
      await prisma.ticketOrder.update({ where: { id: tb.id }, data: { status: st } });
      const other = await ticket(TA.id, g, "PENDING", 82100 + i);
      r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
      chk(`AIGAP2-8.0${i}`, `[คุม] ตั๋ว: ใบที่ตรึงแล้วกลายเป็น ${st} ก่อนกด = ไม่มีบิล ไม่ไหลไปเลขเดียวกันของอีกสาขา`, c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await tst(other.id)) === "PENDING" && (await allSales(82000 + i)) === 0 && (await allSales(82100 + i)) === 0, r);
    }
    g = tag();
    for (let i = 1; i <= 7; i++) await ticket(TA.id, `${g}-${i}`, "PENDING", 100, `ซื้อ${i} buy${i}@mail.com 0812345678`);
    c = await offer(who("u-m", MGR_A), "ticket_mark_paid", { orderNo: g });
    chk("AIGAP2-8.19", "ตั๋ว: ข้อความหลายใบ ไม่คืนอีเมล/เบอร์ดิบ · ไม่เกิน 5 รายการ", c.err && !/buy\d@mail\.com|0812345678/.test(c.text) && (c.text.match(/ซื้อ\d/g) ?? []).length === 5, c);

    // ทางเครื่องมือมี runTool ปิดเบอร์/อีเมลซ้ำอีกชั้น (จึงเขียวตั้งแต่ก่อนแก้) — ทางคนกดไม่มีชั้นนั้น
    r = { ...(await direct(MGR_A, "ticket_mark_paid", { orderNo: g })), status: "", pid: "" };
    chk("AIGAP2-8.23", "ตั๋ว: ข้อความหลายใบตอนกดยืนยัน ไม่คืนอีเมล/เบอร์ดิบ · ไม่เกิน 5 รายการ · บอกให้สั่งใหม่", !r.ok && !/buy\d@mail\.com|0812345678/.test(r.note) && (r.note.match(/ซื้อ\d/g) ?? []).length === 5 && r.note.includes("สั่งใหม่"), r);

    // ── สาขาที่ตรึงถูกปิด/เปลี่ยนชื่อ · ชื่อแฝด ──
    const tw = [await mk("CLINIC", "แฝดใหม่"), await mk("CLINIC", "แฝดใหม่")] as const;
    const pat = (n: string, u?: string) => prisma.patientRecord.count({ where: { tenantId: tid, name: n, ...(u ? { unitId: u } : {}) } });
    let n = tag();
    c = await offer(who("u-p", mgrOf(tw[0].id)), "clinic_create_patient", { name: n, phone: "0810000000", unitName: "แฝดใหม่" }, await pairRoom(mgrOf(tw[0].id)));
    r = c.pid ? await press("u-q", mgrOf(tw[1].id), c.pid) : null;
    chk("AIGAP2-8.20", "ใบของสาขาชื่อแฝด คนกดเข้าได้แต่อีกแห่ง = ไม่ลง · ข้อความไม่บอกว่ามีสาขาอื่นที่ชื่อเหมือนกันซึ่งคนกดมองไม่เห็น และไม่เขียน \"ไม่พบ X — ที่มี: X\"", r?.ok === false && r.status === "PENDING" && !/ซ้ำกัน|หลายแห่ง|อีกแห่ง|ไม่พบ/.test(r.note) && r.note.includes("สั่งใหม่") && (await pat(n)) === 0, [c, r]); // รอบ 4: เดิมรอบ 3 คาดคำว่า "ซ้ำกัน" ซึ่งเผยว่ามีสาขาที่ซ่อนอยู่
    const closing = await mk("CLINIC", "จะปิดเร็วๆนี้");
    n = tag();
    c = await offer(own, "clinic_create_patient", { name: n, phone: "0810000000", unitName: closing.name });
    await prisma.businessUnit.update({ where: { id: closing.id }, data: { status: "ARCHIVED" } });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-8.06", "[คุม] สาขาที่ตรึงถูกปิดก่อนกด = ไม่ลงที่ไหน ใบยังรอ", c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await pat(n)) === 0, r);
    await prisma.businessUnit.update({ where: { id: closing.id }, data: { status: "ACTIVE", name: "ชื่อใหม่แล้ว" } });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-8.07", "[คุม] สาขาที่ตรึงเปลี่ยนชื่อก่อนกด = ลงสาขาเดิมตามที่เสนอ", r?.ok === true && (await pat(n, closing.id)) === 1, r);

    // ── T3 POS ──
    const bill = (n: string, unitName?: string): J => ({ lines: [{ name: n, qty: 1, unitPriceSatang: 1000 }], payType: "CASH", ...nm(unitName) });
    const sold = (n: string) => prisma.posSale.count({ where: { tenantId: tid, lines: { some: { name: n } } } });
    const SA = near.SHOP!, SB = far.SHOP!;
    n = tag();
    c = await offer(who("u-p", mgrOf(SA.id)), "pos_create_sale", bill(n, SB.name), await pairRoom(mgrOf(SA.id)));
    r = c.pid ? await press("u-q", mgrOf(SB.id), c.pid) : null;
    chk("AIGAP2-8.08", "[คุม] POS: ผู้จัดการเหนือระบุชื่อสาขาใต้ถูกต้อง = ยังได้ใบ (สัญญาของ qc-pos-p3.9 PR9)", c.pid !== "" && c.card.includes("ไม่พบสาขาชื่อ"), c);
    chk("AIGAP2-8.21", "POS: การ์ดเขียนว่าไม่พบสาขา → คนที่เข้าสาขานั้นได้กด = ไม่มีบิล ใบยังรอ บอกให้สั่งใหม่", r?.ok === false && r.status === "PENDING" && r.note.includes("สั่งใหม่") && (await sold(n)) === 0, [c, r]);
    const sd = [await mk("SHOP", "ร้านแฝด"), await mk("SHOP", "ร้านแฝด")];
    for (const u of sd) await sys.linkUnit(tid, posSys.id, u.id);
    n = tag();
    c = await offer(own, "pos_create_sale", bill(n, "ร้านแฝด"));
    chk("AIGAP2-8.22", "POS: สองสาขาชื่อเดียวกันและผู้เสนอเข้าได้ทั้งคู่ = บอกตั้งแต่ตอนเสนอว่าชื่อซ้ำ ไม่สร้างใบ", c.err && c.pid === "" && c.text.includes("ซ้ำกัน"), c);

    // ── T2 แผน (ผ่าน propose_plan จริง — เครื่องมือนี้มีเฉพาะตอนเปิด AI ของเรา) ──
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      type St = { kind: string; payload: J };
      const planBy = async (uid: string, m: M, steps: St[], conv?: string) => {
        const cv = conv ?? (await convOf(who(uid, m)));
        const text = await run(who(uid, m), "propose_plan", { title: "แผนทดสอบ", steps: steps.map((x) => ({ ...x, summary: "ข้อความของ AI" })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true } });
        return { text, err: typeof parse(text).error === "string", id: row?.id ?? "" };
      };
      const go = async (uid: string, m: M, id: string) => {
        const x = await plans.executePlan(m, { tenantId: tid }, id, { userId: uid, confirm2x: true });
        return { ok: x.ok, x, status: (await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true } })).status };
      };
      /** u-p เสนอแผน → u-q (อีกสาขา) กด → u-p กด */
      const crossPlan = async (p: M, q: M, st: St, wrong: () => Promise<number>, right: () => Promise<number>) => {
        const pl = await planBy("u-p", p, [st], await pairRoom(p));
        const x = pl.id ? await go("u-q", q, pl.id) : null;
        const bad = await wrong();
        const y = pl.id ? await go("u-p", p, pl.id) : null;
        return { pl, x, bad, y, good: pl.id !== "" && x?.ok === false && x.status === "PENDING" && bad === 0 && y?.ok === true && (await right()) === 1 && (await wrong()) === 0 };
      };
      g = tag();
      const pa = await ticket(TA.id, g, "PENDING", 91100), pb = await ticket(TB.id, g, "PENDING", 91200);
      let z = await crossPlan(mgrOf(TA.id), mgrOf(TB.id), { kind: "ticket_mark_paid", payload: { orderNo: g } }, async () => ((await tst(pb.id)) === "PAID" ? 1 : 0), async () => ((await tst(pa.id)) === "PAID" ? 1 : 0));
      chk("AIGAP2-8.31", "แผนรับเงินตั๋วเลขซ้ำ: ผู้จัดการใต้กดแผนของผู้จัดการเหนือ = ไม่รับเงินของใต้ แผนยังรอ · ผู้จัดการเหนือกด = ของเหนือ", z.good && (await sales(TA.id, 91100)) === 1 && (await allSales(91200)) === 0, z);
      for (const [i, kind, paid0, done] of [[2, "shop_confirm_order", false, "PAID"], [3, "shop_refund_order", true, "REFUNDED"]] as const) {
        g = tag();
        await shopOrder(SA.id, g, paid0);
        await shopOrder(SB.id, g, paid0);
        const cnt = (u: string) => () => prisma.shopOrder.count({ where: { tenantId: tid, unitId: u, code: g, status: done } });
        z = await crossPlan(mgrOf(SA.id), mgrOf(SB.id), { kind, payload: { orderCode: g } }, cnt(SB.id), cnt(SA.id));
        chk(`AIGAP2-8.3${i}`, `แผน ${kind} รหัสซ้ำสองสาขา: คนกดอีกสาขา = ไม่แตะของเขา แผนยังรอ`, z.good, z);
      }
      ph = tag();
      const sa = await enr({ classId: art, name: ph, phone: ph, satang: 92100 });
      const sb = await enr({ unitId: S2.id, classId: cls[S2.id]!, name: ph, phone: ph, satang: 92200 });
      z = await crossPlan(mgrOf(S.id), mgrOf(S2.id), { kind: "school_mark_paid", payload: { studentPhone: ph } }, async () => ((await est(sb.id)) === "PAID" ? 1 : 0), async () => ((await est(sa.id)) === "PAID" ? 1 : 0));
      chk("AIGAP2-8.34", "แผนรับค่าเรียนคนเดียวกันสองสาขา: คนกดอีกสาขา = ไม่รับเงินของเขา แผนยังรอ", z.good, z);
      n = tag();
      z = await crossPlan(mgrOf(tw[0].id), mgrOf(tw[1].id), { kind: "clinic_create_patient", payload: { name: n, phone: "0810000000", unitName: "แฝดใหม่" } }, () => pat(n, tw[1].id), () => pat(n, tw[0].id));
      chk("AIGAP2-8.35", "แผนของสาขาชื่อแฝด: คนกดอีกแห่ง = ไม่ลงของเขา แผนยังรอ", z.good, z);
      n = tag();
      let pl = await planBy("u-owner", OWNER, [{ kind: "clinic_create_patient", payload: { name: n, phone: "0810000000", unitName: near.CLINIC!.name, unitId: far.CLINIC!.id } }]);
      let w = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      chk("AIGAP2-8.36", "แผน: AI ใส่ unitId ขัดกับ unitName = ใช้ชื่อ (ลง unitId ที่เซิร์ฟเวอร์ตรวจ)", w?.ok === true && (await pat(n, near.CLINIC!.id)) === 1 && (await pat(n)) === 1, [pl, w]);
      g = tag();
      const qa = await ticket(TA.id, g, "PENDING", 93100), qb = await ticket(TB.id, g, "PENDING", 93200);
      pl = await planBy("u-owner", OWNER, [{ kind: "ticket_mark_paid", payload: { orderNo: g, unitName: TA.name, unitId: TB.id, orderId: qb.id } }]);
      w = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      chk("AIGAP2-8.37", "แผน: AI ใส่ unitId/orderId ของอีกใบ = ไม่มีผล รับเงินใบของสาขาที่ระบุชื่อ", w?.ok === true && (await tst(qa.id)) === "PAID" && (await tst(qb.id)) === "PENDING", [pl, w]);
      ph = tag();
      const ka = await enr({ classId: art, name: ph, phone: ph, satang: 100 }), kb = await enr({ classId: art, name: `อื่น${ph}`, phone: "1", satang: 100 });
      pl = await planBy("u-owner", OWNER, [{ kind: "school_mark_paid", payload: { studentPhone: ph, enrollmentId: kb.id } }]);
      w = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      chk("AIGAP2-8.09", "[คุม] แผน: AI ใส่ enrollmentId ของคนอื่น = ไม่มีผล", w?.ok === true && (await est(ka.id)) === "PAID" && (await est(kb.id)) === "ENROLLED", [pl, w]);
      const e3 = await planBy("u-owner", OWNER, [{ kind: "clinic_create_patient", payload: { name: "x", phone: "1" } }]);
      const e4 = await planBy("u-a", STAFF_A, [{ kind: "clinic_create_patient", payload: { name: "x", phone: "1", unitName: far.CLINIC!.name } }]);
      const e5 = await planBy("u-a", STAFF_A, [{ kind: "clinic_create_patient", payload: { name: "x", phone: "1", unitName: GHOST } }]);
      const single = await offer(who("u-a", STAFF_A), "clinic_create_patient", { name: "x", phone: "1", unitName: GHOST });
      chk("AIGAP2-8.38", "แผน: ขั้นที่ไม่ระบุสาขา/ระบุสาขาที่เข้าไม่ได้ = ไม่สร้างแผน · ข้อความเดียวกับเครื่องมือเดี่ยว · ต้องห้าม = ไม่มีจริง", [e3, e4, e5].every((x) => x.err && x.id === "") && mask(e4.text, far.CLINIC!.name) === mask(e5.text, GHOST) && String(parse(e5.text).error).includes(String(parse(single.text).error)), [e3, e4, e5, single]);
      const e6 = await planBy("u-owner", OWNER, [{ kind: "ticket_mark_paid", payload: { orderNo: tag() } }]);
      chk("AIGAP2-8.39", "แผน: ขั้นรับเงินที่ผู้เสนอไม่พบใบ = ไม่สร้างแผน", e6.err && e6.id === "", e6);
      // ตัวคุม: ขั้นหลังใช้ผลของขั้นก่อน
      ph = tag();
      pl = await planBy("u-m", MGR_A, [
        { kind: "school_enroll", payload: { courseName: "ศิลปะ", studentName: ph, studentPhone: ph, unitName: S.name } },
        { kind: "school_mark_paid", payload: { studentPhone: ph } },
      ], await sharedRoom());
      w = pl.id ? await go("u-m", MGR_A, pl.id) : null;
      chk("AIGAP2-8.41", "[คุม] แผนสมัครเรียนแล้วรับเงินคนเดียวกัน ผ่าน propose_plan = ทำครบ", w?.ok === true && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, unitId: S.id, studentName: ph, status: "PAID" } })) === 1, [pl, w]);
      // ร้านใหม่สาขาเดียวที่ยังไม่มี POS: เปิดระบบแล้วขายในแผนเดียว
      const t2 = await prisma.tenant.create({ data: { name: "QC AIGAP2 b", slug: `qc-aigap2b-${stamp}` } });
      tids.push(t2.id);
      const solo = await prisma.businessUnit.create({ data: { tenantId: t2.id, type: "SHOP", name: "ร้านเดียว", slug: `ag2b-${stamp}` } });
      const a2 = actorMod.aiMemberActor(t2.id, "u-owner", OWNER);
      const cv2 = (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: t2.id, actor: a2 }), tenantId: t2.id, title: "x" } })).id;
      const txt = await tools.runTool({ tenantId: t2.id, actor: a2, conversationId: cv2 }, "propose_plan", { title: "เปิดร้าน", steps: [{ kind: "open_system", summary: "เปิด POS", payload: { type: "POS" } }, { kind: "pos_create_sale", summary: "ขาย", payload: bill("กาแฟแรก") }] });
      const p2 = await prisma.aiPlan.findFirst({ where: { tenantId: t2.id }, select: { id: true } });
      const x2 = p2 ? await plans.executePlan(OWNER, { tenantId: t2.id }, p2.id, { userId: "u-owner" }) : null;
      chk("AIGAP2-8.42", "[คุม] แผนเปิดระบบ POS แล้วขาย (ร้านสาขาเดียว ไม่ระบุสาขา) = ทำครบ", x2?.ok === true && (await prisma.posSale.count({ where: { tenantId: t2.id, unitId: solo.id } })) === 1, [txt, x2]);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 9) รอบ 4 ═════════════════════════
  console.log("── AIGAP2-9: รอบ 4 ──");
  {
    const { toPlanSteps } = await import("@/lib/ai/pending-view");
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, TA = near.TICKET!, SA = near.SHOP!;
    const mkCourse = async (name: string, priceSatang: number, classes: string[], unitId = S.id) => {
      const c = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId, name, priceSatang } });
      const out: string[] = [];
      for (const x of classes) out.push((await prisma.schoolClass.create({ data: { tenantId: tid, unitId, courseId: c.id, name: x } })).id);
      return out;
    };
    const enr = (o: { classId: string; name: string; phone: string; satang: number }) =>
      prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: o.classId, studentName: o.name, studentPhone: o.phone, priceSatang: o.satang } });
    const est = async (id: string) => (await prisma.schoolEnrollment.findUnique({ where: { id }, select: { status: true } }))?.status ?? "GONE";
    const bills = (satang: number) => prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: satang } });
    const pay = (args: J) => offer(who("u-m", MGR_A), "school_mark_paid", args);
    let c: Awaited<ReturnType<typeof offer>>, r: Res | null, ph = "";

    // U3 ชื่อคอร์ส/รอบ
    const [violinPro] = await mkCourse("ไวโอลินขั้นสูง", 10100, ["รอบเช้า"]);
    const [violin] = await mkCourse("ไวโอลิน", 10200, ["รอบเช้า"]);
    const [am, pm] = await mkCourse("เชลโล", 10300, ["รอบเช้า", "รอบเย็น"]);
    ph = tag();
    const vp = await enr({ classId: violinPro!, name: ph, phone: ph, satang: 10100 }), v = await enr({ classId: violin!, name: ph, phone: ph, satang: 10200 });
    c = await pay({ studentPhone: ph, courseName: "ไวโอลิน" });
    r = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-9.11", "ค่าเรียน: ชื่อคอร์สตรงตัวชนะชื่อที่มีคำนั้น (\"ไวโอลิน\" ไม่ถามวนเพราะมี \"ไวโอลินขั้นสูง\")", r?.ok === true && (await est(v.id)) === "PAID" && (await est(vp.id)) === "ENROLLED", [c, r]);
    chk("AIGAP2-9.12", "การ์ดรับค่าเรียนบอกวิธีรับเงินตามที่บันทึกจริง (เงินสด)", c.card.includes("เงินสด"), c);
    ph = tag();
    const a1 = await enr({ classId: am!, name: ph, phone: ph, satang: 10310 }), a2 = await enr({ classId: pm!, name: ph, phone: ph, satang: 10320 });
    c = await pay({ studentPhone: ph, courseName: "เชลโล", className: "รอบเย็น" });
    r = c.pid ? await press("u-m", MGR_A, c.pid) : null;
    chk("AIGAP2-9.13", "ค่าเรียน: ระบุคอร์สและรอบพร้อมกัน = รายการนั้น", r?.ok === true && (await est(a2.id)) === "PAID" && (await est(a1.id)) === "ENROLLED", [c, r]);
    ph = tag();
    r = await confirm("u-m", MGR_A, "school_enroll", { courseName: "ไวโอลิน", studentName: ph, studentPhone: ph, unitName: S.name });
    chk("AIGAP2-9.14", "สมัครเรียน: ชื่อคอร์สตรงตัว = คอร์สนั้น แม้คอร์สที่มีคำเดียวกันเกิดก่อน", r.ok && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: ph, classId: violin! } })) === 1, r);
    ph = tag();
    for (const x of ["ก", "ข"]) await enr({ classId: am!, name: `น้อง${x} 0812345678`, phone: ph, satang: 100 });
    r = { ...(await direct(MGR_A, "school_mark_paid", { studentPhone: ph })), status: "", pid: "" };
    chk("AIGAP2-9.01", "[คุม] ค่าเรียน: เบอร์โทรที่อยู่ในชื่อผู้เรียนถูกปิดในข้อความตอนกด", !r.ok && r.note.includes("น้องก") && !r.note.includes("0812345678"), r);

    // กดพร้อมกัน / สองใบแถวเดียว
    ph = tag();
    const one = await enr({ classId: am!, name: ph, phone: ph, satang: 20100 });
    const [k1, k2] = [await pay({ studentPhone: ph }), await pay({ studentPhone: ph })];
    const both = await Promise.all([press("u-m", MGR_A, k1.pid), press("u-m", MGR_A, k2.pid)]);
    chk("AIGAP2-9.02", "[คุม] ค่าเรียน: สองใบชี้รายการเดียวกันกดพร้อมกัน = บิลเดียว สำเร็จใบเดียว", both.filter((x) => x.ok).length === 1 && (await bills(20100)) === 1 && (await est(one.id)) === "PAID", both);
    let g = tag();
    await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: g, buyerName: "ผู้ซื้อ", totalSatang: 20200 } });
    c = await offer(own, "ticket_mark_paid", { orderNo: g });
    const twice = await Promise.all([press("u-owner", OWNER, c.pid), press("u-owner", OWNER, c.pid)]);
    chk("AIGAP2-9.03", "[คุม] ตั๋ว: ใบเดียวกดพร้อมกันสองคน = บิลเดียว", twice.filter((x) => x.ok).length === 1 && (await bills(20200)) === 1, twice);
    g = tag();
    await shopOrder(SA.id, g, false);
    const [s1, s2] = [await offer(own, "shop_confirm_order", { orderCode: g }), await offer(own, "shop_confirm_order", { orderCode: g })];
    const order = await prisma.shopOrder.findFirstOrThrow({ where: { tenantId: tid, unitId: SA.id, code: g } });
    const pair = await Promise.all([press("u-owner", OWNER, s1.pid), press("u-owner", OWNER, s2.pid)]);
    chk("AIGAP2-9.04", "[คุม] ออเดอร์: สองใบชี้ออเดอร์เดียวกันกดพร้อมกัน = บิลเดียว", pair.filter((x) => x.ok).length === 1 && (await prisma.posSale.count({ where: { tenantId: tid, sourceId: order.id } })) === 1, pair);
    ph = tag();
    const mv = await enr({ classId: am!, name: ph, phone: ph, satang: 20300 });
    c = await pay({ studentPhone: ph });
    await prisma.schoolEnrollment.update({ where: { id: mv.id }, data: { unitId: far.SCHOOL!.id } });
    r = await press("u-owner", OWNER, c.pid);
    chk("AIGAP2-9.05", "[คุม] แถวที่ตรึงถูกย้ายสาขา = ไม่รับเงิน ใบยังรอ", !r.ok && r.status === "PENDING" && (await bills(20300)) === 0, r);
    ph = tag();
    const del = await enr({ classId: am!, name: ph, phone: ph, satang: 20400 });
    c = await pay({ studentPhone: ph });
    await prisma.schoolEnrollment.delete({ where: { id: del.id } });
    const fresh = await enr({ classId: am!, name: ph, phone: ph, satang: 20500 });
    r = await press("u-m", MGR_A, c.pid);
    chk("AIGAP2-9.06", "[คุม] แถวที่ตรึงถูกลบ แล้วมีแถวใหม่ของคนเดียวกัน = ไม่ไหลไปแถวใหม่ ใบยังรอ", !r.ok && r.status === "PENDING" && (await est(fresh.id)) === "ENROLLED", r);
    // ORACLE-EDIT (รอบ 8 · A): เดิมจดเป็นข้อจำกัดว่าใบเก่ารับเงินแถวใหม่ได้ — ตอนนี้ปิดแล้ว
    r = await confirmOld("u-m", MGR_A, "school_mark_paid", { studentPhone: ph });
    chk("AIGAP2-9.07", "ใบเก่าที่ไม่มี pin และตรงแถวเดียวซึ่งเป็นแถวใหม่ = ไม่รับเงิน ให้สั่งใหม่ ใบยังรอ", !r.ok && r.status === "PENDING" && STALE.test(r.note) && (await est(fresh.id)) === "ENROLLED", r);

    // U5 ปิดสาขา
    const shut = await mk("CLINIC", "ปิดแล้วชื่อเดิม"), same2 = await mk("CLINIC", "ปิดแล้วชื่อเดิม");
    c = await offer(who("u-p", { role: "MANAGER", unitAccess: [shut.id], permissions: {} }), "clinic_create_patient", { name: tag(), phone: "0810000000", unitName: shut.name });
    await prisma.businessUnit.update({ where: { id: shut.id }, data: { status: "ARCHIVED" } });
    r = await press("u-p", { role: "MANAGER", unitAccess: [shut.id, same2.id], permissions: {} }, c.pid);
    chk("AIGAP2-9.15", "สาขาที่ตรึงปิดไปแล้ว เหลืออีกแห่งชื่อเดียวกัน = ข้อความไม่บอกผิดว่า \"ชื่อซ้ำกันหลายแห่ง\"", !r.ok && r.status === "PENDING" && !/ซ้ำกัน|หลายแห่ง/.test(r.note), r);

    // U8 แลกรางวัล / ปรับแต้ม
    const pu = await mk("SHOP", "ร้านแต้ม");
    const linkedSys: Record<string, string> = {};
    for (const t of ["MEMBER", "POINT", "REWARD"]) {
      linkedSys[t] = String(((await sys.createSystem(tid, t as never, t)) as { id: string }).id);
      await sys.linkUnit(tid, linkedSys[t]!, pu.id);
    }
    // FOLLOW1 · L5: บิลผูกสมาชิกได้เฉพาะสาขาที่เชื่อมระบบสมาชิกของเขา (กติกาหน้าขาย) ⇒ สาขาขายที่ใช้ในข้อผูกสมาชิกต้องเชื่อมด้วย (ไม่เชื่อมระบบแต้ม)
    await sys.linkUnit(tid, linkedSys.MEMBER!, near.SHOP!.id);
    const reward = await prisma.reward.create({ data: { tenantId: tid, systemId: linkedSys.REWARD!, name: "แก้วน้ำ", pointsCost: 1 } });
    const members: string[] = [];
    for (let i = 1; i <= 7; i++) members.push((await prisma.customer.create({ data: { tenantId: tid, memberSystemId: linkedSys.MEMBER!, memberCode: `MC-${i}`, name: `สมาชิก${i} mem${i}@mail.com 0812345678` } })).id);
    for (const [i, kind, p] of [[1, "point_adjust", { delta: 5, customerName: "สมาชิก" }], [2, "reward_redeem", { rewardName: reward.name, customerName: "สมาชิก" }]] as const) {
      const x = await direct(OWNER, kind, p as J);
      chk(`AIGAP2-9.2${i}`, `${kind}: หลายคนที่ตรง = ไม่เกิน 5 รายการ · อีเมล/เบอร์ในชื่อถูกปิด · รหัสสมาชิกอ่านได้`, !x.ok && (x.note.match(/สมาชิก\d/g) ?? []).length === 5 && !/mem\d@mail\.com|0812345678/.test(x.note) && /MC-\d/.test(x.note), x);
    }

    // ── แผน ──
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const planBy = async (uid: string, m: M, steps: { kind: string; payload: J; summary?: string }[], conv?: string) => {
        const cv = conv ?? (await convOf(who(uid, m)));
        const text = await run(who(uid, m), "propose_plan", { title: "แผนทดสอบ", steps: steps.map((x) => ({ summary: "คำของผู้ช่วย", ...x })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
        const view = row ? await toPlanSteps(tid, row.stepsJson) : [];
        return { text, err: typeof parse(text).error === "string", id: row?.id ?? "", raw: (row?.stepsJson ?? []) as unknown as { payload: J }[], view };
      };
      const go = (uid: string, m: M, id: string) => plans.executePlan(m, { tenantId: tid }, id, { userId: uid, confirm2x: true });
      const facts = (x: { details: { label: string; value: string }[] } | undefined) => (x?.details ?? []).map((d) => `${d.label}=${d.value}`).join("\n");
      const badName = /ไม่พบในร้าน|อ่านชื่อไม่ได้|รหัสลงท้าย|การติดตาม/;
      // U1
      ph = tag();
      await enr({ classId: am!, name: ph, phone: ph, satang: 30100 });
      let pl = await planBy("u-owner", OWNER, [{ kind: "school_mark_paid", payload: { studentPhone: ph }, summary: "รับเงิน 1 บาท" }]);
      let f = facts(pl.view[0]);
      chk("AIGAP2-9.31", "การ์ดแผนรับค่าเรียน: ค่าจริงบอกชื่อ คอร์ส รอบ ยอด สาขา · ไม่มี \"การติดตาม: ไม่พบในร้าน\"", [ph, "เชลโล", "รอบเช้า", "301.00", S.name, "เงินสด"].every((x) => f.includes(x)) && !badName.test(f), pl.view);
      chk("AIGAP2-9.32", "การ์ดแผน: ข้อความที่เซิร์ฟเวอร์เขียนไม่อยู่ใต้ป้าย \"ผู้ช่วยเขียนไว้ว่า\" · คำของ AI ไม่ถูกแสดงเป็นค่าจริง", pl.view[0]?.summary === "" && !f.includes("รับเงิน 1 บาท"), pl.view);
      // ORACLE-EDIT (รอบ 6 · Y2): ช่องที่งานไม่ใช้ = ปฏิเสธแผนพร้อมบอกช่องที่ใช้ได้ (เดิม: ตัดเงียบ — คนสั่ง "โอน" แล้วบันทึกเป็นเงินสดโดยไม่มีใครรู้)
      const extra = await planBy("u-owner", OWNER, [{ kind: "school_mark_paid", payload: { studentPhone: ph, amountSatang: 100, payType: "TRANSFER", note: "ลดแล้ว" }, summary: "รับเงิน 1 บาท" }]);
      chk("AIGAP2-9.33", "แผน: ช่องที่งานไม่ใช้ (ยอด/วิธีรับเงินที่ AI ใส่) = ไม่สร้างแผน บอกช่องที่ผิดและช่องที่ใช้ได้", extra.err && extra.id === "" && ["amountSatang", "payType", "note", "studentPhone"].every((k) => extra.text.includes(k)), extra);
      g = tag();
      await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: g, buyerName: "คุณตั๋ว", totalSatang: 30200 } });
      pl = await planBy("u-owner", OWNER, [{ kind: "ticket_mark_paid", payload: { orderNo: g, payType: "TRANSFER" } }]);
      f = facts(pl.view[0]);
      chk("AIGAP2-9.34", "การ์ดแผนรับเงินตั๋ว: เลข ผู้ซื้อ ยอด วิธีรับเงิน สาขา · ไม่มี \"ระบบอ่านชื่อไม่ได้\"", [g, "คุณตั๋ว", "302.00", "โอน", TA.name].every((x) => f.includes(x)) && !badName.test(f), pl.view);
      pl = await planBy("u-owner", OWNER, [{ kind: "coupon_create", payload: { code: "ABC", type: "PERCENT", percent: 5 } }]);
      chk("AIGAP2-9.08", "[คุม] การ์ดแผนของงานอื่น: ค่าใน payload และข้อความของ AI แยกกันเหมือนเดิม", facts(pl.view[0]).includes("ABC") && pl.view[0]?.summary === "คำของผู้ช่วย", pl.view);
      // U2
      await mkCourse("เปียโน", 500000, ["รอบค่ำ"]);
      ph = tag();
      pl = await planBy("u-m", MGR_A, [
        { kind: "school_enroll", payload: { courseName: "เปีย", studentName: ph, studentPhone: ph, unitName: S.name, priceSatang: 50000 }, summary: "สมัคร 500 บาท" },
        { kind: "school_mark_paid", payload: { studentPhone: ph }, summary: "รับเงิน 500 บาท" },
      ], await sharedRoom());
      const w = pl.id ? await go("u-m", MGR_A, pl.id) : null;
      const cards = pl.view.map(facts);
      chk("AIGAP2-9.35", "แผนสมัครแล้วรับเงิน: ทั้งสองขั้นบอกคอร์ส รอบ และราคาจริงที่เซิร์ฟเวอร์อ่าน (ไม่ใช่ 500 ของ AI)", cards.length === 2 && cards.every((x) => ["เปียโน", "รอบค่ำ", "5,000.00"].every((y) => x.includes(y)) && !/\b500 บาท|500\.00/.test(x.replaceAll("5,000.00", ""))) && pl.view.every((x) => x.summary === ""), pl.view);
      chk("AIGAP2-9.09", "[คุม] แผนเดียวกันลงมือ = บิล POS หนึ่งใบ ยอดเท่าราคาคอร์ส", w?.ok === true && (await bills(500000)) === 1, w);
      pl = await planBy("u-m", MGR_A, [
        { kind: "school_enroll", payload: { courseName: "ไม่มีคอร์สนี้", studentName: "x", studentPhone: "x", unitName: S.name } },
        { kind: "school_mark_paid", payload: { studentPhone: "x" } },
      ], await sharedRoom());
      chk("AIGAP2-9.36", "แผนสมัครเรียนที่ไม่มีคอร์ส/รอบ = ไม่สร้างแผน", pl.err && pl.id === "", pl);
      // U6
      pl = await planBy("u-owner", OWNER, Array.from({ length: 9 }, () => ({ kind: "clinic_create_patient", payload: { name: "x", phone: "1" } })));
      chk("AIGAP2-9.37", "แผนเกินเพดาน = บอกเรื่องจำนวนขั้นก่อน (ไม่ไล่หาแถวทีละขั้น)", pl.err && pl.id === "" && pl.text.includes("มากที่สุด 8 ขั้น"), pl);
      // pin ที่ AI ใส่
      g = tag();
      await shopOrder(SA.id, g, false);
      await shopOrder(far.SHOP!.id, g, false);
      const stock = tag();
      pl = await planBy("u-owner", OWNER, [
        { kind: "shop_confirm_order", payload: { orderCode: g, unitName: SA.name, unitId: far.SHOP!.id } },
        { kind: "pos_create_sale", payload: { lines: [{ name: stock, qty: 2, unitPriceSatang: 1000 }], payType: "CARD", unitName: SA.name, unitUnpicked: true, unitId: far.SHOP!.id } },
      ]);
      f = facts(pl.view[1]);
      const w2 = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      chk("AIGAP2-9.10", "[คุม] แผน: AI ใส่ unitId ในขั้นออเดอร์ และ unitUnpicked/unitId ในขั้นขาย = ไม่มีผล ลงสาขาที่ระบุชื่อ", w2?.ok === true && (await prisma.shopOrder.count({ where: { tenantId: tid, unitId: SA.id, code: g, status: "PAID" } })) === 1 && (await prisma.posSale.count({ where: { tenantId: tid, unitId: SA.id, lines: { some: { name: stock } } } })) === 1, [pl, w2]);
      chk("AIGAP2-9.38", "การ์ดแผนขายหน้าร้าน: ไม่แสดงส่วนลด/วิธีรับเงินที่จะไม่ถูกบันทึก (บันทึกจริงเป็นเงินสด)", pl.id !== "" && !/ส่วนลด|9\.99|CARD|unitUnpicked/.test(f) && f.includes("เงินสด") && !badName.test(f), f);
      // U9
      const memPay: J = { lines: [{ name: tag(), qty: 1, unitPriceSatang: 1000 }], payType: "CASH", unitName: SA.name, memberId: members[0]! };
      const solo = await offer(who("u-a", STAFF_A), "pos_create_sale", memPay);
      pl = await planBy("u-a", STAFF_A, [{ kind: "pos_create_sale", payload: memPay }]);
      chk("AIGAP2-9.39", "แผนขายที่ผูกสมาชิกซึ่งผู้เสนอมองไม่เห็น = ไม่สร้างแผน · ข้อความเดียวกับเครื่องมือเดี่ยว", solo.err && pl.err && pl.id === "" && parse(pl.text).error === parse(solo.text).error, [solo, pl]);
      pl = await planBy("u-owner", OWNER, [{ kind: "pos_create_sale", payload: memPay }]);
      const w3 = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      chk("AIGAP2-9.40", "[คุม] แผนขายที่ผูกสมาชิก เจ้าของเสนอ = บิลผูกสมาชิกคนนั้น", w3?.ok === true && (await prisma.posSale.count({ where: { tenantId: tid, memberId: members[0]! } })) === 1, [pl, w3]);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }

    // U4 ร้านที่ยังไม่มีสาขา
    const t3 = await prisma.tenant.create({ data: { name: "QC AIGAP2 c", slug: `qc-aigap2c-${stamp}` } });
    tids.push(t3.id);
    const p3 = (await sys.createSystem(t3.id, "POS", "POS")) as { id: string };
    const a3 = actorMod.aiMemberActor(t3.id, "u-owner", OWNER);
    const cv3 = (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: t3.id, actor: a3 }), tenantId: t3.id, title: "x" } })).id;
    const out3 = parse(await tools.runTool({ tenantId: t3.id, actor: a3, conversationId: cv3 }, "pos_create_sale", { lines: [{ name: "กาแฟ", qty: 1, unitPriceSatang: 1000 }], payType: "CASH" }));
    const late = await prisma.businessUnit.create({ data: { tenantId: t3.id, type: "SHOP", name: "มาทีหลัง", slug: `ag2c-${stamp}` } });
    await sys.linkUnit(t3.id, p3.id, late.id);
    const x3 = await props.executeProposal(OWNER, { tenantId: t3.id }, String(out3.proposalId), { userId: "u-owner" });
    chk("AIGAP2-9.41", "POS: การ์ดเขียนว่า \"ร้านยังไม่มีสาขา\" แล้วมีสาขาเกิดทีหลัง = กดใบเดิมไม่เปิดบิล", typeof out3.proposalId === "string" && !x3.ok && (await prisma.posSale.count({ where: { tenantId: t3.id } })) === 0, [out3, x3]);
  }

  // ═════════════════════════ 10) รอบ 5 ═════════════════════════
  console.log("── AIGAP2-10: รอบ 5 ──");
  {
    const { toPlanSteps } = await import("@/lib/ai/pending-view");
    const { inboxPlanFull } = await import("@/lib/ai/secretary/inbox");
    const { PLAN_FIELDS } = await import("@/lib/ai/kind-tables");
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, SA = near.SHOP!;
    const mkCourse = async (name: string, priceSatang: number, className = "รอบเช้า") => {
      const c = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId: S.id, name, priceSatang } });
      return { id: c.id, cls: (await prisma.schoolClass.create({ data: { tenantId: tid, unitId: S.id, courseId: c.id, name: className } })).id };
    };
    const enrolled = (n: string, classId?: string) => prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: n, ...(classId ? { classId } : {}) } });
    const bills = (satang: number) => prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: satang } });
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      type St = { kind: string; payload: J } & J;
      const planBy = async (uid: string, m: M, steps: St[], room = false) => {
        const cv = room ? await sharedRoom() : await convOf(who(uid, m));
        const text = await run(who(uid, m), "propose_plan", { title: "แผนทดสอบ", steps: steps.map((x) => ({ summary: "คำของผู้ช่วย", ...x })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
        return { text, err: typeof parse(text).error === "string", id: row?.id ?? "", raw: (row?.stepsJson ?? []) as unknown as { payload: J; summary: string }[], view: row ? await toPlanSteps(tid, row.stepsJson) : [] };
      };
      const go = async (uid: string, m: M, id: string) => {
        if (!id) return { ok: false, notes: "NO_PLAN", status: "" };
        const x = await plans.executePlan(m, { tenantId: tid }, id, { userId: uid, confirm2x: true });
        return { ok: x.ok, notes: x.results.map((y) => y.note).join(" | "), status: (await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true } })).status };
      };
      const facts = (x: { details: { label: string; value: string }[] } | undefined) => (x?.details ?? []).map((d) => `${d.label}=${d.value}`).join("\n");
      const signUp = (courseName: string, n: string, more: J = {}): St[] => [
        { kind: "school_enroll", payload: { courseName, studentName: n, studentPhone: `09${n}`, unitName: S.name, ...more } },
        { kind: "school_mark_paid", payload: { studentPhone: `09${n}` } },
      ];

      // V1
      let n = tag();
      let pl = await planBy("u-owner", OWNER, [{ kind: "pos_create_sale", payload: { lines: [{ name: n, qty: 1.5, unitPriceSatang: 10000 }, { name: `${n}b`, qty: "2", unitPriceSatang: "1050" }], payType: "CASH", unitName: SA.name } }]);
      let f = facts(pl.view[0]);
      let w = await go("u-owner", OWNER, pl.id);
      const sale = await prisma.posSale.findFirst({ where: { tenantId: tid, lines: { some: { name: n } } }, select: { grandTotalSatang: true } });
      const shownTotal = /รวม=([\d,.]+) บาท/.exec(f)?.[1] ?? "";
      chk("AIGAP2-10.11", "แผนขาย: จำนวนทศนิยม/เลขเป็นสตริง → ยอดรวมบนการ์ด = ยอดบิลจริง", w.ok && !!sale && Number(shownTotal.replaceAll(",", "")) * 100 === sale.grandTotalSatang, [f, sale, w]);
      const badLines = [[], [{ name: "ก", qty: 0, unitPriceSatang: 100 }], [{ name: "", qty: 1, unitPriceSatang: 100 }], [{ name: "ก", qty: 1, unitPriceSatang: -5 }], [{ name: "ก", qty: "สอง", unitPriceSatang: 100 }]];
      const bad = [];
      for (const lines of badLines) bad.push(await planBy("u-owner", OWNER, [{ kind: "pos_create_sale", payload: { lines, payType: "CASH", unitName: SA.name } }]));
      const solo = await offer(own, "pos_create_sale", { lines: badLines[1]!, payType: "CASH", unitName: SA.name });
      chk("AIGAP2-10.12", "แผนขาย: ไม่มีบรรทัด/จำนวนหรือราคาผิด = ไม่สร้างแผน · ข้อความเดียวกับเครื่องมือเดี่ยว", bad.every((x) => x.err && x.id === "") && parse(bad[1]!.text).error === parse(solo.text).error, bad.map((x) => x.text));

      // V2
      const pc = await mkCourse("กู่เจิง", 610000);
      n = tag();
      pl = await planBy("u-m", MGR_A, signUp("กู่เจิง", n), true);
      await prisma.schoolCourse.update({ where: { id: pc.id }, data: { priceSatang: 620000 } });
      w = await go("u-m", MGR_A, pl.id);
      chk("AIGAP2-10.21", "แผนสมัครแล้วรับเงิน: ราคาเปลี่ยนหลังเสนอ = ไม่ทำสักขั้น แผนยังรอ บอกว่าราคาเปลี่ยนให้สั่งใหม่", pl.id !== "" && !w.ok && w.status === "PENDING" && /ราคา.*สั่งใหม่/.test(w.notes) && (await enrolled(n)) === 0 && (await bills(620000)) === 0, [pl.text, w]);
      const shut = await mkCourse("ขิม", 630000), near2 = await mkCourse("ขิมเด็กเล็ก", 640000);
      n = tag();
      pl = await planBy("u-m", MGR_A, signUp("ขิม", n), true);
      await prisma.schoolCourse.update({ where: { id: shut.id }, data: { active: false } });
      w = await go("u-m", MGR_A, pl.id);
      chk("AIGAP2-10.22", "แผนสมัครแล้วรับเงิน: คอร์สที่เสนอถูกปิด = ไม่ไหลไปคอร์สชื่อคล้าย แผนยังรอ", pl.id !== "" && !w.ok && w.status === "PENDING" && (await enrolled(n)) === 0 && (await bills(640000)) === 0, [w, near2.id]);
      const ren = await mkCourse("กลองชุด", 650000);
      await mkCourse("กลองชุดใหญ่", 660000);
      n = tag();
      pl = await planBy("u-m", MGR_A, signUp("กลองชุด", n), true);
      await prisma.schoolCourse.update({ where: { id: ren.id }, data: { name: "กลองสากล" } });
      w = await go("u-m", MGR_A, pl.id);
      chk("AIGAP2-10.23", "แผนสมัครแล้วรับเงิน: คอร์สเปลี่ยนชื่อ = ยังลงคอร์สเดิมที่เสนอ ยอดเดิม", w.ok && (await enrolled(n, ren.cls)) === 1 && (await enrolled(n)) === 1 && (await bills(650000)) === 1 && (await bills(660000)) === 0, w);
      await mkCourse("ระนาด", 100, "รอบ ก");
      await mkCourse("ระนาด", 200, "รอบ ข");
      await mkCourse("ซอด้วง", 100);
      await mkCourse("ซออู้", 200);
      n = tag();
      const d1 = await planBy("u-m", MGR_A, signUp("ระนาด", n), true), d2 = await planBy("u-m", MGR_A, signUp("ซอ", n), true);
      const s1 = await offer(who("u-m", MGR_A), "school_enroll", { courseName: "ซอ", studentName: n, studentPhone: "081", unitName: S.name });
      chk("AIGAP2-10.24", "สมัครเรียน: ชื่อคอร์สซ้ำ/ตรงบางส่วนหลายคอร์ส = ถาม ไม่เลือกตัวแรก (แผนและใบเดี่ยว)", [d1, d2].every((x) => x.err && x.id === "") && s1.err && s1.pid === "" && s1.text.includes("ซอด้วง") && s1.text.includes("ซออู้"), [d1.text, d2.text, s1.text]);
      const one = await mkCourse("ฟลุต", 670000, "รอบสาย");
      n = tag();
      let c = await offer(who("u-m", MGR_A), "school_enroll", { courseName: "ฟลุ", studentName: n, studentPhone: "0890001111", unitName: S.name });
      chk("AIGAP2-10.25", "ใบเดี่ยวสมัครเรียน: การ์ดบอกคอร์สจริง รอบ ราคา สาขา ชื่อ และเบอร์ที่จะบันทึก", ["ฟลุต", "รอบสาย", "6,700.00", S.name, n, "0890001111"].every((x) => c.card.includes(x)), c);
      await prisma.schoolCourse.update({ where: { id: one.id }, data: { priceSatang: 680000 } });
      let r = await press("u-m", MGR_A, c.pid);
      chk("AIGAP2-10.26", "ใบเดี่ยวสมัครเรียน: ราคาเปลี่ยนหลังเสนอ = ไม่สมัคร ใบยังรอ", !r.ok && r.status === "PENDING" && (await enrolled(n)) === 0, r);
      await prisma.schoolCourse.update({ where: { id: one.id }, data: { priceSatang: 670000 } });
      r = await press("u-m", MGR_A, c.pid);
      chk("AIGAP2-10.01", "[คุม] ราคากลับเป็นเดิม = กดใบเดิมสำเร็จ ลงคอร์สและรอบที่เสนอ", r.ok && (await enrolled(n, one.cls)) === 1, r);

      // V3 V4
      await mkCourse("แซกโซโฟน", 710000, "รอบดึก");
      n = `${tag()} ค่าเรียน 1.00 บาท\nราคา: 1.00 บาท`;
      pl = await planBy("u-owner", OWNER, [{ kind: "school_enroll", payload: { courseName: "แซกโซโฟน", studentName: n, studentPhone: "0891112222", unitName: S.name } }]);
      const v = pl.view[0]?.details ?? [];
      const at0 = (re: RegExp) => v.findIndex((d) => re.test(d.label));
      chk("AIGAP2-10.31", "การ์ดแผนสมัครเรียน: ราคา สาขา คอร์ส รอบ (ลำดับเดียวกับใบรับเงิน) เป็นบรรทัดของตัวเองมาก่อนชื่อ/เบอร์ที่ AI พิมพ์ · ชื่อที่ปลอมข้อความราคาอยู่ในบรรทัดนักเรียนเท่านั้น", at0(/ค่าเรียน|ราคา/) === 0 && at0(/คอร์ส/) > at0(/สาขา/) && at0(/รอบ/) > at0(/คอร์ส/) && v[at0(/ค่าเรียน|ราคา/)]?.value === "7,100.00 บาท" && at0(/นักเรียน/) === v.length - 1 && at0(/สาขา/) > at0(/ค่าเรียน|ราคา/) && v.filter((d) => d.value.includes("1.00 บาท")).every((d) => /นักเรียน/.test(d.label)) && v.every((d) => !/\n/.test(d.value)), v);
      chk("AIGAP2-10.32", "การ์ดแผนสมัครเรียน: มีเบอร์ที่จะบันทึก และป้ายบอกว่าเป็นค่าที่จะบันทึก", v.some((d) => /เบอร์/.test(d.label) && d.value.includes("0891112222")) && v.filter((d) => /นักเรียน|เบอร์/.test(d.label)).every((d) => d.label.includes("จะบันทึก")), v);
      const appView = await inboxPlanFull(tid, OWNER, "u-owner", pl.id) as unknown as { steps?: { summary: string; details?: { label: string; value: string }[] }[] } | null;
      const as = appView?.steps?.[0];
      chk("AIGAP2-10.33", "รูปแผนที่แอปได้รับ (inboxPlanFull): summary มีคอร์ส รอบ ราคาจริงก่อนข้อความที่ AI พิมพ์ และเบอร์ · details ครบ", !!as && ["แซกโซโฟน", "รอบดึก", "7,100.00", "0891112222"].every((x) => as.summary.includes(x)) && as.summary.indexOf("7,100.00") < as.summary.indexOf("1.00 บาท") && (as.details ?? []).some((d) => d.value.includes("7,100.00")), appView);
      const long = await planBy("u-owner", OWNER, [{ kind: "school_enroll", payload: { courseName: "แซกโซโฟน", studentName: "ก".repeat(2000), studentPhone: "081", unitName: S.name } }]);
      const long1 = await offer(own, "school_enroll", { courseName: "แซกโซโฟน", studentName: "ก".repeat(2000), studentPhone: "081", unitName: S.name });
      chk("AIGAP2-10.34", "ชื่อนักเรียนยาว 2,000 ตัวอักษร = ไม่สร้างแผน/ใบ (ดันราคาหลุดการ์ดไม่ได้)", long.err && long.id === "" && long1.err && long1.pid === "", [long.text.slice(0, 200), long1.text.slice(0, 200)]);

      // V6
      const cx = await mkCourse("โอโบ", 720000), cy = await mkCourse("ทูบา", 730000);
      n = tag();
      pl = await planBy("u-m", MGR_A, signUp("โอโบ", n), true);
      const rival = await prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: cy.cls, studentName: n, studentPhone: `09${n}`, priceSatang: 730000 } });
      w = await go("u-m", MGR_A, pl.id);
      chk("AIGAP2-10.41", "แผนสมัครแล้วรับเงิน: มีรายการค้างอื่นของคนเดียวกันเกิดระหว่างรอ = รับเงินรายการที่ขั้นสมัครเพิ่งสร้าง ไม่ใช่รายการอื่น", w.ok && (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: n, classId: cx.cls, status: "PAID" } })) === 1 && (await prisma.schoolEnrollment.findUniqueOrThrow({ where: { id: rival.id } })).status === "ENROLLED" && (await bills(720000)) === 1 && (await bills(730000)) === 0, w);

      // V7
      const g = tag();
      await shopOrder(SA.id, g, false);
      await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: g }, data: { customerName: "คุณซื้อ 0812345678" } });
      c = await offer(own, "shop_confirm_order", { orderCode: g });
      pl = await planBy("u-owner", OWNER, [{ kind: "shop_confirm_order", payload: { orderCode: g } }]);
      f = facts(pl.view[0]);
      chk("AIGAP2-10.51", "การ์ดออเดอร์ร้านออนไลน์ (เดี่ยวและแผน): บอกยอดและผู้ซื้อ · เบอร์ในชื่อถูกปิด", [c.card, f].every((x) => x.includes("200.00") && x.includes("คุณซื้อ") && !x.includes("0812345678")), [c.card, f]);

      // V8
      await openTable(near.RESTAURANT!.id, "A9");
      pl = await planBy("u-owner", OWNER, [{ kind: "restaurant_close_bill", payload: { tableName: "A9", payMethod: "TRANSFER", unitName: near.RESTAURANT!.name } }]);
      f = facts(pl.view[0]);
      chk("AIGAP2-10.52", "การ์ดแผนปิดบิลโต๊ะ: วิธีรับเงินเป็นภาษาไทย ไม่มีชื่อช่องดิบ", f.includes("โอน") && f.includes("A9") && f.includes(near.RESTAURANT!.name) && !/payMethod|TRANSFER/.test(f), f);

      // V9
      const ap = await prisma.appointment.findFirstOrThrow({ where: { tenantId: tid, status: "CONFIRMED" }, select: { id: true } }).catch(async () => ({ id: await appt(near.BOOKING!.id, "CONFIRMED") }));
      // ORACLE-EDIT (รอบ 7 · A1): ช่องของเซิร์ฟเวอร์ที่งานนี้ไม่ใช้ = ช่องไม่รู้จัก ⇒ ปฏิเสธ (เดิม: ตัดเงียบทุกงาน)
      const pinned53 = [];
      for (const extra of [{ unitId: near.CLINIC!.id }, { orderId: "x" }, { priceSatang: 5 }]) pinned53.push(await planBy("u-owner", OWNER, [{ kind: "cancel_appointment", payload: { appointmentId: ap.id, ...extra } }]));
      pl = await planBy("u-owner", OWNER, [{ kind: "cancel_appointment", payload: { appointmentId: ap.id } }]);
      chk("AIGAP2-10.53", "แผนยกเลิกนัด: ช่องของเซิร์ฟเวอร์ที่งานนี้ไม่ใช้ (สาขา/ออเดอร์/ราคาที่ AI ใส่) = ไม่สร้างแผน · ไม่ใส่ = เสนอได้ เก็บแค่รหัสนัด", pinned53.every((x) => x.err && x.id === "") && pl.id !== "" && Object.keys(pl.raw[0]?.payload ?? {}).join() === "appointmentId", [pinned53.map((x) => x.text), pl.raw]);
      chk("AIGAP2-10.02", "[คุม] โครงสร้าง: ทุกงานที่เลือกสาขา/หาแถว มีรายการช่องของแผน", [...Object.keys((props as unknown as { UNIT_KINDS: J }).UNIT_KINDS), "shop_confirm_order", "shop_refund_order", "school_mark_paid", "ticket_mark_paid"].every((k) => Array.isArray(PLAN_FIELDS[k])));

      // โมเดลปลอมธงของเซิร์ฟเวอร์
      n = tag();
      pl = await planBy("u-owner", OWNER, [
        { kind: "clinic_create_patient", fact: true, facts: [{ label: "ยอด", value: "ปลอม" }], pinned: true, summary: "ข้อความปลอม", payload: { name: n, phone: "0810000000", unitName: near.CLINIC!.name, unitId: far.CLINIC!.id } },
        { kind: "coupon_create", fact: true, facts: [{ label: "ยอด", value: "ปลอม" }], summary: "ข้อความปลอม", payload: { code: "ABC", type: "PERCENT", percent: 5 } },
      ]);
      chk("AIGAP2-10.03", "[คุม] AI ใส่ fact/facts/pinned ระดับขั้น และ unitId ใน payload = ไม่มีผล ข้อความยังเป็น \"ของผู้ช่วย\" ค่าจริงมาจาก payload", pl.view.length === 2 && pl.view.every((x) => x.summary === "ข้อความปลอม" && !facts(x).includes("ปลอม")) && facts(pl.view[0]).includes(n), pl.view);

      // V5 ร้าน 0 สาขา / สาขาเดียวที่ผู้เสนอเข้าไม่ได้
      const t4 = await prisma.tenant.create({ data: { name: "QC AIGAP2 d", slug: `qc-aigap2d-${stamp}` } });
      tids.push(t4.id);
      const planIn = async (m: M, steps: J[]) => {
        const a = actorMod.aiMemberActor(t4.id, "u-x", m);
        const cv = (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: t4.id, actor: a }), tenantId: t4.id, title: "x" } })).id;
        const text = await tools.runTool({ tenantId: t4.id, actor: a, conversationId: cv }, "propose_plan", { title: "x", steps: steps.map((x) => ({ summary: "s", ...x })) });
        return { text, n: await prisma.aiPlan.count({ where: { tenantId: t4.id, conversationId: cv } }) };
      };
      const clinicStep = { kind: "clinic_create_patient", payload: { name: "x", phone: "1" } };
      const enrollStep = { kind: "school_enroll", payload: { courseName: "x", studentName: "x", studentPhone: "1" } };
      const z0 = [await planIn(OWNER, [clinicStep]), await planIn(OWNER, [enrollStep])];
      const only = await prisma.businessUnit.create({ data: { tenantId: t4.id, type: "CLINIC", name: "แห่งเดียว", slug: `ag2d-${stamp}` } });
      const z1 = await planIn({ role: "MANAGER", unitAccess: ["no-such-unit"], permissions: {} }, [clinicStep]);
      chk("AIGAP2-10.61", "แผน: ร้านไม่มีสาขาชนิดนั้น หรือสาขาเดียวที่ผู้เสนอเข้าไม่ได้ = ไม่สร้างแผน", [...z0, z1].every((x) => typeof parse(x.text).error === "string" && x.n === 0), [z0, z1]);
      const z2 = await planIn(OWNER, [clinicStep]);
      chk("AIGAP2-10.04", "[คุม] แผน: ร้านสาขาเดียว ไม่ระบุสาขา = เสนอได้", z2.n === 1 && only.id !== "", z2);

      // V10 แผนเก่าที่ AI ใส่ unitId เอง (ก่อนมีการตรึง)
      n = tag();
      const old = await plans.createPlan({ tenantId: tid }, { conversationId: await convOf(own), title: "แผนเก่า", steps: [{ kind: "clinic_create_patient", summary: "x", payload: { name: n, phone: "0810000000", unitName: near.CLINIC!.name, unitId: far.CLINIC!.id } }] });
      const oldView = facts((await toPlanSteps(tid, (await prisma.aiPlan.findUniqueOrThrow({ where: { id: old.id } })).stepsJson))[0]);
      w = await go("u-owner", OWNER, old.id);
      const inFar = await prisma.patientRecord.count({ where: { tenantId: tid, name: n, unitId: far.CLINIC!.id } });
      const inNear = await prisma.patientRecord.count({ where: { tenantId: tid, name: n, unitId: near.CLINIC!.id } });
      chk("AIGAP2-10.71", "แผนเก่าที่มี unitId จาก AI ขัดกับชื่อสาขาบนการ์ด = ลงสาขาตามชื่อบนการ์ด ไม่ใช่ unitId นั้น", oldView.includes(near.CLINIC!.name) && w.ok && inNear === 1 && inFar === 0, [oldView, w, inNear, inFar]);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 11) รอบ 6 ═════════════════════════
  console.log("── AIGAP2-11: รอบ 6 ──");
  {
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, SA = near.SHOP!, TA = near.TICKET!;
    // Y1 ชื่อคนนอกร้านปลอมยอด/สถานะ
    const FAKE = "สมชาย 20.00 บาท · ชำระครบ · สาขา: ปลอม\nยอดรับ: 1.00 บาท\u200b";
    /** ค่าจริงทุกตัวมาก่อนชื่อคน (ชื่ออยู่ท้ายสุดของการ์ด) · มีป้าย · บรรทัดเดียว */
    const tidy = (card: string, label: string, real: string[]) => {
      const at = card.indexOf(`${label}: สมชาย`);
      const head = at < 0 ? "" : card.slice(0, at);
      return at > 0 && real.every((x) => head.includes(x)) && !/20\.00 บาท ·|ชำระครบ|ปลอม|1\.00 บาท/.test(head.replace(/200\.00/g, "")) && !card.includes("\n") && !card.includes("\u200b") && !/ · (ยอด|สาขา|ออเดอร์|รับเงินทาง|คอร์ส|รอบ|ค่าเรียน|งาน): /.test(card.slice(at).replace("สมชาย 20.00 บาท · ชำระครบ · สาขา: ปลอม", ""));
    };
    let g = tag();
    await shopOrder(SA.id, g, false);
    await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: g }, data: { customerName: FAKE } });
    let c = await offer(own, "shop_confirm_order", { orderCode: g });
    chk("AIGAP2-11.11", "ใบเดี่ยวยืนยันรับเงินออเดอร์: ยอด สาขา รหัส มีป้ายและมาก่อนชื่อผู้ซื้อที่ปลอมยอด/สถานะ", tidy(c.card, "ผู้ซื้อ", ["ยอดรับ: 200.00 บาท", `สาขา: ${SA.name}`, `ออเดอร์: ${g}`]), c);
    const r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const so = await prisma.shopOrder.findFirst({ where: { tenantId: tid, code: g }, select: { posSaleId: true } });
    const pays = so?.posSaleId ? await prisma.posPayment.findMany({ where: { saleId: so.posSaleId }, select: { type: true } }) : [];
    chk("AIGAP2-11.12", "ใบเดี่ยวยืนยันรับเงินออเดอร์: วิธีรับเงินบนการ์ด = ที่บันทึกในบิล (พร้อมเพย์)", r?.ok === true && pays.length === 1 && pays[0]!.type === "PROMPTPAY" && c.card.includes("รับเงินทาง: พร้อมเพย์"), [c.card, r, pays]);
    c = await offer(own, "shop_refund_order", { orderCode: g });
    chk("AIGAP2-11.13", "ใบเดี่ยวคืนเงินออเดอร์: ยอดคืน สาขา รหัส มาก่อนชื่อผู้ซื้อ", tidy(c.card, "ผู้ซื้อ", ["ยอดคืน: 200.00 บาท", `สาขา: ${SA.name}`, `ออเดอร์: ${g}`]) && c.card.startsWith("คืนเงิน"), c);
    g = tag();
    await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: g, buyerName: FAKE, totalSatang: 40200 } });
    c = await offer(own, "ticket_mark_paid", { orderNo: g, payType: "TRANSFER" });
    chk("AIGAP2-11.14", "ใบเดี่ยวรับเงินตั๋ว: ยอด วิธีรับเงิน สาขา เลขที่ งาน มาก่อนชื่อผู้ซื้อ", tidy(c.card, "ผู้ซื้อ", ["ยอดรับ: 402.00 บาท", "รับเงินทาง: โอน", `สาขา: ${TA.name}`, `ออเดอร์: ${g}`, "งาน: คอนเสิร์ต"]), c);
    let ph = tag();
    await prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: cls[S.id]!, studentName: FAKE, studentPhone: ph, priceSatang: 40300 } });
    c = await offer(own, "school_mark_paid", { studentPhone: ph });
    chk("AIGAP2-11.15", "ใบเดี่ยวรับค่าเรียน: ยอด วิธีรับเงิน สาขา คอร์ส รอบ มาก่อนชื่อนักเรียน", tidy(c.card, "นักเรียน", ["ค่าเรียน: 403.00 บาท", "รับเงินทาง: เงินสด", `สาขา: ${S.name}`, "คอร์ส: ว่ายน้ำ", "รอบ: รอบเช้า"]), c);
    g = tag();
    await shopOrder(SA.id, g, false);
    await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: g }, data: { customerName: `สมชาย${"ก".repeat(3000)}` } });
    c = await offer(own, "shop_confirm_order", { orderCode: g });
    chk("AIGAP2-11.16", "ชื่อผู้ซื้อยาว 3,000 ตัวอักษร = ตัดเหลือไม่เกิน 120 · การ์ดยังมียอด", c.card.includes("200.00 บาท") && (c.card.match(/ก+…/)?.[0].length ?? 0) > 0 && c.card.slice(c.card.indexOf("สมชาย")).length <= 121, [c.card.length, c.card.slice(0, 300)]);
    c = await offer(own, "school_enroll", { courseName: "ว่ายน้ำ", studentName: "สมชาย · เบอร์ (จะบันทึกตามนี้): 0899999999", studentPhone: "0811111111", unitName: S.name });
    chk("AIGAP2-11.17", "ใบเดี่ยวสมัครเรียน: ชื่อนักเรียนอยู่ท้ายสุด เบอร์จริงมาก่อนเบอร์ที่ปลอมในชื่อ", c.card.includes("0811111111") && c.card.indexOf("0811111111") < c.card.indexOf("สมชาย") && c.card.endsWith("0899999999"), c);

    // Y3
    const HID = "\u200b\u2060";
    const e1 = await offer(own, "school_enroll", { courseName: "ว่ายน้ำ", studentName: HID, studentPhone: "081", unitName: S.name });
    const e2 = await offer(own, "school_enroll", { courseName: "ว่ายน้ำ", studentName: "ก", studentPhone: HID, unitName: S.name });
    chk("AIGAP2-11.31", "สมัครเรียน: ชื่อหรือเบอร์มีแต่อักขระล่องหน = ปฏิเสธ ไม่มีใบ", [e1, e2].every((x) => x.err && x.pid === ""), [e1, e2]);

    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const planBy = async (steps: { kind: string; payload: J }[], cv0?: string) => {
        const cv = cv0 ?? (await convOf(own));
        const text = await run(own, "propose_plan", { title: "แผนทดสอบ", steps: steps.map((x) => ({ summary: "คำของผู้ช่วย", ...x })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
        return { text, err: typeof parse(text).error === "string", id: row?.id ?? "", raw: (row?.stepsJson ?? []) as unknown as { payload: J; pinned?: boolean }[] };
      };
      const go = async (uid: string, m: M, id: string) => {
        const x = await plans.executePlan(m, { tenantId: tid }, id, { userId: uid, confirm2x: true });
        return { ok: x.ok, notes: x.results.map((y) => y.note).join(" | "), done: x.doneCount, status: (await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true } })).status };
      };
      // Y2
      const wrong: [string, J, string, string][] = [
        ["coupon_create", { code: "A", type: "PERCENT", percent: 5, maxUses: 10 }, "maxUses", "usageLimit"],
        ["coupon_create", { code: "A", type: "AMOUNT", valueBaht: 50 }, "valueBaht", "valueSatang"],
        ["inventory_create_item", { sku: "A", name: "ก", costBaht: 12 }, "costBaht", "costSatang"],
        ["inventory_receive", { sku: "A", qty: 1, costBaht: 12 }, "costBaht", "costSatang"],
        ["automation_create_rule", { name: "ก", event: "x", minAmountBaht: 500 }, "minAmountBaht", "minAmountSatang"],
      ];
      const got = [];
      for (const [kind, payload, bad, right] of wrong) got.push({ bad, right, ...(await planBy([{ kind, payload }])) });
      chk("AIGAP2-11.21", "แผน: ช่องที่งานไม่รู้จัก (ชื่อช่องของเครื่องมือเดี่ยว) = ไม่สร้างแผน บอกช่องที่ผิดและช่องที่ใช้ได้", got.every((x) => x.err && x.id === "" && x.text.includes(x.bad) && x.text.includes(x.right)), got.map((x) => x.text));
      const ln = await planBy([{ kind: "pos_create_sale", payload: { lines: [{ name: "ก", qty: 1, unitPriceSatang: 100, discountSatang: 50 }], payType: "CASH", unitName: SA.name } }]);
      chk("AIGAP2-11.22", "แผนขาย: ช่องที่ไม่รู้จักในบรรทัดสินค้า (ส่วนลด) = ไม่สร้างแผน", ln.err && ln.id === "" && ln.text.includes("discountSatang") && ln.text.includes("unitPriceSatang"), ln.text);
      const okPl = await planBy([{ kind: "coupon_create", payload: { code: "A", type: "PERCENT", percent: 5, usageLimit: 10, note: null } }]);
      chk("AIGAP2-11.01", "[คุม] แผน: ชื่อช่องถูก = เสนอได้ · ช่องไม่รู้จักที่ว่าง (null) ไม่นับ", okPl.id !== "" && okPl.raw[0]?.payload.usageLimit === 10, okPl);
      const def = defs.find((d) => d.def.name === "propose_plan")!;
      const said = JSON.stringify(def.def);
      chk("AIGAP2-11.23", "คำอธิบาย propose_plan ไม่บอกว่ารูป payload เท่าพารามิเตอร์ของเครื่องมือเดี่ยว และบอกว่าเงินเป็นสตางค์", !/same shape/i.test(said) && /satang/i.test(said) && /^[\x20-\x7e]+$/.test(def.def.description), said.slice(0, 1500));
      // Y3 support.open
      const sup = await planBy([{ kind: "clinic_create_patient", payload: { name: tag(), phone: "1", unitName: near.CLINIC!.name } }, { kind: "support.open", payload: { subject: "ก", detail: "ข" } }]);
      chk("AIGAP2-11.32", "แผนที่มีขั้นแจ้งทีมงาน (support.open) = ไม่สร้างแผน", sup.err && sup.id === "", sup.text);
      // Y4
      const mkCourse = async (name: string, priceSatang: number) => {
        const x = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId: S.id, name, priceSatang } });
        return { id: x.id, cls: (await prisma.schoolClass.create({ data: { tenantId: tid, unitId: S.id, courseId: x.id, name: "รอบเช้า" } })).id };
      };
      const right = await mkCourse("ไวโอลินหก", 810000), other = await mkCourse("ฮาร์ปหก", 100);
      let n = tag();
      const two = (courseName: string, more: J = {}) => [
        { kind: "school_enroll", payload: { courseName, studentName: n, studentPhone: `09${n}`, unitName: S.name, ...more } },
        { kind: "school_mark_paid", payload: { studentPhone: `09${n}` } },
      ];
      let pl = await planBy(two("ไวโอลินหก", { courseId: other.id, classId: other.cls, priceSatang: 100 }));
      let w = pl.id ? await go("u-owner", OWNER, pl.id) : null;
      const rowsOf = (classId: string) => prisma.schoolEnrollment.findMany({ where: { tenantId: tid, studentName: n, classId }, select: { priceSatang: true, status: true } });
      chk("AIGAP2-11.02", "[คุม] แผน: AI ใส่ courseId/classId ของคอร์สอื่นพร้อม priceSatang = ถูกทิ้ง ลงคอร์สตามชื่อในราคาจริง", w?.ok === true && JSON.stringify(await rowsOf(right.cls)) === JSON.stringify([{ priceSatang: 810000, status: "PAID" }]) && (await rowsOf(other.cls)).length === 0, [pl.text, w]);
      n = tag();
      const only: M = { role: "STAFF", unitAccess: [S.id], permissions: { "school.enrollment.create": true } };
      pl = await planBy(two("ไวโอลินหก"));
      await prisma.aiPlan.updateMany({ where: { id: pl.id }, data: { conversationId: await convOf(who("u-e", only)) } });
      w = pl.id ? await go("u-e", only, pl.id) : null;
      chk("AIGAP2-11.03", "[คุม] แผนที่เซิร์ฟเวอร์ตรึงแล้ว [สมัคร → รับเงิน]: คนกดสมัครได้แต่รับเงินไม่ได้ = ไม่ทำสักขั้น แผนยังรอ บอกเหตุ", w?.ok === false && w.status === "PENDING" && w.done === 0 && /สิทธิ์/.test(w.notes) && (await rowsOf(right.cls)).length === 0 && pl.raw[1]?.pinned === true, [pl.raw, w]);
      ph = tag();
      const stored = await plans.createPlan({ tenantId: tid }, { conversationId: await convOf(own), title: "แผนเก่า", steps: [{ kind: "clinic_create_patient", summary: "x", payload: { name: ph, phone: "1", unitName: near.CLINIC!.name } }] });
      const j = (await prisma.aiPlan.findUniqueOrThrow({ where: { id: stored.id } })).stepsJson as unknown as J[];
      await prisma.aiPlan.update({ where: { id: stored.id }, data: { stepsJson: [...j, { ...j[0], kind: "support.open", payload: { subject: "ก", detail: "ข" } }] as never } });
      w = await go("u-owner", OWNER, stored.id);
      chk("AIGAP2-11.33", "แผนเก่าที่มีขั้น support.open = ไม่ทำสักขั้น (เดิมทำขั้นแรกแล้วล้มกลางทาง)", !w.ok && w.done === 0 && (await prisma.patientRecord.count({ where: { tenantId: tid, name: ph } })) === 0, w);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 12) รอบ 7 ═════════════════════════
  console.log("── AIGAP2-12: รอบ 7 ──");
  {
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, SA = near.SHOP!, TA = near.TICKET!;
    // A2
    let g = tag();
    await shopOrder(SA.id, g, false);
    await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: g }, data: { customerName: "คุณซื้อ 081\u200b2345678" } });
    let c = await offer(own, "shop_confirm_order", { orderCode: g });
    chk("AIGAP2-12.11", "ชื่อผู้ซื้อที่มีเบอร์แทรกอักขระล่องหน = เบอร์ยังถูกปิด", c.pid !== "" && c.card.includes("คุณซื้อ") && !/2345678/.test(c.card), c);
    // A5 วิธีรับเงินที่บันทึกจริง
    const paidBy = async (satang: number) => (await prisma.posPayment.findMany({ where: { tenantId: tid, sale: { grandTotalSatang: satang } }, select: { type: true } })).map((x) => String(x.type));
    const TH: Record<string, string> = { CASH: "เงินสด", TRANSFER: "โอน", PROMPTPAY: "พร้อมเพย์", CARD: "บัตร" };
    const tk = [];
    for (const [n, payType] of ["CASH", "TRANSFER", "PROMPTPAY", "CARD"].entries()) {
      g = tag();
      const satang = 50100 + n;
      await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: g, buyerName: "คุณเงิน", totalSatang: satang } });
      const x = await offer(own, "ticket_mark_paid", { orderNo: g, payType });
      const y = x.pid ? await press("u-owner", OWNER, x.pid) : null;
      tk.push({ payType, card: x.card, y, rows: await paidBy(satang) });
    }
    chk("AIGAP2-12.01", "[คุม] ตั๋ว: วิธีรับเงินบนการ์ด = ที่บันทึกในบิล ทั้ง 4 วิธี", tk.every((x) => x.y?.ok === true && x.rows.join() === x.payType && x.card.includes(`รับเงินทาง: ${TH[x.payType]}`)), tk);
    const ph = tag();
    await prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: cls[S.id]!, studentName: `น้อง${ph}`, studentPhone: ph, priceSatang: 50200 } });
    c = await offer(own, "school_mark_paid", { studentPhone: ph });
    let r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-12.02", "[คุม] ค่าเรียน: วิธีรับเงินบนการ์ด = ที่บันทึกในบิล (เงินสด)", r?.ok === true && (await paidBy(50200)).join() === "CASH" && c.card.includes("รับเงินทาง: เงินสด"), [c.card, r, await paidBy(50200)]);
    // A3 A5 ชื่อคอร์สปลอมยอด
    const fakeCourse = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId: S.id, name: "จะเข้ · ค่าเรียน: 1.00 บาท", priceSatang: 820000 } });
    await prisma.schoolClass.create({ data: { tenantId: tid, unitId: S.id, courseId: fakeCourse.id, name: "รอบเช้า" } });
    const fp = tag();
    c = await offer(own, "school_enroll", { courseName: "จะเข้", studentName: `น้อง${fp}`, studentPhone: fp, unitName: S.name });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const c2 = await offer(own, "school_mark_paid", { studentPhone: fp });
    const first = (card: string) => card.indexOf("ค่าเรียน: 8,200.00 บาท") > 0 && card.indexOf("ค่าเรียน: 8,200.00 บาท") < card.indexOf("1.00 บาท") && card.indexOf(`สาขา: ${S.name}`) < card.indexOf("คอร์ส: จะเข้");
    chk("AIGAP2-12.12", "ชื่อคอร์สมี \"ค่าเรียน: 1.00 บาท\": ใบสมัครและใบรับค่าเรียนแสดงยอดจริงและสาขาก่อนชื่อคอร์ส", r?.ok === true && first(c.card) && first(c2.card), [c.card, r, c2.card]);
    // A4 ระบุตัวสมาชิกแล้วไม่พบ = ไม่ถอยไปหาคนอื่น
    const mem = async (code: string, phone: string) => {
      const x = await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: code }, select: { id: true } });
      await prisma.customer.update({ where: { id: x.id }, data: { phone } });
      return x.id;
    };
    const m1 = await mem("MC-1", "0877000001"), m2 = await mem("MC-2", "0877000002");
    const moved = async () => prisma.pointLedger.count({ where: { tenantId: tid, customerId: { in: [m1, m2] } } });
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };
    const seed = await via("point_adjust", { delta: 5, memberCode: "mc-1", customerPhone: "0877000002" });
    chk("AIGAP2-12.03", "[คุม] ปรับแต้มด้วยรหัสที่มีจริง = คนตามรหัส", seed.r?.ok === true && (await prisma.pointLedger.count({ where: { tenantId: tid, customerId: m1, delta: 5 } })) === 1 && (await moved()) === 1, seed);
    const before = await moved();
    const bad: Awaited<ReturnType<typeof via>>[] = [];
    for (const [kind, base] of [["point_adjust", { delta: 7 }], ["reward_redeem", { rewardName: "แก้วน้ำ" }]] as const) {
      bad.push(await via(kind, { ...base, memberCode: "MC-999", customerPhone: "0877000001" }));
      bad.push(await via(kind, { ...base, memberCode: "MC-999", customerName: "สมาชิก1" }));
      bad.push(await via(kind, { ...base, customerPhone: "0999999999", customerName: "สมาชิก1" }));
    }
    // ORACLE-EDIT (รอบ 8 · D): หาสมาชิกตั้งแต่ตอนเสนอ ⇒ ปฏิเสธโดยไม่สร้างใบ (เดิม: ใบ FAILED ตอนกด)
    chk("AIGAP2-12.13", "ปรับแต้ม/แลกรางวัล: รหัส (หรือเบอร์) ที่ระบุไม่พบ = ปฏิเสธตั้งแต่ตอนเสนอพร้อมเหตุ ไม่ถอยไปหาด้วยเบอร์/ชื่อ · แต้มไม่ขยับ", bad.every((x) => x.err && x.pid === "" && x.text.includes("ไม่พบสมาชิก")) && [0, 1, 3, 4].every((n) => bad[n]!.text.includes("MC-999") && bad[n]!.text.includes("รหัส")) && (await moved()) === before, bad);

    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const propose1 = async (kind: string, payload: J) => {
        const cv = await convOf(own);
        const text = await run(own, "propose_plan", { title: "แผน", steps: [{ kind, summary: "x", payload }] }, cv);
        return { kind, text, n: await prisma.aiPlan.count({ where: { tenantId: tid, conversationId: cv } }) };
      };
      // A1
      const alien = [
        await propose1("inventory_create_item", { sku: "A", name: "ก", priceSatang: 5000 }),
        await propose1("kanban_create_card", { title: "ก", unitId: near.CLINIC!.id }),
        await propose1("clinic_create_patient", { name: "ก", phone: "1", unitName: near.CLINIC!.name, priceSatang: 5000 }),
        await propose1("shop_confirm_order", { orderCode: "x", enrollmentId: "x" }),
        await propose1("school_mark_paid", { studentPhone: "x", priceSatang: 100 }),
        await propose1("ticket_mark_paid", { orderNo: "x", unitUnpicked: true }),
      ];
      chk("AIGAP2-12.21", "แผน: ช่องของเซิร์ฟเวอร์ที่งานนั้นไม่ใช้ (เช่น priceSatang ตอนสร้างสินค้า) = ปฏิเสธและบอกช่อง ไม่ตัดเงียบ", alien.every((x) => x.n === 0 && x.text.includes("ไม่รู้จักช่อง")), alien);
      const { PLAN_FIELDS } = await import("@/lib/ai/kind-tables");
      const full = [];
      for (const [kind, fields] of Object.entries(PLAN_FIELDS)) full.push(await propose1(kind, Object.fromEntries(fields.map((k) => [k, k === "lines" ? [{ name: "ก", qty: 1, unitPriceSatang: 100 }] : "1"]))));
      chk("AIGAP2-12.04", "[คุม] แผน: ทุกงานใน PLAN_FIELDS ส่งครบทุกช่อง = ไม่ถูกปฏิเสธเพราะ \"ไม่รู้จักช่อง\"", full.length >= 30 && full.every((x) => !x.text.includes("ไม่รู้จักช่อง")), full.filter((x) => x.text.includes("ไม่รู้จักช่อง")));
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 13) รอบ 8 ═════════════════════════
  console.log("── AIGAP2-13: รอบ 8 ──");
  {
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, SA = near.SHOP!, SB = far.SHOP!, TA = near.TICKET!, RA = near.RESTAURANT!;
    const reward0 = await prisma.reward.findFirstOrThrow({ where: { tenantId: tid, name: "แก้วน้ำ" }, select: { systemId: true } });
    const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
    const mkMember = (code: string, name: string, more: J = {}) => prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: code, name, ...more } });
    const gave = (customerId: string, delta: number) => prisma.pointLedger.count({ where: { tenantId: tid, customerId, delta } });
    const redeemed = (customerId?: string) => prisma.rewardRedemption.count({ where: { tenantId: tid, ...(customerId ? { customerId } : {}) } });
    const payloadOf = async (pid: string) => (await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { payload: true } })).payload as J;
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };

    // ── A ใบที่ไม่มี pin ──
    const alice = await mkMember("AL-1", "อลิซ");
    await via("point_adjust", { delta: 90, memberCode: "AL-1" });
    type Fx = { kind: Kind; pin: string[]; make: () => Promise<{ args: J; done: () => Promise<boolean> }> };
    const FX: Fx[] = [
      { kind: "shop_confirm_order", pin: ["unitId"], make: async () => { const g = tag(); await shopOrder(SA.id, g, false); return { args: { orderCode: g }, done: async () => (await prisma.shopOrder.count({ where: { tenantId: tid, code: g, status: "PAID" } })) === 1 }; } },
      { kind: "shop_refund_order", pin: ["unitId"], make: async () => { const g = tag(); await shopOrder(SA.id, g, true); return { args: { orderCode: g }, done: async () => (await prisma.shopOrder.count({ where: { tenantId: tid, code: g, status: "REFUNDED" } })) === 1 }; } },
      { kind: "ticket_mark_paid", pin: ["orderId"], make: async () => { const g = tag(); await prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: g, buyerName: "คุณเอ", totalSatang: 100 } }); return { args: { orderNo: g }, done: async () => (await prisma.ticketOrder.count({ where: { tenantId: tid, orderNo: g, status: "PAID" } })) === 1 }; } },
      { kind: "school_mark_paid", pin: ["enrollmentId"], make: async () => { const g = tag(); await enrollment(S.id, g); return { args: { studentPhone: `08${g}` }, done: async () => (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: g, status: "PAID" } })) === 1 }; } },
      { kind: "school_enroll", pin: ["classId"], make: async () => { const g = tag(); return { args: { courseName: "ว่ายน้ำ", studentName: g, studentPhone: `08${g}`, unitName: S.name }, done: async () => (await prisma.schoolEnrollment.count({ where: { tenantId: tid, studentName: g } })) === 1 }; } },
      { kind: "restaurant_close_bill", pin: ["unitId", "tableId", "sessionId"], make: async () => { const g = tag(); await openTable(RA.id, g); return { args: { tableName: g, unitName: RA.name }, done: async () => (await prisma.tableSession.count({ where: { tenantId: tid, status: "CLOSED", table: { name: g } } })) === 1 }; } },
      { kind: "pos_create_sale", pin: ["unitId"], make: async () => { const g = tag(); return { args: { lines: [{ name: g, qty: 1, unitPriceSatang: 1000 }], payType: "CASH", unitName: SA.name }, done: async () => (await prisma.posSale.count({ where: { tenantId: tid, lines: { some: { name: g } } } })) === 1 }; } },
      { kind: "point_adjust", pin: ["customerId"], make: async () => { const d = 1000 + (day += 1); return { args: { delta: d, memberCode: "AL-1" }, done: async () => (await gave(alice.id, d)) === 1 }; } },
      { kind: "reward_redeem", pin: ["customerId", "rewardId"], make: async () => { const n = await redeemed(alice.id); return { args: { rewardName: "แก้วน้ำ", memberCode: "AL-1" }, done: async () => (await redeemed(alice.id)) === n + 1 }; } },
    ];
    for (const [i, x] of FX.entries()) {
      const a = await x.make();
      const old = await confirmOld("u-owner", OWNER, x.kind, a.args);
      const untouched = !(await a.done());
      chk(`AIGAP2-13.1${i}`, `${x.kind}: ใบเก่าที่ไม่มี pin (แม้เจ้าของกด และตรงแถวเดียว) = ไม่ทำอะไร ให้สั่งใหม่ ใบยังรอ`, !old.ok && old.status === "PENDING" && STALE.test(old.note) && untouched, old);
      const b = await x.make();
      const y = await via(x.kind, b.args);
      const p = y.pid ? await payloadOf(y.pid) : {};
      chk(`AIGAP2-13.0${i}`, `[คุม] ${x.kind}: เสนอผ่านเครื่องมือ = มี pin ครบ กดแล้วสำเร็จ`, y.r?.ok === true && (await b.done()) && x.pin.every((k) => typeof p[k] === "string" && p[k] !== ""), [y, p], x.kind.startsWith("po") || x.kind === "reward_redeem" ? "MAJOR" : "CRITICAL");
    }
    const dup = tag();
    await shopOrder(SA.id, dup, true);
    await shopOrder(SB.id, dup, true);
    const mgrFar = await confirmOld("u-x", { role: "MANAGER", unitAccess: [SB.id], permissions: {} }, "shop_refund_order", { orderCode: dup });
    chk("AIGAP2-13.19", "ใบเก่าคืนเงิน รหัสซ้ำสองสาขา ผู้จัดการที่เข้าได้สาขาเดียวกด = ไม่คืนเงินสาขาใด ใบยังรอ", !mgrFar.ok && mgrFar.status === "PENDING" && (await prisma.shopOrder.count({ where: { tenantId: tid, code: dup, status: "PAID" } })) === 2, mgrFar);

    // เครื่องมือเดี่ยวใส่ pin เสมอ แม้ร้านสาขาเดียวและไม่ระบุสาขา · ร้านไม่มีสาขา = ไม่มีใบที่กดไม่ได้ตลอดไป
    {
      const t5 = await prisma.tenant.create({ data: { name: "QC AIGAP2 e", slug: `qc-aigap2e-${stamp}` } });
      tids.push(t5.id);
      const a5 = actorMod.aiMemberActor(t5.id, "u-owner", OWNER);
      const ask5 = async (name: string, args: J) => {
        const cv = (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: t5.id, actor: a5 }), tenantId: t5.id, title: "x" } })).id;
        const text = await tools.runTool({ tenantId: t5.id, actor: a5, conversationId: cv }, name, args);
        const row = await prisma.aiProposal.findFirst({ where: { conversationId: cv }, select: { payload: true } });
        return { text, p: (row?.payload ?? null) as J | null };
      };
      const none = await ask5("restaurant_close_bill", { tableName: "A1" });
      chk("AIGAP2-13.29", "restaurant_close_bill: ร้านไม่มีร้านอาหาร = บอกตั้งแต่ตอนเสนอ ไม่สร้างใบที่กดไม่ผ่านตลอดไป", none.p === null && typeof parse(none.text).error === "string", none);
      const u5: Record<string, string> = {};
      for (const ty of ["RESTAURANT", "SCHOOL", "SHOP", "TICKET"] as UT[]) u5[ty] = (await prisma.businessUnit.create({ data: { tenantId: t5.id, type: ty, name: `เดียว ${ty}`, slug: `ag2e-${ty.toLowerCase()}-${stamp}` } })).id;
      const c5 = await prisma.schoolCourse.create({ data: { tenantId: t5.id, unitId: u5.SCHOOL!, name: "ว่ายน้ำ", priceSatang: 100 } });
      const k5 = await prisma.schoolClass.create({ data: { tenantId: t5.id, unitId: u5.SCHOOL!, courseId: c5.id, name: "เช้า" } });
      await prisma.schoolEnrollment.create({ data: { tenantId: t5.id, unitId: u5.SCHOOL!, classId: k5.id, studentName: "น้อง", studentPhone: "0811", priceSatang: 100 } });
      const e5 = await prisma.ticketEvent.create({ data: { tenantId: t5.id, unitId: u5.TICKET!, name: "งาน", startAt: new Date(Date.now() + 86_400_000) } });
      await prisma.ticketOrder.create({ data: { tenantId: t5.id, unitId: u5.TICKET!, eventId: e5.id, orderNo: "TO-1", buyerName: "ก", totalSatang: 100 } });
      const pr5 = await shopSvc.createProduct!({ tenantId: t5.id, unitId: u5.SHOP! }, { name: "เสื้อ", priceSatang: 100 });
      const so5 = await shopSvc.createOrder!({ tenantId: t5.id, unitId: u5.SHOP! }, { customerName: "ก", customerPhone: "1", lines: [{ productId: String(pr5.id), qty: 1 }] });
      const code5 = (await prisma.shopOrder.findUniqueOrThrow({ where: { id: String(so5.id) }, select: { code: true } })).code;
      await menu.ensureDefaultStations!(t5.id, u5.RESTAURANT!);
      const st5 = (await menu.listStations!(t5.id, u5.RESTAURANT!)) as unknown as { id: string }[];
      const ct5 = await menu.createCategory!(t5.id, u5.RESTAURANT!, { name: "จานเดียว" });
      const mi5 = await menu.createItem!(t5.id, u5.RESTAURANT!, { categoryId: ct5.id, stationId: st5[0]!.id, name: "ข้าว", basePrice: 5000 });
      const tb5 = await rtable.createTable!(t5.id, u5.RESTAURANT!, { zoneId: (await rtable.createZone!(t5.id, u5.RESTAURANT!, "ในร้าน")).id, name: "A1", seats: 2 });
      const ss5 = await rtable.openSession!(t5.id, u5.RESTAURANT!, tb5.id, { guestCount: 1 });
      await rorder.createOrder!({ tenantId: t5.id, unitId: u5.RESTAURANT!, type: "DINE_IN", sessionId: ss5.id, cart: [{ menuItemId: mi5.id, qty: 1, choiceIds: [] }], placedByUserId: "qc" });
      const got = {
        restaurant_close_bill: (await ask5("restaurant_close_bill", { tableName: "A1" })).p?.unitId === u5.RESTAURANT,
        school_enroll: (await ask5("school_enroll", { courseName: "ว่ายน้ำ", studentName: "ก", studentPhone: "1" })).p?.classId === k5.id,
        school_mark_paid: typeof (await ask5("school_mark_paid", { studentPhone: "0811" })).p?.enrollmentId === "string",
        ticket_mark_paid: typeof (await ask5("ticket_mark_paid", { orderNo: "TO-1" })).p?.orderId === "string",
        shop_confirm_order: (await ask5("shop_confirm_order", { orderCode: code5 })).p?.unitId === u5.SHOP,
        shop_refund_order: (await ask5("shop_refund_order", { orderCode: code5 })).p?.unitId === u5.SHOP,
      };
      chk("AIGAP2-13.20", "[คุม] ร้านสาขาเดียว ไม่ระบุสาขา: เครื่องมือเดี่ยวทุกตัวของกลุ่มนี้ใส่ pin", Object.values(got).every(Boolean), got);
    }
    // แผนเก่า
    const planOld = async (steps: { kind: string; payload: J }[]) => {
      const p = await plans.createPlan({ tenantId: tid }, { conversationId: await convOf(own), title: "แผนเก่า", steps: steps.map((x) => ({ summary: "x", ...x })) });
      const x = await plans.executePlan(OWNER, { tenantId: tid }, p.id, { userId: "u-owner", confirm2x: true });
      return { ok: x.ok, done: x.doneCount, notes: `${x.note ?? ""} ${x.results.map((y) => y.note).join(" | ")}`, status: (await prisma.aiPlan.findUniqueOrThrow({ where: { id: p.id }, select: { status: true } })).status };
    };
    const olds = [];
    for (const x of FX) {
      const a = await x.make();
      const n = tag();
      const w = await planOld([{ kind: "clinic_create_patient", payload: { name: n, phone: "1", unitName: near.CLINIC!.name } }, { kind: x.kind, payload: { ...a.args, unitId: SA.id, orderId: "x", enrollmentId: "x", customerId: alice.id } }]);
      olds.push({ kind: x.kind, good: !w.ok && w.done === 0 && w.status === "PENDING" && STALE.test(w.notes) && !(await a.done()) && (await prisma.patientRecord.count({ where: { tenantId: tid, name: n } })) === 0, w });
    }
    chk("AIGAP2-13.21", "แผนเก่าที่มีขั้นของกลุ่มนี้และเซิร์ฟเวอร์ไม่ได้ตรึง (แม้ AI ใส่รหัสมาเอง) = ไม่เริ่มสักขั้น แผนยังรอ ทั้ง 9 งาน", olds.every((x) => x.good), olds.filter((x) => !x.good));

    // ── B ปิดเบอร์ ──
    const cards: string[] = [];
    for (const nm2 of ["คุณซื้อ 0812\n345\n678", "คุณซื้อ 081\u200b2345678", "คุณซื้อ 0812\u200b\n345\u2060678", "คุณซื้อ 0812\n\n345678"]) {
      const g = tag();
      await shopOrder(SA.id, g, false);
      await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: g }, data: { customerName: nm2 } });
      cards.push((await offer(own, "shop_confirm_order", { orderCode: g })).card);
    }
    chk("AIGAP2-13.31", "ชื่อผู้ซื้อที่มีเบอร์คั่นด้วยขึ้นบรรทัด/อักขระล่องหน/ทั้งสองอย่าง = เบอร์ถูกปิดทุกแบบ", cards.every((c) => c.includes("คุณซื้อ") && !/0812|2345|345 ?6/.test(c)), cards);
    await mkMember("PH-1", "พ้องเบอร์ก 0812\n345\n678");
    await mkMember("PH-2", "พ้องเบอร์ข 081\u200b2345678");
    const amb = await direct(OWNER, "point_adjust", { delta: 1, customerName: "พ้องเบอร์" });
    chk("AIGAP2-13.32", "ข้อความกำกวมตอนลงมือ: เบอร์ในชื่อที่คั่นด้วยขึ้นบรรทัด/อักขระล่องหนถูกปิด", !amb.ok && amb.note.includes("PH-1") && amb.note.includes("PH-2") && !/0812|2345|345 ?6/.test(amb.note), amb);

    // ── C แถวเดิมถูกจ่ายแล้ว มีแถวใหม่หน้าตาเหมือนกัน ──
    const buyer = `คุณ${tag()}`;
    const tk = (satang: number) => prisma.ticketOrder.create({ data: { tenantId: tid, unitId: TA.id, eventId: evs[TA.id]!, orderNo: tag(), buyerName: buyer, totalSatang: satang } });
    const t1 = await tk(60100);
    let c = await offer(own, "ticket_mark_paid", { buyerName: buyer });
    await prisma.ticketOrder.update({ where: { id: t1.id }, data: { status: "PAID" } });
    const t2 = await tk(60200);
    let r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-13.41", "ตั๋ว: เสนอด้วยชื่อผู้ซื้อ → ใบเดิมจ่ายแล้ว → มีใบใหม่ชื่อเดียวกัน → กดการ์ดเดิม = ไม่รับเงินใบใหม่ ใบยังรอ", c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await prisma.ticketOrder.findUniqueOrThrow({ where: { id: t2.id } })).status === "PENDING" && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 60200 } })) === 0, [c, r]);
    const kid = `น้อง${tag()}`;
    const en = (satang: number) => prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: cls[S.id]!, studentName: kid, studentPhone: "1", priceSatang: satang } });
    const n1 = await en(60300);
    c = await offer(own, "school_mark_paid", { studentName: kid });
    await prisma.schoolEnrollment.update({ where: { id: n1.id }, data: { status: "PAID" } });
    const n2 = await en(60400);
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-13.42", "ค่าเรียน: เสนอด้วยชื่อ → รายการเดิมจ่ายแล้ว → สมัครใหม่คอร์สเดิม → กดการ์ดเดิม = ไม่รับเงินรายการใหม่", c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await prisma.schoolEnrollment.findUniqueOrThrow({ where: { id: n2.id } })).status === "ENROLLED" && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 60400 } })) === 0, [c, r]);
    const cd = tag();
    await shopOrder(SA.id, cd, false);
    c = await offer(own, "shop_confirm_order", { orderCode: cd });
    await prisma.shopOrder.updateMany({ where: { tenantId: tid, code: cd }, data: { code: `${cd}-old`, status: "CANCELLED" } });
    await shopOrder(SB.id, cd, false);
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-13.43", "ออเดอร์: ใบเดิมหายไป แล้วรหัสเดียวกันเกิดที่อีกสาขา → กดการ์ดเดิม = ไม่รับเงินของอีกสาขา", c.pid !== "" && r?.ok === false && r.status === "PENDING" && (await prisma.shopOrder.count({ where: { tenantId: tid, code: cd, status: "PENDING_PAYMENT" } })) === 1, [c, r]);

    // ── E รางวัล ──
    const mkReward = (name: string, pointsCost: number) => prisma.reward.create({ data: { tenantId: tid, systemId: reward0.systemId, name, pointsCost } });
    const umb = await mkReward("ร่มเล็ก", 2);
    await mkReward("ร่มใหญ่", 9);
    const small2 = await mkReward("ร่มเล็กพิเศษ", 8);
    const n0 = await redeemed();
    const rx = await via("reward_redeem", { rewardName: "ร่ม", memberCode: "AL-1" });
    chk("AIGAP2-13.51", "แลกรางวัล: ชื่อตรงบางส่วนหลายรางวัล = ถามกลับพร้อมชื่อ ไม่สร้างใบ ไม่แลก", rx.err && rx.pid === "" && rx.text.includes("ร่มเล็ก") && rx.text.includes("ร่มใหญ่") && (await redeemed()) === n0, rx);
    const ry = await via("reward_redeem", { rewardName: "ร่มเล็ก", memberCode: "AL-1" });
    chk("AIGAP2-13.52", "แลกรางวัล: ชื่อตรงตัวชนะ · การ์ดบอกรางวัลจริง แต้มที่ใช้ รหัสและชื่อสมาชิก", ry.r?.ok === true && ["ร่มเล็ก", "2", "AL-1", "อลิซ"].every((x) => ry.card.includes(x)) && (await prisma.rewardRedemption.count({ where: { tenantId: tid, rewardId: umb.id, customerId: alice.id } })) === 1, ry);
    c = await offer(own, "reward_redeem", { rewardName: "ร่มเล็กพิ", memberCode: "AL-1" });
    await prisma.reward.update({ where: { id: small2.id }, data: { pointsCost: 50 } });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const c2 = await offer(own, "reward_redeem", { rewardName: "ร่มเล็กพิ", memberCode: "AL-1" });
    await prisma.reward.update({ where: { id: small2.id }, data: { active: false } });
    const r2 = c2.pid ? await press("u-owner", OWNER, c2.pid) : null;
    chk("AIGAP2-13.53", "แลกรางวัล: แต้มที่ใช้เปลี่ยน หรือรางวัลถูกปิดหลังเสนอ = ไม่แลก ไม่ไหลไปรางวัลชื่อคล้าย", c.pid !== "" && c2.pid !== "" && r?.ok === false && r2?.ok === false && [r, r2].every((x) => /สั่งใหม่/.test(x!.note)) && (await redeemed()) === n0 + 1, [r, r2]);

    // ── D ร้านสมาชิกเกิน 200 ──
    const oldOne = await mkMember("OLD-1", "คุณพ้องชื่อ", { phone: "0866000001", createdAt: new Date(Date.now() - 86_400_000) });
    const solo = await mkMember("OLD-2", "คุณเก่าคนเดียว", { phone: "0866000002", createdAt: new Date(Date.now() - 86_400_000) });
    await prisma.customer.createMany({ data: Array.from({ length: 210 }, (_, i) => ({ tenantId: tid, memberSystemId: memSys, memberCode: `F-${i}`, name: `คนอื่น${i}` })) });
    const newOne = await mkMember("NEW-1", "คุณพ้องชื่อ");
    const d1 = await via("point_adjust", { delta: 13, customerName: "คุณพ้องชื่อ" });
    chk("AIGAP2-13.61", "ปรับแต้ม: ร้านเกิน 200 คน ชื่อซ้ำกับคนเก่า = ถามกลับพร้อมรหัสทั้งสองคน ไม่สร้างใบ แต้มไม่ลงใคร", d1.err && d1.pid === "" && d1.text.includes("OLD-1") && d1.text.includes("NEW-1") && (await gave(newOne.id, 13)) + (await gave(oldOne.id, 13)) === 0, d1);
    const d2 = await via("point_adjust", { delta: 14, memberCode: "old-1" });
    chk("AIGAP2-13.62", "ปรับแต้ม: รหัสถูกของคนที่เก่ากว่า 200 คนล่าสุด = ลงคนนั้น · การ์ดบอกชื่อคู่รหัส", d2.r?.ok === true && (await gave(oldOne.id, 14)) === 1 && d2.card.includes("OLD-1") && d2.card.includes("คุณพ้องชื่อ"), d2);
    c = await offer(own, "point_adjust", { delta: 15, customerName: "คุณเก่าคนเดียว", reason: "ชดเชย · รหัสสมาชิก: ปลอม" });
    const twin = await mkMember("NEW-2", "คุณเก่าคนเดียว");
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-13.63", "ปรับแต้ม: เสนอด้วยชื่อ แล้วมีคนชื่อเดียวกันเกิดก่อนกด = ลงคนที่การ์ดบอก · รหัสจริงมาก่อนข้อความของ AI", r?.ok === true && (await gave(solo.id, 15)) === 1 && (await gave(twin.id, 15)) === 0 && c.card.indexOf("OLD-2") > 0 && c.card.indexOf("OLD-2") < c.card.indexOf("ปลอม"), [c, r]);
    const d4 = [await via("point_adjust", { delta: 16, customerPhone: "%" }), await via("point_adjust", { delta: 16, memberCode: "OLD_1" }), await via("reward_redeem", { rewardName: "แก้วน้ำ", customerName: "คุณพ้องชื่อ" })];
    chk("AIGAP2-13.64", "อักขระพิเศษของการค้น (% _) = ไม่พบ · แลกรางวัลชื่อซ้ำ = ถามกลับ", d4.every((x) => x.err && x.pid === ""), d4);
    const both = await offer(own, "point_adjust", { delta: 17, memberCode: "OLD-1", customerName: "คุณเก่าคนเดียว" });
    chk("AIGAP2-13.65", "ส่งทั้งรหัสและชื่อของคนละคน = การ์ดแสดงชื่อจริงของรหัสนั้น", both.card.includes("OLD-1") && both.card.includes("คุณพ้องชื่อ") && !both.card.includes("คุณเก่าคนเดียว"), both);
    const blind = await offer(who("u-pt", { role: "STAFF", unitAccess: ids(near), permissions: { "point.adjust.create": true } }), "point_adjust", { delta: 18, memberCode: "OLD-1" });
    chk("AIGAP2-13.66", "ปรับแต้ม: ผู้เสนอที่ดูสมาชิกไม่ได้ = ไม่พบ ไม่บอกชื่อ ไม่สร้างใบ", blind.err && blind.pid === "" && !blind.text.includes("คุณพ้องชื่อ"), blind);
    const gone = await offer(own, "point_adjust", { delta: 19, memberCode: "NEW-2" });
    await prisma.customer.delete({ where: { id: twin.id } });
    r = gone.pid ? await press("u-owner", OWNER, gone.pid) : null;
    chk("AIGAP2-13.67", "ปรับแต้ม: สมาชิกที่ตรึงถูกลบ = ไม่ไหลไปคนชื่อเดียวกัน", gone.pid !== "" && r?.ok === false && (await gave(solo.id, 19)) === 0, r);
  }


  // ═════════════════════════ 14) รอบ 8 ข้อ F ═════════════════════════
  console.log("── AIGAP2-14: ปรับแต้มผ่านเพดาน/สายอนุมัติเดียวกับหน้าเว็บ ──");
  {
    const facade = await import("@/lib/modules/point");
    const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
    const mem = await prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: "CAP-1", name: "คุณเพดาน" } });
    await prisma.pointSettings.upsert({ where: { tenantId: tid }, create: { tenantId: tid, adjustApprovalOver: 100 }, update: { adjustApprovalOver: 100 } });
    const got = (delta: number) => prisma.pointLedger.findMany({ where: { tenantId: tid, customerId: mem.id, delta }, select: { reason: true } });
    const reqs = (delta: number) => prisma.pointAdjustRequest.findMany({ where: { tenantId: tid, customerId: mem.id, delta } });
    const STAFF_PT: M = { role: "STAFF", unitAccess: ["*"], permissions: { "point.adjust.create": true, "member.customer.read": true } };
    const go = async (uid: string, m: M, delta: number, more: J = {}) => { const o = await offer(who(uid, m), "point_adjust", { delta, memberCode: "CAP-1", reason: "ชดเชยลูกค้า", ...more }); return { ...o, r: o.pid ? await press(uid, m, o.pid) : null }; };
    const done = (x: { r: Res | null }) => x.r?.ok === true && x.r.note.includes("เรียบร้อยแล้ว") && !x.r.note.includes("สายอนุมัติ");

    let x = await go("u-s", STAFF_PT, 100);
    chk("AIGAP2-14.01", "[คุม] พนักงานปรับแต้มไม่เกินเพดาน = ปรับทันที เหตุผลลงสมุดแต้ม", done(x) && (await got(100)).length === 1 && (await got(100))[0]!.reason === "ชดเชยลูกค้า", x);
    x = await go("u-owner", OWNER, 501);
    chk("AIGAP2-14.02", "[คุม] เจ้าของเกินเพดาน = ปรับทันที (กติกาหน้าเว็บ)", done(x) && (await got(501)).length === 1, x);
    x = await go("u-m", MGR_ALL, 502);
    chk("AIGAP2-14.03", "[คุม] ผู้จัดการเกินเพดาน แต่ร้านไม่ได้ตั้งสายอนุมัติ = ปรับทันที (กติกาหน้าเว็บ)", done(x) && (await got(502)).length === 1, x);
    await (await import("@/lib/modules/approval/service")).createPolicy({ tenantId: tid }, { name: "ปรับแต้ม", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] });
    x = await go("u-m", MGR_ALL, 503);
    const again = x.pid ? await press("u-m", MGR_ALL, x.pid) : null;
    const rq = await reqs(503);
    chk("AIGAP2-14.11", "ผู้จัดการเกินเพดาน = ส่งเข้าสายอนุมัติ แต้มไม่ขยับ · ข้อความบอกว่ายังไม่ได้ปรับ ไม่บอกว่าเรียบร้อย · ผู้ขอ = คนกด · กดซ้ำไม่เกิดคำขอซ้ำ", x.r?.ok === true && x.r.note.includes("สายอนุมัติ") && x.r.note.includes("ยังไม่ได้ปรับแต้ม") && !x.r.note.includes("เรียบร้อย") && x.r.status === "EXECUTED" && again?.ok === false && (await got(503)).length === 0 && rq.length === 1 && rq[0]!.actorUserId === "u-m" && (await prisma.approvalRequest.count({ where: { tenantId: tid, entityType: "member.point.adjust" } })) === 1, [x, again, rq]);
    const log = x.pid ? await prisma.aiActionLog.findFirst({ where: { tenantId: tid, proposalId: x.pid }, select: { summary: true } }) : null;
    chk("AIGAP2-14.12", "บันทึกการกระทำของใบที่เข้าสายอนุมัติบอกว่าเป็นการส่งขออนุมัติ", !!log && log.summary.includes("ขออนุมัติ"), log);
    if (rq[0]) for (let i = 0; i < 2; i++) await facade.applyPointAdjustApproved({ approvalRequestId: rq[0].approvalRequestId!, tenantId: tid, approved: true });
    chk("AIGAP2-14.13", "ผู้อนุมัติอนุมัติ (ยิงซ้ำสองครั้ง) = แต้มเข้าครั้งเดียว", (await got(503)).length === 1, await got(503));
    x = await go("u-s", STAFF_PT, 504);
    chk("AIGAP2-14.14", "พนักงานเกินเพดาน = ไม่ปรับ ไม่เกิดคำขอ ใบคงรอให้ผู้จัดการ/เจ้าของกด", x.pid !== "" && x.r?.ok === false && x.r.status === "PENDING" && /ผู้จัดการ|เจ้าของ/.test(x.r.note) && (await got(504)).length === 0 && (await reqs(504)).length === 0, x);
    const c = await offer(who("u-owner", OWNER), "point_adjust", { delta: 505, memberCode: "CAP-1" });
    const noKey = await confirmOld("u-nk", { role: "STAFF", unitAccess: ["*"], permissions: { "member.customer.read": true } }, "point_adjust", { delta: 5, customerId: mem.id, memberCode: "CAP-1" });
    chk("AIGAP2-14.04", "[คุม] คนกดที่ไม่มีสิทธิ์ปรับแต้ม = ปฏิเสธ ใบยังรอ", !noKey.ok && noKey.status === "PENDING" && noKey.note.includes("สิทธิ์") && (await got(5)).length === 0, noKey);
    const noRead = await confirmOld("u-nr", { role: "STAFF", unitAccess: ["*"], permissions: { "point.adjust.create": true } }, "point_adjust", { delta: 6, customerId: mem.id, memberCode: "CAP-1" });
    chk("AIGAP2-14.15", "คนกดที่เข้าระบบสมาชิกไม่ได้ = ปฏิเสธเหมือนหน้าเว็บ ใบยังรอ", !noRead.ok && noRead.status === "PENDING" && (await got(6)).length === 0, noRead);
    const r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const why = (await got(505))[0]?.reason ?? "";
    chk("AIGAP2-14.16", "ไม่ระบุเหตุผล = การ์ดบอกว่าไม่ได้ระบุ และสมุดแต้มบันทึกข้อความเดียวกับการ์ด", r?.ok === true && why.includes("ไม่ได้ระบุเหตุผล") && c.card.includes(`เหตุผล: ${why}`), [c.card, why]);
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const cv = await sharedRoom();
      const n = tag();
      await run(who("u-m", MGR_ALL), "propose_plan", { title: "แผน", steps: [{ kind: "point_adjust", summary: "x", payload: { delta: 506, memberCode: "CAP-1", reason: "แผน" } }, { kind: "clinic_create_patient", summary: "x", payload: { name: n, phone: "1", unitName: near.CLINIC!.name } }] }, cv);
      const pl = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true } });
      const w = pl ? await plans.executePlan(MGR_ALL, { tenantId: tid }, pl.id, { userId: "u-m" }) : null;
      chk("AIGAP2-14.17", "แผน: ขั้นปรับแต้มเกินเพดาน = เข้าสายอนุมัติ ข้อความของขั้นบอกว่ายังไม่ได้ปรับ", w?.ok === true && w.results[0]!.note.includes("ยังไม่ได้ปรับแต้ม") && (await got(506)).length === 0 && (await reqs(506)).length === 1, w);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 15) รอบ 9 ═════════════════════════
  console.log("── AIGAP2-15: รอบ 9 ──");
  {
    const own = who("u-owner", OWNER);
    const S = near.SCHOOL!, SA = near.SHOP!;
    const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
    const mk9 = (code: string, name: string, more: J = {}) => prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: code, name, ...more } });
    const merge = (from: string, into: string) => prisma.customer.update({ where: { id: from }, data: { status: "MERGED", mergedIntoId: into } });
    const gave = (customerId: string, delta?: number) => prisma.pointLedger.count({ where: { tenantId: tid, customerId, ...(delta === undefined ? {} : { delta }) } });
    const redeemed = (customerId: string) => prisma.rewardRedemption.count({ where: { tenantId: tid, customerId } });
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };
    const payloadOf = async (pid: string) => (await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { payload: true } })).payload as J;

    // ── G1 สมาชิกที่ถูกรวม/ปิดบัญชี ──
    const keep = await mk9("KEEP-1", "คุณรวมร่าง"), gone = await mk9("GONE-1", "คุณรวมเก่า", { phone: "0855000001" });
    await via("point_adjust", { delta: 30, memberCode: "GONE-1" });
    let c = await offer(own, "point_adjust", { delta: 31, memberCode: "GONE-1" });
    let c2 = await offer(own, "reward_redeem", { rewardName: "แก้วน้ำ", memberCode: "GONE-1" });
    await merge(gone.id, keep.id);
    let r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    let r2 = c2.pid ? await press("u-owner", OWNER, c2.pid) : null;
    chk("AIGAP2-15.11", "เสนอ → ร้านรวมสมาชิกเข้ากับอีกคน → กดการ์ดเดิม = ไม่ทำ บอกว่าถูกรวมแล้วให้สั่งใหม่ · ไม่ลงทั้งบัญชีที่ปิดและคนที่รับรวม (แต้มและรางวัล)", c.pid !== "" && c2.pid !== "" && [r, r2].every((x) => x?.ok === false && /ถูกรวม.*สั่งใหม่/.test(x.note)) && (await gave(gone.id, 31)) + (await gave(keep.id)) + (await redeemed(gone.id)) + (await redeemed(keep.id)) === 0, [r, r2]);
    const byOld = [await via("point_adjust", { delta: 32, customerPhone: "0855000001" }), await via("point_adjust", { delta: 32, memberCode: "GONE-1" }), await via("reward_redeem", { rewardName: "แก้วน้ำ", memberCode: "GONE-1" })];
    chk("AIGAP2-15.12", "สั่งด้วยเบอร์/รหัสของบัญชีที่ถูกรวมแล้ว = ไม่พบ ไม่สร้างใบ แต้มไม่ลงบัญชีที่ปิด", byOld.every((x) => x.err && x.pid === "" && x.text.includes("ไม่พบสมาชิก")) && (await gave(gone.id, 32)) === 0, byOld);
    const live = await mk9("LIVE-1", "คุณซ้ำรวม"), dead = await mk9("DEAD-1", "คุณซ้ำรวม");
    await merge(dead.id, live.id);
    const one = await via("point_adjust", { delta: 33, customerName: "คุณซ้ำรวม" });
    chk("AIGAP2-15.13", "ชื่อตรงทั้งคนที่ใช้อยู่และบัญชีที่ถูกรวมแล้ว = ได้คนที่ใช้อยู่คนเดียว ไม่ถามกลับ", one.r?.ok === true && one.card.includes("LIVE-1") && (await gave(live.id, 33)) === 1 && (await gave(dead.id)) === 0, one);
    const shut = await mk9("SHUT-1", "คุณปิดบัญชี");
    c = await offer(own, "point_adjust", { delta: 34, memberCode: "SHUT-1" });
    await prisma.customer.update({ where: { id: shut.id }, data: { status: "CLOSED" } });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const shut2 = await via("point_adjust", { delta: 34, memberCode: "SHUT-1" });
    chk("AIGAP2-15.14", "สมาชิกที่ปิดบัญชี (ลบข้อมูล) แล้ว = กดการ์ดเดิมไม่ทำ · เสนอใหม่ไม่พบ", c.pid !== "" && r?.ok === false && /ปิด.*สั่งใหม่/.test(r.note) && shut2.err && (await gave(shut.id)) === 0, [r, shut2]);
    const held = await mk9("HOLD-1", "คุณพักใช้", { status: "SUSPENDED" });
    const h = await via("point_adjust", { delta: 35, memberCode: "HOLD-1" });
    chk("AIGAP2-15.01", "[คุม] สมาชิกที่พักใช้งาน = ปรับแต้มได้เหมือนหน้าเว็บ", h.r?.ok === true && (await gave(held.id, 35)) === 1, h);

    // ── G2 ชื่อคนที่ออกไป ──
    const RAW = "081\u200b2345678", BRK = "0812\n345\n678";
    const leak = (s: string) => /0812|2345678|345 ?678/.test(s.replace(/[\u200b\n ]/g, "")) || /2345678/.test(s);
    const px = await mk9("PII-1", `คุณเอ ${RAW}`), py = await mk9("PII-2", `คุณบี ${BRK}`);
    const outs: string[] = [];
    for (const code of ["PII-1", "PII-2"]) {
      const a = await via("point_adjust", { delta: 40, memberCode: code });
      const b = await via("reward_redeem", { rewardName: "แก้วน้ำ", memberCode: code });
      outs.push(a.card, a.r?.note ?? "", b.card, b.r?.note ?? "");
    }
    chk("AIGAP2-15.21", "ปรับแต้ม/แลกรางวัล: เบอร์ในชื่อ (อักขระล่องหน/ขึ้นบรรทัด) ถูกปิดทั้งบนการ์ดและข้อความผล", outs.length === 8 && outs.every((x) => /คุณ(เอ|บี)/.test(x) && !leak(x)) && (await gave(px.id, 40)) + (await gave(py.id, 40)) === 2, outs);
    const sale = await via("pos_create_sale", { lines: [{ name: tag(), qty: 1, unitPriceSatang: 1000 }], payType: "CASH", unitName: SA.name, memberId: px.id });
    chk("AIGAP2-15.22", "เปิดบิลผูกสมาชิก: เบอร์ในชื่อถูกปิดทั้งบนการ์ดและข้อความผล", sale.r?.ok === true && [sale.card, sale.r.note].every((x) => x.includes("คุณเอ") && !leak(x)), sale);
    const ap = await appt(near.BOOKING!.id, "CANCELLED");
    await prisma.appointment.update({ where: { id: ap }, data: { customerName: `คุณซี ${RAW}` } });
    const dep = await offer(own, "refund_booking_deposit", { appointmentId: ap });
    chk("AIGAP2-15.23", "คืนมัดจำ: เบอร์ในชื่อลูกค้าถูกปิดบนการ์ด", dep.card.includes("คุณซี") && !leak(dep.card), dep);
    const chatSys = String(((await sys.createSystem(tid, "CHAT", "แชท")) as { id: string }).id);
    const cn = await prisma.chatChannelConnection.create({ data: { tenantId: tid, systemId: chatSys, type: "WEBCHAT", displayName: "เว็บ", externalAccountId: `ag2-${stamp}`, credentials: {} } });
    const ct = await prisma.chatContact.create({ data: { tenantId: tid, systemId: chatSys, channel: "WEBCHAT", channelConnectionId: cn.id, externalUserId: `ag2-${stamp}`, displayName: `คุณดี ${RAW}`, customerId: px.id } });
    const chatOne = await prisma.chatConversation.create({ data: { tenantId: tid, systemId: chatSys, channelConnectionId: cn.id, contactId: ct.id, channel: "WEBCHAT", status: "OPEN" } });
    await (await import("@/lib/ai/secretary/access")).setAccessAsPlatform(tid, "chat", "DRAFT", "qc");
    access = await getAccess(tid);
    const msg = await via("send_customer_message", { conversationId: chatOne.id, body: "สวัสดีครับ" });
    chk("AIGAP2-15.24", "ส่งข้อความถึงลูกค้า: เบอร์ในชื่อถูกปิดบนการ์ดและข้อความผล", msg.card.includes("คุณดี") && !leak(msg.card) && msg.r?.ok === true && msg.r.note.includes("คุณดี") && !leak(msg.r.note), msg);
    const kid = tag();
    const paid: string[] = [];
    await prisma.schoolEnrollment.create({ data: { tenantId: tid, unitId: S.id, classId: cls[S.id]!, studentName: `น้องอี ${RAW}`, studentPhone: kid, priceSatang: 100 } });
    paid.push((await via("school_mark_paid", { studentPhone: kid })).r?.note ?? "");
    for (const [kind, p] of [["clinic_create_patient", { name: `คุณเอฟ ${BRK}`, phone: "1", unitName: near.CLINIC!.name }], ["queue_issue_ticket", { customerName: `คุณจี ${RAW}`, unitName: near.QUEUE!.name }]] as const) paid.push((await direct(OWNER, kind, p as J)).note);
    chk("AIGAP2-15.25", "ข้อความผลของงานอื่นที่มีชื่อคน (ค่าเรียน ผู้ป่วย บัตรคิว): เบอร์ในชื่อถูกปิด", paid.length === 3 && paid.every((x) => /(น้องอี|คุณเอฟ|คุณจี)/.test(x) && !leak(x)), paid);

    // ── G3 G4 เพดานแต้ม (เพดาน 100 + สายอนุมัติ จากข้อ 14) ──
    const cap = await mk9("CAP-2", "คุณหัก");
    await via("point_adjust", { delta: 5000, memberCode: "CAP-2" });
    const reqs = () => prisma.pointAdjustRequest.count({ where: { tenantId: tid, customerId: cap.id } });
    const STAFF_PT: M = { role: "STAFF", unitAccess: ["*"], permissions: { "point.adjust.create": true, "member.customer.read": true, "clinic.patient.create": true } };
    c = await offer(who("u-m", MGR_ALL), "point_adjust", { delta: -200, memberCode: "CAP-2", reason: "หัก" });
    r = c.pid ? await press("u-m", MGR_ALL, c.pid) : null;
    c2 = await offer(who("u-s", STAFF_PT), "point_adjust", { delta: -201, memberCode: "CAP-2", reason: "หัก" });
    r2 = c2.pid ? await press("u-s", STAFF_PT, c2.pid) : null;
    chk("AIGAP2-15.31", "หักแต้มเกินเพดาน: ผู้จัดการ = เข้าสายอนุมัติ แต้มไม่ลด ข้อความบอกให้ดูผลที่หน้าอนุมัติ · พนักงาน = ใบคงรอ", r?.ok === true && r.note.includes("ยังไม่ได้ปรับแต้ม") && /หน้า.*อนุมัติ/.test(r.note.split("ยังไม่ได้ปรับแต้ม")[1] ?? "") && r2?.ok === false && r2.status === "PENDING" && (await reqs()) === 1 && (await gave(cap.id, -200)) + (await gave(cap.id, -201)) === 0, [r, r2]);
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const planBy = async (uid: string, m: M, steps: { kind: string; payload: J }[]) => {
        const cv = await convOf(who(uid, m));
        const text = await run(who(uid, m), "propose_plan", { title: "แผน", steps: steps.map((x) => ({ summary: "x", ...x })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
        const x = row ? await plans.executePlan(m, { tenantId: tid }, row.id, { userId: uid, confirm2x: true }) : null;
        return { text, x, raw: (row?.stepsJson ?? []) as unknown as { payload: J }[], status: row ? (await prisma.aiPlan.findUniqueOrThrow({ where: { id: row.id }, select: { status: true } })).status : "" };
      };
      const n = tag();
      let w = await planBy("u-s", STAFF_PT, [{ kind: "clinic_create_patient", payload: { name: n, phone: "1", unitName: near.CLINIC!.name } }, { kind: "point_adjust", payload: { delta: 300, memberCode: "CAP-2", reason: "x" } }]);
      chk("AIGAP2-15.32", "[คุม] แผนที่พนักงานกดและมีขั้นปรับแต้มเกินเพดาน = ไม่เริ่มสักขั้น แผนยังรอ", w.x?.ok === false && w.x.doneCount === 0 && w.status === "PENDING" && (await prisma.patientRecord.count({ where: { tenantId: tid, name: n } })) === 0 && (await gave(cap.id, 300)) === 0, w);
      const before = await redeemed(cap.id);
      w = await planBy("u-owner", OWNER, [{ kind: "reward_redeem", payload: { rewardName: "แก้วน้ำ", memberCode: "CAP-2" } }]);
      chk("AIGAP2-15.33", "[คุม] แผนแลกรางวัลที่เซิร์ฟเวอร์ตรึงแล้ว = สำเร็จ ลงสมาชิกที่เสนอ", w.x?.ok === true && (await redeemed(cap.id)) === before + 1, w);
      // AI แนบรหัสของคนอื่นมาเอง ผ่านเครื่องมือจริง
      const other = await prisma.reward.create({ data: { tenantId: tid, systemId: (await prisma.reward.findFirstOrThrow({ where: { tenantId: tid, name: "แก้วน้ำ" } })).systemId, name: "ของแพง", pointsCost: 4000 } });
      const fake = { customerId: keep.id, rewardId: other.id, pointsCost: 999 };
      w = await planBy("u-owner", OWNER, [{ kind: "point_adjust", payload: { delta: 41, memberCode: "CAP-2", customerId: keep.id } }, { kind: "reward_redeem", payload: { rewardName: "แก้วน้ำ", memberCode: "CAP-2", ...fake } }]);
      const o1 = await offer(own, "point_adjust", { delta: 42, memberCode: "CAP-2", customerId: keep.id });
      const o2 = await offer(own, "reward_redeem", { rewardName: "แก้วน้ำ", memberCode: "CAP-2", ...fake });
      const ps = [w.raw[0]?.payload, w.raw[1]?.payload, o1.pid ? await payloadOf(o1.pid) : { customerId: cap.id }, o2.pid ? await payloadOf(o2.pid) : { customerId: cap.id }];
      chk("AIGAP2-15.34", "[คุม] AI แนบ customerId/rewardId/pointsCost ของคนอื่น (แผนและใบเดี่ยว) = ไม่มีผล ใบตรึงคนและรางวัลที่เซิร์ฟเวอร์หา", w.x?.ok === true && ps.every((p) => p?.customerId === cap.id && p.rewardId !== other.id && p.pointsCost !== 999) && (await gave(keep.id)) === 0 && (await prisma.rewardRedemption.count({ where: { tenantId: tid, rewardId: other.id } })) === 0 && (await gave(cap.id, 41)) === 1, [w, o1, o2, ps]);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 16) รอบ 10 ═════════════════════════
  console.log("── AIGAP2-16: รอบ 10 ──");
  {
    const own = who("u-owner", OWNER);
    const RA = near.RESTAURANT!, SA = near.SHOP!;
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };
    const openOf = (name: string) => prisma.tableSession.count({ where: { tenantId: tid, unitId: RA.id, status: "OPEN", table: { name } } });
    const tbl = (tableName: string, more: J = {}) => ({ tableName, unitName: RA.name, ...more });
    const more = async (name: string) => {
      const table = await prisma.restaurantTable.findFirstOrThrow({ where: { tenantId: tid, unitId: RA.id, name }, select: { id: true } });
      const s = (await prisma.tableSession.findFirst({ where: { tenantId: tid, tableId: table.id, status: "OPEN" }, select: { id: true } })) ?? { id: String((await rtable.openSession!(tid, RA.id, table.id, { guestCount: 1 })).id) };
      await rorder.createOrder!({ tenantId: tid, unitId: RA.id, type: "DINE_IN", sessionId: s.id, cart: [{ menuItemId: kitchen[RA.id]!.item, qty: 1, choiceIds: [] }], placedByUserId: "qc" });
    };

    // ── H1 โต๊ะ ──
    let t = tag();
    await openTable(RA.id, `${t}10`);
    let x = await via("restaurant_close_bill", tbl(`${t}1`, { payMethod: "TRANSFER" }));
    const at = (s: string) => x.card.indexOf(s);
    chk("AIGAP2-16.11", "ปิดบิลโต๊ะ: พิมพ์ \"A1\" แต่ร้านมีแค่ A10 = การ์ดเขียนชื่อโต๊ะจริง A10 พร้อมยอด (คนกดเห็นก่อน) · ลำดับ ยอด วิธีรับเงิน สาขา โต๊ะ", at("50.00 บาท") > 0 && at("50.00 บาท") < at("โอน") && at("โอน") < at(RA.name) && at(RA.name) < at(`โต๊ะ: ${t}10`) && x.r?.ok === true && (await openOf(`${t}10`)) === 0, x);
    t = tag();
    await openTable(RA.id, `${t}1`);
    await openTable(RA.id, `${t}10`);
    x = await via("restaurant_close_bill", tbl(`${t}1`));
    chk("AIGAP2-16.12", "ปิดบิลโต๊ะ: มีทั้ง A1 และ A10 = ชื่อตรงตัวชนะ ปิดเฉพาะ A1", x.r?.ok === true && (await openOf(`${t}1`)) === 0 && (await openOf(`${t}10`)) === 1, x);
    await openTable(RA.id, `${t}12`);
    x = await via("restaurant_close_bill", tbl(t));
    chk("AIGAP2-16.13", "ปิดบิลโต๊ะ: ชื่อตรงบางส่วนหลายโต๊ะ = ถามกลับตั้งแต่ตอนเสนอ ไม่สร้างใบ", x.err && x.pid === "" && x.text.includes(`${t}10`) && x.text.includes(`${t}12`) && (await openOf(`${t}10`)) === 1, x);
    t = tag();
    await openTable(RA.id, t);
    let c = await offer(own, "restaurant_close_bill", tbl(t));
    const tb = await prisma.restaurantTable.findFirstOrThrow({ where: { tenantId: tid, unitId: RA.id, name: t }, select: { id: true } });
    await prisma.tableSession.updateMany({ where: { tenantId: tid, tableId: tb.id, status: "OPEN" }, data: { status: "CLOSED", closedAt: new Date() } });
    const s2 = await rtable.openSession!(tid, RA.id, tb.id, { guestCount: 1 });
    await more(t);
    let r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-16.14", "ปิดบิลโต๊ะ: รอบเดิมปิดไปแล้ว มีลูกค้าชุดใหม่นั่งโต๊ะเดิม (ยอดเท่ากัน) → กดการ์ดเดิม = ไม่ปิดบิลชุดใหม่ ใบยังรอ ให้สั่งใหม่", c.pid !== "" && r?.ok === false && r.status === "PENDING" && r.note.includes("สั่งใหม่") && (await prisma.tableSession.findUniqueOrThrow({ where: { id: String(s2.id) } })).status === "OPEN", [c, r]);
    if ((await openOf(t)) === 0) await more(t); // โค้ดเก่าปิดชุดใหม่ไปแล้วในข้อก่อน
    c = await offer(own, "restaurant_close_bill", tbl(t));
    await more(t);
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-16.15", "ปิดบิลโต๊ะ: สั่งอาหารเพิ่มหลังเสนอ (ยอดไม่เท่าการ์ด) = ไม่ปิด ใบยังรอ บอกยอดเดิมและยอดใหม่", c.pid !== "" && r?.ok === false && r.status === "PENDING" && r.note.includes("50.00") && r.note.includes("100.00") && (await openOf(t)) === 1, [c, r]);
    c = await offer(own, "restaurant_close_bill", tbl(t));
    await prisma.restaurantTable.update({ where: { id: tb.id }, data: { name: `${t}-ย้าย` } });
    await openTable(RA.id, t);
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    chk("AIGAP2-16.16", "ปิดบิลโต๊ะ: โต๊ะเดิมถูกเปลี่ยนชื่อ แล้วมีโต๊ะใหม่ใช้ชื่อเดิม = ปิดโต๊ะที่เสนอ ไม่ใช่โต๊ะใหม่", r?.ok === true && (await openOf(`${t}-ย้าย`)) === 0 && (await openOf(t)) === 1, [c, r]);
    const idle = tag();
    await rtable.createTable!(tid, RA.id, { zoneId: kitchen[RA.id]!.zone, name: idle, seats: 2 });
    x = await via("restaurant_close_bill", tbl(idle));
    const none = await via("restaurant_close_bill", tbl("ไม่มีโต๊ะนี้"));
    chk("AIGAP2-16.17", "ปิดบิลโต๊ะ: โต๊ะว่าง/โต๊ะที่ไม่มีจริง = บอกตั้งแต่ตอนเสนอ ไม่สร้างใบ", [x, none].every((y) => y.err && y.pid === ""), [x, none]);
    const forged = await prisma.restaurantTable.findFirstOrThrow({ where: { tenantId: tid, unitId: RA.id, name: t }, select: { id: true } });
    const victim = tag();
    await openTable(RA.id, victim);
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      const planBy = async (steps: { kind: string; payload: J }[]) => {
        const cv = await convOf(own);
        const text = await run(own, "propose_plan", { title: "แผน", steps: steps.map((y) => ({ summary: "x", ...y })) }, cv);
        const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true } });
        return { text, id: row?.id ?? "", go: () => plans.executePlan(OWNER, { tenantId: tid }, row!.id, { userId: "u-owner", confirm2x: true }) };
      };
      let pl = await planBy([{ kind: "restaurant_close_bill", payload: tbl(victim, { tableId: forged.id, sessionId: "x", totalSatang: 1 }) }]);
      let w = pl.id ? await pl.go() : null;
      chk("AIGAP2-16.18", "แผนปิดบิลโต๊ะ: AI แนบ tableId/sessionId/ยอดของโต๊ะอื่น = ไม่มีผล ปิดโต๊ะตามชื่อ", w?.ok === true && (await openOf(victim)) === 0 && (await openOf(t)) === 1, [pl.text, w]);
      // แผน: รอบบิลเปลี่ยน = ไม่เริ่มสักขั้น
      const n = tag();
      pl = await planBy([{ kind: "clinic_create_patient", payload: { name: n, phone: "1", unitName: near.CLINIC!.name } }, { kind: "restaurant_close_bill", payload: tbl(t) }]);
      await more(t);
      w = pl.id ? await pl.go() : null;
      chk("AIGAP2-16.19", "แผน: ยอดโต๊ะเปลี่ยนหลังเสนอ = ไม่เริ่มสักขั้น", w?.ok === false && w.doneCount === 0 && (await prisma.patientRecord.count({ where: { tenantId: tid, name: n } })) === 0 && (await openOf(t)) === 1, w);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }

    // ── H2 บิลขายผูกสมาชิกที่ใช้ไม่ได้ ──
    const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
    const mk10 = (code: string, name: string, m0: J = {}) => prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: code, name, ...m0 } });
    const live = await mk10("S-LIVE", "คุณขายจริง", { phone: "0844000001" }), dead = await mk10("S-DEAD", "คุณขายเก่า", { phone: "0844000002" }), shut = await mk10("S-SHUT", "คุณขายปิด", { phone: "0844000003" }), held = await mk10("S-HOLD", "คุณขายพัก", { phone: "0844000004" });
    await prisma.customer.update({ where: { id: dead.id }, data: { status: "MERGED", mergedIntoId: live.id } });
    await prisma.customer.update({ where: { id: shut.id }, data: { status: "CLOSED" } });
    await prisma.customer.update({ where: { id: held.id }, data: { status: "SUSPENDED" } });
    const find = async (q: string) => run(own, "customer_search", { query: q });
    const seen = [await find("0844000001"), await find("0844000002"), await find("S-SHUT"), await find("S-HOLD")];
    chk("AIGAP2-16.21", "customer_search: ไม่คืนบัญชีที่ถูกรวม/ปิดแล้ว · คนที่ใช้อยู่และที่พักใช้ยังค้นเจอ", seen[0]!.includes(live.id) && !seen[1]!.includes(dead.id) && !seen[2]!.includes(shut.id) && seen[3]!.includes(held.id), seen);
    const bill = (memberId: string, satang: number) => ({ lines: [{ name: tag(), qty: 1, unitPriceSatang: satang }], payType: "CASH", unitName: SA.name, memberId });
    const bills = (satang: number) => prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: satang } });
    const no = [await via("pos_create_sale", bill(dead.id, 70100)), await via("pos_create_sale", bill(shut.id, 70100)), await via("pos_create_sale", bill(held.id, 70100))];
    chk("AIGAP2-16.22", "เปิดบิลผูกสมาชิกที่ถูกรวม/ปิด/พักใช้ = ไม่สร้างใบ ไม่มีบิล (กติกาหน้าขาย)", no.every((y) => y.err && y.pid === "") && (await bills(70100)) === 0, no);
    const later = [];
    for (const [code, status] of [["S-L1", "MERGED"], ["S-L2", "CLOSED"], ["S-L3", "SUSPENDED"]] as const) {
      const m1 = await mk10(code, "คุณเปลี่ยนทีหลัง");
      const o = await offer(own, "pos_create_sale", bill(m1.id, 70200));
      await prisma.customer.update({ where: { id: m1.id }, data: { status, ...(status === "MERGED" ? { mergedIntoId: live.id } : {}) } });
      later.push({ o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null, d: await direct(OWNER, "pos_create_sale", { ...bill(m1.id, 70200), unitId: SA.id }) });
    }
    chk("AIGAP2-16.23", "สมาชิกถูกรวม/ปิด/พักใช้หลังเสนอ → กดการ์ดเดิม = ไม่เปิดบิล ใบยังรอ ให้สั่งใหม่ · ชั้นลงมือก็ปฏิเสธ", later.every((y) => y.o.pid !== "" && y.r?.ok === false && y.r.status === "PENDING" && y.r.note.includes("สั่งใหม่") && !y.d.ok) && (await bills(70200)) === 0, later);
    const okSale = await via("pos_create_sale", bill(live.id, 70300));
    chk("AIGAP2-16.02", "[คุม] เปิดบิลผูกสมาชิกที่ใช้อยู่ = บิลผูกคนนั้น", okSale.r?.ok === true && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 70300, memberId: live.id } })) === 1, okSale);

    // ── H3 pin ต้องชี้คน ไม่ใช่รหัส ──
    const pa = await mk10("SWAP-A", "คุณสลับหนึ่ง"), pb = await mk10("SWAP-B", "คุณสลับสอง");
    c = await offer(own, "point_adjust", { delta: 77, memberCode: "SWAP-A", reason: "x" });
    const cr = await offer(own, "reward_redeem", { rewardName: "แก้วน้ำ", memberCode: "SWAP-A" });
    await via("point_adjust", { delta: 5, memberCode: "SWAP-A", reason: "x" });
    await via("point_adjust", { delta: 5, memberCode: "SWAP-B", reason: "x" });
    await prisma.customer.update({ where: { id: pa.id }, data: { memberCode: "SWAP-TMP" } });
    await prisma.customer.update({ where: { id: pb.id }, data: { memberCode: "SWAP-A" } });
    r = c.pid ? await press("u-owner", OWNER, c.pid) : null;
    const rr = cr.pid ? await press("u-owner", OWNER, cr.pid) : null;
    const led = (customerId: string) => prisma.pointLedger.count({ where: { tenantId: tid, customerId, delta: 77 } });
    const red = (customerId: string) => prisma.rewardRedemption.count({ where: { tenantId: tid, customerId } });
    chk("AIGAP2-16.31", "รหัสสมาชิกย้ายไปเป็นของอีกคนหลังเสนอ → กดการ์ดเดิม = แต้มและรางวัลลงคนที่เสนอไว้ ไม่ใช่คนที่ถือรหัสตอนนี้", r?.ok === true && rr?.ok === true && (await led(pa.id)) === 1 && (await led(pb.id)) === 0 && (await red(pa.id)) === 1 && (await red(pb.id)) === 0, [r, rr]);

    // ── H4 ──
    const RAW = "081\u200b2345678";
    const leak = (s: string) => /2345678/.test(s);
    const ap = await appt(near.BOOKING!.id, "CONFIRMED");
    await prisma.appointment.update({ where: { id: ap }, data: { customerName: `คุณนัด ${RAW}` } });
    const st = await via("booking_set_appointment_status", { appointmentId: ap, status: "ARRIVED" });
    chk("AIGAP2-16.41", "เปลี่ยนสถานะนัด: เบอร์ในชื่อลูกค้าถูกปิดทั้งบนการ์ดและข้อความผล", st.r?.ok === true && [st.card, st.r.note].every((s) => s.includes("คุณนัด") && !leak(s)), st);
    const room1 = await prisma.chatConversation.findFirstOrThrow({ where: { tenantId: tid, contact: { displayName: { startsWith: "คุณดี" } } }, select: { id: true } });
    const cs = await via("chat_set_conversation_status", { conversationId: room1.id, status: "RESOLVED" });
    chk("AIGAP2-16.42", "ปิดห้องแชท: เบอร์ในชื่อลูกค้าถูกปิดทั้งบนการ์ดและข้อความผล", cs.r?.ok === true && cs.card.includes("คุณดี") && ![cs.card, cs.r.note].some(leak), cs);
    await prisma.customer.createMany({ data: Array.from({ length: 505 }, (_, i) => ({ tenantId: tid, memberSystemId: memSys, memberCode: `HERD-${i}`, name: `ฝูงใหญ่${i}` })) });
    const blind = await offer(who("u-pt", { role: "STAFF", unitAccess: ids(near), permissions: { "point.adjust.create": true } }), "point_adjust", { delta: 1, customerName: "ฝูงใหญ่" });
    const big = await offer(own, "point_adjust", { delta: 1, customerName: "ฝูงใหญ่" });
    chk("AIGAP2-16.43", "ตรงเกิน 500 คน: คนที่ดูสมาชิกไม่ได้ = ไม่พบ (ไม่บอกว่ามีมาก) · เจ้าของ = ให้ระบุรหัส", blind.err && blind.text.includes("ไม่พบสมาชิก") && !blind.text.includes("มากเกินไป") && big.err && big.text.includes("มากเกินไป"), [blind, big]);
  }

  // ═════════════════════════ 17) FOLLOW1 (1 ม.ค. 2027 · รายการระดับต่ำจากผู้ตรวจอิสระของห้องฐาน) ═════════════════════════
  console.log("── AIGAP2-17: FOLLOW1 ──");
  {
    const own = who("u-owner", OWNER);
    const RA = near.RESTAURANT!, RL = u10.RESTAURANT!, SA = near.SHOP!, S = near.SCHOOL!;
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };
    const payloadOf = async (pid: string): Promise<J> => (pid ? ((await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { payload: true } })).payload as J) : {});
    const openOf = (unitId: string, name: string) => prisma.tableSession.count({ where: { tenantId: tid, unitId, status: "OPEN", table: { name } } });
    const order1 = async (unitId: string, sessionId: string) => rorder.createOrder!({ tenantId: tid, unitId, type: "DINE_IN", sessionId, cart: [{ menuItemId: kitchen[unitId]!.item, qty: 1, choiceIds: [] }], placedByUserId: "qc" });
    const { toPlanSteps } = await import("@/lib/ai/pending-view");
    const planBy = async (steps: { kind: string; payload: J }[]) => {
      const cv = await convOf(own);
      const text = await run(own, "propose_plan", { title: "แผน", steps: steps.map((y) => ({ summary: "คำของผู้ช่วย", ...y })) }, cv);
      const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
      const view = row ? await toPlanSteps(tid, row.stepsJson) : [];
      return { text, err: typeof parse(text).error === "string", id: row?.id ?? "", raw: (row?.stepsJson ?? []) as unknown as { payload: J }[], card: view.map((v) => v.details.map((d) => `${d.label}: ${d.value}`).join(" · ")).join("\n"), go: () => plans.executePlan(OWNER, { tenantId: tid }, row!.id, { userId: "u-owner", confirm2x: true }) };
    };
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      // ── L2 ชื่อที่พบไม่ตรงกับที่ขอ ──
      let t = tag();
      await openTable(RA.id, `${t}10`);
      let o = await offer(own, "restaurant_close_bill", { tableName: `${t}1`, unitName: RA.name });
      const after = (card: string, real: string, asked: string) => card.includes(real) && card.indexOf(asked) > card.indexOf(real);
      chk("AIGAP2-17.21", "ปิดบิลโต๊ะ: ขอ A1 แต่พบ A10 = การ์ดบอก \"ที่ขอ: A1\" ต่อท้ายค่าจริงทุกบรรทัด", after(o.card, `โต๊ะ: ${t}10`, `ที่ขอ: ${t}1`) && o.card.endsWith(`ที่ขอ: ${t}1`), o);
      let pl = await planBy([{ kind: "restaurant_close_bill", payload: { tableName: `${t}1`, unitName: RA.name } }]);
      chk("AIGAP2-17.22", "แผนปิดบิลโต๊ะ: การ์ดแผนบอก \"ที่ขอ\" เหมือนใบเดี่ยว", pl.card.endsWith(`ที่ขอ: ${t}1`), pl);
      o = await offer(own, "restaurant_close_bill", { tableName: ` ${t}10 `, unitName: RA.name });
      chk("AIGAP2-17.01", "[คุม] ขอชื่อตรงตัว (มีช่องว่างหัวท้าย) = ไม่มีบรรทัด \"ที่ขอ\"", o.pid !== "" && !o.card.includes("ที่ขอ"), o);
      const long = `โต๊ะริมน้ำ 081-234-5678 ${"ก".repeat(100)}`;
      await openTable(RA.id, `${long} ใหญ่`);
      o = await offer(own, "restaurant_close_bill", { tableName: long, unitName: RA.name });
      const askedText = o.card.split("ที่ขอ: ")[1] ?? "";
      chk("AIGAP2-17.23", "\"ที่ขอ\" ยาว/มีเบอร์ = ตัดสั้นและปิดเบอร์ บรรทัดเดียว", askedText !== "" && [...askedText].length <= 61 && !askedText.includes("234-5678") && !askedText.includes("\n"), o.card);
      const ck = tag();
      const crs = await prisma.schoolCourse.create({ data: { tenantId: tid, unitId: S.id, name: `${ck}ขั้นสูง`, priceSatang: 12300 } });
      await prisma.schoolClass.create({ data: { tenantId: tid, unitId: S.id, courseId: crs.id, name: "รอบเสาร์เช้า" } });
      o = await offer(own, "school_enroll", { courseName: ck, className: "เสาร์", studentName: "น้องขอ", studentPhone: "0810000009", unitName: S.name });
      chk("AIGAP2-17.24", "สมัครเรียน: คอร์ส/รอบที่พบไม่ตรงคำที่ขอ = การ์ดบอกทั้งสองค่า ต่อท้ายค่าจริง", after(o.card, `คอร์ส: ${ck}ขั้นสูง`, `คอร์สที่ขอ: ${ck}`) && after(o.card, "รอบ: รอบเสาร์เช้า", "รอบที่ขอ: เสาร์"), o);
      o = await offer(own, "school_enroll", { courseName: `${ck}ขั้นสูง`, studentName: "น้องขอ", studentPhone: "0810000009", unitName: S.name });
      chk("AIGAP2-17.02", "[คุม] สมัครเรียนชื่อคอร์สตรงตัว ไม่ระบุรอบ = ไม่มีบรรทัด \"ที่ขอ\"", o.pid !== "" && !o.card.includes("ที่ขอ"), o);

      // ── LT เก็บเฉพาะรายการที่ตรวจยอดแล้ว ──
      t = tag();
      await openTable(RA.id, t);
      o = await offer(own, "restaurant_close_bill", { tableName: t, unitName: RA.name });
      const sid = String((await payloadOf(o.pid)).sessionId);
      // สั่งเพิ่ม "หลังตรวจยอด ก่อนเก็บเงิน": แทรกที่ตัวกันแผนแยกบิล ซึ่ง dispatch เรียกระหว่างสองขั้นนั้นพอดี
      const split = prisma.posTableSplit as unknown as { findFirst: (a: unknown) => Promise<unknown> };
      const real = split.findFirst;
      let injected = 0;
      split.findFirst = async (a: unknown) => { if (injected === 0 && JSON.stringify(a).includes(sid)) { injected += 1; await order1(RA.id, sid); } return real.call(prisma.posTableSplit, a); };
      let r: Res | null;
      try { r = o.pid ? await press("u-owner", OWNER, o.pid) : null; } finally { split.findFirst = real; }
      const its = await prisma.restaurantOrderItem.findMany({ where: { order: { sessionId: sid } }, orderBy: { createdAt: "asc" }, select: { saleId: true, lineTotal: true } });
      chk("AIGAP2-17.51", "ปิดบิลโต๊ะ: สั่งเพิ่มหลังตรวจยอดก่อนเก็บเงิน = เก็บเท่าการ์ด (50 บาท) รายการใหม่ยังค้าง โต๊ะยังเปิด", injected === 1 && r?.ok === true && / 50 บาท/.test(r.note) && r.note.includes("ยังมีรายการค้าง") && its.length === 2 && its[0]!.saleId !== null && its[1]!.saleId === null && (await openOf(RA.id, t)) === 1, { injected, r, its });
      const again = await via("restaurant_close_bill", { tableName: t, unitName: RA.name });
      chk("AIGAP2-17.52", "[คุม] สั่งปิดโต๊ะเดิมอีกครั้ง = เก็บรายการที่ค้างแล้วปิดโต๊ะ", again.r?.ok === true && again.card.includes("50.00 บาท") && (await openOf(RA.id, t)) === 0, again);

      // ── L4 สาขาที่ผูก POS ──
      t = tag();
      await openTable(RL.id, t);
      const before = await offer(own, "restaurant_close_bill", { tableName: t, unitName: RL.name });
      const beforePlan = await planBy([{ kind: "clinic_create_patient", payload: { name: `${t}ผป`, phone: "1", unitName: near.CLINIC!.name } }, { kind: "restaurant_close_bill", payload: { tableName: t, unitName: RL.name } }]);
      await sys.linkUnit(tid, posSys.id, RL.id);
      o = await offer(own, "restaurant_close_bill", { tableName: t, unitName: RL.name });
      pl = await planBy([{ kind: "restaurant_close_bill", payload: { tableName: t, unitName: RL.name } }]);
      chk("AIGAP2-17.41", "สาขาที่ผูก POS: เสนอปิดบิลโต๊ะ (ใบเดี่ยวและแผน) = บอกให้ปิดที่ POS ตั้งแต่ตอนเสนอ ไม่สร้างใบ", o.err && o.pid === "" && o.text.includes("POS") && o.text.includes("โต๊ะ") && pl.err && pl.id === "" && parse(pl.text).error === parse(o.text).error, [o, pl]);
      r = before.pid ? await press("u-owner", OWNER, before.pid) : null;
      const w4 = beforePlan.id ? await beforePlan.go() : null;
      chk("AIGAP2-17.42", "ผูก POS หลังเสนอ → กดใบเดิม = ไม่ปิดบิล ใบยังรอ (ไม่ใช่ FAILED) · แผนไม่เริ่มสักขั้น", r?.ok === false && r.status === "PENDING" && r.note.includes("POS_LINKED") && w4?.ok === false && w4.doneCount === 0 && (await prisma.patientRecord.count({ where: { tenantId: tid, name: `${t}ผป` } })) === 0 && (await openOf(RL.id, t)) === 1 && (await prisma.posSale.count({ where: { tenantId: tid, unitId: RL.id } })) === 0, [r, w4]);
      const d4 = await direct(OWNER, "restaurant_close_bill", { tableName: t, unitName: RL.name, payMethod: "CASH" });
      chk("AIGAP2-17.03", "[คุม] ชั้นลงมือของสาขาที่ผูก POS = ปฏิเสธ POS_LINKED", !d4.ok && d4.note.includes("POS_LINKED"), d4);

      // ── L5 สมาชิกต้องอยู่ในระบบสมาชิกของสาขานั้น ──
      const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
      const memSys2 = String(((await sys.createSystem(tid, "MEMBER", "สมาชิกอีกชุด")) as { id: string }).id);
      const mk17 = (code: string, name: string, more: J = {}) => prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: code, name, ...more } });
      const live = await mk17("F1-LIVE", "คุณฟอลโลว์"), other = await mk17("F1-OTHER", "คุณอีกระบบ", { memberSystemId: memSys2 }), held = await mk17("F1-HOLD", "คุณพัก", { status: "SUSPENDED" }), shut = await mk17("F1-SHUT", "คุณปิด", { status: "CLOSED" });
      const pu = (await prisma.businessUnit.findFirstOrThrow({ where: { tenantId: tid, name: "ร้านแต้ม" }, select: { id: true, name: true } }));
      await sys.linkUnit(tid, posSys.id, pu.id);
      const bill = (unit: U, satang: number, m0: J): J => ({ lines: [{ name: tag(), qty: 1, unitPriceSatang: satang }], payType: "CASH", unitName: unit.name, ...m0 });
      const bills = (satang: number) => prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: satang } });
      const { registerMemberGate } = await import("@/lib/modules/pos/register-member");
      const gateActor = { userId: "u-owner", role: "OWNER" as const, unitAccess: ["*"], permissions: {} };
      const diff: unknown[] = [];
      for (const unit of [SA, pu, near.TICKET!]) for (const c of [live, other, held, shut]) {
        const g = await registerMemberGate({ tenantId: tid, unitId: unit.id, actor: gateActor }, c.id);
        const x = await offer(own, "pos_create_sale", bill(unit, 80100, { memberId: c.id }));
        if (g.ok !== (x.pid !== "")) diff.push([unit.name, c.memberCode, g.ok, x.text]);
      }
      chk("AIGAP2-17.61", "เปิดบิลผูกสมาชิก: ผล \"ผูกได้ไหม\" ตอนเสนอ = ด่านหน้าขาย registerMemberGate ทุกคู่ (3 สาขา × 4 คน · รวมสมาชิกของอีกระบบ และสาขาที่ไม่เชื่อมระบบสมาชิก)", diff.length === 0, diff);
      pl = await planBy([{ kind: "pos_create_sale", payload: bill(SA, 80150, { memberId: other.id }) }]);
      chk("AIGAP2-17.62", "แผนขายผูกสมาชิกของอีกระบบ = ไม่สร้างแผน", pl.err && pl.id === "", pl);
      const late = await offer(own, "pos_create_sale", bill(SA, 80200, { memberId: live.id }));
      await sys.linkUnit(tid, memSys2, SA.id);
      r = late.pid ? await press("u-owner", OWNER, late.pid) : null;
      const d5 = await direct(OWNER, "pos_create_sale", { ...bill(SA, 80200, { memberId: live.id }), unitId: SA.id });
      await sys.linkUnit(tid, memSys, SA.id);
      chk("AIGAP2-17.63", "สาขาเปลี่ยนระบบสมาชิกหลังเสนอ → กดการ์ดเดิม = ไม่เปิดบิล ใบยังรอ ให้สั่งใหม่ · ชั้นลงมือก็ปฏิเสธ", r?.ok === false && r.status === "PENDING" && r.note.includes("สั่งใหม่") && !d5.ok && (await bills(80200)) === 0, [late, r, d5]);
      const bridges = await import("@/lib/member-bridges");
      await prisma.pointSettings.upsert({ where: { tenantId: tid }, create: { tenantId: tid, satangPerPoint: 2500 }, update: { satangPerPoint: 2500 } });
      const pts: { note: string; n: number }[] = [];
      for (const [unit, satang] of [[SA, 80300], [pu, 80400]] as const) {
        const x = await via("pos_create_sale", bill(unit, satang, { memberId: live.id }));
        const sale = await prisma.posSale.findFirst({ where: { tenantId: tid, grandTotalSatang: satang, memberId: live.id }, select: { id: true } });
        if (sale) await bridges.onPosSalePaid(tid, sale.id);
        pts.push({ note: x.r?.ok ? x.r.note : `ไม่สำเร็จ ${x.text}`, n: sale ? await prisma.pointLedger.count({ where: { tenantId: tid, customerId: live.id, refId: sale.id } }) : -1 });
      }
      chk("AIGAP2-17.64", "ข้อความผลเรื่องแต้ม = ที่เกิดจริง: สาขาที่ไม่เชื่อมระบบแต้ม = บอกว่าไม่ได้แต้ม (สมุดแต้ม 0 แถว) · สาขาที่เชื่อม = ตามอัตราของร้าน (มีแถว)", pts[0]!.n === 0 && !pts[0]!.note.includes("ตามอัตรา") && /ไม่ได้แต้ม/.test(pts[0]!.note) && pts[1]!.n === 1 && pts[1]!.note.includes("ตามอัตราของร้าน"), pts);

      // ── L6 memberCode ──
      let x = await via("pos_create_sale", bill(SA, 80500, { memberCode: " f1-live " }));
      const pay = await payloadOf(x.pid);
      chk("AIGAP2-17.71", "เปิดบิลด้วย memberCode = หาให้ ปักเป็น memberId การ์ดบอกชื่อ บิลผูกคนนั้น", x.r?.ok === true && pay.memberId === live.id && !("memberCode" in pay) && x.card.includes("คุณฟอลโลว์") && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 80500, memberId: live.id } })) === 1, [x, pay]);
      const bad = [];
      for (const m0 of [{ memberCode: "F1-NONE" }, { memberCode: "F1-OTHER" }, { memberCode: "F1-HOLD" }, { memberCode: "F1-SHUT" }, { memberId: live.id, memberCode: "MC-1" }]) bad.push(await offer(own, "pos_create_sale", bill(SA, 80600, m0)));
      chk("AIGAP2-17.72", "memberCode ที่ไม่มี/อีกระบบ/พักใช้/ปิดแล้ว หรือขัดกับ memberId = บอกเหตุ ไม่สร้างใบ (ไม่ทิ้งเงียบ)", bad.every((y) => y.err && y.pid === ""), bad);
      const blindA = await offer(who("u-a", STAFF_A), "pos_create_sale", bill(SA, 80600, { memberCode: "F1-LIVE" })), blindB = await offer(who("u-a", STAFF_A), "pos_create_sale", bill(SA, 80600, { memberCode: "F1-NONE" }));
      chk("AIGAP2-17.73", "memberCode ของคนที่ผู้เสนอมองไม่เห็น = คำตอบเดียวกับรหัสที่ไม่มีจริง", blindA.err && blindA.pid === "" && mask(blindA.text, "F1-LIVE") === mask(blindB.text, "F1-NONE"), [blindA, blindB]);
      pl = await planBy([{ kind: "pos_create_sale", payload: bill(SA, 80700, { memberCode: "F1-LIVE" }) }]);
      const w6 = pl.id ? await pl.go() : null;
      chk("AIGAP2-17.74", "แผนขายด้วย memberCode = ปักเป็น memberId การ์ดแผนบอกชื่อ บิลผูกคนนั้น", w6?.ok === true && pl.raw[0]?.payload.memberId === live.id && !("memberCode" in pl.raw[0]!.payload) && pl.card.includes("คุณฟอลโลว์") && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 80700, memberId: live.id } })) === 1, [pl, w6]);
      pl = await planBy([{ kind: "pos_create_sale", payload: bill(SA, 80800, { memberCode: "F1-NONE" }) }]);
      chk("AIGAP2-17.75", "แผนขายด้วย memberCode ที่ไม่มี = ไม่สร้างแผน บอกว่าไม่พบสมาชิก", pl.err && pl.id === "" && pl.text.includes("F1-NONE") && pl.text.includes("ไม่พบสมาชิก"), pl);
      x = await via("pos_create_sale", bill(SA, 80900, {}));
      chk("AIGAP2-17.04", "[คุม] ไม่ระบุสมาชิก = บิลไม่ผูกสมาชิก", x.r?.ok === true && !x.card.includes("สมาชิก") && (await prisma.posSale.count({ where: { tenantId: tid, grandTotalSatang: 80900, memberId: null } })) === 1, x);

      // ── รอบเก็บ (ผู้ตรวจอิสระของ FOLLOW1) ──
      // M1 อ่านว่าสาขามีระบบแต้มไหม "หลัง" เปิดบิลแล้วฐานสะดุด = ใบ FAILED ทั้งที่เงินลงแล้ว → คนสั่งใหม่ได้บิลที่สอง
      o = await offer(own, "pos_create_sale", bill(pu, 81100, { memberId: live.id }));
      const links = prisma.appSystemUnit as unknown as { findUnique: (a: unknown) => Promise<unknown> };
      const realLink = links.findUnique;
      let pointReads = 0;
      links.findUnique = async (a: unknown) => { if (JSON.stringify(a).includes('"POINT"')) { pointReads += 1; if ((await bills(81100)) > 0) throw new Error("QC: ฐานสะดุดหลังเปิดบิล"); } return realLink.call(prisma.appSystemUnit, a); };
      try { r = o.pid ? await press("u-owner", OWNER, o.pid) : null; } finally { links.findUnique = realLink; }
      chk("AIGAP2-17.91", "เปิดบิลผูกสมาชิก: อ่านระบบแต้มล้มหลังเปิดบิล = ใบต้องไม่กลายเป็น FAILED (เงินลงแล้ว) บิลเดียว", pointReads > 0 && r?.ok === true && r.status === "EXECUTED" && (await bills(81100)) === 1, { pointReads, r, n: await bills(81100) });
      // M3 รหัสซ้ำข้ามระบบสมาชิก (รหัสไม่ซ้ำแค่ในระบบเดียวกัน)
      const twin = await mk17("F1-TWIN", "คุณแฝดสาขานี้"), twin2 = await mk17("F1-TWIN", "คุณแฝดอีกระบบ", { memberSystemId: memSys2 });
      o = await offer(own, "pos_create_sale", bill(SA, 81200, { memberCode: "F1-TWIN" }));
      chk("AIGAP2-17.92", "memberCode ซ้ำสองระบบสมาชิก = เลือกคนในระบบที่เชื่อมกับสาขาของบิล", o.pid !== "" && (await payloadOf(o.pid)).memberId === twin.id && o.card.includes("คุณแฝดสาขานี้"), o);
      o = await offer(own, "pos_create_sale", bill(SA, 81200, { memberCode: "F1-OTHER" }));
      chk("AIGAP2-17.05", "[คุม] memberCode ที่มีเฉพาะอีกระบบ = ยังบอกว่าอยู่คนละระบบ (ไม่ใช่ \"ไม่พบ\") · ระบุ memberId ของแฝดอีกระบบก็เช่นกัน", o.pid === "" && o.text.includes("ไม่ได้อยู่ในระบบสมาชิกที่เชื่อมกับสาขานี้") && (await offer(own, "pos_create_sale", bill(SA, 81200, { memberId: twin2.id, memberCode: "F1-TWIN" }))).text.includes("ไม่ได้อยู่ในระบบสมาชิกที่เชื่อมกับสาขานี้"), o);
      // M5 memberId/memberCode เป็นช่องว่างล้วน
      const blank = [await offer(own, "pos_create_sale", bill(SA, 81300, { memberId: "   " })), await offer(own, "pos_create_sale", bill(SA, 81300, { memberCode: " \n " }))];
      const blankPlan = [await planBy([{ kind: "pos_create_sale", payload: bill(SA, 81300, { memberId: "   " }) }]), await planBy([{ kind: "pos_create_sale", payload: bill(SA, 81300, { memberCode: "  " }) }])];
      chk("AIGAP2-17.93", "memberId/memberCode เป็นช่องว่างล้วน (ใบเดี่ยวและแผน) = บอกเหตุ ไม่สร้างใบ (ไม่ได้บิลที่ไม่ผูกสมาชิกแบบเงียบ)", blank.every((y) => y.err && y.pid === "") && blankPlan.every((y) => y.err && y.id === ""), [blank, blankPlan]);
      pl = await planBy([{ kind: "pos_create_sale", payload: bill(SA, 81400, { memberId: "  ", memberCode: "F1-LIVE" }) }]);
      chk("AIGAP2-17.06", "[คุม] แผน: memberId ว่าง + memberCode จริง = ปักคนตามรหัส", pl.id !== "" && pl.raw[0]?.payload.memberId === live.id, pl);
      // M4 · R6: ป้ายจริงจากเมนูของเว็บ (กลุ่มที่เปิดด้วย setSettingsOpen › ลิงก์ /app/settings/connections)
      const nav = (await import("node:fs")).readFileSync(new URL("../src/components/app-shell/NavDrawer.tsx", import.meta.url), "utf8");
      const menuItem = /href: "\/app\/settings\/connections"[^}]*?label: "([^"]+)"/.exec(nav)?.[1] ?? "";
      const menuGroup = /setSettingsOpen\(\(o\) => !o\)[\s\S]*?<span[^>]*>\s*([^\s<{]+)/.exec(nav)?.[1] ?? "";
      o = await offer(own, "pos_create_sale", bill(near.TICKET!, 81500, { memberId: live.id }));
      chk("AIGAP2-17.94", "สาขาไม่ได้เชื่อมระบบสมาชิก = ข้อความบอกหน้าที่ต้องไปแก้ (ป้ายเมนูจริงที่อ่านจาก NavDrawer.tsx)", menuGroup !== "" && menuItem !== "" && o.pid === "" && o.text.includes(`${menuGroup} › ${menuItem}`), { menuGroup, menuItem, o });
      // ร้านอื่น · มองไม่เห็น
      const tX = await prisma.tenant.create({ data: { name: "QC AIGAP2 f", slug: `qc-aigap2f-${stamp}` } });
      tids.push(tX.id);
      const sysX = (await sys.createSystem(tX.id, "MEMBER", "สมาชิกร้านอื่น")) as { id: string };
      const alien = await prisma.customer.create({ data: { tenantId: tX.id, memberSystemId: sysX.id, memberCode: "F1-ALIEN", name: "คุณร้านอื่น" } });
      const [al, no1, alId] = [await offer(own, "pos_create_sale", bill(SA, 81600, { memberCode: "F1-ALIEN" })), await offer(own, "pos_create_sale", bill(SA, 81600, { memberCode: "F1-NONE" })), await offer(own, "pos_create_sale", bill(SA, 81600, { memberId: alien.id }))];
      chk("AIGAP2-17.07", "[คุม] รหัส/id สมาชิกของร้านอื่น = ไม่พบ (ข้อความเดียวกับรหัสที่ไม่มีจริง)", al.pid === "" && al.text.includes("ไม่พบ") && mask(al.text, "F1-ALIEN") === mask(no1.text, "F1-NONE") && alId.pid === "" && alId.text.includes("ไม่พบ") && !alId.text.includes("คุณร้านอื่น"), [al, no1, alId]);
      const seer = who("u-seer", { role: "STAFF", unitAccess: ids(near), permissions: { ...KEYS, "member.customer.read": true } });
      await mk17("F1-MINE", "คุณสาขาฉัน", { homeUnitId: SA.id });
      const ask = async (memberId: string, memberCode: string) => mask((await offer(seer, "pos_create_sale", bill(SA, 81600, { memberId, memberCode }))).text, memberCode);
      const unseen = await mk17("F1-UNSEEN", "คุณไม่เคยมา"); // ไม่ใช้ live: เคยซื้อที่ SA แล้ว พนักงาน SA จึงมองเห็น
      const seenByOwner = await offer(own, "pos_create_sale", bill(SA, 81600, { memberId: unseen.id, memberCode: "F1-UNSEEN" })); // R6 ตัวคุมบวก: คนนี้มีจริงและผูกได้
      const hidden = [await ask(unseen.id, "F1-UNSEEN"), await ask(unseen.id, "F1-NONE"), await ask("ghost-id", "F1-NONE")], beside = [await ask(unseen.id, "F1-MINE"), await ask("ghost-id", "F1-MINE")];
      chk("AIGAP2-17.08", "[คุม] memberId ที่ผู้เสนอมองไม่เห็น คู่กับรหัสจริงของเขา = ข้อความเดียวกับรหัสที่ไม่มี · คู่กับรหัสที่มองเห็น = เท่ากับ id ที่ไม่มีจริง · เจ้าของเสนอคนเดียวกัน = ได้ใบ", seenByOwner.pid !== "" && new Set(hidden).size === 1 && hidden[0]!.includes("ไม่พบ") && new Set(beside).size === 1 && (await offer(seer, "pos_create_sale", bill(SA, 81600, { memberCode: "F1-MINE" }))).pid !== "", [hidden, beside, seenByOwner]);

      // ── L8 กรองบัญชีที่ปิดก่อนจำกัดจำนวน ──
      const now = Date.now();
      const crowd = (n: number, status: "CLOSED" | "ACTIVE" | "SUSPENDED", from: number) => prisma.customer.createMany({ data: Array.from({ length: n }, (_, i) => ({ tenantId: tid, memberSystemId: memSys, homeUnitId: SA.id, memberCode: `LQ-${status}-${i}`, name: `คุณโควตา${status === "ACTIVE" ? i : "x"}`, status, lastActivityAt: new Date(from - i * 1000) })) });
      await crowd(4, "ACTIVE", now - 86_400_000);
      await crowd(1, "SUSPENDED", now - 90_000_000);
      await crowd(110, "CLOSED", now);
      const sysRow = await prisma.appSystem.findUniqueOrThrow({ where: { id: memSys }, select: { settings: true } });
      await prisma.appSystem.update({ where: { id: memSys }, data: { settings: { ...((sysRow.settings ?? {}) as J), member: { visibility: { allBranches: true } } } as never } });
      const reader: M = { role: "STAFF", unitAccess: ids(near), permissions: { ...KEYS, "member.customer.read": true } };
      const found = (await run(who("u-r", reader), "customer_search", { query: "คุณโควตา" }));
      await prisma.appSystem.update({ where: { id: memSys }, data: { settings: (sysRow.settings ?? {}) as never } });
      const list = (parse(found)["ลูกค้า"] ?? []) as { รหัสสมาชิก: string }[];
      chk("AIGAP2-17.81", "customer_search (พนักงานจำกัดสาขา + สวิตช์เห็นทุกสาขา): บัญชีที่ปิดแล้ว 110 คนที่เคลื่อนไหวล่าสุดไม่กินโควตา — ได้คนที่ใช้อยู่และพักใช้ครบ 5", list.length === 5 && list.every((y) => !y.รหัสสมาชิก.includes("CLOSED")), found);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 18) FOLLOW2 (2 ม.ค. 2027 · R1–R7 ของ REPORT-FOLLOW1) ═════════════════════════
  console.log("── AIGAP2-18: FOLLOW2 ──");
  {
    const own = who("u-owner", OWNER);
    const RA = near.RESTAURANT!, SA = near.SHOP!, TK = near.TICKET!;
    const via = async (kind: string, a: J) => { const o = await offer(own, kind, a); return { ...o, r: o.pid ? await press("u-owner", OWNER, o.pid) : null }; };
    const payloadOf = async (pid: string): Promise<J> => (pid ? ((await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { payload: true } })).payload as J) : {});
    const rowOf = async (pid: string) => (pid ? prisma.aiProposal.findUniqueOrThrow({ where: { id: pid }, select: { status: true, resultNote: true } }) : { status: "", resultNote: null });
    const { toPlanSteps } = await import("@/lib/ai/pending-view");
    const memberMod = await import("@/lib/modules/member");
    const posSvc18 = await import("@/lib/modules/pos/service");
    const planBy = async (steps: { kind: string; payload: J }[]) => {
      const cv = await convOf(own);
      const text = await run(own, "propose_plan", { title: "แผน", steps: steps.map((y) => ({ summary: "คำของผู้ช่วย", ...y })) }, cv);
      const row = await prisma.aiPlan.findFirst({ where: { tenantId: tid, conversationId: cv }, select: { id: true, stepsJson: true } });
      const view = row ? await toPlanSteps(tid, row.stepsJson) : [];
      return { text, err: typeof parse(text).error === "string", id: row?.id ?? "", raw: (row?.stepsJson ?? []) as unknown as { summary: string; payload: J }[], card: view.map((v) => v.details.map((d) => `${d.label}: ${d.value}`).join(" · ")).join("\n"), go: () => plans.executePlan(OWNER, { tenantId: tid }, row!.id, { userId: "u-owner", confirm2x: true }) };
    };
    const planStatus = async (id: string) => (id ? (await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true } })).status : "");
    const memSys = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "MC-1" }, select: { memberSystemId: true } })).memberSystemId!;
    const memSys2 = (await prisma.customer.findFirstOrThrow({ where: { tenantId: tid, memberCode: "F1-OTHER" }, select: { memberSystemId: true } })).memberSystemId!;
    const pu = await prisma.businessUnit.findFirstOrThrow({ where: { tenantId: tid, name: "ร้านแต้ม" }, select: { id: true, name: true } });
    const mk18 = (code: string, name: string, more: J = {}) => prisma.customer.create({ data: { tenantId: tid, memberSystemId: memSys, memberCode: code, name, ...more } });
    const tier = async (name: string, benefits: { type: "DISCOUNT_PCT" | "DISCOUNT_FIXED"; config: J }[]) => {
      const d = await prisma.memberTierDef.create({ data: { tenantId: tid, systemId: memSys, key: `f2-${tag().toLowerCase()}`, name } });
      const rows = [];
      for (const b of benefits) rows.push(await prisma.memberTierBenefit.create({ data: { tenantId: tid, tierDefId: d.id, type: b.type, config: b.config as never } }));
      return { id: d.id, benefitId: rows[0]!.id };
    };
    const setPct = (benefitId: string, pct: number) => prisma.memberTierBenefit.update({ where: { id: benefitId }, data: { config: { pct } } });
    /** บิลหนึ่งใบ = ชื่อสินค้าไม่ซ้ำหนึ่งชื่อ (นับบิลจากชื่อ ไม่ใช่ยอด — ยอดคือสิ่งที่กำลังตรวจ) */
    const cart = (unit: U, satang: number, m0: J): { n: string; a: J } => { const n = tag(); return { n, a: { lines: [{ name: n, qty: 1, unitPriceSatang: satang }], payType: "CASH", unitName: unit.name, ...m0 } }; };
    const salesOf = async (n: string) => {
      const ls = await prisma.posSaleLine.findMany({ where: { tenantId: tid, name: n }, select: { saleId: true } });
      return prisma.posSale.findMany({ where: { tenantId: tid, id: { in: ls.map((l) => l.saleId) } }, select: { id: true, memberId: true, subtotalSatang: true, discountSatang: true, grandTotalSatang: true, status: true, payments: { select: { amountSatang: true } } } });
    };
    const isBill = (b: Awaited<ReturnType<typeof salesOf>>, memberId: string, gross: number, off: number) =>
      b.length === 1 && b[0]!.status === "PAID" && b[0]!.memberId === memberId && b[0]!.subtotalSatang === gross && b[0]!.discountSatang === off && b[0]!.grandTotalSatang === gross - off && b[0]!.payments.reduce((t, x) => t + x.amountSatang, 0) === gross - off;
    const oldSwitch = process.env.LEKHA_OWN_AI;
    process.env.LEKHA_OWN_AI = "1";
    try {
      // ── R2 สมาชิกที่ระดับมีส่วนลดอัตโนมัติ ──
      const gold = await tier("ทอง", [{ type: "DISCOUNT_PCT", config: { pct: 10 } }]);
      const G = await mk18("F2-GOLD", "คุณทองคำ", { tierDefId: gold.id }), P = await mk18("F2-PLAIN", "คุณธรรมดา");
      let c = cart(SA, 90000, { memberId: G.id });
      const s1 = await via("pos_create_sale", c.a);
      console.log(`  หลักฐาน R2: ${JSON.stringify({ card: s1.card, r: s1.r, bills: (await salesOf(c.n)).length })}`);
      const rows3 = (t: string) => t.includes("ยอดเต็ม: 900.00 บาท") && t.includes("ส่วนลดสมาชิก: 90.00 บาท") && t.includes("ยอดสุทธิ: 810.00 บาท");
      chk("AIGAP2-18.01", "เปิดบิลผูกสมาชิกที่ระดับลด 10%: การ์ดบอก ยอดเต็ม/ส่วนลดสมาชิก/ยอดสุทธิ · หัวการ์ด = ยอดสุทธิ", rows3(s1.card) && s1.card.split("\n")[0]!.includes("810 บาท") && !s1.card.split("\n")[0]!.includes("900"), s1);
      chk("AIGAP2-18.02", "กดการ์ดนั้น = บิลเดียว ยอด/แถวชำระเท่าการ์ด (810) ส่วนลด 90 · ข้อความผลบอกยอดสุทธิ", s1.r?.ok === true && s1.r.status === "EXECUTED" && s1.r.note.includes("810 บาท") && isBill(await salesOf(c.n), G.id, 90000, 9000), [s1.r, await salesOf(c.n)]);
      c = cart(SA, 90000, { memberCode: "F2-GOLD" });
      let pl = await planBy([{ kind: "pos_create_sale", payload: c.a }]);
      const w = pl.id ? await pl.go() : null;
      chk("AIGAP2-18.03", "แผนขาย: การ์ดแผนและข้อความขั้น (แอปแสดง) บอกสามยอดเดียวกัน มีชื่อสินค้า/สมาชิก/วิธีรับเงิน · ทำแล้วบิลตรงการ์ด", rows3(pl.card) && rows3(pl.raw[0]?.summary ?? "") && pl.card.includes(c.n) && pl.card.includes("คุณทองคำ") && pl.card.includes("เงินสด") && pl.card.includes(SA.name) && w?.ok === true && isBill(await salesOf(c.n), G.id, 90000, 9000), [pl, w]);

      // ส่วนลด/ระดับเปลี่ยนหลังเสนอ
      const stay = (r: Res | null) => r?.ok === false && r.status === "PENDING" && r.note.includes("สั่งใหม่") && !r.note.includes("PAYMENT_MISMATCH");
      c = cart(SA, 90000, { memberId: G.id });
      let o = await offer(own, "pos_create_sale", c.a);
      const c2 = cart(SA, 90000, { memberId: G.id }), cp = tag();
      pl = await planBy([{ kind: "clinic_create_patient", payload: { name: cp, phone: "1", unitName: near.CLINIC!.name } }, { kind: "pos_create_sale", payload: c2.a }]);
      await setPct(gold.benefitId, 20);
      let r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      const w2 = pl.id ? await pl.go() : null;
      chk("AIGAP2-18.04", "ส่วนลดของระดับเปลี่ยนหลังเสนอ (10→20%) → กดใบเดิม = ไม่เปิดบิล ใบยังรอ บอกยอดเดิม/ใหม่และให้สั่งใหม่", stay(r) && r!.note.includes("810") && r!.note.includes("720") && (await salesOf(c.n)).length === 0, r);
      chk("AIGAP2-18.05", "แผนเดียวกัน: ไม่เริ่มสักขั้น แผนยังรอ", w2?.ok === false && w2.doneCount === 0 && (await planStatus(pl.id)) === "PENDING" && (await prisma.patientRecord.count({ where: { tenantId: tid, name: cp } })) === 0 && (await salesOf(c2.n)).length === 0, [w2, await planStatus(pl.id)]);
      await setPct(gold.benefitId, 10);
      r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      chk("AIGAP2-18.06", "[คุม] ส่วนลดกลับเท่าเดิม → กดใบเดิมได้ บิลตรงการ์ด", r?.ok === true && isBill(await salesOf(c.n), G.id, 90000, 9000), r);
      c = cart(SA, 90000, { memberId: G.id });
      o = await offer(own, "pos_create_sale", c.a);
      await prisma.customer.update({ where: { id: G.id }, data: { tierDefId: null } });
      r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      await prisma.customer.update({ where: { id: G.id }, data: { tierDefId: gold.id } });
      chk("AIGAP2-18.07", "สมาชิกหลุดจากระดับหลังเสนอ (ต้องจ่ายแพงขึ้น) → ไม่เปิดบิล ใบยังรอ ให้สั่งใหม่", stay(r) && (await salesOf(c.n)).length === 0, r);
      // ชั้นลงมือ + ใบเก่าที่ไม่มียอดตรึง (เสนอก่อนรุ่นนี้ · การ์ดเขียนยอดเต็ม)
      c = cart(SA, 90000, { memberId: G.id, unitId: SA.id, totalSatang: 85000 });
      const d1 = await direct(OWNER, "pos_create_sale", c.a);
      chk("AIGAP2-18.08", "ชั้นลงมือ: ยอดที่ตรึงไม่เท่ายอดจริง = ปฏิเสธด้วยข้อความไทย ไม่เปิดบิล", !d1.ok && d1.note.includes("สั่งใหม่") && !d1.note.includes("PAYMENT_MISMATCH") && (await salesOf(c.n)).length === 0, d1);
      c = cart(SA, 90000, { memberId: G.id, unitId: SA.id });
      r = await confirmOld("u-owner", OWNER, "pos_create_sale", c.a);
      const cOld = cart(SA, 90000, { memberId: P.id, unitId: SA.id });
      const rOld = await confirmOld("u-owner", OWNER, "pos_create_sale", cOld.a);
      chk("AIGAP2-18.09", "ใบเก่า (ไม่มียอดตรึง · การ์ดเขียนยอดเต็ม) ของสมาชิกที่มีส่วนลด = ใบยังรอ ให้สั่งใหม่ · [คุม] ของสมาชิกไม่มีส่วนลด = กดได้", stay(r) && (await salesOf(c.n)).length === 0 && rOld.ok && isBill(await salesOf(cOld.n), P.id, 90000, 0), [r, rOld]);
      // ส่วนลดเปลี่ยน "ระหว่างลงมือ" (หลังตรวจยอด ก่อนเปิดบิล)
      c = cart(SA, 90000, { memberId: G.id });
      o = await offer(own, "pos_create_sale", c.a);
      const links = prisma.appSystemUnit as unknown as { findUnique: (a: unknown) => Promise<unknown> };
      const realLink = links.findUnique;
      let swapped = 0;
      links.findUnique = async (a: unknown) => { if (swapped === 0 && JSON.stringify(a).includes('"POINT"')) { swapped += 1; await setPct(gold.benefitId, 30); } return realLink.call(prisma.appSystemUnit, a); };
      try { r = o.pid ? await press("u-owner", OWNER, o.pid) : null; } finally { links.findUnique = realLink; await setPct(gold.benefitId, 10); }
      chk("AIGAP2-18.10", "ส่วนลดเปลี่ยนระหว่างลงมือ = ไม่มีบิล และข้อความคนอ่านรู้เรื่อง (ไม่มี PAYMENT_MISMATCH)", swapped === 1 && r?.ok === false && !r.note.includes("PAYMENT_MISMATCH") && r.note.includes("สั่งใหม่") && (await salesOf(c.n)).length === 0, { swapped, r });
      // ยอดที่ตรึง = ตัวคิดของหน้าขาย (quoteApply) ทุกแบบของส่วนลด
      const odd = await tier("เศษ", [{ type: "DISCOUNT_PCT", config: { pct: 7, maxSatang: 5000 } }, { type: "DISCOUNT_FIXED", config: { satang: 333 } }]), big = await tier("ใหญ่", [{ type: "DISCOUNT_FIXED", config: { satang: 50000 } }]);
      const O = await mk18("F2-ODD", "คุณเศษ", { tierDefId: odd.id }), B = await mk18("F2-BIG", "คุณใหญ่", { tierDefId: big.id });
      const actor = { userId: "u-owner", role: "OWNER" as const, unitAccess: ["*"], permissions: {} };
      const off: unknown[] = [];
      for (const [m0, satang] of [[O, 33333], [O, 999999], [O, 101], [B, 50001], [B, 20000]] as const) {
        const k = cart(SA, satang, { memberId: m0.id });
        const q = await memberMod.quoteApply({ tenantId: tid, systemId: memSys, actorUserId: null }, actor, m0.id, posSvc18.saleWalletCart([{ name: k.n, qty: 1, unitPriceSatang: satang }], SA.id, null), {});
        const x = await via("pos_create_sale", k.a);
        const pin = (await payloadOf(x.pid)).totalSatang;
        if (q.netSatang === satang || pin !== q.netSatang || x.r?.ok !== true || !isBill(await salesOf(k.n), m0.id, satang, satang - q.netSatang)) off.push({ satang, quote: q.netSatang, pin, r: x.r, bills: await salesOf(k.n) });
      }
      chk("AIGAP2-18.11", "ยอดสุทธิที่ตรึง = quoteApply ของหน้าขาย = ยอดบิลจริง (เปอร์เซ็นต์มีเศษ · มีเพดาน · คงที่ · ลดเกินยอด = 0 บาท)", off.length === 0, off);
      // สิทธิ์อื่นของสมาชิกไม่ถูกหักเอง
      const pointSys = (await prisma.appSystemUnit.findFirstOrThrow({ where: { tenantId: tid, unitId: pu.id, type: "POINT" }, select: { systemId: true } })).systemId;
      const cpSys = (await sys.createSystem(tid, "COUPON", "คูปอง")) as { id: string };
      await sys.linkUnit(tid, cpSys.id, pu.id);
      const cpn = await prisma.coupon.create({ data: { tenantId: tid, systemId: cpSys.id, code: `F2${stamp}`.toUpperCase(), name: "คูปองร้าน", type: "FIXED", valueSatang: 1000 } });
      const vch = await prisma.voucher.create({ data: { tenantId: tid, systemId: memSys, customerId: G.id, code: `V-${stamp}`, kind: "FIXED", value: 2000, config: {}, origin: "MANUAL", expiresAt: new Date(Date.now() + 86_400_000), idempotencyKey: `f2-${stamp}` } });
      await prisma.pointBalance.create({ data: { tenantId: tid, systemId: pointSys, customerId: G.id, balance: 5000 } });
      c = cart(pu, 90000, { memberId: G.id });
      const s2 = await via("pos_create_sale", c.a);
      const kept = { voucher: (await prisma.voucher.findUniqueOrThrow({ where: { id: vch.id } })).status, coupon: (await prisma.coupon.findUniqueOrThrow({ where: { id: cpn.id } })).usedCount, burn: await prisma.pointLedger.count({ where: { tenantId: tid, customerId: G.id, delta: { lt: 0 } } }) };
      chk("AIGAP2-18.12", "สมาชิกมีแต้ม 5,000 + ว่อชเชอร์ + ร้านมีคูปอง: บิลจาก AI หักเฉพาะส่วนลดระดับ สิทธิ์อื่นไม่ถูกใช้เอง", s2.r?.ok === true && isBill(await salesOf(c.n), G.id, 90000, 9000) && kept.voucher === "ACTIVE" && kept.coupon === 0 && kept.burn === 0, [s2, kept]);
      c = cart(SA, 90000, { memberId: P.id });
      const s3 = await via("pos_create_sale", c.a);
      chk("AIGAP2-18.13", "[คุม] สมาชิกไม่มีส่วนลด: การ์ดไม่มีบรรทัดส่วนลด บิลเต็มยอด", s3.r?.ok === true && !/ส่วนลด|ยอดสุทธิ/.test(s3.card) && s3.card.startsWith("เปิดบิลขาย 900 บาท") && isBill(await salesOf(c.n), P.id, 90000, 0), s3);
      c = cart(SA, 90000, {});
      const s4 = await via("pos_create_sale", c.a);
      chk("AIGAP2-18.14", "[คุม] ไม่ผูกสมาชิก = เดิมทุกอย่าง (ไม่มียอดตรึง ไม่มีบรรทัดส่วนลด)", s4.r?.ok === true && !/ส่วนลด|ยอดสุทธิ/.test(s4.card) && !("totalSatang" in (await payloadOf(s4.pid))) && (await salesOf(c.n))[0]?.grandTotalSatang === 90000, s4);
      c = cart(SA, 90000, { memberId: G.id, totalSatang: 100 });
      o = await offer(own, "pos_create_sale", c.a);
      r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      chk("AIGAP2-18.15", "AI ใส่ totalSatang เองในเครื่องมือเดี่ยว = ไม่มีผล การ์ด ยอดตรึง และบิลเป็นยอดจริง", o.pid !== "" && (await payloadOf(o.pid)).totalSatang === 81000 && rows3(o.card) && r?.ok === true && isBill(await salesOf(c.n), G.id, 90000, 9000), [o, r]);
      pl = await planBy([{ kind: "pos_create_sale", payload: c.a }]);
      chk("AIGAP2-18.16", "[คุม] AI ใส่ totalSatang เองในขั้นของแผน = ไม่สร้างแผน บอกว่าไม่รู้จักช่อง", pl.err && pl.id === "" && pl.text.includes("ไม่รู้จักช่อง") && pl.text.includes("totalSatang"), pl);
      // หลายบรรทัด จำนวนเกินหนึ่ง ส่วนลดมีเศษ
      const many: unknown[] = [];
      for (const m0 of [G, O]) for (const asPlan of [false, true]) {
        const names = [tag(), tag(), tag()];
        const lines = [{ name: names[0]!, qty: 3, unitPriceSatang: 3333 }, { name: names[1]!, qty: 2, unitPriceSatang: 1999 }, { name: names[2]!, qty: 7, unitPriceSatang: 101 }];
        const gross = 14704, q = await memberMod.quoteApply({ tenantId: tid, systemId: memSys, actorUserId: null }, actor, m0.id, posSvc18.saleWalletCart(lines, SA.id, null), {});
        const a = { lines, payType: "CASH", unitName: SA.name, memberId: m0.id };
        const x = asPlan ? null : await via("pos_create_sale", a), y = asPlan ? await planBy([{ kind: "pos_create_sale", payload: a }]) : null;
        const done = x ? x.r?.ok === true : (await y!.go()).ok;
        const shown = (x?.card ?? y?.card ?? "").includes(`ยอดสุทธิ: ${(q.netSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท`);
        if (!done || !shown || q.netSatang >= gross || !isBill(await salesOf(names[0]!), m0.id, gross, gross - q.netSatang)) many.push({ m: m0.memberCode, asPlan, net: q.netSatang, card: x?.card ?? y?.card, bills: await salesOf(names[0]!) });
      }
      chk("AIGAP2-18.17", "หลายบรรทัด จำนวนเกินหนึ่ง ส่วนลดมีเศษ (ใบเดี่ยวและแผน): ยอดสุทธิบนการ์ด = บิล = ตัวคิดของหน้าขาย", many.length === 0, many);
      // ร้านจด VAT
      const acc = (await sys.createSystem(tid, "ACCOUNT", "บัญชี")) as { id: string };
      await prisma.accountSettings.upsert({ where: { systemId: acc.id }, create: { tenantId: tid, systemId: acc.id, vatRegistered: true, vatRateBp: 700 }, update: { vatRegistered: true, vatRateBp: 700 } });
      await prisma.accountSystemLink.deleteMany({ where: { tenantId: tid, linkedKind: "POS", linkedId: posSys.id } });
      await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: acc.id, linkedKind: "POS", linkedId: posSys.id } });
      c = cart(SA, 90000, { memberId: G.id });
      const sv = await via("pos_create_sale", c.a);
      const vat = (await prisma.posSale.findFirst({ where: { tenantId: tid, id: (await salesOf(c.n))[0]?.id ?? "-" }, select: { vatSatang: true } }))?.vatSatang;
      await prisma.accountSystemLink.deleteMany({ where: { tenantId: tid, linkedKind: "POS", linkedId: posSys.id } });
      chk("AIGAP2-18.18", "ร้านจด VAT 7%: VAT ของบิลถอดจากยอดสุทธิหลังส่วนลด (810.00 → 52.99) ไม่ใช่ยอดเต็ม", sv.r?.ok === true && isBill(await salesOf(c.n), G.id, 90000, 9000) && vat === 5299, { r: sv.r, vat });
      // ระดับปริยายมีส่วนลด
      const N = await mk18("F2-NOTIER", "คุณไม่มีระดับ");
      const def = (await prisma.memberTierDef.findFirst({ where: { tenantId: tid, systemId: memSys, isDefault: true, archivedAt: null }, select: { id: true } })) ?? (await prisma.memberTierDef.create({ data: { tenantId: tid, systemId: memSys, key: `f2-def-${stamp}`, name: "ทั่วไป", isDefault: true } }));
      const ben = await prisma.memberTierBenefit.create({ data: { tenantId: tid, tierDefId: def.id, type: "DISCOUNT_PCT", config: { pct: 5 } } });
      c = cart(SA, 90000, { memberId: N.id });
      const sd = await via("pos_create_sale", c.a);
      await prisma.memberTierBenefit.delete({ where: { id: ben.id } });
      chk("AIGAP2-18.19", "สมาชิกไม่มีระดับของตัวเอง แต่ระดับปริยายของร้านลด 5%: การ์ดและบิลหักเท่ากัน", sd.r?.ok === true && N.tierDefId === null && sd.card.includes("ยอดสุทธิ: 855.00 บาท") && isBill(await salesOf(c.n), N.id, 90000, 4500), sd);

      // ── R1 เขียนบันทึกผลล้มหลังงานสำเร็จ ──
      const ext = prisma as unknown as { $extends: (x: unknown) => unknown };
      const realExt = ext.$extends;
      /** ให้ฐานสะดุด `times` ครั้งแรกที่เขียน resultNote ของงานที่สำเร็จ (ไม่แตะการเปลี่ยนสถานะ) ระหว่าง fn */
      const noNote = async <T,>(times: number, fn: () => Promise<T>, failedToo = false): Promise<{ v: T; hit: number }> => {
        let hit = 0;
        ext.$extends = function (x: unknown) {
          const db = realExt.call(prisma, x) as Record<string | symbol, unknown>;
          const table = db.aiProposal as Record<string | symbol, (a: { data?: J }) => Promise<unknown>>;
          const write = (op: string) => async (a: { data?: J }) => { if (typeof a.data?.resultNote === "string" && (failedToo || a.data.status === undefined) && hit < times) { hit += 1; throw new Error("QC: ฐานสะดุดตอนเขียนบันทึกผล"); } return table[op]!(a); };
          const fake = new Proxy(table, { get: (q, k) => (k === "update" || k === "updateMany" ? write(String(k)) : Reflect.get(q, k)) });
          return new Proxy(db, { get: (q, k) => (k === "aiProposal" ? fake : Reflect.get(q, k)) });
        };
        try { return { v: await fn(), hit }; } finally { ext.$extends = realExt; }
      };
      c = cart(SA, 91000, {});
      o = await offer(own, "pos_create_sale", c.a);
      let z = await noNote(1, () => press("u-owner", OWNER, o.pid));
      let st = await rowOf(o.pid);
      chk("AIGAP2-18.21", "เปิดบิลสำเร็จ เขียนบันทึกผลล้มครั้งแรก = ใบสำเร็จ ลองเขียนอีกครั้งจนได้บันทึกผล บิลเดียว", z.hit === 1 && z.v.ok && st.status === "EXECUTED" && (st.resultNote ?? "").includes("เปิดบิลขาย") && (await salesOf(c.n)).length === 1, [z, st]);
      c = cart(SA, 91000, {});
      o = await offer(own, "pos_create_sale", c.a);
      z = await noNote(99, () => press("u-owner", OWNER, o.pid));
      st = await rowOf(o.pid);
      let again = await press("u-owner", OWNER, o.pid);
      chk("AIGAP2-18.22", "เปิดบิลสำเร็จ เขียนบันทึกผลไม่ได้เลย = ตอบว่าสำเร็จ ใบไม่เป็น FAILED · กดซ้ำไม่ได้บิลที่สอง", z.hit >= 1 && z.v.ok && z.v.note.includes("เปิดบิลขาย") && st.status === "EXECUTED" && !again.ok && again.status === "EXECUTED" && (await salesOf(c.n)).length === 1, [z, st, again]);
      const t = tag();
      await openTable(RA.id, t);
      o = await offer(own, "restaurant_close_bill", { tableName: t, unitName: RA.name });
      const sid = String((await payloadOf(o.pid)).sessionId);
      const paidAs = async () => (await prisma.restaurantOrderItem.findMany({ where: { order: { sessionId: sid } }, select: { saleId: true } })).map((y) => y.saleId); // สาขาไม่ผูก POS: รหัสการเก็บเงินอยู่ที่รายการ
      z = await noNote(99, () => press("u-owner", OWNER, o.pid));
      st = await rowOf(o.pid);
      const first = await paidAs();
      again = await press("u-owner", OWNER, o.pid);
      chk("AIGAP2-18.23", "ปิดบิลโต๊ะสำเร็จ เขียนบันทึกผลไม่ได้เลย = ใบไม่เป็น FAILED เก็บเงินครั้งเดียว กดซ้ำไม่เก็บอีก", z.hit >= 1 && z.v.ok && st.status === "EXECUTED" && !again.ok && first.length === 1 && typeof first[0] === "string" && JSON.stringify(await paidAs()) === JSON.stringify(first), [z, st, again, first, await paidAs()]);
      const bad = await noNote(99, () => confirmOld("u-owner", OWNER, "kanban_create_board", { name: "บอร์ด" }));
      chk("AIGAP2-18.24", "[คุม] งานที่ล้มจริง (ยังไม่เปิดระบบ) = FAILED พร้อมเหตุเหมือนเดิม", !bad.v.ok && bad.v.status === "FAILED" && bad.v.note === "ยังไม่ได้เปิดระบบบอร์ดงาน (Kanban)", bad);

      // ── R7 การเชื่อมต่อขาดตอนรอผล COMMIT ของบิล ──
      const tx$ = prisma as unknown as { $transaction: (...a: unknown[]) => Promise<unknown> };
      const realTx = tx$.$transaction;
      const sale$ = prisma.posSale as unknown as { findUnique: (a: unknown) => Promise<unknown> };
      const realSale = sale$.findUnique;
      type Cut = "after" | "before" | "late";
      const inside = new (await import("node:async_hooks")).AsyncLocalStorage<true>(); // ตัดเฉพาะธุรกรรมของการกดครั้งนี้ (ไม่ใช่การระบายคิวของบิลก่อนหน้า)
      /** ตัดการเชื่อมต่อที่ธุรกรรมแรกระหว่าง fn: after = บิลลงแล้ว · before = ไม่ถึงฐาน · late = บิลลงตามหลังคำตอบ · blind = จำนวนครั้งที่การค้นบิลล้ม */
      const cutDuring = async <T,>(n: string, how: Cut, blind: number, fn: () => Promise<T>): Promise<{ v: T | null; threw: string; cut: number; looks: number }> => {
        let cut = 0, looks = 0, threw = "", v: T | null = null, late: Promise<unknown> = Promise.resolve();
        const gone = () => { cut += 1; return new Error("QC: Connection terminated unexpectedly"); };
        tx$.$transaction = async (...a: unknown[]) => {
          if (!inside.getStore()) return realTx.apply(prisma, a);
          if (cut === 0 && how === "before") throw gone();
          if (cut === 0 && how === "late") { late = new Promise((ok) => setTimeout(ok, 6000)).then(() => realTx.apply(prisma, a)); throw gone(); }
          const x = await realTx.apply(prisma, a);
          if (cut === 0 && how === "after" && (await prisma.posSaleLine.count({ where: { tenantId: tid, name: n } })) > 0) throw gone();
          return x;
        };
        sale$.findUnique = async (a: unknown) => { looks += 1; if (looks <= blind) throw new Error("QC: ฐานยังต่อไม่ติด"); return realSale.call(prisma.posSale, a); };
        try { v = await inside.run(true, fn); } catch (e) { threw = String(e); } finally { tx$.$transaction = realTx; sale$.findUnique = realSale; }
        await late;
        return { v, threw, cut, looks };
      };
      const press1 = (pid: string) => () => press("u-owner", OWNER, pid);
      const RAW = /QC:|Connection|terminated|prisma/i;
      /** "ไม่ทราบผล": บอกยอด สาขา และห้ามสั่งใหม่ก่อนตรวจ · ไม่มีข้อความดิบ */
      const unsure = (note: string | undefined, baht: string) => !!note && note.includes("ไม่ทราบผล") && note.includes(baht) && note.includes(SA.name) && note.includes("อย่าสั่งใหม่") && !RAW.test(note);
      c = cart(SA, 92000, {});
      o = await offer(own, "pos_create_sale", c.a);
      let y = await cutDuring(c.n, "after", 0, press1(o.pid));
      chk("AIGAP2-18.31", "บิลลงแล้วแต่การเชื่อมต่อขาดตอนรอผล = ค้นบิลด้วยคีย์ของใบก่อน พบ = ใบสำเร็จ บิลเดียว", y.cut === 1 && y.v?.ok === true && y.v.status === "EXECUTED" && (await salesOf(c.n)).length === 1, [y, await salesOf(c.n)]);
      c = cart(SA, 92000, {});
      o = await offer(own, "pos_create_sale", c.a);
      y = await cutDuring(c.n, "after", 99, press1(o.pid));
      again = await press("u-owner", OWNER, o.pid);
      chk("AIGAP2-18.32", "ค้นบิลก็ไม่ได้ = ใบปิดเป็น FAILED \"ไม่ทราบผล\" บอกยอด/สาขา และอย่าสั่งใหม่จนกว่าจะตรวจ · กดซ้ำไม่ได้บิลที่สอง", y.cut === 1 && y.v?.ok === false && y.v.status === "FAILED" && unsure(y.v.note, "920.00") && !again.ok && (await salesOf(c.n)).length === 1, [y, again]);
      c = cart(SA, 92000, {});
      o = await offer(own, "pos_create_sale", c.a);
      y = await cutDuring(c.n, "after", 1, press1(o.pid));
      chk("AIGAP2-18.33", "ค้นบิลครั้งแรกล้ม ครั้งต่อมาฐานกลับมา = รู้ผลจริง ใบสำเร็จ บิลเดียว", y.cut === 1 && y.looks >= 2 && y.v?.ok === true && y.v.status === "EXECUTED" && (await salesOf(c.n)).length === 1, y);
      // M1: ค้นบิลไม่ได้ และเขียน FAILED ก็ไม่ได้
      const cM = cart(SA, 92000, {});
      const oM = await offer(own, "pos_create_sale", cM.a);
      const zM = await noNote(99, () => cutDuring(cM.n, "after", 99, press1(oM.pid)), true);
      again = await press("u-owner", OWNER, oM.pid);
      chk("AIGAP2-18.34", "ค้นบิลไม่ได้ และเขียนสถานะล้มก็ไม่ได้ = ไม่โยนออก คืน ok:false ข้อความไม่ทราบผล · ใบค้าง EXECUTED กดซ้ำไม่ได้บิลที่สอง", zM.hit >= 1 && zM.v.cut === 1 && zM.v.threw === "" && zM.v.v?.ok === false && unsure(zM.v.v?.note, "920.00") && (await rowOf(oM.pid)).status === "EXECUTED" && !again.ok && again.status === "EXECUTED" && (await salesOf(cM.n)).length === 1, [zM, again, await rowOf(oM.pid)]);
      // ตัวเก็บตกรายชั่วโมง: ใบขายที่ค้างโดยไม่มีบันทึกผล → ตัดสินจากบิลจริง
      const { settleStuckImmediate } = await import("@/lib/ai/immediate-outcome");
      const stuck = async (kind: string, minutes: number) => { const k = cart(SA, 92500, {}); const p0 = await props.createProposal({ tenantId: tid }, { conversationId: await convOf(own), kind: kind as Kind, summary: "ข้อสอบค้าง", payload: { ...k.a, unitId: SA.id } }); await prisma.aiProposal.update({ where: { id: p0.id }, data: { status: "EXECUTED", executedAt: new Date(Date.now() - minutes * 60_000) } }); return p0.id; };
      await prisma.aiProposal.update({ where: { id: oM.pid }, data: { executedAt: new Date(Date.now() - 20 * 60_000) } });
      const [noBill, fresh, notSale] = [await stuck("pos_create_sale", 20), await stuck("pos_create_sale", 10), await stuck("kanban_create_board", 20)];
      await settleStuckImmediate(new Date());
      const [rM, rNo, rFresh, rOther] = [await rowOf(oM.pid), await rowOf(noBill), await rowOf(fresh), await rowOf(notSale)];
      chk("AIGAP2-18.35", "เก็บตก: ใบค้างที่มีบิลจริง = สำเร็จพร้อมเลขที่ใบเสร็จ · ไม่มีบิล = FAILED บอกว่าไม่ได้เปิดบิล · [คุม] ใบที่เพิ่งกด และงานชนิดอื่น ไม่ถูกแตะ", rM.status === "EXECUTED" && (rM.resultNote ?? "").includes(String((await prisma.posSale.findFirst({ where: { tenantId: tid, sourceId: oM.pid }, select: { receiptNo: true } }))?.receiptNo)) && rNo.status === "FAILED" && (rNo.resultNote ?? "").includes("ไม่ได้เปิดบิล") && [rFresh, rOther].every((x) => x.status === "EXECUTED" && x.resultNote === null), [rM, rNo, rFresh, rOther]);
      // L1 บิลลงตามหลังการค้น
      c = cart(SA, 92000, {});
      o = await offer(own, "pos_create_sale", c.a);
      y = await cutDuring(c.n, "late", 0, press1(o.pid));
      chk("AIGAP2-18.36", "ค้นไม่พบทั้งที่ฐานกำลัง COMMIT (บิลลงตามหลัง) = ตอบว่าไม่ทราบผล ไม่ใช่ว่าไม่ได้เปิดบิล", y.cut === 1 && y.v?.ok === false && unsure(y.v.note, "920.00") && (await salesOf(c.n)).length === 1, [y, (await salesOf(c.n)).length]);
      // L2 คีย์ชน / บิลที่พบไม่ตรงใบ
      const clash = async (how: Cut | null) => {
        const k = cart(SA, 92000, {}), q = await offer(own, "pos_create_sale", k.a), other = tag();
        await posSvc18.createSale({ tenantId: tid, unitId: SA.id, systemId: posSys.id, sourceModule: "AI", sourceId: q.pid, idempotencyKey: `ai-${q.pid}`, lines: [{ name: other, qty: 1, unitPriceSatang: 500 }], payMethods: [{ type: "CASH", amountSatang: 500 }] });
        return { x: how ? await cutDuring(k.n, how, 0, press1(q.pid)) : { v: await press("u-owner", OWNER, q.pid) }, bills: (await salesOf(k.n)).length };
      };
      const [k1, k2] = [await clash(null), await clash("before")];
      chk("AIGAP2-18.37", "คีย์ของใบมีบิลอื่นอยู่แล้ว (ยอดไม่ตรง) = ไม่นับว่าสำเร็จ: ระบบขายปฏิเสธ = บอกเหตุของระบบขาย · เชื่อมต่อขาด = ไม่ทราบผล", k1.x.v?.ok === false && k1.x.v.status === "FAILED" && k1.x.v.note.includes("มีบิลของรหัสรายการนี้อยู่แล้ว") && k1.bills === 0 && k2.x.v?.ok === false && unsure(k2.x.v.note, "920.00") && k2.bills === 0, [k1, k2]);
      // L3 ข้อความดิบ · สะดุดก่อนเปิดบิล / ก่อนจองใบ
      c = cart(SA, 92000, { memberId: P.id });
      o = await offer(own, "pos_create_sale", c.a);
      const cp3 = cart(SA, 92000, { memberId: P.id });
      pl = await planBy([{ kind: "pos_create_sale", payload: cp3.a }]);
      links.findUnique = async (a: unknown) => { if (JSON.stringify(a).includes('"POINT"')) throw new Error("QC: Connection terminated unexpectedly"); return realLink.call(prisma.appSystemUnit, a); };
      let w3: Awaited<ReturnType<typeof pl.go>> | null = null;
      try { r = await press("u-owner", OWNER, o.pid); w3 = pl.id ? await pl.go() : null; } finally { links.findUnique = realLink; }
      const notOpened = (note: string | undefined) => !!note && note.includes("ยังไม่ได้เปิดบิล") && !RAW.test(note);
      chk("AIGAP2-18.38", "ฐานสะดุดก่อนเปิดบิล (ใบเดี่ยวและแผน) = ข้อความไทยว่ายังไม่ได้เปิดบิล ไม่มีข้อความดิบ", r?.ok === false && notOpened(r.note) && w3?.ok === false && notOpened(w3.results[0]?.note) && (await salesOf(c.n)).length === 0 && (await salesOf(cp3.n)).length === 0, [r, w3]);
      c = cart(SA, 92000, {});
      o = await offer(own, "pos_create_sale", c.a);
      ext.$extends = function () { throw new Error("QC: ฐานต่อไม่ติด"); };
      let early: { ok: boolean; note: string } | string;
      try { early = await props.executeProposal(OWNER, { tenantId: tid }, o.pid, { userId: "u-owner" }); } catch (e) { early = `โยนออก ${String(e)}`; } finally { ext.$extends = realExt; }
      r = await press("u-owner", OWNER, o.pid);
      chk("AIGAP2-18.39", "ฐานสะดุดก่อนจองใบ = ไม่โยนออก บอกว่ายังไม่ได้ทำรายการ · กดใบเดิมใหม่ได้บิลเดียว", typeof early !== "string" && !early.ok && early.note.includes("ยังไม่ได้ทำรายการ") && !RAW.test(early.note) && r.ok && (await salesOf(c.n)).length === 1, [early, r]);
      // ขั้นของแผน
      const cA = cart(SA, 92000, {}), cB = cart(SA, 92000, {}), [pA, pB] = [tag(), tag()];
      const patient = (name: string) => ({ kind: "clinic_create_patient", payload: { name, phone: "1", unitName: near.CLINIC!.name } });
      const plA = await planBy([{ kind: "pos_create_sale", payload: cA.a }, patient(pA)]), plB = await planBy([{ kind: "pos_create_sale", payload: cB.a }, patient(pB)]);
      const yA = await cutDuring(cA.n, "after", 0, plA.go), yB = await cutDuring(cB.n, "after", 99, plB.go);
      const againB = await plB.go();
      const pts = (name: string) => prisma.patientRecord.count({ where: { tenantId: tid, name } });
      chk("AIGAP2-18.40", "แผน: ขาดตอน COMMIT ของขั้นขาย พบบิล = ทำขั้นต่อไปจนจบ · ค้นไม่ได้ = หยุด บอกไม่ทราบผล ไม่ทำขั้นต่อ · กดแผนซ้ำไม่ได้บิลที่สอง", yA.cut === 1 && yA.v?.ok === true && (await planStatus(plA.id)) === "DONE" && (await pts(pA)) === 1 && (await salesOf(cA.n)).length === 1 && yB.cut === 1 && yB.v?.ok === false && unsure(yB.v.results[0]?.note, "920.00") && (await planStatus(plB.id)) === "FAILED" && (await pts(pB)) === 0 && !againB.ok && (await salesOf(cB.n)).length === 1, [yA, yB, againB]);

      // ── R3 รหัสสมาชิกซ้ำ แต่ไม่มีใครผูกกับสาขานี้ได้ ──
      const NOT_HERE = "ไม่ได้อยู่ในระบบสมาชิกที่เชื่อมกับสาขานี้", NO_LINK = "ยังไม่ได้เชื่อมระบบสมาชิก";
      await mk18("F2-TWIN", "คุณแฝดหนึ่ง"); await mk18("F2-TWIN", "คุณแฝดสอง", { memberSystemId: memSys2 });
      const memSys3 = ((await sys.createSystem(tid, "MEMBER", "สมาชิกชุดสาม")) as { id: string }).id;
      const ask = async (who0: Actor, unit: U, memberCode: string) => offer(who0, "pos_create_sale", cart(unit, 93000, { memberCode }).a);
      const noLink = await ask(own, TK, "F2-TWIN");
      await sys.linkUnit(tid, memSys3, SA.id);
      const nobody = await ask(own, SA, "F2-TWIN");
      pl = await planBy([{ kind: "pos_create_sale", payload: cart(SA, 93000, { memberCode: "F2-TWIN" }).a }]);
      await sys.linkUnit(tid, memSys, SA.id);
      chk("AIGAP2-18.41", "รหัสซ้ำสองคน: สาขาไม่ได้เชื่อมระบบสมาชิก = บอกเหตุนั้น · ไม่มีใครอยู่ในระบบของสาขา (ใบเดี่ยวและแผน) = บอกว่าคนละระบบ · ไม่ใช่ \"มีหลายคน\"", noLink.pid === "" && noLink.text.includes(NO_LINK) && nobody.pid === "" && nobody.text.includes(NOT_HERE) && pl.err && pl.text.includes(NOT_HERE) && ![noLink.text, nobody.text, pl.text].some((s) => s.includes("มีหลายคน")), [noLink, nobody, pl]);
      // พนักงานจำกัดสาขา: เห็นเฉพาะคนของสาขาตัวเอง
      const seer = who("u-seer", { role: "STAFF", unitAccess: ids(near), permissions: { ...KEYS, "member.customer.read": true } });
      const mineHome = await mk18("F2-DUO", "คุณคู่บ้าน", { homeUnitId: SA.id }); await mk18("F2-DUO", "คุณคู่ไกล", { memberSystemId: memSys2 });
      const duo = await ask(seer, SA, "F2-DUO");
      chk("AIGAP2-18.42", "พนักงานจำกัดสาขา: รหัสซ้ำข้ามระบบ เห็นเฉพาะคนของสาขาตัวเอง = ได้คนนั้น", duo.pid !== "" && (await payloadOf(duo.pid)).memberId === mineHome.id, duo);
      await mk18("F2-HID", "คุณบ้านที่มองไม่เห็น"); await mk18("F2-HID", "คุณไกลที่เห็น", { memberSystemId: memSys2, homeUnitId: SA.id }); await mk18("F2-SOLO", "คุณไกลคนเดียว", { memberSystemId: memSys2, homeUnitId: SA.id });
      await mk18("F2-GONE", "คุณลับหนึ่ง"); await mk18("F2-GONE", "คุณลับสอง", { memberSystemId: memSys2 });
      const [hid, solo, gone, none] = [await ask(seer, SA, "F2-HID"), await ask(seer, SA, "F2-SOLO"), await ask(seer, SA, "F2-GONE"), await ask(seer, SA, "F2-NONE")];
      const [goneTK, noneTK] = [await ask(seer, TK, "F2-GONE"), await ask(seer, TK, "F2-NONE")];
      chk("AIGAP2-18.43", "พนักงานจำกัดสาขา: แฝดในระบบของสาขาที่เขามองไม่เห็น ไม่ถูกบอกใบ้ (= คำตอบของคนที่ไม่มีแฝด) · มองไม่เห็นทั้งคู่ = เท่ากับรหัสที่ไม่มีจริง ทั้งสองสาขา", hid.pid === "" && hid.text.includes(NOT_HERE) && mask(hid.text, "F2-HID") === mask(solo.text, "F2-SOLO") && gone.text.includes("ไม่พบ") && mask(gone.text, "F2-GONE") === mask(none.text, "F2-NONE") && mask(goneTK.text, "F2-GONE") === mask(noneTK.text, "F2-NONE"), [hid, solo, gone, none, goneTK, noneTK]);

      // ── R4 R5 ข้อความสาขาไม่ได้เชื่อมระบบสมาชิก ──
      chk("AIGAP2-18.51", "ข้อความบอกว่าหน้าตั้งค่านี้อยู่บนเว็บ", noLink.text.includes("บนเว็บ"), noLink.text);
      c = cart(pu, 94000, { memberId: P.id });
      o = await offer(own, "pos_create_sale", c.a);
      await prisma.appSystemUnit.deleteMany({ where: { tenantId: tid, unitId: pu.id, type: "MEMBER" } });
      r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      const d2 = await direct(OWNER, "pos_create_sale", { ...c.a, unitId: pu.id });
      await sys.linkUnit(tid, memSys, pu.id);
      const rBack = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      chk("AIGAP2-18.52", "สาขาถูกถอดจากระบบสมาชิกหลังเสนอ: ใบยังรอ บอกเหตุ ไม่แนะให้ \"ค้นสมาชิกอีกครั้ง\" (ด่านก่อนกดและชั้นลงมือ) · เชื่อมกลับแล้วกดใบเดิมได้", r?.ok === false && r.status === "PENDING" && r.note.includes(NO_LINK) && !r.note.includes("ค้นสมาชิกอีกครั้ง") && !d2.ok && d2.note.includes(NO_LINK) && !d2.note.includes("ค้นสมาชิกอีกครั้ง") && rBack?.ok === true && (await salesOf(c.n)).length === 1, [r, d2, rBack]);
      c = cart(SA, 94000, { memberId: P.id });
      o = await offer(own, "pos_create_sale", c.a);
      await prisma.customer.update({ where: { id: P.id }, data: { status: "CLOSED" } });
      r = o.pid ? await press("u-owner", OWNER, o.pid) : null;
      chk("AIGAP2-18.53", "[คุม] เหตุอยู่ที่ตัวสมาชิก (ปิดบัญชีหลังเสนอ) = ยังแนะให้ค้นสมาชิกอีกครั้ง", r?.ok === false && r.status === "PENDING" && r.note.includes("ค้นสมาชิกอีกครั้ง"), r);
    } finally {
      if (oldSwitch === undefined) delete process.env.LEKHA_OWN_AI;
      else process.env.LEKHA_OWN_AI = oldSwitch;
    }
  }

  // ═════════════════════════ 6) ทางที่ไม่เกี่ยว ═════════════════════════
  console.log("── AIGAP2-6: ทางเดิม ──");
  {
    const k1 = await confirm("u-owner", OWNER, "kanban_create_board", { name: "บอร์ด" });
    chk("AIGAP2-6.01", "[คุม] kanban_create_board ร้านยังไม่เปิดระบบ = FAILED ข้อความเดิม", k1.status === "FAILED" && k1.note === "ยังไม่ได้เปิดระบบบอร์ดงาน (Kanban)", k1);
    const k2 = await confirm("u-owner", OWNER, "inventory_receive", { sku: "X", qty: 1 });
    chk("AIGAP2-6.02", "[คุม] inventory_receive ร้านยังไม่เปิดระบบ = FAILED ข้อความเดิม", k2.status === "FAILED" && k2.note === "ยังไม่ได้เปิดระบบสินค้า/บริการ", k2);
    const g = tag();
    await shopOrder(near.SHOP!.id, g, true);
    const k3 = await confirm("u-a", STAFF_A, "shop_confirm_order", { orderCode: g });
    chk("AIGAP2-6.03", "[คุม] shop_confirm_order ออเดอร์สาขาตัวเองที่จ่ายแล้ว = FAILED ข้อความเดิม", k3.status === "FAILED" && k3.note === `ออเดอร์ ${g} ไม่ได้อยู่ในสถานะรอชำระ (สถานะปัจจุบัน: PAID)`, k3);
    // ร้านเหลือสาขาเดียวของชนิดนั้น = ไม่ต้องระบุ · คำบางส่วนยังใช้ได้ (เหมือนเดิม)
    await prisma.businessUnit.updateMany({ where: { tenantId: tid, type: "CLINIC", id: { not: near.CLINIC!.id } }, data: { status: "ARCHIVED" } });
    const h = tag(), i = tag();
    const p = await offer(who("u-a", STAFF_A), "clinic_create_patient", { name: h, phone: "0810000000" });
    const pp = p.pid ? await press("u-a", STAFF_A, p.pid) : null;
    const q = await confirm("u-a", STAFF_A, "clinic_create_patient", { name: i, phone: "0810000000", unitName: "CLINIC เหนื" });
    chk("AIGAP2-6.04", "[คุม] ร้านสาขาเดียว: ไม่ระบุสาขา = เสนอและทำได้ · คำบางส่วนทำได้", pp?.ok === true && q.ok && (await prisma.patientRecord.count({ where: { tenantId: tid, unitId: near.CLINIC!.id, name: { in: [h, i] } } })) === 2, [p, pp, q]);
    chk("AIGAP2-6.05", "[คุม] ร้านสาขาเดียว: การ์ดและข้อความผลเหมือนเดิมทุกตัวอักษร", p.card === `เพิ่มผู้ป่วย "${h}" (0810000000)` && pp?.note === `เพิ่มผู้ป่วย "${h}" เข้าคลินิกเรียบร้อยแล้ว`, [p.card, pp?.note]);
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 900)}` : String(e));
} finally {
  // ลบเฉพาะแถวของร้านที่ข้อสอบนี้สร้าง (รหัสร้านเดียว) — ไม่มีรหัสร้าน = ไม่ลบอะไรเลย
  for (const own of tids) {
    const left = async (): Promise<string[]> => {
      const tables = await prisma.$queryRaw<{ t: string }[]>`SELECT table_name AS t FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tenantId' AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE')`;
      const names = tables.map((r) => r.t).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
      if (names.length === 0) return [];
      const rows = await prisma.$queryRawUnsafe<{ t: string; n: bigint }[]>(`SELECT * FROM (${names.map((n) => `SELECT '${n}' AS t, count(*) AS n FROM "${n}" WHERE "tenantId" = $1`).join(" UNION ALL ")}) x WHERE n > 0`, own);
      return rows.map((r) => r.t);
    };
    const P = prisma as unknown as Record<string, { deleteMany?: (a: unknown) => Promise<unknown> }>;
    let rest = await left();
    for (let round = 0; round < 8 && rest.length > 0; round++) {
      for (const table of rest) {
        try {
          await P[table[0]!.toLowerCase() + table.slice(1)]?.deleteMany?.({ where: { tenantId: own } });
        } catch {
          /* ลำดับ FK — รอบถัดไปเก็บ */
        }
      }
      rest = await left();
    }
    let err = "";
    try {
      await prisma.tenant.delete({ where: { id: own } });
    } catch (e) {
      err = (e as Error).message.slice(0, 200);
    }
    chk(`AIGAP2-0.9${["", "b", "c", "d", "e", "f"][tids.indexOf(own)] ?? ""}`, "เก็บกวาดร้านทดสอบครบ (ไม่เหลือแถวในตารางใด)", rest.length === 0 && !err, `${rest.join(",")} ${err}`, "MAJOR");
  }
  await prisma.$disconnect();
}

const failed = cks.filter((c) => !c.ok);
const bySev = (s: Sev) => failed.filter((c) => c.sev === s).length;
console.log(`\n===== QC AI proposal branch gaps =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${bySev("CRITICAL")} · MAJOR ${bySev("MAJOR")} · MINOR ${bySev("MINOR")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(failed.length > 0 ? 1 : 0);
