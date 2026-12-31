// QC — บอร์ดงาน ใบ K3x (ตัวแก้ด่วน): แม่แบบทั้งบอร์ดต้องไม่พาการ์ดงานบุคคลออกไป — ทั้งแถวที่บันทึกไว้แล้วบนฐาน และแถวที่บันทึกใหม่
// บันทึก: ledger/native-plan/kanban-briefs/K3x-notes.md · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3v
//
// ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3X-*` ที่สร้างเองและลบเมื่อจบ
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3x · เฉพาะหัวข้อ: K3X_ONLY=1,2
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
// ไม่มีอะไรออกนอกเครื่อง: อีเมล/push/เว็บฮุคถูกดักทั้งหมด
const pushed: { to: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: unknown, o?: { body?: unknown }) => {
  const u = String(url instanceof Request ? url.url : url);
  if (u.startsWith("https://exp.host/")) { const b = JSON.parse(String(o?.body)) as Any[]; for (const x of b) pushed.push({ to: x.to, text: JSON.stringify(x) }); return new Response(JSON.stringify({ data: b.map(() => ({ status: "ok" })) }), { status: 200 }); }
  if (u.startsWith("https://api.resend.com/")) return new Response("{}", { status: 200 });
  return realFetch(url as Any, o as Any);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
/** `K3X_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3X_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3X-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3x")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3x-${rand}`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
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

  // ═══ ร้าน · คน · คีย์ ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `SEC-K3X-${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const [A, BB] = [{ tenantId: T, systemId: SYS }, { tenantId: TB, systemId: SYSB }];
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const uid = {} as Record<string, string>;
  const tok = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: `คน ${key} ${rand}` } });
    USERS.push(u.id); uid[key] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    tok[key] = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("adm", "STAFF", ALL);
  await mkPerson("ed", "STAFF", ALL);
  await mkPerson("vw", "STAFF", ALL);
  const k = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes: expandBundles(["kanban-admin"]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id);
  const RAW = k.rawKey as string;

  let seq = 0;
  const cool = async () => { for (const x of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }); };
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => {
    await cool();
    const headers: Record<string, string> = { authorization: `Bearer ${n === "คีย์" ? RAW : tok[n]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("/").filter(Boolean);
    const r: Response = n === "คีย์" ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); const b = JSON.parse(text) as Any;
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };
  await mkPerson("mk", "STAFF", { "kanban.board.read": true, "kanban.board.create": true });
  await mkPerson("lo", "STAFF", { "kanban.board.read": true });
  type Board = { id: string; todo: string; done: string };
  type At = typeof A;
  const mkBoard = async (name: string, at: At = A, visibility = "TENANT"): Promise<Board> => {
    const b = await P.kanbanBoard.create({ data: { ...at, name: `${name} ${rand}`, visibility, cardNoSeq: 100_000 } });
    const col = async (n: string, position: string, o: Any = {}) => (await P.kanbanColumn.create({ data: { ...at, boardId: b.id, name: n, position, ...o } })).id as string;
    await P.kanbanLabel.create({ data: { ...at, boardId: b.id, name: "ด่วน", color: "RED", sortOrder: 0 } });
    if (at === A) await P.kanbanBoardMember.create({ data: { tenantId: at.tenantId, boardId: b.id, userId: uid.adm!, role: "ADMIN" } });
    return { id: b.id, todo: await col("รอทำ", "a0", { wipLimit: 50 }), done: await col("เสร็จ", "a1", { isDoneColumn: true, color: "GREEN" }) };
  };
  let no = 0;
  const mkCard = async (b: Board, title: string, o: Any = {}, at: At = A) => { no++; return (await P.kanbanCard.create({ data: { ...at, boardId: b.id, columnId: b.todo, title, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, ...o } })).id as string; };

  const BT = (await import("@/lib/modules/kanban/templates" as string)) as Any;
  const { boardsHome } = (await import("@/lib/modules/kanban/boardsHome" as string)) as Any;
  const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any;
  const ops = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { TEMPLATES_LIST_TOOL } = (await import("@/lib/modules/kanban/api/ops/misc" as string)) as Any;
  const HR = (await import("@/lib/modules/kanban/hr-cards" as string)) as Any;
  const actorOf = async (n: string) => { const m = await P.membership.findFirst({ where: { userId: uid[n], tenantId: T } }); return { userId: uid[n], role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }; };
  const ownA = { ...A, actorUserId: uid.owner, actor: await actorOf("owner") };
  const viewerOf = async (n: string) => { const m = await actorOf(n); return { userId: m.userId, membership: { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions } }; };
  /** แทนคำสั่งของฐานชั่วคราว · `hit` ตอบว่าครั้งนี้ล้มไหม */
  const failing = async <R,>(o: Any, m: string, hit: (a: Any) => boolean, run: () => Promise<R>): Promise<R> => { const was = o[m]; o[m] = (...a: Any[]) => (hit(a[0]) ? Promise.reject(new TypeError(`ลับ${rand}`)) : was.apply(o, a)); try { return await run(); } finally { o[m] = was; } };
  const judgeDown = <R,>(run: () => Promise<R>) => failing(P, "$queryRaw", (q) => String((q as Any)?.sql ?? (Array.isArray(q) ? q.join("") : q)).includes("KanbanCard"), run);

  /** เครื่องมือรายการแม่แบบยังไม่ประกาศบน main (`// tool:`) — ติดเครื่องมือชั่วคราวเพื่อเดินทาง MCP เต็มทาง */
  const listOp = KANBAN_OPS.find((o) => o.id === "templates.list") as Any;
  const PUBLISHED = listOp.tool !== undefined;
  const mcpList = async (n: string | null) => { const was = listOp.tool; listOp.tool = TEMPLATES_LIST_TOOL; try { return await ops.runKanbanTool(T, TEMPLATES_LIST_TOOL.name, {}, { systemId: SYS, viewer: n ? await viewerOf(n) : null }); } finally { listOp.tool = was; } };
  /** ทุกทางที่อ่านรายการแม่แบบ → แม่แบบใบเดียวกันในสายตาของแต่ละทาง */
  const readers: [string, () => Promise<Any>][] = [
    ...["owner", "adm", "mk", "lo", "คีย์"].map((n): [string, () => Promise<Any>] => [n === "คีย์" ? "REST คีย์" : `จอแอป ${n}`, async () => (await go(n)("GET", "/templates")).data]),
    ["MCP คน", async () => (await mcpList("lo")).result], ["MCP เจ้าของ", async () => (await mcpList("owner")).result], ["MCP คีย์", async () => (await mcpList(null)).result],
    ["หน้ารวมบอร์ดเว็บ", async () => (await boardsHome({ ...A, actorUserId: uid.lo }, await actorOf("lo"))).templates],
    ["service", () => BT.listTemplates(A)],
  ];
  const listed = async (id: string): Promise<[string, Any][]> => { const out: [string, Any][] = []; for (const [n, f] of readers) { const rows = await f(); const row = Array.isArray(rows) ? rows.find((r: Any) => r?.id === id) : undefined; out.push([n, row ?? { หาย: rows }]); } return out; };
  const titlesOf = (row: Any): string[] => (row?.structure?.cards ?? []).map((c: Any) => c.title);
  /** สร้างบอร์ดจากแม่แบบทุกทาง → เนื้อหาบอร์ดที่ได้ */
  const boardText = async (id: string) => P.kanbanBoard.findUnique({ where: { id }, select: { cardNoSeq: true, visibility: true, templateOfId: true, columns: { orderBy: { sortOrder: "asc" }, select: { name: true, sortOrder: true, position: true, isDoneColumn: true, wipLimit: true, color: true } }, labels: { orderBy: { sortOrder: "asc" }, select: { name: true, color: true, sortOrder: true } } } })
    .then(async (b: Any) => { const cs = (await P.kanbanCard.findMany({ where: { boardId: id }, orderBy: { cardNo: "asc" }, select: { title: true, description: true, labels: true, cardNo: true, position: true, sortOrder: true, sourceType: true, sourceKey: true, column: { select: { name: true } }, cardLabels: { select: { label: { select: { name: true } } } }, checklists: { select: { title: true, items: { orderBy: { position: "asc" }, select: { text: true, position: true } } } } } })) as Any[]; return { ...b, cards: cs, trail: (await P.kanbanActivity.findMany({ where: { boardId: id, type: "CARD_CREATED" }, orderBy: { createdAt: "asc" }, select: { data: true } })).length }; });
  const viaTool = async (n: string, template: string) => {
    const name = `บอร์ด MCP ${++seq} ${rand}`; const v = await viewerOf(n);
    const p = await ops.runKanbanTool(T, "kanban_create_board", { name, template }, { systemId: SYS, viewer: v }); if (p.mode !== "propose") throw new Error(`ไม่ได้ข้อเสนอ ${cut(p)}`);
    await ops.dispatchKanbanKind(v.membership, T, `qc-${rand}-${seq}`, p.kind, p.payload, v.userId);
    return ((await P.kanbanBoard.findFirst({ where: { tenantId: T, name } })) as Any).id as string;
  };
  const makers: [string, (template: string) => Promise<string>][] = [
    ["จอแอป mk", async (template) => (await go("mk")("POST", "/boards", { name: `จากแม่แบบ ${rand}`, template })).data?.id], ["REST คีย์", async (template) => (await go("คีย์")("POST", "/boards", { name: `จากแม่แบบ ${rand}`, template })).data?.id],
    ["MCP", (t) => viaTool("mk", t)], ["ปุ่มเว็บ (service)", async (t) => (await BT.createBoardFromTemplate({ ...A, actorUserId: uid.mk }, await actorOf("mk"), t, { name: `จากแม่แบบ ${rand}` })).id],
  ];

  // ═══ การ์ดงานบุคคลทุกรูป ═══
  const N = `สมชาย${rand}`; const DESC = `<p>${N} เป็นไข้</p>`;
  const [SECRET, SIDE] = [await mkBoard("ลับ", A, "PRIVATE"), await mkBoard("ข้างเคียง", A, "PRIVATE")];
  const FIRST_HR = new Date("2026-06-01T00:00:00Z");
  const hr = (title: string, sourceKey: string, o: Any = {}) => mkCard(SECRET, title, { sourceType: "AUTOMATION", sourceKey, description: DESC, createdAt: FIRST_HR, ...o });
  const pol = (await P.approvalPolicy.create({ data: { tenantId: T, name: TAG, entityType: "HrLeave", active: false } })).id as string;
  const request = async (entityType: string, t = T, p = pol) => (await P.approvalRequest.create({ data: { tenantId: t, policyId: p, entityType, entityId: "x", requestedById: uid.owner, idempotencyKey: `qc-${rand}-${++seq}` } })).id as string;
  const leave = await hr(`หาคนแทน: ${N} ลาป่วย 9 ม.ค.–9 ม.ค.`, `hrleave:${rand}`);
  await P.kanbanChecklist.create({ data: { tenantId: T, cardId: leave, title: "ขั้นตอน", position: "a0", items: { create: [{ tenantId: T, text: `โทรหา ${N}`, position: "a0" }] } } });
  const dup = async (id: string) => { const r = await go("adm")("POST", `/cards/${id}/duplicate`, {}); return (r.data?.id ?? r.data?.cardId) as string; };
  const forms: Record<string, string> = {
    ใบลา: leave, พนักงาน: await hr(`ครบทดลองงาน: ${N}`, `hrlife:${rand}:PROBATION_END:2026-01-02`), งานออก: await hr(`ออกจากงาน: ${N} · คืนกุญแจ`, `hrtask:${rand}`), คำขอ: await hr(`คำขออนุมัติ: ใบลา ${N}`, `approval:${await request("HrLeave")}`), คำขอหาย: await hr(`คำขออนุมัติ: ใบลา ${N} ข`, `approval:gone-${rand}`),
    ใบสะท้อน: (await mirrorCard(ownA, { cardId: leave, toBoardId: SIDE.id })).mirrorId, ลูกงานซ้ำ: await mkCard(SECRET, `ลูก ${N}`, { sourceType: "AUTOMATION", recurrenceParentId: leave, recurrenceKey: `kanban.recur.${leave}.2026-01-07` }), สำเนา: await dup(leave),
  };
  forms.สำเนาของสำเนา = await dup(forms.สำเนา!);
  await P.kanbanCard.updateMany({ where: { id: { in: [forms.สำเนา, forms.สำเนาของสำเนา] } }, data: { title: `งานของ ${N}` } }); // คนตั้งชื่อใหม่จนไม่เหลือรูปแบบ ⇒ พึ่งรหัสต้นทางอย่างเดียว
  const PLAIN = `ล้างแอร์ ${rand}`; const LOOK = `หาคนแทน: ป้าแม่บ้าน${rand} ลาพัก`; // คนพิมพ์ชื่อแบบใบลาเอง = การ์ดทั่วไป
  const plain = await mkCard(SECRET, PLAIN, { description: "<p>ทุกเดือน</p>", labels: ["ด่วน"] });
  await P.kanbanCardLabel.create({ data: { cardId: plain, tenantId: T, labelId: (await P.kanbanLabel.findFirst({ where: { boardId: SECRET.id } })).id } });
  await P.kanbanChecklist.create({ data: { tenantId: T, cardId: plain, title: "ขั้นตอน", position: "a0", items: { create: [{ tenantId: T, text: "ปิดเบรกเกอร์", position: "a0" }, { tenantId: T, text: "ถอดแผ่นกรอง", position: "a1" }] } } });
  const look = await mkCard(SECRET, LOOK);
  const KEEP = [PLAIN, LOOK];
  const COLS = [{ name: "รอทำ", isDone: false, wipLimit: 50 }, { name: "เสร็จ", isDone: true, wipLimit: null, color: "GREEN" }]; const LABELS = [{ name: "ด่วน", color: "RED" }];
  const PLAIN_ROW = { title: PLAIN, column: "รอทำ", description: "<p>ทุกเดือน</p>", labels: ["ด่วน"], checklist: ["ปิดเบรกเกอร์", "ถอดแผ่นกรอง"] };
  /** แถวแม่แบบเขียนลงฐานตรง ๆ ตามรูปที่โค้ดบน main (`cdc0af403`) เขียน · `ids=false` = รุ่นก่อน 25 ธ.ค. ที่ไม่จดรหัสต้นทาง */
  const oldRow = async (name: string, cards: Any[], o: Any = {}, tenantId = T) => P.kanbanBoardTemplate.create({ data: { tenantId, scope: "TENANT", key: null, name: `${name} ${rand}`, icon: "copy", createdById: uid.adm, structure: { columns: COLS, labels: LABELS, cards }, ...o } });
  const withIds = async () => [...(await P.kanbanCard.findMany({ where: { id: { in: Object.values(forms) } }, orderBy: { cardNo: "asc" } })).map((c: Any) => ({ title: c.title, column: "รอทำ", fromCardId: c.id, description: DESC, checklist: [`โทรหา ${N}`] })), { ...PLAIN_ROW, fromCardId: plain }, { title: LOOK, column: "รอทำ", fromCardId: look }];
  /** คำตอบของโค้ดบน main ต่อแถวเดียวกัน (ลอก `toDto` เดิมมาทั้งตัว) — ใช้เทียบทุกตัวอักษร */
  const asMain = (r: Any) => ({ id: r.id, tenantId: r.tenantId, scope: r.scope, key: r.key, name: r.name, description: r.description, icon: r.icon, structure: Array.isArray(r.structure?.cards) ? { ...r.structure, cards: r.structure.cards.map(({ fromCardId: _from, ...c }: Any) => c) } : r.structure, createdById: r.createdById, createdAt: r.createdAt.toISOString() });
  const mainList = async (t: string) => (await P.kanbanBoardTemplate.findMany({ where: { OR: [{ scope: "PLATFORM" }, { scope: "TENANT", tenantId: t }] }, orderBy: [{ scope: "asc" }, { createdAt: "asc" }] })).map(asMain);
  const rowNow = async (id: string) => JSON.stringify(await P.kanbanBoardTemplate.findUnique({ where: { id } }));
  /** ทุกทางอ่าน: เห็นเฉพาะ `want` · ไม่มีชื่อคน ไม่มีรหัสการ์ดต้นทาง · คอลัมน์และป้ายครบ */
  const badReads = async (id: string, want: string[]) => (await listed(id)).filter(([, row]) => { const t = JSON.stringify(row); return !same(titlesOf(row), want) || t.includes(N) || t.includes("fromCardId") || [...Object.values(forms), plain, look].some((x) => t.includes(x)) || !same((row.structure?.columns ?? []).map((c: Any) => c.name), ["รอทำ", "เสร็จ"]) || row.structure?.labels?.length !== 1; }).map(([n, row]) => `${n}: ${cut(titlesOf(row), 200)} ${cut(row, 160)}`);
  const badMakes = async (id: string, want: string[]) => { const bad: string[] = []; for (const [n, f] of makers) { const b = await f(id); const got = b ? await boardText(b) : null; if (!got || JSON.stringify(got).includes(N) || !same(got.cards.map((c: Any) => c.title), want) || got.cardNoSeq !== want.length || got.trail !== want.length || got.columns.length !== 2) bad.push(`${n}: ${cut(got?.cards.map((c: Any) => c.title), 300)} seq=${got?.cardNoSeq}`); } return bad; };

  // ═══ 1 บันทึกบอร์ดเป็นแม่แบบ ═══
  await section("1", "บันทึกทั้งบอร์ดเป็นแม่แบบ: ข้ามการ์ดงานบุคคล", async () => {
    const deny = await go("lo")("GET", `/cards/${leave}`);
    for (const [n, b, want] of [["adm", SECRET, KEEP], ["คีย์", SECRET, KEEP], ["adm", SIDE, []]] as [string, Board, string[]][]) {
      const r = await go(n)("POST", `/boards/${b.id}/save-as-template`, { name: `แม่แบบใหม่ ${n}`, description: "ทดสอบ" }); const row = r.data?.id ? await P.kanbanBoardTemplate.findUnique({ where: { id: r.data.id } }) : null;
      const inDb = JSON.stringify(row?.structure ?? null);
      chk(`NK3X-1.1${n === "คีย์" ? "k" : b === SIDE ? "s" : ""}`, `${n} บันทึก${b === SIDE ? "บอร์ดที่มีแต่ใบสะท้อนของใบลา" : "บอร์ดลับที่มีการ์ดงานบุคคลทุกรูป"}: 200 · ทั้งคำตอบและแถวในฐานมีแต่การ์ดทั่วไป (ชื่อ รายละเอียด เช็กลิสต์)`, r.status === 200 && row && !r.text.includes(N) && !inDb.includes(N) && same(titlesOf(r.data), want) && same(titlesOf(row), want), [r.status, r.text]);
      if (b !== SECRET || n !== "adm" || !row) continue;
      chk("NK3X-1.2", "แถวใหม่จดรหัสต้นทางต่อการ์ดไว้ในฐาน แต่ไม่ออกกับคำตอบ · การ์ดทั่วไปครบทั้งรายละเอียด ป้าย เช็กลิสต์", same(row.structure.cards[0], { ...PLAIN_ROW, fromCardId: plain }) && same(row.structure.cards[1], { title: LOOK, column: "รอทำ", fromCardId: look }) && same(r.data.structure.cards, [PLAIN_ROW, { title: LOOK, column: "รอทำ" }]) && !r.text.includes(plain) && same(Object.keys(r.data), ["id", "scope", "name", "description", "icon", "structure", "createdAt"]), r.text);
      const bad = await badReads(row.id, KEEP); chk("NK3X-1.3", `คนที่เปิดการ์ดใบลาตรง ๆ ไม่ได้ (404) อ่านรายการแม่แบบทุกทาง (${readers.length} ทาง) ไม่เห็นการ์ดงานบุคคล`, deny.status === 404 && bad.length === 0, [deny.status, bad]);
    }
    const count = () => P.kanbanBoardTemplate.count({ where: { tenantId: T } }) as Promise<number>; const n0 = await count();
    const [app, svc] = await judgeDown(async () => [await go("adm")("POST", `/boards/${SECRET.id}/save-as-template`, { name: "ตัดสินไม่ได้" }), await BT.saveBoardAsTemplate(ownA, ownA.actor, SECRET.id, { name: "ปุ่มเว็บ" }).then(() => "บันทึกได้", (e: Any) => `${e.name}: ${e.message}`)]);
    chk("NK3X-1.4", "ตัวตัดสินล้ม = ไม่บันทึก · จอแอปได้ 503 ข้อความไทย · ปุ่มเว็บได้ข้อความไทย · ไม่มีข้อความดิบ ไม่มีชื่อคน", app.status === 503 && /[ก-๙]/.test(app.msg ?? "") && !app.text.includes(`ลับ${rand}`) && !app.text.includes(N) && /[ก-๙]{5}/.test(svc) && !svc.includes("ลับ") && !svc.includes(N) && (await count()) === n0, [app.status, app.text, svc, n0, await count()]);
    const no403 = [(await go("ed")("POST", `/boards/${SECRET.id}/save-as-template`, { name: "x" })).status, (await go("lo")("POST", `/boards/${SECRET.id}/save-as-template`, { name: "x" })).status]; chk("NK3X-1.5", "สิทธิ์เดิม: คนนอกบอร์ดลับ = 404 ไม่มีแม่แบบเกิด", same(no403, [404, 404]) && (await count()) === n0, no403);
  });

  // ═══ 2 แถวเก่าที่จดรหัสต้นทาง ═══
  await section("2", "แถวที่บันทึกไว้แล้ว (รูปของ main ตั้งแต่ 25 ธ.ค. — มีรหัสต้นทาง)", async () => {
    const row = await oldRow("แถวเก่า", await withIds()); const before = await rowNow(row.id);
    const chain = await badReads(row.id, KEEP); chk("NK3X-2.1", `การ์ดงานบุคคล ${Object.keys(forms).length} รูป (${Object.keys(forms).join(" · ")}) ไม่ออกทุกทางอ่าน · การ์ดทั่วไปและการ์ดที่คนพิมพ์ชื่อแบบใบลาเองยังอยู่`, chain.length === 0, chain);
    const makes = await badMakes(row.id, KEEP); chk("NK3X-2.2", "สร้างบอร์ดจากแถวเก่า (จอแอป · คีย์ · MCP · ปุ่มเว็บ): ไม่ได้การ์ดงานบุคคล · เลขการ์ดเรียงต่อกัน · คอลัมน์ครบ", makes.length === 0, makes);
    await P.kanbanCard.updateMany({ where: { id: { in: Object.values(forms) } }, data: { status: "ARCHIVED", archivedAt: new Date() } }); await P.kanbanCard.update({ where: { id: forms.พนักงาน }, data: { boardId: SIDE.id, columnId: SIDE.todo } }); await P.kanbanCard.update({ where: { id: forms.งานออก }, data: { title: `${N} เสร็จ` } });
    const arch = [...(await badReads(row.id, KEEP)), ...(await badMakes(row.id, KEEP))]; chk("NK3X-2.3", "การ์ดต้นทางถูกเก็บ ย้ายบอร์ด หรือเปลี่ยนชื่อแล้ว: ยังถูกตัดทุกทาง", arch.length === 0, arch);
    await P.kanbanCard.updateMany({ where: { id: { in: Object.values(forms) } }, data: { status: "ACTIVE", archivedAt: null } });
    const gone = await oldRow("ต้นทางหาย", [{ title: `x ${N}`, column: "รอทำ", fromCardId: `none${rand}` }, { title: `y ${N}`, column: "รอทำ", fromCardId: await mkCard(await mkBoard("ร้านอื่น", BB), "ของร้านอื่น", {}, BB) }, { ...PLAIN_ROW, fromCardId: plain }]);
    const g = [...(await badReads(gone.id, [PLAIN])), ...(await badMakes(gone.id, [PLAIN]))]; chk("NK3X-2.4", "การ์ดต้นทางหาไม่เจอ (ไม่มีจริง · รหัสของร้านอื่น) = ตัดแถวนั้นออก", g.length === 0, g);
    const down = await judgeDown(async () => [await badReads(row.id, []), await badMakes(row.id, [])]); const st = await judgeDown(() => go("lo")("GET", "/templates")); chk("NK3X-2.5", "ตัวตัดสินล้ม = ตัดการ์ดที่มีรหัสต้นทางออกหมด (คอลัมน์และป้ายยังอยู่) · คำตอบยัง 200 ไม่มีข้อความดิบ", down.every((x) => x.length === 0) && st.status === 200 && !st.text.includes("ลับ" + rand), [down, st.status]);
    const ev = await P.opsEvent.findMany({ where: { source: "kanban.template", tenantId: T } }); chk("NK3X-2.6", "ลงบันทึกระบบว่าตัดสินไม่ได้ โดยไม่มีชื่อการ์ดหรือข้อความดิบ", ev.length > 0 && !JSON.stringify(ev).includes(N) && !JSON.stringify(ev).includes(`ลับ${rand}`), ev, "MAJOR");
    chk("NK3X-2.7", "แถวในฐานไม่ถูกแก้หรือลบ (กรองตอนอ่านเท่านั้น)", (await rowNow(row.id)) === before, "", "MAJOR");
  });

  // ═══ 3 แถวเก่าที่ไม่มีรหัสต้นทาง (ก่อน 25 ธ.ค.) — มติผู้คุม 31 ธ.ค. ทาง ก ═══
  await section("3", "แถวรุ่นก่อน 25 ธ.ค. ที่ไม่มีรหัสต้นทาง", async () => {
    const strip = async () => (await withIds()).map(({ fromCardId: _f, ...c }: Any) => c); const day = 86_400_000; const at = (d: number) => new Date(FIRST_HR.getTime() + d * day);
    const after = await oldRow("รุ่นแรก หลังมีใบลา", await strip(), { createdAt: at(1) }); const early = await oldRow("รุ่นแรก ก่อนมีใบลา", [PLAIN_ROW, { title: LOOK, column: "รอทำ" }], { createdAt: at(-1) });
    const cutAll = [...(await badReads(after.id, [])), ...(await badMakes(after.id, []))]; chk("NK3X-3.1", "ร้านมีการ์ดงานบุคคลเกิดก่อนเวลาบันทึก: การ์ดที่ไม่มีรหัสถูกตัดทุกทางอ่านและทุกทางสร้าง · คอลัมน์และป้ายยังอยู่", cutAll.length === 0, cutAll);
    const kept = [...(await badReads(early.id, KEEP)), ...(await badMakes(early.id, KEEP))]; const same1 = JSON.stringify((await BT.listTemplates(A)).find((x: Any) => x.id === early.id)) === JSON.stringify(asMain(early)); chk("NK3X-3.2", "การ์ดงานบุคคลเกิดหลังเวลาบันทึกแม่แบบ: แม่แบบเก่าคงครบทุกตัวอักษร", kept.length === 0 && same1, [kept, same1]);
    // ร้านอื่น ๆ แต่ละเหตุ — เรียก service ของร้านนั้นตรง ๆ
    const shop = async (s: string) => { const t = await mkTenant(s); const a = { tenantId: t, systemId: (await createSystem(t, "KANBAN", `บอร์ดงาน ${s}`)).id as string }; const p = (await P.approvalPolicy.create({ data: { tenantId: t, name: TAG, entityType: "HrLeave", active: false } })).id as string; return { t, a, p, b: await mkBoard("หลัก", a), b2: await mkBoard("รอง", a) }; };
    const seen = async (x: Any, id: string) => titlesOf((await BT.listTemplates(x.a)).find((r: Any) => r.id === id)); const make = async (x: Any, id: string) => (await boardText((await BT.createBoardFromTemplate({ ...x.a, actorUserId: uid.owner }, ownA.actor, id, {})).id)).cards.map((c: Any) => c.title);
    const cases: [string, (x: Any) => Promise<unknown>, string[]][] = [
      ["ไม่มีการ์ดงานบุคคลเลย", (x) => mkCard(x.b, `หาคนแทน: ${N} ลาป่วย`, { createdAt: at(0) }, x.a), [PLAIN]],
      ["ใบลาถูกเก็บเข้าคลังและย้ายบอร์ด", async (x) => { const id = await mkCard(x.b, "x", { sourceKey: `hrleave:${rand}`, createdAt: at(0) }, x.a); await P.kanbanCard.update({ where: { id }, data: { status: "ARCHIVED", boardId: x.b2.id, columnId: x.b2.todo, title: "เปลี่ยนชื่อแล้ว" } }); }, []],
      ["คำขออนุมัติของงานบุคคลอย่างเดียว", async (x) => mkCard(x.b, "x", { sourceKey: `approval:${await request("HrLeave", x.t, x.p)}`, createdAt: at(0) }, x.a), []],
      ["คำขออนุมัติทั่วไป (จัดซื้อ) ก่อน · ของงานบุคคลหลังบันทึก", async (x) => { await mkCard(x.b, "x", { sourceKey: `approval:${await request("Purchase", x.t, x.p)}`, createdAt: at(0) }, x.a); await mkCard(x.b, "y", { sourceKey: `approval:${await request("HrLeave", x.t, x.p)}`, createdAt: at(3) }, x.a); }, [PLAIN]],
      ["คำขออนุมัติที่หาไม่เจอแล้ว", (x) => mkCard(x.b, "x", { sourceKey: `approval:gone-${rand}`, createdAt: at(0) }, x.a), []],
    ];
    const bad: string[] = []; for (const [i, [name, prep, want]] of cases.entries()) { const x = await shop(`c${i}`); await prep(x); const r = await oldRow("รุ่นแรก", [PLAIN_ROW], { createdAt: at(1) }, x.t); const [s, m] = [await seen(x, r.id), await make(x, r.id)]; if (!same(s, want) || !same(m, want)) bad.push(`${name}: อ่าน ${cut(s)} สร้าง ${cut(m)}`); }
    chk("NK3X-3.3", `เงื่อนไขระดับร้าน ${cases.length} แบบ: ${cases.map((c) => c[0]).join(" · ")}`, bad.length === 0, bad);
    const down = await judgeDown(async () => [await badReads(early.id, []), await badMakes(early.id, [])]); chk("NK3X-3.4", "ตัวตัดสินระดับร้านล้ม = ตัดการ์ดที่ไม่มีรหัสออก", down.every((x) => x.length === 0), down);
    const mix = await oldRow("ปนกัน", [{ title: `ไม่มีรหัส ${N}`, column: "รอทำ" }, { ...PLAIN_ROW, fromCardId: plain }], { createdAt: at(1) }); const mx = await badReads(mix.id, [PLAIN]); chk("NK3X-3.5", "แม่แบบใบเดียวมีทั้งการ์ดที่มีและไม่มีรหัส: ตัดสินทีละใบ", mx.length === 0, mx, "MAJOR");
  });

  // ═══ 4 ร้าน/แม่แบบที่ไม่มีการ์ดงานบุคคล = เท่าเดิมทุกตัวอักษร ═══
  await section("4", "ร้านที่ไม่มีการ์ดงานบุคคล และแม่แบบสำเร็จรูป: เท่าโค้ดบน main ทุกตัวอักษร", async () => {
    const b = await mkBoard("ธรรมดา", BB); const c1 = await mkCard(b, PLAIN, { description: "<p>ทุกเดือน</p>", labels: ["ด่วน"] }, BB); const c2 = await mkCard(b, LOOK, {}, BB); await mkCard(b, "เก็บแล้ว", { status: "ARCHIVED" }, BB);
    const sv = await BT.saveBoardAsTemplate({ ...BB, actorUserId: uid.owner, actor: ownA.actor }, ownA.actor, b.id, { name: `บันทึก ${rand}` }); const row = await P.kanbanBoardTemplate.findUnique({ where: { id: sv.id } });
    chk("NK3X-4.1", "บันทึกแม่แบบ: คำตอบและแถวในฐานเท่าของเดิม", JSON.stringify(sv) === JSON.stringify(asMain(row)) && same(row.structure, { columns: COLS, labels: LABELS, cards: [{ title: PLAIN, column: "รอทำ", fromCardId: c1, description: "<p>ทุกเดือน</p>" }, { title: LOOK, column: "รอทำ", fromCardId: c2 }] }), [sv, row.structure]);
    await oldRow("รุ่นแรก", [PLAIN_ROW, { title: "ไม่มีรหัส", column: "รอทำ" }], {}, TB); await oldRow("โครงแปลก", [], { structure: { columns: COLS, labels: [] } }, TB);
    const [now, was] = [JSON.stringify(await BT.listTemplates(BB)), JSON.stringify(await mainList(TB))]; chk("NK3X-4.2", "รายการแม่แบบทั้งก้อนเท่าเดิมทุกตัวอักษร (รวมรุ่นไม่มีรหัส และโครงที่ไม่มีช่องการ์ด)", now === was && was.includes("ไม่มีรหัส") && was.includes("โครงแปลก"), [now.length, was.length]);
    const plat = (l: Any[]) => JSON.stringify(l.filter((x) => x.scope === "PLATFORM")); const [p1, p2] = [plat((await go("lo")("GET", "/templates")).data), plat(await mainList(T))]; const n = JSON.parse(p2).length; chk("NK3X-4.3", `แม่แบบสำเร็จรูป ${n} ใบ เท่าเดิมในร้านที่มีการ์ดงานบุคคล · ตัวตัดสินล้มก็ยังเท่าเดิม`, n > 0 && p1 === p2 && plat((await judgeDown(() => go("lo")("GET", "/templates"))).data) === p2, [n, p1.length, p2.length]);
    const pf = JSON.parse(p2)[0]; const made = await boardText((await go("mk")("POST", "/boards", { name: "สำเร็จรูป", template: pf.key })).data.id); chk("NK3X-4.4", "สร้างบอร์ดจากแม่แบบสำเร็จรูป: การ์ดครบตามแม่แบบ", same(made.cards.map((c: Any) => [c.title, c.column.name, c.description]), pf.structure.cards.map((c: Any) => [c.title, c.column, c.description ?? null])), cut(made));
  });

  // ═══ 5 ต้นทุน ═══
  await section("5", "จำนวนคิวรีของ templates.list ไม่โตตามจำนวนแม่แบบ", async () => {
    const pg = ((await import("pg" as string)) as Any).default; let q = 0; const was = pg.Client.prototype.query; pg.Client.prototype.query = function (...a: Any[]) { q++; return was.apply(this, a); };
    const cost = async (at: Any) => { q = 0; await BT.listTemplates(at); return q; };
    try {
      const empty = { tenantId: await mkTenant("q"), systemId: "x" }; const none = await cost(empty); const clean = await cost(BB);
      const one = await oldRow("ต้นทุน", await withIds()); await oldRow("ต้นทุน ไม่มีรหัส", [PLAIN_ROW]); const a1 = await cost(A); for (let i = 0; i < 6; i++) { await oldRow(`ต้นทุน ${i}`, one.structure.cards); await oldRow(`ต้นทุน ไม่มีรหัส ${i}`, [PLAIN_ROW]); } const a2 = await cost(A);
      console.log(`      คิวรีต่อครั้ง: ร้านที่มีแต่แม่แบบสำเร็จรูป ${none} · ร้านที่ไม่มีการ์ดงานบุคคล ${clean} · ร้านที่มี ${a1} → เพิ่มแม่แบบ 12 ใบ ${a2}`);
      chk("NK3X-5.1", "ร้านที่มีแต่แม่แบบสำเร็จรูป = 1 คิวรีเท่าเดิม · เพิ่มแม่แบบ 12 ใบแล้วจำนวนคิวรีไม่เพิ่ม", none === 1 && a1 === a2, [none, clean, a1, a2], "MAJOR");
    } finally { pg.Client.prototype.query = was; }
    chk("NK3X-5.2", "เครื่องมือ MCP ของรายการแม่แบบยังไม่ประกาศในรุ่นนี้ (ทดสอบโดยติดชั่วคราว)", !PUBLISHED && typeof HR.hrCardsAmong === "function", PUBLISHED, "MINOR");
  });

  // ═══ 6 ใครเข้าถึงแม่แบบของร้านได้ (พฤติกรรมเดิมของ main ที่ใบนี้ไม่เปลี่ยน — ขนาดของเรื่อง) ═══
  await section("6", "ใครอ่านรายการแม่แบบและสร้างบอร์ดจากแม่แบบได้", async () => {
    const row = await oldRow("ขอบเขต", [{ ...PLAIN_ROW, fromCardId: plain }]); const SYS2 = (await createSystem(T, "KANBAN", `บอร์ดงานสอง ${rand}`)).id as string;
    await mkPerson("mgr", "MANAGER", {}); await mkPerson("one", "STAFF", { "kanban.card.comment": true }); await mkPerson("zero", "STAFF", {});
    const kRead = await ak.createApiKey({ tenantId: T }, `${TAG} read`, { scopes: expandBundles(["kanban-read"]), systemId: SYS2, createdById: uid.owner }); KEY_IDS.push(kRead.id);
    const at = async (n: string, sys: string, method = "GET", path = "/templates", body?: unknown, t = T) => { await cool(); const r: Response = await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, { method, headers: { authorization: `Bearer ${tok[n]}`, "x-tenant-id": t, "x-shark-system": sys, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++seq}` }) }, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ module: "kanban", path: path.split("/").filter(Boolean) }) }); const b = JSON.parse(await r.text()) as Any; return [r.status, Array.isArray(b.data) ? b.data.some((x: Any) => x.id === row.id) : false]; };
    const see = { "ผู้ดู ระบบอื่นของร้านเดียวกัน": await at("lo", SYS2), "ผู้จัดการไม่มีสาขา": await at("mgr", SYS2), "มีคีย์ความเห็นอย่างเดียว": await at("one", SYS), ไม่มีคีย์บอร์ดงาน: await at("zero", SYS), คนละร้าน: await at("lo", SYSB, "GET", "/templates", undefined, TB) };
    const rk = await v1.GET(new Request("http://x/api/v1/kanban/templates", { headers: { authorization: `Bearer ${kRead.rawKey}`, "x-shark-system": SYS2 } }), { params: Promise.resolve({ path: ["templates"] }) }); const kk = [rk.status, (await rk.text()).includes(row.id)];
    const mk = { มีสิทธิ์สร้างบอร์ด: (await at("mk", SYS2, "POST", "/boards", { name: "ก", template: row.id }))[0], ผู้จัดการ: (await at("mgr", SYS2, "POST", "/boards", { name: "ข", template: row.id }))[0], ผู้ดู: (await at("lo", SYS, "POST", "/boards", { name: "ค", template: row.id }))[0], "ร้านอื่นใช้รหัสแม่แบบร้านนี้": await BT.createBoardFromTemplate({ ...BB, actorUserId: uid.owner }, ownA.actor, row.id, {}).then(() => "ได้", () => "ไม่ได้") };
    console.log(`      อ่าน ${JSON.stringify(see)} · คีย์อ่านที่ผูกระบบอื่น ${JSON.stringify(kk)} · สร้าง ${JSON.stringify(mk)}`);
    chk("NK3X-6.1", "อ่านได้: ทุกคนในร้านที่มี kanban.board.read ทุกระบบบอร์ดงานของร้าน ไม่ดูสาขา/สมาชิกบอร์ด · ไม่มีคีย์บอร์ดงาน = 403 · คนละร้าน = 403", same(see["ผู้ดู ระบบอื่นของร้านเดียวกัน"], [200, true]) && same(see.ผู้จัดการไม่มีสาขา, [200, true]) && see.ไม่มีคีย์บอร์ดงาน[0] === 403 && see.คนละร้าน[0] === 403 && same(kk, [200, true]), [see, kk], "MAJOR");
    chk("NK3X-6.2", "สร้างบอร์ดจากแม่แบบได้: คนที่มี kanban.board.create และผู้จัดการ · ผู้ดู = 403 · ร้านอื่นใช้รหัสแม่แบบของร้านนี้ไม่ได้", mk.มีสิทธิ์สร้างบอร์ด === 200 && mk.ผู้จัดการ === 200 && mk.ผู้ดู === 403 && mk.ร้านอื่นใช้รหัสแม่แบบร้านนี้ === "ไม่ได้", mk, "MAJOR");
  });
} catch (e) {
  chk("NK3X-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3x")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const x of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  if (TENANTS.length > 0) {
    for (const id of TENANTS) await del(() => P.opsEvent.deleteMany({ where: { source: { startsWith: "kanban." }, detail: { contains: id } } }));
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK3X-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3x =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
