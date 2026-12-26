// QC — บอร์ดงาน ใบ K3c (โครงการ native + API/MCP): แก้ตามผลตรวจความปลอดภัยอิสระ (S1 · C1 · C2 · C5 · my-tasks · บอร์ดในคลัง · ข้อเล็ก)
// เกณฑ์: ledger/native-plan/kanban-briefs/K3ab-review.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3c-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3c.mts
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
  try { await run(); } catch (e) { chk(`NK3C-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3c")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3c-${rand}`;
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
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond" as string)) as Any;
  const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3C ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  const cardRow = (id: string) => P.kanbanCard.findUnique({ where: { id } });
  const { addComment } = (await import("@/lib/modules/kanban/comments" as string)) as Any;
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { cardContentVersion } = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { personName } = (await import("@/lib/modules/kanban/people" as string)) as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const mcpMask = (await import("@/lib/mcp/mask" as string)) as Any;
  /** ทางจริงของแอปภายนอก: `runTool` รวมตัวปิดเบอร์/เลขยาวของฐาน */
  const mcp = async (name: string, toolName: string, args: Any): Promise<Any> => JSON.parse(await runTool({ tenantId: T, systemId: SYS, actor: aiMemberActor(T, uid[name], mctx(name)), external: { grantId: TAG, clientName: "QC", channel: "mcp" } }, toolName, args));
  /** ทางปุ่มเว็บ (`addCommentAction` เรียก service ตัวนี้ด้วย ctx แบบนี้) */
  const web = (name: string) => ({ tenantId: T, systemId: SYS, actorUserId: uid[name] });
  const member = (boardId: string, who1: string) => P.kanbanBoardMember.findFirst({ where: { boardId, userId: uid[who1] } });
  const join = (b: Board, name: string, role: string) => P.kanbanBoardMember.create({ data: { tenantId: T, boardId: b.id, userId: uid[name], role } });
  const at = (name: string) => `@[เพื่อน](${uid[name]})`;
  const notes = (name: string, cardId?: string) => P.appNotification.findMany({ where: { tenantId: T, recipientUserId: uid[name], title: "มีคนพูดถึงคุณในการ์ด", ...(cardId ? { body: { contains: cardId } } : {}) } }) as Promise<Any[]>;

  // ═══ 1 S1: @ ผ่านการ์ดสะท้อน ═══
  await section("1", "เรียกชื่อผ่านการ์ดสะท้อน", async () => {
    const src = await mkCard(X); const other = await mkCard(X); const mir = await mirrorOf(src, M);
    const closed = async (n: string) => (await app(n, "GET", `/boards/${X.id}`)).status === 404 && (await app(n, "GET", `/cards/${other}/detail`)).status === 404 && !(await member(X.id, n));
    chk("NK3C-1.0", "ตั้งต้น: ผู้เขียนและคนที่จะถูกเรียกมองไม่เห็นบอร์ดลับ", (await closed("ed")) && (await closed("vw")) && (await closed("mgr")) && (await closed("busy")));
    const a = await app("ed", "POST", `/cards/${mir}/comments`, { body: `ฝากดู ${at("vw")}` });
    chk("NK3C-1.1", "ประตูแอป: เขียนได้ แต่คนถูกเรียกไม่ได้บอร์ดลับต้นฉบับ", ok(a) && (await closed("vw")), [why(a), await member(X.id, "vw")]);
    const p = await prop("ed", "comments.create", { id: mir }, { body: `ฝากดู ${at("mgr")}` });
    chk("NK3C-1.2", "ทางข้อเสนอของผู้ช่วย: เหมือนกัน", ok(p) && (await closed("mgr")), [why(p), await member(X.id, "mgr")]);
    await addComment(web("ed"), mir, `ฝากดู ${at("busy")}`);
    chk("NK3C-1.3", "ปุ่มเว็บ (service ตัวเดียวกัน): เหมือนกัน", await closed("busy"), await member(X.id, "busy"));
    await addComment(web("busy"), mir, `กลับ ${at("ed")}`); await rest(kEdit, "POST", `/cards/${mir}/comments`, { body: `คีย์ ${at("busy2")}` });
    chk("NK3C-1.4", "เรียกชื่อกันเอง / คีย์ API → ไม่มีใครได้บอร์ดลับ · บอร์ดลับไม่มีสมาชิกเพิ่มเลย", (await closed("ed")) && (await closed("busy2")) && (await P.kanbanBoardMember.count({ where: { boardId: X.id } })) === 0 && (await P.auditLog.count({ where: { tenantId: T, targetId: X.id, action: "kanban.board.member.add" } })) === 0);
    const n = await notes("vw"); const b = n[0]?.body ?? "";
    chk("NK3C-1.5", "คนที่เห็นบอร์ดของใบสะท้อนได้แจ้งเตือน ลิงก์ไปใบสะท้อน · ไม่มีชื่อ/รหัสของบอร์ดลับ", n.length === 1 && b.includes(`/b/${M.id}?card=${mir}`) && !b.includes(X.id) && !b.includes(src) && !b.includes(HIDDEN) && !b.includes("ได้รับสิทธิ์"), n);
    chk("NK3C-1.6", "ความเห็นยังเก็บที่ต้นฉบับ อ่านได้จากทั้งสองที่", (await P.kanbanComment.count({ where: { cardId: src } })) === 5 && (await P.kanbanComment.count({ where: { cardId: mir } })) === 0 && (await app("ed", "GET", `/cards/${mir}/detail`)).data?.commentCount === 5);
    // ผู้ดูแลบอร์ดต้นฉบับเขียนผ่านใบสะท้อน = ยังไม่เปิดต้นฉบับ (จะเปิดให้ใครต้องทำที่บอร์ดนั้นเอง)
    await addComment(web("owner"), mir, `เจ้าของร้าน ${at("noname")}`);
    chk("NK3C-1.7", "เจ้าของร้านเขียนผ่านใบสะท้อน → ก็ไม่เพิ่มสมาชิกบอร์ดต้นฉบับ", await closed("noname"));
    // บอร์ดปลายทางเป็นบอร์ดลับ
    const V = await mkBoard(T, SYS, "ปลายทางลับ", "PRIVATE"); await join(V, "ed", "EDITOR"); const s2 = await mkCard(X); const m2 = await mirrorOf(s2, V);
    await addComment(web("ed"), m2, `ดูหน่อย ${at("vw")}`); const n2 = await notes("vw", m2);
    chk("NK3C-1.8", "มองไม่เห็นทั้งสองบอร์ด → ได้ดูบอร์ดที่ผู้เขียนแก้อยู่ (กติกาเดิมของ @) ไม่ใช่ต้นฉบับ", (await member(V.id, "vw"))?.role === "VIEWER" && (await closed("vw")) && n2.length === 1 && n2[0].body.includes("ได้รับสิทธิ์"), [await member(V.id, "vw"), n2]);
    const Y = await mkBoard(T, SYS, "ต้นฉบับของเพื่อน", "PRIVATE"); await join(Y, "busy2", "EDITOR"); const s3 = await mkCard(Y); const m3 = await mirrorOf(s3, V);
    await addComment(web("ed"), m3, `ดูหน่อย ${at("busy2")}`); const n3 = await notes("busy2", s3);
    chk("NK3C-1.9", "เห็นต้นฉบับอยู่แล้วแต่ไม่เห็นบอร์ดของใบสะท้อน → ลิงก์ไปต้นฉบับ ไม่เพิ่มสมาชิกที่ไหนเลย", !(await member(V.id, "busy2")) && (await member(Y.id, "busy2"))?.role === "EDITOR" && n3.length === 1 && n3[0].body.includes(`/b/${Y.id}?card=${s3}`), [await member(V.id, "busy2"), n3]);
    // กติกาเดิมที่ตั้งใจ (K1.8): เขียนบนการ์ดของบอร์ดตัวเองโดยตรง
    const own = await mkCard(V); await addComment(web("ed"), own, `ตรง ๆ ${at("noname")}`);
    chk("NK3C-1.10", "เขียนตรงบนการ์ดของบอร์ดที่ตัวเองเป็นผู้แก้ไข → ยังให้สิทธิ์ดูบอร์ดนั้นตามเดิม (K1.8)", (await member(V.id, "noname"))?.role === "VIEWER");
    const cid = a.data?.id; const e = await app("ed", "PATCH", `/comments/${cid}`, { body: `แก้ ${at("mgr")}` });
    chk("NK3C-1.11", "แก้ความเห็นทีหลังก็ใช้เป็นทางเปิดบอร์ดลับไม่ได้", !ok(e) && (await closed("mgr")), why(e));
  });

  // ═══ 2 contentVersion ═══
  await section("2", "contentVersion: เดากลับไม่ได้ · ไม่ถูกตัวปิดเลขทำเสีย", async () => {
    const { createHash } = await import("node:crypto");
    const secretTitle = "โทร 0812345678"; const c = await mkCard(M, { title: secretTitle }); const c2 = await mkCard(M, { title: secretTitle });
    const see = async (id: string) => (await app("ed", "GET", `/cards/${id}/detail`)).data?.contentVersion as string; const v = await see(c);
    chk("NK3C-2.1", "รูปค่า = ตัวอักษร a–p 32 ตัว (ไม่มีตัวเลข)", /^[a-p]{32}$/.test(v), v);
    const guess = createHash("sha256").update(JSON.stringify([secretTitle, "", null, null, null])).digest("hex");
    const letters = (h: string) => [...h].map((x) => "abcdefghijklmnop"[parseInt(x, 16)]).join("");
    chk("NK3C-2.2", "รู้ข้อความครบก็คำนวณค่าเองไม่ได้ · ข้อความเดียวกันคนละการ์ด = คนละค่า (สร้างการ์ดเทียบไม่ได้)", !guess.startsWith(v) && !letters(guess).startsWith(v) && v !== (await see(c2)), [v, guess.slice(0, 16), await see(c2)]);
    const d = await mcp("ed", "kanban_card_detail", { cardId: c });
    chk("NK3C-2.3", "ผ่าน runTool จริง: ชื่อถูกปิดเลข แต่ contentVersion ตรงทุกตัว ใช้แก้การ์ดต่อได้", !JSON.stringify(d).includes("0812345678") && d.contentVersion === v && ok(await app("ed", "PATCH", `/cards/${c}`, { description: "x", ifContentVersion: d.contentVersion })), [d.title, d.contentVersion, v]);
    // สุ่มค่าจำนวนมากผ่านตัวปิดจริง — ของเดิมเสียราว 5%
    let bad = 0; const N = 20_000;
    for (let i = 0; i < N; i++) { const x = cardContentVersion({ id: `c${i}`, title: `t${i}`, description: null, dueAt: null, startAt: null, reminderMinutesBefore: null }); if (mcpMask.maskText(x) !== x || mcpMask.maskLongDigits(x) !== x) bad++; }
    chk("NK3C-2.4", `สุ่ม ${N} ค่า ผ่านตัวปิดของฐานแล้วไม่เปลี่ยนเลย`, bad === 0, bad);
    const src = await mkCard(X, { title: "ต้นฉบับ" }); const mir = await mirrorOf(src, M); const mv = await see(mir);
    chk("NK3C-2.5", "ใบสะท้อนใช้ค่าเดียวกับต้นฉบับ · cards.get / cards.setDue ให้ค่าเดียวกับ cards.detail", mv === (await app("owner", "GET", `/cards/${src}`)).data?.contentVersion && (await app("ed", "POST", `/cards/${mir}/due`, { dueAt: "2027-01-05T10:00:00.000Z" })).data?.contentVersion === (await see(mir)) && mv !== (await see(mir)), mv);
  });

  // ═══ 3 my-tasks ═══
  await section("3", "งานของคนอื่นผ่านเครื่องมือ", async () => {
    const Q = await mkBoard(T, SYS, `ห้องลับ ${HIDDEN}`, "PRIVATE"); await join(Q, "busy", "EDITOR"); const base = { tenantId: T };
    const open = await mkCard(M, { people: [uid.busy], title: `เปิด ${rand}` }); const hid = await mkCard(Q, { people: [uid.busy], title: `งานลับ ${rand}` });
    await mkCard(Q, { people: [uid.busy], completedAt: new Date(), columnId: Q.done, title: `งานลับเสร็จ ${rand}` }); const watchedM = await mkCard(M, { title: `ติดตาม ${rand}` });
    const cl = await P.kanbanChecklist.create({ data: { ...base, cardId: hid, title: "ข", position: "a0" } }); await P.kanbanChecklistItem.create({ data: { ...base, checklistId: cl.id, text: `ข้อลับ ${rand}`, position: "a0", assigneeUserId: uid.busy } });
    await P.kanbanWatcher.createMany({ data: [["BOARD", Q.id], ["CARD", watchedM]].map(([targetType, targetId]) => ({ ...base, systemId: SYS, targetType, targetId, userId: uid.busy })) });
    const ids = (r: Any) => Object.values((r.result ?? r.data ?? r).groups ?? {}).flat().map((x: Any) => x.id) as string[];
    const body = (r: Any) => r.result ?? r.data ?? r;
    // รวม main: ฐาน (B2-R1 R1-8) ให้ผู้ช่วยในนามคนถามได้เฉพาะงานของตัวเอง ⇒ การมองเห็นของตัว op ทดสอบผ่านทางคนยืนยัน (`prop`)
    const ask = async (n: string) => ({ ...(await prop(n, "my-tasks", {}, { userId: uid.busy })), mode: "read" as const }); const refused = await tool("vw", "kanban_my_tasks", { userId: uid.busy });
    chk("NK3C-3.0", "ผู้ช่วยในนามคนถามงานคนอื่น = ปฏิเสธ (กติกาของฐาน)", refused.mode === "error" && !JSON.stringify(refused).includes(HIDDEN), refused);
    for (const [i, n] of ["vw", "mgr"].entries()) {
      const r = await ask(n); const s = JSON.stringify(r);
      chk(`NK3C-3.${i + 1}`, `${n} ถามงานของ busy ผ่านเครื่องมือ → เห็นเฉพาะบอร์ดที่ตัวเองเห็น ไม่มีงาน/ข้อย่อย/ชื่อบอร์ด/ตัวนับจากบอร์ดลับ`, r.mode === "read" && ids(r).includes(open) && !ids(r).includes(hid) && !s.includes(HIDDEN) && !s.includes("งานลับ") && !s.includes("ข้อลับ") && body(r).counts.doneThisWeek === 0, [ids(r).length, body(r).counts, s.includes(HIDDEN)]);
    }
    const w = await ask("vw");
    chk("NK3C-3.3", "รายการที่เขาติดตามไว้ = ของส่วนตัว ไม่ออกให้คนอื่น", Array.isArray(body(w).watching) && body(w).watching.length === 0, body(w).watching);
    const me = await tool("busy", "kanban_my_tasks", { userId: uid.busy }); const mine = await app("busy", "GET", "/my-tasks"); const boss = await ask("owner");
    chk("NK3C-3.4", "ของตัวเอง = ครบเหมือนเดิม (รวมบอร์ดลับ ข้อย่อย ติดตาม) · เจ้าของร้านเห็นครบทุกบอร์ด", [me, mine, boss].every((r) => ids(r).includes(open) && ids(r).includes(hid) && body(r).checklistItems.length === 1 && body(r).counts.doneThisWeek === 1) && body(mine).watching.some((x: Any) => x.id === watchedM), [ids(me), ids(mine), ids(boss), body(mine).watching]);
    const op = KANBAN_OPS.find((o) => o.id === "my-tasks"); let st = 0; try { await runOpAsActor(op, { ...userActor(T, SYS, mctx("vw"), uid.vw), via: "app" }, { input: { userId: uid.busy }, params: {}, requestId: TAG }); st = 200; } catch (e) { st = mapError(e).status; }
    chk("NK3C-3.5", "คนในแอปถามงานคนอื่น → 403 จากตัว op เอง (ไม่พึ่งด่านของประตู) และผ่านประตูจริง", st === 403 && (await app("vw", "GET", `/my-tasks?userId=${uid.busy}`)).status === 403, st);
    const adm = await rest(kAdmin, "GET", `/my-tasks?userId=${uid.busy}`); const low = await rest(kRead, "GET", `/my-tasks?userId=${uid.busy}`);
    chk("NK3C-3.6", "คีย์ API เหมือนเดิม: คีย์ผู้ดูแลถามแทนได้ครบ · คีย์อ่านถามคนอื่น = 403", ids(adm).includes(hid) && body(adm).watching.length > 0 && low.status === 403, [why(adm), why(low)]);
  });

  // ═══ 4 บอร์ดในคลัง ═══
  await section("4", "สร้างการ์ดลงบอร์ดที่เก็บเข้าคลังแล้ว", async () => {
    const A = await mkBoard(T, SYS, "ในคลัง", "TENANT"); const at0 = { tenantId: T, systemId: SYS }; const old = await mkCard(A); const live = await mkCard(M);
    const tpl = await P.kanbanCardTemplate.create({ data: { ...at0, boardId: A.id, name: "แม่แบบ", title: "จากแม่แบบ", labelIds: [], checklists: [], fieldValues: {}, sortOrder: 0 } });
    const item = await P.kanbanInboxItem.create({ data: { ...at0, ownerUserId: uid.owner, title: "จดไว้", source: "MANUAL" } });
    await P.kanbanBoard.update({ where: { id: A.id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    const n = () => P.kanbanCard.count({ where: { boardId: A.id } }); const seq0 = (await P.kanbanBoard.findUnique({ where: { id: A.id } })).cardNoSeq; const n0 = await n();
    const ik = `${TAG}-arch`;
    const r = {
      create: await app("owner", "POST", `/boards/${A.id}/cards`, { columnId: A.todo, title: "x" }, ik), key: await rest(kEdit, "POST", `/boards/${A.id}/cards`, { columnId: A.todo, title: "x" }), prop: await prop("owner", "cards.create", { id: A.id }, { columnId: A.todo, title: "x" }),
      inbox: await app("owner", "POST", `/inbox/${item.id}/move`, { boardId: A.id, columnId: A.todo }, `${ik}-i`), template: await app("owner", "POST", `/card-templates/${tpl.id}/cards`, { columnId: A.todo }, `${ik}-t`),
      duplicate: await app("owner", "POST", `/cards/${old}/duplicate`, {}, `${ik}-d`), mirror: await app("owner", "POST", `/cards/${live}/mirror`, { toBoardId: A.id }, `${ik}-m`),
    } as Record<string, Res>;
    chk("NK3C-4.1", "ทุกทางที่สร้างการ์ด → 409 ข้อความไทยบอกให้กู้บอร์ดก่อน", Object.values(r).every((x) => x.status === 409 && x.code === "state_conflict" && /บอร์ด.*คลัง/.test(x.msg ?? "")), Object.entries(r).map(([k, x]) => [k, why(x)]));
    chk("NK3C-4.2", "ไม่มีการ์ดเกิด เลขการ์ดไม่เดิน รายการในกล่องยังอยู่", (await n()) === n0 && (await P.kanbanBoard.findUnique({ where: { id: A.id } })).cardNoSeq === seq0 && (await P.kanbanInboxItem.findUnique({ where: { id: item.id } })).status === "OPEN", [await n(), n0]);
    chk("NK3C-4.3", "service `createCard` (ปุ่มเว็บ · กฎอัตโนมัติ · ระบบอื่น) → null แบบเดียวกับคอลัมน์ในคลัง ไม่โยน", (await createCard({ ...at0, columnId: A.todo, title: "y" })) === null && (await n()) === n0);
    const g = await app("owner", "GET", `/boards/${A.id}`); const l = await rest(kEdit, "GET", "/boards?includeArchived=true"); /* ประตูแอปไม่เปิดช่องนี้ */ const row = l.data?.find((b: Any) => b.id === A.id);
    chk("NK3C-4.4", "viewerCan.createCard ของบอร์ดในคลัง = เท็จ (ตรงกับผลจริง) · บอร์ดปกติยังจริง", g.data?.viewerCan?.createCard === false && row?.viewerCan?.createCard === false && l.data.find((b: Any) => b.id === M.id)?.viewerCan?.createCard === true, [g.data?.viewerCan, row?.viewerCan]);
    const t0 = (await cardRow(old)).title; const edit = await app("owner", "PATCH", `/cards/${old}`, { title: "แก้ในคลัง" }); const t1 = (await cardRow(old)).title; // K3l: เดิมแก้ได้ — ตอนนี้ 409 (คำขอ 29)
    await P.kanbanBoard.update({ where: { id: A.id }, data: { status: "ACTIVE", archivedAt: null } });
    const again = [await app("owner", "POST", `/boards/${A.id}/cards`, { columnId: A.todo, title: "x" }, ik), await app("owner", "POST", `/inbox/${item.id}/move`, { boardId: A.id, columnId: A.todo }, `${ik}-i`), await app("owner", "POST", `/card-templates/${tpl.id}/cards`, { columnId: A.todo }, `${ik}-t`), await app("owner", "POST", `/cards/${old}/duplicate`, {}, `${ik}-d`), await app("owner", "POST", `/cards/${live}/mirror`, { toBoardId: A.id }, `${ik}-m`)];
    chk("NK3C-4.5", "กู้บอร์ดแล้วส่งซ้ำด้วยรหัสกันซ้ำเดิม → ทำได้ทุกทาง · แก้การ์ดระหว่างบอร์ดอยู่ในคลัง = 409 ไม่เขียน (K3l)", again.every(ok) && (await n()) === n0 + 5 && edit.status === 409 && t1 === t0, [again.map(why), why(edit), t1]);
    const it2 = await P.kanbanInboxItem.create({ data: { ...at0, ownerUserId: uid.owner, title: "จดไว้ 2", source: "MANUAL" } }); await P.kanbanColumn.update({ where: { id: A.doing }, data: { status: "ARCHIVED" } });
    const cl = await app("owner", "POST", `/inbox/${it2.id}/move`, { boardId: A.id, columnId: A.doing });
    chk("NK3C-4.6", "คอลัมน์ในคลัง: กล่องงานเข้าส่งลงไม่ได้ (เท่า cards.create) รายการยังอยู่", cl.status === 404 && (await P.kanbanInboxItem.findUnique({ where: { id: it2.id } })).status === "OPEN", why(cl));
  });

  // ═══ 5 ลิงก์ไฟล์แนบ ═══
  await section("5", "ลิงก์ไฟล์แนบสาธารณะไม่ออกทางเครื่องมือ", async () => {
    const c = await mkCard(M); const f = await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/x.png`, cdnUrl: `https://cdn.invalid/${rand}.png`, bytes: 3, contentType: "image/png" } });
    await P.kanbanAttachment.create({ data: { tenantId: T, cardId: c, fileId: f.id, name: "x.png", contentType: "image/png", bytes: 3 } });
    const viaPerson = await mcp("ed", "kanban_card_detail", { cardId: c }); const viaKey = (await tool(null, "kanban_card_detail", { cardId: c })).result;
    chk("NK3C-5.1", "เครื่องมือ (ในนามคน · ผ่านคีย์): ได้ชื่อ/ชนิด/ขนาด ไม่มี url", [viaPerson, viaKey].every((d) => d?.attachments?.[0]?.name === "x.png" && d.attachments[0].bytes === 3 && !("url" in d.attachments[0]) && !JSON.stringify(d).includes("cdn.invalid")), [viaPerson?.attachments, viaKey?.attachments]);
    const a = await app("ed", "GET", `/cards/${c}/detail`); const k = await rest(kRead, "GET", `/cards/${c}/detail`); const g = await app("ed", "GET", `/cards/${c}`);
    chk("NK3C-5.2", "จอแอปและ REST ยังได้ url เปิดไฟล์ได้เหมือนเดิม", [a, k, g].every((r) => r.data?.attachments?.[0]?.url === `https://cdn.invalid/${rand}.png`), [a, k, g].map((r) => r.data?.attachments));
  });

  // ═══ 6 ข้อเล็ก ═══
  await section("6", "ข้อเล็กจากรายงานผู้ตรวจ", async () => {
    const c = await mkCard(M, { people: [uid.adm, uid.busy], labels: [M.label] });
    const p = await app("ed", "PATCH", `/cards/${c}/assignees`, { add: [uid.busy, uid.vw], remove: [uid.adm, uid.mgr] }); const l = await app("ed", "PATCH", `/cards/${c}/labels`, { add: [M.label, M.label2] });
    chk("NK3C-6.1", "`.change` บอกว่าเปลี่ยนใคร/ป้ายไหนจริง (ย้อนกลับได้ถูกตัว)", same(p.data?.added, [uid.vw]) && same(p.data?.removed, [uid.adm]) && same(l.data?.added, [M.label2]) && same(l.data?.removed, []), [p.data, l.data]);
    const d = await mkCard(M, { columnId: M.done, completedAt: new Date() }); await P.kanbanColumn.updateMany({ where: { boardId: M.id, isDoneColumn: false }, data: { wipLimit: 1 } }); const key = `${TAG}-wip`;
    const full = await app("ed", "POST", `/cards/${d}/reopen`, {}, key); await P.kanbanColumn.updateMany({ where: { boardId: M.id }, data: { wipLimit: null } }); const after = await app("ed", "POST", `/cards/${d}/reopen`, {}, key);
    chk("NK3C-6.2", "เปิดงานใหม่ติดเพดาน (409) แล้วส่งรหัสกันซ้ำเดิมเมื่อว่าง → ทำได้", full.status === 409 && ok(after) && after.data?.changed === true, [why(full), why(after)]);
    const stale = await mkCard(M, { columnId: M.done }); const re = await app("ed", "POST", `/cards/${stale}/reopen`);
    chk("NK3C-6.3", "การ์ดเก่าที่อยู่ในคอลัมน์เสร็จแต่ไม่มีเวลาเสร็จ → เปิดงานใหม่ย้ายออกจริง", ok(re) && re.data?.changed === true && (await cardRow(stale)).columnId === M.todo, [why(re), re.data]);
    const hide = ["a@b.co", "โทร a@b.co", "0812345678", "081-234-5678", "081.234.5678", "+66 81 234 5678", "๐๘๑๒๓๔๕๖๗๘", "０８１２３４５６７８", "", null]; const show = ["นิด @ป่าตอง", "ช่างเอก 2", "Anna-Lee", "ทีม 24/7"];
    const w = [...hide.filter((x) => !personName("u1234", x).startsWith("พนักงานที่ยังไม่ตั้งชื่อ")), ...show.filter((x) => personName("u1234", x) !== x)];
    chk("NK3C-6.4", "ชื่อที่เป็นเบอร์/อีเมล (จุด · เลขไทย · เลขเต็มความกว้าง) ไม่แสดง · ชื่อปกติที่มี @ แสดง", w.length === 0, w);
    const src = await mkCard(X); const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: src, title: "ลับ", position: "a0" } }); const it = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: cl.id, text: "ลับ", position: "a0" } });
    const pair = async (m: string, path: (id: string) => string, b: Any, id: string) => { const [x, y] = [await app("ed", m, path(id), b), await app("ed", m, path(NONE), b)]; return x.status === 404 && y.status === 404 && x.msg === y.msg ? null : [path(id), why(x), why(y)]; };
    const diff = [await pair("PATCH", (i) => `/checklists/${i}`, { title: "x" }, cl.id), await pair("DELETE", (i) => `/checklists/${i}`, undefined, cl.id), await pair("POST", (i) => `/checklists/${i}/items`, { text: "x" }, cl.id), await pair("PATCH", (i) => `/checklist-items/${i}`, { done: true }, it.id), await pair("POST", (i) => `/checklist-items/${i}/move`, {}, it.id), await pair("DELETE", (i) => `/checklist-items/${i}`, undefined, it.id)].filter(Boolean);
    chk("NK3C-6.5", "ขั้นตอนของการ์ดในบอร์ดลับ กับ รหัสที่ไม่มีจริง = คำตอบเดียวกันทุกตัวอักษร", diff.length === 0, diff);
  });
} catch (e) {
  chk("NK3C-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3c")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3C-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3c =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
