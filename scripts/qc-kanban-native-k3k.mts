// QC — บอร์ดงาน ใบ K3k (โครงการ native + API/MCP): มติเจ้าของ 3 ข้อ — ใครได้เตือนเลยกำหนด · เก็บ/กู้บอร์ด + รายการบอร์ดในคลัง · ลบป้าย
// เกณฑ์: ledger/native-plan/kanban-briefs/K3k.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่ผู้ช่วย/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3K-*` ที่สร้างเองและลบเมื่อจบ · ตัวกวาดเรียกเฉพาะการ์ด/ร้านของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3k
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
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
  type P1 = { id: string; role: string; permissions: Any; tok: string; email: string };
  const who = {} as Record<string, P1>;
  const uid = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any, o: { tenantId?: string; name?: string | null } = {}) => {
    const email = `${TAG}-${key}@qc.invalid`;
    const u = await P.user.create({ data: { email, name: o.name === undefined ? `คน ${key} ${rand}` : o.name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: o.tenantId ?? T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    who[key] = { id: u.id, role, permissions, email, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token }; uid[key] = u.id;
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
  const mctx = (n: string) => ({ role: who[n]!.role, unitAccess: [], permissions: who[n]!.permissions });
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
    chk("NK3K-1.5", "ติดตามทั้งบอร์ด/คอลัมน์ = ผู้ติดตามการ์ดในนั้น (ความหมายเดิมของปุ่มติดตาม) — เจ้าของร้านที่กดติดตามบอร์ดเองได้", same(await got(w), ["owner"]) && same(await got(w2), ["ed", "owner"]), [await got(w), await got(w2)]);
  });

  await section("2", "เปิดการ์ดไม่ได้แล้ว = ไม่ได้ใบเตือน", async () => {
    const B = await mkBoard("ปิดทีหลัง", "TENANT", { adm: "ADMIN", ed: "EDITOR" });
    const c = await mkCard(B, { people: ["ed", "vw"], dueAt: late(), title: `ชื่อลับ ${rand}` }); await follow("busy", "CARD", c); await sweepCards("sweepOverdue", [c]);
    const open = await got(c); const shut = await go("adm")("PATCH", `/boards/${B.id}`, { visibility: "PRIVATE" }); await sweepCards("sweepOverdue", [c], new Date(Date.now() + DAY)); const after = await got(c);
    chk("NK3K-2.1", "บอร์ดเปิดทั้งร้าน: ได้ทุกคน · ปิดเป็นเฉพาะสมาชิกแล้ววันถัดไป: ผู้รับผิดชอบและผู้ติดตามที่เปิดไม่ได้ไม่ได้อีก · คนที่ยังอยู่ได้ต่อ", same(open, ["busy", "ed", "vw"]) && ok(shut) && same(after, ["busy", "ed", "ed", "vw"]), [open, why(shut), after]);
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.vw, role: "VIEWER" } }); await sweepCards("sweepOverdue", [c], new Date(Date.now() + 2 * DAY)); chk("NK3K-2.2", "เชิญกลับเข้าบอร์ด = ได้เหมือนเดิม", (await got(c)).filter((x) => x === "vw").length === 2, await got(c));
    const g = await mkCard(B, { people: ["ed", "noname"], dueAt: late() }); await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.noname, role: "EDITOR" } }); await P.membership.deleteMany({ where: { tenantId: T, userId: uid.noname } }); await sweepCards("sweepOverdue", [g]); const gg = await got(g); await P.membership.create({ data: { userId: uid.noname, tenantId: T, role: "STAFF", permissions: ALL, unitAccess: [], acceptedAt: new Date() } });
    chk("NK3K-2.3", "ออกจากร้านแล้ว (ชื่อยังค้างบนการ์ดและในบอร์ด) = ไม่ได้", same(gg, ["ed"]), gg);
    const soon = { dueAt: new Date(Date.now() + 3_600_000), reminderMinutesBefore: 120 }; const s1 = await mkCard(B, { ...soon, people: ["ed", "mgr"] }); await follow("vw", "CARD", s1); const s2 = await mkCard(B, { ...soon, createdById: uid.ed }); const s3 = await mkCard(B, { ...soon, createdById: uid.mgr }); const s4 = await mkCard(B, { ...soon, people: ["mgr"], createdById: uid.ed }); await sweepCards("sweepDueSoonReminders", [s1, s2, s3, s4]);
    chk("NK3K-2.4", "\"ใกล้ถึงกำหนด\": ผู้รับผิดชอบ/ผู้สร้างเหมือนเดิม (ผู้ติดตามไม่ได้ เหมือนเดิม) แต่คนที่เปิดการ์ดไม่ได้ไม่ได้ใบ", same([await got(s1, SOON), await got(s2, SOON), await got(s3, SOON), await got(s4, SOON)], [["ed"], ["ed"], [], []]), [await got(s1, SOON), await got(s2, SOON), await got(s3, SOON), await got(s4, SOON)]);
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
    const o = by.get("boards.archivedList"); chk("NK3K-9.2", "boards.archivedList: GET /boards/archived อ่านอย่างเดียว · ชั้น 1 · เก็บบอร์ดชั้น 4", o?.method === "GET" && o.path === "/boards/archived" && o.kind === "read" && KANBAN_RISK.rows["boards.archivedList"]?.tier === 1 && KANBAN_RISK.rows["boards.archive"]?.tier === 4, [o?.path, KANBAN_RISK.rows["boards.archivedList"]]);
    const dir = "src/lib/modules/kanban/api/ops"; const lines = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n").split("\n"); const TOOLS: [string, string, string][] = [["boards.restore", "BOARD_RESTORE_TOOL", "kanban_restore_board"], ["boards.archivedList", "BOARDS_ARCHIVED_TOOL", "kanban_list_archived_boards"]];
    chk("NK3K-9.3", "นิยาม 2 ตัว: ชื่อ · คำแนะนำอังกฤษ · บรรทัด `tool:` ตัวละหนึ่ง · op กับสกิลเปิด/ปิดพร้อมกัน", TOOLS.every(([id, c, name]) => mods[c]?.name === name && /^[\x20-\x7e]{20,}$/.test(mods[c].hint) && lines.filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length === 1 && !!by.get(id)?.tool === SKILLS.some((s: Any) => s.tools.includes(name))), TOOLS.map(([, c]) => mods[c]));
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
