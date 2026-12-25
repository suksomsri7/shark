// QC — บอร์ดงาน ใบ K2a (โครงการ native + API/MCP): op ที่ขาดชุดแรก — ปุ่ม/กฎอัตโนมัติ · ติดตาม · เทมเพลต · เลิกทำ · หลายใบ · กล่องงานเข้า · ฟิลด์ · มุมมอง
// เกณฑ์: ledger/native-plan/kanban-briefs/K2-COMMON.md (S1–S5) + K2a.md
// requires: kanban-seed
//
// สองทางเรียก:
//   REST — ยิง route handler จริงด้วยคีย์ API (S1 · S2 scope · S4 คีย์ร้านอื่น)
//   คน   — `runOpAsActor` ด้วย actor kind `user` (S2 บทบาทบอร์ด · S3 บอร์ด PRIVATE) เพราะคีย์ API เห็นทุกบอร์ดของระบบโดยตั้งใจ (D18)
//          ⇒ S3 พิสูจน์ด้วยคีย์ไม่ได้ ต้องใช้ผู้เรียกที่เป็นคน (ทางเดียวกับการกดยืนยันข้อเสนอ และทางเข้าแอปในอนาคต)
//
// ข้อมูลทดสอบ: สร้างบอร์ดของตัวเองในร้าน QC แล้วลบทิ้งใน finally — ไม่แตะบอร์ด/การ์ด/ตัวนับเลขการ์ดของ seed
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { readFileSync } from "node:fs";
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
const TAG = "QC NK2A";
let tid = "", SYS = "", otherTid = "";
const keyIds: string[] = [];
const boardIds: string[] = [];
const inboxIds: string[] = [];
/** ถังเพดานอัตราของคีย์ที่ข้อสอบนี้สร้างเท่านั้น — เพดานต่อนาทีไม่ใช่เรื่องที่ชุดนี้ตรวจ */
const dropBuckets = () => (keyIds.length ? P.chatRateBucket.deleteMany({ where: { OR: keyIds.map((id) => ({ key: { startsWith: "kb:api:", endsWith: `:${id}` } })) } }) : Promise.resolve());
let calls = 0;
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

  // ── ผู้เรียก ──────────────────────────────────────────────────────────
  const res = (status: number, body: Any) => ({ status, data: body?.data, code: body?.error?.code as string | undefined, msg: body?.error?.message_th as string | undefined, body });
  const mkKey = async (label: string, scopeList: string[], tenantId = tid, systemId = SYS, createdById: string | null = uid.owner) => {
    const k = await ak.createApiKey({ tenantId }, `${TAG} ${label}`, { scopes: scopeList, systemId, createdById: createdById ?? undefined });
    keyIds.push(k.id); return k.rawKey as string;
  };
  const rest = async (method: string, path: string, key: string, body?: unknown, idem?: string) => {
    if (++calls % 30 === 0) await dropBuckets();
    const headers: Record<string, string> = { authorization: `Bearer ${key}` };
    if (method !== "GET") headers["idempotency-key"] = idem ?? `nk2a-${Date.now()}-${Math.random().toString(16).slice(2)}`;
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
    try { const r = await runOpAsActor(op, actor, { input: v.input, params, requestId: "qc-nk2a", ...(op.kind === "danger" ? { reason: "ทดสอบ K2a" } : {}) }); return res(200, { data: r.data }); }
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
  const t2 = await prisma.tenant.create({ data: { name: `${TAG} ร้านอื่น`, slug: `qc-nk2a-${Date.now()}` } }); otherTid = t2.id;
  const s2 = await (await import("@/lib/modules/system/service")).createSystem(t2.id, "KANBAN", "B");
  const T = await mkBoard(t2.id, s2.id, "ร้านอื่น", "TENANT");

  const kAdmin = await mkKey("admin", scopes.expandBundles(["kanban-admin"]));
  const kEdit = await mkKey("edit", scopes.expandBundles(["kanban-edit"]));
  const kRead = await mkKey("read", scopes.expandBundles(["kanban-read"]));
  const kOther = await mkKey("other", scopes.expandBundles(["kanban-admin"]), t2.id, s2.id);
  const ownerCtx = { tenantId: tid, systemId: SYS, actorUserId: uid.owner };

  // ═══ 0 ทะเบียน ═══
  const NEW = ["automation.buttons.run", "automation.rules.update", "automation.rules.delete", "automation.runs.list", "boards.watch", "boards.unwatch", "columns.watch", "columns.unwatch", "watching.list", "boards.saveAsTemplate", "cards.createFromTemplate", "templates.cards.update", "templates.cards.delete", "templates.cards.reorder", "undo", "cards.bulk", "cards.bulkArchive", "inbox.dismiss", "fields.reorder", "views.update", "views.reorder"];
  const ids = KANBAN_OPS.map((o) => o.id);
  const src = readFileSync("scripts/qc-kanban-native-k2a.mts", "utf8");
  chk("NK2A-0.1", `op ใหม่ครบ ${NEW.length} ตัว · id และ method+path ไม่ซ้ำทั้งทะเบียน`, NEW.every((i) => ids.includes(i)) && new Set(ids).size === ids.length && new Set(KANBAN_OPS.map((o) => `${o.method} ${o.path}`)).size === ids.length, NEW.filter((i) => !ids.includes(i)));
  const noTest = NEW.filter((i) => { const t = KANBAN_OPS.find((o) => o.id === i)?.test; return !t || !src.includes(`"${t}"`); });
  chk("NK2A-0.2", "op ใหม่ทุกตัวชี้ไปข้อสอบที่มีจริงในไฟล์นี้ · ยังไม่ประกาศ tool (เป็นงาน K3)", noTest.length === 0 && NEW.every((i) => !KANBAN_OPS.find((o) => o.id === i)?.tool), noTest);
  chk("NK2A-0.3", "ลบกฎ + เก็บเข้าคลังหลายใบ = danger", ["automation.rules.delete", "cards.bulkArchive"].every((i) => KANBAN_OPS.find((o) => o.id === i)?.kind === "danger"));

  // ═══ 1 automation.buttons.run ═══
  {
    const c = await B.card("ปุ่ม 1"); const cx = await X.card("ปุ่มลับ");
    const btn = await B.rule("ปุ่มย้าย", "CARD_BUTTON", [{ type: "move_column", params: { columnId: B.doing.id } }]);
    const bbtn = await B.rule("ปุ่มบอร์ด", "BOARD_BUTTON", [{ type: "create_card", params: { boardId: B.id, columnId: B.todo.id, title: "จากปุ่มบอร์ด" } }]);
    const off = await B.rule("ปุ่มปิด", "CARD_BUTTON", [{ type: "move_column", params: { columnId: B.done.id } }], { enabled: false });
    const auto = await B.rule("ไม่ใช่ปุ่ม", "RULE", [{ type: "move_column", params: { columnId: B.done.id } }]);
    const xbtn = await X.rule("ปุ่มลับ", "CARD_BUTTON", [{ type: "move_column", params: { columnId: X.doing.id } }]);
    const xoff = await X.rule("ปุ่มลับปิด", "CARD_BUTTON", [{ type: "move_column", params: { columnId: X.doing.id } }], { enabled: false });
    const colOf = async (id: string) => (await prisma.kanbanCard.findUnique({ where: { id } }))!.columnId;
    const r = await rest("POST", `/automation/buttons/${btn.id}/run`, kEdit, { cardId: c.id });
    const run1 = await prisma.automationRun.findFirst({ where: { ruleId: btn.id } });
    const rb = await rest("POST", `/automation/buttons/${bbtn.id}/run`, kEdit, {});
    chk("NK2A-1.S1", "ปุ่มบนการ์ดย้ายการ์ด + บันทึก AutomationRun OK · ปุ่มบนบอร์ดไม่ต้องส่ง cardId", r.status === 200 && (await colOf(c.id)) === B.doing.id && run1?.status === "OK" && run1.cardId === c.id && rb.status === 200 && (await prisma.kanbanCard.count({ where: { boardId: B.id, title: "จากปุ่มบอร์ด" } })) === 1, { r, rb });
    await P.kanbanCard.update({ where: { id: c.id }, data: { columnId: B.todo.id } });
    const s2a = await as(vw, "automation.buttons.run", { id: btn.id }, { cardId: c.id }); const s2b = await rest("POST", `/automation/buttons/${btn.id}/run`, kRead, { cardId: c.id });
    chk("NK2A-1.S2", "VIEWER = 403 · คีย์อ่านอย่างเดียว = 403 scope_missing · การ์ดไม่ขยับ", s2a.status === 403 && s2b.status === 403 && s2b.code === "scope_missing" && (await colOf(c.id)) === B.todo.id, { s2a, s2b });
    const s3 = await as(adm, "automation.buttons.run", { id: xbtn.id }, { cardId: cx.id }); const s3off = await as(adm, "automation.buttons.run", { id: xoff.id }, { cardId: cx.id });
    chk("NK2A-1.S3", "ปุ่มของบอร์ดลับ = 404 ทั้งที่เปิดและปิดอยู่ (สถานะปิดต้องไม่รั่ว) · การ์ดไม่ขยับ", s3.status === 404 && s3off.status === 404 && (await colOf(cx.id)) === X.todo.id, { s3, s3off });
    const s4 = await rest("POST", `/automation/buttons/${btn.id}/run`, kOther, { cardId: c.id });
    chk("NK2A-1.S4", "คีย์ร้านอื่น = 404", s4.status === 404 && (await colOf(c.id)) === B.todo.id, s4);
    const o1 = await rest("POST", `/automation/buttons/${off.id}/run`, kEdit, { cardId: c.id }); const o2 = await rest("POST", `/automation/buttons/${auto.id}/run`, kEdit, { cardId: c.id });
    const o3 = await rest("POST", `/automation/buttons/${btn.id}/run`, kEdit, { cardId: cx.id }); const o4 = await rest("POST", `/automation/buttons/${btn.id}/run`, kEdit, {});
    chk("NK2A-1.S5", "ปุ่มปิดอยู่ = 409 · กฎที่ไม่ใช่ปุ่ม = 404 · การ์ดของบอร์ดอื่น = 404 · ปุ่มการ์ดไม่ส่งการ์ด = 422 · ไม่มีอะไรขยับ", o1.status === 409 && o2.status === 404 && o3.status === 404 && o4.status === 422 && (await colOf(c.id)) === B.todo.id && (await colOf(cx.id)) === X.todo.id, { o1, o2, o3, o4 });
  }

  // ═══ 2–3 automation.rules.update / delete ═══
  {
    const rl = await B.rule("กฎเดิม", "RULE", [{ type: "move_column", params: { columnId: B.doing.id } }]);
    const xr = await X.rule("กฎลับ", "RULE", [{ type: "move_column", params: { columnId: X.doing.id } }]);
    const row = (id: string) => P.automationRule.findUnique({ where: { id } });
    const u = await rest("PATCH", `/automation/rules/${rl.id}`, kAdmin, { name: "กฎใหม่", actions: [{ type: "add_label", params: { labelId: B.label.id } }] });
    const after = await row(rl.id);
    chk("NK2A-2.S1", "แก้บางช่อง: ชื่อ+การกระทำเปลี่ยน · ช่องที่ไม่ส่ง (เหตุการณ์/เปิดอยู่) คงเดิม · คำตอบไม่มี tenantId", u.status === 200 && after.name === "กฎใหม่" && after.actions[0].type === "add_label" && after.event === "kanban.card.created" && after.enabled === true && u.data?.name === "กฎใหม่" && !("tenantId" in u.data), u);
    const s2a = await as(vw, "automation.rules.update", { id: rl.id }, { name: "แฮก" }); const s2b = await rest("PATCH", `/automation/rules/${rl.id}`, kEdit, { name: "แฮก" });
    chk("NK2A-2.S2", "VIEWER = 403 · คีย์ที่ไม่มี automation.manage = 403 · ชื่อไม่เปลี่ยน", s2a.status === 403 && s2b.status === 403 && (await row(rl.id)).name === "กฎใหม่", { s2a, s2b });
    const s3 = await as(adm, "automation.rules.update", { id: xr.id }, { name: "แฮก" });
    chk("NK2A-2.S3", "กฎของบอร์ดลับ = 404", s3.status === 404 && (await row(xr.id)).name === "กฎลับ", s3);
    const s4 = await rest("PATCH", `/automation/rules/${rl.id}`, kOther, { name: "แฮก" });
    chk("NK2A-2.S4", "คีย์ร้านอื่น = 404", s4.status === 404 && (await row(rl.id)).name === "กฎใหม่", s4);
    const s5 = await as(ed, "automation.rules.update", { id: rl.id }, { name: "แฮก" }); // มีคีย์ automation.manage แต่เป็นแค่ EDITOR
    const noKey = await as(person(uid.adm, "STAFF", { "kanban.card.update": true }), "automation.rules.update", { id: rl.id }, { name: "แฮก" }); // ADMIN บอร์ด แต่ไม่มีคีย์
    const badCol = await rest("PATCH", `/automation/rules/${rl.id}`, kAdmin, { actions: [{ type: "move_column", params: { columnId: X.doing.id } }] });
    const badUrl = await rest("PATCH", `/automation/rules/${rl.id}`, kAdmin, { actions: [{ type: "webhook", params: { url: "http://example.com" } }] });
    chk("NK2A-2.S5", "มีคีย์แต่ไม่ใช่ ADMIN บอร์ด = 403 · ADMIN บอร์ดแต่ไม่มีคีย์ = 403 · อ้างคอลัมน์บอร์ดอื่น/เว็บฮุคไม่ใช่ https = 422 · กฎไม่เปลี่ยน", s5.status === 403 && noKey.status === 403 && badCol.status === 422 && badUrl.status === 422 && (await row(rl.id)).name === "กฎใหม่" && (await row(rl.id)).actions[0].type === "add_label", { s5, noKey, badCol, badUrl });

    await prisma.automationRun.create({ data: { tenantId: tid, ruleId: rl.id, status: "OK", boardId: B.id } });
    const d2 = await as(ed, "automation.rules.delete", { id: rl.id }, { reason: "ทดสอบลบ" }); const d2k = await rest("DELETE", `/automation/rules/${rl.id}`, kEdit, { confirm: true, reason: "ทดสอบลบ" });
    chk("NK2A-3.S2", "EDITOR = 403 · คีย์ edit = 403 · กฎยังอยู่", d2.status === 403 && d2k.status === 403 && !!(await row(rl.id)), { d2, d2k });
    const d3 = await as(adm, "automation.rules.delete", { id: xr.id }, { reason: "ทดสอบลบ" });
    chk("NK2A-3.S3", "กฎของบอร์ดลับ = 404 · ยังอยู่", d3.status === 404 && !!(await row(xr.id)), d3);
    const d4 = await rest("DELETE", `/automation/rules/${rl.id}`, kOther, { confirm: true, reason: "ทดสอบลบ" });
    chk("NK2A-3.S4", "คีย์ร้านอื่น = 404 · ยังอยู่", d4.status === 404 && !!(await row(rl.id)), d4);
    const d0 = await rest("DELETE", `/automation/rules/${rl.id}`, kAdmin, { reason: "ทดสอบลบ" });
    const d1 = await rest("DELETE", `/automation/rules/${rl.id}`, kAdmin, { confirm: true, reason: "ทดสอบลบ" });
    chk("NK2A-3.S1", "ไม่มี confirm = 409 · มี confirm+reason = ลบจริง · ประวัติการทำงานเก่ายังอยู่", d0.status === 409 && d0.code === "confirm_required" && d1.status === 200 && !(await row(rl.id)) && (await prisma.automationRun.count({ where: { ruleId: rl.id } })) === 1, { d0, d1 });
    const l = await rest("GET", `/boards/${B.id}/automation/rules`, kAdmin); const again = await rest("DELETE", `/automation/rules/${rl.id}`, kAdmin, { confirm: true, reason: "ทดสอบลบ" });
    chk("NK2A-3.S5", "ลบแล้ว list ไม่เห็น · ลบซ้ำ = 404", l.status === 200 && !l.data.some((x: Any) => x.id === rl.id) && again.status === 404, again);
  }

  // ═══ 4 automation.runs.list ═══
  {
    const rr = await B.rule("กฎบันทึก", "RULE", [{ type: "move_column", params: { columnId: B.doing.id } }]);
    const at = new Date(Date.now() - 60_000); // 5 แถวเวลาเดียวกัน — ข้ามหน้าต้องไม่ซ้ำ/ไม่ตก
    await prisma.automationRun.createMany({ data: Array.from({ length: 5 }, (_, i) => ({ tenantId: tid, ruleId: rr.id, status: i === 0 ? ("FAILED" as const) : ("OK" as const), detail: `แถว ${i}`, boardId: B.id, createdAt: at })) });
    const totalRuns = await prisma.automationRun.count({ where: { boardId: B.id } });
    const au = (await import("@/lib/modules/kanban/automation" as string)) as Record<string, (...a: Any[]) => Promise<Any>>;
    const web = await au.listRuns!(ownerCtx, { userId: uid.owner, role: "OWNER", unitAccess: ["*"], permissions: {} }, B.id, { take: 200 });
    const got: Any[] = []; let cursor: string | null = null; let pages = 0; let first: Any = null;
    do { const p: Any = await rest("GET", `/boards/${B.id}/automation/runs?take=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, kAdmin); if (p.status !== 200) { first = p; break; } first ??= p; got.push(...p.data.items); cursor = p.data.nextCursor; pages++; } while (cursor && pages < 30);
    chk("NK2A-4.S1", "รวมทุกหน้า = ชุดเดียวกับที่หน้าเว็บอ่าน (ไม่ซ้ำ ไม่ตก แม้เวลาเท่ากัน) · มีชื่อกฎ/สถานะ/เวลา ISO + โควตาเดือนนี้", got.length === totalRuns && new Set(got.map((g) => g.id)).size === totalRuns && web.every((w: Any) => got.some((g) => g.id === w.id && g.ruleName === w.ruleName && g.status === w.status && g.detail === w.detail)) && got.every((g) => typeof g.createdAt === "string") && first?.data?.usage?.limit === 1000 && first.data.usage.used === totalRuns, { got: got.length, totalRuns, pages, first });
    const s2a = await as(ed, "automation.runs.list", { id: B.id }); const s2b = await rest("GET", `/boards/${B.id}/automation/runs`, kEdit);
    chk("NK2A-4.S2", "EDITOR = 403 · คีย์ไม่มี automation.manage = 403", s2a.status === 403 && s2b.status === 403, { s2a, s2b });
    const s3 = await as(adm, "automation.runs.list", { id: X.id }); const s4 = await rest("GET", `/boards/${B.id}/automation/runs`, kOther);
    chk("NK2A-4.S3", "บอร์ดลับ = 404", s3.status === 404, s3); chk("NK2A-4.S4", "คีย์ร้านอื่น = 404", s4.status === 404, s4);
    const s5a = await rest("GET", `/boards/${B.id}/automation/runs?take=0`, kAdmin); const s5b = await as(adm, "automation.runs.list", { id: B.id }, { take: 1 });
    chk("NK2A-4.S5", "take ผิดช่วง = 422 · คนที่เป็น ADMIN + มีคีย์อ่านได้ 1 แถว + มีหน้าถัดไป", s5a.status === 422 && s5b.status === 200 && s5b.data.items.length === 1 && !!s5b.data.nextCursor, { s5a, s5b });
  }

  // ═══ 5–7 watch / watching.list ═══
  {
    const wrow = (targetType: string, targetId: string, userId: string) => P.kanbanWatcher.count({ where: { targetType, targetId, userId } });
    for (const [n, kind, type, okId, hidId] of [["5", "boards", "BOARD", B.id, X.id], ["6", "columns", "COLUMN", B.todo.id, X.todo.id]] as const) {
      const a = await rest("PUT", `/${kind}/${okId}/watch`, kRead); const a2 = await rest("PUT", `/${kind}/${okId}/watch`, kRead); const one = await wrow(type, okId, uid.owner);
      const d = await rest("DELETE", `/${kind}/${okId}/watch`, kRead); const d2 = await rest("DELETE", `/${kind}/${okId}/watch`, kRead);
      chk(n === "5" ? "NK2A-5.S1" : "NK2A-6.S1", `${kind}.watch/unwatch: ติดตามเป็นแถวของผู้ผูกคีย์ · ซ้ำ = เงียบ (1 แถว) · เลิก/เลิกซ้ำ = 0 แถว`, a.status === 200 && a.data.watching === true && a2.status === 200 && one === 1 && d.status === 200 && d.data.watching === false && d2.status === 200 && (await wrow(type, okId, uid.owner)) === 0, { a, a2, one, d, d2 });
      const v = await as(vw, `${kind}.watch`, { id: okId }); const no = await as(none, `${kind}.watch`, { id: okId });
      chk(n === "5" ? "NK2A-5.S2" : "NK2A-6.S2", `${kind}: VIEWER ทำได้ · ไม่มีสิทธิ์โมดูล = 403`, v.status === 200 && (await wrow(type, okId, uid.vw)) === 1 && no.status === 403, { v, no });
      const s3 = await as(vw, `${kind}.watch`, { id: hidId }); const s3u = await as(vw, `${kind}.unwatch`, { id: hidId });
      chk(n === "5" ? "NK2A-5.S3" : "NK2A-6.S3", `${kind}: ของบอร์ดลับ = 404 · ไม่มีแถวเกิด`, s3.status === 404 && s3u.status === 404 && (await wrow(type, hidId, uid.vw)) === 0, { s3, s3u });
      const s4 = await rest("PUT", `/${kind}/${okId}/watch`, kOther);
      chk(n === "5" ? "NK2A-5.S4" : "NK2A-6.S4", `${kind}: คีย์ร้านอื่น = 404`, s4.status === 404, s4);
    }
    const cw = await B.card("ติดตามการ์ด", B.done.id); const xc = await X.card("การ์ดลับ");
    // แถวติดตามที่ค้างจากตอนที่ยังมีสิทธิ์เห็นบอร์ดลับ — ต้องไม่คืนเนื้อหา
    await P.kanbanWatcher.createMany({ data: [{ tenantId: tid, systemId: SYS, targetType: "CARD", targetId: cw.id, userId: uid.vw }, { tenantId: tid, systemId: SYS, targetType: "CARD", targetId: xc.id, userId: uid.vw }, { tenantId: tid, systemId: SYS, targetType: "BOARD", targetId: X.id, userId: uid.vw }] });
    const mine = await as(vw, "watching.list", {}); const web = await (await import("@/lib/modules/kanban/watch")).myWatched(ownerCtx, { userId: uid.vw, role: "STAFF", unitAccess: [], permissions: ALL_KEYS } as Any);
    chk("NK2A-7.S1", "watching.list = บล็อก 'ที่ฉันติดตาม' ของหน้างานของฉันทุกแถว · มีการ์ดที่ติดตาม", mine.status === 200 && JSON.stringify(mine.data) === JSON.stringify(web) && mine.data.some((c: Any) => c.id === cw.id), mine);
    chk("NK2A-7.S2", "ไม่มีสิทธิ์โมดูล = 403", (await as(none, "watching.list", {})).status === 403);
    chk("NK2A-7.S3", "การ์ดบนบอร์ดที่หมดสิทธิ์เห็นแล้วไม่โผล่ (ทั้งติดตามตรงและผ่านบอร์ด)", mine.status === 200 && !mine.data.some((c: Any) => c.boardId === X.id));
    const edList = await as(ed, "watching.list", {}); const oth = await rest("GET", "/watching", kOther);
    chk("NK2A-7.S4", "คนอื่นไม่เห็นของเรา · คีย์ร้านอื่นไม่เห็นการ์ดของเรา", edList.status === 200 && !edList.data.some((c: Any) => c.id === cw.id) && oth.status === 200 && !oth.data.some((c: Any) => c.boardId === B.id), { edList, oth });
  }

  // ═══ 8 boards.saveAsTemplate ═══
  {
    const count = () => prisma.kanbanBoardTemplate.count({ where: { tenantId: tid, name: { startsWith: TAG } } });
    const r = await rest("POST", `/boards/${B.id}/save-as-template`, kAdmin, { name: `${TAG} เทมเพลต`, description: "ทดสอบ" });
    const row = await prisma.kanbanBoardTemplate.findFirst({ where: { tenantId: tid, name: `${TAG} เทมเพลต` } }) as Any;
    chk("NK2A-8.S1", "ได้เทมเพลตของร้าน (TENANT) มีคอลัมน์ 4 + ป้าย · คำตอบมี id", r.status === 200 && row?.scope === "TENANT" && row.structure.columns.length === 4 && row.structure.labels.length === 1 && r.data.id === row.id && !("tenantId" in r.data), r);
    const s2 = await as(ed, "boards.saveAsTemplate", { id: B.id }, { name: `${TAG} แฮก` }); const s2k = await rest("POST", `/boards/${B.id}/save-as-template`, kEdit, { name: `${TAG} แฮก` });
    chk("NK2A-8.S2", "EDITOR (คนและคีย์) = 403 · ไม่มีเทมเพลตเพิ่ม", s2.status === 403 && s2k.status === 403 && (await count()) === 1, { s2, s2k });
    const s3 = await as(adm, "boards.saveAsTemplate", { id: X.id }, { name: `${TAG} แฮก` }); const s4 = await rest("POST", `/boards/${B.id}/save-as-template`, kOther, { name: `${TAG} แฮก` });
    chk("NK2A-8.S3", "บอร์ดลับ = 404", s3.status === 404 && (await count()) === 1, s3); chk("NK2A-8.S4", "คีย์ร้านอื่น = 404", s4.status === 404, s4);
  }

  // ═══ 9–12 เทมเพลตการ์ด ═══
  {
    const t1 = await B.tpl("ก", 0); const t2c = await B.tpl("ข", 1); const t3 = await B.tpl("ค", 2); const xt = await X.tpl("ลับ", 0);
    const nCards = (boardId: string) => prisma.kanbanCard.count({ where: { boardId } });
    const before = await nCards(B.id);
    const due = "2026-10-05T10:00:00.000Z";
    const r = await rest("POST", `/card-templates/${t1.id}/cards`, kEdit, { columnId: B.todo.id, title: "จากเทมเพลต", dueAt: due, assigneeUserIds: [uid.ed] });
    const made = await P.kanbanCard.findUnique({ where: { id: r.data?.id ?? "x" }, include: { cardLabels: true, checklists: { include: { items: true } }, assignees: true } });
    chk("NK2A-9.S1", "การ์ดใหม่: ชื่อที่ทับ · กำหนดส่ง · ป้าย · เช็คลิสต์ 2 ข้อยังไม่ติ๊ก · ผู้รับผิดชอบ · ที่มา TEMPLATE · คำตอบตรงกับฐาน", r.status === 200 && made?.title === "จากเทมเพลต" && made.dueAt.toISOString() === due && made.cardLabels[0]?.labelId === B.label.id && made.checklists[0].items.length === 2 && made.checklists[0].items.every((i: Any) => !i.done) && made.assignees[0]?.userId === uid.ed && made.sourceType === "TEMPLATE" && made.sourceId === t1.id && r.data.assigneeUserId === uid.ed && r.data.labels[0] === "ด่วน" && typeof r.data.cardNo === "number", r);
    const s2 = await as(vw, "cards.createFromTemplate", { id: t1.id }, { columnId: B.todo.id }); const s2k = await rest("POST", `/card-templates/${t1.id}/cards`, kRead, { columnId: B.todo.id });
    chk("NK2A-9.S2", "VIEWER = 403 · คีย์อ่าน = 403 · การ์ดไม่เพิ่ม", s2.status === 403 && s2k.status === 403 && (await nCards(B.id)) === before + 1, { s2, s2k });
    const s3 = await as(adm, "cards.createFromTemplate", { id: xt.id }, { columnId: X.todo.id });
    chk("NK2A-9.S3", "บอร์ดลับ = 404 · การ์ดไม่เพิ่ม", s3.status === 404 && (await prisma.kanbanCard.count({ where: { boardId: X.id, sourceType: "TEMPLATE" } })) === 0, s3);
    const s4 = await rest("POST", `/card-templates/${t1.id}/cards`, kOther, { columnId: T.todo.id }); const s4b = await rest("POST", `/card-templates/${t1.id}/cards`, kEdit, { columnId: T.todo.id });
    chk("NK2A-9.S4", "เทมเพลตของร้านเรากับคอลัมน์ร้านเขา = 404 ทั้งสองทาง", s4.status === 404 && s4b.status === 404 && (await prisma.kanbanCard.count({ where: { boardId: T.id } })) === 0, { s4, s4b });
    const o1 = await rest("POST", `/card-templates/${xt.id}/cards`, kEdit, { columnId: B.todo.id }); const o2 = await rest("POST", `/card-templates/${t1.id}/cards`, kEdit, { columnId: B.todo.id, assigneeUserIds: ["not-a-user"] });
    chk("NK2A-9.S5", "เทมเพลตของบอร์ดอื่น = 404 · ผู้รับผิดชอบไม่ใช่พนักงาน = 422 และ **ไม่มีการ์ดค้าง**", o1.status === 404 && o2.status === 422 && (await nCards(B.id)) === before + 1, { o1, o2 });
    await B.card("เต็มแล้ว", B.full.id);
    const wip = await rest("POST", `/card-templates/${t1.id}/cards`, kEdit, { columnId: B.full.id });
    chk("NK2A-9.S5b", "เพดาน WIP: เท่าเว็บ — การสร้างจากเทมเพลตไม่ถูกบล็อกด้วย WIP (บล็อกเฉพาะการย้าย)", wip.status === 200, wip);

    const tr = (id: string) => P.kanbanCardTemplate.findUnique({ where: { id } });
    const u = await rest("PATCH", `/card-templates/${t1.id}`, kAdmin, { name: "ก แก้", title: "งานแก้", description: "รายละเอียด" }); const u2 = await rest("PATCH", `/card-templates/${t1.id}`, kAdmin, { description: null });
    const ur = await tr(t1.id);
    chk("NK2A-10.S1", "แก้ชื่อเทมเพลต/ชื่อการ์ด/รายละเอียด · ส่ง null = ล้าง · ช่องที่ไม่ส่งคงเดิม", u.status === 200 && u.data.name === "ก แก้" && u2.status === 200 && ur.name === "ก แก้" && ur.title === "งานแก้" && ur.description === null, { u, u2 });
    const u3 = await as(ed, "templates.cards.update", { id: t1.id }, { name: "แฮก" }); const u4 = await as(adm, "templates.cards.update", { id: xt.id }, { name: "แฮก" }); const u5 = await rest("PATCH", `/card-templates/${t1.id}`, kOther, { name: "แฮก" });
    chk("NK2A-10.S2", "EDITOR = 403", u3.status === 403 && (await tr(t1.id)).name === "ก แก้", u3); chk("NK2A-10.S3", "บอร์ดลับ = 404", u4.status === 404 && (await tr(xt.id)).name === "ลับ", u4); chk("NK2A-10.S4", "คีย์ร้านอื่น = 404", u5.status === 404 && (await tr(t1.id)).name === "ก แก้", u5);

    const order = async () => (await P.kanbanCardTemplate.findMany({ where: { boardId: B.id }, orderBy: { sortOrder: "asc" } })).map((x: Any) => x.id).join();
    const p = (kind: string, id = B.id) => `/boards/${id}/${kind}/order`;
    const ro = await rest("PUT", p("card-templates"), kAdmin, { templateIds: [t3.id, t1.id, t2c.id] }); const want = [t3.id, t1.id, t2c.id].join();
    chk("NK2A-12.S1", "เรียงใหม่ตามที่ส่ง", ro.status === 200 && (await order()) === want, ro);
    const r2 = await as(ed, "templates.cards.reorder", { id: B.id }, { templateIds: [t1.id, t2c.id, t3.id] }); const r3 = await as(adm, "templates.cards.reorder", { id: X.id }, { templateIds: [xt.id] }); const r4 = await rest("PUT", p("card-templates"), kOther, { templateIds: [t1.id, t2c.id, t3.id] });
    chk("NK2A-12.S2", "EDITOR = 403", r2.status === 403 && (await order()) === want, r2); chk("NK2A-12.S3", "บอร์ดลับ = 404", r3.status === 404, r3); chk("NK2A-12.S4", "คีย์ร้านอื่น = 404", r4.status === 404 && (await order()) === want, r4);
    const bad = await Promise.all([[t1.id, t2c.id], [t1.id, t2c.id, xt.id], [t1.id, t2c.id, t3.id, xt.id], [t1.id, t1.id, t2c.id, t3.id]].map((templateIds) => rest("PUT", p("card-templates"), kAdmin, { templateIds })));
    chk("NK2A-12.S5", "ไม่ครบ / มีของบอร์ดอื่น / ซ้ำ = 422 ทั้งคำสั่ง · ลำดับไม่ขยับ", bad.every((b) => b.status === 422) && (await order()) === want, bad.map((b) => b.status));

    const d2 = await as(ed, "templates.cards.delete", { id: t2c.id }); const d3 = await as(adm, "templates.cards.delete", { id: xt.id }); const d4 = await rest("DELETE", `/card-templates/${t2c.id}`, kOther);
    chk("NK2A-11.S2", "EDITOR = 403", d2.status === 403 && !!(await tr(t2c.id)), d2); chk("NK2A-11.S3", "บอร์ดลับ = 404", d3.status === 404 && !!(await tr(xt.id)), d3); chk("NK2A-11.S4", "คีย์ร้านอื่น = 404", d4.status === 404 && !!(await tr(t2c.id)), d4);
    const d1 = await rest("DELETE", `/card-templates/${t1.id}`, kAdmin); const d1b = await rest("DELETE", `/card-templates/${t1.id}`, kAdmin);
    chk("NK2A-11.S1", "ลบเทมเพลต · การ์ดที่เคยสร้างจากมันยังอยู่ · ลบซ้ำ = 404", d1.status === 200 && !(await tr(t1.id)) && !!(await prisma.kanbanCard.findUnique({ where: { id: made.id } })) && d1b.status === 404, { d1, d1b });
  }

  // ═══ 13 undo ═══
  {
    const c = await B.card("เลิกทำ"); const get = async (id: string) => (await prisma.kanbanCard.findUnique({ where: { id } }))!;
    const done = await rest("POST", `/cards/${c.id}/complete`, kEdit); const mid = await get(c.id); const un = await rest("POST", "/undo", kEdit, { token: done.data?.undoToken }); const back = await get(c.id);
    const arc = await rest("DELETE", `/cards/${c.id}`, kEdit, { confirm: true, reason: "ทดสอบเก็บ" }); const mid2 = await get(c.id); const un2 = await rest("POST", "/undo", kEdit, { token: arc.data?.undoToken }); const back2 = await get(c.id);
    chk("NK2A-13.S1", "complete → undo กลับคอลัมน์เดิม · archive คืน undoToken (ช่องใหม่) + ช่องเดิมครบ → undo กลับมา ACTIVE", mid.columnId === B.done.id && un.status === 200 && back.columnId === B.todo.id && back.completedAt === null && arc.status === 200 && arc.data.id === c.id && arc.data.status === "ARCHIVED" && typeof arc.data.undoToken === "string" && mid2.status === "ARCHIVED" && un2.status === 200 && back2.status === "ACTIVE", { done, un, arc, un2 });
    const mk = (over: Any = {}) => P.kanbanUndoToken.create({ data: { tenantId: tid, systemId: SYS, userId: uid.vw, kind: "card.archive", payload: { cardId: c.id }, expiresAt: new Date(Date.now() + 60_000), ...over } });
    await P.kanbanCard.update({ where: { id: c.id }, data: { status: "ARCHIVED" } });
    const low = await as(vw, "undo", {}, { token: (await mk()).id });
    chk("NK2A-13.S2", "เจ้าของ token ที่ตอนนี้เหลือแค่ VIEWER = ปฏิเสธ (409) · การ์ดไม่กลับ · ไม่มีสิทธิ์โมดูล = 403", low.status === 409 && (await get(c.id)).status === "ARCHIVED" && (await as(none, "undo", {}, { token: "x" })).status === 403, low);
    const xc = await X.card("ลับเลิกทำ"); await P.kanbanCard.update({ where: { id: xc.id }, data: { status: "ARCHIVED" } });
    const hid = await as(adm, "undo", {}, { token: (await mk({ userId: uid.adm, payload: { cardId: xc.id } })).id }); const fake = await as(adm, "undo", {}, { token: "ไม่มีจริง" });
    chk("NK2A-13.S3", "การ์ดบนบอร์ดที่มองไม่เห็นแล้ว = คำตอบเดียวกับ token ปลอมทุกตัวอักษร (ไม่บอกว่าบอร์ดมีอยู่) · การ์ดไม่กลับ", hid.status === 409 && hid.status === fake.status && hid.msg === fake.msg && (await get(xc.id)).status === "ARCHIVED", { hid, fake });
    const oth = await rest("POST", "/undo", kOther, { token: (await mk({ userId: uid.owner })).id });
    chk("NK2A-13.S4", "token ของร้านเราด้วยคีย์ร้านอื่น = ปฏิเสธ · การ์ดไม่กลับ", oth.status === 409 && (await get(c.id)).status === "ARCHIVED", oth);
    const exp = await rest("POST", "/undo", kEdit, { token: (await mk({ userId: uid.owner, expiresAt: new Date(Date.now() - 1000) })).id }); const others = await rest("POST", "/undo", kEdit, { token: (await mk({ userId: uid.ed })).id }); const used = await rest("POST", "/undo", kEdit, { token: arc.data?.undoToken ?? "x" });
    chk("NK2A-13.S5", "หมดอายุ / ของคนอื่น / ใช้ซ้ำ = 409 ทั้งหมด · การ์ดไม่กลับ", [exp, others, used].every((r) => r.status === 409 && r.code === "state_conflict") && (await get(c.id)).status === "ARCHIVED", { exp, others, used });
    // ย้ายกลับไม่ได้เพราะคอลัมน์เดิมเต็ม WIP — ห้ามตอบว่าสำเร็จ
    await prisma.kanbanCard.deleteMany({ where: { columnId: B.full.id } });
    const w = await B.card("เลิกทำ WIP", B.full.id); const wd = await rest("POST", `/cards/${w.id}/complete`, kEdit); await B.card("เสียบแทน", B.full.id); const wu = await rest("POST", "/undo", kEdit, { token: wd.data?.undoToken });
    chk("NK2A-13.S5b", "คอลัมน์เดิมเต็ม WIP ⇒ 409 (ไม่ใช่ 200 ทั้งที่การ์ดไม่ขยับ)", wd.status === 200 && wu.status === 409 && (await get(w.id)).columnId === B.done.id, { wd, wu });
    const kNo = await mkKey("nobody", scopes.expandBundles(["kanban-edit"]), tid, SYS, null); const n = await B.card("คีย์ไม่รู้ผู้ออก"); const na = await rest("DELETE", `/cards/${n.id}`, kNo, { confirm: true, reason: "ทดสอบเก็บ" });
    chk("NK2A-13.S5c", "คีย์ที่ไม่รู้ผู้ออก: cards.archive ยังทำได้เหมือนเดิม · undoToken = null", na.status === 200 && na.data.undoToken === null && (await get(n.id)).status === "ARCHIVED", na);
  }

  // ═══ 14 cards.bulk / cards.bulkArchive ═══
  {
    const a = await B.card("ชุด ก"); const b = await B.card("ชุด ข"); const c = await B.card("ชุด ค"); const xc = await X.card("ลับ ชุด"); const tc = await T.card("ร้านอื่น ชุด");
    const st = async () => JSON.stringify(await P.kanbanCard.findMany({ where: { id: { in: [a.id, b.id, c.id, xc.id, tc.id] } }, orderBy: { cardNo: "asc" }, select: { id: true, columnId: true, dueAt: true, status: true, assigneeUserId: true, cardLabels: { select: { labelId: true } } } }));
    const path = `/boards/${B.id}/cards/bulk`; const due = "2026-10-06T10:00:00.000Z";
    const r = await rest("POST", path, kEdit, { cardIds: [a.id, b.id], toColumnId: B.doing.id, addAssigneeUserIds: [uid.ed], addLabelIds: [B.label.id], dueAt: due });
    const rows = await P.kanbanCard.findMany({ where: { id: { in: [a.id, b.id] } }, include: { cardLabels: true, assignees: true } });
    chk("NK2A-14.S1", "2 ใบ: ย้าย + มอบหมาย + ติดป้าย + กำหนดส่ง ครบทุกใบ · ใบที่ไม่เลือกไม่ขยับ", r.status === 200 && r.data.updated === 2 && r.data.skipped.length === 0 && rows.every((x: Any) => x.columnId === B.doing.id && x.dueAt?.toISOString() === due && x.assignees[0]?.userId === uid.ed && x.cardLabels.length === 1) && (await prisma.kanbanCard.findUnique({ where: { id: c.id } }))!.columnId === B.todo.id, r);
    const rem = await rest("POST", path, kEdit, { cardIds: [a.id], removeAssigneeUserIds: [uid.ed], removeLabelIds: [B.label.id], dueAt: null }); const ar = await P.kanbanCard.findUnique({ where: { id: a.id }, include: { cardLabels: true, assignees: true } });
    chk("NK2A-14.S1b", "ถอดผู้รับผิดชอบ/ป้าย + dueAt null = ล้าง", rem.status === 200 && ar.assignees.length === 0 && ar.cardLabels.length === 0 && ar.dueAt === null, rem);
    const snap = await st();
    const s2 = await as(vw, "cards.bulk", { id: B.id }, { cardIds: [a.id], dueAt: null, toColumnId: B.todo.id }); const s2k = await rest("POST", path, kRead, { cardIds: [a.id], dueAt: null }); const s2a = await as(vw, "cards.bulkArchive", { id: B.id }, { cardIds: [a.id], reason: "ทดสอบเก็บ" });
    chk("NK2A-14.S2", "VIEWER = 403 ทั้งแก้และเก็บ · คีย์อ่าน = 403 · ไม่มีอะไรเปลี่ยน", s2.status === 403 && s2k.status === 403 && s2a.status === 403 && (await st()) === snap, { s2, s2k, s2a });
    const s3 = await as(adm, "cards.bulk", { id: X.id }, { cardIds: [xc.id], toColumnId: X.doing.id }); const s3a = await as(adm, "cards.bulkArchive", { id: X.id }, { cardIds: [xc.id], reason: "ทดสอบเก็บ" });
    chk("NK2A-14.S3", "บอร์ดลับ = 404", s3.status === 404 && s3a.status === 404 && (await st()) === snap, { s3, s3a });
    const s4 = await rest("POST", path, kOther, { cardIds: [a.id], dueAt: null }); const s4a = await rest("POST", `${path}-archive`, kOther, { cardIds: [a.id], confirm: true, reason: "ทดสอบเก็บ" });
    chk("NK2A-14.S4", "คีย์ร้านอื่น = 404", s4.status === 404 && s4a.status === 404 && (await st()) === snap, { s4, s4a });
    const mix = await as(adm, "cards.bulk", { id: B.id }, { cardIds: [a.id, xc.id], toColumnId: B.todo.id }); const mixT = await as(adm, "cards.bulk", { id: B.id }, { cardIds: [a.id, tc.id], toColumnId: B.todo.id }); const mixN = await as(adm, "cards.bulk", { id: B.id }, { cardIds: [a.id, "ไม่มีจริง"], toColumnId: B.todo.id }); const mixA = await as(adm, "cards.bulkArchive", { id: B.id }, { cardIds: [a.id, xc.id], reason: "ทดสอบเก็บ" });
    chk("NK2A-14.S5", "การ์ดบอร์ดอื่น/ร้านอื่น/ไม่มีจริงปนมา = 404 ทั้งคำสั่ง ข้อความเดียวกันทุกแบบ · ไม่ทำบางส่วน", [mix, mixT, mixN, mixA].every((m) => m.status === 404) && mix.msg === mixT.msg && mix.msg === mixN.msg && (await st()) === snap, { mix, mixT, mixN, mixA });
    const v = await Promise.all([{ cardIds: [a.id] }, { cardIds: [] , dueAt: null }, { cardIds: Array.from({ length: 201 }, (_, i) => `c${i}`), dueAt: null }, { cardIds: [a.id], archive: true }].map((x) => rest("POST", path, kEdit, x)));
    const ref = await Promise.all([{ toColumnId: X.todo.id }, { addLabelIds: [X.label.id], toColumnId: B.todo.id }, { addAssigneeUserIds: ["not-a-user"], toColumnId: B.todo.id }].map((x) => rest("POST", path, kEdit, { cardIds: [a.id, b.id], ...x })));
    chk("NK2A-14.S5b", "ไม่มีสิ่งที่จะแก้/ว่าง/เกิน 200/ช่อง archive = 422 · คอลัมน์-ป้ายบอร์ดอื่น = 404 · ไม่ใช่พนักงาน = 422 — ปฏิเสธก่อนเขียน", v.every((x) => x.status === 422) && ref[0]!.status === 404 && ref[1]!.status === 404 && ref[2]!.status === 422 && (await st()) === snap, { v: v.map((x) => x.status), ref: ref.map((x) => [x.status, x.msg]) });
    await prisma.kanbanCard.deleteMany({ where: { columnId: B.full.id } });
    const wipSnap = await st(); const part = await rest("POST", path, kEdit, { cardIds: [a.id, b.id], toColumnId: B.full.id }); const wipSame = (await st()) === wipSnap; const one = await rest("POST", path, kEdit, { cardIds: [a.id], toColumnId: B.full.id });
    chk("NK2A-14.S5c", "คอลัมน์รับได้ 1 ใบ แต่ส่ง 2 = 409 ทั้งคำสั่ง ไม่มีใบไหนขยับ · ส่งใบเดียว = ผ่าน (M3)", part.status === 409 && /คอลัมน์/.test(part.msg ?? "") && wipSame && one.status === 200 && one.data.updated === 1, { part, wipSame, one });
    const kNoDel = await mkKey("nodel", ["kanban.board.read", "kanban.card.update"]); const nd = await rest("POST", `${path}-archive`, kNoDel, { cardIds: [b.id], confirm: true, reason: "ทดสอบเก็บ" }); const nm = await rest("POST", path, kNoDel, { cardIds: [b.id], toColumnId: B.todo.id }); const okDue = await rest("POST", path, kNoDel, { cardIds: [b.id], dueAt: null });
    chk("NK2A-14.S5d", "คีย์ที่ไม่มี card.delete / card.move ใช้คำสั่งหลายใบเลี่ยงด่านไม่ได้ = 403 · แก้กำหนดส่งยังได้", nd.status === 403 && nm.status === 403 && okDue.status === 200 && (await prisma.kanbanCard.findUnique({ where: { id: b.id } }))!.status === "ACTIVE", { nd, nm, okDue });
    const noConf = await rest("POST", `${path}-archive`, kEdit, { cardIds: [a.id, b.id], reason: "ทดสอบเก็บ" }); const arc = await rest("POST", `${path}-archive`, kEdit, { cardIds: [a.id, b.id], confirm: true, reason: "ทดสอบเก็บ" });
    chk("NK2A-14.S1c", "เก็บหลายใบ: ไม่มี confirm = 409 · มีครบ = ARCHIVED ทั้งคู่", noConf.status === 409 && arc.status === 200 && arc.data.updated === 2 && (await prisma.kanbanCard.count({ where: { id: { in: [a.id, b.id] }, status: "ARCHIVED" } })) === 2, { noConf, arc });
  }

  // ═══ 15 inbox.dismiss ═══
  {
    const mk = async (ownerUserId: string, tenantId = tid, systemId = SYS) => { const i = await P.kanbanInboxItem.create({ data: { tenantId, systemId, ownerUserId, title: `${TAG} จดไว้` } }); inboxIds.push(i.id); return i.id as string; };
    const st = async (id: string) => (await P.kanbanInboxItem.findUnique({ where: { id } })).status;
    const i1 = await mk(uid.owner); const i2 = await mk(uid.ed);
    const ro = await rest("POST", `/inbox/${i1}/dismiss`, kRead);
    chk("NK2A-15.S2k", "คีย์อ่านอย่างเดียว = 403 scope_missing · รายการยังเปิด (M1)", ro.status === 403 && ro.code === "scope_missing" && (await st(i1)) === "OPEN", ro);
    const r = await rest("POST", `/inbox/${i1}/dismiss`, kEdit); const l = await rest("GET", "/inbox", kRead);
    chk("NK2A-15.S1", "ปิดรายการของตัวเอง → DISMISSED · ไม่อยู่ในกล่อง", r.status === 200 && (await st(i1)) === "DISMISSED" && !l.data.some((x: Any) => x.id === i1), r);
    chk("NK2A-15.S2", "ไม่มีสิทธิ์โมดูล = 403", (await as(none, "inbox.dismiss", { id: i2 })).status === 403 && (await st(i2)) === "OPEN");
    const o = await as(owner, "inbox.dismiss", { id: i2 }); const again = await rest("POST", `/inbox/${i1}/dismiss`, kEdit);
    chk("NK2A-15.S3", "ของคนอื่น = 404 แม้เป็นเจ้าของร้าน · ปิดซ้ำ = 404", o.status === 404 && (await st(i2)) === "OPEN" && again.status === 404, { o, again });
    const s4 = await rest("POST", `/inbox/${i2}/dismiss`, kOther);
    chk("NK2A-15.S4", "คีย์ร้านอื่น = 404", s4.status === 404 && (await st(i2)) === "OPEN", s4);
  }

  // ═══ 16 fields.reorder ═══
  {
    const f1 = await B.field("ฟ1", 0); const f2 = await B.field("ฟ2", 1); const f3 = await B.field("ฟ3", 2); const xf = await X.field("ฟลับ", 0);
    const order = async () => (await P.kanbanCustomField.findMany({ where: { boardId: B.id }, orderBy: { sortOrder: "asc" } })).map((x: Any) => x.id).join();
    const path = `/boards/${B.id}/fields/order`; const want = [f3.id, f1.id, f2.id].join();
    const r = await rest("PUT", path, kAdmin, { fieldIds: [f3.id, f1.id, f2.id] });
    chk("NK2A-16.S1", "เรียงใหม่ตามที่ส่ง", r.status === 200 && (await order()) === want, r);
    const s2 = await as(ed, "fields.reorder", { id: B.id }, { fieldIds: [f1.id, f2.id, f3.id] }); const s3 = await as(adm, "fields.reorder", { id: X.id }, { fieldIds: [xf.id] }); const s4 = await rest("PUT", path, kOther, { fieldIds: [f1.id, f2.id, f3.id] });
    chk("NK2A-16.S2", "EDITOR = 403", s2.status === 403 && (await order()) === want, s2); chk("NK2A-16.S3", "บอร์ดลับ = 404", s3.status === 404, s3); chk("NK2A-16.S4", "คีย์ร้านอื่น = 404", s4.status === 404 && (await order()) === want, s4);
    const bad = await Promise.all([[f1.id, f2.id], [f1.id, f2.id, xf.id], [f1.id, f1.id, f2.id, f3.id]].map((fieldIds) => rest("PUT", path, kAdmin, { fieldIds })));
    chk("NK2A-16.S5", "ไม่ครบ / ของบอร์ดอื่น / ซ้ำ = 422 ทั้งคำสั่ง · ลำดับไม่ขยับ", bad.every((b) => b.status === 422) && (await order()) === want, bad.map((b) => b.status));
  }

  // ═══ 17 views.update / reorder ═══
  {
    const p1 = await B.view("ของฉัน 1", "PRIVATE", uid.vw, 0); const p2 = await B.view("ของฉัน 2", "PRIVATE", uid.vw, 1); const t1 = await B.view("ทั้งทีม 1", "BOARD", null, 0); const t2v = await B.view("ทั้งทีม 2", "BOARD", null, 1); const oth = await B.view("ของคนอื่น", "PRIVATE", uid.ed, 0); const xv = await X.view("ลับ", "BOARD", null, 0); const xmine = await X.view("ลับของฉัน", "PRIVATE", uid.adm, 0);
    const row = (id: string) => P.kanbanBoardView.findUnique({ where: { id } });
    const u = await as(vw, "views.update", { id: p1.id }, { name: "ชื่อใหม่" }); const ut = await rest("PATCH", `/views/${t1.id}`, kAdmin, { config: { view: "table", sort: "due" } });
    chk("NK2A-17.S1", "เจ้าของแก้ชื่อของตัวเอง (VIEWER ก็ได้) · ADMIN แก้มุมมองทั้งทีม", u.status === 200 && (await row(p1.id)).name === "ชื่อใหม่" && ut.status === 200 && (await row(t1.id)).config.view === "table" && (await row(t1.id)).name === "ทั้งทีม 1", { u, ut });
    const s2 = await as(ed, "views.update", { id: t1.id }, { name: "แฮก" });
    chk("NK2A-17.S2", "EDITOR แก้มุมมองทั้งทีม = 403", s2.status === 403 && (await row(t1.id)).name === "ทั้งทีม 1", s2);
    const s3 = await as(adm, "views.update", { id: xv.id }, { name: "แฮก" }); const s3m = await as(adm, "views.update", { id: xmine.id }, { name: "แฮก" }); const s4 = await rest("PATCH", `/views/${t1.id}`, kOther, { name: "แฮก" });
    chk("NK2A-17.S3", "มุมมองของบอร์ดลับ = 404 (แม้เป็นของตัวเองจากตอนที่ยังเห็นบอร์ด)", s3.status === 404 && s3m.status === 404 && (await row(xv.id)).name === "ลับ", { s3, s3m }); chk("NK2A-17.S4", "คีย์ร้านอื่น = 404", s4.status === 404, s4);
    const o = await as(owner, "views.update", { id: oth.id }, { name: "แฮก" }); const badCfg = await as(vw, "views.update", { id: p1.id }, { config: { view: "ไม่มี" } }); const empty = await as(vw, "views.update", { id: p1.id }, {});
    chk("NK2A-17.S5", "มุมมองส่วนตัวของคนอื่น = 404 (เจ้าของร้านก็ไม่ได้) · config ผิดรูป/ไม่ส่งอะไรเลย = 422", o.status === 404 && (await row(oth.id)).name === "ของคนอื่น" && badCfg.status === 422 && empty.status === 422, { o, badCfg, empty });

    const so = async (...i: string[]) => (await Promise.all(i.map(row))).map((x) => x.sortOrder).join();
    const r = await as(vw, "views.reorder", { id: B.id }, { viewIds: [p2.id, p1.id] }); const rt = await rest("PUT", `/boards/${B.id}/views/order`, kAdmin, { viewIds: [t2v.id, t1.id] });
    chk("NK2A-17R.S1", "เรียงของตัวเอง (VIEWER) · ADMIN เรียงของทั้งทีม", r.status === 200 && (await so(p2.id, p1.id)) === "0,1" && rt.status === 200 && (await so(t2v.id, t1.id)) === "0,1", { r, rt });
    const r2 = await as(vw, "views.reorder", { id: B.id }, { viewIds: [p1.id, t1.id, t2v.id, p2.id] });
    chk("NK2A-17R.S2", "คนที่ไม่ใช่ ADMIN ส่งมุมมองทั้งทีมปนมา = 403 ทั้งคำสั่ง · ลำดับไม่ขยับ", r2.status === 403 && (await so(p2.id, p1.id, t2v.id, t1.id)) === "0,1,0,1", r2);
    const r3 = await as(adm, "views.reorder", { id: X.id }, { viewIds: [xv.id] }); const r4 = await rest("PUT", `/boards/${B.id}/views/order`, kOther, { viewIds: [t1.id, t2v.id] });
    chk("NK2A-17R.S3", "บอร์ดลับ = 404", r3.status === 404, r3); chk("NK2A-17R.S4", "คีย์ร้านอื่น = 404", r4.status === 404, r4);
    const r5 = await as(adm, "views.reorder", { id: B.id }, { viewIds: [t1.id, t2v.id, oth.id] }); const r5b = await as(adm, "views.reorder", { id: B.id }, { viewIds: [t1.id, t2v.id, xv.id] }); const r5c = await as(adm, "views.reorder", { id: B.id }, { viewIds: [t1.id, t1.id] });
    chk("NK2A-17R.S5", "มีมุมมองส่วนตัวของคนอื่น / ของบอร์ดอื่น = 404 ทั้งคำสั่ง · ซ้ำ = 422 · ลำดับไม่ขยับ", r5.status === 404 && r5b.status === 404 && r5c.status === 422 && (await so(t2v.id, t1.id)) === "0,1", { r5, r5b, r5c });
  }


  // ═══ รอบแก้ K2a-fix (คำตัดสินผู้คุมต่อ K2a-review.md) ═══
  const kUpd = await mkKey("upd", ["kanban.board.read", "kanban.card.update"]);
  const why = (r: Any) => ({ status: r.status, code: r.code, msg: r.msg });

  // R1 — การ์ดสะท้อน: ต้นฉบับอยู่บอร์ดลับ มีผู้รับผิดชอบ 2 คน + ป้าย 1 ใบ
  {
    const src0 = await X.card("ต้นฉบับ"); const mir = await B.card("ตัวสะท้อน"); const plain = await B.card("ใบธรรมดา");
    await P.kanbanCard.update({ where: { id: mir.id }, data: { mirrorOfId: src0.id } });
    await P.kanbanCardAssignee.createMany({ data: [uid.ed, uid.vw].map((userId) => ({ tenantId: tid, cardId: src0.id, userId })) });
    await P.kanbanCardLabel.create({ data: { tenantId: tid, cardId: src0.id, labelId: X.label.id } });
    const all = [src0.id, mir.id, plain.id];
    const snapOf = async () => JSON.stringify([await P.kanbanCard.findMany({ where: { id: { in: all } }, orderBy: { id: "asc" }, select: { id: true, columnId: true, dueAt: true, assigneeUserId: true, status: true } }), await P.kanbanCardAssignee.findMany({ where: { cardId: { in: all } }, orderBy: [{ cardId: "asc" }, { userId: "asc" }], select: { cardId: true, userId: true } }), await P.kanbanCardLabel.findMany({ where: { cardId: { in: all } }, orderBy: [{ cardId: "asc" }, { labelId: "asc" }], select: { cardId: true, labelId: true } })]);
    const snap = await snapOf(); const path = `/boards/${B.id}/cards/bulk`; const bad: Any[] = [];
    for (const patch of [{ addAssigneeUserIds: [uid.adm] }, { removeAssigneeUserIds: [uid.adm] }, { addLabelIds: [B.label.id] }, { removeLabelIds: [B.label.id] }]) {
      for (const r of [await rest("POST", path, kEdit, { cardIds: [plain.id, mir.id], toColumnId: B.doing.id, ...patch }), await as(adm, "cards.bulk", { id: B.id }, { cardIds: [plain.id, mir.id], ...patch })]) {
        if (!(r.status === 409 && r.code === "state_conflict" && /สะท้อน/.test(r.msg ?? "") && (await snapOf()) === snap)) bad.push({ patch, r: why(r) });
      }
    }
    chk("NK2A-F.R1", "ชุดมีตัวสะท้อน + แตะคน/ป้าย (4 แบบ · คีย์และคน) = 409 บอกเหตุ · ต้นฉบับ/ตัวสะท้อน/ใบธรรมดาไม่เปลี่ยนเลย", bad.length === 0, bad);
    const own = await as(owner, "cards.bulk", { id: X.id }, { cardIds: [src0.id], addAssigneeUserIds: [uid.adm] }); const people = (await P.kanbanCardAssignee.findMany({ where: { cardId: src0.id } })).map((x: Any) => x.userId).sort().join();
    const mv = await rest("POST", path, kEdit, { cardIds: [mir.id], toColumnId: B.doing.id, dueAt: "2026-10-07T10:00:00.000Z" }); const s1 = await P.kanbanCard.findUnique({ where: { id: src0.id } }); const m1 = await P.kanbanCard.findUnique({ where: { id: mir.id } });
    chk("NK2A-F.R1b", "ต้นฉบับเองเพิ่มคนได้ คนเดิมอยู่ครบ · ตัวสะท้อนยังย้าย/ตั้งกำหนดส่ง (ลงที่ต้นฉบับ) ได้", own.status === 200 && people === [uid.ed, uid.vw, uid.adm].sort().join() && mv.status === 200 && mv.data.updated === 1 && m1.columnId === B.doing.id && s1.dueAt?.toISOString() === "2026-10-07T10:00:00.000Z" && s1.columnId === X.todo.id, { own: why(own), people, mv });
    // ปุ่มที่ใช้เส้นทางเดียวกัน (อ่านจากตัวสะท้อนแล้วแทนที่ทั้งชุดที่ต้นฉบับ)
    const bAssign = await B.rule("ปุ่มมอบหมาย", "CARD_BUTTON", [{ type: "assign", params: { userId: uid.owner } }]); const bLabel = await B.rule("ปุ่มติดป้าย", "CARD_BUTTON", [{ type: "add_label", params: { labelId: B.label.id } }]);
    const snap2 = await snapOf(); const b1 = await rest("POST", `/automation/buttons/${bAssign.id}/run`, kEdit, { cardId: mir.id }); const b2 = await rest("POST", `/automation/buttons/${bLabel.id}/run`, kEdit, { cardId: mir.id });
    chk("NK2A-F.R1c", "คีย์กดปุ่มมอบหมาย/ติดป้ายบนตัวสะท้อน = 409 · ต้นฉบับไม่เปลี่ยน", [b1, b2].every((r) => r.status === 409 && /สะท้อน/.test(r.msg ?? "")) && (await snapOf()) === snap2, { b1: why(b1), b2: why(b2) });
    // N1 — คนก็เหมือนคีย์ (รวมปลดคน/ปลดป้าย) · การ์ดที่ไม่อยู่บอร์ดของปุ่ม = 404 เดียวกับไม่มีจริง แม้มันเป็นการ์ดสะท้อนในบอร์ดลับ
    const bOff = await B.rule("ปุ่มปลดคน", "CARD_BUTTON", [{ type: "unassign_all", params: {} }]); const bUnl = await B.rule("ปุ่มปลดป้าย", "CARD_BUTTON", [{ type: "remove_label", params: { labelId: B.label.id } }]); const bMix = await B.rule("ปุ่มย้าย+มอบหมาย", "CARD_BUTTON", [{ type: "move_column", params: { columnId: B.done.id } }, { type: "assign", params: { userId: uid.owner } }]); const bMove = await B.rule("ปุ่มย้ายล้วน", "CARD_BUTTON", [{ type: "move_column", params: { columnId: B.todo.id } }]);
    const n1: Any[] = []; for (const b of [bAssign, bLabel, bOff, bUnl, bMix]) for (const [w, who] of [["คน", ed], ["คีย์", null]] as const) { const r = who ? await as(who, "automation.buttons.run", { id: b.id }, { cardId: mir.id }) : await rest("POST", `/automation/buttons/${b.id}/run`, kEdit, { cardId: mir.id }); if (r.status !== 409 || !/สะท้อน/.test(r.msg ?? "") || (await snapOf()) !== snap2) n1.push({ b: b.name, w, r: why(r) }); }
    chk("NK2A-N1", "คนและคีย์กดปุ่มที่แตะคน/ป้าย (5 แบบ) บนตัวสะท้อน = 409 · ผู้รับผิดชอบ/ป้ายของต้นฉบับครบ · ปุ่มผสมไม่ย้ายไปครึ่งทาง", n1.length === 0 && (await P.automationRun.count({ where: { ruleId: { in: [bAssign.id, bLabel.id, bOff.id, bUnl.id, bMix.id] } } })) === 0, n1);
    const hidMir = await X.card("สะท้อนในบอร์ดลับ"); await P.kanbanCard.update({ where: { id: hidMir.id }, data: { mirrorOfId: plain.id } }); const h1 = why(await as(ed, "automation.buttons.run", { id: bAssign.id }, { cardId: hidMir.id })); const h2 = why(await as(ed, "automation.buttons.run", { id: bAssign.id }, { cardId: "nk2a-none" })); const h3 = why(await as(ed, "automation.buttons.run", { id: bAssign.id }, { cardId: src0.id }));
    chk("NK2A-N1b", "การ์ดสะท้อน/การ์ดธรรมดาในบอร์ดลับ = 404 ข้อความเดียวกับไม่มีจริง", h1.status === 404 && JSON.stringify(h1) === JSON.stringify(h2) && JSON.stringify(h3) === JSON.stringify(h2), { h1, h2, h3 });
    const okP = await as(ed, "automation.buttons.run", { id: bAssign.id }, { cardId: plain.id }); const okM = await as(ed, "automation.buttons.run", { id: bMove.id }, { cardId: mir.id }); const once = `nk2a-n1-${Date.now()}`; const i1 = await rest("POST", `/automation/buttons/${bAssign.id}/run`, kEdit, { cardId: mir.id }, once);
    chk("NK2A-N1c", "ใบธรรมดายังมอบหมายได้ · ปุ่มที่ไม่แตะคน/ป้ายยังใช้กับตัวสะท้อนได้ · 409 ไม่ถูกจำไว้ตอบซ้ำ (ยังไม่ได้เขียนอะไร)", okP.status === 200 && (await P.kanbanCardAssignee.count({ where: { cardId: plain.id, userId: uid.owner } })) === 1 && okM.status === 200 && (await P.kanbanCard.findUnique({ where: { id: mir.id } })).columnId === B.todo.id && i1.status === 409 && (await P.apiIdempotency.count({ where: { idemKey: once } })) === 0, { okP: why(okP), okM: why(okM), i1: why(i1) });
    // M3 — ต้นฉบับถูกเก็บแล้ว: ย้าย + กำหนดส่ง ต้องไม่ย้ายไปครึ่งทาง
    await P.kanbanCard.update({ where: { id: src0.id }, data: { status: "ARCHIVED" } }); const snap3 = await snapOf();
    const dead = await rest("POST", path, kEdit, { cardIds: [plain.id, mir.id], toColumnId: B.done.id, dueAt: null });
    chk("NK2A-F.M3b", "ตัวสะท้อนที่ต้นฉบับถูกเก็บแล้ว: ย้าย + กำหนดส่ง = 409 ทั้งคำสั่ง · ไม่มีใบไหนย้าย", dead.status === 409 && (await snapOf()) === snap3, why(dead));
  }

  // R2 — ปุ่มอัตโนมัติ + คีย์: scope ต้องครอบทุกการกระทำของกฎ
  {
    const au = (await import("@/lib/modules/kanban/api/ops/automation" as string)) as Record<string, Any>;
    const direct: Record<string, string> = { move_column: "cards.move", add_label: "cards.labels.set", remove_label: "cards.labels.set", assign: "cards.assignees.set", unassign_all: "cards.assignees.set", set_due: "cards.setDue", add_checklist: "checklists.create", archive: "cards.archive", comment: "comments.create", create_card: "cards.create" };
    const wrong = Object.entries(direct).filter(([t, op]) => au.scopeForAction?.(t) !== KANBAN_OPS.find((o) => o.id === op)?.action);
    chk("NK2A-F.R2t", "ตารางการกระทำ → สิทธิ์ = สิทธิ์ของ op ตรงในทะเบียน · แจ้งเตือน/อนุมัติ/เว็บฮุค/ชนิดที่ไม่รู้จัก = automation.manage", wrong.length === 0 && ["notify", "open_approval", "webhook", "future_thing", "constructor", "", undefined].every((t) => au.scopeForAction?.(t) === "kanban.automation.manage"), wrong);
    const lab = { type: "add_label", params: { labelId: B.label.id } }; const arch = { type: "archive", params: {} };
    const need: [string, Any, string][] = [
      ["ย้าย", { type: "move_column", params: { columnId: B.doing.id } }, "kanban.card.move"], ["เก็บ", arch, "kanban.card.delete"], ["ความเห็น", { type: "comment", params: { text: "จากปุ่ม" } }, "kanban.card.comment"],
      ["สร้าง", { type: "create_card", params: { boardId: B.id, columnId: B.todo.id, title: "ห้ามเกิด" } }, "kanban.card.create"], ["แจ้ง", { type: "notify", params: { to: [uid.vw], message: "x" } }, "kanban.automation.manage"],
      ["อนุมัติ", { type: "open_approval", params: {} }, "kanban.automation.manage"], ["เว็บฮุค", { type: "webhook", params: { url: "https://qc-nk2a.invalid/x" } }, "kanban.automation.manage"], ["ไม่รู้จัก", { type: "future_thing", params: {} }, "kanban.automation.manage"],
    ];
    const bad: Any[] = [];
    for (const [name, action, scope] of need) {
      const c = await B.card(`R2 ${name}`); const rl = await B.rule(`R2 ${name}`, "CARD_BUTTON", [lab, action]);
      const clean = async () => { const x = await P.kanbanCard.findUnique({ where: { id: c.id }, include: { cardLabels: true } }); return x.columnId === B.todo.id && x.status === "ACTIVE" && x.cardLabels.length === 0 && (await prisma.automationRun.count({ where: { ruleId: rl.id } })) === 0 && (await P.kanbanComment.count({ where: { cardId: c.id } })) === 0; };
      for (const [kn, k] of scope === "kanban.automation.manage" ? ([["upd", kUpd], ["edit", kEdit]] as const) : ([["upd", kUpd]] as const)) {
        const r = await rest("POST", `/automation/buttons/${rl.id}/run`, k, { cardId: c.id });
        if (!(r.status === 403 && r.code === "scope_missing" && String(r.body?.error?.hint).includes(scope) && (await clean()))) bad.push({ name, kn, r: why(r), hint: r.body?.error?.hint });
      }
    }
    chk("NK2A-F.R2", "คีย์ขาดสิทธิ์ของการกระทำใดในกฎ = 403 บอกสิทธิ์ที่ขาด · ขั้นแรก (ติดป้าย) ก็ไม่รัน · ไม่มีบันทึกการทำงาน (8 ชนิด)", bad.length === 0 && (await prisma.kanbanCard.count({ where: { boardId: B.id, title: "ห้ามเกิด" } })) === 0, bad);
    const c1 = await B.card("R2 ผ่าน"); const okRule = await B.rule("R2 แก้การ์ด", "CARD_BUTTON", [lab, { type: "assign", params: { userId: uid.ed } }, { type: "set_due", params: { offsetDays: 1 } }, { type: "add_checklist", params: { title: "ก", items: ["ข"] } }]); const archRule = await B.rule("R2 เก็บ", "CARD_BUTTON", [arch]);
    const p1 = await rest("POST", `/automation/buttons/${okRule.id}/run`, kUpd, { cardId: c1.id }); const kDel = await mkKey("del", ["kanban.board.read", "kanban.card.update", "kanban.card.delete"]); const p2 = await rest("POST", `/automation/buttons/${archRule.id}/run`, kDel, { cardId: c1.id }); const x1 = await P.kanbanCard.findUnique({ where: { id: c1.id }, include: { cardLabels: true, assignees: true, checklists: true } });
    const c2 = await B.card("R2 คน"); const human = await as(person(uid.ed, "STAFF", { "kanban.card.update": true }), "automation.buttons.run", { id: archRule.id }, { cardId: c2.id });
    const nRule = await B.rule("R2 แจ้ง", "CARD_BUTTON", [{ type: "notify", params: { to: [uid.vw], message: "ทดสอบ" } }]); const p3 = await rest("POST", `/automation/buttons/${nRule.id}/run`, kAdmin, { cardId: c1.id }); const c3 = await B.card("R2 แจ้งได้"); const p4 = await rest("POST", `/automation/buttons/${nRule.id}/run`, kAdmin, { cardId: c3.id });
    chk("NK2A-F.R2b", "คีย์สิทธิ์ครบกดได้ · คีย์ที่มี automation.manage กดปุ่มแจ้งเตือนได้ · คน (มีแค่ card.update) กดปุ่มเก็บได้เท่าเว็บ", p1.status === 200 && x1.cardLabels.length === 1 && x1.assignees.length === 1 && x1.checklists.length === 1 && !!x1.dueAt && p2.status === 200 && x1.status === "ARCHIVED" && p3.status === 404 && p4.status === 200 && human.status === 200 && (await prisma.kanbanCard.findUnique({ where: { id: c2.id } }))!.status === "ARCHIVED", { p1: why(p1), p2: why(p2), p3: why(p3), p4: why(p4), human: why(human) });

    // M6 — ปุ่มล้มกลางทาง
    const hook = await B.rule("M6 เว็บฮุค", "CARD_BUTTON", [lab, { type: "webhook", params: { url: "https://qc-nk2a.invalid/x" } }]); const c4 = await B.card("M6"); const h = await rest("POST", `/automation/buttons/${hook.id}/run`, kAdmin, { cardId: c4.id }); const hRun = await prisma.automationRun.findFirst({ where: { ruleId: hook.id } });
    chk("NK2A-F.M6", "เว็บฮุคล้ม: บอกว่าล้มที่การกระทำที่ 2 โดยไม่มีข้อความดิบ/ปลายทาง · รายละเอียดเต็มอยู่ในบันทึก", h.status === 422 && /การกระทำที่ 2/.test(h.msg ?? "") && !/fetch|ENOTFOUND|invalid|https?:|getaddrinfo/i.test(JSON.stringify(h.body)) && hRun?.status === "FAILED" && !!hRun.detail && h.msg !== hRun.detail, { h: h.body, d: hRun?.detail });
    await prisma.kanbanCard.deleteMany({ where: { columnId: B.full.id } }); await B.card("เต็ม M6", B.full.id); const mvRule = await B.rule("M6 ย้าย", "CARD_BUTTON", [{ type: "move_column", params: { columnId: B.full.id } }]); const w = await rest("POST", `/automation/buttons/${mvRule.id}/run`, kEdit, { cardId: c4.id });
    const raw = au.buttonStepMessage?.("การกระทำที่ 1 (ย้ายไปคอลัมน์): \nInvalid `prisma.kanbanCard.update()` invocation: title: \"ไทย\"", [{ type: "move_column" }]) as string | undefined;
    chk("NK2A-F.M6b", "เหตุผลที่เป็นข้อความของเรา (คอลัมน์เต็ม) ยังบอกผู้เรียก · ข้อความฐานข้อมูลที่มีไทยปนไม่ออก", w.status === 422 && /คอลัมน์เต็ม/.test(w.msg ?? "") && /การกระทำที่ 1/.test(raw ?? "") && !/prisma|Invalid/i.test(raw ?? "prisma"), { w: why(w), raw });
  }

  // M2 — เทมเพลต: คีย์ที่เป็น ADMIN บอร์ดแต่ไม่ได้ติ๊ก template.manage
  {
    const kNoTpl = await mkKey("notpl", ["kanban.board.read", "kanban.board.member.manage"]); const kTpl = await mkKey("tpl", ["kanban.board.read", "kanban.board.member.manage", "kanban.template.manage"]);
    const t0 = await B.tpl("M2", 50); const tplIds = (await P.kanbanCardTemplate.findMany({ where: { boardId: B.id }, orderBy: { sortOrder: "asc" } })).map((x: Any) => x.id); const snapT = async () => JSON.stringify([await P.kanbanCardTemplate.findMany({ where: { boardId: B.id }, orderBy: { id: "asc" } }), await prisma.kanbanBoardTemplate.count({ where: { tenantId: tid } })]);
    const four = (k: string) => [() => rest("PATCH", `/card-templates/${t0.id}`, k, { name: "M2 แก้" }), () => rest("PUT", `/boards/${B.id}/card-templates/order`, k, { templateIds: [...tplIds].reverse() }), () => rest("POST", `/boards/${B.id}/save-as-template`, k, { name: `${TAG} M2` }), () => rest("DELETE", `/card-templates/${t0.id}`, k)];
    const snap = await snapT(); const no: Any[] = []; for (const f of four(kNoTpl)) no.push(why(await f())); const same = (await snapT()) === snap; const yes: Any[] = []; for (const f of four(kTpl)) yes.push(why(await f()));
    const t9 = await B.tpl("M2 คน", 51); const human = await as(person(uid.adm, "STAFF", { "kanban.card.update": true }), "templates.cards.update", { id: t9.id }, { name: "คนแก้" });
    chk("NK2A-F.M2", "แก้/เรียง/บันทึกบอร์ดเป็นเทมเพลต/ลบ: คีย์ไม่มี template.manage = 403 ทั้ง 4 ไม่มีอะไรเปลี่ยน · มี = 200 ทั้ง 4 · คน ADMIN บอร์ดทำได้เท่าเว็บ", no.every((r) => r.status === 403 && r.code === "scope_missing") && same && yes.every((r) => r.status === 200) && human.status === 200, { no, same, yes, human: why(human) });
    const html = await rest("PATCH", `/card-templates/${t9.id}`, kTpl, { description: '<p>ดี</p><script>alert(1)</script><img src=x onerror=alert(1)>' }); const d = (await P.kanbanCardTemplate.findUnique({ where: { id: t9.id } })).description as string;
    chk("NK2A-F.O8", "คำอธิบายเทมเพลตผ่านตัวตัด HTML ก่อนเก็บ", html.status === 200 && d.includes("ดี") && !/<script|onerror/i.test(d), d);
  }

  // M3 — ทุกเงื่อนไขตรวจก่อนเขียน · M4 — คอลัมน์ที่เก็บแล้ว · ข้อสังเกต 1 2
  {
    const a = await B.card("M3 ก"); const b = await B.card("M3 ข"); const path = `/boards/${B.id}/cards/bulk`; const col = async () => (await Promise.all([a.id, b.id].map((id) => prisma.kanbanCard.findUnique({ where: { id } })))).map((x) => `${x!.columnId}/${x!.dueAt?.toISOString()}/${x!.status}`).join();
    await P.kanbanCard.update({ where: { id: b.id }, data: { startAt: new Date("2026-12-20T00:00:00.000Z") } }); let snap = await col();
    const d = await rest("POST", path, kEdit, { cardIds: [a.id, b.id], toColumnId: B.doing.id, dueAt: "2026-12-01T00:00:00.000Z" });
    chk("NK2A-F.M3", "ใบหนึ่งวันเริ่มหลังกำหนดส่งใหม่ = 422 ทั้งคำสั่ง · ไม่มีใบไหนย้ายคอลัมน์", d.status === 422 && /วันเริ่ม/.test(d.msg ?? "") && (await col()) === snap, why(d));
    await P.kanbanCardAssignee.create({ data: { tenantId: tid, cardId: b.id, userId: "nk2a-ex-staff" } }); const ex = await rest("POST", path, kEdit, { cardIds: [a.id, b.id], toColumnId: B.doing.id, addAssigneeUserIds: [uid.ed] }); const exSame = (await col()) === snap && (await P.kanbanCardAssignee.count({ where: { cardId: a.id } })) === 0;
    const exOk = await rest("POST", path, kEdit, { cardIds: [b.id], addAssigneeUserIds: [uid.ed], removeAssigneeUserIds: ["nk2a-ex-staff"] });
    chk("NK2A-F.M3c", "การ์ดมีผู้รับผิดชอบที่ไม่ใช่พนักงานแล้ว = 409 ทั้งคำสั่ง ไม่ย้าย · เอาชื่อนั้นออกในคำสั่งเดียวกัน = ผ่าน", ex.status === 409 && exSame && exOk.status === 200 && exOk.data.updated === 1, { ex: why(ex), exSame, exOk });
    await P.kanbanCard.update({ where: { id: b.id }, data: { status: "ARCHIVED" } }); snap = await col(); const ar = await rest("POST", path, kEdit, { cardIds: [a.id, b.id], toColumnId: B.doing.id });
    chk("NK2A-F.M3d", "ย้ายชุดที่มีใบในคลัง = 409 ทั้งคำสั่ง · ไม่มีใบไหนย้าย", ar.status === 409 && (await col()) === snap, why(ar));
    const logs = () => P.kanbanActivity.count({ where: { cardId: b.id, type: "CARD_ARCHIVED" } }); const n0 = await logs(); const arc = await rest("POST", `${path}-archive`, kEdit, { cardIds: [a.id, b.id], confirm: true, reason: "ทดสอบเก็บ" });
    chk("NK2A-F.O1", "เก็บหลายใบ: ใบที่อยู่ในคลังแล้วอยู่ใน skipped · ไม่เขียนประวัติซ้ำ", arc.status === 200 && arc.data.updated === 1 && arc.data.skipped.length === 1 && arc.data.skipped[0].id === b.id && (await logs()) === n0, arc);

    const dead = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: SYS, boardId: B.id, name: "คอลัมน์เก็บแล้ว", position: "a9", status: "ARCHIVED" } }); const t = await B.tpl("M4", 60);
    const m4 = await rest("POST", `/card-templates/${t.id}/cards`, kEdit, { columnId: dead.id }); const m4none = await rest("POST", `/card-templates/${t.id}/cards`, kEdit, { columnId: "nk2a-none" });
    chk("NK2A-F.M4", "สร้างจากเทมเพลตลงคอลัมน์ที่เก็บแล้ว = 404 · ไม่มีการ์ดเกิด", m4.status === 404 && m4none.status === 404 && (await prisma.kanbanCard.count({ where: { columnId: dead.id } })) === 0, { m4: why(m4), m4none: why(m4none) });

    // N2 — คีย์ที่ไม่รู้ผู้ออก: ผู้สร้างการ์ดจากเทมเพลต = null เท่า cards.create (ไม่ใช่ id ของคีย์)
    const kAnon = await mkKey("anon", scopes.expandBundles(["kanban-edit"]), tid, SYS, null); const fx = await B.field("N2", 50); const t2n = await P.kanbanCardTemplate.update({ where: { id: (await B.tpl("N2", 62)).id }, data: { fieldValues: { [fx.id]: "ค่าในเทมเพลต" } } }); const an = await rest("POST", `/card-templates/${t2n.id}/cards`, kAnon, { columnId: B.todo.id }); const pl = await rest("POST", `/boards/${B.id}/cards`, kAnon, { columnId: B.todo.id, title: "N2 ปกติ" }); const nm2 = await rest("POST", `/card-templates/${t2n.id}/cards`, kEdit, { columnId: B.todo.id });
    const by = async (id?: string) => (await P.kanbanCard.findUnique({ where: { id: id ?? "x" } }))?.createdById; const acts2 = await P.kanbanActivity.findMany({ where: { cardId: an.data?.id ?? "x" } }); const fv = await P.kanbanCustomFieldValue.count({ where: { cardId: an.data?.id ?? "x", fieldId: fx.id } });
    chk("NK2A-N2", "ผู้สร้าง/ผู้ทำในประวัติ = null เมื่อคีย์ไม่รู้ผู้ออก · ค่าฟิลด์จากเทมเพลตยังมาครบ · คีย์ที่รู้ผู้ออกยังเป็นคนนั้น", an.status === 200 && (await by(an.data.id)) === null && pl.status === 200 && (await by(pl.data.id)) === null && acts2.length > 0 && acts2.every((a: Any) => a.actorUserId === null) && fv === 1 && (await by(nm2.data?.id)) === uid.owner, { an: why(an), by: await by(an.data?.id), pl: why(pl), acts2: acts2.map((a: Any) => a.actorUserId), fv });

    const u = await B.card("O2"); const da = await rest("DELETE", `/cards/${u.id}`, kEdit, { confirm: true, reason: "ทดสอบเก็บ" }); const o2 = await rest("POST", "/undo", kUpd, { token: da.data?.undoToken }); const still = (await prisma.kanbanCard.findUnique({ where: { id: u.id } }))!.status; const o2ok = await rest("POST", "/undo", kEdit, { token: da.data?.undoToken });
    chk("NK2A-F.O2", "คีย์ที่ไม่มี card.delete เลิกทำการเก็บไม่ได้ = 403 · token ยังไม่ถูกใช้ (คีย์ที่มีสิทธิ์ใช้ต่อได้)", o2.status === 403 && o2.code === "scope_missing" && still === "ARCHIVED" && o2ok.status === 200, { o2: why(o2), still, o2ok: why(o2ok) });
  }

  // M7 — ของบอร์ดที่มองไม่เห็น กับ id ที่ไม่มีจริง ต้องได้คำตอบเดียวกันทุกตัวอักษร
  {
    const xr = await X.rule("M7", "CARD_BUTTON", [{ type: "archive", params: {} }]); const xt = await X.tpl("M7", 9); const xv = await X.view("M7", "BOARD", null, 9); const xc = await X.card("M7"); const bt = await B.tpl("M7", 61); const NONE = "nk2a-no-such-id"; const rs = { reason: "ทดสอบ M7" };
    const cases: [string, string, (id: string) => Any, ((id: string) => Record<string, string>)?][] = [
      ["automation.buttons.run", xr.id, () => ({ cardId: xc.id })], ["automation.rules.update", xr.id, () => ({ name: "x" })], ["automation.rules.delete", xr.id, () => rs], ["automation.runs.list", X.id, () => ({})],
      ["boards.watch", X.id, () => ({})], ["boards.unwatch", X.id, () => ({})], ["columns.watch", X.todo.id, () => ({})], ["columns.unwatch", X.todo.id, () => ({})], ["boards.saveAsTemplate", X.id, () => ({ name: `${TAG} M7` })],
      ["templates.cards.update", xt.id, () => ({ name: "x" })], ["templates.cards.delete", xt.id, () => ({})], ["templates.cards.reorder", X.id, () => ({ templateIds: [xt.id] })], ["cards.createFromTemplate", X.todo.id, (id) => ({ columnId: id }), () => ({ id: bt.id })],
      ["fields.reorder", X.id, () => ({ fieldIds: ["f"] })], ["views.update", xv.id, () => ({ name: "x" })], ["views.reorder", X.id, () => ({ viewIds: [xv.id] })], ["cards.bulk", X.id, () => ({ cardIds: [xc.id], dueAt: null })], ["cards.bulkArchive", X.id, () => ({ cardIds: [xc.id], ...rs })],
    ];
    const diff: Any[] = [];
    for (const [op, hidden, input, params] of cases) { const p = params ?? ((id: string) => ({ id })); const h = why(await as(adm, op, p(hidden), input(hidden))); const n = why(await as(adm, op, p(NONE), input(NONE))); if (h.status !== 404 || JSON.stringify(h) !== JSON.stringify(n)) diff.push({ op, h, n }); }
    chk("NK2A-F.M7", `บอร์ดลับ = id ที่ไม่มีจริง ทุกตัวอักษร (${cases.length} op)`, diff.length === 0, diff);
  }

  // ═══ กันซ้ำ + audit (ของกลาง — ยืนยันว่า op ใหม่เดินทางเดียวกัน) ═══
  const idem = `nk2a-idem-${Date.now()}`; const t = await B.tpl("กันซ้ำ", 9);
  const i1 = await rest("POST", `/card-templates/${t.id}/cards`, kEdit, { columnId: B.todo.id, title: "กันซ้ำ" }, idem); const i2 = await rest("POST", `/card-templates/${t.id}/cards`, kEdit, { columnId: B.todo.id, title: "กันซ้ำ" }, idem);
  chk("NK2A-IDEM", "ส่งซ้ำด้วย Idempotency-Key เดิม = การ์ดใบเดียว · AuditLog บอกชื่อ op", i1.status === 200 && i2.data?.id === i1.data?.id && (await prisma.kanbanCard.count({ where: { boardId: B.id, title: "กันซ้ำ" } })) === 1 && (await prisma.auditLog.count({ where: { tenantId: tid, action: "kanban.api.cards.createFromTemplate", createdAt: { gte: START } } })) >= 1, { i1, i2 });
} catch (e) {
  chk("CRASH", "จบ", false, e instanceof Error ? `${e.name}: ${e.message.slice(0, 500)} ${e.stack?.split("\n").slice(1, 4).join(" ")}` : String(e));
} finally {
  const step = async (n: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { chk(`CLEANUP-${n}`, "คืนสภาพข้อมูล", false, e instanceof Error ? e.message.slice(0, 200) : String(e), "MAJOR"); } };
  const cards = (await prisma.kanbanCard.findMany({ where: { boardId: { in: boardIds } }, select: { id: true } })).map((c) => c.id);
  const cols = (await prisma.kanbanColumn.findMany({ where: { boardId: { in: boardIds } }, select: { id: true } })).map((c) => c.id);
  await step("run", () => prisma.automationRun.deleteMany({ where: { boardId: { in: boardIds } } }));
  await step("rule", () => prisma.automationRule.deleteMany({ where: { boardId: { in: boardIds } } }));
  await step("watch", () => P.kanbanWatcher.deleteMany({ where: { targetId: { in: [...boardIds, ...cards, ...cols] } } }));
  await step("undo", async () => { const rows = await P.kanbanUndoToken.findMany({ where: { tenantId: tid, createdAt: { gte: START } }, select: { id: true, payload: true } }); await P.kanbanUndoToken.deleteMany({ where: { id: { in: rows.filter((r: Any) => cards.includes(r.payload?.cardId)).map((r: Any) => r.id) } } }); });
  await step("outbox", async () => { const rows = await prisma.outboxEvent.findMany({ where: { tenantId: { in: [tid, otherTid] }, createdAt: { gte: START }, type: { startsWith: "kanban." } }, select: { id: true, payload: true } }); await prisma.outboxEvent.deleteMany({ where: { id: { in: rows.filter((r) => boardIds.includes((r.payload as Any)?.boardId) || cards.includes((r.payload as Any)?.cardId)).map((r) => r.id) } } }); });
  await step("notif", async () => { const rows = await P.appNotification.findMany({ where: { tenantId: tid, createdAt: { gte: START } } }); await P.appNotification.deleteMany({ where: { id: { in: rows.filter((r: Any) => cards.some((c) => JSON.stringify(r).includes(c))).map((r: Any) => r.id) } } }); });
  await step("tpl", () => prisma.kanbanBoardTemplate.deleteMany({ where: { tenantId: tid, name: { startsWith: TAG } } }));
  await step("inbox", () => P.kanbanInboxItem.deleteMany({ where: { id: { in: inboxIds } } }));
  await step("board", async () => { await prisma.kanbanCard.deleteMany({ where: { boardId: { in: boardIds } } }); await prisma.kanbanColumn.deleteMany({ where: { boardId: { in: boardIds } } }); await prisma.kanbanBoard.deleteMany({ where: { id: { in: boardIds } } }); });
  await step("audit", async () => { await prisma.auditLog.deleteMany({ where: { createdAt: { gte: START }, action: { startsWith: "kanban.api." }, OR: [{ actorId: { in: keyIds } }, { tenantId: tid, after: { path: ["requestId"], equals: "qc-nk2a" } }] } }); });
  await step("key", async () => { await prisma.apiKey.deleteMany({ where: { id: { in: keyIds } } }); await prisma.apiIdempotency.deleteMany({ where: { idemKey: { startsWith: "nk2a-" } } }); await dropBuckets(); });
  if (otherTid) await step("tenant", async () => { await P.appSystem.deleteMany({ where: { tenantId: otherTid } }); await prisma.tenant.delete({ where: { id: otherTid } }); });
  const left = tid ? await prisma.kanbanBoard.count({ where: { tenantId: tid, name: { startsWith: TAG } } }) : 0;
  chk("NK2A-CLEAN", "ไม่เหลือบอร์ดทดสอบในร้าน QC", left === 0, String(left), "MAJOR");
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K2a =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
