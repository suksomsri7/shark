// QC — บอร์ดงาน ใบ K2b (โครงการ native + API/MCP): ส่งออก CSV · ไทม์ไลน์ · ภาพรวม/ปฏิทินข้ามบอร์ด · มุมมองระดับระบบ · อีเมลเข้าบอร์ด · ตั้งค่า (แจ้งเตือน/การเชื่อมต่อ/คีย์ API)
// เกณฑ์: ledger/native-plan/kanban-briefs/K2-COMMON.md (S1–S5) + K2b.md · โครงและตัวช่วยเดียวกับ qc-kanban-native-k2a.mts
// requires: kanban-seed
//
// REST = route handler จริงด้วยคีย์ API · คน = `runOpAsActor` ด้วย actor kind `user` (คีย์เห็นทุกบอร์ดโดยตั้งใจ D18 ⇒ S3 ต้องใช้คน)
// ข้อมูลที่ใช้ร่วมกับชุดอื่น (AppSystem.settings · User.prefs) จดค่าเดิมก่อนแล้วคืนใน finally
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const { prisma } = await import("@/lib/core/db");
const kq = (await import("./kanban-qc-env.mts" as string)) as { KQC: Any; resolveKanbanScope: (p: Any) => Promise<{ tenantId: string; systemId: string } | null> };
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${typeof act === "string" ? act : JSON.stringify(act)?.slice(0, 400)}`}`);
};
const P = prisma as Any;
const START = new Date();
const TAG = "QC NK2B";
let tid = "", SYS = "", otherTid = "";
const keyIds: string[] = [];
const boardIds: string[] = [];
const inboxIds: string[] = [];
/** ถังเพดานอัตราของคีย์ที่ข้อสอบนี้สร้างเท่านั้น — เพดานต่อนาทีไม่ใช่เรื่องที่ชุดนี้ตรวจ */
const dropBuckets = () => (keyIds.length ? P.chatRateBucket.deleteMany({ where: { OR: keyIds.map((id) => ({ key: { startsWith: "kb:api:", endsWith: `:${id}` } })) } }) : Promise.resolve());
let calls = 0;
/** ค่าเดิมที่ต้องคืน — undefined/null = ยังไม่ได้แตะ */
let settings0: Any = undefined;
let prefs0: Record<string, Any> | null = null;
let seedUsers: string[] = [];
/** พนักงานที่เห็นบอร์ดแต่ไม่มีสิทธิ์จัดการสมาชิก */
const vwNoMember = (person: Any, id: string) => person(id, "STAFF", { "kanban.board.read": true, "kanban.card.update": true });
try {
  const scope = await kq.resolveKanbanScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed");
  tid = scope.tenantId; SYS = scope.systemId;
  const E = JSON.parse(readFileSync(kq.KQC.expectedPath, "utf8"));
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Record<string, (...a: Any[]) => Any>;
  const { mapError } = (await import("@/lib/api/respond" as string)) as { mapError: (e: unknown) => Any };
  const { kanbanMembershipCan } = (await import("@/lib/ai/kanban-ops" as string)) as { kanbanMembershipCan: (m: Any, a: string) => boolean };
  const ak = (await import("@/lib/api-keys/service" as string)) as Record<string, (...a: Any[]) => Promise<Any>>;
  const scopes = (await import("@/lib/api-keys/scopes" as string)) as Record<string, Any>;
  const route = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Record<string, (req: Request, ctx: Any) => Promise<Response>>;
  const uid = { owner: E.users.owner.userId as string, adm: E.users.staff.pook.userId as string, ed: E.users.staff.kitti.userId as string, vw: E.users.staff.thana.userId as string };

  seedUsers = Object.values(uid);

  // ── ผู้เรียก ──────────────────────────────────────────────────────────
  const res = (status: number, body: Any) => ({ status, data: body?.data, code: body?.error?.code as string | undefined, msg: body?.error?.message_th as string | undefined, body });
  const mkKey = async (label: string, scopeList: string[], tenantId = tid, systemId = SYS, createdById: string | null = uid.owner) => {
    const k = await ak.createApiKey({ tenantId }, `${TAG} ${label}`, { scopes: scopeList, systemId, createdById: createdById ?? undefined });
    keyIds.push(k.id); return k.rawKey as string;
  };
  const rest = async (method: string, path: string, key: string, body?: unknown, idem?: string) => {
    if (++calls % 30 === 0) await dropBuckets();
    const headers: Record<string, string> = { authorization: `Bearer ${key}` };
    if (method !== "GET") headers["idempotency-key"] = idem ?? `nk2b-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    const r = await route[method]!(new Request(`http://x/api/v1/kanban${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    return res(r.status, await r.json().catch(() => null));
  };
  const ALL_KEYS = Object.fromEntries([...scopes.expandBundles(["kanban-admin"])].map((s: string) => [s, true]));
  const person = (userId: string, role: string, permissions: Record<string, unknown>) => {
    const membership = { role, unitAccess: [] as string[], permissions };
    return { kind: "user", module: "kanban", tenantId: tid, systemId: SYS, userId, keyName: `${TAG} คน`, scopes: [], membership, can: (a: string) => kanbanMembershipCan(membership, a) };
  };
  const owner = person(uid.owner, "OWNER", {});
  const adm = person(uid.adm, "STAFF", ALL_KEYS); // ADMIN ของบอร์ดหลัก (แถวสมาชิก) · ไม่ใช่สมาชิกบอร์ดลับ
  const ed = person(uid.ed, "STAFF", ALL_KEYS); // EDITOR ของบอร์ดหลัก
  const vw = person(uid.vw, "STAFF", ALL_KEYS); // VIEWER โดยปริยาย (บอร์ด TENANT) — คีย์ชั้น 1 ครบ เพื่อพิสูจน์ด่านชั้น 2 ล้วน ๆ
  const none = person(uid.vw, "STAFF", {}); // ไม่มีสิทธิ์โมดูลเลย
  const as = async (actor: Any, opId: string, params: Record<string, string>, input: unknown = {}) => {
    const op = KANBAN_OPS.find((o) => o.id === opId);
    if (!op) return res(0, { error: { code: "no_op", message_th: `ไม่มี op ${opId}` } });
    const v = validateOpInput(op, input);
    if (!v.ok) return res(422, { error: { code: "validation", message_th: JSON.stringify(v.details) } });
    try { const r = await runOpAsActor(op, actor, { input: v.input, params, requestId: "qc-nk2b", ...(op.kind === "danger" ? { reason: "ทดสอบ K2b" } : {}) }); return res(200, { data: r.data }); }
    catch (e) { const m = mapError(e); return res(m.status, { error: { code: m.code, message_th: m.message_th } }); }
  };

  // ── ข้อมูล: B (TENANT) · X (PRIVATE มีแต่เจ้าของ) · T (ร้านอื่น) ─────────────
  const mkBoard = async (tenantId: string, systemId: string, name: string, visibility: string) => {
    const b = await P.kanbanBoard.create({ data: { tenantId, systemId, name: `${TAG} ${name}`, visibility } }); boardIds.push(b.id);
    const col = (n: string, position: string, extra: Any = {}) => P.kanbanColumn.create({ data: { tenantId, systemId, boardId: b.id, name: n, position, ...extra } });
    const todo = await col("รอทำ", "a0"); const doing = await col("กำลังทำ", "a1"); const full = await col("เต็ม", "a2", { wipLimit: 1 }); const done = await col("เสร็จ", "a3", { isDoneColumn: true });
    const label = await P.kanbanLabel.create({ data: { tenantId, systemId, boardId: b.id, name: "ด่วน", color: "RED" } }).catch(() => P.kanbanLabel.create({ data: { tenantId, systemId, boardId: b.id, name: "ด่วน" } }));
    const card = async (title: string, columnId = todo.id) => {
      const n = (await P.kanbanBoard.update({ where: { id: b.id }, data: { cardNoSeq: { increment: 1 } } })).cardNoSeq as number; // ใช้ตัวนับจริง (service ก็เดินตัวนับนี้)
      return P.kanbanCard.create({ data: { tenantId, systemId, boardId: b.id, columnId, title, position: `a${n.toString().padStart(3, "0")}V`, cardNo: n } });
    };
    const tpl = (name: string, sortOrder: number) => P.kanbanCardTemplate.create({ data: { tenantId, systemId, boardId: b.id, name, title: `งาน ${name}`, labelIds: [label.id], checklists: [{ title: "ขั้นตอน", items: ["ก", "ข"] }], fieldValues: {}, sortOrder } });
    const field = (name: string, sortOrder: number) => P.kanbanCustomField.create({ data: { tenantId, boardId: b.id, name, type: "TEXT", sortOrder } });
    const view = (name: string, vscope: string, ownerUserId: string | null, sortOrder = 0) => P.kanbanBoardView.create({ data: { tenantId, systemId, boardId: b.id, name, scope: vscope, ownerUserId, config: { view: "board" }, sortOrder } });
    const rule = (name: string, kind: string, actions: Any[], extra: Any = {}) => P.automationRule.create({ data: { tenantId, systemId, boardId: b.id, name, kind, event: kind === "RULE" ? "kanban.card.created" : "", conditions: [], actions, actionType: "NOTIFY", actionConfig: {}, enabled: true, ...extra } });
    return { id: b.id as string, todo, doing, full, done, label, card, tpl, field, view, rule };
  };
  const B = await mkBoard(tid, SYS, "หลัก", "TENANT");
  const X = await mkBoard(tid, SYS, "ลับ", "PRIVATE");
  await P.kanbanBoardMember.createMany({ data: [{ tenantId: tid, boardId: B.id, userId: uid.adm, role: "ADMIN" }, { tenantId: tid, boardId: B.id, userId: uid.ed, role: "EDITOR" }] });
  const t2 = await prisma.tenant.create({ data: { name: `${TAG} ร้านอื่น`, slug: `qc-nk2b-${Date.now()}` } }); otherTid = t2.id;
  const s2 = await (await import("@/lib/modules/system/service")).createSystem(t2.id, "KANBAN", "B");
  const T = await mkBoard(t2.id, s2.id, "ร้านอื่น", "TENANT");

  const kAdmin = await mkKey("admin", scopes.expandBundles(["kanban-admin"]));
  const kEdit = await mkKey("edit", scopes.expandBundles(["kanban-edit"]));
  const kRead = await mkKey("read", scopes.expandBundles(["kanban-read"]));
  const kOther = await mkKey("other", scopes.expandBundles(["kanban-admin"]), t2.id, s2.id);
  const ownerCtx = { tenantId: tid, systemId: SYS, actorUserId: uid.owner };

  // ═══ 0 ทะเบียน ═══
  const NEW = ["boards.export.csv", "reports.export.csv", "boards.timeline", "overview", "calendar", "views.system.list", "views.system.create", "boards.email.get", "boards.email.enable", "boards.email.rotate", "settings.notify.get", "settings.notify.set", "settings.integrations.get", "settings.integrations.set", "settings.apiKeys.list", "settings.apiKeys.create", "settings.apiKeys.revoke"];
  const ids = KANBAN_OPS.map((o) => o.id); const src = readFileSync("scripts/qc-kanban-native-k2b.mts", "utf8"); const opOf = (i: string) => KANBAN_OPS.find((o) => o.id === i);
  chk("NK2B-0.1", `op ใหม่ครบ ${NEW.length} ตัว · id และ method+path ไม่ซ้ำทั้งทะเบียน`, NEW.every((i) => ids.includes(i)) && new Set(ids).size === ids.length && new Set(KANBAN_OPS.map((o) => `${o.method} ${o.path}`)).size === ids.length, NEW.filter((i) => !ids.includes(i)));
  const noTest = NEW.filter((i) => { const t = opOf(i)?.test; return !t || !src.includes(`"${t}"`); });
  chk("NK2B-0.2", "op ใหม่ทุกตัวชี้ไปข้อสอบที่มีจริงในไฟล์นี้ · ยังไม่ประกาศ tool", noTest.length === 0 && NEW.every((i) => !opOf(i)?.tool), noTest);
  chk("NK2B-0.3", "ของที่ย้อนไม่ได้ (หมุนที่อยู่ · เพิกถอนคีย์) = danger · ค่าลับประกาศ replaySecrets", ["boards.email.rotate", "settings.apiKeys.revoke"].every((i) => opOf(i)?.kind === "danger") && ["boards.email.enable", "boards.email.rotate"].every((i) => opOf(i)?.replaySecrets?.includes("address") && opOf(i)?.replaySecrets?.includes("key")) && opOf("settings.apiKeys.create")?.replaySecrets?.includes("rawKey"));

  const why = (r: Any) => ({ status: r.status, code: r.code, msg: r.msg }); const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b); const js = (v: unknown) => JSON.parse(JSON.stringify(v));
  const kActor = (p: Any) => ({ userId: p.userId, role: p.membership.role, unitAccess: p.membership.unitAccess, permissions: p.membership.permissions });
  const ctxOf = (p: Any) => ({ tenantId: tid, systemId: SYS, actorUserId: p.userId });
  const NONE = "nk2b-no-such-id";
  /** ไฟล์ดิบ (ไบต์ต่อไบต์ — `text()` กลืน BOM) */
  const file = async (path: string, key: string) => { const r = await route.GET!(new Request(`http://x/api/v1/kanban${path}`, { headers: { authorization: `Bearer ${key}`, accept: "text/csv" } }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) }); return { status: r.status, type: r.headers.get("content-type") ?? "", bytes: Buffer.from(await r.arrayBuffer()) }; };
  const upd = (id: string, data: Any) => P.kanbanCard.update({ where: { id }, data });
  const m = { reports: (await import("@/lib/modules/kanban/reports" as string)) as Any, tl: (await import("@/lib/modules/kanban/timeline" as string)) as Any, ov: (await import("@/lib/modules/kanban/overview" as string)) as Any, cal: (await import("@/lib/modules/kanban/system-calendar" as string)) as Any, views: (await import("@/lib/modules/kanban/views" as string)) as Any, mail: (await import("@/lib/modules/kanban/boards-email" as string)) as Any, integ: (await import("@/lib/modules/kanban/integrations" as string)) as Any };

  // การ์ดร่วม: B 3 ใบ (มีสูตรในชื่อ) · X 1 ใบ (ลับ)
  const c1 = await B.card('=1+1 "งาน, สูตร"'); const c2 = await B.card("ตรวจถัง", B.doing.id); const c3 = await B.card("ไม่มีกำหนด"); const cx = await X.card("NK2B-ความลับ");
  await upd(c1.id, { startAt: new Date("2026-10-05T02:00:00Z"), dueAt: new Date("2026-10-08T10:00:00Z") }); await upd(c2.id, { dueAt: new Date("2026-10-20T10:00:00Z") }); await upd(cx.id, { dueAt: new Date("2026-10-09T10:00:00Z") });
  await P.kanbanCardAssignee.create({ data: { tenantId: tid, cardId: c1.id, userId: uid.ed } }); await P.kanbanCardLabel.create({ data: { tenantId: tid, cardId: c1.id, labelId: B.label.id } }); await upd(c1.id, { assigneeUserId: uid.ed, labels: ["ด่วน"] });

  // ═══ 1 boards.export.csv ═══
  {
    const p = `/boards/${B.id}/export`; const web = await m.reports.exportCardsCsv(ctxOf(owner), kActor(owner), B.id, { now: new Date(), filters: {} }); const webQ = await m.reports.exportCardsCsv(ctxOf(owner), kActor(owner), B.id, { now: new Date(), filters: { q: "ตรวจ" } });
    const j = await rest("GET", p, kRead); const f = await file(p, kRead); const q = await file(`${p}?q=${encodeURIComponent("ตรวจ")}`, kRead);
    chk("NK2B-1.S1", "CSV ตรงกับปุ่มเว็บทุกไบต์ ทั้งแบบ JSON และไฟล์ (Accept: text/csv) · เคารพตัวกรอง · มี BOM เดียว", j.status === 200 && j.data.csv === web && f.status === 200 && /text\/csv/.test(f.type) && f.bytes.equals(Buffer.from(web, "utf8")) && q.bytes.equals(Buffer.from(webQ, "utf8")) && webQ !== web && webQ.includes("ตรวจถัง") && !webQ.includes("ไม่มีกำหนด"), { j: j.data?.csv?.slice(0, 200), web: web.slice(0, 200), f: f.status });
    chk("NK2B-1.S5", "ชื่อการ์ดที่ขึ้นต้นด้วย = ถูกกันสูตร (เท่าเว็บ)", web.includes("\"'=1+1") && j.data?.csv?.includes("\"'=1+1"), web.slice(0, 300));
    const v = await as(vw, "boards.export.csv", { id: B.id }); const n = await as(none, "boards.export.csv", { id: B.id });
    chk("NK2B-1.S2", "VIEWER ส่งออกได้ · ไม่มีสิทธิ์โมดูล = 403", v.status === 200 && v.data.csv === web && n.status === 403, { v: why(v), n });
    const h = await as(adm, "boards.export.csv", { id: X.id }); const o = await rest("GET", p, kOther);
    chk("NK2B-1.S3", "บอร์ดลับ = 404", h.status === 404, h); chk("NK2B-1.S4", "คีย์ร้านอื่น = 404", o.status === 404, o);
  }

  // ═══ 2 reports.export.csv ═══
  {
    const bad: Any[] = []; const now = new Date();
    for (const kind of ["overdue", "workload", "throughput", "aging"]) { const web = await m.reports.exportReportCsv(ctxOf(owner), kActor(owner), kind, { now, boardId: B.id }); const f = await file(`/reports/export?kind=${kind}&boardId=${B.id}`, kAdmin); const j = await rest("GET", `/reports/export?kind=${kind}&boardId=${B.id}`, kAdmin); if (f.status !== 200 || !f.bytes.equals(Buffer.from(web, "utf8")) || j.data?.csv !== web) bad.push({ kind, f: f.status, j: why(j) }); }
    chk("NK2B-2.S1", "4 ชนิดตรงกับปุ่มเว็บทุกไบต์ (ไฟล์และ JSON)", bad.length === 0, bad);
    const mgr = person(uid.adm, "MANAGER", {}); const r1 = await as(mgr, "reports.export.csv", {}, { kind: "workload" }); const r2 = await as(person(uid.adm, "STAFF", { "kanban.board.read": true }), "reports.export.csv", {}, { kind: "workload" }); const r3 = await rest("GET", "/reports/export?kind=workload", kEdit); const r4 = await as(person(uid.adm, "MANAGER", { "kanban.report.view": true }), "reports.export.csv", {}, { kind: "workload" });
    chk("NK2B-2.S2", "MANAGER/STAFF ที่ไม่มีคีย์รายงาน = 403 · คีย์ edit = 403 · MANAGER ที่มีคีย์ = ได้", r1.status === 403 && r2.status === 403 && r3.status === 403 && r3.code === "scope_missing" && r4.status === 200, { r1: why(r1), r2: why(r2), r3: why(r3), r4: why(r4) });
    const h = await as(adm, "reports.export.csv", {}, { kind: "aging", boardId: X.id }); const all = await as(adm, "reports.export.csv", {}, { kind: "aging" }); const o = await rest("GET", `/reports/export?kind=aging&boardId=${B.id}`, kOther); const bk = await rest("GET", "/reports/export?kind=salary", kAdmin);
    chk("NK2B-2.S3", "ระบุบอร์ดลับ = 404 · ไม่ระบุ = ไม่มีบอร์ดลับในไฟล์", h.status === 404 && all.status === 200 && !all.data.csv.includes(`${TAG} ลับ`) && all.data.csv.includes(`${TAG} หลัก`), { h, all }); chk("NK2B-2.S4", "คีย์ร้านอื่น = 404 · ชนิดที่ไม่รู้จัก = 422", o.status === 404 && bk.status === 422, { o, bk });
  }

  // ═══ 3 boards.timeline ═══
  {
    const p = `/boards/${B.id}/timeline`; const FROM = new Date("2026-10-04T17:00:00Z"); const span = (d: number) => ({ from: FROM, to: new Date(FROM.getTime() + d * 86_400_000 - 1), now: new Date() });
    const bad: Any[] = [];
    for (const [zoom, days] of [["week", 14], ["month", 42], ["quarter", 91]] as const) for (const group of ["column", "assignee", "label"]) { const web = js(await m.tl.listBoardTimeline(ctxOf(owner), kActor(owner), B.id, { ...span(days), group, filters: {} })); const r = await rest("GET", `${p}?zoom=${zoom}&group=${group}&from=2026-10-07`, kRead); const { zoom: z, from, ...dto } = r.data ?? {}; if (r.status !== 200 || !same(dto, web) || z !== zoom || from !== "2026-10-05") bad.push({ zoom, group, r, web }); }
    chk("NK2B-3.S1", "ซูม 3 × จัดกลุ่ม 3 ตรงกับหน้าเว็บ · จุดเริ่มถอยไปวันจันทร์ (เวลาไทย)", bad.length === 0, bad[0]);
    const v = await as(vw, "boards.timeline", { id: B.id }, { from: "2026-10-05", q: "สูตร" }); const n = await as(none, "boards.timeline", { id: B.id }); const def = await as(vw, "boards.timeline", { id: B.id });
    chk("NK2B-3.S2", "VIEWER ได้ · ตัวกรองทำงาน · ค่าเริ่มต้น = เดือน/คอลัมน์/สัปดาห์นี้ · ไม่มีสิทธิ์โมดูล = 403", v.status === 200 && v.data.rows.flatMap((x: Any) => x.bars).map((b: Any) => b.cardId).join() === c1.id && def.status === 200 && def.data.zoom === "month" && Date.parse(def.data.range.to) - Date.parse(def.data.range.from) === 42 * 86_400_000 - 1 && def.data.rows.length === 4 && n.status === 403, { v, n, def: why(def) });
    const h = await as(adm, "boards.timeline", { id: X.id }); const o = await rest("GET", p, kOther); const bd = await rest("GET", `${p}?from=2026-02-31`, kRead); const bz = await rest("GET", `${p}?zoom=year`, kRead);
    chk("NK2B-3.S3", "บอร์ดลับ = 404", h.status === 404, h); chk("NK2B-3.S4", "คีย์ร้านอื่น = 404", o.status === 404, o); chk("NK2B-3.S5", "วันที่ไม่มีจริง/ซูมแปลก = 422", bd.status === 422 && bz.status === 422, { bd, bz });
  }

  // ═══ 4 overview ═══
  {
    const now = new Date(); const web = js(await m.ov.listCrossBoard(ctxOf(adm), kActor(adm), { now, filters: { board: [B.id] }, group: "due", sort: "due", page: 1, pageSize: 2 })); const kpi = await m.ov.crossBoardTotals(ctxOf(adm), kActor(adm), { now });
    const r = await as({ ...adm, via: "app" }, "overview", {}, { board: B.id, group: "due", sort: "due", page: "1", pageSize: "2" }); const { totals, ...rest1 } = r.data ?? {};
    chk("NK2B-4.S1", "แถว/กลุ่ม/เรียง/แบ่งหน้า และ KPI 4 ค่า ตรงกับหน้าเว็บของคนเดียวกัน", r.status === 200 && same(rest1, web) && same(totals, kpi) && rest1.total === 3 && rest1.rows.length === 2 && kpi.open > 0, { r, web, kpi });
    const own = await as(owner, "overview", {}, { board: X.id }); const h = await as(adm, "overview", {}, { board: X.id }); const nn = await as(adm, "overview", {}, { board: NONE }); const ownKpi = own.data?.totals;
    chk("NK2B-4.S3", "บอร์ดลับ: เจ้าของเห็น · คนนอกได้ผลเดียวกับ id ที่ไม่มีจริง (ไม่มีแถว ไม่อยู่ในตัวเลือก ไม่ถูกนับใน KPI)", own.data?.rows?.length === 1 && h.status === 200 && same(h.data, nn.data) && h.data.rows.length === 0 && !JSON.stringify(h.data).includes(X.id) && ownKpi.open > kpi.open, { h, ownKpi, kpi });
    const k = await rest("GET", `/overview?board=${B.id}&assignee=${uid.ed}`, kRead); const o = await rest("GET", `/overview?board=${B.id}`, kOther); const n = await as(none, "overview", {}); const b = await rest("GET", "/overview?group=label", kRead);
    chk("NK2B-4.S2", "คีย์อ่านใช้ได้ + ตัวกรองคน · ไม่มีสิทธิ์โมดูล = 403 · จัดกลุ่มแปลก = 422", k.status === 200 && k.data.rows.map((x: Any) => x.id).join() === c1.id && n.status === 403 && b.status === 422, { k: why(k), n, b }); chk("NK2B-4.S4", "คีย์ร้านอื่นไม่เห็นของเรา", o.status === 200 && o.data.rows.length === 0 && !JSON.stringify(o.data).includes(B.id), o);
  }

  // ═══ 5 calendar ═══
  {
    const from = new Date(Date.UTC(2026, 9, 1) - 7 * 3_600_000 - 6 * 86_400_000); const to = new Date(Date.UTC(2026, 10, 1) - 7 * 3_600_000 + 6 * 86_400_000); const web = js(await m.cal.listSystemCalendar(ctxOf(adm), kActor(adm), { from, to, now: new Date(), boardIds: [B.id] }));
    const r = await as(adm, "calendar", {}, { month: "2026-10", board: B.id }); const rr = await as(adm, "calendar", {}, { from: from.toISOString(), to: to.toISOString(), board: B.id });
    chk("NK2B-5.S1", "เดือน 2026-10 ตรงกับหน้าเว็บ (เดือน ±6 วัน) · ส่งช่วงเองได้ผลเดียวกัน", r.status === 200 && same(r.data, web) && same(rr.data, web) && web.boards[0]?.count === 2, { r, web });
    const own = await as(owner, "calendar", {}, { month: "2026-10" }); const all = await as(adm, "calendar", {}, { month: "2026-10" }); const h = await as(adm, "calendar", {}, { month: "2026-10", board: X.id }); const nn = await as(adm, "calendar", {}, { month: "2026-10", board: NONE });
    chk("NK2B-5.S3", "การ์ดบอร์ดลับ: เจ้าของเห็น · คนนอกไม่เห็น และผลเท่า id ที่ไม่มีจริง", JSON.stringify(own.data).includes(cx.id) && all.status === 200 && !JSON.stringify(all.data).includes(cx.id) && !JSON.stringify(all.data).includes(X.id) && same(h.data, nn.data), { h, nn });
    const o = await rest("GET", "/calendar?month=2026-10", kOther); const n = await as(none, "calendar", {}); const bad = await Promise.all(["month=2026-13", "from=2026-10-01T00:00:00Z", "from=2026-10-02T00:00:00Z&to=2026-10-01T00:00:00Z", "from=2020-01-01T00:00:00Z&to=2026-10-01T00:00:00Z", "month=2026-10&from=2026-10-01T00:00:00Z&to=2026-10-02T00:00:00Z"].map((q) => rest("GET", `/calendar?${q}`, kRead)));
    chk("NK2B-5.S2", "ไม่มีสิทธิ์โมดูล = 403", n.status === 403, n); chk("NK2B-5.S4", "คีย์ร้านอื่นไม่เห็นของเรา", o.status === 200 && !JSON.stringify(o.data).includes(B.id), o); chk("NK2B-5.S5", "เดือนผิด/ส่งครึ่งช่วง/กลับหัว/เกิน 366 วัน/ส่งทั้งสองแบบ = 422", bad.every((b) => b.status === 422), bad.map((b) => b.status));
  }

  // ═══ 6 views.system.* ═══
  {
    const cfg = { view: "table", filters: { due: "overdue" }, sort: "due", group: "board" }; const row = (id: string) => P.kanbanBoardView.findUnique({ where: { id } }); const cnt = () => P.kanbanBoardView.count({ where: { boardId: null, name: { startsWith: TAG } } });
    const p1 = await as(vw, "views.system.create", {}, { name: `${TAG} ส่วนตัว`, config: cfg }); const t1 = await as(owner, "views.system.create", {}, { name: `${TAG} ทีม`, scope: "BOARD", config: cfg }); const pr = await row(p1.data?.id ?? "x"); const l = await as(vw, "views.system.list", {}); const web = js(await m.views.listViews(ctxOf(vw), kActor(vw), null));
    chk("NK2B-6.S1", "สร้างส่วนตัว (ใครก็ได้ที่เข้าโมดูลได้) · ทั้งทีม (เจ้าของร้าน) · รายการ = ตัวอ่านของหน้าภาพรวม ทีมมาก่อน", p1.status === 200 && t1.status === 200 && pr?.boardId === null && pr.ownerUserId === uid.vw && pr.config.view === "table" && pr.config.filters.due === "overdue" && pr.config.group === "board" && l.status === 200 && same(l.data, web) && l.data[0]?.scope === "BOARD" && l.data.some((x: Any) => x.id === p1.data.id), { p1, t1, l });
    const n0 = await cnt(); const s = await as(adm, "views.system.create", {}, { name: `${TAG} แฮก`, scope: "BOARD", config: cfg }); const k = await rest("POST", "/views", kAdmin, { name: `${TAG} แฮก`, scope: "BOARD", config: cfg }); const n = await as(none, "views.system.create", {}, { name: `${TAG} แฮก`, config: cfg }); const bad = await as(vw, "views.system.create", {}, { name: `${TAG} แฮก`, config: { view: "x" } });
    const kNo = await mkKey("nobody", scopes.expandBundles(["kanban-admin"]), tid, SYS, null); const nob = await rest("POST", "/views", kNo, { name: `${TAG} แฮก`, config: cfg });
    chk("NK2B-6.S2", "ทั้งทีมโดยไม่ใช่เจ้าของร้าน = 403 (คนและคีย์ admin) · ไม่มีสิทธิ์โมดูล = 403 · config ผิด = 422 · คีย์ไม่รู้ผู้ออก = 403 (ไม่บันทึก id คีย์เป็นเจ้าของ)", s.status === 403 && k.status === 403 && n.status === 403 && bad.status === 422 && nob.status === 403 && (await cnt()) === n0, { s, k, n, bad, nob });
    const mine = await as(ed, "views.system.list", {}); const d0 = why(await as(owner, "views.delete", { id: p1.data.id })); const dn = why(await as(owner, "views.delete", { id: NONE })); const dt = await as(adm, "views.delete", { id: t1.data.id });
    chk("NK2B-6.S3", "มุมมองส่วนตัวของคนอื่นไม่โผล่ · ลบของคนอื่น = 404 ข้อความเดียวกับไม่มีจริง · ลบของทีมโดยไม่ใช่เจ้าของ = 403", mine.status === 200 && !mine.data.some((x: Any) => x.id === p1.data.id) && d0.status === 404 && same(d0, dn) && dt.status === 403 && (await cnt()) === n0, { d0, dn, dt });
    const o = await rest("GET", "/views", kOther); const od = await rest("DELETE", `/views/${t1.data.id}`, kOther);
    chk("NK2B-6.S4", "คีย์ร้านอื่นไม่เห็น/ลบไม่ได้ (404)", o.status === 200 && !o.data.some((x: Any) => x.id === t1.data.id) && od.status === 404, { o, od });
    const x1 = await as(vw, "views.delete", { id: p1.data.id }); const x2 = await as(owner, "views.delete", { id: t1.data.id });
    chk("NK2B-6.S5", "`views.delete` เดิมลบมุมมองระบบได้: ของตัวเอง · ของทีมโดยเจ้าของร้าน", x1.status === 200 && x2.status === 200 && !(await row(p1.data.id)) && !(await row(t1.data.id)), { x1, x2 });
  }

  // ═══ 7 boards.email.* ═══
  {
    const p = `/boards/${B.id}/email`; const key = async (id = B.id) => (await P.kanbanBoard.findUnique({ where: { id } })).emailKey as string | null; const conf = { confirm: true, reason: "ที่อยู่หลุดออกนอกทีม" };
    const g0 = await rest("GET", p, kAdmin); const e1 = await rest("POST", p, kAdmin, {}, "nk2b-mail-1"); const k1 = await key(); const e2 = await as(adm, "boards.email.enable", { id: B.id }); const g1 = await as(adm, "boards.email.get", { id: B.id });
    chk("NK2B-7.S1", "ยังไม่เปิด = ว่าง (ไม่สร้างเอง) · เปิด = ที่อยู่ตรงกับฐาน · เปิดซ้ำ = ที่อยู่เดิม · อ่านได้ค่าเดียวกัน", g0.status === 200 && g0.data.enabled === false && g0.data.address === null && e1.status === 200 && !!k1 && e1.data.key === k1 && e1.data.address === m.mail.boardEmailAddress(k1) && e2.data?.key === k1 && g1.data?.address === e1.data.address, { g0, e1, e2, g1 });
    const nc = await rest("POST", `${p}/rotate`, kAdmin, { reason: "ไม่ยืนยันมา" }); const same1 = (await key()) === k1; const rp = await rest("POST", `${p}/rotate`, kAdmin, conf, "nk2b-mail-2"); const k2 = await key();
    chk("NK2B-7.S5", "หมุนต้องมี confirm · หมุนแล้วที่อยู่เก่าหาบอร์ดไม่เจอ ที่อยู่ใหม่เจอ", nc.status === 409 && same1 && rp.status === 200 && !!k2 && k2 !== k1 && rp.data.key === k2 && (await m.mail.findBoardByEmailKey(k1)) === null && (await m.mail.findBoardByEmailKey(k2))?.boardId === B.id, { nc, rp });
    const rep = await rest("POST", `${p}/rotate`, kAdmin, conf, "nk2b-mail-2"); const secrets = [k1!, k2!]; const leak = (v: unknown) => secrets.some((s) => JSON.stringify(v ?? null).includes(s));
    const idem = await P.apiIdempotency.findMany({ where: { idemKey: { startsWith: "nk2b-mail-" } } }); const audit = await P.auditLog.findMany({ where: { tenantId: tid, createdAt: { gte: START }, action: { startsWith: "kanban.api.boards.email" } } }); const acts = await P.kanbanActivity.findMany({ where: { boardId: B.id } });
    const others = await Promise.all([`/boards/${B.id}`, "/boards", `/boards/${B.id}/activity`, `/boards/${B.id}/table`, "/settings/integrations", "/overview"].map((x) => rest("GET", x, kAdmin)));
    chk("NK2B-7.S5b", "ที่อยู่ลับไม่อยู่ในแถวกันซ้ำ/คำตอบซ้ำ/บันทึกตรวจสอบ/ประวัติบอร์ด/ผลของ op อื่น", rep.status === 200 && rep.data.address === null && rep.data.key === null && (await key()) === k2 && idem.length >= 2 && !leak(idem) && audit.length >= 2 && !leak(audit) && acts.length > 0 && !leak(acts) && others.every((x) => x.status === 200) && !leak(others), { rep, idem: idem.length, audit: audit.length });
    const low: Any[] = []; for (const op of ["boards.email.get", "boards.email.enable", "boards.email.rotate"]) for (const a of [vw, ed, person(uid.adm, "STAFF", { "kanban.board.read": true, "kanban.card.update": true })]) { const r = await as(a, op, { id: B.id }, op.endsWith("rotate") ? { reason: "ทดสอบ" } : {}); if (r.status !== 403 || leak(r)) low.push({ op, r }); }
    const ke = await rest("GET", p, kEdit); const ke2 = await rest("POST", `${p}/rotate`, kEdit, conf);
    chk("NK2B-7.S2", "VIEWER/EDITOR/ผู้ดูแลที่ไม่มีคีย์สมาชิก และคีย์ edit = 403 ทั้ง 3 op · ไม่เห็นที่อยู่ · ที่อยู่ไม่เปลี่ยน", low.length === 0 && ke.status === 403 && ke2.status === 403 && !leak([ke, ke2]) && (await key()) === k2, low);
    const h = await Promise.all(["boards.email.get", "boards.email.enable", "boards.email.rotate"].map((op) => as(adm, op, { id: X.id }, op.endsWith("rotate") ? { reason: "ทดสอบ" } : {}))); const o = await Promise.all([rest("GET", p, kOther), rest("POST", p, kOther), rest("POST", `${p}/rotate`, kOther, conf)]);
    chk("NK2B-7.S3", "บอร์ดลับ = 404 · ไม่มีที่อยู่เกิด", h.every((x) => x.status === 404) && (await key(X.id)) === null, h); chk("NK2B-7.S4", "คีย์ร้านอื่น = 404 · ที่อยู่ไม่เปลี่ยน", o.every((x) => x.status === 404) && (await key()) === k2, o);
  }

  // ═══ 8 settings.notify.* ═══
  {
    const raw = async (id: string) => (await prisma.user.findUnique({ where: { id }, select: { prefs: true } }))!.prefs as Any; prefs0 = { [uid.vw]: await raw(uid.vw), [uid.owner]: await raw(uid.owner) };
    await prisma.user.update({ where: { id: uid.vw }, data: { prefs: { navCollapsed: true, appTheme: { x: 1 } } } });
    const g0 = await as(vw, "settings.notify.get", {}); const r = await as(vw, "settings.notify.set", {}, { emailMode: "INSTANT" }); const r2 = await as(vw, "settings.notify.set", {}, { digest: "WEEKLY" }); const after = await raw(uid.vw); const g1 = await as(vw, "settings.notify.get", {});
    chk("NK2B-8.S1", "อ่านค่าเริ่มต้น · ตั้งทีละช่อง · ค่าอื่นใน prefs (เมนู/ธีม) ไม่หาย", same(g0.data, { emailMode: "HOURLY", digest: "DAILY" }) && r.status === 200 && same(r2.data, { emailMode: "INSTANT", digest: "WEEKLY" }) && same(g1.data, r2.data) && after.navCollapsed === true && after.appTheme.x === 1, { g0, r, r2, after });
    const k = await rest("GET", "/settings/notifications", kAdmin); const k2 = await rest("PATCH", "/settings/notifications", kAdmin, { emailMode: "OFF" }); const n = await as(none, "settings.notify.set", {}, { emailMode: "OFF" });
    chk("NK2B-8.S2", "คีย์ API ไม่ใช่คน = 403 person_required ทั้งอ่านและตั้ง (ค่านี้ใช้ทุกร้านของคนนั้น) · ไม่มีสิทธิ์โมดูล = 403", [k, k2].every((x) => x.status === 403 && x.code === "person_required") && n.status === 403 && same(await raw(uid.owner), prefs0[uid.owner]), { k, k2, n });
    const u = await as(vw, "settings.notify.set", {}, { userId: uid.owner, emailMode: "OFF" }); const b = await as(vw, "settings.notify.set", {}, { emailMode: "WHENEVER" }); const e = await as(vw, "settings.notify.set", {}, {});
    chk("NK2B-8.S5", "ส่ง userId/ค่าแปลก/ไม่ส่งอะไร = 422 · ไม่มีใครเปลี่ยน", [u, b, e].every((x) => x.status === 422) && same(await raw(uid.vw), after) && same(await raw(uid.owner), prefs0[uid.owner]), { u, b, e });
  }

  // ═══ 9 settings.integrations.* ═══
  {
    const sys = () => P.appSystem.findUnique({ where: { id: SYS } }); settings0 = (await sys()).settings; const base = { ...(settings0 as Any ?? {}), nk2bOther: 1 }; delete base.integrations; await P.appSystem.update({ where: { id: SYS }, data: { settings: base } });
    const cur = async () => (await sys()).settings as Any; const p = "/settings/integrations";
    const g0 = await rest("GET", p, kRead); const s1 = await rest("PATCH", p, kAdmin, { cardFromForm: { enabled: true, boardId: B.id, columnId: B.todo.id } }); const s2x = await rest("PATCH", p, kAdmin, { cardFromForm: { enabled: false } }); const web = js(await m.integ.getIntegrations(tid, SYS)); const g1 = await rest("GET", p, kAdmin);
    chk("NK2B-9.S1", "ค่าเริ่มต้นปิดทุกตัว · ตั้งปลายทาง · ปิดชั่วคราวแล้วปลายทางยังอยู่ · ค่าอื่นของระบบไม่หาย · อ่านตรงกับหน้าเว็บ", g0.status === 200 && same(g0.data.integrations, m.integ.defaultIntegrations()) && s1.status === 200 && s2x.status === 200 && web.cardFromForm.enabled === false && web.cardFromForm.boardId === B.id && web.cardFromForm.columnId === B.todo.id && same(g1.data.integrations, web) && (await cur()).nk2bOther === 1, { g0, s1, s2x, web });
    const snap = JSON.stringify(await cur()); const same9 = async () => JSON.stringify(await cur()) === snap; const on = (boardId: string, extra: Any = {}) => ({ cardOnLeave: { enabled: true }, cardFromForm: { enabled: true, boardId, ...extra } });
    const l1 = await as(person(uid.adm, "STAFF", { "kanban.board.read": true }), "settings.integrations.set", {}, { cardOnLeave: { enabled: true } }); const l2 = await as(person(uid.adm, "MANAGER", {}), "settings.integrations.set", {}, { cardOnLeave: { enabled: true } }); const l3 = await rest("PATCH", p, kEdit, { cardOnLeave: { enabled: true } }); const l4 = await as(ed, "settings.integrations.set", {}, on(B.id));
    chk("NK2B-9.S2", "STAFF/MANAGER ที่ไม่มีคีย์กฎอัตโนมัติ และคีย์ edit = 403 · ไม่ใช่ผู้ดูแลบอร์ดปลายทาง = 403 · ไม่มีอะไรเปลี่ยน", [l1, l2, l3, l4].every((x) => x.status === 403) && (await same9()), { l1, l2, l3, l4 });
    const h = why(await as(adm, "settings.integrations.set", {}, on(X.id))); const nn = why(await as(adm, "settings.integrations.set", {}, on(NONE))); const t = why(await rest("PATCH", p, kAdmin, on(T.id)));
    chk("NK2B-9.S3", "บอร์ดลับ = id ที่ไม่มีจริง = บอร์ดร้านอื่น (404 ข้อความเดียวกัน) · สวิตช์ตัวอื่นในคำสั่งเดียวกันไม่ถูกเขียน", h.status === 404 && same(h, nn) && same(h, t) && (await same9()), { h, nn, t });
    const bad = await Promise.all([on(B.id, { columnId: X.todo.id }), on(B.id, { columnId: T.todo.id }), { cardFromForm: { columnId: T.todo.id } }, { cardFromForm: { columnId: B.doing.id } }, { nothing: { enabled: true } }, {}, { cardOnVoidedSale: { minSatang: -1 } }].map((x) => rest("PATCH", p, kAdmin, x)));
    chk("NK2B-9.S4", "คอลัมน์ของบอร์ด/ร้านอื่น · ส่งคอลัมน์โดยไม่บอกบอร์ด · คีย์แปลก · ว่าง · ค่าติดลบ = 422 ไม่มีอะไรเปลี่ยน", bad.every((x) => x.status === 422) && (await same9()), bad.map(why)); const ot = await rest("GET", p, kOther); chk("NK2B-9.S4b", "คีย์ร้านอื่นอ่านได้แต่ของร้านตัวเอง", ot.status === 200 && !JSON.stringify(ot.data).includes(B.id), ot);
    await rest("PATCH", p, kAdmin, { cardFromForm: { boardId: X.id } }); const moved = await cur(); const hid = await as(adm, "settings.integrations.get", {}); const see = await as(owner, "settings.integrations.get", {});
    chk("NK2B-9.S5", "เปลี่ยนบอร์ดโดยไม่ส่งคอลัมน์ = คอลัมน์เดิมถูกล้าง (ไม่ค้างของบอร์ดเก่า) · คนที่มองไม่เห็นบอร์ดปลายทางไม่เห็น id ของมัน", moved.integrations.cardFromForm.boardId === X.id && moved.integrations.cardFromForm.columnId === null && see.data?.integrations?.cardFromForm?.boardId === X.id && hid.status === 200 && hid.data.integrations.cardFromForm.boardId === null && hid.data.hiddenTargets.join() === "cardFromForm" && !JSON.stringify(hid.data).includes(X.id), { moved: moved.integrations?.cardFromForm, hid, see: why(see) });
    // ── K2b-fix W1 W2: ปลายทางที่ตั้งไว้เดิม (ตั้งค่าตรงในฐานให้รู้สภาพแน่นอน) ──
    const OP = "settings.integrations.set"; const D = m.integ.defaultIntegrations() as Any;
    const put = async (i: Any) => { await P.appSystem.update({ where: { id: SYS }, data: { settings: { ...base, integrations: { ...D, ...i } } } }); return js((await m.integ.getIntegrations(tid, SYS))) as Any; };
    const kept = async (was: Any) => same(js(await m.integ.getIntegrations(tid, SYS)), was); const nf = why(await as(adm, OP, {}, { cardOnLeave: { boardId: NONE } }));
    const kAuto = await mkKey("auto", ["kanban.board.read", "kanban.automation.manage"]);
    const w0 = await put({ cardOnLeave: { enabled: false, boardId: X.id }, openTaskFromChat: { enabled: false, boardId: X.id, columnId: X.todo.id, unassignedMinutes: 30 }, cardFromForm: { enabled: false, boardId: B.id, columnId: B.todo.id }, cardOnVoidedSale: { enabled: true, boardId: X.id, minSatang: 100 } });
    const o1 = why(await as(adm, OP, {}, { cardOnLeave: { enabled: true } })); const o2 = why(await as(adm, OP, {}, { closeCardOnDocApproved: { enabled: true }, openTaskFromChat: { enabled: true } })); const o3 = why(await as(adm, OP, {}, { cardOnVoidedSale: { minSatang: 500 } })); const o4 = why(await as(adm, OP, {}, { cardOnLeave: { enabled: true, boardId: null } }));
    chk("NK2B-9.W1", "เปิดสวิตช์/แก้ค่าที่ปลายทางเดิมเป็นบอร์ดลับ (ไม่ส่งบอร์ด หรือส่ง null) = 404 ข้อความเดียวกับ id ที่ไม่มี · ไม่มีอะไรเปลี่ยน รวมสวิตช์อื่นในคำสั่งเดียวกัน", nf.status === 404 && [o1, o2, o3, o4].every((x) => same(x, nf)) && (await kept(w0)), { nf, o1, o2, o3, o4 });
    await put(w0); const o5 = why(await as(ed, OP, {}, { cardFromForm: { enabled: true } })); const o6 = why(await as(vw, OP, {}, { cardFromForm: { enabled: true } })); const o7 = why(await rest("PATCH", p, kAuto, { cardOnLeave: { enabled: true } }));
    chk("NK2B-9.W1b", "ปลายทางเดิมที่มองเห็นแต่ไม่ใช่ผู้ดูแล (EDITOR · VIEWER · คีย์ที่มีแค่สิทธิ์กฎอัตโนมัติ) = 403 · ไม่มีอะไรเปลี่ยน", [o5, o6, o7].every((x) => x.status === 403) && (await kept(w0)), { o5, o6, o7 });
    await put(w0); const a1 = await as(adm, OP, {}, { cardFromForm: { enabled: true } }); const a2 = await as(owner, OP, {}, { openTaskFromChat: { enabled: true } }); const a3 = await as(adm, OP, {}, { cardOnVoidedSale: { enabled: false } });
    chk("NK2B-9.W1c", "ของที่ทำได้ยังทำได้: ผู้ดูแลบอร์ดเปิดสวิตช์ · เจ้าของร้านเปิดของบอร์ดลับ · ปิดสวิตช์ที่ปลายทางมองไม่เห็นได้เท่าเว็บ โดยปลายทางและคอลัมน์ยังอยู่", [a1, a2, a3].every((x) => x.status === 200) && (await kept({ ...w0, cardFromForm: { ...w0.cardFromForm, enabled: true }, openTaskFromChat: { ...w0.openTaskFromChat, enabled: true }, cardOnVoidedSale: { ...w0.cardOnVoidedSale, enabled: false } })), { a1: why(a1), a2: why(a2), a3: why(a3) });
    const w1 = await put({ cardOnLeave: { enabled: true, boardId: X.id }, openTaskFromChat: { enabled: true, boardId: X.id, columnId: X.todo.id, unassignedMinutes: 30 }, cardFromForm: { enabled: true, boardId: B.id, columnId: B.todo.id }, cardFromEmail: { enabled: false, boardId: X.id } });
    const seen = await as(adm, "settings.integrations.get", {}); const back = await as(adm, OP, {}, seen.data.integrations);
    chk("NK2B-9.W2", "อ่านแล้วส่งก้อนเดิมกลับทั้งก้อน = 200 ฐานไม่เปลี่ยน (ปลายทางที่มองไม่เห็นไม่หาย)", seen.data.hiddenTargets.length === 3 && back.status === 200 && (await kept(w1)) && !JSON.stringify(back.data).includes(X.id), { back: why(back), now: js(await m.integ.getIntegrations(tid, SYS)) });
    await put(w1); const off = await as(adm, OP, {}, { cardOnLeave: { enabled: false, boardId: null }, openTaskFromChat: { enabled: false, boardId: null, columnId: null } }); const offOk = await kept({ ...w1, cardOnLeave: { ...w1.cardOnLeave, enabled: false }, openTaskFromChat: { ...w1.openTaskFromChat, enabled: false } }); const clr = await as(adm, OP, {}, { cardFromForm: { boardId: null } });
    chk("NK2B-9.W2b", "ปิดสวิตช์พร้อมส่ง null ที่อ่านมา = ปิดอย่างเดียว ปลายทางคงเดิม · null กับบอร์ดที่มองเห็นยังแปลว่าล้าง", off.status === 200 && offOk && clr.status === 200 && same((await m.integ.getIntegrations(tid, SYS)).cardFromForm, { enabled: true, boardId: null, columnId: null }), { off: why(off), clr: why(clr) });
    await put(w1); const mvW = await m.integ.setIntegrations(ctxOf(adm), kActor(adm), { openTaskFromChat: { boardId: B.id, columnId: B.todo.id } }).then(() => true, () => false); const w2 = await put(w1); const mv = await as(adm, OP, {}, { openTaskFromChat: { boardId: B.id, columnId: B.todo.id } }); const mvOk = await kept({ ...w2, openTaskFromChat: { ...w2.openTaskFromChat, boardId: B.id, columnId: B.todo.id } }); await put(w1); const mvE = await as(ed, OP, {}, { openTaskFromChat: { boardId: B.id } });
    chk("NK2B-9.W2c", "ย้ายปลายทางจากบอร์ดที่มองไม่เห็น = เท่าปุ่มเว็บ (ตรวจผู้ดูแลเฉพาะบอร์ดใหม่) · ไม่ใช่ผู้ดูแลบอร์ดใหม่ = 403", mvW && mv.status === 200 && mvOk && mvE.status === 403 && (await kept(w1)), { mvW, mv: why(mv), mvE: why(mvE) });
    const ng = await as(none, "settings.integrations.get", {}); const nl = await as(none, "views.system.list", {}); chk("NK2B-9.S2b", "ไม่มีสิทธิ์โมดูล: อ่านการเชื่อมต่อ/รายการมุมมองระบบ = 403", ng.status === 403 && nl.status === 403, { ng, nl });
    const au = await P.auditLog.findMany({ where: { tenantId: tid, createdAt: { gte: START }, action: { startsWith: "kanban.api." } } }); const ai = au.filter((x: Any) => x.after?.opId === OP); const am = au.filter((x: Any) => /^boards\.email\./.test(x.after?.opId ?? ""));
    chk("NK2B-AUD", "บันทึกตรวจสอบบอกว่าแก้สวิตช์ไหน และเปิด/หมุนอีเมลของบอร์ดใด", ai.length > 0 && ai.every((x: Any) => Array.isArray(x.after.switches) && x.after.switches.length > 0) && am.length > 0 && am.every((x: Any) => x.targetId === B.id), { ai: ai[0], am: am[0] });
  }

  // ═══ 10 settings.apiKeys.* ═══
  {
    const plat = { ...ALL_KEYS, "api.key.create": true, "api.key.revoke": true }; const boss = person(uid.adm, "STAFF", plat); const cnt = () => prisma.apiKey.count({ where: { tenantId: tid } }); const live = async (id: string) => (await prisma.apiKey.findUnique({ where: { id } }))!.revokedAt === null;
    const c = await as(boss, "settings.apiKeys.create", {}, { name: `${TAG} จาก op`, bundle: "kanban-read", ttlDays: 30 }); if (c.data?.id) keyIds.push(c.data.id); const row = (await prisma.apiKey.findUnique({ where: { id: c.data?.id ?? "x" } })) as Any; const ping = await rest("GET", "/ping", c.data?.rawKey ?? "x");
    chk("NK2B-10.S1", "คนที่มีสิทธิ์ออกคีย์ได้: ผูกระบบนี้ · ชุดสิทธิ์/อายุ/ผู้ออกถูกต้อง · คีย์ใช้ได้จริง", c.status === 200 && row?.systemId === SYS && row.tenantId === tid && row.createdById === uid.adm && same(row.scopesJson, scopes.expandBundles(["kanban-read"])) && Math.abs(row.expiresAt.getTime() - Date.now() - 30 * 86_400_000) < 120_000 && ping.status === 200, { c: why(c), row: !!row, ping: why(ping) });
    const n0 = await cnt(); const inp = { name: `${TAG} แฮก`, bundle: "kanban-admin" }; const kc = await rest("POST", "/settings/api-keys", kAdmin, inp); const kr = await rest("DELETE", `/settings/api-keys/${row.id}`, kAdmin, { confirm: true, reason: "ทดสอบเพิกถอน" }); const kl = await rest("GET", "/settings/api-keys", kAdmin);
    chk("NK2B-10.S5", "🔴 คีย์ API (แม้ชุด admin) ออก/เพิกถอน/ดูรายการคีย์ไม่ได้ = 403 · ไม่มีคีย์เกิดหรือหาย", [kc, kr, kl].every((x) => x.status === 403 && x.code === "human_confirmation_required") && (await cnt()) === n0 && (await live(row.id)), { kc, kr, kl });
    // ผู้เรียกครึ่งคนครึ่งคีย์: ไม่มีทางไหนผ่านนอกจากคนล้วนที่รู้ตัวตน
    const fakes = [{ ...boss, kind: "assistant" }, { ...boss, userId: null }, { ...boss, keyId: keyIds[0] }, { ...boss, kind: "apikey", keyId: keyIds[0] }]; const fr: Any[] = []; for (const a of fakes) for (const [op, prm, i] of [["settings.apiKeys.create", {}, inp], ["settings.apiKeys.revoke", { id: row.id }, { reason: "ทดสอบ" }], ["settings.apiKeys.list", {}, {}]] as Any[]) { const r = await as(a, op, prm, i); if (r.status !== 403) fr.push({ kind: a.kind, op, r: why(r) }); }
    chk("NK2B-10.S5b", "ผู้ช่วย · คนที่ไม่รู้ตัวตน · คนที่พ่วง id คีย์ = 403 ทั้งหมด", fr.length === 0 && (await cnt()) === n0 && (await live(row.id)), fr);
    const lw = await Promise.all([as(adm, "settings.apiKeys.create", {}, inp), as(adm, "settings.apiKeys.revoke", { id: row.id }, { reason: "ทดสอบ" }), as(person(uid.adm, "STAFF", { "kanban.board.read": true, "api.key.create": true, "api.key.revoke": true }), "settings.apiKeys.create", {}, inp), as(vwNoMember(person, uid.vw), "settings.apiKeys.list", {})]); const bb = await Promise.all([{ ...inp, bundle: "crm-admin" }, { ...inp, name: " " }, { ...inp, ttlDays: -1 }, { ...inp, scopes: ["account.doc.create"] }].map((i) => as(boss, "settings.apiKeys.create", {}, i)));
    chk("NK2B-10.S2", "ขาดสิทธิ์แพลตฟอร์มหรือสิทธิ์จัดการสมาชิก = 403 · ชุดของระบบอื่น/ชื่อว่าง/อายุติดลบ/ส่ง scopes เอง = 422 · ไม่มีคีย์เกิด", lw.every((x) => x.status === 403) && bb.every((x) => x.status === 422) && (await cnt()) === n0 && (await live(row.id)), { lw: lw.map(why), bb: bb.map(why) });
    const l = await as(boss, "settings.apiKeys.list", {}); const hashes = (await prisma.apiKey.findMany({ where: { tenantId: tid }, select: { keyHash: true } })).map((x) => x.keyHash); const text = JSON.stringify(l.data ?? "");
    chk("NK2B-10.S3", "รายการมีเฉพาะคีย์ของระบบนี้ที่ยังใช้อยู่ · ไม่มีคีย์ดิบ ไม่มี hash", l.status === 200 && l.data.some((x: Any) => x.id === row.id) && !text.includes(c.data.rawKey) && !hashes.some((x) => text.includes(x)) && !/hash|rawKey/i.test(text) && l.data.length === (await prisma.apiKey.count({ where: { tenantId: tid, systemId: SYS, revokedAt: null } })), l);
    const shop = await ak.createApiKey!({ tenantId: tid }, `${TAG} กลาง`, {}); keyIds.push(shop.id); const alien = keyIds[3]!; const x1 = why(await as(boss, "settings.apiKeys.revoke", { id: shop.id }, { reason: "ทดสอบ" })); const x2 = why(await as(boss, "settings.apiKeys.revoke", { id: alien }, { reason: "ทดสอบ" })); const x3 = why(await as(boss, "settings.apiKeys.revoke", { id: NONE }, { reason: "ทดสอบ" }));
    chk("NK2B-10.S4", "คีย์กลางของร้าน/คีย์ร้านอื่น/ไม่มีจริง = 404 ข้อความเดียวกัน · คีย์เหล่านั้นยังใช้ได้", x1.status === 404 && same(x1, x2) && same(x1, x3) && (await live(shop.id)) && (await live(alien)), { x1, x2, x3 });
    const rv = await as(boss, "settings.apiKeys.revoke", { id: row.id }, { reason: "ทดสอบเพิกถอน" }); const p2 = await rest("GET", "/ping", c.data.rawKey); const aud = await P.auditLog.findMany({ where: { tenantId: tid, createdAt: { gte: START }, targetType: "ApiKey", actorId: uid.adm } });
    chk("NK2B-10.S1r", "เพิกถอนแล้วคีย์ใช้ไม่ได้ทันที (401) · บันทึกตรวจสอบมีทั้งออกและเพิกถอน ไม่มีคีย์ดิบ", rv.status === 200 && p2.status === 401 && aud.some((a: Any) => a.after?.created) && aud.some((a: Any) => a.after?.revoked) && !JSON.stringify(aud).includes(c.data.rawKey), { rv, p2: why(p2) });
  }

  // ═══ ปุ่มเว็บออก/เพิกถอนคีย์ หลังแยก service (สลับ session ของ Next แบบเดียวกับ qc-hf-apiv1-scope HF-15) ═══
  {
    const req0 = createRequire(import.meta.url); const ctxFile = resolve(import.meta.dirname, "../src/lib/core/context.ts"); const nextFile = req0.resolve("next/cache"); const real = req0(ctxFile) as Any; const realNext = req0(nextFile) as Any; let perms: Any = {}; let role = "OWNER"; const paths: string[] = [];
    req0.cache[ctxFile]!.exports = { ...real, requireTenant: async () => ({ user: { id: uid.owner }, active: { tenantId: tid, role, unitAccess: [], permissions: perms, tenant: { id: tid, status: "ACTIVE" } } }) }; req0.cache[nextFile]!.exports = { ...realNext, revalidatePath: (x: string) => { paths.push(x); } };
    const act = (await import("@/lib/modules/kanban/settings-actions" as string)) as Any; const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries({ systemId: SYS, ...o })) f.set(k, v); return f; };
    const w = await act.createKanbanApiKeyAction(fd({ name: `${TAG} เว็บ`, bundle: "kanban-edit", ttlDays: "0" })); const row = (await prisma.apiKey.findFirst({ where: { tenantId: tid, name: `${TAG} เว็บ` } })) as Any; if (row) keyIds.push(row.id);
    const e = await Promise.all([{ name: "" }, { name: "x", bundle: "crm-admin" }, { name: "x", ttlDays: "abc" }, { name: "x", ttlDays: "-1" }].map((o) => act.createKanbanApiKeyAction(fd(o as Any)))); const rv = await act.revokeKanbanApiKeyAction(fd({ keyId: row?.id ?? "x" })); const rn = await act.revokeKanbanApiKeyAction(fd({ keyId: "" }));
    role = "STAFF"; perms = { "kanban.board.member.manage": true }; const deny = await act.createKanbanApiKeyAction(fd({ name: "x" })).then(() => "ผ่าน", (x: Any) => x.name);
    chk("NK2B-WEB", "ปุ่มเว็บ: ออกคีย์คืน { ok, rawKey } เท่าเดิม (0 วัน = ไม่หมดอายุ) · ข้อความปฏิเสธ 4 แบบเดิม · เพิกถอนได้ · ขาดสิทธิ์แพลตฟอร์ม = ForbiddenError", w.ok === true && Object.keys(w).sort().join() === "ok,rawKey" && row?.expiresAt === null && row.systemId === SYS && row.createdById === uid.owner && same(row.scopesJson, scopes.expandBundles(["kanban-edit"])) && e.every((x) => x.ok === false) && e[0].reason.startsWith("กรุณาตั้งชื่อคีย์") && e[1].reason.startsWith("ชุดสิทธิ์ที่เลือกไม่ใช่ชุดของบอร์ดงาน") && e[2].reason === "จำนวนวันหมดอายุไม่ถูกต้อง" && e[3].reason === e[2].reason && same(rv, { ok: true }) && rn.reason === "ไม่พบคีย์ที่จะเพิกถอน" && deny === "ForbiddenError" && paths.length === 2, { w: { ...w, rawKey: "…" }, e, rv, rn, deny, paths });
  }

  // ═══ 404 ตรงกันทุกตัวอักษร: บอร์ดลับ = ไม่มีจริง ═══
  {
    const diff: Any[] = []; const cases: [string, Any, ((id: string) => Any)?][] = [["boards.export.csv", {}], ["boards.timeline", {}], ["boards.email.get", {}], ["boards.email.enable", {}], ["boards.email.rotate", { reason: "ทดสอบ" }], ["reports.export.csv", null, (id) => ({ kind: "overdue", boardId: id })]];
    for (const [op, input, mk] of cases) { const [h, n] = [X.id, NONE].map((id) => as(adm, op, mk ? {} : { id }, mk ? mk(id) : input)); const a = why(await h); const b = why(await n); if (a.status !== 404 || !same(a, b)) diff.push({ op, a, b }); }
    chk("NK2B-404", `บอร์ดลับ = id ที่ไม่มีจริง ทุกตัวอักษร (${cases.length} op)`, diff.length === 0, diff);
  }
} catch (e) {
  chk("CRASH", "จบ", false, e instanceof Error ? `${e.name}: ${e.message.slice(0, 500)} ${e.stack?.split("\n").slice(1, 4).join(" ")}` : String(e));
} finally {
  const step = async (n: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { chk(`CLEANUP-${n}`, "คืนสภาพข้อมูล", false, e instanceof Error ? e.message.slice(0, 200) : String(e), "MAJOR"); } };
  const cards = (await prisma.kanbanCard.findMany({ where: { boardId: { in: boardIds } }, select: { id: true } })).map((c) => c.id);
  const cols = (await prisma.kanbanColumn.findMany({ where: { boardId: { in: boardIds } }, select: { id: true } })).map((c) => c.id);
  if (settings0 !== undefined) await step("settings", () => P.appSystem.update({ where: { id: SYS }, data: { settings: settings0 ?? {} } }));
  if (prefs0) await step("prefs", async () => { for (const [id, prefs] of Object.entries(prefs0!)) await P.user.update({ where: { id }, data: { prefs: prefs ?? {} } }); });
  await step("sysview", () => P.kanbanBoardView.deleteMany({ where: { boardId: null, name: { startsWith: TAG } } }));
  await step("run", () => prisma.automationRun.deleteMany({ where: { boardId: { in: boardIds } } }));
  await step("rule", () => prisma.automationRule.deleteMany({ where: { boardId: { in: boardIds } } }));
  await step("watch", () => P.kanbanWatcher.deleteMany({ where: { targetId: { in: [...boardIds, ...cards, ...cols] } } }));
  await step("undo", async () => { const rows = await P.kanbanUndoToken.findMany({ where: { tenantId: tid, createdAt: { gte: START } }, select: { id: true, payload: true } }); await P.kanbanUndoToken.deleteMany({ where: { id: { in: rows.filter((r: Any) => cards.includes(r.payload?.cardId)).map((r: Any) => r.id) } } }); });
  await step("outbox", async () => { const rows = await prisma.outboxEvent.findMany({ where: { tenantId: { in: [tid, otherTid] }, createdAt: { gte: START }, type: { startsWith: "kanban." } }, select: { id: true, payload: true } }); await prisma.outboxEvent.deleteMany({ where: { id: { in: rows.filter((r) => boardIds.includes((r.payload as Any)?.boardId) || cards.includes((r.payload as Any)?.cardId)).map((r) => r.id) } } }); });
  await step("notif", async () => { const rows = await P.appNotification.findMany({ where: { tenantId: tid, createdAt: { gte: START } } }); await P.appNotification.deleteMany({ where: { id: { in: rows.filter((r: Any) => cards.some((c) => JSON.stringify(r).includes(c))).map((r: Any) => r.id) } } }); });
  await step("tpl", () => prisma.kanbanBoardTemplate.deleteMany({ where: { tenantId: tid, name: { startsWith: TAG } } }));
  await step("inbox", () => P.kanbanInboxItem.deleteMany({ where: { id: { in: inboxIds } } }));
  await step("board", async () => { await prisma.kanbanCard.deleteMany({ where: { boardId: { in: boardIds } } }); await prisma.kanbanColumn.deleteMany({ where: { boardId: { in: boardIds } } }); await prisma.kanbanBoard.deleteMany({ where: { id: { in: boardIds } } }); });
  await step("audit", async () => { await prisma.auditLog.deleteMany({ where: { tenantId: tid, createdAt: { gte: START }, targetType: "ApiKey", actorId: { in: seedUsers } } }); await prisma.auditLog.deleteMany({ where: { createdAt: { gte: START }, action: { startsWith: "kanban.api." }, OR: [{ actorId: { in: keyIds } }, { tenantId: tid, after: { path: ["requestId"], equals: "qc-nk2b" } }] } }); });
  await step("key", async () => { await prisma.apiKey.deleteMany({ where: { id: { in: keyIds } } }); await prisma.apiIdempotency.deleteMany({ where: { idemKey: { startsWith: "nk2b-" } } }); await dropBuckets(); });
  if (otherTid) await step("tenant", async () => { await P.appSystem.deleteMany({ where: { tenantId: otherTid } }); await prisma.tenant.delete({ where: { id: otherTid } }); });
  const left = tid ? await prisma.kanbanBoard.count({ where: { tenantId: tid, name: { startsWith: TAG } } }) : 0;
  chk("NK2B-CLEAN", "ไม่เหลือบอร์ดทดสอบในร้าน QC", left === 0, String(left), "MAJOR");
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K2b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
