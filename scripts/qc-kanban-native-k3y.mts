// QC — บอร์ดงาน ใบ K3y: ขั้น "แจ้งเตือนคน" ของกฎรอเช้าเมื่อเหตุคือใบลูกงานซ้ำเกิดกลางคืน · ปุ่ม/เหตุการณ์สดอ่านของที่คนแก้ใหม่ก่อนทุกขั้น · บรรทัดสรุปของตัวกวาด
// บันทึก: ledger/native-plan/kanban-briefs/K3y-notes.md · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3v
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3Y-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// วันสมมุติคิดจากวันที่รัน ไม่มีวันตายตัว · ไม่จับเวลาจริง ⇒ ฐานช้าไม่ทำให้แดง
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3y · เฉพาะหัวข้อ: K3Y_ONLY=1,2
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
/** ทำระหว่างที่เว็บฮุคของปุ่มกำลังรอ */
let hook: () => Promise<void> = async () => {};
const pushed: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) { const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) pushed.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
  if (u.startsWith("https://hook-k3y.invalid/")) { await hook(); return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://api.resend.com/")) return new Response("{}", { status: 200 });
  return realFetch(url as Any, o as Any);
}) as typeof fetch;

/** บรรทัดสรุปของตัวกวาดมีหลายร้อยบรรทัดในชุดนี้ — แสดงเฉพาะหัวข้อ 8 ซึ่งดักเอง */
const realLog = console.log;
console.log = (...x: unknown[]) => { if (!String(x[0]).startsWith("[kanban-sweep]")) realLog(...x); };
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
/** `K3Y_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3Y_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3Y-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3y")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3y-${rand}`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; text: string };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const rec = (await import("@/lib/modules/kanban/recurrence" as string)) as Any;
  const au = (await import("@/lib/modules/kanban/automation" as string)) as Any;
  const rem = (await import("@/lib/modules/kanban/reminders" as string)) as Any;

  // ═══ ร้าน · คน · คีย์ ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3Y-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const A = { tenantId: T, systemId: SYS };
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const uid = {} as Record<string, string>;
  const tok = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: `คน ${key} ${rand}` } });
    USERS.push(u.id); uid[key] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    tok[key] = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("adm", "STAFF", ALL);
  await mkPerson("ed", "STAFF", ALL);
  await mkPerson("vw", "STAFF", ALL);
  const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes: expandBundles(["kanban-admin"]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id);
  const RAW = k.rawKey as string;

  type Board = { id: string; todo: string; doing: string; label: string };
  const mkBoard = async (name: string, at = A, roles: Record<string, string> = {}, visibility = "TENANT"): Promise<Board> => {
    const b = await P.kanbanBoard.create({ data: { ...at, name: `${name} ${rand}`, visibility, cardNoSeq: 100_000 } });
    const col = async (n: string, position: string) => (await P.kanbanColumn.create({ data: { ...at, boardId: b.id, name: n, position } })).id as string;
    const label = (await P.kanbanLabel.create({ data: { ...at, boardId: b.id, name: "ด่วน", color: "RED", sortOrder: 0 } })).id as string;
    await P.kanbanBoardMember.createMany({ data: Object.entries(roles).map(([n, role]) => ({ tenantId: at.tenantId, boardId: b.id, userId: uid[n]!, role })) });
    return { id: b.id, todo: await col("รอทำ", "a0"), doing: await col("กำลังทำ", "a1"), label };
  };
  let no = 0;
  const cardData = (b: Board, at: typeof A, o: Any = {}) => { no++; return { ...at, boardId: b.id, columnId: b.todo, title: `งาน ${no} ${rand}`, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, ...o }; };
  const mkCard = async (b: Board, o: Any = {}, at = A) => (await P.kanbanCard.create({ data: cardData(b, at, o) })).id as string;

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const cool = async () => { for (const x of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }); };
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => {
    await cool();
    const headers: Record<string, string> = { authorization: `Bearer ${n === "คีย์" ? RAW : tok[n]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("/").filter(Boolean);
    const r: Response = n === "คีย์" ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); const b = JSON.parse(text) as Any;
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };
  const NONE = "nosuchid0000000000000000";

  const D = (s: string) => new Date(`${s}+07:00`);
  const lab = (await import("@/lib/modules/kanban/labels" as string)) as Any;
  const cards = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { moveCard } = (await import("@/lib/modules/kanban/moves" as string)) as Any;
  const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any;
  const { runForEvent } = (await import("@/lib/automation/engine" as string)) as Any;
  const AL = au.RULE_LIMITS as Record<string, number>;
  const byHand = { ...A, actorUserId: uid.owner, actor: { userId: uid.owner, role: "OWNER", unitAccess: ["*"], permissions: {} } };
  /** แทนคำสั่งของฐานชั่วคราว · `hit` ตอบว่าครั้งนี้ล้มไหม */
  const failing = async <R,>(o: Any, m: string, hit: (a: Any) => boolean, run: () => Promise<R>): Promise<R> => { const was = o[m]; o[m] = (...a: Any[]) => (hit(a[0]) ? Promise.reject(new TypeError(`ลับ${rand}`)) : was.apply(o, a)); try { return await run(); } finally { o[m] = was; } };
  /** คิวเหตุการณ์ไม่ถูกปลุกเองในโพรเซสนี้ — ชุดนี้หยิบเหตุการณ์ของการ์ดตัวเองส่งเข้าเอนจินตัวจริง (`drain`) ตามลำดับที่เกิด */
  (globalThis as Any)[Symbol.for("shark.core.after-drain.pendingSince")] = { since: Infinity, lastWake: 0, run: async () => {}, timer: null, started: null };
  const seen = new Set<string>();
  const eventsOf = async (ids: string[]) => ((await P.outboxEvent.findMany({ where: { tenantId: { in: TENANTS }, type: { startsWith: "kanban." }, OR: ids.map((id) => ({ payload: { path: ["cardId"], equals: id } })) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })) as Any[]);
  const drain = async (ids: string[], post: (u: string) => Promise<void> = async () => {}) => { const ran: string[] = []; for (let i = 0; i < 10; i++) { const todo = (await eventsOf(ids)).filter((e) => !seen.has(e.id)); if (todo.length === 0) break; for (const e of todo) { seen.add(e.id); await P.outboxEvent.updateMany({ where: { id: e.id }, data: { status: "DONE", processedAt: new Date() } }); await runForEvent({ id: e.id, tenantId: e.tenantId, type: e.type, payload: e.payload, systemId: e.systemId }, { post }); ran.push(e.type); } } return ran; };

  // วันสมมุติ = พรุ่งนี้ตามเวลาไทยของวันที่รัน (ยังไม่ถึงเช้าเสมอ ไม่ว่ารันกี่โมง) · `YDAY` = วันที่ผ่านไปแล้ว
  const dayOf = (n: number) => new Date(Date.now() + 7 * HOUR + n * DAY).toISOString().slice(0, 10);
  const [TODAY, PREV] = [dayOf(1), dayOf(0)]; const at = (t: string, d = TODAY) => D(`${d}T${t}:00`); const BORN = new Date(at("03:00").getTime() + 700);
  type Shop = { a: typeof A; b: Board };
  const child = async (parent: string) => ((await P.kanbanCard.findFirst({ where: { recurrenceParentId: parent }, orderBy: { createdAt: "desc" } })) as Any).id as string;
  /** งานซ้ำหนึ่งใบ + ลูกที่ตัวกวาดสร้าง (ยังไม่ส่งเหตุการณ์เข้ากฎ) */
  const born = async (s: Shop, due: string, people: string[], o: Any = {}, when = BORN) => { const day = new Date(when.getTime() + 7 * HOUR).toISOString().slice(0, 10); const p = await mkCard(s.b, { dueAt: new Date(at(due, day).getTime() - DAY), recurrenceRule: "FREQ=DAILY", createdById: uid.adm, ...o }, s.a); for (const n of people) await P.kanbanCardAssignee.create({ data: { cardId: p, userId: uid[n], tenantId: s.a.tenantId, assignedAt: new Date(Date.now() - 1000 + people.indexOf(n)) } }); if (people[0]) await P.kanbanCard.update({ where: { id: p }, data: { assigneeUserId: uid[people[0]] } }); await rec.sweepRecurringCards(when, { parentIds: [p] }); return child(p); };
  const shop = async (s: string, open: string | null, quiet: Any = undefined, tz = "Asia/Bangkok"): Promise<Shop> => {
    const t = await mkTenant(s); const a = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บอร์ดงาน ${s} ${rand}`)).id as string };
    await P.membership.create({ data: { userId: uid.owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    if (open) { const chat = (await createSystem(t, "CHAT", `แชท ${rand}`)).id as string; const businessHours = { tz, note: null, holidays: [], days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, open, close: "23:59" })) }; await P.chatSetting.upsert({ where: { systemId: chat }, create: { tenantId: t, systemId: chat, businessHours }, update: { businessHours } }); }
    if (quiet) await P.settingValue.create({ data: { tenantId: t, key: "messaging.quietHours", scope: "TENANT", scopeId: t, value: quiet } });
    return { a, b: await mkBoard(s, a) };
  };
  /** บอร์ดใหม่ในร้านหลัก · เครื่องรับ push ของทุกคน */
  const main = async (name: string, roles: Record<string, string> = { adm: "ADMIN", ed: "EDITOR" }, visibility = "TENANT"): Promise<Shop> => ({ a: A, b: await mkBoard(name, A, roles, visibility) });
  for (const x of ["owner", "adm", "ed", "vw"]) await P.pushDevice.create({ data: { userId: uid[x], tenantId: T, expoToken: `ExponentPushToken[${TAG}-${x}]`, platform: "ios" } });
  let n = 0;
  /** กฎหนึ่งใบ — ชื่อกฎ = หัวข้อใบแจ้งของมัน */
  const mkRule = async (s: Shop, event: string, actions: Any[], o: Any = {}) => { n++; return (await P.automationRule.create({ data: { ...s.a, boardId: s.b.id, name: `กฎ ${n} ${rand}`, kind: "RULE", event, conditions: [], actions, actionType: "NOTIFY", actionConfig: {}, enabled: true, ...o } })).id as string; };
  const say = (to: Any, message = "ข่าว {ชื่อการ์ด}") => ({ type: "notify", params: { to, message } });
  const hookTo = (tag: string) => ({ type: "webhook", params: { url: `https://hook-k3y.invalid/${tag}` } });
  const nameOf = (id: string) => Object.entries(uid).find(([, v]) => v === id)?.[0] ?? "?";
  const ruleSlips = async (ruleId: string) => { const r = (await P.automationRule.findUnique({ where: { id: ruleId } })) as Any; return (await P.appNotification.findMany({ where: { tenantId: r.tenantId, title: r.name }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })) as Any[]; };
  const told = async (ruleId: string) => (await ruleSlips(ruleId)).map((x) => nameOf(x.recipientUserId)).sort();
  const runOf = async (ruleId: string) => (await P.automationRun.findMany({ where: { ruleId }, orderBy: { createdAt: "asc" } })) as Any[];
  const tick = (h: number, ids: string[], ms = 1500) => au.sweepScheduledRules(new Date(at("00:00").getTime() + h * HOUR + ms), { ruleIds: ids }) as Promise<number>;
  /** เดินนาฬิกา (cron ซ้อนสองตัวทุกชั่วโมง) → กฎ → "ชั่วโมง คน" */
  const clock = async (ids: string[], from = 4, to = 12) => { const out = new Map<string, string[]>(); const had = new Map<string, number>(); const take = async (h: string) => { for (const id of ids) { const all = await ruleSlips(id); out.set(id, [...(out.get(id) ?? []), ...all.slice(had.get(id) ?? 0).map((x) => `${h} ${nameOf(x.recipientUserId)}`)]); had.set(id, all.length); } }; await take("ตอนเกิด"); for (let h = from; h <= to; h++) { await Promise.all([tick(h, ids), tick(h, ids)]); await take(`${String(h).padStart(2, "0")}:00`); } return (id: string) => (out.get(id) ?? []).sort(); };
  const page = async (b: Board) => (await go("adm")("GET", `/boards/${b.id}/automation/runs`)).data.items as Any[];

  // ═══ 1 เวลาออก ═══
  await section("1", "ขั้นแจ้งเตือนของกฎที่ทำงานเพราะใบลูกงานซ้ำเกิดตอนกลางคืน: ออกตอนเช้าของร้าน", async () => {
    const rows: [string, Shop, string, string[]][] = [
      ["ไม่ตั้งค่า", await shop("p", null), "17:00", ["08:00 owner"]], ["ไม่ตั้งค่า ส่ง 07:00", await shop("p7", null), "07:00", ["08:00 owner"]], ["เปิด 11:00", await shop("c", "11:00"), "18:00", ["11:00 owner"]], ["เปิด 11:00 ส่ง 10:00", await shop("c10", "11:00"), "10:00", ["08:00 owner"]],
      ["เปิด 09:30", await shop("h", "09:30"), "17:00", ["10:00 owner"]], ["เปิด 11:00 เงียบถึง 07:00 ส่ง 10:00", await shop("q", "11:00", { start: "22:00", end: "07:00" }), "10:00", ["07:00 owner"]], ["โตเกียว เปิด 09:00", await shop("tk", "09:00", undefined, "Asia/Tokyo"), "17:00", ["07:00 owner"]], ["ลอสแอนเจลิส เปิด 09:00 (ใบเกิดบ่ายของร้าน)", await shop("la", "09:00", undefined, "America/Los_Angeles"), "17:00", ["ตอนเกิด owner"]],
    ];
    const rules: string[] = [], kids: string[] = []; for (const [, s, due] of rows) { rules.push(await mkRule(s, "kanban.card.created", [say([uid.owner])])); kids.push(await born(s, due, ["owner"])); await drain([kids.at(-1)!]); }
    const got = await clock(rules); console.log(rows.map(([k], i) => `      ${k} → ${got(rules[i]!).join(" · ") || "ไม่มี"}`).join("\n"));
    chk("NK3Y-1.1", "ไม่มีใบตอนตีสาม · ออกตามตารางเช้าของร้าน · ใบเดียวแม้ cron ซ้อน · ร้านที่ใบเกิดหลังเช้าของร้านแล้ว = ส่งทันทีเหมือนเดิม", rows.every(([, , , want], i) => same(got(rules[i]!), want)), rows.map(([k], i) => `${k} ${got(rules[i]!)}`));
    const S = await main("ข้อความ"); pushed.length = 0; const [cr, as] = [await mkRule(S, "kanban.card.created", [say("admins", "มี {ชื่อการ์ด} ({เลขการ์ด}) ใน {คอลัมน์} ของ {บอร์ด}")]), await mkRule(S, "kanban.card.assigned", [say("assignees", "งานใหม่ {ชื่อการ์ด}")])]; const c = await born(S, "17:00", ["owner", "ed"]); const types = await drain([c]);
    chk("NK3Y-1.2", "เหตุการณ์ที่เกิดจากการสร้างใบลูกมีสองชนิด: created หนึ่ง assigned ต่อคน", same(types, ["kanban.card.created", "kanban.card.assigned", "kanban.card.assigned"]), types);
    const p0 = pushed.length; const g2 = await clock([cr, as]); const row = (await P.kanbanCard.findUnique({ where: { id: c }, include: { board: true, column: true } })) as Any; const link = `/app/sys/${SYS}/kanban/b/${S.b.id}?card=${c}`; const body = (await ruleSlips(cr))[0]?.body;
    chk("NK3Y-1.3", "กฎ 'การ์ดใหม่' และ 'มอบหมายงาน' ทั้งคู่รอเช้า · ถึงผู้ดูแลบอร์ด/ผู้รับผิดชอบคนละใบ · push ตอนเช้าไม่ใช่ตีสาม", same(g2(cr), ["08:00 adm", "08:00 owner"]) && same(g2(as), ["08:00 ed", "08:00 owner"]) && p0 === 0 && pushed.length === 4, [g2(cr), g2(as), p0, pushed.length]);
    chk("NK3Y-1.4", "หัวข้อ ข้อความ และลิงก์รูปเดิมทุกตัวอักษร", body === `มี ${row.title} (#${row.cardNo}) ใน ${row.column.name} ของ ${row.board.name} · ดูงาน ${link}`, body);
  });

  // ═══ 2 ขั้นอื่นไม่รอ · ประวัติ ═══
  await section("2", "ขั้นอื่นของกฎทำตามเวลาเดิม · ประวัติบอกจริง", async () => {
    const S = await main("สอง"); const order: string[] = []; const steps = [say("assignees", "หนึ่ง"), hookTo("a"), { type: "add_label", params: { labelId: S.b.label } }, { type: "assign", params: { userId: uid.vw } }, { type: "comment", params: { text: "บันทึก" } }, { type: "set_due", params: { offsetDays: 1, keepTime: true } }, say("admins", "สอง"), { type: "move_column", params: { columnId: S.b.doing } }];
    const r = await mkRule(S, "kanban.card.created", steps); const c = await born(S, "17:00", ["ed"]); await drain([c], async (u) => { order.push(u); });
    const now = (await P.kanbanCard.findUnique({ where: { id: c }, include: { cardLabels: true, assignees: true, comments: true } })) as Any; const h0 = await runOf(r); const dto0 = (await page(S.b)).find((x) => x.ruleId === r);
    chk("NK3Y-2.1", "ตีสาม: เว็บฮุค ป้าย มอบหมาย ความเห็น เลื่อนวัน ย้ายคอลัมน์ ทำครบทันที ไม่รอขั้นแจ้งเตือน · ไม่มีใบถึงคน", order.length === 1 && now.cardLabels.length === 1 && same(now.assignees.map((x: Any) => nameOf(x.userId)).sort(), ["ed", "vw"]) && now.comments.length === 1 && now.dueAt.getTime() === at("17:00").getTime() + DAY && now.columnId === S.b.doing && (await told(r)).length === 0, [order.length, now.cardLabels.length, now.assignees.length, now.comments.length, now.columnId === S.b.doing, await told(r)]);
    chk("NK3Y-2.2", "ประวัติตอนตีสาม: หนึ่งแถว ไม่ใช่ล้ม บอกว่าขั้น 1 และ 7 เลื่อนไปส่งตอนเช้า · คำตอบมีธง `morningNotice: waiting`", h0.length === 1 && h0[0].status === "OK" && /เลื่อนการกระทำที่ 1, 7 .*ตอนเช้า/.test(h0[0].detail ?? "") && dto0?.morningNotice === "waiting" && dto0.skippedSteps === false, [h0.map((x) => [x.status, x.detail]), dto0]);
    await tick(8, [r]); const h1 = await runOf(r); const dto1 = (await page(S.b)).find((x) => x.ruleId === r);
    chk("NK3Y-2.3", "เช้า: ส่งทั้งสองขั้น · ผู้รับขั้นแรก = คนที่รับผิดชอบตอนกฎทำขั้นนั้น · ประวัติแถวเดิมบอกว่าส่งแล้ว", same(await told(r), ["adm", "ed", "owner"]) && h1.length === 1 && h1[0].status === "OK" && /ส่งการกระทำที่ 1, 7 .*ตอนเช้าแล้ว/.test(h1[0].detail ?? "") && dto1?.morningNotice === "sent", [await told(r), h1.map((x) => [x.status, x.detail]), dto1]);

    const F = await main("ล้มกลาง"); const f = await mkRule(F, "kanban.card.created", [say("assignees", "ก่อนล้ม"), hookTo("x"), { type: "add_label", params: { labelId: F.b.label } }, say("admins", "หลังล้ม")]); const fc = await born(F, "17:00", ["ed"]); await drain([fc], async () => { throw new Error("ปลายทางตอบรหัส 500"); }); const f0 = await runOf(f); await tick(8, [f]); const f1 = await runOf(f);
    chk("NK3Y-2.4", "เว็บฮุคขั้น 2 ล้ม: ประวัติล้มที่ขั้น 2 หัวข้อความรูปเดิม · ใบของขั้น 1 ยังออกตอนเช้า · ขั้นหลังที่ล้มไม่ทำ และแถวยังเป็นล้ม", f0.length === 1 && f0[0].status === "FAILED" && /^การกระทำที่ 2 \([^)]*\): ปลายทางตอบรหัส 500/.test(f0[0].detail) && /เลื่อนการกระทำที่ 1 /.test(f0[0].detail) && same(await told(f), ["ed"]) && f1[0].status === "FAILED" && /^การกระทำที่ 2 /.test(f1[0].detail) && /ส่งการกระทำที่ 1 /.test(f1[0].detail) && (await P.kanbanCardLabel.count({ where: { cardId: fc } })) === 0, [f0.map((x) => x.detail), f1.map((x) => [x.status, x.detail]), await told(f)]);

    const K = await main("ลูกโซ่"); const done = (await P.kanbanColumn.create({ data: { ...A, boardId: K.b.id, name: "เสร็จ", position: "a2", isDoneColumn: true } })).id as string; const mv = await mkRule(K, "kanban.card.created", [{ type: "move_column", params: { columnId: K.b.doing } }]); const on = await mkRule(K, "kanban.card.moved", [say("assignees", "ถูกย้าย")]); const kc = await born(K, "17:00", ["ed"]); const kt = await drain([kc]); const k0 = await told(on); await tick(8, [mv, on]);
    chk("NK3Y-2.5", "กฎย้ายใบที่เพิ่งเกิด แล้วกฎ 'ถูกย้าย' ทำงานต่อ: ใบแจ้งของกฎที่สองรอเช้าด้วย", kt.includes("kanban.card.moved") && k0.length === 0 && same(await told(on), ["ed"]), [kt, k0, await told(on)]);
    await P.automationRule.updateMany({ where: { id: { in: [mv, on] } }, data: { enabled: false } }); const mine = await mkRule(K, "kanban.card.created", [say("assignees", "ปิดเอง"), { type: "move_column", params: { columnId: done } }]); const cp = await mkRule(K, "kanban.card.completed", [say("assignees", "เสร็จแล้ว")]); const dc = await born(K, "17:00", ["ed"]); await drain([dc]); const d0 = [await told(mine), await told(cp)]; await tick(8, [mine, cp]);
    chk("NK3Y-2.6", "กฎเองเป็นคนปิดงาน (แจ้ง → ย้ายไปเสร็จ): ใบยังออกตอนเช้า ไม่ถือว่า 'เสร็จก่อนเช้า' · กฎ 'งานเสร็จ' ที่ตามมาก็รอเช้า", same(d0, [[], []]) && same(await told(mine), ["ed"]) && same(await told(cp), ["ed"]), [d0, await told(mine), await told(cp)]);
    const Z = await main("สลับ"); const sw = await mkRule(Z, "kanban.card.created", [say("assignees", "ส่งต่อแล้ว"), { type: "unassign_all" }, { type: "assign", params: { userId: uid.vw } }, say("assignees", "คุณรับต่อ")]); const asg = await mkRule(Z, "kanban.card.assigned", [say([uid.owner], "มอบงาน")]); const zc = await born(Z, "17:00", ["ed"]); await drain([zc]); const z0 = [await told(sw), await told(asg)]; await tick(8, [sw, asg]);
    chk("NK3Y-2.7", "กฎเองปลดคนเดิมแล้วมอบคนใหม่: คนเดิมได้ใบขั้นแรก คนใหม่ได้ใบขั้นหลัง (เท่าที่เคยได้ตอนตีสาม) · เหตุการณ์มอบหมายของคนที่ถูกปลดไปแล้วก็ยังรอเช้า", same(z0, [[], []]) && same((await ruleSlips(sw)).map((x) => `${nameOf(x.recipientUserId)} ${x.body.split(" · ")[0]}`).sort(), ["ed ส่งต่อแล้ว", "vw คุณรับต่อ"]) && same(await told(asg), ["owner"]), [z0, (await ruleSlips(sw)).map((x) => [nameOf(x.recipientUserId), x.body]), await told(asg)]);
  });

  // ═══ 3 เปลี่ยนก่อนเช้า ═══
  await section("3", "การ์ด ผู้รับ หรือกฎเปลี่ยนก่อนเช้า", async () => {
    type Act = (x: { id: string; rule: string; s: Shop }) => Promise<unknown>; const upd = (data: Any): Act => ({ id }) => P.kanbanCard.update({ where: { id }, data }); const set = (...p: string[]): Act => ({ id }) => cards.setCardAssignees(byHand, id, p.map((x) => uid[x]));
    const cases: [string, Act, string[], RegExp][] = [
      ["ไม่มีอะไรเปลี่ยน", async () => {}, ["ed", "owner"], /ส่งการกระทำที่ 1/], ["เสร็จ", upd({ completedAt: new Date() }), [], /เสร็จ/], ["เก็บ", ({ id }) => cards.archiveCard(byHand, id), [], /เก็บ/], ["บอร์ดเข้าคลัง", ({ s }) => P.kanbanBoard.update({ where: { id: s.b.id }, data: { status: "ARCHIVED" } }), [], /คลัง/],
      ["ถอดหนึ่งคน", set("owner"), ["owner"], /ส่งการกระทำที่ 1/], ["ถอดทุกคน", set(), [], /ผู้รับ/], ["คนใหม่แทน", set("vw"), [], /ผู้รับ/], ["ปิดกฎ", ({ rule }) => P.automationRule.update({ where: { id: rule }, data: { enabled: false } }), [], /กฎถูกปิด/],
      ["ถอนสิทธิ์ร้าน", () => P.membership.updateMany({ where: { tenantId: T, userId: uid.ed }, data: { acceptedAt: null } }), ["owner"], /ส่งการกระทำที่ 1/], ["แก้กฎให้ไม่แจ้งแล้ว", ({ rule, s }) => P.automationRule.update({ where: { id: rule }, data: { actions: [{ type: "add_label", params: { labelId: s.b.label } }] } }), [], /กฎถูกแก้/],
    ];
    const back = () => P.membership.updateMany({ where: { tenantId: T, userId: uid.ed }, data: { acceptedAt: new Date() } }); const bad: string[] = [];
    for (const [k, act, want, why] of cases) { const s = await main("เปลี่ยน"); const rule = await mkRule(s, "kanban.card.created", [say("assignees")]); const id = await born(s, "17:00", ["owner", "ed"]); await drain([id]); const night = await told(rule); await act({ id, rule, s }); await tick(8, [rule]); await tick(9, [rule]); await back(); const got = await told(rule); const run = (await runOf(rule))[0]; console.log(`      ${k} → ${got.join(" ") || "ไม่ส่ง"} · ${run?.detail}`); if (night.length || !same(got, want) || !why.test(run?.detail ?? "") || run.status !== "OK") bad.push(`${k} → คืน ${night} เช้า ${got} (ควร ${want}) ${run?.status} ${run?.detail}`); }
    chk("NK3Y-3.1", "เสร็จ/เก็บ/บอร์ดเข้าคลัง/ถอดคน/ปิดกฎ/แก้กฎก่อนเช้า = ไม่ส่ง พร้อมเหตุในประวัติ · คนที่ยังอยู่ยังได้ · คนใหม่ไม่ได้ใบของคืนก่อน", bad.length === 0, bad);
    const s = await main("ลบกฎ"); const [dr, tr] = [await mkRule(s, "kanban.card.created", [say("assignees", "ลบ")]), await mkRule(s, "kanban.card.created", [say("assignees", "เดิม {ชื่อการ์ด}")])]; const dn = ((await P.automationRule.findUnique({ where: { id: dr } })) as Any).name; const id = await born(s, "17:00", ["ed"]); await drain([id]); await P.automationRule.delete({ where: { id: dr } }); await cards.updateCardFields(byHand, id, { title: `ชื่อใหม่ ${rand}` }); await P.automationRule.update({ where: { id: tr }, data: { actions: [say("assignees", "แก้คำแล้ว {ชื่อการ์ด}")] } }); await tick(8, [dr, tr]); const gone = await P.appNotification.count({ where: { tenantId: T, title: dn } }); const left = (await runOf(dr))[0];
    chk("NK3Y-3.2", "ลบกฎก่อนเช้า = ไม่ส่ง ประวัติยังอยู่พร้อมเหตุ · ชื่อการ์ดและข้อความของกฎใช้ของตอนเช้า", gone === 0 && /กฎถูกลบ/.test(left?.detail ?? "") && (await ruleSlips(tr))[0]?.body.startsWith(`แก้คำแล้ว ชื่อใหม่ ${rand} · `), [gone, left?.detail, (await ruleSlips(tr)).map((x) => x.body)]);
  });

  // ═══ 4 งานบุคคล · การมองเห็น ═══
  await section("4", "การ์ดงานบุคคลและบอร์ดลับ", async () => {
    const N = `สมหญิง${rand}`; const H = await main("บุคคล"); pushed.length = 0; const r = await mkRule(H, "kanban.card.created", [say("assignees", "งาน {ชื่อการ์ด} ใน {คอลัมน์}")]); const [hc, pc] = [await born(H, "17:00", ["ed"], { title: `หาคนแทน: ${N} ลาป่วย`, sourceKey: `hrleave:${rand}-y` }), await born(H, "17:00", ["ed"])]; await drain([hc, pc]); await tick(8, [r]); const b = (await ruleSlips(r)).map((x) => x.body as string); const mine = b.find((x) => x.includes(hc)) ?? "", other = b.find((x) => x.includes(pc)) ?? "";
    chk("NK3Y-4.1", "ใบลูกที่เป็นการ์ดงานบุคคล: ใบและ push ใช้คำกลางแทนชื่อ · การ์ดทั่วไปออกชื่อตามเดิม", mine.startsWith("งาน การ์ดงานบุคคล ใน ") && !JSON.stringify([b, pushed]).includes("สมหญิง") && other.startsWith("งาน งาน ") && pushed.length === 2, [b, pushed.length]);
    const V = await main("ลับ", { ed: "EDITOR", adm: "ADMIN" }, "PRIVATE"); const v = await mkRule(V, "kanban.card.created", [say([uid.vw, uid.ed], "ลับ")]); const vc = await born(V, "17:00", ["ed"]); await drain([vc]); await P.kanbanBoardMember.deleteMany({ where: { boardId: V.b.id, userId: uid.ed } }); await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: V.b.id, userId: uid.vw, role: "VIEWER" } }); await tick(8, [v]);
    chk("NK3Y-4.2", "ผู้รับตัดสินจากคนที่เปิดบอร์ดได้ ณ ตอนส่ง: ถูกเอาออกจากบอร์ดลับก่อนเช้า = ไม่ได้ · เพิ่งถูกเชิญ = ได้", same(await told(v), ["vw"]), await told(v));
    const Q = await main("ลับสอง", { adm: "ADMIN" }, "PRIVATE"); const q = await mkRule(Q, "kanban.card.created", [say([uid.vw], "ลับ"), { type: "add_label", params: { labelId: Q.b.label } }]); const qc = await born(Q, "17:00", ["ed"]); await drain([qc]); await tick(8, [q]); const run = (await runOf(q))[0]; const dto = (await page(Q.b)).find((x) => x.ruleId === q);
    chk("NK3Y-4.3", "ไม่มีผู้รับที่เปิดบอร์ดได้: ไม่ส่ง ประวัติและธง `skippedSteps` บอกเหตุรูปเดิม", (await told(q)).length === 0 && run.status === "OK" && run.detail?.includes("ข้ามการกระทำที่ 1 (") && run.detail.includes("ไม่มีผู้รับที่เปิดบอร์ดนี้ได้") && dto?.skippedSteps === true && dto.morningNotice === "notSent", [run, dto]);
  });

  // ═══ 5 ไม่ซ้ำ ไม่หาย ═══
  await section("5", "เขียนใบไม่ได้ · ถูกตัดกลางทาง · เพดาน · พ้นวัน", async () => {
    const S = await main("ห้า"); const mk = async (acts: Any[] = [say("assignees")]) => { const r = await mkRule(S, "kanban.card.created", acts); const c = await born(S, "17:00", ["owner", "ed"]); await drain([c]); await P.automationRule.update({ where: { id: r }, data: { event: "" } }); return { r, c }; };
    const a = await mk(); let left = 1; await failing(P.appNotification, "create", (x) => x?.data?.body?.includes(a.c) && left-- > 0, () => tick(8, [a.r])); const a1 = await told(a.r);
    const b = await mk(); await failing(P.appNotification, "create", (x) => x?.data?.body?.includes(b.c) && x.data.recipientUserId === uid.ed, () => tick(8, [b.r])); const b1 = await told(b.r); const bw = (await runOf(b.r))[0]; const ops = (await P.opsEvent.findMany({ where: { tenantId: T, detail: { contains: b.r } } })) as Any[]; await tick(9, [b.r]); await tick(10, [b.r]); const b2 = await told(b.r);
    chk("NK3Y-5.1", "เขียนใบล้มครั้งเดียว = ลองซ้ำในรอบเดียวกัน · ล้มทั้งรอบ = อีกคนได้ ลง ERROR ไม่มีชื่อ ประวัติยังบอกว่ารอส่ง · ชั่วโมงหน้าได้ครบคนละใบ ไม่ซ้ำ", same(a1, ["ed", "owner"]) && same(b1, ["owner"]) && /เลื่อนการกระทำที่ 1/.test(bw?.detail ?? "") && ops.length === 1 && ops[0].level === "ERROR" && !JSON.stringify(ops).includes(`ลับ${rand}`) && same(b2, ["ed", "owner"]), [a1, b1, bw?.detail, ops, b2]);
    // ถูกตัดระหว่างขั้นที่สอง: แถวที่จองไว้ต้องอยู่แล้ว และใบต้องออก
    let mid: Any[] = []; const cr = await mkRule(S, "kanban.card.created", [say("assignees"), hookTo("cut"), { type: "add_label", params: { labelId: S.b.label } }]); const cc = await born(S, "17:00", ["owner", "ed"]); await drain([cc], async () => { mid = await runOf(cr); }); const row = (await runOf(cr))[0]; if (mid[0]) { const { id: _i, tenantId: _t, ruleId: _r, createdAt: _c, payload, ...rest } = mid[0]; await P.automationRun.update({ where: { id: row.id }, data: { ...rest, payload: payload ?? undefined } }); }
    await tick(8, [cr]); const c0 = await told(cr); await P.automationRun.update({ where: { id: row.id }, data: { createdAt: new Date(Date.now() - 20 * 60_000) } }); await tick(9, [cr]); await tick(10, [cr]); const c1 = await told(cr); const crow = (await runOf(cr))[0];
    chk("NK3Y-5.2", "กฎถูกตัดระหว่างขั้นถัดไป: แถวประวัติเขียนไว้ก่อนแล้วและไม่บอกว่าสำเร็จ · กฎที่ยังทำอยู่ไม่ถูกแตะ · พ้น 10 นาทีแล้วใบยังออก ใบเดียว", mid.length === 1 && mid[0].status === "FAILED" && /เลื่อน/.test(mid[0].detail) && !mid[0].detail.includes("ไม่ได้ทำ") && c0.length === 0 && same(c1, ["ed", "owner"]) && crow.status === "FAILED", [mid.map((x) => [x.status, x.detail]), c0, c1, crow?.detail]);
    const w = await mkRule(S, "kanban.card.created", [say("assignees"), { type: "add_label", params: { labelId: S.b.label } }]); const wc = await born(S, "17:00", ["ed"]); let no = 1; await failing(P.automationRun, "create", (x) => x?.data?.ruleId === w && no-- > 0, () => drain([wc])); const wr = await runOf(w); await tick(8, [w]);
    chk("NK3Y-5.3", "จองใบไว้ไม่ได้ (ฐานล้ม) = ขั้นนั้นล้มและขึ้นในประวัติ ไม่ใช่หายเงียบ", wr.length === 1 && wr[0].status === "FAILED" && /^การกระทำที่ 1 /.test(wr[0].detail) && (await told(w)).length === 0, [wr.map((x) => [x.status, x.detail])]);
    const many = [await mk(), await mk(), await mk()]; const M = au.MORNING_LIMITS ?? {}; const was = { ...M }; Object.assign(M, { perTenant: 2 }); await tick(8, many.map((x) => x.r)); const m1 = (await Promise.all(many.map((x) => told(x.r)))).filter((x) => x.length > 0).length; Object.assign(M, was); await tick(9, many.map((x) => x.r)); const m2 = (await Promise.all(many.map((x) => told(x.r)))).filter((x) => x.length === 2).length;
    chk("NK3Y-5.4", "เพดานต่อร้าน: ที่เหลือออกชั่วโมงถัดไป", m1 === 2 && m2 === 3, [m1, m2]);
    const e = await mk(); await tick(8 + 25, [e.r]); const er = (await runOf(e.r))[0]; await tick(8 + 26, [e.r]); const key = { where: { tenantId: T, periodKey: { startsWith: "rule:" } } }; const kept = await P.kanbanDigestSent.count(key); await P.kanbanDigestSent.updateMany({ ...key, data: { sentAt: new Date(Date.now() - 91 * DAY) } }); await rem.sweepOverdue(new Date(), { cardIds: [a.c, b.c] }); const kept2 = await P.kanbanDigestSent.count(key);
    chk("NK3Y-5.5", "ส่งไม่ได้จนพ้น 24 ชม. = เลิกส่ง ขึ้นว่าล้ม · หลักฐานกันซ้ำเก่ากว่า 90 วันถูกล้างรอบรายวัน", (await told(e.r)).length === 0 && er.status === "FAILED" && /^การกระทำที่ 1 \([^)]*\): /.test(er.detail) && kept - kept2 === 4, [er?.status, er?.detail, kept, kept2]);
    const x = await mk(); const xr = (await runOf(x.r))[0]; await P.kanbanDigestSent.create({ data: { tenantId: T, userId: uid.ed, periodKey: `rule:${x.c}:${xr.id}:1` } }); await tick(8, [x.r]); await tick(9, [x.r]);
    chk("NK3Y-5.6", "ถูกตัดหลังจองหลักฐานแต่ก่อนเขียนใบ: รอบถัดไปรู้ว่าไม่มีใบจึงส่งให้ ไม่หาย ไม่ซ้ำ", same(await told(x.r), ["ed", "owner"]), await told(x.r));
  });

  // ═══ 6 เหตุอื่น = เดิม ═══
  await section("6", "กฎเดียวกันจากเหตุอื่น: แจ้งทันทีเหมือนเดิม", async () => {
    const S = await main("หก"); const mk = (ev: string, m: string, o: Any = {}) => mkRule(S, ev, [say("assignees", m)], o); const only = async (r: string[]) => { await P.automationRule.updateMany({ where: { boardId: S.b.id, id: { notIn: r } }, data: { enabled: false } }); }; const plainRun = async (r: string) => { const x = await runOf(r); return x.length === 1 && x[0].status === "OK" && x[0].detail === null && x[0].scheduledAt === null && x[0].payload === null; };
    const cr = await mk("kanban.card.created", "เกิด"); const hand = await go("adm")("POST", `/boards/${S.b.id}/cards`, { columnId: S.b.todo, title: `คนสร้าง ${rand}`, assigneeUserId: uid.ed }); const hid = hand.data?.id ?? hand.data?.card?.id; await drain([hid]);
    chk("NK3Y-6.1", "คนสร้างการ์ดธรรมดา (ทุกเวลา): กฎแจ้งทันที ประวัติเหมือนเดิม", same(await told(cr), ["ed"]) && (await plainRun(cr)), [hand.status, hand.text.slice(0, 200), await told(cr), await runOf(cr)]);
    const c = await born(S, "17:00", ["ed"]); await only([]); await drain([c]); const [as, mv, cp] = [await mk("kanban.card.assigned", "มอบ"), await mk("kanban.card.moved", "ย้าย"), await mk("kanban.card.completed", "เสร็จ")]; const done = (await P.kanbanColumn.create({ data: { ...A, boardId: S.b.id, name: "เสร็จ", position: "a2", isDoneColumn: true } })).id as string;
    await go("adm")("PATCH", `/cards/${c}/assignees`, { add: [uid.vw] }); await drain([c]); const t1 = await told(as); const c2 = await born(S, "17:00", ["ed"]); await P.automationRule.update({ where: { id: as }, data: { enabled: false } }); await drain([c2]); await P.automationRule.update({ where: { id: as }, data: { enabled: true } }); await P.automationRun.deleteMany({ where: { ruleId: as } }); await go("คีย์")("PATCH", `/cards/${c2}/assignees`, { add: [uid.vw] }); await drain([c2]); const t2 = await told(as);
    await moveCard({ ...byHand }, { cardId: c, toColumnId: S.b.doing }); await drain([c]); const t3 = await told(mv); await P.automationRun.deleteMany({ where: { ruleId: mv } }); await go("คีย์")("POST", `/cards/${c}/move`, { toColumnId: done }); await drain([c]); const t4 = [await told(mv), await told(cp)];
    chk("NK3Y-6.2", "คนหรือคีย์ REST มอบ/ย้าย/ปิด ใบลูกงานซ้ำเองก่อนเช้า: กฎแจ้งทันทีเหมือนเดิม", same(t1, ["ed", "vw"]) && same(t2, ["ed", "ed", "vw", "vw"]) && same(t3, ["ed", "vw"]) && same(t4, [["ed", "ed", "vw", "vw"], ["ed", "vw"]]), [t1, t2, t3, t4]);
    await only([]); const c3 = await born(S, "17:00", ["ed"]); await drain([c3]); const [dd, bt] = [await mk("", "ครบกำหนด", { kind: "DUE_DATE", dueOffsetDays: 0 }), await mk("", "ปุ่ม", { kind: "CARD_BUTTON" })]; const sch = await mkRule(S, "", [say([uid.owner], "ตามเวลา")], { kind: "SCHEDULED", scheduleCron: "0 3 * * *" }); await P.kanbanCard.updateMany({ where: { boardId: S.b.id, id: { not: c3 } }, data: { completedAt: new Date() } }); await au.sweepDueDateRules(at("03:00"), { ruleIds: [dd] }); await au.sweepScheduledRules(at("03:00"), { ruleIds: [sch] }); await au.runButton(byHand, byHand.actor, bt, { cardId: c3 });
    chk("NK3Y-6.3", "กฎตามวันครบกำหนด กฎตั้งเวลา และปุ่ม กับใบลูกใบเดียวกันตอนตีสาม: แจ้งทันทีเหมือนเดิม", same(await told(dd), ["ed"]) && same(await told(sch), ["owner"]) && same(await told(bt), ["ed"]) && (await runOf(dd))[0]?.detail === `due:${TODAY}` && (await plainRun(bt)), [await told(dd), await told(sch), await told(bt), await runOf(dd)]);
    await only([]); const [p1, p2] = [await main("กลางวัน"), await main("สาย")]; const [r1, r2] = [await mkRule(p1, "kanban.card.created", [say("assignees")]), await mkRule(p2, "kanban.card.created", [say("assignees")])]; const day = await born(p1, "17:00", ["ed"], {}, at("14:00")); const late = await born(p2, "17:00", ["ed"], {}, new Date(at("03:00", PREV).getTime() - DAY)); await drain([day, late]);
    chk("NK3Y-6.4", "ใบลูกที่ตัวกวาดสร้างตอนกลางวัน และเหตุการณ์ที่ค้างจนเลยเช้าไปแล้ว: แจ้งทันที", same(await told(r1), ["ed"]) && same(await told(r2), ["ed"]), [await told(r1), await told(r2)]);
  });

  // ═══ 7 อ่านใหม่ก่อนขั้น ═══
  await section("7", "ปุ่มและเหตุการณ์สด: ของที่คนแก้ระหว่างกฎทำงานไม่ถูกทับ", async () => {
    const S = await main("เจ็ด"); const [l2, l3] = [await P.kanbanLabel.create({ data: { ...A, boardId: S.b.id, name: "คนติด", color: "BLUE", sortOrder: 1 } }), await P.kanbanLabel.create({ data: { ...A, boardId: S.b.id, name: "คนปลด", color: "GREEN", sortOrder: 2 } })].map((x: Any) => x.id as string) as [string, string];
    const acts = [hookTo("slow"), { type: "add_label", params: { labelId: S.b.label } }, { type: "assign", params: { userId: uid.adm } }, { type: "set_due", params: { offsetDays: 2, keepTime: true } }, say("assignees", "ถึง {ชื่อการ์ด}"), { type: "comment", params: { text: "เรื่อง {ชื่อการ์ด}" } }];
    const live = await mkRule(S, "kanban.card.created", acts), btn = await mkRule(S, "", acts, { kind: "CARD_BUTTON" }), drop = await mkRule(S, "", [hookTo("slow"), { type: "remove_label", params: { labelId: l3 } }, { type: "unassign_all" }], { kind: "CARD_BUTTON" });
    const mk = async () => { const c = await mkCard(S.b, { dueAt: at("10:00") }); await lab.setCardLabels(byHand, c, [l3]); return c; }; const edit = (c: string) => async () => { await lab.changeCardLabelSet(byHand, c, { add: [l2], remove: [l3] }); await cards.changeCardAssignees(byHand, c, { add: [uid.ed] }); await cards.updateCardFields(byHand, c, { dueAt: at("15:00"), title: `คนแก้ชื่อ ${rand}` }); };
    const state = async (c: string, r: string) => { const x = (await P.kanbanCard.findUnique({ where: { id: c }, include: { cardLabels: true, assignees: true, comments: true } })) as Any; return { labels: x.cardLabels.map((y: Any) => y.labelId).sort(), people: x.assignees.map((y: Any) => nameOf(y.userId)).sort(), due: x.dueAt?.toISOString(), told: await told(r), say: (await ruleSlips(r))[0]?.body.split(" · ")[0], note: x.comments[0]?.body }; };
    const want = { labels: [S.b.label, l2].sort(), people: ["adm", "ed"], due: new Date(at("15:00").getTime() + 2 * DAY).toISOString(), told: ["adm", "ed"], say: `ถึง คนแก้ชื่อ ${rand}`, note: `เรื่อง คนแก้ชื่อ ${rand}` };
    const c1 = await mk(); await runForEvent({ tenantId: T, type: "kanban.card.created", payload: { boardId: S.b.id, cardId: c1 } }, { post: edit(c1) }); const s1 = await state(c1, live); chk("NK3Y-7.1", "กฎจากเหตุการณ์สด: คนแก้ป้าย ผู้รับ วันส่ง ชื่อ ระหว่างเว็บฮุค ของคนอยู่ครบ ของกฎเพิ่มเข้าไป", same(s1, want), [s1, want]);
    const c2 = await mk(); hook = edit(c2); const out = await go("adm")("POST", `/automation/buttons/${btn}/run`, { cardId: c2 }); hook = async () => {}; const s2 = await state(c2, btn); const h2 = await runOf(btn); chk("NK3Y-7.2", "ปุ่ม: เช่นกัน · คำตอบและประวัติรูปเดิม", same(s2, want) && out.status === 200 && same(out.data, { ok: true, ruleId: btn, skipped: [] }) && h2.length === 1 && h2[0].status === "OK" && h2[0].detail === null, [s2, out.status, out.data, h2.map((x) => x.detail)]);
    const c3 = await mk(); hook = async () => { await lab.changeCardLabelSet(byHand, c3, { add: [l2] }); await cards.changeCardAssignees(byHand, c3, { add: [uid.ed] }); }; await au.runButton(byHand, byHand.actor, drop, { cardId: c3 }); hook = async () => {}; const s3 = await state(c3, drop);
    chk("NK3Y-7.3", "ปลดป้าย/ปลดทุกคน หลังคนเพิ่มระหว่างรอ: ป้ายที่คนติดอยู่ครบ · คนที่เพิ่งเพิ่มถูกปลดด้วย (กฎสั่งปลดทั้งหมด)", same(s3.labels, [l2]) && s3.people.length === 0, s3);
    const O = await main("ปลายทาง"); const c4 = await mkCard(S.b); const seat = (await mirrorCard(byHand, { cardId: c4, toBoardId: O.b.id })).mirrorId as string; const two = await mkRule(O, "", [{ type: "assign", params: { userId: uid.adm } }, { type: "assign", params: { userId: uid.ed } }], { kind: "CARD_BUTTON" }); await au.runButton(byHand, byHand.actor, two, { cardId: seat }); const pp = (await cards.listCardAssignees(byHand, c4)).map(nameOf).sort();
    chk("NK3Y-7.4", "ปุ่มเว็บบนการ์ดสะท้อน มอบสองคนติดกัน: ได้ครบสองคนเหมือนเดิม (อ่านใหม่ต้องไม่ทำให้คนแรกหาย)", same(pp, ["adm", "ed"]), pp);
    const q: Record<string, number> = {}; const count = async (o: Any, m: string, k: string, run: () => Promise<Any>) => { const was = o[m]; o[m] = (...z: Any[]) => { q[k] = (q[k] ?? 0) + 1; return was.apply(o, z); }; try { return await run(); } finally { o[m] = was; } }; const plain = await mkRule(S, "", [{ type: "add_label", params: { labelId: l2 } }, { type: "assign", params: { userId: uid.adm } }, { type: "add_checklist", params: { title: "ก", items: [] } }, { type: "set_due", params: { offsetDays: 1 } }, { type: "comment", params: { text: "ไม่มีตัวแปร" } }], { kind: "CARD_BUTTON" }); const c5 = await mk();
    await count(P.kanbanCardLabel, "findMany", "label", () => count(P.kanbanCardAssignee, "findMany", "who", () => au.runButton(byHand, byHand.actor, plain, { cardId: c5 }))); chk("NK3Y-7.5", "อ่านเพิ่มหนึ่งคิวรีต่อขั้นที่ใช้ค่านั้นเท่านั้น (โหลดการ์ด 1 + ขั้น 1)", same(q, { label: 2, who: 2 }), q, "MAJOR");
  });

  // ═══ 8 บรรทัดสรุป ═══
  await section("8", "บรรทัดสรุปของตัวกวาด", async () => {
    const S = await main("แปด"); const lines = async (run: () => Promise<unknown>) => { const out: string[] = []; const was = console.log; console.log = (...x: unknown[]) => { const s = x.map(String).join(" "); if (s.includes("[kanban-sweep]")) out.push(s); else was(...x); }; let r: unknown; try { r = await run().catch((e: Any) => `โยน ${e?.name}`); } finally { console.log = was; } return { out, r }; };
    const SHAPE = /^\[kanban-sweep\] ([a-z-]+) done=(\d+) skipped=(\d+) failed=(\d+) left=(\d+) leftShops=(\d+) shops=(\d+) ms=(\d+)( crashed=1)?$/; const read = (l: string[]) => l.map((x) => { const m = SHAPE.exec(x); return m ? { name: m[1], done: +m[2]!, skipped: +m[3]!, failed: +m[4]!, left: +m[5]!, leftShops: +m[6]!, shops: +m[7]!, crashed: !!m[9] } : x; }); const ok = { skipped: 0, failed: 0, left: 0, leftShops: 0, shops: 1, crashed: false }; const all: string[] = []; const keep = (x: { out: string[]; r: unknown }) => { all.push(...x.out); return x; };
    const mkP = async (o: Any = {}, b = S.b) => mkCard(b, { dueAt: new Date(at("17:00").getTime() - DAY), recurrenceRule: "FREQ=DAILY", ...o }); const ps = [await mkP(), await mkP(), await mkP()]; const r1 = keep(await lines(() => rec.sweepRecurringCards(BORN, { parentIds: ps }))); const again = keep(await lines(() => rec.sweepRecurringCards(BORN, { parentIds: ps })));
    const p4 = await mkP(); const boom = keep(await lines(() => failing(P.kanbanColumn, "findFirst", (x) => x?.where?.boardId === S.b.id, () => rec.sweepRecurringCards(BORN, { parentIds: [p4] })))); const RL = rec.RECUR_LIMITS; const per = RL.perTenant; RL.perTenant = 1; const p5 = [await mkP(), await mkP(), await mkP()]; const cutr = keep(await lines(() => rec.sweepRecurringCards(BORN, { parentIds: p5 }))); RL.perTenant = per;
    chk("NK3Y-8.1", "งานประจำ: หนึ่งบรรทัดต่อรอบ ตัวเลขตรง (สร้าง · ข้าม · ล้ม · ค้าง) · ค่าที่คืนเท่าเดิม", same(read(r1.out), [{ name: "recurring", ...ok, done: 3 }]) && r1.r === 3 && same(read(again.out), [{ name: "recurring", ...ok, done: 0, skipped: 3 }]) && again.r === 0 && same(read(boom.out), [{ name: "recurring", ...ok, done: 0, failed: 1 }]) && same(read(cutr.out), [{ name: "recurring", ...ok, done: 1, left: 2, leftShops: 1 }]) && cutr.r === 1, [r1, again, boom, cutr]);
    const soon = await mkCard(S.b, { dueAt: at("10:00"), reminderMinutesBefore: 60, assigneeUserId: uid.ed }); await P.kanbanCardAssignee.create({ data: { cardId: soon, userId: uid.ed, tenantId: T } }); const kid = await born(S, "17:00", ["ed"]); const s1 = keep(await lines(() => rem.sweepDueSoonReminders(new Date(at("09:00").getTime() + 1500), { cardIds: [soon, kid] })));
    chk("NK3Y-8.2", "ใกล้ถึงกำหนด + ใบมอบหมายตอนเช้า: คนละบรรทัด · ค่าที่คืน = จำนวนใบเตือนเดิม", same(read(s1.out), [{ name: "due-soon", ...ok, done: 1 }, { name: "morning-assigned", ...ok, done: 1 }]) && s1.r === 1, s1);
    const [sc, dd, bad] = [await mkRule(S, "", [{ type: "create_card", params: { boardId: S.b.id, title: `จากกฎ ${rand}` } }], { kind: "SCHEDULED", scheduleCron: "0 9 * * *" }), await mkRule(S, "", [{ type: "add_label", params: { labelId: S.b.label } }], { kind: "DUE_DATE", dueOffsetDays: 0 }), await mkRule(S, "", [{ type: "move_column", params: { columnId: "nosuchid0000000000000000" } }], { kind: "DUE_DATE", dueOffsetDays: 0 })]; const ev = await mkRule(S, "kanban.card.created", [say("assignees")]); const k2 = await born(S, "17:00", ["ed"]); await drain([k2]); await P.kanbanCard.updateMany({ where: { boardId: S.b.id, id: { notIn: [soon, k2] } }, data: { completedAt: new Date() } });
    const s2 = keep(await lines(() => au.sweepScheduledRules(at("09:00"), { ruleIds: [sc, ev] }))); const s3 = keep(await lines(() => au.sweepDueDateRules(at("09:00"), { ruleIds: [dd, bad] }))); const s4 = keep(await lines(() => au.sweepDueDateRules(at("10:00"), { ruleIds: [dd] })));
    chk("NK3Y-8.3", "กฎตั้งเวลา + ใบของกฎที่รอเช้า · กฎวันครบกำหนด (สำเร็จ 2 ล้ม 2) · กวาดซ้ำ = ข้าม", same(read(s2.out), [{ name: "scheduled-rules", ...ok, done: 1 }, { name: "morning-rules", ...ok, done: 1 }]) && s2.r === 1 && same(read(s3.out), [{ name: "due-date-rules", ...ok, done: 2, failed: 2 }]) && s3.r === 2 && same(read(s4.out), [{ name: "due-date-rules", ...ok, done: 0, skipped: 2 }]) && s4.r === 0, [s2, s3, s4]);
    const none = keep(await lines(() => rec.sweepRecurringCards(BORN, { parentIds: [NONE] }))); const crash = keep(await lines(() => failing(P.automationRule, "groupBy", () => true, () => au.sweepDueDateRules(at("11:00"), { ruleIds: [dd] })))); const zero = { ...ok, done: 0, shops: 0 };
    chk("NK3Y-8.4", "ไม่มีงาน = ยังพิมพ์หนึ่งบรรทัด (รู้ว่ารอบทำงาน) · ทั้งรอบโยน = พิมพ์ crashed=1 และยังโยนออกไปเหมือนเดิม", same(read(none.out), [{ name: "recurring", ...zero }]) && same(read(crash.out), [{ name: "due-date-rules", ...zero, crashed: true }]) && crash.r === "โยน TypeError", [none, crash]);
    console.log(all.map((x) => `      ${x.replace("[", "‹").replace("]", "›")}`).join("\n")); const secret = [rand, ...TENANTS, ...USERS, SYS, S.b.id, ...ps, soon, kid, sc, dd]; chk("NK3Y-8.5", "ทุกบรรทัดตรงรูปที่ตกลง มีแต่ตัวเลข ไม่มีชื่อ/รหัสของร้าน บอร์ด การ์ด กฎ คน และไม่มีอักษรไทย", all.length === 12 && all.every((x) => SHAPE.test(x) && !/[฀-๿]/.test(x) && !secret.some((y) => x.includes(y))), all);
  });
} catch (e) {
  chk("NK3Y-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3y")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const x of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  if (TENANTS.length > 0) {
    for (const id of TENANTS) await del(() => P.opsEvent.deleteMany({ where: { source: { startsWith: "kanban." }, detail: { contains: id } } }));
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK3Y-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3y =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
