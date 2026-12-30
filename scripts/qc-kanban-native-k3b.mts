// QC — บอร์ดงาน ใบ K3b (โครงการ native + API/MCP): คำสั่งที่จอแอป 3 จอ (บอร์ด · การ์ด · หน้าแรก) และ AI ภายนอกขอ
// เกณฑ์: ledger/native-plan/kanban-briefs/K3b.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3b-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3b.mts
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
  try { await run(); } catch (e) { chk(`NK3B-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3b")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3b-${rand}`;
const HIDDEN = `ลับ${rand}`;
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
  const { KANBAN_APP_ACCESS } = (await import("@/lib/modules/kanban/api/app-access" as string)) as Any;
  const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond" as string)) as Any;
  const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { SKILLS } = (await import("@/lib/ai/skills" as string)) as { SKILLS: Any[] };
  const cardOps = (await import("@/lib/modules/kanban/api/ops/cards" as string)) as Any;
  const inboxOps = (await import("@/lib/modules/kanban/api/ops/inbox" as string)) as Any;
  const { listMentionTargets } = (await import("@/lib/modules/kanban/comments" as string)) as Any;
  const { getBoardView } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { descriptionToText } = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { toActor } = (await import("@/lib/modules/kanban/access" as string)) as Any;

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3B ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["ed", "EDITOR"], ["edR", "EDITOR"], ["edU", "EDITOR"], ["busy", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: M.id, userId: uid[n!], role })) });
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
  const kSys2 = await mkKey(expandBundles(["kanban-admin"]), T, SYS2);
  const kFar = await mkKey(expandBundles(["kanban-admin"]), TB, SYSB);

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text }; };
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
  const people = async (cardId: string) => ((await P.kanbanCardAssignee.findMany({ where: { cardId }, orderBy: { assignedAt: "asc" } })) as Any[]).map((r) => r.userId as string);
  const labelsOn = async (cardId: string) => ((await P.kanbanCardLabel.findMany({ where: { cardId } })) as Any[]).map((r) => r.labelId as string).sort();
  const cardRow = (id: string) => P.kanbanCard.findUnique({ where: { id } });
  const acts = (cardId: string, type: string) => P.kanbanActivity.count({ where: { cardId, type } });

  // ═══ 1 my-tasks ═══
  await section("1", "my-tasks", async () => {
    const now = Date.now();
    const doneIds = Array.from({ length: 305 }, (_, i) => `${TAG}d${i}`);
    await P.kanbanCard.createMany({ data: doneIds.map((id, i) => ({ id, tenantId: T, systemId: SYS, boardId: M.id, columnId: M.done, title: `เสร็จ ${i}`, position: `c${String(i).padStart(5, "0")}V`, assigneeUserId: uid.busy, dueAt: new Date(now - 9e8), completedAt: new Date(now) })) });
    const o1 = await mkCard(M, { people: [uid.busy] });
    const o2 = await mkCard(M, { people: [uid.ed, uid.busy], dueAt: new Date(now + 9e9) });
    const oV = await mkCard(U, { people: [uid.busy] }); // บอร์ดที่เป็นแค่ผู้ดู
    const oX = await mkCard(X, { people: [uid.busy], title: `ในบอร์ด ${HIDDEN}` });
    const r = await app("busy", "GET", "/my-tasks");
    const rows = Object.values(r.data?.groups ?? {}).flat() as Any[];
    chk("NK3B-1.1", "งานเสร็จสะสม 305 ใบ (กำหนดส่งเก่ากว่า) ไม่เบียดงานค้างออกจากรายการ", ok(r) && same(rows.map((x) => x.id).sort(), [o1, o2, oV].sort()), rows.map((x) => x.title));
    chk("NK3B-1.2", "นับ 'ปิดไปสัปดาห์นี้' ครบ 305 ไม่ถูกตัดที่ 300 · ไม่ถูกตัด = truncated false", r.data?.counts?.doneThisWeek === 305 && r.data?.truncated === false, [r.data?.counts, r.data?.truncated]);
    chk("NK3B-1.3", "การ์ดในบอร์ดลับที่มองไม่เห็นไม่อยู่ในคำตอบ", ok(r) && !r.text.includes(HIDDEN) && !r.text.includes(oX), r.text);
    const can = (res: Res) => Object.fromEntries((Object.values(res.data?.groups ?? {}).flat() as Any[]).map((x) => [x.id, x.viewerCan]));
    chk("NK3B-1.4", "ทุกแถวมี id การ์ด + viewerCan: บอร์ดที่แก้ได้ = จริง · บอร์ดที่เป็นผู้ดู = เท็จ", same(can(r), { [o1]: { complete: true, update: true }, [o2]: { complete: true, update: true }, [oV]: { complete: false, update: false } }), can(r));
    const [d1, dV] = [await app("busy", "POST", `/cards/${o1}/complete`), await app("busy", "POST", `/cards/${oV}/complete`)];
    chk("NK3B-1.5", "ตรงกับที่ติ๊กเสร็จจริง: ใบที่บอกว่าได้ 200 · ใบที่บอกว่าไม่ได้ 403", d1.status === 200 && dV.status === 403, [why(d1), why(dV)]);
    const cR = await mkCard(M, { people: [uid.edR] }); const rR = await app("edR", "GET", "/my-tasks");
    const cU = await mkCard(M, { people: [uid.edU] }); const rU = await app("edU", "GET", "/my-tasks");
    chk("NK3B-1.6", "ผู้แก้ไขบอร์ดที่ไม่มีสิทธิ์รายข้อ: ขาดทั้งคู่ = เท็จทั้งคู่ · มีแค่แก้การ์ด = แก้ได้ ติ๊กเสร็จไม่ได้", same(can(rR)[cR], { complete: false, update: false }) && same(can(rU)[cU], { complete: false, update: true }), [can(rR), can(rU)]);
    const [ke, kr] = [await rest(kAdmin, "GET", `/my-tasks?userId=${uid.busy}`), await rest(kRead, "GET", "/my-tasks")];
    chk("NK3B-1.7", "คีย์ผู้ดูแลดูแทนพนักงาน = สิทธิ์ของคีย์ (ได้) · คีย์อ่าน = เท็จทุกใบ", can(ke)[oV]?.complete === true && Object.keys(can(kr)).length > 0 && Object.values(can(kr)).every((v: Any) => v?.complete === false && v.update === false), [can(ke), can(kr)]);
    const [tp, tk] = [await tool("busy", "kanban_my_tasks", { userId: uid.busy }), await tool(null, "kanban_my_tasks", { userId: uid.busy })];
    const tc = (t: Any) => (Object.values(t.result?.groups ?? {}).flat() as Any[]).map((x) => x.viewerCan);
    chk("NK3B-1.8", "ทางเครื่องมือ: เชื่อมในนามคน = สิทธิ์จริงของคนนั้น · ผ่านคีย์ถามงานคนอื่น = ปฏิเสธเท่า REST (K3d N1)", tp.mode === "read" && tc(tp).some((v) => v?.complete === true) && tk.mode === "error", [tc(tp), tk]);
    await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, userId: uid.busy, targetType: "CARD", targetId: cR } });
    const w = (await app("busy", "GET", "/my-tasks")).data?.watching?.find((x: Any) => x.id === cR);
    chk("NK3B-1.9", "งานที่ติดตามก็มี id + viewerCan", same(w?.viewerCan, { complete: true, update: true }), w);
    await P.kanbanCard.createMany({ data: Array.from({ length: 302 }, (_, i) => ({ tenantId: T, systemId: SYS, boardId: M.id, columnId: M.todo, title: `ค้าง ${i}`, position: `d${String(i).padStart(5, "0")}V`, assigneeUserId: uid.busy2 })) });
    const many = await app("busy2", "GET", "/my-tasks");
    chk("NK3B-1.10", "งานค้างเกิน 300 ใบ: คืน 300 และบอกว่า truncated", (Object.values(many.data?.groups ?? {}).flat()).length === 300 && many.data?.truncated === true, [many.data?.counts, many.data?.truncated], "MAJOR");
  });

  // ═══ 2 อ่านการ์ด ═══
  const file = await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/attachment/x.png`, cdnUrl: "https://cdn.invalid/x.png", contentType: "image/png", bytes: 10 } });
  await section("2", "cards.detail / cards.get", async () => {
    const c = await mkCard(M, { people: [uid.ed, uid.noname], labels: [M.label], columnId: M.doing });
    const list = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: c, title: "ขั้นตอน", position: "a0" } });
    const item = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: list.id, text: "ข้อ 1", position: "a0" } });
    const com = await P.kanbanComment.create({ data: { tenantId: T, cardId: c, authorUserId: uid.noname, body: "สวัสดี", mentions: [] } });
    const att = await P.kanbanAttachment.create({ data: { tenantId: T, cardId: c, fileId: file.id, name: "รูป.png", contentType: "image/png", bytes: 10, uploadedById: uid.ed } });
    const r = await app("ed", "GET", `/cards/${c}/detail`); const d = r.data ?? {};
    chk("NK3B-2.1", "id ของขั้นตอน/ความเห็น · ไฟล์แนบ · คอลัมน์ของบอร์ดเรียงซ้ายไปขวา · ป้ายมี id/สี · ของเดิมยังอยู่ครบ",
      d.checklists?.[0]?.id === list.id && d.checklists[0].items[0]?.id === item.id && d.checklists[0].items[0].text === "ข้อ 1" && d.comments?.[0]?.id === com.id && d.comments[0].authorUserId === uid.noname && d.comments[0].byRule === false && d.commentCount === 1
      && d.attachments?.[0]?.id === att.id && d.attachments[0].url === "https://cdn.invalid/x.png" && same(d.columns, [{ id: M.todo, name: "รอทำ", isDoneColumn: false }, { id: M.doing, name: "กำลังทำ", isDoneColumn: false }, { id: M.done, name: "เสร็จ", isDoneColumn: true }])
      && same(d.labels, [{ id: M.label, name: "ด่วน", color: "RED" }]) && same(d.assignees?.map((x: Any) => x.userId), [uid.ed, uid.noname]) && d.column?.id === M.doing && d.isMirror === false, d);
    chk("NK3B-2.2", "ไม่มีอีเมลในคำตอบ (คนที่ยังไม่ตั้งชื่อ ทั้งผู้รับผิดชอบและผู้เขียนความเห็น)", ok(r) && !r.text.includes("qc.invalid"), d.assignees);

    // viewerCan ต้องตรงกับผลจริงของทุกคำสั่ง × ทุกผู้เรียก
    const calls: Record<string, [string, (id: string) => string, unknown?]> = {
      update: ["PATCH", (id) => `/cards/${id}`, { title: "ใหม่" }], move: ["POST", (id) => `/cards/${id}/move`, { toColumnId: M.doing }], complete: ["POST", (id) => `/cards/${id}/complete`],
      archive: ["DELETE", (id) => `/cards/${id}`, { confirm: true, reason: "ทดสอบ K3b" }], comment: ["POST", (id) => `/cards/${id}/comments`, { body: "ความเห็น" }],
      assign: ["PUT", (id) => `/cards/${id}/assignees`, { userIds: [uid.ed] }], label: ["PUT", (id) => `/cards/${id}/labels`, { labelIds: [M.label] }],
    };
    const callers: [string, string, (m: string, p: string, b?: unknown) => Promise<Res>][] = [
      ...["owner", "adm", "ed", "edR", "edU", "mgr", "vw"].map((n): [string, string, (m: string, p: string, b?: unknown) => Promise<Res>] => [`app ${n}`, n === "owner" || n === "adm" ? "ADMIN" : n === "vw" || n === "mgr" ? "VIEWER" : "EDITOR", (m, p, b) => app(n, m, p, b)]),
      ["คีย์อ่าน", "VIEWER", (m, p, b) => rest(kRead, m, p, b)], ["คีย์แก้", "EDITOR", (m, p, b) => rest(kEdit, m, p, b)],
    ];
    const bad: Any[] = []; let pairs = 0;
    for (const [name, role, go] of callers) {
      const g = [await go("GET", `/cards/${c}/detail`), await go("GET", `/cards/${c}`)];
      if (g[0]!.data?.role !== role || g[1]!.data?.role !== role || !same(g[0]!.data?.viewerCan, g[1]!.data?.viewerCan)) bad.push([name, "role", g[0]!.data?.role]);
      for (const [k, [m, p, b]] of Object.entries(calls)) {
        const real = await go(m, p(await mkCard(M)), b); pairs++;
        if (g[0]!.data?.viewerCan?.[k] !== ok(real) || (!ok(real) && real.status !== 403)) bad.push([name, k, g[0]!.data?.viewerCan?.[k], why(real)]);
      }
    }
    chk("NK3B-2.3", `viewerCan + role ตรงกับผลจริงของคำสั่ง ${pairs} คู่ (ผู้เรียก × คำสั่ง) · cards.get ให้ค่าเดียวกัน`, bad.length === 0, bad);
    const pbad: Any[] = [];
    for (const n of ["ed", "edU", "vw"]) {
      const t = await tool(n, "kanban_card_detail", { cardId: c }); const v = t.result?.viewerCan;
      for (const [k, op, input] of [["update", "cards.update", { title: "x" }], ["comment", "comments.create", { body: "x" }], ["label", "cards.labels.set", { labelIds: [M.label] }], ["archive", "cards.archive", { reason: "ทดสอบ K3b" }]] as const) { const real = await prop(n, op, { id: await mkCard(M) }, input); if (v?.[k] !== ok(real)) pbad.push([n, k, v?.[k], why(real)]); }
    }
    const tk = await tool(null, "kanban_card_detail", { cardId: c });
    chk("NK3B-2.4", "ทางเครื่องมือในนามคน = ผลจริงตอนคนนั้นกดยืนยัน · ผ่านคีย์ = ไม่มีค่า", pbad.length === 0 && tk.mode === "read" && tk.result.viewerCan == null && tk.result.role == null, [pbad, tk.result?.viewerCan]);
    const arch = await mkCard(M, { status: "ARCHIVED", archivedAt: new Date() }); const av = (await app("ed", "GET", `/cards/${arch}/detail`)).data?.viewerCan;
    chk("NK3B-2.5", "การ์ดในคลัง: ย้าย/ทำเสร็จ/เก็บ = เท็จ · เอากลับ = จริง · การ์ดปกติเอากลับ = เท็จ", av?.move === false && av.complete === false && av.archive === false && av.restore === true && d.viewerCan?.restore === false, [av, d.viewerCan]);

    // การ์ดสะท้อน: ต้นฉบับอยู่บอร์ดลับ
    const src = await mkCard(X, { people: [uid.adm], labels: [X.label], title: `ต้นฉบับ ${rand}` }); const mir = await mirrorOf(src, M, { title: `ต้นฉบับ ${rand}` });
    const m = await app("ed", "GET", `/cards/${mir}/detail`);
    chk("NK3B-2.6", "การ์ดสะท้อน: isMirror + คนและป้ายของต้นฉบับ · บอร์ด/คอลัมน์ = ใบที่เปิด", m.data?.isMirror === true && m.data.sourceArchived === false && same(m.data.assignees, [{ userId: uid.adm, name: `คน adm ${rand}` }]) && same(m.data.labels, [{ id: X.label, name: "ด่วน", color: "RED" }]) && m.data.board?.id === M.id && m.data.column?.id === M.todo && m.data.cardId === mir && m.data.viewerCan?.assign === true, m.data);
    chk("NK3B-2.7", "ไม่เผยบอร์ดต้นฉบับที่มองไม่เห็น (ชื่อ · id บอร์ด · id การ์ดต้นฉบับ · ป้ายอื่นของบอร์ดนั้น)", ok(m) && ![HIDDEN, X.id, src, X.label2, X.todo].some((s) => m.text.includes(s)), m.text);
    await P.kanbanCard.update({ where: { id: src }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    const ma = await app("ed", "GET", `/cards/${mir}/detail`); const mv = ma.data?.viewerCan; const real = [await app("ed", "PATCH", `/cards/${mir}`, { title: "x" }), await app("ed", "POST", `/cards/${mir}/comments`, { body: "x" }), await app("ed", "POST", `/cards/${mir}/move`, { toColumnId: M.doing })];
    chk("NK3B-2.8", "ต้นฉบับถูกเก็บ: แก้เนื้อหา/ความเห็น/คน/ป้าย = เท็จ · ย้ายที่นั่งยังได้ — ตรงกับผลจริง", ma.data?.sourceArchived === true && mv?.update === false && mv.comment === false && mv.assign === false && mv.label === false && mv.move === true && !ok(real[0]!) && !ok(real[1]!) && ok(real[2]!), [mv, real.map(why)]);

    const cx = await mkCard(X), cz = await mkCard(Z, {}, { tenantId: TB, systemId: SYSB }), cs = await mkCard(S2, {}, { tenantId: T, systemId: SYS2 });
    const none = await app("ed", "GET", `/cards/${NONE}/detail`); const outs: Res[] = []; for (const id of [cx, cz, cs]) outs.push(await app("ed", "GET", `/cards/${id}/detail`));
    const kn = await rest(kAdmin, "GET", `/cards/${NONE}/detail`); const kf = [await rest(kSys2, "GET", `/cards/${c}/detail`), await rest(kFar, "GET", `/cards/${c}/detail`)];
    chk("NK3B-2.9", "บอร์ดลับ/ร้านอื่น/อีกระบบ (คนและคีย์) → 404 เหมือนไม่มีจริง", none.status === 404 && outs.every((x) => x.status === 404) && kn.status === 404 && kf.every((x) => same(why(x), why(kn))), [why(none), ...outs.map(why), why(kn), ...kf.map(why)]);
  });

  // ═══ 3 เพิ่ม/เอาออกทีละรายการ ═══
  await section("3", "คน/ป้าย ทีละรายการ", async () => {
    const A = (c: string) => `/cards/${c}/assignees`; const L = (c: string) => `/cards/${c}/labels`;
    const c = await mkCard(M, { people: [uid.adm] });
    const a1 = await app("ed", "POST", A(c), { userId: uid.vw });
    chk("NK3B-3.1", "เพิ่มคน: คนเดิมอยู่ครบ · คนหลักไม่เปลี่ยน", ok(a1) && a1.data?.ok === true && a1.data.changed === true && same(a1.data.assigneeUserIds, [uid.adm, uid.vw]) && same(await people(c), [uid.adm, uid.vw]) && (await cardRow(c)).assigneeUserId === uid.adm, [why(a1), a1.data]);
    const notes = () => P.appNotification.count({ where: { tenantId: T, recipientUserId: uid.vw, body: { contains: c } } });
    const [n0, h0] = [await notes(), await acts(c, "CARD_ASSIGNED")]; const a2 = await app("ed", "POST", A(c), { userId: uid.vw });
    chk("NK3B-3.2", "เพิ่มซ้ำ = 200 changed false · ไม่มีประวัติ/แจ้งเตือนซ้ำ", a2.status === 200 && a2.data?.changed === false && (await acts(c, "CARD_ASSIGNED")) === h0 && h0 === 1 && (await notes()) === n0 && n0 === 1, [a2.data, h0, n0]);
    const [r1, r2] = [await app("ed", "DELETE", `${A(c)}/${uid.adm}`), await app("ed", "DELETE", `${A(c)}/${uid.adm}`)];
    chk("NK3B-3.3", "เอาคนออก: เหลือคนอื่น คนหลักเลื่อน · เอาออกซ้ำ/คนที่ไม่เคยอยู่ = 200 changed false", r1.data?.changed === true && same(r1.data.assigneeUserIds, [uid.vw]) && (await cardRow(c)).assigneeUserId === uid.vw && r2.status === 200 && r2.data?.changed === false && (await acts(c, "CARD_UNASSIGNED")) === 1, [r1.data, r2.data]);
    const race = await mkCard(M, { people: [uid.adm] }); const rr = await Promise.all([app("ed", "POST", A(race), { userId: uid.vw }), app("owner", "POST", A(race), { userId: uid.edU }), app("adm", "DELETE", `${A(race)}/${uid.adm}`), rest(kEdit, "POST", A(race), { userId: uid.busy })]);
    chk("NK3B-3.4", "สี่คนแก้พร้อมกัน ไม่มีใครทับใคร", rr.every(ok) && same((await people(race)).sort(), [uid.vw, uid.edU, uid.busy].sort()), [rr.map(why), await people(race)]);
    const bad = [await app("ed", "POST", A(c), { userId: uid.out }), await app("ed", "POST", A(c), { userId: NONE }), await app("ed", "POST", A(c), {}), await app("ed", "POST", A(c), { userId: uid.adm, x: 1 })];
    chk("NK3B-3.5", "คนนอกร้าน/ไม่มีจริง/ช่องผิด → 4xx ไม่เขียน", bad.every((x) => x.status === 422 || x.status === 400) && same(await people(c), [uid.vw]), bad.map(why));
    const gone = await mkCard(M, { people: [uid.left, uid.adm] }); await P.membership.deleteMany({ where: { tenantId: T, userId: uid.left } });
    const g = [await app("ed", "POST", A(gone), { userId: uid.vw }), await app("ed", "DELETE", `${A(gone)}/${uid.left}`)];
    chk("NK3B-3.6", "มีคนที่ออกจากร้านแล้วค้างอยู่บนการ์ด: ยังเพิ่มคนอื่นได้ และเอาคนนั้นออกได้", g.every(ok) && same(await people(gone), [uid.adm, uid.vw]), [g.map(why), await people(gone)]);
    const l1 = [await app("ed", "POST", L(c), { labelId: M.label }), await app("ed", "POST", L(c), { labelId: M.label2 }), await app("ed", "POST", L(c), { labelId: M.label2 })];
    const json = (await cardRow(c)).labels;
    const l2 = [await app("ed", "DELETE", `${L(c)}/${M.label}`), await app("ed", "DELETE", `${L(c)}/${M.label}`)];
    chk("NK3B-3.7", "ป้าย: ติดเพิ่มทีละใบไม่ทับใบเดิม · ซ้ำ = changed false · เอาออกเหลืออีกใบ · ชื่อป้ายบนการ์ดตรงกัน", same(l1.map((x) => x.data?.changed), [true, true, false]) && same(l1[1]!.data.labelIds.slice().sort(), [M.label, M.label2].sort()) && same(json, ["ด่วน", "รอของ"]) && same(l2.map((x) => x.data?.changed), [true, false]) && same(l2[0]!.data.labelIds, [M.label2]) && same(await labelsOn(c), [M.label2]) && same((await cardRow(c)).labels, ["รอของ"]) && (await acts(c, "CARD_LABELED")) === 2 && (await acts(c, "CARD_UNLABELED")) === 1, [l1.map(why), l1.map((x) => x.data), json, l2.map((x) => x.data)]);
    const lb = [await app("ed", "POST", L(c), { labelId: X.label }), await app("ed", "POST", L(c), { labelId: Z.label }), await app("ed", "POST", L(c), { labelId: NONE })];
    chk("NK3B-3.8", "ป้ายของบอร์ดอื่น/ร้านอื่น/ไม่มีจริง → 4xx ไม่เขียน", lb.every((x) => x.status >= 400 && x.status < 500) && same(await labelsOn(c), [M.label2]), lb.map(why));

    const src = await mkCard(X, { people: [uid.adm], labels: [X.label] }); const mir = await mirrorOf(src, M);
    const mm = [await app("ed", "POST", A(mir), { userId: uid.vw }), await app("ed", "DELETE", `${A(mir)}/${uid.vw}`), await app("ed", "POST", A(mir), { userId: uid.busy }), await app("ed", "DELETE", `${L(mir)}/${X.label2}`)];
    chk("NK3B-3.9", "การ์ดสะท้อน: เพิ่ม/เอาออกที่ต้นฉบับ คนและป้ายเดิมของต้นฉบับอยู่ครบ ใบสะท้อนไม่มีแถวของตัวเอง", mm.every(ok) && same(await people(src), [uid.adm, uid.busy]) && same(mm[0]!.data.assigneeUserIds, [uid.adm, uid.vw]) && same(await labelsOn(src), [X.label]) && (await people(mir)).length === 0 && (await labelsOn(mir)).length === 0, [mm.map(why), await people(src), await labelsOn(src)]);
    await P.kanbanCard.update({ where: { id: src }, data: { status: "ARCHIVED" } }); const da = await app("ed", "DELETE", `${A(mir)}/${uid.adm}`);
    chk("NK3B-3.10", "ต้นฉบับถูกเก็บ → ปฏิเสธ ไม่เขียน", da.status >= 400 && da.status < 500 && same(await people(src), [uid.adm, uid.busy]), why(da));

    const nn: Any[] = []; const cX = await mkCard(X, { people: [uid.adm], labels: [X.label] });
    const forms = (id: string, b: Board): [string, string, unknown?][] => [["POST", A(id), { userId: uid.busy }], ["DELETE", `${A(id)}/${uid.adm}`], ["POST", L(id), { labelId: b.label2 }], ["DELETE", `${L(id)}/${b.label}`]];
    const t = await mkCard(M, { people: [uid.adm], labels: [M.label] });
    for (const [m, p, b] of forms(t, M)) { for (const n of ["vw", "mgr", "edR"]) { const r = await app(n, m, p, b); if (r.status !== 403) nn.push([n, m, p, why(r)]); } const r = await rest(kRead, m, p, b); if (r.status !== 403) nn.push(["kRead", m, p, why(r)]); for (const k of [kSys2, kFar]) { const r2 = await rest(k, m, p, b); if (r2.status !== 404) nn.push(["ต่างระบบ/ร้าน", m, p, why(r2)]); } }
    for (const [m, p, b] of forms(cX, X)) { const r = await app("ed", m, p, b); const z = await app("ed", m, p.replace(cX, NONE), b); if (r.status !== 404 || !same(why(r), why(z))) nn.push(["บอร์ดลับ", m, p, why(r), why(z)]); }
    const eu = [await app("edU", "POST", L(t), { labelId: M.label2 }), await prop("edU", "cards.labels.add", { id: t }, { labelId: M.label2 }), await app("edU", "POST", A(t), { userId: uid.edU })];
    chk("NK3B-3.11", "ผู้ดู/ผู้จัดการที่เป็นผู้ดู/ไม่มีสิทธิ์/คีย์อ่าน 403 · ต่างระบบ-ต่างร้าน-บอร์ดลับ 404 เหมือนไม่มีจริง · ป้ายต้องมีสิทธิ์จัดการป้ายเท่าเว็บ (ทั้งแอปและข้อเสนอ)", nn.length === 0 && eu[0]!.status === 403 && eu[1]!.status === 403 && ok(eu[2]!) && same(await people(cX), [uid.adm]) && same(await labelsOn(t), [M.label]), [nn, eu.map(why)]);
    const ik = `${TAG}-same`; const c2 = await mkCard(M); const i1 = await rest(kEdit, "POST", A(c2), { userId: uid.adm }, ik); await rest(kEdit, "DELETE", `${A(c2)}/${uid.adm}`); const i2 = await rest(kEdit, "POST", A(c2), { userId: uid.adm }, ik);
    chk("NK3B-3.12", "ส่งซ้ำด้วยคีย์กันซ้ำเดิม = คำตอบเดิม ไม่ทำใหม่", ok(i1) && same(i1.data, i2.data) && (await people(c2)).length === 0, [i1.data, i2.data, await people(c2)]);
    const full = await mkCard(M); await P.kanbanCardAssignee.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ cardId: full, userId: `${TAG}g${i}`, tenantId: T })) }); const over = await app("ed", "POST", A(full), { userId: uid.adm });
    chk("NK3B-3.13", "ครบ 20 คน (เพดานเดียวกับ cards.assignees.set) → ปฏิเสธพร้อมเหตุผล", over.status >= 400 && over.status < 500 && /20/.test(over.msg ?? ""), why(over), "MAJOR");
    // .change = ทางหลัก (จอแอป + เครื่องมือ)
    const ch = await mkCard(M, { people: [uid.adm, uid.vw], labels: [M.label] });
    const c1 = await app("ed", "PATCH", A(ch), { add: [uid.busy, uid.vw], remove: [uid.adm, uid.edU] }); const c1b = await app("ed", "PATCH", A(ch), { add: [uid.busy, uid.vw], remove: [uid.adm] });
    const cr = await mkCard(M, { people: [uid.adm] }); const both = await Promise.all([app("ed", "PATCH", A(cr), { add: [uid.vw] }), app("owner", "PATCH", A(cr), { add: [uid.busy], remove: [uid.adm] })]);
    const cbad = [await app("ed", "PATCH", A(ch), { add: [uid.edU, uid.out], remove: [uid.busy] }), await app("ed", "PATCH", A(ch), {}), await app("ed", "PATCH", A(ch), { add: [], remove: [] }), await app("ed", "PATCH", A(ch), { add: [uid.vw], remove: [uid.vw] })];
    const swap = await app("ed", "PATCH", A(full), { add: [uid.adm], remove: [`${TAG}g0`] });
    chk("NK3B-3.16", "assignees.change: เพิ่ม+เอาออกในคำสั่งเดียว คืนชุดเต็ม คนหลักมาก่อน · ซ้ำ = changed false · พร้อมกันไม่ทับ · ผิดคนเดียว = ไม่เขียนทั้งคำสั่ง · ว่าง/ซ้อนสองฝั่ง 422 · ครบ 20 สลับคนได้",
      same(c1.data, { ok: true, cardId: ch, assigneeUserIds: [uid.vw, uid.busy], added: [uid.busy], removed: [uid.adm], changed: true }) && c1b.data?.changed === false && both.every(ok) && same((await people(cr)).sort(), [uid.vw, uid.busy].sort()) && cbad.every((x) => x.status === 422) && same((await people(ch)).sort(), [uid.vw, uid.busy].sort()) && ok(swap) && (await people(full)).length === 20, [c1.data, c1b.data, both.map(why), cbad.map(why), why(swap)]);
    const cl = [await app("ed", "PATCH", L(ch), { add: [M.label2], remove: [M.label] }), await app("ed", "PATCH", L(ch), { add: [M.label2] }), await app("ed", "PATCH", L(ch), { add: [M.label, X.label], remove: [M.label2] })];
    const cm = await mkCard(X, { people: [uid.adm], labels: [X.label] }); const cmi = await mirrorOf(cm, M); const cmr = [await app("ed", "PATCH", A(cmi), { add: [uid.busy] }), await app("ed", "PATCH", L(cmi), { remove: [X.label] })];
    const cno: Any[] = []; const cXc = await mkCard(X);
    for (const [p, b] of [[A, { add: [uid.busy] }], [L, { add: [M.label] }]] as [(c: string) => string, unknown][]) {
      for (const n of ["vw", "mgr", "edR"]) { const r = await app(n, "PATCH", p(ch), b); if (r.status !== 403) cno.push([n, why(r)]); }
      const [k, x0, x1, s2, z] = [await rest(kRead, "PATCH", p(ch), b), await app("ed", "PATCH", p(cXc), b), await app("ed", "PATCH", p(NONE), b), await rest(kSys2, "PATCH", p(ch), b), await rest(kFar, "PATCH", p(ch), b)];
      if (k.status !== 403 || x0.status !== 404 || !same(why(x0), why(x1)) || s2.status !== 404 || z.status !== 404 || !ok(await rest(kEdit, "PATCH", p(await mkCard(M)), b))) cno.push([k, x0, x1, s2, z].map(why));
    }
    if ((await app("edU", "PATCH", L(ch), { add: [M.label] })).status !== 403 || (await prop("edU", "cards.labels.change", { id: ch }, { add: [M.label] })).status !== 403) cno.push("edU label");
    chk("NK3B-3.17", "labels.change: ผลเดียวกัน · ป้ายบอร์ดอื่นปน = ไม่เขียนเลย · ใบสะท้อนแก้ที่ต้นฉบับ คนเดิมอยู่ครบ · สิทธิ์/บอร์ดลับ/ต่างระบบ/ต่างร้าน ถูกทั้งสองคำสั่ง",
      same(cl.map((x) => x.data?.changed), [true, false, undefined]) && cl[2]!.status === 422 && same(await labelsOn(ch), [M.label2]) && cmr.every(ok) && same(await people(cm), [uid.adm, uid.busy]) && (await labelsOn(cm)).length === 0 && cno.length === 0, [cl.map((x) => [why(x), x.data]), cmr.map(why), cno]);
    const lg = await mkCard(M, { assigneeUserId: uid.adm }); const g1 = await app("ed", "POST", A(lg), { userId: uid.vw });
    chk("NK3B-3.15", "การ์ดเก่าที่มีผู้รับผิดชอบแค่ในช่องเดิม: เพิ่มคนที่สองแล้วคนแรกไม่หาย", same(g1.data?.assigneeUserIds, [uid.adm, uid.vw]) && same((await people(lg)).sort(), [uid.adm, uid.vw].sort()) && (await cardRow(lg)).assigneeUserId === uid.adm, [why(g1), g1.data]);
    const st = await mkCard(M, { people: [uid.adm] }); const s1 = await rest(kEdit, "PUT", A(st), { userIds: [uid.vw, uid.adm] }); const s2 = await rest(kEdit, "PUT", L(st), { labelIds: [M.label2, M.label] });
    chk("NK3B-3.14", "ตั้งทั้งชุดแบบเดิมให้ผลเหมือนเดิม (ลำดับ · คนหลัก · added · ป้าย)", same(s1.data, { ok: true, cardId: st, assigneeUserIds: [uid.vw, uid.adm], added: [uid.vw] }) && (await cardRow(st)).assigneeUserId === uid.vw && ok(s2) && same(await labelsOn(st), [M.label, M.label2].sort()), [s1.data, s2.data]);
  });

  // ═══ 4 ยกเลิกทำเสร็จ ═══
  await section("4", "cards.reopen", async () => {
    const R = (c: string) => `/cards/${c}/reopen`;
    const c = await mkCard(M, { columnId: M.doing }); await app("ed", "POST", `/cards/${c}/complete`); await P.kanbanUndoToken.deleteMany({ where: { tenantId: T } });
    const r = await app("ed", "POST", R(c)); const row = await cardRow(c);
    chk("NK3B-4.1", "การ์ดที่เสร็จนานแล้ว (ไม่มีรหัสเลิกทำ) กลับคอลัมน์เดิมก่อนเสร็จ · เวลาเสร็จล้าง", ok(r) && same(r.data, { ok: true, cardId: c, columnId: M.doing, columnName: "กำลังทำ", completedAt: null, changed: true }) && row.columnId === M.doing && row.completedAt === null, [why(r), r.data]);
    const r2 = await app("ed", "POST", R(c));
    chk("NK3B-4.2", "ทำซ้ำกับการ์ดที่ไม่เสร็จ = 200 changed false ไม่ขยับ", r2.status === 200 && r2.data?.changed === false && r2.data.columnId === M.doing && (await cardRow(c)).position === row.position, r2.data);
    const born = await mkCard(M, { columnId: M.done, completedAt: new Date(Date.now() - 9e9) }); const rb = await rest(kEdit, "POST", R(born));
    chk("NK3B-4.3", "ไม่มีประวัติการย้าย → คอลัมน์แรกที่ไม่ใช่คอลัมน์เสร็จ", rb.data?.columnId === M.todo && (await cardRow(born)).completedAt === null, [why(rb), rb.data]);
    const old = await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: M.id, name: "เก่า", position: "a5" } }); const ca = await mkCard(M, { columnId: old.id }); await app("ed", "POST", `/cards/${ca}/complete`); await P.kanbanColumn.update({ where: { id: old.id }, data: { status: "ARCHIVED" } }); const ra = await app("ed", "POST", R(ca));
    chk("NK3B-4.4", "คอลัมน์เดิมถูกเก็บไปแล้ว → คอลัมน์แรกที่ใช้ได้", ra.data?.columnId === M.todo, [why(ra), ra.data]);
    const W = await mkBoard(T, SYS, "เต็ม", "TENANT"); const cw = await mkCard(W, { columnId: W.doing }); await app("owner", "POST", `/cards/${cw}/complete`); await mkCard(W, { columnId: W.doing }); await P.kanbanColumn.update({ where: { id: W.doing }, data: { wipLimit: 1 } }); const rw = await app("owner", "POST", R(cw));
    chk("NK3B-4.5", "คอลัมน์เดิมเต็ม → 409 การ์ดยังเสร็จอยู่", rw.status === 409 && (await cardRow(cw)).completedAt !== null, why(rw));
    const arch = await mkCard(M, { columnId: M.done, completedAt: new Date(), status: "ARCHIVED" }); const rx = await app("ed", "POST", R(arch));
    chk("NK3B-4.6", "การ์ดในคลัง → 409", rx.status === 409, why(rx), "MAJOR");
    const d = await mkCard(M, { columnId: M.done, completedAt: new Date() }); const dx = await mkCard(X, { columnId: X.done, completedAt: new Date() });
    const no = [await app("vw", "POST", R(d)), await app("edR", "POST", R(d)), await app("edU", "POST", R(d)), await rest(kRead, "POST", R(d))]; const nf = [await app("ed", "POST", R(dx)), await app("ed", "POST", R(NONE)), await rest(kSys2, "POST", R(d)), await rest(kFar, "POST", R(d))];
    chk("NK3B-4.7", "ผู้ดู/ไม่มีสิทธิ์ย้าย/คีย์อ่าน 403 · บอร์ดลับ (เหมือนไม่มีจริง) / ต่างระบบ / ต่างร้าน 404", no.every((x) => x.status === 403) && nf.every((x) => x.status === 404) && same(why(nf[0]!), why(nf[1]!)) && (await cardRow(d)).completedAt !== null, [...no, ...nf].map(why));
    const src = await mkCard(X, { columnId: X.done, completedAt: new Date() }); const mir = await mirrorOf(src, M, { columnId: M.done, completedAt: new Date() }); const rm = await app("ed", "POST", R(mir));
    chk("NK3B-4.8", "การ์ดสะท้อน: เปิดเฉพาะที่นั่งนี้ ต้นฉบับไม่เปลี่ยน (เท่า cards.complete)", ok(rm) && (await cardRow(mir)).completedAt === null && (await cardRow(src)).completedAt !== null, why(rm));
  });

  // ═══ 5 boards ═══
  await section("5", "boards.get / boards.list", async () => {
    const bad: Any[] = [];
    for (const [n, go] of [...["owner", "adm", "ed", "edR", "edU", "mgr", "vw"].map((x) => [x, (m: string, p: string, b?: unknown) => app(x, m, p, b)] as const), ["kRead", (m: string, p: string, b?: unknown) => rest(kRead, m, p, b)] as const, ["kEdit", (m: string, p: string, b?: unknown) => rest(kEdit, m, p, b)] as const]) {
      const v = (await go("GET", `/boards/${M.id}`)).data?.viewerCan; const li = (await go("GET", "/boards")).data?.find((x: Any) => x.id === M.id);
      const real = { moveCard: ok(await go("POST", `/cards/${await mkCard(M)}/move`, { toColumnId: M.doing })), createCard: ok(await go("POST", `/boards/${M.id}/cards`, { columnId: M.todo, title: "ลอง" })) };
      const two = v && { moveCard: v.moveCard, createCard: v.createCard }; /* ช่องที่เหลือ = NK3D-6.3 · NK3K-7.1 */ if (!same(two, real) || !same(Object.keys(li?.viewerCan ?? {}).sort(), ["archiveBoard", "createCard", "restoreBoard"]) || li.viewerCan.createCard !== real.createCard) bad.push([n, v, li?.viewerCan, real]);
    }
    chk("NK3B-5.1", "viewerCan ของ boards.get และ boards.list ตรงกับผลจริง (9 ผู้เรียก)", bad.length === 0, bad);
    const past = new Date(Date.now() - 9e7); await mkCard(U, { dueAt: past }); await mkCard(U, { dueAt: past, completedAt: new Date(), columnId: U.done }); await mirrorOf(await mkCard(M), U); await mkCard(U, { status: "ARCHIVED", dueAt: past });
    const li = await app("vw", "GET", "/boards"); const u = li.data?.find((x: Any) => x.id === U.id); const m = li.data?.find((x: Any) => x.id === M.id);
    const ov = await app("vw", "GET", "/overview?group=board&due=overdue&pageSize=1"); const openOf = new Map((ov.data?.boards ?? []).map((b: Any) => [b.id, b.count])); const lateOf = new Map((ov.data?.groups ?? []).map((g: Any) => [g.key, g.rowIds.length]));
    chk("NK3B-5.2", "ชื่อสาขา · จำนวนค้าง · เลยกำหนด ถูก (ไม่นับเสร็จ/ในคลัง/ใบสะท้อน) และเท่ากับ overview ทุกบอร์ด", u?.unitName === `สาขาป่าตอง ${rand}` && u.openCount === 2 && u.overdueCount === 1 && m?.unitName === null && li.data.every((b: Any) => b.openCount === openOf.get(b.id) && b.overdueCount === (lateOf.get(b.id) ?? 0)), [u, m?.openCount, openOf.get(M.id)]);
    chk("NK3B-5.3", "บอร์ดลับไม่อยู่ในรายการของคนนอก · ช่องเดิมยังอยู่", !li.text.includes(HIDDEN) && u?.unitId === unit.id && typeof u.cardCount === "number" && typeof u.starred === "boolean", u);
    const tk = [await tool(null, "kanban_get_board", { boardId: M.id }), await tool(null, "kanban_list_boards", {}), await tool("ed", "kanban_get_board", { boardId: M.id })];
    chk("NK3B-5.4", "ทางเครื่องมือ: ผ่านคีย์ = ไม่มีค่า · ในนามผู้แก้ = จริง", tk[0].result?.role !== undefined && tk[0].result.viewerCan == null && tk[1].result?.length > 0 && tk[1].result[0].viewerCan == null && tk[2].result?.viewerCan?.moveCard === true && tk[2].result.viewerCan.createCard === true, tk.map((t) => t.result?.viewerCan ?? t.result?.[0]?.viewerCan));
  });

  // ═══ 6 inbox.reopen ═══
  await section("6", "inbox.reopen", async () => {
    const R = (i: string) => `/inbox/${i}/reopen`;
    const it = (await app("ed", "POST", "/inbox", { title: `จด ${rand}` })).data; await app("ed", "POST", `/inbox/${it.id}/dismiss`);
    const r = await app("ed", "POST", R(it.id)); const back = (await app("ed", "GET", "/inbox")).data;
    chk("NK3B-6.1", "ทิ้งแล้วเปิดคืน กลับมาในกล่องเหมือนเดิม", ok(r) && r.data?.status === "OPEN" && r.data.itemId === it.id && same(r.data.item, it) && back.some((x: Any) => x.id === it.id), [why(r), r.data]);
    const r2 = await app("ed", "POST", R(it.id));
    chk("NK3B-6.2", "เปิดซ้ำ = 200 เหมือนเดิม · คีย์อ่านเปิดไม่ได้ (403 เท่า dismiss)", r2.status === 200 && r2.data?.status === "OPEN" && (await rest(kRead, "POST", R(it.id))).status === 403, r2.data);
    const mv = await app("ed", "POST", `/inbox/${it.id}/move`, { boardId: M.id, columnId: M.todo }); const rm = await app("ed", "POST", R(it.id));
    chk("NK3B-6.3", "รายการที่กลายเป็นการ์ดแล้ว → 409 ไม่เปิดซ้ำ", ok(mv) && rm.status === 409 && (await P.kanbanInboxItem.findUnique({ where: { id: it.id } })).status === "MOVED", why(rm));
    const it2 = (await app("ed", "POST", "/inbox", { title: "ของ ed" })).data; await app("ed", "POST", `/inbox/${it2.id}/dismiss`); const none = await app("owner", "POST", R(NONE));
    const oth = [await app("owner", "POST", R(it2.id)), await rest(kAdmin, "POST", R(it2.id))];
    chk("NK3B-6.4", "ของคนอื่น (แม้เจ้าของร้าน/คีย์ผู้ดูแล) → 404 เหมือนไม่มีจริง", none.status === 404 && oth.every((x) => same(why(x), why(none))) && (await rest(kSys2, "POST", R(it2.id))).status === 404 && (await rest(kFar, "POST", R(it2.id))).status === 404 && (await P.kanbanInboxItem.findUnique({ where: { id: it2.id } })).status === "DISMISSED", [why(none), ...oth.map(why)]);
    await P.kanbanInboxItem.createMany({ data: Array.from({ length: 200 }, (_, i) => ({ tenantId: T, systemId: SYS, ownerUserId: uid.ed, title: `เต็ม ${i}` })) }); const full = await app("ed", "POST", R(it2.id));
    chk("NK3B-6.5", "กล่องเต็ม → ปฏิเสธพร้อมเหตุผล (เพดานเดียวกับจดใหม่)", full.status >= 400 && full.status < 500 && /เต็ม/.test(full.msg ?? ""), why(full), "MAJOR");
  });

  // ═══ 7 รายละเอียดเป็นข้อความล้วน ═══
  await section("7", "descriptionFormat", async () => {
    const c = await mkCard(M); const set = (body: Any) => app("ed", "PATCH", `/cards/${c}`, body); const stored = async () => (await cardRow(c)).description as string | null;
    const text = `ใช้แท็ก <b>หนา</b> กับ <p>\nบรรทัดสอง 5 < 7 & "x"\n\n- ก\n- ข`;
    const r = await set({ description: text, descriptionFormat: "text" }); const s1 = await stored();
    const back = (await app("ed", "GET", `/cards/${c}/detail`)).data?.description;
    chk("NK3B-7.1", "ข้อความที่มี <b> <p> เก็บเป็นตัวอักษร · ขึ้นบรรทัด/รายการยังเป็นรูปแบบเหมือนพิมพ์บนเว็บ", ok(r) && !!s1?.includes("&lt;b&gt;หนา&lt;/b&gt;") && s1.includes("<br>") && s1.includes("<li>ก</li>") && !s1.includes("<b>"), [why(r), s1]);
    chk("NK3B-7.2", "อ่านกลับได้ตัวอักษรเดิม", !!back?.includes(`ใช้แท็ก <b>หนา</b> กับ <p>\nบรรทัดสอง 5 < 7 & "x"`), back);
    await set({ description: back, descriptionFormat: "text" }); const s2 = await stored(); await set({ description: back }); const s3 = await stored();
    chk("NK3B-7.3", "ส่งค่าที่อ่านกลับไปโดยไม่แก้ (ส่ง/ไม่ส่งช่องนี้) ไม่เปลี่ยนของที่เก็บ", s2 === s1 && s3 === s1, [s2, s3]);
    await set({ description: "<p><strong>หนา</strong></p>" }); const h1 = await stored(); await set({ description: "<p>ก</p>", descriptionFormat: "auto" }); const h2 = await stored();
    chk("NK3B-7.4", "ไม่ส่งช่องนี้ = พฤติกรรมเดิม (HTML ยังเป็น HTML) · auto = เท่าไม่ส่ง", h1 === "<p><strong>หนา</strong></p>" && h2 === "<p>ก</p>", [h1, h2]);
    const x = await set({ description: "<script>alert(1)</script><img src=x onerror=1>", descriptionFormat: "text" }); const s4 = await stored();
    chk("NK3B-7.5", "สคริปต์กลายเป็นตัวอักษร ไม่มีแท็กจริงหลุด", ok(x) && !/<(script|img)/i.test(s4 ?? "") && descriptionToText(s4).includes("<script>alert(1)</script>"), s4);
    const bad = await set({ description: "x", descriptionFormat: "html" }); await set({ description: "", descriptionFormat: "text" }); const e1 = await stored(); await set({ description: null, descriptionFormat: "text" });
    chk("NK3B-7.6", "ค่าอื่น 422 · ว่าง = ล้าง · null = ล้าง", bad.status === 422 && e1 === "" && (await stored()) === null, [why(bad), e1]);
  });

  await section("7b", "ifContentVersion · inbox.quickAdd note", async () => {
    const c = await mkCard(M, { title: "เดิม" }); const see = async () => (await app("ed", "GET", `/cards/${c}/detail`)).data?.contentVersion as string; const v1 = await see();
    const get = (await app("ed", "GET", `/cards/${c}`)).data?.contentVersion;
    await app("ed", "PATCH", `/cards/${c}/assignees`, { add: [uid.vw] }); await app("ed", "POST", `/cards/${c}/move`, { toColumnId: M.doing });
    const r1 = await app("ed", "PATCH", `/cards/${c}`, { title: "ใหม่ 1", ifContentVersion: v1 });
    chk("NK3B-7.7", "ไม่มีใครแก้เนื้อหา (แม้เปลี่ยนคน/ย้ายไปแล้ว) = บันทึกได้ · คำตอบมีรุ่นใหม่ใช้ต่อได้ · cards.get ให้รุ่นเดียวกัน", !!v1 && get === v1 && ok(r1) && r1.data.contentVersion !== v1 && r1.data.contentVersion === (await see()), [v1, get, why(r1), r1.data?.contentVersion]);
    await app("adm", "PATCH", `/cards/${c}`, { description: "ของ adm" }); const r2 = await app("ed", "PATCH", `/cards/${c}`, { description: "ของ ed", ifContentVersion: r1.data?.contentVersion }); const row = await cardRow(c); const body = JSON.parse(r2.text);
    // ค่าล่าสุดอยู่ใน `details` ของ error · ทาง REST/แอป ไฟล์กลาง idempotency.ts ยังทิ้งช่องนี้ จึงดูจากทางข้อเสนอซึ่งแปล error ตัวเดียวกัน
    const pr = JSON.parse((await prop("ed", "cards.update", { id: c }, { description: "ของ ed", ifContentVersion: r1.data?.contentVersion })).text); const at = (p: string) => pr.details?.find((x: Any) => x.path === p)?.message;
    chk("NK3B-7.8", "มีคนแก้ก่อน = 409 พร้อมค่าล่าสุด ไม่ทับ · ส่งรุ่นล่าสุดกลับ = ผ่าน", r2.status === 409 && r2.code === "state_conflict" && !!body.error?.hint && row.description === "<p>ของ adm</p>" && at("description") === "ของ adm" && at("title") === "ใหม่ 1" && ok(await app("ed", "PATCH", `/cards/${c}`, { description: "ของ ed", ifContentVersion: at("contentVersion") })), [why(r2), body.error?.details]);
    const v3 = await see(); const race = await Promise.all(["ก", "ข", "ค"].map((t) => app("ed", "PATCH", `/cards/${c}`, { title: t, ifContentVersion: v3 }))); const plain = await app("ed", "PATCH", `/cards/${c}`, { title: "ไม่ส่งรุ่น" });
    chk("NK3B-7.9", "สามคนบันทึกพร้อมกันด้วยรุ่นเดียวกัน = สำเร็จคนเดียว · ไม่ส่งช่องนี้ = เขียนได้เหมือนเดิม", race.filter(ok).length === 1 && race.filter((x) => x.status === 409).length === 2 && ok(plain), [race.map(why), why(plain)]);
    const src = await mkCard(X); const mir = await mirrorOf(src, M); const mv = (await app("ed", "GET", `/cards/${mir}/detail`)).data?.contentVersion; const m1 = await app("ed", "PATCH", `/cards/${mir}`, { description: "ผ่านใบสะท้อน", ifContentVersion: mv }); const m2 = await app("ed", "PATCH", `/cards/${mir}`, { description: "ซ้ำ", ifContentVersion: mv });
    chk("NK3B-7.10", "การ์ดสะท้อนใช้รุ่นของเนื้อหาต้นฉบับ", ok(m1) && m2.status === 409, [why(m1), why(m2)]);
    await P.kanbanInboxItem.deleteMany({ where: { tenantId: T } });
    const q = await app("ed", "POST", "/inbox", { title: "มีโน้ต", note: "บรรทัดหนึ่ง\n<b>สอง</b>" }); const mvd = await app("ed", "POST", `/inbox/${q.data?.id}/move`, { boardId: M.id, columnId: M.todo }); const back = (await app("ed", "GET", `/cards/${mvd.data?.cardId}/detail`)).data?.description;
    chk("NK3B-7.11", "inbox.quickAdd รับ note · ลงบอร์ดแล้วเป็นรายละเอียดตามตัวอักษร · ไม่ส่ง = null เหมือนเดิม", q.data?.note === "บรรทัดหนึ่ง\n<b>สอง</b>" && back === "บรรทัดหนึ่ง\n<b>สอง</b>" && (await app("ed", "POST", "/inbox", { title: "ไม่มี" })).data?.note === null, [q.data, back]);
  });

  // ═══ 8 ขั้นตอนของการ์ดสะท้อน ═══
  await section("8", "ขั้นตอนงานผ่านการ์ดสะท้อน", async () => {
    const src = await mkCard(X); const mir = await mirrorOf(src, M);
    const l = await app("ed", "POST", `/cards/${mir}/checklists`, { title: "ขั้นตอน" }); const lid = l.data?.id;
    const i1 = await app("ed", "POST", `/checklists/${lid}/items`, { text: "ข้อ 1" }); const i2 = await app("ed", "POST", `/checklists/${lid}/items`, { text: "ข้อ 2" }); const iid = i1.data?.id;
    const go = [await app("ed", "PATCH", `/checklist-items/${iid}`, { done: true }), await app("ed", "PATCH", `/checklist-items/${iid}`, { text: "แก้" }), await app("ed", "POST", `/checklist-items/${iid}/move`, { afterItemId: i2.data?.id }), await app("ed", "PATCH", `/checklists/${lid}`, { title: "ใหม่" }), await app("ed", "DELETE", `/checklist-items/${i2.data?.id}`)];
    const row = await P.kanbanChecklistItem.findUnique({ where: { id: iid ?? NONE } });
    chk("NK3B-8.1", "ผู้แก้ไขของบอร์ดที่มีใบสะท้อน แต่มองไม่เห็นบอร์ดต้นฉบับ: เพิ่ม/ติ๊ก/แก้/ย้าย/เปลี่ยนชื่อชุด/ลบข้อ ได้", ok(l) && ok(i1) && ok(i2) && go.every(ok) && row?.done === true && row.text === "แก้", [l, i1, i2, ...go].map(why));
    const no = [await app("vw", "PATCH", `/checklist-items/${iid}`, { done: false }), await app("edR", "PATCH", `/checklist-items/${iid}`, { done: false })];
    chk("NK3B-8.2", "ผู้ดูของบอร์ดสะท้อน / ไม่มีสิทธิ์แก้ → ปฏิเสธ ไม่เขียน", no.every((x) => x.status === 403 || x.status === 404) && (await P.kanbanChecklistItem.findUnique({ where: { id: iid } })).done === true, no.map(why));
    await P.kanbanCard.update({ where: { id: src }, data: { status: "ARCHIVED" } }); const a = await app("ed", "PATCH", `/checklist-items/${iid}`, { done: false }); await P.kanbanCard.update({ where: { id: src }, data: { status: "ACTIVE" } });
    chk("NK3B-8.3", "ต้นฉบับถูกเก็บ → แก้ผ่านใบสะท้อนไม่ได้ (เท่าเนื้อหาส่วนอื่น)", a.status >= 400 && a.status < 500, why(a));
    await P.kanbanCard.update({ where: { id: mir }, data: { status: "ARCHIVED" } }); const b = await app("ed", "PATCH", `/checklist-items/${iid}`, { done: false }); const nx = await app("ed", "PATCH", `/checklist-items/${NONE}`, { done: false });
    chk("NK3B-8.4", "ใบสะท้อนถูกเก็บ (ไม่มีที่นั่งแล้ว) / การ์ดบอร์ดลับที่ไม่มีใบสะท้อน → 404", b.status === 404 && nx.status === 404, [why(b), why(nx)]);
  });

  // ═══ 9 ข้อมูลเกินในคำตอบ + ชื่อคน ═══
  await section("9", "กฎอัตโนมัติ · ชื่อคน", async () => {
    const r = await app("owner", "POST", `/boards/${M.id}/automation/rules`, { name: "ทดสอบ", kind: "RULE", event: "kanban.card.created", actions: [{ type: "archive", params: {} }] });
    chk("NK3B-9.1", "automation.rules.create ไม่คืน tenantId/systemId · ช่องอื่นยังอยู่", ok(r) && !("tenantId" in r.data) && !("systemId" in r.data) && !r.text.includes(T) && !!r.data.id && r.data.boardId === M.id && r.data.name === "ทดสอบ" && r.data.enabled === true && Array.isArray(r.data.actions), [why(r), r.data]);
    await P.kanbanBoardMember.createMany({ data: ["noname", "mailname"].map((n) => ({ tenantId: T, boardId: M.id, userId: uid[n], role: "EDITOR" })) });
    const c = await mkCard(M, { people: [uid.noname, uid.mailname] }); await app("noname", "POST", `/cards/${c}/comments`, { body: `ถึง @[x](${uid.vw})` });
    const ctx = { tenantId: T, systemId: SYS, actorUserId: uid.owner }; const own = { role: "OWNER", unitAccess: [], permissions: {} };
    const pick = new Map(((await app("ed", "GET", `/boards/${M.id}/assignees`)).data as Any[]).map((x) => [x.userId, x.name]));
    const mention = (await listMentionTargets(ctx, M.id)) as Any[]; const view = await getBoardView(ctx, toActor(uid.owner, own), M.id);
    const onCard = view.columns.flatMap((x: Any) => x.cards).find((x: Any) => x.id === c)?.assignees;
    chk("NK3B-9.2", "เมนู @ และชื่อคนบนบอร์ด (หน้าเว็บ): ไม่มีอีเมล · ชื่อเดียวกับ boards.assignees.list", !JSON.stringify([mention, view.members, onCard]).includes("qc.invalid") && mention.every((x) => x.name === pick.get(x.userId)) && onCard.length === 2 && onCard.every((x: Any) => x.name === pick.get(x.userId)), [mention.filter((x) => x.name.includes("@")), onCard]);
    const leak: string[] = []; for (const p of [`/cards/${c}`, `/cards/${c}/detail`, `/cards/${c}/comments`, `/cards/${c}/activity`, `/boards/${M.id}/activity`, `/boards/${M.id}/table`, `/boards/${M.id}/timeline`, `/boards/${M.id}/calendar?from=2026-12-01T00:00:00.000Z&to=2026-12-31T00:00:00.000Z`, "/overview", "/search?q=งาน", "/calendar"]) { const x = await rest(kRead, "GET", p); if (x.status !== 200 || x.text.includes("qc.invalid")) leak.push(`${p} ${x.status}`); }
    chk("NK3B-9.3", "คำตอบอ่านของบอร์ด/การ์ด/ภาพรวม ไม่มีอีเมลพนักงาน", leak.length === 0, leak);
    const note = await P.appNotification.findFirst({ where: { tenantId: T, recipientUserId: uid.vw, title: "มีคนพูดถึงคุณในการ์ด" } });
    chk("NK3B-9.4", "แจ้งเตือน 'มีคนพูดถึงคุณ' ไม่ใช้อีเมลแทนชื่อ", !!note && !note.body.includes("qc.invalid"), note?.body, "MAJOR");
  });

  // ═══ 10 ครบชุด: ทะเบียน · ประตูแอป · เครื่องมือ ═══
  await section("10", "ทะเบียน · ประตูแอป · เครื่องมือ", async () => {
    const NEW: [string, string, string, string, Any][] = [
      ["cards.assignees.change", "PATCH", "/cards/{id}/assignees", "kanban.card.update", cardOps.CARD_CHANGE_ASSIGNEES_TOOL], ["cards.labels.change", "PATCH", "/cards/{id}/labels", "kanban.card.update", cardOps.CARD_CHANGE_LABELS_TOOL],
      ["cards.reopen", "POST", "/cards/{id}/reopen", "kanban.card.move", cardOps.CARD_REOPEN_TOOL], ["inbox.reopen", "POST", "/inbox/{id}/reopen", "kanban.board.read", inboxOps.INBOX_REOPEN_TOOL],
    ];
    const SINGLE: [string, string, string, string][] = [["cards.assignees.add", "POST", "/cards/{id}/assignees", "kanban.card.update"], ["cards.assignees.remove", "DELETE", "/cards/{id}/assignees/{userId}", "kanban.card.update"], ["cards.labels.add", "POST", "/cards/{id}/labels", "kanban.card.update"], ["cards.labels.remove", "DELETE", "/cards/{id}/labels/{labelId}", "kanban.card.update"]];
    const by = new Map(KANBAN_OPS.map((o) => [o.id, o]));
    chk("NK3B-10.1", "op ใหม่ 8 ตัวอยู่ในทะเบียน ชนิดเขียน เส้น/สิทธิ์ตามใบงาน ไม่ซ้ำเส้น", [...NEW, ...SINGLE].every(([id, m, p, a]) => { const o = by.get(id); return o?.method === m && o.path === p && o.action === a && o.kind === "write"; }) && new Set(KANBAN_OPS.map((o) => `${o.method} ${o.path}`)).size === KANBAN_OPS.length, NEW.map(([id]) => [id, !!by.get(id)]));
    chk("NK3B-10.2", "ประตูแอปเปิดครบพร้อมหลักฐาน · ตารางไม่มีข้อผิดพลาด", [...NEW, ...SINGLE].every(([id]) => !!KANBAN_APP_ACCESS.open[id]) && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0, appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS));
    const listed = (n: string) => SKILLS.some((s) => s.tools.includes(n));
    chk("NK3B-10.3", "เครื่องมือ: นิยามเตรียมไว้ครบ · op ประกาศกับสกิลเปิด/ปิดพร้อมกัน", NEW.every(([id, , , , d]) => !!d?.name && !!d.hint && !!by.get(id)?.tool === listed(d.name)), NEW.map(([id, , , , d]) => [id, d?.name, !!by.get(id)?.tool]));
    const c = await mkCard(M, { people: [uid.adm], labels: [M.label], columnId: M.done, completedAt: new Date() }); const bad: Any[] = [];
    for (const [id, args] of [["cards.assignees.change", { cardId: c, add: [uid.vw], remove: [uid.adm] }], ["cards.labels.change", { cardId: c, add: [M.label2], remove: [M.label] }], ["cards.reopen", { cardId: c }], ["inbox.reopen", { inboxId: NONE }]] as [string, Any][]) {
      const o = by.get(id)!; const def = NEW.find((x) => x[0] === id)![4]; const before = o.tool; o.tool = def;
      try { const t = await tool("ed", def.name, args); if (t.mode !== "propose") bad.push([id, t]); } finally { if (before) o.tool = before; else delete o.tool; }
    }
    chk("NK3B-10.4", "ลองเปิดในหน่วยความจำ: เครื่องมือเขียนกลายเป็นข้อเสนอ ไม่เขียนเอง", bad.length === 0 && same(await people(c), [uid.adm]) && same(await labelsOn(c), [M.label]) && (await cardRow(c)).completedAt !== null, bad);
  });
} catch (e) {
  chk("NK3B-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3b")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3B-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
