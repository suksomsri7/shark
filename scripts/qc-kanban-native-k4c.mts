// QC — บอร์ดงาน ใบ K4c: คีย์ API/MCP เห็นและทำได้กับบอร์ดลับเท่าที่คนออกคีย์เห็น ทุกคำสั่ง (ยกเลิก D18)
// เกณฑ์: ledger/native-plan/kanban-briefs/K4c.md · ตารางสำรวจ: K4c-notes.md · ร้านชั่วคราว `SEC-K4C-*` สร้างเองลบเอง ไม่แตะร้าน seed · ไม่มีวันที่ตายตัว
// P = บอร์ดลับที่คนออกคีย์ X ไม่อยู่ · Q = บอร์ดลับที่ X เป็นผู้ดูแล · R = บอร์ดที่ทั้งร้านเห็น · รหัสข้อที่ลงท้าย `-d` = เขียนตามคำแนะนำ ยังรอเจ้าของตัดสิน
// รัน: bash <kfix>/scripts/studio-run.sh --vps --shared --db-wait 600 qc qc-kanban-native-k4c · เฉพาะหัวข้อ: K4C_ONLY=1,2
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/ที่เก็บไฟล์ถูกดัก
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: Any) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
  if (/resend\.com|bunny|b-cdn|example\.invalid/.test(u)) return new Response("{}", { status: 503 });
  return realFetch(url as Any, o);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const DB = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 500) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act, 900)}`}`);
};
const ONLY = process.env.K4C_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  const t = Date.now();
  try { await run(); } catch (e) { chk(`NK4C-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-400)} ${e.stack?.split("\n").filter((l) => l.includes("k4c")).slice(0, 2).join(" ")}` : e); }
  await tidy.run();
  console.log(`  (${Math.round((Date.now() - t) / 1000)} วิ)`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k4c-${rand}`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
/** รหัสรูปเดียวกับของจริง (25 ตัว ขึ้นต้น c) */
const newId = () => `c${Array.from(randomBytes(24), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("")}`;
/** ทำงานพร้อมกันไม่เกิน n */
/** งานเก็บของที่แต่ละหัวข้อสร้าง — หัวข้อถัดไปต้องไม่เจอของค้าง (รายการรวมจะถูกตัดหน้าแล้วเขียวปลอม) */
const tidy: { run: () => Promise<void> } = { run: async () => {} };
const pool = async <T, R>(items: readonly T[], n: number, run: (x: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await run(items[k]!); } }));
  return out;
};
type Res = { status: number; data: Any; code?: string; msg?: string; text: string };
const ok2 = (r: Res) => r.status >= 200 && r.status < 300;

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const AU = (await import("@/lib/modules/kanban/automation" as string)) as Any;

  // ═══ ร้าน · คน · คีย์ ═══
  const T = (await DB.tenant.create({ data: { name: `SEC-K4C ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const A = { tenantId: T, systemId: SYS };
  const U1 = (await DB.businessUnit.create({ data: { tenantId: T, name: `สาขา ${rand}`, type: "SHOP", slug: `${TAG}-u1` } })).id as string;
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const uid = {} as Record<string, string>, tok = {} as Record<string, string>;
  const mk = async (k: string, o: { role?: string; permissions?: Any; unitAccess?: string[] } = {}) => {
    const u = (await DB.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name: `คน${k} ${rand}` } })).id as string; USERS.push(u); uid[k] = u;
    await DB.membership.create({ data: { userId: u, tenantId: T, role: o.role ?? "STAFF", permissions: o.permissions ?? ALL, unitAccess: o.unitAccess ?? [], acceptedAt: new Date() } });
    tok[k] = (await issueMobileToken(u, { userAgent: TAG })).token;
  };
  await mk("own", { role: "OWNER", permissions: {} });
  await mk("adm"); // ผู้ดูแลของทุกบอร์ดลับ P และ Q
  await mk("x"); // คนออกคีย์: ผู้ดูแลของ Q · ไม่อยู่ใน P
  await mk("y"); // คนออกคีย์ที่จะถูกถอด/ลดสิทธิ์/ออกจากร้าน
  await mk("ed"); await mk("new"); await mk("mgr", { role: "MANAGER", unitAccess: [U1] });
  const RAW: Record<string, string> = {}, keyId: Record<string, string> = {};
  const key = async (name: string, bundle: string, by: string | null) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${name}`, { scopes: expandBundles([bundle]), systemId: SYS, ...(by ? { createdById: uid[by] } : {}) }); KEY_IDS.push(k.id); keyId[name] = k.id; RAW[name] = k.rawKey as string; };
  for (const [n, b, by] of [["X", "admin", "x"], ["x:edit", "edit", "x"], ["x:read", "read", "x"], ["own:key", "admin", "own"], ["y:key", "admin", "y"], ["mgr:key", "admin", "mgr"], ["null", "admin", null], ["null:read", "read", null]] as const) await key(n, `kanban-${b}`, by);
  await DB.apiKey.updateMany({ where: { id: { in: KEY_IDS } }, data: { mcpEnabledAt: new Date() } });

  // ลองตัวข้อสอบก่อนมีโค้ด: `K4C_AS=person` = X เรียกทางประตูแอปแทนคีย์ (คนถูกกรองอยู่แล้ววันนี้) ⇒ ข้อที่ยังแดงคือข้อที่ด่านรวมไม่ครอบ หรือข้อสอบเขียนผิด · ใช้กับหัวข้อ 1 2 3 5
  if (process.env.K4C_AS === "person") { delete RAW.X; tok.X = tok.x!; uid.X = uid.x!; }
  let seq = 0;
  /** `who` = ชื่อคีย์ (REST) หรือชื่อคน (ประตูแอป) */
  const go = async (who: string, method: string, path: string, body?: unknown): Promise<Res> => {
    await DB.chatRateBucket.deleteMany({ where: { key: { contains: RAW[who] ? keyId[who] : uid[who] } } });
    const headers: Record<string, string> = { authorization: `Bearer ${RAW[who] ?? tok[who]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("?")[0]!.split("/").filter(Boolean);
    const r: Response = RAW[who] ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* CSV */ }
    if (r.status === 429) throw new Error(`ชนเพดานคำขอ ${who} ${method} ${path} — ผลเทียบใช้ไม่ได้`);
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };

  // ═══ ชุดข้อมูลของบอร์ดหนึ่งใบ ═══
  const SECRET = `ลับเฉพาะ${rand}`; // ทุกชื่อ/ข้อความในบอร์ด P มีคำนี้
  const KEYS = ["board", "col", "col2", "colX", "colA", "card", "card2", "cardDone", "cardA", "label", "label2", "field", "list", "item", "item2", "comment", "att", "link", "rule", "button", "view", "myView", "tpl", "inbox"] as const;
  type Bag = Record<(typeof KEYS)[number], string>;
  const bagOf = (): Bag => Object.fromEntries(KEYS.map((k) => [k, newId()])) as Bag;
  const word = { P: SECRET, Q: `งานคิว${rand}`, R: `งานร้าน${rand}` } as const;
  const now = Date.now();
  const made: Bag[] = [];
  /** สร้างหลายบอร์ดในคราวเดียว (หนึ่งคำสั่งต่อตาราง) */
  const build = async (kind: "P" | "Q" | "R", n: number, o: { archived?: boolean } = {}): Promise<Bag[]> => {
    const w = word[kind]; const bags = Array.from({ length: n }, bagOf); made.push(...bags); const at = { tenantId: T, systemId: SYS };
    const rows = (f: (b: Bag, i: number) => Any[]) => bags.flatMap(f);
    const put = async (model: string, f: (b: Bag, i: number) => Any[]) => { const data = rows(f); for (let i = 0; i < data.length; i += 500) await DB[model].createMany({ data: data.slice(i, i + 500) }); };
    await put("kanbanBoard", (b) => [{ id: b.board, ...at, name: `${w} บอร์ด`, description: w, visibility: kind === "R" ? "TENANT" : "PRIVATE", cardNoSeq: 50, createdById: uid.adm, emailKey: kind === "P" ? `k4c${randomBytes(6).toString("hex")}` : null, ...(o.archived ? { status: "ARCHIVED", archivedAt: new Date(now - DAY) } : {}) }]);
    await Promise.all([
      put("kanbanColumn", (b) => ([["col", "รอทำ", "a0", {}], ["col2", "เสร็จ", "a1", { isDoneColumn: true }], ["colX", "ว่าง", "a2", {}], ["colA", "เก่า", "a3", { status: "ARCHIVED", archivedAt: new Date(now - DAY) }]] as const).map(([k, name, position, x]) => ({ id: b[k], ...at, boardId: b.board, name: `${w} ${name}`, position, ...x }))),
      put("kanbanBoardMember", (b) => (kind === "R" ? ["adm", "ed"] : kind === "Q" ? ["adm", "x", "y", "ed"] : ["adm", "ed"]).map((u) => ({ tenantId: T, boardId: b.board, userId: uid[u], role: u === "ed" ? "EDITOR" : "ADMIN" }))),
      put("kanbanLabel", (b) => [{ id: b.label, ...at, boardId: b.board, name: `${w} ป้าย`.slice(0, 40), color: "RED" }, { id: b.label2, ...at, boardId: b.board, name: `${w} ป้ายสอง`.slice(0, 40), color: "BLUE", sortOrder: 1 }]),
      put("kanbanCustomField", (b) => [{ id: b.field, tenantId: T, boardId: b.board, name: `${w} ช่อง`.slice(0, 60), type: "TEXT", showOnCard: true }]),
      put("kanbanBoardView", (b) => [{ id: b.view, ...at, boardId: b.board, name: `${w} มุมมอง`, scope: "BOARD", config: { view: "table" } }, { id: b.myView, ...at, boardId: b.board, ownerUserId: uid.x, name: `${w} ของฉัน`, scope: "PRIVATE", config: { view: "table" } }]),
      put("kanbanCardTemplate", (b) => [{ id: b.tpl, ...at, boardId: b.board, name: `${w} แม่แบบ`, title: w, description: w }]),
      put("automationRule", (b) => [
        { id: b.rule, ...at, boardId: b.board, name: `${w} กฎ`, event: "kanban.card.created", kind: "RULE", actionType: "NOTIFY", scope: "KANBAN", conditions: [], actions: [{ type: "move_column", params: { columnId: b.colX } }] },
        { id: b.button, ...at, boardId: b.board, name: `${w} ปุ่ม`, event: "", kind: "CARD_BUTTON", actionType: "NOTIFY", scope: "KANBAN", conditions: [], actions: [{ type: "add_label", params: { labelId: b.label2 } }] },
      ]),
      put("kanbanInboxItem", (b) => [{ id: b.inbox, ...at, ownerUserId: uid.x, title: `จด ${rand}` }]),
    ]);
    // กำหนดส่งเลยมา 36 ชม. — จำนวนวันที่เลยไม่เปลี่ยนระหว่างรัน
    const late = { dueAt: new Date(now - 36 * HOUR), startAt: new Date(now - 60 * HOUR) };
    await put("kanbanCard", (b) => [
      { id: b.card, ...at, boardId: b.board, columnId: b.col, title: `${w} หนึ่ง`, description: w, position: "a0", cardNo: 1, labels: [`${w} ป้าย`.slice(0, 40)], assigneeUserId: uid.x, createdById: uid.adm, ...late },
      { id: b.card2, ...at, boardId: b.board, columnId: b.col, title: `${w} สอง`, position: "a1", cardNo: 2, createdById: uid.adm },
      { id: b.cardDone, ...at, boardId: b.board, columnId: b.col2, title: `${w} เสร็จ`, position: "a0", cardNo: 3, completedAt: new Date(now - HOUR), assigneeUserId: uid.x, createdById: uid.adm },
      { id: b.cardA, ...at, boardId: b.board, columnId: b.col, title: `${w} เก่า`, position: "a2", cardNo: 4, status: "ARCHIVED", archivedAt: new Date(now - DAY), archivedById: uid.adm, createdById: uid.adm },
    ]);
    await Promise.all([
      put("kanbanCardAssignee", (b) => [[b.card, "x"], [b.cardDone, "x"], [b.card2, "ed"]].map(([cardId, k]) => ({ cardId, userId: uid[k!], tenantId: T }))),
      put("kanbanCardLabel", (b) => [{ cardId: b.card, labelId: b.label, tenantId: T }]),
      put("kanbanChecklist", (b) => [{ id: b.list, tenantId: T, cardId: b.card, title: `${w} ขั้นตอน`, position: "a0" }]),
      put("kanbanComment", (b) => [{ id: b.comment, tenantId: T, cardId: b.card, authorUserId: uid.x, body: `${w} ความเห็น`, mentions: [] }]),
      put("kanbanAttachment", (b) => [{ id: b.att, tenantId: T, cardId: b.card, fileId: `${TAG}-${b.att}`, name: `${w}.png`, contentType: "image/png", bytes: 10, uploadedById: uid.adm }]),
      put("kanbanCardLink", (b) => [{ id: b.link, ...at, cardId: b.card, linkType: "URL", linkId: "https://example.invalid/a", label: w }]),
      put("kanbanActivity", (b) => [{ tenantId: T, boardId: b.board, cardId: b.card, actorUserId: uid.adm, type: "CARD_UPDATED", data: { fields: ["title"] } }]),
      put("kanbanWatcher", (b) => ([["CARD", b.card2], ["COLUMN", b.col], ["BOARD", b.board]] as const).map(([targetType, targetId]) => ({ ...at, targetType, targetId, userId: uid.x }))),
      put("kanbanBoardStar", (b) => [{ boardId: b.board, userId: uid.x, tenantId: T }]),
      put("automationRun", (b) => [{ tenantId: T, ruleId: b.rule, boardId: b.board, cardId: b.card, status: "OK", detail: w }]),
    ]);
    await put("kanbanChecklistItem", (b) => [{ id: b.item, tenantId: T, checklistId: b.list, text: `${w} ขั้นหนึ่ง`, position: "a0", assigneeUserId: uid.x }, { id: b.item2, tenantId: T, checklistId: b.list, text: `${w} ขั้นสอง`, position: "a1" }]);
    return bags;
  };
  /** แทนรหัสของชุดข้อมูลด้วยชื่อช่อง เพื่อเทียบของจริงกับรหัสสุ่มได้ทุกไบต์ · เหลือต่างได้แค่เลขคำขอ */
  const norm = (r: Res, ...bags: (Bag | undefined)[]): string => {
    let t = r.text.replace(/"requestId":"[^"]*"/, '"requestId":"-"');
    bags.forEach((b, i) => { if (b) for (const k of KEYS) t = t.split(b[k]).join(`<${i}:${k}>`); });
    return `${r.status} ${t}`;
  };
  /** เทียบผลของคำสั่งที่เขียนสำเร็จบนคนละบอร์ด: ตัดรหัสใหม่ เวลา ลำดับ */
  const loose = (s: string) => s.replace(/\bc[a-z0-9]{24}\b/g, "<id>").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<t>").replace(/"(position|cardNo|sortOrder|contentVersion)":("[^"]*"|\d+|null)/g, '"$1":-');
  const leaks = (r: Res | string, ...bags: Bag[]) => { const t = typeof r === "string" ? r : r.text; return t.includes(SECRET) || bags.some((b) => KEYS.some((k) => k !== "inbox" && t.includes(b[k]))); };
  /** สภาพของบอร์ดชุดหนึ่งทุกตาราง */
  const dump = async (bags: Bag[]) => {
    const boards = bags.map((b) => b.board), cards = { card: { boardId: { in: boards } } };
    const q = (m: string, where: Any, orderBy: Any = { id: "asc" }) => DB[m].findMany({ where, orderBy });
    return JSON.stringify(await Promise.all([
      q("kanbanBoard", { id: { in: boards } }), q("kanbanColumn", { boardId: { in: boards } }), q("kanbanCard", { boardId: { in: boards } }), q("kanbanLabel", { boardId: { in: boards } }), q("kanbanCustomField", { boardId: { in: boards } }),
      q("kanbanBoardView", { boardId: { in: boards } }), q("kanbanCardTemplate", { boardId: { in: boards } }), q("automationRule", { boardId: { in: boards } }), q("kanbanChecklist", cards), q("kanbanChecklistItem", { checklist: cards }), q("kanbanComment", cards),
      q("kanbanAttachment", cards), q("kanbanCardLink", cards), q("kanbanActivity", { boardId: { in: boards } }), q("kanbanWatcher", { tenantId: T, targetId: { in: bags.flatMap((b) => [b.board, b.col, b.card, b.card2]) } }),
      q("kanbanBoardMember", { boardId: { in: boards } }, [{ boardId: "asc" }, { userId: "asc" }]), q("kanbanBoardStar", { boardId: { in: boards } }, [{ boardId: "asc" }, { userId: "asc" }]), q("kanbanCardAssignee", cards, [{ cardId: "asc" }, { userId: "asc" }]), q("kanbanCardLabel", cards, [{ cardId: "asc" }, { labelId: "asc" }]),
    ]));
  };
  const iso = (ms: number) => encodeURIComponent(new Date(ms).toISOString());
  const range = `from=${iso(now - 5 * DAY)}&to=${iso(now + 5 * DAY)}`;
  const why = { confirm: true, reason: "ทดสอบ K4c" };
  const rule = (b: Bag, actions?: Any[]) => ({ name: `กฎใหม่ ${rand}`, kind: "RULE", event: "kanban.card.created", actions: actions ?? [{ type: "add_label", params: { labelId: b.label } }] });

  // ═══ ตารางคำสั่งที่ชี้บอร์ดหรือของในบอร์ดด้วยรหัส ═══
  type Call = [path: string, body?: unknown];
  const BY_ID: Record<string, (b: Bag) => Call> = {
    "boards.get": (b) => [`/boards/${b.board}`], "boards.summary": (b) => [`/boards/${b.board}/summary`], "boards.update": (b) => [`/boards/${b.board}`, { color: "GREEN" }],
    "boards.archive": (b) => [`/boards/${b.board}`, why], "boards.restore": (b) => [`/boards/${b.board}/restore`], "boards.star": (b) => [`/boards/${b.board}/star`, { starred: true }],
    "boards.members.list": (b) => [`/boards/${b.board}/members`], "boards.access.preview": (b) => [`/boards/${b.board}/access-preview`], "boards.assignees.list": (b) => [`/boards/${b.board}/assignees`],
    "boards.members.add": (b) => [`/boards/${b.board}/members`, { userId: uid.new, role: "VIEWER" }], "boards.members.update": (b) => [`/boards/${b.board}/members/${uid.ed}`, { role: "VIEWER" }], "boards.members.remove": (b) => [`/boards/${b.board}/members/${uid.ed}`, why],
    "boards.activity": (b) => [`/boards/${b.board}/activity`], "boards.archived": (b) => [`/boards/${b.board}/archive`], "boards.table": (b) => [`/boards/${b.board}/table`], "boards.calendar": (b) => [`/boards/${b.board}/calendar?${range}`],
    "boards.saveAsTemplate": (b) => [`/boards/${b.board}/save-as-template`, { name: `แม่แบบ ${rand}` }], "boards.export.csv": (b) => [`/boards/${b.board}/export`], "boards.timeline": (b) => [`/boards/${b.board}/timeline`],
    "boards.email.get": (b) => [`/boards/${b.board}/email`], "boards.email.enable": (b) => [`/boards/${b.board}/email`], "boards.email.rotate": (b) => [`/boards/${b.board}/email/rotate`, why],
    "boards.watch": (b) => [`/boards/${b.board}/watch`], "boards.unwatch": (b) => [`/boards/${b.board}/watch`],
    "columns.list": (b) => [`/boards/${b.board}/columns`], "columns.create": (b) => [`/boards/${b.board}/columns`, { name: "คอลัมน์ใหม่" }], "columns.update": (b) => [`/columns/${b.col}`, { wipLimit: 9 }], "columns.move": (b) => [`/columns/${b.col}/move`, { afterColumnId: b.colX }],
    "columns.archive": (b) => [`/columns/${b.colX}`, why], "columns.restore": (b) => [`/columns/${b.colA}/restore`], "columns.move-all": (b) => [`/columns/${b.col}/move-all`, { toColumnId: b.colX }], "columns.watch": (b) => [`/columns/${b.col}/watch`], "columns.unwatch": (b) => [`/columns/${b.col}/watch`],
    "cards.list": (b) => [`/boards/${b.board}/cards`], "cards.get": (b) => [`/cards/${b.card}`], "cards.detail": (b) => [`/cards/${b.card}/detail`], "cards.activity": (b) => [`/cards/${b.card}/activity`],
    "cards.create": (b) => [`/boards/${b.board}/cards`, { columnId: b.col, title: "งานใหม่" }], "cards.update": (b) => [`/cards/${b.card}`, { title: "แก้ชื่อ" }], "cards.move": (b) => [`/cards/${b.card}/move`, { toColumnId: b.colX }],
    "cards.moveToBoard": (b) => [`/cards/${b.card}/move-to-board`, { boardId: HOME.board }], "cards.archive": (b) => [`/cards/${b.card}`, why], "cards.restore": (b) => [`/cards/${b.cardA}/restore`], "cards.duplicate": (b) => [`/cards/${b.card}/duplicate`],
    "cards.mirror": (b) => [`/cards/${b.card}/mirror`, { toBoardId: HOME.board }], "cards.complete": (b) => [`/cards/${b.card}/complete`], "cards.reopen": (b) => [`/cards/${b.cardDone}/reopen`], "cards.setDue": (b) => [`/cards/${b.card}/due`, { dueAt: new Date(now + 3 * DAY).toISOString() }],
    "cards.assignees.set": (b) => [`/cards/${b.card}/assignees`, { userIds: [uid.ed] }], "cards.assignees.change": (b) => [`/cards/${b.card}/assignees`, { add: [uid.ed] }], "cards.assignees.add": (b) => [`/cards/${b.card}/assignees`, { userId: uid.ed }], "cards.assignees.remove": (b) => [`/cards/${b.card}/assignees/${uid.x}`],
    "cards.labels.set": (b) => [`/cards/${b.card}/labels`, { labelIds: [b.label2] }], "cards.labels.change": (b) => [`/cards/${b.card}/labels`, { add: [b.label2] }], "cards.labels.add": (b) => [`/cards/${b.card}/labels`, { labelId: b.label2 }], "cards.labels.remove": (b) => [`/cards/${b.card}/labels/${b.label}`],
    "cards.fields.set": (b) => [`/cards/${b.card}/fields/${b.field}`, { value: "ค่าใหม่" }], "cards.recurrence.set": (b) => [`/cards/${b.card}/recurrence`, { rule: "FREQ=WEEKLY;BYDAY=MO" }], "cards.cover": (b) => [`/cards/${b.card}/cover`, { attachmentId: b.att }],
    "cards.bulk": (b) => [`/boards/${b.board}/cards/bulk`, { cardIds: [b.card, b.card2], toColumnId: b.colX }], "cards.bulkArchive": (b) => [`/boards/${b.board}/cards/bulk-archive`, { cardIds: [b.card, b.card2], ...why }], "cards.watch": (b) => [`/cards/${b.card}/watch`], "cards.unwatch": (b) => [`/cards/${b.card2}/watch`],
    "cards.links.list": (b) => [`/cards/${b.card}/links`], "cards.links.add": (b) => [`/cards/${b.card}/links`, { linkType: "URL", linkId: "https://example.invalid/b" }], "cards.links.remove": (b) => [`/cards/${b.card}/links`, { linkRowId: b.link }],
    "labels.list": (b) => [`/boards/${b.board}/labels`], "labels.create": (b) => [`/boards/${b.board}/labels`, { name: "ป้ายใหม่", color: "GREEN" }], "labels.update": (b) => [`/labels/${b.label}`, { color: "GREEN" }], "labels.delete": (b) => [`/labels/${b.label}`],
    "checklists.create": (b) => [`/cards/${b.card}/checklists`, { title: "ชุดใหม่" }], "checklists.update": (b) => [`/checklists/${b.list}`, { title: "ชุดแก้" }], "checklists.delete": (b) => [`/checklists/${b.list}`],
    "checklist-items.create": (b) => [`/checklists/${b.list}/items`, { text: "ขั้นใหม่" }], "checklist-items.update": (b) => [`/checklist-items/${b.item}`, { done: true }], "checklist-items.delete": (b) => [`/checklist-items/${b.item}`], "checklist-items.move": (b) => [`/checklist-items/${b.item}/move`, { afterItemId: b.item2 }],
    "comments.list": (b) => [`/cards/${b.card}/comments`], "comments.create": (b) => [`/cards/${b.card}/comments`, { body: "ความเห็นใหม่" }], "comments.update": (b) => [`/comments/${b.comment}`, { body: "แก้ความเห็น" }], "comments.delete": (b) => [`/comments/${b.comment}`],
    // เนื้อไฟล์ผิดชนิดโดยตั้งใจ: ผ่านด่านบอร์ดแล้วถูกปฏิเสธก่อนอัปขึ้นที่เก็บจริง
    "attachments.list": (b) => [`/cards/${b.card}/attachments`], "attachments.create": (b) => [`/cards/${b.card}/attachments`, { filename: "a.png", contentType: "image/png", dataBase64: Buffer.from("ไม่ใช่รูป").toString("base64") }], "attachments.delete": (b) => [`/attachments/${b.att}`],
    "fields.list": (b) => [`/boards/${b.board}/fields`], "fields.create": (b) => [`/boards/${b.board}/fields`, { name: "ช่องใหม่", type: "TEXT" }], "fields.update": (b) => [`/fields/${b.field}`, { showOnCard: false }], "fields.delete": (b) => [`/fields/${b.field}`], "fields.reorder": (b) => [`/boards/${b.board}/fields/order`, { fieldIds: [b.field] }],
    "templates.cards.list": (b) => [`/boards/${b.board}/card-templates`], "templates.cards.create": (b) => [`/cards/${b.card}/card-templates`, { name: "แม่แบบใหม่" }], "cards.createFromTemplate": (b) => [`/card-templates/${b.tpl}/cards`, { columnId: b.col }],
    "templates.cards.update": (b) => [`/card-templates/${b.tpl}`, { name: "แก้แม่แบบ" }], "templates.cards.delete": (b) => [`/card-templates/${b.tpl}`], "templates.cards.reorder": (b) => [`/boards/${b.board}/card-templates/order`, { templateIds: [b.tpl] }],
    "views.list": (b) => [`/boards/${b.board}/views`], "views.create": (b) => [`/boards/${b.board}/views`, { name: "มุมมองใหม่", config: { view: "table" } }], "views.update": (b) => [`/views/${b.view}`, { name: "แก้มุมมอง" }], "views.delete": (b) => [`/views/${b.myView}`], "views.reorder": (b) => [`/boards/${b.board}/views/order`, { viewIds: [b.view, b.myView] }],
    "automation.rules.list": (b) => [`/boards/${b.board}/automation/rules`], "automation.rules.create": (b) => [`/boards/${b.board}/automation/rules`, rule(b)], "automation.rules.dryRun": (b) => [`/boards/${b.board}/automation/rules/dry-run`, rule(b)], "automation.rules.update": (b) => [`/automation/rules/${b.rule}`, { name: "แก้กฎ" }],
    "automation.rules.toggle": (b) => [`/automation/rules/${b.rule}/toggle`, { enabled: false }], "automation.rules.delete": (b) => [`/automation/rules/${b.rule}`, why], "automation.runs.list": (b) => [`/boards/${b.board}/automation/runs`], "automation.buttons.run": (b) => [`/automation/buttons/${b.button}/run`, { cardId: b.card }],
    "inbox.move": (b) => [`/inbox/${b.inbox}/move`, { boardId: b.board, columnId: b.col }],
  };
  /** รวมหลายบอร์ด — หัวข้อ 1 */
  const AGGREGATE = ["boards.list", "boards.archivedList", "search", "my-tasks", "watching.list", "overview", "calendar", "reports.overdue", "reports.workload", "reports.throughput", "reports.aging", "reports.export.csv", "settings.integrations.get"];
  /** มีข้อเฉพาะของตัวเอง — หัวข้อ 4 5 */
  const OWN = ["undo", "settings.integrations.set", "boards.create"];
  /** ไม่ชี้และไม่คืนของในบอร์ดใด (เหตุรายตัวในตารางของ K4c-notes) */
  const NO_BOARD = ["ping", "units.list", "templates.list", "inbox.list", "inbox.quickAdd", "inbox.dismiss", "inbox.reopen", "views.system.list", "views.system.create", "settings.notify.get", "settings.notify.set", "settings.apiKeys.list", "settings.apiKeys.create", "settings.apiKeys.revoke"];
  const methodOf = Object.fromEntries(KANBAN_OPS.map((o) => [o.id, o.method])) as Record<string, string>;
  const call = (who: string, op: string, b: Bag) => { const [path, body] = BY_ID[op]!(b); return go(who, methodOf[op]!, path, body); };
  const [HOME] = (await build("R", 1)) as [Bag];
  const [Q0] = (await build("Q", 1)) as [Bag];
  made.length = 0; // สองใบนี้อยู่ตลอดการรัน

  await section("0", "ความครบของข้อสอบ", async () => {
    const listed = [...Object.keys(BY_ID), ...AGGREGATE, ...OWN, ...NO_BOARD]; const all = KANBAN_OPS.map((o) => o.id as string);
    chk("NK4C-0.1", `ทุกคำสั่งในทะเบียน (${all.length}) อยู่ในตารางของข้อสอบนี้ครั้งเดียว — คำสั่งใหม่ต้องมาจัดกลุ่มที่นี่`, same([...listed].sort(), [...all].sort()), { ขาด: all.filter((x) => !listed.includes(x)), เกิน: listed.filter((x) => !all.includes(x)) });
  });

  // ═══ 1 รายการรวม: มีหรือไม่มีบอร์ด P ต้องได้คำตอบเท่ากันทุกไบต์ ═══
  const dropBoards = async (bags: Bag[]) => { const boards = bags.map((b) => b.board); await DB.automationRun.deleteMany({ where: { boardId: { in: boards } } }); await DB.automationRule.deleteMany({ where: { boardId: { in: boards } } }); await DB.kanbanWatcher.deleteMany({ where: { tenantId: T, targetId: { in: bags.flatMap((b) => [b.board, b.col, b.card2]) } } }); await DB.kanbanInboxItem.deleteMany({ where: { id: { in: bags.map((b) => b.inbox) } } }); await DB.kanbanBoard.deleteMany({ where: { id: { in: boards } } }); };
  tidy.run = async () => { await dropBoards(made.splice(0)); await DB.kanbanBoard.deleteMany({ where: { tenantId: T, id: { notIn: [HOME.board, Q0.board] } } }); };
  await section("1", "รายการรวม (บอร์ดทั้งหมด ค้นหา งานของฉัน ภาพรวม ปฏิทิน รายงาน) ไม่มีของจากบอร์ดลับ แม้จำนวนและผลรวม", async () => {
    const q = encodeURIComponent(rand);
    const ways: [id: string, path: string][] = [
      ["boards.list", "/boards"], ["boards.list-archived", "/boards?includeArchived=true"], ["boards.archivedList", "/boards/archived"], ["search", `/search?q=${q}&take=100`], ["search-me", "/search?assignee=me&take=100"], ["search-page", `/search?q=${q}&take=2`], ["search-board", `/search?board=${q}&take=100`],
      ["my-tasks", "/my-tasks"], ["my-tasks-other", `/my-tasks?userId=${uid.ed}`], ["watching.list", "/watching"], ["overview", "/overview?pageSize=100"], ["overview-group", "/overview?group=board&pageSize=100"], ["calendar", `/calendar?${range}`],
      ["reports.overdue", "/reports/overdue"], ["reports.workload", "/reports/workload"], ["reports.throughput", "/reports/throughput"], ["reports.aging", "/reports/aging"], ...["overdue", "workload", "throughput", "aging"].map((k): [string, string] => [`reports.export.csv-${k}`, `/reports/export?kind=${k}`]), ["settings.integrations.get", "/settings/integrations"],
    ];
    const dayOf = () => Math.floor((Date.now() + 7 * HOUR) / DAY);
    let before = new Map<string, Res>(), after = new Map<string, Res>(), P: Bag[] = [];
    for (let round = 0; round < 2; round++) { // เที่ยงคืนไทยคั่นกลาง = วัดใหม่ทั้งคู่
      const day = dayOf();
      before = new Map(await pool(ways, 4, async ([id, path]) => [id, await go("X", "GET", path)] as const));
      P = [...(await build("P", 2)), ...(await build("P", 1, { archived: true }))];
      after = new Map(await pool(ways, 4, async ([id, path]) => [id, await go("X", "GET", path)] as const));
      if (dayOf() === day || round === 1) break; await dropBoards(P);
    }
    const strip = (r: Res) => r.text.replace(/"requestId":"[^"]*"/, "");
    for (const [id] of ways) { const [a, b] = [before.get(id)!, after.get(id)!]; chk(`NK4C-1.${id}`, `${id}: เท่าเดิมทุกไบต์หลังร้านมีบอร์ดลับเพิ่ม 3 ใบ`, ok2(a) && ok2(b) && strip(a) === strip(b) && !leaks(b, ...P), [a.status, b.status, leaks(b, ...P), "before", a.text.slice(0, 200), "after", b.text.slice(0, 200)]); }
    chk("NK4C-1.คุม", "ตัวคุมบวก: คนออกคีย์ที่เห็นทุกบอร์ด (เจ้าของร้าน) ได้ของจากบอร์ดลับ · รายการของ X มีบอร์ด Q และ R จริง", leaks(await go("own:key", "GET", "/boards"), ...P) && leaks(await go("own:key", "GET", `/search?q=${q}&take=100`), ...P) && ["boards.list", "search"].every((k) => before.get(k)!.text.includes(word.Q) && before.get(k)!.text.includes(word.R)), before.get("boards.list")!.text);
    // ตัวกรองด้วยรหัสบอร์ด: บอร์ดลับ = รหัสที่ไม่มีจริง
    const F = bagOf(); const bad: Any[] = [];
    for (const path of [(b: Bag) => `/search?q=${q}&boardId=${b.board}`, (b: Bag) => `/overview?board=${b.board}`, (b: Bag) => `/overview?column=${b.col}`, (b: Bag) => `/calendar?${range}&board=${b.board}`, (b: Bag) => `/reports/overdue?boardId=${b.board}`, (b: Bag) => `/reports/workload?boardId=${b.board}`, (b: Bag) => `/reports/throughput?boardId=${b.board}`, (b: Bag) => `/reports/aging?boardId=${b.board}`, (b: Bag) => `/reports/export?kind=overdue&boardId=${b.board}`]) {
      const [x, y] = [await go("X", "GET", path(P[0]!)), await go("X", "GET", path(F))]; if (norm(x, P[0]) !== norm(y, F)) bad.push([path(P[0]!).split("?")[0], x.status, x.text.slice(0, 160), y.status]);
    }
    chk("NK4C-1.กรอง", "ค้นหา/ภาพรวม/ปฏิทิน/รายงาน ระบุรหัสบอร์ดลับ = ระบุรหัสที่ไม่มีจริง", bad.length === 0, bad);
    // ปลายทางการเชื่อมต่อที่ร้านตั้งไว้ที่บอร์ดลับ
    const sys = await DB.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } });
    await DB.appSystem.update({ where: { id: SYS }, data: { settings: { ...(sys.settings ?? {}), integrations: { cardOnLeave: { enabled: true, boardId: P[0]!.board } } } } });
    const t = await go("X", "GET", "/settings/integrations"); await DB.appSystem.update({ where: { id: SYS }, data: { settings: sys.settings ?? {} } });
    chk("NK4C-1.เชื่อมต่อ", "ตั้งค่าการเชื่อมต่อที่ชี้บอร์ดลับ: ไม่มีรหัส/ชื่อบอร์ดนั้น และไม่อยู่ในบอร์ดที่เลือกได้ (กติกา hiddenTargets เดิมของคน)", ok2(t) && !leaks(t, ...P) && same(t.data.hiddenTargets, ["cardOnLeave"]), t.text);
    await dropBoards(P);
  });

  // ═══ 2 ทุกคำสั่งที่ชี้ด้วยรหัส ═══
  await section("2", "ทุกคำสั่งที่ชี้ด้วยรหัส: บอร์ดลับ P = รหัสที่ไม่มีจริงทุกตัวอักษร · Q และ R ทำได้ตามเดิม", async () => {
    const ops = Object.keys(BY_ID); const [PB, QB, RB] = [await build("P", ops.length), await build("Q", ops.length), await build("R", ops.length)];
    const was = await dump(PB); const lost: Any[] = [];
    await pool(ops.map((op, i) => [op, i] as const), 4, async ([op, i]) => {
      const F = bagOf(); if (op === "inbox.move") F.inbox = QB[i]!.inbox; // รายการในกล่องเป็นของ X เอง มีจริงทั้งสองฝั่ง
      const [p, f] = [await call("X", op, PB[i]!), await call("X", op, F)];
      const [a, b] = [norm(p, PB[i]), norm(f, F)];
      chk(`NK4C-2.${op}`, `${op}: บอร์ดลับ = ไม่มีจริง`, a === b && f.status === 404 && !leaks(p), [a.slice(0, 260), "≠", b.slice(0, 260)]);
      for (const [kind, bag] of [["Q", QB[i]!], ["R", RB[i]!]] as const) { const r = await call("X", op, bag); if (op === "attachments.create" ? r.status < 400 || r.status === 404 : !ok2(r)) lost.push([kind, op, r.status, r.text.slice(0, 160)]); }
    });
    chk("NK4C-2.QR", `คนออกคีย์อยู่ในบอร์ด / บอร์ดทั้งร้าน: ${ops.length} คำสั่ง × 2 ยังทำได้ตามเดิม`, lost.length === 0, lost);
    chk("NK4C-2.ฐาน", "ไม่มีอะไรในบอร์ดลับเปลี่ยนแม้แต่แถวเดียว", (await dump(PB)) === was, "ข้อมูลของบอร์ด P ถูกแก้");
    const [P1] = (await build("P", 1)) as [Bag]; const bad: Any[] = [];
    for (const who of ["x:read", "x:edit"]) for (const op of ["boards.get", "cards.list", "cards.detail", "comments.list", "boards.export.csv", "cards.update", "comments.create"]) { const F = bagOf(); const [p, f] = [await call(who, op, P1), await call(who, op, F)]; if (norm(p, P1) !== norm(f, F)) bad.push([who, op, p.status, f.status]); }
    chk("NK4C-2.ชุดสิทธิ์", "คีย์ชุดอ่านและชุดแก้ไขของ X ได้คำตอบแบบเดียวกัน", bad.length === 0, bad);
    const un = [await go("X", "PUT", `/boards/${P1.board}/star`, { starred: false }), await go("X", "PUT", `/boards/${newId()}/star`, { starred: false })];
    chk("NK4C-2.เอาดาวออก", "เอาดาวออก: คำตอบเท่ากันทุกบอร์ด (ไม่บอกว่ามีจริง)", un[0]!.status === un[1]!.status, un.map((r) => r.text), "MINOR");
  });

  // ═══ 3 อ้างของในบอร์ดลับจากบอร์ดที่เข้าได้ ═══
  await section("3", "ทางอ้อม: คำสั่งบนบอร์ดที่เข้าได้ ใส่รหัสของบอร์ดลับเป็นปลายทาง/ตัวอ้าง = ใส่รหัสที่ไม่มีจริง", async () => {
    const cases: [id: string, title: string, method: string, at: (r: Bag, x: Bag) => Call][] = [
      ["สร้าง", "สร้างการ์ดในคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/cards`, { columnId: x.col, title: "งาน" }]],
      ["ย้าย", "ย้ายการ์ดเข้าคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/move`, { toColumnId: x.col }]],
      ["ย้าย-สมอ", "วางการ์ดติดกับการ์ดของบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/move`, { toColumnId: r.colX, beforeCardId: x.card }]],
      ["ย้ายบอร์ด", "ย้ายการ์ดไปบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/move-to-board`, { boardId: x.board }]],
      ["ย้ายบอร์ด-คอลัมน์", "ย้ายไปบอร์ดที่เข้าได้ แต่ระบุคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/move-to-board`, { boardId: Q0.board, columnId: x.col }]],
      ["สะท้อน", "สะท้อนการ์ดไปบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/mirror`, { toBoardId: x.board }]],
      ["สะท้อน-คอลัมน์", "สะท้อนไปบอร์ดที่เข้าได้ คอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/mirror`, { toBoardId: Q0.board, toColumnId: x.col }]],
      ["ย้ายทั้งคอลัมน์", "ย้ายทั้งคอลัมน์ไปบอร์ดลับ", "POST", (r, x) => [`/columns/${r.col}/move-all`, { toColumnId: x.col }]],
      ["คอลัมน์-สมอ", "วางคอลัมน์ติดกับคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/columns/${r.col}/move`, { beforeColumnId: x.col }]],
      ["หลายใบ", "แก้หลายใบปนการ์ดของบอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/cards/bulk`, { cardIds: [r.card, x.card], addAssigneeUserIds: [uid.ed] }]],
      ["หลายใบ-ข้าม", "แก้หลายใบแบบข้ามใบที่ทำไม่ได้", "POST", (r, x) => [`/boards/${r.board}/cards/bulk`, { cardIds: [r.card, x.card], addAssigneeUserIds: [uid.ed], skipProblems: true }]],
      ["หลายใบ-คอลัมน์", "ย้ายหลายใบเข้าคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/cards/bulk`, { cardIds: [r.card], toColumnId: x.col }]],
      ["ป้าย", "ติดป้ายของบอร์ดลับ", "POST", (r, x) => [`/cards/${r.card}/labels`, { labelId: x.label }]], ["ป้าย-ชุด", "ตั้งชุดป้ายปนของบอร์ดลับ", "PUT", (r, x) => [`/cards/${r.card}/labels`, { labelIds: [r.label, x.label] }]],
      ["ช่องข้อมูล", "กรอกช่องข้อมูลของบอร์ดลับ", "PUT", (r, x) => [`/cards/${r.card}/fields/${x.field}`, { value: "ก" }]], ["ปก", "ตั้งปกจากไฟล์ของบอร์ดลับ", "PUT", (r, x) => [`/cards/${r.card}/cover`, { attachmentId: x.att }]],
      ["ลิงก์", "ถอดการเชื่อมของบอร์ดลับ", "DELETE", (r, x) => [`/cards/${r.card}/links`, { linkRowId: x.link }]], ["ขั้น-สมอ", "วางขั้นตอนติดกับขั้นของบอร์ดลับ", "POST", (r, x) => [`/checklist-items/${r.item}/move`, { afterItemId: x.item }]],
      ["แม่แบบ", "ใช้แม่แบบของบอร์ดลับ", "POST", (r, x) => [`/card-templates/${x.tpl}/cards`, { columnId: r.col }]], ["แม่แบบ-คอลัมน์", "ใช้แม่แบบลงคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/card-templates/${r.tpl}/cards`, { columnId: x.col }]],
      ["กล่อง", "ส่งงานในกล่องเข้าบอร์ดลับ", "POST", (r, x) => [`/inbox/${r.inbox}/move`, { boardId: x.board, columnId: x.col }]], ["กล่อง-คอลัมน์", "ส่งงานในกล่อง ระบุคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/inbox/${r.inbox}/move`, { boardId: r.board, columnId: x.col }]],
      ["กฎ-สร้างการ์ด", "ตั้งกฎให้สร้างการ์ดในบอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/automation/rules`, rule(r, [{ type: "create_card", params: { boardId: x.board, title: "งานจากกฎ" } }])]],
      ["กฎ-แก้", "แก้กฎให้สร้างการ์ดในบอร์ดลับ", "PATCH", (r, x) => [`/automation/rules/${r.rule}`, { actions: [{ type: "create_card", params: { boardId: x.board, columnId: x.col, title: "งานจากกฎ" } }] }]],
      ["กฎ-ทดลอง", "ทดลองกฎที่ชี้บอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/automation/rules/dry-run`, rule(r, [{ type: "create_card", params: { boardId: x.board, title: "งานจากกฎ" } }])]], ["กฎ-คอลัมน์", "ตั้งกฎให้ย้ายเข้าคอลัมน์ของบอร์ดลับ", "POST", (r, x) => [`/boards/${r.board}/automation/rules`, rule(r, [{ type: "move_column", params: { columnId: x.col } }])]],
      ["ปุ่ม", "กดปุ่มกับการ์ดของบอร์ดลับ", "POST", (r, x) => [`/automation/buttons/${r.button}/run`, { cardId: x.card }]], ["มุมมอง", "เรียงมุมมองปนของบอร์ดลับ", "PUT", (r, x) => [`/boards/${r.board}/views/order`, { viewIds: [r.view, x.view] }]],
      ["เชื่อมต่อ", "ตั้งบอร์ดลับเป็นปลายทางของระบบอื่น", "PATCH", (_r, x) => ["/settings/integrations", { cardOnLeave: { enabled: false, boardId: x.board } }]], ["เชื่อมต่อ-คอลัมน์", "ตั้งปลายทางพร้อมคอลัมน์ของบอร์ดลับ", "PATCH", (r, x) => ["/settings/integrations", { cardFromForm: { enabled: false, boardId: r.board, columnId: x.col } }]],
    ];
    const [PB, R1, R2] = [await build("P", cases.length), await build("Q", cases.length), await build("Q", cases.length)]; const was = await dump(PB);
    await pool(cases.map((c, i) => [c, i] as const), 3, async ([[id, title, method, at], i]) => {
      const F = bagOf(); const ask = (r: Bag, x: Bag) => { const [path, body] = at(r, x); return go("X", method, path, body); };
      const [p, f] = [await ask(R1[i]!, PB[i]!), await ask(R2[i]!, F)]; const [a, b] = [loose(norm(p, R1[i], PB[i])), loose(norm(f, R2[i], F))];
      chk(`NK4C-3.${id}`, `${title} = รหัสที่ไม่มีจริง`, a === b && !leaks(p), [a.slice(0, 260), "≠", b.slice(0, 260)]);
    });
    chk("NK4C-3.ฐาน", "ไม่มีอะไรในบอร์ดลับเปลี่ยน", (await dump(PB)) === was, "ข้อมูลของบอร์ด P ถูกแก้");
  });

  // ═══ 4 คนออกคีย์เปลี่ยนสภาพ ═══
  await section("4", "คนออกคีย์ถูกถอด/ลดสิทธิ์/ออกจากร้าน · คีย์ไม่มีคนออก · เจ้าของร้าน · ผู้จัดการสาขา", async () => {
    const [P] = (await build("P", 1)) as [Bag], [Q] = (await build("Q", 1)) as [Bag], [R] = (await build("R", 1)) as [Bag]; const READ = ["boards.get", "cards.detail", "columns.list", "labels.list", "views.list"], WRITE = ["cards.update", "comments.create", "labels.update"];
    /** เปิดได้ไหม: ได้ทุกคำสั่ง = true · เหมือนไม่มีจริงทุกคำสั่ง = false · ปนกัน = รายละเอียด */
    const opens = async (who: string, b: Bag, ops = READ) => { const r = await pool(ops, 3, async (op) => { const F = bagOf(); const x = await call(who, op, b); return ok2(x) ? true : norm(x, b) === norm(await call(who, op, F), F) ? false : `${op} ${x.status}`; }); return new Set(r).size === 1 ? r[0] : r; };
    const sees = async (who: string) => { const r = await go(who, "GET", "/boards"); return [P, Q, R].map((b) => ok2(r) && r.text.includes(b.board)); };
    const y0 = [await opens("y:key", P), await opens("y:key", Q), await opens("y:key", R), await sees("y:key")];
    chk("NK4C-4.1", "ตั้งต้น: Y อยู่ใน Q ไม่อยู่ใน P → เปิดได้ Q R เท่านั้น", same(y0, [false, true, true, [false, true, true]]), y0);
    const arch = await go("y:key", "DELETE", `/cards/${Q.card2}`, why); const undoOf = arch.data?.undoToken as string; // ใบเลิกทำที่ได้ไว้ตอนยังอยู่
    await DB.kanbanBoardMember.deleteMany({ where: { boardId: Q.board, userId: uid.y } });
    const y1 = [await opens("y:key", Q), await opens("y:key", Q, WRITE), await opens("y:key", R), await sees("y:key")];
    chk("NK4C-4.2", "ถูกถอดจากบอร์ด: ครั้งถัดไปเหมือนไม่มีบอร์ดนั้นทันที ทั้งอ่านและเขียน · บอร์ดร้านยังได้", same(y1, [false, false, true, [false, false, true]]), y1);
    const [u1, u2] = [await go("y:key", "POST", "/undo", { token: undoOf }), await go("y:key", "POST", "/undo", { token: newId() })]; const still = await DB.kanbanCard.findUnique({ where: { id: Q.card2 }, select: { status: true } });
    chk("NK4C-4.undo", "ใบเลิกทำที่ได้ไว้ก่อนถูกถอด: ใช้ไม่ได้ คำตอบเดียวกับใบปลอม การ์ดไม่ขยับ", !!undoOf && norm(u1) === norm(u2) && still.status === "ARCHIVED", [u1.text, u2.text, still]);
    const mem = { userId: uid.y, tenantId: T };
    await DB.membership.updateMany({ where: mem, data: { permissions: {} } });
    const y2 = [await opens("y:key", R), await sees("y:key")]; await DB.membership.updateMany({ where: mem, data: { permissions: ALL } });
    chk("NK4C-4.3-d", "คนออกคีย์ไม่มีสิทธิ์บอร์ดงานเหลือเลย: ไม่เห็นบอร์ดใด รวมบอร์ดร้าน", same(y2, [false, [false, false, false]]), y2);
    await DB.membership.updateMany({ where: mem, data: { acceptedAt: null } });
    const y3 = [await opens("y:key", R), await opens("y:key", R, WRITE), await sees("y:key")]; await DB.membership.updateMany({ where: mem, data: { acceptedAt: new Date() } });
    chk("NK4C-4.4-d", "คนออกคีย์ออกจากร้าน: ไม่เห็นบอร์ดใด รวมบอร์ดร้าน", same(y3, [false, false, [false, false, false]]), y3);
    const n = [await opens("null", P), await opens("null", Q), await opens("null", R), await opens("null:read", P), await opens("null:read", R), await sees("null")];
    chk("NK4C-4.5-d", "คีย์ไม่มีคนออก: เฉพาะบอร์ดที่ทั้งร้านเห็น", same(n, [false, false, true, false, true, [false, false, true]]), n);
    const nw = [await opens("null", P, ["cards.update", "labels.update"]), await opens("null", R, ["cards.update", "labels.update"])];
    chk("NK4C-4.6-d", "คีย์ไม่มีคนออก: เขียนได้เฉพาะบอร์ดที่ทั้งร้านเห็น", same(nw, [false, true]), nw);
    await DB.kanbanBoard.update({ where: { id: P.board }, data: { visibility: "TENANT" } }); const t1 = await opens("X", P); await DB.kanbanBoard.update({ where: { id: P.board }, data: { visibility: "PRIVATE" } });
    chk("NK4C-4.7", "เปิดบอร์ดให้ทั้งร้านแล้วปิดกลับ: คีย์เห็นและไม่เห็นตามทันที", t1 === true && (await opens("X", P)) === false, t1);
    await DB.kanbanBoard.update({ where: { id: P.board }, data: { unitId: U1 } }); const m = [await opens("mgr:key", P), await opens("mgr:key", Q)]; await DB.kanbanBoard.update({ where: { id: P.board }, data: { unitId: null } });
    chk("NK4C-4.8", "คนออกคีย์เป็นผู้จัดการสาขา: เห็นบอร์ดของสาขาตัวเอง ไม่เห็นบอร์ดลับอื่น (กติกาเดียวกับเว็บ)", same(m, [true, false]), m);
    const o = [await opens("own:key", P), await opens("own:key", Q), await opens("own:key", R), await opens("own:key", P, WRITE)];
    chk("NK4C-4.9", "คนออกคีย์เป็นเจ้าของร้าน: ทุกบอร์ดตามเดิม ทั้งอ่านและเขียน", same(o, [true, true, true, true]), o);
    const own = await go("X", "POST", "/boards", { name: `บอร์ดจากคีย์ ${rand}` }); const mine = own.data?.id ? await go("X", "GET", `/boards/${own.data.id}`) : own;
    chk("NK4C-4.10", "คีย์สร้างบอร์ดลับเอง: คนออกคีย์เป็นผู้ดูแล จึงเปิดต่อได้", ok2(own) && own.data.visibility === "PRIVATE" && ok2(mine), [own.text, mine.status]);
    const orphan = await go("null", "POST", "/boards", { name: `บอร์ดไร้เจ้าของ ${rand}` }); const back = orphan.data?.id ? await go("null", "GET", `/boards/${orphan.data.id}`) : orphan;
    chk("NK4C-4.11-d", "คีย์ไม่มีคนออกสร้างบอร์ด: ต้องไม่ได้บอร์ดที่ตัวเองเปิดไม่ได้ (สร้างไม่ได้ หรือเปิดต่อได้)", ok2(orphan) ? ok2(back) : orphan.status >= 400 && orphan.status < 500, [orphan.text, back.status]);
  });

  // ═══ 5 การ์ดสะท้อน ═══
  await section("5", "การ์ดสะท้อนจากบอร์ดลับที่โผล่ในบอร์ดที่เห็นได้", async () => {
    const [P] = (await build("P", 1)) as [Bag], [Q] = (await build("Q", 1)) as [Bag]; const [seat, out] = [newId(), newId()];
    const secretBoard = `ชื่อบอร์ดห้ามรู้${rand}`; await DB.kanbanBoard.update({ where: { id: P.board }, data: { name: secretBoard } });
    await DB.kanbanCard.createMany({ data: [{ id: seat, ...A, boardId: Q.board, columnId: Q.col, title: `${SECRET} หนึ่ง`, mirrorOfId: P.card, position: "b0", cardNo: 11 }, { id: out, ...A, boardId: P.board, columnId: P.col, title: `${word.Q} สอง`, mirrorOfId: Q.card2, position: "b0", cardNo: 12 }] });
    const shown = (await pool(["", "/detail", "/activity", "/comments", "/attachments", "/links"], 3, async (tail) => [tail || "/", await go("X", "GET", `/cards/${seat}${tail}`)] as const)); const names = (r: Res) => [r.text.includes(secretBoard) && "ชื่อบอร์ด", r.text.includes(P.board) && "รหัสบอร์ด", r.text.includes(P.col) && "รหัสคอลัมน์"].filter(Boolean);
    chk("NK4C-5.1-d", "ใบสะท้อนในบอร์ดที่เห็น: เปิดและอ่านเนื้อหาได้ตามเดิม", shown.every(([, r]) => ok2(r)) && shown[1]![1].text.includes(SECRET), shown.map(([t, r]) => [t, r.status]));
    chk("NK4C-5.2-d", "ใบสะท้อน: ไม่บอกชื่อ/รหัสของบอร์ดลับต้นทางในคำตอบใด", shown.every(([, r]) => names(r).length === 0), shown.map(([t, r]) => [t, names(r)]));
    const src = [await go("X", "GET", `/cards/${Q.card2}`), await go("X", "GET", `/cards/${Q.card2}/detail`), await go("X", "GET", `/cards/${Q.card2}/activity`)];
    chk("NK4C-5.3-d", "ต้นฉบับในบอร์ดที่เห็น มีใบสะท้อนในบอร์ดลับ: ไม่บอกชื่อ/รหัสบอร์ดนั้น", src.every((r) => ok2(r) && names(r).length === 0), src.map((r) => [r.status, names(r)]));
    const ed = [await go("X", "PATCH", `/cards/${seat}`, { description: "แก้ผ่านใบสะท้อน" }), await go("X", "PATCH", `/checklist-items/${P.item}`, { done: true })];
    chk("NK4C-5.4-d", "แก้เนื้อหาผ่านใบสะท้อนได้ตามกติกาเดิมของเว็บ", ed.every(ok2), ed.map((r) => r.text));
    chk("NK4C-5.6-d", "คำตอบของการแก้ผ่านใบสะท้อน: ไม่บอกรหัส/ชื่อบอร์ดลับต้นทาง", ed.every((r) => names(r).length === 0), ed.map((r) => names(r)));
    const direct = await go("X", "GET", `/cards/${P.card}`), F = bagOf(), fake = await go("X", "GET", `/cards/${F.card}`);
    chk("NK4C-5.5", "เปิดต้นฉบับในบอร์ดลับตรง ๆ = ไม่มีจริง แม้มีใบสะท้อนในบอร์ดตัวเอง", norm(direct, P) === norm(fake, F), direct.text);
  });

  // ═══ 6 เครื่องมือ MCP ด้วยคีย์ ═══
  await section("6", "เครื่องมือ MCP ด้วยคีย์ของ X", async () => {
    const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any; const { kanbanToolInfos } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
    const [Q] = (await build("Q", 1)) as [Bag]; await DB.kanbanBoard.update({ where: { id: Q.board }, data: { name: `${word.Q} เฉพาะข้อหก` } });
    const rpc = async (method: string, params: Any) => { await DB.chatRateBucket.deleteMany({ where: { key: { contains: keyId.X } } }); const r = (await mcp.POST(new Request("http://localhost/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${RAW.X}`, "x-shark-system": SYS, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))) as Response; return { status: r.status, data: null, text: await r.text() } as Res; };
    const listed = new Set((JSON.parse((await rpc("tools/list", {})).text).result?.tools ?? []).map((t: Any) => t.name as string));
    const due = new Date(now + 3 * DAY).toISOString();
    const ARGS: Record<string, (b: Bag) => Any> = {
      kanban_get_board: (b) => ({ boardId: b.board }), kanban_board_summary: (b) => ({ boardId: b.board }), kanban_list_cards: (b) => ({ boardId: b.board }), kanban_list_rules: (b) => ({ boardId: b.board }), kanban_restore_board: (b) => ({ boardId: b.board }), kanban_card_detail: (b) => ({ cardId: b.card }),
      kanban_create_card: (b) => ({ boardId: b.board, columnId: b.col, title: "งาน" }), kanban_update_card: (b) => ({ cardId: b.card, dueAt: due }), kanban_move_card: (b) => ({ cardId: b.card, toColumnId: b.colX }), kanban_archive_card: (b) => ({ cardId: b.card, reason: "ทดสอบ K4c" }), kanban_complete_card: (b) => ({ cardId: b.card }),
      kanban_assign_card: (b) => ({ cardId: b.card, userIds: [uid.ed] }), kanban_set_labels: (b) => ({ cardId: b.card, labelIds: [b.label] }), kanban_set_due: (b) => ({ cardId: b.card, dueAt: due }), kanban_add_comment: (b) => ({ cardId: b.card, body: "ความเห็น" }), kanban_add_checklist: (b) => ({ cardId: b.card, title: "ชุด" }),
    };
    const WIDE: Record<string, Any> = { kanban_list_boards: {}, kanban_list_archived_boards: {}, kanban_search_cards: { q: rand, take: 50 }, kanban_overdue_report: {}, kanban_workload_report: {}, kanban_my_tasks: { assignee: uid.x } };
    const SKIP = ["kanban_create_board", "kanban_inbox_add", "kanban_card_from_chat"]; // ไม่รับรหัสบอร์ด (ใบจากแชท: ต้องมีห้องแชทก่อน)
    const names = kanbanToolInfos().map((t: Any) => t.name as string);
    chk("NK4C-6.0", `เครื่องมือบอร์ดงานครบทุกตัวในข้อนี้ (${names.length}) และคีย์เห็นรายการจริง`, names.every((n: string) => ARGS[n] || WIDE[n] || SKIP.includes(n)) && listed.has("kanban_get_board"), names.filter((n: string) => !ARGS[n] && !WIDE[n] && !SKIP.includes(n)));
    const tool = (name: string, args: Any) => rpc("tools/call", { name, arguments: args }); const clean = (r: Res, b: Bag) => loose(norm(r, b)); const dead: Any[] = [];
    const wide = Object.keys(WIDE).filter((n) => listed.has(n)); const wide0 = new Map(await pool(wide, 3, async (n) => [n, await tool(n, WIDE[n])] as const)); const [P] = (await build("P", 1)) as [Bag];
    await pool(wide, 3, async (n) => { const [a, b] = [wide0.get(n)!, await tool(n, WIDE[n])]; chk(`NK4C-6.${n}`, `${n}: เท่าเดิมทุกไบต์หลังร้านมีบอร์ดลับเพิ่ม`, b.status === 200 && !/"isError":true/.test(b.text) && a.text === b.text && !leaks(b, P), [a.text.slice(0, 260), "≠", b.text.slice(0, 260)]); });
    await pool(Object.keys(ARGS).filter((n) => listed.has(n)), 3, async (n) => {
      const F = bagOf(); const [p, f, q] = [await tool(n, ARGS[n]!(P)), await tool(n, ARGS[n]!(F)), await tool(n, ARGS[n]!(Q))];
      chk(`NK4C-6.${n}`, `${n}: บอร์ดลับ = ไม่มีจริง`, clean(p, P) === clean(f, F) && !leaks(p), [clean(p, P).slice(0, 260), "≠", clean(f, F).slice(0, 260)]);
      if (q.status !== 200 || !q.text.includes(word.Q)) dead.push([n, q.text.slice(0, 200)]);
    });
    chk("NK4C-6.Q", "บอร์ดลับที่คนออกคีย์อยู่: ทุกเครื่องมือยังตอบด้วยชื่อ/เนื้อหาจริง", dead.length === 0, dead);
    const byNo = await tool("kanban_card_detail", { cardNo: 1, boardName: SECRET }); chk("NK4C-6.เลขการ์ด", "ชี้การ์ดด้วยเลข + ชื่อบอร์ดลับ: ไม่พบ", /"isError":true|ไม่พบบอร์ดชื่อ/.test(byNo.text) && !byNo.text.includes(`${SECRET} หนึ่ง`) && !byNo.text.includes(P.card), byNo.text.slice(0, 400));
  });

  // ═══ 7 คนในแอป/เว็บ และงานของระบบ: เท่าเดิม ═══
  await section("7", "ทางแอปและงานของระบบเท่าเดิม (ต้องเขียวทั้งก่อนและหลังแก้)", async () => {
    const [P] = (await build("P", 1)) as [Bag], [Q] = (await build("Q", 1)) as [Bag], [R] = (await build("R", 1)) as [Bag]; const ops = ["boards.get", "boards.summary", "cards.list", "cards.detail", "columns.list", "labels.list", "comments.list", "boards.table", "views.list"];
    const code = async (who: string, op: string, b: Bag) => (await call(who, op, b)).status; const got: Any[] = [];
    for (const [who, want] of [["x", [404, 200, 200]], ["adm", [200, 200, 200]], ["own", [200, 200, 200]], ["ed", [200, 200, 200]], ["new", [404, 404, 200]]] as const) for (const op of ops) { const s = await pool([P, Q, R], 3, (b) => code(who, op, b)); if (!same(s, want)) got.push([who, op, s, want]); }
    chk("NK4C-7.1", "ประตูแอป: ผู้ใช้ 5 แบบ × 9 คำสั่งอ่าน × 3 บอร์ด ได้รหัสตอบตามกติกาเดิม", got.length === 0, got);
    const w = [await go("adm", "PATCH", `/cards/${P.card}`, { dueAt: new Date(now + DAY).toISOString() }), await go("new", "PATCH", `/cards/${R.card}`, { title: "แก้" }), await go("ed", "POST", `/cards/${P.card}/comments`, { body: "จากแอป" })].map((r) => r.status);
    chk("NK4C-7.2", "ประตูแอป: คนในบอร์ดลับเขียนได้ · คนดูอย่างเดียวของบอร์ดร้านยังถูกปฏิเสธ (403)", same(w, [200, 403, 200]), w);
    const { myTasksOverview } = (await import("@/lib/modules/kanban/my-tasks" as string)) as Any, { listBoardsFor } = (await import("@/lib/modules/kanban/service" as string)) as Any; const m = await DB.membership.findFirst({ where: { userId: uid.x, tenantId: T } }); const self = { userId: uid.x, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions };
    const [web, mine] = [(await listBoardsFor({ ...A, actorUserId: uid.x }, self)).map((b: Any) => b.id), JSON.stringify(await myTasksOverview({ ...A, actorUserId: uid.x }, self, { now: new Date() }))];
    chk("NK4C-7.3", "หน้าเว็บ (บริการที่หน้าใช้ตรง): รายการบอร์ดและงานของฉันของ X มี Q R ไม่มี P", web.includes(Q.board) && web.includes(R.board) && !web.includes(P.board) && mine.includes(Q.card) && !mine.includes(P.card), web);
    const fired = await AU.runForKanbanEvent({ tenantId: T, type: "kanban.card.created", payload: { boardId: P.board, cardId: P.card2 } }); const moved = await DB.kanbanCard.findUnique({ where: { id: P.card2 }, select: { columnId: true } });
    chk("NK4C-7.4", "กฎอัตโนมัติของบอร์ดลับยังทำงานในนามระบบ (ไม่ใช่คีย์)", fired === 1 && moved.columnId === P.colX, [fired, moved]);
    const email = (await import("@/lib/modules/kanban/members" as string)) as Any; const web2 = await email.boardRoleOf({ ...A, actorUserId: uid.x }, P.board); chk("NK4C-7.5", "ตัวตัดสินของเว็บ: X ไม่มีบทบาทใน P และเป็นผู้ดูแลใน Q", web2 === null && (await email.boardRoleOf({ ...A, actorUserId: uid.x }, Q.board)) === "ADMIN", web2);
  });
} catch (e) {
  chk("NK4C-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k4c")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000)); // งานพื้นหลังของคำขอสุดท้าย
  for (const x of [...KEY_IDS, ...USERS]) await del(() => DB.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  if (TENANTS.length > 0) {
    for (const id of TENANTS) await del(() => DB.opsEvent.deleteMany({ where: { source: { startsWith: "kanban." }, detail: { contains: id } } }));
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await DB.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await DB.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => DB.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => DB.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => DB.user.delete({ where: { id } }));
    const [tn, us] = [await DB.tenant.count({ where: { id: { in: TENANTS } } }), await DB.user.count({ where: { id: { in: USERS } } })];
    chk("NK4C-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K4c =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
