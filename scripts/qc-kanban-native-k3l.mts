// QC — บอร์ดงาน ใบ K3l (โครงการ native + API/MCP): เก็บตกหลัง K3k — บอร์ดในคลังอ่าน/แก้ไม่ได้ · กฎข้ามขั้น · เพดานใบเตือนต่อร้าน · ติดตามใบสะท้อน ·
//   ใกล้กำหนดกันซ้ำต่อคน · ย้อนป้ายที่เพิ่งสร้าง · กฎแจ้งเฉพาะคนที่เปิดบอร์ดได้ · คนถูกถอนสิทธิ์ไม่มีตัวตน
// เกณฑ์: ledger/native-plan/kanban-briefs/K3l.md + K3n.md ข้อ 2–4 · โครงร้าน/ผู้เรียกเหมือน k3k
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่ผู้ช่วย/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3N-l-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/ร้านของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3l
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
  try { await run(); } catch (e) { chk(`NK3L-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3l")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3l-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3N-l-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  /** ถอน/คืนสิทธิ์แบบที่ระบบทำจริง: แตะช่อง `acceptedAt` ช่องเดียว (คำสั่งเต็มใช้ที่ NK3L-2.3) */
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
  const opsRows = () => P.opsEvent.findMany({ where: { tenantId: { in: TENANTS }, source: "kanban.notice" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) as Promise<Any[]>;


  const { SHELVED_OPS } = (await import("@/lib/modules/kanban/api/shelved" as string).catch(() => ({ SHELVED_OPS: {} }))) as { SHELVED_OPS: Record<string, { at: string; need: string }> };
  const LIM = rem.SWEEP_LIMITS as { perTenant: number; total: number; scan: number; ms: number } | undefined;
  const shelve = (b: { id: string }, on = true) => P.kanbanBoard.update({ where: { id: b.id }, data: { status: on ? "ARCHIVED" : "ACTIVE", archivedAt: on ? new Date() : null } });
  const SHUT = "ถูกเก็บเข้าคลังแล้ว";
  const shut = (r: Res) => r.status === 409 && r.code === "state_conflict" && (r.msg ?? "").includes(SHUT);
  const doneCol = async (b: { id: string }) => (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, name: "เสร็จ", position: "a5", isDoneColumn: true } })).id as string;
  const step = async (cardId: string, who1: string | null, text = `ขั้น ${rand}`) => { const l = await P.kanbanChecklist.create({ data: { tenantId: T, cardId, title: "ขั้นตอน", position: "a0" } }); const i = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: l.id, text, position: "a0", assigneeUserId: who1 ? uid[who1] : null } }); return { list: l.id as string, item: i.id as string }; };
  const link = (b: { id: string }, c: string) => `/kanban/b/${b.id}?card=${c}`;
  const at = async (id: string) => (await P.kanbanCard.findUnique({ where: { id } })).reminderSentAt;
  const assign = async (cardId: string, n: string) => { await P.kanbanCardAssignee.create({ data: { cardId, userId: uid[n], tenantId: T } }); await P.kanbanCard.update({ where: { id: cardId }, data: { assigneeUserId: uid[n] } }); };

  for (const n of ["vw", "ed", "busy", "adm"]) await P.pushDevice.create({ data: { userId: uid[n], tenantId: T, expoToken: tokenOf(n), platform: "ios" } });

  // ═══ 1 งานของฉัน ═══
  await section("1", "งานของฉัน/รายการข้ามบอร์ด: การ์ดของบอร์ดในคลังไม่อยู่", async () => {
    const A = await mkBoard("พัก", "TENANT", { adm: "ADMIN", ed: "EDITOR" }); const B = await mkBoard("ทำอยู่", "TENANT", { adm: "ADMIN", ed: "EDITOR" });
    const a = await mkCard(A, { people: ["ed"], dueAt: late(), title: `พักไว้ ${rand}` }); const b = await mkCard(B, { people: ["ed"], dueAt: late(), title: `ทำอยู่ ${rand}` }); await mkCard(A, { people: ["ed"], completedAt: new Date() }); await mkCard(B, { people: ["ed"], completedAt: new Date() });
    const [sa, sb] = [await step(await mkCard(A), "ed"), await step(await mkCard(B), "ed")]; const wa = await mkCard(A); const wb = await mkCard(B); for (const c of [wa, wb]) await follow("ed", "CARD", c);
    const read = async (n = "ed") => { const r = await go(n)("GET", n === "ed" ? "/my-tasks" : `/my-tasks?userId=${uid.ed}`); const ids = (Object.values(r.data?.groups ?? {}).flat() as Any[]).map((x) => x.id); return { s: r.status, a: ids.includes(a), b: ids.includes(b), done: r.data?.counts?.doneThisWeek, over: r.data?.counts?.overdue, ia: r.text.includes(sa.item), ib: r.text.includes(sb.item), wa: r.text.includes(wa), wb: r.text.includes(wb) }; };
    const ALL2 = { s: 200, a: true, b: true, done: 2, over: 2, ia: true, ib: true, wa: true, wb: true }; const ONE = { s: 200, a: false, b: true, done: 1, over: 1, ia: false, ib: true, wa: false, wb: true };
    const r0 = await read(); await shelve(A); const r1 = await read(); const k1 = await read("คีย์ผู้ดูแล"); const t1 = await tool("ed", "kanban_my_tasks", { assignee: who.ed!.email }); await shelve(A, false); const r2 = await read();
    chk("NK3L-1.1", "เก็บบอร์ดแล้วการ์ด จำนวน รายการเช็กลิสต์ และที่ติดตามของบอร์ดนั้นหายจากงานของฉัน · บอร์ดอื่นอยู่ครบ · กู้แล้วกลับมาครบ", same(r0, ALL2) && same(r1, ONE) && same(r2, ALL2), [r0, r1, r2]);
    chk("NK3L-1.2", "คีย์ผู้ดูแลที่ถามงานของคนอื่น และผู้ช่วยในนามคน ได้ผลเดียวกัน", same(k1, ONE) && t1.mode === "read" && !JSON.stringify(t1.result).includes(a) && JSON.stringify(t1.result).includes(b), [k1, cut(t1, 300)]);
    const { listMyCards } = (await import("@/lib/modules/kanban/service" as string)) as Any; const { listMyChecklistItems } = (await import("@/lib/modules/kanban/checklists" as string)) as Any; await shelve(A);
    const web = [await listMyCards(T, SYS, uid.ed), await listMyCards(T, SYS, uid.ed, { userId: uid.ed, role: "STAFF", unitAccess: [], permissions: ALL })].map((l) => (l as Any[]).map((x) => x.id)); const items = (await listMyChecklistItems({ tenantId: T, systemId: SYS, actorUserId: uid.ed }, uid.ed)).map((x: Any) => x.id);
    chk("NK3L-1.3", "ตัวอ่านรุ่นเก่าของหน้าเว็บ/เครื่องมือ (`listMyCards` มีและไม่มีผู้ถาม · เช็กลิสต์) กรองเหมือนกัน", web.every((l) => !l.includes(a) && l.includes(b)) && !items.includes(sa.item) && items.includes(sb.item), [web, items]);
    const others = [await go("ed")("GET", `/search?q=${encodeURIComponent(`${rand}`)}&take=100`), await go("ed")("GET", "/watching"), await go("owner")("GET", "/overview?group=board&pageSize=100"), await go("owner")("GET", `/calendar?from=${encodeURIComponent(new Date(Date.now() - 9 * DAY).toISOString())}&to=${encodeURIComponent(new Date(Date.now() + DAY).toISOString())}`), await go("owner")("GET", "/reports/overdue")];
    chk("NK3L-1.4", "ตัวเทียบ: ค้นหา · ที่ติดตาม · ภาพรวม · ปฏิทิน · รายงาน กรองอยู่แล้ว (ไม่มีรหัสการ์ดของบอร์ดในคลัง)", others.every((r) => ok(r) && ![a, wa, A.id].some((x) => r.text.includes(x))) && others[0]!.text.includes(b), others.map((r) => [r.status, [a, wa, A.id].filter((x) => r.text.includes(x)), cut(why(r))]));
    await sweepCards("sweepOverdue", [b]); await shelve(B); const m = await sweepMail("sweepKanbanEmailHourly"); await shelve(B, false); chk("NK3L-1.5", "ใบเตือนออกแล้ว แต่บอร์ดถูกเก็บก่อนรอบอีเมลรายชั่วโมง: ไม่ส่งตามไป", (await got(b)).includes("ed") && !m.some((x) => x.text.includes(b)), m.map((x) => x.text));
  });

  // ═══ 2 อ่าน/แก้การ์ดและคอลัมน์ของบอร์ดในคลัง ═══
  type Kit = { B: Board; card: string; old: string; list: string; item: string; comment: string; file: string; rule: string; tpl: string; cold: string; field: string };
  const kit = async (name: string, visibility = "TENANT"): Promise<Kit> => {
    const B = await mkBoard(name, visibility, { adm: "ADMIN", ed: "EDITOR", busy: "VIEWER" }); await doneCol(B); const card = await mkCard(B, { people: ["ed"], dueAt: late(), title: `เนื้อหา ${rand}` }); const old = await mkCard(B, { status: "ARCHIVED", archivedAt: new Date() }); const s = await step(card, null);
    const cm = await P.kanbanComment.create({ data: { tenantId: T, cardId: card, authorUserId: uid.adm, body: "ความเห็น", mentions: [] } }); 
    const att = await P.kanbanAttachment.create({ data: { tenantId: T, cardId: card, fileId: `qc${rand}`, name: "a.txt", contentType: "text/plain", bytes: 1, uploadedById: uid.adm } }); const cold = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: "คอลัมน์พัก", position: "a9", status: "ARCHIVED", archivedAt: new Date() } })).id; const field = (await P.kanbanCustomField.create({ data: { tenantId: T, boardId: B.id, name: "ช่อง", type: "TEXT" } })).id;
    const rule = (await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: `ปุ่ม ${rand}`, kind: "CARD_BUTTON", event: "", conditions: [], actions: [{ type: "add_label", params: { labelId: B.label } }], actionType: "NOTIFY", actionConfig: {}, enabled: true } })).id as string;
    return { B, card, old, list: s.list, item: s.item, comment: cm.id, file: att.id, rule, tpl: "", cold, field };
  };
  /** op → params/input ที่ผ่านการตรวจรูป — ครบทุกแถวของตารางด่าน (2.0 เทียบ) */
  const callsOf = (k: Kit): Record<string, { params: Any; input: Any }> => {
    const [c, b, col] = [{ id: k.card }, { id: k.B.id }, { id: k.B.todo }]; const range = { from: new Date(Date.now() - DAY).toISOString(), to: new Date(Date.now() + DAY).toISOString() };
    return {
      "cards.get": { params: c, input: {} }, "cards.detail": { params: c, input: {} }, "cards.activity": { params: c, input: {} }, "comments.list": { params: c, input: {} }, "attachments.list": { params: c, input: {} }, "cards.links.list": { params: c, input: {} }, "cards.watch": { params: c, input: {} },
      "cards.list": { params: b, input: {} }, "boards.summary": { params: b, input: {} }, "boards.table": { params: b, input: {} }, "boards.calendar": { params: b, input: range }, "boards.timeline": { params: b, input: {} }, "boards.activity": { params: b, input: {} }, "boards.export.csv": { params: b, input: {} }, "columns.watch": { params: col, input: {} },
      "cards.update": { params: c, input: { title: "แก้ในคลัง" } }, "cards.move": { params: c, input: { toColumnId: k.B.doing } }, "cards.restore": { params: { id: k.old }, input: {} }, "cards.duplicate": { params: c, input: {} }, "cards.mirror": { params: c, input: { toBoardId: other.id } }, "cards.setDue": { params: c, input: { dueAt: null } },
      "cards.assignees.set": { params: c, input: { userIds: [uid.adm] } }, "cards.assignees.change": { params: c, input: { add: [uid.busy] } }, "cards.assignees.add": { params: c, input: { userId: uid.busy } }, "cards.assignees.remove": { params: { ...c, userId: uid.ed }, input: {} },
      "cards.labels.set": { params: c, input: { labelIds: [k.B.label] } }, "cards.labels.change": { params: c, input: { add: [k.B.label2] } }, "cards.labels.add": { params: c, input: { labelId: k.B.label } }, "cards.labels.remove": { params: { ...c, labelId: k.B.label }, input: {} },
      "cards.fields.set": { params: { ...c, fieldId: k.field }, input: { value: "x" } }, "cards.recurrence.set": { params: c, input: { rule: null } }, "cards.links.add": { params: c, input: { linkType: "URL", linkId: "https://example.com/k3l" } }, "cards.links.remove": { params: c, input: { linkRowId: NONE } }, "cards.cover": { params: c, input: { attachmentId: null } },
      "checklists.create": { params: c, input: { title: "ใหม่" } }, "comments.create": { params: c, input: { body: "ในคลัง" } }, "attachments.create": { params: c, input: { filename: "a.txt", contentType: "text/plain", dataBase64: "YQ==" } }, "templates.cards.create": { params: c, input: { name: `แม่แบบ ${rand}` } },
      "cards.bulk": { params: b, input: { cardIds: [k.card], dueAt: null } }, "checklists.update": { params: { id: k.list }, input: { title: "แก้" } }, "checklist-items.create": { params: { id: k.list }, input: { text: "เพิ่ม" } },
      "checklist-items.update": { params: { id: k.item }, input: { done: true } }, "checklist-items.move": { params: { id: k.item }, input: {} }, "comments.update": { params: { id: k.comment }, input: { body: "แก้ความเห็น" } }, "automation.buttons.run": { params: { id: k.rule }, input: { cardId: k.card } },
      "automation.rules.dryRun": { params: b, input: { name: "ลอง", kind: "RULE", event: "kanban.card.moved", conditions: [], actions: [{ type: "add_label", params: { labelId: k.B.label } }] } }, "columns.create": { params: b, input: { name: "ใหม่" } }, "columns.update": { params: col, input: { name: "เปลี่ยน" } }, "columns.move": { params: col, input: { afterColumnId: k.B.doing } }, "columns.move-all": { params: col, input: { toColumnId: k.B.doing } }, "columns.restore": { params: { id: k.cold }, input: {} },
      "cards.complete": { params: c, input: {} }, "cards.reopen": { params: c, input: {} }, "cards.archive": { params: c, input: { reason: "ทดสอบ K3l" } }, "columns.archive": { params: { id: k.B.doing }, input: { reason: "ทดสอบ K3l" } },
      "checklist-items.delete": { params: { id: k.item }, input: {} }, "checklists.delete": { params: { id: k.list }, input: {} }, "comments.delete": { params: { id: k.comment }, input: {} }, "attachments.delete": { params: { id: k.file }, input: {} }, "cards.bulkArchive": { params: b, input: { cardIds: [k.card], reason: "ทดสอบ K3l" } },
    };
  };
  const other = await mkBoard("ปลายทางสะท้อน", "TENANT", { adm: "ADMIN", ed: "EDITOR" });
  const snapBoard = async (b: { id: string }) => { const w = { where: { boardId: b.id }, orderBy: { id: "asc" } }; const cards = await P.kanbanCard.findMany(w); const inC = { where: { cardId: { in: cards.map((c: Any) => c.id) } }, orderBy: { id: "asc" } }; return JSON.stringify([cards, await P.kanbanColumn.findMany(w), await P.kanbanActivity.count({ where: { boardId: b.id } }), await P.kanbanChecklist.findMany(inC), await P.kanbanComment.findMany(inC), await P.kanbanChecklistItem.findMany({ where: { checklist: { card: { boardId: b.id } } }, orderBy: { id: "asc" } }), await P.kanbanCardAssignee.count({ where: { card: { boardId: b.id } } }), await P.kanbanCardLabel.count({ where: { card: { boardId: b.id } } }), await P.kanbanCardTemplate.count({ where: { boardId: b.id } })]); };

  await section("2", "บอร์ดในคลัง: อ่าน/แก้การ์ดและคอลัมน์ = 409", async () => {
    const k = await kit("ด่าน"); const calls = callsOf(k); const ids = Object.keys(SHELVED_OPS);
    // op ที่แตะการ์ด/คอลัมน์/ของในการ์ด หรืออ่านบอร์ดทั้งใบ ต้องอยู่ในตาราง หรืออยู่ในรายชื่อที่ตัดสินแล้วว่าใช้ได้ระหว่างอยู่ในคลัง
    // รายชื่อ "ใช้ได้ระหว่างอยู่ในคลัง" ไล่จากทะเบียน (K3m): คำสั่งอ่านทุกตัวถูกเรียกจริงแล้วต้องไม่มีการ์ดหลุด (2.0b) · คำสั่งเขียนต้องเป็นเส้นทางของการตั้งค่าบอร์ด หรืออยู่ในรายชื่อสั้นที่ตรวจเอง (2.0c)
    const outside = KANBAN_OPS.filter((o) => String(o.path).includes("{id}") && !SHELVED_OPS[o.id]); const SELF = ["cards.create", "cards.moveToBoard", "cards.createFromTemplate", "inbox.move"]; const ALWAYS = ["cards.unwatch", "columns.unwatch"];
    const KEPT = ["automation.runs.list", "boards.saveAsTemplate"]; // มติผู้คุม K3m: ผู้ดูแลบอร์ดเท่านั้น · บันทึกการทำงานใช้ไล่เหตุหลังเก็บ · แม่แบบ = ตั้งค่าบอร์ด
    const SETUP = /^\/(boards\/\{id\}(\/(restore|star|watch|email|members|labels|views|fields|card-templates|automation|save-as-template)(\/.*)?)?|(labels|views|fields|card-templates|automation\/rules|inbox|settings)\/.*)$/;
    const lost = outside.filter((o) => (o.kind === "read" ? !String(o.path).startsWith("/boards/{id}") : !SETUP.test(o.path) && ![...SELF, ...ALWAYS].includes(o.id))).map((o) => o.id); const ghost = [...ids, ...SELF, ...ALWAYS, ...KEPT].filter((id) => !KANBAN_OPS.some((o) => o.id === id)); const untried = ids.filter((id) => !calls[id]);
    chk("NK3L-2.0", `ทุกคำสั่งที่มี {id} ถูกตัดสินแล้ว · ตารางไม่มีชื่อเก่า · ข้อสอบลองครบทุกแถว (${ids.length})`, ids.length > 40 && outside.length > 40 && lost.length === 0 && ghost.length === 0 && untried.length === 0, [lost, ghost, untried]);
    await shelve(k.B); const before = await snapBoard(k.B); const bad: Any[] = []; let n = 0;
    for (const [id, c] of Object.entries(calls)) { n++; const r = await prop("adm", id, c.params, c.input); if (!shut(r)) bad.push([id, why(r)]); }
    chk("NK3L-2.1", `ผู้ดูแลบอร์ด (ทางยืนยันข้อเสนอ): ทุกคำสั่งในตาราง = 409 เดียวกับ cards.create · ไม่มีอะไรถูกเขียน (${n} คำสั่ง)`, n > 40 && bad.length === 0 && (await snapBoard(k.B)) === before, bad);
    const ways: Any[] = []; for (const c of ["adm", "ed", "คีย์แก้"]) for (const [m, p, body] of [["GET", `/cards/${k.card}/detail`], ["GET", `/cards/${k.card}`], ["GET", `/boards/${k.B.id}/cards`], ["PATCH", `/cards/${k.card}`, { title: "x" }], ["POST", `/cards/${k.card}/move`, { toColumnId: k.B.doing }], ["POST", `/cards/${k.card}/complete`], ["DELETE", `/cards/${k.card}`, REASON], ["PATCH", `/columns/${k.B.todo}`, { name: "x" }], ["PATCH", `/checklist-items/${k.item}`, { done: true }]] as [string, string, Any?][]) { await cool(); const r = await go(c)(m, p, body); if (!shut(r)) ways.push([c, m, p, why(r)]); }
    const tl = await tool("adm", "kanban_card_detail", { cardId: k.card, id: k.card }); chk("NK3L-2.2", "แอป คีย์ REST และเครื่องมือของผู้ช่วย ได้ด่านเดียวกัน · ไม่มีชื่อการ์ดหลุด", ways.length === 0 && tl.mode === "error" && !JSON.stringify(tl).includes(`เนื้อหา ${rand}`), [ways, cut(tl, 300)]);
    const peek: Any[] = []; let reads = 0; for (const o of outside.filter((x) => x.kind === "read" && !KEPT.includes(x.id))) { reads++; const r = await prop("adm", o.id, { id: k.B.id }, o.id === "boards.access.preview" ? { visibility: "PRIVATE" } : {}); if (!(ok(r) || (o.id === "boards.email.get" && r.status === 404)) || r.text.includes(`เนื้อหา ${rand}`) || r.text.includes(k.card)) peek.push([o.id, why(r)]); }
    chk("NK3L-2.0b", `คำสั่งอ่านที่ไม่อยู่ในตาราง (${reads} ตัว ไล่จากทะเบียน) ตอบได้ และไม่มีชื่อ/รหัสการ์ดของบอร์ดในคลัง`, reads > 8 && peek.length === 0, peek);
    const tplId = (await P.kanbanCardTemplate.create({ data: { tenantId: T, systemId: SYS, boardId: k.B.id, name: `แม่แบบ ${rand}`, title: "x" } })).id; const inb = (await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS, ownerUserId: uid.adm, title: "เข้า" } })).id; const selfIn: Record<string, [Any, Any]> = { "cards.create": [{ id: k.B.id }, { columnId: k.B.todo, title: "x" }], "cards.moveToBoard": [{ id: k.card }, { boardId: other.id }], "cards.createFromTemplate": [{ id: tplId }, { columnId: k.B.todo }], "inbox.move": [{ id: inb }, { boardId: k.B.id, columnId: k.B.todo }] };
    const selfBad: Any[] = []; for (const id of SELF) { const r = await prop("adm", id, selfIn[id]![0], selfIn[id]![1]); if (!shut(r)) selfBad.push([id, why(r)]); } await P.kanbanCardTemplate.delete({ where: { id: tplId } });
    chk("NK3L-2.0c", "คำสั่งเขียนนอกตารางที่แตะการ์ด ตรวจในตัวเอง = 409 เดียวกัน · ไม่มีอะไรถูกเขียน", selfBad.length === 0 && (await snapBoard(k.B)) === before, selfBad);
    const low = [await go("busy")("PATCH", `/cards/${k.card}`, { title: "x" }), await go("busy")("POST", `/boards/${k.B.id}/columns`, { name: "x" }), await go("คีย์อ่าน")("PATCH", `/cards/${k.card}`, { title: "x" }), await go("ed")("DELETE", `/columns/${k.B.todo}`, REASON)]; const readV = await go("busy")("GET", `/cards/${k.card}/detail`);
    chk("NK3L-2.3", "บทบาทไม่ถึง = 403 เหมือนเดิม (ไม่ใช่ 409) · ผู้ดูอ่านการ์ด = 409 พร้อมเหตุและรหัสบอร์ดที่ต้องกู้", low.every((r) => r.status === 403) && shut(readV) && /กู้คืนบอร์ด/.test(readV.msg ?? "") && same(JSON.parse(readV.text).error?.details, [{ path: "boardId", message: k.B.id }]), [low.map(why), why(readV)]);
    /** 404 เดียวกันทุกช่อง: รหัส ข้อความไทย ข้อความอังกฤษ คำแนะนำ และ `details` (ไม่เทียบ requestId) */
    const err = (r: Res) => { const b = JSON.parse(r.text); const { requestId: _r, ...e } = b.error ?? b; return e; }; const same404 = (x: Res, y: Res) => x.status === 404 && y.status === 404 && same(err(x), err(y)) && !!err(x).message_th && !!err(x).message_en;
    const H = await kit(HIDDEN, "PRIVATE"); await shelve(H.B); const hc = callsOf(H); const nc = callsOf({ B: { ...H.B, id: NONE, todo: NONE }, card: NONE, old: NONE, list: NONE, item: NONE, comment: NONE, file: NONE, rule: NONE, tpl: "", cold: NONE, field: NONE }); const leak: Any[] = [];
    for (const id of ids) { const [x, y] = [await prop("vw", id, hc[id]!.params, hc[id]!.input), await prop("vw", id, nc[id]!.params, nc[id]!.input)]; if (!same404(x, y) || x.text.includes(HIDDEN) || x.text.includes(SHUT)) leak.push([id, x.text, y.text]); }
    chk("NK3L-2.4", "บอร์ดลับในคลังที่มองไม่เห็น = 404 ทุกคำสั่ง ข้อความเดียวกับของที่ไม่มีจริง ไม่บอกว่าอยู่ในคลัง", leak.length === 0, leak);
    // K3n L-a: บอร์ดลับที่ **ใช้งานอยู่** + ใบสะท้อนบนบอร์ดลับ + สะท้อนไปบอร์ดที่การ์ดอยู่ · ทั้งทางข้อเสนอและประตูแอป
    await shelve(H.B, false); const leak2: Any[] = []; const pair = async (id: string, a: [Any, Any], b: [Any, Any]) => { const [x, y] = [await prop("vw", id, ...a), await prop("vw", id, ...b)]; if (!same404(x, y) || x.text.includes(HIDDEN)) leak2.push([id, x.text, y.text]); }; for (const id of ids) await pair(id, [hc[id]!.params, hc[id]!.input], [nc[id]!.params, nc[id]!.input]);
    const hm = await mirrorOf(await mkCard(other), H.B); await pair("cards.mirror", [{ id: hm }, { toBoardId: other.id }], [{ id: NONE }, { toBoardId: other.id }]); await pair("cards.mirror", [{ id: H.card }, { toBoardId: H.B.id }], [{ id: NONE }, { toBoardId: H.B.id }]); await cool();
    for (const [m, p, body] of [["POST", "move", { toColumnId: other.doing }], ["POST", "move", { toColumnId: H.B.doing }], ["POST", "mirror", { toBoardId: H.B.id }]] as [string, string, Any][]) for (const c of [H.card, hm]) { const [x, y] = [await go("vw")(m, `/cards/${c}/${p}`, body), await go("vw")(m, `/cards/${NONE}/${p}`, body)]; if (!same404(x, y)) leak2.push([p, x.text, y.text]); }
    chk("NK3L-2.14", "บอร์ดลับที่ใช้งานอยู่: ทุกคำสั่งในตารางตอบ 404 เท่ากับของที่ไม่มีจริงทุกช่อง (ไทย อังกฤษ รหัส details) รวมย้ายการ์ด และสะท้อนใบสะท้อน/สะท้อนไปบอร์ดเดิม", leak2.length === 0, leak2);
    const own = await mkBoard("ของคนอื่น", "TENANT", { adm: "ADMIN", vw: "VIEWER" }); const om = await mirrorOf(await mkCard(other), own); const mir = [await prop("adm", "cards.mirror", { id: om }, { toBoardId: other.id }), await prop("ed", "cards.mirror", { id: H.card }, { toBoardId: H.B.id }), await prop("vw", "cards.mirror", { id: om }, { toBoardId: other.id })]; chk("NK3L-2.15", "ตัวเทียบ: คนที่แก้การ์ดได้ยังได้เหตุเดิม (ใบสะท้อนสะท้อนซ้อนไม่ได้ · บอร์ดเดียวกับต้นฉบับ = 422) · ผู้ดู = 403", mir[0]!.status === 422 && /ตัวสะท้อนอยู่แล้ว/.test(mir[0]!.msg ?? "") && mir[1]!.status === 422 && /บอร์ดเดียวกับต้นฉบับ/.test(mir[1]!.msg ?? "") && mir[2]!.status === 403, mir.map(why));
    // K3n L-b: คำสั่งนอกตารางที่มี {id} — ไล่จากทะเบียน
    const hx = { boards: H.B.id, cards: H.card, columns: H.B.todo, labels: H.B.label, fields: H.field, rules: H.rule, views: (await P.kanbanBoardView.create({ data: { tenantId: T, systemId: SYS, boardId: H.B.id, scope: "BOARD", name: HIDDEN, config: {}, sortOrder: 0 } })).id, "card-templates": (await P.kanbanCardTemplate.create({ data: { tenantId: T, systemId: SYS, boardId: H.B.id, name: HIDDEN, title: "x" } })).id, inbox: (await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS, ownerUserId: uid.adm, title: HIDDEN } })).id } as Record<string, string>;
    const vwB = await mkBoard("ของ vw", "PRIVATE", { vw: "EDITOR" }); // ปลายทางที่ผู้ถามเขียนได้จริง — 404 ต้องมาจากของต้นทาง
    const inputs: Record<string, Any> = { "boards.update": { name: "x" }, "boards.archive": { reason: "ทดสอบ K3n" }, "boards.star": { starred: true }, "boards.access.preview": { visibility: "PRIVATE" }, "boards.members.add": { userId: uid.ed }, "boards.members.update": { role: "VIEWER" }, "boards.members.remove": { reason: "ทดสอบ K3n" }, "boards.saveAsTemplate": { name: "x" }, "cards.create": { columnId: NONE, title: "x" }, "cards.moveToBoard": { boardId: vwB.id }, "labels.create": { name: "x", color: "RED" }, "labels.update": { name: "x" }, "views.create": { name: "x", config: {} }, "views.update": { name: "x" }, "views.reorder": { viewIds: [NONE] }, "fields.create": { name: "x", type: "TEXT" }, "fields.update": { name: "x" }, "fields.reorder": { fieldIds: [NONE] }, "cards.createFromTemplate": { columnId: vwB.todo }, "templates.cards.update": { name: "x" }, "templates.cards.reorder": { templateIds: [NONE] }, "inbox.move": { boardId: vwB.id, columnId: vwB.todo }, "automation.rules.create": { name: "x", kind: "CARD_BUTTON", actions: [{ type: "archive", params: {} }] }, "automation.rules.toggle": { enabled: false }, "automation.rules.update": { name: "x" }, "automation.rules.delete": { reason: "ทดสอบ K3n" }, "boards.email.rotate": { reason: "ทดสอบ K3n" } };
    const leak3: Any[] = []; let tried = 0; for (const o of outside.filter((x) => x.id !== "settings.apiKeys.revoke")) { const seg = /([a-z-]+)\/\{id\}/.exec(o.path)![1]!; const more = o.path.includes("{userId}") ? { userId: uid.ed } : {}; const [x, y] = [await prop("vw", o.id, { id: hx[seg], ...more }, inputs[o.id] ?? {}), await prop("vw", o.id, { id: NONE, ...more }, inputs[o.id] ?? {})]; tried++; if (!same404(x, y) || x.text.includes(HIDDEN)) leak3.push([o.id, x.text.slice(0, 250), y.text.slice(0, 250)]); }
    const alive = (await P.kanbanCustomField.count({ where: { id: H.field } })) + (await P.kanbanBoardView.count({ where: { id: hx.views } })) + (await P.automationRule.count({ where: { id: H.rule, enabled: true } })) + (await P.kanbanCardTemplate.count({ where: { id: hx["card-templates"] } }));
    chk("NK3L-2.16", `คำสั่งนอกตารางที่มี {id} (${tried} คำสั่ง ไล่จากทะเบียน): ของบนบอร์ดลับ = 404 เท่ากับของที่ไม่มีจริงทุกช่อง · ไม่มีอะไรถูกแก้`, tried > 45 && leak3.length === 0 && alive === 4, [leak3, alive]); await cool();
    const g = await go("adm")("GET", `/boards/${k.B.id}`); const v = g.data?.viewerCan ?? {}; const OFF = ["moveCard", "createCard", "restoreCard", "bulkUpdate", "bulkArchive", "createColumn", "renameColumn", "configureColumn", "moveColumn", "archiveColumn", "restoreColumn", "archiveBoard"]; const free = [await go("adm")("GET", `/boards/${k.B.id}/archive`), await go("adm")("GET", `/boards/${k.B.id}/labels`), await go("adm")("GET", `/boards/${k.B.id}/members`), await go("adm")("GET", `/boards/${k.B.id}/columns`), await go("adm")("DELETE", `/cards/${k.card}/watch`), await go("adm")("PATCH", `/boards/${k.B.id}`, { name: `ในคลัง ${rand}` })];
    chk("NK3L-2.5", "หัวบอร์ดยังเปิดได้: สถานะ จำนวนการ์ด ปุ่มกู้ · ไม่ส่งการ์ด · ปุ่มการ์ด/คอลัมน์เป็นเท็จ ปุ่มตั้งค่าบอร์ดเหมือนเดิม · คลังของบอร์ด ป้าย สมาชิก ชื่อบอร์ด เลิกติดตาม ใช้ได้", ok(g) && g.data.status === "ARCHIVED" && g.data.cardCount === 1 && g.data.columns.length === 3 && g.data.columns.every((c: Any) => c.cards.length === 0) && !g.text.includes(`เนื้อหา ${rand}`) && v.restoreBoard === true && v.rename === true && v.createLabel === true && OFF.every((x) => v[x] === false) && free.every(ok), [g.data?.cardCount, v, free.map(why)]);
    const key = `${TAG}-shelf`; const again = async () => shape(await gw.PATCH(new Request(`http://x/api/mobile/v1/kanban/cards/${k.card}`, { method: "PATCH", headers: { authorization: `Bearer ${who.ed!.tok}`, "x-tenant-id": T, "x-shark-system": SYS, "idempotency-key": key, "content-type": "application/json" }, body: JSON.stringify({ title: `หลังกู้ ${rand}` }) }), { params: Promise.resolve({ module: "kanban", path: ["cards", k.card] }) }));
    const i1 = await again(); const back = await go("adm")("POST", `/boards/${k.B.id}/restore`); const i2 = await again(); chk("NK3L-2.6", "กู้บอร์ดแล้วส่งซ้ำด้วยรหัสกันซ้ำเดิม = สำเร็จ ไม่ได้ 409 เก่า", shut(i1) && ok(back) && ok(i2) && (await P.kanbanCard.findUnique({ where: { id: k.card } })).title === `หลังกู้ ${rand}`, [why(i1), why(back), why(i2)]);
    const live: Any[] = []; for (const [id, c] of Object.entries(calls)) { if (id === "attachments.create") continue; const r = await prop("adm", id, c.params, c.input); if ((r.msg ?? "").includes(SHUT)) live.push([id, why(r)]); if (id.split(".")[1] !== undefined && ["automation.rules.dryRun", "cards.get", "cards.detail", "cards.list", "boards.table", "boards.summary", "boards.calendar", "boards.timeline", "cards.update", "cards.move", "columns.update", "cards.complete", "cards.reopen", "comments.create", "checklist-items.update"].includes(id) && !ok(r)) live.push([id, "ควรสำเร็จ", why(r)]); }
    chk("NK3L-2.7", "ตัวเทียบ: บอร์ดใช้งานอยู่ ไม่มีคำสั่งไหนติดด่านคลัง และคำสั่งหลักทำได้จริง", live.length === 0, live);
  });

  await section("2b", "ใบสะท้อนกับบอร์ดในคลัง · เลิกทำ", async () => {
    const S = await kit(`${HIDDEN}ต้น`, "PRIVATE"); const D = await mkBoard("ใบสะท้อน", "PRIVATE", { vw: "EDITOR", ed: "EDITOR" }); const mir = await mirrorOf(S.card, D, { title: `เนื้อหา ${rand}` }); await shelve(S.B);
    const a = [await go("vw")("GET", `/cards/${mir}/detail`), await go("vw")("PATCH", `/checklist-items/${S.item}`, { done: true }), await go("vw")("PATCH", `/cards/${mir}`, { title: `ผ่านสะท้อน ${rand}` }), await go("ed")("PATCH", `/checklist-items/${S.item}`, { done: false })]; const b = [await go("ed")("GET", `/cards/${S.card}`), await go("adm")("PATCH", `/checklist-items/${S.item}`, { done: true })];
    chk("NK3L-2.8", "ต้นฉบับอยู่บอร์ดในคลัง: คนของบอร์ดที่มีใบสะท้อนทำงานต่อได้ (อ่าน ติ๊ก แก้) · เปิดที่ต้นฉบับ หรือคนที่มีแต่บอร์ดในคลัง = 409", a.every(ok) && b.every(shut), [a.map(why), b.map(why)]);
    await shelve(S.B, false); await shelve(D); const c = [await go("vw")("GET", `/cards/${mir}/detail`), await go("vw")("POST", `/cards/${mir}/move`, { toColumnId: D.doing })]; const e = [await go("ed")("GET", `/cards/${S.card}/detail`), await go("ed")("PATCH", `/checklist-items/${S.item}`, { done: true })]; chk("NK3L-2.9", "ใบสะท้อนอยู่บอร์ดในคลัง = 409 · ต้นฉบับบนบอร์ดที่ใช้งานอยู่ไม่กระทบ", c.every(shut) && e.every(ok), [c.map(why), e.map(why)]);
    // K3m M1: คนที่แก้ได้ผ่านบอร์ดของใบสะท้อนเท่านั้น (ไม่มีบทบาท หรือเป็นแค่ผู้ดู ที่บอร์ดต้นฉบับ) — ด่านดูบอร์ดของใบสะท้อน
    const M = await kit(`${HIDDEN}เช็ก`, "PRIVATE"); const N = await mkBoard("ที่นั่งหนึ่ง", "PRIVATE", { vw: "EDITOR", busy: "EDITOR", noname: "VIEWER" }); const N2 = await mkBoard("ที่นั่งสอง", "PRIVATE", { vw: "EDITOR" }); const seat = await mirrorOf(M.card, N, { title: `เนื้อหา ${rand}` }); await shelve(N2);
    const six = (list: string, item: string): [string, Any, Any][] => [["checklists.update", { id: list }, { title: "แก้ผ่านใบ" }], ["checklist-items.create", { id: list }, { text: "เพิ่มผ่านใบ" }], ["checklist-items.update", { id: item }, { done: true }], ["checklist-items.move", { id: item }, {}], ["checklist-items.delete", { id: item }, {}], ["checklists.delete", { id: list }, {}]];
    const all6 = async (n: string, list = M.list, item = M.item) => { const out: Res[] = []; for (const [id, p, i] of six(list, item)) out.push(await prop(n, id, p, i)); return out; }; const boardIn = (r: Res) => (JSON.parse(r.text).details ?? [])[0]?.message as string | undefined; const shutAt = (rs: Res[], b: string) => rs.length === 6 && rs.every((r) => shut(r) && boardIn(r) === b && !r.text.includes(HIDDEN) && (b === M.B.id || !r.text.includes(M.B.id)));
    const s0 = await snapBoard(M.B); await shelve(N); const d1 = [await all6("vw"), await all6("busy")]; const viaApp = [await go("vw")("PATCH", `/checklist-items/${M.item}`, { done: true }), await go("vw")("PATCH", `/checklists/${M.list}`, { title: "x" })]; const own = await go("ed")("PATCH", `/checklist-items/${M.item}`, { done: false }); const s1 = await snapBoard(M.B);
    chk("NK3L-2.11", "บอร์ดของใบสะท้อนอยู่ในคลัง ต้นฉบับใช้งานอยู่: ผู้แก้ไขของบอร์ดใบสะท้อนเท่านั้น (และผู้ดูของต้นฉบับ) แก้เช็กลิสต์ครบ 6 คำสั่ง = 409 รหัสบอร์ดของใบสะท้อน ไม่มีรหัส/ชื่อต้นฉบับ ไม่มีอะไรถูกเขียน · ผู้แก้ไขของต้นฉบับทำได้", d1.every((r) => shutAt(r, N.id)) && viaApp.every(shut) && ok(own) && s0 === s1, [d1.map((l) => l.map((r) => [why(r), r.text.slice(0, 200)])), viaApp.map(why), why(own), s0 === s1]);
    await shelve(M.B); const d2 = await all6("vw"); const d3 = await all6("ed"); const d4 = await all6("noname"); const none = await all6("mgrX"); const ghosts = await all6("mgrX", NONE, NONE); chk("NK3L-2.12", "ทั้งสองบอร์ดอยู่ในคลัง: คนของใบสะท้อน = 409 รหัสบอร์ดของเขา · คนของต้นฉบับ = 409 รหัสต้นฉบับ · ผู้ดูของใบสะท้อน/คนนอก = 404 เดิม ข้อความเดียวกับของที่ไม่มีจริง", shutAt(d2, N.id) && shutAt(d3, M.B.id) && [...d4, ...none, ...ghosts].every((r) => r.status === 404 && !r.text.includes(SHUT) && !r.text.includes(N.id)) && none.every((r, i) => r.msg === ghosts[i]!.msg) && s0 === (await snapBoard(M.B)), [d2.map(why), d3.map(why), d4.map(why), none.map(why), ghosts.map(why)]);
    await P.kanbanCard.update({ where: { id: seat }, data: { status: "ARCHIVED" } }); const d5 = await all6("vw"); await P.kanbanCard.update({ where: { id: seat }, data: { status: "ACTIVE" } }); await shelve(N, false); const d6 = await go("vw")("PATCH", `/checklist-items/${M.item}`, { done: true }); await shelve(M.B, false); await mirrorOf(M.card, N2); await shelve(N); const d7 = await go("vw")("PATCH", `/checklist-items/${M.item}`, { done: false }); await shelve(N2, false); const d8 = await all6("vw"); const d9 = (await P.kanbanChecklist.count({ where: { id: M.list } })) as number;
    chk("NK3L-2.13", "ใบสะท้อนถูกเก็บแล้ว = 404 เดิม · ต้นฉบับในคลัง ใบสะท้อนใช้งาน = แก้ได้ (มติเจ้าของ) · มีสองใบสะท้อน บอร์ดหนึ่งใช้งานอยู่ = แก้ได้ครบ 6 คำสั่ง ทั้งสองในคลัง = 409", d5.every((r) => r.status === 404) && ok(d6) && shut(d7) && d8.every(ok) && d9 === 0, [d5.map(why), why(d6), why(d7), d8.map(why), d9]);
    const U = await kit("เลิกทำ"); const mv = await go("ed")("POST", `/cards/${U.card}/move`, { toColumnId: U.B.doing }); const cp = await go("ed")("POST", `/cards/${U.card}/complete`); await shelve(U.B); const undo = (t: string) => go("ed")("POST", "/undo", { token: t }); const r1 = [await undo(cp.data?.undoToken), await undo(mv.data?.undoToken)]; await shelve(U.B, false); const r2 = await undo(cp.data?.undoToken);
    chk("NK3L-2.10", "เลิกทำบนบอร์ดในคลัง = 409 โดย token ยังไม่ถูกใช้ · กู้บอร์ดแล้วเลิกทำได้", ok(mv) && ok(cp) && r1.every(shut) && ok(r2) && (await P.kanbanCard.findUnique({ where: { id: U.card } })).columnId === U.B.doing, [r1.map(why), why(r2)]);
  });

  // ═══ 3 กฎอัตโนมัติ ═══
  await section("3", "กฎ: ใบใหม่สร้างไม่ได้เพราะปลายทางในคลัง = ล้มโดยไม่ทำขั้นใด · แจ้งเฉพาะคนที่เปิดบอร์ดได้", async () => {
    const B = await mkBoard("กฎ", "PRIVATE", { adm: "ADMIN", ed: "EDITOR", busy: "VIEWER" }); const X = await mkBoard(`${HIDDEN}เป้า`, "PRIVATE", {}); const L = await mkBoard("เป้าสด", "TENANT", {}); await shelve(X); await P.kanbanColumn.update({ where: { id: L.doing }, data: { status: "ARCHIVED" } });
    const rule = async (actions: Any[], o: Any = {}) => (await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: `กฎ ${rand}`, kind: "CARD_BUTTON", event: "", conditions: [], actions, actionType: "NOTIFY", actionConfig: {}, enabled: true, ...o } })).id as string; const make = (boardId: string, columnId?: string) => ({ type: "create_card", params: { boardId, ...(columnId ? { columnId } : {}), title: `จากกฎ ${rand}` } }); const lab = { type: "add_label", params: { labelId: B.label } };
    const press = async (id: string, c: string) => go("adm")("POST", `/automation/buttons/${id}/run`, { cardId: c }); const runOf = (id: string) => P.automationRun.findFirst({ where: { ruleId: id }, orderBy: { createdAt: "desc" } }) as Promise<Any>; const has = (c: string) => P.kanbanCardLabel.count({ where: { cardId: c, labelId: B.label } }) as Promise<number>; const made = (b: { id: string }) => P.kanbanCard.count({ where: { boardId: b.id } }) as Promise<number>;
    // K3n G2 (มติผู้คุม แทนการข้ามของ K3l/K3m): ตรวจปลายทางของทุกขั้น "สร้างการ์ด" ก่อนเริ่มขั้นแรก — ขั้นใดอยู่ในคลัง = ล้มตรงขั้นนั้น ไม่ทำขั้นใดเลย
    const { runForKanbanEvent } = (await import("@/lib/modules/kanban/automation" as string)) as Any; const say0 = { type: "notify", params: { to: [uid.vw], message: "x" } }; // vw เปิดบอร์ดไม่ได้ = ขั้นนี้ถูกข้าม
    const fin = await doneCol(B); const arc = { type: "archive", params: {} }; const mv = (columnId: string) => ({ type: "move_column", params: { columnId } }); const cardNow = async (id: string) => { const c = await P.kanbanCard.findUnique({ where: { id } }); return [c.status, c.columnId === B.todo ? "todo" : c.columnId === fin ? "fin" : c.columnId === B.doing ? "doing" : c.columnId, !!c.completedAt]; };
    const go1 = async (actions: Any[]) => { const c = await mkCard(B); const id = await rule(actions); const p = await press(id, c); return { id, p, run: await runOf(id), now: await cardNow(c), has: await has(c) }; }; const STILL = ["ACTIVE", "todo", false];
    const reason = (d: string) => /^(?:due:\d{4}-\d{2}-\d{2} · )?การกระทำที่ (\d+) \(([^)]*)\): ([\s\S]*)$/.exec(d ?? ""); const APP_OK = /^[฀-๿0-9 ()/·—–\-,.%“”‘’"'!?:]+$/; // รูปเดียวกับ `wire.ts` ของแอป (เหตุยาวเกิน 140 หรือมีตัวแปลก = แอปไม่แสดง)
    const downAt = (run: Any, n: number) => { const m = reason(run?.detail); return run?.status === "FAILED" && Number(m?.[1]) === n && m?.[2] === "สร้างการ์ด" && /^(บอร์ด|คอลัมน์)ปลายทางอยู่ในคลัง — /.test(m[3]!) && /ยังไม่ได้ทำขั้นใด/.test(m[3]!) && !/ถูกเก็บหรือปิด/.test(m[3]!) && m[3]!.length <= 140 && APP_OK.test(m[3]!) && !run.detail.includes(HIDDEN); };
    const halted = (r: Any, n: number) => downAt(r.run, n) && r.p.status === 422 && (r.p.msg ?? "").includes(`การกระทำที่ ${n} — `) && /คลัง/.test(r.p.msg ?? "") && !r.p.text.includes(HIDDEN) && r.has === 0 && same(r.now, STILL); const show = (rs: Any[]) => rs.map((r) => [why(r.p), r.run?.status, r.run?.detail, r.now, r.has]);
    const n1 = await go1([make(X.id), lab]); const n2 = await go1([lab, make(L.id, L.doing), make(L.id)]); const n3 = await go1([lab, make(L.id), make(X.id)]);
    chk("NK3L-3.1", "บอร์ดปลายทางในคลัง: กฎล้มตรงขั้นสร้างการ์ดพร้อมเหตุ ปุ่ม = 422 ไม่ใช่ 200 · ไม่ทำขั้นใด (ไม่ติดป้าย) · ไม่มีชื่อบอร์ดที่มองไม่เห็น", halted(n1, 1) && (await made(X)) === 0, show([n1]));
    chk("NK3L-3.2", "คอลัมน์ปลายทางในคลัง หรือมีหลายใบและใบหลังสร้างไม่ได้: ตรวจก่อนเริ่มขั้นแรก ⇒ ขั้นก่อนหน้าไม่ทำ ใบแรกไม่เกิด", halted(n2, 2) && halted(n3, 3) && (await made(L)) === 0, [show([n2, n3]), await made(L)]);
    const ok1 = await go1([say0, lab]); const log = await go("adm")("GET", `/boards/${B.id}/automation/runs`); const row = (id: string) => log.data?.items?.find((x: Any) => x.ruleId === id); chk("NK3L-3.3", "ประวัติการทำงาน: สร้างไม่ได้ = ล้มพร้อมเหตุ `skippedSteps` เท็จ · แจ้งเตือนไม่มีผู้รับ = สำเร็จ บอกว่าข้ามขั้นไหนเพราะอะไร `skippedSteps` จริง · ไม่มีชื่อบอร์ดลับ", row(n1.id)?.status === "FAILED" && row(n1.id)?.skippedSteps === false && row(n1.id)?.detail === n1.run?.detail && row(ok1.id)?.status === "OK" && row(ok1.id)?.skippedSteps === true && /^ข้ามการกระทำที่ 1 \(/.test(ok1.run?.detail ?? "") && ok1.has === 1 && !log.text.includes(HIDDEN), [row(n1.id), row(ok1.id), ok1.has]);
    const c3 = await mkCard(B); const r3 = await rule([say0, { type: "move_column", params: { columnId: NONE } }, lab]); const p3 = await press(r3, c3); const u3 = await runOf(r3); const r4 = await rule([lab, make(NONE), arc]); const c4 = await mkCard(B); const p4 = await press(r4, c4); const r4b = await rule([arc, make(L.id, NONE)]); const c4b = await mkCard(B); const p4b = await press(r4b, c4b); const plain = await rule([lab]); const p5 = await press(plain, await mkCard(B)); const u5 = await runOf(plain);
    chk("NK3L-3.4", "ตัวเทียบ: ขั้นที่ผิดจริงยังล้มและหยุด (ย้ายไม่ได้หลังข้ามการแจ้งเตือน: เหตุที่ล้มขึ้นก่อน เลขขั้นที่ข้ามต่อท้าย) · บอร์ด/คอลัมน์ปลายทางไม่มีจริง = ล้มก่อนทำขั้นใดเหมือนกัน · กฎปกติไม่มีข้อความข้าม", p3.status === 422 && u3?.status === "FAILED" && /^การกระทำที่ 2/.test(u3?.detail ?? "") && /ข้ามการกระทำที่ 1/.test(u3?.detail ?? "") && (await has(c3)) === 0 && p4.status === 422 && (await has(c4)) === 0 && same(await cardNow(c4), STILL) && p4b.status === 422 && same(await cardNow(c4b), STILL) && ok(p5) && same(p5.data.skipped, []) && u5?.detail === null, [why(p3), u3?.detail, why(p4), await cardNow(c4), why(p4b), await cardNow(c4b), why(p5), u5]);
    await shelve(X, false); const c6 = await mkCard(B); const p6 = await press(n1.id, c6); chk("NK3L-3.5", "กู้บอร์ดปลายทางแล้ว: กฎเดิมสร้างการ์ดและทำขั้นถัดไปได้", ok(p6) && same(p6.data.skipped, []) && (await made(X)) === 1 && (await has(c6)) === 1, [why(p6), p6.data]); await shelve(X);
    const fire = async (actions: Any[], event: string, o: Any = {}) => { const c = await mkCard(B, o); const id = await rule(actions, { kind: "RULE", event }); const fired = await runForKanbanEvent({ tenantId: T, type: event, payload: { cardId: c, boardId: B.id } }); return { id, fired, run: await runOf(id), now: await cardNow(c), has: await has(c) }; };
    const e1 = await fire([make(X.id), lab], "kanban.card.moved"); const DONE = ["ACTIVE", "fin", true]; const e2 = await fire([make(X.id), lab], "kanban.card.completed", { columnId: fin, completedAt: new Date() }); const e3 = await fire([make(X.id), arc], "kanban.card.completed"); const log2 = await go("adm")("GET", `/boards/${B.id}/automation/runs`); const row2 = (id: string) => log2.data?.items?.find((x: Any) => x.ruleId === id);
    chk("NK3L-3.6", "กฎที่ทำงานเองจากเหตุการณ์ได้ผลเดียวกับปุ่ม: ล้ม ไม่ทำขั้นใด", e1.fired === 1 && downAt(e1.run, 1) && e1.has === 0 && same(e1.now, STILL), [e1]);
    const board1 = await rule([make(X.id)], { kind: "BOARD_BUTTON" }); const pb = await go("adm")("POST", `/automation/buttons/${board1}/run`, {}); chk("NK3L-3.12", "ปุ่มของบอร์ด (ไม่มีการ์ดต้นทาง) ก็ล้มพร้อมเหตุ", pb.status === 422 && downAt(await runOf(board1), 1), [why(pb), await runOf(board1)]);
    const x0 = await made(X); const m1 = await go1([make(X.id), lab, arc]); const m2 = await go1([lab, make(X.id), mv(B.doing), mv(fin)]); const m3 = await go1([make(L.id, L.doing), arc]); const m7 = await go1([arc, make(X.id)]); const m8 = await go1([lab, mv(fin), make(L.id), make(X.id)]); const m4 = await go1([make(X.id), mv(B.doing), lab]); const l0 = await made(L);
    chk("NK3L-3.9", "กฎส่งต่องานทุกรูป: สร้างแล้วเก็บ · สร้างแล้วปิด · **เก็บก่อนแล้วสร้าง** · ปิดก่อนแล้วสร้าง · ย้ายคอลัมน์ธรรมดา — ใบเดิมอยู่ที่เดิม ไม่ถูกเก็บ/ย้าย/ปิด ไม่มีใบใหม่", halted(m1, 1) && halted(m2, 2) && halted(m3, 1) && halted(m7, 2) && halted(m8, 4) && halted(m4, 1) && (await made(X)) === x0 && l0 === 0, [show([m1, m2, m3, m7, m8, m4]), l0]);
    const m5 = await go1([make(L.id), arc]); const m6 = await go1([say0, arc]); const m9 = await go1([arc, make(L.id)]);
    chk("NK3L-3.10", "ตัวเทียบ: ปลายทางใช้งานอยู่ = สร้างแล้วเก็บ หรือเก็บแล้วสร้างได้ · ข้ามการแจ้งเตือนแล้วทำต่อ (ไม่ใช่งานหาย)", ok(m5.p) && m5.now[0] === "ARCHIVED" && ok(m9.p) && m9.now[0] === "ARCHIVED" && (await made(L)) === l0 + 2 && ok(m6.p) && m6.now[0] === "ARCHIVED" && same(m6.p.data.skipped?.map((x: Any) => x.step), [1]), show([m5, m6, m9]));
    chk("NK3L-3.11", "เมื่องานเสร็จ → สร้างการ์ดที่บอร์ดถัดไป: ล้มพร้อมเหตุในประวัติ (เดิมขึ้นว่าสำเร็จ) ใบที่เสร็จยังเสร็จ เหตุไม่อ้างว่ายังไม่ปิด · เมื่อเสร็จ → สร้างแล้วเก็บ = ใบเดิมไม่ถูกเก็บ", downAt(e2.run, 1) && same(e2.now, DONE) && e2.has === 0 && downAt(e3.run, 1) && same(e3.now, STILL) && [e2, e3].every((e) => row2(e.id)?.status === "FAILED" && row2(e.id)?.skippedSteps === false), [e2, e3, row2(e2.id)]);
    { const wasOne = P.kanbanBoard.findFirst; let seen = 0; P.kanbanBoard.findFirst = async (...a: Any[]) => { const out = await wasOne.apply(P.kanbanBoard, a); if ((a[0] as Any)?.where?.id === L.id && ++seen === 1) await shelve(L); return out; }; let rc: Any; try { rc = await go1([lab, make(L.id)]); } finally { P.kanbanBoard.findFirst = wasOne; await shelve(L, false); } chk("NK3L-3.13", "ปลายทางถูกเก็บหลังตรวจแต่ก่อนถึงขั้นนั้น: ยังล้ม (ไม่ใช่ข้าม) ขั้นก่อนหน้าคงไว้ และเหตุไม่อ้างว่ายังไม่ได้ทำขั้นใด", seen >= 2 && rc.p.status === 422 && rc.run?.status === "FAILED" && /^การกระทำที่ 2 \(สร้างการ์ด\): บอร์ดปลายทางอยู่ในคลัง/.test(rc.run.detail) && !/ยังไม่ได้ทำขั้นใด/.test(rc.run.detail) && rc.has === 1, [seen, show([rc])]); }
    // K3p L3: ฐานสะดุดระหว่างตรวจปลายทาง — error ดิบ (รวมที่มีอักษรไทยปน) ห้ามถึงผู้กดปุ่ม ประวัติ หรือ log · ตารางที่สะดุด = บอร์ด · คอลัมน์ที่ระบุ · คอลัมน์แรก
    { const RAW = `Can't reach database server at db-${rand}.internal:5432`; const NEUTRAL = "ตรวจปลายทางของการ์ดใหม่ไม่สำเร็จ ลองใหม่อีกครั้ง · ยังไม่ได้ทำขั้นใดของกฎนี้"; const out: Any[] = []; let hits = 0;
      for (const [model, act, raw] of [["kanbanBoard", make(L.id), RAW], ["kanbanColumn", make(L.id, L.todo), RAW], ["kanbanColumn", make(L.id), RAW], ["kanbanBoard", make(L.id), `${RAW} ลูกค้าลับ`]] as const) {
        const wasFind = P[model].findFirst; const hit = (w: Any) => (model === "kanbanBoard" ? w?.id === L.id : w?.boardId === L.id); P[model].findFirst = async (...a: Any[]) => { if (hit((a[0] as Any)?.where)) { hits++; throw new Error(raw); } return wasFind.apply(P[model], a); }; try { out.push(await go1([lab, act])); } finally { P[model].findFirst = wasFind; } }
      const ops = await P.opsEvent.findMany({ where: { tenantId: T, source: "kanban.automation", message: { contains: "ตรวจปลายทาง" } } }) as Any[]; const hist = await go("adm")("GET", `/boards/${B.id}/automation/runs`); const clean = (t: string) => !/reach database|internal:5432|ลูกค้าลับ/.test(t);
      chk("NK3P-1.1", "ฐานสะดุดระหว่างตรวจปลายทาง: ผู้กดปุ่มและประวัติเห็นข้อความกลาง ไม่มีเนื้อ error ดิบ (แม้ของดิบมีอักษรไทย) · รูปข้อความเดิมที่แอปอ่านได้ · ไม่ทำขั้นใด · log มีรหัสกฎ ไม่มีเนื้อ error", hits === 4 && out.every((r) => r.p.status === 422 && (r.p.msg ?? "").includes(`การกระทำที่ 2 — ${NEUTRAL}`) && clean(r.p.text) && r.run?.status === "FAILED" && r.run.detail === `การกระทำที่ 2 (สร้างการ์ด): ${NEUTRAL}` && APP_OK.test(reason(r.run.detail)![3]!) && NEUTRAL.length <= 140 && r.has === 0 && same(r.now, STILL)) && ok(hist) && clean(hist.text) && ops.length === 4 && ops.every((o) => clean(`${o.message} ${o.detail}`)) && out.every((r) => ops.some((o) => (o.detail ?? "").includes(r.id))), [hits, show(out), ops.map((o) => o.detail)]); }
    // L5
    await P.appNotification.deleteMany({ where: { tenantId: T } }); net.push.length = 0; const say = (to: unknown) => ({ type: "notify", params: { to, message: `ใบ {ชื่อการ์ด} {บอร์ด}` } }); const SECRET = `ชื่อลับ ${rand}`; const c8 = await mkCard(B, { people: ["vw", "ed"], createdById: uid.vw, title: SECRET }); const q = [await press(await rule([say("assignees")]), c8), await press(await rule([say([uid.vw!, uid.busy!, uid.ed!])]), c8), await press(await rule([say("creator"), lab]), c8), await press(await rule([say("admins")]), c8)];
    const nv = await inbox("vw"); const cnt = async (n: string) => (await inbox(n)).length; chk("NK3L-3.7", "กฎแจ้งเตือน: คนที่เปิดบอร์ดไม่ได้ (ผู้รับผิดชอบ · รายชื่อที่เลือก · ผู้สร้าง) ไม่ได้ใบและไม่ได้ push · คนที่เปิดได้ได้ครบ · ผู้ดูแล/เจ้าของร้านได้", q.every(ok) && nv.length === 0 && !net.push.some((x) => x.to === tokenOf("vw")) && same([await cnt("ed"), await cnt("busy"), await cnt("adm"), await cnt("owner")], [2, 1, 1, 1]) && (await inbox("ed")).every((x) => x.body.includes(SECRET)), [q.map(why), nv.map((x) => x.body), await cnt("ed"), await cnt("busy"), await cnt("adm"), await cnt("owner")]);
    chk("NK3L-3.8", "ไม่เหลือผู้รับที่เปิดได้ = ข้ามขั้นพร้อมเหตุ ขั้นถัดไปทำต่อ", same(q[2]!.data?.skipped?.map((x: Any) => x.step), [1]) && (await has(c8)) === 1, q[2]!.data);
  });

  // ═══ 4 เพดานใบเตือน ═══
  await section("4", "เพดานต่อร้าน · วนทุกร้าน · ลองซ้ำท้ายรอบ", async () => {
    if (!LIM) throw new Error("ไม่มี SWEEP_LIMITS");
    const was = { ...LIM }; const B = await mkBoard("คิว", "PRIVATE", { ed: "EDITOR" }); const BZ = await mkBoard("คิวร้านอื่น", "TENANT", {}, { tenantId: TB, systemId: SYSB }); let zn = 50;
    const z = async (dueAt: Date) => (await P.kanbanCard.create({ data: { tenantId: TB, systemId: SYSB, boardId: BZ.id, columnId: BZ.todo, title: `ร้านอื่น ${rand}`, position: `c${++zn}`, cardNo: zn, assigneeUserId: uid.out, dueAt } })).id as string; const zs = async (id: string) => (await P.appNotification.count({ where: { tenantId: TB, title: OD, body: { contains: id } } })) as number; const many = async (n: number, o: (i: number) => Any) => { const l: string[] = []; for (let i = 0; i < n; i++) l.push(await mkCard(B, o(i))); return l; };
    try {
      LIM.perTenant = 3; const mine = await many(8, (i) => ({ people: ["ed"], dueAt: new Date(Date.now() - (30 - i) * DAY) })); const his = await z(late()); const set = [...mine, his]; const count = async () => (await Promise.all(mine.map(async (c) => (await got(c)).length))).reduce((a, b) => a + b, 0);
      const n1 = await sweepCards("sweepOverdue", set); const [m1, z1] = [await count(), await zs(his)]; const n2 = await sweepCards("sweepOverdue", set); const m2 = await count(); const n3 = await sweepCards("sweepOverdue", set); const n4 = await sweepCards("sweepOverdue", set); const each = await Promise.all(mine.map(async (c) => (await got(c)).length));
      chk("NK3L-4.1", "ร้านที่มีงานเลยกำหนดเก่ากว่า 8 ใบกินได้แค่เพดานของตัวเอง (3) · ร้านอื่นได้ใบในรอบเดียวกัน · รันซ้ำวันเดียวกันได้ใบที่เหลือ ไม่ซ้ำ", n1 === 4 && m1 === 3 && z1 === 1 && n2 === 3 && m2 === 6 && n3 === 2 && n4 === 0 && each.every((x) => x === 1) && (await zs(his)) === 1, [n1, m1, z1, n2, m2, n3, n4, each]);
      LIM.perTenant = 2; const four = await many(4, (i) => ({ people: ["ed"], dueAt: new Date(Date.now() - (20 - i) * DAY) })); for (const d of [0, 1]) await sweepCards("sweepOverdue", four, new Date(Date.now() + d * DAY)); const got4 = await Promise.all(four.map(async (c) => (await got(c)).length)); chk("NK3L-4.2", "ร้านเดียวมีเกินเพดาน: วันถัดไปหมุนไปใบอื่น ไม่ใช่ใบเก่าสุดชุดเดิมทุกวัน", same(got4, [1, 1, 1, 1]), got4);
      LIM.perTenant = 500; LIM.total = 1; const [t1, t2] = [await mkCard(B, { people: ["ed"], dueAt: late() }), await z(late())]; for (const d of [3, 4]) await sweepCards("sweepOverdue", [t1, t2], new Date(Date.now() + d * DAY)); chk("NK3L-4.3", "ชนเพดานรวม: รอบถัดไปเริ่มที่ร้านอื่น — สองรอบได้ทั้งสองร้าน", (await got(t1)).length === 1 && (await zs(t2)) === 1, [await got(t1), await zs(t2)]);
      Object.assign(LIM, was, { perTenant: 2 }); const dead = await many(5, (i) => ({ people: ["vw"], dueAt: new Date(Date.now() + i * 60_000), reminderMinutesBefore: 120 })); const okc = await many(2, () => ({ people: ["ed"], dueAt: new Date(Date.now() + 3_000_000), reminderMinutesBefore: 120 })); const n5 = await sweepCards("sweepDueSoonReminders", [...dead, ...okc]);
      chk("NK3L-4.4", "ใกล้กำหนด: การ์ดที่ไม่มีใครเปิดได้ (มาก่อนในคิว เกินเพดาน) ไม่กินโควตา ใบที่มีคนรับได้ครบ", n5 === 2 && same(await Promise.all(okc.map((c) => got(c, SOON))), [["ed"], ["ed"]]) && (await at(dead[0]!)) === null, [n5, await Promise.all(okc.map((c) => got(c, SOON)))]);
    } finally { Object.assign(LIM, was); }
    const ops0 = (await opsRows()).length; const first = (times: number, has: (q: Any[]) => boolean) => { let n = 0; return (q: Any[]) => has(q) && ++n <= times; }; const txt = (q: Any[]) => JSON.stringify(q[0] ?? {});
    const x = await mkCard(B, { people: ["ed"], dueAt: late() }); const y = await mkCard(B, { people: ["ed"], ...soonAt() }); const r = await broken(P.kanbanCardAssignee, "findMany", ((fx, fy) => (q: Any[]) => fx(q) || fy(q))(first(2, (q) => txt(q).includes(x)), first(2, (q) => txt(q).includes(y))), async () => [await sweepCards("sweepOverdue", [x]), await sweepCards("sweepDueSoonReminders", [y])]);
    chk("NK3L-4.5", "หาผู้รับล้มระหว่างรอบ: ลองอีกครั้งท้ายรอบเดียวกันแล้วได้ใบ ไม่ลงบันทึกว่าล้ม", r.hits === 4 && same(r.out, [1, 1]) && same([await got(x), await got(y, SOON)], [["ed"], ["ed"]]) && (await opsRows()).length === ops0, [r, await got(x), await got(y, SOON), (await opsRows()).slice(ops0).map((l) => l.message)]);
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.busy, role: "VIEWER" } }); const w = await mkCard(B, { people: ["ed", "busy"], dueAt: late() }); const r2 = await broken(P.appNotification, "create", first(1, (q) => txt(q).includes(w)), () => sweepCards("sweepOverdue", [w])); const w2 = await got(w);
    const D = await mkBoard("สองกลุ่ม", "PRIVATE", { vw: "EDITOR" }); const v = await mkCard(B, { people: ["ed", "vw"], dueAt: late() }); const vm = await mirrorOf(v, D); const r3 = await broken(P.membership, "findMany", first(1, (q) => txt(q).includes(uid.ed!) && !txt(q).includes(uid.vw!)), () => sweepCards("sweepOverdue", [v])); const gv = [...(await got(v)), ...(await got(vm))];
    chk("NK3L-4.6", "เขียนใบของคนหนึ่งล้ม หรือผู้รับทั้งกลุ่มล้ม: คน/กลุ่มอื่นได้ และที่ล้มได้ท้ายรอบ คนละใบเดียว", r2.hits === 1 && same(w2, ["busy", "ed"]) && r3.hits === 1 && same(gv, ["ed", "vw"]), [r2, w2, r3, gv]);
    // K3m: ร้านหนึ่งอ่านรายการล้ม · สองกลุ่มล้มพร้อมกันหลังลองซ้ำ · เพดานเวลาครอบการลองซ้ำ
    const opsOf = async (since: number) => ((await opsRows()) as Any[]).slice(since); const [g1, g2] = [await mkCard(B, { people: ["ed"], dueAt: late() }), await z(late())]; const o8 = (await opsRows()).length; const r8 = await broken(P.kanbanCard, "findMany", first(1, (q) => txt(q).includes(`"tenantId":"${TB}"`) && txt(q).includes(`"take"`)), () => sweepCards("sweepOverdue", [g1, g2])); const l8 = await opsOf(o8); const z8 = await zs(g2); const n8 = await sweepCards("sweepOverdue", [g1, g2]);
    chk("NK3L-4.8", "อ่านรายการของร้านหนึ่งล้ม: ร้านอื่นได้ใบในรอบเดียวกัน · ลงบันทึกของร้านนั้นหนึ่งบรรทัด · รอบถัดไปร้านนั้นได้", r8.hits === 1 && r8.out === 1 && same(await got(g1), ["ed"]) && z8 === 0 && l8.length === 1 && l8[0].tenantId === TB && n8 === 1 && (await zs(g2)) === 1, [r8, await got(g1), z8, l8.map((l: Any) => [l.tenantId, l.message]), n8]);
    const h = await mkCard(B, { people: ["ed", "vw"], dueAt: late() }); const hm = await mirrorOf(h, D); const o9 = (await opsRows()).length; const only = (a: string, b: string) => (q: Any[]) => txt(q).includes(uid[a]!) && !txt(q).includes(uid[b]!); const [fa, fb] = [first(2, only("ed", "vw")), first(1, only("vw", "ed"))];
    const r9 = await broken(P.kanbanCardAssignee, "findMany", first(2, (q) => txt(q).includes(h)), () => broken(P.membership, "findMany", (q) => fa(q) || fb(q), () => sweepCards("sweepOverdue", [h]))); const l9 = await opsOf(o9);
    chk("NK3L-4.9", "การ์ดล้มก่อนบันทึก แล้วส่งล้มทั้งสองกลุ่ม: กลุ่มแรกล้มซ้ำไม่ทิ้งกลุ่มที่สอง · ลงบันทึกเฉพาะที่ยังล้ม", r9.hits === 2 && r9.out.hits === 3 && same(await got(h), []) && same(await got(hm), ["vw"]) && l9.length === 1 && l9[0].detail.includes(h), [r9, await got(h), await got(hm), l9.map((l: Any) => [l.message, l.detail])]);
    const q1 = await mkCard(B, { people: ["ed"], dueAt: late() }); const o10 = (await opsRows()).length; const wasF = P.kanbanCardAssignee.findMany; let nf = 0; LIM.ms = 1200; let n10 = -1; let took = 0; P.kanbanCardAssignee.findMany = (...a: Any[]) => { if (!txt(a).includes(q1)) return wasF.apply(P.kanbanCardAssignee, a); nf++; const bad = Object.assign(new Error("ล้ม"), { code: "P9999" }); return nf === 1 ? Promise.reject(bad) : nf === 2 ? new Promise((_, no) => setTimeout(() => no(bad), 1500)) : wasF.apply(P.kanbanCardAssignee, a); };
    try { const t0 = Date.now(); n10 = await sweepCards("sweepOverdue", [q1]); took = Date.now() - t0; } finally { P.kanbanCardAssignee.findMany = wasF; Object.assign(LIM, was); } const l10 = await opsOf(o10); const g10 = await got(q1); const again10 = await sweepCards("sweepOverdue", [q1]);
    chk("NK3L-4.10", "หมดเวลาก่อนลองซ้ำ: ไม่ลองต่อ ลงบันทึกว่าหมดเวลา · ไม่ถูกนับว่าเตือนแล้ว รอบถัดไปได้ใบ", nf === 2 && n10 === 0 && same(g10, []) && l10.length === 1 && /หมดเวลา/.test(l10[0].detail) && again10 === 1 && same(await got(q1), ["ed"]), [nf, n10, took, g10, l10.map((l: Any) => [l.message, l.detail]), again10]);
    const e = await mkCard(B, { people: ["ed"], dueAt: late() }); const ops1 = (await opsRows()).length; const wasTx = P.$transaction; let nTx = 0; P.$transaction = (fn: Any, ...a: Any[]) => typeof fn === "function" ? wasTx.call(P, (tx: Any) => fn(new Proxy(tx, { get: (t, k) => k === "outboxEvent" ? { findUnique: (q: Any) => t.outboxEvent.findUnique(q), create: () => { nTx++; return Promise.reject(Object.assign(new Error(`ล้ม สมชาย`), { code: "P9999" })); } } : t[k] })), ...a) : wasTx.call(P, fn, ...a); let ne = -1; try { ne = await sweepCards("sweepOverdue", [e]); } finally { P.$transaction = wasTx; } const logs = (await opsRows()).slice(ops1); const after = await sweepCards("sweepOverdue", [e]);
    chk("NK3L-4.7", "บันทึกกันซ้ำล้มด้วยเหตุอื่น (ไม่ใช่ชนดัชนี) ทั้งสองครั้ง: ลงบันทึก 1 บรรทัด ไม่มีชื่อ · ไม่ถูกนับว่าเตือนแล้ว รอบถัดไปได้ใบ", nTx === 2 && ne === 0 && logs.length === 1 && JSON.stringify(logs).includes("P9999") && JSON.stringify(logs).includes(e) && !JSON.stringify(logs).includes("สมชาย") && after === 1 && same(await got(e), ["ed"]), [nTx, ne, logs.map((l) => [l.message, l.detail]), after]);
  });

  // ═══ 5 ติดตามที่ใบสะท้อน ═══
  await section("5", "กดติดตามที่ใบสะท้อน = ได้ใบเตือนของใบสะท้อนนั้น", async () => {
    await P.appNotification.deleteMany({ where: { tenantId: T } }); net.push.length = 0; const S = await mkBoard(`${HIDDEN}ต้นทาง`, "PRIVATE", { ed: "EDITOR", adm: "ADMIN" }); const D = await mkBoard("ที่นั่ง", "PRIVATE", { busy: "VIEWER", ed: "VIEWER", mgr: "VIEWER", adm: "VIEWER" }); const title = `งานคู่ ${rand}`;
    const od = await mkCard(S, { people: ["owner"], dueAt: late(), title }); const sn = await mkCard(S, { people: ["owner"], ...soonAt(), title }); const [mo, ms] = [await mirrorOf(od, D, { title }), await mirrorOf(sn, D, { title })];
    const w = [await go("busy")("PUT", `/cards/${mo}/watch`), await go("busy")("PUT", `/cards/${ms}/watch`)]; await follow("ed", "CARD", mo); await follow("adm", "CARD", mo); await follow("adm", "CARD", od); await follow("vw", "CARD", mo); await sweepCards("sweepOverdue", [od]); await sweepCards("sweepDueSoonReminders", [sn]); const b = await inbox("busy"); const e = await inbox("ed"); const a = await inbox("adm");
    chk("NK3L-5.1", "ผู้ติดตามใบสะท้อนได้ทั้งเลยกำหนดและใกล้กำหนด ลิงก์ไปใบสะท้อน · เปิดต้นฉบับได้ด้วยแต่กดที่ใบสะท้อน = ลิงก์ใบที่กด · ติดตามทั้งสองใบ = ใบเดียว ลิงก์ต้นฉบับ · เปิดบอร์ดของใบสะท้อนไม่ได้ = ไม่ได้", w.every(ok) && b.length === 2 && b.some((n) => n.title === OD && n.body.includes(link(D, mo))) && b.some((n) => n.title === SOON && n.body.includes(link(D, ms))) && e.length === 1 && e[0].body.includes(link(D, mo)) && a.length === 1 && a[0].body.includes(link(S, od)) && (await inbox("vw")).length === 0 && (await inbox("mgr")).length === 0, [w.map(why), b.map((n) => n.body), e.map((n) => n.body), a.map((n) => n.body)]);
    const mail = mailOf(await sweepMail("sweepKanbanEmailHourly"), "busy"); const out = JSON.stringify([b.map((n) => [n.title, n.body]), mail, net.push.filter((x) => x.to === tokenOf("busy"))]); chk("NK3L-5.2", "ใบ push และอีเมลของเขาไม่มีชื่อ/รหัสของบอร์ดและการ์ดต้นฉบับ", mail.length === 1 && net.push.some((x) => x.to === tokenOf("busy") && x.text.includes(ms)) && ![HIDDEN, S.id, od, sn].some((x) => out.includes(x)), out);
    const ev = await P.outboxEvent.findFirst({ where: { tenantId: T, type: "kanban.card.due_soon", payload: { path: ["cardId"], equals: sn } } }); const hr = await mkCard(S, { people: ["owner"], dueAt: late(), title: `สมชาย ลา ${rand}`, sourceKey: `hrleave:w${rand}` }); await follow("busy", "CARD", await mirrorOf(hr, D, { title: `สมชาย ลา ${rand}` })); const fin = await mkCard(S, { people: ["owner"], dueAt: late() }); await follow("busy", "CARD", await mirrorOf(fin, D, { completedAt: new Date() })); const colOnly = await mkCard(S, { people: ["owner"], dueAt: late() }); await mirrorOf(colOnly, D); await follow("mgr", "BOARD", D.id); await follow("mgr", "COLUMN", D.todo);
    const n0 = (await inbox("busy")).length; await sweepCards("sweepOverdue", [hr, fin, colOnly]); const h = (await inbox("busy")).slice(n0); chk("NK3L-5.3", "การ์ดงานบุคคล = คำกลาง · ใบสะท้อนที่ปิดงานแล้ว = ไม่ได้ · ติดตามแค่บอร์ด/คอลัมน์ของใบสะท้อน = ไม่ได้ (มติเจ้าของ) · เหตุการณ์ไม่มีผู้ติดตามปน", h.length === 1 && h[0].body.startsWith("การ์ดงานบุคคล ") && !h[0].body.includes("สมชาย") && (await inbox("mgr")).length === 0 && same(ev?.payload?.assigneeUserIds, [uid.owner]), [h.map((n) => n.body), (await inbox("mgr")).length, ev?.payload]);
    await P.kanbanBoardMember.deleteMany({ where: { boardId: D.id, userId: uid.busy } }); await setActive(["ed"], false); await sweepCards("sweepOverdue", [od], new Date(Date.now() + DAY)); await setActive(["ed"], true); chk("NK3L-5.4", "ถูกเอาออกจากบอร์ดของใบสะท้อน หรือถูกถอนสิทธิ์ = ไม่ได้อีก", (await inbox("busy")).length === n0 + 1 && (await inbox("ed")).length === 1, [(await inbox("busy")).length, (await inbox("ed")).length]);
  });

  // ═══ 6 ใกล้กำหนด กันซ้ำต่อคน ═══
  await section("6", "ใกล้ถึงกำหนด: กันซ้ำต่อคน", async () => {
    const B = await mkBoard("ต่อคน", "PRIVATE", { adm: "ADMIN", ed: "EDITOR", busy: "VIEWER" }); const S = async (c: string) => got(c, SOON); const run = (c: string, now?: Date) => sweepCards("sweepDueSoonReminders", [c], now);
    const c = await mkCard(B, { ...soonAt() }); await follow("busy", "CARD", c); const n1 = await run(c); const n2 = await run(c); await assign(c, "ed"); const n3 = await run(c); const s3 = await S(c); const n4 = await run(c); const evs = await P.outboxEvent.count({ where: { tenantId: T, type: "kanban.card.due_soon", payload: { path: ["cardId"], equals: c } } });
    chk("NK3L-6.1", "ผู้ติดตามได้ไปก่อน แล้วมีคนรับงานทีหลัง: ผู้รับผิดชอบได้ใบของรอบนั้น · ผู้ติดตามไม่ได้ซ้ำ · ครบแล้วปิดรอบ · เหตุการณ์ออกครั้งเดียว", same([n1, n2, n3, n4], [1, 0, 1, 0]) && same(s3, ["busy", "ed"]) && (await at(c)) !== null && evs === 1, [n1, n2, n3, n4, s3, await at(c), evs]);
    const d = await mkCard(B, { ...soonAt(), people: ["vw"] }); await follow("busy", "CARD", d); await run(d); const d1 = await S(d); await invite(B, "vw"); await run(d); const k = await mkCard(B, { ...soonAt(), createdById: uid.adm }); await run(k); const k1 = await S(k); await assign(k, "ed"); await run(k);
    chk("NK3L-6.2", "ผู้รับผิดชอบที่เปิดไม่ได้ถูกเชิญกลับหลังผู้ติดตามได้ไปแล้ว = ได้ใบ · ผู้สร้างได้แทนไปก่อนแล้วมีคนรับ = คนรับได้ ผู้สร้างไม่ซ้ำ", same(d1, ["busy"]) && same(await S(d), ["busy", "vw"]) && same(k1, ["adm"]) && same(await S(k), ["adm", "ed"]), [d1, await S(d), k1, await S(k)]);
    const both = await mkCard(B, { ...soonAt(), people: ["ed"] }); await follow("busy", "CARD", both); const race = await Promise.all([run(both), run(both)]); chk("NK3L-6.3", "cron สองตัวพร้อมกัน = คนละใบเดียว", race[0]! + race[1]! === 1 && same(await S(both), ["busy", "ed"]), [race, await S(both)]);
    const due = soonAt().dueAt; const m = await mkCard(B, { dueAt: due, reminderMinutesBefore: 120 }); await follow("busy", "CARD", m); await run(m); const { updateCardFields } = (await import("@/lib/modules/kanban/cards" as string)) as Any; const cx = { tenantId: T, systemId: SYS, actorUserId: uid.adm }; await updateCardFields(cx, m, { dueAt: new Date(due.getTime() + 9 * DAY) }); const far = await run(m); await updateCardFields(cx, m, { dueAt: due }); await run(m); chk("NK3L-6.4", "เลื่อนกำหนดส่งออกไปแล้วเลื่อนกลับ = รอบใหม่ ได้ใบอีก (เหมือนเดิม)", far === 0 && same(await S(m), ["busy", "busy"]), [far, await S(m)]);
    const o = await mkCard(B, { dueAt: new Date(Date.now() + 60_000), reminderMinutesBefore: 120 }); await follow("busy", "CARD", o); await run(o); const o1 = await at(o); await run(o, new Date(Date.now() + 120_000)); chk("NK3L-6.5", "มีแต่ผู้ติดตาม: ยังรอผู้รับผิดชอบจนถึงกำหนดส่ง แล้วปิดรอบ ไม่ค้างคิว", o1 === null && (await at(o)) !== null && same(await S(o), ["busy"]), [o1, await at(o), await S(o)]);
    const [p1, p2] = [await mkCard(B, { dueAt: late() }), await mkCard(B, { dueAt: late() })]; const mark = (periodKey: string, days: number) => P.kanbanDigestSent.create({ data: { tenantId: T, userId: uid.busy, periodKey, sentAt: new Date(Date.now() - days * DAY) } }); const kinds = [`soon:${p1}:a`, `soon:${p1}:b`, `soon:${p2}:a`, `daily:1999-01-0${1 + (no % 9)}`]; for (const [i, d] of [[0, 91], [1, 89], [2, 91], [3, 400]] as [number, number][]) await mark(kinds[i]!, d); await sweepCards("sweepOverdue", [p1]); const left = ((await P.kanbanDigestSent.findMany({ where: { tenantId: T, periodKey: { in: kinds } } })) as Any[]).map((r) => r.periodKey).sort();
    chk("NK3L-6.6", "หลักฐานต่อคนที่เก่าเกิน 90 วันถูกล้างวันละรอบ · ใบที่ยังไม่ถึง 90 วัน การ์ดนอกขอบเขต และหลักฐานอีเมลสรุปอยู่ครบ", same(left, kinds.slice(1).sort()), left);
    const LP = LIM as Any; const wasP = { ...LP }; const old5 = async (c: string, tag: string) => { for (let i = 0; i < 5; i++) await mark(`soon:${c}:${tag}${i}`, 91 + i); }; const leftOf = (c: string, tag: string) => P.kanbanDigestSent.count({ where: { tenantId: T, periodKey: { startsWith: `soon:${c}:${tag}` } } }) as Promise<number>; const p3 = await mkCard(B, { dueAt: late() }); let batches: Any = null; let late0 = -1; let cap = -1;
    try { LP.purge = 2; await old5(p3, "x"); const wasDel = P.kanbanDigestSent.deleteMany; const sizes: number[] = []; P.kanbanDigestSent.deleteMany = async (...a: Any[]) => { const o = await wasDel.apply(P.kanbanDigestSent, a); sizes.push(o.count); return o; }; try { await sweepCards("sweepOverdue", [p3]); } finally { P.kanbanDigestSent.deleteMany = wasDel; } batches = [sizes, await leftOf(p3, "x")]; await old5(p3, "y"); LP.ms = 0; await sweepCards("sweepOverdue", [p3], new Date(Date.now() + DAY)); late0 = await leftOf(p3, "y"); LP.ms = wasP.ms; LP.purgeRounds = 1; await sweepCards("sweepOverdue", [p3], new Date(Date.now() + 2 * DAY)); cap = await leftOf(p3, "y"); } finally { Object.assign(LP, wasP); }
    chk("NK3L-6.8", "ล้างหลักฐานเก่าเป็นก้อนจำกัดจำนวน จนหมด · หมดเวลาของรอบ = ไม่ล้างต่อ (รอวันถัดไป) · จำกัดจำนวนก้อนต่อวัน", same(batches, [[2, 2, 1], 0]) && late0 === 5 && cap === 3, [batches, late0, cap]);
    const keep = await broken(P.kanbanDigestSent, "deleteMany", () => true, () => sweepCards("sweepOverdue", [p2], new Date(Date.now() + DAY))); chk("NK3L-6.7", "ล้างไม่ได้ = รอบเตือนยังจบปกติ", keep.hits === 1 && keep.out === 1, keep);
  });

  // ═══ 7 ป้าย · คำอธิบาย · ตัวตน ═══
  await section("7", "ย้อนป้ายที่เพิ่งสร้าง · คำอธิบายติดตามบอร์ด · คนถูกถอนสิทธิ์", async () => {
    const B = await mkBoard("ป้าย", "TENANT", { adm: "ADMIN", ed: "EDITOR", busy: "VIEWER" }); let i = 0; const mk = async (n: string) => (await go(n)("POST", `/boards/${B.id}/labels`, { name: `ใหม่ ${++i}`, color: "BLUE" })).data as Any; const undo = (n: string, t: string) => go(n)("POST", "/undo", { token: t }); const there = (id: string) => P.kanbanLabel.count({ where: { id } }) as Promise<number>;
    const a = await mk("ed"); const del = await go("ed")("DELETE", `/labels/${a.id}`); const wrong = await undo("adm", a.undoToken); const u1 = await undo("ed", a.undoToken); const u2 = await undo("ed", a.undoToken);
    chk("NK3L-7.1", "ผู้แก้ไขย้อนป้ายที่ตัวเองเพิ่งสร้างได้ครั้งเดียว · คนอื่นใช้รหัสแทนไม่ได้ · ลบป้ายตรง ๆ ยังเป็นของผู้ดูแลบอร์ด (403)", !!a.undoToken && del.status === 403 && wrong.status === 409 && ok(u1) && u1.data.labelId === a.id && (await there(a.id)) === 0 && u2.status === 409, [a, why(del), why(wrong), why(u1), why(u2)]);
    const used = await mk("ed"); const c = await mkCard(B, { labels: [used.id] }); const v1 = await undo("ed", used.undoToken); const arc = await mk("ed"); await mkCard(B, { labels: [arc.id], status: "ARCHIVED" }); const v2 = await undo("ed", arc.undoToken); const ren = await mk("ed"); await go("adm")("PATCH", `/labels/${ren.id}`, { name: `ตั้งใหม่ ${rand}` }); const v3 = await undo("ed", ren.undoToken);
    chk("NK3L-7.2", "มีการ์ดใช้แล้ว (รวมการ์ดในคลัง) หรือมีคนแก้ชื่อต่อ = 409 บอกเหตุ ป้ายและการ์ดอยู่ครบ", [v1, v2, v3].every((r) => r.status === 409) && /การ์ดใช้ป้าย/.test(v1.msg ?? "") && (await there(used.id)) + (await there(arc.id)) + (await there(ren.id)) === 3 && (await P.kanbanCardLabel.count({ where: { cardId: c } })) === 1, [v1, v2, v3].map(why));
    const d = await mk("ed"); await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "VIEWER" } }); const v4 = await undo("ed", d.undoToken); await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "EDITOR" } }); const kk = await mk("คีย์แก้"); const v5 = await undo("คีย์แก้", kk.undoToken); const pr = await prop("ed", "labels.create", { id: B.id }, { name: `เสนอ ${rand}`, color: "RED" }); const v6 = await prop("ed", "undo", {}, { token: pr.data?.undoToken });
    chk("NK3L-7.3", "ถูกลดบทบาทก่อนย้อน = ไม่ได้ ป้ายอยู่ · คีย์แก้และทางข้อเสนอย้อนของตัวเองได้", v4.status === 409 && (await there(d.id)) === 1 && ok(v5) && ok(v6), [why(v4), why(v5), why(v6)]);
    const race = await mk("ed"); const rc = await mkCard(B); const [w1, w2] = await Promise.all([undo("ed", race.undoToken), go("adm")("POST", `/cards/${rc}/labels`, { labelId: race.id })]); const names = (await P.kanbanCard.findUnique({ where: { id: rc } })).labels as string[] | null; const left = await there(race.id); chk("NK3L-7.4", "ย้อนพร้อมกับมีคนติดป้าย: ได้อย่างใดอย่างหนึ่ง — ป้ายกับชื่อบนการ์ดตรงกันเสมอ", ok(w1) ? left === 0 && !(names ?? []).includes(race.name) : left === 1 && ok(w2), [why(w1), why(w2), left, names]);
    const op = (id: string) => KANBAN_OPS.find((o) => o.id === id)!; const mods = (await import("@/lib/modules/kanban/api/ops/watch" as string)) as Any; chk("NK3L-7.5", "คำอธิบายติดตามบอร์ด/คอลัมน์บอกว่าไม่รวมใบเตือนกำหนดส่ง · ไม่มีคำว่าทุกเรื่อง", ["boards.watch", "columns.watch"].every((id) => /reminders are not included/i.test(op(id).summary)) && !/everything/i.test(mods.BOARD_WATCH_TOOL.hint) && /reminder/i.test(mods.BOARD_WATCH_TOOL.hint) && /reminder/i.test(op("cards.watch").summary), [op("boards.watch").summary, mods.BOARD_WATCH_TOOL.hint]);
    const mem = (await import("@/lib/modules/kanban/members" as string)) as Any; const cx = { tenantId: T, systemId: SYS, actorUserId: uid.adm }; const on = [await mem.loadActor(cx), await mem.boardRoleOf(cx, B.id)]; await setActive(["adm"], false); const off = [await mem.loadActor(cx), await mem.boardRoleOf(cx, B.id), await mem.boardRoleOfUser({ tenantId: T, systemId: SYS }, B.id, uid.adm)]; const deny = await mem.assertBoardRole(cx, B.id, "VIEWER").then(() => null, (e: Any) => e.status); await setActive(["adm"], true); const again = await mem.boardRoleOf(cx, B.id);
    chk("NK3L-7.6", "ถูกถอนสิทธิ์จากร้าน (`acceptedAt` ว่าง แถวยังอยู่) = ไม่มีตัวตนในโมดูล (404) · คืนสิทธิ์ = เหมือนเดิม", !!on[0] && on[1] === "ADMIN" && same(off, [null, null, null]) && deny === 404 && again === "ADMIN", [on[1], off, deny, again]);
  });
} catch (e) {
  chk("NK3L-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3l")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3L-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3l =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
