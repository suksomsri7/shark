// QC — บอร์ดงาน ใบ K3d (โครงการ native + API/MCP): ย้ายการ์ดข้ามบอร์ด · ช่องที่จอเมนู/ค้นหา/สร้างบอร์ดขอ · N1 N2 N4 ของผู้ตรวจ · นิยามเครื่องมือ
// เกณฑ์: ledger/native-plan/kanban-briefs/K3d.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3d-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3d.mts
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
  try { await run(); } catch (e) { chk(`NK3D-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3d")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3d-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3D ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  /** บอร์ดปลายทาง: มีป้ายชื่อเดียวกัน "ด่วน" แต่ไม่มี "เฉพาะต้นทาง" */
  const D = await mkBoard(T, SYS, "ปลายทาง", "TENANT");
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["edR", "EDITOR"], ["edU", "EDITOR"], ["mvOnly", "EDITOR"], ["mvNoLabel", "EDITOR"], ["mvNoDel", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: D.id, userId: uid[n!], role })) });
  const only = (await P.kanbanLabel.create({ data: { tenantId: T, systemId: SYS, boardId: M.id, name: "เฉพาะต้นทาง", color: "PURPLE", sortOrder: 2 } })).id as string;
  const mv = (g: Go, cardId: string, body: Any, ik?: string) => g("POST", `/cards/${cardId}/move-to-board`, body, ik);
  const state = async (id: string) => { const c = await cardRow(id); return { b: c.boardId, c: c.columnId, n: c.cardNo, t: c.updatedAt.getTime() }; };

  // ═══ 1 ย้ายการ์ดข้ามบอร์ด ═══
  await section("1", "ย้ายการ์ดข้ามบอร์ด — ผลปกติ", async () => {
    const near = [await mkCard(D, { columnId: D.doing }), await mkCard(D, { columnId: D.doing })]; const stay = await mkCard(M);
    const c = await mkCard(M, { people: [uid.busy, uid.vw], labels: [M.label, only], description: "<p>เนื้อ</p>", dueAt: new Date(Date.now() + 9e8) }); const at0 = await cardRow(c);
    const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: c, title: "ขั้นตอน", position: "a0" } }); await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: cl.id, text: "ข้อ 1", position: "a0", done: true } });
    await app("ed", "POST", `/cards/${c}/comments`, { body: "ความเห็นเดิม" }); const s0 = await colOf(D);
    const r = await mv(go("ed"), c, { boardId: D.id, columnId: D.doing, beforeCardId: near[1] }); const now = await cardRow(c);
    chk("NK3D-1.1", "ย้ายสำเร็จ: บอร์ด คอลัมน์ เลขใหม่ของปลายทาง อยู่ระหว่างการ์ดที่ชี้", ok(r) && now.boardId === D.id && now.columnId === D.doing && now.cardNo === s0 + 1 && (await colOf(D)) === s0 + 1 && now.position > (await cardRow(near[0]!)).position && now.position < (await cardRow(near[1]!)).position && now.sortOrder === 1, [why(r), r.data, now.cardNo, s0]);
    chk("NK3D-1.2", "คำตอบ: บอร์ดใหม่ · ที่เดิมสำหรับย้อนกลับ · ป้ายที่สร้าง · undoToken", r.data?.ok === true && r.data.cardId === c && r.data.boardId === D.id && r.data.boardName === `ปลายทาง ${rand}` && r.data.columnId === D.doing && r.data.cardNo === s0 + 1 && r.data.placedAt === "between" && r.data.completedAt === null && same(r.data.from, { boardId: M.id, columnId: M.todo, cardNo: at0.cardNo }) && same(r.data.createdLabels?.map((x: Any) => x.name), ["เฉพาะต้นทาง"]) && same(r.data.droppedLabels, []) && same(r.data.hiddenFields, []) && typeof r.data.undoToken === "string", r.data);
    const labs = (await P.kanbanCardLabel.findMany({ where: { cardId: c }, include: { label: true } })) as Any[];
    chk("NK3D-1.3", "ป้าย: ชื่อเดียวกันใช้ของปลายทาง ที่ไม่มีถูกสร้างสีเดิม · ไม่มีป้ายของบอร์ดเดิมค้าง · ช่อง Json ตรงกัน", same(labs.map((x) => [x.label.name, x.label.boardId, x.label.color]).sort(), [["ด่วน", D.id, "RED"], ["เฉพาะต้นทาง", D.id, "PURPLE"]].sort()) && same([...now.labels].sort(), ["ด่วน", "เฉพาะต้นทาง"].sort()) && labs.some((x) => x.labelId === D.label), labs.map((x) => x.label.name));
    const d = (await app("ed", "GET", `/cards/${c}/detail`)).data;
    chk("NK3D-1.4", "เนื้อหาตามไปครบ: คน (คนหลักเดิม) กำหนดส่ง รายละเอียด ขั้นตอน ความเห็น · เปิดเห็นที่บอร์ดใหม่", d?.board?.id === D.id && same(d.assignees?.map((x: Any) => x.userId), [uid.busy, uid.vw]) && d.dueAt === at0.dueAt.toISOString() && d.description === "เนื้อ" && d.checklists?.[0]?.items?.[0]?.done === true && d.commentCount === 1, d);
    const [bm, bd] = [(await app("ed", "GET", `/boards/${M.id}`)).data, (await app("ed", "GET", `/boards/${D.id}`)).data]; const inB = (b: Any, id: string) => b.columns.flatMap((x: Any) => x.cards).some((x: Any) => x.id === id);
    chk("NK3D-1.5", "หายจากบอร์ดเดิม โผล่บอร์ดใหม่ · ใบข้าง ๆ ไม่ขยับ", !inB(bm, c) && inB(bd, c) && inB(bm, stay));
    const def = await mkCard(M); const r2 = await mv(go("ed"), def, { boardId: D.id });
    chk("NK3D-1.6", "ไม่บอกคอลัมน์ = คอลัมน์แรกของปลายทาง ต่อท้าย", ok(r2) && r2.data.columnId === D.todo && r2.data.placedAt === "end", [why(r2), r2.data]);
    const plain = await mkCard(M); const old = await app("ed", "POST", `/cards/${plain}/move`, { toColumnId: D.todo }); const same1 = await mv(go("ed"), plain, { boardId: M.id });
    chk("NK3D-1.7", "cards.move เดิมยังปฏิเสธข้ามบอร์ด (409) · ย้ายไปบอร์ดเดิม = 422 · ไม่มีอะไรเปลี่ยน", old.status === 409 && same1.status === 422 && (await cardRow(plain)).boardId === M.id, [why(old), why(same1)]);
    const pr = await prop("ed", "cards.moveToBoard", { id: plain }, { boardId: D.id });
    chk("NK3D-1.8", "ทางข้อเสนอที่คนยืนยัน: ได้ผลเดียวกัน", pr.status === 200 && (await cardRow(plain)).boardId === D.id, why(pr));
    const ids = await Promise.all(Array.from({ length: 6 }, () => mkCard(M))); const back = await Promise.all(Array.from({ length: 6 }, () => mkCard(D)));
    const all = await Promise.all([...ids.map((x) => mv(go("ed"), x, { boardId: D.id })), ...back.map((x) => mv(go("adm"), x, { boardId: M.id }))]);
    const nums = ((await P.kanbanCard.findMany({ where: { id: { in: [...ids, ...back] } } })) as Any[]).map((x) => `${x.boardId}#${x.cardNo}`);
    chk("NK3D-1.9", "ย้ายสวนทางพร้อมกัน 12 ใบ: สำเร็จครบ เลขไม่ซ้ำ ไม่ค้างกัน", all.every(ok) && new Set(nums).size === 12, all.filter((x) => !ok(x)).map(why));
  });

  await section("2", "ย้ายข้ามบอร์ด — สิทธิ์สองบอร์ด", async () => {
    const V = await mkBoard(T, SYS, "ผู้แก้แค่ปลาย", "TENANT"); await join(V, "vw", "EDITOR"); // vw: ผู้ดูของ M · ผู้แก้ของ V
    const E = await mkBoard(T, SYS, "ผู้แก้แค่ต้น", "TENANT"); await join(E, "vw", "EDITOR"); // vw: ผู้แก้ของ E · ผู้ดูของ D
    const want: [string, string, string, number][] = [["owner", M.id, D.id, 200], ["adm", M.id, D.id, 200], ["ed", M.id, D.id, 200], ["คีย์แก้", M.id, D.id, 200], ["คีย์แก้", X.id, D.id, 200], ["mvNoLabel", M.id, D.id, 200],
      ["edR", M.id, D.id, 403], ["edU", M.id, D.id, 403], ["mvOnly", M.id, D.id, 403], ["mvNoDel", M.id, D.id, 403], ["คีย์อ่าน", M.id, D.id, 403], ["mgr", M.id, D.id, 403], ["vw", M.id, V.id, 403], ["vw", E.id, D.id, 403], ["vw", E.id, V.id, 200], ["ed", M.id, X.id, 404], ["ed", X.id, D.id, 404], ["ed", M.id, S2.id, 404], ["ed", M.id, Z.id, 404], ["owner", M.id, Z.id, 404], ["คีย์แก้", M.id, S2.id, 404]];
    const at = new Map([M, D, X, V, E].map((b) => [b.id, b])); const bad: Any[] = [];
    for (const [n, from, to, st] of want) {
      const c = await mkCard(at.get(from)!); const s0 = await state(c); const seq0 = [await colOf({ id: from }), await colOf({ id: to })]; const r = await mv(go(n), c, { boardId: to }); const s1 = await state(c);
      if (r.status !== st || (st === 200 ? s1.b !== to : !same(s0, s1) || !same(seq0, [await colOf({ id: from }), await colOf({ id: to })]))) bad.push([n, from === X.id ? "ลับ" : "", to === X.id ? "ลับ" : "", st, why(r)]);
    }
    chk("NK3D-2.1", `ตาราง ${want.length} คู่ (ผู้เรียก × บอร์ดต้น × บอร์ดปลาย): ต้องแก้ได้ทั้งสองบอร์ด + สิทธิ์ย้ายและเพิ่ม · ที่ถูกปฏิเสธไม่มีอะไรเปลี่ยน`, bad.length === 0, bad);
    const c = await mkCard(M); const [hid, none] = [await mv(go("ed"), c, { boardId: X.id }), await mv(go("ed"), c, { boardId: NONE })]; const [cx, cn] = [await mv(go("ed"), await mkCard(X), { boardId: D.id }), await mv(go("ed"), NONE, { boardId: D.id })];
    chk("NK3D-2.2", "บอร์ด/การ์ดลับ กับ ไม่มีจริง = คำตอบเดียวกันทุกตัวอักษร", hid.status === 404 && hid.msg === none.msg && cx.status === 404 && cx.msg === cn.msg && !hid.text.includes(HIDDEN), [why(hid), why(none), why(cx), why(cn)]);
    const [h2, n2] = [await mv(go("ed"), c, { boardId: D.id, columnId: X.todo }), await mv(go("ed"), c, { boardId: D.id, columnId: NONE })]; const a2 = await mv(go("ed"), c, { boardId: D.id, columnId: M.doing });
    chk("NK3D-2.3", "คอลัมน์ที่ไม่ได้อยู่ในบอร์ดปลายทาง (ของบอร์ดลับ · ของบอร์ดเดิม · ไม่มีจริง) = 404 ข้อความเดียวกัน", [h2, n2, a2].every((r) => r.status === 404 && r.msg === n2.msg) && (await cardRow(c)).boardId === M.id, [why(h2), why(n2), why(a2)]);
    const can: Any[] = [];
    for (const n of [...EVERYONE, "mvOnly", "mvNoLabel", "mvNoDel"]) { const x = await mkCard(M); const v = (await go(n)("GET", `/cards/${x}/detail`)).data?.viewerCan?.moveToBoard; const g = (await go(n)("GET", `/cards/${x}`)).data?.viewerCan?.moveToBoard; const real = ok(await mv(go(n), x, { boardId: D.id })); if (v !== real || g !== real) can.push([n, v, g, real]); }
    chk("NK3D-2.4", "viewerCan.moveToBoard (cards.detail / cards.get) ตรงกับผลจริงของผู้เรียก 13 แบบ", can.length === 0, can);
    const arch = await mkCard(M, { status: "ARCHIVED" }); const ra = await mv(go("ed"), arch, { boardId: D.id });
    chk("NK3D-2.5", "การ์ดในคลัง: ปุ่ม = เท็จ · ย้าย = 409", ra.status === 409 && (await app("ed", "GET", `/cards/${arch}/detail`)).data?.viewerCan?.moveToBoard === false, why(ra));
  });

  await section("3", "ย้ายข้ามบอร์ด — ป้าย ช่องข้อมูล ใบสะท้อน เพดาน คลัง", async () => {
    const c = await mkCard(M, { labels: [M.label, M.label2] }); const lim = await mkBoard(T, SYS, "ป้ายเต็ม", "TENANT"); await join(lim, "ed", "EDITOR"); await join(lim, "mvNoLabel", "EDITOR");
    await P.kanbanLabel.deleteMany({ where: { boardId: lim.id, name: "รอของ" } }); const r = await mv(go("mvNoLabel"), c, { boardId: lim.id });
    chk("NK3D-3.1", "คนที่จัดการป้ายไม่ได้: ป้ายที่ปลายทางไม่มี = เอาออกและบอกชื่อ ไม่สร้างป้าย", ok(r) && same(r.data.droppedLabels, ["รอของ"]) && same(r.data.createdLabels, []) && same(await labelNames(c), ["ด่วน"]) && (await P.kanbanLabel.count({ where: { boardId: lim.id } })) === 1, [why(r), r.data]);
    await P.kanbanLabel.createMany({ data: Array.from({ length: KANBAN_LIMITS.labelsPerBoard - 1 }, (_, i) => ({ tenantId: T, systemId: SYS, boardId: lim.id, name: `ป${i}`, color: "SLATE", sortOrder: i + 1 })) }); const c2 = await mkCard(M, { labels: [M.label, M.label2] }); const r2 = await mv(go("ed"), c2, { boardId: lim.id });
    chk("NK3D-3.2", "ป้ายของบอร์ดปลายทางเต็มเพดาน: ไม่สร้างเกิน บอกว่าหลุด", ok(r2) && same(r2.data.droppedLabels, ["รอของ"]) && (await P.kanbanLabel.count({ where: { boardId: lim.id } })) === KANBAN_LIMITS.labelsPerBoard, [why(r2), r2.data]);
    // ช่องข้อมูลเพิ่มเติม
    const f = async (b: { id: string }, name: string, type: string, options: Any = {}) => (await P.kanbanCustomField.create({ data: { tenantId: T, boardId: b.id, name, type, options } })).id as string;
    const F = { room: await f(M, "ห้อง", "TEXT"), size: await f(M, "ขนาด", "SELECT", { choices: ["เล็ก", "ใหญ่"] }), cost: await f(M, "ราคา", "NUMBER"), own: await f(M, "ลับต้นทาง", "TEXT") }; const G = { room: await f(D, "ห้อง", "TEXT"), size: await f(D, "ขนาด", "SELECT", { choices: ["เล็ก"] }), cost: await f(D, "ราคา", "TEXT") };
    const cf = await mkCard(M); for (const [id, v] of [[F.room, "101"], [F.size, "ใหญ่"], [F.cost, 5], [F.own, "ความลับช่อง"]] as [string, Any][]) await app("ed", "PUT", `/cards/${cf}/fields/${id}`, { value: v });
    const rf = await mv(go("ed"), cf, { boardId: D.id }); const g = await app("vw", "GET", `/cards/${cf}`); const vals = Object.fromEntries((g.data?.customFields ?? []).map((x: Any) => [x.fieldId, x.value]));
    chk("NK3D-3.3", "ช่องข้อมูล: ชื่อ+ชนิดตรงกัน = ค่าตามไป · ตัวเลือกไม่มี/ชนิดต่าง/ไม่มีช่อง = ไม่โผล่ บอกใน hiddenFields · ไม่มีค่าหลุด", ok(rf) && vals[G.room] === "101" && vals[G.size] == null && vals[G.cost] == null && same([...rf.data.hiddenFields].sort(), ["ขนาด", "ราคา", "ลับต้นทาง"].sort()) && !g.text.includes("ความลับช่อง"), [rf.data, vals]);
    await app("ed", "PUT", `/cards/${cf}/fields/${G.room}`, { value: "202" }); const rb = await mv(go("ed"), cf, { boardId: M.id }); const vb = Object.fromEntries(((await app("ed", "GET", `/cards/${cf}`)).data?.customFields ?? []).map((x: Any) => [x.fieldId, x.value]));
    chk("NK3D-3.4", "ย้ายกลับ: ค่าที่แก้ระหว่างทางตามมา ค่าที่ซ่อนไว้โผล่ครบ ไม่มีแถวค้างที่ปลายทาง", ok(rb) && vb[F.room] === "202" && vb[F.size] === "ใหญ่" && vb[F.cost] === 5 && vb[F.own] === "ความลับช่อง" && (await P.kanbanCustomFieldValue.count({ where: { cardId: cf } })) === 4, [why(rb), vb]);
    // ใบสะท้อน
    const src = await mkCard(X, { labels: [X.label] }); const mir = await mirrorOf(src, M); const rm = await mv(go("ed"), mir, { boardId: D.id });
    chk("NK3D-3.5", "ย้ายใบสะท้อนไม่ได้ (คนที่ไม่เห็นต้นฉบับพาเนื้อหาไปบอร์ดอื่นไม่ได้) · ปุ่ม = เท็จ", rm.status === 409 && (await cardRow(mir)).boardId === M.id && (await app("ed", "GET", `/cards/${mir}/detail`)).data?.viewerCan?.moveToBoard === false && !rm.text.includes(HIDDEN), why(rm));
    const s2 = await mkCard(M, { labels: [M.label] }); const onD = await mirrorOf(s2, D); const onU = await mirrorOf(s2, U); const r5 = await mv(go("ed"), s2, { boardId: D.id });
    await P.kanbanCard.update({ where: { id: onD }, data: { status: "ARCHIVED" } }); const r6 = await mv(go("ed"), s2, { boardId: D.id }); const mu = await app("ed", "GET", `/cards/${onU}/detail`);
    chk("NK3D-3.6", "ปลายทางมีใบสะท้อนใช้งานอยู่ = 409 · เก็บใบสะท้อนแล้วย้ายได้ · ใบสะท้อนที่บอร์ดอื่นยังเปิดได้ ป้ายเป็นของบอร์ดใหม่", r5.status === 409 && ok(r6) && mu.data?.isMirror === true && same(mu.data.labels?.map((x: Any) => x.id), [D.label]), [why(r5), why(r6), mu.data?.labels]);
    // เพดานงาน + คลัง
    const w = await mkBoard(T, SYS, "เพดาน", "TENANT"); await join(w, "ed", "EDITOR"); await P.kanbanColumn.update({ where: { id: w.todo }, data: { wipLimit: 1 } }); const filler = await mkCard(w); const cw = await mkCard(M); const k = `${TAG}-wipx`;
    const w1 = await mv(go("ed"), cw, { boardId: w.id }, k); await P.kanbanCard.update({ where: { id: filler }, data: { status: "ARCHIVED" } }); const seqW = await colOf(w); const w2 = await mv(go("ed"), cw, { boardId: w.id }, k); const w3 = await mv(go("ed"), cw, { boardId: w.id }, k);
    chk("NK3D-3.7", "คอลัมน์เต็ม = 409 เลขไม่เดิน · ว่างแล้วส่งรหัสเดิม = ได้ · ส่งซ้ำอีก = คำตอบเดิม ไม่ย้ายซ้ำ", w1.status === 409 && /เต็ม/.test(w1.msg ?? "") && ok(w2) && w2.data.cardNo === seqW + 1 && ok(w3) && w3.data.cardNo === w2.data.cardNo && (await colOf(w)) === seqW + 1, [why(w1), why(w2), why(w3)]);
    const A = await mkBoard(T, SYS, "ในคลัง", "TENANT"); await join(A, "ed", "EDITOR"); const inA = await mkCard(A); const live = await mkCard(M); await P.kanbanBoard.update({ where: { id: A.id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    const [t1, t2] = [await mv(go("ed"), live, { boardId: A.id }, `${k}-1`), await mv(go("ed"), inA, { boardId: D.id }, `${k}-2`)]; await P.kanbanBoard.update({ where: { id: A.id }, data: { status: "ACTIVE", archivedAt: null } }); const [t3, t4] = [await mv(go("ed"), live, { boardId: A.id }, `${k}-1`), await mv(go("ed"), inA, { boardId: D.id }, `${k}-2`)];
    chk("NK3D-3.8", "บอร์ดในคลัง (ปลายทาง · ต้นทาง) = 409 บอกให้กู้ก่อน · กู้แล้วส่งรหัสเดิมได้", [t1, t2].every((x) => x.status === 409 && x.code === "state_conflict" && /คลัง/.test(x.msg ?? "")) && ok(t3) && ok(t4), [t1, t2, t3, t4].map(why));
    await P.kanbanColumn.update({ where: { id: D.doing }, data: { status: "ARCHIVED" } }); const t5 = await mv(go("ed"), await mkCard(M), { boardId: D.id, columnId: D.doing }); await P.kanbanColumn.update({ where: { id: D.doing }, data: { status: "ACTIVE" } });
    chk("NK3D-3.9", "คอลัมน์ในคลัง = 404", t5.status === 404, why(t5));
    const ext = await createCardFromExternal({ tenantId: T, systemId: SYS, actorUserId: null }, { boardId: M.id, title: "จากระบบอื่น", sourceType: "AUTOMATION", sourceKey: `${TAG}#1` }); const rx = await mv(go("ed"), ext.cardId, { boardId: D.id }); const again = await createCardFromExternal({ tenantId: T, systemId: SYS, actorUserId: null }, { boardId: M.id, title: "จากระบบอื่น", sourceType: "AUTOMATION", sourceKey: `${TAG}#1` });
    chk("NK3D-3.10", "การ์ดจากระบบอื่น: ย้ายแล้วระบบต้นทางยังหาเจอใบเดิม ไม่เปิดใบใหม่", ok(rx) && again.created === false && again.cardId === ext.cardId && (await cardRow(ext.cardId)).sourceKey === `${TAG}#1`, [why(rx), again]);
  });

  await section("4", "ย้ายข้ามบอร์ด — เสร็จ กฎ แจ้งเตือน ประวัติ", async () => {
    const c = await mkCard(M); const r = await mv(go("ed"), c, { boardId: D.id, columnId: D.done }); const [ev, dn] = [await events("kanban.card.moved", c), await events("kanban.card.completed", c)];
    chk("NK3D-4.1", "เข้าคอลัมน์เสร็จของปลายทาง = เสร็จ + เหตุการณ์ชุดเดียวกับย้ายปกติ (บอร์ด = ปลายทาง)", ok(r) && !!r.data.completedAt && ev.length === 1 && ev[0].payload.boardId === D.id && ev[0].payload.toColumnId === D.done && ev[0].payload.fromBoardId === M.id && dn.length === 1 && dn[0].payload.boardId === D.id && dn[0].payload.actorUserId === uid.ed, [ev.map((x) => x.payload), dn.map((x) => x.payload)]);
    const done = await cardRow(c); const r2 = await mv(go("ed"), c, { boardId: M.id, columnId: M.done });
    chk("NK3D-4.2", "เสร็จแล้วย้ายเข้าคอลัมน์เสร็จของอีกบอร์ด: เวลาเสร็จเดิม ไม่ยิง 'เสร็จ' ซ้ำ · ออกไปคอลัมน์ปกติ = ไม่เสร็จ", ok(r2) && (await cardRow(c)).completedAt?.getTime() === done.completedAt.getTime() && (await events("kanban.card.completed", c)).length === 1 && ok(await mv(go("ed"), c, { boardId: D.id })) && (await cardRow(c)).completedAt === null, r2.data);
    const rule = async (b: { id: string }) => (await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, name: "กฎ", event: "kanban.card.moved", actionType: "NOTIFY", kind: "RULE", conditions: [], actions: [{ type: "comment", params: { text: "กฎทำงาน" } }] } })).id as string; const [rM, rD] = [await rule(M), await rule(D)];
    const c2 = await mkCard(M); await mv(go("ed"), c2, { boardId: D.id }); const e2 = (await events("kanban.card.moved", c2))[0]; const fired = await runForKanbanEvent({ tenantId: T, type: "kanban.card.moved", payload: e2?.payload }); const runs = await P.automationRun.findMany({ where: { cardId: c2 } }); await P.automationRule.deleteMany({ where: { id: { in: [rM, rD] } } });
    chk("NK3D-4.3", "กฎอัตโนมัติ: กฎของบอร์ดปลายทางทำงาน กฎของบอร์ดเดิมไม่ทำ", fired === 1 && runs.length === 1 && runs[0].ruleId === rD, [fired, runs.length]);
    // ผู้ติดตาม: เห็นปลายทาง = ได้ · ไม่เห็น = ไม่ได้
    const S = await mkBoard(T, SYS, `ปลาย ${HIDDEN}`, "PRIVATE"); await join(S, "ed", "EDITOR"); await join(S, "busy", "VIEWER"); const c3 = await mkCard(M, { title: `ติดตาม ${rand}` });
    await P.kanbanWatcher.createMany({ data: ["busy", "vw"].map((n) => ({ tenantId: T, systemId: SYS, targetType: "CARD", targetId: c3, userId: uid[n] })) }); const r3 = await mv(go("ed"), c3, { boardId: S.id });
    const [nb, nv] = [await notes("busy", c3), await notes("vw", c3)]; const vAny = ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid.vw } })) as Any[]).filter((x) => x.body.includes(HIDDEN));
    chk("NK3D-4.4", "ผู้ติดตามที่เห็นบอร์ดใหม่ได้แจ้งเตือนพร้อมลิงก์ใหม่ · คนที่ไม่เห็นไม่ได้อะไร (ไม่มีชื่อบอร์ดลับหลุด)", ok(r3) && nb.length === 1 && nb[0].body.includes(`/b/${S.id}?card=${c3}`) && nv.length === 0 && vAny.length === 0, [nb, nv, vAny]);
    chk("NK3D-4.5", "คนที่มองไม่เห็นปลายทาง เปิดการ์ดที่ย้ายไปแล้วไม่ได้ (404)", (await app("vw", "GET", `/cards/${c3}/detail`)).status === 404);
    // ประวัติ: บอร์ดเดิม (เปิด) → บอร์ดลับ
    await app("ed", "PATCH", `/cards/${c3}`, { title: `ชื่อใหม่${HIDDEN}` }); const ha = await app("vw", "GET", `/boards/${M.id}/activity?take=100`); const no3 = r3.data?.from?.cardNo; const out = (ha.data?.items ?? []).find((x: Any) => x.data?.crossBoard === "out" && x.data?.cardNo === no3);
    chk("NK3D-4.6", "ประวัติบอร์ดเดิม: มีแถว 'ย้ายออกไปบอร์ดอื่น' · ชื่อใหม่ของการ์ด/ชื่อ-รหัสบอร์ดลับไม่หลุดให้คนที่มองไม่เห็น", ok(ha) && !!out && describeActivity(out) === `ย้ายการ์ด #${no3} ไปบอร์ดอื่น` && !ha.text.includes(HIDDEN) && !ha.text.includes(S.id) && !ha.text.includes(S.todo), [out, out && describeActivity(out)]);
    // บอร์ดลับ → บอร์ดเปิด: ประวัติเก่าตามการ์ดมา แต่ชื่อคอลัมน์/ป้ายของบอร์ดลับไม่ออก
    await P.kanbanColumn.update({ where: { id: X.todo }, data: { name: `คอล${HIDDEN}` } }); const c4 = await mkCard(X); await app("owner", "POST", `/cards/${c4}/move`, { toColumnId: X.doing }); await app("owner", "POST", `/cards/${c4}/move`, { toColumnId: X.todo }); const lx = (await P.kanbanLabel.create({ data: { tenantId: T, systemId: SYS, boardId: X.id, name: `ป้าย${HIDDEN}`, color: "RED" } })).id; await app("owner", "PUT", `/cards/${c4}/labels`, { labelIds: [lx] }); await app("owner", "PUT", `/cards/${c4}/labels`, { labelIds: [] });
    const r4 = await mv(go("owner"), c4, { boardId: M.id }); const hv = await app("vw", "GET", `/cards/${c4}/activity?take=100`); const ho = await app("owner", "GET", `/cards/${c4}/activity?take=100`);
    chk("NK3D-4.7", "ประวัติการ์ดที่ย้ายออกจากบอร์ดลับ: คนนอกไม่เห็นชื่อ/รหัสบอร์ด ชื่อคอลัมน์ ชื่อป้ายของบอร์ดลับ · คนที่เห็นบอร์ดเห็นครบ", ok(r4) && ok(hv) && hv.data.items.length === ho.data.items.length && hv.data.items.length >= 5 && !hv.text.includes(HIDDEN) && !hv.text.includes(X.id) && ho.text.includes(`คอล${HIDDEN}`), [hv.data?.items?.map((x: Any) => [x.type, x.boardId === X.id, x.names]), hv.text.includes(X.id)]);
    chk("NK3D-4.8", "แถวย้ายบนการ์ดอ่านออกว่ามาจากบอร์ดอื่น", (hv.data?.items ?? []).some((x: Any) => x.data?.crossBoard === "in" && /จากบอร์ดอื่น/.test(describeActivity(x))), hv.data?.items?.[0]);
    const al = await P.auditLog.findFirst({ where: { tenantId: T, action: "kanban.api.cards.moveToBoard" } });
    chk("NK3D-4.9", "ลงบันทึกตรวจสอบว่าใครย้าย", !!al, al, "MAJOR");
  });

  await section("5", "ย้ายข้ามบอร์ด — ย้อนกลับ", async () => {
    const next = await mkCard(M, { position: "b999999V" }); const c = await mkCard(M, { labels: [M.label, only], position: "b995555V" }); const t0 = new Date(Date.now() - 86_400_000); const dn = await mkCard(M, { columnId: M.done, completedAt: t0 });
    await P.kanbanLabel.deleteMany({ where: { boardId: D.id, name: "เฉพาะต้นทาง" } }); const no0 = (await cardRow(c)).cardNo; const r = await mv(go("mvNoLabel"), c, { boardId: D.id }); const u = (n: string, token: string) => go(n)("POST", "/undo", { token });
    const other = await u("ed", r.data?.undoToken ?? "x"); const back = await u("mvNoLabel", r.data?.undoToken ?? "x"); const row = await cardRow(c); const twice = await u("mvNoLabel", r.data?.undoToken ?? "x");
    chk("NK3D-5.1", "ย้อนกลับ: บอร์ด คอลัมน์ ตำแหน่งเดิม (ก่อนใบเดิม) เลขเดิม ป้ายที่หลุดกลับมา", ok(r) && same(r.data.droppedLabels, ["เฉพาะต้นทาง"]) && ok(back) && back.data?.kind === "card.moveToBoard" && row.boardId === M.id && row.columnId === M.todo && row.cardNo === no0 && row.position < (await cardRow(next)).position && same(await labelNames(c), ["ด่วน", "เฉพาะต้นทาง"].sort()), [why(r), why(back), row.cardNo, no0, await labelNames(c)]);
    chk("NK3D-5.2", "token ของคนอื่นใช้ไม่ได้ · ใช้ครั้งเดียว", other.status === 409 && twice.status === 409, [why(other), why(twice)]);
    const r2 = await mv(go("ed"), dn, { boardId: D.id }); await u("ed", r2.data?.undoToken ?? "x"); const d2 = await cardRow(dn);
    chk("NK3D-5.3", "ย้อนกลับการ์ดที่เสร็จแล้ว: เวลาเสร็จเดิม ไม่ยิงเหตุการณ์ 'เสร็จ' ใหม่", d2.boardId === M.id && d2.completedAt?.getTime() === t0.getTime() && (await events("kanban.card.completed", dn)).length === 0, d2.completedAt);
    const c3 = await mkCard(M); const r3 = await mv(go("ed"), c3, { boardId: D.id }); await P.kanbanBoardMember.updateMany({ where: { boardId: M.id, userId: uid.ed }, data: { role: "VIEWER" } }); const no = await u("ed", r3.data?.undoToken ?? "x"); await P.kanbanBoardMember.updateMany({ where: { boardId: M.id, userId: uid.ed }, data: { role: "EDITOR" } });
    chk("NK3D-5.4", "ถูกลดเป็นผู้ดูของบอร์ดเดิมแล้ว ย้อนกลับไม่ได้ การ์ดอยู่ที่เดิม", no.status === 409 && (await cardRow(c3)).boardId === D.id, why(no));
    const c4 = await mkCard(M); const r4 = await mv(go("คีย์แก้"), c4, { boardId: D.id }); const kMove = await mkKey(["kanban.board.read", "kanban.card.move"]); const k1 = await rest(kMove, "POST", "/undo", { token: r4.data?.undoToken ?? "x" }); const k2 = await rest(kEdit, "POST", "/undo", { token: r4.data?.undoToken ?? "x" });
    chk("NK3D-5.5", "คีย์: ย้อนได้เมื่อมีสิทธิ์ครบเท่าคำสั่งที่ย้อน · ขาดสิทธิ์เพิ่มการ์ด = 403 และ token ยังไม่ถูกใช้", k1.status === 403 && ok(k2) && (await cardRow(c4)).boardId === M.id, [why(k1), why(k2)]);
  });

  // ═══ 6 boards.get / boards.list / units.list / สร้างบอร์ด ═══
  await section("6", "ดาว ติดตาม สิทธิ์ของเมนูบอร์ด", async () => {
    const g = async (n: string) => (await go(n)("GET", `/boards/${M.id}`)).data; const a = await g("ed"); await app("ed", "PUT", `/boards/${M.id}/star`, { starred: true }); await app("ed", "PUT", `/boards/${M.id}/watch`); const b = await g("ed"); const o = await g("adm");
    const up = await app("adm", "PATCH", `/boards/${M.id}`, { name: `หลัก ${rand}` }); await app("adm", "PUT", `/boards/${M.id}/star`, { starred: true }); const up2 = await app("adm", "PATCH", `/boards/${M.id}`, { name: `หลัก ${rand}` });
    await app("ed", "PUT", `/boards/${M.id}/star`, { starred: false }); await app("ed", "DELETE", `/boards/${M.id}/watch`); const c = await g("ed");
    chk("NK3D-6.1", "starred / watching = ของผู้เรียกเอง เปลี่ยนตามจริง คนอื่นไม่ติดมา", a?.starred === false && a.watching === false && b.starred === true && b.watching === true && o.starred === false && o.watching === false && c.starred === false && c.watching === false && up.data?.starred === false && up2.data?.starred === true, [a?.starred, a?.watching, b?.starred, b?.watching, o?.starred, up2.data?.starred]);
    const tk = await tool(null, "kanban_get_board", { boardId: M.id }); const tp = await tool("adm", "kanban_get_board", { boardId: M.id });
    chk("NK3D-6.2", "ทางเครื่องมือ: คีย์ = ไม่รู้ว่าใคร (ไม่มีค่า watching/viewerCan) · ในนามคน = ของคนนั้น", tk.mode === "read" && tk.result.watching == null && tk.result.viewerCan == null && tp.result?.starred === true && tp.result.watching === false, [tk.result?.watching, tp.result?.starred]);
    const bad: Any[] = []; let n = 0; const danger = { confirm: true, reason: "ทดสอบ K3d" };
    for (const who1 of EVERYONE) {
      const B = await mkBoard(T, SYS, `สิทธิ์ ${n}`, "TENANT"); await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["edR", "EDITOR"], ["edU", "EDITOR"]].map(([x, role]) => ({ tenantId: T, boardId: B.id, userId: uid[x!], role })) });
      const col = async (status = "ACTIVE") => (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: "ค", position: `c${String(n).padStart(4, "0")}V`, status } })).id as string; const arch = await mkCard(B, { status: "ARCHIVED" });
      const v = (await go(who1)("GET", `/boards/${B.id}`)).data?.viewerCan; const x = go(who1);
      const real = { moveCard: ok(await x("POST", `/cards/${await mkCard(B)}/move`, { toColumnId: B.doing })), createCard: ok(await x("POST", `/boards/${B.id}/cards`, { columnId: B.todo, title: "ลอง" })), createColumn: ok(await x("POST", `/boards/${B.id}/columns`, { name: "ใหม่" })), renameColumn: ok(await x("PATCH", `/columns/${B.todo}`, { name: "ชื่อใหม่" })), configureColumn: ok(await x("PATCH", `/columns/${B.doing}`, { isDoneColumn: true })),
        moveColumn: ok(await x("POST", `/columns/${B.todo}/move`, {})), archiveColumn: ok(await x("DELETE", `/columns/${await col()}`, danger)), restoreColumn: ok(await x("POST", `/columns/${await col("ARCHIVED")}/restore`)), restoreCard: ok(await x("POST", `/cards/${arch}/restore`)), rename: ok(await x("PATCH", `/boards/${B.id}`, { name: `ชื่อ ${rand}` })), bulkUpdate: ok(await x("POST", `/boards/${B.id}/cards/bulk`, { cardIds: [await mkCard(B)], dueAt: null })), bulkArchive: ok(await x("POST", `/boards/${B.id}/cards/bulk-archive`, { ...danger, cardIds: [await mkCard(B)] })) && ok(await x("DELETE", `/cards/${await mkCard(B)}`, danger)), archive: ok(await x("DELETE", `/boards/${B.id}`, danger)) };
      n += Object.keys(real).length; if (Object.keys(real).some((k) => (v as Any)?.[k] !== (real as Any)[k])) bad.push([who1, Object.keys(real).filter((k) => (v as Any)?.[k] !== (real as Any)[k]).map((k) => [k, (v as Any)?.[k], (real as Any)[k]])]);
    }
    chk("NK3D-6.3", `viewerCan ของ boards.get ตรงกับที่คำสั่งเขียนยอมจริง ${n} คู่`, bad.length === 0, bad);
  });

  await section("7", "สร้างบอร์ด · สิทธิ์สร้าง · สาขา", async () => {
    const cr = async (n: string, body: Any = {}) => go(n)("POST", "/boards", { name: `ใหม่ ${n} ${rand}`, ...body }); const r = await cr("mgr"); const g = await app("mgr", "GET", `/boards/${r.data?.id}`);
    chk("NK3D-7.1", "ผู้จัดการสร้างบอร์ดเปล่าแล้วเปิดบอร์ดตัวเองได้ เป็นผู้ดูแล ใช้งานต่อได้", ok(r) && ok(g) && g.data.role === "ADMIN" && g.data.visibility === "PRIVATE" && ok(await app("mgr", "POST", `/boards/${r.data.id}/cards`, { columnId: g.data.columns[0].id, title: "ใบแรก" })), [why(r), why(g)]);
    const s = await cr("ed"); const pr = await prop("vw", "boards.create", {}, { name: `ข้อเสนอ ${rand}` });
    chk("NK3D-7.2", "พนักงานที่มีสิทธิ์สร้าง (แอป · ข้อเสนอ) ก็เหมือนกัน · คนอื่นยังมองไม่เห็นบอร์ดส่วนตัวนั้น", (await app("ed", "GET", `/boards/${s.data?.id}`)).data?.role === "ADMIN" && (await app("vw", "GET", `/boards/${pr.data?.id}`)).data?.role === "ADMIN" && (await app("vw", "GET", `/boards/${s.data?.id}`)).status === 404, [why(s), why(pr)]);
    const members = (id: string) => P.kanbanBoardMember.findMany({ where: { boardId: id } }) as Promise<Any[]>; const sys = await createBoard({ tenantId: T, systemId: SYS, name: "ระบบ" }); const ghost = await createBoard({ tenantId: T, systemId: SYS, name: "คนนอก", createdById: uid.out }); const byWeb = await createBoard({ tenantId: T, systemId: SYS, name: "เว็บ", createdById: uid.mgr }); const kb = await cr("คีย์แก้");
    chk("NK3D-7.3", "ไม่บอกผู้สร้าง / ผู้สร้างไม่ใช่คนของร้าน = ไม่มีแถวสมาชิก · ปุ่มเว็บ (service ตัวเดียวกัน) = ผู้ดูแล 1 คน · คีย์ = ผู้ออกคีย์", (await members(sys.id)).length === 0 && (await members(ghost.id)).length === 0 && same((await members(byWeb.id)).map((x) => [x.userId, x.role]), [[uid.mgr, "ADMIN"]]) && same((await members(kb.data?.id)).map((x) => [x.userId, x.role]), [[uid.owner, "ADMIN"]]), why(kb));
    const { readFileSync } = await import("node:fs"); const act = readFileSync("src/lib/modules/kanban/actions.ts", "utf8"); const web1 = act.slice(act.indexOf("export async function createBoardAction("), act.indexOf("export async function renameBoardAction("));
    chk("NK3D-7.4", "ปุ่มสร้างบอร์ดในหน้าภาพรวมเดิมส่งผู้สร้างไปด้วย", /createBoard\(\{[^}]*createdById: auth\.user\.id/.test(web1), web1.slice(0, 500));
    const bad: Any[] = []; for (const n of EVERYONE) { const l = await go(n)("GET", "/boards"); const v = l.top?.viewerCan?.createBoard; const real = ok(await cr(n)); const u = await go(n)("GET", "/units"); if (v !== real || !Array.isArray(l.data) || (u.status === 200) !== real || (!real && u.status !== 403)) bad.push([n, v, real, u.status]); }
    chk("NK3D-7.5", "boards.list บอก viewerCan.createBoard ระดับบน ตรงกับผลจริง · units.list เปิดให้คนกลุ่มเดียวกัน (10 ผู้เรียก)", bad.length === 0, bad);
    const tl = await tool("ed", "kanban_list_boards", {}); chk("NK3D-7.6", "ผลของเครื่องมือ kanban_list_boards ยังเป็นรายการเหมือนเดิม (ไม่เปลี่ยนรูป)", tl.mode === "read" && Array.isArray(tl.result) && tl.result.length > 0, tl.result);
    await P.businessUnit.create({ data: { tenantId: T, name: `ปิดแล้ว ${rand}`, type: "SHOP", slug: `${TAG}-u2`, status: "ARCHIVED" } }); await P.businessUnit.create({ data: { tenantId: TB, name: `ร้านอื่น ${rand}`, type: "SHOP", slug: `${TAG}-u3` } });
    const u = await app("mgr", "GET", "/units"); const withU = await cr("mgr", { unitId: u.data?.[0]?.id, name: `มีสาขา ${rand}` });
    chk("NK3D-7.7", "units.list: เฉพาะสาขาที่ใช้งานอยู่ของร้านนี้ มีแค่ id+ชื่อ · ใช้ id สร้างบอร์ดได้", same(u.data, [{ id: unit.id, name: `สาขาป่าตอง ${rand}` }]) && ok(withU) && withU.data.unitId === unit.id, [u.data, why(withU)]);
  });

  // ═══ 8 ค้นหา ═══
  await section("8", "ค้นหา: บอร์ด · สัปดาห์นี้ · เรียงตามกำหนดส่ง", async () => {
    const Q = await mkBoard(T, SYS, "ค้นหา", "TENANT"); const day = 86_400_000; const bkk = 7 * 3_600_000; const d0 = Math.floor((Date.now() + bkk) / day); const wd = (new Date(Date.now() + bkk).getUTCDay() + 6) % 7; const at = (dayIx: number, ms = day - 1000) => new Date(dayIx * day - bkk + ms);
    const mk = (title: string, o: Any) => mkCard(Q, { title: `${title} ค้น${rand}`, ...o }); const done2 = await mk("เสร็จเก่า", { completedAt: at(d0 - 5), dueAt: at(d0 - 9) }); const none = await mk("ไม่กำหนด", {}); const nextWeek = await mk("สัปดาห์หน้า", { dueAt: at(d0 - wd + 8) }); const today = await mk("วันนี้", { dueAt: at(d0) }); const late = await mk("ค้าง", { dueAt: at(d0 - 3) }); const done1 = await mk("เสร็จใหม่", { completedAt: at(d0 - 1, 0), dueAt: at(d0 + 1) }); const none2 = await mk("ไม่กำหนดสอง", {});
    const sun = await mk("อาทิตย์นี้", { dueAt: at(d0 - wd + 6) }); await mkCard(M, { title: `อีกบอร์ด ค้น${rand}`, dueAt: at(d0) }); const q = `q=${encodeURIComponent(`ค้น${rand}`)}`; const S = async (p: string, n = "vw") => app(n, "GET", `/search?${p}`); const ids = (r: Res) => (r.data ?? []).map((x: Any) => x.id);
    const b1 = await S(`${q}&boardId=${Q.id}`); chk("NK3D-8.1", "กรองด้วย id บอร์ด: เฉพาะบอร์ดนั้น · ลำดับ/ช่องเดิม (เก่าสุดก่อน) · truncated = false", same(ids(b1), [done2, none, nextWeek, today, late, done1, none2, sun]) && b1.top?.total === 8 && b1.top?.truncated === false && b1.top?.nextCursor === null, [b1.data?.map((x: Any) => x.title), b1.top?.total]);
    const hx = await mkCard(X, { title: `ลับ ค้น${rand}` }); const [h, nn] = [await S(`${q}&boardId=${X.id}`), await S(`${q}&boardId=${NONE}`)]; chk("NK3D-8.2", "id บอร์ดลับ = ผลว่างเหมือนไม่มีจริง · เจ้าของเห็น", same(ids(h), []) && same([h.status, h.top?.total], [nn.status, nn.top?.total]) && same(ids(await S(`${q}&boardId=${X.id}`, "owner")), [hx]), why(h));
    const wk = await S(`${q}&boardId=${Q.id}&due=this_week&status=open`); chk("NK3D-8.3", "due=this_week = วันนี้ + ที่เหลือของสัปดาห์ถึงอาทิตย์ · ไม่รวมเลยกำหนด/สัปดาห์หน้า", same([...ids(wk)].sort(), [today, sun].sort()), wk.data?.map((x: Any) => x.title));
    const [td, we] = [await S(`${q}&boardId=${Q.id}&due=today&status=open`), await S(`${q}&boardId=${Q.id}&due=week&status=open`)]; chk("NK3D-8.4", "เท่ากับ today + week เดิมรวมกันพอดี (ค่าเดิมไม่เปลี่ยน)", same([...new Set([...ids(td), ...ids(we)])].sort(), [...ids(wk)].sort()), [ids(td).length, ids(we).length]);
    const order = wd === 6 ? null : [late, today, sun, nextWeek, none, none2, done1, done2]; const so = await S(`${q}&boardId=${Q.id}&sort=due`); const got = ids(so); chk("NK3D-8.5", "sort=due: ค้าง → ใกล้กำหนด → ไม่กำหนดวัน → เสร็จแล้ว (เสร็จล่าสุดก่อน)", order ? same(got, order) : got[0] === late && got.at(-1) === done2, so.data?.map((x: Any) => x.title));
    const pages: string[] = []; let cur: string | null = null; let trunc: boolean[] = []; for (let i = 0; i < 6; i++) { const r: Res = await S(`${q}&boardId=${Q.id}&sort=due&take=3${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`); pages.push(...ids(r)); trunc.push(r.top?.truncated); cur = r.top?.nextCursor ?? null; if (!cur) break; }
    chk("NK3D-8.6", "แบ่งหน้าแบบเรียงตามกำหนด: ต่อกันครบ ไม่ซ้ำ ไม่ตก · truncated จริงจนหน้าสุดท้าย", same(pages, got) && same(trunc, [true, true, false]), [pages.length, trunc]);
    const seen: string[] = []; let c2: string | null = null; for (let i = 0; i < 6; i++) { const r: Res = await S(`${q}&boardId=${Q.id}&take=3${c2 ? `&cursor=${encodeURIComponent(c2)}` : ""}`); seen.push(...ids(r)); c2 = r.top?.nextCursor ?? null; if (!c2) break; }
    chk("NK3D-8.7", "ไม่ส่งตัวเลือกใหม่ = แบ่งหน้าแบบเดิมทุกตัว", same(seen, ids(b1)), seen.length);
    const same9 = await mkBoard(T, SYS, "ซ้ำวัน", "TENANT"); const due = at(d0 + 30); await P.kanbanCard.createMany({ data: Array.from({ length: 105 }, (_, i) => ({ tenantId: T, systemId: SYS, boardId: same9.id, columnId: same9.todo, title: `ซ้ำ ${i}`, position: `e${String(i).padStart(4, "0")}V`, dueAt: i === 104 ? at(d0) : due, createdAt: new Date(Date.now() - 1e6 + (i % 7)) })) });
    const p1 = await S(`boardId=${same9.id}&sort=due&take=100`); const p2 = await S(`boardId=${same9.id}&sort=due&take=100&cursor=${encodeURIComponent(p1.top?.nextCursor ?? "")}`); chk("NK3D-8.8", "105 ใบกำหนดส่ง/เวลาสร้างซ้ำกัน: ใบใกล้กำหนดสุด (สร้างหลังสุด) มาใบแรก · สองหน้ารวมกันครบ 105 ไม่ซ้ำ", p1.data?.[0]?.title === "ซ้ำ 104" && p1.top?.truncated === true && new Set([...ids(p1), ...ids(p2)]).size === 105 && ids(p2).length === 5, [p1.data?.[0]?.title, ids(p2).length]);
    const tl = await tool("vw", "kanban_search_cards", { boardId: Q.id, sort: "due", due: "this_week" }); chk("NK3D-8.9", "ทางเครื่องมือใช้ตัวเลือกใหม่ได้", tl.mode === "read" && tl.result.data.length > 0 && tl.result.truncated === false, tl);
  });

  // ═══ 9 ข้อค้างจากผู้ตรวจ ═══
  await section("9", "N1 N2 N4", async () => {
    const op = KANBAN_OPS.find((o) => o.id === "my-tasks"); const Y = await mkBoard(T, SYS, `ห้อง ${HIDDEN}`, "PRIVATE"); await join(Y, "busy", "EDITOR"); await mkCard(Y, { people: [uid.busy], title: `งาน${HIDDEN}` }); const wt = await mkCard(M); await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, targetType: "CARD", targetId: wt, userId: uid.busy } });
    const byKey = await tool(null, "kanban_my_tasks", { userId: uid.busy }); const [rr, ra] = [await rest(kRead, "GET", `/my-tasks?userId=${uid.busy}`), await rest(kAdmin, "GET", `/my-tasks?userId=${uid.busy}`)];
    chk("NK3D-9.1", "N1: คีย์ถามงานคนอื่นผ่านเครื่องมือ = ปฏิเสธเหมือน REST ไม่มีชื่องาน/บอร์ดลับหลุด · คีย์ผู้ดูแลทาง REST ยังได้ครบ", rr.status === 403 && byKey.mode === "error" && !JSON.stringify(byKey).includes(HIDDEN) && ok(ra) && ra.text.includes(HIDDEN) && ra.data.watching.some((x: Any) => x.id === wt), [byKey, why(rr), why(ra)]);
    const asst = (o: Any) => ({ kind: "assistant", module: "kanban", tenantId: T, systemId: SYS, keyName: "x", scopes: ["kanban.board.read"], membership: { role: "STAFF", unitAccess: [], permissions: {} }, can: () => true, ...o }); const run = async (actor: Any, input: Any) => { try { return { s: 200, d: (await runOpAsActor(op, actor, { input, params: {}, requestId: TAG })).data as Any }; } catch (e) { return { s: mapError(e).status, d: null as Any }; } };
    const [a1, a2, a3, a4] = [await run(asst({ userId: uid.busy }), {}), await run(asst({ userId: uid.vw }), { userId: uid.busy }), await run(asst({ userId: uid.owner, scopes: expandBundles(["kanban-admin"]) }), { userId: uid.busy }), await run(asst({}), {})];
    chk("NK3D-9.2", "N1: ถ้าฐานส่งผู้ออกคีย์/ระดับคีย์มากับผู้เรียก ได้กฎเดียวกับ REST (ของตัวเอง 200 · คนอื่น 403 · คีย์ผู้ดูแล 200 · ไม่รู้ใคร 403)", a1.s === 200 && a2.s === 403 && a3.s === 200 && a3.d.watching.some((x: Any) => x.id === wt) && a4.s === 403, [a1.s, a2.s, a3.s, a4.s]);
    const pv = await tool("vw", "kanban_my_tasks", { userId: uid.busy }); chk("NK3D-9.3", "N1: คนผ่านผู้ช่วยถามงานเพื่อนไม่ได้ (กติกาของฐาน B2-R1 · เดิมได้เฉพาะบอร์ดที่ตัวเองเห็น)", pv.mode === "error" && !JSON.stringify(pv).includes(HIDDEN), pv.mode);
    // N2
    const asg = async (n: string, cardId: string) => ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid[n], title: "ได้รับมอบหมายงาน" }, orderBy: { createdAt: "desc" } })) as Any[]).filter((x) => x.body.includes(cardId)); const src = await mkCard(X); const mir = await mirrorOf(src, M);
    await app("ed", "PATCH", `/cards/${mir}/assignees`, { add: [uid.vw] }); await prop("ed", "cards.assignees.set", { id: mir }, { userIds: [uid.vw, uid.mgr] }); await setCardAssignees(web("ed"), mir, [uid.vw, uid.mgr, uid.busy2]);
    const all = ((await P.appNotification.findMany({ where: { tenantId: T, recipientUserId: { in: [uid.vw, uid.mgr, uid.busy2] }, title: "ได้รับมอบหมายงาน" } })) as Any[]); const mine = [await asg("vw", mir), await asg("mgr", mir), await asg("busy2", mir)];
    chk("NK3D-9.4", "N2: มอบหมายผ่านใบสะท้อน (แอป · ข้อเสนอ · ปุ่มเว็บ): ลิงก์และชื่อบอร์ด = ใบที่ผู้มอบหมายเปิดอยู่ ไม่มีชื่อ/รหัสบอร์ดลับ", mine.every((x) => x.length === 1 && x[0].body.includes(`/b/${M.id}?card=${mir}`) && x[0].body.includes(`หลัก ${rand}`)) && all.every((x) => !x.body.includes(HIDDEN) && !x.body.includes(X.id) && !x.body.includes(src)), all.map((x) => x.body));
    await app("owner", "PATCH", `/cards/${mir}/assignees`, { add: [uid.adm] }); await join(X, "busy", "EDITOR"); const src2 = await mkCard(X); const PV = await mkBoard(T, SYS, "ปลายส่วนตัว", "PRIVATE"); await join(PV, "ed", "EDITOR"); const m2 = await mirrorOf(src2, PV); await app("ed", "PATCH", `/cards/${m2}/assignees`, { add: [uid.busy] }); const bz = await asg("busy", src2);
    chk("NK3D-9.5", "N2: คนที่เห็นแต่ต้นฉบับได้ลิงก์ต้นฉบับ (เปิดได้จริง) · การ์ดปกติเหมือนเดิม", bz.length === 1 && bz[0].body.includes(`/b/${X.id}?card=${src2}`), bz); const pl = await mkCard(M); await app("ed", "PATCH", `/cards/${pl}/assignees`, { add: [uid.vw] }); const pn = await asg("vw", pl);
    chk("NK3D-9.6", "การ์ดธรรมดา: แจ้งเตือนเดิมทุกอย่าง · เหตุการณ์มอบหมายยังชี้ต้นฉบับ (กฎ/เว็บฮุคของร้าน)", pn.length === 1 && pn[0].body.includes(`/b/${M.id}?card=${pl}`) && (await events("kanban.card.assigned", src)).length > 0 && (await events("kanban.card.assigned", mir)).length === 0, pn);
    // N4
    const N = await mkBoard(T, SYS, "เสร็จล้วน", "TENANT"); await join(N, "ed", "EDITOR"); const dn = await mkCard(N, { columnId: N.done, completedAt: new Date() }); await P.kanbanColumn.updateMany({ where: { boardId: N.id, isDoneColumn: false }, data: { status: "ARCHIVED" } }); const k = `${TAG}-n4`; const r1 = await app("ed", "POST", `/cards/${dn}/reopen`, {}, k); await P.kanbanColumn.update({ where: { id: N.todo }, data: { status: "ACTIVE" } }); const r2 = await app("ed", "POST", `/cards/${dn}/reopen`, {}, k);
    chk("NK3D-9.7", "N4: เปิดงานใหม่ไม่ได้เพราะไม่มีคอลัมน์ (409) · เพิ่มคอลัมน์แล้วส่งรหัสเดิม = ได้", r1.status === 409 && ok(r2) && r2.data.columnId === N.todo, [why(r1), why(r2)]);
  });

  // ═══ 12 K3e: ผลผู้ตรวจความปลอดภัย (K3d-review.md) ═══
  await section("12", "K3e: ลบข้อมูลส่วนบุคคล · ชื่อการ์ดลับ · ซ่อนงาน · ย้อนกลับ · คนที่เปิดไม่ได้", async () => {
    const L = (await import("@/lib/modules/kanban/links" as string)) as Any; const { suggestRules } = (await import("@/lib/modules/kanban/automation-suggest" as string)) as Any; const rem = (await import("@/lib/modules/kanban/reminders" as string)) as Any;
    // S1
    const nm = `สมหญิง${rand}`; const p = await mkCard(M, { title: `โทรกลับ ${nm}` }); const contact = `${TAG}-contact`; await P.kanbanCardLink.create({ data: { tenantId: T, systemId: SYS, cardId: p, linkType: "CRM_CONTACT", linkId: contact } });
    await app("ed", "PATCH", `/cards/${p}`, { title: `โทรกลับ ${nm} ด่วน` }); const m1 = await mv(go("ed"), p, { boardId: D.id }); const m2 = await mv(go("ed"), p, { boardId: M.id }); const m3 = await mv(go("ed"), p, { boardId: D.id });
    await prisma.$transaction((tx: Any) => L.maskCardsLinkedInTx(tx, T, "CRM_CONTACT", [contact], (x: string) => x.split(nm).join("[ลบแล้ว]"))); const left = ((await P.kanbanActivity.findMany({ where: { tenantId: T } })) as Any[]).filter((x) => JSON.stringify(x.data).includes(nm)); const [am, ad] = [await app("vw", "GET", `/boards/${M.id}/activity?take=100`), await app("vw", "GET", `/boards/${D.id}/activity?take=100`)];
    chk("NK3D-12.1", "S1: ย้ายหลายรอบ → ลบข้อมูลส่วนบุคคล → ชื่อไม่เหลือในประวัติสักแถวของร้าน และไม่ออกทางสองบอร์ด", [m1, m2, m3].every(ok) && (await cardRow(p)).title.includes("[ลบแล้ว]") && left.length === 0 && ok(am) && ok(ad) && !am.text.includes(nm) && !ad.text.includes(nm), left.map((x) => [x.boardId === M.id, x.cardId, x.data]));
    // C1
    const S = await mkBoard(T, SYS, `ชั้น ${HIDDEN}`, "PRIVATE"); await join(S, "ed", "EDITOR"); const rule = await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: M.id, name: "กฎ", event: "kanban.card.moved", actionType: "NOTIFY", enabled: false } });
    const c = await mkCard(M); const stay = await mkCard(M, { title: `อยู่ ${rand}` }); await P.automationRun.createMany({ data: [c, stay].map((cardId) => ({ tenantId: T, ruleId: rule.id, status: "OK", boardId: M.id, cardId })) }); await mv(go("ed"), c, { boardId: S.id }); await app("ed", "PATCH", `/cards/${c}`, { title: `ชื่อ${HIDDEN}` });
    const [ra, ro] = [await app("adm", "GET", `/boards/${M.id}/automation/runs`), await app("owner", "GET", `/boards/${M.id}/automation/runs`)]; const t = (r: Res, id: string) => r.data?.items?.find((x: Any) => x.cardId === id)?.cardTitle;
    chk("NK3D-12.2", "C1: บันทึกการทำงานของกฎ ไม่มีชื่อการ์ดที่ย้ายไปบอร์ดที่มองไม่เห็น · ใบที่ยังอยู่และคนที่เห็นได้ชื่อปกติ", ok(ra) && t(ra, c) === null && t(ra, stay) === `อยู่ ${rand}` && !ra.text.includes(HIDDEN) && t(ro, c) === `ชื่อ${HIDDEN}`, [why(ra), ra.data?.items?.map((x: Any) => x.cardTitle)]);
    const par = await mkCard(M, { title: `แม่ ${rand}` }); const ch = await mkCard(M, { recurrenceParentId: par, recurrenceKey: `${TAG}.1` }); const g0 = await app("vw", "GET", `/cards/${ch}`); await mv(go("ed"), par, { boardId: S.id }); await app("ed", "PATCH", `/cards/${par}`, { title: `แม่${HIDDEN}` }); const [g1, g2] = [await app("vw", "GET", `/cards/${ch}`), await app("owner", "GET", `/cards/${ch}`)];
    chk("NK3D-12.3", "C1: ชื่อการ์ดแม่ของงานประจำ: เห็นบอร์ดของแม่ = ชื่อ · ไม่เห็น = ไม่มีค่า", g0.data?.recurrenceParentTitle === `แม่ ${rand}` && ok(g1) && g1.data.recurrenceParentTitle === null && !g1.text.includes(HIDDEN) && g2.data?.recurrenceParentTitle === `แม่${HIDDEN}`, [g0.data?.recurrenceParentTitle, g1.data?.recurrenceParentTitle]);
    const G = await mkBoard(T, SYS, "ข้อเสนอ", "TENANT"); await join(G, "adm", "ADMIN"); await join(G, "ed", "EDITOR"); const many = await Promise.all(Array.from({ length: 12 }, () => mkCard(G))); await P.kanbanActivity.createMany({ data: many.map((cardId, i) => ({ tenantId: T, boardId: G.id, cardId, actorUserId: uid.ed, type: "CARD_MOVED", data: { fromColumnId: G.todo, toColumnId: G.doing }, createdAt: new Date(Date.now() - 3_600_000 + i * 1000) })) });
    await P.kanbanCard.updateMany({ where: { id: { in: many } }, data: { boardId: S.id, columnId: S.todo, title: `ชื่อ${HIDDEN}`, cardNo: null } }); const sg = await suggestRules(web("adm"), { userId: uid.adm, role: "STAFF", unitAccess: [], permissions: who.adm!.permissions }, G.id, { polish: false }).catch((e: Any) => String(e)); const list = Array.isArray(sg) ? sg : (sg?.suggestions ?? sg?.items ?? []);
    chk("NK3D-12.4", "C1: ตัวอย่างในข้อเสนอกฎ ไม่มีชื่อการ์ดที่ย้ายไปบอร์ดที่มองไม่เห็น", list.length > 0 && !JSON.stringify(sg).includes(HIDDEN), cut(sg));
    // C2
    const h = await mkCard(M); const nb = await app("mvNoDel", "POST", "/boards", { name: `ซ่อน ${rand}` }); const arch = await app("mvNoDel", "DELETE", `/cards/${h}`, { confirm: true, reason: "ทดสอบ K3e" }); const hide = await mv(go("mvNoDel"), h, { boardId: nb.data?.id }); const s0 = await cardRow(h);
    chk("NK3D-12.5", "C2: คนที่เก็บการ์ดไม่ได้ ย้ายเข้าบอร์ดส่วนตัวของตัวเองไม่ได้ (403) การ์ดอยู่ที่เดิม · ปุ่ม = เท็จ", arch.status === 403 && ok(nb) && hide.status === 403 && s0.boardId === M.id && (await app("mvNoDel", "GET", `/cards/${h}/detail`)).data?.viewerCan?.moveToBoard === false, [why(arch), why(hide)]);
    const cu = await mkCard(M); const ru = await mv(go("mvNoLabel"), cu, { boardId: D.id }); await P.membership.updateMany({ where: { userId: uid.mvNoLabel }, data: { permissions: perms("kanban.board.read", "kanban.card.move", "kanban.card.create") } }); const uu = await app("mvNoLabel", "POST", "/undo", { token: ru.data?.undoToken }); await P.membership.updateMany({ where: { userId: uid.mvNoLabel }, data: { permissions: who.mvNoLabel!.permissions } }); const uu2 = await app("mvNoLabel", "POST", "/undo", { token: ru.data?.undoToken });
    chk("NK3D-12.6", "C2/m4: ถูกถอนสิทธิ์ระหว่าง 5 นาที = ย้อนไม่ได้ (403) token ยังไม่ถูกใช้ · ได้สิทธิ์คืนแล้วย้อนได้", ok(ru) && uu.status === 403 && ok(uu2) && (await cardRow(cu)).boardId === M.id, [why(ru), why(uu), why(uu2)]);
    // C3
    const z = await mkCard(M); const z1 = await mv(go("ed"), z, { boardId: D.id }); const z2 = await mv(go("ed"), z, { boardId: S.id }); await app("ed", "POST", `/cards/${z}/comments`, { body: `ความ${HIDDEN}` }); const zu = await app("ed", "POST", "/undo", { token: z1.data?.undoToken });
    chk("NK3D-12.7", "C3: ถูกย้ายต่อไปบอร์ดที่สามแล้ว token แรกใช้ไม่ได้ (409) การ์ดอยู่ที่เดิม ไม่มีเนื้อหาลับกลับมาบอร์ดเดิม", ok(z1) && ok(z2) && zu.status === 409 && (await cardRow(z)).boardId === S.id && (await app("vw", "GET", `/cards/${z}/detail`)).status === 404, why(zu));
    const y = await mkCard(M); const y1 = await mv(go("ed"), y, { boardId: D.id }); await app("ed", "POST", `/cards/${y}/move`, { toColumnId: D.doing }); const yu = await app("ed", "POST", "/undo", { token: y1.data?.undoToken }); const x = await mkCard(M); const x1 = await mv(go("ed"), x, { boardId: D.id }); await P.kanbanCard.update({ where: { id: x }, data: { status: "ARCHIVED" } }); const xu = await app("ed", "POST", "/undo", { token: x1.data?.undoToken });
    chk("NK3D-12.8", "C3: คนย้ายคอลัมน์ต่อ หรือเก็บเข้าคลังแล้ว = ย้อนไม่ได้ (409) ไม่มีอะไรเปลี่ยน", yu.status === 409 && (await cardRow(y)).columnId === D.doing && xu.status === 409 && (await cardRow(x)).boardId === D.id, [why(yu), why(xu)]);
    // ผู้รับผิดชอบที่มองไม่เห็นบอร์ดใหม่ + ใบสะท้อน
    const day = 86_400_000; await join(S, "busy", "VIEWER"); const a = await mkCard(M, { people: [uid.busy, uid.vw, uid.noname], title: `มอบ ${rand}`, dueAt: new Date(Date.now() - 2 * day) }); await mirrorOf(a, U); const am1 = await mv(go("ed"), a, { boardId: S.id });
    chk("NK3D-12.9", "ผลตอบบอกผู้รับผิดชอบที่มองไม่เห็นบอร์ดใหม่ (ไม่ถอดออก ไม่มีอีเมล) และจำนวนใบสะท้อนที่ยังใช้งาน", ok(am1) && same(am1.data.unseenAssignees?.map((q: Any) => q.userId).sort(), [uid.vw, uid.noname].sort()) && am1.data.unseenAssignees.find((q: Any) => q.userId === uid.vw)?.name === `คน vw ${rand}` && !am1.text.includes("qc.invalid") && same(await people(a), [uid.busy, uid.vw, uid.noname]) && am1.data.activeMirrors === 1, am1.data);
    const e0 = await mv(go("ed"), await mkCard(M, { people: [uid.vw] }), { boardId: D.id }); chk("NK3D-12.10", "ทุกคนเห็นบอร์ดใหม่ ไม่มีใบสะท้อน = ว่าง / 0", ok(e0) && same(e0.data.unseenAssignees, []) && e0.data.activeMirrors === 0, e0.data);
    // เตือนกำหนดส่ง — เรียกตัวกวาดเฉพาะการ์ดของชุดนี้ (ตัวจริงกวาดทุกร้านในฐานร่วม)
    const near = await mkCard(M, { people: [uid.busy, uid.vw], title: `ใกล้ ${rand}`, dueAt: new Date(Date.now() + 3_600_000), reminderMinutesBefore: 120 }); await mv(go("ed"), near, { boardId: S.id }); const plain = await mkCard(S, { people: [uid.vw], title: `ไม่เคยย้าย ${rand}`, dueAt: new Date(Date.now() - 2 * day) });
    const opt = { cardIds: [a, near, plain] }; if ([rem.sweepOverdue, rem.sweepDueSoonReminders].every((q: Any) => String(q).includes("cardIds"))) { /* 🔴 โค้ดที่ไม่รู้จัก cardIds จะกวาดทุกร้านในฐานร่วม — ห้ามเรียก */ await rem.sweepOverdue(new Date(), opt); await rem.sweepDueSoonReminders(new Date(), opt); }
    const got = async (n: string, id: string) => ((await notes(n, id)) as Any[]).filter((q) => q.title === "เลยกำหนดส่งแล้ว" || q.title === "ใกล้ถึงกำหนดส่ง").length;
    chk("NK3D-12.11", "เตือนกำหนดส่งของการ์ดที่ย้ายมา: คนที่เปิดได้ได้ คนที่เปิดไม่ได้ไม่ได้ลิงก์ตาย · การ์ดที่ไม่เคยย้าย (มอบในบอร์ดลับตรง ๆ) ก็ไม่ได้ (K3k · เดิมได้)", same([await got("busy", a), await got("vw", a), await got("busy", near), await got("vw", near), await got("vw", plain)], [1, 0, 1, 0, 0]), [await got("busy", a), await got("vw", a), await got("busy", near), await got("vw", near), await got("vw", plain)]);
    // m5 m6 + สาขา
    const fld = (await P.kanbanCustomField.create({ data: { tenantId: T, boardId: S.id, name: `ช่อง${HIDDEN}`, type: "TEXT", options: {} } })).id; const f = await mkCard(S); await app("ed", "PUT", `/cards/${f}/fields/${fld}`, { value: "1" }); await app("ed", "PATCH", `/cards/${f}`, { title: `ชื่อปกติ ${rand}` }); await mv(go("ed"), f, { boardId: M.id }); const fa = await app("vw", "GET", `/cards/${f}/activity?take=50`);
    chk("NK3D-12.12", "m5: ประวัติไม่บอกชื่อช่องข้อมูลของบอร์ดที่มองไม่เห็น · ชื่อช่องมาตรฐานยังอยู่", ok(fa) && !fa.text.includes(HIDDEN) && fa.data.items.some((q: Any) => q.data?.fields?.includes("title")), fa.data?.items?.map((q: Any) => q.data?.fields));
    const hc = await mkCard(X, { status: "ARCHIVED" }); const two = async (path: (i: string) => string, id: string) => { const [q, w] = [await app("adm", "POST", path(id)), await app("adm", "POST", path(NONE))]; return q.status === 404 && w.status === 404 && q.msg === w.msg ? null : [why(q), why(w)]; };
    const df = [await two((i) => `/cards/${i}/restore`, hc), await two((i) => `/columns/${i}/restore`, X.todo)].filter(Boolean); chk("NK3D-12.13", "m6: กู้การ์ด/คอลัมน์ของบอร์ดลับ กับ ไม่มีจริง = คำตอบเดียวกัน", df.length === 0, df);
    const ou = await P.businessUnit.create({ data: { tenantId: TB, name: `สาขานอก ${rand}`, type: "SHOP", slug: `${TAG}-u9` } }); const n0 = await P.kanbanBoard.count({ where: { tenantId: T } }); const b1 = await app("owner", "POST", "/boards", { name: "x", unitId: ou.id }); const b2 = await rest(kAdmin, "PATCH", `/boards/${G.id}`, { name: "ไม่ควรเปลี่ยน", unitId: NONE }); const b3 = await rest(kAdmin, "PATCH", `/boards/${G.id}`, { unitId: null });
    chk("NK3D-12.14", "สาขาของร้านอื่น/ไม่มีจริง = 422 ไม่สร้างไม่แก้ · null ยังได้", b1.status === 422 && b2.status === 422 && ok(b3) && (await P.kanbanBoard.count({ where: { tenantId: T } })) === n0 && (await P.kanbanBoard.findUnique({ where: { id: G.id } })).name === `ข้อเสนอ ${rand}`, [why(b1), why(b2), why(b3)], "MAJOR");
  });

  // ═══ 11 (เพิ่มจากผู้ตรวจจอแอป) กู้พร้อมกัน · คอลัมน์เสร็จของบอร์ดเปล่า ═══
  await section("11", "กู้จากคลังพร้อมกัน · ธงคอลัมน์เสร็จ", async () => {
    const R = await mkBoard(T, SYS, "กู้พร้อมกัน", "TENANT"); await join(R, "adm", "ADMIN"); const cards = await Promise.all(Array.from({ length: 10 }, () => mkCard(R, { status: "ARCHIVED" }))); await mkCard(R);
    const cols = [] as string[]; for (let i = 0; i < 6; i++) cols.push((await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: R.id, name: `คลัง ${i}`, position: "a5", status: "ARCHIVED" } })).id);
    const rs = await Promise.all(cards.map((id) => app("adm", "POST", `/cards/${id}/restore`))); const pos = ((await P.kanbanCard.findMany({ where: { boardId: R.id, status: "ACTIVE" }, orderBy: { position: "asc" } })) as Any[]).map((x) => x.position as string);
    chk("NK3D-11.1", "กู้การ์ด 10 ใบพร้อมกัน: สำเร็จครบ ตำแหน่งไม่ซ้ำ", rs.every(ok) && pos.length === 11 && new Set(pos).size === 11, [rs.map((x) => x.status), pos]);
    const rows = ((await P.kanbanCard.findMany({ where: { boardId: R.id, status: "ACTIVE" }, orderBy: { position: "asc" } })) as Any[]).map((x) => x.id as string); const dup = await app("adm", "POST", `/cards/${rows[3]}/duplicate`); const mvd = await app("adm", "POST", `/cards/${rows[0]}/move`, { toColumnId: R.todo, beforeCardId: rows[6] });
    chk("NK3D-11.2", "ทำสำเนาและแทรกระหว่างใบที่เพิ่งกู้ได้ปกติ", ok(dup) && ok(mvd), [why(dup), why(mvd)]);
    const rc = await Promise.all(cols.map((id) => app("adm", "POST", `/columns/${id}/restore`))); const cp = ((await P.kanbanColumn.findMany({ where: { boardId: R.id, status: "ACTIVE" } })) as Any[]).map((x) => x.position as string);
    chk("NK3D-11.3", "กู้คอลัมน์ 6 อันพร้อมกัน: ตำแหน่งไม่ซ้ำ", rc.every(ok) && cp.length === 9 && new Set(cp).size === 9, [rc.map(why), cp]);
    // กู้ซ้ำ (จ5): การ์ดที่ใช้งานอยู่แล้ว = สำเร็จ ไม่ขยับ ไม่มีประวัติเพิ่ม · รหัสใหม่ · ยิงซ้อน · คีย์ API · ข้อเสนอ
    const hist = (id: string) => P.kanbanActivity.count({ where: { cardId: id, type: "CARD_RESTORED" } }); const again = rows[1]!; const s0 = await cardRow(again); const h0 = await hist(again);
    const rr = [await app("adm", "POST", `/cards/${again}/restore`), await rest(kEdit, "POST", `/cards/${again}/restore`), await prop("adm", "cards.restore", { id: again }, {})]; const s1 = await cardRow(again);
    chk("NK3D-11.5", "กู้การ์ดที่ไม่ได้อยู่ในคลัง (แอป · คีย์ · ข้อเสนอ) = สำเร็จ การ์ดไม่ขยับ ไม่ถูกเขียน ไม่มีประวัติเพิ่ม", rr.every(ok) && rr.every((x) => x.data.position === s0.position && x.data.status === "ACTIVE") && same(s0, s1) && (await hist(again)) === h0, [rr.map(why), s0.position, s1.position, h0, await hist(again)]);
    const one = await mkCard(R, { status: "ARCHIVED" }); const race = await Promise.all(Array.from({ length: 4 }, () => app("adm", "POST", `/cards/${one}/restore`)));
    chk("NK3D-11.6", "กู้ใบเดียวกัน 4 คำขอพร้อมกัน: สำเร็จทั้งหมด ประวัติแถวเดียว ตำแหน่งเดียวกัน · ผู้ดูยังถูกปฏิเสธ", race.every(ok) && (await hist(one)) === 1 && new Set(race.map((x) => x.data.position)).size === 1 && (await app("vw", "POST", `/cards/${again}/restore`)).status === 403, [race.map(why), await hist(one)]);
    await Promise.all(Array.from({ length: 10 }, (_, i) => app("adm", "POST", `/boards/${R.id}/cards`, { columnId: R.doing, title: `พร้อมกัน ${i}` }))); const np = ((await P.kanbanCard.findMany({ where: { columnId: R.doing } })) as Any[]).map((x) => x.position); console.log(`  (วัดไว้รายงาน ไม่นับคะแนน) cards.create 10 ใบพร้อมกัน: ตำแหน่งไม่ซ้ำ ${new Set(np).size}/${np.length}`);
    const nb = await app("owner", "POST", "/boards", { name: `เปล่า ${rand}` }); const g0 = await app("owner", "GET", `/boards/${nb.data?.id}`); const last = g0.data?.columns?.at(-1); const card = await app("owner", "POST", `/boards/${nb.data?.id}/cards`, { columnId: g0.data?.columns?.[0]?.id, title: "ใบ" });
    const no = await app("owner", "POST", `/cards/${card.data?.id}/complete`); const flag = await app("owner", "PATCH", `/columns/${last?.id}`, { isDoneColumn: true }); const yes = await app("owner", "POST", `/cards/${card.data?.id}/complete`);
    chk("NK3D-11.4", "บอร์ดเปล่าไม่มีธงคอลัมน์เสร็จ (เท่าหน้าเดิม) ⇒ ทำเสร็จ = 409 · ตั้งด้วย columns.update isDoneColumn แล้วทำเสร็จได้", g0.data?.columns?.every((x: Any) => x.isDoneColumn === false) && no.status === 409 && ok(flag) && flag.data.isDoneColumn === true && ok(yes), [why(no), why(flag), why(yes)]);
  });

  // ═══ 10 ครบชุด ═══
  await section("10", "ทะเบียน · ประตูแอป · นิยามเครื่องมือ", async () => {
    const mods = Object.assign({}, ...(await Promise.all(["boards", "columns", "cards", "labels", "watch", "misc", "checklists"].map((f) => import(`@/lib/modules/kanban/api/ops/${f}` as string))))) as Any; const by = new Map(KANBAN_OPS.map((o) => [o.id as string, o]));
    const NEW: [string, string, string, string, string][] = [["cards.moveToBoard", "POST", "/cards/{id}/move-to-board", "kanban.card.move", "write"], ["units.list", "GET", "/units", "kanban.board.create", "read"]];
    chk("NK3D-10.1", "op ใหม่ 2 ตัวอยู่ในทะเบียน เส้น/สิทธิ์/ชนิดตามใบงาน ไม่ชนเส้นเดิม", NEW.every(([id, m, p, a, k]) => { const o = by.get(id); return o?.method === m && o.path === p && o.action === a && o.kind === k; }) && new Set(KANBAN_OPS.map((o) => `${o.method} ${o.path}`)).size === KANBAN_OPS.length, NEW.map(([id]) => [id, !!by.get(id)]));
    chk("NK3D-10.2", "ประตูแอป: เปิดพร้อมหลักฐาน ตารางไม่มีข้อผิดพลาด · boards.restore เปิดแล้ว (K3k)", NEW.every(([id]) => !!KANBAN_APP_ACCESS.open[id]) && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0 && !!KANBAN_APP_ACCESS.open["boards.restore"], appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS));
    const realCard = await mkCard(M); // ฐานปฏิเสธข้อเสนอที่ชี้การ์ดที่ไม่มีจริงตั้งแต่ตอนเสนอ (B2-R1)
    const TOOLS: [string, string, string, Any][] = [["labels.list", "LABELS_LIST_TOOL", "read", { boardId: M.id }], ["boards.assignees.list", "BOARD_ASSIGNEES_TOOL", "read", { boardId: M.id }], ["boards.star", "BOARD_STAR_TOOL", "propose", { boardId: M.id, starred: true }], ["boards.watch", "BOARD_WATCH_TOOL", "propose", { boardId: M.id }], ["boards.unwatch", "BOARD_UNWATCH_TOOL", "propose", { boardId: M.id }], ["boards.update", "BOARD_UPDATE_TOOL", "propose", { boardId: M.id, name: "x" }], ["boards.archive", "BOARD_ARCHIVE_TOOL", "propose", { boardId: M.id, reason: "ทดสอบ K3d" }], ["boards.archived", "BOARD_ARCHIVED_TOOL", "read", { boardId: M.id }], ["cards.restore", "CARD_RESTORE_TOOL", "propose", { cardId: realCard }],
      ["columns.create", "COLUMN_CREATE_TOOL", "propose", { boardId: M.id, name: "x" }], ["columns.update", "COLUMN_UPDATE_TOOL", "propose", { columnId: M.todo, name: "x" }], ["columns.move", "COLUMN_MOVE_TOOL", "propose", { columnId: M.todo }], ["columns.archive", "COLUMN_ARCHIVE_TOOL", "propose", { columnId: M.todo, reason: "ทดสอบ K3d" }], ["columns.restore", "COLUMN_RESTORE_TOOL", "propose", { columnId: M.todo }], ["cards.watch", "CARD_WATCH_TOOL", "propose", { cardId: realCard }], ["cards.unwatch", "CARD_UNWATCH_TOOL", "propose", { cardId: realCard }], ["cards.duplicate", "CARD_DUPLICATE_TOOL", "propose", { cardId: realCard }], ["templates.list", "TEMPLATES_LIST_TOOL", "read", {}], ["checklist-items.create", "CHECKLIST_ITEM_CREATE_TOOL", "propose", { checklistId: NONE, text: "x" }],
      ["cards.moveToBoard", "CARD_MOVE_TO_BOARD_TOOL", "propose", { cardId: realCard, boardId: D.id }], ["units.list", "UNITS_LIST_TOOL", "read", {}]];
    const listed = (n: string) => SKILLS.some((s: Any) => s.tools.includes(n)); const names = TOOLS.map(([, c]) => mods[c]?.name); const live = new Set(KANBAN_OPS.filter((o) => o.tool).map((o) => o.tool.name));
    chk("NK3D-10.3", "นิยามเครื่องมือครบ 21 (เดิม 19 + ใหม่ 2): ชื่อขึ้นต้น kanban_ ไม่ซ้ำ ไม่ชนตัวที่เปิดอยู่ มีคำแนะนำอังกฤษ · op กับสกิลเปิด/ปิดพร้อมกัน", TOOLS.length === 21 && names.every((n) => /^kanban_[a-z_]+$/.test(n ?? "")) && new Set(names).size === 21 && TOOLS.every(([id, c]) => /^[\x20-\x7e]{20,}$/.test(mods[c]?.hint ?? "") && !!by.get(id)?.tool === listed(mods[c].name) && (!!by.get(id)?.tool || !live.has(mods[c].name))), TOOLS.filter(([, c]) => !mods[c]).map(([id]) => id));
    const { readdirSync, readFileSync } = await import("node:fs"); const dir = "src/lib/modules/kanban/api/ops"; const src = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
    chk("NK3D-10.4", "เปิดด้วยบรรทัดเดียว: ทุกตัวมีบรรทัด `tool:` (คอมเมนต์หรือเปิดแล้ว) พอดีหนึ่งบรรทัด", TOOLS.every(([, c]) => src.split("\n").filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length === 1), TOOLS.filter(([, c]) => src.split("\n").filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length !== 1).map(([id]) => id));
    const bad: Any[] = []; const b0 = await P.kanbanBoard.findUnique({ where: { id: M.id } }); const n0 = await P.kanbanColumn.count({ where: { boardId: M.id } });
    for (const [id, c, mode, args] of TOOLS) { const o = by.get(id); if (!o || !mods[c]) { bad.push([id, "ไม่มี"]); continue; } const before = o.tool; o.tool = mods[c]; try { const t = await tool("ed", mods[c].name, args); const want = id === "units.list" ? ["read", "error"] : [mode]; if (!want.includes(t.mode)) bad.push([id, t]); } finally { if (before) o.tool = before; else delete o.tool; } }
    chk("NK3D-10.5", "ลองเปิดในหน่วยความจำ: ตัวอ่านได้ข้อมูล ตัวเขียนเป็นข้อเสนอ ไม่เขียนเอง", bad.length === 0 && same(b0, await P.kanbanBoard.findUnique({ where: { id: M.id } })) && (await P.kanbanColumn.count({ where: { boardId: M.id } })) === n0, bad);
  });
} catch (e) {
  chk("NK3D-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3d")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3D-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3d =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
