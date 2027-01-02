// QC — บอร์ดงาน ใบ K3k (โครงการ native + API/MCP): มติเจ้าของ 3 ข้อ — ใครได้เตือนเลยกำหนด · เก็บ/กู้บอร์ด + รายการบอร์ดในคลัง · ลบป้าย
// เกณฑ์: ledger/native-plan/kanban-briefs/K3k.md · รอบแก้ R1 (หัวข้อ 10–16) = K3k-review.md · R2 (หัวข้อ 17–18) = มติเจ้าของ "เฉพาะคนที่ติดตามการ์ดใบนั้น"
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่ผู้ช่วย/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3K-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/ร้านของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3k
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
  try { await run(); } catch (e) { chk(`NK3K-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3k")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3k-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3K-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  const REASON = { confirm: true, reason: "ทดสอบ K3k" };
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
  /** ถอน/คืนสิทธิ์แบบที่ระบบทำจริง: แตะช่อง `acceptedAt` ช่องเดียว (คำสั่งเต็มใช้ที่ NK3K-2.3) */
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

  // ═══ 1 ใครได้เตือนเลยกำหนด ═══
  await section("1", "เลยกำหนด: ผู้รับผิดชอบกับผู้ติดตามที่ยังเปิดการ์ดได้", async () => {
    const made = await go("owner")("POST", "/boards", { name: `เจ้าของสร้าง ${rand}` }); const g = await go("owner")("GET", `/boards/${made.data?.id}`); const B = { id: made.data.id as string, todo: g.data.columns[0].id as string, doing: g.data.columns[1].id as string };
    await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["busy", "VIEWER"]].map(([n, role]) => ({ tenantId: T, boardId: B.id, userId: uid[n!], role })) });
    const listed = await P.kanbanBoardMember.findFirst({ where: { boardId: B.id, userId: uid.owner } });
    chk("NK3K-1.0", "ตัวตั้ง: เจ้าของร้านที่สร้างบอร์ดเปล่ามีชื่อเป็นผู้ดูแลในรายชื่อ (เหตุที่เคยได้ใบเตือน)", listed?.role === "ADMIN", listed);
    const a = await mkCard(B, { people: ["ed"], dueAt: late() }); await follow("busy", "CARD", a);
    const none = await mkCard(B, { dueAt: late() });
    const own = await mkCard(B, { people: ["owner"], dueAt: late() }); await follow("owner", "CARD", own); // รับผิดชอบ + ติดตาม = ใบเดียว
    const fin = await mkCard(B, { people: ["ed"], dueAt: late(), completedAt: new Date() });
    const n = await sweepCards("sweepOverdue", [a, none, own, fin]);
    chk("NK3K-1.1", "ผู้รับผิดชอบได้ · ผู้ติดตามได้ · เจ้าของร้านผู้สร้างบอร์ดและผู้ดูแลบอร์ดที่ไม่เกี่ยวไม่ได้", same(await got(a), ["busy", "ed"]), await got(a));
    chk("NK3K-1.2", "การ์ดไม่มีใครรับและไม่มีใครติดตาม = ไม่มีใครได้ใบ แต่เหตุการณ์ยังออก (กฎ/เว็บฮุคเดิม) · เสร็จแล้วไม่เตือน", same(await got(none), []) && n === 3 && (await P.outboxEvent.count({ where: { tenantId: T, type: "kanban.card.overdue", payload: { path: ["cardId"], equals: none } } })) === 1 && same(await got(fin), []), [n, await got(none), await got(fin)]);
    chk("NK3K-1.3", "เจ้าของร้านที่รับผิดชอบเอง (และติดตามด้วย) ได้ใบเดียว", same(await got(own), ["owner"]), await got(own));
    const again = await sweepCards("sweepOverdue", [a, none, own, fin]); chk("NK3K-1.4", "รันซ้ำวันเดียวกัน = ไม่เพิ่ม", again === 0 && same(await got(a), ["busy", "ed"]), again);
    const w = await mkCard(B, { dueAt: late() }); const w2 = await mkCard({ id: B.id, todo: B.doing }, { dueAt: late() }); await follow("owner", "BOARD", B.id); await follow("ed", "COLUMN", B.doing); await sweepCards("sweepOverdue", [w, w2]);
    chk("NK3K-1.5", "R2: ติดตามแค่บอร์ด/คอลัมน์ = ไม่ได้ใบเลยกำหนด แม้เป็นเจ้าของร้าน", same(await got(w), []) && same(await got(w2), []), [await got(w), await got(w2)]);
  });

  await section("2", "เปิดการ์ดไม่ได้แล้ว = ไม่ได้ใบเตือน", async () => {
    const B = await mkBoard("ปิดทีหลัง", "TENANT", { adm: "ADMIN", ed: "EDITOR" });
    const c = await mkCard(B, { people: ["ed", "vw"], dueAt: late(), title: `ชื่อลับ ${rand}` }); await follow("busy", "CARD", c); await sweepCards("sweepOverdue", [c]);
    const open = await got(c); const shut = await go("adm")("PATCH", `/boards/${B.id}`, { visibility: "PRIVATE" }); await sweepCards("sweepOverdue", [c], new Date(Date.now() + DAY)); const after = await got(c);
    chk("NK3K-2.1", "บอร์ดเปิดทั้งร้าน: ได้ทุกคน · ปิดเป็นเฉพาะสมาชิกแล้ววันถัดไป: ผู้รับผิดชอบและผู้ติดตามที่เปิดไม่ได้ไม่ได้อีก · คนที่ยังอยู่ได้ต่อ", same(open, ["busy", "ed", "vw"]) && ok(shut) && same(after, ["busy", "ed", "ed", "vw"]), [open, why(shut), after]);
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.vw, role: "VIEWER" } }); await sweepCards("sweepOverdue", [c], new Date(Date.now() + 2 * DAY)); chk("NK3K-2.2", "เชิญกลับเข้าบอร์ด = ได้เหมือนเดิม", (await got(c)).filter((x) => x === "vw").length === 2, await got(c));
    const g = await mkCard(B, { people: ["ed", "noname"], dueAt: late() }); await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.noname, role: "EDITOR" } }); const staffSvc = (await import("@/lib/staff/service" as string)) as Any; const target = { tenantId: T, actorUserId: uid.owner, membershipId: (await memberOf("noname")).id }; 
    // Prisma client ของ worktree ที่เก่ากว่า schema ทำให้คำสั่งจริงล้มทั้งธุรกรรม (ไม่ถอน) ⇒ เขียนช่องเดียวกับที่คำสั่งนั้นเขียน แล้วพิมพ์บอกว่าใช้ทางไหน
    const cut0 = await staffSvc.revokeStaffAccess(target).catch(async (e: Error) => { if (!/Unknown argument/.test(e.message)) throw e; await setActive(["noname"], false); console.log("  (NK3K-2.3: Prisma client เก่า — ใช้การเขียน acceptedAt ตรง ๆ แทน revokeStaffAccess)"); return { ok: true, direct: true }; }); const row0 = await memberOf("noname"); await sweepCards("sweepOverdue", [g]); const gg = await got(g); const back0 = await staffSvc.restoreStaffAccess(target);
    chk("NK3K-2.3", "ถูกถอนสิทธิ์แบบที่ระบบทำจริง (`revokeStaffAccess` = `acceptedAt` เป็น null · แถวสมาชิกภาพ บทบาท สิทธิ์ และชื่อบนการ์ด/บอร์ดยังอยู่) = ไม่ได้", cut0.ok && back0.ok && !!row0 && row0.acceptedAt === null && same(row0.permissions, ALL) && same(gg, ["ed"]), [cut0, back0, row0?.acceptedAt, gg]);
    const soon = { dueAt: new Date(Date.now() + 3_600_000), reminderMinutesBefore: 120 }; const s1 = await mkCard(B, { ...soon, people: ["ed", "mgr"] }); await follow("vw", "CARD", s1); const s2 = await mkCard(B, { ...soon, createdById: uid.ed }); const s3 = await mkCard(B, { ...soon, createdById: uid.mgr }); const s4 = await mkCard(B, { ...soon, people: ["mgr"], createdById: uid.ed }); await sweepCards("sweepDueSoonReminders", [s1, s2, s3, s4]);
    chk("NK3K-2.4", "\"ใกล้ถึงกำหนด\": ผู้รับผิดชอบ (ไม่มีเลย = ผู้สร้าง) + คนที่ติดตามการ์ด (R2) แต่คนที่เปิดการ์ดไม่ได้ไม่ได้ใบ", same([await got(s1, SOON), await got(s2, SOON), await got(s3, SOON), await got(s4, SOON)], [["ed", "vw"], ["ed"], [], []]), [await got(s1, SOON), await got(s2, SOON), await got(s3, SOON), await got(s4, SOON)]);
  });

  await section("3", "การ์ดงานบุคคลไม่หลุดชื่อ", async () => {
    const B = await mkBoard("งานบุคคล", "TENANT", { adm: "ADMIN", ed: "EDITOR" }); const SECRET = `สมชาย ลาป่วย ${rand}`;
    const hr = await mkCard(B, { people: ["ed"], dueAt: late(), title: `หาคนแทน: ${SECRET}`, sourceType: "AUTOMATION", sourceKey: `hrleave:${rand}` }); const copy = await mkCard(B, { people: ["ed"], dueAt: late(), title: `${SECRET} (สำเนา)` }); await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: copy, type: "CARD_CREATED", data: { duplicatedFromCardId: hr } } });
    const plain = await mkCard(B, { people: ["ed"], dueAt: late(), title: `สั่งของ ${rand}` }); const near = await mkCard(B, { people: ["ed"], dueAt: new Date(Date.now() + 3_600_000), reminderMinutesBefore: 120, title: `คืนเครื่อง ${SECRET}`, sourceKey: `hrtask:${rand}` }); for (const id of [hr, copy, plain]) await follow("busy", "CARD", id);
    await sweepCards("sweepOverdue", [hr, copy, plain]); await sweepCards("sweepDueSoonReminders", [near]); const rows = [...(await slips(hr, OD)), ...(await slips(copy, OD)), ...(await slips(near, SOON))]; const pr = await slips(plain, OD);
    chk("NK3K-3.1", "ใบเตือนของการ์ดงานบุคคล (ตัวจริง · สำเนา · ใกล้กำหนด) ยังถึงคนที่ควรได้ แต่ไม่มีชื่อการ์ด · การ์ดทั่วไปยังมีชื่อ", rows.length === 5 && !JSON.stringify(rows).includes("สมชาย") && !JSON.stringify(rows).includes("ลาป่วย") && rows.every((r) => r.body.includes("?card=")) && pr.length === 2 && pr.every((r) => r.body.includes(`สั่งของ ${rand}`)), rows.map((r) => r.body));
    const m = await sweepMail("sweepKanbanDigest"); const e = mailOf(m, "ed"); chk("NK3K-3.2", "อีเมลสรุปงาน: นับการ์ดงานบุคคลแต่ไม่บอกชื่อ · การ์ดทั่วไปมีชื่อ", e.length === 1 && e[0]!.text.includes(`สั่งของ ${rand}`) && !m.some((x) => x.text.includes("สมชาย")) && /งานบุคคล/.test(e[0]!.text), e.map((x) => x.text));
    const h = await sweepMail("sweepKanbanEmailHourly"); chk("NK3K-3.3", "อีเมลรายชั่วโมงก็ไม่มีชื่อ", mailOf(h, "busy").length === 1 && !h.some((x) => x.text.includes("สมชาย")), h.map((x) => [x.to, x.text.slice(0, 200)]));
  });

  await section("4", "อีเมลสรุป", async () => {
    await P.kanbanDigestSent.deleteMany({ where: { tenantId: T } }); await P.appNotification.deleteMany({ where: { tenantId: T } });
    const B = await mkBoard("สรุป", "PRIVATE", { owner: "ADMIN", adm: "ADMIN", ed: "EDITOR", busy: "VIEWER" }); const t1 = `ใบสรุป ${rand}`; const c = await mkCard(B, { people: ["ed", "vw"], dueAt: late(), title: t1 }); await follow("busy", "CARD", c);
    const m = await sweepMail("sweepKanbanDigest"); const has = (n: string) => mailOf(m, n).some((x) => x.text.includes(t1));
    chk("NK3K-4.1", "สรุปรายวัน: ผู้รับผิดชอบกับผู้ติดตามเห็นงานนี้ · เจ้าของร้าน ผู้ดูแล และผู้รับผิดชอบที่เปิดบอร์ดไม่ได้ไม่เห็น", has("ed") && has("busy") && !["owner", "owner2", "adm", "vw", "mgr"].some(has), m.filter((x) => x.text.includes(t1)).map((x) => x.to));
    await sweepCards("sweepOverdue", [c]); const before = await got(c); await P.kanbanBoardMember.deleteMany({ where: { boardId: B.id, userId: uid.busy } }); await P.appNotification.create({ data: { tenantId: T, recipientUserId: uid.busy, title: "ได้รับมอบหมายงาน", body: `อีกเรื่อง ${rand} · ดูงาน /app/sys/${SYS}/kanban/b/${B.id}?card=${c}` } });
    const h = await sweepMail("sweepKanbanEmailHourly"); const hb = mailOf(h, "busy");
    chk("NK3K-4.2", "ใบเตือนออกไปแล้ว แต่ถูกเอาออกจากบอร์ดก่อนรอบอีเมล: ไม่ส่งชื่อการ์ดทางอีเมล · ใบเรื่องอื่นยังส่ง · คนที่ยังเปิดได้ได้ตามปกติ", same(before, ["busy", "ed"]) && hb.length === 1 && !hb[0]!.text.includes(t1) && hb[0]!.text.includes(`อีกเรื่อง ${rand}`) && mailOf(h, "ed").some((x) => x.text.includes(t1)), [before, h.map((x) => [x.to, x.text.slice(0, 160)])]);
    const h2 = await sweepMail("sweepKanbanEmailHourly"); chk("NK3K-4.3", "ใบที่ไม่ส่งไม่ค้างเป็นรอบถัดไป", h2.length === 0, h2);
    await setUserPreferences(uid.ed, { kanbanEmailMode: "OFF", kanbanDigest: "OFF" }); const c2 = await mkCard(B, { people: ["ed"], dueAt: late(), title: `ปิดเมล ${rand}` }); await sweepCards("sweepOverdue", [c2]); const mm = [...(await sweepMail("sweepKanbanEmailHourly")), ...(await sweepMail("sweepKanbanDigest", new Date(Date.now() + DAY)))];
    chk("NK3K-4.4", "คนที่ปิดอีเมลไว้: ยังได้ใบในแอป ไม่ได้อีเมล (ความหมายเดิมของการตั้งค่า)", same(await got(c2), ["ed"]) && mailOf(mm, "ed").length === 0, [await got(c2), mm.map((x) => x.to)]);
  });

  // ═══ 5 เก็บ / กู้บอร์ด ═══
  const ROLES = { adm: "ADMIN", rn: "ADMIN", ed: "EDITOR", busy: "VIEWER" };
  /** บอร์ดเปิดทั้งร้าน: ทุกคนมองเห็น ⇒ ปฏิเสธ = 403 ล้วน */
  const CALLERS: [string, boolean][] = [["owner", true], ["owner2", true], ["adm", true], ["rn", false], ["ed", false], ["busy", false], ["mgr", false], ["vw", false], ["คีย์อ่าน", false], ["คีย์แก้", false], ["คีย์แก้+เก็บ", false], ["คีย์ผู้ดูแล", true]];
  await section("5", "เก็บ/กู้บอร์ด: บทบาท × ทาง", async () => {
    const bad: Any[] = []; let n = 0;
    const setStatus = (id: string, status: string) => P.kanbanBoard.update({ where: { id }, data: { status, archivedAt: status === "ARCHIVED" ? new Date() : null } });
    const B = await mkBoard("เก็บกู้", "TENANT", ROLES);
    for (const [c, may] of CALLERS) for (const way of KEYS[c] ? ["direct"] : ["direct", "prop"]) {
      await cool(); n += 2;
      await setStatus(B.id, "ACTIVE"); const a = way === "prop" ? await prop(c, "boards.archive", { id: B.id }, { reason: "ทดสอบ K3k" }) : await go(c)("DELETE", `/boards/${B.id}`, REASON); const s1 = (await boardOf(B.id)).status;
      await setStatus(B.id, "ARCHIVED"); const r = way === "prop" ? await prop(c, "boards.restore", { id: B.id }, {}) : await go(c)("POST", `/boards/${B.id}/restore`); const s2 = (await boardOf(B.id)).status;
      if (ok(a) !== may || s1 !== (may ? "ARCHIVED" : "ACTIVE") || (!may && a.status !== 403)) bad.push(["เก็บ", c, way, why(a), s1]);
      if (ok(r) !== may || s2 !== (may ? "ACTIVE" : "ARCHIVED") || (!may && r.status !== 403)) bad.push(["กู้", c, way, why(r), s2]);
    }
    chk("NK3K-5.1", `เก็บ = กู้ = ผู้ดูแลบอร์ดที่มีสิทธิ์เก็บ + เจ้าของร้าน (+คีย์ผู้ดูแล) ทุกทาง · ที่เหลือ 403 ไม่มีอะไรเปลี่ยน (${n} คู่)`, bad.length === 0, bad);
    const H = await mkBoard(HIDDEN, "PRIVATE", { adm: "ADMIN" }); await setStatus(H.id, "ARCHIVED"); const Z = await mkBoard("ร้านอื่น", "TENANT", {}, { tenantId: TB, systemId: SYSB }); await setStatus(Z.id, "ARCHIVED"); const S2 = await mkBoard("ระบบสอง", "TENANT", {}, { tenantId: T, systemId: SYS2 }); await setStatus(S2.id, "ARCHIVED"); const leak: Any[] = [];
    for (const c of ["ed", "mgr", "vw"]) { const f = [await go(c)("POST", `/boards/${NONE}/restore`), await prop(c, "boards.restore", { id: NONE }, {}), await go(c)("DELETE", `/boards/${NONE}`, REASON)]; const h = [await go(c)("POST", `/boards/${H.id}/restore`), await prop(c, "boards.restore", { id: H.id }, {}), await go(c)("DELETE", `/boards/${H.id}`, REASON)]; h.forEach((x, i) => { if (x.status !== 404 || f[i]!.status !== 404 || x.msg !== f[i]!.msg || x.text.includes(HIDDEN)) leak.push([c, i, why(x), why(f[i]!)]); }); }
    for (const c of ["owner", "คีย์ผู้ดูแล"]) for (const id of [Z.id, S2.id]) { const x = await go(c)("POST", `/boards/${id}/restore`); if (x.status !== 404) leak.push([c, why(x)]); }
    chk("NK3K-5.2", "บอร์ดลับในคลัง/ร้านอื่น/ระบบอื่น = 404 ข้อความเดียวกับไม่มีจริง ไม่บอกชื่อ · ยังอยู่ในคลัง", leak.length === 0 && (await Promise.all([H, Z, S2].map((x) => boardOf(x.id)))).every((x) => x.status === "ARCHIVED"), leak);
    const L = await mkBoard("ใช้งานอยู่", "TENANT", ROLES); const s0 = await boardOf(L.id); const r0 = [await go("adm")("POST", `/boards/${L.id}/restore`), await go("คีย์ผู้ดูแล")("POST", `/boards/${L.id}/restore`), await prop("owner", "boards.restore", { id: L.id }, {})];
    chk("NK3K-5.3", "กู้บอร์ดที่ไม่ได้อยู่ในคลัง = สำเร็จ ไม่เขียนอะไร ไม่มีประวัติ (`changed: false`)", r0.every((x) => ok(x) && x.data.status === "ACTIVE" && x.data.changed === false) && same(await boardOf(L.id), s0) && (await acts(L.id, "BOARD_UPDATED")) === 0, [r0.map((x) => [why(x), x.data]), await acts(L.id, "BOARD_UPDATED")]);
    const c1 = await mkCard(L, { people: ["ed"] }); const a1 = await go("adm")("DELETE", `/boards/${L.id}`, REASON); const at1 = (await boardOf(L.id)).archivedAt; await new Promise((x) => setTimeout(x, 20)); const a2 = await go("owner")("DELETE", `/boards/${L.id}`, REASON);
    chk("NK3K-5.4", "เก็บซ้ำ = สำเร็จ แต่เวลาและคนที่เก็บยังเป็นของครั้งแรก", ok(a1) && a1.data.changed === true && ok(a2) && a2.data.changed === false && same((await boardOf(L.id)).archivedAt, at1) && (await acts(L.id, "BOARD_ARCHIVED")) === 1, [why(a1), a1.data, why(a2), a2.data, await acts(L.id, "BOARD_ARCHIVED")]);
    const race = await Promise.all(Array.from({ length: 4 }, (_, i) => go(i % 2 ? "adm" : "owner")("POST", `/boards/${L.id}/restore`))); const back = await go("ed")("GET", `/boards/${L.id}`);
    chk("NK3K-5.5", "กู้พร้อมกัน 4 คำขอ: สำเร็จครบ ประวัติแถวเดียว · บอร์ดกลับมาพร้อมคอลัมน์ การ์ด และสมาชิกเดิม", race.every(ok) && race.filter((x) => x.data.changed).length === 1 && (await acts(L.id, "BOARD_UPDATED")) === 1 && back.data?.role === "EDITOR" && back.data.columns.length === 2 && back.text.includes(c1), [race.map((x) => [why(x), x.data]), await acts(L.id, "BOARD_UPDATED"), why(back)]);
  });

  await section("6", "รายการบอร์ดในคลัง", async () => {
    await P.kanbanBoard.updateMany({ where: { tenantId: T }, data: { status: "ACTIVE", archivedAt: null } });
    const names = ["ก", "ข", "ค", "ง"]; const A1 = await mkBoard(names[0]!, "TENANT", ROLES); const A2 = await mkBoard(`${HIDDEN}ข`, "PRIVATE", { ed: "ADMIN" }); const A3 = await mkBoard(names[2]!, "PRIVATE", { adm: "ADMIN", ed: "EDITOR", noname: "ADMIN" }); const live = await mkBoard(names[3]!, "TENANT", ROLES);
    await mkCard(A1); await mkCard(A1); await mkCard(A1, { status: "ARCHIVED" }); await mkCard(A1, { title: `ใบลา ${rand}`, sourceKey: `hrleave:x${rand}` });
    for (const [n, b] of [["adm", A1], ["ed", A2], ["noname", A3]] as const) { const r = await go(n)("DELETE", `/boards/${b.id}`, REASON); if (!ok(r)) throw new Error(`เก็บไม่ได้ ${cut(why(r))}`); await new Promise((x) => setTimeout(x, 15)); }
    const o = await go("owner2")("GET", "/boards/archived"); const row = o.data?.find((x: Any) => x.id === A1.id); const a3 = o.data?.find((x: Any) => x.id === A3.id);
    chk("NK3K-6.1", "เจ้าของร้านเห็นทุกบอร์ดในคลัง ล่าสุดก่อน · ไม่มีบอร์ดที่ใช้งานอยู่", ok(o) && same(o.data.map((x: Any) => x.id), [A3.id, A2.id, A1.id]) && !o.text.includes(live.id), [why(o), o.data]);
    chk("NK3K-6.2", "ช่องมีแค่ id ชื่อ เก็บเมื่อไร ใครเก็บ จำนวนการ์ด · คนไม่ตั้งชื่อใช้ชื่อแทน ไม่มีอีเมล", same(Object.keys(row ?? {}).sort(), ["archivedAt", "archivedByName", "cardCount", "id", "name"]) && row.name === A1.name && row.cardCount === 3 && row.archivedByName === `คน adm ${rand}` && !Number.isNaN(Date.parse(row.archivedAt)) && /^พนักงานที่ยังไม่ตั้งชื่อ/.test(a3?.archivedByName ?? "") && !o.text.includes("@qc.invalid"), [row, a3]);
    const bad: Any[] = []; for (const c of ["owner", "adm", "ed", "busy", "mgr", "vw", "rn", ...Object.keys(KEYS)]) { await cool(); const l = await go(c)("GET", "/boards/archived"); const seen = ok(l) ? (l.data.map((x: Any) => x.id) as string[]).sort() : []; const real: string[] = []; for (const b of [A1, A2, A3]) { const r = await go(c)("POST", `/boards/${b.id}/restore`); if (ok(r)) { real.push(b.id); await P.kanbanBoard.update({ where: { id: b.id }, data: { status: "ARCHIVED", archivedAt: new Date() } }); } } if (!same(seen, real.sort()) || (!ok(l) && l.status !== 403) || (c === "vw" && l.text.includes(HIDDEN))) bad.push([c, why(l), seen.length, real.length]); }
    chk("NK3K-6.3", "ใครเห็นบอร์ดไหนในรายการ = กู้ใบนั้นได้จริง พอดีทุกคน (11 ผู้เรียก) · ไม่มีสิทธิ์เก็บบอร์ดเลย = 403", bad.length === 0 && (await go("rn")("GET", "/boards/archived")).status === 403 && same((await go("ed")("GET", "/boards/archived")).data?.map((x: Any) => x.id), [A2.id]) && same((await go("busy")("GET", "/boards/archived")).data, []), bad);
    const mods = (await import("@/lib/modules/kanban/api/ops/boards" as string)) as Any; const op = KANBAN_OPS.find((x) => x.id === "boards.archivedList")!; const was = op.tool; op.tool = mods.BOARDS_ARCHIVED_TOOL;
    try { const t = await tool("owner", "kanban_list_archived_boards", {}); const te = await tool("busy", "kanban_list_archived_boards", {}); const tk = await tool(null, "kanban_list_archived_boards", {}); chk("NK3K-6.4", "ทางผู้ช่วยในนามคน: เห็นเท่าคนนั้น ไม่นับการ์ดงานบุคคล · ผ่านคีย์ (ไม่รู้ว่าใคร) = ปฏิเสธ ไม่ใช่ \"ไม่มี\"", t.mode === "read" && t.result.length === 3 && t.result.find((x: Any) => x.id === A1.id)?.cardCount === 2 && te.mode === "read" && same(te.result, []) && tk.mode === "error", [cut(t, 400), cut(te, 200), cut(tk, 200)]); } finally { if (was) op.tool = was; else delete op.tool; }
  });

  await section("7", "viewerCan ของปุ่มเก็บ/กู้", async () => {
    const bad: Any[] = []; let n = 0; const B = await mkBoard("ปุ่ม", "TENANT", ROLES);
    for (const [c] of CALLERS) for (const st of ["ACTIVE", "ARCHIVED"]) {
      await cool(); const put = () => P.kanbanBoard.update({ where: { id: B.id }, data: { status: st, archivedAt: st === "ARCHIVED" ? new Date() : null } }); await put();
      const g = (await go(c)("GET", `/boards/${B.id}`)).data?.viewerCan; const l = (await go(c)("GET", "/boards?includeArchived=true")).data?.find((x: Any) => x.id === B.id)?.viewerCan ?? (KEYS[c] ? undefined : "แอปไม่รับ includeArchived");
      const a = await go(c)("DELETE", `/boards/${B.id}`, REASON); await put(); const r = await go(c)("POST", `/boards/${B.id}/restore`); const real = { archiveBoard: ok(a) && a.data.changed, restoreBoard: ok(r) && r.data.changed }; n += 2;
      const row = l === "แอปไม่รับ includeArchived" && st === "ACTIVE" ? (await put(), (await go(c)("GET", "/boards")).data?.find((x: Any) => x.id === B.id)?.viewerCan) : l;
      for (const [w, v] of [["get", g], ["list", row]] as const) if (v !== "แอปไม่รับ includeArchived" && (v?.archiveBoard !== real.archiveBoard || v?.restoreBoard !== real.restoreBoard)) bad.push([c, st, w, v, real]);
    }
    chk("NK3K-7.1", `archiveBoard/restoreBoard ของ boards.get และ boards.list = มีผลจริง (${n} คู่ · บอร์ดใช้งาน/ในคลัง)`, bad.length === 0, bad);
    const k = await tool(null, "kanban_get_board", { boardId: B.id }); chk("NK3K-7.2", "ผู้ช่วยผ่านคีย์ = ไม่รู้ (ไม่มีค่า) ไม่ใช่เท็จ", k.mode === "read" && k.result.viewerCan == null, cut(k, 300));
  });

  // ═══ 8 ลบป้าย ═══
  await section("8", "ลบป้าย = ผู้ดูแลบอร์ดทุกทาง", async () => {
    const LAB: [string, boolean][] = [["owner", true], ["owner2", true], ["adm", true], ["rn", true], ["ed", false], ["busy", false], ["mgr", false], ["vw", false], ["คีย์อ่าน", false], ["คีย์แก้", false], ["คีย์แก้+เก็บ", false], ["คีย์ผู้ดูแล", true]];
    const B = await mkBoard("ป้าย", "TENANT", ROLES); const bad: Any[] = []; let n = 0; let keyMsg: Any = null;
    for (const [c, may] of LAB) for (const way of KEYS[c] ? ["direct"] : ["direct", "prop"]) { await cool(); n++; const id = (await P.kanbanLabel.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: `ล${n}`, color: "RED", sortOrder: 9 } })).id as string; const card = await mkCard(B, { labels: [id] }); const r = way === "prop" ? await prop(c, "labels.delete", { id }, {}) : await go(c)("DELETE", `/labels/${id}`); const left = await P.kanbanLabel.count({ where: { id } }); const on = await P.kanbanCardLabel.count({ where: { cardId: card } }); if (c === "คีย์แก้") keyMsg = why(r); if (ok(r) !== may || left !== (may ? 0 : 1) || on !== left || (!may && r.status !== 403) || (may && r.data.cardsTouched !== 1)) bad.push([c, way, why(r), left]); }
    chk("NK3K-8.1", `ผู้ดูแลบอร์ด/เจ้าของร้าน/คีย์ผู้ดูแล ลบได้ · ผู้แก้ไข (แอป · ข้อเสนอ · คีย์) = 403 ป้ายยังอยู่บนการ์ด (${n} คู่)`, bad.length === 0, bad);
    chk("NK3K-8.2", "คีย์ผู้แก้ถูกปฏิเสธพร้อมเหตุ (ผู้ดูแลบอร์ด)", keyMsg?.s === 403 && /ผู้ดูแล/.test(keyMsg.m ?? ""), keyMsg);
    const mk = [await go("คีย์แก้")("POST", `/boards/${B.id}/labels`, { name: "จากคีย์", color: "BLUE" }), await go("ed")("POST", `/boards/${B.id}/labels`, { name: "จากคน", color: "BLUE" }), await go("คีย์แก้")("PATCH", `/labels/${B.label}`, { color: "GREEN" }), await go("ed")("PATCH", `/labels/${B.label2}`, { name: "แก้แล้ว" }), await prop("ed", "labels.update", { id: B.label }, { color: "AMBER" })]; chk("NK3K-8.3", "ผู้แก้ไขยังสร้าง/แก้ป้ายได้ทุกทาง", mk.every(ok), mk.map(why));
    const H = await mkBoard(HIDDEN, "PRIVATE", { adm: "ADMIN" }); const x = [await go("ed")("DELETE", `/labels/${H.label}`), await prop("ed", "labels.delete", { id: H.label }, {})]; const y = [await go("ed")("DELETE", `/labels/${NONE}`), await prop("ed", "labels.delete", { id: NONE }, {})]; chk("NK3K-8.4", "ป้ายของบอร์ดลับ = 404 เหมือนไม่มีจริง", x.every((r, i) => r.status === 404 && y[i]!.status === 404 && r.msg === y[i]!.msg), [x.map(why), y.map(why)]);
  });

  await section("9", "ทะเบียน · ประตูแอป · นิยามเครื่องมือ", async () => {
    const { KANBAN_RISK } = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any; const mods = (await import("@/lib/modules/kanban/api/ops/boards" as string)) as Any; const by = new Map(KANBAN_OPS.map((o) => [o.id as string, o]));
    chk("NK3K-9.1", "ประตูแอปเปิด boards.restore + boards.archivedList พร้อม guard · ไม่มี op ที่ปิด · ตารางไม่มีข้อผิดพลาด", !!KANBAN_APP_ACCESS.open["boards.restore"]?.guard && same(KANBAN_APP_ACCESS.open["boards.archivedList"]?.can, ["kanban.board.delete"]) && same(Object.keys(KANBAN_APP_ACCESS.closed), []) && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0, appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS));
    const o = by.get("boards.archivedList"); chk("NK3K-9.2", "boards.archivedList: GET /boards/archived อ่านอย่างเดียว · ชั้น 1 · เก็บบอร์ดชั้น 4 · กู้บอร์ดชั้น 3 (มติผู้คุม R1)", o?.method === "GET" && o.path === "/boards/archived" && o.kind === "read" && KANBAN_RISK.rows["boards.archivedList"]?.tier === 1 && KANBAN_RISK.rows["boards.archive"]?.tier === 4 && KANBAN_RISK.rows["boards.restore"]?.tier === 3, [o?.path, KANBAN_RISK.rows["boards.archivedList"]]);
    const dir = "src/lib/modules/kanban/api/ops"; const lines = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n").split("\n"); const TOOLS: [string, string, string][] = [["boards.restore", "BOARD_RESTORE_TOOL", "kanban_restore_board"], ["boards.archivedList", "BOARDS_ARCHIVED_TOOL", "kanban_list_archived_boards"]];
    chk("NK3K-9.3", "นิยาม 2 ตัว: ชื่อ · คำแนะนำอังกฤษ · บรรทัด `tool:` ตัวละหนึ่ง · op กับสกิลเปิด/ปิดพร้อมกัน", TOOLS.every(([id, c, name]) => mods[c]?.name === name && /^[\x20-\x7e]{20,}$/.test(mods[c].hint) && lines.filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length === 1 && !!by.get(id)?.tool === SKILLS.some((s: Any) => s.tools.includes(name))), TOOLS.map(([, c]) => mods[c]));
  });
  // ═══ R1 (ผู้ตรวจอิสระ) ═══
  await section("10", "S1 คนที่ถูกถอนสิทธิ์ (acceptedAt = null) ไม่ได้การแจ้งเตือนของบอร์ดงานทางใดเลย", async () => {
    const GONE = ["vw", "busy", "owner2", "noname"]; // ผู้รับผิดชอบ · ผู้ติดตาม · เจ้าของร้านร่วมที่รับผิดชอบ · ผู้ดูแลบอร์ด
    for (const n of [...GONE, "ed", "adm"]) await P.pushDevice.create({ data: { userId: uid[n], tenantId: T, expoToken: tokenOf(n), platform: "ios" } }); // เครื่องยังผูกร้าน — ด่านต้องอยู่ที่ตัวเลือกผู้รับ
    await setUserPreferences(uid.ed, { kanbanEmailMode: "HOURLY", kanbanDigest: "DAILY" });
    const B = await mkBoard("ถอนสิทธิ์", "PRIVATE", { adm: "ADMIN", ed: "EDITOR", vw: "EDITOR", busy: "VIEWER", noname: "ADMIN" }); const t = (x: string) => `${x} ถอน ${rand}`; const PPL = ["ed", "vw", "owner2"];
    const early = await mkCard(B, { people: PPL, dueAt: late(), title: t("ออกก่อน") }); await follow("busy", "CARD", early); await P.appNotification.deleteMany({ where: { tenantId: T } }); await sweepCards("sweepOverdue", [early]); const before = await got(early);
    await setActive(GONE, false); const h = await sweepMail("sweepKanbanEmailHourly");
    chk("NK3K-10.1", "ใบออกก่อนถอน แล้วถอนก่อนรอบอีเมลรายชั่วโมง: ผู้รับผิดชอบ ผู้ติดตาม และเจ้าของร้านร่วมที่ถูกถอนไม่ได้อีเมล · คนที่ยังอยู่ได้", same(before, ["busy", "ed", "owner2", "vw"]) && same(h.map((x) => x.to), [who.ed!.email]) && h[0]!.text.includes(t("ออกก่อน")), [before, h.map((x) => x.to)]);
    await P.appNotification.deleteMany({ where: { tenantId: T } }); net.mail.length = 0; net.push.length = 0; for (const n of ["vw", "ed"]) await setUserPreferences(uid[n], { kanbanEmailMode: "INSTANT" }); // N4: คนถูกถอน 1 + คนที่ยังอยู่ 1
    const od = await mkCard(B, { people: PPL, dueAt: late(), title: t("เลย") }); const sn = await mkCard(B, { people: PPL, ...soonAt(), title: t("ใกล้") }); const made = await mkCard(B, { ...soonAt(), createdById: uid.vw, title: t("ผู้สร้าง") }); const w = await mkCard(B, { people: PPL, title: t("ข่าว") }); for (const c of [od, sn, w]) await follow("busy", "CARD", c); await follow("busy", "BOARD", B.id); await follow("busy", "COLUMN", B.todo);
    await sweepCards("sweepOverdue", [od]); await sweepCards("sweepDueSoonReminders", [sn, made]);
    const rep = await mkCard(B, { people: PPL, title: t("ประจำ"), dueAt: new Date(Date.now() - 7 * DAY), recurrenceRule: "FREQ=DAILY" }); const { sweepRecurringCards } = (await import("@/lib/modules/kanban/recurrence" as string)) as Any; if (!String(sweepRecurringCards).includes("parentIds")) throw new Error("งานประจำจำกัดการ์ดไม่ได้"); const kids = await sweepRecurringCards(new Date(), { parentIds: [rep] });
    const kidIds = ((await P.kanbanCard.findMany({ where: { recurrenceParentId: rep }, select: { id: true } })) as Any[]).map((x) => x.id); for (let h = 1; h <= 21; h += 2) await ((await import("@/lib/modules/kanban/reminders" as string)) as Any).sweepDueSoonReminders(new Date(Date.now() + h * 3_600_000), { cardIds: kidIds }); // K3v: ใบมอบหมายของลูกออกตอนเช้า · K4a: ค่ำแล้วเลิกส่ง จึงเดินนาฬิกาแทนการกระโดด (ช่วงส่งอย่างน้อย 3 ชม.) — ไม่ขึ้นกับเวลาที่รัน
    const rule = async (name: string, to: unknown) => (await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: `${name} ${rand}`, kind: "CARD_BUTTON", event: "", conditions: [], actions: [{ type: "notify", params: { to, message: "กฎ {ชื่อการ์ด}" } }], actionType: "NOTIFY", actionConfig: {}, enabled: true } })).id as string;
    const rules = [await rule("กฎผู้รับ", "assignees"), await rule("กฎผู้ดูแล", "admins"), await rule("กฎรายชื่อ", [uid.vw, uid.busy, uid.ed]), await rule("กฎผู้สร้าง", "creator")]; await P.kanbanCard.update({ where: { id: w }, data: { createdById: uid.vw } });
    const ran = []; for (const r of rules) ran.push(await go("adm")("POST", `/automation/buttons/${r}/run`, { cardId: w }));
    const news = [await go("adm")("POST", `/cards/${w}/comments`, { body: `ความเห็น ${rand}` }), await go("adm")("POST", `/cards/${w}/move`, { toColumnId: B.doing }), await go("adm")("DELETE", `/cards/${w}`, REASON)];
    const nt = (await import("@/lib/modules/kanban/notify" as string)) as Any; await nt.notifyCardAssigned(T, SYS, { id: od, title: t("เลย"), boardId: B.id }, uid.vw); await nt.notifyKanbanUserByPreference({ tenantId: T, systemId: SYS, recipientUserId: uid.vw, title: "ตรง", body: "ตรง" }); // มอบก่อนถอน แต่ใบออกหลังถอน
    const left: Any[] = []; for (const n of GONE) left.push([n, (await inbox(n)).map((x) => x.title)]); const edTitles = (await inbox("ed")).map((x) => x.title as string); const need = [OD, SOON, "ได้รับมอบหมายงาน", `กฎผู้รับ ${rand}`, `กฎรายชื่อ ${rand}`, "มีความเห็นใหม่ในการ์ดที่คุณติดตาม"];
    chk("NK3K-10.2", "ถอนแล้ว: เลยกำหนด · ใกล้กำหนด · ได้รับมอบหมาย (รวมรอบใหม่ของงานประจำ) · กฎแจ้งเตือน 4 แบบ · ความเห็น/ย้าย/เก็บ = ไม่มีใบในแอปแม้แต่ใบเดียว · คนที่ยังอยู่ได้ครบทุกเรื่อง", kids === 1 && ran.every(ok) && news.every(ok) && left.every(([, x]) => x.length === 0) && need.every((x) => edTitles.includes(x)) && edTitles.length >= 8, [kids, ran.map(why), news.map(why), left, edTitles]);
    const goneTok = GONE.map(tokenOf); const goneMail = GONE.map((n) => who[n]!.email); chk("NK3K-10.3", "push ไม่ถึงเครื่องของคนที่ถูกถอน แม้เครื่องยังผูกกับร้าน · อีเมลทันทีก็ไม่ถึง (คนถูกถอนตั้ง INSTANT ไว้จริง) · คนที่ยังอยู่ได้ push และอีเมลทันที (เลย/ใกล้กำหนด · ความเห็น)", (await memberOf("vw")).acceptedAt === null && [t("เลย"), t("ใกล้"), `ความเห็น ${rand}`].every((x) => net.mail.some((q) => q.to === who.ed!.email && q.text.includes(x))) && net.push.some((x) => x.to === tokenOf("ed")) && !net.push.some((x) => goneTok.includes(x.to)) && !net.mail.some((x) => goneMail.includes(x.to)), [net.push.map((x) => x.to), net.mail.map((x) => x.to)]);
    for (const n of ["vw", "ed"]) await setUserPreferences(uid[n], { kanbanEmailMode: "HOURLY" }); await P.kanbanDigestSent.deleteMany({ where: { tenantId: T } }); const d = await sweepMail("sweepKanbanDigest"); chk("NK3K-10.4", "อีเมลสรุปงานรายวันไม่ถึงคนที่ถูกถอน · คนที่ยังอยู่ได้", !d.some((x) => goneMail.includes(x.to)) && mailOf(d, "ed").some((x) => x.text.includes(t("เลย"))), d.map((x) => x.to));
    await setActive(GONE, true); await sweepCards("sweepOverdue", [od], new Date(Date.now() + DAY)); chk("NK3K-10.5", "คืนสิทธิ์ = ได้เหมือนเดิม (ชื่อบนการ์ดและการติดตามไม่หาย)", same((await got(od)).filter((x) => x !== "ed"), ["busy", "owner2", "vw"]), await got(od));
  });

  await section("11", "อีเมลทันที + เนื้อ push: ดักที่ปลายทางจริง", async () => {
    const B = await mkBoard("ทันที", "TENANT", { ed: "EDITOR", adm: "ADMIN" }); await setUserPreferences(uid.adm, { kanbanEmailMode: "INSTANT", kanbanDigest: "OFF" }); net.mail.length = 0; net.push.length = 0; const S = `สมชาย ลาป่วย ${rand}`; const req = async (entityType: string) => (await P.approvalRequest.create({ data: { tenantId: T, policyId: "qc", entityType, entityId: rand, requestedById: uid.ed, idempotencyKey: `${TAG}-${entityType}` } })).id as string; const [rq, rk] = [await req("hr.leave"), await req("kanban.card")];
    const KEYSRC: [string, Any][] = [["hrleave", { sourceKey: `hrleave:i${rand}` }], ["hrlife", { sourceKey: `hrlife:i${rand}` }], ["hrtask", { sourceKey: `hrtask:i${rand}` }], ["approval", { sourceKey: `approval:${rq}` }], ["approval หาย", { sourceKey: `approval:gone${rand}` }]];
    const ids: string[] = []; for (const [n, x] of KEYSRC) { ids.push(await mkCard(B, { people: ["adm"], ...soonAt(), title: `${S} ${n}`, ...x }), await mkCard(B, { people: ["adm"], dueAt: late(), title: `${S} ${n}`, sourceKey: `${x.sourceKey}-2` })); } const okReq = await mkCard(B, { people: ["adm"], ...soonAt(), title: `ขออนุมัติซื้อ ${rand}`, sourceKey: `approval:${rk}` }); const plain = await mkCard(B, { people: ["adm"], ...soonAt(), title: `ส่งของ ${rand}` });
    await sweepCards("sweepDueSoonReminders", [...ids, okReq, plain]); await sweepCards("sweepOverdue", ids); const m = net.mail.filter((x) => x.to === who.adm!.email); const pu = net.push.filter((x) => x.to === tokenOf("adm")); const secret = (x: Out) => x.text.includes("สมชาย") || x.text.includes("ลาป่วย");
    chk("NK3K-11.1", "อีเมลทันทีออกจริงครบ 12 ฉบับ · การ์ดงานบุคคลทุกชนิด (ลา · รอบชีวิต · งานตาม · คำขออนุมัติของงานบุคคล · คำขอที่หาไม่เจอ) ไม่มีชื่อ ทั้งหัวเรื่องและเนื้อ · การ์ดทั่วไปและคำขออนุมัติทั่วไปมีชื่อ", m.length === 12 && !m.some(secret) && m.filter((x) => x.text.includes("การ์ดงานบุคคล")).length === 10 && m.some((x) => x.text.includes(`ส่งของ ${rand}`)) && m.some((x) => x.text.includes(`ขออนุมัติซื้อ ${rand}`)), m.map((x) => x.text));
    chk("NK3K-11.2", "push ของใกล้กำหนด 7 ใบ (เลยกำหนดไม่ push): เนื้อและ payload ไม่มีชื่อการ์ดงานบุคคล", pu.length === 7 && !pu.some(secret) && pu.filter((x) => x.text.includes("การ์ดงานบุคคล")).length === 5, pu.map((x) => x.text));
  });

  await section("12", "M1 ล้มกลางรอบ: ข้ามใบเดียว ไม่กินสิทธิ์ ร้านอื่นไปต่อ", async () => {
    const B = await mkBoard("ล้ม", "TENANT", { ed: "EDITOR" }); const BZ = await mkBoard("ล้มร้านอื่น", "TENANT", {}, { tenantId: TB, systemId: SYSB }); const ops0 = (await opsRows()).length;
    const mk = async (n: string, o: Any) => mkCard(B, { people: ["ed"], title: `${n} สมชาย ${rand}`, ...o }); const [a, x, c] = [await mk("ก", { dueAt: late() }), await mk("เสีย", { dueAt: late() }), await mk("ค", { dueAt: late() })]; const [s1, sx] = [await mk("ใกล้", soonAt()), await mk("ใกล้เสีย", soonAt())];
    const z = (await P.kanbanCard.create({ data: { tenantId: TB, systemId: SYSB, boardId: BZ.id, columnId: BZ.todo, title: `ร้านอื่น ${rand}`, position: "a0", cardNo: 1, assigneeUserId: uid.out, dueAt: late() } })).id as string; const zs = () => P.appNotification.findMany({ where: { tenantId: TB, title: OD, body: { contains: z } } }) as Promise<Any[]>;
    const hit = (bad: string[]) => (q: Any[]) => bad.some((id) => JSON.stringify(q[0]?.where ?? {}).includes(id)); const cards = [a, x, c, z];
    const r1 = await broken(P.kanbanCardAssignee, "findMany", hit([x, sx]), async () => [await sweepCards("sweepOverdue", cards), await sweepCards("sweepDueSoonReminders", [s1, sx])]); const mid = [await got(a), await got(x), await got(c), (await zs()).length, await got(s1, SOON), await got(sx, SOON), await P.outboxEvent.count({ where: { tenantId: T, payload: { path: ["cardId"], equals: x } } }), (await P.kanbanCard.findUnique({ where: { id: sx } })).reminderSentAt];
    chk("NK3K-12.1", "หาผู้รับของการ์ดใบหนึ่งล้ม: การ์ดอื่นและร้านอื่นได้ใบครบ · ใบที่ล้มไม่ถูกนับว่าเตือนแล้ว (ไม่มีเหตุการณ์ · reminderSentAt ว่าง)", r1.hits >= 2 && same(r1.out, [3, 1]) && same(mid, [["ed"], [], ["ed"], 1, ["ed"], [], 0, null]), [r1, mid]);
    const again = [await sweepCards("sweepOverdue", cards), await sweepCards("sweepDueSoonReminders", [s1, sx])]; chk("NK3K-12.2", "รันซ้ำวันเดียวกัน: ใบที่ล้มได้ใบ · ใบที่ได้ไปแล้วไม่ซ้ำ", same(again, [1, 1]) && same([await got(a), await got(x), await got(c), (await zs()).length, await got(s1, SOON), await got(sx, SOON)], [["ed"], ["ed"], ["ed"], 1, ["ed"], ["ed"]]), again);
    const logs = (await opsRows()).slice(ops0); chk("NK3K-12.3", "ลงบันทึกระบบพร้อมรหัสการ์ดและชนิด error · ไม่มีชื่อการ์ด/ชื่อคน (แม้ข้อความ error มีชื่อ)", logs.length >= 2 && logs.some((l) => JSON.stringify(l).includes(x) && JSON.stringify(l).includes("P9999")) && !JSON.stringify(logs).includes("สมชาย"), logs.map((l) => [l.message, l.detail]));
    const [h1, h2] = [await mk("ตัดสินไม่ได้", { dueAt: late() }), await mk("ตัดสินไม่ได้สอง", soonAt())]; const z2 = (await P.kanbanCard.create({ data: { tenantId: TB, systemId: SYSB, boardId: BZ.id, columnId: BZ.todo, title: `ร้านอื่นสอง ${rand}`, position: "a1", cardNo: 2, assigneeUserId: uid.out, dueAt: late() } })).id as string;
    const r2 = await broken(P, "$queryRaw", (q) => q.includes(T), async () => [await sweepCards("sweepOverdue", [h1, z2]), await sweepCards("sweepDueSoonReminders", [h2])]); const b1 = [...(await slips(h1, OD)), ...(await slips(h2, SOON))]; const b2 = (await P.appNotification.findMany({ where: { tenantId: TB, body: { contains: z2 } } })) as Any[];
    chk("NK3K-12.4", "ตัวตัดสินการ์ดงานบุคคลล้มที่ร้านหนึ่ง: ร้านนั้นยังได้ใบด้วยคำกลาง ไม่ปล่อยชื่อ · ร้านอื่นได้ชื่อการ์ดตามปกติ", r2.hits === 2 && same(r2.out, [2, 1]) && b1.length === 2 && b1.every((n) => n.body.startsWith("การ์ดงานบุคคล ") && !n.body.includes("สมชาย")) && b2.length === 1 && b2[0].body.includes(`ร้านอื่นสอง ${rand}`), [r2, b1.map((n) => n.body), b2.map((n) => n.body)]);
    const d1 = await mk("พร้อมกัน", { dueAt: late() }); const both = await Promise.all([sweepCards("sweepOverdue", [d1]), sweepCards("sweepOverdue", [d1])]); chk("NK3K-12.5", "cron สองตัวชนกัน = ใบเดียว", both[0]! + both[1]! === 1 && same(await got(d1), ["ed"]), [both, await got(d1)]);
  });

  await section("13", "L2 ผู้รับผิดชอบที่เห็นงานผ่านใบสะท้อน", async () => {
    const S = await mkBoard(`${HIDDEN}ต้นฉบับ`, "PRIVATE", { ed: "EDITOR", adm: "ADMIN" }); const D = await mkBoard("ปลายทาง", "PRIVATE", { vw: "EDITOR", busy: "VIEWER", ed: "VIEWER" }); const title = `งานสะท้อน ${rand}`; net.push.length = 0; await P.appNotification.deleteMany({ where: { tenantId: T } });
    const src = await mkCard(S, { people: ["ed", "vw", "mgr"], dueAt: late(), title }); const mir = await mirrorOf(src, D, { title }); await follow("busy", "CARD", src); const near = await mkCard(S, { people: ["vw"], ...soonAt(), title: `ใกล้ ${title}` }); const nearM = await mirrorOf(near, D);
    await sweepCards("sweepOverdue", [src]); await sweepCards("sweepDueSoonReminders", [near]); const link = (b: { id: string }, c: string) => `/kanban/b/${b.id}?card=${c}`; const v = await inbox("vw"); const e = await inbox("ed");
    chk("NK3K-13.1", "เปิดต้นฉบับไม่ได้แต่เปิดใบสะท้อนได้ = ได้ใบ (เลยกำหนด + ใกล้กำหนด) ลิงก์ไปใบสะท้อน · เห็นทั้งสองใบ = ใบเดียว ลิงก์ต้นฉบับ · ไม่เห็นเลย = ไม่ได้ · ผู้ติดตามที่ถูกปิดจากต้นฉบับ = ไม่ได้", v.length === 2 && v[0].title === OD && v[0].body.includes(link(D, mir)) && v[0].body.includes(title) && v[1].title === SOON && v[1].body.includes(link(D, nearM)) && e.length === 1 && e[0].body.includes(link(S, src)) && (await inbox("mgr")).length === 0 && (await inbox("busy")).length === 0, [v.map((n) => n.body), e.map((n) => n.body), (await inbox("mgr")).length, (await inbox("busy")).length]);
    const h = mailOf(await sweepMail("sweepKanbanEmailHourly"), "vw"); const out = JSON.stringify([v.map((n) => [n.title, n.body]), h, net.push.filter((x) => x.to === tokenOf("vw"))]);
    chk("NK3K-13.2", "ใบ push และอีเมลรายชั่วโมงของเขาไม่มีชื่อบอร์ด รหัสบอร์ด หรือรหัสการ์ดของต้นฉบับ · อีเมลยังส่งถึง (ลิงก์ใบสะท้อนเปิดได้)", h.length === 1 && h[0]!.text.includes(mir) && net.push.some((x) => x.to === tokenOf("vw") && x.text.includes(nearM)) && ![HIDDEN, S.id, src, near].some((x) => out.includes(x)), out);
    const hr = await mkCard(S, { people: ["vw"], dueAt: late(), title: `สมชาย ลา ${rand}`, sourceKey: `hrleave:m${rand}` }); await mirrorOf(hr, D, { title: `สมชาย ลา ${rand}` }); const V: [string, Any][] = [["เก็บใบสะท้อน", { status: "ARCHIVED" }], ["ใบสะท้อนเสร็จ", { completedAt: new Date() }]]; const dead: string[] = []; for (const [, o] of V) { const c = await mkCard(S, { people: ["vw"], dueAt: late() }); await mirrorOf(c, D, o); dead.push(c); } const D2 = await mkBoard("ปลายทางในคลัง", "TENANT"); await P.kanbanBoard.update({ where: { id: D2.id }, data: { status: "ARCHIVED" } }); const c3 = await mkCard(S, { people: ["vw"], dueAt: late() }); await mirrorOf(c3, D2); const n0 = (await inbox("vw")).length; await sweepCards("sweepOverdue", [hr, ...dead, c3]); const v2 = (await inbox("vw")).slice(n0);
    chk("NK3K-13.3", "การ์ดงานบุคคลผ่านใบสะท้อน = คำกลาง · ใบสะท้อนที่เก็บ/ปิดงานแล้ว หรือบอร์ดในคลัง = ไม่ได้ใบ", v2.length === 1 && v2[0].body.startsWith("การ์ดงานบุคคล ") && !v2[0].body.includes("สมชาย"), v2.map((n) => n.body));
    await setActive(["vw"], false); await sweepCards("sweepOverdue", [src], new Date(Date.now() + DAY)); const n1 = (await inbox("vw")).length; await setActive(["vw"], true); await P.kanbanBoardMember.deleteMany({ where: { boardId: D.id, userId: uid.vw } }); await sweepCards("sweepOverdue", [src], new Date(Date.now() + 2 * DAY)); chk("NK3K-13.4", "ถูกถอนสิทธิ์จากร้าน หรือถูกเอาออกจากบอร์ดของใบสะท้อน = ไม่ได้", n1 === n0 + 1 && (await inbox("vw")).length === n1, [n0, n1, (await inbox("vw")).length]);
  });

  await section("14", "L3 ใกล้ถึงกำหนดแต่ไม่มีใครเปิดได้ = ยังไม่นับว่าเตือนแล้ว", async () => {
    const B = await mkBoard("รอเชิญ", "PRIVATE", { adm: "ADMIN" }); const c = await mkCard(B, { people: ["vw"], ...soonAt() }); const at = async (id: string) => (await P.kanbanCard.findUnique({ where: { id } })).reminderSentAt; const ev = () => P.outboxEvent.count({ where: { tenantId: T, type: "kanban.card.due_soon", payload: { path: ["cardId"], equals: c } } }) as Promise<number>;
    const n1 = await sweepCards("sweepDueSoonReminders", [c]); const s1 = [await got(c, SOON), await at(c), await ev()]; await sweepCards("sweepDueSoonReminders", [c]); const e2 = await ev(); await invite(B, "vw"); const n3 = await sweepCards("sweepDueSoonReminders", [c]); const s3 = [await got(c, SOON), await ev()]; const t3 = await at(c); const n4 = await sweepCards("sweepDueSoonReminders", [c]);
    chk("NK3K-14.1", "ไม่มีผู้รับเหลือ: ไม่มีใบ ไม่ถูกนับ · เหตุการณ์ออกครั้งเดียว (กฎ/เว็บฮุคเดิม) · เชิญกลับทันเวลา = ได้ใบของรอบนั้น ใบเดียว", n1 === 0 && same(s1, [[], null, 1]) && e2 === 1 && n3 === 1 && same(s3, [["vw"], 1]) && t3 !== null && n4 === 0, [n1, s1, e2, n3, s3, t3, n4]);
    const old = await mkCard(B, { people: ["busy"], dueAt: new Date(Date.now() - 2 * DAY), reminderMinutesBefore: 0 }); const n5 = await sweepCards("sweepDueSoonReminders", [old]); chk("NK3K-14.2", "เลยกำหนดเกินหนึ่งวันแล้วยังไม่มีใครเปิดได้ = ปิดใบ ไม่ค้างกินเพดานของทุกร้าน (ไม่นับเป็นเตือน)", n5 === 0 && (await at(old)) !== null && same(await got(old, SOON), []), [n5, await at(old)]);
    const g = await mkCard(B, { people: ["vw"], ...soonAt() }); await setActive(["vw"], false); const n6 = await sweepCards("sweepDueSoonReminders", [g]); const { notifiableWatchersForCard, resolveWatchersForCard } = (await import("@/lib/modules/kanban/watch" as string)) as Any; await follow("busy", "CARD", g); await invite(B, "busy"); await setActive(["busy"], false); const cx = { tenantId: T, systemId: SYS }; const seen = [[...(await notifiableWatchersForCard(cx, g))], [...(await resolveWatchersForCard(cx, g))].includes(uid.busy)]; await setActive(["vw", "busy"], true); const n7 = await sweepCards("sweepDueSoonReminders", [g]);
    chk("NK3K-14.3", "ผู้รับผิดชอบคนเดียวถูกถอนสิทธิ์ = ยังไม่นับว่าเตือนแล้ว คืนสิทธิ์แล้วได้ใบ · ตัวเลือกผู้รับของโมดูลไม่คืนคนที่ถูกถอน", n6 === 0 && n7 === 1 && same(seen, [[], false]) && same(await got(g, SOON), ["busy", "vw"]), [n6, n7, seen, await got(g, SOON)]);
  });

  await section("15", "ผู้จัดการที่ได้ผู้แก้ไขผ่านสาขา", async () => {
    const B = await mkBoard("สาขา", "PRIVATE", { adm: "ADMIN" }); await P.kanbanBoard.update({ where: { id: B.id }, data: { unitId: U1 } }); const c = await mkCard(B, { people: ["mgrU", "mgrX", "mgr"], dueAt: late() }); await sweepCards("sweepOverdue", [c]); const g = await go("mgrU")("GET", `/boards/${B.id}`);
    chk("NK3K-15.1", "ใบเตือน: ผู้จัดการของสาขานี้ได้ · ผู้จัดการสาขาอื่น/ไม่มีสาขาไม่ได้", g.data?.role === "EDITOR" && same(await got(c), ["mgrU"]), [why(g), await got(c)]);
    const r: Any[] = []; for (const [n, st] of [["mgrU", 403], ["mgrX", 404]] as const) { await P.kanbanBoard.update({ where: { id: B.id }, data: { status: "ACTIVE", archivedAt: null } }); const x = [await go(n)("DELETE", `/boards/${B.id}`, REASON), await prop(n, "boards.archive", { id: B.id }, { reason: "ทดสอบ K3k" }), await go(n)("DELETE", `/labels/${B.label}`), await prop(n, "labels.delete", { id: B.label }, {})]; await P.kanbanBoard.update({ where: { id: B.id }, data: { status: "ARCHIVED", archivedAt: new Date() } }); x.push(await go(n)("POST", `/boards/${B.id}/restore`), await prop(n, "boards.restore", { id: B.id }, {})); const l = await go(n)("GET", "/boards/archived"); if (!x.every((q) => q.status === st) || !ok(l) || l.text.includes(B.id)) r.push([n, x.map(why), why(l)]); }
    chk("NK3K-15.2", "ผู้แก้ไขผ่านสาขา: เก็บ/กู้/ลบป้าย = 403 ทุกทาง ไม่เห็นในรายการคลัง · สาขาอื่น = 404", r.length === 0 && (await boardOf(B.id)).status === "ARCHIVED" && (await P.kanbanLabel.count({ where: { id: B.label } })) === 1, r);
  });

  await section("16", "ผู้ดูแลที่ถูกถอดหลังเก็บบอร์ด · คนเก็บ", async () => {
    const bad: Any[] = []; for (const [vis, how, st] of [["PRIVATE", "เอาออก", 404], ["TENANT", "เอาออก", 403], ["PRIVATE", "ลดเป็นผู้แก้ไข", 403]] as const) { const B = await mkBoard(`ถอด ${how}`, vis, { ed: "ADMIN", adm: "ADMIN" }); const a = await go("ed")("DELETE", `/boards/${B.id}`, REASON); if (how === "เอาออก") await P.kanbanBoardMember.deleteMany({ where: { boardId: B.id, userId: uid.ed } }); else await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "EDITOR" } }); const x = [await go("ed")("POST", `/boards/${B.id}/restore`), await prop("ed", "boards.restore", { id: B.id }, {})]; const l = await go("ed")("GET", "/boards/archived"); const s = (await boardOf(B.id)).status; const o = await go("adm")("POST", `/boards/${B.id}/restore`); if (!ok(a) || !x.every((q) => q.status === st) || l.text.includes(B.id) || s !== "ARCHIVED" || !ok(o)) bad.push([vis, how, why(a), x.map(why), s, why(o)]); }
    chk("NK3K-16.1", "คนที่เก็บบอร์ดเองแต่ถูกถอด/ลดก่อนกู้ = กู้ไม่ได้ทุกทาง และหายจากรายการ · ผู้ดูแลที่เหลือกู้ได้", bad.length === 0, bad);
    const B = await mkBoard("คนเก็บล่าสุด", "TENANT", { adm: "ADMIN", ed: "ADMIN" }); await go("ed")("DELETE", `/boards/${B.id}`, REASON); await go("ed")("POST", `/boards/${B.id}/restore`); await go("adm")("DELETE", `/boards/${B.id}`, REASON); const B2 = await mkBoard("เก็บก่อนมีประวัติ", "TENANT"); await P.kanbanBoard.update({ where: { id: B2.id }, data: { status: "ARCHIVED", archivedAt: null } }); const l = (await go("owner")("GET", "/boards/archived")).data as Any[];
    chk("NK3K-16.2", "รายการคลังบอกคนที่เก็บครั้งล่าสุด (เก็บ-กู้-เก็บติดกัน) · เก็บก่อนมีประวัติ/ไม่มีเวลา = ไม่รู้ ไม่พัง", l?.find((x) => x.id === B.id)?.archivedByName === `คน adm ${rand}` && l.find((x) => x.id === B2.id)?.archivedByName === null, l?.filter((x) => [B.id, B2.id].includes(x.id)));
    await setActive(["adm"], false); const cut1 = [await go("adm")("POST", `/boards/${B.id}/restore`), await go("adm")("GET", "/boards/archived")]; await setActive(["adm"], true); chk("NK3K-16.3", "ผู้ดูแลที่ถูกถอนสิทธิ์จากร้าน = ถูกปฏิเสธที่ประตู บอร์ดยังอยู่ในคลัง", cut1.every((x) => !ok(x) && x.status < 500) && (await boardOf(B.id)).status === "ARCHIVED", cut1.map(why));
  });

  // ═══ R2 (มติเจ้าของ 26 ธ.ค.: "นับเฉพาะคนที่ติดตามการ์ดใบนั้น ไม่อย่างนั้นอีเมลจะท่วม") ═══
  await section("17", "ใบเตือนกำหนดส่ง: ติดตามการ์ด = ได้ · ติดตามคอลัมน์/บอร์ด = ไม่ได้ · เรื่องอื่นได้เหมือนเดิม", async () => {
    const B = await mkBoard("ผู้ติดตาม", "TENANT", { adm: "ADMIN", ed: "EDITOR" }); await P.appNotification.deleteMany({ where: { tenantId: T } });
    // ed รับผิดชอบ · busy การ์ด · vw คอลัมน์ (ทั้งสองคอลัมน์ — ย้ายแล้วยังติดตาม) · owner2 บอร์ด · mgr การ์ด+บอร์ด · noname การ์ด+คอลัมน์ · rn คอลัมน์+บอร์ด แต่รับอีเมลรายชั่วโมง
    const lt = `เลย R2 ${rand}`; const st = `ใกล้ R2 ${rand}`; const od = await mkCard(B, { people: ["ed"], dueAt: late(), title: lt }); const sn = await mkCard(B, { people: ["ed"], ...soonAt(), title: st });
    for (const c of [od, sn]) for (const n of ["busy", "mgr", "noname"]) await follow(n, "CARD", c); for (const n of ["vw", "noname", "rn"]) await follow(n, "COLUMN", B.todo); await follow("vw", "COLUMN", B.doing); for (const n of ["owner2", "mgr", "rn"]) await follow(n, "BOARD", B.id);
    for (const n of ["busy", "vw", "owner2"]) await setUserPreferences(uid[n], { kanbanEmailMode: "INSTANT" }); for (const n of ["mgr", "noname", "ed", "rn"]) await setUserPreferences(uid[n], { kanbanEmailMode: "HOURLY" }); net.mail.length = 0; net.push.length = 0;
    const n1 = await sweepCards("sweepOverdue", [od]); const n2 = await sweepCards("sweepDueSoonReminders", [sn]); const WANT = ["busy", "ed", "mgr", "noname"];
    chk("NK3K-17.1", "เลยกำหนด: ผู้รับผิดชอบ + ติดตามการ์ด ได้คนละใบเดียว (รวมคนที่ติดตามทั้งการ์ดและบอร์ด/คอลัมน์) · ติดตามแค่คอลัมน์ หรือแค่บอร์ด ไม่ได้", n1 === 1 && same(await got(od), WANT), await got(od));
    chk("NK3K-17.2", "ใกล้ถึงกำหนด: ชุดคนเดียวกัน ใบเดียวต่อคน", n2 === 1 && same(await got(sn, SOON), WANT), await got(sn, SOON));
    const to = (l: Out[], key: (n: string) => string) => l.map((x) => ["ed", "busy", "vw", "owner2", "noname", "adm", "mgr"].find((n) => key(n) === x.to) ?? x.to).sort(); const mailTo = () => to(net.mail, (n) => who[n]!.email); const pushTo = () => to(net.push, tokenOf);
    chk("NK3K-17.3", "push (เฉพาะใกล้กำหนด) และอีเมลทันที: ไม่ถึงผู้ติดตามคอลัมน์/บอร์ดที่ตั้ง \"ทันที\" ไว้ · ผู้ติดตามการ์ดได้", same(pushTo(), ["busy", "ed", "noname"]) && same(mailTo(), ["busy", "busy"]) && net.mail.some((x) => x.text.includes(lt)) && net.mail.some((x) => x.text.includes(st)), [pushTo(), mailTo()]);
    for (const n of ["vw", "owner2"]) await setUserPreferences(uid[n], { kanbanEmailMode: "HOURLY" }); const h = await sweepMail("sweepKanbanEmailHourly");
    chk("NK3K-17.4", "อีเมลรายชั่วโมง: ผู้รับผิดชอบกับผู้ติดตามการ์ดได้คนละฉบับ ชื่องานละครั้ง · ผู้ติดตามคอลัมน์/บอร์ดที่ตั้งรายชั่วโมงไม่มีอีเมล", same(h.map((x) => nameOf(Object.values(who).find((w) => w.email === x.to)!.id)).sort(), ["ed", "mgr", "noname"]) && h.every((x) => x.text.split(lt).length === 2 && x.text.split(st).length === 2), h.map((x) => [x.to, x.text]));
    const ev = await P.outboxEvent.findFirst({ where: { tenantId: T, type: "kanban.card.due_soon", payload: { path: ["cardId"], equals: sn } } }); chk("NK3K-17.5", "เหตุการณ์ due_soon (กฎ/เว็บฮุค): `assigneeUserIds` ยังเป็นผู้รับผิดชอบเท่านั้น ไม่มีผู้ติดตามปน", same(ev?.payload?.assigneeUserIds, [uid.ed]), ev?.payload);
    for (const n of ["vw", "owner2"]) await setUserPreferences(uid[n], { kanbanEmailMode: "INSTANT" }); net.mail.length = 0; net.push.length = 0; const ALLW = ["busy", "ed", "mgr", "noname", "owner2", "rn", "vw"];
    const act = [await go("adm")("POST", `/cards/${od}/comments`, { body: `ถาม R2 ${rand}` }), await go("adm")("POST", `/cards/${od}/move`, { toColumnId: B.doing }), await go("adm")("DELETE", `/cards/${od}`, REASON)]; const NEWS = ["มีความเห็นใหม่ในการ์ดที่คุณติดตาม", "การ์ดที่คุณติดตามถูกย้ายคอลัมน์", "การ์ดที่คุณติดตามถูกเก็บเข้าคลัง"]; const news = []; for (const t of NEWS) news.push(await got(od, t));
    chk("NK3K-17.6", "ตัวเทียบ: ความเห็น · ย้าย · เก็บ ยังถึงผู้ติดตามคอลัมน์และบอร์ดเหมือนเดิม คนละใบ (รวม push และอีเมลทันทีของความเห็น)", act.every(ok) && news.every((x) => same(x, ALLW)) && ["vw", "owner2"].every((n) => net.push.some((x) => x.to === tokenOf(n) && x.text.includes(`ถาม R2 ${rand}`)) && net.mail.filter((x) => x.to === who[n]!.email).length === 3), [act.map(why), news, pushTo(), mailTo()]);
    const own = await mkCard(B, { dueAt: late() }); const only = await mkCard(B, { ...soonAt() }); const none = await mkCard(B, { ...soonAt() }); for (const c of [own, only]) await follow("busy", "CARD", c); await sweepCards("sweepOverdue", [own]); const n3 = await sweepCards("sweepDueSoonReminders", [only, none]);
    chk("NK3K-17.7", "ไม่มีผู้รับผิดชอบ: คนติดตามการ์ดได้ทั้งสองเรื่อง · การ์ดที่มีแต่ผู้ติดตามคอลัมน์/บอร์ด = ไม่มีใบ และไม่ถูกนับว่าเตือนแล้ว", n3 === 1 && same([await got(own), await got(only, SOON), await got(none, SOON)], [["busy"], ["busy"], []]) && (await P.kanbanCard.findUnique({ where: { id: none } })).reminderSentAt === null, [n3, await got(own), await got(only, SOON), await got(none, SOON)]);
    await P.kanbanWatcher.deleteMany({ where: { tenantId: T, targetType: "CARD", targetId: own } }); await follow("owner2", "CARD", own); await sweepCards("sweepOverdue", [own], new Date(Date.now() + DAY));
    chk("NK3K-17.8", "เลิกติดตามการ์ด = วันถัดไปไม่ได้ · คนที่ติดตามบอร์ดอยู่แล้วกดติดตามการ์ดเพิ่ม = เริ่มได้", same(await got(own), ["busy", "owner2"]), await got(own));
    for (const n of ["busy", "vw", "owner2"]) await setUserPreferences(uid[n], { kanbanEmailMode: "HOURLY" });
  });

  await section("18", "N3 cron ซ้อน: ชนดัชนีไม่ซ้ำ = อีกตัวทำไปแล้ว", async () => {
    const B = await mkBoard("ซ้อน", "PRIVATE", { ed: "EDITOR" }); const od = await mkCard(B, { people: ["ed"], dueAt: late() }); const sn = await mkCard(B, { people: ["vw"], ...soonAt() }); const ops0 = (await opsRows()).length;
    const n0 = [await sweepCards("sweepOverdue", [od]), await sweepCards("sweepDueSoonReminders", [sn])]; // ตัวแรกบันทึกไปแล้ว (sn: ไม่มีใครเปิดได้ = มีเหตุการณ์ แต่ยังไม่จอง)
    // ตัวที่สองอ่านก่อนตัวแรกเขียน: คำอ่าน "มีหรือยัง" ตอบว่าไม่มี ส่วนการเขียนชนดัชนีจริงของฐาน
    const was = P.$transaction; let hits = 0; const codes: unknown[] = []; const stale = (tx: Any) => new Proxy(tx, { get: (t, k) => k === "outboxEvent" ? { findUnique: async () => { hits++; return null; }, create: (a: Any) => t.outboxEvent.create(a).catch((e: Any) => { codes.push(e.code); throw e; }) } : t[k] });
    P.$transaction = (fn: Any, ...r: Any[]) => typeof fn === "function" ? was.call(P, (tx: Any) => fn(stale(tx)), ...r) : was.call(P, fn, ...r);
    let n1: number[]; try { n1 = (await broken(P.outboxEvent, "findMany", () => true, async () => [await sweepCards("sweepOverdue", [od]), await sweepCards("sweepDueSoonReminders", [sn])])).out; } finally { P.$transaction = was; }
    const ops = (await opsRows()).slice(ops0); chk("NK3K-18.1", "ตัวที่แพ้ชนดัชนีจริง (P2002) ทั้งเลยกำหนดและใกล้กำหนด: ไม่นับ ไม่ส่งซ้ำ ไม่มี ERROR ในบันทึกระบบ", same(n0, [1, 0]) && hits >= 2 && same(codes, ["P2002", "P2002"]) && same(n1, [0, 0]) && same(await got(od), ["ed"]) && same(await got(sn, SOON), []) && ops.length === 0, [n0, hits, codes, n1, await got(od), ops.map((l) => [l.message, l.detail])]);
    await invite(B, "vw"); const n2 = await sweepCards("sweepDueSoonReminders", [sn]); chk("NK3K-18.2", "ใบใกล้กำหนดที่ยังไม่มีใครได้ ไม่หายเพราะชนกัน: เชิญเข้าบอร์ดแล้วรอบถัดไปได้ใบ", n2 === 1 && same(await got(sn, SOON), ["vw"]), [n2, await got(sn, SOON)]);
  });
} catch (e) {
  chk("NK3K-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3k")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3K-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3k =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
