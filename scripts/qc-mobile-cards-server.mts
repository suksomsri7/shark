// QC (MOBILE-CARDS 22 ธ.ค. 2026) — เซิร์ฟเวอร์จิ๋ว: เสิร์ฟ /api/mobile/** ด้วย route handler จริง + ฐาน QC ในเครื่อง (ไม่ต้องเปิด next dev / ไม่มี .next)
//   ใช้คู่ apps/mobile/qc/shoot-cards.mjs (แอปแบบ web export ชี้มาที่นี่แทน shark.in.th)
//   ROOT = ทรีของเซิร์ฟเวอร์ที่จะลอง (ปริยาย = ทรีนี้ · ชี้ทรีของ production เพื่อลอง "แอปใหม่ × เซิร์ฟเวอร์เก่า") — ต้องรันจากในทรีนั้น (cwd) ให้ alias @/ ตรง
//   ใช้: SEED_OUT=<ไฟล์ json> PORT=4781 tsx scripts/qc-mobile-cards-server.mts          (seed ใหม่ทุกครั้งที่เริ่ม · ปิดด้วย SIGTERM = ลบร้านทดสอบ)
const URL_ = process.env.DATABASE_URL ?? "";
if (!/@127\.0\.0\.1:55439\//.test(URL_)) {
  console.error("local QC database only");
  process.exit(3);
}
process.env.SHARK_AI_MOCK = "1";
import { createServer } from "node:http";
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = process.cwd();
const API = join(ROOT, "src/app/api/mobile");
const { prisma } = (await import(join(ROOT, "src/lib/core/db.ts"))) as Any;
const auth = (await import(join(ROOT, "src/lib/mobile/auth.ts"))) as Any;
const P = prisma as Any;

/** path → ไฟล์ route + params (โฟลเดอร์ตรงชื่อก่อน แล้วค่อย [param]) */
function match(segs: string[], dir = API, params: Record<string, string> = {}): { file: string; params: Record<string, string> } | null {
  if (segs.length === 0) return existsSync(join(dir, "route.ts")) ? { file: join(dir, "route.ts"), params } : null;
  const [h, ...rest] = segs as [string, ...string[]];
  const lit = join(dir, h);
  if (existsSync(lit) && statSync(lit).isDirectory()) {
    const r = match(rest, lit, params);
    if (r) return r;
  }
  for (const d of readdirSync(dir)) {
    const m = /^\[([^.\]]+)\]$/.exec(d);
    if (m) {
      const r = match(rest, join(dir, d), { ...params, [m[1]!]: h });
      if (r) return r;
    }
  }
  return null;
}

// ───────── seed ─────────
const TAG = `qc-cards-${Math.random().toString(36).slice(2, 8)}`;
const t = await P.tenant.create({ data: { name: "SIAM DIVE CENTER (QC)", slug: TAG } });
const tid = t.id as string;
const u = await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: "สมชาย ใจดี" } });
await P.userPhone.create({ data: { userId: u.id, phone: `+668${String(Date.now()).slice(-8)}`, verifiedAt: new Date() } });
await P.membership.create({ data: { userId: u.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
const token = (await auth.issueMobileToken(u.id)).token as string;
const key = await P.apiKey.create({ data: { tenantId: tid, name: "Claude", keyHash: `${TAG}-a`, prefix: "sk_qc_cards_a" } });
const deadKey = await P.apiKey.create({ data: { tenantId: tid, name: "ChatGPT เก่า", keyHash: `${TAG}-b`, prefix: "sk_qc_cards_b", revokedAt: new Date() } });
const inv = await P.appSystem.create({ data: { tenantId: tid, type: "INVENTORY", name: "คลังสินค้า" } });
await P.appSystem.create({ data: { tenantId: tid, type: "KB", name: "คลังความรู้" } }).catch(() => null);
await P.appSystem.create({ data: { tenantId: tid, type: "CRM", name: "CRM" } }).catch(() => null);
const items = [];
for (const n of [1, 2, 3]) items.push(await P.invItem.create({ data: { tenantId: tid, systemId: inv.id, sku: `BCD-0${n}`, name: `BCD รุ่นเก่า ${n}`, onHand: 0 } }));
const conv = async (id: string, title: string) => P.aiConversation.create({ data: { id, tenantId: tid, title } });
const keyConv = `k~${key.id}~${TAG}`;
const deadConv = `k~${deadKey.id}~${TAG}`;
const chatConv = `u~${u.id}~${TAG}chat`;
const roomConv = `u~${u.id}~${TAG}room`;
await conv(keyConv, "ห้องของ Claude");
await conv(deadConv, "ห้องของ ChatGPT");
await conv(chatConv, "แชทเดิม");
// ห้องของแอปที่คนเชื่อมเอง (OAuth) — ใช้ได้ 1 · ถูกตัดการเชื่อม 1
const grantConv = `u~${u.id}~${TAG}grant`;
const deadGrantConv = `u~${u.id}~${TAG}dgrant`;
await conv(grantConv, "ห้องของแอปที่เชื่อม");
await conv(deadGrantConv, "ห้องของแอปที่ตัดแล้ว");
for (const [c, name, extra] of [[grantConv, "Claude Code", {}], [deadGrantConv, "Cursor", { revokedAt: new Date(), revokeReason: "user" }]] as [string, string, Any][])
  await P.mcpOAuthGrant.create({ data: { tenantId: tid, userId: u.id, clientId: `${TAG}-${name}`, clientName: name, redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: "http://qc.invalid/api/v1/mcp", conversationId: c, ...extra } });
await conv(roomConv, "จ่ายเงินเดือน");
const room = await P.aiRoom.create({ data: { tenantId: tid, conversationId: roomConv, startedById: u.id, title: "จ่ายเงินเดือนงวดธันวาคม", systems: ["kb", "inventory"] } });
for (const c of [chatConv, roomConv]) await P.aiMessage.create({ data: { tenantId: tid, conversationId: c, role: "USER", content: "ช่วยเตรียมงวดเงินเดือนธันวาคมให้หน่อย", authorUserId: u.id } });
for (const c of [chatConv, roomConv]) await P.aiMessage.create({ data: { tenantId: tid, conversationId: c, role: "ASSISTANT", content: "เตรียมให้แล้วครับ ตรวจรายละเอียดบนการ์ดก่อนอนุมัติได้เลย" } });
// รอบแก้ 22 ธ.ค. (r3): แชท/ห้องที่สองสำหรับฉากตีกลับ · แผน · การ์ดที่แก้แล้ว (ไม่ปนกับฉากเดิม)
const chat2Conv = `u~${u.id}~${TAG}chat2`;
const room2Conv = `u~${u.id}~${TAG}room2`;
await conv(chat2Conv, "แชทตีกลับ");
await conv(room2Conv, "แผนงาน");
const room2 = await P.aiRoom.create({ data: { tenantId: tid, conversationId: room2Conv, startedById: u.id, title: "แผนงานปลายปี", systems: ["kb", "inventory"] } });
for (const c of [chat2Conv, room2Conv]) await P.aiMessage.create({ data: { tenantId: tid, conversationId: c, role: "USER", content: "เตรียมงานปลายปีให้หน่อย", authorUserId: u.id } });
const names = ["สมหญิง แก้วใส", "ธนา ศรีสุข", "มาลี ทองดี", "วิชัย พูนทรัพย์", "อรทัย ใจงาม", "ปรีชา มั่นคง", "ดวงใจ แสงทอง", "ชาติชาย บุญมี", "พิมพ์ใจ รักดี", "สุรชัย เกิดผล", "นภา ฟ้าใส", "กิตติ วงศ์ใหญ่"];
const card = (head: string) =>
  [
    head,
    "งวด: 1–31 ธันวาคม 2569 · จ่ายวันที่ 28 ธันวาคม 2569",
    "จำนวนพนักงาน: 24 คน → 26 คน",
    "",
    ...names.map((n, i) => `${i + 1}. ${n}: ${(18500 + i * 750).toLocaleString("en-US")}.00 → ${(19250 + i * 775).toLocaleString("en-US")}.00 บาท`),
    "",
    "รวมเงินเดือน: 612,400.00 บาท",
    "รวมล่วงเวลา: 48,250.00 บาท",
    "หักประกันสังคม: 19,500.00 บาท",
    "หักภาษี ณ ที่จ่าย: 23,180.00 บาท",
    "ยอดสุทธิที่จะจ่าย: 617,970.00 บาท",
    "",
    "คำเตือน",
    "• พนักงาน 2 คนยังไม่มีเลขบัญชีธนาคาร จะไม่ถูกจ่ายในรอบนี้",
    "• ใบลา 3 ใบยังไม่ได้อนุมัติ ยอดอาจเปลี่ยนถ้าอนุมัติภายหลัง",
    "• จ่ายแล้วแก้ย้อนหลังไม่ได้ ต้องทำรายการปรับปรุงในงวดถัดไป",
    "บรรทัดสุดท้ายของการ์ด",
  ].join("\n");
const exp = new Date(Date.now() + 24 * 3600_000);
let n = 0;
const mk = (conversationId: string, kind: string, summary: string, payload: unknown, risk = "NORMAL") =>
  P.aiProposal.create({ data: { tenantId: tid, conversationId, kind, summary, payload, risk, expiresAt: exp, createdAt: new Date(Date.now() - 60_000 * (30 - n++)) } });
const kb = (title: string) => ({ title, body: "QC" });
const steps = (xs: [string, string, unknown][]) => xs.map(([kind, summary, payload]) => ({ kind, summary, payload, status: "PENDING" }));
const ids = {
  dead: (await mk(deadConv, "kb_create_article", "เพิ่มบทความ \"วิธีล้างอุปกรณ์\" เข้าคลังความรู้", kb("ล้างอุปกรณ์"))).id,
  deadGrant: (await mk(deadGrantConv, "kb_create_article", "เพิ่มบทความ \"วิธีจองทริป\" เข้าคลังความรู้", kb("จองทริป"))).id,
  grantLong: (await mk(grantConv, "kb_create_article", card("ปรับเงินเดือนประจำปี 2570"), kb("ปรับเงินเดือน"))).id,
  grantPii: (await mk(grantConv, "kb_create_article", "เพิ่มเบอร์ร้าน 081-234-5678 ในบทความติดต่อ", kb("ติดต่อ"))).id,
  short: (await mk(keyConv, "kb_create_article", "เพิ่มบทความ \"เวลาเปิดร้าน\" เข้าคลังความรู้", kb("เวลาเปิดร้าน"))).id,
  long: (await mk(keyConv, "kb_create_article", card("อนุมัติงวดเงินเดือน ธันวาคม 2569"), kb("งวดเงินเดือน"))).id,
  destructive: (await mk(keyConv, "inventory_archive_item", card("เก็บสินค้า \"BCD รุ่นเก่า 1\" ถาวร และปิดงวดที่เกี่ยวข้อง"), { systemId: inv.id, itemId: items[0].id }, "DESTRUCTIVE")).id,
  shortDestructive: (await mk(chatConv, "inventory_archive_item", "เก็บสินค้า \"BCD รุ่นเก่า 2\" ถาวร (เลิกขาย)", { systemId: inv.id, itemId: items[1].id }, "DESTRUCTIVE")).id,
  chatLong: (await mk(chatConv, "inventory_archive_item", card("เก็บสินค้า \"BCD รุ่นเก่า 3\" ถาวร และปิดงวดที่เกี่ยวข้อง"), { systemId: inv.id, itemId: items[2].id }, "DESTRUCTIVE")).id,
  roomLong: (await mk(roomConv, "kb_create_article", card("จ่ายเงินเดือนงวดธันวาคม 2569"), kb("จ่ายเงินเดือน"))).id,
  roomShort: (await mk(roomConv, "kb_create_article", "เพิ่มบทความ \"ปฏิทินวันจ่าย\"", kb("ปฏิทินวันจ่าย"))).id,
  chatReject: (await mk(chat2Conv, "kb_create_article", card("จ่ายเงินเดือนงวดมกราคม 2570"), kb("งวดมกราคม"))).id,
  chatHandled: (await mk(chat2Conv, "kb_create_article", card("จ่ายโบนัสประจำปี 2569"), kb("โบนัส"))).id,
  chatHandled2: (await mk(chat2Conv, "kb_create_article", card("จ่ายค่าล่วงเวลาธันวาคม"), kb("ล่วงเวลา"))).id,
  chatFit: (await mk(chat2Conv, "kb_create_article", ["ปรับค่าตำแหน่งหัวหน้างาน", ...Array.from({ length: 18 }, (_, i) => `${i + 1}. ปรับค่าตำแหน่ง ${(1000 + i * 250).toLocaleString("en-US")}.00 บาท`), "บรรทัดสุดท้ายของการ์ด"].join("\n"), kb("ค่าตำแหน่ง"))).id,
  chatInline: (await mk(chat2Conv, "kb_create_article", "เพิ่มบทความ \"วันหยุดปีใหม่\"", kb("วันหยุดปีใหม่"))).id,
  roomEdited: (await mk(room2Conv, "kanban.cards.create", "สร้างการ์ดงาน \"ปิดงบปลายปี\"\nบอร์ด: งานบัญชี\nกำหนดเสร็จ: 31 ธันวาคม 2569", { opId: "cards.create", input: { title: "ปิดงบปลายปี", description: "รวมใบเสร็จทุกสาขา", dueDate: "2026-12-31" }, _edited: { at: new Date().toISOString(), byUserId: u.id, before: {} } })).id,
  roomPlanOne: (await P.aiPlan.create({ data: { tenantId: tid, conversationId: room2Conv, title: "เพิ่มบทความ", stepsJson: steps([["kb_create_article", "เพิ่มบทความ \"ติดต่อเรา\"", kb("ติดต่อเรา")]]), hasDestructive: false, expiresAt: exp } })).id,
  roomPlanLong: (
    await P.aiPlan.create({
      data: {
        tenantId: tid,
        conversationId: room2Conv,
        title: "ปิดรอบสต๊อกปลายปีของทุกสาขา แล้วเก็บสินค้ารุ่นเก่าออกจากระบบถาวร พร้อมบันทึกบทความแจ้งทีมขายว่ารุ่นไหนเลิกขาย และเริ่มใช้ราคาใหม่ตั้งแต่วันที่ 1 มกราคม 2570 เป็นต้นไป (ท้ายชื่อแผน)",
        stepsJson: steps([["kb_create_article", "เพิ่มบทความ \"รุ่นที่เลิกขาย\"", kb("รุ่นที่เลิกขาย")], ["inventory_archive_item", "เก็บสินค้า \"BCD รุ่นเก่า 1\" ถาวร", { systemId: inv.id, itemId: items[0].id }]]),
        hasDestructive: true,
        expiresAt: exp,
      },
    })
  ).id,
  roomPlanBroken: (await P.aiPlan.create({ data: { tenantId: tid, conversationId: room2Conv, title: "แผนที่ข้อมูลขั้นไม่ครบ", stepsJson: [...steps([["kb_create_article", "เพิ่มบทความ \"ขั้นที่หนึ่ง\"", kb("ขั้นที่หนึ่ง")]]), { kind: "inventory_archive_item", payload: { systemId: inv.id, itemId: items[1].id }, status: "PENDING" }], hasDestructive: true, expiresAt: exp } })).id,
  plan: (
    await P.aiPlan.create({
      data: {
        tenantId: tid,
        conversationId: keyConv,
        title: "อนุมัติใบลา 5 ใบพร้อมกัน",
        stepsJson: steps([1, 2, 3, 4, 5].map((i) => ["kb_create_article", `อนุมัติใบลา ${names[i]}\nประเภท: ลากิจ → อนุมัติ\nวันที่: ${i + 3}–${i + 5} มกราคม 2570 (3 วัน)\nวันลาคงเหลือหลังอนุมัติ: ${6 - i} วัน`, kb(`ใบลา ${i}`)] as [string, string, unknown])),
        hasDestructive: false,
        expiresAt: exp,
      },
    })
  ).id,
};
const seed = { tenantId: tid, token, roomId: room.id, room2Id: room2.id, conversations: { chat2: chat2Conv, key: keyConv, dead: deadConv, chat: chatConv, grant: grantConv }, ids };
if (process.env.SEED_OUT) writeFileSync(process.env.SEED_OUT, JSON.stringify(seed));

// ───────── server ─────────
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
const srv = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (req.method === "OPTIONS") return void res.writeHead(204, CORS).end();
  if (url.pathname === "/__db") {
    const [ps, pl] = await Promise.all([P.aiProposal.findMany({ where: { tenantId: tid }, select: { id: true, status: true } }), P.aiPlan.findMany({ where: { tenantId: tid }, select: { id: true, status: true } })]);
    return void res.writeHead(200, { ...CORS, "content-type": "application/json" }).end(JSON.stringify([...ps, ...pl]));
  }
  const m = url.pathname.startsWith("/api/mobile/") ? match(url.pathname.slice("/api/mobile/".length).split("/").filter(Boolean)) : null;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  try {
    const mod = m ? ((await import(m.file)) as Any) : null;
    const h = mod?.[req.method ?? "GET"];
    if (!m || !h) {
      console.log(`${req.method} ${url.pathname} -> ${m ? 405 : "404 (no route)"}`);
      return void res.writeHead(m ? 405 : 404, { ...CORS, "content-type": "text/html" }).end("<!doctype html><title>404</title>"); // แบบ Next: ไม่มีเส้น = หน้า HTML
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
    const r: Response = await h(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) }), { params: Promise.resolve(m.params) });
    const out = Buffer.from(await r.arrayBuffer());
    if (req.method !== "GET") console.log(`${req.method} ${url.pathname} ${Buffer.concat(chunks).toString().slice(0, 120)} -> ${r.status} ${out.toString().slice(0, 200)}`);
    res.writeHead(r.status, { ...CORS, "content-type": r.headers.get("content-type") ?? "application/json" }).end(out);
  } catch (e) {
    console.log(`${req.method} ${url.pathname} -> 500 ${String((e as Error).message).slice(0, 200)}`);
    res.writeHead(500, { ...CORS, "content-type": "application/json" }).end('{"error":"server_error"}');
  }
});
const PORT = Number(process.env.PORT ?? 4781);
srv.listen(PORT, "127.0.0.1", () => console.log(`READY ${PORT} root=${ROOT} tenant=${tid}`));
let closing = false;
async function cleanup() {
  if (closing) return;
  closing = true;
  srv.close();
  const tables = (await P.$queryRawUnsafe(
    `select c.table_name as t from information_schema.columns c join information_schema.tables x on x.table_name=c.table_name and x.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and x.table_type='BASE TABLE'`,
  )) as { t: string }[];
  for (let round = 0; round < 6; round++) for (const { t: tb } of tables) await P.$executeRawUnsafe(`delete from "${tb}" where "tenantId" = $1`, tid).catch(() => 0);
  await P.session.deleteMany({ where: { userId: u.id } });
  await P.user.deleteMany({ where: { id: u.id } });
  await P.tenant.deleteMany({ where: { id: tid } });
  console.log(`CLEAN tenants left=${await P.tenant.count({ where: { id: tid } })}`);
  await P.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void cleanup());
process.on("SIGINT", () => void cleanup());
