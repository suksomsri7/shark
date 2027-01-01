// QC — บอร์ดงาน ใบ K2c (โครงการ native + API/MCP): ส่วน ก แก้ op เดิมที่ต้นทาง (ก1–ก6) · ส่วน ข op ใหม่ 38 ตัวที่ประตูแอป
// เกณฑ์: ledger/native-plan/kanban-briefs/K2c.md + CONTRACT 8.1
//
// ผู้เรียก 3 ทาง (route/ตัวรันจริงทั้งหมด): `rest` = คีย์ API ที่ /api/v1/kanban · `prop` = คนยืนยันข้อเสนอ (`userActor` + `runOpAsActor` ทางเดียวกับ proposals.ts) · `app` = /api/mobile/v1/kanban ด้วย session แอป
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk2c-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k2c.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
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
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk2c-${rand}`;
const SECRET = `ลับ${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; text: string; headers?: Headers };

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
  const { userActor } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { sanitizeDescription, renderDescription } = (await import("@/lib/modules/kanban/sanitize" as string)) as Any;
  const svc = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { mirrorCard } = (await import("@/lib/modules/kanban/mirror" as string)) as Any;

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK2C ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน ${SECRET}`)).id as string;
  const ALL = Object.fromEntries((expandBundles(["kanban-admin"]) as string[]).map((k) => [k, true]));
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
  type P1 = { id: string; role: string; permissions: Any; tok: string };
  const who = {} as Record<string, P1>;
  const mkPerson = async (name: string, role: string, permissions: Any, tenantId = T, accepted = true) => {
    const u = await P.user.create({ data: { email: `${TAG}-${name}@qc.invalid`, name: `คน ${name} ${tenantId === TB ? SECRET : rand}` } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId, role, permissions, unitAccess: [], acceptedAt: accepted ? new Date() : null } });
    who[name] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("mgr", "MANAGER", {}); // ผ่านคีย์ชั้น 1 โดยปริยาย แต่ไม่มีสิทธิ์ที่ต้องติ๊กชัด ๆ และเป็นแค่ผู้ดูบอร์ด
  await mkPerson("adm", "STAFF", ALL); // ผู้ดูแลบอร์ดหลัก
  await mkPerson("admR", "STAFF", perms("kanban.board.read")); // ผู้ดูแลบอร์ดหลักที่มีคีย์อ่านอย่างเดียว ⇒ แยกด่านชั้น 1 จากชั้น 2
  await mkPerson("ed", "STAFF", ALL); // ผู้แก้ไขบอร์ดหลัก
  await mkPerson("edU", "STAFF", perms("kanban.card.update", "kanban.card.create")); // ผู้แก้ไขที่ไม่มีสิทธิ์จัดการป้าย
  await mkPerson("vw", "STAFF", ALL); // คีย์ครบ แต่เป็นผู้ดูโดยปริยาย (บอร์ดทั้งร้าน)
  await mkPerson("bare", "STAFF", {}); // ไม่มีสิทธิ์โมดูล
  await mkPerson("km", "STAFF", perms("kanban.board.member.manage", "api.key.create", "api.key.revoke"));
  await mkPerson("invited", "STAFF", ALL, T, false);
  await mkPerson("out", "OWNER", {}, TB);
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;

  // ═══ บอร์ด ═══
  const mkBoard = async (tenantId: string, systemId: string, name: string, visibility: string) => {
    const base = { tenantId, systemId };
    const b = await P.kanbanBoard.create({ data: { ...base, name: `${name} ${rand}`, visibility } });
    const col = (n: string, position: string, x: Any = {}) => P.kanbanColumn.create({ data: { ...base, boardId: b.id, name: n, position, ...x } });
    const todo = await col("รอทำ", "a0"); const doing = await col("กำลังทำ", "a1"); const done = await col("เสร็จ", "a2", { isDoneColumn: true }); const arch = await col("คลัง", "a3", { status: "ARCHIVED", archivedAt: new Date() });
    const label = await P.kanbanLabel.create({ data: { ...base, boardId: b.id, name: `ป้าย ${name}`, color: "RED" } });
    const card = async (title: string) => { const n = (await P.kanbanBoard.update({ where: { id: b.id }, data: { cardNoSeq: { increment: 1 } } })).cardNoSeq as number; return P.kanbanCard.create({ data: { ...base, boardId: b.id, columnId: todo.id, title: `${title} ${name}`, position: `a${String(n).padStart(3, "0")}V`, cardNo: n } }); };
    const rule = (n: string, kind: string) => P.automationRule.create({ data: { ...base, boardId: b.id, name: n, kind, event: kind === "RULE" ? "kanban.card.created" : "", conditions: [], actions: [{ type: "comment", params: { text: `จากปุ่ม ${rand}` } }], actionType: "NOTIFY", actionConfig: {}, enabled: kind !== "RULE" } }); // กฎปิดไว้ — ตัวระบายคิวทำงานเบื้องหลัง ไม่งั้นลายนิ้วมือเปลี่ยนเอง
    const tpl = (n: string, sortOrder: number) => P.kanbanCardTemplate.create({ data: { ...base, boardId: b.id, name: `${n} ${name}`, title: `งาน ${n}`, sortOrder } });
    const field = (n: string, sortOrder: number) => P.kanbanCustomField.create({ data: { tenantId, boardId: b.id, name: n, type: "TEXT", sortOrder } });
    const view = (n: string, sortOrder: number) => P.kanbanBoardView.create({ data: { ...base, boardId: b.id, name: `${n} ${name}`, scope: "BOARD", ownerUserId: null, config: { view: "board" }, sortOrder } });
    const [card1, card2] = [await card("งานหนึ่ง"), await card("งานสอง")];
    const [btn, rul] = [await rule("ปุ่ม", "CARD_BUTTON"), await rule("กฎ", "RULE")];
    const [t1, t2, f1, f2, v1x, v2x] = [await tpl("แม่แบบหนึ่ง", 0), await tpl("แม่แบบสอง", 1), await field("ฟิลด์หนึ่ง", 0), await field("ฟิลด์สอง", 1), await view("มุมหนึ่ง", 0), await view("มุมสอง", 1)];
    await P.automationRun.create({ data: { tenantId, ruleId: rul.id, boardId: b.id, status: "OK", detail: `รันของ ${name}` } });
    return { id: b.id as string, todo: todo.id as string, doing: doing.id as string, done: done.id as string, arch: arch.id as string, label: label.id as string, card, c1: card1.id as string, c2: card2.id as string, btn: btn.id as string, rule: rul.id as string, t1: t1.id as string, t2: t2.id as string, f1: f1.id as string, f2: f2.id as string, v1: v1x.id as string, v2: v2x.id as string };
  };
  type B = Awaited<ReturnType<typeof mkBoard>>;
  const M = await mkBoard(T, SYS, "หลัก", "TENANT");
  const M2 = await mkBoard(T, SYS, "ที่สอง", "TENANT");
  const X = await mkBoard(T, SYS, SECRET, "PRIVATE"); // มีแต่เจ้าของร้านเห็น
  const Z = await mkBoard(TB, SYSB, `${SECRET}Z`, "TENANT");
  const N: B = Object.fromEntries(Object.keys(M).map((k) => [k, `ไม่มีจริง${k}`.replace(/[^\x20-\x7e]/g, "x")])) as Any;
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["admR", "ADMIN"], ["ed", "EDITOR"], ["edU", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: M.id, userId: uid[n!], role })) });
  const due = new Date(Date.now() - 86_400_000);
  await P.kanbanCard.updateMany({ where: { id: { in: [M.c1, X.c1, Z.c1] } }, data: { dueAt: due } });

  const mkKey = async (scopes: string[], tenantId = T, systemId = SYS) => { const k = await ak.createApiKey({ tenantId }, `${TAG} key`, { scopes, systemId, createdById: tenantId === T ? uid.owner : uid.out }); KEY_IDS.push(k.id); return { id: k.id as string, raw: k.rawKey as string }; };
  const kEdit = await mkKey(expandBundles(["kanban-edit"]));
  const kUpd = await mkKey(["kanban.board.read", "kanban.card.update"]);
  const kB = await mkKey(expandBundles(["kanban-edit"]), TB, SYSB);
  const kDead = await mkKey(expandBundles(["kanban-read"])); // ให้ op เพิกถอน
  const kFar = await mkKey(expandBundles(["kanban-read"]), TB, SYSB);

  // ═══ ผู้เรียก ═══
  let seq = 0, calls = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* csv */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text, headers: r.headers }; };
  const init = async (method: string, headers: Record<string, string>, body: unknown, idem?: string) => {
    if (++calls % 25 === 0) await cool();
    if (method !== "GET") headers["idempotency-key"] = idem ?? `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const rest = async (key: { raw: string }, method: string, path: string, body?: unknown) => shape(await v1[method](new Request(`http://x/api/v1/kanban${path}`, await init(method, { authorization: `Bearer ${key.raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (name: string, method: string, path: string, body?: unknown, idem?: string, extra: Record<string, string> = {}) => shape(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, await init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS, ...extra }, body, idem)), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const prop = async (name: string, opId: string, params: Any, input: unknown): Promise<Res> => {
    const op = KANBAN_OPS.find((o) => o.id === opId)!; const p = who[name]!;
    const v = validateOpInput(op, input); if (!v.ok) return { status: 422, data: undefined, code: "validation", msg: cut(v.details), text: "" };
    try { const r = await runOpAsActor(op, userActor(T, SYS, { role: p.role, unitAccess: [], permissions: p.permissions }, p.id), { input: v.input, params, requestId: TAG }); return { status: 200, data: r.data, text: JSON.stringify(r.data) }; }
    catch (e) { const m = mapError(e); return { status: m.status, data: undefined, code: m.code, msg: m.message_th, text: JSON.stringify(m) }; }
  };
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });

  /** ลายนิ้วมือของทุกตารางที่ op บอร์ดงานเขียนได้ (สองร้านทดสอบ + ค่าของคน) — ใช้พิสูจน์ "ข้อมูลไม่เปลี่ยน" */
  // OutboxEvent นับเฉพาะ id: สถานะของแถวเปลี่ยนเองเมื่อตัวระบายคิวหยิบไป
  const TABLES = ["KanbanBoard", "KanbanColumn", "KanbanCard", "KanbanLabel", "KanbanCardLabel", "KanbanCardAssignee", "KanbanBoardMember", "KanbanChecklist", "KanbanChecklistItem", "KanbanComment", "KanbanActivity", "KanbanBoardTemplate", "KanbanUndoToken", "KanbanBoardView", "KanbanCustomField", "KanbanCardTemplate", "KanbanInboxItem", "KanbanWatcher", "AutomationRule", "AutomationRun", "AppSystem", "AppNotification"];
  const snap = async () => {
    const inT = `('${T}','${TB}')`;
    const q = [...TABLES.map((t) => `SELECT '${t}' AS k, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x WHERE "tenantId" IN ${inT}`),
      `SELECT 'OutboxEvent' AS k, md5(coalesce(string_agg(id, '|' ORDER BY id), '')) AS h FROM "OutboxEvent" WHERE "tenantId" IN ${inT}`,
      `SELECT 'ApiKey' AS k, md5(coalesce(string_agg(id || coalesce("revokedAt"::text, ''), '|' ORDER BY id), '')) AS h FROM "ApiKey" WHERE "tenantId" IN ${inT}`,
      `SELECT 'prefs' AS k, md5(coalesce(string_agg(id || coalesce(prefs::text, ''), '|' ORDER BY id), '')) AS h FROM "User" WHERE id IN (${USERS.map((u) => `'${u}'`).join(",")})`];
    return Object.fromEntries(((await P.$queryRawUnsafe(q.join(" UNION ALL "))) as Any[]).map((r) => [r.k, r.h])) as Record<string, string>;
  };
  const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]).join(",");
  const people = async (cardId: string) => ((await P.kanbanCardAssignee.findMany({ where: { cardId } })) as Any[]).map((r) => r.userId).sort();
  const labelsOf = async (cardId: string) => ((await P.kanbanCardLabel.findMany({ where: { cardId } })) as Any[]).map((r) => r.labelId).sort();
  const cardRowOf = (id: string) => P.kanbanCard.findUnique({ where: { id } });

  // ════════════════════════════ ส่วน ก ════════════════════════════
  // ก1 ก2 — ผู้รับผิดชอบ / ป้าย
  for (const [no, opId, path, body, read, val] of [
    ["1", "cards.assignees.set", "assignees", { userIds: [uid.adm] }, people, [uid.adm]],
    ["2", "cards.labels.set", "labels", { labelIds: [M.label] }, labelsOf, [M.label]],
  ] as const) {
    const set = (door: string, name: string, cardId: string) => (door === "app" ? app(name, "PUT", `/cards/${cardId}/${path}`, body) : prop(name, opId, { id: cardId }, body));
    const s0 = await snap(); const bad: Any[] = [];
    for (const door of ["prop", "app"]) {
      const v = await set(door, "vw", M.c1); if (v.status !== 403) bad.push([door, "VIEWER", why(v)]);
      const [h, n, z] = [await set(door, "adm", X.c1), await set(door, "adm", N.c1), await set(door, "adm", Z.c1)];
      if (h.status !== 404 || !same(why(h), why(n)) || !same(why(z), why(n))) bad.push([door, "บอร์ดลับ/ไม่มีจริง/ร้านอื่น", why(h), why(n), why(z)]);
    }
    const s1 = await snap();
    chk(`K2C-A${no}.1`, `${opId}: คน (ยืนยันข้อเสนอ + แอป) ที่เป็นผู้ดูบอร์ด = 403 · การ์ดบอร์ดลับ = ไม่มีจริง = ร้านอื่น (404 ข้อความเดียวกัน) · ข้อมูลไม่เปลี่ยน`, bad.length === 0 && same(s0, s1), { bad, d: diff(s0, s1) });
    const oks: Any[] = [];
    for (const [door, name] of [["prop", "ed"], ["app", "ed"], ["prop", "owner"], ["app", "owner"]] as const) { const r = await set(door, name, M.c1); const got = await read(M.c1); if (r.status !== 200 || !same(got, val)) oks.push([door, name, why(r), got]); }
    const xo = await set("prop", "owner", X.c2); // เจ้าของร้านเห็นบอร์ดลับ · ป้ายคนละบอร์ด = 422 เหมือนเดิม
    chk(`K2C-A${no}.2`, `${opId}: ผู้แก้ไขบอร์ดและเจ้าของร้านทำได้เหมือนเดิมทั้งสองทาง`, oks.length === 0 && xo.status === (no === "1" ? 200 : 422), { oks, xo: why(xo) });
    const xBody = no === "1" ? body : { labelIds: [X.label] };
    const [k1, k2, k3, k4] = [await rest(kEdit, "PUT", `/cards/${M.c2}/${path}`, body), await rest(kEdit, "PUT", `/cards/${X.c1}/${path}`, xBody), await rest(kEdit, "PUT", `/cards/${N.c1}/${path}`, body), await rest(kB, "PUT", `/cards/${M.c2}/${path}`, body)];
    chk(`K2C-A${no}.3`, `${opId}: คีย์ API เหมือนเดิม — ทำได้ทุกบอร์ดรวมบอร์ดลับ · id ไม่มีจริง/ร้านอื่น = 404 "ไม่พบการ์ดนี้"`, k1.status === 200 && k2.status === 200 && same(await read(M.c2), val) && (await read(X.c1)).length === 1 && k3.status === 404 && k3.msg === "ไม่พบการ์ดนี้" && same(why(k3), why(k4)), [k1, k2, k3, k4].map(why));
  }
  {
    const s0 = await snap(); const [a, b] = [await prop("edU", "cards.labels.set", { id: M.c1 }, { labelIds: [] }), await app("edU", "PUT", `/cards/${M.c1}/labels`, { labelIds: [] })]; const s1 = await snap();
    chk("K2C-A2.4", "ป้าย: ผู้แก้ไขบอร์ดที่ไม่มี kanban.label.manage = 403 ทั้งสองทาง (เท่า setCardLabelsAction) · ข้อมูลไม่เปลี่ยน", a.status === 403 && b.status === 403 && same(s0, s1), { a: why(a), b: why(b), d: diff(s0, s1) });
    const k = await rest(kUpd, "PUT", `/cards/${M.c1}/labels`, { labelIds: [M.label] });
    chk("K2C-A2.5", "ป้าย: คีย์ที่มีแค่ card.update ยังตั้งป้ายได้เหมือนเดิม", k.status === 200, why(k));
    const mir = await mirrorCard({ tenantId: T, systemId: SYS, actorUserId: uid.owner }, { cardId: X.c2, toBoardId: M.id, toColumnId: M.todo });
    const r = await prop("ed", "cards.assignees.set", { id: mir.mirrorId }, { userIds: [uid.ed] });
    chk("K2C-A1.4", "การ์ดสะท้อนบนบอร์ดที่แก้ได้: ผู้แก้ไขยังมอบหมายได้ (เขียนที่ต้นฉบับ) เหมือนปุ่มเว็บ", r.status === 200 && same(await people(X.c2), [uid.ed]), why(r));
    await P.kanbanCard.delete({ where: { id: mir.mirrorId } }); // ชื่อของต้นฉบับ (บอร์ดลับ) ต้องไม่ค้างบนบอร์ดหลัก — ส่วน ข ใช้ชื่อนั้นตรวจการรั่ว
  }

  // ก3 — คอลัมน์ของบอร์ดอื่น
  {
    const at = (columnId: string, x: Any = {}) => ({ columnId, title: `ก3 ${rand}`, ...x });
    const s0 = await snap();
    const [k, o, a] = [await rest(kEdit, "POST", `/boards/${M.id}/cards`, at(M2.todo)), await prop("owner", "cards.create", { id: M.id }, at(M2.todo)), await app("owner", "POST", `/boards/${M.id}/cards`, at(M2.todo))];
    const s1 = await snap();
    chk("K2C-A3.1", "คอลัมน์ของบอร์ดอื่น = 422 เหมือนเดิม และไม่มีการ์ด/ประวัติ/เหตุการณ์เกิด · ตัวนับเลขการ์ดของทั้งสองบอร์ดไม่เดิน (คีย์ · ข้อเสนอ · แอป)", [k, o, a].every((r) => r.status === 422 && r.code === "validation" && r.msg === "คอลัมน์ที่ระบุไม่ได้อยู่ในบอร์ดนี้") && same(s0, s1), { r: [k, o, a].map(why), d: diff(s0, s1) });
    const xs = [await prop("adm", "cards.create", { id: M.id }, at(X.todo)), await prop("adm", "cards.create", { id: M.id }, at(N.todo)), await prop("adm", "cards.create", { id: M.id }, at(Z.todo)), await prop("adm", "cards.create", { id: M.id }, at(M.arch))];
    const as = [await app("adm", "POST", `/boards/${M.id}/cards`, at(X.todo)), await app("adm", "POST", `/boards/${M.id}/cards`, at(N.todo))];
    chk("K2C-A3.2", "คอลัมน์ของบอร์ดที่มองไม่เห็น = ไม่มีจริง = ร้านอื่น = เก็บเข้าคลังแล้ว (404 ข้อความเดียวกันต่อทาง) · ข้อมูลไม่เปลี่ยน", xs.every((r) => r.status === 404 && same(why(r), why(xs[1]!))) && as.every((r) => r.status === 404 && same(why(r), why(as[1]!))) && same(await snap(), s0), { xs: xs.map(why), as: as.map(why) });
    const [kn, ka, kv] = [await rest(kEdit, "POST", `/boards/${M.id}/cards`, at(N.todo)), await rest(kEdit, "POST", `/boards/${M.id}/cards`, at(M.arch)), await prop("vw", "cards.create", { id: M.id }, at(M.todo))];
    chk("K2C-A3.3", "คีย์: คอลัมน์ไม่มีจริง/เก็บแล้ว = 404 ข้อความเดิม · ผู้ดูบอร์ด = 403 · ข้อมูลไม่เปลี่ยน", [kn, ka].every((r) => r.status === 404 && r.msg === "ไม่พบคอลัมน์ปลายทางในบอร์ดนี้") && kv.status === 403 && same(await snap(), s0), [kn, ka, kv].map(why));
    const seq0 = (await P.kanbanBoard.findUnique({ where: { id: M.id } })).cardNoSeq as number;
    const ok = await rest(kEdit, "POST", `/boards/${M.id}/cards`, at(M.doing, { assigneeUserId: uid.ed, labels: [`ใหม่${rand}`], dueAt: "2026-12-31T10:00:00.000Z" })); const row = await cardRowOf(ok.data?.id ?? "x");
    chk("K2C-A3.4", "กรณีถูกต้องเหมือนเดิม: คีย์สร้างการ์ดพร้อมคน/ป้าย/กำหนดส่ง · เลขการ์ดเดินทีละ 1 · มีเหตุการณ์ kanban.card.created", ok.status === 200 && row?.columnId === M.doing && row.cardNo === seq0 + 1 && same(await people(row.id), [uid.ed]) && (await labelsOf(row.id)).length === 1 && row.dueAt?.toISOString() === "2026-12-31T10:00:00.000Z" && (await P.outboxEvent.count({ where: { tenantId: T, idempotencyKey: `kanban.card.created#${row.id}` } })) === 1, { ok: why(ok), row });
  }

  // ก4 — ที่มาของการ์ด
  {
    const mk = { columnId: M.todo, title: `ก4 ${rand}` }; const got: Any = {};
    for (const [n, r] of [["rest", await rest(kEdit, "POST", `/boards/${M.id}/cards`, mk)], ["app", await app("ed", "POST", `/boards/${M.id}/cards`, mk)], ["prop", await prop("ed", "cards.create", { id: M.id }, mk)]] as const) {
      const id = r.data?.id ?? "x"; const c = await cardRowOf(id); const act = await P.kanbanActivity.findFirst({ where: { cardId: id, type: "CARD_CREATED" } }); const ev = await P.outboxEvent.findFirst({ where: { tenantId: T, idempotencyKey: `kanban.card.created#${id}` } });
      got[n] = [r.status, c?.sourceType, act?.data?.sourceType, ev?.payload?.sourceType, c?.createdById];
    }
    chk("K2C-A4.1", "ที่มาของการ์ด: คีย์ = AUTOMATION เดิมทุกจุด · คนกดในแอป = MANUAL · คนยืนยันข้อเสนอ = AI (การ์ด · ประวัติ · เหตุการณ์)", same(got, { rest: [200, "AUTOMATION", "AUTOMATION", "AUTOMATION", uid.owner], app: [200, "MANUAL", "MANUAL", "MANUAL", uid.ed], prop: [200, "AI", "AI", "AI", uid.ed] }), got);
  }

  // ก5 — รายละเอียด
  {
    const DIRTY = `<p>ข้อความ</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">ลิงก์</a><svg/onload=alert(1)>`;
    const CLEAN = `<p>ย่อหน้า <strong>หนา</strong></p><ul><li>ข้อ</li></ul><p><a href="https://example.com" rel="noopener">https://example.com</a></p>`;
    const TEXT = "- ข้อหนึ่ง\n- ข้อสอง\n\n**หนา** 5 < 7 & 8 > 6 ดู https://example.com\nส่งที่ <a@b.co> List<String>";
    const evil = (s: unknown) => /<script|onerror|onload|javascript:|<img|<svg/i.test(String(s));
    const make = async (door: string, description: Any) => { const b = { columnId: M.todo, title: `ก5 ${rand}`, ...(description === undefined ? {} : { description }) }; const r = door === "rest" ? await rest(kEdit, "POST", `/boards/${M.id}/cards`, b) : door === "app" ? await app("ed", "POST", `/boards/${M.id}/cards`, b) : await prop("ed", "cards.create", { id: M.id }, b); return { r, id: r.data?.id as string, d: (await cardRowOf(r.data?.id ?? "x"))?.description as string | null }; };
    const patch = async (door: string, id: string, description: Any) => { const r = door === "rest" ? await rest(kEdit, "PATCH", `/cards/${id}`, { description }) : door === "app" ? await app("ed", "PATCH", `/cards/${id}`, { description }) : await prop("ed", "cards.update", { id }, { description }); return { r, d: (await cardRowOf(id))?.description as string | null }; };
    const bad: Any[] = []; const badText: Any[] = []; let last = "";
    for (const door of ["rest", "app", "prop"]) {
      const a = await make(door, DIRTY); if (a.r.status !== 200 || a.d !== sanitizeDescription(DIRTY) || evil(a.d) || !a.d!.includes("ข้อความ")) bad.push([door, "สร้าง", a.d]);
      const u = await patch(door, a.id, DIRTY); if (u.r.status !== 200 || u.d !== sanitizeDescription(DIRTY) || evil(u.d)) bad.push([door, "แก้", u.d]);
      const c = await make(door, CLEAN); const cu = await patch(door, c.id, c.d); if (c.d !== CLEAN || cu.d !== CLEAN) bad.push([door, "HTML ที่สะอาดต้องไม่เปลี่ยน", c.d, cu.d]);
      const t = await make(door, TEXT); const tu = await patch(door, c.id, TEXT); if (t.d !== renderDescription(TEXT) || tu.d !== renderDescription(TEXT)) badText.push([door, t.d, tu.d]);
      last = t.id;
      const [n, m, e] = [await make(door, null), await make(door, undefined), await patch(door, a.id, null)]; if (n.d !== null || m.d !== null || e.d !== null) bad.push([door, "ว่าง", n.d, m.d, e.d]);
    }
    chk("K2C-A5.1", "HTML อันตรายถูกล้างด้วยตัวเดียวกับเว็บ ทั้งสร้างและแก้ 3 ทาง · HTML ที่สะอาดผ่านไม่เปลี่ยน (ส่งค่าที่อ่านกลับซ้ำได้) · ว่าง/ไม่ส่ง = null", bad.length === 0, bad);
    chk("K2C-A5.2", "ข้อความธรรมดา + markdown ย่อ ได้ค่าเท่าหลังการ์ดของเว็บ (`renderDescription`) ทั้งสร้างและแก้ · `<` ที่ไม่ใช่แท็กไม่หาย", badText.length === 0, badText);
    const [g, bd] = [await rest(kEdit, "GET", `/cards/${last}/detail`), await rest(kEdit, "GET", `/boards/${M.id}`)]; const pl = await make("rest", "โทรหาลูกค้า"); const gp = await rest(kEdit, "GET", `/cards/${pl.id}/detail`);
    chk("K2C-A5.3", "อ่านกลับเป็นข้อความ (`cards.detail`) ได้ถ้อยคำเดิม · ค่าดิบใน `boards.get` ไม่มีของอันตราย", gp.data?.description === "โทรหาลูกค้า" && ["5 < 7 & 8 > 6", "<a@b.co>", "List<String>", "- ข้อหนึ่ง"].every((x) => g.data?.description?.includes(x)) && bd.status === 200 && !evil(bd.text), { g: g.data?.description, gp: gp.data?.description });
    const s = await svc.createCard({ tenantId: T, systemId: SYS, columnId: M.todo, title: "ผ่าน service", description: DIRTY }); const p = await svc.createCard({ tenantId: T, systemId: SYS, columnId: M.todo, title: "ผ่าน service", description: "ข้อความธรรมดา 2 บรรทัด\nบรรทัดสอง" });
    chk("K2C-A5.4", "ผู้เรียก `createCard` ตรง ๆ (ข้อเสนอรุ่นเก่า) ก็เก็บค่าที่ล้างแล้ว · ข้อความธรรมดาไม่เปลี่ยน", s.description === sanitizeDescription(DIRTY) && !evil(s.description) && p.description === "ข้อความธรรมดา 2 บรรทัด\nบรรทัดสอง", { s: s.description, p: p.description });
    // K2c-fix M1 — อ่านแล้วส่งค่าเดิมกลับ: ทุกช่องอ่าน × 3 รอบ (คีย์ · แอป · ข้อเสนอ) ค่าที่เก็บต้องนิ่ง
    const OLD: [string, string | null][] = [
      ["HTML ที่ล้างแล้ว", CLEAN],
      ["ล้างแล้วแต่ไม่มีแท็ก (การ์ดจากอีเมล)", sanitizeDescription("<div>Tom &amp; Jerry 5 &lt; 7</div>")],
      ["ข้อความเก่าไม่มีแท็ก", "ราคา 5 < 7 & 8 > 6\n- ข้อหนึ่ง **หนา** <a@b.co>"],
      ["แถวเก่าที่ยังไม่ล้าง", "<h3>Tom &amp; Jerry 5 &lt; 7</h3><img src=x onerror=1>"],
      ["ว่าง", null],
    ];
    const READ: [string, (id: string) => Promise<Any>][] = [
      ["cards.get", async (id) => (await rest(kEdit, "GET", `/cards/${id}`)).data?.description],
      ["cards.list", async (id) => ((await rest(kEdit, "GET", `/boards/${M.id}/cards`)).data as Any[]).find((c) => c.id === id)?.description],
      ["cards.detail", async (id) => (await rest(kEdit, "GET", `/cards/${id}/detail`)).data?.description],
    ];
    const drift: Any[] = [];
    const rounds = async (n: string, id: string, target: string, stored: string | null, get: (id: string) => Promise<Any>) => {
      const want = stored !== null && /<h3>/.test(stored) ? sanitizeDescription(stored) : stored; // แถวที่ยังมีแท็กไม่ผ่านการล้าง = ล้างครั้งแรกแล้วนิ่ง
      for (const door of ["rest", "app", "prop"]) { const v = await get(id); const w = await patch(door, id, v); const d = (await cardRowOf(target)).description; if (v === undefined || w.r.status !== 200 || d !== want) drift.push([n, door, why(w.r), { อ่านได้: v, เก็บ: d }]); }
    };
    for (const [n, stored] of OLD) for (const [rn, get] of READ) { const c = await M.card(`นิ่ง ${rn}`); await P.kanbanCard.update({ where: { id: c.id }, data: { description: stored } }); await rounds(`${n} · ${rn}`, c.id, c.id, stored, get); }
    {
      const src = await M2.card("ต้นฉบับ"); await P.kanbanCard.update({ where: { id: src.id }, data: { description: "ราคา 5 < 7" } });
      const mir = await mirrorCard({ tenantId: T, systemId: SYS, actorUserId: uid.owner }, { cardId: src.id, toBoardId: M.id, toColumnId: M.todo });
      await rounds("ผ่านการ์ดสะท้อน · cards.get", mir.mirrorId, src.id, "ราคา 5 < 7", READ[0]![1]); await P.kanbanCard.delete({ where: { id: mir.mirrorId } });
    }
    chk("K2C-A5.5", `อ่านแล้วส่งค่าเดิมกลับ 3 รอบ (คีย์ · แอป · ข้อเสนอ) ค่าที่เก็บไม่เปลี่ยน — ${OLD.length} แบบที่เก็บ × ${READ.length} ช่องอ่าน + การ์ดสะท้อน`, drift.length === 0, drift);
    const fresh: Any[] = [];
    for (const [, stored] of OLD) { const c = await M.card("ส่งใหม่"); await P.kanbanCard.update({ where: { id: c.id }, data: { description: stored } }); const t = "ราคาใหม่ 5 < 9 & **หนา**"; const a = await patch("rest", c.id, t); const b = await patch("rest", c.id, ""); if (a.d !== renderDescription(t) || b.d !== "") fresh.push([stored, a.d, b.d]); }
    chk("K2C-A5.6", "ข้อความใหม่ทับค่าเก่าทุกแบบยังได้ผลเท่าเว็บ (`renderDescription`) · ส่งข้อความว่าง = ล้างได้", fresh.length === 0, fresh);
  }

  // ก6 — ผู้รับผิดชอบต้องเป็นคนในร้าน
  {
    const s0 = await snap(); const bad: Any[] = []; const GHOST = `ghost${rand}`;
    const cl = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: M.c1, title: "ชุด", position: "a0" } }); const it = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: cl.id, text: "ข้อ", position: "a0" } });
    const box = async (name: string) => (await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS, ownerUserId: uid[name], title: `กล่อง ก6 ${rand}` } })).id as string;
    const [boxO, boxE] = [await box("owner"), await box("ed")]; const toM = (u: string) => ({ boardId: M.id, columnId: M.todo, assigneeUserIds: [u] });
    const rule = (x: Any) => ({ name: "x", kind: "RULE", event: "kanban.card.created", actions: [{ type: "comment", params: { text: "x" } }], ...x });
    const s1 = await snap();
    const every = (u: string): [string, () => Promise<Res>][] => [
      ["cards.create/คีย์", () => rest(kEdit, "POST", `/boards/${M.id}/cards`, { columnId: M.todo, title: "ก6", assigneeUserId: u })],
      ["cards.create/ข้อเสนอ", () => prop("ed", "cards.create", { id: M.id }, { columnId: M.todo, title: "ก6", assigneeUserId: u })],
      ["cards.create/แอป", () => app("ed", "POST", `/boards/${M.id}/cards`, { columnId: M.todo, title: "ก6", assigneeUserId: u })],
      ["cards.assignees.set/คีย์", () => rest(kEdit, "PUT", `/cards/${M.c1}/assignees`, { userIds: [uid.ed, u] })],
      ["cards.assignees.set/ข้อเสนอ", () => prop("ed", "cards.assignees.set", { id: M.c1 }, { userIds: [uid.ed, u] })],
      ["cards.bulk", () => rest(kEdit, "POST", `/boards/${M.id}/cards/bulk`, { cardIds: [M.c1], addAssigneeUserIds: [u] })],
      ["cards.createFromTemplate", () => rest(kEdit, "POST", `/card-templates/${M.t1}/cards`, { columnId: M.todo, assigneeUserIds: [u] })],
      ["checklist-items.create", () => rest(kEdit, "POST", `/checklists/${cl.id}/items`, { text: "x", assigneeUserId: u })],
      ["checklist-items.update", () => rest(kEdit, "PATCH", `/checklist-items/${it.id}`, { assigneeUserId: u })],
      ["automation.rules.create", () => prop("owner", "automation.rules.create", { id: M.id }, { name: "x", kind: "RULE", event: "kanban.card.created", actions: [{ type: "create_card", params: { boardId: M.id, title: "x", assigneeUserId: u } }] })],
      ["automation.rules.create/assign", () => prop("owner", "automation.rules.create", { id: M.id }, rule({ actions: [{ type: "assign", params: { userId: u } }] }))],
      ["automation.rules.create/เงื่อนไข", () => prop("owner", "automation.rules.create", { id: M.id }, rule({ conditions: [{ field: "assignee", op: "is", value: u }] }))],
      ["automation.rules.update", () => prop("owner", "automation.rules.update", { id: M.rule }, rule({ actions: [{ type: "assign", params: { userId: u } }] }))],
      ["inbox.move/คีย์", () => rest(kEdit, "POST", `/inbox/${boxO}/move`, toM(u))],
      ["inbox.move/ข้อเสนอ", () => prop("ed", "inbox.move", { id: boxE }, toM(u))],
      ["inbox.move/แอป", () => app("ed", "POST", `/inbox/${boxE}/move`, toM(u))],
    ];
    const answers: Record<string, Any[]> = {};
    for (const u of [uid.out!, GHOST, uid.invited!]) for (const [n, fn] of every(u)) { const r = await fn(); (answers[n] ??= []).push(why(r)); if (r.status !== 422 || r.text.includes(SECRET) || r.text.includes("qc.invalid")) bad.push([n, why(r)]); }
    for (const [n, a] of Object.entries(answers)) if (!a.every((x) => same(x, a[0]))) bad.push([n, "คำตอบต่างกัน", a]);
    const s2 = await snap();
    chk("K2C-A6.1", `คนนอกร้าน/ไม่มีจริง/คำเชิญค้าง = 422 คำตอบเดียวกันต่อ op ทุก op ที่รับผู้รับผิดชอบ (${every("x").length} ทาง) · ไม่มีชื่อ/อีเมล · ข้อมูลไม่เปลี่ยน (รวมตัวนับเลขการ์ดและแจ้งเตือน)`, bad.length === 0 && same(s1, s2), { bad, d: diff(s1, s2), s0: diff(s0, s1) });
    const r = await app("ed", "POST", `/boards/${M.id}/cards`, { columnId: M.todo, title: "ก6 ok", assigneeUserId: uid.adm });
    chk("K2C-A6.2", "คนในร้านยังมอบหมายตอนสร้างได้ และได้แจ้งเตือน", r.status === 200 && r.data.assigneeUserId === uid.adm && same(await people(r.data.id), [uid.adm]) && (await P.appNotification.count({ where: { tenantId: T, recipientUserId: uid.adm } })) > 0, why(r));
    // K2c-fix S1 — ปฏิเสธแล้วรายการยังส่งใหม่ได้ · เจ้าของคีย์ที่ออกจากร้านแล้ว (ถูกใส่เป็นผู้รับผิดชอบเอง) ต้องถูกปฏิเสธก่อนเขียนเหมือนกัน
    const st = async (id: string) => (await P.kanbanInboxItem.findUnique({ where: { id } })).status as string;
    const before = [await st(boxO), await st(boxE)]; const again = await app("ed", "POST", `/inbox/${boxE}/move`, toM(uid.adm!)); const moved = again.data?.cardId ?? "x";
    chk("K2C-A6.3", "inbox.move: หลังถูกปฏิเสธรายการยัง OPEN และส่งใหม่ด้วยคนในร้านสำเร็จ", same(before, ["OPEN", "OPEN"]) && again.status === 200 && (await st(boxE)) === "MOVED" && same(await people(moved), [uid.ed, uid.adm].sort()), { before, again: why(again) });
    await mkPerson("gone", "STAFF", ALL); const boxG = (await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS, ownerUserId: who.gone!.id, title: `กล่องคนออก ${rand}` } })).id as string; const kg = await ak.createApiKey({ tenantId: T }, `${TAG} key`, { scopes: expandBundles(["kanban-edit"]), systemId: SYS, createdById: who.gone!.id }); KEY_IDS.push(kg.id);
    await P.membership.deleteMany({ where: { userId: who.gone!.id, tenantId: T } });
    const g0 = await snap(); const g = await rest({ raw: kg.rawKey }, "POST", `/inbox/${boxG}/move`, toM(uid.adm!)); const g1 = await snap();
    chk("K2C-A6.4", "inbox.move: เจ้าของคีย์ออกจากร้านแล้ว + ส่งผู้รับผิดชอบ = ปฏิเสธก่อนเขียน (ไม่มีการ์ดค้าง · รายการยังอยู่)", g.status !== 200 && same(g0, g1), { g: why(g), d: diff(g0, g1) });
  }

  // K2c-fix M3 — ทำให้เกิดป้ายใหม่ = ต้องมีสิทธิ์จัดการป้ายเท่า createLabelAction · ติดป้ายที่มีอยู่แล้ว = สิทธิ์เดิม
  {
    const kCre = await mkKey(["kanban.board.read", "kanban.card.create", "kanban.card.update"]);
    const old = (await P.kanbanLabel.findUnique({ where: { id: M.label } })).name as string; const fresh = `ป้ายแอบ ${rand}`;
    const mk = (labels: string[]) => ({ columnId: M.todo, title: `M3 ${rand}`, labels });
    const names = async () => ((await P.kanbanLabel.findMany({ where: { boardId: M.id } })) as Any[]).map((l) => l.name).sort();
    const s0 = await snap(); const bad: Any[] = [];
    for (const ls of [[fresh], [old, fresh], [` ${fresh} `]]) for (const [n, r] of [["ข้อเสนอ", await prop("edU", "cards.create", { id: M.id }, mk(ls))], ["แอป", await app("edU", "POST", `/boards/${M.id}/cards`, mk(ls))], ["คีย์", await rest(kCre, "POST", `/boards/${M.id}/cards`, mk(ls))]] as const) if (r.status !== 403 || r.code !== "scope_missing") bad.push([n, ls, why(r)]);
    const s1 = await snap();
    chk("K2C-A7.1", "cards.create ที่จะทำให้เกิดป้ายใหม่ โดยคน/คีย์ที่ไม่มี kanban.label.manage = 403 (ข้อเสนอ · แอป · คีย์) · ไม่มีการ์ด/ป้ายเกิด ตัวนับไม่เดิน", bad.length === 0 && same(s0, s1), { bad, d: diff(s0, s1) });
    const n0 = await names(); const ok: Any[] = [];
    for (const [n, r] of [["ข้อเสนอ", await prop("edU", "cards.create", { id: M.id }, mk([old, ` ${old} `]))], ["คีย์", await rest(kCre, "POST", `/boards/${M.id}/cards`, mk([old]))], ["คีย์/ว่าง", await rest(kCre, "POST", `/boards/${M.id}/cards`, mk([]))]] as const) { const ls = await labelsOf(r.data?.id ?? "x"); if (r.status !== 200 || !same(ls, n === "คีย์/ว่าง" ? [] : [M.label])) ok.push([n, why(r), ls]); }
    chk("K2C-A7.2", "ติดป้ายที่มีอยู่แล้วตอนสร้าง = สิทธิ์เดิม (ไม่ต้องมี label.manage) · ไม่มีป้ายเพิ่ม", ok.length === 0 && same(await names(), n0), ok);
    const a = await prop("ed", "cards.create", { id: M.id }, mk([fresh])); const b = await app("ed", "POST", `/boards/${M.id}/cards`, mk([`${fresh} 2`]));
    chk("K2C-A7.3", "ผู้มีสิทธิ์จัดการป้ายยังสร้างป้ายใหม่พร้อมการ์ดได้ (ข้อเสนอ · แอป · คีย์ = A3.4)", a.status === 200 && b.status === 200 && (await labelsOf(a.data.id)).length === 1 && same(await names(), [...n0, fresh, `${fresh} 2`].sort()), [a, b].map(why));
    // ทางอ้อมอื่น: ทุกตัวรับเป็น id ของป้ายที่มีอยู่ (หรือไม่รับเลย) ⇒ ป้ายใหม่เกิดไม่ได้
    const n1 = await names(); await P.kanbanCardTemplate.update({ where: { id: M.t2 }, data: { labelIds: [M.label, `ghost${rand}`] } });
    const via = [await rest(kCre, "PATCH", `/cards/${M.c1}`, { labels: [`${fresh} 3`] }), await rest(kCre, "PUT", `/cards/${M.c1}/labels`, { labelIds: [`${fresh} 3`] }), await rest(kCre, "POST", `/boards/${M.id}/cards/bulk`, { cardIds: [M.c1], addLabelIds: [`${fresh} 3`] }), await rest(kCre, "POST", `/card-templates/${M.t2}/cards`, { columnId: M.todo })];
    chk("K2C-A7.4", "ทางอ้อมอื่น (cards.update · cards.labels.set · cards.bulk · cards.createFromTemplate) สร้างป้ายใหม่ไม่ได้", via.slice(0, 3).every((r) => r.status >= 400 && r.status < 500) && via[3]!.status === 200 && same(await labelsOf(via[3]!.data.id), [M.label]) && same(await names(), n1), via.map(why));
    await P.kanbanCardTemplate.update({ where: { id: M.t2 }, data: { labelIds: [] } });
  }

  // ════════════════════════════ ส่วน ข ════════════════════════════
  await cool();
  const NEW38 = ["automation.buttons.run", "automation.rules.delete", "automation.rules.update", "automation.runs.list", "boards.email.enable", "boards.email.get", "boards.email.rotate", "boards.export.csv", "boards.saveAsTemplate", "boards.timeline", "boards.unwatch", "boards.watch", "calendar", "cards.bulk", "cards.bulkArchive", "cards.createFromTemplate", "columns.unwatch", "columns.watch", "fields.reorder", "inbox.dismiss", "overview", "reports.export.csv", "settings.apiKeys.create", "settings.apiKeys.list", "settings.apiKeys.revoke", "settings.integrations.get", "settings.integrations.set", "settings.notify.get", "settings.notify.set", "templates.cards.delete", "templates.cards.reorder", "templates.cards.update", "undo", "views.reorder", "views.system.create", "views.system.list", "views.update", "watching.list"];
  const open = KANBAN_APP_ACCESS.open as Record<string, Any>;
  chk("K2C-B0.1", "ตารางครบ ไม่มีแถวซ้ำ/ค้าง · op ใหม่ 38 ตัวไม่เหลือใน undecided", appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0 && NEW38.length === 38 && NEW38.every((i) => !KANBAN_APP_ACCESS.undecided.includes(i)), { p: appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS), u: KANBAN_APP_ACCESS.undecided });
  {
    // หลักฐานต้องชี้ "บรรทัดจริง" ไม่ใช่แค่ไฟล์: บรรทัดนั้นมีชื่อฟังก์ชัน
    const bad = NEW38.filter((i) => open[i]).flatMap((i) => { const [, f, l, sym] = /^(\S+):(\d+) (\S+)$/.exec(open[i].web) ?? []; const line = f ? readFileSync(`src/${f}`, "utf8").split("\n")[Number(l) - 1] : undefined; return line?.includes(sym!) ? [] : [`${i} → ${open[i].web}`]; });
    chk("K2C-B0.2", "หลักฐานฝั่งเว็บของ op ใหม่ที่เปิด ชี้ตรงบรรทัดที่มีฟังก์ชันนั้น", bad.length === 0 && NEW38.some((i) => open[i]), bad);
  }

  chk("K2C-B0.3", "หลักฐานของ settings.integrations.get ชี้ที่ที่หน้าเว็บอ่านค่านี้จริง (ไม่ใช่ action ที่ไม่มีหน้าจอไหนเรียก)", /kanban\/settings\/page\.tsx:\d+ getIntegrations$/.test(open["settings.integrations.get"]?.web ?? ""), open["settings.integrations.get"]?.web, "MINOR");

  const D = { confirm: true, reason: `ทดสอบ K2c ${rand}` };
  const inbox = async (name: string) => (await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS, ownerUserId: uid[name], title: `กล่อง ${rand}` } })).id as string;
  const inVw = await inbox("vw"); const inAdm = await inbox("adm");
  const inOut = (await P.kanbanInboxItem.create({ data: { tenantId: TB, systemId: SYSB, ownerUserId: uid.out, title: SECRET } })).id as string;
  await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, targetType: "CARD", targetId: M.c2, userId: uid.vw } });
  await P.kanbanCardAssignee.deleteMany({ where: { cardId: M.c2 } });
  await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS, targetType: "CARD", targetId: X.c1, userId: uid.vw } });
  const privView = await P.kanbanBoardView.create({ data: { tenantId: T, systemId: SYS, boardId: null, name: `${SECRET} ของ adm`, scope: "PRIVATE", ownerUserId: uid.adm, config: { view: "table" } } });
  const noLeak = (r: Res) => !r.text.includes(SECRET) && ![X.id, X.c1, Z.id, Z.c1].some((x) => r.text.includes(x));
  const order = async (table: string, ids: string[]) => ((await P[table].findMany({ where: { id: { in: ids } }, orderBy: { sortOrder: "asc" } })) as Any[]).map((r) => r.id);
  const watchers = (targetId: string) => P.kanbanWatcher.count({ where: { targetId, userId: uid.vw } });

  /**
   * ตารางข้อสอบต่อ op: `ok` = สิทธิ์ต่ำสุดที่ปุ่มเว็บให้ทำ · `no` = คนที่ปุ่มเว็บไม่ให้ทำ (403)
   *   `at(b)` = คำขอที่ชี้ของบนบอร์ด b ⇒ ยิงด้วยบอร์ดลับ/ร้านอื่น/ไม่มีจริง ต้องได้ 404 เดียวกัน (โดย `hid` — ปริยาย adm)
   */
  type Row = { id: string; m: string; at: (b: B) => [string, unknown?]; ok: string; no: string[]; hidden?: false; did: (r: Res) => unknown };
  const KEYLESS = ["bare", "admR"];
  const ROWS: Row[] = [
    { id: "boards.export.csv", m: "GET", at: (b) => [`/boards/${b.id}/export`], ok: "vw", no: ["bare"], did: (r) => /งานหนึ่ง หลัก/.test(r.data?.csv) && noLeak(r) },
    { id: "boards.timeline", m: "GET", at: (b) => [`/boards/${b.id}/timeline`], ok: "vw", no: ["bare"], did: (r) => Array.isArray(r.data?.rows) && noLeak(r) },
    { id: "calendar", m: "GET", at: () => [`/calendar?month=${new Date(due.getTime() + 7 * 3_600_000).toISOString().slice(0, 7)}`], ok: "vw", no: ["bare"], hidden: false, did: (r) => r.text.includes(M.c1) && noLeak(r) },
    { id: "overview", m: "GET", at: () => ["/overview?pageSize=200"], ok: "vw", no: ["bare"], hidden: false, did: (r) => r.text.includes(M.c1) && noLeak(r) },
    { id: "watching.list", m: "GET", at: () => ["/watching"], ok: "vw", no: ["bare"], hidden: false, did: (r) => r.text.includes(M.c2) && noLeak(r) },
    { id: "views.system.list", m: "GET", at: () => ["/views"], ok: "vw", no: ["bare"], hidden: false, did: (r) => Array.isArray(r.data) && !r.text.includes(privView.id) && noLeak(r) },
    { id: "views.system.create", m: "POST", at: () => ["/views", { name: `ส่วนตัว ${rand}`, config: { view: "table", sort: "due" } }], ok: "vw", no: ["bare"], hidden: false, did: async (r) => (await P.kanbanBoardView.findUnique({ where: { id: r.data.id } }))?.ownerUserId === uid.vw },
    { id: "boards.watch", m: "PUT", at: (b) => [`/boards/${b.id}/watch`, {}], ok: "vw", no: ["bare"], did: async () => (await watchers(M.id)) === 1 },
    { id: "boards.unwatch", m: "DELETE", at: (b) => [`/boards/${b.id}/watch`, {}], ok: "vw", no: ["bare"], did: async () => (await watchers(M.id)) === 0 },
    { id: "columns.watch", m: "PUT", at: (b) => [`/columns/${b.todo}/watch`, {}], ok: "vw", no: ["bare"], did: async () => (await watchers(M.todo)) === 1 },
    { id: "columns.unwatch", m: "DELETE", at: (b) => [`/columns/${b.todo}/watch`, {}], ok: "vw", no: ["bare"], did: async () => (await watchers(M.todo)) === 0 },
    { id: "automation.buttons.run", m: "POST", at: (b) => [`/automation/buttons/${b.btn}/run`, { cardId: b.c1 }], ok: "ed", no: [...KEYLESS, "vw"], did: async () => (await P.kanbanComment.count({ where: { cardId: M.c1, authorUserId: uid.ed } })) === 1 },
    { id: "automation.rules.update", m: "PATCH", at: (b) => [`/automation/rules/${b.rule}`, { name: `ใหม่ ${rand}` }], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: async () => (await P.automationRule.findUnique({ where: { id: M.rule } })).name === `ใหม่ ${rand}` },
    { id: "automation.runs.list", m: "GET", at: (b) => [`/boards/${b.id}/automation/runs`], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: (r) => r.data?.items?.length > 0 && noLeak(r) },
    { id: "automation.rules.delete", m: "DELETE", at: (b) => [`/automation/rules/${b.rule}`, D], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: async () => (await P.automationRule.findUnique({ where: { id: M.rule } })) === null },
    { id: "boards.email.enable", m: "POST", at: (b) => [`/boards/${b.id}/email`, {}], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: async (r) => !!r.data.key && (await P.kanbanBoard.findUnique({ where: { id: M.id } })).emailKey === r.data.key },
    { id: "boards.email.get", m: "GET", at: (b) => [`/boards/${b.id}/email`], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: async (r) => (await P.kanbanBoard.findUnique({ where: { id: M.id } })).emailKey === r.data.key },
    { id: "boards.email.rotate", m: "POST", at: (b) => [`/boards/${b.id}/email/rotate`, D], ok: "adm", no: [...KEYLESS, "vw", "ed", "mgr"], did: async (r) => (await P.kanbanBoard.findUnique({ where: { id: M.id } })).emailKey === r.data.key },
    { id: "boards.saveAsTemplate", m: "POST", at: (b) => [`/boards/${b.id}/save-as-template`, { name: `แม่แบบบอร์ด ${rand}` }], ok: "admR", no: ["bare", "vw", "ed"], did: async (r) => (await P.kanbanBoardTemplate.findUnique({ where: { id: r.data.id } }))?.tenantId === T },
    { id: "cards.bulk", m: "POST", at: (b) => [`/boards/${b.id}/cards/bulk`, { cardIds: [b.c1, b.c2], toColumnId: b.doing, dueAt: "2027-01-02T03:00:00.000Z" }], ok: "ed", no: [...KEYLESS, "vw"], did: async (r) => r.data.updated === 2 && (await cardRowOf(M.c1)).columnId === M.doing && (await cardRowOf(M.c2)).dueAt.toISOString() === "2027-01-02T03:00:00.000Z" },
    { id: "cards.createFromTemplate", m: "POST", at: (b) => [`/card-templates/${b.t1}/cards`, { columnId: b.todo }], ok: "ed", no: [...KEYLESS, "vw"], did: async (r) => (await cardRowOf(r.data.id)).boardId === M.id },
    { id: "fields.reorder", m: "PUT", at: (b) => [`/boards/${b.id}/fields/order`, { fieldIds: [b.f2, b.f1] }], ok: "admR", no: ["bare", "vw", "ed"], did: async () => same(await order("kanbanCustomField", [M.f1, M.f2]), [M.f2, M.f1]) },
    { id: "templates.cards.update", m: "PATCH", at: (b) => [`/card-templates/${b.t1}`, { name: `ชื่อใหม่ ${rand}` }], ok: "admR", no: ["bare", "vw", "ed"], did: async () => (await P.kanbanCardTemplate.findUnique({ where: { id: M.t1 } })).name === `ชื่อใหม่ ${rand}` },
    { id: "templates.cards.reorder", m: "PUT", at: (b) => [`/boards/${b.id}/card-templates/order`, { templateIds: [b.t2, b.t1] }], ok: "admR", no: ["bare", "vw", "ed"], did: async () => same(await order("kanbanCardTemplate", [M.t1, M.t2]), [M.t2, M.t1]) },
    { id: "templates.cards.delete", m: "DELETE", at: (b) => [`/card-templates/${b.t2}`, {}], ok: "admR", no: ["bare", "vw", "ed"], did: async () => (await P.kanbanCardTemplate.findUnique({ where: { id: M.t2 } })) === null },
    { id: "views.update", m: "PATCH", at: (b) => [`/views/${b.v1}`, { name: `มุมใหม่ ${rand}` }], ok: "admR", no: ["bare", "vw", "ed"], did: async () => (await P.kanbanBoardView.findUnique({ where: { id: M.v1 } })).name === `มุมใหม่ ${rand}` },
    { id: "views.reorder", m: "PUT", at: (b) => [`/boards/${b.id}/views/order`, { viewIds: [b.v2, b.v1] }], ok: "admR", no: ["bare", "vw", "ed"], did: async () => same(await order("kanbanBoardView", [M.v1, M.v2]), [M.v2, M.v1]) },
    { id: "reports.export.csv", m: "GET", at: (b) => [`/reports/export?kind=overdue&boardId=${b.id}`], ok: "adm", no: [...KEYLESS, "mgr"], did: (r) => typeof r.data?.csv === "string" && noLeak(r) },
    { id: "settings.notify.set", m: "PATCH", at: () => ["/settings/notifications", { emailMode: "OFF" }], ok: "vw", no: ["bare"], hidden: false, did: async () => (await P.user.findUnique({ where: { id: uid.vw } })).prefs?.kanbanEmailMode === "OFF" && (await P.user.findUnique({ where: { id: uid.adm } })).prefs?.kanbanEmailMode === undefined },
    { id: "settings.notify.get", m: "GET", at: () => ["/settings/notifications"], ok: "vw", no: ["bare"], hidden: false, did: (r) => r.data?.emailMode === "OFF" },
    { id: "settings.integrations.set", m: "PATCH", at: (b) => ["/settings/integrations", { cardOnLeave: { enabled: true, boardId: b.id } }], ok: "adm", no: [...KEYLESS, "mgr", "ed", "vw"], did: async () => (await P.appSystem.findUnique({ where: { id: SYS } })).settings?.integrations?.cardOnLeave?.boardId === M.id },
    { id: "settings.integrations.get", m: "GET", at: () => ["/settings/integrations"], ok: "vw", no: ["bare"], hidden: false, did: (r) => r.data?.integrations?.cardOnLeave?.boardId === M.id && noLeak(r) },
    { id: "settings.apiKeys.list", m: "GET", at: () => ["/settings/api-keys"], ok: "km", no: KEYLESS, hidden: false, did: (r) => r.data?.some((k: Any) => k.id === kDead.id) && !r.data.some((k: Any) => k.id === kFar.id) && !r.text.includes("keyHash") && !r.text.includes(kDead.raw) },
    { id: "settings.apiKeys.create", m: "POST", at: () => ["/settings/api-keys", { name: `คีย์จากแอป ${rand}`, bundle: "kanban-read" }], ok: "km", no: [...KEYLESS, "adm"], hidden: false, did: async (r) => { const k = await P.apiKey.findUnique({ where: { id: r.data.id } }); return k?.systemId === SYS && k.createdById === uid.km && (await rest({ raw: r.data.rawKey }, "GET", "/boards")).status === 200; } },
    { id: "settings.apiKeys.revoke", m: "DELETE", at: () => [`/settings/api-keys/${kDead.id}`, D], ok: "km", no: [...KEYLESS, "adm"], hidden: false, did: async () => !!(await P.apiKey.findUnique({ where: { id: kDead.id } })).revokedAt && (await rest(kDead, "GET", "/boards")).status === 401 },
    { id: "cards.bulkArchive", m: "POST", at: (b) => [`/boards/${b.id}/cards/bulk-archive`, { ...D, cardIds: [b.c2] }], ok: "ed", no: [...KEYLESS, "vw"], did: async (r) => r.data.updated === 1 && (await cardRowOf(M.c2)).status === "ARCHIVED" },
  ];
  const rowIds = new Set([...ROWS.map((r) => r.id), "undo", "inbox.dismiss"]);
  chk("K2C-B0.3", "ข้อสอบครอบ op ใหม่ทุกตัว", NEW38.every((i) => rowIds.has(i)) && rowIds.size === 38, NEW38.filter((i) => !rowIds.has(i)));

  for (const row of ROWS) {
    if (!open[row.id]) { const r = await app("owner", row.m, row.at(M)[0], row.m === "GET" ? undefined : (row.at(M)[1] ?? {})); chk(`K2C-B.${row.id}`, "ปิดที่ประตูแอป = 404", KANBAN_APP_ACCESS.closed[row.id] && r.status === 404, why(r)); continue; }
    const fire = (name: string, b: B) => app(name, row.m, row.at(b)[0], row.m === "GET" ? undefined : row.at(b)[1]);
    const s0 = await snap(); const bad: Any[] = [];
    for (const n of row.no) { const r = await fire(n, M); if (r.status !== 403 || r.data !== undefined) bad.push([n, why(r)]); }
    if (row.hidden !== false) { const [h, z, g] = [await fire("adm", X), await fire("adm", Z), await fire("adm", N)]; if (h.status !== 404 || !same(why(h), why(g)) || !same(why(z), why(g)) || !noLeak(h) || !noLeak(z)) bad.push(["ลับ/ร้านอื่น/ไม่มีจริง", why(h), why(z), why(g)]); }
    const s1 = await snap();
    const r = await fire(row.ok, M); let did: unknown = false; try { did = r.status === 200 && (await row.did(r)); } catch (e) { did = false; bad.push(String(e).slice(0, 200)); }
    chk(`K2C-B.${row.id}`, `${row.ok} ทำได้และผลตรง · ${row.no.join("/")} = 403${row.hidden === false ? "" : " · บอร์ดลับ = ร้านอื่น = ไม่มีจริง (404)"} · ที่ปฏิเสธไม่เปลี่ยนข้อมูล`, bad.length === 0 && same(s0, s1) && did, { bad, d: diff(s0, s1), ok: why(r), t: did ? "" : cut(r.text, 300) });
  }

  // op ที่ต้องมีลำดับเหตุการณ์
  if (open["undo"]) {
    const c = await M.card("เลิกทำ"); const a = await app("ed", "DELETE", `/cards/${c.id}`, D); const tokA = a.data?.undoToken as string; const s0 = await snap();
    const [b, o, z, f] = [await app("bare", "POST", "/undo", { token: tokA }), await app("adm", "POST", "/undo", { token: tokA }), await app("owner", "POST", "/undo", { token: tokA }), await app("ed", "POST", "/undo", { token: `x${rand}` })]; const s1 = await snap();
    const ok = await app("ed", "POST", "/undo", { token: tokA }); const again = await app("ed", "POST", "/undo", { token: tokA });
    chk("K2C-B.undo", "เจ้าของ token เลิกทำได้ครั้งเดียว · คนอื่น (รวมเจ้าของร้าน) = token ปลอม (409 เดียวกัน) · ไม่มีสิทธิ์โมดูล = 403 · ที่ปฏิเสธไม่เปลี่ยนข้อมูล", !!tokA && b.status === 403 && o.status === 409 && same(why(o), why(f)) && same(why(z), why(f)) && same(s0, s1) && ok.status === 200 && (await cardRowOf(c.id)).status === "ACTIVE" && again.status === 409, { a: why(a), b: why(b), o: why(o), z: why(z), f: why(f), ok: why(ok), again: why(again), d: diff(s0, s1) });
  } else chk("K2C-B.undo", "เปิดที่ประตูแอป", false, "ยังไม่เปิด");
  if (open["inbox.dismiss"]) {
    const go = (n: string, id: string) => app(n, "POST", `/inbox/${id}/dismiss`, {}); const s0 = await snap();
    const [b, o, z, g, ow] = [await go("bare", inVw), await go("vw", inAdm), await go("vw", inOut), await go("vw", `x${rand}`), await go("owner", inVw)]; const s1 = await snap(); const ok = await go("vw", inVw);
    chk("K2C-B.inbox.dismiss", "ปิดรายการของตัวเองได้ · ของคนอื่น (แม้เจ้าของร้านเป็นคนกด) = ร้านอื่น = ไม่มีจริง (404) · ไม่มีสิทธิ์โมดูล = 403 · ที่ปฏิเสธไม่เปลี่ยนข้อมูล", b.status === 403 && [o, z, g, ow].every((r) => r.status === 404 && same(why(r), why(g))) && same(s0, s1) && ok.status === 200 && (await P.kanbanInboxItem.findUnique({ where: { id: inVw } })).status === "DISMISSED", { r: [b, o, z, g, ow, ok].map(why), d: diff(s0, s1) });
  } else chk("K2C-B.inbox.dismiss", "เปิดที่ประตูแอป", false, "ยังไม่เปิด");

  // กรณีเฉพาะ
  if (NEW38.every((i) => open[i] || KANBAN_APP_ACCESS.closed[i])) {
    const s0 = await snap();
    const r1 = await app("adm", "POST", "/views", { name: "ทั้งทีม", scope: "BOARD", config: { view: "table" } }); const r2 = await app("km", "DELETE", `/settings/api-keys/${kFar.id}`, D); const r3 = await app("km", "DELETE", `/settings/api-keys/x${rand}`, D); const r4 = await app("ed", "POST", `/boards/${M.id}/cards/bulk`, { cardIds: [M.c1, X.c1], dueAt: null }); const r5 = await app("adm", "POST", `/boards/${M.id}/email/rotate`, { reason: "ไม่ยืนยันมา" }); const r6 = await app("adm", "POST", `/boards/${M.id}/cards/bulk-archive`, { cardIds: [M.c1] });
    chk("K2C-B1.1", "มุมมองทั้งทีมโดยไม่ใช่เจ้าของร้าน = 403 · เพิกถอนคีย์ร้านอื่น = ไม่มีจริง (404) · bulk ปนการ์ดบอร์ดลับ = 404 ทั้งคำสั่ง · งานอันตรายไม่ยืนยัน = 409 · ข้อมูลไม่เปลี่ยน", r1.status === 403 && r2.status === 404 && same(why(r2), why(r3)) && r4.status === 404 && r5.status === 409 && r6.status === 409 && same(await snap(), s0), [r1, r2, r3, r4, r5, r6].map(why));
    // ค่าที่เห็นครั้งเดียว
    const idemK = `${TAG}-secret-key`; const idemE = `${TAG}-secret-mail`; const nk = { name: `คีย์ครั้งเดียว ${rand}`, bundle: "kanban-read" };
    const k1 = await app("km", "POST", "/settings/api-keys", nk, idemK); const n1 = await P.apiKey.count({ where: { tenantId: T } }); const k2 = await app("km", "POST", "/settings/api-keys", nk, idemK); const e1 = await app("adm", "POST", `/boards/${M.id}/email/rotate`, D, idemE); const e2 = await app("adm", "POST", `/boards/${M.id}/email/rotate`, D, idemE);
    const raws = [k1.data?.rawKey, e1.data?.key].filter(Boolean) as string[];
    const stores = { idem: await P.apiIdempotency.findMany({ where: { tenantId: T } }), audit: await P.auditLog.findMany({ where: { tenantId: T } }), acts: await P.kanbanActivity.findMany({ where: { tenantId: T } }), outbox: await P.outboxEvent.findMany({ where: { tenantId: T } }), notif: await P.appNotification.findMany({ where: { tenantId: T } }), key: await P.apiKey.findMany({ where: { tenantId: T } }) };
    const leaks = Object.entries(stores).filter(([, rows]) => raws.some((x) => JSON.stringify(rows, (_k, v) => (typeof v === "bigint" ? String(v) : v)).includes(x))).map(([n]) => n);
    chk("K2C-B1.2", "คีย์ดิบ/ที่อยู่ลับคืนครั้งเดียว: ตอบซ้ำด้วยรหัสกันซ้ำเดิมได้ null ไม่เกิดคีย์ใหม่ · ไม่อยู่ในตารางกันซ้ำ · บันทึกตรวจสอบ · ประวัติ · เหตุการณ์ · แจ้งเตือน · แถวคีย์", raws.length === 2 && k2.status === 200 && k2.data.rawKey === null && k2.data.id === k1.data.id && (await P.apiKey.count({ where: { tenantId: T } })) === n1 && e2.data?.key === null && e2.data?.address === null && stores.idem.some((r: Any) => r.idemKey === idemK) && stores.audit.length > 0 && leaks.length === 0, { leaks, k1: why(k1), k2: why(k2), e2: why(e2) });
    const au = (await P.auditLog.findMany({ where: { tenantId: T, action: { startsWith: "kanban.api.settings.apiKeys" } } })) as Any[];
    chk("K2C-B1.3", "บันทึกตรวจสอบของคีย์: ชื่อ op เดิม · ผู้ทำ = คนที่ล็อกอิน · ช่องทาง app", au.length >= 3 && au.every((a) => a.actorId === uid.km && a.actorType === "USER" && a.after?.via === "app"), au.map((a) => [a.action, a.actorId === uid.km, a.after?.via]));
    const csv = await app("vw", "GET", `/boards/${M.id}/export`, undefined, undefined, { accept: "text/csv" });
    chk("K2C-B1.4", "CSV ทางแอป: ขอเป็นไฟล์ได้ (text/csv) เนื้อหาเดียวกับ JSON", csv.status === 200 && /text\/csv/.test(csv.headers?.get("content-type") ?? "") && csv.text.includes("งานหนึ่ง หลัก") && noLeak(csv), cut(csv.text, 200));
    const kk = [await rest(kEdit, "GET", "/settings/api-keys"), await rest(kEdit, "GET", "/settings/notifications")];
    chk("K2C-B1.5", "คีย์ API ที่ REST ยังทำงานของคนไม่ได้ (403)", kk.every((r) => r.status === 403), kk.map(why));
  } else chk("K2C-B1", "กรณีเฉพาะ (รอตารางตัดสินครบ)", false, "ยังไม่ตัดสิน");
  {
    // ทะเบียนบอร์ดงานไม่มี op ที่ปิดเหลือแล้ว (K3k) ⇒ ปิด op จริงในสำเนาของตาราง แล้วยิงผ่านประตูตัวจริง (`dispatchApp`) — ไม่มีอะไรให้ลอง = แดง
    const { dispatchApp } = (await import("@/lib/api/app-gateway" as string)) as Any; const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any; const real = await loadAppModule("kanban");
    const via = async (access: Any, method: string, path: string, body?: unknown) => { const h: Record<string, string> = { authorization: `Bearer ${who.owner!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }; if (method !== "GET") { h["idempotency-key"] = `${TAG}-shut-${randomBytes(6).toString("hex")}`; h["content-type"] = "application/json"; } const r: Response = await dispatchApp(async () => ({ ...real, access }), method, new Request(`http://x/api/mobile/v1/kanban${path}`, { method, headers: h, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }), path.split("/").filter(Boolean)); const b = await r.json().catch(() => null); return { status: r.status, code: b?.error?.code, msg: b?.error?.message_th }; };
    const TRY: [string, string, string, unknown?][] = [["boards.list", "GET", "/boards"], ["boards.get", "GET", `/boards/${M.id}`], ["columns.create", "POST", `/boards/${M.id}/columns`, { name: `ปิด ${rand}` }]];
    const shut = KANBAN_OPS.filter((o) => !open[o.id]).map((o) => [o.id, o.method, o.path.replace(/\{[^}]+\}/g, M.id), o.method === "GET" ? undefined : { ...D }] as [string, string, string, unknown?]);
    const without = (id: string, as: "closed" | "undecided") => { const { [id]: _gone, ...rest } = open; void _gone; return as === "closed" ? { open: rest, closed: { ...KANBAN_APP_ACCESS.closed, [id]: "ปิดจำลองของข้อสอบ" }, undecided: KANBAN_APP_ACCESS.undecided } : { open: rest, closed: KANBAN_APP_ACCESS.closed, undecided: [...KANBAN_APP_ACCESS.undecided, id] }; };
    const bad: Any[] = []; let tried = 0; const s0 = await snap();
    for (const [id, m, path, body] of [...TRY, ...shut]) for (const as of ["closed", "undecided"] as const) { const none = await via(KANBAN_APP_ACCESS, m, `/zz-${rand}`, body); const r = await via(without(id, as), m, path, body); tried++; if (r.status !== 404 || !same(r, none)) bad.push([id, as, r, none]); }
    const both = await via({ ...KANBAN_APP_ACCESS, closed: { "boards.list": "ขัดกัน" } }, "GET", "/boards"); const s1 = await snap(); const live: Any[] = []; for (const [id, m, path, body] of TRY) live.push([id, await via(KANBAN_APP_ACCESS, m, path, body)]);
    chk("K2C-B2", `op ที่ปิด/ยังไม่ตัดสิน = 404 เหมือน path ที่ไม่มีจริง แม้เป็นเจ้าของร้าน · ปิดชนะเมื่อขัดกัน · ข้อมูลไม่เปลี่ยน (ลองจริง ${tried} ครั้ง) · คำขอเดียวกันบนตารางจริง = ทำได้`, tried >= 6 && shut.length === Object.keys(KANBAN_APP_ACCESS.closed).length + KANBAN_APP_ACCESS.undecided.length && bad.length === 0 && both.status === 404 && same(s1, s0) && live.every(([, r]) => r.status >= 200 && r.status < 300), [bad, both, live, same(s1, s0)]);
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k2c")).slice(0, 3).join(" ")}` : String(e));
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
    chk("K2C-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K2c =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
