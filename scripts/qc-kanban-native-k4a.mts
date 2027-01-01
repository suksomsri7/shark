// QC — บอร์ดงาน ใบ K4a (มติเจ้าของ 1 ม.ค.): ใบแจ้งของกฎไม่ออกชื่อการ์ดงานบุคคล · กฎเลยกำหนด/วันครบกำหนดแจ้งคนตอนเช้า · ใบของขั้น "สร้างการ์ดให้คน"/"ขออนุมัติ" ในคืนงานซ้ำรอเช้า
// ระยะ A = พิสูจน์พฤติกรรมวันนี้ ⇒ มีข้อที่แดงโดยตั้งใจ (รายการรหัสอยู่ใน ledger/native-plan/kanban-briefs/K4a-notes.md)
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K4A-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ · วันสมมุติคิดจากวันที่รัน · ไม่ตัดสินด้วยความเร็วเครื่อง
// รัน: studio-run.sh --vps qc qc-kanban-native-k4a · เฉพาะหัวข้อ: --set K4A_ONLY=1,2 · หัวข้อ M (วัดปริมาณ พิมพ์ตัวเลขอย่างเดียว) รันเมื่อระบุเท่านั้น
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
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
    const L = await main("ลูกโซ่"); const mvR = await mkRule(L, "kanban.card.moved", [say("assignees", "ถูกย้าย")]); const l = await night(L, [{ type: "move_column", params: { columnId: L.b.doing } }], "ครบ"); await drain([l.c]); const l3 = await told(mvR);
    console.log(`      (รอตัดสิน) กฎวันครบกำหนดย้ายการ์ด → กฎ 'ถูกย้าย' แจ้งคน ตอนตีสาม: ${l3.length ? l3 : "ไม่มี"}`);
    const Cc = await main("สร้างต่อ"), Co = await main("สร้างต่อปลาย"); const cc = await night(Cc, [{ type: "create_card", params: { boardId: Co.b.id, title: "ตามงาน", assigneeUserId: uid.ed } }], "ครบ"); const mk = (await P.kanbanCard.findFirst({ where: { boardId: Co.b.id } })) as Any; console.log(`      (รอตัดสิน) กฎวันครบกำหนดสร้างการ์ดให้คน: ใบ 'ได้รับมอบหมาย' ตอนตีสาม ${await P.appNotification.count({ where: { tenantId: T, body: { contains: mk.id } } })} push ${pushesOf(mk.id).length} (กฎ ${(await runOf(cc.rule))[0]?.status})`);
  });

  // ═══ 3 (มติข้อ 1) สร้างการ์ดให้คน · ขออนุมัติ ในคืนงานซ้ำ ═══
  await section("3", "ขั้น 'สร้างการ์ดให้คน' และ 'ขออนุมัติ' ของกฎที่ทำงานเพราะใบลูกงานซ้ำเกิดตีสาม", async () => {
    const both = async (h: number, rules: string[], ids: string[]) => { await tick(h, rules); await rem.sweepDueSoonReminders(new Date(at("00:00").getTime() + h * HOUR + 1500), { cardIds: ids }); };
    const slipsOf = async (c: string) => ((await P.appNotification.findMany({ where: { tenantId: T, body: { contains: `card=${c}` } }, orderBy: { createdAt: "asc" } })) as Any[]).map((x) => `${nameOf(x.recipientUserId)} ${x.title}`).sort();
    const S = await main("ต้น"), O = await main("ปลาย"); pushed.length = 0; const r = await mkRule(S, "kanban.card.created", [{ type: "create_card", params: { boardId: O.b.id, title: "เตรียมของ", assigneeUserId: uid.vw } }]); const c = await born(S, "17:00", ["ed"]); await drain([c]);
    const made = (await P.kanbanCard.findMany({ where: { boardId: O.b.id } })) as Any[]; const m = made[0]?.id as string; const s3 = await slipsOf(m), p3 = pushesOf(m).length; await both(8, [r], [m]); await both(9, [r], [m]); const s8 = await slipsOf(m); const act = (await P.kanbanActivity.findFirst({ where: { cardId: m, type: "CARD_CREATED" } })) as Any;
    console.log(`      สร้างการ์ดให้ vw: ตีสาม [${s3}] push ${p3} · หลัง 08:00 [${s8}] push ${pushesOf(m).length} · จดเวลาเช้าไว้ ${act.data.noticesWaitUntil}`);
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
    chk("NK4A-3.6", "คำขอเกิดตีสามตามเดิม แต่ใบ 'มีคำขออนุมัติใหม่' ไม่ออกตอนนั้น (ใบนี้เขียนโดยไฟล์กลาง outbox-consumers)", !!req && shopWide.length === 0, shopWide.map((x) => [x.recipientUserId, x.title]));
    chk("NK4A-3.7", "การ์ดตามคำขอ (ตัวเชื่อม platform/kanban-bridges): ใบ 'ได้รับมอบหมาย' และ push ถึงผู้ยื่นไม่ออกตีสาม", !!fc && fs.length === 0 && fp === 0, [fc?.title, fs, fp]);
    chk("NK4A-3.8", "ใบรวมของคำขอไม่มีชื่อการ์ด ไม่ push ไม่เข้าอีเมล", !JSON.stringify(shopWide).includes("งาน ") && pushed.length === fp && !(await mail()).some((x) => x.includes(req.id)), [shopWide.map((x) => x.body), pushed.length]);
    await P.approvalPolicy.updateMany({ where: { tenantId: T }, data: { active: false } });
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
