// QC — บอร์ดงาน ใบ K3f (โครงการ native + API/MCP): ทำ/ย้อนทั้งชุด · ตัวเลขสรุป · r1 r3 · นิยามเครื่องมือ 12 ตัว
// เกณฑ์: ledger/native-plan/kanban-briefs/K3f.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3f-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3f.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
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
  for (const k of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }); // เพดานอัตราเขียน 120/นาทีเป็นของจริง ไม่ใช่สิ่งที่ชุดนี้วัด
  try { await run(); } catch (e) { chk(`NK3F-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3f")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3f-${rand}`;
const HIDDEN = `ลับ${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; text: string; top?: Any };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond" as string)) as Any;
  const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3F ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYS2 = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: `บอร์ดงานสอง ${rand}` } })).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
  type P1 = { id: string; role: string; permissions: Any; tok: string };
  const who = {} as Record<string, P1>;
  const mkPerson = async (key: string, role: string, permissions: Any, o: { tenantId?: string; name?: string | null } = {}) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: o.name === undefined ? `คน ${key} ${rand}` : o.name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: o.tenantId ?? T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    who[key] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("adm", "STAFF", ALL); // ผู้ดูแลบอร์ด
  await mkPerson("ed", "STAFF", ALL); // ผู้แก้ไข สิทธิ์ครบ
  await mkPerson("edR", "STAFF", perms("kanban.board.read")); // ผู้แก้ไขบอร์ด แต่ไม่มีสิทธิ์เขียนสักข้อ
  await mkPerson("edU", "STAFF", perms("kanban.board.read", "kanban.card.update")); // ผู้แก้ไข มีแค่สิทธิ์แก้การ์ด
  await mkPerson("mgr", "MANAGER", {}); // ผู้จัดการ: สิทธิ์ครบ แต่เป็นแค่ผู้ดูของบอร์ดกลาง
  await mkPerson("vw", "STAFF", ALL); // สิทธิ์ครบ แต่เป็นแค่ผู้ดู (บอร์ดทั้งร้าน)
  await mkPerson("mvOnly", "STAFF", perms("kanban.board.read", "kanban.card.move")); // ผู้แก้ไข ย้ายได้ แต่เพิ่มการ์ดไม่ได้
  await mkPerson("mvNoLabel", "STAFF", perms("kanban.board.read", "kanban.card.move", "kanban.card.create", "kanban.card.delete")); // ย้ายข้ามบอร์ดได้ แต่จัดการป้ายไม่ได้
  await mkPerson("mvNoDel", "STAFF", perms("kanban.board.read", "kanban.card.move", "kanban.card.create", "kanban.board.create")); // ย้าย+เพิ่มได้ แต่เก็บการ์ดไม่ได้ (K3e C2)
  await mkPerson("busy", "STAFF", ALL);
  await mkPerson("busy2", "STAFF", ALL);
  await mkPerson("noname", "STAFF", ALL, { name: null });
  await mkPerson("mailname", "STAFF", {}, { name: `${TAG}-mailname@qc.invalid` });
  await mkPerson("left", "STAFF", {});
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;

  // ═══ บอร์ด ═══
  const unit = await P.businessUnit.create({ data: { tenantId: T, name: `สาขาป่าตอง ${rand}`, type: "SHOP", slug: `${TAG}-u` } });
  type Board = { id: string; todo: string; doing: string; done: string; label: string; label2: string };
  const mkBoard = async (tenantId: string, systemId: string, name: string, visibility: string, unitId: string | null = null): Promise<Board> => {
    const base = { tenantId, systemId };
    const b = await P.kanbanBoard.create({ data: { ...base, name: `${name} ${rand}`, visibility, unitId, cardNoSeq: 1000 } });
    const col = async (n: string, position: string, isDoneColumn = false) => (await P.kanbanColumn.create({ data: { ...base, boardId: b.id, name: n, position, isDoneColumn } })).id as string;
    const lab = async (n: string, sortOrder: number) => (await P.kanbanLabel.create({ data: { ...base, boardId: b.id, name: n, color: "RED", sortOrder } })).id as string;
    return { id: b.id, todo: await col("รอทำ", "a0"), doing: await col("กำลังทำ", "a1"), done: await col("เสร็จ", "a2", true), label: await lab("ด่วน", 0), label2: await lab("รอของ", 1) };
  };
  const M = await mkBoard(T, SYS, "หลัก", "TENANT");
  const X = await mkBoard(T, SYS, HIDDEN, "PRIVATE");
  const U = await mkBoard(T, SYS, "สาขา", "TENANT", unit.id);
  const S2 = await mkBoard(T, SYS2, "ระบบสอง", "TENANT");
  const Z = await mkBoard(TB, SYSB, "ร้านอื่น", "TENANT");
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["edR", "EDITOR"], ["edU", "EDITOR"], ["busy", "EDITOR"], ["mvOnly", "EDITOR"], ["mvNoLabel", "EDITOR"], ["mvNoDel", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: M.id, userId: uid[n!], role })) });
  let no = 1; let pos = 0;
  const mkCard = async (b: Board, o: Any = {}, at: { tenantId: string; systemId: string } = { tenantId: T, systemId: SYS }) => {
    pos++; const { people = [], labels = [], ...data } = o;
    const c = await P.kanbanCard.create({ data: { ...at, boardId: b.id, columnId: b.todo, title: `งาน ${pos} ${rand}`, position: `b${String(pos).padStart(6, "0")}V`, cardNo: no++, assigneeUserId: people[0] ?? null, ...data } });
    if (people.length) for (const [i, userId] of people.entries()) await P.kanbanCardAssignee.create({ data: { cardId: c.id, userId, tenantId: at.tenantId, assignedAt: new Date(Date.now() - 60_000 + i * 1000) } });
    if (labels.length) await P.kanbanCardLabel.createMany({ data: labels.map((labelId: string) => ({ cardId: c.id, labelId, tenantId: at.tenantId })) });
    return c.id as string;
  };
  const mirrorOf = (sourceId: string, b: Board, o: Any = {}) => mkCard(b, { mirrorOfId: sourceId, ...o });

  const mkKey = async (scopes: string[], tenantId = T, systemId = SYS, createdById: string = tenantId === T ? uid.owner! : uid.out!) => { const k = await ak.createApiKey({ tenantId }, `${TAG} key`, { scopes, systemId, createdById }); KEY_IDS.push(k.id); return { raw: k.rawKey as string }; };
  const kRead = await mkKey(expandBundles(["kanban-read"]), T, SYS, uid.ed!);
  const kEdit = await mkKey(expandBundles(["kanban-edit"]));
  const kAdmin = await mkKey(expandBundles(["kanban-admin"]));

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text, top: b }; };
  const init = (method: string, headers: Record<string, string>, body: unknown, key?: string) => {
    if (method !== "GET") headers["idempotency-key"] = key ?? `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const rest = async (key: { raw: string }, method: string, path: string, body?: unknown, ik?: string) => shape(await v1[method](new Request(`http://x/api/v1/kanban${path}`, init(method, { authorization: `Bearer ${key.raw}` }, body, ik)), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (name: string, method: string, path: string, body?: unknown, ik?: string) => shape(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, body, ik)), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const mctx = (name: string) => ({ role: who[name]!.role, unitAccess: [], permissions: who[name]!.permissions });
  const prop = async (name: string, opId: string, params: Any, input: unknown): Promise<Res> => {
    const op = KANBAN_OPS.find((o) => o.id === opId); if (!op) return { status: 0, data: undefined, code: "no_op", text: "" };
    const v = validateOpInput(op, input); if (!v.ok) return { status: 422, data: undefined, code: "validation", msg: cut(v.details), text: "" };
    try { const r = await runOpAsActor(op, userActor(T, SYS, mctx(name), uid[name]), { input: v.input, params, requestId: TAG }); return { status: 200, data: r.data, text: JSON.stringify(r.data) }; }
    catch (e) { const m = mapError(e); return { status: m.status, data: undefined, code: m.code, msg: m.message_th, text: JSON.stringify(m) }; }
  };
  const tool = async (name: string | null, toolName: string, args: Any): Promise<Any> => runKanbanTool(T, toolName, args, { systemId: SYS, viewer: name ? { userId: uid[name], membership: mctx(name) } : null });
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });
  const ok = (r: Res) => r.status >= 200 && r.status < 300;
  const NONE = "nosuchid0000000000000000";
  const web = (name: string) => ({ tenantId: T, systemId: SYS, actorUserId: uid[name] }); // ctx แบบที่ server action ของเว็บส่ง
  const join = (b: { id: string }, name: string, role: string) => P.kanbanBoardMember.create({ data: { tenantId: T, boardId: b.id, userId: uid[name], role } });
  const labelNames = async (cardId: string) => ((await P.kanbanCardLabel.findMany({ where: { cardId }, include: { label: true } })) as Any[]).map((r) => r.label.name as string).sort();
  const notes = (name: string, has: string) => P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid[name], body: { contains: has } } }) as Promise<Any[]>;
  const events = (type: string, cardId: string) => P.outboxEvent.findMany({ where: { tenantId: T, type, payload: { path: ["cardId"], equals: cardId } }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  const colOf = async (b: { id: string }) => (await P.kanbanBoard.findUnique({ where: { id: b.id } })).cardNoSeq as number;
  const people = async (cardId: string) => ((await P.kanbanCardAssignee.findMany({ where: { cardId }, orderBy: { assignedAt: "asc" } })) as Any[]).map((r) => r.userId as string);
  const cardRow = (id: string) => P.kanbanCard.findUnique({ where: { id } });
  const { createBoard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { setCardAssignees } = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { describeActivity } = (await import("@/lib/modules/kanban/activity-text" as string)) as Any;
  const { runForKanbanEvent } = (await import("@/lib/modules/kanban/automation" as string)) as Any;
  const { createCardFromExternal } = (await import("@/lib/modules/kanban/links" as string)) as Any;
  const { KANBAN_APP_ACCESS } = (await import("@/lib/modules/kanban/api/app-access" as string)) as Any;
  const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
  const { KANBAN_LIMITS } = (await import("@/lib/modules/kanban/limits" as string)) as Any;
  const { SKILLS } = (await import("@/lib/ai/skills" as string)) as Any;
  type Go = (m: string, p: string, b?: unknown, ik?: string) => Promise<Res>;
  const go = (n: string): Go => (n === "คีย์อ่าน" ? (m, p, b, k) => rest(kRead, m, p, b, k) : n === "คีย์แก้" ? (m, p, b, k) => rest(kEdit, m, p, b, k) : n === "คีย์ผู้ดูแล" ? (m, p, b, k) => rest(kAdmin, m, p, b, k) : (m, p, b, k) => app(n, m, p, b, k));
  const EVERYONE = ["owner", "adm", "ed", "edR", "edU", "mgr", "vw", "คีย์อ่าน", "คีย์แก้", "คีย์ผู้ดูแล"];
  // ═══ ตัวช่วยของใบนี้ ═══
  const bulk = (g: Go, b: { id: string }, body: Any, ik?: string) => g("POST", `/boards/${b.id}/cards/bulk`, body, ik);
  const bulkArc = (g: Go, b: { id: string }, body: Any, ik?: string) => g("POST", `/boards/${b.id}/cards/bulk-archive`, { confirm: true, reason: "ทดสอบเก็บชุด", ...body }, ik);
  const undo = (g: Go, token: unknown, ik?: string) => g("POST", "/undo", { token }, ik);
  /** สภาพทุกช่องที่ต้องกลับมาเท่าเดิม */
  const snap = async (ids: string[]) => Promise.all(ids.map(async (id) => { const c = await cardRow(id); return { id, col: c.columnId, pos: c.position, st: c.status, arc: c.archivedAt?.getTime() ?? null, done: c.completedAt?.getTime() ?? null, due: c.dueAt?.getTime() ?? null, rem: c.reminderMinutesBefore, remAt: c.reminderSentAt?.getTime() ?? null, main: c.assigneeUserId, ppl: await people(id), lab: await labelNames(id), json: [...c.labels].sort() }; }));
  const order = async (b: { id: string }, columnId: string) => ((await P.kanbanCard.findMany({ where: { boardId: b.id, columnId, status: "ACTIVE" }, orderBy: { position: "asc" } })) as Any[]).map((c) => c.id as string);
  const newBoard = async (name: string, vis = "TENANT") => { const b = await mkBoard(T, SYS, name, vis); await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["edR", "EDITOR"], ["edU", "EDITOR"], ["mvOnly", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: b.id, userId: uid[n!], role })) }); return b; };
  const DAY = 86_400_000; const OLD = new Date(Date.now() - 20 * DAY); const DUE = new Date(Date.now() + 3 * DAY);
  const due2 = new Date(Date.now() + 10 * DAY).toISOString();

  // ═══ 1 ย้อนทั้งชุด ═══
  await section("1", "ทำทั้งชุดแล้วย้อนด้วยคำขอเดียว", async () => {
    const B = await newBoard("ชุด");
    const a = await mkCard(B, { people: [uid.busy, uid.adm], labels: [B.label], dueAt: DUE, reminderMinutesBefore: 60, reminderSentAt: OLD }); await P.kanbanCard.update({ where: { id: a }, data: { labels: ["ด่วน"] } });
    const b = await mkCard(B); const mid = await mkCard(B); const c = await mkCard(B, { columnId: B.doing, people: [uid.busy2] });
    const d = await mkCard(B, { columnId: B.done, completedAt: OLD }); // เสร็จมานานแล้ว
    const ids = [a, b, c, d]; const s0 = await snap([...ids, mid]);
    const r = await bulk(go("ed"), B, { cardIds: ids, toColumnId: B.doing, addAssigneeUserIds: [uid.ed], removeAssigneeUserIds: [uid.busy], addLabelIds: [B.label2], removeLabelIds: [B.label], dueAt: null });
    const s1 = await snap(ids);
    chk("NK3F-1.1", "ขาไป: ครบ 4 ใบ ทุกช่องเปลี่ยน · คืน undoToken เดียว", ok(r) && r.data.updated === 4 && same(r.data.skipped, []) && typeof r.data.undoToken === "string" && s1.every((x) => x.col === B.doing && x.due === null && x.done === null && x.ppl.includes(uid.ed!) && !x.ppl.includes(uid.busy!) && same(x.lab, ["รอของ"])), [why(r), r.data, s1]);
    const u = await undo(go("ed"), r.data?.undoToken);
    const s2 = await snap([...ids, mid]);
    chk("NK3F-1.2", "ย้อน: คอลัมน์ ลำดับ คน (ลำดับคนหลักเดิม) ป้าย กำหนดส่ง เตือนล่วงหน้า และวันที่เสร็จเดิม กลับครบทุกช่อง", ok(u) && same(s2, s0), [why(u), u.data, s0.map((x, i) => (same(x, s2[i]) ? "=" : [x, s2[i]]))]);
    chk("NK3F-1.3", "คำตอบของการย้อน: ชนิด จำนวนที่คืน ไม่มีใบที่ข้าม", same(u.data, { ok: true, kind: "cards.bulk", restored: 4, skipped: [] }), u.data);
    const again = await undo(go("ed"), r.data?.undoToken);
    chk("NK3F-1.4", "ใช้ซ้ำไม่ได้ (409) · ไม่มีอะไรเปลี่ยน", again.status === 409 && same(await snap([...ids, mid]), s0), why(again));
    const act = (await P.kanbanActivity.findMany({ where: { cardId: { in: ids } }, orderBy: { createdAt: "asc" } })) as Any[]; const un = act.filter((x) => x.data?.undo === true); const evA = await events("kanban.card.completed", d);
    chk("NK3F-1.5", "ประวัติบอกว่าย้อนในนามคนกด ครบชนิด · ไม่ยิงเหตุการณ์ \"เสร็จ\" ซ้ำของใบที่เสร็จนานแล้ว", ["CARD_MOVED", "CARD_ASSIGNED", "CARD_UNASSIGNED", "CARD_LABELED", "CARD_UNLABELED", "CARD_DUE_SET"].every((t) => un.some((x) => x.type === t)) && un.every((x) => x.actorUserId === uid.ed) && evA.length === 0 && un.every((x) => typeof describeActivity === "function"), [un.map((x) => x.type), evA.length]);
    const sA = await snap(ids); const ar = await bulkArc(go("ed"), B, { cardIds: ids }); const gone = await snap(ids); const ua = await undo(go("ed"), ar.data?.undoToken);
    chk("NK3F-1.6", "เก็บเข้าคลังทั้งชุด → ย้อนคำขอเดียว: กลับที่เดิม ลำดับเดิม วันที่เสร็จเดิม", ok(ar) && ar.data.updated === 4 && gone.every((x) => x.st === "ARCHIVED") && ok(ua) && same(ua.data, { ok: true, kind: "cards.bulkArchive", restored: 4, skipped: [] }) && same(await snap(ids), sA), [why(ar), ar.data, why(ua), ua.data]);
    const nothing = await bulk(go("ed"), B, { cardIds: [b], toColumnId: B.todo, removeLabelIds: [B.label2] });
    chk("NK3F-1.7", "คำสั่งที่ทำสำเร็จแต่ค่าเท่าเดิม ย้อนแล้วค่าก็เท่าเดิม", ok(nothing) && (nothing.data.undoToken === null || ok(await undo(go("ed"), nothing.data.undoToken))) && (await snap([b]))[0]!.col === B.todo && same((await snap([b]))[0]!.lab, []), nothing.data);
  });
  await section("2", "ชุดใหญ่ · เพดาน", async () => {
    const B = await newBoard("ใหญ่"); const rows = Array.from({ length: 200 }, (_, i) => ({ id: `nk3f${rand}${String(i).padStart(4, "0")}`, tenantId: T, systemId: SYS, boardId: B.id, columnId: i % 4 === 0 ? B.done : B.todo, completedAt: i % 4 === 0 ? new Date(OLD.getTime() + i * 1000) : null, title: `ใหญ่ ${i} ${rand}`, position: `b${String(i).padStart(6, "0")}V`, cardNo: 5000 + i }));
    await P.kanbanCard.createMany({ data: rows }); const ids = rows.map((x) => x.id); const lite = async () => ((await P.kanbanCard.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } })) as Any[]).map((c) => [c.id, c.columnId, c.position, c.status, c.completedAt?.getTime() ?? null, c.dueAt?.getTime() ?? null]);
    // แบบที่จอต้องทำ (K3g): ครบงบเวลา = ส่ง `remaining` ต่อ แล้วย้อนทุก token รอบหลังก่อน
    const all = async (send: (cardIds: string[]) => Promise<Res>) => { const rounds: Res[] = []; let left = ids; const t = Date.now(); while (left.length > 0 && rounds.length < 12) { const x = await send(left); rounds.push(x); left = x.data?.remaining ?? []; } const t1 = Date.now(); const mid = await lite(); const undos: Res[] = []; const u0 = Date.now(); for (const x of [...rounds].reverse()) undos.push(await undo(go("ed"), x.data?.undoToken)); console.log(`     วัดเวลา: ทำ 200 ใบ ${t1 - t} ms ใน ${rounds.length} คำขอ (${rounds.map((x) => x.data?.updated).join("+")}) · ย้อน ${Date.now() - u0} ms`); return { mid, rounds, undos, done: rounds.reduce((n, x) => n + (x.data?.updated ?? 0), 0), back: undos.reduce((n, x) => n + (x.data?.restored ?? 0), 0) }; };
    const s0 = await lite(); const r = await all((cardIds) => bulk(go("ed"), B, { cardIds, toColumnId: B.doing, dueAt: due2 }));
    chk("NK3F-2.1", "200 ใบ: ทำครบ (ส่งที่เหลือต่อเมื่อครบงบเวลา) แล้วย้อนครบ ตรงเดิมทุกใบ (ลำดับ + วันที่เสร็จ)", r.rounds.every(ok) && r.done === 200 && r.mid.every((x) => x[1] === B.doing) && r.undos.every(ok) && r.back === 200 && same(await lite(), s0), [r.done, r.back, r.undos.map(why)]);
    const sort = ((await P.kanbanCard.findMany({ where: { columnId: B.todo, status: "ACTIVE" }, orderBy: { position: "asc" } })) as Any[]).map((x) => x.sortOrder as number);
    chk("NK3F-2.2", "ลำดับแบบเก่า (sortOrder) เรียงตามลำดับจริงหลังย้อน", sort.every((x, i) => i === 0 || x > sort[i - 1]!), sort.slice(0, 10));
    const ar = await all((cardIds) => bulkArc(go("ed"), B, { cardIds }));
    chk("NK3F-2.3", "เก็บ 200 ใบแล้วย้อนครบ", ar.rounds.every(ok) && ar.done === 200 && ar.mid.every((x) => x[3] === "ARCHIVED") && ar.back === 200 && same(await lite(), s0), [ar.done, ar.back]);
    const over = [await bulk(go("ed"), B, { cardIds: [...ids, "x201"], dueAt: null }), await bulkArc(go("ed"), B, { cardIds: [...ids, "x201"] })];
    chk("NK3F-2.4", "201 ใบ = 422 บอกเพดาน 200 · ไม่แตะอะไร", over.every((x) => x.status === 422 && x.text.includes("200")) && same(await lite(), s0), over.map((x) => [x.status, cut(x.text, 200)]));
  });
  await section("3", "ชุดปน: มองไม่เห็น · ไม่มีจริง · ใบสะท้อน · ในคลัง · เพดานคอลัมน์", async () => {
    const B = await newBoard("ปน"); const a = await mkCard(B); const b = await mkCard(B); const hid = await mkCard(X, { title: `ใบ${HIDDEN}` }); const other = await mkCard(M); const far = await mkCard(Z, {}, { tenantId: TB, systemId: SYSB }); const src = await mkCard(X, { title: `ต้น${HIDDEN}` }); const mir = await mirrorOf(src, B); const arch = await mkCard(B, { status: "ARCHIVED", archivedAt: OLD });
    const all = [a, hid, NONE, other, far, mir, arch, b]; const s0 = await snap([hid, other, far, src, mir, arch]);
    const strict = await bulk(go("ed"), B, { cardIds: all, addAssigneeUserIds: [uid.ed] });
    chk("NK3F-3.1", "ไม่ขอข้าม = สัญญาเดิม: ปฏิเสธทั้งคำสั่ง (404) ไม่แตะสักใบ", strict.status === 404 && (await people(a)).length === 0, why(strict));
    const r = await bulk(go("ed"), B, { cardIds: all, toColumnId: B.doing, addAssigneeUserIds: [uid.ed], skipProblems: true }); const sk = new Map(((r.data?.skipped ?? []) as Any[]).map((x) => [x.id, x.reason])); const gone = [hid, NONE, other, far].map((x) => sk.get(x));
    chk("NK3F-3.2", "skipProblems: 2 ใบที่ทำได้ถูกทำ · อีก 6 ใบอยู่ใน skipped พร้อมเหตุ ไม่ล้มทั้งชุด", ok(r) && r.data.updated === 2 && sk.size === 6 && (await snap([a, b])).every((x) => x.col === B.doing && same(x.ppl, [uid.ed])) && same(await snap([hid, other, far, src, mir, arch]), s0), [why(r), r.data]);
    chk("NK3F-3.3", "มองไม่เห็น / ไม่มีจริง / บอร์ดอื่น / ร้านอื่น = เหตุข้อความเดียวกันทุกตัวอักษร · ไม่มีชื่อลับในคำตอบ · ใบสะท้อนกับในคลังได้เหตุของตัวเอง", !!gone[0] && new Set(gone).size === 1 && !r.text.includes(HIDDEN) && !gone.includes(sk.get(mir)) && !gone.includes(sk.get(arch)) && !!sk.get(mir) && !!sk.get(arch) && sk.get(mir) !== sk.get(arch), [...sk]);
    const u = await undo(go("ed"), r.data?.undoToken);
    chk("NK3F-3.4", "ย้อนชุดปน = เฉพาะใบที่ทำจริง", ok(u) && u.data.restored === 2 && same(u.data.skipped, []) && (await snap([a, b])).every((x) => x.col === B.todo && x.ppl.length === 0) && same(await snap([hid, other, far, src, mir, arch]), s0), [why(u), u.data]);
    await P.kanbanColumn.update({ where: { id: B.doing }, data: { wipLimit: 2 } }); const w = [await mkCard(B), await mkCard(B), await mkCard(B)]; const rw = await bulk(go("ed"), B, { cardIds: w, toColumnId: B.doing, skipProblems: true });
    chk("NK3F-3.5", "คอลัมน์รับได้อีก 2 จาก 3 = ย้าย 2 ใบแรก ใบที่เกินอยู่ใน skipped", ok(rw) && rw.data.updated === 2 && same(rw.data.skipped?.map((x: Any) => x.id), [w[2]]) && (await order(B, B.doing)).length === 2, [why(rw), rw.data]);
    const none = await bulk(go("ed"), B, { cardIds: [hid, NONE], dueAt: null, skipProblems: true }); const arcNone = await bulkArc(go("ed"), B, { cardIds: [hid, a], skipProblems: true });
    chk("NK3F-3.6", "ข้ามหมดทุกใบ = สำเร็จ 0 ใบ ไม่มี token · bulkArchive ข้ามแบบเดียวกัน", ok(none) && none.data.updated === 0 && none.data.undoToken === null && none.data.skipped.length === 2 && ok(arcNone) && arcNone.data.updated === 1 && arcNone.data.skipped?.[0]?.id === hid && (await cardRow(hid)).status === "ACTIVE", [none.data, arcNone.data]);
    const bad = await bulk(go("ed"), B, { cardIds: [b], addLabelIds: [X.label], skipProblems: true }); const badCol = await bulk(go("ed"), B, { cardIds: [b], toColumnId: X.todo, skipProblems: true });
    chk("NK3F-3.7", "ป้าย/คอลัมน์ของบอร์ดอื่น = ปฏิเสธทั้งคำสั่ง (ไม่ใช่ปัญหาของใบ) · ไม่บอกชื่อ", !ok(bad) && bad.status < 500 && !ok(badCol) && badCol.status < 500 && !bad.text.includes(HIDDEN) && !badCol.text.includes(HIDDEN), [why(bad), why(badCol)]);
    const lone = await mirrorOf(await mkCard(M, { dueAt: DUE }), B); const origin = (await cardRow(lone)).mirrorOfId; const rd = await bulk(go("ed"), B, { cardIds: [lone], dueAt: due2 }); const mid = (await cardRow(origin)).dueAt?.toISOString(); const ud = await undo(go("ed"), rd.data?.undoToken);
    chk("NK3F-3.8", "ใบสะท้อน: กำหนดส่งเปลี่ยนที่ต้นฉบับ (เท่าเดิม) และย้อนที่ต้นฉบับ", ok(rd) && mid === due2 && ok(ud) && (await cardRow(origin)).dueAt.getTime() === DUE.getTime() && (await cardRow(lone)).dueAt === null, [why(rd), mid, why(ud), ud.data]);
  });
  await section("4", "ย้อนหลังมีคนทำต่อ", async () => {
    const B = await newBoard("ทำต่อ"); const c = [] as string[]; for (let i = 0; i < 8; i++) c.push(await mkCard(B, i === 7 ? { dueAt: DUE } : {}));
    const r = await bulk(go("ed"), B, { cardIds: c, toColumnId: B.doing, addAssigneeUserIds: [uid.ed], addLabelIds: [B.label], dueAt: due2 });
    await app("adm", "POST", `/cards/${c[1]}/move`, { toColumnId: B.done }); await app("adm", "PATCH", `/cards/${c[2]}`, { dueAt: DUE.toISOString() }); await app("adm", "PUT", `/cards/${c[3]}/assignees`, { userIds: [uid.ed, uid.adm] }); await app("adm", "PUT", `/cards/${c[4]}/labels`, { labelIds: [] }); await app("adm", "DELETE", `/cards/${c[5]}`, { confirm: true, reason: "ทดสอบเก็บ" }); await app("owner", "POST", `/cards/${c[6]}/move-to-board`, { boardId: X.id });
    const touched = c.slice(1, 7); const s1 = await snap(touched); const u = await undo(go("ed"), r.data?.undoToken); const s2 = await snap([c[0]!, c[7]!]);
    chk("NK3F-4.1", "ใบที่ถูกย้าย/เลื่อนวัน/เปลี่ยนคน/ป้าย/เก็บ/ย้ายบอร์ดต่อ ไม่ถูกดึงกลับ · ใบที่เหลือกลับครบ", ok(u) && u.data.restored === 2 && same(await snap(touched), s1) && s2.every((x) => x.col === B.todo && x.ppl.length === 0 && x.lab.length === 0) && s2[1]!.due === DUE.getTime(), [why(u), u.data, s2]);
    chk("NK3F-4.2", "รายงานใบที่ย้อนไม่ได้ครบ 6 ใบ เหตุเดียวกันหมด (ไม่บอกว่าใบไหนไปอยู่บอร์ดที่มองไม่เห็น)", same(u.data?.skipped?.map((x: Any) => x.id).sort(), [...touched].sort()) && new Set(u.data.skipped.map((x: Any) => x.reason)).size === 1 && !u.text.includes(HIDDEN), u.data?.skipped);
    const d = await mkCard(B); const e = await mkCard(B); const pos = (await cardRow(d)).position; const r2 = await bulk(go("ed"), B, { cardIds: [d, e], toColumnId: B.done }); const squat = await mkCard(B, { position: pos }); const u2 = await undo(go("ed"), r2.data?.undoToken); const col = (await P.kanbanCard.findMany({ where: { columnId: B.todo, status: "ACTIVE" } })) as Any[];
    chk("NK3F-4.3", "ที่เดิมมีใบอื่นใช้ตำแหน่งไปแล้ว = วางต่อจากใบนั้น ตำแหน่งไม่ซ้ำ", ok(u2) && u2.data.restored === 2 && new Set(col.map((x) => x.position)).size === col.length && (() => { const o = [...col].sort((x, y) => (x.position < y.position ? -1 : 1)).map((x) => x.id); return o.indexOf(squat) + 1 === o.indexOf(d) && o.indexOf(d) < o.indexOf(e); })(), [why(u2), col.map((x) => x.position)]);
    const f = await mkCard(B); const g = await mkCard(B); const r3 = await bulk(go("ed"), B, { cardIds: [f, g], toColumnId: B.doing }); await P.kanbanColumn.update({ where: { id: B.todo }, data: { wipLimit: (await order(B, B.todo)).length + 1 } }); const u3 = await undo(go("ed"), r3.data?.undoToken); await P.kanbanColumn.update({ where: { id: B.todo }, data: { wipLimit: null } });
    chk("NK3F-4.4", "คอลัมน์เดิมเต็มเพดานงาน = กลับเท่าที่รับได้ ที่เหลือบอกเหตุ", ok(u3) && u3.data.restored === 1 && u3.data.skipped.length === 1, [why(u3), u3.data]);
    const tmp = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: "ชั่วคราว", position: "a3" } })).id; const h = await mkCard(B, { columnId: tmp }); const k = await mkCard(B, { columnId: tmp }); const r4 = await bulk(go("ed"), B, { cardIds: [h], toColumnId: B.doing }); const r5 = await bulkArc(go("ed"), B, { cardIds: [k] }); await P.kanbanColumn.update({ where: { id: tmp }, data: { status: "ARCHIVED" } }); const [u4, u5] = [await undo(go("ed"), r4.data?.undoToken), await undo(go("ed"), r5.data?.undoToken)];
    chk("NK3F-4.5", "คอลัมน์เดิมถูกเก็บ: ใบที่ย้าย = ข้ามบอกเหตุ · ใบที่เก็บ = กลับคอลัมน์แรก (กติกาเดียวกับกู้ทีละใบ)", ok(u4) && u4.data.restored === 0 && u4.data.skipped.length === 1 && (await cardRow(h)).columnId === B.doing && ok(u5) && u5.data.restored === 1 && (await cardRow(k)).columnId === B.todo && (await cardRow(k)).status === "ACTIVE", [u4.data, u5.data]);
    const p = await mkCard(B, { people: [uid.busy] }); const r6 = await bulk(go("ed"), B, { cardIds: [p], removeAssigneeUserIds: [uid.busy], addAssigneeUserIds: [uid.ed] }); await P.membership.updateMany({ where: { tenantId: T, userId: uid.busy }, data: { acceptedAt: null } }); const u6 = await undo(go("ed"), r6.data?.undoToken); await P.membership.updateMany({ where: { tenantId: T, userId: uid.busy }, data: { acceptedAt: new Date() } });
    chk("NK3F-4.6", "ผู้รับผิดชอบเดิมออกจากร้านไปแล้ว ไม่ถูกใส่กลับ", ok(u6) && !(await people(p)).includes(uid.busy!), [why(u6), await people(p)]);
  });
  await section("5", "ย้ายทีละใบ: วันที่เสร็จเดิม", async () => {
    const B = await newBoard("ใบเดียว"); const c = await mkCard(B, { columnId: B.done, completedAt: OLD }); const s0 = await snap([c]); const r = await app("ed", "POST", `/cards/${c}/move`, { toColumnId: B.doing }); const u = await undo(go("ed"), r.data?.undoToken);
    chk("NK3F-5.1", "ลากออกจากคอลัมน์เสร็จแล้วย้อน = วันที่เสร็จเดิม ที่เดิม", ok(r) && typeof r.data.undoToken === "string" && ok(u) && u.data.cardId === c && same(await snap([c]), s0), [why(r), why(u), u.data]);
    const o = await mkCard(B); const o2 = await mkCard(B); const inCol = await app("ed", "POST", `/cards/${o2}/move`, { toColumnId: B.todo, beforeCardId: o }); chk("NK3F-5.2", "สลับลำดับในคอลัมน์เดิม = ไม่มี token (ช่องเป็น null)", ok(inCol) && inCol.data.undoToken === null, inCol.data);
    const m = await app("ed", "POST", `/cards/${o}/move`, { toColumnId: B.doing }); await app("adm", "POST", `/cards/${o}/move`, { toColumnId: B.done }); const at = (await cardRow(o)).completedAt?.getTime(); const late = await undo(go("ed"), m.data?.undoToken);
    chk("NK3F-5.3", "คนอื่นย้ายต่อแล้ว = 409 การ์ดอยู่ที่คนนั้นวาง", late.status === 409 && (await cardRow(o)).columnId === B.done && (await cardRow(o)).completedAt?.getTime() === at, why(late));
    const un = await mkKey(expandBundles(["kanban-edit"]), T, SYS, null as unknown as string); const x = await mkCard(B); const rk = await rest(un, "POST", `/cards/${x}/move`, { toColumnId: B.doing }); const rb = await rest(un, "POST", `/boards/${B.id}/cards/bulk`, { cardIds: [x], dueAt: due2 });
    chk("NK3F-5.4", "คีย์ที่ไม่รู้ว่าเป็นของใคร: ทำได้เท่าเดิม undoToken = null", ok(rk) && rk.data.undoToken === null && ok(rb) && rb.data.undoToken === null, [why(rk), rk.data, why(rb), rb.data]);
  });
  await section("6", "สิทธิ์ · ยิงซ้ำ · พร้อมกัน", async () => {
    const B = await newBoard("สิทธิ์ชุด"); const mk = async () => [await mkCard(B), await mkCard(B)]; const bad: Any[] = [];
    for (const n of [...EVERYONE, "mvOnly"]) {
      const v = (await go(n)("GET", `/boards/${B.id}`)).data?.viewerCan; const r1 = await bulk(go(n), B, { cardIds: await mk(), dueAt: due2 }); const r2 = await bulkArc(go(n), B, { cardIds: await mk() }); const one = await go(n)("DELETE", `/cards/${(await mk())[0]}`, { confirm: true, reason: "ทดสอบเก็บ" }); const both = ok(r2) && ok(one);
      if (v?.bulkUpdate !== ok(r1) || v?.bulkArchive !== both || (!ok(r1) && r1.status !== 403) || (!ok(r2) && r2.status !== 403)) bad.push([n, v?.bulkUpdate, r1.status, v?.bulkArchive, r2.status]);
    }
    chk("NK3F-6.1", "viewerCan.bulkUpdate / bulkArchive ของ boards.get ตรงกับผลจริง 11 ผู้เรียก (ที่ไม่ได้ = 403 · bulkArchive ต้องเก็บทีละใบได้ด้วย)", bad.length === 0, bad);
    const ids = await mk(); const r = await bulk(go("ed"), B, { cardIds: ids, toColumnId: B.doing }); const s1 = await snap(ids); const [oth, hidU] = [await undo(go("adm"), r.data?.undoToken), await undo(go("vw"), r.data?.undoToken)];
    chk("NK3F-6.2", "token ของคนอื่นใช้ไม่ได้ และไม่ทำให้ token เสีย", oth.status === 409 && hidU.status === 409 && same(await snap(ids), s1), [why(oth), why(hidU)]);
    await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "VIEWER" } }); const low = await undo(go("ed"), r.data?.undoToken); await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "EDITOR" } }); const s2 = await snap(ids); const back = await undo(go("ed"), r.data?.undoToken);
    chk("NK3F-6.3", "ถูกลดเป็นผู้ดูระหว่างนั้น = ปฏิเสธ การ์ดไม่ขยับ · ได้สิทธิ์คืนแล้วใช้ต่อได้", low.status === 409 && same(s2, s1) && ok(back) && back.data.restored === 2, [why(low), why(back)]);
    const kUpd = await mkKey(["kanban.board.read", "kanban.card.update"], T, SYS, uid.owner); const kFull = await mkKey(expandBundles(["kanban-edit"]), T, SYS, uid.owner); const m = await bulk((a, b, c, d) => rest(kFull, a, b, c, d), B, { cardIds: ids, toColumnId: B.doing }); const narrow = await rest(kUpd, "POST", "/undo", { token: m.data?.undoToken }); const wide = await rest(kFull, "POST", "/undo", { token: m.data?.undoToken });
    chk("NK3F-6.4", "คีย์แคบของคนเดียวกันย้อนการย้ายทั้งชุดไม่ได้ (403) · token ยังใช้ได้กับคีย์ที่มีสิทธิ์", narrow.status === 403 && ok(wide) && wide.data.restored === 2, [why(m), why(narrow), why(wide)]);
    const k = `${TAG}-same`; const i1 = await mk(); const x1 = await bulk(go("ed"), B, { cardIds: i1, toColumnId: B.doing }, k); const x2 = await bulk(go("ed"), B, { cardIds: i1, toColumnId: B.doing }, k); const log = await P.kanbanActivity.count({ where: { cardId: { in: i1 }, type: "CARD_MOVED" } }); const y1 = await undo(go("ed"), x1.data?.undoToken, `${k}u`); const y2 = await undo(go("ed"), x1.data?.undoToken, `${k}u`);
    chk("NK3F-6.5", "ยิงซ้ำคีย์เดิม: คำตอบเดิม token เดิม ทำครั้งเดียว · ย้อนซ้ำคีย์เดิมได้คำตอบเดิม (ไม่ใช่ 409)", ok(x1) && same(x1.data, x2.data) && log === 2 && ok(y1) && ok(y2) && same(y1.data, y2.data), [x1.data, x2.data, log, why(y2)]);
    const i2 = await mk(); const z = await bulk(go("ed"), B, { cardIds: i2, toColumnId: B.doing }); const both = await Promise.all([undo(go("ed"), z.data?.undoToken), undo(go("ed"), z.data?.undoToken)]); const logU = await P.kanbanActivity.count({ where: { cardId: { in: i2 }, type: "CARD_MOVED", data: { path: ["undo"], equals: true } } });
    chk("NK3F-6.6", "กดย้อนสองครั้งพร้อมกัน = สำเร็จครั้งเดียว ประวัติไม่ซ้ำ", both.filter(ok).length === 1 && both.filter((q) => q.status === 409).length === 1 && logU === 2, [both.map(why), logU]);
    const i3 = await mk(); const s3 = await snap(i3); const two = await Promise.all([bulk(go("ed"), B, { cardIds: i3, toColumnId: B.doing }), bulk(go("adm"), B, { cardIds: [...i3].reverse(), toColumnId: B.done })]); const uu = await Promise.all([undo(go("ed"), two[0]!.data?.undoToken), undo(go("adm"), two[1]!.data?.undoToken)]); const last = await snap(i3);
    chk("NK3F-6.7", "สองชุดทับกันพร้อมกัน แล้วย้อนพร้อมกัน: ไม่มี 500 · แต่ละใบอยู่ในคอลัมน์จริง ตำแหน่งไม่ซ้ำ", two.every((q) => q.status < 500) && uu.every((q) => q.status < 500) && last.every((q) => [B.todo, B.doing, B.done].includes(q.col)) && (await Promise.all([B.todo, B.doing, B.done].map(async (cId) => { const ps = ((await P.kanbanCard.findMany({ where: { columnId: cId, status: "ACTIVE" } })) as Any[]).map((q) => q.position); return new Set(ps).size === ps.length; }))).every(Boolean), [two.map(why), uu.map(why), s3.length]);
  });
  await section("7", "กฎและแจ้งเตือนเท่าปุ่มหลายใบของหน้าเดิม", async () => {
    const B = await newBoard("เทียบเว็บ"); const { bulkUpdate } = (await import("@/lib/modules/kanban/cards" as string)) as Any; const sideOf = async (id: string) => ({ ev: ((await P.outboxEvent.findMany({ where: { tenantId: T, payload: { path: ["cardId"], equals: id } } })) as Any[]).map((e) => e.type).sort(), act: ((await P.kanbanActivity.findMany({ where: { cardId: id } })) as Any[]).map((e) => e.type).sort(), note: (await notes("busy2", (await cardRow(id)).title)).length });
    const [w, a] = [await mkCard(B), await mkCard(B)]; const patch = { toColumnId: B.done, addAssigneeUserIds: [uid.busy2], addLabelIds: [B.label] };
    await bulkUpdate(web("ed"), [w], patch); await bulk(go("ed"), B, { cardIds: [a], ...patch }); await new Promise((r) => setTimeout(r, 500)); const [sw, sa] = [await sideOf(w), await sideOf(a)];
    chk("NK3F-7.1", "เหตุการณ์ ประวัติ แจ้งเตือน ต่อใบ เท่ากับปุ่มบนเว็บทุกอย่าง (และมีจริง)", same(sw, sa) && sa.ev.length > 0 && sa.note > 0, [sw, sa]);
  });
  await section("8", "ตัวเลข: boards.summary · overview.filteredTotals · isMirror", async () => {
    const B = await newBoard("ตัวเลข"); const past = new Date(Date.now() - 2 * DAY); const src = await mkCard(M, { title: `ต้นฉบับ ${rand}` });
    const o1 = await mkCard(B, { people: [uid.busy], dueAt: past }); await mkCard(B); await mkCard(B, { columnId: B.doing }); const dn = await mkCard(B, { columnId: B.done, completedAt: new Date() }); const mir = await mirrorOf(src, B); await mkCard(B, { status: "ARCHIVED", archivedAt: new Date(), columnId: B.done, completedAt: new Date() }); const extra = await mkCard(B); await P.kanbanCardAssignee.create({ data: { cardId: extra, userId: uid.busy, tenantId: T } });
    const s = (await app("ed", "GET", `/boards/${B.id}/summary`)).data; const l = ((await app("ed", "GET", "/boards")).data as Any[]).find((x) => x.id === B.id); const ov = (await app("ed", "GET", `/overview?board=${B.id}`)).data;
    chk("NK3F-8.1", "openCount = ค้าง ไม่นับใบเสร็จ ใบในคลัง ใบสะท้อน · ตรงกับ boards.list และ overview", s?.openCount === 4 && l?.openCount === 4 && ov?.total === 4, [s?.openCount, l?.openCount, ov?.total]);
    chk("NK3F-8.2", "unassignedOpenCount = 2 (คนที่อยู่แค่ในตารางผู้รับผิดชอบนับว่ามีคน) · ตรงกับตัวกรอง assignee=none", s?.unassignedOpenCount === 2 && (await app("ed", "GET", `/overview?board=${B.id}&assignee=none`)).data?.total === 2, s?.unassignedOpenCount);
    chk("NK3F-8.3", "columns[].openCount รวมกัน = openCount · ช่องเดิม cardCount/doneCount/unassignedCount ไม่เปลี่ยนความหมาย", same(s?.columns?.map((c: Any) => c.openCount), [3, 1, 0]) && s.cardCount === 6 && s.doneCount === 1 && same(s.columns.map((c: Any) => c.cardCount), [4, 1, 1]), s);
    const wk = (n: number) => { const t = new Date(Date.now() + 7 * 3_600_000); const mon = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - ((t.getUTCDay() + 6) % 7) * DAY - n * 7 * DAY; return new Date(mon).toISOString().slice(0, 10); };
    const th = s?.throughput as Any[] | undefined; const lastW = th?.at(-1);
    chk("NK3F-8.4", "throughput: สัปดาห์นี้อยู่ท้าย เริ่มวันจันทร์เวลาไทย · สร้าง 6 เสร็จ 2 (รวมในคลัง ไม่นับใบสะท้อน)", !!th && th.length > 1 && lastW.created === 6 && lastW.completed === 2 && String(lastW.weekStart).startsWith(wk(0)) && String(th.at(-2).weekStart).startsWith(wk(1)), th);
    const edge = await mkCard(B); await P.kanbanCard.update({ where: { id: edge }, data: { createdAt: new Date(`${wk(0)}T00:00:00+07:00`) } }); const edge2 = await mkCard(B); await P.kanbanCard.update({ where: { id: edge2 }, data: { createdAt: new Date(new Date(`${wk(0)}T00:00:00+07:00`).getTime() - 1000) } }); const th2 = (await app("ed", "GET", `/boards/${B.id}/summary`)).data?.throughput;
    chk("NK3F-8.5", "ขอบสัปดาห์: จันทร์ 00:00 ไทย = สัปดาห์นี้ · ก่อนหน้า 1 วินาที = สัปดาห์ก่อน", th2?.at(-1)?.created === 7 && th2?.at(-2)?.created === 1, th2?.slice(-2));
    const f = (await app("ed", "GET", `/overview?board=${B.id}&assignee=${uid.busy}&pageSize=1`)).data; const plain = (await app("ed", "GET", "/overview")).data;
    chk("NK3F-8.6", "filteredTotals นับทุกหน้าของชุดที่กรอง · totals ยังไม่ขึ้นกับตัวกรอง · ไม่กรอง = เท่ากัน", same(f?.filteredTotals, { open: 2, overdue: 1, dueToday: 0, dueWeek: 0 }) && same(f.totals, plain.totals) && same(plain.filteredTotals, plain.totals), [f?.filteredTotals, f?.totals, plain?.filteredTotals]);
    const zero = (await app("ed", "GET", `/overview?q=ไม่มีแน่${rand}`)).data; const hid = await app("ed", "GET", `/overview?board=${X.id}`);
    chk("NK3F-8.7", "ไม่พบอะไร = ศูนย์ทั้งสี่ · บอร์ดที่มองไม่เห็นไม่รั่วตัวเลข", same(zero?.filteredTotals, { open: 0, overdue: 0, dueToday: 0, dueWeek: 0 }) && (hid.status === 404 || hid.data?.filteredTotals?.open === 0), [zero?.filteredTotals, why(hid), hid.data?.filteredTotals]);
    const g = (await app("ed", "GET", `/boards/${B.id}`)).data.columns.flatMap((c: Any) => c.cards) as Any[];
    chk("NK3F-8.8", "การ์ดใน boards.get มี isMirror (จริงเฉพาะใบสะท้อน)", g.length > 5 && g.every((c) => c.isMirror === (c.id === mir)), g.map((c) => c.isMirror)); void dn; void o1;
  });
  await section("9", "r1 งานประจำที่ย้ายบอร์ด · r3 คนของข้อย่อย", async () => {
    const { sweepRecurringCards } = (await import("@/lib/modules/kanban/recurrence" as string)) as Any; const { reminderTargets } = (await import("@/lib/modules/kanban/watch" as string)) as Any; const H = await mkBoard(T, SYS, `${HIDDEN}สอง`, "PRIVATE"); await join(H, "ed", "ADMIN");
    const title = `ประจำ ${rand}`; const mk = async (b: Board, t: string) => mkCard(b, { title: t, people: [uid.busy, uid.ed], dueAt: new Date(Date.now() - 7 * DAY), recurrenceRule: "FREQ=DAILY" }); const p = await mk(M, title); const mvd = await app("ed", "POST", `/cards/${p}/move-to-board`, { boardId: H.id }); const stay = await mk(M, `${title} อยู่`);
    if (sweepRecurringCards.length < 1 || !/parentIds/.test(String(sweepRecurringCards))) { chk("NK3F-9.1", "งานประจำ (ต้องกวาดเฉพาะใบของข้อสอบได้ก่อน)", false, "sweepRecurringCards ยังไม่รับ parentIds"); }
    else {
      const n = await sweepRecurringCards(new Date(), { parentIds: [p, stay] }); const kid = (await P.kanbanCard.findMany({ where: { recurrenceParentId: { in: [p, stay] } } })) as Any[]; const kidH = kid.find((k) => k.recurrenceParentId === p); for (let h = 1; h <= 21; h += 2) await ((await import("@/lib/modules/kanban/reminders" as string)) as Any).sweepDueSoonReminders(new Date(Date.now() + h * 3_600_000), { cardIds: kid.map((k) => k.id) }); // K3v: ใบมอบหมายของลูกออกตอนเช้า · K4a: ค่ำแล้วเลิกส่ง จึงเดินนาฬิกาแทนการกระโดด
      const nb = ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid.busy } })) as Any[]).filter((x) => JSON.stringify(x).includes(kidH?.id) || JSON.stringify(x).includes(HIDDEN)); const ne = ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid.ed } })) as Any[]).filter((x) => JSON.stringify(x).includes(kidH?.id)); const ns = ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid.busy } })) as Any[]).filter((x) => JSON.stringify(x).includes(kid.find((k) => k.recurrenceParentId === stay)?.id));
      chk("NK3F-9.1", "ลูกงานประจำในบอร์ดที่เปิดไม่ได้: ไม่แจ้งชื่อบอร์ด/ลิงก์ · คนที่เปิดได้ยังได้ · งานที่ไม่เคยย้ายแจ้งเท่าเดิม", ok(mvd) && n === 2 && kid.length === 2 && nb.length === 0 && ne.length === 1 && ns.length === 1, [why(mvd), n, nb, ne.length, ns.length]);
      chk("NK3F-9.2", "เตือนกำหนดส่งของลูกก็ตัดคนที่เปิดไม่ได้ · ลูกของงานที่ไม่เคยย้ายไม่ตัดใคร", same(await reminderTargets(T, kidH.id, [uid.busy, uid.ed]), [uid.ed]) && same(await reminderTargets(T, kid.find((k) => k.recurrenceParentId === stay).id, [uid.busy, uid.ed]), [uid.busy, uid.ed]));
    }
    const c = await mkCard(M, { people: [uid.ed] }); const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: c, title: "ขั้นตอน", position: "a0" } }); await P.kanbanChecklistItem.createMany({ data: [["busy", false], ["busy2", true], ["ed", false]].map(([u, done], i) => ({ tenantId: T, checklistId: cl.id, text: `ข้อ ${i}`, position: `a${i}`, done, assigneeUserId: uid[u as string] })) }); const r = await app("ed", "POST", `/cards/${c}/move-to-board`, { boardId: H.id });
    chk("NK3F-9.3", "unseenAssignees นับคนของข้อย่อยที่ยังไม่เสร็จ (ข้อที่ติ๊กแล้วไม่นับ)", ok(r) && same(r.data.unseenAssignees, [{ userId: uid.busy, name: `คน busy ${rand}` }]), [why(r), r.data?.unseenAssignees]);
  });
  await section("11", "K3g: เตือนล่วงหน้า · งบเวลา · งานบุคคลในภาพรวม · ปุ่มเลิกทำของเว็บ", async () => {
    const B = await newBoard("รอบแก้"); const dueCard = () => mkCard(B, { dueAt: DUE, reminderMinutesBefore: 60 });
    const [r1c, r2c] = [await dueCard(), await dueCard()]; const m = await bulk(go("ed"), B, { cardIds: [r1c, r2c], dueAt: due2 }); await app("adm", "PATCH", `/cards/${r1c}`, { reminderMinutesBefore: 1440 }); const um = await undo(go("ed"), m.data?.undoToken); const [a1, a2] = [await cardRow(r1c), await cardRow(r2c)];
    chk("NK3F-11.1", "C1: คนอื่นตั้งเตือนใหม่หลังจากนั้น = ใบนั้นไม่ถูกย้อน (วันและเตือนของเขาอยู่) และรายงาน · อีกใบกลับครบ", ok(um) && um.data.restored === 1 && same(um.data.skipped?.map((x: Any) => x.id), [r1c]) && a1.reminderMinutesBefore === 1440 && a1.dueAt.toISOString() === due2 && a2.dueAt.getTime() === DUE.getTime() && a2.reminderMinutesBefore === 60, [um.data, a1.reminderMinutesBefore, a1.dueAt]);
    const c1 = await dueCard(); const m1 = await bulk(go("ed"), B, { cardIds: [c1], dueAt: null }); await app("adm", "PATCH", `/cards/${c1}`, { dueAt: due2, reminderMinutesBefore: 30 }); const u1 = await undo(go("ed"), m1.data?.undoToken); const b1 = await cardRow(c1);
    chk("NK3F-11.2", "C1 ใบเดียว: ล้างวันแล้วคนอื่นตั้งวันใหม่ = ไม่ทับ", ok(u1) && u1.data.restored === 0 && u1.data.skipped.length === 1 && b1.dueAt.toISOString() === due2 && b1.reminderMinutesBefore === 30, [u1.data, b1.dueAt]);
    const s1 = await dueCard(); const sameDue = await bulk(go("ed"), B, { cardIds: [s1], dueAt: DUE.toISOString(), addLabelIds: [B.label] }); await app("adm", "PATCH", `/cards/${s1}`, { reminderMinutesBefore: 1440 }); const us = await undo(go("ed"), sameDue.data?.undoToken); const s1r = await cardRow(s1);
    chk("NK3F-11.3", "ช่องที่คำสั่งไม่ได้เปลี่ยน (วันเท่าเดิม) ไม่ขวางและไม่ถูกทับ: ป้ายถูกย้อน เตือนใหม่ของคนอื่นอยู่", ok(us) && us.data.restored === 1 && (await labelNames(s1)).length === 0 && s1r.reminderMinutesBefore === 1440, [us.data, s1r.reminderMinutesBefore]);

    const { BULK_BUDGET } = (await import("@/lib/modules/kanban/cards" as string)) as Any; const full = BULK_BUDGET?.ms; const cut6 = [] as string[]; for (let i = 0; i < 6; i++) cut6.push(await mkCard(B)); const st = await snap(cut6); let part: Res | null = null; const kk = `${TAG}-budget`;
    const short = async <X,>(run: () => Promise<X>) => { if (BULK_BUDGET) BULK_BUDGET.ms = 1; try { return await run(); } finally { if (BULK_BUDGET) BULK_BUDGET.ms = full; } };
    part = await short(() => bulk(go("ed"), B, { cardIds: cut6, toColumnId: B.doing }, kk)); const rem = (part.data?.remaining ?? []) as string[]; const now1 = await snap(cut6);
    chk("NK3F-11.4", "C2: หมดงบเวลา = 200 หยุดระหว่างใบ · remaining ตามลำดับเดิม ไม่ได้แตะ ไม่อยู่ใน skipped · มี token", ok(part) && part.data.updated === 1 && same(rem, cut6.slice(1)) && same(part.data.skipped, []) && typeof part.data.undoToken === "string" && now1[0]!.col === B.doing && same(now1.slice(1), st.slice(1)) && full > 10_000 && full < 60_000, [why(part), part.data, full]);
    const rep = await bulk(go("ed"), B, { cardIds: cut6, toColumnId: B.doing }, kk); const next = await bulk(go("ed"), B, { cardIds: rem.length ? rem : [cut6[0]], toColumnId: B.doing }); const uA = await undo(go("ed"), next.data?.undoToken); const uB = await undo(go("ed"), part.data?.undoToken);
    chk("NK3F-11.5", "ยิงซ้ำคีย์เดิม = คำตอบเดิม (ไม่ทำต่อเงียบ ๆ) · ส่งที่เหลือด้วยคีย์ใหม่ครบ remaining ว่าง · ย้อนด้วย token ของแต่ละรอบกลับครบ", same(rep.data, part.data) && ok(next) && next.data.updated === 5 && same(next.data.remaining, []) && ok(uA) && ok(uB) && same(await snap(cut6), st), [rep.data, next.data, uA.data, uB.data]);
    const arc = await short(() => bulkArc(go("ed"), B, { cardIds: cut6.slice(0, 3), skipProblems: true })); const uArc = await undo(go("ed"), arc.data?.undoToken); chk("NK3F-11.6", "เก็บทั้งชุดก็มีงบเวลาแบบเดียวกัน", ok(arc) && arc.data.updated === 1 && same(arc.data.remaining, cut6.slice(1, 3)) && ok(uArc) && same(await snap(cut6), st), arc.data);
    const dead = `${TAG}-dead`; const live = await mkCard(B); const first = await bulk(go("ed"), B, { cardIds: [live], toColumnId: B.doing }, dead); await P.apiIdempotency.updateMany({ where: { tenantId: T, idemKey: dead }, data: { status: null, createdAt: new Date(Date.now() - 7 * 60_000) } }); const s0 = await snap([live]); const re = await bulk(go("ed"), B, { cardIds: [live], toColumnId: B.doing }, dead); const now2 = await P.apiIdempotency.updateMany({ where: { tenantId: T, idemKey: dead }, data: { status: null, createdAt: new Date() } }); const re2 = await bulk(go("ed"), B, { cardIds: [live], toColumnId: B.doing }, dead);
    const sum = ["cards.bulk", "cards.bulkArchive"].map((i) => KANBAN_OPS.find((o) => o.id === i)!.summary as string);
    chk("NK3F-11.7", "ถูกตัดก่อนตอบ: ยิงซ้ำคีย์เดิม = 409 บอกว่ากำลังทำ/ไม่รู้ผลให้ตรวจแล้วใช้คีย์ใหม่ ไม่ทำซ้ำ · เอกสาร op บอกขั้นตอน", ok(first) && re.status === 409 && re.code === "idempotency_outcome_unknown" && (re.msg ?? "").includes("Idempotency-Key ใหม่") && re2.status === 409 && re2.code === "idempotency_in_progress" && now2.count === 1 && same(await snap([live]), s0) && sum.every((x) => x.includes("`remaining`") && x.includes("idempotency_outcome_unknown")), [why(re), why(re2)]);

    const hrName = `สมชาย${rand} ลาป่วย`; const reqOf = async (entityType: string) => (await P.approvalRequest.create({ data: { tenantId: T, entityType, entityId: `x${++pos}`, policyId: "qc", idempotencyKey: `${TAG}-${pos}`, requestedById: uid.busy } }).catch(async (e: Any) => { console.log("     approvalRequest.create:", cut(String(e.message).slice(-400))); return null; }))?.id as string | undefined;
    const [hrReq, buyReq] = [await reqOf("HrLeave"), await reqOf("PurchaseOrder")]; const leave = await mkCard(B, { title: `หาคนแทน: ${hrName}`, sourceKey: `hrleave:${rand}`, people: [uid.busy2] }); const life = await mkCard(B, { title: `ครบทดลองงาน ${hrName}`, sourceKey: `hrlife:${rand}` }); const ap = await mkCard(B, { title: `คำขอ ${hrName}`, sourceKey: `approval:${hrReq ?? "ไม่มี"}` }); const ghost = await mkCard(B, { title: `คำขอหาย ${hrName}`, sourceKey: `approval:gone${rand}` }); const buy = await mkCard(B, { title: `ขอซื้อ ${rand}`, sourceKey: `approval:${buyReq ?? "ไม่มี2"}` }); const own = await mkCard(B, { title: `จดเอง ${rand}` });
    const { OVERVIEW_TOOL } = (await import("@/lib/modules/kanban/api/ops/overview" as string)) as Any; const ovOp = KANBAN_OPS.find((o) => o.id === "overview")!; const was = ovOp.tool; const ask = async (n: string | null, args: Any) => { ovOp.tool = OVERVIEW_TOOL; try { return (await tool(n, "kanban_overview", args)).result; } finally { if (was) ovOp.tool = was; else delete ovOp.tool; } };
    const strip = (x: Any) => ({ ...x, boards: undefined }); const [hit, miss] = [await ask("ed", { board: B.id, q: hrName, group: "due" }), await ask("ed", { board: B.id, q: `ไม่มีคนนี้${rand}`, group: "due" })]; const keyHit = await ask(null, { board: B.id, q: hrName, group: "assignee" });
    chk("NK3F-11.8", "C3: ถามชื่อคนลาผ่านเครื่องมือ = คำตอบเหมือนชื่อที่ไม่มีจริงทุกตัวอักษร (คน + คีย์)", !!hit?.filteredTotals && same(strip(hit), strip(miss)) && keyHit?.filteredTotals?.open === 0 && ![leave, life, ap, ghost].some((id) => JSON.stringify([hit, keyHit]).includes(id)), [hit, keyHit?.filteredTotals]);
    const byWho = await ask("ed", { board: B.id, assignee: uid.busy2 }); const page = await ask("ed", { board: B.id, pageSize: 1, sort: "updated" }); const allT = await ask("ed", { board: B.id, group: "due", pageSize: 200 }); const appAll = (await app("ed", "GET", `/overview?board=${B.id}&group=due&pageSize=200`)).data; const ids = (allT?.rows ?? []).map((x: Any) => x.id); const aIds = appAll.rows.map((x: Any) => x.id);
    chk("NK3F-11.9", "กรองตามคน/หน้า/กลุ่ม/ตัวนับบอร์ด: ไม่มีช่องว่างหรือเลขที่บอกว่าถูกตัด · คำขอที่ไม่ใช่ของ HR ยังเห็น", byWho?.filteredTotals?.open === 0 && page?.rows?.length === 1 && ids.includes(buy) && ids.includes(own) && allT.filteredTotals.open === ids.length && allT.boards.find((x: Any) => x.id === B.id)?.count === ids.length && allT.groups.flatMap((g: Any) => g.rowIds).length === ids.length && allT.hrCardsExcluded === true, [byWho?.filteredTotals, page?.rows?.length, ids.length, allT?.filteredTotals, allT?.hrCardsExcluded]);
    const kr = (await rest(kEdit, "GET", `/overview?board=${B.id}&pageSize=200`)).data;
    chk("NK3F-11.10", "จอแอป (คนล็อกอิน) และ REST ยังเห็นครบ การ์ด + ตัวเลข ไม่มีช่อง hrCardsExcluded", [leave, life, ap, ghost, buy, own].every((id) => aIds.includes(id)) && appAll.filteredTotals.open === aIds.length && aIds.length === ids.length + 4 && !("hrCardsExcluded" in appAll) && kr.filteredTotals.open === aIds.length, [aIds.length, ids.length, kr?.filteredTotals]);
    const copy = await mkCard(B, { title: `สำเนาของ ${hrName}`, people: [uid.busy2] }); await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: copy, type: "CARD_CREATED", data: { duplicatedFromCardId: leave } } }); const viaCopy = await ask("ed", { board: B.id, q: `สำเนาของ ${hrName}`, group: "due" }); chk("NK3F-11.11", "ใบที่คัดจากการ์ดงานบุคคล (ชื่อใหม่ ไม่มีรหัสที่มาของตัวเอง) ไม่ถูกนับ — ตัวตัดสินเดียวกับตัวปิดของฐาน", viaCopy?.filteredTotals?.open === 0 && !JSON.stringify(viaCopy).includes(copy), viaCopy);

    const { undo: webUndo } = (await import("@/lib/modules/kanban/my-tasks" as string)) as Any; const w = await mkCard(B); const wt = await bulk(go("ed"), B, { cardIds: [w], toColumnId: B.doing }); const wr = await webUndo(web("ed"), wt.data?.undoToken); const at = (await cardRow(w)).columnId; const still = await undo(go("ed"), wt.data?.undoToken);
    chk("NK3F-11.12", "m1: ปุ่มเลิกทำของเว็บใช้ token ของแอปไม่ได้ (ไม่มีด่านสิทธิ์ซ้ำ) และ token ไม่เสีย", wr?.ok === false && at === B.doing && ok(still), [wr, why(still)]);
    const alone = await mkCard(B, { people: [uid.ed], labels: [B.label] }); const noop = await bulk(go("ed"), B, { cardIds: [alone], addAssigneeUserIds: [uid.ed], addLabelIds: [B.label] }); chk("NK3F-11.13", "m2: ใบที่ค่าเท่าเดิมทุกช่องไม่ถูกนับว่าย้อนได้ (ไม่มี token)", ok(noop) && noop.data.updated === 1 && noop.data.undoToken === null, noop.data);
  });
  await section("12", "K3h: เครื่องมืออ่านที่เปิดอยู่ ไม่บอกว่ามีการ์ดงานบุคคลที่ถูกซ่อน", async () => {
    const { withoutHrCards, hrCardsIn } = (await import("@/lib/ai/kanban-hr-mask" as string)) as Any; const hide = { leave: true, people: true, approvals: true }; const B = await newBoard("ซ่อน"); const word = `สมปอง${rand}`; const past = new Date(Date.now() - 3 * DAY);
    await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.ed }, data: { role: "ADMIN" } });
    const plain = [] as string[]; for (let i = 0; i < 25; i++) plain.push(await mkCard(B, { title: `${word} งานทั่วไป ${i}`, people: [uid.ed] })); for (let i = 0; i < 15; i++) await mkCard(B, { columnId: B.doing, title: `อื่น ${i} ${rand}`, dueAt: past, people: [uid.busy2] }); await mkCard(B, { columnId: B.done, completedAt: new Date(), people: [uid.busy2] });
    const old = new Date(Date.now() - 2 * DAY); await P.kanbanCard.updateMany({ where: { boardId: B.id }, data: { createdAt: old } }); // การ์ดงานบุคคลมาทั้งก่อนและหลังการ์ดทั่วไป
    const ASK: [string, Any][] = [["kanban_search_cards", { q: word, take: 1 }], ["kanban_search_cards", { q: `${word} ลาพักร้อน`, take: 1 }], ["kanban_search_cards", { q: word, take: 100, sort: "due" }], ["kanban_search_cards", { q: word, take: 24 }], ["kanban_search_cards", { assignee: uid.busy2, boardId: B.id, take: 5 }], ["kanban_list_cards", { boardId: B.id }], ["kanban_list_cards", { boardId: B.id, assignee: uid.busy2 }], ["kanban_list_cards", { boardId: B.id, q: `${word} ลาพักร้อน`, status: "all" }], ["kanban_get_board", { boardId: B.id }], ["kanban_board_summary", { boardId: B.id }], ["kanban_list_boards", {}], ["kanban_overdue_report", { boardId: B.id }], ["kanban_workload_report", { boardId: B.id }], ["kanban_card_detail", { cardId: plain[0] }]];
    const raw = async (who1: string | null) => Promise.all(ASK.map(async ([n, a]) => (await tool(who1, n, a)))); const seen = async (rs: Any[]) => Promise.all(rs.map(async (r) => withoutHrCards(r.result ?? r, hide, await hrCardsIn(T, hide, r.result ?? r)))); const appSee = async () => ({ list: (await app("ed", "GET", `/boards/${B.id}/cards?status=all`)).data, get: (await app("ed", "GET", `/boards/${B.id}`)).data, sum: (await app("ed", "GET", `/boards/${B.id}/summary`)).data, find: (await app("ed", "GET", `/search?boardId=${B.id}&take=100`)).top });
    const PEOPLE = ["owner", null] as const; const before = [] as Any[]; for (const w of PEOPLE) before.push(await seen(await raw(w)));
    const cursors = async () => { const out: Any[] = []; let c: string | null = null; for (let i = 0; i < 12; i++) { const r: Any = withoutHrCards((await tool("owner", "kanban_search_cards", { q: word, take: 4, ...(c ? { cursor: c } : {}) })).result, hide, await hrCardsIn(T, hide, plain)); out.push([r.data.map((x: Any) => x.id), r.truncated]); c = r.nextCursor ?? null; if (!c) break; } return out; }; const walk0 = await cursors(); const app0 = await appSee();
    // เพิ่มการ์ดงานบุคคลทุกชนิด: ก่อนใบแรก/หลังใบสุดท้าย · เลยกำหนด · เสร็จแล้ว · ใบสะท้อน · คำขอที่หาไม่เจอ
    const hrReq = (await P.approvalRequest.create({ data: { tenantId: T, entityType: "HrLeave", entityId: `h${++pos}`, policyId: "qc", idempotencyKey: `${TAG}-h${pos}`, requestedById: uid.busy } })).id as string; const hrOf = (o: Any) => mkCard(B, { people: [uid.busy2], ...o }); const early = new Date(Date.now() - 5 * DAY);
    const hrs = [await hrOf({ title: `หาคนแทน: ${word} ลาพักร้อน 1`, sourceKey: `hrleave:k3h1${rand}`, createdAt: early, dueAt: past }), await hrOf({ title: `หาคนแทน: ${word} ลาพักร้อน 2`, sourceKey: `hrleave:k3h2${rand}`, columnId: B.doing, position: "a01", dueAt: past }), await hrOf({ title: `ครบทดลองงาน ${word}`, sourceKey: `hrlife:k3h${rand}`, columnId: B.doing }), await hrOf({ title: `คืนของ ${word}`, sourceKey: `hrtask:k3h${rand}`, columnId: B.done, completedAt: new Date() }), await hrOf({ title: `คำขออนุมัติ: ใบลา ${word}`, sourceKey: `approval:${hrReq}`, people: [] }), await hrOf({ title: `คำขอหาย ${word}`, sourceKey: `approval:none-k3h${rand}` })];
    for (let i = 0; i < 6; i++) hrs.push(await hrOf({ title: `หาคนแทน: ${word} ลาพักร้อน ช${i}`, sourceKey: `hrleave:k3hx${i}${rand}`, columnId: B.doing })); const srcHr = await mkCard(M, { title: `หาคนแทน: ${word} ลาพักร้อน สะท้อน`, sourceKey: `hrleave:k3hm${rand}` }); hrs.push(await mirrorOf(srcHr, B, { title: `หาคนแทน: ${word} ลาพักร้อน สะท้อน` }), srcHr);
    const rawAfter = [] as Any[][]; const bad: Any[] = []; for (const [w, who1] of PEOPLE.entries()) { const r = await raw(who1); rawAfter.push(r); const s = await seen(r); for (const [i, x] of s.entries()) if (!same(x, before[w][i])) { const [p, q] = [JSON.stringify(before[w][i]), JSON.stringify(x)]; const at = [...p].findIndex((ch, k) => ch !== q[k]); bad.push([who1 ?? "คีย์", ASK[i], p.slice(Math.max(0, at - 60), at + 80), q.slice(Math.max(0, at - 60), at + 80)]); } }
    chk("NK3F-12.1", "H2: ผลหลังตัวปิดของฐาน ก่อนมี = หลังมีการ์ดงานบุคคล 14 ใบ ทุกตัวอักษร (14 คำถาม × คน/คีย์)", bad.length === 0 && before[0].every((x: Any) => x && !x.error), bad.length ? [bad.length, bad.map((b) => [b[0], b[1]]), bad[0]] : before[0].filter((x: Any) => !x || x.error));
    const walk1 = await cursors(); chk("NK3F-12.2", "เดินทุกหน้าด้วย nextCursor: ไม่มีหน้าว่างหรือขาด ครบ 25 ใบ ไม่ซ้ำ เหมือนเดิมทุกหน้า", same(walk1, walk0) && new Set(walk1.flatMap((x) => x[0])).size === 25 && walk1.slice(0, -1).every((x) => x[0].length === 4 && x[1] === true) && walk1.at(-1)![1] === false, walk1.map((x) => [x[0].length, x[1]]));
    const t = JSON.stringify(rawAfter[0]); const at = (n: string, k = 0) => rawAfter[0]!.filter((_, i) => ASK[i]![0] === n)[k].result; const leave1 = hrs[0]!;
    chk("NK3F-12.3", "ผู้ที่ได้รับอนุญาต (ฐานไม่ตัด) ยังเห็นแถวงานบุคคล: ค้นหา · รายการ · บอร์ด · เลยกำหนด", at("kanban_search_cards", 1).hrCards.some((x: Any) => x.id === leave1) && at("kanban_list_cards", 2).some((x: Any) => x.id === leave1) && at("kanban_get_board").columns.some((c: Any) => c.cards.some((x: Any) => x.id === hrs[1])) && at("kanban_overdue_report").rows.some((x: Any) => x.cardId === hrs[1]) && t.includes("แสดง 20 จาก 25"), [at("kanban_search_cards", 1).hrCards?.length, at("kanban_list_cards", 2).length]);
    const d = await appSee(); const inGet = d.get.columns.flatMap((c: Any) => c.cards).map((x: Any) => x.id); const onB = hrs.slice(0, -1);
    chk("NK3F-12.4", "จอแอป: เห็นครบทุกใบตามลำดับจริง และทุกตัวเลขนับรวมเท่าเดิม ไม่มีช่อง hrCards", onB.every((id) => inGet.includes(id) && d.list.some((x: Any) => x.id === id) && d.find.data.some((x: Any) => x.id === id)) && d.get.cardCount === app0.get.cardCount + 13 && d.sum.cardCount === app0.sum.cardCount + 13 && d.sum.openCount === app0.sum.openCount + 11 && d.find.total === app0.find.total + 13 && !("hrCards" in d.find) && d.get.columns.find((c: Any) => c.id === B.doing).cards[0].id === hrs[1], [d.get.cardCount, app0.get.cardCount, d.sum.openCount, app0.sum.openCount, d.find.total, app0.find.total]);
    const { TOOL_ROWS } = (await import("@/lib/modules/kanban/hr-cards" as string).catch(() => ({}))) as Any; const { readFileSync: rf } = await import("node:fs"); chk("NK3F-12.5", "เพดานแถวตรงกับ MAX_ROWS ของฐาน", TOOL_ROWS === Number(/const MAX_ROWS = (\d+)/.exec(rf("src/lib/ai/kanban-ops.ts", "utf8"))?.[1]), TOOL_ROWS);

    // K3q: กำหนดส่งเท่ากันหมด → ลำดับต้องเป็น createdAt แล้ว id · แทรกสลับลำดับ, createdAt ซ้ำทีละ 3 ใบ, id เรียงสวนกับ createdAt ⇒ เรียงด้วยตัวใดตัวเดียวไม่ผ่าน
    const { overdue } = (await import("@/lib/modules/kanban/reports" as string)) as Any; const { loadActor } = (await import("@/lib/modules/kanban/members" as string)) as Any; const edA = await loadActor(web("ed"));
    const tieDue = new Date(Date.now() - 4 * DAY); const tieBase = Date.now() - 9 * DAY;
    const ties = async (b: Board, mark: string, n: number, extra: (k: number) => Any = () => ({})) => {
      const idOf = (k: number) => `nk3q${rand}${mark}${String(Math.floor((n - 1 - k) / 3)).padStart(4, "0")}${k % 3}`;
      const order = Array.from({ length: n }, (_, i) => (i * 7) % n); // n ต้องหาร 7 ไม่ลงตัว
      await P.kanbanCard.createMany({ data: order.map((k) => ({ id: idOf(k), tenantId: T, systemId: SYS, boardId: b.id, columnId: b.todo, title: `เท่ากัน ${mark}${k} ${rand}`, position: `c${mark}${String(k).padStart(5, "0")}V`, cardNo: no++, dueAt: tieDue, createdAt: new Date(tieBase + Math.floor(k / 3) * 60_000), ...extra(k) })) });
      return Array.from({ length: n }, (_, k) => idOf(k));
    };
    const read = async (b: Board, hrApart: boolean) => { const r = await overdue(web("ed"), edA, { now: new Date(), boardId: b.id, hrApart }); return { total: r.total as number, ids: r.rows.map((x: Any) => x.cardId) as string[], rows: r.rows as Any[] }; };
    const Q = await newBoard("กำหนดเท่ากัน"); const want = await ties(Q, "p", 12); const q0 = [await read(Q, true), await read(Q, false), await read(Q, true)];
    const wantHr = await ties(Q, "h", 15, (k) => ({ sourceKey: `hrleave:k3q${k}${rand}` })); const q1 = [await read(Q, true), await read(Q, true)]; const viaTool = (await tool("owner", "kanban_overdue_report", { boardId: Q.id })).result;
    chk("NK3F-12.6", "K3q: กำหนดส่งเท่ากัน = เรียงตามเวลาสร้างแล้ว id ทุกครั้ง · เพิ่มการ์ดงานบุคคล 15 ใบ แถวทั่วไปเหมือนเดิม แล้วต่อด้วยงานบุคคล 8 ใบแรกตามลำดับเดียวกัน", q0.every((r) => r.total === 12 && same(r.ids, want)) && q1.every((r) => r.total === 12 && same(r.ids, [...want, ...wantHr.slice(0, 8)])) && same(viaTool?.rows?.map((x: Any) => x.cardId), q1[0]!.ids), [q0.map((r) => r.ids.map((x) => want.indexOf(x))), q1.map((r) => r.ids.map((x) => (want.includes(x) ? want.indexOf(x) : `h${wantHr.indexOf(x)}`)))]);
    const Q5 = await newBoard("เกินเพดาน"); const want5 = await ties(Q5, "c", 510); const c0 = await read(Q5, true); await ties(Q5, "g", 3, (k) => ({ sourceKey: `hrleave:k3qg${k}${rand}` })); const c1 = await read(Q5, true);
    chk("NK3F-12.7", "K3q: เท่ากัน 510 ใบ เพดาน 500 = 500 ใบแรกตามลำดับเดิมเสมอ มีหรือไม่มีการ์ดงานบุคคล", c0.total === 510 && c1.total === 510 && same(c0.ids, want5.slice(0, 500)) && same(c1.ids, c0.ids), [c0.total, c1.total, c0.ids.length, c0.ids.slice(0, 12).map((x) => want5.indexOf(x)), c1.ids.slice(0, 12).map((x) => want5.indexOf(x))]);
    const [pa, pb, pc] = [uid.busy!, uid.busy2!, uid.ed!].sort() as [string, string, string]; const t0 = tieBase; // pc ก่อน (เวลามอบหมายเก่าสุด) แล้ว pa pb เวลาเท่ากัน → userId
    for (const [userId, at0] of [[pb, t0 + 60_000], [pa, t0 + 60_000], [pc, t0]] as const) await P.kanbanCardAssignee.create({ data: { cardId: want[0]!, userId, tenantId: T, assignedAt: new Date(at0) } });
    const who2 = [await read(Q, true), await read(Q, false)].map((r) => r.rows.find((x: Any) => x.cardId === want[0])?.assignees.map((a: Any) => a.userId)); chk("NK3F-12.8", "K3q: ผู้รับผิดชอบในรายงานเรียงตามเวลาที่ได้รับมอบหมายแล้ว userId", who2.every((x) => same(x, [pc, pa, pb])), who2.map((x) => x?.map((u: string) => [pa, pb, pc].indexOf(u))));
  });
  await section("10", "นิยามเครื่องมือ 12 ตัว · ประตูแอป", async () => {
    const mods = Object.assign({}, ...(await Promise.all(["cards", "overview", "views", "checklists", "inbox"].map((f) => import(`@/lib/modules/kanban/api/ops/${f}` as string))))) as Any; const by = new Map(KANBAN_OPS.map((o) => [o.id as string, o])); const mine = await mkCard(M);
    const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: mine, title: "ขั้นตอน", position: "a0" } }); const it = (await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: cl.id, text: "ข้อ", position: "a0" } })).id; const inb = (await app("ed", "POST", "/inbox", { title: `จดไว้ ${rand}` })).data;
    const TOOLS: [string, string, string, string, string, Any][] = [["cards.bulk", "CARDS_BULK_TOOL", "kanban_bulk_update_cards", "write", "propose", { boardId: M.id, cardIds: [mine], dueAt: due2 }], ["cards.bulkArchive", "CARDS_BULK_ARCHIVE_TOOL", "kanban_bulk_archive_cards", "danger", "propose", { boardId: M.id, cardIds: [mine], reason: "ทดสอบ K3f" }], ["overview", "OVERVIEW_TOOL", "kanban_overview", "read", "read", {}], ["views.system.list", "SYSTEM_VIEWS_LIST_TOOL", "kanban_list_overview_views", "read", "read", {}], ["views.system.create", "SYSTEM_VIEW_SAVE_TOOL", "kanban_save_overview_view", "write", "propose", { name: "ลอง", config: { view: "table" } }], ["views.delete", "VIEW_DELETE_TOOL", "kanban_delete_view", "write", "propose", { viewId: NONE }], ["undo", "UNDO_TOOL", "kanban_undo", "write", "propose", { token: NONE }],
      ["checklist-items.update", "CHECKLIST_ITEM_UPDATE_TOOL", "kanban_update_checklist_item", "write", "propose", { checklistItemId: it, done: true }], ["checklist-items.delete", "CHECKLIST_ITEM_DELETE_TOOL", "kanban_delete_checklist_item", "write", "propose", { checklistItemId: it }], ["inbox.list", "INBOX_LIST_TOOL", "kanban_list_inbox", "read", "read", {}], ["inbox.move", "INBOX_MOVE_TOOL", "kanban_inbox_to_board", "write", "propose", { inboxId: inb?.id, boardId: M.id, columnId: M.todo }], ["inbox.dismiss", "INBOX_DISMISS_TOOL", "kanban_inbox_dismiss", "write", "propose", { inboxId: inb?.id }]];
    const live = new Set(KANBAN_OPS.filter((o) => o.tool).map((o) => o.tool.name)); const listed = (n: string) => SKILLS.some((s: Any) => s.tools.includes(n));
    chk("NK3F-10.1", "ครบ 12: ชื่อตามใบงาน คำแนะนำอังกฤษ ชนิด op ถูก · op กับสกิลเปิด/ปิดพร้อมกัน ไม่ชนตัวที่เปิดอยู่", TOOLS.every(([id, c, name, kind]) => mods[c]?.name === name && /^[\x20-\x7e]{20,}$/.test(mods[c].hint ?? "") && by.get(id)?.kind === kind && !!by.get(id)?.tool === listed(name) && (!!by.get(id)?.tool || !live.has(name))), TOOLS.filter(([, c, name]) => mods[c]?.name !== name).map(([id]) => id));
    const { readdirSync, readFileSync } = await import("node:fs"); const dir = "src/lib/modules/kanban/api/ops"; const lines = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n").split("\n"); const one = (c: string) => lines.filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length === 1;
    chk("NK3F-10.2", "เปิดด้วยบรรทัดเดียว: ทุกตัวมีบรรทัด `tool:` พอดีหนึ่งบรรทัด", TOOLS.every(([, c]) => one(c)), TOOLS.filter(([, c]) => !one(c)).map(([id]) => id));
    const bad: Any[] = []; const got: Record<string, Any> = {}; const before = await snap([mine]); const hidT = await mkCard(X, { title: `ค้าง${HIDDEN}` });
    for (const [id, c, , , mode, args] of TOOLS) { const o = by.get(id); if (!o || !mods[c]) { bad.push([id, "ไม่มี"]); continue; } const was = o.tool; o.tool = mods[c]; try { const t = await tool("ed", mods[c].name, args); got[id] = t; if (t.mode !== mode) bad.push([id, cut(t, 300)]); } finally { if (was) o.tool = was; else delete o.tool; } }
    chk("NK3F-10.3", "ลองเปิดในหน่วยความจำ: ตัวอ่าน 3 ตัวได้ข้อมูล ตัวเขียน 9 ตัวเป็นข้อเสนอ ไม่เขียนเอง", bad.length === 0 && same(await snap([mine]), before) && (await P.kanbanChecklistItem.findUnique({ where: { id: it } }))?.done === false, bad);
    const ovT = JSON.stringify(got.overview ?? {}); chk("NK3F-10.4", "ทางเครื่องมือเคารพการมองเห็นบอร์ด และไม่มีลิงก์ไฟล์: ภาพรวมไม่มีบอร์ดลับ · กล่องงานเข้าเห็นเฉพาะของตัวเอง", ovT.length > 50 && !ovT.includes(X.id) && !ovT.includes(hidT) && !ovT.includes(`ค้าง${HIDDEN}`) && !/"url"/.test(ovT + JSON.stringify(got["inbox.list"] ?? {})) && JSON.stringify(got["inbox.list"] ?? {}).includes(`จดไว้ ${rand}`), cut(ovT, 300));
    chk("NK3F-10.5", "ประตูแอป: bulk / bulkArchive / undo เปิดพร้อมหลักฐาน ตารางไม่มีข้อผิดพลาด", ["cards.bulk", "cards.bulkArchive", "undo"].every((id) => !!KANBAN_APP_ACCESS.open[id]) && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0, appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS));
  });
} catch (e) {
  chk("NK3F-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3f")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3F-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3f =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
