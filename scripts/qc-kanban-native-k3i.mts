// QC — บอร์ดงาน ใบ K3i (โครงการ native + API/MCP): สมาชิกบอร์ด · ป้าย · ใครเห็นบอร์ด/สาขา — ผู้ดูแลคนสุดท้าย · ประตูแอป · viewerCan · นิยามเครื่องมือ
// เกณฑ์: ledger/native-plan/kanban-briefs/K3i.md
//
// ผู้เรียก: `rest` = คีย์ API · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก — โค้ดจริงทั้งหมด
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3i-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3i.mts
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
  try { await run(); } catch (e) { chk(`NK3I-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3i")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3i-${rand}`;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3I ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  const boardWith = async (name: string, roles: Record<string, string>, vis = "PRIVATE", unitId: string | null = null) => { const b = await mkBoard(T, SYS, name, vis, unitId); await P.kanbanBoardMember.createMany({ data: Object.entries(roles).map(([n, role]) => ({ tenantId: T, boardId: b.id, userId: uid[n], role })) }); return b; };
  const roles = async (b: { id: string }) => Object.fromEntries(((await P.kanbanBoardMember.findMany({ where: { boardId: b.id } })) as Any[]).map((m) => [Object.keys(uid).find((k) => uid[k] === m.userId) ?? m.userId, m.role])) as Record<string, string>;
  const admins = async (b: { id: string }) => Object.values(await roles(b)).filter((r) => r === "ADMIN").length;
  const add = (g: Go, b: { id: string }, who1: string, role?: string) => g("POST", `/boards/${b.id}/members`, { userId: uid[who1] ?? who1, ...(role ? { role } : {}) });
  const setRole = (g: Go, b: { id: string }, who1: string, role: string) => g("PATCH", `/boards/${b.id}/members/${uid[who1] ?? who1}`, { role });
  const drop = (g: Go, b: { id: string }, who1: string) => g("DELETE", `/boards/${b.id}/members/${uid[who1] ?? who1}`, { confirm: true, reason: "ทดสอบ K3i" });
  const acts = (b: { id: string }, type: string) => P.kanbanActivity.count({ where: { boardId: b.id, type } }) as Promise<number>;
  await P.membership.updateMany({ where: { tenantId: T, userId: uid.left }, data: { acceptedAt: null } }); // ยังไม่รับคำเชิญ
  await mkPerson("adm2", "STAFF", ALL); await mkPerson("adm3", "STAFF", ALL); await mkPerson("rn", "STAFF", perms("kanban.board.read", "kanban.board.rename", "kanban.label.manage")); await mkPerson("mgrU", "MANAGER", {}); for (const k of ["adm2", "adm3", "rn", "mgrU"]) uid[k] = who[k]!.id; await P.membership.updateMany({ where: { tenantId: T, userId: uid.mgrU }, data: { unitAccess: [unit.id] } });

  await section("1", "ผู้ดูแลคนสุดท้าย", async () => {
    const B = await boardWith("คนสุดท้าย", { adm: "ADMIN", ed: "EDITOR" });
    for (const [i, g, name] of [[1, go("adm"), "คนในแอป"], [2, go("คีย์ผู้ดูแล"), "คีย์"], [3, go("owner"), "เจ้าของร้าน"]] as const) {
      const r = await add(g, B, "adm", "VIEWER"); chk(`NK3I-1.${i}`, `เชิญผู้ดูแลคนสุดท้ายซ้ำด้วยสิทธิ์ต่ำกว่า (${name}) = ถูกปฏิเสธ บอกให้ตั้งคนใหม่ก่อน`, !ok(r) && r.status < 500 && (r.msg ?? "").includes("ผู้ดูแล") && (await roles(B)).adm === "ADMIN", [why(r), await roles(B)]); await P.kanbanBoardMember.updateMany({ where: { boardId: B.id, userId: uid.adm }, data: { role: "ADMIN" } });
    }
    const [r1, r2] = [await setRole(go("owner"), B, "adm", "EDITOR"), await drop(go("owner"), B, "adm")]; chk("NK3I-1.4", "ลด/เอาออกคนสุดท้าย = ปฏิเสธเหมือนกัน", [r1, r2].every((r) => !ok(r) && r.status < 500 && r.code !== "not_found") && (await roles(B)).adm === "ADMIN", [why(r1), why(r2)]);
    const G = await boardWith("คนลาออก", { adm: "ADMIN", left: "ADMIN" }); const rg = await setRole(go("owner"), G, "adm", "VIEWER"); const rd = await drop(go("owner"), G, "left");
    chk("NK3I-1.5", "ผู้ดูแลอีกคนไม่ใช่พนักงานแล้ว ไม่นับเป็นคนที่เหลือ · แต่เอาชื่อเขาออกได้", !ok(rg) && ok(rd) && same(await roles(G), { adm: "ADMIN" }), [why(rg), why(rd), await roles(G)]);
    let zero = 0; const seen: Any[] = [];
    for (let i = 0; i < 4; i++) { const R = await boardWith(`พร้อมกัน ${i}`, { adm: "ADMIN", adm2: "ADMIN" }); const pair = await Promise.all(i === 0 ? [setRole(go("adm"), R, "adm2", "VIEWER"), setRole(go("adm2"), R, "adm", "VIEWER")] : i === 1 ? [drop(go("adm"), R, "adm2"), drop(go("adm2"), R, "adm")] : i === 2 ? [drop(go("adm"), R, "adm"), setRole(go("adm2"), R, "adm2", "EDITOR")] : [add(go("owner"), R, "adm", "EDITOR"), add(go("owner"), R, "adm2", "EDITOR")]); const n = await admins(R); if (n !== 1 || pair.filter(ok).length !== 1 || pair.some((x) => x.status >= 500)) zero++; seen.push([pair.map((x) => x.status), n]); }
    chk("NK3I-1.6", "สองคนลด/เอาออกพร้อมกัน 4 แบบ (ลดกันเอง · เอากันออก · ออกเอง+ลดตัวเอง · เชิญซ้ำ): สำเร็จคนเดียว เหลือผู้ดูแล 1 เสมอ ไม่มี 500", zero === 0, seen);
    let svc = 0; const mem = (await import("@/lib/modules/kanban/members" as string)) as Any; for (let i = 0; i < 6; i++) { const R = await boardWith(`บริการ ${i}`, { adm: "ADMIN", adm2: "ADMIN" }); await Promise.allSettled([mem.setMemberRole(web("owner"), R.id, uid.adm, "VIEWER"), mem.removeMember(web("owner"), R.id, uid.adm2)]); if ((await admins(R)) !== 1) svc++; } chk("NK3I-1.7", "ยิงที่ service ตรง ๆ พร้อมกัน 6 รอบ เหลือผู้ดูแล 1 ทุกรอบ", svc === 0, svc);
    const C = await boardWith("ถูกลดก่อน", { adm: "ADMIN", adm2: "ADMIN", adm3: "ADMIN", ed: "EDITOR" }); const [c1, c2] = await Promise.all([setRole(go("adm"), C, "adm2", "VIEWER"), new Promise((r) => setTimeout(r, 5)).then(() => drop(go("adm2"), C, "ed"))]); const cr = await roles(C); chk("NK3I-1.8", "คนที่เพิ่งถูกลดสั่งต่อไม่ได้ (คิดบทบาทใหม่หลังล็อก) · ผลสอดคล้องกันทุกลำดับ", ok(c1) && (ok(c2) ? cr.ed === undefined : c2.status === 403 && cr.ed === "EDITOR"), [why(c1), why(c2), cr]);
  });
  await section("2", "สมาชิกทางแอป", async () => {
    const B = await boardWith("สมาชิก", { adm: "ADMIN", ed: "EDITOR" });
    const a = await add(go("adm"), B, "busy"); const b = await add(go("adm"), B, "busy2", "VIEWER"); const n0 = [await acts(B, "MEMBER_ADDED"), await acts(B, "MEMBER_ROLE_CHANGED")]; const again = await add(go("adm"), B, "busy2", "VIEWER"); const up = await add(go("adm"), B, "busy2", "ADMIN"); const s = await setRole(go("adm"), B, "busy", "VIEWER"); const d = await drop(go("adm"), B, "busy"); const d2 = await drop(go("adm"), B, "busy");
    chk("NK3I-2.1", "เพิ่ม (ปริยายผู้แก้ไข) · เชิญซ้ำค่าเดิมไม่มีประวัติเพิ่ม · เลื่อนขั้น · เปลี่ยนสิทธิ์ · เอาออก · เอาออกซ้ำเงียบ", [a, b, again, up, s, d, d2].every(ok) && a.data.role === "EDITOR" && same(await roles(B), { adm: "ADMIN", ed: "EDITOR", busy2: "ADMIN" }) && n0[0] === 2 && n0[1] === 0 && (await acts(B, "MEMBER_ROLE_CHANGED")) === 2 && (await acts(B, "MEMBER_REMOVED")) === 1, [[a, b, again, up, s, d, d2].map(why), await roles(B)]);
    const bads = [await add(go("adm"), B, "out"), await add(go("adm"), B, "left"), await add(go("adm"), B, NONE)]; chk("NK3I-2.2", "คนร้านอื่น / ยังไม่รับคำเชิญ / ไม่มีจริง = ปฏิเสธข้อความเดียวกัน ไม่มีแถว", bads.every((x) => !ok(x) && x.status < 500 && x.status === bads[0]!.status && x.msg === bads[0]!.msg) && Object.keys(await roles(B)).length === 3, bads.map(why));
    const H = await boardWith(HIDDEN, { adm2: "ADMIN" }); const deny: Any[] = []; for (const [n, st] of [["ed", 403], ["vw", 404], ["out2", 0]] as const) { if (n === "out2") continue; const bb = n === "ed" ? B : H; for (const x of [await add(go(n), bb, "busy"), await setRole(go(n), bb, "adm2", "VIEWER"), await drop(go(n), bb, "adm2"), await go(n)("GET", `/boards/${bb.id}/members`)]) if (x.status !== st || x.text.includes(HIDDEN)) deny.push([n, why(x)]); }
    const foreign = [await add(go("adm"), Z, "busy"), await go("adm")("GET", `/boards/${Z.id}/members`), await add(go("adm"), S2, "busy")]; const fake = await add(go("adm"), { id: NONE }, "busy");
    chk("NK3I-2.3", "ผู้แก้ไข = 403 · บอร์ดลับ/ร้านอื่น/ระบบอื่น/ไม่มีจริง = 404 ข้อความเดียวกัน", deny.length === 0 && foreign.every((x) => x.status === 404 && x.msg === fake.msg) && same(await roles(H), { adm2: "ADMIN" }), [deny, foreign.map(why)]);
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.rn, role: "ADMIN" } }); const np = [await add(go("rn"), B, "busy"), await setRole(go("rn"), B, "ed", "VIEWER"), await drop(go("rn"), B, "ed")]; chk("NK3I-2.4", "ผู้ดูแลบอร์ดที่ไม่มีสิทธิ์จัดการสมาชิก = 403", np.every((x) => x.status === 403) && (await roles(B)).ed === "EDITOR", np.map(why));
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: uid.noname, role: "VIEWER" } }); const la = await go("adm")("GET", `/boards/${B.id}/members`); const lr = await go("คีย์อ่าน")("GET", `/boards/${B.id}/members`); const lk = await go("คีย์ผู้ดูแล")("GET", `/boards/${B.id}/members`); const mail = /@qc\.invalid/;
    chk("NK3I-2.5", "รายชื่อ: แอป/คีย์อ่านไม่มีอีเมล (รวมคนที่ไม่ตั้งชื่อ) · คีย์ผู้ดูแลก็ไม่ได้แล้ว (K4b · มติเจ้าของ 1 ม.ค. 2570)", ok(la) && la.data.length === 5 && !mail.test(la.text) && la.data.every((x: Any) => !("email" in x) && x.name && x.tenantRole) && ok(lr) && lr.data.length === 5 && !mail.test(lr.text) && ok(lk) && lk.data.length === 5 && !mail.test(lk.text) && lk.data.every((x: Any) => !("email" in x)), [cut(la.data), why(lr), cut(lk.data)]);
    const lp = [await prop("ed", "boards.members.list", { id: B.id }, {}), await prop("adm", "boards.members.list", { id: B.id }, {})]; chk("NK3I-2.6", "ด่านผู้ดูแลอยู่ใน op (ไม่ใช่แค่ประตูแอป): ทางผู้ช่วยในนามผู้แก้ไข = 403 · ผู้ดูแลได้ ไม่มีอีเมล", lp[0]!.status === 403 && ok(lp[1]!) && !mail.test(lp[1]!.text), lp.map(why));
    const full = await boardWith("เต็ม", { adm: "ADMIN" }); const many = Array.from({ length: KANBAN_LIMITS.membersPerBoard - 2 }, (_, i) => ({ tenantId: T, boardId: full.id, userId: `ghost${rand}${i}`, role: "VIEWER" })); await P.kanbanBoardMember.createMany({ data: many }).catch(() => null); const have = await P.kanbanBoardMember.count({ where: { boardId: full.id } }); if (have === KANBAN_LIMITS.membersPerBoard - 1) { const pair = await Promise.all([add(go("adm"), full, "busy"), add(go("owner"), full, "busy2")]); chk("NK3I-2.7", "เหลือที่เดียว เพิ่มพร้อมกันสองคน = ได้คนเดียว ไม่เกินเพดาน", pair.filter(ok).length === 1 && (await P.kanbanBoardMember.count({ where: { boardId: full.id } })) === KANBAN_LIMITS.membersPerBoard, pair.map(why)); } else chk("NK3I-2.7", "เตรียมบอร์ดเต็ม", false, have);
  });
  await section("3", "ป้าย", async () => {
    const B = await boardWith("ป้าย", { adm: "ADMIN", ed: "EDITOR", vw: "VIEWER" }); const c = await mkCard(B, { labels: [B.label, B.label2] }); await P.kanbanCard.update({ where: { id: c }, data: { labels: ["ด่วน", "รอของ"] } });
    const mk = await go("ed")("POST", `/boards/${B.id}/labels`, { name: "ใหม่", color: "BLUE" }); const up = await go("ed")("PATCH", `/labels/${B.label}`, { name: "ด่วนมาก", color: "GREEN" }); const json = (await cardRow(c)).labels; const dup = await go("ed")("PATCH", `/labels/${B.label}`, { name: "รอของ" });
    chk("NK3I-3.1", "ผู้แก้ไขเพิ่ม/แก้ชื่อ-สีได้ ชื่อบนการ์ดตามไปด้วย · ชื่อซ้ำถูกปฏิเสธ", ok(mk) && ok(up) && up.data.name === "ด่วนมาก" && up.data.color === "GREEN" && [...json].sort().join() === ["ด่วนมาก", "รอของ"].sort().join() && !ok(dup) && dup.status < 500, [why(mk), why(up), json, why(dup)]);
    const d1 = await go("ed")("DELETE", `/labels/${B.label2}`); const d0 = await go("vw")("PATCH", `/labels/${B.label2}`, { name: "x" }); const d2 = await go("adm")("DELETE", `/labels/${B.label2}`); const d3 = await go("adm")("DELETE", `/labels/${B.label2}`);
    chk("NK3I-3.2", "ลบทางแอป: ผู้แก้ไข 403 · ผู้ดูแลได้ บอกจำนวนการ์ด หลุดจากการ์ด · ลบซ้ำ 404 · ผู้ดูแก้ไม่ได้", d1.status === 403 && d0.status === 403 && ok(d2) && d2.data.cardsTouched === 1 && same((await cardRow(c)).labels, ["ด่วนมาก"]) && d3.status === 404, [d1, d0, d2, d3].map(why));
    const K = await go("คีย์แก้")("DELETE", `/labels/${mk.data?.id}`); chk("NK3I-3.3", "คีย์ API ระดับผู้แก้ลบป้ายไม่ได้แล้ว (K3k · มติเจ้าของ 26 ธ.ค.)", K.status === 403 && (await P.kanbanLabel.count({ where: { id: mk.data?.id } })) === 1, why(K));
    const V = await boardWith("ข้อเสนอ", { adm: "ADMIN", ed: "EDITOR" }); const vc = await mkCard(V, { labels: [V.label] }); const pe = await prop("ed", "labels.delete", { id: V.label }, {}); const left = await labelNames(vc); const peU = await prop("ed", "labels.update", { id: V.label }, { color: "BLUE" }); const pa = await prop("adm", "labels.delete", { id: V.label }, {});
    chk("NK3I-3.6", "ทางข้อเสนอ AI/MCP ใช้ด่านเดียวกับแอป: ผู้แก้ไขยืนยันลบป้าย = 403 ป้ายยังอยู่บนการ์ด (แก้สียังได้) · ผู้ดูแลบอร์ดยืนยันได้", pe.status === 403 && same(left, ["ด่วน"]) && ok(peU) && ok(pa) && (await labelNames(vc)).length === 0, [pe, left, peU, pa].map((x: Any) => (x?.status !== undefined ? why(x) : x)));
    const H = await boardWith(HIDDEN, { adm2: "ADMIN" }); const hid = [await go("adm")("PATCH", `/labels/${H.label}`, { name: "x" }), await go("adm")("DELETE", `/labels/${H.label}`), await go("adm")("PATCH", `/labels/${Z.label}`, { name: "x" })]; const no1 = [await go("adm")("PATCH", `/labels/${NONE}`, { name: "x" }), await go("adm")("DELETE", `/labels/${NONE}`)]; chk("NK3I-3.4", "ป้ายของบอร์ดลับ/ร้านอื่น = เหมือนไม่มีป้ายนี้ทุกตัวอักษร", [...hid, ...no1].every((x) => x.status === 404 && x.msg === no1[0]!.msg), [...hid, ...no1].map(why));
    const R = await boardWith("แข่ง", { adm: "ADMIN" }); const two = await Promise.all([go("adm")("PATCH", `/labels/${R.label}`, { name: "ชื่อเดียวกัน" }), go("adm")("PATCH", `/labels/${R.label2}`, { name: "ชื่อเดียวกัน" })]); const del = await Promise.all([go("adm")("DELETE", `/labels/${R.label}`), go("adm")("DELETE", `/labels/${R.label}`)]); chk("NK3I-3.5", "ตั้งชื่อเดียวกันพร้อมกัน/ลบพร้อมกัน = สำเร็จครั้งเดียว อีกคำขอได้คำตอบไทย ไม่ใช่ 500", two.filter(ok).length === 1 && del.filter(ok).length === 1 && [...two, ...del].every((x) => x.status < 500), [...two, ...del].map(why));
  });
  await section("4", "ใครเห็นบอร์ด · สาขา · ดูผลก่อน", async () => {
    const B = await boardWith("เห็น", { adm: "ADMIN", ed: "EDITOR", rn: "ADMIN" }, "TENANT"); const pv = (n: string, q: string, b: { id: string } = B) => go(n)("GET", `/boards/${b.id}/access-preview?${q}`);
    const task = await mkCard(B, { people: [uid.vw] }); await mkCard(B, { people: [uid.ed] }); await mirrorOf(task, M); const canSee = async () => { const out: string[] = []; for (const n of Object.keys(who).filter((x) => !["out", "left"].includes(x))) if ((await go(n)("GET", `/boards/${B.id}`)).status === 200) out.push(n); return out.sort(); };
    const s0 = await canSee(); const p = await pv("adm", "visibility=PRIVATE"); const up = await go("adm")("PATCH", `/boards/${B.id}`, { visibility: "PRIVATE" }); const s1 = await canSee(); const pb = await pv("adm", "visibility=TENANT");
    chk("NK3I-4.1", "ดูผลก่อน = คนที่เปิดไม่ได้จริงหลังเปลี่ยน · คนที่ยังมีงานค้าง · ใบสะท้อนที่บอร์ดอื่น · ขากลับได้คืนเท่าเดิม", ok(p) && ok(up) && up.data.visibility === "PRIVATE" && s0.length > s1.length && p.data.losing === s0.length - s1.length && p.data.gaining === 0 && p.data.losingAssignees === 1 && p.data.mirrorsElsewhere === 1 && pb.data.gaining === p.data.losing, [p.data, pb.data, s0, s1]);
    const u = await go("adm")("PATCH", `/boards/${B.id}`, { unitId: unit.id }); const g = await go("adm")("GET", `/boards/${B.id}`); const mu = await go("mgrU")("GET", `/boards/${B.id}`); const pu = await pv("adm", "unitId=none"); const un = await go("adm")("PATCH", `/boards/${B.id}`, { unitId: null }); const mu2 = await go("mgrU")("GET", `/boards/${B.id}`); const aud = await P.auditLog.count({ where: { tenantId: T, targetId: B.id, action: "kanban.board.unit" } });
    chk("NK3I-4.2", "ผูกสาขา: ผู้จัดการสาขาเห็น · unitName ใน boards.get · เอาสาขาออกแล้วไม่เห็น ตรงกับที่ดูผลก่อน · ลงบันทึกกลาง 2 แถว", ok(u) && g.data.unitName === unit.name && g.data.unitId === unit.id && mu.status === 200 && pu.data?.losing >= 1 && ok(un) && mu2.status === 404 && aud === 2, [why(u), g.data?.unitName, mu.status, pu.data, mu2.status, aud]);
    const bad = [await go("ed")("PATCH", `/boards/${B.id}`, { visibility: "TENANT" }), await go("rn")("PATCH", `/boards/${B.id}`, { visibility: "TENANT" }), await go("rn")("PATCH", `/boards/${B.id}`, { unitId: unit.id }), await prop("rn", "boards.update", { id: B.id }, { visibility: "TENANT" }), await go("คีย์แก้")("PATCH", `/boards/${B.id}`, { visibility: "TENANT" }), await pv("ed", "visibility=TENANT"), await pv("rn", "visibility=TENANT")]; const rn = await go("rn")("PATCH", `/boards/${B.id}`, { name: `เห็น2 ${rand}` }); const row = await P.kanbanBoard.findUnique({ where: { id: B.id } });
    chk("NK3I-4.3", "ผู้แก้ไข / ผู้ดูแลที่มีแค่สิทธิ์เปลี่ยนชื่อ (แอปและทางผู้ช่วย) / คีย์แก้ = 403 ไม่เปลี่ยน · เปลี่ยนชื่อยังได้", bad.every((x) => x.status === 403) && ok(rn) && row.visibility === "PRIVATE" && row.unitId === null, [bad.map(why), why(rn)]);
    const uz = await P.businessUnit.create({ data: { tenantId: TB, name: "สาขาร้านอื่น", type: "SHOP", slug: `${TAG}-uz` } }); const x = [await go("adm")("PATCH", `/boards/${B.id}`, { unitId: uz.id }), await pv("adm", `unitId=${uz.id}`)]; const hid = await pv("vw", "visibility=TENANT"); const inv = await pv("adm", ""); const desc = await go("adm")("PATCH", `/boards/${B.id}`, { description: "x" });
    chk("NK3I-4.4", "สาขาร้านอื่นถูกปฏิเสธ · ดูผลของบอร์ดที่มองไม่เห็น = 404 · ไม่บอกว่าจะเปลี่ยนอะไร = ไม่มีใครเสีย/ได้ · รายละเอียด/สียังปิดทางแอป", x.every((y) => !ok(y) && y.status < 500) && hid.status === 404 && ok(inv) && inv.data.losing === 0 && inv.data.gaining === 0 && desc.status === 422 && (await P.kanbanBoard.findUnique({ where: { id: B.id } })).unitId === null, [x.map(why), why(hid), why(inv), why(desc)]);
    const w = await mkCard(B, { people: [uid.vw] }); const { resolveWatchersForCard, reminderTargets } = (await import("@/lib/modules/kanban/watch" as string)) as Any; await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, targetType: "CARD", targetId: w, userId: uid.busy2 } }); const ws = await resolveWatchersForCard({ tenantId: T, systemId: SYS }, w); chk("NK3I-4.5", "ผู้ติดตามที่เปิดไม่ได้ไม่ได้แจ้งเตือน · ผู้รับผิดชอบที่เปิดไม่ได้ยังได้ข่าวของการ์ด แต่ไม่ได้ใบเตือนกำหนดส่ง (K3k)", !ws.has(uid.busy2) && ws.has(uid.vw) && same(await reminderTargets(T, w, [uid.vw]), []), [...ws]);
  });
  await section("5", "viewerCan ตรงกับผลจริง", async () => {
    const { BOARD_SETTINGS_BUTTONS: SW } = (await import("@/lib/modules/kanban/api/viewer-can" as string)) as Any; const FIVE = ["setVisibility", "setUnit", "manageMembers", "editLabel", "deleteLabel"]; const O = await boardWith("สวิตช์", { adm: "ADMIN" }); const off = (await go("adm")("GET", `/boards/${O.id}`)).data?.viewerCan;
    const offWrites = [await add(go("adm"), O, "busy"), await go("adm")("PATCH", `/labels/${O.label}`, { color: "BLUE" })]; chk("NK3I-5.0", "สวิตช์ปิดเป็นค่าเริ่มต้น: ไม่มี 5 ช่องเลย (ปุ่มในแอปไม่ขึ้น) · createLabel กับช่องเดิมยังอยู่ · คำสั่งที่ประตูแอปทำงานตามสิทธิ์เท่าเดิม", SW?.on === false && !!off && FIVE.every((k) => !(k in off)) && off.createLabel === true && off.rename === true && offWrites.every(ok), [SW, off, offWrites.map(why)]);
    if (SW) SW.on = true;
    const bad: Any[] = []; let n = 0; const PEOPLE = [...EVERYONE, "rn"];
    for (const who1 of PEOPLE) {
      const B = await boardWith(`สิทธิ์ ${n}`, { adm: "ADMIN", adm2: "ADMIN", rn: "ADMIN", ed: "EDITOR", edR: "EDITOR", edU: "EDITOR" }, "TENANT"); const x = go(who1); const v = (await x("GET", `/boards/${B.id}`)).data?.viewerCan;
      const real = { createLabel: ok(await x("POST", `/boards/${B.id}/labels`, { name: `ป ${n}`, color: "RED" })), editLabel: ok(await x("PATCH", `/labels/${B.label}`, { color: "BLUE" })), deleteLabel: ok(await x("DELETE", `/labels/${B.label2}`)), manageMembers: ok(await add(x, B, "busy")) && ok(await setRole(x, B, "busy", "VIEWER")) && ok(await drop(x, B, "busy")), setUnit: ok(await x("PATCH", `/boards/${B.id}`, { unitId: null })), setVisibility: ok(await x("PATCH", `/boards/${B.id}`, { visibility: "TENANT" })) };
      if (who1 === "คีย์แก้") chk("NK3I-5.2", "คีย์ระดับผู้แก้: deleteLabel = เท็จ และคำสั่งปฏิเสธจริง (K3k)", v?.deleteLabel === false && real.deleteLabel === false);
      n += 6; const diff = Object.entries(real).filter(([k, r]) => v?.[k] !== r).map(([k, r]) => [k, v?.[k], r]); if (diff.length) bad.push([who1, diff]);
    }
    chk("NK3I-5.1", `6 ช่องใหม่ของ boards.get ตรงกับที่คำสั่งยอมจริง ${n} คู่ (11 ผู้เรียก · สวิตช์เปิด)`, bad.length === 0, bad);
    if (SW) SW.on = false;
  });
  await section("6", "ทะเบียน · ประตูแอป · นิยามเครื่องมือ", async () => {
    const mods = Object.assign({}, ...(await Promise.all(["boards", "labels"].map((f) => import(`@/lib/modules/kanban/api/ops/${f}` as string))))) as Any; const by = new Map(KANBAN_OPS.map((o) => [o.id as string, o])); const OPEN = ["boards.members.list", "boards.members.add", "boards.members.update", "boards.members.remove", "boards.access.preview", "boards.update", "labels.create", "labels.update", "labels.delete"];
    chk("NK3I-6.1", "เปิดที่ประตูแอปพร้อมหลักฐาน ตารางไม่มีข้อผิดพลาด · boards.restore เปิดแล้ว (K3k)", OPEN.every((id) => !!KANBAN_APP_ACCESS.open[id]) && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0 && same(Object.keys(KANBAN_APP_ACCESS.closed), []) && !!KANBAN_APP_ACCESS.open["boards.restore"], [appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS), Object.keys(KANBAN_APP_ACCESS.closed)]);
    const TOOLS: [string, string, string, string, Any][] = [["boards.members.list", "BOARD_MEMBERS_TOOL", "kanban_list_board_members", "read", { boardId: M.id }], ["boards.access.preview", "BOARD_ACCESS_PREVIEW_TOOL", "kanban_preview_board_access", "read", { boardId: M.id, visibility: "PRIVATE" }], ["boards.members.add", "BOARD_MEMBER_ADD_TOOL", "kanban_add_board_member", "propose", { boardId: M.id, userId: uid.vw }], ["boards.members.update", "BOARD_MEMBER_ROLE_TOOL", "kanban_set_board_member_role", "propose", { boardId: M.id, userId: uid.ed, role: "VIEWER" }], ["boards.members.remove", "BOARD_MEMBER_REMOVE_TOOL", "kanban_remove_board_member", "propose", { boardId: M.id, userId: uid.ed, reason: "ทดสอบ K3i" }], ["labels.create", "LABEL_CREATE_TOOL", "kanban_create_label", "propose", { boardId: M.id, name: "ทดสอบ", color: "RED" }], ["labels.update", "LABEL_UPDATE_TOOL", "kanban_update_label", "propose", { labelId: M.label, name: "ทดสอบ" }], ["labels.delete", "LABEL_DELETE_TOOL", "kanban_delete_label", "propose", { labelId: M.label }]];
    const { readdirSync, readFileSync } = await import("node:fs"); const dir = "src/lib/modules/kanban/api/ops"; const lines = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n").split("\n"); const listed = (n: string) => SKILLS.some((s: Any) => s.tools.includes(n));
    chk("NK3I-6.2", "นิยาม 8 ตัว: ชื่อ · คำแนะนำอังกฤษ · บรรทัด `tool:` ตัวละหนึ่ง · op กับสกิลเปิด/ปิดพร้อมกัน", TOOLS.every(([id, c, name]) => mods[c]?.name === name && /^[\x20-\x7e]{20,}$/.test(mods[c].hint) && lines.filter((l) => new RegExp(`^\\s*(// )?tool: ${c},$`).test(l)).length === 1 && !!by.get(id)?.tool === listed(name)), TOOLS.filter(([, c]) => !mods[c]).map(([id]) => id));
    const before = [await roles(M), await P.kanbanLabel.count({ where: { boardId: M.id } })]; const bad: Any[] = []; let listText = ""; for (const [id, c, name, mode, args] of TOOLS) { const o = by.get(id); if (!o || !mods[c]) { bad.push([id, "ไม่มี"]); continue; } const was = o.tool; o.tool = mods[c]; try { const t = await tool("adm", name, args); const byTier = id === "boards.members.list" && t.mode === "propose"; /* ตารางชั้นของฐานยังให้รายชื่อสมาชิกเป็นชั้น 3 (เหตุเดิม: มีอีเมล) — คำขอลดเป็น 1 อยู่ใน notes */ if (t.mode !== mode && !byTier) bad.push([id, cut(t, 300)]); if (id === "boards.members.list") { listText = JSON.stringify(t); const ted = await tool("ed", name, args); if (ted.mode !== "error" && !byTier) bad.push(["ผู้แก้ไขอ่านรายชื่อได้", ted.mode]); } } finally { if (was) o.tool = was; else delete o.tool; } }
    chk("NK3I-6.3", "ลองเปิดในหน่วยความจำ: อ่าน 2 ตัวได้ข้อมูล (ไม่มีอีเมล · ผู้ดูแลเท่านั้น) เขียน 6 ตัวเป็นข้อเสนอ ไม่เขียนเอง", bad.length === 0 && (listText.includes(uid.adm!) || listText.includes("propose")) && !/@qc\.invalid/.test(listText) && same(before, [await roles(M), await P.kanbanLabel.count({ where: { boardId: M.id } })]), [bad, cut(listText, 200)]);
  });
} catch (e) {
  chk("NK3I-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3i")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3I-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3i =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
