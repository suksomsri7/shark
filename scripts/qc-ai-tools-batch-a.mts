// QC — เครื่องมืออ่านชุด A ของผู้ช่วย AI / MCP (16 ธ.ค. 2026 · ใบงาน wip/mcp-tools-1216)
//
// สัญญาที่ข้อสอบนี้พิสูจน์ (29 เครื่องมืออ่านของ booking · queue · chat · meeting · kb · coupon · inventory):
//   [R0] ทะเบียน   — ครบ 29 ชื่อ · อ่านอย่างเดียว (ไม่ action · toolIsWrite=false) · โมดูลของระดับเลขาถูกต้อง · คำอธิบายอังกฤษ · อยู่ในสกิลพอดี 1 ที่
//   [R1] ข้ามร้าน   — ผู้ถามของร้าน A ใช้ id ของร้าน B ผ่านทุกเครื่องมือ = ไม่พบ · รายการของ A ไม่มีแถวของ B
//   [R2] สิทธิ์    — คีย์เดียวกับประตูเว็บ: แชท = chat.conversation.read · คลัง = canReadInventory (คีย์เขียนคลังก็อ่านได้) ·
//                    แชทภายใน = คนในร้านเท่านั้น · คีย์ API กลาง = เท่าพี่น้องเดิม · คีย์ที่มี scope = ปฏิเสธ · งานภายใน = ปฏิเสธ · ระดับเลขา OFF = ปฏิเสธ ·
//                    แชทภายใน: ไม่มีแถวระดับ = OFF (ไม่ยื่น/ไม่รัน) · เจ้าของเปิด READ = อ่านได้ เสนอไม่ได้
//   [R3] รายแถว    — คนสาขา 1 ไม่เห็นนัด/คิว/ห้องแชทของสาขา 2 · ไม่ใช่สมาชิกห้องส่วนตัว = อ่านไม่ได้ · กิจการคิวแถวเดียวต้องผ่าน lineAccess
//   [R4] ความลับ   — chat_channels ไม่คืน credentials / webhookKey / externalAccountId / widget key · เบอร์ในข้อความแชทถูกปิด · เบอร์นัดตามสิทธิ์
//   [R5] เพดาน     — ค่าเริ่มต้น/สูงสุดของจำนวนแถว · ตัดความยาวข้อความ + บอกว่าถูกตัด
//   [R6] อ่านล้วน  — ไม่ทำเครื่องหมายอ่านแชท · ไม่สร้าง #general ของ Meeting
//
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-ai-tools-batch-a.mts (ฐาน QC เท่านั้น)
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-tools-batch-a"); // 🔴 กัน prod: .env ดิบ = production

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const sk = await import("@/lib/ai/skills");
const ta = await import("@/lib/ai/tool-access");
const actorMod = await import("@/lib/ai/actor");
const rules = await import("@/lib/ai/secretary/access-rules");

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, name: string, ok: boolean, exp: string, act: string, sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — exp ${exp} | act ${act.slice(0, 400)}`}`);
};

const NEW = [
  "booking_list_services", "booking_list_staff", "booking_available_slots", "booking_appointments", "booking_get_appointment", "booking_opening_hours", "booking_closures",
  "queue_board", "queue_setup", "queue_ticket_status", "queue_day_stats",
  "chat_list_conversations", "chat_get_thread", "chat_channels", "chat_business_hours",
  "meeting_list_channels", "meeting_channel_messages", "meeting_thread", "meeting_channel_members",
  "kb_list_articles", "kb_list_categories", "kb_get_article",
  "coupon_list", "coupon_get", "coupon_validate",
  "inventory_search_items", "inventory_get_item", "inventory_item_movements", "inventory_stock_summary",
] as const;
const MODULE_OF: Record<string, string> = Object.fromEntries(NEW.map((n) => [n, n.split("_")[0] === "kb" ? "kb" : n.split("_")[0]]));

type Membership = { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, unknown> };
const member = (tenantId: string, userId: string, m: Membership) => actorMod.aiMemberActor(tenantId, userId, m);
const run = (actor: unknown, tenantId: string, name: string, args: unknown = {}) =>
  (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId, actor }, name, args);
const isErr = (s: string) => {
  try {
    return typeof (JSON.parse(s) as { error?: unknown }).error === "string";
  } catch {
    return false;
  }
};

const stamp = Date.now().toString(36);
const created: { tenants: string[] } = { tenants: [] };
const bkkToday = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

// ─────────────────────────── [R0] ทะเบียน (ไม่แตะฐานข้อมูล) ───────────────────────────
console.log("── R0: ทะเบียน ──");
{
  const reg = tools.toolRegistry();
  const byName = new Map(reg.map((t) => [t.def.name, t]));
  const missing = NEW.filter((n) => !byName.has(n));
  chk("R0.1", "ทะเบียนมีเครื่องมือใหม่ครบ 29 ชื่อ", missing.length === 0 && NEW.length === 29, "0 ขาด", missing.join(","));
  const actions = NEW.filter((n) => byName.get(n)?.action || ta.toolIsWrite(n));
  chk("R0.2", "ทุกตัวอ่านอย่างเดียว (ไม่ action · toolIsWrite=false)", actions.length === 0, "0", actions.join(","));
  const badMod = NEW.filter((n) => ta.toolModuleOf(n) !== MODULE_OF[n] || !rules.isAiModule(MODULE_OF[n]));
  chk("R0.3", "โมดูลของระดับเลขาถูกต้องและอยู่ใน AI_MODULES (meeting เพิ่มใหม่)", badMod.length === 0, "0", badMod.map((n) => `${n}:${ta.toolModuleOf(n)}`).join(","));
  const thai = /[฀-๿]/;
  const thaiDesc = NEW.filter((n) => thai.test((byName.get(n)?.def.description ?? "").replace(/\([^)]*\)/g, "")));
  chk("R0.4", "คำอธิบายเป็นอังกฤษ (ไทยได้เฉพาะคำใบ้ในวงเล็บ)", thaiDesc.length === 0, "0", thaiDesc.join(","));
  let complete = "ok";
  try {
    sk.assertSkillRegistryComplete();
  } catch (e) {
    complete = (e as Error).message.slice(0, 200);
  }
  const homes = NEW.map((n) => [n, sk.SKILLS.filter((s) => s.tools.includes(n)).map((s) => s.id)] as const).filter(([, h]) => h.length !== 1);
  chk("R0.5", "ทุกตัวอยู่ในสกิลพอดี 1 ที่ + ทะเบียนสกิลครบ", complete === "ok" && homes.length === 0, "ok", `${complete} ${JSON.stringify(homes)}`);
  chk("R0.6", "สกิล meeting ผูกระบบ MEETING · coupons ผูก COUPON", sk.skillById("meeting")?.systems?.join() === "MEETING" && sk.skillById("coupons")?.systems?.join() === "COUPON", "ผูก", JSON.stringify([sk.skillById("meeting")?.systems, sk.skillById("coupons")?.systems]));
  const mapped = NEW.filter((n) => !ta.toolIsMapped(n));
  chk("R0.7", "ทุกชื่อรู้จักในตารางสิทธิ์ (toolIsMapped)", mapped.length === 0, "0", mapped.join(","));
}


// ─────────────────────────── [R2p] สิทธิ์ (ตัดสินล้วน — ไม่แตะฐานข้อมูล) ───────────────────────────
console.log("── R2p: สิทธิ์ (ด่านคีย์ ไม่แตะฐาน) ──");
{
  const T = "t-pure";
  const v = (actor: Parameters<typeof ta.toolVerdict>[0], n: string, o: Parameters<typeof ta.toolVerdict>[2] = {}) => ta.toolVerdict(actor, n, o).ok;
  const owner = member(T, "u-owner", { role: "OWNER", unitAccess: ["*"], permissions: {} });
  const chatReader = member(T, "u-chat", { role: "STAFF", unitAccess: ["u1"], permissions: { "chat.conversation.read": true } });
  const none = member(T, "u-none", { role: "STAFF", unitAccess: ["u1"], permissions: {} });
  const noUnit = member(T, "u-nounit", { role: "STAFF", unitAccess: [], permissions: { "chat.conversation.read": true } });
  const invW = member(T, "u-inv", { role: "STAFF", unitAccess: [], permissions: { "inventory.movement.receive": true } });
  const invStar = member(T, "u-inv2", { role: "STAFF", unitAccess: [], permissions: { "inventory.*": true } });
  const gk = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k1", scopes: [], systemId: null });
  const sk2 = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k2", scopes: ["member.customer.read"], systemId: null });
  const bound = actorMod.aiApiKeyActor({ tenantId: T, keyId: "k3", scopes: [], systemId: "sys-1" });
  const job = actorMod.aiSystemActor(T, "scheduled-task");
  const fam = (p: string) => NEW.filter((n) => n.startsWith(p));
  chk("R2p.1", "เจ้าของร้านใช้ได้ทุกตัว", NEW.every((n) => v(owner, n)), "ทุกตัว", NEW.filter((n) => !v(owner, n)).join(","));
  chk("R2p.2", "แชท: ไม่มี chat.conversation.read = ปฏิเสธ · มี = ใช้ได้", fam("chat_").every((n) => !v(none, n) && v(chatReader, n)), "ตามนั้น", "ไม่ตรง");
  chk("R2p.3", "คลัง: ไม่มีคีย์คลัง = ปฏิเสธ · มีแค่ inventory.movement.receive หรือ inventory.* = อ่านได้ (canReadInventory)", fam("inventory_").every((n) => !v(none, n) && v(invW, n) && v(invStar, n)), "ตามนั้น", "ไม่ตรง");
  chk("R2p.4", "ข้อเสนอคลังเดิมไม่เปลี่ยน: inventory.movement.receive อย่างเดียวยังเสนอ inventory_adjust ไม่ได้ (evaluate เดิม)", !v(invW, "inventory_adjust") && v(invW, "inventory_receive"), "ตามเดิม", `${v(invW, "inventory_adjust")}/${v(invW, "inventory_receive")}`);
  chk("R2p.5", "นัด/คิว: คนที่ไม่มีสาขาเลย = ปฏิเสธ (BRANCH) · มีสาขา = ใช้ได้", [...fam("booking_"), ...fam("queue_")].every((n) => !v(noUnit, n) && v(none, n)), "ตามนั้น", "ไม่ตรง");
  chk("R2p.6", "แชทภายใน: คีย์ API ทุกแบบ + งานภายใน = ปฏิเสธ · คนในร้าน = ใช้ได้", fam("meeting_").every((n) => !v(gk, n) && !v(sk2, n) && !v(bound, n) && !v(job, n) && v(none, n)), "ตามนั้น", "ไม่ตรง");
  const sib: Record<string, string> = { booking: "today_appointments", queue: "queue_waiting", chat: "chat_unread_conversations", kb: "kb_search", coupon: "kb_search", inventory: "low_stock" };
  const diff = NEW.filter((n) => !n.startsWith("meeting_") && !n.startsWith("inventory_")).filter((n) => [gk, sk2, bound, job].some((a) => v(a, n) !== v(a, sib[n.split("_")[0]])));
  chk("R2p.7", "คีย์กลาง/คีย์มี scope/คีย์ผูกระบบ/งานภายใน ได้ผลเท่าพี่น้องเดิม (นัด/คิว/แชท/kb/คูปอง · คลังแคบกว่า low_stock ตามหน้าเว็บ)", diff.length === 0, "0", diff.join(","));
  chk("R2p.8", "คีย์ API: คีย์กลาง = ใช้ได้ (นอกจากแชทภายใน) · คีย์มี scope / ผูกระบบ = ปฏิเสธทุกตัว (generalToolGate เดิม)", NEW.filter((n) => !n.startsWith("meeting_")).every((n) => v(gk, n)) && NEW.every((n) => !v(sk2, n) && !v(bound, n)), "ตามนั้น", NEW.filter((n) => v(sk2, n) || v(bound, n)).join(","));
  chk("R2p.9", "งานภายใน (ผู้อ่านสิทธิ์น้อยสุด) = ปฏิเสธนัด/คิว/แชท/คลัง/แชทภายใน", NEW.filter((n) => !n.startsWith("kb_") && !n.startsWith("coupon_")).every((n) => !v(job, n)), "ปฏิเสธ", NEW.filter((n) => v(job, n)).join(","));
  const lv = rules.accessFromRows([{ module: "meeting", level: "OFF" }, { module: "booking", level: "READ" }, { module: "inventory", level: "OFF" }, { module: "chat", level: "OFF" }]);
  chk("R2p.10", "ระดับเลขา: meeting/inventory/chat OFF = ปฏิเสธ · booking READ = เครื่องมืออ่านยังใช้ได้ · ค่าเริ่มต้น chat READ = ใช้ได้", fam("meeting_").every((n) => !v(none, n, { access: lv })) && fam("inventory_").every((n) => !v(owner, n, { access: lv })) && fam("chat_").every((n) => !v(owner, n, { access: lv })) && fam("booking_").every((n) => v(owner, n, { access: lv })) && fam("chat_").every((n) => v(owner, n, { access: rules.accessFromRows([]) })), "ตามนั้น", "ไม่ตรง");
  const offered = ta.toolsOfferedTo(none, [...NEW]);
  chk("R2p.11", "รายการที่ยื่นให้คนไม่มีสิทธิ์แชท/คลัง ไม่มีเครื่องมือแชท/คลัง", !offered.some((n) => n.startsWith("chat_") || n.startsWith("inventory_")) && offered.includes("booking_appointments"), "ไม่มี", offered.join(","));
  const fake = await run({ kind: "system", tenantId: T, job: "scheduled-task" }, T, "kb_list_articles", {});
  chk("R2p.12", "actor ปลอม (เขียน object เอง) = ปฏิเสธก่อนแตะฐาน", isErr(fake), "ปฏิเสธ", fake.slice(0, 100));
  const cross = await run(owner, "t-other", "kb_list_articles", {});
  chk("R2p.13", "actor คนละร้านกับ ctx.tenantId = ปฏิเสธก่อนแตะฐาน", isErr(cross), "ปฏิเสธ", cross.slice(0, 100));
}

// ─────────────────────────── ตั้งข้อมูล 2 ร้าน ───────────────────────────
type Seed = {
  tid: string; uA1: string; uA2: string; qA1: string; qA2: string; svc1: string; svc2: string; staff1: string;
  appt1: string; appt2: string; conv1: string; conv2: string; convNull: string; chatSys: string;
  meetSys: string; pubCh: string; privCh: string; privMsg: string; pubMsg: string; kb: string; kbLong: string; coupon: string; inv: string; item: string;
  ticketA1: string; ticketA2: string;
};
async function seed(tag: string, rich: boolean): Promise<Seed> {
  const t = await prisma.tenant.create({ data: { name: `QC batchA ${tag}`, slug: `qc-ba-${tag.toLowerCase()}-${stamp}` } });
  created.tenants.push(t.id);
  const tid = t.id;
  const unit = (type: "BOOKING" | "QUEUE", n: string) => prisma.businessUnit.create({ data: { tenantId: tid, type, name: `${tag}-${n}`, slug: `ba-${tag.toLowerCase()}-${n.toLowerCase()}-${stamp}` } });
  const [uA1, uA2, qA1, qA2] = await Promise.all([unit("BOOKING", "BK1"), unit("BOOKING", "BK2"), unit("QUEUE", "Q1"), unit("QUEUE", "Q2")]);
  // นัด
  const svc1 = await prisma.bookingService.create({ data: { tenantId: tid, unitId: uA1.id, name: `${tag}SVC-ONE`, durationMin: 30, priceSatang: 50000, depositSatang: 10000 } });
  const svc2 = await prisma.bookingService.create({ data: { tenantId: tid, unitId: uA2.id, name: `${tag}SVC-TWO`, durationMin: 30, priceSatang: 70000 } });
  const staff1 = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: uA1.id, name: `${tag}STAFF-ONE` } });
  const staff2 = await prisma.bookingStaff.create({ data: { tenantId: tid, unitId: uA2.id, name: `${tag}STAFF-TWO` } });
  const day = bkkToday;
  const appt1 = await prisma.appointment.create({ data: { tenantId: tid, unitId: uA1.id, staffId: staff1.id, serviceId: svc1.id, startAt: at(day, "10:00"), endAt: at(day, "10:30"), customerName: `${tag}CUST-ONE`, customerPhone: "081-234-5678", priceSatang: 50000 } });
  const appt2 = await prisma.appointment.create({ data: { tenantId: tid, unitId: uA2.id, staffId: staff2.id, serviceId: svc2.id, startAt: at(day, "11:00"), endAt: at(day, "11:30"), customerName: `${tag}CUST-TWO`, customerPhone: "089-111-2222", priceSatang: 70000 } });
  if (rich) {
    // 35 นัดในสาขา 1 (พรุ่งนี้) — ทดสอบเพดาน
    const tomorrow = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    await prisma.appointment.createMany({
      data: Array.from({ length: 35 }, (_, i) => ({ tenantId: tid, unitId: uA1.id, staffId: staff1.id, serviceId: svc1.id, startAt: at(tomorrow, `${String(8 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`), endAt: at(tomorrow, "23:00"), customerName: `${tag}BULK-${i}`, customerPhone: `0800000${String(i).padStart(3, "0")}` })),
    });
  }
  // คิว
  const { businessDateOf } = await import("@/lib/modules/queue/service");
  const bd = businessDateOf();
  const ty1 = await prisma.queueType.create({ data: { tenantId: tid, unitId: qA1.id, code: "GENERAL", name: `${tag}TYPE-Q1`, prefix: "A" } });
  const ty2 = await prisma.queueType.create({ data: { tenantId: tid, unitId: qA2.id, code: "GENERAL", name: `${tag}TYPE-Q2`, prefix: "Z" } });
  const ticketA1 = `${tag === "A" ? "A" : "K"}001`;
  const ticketA2 = `${tag === "A" ? "Z" : "Y"}009`;
  await prisma.queueTicket.create({ data: { tenantId: tid, unitId: qA1.id, typeId: ty1.id, businessDate: bd, seq: 1, number: ticketA1, priority: 0, channel: "STAFF", contactName: `${tag}QNAME-ONE` } });
  await prisma.queueTicket.create({ data: { tenantId: tid, unitId: qA2.id, typeId: ty2.id, businessDate: bd, seq: 9, number: ticketA2, priority: 0, channel: "STAFF", contactName: `${tag}QNAME-TWO` } });
  // แชทลูกค้า
  const chatSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "CHAT", name: `${tag} แชท` } });
  await prisma.chatChannelConnection.create({
    data: { tenantId: tid, systemId: chatSys.id, type: "LINE", displayName: `${tag}LINE-OA`, externalAccountId: `EXTACC${tag}${stamp}`, credentials: { secret: `SECRETTOKEN${tag}${stamp}` }, publicKeyPrefix: `PUBKEY${tag}`, publicKeyHash: `HASH${tag}${stamp}` },
  });
  const contact = (n: string) => prisma.chatContact.create({ data: { tenantId: tid, systemId: chatSys.id, channel: "WEBCHAT", externalUserId: `ext-${n}-${stamp}`, displayName: `${tag}CHATCUST-${n}`, phone: "0898765432" } });
  const [c1, c2, c3] = await Promise.all([contact("ONE"), contact("TWO"), contact("NULL")]);
  const conv = (c: { id: string }, unitId: string | null, unread: number) => prisma.chatConversation.create({ data: { tenantId: tid, systemId: chatSys.id, channel: "WEBCHAT", contactId: c.id, unitId, staffUnreadCount: unread, lastMessageAt: new Date(), lastMessagePreview: "โทร 0898765432 นะคะ" } });
  const conv1 = await conv(c1, uA1.id, 3);
  const conv2 = await conv(c2, uA2.id, 1);
  const convNull = await conv(c3, null, 0);
  await prisma.chatMessage.create({ data: { tenantId: tid, systemId: chatSys.id, conversationId: conv1.id, direction: "IN", body: `${tag}MSGBODY ติดต่อ 0898765432 หรือ a.b@example.com ${"ยาว".repeat(300)}` } });
  if (rich) {
    await prisma.chatMessage.createMany({ data: Array.from({ length: 40 }, (_, i) => ({ tenantId: tid, systemId: chatSys.id, conversationId: conv1.id, direction: "OUT" as const, body: `reply ${i}`, createdAt: new Date(Date.now() + (i + 1) * 1000) })) });
  }
  await prisma.chatMessage.create({ data: { tenantId: tid, systemId: chatSys.id, conversationId: conv2.id, direction: "IN", body: `${tag}SECONDBRANCHMSG โทร 0898765432 หรือ a.b@example.com` } });
  // แชทภายใน
  const meetSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "MEETING", name: `${tag} ทีม` } });
  const pubCh = await prisma.meetingChannel.create({ data: { tenantId: tid, systemId: meetSys.id, name: `${tag}pub-room`, kind: "PUBLIC", createdByUserId: `u-in-${tag}` } });
  const privCh = await prisma.meetingChannel.create({ data: { tenantId: tid, systemId: meetSys.id, name: `${tag}priv-room`, kind: "PRIVATE", createdByUserId: `u-in-${tag}` } });
  await prisma.meetingChannelMember.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: privCh.id, userId: `u-in-${tag}`, isAdmin: true } });
  await prisma.meetingChannelMember.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: pubCh.id, userId: `u-in-${tag}` } });
  const privMsg = await prisma.meetingMessage.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: privCh.id, authorUserId: `u-in-${tag}`, body: `${tag}PRIVATE-SECRET-BODY` } });
  await prisma.meetingMessage.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: privCh.id, authorUserId: `u-in-${tag}`, body: `${tag}PRIVATE-REPLY`, threadParentId: privMsg.id } });
  await prisma.meetingMessage.update({ where: { id: privMsg.id }, data: { replyCount: 1 } });
  const pubMsg = await prisma.meetingMessage.create({ data: { tenantId: tid, systemId: meetSys.id, channelId: pubCh.id, authorUserId: `u-in-${tag}`, body: `${tag}PUBLIC-BODY` } });
  if (rich) {
    await prisma.meetingMessage.createMany({ data: Array.from({ length: 30 }, (_, i) => ({ tenantId: tid, systemId: meetSys.id, channelId: privCh.id, authorUserId: `u-in-${tag}`, body: `m${i}`, createdAt: new Date(Date.now() + (i + 1) * 1000) })) });
  }
  // คลังความรู้
  const kb = await prisma.kbArticle.create({ data: { tenantId: tid, title: `${tag}KB-TITLE`, body: `${tag}KB-BODY นโยบาย`, category: `${tag}CAT` } });
  const kbLong = await prisma.kbArticle.create({ data: { tenantId: tid, title: `${tag}KB-LONG`, body: "ก".repeat(7000) } });
  // คูปอง
  const cSys = await prisma.appSystem.create({ data: { tenantId: tid, type: "COUPON", name: `${tag} คูปอง` } });
  const coupon = await prisma.coupon.create({ data: { tenantId: tid, systemId: cSys.id, code: `${tag}SAVE${stamp}`.toUpperCase(), name: `${tag}COUPON-NAME`, type: "PERCENT", percent: 10, minSpendSatang: 10000 } });
  await prisma.coupon.create({ data: { tenantId: tid, systemId: cSys.id, code: `${tag}PERSONAL${stamp}`.toUpperCase(), name: `${tag}PERSONAL`, type: "FIXED", valueSatang: 5000, perMemberCode: true } });
  // คลัง
  const inv = await prisma.appSystem.create({ data: { tenantId: tid, type: "INVENTORY", name: `${tag} คลัง` } });
  const item = await prisma.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `${tag}SKU1`, name: `${tag}ITEM-ONE`, onHand: 7, costSatang: 1500, reorderPoint: 10 } });
  await prisma.invMovement.createMany({
    data: Array.from({ length: rich ? 55 : 1 }, (_, i) => ({ tenantId: tid, systemId: inv.id, itemId: item.id, type: "IN" as const, qtyDelta: 1, balanceAfter: i + 1, idempotencyKey: `ba-${tag}-${stamp}-${i}`, note: `${tag}MOVE-${i}` })),
  });
  return {
    tid, uA1: uA1.id, uA2: uA2.id, qA1: qA1.id, qA2: qA2.id, svc1: svc1.id, svc2: svc2.id, staff1: staff1.id, appt1: appt1.id, appt2: appt2.id,
    conv1: conv1.id, conv2: conv2.id, convNull: convNull.id, chatSys: chatSys.id, meetSys: meetSys.id, pubCh: pubCh.id, privCh: privCh.id, privMsg: privMsg.id, pubMsg: pubMsg.id,
    kb: kb.id, kbLong: kbLong.id, coupon: coupon.code, inv: inv.id, item: item.id, ticketA1, ticketA2,
  };
}

// ฐาน QC ต้องมีคอลัมน์ที่โค้ดสาขานี้อ่าน (svc_b · chat_conversation_hide · secretary_bizprofile) — ไม่มี = ข้ามส่วนที่แตะฐาน (แจ้งเป็น MAJOR ไม่ใช่ผ่านเงียบ)
const lag = await prisma.$queryRaw<{ t: string; c: string }[]>`
  SELECT x.t, x.c FROM (VALUES ('Tenant','businessType'), ('Appointment','kind'), ('ChatConversation','hiddenAt'), ('BusinessUnit','sortOrder')) AS x(t, c)
  WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns ic WHERE ic.table_name = x.t AND ic.column_name = x.c)`;
if (lag.length > 0) {
  chk("DB-SCHEMA", `ฐาน QC ตามสคีมาไม่ทัน (ขาด ${lag.map((r) => `${r.t}.${r.c}`).join(", ")}) — R1/R3–R6 ไม่ได้รัน`, false, "ฐานตรงสคีมา", "ไม่ตรง", "MAJOR");
  await prisma.$disconnect();
} else try {
  const A = await seed("A", true);
  const B = await seed("B", false);
  const OWNER = (t: string) => member(t, `u-owner-${t}`, { role: "OWNER", unitAccess: ["*"], permissions: {} });
  const ownerA = OWNER(A.tid);
  const branch1 = member(A.tid, "u-branch1", { role: "STAFF", unitAccess: [A.uA1, A.qA1], permissions: { "chat.conversation.read": true } });
  const noPerm = member(A.tid, "u-noperm", { role: "STAFF", unitAccess: [A.uA1, A.qA1], permissions: {} });
  const invWriter = member(A.tid, "u-invwriter", { role: "STAFF", unitAccess: [], permissions: { "inventory.movement.receive": true } });
  const inRoom = member(A.tid, "u-in-A", { role: "STAFF", unitAccess: [], permissions: {} });
  const outRoom = member(A.tid, "u-out-A", { role: "STAFF", unitAccess: [], permissions: {} });
  const generalKey = actorMod.aiApiKeyActor({ tenantId: A.tid, keyId: "k-general", scopes: [], systemId: null });
  const scopedKey = actorMod.aiApiKeyActor({ tenantId: A.tid, keyId: "k-scoped", scopes: ["member.customer.read"], systemId: null });
  const job = actorMod.aiSystemActor(A.tid, "scheduled-task");

  // ─────────────────────────── [R1] ข้ามร้าน ───────────────────────────
  console.log("── R1: ข้ามร้าน ──");
  {
    const probes: [string, Record<string, unknown>][] = [
      ["booking_get_appointment", { appointmentId: B.appt1 }],
      ["booking_available_slots", { serviceId: B.svc1, date: bkkToday }],
      ["booking_list_services", { unitId: B.uA1 }],
      ["booking_opening_hours", { unitId: B.uA1 }],
      ["queue_board", { unitId: B.qA1 }],
      ["chat_get_thread", { conversationId: B.conv1 }],
      ["meeting_channel_messages", { channelId: B.pubCh }],
      ["meeting_thread", { messageId: B.privMsg }],
      ["meeting_channel_members", { channelId: B.privCh }],
      ["kb_get_article", { articleId: B.kb }],
      ["coupon_get", { code: B.coupon }],
      ["inventory_get_item", { itemId: B.item }],
      ["inventory_item_movements", { itemId: B.item }],
      ["chat_list_conversations", { systemId: B.chatSys }],
      ["inventory_search_items", { systemId: B.inv }],
    ];
    const leaks: string[] = [];
    for (const [name, args] of probes) {
      const actor = name.startsWith("meeting_") ? member(A.tid, "u-in-B", { role: "OWNER", unitAccess: ["*"], permissions: {} }) : ownerA;
      const out = await run(actor, A.tid, name, args);
      if (!isErr(out) || /BCUST|BSVC|BKB-|BCHAT|BPRIV|BPUBLIC|BITEM|BMOVE|BMSG|BCOUPON/.test(out)) leaks.push(`${name}: ${out.slice(0, 120)}`);
    }
    chk("R1.1", "id ของร้าน B ผ่าน 15 ทาง = ปฏิเสธ/ไม่พบ ทุกทาง (แม้ผู้ถามเป็นเจ้าของร้าน A · meeting ใช้ userId เดียวกับสมาชิกห้องของร้าน B)", leaks.length === 0, "0", leaks.join(" | "));
    const cv = JSON.parse(await run(ownerA, A.tid, "coupon_validate", { code: B.coupon, amountBaht: 500 })) as { ใช้ได้?: boolean };
    chk("R1.2", "coupon_validate โค้ดของร้าน B = ใช้ไม่ได้ (ไม่พบ)", cv.ใช้ได้ === false, "false", JSON.stringify(cv));
    const lists = await Promise.all(
      ["booking_appointments", "booking_list_services", "queue_board", "chat_list_conversations", "kb_list_articles", "coupon_list", "inventory_search_items", "inventory_stock_summary", "queue_day_stats", "booking_closures"].map((n) => run(ownerA, A.tid, n, {})),
    );
    const mixed = lists.filter((o) => /BCUST|BSVC|BTYPE|BCHATCUST|BKB-|BCOUPON|BITEM/.test(o));
    chk("R1.3", "รายการของเจ้าของร้าน A ไม่มีแถวของร้าน B (10 เครื่องมือรายการ)", mixed.length === 0, "0", mixed.map((m) => m.slice(0, 100)).join(" | "));
    const qb = await run(ownerA, A.tid, "queue_ticket_status", { number: "K001" });
    chk("R1.4", "queue_ticket_status หมายเลขบัตรของร้าน B = ไม่พบ", !qb.includes("BQNAME"), "ไม่พบ", qb.slice(0, 120));
    const mlB = await run(member(A.tid, "u-in-B", { role: "STAFF", unitAccess: [], permissions: {} }), A.tid, "meeting_list_channels", {});
    chk("R1.5", "meeting_list_channels ในร้าน A ด้วย userId ที่เป็นสมาชิกห้องส่วนตัวของร้าน B = ไม่เห็นห้องของ B", !mlB.includes("Bpriv-room") && !mlB.includes("Bpub-room"), "ไม่เห็น", mlB.slice(0, 200));
  }

  // ─────────────────────────── [R2] สิทธิ์ ───────────────────────────
  console.log("── R2: สิทธิ์ ──");
  {
    const v = (actor: Parameters<typeof ta.toolVerdict>[0], n: string) => ta.toolVerdict(actor, n).ok;
    const chatNames = NEW.filter((n) => n.startsWith("chat_"));
    const invNames = NEW.filter((n) => n.startsWith("inventory_"));
    chk("R2.1", "ไม่มี chat.conversation.read = ปฏิเสธเครื่องมือแชททั้ง 4 (ทั้ง verdict และ runTool)", chatNames.every((n) => !v(noPerm, n)) && isErr(await run(noPerm, A.tid, "chat_list_conversations", {})), "ปฏิเสธ", "ผ่าน");
    chk("R2.2", "มี chat.conversation.read = ใช้ได้ (positive control)", chatNames.every((n) => v(branch1, n)) && !isErr(await run(branch1, A.tid, "chat_list_conversations", {})), "ใช้ได้", "ปฏิเสธ");
    chk("R2.3", "ไม่มีคีย์คลังเลย = ปฏิเสธเครื่องมือคลังทั้ง 4", invNames.every((n) => !v(noPerm, n)) && isErr(await run(noPerm, A.tid, "inventory_stock_summary", {})), "ปฏิเสธ", "ผ่าน");
    const invOut = await run(invWriter, A.tid, "inventory_search_items", {});
    chk("R2.4", "มีแค่ inventory.movement.receive = อ่านคลังได้ (canReadInventory ตัวเดียวกับหน้าเว็บ)", invNames.every((n) => v(invWriter, n)) && invOut.includes("AITEM-ONE"), "ใช้ได้", invOut.slice(0, 120));
    const memberNames = NEW.filter((n) => n.startsWith("meeting_"));
    chk("R2.5", "แชทภายใน: คีย์ API กลาง/คีย์มี scope/งานภายใน = ปฏิเสธ · คนในร้าน = ใช้ได้", memberNames.every((n) => !v(generalKey, n) && !v(scopedKey, n) && !v(job, n) && v(outRoom, n)), "ตามนั้น", "ไม่ตรง");
    // คีย์ API กลาง = เท่ากับพี่น้องเดิมของโมดูลเดียวกัน (ไม่หลวมกว่า/ไม่แคบกว่า)
    const sib: Record<string, string> = { booking: "today_appointments", queue: "queue_waiting", chat: "chat_unread_conversations", kb: "kb_search", coupon: "kb_search", inventory: "low_stock" };
    const diff = NEW.filter((n) => !n.startsWith("meeting_")).filter((n) => v(generalKey, n) !== v(generalKey, sib[n.split("_")[0]]) || v(scopedKey, n) !== v(scopedKey, sib[n.split("_")[0]]));
    chk("R2.6", "คีย์ API (กลาง/มี scope) ได้ผลเท่าพี่น้องเดิม (today_appointments · queue_waiting · chat_unread_conversations · kb_search · low_stock)", diff.length === 0, "0", diff.join(","));
    chk("R2.7", "คีย์ API ที่มี scope ของโมดูลอื่น = ปฏิเสธทุกตัว", NEW.every((n) => !v(scopedKey, n)), "ปฏิเสธ", NEW.filter((n) => v(scopedKey, n)).join(","));
    const jobOk = NEW.filter((n) => v(job, n) && !n.startsWith("kb_") && !n.startsWith("coupon_"));
    chk("R2.8", "งานภายใน (scheduled-task · ผู้อ่านสิทธิ์น้อยสุด) = ปฏิเสธนัด/คิว/แชท/คลัง/แชทภายใน (เหลือเฉพาะ OPEN แบบ kb_search)", jobOk.length === 0, "0", jobOk.join(","));
    const gk = await run(generalKey, A.tid, "booking_appointments", {});
    chk("R2.9", "คีย์ API กลางอ่านนัดได้ทั้งร้าน (เหมือน today_appointments / REST appointments รุ่นเดิม)", gk.includes("ACUST-ONE") && gk.includes("ACUST-TWO"), "เห็นทั้งสองสาขา", gk.slice(0, 160));
    const off = rules.accessFromRows([{ module: "meeting", level: "OFF" }, { module: "booking", level: "READ" }, { module: "inventory", level: "OFF" }]);
    chk("R2.10", "ระดับเลขา: meeting OFF = ปฏิเสธ · booking READ = อ่านยังได้ · inventory OFF = ปฏิเสธ", memberNames.every((n) => !ta.toolVerdict(inRoom, n, { access: off }).ok) && ta.toolVerdict(ownerA, "booking_appointments", { access: off }).ok && !ta.toolVerdict(ownerA, "inventory_get_item", { access: off }).ok, "ตามนั้น", "ไม่ตรง");
    const offered = ta.toolsOfferedTo(noPerm, [...NEW]);
    chk("R2.11", "รายการที่ยื่นให้คนไม่มีสิทธิ์แชท/คลัง ไม่มีเครื่องมือแชท/คลัง (ไม่ชวนเรียกสิ่งที่โดนปฏิเสธ)", !offered.some((n) => n.startsWith("chat_") || n.startsWith("inventory_")) && offered.includes("booking_appointments"), "ไม่มี", offered.join(","));
    // MCP ▸ มติเจ้าของ: เลขาไม่อ่านแชทภายในจนกว่าเจ้าของร้านจะเปิด — ค่าเริ่มต้น meeting = OFF (ระดับจากฐานจริง ผ่าน getAccess แบบที่ service/route ใช้) ◂
    const accApi = await import("@/lib/ai/secretary/access");
    const runAcc = (actor: unknown, name: string, args: unknown, access: unknown) =>
      (tools.runTool as unknown as (c: unknown, n: string, a: unknown) => Promise<string>)({ tenantId: A.tid, actor, access }, name, args);
    const mtWrite = ["meeting_post_message", "meeting_create_channel", "meeting_join_channel", "meeting_invite_member"];
    const skillOffered = (acc: unknown) => sk.skillsForTenant(["MEETING"]).some((s) => s.id === "meeting" && ta.toolsOfferedTo(inRoom, s.tools, acc as never).length > 0);
    await prisma.aiSystemAccess.deleteMany({ where: { tenantId: A.tid, module: "meeting" } });
    const d0 = await accApi.getAccess(A.tid);
    const off0 = [await runAcc(inRoom, "meeting_channel_messages", { channelId: A.privCh }, d0), await runAcc(inRoom, "meeting_thread", { messageId: A.privMsg }, d0), await runAcc(inRoom, "meeting_list_channels", {}, d0)];
    chk("R2.12", "ไม่มีแถวระดับ (ค่าเริ่มต้น) meeting = OFF: ไม่ยื่นเครื่องมือ/สกิล meeting · สมาชิกห้องเรียกตรง = ปฏิเสธ ไม่มีข้อความ",
      d0.meeting === "OFF" && ta.toolsOfferedTo(inRoom, [...memberNames, ...mtWrite], d0).length === 0 && !skillOffered(d0) && off0.every((o) => isErr(o) && !o.includes("PRIVATE-SECRET") && !o.includes("Apriv-room")),
      "ปฏิเสธ", `${d0.meeting} ${off0.map((o) => o.slice(0, 60)).join(" | ")}`);
    chk("R2.13", "ค่าเริ่มต้นของโมดูลอื่นไม่เปลี่ยน (booking DRAFT · chat READ) — booking_appointments ยังใช้ได้", d0.booking === "DRAFT" && d0.chat === "READ" && !isErr(await runAcc(ownerA, "booking_appointments", {}, d0)), "ตามนั้น", JSON.stringify({ b: d0.booking, c: d0.chat }));
    await prisma.aiSystemAccess.create({ data: { tenantId: A.tid, module: "meeting", level: "READ", setById: `u-owner-${A.tid}` } });
    const dR = await accApi.getAccess(A.tid);
    const rMsgs = await runAcc(inRoom, "meeting_channel_messages", { channelId: A.privCh }, dR);
    const rThread = await runAcc(inRoom, "meeting_thread", { messageId: A.privMsg }, dR);
    chk("R2.14", "เจ้าของเปิด meeting = READ: เครื่องมืออ่าน 4 ตัวยื่น+อ่านได้ (สมาชิกห้อง) · เครื่องมือเสนอ 4 ตัว ไม่ยื่น/ปฏิเสธ · สกิลโผล่",
      dR.meeting === "READ" && ta.toolsOfferedTo(inRoom, memberNames, dR).length === memberNames.length && ta.toolsOfferedTo(inRoom, mtWrite, dR).length === 0 && mtWrite.every((n) => !ta.toolVerdict(inRoom, n, { access: dR }).ok) &&
        skillOffered(dR) && !isErr(rMsgs) && rThread.includes("PRIVATE-REPLY"),
      "อ่านได้ เสนอไม่ได้", `${rMsgs.slice(0, 80)} | ${rThread.slice(0, 80)}`);
    chk("R2.15", "meeting = READ ไม่เปิดช่องให้คนนอกห้อง: ไม่ใช่สมาชิกห้องส่วนตัว = ยังอ่านไม่ได้", isErr(await runAcc(outRoom, "meeting_channel_messages", { channelId: A.privCh }, dR)), "ปฏิเสธ", "อ่านได้");
    await prisma.aiSystemAccess.deleteMany({ where: { tenantId: A.tid, module: "meeting" } });
  }

  // ─────────────────────────── [R3] รายแถว ───────────────────────────
  console.log("── R3: รายแถว ──");
  {
    const ap = await run(branch1, A.tid, "booking_appointments", {});
    chk("R3.1", "คนสาขา 1 เห็นนัดสาขา 1 ไม่เห็นสาขา 2", ap.includes("ACUST-ONE") && !ap.includes("ACUST-TWO"), "เฉพาะสาขา 1", ap.slice(0, 200));
    chk("R3.2", "คนสาขา 1 ขอนัดของสาขา 2 ด้วย id = ไม่พบ", isErr(await run(branch1, A.tid, "booking_get_appointment", { appointmentId: A.appt2 })), "ไม่พบ", "เห็น");
    chk("R3.3", "คนสาขา 1 กรอง unitId สาขา 2 = ไม่ได้ (ตัวกรองไม่ใช่ใบผ่าน)", isErr(await run(branch1, A.tid, "booking_appointments", { unitId: A.uA2 })) && isErr(await run(branch1, A.tid, "booking_available_slots", { serviceId: A.svc2, date: bkkToday })), "ปฏิเสธ", "ผ่าน");
    const qb = await run(branch1, A.tid, "queue_board", {});
    chk("R3.4", "กระดานคิว: เห็นจุดคิว 1 ไม่เห็นจุดคิว 2", qb.includes("A-Q1") && !qb.includes("A-Q2") && qb.includes(A.ticketA1) && !qb.includes(A.ticketA2), "เฉพาะ Q1", qb.slice(0, 200));
    const qt = await run(branch1, A.tid, "queue_ticket_status", { number: A.ticketA2 });
    chk("R3.5", "บัตรคิวของจุดคิว 2 = ไม่พบสำหรับคนสาขา 1 · เจ้าของเห็น", !qt.includes("AQNAME-TWO") && (await run(ownerA, A.tid, "queue_ticket_status", { number: A.ticketA2 })).includes("AQNAME-TWO"), "ไม่พบ/เห็น", qt.slice(0, 160));
    const cl = await run(branch1, A.tid, "chat_list_conversations", {});
    chk("R3.6", "ห้องแชท: คนสาขา 1 เห็นห้องสาขา 1 + ห้องไม่ผูกสาขา ไม่เห็นห้องสาขา 2 (unitAccessWhere)", cl.includes("ACHATCUST-ONE") && cl.includes("ACHATCUST-NULL") && !cl.includes("ACHATCUST-TWO"), "ตามนั้น", cl.slice(0, 240));
    const ct = await run(branch1, A.tid, "chat_get_thread", { conversationId: A.conv2 });
    chk("R3.7", "อ่านห้องแชทสาขา 2 ด้วย id = ไม่พบ (canAccessConvUnit)", isErr(ct) && !ct.includes("SECONDBRANCHMSG"), "ไม่พบ", ct.slice(0, 120));
    const outMsgs = await run(outRoom, A.tid, "meeting_channel_messages", { channelId: A.privCh });
    const outThread = await run(outRoom, A.tid, "meeting_thread", { messageId: A.privMsg });
    const outMembers = await run(outRoom, A.tid, "meeting_channel_members", { channelId: A.privCh });
    chk("R3.8", "ไม่ใช่สมาชิกห้องส่วนตัว = อ่านข้อความ/เธรด/สมาชิกไม่ได้", [outMsgs, outThread, outMembers].every((o) => isErr(o) && !o.includes("PRIVATE-SECRET")), "ปฏิเสธ", `${outMsgs.slice(0, 80)} | ${outThread.slice(0, 80)}`);
    const outList = await run(outRoom, A.tid, "meeting_list_channels", {});
    chk("R3.9", "ไม่ใช่สมาชิก: รายการห้องไม่มีห้องส่วนตัว แต่มีห้องสาธารณะ (listVisibleChannels)", !outList.includes("Apriv-room") && outList.includes("Apub-room"), "ตามนั้น", outList.slice(0, 200));
    chk("R3.10", "ห้องสาธารณะที่ยังไม่เข้าร่วม = ยังอ่านข้อความไม่ได้ (หน้าเว็บให้กดเข้าร่วมก่อน)", isErr(await run(outRoom, A.tid, "meeting_channel_messages", { channelId: A.pubCh })), "ปฏิเสธ", "อ่านได้");
    const inMsgs = await run(inRoom, A.tid, "meeting_channel_messages", { channelId: A.privCh });
    const inThread = await run(inRoom, A.tid, "meeting_thread", { messageId: A.privMsg });
    chk("R3.11", "สมาชิกห้อง = อ่านข้อความ + เธรดได้ (positive control)", !isErr(inMsgs) && inThread.includes("PRIVATE-REPLY") && inThread.includes("PRIVATE-SECRET-BODY"), "อ่านได้", `${inMsgs.slice(0, 80)} | ${inThread.slice(0, 80)}`);
    // กิจการคิวแถวเดียว (booking.queue.singleLine) ⇒ นัดของกิจการนั้นต้องผ่าน lineAccess(m).view
    const settings = await import("@/lib/core/settings/service");
    const set = await settings.setSettings({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: `u-owner-${A.tid}` } as never, { tenantId: A.tid }, [{ key: "booking.queue.singleLine", scope: "UNIT", scopeId: A.uA2, value: true }] as never);
    if ((set as { ok?: boolean }).ok) {
      const plain = member(A.tid, "u-line0", { role: "STAFF", unitAccess: [A.uA1, A.uA2], permissions: {} });
      const viewer = member(A.tid, "u-line1", { role: "STAFF", unitAccess: [A.uA1, A.uA2], permissions: { "booking.queue.operate": true } });
      const p = await run(plain, A.tid, "booking_appointments", {});
      const w = await run(viewer, A.tid, "booking_appointments", {});
      chk("R3.12", "กิจการคิวแถวเดียว: ไม่มีคีย์ดูจอ = ไม่เห็นนัดของกิจการนั้น (กิจการแบบเดิมยังเห็น) · booking.queue.operate = เห็น", p.includes("ACUST-ONE") && !p.includes("ACUST-TWO") && w.includes("ACUST-TWO") && isErr(await run(plain, A.tid, "booking_get_appointment", { appointmentId: A.appt2 })), "ตามนั้น", `${p.slice(0, 120)} | ${w.slice(0, 120)}`);
    } else {
      // MCP batch A fix-round ▸ (รีวิว) ข้อนี้คือด่านการมองเห็นจริง — ตั้งค่าไม่ได้ = ไม่ได้พิสูจน์ = MAJOR (ไม่ใช่ MINOR ที่ผ่านเงียบ) ◂
      chk("R3.12", "ตั้ง booking.queue.singleLine ในฐาน QC ไม่สำเร็จ — ด่าน lineAccess ไม่ได้พิสูจน์", false, "ok", JSON.stringify(set).slice(0, 200), "MAJOR");
    }
  }

  // ─────────────────────────── [R4] ความลับ / ข้อมูลส่วนบุคคล ───────────────────────────
  console.log("── R4: ความลับ ──");
  {
    const conn = await prisma.chatChannelConnection.findFirst({ where: { tenantId: A.tid } });
    const ch = await run(ownerA, A.tid, "chat_channels", {});
    const gch = await run(generalKey, A.tid, "chat_channels", {});
    const secrets = [`SECRETTOKENA${stamp}`, conn!.webhookKey, `EXTACCA${stamp}`, "PUBKEYA", `HASHA${stamp}`];
    chk("R4.1", "chat_channels ไม่มี credentials/webhookKey/externalAccountId/widget key (เจ้าของ + คีย์กลาง)", ch.includes("ALINE-OA") && secrets.every((s) => !ch.includes(s) && !gch.includes(s)), "ไม่มีความลับ", ch.slice(0, 200));
    const th = await run(ownerA, A.tid, "chat_get_thread", { conversationId: A.conv2 });
    chk("R4.2", "เบอร์/อีเมลในข้อความแชทถูกปิด (ห้อง + รายการ) · ข้อความยังอยู่ (positive control)", th.includes("ASECONDBRANCHMSG") && !th.includes("0898765432") && !th.includes("a.b@example.com") && !(await run(ownerA, A.tid, "chat_list_conversations", {})).includes("0898765432"), "ปิด", th.slice(0, 200));
    const ap = await run(branch1, A.tid, "booking_appointments", {});
    chk("R4.3", "เบอร์ลูกค้าในนัด: ไม่มี booking.customer.phoneFull = เบอร์ปิดบัง (เลข 4 ตัวท้าย)", !ap.includes("081-234-5678") && !ap.includes("0812345678") && ap.includes("5678"), "ปิด", ap.slice(0, 200));
    chk("R4.4", "ค้นนัดด้วยเบอร์: ไม่มี phoneFull = ปฏิเสธ · เจ้าของ = เจอ (เทียบคีย์เบอร์ — พิมพ์ไม่มีขีดก็เจอ)", isErr(await run(branch1, A.tid, "booking_appointments", { phone: "0812345678" })) && (await run(ownerA, A.tid, "booking_appointments", { phone: "0812345678" })).includes("ACUST-ONE") && !(await run(ownerA, A.tid, "booking_appointments", { phone: "0812345678" })).includes("ACUST-TWO"), "ตามนั้น", "ไม่ตรง");
    const ga = await run(ownerA, A.tid, "booking_get_appointment", { appointmentId: A.appt1 });
    chk("R4.5", "booking_get_appointment ไม่คืน manageTokenHash/โน้ต/สลิป · มีมัดจำ", !/manageToken|policySnapshot|slip/i.test(ga) && ga.includes("ACUST-ONE"), "ไม่มี", ga.slice(0, 200));
  }

  // ─────────────────────────── [R5] เพดาน / ตัดความยาว ───────────────────────────
  console.log("── R5: เพดาน ──");
  {
    const p = (s: string) => JSON.parse(s) as Record<string, unknown>;
    const a30 = p(await run(ownerA, A.tid, "booking_appointments", { unitId: A.uA1 }));
    const a999 = p(await run(ownerA, A.tid, "booking_appointments", { unitId: A.uA1, limit: 999 }));
    chk("R5.1", "booking_appointments: ค่าเริ่มต้น 30 + truncated · limit 999 ถูกกดเหลือ ≤ 50", (a30.นัดหมาย as unknown[]).length === 30 && a30.truncated === true && (a999.นัดหมาย as unknown[]).length <= 50, "30/≤50", `${(a30.นัดหมาย as unknown[])?.length}/${(a999.นัดหมาย as unknown[])?.length}`);
    chk("R5.2", "ช่วงวันเกิน 31 วัน = ปฏิเสธ", isErr(await run(ownerA, A.tid, "booking_appointments", { from: "2026-01-01", to: "2026-03-01" })), "ปฏิเสธ", "ผ่าน");
    const t = p(await run(ownerA, A.tid, "chat_get_thread", { conversationId: A.conv1, limit: 999 }));
    const msgs = t.ข้อความ as unknown[];
    chk("R5.3", "chat_get_thread: limit 999 ⇒ ≤ 30 ข้อความ + บอกว่ามีเก่ากว่า", msgs.length === 30 && t.มีข้อความเก่ากว่านี้ === true, "30+older", `${msgs.length} ${String(t.มีข้อความเก่ากว่านี้)}`);
    // ข้อความยาว: ห้องแยกที่มีข้อความเดียว
    const c = await prisma.chatContact.create({ data: { tenantId: A.tid, systemId: A.chatSys, channel: "WEBCHAT", externalUserId: `ext-long-${stamp}`, displayName: "LONGCUST" } });
    const cv = await prisma.chatConversation.create({ data: { tenantId: A.tid, systemId: A.chatSys, channel: "WEBCHAT", contactId: c.id, unitId: null } });
    await prisma.chatMessage.create({ data: { tenantId: A.tid, systemId: A.chatSys, conversationId: cv.id, direction: "IN", body: "ข".repeat(900) } });
    const lt = p(await run(ownerA, A.tid, "chat_get_thread", { conversationId: cv.id }));
    const lm = (lt.ข้อความ as { ข้อความ: string; ถูกตัด?: boolean }[])[0];
    chk("R5.4", "ข้อความแชทยาว 900 ตัว ⇒ ตัดเหลือ ≤ 501 + ถูกตัด", [...lm.ข้อความ].length <= 501 && lm.ถูกตัด === true, "≤501+flag", `${[...lm.ข้อความ].length} ${lm.ถูกตัด}`);
    const kb = p(await run(ownerA, A.tid, "kb_get_article", { articleId: A.kbLong }));
    chk("R5.5", "บทความ 7,000 ตัว ⇒ ตัดเหลือ ≤ 6,001 + ถูกตัด", [...String(kb.เนื้อหา)].length <= 6001 && kb.ถูกตัด === true, "≤6001+flag", String([...String(kb.เนื้อหา)].length));
    const mm = p(await run(inRoom, A.tid, "meeting_channel_messages", { channelId: A.privCh }));
    const mm99 = p(await run(inRoom, A.tid, "meeting_channel_messages", { channelId: A.privCh, limit: 999 }));
    chk("R5.6", "meeting_channel_messages: ค่าเริ่มต้น 20 + มีเก่ากว่า · limit 999 ⇒ ≤ 50", (mm.ข้อความ as unknown[]).length === 20 && mm.มีข้อความเก่ากว่านี้ === true && (mm99.ข้อความ as unknown[]).length <= 50, "20/≤50", `${(mm.ข้อความ as unknown[]).length}/${(mm99.ข้อความ as unknown[]).length}`);
    const mv = p(await run(ownerA, A.tid, "inventory_item_movements", { itemId: A.item }));
    const mv99 = p(await run(ownerA, A.tid, "inventory_item_movements", { itemId: A.item, limit: 999 }));
    chk("R5.7", "inventory_item_movements: ค่าเริ่มต้น 20 + truncated · limit 999 ⇒ 50", (mv.เคลื่อนไหว as unknown[]).length === 20 && mv.truncated === true && (mv99.เคลื่อนไหว as unknown[]).length === 50, "20/50", `${(mv.เคลื่อนไหว as unknown[]).length}/${(mv99.เคลื่อนไหว as unknown[]).length}`);
    const cl = p(await run(ownerA, A.tid, "coupon_list", {}));
    const clP = p(await run(ownerA, A.tid, "coupon_list", { includePersonal: true }));
    chk("R5.8", "coupon_list ซ่อนโค้ดเฉพาะคนเป็นค่าเริ่มต้น (บอกจำนวนที่ซ่อน) · includePersonal = แสดงแถวแต่โค้ดปิดบัง · โค้ดทั่วไปเต็ม", (cl.คูปอง as unknown[]).length === 1 && cl.โค้ดเฉพาะคนที่ซ่อนไว้ === 1 && (clP.คูปอง as unknown[]).length === 2 && !JSON.stringify(clP).includes(`APERSONAL${stamp}`.toUpperCase()) && JSON.stringify(clP).includes(A.coupon), "1/2", `${(cl.คูปอง as unknown[]).length}/${(clP.คูปอง as unknown[]).length}`);
    const ok = p(await run(ownerA, A.tid, "coupon_validate", { code: A.coupon, amountBaht: 500 }));
    const low = p(await run(ownerA, A.tid, "coupon_validate", { code: A.coupon, amountBaht: 50 }));
    const used = await prisma.coupon.findFirst({ where: { tenantId: A.tid, code: A.coupon }, select: { usedCount: true } });
    const reds = await prisma.couponRedemption.count({ where: { tenantId: A.tid } });
    chk("R5.9", "coupon_validate: 500 บาท ลด 50 · 50 บาท ไม่ถึงขั้นต่ำ · ไม่จอง/ไม่เพิ่มการใช้", ok.ใช้ได้ === true && ok.ส่วนลดบาท === 50 && low.ใช้ได้ === false && used?.usedCount === 0 && reds === 0, "ตามนั้น", JSON.stringify([ok, low, used, reds]));
  }

  // ─────────────────────────── [R6] อ่านล้วน + ทำงานจริง ───────────────────────────
  console.log("── R6: อ่านล้วน ──");
  {
    await run(ownerA, A.tid, "chat_get_thread", { conversationId: A.conv1 });
    const conv = await prisma.chatConversation.findUnique({ where: { id: A.conv1 }, select: { staffUnreadCount: true } });
    chk("R6.1", "chat_get_thread ไม่ทำเครื่องหมายอ่านแล้ว (staffUnreadCount คงเดิม 3)", conv?.staffUnreadCount === 3, "3", String(conv?.staffUnreadCount));
    const before = await prisma.meetingChannel.count({ where: { tenantId: A.tid } });
    const beforeM = await prisma.meetingChannelMember.count({ where: { tenantId: A.tid } });
    await run(outRoom, A.tid, "meeting_list_channels", {});
    chk("R6.2", "meeting_list_channels ไม่สร้าง #general และไม่พาผู้ถามเข้าห้อง (ไม่เรียก ensureWorkspace)", (await prisma.meetingChannel.count({ where: { tenantId: A.tid } })) === before && (await prisma.meetingChannelMember.count({ where: { tenantId: A.tid } })) === beforeM, "คงเดิม", "เปลี่ยน");
    const set = await prisma.chatSetting.count({ where: { tenantId: A.tid } });
    await run(ownerA, A.tid, "chat_business_hours", {});
    chk("R6.3", "chat_business_hours ไม่สร้างแถวตั้งค่าแชท (ไม่เรียก getSetting)", (await prisma.chatSetting.count({ where: { tenantId: A.tid } })) === set, "คงเดิม", "เปลี่ยน");
    const outs: Record<string, string> = {};
    const args: Record<string, Record<string, unknown>> = {
      booking_available_slots: { serviceId: A.svc1, date: bkkToday },
      booking_get_appointment: { appointmentId: A.appt1 },
      queue_ticket_status: { number: A.ticketA1 },
      chat_get_thread: { conversationId: A.conv1 },
      meeting_channel_messages: { channelId: A.privCh },
      meeting_thread: { messageId: A.privMsg },
      meeting_channel_members: { channelId: A.privCh },
      kb_get_article: { articleId: A.kb },
      coupon_get: { code: A.coupon },
      coupon_validate: { code: A.coupon, amountBaht: 300 },
      inventory_get_item: { itemId: A.item },
      inventory_item_movements: { itemId: A.item },
    };
    for (const n of NEW) outs[n] = await run(n.startsWith("meeting_") ? inRoom : ownerA, A.tid, n, args[n] ?? {});
    const broken = NEW.filter((n) => isErr(outs[n]));
    chk("R6.4", "ทุกเครื่องมือทำงานจริงกับข้อมูลของร้านตัวเอง (ไม่มี error · ตอบ JSON)", broken.length === 0, "0", broken.map((n) => `${n}: ${outs[n].slice(0, 100)}`).join(" | "));
    const facts = [
      ["booking_list_services", "ASVC-ONE"], ["booking_list_staff", "ASTAFF-ONE"], ["booking_opening_hours", "จันทร์"], ["queue_setup", "ATYPE-Q1"],
      ["queue_day_stats", "รอเรียก"], ["kb_list_articles", "AKB-TITLE"], ["kb_list_categories", "ACAT"], ["kb_get_article", "AKB-BODY"],
      ["coupon_get", "ACOUPON-NAME"], ["inventory_get_item", "AITEM-ONE"], ["inventory_stock_summary", "มูลค่าสต็อกบาท"], ["meeting_channel_members", "แอดมินห้อง"],
    ] as const;
    const wrong = facts.filter(([n, s]) => !outs[n].includes(s));
    chk("R6.5", "ผลมีข้อมูลที่คาด (ชื่อบริการ/ช่าง/วัน/ประเภทคิว/บทความ/หมวด/คูปอง/สินค้า/สรุปสต็อก/แอดมินห้อง)", wrong.length === 0, "ครบ", wrong.map(([n]) => `${n}: ${outs[n].slice(0, 100)}`).join(" | "));
    // รีวิว M1 ▸ วันเวลาต้องถึงโมเดลครบผ่าน runTool (ตัวปิดเลขยาวเคยกลืนวันที่ของ "YYYY-MM-DD HH:MM" เหลือ "••••••••14:30") ◂
    const dtOut = outs["booking_appointments"] ?? "";
    chk("R6.5b", "วันเวลาในผลของ booking_appointments ไม่ถูกปิด (มี YYYY-MM-DDTHH:MM · ไม่มี ••ตามด้วยเวลา)", /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dtOut) && !/•+\d{2}:\d{2}/.test(dtOut), "วันเวลาครบ", dtOut.slice(0, 200), "MAJOR");
    const sum = JSON.parse(outs.inventory_stock_summary) as Record<string, unknown>;
    chk("R6.6", "สรุปสต็อก: สินค้า 1 · หน่วย 7 · มูลค่า 105 บาท · ถึงจุดสั่งซื้อ 1", sum.สินค้า === 1 && sum.หน่วยรวม === 7 && sum.มูลค่าสต็อกบาท === 105 && sum.ถึงจุดสั่งซื้อ === 1, "1/7/105/1", JSON.stringify(sum).slice(0, 200));
  }

  // ─────────────────────────── [R7] รอบแก้ตามรีวิว (fix round) ───────────────────────────
  console.log("── R7: รอบแก้ตามรีวิว ──");
  {
    const p = (s: string) => JSON.parse(s) as Record<string, unknown>;
    // R7.1 แชท q: ตัวเลข ≥ 3 หลัก = ปฏิเสธ · ห้องที่ตรงเพราะเบอร์อย่างเดียวไม่ถูกคืน · ชื่อยังค้นได้ (positive control)
    const byDigits = await run(ownerA, A.tid, "chat_list_conversations", { q: "0898" });
    const byTwo = p(await run(ownerA, A.tid, "chat_list_conversations", { q: "89" }));
    const byName = await run(ownerA, A.tid, "chat_list_conversations", { q: "achatcust-one" });
    chk("R7.1", "chat_list_conversations: q ที่มีตัวเลข ≥ 3 หลัก = ปฏิเสธ · q 2 หลักที่ตรงแค่เบอร์ = ไม่มีห้อง · ชื่อ = เจอ", isErr(byDigits) && (byTwo.ห้องแชท as unknown[]).length === 0 && byName.includes("ACHATCUST-ONE") && !byName.includes("ACHATCUST-TWO"), "ตามนั้น", `${byDigits.slice(0, 80)} | ${JSON.stringify(byTwo).slice(0, 120)} | ${byName.slice(0, 80)}`);
    // R7.2 บัตรคิวไม่คืนโทเค็นสาธารณะ
    const tok = await prisma.queueTicket.findFirst({ where: { tenantId: A.tid, number: A.ticketA1 }, select: { publicToken: true } });
    const qs = await run(ownerA, A.tid, "queue_ticket_status", { number: A.ticketA1 });
    chk("R7.2", "queue_ticket_status ไม่คืน publicToken (ค่าจริงไม่อยู่ในคำตอบ)", !!tok?.publicToken && !qs.includes(tok.publicToken) && !/publicToken/i.test(qs) && qs.includes("AQNAME-ONE"), "ไม่มี", qs.slice(0, 160));
    // R7.3 นัดที่มีมัดจำ = ทางมัดจำของ booking_get_appointment ถูกใช้จริง
    const dep = await prisma.appointment.create({ data: { tenantId: A.tid, unitId: A.uA1, staffId: A.staff1, serviceId: A.svc1, startAt: at(bkkToday, "15:00"), endAt: at(bkkToday, "15:30"), customerName: "ADEPOSIT-CUST", customerPhone: "0812345679", priceSatang: 50000, depositSatang: 10000 } });
    const ga = p(await run(ownerA, A.tid, "booking_get_appointment", { appointmentId: dep.id }));
    const md = ga.มัดจำ as Record<string, unknown> | undefined;
    chk("R7.3", "booking_get_appointment นัดมีมัดจำ 100 บาท = คืนก้อนมัดจำ (สถานะ + ยอดต้องจ่าย 100)", !!md && (md.ต้องจ่ายบาท === 100 || md.ยอดบาท === 100) && typeof (md.สถานะ ?? md.ยอดบาท) !== "undefined", "มัดจำ 100", JSON.stringify(ga).slice(0, 300));
    // R7.4 โค้ดเฉพาะคน: ไม่มี member.promo.manage = ซ่อน (นับอย่างเดียว) · มี = เห็นแถวแต่โค้ดปิดบัง (AI ไม่ได้โค้ดเต็มแม้มีสิทธิ์) · คีย์กลาง = ซ่อน · coupon_get โค้ดเฉพาะคน = ปฏิเสธพร้อมเหตุผล
    const personalCode = `APERSONAL${stamp}`.toUpperCase();
    const staffNo = member(A.tid, "u-promo-no", { role: "STAFF", unitAccess: ["*"], permissions: {} });
    const staffYes = member(A.tid, "u-promo-yes", { role: "STAFF", unitAccess: ["*"], permissions: { "member.promo.manage": true } });
    const lNo = p(await run(staffNo, A.tid, "coupon_list", { includePersonal: true }));
    const lYes = await run(staffYes, A.tid, "coupon_list", { includePersonal: true });
    const lKey = p(await run(generalKey, A.tid, "coupon_list", { includePersonal: true }));
    const gNo = await run(staffNo, A.tid, "coupon_get", { code: personalCode });
    const gYes = await run(staffYes, A.tid, "coupon_get", { code: personalCode });
    chk("R7.4", "โค้ดเฉพาะคน: ไม่มี member.promo.manage/คีย์กลาง = ซ่อน (นับ 1) · มี = เห็นแถว โค้ดปิดบัง (AP***) · coupon_get = ปฏิเสธพร้อมเหตุผล/เห็นแบบปิดบัง",
      !JSON.stringify(lNo).includes(personalCode) && lNo.โค้ดเฉพาะคนที่ซ่อนไว้ === 1 && !lYes.includes(personalCode) && lYes.includes('"AP***"') && lYes.includes("APERSONAL") && !JSON.stringify(lKey).includes(personalCode) && isErr(gNo) && gNo.includes("member.promo.manage") && !isErr(gYes) && !gYes.includes(personalCode) && gYes.includes('"AP***"'),
      "ตามนั้น", `${JSON.stringify(lNo).slice(0, 100)} | ${lYes.slice(0, 80)} | ${gNo.slice(0, 100)} | ${gYes.slice(0, 80)}`);
    // R7.4b (fix M1) q กรองหลังตัดโค้ดเฉพาะคน: ตัวนับที่ซ่อนไม่ขึ้นกับ q (เดาโค้ดทีละตัวอักษรจากตัวนับไม่ได้) · q ที่ตรงโค้ดเฉพาะคนไม่คืนแถว
    const probes = [personalCode.slice(0, 3), personalCode.slice(0, 6), personalCode, "QQ-NO-MATCH-ZZ"].map((q) => q.toLowerCase());
    const qOut = await Promise.all(probes.map(async (q) => p(await run(staffNo, A.tid, "coupon_list", { q, includePersonal: true }))));
    const counts = qOut.map((o) => o.โค้ดเฉพาะคนที่ซ่อนไว้ ?? 0);
    const qAll = p(await run(staffNo, A.tid, "coupon_list", {}));
    chk("R7.4b", "coupon_list: q ไม่เปลี่ยนตัวนับโค้ดเฉพาะคนที่ซ่อน (= ยอดรวมไม่กรอง) · q ที่ตรงโค้ดเฉพาะคนไม่คืนแถวโค้ดนั้น",
      counts.every((n) => n === qAll.โค้ดเฉพาะคนที่ซ่อนไว้) && counts[0] === 1 && qOut.every((o) => !JSON.stringify(o).includes(personalCode)),
      "เท่ากันทุก q", JSON.stringify({ counts, all: qAll.โค้ดเฉพาะคนที่ซ่อนไว้ }));
    // R7.4c ผู้มีสิทธิ์ก็ไล่เดาโค้ดเฉพาะคนด้วย q บางส่วนไม่ได้ · ส่งเต็มโค้ด = เจอแถว (โค้ดปิดบัง) — บางส่วนที่ไม่อยู่ในชื่อคูปองเท่านั้น
    const qPart = p(await run(staffYes, A.tid, "coupon_list", { q: personalCode.slice(-6), includePersonal: true }));
    const qFull = await run(staffYes, A.tid, "coupon_list", { q: personalCode, includePersonal: true });
    chk("R7.4c", "coupon_list (มีสิทธิ์): q = ท้ายโค้ดเฉพาะคน ไม่เจอแถวนั้น · q = เต็มโค้ด เจอ 1 แถวแบบปิดบัง",
      !JSON.stringify(qPart).includes("โค้ดเฉพาะคน\":true") && qFull.includes("โค้ดเฉพาะคน\":true") && !qFull.includes(personalCode), "ตามนั้น", `${JSON.stringify(qPart).slice(0, 150)} | ${qFull.slice(0, 150)}`);
    // R7.5c (fix 9) คำตอบที่ชี้ต้นเธรดนี้แต่อยู่ห้องอื่น (เขียนตรงในฐาน — ทางปกติสร้างไม่ได้) ไม่หลุดเข้าเธรด
    await prisma.meetingMessage.create({ data: { tenantId: A.tid, systemId: A.meetSys, channelId: A.pubCh, authorUserId: "u-in-A", body: "XCHAN-REPLY", threadParentId: A.privMsg } });
    // R7.5 เธรด Meeting มีเพดาน 50 + บอกจำนวนทั้งหมด
    await prisma.meetingMessage.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ tenantId: A.tid, systemId: A.meetSys, channelId: A.privCh, authorUserId: "u-in-A", body: `R${i}`, threadParentId: A.privMsg, createdAt: new Date(Date.now() + 100_000 + i * 1000) })) });
    const th = p(await run(inRoom, A.tid, "meeting_thread", { messageId: A.privMsg }));
    const thAll = JSON.stringify(th);
    chk("R7.5c", "meeting_thread: คำตอบจากห้องอื่นที่ชี้ต้นเธรดนี้ = ไม่แสดงและไม่นับ", !thAll.includes("XCHAN-REPLY") && th.ทั้งหมด === 61, "ไม่หลุด", JSON.stringify({ all: th.ทั้งหมด, leak: thAll.includes("XCHAN-REPLY") }));
    chk("R7.5", "meeting_thread: ตอบกลับ 61 ⇒ แสดง 50 + truncated + ทั้งหมด 61", (th.ตอบกลับ as unknown[]).length === 50 && th.truncated === true && th.ทั้งหมด === 61, "50/61", JSON.stringify({ n: (th.ตอบกลับ as unknown[]).length, t: th.truncated, all: th.ทั้งหมด }));
    // R7.6 สถิติคิวด้วย groupBy: นับตรงกับฐาน + เวลารอเฉลี่ย
    const t0 = new Date(Date.now() - 20 * 60_000);
    await prisma.queueTicket.updateMany({ where: { tenantId: A.tid, unitId: A.qA1, number: A.ticketA1 }, data: { createdAt: t0, calledAt: new Date(t0.getTime() + 10 * 60_000), status: "CALLED" } });
    const qsOut = p(await run(ownerA, A.tid, "queue_day_stats", { unitId: A.qA1 }));
    const row = (qsOut.สถิติคิว as Record<string, unknown>[])[0];
    chk("R7.6", "queue_day_stats (groupBy): ทั้งหมด 1 · ตามประเภท ATYPE-Q1=1 · รอเฉลี่ย 10 นาที", row?.ทั้งหมด === 1 && (row.ตามประเภท as Record<string, number>)["ATYPE-Q1"] === 1 && row.รอเฉลี่ยนาที === 10, "1/1/10", JSON.stringify(row));
    // R7.7 ประตูจริง POST /api/v1/ai/tools/<name>: คีย์กลาง = 200 · คีย์มี scope = ปฏิเสธ · เครื่องมือ meeting = ปฏิเสธ
    const ak = (await import("@/lib/api-keys/service" as string)) as { createApiKey: (c: { tenantId: string }, n: string, o?: Record<string, unknown>) => Promise<{ id: string; rawKey: string }> };
    const route = (await import("@/app/api/v1/ai/tools/[name]/route" as string)) as { POST: (r: Request, c: { params: Promise<{ name: string }> }) => Promise<Response> };
    const call = async (key: string, name: string, args: unknown) => {
      const r = await route.POST(new Request(`http://x/api/v1/ai/tools/${name}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ args }) }), { params: Promise.resolve({ name }) });
      return { status: r.status, text: await r.text() };
    };
    const gkRow = await ak.createApiKey({ tenantId: A.tid }, "qc-batch-a general");
    const skRow = await ak.createApiKey({ tenantId: A.tid }, "qc-batch-a scoped", { scopes: ["member.customer.read"] });
    const okR = await call(gkRow.rawKey, "booking_appointments", {});
    const scR = await call(skRow.rawKey, "booking_appointments", {});
    const mtR = await call(gkRow.rawKey, "meeting_list_channels", {});
    chk("R7.7", "route POST /api/v1/ai/tools: คีย์กลาง booking_appointments = 200 + ข้อมูล · คีย์มี scope = 403 · meeting_list_channels (คีย์กลาง) = 403",
      okR.status === 200 && okR.text.includes("ACUST-ONE") && scR.status === 403 && !scR.text.includes("ACUST") && mtR.status === 403 && !mtR.text.includes("Apub-room"),
      "200/403/403", `${okR.status} ${okR.text.slice(0, 80)} | ${scR.status} ${scR.text.slice(0, 80)} | ${mtR.status} ${mtR.text.slice(0, 80)}`);
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, "จบ", e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 600)}` : String(e));
} finally {
  // ลบทุกแถวที่สร้าง (ตามร้าน) — วนสองรอบเพื่อลำดับ FK
  const models = [
    "aiProposal", "aiMessage", "aiConversation", "aiUsage", "aiSystemAccess",
    "settingChange", "settingValue", "settingProfile",
    "chatMessage", "chatConversation", "chatContact", "chatChannelConnection", "chatSetting",
    "meetingMessage", "meetingChannelMember", "meetingChannel",
    "kbArticle", "couponRedemption", "coupon",
    "invMovement", "invLot", "invLocationStock", "invLocation", "invItem", "invSettings",
    "queueTicketEvent", "queueTicket", "queueDailySequence", "queueCounterType", "queueCounter", "queueType", "queuePolicy",
    "appointment", "bookingStaffService", "bookingStaff", "bookingService", "bookingHours", "bookingClosure",
    "appSystemUnit", "appSystem", "businessUnit", "auditLog", "outboxEvent", "appNotification", "apiKey",
  ];
  const P = prisma as unknown as Record<string, { deleteMany?: (a: unknown) => Promise<unknown> }>;
  for (let round = 0; round < 2; round++) {
    for (const tid of created.tenants) {
      for (const m of models) {
        try {
          await P[m]?.deleteMany?.({ where: { tenantId: tid } });
        } catch {
          /* ลำดับ FK — รอบสองเก็บ */
        }
      }
    }
  }
  const left: string[] = [];
  for (const tid of created.tenants) {
    try {
      await prisma.tenant.delete({ where: { id: tid } });
    } catch (e) {
      left.push(`${tid}: ${(e as Error).message.slice(0, 120)}`);
    }
  }
  chk("CLEANUP", "ลบร้านทดสอบและแถวที่สร้างครบ", left.length === 0, "0", left.join(" | "), "MAJOR");
  await prisma.$disconnect();
}

const failed = cks.filter((c) => !c.ok);
const bySev = (s: Sev) => failed.filter((c) => c.sev === s).length;
console.log(`\n===== QC AI tools batch A =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${bySev("CRITICAL")} · MAJOR ${bySev("MAJOR")} · MINOR ${bySev("MINOR")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(bySev("CRITICAL") > 0 || bySev("MAJOR") > 0 ? 1 : 0);
