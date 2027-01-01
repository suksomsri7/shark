// QC — บอร์ดงาน ใบ K3s (โครงการ native + API/MCP): เตือนของใบงานซ้ำเลื่อนไปเวลาเปิดร้าน · ข้อมูลที่จอขอ · เพดานของกฎตั้งเวลา/กฎวันครบกำหนด
// บันทึก: ledger/native-plan/kanban-briefs/K3s-notes.md · โครงร้าน/ผู้เรียกเหมือน k3r
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3S-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/กฎของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3s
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
  if (u.startsWith("https://hook-k3s.invalid/")) return hook();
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
  try { await run(); } catch (e) { chk(`NK3S-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3s")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3s-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3S-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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

  // ═══ 1 เตือนของใบงานซ้ำ ═══
  await section("1", "ใบงานซ้ำที่เลยเวลาเตือนตั้งแต่เกิด: เตือนเวลาเปิดร้านของวันส่ง", async () => {
    // พุธ 6 ม.ค. 2570 · ใบลูกเกิด 03:00 ไทย (รอบจริงของ cron) · นาฬิกาเดินทีละชั่วโมง 04:00 → 09:00 ของวันถัดไป
    const TODAY = "2027-01-06";
    const BORN = D(`${TODAY}T03:00:00`);
    type Shop = { at: typeof A; b: Board; who: string };
    const shop = async (s: string, set: { hours?: Any; quiet?: Any } = {}): Promise<Shop> => {
      const t = await mkTenant(s);
      const at = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บอร์ดงาน ${s} ${rand}`)).id as string };
      await P.membership.create({ data: { userId: uid.owner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
      if (set.hours !== undefined) {
        const chat = (await createSystem(t, "CHAT", `แชท ${rand}`)).id as string;
        await P.chatSetting.upsert({ where: { systemId: chat }, create: { tenantId: t, systemId: chat, businessHours: set.hours }, update: { businessHours: set.hours } });
      }
      if (set.quiet !== undefined) await P.settingValue.create({ data: { tenantId: t, key: "messaging.quietHours", scope: "TENANT", scopeId: t, value: set.quiet === null ? Prisma.JsonNull : set.quiet } });
      return { at, b: await mkBoard(`เตือน ${s}`, at), who: uid.owner! };
    };
    const every = (open: string, days = [0, 1, 2, 3, 4, 5, 6], tz = "Asia/Bangkok") => ({ tz, note: null, holidays: [], days: days.map((d) => ({ d, open, close: "23:59" })) });
    const people = async (sh: Shop, id: string, user = sh.who) => { await P.kanbanCardAssignee.create({ data: { cardId: id, userId: user, tenantId: sh.at.tenantId } }); await P.kanbanCard.update({ where: { id }, data: { assigneeUserId: user } }); };

    /** [ร้าน, กำหนดส่ง, เตือนก่อน (นาที), เวลาที่ต้องได้ใบ (วันเดียวกัน) หรือ null, ใบงานซ้ำไหม] */
    type Row = [Shop, string, number, string | null, boolean];
    const plain = await shop("plain");
    const early = await shop("tokyo", { hours: every("09:00", undefined, "Asia/Tokyo") });
    const berlin = await shop("berlin", { hours: every("09:00", undefined, "Europe/Berlin") });
    const half = await shop("half", { hours: every("09:30") });
    const closed = await shop("closed", { hours: every("10:00", [1, 2]), quiet: { start: "22:00", end: "07:00" } }); // พุธ = วันหยุด
    const quiet = await shop("quiet", { quiet: { start: "22:00", end: "07:00" } });
    const always = await shop("always", { hours: every("00:00"), quiet: null });
    const noon = await shop("noon", { quiet: { start: "12:00", end: "13:00" } }); // ช่วงเงียบกลางวัน ไม่ใช่เช้า
    const broken = await shop("broken", { hours: { tz: "ไม่มีจริง", days: "เสีย" } });
    const rows: Row[] = [
      // ร้านที่ไม่ตั้งอะไร = 08:00
      [plain, "05:00", 0, "05:00", true], [plain, "05:00", 60, "04:00", true], [plain, "05:00", 1440, null, true], [plain, "05:00", 2880, null, true],
      [plain, "06:00", 1440, null, true], [plain, "07:59", 2880, null, true],
      [plain, "08:00", 0, "08:00", true], [plain, "08:00", 60, "07:00", true], [plain, "08:00", 1440, "08:00", true],
      [plain, "09:00", 0, "09:00", true], [plain, "09:00", 60, "08:00", true], [plain, "09:00", 1440, "08:00", true], [plain, "09:00", 2880, "08:00", true],
      [plain, "17:00", 0, "17:00", true], [plain, "17:00", 60, "16:00", true], [plain, "17:00", 1440, "08:00", true], [plain, "17:00", 2880, "08:00", true], [plain, "17:00", 10080, "08:00", true], [plain, "23:30", 1440, "08:00", true],
      [plain, "02:00", 0, null, true], [plain, "03:30", 60, null, true], [plain, "03:00", 0, null, true],
      // การ์ดธรรมดาเหมือนกันทุกอย่าง = เดิม (ชั่วโมงแรกที่กวาด)
      [plain, "05:00", 0, "05:00", false], [plain, "05:00", 1440, "04:00", false], [plain, "06:00", 1440, "04:00", false], [plain, "17:00", 0, "17:00", false], [plain, "17:00", 60, "16:00", false], [plain, "17:00", 1440, "04:00", false], [plain, "17:00", 2880, "04:00", false], [plain, "02:00", 0, "04:00", false],
      // เขตเวลาของร้าน
      [early, "17:00", 1440, "07:00", true], [early, "06:30", 1440, "06:00", true], [early, "17:00", 60, "16:00", true], [early, "17:00", 1440, "04:00", false],
      [berlin, "17:00", 1440, "15:00", true], [berlin, "09:00", 1440, null, true],
      // ค่าของร้าน
      [half, "17:00", 1440, "10:00", true], [half, "09:00", 1440, "08:00", true],
      [closed, "17:00", 1440, "07:00", true], [quiet, "17:00", 1440, "07:00", true], [quiet, "07:30", 1440, "07:00", true],
      [always, "17:00", 1440, "08:00", true], [noon, "17:00", 1440, "08:00", true], [broken, "17:00", 1440, "08:00", true],
    ];
    const parents: string[] = [];
    const ids: (string | null)[] = [];
    const parentOf = new Map<string, number>();
    for (const [i, [sh, due, before, , repeat]] of rows.entries()) {
      const o = { title: `งาน ${i} ${rand}`, reminderMinutesBefore: before };
      if (repeat) { const id = await mkCard(sh.b, { ...o, dueAt: D(`2027-01-05T${due}:00`), recurrenceRule: "FREQ=DAILY" }, sh.at); await people(sh, id); parents.push(id); parentOf.set(id, i); ids.push(null); }
      else { const id = await mkCard(sh.b, { ...o, dueAt: D(`${TODAY}T${due}:00`), createdAt: BORN }, sh.at); await people(sh, id); ids.push(id); }
    }
    // ใบพิเศษ: การ์ดงานบุคคล · ผู้รับที่ถูกเชิญออกก่อนเช้า · คนเลื่อนวันเองหลังใบเกิด
    const hrTitle = `สมชาย ลาป่วย ${rand}`;
    const hrP = await mkCard(plain.b, { title: hrTitle, sourceKey: `hrleave:${rand}`, reminderMinutesBefore: 1440, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, plain.at); await people(plain, hrP);
    await P.membership.create({ data: { userId: uid.ed, tenantId: plain.at.tenantId, role: "STAFF", permissions: ALL, unitAccess: [], acceptedAt: new Date() } });
    const secret = await mkBoard("ลับ", plain.at, { ed: "EDITOR" }, "PRIVATE");
    const goneP = await mkCard(secret, { reminderMinutesBefore: 1440, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, plain.at); await people(plain, goneP, uid.ed);
    const movedP = await mkCard(plain.b, { reminderMinutesBefore: 2880, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, plain.at); await people(plain, movedP);
    const nobodyP = await mkCard(plain.b, { reminderMinutesBefore: 1440, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, plain.at);
    const all = [...parents, hrP, goneP, movedP, nobodyP];
    const made = await rec.sweepRecurringCards(BORN, { parentIds: all });
    const kids = (await P.kanbanCard.findMany({ where: { recurrenceParentId: { in: all } }, select: { id: true, recurrenceParentId: true, createdAt: true } })) as Any[];
    await P.kanbanCard.updateMany({ where: { id: { in: kids.map((k) => k.id) } }, data: { createdAt: BORN } }); // โค้ดก่อน K3s ประทับเวลาจริงของเครื่อง
    const kid = (p: string) => kids.find((k) => k.recurrenceParentId === p)?.id as string;
    for (const p of parents) ids[parentOf.get(p)!] = kid(p);
    chk("NK3S-1.0", "ใบลูกเกิดครบ และเวลาเกิด = เวลาของรอบที่สร้าง", made === all.length && ids.every(Boolean) && kids.every((k) => k.createdAt.getTime() === BORN.getTime()), [made, kids.slice(0, 2)]);

    const [hr, gone, moved, nobody] = [kid(hrP), kid(goneP), kid(movedP), kid(nobodyP)];
    const cardIds = [...(ids as string[]), hr, gone, moved, nobody];
    const seen = new Map<string, { at: string; body: string; user: string }[]>();
    const known = new Set<string>();
    const collect = async (at: string) => {
      const n = (await P.appNotification.findMany({ where: { tenantId: { in: TENANTS }, title: "ใกล้ถึงกำหนดส่ง" }, select: { id: true, body: true, recipientUserId: true } })) as Any[];
      for (const x of n) if (!known.has(x.id)) { known.add(x.id); const c = /card=(\w+)/.exec(x.body)?.[1] ?? "?"; seen.set(c, [...(seen.get(c) ?? []), { at, body: x.body, user: x.recipientUserId }]); }
    };
    let doubles = 0;
    for (let h = 4; h <= 33; h++) {
      const now = new Date(D(`${TODAY}T00:00:00`).getTime() + h * HOUR);
      const at = `${h >= 24 ? "+1 " : ""}${String(h % 24).padStart(2, "0")}:00`;
      if (h === 7) await P.kanbanBoardMember.deleteMany({ where: { boardId: secret.id, userId: uid.ed } });
      if (h === 7) await P.kanbanCard.update({ where: { id: moved }, data: { dueAt: D("2027-01-08T17:00:00"), reminderSentAt: null } }); // คนเลื่อนไปวันศุกร์เอง ⇒ เตือน 2 วันก่อน = พุธ 17:00
      if (h === 8) await Promise.all([rem.sweepDueSoonReminders(now, { cardIds }), rem.sweepDueSoonReminders(now, { cardIds })]); // cron ซ้อน
      else await rem.sweepDueSoonReminders(now, { cardIds });
      await collect(at);
      if (h === 9) { const n = known.size; await rem.sweepDueSoonReminders(now, { cardIds }); await collect("ซ้ำ"); doubles = known.size - n; }
    }
    const got = ids.map((id) => seen.get(id!) ?? []);
    const wrong = rows.flatMap(([sh, due, before, want, repeat], i) => { const g = got[i]!.map((x) => x.at); return same(g, want ? [want] : []) ? [] : [`${sh.b.id === plain.b.id ? "plain" : sh.at.tenantId.slice(-4)} ${repeat ? "ซ้ำ" : "ธรรมดา"} ส่ง ${due} เตือน ${before} → ${g.join(",") || "ไม่มี"} (ควร ${want ?? "ไม่มี"})`]; });
    console.log(rows.map(([, due, before, , repeat], i) => `      ${repeat ? "ซ้ำ" : "ธรรมดา"} ส่ง ${due} เตือน ${before} → ${got[i]!.map((x) => x.at).join(",") || "ไม่มี"}`).join("\n"));
    const pick = (f: (r: Row) => boolean) => wrong.filter((w) => rows.some((r) => f(r) && w.includes(` ${r[4] ? "ซ้ำ" : "ธรรมดา"} ส่ง ${r[1]} เตือน ${r[2]} `) && w.startsWith(r[0] === plain ? "plain" : r[0].at.tenantId.slice(-4))));
    chk("NK3S-1.1", "ร้านไม่ตั้งค่า: เลยเวลาเตือนตั้งแต่เกิด = 08:00 ของวันส่ง · กำหนดส่งก่อน 08:00 = ไม่มีใบ · ยังไม่ถึงเวลาเตือนตอนเกิด = ตามที่ตั้ง", pick((r) => r[0] === plain && r[4]).length === 0, pick((r) => r[0] === plain && r[4]));
    chk("NK3S-1.2", "การ์ดที่ไม่ใช่งานซ้ำ: เวลาเดิมทุกใบ (เลยแล้ว = รอบแรกที่กวาด)", pick((r) => !r[4]).length === 0, pick((r) => !r[4]));
    chk("NK3S-1.3", "เขตเวลาของร้าน (โตเกียว 09:00 = 07:00 ไทย · เบอร์ลิน 09:00 = 15:00 ไทย)", pick((r) => (r[0] === early || r[0] === berlin) && r[4]).length === 0, pick((r) => (r[0] === early || r[0] === berlin) && r[4]));
    chk("NK3S-1.4", "ค่าของร้าน: เวลาเปิด 09:30 · วันหยุด → สิ้นสุดช่วงเงียบ · มีแค่ช่วงเงียบ · เปิด 24 ชม./ช่วงเงียบกลางวัน/ค่าเสีย → 08:00", pick((r) => [half, closed, quiet, always, noon, broken].includes(r[0])).length === 0, pick((r) => [half, closed, quiet, always, noon, broken].includes(r[0])));
    const night = rows.flatMap((r, i) => (r[4] && D(`${TODAY}T${r[1]}:00`).getTime() - r[2] * 60_000 <= BORN.getTime() ? got[i]!.filter((x) => x.at < (r[0] === early && r[1] === "06:30" ? "06:00" : r[0] === early || r[0] === closed || r[0] === quiet ? "07:00" : "08:00")) : []));
    chk("NK3S-1.5", "ไม่มีใบเตือนช่วง 00:00 ถึงเวลาเช้าของใบซ้ำที่เลยเวลาเตือนตั้งแต่เกิด · ไม่มีใบไหนได้ซ้ำ (cron ซ้อน/กวาดซ้ำ)", night.length === 0 && got.every((g) => g.length <= 1) && doubles === 0, [night, doubles, got.filter((g) => g.length > 1)]);
    const h1 = seen.get(hr) ?? [];
    chk("NK3S-1.6", "การ์ดงานบุคคล: เลื่อนไปเช้าเหมือนกัน และใช้คำกลางแทนชื่อ", h1.length === 1 && h1[0]!.at === "08:00" && h1[0]!.body.includes("การ์ดงานบุคคล") && !h1[0]!.body.includes("สมชาย"), h1);
    chk("NK3S-1.7", "ผู้รับผิดชอบที่ถูกเชิญออกจากบอร์ดระหว่างรอเช้า = ไม่ได้ใบ · ไม่มีคนรับ = ไม่มีใบ", !seen.get(gone) && !seen.get(nobody), [seen.get(gone), seen.get(nobody)]);
    chk("NK3S-1.8", "คนเลื่อนใบซ้ำไปวันอื่นเอง = กติกาเดิม (เตือนตามที่ตั้งจากวันใหม่ ไม่ใช่เช้าวันส่ง)", same((seen.get(moved) ?? []).map((x) => x.at), ["17:00"]), seen.get(moved));
    const nextP = await mkCard(plain.b, { reminderMinutesBefore: 2880, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, plain.at); await people(plain, nextP); await rec.sweepRecurringCards(BORN, { parentIds: [nextP] });
    const next = ((await P.kanbanCard.findFirst({ where: { recurrenceParentId: nextP }, select: { id: true } })) as Any).id as string; await P.kanbanCard.update({ where: { id: next }, data: { createdAt: BORN, dueAt: D("2027-01-07T17:00:00"), reminderSentAt: null } });
    for (const h of ["10", "11"]) { await rem.sweepDueSoonReminders(D(`${TODAY}T${h}:00:00`), { cardIds: [next] }); await collect(h); }
    chk("NK3S-1.12", "คนเลื่อนใบซ้ำไปพรุ่งนี้ เตือน 2 วันก่อน (เลยแล้ว) = ออกรอบถัดไปเหมือนการ์ดธรรมดา ไม่รอเช้าวันส่งใหม่", same((seen.get(next) ?? []).map((x) => x.at), ["10"]), seen.get(next));
    // เลยกำหนด: ใบที่ไม่ได้ใบ "ใกล้ถึงกำหนด" ยังเข้าทางเลยกำหนดเดิม
    const skipped = ids[rows.findIndex((r) => r[0] === plain && r[1] === "06:00" && r[4])]!;
    const od = await rem.sweepOverdue(D("2027-01-07T03:00:00"), { cardIds: [skipped] });
    const late = (await P.kanbanCard.findUnique({ where: { id: skipped }, select: { reminderSentAt: true } })) as Any;
    chk("NK3S-1.9", "กำหนดส่งก่อนเวลาเช้า: ไม่มีใบใกล้ถึงกำหนด ไม่ถูกปิดว่าเตือนแล้ว และใบเลยกำหนดออกวันถัดไปตามเดิม", od === 1 && late.reminderSentAt === null && (await P.appNotification.count({ where: { tenantId: plain.at.tenantId, title: "เลยกำหนดส่งแล้ว", body: { contains: skipped } } })) === 1, [od, late]);
    // ร้านเปลี่ยนเวลาเปิดทีหลัง: ใบเก่าที่ข้ามไปแล้วต้องไม่ลุกขึ้นมาเตือน
    await P.settingValue.create({ data: { tenantId: plain.at.tenantId, key: "messaging.quietHours", scope: "TENANT", scopeId: plain.at.tenantId, value: { start: "22:00", end: "05:30" } } });
    const n0 = known.size; await rem.sweepDueSoonReminders(D("2027-01-09T09:00:00"), { cardIds: [skipped] }); await collect("ภายหลัง");
    chk("NK3S-1.10", "ร้านเลื่อนเวลาเช้าให้เร็วขึ้นภายหลัง: ใบที่พ้นกำหนดไปหลายวันแล้วไม่ถูกเตือนว่าใกล้ถึงกำหนด", known.size === n0, [...seen.get(skipped) ?? []]);
    // อ่านค่าของร้านไม่ได้
    const lost = await mkCard(quiet.b, { title: `ล้ม ${rand}`, reminderMinutesBefore: 1440, dueAt: D("2027-01-05T17:00:00"), recurrenceRule: "FREQ=DAILY" }, quiet.at); await people(quiet, lost); await rec.sweepRecurringCards(BORN, { parentIds: [lost] });
    const lk = (await P.kanbanCard.findFirst({ where: { recurrenceParentId: lost }, select: { id: true } })) as Any; await P.kanbanCard.update({ where: { id: lk.id }, data: { createdAt: BORN } });
    const was = P.settingValue.findMany; P.settingValue.findMany = () => Promise.reject(new Error("ฐานล้ม"));
    try { for (const h of ["04", "07", "08"]) { await rem.sweepDueSoonReminders(D(`${TODAY}T${h}:00:00`), { cardIds: [lk.id] }); await collect(h); } } finally { P.settingValue.findMany = was; }
    chk("NK3S-1.11", "อ่านเวลาของร้านไม่ได้ = ใช้ 08:00 และลงบันทึก ไม่ใช่ส่งทันทีหรือหายไป", same((seen.get(lk.id) ?? []).map((x) => x.at), ["08"]) && (await opsOf("kanban.notice")).some((o) => o.tenantId === quiet.at.tenantId && /เวลาเปิดร้าน/.test(o.message)), seen.get(lk.id));
  });

  // ═══ 2 ข้อมูลที่จอขอ ═══
  await section("2", "ข้อมูลที่จอขอ", async () => {
    const B = await mkBoard("จอ", A, { adm: "ADMIN", ed: "EDITOR" }); const M = await mkBoard("จอสะท้อน", A, { adm: "ADMIN", ed: "EDITOR" }); const V = await mkBoard("ดูอย่างเดียว", A, { adm: "ADMIN", ed: "VIEWER" }); const X = await mkBoard("ลับ", A, { adm: "ADMIN" }, "PRIVATE");
    const [adm, ed, key] = [go("adm"), go("ed"), go("คีย์")];
    const due = new Date(Math.ceil(Date.now() / HOUR) * HOUR + 5 * HOUR);
    const mk = async (o: Any = {}, b = B) => { const id = await mkCard(b, { dueAt: due, reminderMinutesBefore: 60, createdById: uid.ed, ...o }); return id; };
    const own = async (id: string, u = "ed") => { await P.kanbanCardAssignee.create({ data: { cardId: id, userId: uid[u], tenantId: T } }); await P.kanbanCard.update({ where: { id }, data: { assigneeUserId: uid[u] } }); };
    const notices = (id: string) => P.appNotification.count({ where: { tenantId: T, title: "ใกล้ถึงกำหนดส่ง", body: { contains: id } } }) as Promise<number>;

    // — เตือนไปแล้วหรือยัง —
    const c1 = await mk(); await own(c1); const c2 = await mk(); // c2 ไม่มีผู้รับผิดชอบ: ผู้สร้างได้ใบ รอบยังไม่ปิด
    const before = [await ed("GET", `/cards/${c1}`), await key("GET", `/cards/${c1}/detail`)];
    const t1 = new Date(due.getTime() - 30 * 60_000); await rem.sweepDueSoonReminders(t1, { cardIds: [c1, c2] });
    const after = [await ed("GET", `/cards/${c1}`), await ed("GET", `/cards/${c1}/detail`), await key("GET", `/cards/${c1}/detail`), await ed("GET", `/cards/${c2}/detail`)];
    chk("NK3S-2.1", "cards.get / cards.detail บอก `reminderSentAt`: ก่อนเตือน = null · หลังเตือน = เวลา (รวมใบที่มีแต่ผู้สร้างได้ใบ)", before.every((r) => r.status === 200 && r.data.reminderSentAt === null) && after.every((r) => typeof r.data?.reminderSentAt === "string") && (await notices(c1)) === 1 && (await notices(c2)) === 1, [before.map((r) => r.data?.reminderSentAt), after.map((r) => r.data?.reminderSentAt), await notices(c2)]);
    const m1 = await mkCard(M, { mirrorOfId: c1 });
    const u1 = await ed("PATCH", `/cards/${c1}`, { title: `ใหม่ ${rand}` }); const u2 = await ed("PATCH", `/cards/${c1}`, { reminderMinutesBefore: 1440 }); const um = await ed("GET", `/cards/${m1}/detail`);
    await rem.sweepDueSoonReminders(new Date(t1.getTime() + 60_000), { cardIds: [c1] });
    chk("NK3S-2.2", "cards.update คืน `reminderMinutesBefore` + `reminderSentAt` · เปลี่ยนแค่ 'เตือนก่อน' = ยังถือว่าเตือนแล้ว ไม่เตือนซ้ำ (พฤติกรรมเดิม) · ใบสะท้อนบอกค่าของต้นฉบับ", u1.data?.reminderMinutesBefore === 60 && typeof u1.data.reminderSentAt === "string" && u2.data?.reminderMinutesBefore === 1440 && typeof u2.data.reminderSentAt === "string" && (await notices(c1)) === 1 && typeof um.data?.reminderSentAt === "string", [u1.data, u2.data, await notices(c1), um.data?.reminderSentAt]);
    const s1 = await key("POST", `/cards/${c1}/due`, { dueAt: new Date(due.getTime() + DAY).toISOString() }); const s2 = await ed("POST", `/cards/${c2}/due`, { dueAt: new Date(due.getTime() + DAY).toISOString(), reminderMinutesBefore: 0 }); const s3 = await ed("POST", `/cards/${c2}/due`, { dueAt: null });
    chk("NK3S-2.3", "cards.setDue เลื่อนวัน = `reminderSentAt` กลับเป็น null พร้อม `reminderMinutesBefore` ที่มีผล · ล้างวัน = ทั้งคู่ null", s1.data?.reminderSentAt === null && s1.data.reminderMinutesBefore === 1440 && s2.data?.reminderSentAt === null && s2.data.reminderMinutesBefore === 0 && s3.data?.reminderSentAt === null && s3.data.reminderMinutesBefore === null, [s1.data, s2.data, s3.data]);
    const OLD = "archivedAt assigneeUserId boardId cardNo columnId completedAt contentVersion createdAt description dueAt id isMirror labels position sortOrder startAt status title updatedAt".split(" ");
    chk("NK3S-2.4", "ช่องเดิมของคำตอบแก้การ์ดอยู่ครบ เพิ่มแค่สองช่อง", same(Object.keys(u1.data ?? {}).sort(), [...OLD, "reminderMinutesBefore", "reminderSentAt"].sort()), Object.keys(u1.data ?? {}).sort());

    // — ทำซ้ำบนใบที่ตั้งแล้วไม่มีผล —
    const p1 = await mk({ recurrenceRule: "FREQ=DAILY" }); const pm = await mkCard(M, { mirrorOfId: p1 }); const pv = await mkCard(V, { mirrorOfId: p1 }); const px = await mkCard(X, { mirrorOfId: p1 });
    const ch = await mk({ recurrenceParentId: p1, recurrenceKey: `kanban.recur.${p1}.2027-01-01` });
    const set = (who: ReturnType<typeof go>, id: string, rule: string | null) => who("PUT", `/cards/${id}/recurrence`, { rule });
    const bad = [await set(ed, pm, null), await set(key, pm, null), await set(ed, pm, "FREQ=DAILY"), await set(ed, ch, "FREQ=DAILY"), await set(key, ch, "FREQ=DAILY")];
    chk("NK3S-2.5", "ใบสะท้อน/ใบลูกของงานซ้ำ: 409 พร้อมเหตุ แทนสำเร็จหลอก · ไม่เขียนอะไร", bad.every((r) => r.status === 409 && r.code === "state_conflict" && /ต้นฉบับ|งานซ้ำ/.test(r.msg ?? "")) && (await P.kanbanCard.count({ where: { id: { in: [ch, pm] }, recurrenceRule: { not: null } } })) === 0 && (await P.kanbanCard.findUnique({ where: { id: p1 } })).recurrenceRule === "FREQ=DAILY", bad.map((r) => [r.status, r.msg]));
    const ok = [await set(ed, ch, null), await set(ed, p1, "FREQ=WEEKLY;BYDAY=MO"), await set(key, p1, null), await set(ed, p1, "FREQ=DAILY")]; const none = [await set(ed, px, null), await set(ed, NONE, null), await set(ed, pv, null)];
    chk("NK3S-2.6", "ใบปกติ และล้างกฎบนใบลูก = เหมือนเดิม · มองไม่เห็น = 404 คำเดียวกับไม่มีจริง · ผู้ดู = 403 (ไม่ใช่ 409)", ok.every((r) => r.status === 200 && r.data.ok === true) && none[0]!.status === 404 && none[0]!.msg === none[1]!.msg && none[1]!.status === 404 && none[2]!.status === 403, [ok.map((r) => r.status), none.map((r) => [r.status, r.msg])]);

    // — ลำดับช่อง —
    const F = await mkBoard("ช่อง", A, { adm: "ADMIN", ed: "EDITOR" });
    const mkField = (name: string, o: Any = {}, b = F) => adm("POST", `/boards/${b.id}/fields`, { name, type: "TEXT", ...o });
    const f: Any[] = []; for (const n of ["ก", "ข", "ค", "ง"]) f.push((await mkField(n)).data);
    await adm("DELETE", `/fields/${f[1].id}`); await mkField("จ"); const pair = await Promise.all(["ฉ", "ช", "ซ"].map((n) => au && import("@/lib/modules/kanban/fields" as string).then((m: Any) => m.createField({ ...A, actorUserId: uid.adm }, undefined, F.id, { name: n, type: "TEXT" }))));
    const list = (await adm("GET", `/boards/${F.id}/fields`)).data as Any[];
    chk("NK3S-2.7", "ลบช่องกลางแล้วสร้างใหม่ (และสร้างพร้อมกันสามช่อง): `sortOrder` ไม่ซ้ำ ต่อท้ายเสมอ · ช่องแรกยังเริ่มที่ 0", new Set(list.map((x) => x.sortOrder)).size === 7 && same(list.slice(0, 4).map((x) => x.name), ["ก", "ค", "ง", "จ"]) && list[0].sortOrder === 0 && pair.length === 3, list.map((x) => [x.name, x.sortOrder]));

    // — ด่านรุ่นของช่อง —
    const sel = (await mkField("สถานะ", { type: "SELECT", options: { choices: ["ก", "ข"] } })).data; const row = ((await ed("GET", `/boards/${F.id}/fields`)).data as Any[]).find((x) => x.id === sel.id);
    const v1a = await adm("PATCH", `/fields/${sel.id}`, { options: { choices: ["ก", "ข", "ค"] }, ifContentVersion: row?.contentVersion }); const stale = await adm("PATCH", `/fields/${sel.id}`, { options: { choices: ["ก"] }, ifContentVersion: row?.contentVersion }); const next = await adm("PATCH", `/fields/${sel.id}`, { showOnCard: true, ifContentVersion: v1a.data?.contentVersion }); const free = await adm("PATCH", `/fields/${sel.id}`, { name: "สถานะ 2" });
    const now = ((await ed("GET", `/boards/${F.id}/fields`)).data as Any[]).find((x) => x.id === sel.id);
    chk("NK3S-2.8", "fields.update + `ifContentVersion`: ตรง = บันทึก · เก่า = 409 ไม่เขียน · รุ่นจากคำตอบใช้ต่อได้ · ไม่ส่ง = บันทึกเหมือนเดิม", typeof row?.contentVersion === "string" && sel.contentVersion === row.contentVersion && v1a.status === 200 && stale.status === 409 && stale.code === "state_conflict" && next.status === 200 && free.status === 200 && same(now.options.choices, ["ก", "ข", "ค"]) && now.name === "สถานะ 2" && now.showOnCard === true, [row?.contentVersion, v1a.status, stale.status, stale.msg, next.status, free.status, now]);
    const num = (await mkField("ราคา", { type: "NUMBER", options: { unit: "บาท", decimals: 2 }, showOnCard: true })).data; const day = (await mkField("วันรับ", { type: "DATE" })).data; const c3 = await mk({}, F);
    const val = async (id: string) => ((await ed("GET", `/cards/${c3}`)).data.customFields as Any[]).find((x) => x.fieldId === id); const put = (id: string, value: unknown, v?: string, who = ed) => who("PUT", `/cards/${c3}/fields/${id}`, { value, ...(v === undefined ? {} : { ifContentVersion: v }) });
    const e0 = await val(num.id); const w1 = await put(num.id, 1.23456, e0?.contentVersion); const e1 = await val(num.id); const w2 = await put(num.id, 5, e0?.contentVersion); const w3 = await put(num.id, 7, w1.data?.contentVersion); const w4 = await put(num.id, null, w3.data?.contentVersion); const e2 = await val(num.id); const w5 = await put(num.id, 9, w4.data?.contentVersion);
    chk("NK3S-2.9", "cards.fields.set + `ifContentVersion`: ค่าว่างก็มีรุ่น · รุ่นจากคำตอบตรงกับที่อ่าน (เลขถูกปัดในฐาน) · เก่า = 409 ไม่ทับ · ล้างแล้วตั้งใหม่ต่อกันได้", typeof e0?.contentVersion === "string" && w1.status === 200 && w1.data.contentVersion === e1.contentVersion && w1.data.value === 1.23456 && w2.status === 409 && w2.code === "state_conflict" && w3.status === 200 && w4.status === 200 && w4.data.value === null && e2.contentVersion === e0.contentVersion && w5.status === 200, [e0?.contentVersion, [w1, w2, w3, w4, w5].map((r) => [r.status, r.data?.contentVersion]), e1?.contentVersion]);
    const w6 = await put(num.id, 11); const wd = await put(day.id, "2027-02-03T00:00:00.000Z", (await val(day.id))?.contentVersion, key); const vs = await val(num.id);
    const race = await Promise.all([11.5, 12.5].map((n) => put(num.id, n, vs?.contentVersion)));
    chk("NK3S-2.10", "ไม่ส่งรุ่น = ทับได้เหมือนเดิม · ช่องวันที่ใช้รุ่นได้ · สองคนส่งรุ่นเดียวกันพร้อมกัน = ผ่านคนเดียว · ช่องอื่นของการ์ดเปลี่ยนไม่ทำให้ชน", w6.status === 200 && wd.status === 200 && same(race.map((r) => r.status).sort(), [200, 409]), [w6.status, wd.status, race.map((r) => r.status)]);

    // — boards.get —
    const names = Object.values(Prisma.ModelName).map((n: Any) => n[0].toLowerCase() + n.slice(1)); const METHODS = ["findMany", "findFirst", "findUnique", "count", "groupBy", "aggregate"];
    const counted = async (run: () => Promise<Any>) => { let n = 0; const saved: [Any, string, Any][] = []; for (const m of names) for (const k of METHODS) { const was = P[m]?.[k]; if (typeof was !== "function") continue; saved.push([P[m], k, was]); P[m][k] = (...a: Any[]) => { n++; return was.apply(P[m], a); }; } try { return { r: await run(), n }; } finally { for (const [m, k, was] of saved) m[k] = was; } };
    const G = await mkBoard("กระดาน", A, { adm: "ADMIN", ed: "EDITOR" }); const g1 = await mkCard(G, { dueAt: due, recurrenceRule: "FREQ=DAILY" }); await ed("GET", `/boards/${G.id}`);
    const q0 = await counted(() => ed("GET", `/boards/${G.id}`));
    const price = (await mkField("ราคา", { type: "NUMBER", options: { unit: "บาท" }, showOnCard: true }, G)).data; const hidden = (await mkField("ลับ", {}, G)).data;
    await P.kanbanCustomFieldValue.create({ data: { tenantId: T, cardId: g1, fieldId: price.id, valueNumber: 1500 } }); await P.kanbanCustomFieldValue.create({ data: { tenantId: T, cardId: g1, fieldId: hidden.id, valueText: "ไม่โชว์" } });
    const q1 = await counted(() => ed("GET", `/boards/${G.id}`)); const many: string[] = []; for (let i = 0; i < 40; i++) many.push(await mkCard(G)); await P.kanbanCustomFieldValue.createMany({ data: many.map((cardId, i) => ({ tenantId: T, cardId, fieldId: price.id, valueNumber: i })) });
    const q2 = await counted(() => ed("GET", `/boards/${G.id}`)); const cardsOf = (r: Any) => (r.data?.columns ?? []).flatMap((c: Any) => c.cards) as Any[]; const card = cardsOf(q1.r).find((c) => c.id === g1);
    chk("NK3S-2.11", "boards.get: `isRecurring` และ `fieldsOnCard` (เฉพาะช่องที่ตั้งให้โชว์)", card?.isRecurring === true && same(card.fieldsOnCard, [{ name: "ราคา", display: "฿1,500" }]) && cardsOf(q2.r).filter((c) => c.id !== g1).every((c) => c.isRecurring === false && c.fieldsOnCard?.length === 1), card);
    console.log(`      คิวรีของ boards.get: ไม่มีช่อง ${q0.n} · 1 ใบมีช่อง ${q1.n} · 41 ใบ ${q2.n}`);
    chk("NK3S-2.12", "จำนวนคิวรีของ boards.get ไม่โตตามจำนวนการ์ด", q1.n === q2.n && q1.n - q0.n <= 1, [q0.n, q1.n, q2.n]);
  });

  // ═══ 3 เพดานของกฎตั้งเวลา ═══
  await section("3", "กฎตั้งเวลา/กฎวันครบกำหนด: ไม่มีกฎอดตาย ร้านไม่เบียดกัน ไม่ทำซ้ำ", async () => {
    for (const f of ["sweepScheduledRules", "sweepDueDateRules"]) if (!/ruleIds|sweepRules/.test(String(au[f]))) throw new Error(`${f} จำกัดกฎไม่ได้ — ไม่เรียก`);
    const LIM = au.RULE_LIMITS as Record<string, number> | undefined;
    const limited = async <R,>(v: Record<string, number>, run: () => Promise<R>): Promise<R> => { const was = { ...LIM }; if (LIM) Object.assign(LIM, v); try { return await run(); } finally { if (LIM) Object.assign(LIM, was); } };
    const [Ra, Rb] = [await mkBoard("กฎ a"), await mkBoard("กฎ b", BB)];
    let n = 0;
    const data = (b: Board, at: typeof A, kind: string, o: Any = {}) => { n++; return { ...at, boardId: b.id, name: `กฎ ${n} ${rand}`, kind, event: "", conditions: [], actions: kind === "SCHEDULED" ? [{ type: "create_card", params: { boardId: b.id, title: `จากกฎ ${n} ${rand}` } }] : [{ type: "add_label", params: { labelId: b.label } }], actionType: "NOTIFY", actionConfig: {}, enabled: true, createdAt: new Date(Date.parse("2026-01-01T00:00:00Z") + n * 1000), ...o }; };
    const mkRules = async (rows: Any[]) => { await P.automationRule.createMany({ data: rows }); return ((await P.automationRule.findMany({ where: { name: { in: rows.map((r) => r.name) } }, orderBy: { createdAt: "asc" }, select: { id: true } })) as Any[]).map((r) => r.id as string); };
    const sch = (now: Date, ruleIds: string[]) => safe(() => au.sweepScheduledRules(now, { ruleIds })); const dd = (now: Date, ruleIds: string[]) => safe(() => au.sweepDueDateRules(now, { ruleIds }));
    const runs = async (ids: string[]) => { const m = new Map<string, number>(); for (const r of (await P.automationRun.findMany({ where: { ruleId: { in: ids } }, select: { ruleId: true } })) as Any[]) m.set(r.ruleId, (m.get(r.ruleId) ?? 0) + 1); return ids.map((id) => m.get(id) ?? 0); };
    const cuts = async () => (await opsOf("kanban.automation.cut")) as Any[];
    const WED8 = D("2027-01-06T08:10:00");

    const idle = await mkRules(Array.from({ length: 505 }, () => data(Ra, A, "SCHEDULED", { scheduleCron: "0 23 * * 4" }))); const [b1] = await mkRules([data(Rb, BB, "SCHEDULED", { scheduleCron: "0 8 * * 3" })]) as [string];
    const r1 = await sch(WED8, [...idle, b1]);
    chk("NK3S-3.1", "กฎตั้งเวลา 505 ข้อของร้านหนึ่งที่ไม่ใช่ชั่วโมงนี้ ไม่บังกฎที่ถึงเวลาของอีกร้าน", r1 === 1 && same(await runs([b1]), [1]) && (await runs(idle)).every((x) => x === 0), [r1, await runs([b1])]);
    const today = await mkCard(Rb, { dueAt: D("2027-01-06T17:00:00") }, BB);
    const idleD = await mkRules(Array.from({ length: 505 }, () => data(Ra, A, "DUE_DATE", { dueOffsetDays: -9 }))); const [b2] = await mkRules([data(Rb, BB, "DUE_DATE", { dueOffsetDays: 0 })]) as [string];
    const r2 = await dd(D("2027-01-06T03:00:00"), [...idleD, b2]);
    chk("NK3S-3.2", "กฎวันครบกำหนด 505 ข้อที่ไม่มีการ์ดของวันนี้ ไม่บังกฎที่มีการ์ดของอีกร้าน", r2 === 1 && same(await runs([b2]), [1]) && (await P.kanbanCardLabel.count({ where: { cardId: today } })) === 1, [r2, await runs([b2])]);

    // พฤติกรรมเดิม (เท่า k2.9 S7 S8)
    const [w] = await mkRules([data(Ra, A, "SCHEDULED", { scheduleCron: "0 8 * * 3" })]) as [string]; const at = (s: string) => sch(D(s), [w]);
    const seq1 = [await at("2027-01-06T08:00:00"), await at("2027-01-06T08:59:00"), await at("2027-01-06T09:00:00"), await at("2027-01-07T08:00:00"), await at("2027-01-13T08:20:00")]; const [off] = await mkRules([data(Ra, A, "SCHEDULED", { scheduleCron: "0 8 * * 3", enabled: false })]) as [string];
    chk("NK3S-3.3", "ตั้งเวลา: ตรงชั่วโมงไทย+วัน = 1 · ชั่วโมงเดิมซ้ำ/ชั่วโมงอื่น/วันอื่น = 0 · สัปดาห์หน้า = 1 · ปิดอยู่ = 0 · เวลาทำล่าสุด = เวลาของรอบ", same(seq1, [1, 0, 0, 0, 1]) && (await sch(WED8, [off])) === 0 && (await P.automationRule.findUnique({ where: { id: w } })).lastRunAt.getTime() === D("2027-01-13T08:20:00").getTime(), seq1);
    const [z] = await mkRules([data(Ra, A, "SCHEDULED", { scheduleCron: "0 8 * * 3" })]) as [string]; const both = await Promise.all([sch(WED8, [z]), sch(WED8, [z])]);
    chk("NK3S-3.4", "cron ซ้อนกันสองตัว: กฎเดียวทำครั้งเดียว", same(await runs([z]), [1]) && both[0] + (both[1] as Any) === 1, [both, await runs([z])]);

    // กฎเดียวล้ม
    const Rc = await mkBoard("กฎล้ม"); const [bad] = await mkRules([data(Rc, A, "SCHEDULED", { scheduleCron: "0 8 * * *" })]) as [string]; const good = await mkRules([data(Ra, A, "SCHEDULED", { scheduleCron: "0 8 * * *" }), data(Rb, BB, "SCHEDULED", { scheduleCron: "0 8 * * *" })]);
    const boom = async <R,>(times: number, boardId: string, run: () => Promise<R>): Promise<R> => { const was = P.kanbanBoard.findFirst; let left = times; P.kanbanBoard.findFirst = (a: Any) => (a?.where?.id === boardId && a?.select?.systemId && left-- > 0 ? Promise.reject(new TypeError(`ลับ${rand}`)) : was.call(P.kanbanBoard, a)); try { return await run(); } finally { P.kanbanBoard.findFirst = was; } };
    const r5 = await boom(99, Rc.id, () => sch(WED8, [bad, ...good])); const l5 = (await opsOf("kanban.automation.sweep")) as Any[];
    chk("NK3S-3.5", "กฎหนึ่งอ่านบอร์ดไม่ได้: กฎอื่นและร้านอื่นยังทำ · ลงบันทึก ERROR เป็นรหัสกฎ + ชนิด error ไม่มีเนื้อ error", r5 === 2 && same(await runs([bad, ...good]), [0, 1, 1]) && l5.length === 1 && l5[0].level === "ERROR" && l5[0].detail.includes(bad) && !l5[0].detail.includes("ลับ"), [r5, await runs([bad, ...good]), l5]);
    const r6 = await boom(1, Rc.id, () => sch(WED8, [bad]));
    chk("NK3S-3.6", "สะดุดครั้งเดียวก่อนลงมือ = ลองซ้ำท้ายรอบแล้วทำครั้งเดียว", r6 === 1 && same(await runs([bad]), [1]), [r6, await runs([bad])]);
    const crd = await mkCard(Rc, { dueAt: D("2027-01-06T17:00:00") }); const [badD] = await mkRules([data(Rc, A, "DUE_DATE", { dueOffsetDays: 0 })]) as [string]; const [okD] = await mkRules([data(Rb, BB, "DUE_DATE", { dueOffsetDays: 0 })]) as [string];
    const r7 = await boom(99, Rc.id, () => dd(D("2027-01-06T03:00:00"), [badD, okD])); const r7b = await boom(1, Rc.id, () => dd(D("2027-01-06T03:00:00"), [badD, okD]));
    chk("NK3S-3.7", "กฎวันครบกำหนด: กฎหนึ่งล้มไม่ลากร้านอื่น · กวาดซ้ำวันเดียวกันเก็บเฉพาะที่ค้าง", r7 === 1 && r7b === 1 && same(await runs([badD, okD]), [1, 1]) && (await P.kanbanCardLabel.count({ where: { cardId: crd } })) === 1, [r7, r7b, await runs([badD, okD])]);

    // เพดาน
    const A30 = await mkRules(Array.from({ length: 30 }, () => data(Ra, A, "SCHEDULED", { scheduleCron: "0 8 * * *" }))); const B2 = await mkRules(Array.from({ length: 2 }, () => data(Rb, BB, "SCHEDULED", { scheduleCron: "0 8 * * *" }))); const sum = async (x: string[]) => (await runs(x)).reduce((p, q) => p + q, 0);
    const c0 = (await cuts()).length; const r8 = await limited({ total: 12, group: 5 }, () => sch(WED8, [...A30, ...B2])); const s8 = [await sum(A30), await sum(B2)]; const c8 = (await cuts()).slice(c0);
    chk("NK3S-3.8", "ครบเพดานรวม: ร้านเล็กได้ครบก่อน · ลง ERROR บอกจำนวนกฎที่เหลือ", r8 === 12 && same(s8, [10, 2]) && c8.length === 1 && c8[0].level === "ERROR" && /20 กฎใน 1 ร้าน/.test(c8[0].message) && c8[0].detail.includes(T), [r8, s8, c8]);
    const r9 = await limited({ perTenant: 15 }, () => sch(new Date(WED8.getTime() + 60_000), [...A30, ...B2])); const c9 = (await cuts()).slice(c0 + 1); const r10 = await sch(new Date(WED8.getTime() + 120_000), [...A30, ...B2]);
    chk("NK3S-3.9", "เพดานต่อร้าน + กวาดซ้ำในชั่วโมงเดียวกัน = ทำต่อจนครบ ทุกกฎครั้งเดียว · ทำครบแล้วไม่ลงบันทึก", r9 === 15 && r10 === 5 && (await runs([...A30, ...B2])).every((x) => x === 1) && c9.length === 1 && (await cuts()).length === c0 + 2, [r9, r10, await runs(A30), c9.length]);
    const r11 = await limited({ ms: 0, untimed: 3 }, () => sch(new Date(WED8.getTime() + HOUR * 24), A30)); 
    chk("NK3S-3.10", "หมดเวลา: ทำอย่างน้อยเท่าเดิมก่อนนาฬิกามีผล แล้วหยุดพร้อมบันทึก", r11 === 3 && (await cuts()).length === c0 + 3, [r11]);

    // กฎวันครบกำหนดกับการ์ดจำนวนมาก + ลำดับกฎ
    const Rd = await mkBoard("การ์ดเยอะ"); const L2 = (await P.kanbanLabel.create({ data: { ...A, boardId: Rd.id, name: "ต่อ", color: "BLUE", sortOrder: 1 } })).id as string;
    await P.kanbanCard.createMany({ data: Array.from({ length: 230 }, (_, i) => cardData(Rd, A, { dueAt: new Date(D("2027-01-06T10:00:00").getTime() + i * 1000) })) }); await mkCard(Rd, { dueAt: D("2027-01-06T10:00:00"), completedAt: new Date() }); await mkCard(Rd, { dueAt: D("2027-01-07T00:00:00") });
    const two = await mkRules([data(Rd, A, "DUE_DATE", { dueOffsetDays: 0 }), data(Rd, A, "DUE_DATE", { dueOffsetDays: 0, conditions: [{ field: "label", op: "has", value: Rd.label }], actions: [{ type: "add_label", params: { labelId: L2 } }] })]);
    const r12 = await dd(D("2027-01-06T03:00:00"), two); const labels = async (l: string) => P.kanbanCardLabel.count({ where: { labelId: l } }) as Promise<number>;
    chk("NK3S-3.11", "การ์ดเกิน 200 ใบต่อกฎได้ครบ · กฎที่สองเห็นผลของกฎแรกทุกใบ (ลำดับเดิม) · ใบที่เสร็จ/วันอื่นไม่โดน · คืนจำนวนกฎ", r12 === 2 && (await labels(Rd.label)) === 230 && (await labels(L2)) === 230 && same(await runs(two), [230, 230]), [r12, await labels(Rd.label), await labels(L2), await runs(two)]);
    const r13 = await dd(D("2027-01-06T22:00:00"), two);
    chk("NK3S-3.12", "กวาดซ้ำวันเดียวกัน = 0 ไม่มีการ์ดโดนซ้ำ", r13 === 0 && same(await runs(two), [230, 230]), [r13, await runs(two)]);

    // เพดานเท่าเดิมทุกรอบ: กฎท้ายแถวต้องได้คิวในรอบอื่น (เดิมเรียงเก่าสุดก่อนตลอดไป)
    const many: string[] = []; for (let i = 0; i < 5; i++) { const b = await mkBoard(`หมุน ${i}`); many.push(...(await mkRules(Array.from({ length: 6 }, () => data(b, A, "SCHEDULED", { scheduleCron: "0 8 * * *" }))))); }
    for (let day = 0; day < 10; day++) await limited({ perTenant: 12, group: 6 }, () => sch(new Date(WED8.getTime() + (30 + day) * DAY), many));
    chk("NK3S-3.14", "ครบเพดานทุกวัน: จุดเริ่มหมุน ไม่มีกฎไหนไม่ได้ทำเลย", (await runs(many)).every((x) => x > 0) && (await sum(many)) === 120, await runs(many));

    // โควตาของบอร์ด
    const Rq = await mkBoard("โควตา"); const qs = await mkRules(Array.from({ length: 3 }, () => data(Rq, A, "SCHEDULED", { scheduleCron: "0 8 * * *" }))); await P.automationRun.createMany({ data: Array.from({ length: 998 }, () => ({ tenantId: T, ruleId: "เดิม", status: "OK", boardId: Rq.id, createdAt: D("2027-01-02T00:00:00") })) }); await P.automationRun.updateMany({ where: { boardId: Rq.id }, data: { createdAt: D("2027-01-02T00:00:00") } });
    const cq = (await cuts()).length; const NOW2 = D("2027-01-06T08:00:00"); const wasRun = P.automationRun.create; P.automationRun.create = (a: Any) => wasRun.call(P.automationRun, { data: { ...a.data, createdAt: NOW2 } }); let r14: Any; try { r14 = await sch(NOW2, qs); } finally { P.automationRun.create = wasRun; }
    chk("NK3S-3.13", "ครบโควตาเดือนของบอร์ด = หยุดเหมือนเดิม ไม่นับว่าทำไม่ครบ", r14 === 2 && same(await runs(qs), [1, 1, 0]) && (await cuts()).length === cq, [r14, await runs(qs)]);
  });
} catch (e) {
  chk("NK3S-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3s")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3S-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3s =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
