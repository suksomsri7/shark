// QC — บอร์ดงาน ใบ K3t: แก้ตามผู้ตรวจของ K3s/K3r — ร้านเปิดสายยังได้ใบเตือน · ค่าช่องไม่ออกทางผู้ช่วย · เพดานเวลาแข็งของตัวกวาด · ร้านที่สะดุดได้ลองอีกครั้ง · บอร์ดที่ไม่มีคอลัมน์ไม่ข้ามเงียบ
// บันทึก: ledger/native-plan/kanban-briefs/K3t-notes.md · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3s
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3T-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3t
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
  if (u.startsWith("https://hook-k3t.invalid/")) return hook();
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
/** `K3T_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3T_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3T-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3t")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3t-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3T-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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

  // ═══ 1 เวลาเตือนของใบงานซ้ำ ═══
  await section("1", "ร้านเปิดสาย: ใบเตือนของงานซ้ำไม่หาย · ใบที่คนแก้เวลา = การ์ดธรรมดา", async () => {
    type Shop = { name: string; at: typeof A; b: Board };
    const shop = async (name: string, s: string, open: string | null, quiet: Any = undefined, tz = "Asia/Bangkok"): Promise<Shop> => {
      const t = await mkTenant(s); const at = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บอร์ดงาน ${s} ${rand}`)).id as string };
      await P.membership.create({ data: { userId: uid.owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
      if (open) { const chat = (await createSystem(t, "CHAT", `แชท ${rand}`)).id as string; const businessHours = { tz, note: null, holidays: [], days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, open, close: "23:59" })) }; await P.chatSetting.upsert({ where: { systemId: chat }, create: { tenantId: t, systemId: chat, businessHours }, update: { businessHours } }); }
      if (quiet) await P.settingValue.create({ data: { tenantId: t, key: "messaging.quietHours", scope: "TENANT", scopeId: t, value: quiet } });
      return { name, at, b: await mkBoard(name, at) };
    };
    const plain = await shop("ไม่ตั้งค่า", "p", null), cafe = await shop("เปิด 11:00", "cafe", "11:00"), bar = await shop("เปิด 17:00", "bar", "17:00"), half = await shop("เปิด 09:30", "half", "09:30");
    const q7 = await shop("เปิด 11:00 เงียบถึง 07:00", "q7", "11:00", { start: "22:00", end: "07:00" }), q9 = await shop("เงียบถึง 09:00", "q9", null, { start: "22:00", end: "09:00" }), tokyo = await shop("โตเกียว เปิด 09:00", "tokyo", "09:00", undefined, "Asia/Tokyo");
    /** [ร้าน, กำหนดส่ง, เตือนก่อน (นาที), เวลาที่ต้องได้ใบ, ใบงานซ้ำไหม] */
    const rows: [Shop, string, number, string | null, boolean][] = [
      [cafe, "10:00", 1440, "08:00", true], [bar, "16:00", 1440, "08:00", true], [half, "09:00", 1440, "08:00", true], [cafe, "08:00", 2880, "08:00", true],
      [cafe, "07:30", 1440, null, true], [bar, "05:00", 1440, null, true], [cafe, "11:00", 1440, "11:00", true], [cafe, "18:00", 1440, "11:00", true], [bar, "17:30", 2880, "17:00", true],
      [q7, "10:00", 1440, "07:00", true], [q7, "07:00", 1440, "07:00", true], [q7, "06:30", 1440, null, true], [q7, "12:00", 1440, "11:00", true],
      [q9, "08:30", 1440, "08:00", true], [q9, "17:00", 1440, "09:00", true], [tokyo, "06:30", 1440, "06:00", true], [tokyo, "05:30", 1440, null, true], [tokyo, "17:00", 1440, "07:00", true],
      [plain, "07:59", 1440, null, true], [plain, "17:00", 1440, "08:00", true], [cafe, "10:00", 60, "09:00", true], [cafe, "10:00", 1440, "04:00", false],
    ];
    const born = async (sh: Shop, due: string, before: number, repeat = true) => {
      if (!repeat) { const id = await mkCard(sh.b, { dueAt: D(`${TODAY}T${due}:00`), reminderMinutesBefore: before, createdAt: BORN }, sh.at); await own(sh.at, id); return id; }
      const p = await mkCard(sh.b, { dueAt: D(`2027-01-05T${due}:00`), reminderMinutesBefore: before, recurrenceRule: "FREQ=DAILY" }, sh.at); await own(sh.at, p); await rec.sweepRecurringCards(BORN, { parentIds: [p] });
      return ((await P.kanbanCard.findFirst({ where: { recurrenceParentId: p } })) as Any).id as string;
    };
    const ids: string[] = []; for (const [sh, due, before, , repeat] of rows) ids.push(await born(sh, due, before, repeat));
    // คนแก้ใบซ้ำหลังเกิด · [ชื่อ, ชั่วโมงที่แก้ (หลังตัวกวาดของชั่วโมงนั้น), สิ่งที่แก้, ใบที่ต้องได้]
    const at = (t: string) => D(`${TODAY}T${t}:00`);
    const edits: [string, number, Any[], string[]][] = [
      ["06 น. เลื่อน 17:00 → 07:30", 6, [{ dueAt: at("07:30") }], ["07:00"]],
      ["05 น. เลื่อน 17:00 → 16:00", 5, [{ dueAt: at("16:00") }], ["06:00"]],
      ["06 น. เปลี่ยนเตือน 1 วัน → 2 วัน", 6, [{ reminderMinutesBefore: 2880 }], ["07:00"]],
      ["06 น. เปลี่ยนเตือน 1 วัน → 1 ชม.", 6, [{ reminderMinutesBefore: 60 }], ["16:00"]],
      ["10 น. เลื่อน 17:00 → 20:00 (เตือนไปแล้ว)", 10, [{ dueAt: at("20:00") }], ["08:00", "11:00"]],
      ["06 น. กดบันทึกค่าเดิม", 6, [{ dueAt: at("17:00"), reminderMinutesBefore: 1440 }], ["08:00"]],
      ["06 น. เลื่อนไปแล้วเลื่อนกลับ", 6, [{ dueAt: at("16:00") }, { dueAt: at("17:00") }], ["08:00"]],
      ["06 น. แก้แค่ชื่อ", 6, [{ title: `ชื่อใหม่ ${rand}` }], ["08:00"]],
      ["05 น. กฎอัตโนมัติเลื่อน 17:00 → 16:00 แล้วคนแก้ชื่อ", 5, [{ dueAt: at("16:00"), rule: true }, { title: `ชื่อใหม่ ${rand}` }], ["08:00"]],
    ];
    const eIds: string[] = []; for (let i = 0; i < edits.length; i++) eIds.push(await born(plain, "17:00", 1440));
    // ใบที่เกิดก่อนรุ่นนี้ (ไม่มีค่าตอนเกิดในประวัติ) = ทางเดิมของใบซ้ำ ไม่ล้ม
    const old = await born(plain, "17:00", 1440); const row = (await P.kanbanActivity.findFirst({ where: { cardId: old, type: "CARD_CREATED" } })) as Any; const { dueAt: _d, reminderMinutesBefore: _r, ...rest } = row.data; await P.kanbanActivity.update({ where: { id: row.id }, data: { data: rest } });
    const cardIds = [...ids, ...eIds, old]; const seen = new Map<string, string[]>(); const known = new Set<string>();
    let odd = 0;
    for (let h = 4; h <= 33; h++) {
      const now = new Date(D(`${TODAY}T00:00:00`).getTime() + h * HOUR + 1500);
      await Promise.all([rem.sweepDueSoonReminders(now, { cardIds }), rem.sweepDueSoonReminders(now, { cardIds })]); // cron ซ้อนทุกชั่วโมง
      for (const x of (await P.appNotification.findMany({ where: { tenantId: { in: TENANTS }, title: "ใกล้ถึงกำหนดส่ง" }, select: { id: true, body: true } })) as Any[]) if (!known.has(x.id)) { known.add(x.id); const c = /card=(\w+)/.exec(x.body)?.[1] ?? "?"; if (!cardIds.includes(c)) odd++; seen.set(c, [...(seen.get(c) ?? []), `${String(h % 24).padStart(2, "0")}:00`]); }
      for (const [i, [, hour, patches]] of edits.entries()) if (h === hour) for (const { rule: byRule, ...p } of patches) await cards.updateCardFields({ ...plain.at, actorUserId: byRule ? null : uid.owner, ...(byRule ? { actor: { userId: "", role: "OWNER", unitAccess: ["*"], permissions: {}, apiRole: "ADMIN" } } : {}) }, eIds[i], p);
    }
    const got = (id: string) => seen.get(id) ?? [];
    console.log(rows.map(([sh, due, before, , repeat], i) => `      ${repeat ? "ซ้ำ" : "ธรรมดา"} · ${sh.name} · ส่ง ${due} เตือน ${before} → ${got(ids[i]!).join(",") || "ไม่มี"}`).join("\n"));
    console.log(edits.map(([n], i) => `      ${n} → ${got(eIds[i]!).join(",") || "ไม่มี"}`).join("\n"));
    const wrong = rows.flatMap(([sh, due, before, want, repeat], i) => (same(got(ids[i]!), want ? [want] : []) ? [] : [`${sh.name} ${repeat ? "ซ้ำ" : "ธรรมดา"} ส่ง ${due} เตือน ${before} → ${got(ids[i]!).join(",") || "ไม่มี"} (ควร ${want ?? "ไม่มี"})`]));
    chk("NK3T-1.1", "เวลาเปิดเลยกำหนดส่งแล้ว: ถอยไปสิ้นสุดช่วงเงียบ แล้ว 08:00 · เลยทุกตัว = ไม่มีใบ · เวลาเปิดยังทัน = เวลาเปิดเหมือนเดิม · ใบเดียวแม้ cron ซ้อน", wrong.length === 0 && odd === 0, [wrong, odd]);
    const bad = edits.flatMap(([n, , , want], i) => (same(got(eIds[i]!), want) ? [] : [`${n} → ${got(eIds[i]!).join(",") || "ไม่มี"} (ควร ${want.join(",")})`]));
    chk("NK3T-1.2", "คนแก้กำหนดส่ง/เตือนของใบซ้ำในวันเกิด = ออกรอบถัดไปแบบการ์ดธรรมดา · บันทึกค่าเดิม/เลื่อนกลับ/แก้ชื่อ/กฎเลื่อนเอง = ยังรอเช้า", bad.length === 0, bad);
    chk("NK3T-1.3", "ใบซ้ำที่เกิดก่อนมีค่าตอนเกิดในประวัติ = รอเช้าเหมือนเดิม", same(got(old), ["08:00"]), got(old));
    const none = ids.filter((_, i) => rows[i]![3] === null); const od = await rem.sweepOverdue(D("2027-01-07T03:00:00"), { cardIds: none });
    chk("NK3T-1.4", "ใบที่ไม่มีใบใกล้ถึงกำหนด: ทางเลยกำหนดยังออกวันถัดไป", od === none.length, [od, none.length]);
  });

  // ═══ 2 ค่าช่องทางผู้ช่วย ═══
  await section("2", "ค่าช่องข้อมูลไม่ออกทางผู้ช่วย/MCP", async () => {
    const B = await mkBoard("ลูกค้า", A, { adm: "ADMIN", ed: "EDITOR" });
    const f = await P.kanbanCustomField.create({ data: { tenantId: T, boardId: B.id, name: `ลูกค้า ${rand}`, type: "TEXT", options: {}, showOnCard: true, sortOrder: 0 } });
    const c = await mkCard(B), hr = await mkCard(B, { title: `ลาป่วย ${rand}`, sourceKey: `hrleave:${rand}` }), kid = await mkCard(B, { sourceType: "AUTOMATION", recurrenceParentId: hr, recurrenceKey: `kanban.recur.${hr}.2027-01-06` }), m = await mkCard(B, { mirrorOfId: hr }), m2 = await mkCard(B, { mirrorOfId: c });
    const viewers: [string, Any][] = [["ไม่รู้คน", null], ...(await Promise.all(["owner", "ed"].map(async (n) => [n, { userId: uid[n], membership: await P.membership.findFirst({ where: { userId: uid[n], tenantId: T } }) }] as [string, Any])))];
    const ask = async () => { const out: Record<string, string> = {}; for (const [n, viewer] of viewers) { const r = await runKanbanTool(T, "kanban_get_board", { boardId: B.id }, { systemId: SYS, viewer }); out[n] = `${r.mode} ${JSON.stringify(r)}`; } return out; };
    const before = await ask();
    const V = { [c]: `คุณสมศรี ${rand}`, [hr]: `ป่วยหนัก ${rand}`, [kid]: `ลูกป่วย ${rand}`, [m]: `สะท้อน ${rand}`, [m2]: `สะท้อนสอง ${rand}` };
    for (const [cardId, valueText] of Object.entries(V)) await P.kanbanCustomFieldValue.create({ data: { tenantId: T, cardId, fieldId: f.id, valueText } });
    const after = await ask();
    chk("NK3T-2.1", "`kanban_get_board` (ผู้ช่วยไม่มีคน/มีคน): ก่อนและหลังใส่ค่าช่อง คำตอบเหมือนกันทุกตัวอักษร และไม่มี `fieldsOnCard`", Object.values(before).every((x) => x.includes(c)) && same(before, after) && !JSON.stringify(after).includes("fieldsOnCard"), [Object.keys(after).map((k) => [k, before[k] === after[k], after[k]!.slice(0, 80), after[k]!.includes("fieldsOnCard")])]);
    const leak = Object.entries(V).filter(([id]) => id !== c && id !== m2).filter(([, v]) => JSON.stringify(after).includes(v)).map(([, v]) => v);
    chk("NK3T-2.2", "การ์ดงานบุคคล ใบที่เกิดจากมัน และใบสะท้อน: ค่าช่องไม่หลุดทางเครื่องมือ", leak.length === 0 && Object.values(after).every((x) => x.includes(hr)), leak);
    const all = (r: Res) => (r.data?.columns ?? []).flatMap((x: Any) => x.cards) as Any[];
    const [app, key] = [all(await go("ed")("GET", `/boards/${B.id}`)), all(await go("คีย์")("GET", `/boards/${B.id}`))]; const of = (l: Any[], id: string) => l.find((x) => x.id === id)?.fieldsOnCard;
    chk("NK3T-2.3", "จอแอปและคีย์ REST ได้ `fieldsOnCard` ตามเดิม (รวมการ์ดงานบุคคลที่คนเปิดได้ · ใบสะท้อน = ว่าง)", [app, key].every((l) => same(of(l, c), [{ name: `ลูกค้า ${rand}`, display: V[c] }]) && same(of(l, hr), [{ name: `ลูกค้า ${rand}`, display: V[hr] }]) && Array.isArray(of(l, m))), [of(app, c), of(key, c), of(app, hr), of(app, m)]);
  });

  // ═══ 3 กฎตั้งเวลา/กฎวันครบกำหนด ═══
  let n = 0;
  const rule = (b: Board, at: typeof A, kind: string, o: Any = {}) => { n++; return { ...at, boardId: b.id, name: `กฎ ${n} ${rand}`, kind, event: "", conditions: [], actions: [{ type: kind === "SCHEDULED" ? "create_card" : "add_label", params: kind === "SCHEDULED" ? { boardId: b.id, title: `จากกฎ ${n} ${rand}` } : { labelId: b.label } }], actionType: "NOTIFY", actionConfig: {}, enabled: true, createdAt: new Date(Date.parse("2026-01-01T00:00:00Z") + n * 1000), ...(kind === "SCHEDULED" ? { scheduleCron: "0 8 * * *" } : { dueOffsetDays: 0 }), ...o }; };
  const mkRules = async (rows: Any[]) => { await P.automationRule.createMany({ data: rows }); return ((await P.automationRule.findMany({ where: { name: { in: rows.map((r) => r.name) } }, orderBy: { createdAt: "asc" }, select: { id: true } })) as Any[]).map((r) => r.id as string); };
  const runs = (ids: string[]) => P.automationRun.count({ where: { ruleId: { in: ids } } }) as Promise<number>;
  const WED8 = D(`${TODAY}T08:10:00`);
  const sch = (ruleIds: string[], now = WED8) => safe(() => au.sweepScheduledRules(now, { ruleIds })); const dd = (ruleIds: string[], now = D(`${TODAY}T03:00:00`)) => safe(() => au.sweepDueDateRules(now, { ruleIds }));
  await section("3", "ตัวกวาดกฎ: เพดานเวลาแข็ง · ร้านที่สะดุดได้ลองอีกครั้ง", async () => {
    const Q = await mkBoard("ช้า"); for (let i = 0; i < 12; i++) await mkCard(Q, { dueAt: D(`${TODAY}T10:00:00`) });
    const hookAct = [{ type: "webhook", params: { url: "https://hook-k3t.invalid/x" } }];
    const [slow] = await mkRules([rule(Q, A, "DUE_DATE", { actions: hookAct })]) as [string];
    hook = async () => { await new Promise((r) => setTimeout(r, 150)); return new Response("{}", { status: 200 }); };
    let r1: Any; const l1 = await news("kanban.automation.cut", async () => { r1 = await limited(AL, { hard: 700 }, () => dd([slow])); }); const n1 = await runs([slow]);
    chk("NK3T-3.1", "เว็บฮุคช้าแต่ไม่ล้ม ยังไม่ครบจำนวนที่นาฬิกาเดิมเริ่มมีผล: ชนเพดานแข็งแล้วหยุดกลางกฎ ลง ERROR พร้อมจำนวนกฎที่เหลือ", r1 === 1 && n1 >= 1 && n1 < 12 && l1.length === 1 && l1[0].level === "ERROR" && l1[0].message.includes("เหลือ 1 กฎใน 1 ร้าน") && l1[0].detail.includes(T), [r1, n1, l1]);
    const r2 = await dd([slow]); chk("NK3T-3.2", "กวาดซ้ำวันเดียวกัน: ทำใบที่เหลือจนครบ ใบละครั้ง", r2 === 1 && (await runs([slow])) === 12, [r2, await runs([slow])]);
    const S5 = await mkRules(Array.from({ length: 5 }, () => rule(Q, A, "SCHEDULED"))); let r3: Any; const l3 = await news("kanban.automation.cut", async () => { r3 = await limited(AL, { hard: 0 }, () => sch(S5)); });
    chk("NK3T-3.3", "กฎตั้งเวลาก็หยุดที่เพดานแข็ง · นับกฎของร้านที่ยังไม่ได้เปิดดูด้วย", r3 === 0 && l3.length === 1 && l3[0].message.includes("เหลือ 5 กฎใน 1 ร้าน"), [r3, l3]);
    let r4: Any; const l4 = await news("kanban.automation.cut", async () => { r4 = await limited(AL, { hard: 0, count: 0 }, () => sch(S5)); });
    chk("NK3T-3.4", "การนับหลังหมดเวลามีเพดานของตัวเอง: นับไม่ทัน = ยังลง ERROR และบอกว่ามีกี่ร้านที่ไม่ได้นับ", r4 === 0 && l4.length === 1 && l4[0].level === "ERROR" && /1 ร้านที่ยังไม่ได้นับ/.test(l4[0].message), [r4, l4]);
    const [bad] = await mkRules([rule(await mkBoard("ล้ม"), A, "SCHEDULED")]) as [string]; let r5: Any; const badBoard = ((await P.automationRule.findUnique({ where: { id: bad } })) as Any).boardId;
    const reads: number[] = []; const l5 = await news("kanban.automation.sweep", async () => { const was = P.kanbanBoard.findFirst; P.kanbanBoard.findFirst = async (a: Any) => { if (a?.where?.id === badBoard && a?.select?.systemId) { reads.push(1); await new Promise((r) => setTimeout(r, 400)); throw new TypeError(`ลับ${rand}`); } return was.call(P.kanbanBoard, a); }; try { r5 = await limited(AL, { hard: 300 }, () => sch([bad])); } finally { P.kanbanBoard.findFirst = was; } });
    chk("NK3T-3.5", "กฎที่ล้มแล้วหมดเวลาแข็ง = ไม่ลองซ้ำ ลงบันทึกว่าหมดเวลา", r5 === 0 && reads.length === 1 && l5.length === 1 && l5[0].detail.includes("หมดเวลา") && !l5[0].detail.includes("ลับ"), [r5, reads.length, l5]);
    const rem2 = (await import("@/lib/modules/kanban/reminders" as string)) as Any;
    chk("NK3T-3.6", "ค่าจริง: เพดานแข็งสองตัวเท่ากัน และรวมรอบเตือนเลยกำหนดแล้วเหลือให้งานอื่นของ cron (300 วินาที) อย่างน้อยหนึ่งนาที", AL.hard! >= AL.ms! && AL.hard === RL.hard && RL.hard! >= RL.ms! && RL.hard! + AL.hard! + rem2.SWEEP_LIMITS.ms <= 240_000, [AL, RL, rem2.SWEEP_LIMITS]);

    // ร้านหนึ่งอ่านกฎสดไม่ได้ · ก้อนละ 5 กฎ
    const [Ba, Bb] = [await mkBoard("ก้อน a"), await mkBoard("ก้อน b", BB)]; const fresh = async () => [await mkRules(Array.from({ length: 12 }, () => rule(Ba, A, "SCHEDULED"))), await mkRules(Array.from({ length: 2 }, () => rule(Bb, BB, "SCHEDULED")))] as [string[], string[]];
    /** อ่านสดของก้อนที่สองของร้าน a (กฎที่ 6) */
    const second = (ids: string[]) => (a: Any) => Array.isArray(a?.where?.AND) && (a.where.AND[1]?.id?.in ?? []).includes(ids[5]);
    const [a1, b1] = await fresh(); let r6: Any; const l6 = await news("kanban.automation", async () => { r6 = await limited(AL, { group: 5 }, () => failing(P.automationRule, "findMany", once(second(a1)), () => sch([...a1, ...b1]))); });
    chk("NK3T-3.7", "อ่านกฎสดสะดุดครั้งเดียว: ร้านกลับเข้าคิว ทำครบทุกกฎ กฎละครั้ง ไม่ลงบันทึกว่าล้ม", r6 === 14 && (await runs(a1)) === 12 && (await runs(b1)) === 2 && l6.length === 0, [r6, await runs(a1), await runs(b1), l6]);
    const [a2, b2] = await fresh(); let r7: Any; const l7 = await news("kanban.automation", async () => { r7 = await limited(AL, { group: 5 }, () => failing(P.automationRule, "findMany", second(a2), () => sch([...a2, ...b2]))); }); const c7 = l7.filter((x) => x.source === "kanban.automation.cut"), s7 = l7.filter((x) => x.source === "kanban.automation.sweep");
    chk("NK3T-3.8", "ล้มสองครั้งติด: ร้านอื่นได้ครบ · ลง ERROR ว่าอ่านร้านไม่ได้ และนับกฎที่เหลือของร้านนั้น", r7 === 7 && (await runs(a2)) === 5 && (await runs(b2)) === 2 && s7.length === 1 && s7[0].level === "ERROR" && s7[0].tenantId === T && c7.length === 1 && c7[0].message.includes("เหลือ 7 กฎใน 1 ร้าน") && !JSON.stringify(l7).includes("ลับ"), [r7, await runs(a2), await runs(b2), l7]);
    const [a3, b3] = await fresh(); let r8: Any; const l8 = await news("kanban.automation.cut", async () => { r8 = await limited(AL, { total: 1, group: 1 }, () => failing(P.automationRule, "findMany", (a) => a?.where?.AND?.[1]?.tenantId === T, () => sch([...a3, ...b3]))); });
    chk("NK3T-3.9", "นับกฎของร้านหนึ่งไม่ได้: ร้านที่นับได้ยังบอกจำนวน และบอกว่ามีกี่ร้านที่ไม่ได้นับ", r8 === 1 && l8.length === 1 && l8[0].message.includes("เหลือ 1 กฎใน 1 ร้าน") && /1 ร้านที่ยังไม่ได้นับ/.test(l8[0].message), [r8, l8]);
  });

  // ═══ 4 งานประจำ ═══
  await section("4", "งานประจำ: ร้านที่สะดุดได้ลองอีกครั้ง · เพดานเวลาแข็ง · บอร์ดไม่มีคอลัมน์", async () => {
    const [Ba, Bb] = [await mkBoard("ประจำ a"), await mkBoard("ประจำ b", BB)]; const S = (ids: string[], now = BORN) => safe(() => rec.sweepRecurringCards(now, { parentIds: ids }));
    const many = async (b: Board, at: typeof A, count: number, o: Any = {}) => { const rows = Array.from({ length: count }, () => cardData(b, at, { dueAt: D("2027-01-05T10:00:00"), recurrenceRule: "FREQ=DAILY", ...o })); await P.kanbanCard.createMany({ data: rows }); return ((await P.kanbanCard.findMany({ where: { boardId: b.id, title: { in: rows.map((r) => r.title) } }, orderBy: { id: "asc" }, select: { id: true } })) as Any[]).map((c) => c.id as string); };
    const kids = (ids: string[]) => P.kanbanCard.count({ where: { recurrenceParentId: { in: ids } } }) as Promise<number>;
    const readDue = (a: Any) => Array.isArray(a?.where?.AND) && Array.isArray(a.where.AND[1]?.id?.in) && a.select?.description === true;
    const forTenantA = async (ids: string[]) => { const mine = new Set(ids); return (a: Any) => readDue(a) && a.where.AND[1].id.in.some((x: string) => mine.has(x)); };
    /** ก้อนที่ `k` เป็นต้นไปของร้าน a ล้ม `times` ครั้ง */
    const from = async (ids: string[], k: number, times: number) => { const hit = await forTenantA(ids); let seen = 0, left = times; return (a: Any) => hit(a) && ++seen >= k && left-- > 0; };
    const [a1, b1] = [await many(Ba, A, 60), await many(Bb, BB, 3)]; let r1: Any; const h1 = await from(a1, 2, 1); const l1 = await news("kanban.recurrence", async () => { r1 = await failing(P.kanbanCard, "findMany", h1, () => S([...a1, ...b1])); });
    chk("NK3T-4.1", "ร้าน 60 ใบ อ่านก้อนที่ 2 สะดุดครั้งเดียว: ได้ครบ 60 (เดิม 20) ไม่ลงบันทึกว่าล้ม", r1 === 63 && (await kids(a1)) === 60 && (await kids(b1)) === 3 && l1.length === 0, [r1, await kids(a1), await kids(b1), l1]);
    const [a2, b2] = [await many(Ba, A, 60), await many(Bb, BB, 3)]; let r2: Any; const h2 = await from(a2, 2, 99); const l2 = await news("kanban.recurrence", async () => { r2 = await failing(P.kanbanCard, "findMany", h2, () => S([...a2, ...b2])); }); const c2 = l2.filter((x) => x.source === "kanban.recurrence.cut"), e2 = l2.filter((x) => x.source === "kanban.recurrence");
    chk("NK3T-4.2", "ล้มสองครั้งติด: ร้านอื่นได้ครบ · ใบที่เหลือถูกนับ (40 ใบใน 1 ร้าน) และลง ERROR ทั้งเหตุและจำนวน", r2 === 23 && (await kids(a2)) === 20 && (await kids(b2)) === 3 && e2.length === 1 && e2[0].level === "ERROR" && e2[0].tenantId === T && c2.length === 1 && c2[0].level === "ERROR" && c2[0].message.includes("เหลือ 40 ใบใน 1 ร้าน") && c2[0].detail === `${T} 40` && !JSON.stringify(l2).includes("ลับ"), [r2, await kids(a2), l2]);
    const r3 = await S([...a2, ...b2]); chk("NK3T-4.3", "กวาดซ้ำวันเดียวกันเก็บ 40 ใบที่เหลือ ไม่มีลูกซ้ำ", r3 === 40 && (await kids(a2)) === 60, [r3, await kids(a2)]);
    const a4 = await many(Ba, A, 60); let r4: Any; const hit4 = await forTenantA(a4); let turn = 0; const l4 = await news("kanban.recurrence", async () => { r4 = await failing(P.kanbanCard, "findMany", (a) => hit4(a) && ++turn % 2 === 0, () => S(a4)); });
    chk("NK3T-4.4", "สะดุดครั้งเว้นครั้ง (คนละก้อน): ก้อนละหนึ่งโอกาส ได้ครบ", r4 === 60 && (await kids(a4)) === 60 && l4.length === 0, [r4, await kids(a4), l4]);
    const a5 = await many(Ba, A, 6); let r5: Any; const l5 = await news("kanban.recurrence", async () => { r5 = await failing(P.kanbanCard, "findMany", (a) => a?.where?.AND?.[1]?.tenantId === T && a.take !== undefined, () => S(a5)); }); const c5 = l5.filter((x) => x.source === "kanban.recurrence.cut");
    chk("NK3T-4.5", "อ่านรายการของร้านไม่ได้ตั้งแต่ก้อนแรกทั้งสองครั้ง: นับครบทั้งร้าน", r5 === 0 && c5.length === 1 && c5[0].message.includes("เหลือ 6 ใบใน 1 ร้าน"), [r5, l5]);

    const a6 = await many(Ba, A, 12); let r6: Any; const l6 = await news("kanban.recurrence.cut", async () => { r6 = await limited(RL, { hard: 900 }, () => slowly(P, "$transaction", 200, () => S(a6))); }); const n6 = await kids(a6);
    chk("NK3T-4.6", "สร้างช้าแต่ไม่ล้ม ยังไม่ครบจำนวนที่นาฬิกาเดิมเริ่มมีผล: หยุดที่เพดานแข็ง ใบที่เหลือลง ERROR", r6 === n6 && n6 >= 1 && n6 < 12 && l6.length === 1 && l6[0].level === "ERROR" && l6[0].message.includes(`เหลือ ${12 - n6} ใบใน 1 ร้าน`), [r6, n6, l6]);

    // บอร์ดที่ไม่มีคอลัมน์ใช้งาน
    const [E, Eb] = [await mkBoard("ไม่มีคอลัมน์"), await mkBoard("ไม่มีคอลัมน์ b", BB)]; const shut = (b: Board, status: string) => P.kanbanColumn.updateMany({ where: { boardId: b.id }, data: { status } });
    const early = { dueAt: D("2027-01-01T10:00:00") }; const [x1, x2, g1] = [await many(E, A, 5, early), await many(Eb, BB, 1, early), await many(Ba, A, 4)]; const weekly = await many(E, A, 1, { recurrenceRule: "FREQ=WEEKLY;BYDAY=TH" }); await shut(E, "ARCHIVED"); await shut(Eb, "ARCHIVED"); const ids = [...x1, ...x2, ...g1, ...weekly];
    let r7: Any; const l7 = await news("kanban.recurrence", async () => { r7 = await limited(RL, { perTenant: 4, total: 4, group: 3 }, () => S(ids)); });
    chk("NK3T-4.7", "บอร์ดไม่มีคอลัมน์: ลง WARN พร้อมจำนวนใบที่ถึงรอบ (6 ใบใน 2 ร้าน) ไม่มีชื่อ · ไม่กินเพดานของใบที่สร้างได้ และไม่ถูกนับว่าทำไม่ครบ", r7 === 4 && (await kids(g1)) === 4 && l7.length === 1 && l7[0].level === "WARN" && l7[0].source === "kanban.recurrence" && l7[0].message.includes("6 ใบใน 2 ร้าน") && l7[0].detail.includes(`${T} 5`) && l7[0].detail.includes(`${TB} 1`) && !/งาน \d|ไม่มีคอลัมน์ b|บอร์ดงาน/.test(l7[0].detail), [r7, await kids(g1), l7]);
    let r8: Any; const l8 = await news("kanban.recurrence", async () => { r8 = await limited(RL, { hard: 0 }, () => S([...x1, ...g1])); });
    chk("NK3T-4.8", "หมดเวลาตั้งแต่ต้น: จำนวนที่เหลือไม่รวมใบของบอร์ดที่สร้างไม่ได้ (ทำครบแล้ว = ไม่ลงว่าเหลือ)", r8 === 0 && l8.filter((x) => x.source === "kanban.recurrence.cut").length === 0 && l8.filter((x) => x.level === "WARN").length === 1, [r8, l8]);
    await shut(E, "ACTIVE"); const r9 = await S(x1); await shut(E, "ARCHIVED"); let r10: Any; const l10 = await news("kanban.recurrence", async () => { r10 = await S(x1); });
    chk("NK3T-4.9", "กู้คอลัมน์แล้วกวาดซ้ำวันเดียวกัน = สร้าง · ลูกของวันนี้มีแล้ว = ไม่นับว่าสร้างไม่ได้", r9 === 5 && r10 === 0 && l10.length === 0, [r9, r10, l10]);
    const g2 = await many(Ba, A, 2); let r11: Any; const l11 = await news("kanban.recurrence", async () => { const was = P.kanbanColumn.findFirst; let left = 1; P.kanbanColumn.findFirst = (...a: Any[]) => (left-- > 0 ? Promise.resolve(null) : was.apply(P.kanbanColumn, a)); try { r11 = await S(g2); } finally { P.kanbanColumn.findFirst = was; } });
    chk("NK3T-4.10", "คอลัมน์ถูกเก็บระหว่างรอบ (ผ่านการคัดแล้ว): ใบนั้นยังถูกนับใน WARN", r11 === 1 && l11.length === 1 && l11[0].level === "WARN" && l11[0].message.includes("1 ใบใน 1 ร้าน"), [r11, l11]);
  });
} catch (e) {
  chk("NK3T-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3t")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3T-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3t =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
