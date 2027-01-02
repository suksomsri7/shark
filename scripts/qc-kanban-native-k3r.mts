// QC — บอร์ดงาน ใบ K3r (โครงการ native + API/MCP): ตัวกวาดงานประจำไม่ทิ้งใบ · ประวัติ/คำตอบของกฎไม่มี error ดิบ · ปลายทางที่มองไม่เห็น = ไม่พบ
// บันทึก: ledger/native-plan/kanban-briefs/K3r-notes.md · โครงร้าน/ผู้เรียกเหมือน k3l
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3R-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ดของชุดนี้ (`parentIds` — ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3r
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
let hook: () => Promise<Response> = async () => new Response("{}", { status: 200 });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: unknown) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://hook-k3r.invalid/")) return hook();
  if (/^https:\/\/(api\.resend\.com|exp\.host)\//.test(u)) return new Response('{"data":[]}', { status: 200 });
  return realFetch(url as Any, o as Any);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const { Prisma } = await import("@prisma/client");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const section = async (id: string, title: string, run: () => Promise<void>) => {
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3R-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3r")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3r-${rand}`;
const DAY = 86_400_000;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3R-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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

  // ═══ 1 งานประจำ ═══
  if (!String(rec.sweepRecurringCards).includes("parentIds")) throw new Error("sweepRecurringCards จำกัดการ์ดไม่ได้ — ไม่เรียก");
  const LIM = rec.RECUR_LIMITS as Record<string, number> | undefined;
  /** วันพุธ 03:00 ไทย (เวลาจริงของ cron) ของสัปดาห์ที่ `w` หลังจุดตั้งต้น — ใช้วันสมมุติทั้งหมด */
  const WED = Date.parse("2027-01-06T03:00:00+07:00");
  const on = (days: number) => new Date(WED + days * DAY);
  const weekly = (day: string) => `FREQ=WEEKLY;BYDAY=${day}`;
  /** ตัวกวาดโยน = จดไว้ ไม่ลากข้อสอบทั้งหัวข้อ (cron จริงก็กลืนไว้เป็น -1) */
  const sweep = async (now: Date, ids: string[]): Promise<number | string> => rec.sweepRecurringCards(now, { parentIds: ids }).catch((e: Any) => `โยน ${e?.name}`);
  const limited = async <R,>(v: Record<string, number>, run: () => Promise<R>): Promise<R> => { const was = { ...LIM }; if (LIM) Object.assign(LIM, v); try { return await run(); } finally { if (LIM) Object.assign(LIM, was); } };
  const kidsOf = (ids: string[]) => P.kanbanCard.findMany({ where: { recurrenceParentId: { in: ids } }, orderBy: [{ createdAt: "asc" }, { cardNo: "asc" }], select: { recurrenceParentId: true, recurrenceKey: true, tenantId: true } }) as Promise<Any[]>;
  const served = async (ids: string[]) => new Set((await kidsOf(ids)).map((x) => x.recurrenceParentId)).size;
  const drop = (ids: string[]) => P.kanbanCard.deleteMany({ where: { recurrenceParentId: { in: ids } } });
  const logs = () => P.opsEvent.findMany({ where: { source: { startsWith: "kanban.recurrence" }, OR: [{ tenantId: { in: TENANTS } }, { detail: { contains: T } }, { detail: { contains: TB } }] }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) as Promise<Any[]>;
  const cuts = async () => (await logs()).filter((o) => o.source === "kanban.recurrence.cut");
  /** บอร์ดที่สร้างใบใหม่ไม่ได้จริง: ตำแหน่งของใบสุดท้ายในคอลัมน์แรกเสีย ⇒ คำนวณตำแหน่งถัดไปโยนทุกครั้ง */
  const brokenBoard = async (n: string) => { const b = await mkBoard(n); await mkCard(b, { position: "~เสีย" }); return b; };

  await section("1", "งานประจำ: ไม่มีใบอดตาย ร้านไม่เบียดกัน", async () => {
    const [Ra, Rb] = [await mkBoard("ประจำ a"), await mkBoard("ประจำ b", BB)];
    const dueA = (n: number, o: Any = {}, b = Ra) => mkCard(b, { dueAt: on(-7 * 60 - n), recurrenceRule: "FREQ=DAILY", ...o });

    // งานประจำที่วันนี้ไม่ถึงรอบ 600 ใบของร้าน a + ที่ถึงรอบ 3 ใบของร้าน b
    await P.kanbanCard.createMany({ data: Array.from({ length: 600 }, () => cardData(Ra, A, { dueAt: on(-7), recurrenceRule: weekly("TH"), columnId: Ra.doing })) });
    const idle = ((await P.kanbanCard.findMany({ where: { boardId: Ra.id }, select: { id: true } })) as Any[]).map((c) => c.id as string);
    const b3 = [await mkCard(Rb, { dueAt: on(-7), recurrenceRule: weekly("WE") }, BB), await mkCard(Rb, { dueAt: on(-14), recurrenceRule: weekly("WE") }, BB), await mkCard(Rb, { dueAt: on(-1), recurrenceRule: "FREQ=DAILY" }, BB)];
    const r1 = await sweep(on(0), [...idle, ...b3]);
    chk("NK3R-1.1", "งานประจำที่ยังไม่ถึงรอบ 600 ใบของร้านหนึ่ง ไม่กินที่ของงานที่ถึงรอบของอีกร้าน", r1 === 3 && (await served(b3)) === 3 && (await served(idle)) === 0, [r1, await served(b3)]);
    const r2 = await sweep(on(1), b3);
    chk("NK3R-1.2", "ใบรายสัปดาห์ที่พลาดวันของตัวเอง วันถัดไปไม่ตรงรอบแล้ว (พลาด = หาย ไม่ใช่ช้า) — วันถัดไปได้เฉพาะใบรายวัน", r2 === 1 && (await kidsOf(b3)).filter((x) => x.recurrenceKey.endsWith("2027-01-07")).length === 1, [r2, await kidsOf(b3)]);

    // ใบเดียวล้ม
    const X = await brokenBoard("เสีย"); const good = [await dueA(3), await dueA(1), await dueA(2)]; const [bad] = [await dueA(9, {}, X)]; const bGood = [await mkCard(Rb, { dueAt: on(-2), recurrenceRule: "FREQ=DAILY" }, BB)];
    const r3 = await sweep(on(0), [bad, ...good, ...bGood]);
    chk("NK3R-1.3", "ใบหนึ่งสร้างไม่ได้ (เก่าสุด อยู่หัวแถว) = ใบอื่นของร้านนั้นและร้านอื่นยังได้ครบ ตัวกวาดไม่โยน", r3 === 4 && (await served([...good, ...bGood])) === 4 && (await served([bad])) === 0, [r3, await served(good), await served(bGood)]);
    const l3 = (await logs()).filter((o) => o.level === "ERROR");
    chk("NK3R-1.4", "ใบที่ล้มลงบันทึกหนึ่งบรรทัดของร้านนั้น มีรหัสการ์ดกับชนิด error ไม่มีเนื้อ error", l3.length === 1 && l3[0].tenantId === T && (l3[0].detail ?? "").includes(bad) && !/invalid|order key|เสีย|งาน \d/i.test(`${l3[0].detail}`), l3);
    chk("NK3R-1.5", "ลำดับแน่นอน: กำหนดส่งเก่าสุดก่อน", same((await kidsOf(good)).map((x) => x.recurrenceParentId), [good[0], good[2], good[1]]), [await kidsOf(good), good]);

    // ซ้ำ
    const r4 = await sweep(new Date(on(0).getTime() + 20 * 3_600_000 - 60_000), [...good, ...bGood]); const [p1, p2] = await Promise.all([sweep(on(2), good), sweep(on(2), good)]);
    chk("NK3R-1.6", "กวาดซ้ำวันเดียวกัน = 0 · สองตัวซ้อนกัน = ใบละหนึ่งลูก", r4 === 0 && Number(p1) + Number(p2) === 3 && (await kidsOf(good)).length === 6, [r4, p1, p2, (await kidsOf(good)).length]);

    // เพดานต่อร้าน
    const many: string[] = []; for (let i = 0; i < 7; i++) many.push(await dueA(20 + i)); const two = [await mkCard(Rb, { dueAt: on(-3), recurrenceRule: "FREQ=DAILY" }, BB), await mkCard(Rb, { dueAt: on(-4), recurrenceRule: "FREQ=DAILY" }, BB)];
    const capped = await limited({ perTenant: 3, total: 5 }, () => sweep(on(5), [...many, ...two])); const [nA, nB] = [await served(many), await served(two)];
    chk("NK3R-1.7", "เพดานต่อร้าน 3 รวม 5: ร้านใหญ่ 7 ใบได้ 3 ร้านเล็กได้ครบ 2 · รอบที่ทำไม่ครบลง ERROR พร้อมจำนวนใบและร้าน", capped === 5 && nA === 3 && nB === 2 && (await cuts()).some((o) => o.message.includes("เหลือ 4 ใบใน 1 ร้าน") && o.detail === `${T} 4`), [capped, nA, nB, (await logs()).map((o) => o.message)]);
    const more = [await limited({ perTenant: 3, total: 5 }, () => sweep(on(5), [...many, ...two])), await limited({ perTenant: 3, total: 5 }, () => sweep(on(5), [...many, ...two]))];
    chk("NK3R-1.8", "กวาดซ้ำวันเดียวกันเก็บใบที่เหลือต่อ (ใบที่ทำแล้วไม่กินเพดาน) จนครบ ไม่มีลูกซ้ำ", same(more, [3, 1]) && (await kidsOf([...many, ...two])).length === 9, [more, (await kidsOf([...many, ...two])).length]);
    // ร้านที่เริ่มก่อนหมุนตามวัน ⇒ สามวันติดกันมีทั้งวันที่ร้านใหญ่ได้คิวแรกและวันที่ร้านเล็กได้คิวแรก
    const turns: number[][] = []; for (const d of [6, 7, 8]) { await drop([...many, ...two]); const n = await limited({ total: 4, group: 2 }, () => sweep(on(d), [...many, ...two])); turns.push([Number(n), await served(many), await served(two)]); }
    chk("NK3R-1.9", "ร้านละก้อนวนกัน: เพดานรวมหมดกลางทางแล้วร้านเล็กยังได้ครบ ไม่ว่าร้านไหนได้คิวแรก", turns.every((t) => same(t, [4, 2, 2])), turns);
    const c0 = (await cuts()).length; const none = await limited({ ms: -1, untimed: 0 }, () => sweep(on(9), [...good, ...two])); const c1 = (await cuts()).slice(c0);
    chk("NK3R-1.10", "หมดเวลา = หยุดโดยไม่โยน · ERROR บอกจำนวนใบและร้านครบ รวมร้านที่ยังไม่ได้เปิดดู", none === 0 && c1.length === 1 && c1[0].message.includes("เหลือ 5 ใบใน 2 ร้าน") && c1[0].detail.includes(`${T} 3`) && c1[0].detail.includes(`${TB} 2`), [none, c1]);
    const free = await limited({ ms: -1 }, () => sweep(on(9), good)); const part = await limited({ ms: -1, untimed: 2 }, () => sweep(on(30), good)); const c2 = (await cuts()).slice(c0 + 1);
    chk("NK3R-1.14", "นาฬิกาไม่ตัดงานก่อนสร้างครบจำนวนที่ของเดิมเคยได้ · เกินจำนวนนั้นแล้วหมดเวลา = หยุด ใบที่เหลือลงบันทึก", free === 3 && part === 2 && c2.length === 1 && c2[0].message.includes("เหลือ 1 ใบใน 1 ร้าน"), [free, part, c2]);
    const c3 = (await cuts()).length; const slow = await limited({ ms: -1 }, () => sweep(on(31), [bad, good[0]!])); const c4 = (await cuts()).slice(c3);
    chk("NK3R-1.15", "มีใบล้มแล้วหมดเวลา = หยุดทันที (ฐานค้างไม่ลาก cron ทั้งก้อน) และลงบันทึก", slow === 0 && c4.length === 1 && c4[0].message.includes("เหลือ 1 ใบใน 1 ร้าน"), [slow, c4]);
    const c5 = (await cuts()).length; const all = await limited({ scan: 2 }, () => sweep(on(32), good)); const again = await limited({ scan: 3 }, () => sweep(on(32), good)); const c6 = (await cuts()).slice(c5);
    chk("NK3R-1.16", "อ่านชนเพดานการอ่าน = ERROR พร้อมจำนวนที่ยังไม่ได้อ่าน · ครบพอดีไม่ลง", all === 2 && again === 1 && c6.length === 1 && c6[0].message.includes("อ่านไม่ครบ 1 ใบใน 1 ร้าน"), [all, again, c6]);
    chk("NK3R-1.17", "บันทึกของรอบมีแต่รหัสร้านกับจำนวน ไม่มีชื่อการ์ด/คน", (await cuts()).every((o) => o.level === "ERROR" && /^(\S+ \d+( · )?)+$/.test(o.detail) && !/งาน \d|คน /.test(o.message)), (await cuts()).map((o) => o.detail));

    // อดตายถาวร
    const stuck: string[] = []; for (let i = 0; i < 3; i++) stuck.push(await dueA(200 + i, {}, X)); const ok4: string[] = []; for (let i = 0; i < 4; i++) ok4.push(await dueA(100 + i)); let days = 0;
    await limited({ perTenant: 2 }, async () => { for (; days < 30 && (await served(ok4)) < 4; days++) await sweep(on(10 + days), [...stuck, ...ok4]); });
    chk("NK3R-1.11", "ใบที่ล้มทุกครั้ง 3 ใบ (เก่าสุด · เกินเพดานต่อร้าน 2) ไม่ขวางใบอื่นตลอดไป: ใบดีได้ครบทุกใบภายใน 30 วัน", (await served(ok4)) === 4, [days, await served(ok4)]);
    const wk: string[] = []; for (let i = 0; i < 14; i++) wk.push(await mkCard(Ra, { dueAt: on(-7 * (i + 1)), recurrenceRule: weekly("WE") })); let weeks = 0;
    await limited({ perTenant: 2 }, async () => { for (; weeks < 52 && (await served(wk)) < 14; weeks++) await sweep(on(7 * weeks), wk); });
    console.log(`     (ใบดีครบใน ${days} วัน · รายสัปดาห์ครบใน ${weeks} สัปดาห์)`);
    chk("NK3R-1.12", "รายสัปดาห์ 14 ใบ เพดาน 2 (จำนวนที่ก้าวคงที่ต่อวันจะวนกลับที่เดิมทุกสัปดาห์) ได้ครบทุกใบ", (await served(wk)) === 14, [weeks, await served(wk)]);

    // เลขการ์ดชนกัน: ลูกไม่เกิด ต้องนับเป็นล้ม ไม่ใช่ "มีคนทำแล้ว"
    const N = await mkBoard("เลขชน"); await P.kanbanBoard.update({ where: { id: N.id }, data: { cardNoSeq: 899_999 } }); await mkCard(N, { cardNo: 900_000 }); const cn = await mkCard(N, { dueAt: on(-1), recurrenceRule: "FREQ=DAILY" }); const rn = await sweep(on(0), [cn]);
    chk("NK3R-1.13", "ลูกไม่เกิดเพราะเลขการ์ดชน = มีบันทึกว่าล้ม (เดิมเงียบ)", rn === 0 && (await served([cn])) === 0 && (await logs()).some((o) => o.level === "ERROR" && (o.detail ?? "").includes(cn)), [rn]);
  });

  await section("1b", "งานประจำ: ลองซ้ำ · บอร์ดในคลัง · งานหลังสร้าง · รอบแปลก", async () => {
    const B = await mkBoard("ลองซ้ำ"); const daily = (o: Any = {}, b = B) => mkCard(b, { dueAt: on(-1), recurrenceRule: "FREQ=DAILY", ...o });
    /** ธุรกรรมแรกล้มครั้งเดียว (ใบแรกของรอบ) · `before` = สิ่งที่คนทำระหว่างรอลองซ้ำ */
    const once = async (run: () => Promise<Any>, before?: () => Promise<unknown>) => { const was = P.$transaction; let left = 1; P.$transaction = async (...a: Any[]) => { if (left-- > 0) { await before?.(); throw new Error("สะดุด"); } return was.apply(P, a); }; try { return await run(); } finally { P.$transaction = was; } };
    const n0 = (await logs()).length; const two = [await daily(), await daily()]; const r1 = await once(() => sweep(on(0), two));
    chk("NK3R-1.18", "ฐานสะดุดครั้งเดียว: ลองซ้ำท้ายรอบสำเร็จ ครบทุกใบ ไม่ลงบันทึกว่าล้ม", r1 === 2 && (await served(two)) === 2 && (await logs()).length === n0, [r1, await served(two)]);
    const Z = await mkBoard("พัก"); const shelf = (b: Board, s: string) => P.kanbanBoard.update({ where: { id: b.id }, data: { status: s } }); const cs = [await daily(), await daily({}, Z), await daily(), await daily()];
    const acts: [string, () => Promise<unknown>][] = [["แม่ถูกเก็บ", () => P.kanbanCard.update({ where: { id: cs[0] }, data: { status: "ARCHIVED" } })], ["บอร์ดเข้าคลัง", () => shelf(Z, "ARCHIVED")], ["เลิกทำซ้ำ", () => P.kanbanCard.update({ where: { id: cs[2] }, data: { recurrenceRule: null } })], ["เลื่อนกำหนดไปข้างหน้า", () => P.kanbanCard.update({ where: { id: cs[3] }, data: { dueAt: on(9) } })]];
    const wrong: Any[] = []; for (const [i, [name, act]] of acts.entries()) { const r = await once(() => sweep(on(0), [cs[i]!]), act); if (r !== 0 || (await served([cs[i]!])) !== 0) wrong.push([name, r]); }
    chk("NK3R-1.19", "ระหว่างรอลองซ้ำ แม่ถูกเก็บ/บอร์ดเข้าคลัง/เลิกทำซ้ำ/เลื่อนวัน = ไม่สร้างลูก และไม่นับว่าล้ม", wrong.length === 0 && (await logs()).length === n0, wrong);
    const inZ = [await daily({}, Z)]; const r2 = await sweep(on(0), inZ); await shelf(Z, "ACTIVE"); const r3 = await sweep(on(0), inZ);
    chk("NK3R-1.20", "บอร์ดในคลังไม่สร้างลูก · กู้บอร์ดแล้วสร้าง", r2 === 0 && r3 === 1, [r2, r3]);

    const c = await daily(); for (const n of ["adm", "ed"]) await P.kanbanCardAssignee.create({ data: { cardId: c, userId: uid[n], tenantId: T } }); const slips = () => P.appNotification.count({ where: { tenantId: T } }) as Promise<number>;
    const fail1 = async (o: Any, m: string, run: () => Promise<Any>) => { const was = o[m]; let left = 1; o[m] = (...a: Any[]) => (left-- > 0 ? Promise.reject(new Error(`ลับ${rand}`)) : was.apply(o, a)); try { return await run(); } finally { o[m] = was; } };
    /* K3v: ใบแจ้งออกตอนเช้าจากตัวกวาดรายชั่วโมง ไม่ใช่ตอนเกิด */ const { sweepDueSoonReminders } = (await import("@/lib/modules/kanban/reminders" as string)) as Any; const morning = async (days: number) => sweepDueSoonReminders(new Date(on(days).getTime() + 6 * 3_600_000), { cardIds: ((await P.kanbanCard.findMany({ where: { recurrenceParentId: c }, select: { id: true } })) as Any[]).map((x) => x.id) });
    const s0 = await slips(); const r4 = await fail1(P.kanbanActivity, "count", () => sweep(on(0), [c])); const l4 = (await logs()).slice(n0); const s1 = await slips(); await morning(0); const s1m = await slips(); const r5 = await sweep(on(1), [c]); await morning(1); const s2 = await slips();
    chk("NK3R-1.21", "หาผู้รับไม่ได้หลังการ์ดเกิด: นับว่าเกิด 1 ใบ ไม่สร้างซ้ำ ลงบันทึกชนิด error เท่านั้น · ใบแจ้งตอนเช้ายังครบสองคน (K3v) · รอบปกติแจ้งครบสองคน", r4 === 1 && (await kidsOf([c])).length === 2 && l4.length === 1 && /ส่งเหตุการณ์มอบหมายไม่สำเร็จ/.test(l4[0].message) && / Error$/.test(l4[0].detail) && !JSON.stringify(l4).includes(`ลับ${rand}`) && s1 === s0 && s1m === s0 + 2 && r5 === 1 && s2 === s0 + 4, [r4, r5, s0, s1, s1m, s2, l4]);
    const r6 = await sweep(on(2), [c]); await fail1(P.appNotification, "create", () => morning(2)); chk("NK3R-1.22", "ใบแจ้งของคนหนึ่งเขียนไม่ได้ครั้งแรก: ลองซ้ำแล้วได้ครบสองคน (K3v) · นับว่าเกิด", r6 === 1 && (await slips()) === s2 + 2 && (await logs()).length === n0 + 1, [r6, await slips(), (await logs()).slice(n0)]);

    // รอบแปลก (ยกจากชุดของผู้ตรวจ) — วันที่ควรเกิดเขียนไว้ตรง ๆ
    const d = (s: string) => new Date(`${s}+07:00`);
    const odd: [string, Any, string[]][] = [
      ["ทุก 2 สัปดาห์ จ. ศ.", { dueAt: d("2027-01-21T00:30:00"), recurrenceRule: "FREQ=WEEKLY;BYDAY=MO,FR;INTERVAL=2" }, ["2027-01-22", "2027-02-01", "2027-02-05", "2027-03-01", "2027-04-30"]],
      ["ทุกวันที่ 31", { dueAt: d("2027-01-15T10:00:00"), recurrenceRule: "FREQ=MONTHLY;BYMONTHDAY=31" }, ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]],
      ["ทุก 2 เดือน วันที่ 31", { dueAt: d("2026-12-31T23:00:00"), recurrenceRule: "FREQ=MONTHLY;BYMONTHDAY=31;INTERVAL=2" }, ["2027-02-28", "2027-04-30"]],
      ["รายวันจากห้าทุ่มห้าสิบเก้า", { dueAt: d("2027-04-28T23:59:59"), recurrenceRule: "FREQ=DAILY" }, ["2027-04-29", "2027-04-30"]],
    ];
    const ids: string[] = []; for (const [, o] of odd) ids.push(await mkCard(B, o)); for (const day of ["2027-01-22", "2027-01-25", "2027-01-29", "2027-01-31", "2027-02-01", "2027-02-05", "2027-02-08", "2027-02-27", "2027-02-28", "2027-03-01", "2027-03-31", "2027-04-29", "2027-04-30"]) await sweep(d(`${day}T03:00:00`), ids);
    const kids = (await P.kanbanCard.findMany({ where: { recurrenceParentId: { in: ids } }, select: { recurrenceParentId: true, recurrenceKey: true, dueAt: true } })) as Any[]; const gotDays = ids.map((id) => kids.filter((x) => x.recurrenceParentId === id).map((x) => x.recurrenceKey.slice(-10)).sort());
    chk("NK3R-1.23", "ทุก 2 สัปดาห์ · สิ้นเดือน (เดือนสั้นใช้วันสุดท้าย) · ทุก 2 เดือน · ใกล้เที่ยงคืน: เกิดตรงวันเท่านั้น กำหนดส่งคงเวลาเดิม", same(gotDays, odd.map((x) => x[2])) && kids.every((x) => { const o = odd[ids.indexOf(x.recurrenceParentId)]![1]; return x.dueAt.getTime() === d(`${x.recurrenceKey.slice(-10)}T${new Date(o.dueAt.getTime() + 7 * 3_600_000).toISOString().slice(11, 19)}`).getTime(); }), gotDays);
  });

  // ═══ 2 ประวัติของกฎ ═══
  await section("2", "กฎล้มเพราะระบบ: ไม่มี error ดิบในประวัติและคำตอบของปุ่ม", async () => {
    const B = await mkBoard("กฎ", A, { adm: "ADMIN", ed: "EDITOR" }); const lab = { type: "add_label", params: { labelId: B.label } };
    const rule = async (actions: Any[], o: Any = {}) => (await P.automationRule.create({ data: { ...A, boardId: B.id, name: `กฎ ${rand}`, kind: "CARD_BUTTON", event: "", conditions: [], actions, actionType: "NOTIFY", actionConfig: {}, enabled: true, ...o } })).id as string;
    const runOf = (id: string) => P.automationRun.findFirst({ where: { ruleId: id }, orderBy: { createdAt: "desc" } }) as Promise<Any>;
    const labelled = (c: string) => P.kanbanCardLabel.count({ where: { cardId: c } }) as Promise<number>;
    const ops = () => P.opsEvent.findMany({ where: { tenantId: T, source: "kanban.automation" } }) as Promise<Any[]>;
    const SECRET = `สมชาย ลับ${rand}`;
    const clean = (s: string | null | undefined) => !!s && !s.includes(`ลับ${rand}`) && !/prisma|invalid|KanbanC|order key|fetch|TypeError|P2002|hook-k3r/i.test(s);
    /** รูปที่แอปอ่าน (`wire.ts` FAIL_DETAIL + safeReason) */
    const head = (d: string) => /^(?:due:\d{4}-\d{2}-\d{2} · )?การกระทำที่ (\d+) \(([^)]*)\): ([\s\S]*)$/.exec(d);
    const appShows = (d: string) => { const x = head(d)?.[3] ?? ""; return x.length <= 140 && /^[฀-๿0-9 ()/·—–\-,.%“”‘’"'!?:]+$/.test(x) && !/\d[.:]\d|:\d|\.\d/.test(x); };
    /** คำสั่งของฐานล้มเมื่อเปิดสวิตช์ */
    const boom = (e: () => unknown) => async <R,>(run: () => Promise<R>): Promise<R> => { const was = P.$transaction; let left = 1; P.$transaction = (...a: Any[]) => (left-- > 0 ? Promise.reject(e()) : was.apply(P, a)); try { return await run(); } finally { P.$transaction = was; } };
    const plain = async <R,>(run: () => Promise<R>) => run();
    const bad = (await P.kanbanColumn.create({ data: { ...A, boardId: B.id, name: "เสีย", position: "a5" } })).id as string; await mkCard(B, { columnId: bad, position: "~เสีย" });
    const say = { type: "comment", params: { text: "ทดสอบ" } }; const web = { type: "webhook", params: { url: "https://hook-k3r.invalid/x?token=abc" } };
    const known = () => new Prisma.PrismaClientKnownRequestError(`${SECRET} ซ้ำใน KanbanCard.title`, { code: "P2002", clientVersion: "qc" });
    const cases: [string, Any, <R>(run: () => Promise<R>) => Promise<R>][] = [
      ["ตำแหน่งในฐานเสีย (error จริงของไลบรารี)", { type: "move_column", params: { columnId: bad } }, plain],
      ["Prisma ที่ข้อความขึ้นต้นด้วยไทย", say, boom(known)],
      ["TypeError ที่มีไทย", say, boom(() => new TypeError(`${SECRET} is not a function`))],
      ["Error เปล่าจากไลบรารีที่มีไทยปน", say, boom(() => new Error(`Invalid value ${SECRET}`))],
      ["Error เปล่าขึ้นต้นไทยแต่หลายบรรทัด", say, boom(() => new Error(`ค่า ${SECRET}\nInvalid`))],
      ["โยนของที่ไม่ใช่ Error", say, boom(() => `${SECRET}`)],
      ["เว็บฮุคต่อไม่ได้", web, plain],
    ];
    hook = async () => { throw new TypeError(`fetch failed ${SECRET} hook-k3r.invalid`); };
    const wrong: Any[] = []; const seen: string[] = [];
    for (const [name, act, during] of cases) for (const n of ["adm", "คีย์"]) {
      const c = await mkCard(B); const id = await rule([lab, act]);
      // ป้าย (ขั้น 1) ใช้ธุรกรรมของตัวเอง ⇒ ให้ล้มเฉพาะกฎที่เริ่มด้วยขั้นนั้น
      const alone = await rule([act]); const r1 = await during(() => go(n)("POST", `/automation/buttons/${alone}/run`, { cardId: c }));
      const r2 = during === plain ? await go(n)("POST", `/automation/buttons/${id}/run`, { cardId: c }) : null; const [d1, d2] = [(await runOf(alone))?.detail, (await runOf(id))?.detail];
      seen.push(d1);
      if (r1.status !== 422 || !clean(r1.text) || !clean(d1) || head(d1)?.[1] !== "1" || !appShows(d1) || (act !== web && !r1.msg?.endsWith(head(d1)![3]!)) || (r2 && (r2.status !== 422 || !clean(r2.text) || !clean(d2) || head(d2)?.[1] !== "2" || (await labelled(c)) !== 1))) wrong.push({ name, n, r1: [r1.status, r1.msg], d1, r2: r2 && [r2.status, r2.msg], d2 });
    }
    chk("NK3R-2.1", `ระบบขัดข้องตอนลงมือ (${cases.length} แบบ × แอป/คีย์): ผู้กดได้ 422 พร้อมเลขขั้น ประวัติมีเลขขั้น ทั้งสองไม่มีเนื้อ error · รูปที่แอปอ่านได้ · ขั้นก่อนหน้าคงไว้`, wrong.length === 0, wrong);
    console.log(`     ${[...new Set(seen)].join("\n     ")}`);
    const hist = await go("adm")("GET", `/boards/${B.id}/automation/runs`); chk("NK3R-2.2", "คำสั่งอ่านประวัติ (แอป): ทุกแถวล้ม ไม่มีเนื้อ error", hist.status === 200 && hist.data.items.length > 10 && hist.data.items.every((x: Any) => x.status === "FAILED" && clean(x.detail)), hist.data?.items?.map((x: Any) => x.detail));
    const o = await ops(); chk("NK3R-2.3", "บันทึกของระบบมีรหัสกฎ เลขขั้น และชนิด error ไม่มีเนื้อ", o.length >= cases.length * 2 && o.every((x) => /rule \S+ · step \d/.test(x.detail ?? "") && !/ลับ|Invalid value|order key|fetch failed/.test(`${x.message} ${x.detail}`)) && o.some((x) => x.detail.includes("PrismaClientKnownRequestError [P2002]")) && o.some((x) => x.detail.includes("TypeError")), o.map((x) => x.detail));

    // เหตุที่ถูกต้องต้องยังอยู่
    const full = (await P.kanbanColumn.create({ data: { ...A, boardId: B.id, name: "เต็ม", position: "a6", wipLimit: 1 } })).id as string; await mkCard(B, { columnId: full });
    const gone = await P.kanbanLabel.create({ data: { ...A, boardId: B.id, name: "จะลบ", color: "RED", sortOrder: 5 } }); await P.kanbanLabel.delete({ where: { id: gone.id } });
    const legit: [Any, RegExp][] = [[{ type: "move_column", params: { columnId: full } }, /^คอลัมน์เต็ม \(1\/1\) — ปิดงานที่ค้างก่อน$/], [{ type: "move_column", params: { columnId: NONE } }, /^ไม่พบคอลัมน์ปลายทาง$/], [{ type: "add_label", params: { labelId: gone.id } }, /^ไม่พบป้ายกำกับที่เลือกบางใบในบอร์ดนี้$/], [{ type: "assign", params: { userId: NONE } }, /^มอบหมายได้เฉพาะพนักงานในร้านนี้/], [{ type: "create_card", params: { boardId: B.id, columnId: NONE, title: "ก" } }, /^ไม่พบคอลัมน์ปลายทาง — แก้กฎ/]];
    const lost: Any[] = []; for (const [act, re] of legit) { const c = await mkCard(B); const id = await rule([act]); const r = await go("adm")("POST", `/automation/buttons/${id}/run`, { cardId: c }); const why = head((await runOf(id)).detail)?.[3] ?? ""; if (r.status !== 422 || !re.test(why) || r.msg !== `ปุ่มทำงานไม่สำเร็จที่การกระทำที่ 1 — ${why}`) lost.push([act.type, r.status, r.msg, why]); }
    chk("NK3R-2.4", "เหตุที่เป็นข้อความของเรา (คอลัมน์เต็ม · ปลายทางหาย · ป้ายหาย · คนไม่อยู่ในร้าน) ยังถึงผู้กดและประวัติครบทุกตัวอักษร", lost.length === 0, lost);
    hook = async () => new Response("x", { status: 500 }); const c5 = await mkCard(B); const w5 = await rule([web]); const r5 = await go("adm")("POST", `/automation/buttons/${w5}/run`, { cardId: c5 }); const pv = await rule([{ type: "webhook", params: { url: "http://127.0.0.1/x" } }]); await go("adm")("POST", `/automation/buttons/${pv}/run`, { cardId: c5 });
    const [d5, dp] = [(await runOf(w5)).detail, (await runOf(pv)).detail]; chk("NK3R-2.5", "เว็บฮุค: รหัสที่ปลายทางตอบยังอยู่ในประวัติ · ผู้กดไม่ได้เหตุของเว็บฮุคเหมือนเดิม", d5.endsWith("): ปลายทางตอบรหัส 500") && !r5.msg!.includes("500") && clean(dp), [d5, r5.msg, dp]);

    // เขียนประวัติไม่ได้: ผู้กดต้องได้เหตุของการกดครั้งนี้ ไม่ใช่แถวเก่าของกฎ
    const c6 = await mkCard(B); const id6 = await rule([{ type: "move_column", params: { columnId: full } }]); await P.automationRun.create({ data: { tenantId: T, ruleId: id6, boardId: B.id, status: "FAILED", detail: `การกระทำที่ 1 (ย้ายไปคอลัมน์): ของเก่า ${SECRET}` } });
    const was = P.automationRun.create; P.automationRun.create = () => Promise.reject(new Error("ล้ม")); let r6: Res; try { r6 = await go("adm")("POST", `/automation/buttons/${id6}/run`, { cardId: c6 }); } finally { P.automationRun.create = was; }
    chk("NK3R-2.6", "เขียนประวัติไม่ได้ = ผู้กดยังได้เหตุของครั้งนี้ ไม่ใช่ข้อความของรอบก่อน", r6.status === 422 && /คอลัมน์เต็ม/.test(r6.msg ?? "") && clean(r6.text), [r6.status, r6.msg]);
    const ev = await rule([{ type: "move_column", params: { columnId: bad } }], { kind: "RULE", event: "kanban.card.created" }); const n7 = await au.runForKanbanEvent({ tenantId: T, type: "kanban.card.created", payload: { boardId: B.id, cardId: c6 } }); const d7 = (await runOf(ev))?.detail;
    chk("NK3R-2.7", "กฎที่ทำเองจากเหตุการณ์: ประวัติเป็นข้อความกลางเหมือนกัน", n7 === 1 && clean(d7) && head(d7)?.[1] === "1", [n7, d7]);
  });

  // ═══ 3 ปลายทางที่มองไม่เห็น ═══
  await section("3", "ย้ายไปคอลัมน์ของบอร์ดที่มองไม่เห็น = ไม่พบ", async () => {
    const B = await mkBoard("ต้นทาง", A, { ed: "EDITOR", adm: "ADMIN" }); const S = await mkBoard("เห็นได้", A, { ed: "VIEWER" }); const H = await mkBoard("ลับ", A, { adm: "ADMIN" }, "PRIVATE"); const c = await mkCard(B);
    await P.kanbanCard.updateMany({ where: { id: c }, data: { columnId: B.doing } });
    const mv = (n: string, to: string) => go(n)("POST", `/cards/${c}/move`, { toColumnId: to }); const all = (n: string, to: string) => go(n)("POST", `/columns/${B.doing}/move-all`, { toColumnId: to }); const s = (r: Res) => JSON.stringify([r.status, JSON.parse(r.text).error && { ...JSON.parse(r.text).error, request_id: 0, requestId: 0 }]);
    const [h, x, v, a] = [await mv("ed", H.todo), await mv("ed", NONE), await mv("ed", S.todo), await mv("adm", H.todo)];
    chk("NK3R-3.1", "cards.move: บอร์ดลับ = 404 คำตอบเดียวกับคอลัมน์ที่ไม่มีจริงทั้งก้อน · บอร์ดที่มองเห็น = 409 เหมือนเดิม (คนเห็นบอร์ดลับก็ 409)", h.status === 404 && s(h) === s(x) && v.status === 409 && a.status === 409, [s(h), s(x), s(v), s(a)]);
    const [ha, xa, va] = [await all("ed", H.todo), await all("ed", NONE), await all("ed", S.todo)];
    chk("NK3R-3.2", "columns.move-all: บอร์ดลับ = คำตอบเดียวกับคอลัมน์ที่ไม่มีจริง · บอร์ดที่มองเห็นบอกว่าข้ามบอร์ดไม่ได้เหมือนเดิม", s(ha) === s(xa) && s(va) !== s(xa) && /ข้ามบอร์ด/.test(va.msg ?? ""), [s(ha), s(xa), s(va)]);
    const okMove = await mv("ed", B.todo); await P.kanbanCard.update({ where: { id: c }, data: { status: "ARCHIVED" } }); const arch = await mv("ed", H.todo); await P.kanbanCard.update({ where: { id: c }, data: { status: "ACTIVE", columnId: B.doing } });
    chk("NK3R-3.3", "ย้ายในบอร์ดเดิมได้ปกติ · ไม่มีคำสั่งใดข้างบนย้ายการ์ดจริง", okMove.status === 200 && okMove.data.columnId === B.todo && arch.status === 409, [okMove.status, arch.status]);
  });
} catch (e) {
  chk("NK3R-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3r")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const x of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  if (TENANTS.length > 0) {
    for (const id of TENANTS) await del(() => P.opsEvent.deleteMany({ where: { source: { startsWith: "kanban.recurrence" }, detail: { contains: id } } }));
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK3R-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3r =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
