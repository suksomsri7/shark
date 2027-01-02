// QC — บอร์ดงาน ใบ K3u: เพดานเวลาต่อคิวของร้านและต่อหนึ่งการทำงานของกฎ (ตัวกวาดเท่านั้น) + ชุดเสริมของผู้ตรวจ K3t
// บันทึก: ledger/native-plan/kanban-briefs/K3u-notes.md · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3s
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3U-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3u
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
let hook: (url: string) => Promise<Response> = async () => new Response("{}", { status: 200 });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: unknown) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://hook-k3u.invalid/")) return hook(u);
  if (/^https:\/\/(api\.resend\.com|exp\.host)\//.test(u)) return new Response('{"data":[]}', { status: 200 });
  return realFetch(url as Any, o as Any);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const { Prisma } = await import("@prisma/client");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
/** `K3U_LAG=250` = หน่วงทุกคำสั่งของตารางเหล่านี้ (พิสูจน์ว่าข้อจับเวลาไม่แดงปลอมเมื่อฐานช้า) · ความเร็วจริงถูกจดเสมอ */
const LAG = Number(process.env.K3U_LAG ?? 0);
const SLOW = { median: 60, max: 1500 }; // ปกติจากเครื่องนี้ ~10 ms
let took: number[] = [];
for (const m of ["automationRule", "automationRun", "kanbanCard", "kanbanBoard", "kanbanColumn", "kanbanCardLabel", "kanbanCardAssignee", "kanbanCustomFieldValue"]) for (const f of ["findMany", "findFirst", "create", "updateMany", "groupBy", "count"]) {
  const was = P[m][f];
  P[m][f] = async (...x: Any[]) => { const t = Date.now(); if (LAG) await new Promise((r) => setTimeout(r, LAG)); try { return await was.apply(P[m], x); } finally { took.push(Date.now() - t); } };
}
/** ความเร็วฐานตั้งแต่ต้นหัวข้อ */
const dbSpeed = () => { const a = [...took].sort((x, y) => x - y); const median = a[a.length >> 1] ?? 0, max = a.at(-1) ?? 0; return { median, max, slow: median > SLOW.median || max > SLOW.max }; };
const undecided: string[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
/** ข้อที่ขึ้นกับงานต่อเวลา: ไม่ผ่านตอนฐานช้า = ไม่ตัดสิน (ไม่นับผ่าน ไม่นับแดง) · ไม่ผ่านตอนฐานปกติ = แดง · ทำซ้ำ (5.1 5.2) = แดงเสมอ */
const tchk: typeof chk = (id, n, ok, act = "", s = "CRITICAL") => {
  const v = dbSpeed();
  if (ok || !v.slow) return chk(id, n, ok, act, s);
  undecided.push(id);
  console.log(`  ⏸ [${id}] ฐานช้า ไม่ตัดสิน (กลาง ${v.median} ms · มากสุด ${v.max} ms) — ${n} — act ${cut(act, 300)}`);
};
/** `K3U_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3U_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`); took = [];
  try { await run(); } catch (e) { chk(`NK3U-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3u")).slice(0, 2).join(" ")}` : e); }
  const v = dbSpeed(); console.log(`   · ฐาน: กลาง ${v.median} ms · มากสุด ${v.max} ms${LAG ? ` · หน่วง +${LAG}` : ""}${v.slow ? " · ช้า" : ""}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3u-${rand}`;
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

  // ═══ ร้าน · คน · คีย์ ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3U-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const [A, BB] = [{ tenantId: T, systemId: SYS }, { tenantId: TB, systemId: SYSB }];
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

  const rem = (await import("@/lib/modules/kanban/reminders" as string)) as Any;
  const D = (s: string) => new Date(`${s}+07:00`);
  /** ตัวกวาดโยน = จดไว้ ไม่ลากทั้งหัวข้อ */
  const safe = async (run: () => Promise<number>): Promise<number | string> => run().catch((e: Any) => `โยน ${e?.name}`);
  const opsOf = (source: string) => P.opsEvent.findMany({ where: { source: { startsWith: source }, OR: TENANTS.flatMap((t) => [{ tenantId: t }, { detail: { contains: t } }]) }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) as Promise<Any[]>;

  const cards = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const RL = rec.RECUR_LIMITS as Record<string, number>;
  const AL = au.RULE_LIMITS as Record<string, number>;
  /** ลดเพดานชั่วคราว (ค่าที่โค้ดเดิมไม่รู้จัก = ไม่มีผล ⇒ ข้อสอบแดง ไม่ใช่ล้ม) */
  const limited = async <R,>(lim: Record<string, number>, v: Record<string, number>, run: () => Promise<R>): Promise<R> => { const was = { ...lim }; Object.assign(lim, v); try { return await run(); } finally { for (const k of Object.keys(lim)) delete lim[k]; Object.assign(lim, was); } };
  /** แทนคำสั่งของฐานชั่วคราว · `hit` ตอบว่าครั้งนี้ล้มไหม */
  const failing = async <R,>(o: Any, m: string, hit: (a: Any) => boolean, run: () => Promise<R>): Promise<R> => { const was = o[m]; o[m] = (...a: Any[]) => (hit(a[0]) ? Promise.reject(new TypeError(`ลับ${rand}`)) : was.apply(o, a)); try { return await run(); } finally { o[m] = was; } };
  const slowly = async <R,>(o: Any, m: string, ms: number, run: () => Promise<R>): Promise<R> => { const was = o[m]; o[m] = async (...a: Any[]) => { await new Promise((r) => setTimeout(r, ms)); return was.apply(o, a); }; try { return await run(); } finally { o[m] = was; } };
  const once = (f: (a: Any) => boolean) => { let left = 1; return (a: Any) => f(a) && left-- > 0; };
  const news = async (source: string, run: () => Promise<unknown>): Promise<Any[]> => { const had = new Set((await opsOf(source)).map((x) => x.id)); await run(); return (await opsOf(source)).filter((x) => !had.has(x.id)); };
  const TODAY = "2027-01-06"; // พุธ
  const BORN = new Date(D(`${TODAY}T03:00:00`).getTime() + 700); // cron จริงไม่ตรงเสี้ยววินาที
  const own = async (at: typeof A, id: string, u = uid.owner!) => { await P.kanbanCardAssignee.create({ data: { cardId: id, userId: u, tenantId: at.tenantId } }); await P.kanbanCard.update({ where: { id }, data: { assigneeUserId: u } }); };

  let n = 0;
  const say = (k: string, v: unknown) => console.log(`   · ${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
  const rule = (b: Board, at: typeof A, kind: string, o: Any = {}) => { n++; return { ...at, boardId: b.id, name: `กฎ ${n} ${rand}`, kind, event: "", conditions: [], actions: [{ type: kind === "SCHEDULED" ? "create_card" : "add_label", params: kind === "SCHEDULED" ? { boardId: b.id, title: `จากกฎ ${n} ${rand}` } : { labelId: b.label } }], actionType: "NOTIFY", actionConfig: {}, enabled: true, createdAt: new Date(Date.parse("2026-01-01T00:00:00Z") + n * 1000), ...(kind === "SCHEDULED" ? { scheduleCron: "0 8 * * *" } : { dueOffsetDays: 0 }), ...o }; };
  const mkRules = async (rows: Any[]) => { await P.automationRule.createMany({ data: rows }); return ((await P.automationRule.findMany({ where: { name: { in: rows.map((r) => r.name) } }, orderBy: { createdAt: "asc" }, select: { id: true } })) as Any[]).map((r) => r.id as string); };
  const runs = (ids: string[], more: Any = {}) => P.automationRun.count({ where: { ruleId: { in: ids }, ...more } }) as Promise<number>;
  const sch = (ruleIds: string[], now = D(`${TODAY}T08:10:00`)) => safe(() => au.sweepScheduledRules(now, { ruleIds }));
  const dd = (ruleIds: string[], now = D(`${TODAY}T03:00:00`)) => safe(() => au.sweepDueDateRules(now, { ruleIds }));
  /** หลังเวลาเช้าของร้าน: ขั้นแจ้งเตือนทำทันที (K4a · ก่อนเช้าจะรอเช้า — เฝ้าใน k4a) */
  const AFTER = D(`${TODAY}T14:00:00`);

  const hooked = (tag: string, count: number) => Array.from({ length: count }, (_, i) => ({ type: "webhook", params: { url: `https://hook-k3u.invalid/${tag}/${i + 1}` } }));
  /** เว็บฮุคที่ถูกเรียก ตามลำดับ (ชื่อ/ขั้น · เวลา) */
  let calls: { tag: string; at: number }[] = [];
  const hookTakes = (ms: number, also: (tag: string) => Promise<number | void> = async () => {}) => { calls = []; hook = async (u) => { const tag = new URL(u).pathname.slice(1); calls.push({ tag, at: Date.now() }); const status = (await also(tag)) ?? 200; if (!tag.startsWith("g/")) await new Promise((r) => setTimeout(r, ms)); return new Response("{}", { status }); }; };
  const tags = (head: string) => calls.map((c) => c.tag).filter((t) => t.startsWith(`${head}/`));
  const rowsOf = async (ids: string[], more: Any = {}) => (await P.automationRun.findMany({ where: { ruleId: { in: ids }, ...more }, orderBy: { createdAt: "asc" } })) as Any[];
  const days = (from: number, count: number) => Array.from({ length: count }, (_, i) => `2027-01-${from + i}`);
  const dueOn = async (b: Board, day: string, count: number, at = A) => { for (let i = 0; i < count; i++) await mkCard(b, { dueAt: D(`${day}T10:00:00`) }, at); };
  const at3 = (day: string) => D(`${day}T03:00:00`);
  const CUT = "ระบบหมดเวลาของรอบนี้ก่อนถึงขั้นนี้ ขั้นนี้และขั้นถัดไปไม่ได้ทำ และจะไม่ทำย้อนหลัง";
  const PARK = "พักอยู่ก่อนขั้นนี้ ระบบจะทำต่อเอง ถ้าค้างอย่างนี้ ขั้นที่เหลืออาจทำไปแล้วบางส่วน ตรวจงานก่อนทำเอง";

  // ═══ 1 เพดานเวลาต่อคิวของร้าน ═══
  await section("1", "ร้านช้าไม่ทำให้ร้านดีพลาดกฎของวัน", async () => {
    const [e, g] = [await mkBoard("ช้า"), await mkBoard("ดี", BB)];
    const [er] = await mkRules([rule(e, A, "DUE_DATE", { actions: hooked("e", 1) })]) as [string]; const [gr] = await mkRules([rule(g, BB, "DUE_DATE")]) as [string];
    hookTakes(400); const res: string[] = []; let starved = 0, noCut = 0, slowNone = 0; const D6 = days(10, 6);
    for (const day of D6) {
      await dueOn(e, day, 18); await dueOn(g, day, 2, BB); const w = { detail: { startsWith: `due:${day}` } };
      const l = await news("kanban.automation.cut", () => limited(AL, { hard: 6000, slice: 600 }, () => dd([er, gr], at3(day))));
      const [s, ok] = [(await rowsOf([er], w)).length, (await rowsOf([gr], w)).length]; if (ok !== 2) starved++; if (s === 0) slowNone++; if (s < 18 && !(l.length === 1 && l[0].level === "ERROR" && l[0].message.includes("เหลือ 1 กฎใน 1 ร้าน"))) noCut++; res.push(`${day}: ช้า ${s}/18 ดี ${ok}/2`);
    }
    say("รายวัน", res);
    tchk("NK3U-1.1", "ร้านช้า 18 การ์ด + ร้านดี 2 การ์ด หกวัน: ร้านดีได้ครบทุกวัน · ร้านช้าก็ได้ทำทุกวัน", starved === 0 && slowNone === 0, `ดีไม่ครบ ${starved}/6 วัน · ช้าไม่ได้ทำ ${slowNone}`);
    tchk("NK3U-1.2", "วันที่ร้านช้าทำไม่ครบ ลง ERROR .cut พร้อมจำนวนกฎที่เหลือทุกวัน", noCut === 0, noCut);
    const last = D6[5]!; await dd([er, gr], at3(last)); const all = await rowsOf([er, gr], { detail: { startsWith: `due:${last}` } });
    chk("NK3U-1.3", "กวาดซ้ำวันเดียวกัน: ร้านช้าได้ใบที่เหลือครบ 18 ใบละครั้ง ร้านดีไม่ทำซ้ำ", all.length === 20 && new Set(all.map((x) => `${x.ruleId} ${x.cardId}`)).size === 20, all.length);
    const tw = [await mkRules(Array.from({ length: 20 }, () => rule(e, A, "SCHEDULED", { actions: hooked("s", 1) }))), await mkRules(Array.from({ length: 2 }, () => rule(g, BB, "SCHEDULED")))] as [string[], string[]]; const r2: string[] = []; let bad = 0;
    for (const day of days(10, 4)) { const was = [(await rowsOf(tw[0])).length, (await rowsOf(tw[1])).length]; await limited(AL, { hard: 6000, slice: 600 }, () => sch([...tw[0], ...tw[1]], D(`${day}T08:05:00`))); const now = [(await rowsOf(tw[0])).length - was[0]!, (await rowsOf(tw[1])).length - was[1]!]; if (now[1] !== 2 || now[0]! < 1) bad++; r2.push(`${day}: ช้า ${now[0]}/20 ดี ${now[1]}/2`); }
    say("กฎตั้งเวลา", r2); tchk("NK3U-1.4", "กฎตั้งเวลา: ร้านดีได้ครบทุกรอบเช่นกัน", bad === 0, r2);
  });

  await section("2", "กฎเดียวหลายขั้นเว็บฮุคช้า: พักให้ร้านอื่น แล้วทำขั้นที่เหลือต่อในรอบเดียวกัน", async () => {
    const [e, g] = [await mkBoard("ยาว"), await mkBoard("สั้น", BB)];
    const [er, e2] = await mkRules([rule(e, A, "DUE_DATE", { actions: hooked("e", 6) }), rule(e, A, "DUE_DATE", { actions: hooked("f", 1) })]) as [string, string]; const [gr] = await mkRules([rule(g, BB, "DUE_DATE", { actions: hooked("g", 1) })]) as [string];
    let mid: Any[] = []; const parked: Any[] = [];
    let between = 0, broken = 0, starved = 0, order = 0; const D4 = days(20, 4);
    for (const day of D4) {
      await dueOn(e, day, 2); await dueOn(g, day, 1, BB); mid = [];
      hookTakes(300, async (tag) => { if (tag.startsWith("g/")) mid.push(...(await rowsOf([er], { detail: { startsWith: `due:${day}` } }))); });
      await limited(AL, { slice: 500 }, () => dd([er, e2, gr], at3(day))); const seq = calls.map((c) => c.tag); const gAt = seq.indexOf("g/1");
      if (gAt < 0) starved++; if (gAt > 0 && /^e\/[1-5]$/.test(seq[gAt - 1]!)) { between++; parked.push(...mid); }
      if (tags("e").join() !== [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6].map((i) => `e/${i}`).join()) broken++; if (seq.lastIndexOf("e/6") > seq.indexOf("f/1") || tags("f").length !== 2) order++;
    }
    const rows = await rowsOf([er]);
    tchk("NK3U-2.1", "ร้านอื่นได้ทำระหว่างขั้นของกฎยาว (วันที่ร้านกฎยาวเริ่มก่อน)", between >= 1 && starved === 0, [between, starved]);
    chk("NK3U-2.2", "ทุกขั้นทำครบตามลำดับ ใบละครั้ง ไม่ข้าม ไม่ซ้ำ", broken === 0, broken);
    chk("NK3U-2.3", "ในร้านเดียวกันกฎก่อนยังทำจนจบก่อนกฎถัดไป", order === 0, order);
    chk("NK3U-2.4", "ประวัติหนึ่งแถวต่อหนึ่งครั้ง สถานะสำเร็จ ข้อความเหมือนเดิม", rows.length === 8 && rows.every((x) => x.status === "OK" && /^due:\d{4}-\d\d-\d\d$/.test(x.detail)), rows.map((x) => [x.status, x.detail]));
    const half = parked.filter((x) => x.status === "FAILED"); tchk("NK3U-2.5", "ระหว่างพักมีหลักฐานในประวัติแล้ว ด้วยคำกลางที่ไม่ยืนยันว่าทำหรือไม่ได้ทำ (ระบบถูกตัดกลางรอบ = กวาดซ้ำไม่ทำขั้นเดิมซ้ำ)", half.length >= 1 && half.every((x) => new RegExp(`^due:\\S+ · การกระทำที่ [2-6] \\([^)]*\\): ${PARK}$`).test(x.detail)), parked);

    // ขั้นแรกเอาการ์ดออกจากรายการของกฎ ⇒ คิวถัดไป "ไม่มีการ์ดถึงกำหนด" แต่ขั้นที่เหลือต้องทำ
    const b3 = await mkBoard("เก็บ"); await dueOn(b3, TODAY, 1); const [ar] = await mkRules([rule(b3, A, "DUE_DATE", { actions: [{ type: "archive" }, ...hooked("ar", 4)] })]) as [string];
    hookTakes(300); await limited(AL, { slice: 300 }, () => dd([ar])); const r3 = await rowsOf([ar]);
    chk("NK3U-2.6", "กฎเก็บการ์ดก่อนแล้วจึงยิงเว็บฮุค 4 ขั้น: พักแล้วยังทำครบทุกขั้น", tags("ar").join() === "ar/1,ar/2,ar/3,ar/4" && r3.length === 1 && r3[0].status === "OK", [tags("ar"), r3]);
    // ล้มหลังพัก · ขั้นที่ข้ามก่อนพัก
    const b4 = await mkBoard("ล้ม", A, { adm: "ADMIN" }, "PRIVATE"); await dueOn(b4, TODAY, 1); const quiet = { type: "notify", params: { to: [uid.ed], message: "ถึงกำหนด" } };
    const [f1, f2] = await mkRules([rule(b4, A, "DUE_DATE", { actions: [quiet, ...hooked("x", 5)] }), rule(b4, A, "DUE_DATE", { actions: [quiet, ...hooked("y", 5)] })]) as [string, string];
    hookTakes(300, async (tag) => (tag === "x/4" ? 500 : undefined)); await limited(AL, { slice: 300 }, () => dd([f1, f2], AFTER)); const [x1, y1] = [await rowsOf([f1]), await rowsOf([f2])];
    chk("NK3U-2.7", "ขั้นล้มหลังพัก: หยุดเหมือนเดิม ประวัติแถวเดียวบอกขั้นที่ล้ม · กฎถัดไปทำต่อ และยังจำขั้นที่ข้ามไว้ก่อนพัก", tags("x").length === 4 && x1.length === 1 && x1[0].status === "FAILED" && /การกระทำที่ 5 \(.*ข้ามการกระทำที่ 1$/.test(x1[0].detail) && tags("y").length === 5 && y1.length === 1 && y1[0].status === "OK" && y1[0].detail.includes("ข้ามการกระทำที่ 1 "), [x1.map((x) => x.detail), y1.map((x) => [x.status, x.detail])]);
    const [sr] = await mkRules([rule(e, A, "SCHEDULED", { actions: hooked("sr", 5) })]) as [string]; hookTakes(300); const n = await limited(AL, { slice: 0, hard: 8000 }, () => sch([sr])); const sr1 = await rowsOf([sr]);
    chk("NK3U-2.8", "กฎตั้งเวลา แม้คิวสั้นจนหมดทันทีก็ได้คิวละหนึ่งขั้น: พักแล้วทำครบ แถวเดียว นับหนึ่งกฎ", n === 1 && tags("sr").join() === "sr/1,sr/2,sr/3,sr/4,sr/5" && sr1.length === 1 && sr1[0].status === "OK" && sr1[0].detail === null, [n, tags("sr"), sr1]);
    // ทางลองซ้ำท้ายรอบ: ร้านช้ากับร้านดีสะดุดครั้งแรกทั้งคู่
    let miss = 0; const res: string[] = []; for (const day of days(24, 4)) {
      await dueOn(e, day, 18); await dueOn(g, day, 1, BB); hookTakes(400); const trip = new Set([e.id, g.id]); const w = { detail: { startsWith: `due:${day}` } };
      await limited(AL, { hard: 6000, slice: 600 }, () => failing(P.kanbanBoard, "findFirst", (a: Any) => a?.select?.systemId === true && trip.delete(a?.where?.id), () => dd([e2, gr], at3(day)))); const [s, ok] = [(await rowsOf([e2], w)).length, (await rowsOf([gr], w)).length]; if (ok !== 1 || s < 1 || trip.size > 0) miss++; res.push(`${day}: ช้า ${s}/18 ดี ${ok}/1`); }
    tchk("NK3U-2.9", "ทั้งสองร้านสะดุดครั้งแรก: การลองซ้ำท้ายรอบก็สลับร้าน", miss === 0, res);
    // การลองซ้ำท้ายรอบที่ต้องพักกลางการ์ด: การ์ดใบอื่นของกฎยังต้องได้ทำ (บั๊กจงใจ m2)
    const b6 = await mkBoard("ลองซ้ำ"); await dueOn(b6, TODAY, 4); const [rr] = await mkRules([rule(b6, A, "DUE_DATE", { actions: hooked("rr", 2) })]) as [string]; hookTakes(300); let trips = 0;
    const l6 = await news("kanban.automation", () => limited(AL, { hard: 60_000, slice: 200 }, () => failing(P.kanbanBoard, "findFirst", (a: Any) => a?.select?.systemId === true && a?.where?.id === b6.id && ++trips === 1, () => dd([rr])))); const r6 = await rowsOf([rr]);
    chk("NK3U-2.10", "ลองซ้ำแล้วพักกลางการ์ดใบแรก: การ์ดที่เหลือของกฎยังได้ทำครบทุกขั้น", trips > 1 && tags("rr").length === 8 && r6.length === 4 && r6.every((x) => x.status === "OK") && l6.length === 0, [trips, tags("rr"), r6.map((x) => x.status), l6]);
    // ร้านครบเพดานจำนวนครั้งขณะกฎพักอยู่ (บั๊กจงใจ m8)
    const b7 = await mkBoard("ครบเพดาน"); await dueOn(b7, TODAY, 1); const [q1, q2] = await mkRules([rule(b7, A, "DUE_DATE", { actions: hooked("q", 3) }), rule(b7, A, "DUE_DATE", { actions: hooked("z", 1) })]) as [string, string]; hookTakes(300);
    const l7 = await news("kanban.automation.cut", () => limited(AL, { hard: 60_000, slice: 200, perTenant: 1 }, () => dd([q1, q2]))); const r7 = await rowsOf([q1]);
    chk("NK3U-2.11", "ร้านครบเพดานจำนวนครั้งขณะกฎพักอยู่: กฎที่เริ่มแล้วทำจนครบ กฎที่ยังไม่เริ่มลง .cut", tags("q").join() === "q/1,q/2,q/3" && r7.length === 1 && r7[0].status === "OK" && tags("z").length === 0 && l7.length === 1 && l7[0].message.includes("เหลือ 1 กฎใน 1 ร้าน"), [tags("q"), r7, tags("z"), l7]);
  });

  // ═══ 3 กฎที่ถูกหยุดกลางคัน ═══
  await section("3", "หนึ่งการทำงานของกฎไม่ทำให้รอบเกินเพดานแข็งเกินหนึ่งขั้น", async () => {
    const b = await mkBoard("ยี่สิบ"); await dueOn(b, TODAY, 1); const [r20] = await mkRules([rule(b, A, "DUE_DATE", { actions: hooked("t", 20) })]) as [string];
    hookTakes(400); let t0 = 0, ms = 0; const l = await news("kanban.automation.cut", async () => { t0 = Date.now(); await limited(AL, { hard: 3000 }, () => dd([r20])); ms = Date.now() - t0; }); const did = tags("t").length; const late = Math.max(...calls.map((c) => c.at - t0)); const r = await rowsOf([r20]);
    say("เวลา", `${ms} ms (รวมบันทึก) · ขั้นสุดท้ายเริ่มที่ ${late} ms · เพดาน 3000 ms · ขั้นละ 400 ms · ทำ ${did}/20`);
    tchk("NK3U-3.1", "20 ขั้น: ไม่มีขั้นใดเริ่มหลังหมดเวลา เกินเพดานได้แค่ขั้นที่ทำอยู่", did >= 1 && did < 20 && late < 3150 && ms < 4700, [ms, late, did]);
    tchk("NK3U-3.2", "ประวัติแถวเดียว บอกขั้นที่ไม่ได้ทำ ด้วยข้อความที่แอปแสดงได้ (ไทยล้วน ไม่เกิน 140 ตัว)", r.length === 1 && r[0].status === "FAILED" && r[0].cardId && new RegExp(`^due:${TODAY} · การกระทำที่ ${did + 1} \\([^)]*\\): ${CUT}$`).test(r[0].detail) && CUT.length <= 140 && /^[฀-๿ ]+$/.test(CUT), r);
    tchk("NK3U-3.3", "ลง ERROR .cut ว่ามีกี่ครั้งที่ถูกหยุดกลางคัน ในร้านไหน", l.length === 1 && l[0].level === "ERROR" && l[0].message.includes("หยุดกลางคัน 1 ครั้งใน 1 ร้าน") && !/เหลือ \d/.test(l[0].message) && l[0].detail.includes(T), l);
    calls = []; const l2 = await news("kanban.automation", () => dd([r20])); tchk("NK3U-3.4", "กวาดซ้ำวันเดียวกัน: ไม่ทำขั้นใดซ้ำ ไม่มีแถวใหม่ ไม่ลงบันทึก", calls.length === 0 && (await rowsOf([r20])).length === 1 && l2.length === 0, [calls.length, l2]);
    const b2 = await mkBoard("สามใบ"); await dueOn(b2, TODAY, 3); const [r3] = await mkRules([rule(b2, A, "DUE_DATE", { actions: hooked("u", 10) })]) as [string]; hookTakes(400); const l3 = await news("kanban.automation.cut", () => limited(AL, { hard: 3000, slice: 500 }, () => dd([r3])));
    tchk("NK3U-3.5", "ยังมีการ์ดอื่นรอ: บันทึกบอกทั้งกฎที่เหลือและครั้งที่ถูกหยุด", l3.length === 1 && l3[0].message.includes("เหลือ 1 กฎใน 1 ร้าน") && l3[0].message.includes("หยุดกลางคัน 1 ครั้งใน 1 ร้าน"), l3);
    hookTakes(0); await dd([r3]); const u = await rowsOf([r3]); tchk("NK3U-3.6", "กวาดซ้ำ: ทำเฉพาะสองใบที่ยังไม่ได้เริ่ม", tags("u").length === 20 && u.length === 3 && u.filter((x) => x.status === "OK").length === 2, [tags("u").length, u.map((x) => x.status)]);
    const [s20] = await mkRules([rule(b, A, "SCHEDULED", { actions: hooked("v", 20) })]) as [string]; hookTakes(400); const l4 = await news("kanban.automation.cut", () => limited(AL, { hard: 3000 }, () => sch([s20]))); const v = tags("v").length; const s = await rowsOf([s20]); await sch([s20]);
    tchk("NK3U-3.7", "กฎตั้งเวลา: หยุดที่เพดาน จดขั้นที่ไม่ได้ทำ ลง .cut และชั่วโมงเดียวกันไม่ทำซ้ำ", v >= 1 && v < 20 && tags("v").length === v && s.length === 1 && s[0].status === "FAILED" && s[0].detail.endsWith(CUT) && l4.length === 1 && l4[0].message.includes("หยุดกลางคัน 1 ครั้งใน 1 ร้าน"), [v, tags("v").length, s, l4]);
    const b5 = await mkBoard("นุ่ม"); await dueOn(b5, TODAY, 1); const [r5] = await mkRules([rule(b5, A, "DUE_DATE", { actions: hooked("w", 5) })]) as [string]; hookTakes(200); await limited(AL, { ms: 500, untimed: 1, slice: 200 }, () => dd([r5])); const w = await rowsOf([r5]);
    chk("NK3U-3.8", "นาฬิกาอ่อน (60 วินาที) ไม่ตัดกฎกลางคัน — มีแต่เพดานแข็งที่ตัด", tags("w").length === 5 && w.length === 1 && w[0].status === "OK", [tags("w"), w]);
    chk("NK3U-3.9", "ค่าจริง: คิวละ 5–10 วินาที · สามตัวกวาดของ tick + ขั้นสุดท้ายของแต่ละตัว + ช่วงผ่อน + การนับ ต่ำกว่า 300 วินาที", AL.slice! >= 5000 && AL.slice! <= 10_000 && RL.hard! + 8000 + AL.hard! + 8000 + AL.grace! + 8000 + AL.count! + rem.SWEEP_LIMITS.ms + 8000 < 300_000, [AL, RL.hard, rem.SWEEP_LIMITS.ms]);
  });

  // ═══ 4 กฎที่คนกด/เหตุการณ์สด ═══
  await section("4", "ปุ่มและเหตุการณ์สดไม่ถูกจำกัดเวลา", async () => {
    const b = await mkBoard("สด", A, { ed: "EDITOR" }); const c = await mkCard(b); const zero = { hard: 0, slice: 0, ms: 0, untimed: 0, count: 0, grace: 0 }; const ctx = { ...A, actorUserId: uid.owner }; const me = { userId: uid.owner, role: "OWNER", unitAccess: ["*"], permissions: {} };
    const [btn, evt, bad] = await mkRules([rule(b, A, "CARD_BUTTON", { dueOffsetDays: null, actions: hooked("btn", 6) }), rule(b, A, "RULE", { event: "kanban.card.created", dueOffsetDays: null, actions: hooked("evt", 6) }), rule(b, A, "CARD_BUTTON", { dueOffsetDays: null, actions: hooked("bad", 4) })]) as [string, string, string];
    hookTakes(100, async (tag) => (tag === "bad/3" ? 500 : undefined)); const out = await limited(AL, zero, () => au.runButton(ctx, me, btn, { cardId: c })); const r1 = await rowsOf([btn]);
    chk("NK3U-4.1", "ปุ่ม 6 ขั้น เพดานเป็นศูนย์: ทำครบ คำตอบและประวัติเหมือนเดิม", same(out, { ok: true, skipped: [] }) && tags("btn").length === 6 && r1.length === 1 && r1[0].status === "OK" && r1[0].detail === null && r1[0].cardId === c, [out, tags("btn"), r1]);
    const n = await limited(AL, zero, () => au.runForKanbanEvent({ tenantId: T, type: "kanban.card.created", payload: { boardId: b.id, cardId: c } })); const r2 = await rowsOf([evt]);
    chk("NK3U-4.2", "กฎจากเหตุการณ์สด 6 ขั้น เพดานเป็นศูนย์: ทำครบ", n === 1 && tags("evt").length === 6 && r2.length === 1 && r2[0].status === "OK" && r2[0].detail === null, [n, tags("evt"), r2]);
    const why = await limited(AL, zero, () => au.runButton(ctx, me, bad, { cardId: c }).then(() => "ผ่าน", (e: Any) => e.message)); const r3 = await rowsOf([bad]);
    chk("NK3U-4.3", "ปุ่มที่ขั้น 3 ล้ม: หยุดที่ขั้นนั้น ข้อความเดิมทั้งในคำตอบและประวัติ", tags("bad").length === 3 && /^การกระทำที่ 3 \([^)]*\): ปลายทางตอบรหัส 500$/.test(String(why)) && r3.length === 1 && r3[0].status === "FAILED" && r3[0].detail === why, [why, r3]);
    const viaApp = await limited(AL, zero, () => go("ed")("POST", `/automation/buttons/${btn}/run`, { cardId: c })); chk("NK3U-4.4", "ปุ่มเดียวกันผ่านแอป เพดานเป็นศูนย์: 200 ทำครบ 6 ขั้น", viaApp.status === 200 && tags("btn").length === 12 && (await rowsOf([btn])).every((x) => x.status === "OK"), [viaApp.status, viaApp.code, tags("btn").length]);
  });

  // ═══ 5–8 ชุดเสริมของผู้ตรวจ K3t (P3–P6) ═══
  await section("5", "กฎวันครบกำหนด: สะดุด/คืนคิว/ลองซ้ำ ไม่ทำซ้ำ", async () => {
    const b = await mkBoard("ซ้ำ"); const g = await mkBoard("ซ้ำ b", BB); const cs: string[] = []; for (let i = 0; i < 60; i++) cs.push(await mkCard(b, { dueAt: D(`${TODAY}T10:00:00`) })); await mkCard(g, { dueAt: D(`${TODAY}T10:00:00`) }, BB);
    const mine = await mkRules(Array.from({ length: 6 }, () => rule(b, A, "DUE_DATE"))); const other = await mkRules([rule(g, BB, "DUE_DATE")]);
    let k = 0; const r = await limited(AL, { group: 2 }, () => failing(P.automationRule, "findMany", (a: Any) => Array.isArray(a?.where?.AND?.[1]?.id?.in) && a.where.AND[1].id.in.some((x: string) => mine.includes(x)) && ++k % 2 === 0, () => safe(() => au.sweepDueDateRules(BORN, { ruleIds: [...mine, ...other] }))));
    const dup = ((await P.automationRun.groupBy({ by: ["ruleId", "cardId"], where: { ruleId: { in: mine } }, _count: true })) as Any[]).filter((x) => x._count !== 1).length;
    (dup === 0 ? tchk : chk)("NK3U-5.1", "6 กฎ × 60 การ์ด อ่านกฎสดสะดุดครั้งเว้นครั้ง = 360 ครั้ง ไม่ซ้ำ", r === 7 && (await runs(mine)) === 360 && dup === 0, [r, await runs(mine), dup, k]);
    const [m2] = await mkRules([rule(b, A, "DUE_DATE")]) as [string]; let kk = 0; const l = await news("kanban.automation", async () => { await failing(P.kanbanCard, "findMany", (a: Any) => a?.where?.boardId === b.id && Array.isArray(a?.where?.id?.in) && ++kk === 2, () => safe(() => au.sweepDueDateRules(BORN, { ruleIds: [m2] }))); });
    const d2 = ((await P.automationRun.groupBy({ by: ["cardId"], where: { ruleId: m2 }, _count: true })) as Any[]).filter((x) => x._count !== 1).length;
    (d2 === 0 ? tchk : chk)("NK3U-5.2", "อ่านการ์ดก้อนที่สองของกฎเดียวสะดุด: ลองซ้ำท้ายรอบ ครบ 60 ไม่ซ้ำ", (await runs([m2])) === 60 && d2 === 0 && l.length === 0, [await runs([m2]), d2, l]);
  });
  await section("6", "งานประจำ: ซ้อน+สะดุด · ไม่มีคอลัมน์ตลอดรอบ · ทุกร้านล้ม", async () => {
    const [a, b] = [await mkBoard("ป a"), await mkBoard("ป b", BB)]; const many = async (x: Board, at: typeof A, c: number) => { const o: string[] = []; for (let i = 0; i < c; i++) o.push(await mkCard(x, { dueAt: D("2027-01-05T10:00:00"), recurrenceRule: "FREQ=DAILY" }, at)); return o; };
    const kids = async (ids: string[]) => ((await P.kanbanCard.groupBy({ by: ["recurrenceParentId"], where: { recurrenceParentId: { in: ids } }, _count: true })) as Any[]).map((x) => x._count as number);
    const p = await many(a, A, 45); let k = 0; const two = await failing(P.kanbanCard, "findMany", (q: Any) => q?.where?.recurrenceKey !== undefined && q?.where?.recurrenceParentId !== undefined && ++k % 3 === 0, () => Promise.all([1, 2, 3].map(() => safe(() => rec.sweepRecurringCards(BORN, { parentIds: p }))))); const c = await kids(p);
    chk("NK3U-6.1", "สามรอบซ้อน + คิวรีลูกสะดุดทุกครั้งที่สาม: ลูกใบละหนึ่ง ครบ 45", c.length === 45 && c.every((x) => x === 1), [two, c.length, c.filter((x) => x !== 1).length]);
    const p2 = await many(a, A, 25), p3 = await many(b, BB, 25); const was = P.kanbanColumn.findFirst; let calls = 0; const t = Date.now(); let r: Any; const l = await news("kanban.recurrence", async () => { P.kanbanColumn.findFirst = async () => { calls++; return null; }; try { r = await safe(() => rec.sweepRecurringCards(BORN, { parentIds: [...p2, ...p3] })); } finally { P.kanbanColumn.findFirst = was; } });
    chk("NK3U-6.2", "ไม่มีคอลัมน์ตลอดรอบ: จบ ใบละครั้ง WARN 50 ใบใน 2 ร้าน", r === 0 && calls === 50 && l.length === 1 && l[0].message.includes("50 ใบใน 2 ร้าน"), [r, calls, Date.now() - t, l]);
    let q = 0; const l2 = await news("kanban.recurrence", async () => { r = await failing(P.kanbanCard, "findMany", (x: Any) => x?.select?.description === true && ++q > 0, () => safe(() => rec.sweepRecurringCards(BORN, { parentIds: [...p2, ...p3] }))); });
    chk("NK3U-6.3", "ทุกร้านล้มตลอด: จบหลังร้านละสองครั้ง ลง ERROR เหลือ 50 ใบใน 2 ร้าน", r === 0 && q === 4 && l2.some((x) => x.source.endsWith(".cut") && x.level === "ERROR" && x.message.includes("เหลือ 50 ใบใน 2 ร้าน")), [r, q, l2]);
  });
  await section("7", "เวลาเตือนใบซ้ำ: แก้ผ่านแอป/คีย์ · เขตเวลาตะวันตก · แก้ตีสาม", async () => {
    const shop = async (s: string, open: string | null, tz: string, quiet?: Any) => { const t = await mkTenant(s); const at = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บ ${s} ${rand}`)).id as string }; await P.membership.create({ data: { userId: uid.owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
      if (open) { const chat = (await createSystem(t, "CHAT", `แชท ${rand}`)).id as string; const businessHours = { tz, note: null, holidays: [], days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, open, close: "23:59" })) }; await P.chatSetting.upsert({ where: { systemId: chat }, create: { tenantId: t, systemId: chat, businessHours }, update: { businessHours } }); }
      if (quiet) await P.settingValue.create({ data: { tenantId: t, key: "messaging.quietHours", scope: "TENANT", scopeId: t, value: quiet } }); return { at, b: await mkBoard(s, at) }; };
    const main = { at: A, b: await mkBoard("หลัก", A, { adm: "ADMIN", ed: "EDITOR" }) }; const la = await shop("la", "09:00", "America/Los_Angeles"), ny = await shop("ny", "09:00", "America/New_York"), q12 = await shop("q12", null, "", { start: "20:00", end: "12:00" }), syd = await shop("syd", "08:00", "Australia/Sydney");
    const born = async (sh: { at: typeof A; b: Board }, due: string, before: number | null) => { const p = await mkCard(sh.b, { dueAt: D(`2027-01-05T${due}:00`), reminderMinutesBefore: before, recurrenceRule: "FREQ=DAILY" }, sh.at); await own(sh.at, p); await rec.sweepRecurringCards(BORN, { parentIds: [p] }); return ((await P.kanbanCard.findFirst({ where: { recurrenceParentId: p } })) as Any).id as string; };
    const rows: [string, string, number, ((id: string) => Promise<Any>)?][] = [
      ["LA เปิด 09:00 ส่ง 17:00 ไทย", await born(la, "17:00", 1440), 0], ["LA ส่ง 23:30 ไทย", await born(la, "23:30", 1440), 0], ["NY เปิด 09:00 ส่ง 17:00 ไทย", await born(ny, "17:00", 1440), 0], ["NY ส่ง 22:00 ไทย", await born(ny, "22:00", 1440), 0], ["ซิดนีย์ เปิด 08:00 ส่ง 17:00", await born(syd, "17:00", 1440), 0],
      ["เงียบถึง 12:00 ส่ง 10:00", await born(q12, "10:00", 1440), 0], ["เงียบถึง 12:00 ส่ง 17:00", await born(q12, "17:00", 1440), 0],
      ["แอป 06 น. → 07:30", await born(main, "17:00", 1440), 6, (id) => go("ed")("PATCH", `/cards/${id}`, { dueAt: D(`${TODAY}T07:30:00`).toISOString() })],
      ["คีย์ REST 06 น. → 07:30", await born(main, "17:00", 1440), 6, (id) => go("คีย์")("PATCH", `/cards/${id}`, { dueAt: D(`${TODAY}T07:30:00`).toISOString() })],
      ["แอปตั้งเตือนใหม่ 05 น. (แม่ไม่มีเตือน)", await born(main, "17:00", null), 5, (id) => go("ed")("PATCH", `/cards/${id}`, { reminderMinutesBefore: 1440 })],
      ["แอปเลื่อนเป็นพรุ่งนี้ 17:00 ตอน 05 น.", await born(main, "17:00", 1440), 5, (id) => go("ed")("PATCH", `/cards/${id}`, { dueAt: D("2027-01-07T17:00:00").toISOString() })],
    ];
    const ids = rows.map((r) => r[1]); const seen = new Map<string, string[]>(); const known = new Set<string>(); const st: Any[] = [];
    for (let h = 4; h <= 40; h++) { const now = new Date(D(`${TODAY}T00:00:00`).getTime() + h * HOUR + 1500); await Promise.all([1, 2].map(() => rem.sweepDueSoonReminders(now, { cardIds: ids })));
      for (const x of (await P.appNotification.findMany({ where: { tenantId: { in: TENANTS }, title: "ใกล้ถึงกำหนดส่ง" }, select: { id: true, body: true } })) as Any[]) if (!known.has(x.id)) { known.add(x.id); const c = /card=(\w+)/.exec(x.body)?.[1] ?? "?"; seen.set(c, [...(seen.get(c) ?? []), `วัน+${Math.floor(h / 24)} ${h % 24}:00`]); }
      for (const [nm, id, hr, f] of rows) if (f && hr === h) st.push([nm, (await f(id)).status]); }
    for (const [nm, id] of rows) say(nm, (seen.get(id) ?? ["ไม่มี"]).join(", ")); say("สถานะแก้", st);
    chk("NK3U-7.2", "ตารางเวลาเตือนตรงกับบันทึก K3t (รวมแถวร้านเขตเวลาอเมริกา)", same(rows.map(([, id]) => (seen.get(id) ?? ["ไม่มี"]).join()), ["ไม่มี", "วัน+0 23:00", "ไม่มี", "วัน+0 21:00", "วัน+0 4:00", "วัน+0 8:00", "วัน+0 12:00", "วัน+0 7:00", "วัน+0 7:00", "วัน+0 6:00", "วัน+0 17:00"]), [...seen]);
    chk("NK3U-7.1", "ไม่มีใครได้ซ้ำในชั่วโมงเดียวกัน", [...seen.values()].every((v) => new Set(v).size === v.length), [...seen]);
  });
  await section("8", "ค่าช่องทุกเครื่องมืออ่าน", async () => {
    const B = await mkBoard("ลูกค้า", A, { adm: "ADMIN", ed: "EDITOR" }); const M = `ลับมาก${rand}`;
    const f = await P.kanbanCustomField.create({ data: { tenantId: T, boardId: B.id, name: `ช่อง ${rand}`, type: "TEXT", options: {}, showOnCard: true, sortOrder: 0 } });
    const c = await mkCard(B, { dueAt: D("2026-12-01T10:00:00") }), hr = await mkCard(B, { title: `ลา ${rand}`, sourceKey: `hrleave:${rand}`, dueAt: D("2026-12-01T10:00:00") }); await own(A, c, uid.ed); for (const x of [c, hr]) await P.kanbanCustomFieldValue.create({ data: { tenantId: T, cardId: x, fieldId: f.id, valueText: M } });
    const { kanbanToolInfos } = (await import("@/lib/ai/kanban-ops" as string)) as Any; const leak: string[] = [], ran: string[] = []; const viewers = [null, ...(await Promise.all(["owner", "ed"].map(async (x) => ({ userId: uid[x], membership: await P.membership.findFirst({ where: { userId: uid[x], tenantId: T } }) }))))];
    for (const t of kanbanToolInfos().filter((x: Any) => !x.write) as Any[]) for (const [vi, viewer] of viewers.entries()) for (const cardId of [c, hr]) { const props = Object.keys(t.parameters?.properties ?? {}); const args: Any = {}; if (props.includes("boardId")) args.boardId = B.id; if (props.includes("cardId")) args.cardId = cardId; if (props.includes("id")) args.id = B.id; const qs = props.includes("q") ? ["งาน", M] : [null];
      for (const q of qs) { const r = await runKanbanTool(T, t.name, q === null ? args : { ...args, q }, { systemId: SYS, viewer }); const s = JSON.stringify(r); ran.push(`${t.name}:${r.mode}`); if (q === M) { if (s.includes(c)) leak.push(`${t.name} ค้นค่าช่องเจอการ์ด`); } else if (s.includes(M) || s.includes("fieldsOnCard")) leak.push(`${t.name} v${vi}`); } }
    say("เครื่องมือ", [...new Set(ran)]); chk("NK3U-8.1", "ไม่มีเครื่องมืออ่านตัวใดคืนค่าช่อง หรือค้นด้วยค่าช่องได้", leak.length === 0, leak);
    const viewerTok = await go("ed")("GET", `/boards/${B.id}`); const key = await go("คีย์")("GET", `/boards/${B.id}`); const keysOf = (r: Res) => r.data?.columns?.flatMap((x: Any) => x.cards).map((x: Any) => `${x.id === hr ? "HR" : "ปกติ"}:${(x.fieldsOnCard ?? []).length}`); say("แอป/คีย์", [keysOf(viewerTok), keysOf(key)]);
  });

  // ═══ 9 K3u R1 ═══
  const lab = (await import("@/lib/modules/kanban/labels" as string)) as Any;
  const byHand = { ...A, actorUserId: uid.owner, actor: { userId: uid.owner, role: "OWNER", unitAccess: ["*"], permissions: {} } };
  const hookTo = (tag: string) => ({ type: "webhook", params: { url: `https://hook-k3u.invalid/${tag}` } });
  const peopleOf = async (c: string) => ((await P.kanbanCardAssignee.findMany({ where: { cardId: c }, orderBy: { userId: "asc" } })) as Any[]).map((x) => x.userId as string);
  const labelsOf = async (c: string) => ((await P.kanbanCardLabel.findMany({ where: { cardId: c } })) as Any[]).map((x) => x.labelId as string);
  const notes = (count: number, tag: string) => Array.from({ length: count }, (_, i) => ({ type: "comment", params: { text: `${tag} ${i + 1}` } }));
  const saidOn = (c: string) => P.kanbanComment.count({ where: { cardId: c } }) as Promise<number>;

  await section("9", "พ้นเพดานแข็ง: ขั้นที่เขียนฐานทำต่อในช่วงผ่อน หยุดก่อนขั้นเว็บฮุค", async () => {
    const b = await mkBoard("ครึ่งทาง", A, { ed: "EDITOR", adm: "EDITOR" }); const mk = async () => { const c = await mkCard(b, { dueAt: D(`${TODAY}T10:00:00`) }); await own(A, c, uid.ed); return c; };
    const [free, give] = [{ type: "unassign_all" }, { type: "assign", params: { userId: uid.adm } }];
    const c1 = await mk(); const [r1] = await mkRules([rule(b, A, "DUE_DATE", { actions: [free, hookTo("h/1"), give, { type: "add_label", params: { labelId: b.label } }] })]) as [string];
    hookTakes(4300); const l1 = await news("kanban.automation", () => limited(AL, { hard: 3000, grace: 1000 }, () => dd([r1]))); const h1 = await rowsOf([r1]);
    tchk("NK3U-9.1", "ปลดผู้รับ → เว็บฮุคช้าจนพ้นเพดาน → มอบคนใหม่ → ติดป้าย: ทำจนจบ การ์ดไม่ค้างครึ่งทาง (ช่วงผ่อนเริ่มหลังเว็บฮุคจบ แม้เว็บฮุคเกินเพดานนานกว่าช่วงผ่อน) ประวัติสำเร็จแถวเดียว ไม่ลงบันทึก", same(await peopleOf(c1), [uid.adm]) && same(await labelsOf(c1), [b.label]) && h1.length === 1 && h1[0].status === "OK" && h1[0].detail === `due:${TODAY}` && l1.length === 0, [await peopleOf(c1), h1, l1]);
    await P.kanbanCard.update({ where: { id: c1 }, data: { completedAt: new Date() } }); const c2 = await mk(); const [r2] = await mkRules([rule(b, A, "DUE_DATE", { actions: [free, hookTo("i/1"), { type: "add_label", params: { labelId: b.label } }, hookTo("i/2"), give] })]) as [string];
    hookTakes(3200); const l2 = await news("kanban.automation.cut", () => limited(AL, { hard: 3000 }, () => dd([r2]))); const h2 = await rowsOf([r2]);
    tchk("NK3U-9.2", "มีเว็บฮุคเหลือ: ทำถึงก่อนเว็บฮุคแล้วหยุด — ขั้นหลังเว็บฮุคไม่ทำข้ามลำดับ ประวัติชี้ขั้นเว็บฮุค ลง .cut", tags("i").join() === "i/1" && same(await labelsOf(c2), [b.label]) && (await peopleOf(c2)).length === 0 && h2.length === 1 && h2[0].status === "FAILED" && new RegExp(`การกระทำที่ 4 \\([^)]*\\): ${CUT}$`).test(h2[0].detail) && l2.length === 1 && l2[0].message.includes("หยุดกลางคัน 1 ครั้งใน 1 ร้าน"), [tags("i"), await labelsOf(c2), await peopleOf(c2), h2, l2]);
    // ช่วงผ่อนมีจำกัด และใช้ร่วมกันทั้งรอบ: สองร้านค้างกลางกฎพร้อมกันตอนพ้นเพดาน
    const [x, y] = [await mkBoard("ผ่อน"), await mkBoard("ผ่อน b", BB)]; const [cx, cy] = [await mkCard(x, { dueAt: D(`${TODAY}T10:00:00`) }), await mkCard(y, { dueAt: D(`${TODAY}T10:00:00`) }, BB)];
    await P.kanbanCard.updateMany({ where: { id: { in: [cx, cy] } }, data: { createdById: uid.owner } });
    const [rx] = await mkRules([rule(x, A, "DUE_DATE", { actions: [hookTo("x/1"), ...notes(8, "ก")] })]) as [string]; const [ry] = await mkRules([rule(y, BB, "DUE_DATE", { actions: [hookTo("y/1"), ...notes(8, "ข")] })]) as [string]; hookTakes(1700); let t0 = 0, ms = 0;
    const l3 = await news("kanban.automation.cut", () => slowly(P.kanbanColumn, "findFirst", 500, async () => { t0 = Date.now(); await limited(AL, { hard: 3000, slice: 0, grace: 800 }, () => dd([rx, ry])); ms = Date.now() - t0; })); const [nx, ny] = [await saidOn(cx), await saidOn(cy)]; const h3 = await rowsOf([rx, ry]); say("ช่วงผ่อน 800 ms ขั้นละ ~600 ms", [nx, ny, `${ms} ms`]);
    tchk("NK3U-9.3", "ขั้นฐานช้าเกินช่วงผ่อน: หยุดแบบเดิม · ช่วงผ่อนใช้ร่วมกันทั้งรอบ ร้านที่สองไม่ได้ช่วงใหม่", Math.max(nx, ny) >= 1 && Math.max(nx, ny) <= 2 && Math.min(nx, ny) === 0 && h3.length === 2 && h3.every((z) => z.status === "FAILED" && z.detail.endsWith(CUT)) && l3.length === 1 && l3[0].message.includes("หยุดกลางคัน 2 ครั้งใน 2 ร้าน"), [nx, ny, h3.map((z) => z.detail), l3]);
    const c4 = await mk(); const [r4] = await mkRules([rule(b, A, "SCHEDULED", { actions: [hookTo("s/1"), { type: "create_card", params: { boardId: b.id, title: `ต่อท้าย ${rand}` } }] })]) as [string]; hookTakes(3200); await limited(AL, { hard: 3000 }, () => sch([r4])); const h4 = await rowsOf([r4]);
    tchk("NK3U-9.4", "กฎตั้งเวลา: เว็บฮุคช้าแล้วสร้างการ์ด — ใบใหม่เกิดหนึ่งใบ", !!c4 && (await P.kanbanCard.count({ where: { boardId: b.id, title: `ต่อท้าย ${rand}` } })) === 1 && h4.length === 1 && h4[0].status === "OK", h4);
  });

  await section("10", "ประวัติไม่ยืนยันสิ่งที่ไม่จริง", async () => {
    const e = await mkBoard("ประวัติ"); await dueOn(e, TODAY, 1); let mid: Any[] = []; const [r1, r2, r3] = await mkRules([1, 2, 3].map((i) => rule(e, A, "DUE_DATE", { actions: hooked(`p${i}`, 3) }))) as [string, string, string];
    /** แก้แถวตอนจบล้ม `times` ครั้งแรก */
    const end = async (id: string, times: number) => { let tries = 0; hookTakes(300, async (tag) => { if (tag.endsWith("/3")) mid = await rowsOf([id]); }); const l = await news("kanban.automation", () => limited(AL, { slice: 200 }, () => failing(P.automationRun, "updateMany", (a: Any) => a?.data?.status === "OK" && ++tries <= times, () => dd([id])))); return { tries, l, rows: await rowsOf([id]) }; };
    const one = await end(r1, 99); const did = tags("p1").length;
    chk("NK3U-10.1", "ทำครบแต่แก้แถวตอนจบไม่ได้: ลองซ้ำหนึ่งครั้ง แถวเดียว ข้อความเป็นคำกลาง ไม่บอกว่าไม่ได้ทำ", did === 3 && one.tries === 2 && one.rows.length === 1 && one.rows[0].detail.endsWith(PARK) && !one.rows[0].detail.includes("ไม่ได้ทำ"), [did, one]);
    chk("NK3U-10.2", "ลง WARN หนึ่งใบบอกกฎไหน ไม่มี error ดิบ", one.l.length === 1 && one.l[0].level === "WARN" && one.l[0].tenantId === T && one.l[0].detail.includes(r1) && !JSON.stringify(one.l).includes(`ลับ${rand}`), one.l);
    chk("NK3U-10.3", "ถูกตัดระหว่างขั้น (อ่านแถวขณะขั้นที่ 3 กำลังทำ): มีแถวแล้ว และไม่ยืนยันว่าไม่ได้ทำ", mid.length === 1 && mid[0].status === "FAILED" && mid[0].detail.endsWith(PARK) && PARK.length <= 140 && /^[฀-๿ ]+$/.test(PARK) && !PARK.includes("ไม่ได้ทำ"), mid);
    const two = await end(r2, 1); chk("NK3U-10.4", "สะดุดครั้งเดียว: ลองซ้ำแล้วประวัติถูก ไม่ลงบันทึก", two.tries === 2 && two.rows.length === 1 && two.rows[0].status === "OK" && two.rows[0].detail === `due:${TODAY}` && two.l.length === 0, two);
    let made = 0; hookTakes(0); const l3 = await news("kanban.automation", () => failing(P.automationRun, "create", () => ++made > 0, () => dd([r3]))); chk("NK3U-10.5", "กฎที่ไม่ได้พักแต่สร้างแถวไม่ได้: ไม่ลองสร้างซ้ำ (อาจเกิดสองแถว) แต่ลง WARN", made === 1 && tags("p3").length === 3 && l3.length === 1 && l3[0].level === "WARN" && !JSON.stringify(l3).includes(`ลับ${rand}`), [made, l3]);
  });

  await section("11", "ป้าย/ผู้รับที่คนแก้ระหว่างกฎยังไม่จบ ไม่ถูกทับ", async () => {
    const mine = await mkBoard("คนแก้", A, { ed: "EDITOR", adm: "EDITOR" }); const [l2, l3] = [await P.kanbanLabel.create({ data: { ...A, boardId: mine.id, name: "คนติด", color: "BLUE", sortOrder: 1 } }), await P.kanbanLabel.create({ data: { ...A, boardId: mine.id, name: "คนปลด", color: "GREEN", sortOrder: 2 } })].map((x: Any) => x.id as string) as [string, string];
    const [lr] = await mkRules([rule(mine, A, "DUE_DATE", { actions: [hookTo("e/1"), hookTo("e/2"), { type: "add_label", params: { labelId: mine.label } }, { type: "assign", params: { userId: uid.adm } }, { type: "notify", params: { to: "assignees", message: "ถึงกำหนด" } }] })]) as [string];
    /** คนแก้การ์ดตอนเว็บฮุค `when` กำลังทำ */
    const play = async (when: string, lim: Record<string, number>) => { const c = await mkCard(mine, { dueAt: D(`${TODAY}T10:00:00`) }); await lab.setCardLabels(byHand, c, [l3]); let put = 0;
      hookTakes(300, async (tag) => { if (tag === when && put++ === 0) { await lab.changeCardLabelSet(byHand, c, { add: [l2], remove: [l3] }); await cards.changeCardAssignees(byHand, c, { add: [uid.ed] }); } });
      await limited(AL, lim, () => dd([lr], AFTER)); const told = ((await P.appNotification.findMany({ where: { tenantId: T, body: { contains: c }, title: { startsWith: "กฎ" } } })) as Any[]).map((x) => x.recipientUserId ?? x.userId).sort(); const out = { put, labels: (await labelsOf(c)).sort(), people: (await peopleOf(c)).sort(), told }; await P.kanbanCard.update({ where: { id: c }, data: { completedAt: new Date() } }); return out; };
    const want = { put: 1, labels: [mine.label, l2].sort(), people: [uid.adm, uid.ed].sort(), told: [uid.adm, uid.ed].sort() };
    const a = await play("e/1", { slice: 200 }); chk("NK3U-11.1", "คนติด/ปลดป้ายและเพิ่มผู้รับก่อนกฎพัก แล้วกฎทำต่อ: ของคนอยู่ครบ ของกฎเพิ่มเข้าไป แจ้งผู้รับชุดปัจจุบัน", same(a, want), [a, want]);
    const b = await play("e/2", {}); chk("NK3U-11.2", "คนแก้ระหว่างขั้นเว็บฮุค (กฎไม่ได้พัก): เช่นกัน", same(b, want), [b, want]);
    const [cb] = await mkRules([rule(mine, A, "CARD_BUTTON", { dueOffsetDays: null, actions: [{ type: "add_label", params: { labelId: l2 } }, { type: "assign", params: { userId: uid.adm } }] })]) as [string]; const c = await mkCard(mine); const reads = { label: 0, who: 0, made: 0 }; const count = async (o: Any, k: keyof typeof reads, run: () => Promise<Any>) => { const was = o.findMany; o.findMany = (...z: Any[]) => { reads[k]++; return was.apply(o, z); }; try { return await run(); } finally { o.findMany = was; } };
    const l = await news("kanban.automation", () => count(P.kanbanCardLabel, "label", () => count(P.kanbanCardAssignee, "who", () => failing(P.automationRun, "create", () => ++reads.made > 0, () => au.runButton(byHand, byHand.actor, cb, { cardId: c })))));
    chk("NK3U-11.3", "ปุ่ม: อ่านป้าย/ผู้รับใหม่ก่อนขั้นที่ใช้ (K3y · โหลดการ์ด 1 + ขั้น 1) · เขียนประวัติไม่ได้ก็เงียบเหมือนเดิม (ไม่ลองซ้ำ ไม่ลงบันทึก)", same(reads, { label: 2, who: 2, made: 1 }) && l.length === 0 && same(await labelsOf(c), [l2]) && same(await peopleOf(c), [uid.adm]), [reads, l]);
  });

} catch (e) {
  chk("NK3U-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3u")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3U-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3u =====\nผ่าน ${cks.length - f.length}/${cks.length + undecided.length}${undecided.length ? ` · ฐานช้า ไม่ตัดสิน ${undecided.length}` : ""}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length + undecided.length, undecided, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
