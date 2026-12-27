// QC — บอร์ดงาน ใบ K3m (โครงการ native + API/MCP): อีเมลสรุปงานเฉพาะงานที่รับผิดชอบ/การ์ดที่กดติดตามเอง · ใบลาในปฏิทินของบอร์ด
// เกณฑ์: ledger/native-plan/kanban-briefs/K3m.md ข้อ ข ค (ข้อ ก อยู่ใน qc-kanban-native-k3l.mts) · โครงร้าน/ผู้เรียกเหมือน k3l
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่ผู้ช่วย/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3M-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/ร้านของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3m
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
// R1: เปิดทางอีเมลจริงของแอปด้วยคีย์ปลอม แล้วดักที่ `fetch` — ไม่มีอีเมลหรือ push ออกนอกเครื่อง (ทับคีย์จริงใน env ถ้ามี)
process.env.RESEND_API_KEY = "qc-not-a-real-key"; process.env.EMAIL_FROM = "qc@qc.invalid";
type Out = { to: string; text: string };
const net: { mail: Out[]; push: Out[] } = { mail: [], push: [] };
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(String(o?.body)); net.mail.push({ to: String(b.to), text: `${b.subject}\n${b.text}` }); return new Response("{}", { status: 200 }); }
  if (u.startsWith("https://exp.host/")) { const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) net.push.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
  return realFetch(url as Any, o as Any);
}) as typeof fetch;
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
/** ข้อหนึ่งล้มกลางทาง (op ยังไม่มี/รูปคำตอบเปลี่ยน) = แดงเฉพาะหัวข้อนั้น ไม่ลากทั้งชุด */
const section = async (id: string, title: string, run: () => Promise<void>) => {
  console.log(`\n── ${id} ${title} ──`);
  await cool();
  try { await run(); } catch (e) { chk(`NK3M-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3m")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3m-${rand}`;
const HIDDEN = `ลับ${rand}`;
const DAY = 86_400_000;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
/** เพดานอัตราเขียน 120/นาทีเป็นของจริง ไม่ใช่สิ่งที่ชุดนี้วัด */
const cool = async () => { for (const k of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }); };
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
  const { KANBAN_APP_ACCESS } = (await import("@/lib/modules/kanban/api/app-access" as string)) as Any;
  const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond" as string)) as Any;
  const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { SKILLS } = (await import("@/lib/ai/skills" as string)) as Any;
  const rem = (await import("@/lib/modules/kanban/reminders" as string)) as Any;
  const dig = (await import("@/lib/modules/kanban/digest" as string)) as Any;
  const { setUserPreferences } = (await import("@/lib/core/user-preferences" as string)) as Any;

  // ═══ ร้าน · คน · คีย์ ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3M-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYS2 = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: `บอร์ดงานสอง ${rand}` } })).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
  type P1 = { id: string; role: string; permissions: Any; unitAccess: string[]; tok: string; email: string };
  const who = {} as Record<string, P1>;
  const uid = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any, o: { tenantId?: string; name?: string | null; unitAccess?: string[] } = {}) => {
    const email = `${TAG}-${key}@qc.invalid`;
    const u = await P.user.create({ data: { email, name: o.name === undefined ? `คน ${key} ${rand}` : o.name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: o.tenantId ?? T, role, permissions, unitAccess: o.unitAccess ?? [], acceptedAt: new Date() } });
    who[key] = { id: u.id, role, permissions, unitAccess: o.unitAccess ?? [], email, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token }; uid[key] = u.id;
  };
  await mkPerson("owner", "OWNER", {}); // ผู้สร้างบอร์ด (เจ้าของร้าน)
  await mkPerson("owner2", "OWNER", {}); // เจ้าของร้านอีกคน ไม่มีชื่อในบอร์ดไหนเลย
  await mkPerson("adm", "STAFF", ALL); // ผู้ดูแลบอร์ด
  await mkPerson("rn", "STAFF", perms("kanban.board.read", "kanban.board.rename", "kanban.label.manage")); // ผู้ดูแลบอร์ด แต่ไม่มีสิทธิ์เก็บบอร์ด
  await mkPerson("ed", "STAFF", ALL); // ผู้แก้ไข สิทธิ์ครบ
  await mkPerson("mgr", "MANAGER", {}); // ผู้จัดการ: สิทธิ์ครบ แต่เป็นแค่ผู้ดูของบอร์ดกลาง
  await mkPerson("vw", "STAFF", ALL); // สิทธิ์ครบ ไม่อยู่ในบอร์ด
  await mkPerson("busy", "STAFF", ALL);
  await mkPerson("noname", "STAFF", ALL, { name: null });
  await mkPerson("hrr", "STAFF", { ...ALL, "hr.leave.read": true }); // ติ๊กดูใบลา
  await mkPerson("hrw", "STAFF", { ...ALL, "hr.*": true }); // ติ๊กงานบุคคลทั้งหมด
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const unit = async (n: string) => (await P.businessUnit.create({ data: { tenantId: T, name: `สาขา ${n} ${rand}`, type: "SHOP", slug: `${TAG}-${n}` } })).id as string;
  const [U1, U2] = [await unit("หนึ่ง"), await unit("สอง")];
  await mkPerson("mgrU", "MANAGER", {}, { unitAccess: [U1] }); // ผู้แก้ไขผ่านสาขา (ไม่มีชื่อในบอร์ด)
  await mkPerson("mgrX", "MANAGER", {}, { unitAccess: [U2] });
  const mkKey = async (scopes: string[]) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes, systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id); return { raw: k.rawKey as string }; };
  const KEYS: Record<string, { raw: string }> = { "คีย์อ่าน": await mkKey(expandBundles(["kanban-read"])), "คีย์แก้": await mkKey(expandBundles(["kanban-edit"])), "คีย์ผู้ดูแล": await mkKey(expandBundles(["kanban-admin"])), "คีย์แก้+เก็บ": await mkKey([...expandBundles(["kanban-edit"]), "kanban.board.delete"]) };

  // ═══ บอร์ด · การ์ด ═══
  type Board = { id: string; todo: string; doing: string; label: string; label2: string; name: string };
  const mkBoard = async (name: string, visibility: string, roles: Record<string, string> = {}, at: { tenantId: string; systemId: string } = { tenantId: T, systemId: SYS }): Promise<Board> => {
    const b = await P.kanbanBoard.create({ data: { ...at, name: `${name} ${rand}`, visibility, cardNoSeq: 1000 } });
    const col = async (n: string, position: string) => (await P.kanbanColumn.create({ data: { ...at, boardId: b.id, name: n, position } })).id as string;
    const lab = async (n: string, sortOrder: number) => (await P.kanbanLabel.create({ data: { ...at, boardId: b.id, name: n, color: "RED", sortOrder } })).id as string;
    await P.kanbanBoardMember.createMany({ data: Object.entries(roles).map(([n, role]) => ({ tenantId: at.tenantId, boardId: b.id, userId: uid[n]!, role })) });
    return { id: b.id, name: b.name, todo: await col("รอทำ", "a0"), doing: await col("กำลังทำ", "a1"), label: await lab("ด่วน", 0), label2: await lab("รอของ", 1) };
  };
  let no = 1;
  const mkCard = async (b: { id: string; todo: string }, o: Any = {}) => {
    const { people = [], labels = [], ...data } = o; no++;
    const c = await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, columnId: b.todo, title: `งาน ${no} ${rand}`, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, assigneeUserId: people[0] ? uid[people[0]] : null, ...data } });
    for (const n of people) await P.kanbanCardAssignee.create({ data: { cardId: c.id, userId: uid[n], tenantId: T, assignedAt: new Date(Date.now() - 3 * DAY) } });
    if (labels.length) await P.kanbanCardLabel.createMany({ data: labels.map((labelId: string) => ({ cardId: c.id, labelId, tenantId: T })) });
    return c.id as string;
  };
  const late = () => new Date(Date.now() - 2 * DAY);
  const follow = (n: string, targetType: string, targetId: string) => P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, targetType, targetId, userId: uid[n] } });

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text }; };
  const init = (method: string, headers: Record<string, string>, body: unknown) => {
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  /** ผู้เรียกตามชื่อ: ชื่อคีย์ = REST · ชื่อคน = ประตูแอป */
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => KEYS[n]
    ? shape(await v1[method](new Request(`http://x/api/v1/kanban${path}`, init(method, { authorization: `Bearer ${KEYS[n]!.raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }))
    : shape(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init(method, { authorization: `Bearer ${who[n]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, body)), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const mctx = (n: string) => ({ role: who[n]!.role, unitAccess: who[n]!.unitAccess, permissions: who[n]!.permissions });
  const prop = async (n: string, opId: string, params: Any, input: unknown): Promise<Res> => {
    const op = KANBAN_OPS.find((o) => o.id === opId); if (!op) return { status: 0, data: undefined, code: "no_op", text: "" };
    const v = validateOpInput(op, input); if (!v.ok) return { status: 422, data: undefined, code: "validation", msg: cut(v.details), text: "" };
    try { const r = await runOpAsActor(op, userActor(T, SYS, mctx(n), uid[n]), { input: v.input, params, requestId: TAG }); return { status: 200, data: r.data, text: JSON.stringify(r.data) }; }
    catch (e) { const m = mapError(e); return { status: m.status, data: undefined, code: m.code, msg: m.message_th, text: JSON.stringify(m) }; }
  };
  const tool = async (n: string | null, name: string, args: Any): Promise<Any> => runKanbanTool(T, name, args, { systemId: SYS, viewer: n ? { userId: uid[n], membership: mctx(n) } : null });
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });
  const ok = (r: Res) => r.status >= 200 && r.status < 300;
  const NONE = "nosuchid0000000000000000";
  const REASON = { confirm: true, reason: "ทดสอบ K3l" };
  const boardOf = (id: string) => P.kanbanBoard.findUnique({ where: { id } }) as Promise<Any>;
  const acts = (id: string, type: string) => P.kanbanActivity.count({ where: { boardId: id, type } }) as Promise<number>;
  /** จำนวนใบแจ้งของการ์ดนี้ต่อคน (หัวข้อเตือนกำหนดส่งเท่านั้น) */
  const OD = "เลยกำหนดส่งแล้ว"; const SOON = "ใกล้ถึงกำหนดส่ง";
  const slips = (cardId: string, title: string) => P.appNotification.findMany({ where: { tenantId: T, title, body: { contains: cardId } } }) as Promise<Any[]>;
  const nameOf = (id: string) => Object.keys(uid).find((k) => uid[k] === id) ?? id;
  const got = async (cardId: string, title = OD) => ((await slips(cardId, title)) as Any[]).map((s) => nameOf(s.recipientUserId)).sort();
  const sweepCards = async (fn: "sweepOverdue" | "sweepDueSoonReminders", cardIds: string[], now = new Date()) => { if (!String(rem[fn]).includes("cardIds")) throw new Error(`${fn} จำกัดการ์ดไม่ได้ — ไม่เรียก`); return rem[fn](now, { cardIds }) as Promise<number>; };
  type Mail = { to: string; subject: string; text: string };
  /** 🔴 โค้ดที่จำกัดร้านไม่ได้จะกวาดทุกร้านในฐานร่วม — ห้ามเรียก */
  const sweepMail = async (fn: "sweepKanbanEmailHourly" | "sweepKanbanDigest", now = new Date()): Promise<Mail[]> => { if (!String(dig[fn]).includes("onlyTenantId")) throw new Error(`${fn} จำกัดร้านไม่ได้ — ไม่เรียก`); const out: Mail[] = []; await dig[fn](now, { onlyTenantId: T, sendEmail: async (to: string, subject: string, text: string) => { out.push({ to, subject, text }); } }); return out; };
  const mailOf = (m: Mail[], n: string) => m.filter((x) => x.to === who[n]!.email);

  const memberOf = (n: string) => P.membership.findFirst({ where: { tenantId: T, userId: uid[n] } }) as Promise<Any>;
  /** ถอน/คืนสิทธิ์แบบที่ระบบทำจริง: แตะช่อง `acceptedAt` ช่องเดียว (คำสั่งเต็มใช้ที่ NK3M-2.3) */
  const setActive = (names: string[], on: boolean) => P.membership.updateMany({ where: { tenantId: T, userId: { in: names.map((n) => uid[n]) } }, data: { acceptedAt: on ? new Date() : null } });
  const invite = (b: { id: string }, n: string, role = "VIEWER") => P.kanbanBoardMember.create({ data: { tenantId: T, boardId: b.id, userId: uid[n], role } });
  const mirrorOf = (sourceId: string, b: { id: string; todo: string }, o: Any = {}) => mkCard(b, { mirrorOfId: sourceId, ...o });
  const soonAt = () => ({ dueAt: new Date(Date.now() + 3_600_000), reminderMinutesBefore: 120 });
  const tokenOf = (n: string) => `ExponentPushToken[${TAG}-${n}]`;
  /** ทุกใบในแอปของคนนี้ในร้านนี้ (ทุกหัวข้อ) */
  const inbox = (n: string) => P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid[n] }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  /** ทำให้คำสั่งของ prisma ล้มเมื่อ `hit` ตอบจริง — คืนของเดิมเสมอ · ใช้ของจริงของโมดูล (client ตัวเดียวกัน) */
  const broken = async <R,>(owner: Any, method: string, hit: (args: Any[]) => boolean, run: () => Promise<R>): Promise<{ out: R; hits: number }> => {
    const was = owner[method]; let hits = 0;
    owner[method] = (...a: Any[]) => { if (hit(a)) { hits++; return Promise.reject(Object.assign(new Error(`ล้มจำลอง สมชาย ${rand}`), { code: "P9999" })); } return was.apply(owner, a); };
    try { return { out: await run(), hits }; } finally { owner[method] = was; }
  };
  const opsRows = () => P.opsEvent.findMany({ where: { tenantId: { in: TENANTS }, source: "kanban.notice" } }) as Promise<Any[]>;

  // ═══ 1 อีเมลสรุปงาน ═══
  /** วันพุธ/จันทร์ถัดไป 12:00 ไทย — ไม่ขึ้นกับวันที่รันจริง (วันอาทิตย์ไม่มี "ภายในสัปดาห์นี้") */
  const nextDay = (dow: number) => { const d = new Date(); d.setUTCHours(5, 0, 0, 0); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== dow); return d; };
  const parts = (text: string) => { const out: Record<string, string[]> = {}; let at = ""; for (const l of text.split("\n")) { const h = /^(เลยกำหนดส่ง|ถึงกำหนดวันนี้|ถึงกำหนดภายในสัปดาห์นี้|เพิ่งได้รับมอบหมาย) \((\d+)\)$/.exec(l); if (h) { at = h[1]!; out[at] = []; } else if (l.startsWith("• ") && at) out[at]!.push(l.slice(2)); } return out; };
  const clean = async () => { await P.kanbanCard.updateMany({ where: { tenantId: T }, data: { status: "ARCHIVED" } }); await P.kanbanDigestSent.deleteMany({ where: { tenantId: T } }); await P.kanbanWatcher.deleteMany({ where: { tenantId: T } }); await P.appNotification.deleteMany({ where: { tenantId: T } }); };
  await section("1", "อีเมลสรุปงาน: เฉพาะงานที่รับผิดชอบ และการ์ดที่กดติดตามเอง", async () => {
    await clean(); const now = nextDay(3); const B = await mkBoard("สรุป", "TENANT", { adm: "ADMIN" }); const at4 = { over: new Date(now.getTime() - 2 * DAY), today: new Date(now.getTime() + 3_600_000), week: new Date(now.getTime() + 2 * DAY) };
    const tag = { over: "เลย", today: "วันนี้", week: "สัปดาห์" }; const c = {} as Record<string, string>; for (const k of ["over", "today", "week"] as const) c[k] = await mkCard(B, { people: ["ed"], dueAt: at4[k], title: `${tag[k]} ${rand}` });
    c.fresh = await mkCard(B, { title: `มอบใหม่ ${rand}` }); await P.kanbanCardAssignee.create({ data: { cardId: c.fresh, userId: uid.ed, tenantId: T, assignedAt: new Date(now.getTime() - 3_600_000) } });
    await follow("busy", "COLUMN", B.todo); await follow("mgr", "BOARD", B.id); for (const k of ["over", "today", "week"]) await follow("vw", "CARD", c[k]!); await follow("adm", "BOARD", B.id); await follow("adm", "COLUMN", B.todo); await follow("adm", "CARD", c.today!); await follow("ed", "BOARD", B.id);
    const m = await sweepMail("sweepKanbanDigest", now); const of = (n: string) => mailOf(m, n).map((x) => parts(x.text)); const row = (t: string) => `${t} ${rand} — ${B.name}`; const three = { "เลยกำหนดส่ง": [row("เลย")], "ถึงกำหนดวันนี้": [row("วันนี้")], "ถึงกำหนดภายในสัปดาห์นี้": [row("สัปดาห์")] };
    chk("NK3M-1.1", "ผู้รับผิดชอบได้ครบสี่หมวด · ผู้ติดตามการ์ดใบนั้นได้สามหมวด (ไม่ใช่ผู้รับมอบ)", same(of("ed"), [{ ...three, "เพิ่งได้รับมอบหมาย": [row("มอบใหม่")] }]) && same(of("vw"), [three]), [of("ed"), of("vw")]);
    chk("NK3M-1.2", "ติดตามคอลัมน์อย่างเดียว หรือบอร์ดอย่างเดียว = ไม่มีฉบับ (ไม่ส่งฉบับเปล่า ไม่สร้างหลักฐาน)", of("busy").length === 0 && of("mgr").length === 0 && (await P.kanbanDigestSent.count({ where: { tenantId: T, userId: { in: [uid.busy, uid.mgr, uid.owner] } } })) === 0, [of("busy"), of("mgr")]);
    chk("NK3M-1.3", "ติดตามทั้งบอร์ด คอลัมน์ และการ์ดหนึ่งใบ = ได้เฉพาะใบนั้น · หัวเรื่องนับตามฉบับ · เจ้าของร้านที่ไม่เกี่ยวไม่ได้", same(of("adm"), [{ "ถึงกำหนดวันนี้": [row("วันนี้")] }]) && /เลยกำหนด 0 · วันนี้ 1$/.test(mailOf(m, "adm")[0]?.subject ?? "") && of("owner").length === 0 && m.length === 3, [of("adm"), m.map((x) => [x.to, x.subject])]);
    await setUserPreferences(uid.busy, { kanbanDigest: "WEEKLY" }); await setUserPreferences(uid.vw, { kanbanDigest: "WEEKLY" }); await setUserPreferences(uid.ed, { kanbanDigest: "OFF" }); await P.kanbanDigestSent.deleteMany({ where: { tenantId: T } }); const mon = nextDay(1); await P.kanbanCard.update({ where: { id: c.today }, data: { dueAt: new Date(mon.getTime() + 3_600_000) } }); const w = await sweepMail("sweepKanbanDigest", mon); const again = await sweepMail("sweepKanbanDigest", mon); const wd = await sweepMail("sweepKanbanDigest", new Date(mon.getTime() + DAY));
    chk("NK3M-1.4", "รายสัปดาห์ใช้ขอบเขตเดียวกัน: ผู้ติดตามการ์ดได้ ผู้ติดตามคอลัมน์ไม่ได้ · ปิดรับ = ไม่ได้ · ส่งซ้ำรอบเดิมไม่ได้ · วันอื่นไม่ส่งรายสัปดาห์", mailOf(w, "vw").length === 1 && mailOf(w, "busy").length === 0 && mailOf(w, "ed").length === 0 && again.length === 0 && mailOf(wd, "vw").length === 0, [w.map((x) => x.to), again.length, wd.map((x) => x.to)]);
    for (const n of ["busy", "vw", "ed"]) await setUserPreferences(uid[n], { kanbanDigest: "DAILY" });
  });

  await section("2", "อีเมลสรุปงาน: เงื่อนไขเดิมยังอยู่", async () => {
    await clean(); const now = nextDay(3); const due = new Date(now.getTime() + 3_600_000); const H = await mkBoard(HIDDEN, "PRIVATE", { adm: "ADMIN" }); const A = await mkBoard("พัก", "TENANT", {}); const B = await mkBoard("งานคน", "TENANT", {});
    const x = await mkCard(H, { people: ["ed"], dueAt: due, title: `ปิด ${rand}` }); await follow("vw", "CARD", x); await mkCard(A, { people: ["ed"], dueAt: due, title: `คลัง ${rand}` }); await P.kanbanBoard.update({ where: { id: A.id }, data: { status: "ARCHIVED" } }); await mkCard(B, { people: ["ed"], dueAt: due, title: `เสร็จ ${rand}`, completedAt: new Date() });
    const hr = await mkCard(B, { people: ["ed"], dueAt: due, title: `สมชาย ลาป่วย ${rand}`, sourceKey: `hrleave:m${rand}` }); await follow("vw", "CARD", hr); await follow("owner", "CARD", hr); await follow("busy", "CARD", hr); await setActive(["busy"], false);
    const m = await sweepMail("sweepKanbanDigest", now); await setActive(["busy"], true); const all = m.map((v) => v.text).join("\n"); chk("NK3M-2.1", "การ์ดงานบุคคลใช้คำกลางกับทุกคนรวมเจ้าของร้าน · คนถูกถอนสิทธิ์ไม่ได้ · บอร์ดที่เปิดไม่ได้ บอร์ดในคลัง งานเสร็จแล้ว ไม่อยู่ในฉบับ", same(m.map((v) => Object.keys(who).find((n) => who[n]!.email === v.to)).sort(), ["ed", "owner", "vw"]) && m.every((v) => same(parts(v.text), { "ถึงกำหนดวันนี้": [`การ์ดงานบุคคล — ${B.name}`] })) && !["สมชาย", "ปิด ", "คลัง ", "เสร็จ ", HIDDEN].some((t) => all.includes(t)), m.map((v) => [v.to, parts(v.text)]));
  });

  await section("3", "ข่าวอื่นของผู้ติดตามคอลัมน์/บอร์ดคงเดิม", async () => {
    await clean(); const B = await mkBoard("ข่าว", "TENANT", { adm: "ADMIN" }); const c = await mkCard(B, { title: `ข่าว ${rand}` }); await follow("busy", "COLUMN", B.todo); await follow("mgr", "BOARD", B.id);
    const r = [await go("adm")("POST", `/cards/${c}/comments`, { body: `ความเห็น ${rand}` }), await go("adm")("POST", `/cards/${c}/move`, { toColumnId: B.doing }), await go("adm")("DELETE", `/cards/${c}`, REASON)]; const titles = async (n: string) => ((await inbox(n)) as Any[]).map((x) => x.title); const [tb, tm] = [await titles("busy"), await titles("mgr")]; const h = await sweepMail("sweepKanbanEmailHourly");
    chk("NK3M-3.1", "ผู้ติดตามบอร์ดยังได้ความเห็น ย้าย เก็บ · ผู้ติดตามคอลัมน์ยังได้ความเห็น (ย้ายออกจากคอลัมน์แล้วไม่ได้ — เดิม) · อีเมลรายชั่วโมงของข่าวพวกนี้ยังออก", r.every(ok) && tm.length === 3 && tb.length === 1 && tb[0]!.includes("ความเห็น") && mailOf(h, "busy").length === 1 && mailOf(h, "mgr").length === 1 && mailOf(h, "mgr")[0]!.text.includes(c), [r.map(why), tb, tm, h.map((x) => x.to)]);
  });

  // ═══ 4 ใบลาในปฏิทินของบอร์ด ═══
  await section("4", "ปฏิทินของบอร์ด + งานจากระบบอื่น: ใบลาเห็นเฉพาะผู้มีสิทธิ์งานบุคคล", async () => {
    const HR = (await createSystem(T, "HR", `งานบุคคล ${rand}`)).id as string; const B = await mkBoard("ปฏิทิน", "TENANT", { adm: "ADMIN", hrr: "VIEWER", hrw: "VIEWER" }); await mkCard(B, { dueAt: new Date(), title: `ในบอร์ด ${rand}` }); const day = (d: number) => new Date(new Date(Date.now() + d * DAY).toISOString().slice(0, 10)); const NAME = `พนักงานลับ ${rand}`;
    for (const [type, u] of [["SICK", U1], ["VACATION", U2], ["OTHER", null]] as [string, string | null][]) { const e = await P.hrEmployee.create({ data: { tenantId: T, systemId: HR, name: `${NAME} ${type}`, unitId: u } }); await P.hrLeave.create({ data: { tenantId: T, systemId: HR, employeeId: e.id, type, fromDate: day(0), toDate: day(1), status: "APPROVED" } }); }
    const range = { from: new Date(Date.now() - 3 * DAY).toISOString(), to: new Date(Date.now() + 3 * DAY).toISOString() }; const q = (ext = "&includeExternal=true") => `/boards/${B.id}/calendar?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}${ext}`;
    const leaves = (r: Res) => [...new Set((Object.values(r.data?.days ?? {}).flatMap((d: Any) => d.external ?? []) as Any[]).filter((x) => x.kind === "HR_LEAVE").map((x) => x.title as string))].sort(); const ALL3 = [`ลาป่วย — ${NAME} SICK`, `ลาพักร้อน — ${NAME} VACATION`, `ลาอื่น ๆ — ${NAME} OTHER`].sort();
    const seen: Any = {}; for (const n of ["owner", "mgr", "hrr", "hrw", "mgrU"]) { const r = await go(n)("GET", q()); seen[n] = [r.status, leaves(r)]; } chk("NK3M-4.1", "ผู้มีสิทธิ์ (เจ้าของร้าน · ผู้จัดการ · พนักงานที่ติ๊กดูใบลา หรือติ๊กงานบุคคลทั้งหมด) เห็นชื่อและประเภทเหมือนเดิม · ผู้จัดการสาขาเห็นเฉพาะสาขาตัวเอง", ["owner", "mgr", "hrr", "hrw"].every((n) => same(seen[n], [200, ALL3])) && same(seen.mgrU, [200, [ALL3.find((t) => t.includes("SICK"))]]), seen);
    const bad: Any[] = []; const blind = (r: Res) => ok(r) && r.text.includes(`ในบอร์ด ${rand}`) && leaves(r).length === 0 && !r.text.includes(NAME) && !/ลาป่วย|ลาพักร้อน|ลากิจ|ลาอื่น|HR_LEAVE/.test(r.text); for (const n of ["adm", "vw", "คีย์อ่าน", "คีย์ผู้ดูแล"]) { const r = await go(n)("GET", q()); if (!blind(r)) bad.push([n, why(r), leaves(r)]); } for (const n of ["adm", "vw"]) { const r = await prop(n, "boards.calendar", { id: B.id }, { ...range, includeExternal: "true" }); if (!blind(r)) bad.push([`ข้อเสนอ ${n}`, why(r), leaves(r)]); }
    chk("NK3M-4.2", "ไม่มีสิทธิ์งานบุคคล (ผู้ดูแลบอร์ดสิทธิ์บอร์ดงานครบ · พนักงาน · คีย์ REST · ทางข้อเสนอ): ไม่ได้แถวใบลาเลย ไม่มีชื่อ ไม่มีประเภท", bad.length === 0, bad);
    const plain = await go("owner")("GET", q("")); const sys = [await go("owner")("GET", `/calendar?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`), await go("vw")("GET", `/calendar?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`)]; chk("NK3M-4.3", "ไม่ขอระบบอื่น = ไม่มีใบลา แม้เป็นเจ้าของร้าน · ปฏิทินงานรวมทุกบอร์ดไม่มีรายการระบบอื่น", blind(plain) && sys.every(blind), [why(plain), sys.map((r) => [why(r), cut(r.text, 200)])]);
    const { KANBAN_RISK } = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any; const omit = KANBAN_RISK.rows["boards.calendar"]?.toolInput?.omit; chk("NK3M-4.4", "เครื่องมือของผู้ช่วยขอรายการระบบอื่นไม่ได้ (ตัดช่อง includeExternal)", same(omit, ["includeExternal"]), omit);
  });
} catch (e) {
  chk("NK3M-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3m")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK3M-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3m =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
