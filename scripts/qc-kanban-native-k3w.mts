// QC — บอร์ดงาน ใบ K3w: ชื่อพนักงานที่ออกนอกหน้าเว็บของร้าน (คีย์ API · ประตูแอป · ผู้ช่วย/MCP · ใบแจ้งถึงคนอื่น) ไม่เป็นอีเมล/เบอร์/ช่องว่างล่องหน · หน้าเว็บได้ค่าเดิม
// เกณฑ์: ledger/native-plan/kanban-briefs/K3w.md · บันทึก: K3w-notes.md · โครงร้าน/ผู้เรียก/เก็บกวาดเหมือน k3w
//
// ไล่ทุก op แบบ GET จากทะเบียน (op ใหม่เข้ามาเองไม่ต้องเติมที่นี่) × 4 ผู้เรียก · ทุกอย่างอยู่ในร้านชั่วคราว `SEC-K3W-*` ที่สร้างเองและลบเมื่อจบ
// รัน (จาก worktree): bash <kfix>/scripts/studio-run.sh --vps qc qc-kanban-native-k3w · เฉพาะหัวข้อ: K3W_ONLY=1,2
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
/** `K3W_ONLY=1,3` = เฉพาะหัวข้อนั้น (รอบบั๊กจงใจ) */
const ONLY = process.env.K3W_ONLY?.split(",");
const section = async (id: string, title: string, run: () => Promise<void>) => {
  if (ONLY && !ONLY.includes(id)) return;
  console.log(`\n── ${id} ${title} ──`);
  try { await run(); } catch (e) { chk(`NK3W-${id}.run`, "หัวข้อนี้รันจบ", false, e instanceof Error ? `${e.message.slice(-300)} ${e.stack?.split("\n").filter((l) => l.includes("k3w")).slice(0, 2).join(" ")}` : e); }
};
const rand = randomBytes(4).toString("hex");
const TAG = `sec-k3w-${rand}`;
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
  const T = (await P.tenant.create({ data: { name: `SEC-K3W-a ${rand}`, slug: `${TAG}-a` } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const HRS = (await createSystem(T, "HR", `งานบุคคล ${rand}`)).id as string;
  const A = { tenantId: T, systemId: SYS };
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const digits = String(parseInt(rand, 16) % 1_000_000).padStart(6, "0");
  const mail = (k: string) => `mail${rand}${k}@qc.invalid`;
  /** พนักงานแปดแบบ — ชื่อในฐาน */
  const NAMES: Record<string, string | null> = { nn: null, em: mail("em"), ph: `0899${digits}`, sp: `boss${rand} @ shop${rand}.co`, zw: `08​17${digits}`, bl: "⠀⠀", at: `นิด${rand} @ป่าตอง`, ok: `สมชาย ${rand}` };
  const WHO = Object.keys(NAMES);
  const uid = {} as Record<string, string>; const tok = {} as Record<string, string>;
  const mkPerson = async (key: string, role: string, permissions: Any, name: string | null) => {
    const u = await P.user.create({ data: { email: mail(key), name } }); USERS.push(u.id); uid[key] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: [], acceptedAt: new Date() } });
    tok[key] = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  };
  await mkPerson("owner", "OWNER", {}, `เจ้าของ ${rand}`);
  for (const k of WHO) await mkPerson(k, "STAFF", ALL, NAMES[k]!);
  await mkPerson("lo", "STAFF", { "kanban.board.read": true }, `ผู้ดู ${rand}`);
  const WORD = "พนักงานที่ยังไม่ตั้งชื่อ";
  const tag = (k: string) => `${WORD} (${uid[k]!.slice(-4)})`;
  /** ชื่อที่ออกนอกหน้าเว็บได้ · ชื่อที่หน้าเว็บได้วันนี้ (สำเนากติกาเดิม — ห้ามอ่านจากโค้ดที่กำลังทดสอบ) */
  const OUT = Object.fromEntries(WHO.map((k) => [k, k === "at" || k === "ok" ? NAMES[k]! : tag(k)]));
  const WEB = Object.fromEntries(WHO.map((k) => [k, ["nn", "em", "ph"].includes(k) ? tag(k) : NAMES[k]!]));
  const SECRETS = [`mail${rand}`, `0899${digits}`, `boss${rand}`, `shop${rand}`, `08​17`, `17${digits}`, "⠀"];
  const leaks = (s: string) => SECRETS.filter((x) => s.includes(x));
  const mkKey = async (bundle: string) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${bundle}`, { scopes: expandBundles([bundle]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id); return k.rawKey as string; };
  const RAW: Record<string, string> = { คีย์ผู้ดูแล: await mkKey("kanban-admin"), คีย์อ่าน: await mkKey("kanban-read") };

  let seq = 0;
  const cool = async () => { for (const x of [...KEY_IDS, ...USERS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }); };
  const go = (n: string) => async (method: string, path: string, body?: unknown): Promise<Res> => {
    await cool();
    const headers: Record<string, string> = { authorization: `Bearer ${RAW[n] ?? tok[n]}`, "x-tenant-id": T, "x-shark-system": SYS };
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const p = path.split("?")[0]!.split("/").filter(Boolean);
    const r: Response = RAW[n] ? await v1[method](new Request(`http://x/api/v1/kanban${path}`, init), { params: Promise.resolve({ path: p }) }) : await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init), { params: Promise.resolve({ module: "kanban", path: p }) });
    const text = await r.text(); const b = JSON.parse(text) as Any;
    return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text };
  };
  const ok2 = (r: Res) => r.status >= 200 && r.status < 300;

  // ═══ ข้อมูล: คนทั้งแปดโผล่ในทุกบทบาท (ผู้รับผิดชอบ ผู้สร้าง ผู้เขียนความเห็น คนถูกพูดถึง ผู้ทำในประวัติ ผู้เก็บ ผู้แนบ สมาชิก กฎ ใบลา) ═══
  const now = Date.now();
  const mkBoard = async (name: string, o: Any = {}) => {
    const b = await P.kanbanBoard.create({ data: { ...A, name: `${name} ${rand}`, visibility: "TENANT", cardNoSeq: 100_000, ...o } });
    const col = async (n: string, position: string, x: Any = {}) => (await P.kanbanColumn.create({ data: { ...A, boardId: b.id, name: n, position, ...x } })).id as string;
    return { id: b.id as string, todo: await col("รอทำ", "a0"), done: await col("เสร็จ", "a1", { isDoneColumn: true }) };
  };
  const B = await mkBoard("บอร์ดหลัก"); const HIDE = await mkBoard("บอร์ดลับ", { visibility: "PRIVATE" });
  let no = 0;
  const mkCard = async (title: string, o: Any = {}) => { no++; return (await P.kanbanCard.create({ data: { ...A, boardId: B.id, columnId: B.todo, title, position: `b${String(no).padStart(6, "0")}V`, cardNo: no, dueAt: new Date(now - 2 * HOUR), ...o } })).id as string; };
  const C0 = await mkCard("งานรวม", { startAt: new Date(now - 3 * HOUR) });
  const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: C0, title: "ขั้นตอน", position: "a0" } });
  const act = (o: Any) => P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, ...o } });
  const mention = (k: string) => `@[${NAMES[k] ?? mail(k)}](${uid[k]})`;
  const day = (n: number) => new Date(`${new Date(now + n * DAY).toISOString().slice(0, 10)}T00:00:00.000Z`);
  const ruleIds: string[] = []; const own: Record<string, string> = {};
  for (const k of WHO) {
    const u = uid[k]!;
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: B.id, userId: u, role: "EDITOR" } });
    own[k] = await mkCard(`งานของ ${k}`, { createdById: u, assigneeUserId: u, startAt: new Date(now - 3 * HOUR), assignees: { create: { userId: u, tenantId: T, assignedById: u } } });
    await P.kanbanCardAssignee.create({ data: { cardId: C0, userId: u, tenantId: T } });
    await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: cl.id, text: `ขั้น ${k}`, position: `a${WHO.indexOf(k)}`, assigneeUserId: u } });
    await P.kanbanComment.create({ data: { tenantId: T, cardId: C0, authorUserId: u, body: `ฝาก ${mention(k)} ดูต่อ`, mentions: [u] } });
    await P.kanbanAttachment.create({ data: { tenantId: T, cardId: C0, fileId: `${TAG}-${k}`, name: `ไฟล์ ${k}.png`, contentType: "image/png", bytes: 10, uploadedById: u } });
    await act({ cardId: C0, actorUserId: u, type: "CARD_ASSIGNED", data: { userIds: [u] } });
    await act({ cardId: null, actorUserId: u, type: "MEMBER_ADDED", data: { userId: u, role: "EDITOR" } });
    await mkCard(`เก็บ ${k}`, { status: "ARCHIVED", archivedAt: new Date(), archivedById: u });
    const old = await P.kanbanBoard.create({ data: { ...A, name: `คลัง ${k} ${rand}`, visibility: "TENANT", status: "ARCHIVED", archivedAt: new Date() } });
    await P.kanbanActivity.create({ data: { tenantId: T, boardId: old.id, actorUserId: u, type: "BOARD_ARCHIVED", data: {} } });
    ruleIds.push((await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: `กฎ ${WHO.indexOf(k)}`, event: "kanban.card.created", kind: "RULE", actionType: "NOTIFY", scope: "KANBAN", conditions: [{ field: "assignee", op: "is", value: u }], actions: [{ type: "assign", params: { userId: u } }] } })).id);
    const e = await P.hrEmployee.create({ data: { tenantId: T, systemId: HRS, name: NAMES[k] ?? mail(k) } });
    const lv = await P.hrLeave.create({ data: { tenantId: T, systemId: HRS, employeeId: e.id, type: "SICK", fromDate: day(0), toDate: day(1), status: "APPROVED" } });
    for (const [linkType, linkId] of [["HR_EMPLOYEE", e.id], ["HR_LEAVE", lv.id]]) await P.kanbanCardLink.create({ data: { ...A, cardId: C0, linkType, linkId } });
  }
  const actorOf = async (n: string) => { const m = await P.membership.findFirst({ where: { userId: uid[n], tenantId: T } }); return { userId: uid[n]!, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }; };
  const webOwner = { ...A, actorUserId: uid.owner!, actor: await actorOf("owner") };
  const range = `from=${encodeURIComponent(new Date(now - 3 * DAY).toISOString())}&to=${encodeURIComponent(new Date(now + 3 * DAY).toISOString())}`;
  const queryOf: Record<string, string> = { "boards.calendar": `${range}&includeExternal=true`, calendar: range, search: `q=${encodeURIComponent("งาน")}&take=50`, overview: "pageSize=100", "reports.export.csv": "kind=overdue" };
  const pathOf = (o: Any) => `${String(o.path).replace("{id}", String(o.path).startsWith("/cards/") ? C0 : B.id)}${queryOf[o.id] ? `?${queryOf[o.id]}` : ""}`;
  const GETS = KANBAN_OPS.filter((o) => o.method === "GET");
  /** คำตอบที่ต้องมีชื่อคน (ตัวคุมบวก: คนมีชื่อเห็นชื่อ · ชื่อรูปอีเมลได้คำแทน) */
  const NAMED = ["boards.members.list", "boards.assignees.list", "boards.activity", "boards.archived", "boards.archivedList", "boards.table", "boards.calendar", "boards.timeline", "boards.export.csv", "cards.get", "cards.detail", "cards.activity", "comments.list", "attachments.list", "cards.links.list", "search", "overview", "calendar", "reports.overdue", "reports.workload", "reports.export.csv", "automation.rules.list"];
  /** คำสั่งอ่านที่ตั้งใจให้คนทำด้วยบัญชีตัวเองเท่านั้น — คีย์/ผู้ช่วยถูกปฏิเสธ */
  const PERSON = ["settings.notify.get", "settings.apiKeys.list"];
  const mailField = /"email":"[^"]*"/g;

  /** ทุก GET ผ่านผู้เรียกหนึ่งคน → [รั่ว, ไม่ผ่าน, ขาดชื่อ] */
  const sweep = async (call: (o: Any) => Promise<{ ok: boolean; text: string }>, want: string[], strip = false) => {
    const bad: Any[] = [], fail: Any[] = [], poor: Any[] = [], seen: string[] = [];
    for (const o of GETS) {
      const r = await call(o);
      if (!r.ok) { fail.push([o.id, r.text.slice(0, 160)]); continue; }
      const text = strip && o.id === "boards.members.list" ? r.text.replace(mailField, "") : r.text;
      const l = leaks(text); if (l.length) bad.push([o.id, l.map((x) => JSON.stringify(x).replace(/[​⠀]/g, "<ล่องหน>"))]);
      if (text.includes(NAMES.ok!)) seen.push(o.id);
      if (want.includes(o.id)) { const miss = ["ok", "at", ...(o.id === "cards.links.list" ? [] : ["nn", "em", "ph", "sp", "zw", "bl"])].filter((k) => !text.includes(OUT[k]!)); if (miss.length) poor.push([o.id, miss]); }
    }
    return { bad, fail, poor, extra: seen.filter((x) => !NAMED.includes(x)) };
  };

  // ═══ 1 คีย์ API · ประตูแอป ═══
  const viaHttp = (n: string) => async (o: Any) => { const r = await go(n)("GET", pathOf(o)); return { ok: ok2(r), text: r.text }; };
  await section("1", "REST + ประตูแอป: ทุกคำสั่งอ่านในทะเบียน", async () => {
    const noHr = NAMED.filter((x) => x !== "cards.links.list"); // ใบลา/พนักงานต้องมีสิทธิ์ HR — คีย์บอร์ดงานไม่เห็นชื่อ
    const key = await sweep(viaHttp("คีย์ผู้ดูแล"), noHr, true);
    console.log(`      op ที่มีชื่อคนแต่ไม่อยู่ในรายการ: ${JSON.stringify(key.extra)} · คีย์ไม่ผ่าน: ${JSON.stringify(key.fail)}`);
    chk("NK3W-1.1", `คีย์ API (ผู้ดูแล) × ${GETS.length} คำสั่งอ่าน: ไม่มีอีเมล/เบอร์/ชื่อล่องหนแทนชื่อคน`, key.bad.length === 0, key.bad);
    chk("NK3W-1.2", "คนมีชื่อยังเห็นชื่อ · คนที่แสดงชื่อไม่ได้ = คำแทน + ท้ายรหัส ทุกคำสั่งที่มีชื่อคน · ตอบสำเร็จทุกคำสั่งยกเว้นสองตัวที่คีย์ทำแทนคนไม่ได้", key.poor.length === 0 && same(key.fail.map(([id]) => id), PERSON) && key.extra.length === 0, [key.poor, key.fail, key.extra]);
    const ro = await sweep(viaHttp("คีย์อ่าน"), []);
    chk("NK3W-1.3", "คีย์อ่านอย่างเดียว: ไม่มีอีเมลเลย (รวมช่อง email)", ro.bad.length === 0 && ro.fail.every(([id, t]) => PERSON.includes(id) || /scope_missing|forbidden/.test(t)) && !ro.fail.some(([id]) => ["boards.members.list", "boards.assignees.list", "boards.table", "cards.get", "cards.detail", "comments.list", "search", "overview"].includes(id)), [ro.bad, ro.fail]);
    const app = await sweep(viaHttp("owner"), NAMED);
    console.log(`      แอปไม่ผ่าน: ${JSON.stringify(app.fail)}`);
    chk("NK3W-1.4", "ประตูแอป (เจ้าของร้าน เห็นทุกอย่าง): ไม่มีอีเมล/เบอร์เลย รวมชื่อในใบลาและรายการพนักงานที่ผูกกับการ์ด", app.bad.length === 0, app.bad);
    chk("NK3W-1.5", "ประตูแอป: ชื่อ/คำแทนครบทุกคำสั่งที่มีชื่อคน", app.poor.length === 0 && app.fail.length === 0, [app.poor, app.fail]);
  });

  // ═══ 2 ผู้ช่วย/MCP ═══
  await section("2", "ผู้ช่วย/MCP: ทุกคำสั่งอ่าน + เครื่องมือจริง", async () => {
    const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
    const m = await actorOf("owner"); const mem = { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions };
    const bot = { ...userActor(T, SYS, mem, uid.owner), via: "assistant" };
    const q = (id: string) => Object.fromEntries(new URLSearchParams(queryOf[id] ?? ""));
    const r = await sweep(async (o) => { try { const input = o.input ? o.input.parse(q(o.id)) : undefined; return { ok: true, text: JSON.stringify(await o.handler({ actor: bot, params: { id: String(o.path).startsWith("/cards/") ? C0 : B.id }, input, requestId: TAG })) ?? "" }; } catch (e) { return { ok: false, text: String(e) }; } }, NAMED);
    console.log(`      ผู้ช่วยไม่ผ่าน: ${JSON.stringify(r.fail)}`);
    chk("NK3W-2.1", "ผู้ช่วยอ่านในนามเจ้าของร้าน (รวมคำสั่งที่ยังไม่ประกาศเป็นเครื่องมือ): ไม่มีอีเมล/เบอร์เลย · ชื่อครบ", r.bad.length === 0 && r.poor.length === 0 && same(r.fail.map(([id]) => id), PERSON), [r.bad, r.poor, r.fail]);
    const mem1 = await KANBAN_OPS.find((o) => o.id === "boards.members.list").handler({ actor: bot, params: { id: B.id }, requestId: TAG });
    chk("NK3W-2.2", "รายชื่อสมาชิกทางผู้ช่วยไม่มีช่อง email", mem1.length === WHO.length && mem1.every((x: Any) => !("email" in x)), mem1);
    const viewer = { userId: uid.owner, membership: mem };
    const tools: [string, Any][] = [["kanban_overdue_report", {}], ["kanban_workload_report", {}], ["kanban_search_cards", { q: "งาน" }], ["kanban_card_detail", { cardId: C0 }]];
    const t = []; for (const [n, args] of tools) { const x = await runKanbanTool(T, n, args, { systemId: SYS, viewer }); const s = JSON.stringify(x); t.push([n, x.mode, leaks(s), s.includes(NAMES.ok!), x.mode === "error" ? s : ""]); }
    chk("NK3W-2.3", "เครื่องมือที่ประกาศแล้ว (เลยกำหนด · ภาระงาน · ค้นหา · รายละเอียดการ์ด): อ่านได้ มีชื่อคนมีชื่อ ไม่มีอีเมล", t.every((x: Any) => x[1] === "read" && x[2].length === 0 && x[3]), t);
    const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any; await P.apiKey.updateMany({ where: { id: { in: KEY_IDS } }, data: { mcpEnabledAt: new Date() } }); await cool();
    const res = (await mcp.POST(new Request("http://localhost/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${RAW.คีย์ผู้ดูแล}`, "x-shark-system": SYS, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "kanban_search_cards", arguments: { q: "งานของ" } } }) }))) as Response; const s = await res.text();
    chk("NK3W-2.4", "ทาง MCP จริงด้วยคีย์ (/api/v1/mcp tools/call): มีชื่อ มีคำแทน ไม่มีอีเมล", res.status === 200 && leaks(s).length === 0 && s.includes(NAMES.ok!) && s.includes(tag("sp")), s);
  });

  // ═══ 3 หน้าเว็บเท่าเดิม ═══
  const CA = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const CM = (await import("@/lib/modules/kanban/comments" as string)) as Any;
  const SV = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const has = (v: unknown, ks = WHO) => { const s = JSON.stringify(v); return ks.filter((k) => !s.includes(JSON.stringify(WEB[k]).slice(1, -1))); };
  const webAll = async () => {
    const own2 = webOwner; const ac = own2.actor; const f = { now: new Date() };
    const M = async (p: string) => (await import(`@/lib/modules/kanban/${p}` as string)) as Any;
    const det = await CA.getCardDetail(own2, C0);
    return {
      มุมมองบอร์ด: await SV.getBoardView(own2, ac, B.id), รายละเอียดการ์ด: det, คนที่พูดถึงได้: await CM.listMentionTargets(own2, B.id), ความเห็น: (await CM.listComments(own2, C0)).map((c: Any) => c.author),
      ประวัติการ์ด: await (await M("activity")).listCardActivity(own2, C0, { take: 50 }), ตาราง: await (await M("table")).listBoardTable(own2, ac, B.id, { ...f, filters: {}, page: 1, pageSize: 100 }),
      ภาระงาน: await (await M("reports")).workload(own2, ac, f), เลยกำหนด: await (await M("reports")).overdue(own2, ac, f), คลัง: await (await M("archive")).listArchived(own2, B.id), กฎ: (await (await M("automation")).listRules(own2, ac, B.id)).map((r: Any) => r.sentence),
      สรุป: await (await M("summary")).boardSummary(own2, ac, B.id, f),
    } as Record<string, Any>;
  };
  await section("3", "หน้าเว็บของร้าน: ค่าที่ฟังก์ชันของหน้าเว็บได้ ไม่เปลี่ยน", async () => {
    const w = await webAll();
    const miss = Object.entries(w).map(([n, v]) => [n, has(v)]).filter(([, m]) => (m as string[]).length);
    chk("NK3W-3.1", `ชื่อเดิมทุกตัวอักษรใน ${Object.keys(w).length} ทางของหน้าเว็บ (ชื่อแบบเว้นวรรครอบ @ และชื่อล่องหนยังแสดงอย่างเดิม)`, miss.length === 0, miss);
    const mem = await SV.listMembers(webOwner, B.id); const ten = await SV.listTenantUsers(T);
    const wantOf = (k: string) => [NAMES[k] ?? mail(k), mail(k)];
    chk("NK3W-3.2", "หน้าตั้งค่าบอร์ด (สมาชิก) และรายชื่อพนักงานเดิม: ชื่อหรืออีเมลอย่างเดิม + ช่องอีเมล", WHO.every((k) => [mem, ten].every((l: Any[]) => { const x = l.find((y) => y.userId === uid[k]); return same([x?.name, x?.email], wantOf(k)); })), [mem, ten]);
    const cs = await CM.listComments(webOwner, C0); const det = w.รายละเอียดการ์ด;
    chk("NK3W-3.3", "เนื้อความเห็น (@[ชื่อ]) และชื่อรายการงานบุคคลที่ผูกกับการ์ด = ตามที่เก็บไว้", WHO.every((k) => cs.some((c: Any) => c.body === `ฝาก ${mention(k)} ดูต่อ`) && det.links.some((l: Any) => l.title === `ใบลาของ ${NAMES[k] ?? mail(k)}`) && det.links.some((l: Any) => l.title === (NAMES[k] ?? mail(k)))), [cs, det.links]);
    const { listBoardCalendar } = (await import("@/lib/modules/kanban/calendar" as string)) as Any;
    const cal = JSON.stringify(await listBoardCalendar(webOwner, webOwner.actor, B.id, { from: new Date(now - 3 * DAY), to: new Date(now + 3 * DAY), now: new Date(), filters: {}, includeExternal: true }));
    chk("NK3W-3.4", "ปฏิทินบอร์ดบนเว็บ: ชื่อในใบลาเท่าเดิม", WHO.every((k) => cal.includes(` — ${NAMES[k] ?? mail(k)}"`)), cal.slice(-600));
    const { personName } = (await import("@/lib/modules/kanban/people" as string)) as Any;
    const old = (id: string, n: string | null) => { const t = n?.trim() ?? ""; const p = t.normalize("NFKC").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)); return t && !/[^\s@]@[^\s@]|^[\d\s().+-]{6,}$/.test(p) ? t : `${WORD} (${id.slice(-4)})`; };
    const many = [null, "", "  ", ...Object.values(NAMES), "a＠b.co", "๐๘๑-๒๓๔ ๕๖๗๘", "ร้าน @ สาขา 2", "  มีช่องว่าง  ", "12345", "นก@สาขา2", "x​@y.co", "@เล่น"];
    chk("NK3W-3.5", "`personName` นอกคำสั่ง API = กติกาเดิม (เทียบสำเนาเดิม)", many.every((n) => personName("user1234", n) === old("user1234", n)), many.map((n) => personName("user1234", n)));
    const handler = KANBAN_OPS.find((o) => o.id === "reports.workload").handler;
    const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any; const m = webOwner.actor;
    const op = () => handler({ actor: { ...userActor(T, SYS, { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, uid.owner), via: "app" }, params: {}, input: {}, requestId: TAG });
    const R = (await import("@/lib/modules/kanban/reports" as string)) as Any;
    const mix = await Promise.all(Array.from({ length: 8 }, (_, i) => (i % 2 ? op() : R.workload(webOwner, webOwner.actor, { now: new Date() }))));
    chk("NK3W-3.6", "คำสั่ง API กับหน้าเว็บวิ่งพร้อมกัน: แต่ละทางได้ชื่อของตัวเอง ไม่ปนกัน", mix.every((x, i) => (i % 2 ? leaks(JSON.stringify(x)).length === 0 : has(x).length === 0)), mix.map((x) => leaks(JSON.stringify(x)).length));
  });

  // ═══ 4 ช่อง email · ค้นคน ═══
  await section("4", "ช่อง email ต่อผู้เรียก · ค้นคนด้วยอีเมลบางส่วน", async () => {
    const [ka, kr, ap, ed, lo] = [await go("คีย์ผู้ดูแล")("GET", `/boards/${B.id}/members`), await go("คีย์อ่าน")("GET", `/boards/${B.id}/members`), await go("owner")("GET", `/boards/${B.id}/members`), await go("ok")("GET", `/boards/${B.id}/members`), await go("lo")("GET", `/boards/${B.id}/members`)];
    chk("NK3W-4.1", "email: คีย์ที่จัดการสมาชิกได้ = มี (เท่าหน้าตั้งค่าของผู้ดูแลบอร์ด) · คีย์อ่าน/แอป = ไม่มีช่องนี้", ka.data.every((x: Any) => x.email === mail(WHO.find((k) => uid[k] === x.userId)!)) && [kr, ap].every((r) => r.data.length === WHO.length && r.data.every((x: Any) => !("email" in x))), [ka.text, kr.text, ap.text]);
    chk("NK3W-4.2", "แอป: ผู้แก้ไข/ผู้ดูที่ไม่ใช่ผู้ดูแลบอร์ด ขอรายชื่อสมาชิกไม่ได้ (เท่าหน้าเว็บ)", ed.status === 403 && lo.status === 403, [ed.status, lo.status]);
    chk("NK3W-4.3", "ชื่อในรายชื่อสมาชิกและรายชื่อให้เลือก = ชื่อ/คำแทนตรงคน", [ka, kr, ap, await go("owner")("GET", `/boards/${B.id}/assignees`)].every((r) => WHO.every((k) => r.data.find((x: Any) => x.userId === uid[k])?.name === OUT[k])), ap.text);
    const find = async (n: string, q: string) => (await go(n)("GET", `/boards/${B.id}/assignees?q=${encodeURIComponent(q)}`)).data.map((x: Any) => WHO.find((k) => uid[k] === x.userId) ?? "?");
    const probes = [`mail${rand}`, mail("em"), mail("nn"), "@qc.invalid", `boss${rand}`, `shop${rand}`, `0899${digits}`, `17${digits}`, "⠀"];
    const hit: Any[] = []; for (const n of ["คีย์อ่าน", "lo"]) for (const q of probes) { const r = await find(n, q); if (r.length) hit.push([n, q, r]); }
    chk("NK3W-4.4", "ค้นคนด้วยอีเมล/เบอร์ ทั้งตัวหรือบางส่วน: ไม่เจอใคร (เดาไม่ได้จากการมี/ไม่มีผล)", hit.length === 0, hit);
    chk("NK3W-4.5", "ค้นด้วยชื่อจริง และด้วยคำแทน + ท้ายรหัส ยังเจอ", same(await find("lo", `สมชาย ${rand}`), ["ok"]) && (await find("lo", tag("sp"))).includes("sp"), await find("lo", tag("sp")));
    const s = []; for (const q of [`mail${rand}`, `boss${rand}`]) s.push((await go("lo")("GET", `/search?q=${encodeURIComponent(q)}`)).data?.length ?? (await go("lo")("GET", `/search?q=${encodeURIComponent(q)}`)).data?.items?.length);
    chk("NK3W-4.6", "ค้นการ์ดด้วยอีเมลของผู้รับผิดชอบ: ไม่เจอ (ค้นชื่อการ์ด รายละเอียด ป้าย เท่านั้น)", s.every((n) => n === 0), s);
  });

  // ═══ 5 คำสั่งเขียนที่ตอบชื่อคน ═══
  await section("5", "คำตอบของคำสั่งเขียน", async () => {
    const all = WHO.map((k) => uid[k]!); const out: Any[] = [];
    const see = async (name: string, r: Res, want: string[] = []) => out.push([name, r.status, leaks(r.text), want.filter((k) => !r.text.includes(OUT[k]!)), ok2(r) ? "" : r.text.slice(0, 200)]);
    const c = await mkCard("งานเขียน"); await see("ตั้งผู้รับผิดชอบ", await go("owner")("PUT", `/cards/${c}/assignees`, { userIds: all }));
    for (const n of ["owner", "คีย์ผู้ดูแล"]) {
      const r = await go(n)("POST", `/cards/${c}/comments`, { body: `ถึง ${mention("sp")} ${mention("nn")} ${mention("ok")}` }); await see(`เขียนความเห็น ${n}`, r, ["sp", "nn", "ok"]);
      await see(`แก้ความเห็น ${n}`, await go(n)("PATCH", `/comments/${r.data?.id}`, { body: `แก้ ${mention("zw")}` }), n === "owner" ? ["zw"] : []);
    }
    await see("ลองกฎ", await go("owner")("POST", `/boards/${B.id}/automation/rules/dry-run`, { name: "ลอง", kind: "RULE", event: "kanban.card.created", conditions: [], actions: WHO.slice(0, 4).map((k) => ({ type: "assign", params: { userId: uid[k] } })) }), ["sp"]);
    await see("ย้ายไปบอร์ดลับ (บอกคนที่เปิดไม่ได้)", await go("owner")("POST", `/cards/${c}/move-to-board`, { boardId: HIDE.id, columnId: HIDE.todo }), ["sp", "nn", "ok"]);
    chk("NK3W-5.1", "คำตอบของคำสั่งเขียนไม่มีอีเมล/เบอร์ และชื่อ/คำแทนตรงคน", out.every((x) => x[1] < 300 && x[2].length === 0 && x[3].length === 0), out);
  });

  // ═══ 6 ใบแจ้งถึงคนอื่น ═══
  await section("6", "ใบแจ้ง (ในแอป/push/อีเมล) ที่มีชื่อคน", async () => {
    await P.pushDevice.create({ data: { userId: uid.owner, tenantId: T, expoToken: `ExponentPushToken[${rand}]`, platform: "ios" } });
    await P.kanbanWatcher.create({ data: { ...A, targetType: "CARD", targetId: C0, userId: uid.lo } });
    const before = new Date(Date.now() - 1000); pushed.length = 0;
    const N = (await import("@/lib/modules/kanban/notify" as string)) as Any;
    for (const k of WHO) { await CM.addComment({ ...A, actorUserId: uid[k]!, actor: await actorOf(k) }, C0, `@[เจ้าของ](${uid.owner}) ฝากด้วย ${mention("sp")}`); await N.notifyCardAssigned(T, SYS, { id: C0, title: "งานรวม", boardId: B.id }, uid[k]!); }
    const rows = (await P.appNotification.findMany({ where: { tenantId: T, createdAt: { gte: before } }, select: { recipientUserId: true, title: true, body: true } })) as Any[];
    const of = (u: string, t: string) => rows.filter((r) => r.recipientUserId === u && r.title.startsWith(t)).map((r) => r.body as string);
    const m = of(uid.owner!, "มีคนพูดถึงคุณ"), w = of(uid.lo!, "มีความเห็นใหม่"); const a = WHO.map((k) => of(uid[k]!, "ได้รับมอบหมายงาน"));
    chk("NK3W-6.1", "พูดถึงในความเห็น: ขึ้นต้นด้วยชื่อ/คำแทนของผู้เขียน ไม่มีอีเมล/เบอร์", WHO.every((k) => m.some((b) => b.startsWith(`${OUT[k]} พูดถึงคุณ`))) && leaks(m.join()).length === 0, m);
    chk("NK3W-6.2", "ได้รับมอบหมายงาน: ชื่อ/คำแทนของผู้รับ", WHO.every((k, i) => a[i]!.length === 1 && a[i]![0]!.startsWith(`${OUT[k]}: `)), a);
    chk("NK3W-6.3", "ผู้ติดตามได้ใบความเห็นใหม่: ข้อความย่อไม่มีชื่อรูปอีเมลใน @[…]", w.length === WHO.length && leaks(w.join()).length === 0, w);
    chk("NK3W-6.4", "push ที่ออกนอกเครื่องไม่มีอีเมล/เบอร์", pushed.length > 0 && leaks(pushed.map((x) => x.text).join()).length === 0, pushed);
    console.log(`      ใบแจ้ง ${rows.length} ใบ · push ${pushed.length}`);
  });
} catch (e) {
  chk("NK3W-CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3w")).slice(0, 3).join(" ")}` : String(e));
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
    chk("NK3W-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3w =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
