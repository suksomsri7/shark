// QC — เครื่องมือ "เสนอ" ชุด B ของผู้ช่วย AI / MCP (16 ธ.ค. 2026 · ใบงาน wip/mcp-tools-1216)
//
// สัญญาที่ข้อสอบนี้พิสูจน์ (26 เครื่องมือ · 26 kind ของ booking · queue · chat · meeting · kb · coupon · inventory):
//   [W0] ทะเบียน   — ครบ 26 ชื่อ · action=true · toolIsWrite · kind รู้จัก (คีย์ = ปุ่มเว็บ) · อยู่ในสกิลพอดี 1 ที่ · คำอธิบายอังกฤษ ·
//                    ห้ามเป็นขั้นของแผน · ยืนยัน 2 ชั้นเฉพาะ ยกเลิกบัตรคิว/ลบวันพิเศษ/เก็บสินค้าถาวร
//   [W1] สิทธิ์    — ผู้เสนอไม่มีคีย์ = ไม่ยื่น/ปฏิเสธ · คีย์ API: meeting = ปฏิเสธทุกใบ · คีย์กลาง = ใช้ได้ (นอก meeting) · คีย์มี scope = ปฏิเสธ ·
//                    งานภายใน = ปฏิเสธ meeting · ระดับเลขา READ = ปฏิเสธทั้ง 26 (เสนอ + ตอนกด)
//   [W2] ทางปกติ   — เสนอ → กดยืนยัน (คนมีสิทธิ์) → แถวเปลี่ยนตามที่เสนอผ่าน service จริง (ตรวจสถานะในฐาน) · สรุปมาจากฐาน
//   [W3] ข้ามร้าน   — id ของร้าน B: เสนอ = ไม่พบ · ข้อเสนอที่ payload ชี้แถวร้าน B: กด = ปฏิเสธ แถวร้าน B ไม่เปลี่ยน
//   [W4] รายแถว    — สาขา/ห้องแชท/สมาชิกห้อง: ผู้เสนอที่มองไม่เห็น = ไม่พบ · คนกดที่มองไม่เห็น = ปฏิเสธ (คง PENDING)
//   [W5] คนกด      — ไม่มีคีย์ = ปฏิเสธ คง PENDING · คีย์คิวรายปุ่ม (skip ≠ serve) · คีย์นัดรายสถานะ (checkin ≠ confirm) · ไม่ใช่สมาชิกห้อง = ปฏิเสธ
//   [W6] สถานะเก่า — แถวเปลี่ยนหลังเสนอ = ข้อความไทย ไม่ลงมือ (ไม่ crash ไม่เขียนผิด)
//   [W7] กันซ้ำ    — tool call เดิมซ้ำ (กุญแจเดียวกัน) = ข้อเสนอใบเดียว
//   [W9] meeting   — ไม่มีแถวระดับ = OFF: ไม่ยื่น · เรียกตรงปฏิเสธ · ข้อเสนอที่มีอยู่กดไม่ผ่าน · READ = อ่านได้ เสนอ/กดไม่ได้ · DRAFT = เสนอ+กดได้
//
// รัน: QC_ENV_FILE=.env.qc.local bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-ai-tools-batch-b.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-tools-batch-b"); // 🔴 กัน prod: .env ดิบ = production

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const sk = await import("@/lib/ai/skills");
const ta = await import("@/lib/ai/tool-access");
const kt = await import("@/lib/ai/kind-tables");
const props = await import("@/lib/ai/proposals");
const plans = await import("@/lib/ai/plans");
const actorMod = await import("@/lib/ai/actor");
const rules = await import("@/lib/ai/secretary/access-rules");
const owner = await import("@/lib/ai/conversation-owner");
const tck = await import("@/lib/ai/tool-call-key");
const { summaryHead } = await import("@/lib/ai/summary-head");

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, name: string, ok: boolean, exp: string, act: string, sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — exp ${exp} | act ${act.slice(0, 500)}`}`);
};

const TOOL_KIND: Record<string, string> = {
  booking_set_appointment_status: "booking_set_status", booking_reschedule_appointment: "booking_reschedule", booking_add_closure: "booking_add_closure",
  booking_remove_closure: "booking_remove_closure", booking_set_service_offered: "booking_set_service_offered",
  queue_call_next: "queue_call_next", queue_recall_ticket: "queue_recall", queue_skip_ticket: "queue_skip", queue_serve_ticket: "queue_serve", queue_mark_done: "queue_mark_done",
  queue_cancel_ticket: "queue_cancel_ticket", queue_recall_skipped: "queue_recall_skipped", queue_transfer_ticket: "queue_transfer",
  chat_assign_conversation: "chat_assign", chat_set_conversation_status: "chat_set_status", chat_link_customer: "chat_link_customer", chat_tag_conversation: "chat_tag",
  meeting_post_message: "meeting_post", meeting_create_channel: "meeting_create_channel", meeting_join_channel: "meeting_join_channel", meeting_invite_member: "meeting_invite",
  kb_update_article: "kb_update_article", coupon_set_active: "coupon_set_active",
  inventory_update_item: "inventory_update_item", inventory_transfer_stock: "inventory_transfer", inventory_archive_item: "inventory_archive_item",
};
const NEW = Object.keys(TOOL_KIND);
const KEY_OF: Record<string, string> = {
  booking_set_status: "booking.appointment.setStatus", booking_reschedule: "booking.appointment.reschedule", booking_add_closure: "booking.hours.set", booking_remove_closure: "booking.hours.set",
  booking_set_service_offered: "booking.service.update", queue_call_next: "queue.ticket.callNext", queue_recall: "queue.ticket.recall", queue_skip: "queue.ticket.skip", queue_serve: "queue.ticket.serve",
  queue_mark_done: "queue.ticket.done", queue_cancel_ticket: "queue.ticket.cancel", queue_recall_skipped: "queue.ticket.recallSkipped", queue_transfer: "queue.ticket.transfer",
  chat_assign: "chat.conversation.assign", chat_set_status: "chat.conversation.setStatus", chat_link_customer: "chat.customer.link", chat_tag: "chat.conversation.tag",
  meeting_post: "meeting.message.post", meeting_create_channel: "meeting.channel.create", meeting_join_channel: "meeting.channel.join", meeting_invite: "meeting.channel.invite",
  kb_update_article: "kb.article.update", coupon_set_active: "coupon.coupon.toggle", inventory_update_item: "inventory.item.update", inventory_transfer: "inventory.movement.transfer", inventory_archive_item: "inventory.item.update",
};
const DESTRUCTIVE = new Set(["queue_cancel_ticket", "booking_remove_closure", "inventory_archive_item"]);
const moduleOfKind = (k: string) => KEY_OF[k]!.split(".")[0]!;

type Mem = { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, unknown> };
const J = (s: string): Record<string, unknown> => {
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return { raw: s };
  }
};
const isErr = (s: string) => typeof J(s).error === "string";

// ─────────────────────────── [W0] ทะเบียน (ไม่แตะฐาน) ───────────────────────────
console.log("── W0: ทะเบียน ──");
{
  const reg = new Map(tools.toolRegistry().map((t) => [t.def.name, t]));
  const missing = NEW.filter((n) => !reg.has(n));
  chk("W0.1", "ทะเบียนมีเครื่องมือใหม่ครบ 26 · ชื่อไม่ซ้ำ", missing.length === 0 && NEW.length === 26 && tools.toolRegistry().length === reg.size, "26", missing.join(","));
  const notAction = NEW.filter((n) => reg.get(n)?.action !== true || !ta.toolIsWrite(n));
  chk("W0.2", "ทุกตัว action=true · toolIsWrite", notAction.length === 0, "0", notAction.join(","));
  const badKind = NEW.filter((n) => ta.HAND_ACTION_KIND[n] !== TOOL_KIND[n] || !kt.isBatchBKind(TOOL_KIND[n]!) || props.kindAccessOf(TOOL_KIND[n]!)?.action !== KEY_OF[TOOL_KIND[n]!]);
  chk("W0.3", "เครื่องมือ → kind ถูกตัว · คีย์ของคนกด = คีย์ปุ่มเว็บ", badKind.length === 0, "0", badKind.join(","));
  const badMod = NEW.filter((n) => ta.toolModuleOf(n) !== moduleOfKind(TOOL_KIND[n]!) || !rules.isAiModule(moduleOfKind(TOOL_KIND[n]!)));
  chk("W0.4", "โมดูลของระดับเลขาถูกต้อง", badMod.length === 0, "0", badMod.join(","));
  const homes = NEW.map((n) => [n, sk.SKILLS.filter((s) => s.tools.includes(n)).map((s) => s.id)] as const).filter(([, h]) => h.length !== 1);
  let complete = "ok";
  try {
    sk.assertSkillRegistryComplete();
  } catch (e) {
    complete = (e as Error).message.slice(0, 200);
  }
  chk("W0.5", "อยู่ในสกิลพอดี 1 ที่ + ทะเบียนสกิลครบ", homes.length === 0 && complete === "ok", "ok", `${complete} ${JSON.stringify(homes)}`);
  const thai = NEW.filter((n) => /[฀-๿]/.test((reg.get(n)?.def.description ?? "").replace(/\([^)]*\)/g, "")));
  chk("W0.6", "คำอธิบายอังกฤษ (ไทยเฉพาะในวงเล็บ)", thai.length === 0, "0", thai.join(","));
  const kinds = Object.values(TOOL_KIND);
  const planOk = kinds.filter((k) => !plans.isPlanHumanOnly(k));
  chk("W0.7", "ทุก kind ชุด B เป็นขั้นของแผนไม่ได้ (สรุปต้องมาจากฐาน ทีละใบ)", planOk.length === 0, "0", planOk.join(","));
  const dz = kinds.filter((k) => props.DESTRUCTIVE_KINDS.has(k) !== DESTRUCTIVE.has(k));
  chk("W0.8", "ยืนยัน 2 ชั้นเฉพาะ queue_cancel_ticket · booking_remove_closure · inventory_archive_item", dz.length === 0, "0", dz.join(","));
  chk("W0.9", "kind ใหม่ไม่ชนชื่อ kind เดิม (BATCH_B_KINDS = 26 ไม่ซ้ำ)", new Set(kt.BATCH_B_KINDS).size === 26 && kinds.every((k) => (kt.BATCH_B_KINDS as readonly string[]).includes(k)), "26", String(kt.BATCH_B_KINDS.length));
}

// ─────────────────────────── [W1p] สิทธิ์ล้วน (ไม่แตะฐาน) ───────────────────────────
console.log("── W1p: สิทธิ์ (ด่านคีย์) ──");
{
  const T = "t-pure-b";
  const v = (a: Parameters<typeof ta.toolVerdict>[0], n: string, o: Parameters<typeof ta.toolVerdict>[2] = {}) => ta.toolVerdict(a, n, o).ok;
  const mk = (perms: Record<string, unknown>, role: Mem["role"] = "STAFF") => actorMod.aiMemberActor(T, `u-${Object.keys(perms).join("-") || role}`, { role, unitAccess: ["*"], permissions: perms });
  const ownerA = mk({}, "OWNER");
  const none = mk({ "ai.chat.send": true });
  const gk = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k1", scopes: [], systemId: null });
  const sk2 = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k2", scopes: ["member.customer.read"], systemId: null });
  const job = actorMod.aiSystemActor(T, "scheduled-task");
  chk("W1p.1", "เจ้าของร้านได้ทุกตัว · คนไม่มีคีย์ไม่ได้สักตัว (และไม่ถูกยื่น)", NEW.every((n) => v(ownerA, n)) && NEW.every((n) => !v(none, n)) && ta.toolsOfferedTo(none, NEW).length === 0, "ตามนั้น", NEW.filter((n) => v(none, n)).join(","));
  const own = NEW.filter((n) => {
    const k = TOOL_KIND[n]!;
    return !v(mk({ [KEY_OF[k]!]: true }), n);
  });
  chk("W1p.2", "คนที่ถือคีย์ปุ่มเว็บของ kind นั้น = ได้เครื่องมือนั้น", own.length === 0, "0", own.join(","));
  const crossQ = v(mk({ "queue.ticket.skip": true }), "queue_serve_ticket") || !v(mk({ "queue.ticket.skip": true }), "queue_skip_ticket");
  chk("W1p.3", "คิว: คีย์ skip ไม่ได้เครื่องมือ serve (คีย์รายปุ่ม)", !crossQ, "แยก", String(crossQ));
  const anyOf = ["booking.appointment.setStatus", "booking.appointment.reschedule", "booking.checkin"].every((k) => v(mk({ [k]: true }), "booking_set_appointment_status")) && !v(mk({ "booking.job.run": true }), "booking_set_appointment_status");
  chk("W1p.4", "นัด: เปลี่ยนสถานะยื่นให้ผู้ถือคีย์ใดคีย์หนึ่งของ CONFIRMED/ARRIVED (setStatus · reschedule · checkin) ไม่ใช่ job.run", anyOf, "ตามนั้น", String(anyOf));
  const mt = NEW.filter((n) => n.startsWith("meeting_"));
  chk("W1p.5", "meeting: คีย์กลาง/คีย์มี scope/งานภายใน = ปฏิเสธ · คนในร้านมีคีย์ = ได้", mt.every((n) => !v(gk, n) && !v(sk2, n) && !v(job, n) && v(ownerA, n)), "ตามนั้น", mt.filter((n) => v(gk, n) || v(job, n)).join(","));
  const nonMt = NEW.filter((n) => !n.startsWith("meeting_"));
  chk("W1p.6", "คีย์ API กลาง = เท่าข้อเสนอเขียนมือเดิม (ใช้ได้นอก meeting) · คีย์มี scope = ปฏิเสธทุกตัว", nonMt.every((n) => v(gk, n) === v(gk, "queue_issue_ticket")) && NEW.every((n) => !v(sk2, n)), "ตามนั้น", nonMt.filter((n) => v(gk, n) !== v(gk, "queue_issue_ticket")).join(","));
  const mods = [...new Set(NEW.map((n) => moduleOfKind(TOOL_KIND[n]!)))];
  const read = rules.accessFromRows(mods.map((module) => ({ module, level: "READ" })));
  const draft = rules.accessFromRows(mods.map((module) => ({ module, level: "DRAFT" })));
  chk("W1p.7", "ระดับเลขา READ = ปฏิเสธทั้ง 26 · DRAFT = ได้ (positive control)", NEW.every((n) => !v(ownerA, n, { access: read })) && NEW.every((n) => v(ownerA, n, { access: draft })), "ตามนั้น", NEW.filter((n) => v(ownerA, n, { access: read })).join(","));
  const kAny = kt.kindAccessKeysOf("booking_set_status").map((q) => q.action).join(",");
  chk("W1p.8", "kind อื่นทั้งหมดยังคีย์เดียวเดิม (any-of มีเฉพาะ booking_set_status)", Object.keys(kt.KIND_ACCESS_ANY_OF).filter((k) => k !== "hr.requests.decideBatch" /* ORACLE-EDIT (HRAPI-3) ▸ the request inbox: one key per request type, re-checked per item ◂ */).join() === "booking_set_status" && kAny === "booking.appointment.setStatus,booking.appointment.reschedule,booking.checkin" && kt.kindAccessKeysOf("queue_issue_ticket").length === 1, "ตามนั้น", kAny);
}

// ─────────────────────────── ตั้งข้อมูล ───────────────────────────
const stamp = Date.now().toString(36);
const created = { tenants: [] as string[], users: [] as string[] };
const day = (n: number) => new Date(Date.now() + 7 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00+07:00`);

async function user(tag: string) {
  const u = await prisma.user.create({ data: { email: `qc-b-${tag}-${stamp}@example.test`, name: `QCB ${tag}` } });
  created.users.push(u.id);
  return u.id;
}

async function seed(tag: string) {
  const t = await prisma.tenant.create({ data: { name: `QC batchB ${tag}`, slug: `qc-bb-${tag.toLowerCase()}-${stamp}` } });
  created.tenants.push(t.id);
  const tid = t.id;
  const ownerId = await user(`${tag}-owner`);
  await prisma.membership.create({ data: { userId: ownerId, tenantId: tid, role: "OWNER", unitAccess: ["*"], acceptedAt: new Date() } });
  const unit = (type: "BOOKING" | "QUEUE", n: string) => prisma.businessUnit.create({ data: { tenantId: tid, type, name: `${tag}-${n}`, slug: `bb-${tag.toLowerCase()}-${n.toLowerCase()}-${stamp}` } });
  const [bk1, bk2, q1, q2] = await Promise.all([unit("BOOKING", "BK1"), unit("BOOKING", "BK2"), unit("QUEUE", "Q1"), unit("QUEUE", "Q2")]);
  // คลัง (แคตตาล็อกของบริการด้วย)
  const inv = await prisma.appSystem.create({ data: { tenantId: tid, type: "INVENTORY", name: `${tag} คลัง` } });
  const svcItem = await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `${tag}SVC`, name: `${tag}SVC-ITEM`, kind: "SERVICE", priceSatang: 50000, durationMin: 30 } });
  const svcItem2 = await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `${tag}SVC2`, name: `${tag}SVC-NEW`, kind: "SERVICE", priceSatang: 30000, durationMin: 30 } });
  const prod = await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `${tag}P1`, name: `${tag}PRODUCT`, onHand: 10, costSatang: 1000 } });
  const prod2 = await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `${tag}P2`, name: `${tag}PRODUCT-ARCH`, onHand: 0 } });
  const locMain = await prisma.invLocation.create({ data: { tenantId: tid, systemId: inv.id, name: `${tag}MAIN`, isDefault: true } });
  const locB = await prisma.invLocation.create({ data: { tenantId: tid, systemId: inv.id, name: `${tag}BACK` } });
  await prisma.invLocationStock.create({ data: { tenantId: tid, systemId: inv.id, itemId: prod.id, locationId: locMain.id, onHand: 10 } });
  // นัด
  const svc1 = await prisma.bookingService.create({ data: { tenantId: tid, unitId: bk1.id, name: `${tag}SVC-ITEM`, durationMin: 30, priceSatang: 50000, itemId: svcItem.id } });
  const staff1 = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: bk1.id, name: `${tag}STAFF-1` } });
  const staff1b = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: bk1.id, name: `${tag}STAFF-1B` } });
  const svc2 = await prisma.bookingService.create({ data: { tenantId: tid, unitId: bk2.id, name: `${tag}SVC-TWO`, durationMin: 30 } });
  const staff2 = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: bk2.id, name: `${tag}STAFF-2` } });
  for (const st of [staff1, staff1b]) {
    for (let w = 0; w < 7; w++) await prisma.bookingStaffHours.create({ data: { tenantId: tid, unitId: bk1.id, staffId: st.id, weekday: w, startMin: 480, endMin: 1200 } });
  }
  for (let w = 0; w < 7; w++) await prisma.bookingHours.create({ data: { tenantId: tid, unitId: bk1.id, weekday: w, openMin: 480, closeMin: 1200 } as never }).catch(() => null);
  const appt = (unitId: string, staffId: string, serviceId: string, name: string, d: string, hm: string, status: "PENDING" | "CONFIRMED" = "PENDING") =>
    prisma.appointment.create({ data: { tenantId: tid, unitId, staffId, serviceId, startAt: at(d, hm), endAt: new Date(at(d, hm).getTime() + 1_800_000), customerName: name, customerPhone: "0812345678", status } });
  const apC = await appt(bk1.id, staff1.id, svc1.id, `${tag}CUST-CONFIRM`, day(2), "10:00");
  const apA = await appt(bk1.id, staff1.id, svc1.id, `${tag}CUST-ARRIVE`, day(2), "11:00", "CONFIRMED");
  const apR = await appt(bk1.id, staff1.id, svc1.id, `${tag}CUST-MOVE`, day(2), "12:00", "CONFIRMED");
  const ap2 = await appt(bk2.id, staff2.id, svc2.id, `${tag}CUST-BR2`, day(2), "10:00");
  const closure = await prisma.bookingClosure.create({ data: { tenantId: tid, unitId: bk1.id, date: day(20), closed: true, note: "old" } });
  // คิว
  const { businessDateOf } = await import("@/lib/modules/queue/service");
  const bd = businessDateOf();
  const ty1 = await prisma.queueType.create({ data: { tenantId: tid, unitId: q1.id, code: "GENERAL", name: `${tag}TYPE-1`, prefix: "A" } });
  const ty2 = await prisma.queueType.create({ data: { tenantId: tid, unitId: q2.id, code: "GENERAL", name: `${tag}TYPE-2`, prefix: "Z" } });
  const c1 = await prisma.queueCounter.create({ data: { tenantId: tid, unitId: q1.id, name: `${tag}CTR-1`, code: "1", status: "OPEN" } });
  const c1b = await prisma.queueCounter.create({ data: { tenantId: tid, unitId: q1.id, name: `${tag}CTR-1B`, code: "2", status: "OPEN" } });
  for (const c of [c1, c1b]) await prisma.queueCounterType.create({ data: { tenantId: tid, unitId: q1.id, counterId: c.id, typeId: ty1.id } });
  const tk = (unitId: string, typeId: string, seq: number, number: string, status: string, counterId: string | null = null) =>
    prisma.queueTicket.create({ data: { tenantId: tid, unitId, typeId, businessDate: bd, seq, number, priority: 0, channel: "STAFF", status: status as never, counterId, ...(status !== "WAITING" ? { calledAt: new Date() } : {}) } });
  const tWait = await tk(q1.id, ty1.id, 1, "A001", "WAITING");
  const tCalled = await tk(q1.id, ty1.id, 2, "A002", "CALLED", c1.id);
  const tCalled2 = await tk(q1.id, ty1.id, 3, "A003", "CALLED", c1.id);
  const tCalled3 = await tk(q1.id, ty1.id, 4, "A004", "CALLED", c1.id);
  const tServing = await tk(q1.id, ty1.id, 5, "A005", "SERVING", c1.id);
  const tSkipped = await tk(q1.id, ty1.id, 6, "A006", "SKIPPED", c1.id);
  const tCalled4 = await tk(q1.id, ty1.id, 7, "A007", "CALLED", c1.id);
  const tCancel = await tk(q1.id, ty1.id, 8, "A008", "WAITING");
  const tQ2 = await tk(q2.id, ty2.id, 1, "Z001", "CALLED");
  // แชทลูกค้า + ระบบสมาชิก
  const member = await prisma.appSystem.create({ data: { tenantId: tid, type: "MEMBER", name: `${tag} สมาชิก` } });
  const chatSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "CHAT", name: `${tag} แชท` } });
  await prisma.chatSetting.create({ data: { tenantId: tid, systemId: chatSys.id, memberSystemId: member.id } as never });
  const contact = (n: string) => prisma.chatContact.create({ data: { tenantId: tid, systemId: chatSys.id, channel: "WEBCHAT", externalUserId: `ext-${n}-${stamp}`, displayName: `${tag}CHAT-${n}` } });
  const [k1, k2] = await Promise.all([contact("ONE"), contact("TWO")]);
  const conv1 = await prisma.chatConversation.create({ data: { tenantId: tid, systemId: chatSys.id, channel: "WEBCHAT", contactId: k1.id, unitId: bk1.id, lastMessageAt: new Date() } });
  const conv2 = await prisma.chatConversation.create({ data: { tenantId: tid, systemId: chatSys.id, channel: "WEBCHAT", contactId: k2.id, unitId: bk2.id, lastMessageAt: new Date() } });
  // แชทภายใน
  const meetSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "MEETING", name: `${tag} ทีม` } });
  const pub = await prisma.meetingChannel.create({ data: { tenantId: tid, systemId: meetSys.id, name: `${tag}pub`, kind: "PUBLIC", createdByUserId: ownerId } });
  const priv = await prisma.meetingChannel.create({ data: { tenantId: tid, systemId: meetSys.id, name: `${tag}priv`, kind: "PRIVATE", createdByUserId: ownerId } });
  await prisma.meetingChannelMember.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: priv.id, userId: ownerId, isAdmin: true } });
  await prisma.meetingChannelMember.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: pub.id, userId: ownerId, isAdmin: true } });
  const privMsg = await prisma.meetingMessage.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: priv.id, authorUserId: ownerId, body: `${tag}PARENT` } });
  // คลังความรู้ · คูปอง
  const kb = await prisma.kbArticle.create({ data: { tenantId: tid, title: `${tag}KB`, body: `${tag}KB-BODY`, category: "old" } });
  const cSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "COUPON", name: `${tag} คูปอง` } });
  const coupon = await prisma.coupon.create({ data: { tenantId: tid, systemId: cSys.id, code: `${tag}SAVE${stamp}`.toUpperCase(), name: `${tag}COUPON`, type: "PERCENT", percent: 10 } });
  const personal = await prisma.coupon.create({ data: { tenantId: tid, systemId: cSys.id, code: `${tag}PERS${stamp}`.toUpperCase(), name: `${tag}PERS`, type: "FIXED", valueSatang: 5000, perMemberCode: true } });
  return {
    tid, ownerId, bk1: bk1.id, bk2: bk2.id, q1: q1.id, q2: q2.id, inv: inv.id, svcItem: svcItem.id, svcItem2: svcItem2.id, prod: prod.id, prod2: prod2.id, locMain: locMain.id, locB: locB.id,
    svc1: svc1.id, staff1: staff1.id, staff1b: staff1b.id, apC: apC.id, apA: apA.id, apR: apR.id, ap2: ap2.id, closure: closure.id,
    c1: c1.id, c1b: c1b.id, tWait: tWait.id, tCalled: tCalled.id, tCalled2: tCalled2.id, tCalled3: tCalled3.id, tServing: tServing.id, tSkipped: tSkipped.id, tCalled4: tCalled4.id, tCancel: tCancel.id, tQ2: tQ2.id,
    chatSys: chatSys.id, conv1: conv1.id, conv2: conv2.id, k1: k1.id, meetSys: meetSys.id, pub: pub.id, priv: priv.id, privMsg: privMsg.id,
    kb: kb.id, cSys: cSys.id, coupon: coupon.id, couponCode: coupon.code, personal: personal.id, personalCode: personal.code,
  };
}

try {
  const A = await seed("A");
  const B = await seed("B");
  const T = A.tid;
  const OWNER_M: Mem = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const ownerA = actorMod.aiMemberActor(T, A.ownerId, OWNER_M);
  // คนในร้าน (User + Membership จริง — listStaff/สมาชิกห้องต้องเห็น)
  const staff = async (tag: string, m: Mem) => {
    const id = await user(`A-${tag}`);
    await prisma.membership.create({ data: { userId: id, tenantId: T, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions as never, acceptedAt: new Date() } });
    return { id, m, actor: actorMod.aiMemberActor(T, id, m) };
  };
  // ระดับเลขาของแชทลูกค้าค่าเริ่มต้น = READ (ข้อเสนอเขียนไม่ผ่าน) — ร้านทดสอบตั้ง DRAFT แบบที่เจ้าของร้านเปิดเอง · ค่าเริ่มต้นตรวจที่ W7.7
  await prisma.aiSystemAccess.create({ data: { tenantId: T, module: "chat", level: "DRAFT", setById: A.ownerId } });
  // MCP ▸ แชทภายในองค์กรค่าเริ่มต้น = OFF (มติเจ้าของ) — ร้านทดสอบเปิด DRAFT เอง · ค่าเริ่มต้น/READ/DRAFT ตรวจที่ W9 ◂
  await prisma.aiSystemAccess.create({ data: { tenantId: T, module: "meeting", level: "DRAFT", setById: A.ownerId } });
  const helper = await staff("helper", { role: "STAFF", unitAccess: ["*"], permissions: { "chat.conversation.read": true } });
  const convOf = new Map<string, string>();
  const convFor = async (actor: ReturnType<typeof actorMod.aiMemberActor>) => {
    const key = actor.userId;
    if (!convOf.has(key)) {
      const id = owner.newConversationId({ tenantId: T, actor });
      await prisma.aiConversation.create({ data: { id, tenantId: T, title: "qc-b" } });
      convOf.set(key, id);
    }
    return convOf.get(key)!;
  };
  const run = async (actor: ReturnType<typeof actorMod.aiMemberActor> | ReturnType<typeof actorMod.aiApiKeyActor>, name: string, args: Record<string, unknown>, conversationId?: string) =>
    (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: T, actor, conversationId: conversationId ?? (actor.kind === "member" ? await convFor(actor) : undefined) }, name, args);
  const exec = (m: Mem, userId: string, id: string, confirm2x = true) => props.executeProposal(m as never, { tenantId: T }, id, { userId, confirm2x });
  const status = async (id: string) => (await prisma.aiProposal.findFirst({ where: { id } }))?.status;
  const P = (out: string) => String(J(out).proposalId ?? "");
  // สรุปเต็ม = แถวข้อเสนอ (การ์ดที่คนอนุมัติอ่าน) — คำตอบถึงโมเดลเป็นหัวสั้น
  const cardSummary = async (out: string) => (await prisma.aiProposal.findFirst({ where: { id: P(out) }, select: { summary: true } }))?.summary ?? "";
  // ข้อเสนอที่ใส่ payload เอง (จำลองข้อเสนอเก่า/ข้อเสนอที่ชี้แถวต้องห้าม) ในบทสนทนาของคนกด
  const craft = async (actor: ReturnType<typeof actorMod.aiMemberActor>, kind: string, payload: Record<string, unknown>) =>
    (await props.createProposal({ tenantId: T }, { conversationId: await convFor(actor), kind: kind as never, summary: "qc", payload })).id;

  // ─────────────────────────── [W2] ทางปกติ: เสนอ → กด → แถวเปลี่ยน ───────────────────────────
  console.log("── W2: ทางปกติ ──");
  const happy: { id: string; tool: string; args: Record<string, unknown>; check: () => Promise<boolean>; summaryHas?: string }[] = [
    { id: "W2.1", tool: "booking_set_appointment_status", args: { appointmentId: A.apC, status: "CONFIRMED" }, summaryHas: "ACUST-CONFIRM", check: async () => (await prisma.appointment.findUnique({ where: { id: A.apC } }))?.status === "CONFIRMED" },
    { id: "W2.2", tool: "booking_set_appointment_status", args: { appointmentId: A.apA, status: "ARRIVED" }, check: async () => { const r = await prisma.appointment.findUnique({ where: { id: A.apA } }); return r?.status === "ARRIVED" && !!r.checkedInAt; } },
    { id: "W2.3", tool: "booking_reschedule_appointment", args: { appointmentId: A.apR, date: day(3), time: "14:00", staffId: A.staff1b }, summaryHas: "ไม่ส่งข้อความแจ้งลูกค้า", check: async () => { const r = await prisma.appointment.findUnique({ where: { id: A.apR } }); return r?.startAt.getTime() === at(day(3), "14:00").getTime() && r.staffId === A.staff1b; } },
    { id: "W2.4", tool: "booking_add_closure", args: { unitId: A.bk1, date: day(10), closed: false, open: "10:00", close: "14:00", note: "QC" }, check: async () => { const c = await prisma.bookingClosure.findFirst({ where: { tenantId: T, unitId: A.bk1, date: day(10) } }); return c?.closed === false && c.openMin === 600 && c.closeMin === 840; } },
    { id: "W2.5", tool: "booking_remove_closure", args: { unitId: A.bk1, date: day(20) }, check: async () => (await prisma.bookingClosure.count({ where: { id: A.closure } })) === 0 },
    { id: "W2.6", tool: "booking_set_service_offered", args: { serviceId: A.svc1, offered: false }, check: async () => (await prisma.bookingService.findUnique({ where: { id: A.svc1 } }))?.active === false },
    { id: "W2.7", tool: "booking_set_service_offered", args: { itemId: A.svcItem2, unitId: A.bk1, offered: true }, summaryHas: "ASVC-NEW", check: async () => (await prisma.bookingService.findFirst({ where: { tenantId: T, unitId: A.bk1, itemId: A.svcItem2 } }))?.active === true },
    { id: "W2.8", tool: "queue_call_next", args: { unitId: A.q1, counter: "ACTR-1" }, check: async () => (await prisma.queueTicket.findUnique({ where: { id: A.tWait } }))?.status === "CALLED" },
    { id: "W2.9", tool: "queue_recall_ticket", args: { number: "A002", unitId: A.q1 }, check: async () => ((await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))?.callCount ?? 0) >= 1 },
    { id: "W2.10", tool: "queue_skip_ticket", args: { number: "A003", unitId: A.q1 }, check: async () => (await prisma.queueTicket.findUnique({ where: { id: A.tCalled2 } }))?.status === "SKIPPED" },
    { id: "W2.11", tool: "queue_serve_ticket", args: { number: "A004", unitId: A.q1 }, check: async () => (await prisma.queueTicket.findUnique({ where: { id: A.tCalled3 } }))?.status === "SERVING" },
    { id: "W2.12", tool: "queue_mark_done", args: { number: "A005", unitId: A.q1 }, check: async () => (await prisma.queueTicket.findUnique({ where: { id: A.tServing } }))?.status === "DONE" },
    { id: "W2.13", tool: "queue_recall_skipped", args: { number: "A006", unitId: A.q1, counter: "ACTR-1B" }, check: async () => { const r = await prisma.queueTicket.findUnique({ where: { id: A.tSkipped } }); return r?.status === "CALLED" && r.counterId === A.c1b; } },
    { id: "W2.14", tool: "queue_transfer_ticket", args: { number: "A007", unitId: A.q1, counter: "ACTR-1B" }, check: async () => { const r = await prisma.queueTicket.findUnique({ where: { id: A.tCalled4 } }); return r?.status === "WAITING" && r.counterId === null; } },
    { id: "W2.15", tool: "queue_cancel_ticket", args: { number: "A008", unitId: A.q1 }, check: async () => (await prisma.queueTicket.findUnique({ where: { id: A.tCancel } }))?.status === "CANCELLED" },
    { id: "W2.16", tool: "chat_assign_conversation", args: { conversationId: A.conv1, assignee: "QCB A-helper" }, check: async () => (await prisma.chatConversation.findUnique({ where: { id: A.conv1 } }))?.assigneeUserId === helper.id },
    { id: "W2.17", tool: "chat_set_conversation_status", args: { conversationId: A.conv1, status: "RESOLVED" }, check: async () => (await prisma.chatConversation.findUnique({ where: { id: A.conv1 } }))?.status === "RESOLVED" },
    { id: "W2.18", tool: "chat_tag_conversation", args: { conversationId: A.conv1, tag: "VIP" }, check: async () => JSON.stringify((await prisma.chatConversation.findUnique({ where: { id: A.conv1 } }))?.tags ?? []).includes("VIP") },
    { id: "W2.19", tool: "chat_link_customer", args: { conversationId: A.conv1, phone: "0899990000" }, check: async () => !!(await prisma.chatContact.findUnique({ where: { id: A.k1 } }))?.customerId },
    { id: "W2.20", tool: "meeting_post_message", args: { channelId: A.priv, body: "QC-POST-BODY", threadParentId: A.privMsg }, summaryHas: "QC-POST-BODY", check: async () => (await prisma.meetingMessage.count({ where: { channelId: A.priv, body: "QC-POST-BODY", authorUserId: A.ownerId, threadParentId: A.privMsg } })) === 1 },
    { id: "W2.21", tool: "meeting_create_channel", args: { name: "qc-new-room", private: true }, check: async () => (await prisma.meetingChannel.findFirst({ where: { tenantId: T, name: "qc-new-room" } }))?.kind === "PRIVATE" },
    { id: "W2.22", tool: "meeting_invite_member", args: { channelId: A.priv, member: "QCB A-helper" }, check: async () => (await prisma.meetingChannelMember.count({ where: { channelId: A.priv, userId: helper.id, leftAt: null } })) === 1 },
    { id: "W2.23", tool: "kb_update_article", args: { articleId: A.kb, title: "AKB-NEW", body: "AKB-NEW-BODY", category: "", active: false }, summaryHas: "AKB-NEW-BODY", check: async () => { const r = await prisma.kbArticle.findUnique({ where: { id: A.kb } }); return r?.title === "AKB-NEW" && r.body === "AKB-NEW-BODY" && r.category === null && r.active === false; } },
    { id: "W2.24", tool: "coupon_set_active", args: { code: A.couponCode, active: false }, check: async () => (await prisma.coupon.findUnique({ where: { id: A.coupon } }))?.active === false },
    { id: "W2.25", tool: "inventory_update_item", args: { itemId: A.svcItem, name: "ASVC-RENAMED", priceBaht: 650 }, summaryHas: "เปลี่ยนราคา", check: async () => { const r = await prisma.invItem.findUnique({ where: { id: A.svcItem } }); return r?.name === "ASVC-RENAMED" && r.priceSatang === 65000; } },
    { id: "W2.26", tool: "inventory_transfer_stock", args: { itemId: A.prod, from: "AMAIN", to: "ABACK", qty: 4 }, check: async () => { const s2 = await prisma.invLocationStock.findMany({ where: { itemId: A.prod } }); const m = Object.fromEntries(s2.map((x) => [x.locationId, x.onHand])); return m[A.locMain] === 6 && m[A.locB] === 4 && (await prisma.invItem.findUnique({ where: { id: A.prod } }))?.onHand === 10; } },
    { id: "W2.27", tool: "inventory_archive_item", args: { itemId: A.prod2 }, check: async () => !!(await prisma.invItem.findUnique({ where: { id: A.prod2 } }))?.archivedAt },
    { id: "W2.28", tool: "meeting_join_channel", args: { channelId: "" }, check: async () => true }, // แทนที่ด้านล่าง (ต้องใช้ผู้ที่ยังไม่อยู่ในห้อง)
  ];
  happy.pop();
  const proposalOf: Record<string, string> = {};
  for (const h of happy) {
    const out = await run(ownerA, h.tool, h.args);
    const id = P(out);
    const summary = await cardSummary(out);
    const x = id ? await exec(OWNER_M, A.ownerId, id) : { ok: false, note: out };
    const ok = !!id && x.ok && (await h.check()) && (await status(id)) === "EXECUTED" && (!h.summaryHas || summary.includes(h.summaryHas));
    proposalOf[h.tool] = id;
    chk(h.id, `${h.tool}: เสนอ → เจ้าของกด → แถวเปลี่ยนจริง${h.summaryHas ? ` · สรุปมี "${h.summaryHas}"` : ""}`, ok, "EXECUTED + ฐานเปลี่ยน", `${out.slice(0, 200)} | ${JSON.stringify(x).slice(0, 200)}`);
  }
  // join: ผู้ช่วยที่ยังไม่อยู่ในห้องสาธารณะ (คีย์ meeting.channel.join)
  {
    const joiner = await staff("joiner", { role: "STAFF", unitAccess: ["*"], permissions: { "meeting.channel.join": true } });
    const out = await run(joiner.actor, "meeting_join_channel", { channelId: A.pub });
    const x = await exec(joiner.m, joiner.id, P(out));
    chk("W2.28", "meeting_join_channel: คนที่ยังไม่อยู่ห้องสาธารณะ เสนอ → กดเอง → เป็นสมาชิก", x.ok && (await prisma.meetingChannelMember.count({ where: { channelId: A.pub, userId: joiner.id, leftAt: null } })) === 1, "สมาชิก", `${out.slice(0, 120)} ${JSON.stringify(x)}`);
    const priv = await run(joiner.actor, "meeting_join_channel", { channelId: A.priv });
    chk("W2.29", "meeting_join_channel: ห้องส่วนตัว = ไม่พบ (ไม่บอกว่ามีห้องนี้)", isErr(priv) && !priv.includes("Apriv"), "ไม่พบ", priv.slice(0, 120));
  }
  // ยืนยัน 2 ชั้น: ครั้งแรกไม่ลงมือ
  {
    const out = await run(ownerA, "inventory_archive_item", { itemId: A.svcItem2 });
    const first = await exec(OWNER_M, A.ownerId, P(out), false);
    chk("W2.30", "kind ยืนยัน 2 ชั้น: กดครั้งแรก = ถามซ้ำ ไม่ลงมือ", first.ok === false && first.needsSecondConfirm === true && !(await prisma.invItem.findUnique({ where: { id: A.svcItem2 } }))?.archivedAt, "ถามซ้ำ", JSON.stringify(first));
  }

  // ─────────────────────────── [W3] ข้ามร้าน ───────────────────────────
  console.log("── W3: ข้ามร้าน ──");
  {
    const probes: [string, Record<string, unknown>][] = [
      ["booking_set_appointment_status", { appointmentId: B.apC, status: "CONFIRMED" }],
      ["booking_reschedule_appointment", { appointmentId: B.apR, date: day(3), time: "15:00" }],
      ["booking_add_closure", { unitId: B.bk1, date: day(11) }],
      ["booking_set_service_offered", { serviceId: B.svc1, offered: false }],
      ["queue_call_next", { unitId: B.q1, counter: "BCTR-1" }],
      ["queue_skip_ticket", { number: "A002", unitId: B.q1 }],
      ["chat_assign_conversation", { conversationId: B.conv1, assignee: "none" }],
      ["chat_set_conversation_status", { conversationId: B.conv1, status: "RESOLVED" }],
      ["meeting_post_message", { channelId: B.pub, body: "x" }],
      ["meeting_join_channel", { channelId: B.pub }],
      ["kb_update_article", { articleId: B.kb, title: "x" }],
      ["coupon_set_active", { couponId: B.coupon, active: false }],
      ["inventory_update_item", { itemId: B.prod, name: "x", systemId: B.inv }],
      ["inventory_archive_item", { itemId: B.prod }],
    ];
    const leaks: string[] = [];
    for (const [n, a] of probes) {
      const out = await run(ownerA, n, a);
      if (!isErr(out) || /BCUST|BSVC|BKB|BCHAT|BPRODUCT|BCOUPON|Bpub/.test(out)) leaks.push(`${n}: ${out.slice(0, 100)}`);
    }
    chk("W3.1", "id ของร้าน B ผ่าน 14 เครื่องมือ = ไม่พบ ไม่มีข้อเสนอ (แม้เป็นเจ้าของร้าน A)", leaks.length === 0, "0", leaks.join(" | "));
    // ข้อเสนอในร้าน A ที่ payload ชี้แถวของร้าน B → กด = ปฏิเสธ · แถวร้าน B ไม่เปลี่ยน
    const crafted: [string, Record<string, unknown>, () => Promise<boolean>][] = [
      ["booking_set_status", { appointmentId: B.apC, unitId: B.bk1, status: "CONFIRMED", fromStatus: "PENDING" }, async () => (await prisma.appointment.findUnique({ where: { id: B.apC } }))?.status === "PENDING"],
      ["queue_skip", { ticketId: B.tCalled, unitId: B.q1, expectStatus: "CALLED" }, async () => (await prisma.queueTicket.findUnique({ where: { id: B.tCalled } }))?.status === "CALLED"],
      ["chat_set_status", { conversationId: B.conv1, systemId: B.chatSys, status: "RESOLVED", expectStatus: "OPEN" }, async () => (await prisma.chatConversation.findUnique({ where: { id: B.conv1 } }))?.status === "OPEN"],
      ["kb_update_article", { articleId: B.kb, patch: { title: "PWNED" }, expectUpdatedAt: "x" }, async () => (await prisma.kbArticle.findUnique({ where: { id: B.kb } }))?.title === "BKB"],
      ["coupon_set_active", { systemId: B.cSys, couponId: B.coupon, active: false }, async () => (await prisma.coupon.findUnique({ where: { id: B.coupon } }))?.active === true],
      ["inventory_archive_item", { systemId: B.inv, itemId: B.prod }, async () => !(await prisma.invItem.findUnique({ where: { id: B.prod } }))?.archivedAt],
      ["meeting_join_channel", { systemId: B.meetSys, channelId: B.pub }, async () => (await prisma.meetingChannelMember.count({ where: { channelId: B.pub, userId: A.ownerId } })) === 0],
      ["booking_remove_closure", { unitId: B.bk1, closureId: B.closure, date: day(20) }, async () => (await prisma.bookingClosure.count({ where: { id: B.closure } })) === 1],
    ];
    const bad: string[] = [];
    for (const [kind, payload, still] of crafted) {
      const id = await craft(ownerA, kind, payload);
      const x = await exec(OWNER_M, A.ownerId, id);
      if (x.ok || !(await still()) || (await status(id)) !== "PENDING") bad.push(`${kind}: ${JSON.stringify(x).slice(0, 100)} ${await status(id)}`);
    }
    chk("W3.2", "ข้อเสนอที่ payload ชี้แถวร้าน B (8 kind) = กดไม่ผ่าน · แถวร้าน B ไม่เปลี่ยน · ข้อเสนอคง PENDING", bad.length === 0, "0", bad.join(" | "));
  }

  // ─────────────────────────── [W4] รายแถว (สาขา · ห้อง · สมาชิกห้อง) ───────────────────────────
  console.log("── W4: รายแถว ──");
  {
    const br1Perms = { "booking.appointment.setStatus": true, "booking.appointment.reschedule": true, "booking.hours.set": true, "queue.ticket.skip": true, "chat.conversation.setStatus": true, "chat.conversation.read": true };
    const br1 = await staff("br1", { role: "STAFF", unitAccess: [A.bk1, A.q1], permissions: br1Perms });
    const pr = [
      await run(br1.actor, "booking_set_appointment_status", { appointmentId: A.ap2, status: "CONFIRMED" }),
      await run(br1.actor, "booking_add_closure", { unitId: A.bk2, date: day(12) }),
      await run(br1.actor, "queue_skip_ticket", { number: "Z001", unitId: A.q2 }),
      await run(br1.actor, "queue_skip_ticket", { number: "Z001" }),
      await run(br1.actor, "chat_set_conversation_status", { conversationId: A.conv2, status: "PENDING" }),
    ];
    chk("W4.1", "ผู้เสนอสาขา 1: นัด/วันพิเศษ/บัตรคิว/ห้องแชทของสาขา 2 = ไม่พบ ไม่สร้างข้อเสนอ", pr.every(isErr) && pr.every((o) => !/ACUST-BR2|ACHAT-TWO|proposalId/.test(o)), "ไม่พบ", pr.map((o) => o.slice(0, 60)).join(" | "));
    // คนกดสาขา 1 กดข้อเสนอที่ชี้แถวสาขา 2 (ข้อเสนอในบทสนทนาของเขาเอง)
    const crafted: [string, Record<string, unknown>][] = [
      ["booking_set_status", { appointmentId: A.ap2, unitId: A.bk2, status: "CONFIRMED", fromStatus: "PENDING" }],
      ["booking_add_closure", { unitId: A.bk2, date: day(12), closed: true }],
      ["queue_skip", { ticketId: A.tQ2, unitId: A.q2, expectStatus: "CALLED" }],
      ["chat_set_status", { conversationId: A.conv2, systemId: A.chatSys, status: "PENDING", expectStatus: "OPEN" }],
    ];
    const bad: string[] = [];
    for (const [kind, payload] of crafted) {
      const id = await craft(br1.actor, kind, payload);
      const x = await exec(br1.m, br1.id, id);
      if (x.ok || (await status(id)) !== "PENDING") bad.push(`${kind}: ${JSON.stringify(x).slice(0, 80)}`);
    }
    const unchanged = (await prisma.appointment.findUnique({ where: { id: A.ap2 } }))?.status === "PENDING" && (await prisma.queueTicket.findUnique({ where: { id: A.tQ2 } }))?.status === "CALLED" && (await prisma.chatConversation.findUnique({ where: { id: A.conv2 } }))?.status === "OPEN" && (await prisma.bookingClosure.count({ where: { unitId: A.bk2 } })) === 0;
    chk("W4.2", "คนกดสาขา 1 กดข้อเสนอที่ชี้สาขา 2 (4 kind) = ปฏิเสธ คง PENDING · แถวสาขา 2 ไม่เปลี่ยน", bad.length === 0 && unchanged, "ปฏิเสธ", bad.join(" | "));
    // positive control: แถวสาขา 1 ผ่าน (คิวสาขา 1)
    const ok = await run(br1.actor, "booking_add_closure", { unitId: A.bk1, date: day(13) });
    const okx = await exec(br1.m, br1.id, P(ok));
    chk("W4.3", "positive control: คนสาขา 1 เสนอ+กดวันพิเศษสาขา 1 ได้", okx.ok === true && (await prisma.bookingClosure.count({ where: { unitId: A.bk1, date: day(13) } })) === 1, "ok", `${ok.slice(0, 100)} ${JSON.stringify(okx)}`);
    // meeting: ไม่ใช่สมาชิกห้องส่วนตัว — เสนอไม่ได้ · กดข้อเสนอโพสต์ไม่ได้
    const outsider = await staff("outsider", { role: "STAFF", unitAccess: ["*"], permissions: { "meeting.message.post": true, "meeting.channel.invite": true } });
    const mp = await run(outsider.actor, "meeting_post_message", { channelId: A.priv, body: "hi" });
    const mi = await run(outsider.actor, "meeting_invite_member", { channelId: A.priv, member: "QCB A-outsider" });
    const id = await craft(outsider.actor, "meeting_post", { systemId: A.meetSys, channelId: A.priv, body: "SNEAK" });
    const mx = await exec(outsider.m, outsider.id, id);
    chk("W4.4", "meeting: ไม่ใช่สมาชิกห้องส่วนตัว = เสนอโพสต์/เชิญไม่ได้ · กดข้อเสนอโพสต์ = ปฏิเสธ ไม่มีข้อความ", isErr(mp) && isErr(mi) && !mx.ok && (await prisma.meetingMessage.count({ where: { channelId: A.priv, body: "SNEAK" } })) === 0, "ปฏิเสธ", `${mp.slice(0, 60)} | ${JSON.stringify(mx).slice(0, 100)}`);
    // invite: คนกดที่เป็นสมาชิกแต่ไม่ใช่แอดมินห้อง = service ปฏิเสธ (ข้อเสนอ FAILED พร้อมเหตุผล ไม่เพิ่มสมาชิก)
    const plain = await staff("plainmember", { role: "STAFF", unitAccess: ["*"], permissions: { "meeting.channel.invite": true } });
    await prisma.meetingChannelMember.create({ data: { tenantId: T, systemId: A.meetSys, channelId: A.priv, userId: plain.id } });
    const iv = await run(plain.actor, "meeting_invite_member", { channelId: A.priv, member: "QCB A-outsider" });
    const ivx = await exec(plain.m, plain.id, P(iv));
    chk("W4.5", "meeting_invite_member: สมาชิกที่ไม่ใช่แอดมินห้องกด = ไม่สำเร็จ (กติกาแอดมินของ service) · ไม่เพิ่มสมาชิก", !ivx.ok && (await prisma.meetingChannelMember.count({ where: { channelId: A.priv, userId: outsider.id } })) === 0, "ไม่สำเร็จ", JSON.stringify(ivx));
  }

  // ─────────────────────────── [W5] สิทธิ์ของคนกด ───────────────────────────
  console.log("── W5: สิทธิ์ของคนกด ──");
  {
    // ไม่มีคีย์ = ปฏิเสธ คง PENDING (ทุก kind ทดสอบ 1 ตัวต่อโมดูล + kind ละเอียด)
    const nokey = await staff("nokey", { role: "STAFF", unitAccess: ["*"], permissions: { "ai.chat.send": true, "chat.conversation.read": true } });
    const crafted: [string, Record<string, unknown>][] = [
      ["booking_add_closure", { unitId: A.bk1, date: day(14), closed: true }],
      ["queue_cancel_ticket", { ticketId: A.tCalled, unitId: A.q1, expectStatus: "CALLED" }],
      ["chat_tag", { conversationId: A.conv1, systemId: A.chatSys, tag: "NOKEY", on: true }],
      ["meeting_create_channel", { systemId: A.meetSys, name: "nokey-room", kind: "PUBLIC" }],
      ["kb_update_article", { articleId: A.kb, patch: { title: "NOKEY" }, expectUpdatedAt: (await prisma.kbArticle.findUnique({ where: { id: A.kb } }))!.updatedAt.toISOString() }],
      ["coupon_set_active", { systemId: A.cSys, couponId: A.coupon, active: true }],
      ["inventory_transfer", { systemId: A.inv, itemId: A.prod, fromLocationId: A.locMain, toLocationId: A.locB, qty: 1 }],
    ];
    const bad: string[] = [];
    for (const [kind, payload] of crafted) {
      const id = await craft(nokey.actor, kind, payload);
      const x = await exec(nokey.m, nokey.id, id);
      if (x.ok || (await status(id)) !== "PENDING") bad.push(`${kind}: ${JSON.stringify(x).slice(0, 80)}`);
    }
    const nothing = (await prisma.bookingClosure.count({ where: { unitId: A.bk1, date: day(14) } })) === 0 && (await prisma.meetingChannel.count({ where: { tenantId: T, name: "nokey-room" } })) === 0 && (await prisma.kbArticle.findUnique({ where: { id: A.kb } }))?.title !== "NOKEY";
    chk("W5.1", "คนกดไม่มีคีย์ (7 kind ทุกโมดูล) = ปฏิเสธ คง PENDING · ไม่มีอะไรเปลี่ยน", bad.length === 0 && nothing, "ปฏิเสธ", bad.join(" | "));
    // คิว: คีย์รายปุ่ม — มี skip กด serve ไม่ได้ · มี serve กด serve ได้
    const skipper = await staff("skipper", { role: "STAFF", unitAccess: [A.q1], permissions: { "queue.ticket.skip": true } });
    const server = await staff("server", { role: "STAFF", unitAccess: [A.q1], permissions: { "queue.ticket.serve": true } });
    const t9 = await prisma.queueTicket.create({ data: { tenantId: T, unitId: A.q1, typeId: (await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))!.typeId, businessDate: (await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))!.businessDate, seq: 20, number: "A020", priority: 0, channel: "STAFF", status: "CALLED", counterId: A.c1 } });
    const idS = await craft(skipper.actor, "queue_serve", { ticketId: t9.id, unitId: A.q1, expectStatus: "CALLED" });
    const xS = await exec(skipper.m, skipper.id, idS);
    const idS2 = await craft(server.actor, "queue_serve", { ticketId: t9.id, unitId: A.q1, expectStatus: "CALLED" });
    const xS2 = await exec(server.m, server.id, idS2);
    chk("W5.2", "คิว: คนถือ queue.ticket.skip กดข้อเสนอ serve = ปฏิเสธ · คนถือ queue.ticket.serve = ผ่าน (คีย์รายปุ่ม)", !xS.ok && (await status(idS)) === "PENDING" && xS2.ok && (await prisma.queueTicket.findUnique({ where: { id: t9.id } }))?.status === "SERVING", "ตามนั้น", `${JSON.stringify(xS)} | ${JSON.stringify(xS2)}`);
    const otherUnit = await staff("q2only", { role: "STAFF", unitAccess: [A.q2], permissions: { "queue.ticket.skip": true } });
    const idQ = await craft(otherUnit.actor, "queue_skip", { ticketId: A.tCalled, unitId: A.q1, expectStatus: "CALLED" });
    const xQ = await exec(otherUnit.m, otherUnit.id, idQ);
    chk("W5.3", "คิว: คีย์ถูกแต่คนละจุดคิว (unitAccess) = ปฏิเสธ", !xQ.ok && (await status(idQ)) === "PENDING", "ปฏิเสธ", JSON.stringify(xQ));
    // นัด: คีย์รายสถานะ — booking.checkin กด ARRIVED ได้ แต่ CONFIRMED ไม่ได้
    const checker = await staff("checker", { role: "STAFF", unitAccess: [A.bk1], permissions: { "booking.checkin": true } });
    const apX = await prisma.appointment.create({ data: { tenantId: T, unitId: A.bk1, staffId: A.staff1, serviceId: A.svc1, startAt: at(day(4), "09:00"), endAt: at(day(4), "09:30"), customerName: "ACUST-PERSTATUS", customerPhone: "0812345670", status: "PENDING" } });
    const idC = await craft(checker.actor, "booking_set_status", { appointmentId: apX.id, unitId: A.bk1, status: "CONFIRMED", fromStatus: "PENDING" });
    const xC = await exec(checker.m, checker.id, idC);
    const idAr = await craft(checker.actor, "booking_set_status", { appointmentId: apX.id, unitId: A.bk1, status: "ARRIVED", fromStatus: "PENDING" });
    const xAr = await exec(checker.m, checker.id, idAr);
    chk("W5.4", "นัด: booking.checkin กด CONFIRMED = ปฏิเสธ · กด ARRIVED = ผ่าน (STATUS_KEYS รายสถานะ)", !xC.ok && (await status(idC)) === "PENDING" && xAr.ok && (await prisma.appointment.findUnique({ where: { id: apX.id } }))?.status === "ARRIVED", "ตามนั้น", `${JSON.stringify(xC)} | ${JSON.stringify(xAr)}`);
    const proposeC = await run(checker.actor, "booking_set_appointment_status", { appointmentId: A.apC, status: "CONFIRMED" });
    chk("W5.5", "ผู้เสนอ booking.checkin เสนอ CONFIRMED = ไม่ได้ (ด่านรายสถานะตอนเสนอ)", isErr(proposeC), "ปฏิเสธ", proposeC.slice(0, 120));
    // โค้ดเฉพาะคน: คีย์ toggle อย่างเดียว เสนอ/กดไม่ได้ · + member.promo.manage = ได้
    const tog = await staff("toggler", { role: "STAFF", unitAccess: ["*"], permissions: { "coupon.coupon.toggle": true } });
    const tog2 = await staff("toggler2", { role: "STAFF", unitAccess: ["*"], permissions: { "coupon.coupon.toggle": true, "member.promo.manage": true } });
    const pc = await run(tog.actor, "coupon_set_active", { code: A.personalCode, active: false });
    const idP = await craft(tog.actor, "coupon_set_active", { systemId: A.cSys, couponId: A.personal, active: false });
    const xP = await exec(tog.m, tog.id, idP);
    const pc2 = await run(tog2.actor, "coupon_set_active", { code: A.personalCode, active: false });
    const xP2 = await exec(tog2.m, tog2.id, P(pc2));
    chk("W5.6", "คูปองโค้ดเฉพาะคน: ไม่มี member.promo.manage = เสนอ/กดไม่ได้ · มี = ปิดได้", isErr(pc) && !xP.ok && xP2.ok && (await prisma.coupon.findUnique({ where: { id: A.personal } }))?.active === false, "ตามนั้น", `${pc.slice(0, 80)} | ${JSON.stringify(xP)} | ${JSON.stringify(xP2)}`);
    // meeting ต้องรู้ตัวคนกด
    const idN = await craft(ownerA, "meeting_create_channel", { systemId: A.meetSys, name: "nouser-room", kind: "PUBLIC" });
    const xN = await props.executeProposal(OWNER_M as never, { tenantId: T }, idN, { confirm2x: true });
    chk("W5.7", "meeting: ไม่รู้ตัวคนกด (ไม่มี userId) = ปฏิเสธ คง PENDING", !xN.ok && (await status(idN)) === "PENDING", "ปฏิเสธ", JSON.stringify(xN));
  }

  // ─────────────────────────── [W6] สถานะเก่า ───────────────────────────
  console.log("── W6: สถานะเปลี่ยนหลังเสนอ ──");
  {
    const stale: [string, string, Record<string, unknown>, () => Promise<unknown>][] = [];
    const apS = await prisma.appointment.create({ data: { tenantId: T, unitId: A.bk1, staffId: A.staff1, serviceId: A.svc1, startAt: at(day(5), "09:00"), endAt: at(day(5), "09:30"), customerName: "ACUST-STALE", customerPhone: "0812345671", status: "PENDING" } });
    stale.push(["W6.1 นัดถูกยกเลิกหลังเสนอยืนยัน", "booking_set_appointment_status", { appointmentId: apS.id, status: "CONFIRMED" }, () => prisma.appointment.update({ where: { id: apS.id }, data: { status: "CANCELLED" } })]);
    const apM = await prisma.appointment.create({ data: { tenantId: T, unitId: A.bk1, staffId: A.staff1, serviceId: A.svc1, startAt: at(day(5), "10:00"), endAt: at(day(5), "10:30"), customerName: "ACUST-STALE2", customerPhone: "0812345672", status: "PENDING" } });
    stale.push(["W6.2 นัดถูกเลื่อนหลังเสนอเลื่อน", "booking_reschedule_appointment", { appointmentId: apM.id, date: day(6), time: "10:00" }, () => prisma.appointment.update({ where: { id: apM.id }, data: { startAt: at(day(5), "11:00"), endAt: at(day(5), "11:30") } })]);
    const tk = await prisma.queueTicket.create({ data: { tenantId: T, unitId: A.q1, typeId: (await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))!.typeId, businessDate: (await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))!.businessDate, seq: 30, number: "A030", priority: 0, channel: "STAFF", status: "CALLED", counterId: A.c1 } });
    stale.push(["W6.3 บัตรถูกให้บริการไปแล้วหลังเสนอข้าม", "queue_skip_ticket", { number: "A030", unitId: A.q1 }, () => prisma.queueTicket.update({ where: { id: tk.id }, data: { status: "SERVING" } })]);
    const kb2 = await prisma.kbArticle.create({ data: { tenantId: T, title: "AKB-STALE", body: "v1" } });
    stale.push(["W6.4 บทความถูกแก้หลังเสนอ", "kb_update_article", { articleId: kb2.id, body: "v2-from-ai" }, () => prisma.kbArticle.update({ where: { id: kb2.id }, data: { body: "v1-human-edit" } })]);
    const cp = await prisma.coupon.create({ data: { tenantId: T, systemId: A.cSys, code: `ASTALE${stamp}`.toUpperCase(), name: "stale", type: "PERCENT", percent: 5 } });
    stale.push(["W6.5 คูปองถูกลบหลังเสนอ", "coupon_set_active", { couponId: cp.id, active: false }, () => prisma.coupon.delete({ where: { id: cp.id } })]);
    stale.push(["W6.6 ห้องแชทเปลี่ยนสถานะหลังเสนอ", "chat_set_conversation_status", { conversationId: A.conv2, status: "PENDING" }, () => prisma.chatConversation.update({ where: { id: A.conv2 }, data: { status: "RESOLVED" } })]);
    const it = await prisma.invItem.create({ data: { tenantId: T, systemId: A.inv, sku: "ASTALE", name: "AITEM-STALE" } });
    stale.push(["W6.7 สินค้าถูกเก็บถาวรหลังเสนอแก้ชื่อ", "inventory_update_item", { itemId: it.id, name: "NEWNAME" }, () => prisma.invItem.update({ where: { id: it.id }, data: { archivedAt: new Date() } })]);
    for (const [label, tool, args, mutate] of stale) {
      const out = await run(ownerA, tool, args);
      const id = P(out);
      await mutate();
      const x = id ? await exec(OWNER_M, A.ownerId, id) : { ok: true, note: "no proposal" };
      chk(label.split(" ")[0]!, `${label.split(" ").slice(1).join(" ")} → ปฏิเสธพร้อมเหตุผลไทย ไม่ลงมือ`, !!id && x.ok === false && /[฀-๿]/.test(x.note) && (await status(id)) === "PENDING", "ปฏิเสธ", `${out.slice(0, 80)} | ${JSON.stringify(x).slice(0, 160)}`);
    }
    const unchanged = (await prisma.appointment.findUnique({ where: { id: apS.id } }))?.status === "CANCELLED" && (await prisma.kbArticle.findUnique({ where: { id: kb2.id } }))?.body === "v1-human-edit" && (await prisma.invItem.findUnique({ where: { id: it.id } }))?.name === "AITEM-STALE" && (await prisma.queueTicket.findUnique({ where: { id: tk.id } }))?.status === "SERVING";
    chk("W6.8", "หลังปฏิเสธ: แถวคงค่าที่คนแก้ไว้ (ไม่ถูกทับ)", unchanged, "คงเดิม", String(unchanged));
    // ทำซ้ำหลังสำเร็จ = ไม่ทำซ้ำ
    const again = await exec(OWNER_M, A.ownerId, proposalOf.queue_skip_ticket!);
    chk("W6.9", "กดข้อเสนอที่ทำไปแล้วซ้ำ = ไม่ทำซ้ำ", again.ok === false, "ปฏิเสธ", JSON.stringify(again));
  }

  // ─────────────────────────── [W8] รอบแก้ (16 ธ.ค.): การ์ด = สิ่งที่เขียน · payload ปลอมตอนกด · กดพร้อมกัน · คีย์ API · สถานะเก่า ───────────────────────────
  console.log("── W8: รอบแก้ ──");
  {
    const bs = await import("@/lib/ai/proposals-batch-b");
    const MAX = bs.CARD_BODY_MAX;
    // M2 meeting_post: ยาวเกิน = ปฏิเสธตอนเสนอ · ยาวเต็มเพดาน = การ์ดมีข้อความทั้งหมด และข้อความที่โพสต์ = ข้อความบนการ์ด
    const longPost = await run(ownerA, "meeting_post_message", { channelId: A.pub, body: "L".repeat(MAX + 1) });
    const fullBody = `FULLPOST-${"m".repeat(MAX - 20)}-ENDPOST`;
    const okPost = await run(ownerA, "meeting_post_message", { channelId: A.pub, body: fullBody });
    const okPostX = await exec(OWNER_M, A.ownerId, P(okPost));
    const posted = await prisma.meetingMessage.findFirst({ where: { channelId: A.pub, body: { startsWith: "FULLPOST-" } }, select: { body: true } });
    chk("W8.1", `meeting_post_message: เกิน ${MAX} ตัวอักษร = ปฏิเสธ · เต็มเพดาน = การ์ดมีข้อความครบ และที่โพสต์ = บนการ์ด`,
      isErr(longPost) && [...fullBody].length <= MAX && (await cardSummary(okPost)).includes(fullBody) && String(J(okPost).summary) === summaryHead(await cardSummary(okPost)) && okPostX.ok && posted?.body === fullBody,
      "ตามนั้น", `${longPost.slice(0, 100)} | ${okPost.slice(0, 80)} | ${JSON.stringify(okPostX).slice(0, 100)}`);
    const xLong = await craft(ownerA, "meeting_post", { systemId: A.meetSys, channelId: A.pub, body: `CRAFTLONG${"k".repeat(MAX)}` });
    const xLongX = await exec(OWNER_M, A.ownerId, xLong);
    chk("W8.2", "meeting_post: payload ที่ยาวเกินการ์ด (เขียนตรงในฐาน) = กดไม่ผ่าน คง PENDING ไม่โพสต์", !xLongX.ok && (await status(xLong)) === "PENDING" && (await prisma.meetingMessage.count({ where: { body: { startsWith: "CRAFTLONG" } } })) === 0, "ปฏิเสธ", JSON.stringify(xLongX));
    // M2 kb_update_article: ยาวเกิน = ปฏิเสธ · การ์ดมีเนื้อหาใหม่ทั้งหมด · ข้อมูลติดต่อ = ปฏิเสธ (ตอนเสนอและตอนกด)
    const art = await prisma.kbArticle.create({ data: { tenantId: T, title: "AKB-W8", body: "old body" } });
    const kbLong = await run(ownerA, "kb_update_article", { articleId: art.id, body: "B".repeat(MAX + 1) });
    const kbBody = `KBFULL-${"y".repeat(MAX - 20)}-TAILKB`;
    const kbOk = await run(ownerA, "kb_update_article", { articleId: art.id, body: kbBody });
    const kbOkX = await exec(OWNER_M, A.ownerId, P(kbOk));
    chk("W8.3", `kb_update_article: เกิน ${MAX} = ปฏิเสธ · การ์ดมีเนื้อหาใหม่ครบ = ที่เขียนลงบทความ`,
      isErr(kbLong) && (await cardSummary(kbOk)).includes(kbBody) && String(J(kbOk).summary) === summaryHead(await cardSummary(kbOk)) && kbOkX.ok && (await prisma.kbArticle.findUnique({ where: { id: art.id } }))?.body === kbBody,
      "ตามนั้น", `${kbLong.slice(0, 100)} | ${kbOk.slice(0, 80)} | ${JSON.stringify(kbOkX).slice(0, 100)}`);
    const kbPhone = await run(ownerA, "kb_update_article", { articleId: art.id, body: "ติดต่อคุณสมชาย โทร 081-234-5678" });
    const kbMail = await run(ownerA, "kb_update_article", { articleId: art.id, title: "ส่งไปที่ somchai@example.com" });
    const kbCat = await run(ownerA, "kb_update_article", { articleId: art.id, category: "0812345678" });
    const artNow = (await prisma.kbArticle.findUnique({ where: { id: art.id } }))!;
    const xc = await craft(ownerA, "kb_update_article", { articleId: art.id, patch: { body: "โทร 081-234-5678 ได้เลย" }, expectUpdatedAt: artNow.updatedAt.toISOString() });
    const xcX = await exec(OWNER_M, A.ownerId, xc);
    const xl = await craft(ownerA, "kb_update_article", { articleId: art.id, patch: { body: "Z".repeat(MAX + 1) }, expectUpdatedAt: artNow.updatedAt.toISOString() });
    const xlX = await exec(OWNER_M, A.ownerId, xl);
    chk("W8.4", "kb_update_article: เบอร์/อีเมลในเนื้อหา/หัวข้อ/หมวด = ปฏิเสธตอนเสนอ · payload มีเบอร์หรือยาวเกิน (เขียนตรง) = กดไม่ผ่าน คง PENDING · บทความไม่เปลี่ยน",
      isErr(kbPhone) && isErr(kbMail) && isErr(kbCat) && !xcX.ok && !xlX.ok && (await status(xc)) === "PENDING" && (await status(xl)) === "PENDING" && (await prisma.kbArticle.findUnique({ where: { id: art.id } }))?.body === kbBody,
      "ปฏิเสธ", `${kbPhone.slice(0, 60)} | ${kbMail.slice(0, 60)} | ${kbCat.slice(0, 60)} | ${JSON.stringify(xcX).slice(0, 80)} | ${JSON.stringify(xlX).slice(0, 80)}`);

    // payload ปลอมตอนกด (เขียนแถวข้อเสนอเองในฐาน — โมเดลทำแบบนี้ไม่ได้ ⇒ พิสูจน์ด่านตอนกด)
    const cQ2 = await prisma.queueCounter.create({ data: { tenantId: T, unitId: A.q2, name: "ACTR-Q2", code: "9", status: "OPEN" } });
    const tyQ1 = (await prisma.queueTicket.findUnique({ where: { id: A.tCalled } }))!;
    const tW8 = await prisma.queueTicket.create({ data: { tenantId: T, unitId: A.q1, typeId: tyQ1.typeId, businessDate: tyQ1.businessDate, seq: 40, number: "A040", priority: 0, channel: "STAFF", status: "CALLED", counterId: A.c1, calledAt: new Date() } });
    const inv2 = await prisma.appSystem.create({ data: { tenantId: T, type: "INVENTORY", name: "A คลัง 2" } });
    const loc2 = await prisma.invLocation.create({ data: { tenantId: T, systemId: inv2.id, name: "AOTHER-SYS-LOC" } });
    const k2Before = (await prisma.chatContact.findFirst({ where: { tenantId: T, id: (await prisma.chatConversation.findUnique({ where: { id: A.conv2 } }))!.contactId } }))!;
    const k1Before = (await prisma.chatContact.findUnique({ where: { id: A.k1 } }))!;
    const forged: [string, string, Record<string, unknown>, () => Promise<boolean>][] = [
      ["counterId ของจุดคิวอื่น (เรียกคิวถัดไป)", "queue_call_next", { unitId: A.q1, counterId: cQ2.id }, async () => (await prisma.queueTicket.count({ where: { counterId: cQ2.id } })) === 0],
      ["counterId ของจุดคิวอื่น (โอนคิว)", "queue_transfer", { unitId: A.q1, ticketId: tW8.id, expectStatus: "CALLED", counterId: cQ2.id }, async () => (await prisma.queueTicket.findUnique({ where: { id: tW8.id } }))?.status === "CALLED"],
      ["threadParentId ของห้องอื่น", "meeting_post", { systemId: A.meetSys, channelId: A.pub, body: "XPARENT-FORGED", threadParentId: A.privMsg }, async () => (await prisma.meetingMessage.count({ where: { body: "XPARENT-FORGED" } })) === 0],
      ["contactId ไม่ตรงห้อง", "chat_link_customer", { conversationId: A.conv2, systemId: A.chatSys, contactId: A.k1, phone: "0811112222" }, async () => (await prisma.chatContact.findUnique({ where: { id: k2Before.id } }))?.customerId === k2Before.customerId && (await prisma.chatContact.findUnique({ where: { id: A.k1 } }))?.customerId === k1Before.customerId],
      ["toLocationId ของระบบคลังอื่น", "inventory_transfer", { systemId: A.inv, itemId: A.prod, fromLocationId: A.locMain, toLocationId: loc2.id, qty: 1 }, async () => (await prisma.invLocationStock.count({ where: { locationId: loc2.id } })) === 0 && (await prisma.invMovement.count({ where: { itemId: A.prod, locationId: loc2.id } as never })) === 0],
    ];
    const fbad: string[] = [];
    for (const [label, kind, payload, still] of forged) {
      const id = await craft(ownerA, kind, payload);
      const x = await exec(OWNER_M, A.ownerId, id);
      if (x.ok || (await status(id)) !== "PENDING" || !(await still())) fbad.push(`${label}: ${JSON.stringify(x).slice(0, 100)} ${await status(id)}`);
    }
    chk("W8.5", "payload ปลอม 5 แบบ (counterId จุดคิวอื่น ×2 · threadParentId ห้องอื่น · contactId ไม่ตรง · toLocationId ระบบอื่น) = กดไม่ผ่าน คง PENDING ไม่มีอะไรถูกเขียน", fbad.length === 0, "0", fbad.join(" | "));

    // กดพร้อมกัน 2 ครั้ง = เขียนครั้งเดียว
    const race = await run(ownerA, "meeting_post_message", { channelId: A.pub, body: "RACE-ONCE" });
    const [r1, r2] = await Promise.all([exec(OWNER_M, A.ownerId, P(race)), exec(OWNER_M, A.ownerId, P(race))]);
    chk("W8.6", "กดยืนยันข้อเสนอเดียวพร้อมกัน 2 ครั้ง = สำเร็จ 1 ครั้ง · ข้อความถูกโพสต์ 1 ข้อความ", [r1, r2].filter((x) => x.ok).length === 1 && (await prisma.meetingMessage.count({ where: { channelId: A.pub, body: "RACE-ONCE" } })) === 1, "1", `${JSON.stringify(r1).slice(0, 80)} | ${JSON.stringify(r2).slice(0, 80)}`);

    // คีย์ API: คีย์กลาง = เท่าเครื่องมือเสนอเขียนมือเดิม (นอก meeting) · คีย์มี scope = ปฏิเสธทั้ง 26 · meeting = ปฏิเสธคีย์ทุกแบบ
    //   คีย์กลางต้องมีแถวจริง: ตั้งแต่รอบแก้ 21 ธ.ค. ข้อเสนอของคีย์ที่ไม่มีแถว (= ถูกลบ) ยืนยันไม่ได้ (key-room-pending.originRevokedNote)
    const gkRow = await prisma.apiKey.create({ data: { tenantId: T, name: "qc-b w8", keyHash: `qc-b-w8-${stamp}`, prefix: "sk_qc_w8" } });
    const gk = actorMod.aiApiKeyActor({ tenantId: T, keyId: gkRow.id, scopes: [], systemId: null });
    const sk = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k-scoped-w8", scopes: ["member.customer.read"], systemId: null });
    const gConv = owner.newConversationId({ tenantId: T, actor: gk });
    const sConv = owner.newConversationId({ tenantId: T, actor: sk });
    await prisma.aiConversation.create({ data: { id: gConv, tenantId: T, title: "qc-b w8 gk" } });
    await prisma.aiConversation.create({ data: { id: sConv, tenantId: T, title: "qc-b w8 sk" } });
    const hand = ta.toolVerdict(gk, "kb_create_article").ok;
    const vMismatch = NEW.filter((n) => (n.startsWith("meeting_") ? ta.toolVerdict(gk, n).ok : ta.toolVerdict(gk, n).ok !== hand) || ta.toolVerdict(sk, n).ok);
    const sBefore = await prisma.aiProposal.count({ where: { tenantId: T, conversationId: sConv } });
    const sOuts = await Promise.all(NEW.map((n) => run(sk, n, {}, sConv)));
    const mOuts = await Promise.all(NEW.filter((n) => n.startsWith("meeting_")).map((n) => run(gk, n, { channelId: A.pub, body: "gk-meeting", name: "gk-room", member: "x" }, gConv)));
    const cpG = await prisma.coupon.create({ data: { tenantId: T, systemId: A.cSys, code: `AGK${stamp}`.toUpperCase(), name: "gk", type: "PERCENT", percent: 5 } });
    const gOuts = [
      await run(gk, "coupon_set_active", { couponId: cpG.id, active: false }, gConv),
      await run(gk, "kb_update_article", { articleId: art.id, title: "AKB-W8-GK" }, gConv),
      await run(gk, "inventory_update_item", { itemId: A.prod, reorderPoint: 3 }, gConv),
      await run(gk, "chat_tag_conversation", { conversationId: A.conv2, tag: "GKTAG" }, gConv),
    ];
    const gkX = await exec(OWNER_M, A.ownerId, P(gOuts[0]!));
    await prisma.apiKey.delete({ where: { id: gkRow.id } });
    chk("W8.7", "คีย์กลาง: ด่านเครื่องมือ = เท่า kb_create_article (เขียนมือเดิม) นอก meeting · meeting = ปฏิเสธ · ข้อเสนอจริง 4 ระบบสร้างได้และเจ้าของกดได้ · คีย์มี scope = ปฏิเสธทั้ง 26 ไม่มีข้อเสนอ",
      hand && vMismatch.length === 0 && sOuts.every(isErr) && (await prisma.aiProposal.count({ where: { tenantId: T, conversationId: sConv } })) === sBefore && mOuts.every(isErr) && gOuts.every((o) => P(o) !== "") && gkX.ok && (await prisma.coupon.findUnique({ where: { id: cpG.id } }))?.active === false,
      "ตามนั้น", `${vMismatch.join(",")} | ${sOuts.filter((o) => !isErr(o)).length} | ${mOuts.filter((o) => !isErr(o)).length} | ${gOuts.map((o) => o.slice(0, 60)).join(" ; ")} | ${JSON.stringify(gkX).slice(0, 80)}`);

    // fix 3: วันพิเศษถูกตั้ง/แก้ระหว่างเสนอกับกด = ปฏิเสธ คง PENDING · ค่าที่คนตั้งไม่ถูกทับ
    const cl1 = await run(ownerA, "booking_add_closure", { unitId: A.bk1, date: day(30), closed: true, note: "AI" });
    await prisma.bookingClosure.create({ data: { tenantId: T, unitId: A.bk1, date: day(30), closed: false, openMin: 600, closeMin: 700, note: "HUMAN" } });
    const cl1X = await exec(OWNER_M, A.ownerId, P(cl1));
    await prisma.bookingClosure.create({ data: { tenantId: T, unitId: A.bk1, date: day(31), closed: true, note: "H1" } });
    const cl2 = await run(ownerA, "booking_add_closure", { unitId: A.bk1, date: day(31), closed: false, open: "09:00", close: "12:00" });
    await prisma.bookingClosure.updateMany({ where: { tenantId: T, unitId: A.bk1, date: day(31) }, data: { note: "H2" } });
    const cl2X = await exec(OWNER_M, A.ownerId, P(cl2));
    const c30 = await prisma.bookingClosure.findFirst({ where: { tenantId: T, unitId: A.bk1, date: day(30) } });
    const c31 = await prisma.bookingClosure.findFirst({ where: { tenantId: T, unitId: A.bk1, date: day(31) } });
    chk("W8.8", "booking_add_closure: มีคนตั้งวันพิเศษ (หรือแก้ของเดิม) หลังเสนอ = ปฏิเสธไทย คง PENDING · ค่าของคนไม่ถูกทับ",
      !!P(cl1) && !cl1X.ok && /[฀-๿]/.test(cl1X.note) && (await status(P(cl1))) === "PENDING" && c30?.note === "HUMAN" && !cl2X.ok && (await status(P(cl2))) === "PENDING" && c31?.note === "H2" && c31.closed === true,
      "ปฏิเสธ", `${JSON.stringify(cl1X).slice(0, 100)} | ${JSON.stringify(cl2X).slice(0, 100)}`);

    // fix 13: ความเคลื่อนไหวสต็อกระหว่างเสนอกับกด ไม่ทำให้ข้อเสนอแก้ข้อมูลเก่า · แต่คนแก้ฟิลด์เดียวกัน = เก่า
    const invSvc = await import("@/lib/modules/inventory/service");
    const mv = await prisma.invItem.create({ data: { tenantId: T, systemId: A.inv, sku: "AMOVE", name: "AITEM-MOVE", onHand: 0 } });
    const u1 = await run(ownerA, "inventory_update_item", { itemId: mv.id, name: "AITEM-MOVE-RENAMED" });
    const upd0 = (await prisma.invItem.findUnique({ where: { id: mv.id } }))!.updatedAt.getTime();
    await invSvc.receive({ tenantId: T, systemId: A.inv }, { itemId: mv.id, qty: 3, costSatang: 100, idempotencyKey: `qc-w8-rcv-${stamp}` });
    const afterMv = (await prisma.invItem.findUnique({ where: { id: mv.id } }))!;
    const u1X = await exec(OWNER_M, A.ownerId, P(u1));
    const u2 = await run(ownerA, "inventory_update_item", { itemId: mv.id, name: "AITEM-MOVE-AI2" });
    await prisma.invItem.update({ where: { id: mv.id }, data: { name: "AITEM-MOVE-HUMAN" } });
    const u2X = await exec(OWNER_M, A.ownerId, P(u2));
    chk("W8.9", "inventory_update_item: รับสต็อกเข้า (แถวสินค้าถูกแตะ — positive control: updatedAt เปลี่ยน) ระหว่างรอ = ยังกดได้ · คนแก้ชื่อระหว่างรอ = เก่า ไม่ทับ",
      afterMv.onHand === 3 && afterMv.updatedAt.getTime() !== upd0 && u1X.ok && !u2X.ok && (await status(P(u2))) === "PENDING" && (await prisma.invItem.findUnique({ where: { id: mv.id } }))?.name === "AITEM-MOVE-HUMAN",
      "ตามนั้น", `${JSON.stringify({ onHand: afterMv.onHand, touched: afterMv.updatedAt.getTime() !== upd0 })} | ${JSON.stringify(u1X).slice(0, 100)} | ${JSON.stringify(u2X).slice(0, 100)}`);

    // fix 4: คีย์ติดป้ายอย่างเดียว (ไม่มี chat.conversation.read) = เสนอไม่ได้ (ไม่พบ ไม่เห็นชื่อ) · กดไม่ได้ · มีคีย์อ่านด้วย = ได้
    const tagOnly = await staff("tagonly", { role: "STAFF", unitAccess: ["*"], permissions: { "chat.conversation.tag": true } });
    const tagRead = await staff("tagread", { role: "STAFF", unitAccess: ["*"], permissions: { "chat.conversation.tag": true, "chat.conversation.read": true } });
    const tp = await run(tagOnly.actor, "chat_tag_conversation", { conversationId: A.conv2, tag: "NOREAD" });
    const tid1 = await craft(tagOnly.actor, "chat_tag", { conversationId: A.conv2, systemId: A.chatSys, tag: "NOREAD", on: true });
    const tx1 = await exec(tagOnly.m, tagOnly.id, tid1);
    const tid2 = await craft(tagRead.actor, "chat_tag", { conversationId: A.conv2, systemId: A.chatSys, tag: "READOK", on: true });
    const tx2 = await exec(tagRead.m, tagRead.id, tid2);
    const tags2 = JSON.stringify((await prisma.chatConversation.findUnique({ where: { id: A.conv2 } }))?.tags ?? []);
    chk("W8.10", "แชท: คีย์ติดป้ายแต่ไม่มี chat.conversation.read = เสนอ 'ไม่พบ' (ไม่มีชื่อลูกค้า) · กด = ปฏิเสธ คง PENDING · มีคีย์อ่าน = กดได้ (positive control)",
      isErr(tp) && !tp.includes("ACHAT-TWO") && !tx1.ok && (await status(tid1)) === "PENDING" && !tags2.includes("NOREAD") && tx2.ok && tags2.includes("READOK"),
      "ตามนั้น", `${tp.slice(0, 80)} | ${JSON.stringify(tx1).slice(0, 80)} | ${JSON.stringify(tx2).slice(0, 80)}`);

    // fix 12: onlyFrom ของ service — สถานะที่ service อ่านไม่ตรง = ไม่เปลี่ยน (ไม่ปลุกนัดที่ถูกยกเลิก) · ไม่ส่ง = พฤติกรรมเดิม (positive control)
    const bkSvc = await import("@/lib/modules/booking/service");
    const qSvc = await import("@/lib/modules/queue/service");
    const apC1 = await prisma.appointment.create({ data: { tenantId: T, unitId: A.bk1, staffId: A.staff1b, serviceId: A.svc1, startAt: at(day(7), "09:00"), endAt: at(day(7), "09:30"), customerName: "ACUST-RACE", customerPhone: "0812345673", status: "CANCELLED" } });
    const rA = await bkSvc.setAppointmentStatus(T, A.bk1, apC1.id, "CONFIRMED", { onlyFrom: ["PENDING"] });
    const stA = (await prisma.appointment.findUnique({ where: { id: apC1.id } }))?.status;
    const rB = await bkSvc.setAppointmentStatus(T, A.bk1, apC1.id, "CONFIRMED");
    const stB = (await prisma.appointment.findUnique({ where: { id: apC1.id } }))?.status;
    const tR = await prisma.queueTicket.create({ data: { tenantId: T, unitId: A.q1, typeId: tyQ1.typeId, businessDate: tyQ1.businessDate, seq: 41, number: "A041", priority: 0, channel: "STAFF", status: "SERVING", counterId: A.c1, calledAt: new Date() } });
    const qA = await qSvc.markDone({ tenantId: T, unitId: A.q1 }, tR.id, undefined, { onlyFrom: ["CALLED"] });
    const qStA = (await prisma.queueTicket.findUnique({ where: { id: tR.id } }))?.status;
    const qC = await qSvc.cancel({ tenantId: T, unitId: A.q1 }, tR.id, "STAFF", undefined, { onlyFrom: ["WAITING"] });
    const qT = await qSvc.transfer({ tenantId: T, unitId: A.q1 }, tR.id, { toCounterId: A.c1b }, undefined, { onlyFrom: ["CALLED"] });
    const qStC = (await prisma.queueTicket.findUnique({ where: { id: tR.id } }))?.status;
    const qB = await qSvc.markDone({ tenantId: T, unitId: A.q1 }, tR.id);
    const qStB = (await prisma.queueTicket.findUnique({ where: { id: tR.id } }))?.status;
    chk("W8.11", "service onlyFrom: นัด CANCELLED + onlyFrom PENDING = ไม่ปลุก · ไม่ส่ง = ปลุกได้แบบเดิม · บัตร SERVING + onlyFrom CALLED (done/cancel/transfer) = BAD_STATE ไม่เปลี่ยน · ไม่ส่ง = DONE แบบเดิม",
      rA.ok === false && stA === "CANCELLED" && rB.ok !== false && stB === "CONFIRMED" && !qA.ok && qStA === "SERVING" && !qC.ok && !qT.ok && qStC === "SERVING" && qB.ok && qStB === "DONE",
      "ตามนั้น", JSON.stringify({ rA, stA, rB: rB.ok, stB, qA: qA.ok, qStA, qC: qC.ok, qT: qT.ok, qStC, qB: qB.ok, qStB }).slice(0, 400));

    // fix 5: บริการไม่พบ / ไม่ได้มาจากแคตตาล็อก / อยู่สาขาที่มองไม่เห็น = ข้อความเดียวกัน
    const svcNoItem = await prisma.bookingService.create({ data: { tenantId: T, unitId: A.bk1, name: "ASVC-NOCAT", durationMin: 30 } });
    const svcBk2 = await prisma.bookingService.create({ data: { tenantId: T, unitId: A.bk2, name: "ASVC-BK2CAT", durationMin: 30, itemId: A.svcItem } });
    const svcStaff = await staff("svcbk1", { role: "STAFF", unitAccess: [A.bk1], permissions: { "booking.service.update": true } });
    const o1 = await run(svcStaff.actor, "booking_set_service_offered", { serviceId: "no-such-service-id", offered: false });
    const o2 = await run(svcStaff.actor, "booking_set_service_offered", { serviceId: svcNoItem.id, offered: false });
    const o3 = await run(svcStaff.actor, "booking_set_service_offered", { serviceId: svcBk2.id, offered: false });
    const o4 = await run(ownerA, "booking_set_service_offered", { serviceId: svcBk2.id, offered: false });
    chk("W8.12", "booking_set_service_offered: ไม่พบ / ไม่ใช่แคตตาล็อก / สาขาที่มองไม่เห็น = ข้อความเดียวกันทุกไบต์ · เจ้าของ (เห็นสาขา) = เสนอได้ (positive control)",
      isErr(o1) && o1 === o2 && o2 === o3 && !o3.includes("BK2") && P(o4) !== "", "เหมือนกัน", `${o1.slice(0, 80)} | ${o2.slice(0, 80)} | ${o3.slice(0, 80)} | ${o4.slice(0, 60)}`);

    // fix 6: โค้ดเฉพาะคนบนการ์ด/ผลลัพธ์ = 2 ตัวแรก + ***
    const pc = await prisma.coupon.create({ data: { tenantId: T, systemId: A.cSys, code: `APMASK${stamp}`.toUpperCase(), name: "mask", type: "FIXED", valueSatang: 1000, perMemberCode: true } });
    const promo = await staff("promo", { role: "STAFF", unitAccess: ["*"], permissions: { "coupon.coupon.toggle": true, "member.promo.manage": true } });
    const pcOut = await run(promo.actor, "coupon_set_active", { couponId: pc.id, active: false });
    const pcX = await exec(promo.m, promo.id, P(pcOut));
    const pcRow = await prisma.aiProposal.findFirst({ where: { id: P(pcOut) }, select: { summary: true, resultNote: true } });
    chk("W8.13", "coupon_set_active โค้ดเฉพาะคน: การ์ด + ผลลัพธ์ไม่มีโค้ดเต็ม (แสดง AP***) · ปิดได้จริง",
      pcX.ok && !!pcRow && !pcRow.summary.includes(pc.code) && pcRow.summary.includes("AP***") && !(pcRow.resultNote ?? "").includes(pc.code) && !pcX.note.includes(pc.code) && (await prisma.coupon.findUnique({ where: { id: pc.id } }))?.active === false,
      "ปิดโค้ด", `${pcRow?.summary.slice(0, 100)} | ${pcX.note}`);

    // fix 15: บันทึกการกระทำมี entity ของแถวที่แตะ
    const logQ = await prisma.aiActionLog.findFirst({ where: { tenantId: T, proposalId: proposalOf.queue_call_next }, select: { entityType: true, entityId: true } });
    const logK = await prisma.aiActionLog.findFirst({ where: { tenantId: T, proposalId: P(kbOk) }, select: { entityType: true, entityId: true } });
    chk("W8.14", "บันทึกการกระทำของชุด B มี entity (เรียกคิว = บัตรที่ถูกเรียก · แก้บทความ = บทความ)", logQ?.entityType === "queue.ticket" && logQ.entityId === A.tWait && logK?.entityType === "kb.article" && logK.entityId === art.id, "มี entity", JSON.stringify({ logQ, logK }), "MINOR");

    // fix 14: สรุปการเลื่อนนัดไม่อ้างว่าไม่มีการแจ้งเลย (กฎอัตโนมัติของร้านยังทำงาน)
    chk("W8.15", "ข้อความเลื่อนนัดบอกว่ากฎอัตโนมัติของร้านยังทำงาน", bs.RESCHEDULE_NOTIFY_NOTE.includes("กฎอัตโนมัติ"), "มี", bs.RESCHEDULE_NOTIFY_NOTE, "MINOR");
  }

  // ─────────────────────────── [W7] กันซ้ำ + ระดับเลขาตอนกด + คีย์ API ───────────────────────────
  console.log("── W7: กันซ้ำ · ระดับเลขา · คีย์ API ──");
  {
    const conv = await convFor(ownerA);
    const before = await prisma.aiProposal.count({ where: { tenantId: T, kind: "chat_tag" } });
    const call = () => tck.withToolCallKey("tc:msg-dup:0", () => run(ownerA, "chat_tag_conversation", { conversationId: A.conv2, tag: "DUP" }, conv));
    const o1 = await call();
    const o2 = await call();
    chk("W7.1", "tool call เดิมซ้ำ (กุญแจเดียวกัน) = ข้อเสนอใบเดียว id เดิม", P(o1) !== "" && P(o1) === P(o2) && (await prisma.aiProposal.count({ where: { tenantId: T, kind: "chat_tag" } })) === before + 1, "1 ใบ", `${P(o1)} ${P(o2)}`);
    // ระดับเลขา READ ในฐาน: ข้อเสนอที่มีอยู่แล้วกดไม่ได้ (คง PENDING)
    await prisma.aiSystemAccess.create({ data: { tenantId: T, module: "kb", level: "READ", setById: A.ownerId } });
    const kbNow = await prisma.kbArticle.findUnique({ where: { id: A.kb } });
    const idR = await craft(ownerA, "kb_update_article", { articleId: A.kb, patch: { title: "LEVEL-READ" }, expectUpdatedAt: kbNow!.updatedAt.toISOString() });
    const xR = await exec(OWNER_M, A.ownerId, idR);
    chk("W7.2", "ระดับเลขา kb = READ (ในฐาน) → กดข้อเสนอแก้บทความ = ปฏิเสธ คง PENDING", !xR.ok && (await status(idR)) === "PENDING" && (await prisma.kbArticle.findUnique({ where: { id: A.kb } }))?.title !== "LEVEL-READ", "ปฏิเสธ", JSON.stringify(xR));
    const gk = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k-gen", scopes: [], systemId: null });
    const keyConv = owner.newConversationId({ tenantId: T, actor: gk });
    await prisma.aiConversation.create({ data: { id: keyConv, tenantId: T, title: "qc-b key" } });
    const gOut = await run(gk, "queue_cancel_ticket", { number: "A002", unitId: A.q1 }, keyConv);
    const mOut = await run(gk, "meeting_post_message", { channelId: A.pub, body: "from key" }, keyConv);
    chk("W7.3", "คีย์ API กลาง: เสนอคิวได้ (ข้อเสนอ รอคนกด) · meeting = ปฏิเสธ", P(gOut) !== "" && isErr(mOut) && (await prisma.meetingMessage.count({ where: { body: "from key" } })) === 0, "ตามนั้น", `${gOut.slice(0, 100)} | ${mOut.slice(0, 100)}`);
    const job = actorMod.aiSystemActor(T, "scheduled-task");
    const jOut = await (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: T, actor: job, conversationId: conv }, "meeting_join_channel", { channelId: A.pub });
    chk("W7.4", "งานภายใน: meeting = ปฏิเสธ", isErr(jOut), "ปฏิเสธ", jOut.slice(0, 100));
    const noConv = await (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: T, actor: ownerA }, "queue_skip_ticket", { number: "A002", unitId: A.q1 });
    chk("W7.5", "ไม่มีบทสนทนา = ไม่สร้างข้อเสนอ (error)", isErr(noConv), "error", noConv.slice(0, 100));
    const plan = await (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: T, actor: ownerA, conversationId: conv }, "propose_plan", { title: "qc", steps: [{ kind: "queue_skip", summary: "x", payload: { ticketId: A.tCalled, unitId: A.q1, expectStatus: "CALLED" } }] });
    const tB = B.tid;
    const ownerB = actorMod.aiMemberActor(tB, B.ownerId, OWNER_M);
    const convB = owner.newConversationId({ tenantId: tB, actor: ownerB });
    await prisma.aiConversation.create({ data: { id: convB, tenantId: tB, title: "qc-b" } });
    const pB = await props.createProposal({ tenantId: tB }, { conversationId: convB, kind: "chat_set_status" as never, summary: "qc", payload: { conversationId: B.conv1, systemId: B.chatSys, status: "RESOLVED", expectStatus: "OPEN" } });
    const xB = await props.executeProposal(OWNER_M as never, { tenantId: tB }, pB.id, { userId: B.ownerId });
    chk("W7.7", "ร้านที่ไม่ได้ตั้งระดับแชท (ค่าเริ่มต้น READ) = ข้อเสนอแชทกดไม่ผ่าน คง PENDING · ห้องไม่เปลี่ยน", !xB.ok && (await prisma.aiProposal.findFirst({ where: { id: pB.id } }))?.status === "PENDING" && (await prisma.chatConversation.findUnique({ where: { id: B.conv1 } }))?.status === "OPEN", "ปฏิเสธ", JSON.stringify(xB));
    chk("W7.6", "propose_plan ที่มีขั้น kind ชุด B = ปฏิเสธ (ทีละใบเท่านั้น)", isErr(plan) && plan.includes("แผนงาน") && (await prisma.aiPlan.count({ where: { tenantId: T } })) === 0, "ปฏิเสธ", plan.slice(0, 160));
  }

  // ─────────────────────────── [W9] ระดับเลขาของแชทภายใน: ค่าเริ่มต้น OFF (มติเจ้าของ) ───────────────────────────
  console.log("── W9: meeting ค่าเริ่มต้น OFF · READ · DRAFT ──");
  {
    const accApi = await import("@/lib/ai/secretary/access");
    const conv = await convFor(ownerA);
    // ระดับจากฐานจริง (getAccess) ส่งเข้า runTool แบบที่ service.sendMessage / route เครื่องมือส่ง
    const runAcc = async (name: string, args: Record<string, unknown>) =>
      (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: T, actor: ownerA, conversationId: conv, access: await accApi.getAccess(T) }, name, args);
    const mtRead = ["meeting_list_channels", "meeting_channel_messages", "meeting_thread", "meeting_channel_members"];
    const mtWrite = NEW.filter((n) => n.startsWith("meeting_"));
    const skillShown = (acc: unknown) => sk.skillsForTenant(["MEETING"]).some((x) => x.id === "meeting" && ta.toolsOfferedTo(ownerA, x.tools, acc as never).length > 0);
    await prisma.meetingMessage.create({ data: { tenantId: T, systemId: A.meetSys, channelId: A.pub, authorUserId: A.ownerId, body: "W9-TEAM-SECRET" } });
    const setLevel = async (level: "OFF" | "READ" | "DRAFT" | null) => {
      await prisma.aiSystemAccess.deleteMany({ where: { tenantId: T, module: "meeting" } });
      if (level) await prisma.aiSystemAccess.create({ data: { tenantId: T, module: "meeting", level, setById: A.ownerId } });
      return accApi.getAccess(T);
    };
    const posted = (body: string) => prisma.meetingMessage.count({ where: { tenantId: T, body } });

    // 1) ไม่มีแถว = ค่าเริ่มต้น OFF
    const d0 = await setLevel(null);
    const r0 = await runAcc("meeting_channel_messages", { channelId: A.pub });
    const w0 = await runAcc("meeting_post_message", { channelId: A.pub, body: "W9-OFF-POST" });
    const id0 = await craft(ownerA, "meeting_post", { systemId: A.meetSys, channelId: A.pub, body: "W9-OFF-EXEC" });
    const x0 = await exec(OWNER_M, A.ownerId, id0);
    chk("W9.1", "ไม่มีแถวระดับ: meeting = OFF · เครื่องมือ meeting ทั้ง 8 ไม่ยื่น · สกิลไม่โผล่ · เรียกตรง (อ่าน/เสนอ) = ปฏิเสธ ไม่มีข้อความทีม ไม่มีข้อเสนอ",
      d0.meeting === "OFF" && ta.toolsOfferedTo(ownerA, [...mtRead, ...mtWrite], d0).length === 0 && !skillShown(d0) && isErr(r0) && !r0.includes("W9-TEAM-SECRET") && isErr(w0) && P(w0) === "",
      "ปฏิเสธ", `${r0.slice(0, 80)} | ${w0.slice(0, 80)}`);
    chk("W9.2", "ไม่มีแถวระดับ: ข้อเสนอ meeting_post ที่มีอยู่แล้ว กดยืนยัน = ปฏิเสธ คง PENDING ไม่โพสต์", !x0.ok && (await status(id0)) === "PENDING" && (await posted("W9-OFF-EXEC")) === 0, "ปฏิเสธ", JSON.stringify(x0));

    // 2) เจ้าของเปิด READ
    const dR = await setLevel("READ");
    const rR = await runAcc("meeting_channel_messages", { channelId: A.pub });
    const wR = await runAcc("meeting_post_message", { channelId: A.pub, body: "W9-READ-POST" });
    const xR = await exec(OWNER_M, A.ownerId, id0);
    chk("W9.3", "meeting = READ: เครื่องมืออ่านยื่น+อ่านได้ · เครื่องมือเสนอไม่ยื่น · เรียกเสนอตรง = ปฏิเสธ",
      ta.toolsOfferedTo(ownerA, mtRead, dR).length === mtRead.length && ta.toolsOfferedTo(ownerA, mtWrite, dR).length === 0 && skillShown(dR) && !isErr(rR) && rR.includes("W9-TEAM-SECRET") && isErr(wR) && P(wR) === "",
      "อ่านได้ เสนอไม่ได้", `${rR.slice(0, 80)} | ${wR.slice(0, 80)}`);
    chk("W9.4", "meeting = READ: กดข้อเสนอโพสต์ที่ค้าง = ปฏิเสธ คง PENDING ไม่โพสต์", !xR.ok && (await status(id0)) === "PENDING" && (await posted("W9-OFF-EXEC")) === 0, "ปฏิเสธ", JSON.stringify(xR));

    // 3) เจ้าของเปิด DRAFT (positive control)
    const dD = await setLevel("DRAFT");
    const wD = await runAcc("meeting_post_message", { channelId: A.pub, body: "W9-DRAFT-POST" });
    const xD = P(wD) ? await exec(OWNER_M, A.ownerId, P(wD)) : { ok: false, note: "no proposal" };
    const xD0 = await exec(OWNER_M, A.ownerId, id0);
    chk("W9.5", "meeting = DRAFT: เครื่องมือทั้ง 8 ยื่น · เสนอโพสต์ → กดยืนยัน → โพสต์จริง · ข้อเสนอที่ค้างจากตอน OFF กดได้แล้ว",
      ta.toolsOfferedTo(ownerA, [...mtRead, ...mtWrite], dD).length === mtRead.length + mtWrite.length && xD.ok && (await posted("W9-DRAFT-POST")) === 1 && xD0.ok && (await posted("W9-OFF-EXEC")) === 1,
      "ทำได้", `${wD.slice(0, 80)} | ${JSON.stringify(xD).slice(0, 80)} | ${JSON.stringify(xD0).slice(0, 80)}`);
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, "จบ", e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 800)}` : String(e));
} finally {
  const models = [
    "aiProposal", "aiPlan", "aiMessage", "aiConversation", "aiUsage", "aiSystemAccess", "aiActionLog",
    "chatConversationEvent", "chatMessage", "chatConversation", "chatContact", "chatSetting",
    "meetingMessage", "meetingChannelMember", "meetingChannel",
    "kbArticle", "couponRedemption", "coupon",
    "invMovement", "invLot", "invLocationStock", "invLocation", "invItem", "invSettings",
    "queueTicketEvent", "queueTicket", "queueDailySequence", "queueCounterType", "queueCounter", "queueType", "queuePolicy",
    "appointmentEvent", "appointmentResource", "appointment", "bookingStaffService", "bookingStaffHours", "bookingStaff", "bookingService", "bookingHours", "bookingClosure",
    "customerTimelineEvent", "customer", "party",
    "appSystemUnit", "appSystem", "businessUnit", "auditLog", "outboxEvent", "appNotification", "membership",
  ];
  const PX = prisma as unknown as Record<string, { deleteMany?: (a: unknown) => Promise<unknown> }>;
  for (let round = 0; round < 3; round++) {
    for (const tid of created.tenants) {
      for (const m of models) {
        try {
          await PX[m]?.deleteMany?.({ where: { tenantId: tid } });
        } catch {
          /* ลำดับ FK — รอบถัดไปเก็บ */
        }
      }
    }
  }
  const left: string[] = [];
  for (const tid of created.tenants) {
    try {
      await prisma.tenant.delete({ where: { id: tid } });
    } catch (e) {
      left.push(`${tid}: ${(e as Error).message.slice(0, 160)}`);
    }
  }
  try {
    await prisma.user.deleteMany({ where: { id: { in: created.users } } });
  } catch (e) {
    left.push(`users: ${(e as Error).message.slice(0, 160)}`);
  }
  chk("CLEANUP", "ลบร้าน/ผู้ใช้ทดสอบครบ", left.length === 0, "0", left.join(" | "), "MAJOR");
  await prisma.$disconnect();
}

const failed = cks.filter((c) => !c.ok);
const bySev = (s: Sev) => failed.filter((c) => c.sev === s).length;
console.log(`\n===== QC AI tools batch B =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${bySev("CRITICAL")} · MAJOR ${bySev("MAJOR")} · MINOR ${bySev("MINOR")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(bySev("CRITICAL") > 0 || bySev("MAJOR") > 0 ? 1 : 0);
