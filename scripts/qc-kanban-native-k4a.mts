// QC — บอร์ดงาน ใบ K4a (มติเจ้าของ 1 ม.ค.): ใบแจ้งของกฎไม่ออกชื่อการ์ดงานบุคคล · กฎเลยกำหนด/วันครบกำหนดแจ้งคนตอนเช้า · ใบของขั้น "สร้างการ์ดให้คน"/"ขออนุมัติ" ในคืนงานซ้ำรอเช้า
// ระยะ B (มติ 2 ม.ค.): ลูกโซ่ของกฎกลางคืนรอเช้าด้วย · ตัวส่งเช้า 4 ร้านพร้อมกัน เลิกส่งเมื่อค่ำ · คนมอบเอง/ผู้ติดตามใช้คำกลาง · ซ่อนขั้นขออนุมัติ
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K4A-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ · วันสมมุติคิดจากวันที่รัน · ไม่ตัดสินด้วยความเร็วเครื่อง
// รัน: studio-run.sh --vps qc qc-kanban-native-k4a · เฉพาะหัวข้อ: --set K4A_ONLY=1,2 · เวลาอื่นของวัน: --set CLOCK_AT=01:00 · หัวข้อ M (วัดปริมาณ พิมพ์ตัวเลขอย่างเดียว) รันเมื่อระบุเท่านั้น
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
if (process.env.CLOCK_AT) await import("../apps/mobile/qc/kanban-clock.mjs" as string);
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด (คีย์อีเมลปลอม — ทางส่งทันทีต้องเดินถึงตัวดัก)
process.env.RESEND_API_KEY = "qc-not-a-real-key"; process.env.EMAIL_FROM = "qc@qc.invalid";
const mailed: string[] = [];
/** ทำระหว่างที่เว็บฮุคของปุ่มกำลังรอ */
let hook: () => Promise<void> = async () => {};
/** นาฬิกาของข้อสอบ: push หนึ่งครั้งกินเวลา `pushMs` โดยไม่ต้องรอจริง (เฉพาะ `Date.now` ซึ่งตัวกวาดใช้ดูเพดานเวลา) ⇒ ไม่ขึ้นกับความเร็วฐาน */
let pushMs = 0;
let skew = 0;
const clockNow = Date.now.bind(Date);
Date.now = () => clockNow() + skew;
const pushed: { to: string; text: string }[] = [];
/** เนื้อของเว็บฮุคที่ออกไป */
const hooks: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) { skew += pushMs; const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) pushed.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
  if (u.startsWith("https://hook-k4a.invalid/")) { hooks.push(String(o?.body)); await hook(); return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(String(o?.body)) as Any; mailed.push(`${b.subject}\n${b.text}`); return new Response("{}", { status: 200 }); }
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
/** `K4A_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K4A_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY ? !ONLY.includes(id) : id === "M") return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK4A-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k4a")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k4a-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K4A-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  const drain = async (ids: string[], post: (u: string, body: unknown) => Promise<void> = async (_u, body) => { hooks.push(JSON.stringify(body)); }) => { const ran: string[] = []; for (let i = 0; i < 10; i++) { const todo = (await eventsOf(ids)).filter((e) => !seen.has(e.id)); if (todo.length === 0) break; for (const e of todo) { seen.add(e.id); await P.outboxEvent.updateMany({ where: { id: e.id }, data: { status: "DONE", processedAt: new Date() } }); await runForEvent({ id: e.id, tenantId: e.tenantId, type: e.type, payload: e.payload, systemId: e.systemId }, { post }); ran.push(e.type); } } return ran; };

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
  const hookTo = (tag: string) => ({ type: "webhook", params: { url: `https://hook-k4a.invalid/${tag}` } });
  const nameOf = (id: string) => Object.entries(uid).find(([, v]) => v === id)?.[0] ?? "?";
  const ruleSlips = async (ruleId: string) => { const r = (await P.automationRule.findUnique({ where: { id: ruleId } })) as Any; return (await P.appNotification.findMany({ where: { tenantId: r.tenantId, title: r.name }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })) as Any[]; };
  const told = async (ruleId: string) => (await ruleSlips(ruleId)).map((x) => nameOf(x.recipientUserId)).sort();
  const runOf = async (ruleId: string) => (await P.automationRun.findMany({ where: { ruleId }, orderBy: { createdAt: "asc" } })) as Any[];
  const tick = (h: number, ids: string[], ms = 1500) => au.sweepScheduledRules(new Date(at("00:00").getTime() + h * HOUR + ms), { ruleIds: ids }) as Promise<number>;
  /** เดินนาฬิกา (cron ซ้อนสองตัวทุกชั่วโมง) → กฎ → "ชั่วโมง คน" */
  const clock = async (ids: string[], from = 4, to = 12) => { const out = new Map<string, string[]>(); const had = new Map<string, number>(); const take = async (h: string) => { for (const id of ids) { const all = await ruleSlips(id); out.set(id, [...(out.get(id) ?? []), ...all.slice(had.get(id) ?? 0).map((x) => `${h} ${nameOf(x.recipientUserId)}`)]); had.set(id, all.length); } }; await take("ตอนเกิด"); for (let h = from; h <= to; h++) { await Promise.all([tick(h, ids), tick(h, ids)]); await take(`${String(h).padStart(2, "0")}:00`); } return (id: string) => (out.get(id) ?? []).sort(); };
  const page = async (b: Board) => (await go("adm")("GET", `/boards/${b.id}/automation/runs`)).data.items as Any[];
  const svc = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const com = (await import("@/lib/modules/kanban/comments" as string)) as Any;
  const dig = (await import("@/lib/modules/kanban/digest" as string)) as Any;
  const mail = async (): Promise<string[]> => { if (!String(dig.sweepKanbanEmailHourly).includes("onlyTenantId")) throw new Error("จำกัดร้านไม่ได้ — ไม่เรียก"); const out: string[] = []; await dig.sweepKanbanEmailHourly(new Date(), { onlyTenantId: T, sendEmail: async (_to: string, _s: string, text: string) => { out.push(...text.split(/\n(?=\d+\. )/)); } }); return out; };
  const doneCol = async (b: Board) => (await P.kanbanColumn.create({ data: { ...A, boardId: b.id, name: "เสร็จ", position: "a2", isDoneColumn: true } })).id as string;
  const pushesOf = (c: string) => pushed.filter((x) => x.text.includes(`card=${c}`));
  const HR_TH = "การ์ดงานบุคคล";
  /** ใบทุกชนิดของการ์ดใบนี้ → "ผู้รับ หัวข้อ" */
  const slipsOf = async (c: string, tenantId = T) => ((await P.appNotification.findMany({ where: { tenantId, body: { contains: `card=${c}` } }, orderBy: { createdAt: "asc" } })) as Any[]).map((x) => `${nameOf(x.recipientUserId)} ${x.title}`).sort();
  /** ชั่วโมง `h` ของตัวส่งใบ "ได้รับมอบหมาย" ตอนเช้า */
  const assignTick = (h: number, ids: string[]) => rem.sweepDueSoonReminders(new Date(at("00:00").getTime() + h * HOUR + 1500), { cardIds: ids }) as Promise<number>;
  const GOT_ASSIGNED = "ได้รับมอบหมายงาน";

  // ═══ 1 (มติข้อ 3) ข้อความของกฎกับการ์ดงานบุคคล ═══
  await section("1", "กฎที่ร้านตั้งเองกับการ์ดงานบุคคล: ชื่อจริงออกทางไหน ถึงใคร", async () => {
    const SECRET = `สมหญิง${rand}`, HRT = `ลาป่วย ${SECRET} 3 วัน`, PLAIN = `ขายของ${rand}`;
    const text = "ข่าว {ชื่อการ์ด} {เลขการ์ด} {คอลัมน์} {บอร์ด} แจ้งสมศรีด้วย";
    type Ctx = { S: Shop; rule: string; hr: boolean };
    /** คืนรหัสการ์ดที่เหตุเกิดกับมัน · `first` = การ์ดที่มีอยู่ก่อน */
    type Run = (x: Ctx, first: () => Promise<string>) => Promise<string>;
    const ev = (e: string, run: (x: Ctx, c: string) => Promise<unknown>): [string, Any, Run] => [e, {}, async (x, first) => { const c = await first(); await run(x, c); await drain([c]); return c; }];
    const triggers: [string, [string, Any, Run]][] = [
      ["ระบบเปิดการ์ดเมื่อคนอนุมัติ/ยื่นลา (การ์ดใหม่)", ["kanban.card.created", {}, async (x) => { const c = (await svc.createCard({ ...A, columnId: x.S.b.todo, title: x.hr ? HRT : PLAIN, sourceType: "AUTOMATION", ...(x.hr ? { sourceKey: `hrleave:${rand}-${++n}` } : {}), createdById: uid.adm })).id as string; await drain([c]); return c; }]],
      ["คนย้ายใบที่ทำสำเนาจากการ์ดงานบุคคล", ["kanban.card.moved", {}, async (x, first) => { const c = (await cards.duplicateCard(byHand, await first())).id as string; await moveCard(byHand, { cardId: c, toColumnId: x.S.b.doing }); await drain([c]); return c; }]],
      ["คนย้ายการ์ด", ev("kanban.card.moved", (x, c) => moveCard(byHand, { cardId: c, toColumnId: x.S.b.doing }))],
      ["งานเสร็จ", ev("kanban.card.completed", async (x, c) => moveCard(byHand, { cardId: c, toColumnId: await doneCol(x.S.b) }))],
      ["คนมอบหมายงาน", ev("kanban.card.assigned", (_x, c) => cards.changeCardAssignees(byHand, c, { add: [uid.ed] }))],
      ["คนเขียนความเห็น", ev("kanban.comment.added", (_x, c) => com.addComment(byHand, c, "รับทราบ"))],
      ["ใกล้ถึงกำหนด (รายชั่วโมง)", ev("kanban.card.due_soon", async (_x, c) => { await P.kanbanCard.update({ where: { id: c }, data: { dueAt: at("11:00"), reminderMinutesBefore: 120 } }); await cards.changeCardAssignees(byHand, c, { add: [uid.ed] }); await rem.sweepDueSoonReminders(at("10:00"), { cardIds: [c] }); })],
      ["เลยกำหนด (รอบรายวัน)", ev("kanban.card.overdue", async (_x, c) => { await P.kanbanCard.update({ where: { id: c }, data: { dueAt: new Date(at("17:00").getTime() - DAY) } }); await rem.sweepOverdue(at("03:00"), { cardIds: [c] }); })],
      ["กฎวันครบกำหนด (รอบรายวัน)", ["", { kind: "DUE_DATE", dueOffsetDays: 0 }, async (x, first) => { const c = await first(); await P.kanbanCard.update({ where: { id: c }, data: { dueAt: at("17:00") } }); await au.sweepDueDateRules(at("03:00"), { ruleIds: [x.rule] }); return c; }]],
      ["ปุ่มบนการ์ด", ["", { kind: "CARD_BUTTON" }, async (x, first) => { const c = await first(); await au.runButton(byHand, byHand.actor, x.rule, { cardId: c }); return c; }]],
    ];
    const steps = [say([uid.ed, uid.vw], text), { type: "comment", params: { text: "บันทึก {ชื่อการ์ด}" } }, hookTo("hr")];
    const one = async ([event, o, run]: [string, Any, Run], hr: boolean) => {
      const S = await main("ลับ", { adm: "ADMIN", ed: "EDITOR" }, "PRIVATE"); const rule = await mkRule(S, event, steps, o); pushed.length = 0; hooks.length = 0; const posted: string[] = [];
      const c = await run({ S, rule, hr }, () => mkCard(S.b, { title: hr ? HRT : PLAIN, createdById: uid.adm, ...(hr ? { sourceKey: `hrleave:${rand}-x${++n}` } : {}) }));
      await tick(8, [rule]); // ระยะ B: ใบของรอบรายวันออกตอนเช้า · วันนี้ไม่มีอะไรรอ
      const slips = await ruleSlips(rule); const mine = (await mail()).filter((x) => slips.some((s) => x.includes(s.title))); const name = hr ? SECRET : PLAIN;
      const note = (await P.kanbanComment.findMany({ where: { cardId: c, automationRuleId: rule } })) as Any[];
      posted.push(...hooks); const ruleName = slips[0]?.title ?? "ไม่มี"; const pushes = pushed.filter((x) => x.text.includes(ruleName));
      const how = (list: string[]) => (list.length === 0 ? "ไม่มีใบ" : list.some((x) => x.includes(name)) ? "ชื่อจริง" : list.every((x) => x.includes(HR_TH)) ? "คำกลาง" : "ไม่มีชื่อ");
      return { to: [...new Set(slips.map((s) => nameOf(s.recipientUserId)))].sort(), app: how(slips.map((s) => s.body)), push: how(pushes.map((x) => x.text)), pushTo: [...new Set(pushes.map((x) => x.to.slice(0, -1).split("-").at(-1)))], mail: how(mine), note: how(note.map((x) => x.body)), hook: how(posted), body: slips[0]?.body ?? "", run: (await runOf(rule))[0]?.detail };
    };
    const hrRows: Any[] = [], plainRows: Any[] = [];
    console.log("      เหตุ | ในแอป | push | อีเมลรายชั่วโมง | ความเห็น | เว็บฮุค | ถึงใคร");
    for (const [i, [k, t]] of triggers.entries()) {
      const h = await one(t, true); const p = await one(t, false); hrRows.push(h); plainRows.push(p);
      console.log(`      ${k} | ${h.app} | ${h.push} | ${h.mail} | ${h.note} | ${h.hook} | ${h.to}`);
      chk(`NK4A-1.${i + 1}`, `${k}: ใบในแอป push และอีเมลใช้คำกลางแทนชื่อการ์ดงานบุคคล`, h.app === "คำกลาง" && h.push === "คำกลาง" && h.mail === "คำกลาง", [h.app, h.push, h.mail, h.body, h.run]);
    }
    console.log(`      เนื้อใบตัวอย่าง: ${hrRows[2].body}`);
    chk("NK4A-1.11", "ทุกเหตุ: คนที่เปิดบอร์ดของการ์ดไม่ได้ (เลือกชื่อไว้ในกฎ) ไม่ได้ใบ ไม่ได้ push · คนที่เปิดได้ได้", hrRows.every((h) => same(h.to, ["ed"]) && same(h.pushTo, ["ed"])), hrRows.map((h) => [h.to, h.pushTo]));
    chk("NK4A-1.12", "ทุกเหตุ: การ์ดทั่วไปยังออกชื่อจริงครบสามทาง", plainRows.every((p) => p.app === "ชื่อจริง" && p.push === "ชื่อจริง" && p.mail === "ชื่อจริง"), plainRows.map((p) => [p.app, p.push, p.mail, p.run]));
    chk("NK4A-1.13", "ทุกเหตุ: เนื้อเว็บฮุคของกฎไม่มีชื่อการ์ด · ความเห็นของกฎอยู่บนการ์ดใบนั้นเองและคงชื่อตามที่ร้านตั้ง", hrRows.every((h) => h.hook === "ไม่มีชื่อ" && h.note === "ชื่อจริง"), hrRows.map((h) => [h.hook, h.note]));
    chk("NK4A-1.14", "ข้อความที่ร้านพิมพ์เองตรง ๆ อยู่ครบทุกใบ", [...hrRows, ...plainRows].every((r) => r.body.includes("แจ้งสมศรีด้วย")), hrRows.map((h) => h.body));
    const B = await main("ปุ่มบอร์ด"); const bb = await mkRule(B, "", [say([uid.ed], text)], { kind: "BOARD_BUTTON" }); await mkCard(B.b, { title: HRT, sourceKey: `hrleave:${rand}-bb` }); await au.runButton(byHand, byHand.actor, bb, {}); const bs = (await ruleSlips(bb)).map((x) => x.body as string);
    chk("NK4A-1.15", "ปุ่มบนบอร์ด: ไม่ผูกกับการ์ดใบไหน จึงไม่มีชื่อการ์ดออก (ตัวแปรค้างเป็นตัวหนังสือเดิม)", bs.length === 1 && !bs[0]!.includes(SECRET) && bs[0]!.includes("{ชื่อการ์ด}"), bs);
    // ขั้น "สร้างการ์ดให้คน" คัดชื่อเดิมไปใส่การ์ดใหม่ — ใบของระบบถึงคนที่ถูกมอบ แม้เปิดทั้งสองบอร์ดไม่ได้
    const S = await main("ต้นทางลับ", { adm: "ADMIN" }, "PRIVATE"), O = await main("ปลายทางลับ", { adm: "ADMIN" }, "PRIVATE"); pushed.length = 0;
    await mkRule(S, "kanban.card.moved", [{ type: "create_card", params: { boardId: O.b.id, title: "หาคนแทน {ชื่อการ์ด}", assigneeUserId: uid.vw } }]); const c = await mkCard(S.b, { title: HRT, sourceKey: `hrleave:${rand}-cc` }); await moveCard(byHand, { cardId: c, toColumnId: S.b.doing }); await drain([c]);
    const made = (await P.kanbanCard.findFirst({ where: { boardId: O.b.id } })) as Any; const sys = (await P.appNotification.findMany({ where: { tenantId: T, body: { contains: made.id } } })) as Any[]; const pp = pushesOf(made.id); const em = (await mail()).filter((x) => x.includes(made.id));
    console.log(`      สร้างการ์ดให้คน: ${sys.map((x) => `${nameOf(x.recipientUserId)} "${x.body}"`)} · push ${pp.length} · อีเมล ${em.length}`);
    chk("NK4A-1.16", "กฎ 'สร้างการ์ดให้คน' ที่ชื่อมี {ชื่อการ์ด}: ใบ 'ได้รับมอบหมาย' push และอีเมล ไม่มีชื่อจริง (ผู้รับเปิดบอร์ดทั้งสองไม่ได้)", sys.length === 1 && nameOf(sys[0].recipientUserId) === "vw" && ![...sys.map((x) => x.body), ...pp.map((x) => x.text), ...em].some((x) => x.includes(SECRET)), [sys.map((x) => [nameOf(x.recipientUserId), x.body]), pp, em]);
    const hr = (await import("@/lib/modules/kanban/hr-cards" as string)) as Any; chk("NK4A-1.17", "ตัวตัดสินเดิมชี้การ์ดงานบุคคลถูกทุกแบบที่ใช้ในหัวข้อนี้ (ระบบเปิด · กฎคัดชื่อไป)", same([...(await hr.hrCardsAmong(T, [c, made.id]))].sort(), [c, made.id].sort()), made.title);

    // มติ E: คนมอบเอง และใบถึงผู้ติดตาม
    const G = await main("คนมอบ"), G2 = await main("บอร์ดสอง"); const { moveCardToBoard } = (await import("@/lib/modules/kanban/move-to-board" as string)) as Any;
    const forms = async (ids: string[], name: string) => { const slips = (await P.appNotification.findMany({ where: { tenantId: T, OR: ids.map((id) => ({ body: { contains: `card=${id}` } })) } })) as Any[]; const pp = ids.flatMap(pushesOf); const em = (await mail()).filter((x) => ids.some((id) => x.includes(id))); const all = [...slips.map((x) => x.body as string), ...pp.map((x) => x.text), ...em]; return { slips: slips.length, push: pp.length, mail: em.length, real: all.filter((x) => x.includes(name)).length, mid: all.filter((x) => x.includes(HR_TH)).length, titles: slips.map((x) => x.title).sort(), all }; };
    const byPerson = async (hr: boolean) => { pushed.length = 0; const o = (k: string) => ({ title: hr ? HRT : PLAIN, createdById: uid.adm, ...(hr ? { sourceKey: `hrleave:${rand}-${k}${++n}` } : {}) }); const x = await mkCard(G.b, o("a")), y = await mkCard(G.b, o("b")); await cards.changeCardAssignees(byHand, x, { add: [uid.ed] }); await svc.updateCard({ ...A, cardId: y, assigneeUserId: uid.ed }); const z = (await svc.createCard({ ...A, columnId: G.b.todo, title: hr ? HRT : PLAIN, sourceKey: hr ? `hrleave:${rand}-z${++n}` : null, assigneeUserId: uid.ed, createdById: uid.adm })).id as string; return forms([x, y, z], hr ? SECRET : PLAIN); };
    const [ha, pa] = [await byPerson(true), await byPerson(false)];
    chk("NK4A-1.18", "คนมอบงานเอง (หลังการ์ด · ทางเดิมของเว็บ · มอบตั้งแต่สร้าง) บนการ์ดงานบุคคล: ใบ push และอีเมลใช้คำกลาง · การ์ดทั่วไปออกชื่อจริงเหมือนเดิม", ha.slips === 3 && ha.push === 3 && ha.mail === 3 && ha.real === 0 && ha.mid === 9 && pa.slips === 3 && pa.real === 9 && pa.mid === 0, [ha, pa]);
    const watched = async (hr: boolean) => { pushed.length = 0; const c = await mkCard(G.b, { title: hr ? HRT : PLAIN, ...(hr ? { sourceKey: `hrleave:${rand}-w${++n}` } : {}) }); await P.kanbanWatcher.create({ data: { ...A, userId: uid.ed, targetType: "CARD", targetId: c } }); await com.addComment(byHand, c, "รับทราบครับ"); await moveCard(byHand, { cardId: c, toColumnId: G.b.doing }); await moveCardToBoard(byHand, { cardId: c, toBoardId: G2.b.id }); await cards.archiveCard(byHand, c); return forms([c], hr ? SECRET : PLAIN); };
    const [hw, pw] = [await watched(true), await watched(false)];
    chk("NK4A-1.19", "ใบถึงผู้ติดตาม (ความเห็นใหม่ · ย้ายคอลัมน์ · ย้ายบอร์ด · เก็บเข้าคลัง) ของการ์ดงานบุคคล: คำกลางทั้งในแอป push และอีเมล · การ์ดทั่วไปออกชื่อจริงเหมือนเดิม", hw.slips === 4 && hw.push === 1 && hw.mail === 4 && hw.real === 0 && hw.mid === 9 && same(hw.titles, pw.titles) && pw.real === 9, [hw, pw]);
    const MENTION = "มีคนพูดถึงคุณในการ์ด"; const named = async (hr: boolean) => { pushed.length = 0; mailed.length = 0; const c = await mkCard(G.b, { title: hr ? HRT : PLAIN, ...(hr ? { sourceKey: `hrleave:${rand}-n${++n}` } : {}) }); const seat = (await mirrorCard(byHand, { cardId: c, toBoardId: G2.b.id })).mirrorId as string; const hey = `ดูหน่อย @[คน](${uid.ed})`; await com.addComment(byHand, c, hey); await com.addComment(byHand, seat, hey); const plain = (await com.addComment(byHand, c, "รับทราบ")).id as string; await com.editComment(byHand, plain, hey); const slips = ((await P.appNotification.findMany({ where: { tenantId: T, title: MENTION, OR: [c, seat].map((id) => ({ body: { contains: `card=${id}` } })) } })) as Any[]).map((x) => x.body as string); const mine = (x: string) => x.includes(MENTION) && (x.includes(c) || x.includes(seat)); const all = [slips, pushed.map((x) => x.text).filter(mine), mailed.filter(mine)]; const name = hr ? SECRET : PLAIN; return { ways: all.map((w) => w.length), real: all.flat().filter((x) => x.includes(name)).length, mid: all.flat().filter((x) => x.includes(HR_TH)).length, said: slips.every((x) => x.includes("พูดถึงคุณในการ์ด ") && x.includes(`คน owner ${rand}`)), slips }; };
    const [hn, pn] = [await named(true), await named(false)];
    chk("NK4A-1.21", "ใบ 'มีคนพูดถึงคุณในการ์ด' (เขียนใหม่ · บนใบสะท้อน · แก้ความเห็นแล้วเพิ่มชื่อ) ของการ์ดงานบุคคล: คำกลางทั้งในแอป push และอีเมลทันที ยังบอกว่าใครพูดถึง · การ์ดทั่วไปออกชื่อจริงเหมือนเดิม", same(hn.ways, [3, 3, 3]) && hn.real === 0 && hn.mid === 9 && hn.said && same(pn.ways, [3, 3, 3]) && pn.real === 9 && pn.mid === 0 && pn.said, [hn, pn]);
    const open = await mkCard(G.b, { title: HRT, sourceKey: `hrleave:${rand}-o` }); const seen = await go("ed")("GET", `/cards/${open}/detail`);
    chk("NK4A-1.20", "เปิดการ์ดในแอป: คนที่เปิดได้ยังเห็นชื่อจริง", seen.status === 200 && seen.text.includes(SECRET), [seen.status, seen.text.slice(0, 200)]);
  });

  // ═══ 2 (มติข้อ 2) กฎเลยกำหนด / วันครบกำหนด ═══
  await section("2", "กฎเลยกำหนดส่งและกฎวันครบกำหนดของรอบตีสาม กับการ์ดทุกใบ: แจ้งคนตอนเช้า ขั้นอื่นเวลาเดิม", async () => {
    const night = async (S: Shop, acts: Any[], kind: "เลย" | "ครบ", o: Any = {}, when = at("03:00")) => {
      const rule = kind === "ครบ" ? await mkRule(S, "", acts, { kind: "DUE_DATE", dueOffsetDays: 0 }) : await mkRule(S, "kanban.card.overdue", acts);
      const c = await mkCard(S.b, { createdById: uid.adm, dueAt: kind === "ครบ" ? new Date(at("17:00").getTime() + (when.getTime() < at("00:00").getTime() ? -DAY : 0)) : new Date(at("17:00").getTime() - DAY), ...o }, S.a);
      if (S.a === A) await P.kanbanCardAssignee.create({ data: { cardId: c, userId: uid.ed, tenantId: T } });
      const posts: string[] = []; if (kind === "ครบ") await au.sweepDueDateRules(when, { ruleIds: [rule] }); else { await rem.sweepOverdue(when, { cardIds: [c] }); await drain([c], async (u) => { posts.push(u); }); }
      return { rule, c, posts };
    };
    const row: [string, "เลย" | "ครบ"][] = [["กฎเลยกำหนดส่ง", "เลย"], ["กฎวันครบกำหนด", "ครบ"]];
    for (const [i, [k, kind]] of row.entries()) {
      const S = await main(k); pushed.length = 0; const x = await night(S, [say("assignees", "ตาม {ชื่อการ์ด}"), { type: "add_label", params: { labelId: S.b.label } }, { type: "comment", params: { text: "เตือนแล้ว" } }], kind);
      const t3 = [(await told(x.rule)).length, pushed.length]; const r3 = (await runOf(x.rule))[0]; const dto = (await page(S.b)).find((y) => y.ruleId === x.rule); const other = [await P.kanbanCardLabel.count({ where: { cardId: x.c } }), await P.kanbanComment.count({ where: { cardId: x.c } })]; await tick(8, [x.rule]); const t8 = await told(x.rule);
      console.log(`      ${k}: ตีสาม ใบ ${t3[0]} push ${t3[1]} · 08:00 รวม ${t8.length} ใบ · ประวัติ ${r3?.detail}`);
      chk(`NK4A-2.${i * 4 + 1}`, `${k} การ์ดธรรมดา: ไม่มีใบและ push ตอนตีสาม ออก 08:00 ใบเดียว`, same(t3, [0, 0]) && same(t8, ["ed"]) && pushed.length === 1, [t3, t8, pushed.length]);
      chk(`NK4A-2.${i * 4 + 2}`, `${k}: ขั้นติดป้ายและความเห็นทำตอนตีสามตามเดิม หนึ่งแถวประวัติ`, same(other, [1, 1]) && (await runOf(x.rule)).length === 1, [other, await runOf(x.rule)]);
      chk(`NK4A-2.${i * 4 + 3}`, `${k}: ประวัติตอนตีสามบอกว่ารอเช้า${kind === "ครบ" ? " และยังขึ้นต้นด้วยวันของรอบ (กันทำซ้ำในวันเดียวกัน)" : ""}`, /เลื่อนการกระทำที่ 1 /.test(r3?.detail ?? "") && dto?.morningNotice === "waiting" && (kind === "เลย" || r3?.detail?.startsWith(`due:${TODAY}`)), [r3?.detail, dto?.morningNotice]);
      const fin = await night(await main("เสร็จก่อน"), [say("assignees", "ตาม")], kind), mv = await night(await main("เลื่อนก่อน"), [say("assignees", "ตาม")], kind); await P.kanbanCard.update({ where: { id: fin.c }, data: { completedAt: new Date() } }); await cards.updateCardFields(byHand, mv.c, { dueAt: new Date(at("17:00").getTime() + 5 * DAY) }); await tick(8, [fin.rule, mv.rule]);
      chk(`NK4A-2.${i * 4 + 4}`, `${k}: งานเสร็จ หรือคนเลื่อนกำหนดส่งก่อนเช้า = ไม่แจ้ง`, (await told(fin.rule)).length === 0 && (await told(mv.rule)).length === 0, [await told(fin.rule), await told(mv.rule)]);
    }
    const E = await shop("late", "11:00"); const e = await night(E, [say([uid.owner], "ตาม")], "ครบ"); const g = await clock([e.rule]); chk("NK4A-2.9", "กฎวันครบกำหนดของร้านที่เปิด 11:00: ออก 11:00", same(g(e.rule), ["11:00 owner"]), g(e.rule));
    const Y = await main("สาย"); const y = await night(Y, [say("assignees", "ตาม")], "ครบ", {}, at("14:00")); chk("NK4A-2.10", "กวาดซ้ำตอนบ่าย (เลยเช้าไปแล้ว): แจ้งทันทีเหมือนเดิม", same(await told(y.rule), ["ed"]), await told(y.rule));
    const H = await main("คงเดิม"); const hc = await mkCard(H.b); const [sc, bt] = [await mkRule(H, "", [say([uid.owner], "ตามเวลา")], { kind: "SCHEDULED", scheduleCron: "0 3 * * *" }), await mkRule(H, "", [say([uid.owner], "ปุ่ม")], { kind: "CARD_BUTTON" })]; await au.sweepScheduledRules(at("03:00"), { ruleIds: [sc] }); await au.runButton(byHand, byHand.actor, bt, { cardId: hc });
    chk("NK4A-2.11", "กฎตั้งเวลา (ร้านเลือกตีสามเอง) และปุ่ม: แจ้งทันทีเหมือนเดิม", same(await told(sc), ["owner"]) && same(await told(bt), ["owner"]), [await told(sc), await told(bt)]);
    // มติ C: ลูกโซ่
    for (const [i, kind] of (["ครบ", "เลย"] as const).entries()) {
      const L = await main("ลูกโซ่"); const fin = await doneCol(L.b); const [mvR, dnR] = [await mkRule(L, "kanban.card.moved", [say("assignees", "ถูกย้าย")]), await mkRule(L, "kanban.card.completed", [say("assignees", "เสร็จ")])]; const l = await night(L, [{ type: "move_column", params: { columnId: fin } }], kind); await drain([l.c]); const l3 = [await told(mvR), await told(dnR)]; await tick(8, [mvR, dnR]); const l8 = [await told(mvR), await told(dnR)];
      const [Cc, Co] = [await main("สร้างต่อ"), await main("สร้างต่อปลาย")]; const nw = await mkRule(Co, "kanban.card.created", [say("admins", "การ์ดใหม่")]); pushed.length = 0; const cc = await night(Cc, [{ type: "create_card", params: { boardId: Co.b.id, title: "ตามงาน", assigneeUserId: uid.ed } }], kind); await drain([cc.c]); const m = ((await P.kanbanCard.findFirst({ where: { boardId: Co.b.id } })) as Any).id as string; await drain([m]); const s3 = [await slipsOf(m), await told(nw), pushed.length]; await assignTick(7, [m]); const s7 = (await slipsOf(m)).length; await assignTick(8, [m]); await assignTick(8, [m]); await assignTick(9, [m]); await tick(8, [nw]); const s8 = await slipsOf(m);
      const k = kind === "ครบ" ? "กฎวันครบกำหนด" : "กฎเลยกำหนดส่ง"; console.log(`      ${k} → ย้าย/เสร็จ ตีสาม [${l3}] เช้า [${l8}] · → สร้างการ์ดให้คน ตีสาม [${s3}] เช้า [${s8}]`);
      chk(`NK4A-2.${12 + i * 2}`, `${k} ย้ายการ์ดแล้วปลุกกฎ 'ถูกย้าย' และ 'งานเสร็จ': ไม่แจ้งตีสาม ออก 08:00 คนละใบ`, same(l3, [[], []]) && same(l8, [["ed"], ["ed"]]), [l3, l8, (await runOf(mvR)).map((x) => x.detail)]);
      chk(`NK4A-2.${13 + i * 2}`, `${k} สร้างการ์ดให้คน: ใบ 'ได้รับมอบหมาย' push และกฎ 'การ์ดใหม่' ของบอร์ดปลายทาง ไม่ออกตีสาม ออก 08:00 อย่างละใบ`, same(s3, [[], [], 0]) && s7 === 0 && same(s8.filter((x) => x.endsWith(GOT_ASSIGNED)), [`ed ${GOT_ASSIGNED}`]) && same(await told(nw), ["adm", "owner"]), [s3, s7, s8, await told(nw)]);
    }
    // กับดัก 2: เครื่องหมายกลางคืนไม่ติดงานที่คนทำทีหลัง
    const H2 = await main("คนทำต่อ"); const hr2 = await night(H2, [{ type: "move_column", params: { columnId: H2.b.doing } }], "ครบ"); await drain([hr2.c]); const onMove = await mkRule(H2, "kanban.card.moved", [say("assignees", "ถูกย้าย")]); await moveCard(byHand, { cardId: hr2.c, toColumnId: H2.b.todo }); await drain([hr2.c]); const m1 = await told(onMove); await P.automationRun.deleteMany({ where: { ruleId: onMove } }); await moveCard(byHand, { cardId: hr2.c, toColumnId: H2.b.doing }); await drain([hr2.c]); const m2 = await told(onMove);
    const byBtn = await mkRule(H2, "", [{ type: "move_column", params: { columnId: H2.b.todo } }], { kind: "CARD_BUTTON" }); await P.automationRun.deleteMany({ where: { ruleId: onMove } }); await au.runButton(byHand, byHand.actor, byBtn, { cardId: hr2.c }); await drain([hr2.c]);
    chk("NK4A-2.16", "การ์ดที่กฎกลางคืนเพิ่งย้าย แล้วคนย้าย (ไปคอลัมน์อื่น · กลับคอลัมน์เดิมที่กฎย้ายไป) หรือกดปุ่ม ก่อนเช้า: แจ้งทันทีเหมือนเดิม", same(m1, ["ed"]) && same(m2, ["ed", "ed"]) && same(await told(onMove), ["ed", "ed", "ed"]), [m1, m2, await told(onMove)]);
    // กับดัก 1: ถูกตัดกลางกฎ
    const K = await main("ถูกตัด"); let mid: Any[] = []; const kc = await mkCard(K.b, { dueAt: at("17:00") }); await P.kanbanCardAssignee.create({ data: { cardId: kc, userId: uid.ed, tenantId: T } }); const kr = await mkRule(K, "", [say("assignees", "ตาม"), hookTo("cut"), { type: "comment", params: { text: "ครั้งเดียว" } }], { kind: "DUE_DATE", dueOffsetDays: 0 }); hook = async () => { mid = await runOf(kr); }; await au.sweepDueDateRules(at("03:00"), { ruleIds: [kr] }); hook = async () => {}; const [row0] = await runOf(kr); if (mid[0]) await P.automationRun.update({ where: { id: row0.id }, data: { status: mid[0].status, detail: mid[0].detail, payload: mid[0].payload ?? undefined } }); await au.sweepDueDateRules(at("04:00"), { ruleIds: [kr] }); const again = [(await runOf(kr)).length, await P.kanbanComment.count({ where: { cardId: kc } })];
    chk("NK4A-2.17", "กฎวันครบกำหนดถูกตัดหลังจองใบไว้: แถวที่ค้างยังขึ้นต้นด้วยวันของรอบ กวาดซ้ำวันเดียวกันไม่ทำกฎซ้ำ", mid.length === 1 && mid[0].detail?.startsWith(`due:${TODAY}`) && !!mid[0].scheduledAt && same(again, [1, 1]), [mid.map((x) => [x.status, x.detail]), again]);
    // กฎถูกพักกลางทาง (หมดคิวของร้าน) แล้วทำต่อ
    const Pk = await main("พัก"); const slice = AL.slice!; AL.slice = 0; const pk = await night(Pk, [say("assignees", "หนึ่ง"), { type: "add_label", params: { labelId: Pk.b.label } }, say("admins", "สอง"), { type: "comment", params: { text: "ท้าย" } }], "ครบ"); AL.slice = slice; const pr = await runOf(pk.rule); const pn = (await told(pk.rule)).length; await tick(8, [pk.rule]);
    chk("NK4A-2.18", "กฎที่ถูกพักระหว่างขั้นแล้วทำต่อ: ขั้นแจ้งเตือนที่จองก่อนพักไม่หาย · หนึ่งแถว · เช้าออกครบสองขั้น", pr.length === 1 && pr[0].status === "OK" && /เลื่อนการกระทำที่ 1, 3 /.test(pr[0].detail) && pr[0].detail.startsWith(`due:${TODAY}`) && pn === 0 && same(await told(pk.rule), ["adm", "ed", "owner"]) && (await P.kanbanComment.count({ where: { cardId: pk.c } })) === 1, [pr.map((x) => [x.status, x.detail]), pn, await told(pk.rule)]);
    // ใครเลื่อนวัน
    const own = await night(await main("กฎเลื่อนเอง"), [say("assignees", "ตาม"), { type: "set_due", params: { offsetDays: 3, keepTime: true } }], "ครบ"), hour = await night(await main("เปลี่ยนเวลา"), [say("assignees", "ตาม")], "ครบ"), none = await night(await main("เอาวันออก"), [say("assignees", "ตาม")], "เลย"); await cards.updateCardFields(byHand, hour.c, { dueAt: at("20:00") }); await cards.updateCardFields(byHand, none.c, { dueAt: null }); await tick(8, [own.rule, hour.rule, none.rule]); const why = (await runOf(none.rule))[0]?.detail;
    chk("NK4A-2.19", "กฎเองเลื่อนวันส่ง หรือคนแก้แค่เวลาในวันเดิม: ยังแจ้งตอนเช้า · คนเอาวันส่งออก: ไม่แจ้ง ประวัติบอกเหตุ", same([await told(own.rule), await told(hour.rule), await told(none.rule)], [["ed"], ["ed"], []]) && /กำหนดส่งเปลี่ยนก่อนถึงเช้า/.test(why ?? ""), [await told(own.rule), await told(hour.rule), await told(none.rule), why]);
    // ใบลูกงานซ้ำของเมื่อวานที่ยังไม่เสร็จ: เช้าของคืนนี้ ไม่ใช่เช้าของวันที่ใบเกิด
    const Od = await main("ใบเมื่อวาน"); const od = await born(Od, "17:00", ["ed"], {}, new Date(at("03:00", PREV).getTime() + 700)); const om = await mkRule(Od, "kanban.card.moved", [say("assignees", "ถูกย้าย")]), ov = await mkRule(Od, "kanban.card.overdue", [{ type: "move_column", params: { columnId: Od.b.doing } }, say("assignees", "เลยแล้ว")]); await drain([od]); await rem.sweepOverdue(at("03:00"), { cardIds: [od] }); await drain([od]); const o3 = [await told(om), await told(ov)]; await tick(8, [om, ov]);
    chk("NK4A-2.20", "ใบลูกงานซ้ำของเมื่อวานที่เลยกำหนด: กฎเลยกำหนดและกฎที่มันปลุกรอเช้าของวันนี้", same(o3, [[], []]) && same([await told(om), await told(ov)], [["ed"], ["ed"]]), [o3, await told(om), await told(ov)]);
    // กฎถูกพัก ตัวส่งตอนเช้าวิ่งคั่น: ยังไม่ส่งจนกฎจบ · เว็บฮุคของอีกร้าน = จังหวะที่กฎนี้พักอยู่
    const Px = await main("พักคั่น"), Py = await shop("pk", null); const slow = (x: Shop, acts: Any[]) => mkRule(x, "", acts, { kind: "DUE_DATE", dueOffsetDays: 0 }); const px = await slow(Px, [say("admins", "หนึ่ง"), ...[1, 2, 3, 4].map((i) => ({ type: "comment", params: { text: `ขั้น ${i}` } }))]), py = await slow(Py, [1, 2, 3, 4, 5].map((i) => hookTo(`p${i}`))); const pc = await mkCard(Px.b, { dueAt: at("17:00") }); await mkCard(Py.b, { dueAt: at("17:00") }, Py.a);
    const mids: [number, number][] = []; hook = async () => { const c = await P.kanbanComment.count({ where: { cardId: pc } }); if ((await runOf(px)).length === 0 || c >= 4) return; await tick(8, [px]); mids.push([c, (await told(px)).length]); }; AL.slice = 0; try { await au.sweepDueDateRules(at("03:00"), { ruleIds: [px, py] }); } finally { AL.slice = slice; hook = async () => {}; } const pDone = await P.kanbanComment.count({ where: { cardId: pc } }); await tick(8, [px]);
    chk("NK4A-2.21", "ตัวส่งตอนเช้าวิ่งระหว่างที่กฎถูกพัก: ยังไม่ส่ง รอกฎจบก่อน แล้วส่งครบใบเดียว", mids.length > 0 && mids.every(([, t]) => t === 0) && pDone === 4 && same(await told(px), ["adm", "owner"]), [mids, pDone, await told(px)]);
    const Rf = await main("อ่านไม่ได้"); const rf = await born(Rf, "17:00", ["ed"]); await drain([rf]); await cards.changeCardAssignees(byHand, rf, { add: [uid.adm] }); const mvRule = await mkRule(Rf, "kanban.card.moved", [say([uid.owner], "ย้าย")]); const ovRule = await mkRule(Rf, "", [{ type: "move_column", params: { columnId: Rf.b.doing } }], { kind: "DUE_DATE", dueOffsetDays: 0 }); await au.sweepDueDateRules(at("03:30"), { ruleIds: [ovRule] }); await failing(P.kanbanActivity, "findFirst", (x) => x?.where?.type === "CARD_MOVED", () => drain([rf])); const f3 = await told(mvRule); await tick(8, [mvRule]);
    chk("NK4A-2.22", "ใบลูกงานซ้ำที่กฎกลางคืนย้าย แต่อ่านประวัติไม่ได้: รอเช้า (ช้าดีกว่าปลุกตีสาม) ไม่หาย", same(f3, []) && same(await told(mvRule), ["owner"]), [f3, await told(mvRule)]);
  });

  // ═══ 3 (มติข้อ 1) สร้างการ์ดให้คน · ขออนุมัติ ในคืนงานซ้ำ ═══
  await section("3", "ขั้น 'สร้างการ์ดให้คน' และ 'ขออนุมัติ' ของกฎที่ทำงานเพราะใบลูกงานซ้ำเกิดตีสาม", async () => {
    const both = async (h: number, rules: string[], ids: string[]) => { await tick(h, rules); await rem.sweepDueSoonReminders(new Date(at("00:00").getTime() + h * HOUR + 1500), { cardIds: ids }); };
    const S = await main("ต้น"), O = await main("ปลาย"); pushed.length = 0; const r = await mkRule(S, "kanban.card.created", [{ type: "create_card", params: { boardId: O.b.id, title: "เตรียมของ", assigneeUserId: uid.vw } }]); const c = await born(S, "17:00", ["ed"]); await drain([c]);
    const made = (await P.kanbanCard.findMany({ where: { boardId: O.b.id } })) as Any[]; const m = made[0]?.id as string; const s3 = await slipsOf(m), p3 = pushesOf(m).length; await both(8, [r], [m]); await both(9, [r], [m]); const s8 = await slipsOf(m); const act = (await P.kanbanActivity.findFirst({ where: { cardId: m, type: "CARD_CREATED" } })) as Any;
    console.log(`      สร้างการ์ดให้ vw: ตีสาม [${s3}] push ${p3} · หลัง 08:00 [${s8}] push ${pushesOf(m).length} · จดเวลาเช้าไว้ ${act.data.noticesWaitUntil}`);
    const ev = (await eventsOf([m])).filter((x) => x.type === "kanban.card.assigned"); chk("NK4A-3.9", "เหตุการณ์ 'มอบหมาย' ของการ์ดที่กฎสร้าง (กฎ/เว็บฮุคของร้าน) ออกทันทีใบเดียว ไม่รอเช้า ไม่ซ้ำตอนเช้า", ev.length === 1 && ev[0].payload.assigneeUserId === uid.vw, ev.map((x) => x.payload));
    chk("NK4A-3.1", "การ์ดและผู้รับผิดชอบเกิดตอนตีสามตามเดิม", made.length === 1 && made[0].assigneeUserId === uid.vw, made.length);
    chk("NK4A-3.2", "ใบ 'ได้รับมอบหมาย' และ push ของการ์ดที่กฎสร้าง: ไม่ออกตีสาม ออก 08:00 ใบเดียว", s3.length === 0 && p3 === 0 && same(s8, ["vw ได้รับมอบหมายงาน"]) && pushesOf(m).length === 1, [s3, p3, s8, pushesOf(m).length]);
    const c2 = await born(S, "17:00", ["ed"]); await drain([c2]); const m2 = ((await P.kanbanCard.findFirst({ where: { boardId: O.b.id, id: { not: m } } })) as Any).id as string; const before = await slipsOf(m2); await P.kanbanCard.update({ where: { id: m2 }, data: { completedAt: new Date() } }); await both(8, [r], [m2]); chk("NK4A-3.3", "การ์ดที่กฎสร้างเสร็จก่อนเช้า: ไม่มีใบเลย", before.length === 0 && (await slipsOf(m2)).length === 0, [before, await slipsOf(m2)]);
    const btn = await mkRule(S, "", [{ type: "create_card", params: { boardId: O.b.id, title: "จากปุ่ม", assigneeUserId: uid.vw } }], { kind: "CARD_BUTTON" }); await au.runButton(byHand, byHand.actor, btn, { cardId: c }); const mb = ((await P.kanbanCard.findFirst({ where: { boardId: O.b.id, title: "จากปุ่ม" } })) as Any).id as string; chk("NK4A-3.4", "ปุ่มที่คนกดบนใบเดียวกัน สร้างการ์ดให้คน: แจ้งทันทีเหมือนเดิม", same(await slipsOf(mb), ["vw ได้รับมอบหมายงาน"]), await slipsOf(mb));

    // ขออนุมัติ
    const ap = (await import("@/lib/modules/approval/service" as string)) as Any; const { ENTITY_TYPES } = (await import("@/lib/modules/approval/labels" as string)) as Any; const ig = (await import("@/lib/modules/kanban/integrations" as string)) as Any; const { consumers } = (await import("@/lib/outbox-consumers" as string)) as Any;
    await P.automationRule.updateMany({ where: { boardId: S.b.id }, data: { enabled: false } }); const ar = await mkRule(S, "kanban.card.created", [{ type: "open_approval", params: {} }]); const reqOf = (id: string) => P.approvalRequest.findFirst({ where: { tenantId: T, entityType: "kanban.card", entityId: id } }) as Promise<Any>;
    const c3 = await born(S, "17:00", ["ed"]); await drain([c3]); chk("NK4A-3.5", "ไม่มีสายอนุมัติของการ์ด: ขั้นขออนุมัติผ่านเฉย ๆ ไม่มีคำขอ ไม่มีใบถึงใคร · หน้าตั้งสายอนุมัติไม่มีชนิดการ์ดให้เลือก ร้านจึงอยู่กรณีนี้ทุกร้าน", (await reqOf(c3)) === null && (await runOf(ar))[0]?.status === "OK" && !ENTITY_TYPES.some((e: Any) => e.value === "kanban.card"), [await reqOf(c3), (await runOf(ar))[0]?.detail]);
    await ap.createPolicy({ tenantId: T }, { name: "การ์ด", entityType: "kanban.card", steps: [{ order: 1, approverRole: "OWNER" }] }); const F = await main("ตามคำขอ"); await ig.setIntegrations(byHand, byHand.actor, { cardFromApproval: { enabled: true, boardId: F.b.id } });
    pushed.length = 0; const c4 = await born(S, "17:00", ["ed"]); await drain([c4]); const req = await reqOf(c4); const e = (await P.outboxEvent.findFirst({ where: { tenantId: T, type: "approval.request.submitted", idempotencyKey: { endsWith: req.id } } })) as Any; await P.outboxEvent.update({ where: { id: e.id }, data: { status: "DONE", processedAt: new Date() } }); await consumers[e.type](e);
    const shopWide = (await P.appNotification.findMany({ where: { tenantId: T, body: { contains: req.id } } })) as Any[]; const fc = (await P.kanbanCard.findFirst({ where: { tenantId: T, sourceKey: `approval:${req.id}` } })) as Any; const fs = fc ? await slipsOf(fc.id) : []; const fp = fc ? pushesOf(fc.id).length : 0;
    console.log(`      ขออนุมัติ (ตั้งสายตรงในฐาน): ใบรวมของร้าน ${shopWide.map((x) => `ผู้รับ=${x.recipientUserId ?? "ทั้งร้าน"} "${x.title}"`)} · push รวม ${pushed.length} · การ์ดตามคำขอ "${fc?.title}" → [${fs}] push ${fp}`);
    chk("NK4A-3.6", "ใบ 'มีคำขออนุมัติใหม่' ยังออกตีสาม — ไม่เลื่อนโดยตั้งใจ (2 ม.ค.): สายอนุมัติของการ์ดตั้งไม่ได้จริงและขั้นนี้ถูกซ่อน · เปิดให้ตั้งเมื่อไรต้องกลับมาเลื่อน (ใบเขียนโดยไฟล์กลาง)", !!req && shopWide.length === 1, shopWide.map((x) => [x.recipientUserId, x.title]));
    chk("NK4A-3.7", "การ์ดตามคำขอ (ตัวเชื่อม platform/kanban-bridges): ใบ 'ได้รับมอบหมาย' และ push ถึงผู้ยื่นยังออกตีสาม — เหตุเดียวกับ 3.6", !!fc && fs.length === 1 && fp === 1, [fc?.title, fs, fp]);
    chk("NK4A-3.8", "ใบรวมของคำขอไม่มีชื่อการ์ด ไม่ push ไม่เข้าอีเมล", !JSON.stringify(shopWide).includes("งาน ") && pushed.length === fp && !(await mail()).some((x) => x.includes(req.id)), [shopWide.map((x) => x.body), pushed.length]);
    await P.approvalPolicy.updateMany({ where: { tenantId: T }, data: { active: false } });
  });

  // ═══ 4 (มติ B) ส่ง 4 ร้านพร้อมกัน ═══
  const dueRule = (S: Shop, acts: Any[], o: Any = {}) => mkRule(S, "", acts, { kind: "DUE_DATE", dueOffsetDays: 0, ...o });
  /** กฎวันครบกำหนดกับการ์ด `count` ใบบนบอร์ดใหม่ของร้าน รอเช้าแล้ว */
  const waiting = async (at0: Shop, count: number, to: Any = [uid.owner]) => { const S: Shop = { a: at0.a, b: await mkBoard("รอเช้า", at0.a, at0.a === A ? { adm: "ADMIN", ed: "ADMIN", vw: "ADMIN" } : {}) }; const rule = await dueRule(S, [say(to, "ครบ {ชื่อการ์ด}")]); const ids: string[] = []; for (let i = 0; i < count; i++) ids.push(await mkCard(S.b, { dueAt: at("17:00") }, S.a)); await au.sweepDueDateRules(at("03:00"), { ruleIds: [rule] }); return { rule, ids, b: S.b }; };
  await section("4", "ตัวส่งใบกฎตอนเช้า: สี่ร้านพร้อมกัน ร้านเดียวกันทีละใบ", async () => {
    const shops: Shop[] = []; for (let i = 0; i < 6; i++) shops.push(await shop(`l${i}`, null)); const w = []; for (const s of shops) w.push(await waiting(s, 2)); const rules = w.map((x) => x.rule); const early = (await Promise.all(rules.map(told))).flat().length;
    const o = P.appNotification; const was = o.create; const busy = new Map<string, number>(); let now = 0, peak = 0, inShop = 0; const order: string[] = []; const bad = shops[2]!.a.tenantId;
    o.create = async (x: Any) => { const t = x.data.tenantId as string; now++; busy.set(t, (busy.get(t) ?? 0) + 1); peak = Math.max(peak, now); inShop = Math.max(inShop, busy.get(t)!); order.push(t); try { await new Promise((r) => setTimeout(r, 300)); if (t === bad) throw new TypeError("ฐานของร้านนี้ล้ม"); return await was.call(o, x); } finally { now--; busy.set(t, busy.get(t)! - 1); } };
    try { await tick(8, rules); } finally { o.create = was; } const got = await Promise.all(rules.map(told));
    chk("NK4A-4.1", "หกร้านร้านละสองใบ: ส่งพร้อมกันสี่ร้านพอดี ไม่เกิน · ร้านเดียวกันไม่ซ้อนกันเอง", early === 0 && peak === 4 && inShop === 1, [early, peak, inShop]);
    chk("NK4A-4.2", "ร้านหนึ่งเขียนใบไม่ได้ ร้านอื่นได้ครบ ใบไม่ซ้ำ · ร้านที่ล้มได้ครบชั่วโมงถัดไป", got.every((x, i) => x.length === (i === 2 ? 0 : 2)), got.map((x) => x.length)); await tick(9, rules); const g9 = await Promise.all(rules.map(told)); chk("NK4A-4.3", "ชั่วโมงถัดไป: ทุกร้านคนละสองใบ ไม่มีใบซ้ำ", g9.every((x) => x.length === 2), g9.map((x) => x.length));
    const t2 = []; for (const s of shops) t2.push((await waiting(s, 2)).rule); const M = au.MORNING_LIMITS as Record<string, number>; const keep = { ...M }; Object.assign(M, { total: 5 }); await tick(8, t2); const c5 = (await Promise.all(t2.map(told))).flat().length; Object.assign(M, keep, { perTenant: 1 }); await tick(9, t2); const c6 = (await Promise.all(t2.map(told))).map((x) => x.length); Object.assign(M, keep); await Promise.all([tick(10, t2), tick(10, t2)]); const c7 = (await Promise.all(t2.map(told))).map((x) => x.length);
    chk("NK4A-4.4", "เพดานรวมของรอบไม่เกินแม้ส่งพร้อมกัน · เพดานต่อร้านคงเดิม · cron ซ้อนไม่ซ้ำ ครบทุกใบ", c5 === 5 && c6.reduce((a, b) => a + b, 0) - c5 <= 6 && c6.every((x) => x <= 2) && c7.every((x) => x === 2), [c5, c6, c7]);
    // เวลาของรอบ: ทุกสายหยุดพร้อมกัน
    const t3 = []; for (const s of shops) t3.push((await waiting(s, 2)).rule); Object.assign(M, { ms: 1_200 }); const tt = performance.now(); o.create = async (x: Any) => { await new Promise((r) => setTimeout(r, 1_000)); return was.call(o, x); }; try { await tick(8, t3); } finally { o.create = was; Object.assign(M, keep); } const took = performance.now() - tt; const c8 = (await Promise.all(t3.map(told))).flat().length; await tick(9, t3); const c9 = (await Promise.all(t3.map(told))).map((x) => x.length);
    chk("NK4A-4.5", "หมดเวลาของรอบ: ทุกสายหยุดเริ่มใบใหม่ เกินได้แค่ใบที่ส่งอยู่ ไม่ใช่คูณสี่ · ที่เหลือออกชั่วโมงถัดไปครบไม่ซ้ำ", took < 1_200 + 4_000 && c8 > 0 && c8 <= 8 && c9.every((x) => x === 2), [Math.round(took), c8, c9]);
    // ที่จองในเพดานรวม: ครั้งแรกของร้าน (07:00) ไม่ได้ลงมือ ⇒ คืนให้ครั้งถัดไป (08:00) · ร้านเดียวจึงรู้ลำดับแน่
    const R = P.automationRun; const swap = async (m: string, hit: (x: Any) => boolean, run: () => Promise<unknown>, answer?: unknown) => { const real = R[m]; R[m] = (x: Any) => (!hit(x) ? real.call(R, x) : answer === undefined ? Promise.reject(new TypeError("ฐานล้ม")) : Promise.resolve(answer)); try { await run(); } finally { R[m] = real; } };
    const isRun = (id: string) => (x: Any) => x?.where?.id === id; const got1: Record<string, number> = {};
    for (const k of ["แถวหายไป", "กฎยังไม่จบ", "cron อื่นถือ", "อ่านไม่ได้", "จองไม่ได้", "ล้มหลังจองแล้ว"]) {
      const { rule, ids } = await waiting(shops[0]!, 2); const bad1 = (await runOf(rule)).find((x) => x.cardId === ids[0])!; await R.update({ where: { id: bad1.id }, data: { scheduledAt: at("07:00"), ...(k === "กฎยังไม่จบ" ? { payload: { morningNotice: { ...bad1.payload.morningNotice, done: false } } } : {}) } });
      const go8 = () => tick(8, [rule]); Object.assign(M, { total: 1 });
      try {
        if (k === "แถวหายไป") await swap("findFirst", isRun(bad1.id), go8, null); else if (k === "อ่านไม่ได้") await swap("findFirst", isRun(bad1.id), go8); else if (k === "cron อื่นถือ") await swap("updateMany", isRun(bad1.id), go8, { count: 0 }); else if (k === "จองไม่ได้") await swap("updateMany", isRun(bad1.id), go8);
        else if (k === "ล้มหลังจองแล้ว") await failing(P.automationRule, "findFirst", () => true, go8); else await go8();
      } finally { Object.assign(M, keep); }
      got1[k] = (await told(rule)).length;
    }
    chk("NK4A-4.6", "ที่ในเพดานรวมคืนเมื่อครั้งนั้นไม่ได้ลงมือ (แถวหาย · กฎยังไม่จบ · cron อื่นถือ · อ่านหรือจองไม่ได้) ใบถัดไปได้ออก · ล้มหลังจองแล้วยังนับ", same(Object.values(got1), [1, 1, 1, 1, 1, 0]), got1);
  });

  // ═══ 5 (มติ D) ค่ำแล้วเลิกส่ง ═══
  await section("5", "ใบตอนเช้าที่ส่งไม่ทันจนค่ำ: เลิกส่งพร้อมเหตุ", async () => {
    const rows: [string, Shop, number, number][] = [["ไม่ตั้งค่า", await shop("e1", null), 20, 21], ["งดส่ง 19:00–07:00", await shop("e2", null, { start: "19:00", end: "07:00" }), 18, 19], ["ช่วงงดส่งไม่ข้ามคืน (12:00–14:00)", await shop("e3", null, { start: "12:00", end: "14:00" }), 20, 21], ["ร้านเปิด 16:30 งดส่งตั้งแต่ 18:00", await shop("e4", "16:30", { start: "18:00", end: "08:00" }), 19, 20], ["โตเกียว", await shop("e5", "09:00", undefined, "Asia/Tokyo"), 18, 19]];
    const bad: unknown[] = []; for (const [k, s, last, gone] of rows) { const [a, b] = [(await waiting(s, 1)).rule, (await waiting(s, 1)).rule]; await tick(last, [a]); await tick(gone, [b]); await tick(gone + 1, [b]); const run = (await runOf(b))[0]; console.log(`      ${k}: ${last}:00 ${(await told(a)).length ? "ยังส่ง" : "ไม่ส่ง"} · ${gone}:00 ${(await told(b)).length ? "ยังส่ง" : "เลิกส่ง"} · ${run?.detail}`); if (!same(await told(a), ["owner"]) || (await told(b)).length || run.status !== "FAILED" || !run.finishedAt || !run.detail.startsWith(`due:${TODAY}`) || !/การกระทำที่ 1 \(แจ้งเตือน\): .*ก่อนค่ำ.*เลิกส่ง/.test(run.detail)) bad.push([k, await told(a), await told(b), run?.status, run?.detail]); }
    chk("NK4A-5.1", "ค่ำ = เวลาเริ่มช่วงงดส่งข้อความของร้าน (ไม่ได้ตั้งแบบข้ามคืน = 21:00 ตามเขตเวลาร้าน) และไม่เร็วกว่า 3 ชม. หลังเวลาเช้า · ก่อนค่ำยังส่ง · ค่ำแล้วเลิก ขึ้นว่าล้มพร้อมเหตุ ไม่กลับมาส่ง", bad.length === 0, bad);
    const S = await main("ค่ำ"); const { rule: p, b: pb } = await waiting(S, 1, "admins"); pushMs = 10_000; await tick(8, [p]); pushMs = 0; skew = 0; const n8 = (await told(p)).length; await tick(21, [p]); await tick(22, [p]); const run = (await runOf(p))[0]; const flag = (await page(pb)).find((x) => x.ruleId === p); const { rule: q, b: qb } = await waiting(S, 1); const w0 = (await page(qb)).find((x) => x.ruleId === q)?.morningNotice; await tick(21, [q]); const fq = (await page(qb)).find((x) => x.ruleId === q);
    chk("NK4A-5.2", "ได้ไปแล้วบางคนก่อนค่ำ: คนที่เหลือไม่ได้ ธง = sent · ไม่มีใครได้: ธงจาก waiting เป็น notSent · เหตุอ่านได้ทาง API", n8 === 3 && (await told(p)).length === 3 && run.status === "FAILED" && flag?.morningNotice === "sent" && /ไม่ครบทุกคนก่อนค่ำ/.test(flag.detail) && w0 === "waiting" && fq?.morningNotice === "notSent" && /ก่อนค่ำ/.test(fq.detail), [n8, run?.detail, flag, w0, fq]);
    // ใบ "ได้รับมอบหมาย" ของการ์ดที่กฎสร้าง
    const [C, O] = [await main("สร้าง"), await main("สร้างปลาย")]; const r = await dueRule(C, [{ type: "create_card", params: { boardId: O.b.id, title: "ตามงาน", assigneeUserId: uid.ed } }]); const made: string[] = []; for (let i = 0; i < 2; i++) { await mkCard(C.b, { dueAt: at("17:00") }); await au.sweepDueDateRules(at("03:00"), { ruleIds: [r] }); made.push(((await P.kanbanCard.findFirst({ where: { boardId: O.b.id, id: { notIn: made } } })) as Any).id); } await assignTick(20, [made[0]!]); await assignTick(21, [made[1]!]); await assignTick(22, [made[1]!]); const ops = (await P.opsEvent.findMany({ where: { tenantId: T, source: "kanban.notice", detail: { contains: made[1]! } } })) as Any[];
    chk("NK4A-5.3", "ใบ 'ได้รับมอบหมาย' ของการ์ดที่กฎกลางคืนสร้าง: 20:00 ยังออก · 21:00 เลิกส่ง ลงบันทึกระบบครั้งเดียวว่าเพราะไม่ทันก่อนค่ำ", same(await slipsOf(made[0]!), [`ed ${GOT_ASSIGNED}`]) && (await slipsOf(made[1]!)).length === 0 && ops.length === 1 && /ค่ำ/.test(ops[0].message), [await slipsOf(made[0]!), await slipsOf(made[1]!), ops.map((x) => [x.level, x.message, x.detail])]);
    // ใบของใบลูกงานซ้ำ: เลิกตอนค่ำเหมือนกัน (มติเจ้าของ 2 ม.ค. ~13:40)
    const B = await main("ใบลูก"); const [k20, k21, had, shut] = [await born(B, "17:00", ["ed"]), await born(B, "17:00", ["ed"]), await born(B, "17:00", ["ed"]), await born(await main("ลับย้ายเข้า", { adm: "ADMIN" }, "PRIVATE"), "17:00", ["vw"])]; await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.b.id, cardId: shut, type: "CARD_MOVED", data: { crossBoard: "in" } } }); const given = async (id: string) => (await slipsOf(id)).filter((x) => x.endsWith(GOT_ASSIGNED)); const logs = async (id: string) => ((await P.opsEvent.findMany({ where: { tenantId: T, source: "kanban.notice", detail: { contains: id } } })) as Any[]).map((x) => `${x.level} ${x.message}`);
    await P.appNotification.create({ data: { tenantId: T, recipientUserId: uid.ed, title: GOT_ASSIGNED, body: `x · /app/sys/${SYS}/kanban/b/${B.b.id}?card=${had}`, createdAt: new Date(BORN.getTime() + HOUR) } });
    await assignTick(20, [k20]); for (const h of [21, 22, 23]) await assignTick(h, [k21, had, shut]); const l21 = await logs(k21);
    chk("NK4A-5.4", "ใบ 'ได้รับมอบหมาย' ของใบลูกงานซ้ำ (K3v): 20:00 ยังออก · 21:00 เลิกส่ง ไม่กลับมาส่ง ลงบันทึกระบบครั้งเดียวว่าเพราะไม่ทันก่อนค่ำ", same(await given(k20), [`ed ${GOT_ASSIGNED}`]) && (await given(k21)).length === 0 && l21.length === 1 && /^WARN .*ค่ำ/.test(l21[0]!), [await given(k20), await given(k21), l21]);
    chk("NK4A-5.5", "ค่ำแล้ว แต่คนนั้นได้ใบของการ์ดนี้ไปแล้ว หรือเปิดการ์ดไม่ได้: ไม่ลงบันทึกว่าส่งไม่ทัน และไม่มีใบเพิ่ม", (await given(had)).length === 1 && (await given(shut)).length === 0 && (await logs(had)).length === 0 && (await logs(shut)).length === 0, [await given(had), await given(shut), await logs(had), await logs(shut)]);
    const night2 = await born(B, "23:00", ["ed"], {}, at("21:30")); await assignTick(22, [night2]); chk("NK4A-5.6", "รอบงานซ้ำวิ่งช้าจนใบเกิดหลังค่ำ (21:30): ใบ 'ได้รับมอบหมาย' ไม่หาย ออกชั่วโมงถัดไปเหมือนเดิม", same(await given(night2), [`ed ${GOT_ASSIGNED}`]), [await given(night2), await logs(night2)]);
  });

  // ═══ 6 (มติ F) ซ่อนขั้นขออนุมัติ ═══
  await section("6", "ขั้นขออนุมัติไม่มีให้เลือกใหม่ กฎเดิมยังแก้ได้ · API เท่าเดิม", async () => {
    const { readFileSync } = await import("node:fs"); const web = (await import("@/components/kanban/AutomationBuilder" as string)) as Any; const app = (await import("../apps/mobile/src/features/kanban/ruleForm" as string)) as Any; const A1 = "open_approval"; const types = (f: Any, cur: unknown) => (typeof f === "function" ? (f(cur) as Any[]).map((x) => (typeof x === "string" ? x : x.type)) : []);
    const w = [types(web.actionChoices, "notify"), types(web.actionChoices, A1)], m = [types(app.moreActs, "comment"), types(app.moreActs, null), types(app.moreActs, A1)];
    chk("NK4A-6.1", "หน้าเว็บ: ตัวเลือกขั้นไม่มี 'เปิดคำขออนุมัติ' เหลือ 12 อย่าง · ขั้นของกฎเดิมที่เป็นชนิดนี้ยังเห็นตัวเลือกของตัวเอง ครบ 13", w[0]!.length === 12 && !w[0]!.includes(A1) && w[1]!.length === 13 && w[1]!.includes(A1), w);
    chk("NK4A-6.2", "จอแอป: เช่นกัน (หน้าพับ 8 อย่าง · กฎเดิม 9)", m[0]!.length === 8 && m[1]!.length === 8 && !m[0]!.includes(A1) && m[2]!.length === 9 && m[2]!.includes(A1) && app.ACT_TYPES.includes(A1), m);
    const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"); chk("NK4A-6.3", "ทั้งสองจอวาดรายการจากตัวเลือกนี้ ไม่ใช่รายการเต็ม", /\{actionChoices\(a\.type\)\.map/.test(src("src/components/kanban/AutomationBuilder.tsx")) && !/\{ACT_DEFS\.map/.test(src("src/components/kanban/AutomationBuilder.tsx")) && /moreActs\(a\.type\)\.filter\(can\)/.test(src("apps/mobile/src/features/kanban/ruleSteps.tsx")) && !/ACT_MORE\.filter/.test(src("apps/mobile/src/features/kanban/ruleSteps.tsx")), "");
    const S = await main("กฎเดิม"); const body = (name: string) => ({ name, kind: "RULE", event: "kanban.card.moved", actions: [{ type: A1, params: { amountSatang: 100 } }, { type: "comment", params: { text: "ก" } }] }); const made = await go("owner")("POST", `/boards/${S.b.id}/automation/rules`, body("เดิม")); const id = made.data?.id; const list = (await go("owner")("GET", `/boards/${S.b.id}/automation/rules`)).data as Any[]; const edit = await go("owner")("PATCH", `/automation/rules/${id}`, { name: "แก้ชื่อ" }); const drop = await go("owner")("PATCH", `/automation/rules/${id}`, { actions: [{ type: "comment", params: { text: "ก" } }] }); const row = (await P.automationRule.findUnique({ where: { id } })) as Any;
    chk("NK4A-6.4", "API ยังรับขั้นนี้เท่าเดิม · กฎที่มีขั้นนี้อ่านได้ แก้ชื่อได้ เอาขั้นนี้ออกได้", made.status < 300 && JSON.stringify(list).includes(A1) && edit.status === 200 && drop.status === 200 && row.name === "แก้ชื่อ" && !JSON.stringify(row.actions).includes(A1), [made.status, made.text.slice(0, 200), edit.status, drop.status, row?.actions]);
  });

  // ═══ M วัดปริมาณ (ไม่ตัดสินผ่าน/ไม่ผ่าน) ═══
  await section("M", "ปริมาณของตัวส่งใบกฎตอนเช้า", async () => {
    const pg = (await import("pg" as string)) as Any; const proto = (pg.default ?? pg).Client.prototype; const q0 = proto.query; let q = 0; proto.query = function (...a: Any[]) { q++; return q0.apply(this, a); };
    const SEC = 10_000; const M = au.MORNING_LIMITS as Record<string, number>; const was = { ...M };
    try {
      const rt: number[] = []; for (let i = 0; i < 21; i++) { const t = performance.now(); await P.$queryRawUnsafe("select 1"); rt.push(performance.now() - t); } const rtt = rt.sort((a, b) => a - b)[10]!; console.log(`      ไปกลับฐานหนึ่งครั้ง (มัธยฐาน) ${rtt.toFixed(1)} ms · เพดานปัจจุบัน ${JSON.stringify(was)}`);
      const S = await main("วัด"); const people = [uid.ed, uid.adm, uid.owner, uid.vw];
      const load = async (count: number, per: number, steps = 1) => { const rule = await mkRule(S, "kanban.card.created", Array.from({ length: steps }, (_, i) => say(people.slice(0, per), `ตาม${i} {ชื่อการ์ด}`))); const list = Array.from({ length: count }, () => cardData(S.b, A)); const made = (await P.kanbanCard.createManyAndReturn({ data: list, select: { id: true } })) as Any[]; await P.automationRun.createMany({ data: made.map((c) => ({ tenantId: T, ruleId: rule, boardId: S.b.id, cardId: c.id, status: "OK", scheduledAt: at("08:00"), payload: { morningNotice: { at: at("08:00").toISOString(), steps: Array.from({ length: steps }, (_, i) => ({ step: i + 1 })), base: "", done: true } } })) }); return rule; };
      const sent = async (rules: string[]) => [await P.automationRun.count({ where: { ruleId: { in: rules }, finishedAt: { not: null } } }), await P.kanbanDigestSent.count({ where: { tenantId: T, periodKey: { startsWith: "rule:" } } })];
      const go1 = async (label: string, lanes: number, per: number, count: number, steps = 1) => { const rules: string[] = []; for (let i = 0; i < lanes; i++) rules.push(await load(count, per, steps)); Object.assign(M, { perTenant: 1e6, total: 1e6, ms: SEC }); const s0 = (await sent(rules))[1]!; const [t, qq] = [performance.now(), q]; await Promise.all(rules.map((r) => tick(8, [r]))); const ms = performance.now() - t, used = q - qq; const [runs, slips] = await sent(rules); const people1 = slips! - s0; await P.automationRun.updateMany({ where: { ruleId: { in: rules } }, data: { finishedAt: new Date() } }); console.log(`      ${label}: ${runs} ครั้ง ${people1} ใบ ใน ${(ms / 1000).toFixed(1)} วิ · ${(ms * lanes / Math.max(people1, 1)).toFixed(0)} ms/ใบต่อสาย · ${(used / Math.max(people1, 1)).toFixed(1)} คิวรี/ใบ · ⇒ 30 วิ = ${Math.round((runs! * 30_000) / ms)} ครั้ง ${Math.round((people1 * 30_000) / ms)} ใบ`); };
      await go1("กฎละ 1 คน", 1, 1, 150); await go1("กฎละ 2 คน", 1, 2, 120); await go1("กฎละ 4 คน", 1, 4, 80); await go1("กฎละ 1 คน · 4 สายพร้อมกัน", 4, 1, 150); await go1("กฎละ 2 คน · 4 สายพร้อมกัน", 4, 2, 120);
      Object.assign(M, was);
      // บอร์ดใหม่: บอร์ดข้างบนใช้โควตากฎของเดือนหมดแล้ว (1,000 ครั้งต่อบอร์ด)
      const Q = await main("วัดรอบตีสาม"), W = await main("วัดจอง"); const due = await mkRule(Q, "", [say([uid.ed], "ครบ {ชื่อการ์ด}")], { kind: "DUE_DATE", dueOffsetDays: 0 }); await P.kanbanCard.createMany({ data: Array.from({ length: 40 }, () => cardData(Q.b, A, { dueAt: at("17:00") })) }); { const [t, qq] = [performance.now(), q]; await au.sweepDueDateRules(at("03:00"), { ruleIds: [due] }); const ms = performance.now() - t; console.log(`      รอบตีสามวันนี้ (ส่งทันที 1 คน): ${(await runOf(due)).length}/40 การ์ด ${(ms / 1000).toFixed(1)} วิ · ${(ms / 40).toFixed(0)} ms/การ์ด · ${((q - qq) / 40).toFixed(1)} คิวรี/การ์ด`); }
      { const r = await mkRule(W, "kanban.card.created", [say([uid.ed], "เกิด")]); const kids: string[] = []; for (let i = 0; i < 6; i++) kids.push(await born(W, "17:00", [])); const [t, qq] = [performance.now(), q]; for (const k of kids) { const [e] = await eventsOf([k]); await runForEvent({ id: e.id, tenantId: T, type: e.type, payload: e.payload, systemId: SYS }, {}); } console.log(`      เหตุการณ์ที่จองขั้นไว้รอเช้า: ${((performance.now() - t) / 6).toFixed(0)} ms/ครั้ง · ${((q - qq) / 6).toFixed(1)} คิวรี/ครั้ง (รอเช้า ${(await runOf(r)).filter((x) => x.scheduledAt).length}/6 · รวมอ่านเหตุการณ์ 1 คิวรี)`); }
      const hr = (await import("@/lib/modules/kanban/hr-cards" as string)) as Any; const pl = await mkCard(S.b), hc = await mkCard(S.b, { sourceKey: `hrleave:${rand}-m` }); for (const [k, id] of [["การ์ดทั่วไป", pl], ["การ์ดงานบุคคล", hc]] as const) { const [t, qq] = [performance.now(), q]; for (let i = 0; i < 10; i++) await hr.hrCardsAmong(T, [id]); console.log(`      ตัดสินงานบุคคล ${k}: ${((performance.now() - t) / 10).toFixed(0)} ms · ${((q - qq) / 10).toFixed(1)} คิวรี`); }
    } finally { proto.query = q0; Object.assign(M, was); }
  });
} catch (e) {
  chk("NK4A-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k4a")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK4A-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K4a =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
