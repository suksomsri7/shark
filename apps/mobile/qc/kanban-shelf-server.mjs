// ประตูแอปของบอร์ดงาน "ตัวจริง" บนฐานในหน่วยความจำ (K7e) — ใช้ทั้งข้อสอบ (kanban-k7e-logic.mjs) และตัวถ่ายภาพ ⇒ คำตอบจำลองไม่ใช่รูปที่เดาเอง
//   ของจริงทั้งหมด: ทะเบียนคำสั่ง (ทุก handler) · การจับคู่เส้นทาง · ตารางของประตูแอป (app-access) · สิทธิ์ (rbac + บทบาทในบอร์ด) · ตรวจ input · confirm/reason · กันกดซ้ำ (idempotency) · บริการของโมดูล · mapError
//   ของแทน: prisma (ใส่ผ่าน globalThis.prisma ที่ core/db.ts รับอยู่แล้ว) · ด่านล็อกอิน/เพดานอัตรา/ระบบ (คน = globalThis.__who)
//   รันได้ทั้งรุ่น production (worktree นี้) และรุ่นถัดไป: SERVER_ROOT + TSX_TSCONFIG_PATH ชี้รุ่นเดียวกัน
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** ตารางในหน่วยความจำ + นับการเขียน */
export function memoryDb(seed) {
  const T = structuredClone(seed);
  let n = 0;
  const OPS = { in: (x, v) => v.includes(x), notIn: (x, v) => !v.includes(x), not: (x, v) => x !== v, gte: (x, v) => x != null && x >= v, lte: (x, v) => x != null && x <= v, lt: (x, v) => x != null && x < v, gt: (x, v) => x != null && x > v, startsWith: (x, v) => String(x ?? "").startsWith(v), contains: (x, v) => String(x ?? "").includes(v), mode: () => true, equals: (x, v) => x === v };
  const same = (a, b) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : (a ?? null) === (b ?? null));
  // ความสัมพันธ์ที่ทางของใบนี้ใช้ · ไม่รู้จัก = โยน (ไม่ตอบเงียบ ๆ ให้ข้อสอบเขียวผิด)
  const REL = { "kanbanBoard.members": ["kanbanBoardMember", "boardId"], "kanbanBoard.stars": ["kanbanBoardStar", "boardId"], "kanbanBoard.columns": ["kanbanColumn", "boardId"], "kanbanBoard.cards": ["kanbanCard", "boardId"], "kanbanColumn.cards": ["kanbanCard", "columnId"], "kanbanLabel.cards": ["kanbanCardLabel", "labelId"], "kanbanCard.assignees": ["kanbanCardAssignee", "cardId"], "kanbanCard.cardLabels": ["kanbanCardLabel", "cardId"], "kanbanChecklist.items": ["kanbanChecklistItem", "checklistId"] };
  // ความสัมพันธ์ไปหาแม่ (K7f: ความเห็น/ไฟล์ → การ์ด)
  const UP = { "kanbanComment.card": ["kanbanCard", "cardId"], "kanbanAttachment.card": ["kanbanCard", "cardId"], "kanbanCard.board": ["kanbanBoard", "boardId"], "kanbanCard.column": ["kanbanColumn", "columnId"], "kanbanColumn.board": ["kanbanBoard", "boardId"], "kanbanCardLabel.label": ["kanbanLabel", "labelId"], "kanbanCustomFieldValue.field": ["kanbanCustomField", "fieldId"] };
  // คีย์ร่วม (K7g): `where: { cardId_fieldId: { cardId, fieldId } }`
  const PAIR = ["cardId_fieldId", "tenantId_idempotencyKey"];
  const kids = (table, row, rel, q = {}) => { const r = REL[`${table}.${rel}`]; if (!r) throw new Error(`ฐานจำลองไม่รู้จัก ${table}.${rel}`); return find(r[0], { ...q, where: { AND: [{ [r[1]]: row.id }, q.where ?? {}] } }); };
  const fits = (table, row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true;
    if (k === "AND") return [v].flat().every((w) => fits(table, row, w));
    if (k === "OR") return v.some((w) => fits(table, row, w));
    if (PAIR.includes(k)) return fits(table, row, v);
    if (v && typeof v === "object" && Array.isArray(v.path)) return same(v.path.reduce((x, y) => x?.[y], row[k]), v.equals); // ช่องใน Json (K7h: ประวัติของแม่แบบ)
    if (k === "NOT") return ![v].flat().some((w) => fits(table, row, w));
    if (REL[`${table}.${k}`]) { const l = kids(table, row, k); return v.some ? l.some((x) => fits(REL[`${table}.${k}`][0], x, v.some)) : v.none ? !l.some((x) => fits(REL[`${table}.${k}`][0], x, v.none)) : true; }
    if (UP[`${table}.${k}`]) { const [t, key] = UP[`${table}.${k}`]; const p = (T[t] ?? []).find((x) => x.id === row[key]); return !!p && fits(t, p, v); }
    if (v && typeof v === "object" && !(v instanceof Date)) return Object.entries(v).every(([o, y]) => { if (!OPS[o]) throw new Error(`ฐานจำลองไม่รู้จัก ${k}.${o}`); return y instanceof Date || row[k] instanceof Date ? OPS[o](row[k]?.getTime?.() ?? row[k], y?.getTime?.() ?? y) : OPS[o](row[k] ?? null, y); });
    return same(row[k], v);
  });
  const shape = (table, row, { select, include } = {}) => {
    const out = select ? {} : structuredClone(row);
    for (const [k, v] of Object.entries(select ?? include ?? {})) {
      if (!v) continue;
      if (k === "_count") out._count = Object.fromEntries(Object.entries(v.select).map(([r, q]) => [r, kids(table, row, r, q === true ? {} : q).length]));
      else if (UP[`${table}.${k}`]) { const [t, key] = UP[`${table}.${k}`]; const p = (T[t] ?? []).find((x) => x.id === row[key]); out[k] = p ? shape(t, p, v === true ? {} : v) : null; }
      else if (REL[`${table}.${k}`]) out[k] = kids(table, row, k, v === true ? {} : v);
      else out[k] = structuredClone(row[k]) ?? null;
    }
    return out;
  };
  const by = (o) => (a, b) => { for (const x of [o ?? []].flat()) { const [k, d] = Object.entries(x)[0]; const dir = typeof d === "object" ? d.sort : d; const [p, q] = [a[k], b[k]].map((y) => (k === "scope" ? ["PRIVATE", "BOARD"].indexOf(y) : (y?.getTime?.() ?? y))); /* enum เรียงตามลำดับประกาศใน schema */ if (p === q) continue; if (p == null) return 1; if (q == null) return -1; return (p < q ? -1 : 1) * (dir === "desc" ? -1 : 1); } return 0; };
  const find = (table, q = {}) => (T[table] ?? []).filter((r) => fits(table, r, q.where)).sort(by(q.orderBy)).slice(0, q.take ?? Infinity).map((r) => shape(table, r, q));
  // ค่าเริ่มต้นของ schema ที่บริการไม่ได้ส่งเอง (K7h)
  const BORN = { kanbanBoardView: () => ({ sortOrder: 0, updatedAt: new Date() }), kanbanCard: () => ({ status: "ACTIVE", mirrorOfId: null, completedAt: null, startAt: null, archivedAt: null, assigneeUserId: null, labels: [], recurrenceRule: null, recurrenceParentId: null, reminderSentAt: null, updatedAt: new Date() }) };
  const table = (name) => ({
    findMany: async (q) => find(name, q),
    findFirst: async (q) => find(name, q)[0] ?? null,
    findUnique: async (q) => find(name, q)[0] ?? null,
    count: async (q) => find(name, { where: q?.where }).length,
    groupBy: async ({ by: keys, where }) => { const g = new Map(); for (const r of find(name, { where })) { const k = JSON.stringify(keys.map((x) => r[x])); g.set(k, { ...Object.fromEntries(keys.map((x) => [x, r[x]])), _count: { _all: (g.get(k)?._count._all ?? 0) + 1 } }); } return [...g.values()]; },
    create: async (q) => { if (name === "apiIdempotency" && T.apiIdempotency?.some((r) => r.keyId === q.data.keyId && r.idemKey === q.data.idemKey)) throw Object.assign(new Error("unique"), { code: "P2002" }); const row = { id: `m${++n}`, createdAt: new Date(), status: null, ...BORN[name]?.(), ...structuredClone(q.data) }; (T[name] ??= []).push(row); return shape(name, row, q); },
    createMany: async ({ data }) => { for (const d of [data].flat()) (T[name] ??= []).push({ id: `m${++n}`, createdAt: new Date(), ...structuredClone(d) }); return { count: [data].flat().length }; },
    update: async (q) => { const r = (T[name] ?? []).find((x) => fits(name, x, q.where)); if (!r) throw Object.assign(new Error("ไม่พบแถว"), { code: "P2025" }); Object.assign(r, structuredClone(q.data)); return shape(name, r, q); },
    // K7g: ช่องข้อมูลเพิ่มเติม · ลบนิยามช่อง = ค่าของทุกการ์ดหายตาม (FK onDelete: Cascade ใน prisma/schema/kanban.prisma)
    findUniqueOrThrow: async (q) => { const r = find(name, q)[0]; if (!r) throw Object.assign(new Error("ไม่พบแถว"), { code: "P2025" }); return r; },
    delete: async ({ where }) => { const r = (T[name] ?? []).find((x) => fits(name, x, where)); if (!r) throw Object.assign(new Error("ไม่พบแถว"), { code: "P2025" }); T[name] = T[name].filter((x) => x !== r); if (name === "kanbanCustomField") T.kanbanCustomFieldValue = (T.kanbanCustomFieldValue ?? []).filter((x) => x.fieldId !== r.id); return structuredClone(r); },
    upsert: async (q) => ((T[name] ?? []).some((x) => fits(name, x, q.where)) ? client[name].update({ where: q.where, data: q.update }) : client[name].create({ data: q.create })),
    createManyAndReturn: async ({ data }) => { const rows = [data].flat().map((d) => ({ id: `m${++n}`, createdAt: new Date(), ...structuredClone(d) })); (T[name] ??= []).push(...rows); return structuredClone(rows); },
    updateMany: async ({ where, data }) => { const l = (T[name] ?? []).filter((x) => fits(name, x, where)); for (const r of l) Object.assign(r, structuredClone(data)); return { count: l.length }; },
    deleteMany: async ({ where } = {}) => { const gone = (T[name] ?? []).filter((x) => fits(name, x, where)); T[name] = (T[name] ?? []).filter((x) => !gone.includes(x)); return { count: gone.length }; },
  });
  // SQL ดิบ: รู้จักคำถามเดียว = "ใบไหนอาจมาจากงานบุคคล" (modules/kanban/hr-cards.ts `hrAmong` · K7i R2) เงื่อนไขเดียวกับ SQL จริง ⇒ ตัวตัดสินตัวจริงได้ทำงาน · ที่เหลือตอบว่าง
  const flat = (v) => (Array.isArray(v?.values) ? v.values.flatMap(flat) : [v]);
  const raw = async (sql, ...values) => {
    if (!sql?.join?.("").includes("hrleave:%")) return [];
    const ids = values.flatMap(flat);
    const copied = (id) => (T.kanbanActivity ?? []).some((a) => a.cardId === id && a.type === "CARD_CREATED" && (a.data?.duplicatedFromCardId || a.data?.copiedFromCardId));
    return (T.kanbanCard ?? []).filter((c) => (ids.includes(c.id) || ids.includes(c.boardId)) && (c.mirrorOfId || c.recurrenceParentId || ["TEMPLATE", "AUTOMATION"].includes(c.sourceType) || /^(hrleave|hrlife|hrtask|approval):/.test(c.sourceKey ?? "") || copied(c.id))).map((c) => ({ id: c.id }));
  };
  // SQL ดิบที่เขียน: รู้จักคำสั่งเดียว = จองใบเตือนใกล้กำหนดต่อใบ (modules/kanban/reminders.ts `remindDueSoon` · K4b R2 เขียนด้วย SQL ตรงเพื่อไม่ขยับ updatedAt)
  // เงื่อนไขเดียวกับ SQL จริง (id + ร้าน + ยังไม่เคยจอง) และคืนจำนวนแถวเหมือน Prisma ⇒ ตัวกวาดรู้ว่าชนะการจองหรือแพ้ · ที่เหลือตอบว่างตามเดิม
  const exec = async (sql, ...values) => {
    const s = sql?.join?.("") ?? "";
    if (!(s.includes('UPDATE "KanbanCard" SET "reminderSentAt"') && s.includes('"reminderSentAt" IS NULL'))) return [];
    const [at, id, tenantId] = values;
    const won = (T.kanbanCard ?? []).filter((c) => c.id === id && c.tenantId === tenantId && c.reminderSentAt == null);
    for (const c of won) c.reminderSentAt = new Date(at);
    return won.length;
  };
  const client = new Proxy({}, { get: (_, k) => (k === "then" || typeof k === "symbol" ? undefined : k === "$transaction" ? (x) => (typeof x === "function" ? x(client) : Promise.all(x)) : k === "$extends" ? () => client : k === "$queryRaw" ? raw : k === "$executeRaw" ? exec : table(k)) });
  return { T, client };
}

let DB = null;
/** ฐานที่คำขอต่อจากนี้ใช้ */
export const useDb = (db) => void (DB = db);

/** คืน `call({method, path, query, body, key, sys})` → { status, json, op, headers } · op = id ของคำสั่งที่จับคู่ได้ */
export async function shelfServer(server) {
  process.env.SESSION_SECRET ??= "k7e-logic-test-only-not-a-secret-0000"; // ค่าทดสอบ
  globalThis.prisma = new Proxy({}, { get: (_, k) => (typeof k === "symbol" || k === "then" ? undefined : DB.client[k]) });
  const from = (f) => import(pathToFileURL(join(server, "src/lib", f)).href);
  const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
  const { KANBAN_API_CONFIG } = await from("modules/kanban/api/config.ts");
  const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
  const { userActor } = await from("ai/kanban-ops.ts");
  const { appOpsOf, meetsAppRequirements } = await from("api/app-access.ts");
  const { dispatch, matchOpIn } = await from("api/dispatch.ts");
  const { actorCanOp } = await from("api/actor.ts");
  const { fail } = await from("api/respond.ts");
  const mod = { ops: KANBAN_OPS, access: KANBAN_APP_ACCESS };
  const front = async (req, op, _cfg, requestId) => {
    const w = globalThis.__who;
    const m = DB.T.membership.find((x) => x.userId === w && x.tenantId === "t");
    const membership = { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions };
    const actor = { ...userActor("t", req.headers.get("x-shark-system"), membership, w), via: "app", keyName: "แอป Lekha", denyMessageTh: "บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน" };
    if (!actorCanOp(actor, op) || !meetsAppRequirements(actor, op)) return { ok: false, response: fail(403, "scope_missing", actor.denyMessageTh, "Your account does not have the permission required for this operation.", requestId) };
    return { ok: true, actor, requestId, rateRemaining: 9, rateLimit: 9, beforeRun: op.beforeRun };
  };
  const call = async ({ method, path, query = {}, body, key, sys = "s1" }) => {
    const segs = path.split("/").filter(Boolean);
    const ops = appOpsOf(mod);
    const hit = matchOpIn(KANBAN_OPS, method, segs)?.op ?? null;
    let res;
    // ลำดับเดียวกับ app-gateway.ts `run`: จับคู่กับทะเบียนเต็มก่อน คำสั่งที่ปิดในประตูแอป = 404
    if (hit && !ops.some((o) => o.id === hit.id)) res = fail(404, "not_found", KANBAN_API_CONFIG.messages.notFoundTh, KANBAN_API_CONFIG.messages.notFoundEn, "r");
    else {
      const qs = new URLSearchParams(query).toString();
      const req = new Request(`http://x/api/mobile/v1/kanban${path}${qs ? `?${qs}` : ""}`, { method, headers: { "content-type": "application/json", "x-shark-system": sys, ...(key ? { "idempotency-key": key } : {}) }, ...(method === "GET" || body === undefined ? {} : { body: JSON.stringify(body) }) });
      res = await dispatch(ops, method, req, { path: segs }, KANBAN_API_CONFIG, front);
    }
    return { status: res.status, json: await res.json(), op: hit?.id ?? null, headers: res.headers };
  };
  return { call, ops: KANBAN_OPS, access: KANBAN_APP_ACCESS };
}

/** ชุดข้อมูล: เจ้าของร้าน u1 · สมชาย u2 (ผู้จัดการ ผู้ดูแลบอร์ด b1 b3) · ปุ๊ก u3 (พนักงาน ผู้แก้ไข) · ไม่มีชื่อ u4 (พนักงาน ผู้ดูแล b1 แต่ไม่มีสิทธิ์เก็บบอร์ด) · u5 (พนักงาน ผู้ดูแล b1 + สิทธิ์เก็บบอร์ด) */
export function shelfSeed(over = {}) {
  const at = (s) => new Date(`${s}+07:00`);
  const T = { tenantId: "t", systemId: "s1" };
  const board = (id, name, o = {}) => ({ id, name, description: null, color: "SLATE", unitId: null, visibility: "TENANT", status: "ACTIVE", archivedAt: null, sortOrder: 0, createdAt: at("2026-01-01T09:00:00"), updatedAt: at("2026-12-01T09:00:00"), ...T, ...o });
  const staff = { "kanban.board.read": true, "kanban.card.create": true, "kanban.card.update": true, "kanban.card.move": true, "kanban.board.rename": true, "kanban.label.manage": true };
  return {
    kanbanBoard: [
      board("b1", "งานร้าน ป่าตอง"), board("b2", "งานขาย"),
      board("b3", "ซ่อมบำรุงเรือ", { status: "ARCHIVED", archivedAt: at("2026-12-21T10:00:00") }),
      board("b4", "โปรโมชันสงกรานต์", { status: "ARCHIVED", archivedAt: at("2026-12-10T10:00:00") }),
      board("x1", "บอร์ดระบบสอง", { systemId: "s2", status: "ARCHIVED", archivedAt: at("2026-12-05T10:00:00") }),
    ],
    kanbanColumn: [["c1", "รอทำ", "b1"], ["c2", "เสร็จแล้ว", "b1"], ["c3", "รอทำ", "b3"], ["c4", "ลูกค้าใหม่", "b2"]].map(([id, name, boardId], i) => ({ id, name, boardId, status: "ACTIVE", position: `a${i}`, sortOrder: i, color: "SLATE", wipLimit: null, isDoneColumn: id === "c2", createdAt: at("2026-01-01T09:00:00"), ...T })),
    kanbanCard: [["k1", "เติมถังอากาศ 12 ใบ", "b1", "c1"], ["k2", "ต่อทะเบียนเรือ", "b1", "c1"], ["k3", "เปลี่ยนน้ำมันเครื่อง", "b3", "c3"]].map(([id, title, boardId, columnId], i) => ({ id, cardNo: i + 1, title, boardId, columnId, description: null, status: "ACTIVE", position: `a${i}`, sortOrder: i, dueAt: at("2026-12-25T12:00:00"), startAt: null, completedAt: null, labels: [], assigneeUserId: null, mirrorOfId: null, archivedAt: null, createdAt: at("2026-01-01T09:00:00"), updatedAt: at("2026-01-01T09:00:00"), ...T })),
    kanbanBoardMember: [["b1", "u2", "ADMIN"], ["b3", "u2", "ADMIN"], ["b1", "u3", "EDITOR"], ["b1", "u4", "ADMIN"], ["b1", "u5", "ADMIN"]].map(([boardId, userId, role]) => ({ id: `${boardId}${userId}`, boardId, userId, role, tenantId: "t", createdAt: at("2026-01-01T09:00:00") })),
    kanbanActivity: [{ id: "a1", boardId: "b3", tenantId: "t", type: "BOARD_ARCHIVED", actorUserId: "u4", createdAt: at("2026-12-21T10:00:00") }],
    membership: [["u1", "OWNER", {}], ["u2", "MANAGER", {}], ["u3", "STAFF", staff], ["u4", "STAFF", staff], ["u5", "STAFF", { ...staff, "kanban.board.delete": true }]].map(([userId, role, permissions]) => ({ id: `m-${userId}`, tenantId: "t", userId, role, unitAccess: ["*"], permissions, user: { id: userId } })),
    user: [["u1", "ธนา"], ["u2", "สมชาย"], ["u3", "ปุ๊ก"], ["u4", null], ["u5", "ฝน"]].map(([id, name]) => ({ id, name, email: `${id}@example.com` })),
    kanbanLabel: [], kanbanBoardStar: [], kanbanWatcher: [], businessUnit: [], apiIdempotency: [], auditLog: [],
    ...over,
  };
}

// ───────── โหมดให้ตัวถ่ายภาพเรียก (ตัวถ่ายรันด้วย node เปล่า โหลดโค้ดเซิร์ฟเวอร์เองไม่ได้) ─────────
//   SERVER_ROOT=… TSX_TSCONFIG_PATH=… pnpm exec tsx kanban-shelf-server.mjs --serve → พิมพ์ "PORT n" · POST {sid, now, who, edit, q} → {status, json} · ฐานแยกต่อ sid
/** ชุดข้อมูลของภาพ: ชื่อ/จำนวนตามแบบ Boards.png + บอร์ดในคลังสามใบ */
export function shotSeed({ now, who = "u1", edit = "" }) {
  const s = shelfSeed(); const T = { tenantId: "t", systemId: "s1" }; const at = (x) => new Date(`${x}+07:00`);
  const board = (id, name, o = {}) => ({ ...s.kanbanBoard[0], id, name, ...o });
  const arch = (x) => ({ status: "ARCHIVED", archivedAt: at(x) });
  s.businessUnit = [["n1", "สาขาป่าตอง"], ["n2", "สาขากะตะ"]].map(([id, name], i) => ({ id, name, tenantId: "t", status: "ACTIVE", sortOrder: i }));
  s.kanbanBoard = [board("b1", "งานร้าน ป่าตอง"), board("b6", "งานขาย"), board("b7", "ซ่อมบำรุงเรือ", { unitId: "n1" }), board("b10", "การตลาดและคอนเทนต์"), board("a1", "โปรโมชันสงกรานต์", arch("2026-12-21T10:00:00")), board("a2", "ทริปสิมิลัน รอบเดือนพฤศจิกายน สำหรับลูกค้ากลุ่มญี่ปุ่นและเกาหลี", arch("2026-12-10T10:00:00")), board("a3", "ย้ายร้านสาขากะตะ", arch("2026-11-02T10:00:00"))].map((b, i) => ({ ...b, sortOrder: i }));
  s.kanbanBoardStar = [{ id: "st", boardId: "b1", userId: "u1", tenantId: "t" }];
  s.kanbanColumn = [["k1", "งานเข้า"], ["k2", "รอทำ"], ["k3", "กำลังทำ"], ["k4", "เสร็จแล้ว"]].map(([id, name], i) => ({ ...s.kanbanColumn[0], id, name, position: `a${i}`, sortOrder: i, isDoneColumn: id === "k4" })).concat(["b6", "b7", "b10", "a1", "a2", "a3"].map((b) => ({ ...s.kanbanColumn[0], id: `c-${b}`, name: "รอทำ", boardId: b })));
  const card = (id, boardId, columnId, title, due) => ({ ...s.kanbanCard[0], id, boardId, columnId, title, dueAt: due ? at(due) : null });
  s.kanbanCard = [card("r1", "b1", "k2", "เติมถังอากาศ 12 ใบ", "2026-12-23T18:00:00"), card("r2", "b1", "k2", "ต่อทะเบียนเรือ Sea Fox", "2026-12-20T20:00:00"), card("r3", "b1", "k3", "ทำใบเสนอราคาทริป 3 วัน", "2026-12-26T12:00:00")];
  for (const [b, n] of [["b1", 11], ["b6", 9], ["b7", 6], ["b10", 11], ["a1", 14], ["a2", 32]]) for (let i = 0; i < n; i++) s.kanbanCard.push(card(`${b}-${i}`, b, b === "b1" ? "k2" : `c-${b}`, `งาน ${i + 1}`, b === "b7" && !i ? "2026-12-22T12:00:00" : null));
  s.kanbanCard.forEach((c, i) => Object.assign(c, { position: `a${String(i).padStart(3, "0")}`, sortOrder: i, cardNo: i + 1 }));
  s.kanbanBoardMember = ["b1", "a1"].flatMap((b) => ["u2", "u3", "u4", "u5"].map((u) => ({ id: b + u, boardId: b, userId: u, role: u === "u3" ? "EDITOR" : "ADMIN", tenantId: "t", createdAt: at("2026-01-01T09:00:00") })));
  s.kanbanActivity = [["a1", "u1", "2026-12-21T10:00:00"], ["a2", "u2", "2026-12-10T10:00:00"]].map(([boardId, actorUserId, x]) => ({ id: `h${boardId}`, boardId, tenantId: "t", type: "BOARD_ARCHIVED", actorUserId, createdAt: at(x) }));
  s.kanbanLabel = ["ด่วน", "เอกสาร"].map((name, i) => ({ id: `l${i}`, name, color: i ? "BLUE" : "AMBER", sortOrder: i, boardId: "b1", ...T }));
  if (edit === "none") s.kanbanBoard = s.kanbanBoard.filter((b) => b.status === "ACTIVE");
  if (edit === "allGone") s.kanbanBoard = s.kanbanBoard.filter((b) => b.status !== "ACTIVE");
  if (edit === "last") s.kanbanBoard = s.kanbanBoard.filter((b) => b.id === "b1" || b.status !== "ACTIVE");
  // K7f: การ์ด r1 ตามแบบ Comments/Files · "k7f-empty" ไม่มีไฟล์/ความเห็น · "k7f-view" u3 เป็นผู้ดู · "k7f-none" u3 เป็นผู้แก้ไขที่ไม่มีสิทธิ์ความเห็น/แนบ · "k7f-host" ไฟล์อยู่ที่โฮสต์อื่น
  if (edit.startsWith("k7f")) {
    const say = (id, authorUserId, body, x, o = {}) => ({ id, tenantId: "t", cardId: "r1", authorUserId, body, mentions: [], aiGenerated: false, automationRuleId: null, editedAt: null, deletedAt: null, createdAt: at(x), ...o });
    s.kanbanComment = edit === "k7f-empty" ? [] : [say("c1", "u1", "ถังเปล่ามี 14 ใบ พอสำหรับทริปนี้ @[สมชาย](u2) ช่วยเช็กวาล์วให้ด้วยนะ", "2026-12-22T15:20:00"), say("c2", "u2", "ได้ครับ เย็นนี้เช็กให้", "2026-12-22T15:32:00"), say("c3", "u3", "เช็กกับกัปตันแล้ว เรือออก 7 โมงตรง ต้องขนถังขึ้นรถก่อน 6 โมง", "2026-12-23T08:40:00", { editedAt: at("2026-12-23T08:45:00") })];
    const file = (id, name, contentType, bytes, uploadedById, x) => ({ id, tenantId: "t", cardId: "r1", fileId: `a-${id}`, name, contentType, bytes, uploadedById, deletedAt: null, createdAt: at(x) });
    s.kanbanAttachment = edit === "k7f-empty" ? [] : [file("f1", "ถังที่ต้องเติม.jpg", "image/jpeg", 1258291, "u1", "2026-12-23T08:00:00"), file("f2", "ใบตรวจแรงดัน.pdf", "application/pdf", 312000, "u2", "2026-12-22T10:00:00")];
    s.fileAsset = s.kanbanAttachment.map((a) => ({ id: a.fileId, tenantId: "t", cdnUrl: `https://${edit === "k7f-host" ? "files.example.com" : "shark-in-th.b-cdn.net"}/t/t/attachment/${a.id}.jpg` }));
    const r1 = s.kanbanCard.find((c) => c.id === "r1"); r1.coverFileId = "a-f1"; r1.description = "ใช้ถัง 12 ลิตร เช็กวาล์วทุกใบ";
    const u3 = s.membership.find((m) => m.userId === "u3");
    if (edit === "k7f-view") s.kanbanBoardMember.find((m) => m.boardId === "b1" && m.userId === "u3").role = "VIEWER";
    if (edit === "k7f-none") u3.permissions = { "kanban.board.read": true };
    s.membership.forEach((m) => (m.acceptedAt = at("2026-01-01T00:00:00")));
  }
  // K7g: การ์ด r1 มีเตือน/ทำซ้ำ/ช่องข้อมูล · "-plain" เหมือนแบบ DueSheet (ไม่ซ้ำ) · "-odd" ค่านอกรายการ · "-nodue" ไม่มีกำหนดส่ง · "-born" เกิดจากงานซ้ำ · "-mirror" ใบสะท้อน · "-empty" บอร์ดไม่มีช่อง · "-full" 20 ช่อง · "-view" u3 เป็นผู้ดู · "-done" เสร็จแล้ว
  if (/^k7[gh]/.test(edit)) {
    const r1 = s.kanbanCard.find((c) => c.id === "r1"); s.kanbanCard.forEach((c) => Object.assign(c, { reminderMinutesBefore: null, reminderSentAt: null, recurrenceRule: null, recurrenceParentId: null, createdById: "u1" }));
    Object.assign(r1, { title: "เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า", description: "ใช้ถัง 12 ลิตร เช็กวาล์วทุกใบ", reminderMinutesBefore: 60, recurrenceRule: "FREQ=WEEKLY;BYDAY=WE" });
    s.kanbanCardAssignee = ["u1", "u2"].map((userId, i) => ({ id: `as${i}`, cardId: "r1", userId, tenantId: "t", assignedAt: at("2026-12-20T10:00:00") }));
    s.kanbanCardLabel = [{ id: "cl0", cardId: "r1", labelId: "l0", tenantId: "t" }];
    s.kanbanCustomField = [["fa", "เบอร์ลูกค้า", "TEXT", {}], ["fb", "ยอดเงิน", "NUMBER", { unit: "บาท", decimals: 2 }], ["fc", "ใบอนุญาตหมดอายุ", "DATE", {}], ["fd", "ความเร่งด่วน", "SELECT", { choices: ["สูง", "กลาง", "ต่ำ"] }], ["fe", "จ่ายมัดจำแล้ว", "CHECKBOX", {}]].map(([id, name, type, options], i) => ({ id, tenantId: "t", boardId: "b1", name, type, options, showOnCard: id === "fa", sortOrder: i, createdAt: at("2026-01-01T09:00:00") }));
    const v = (fieldId, o) => ({ id: `v${fieldId}`, tenantId: "t", cardId: "r1", fieldId, valueText: null, valueNumber: null, valueDate: null, valueBool: null, valueOption: null, ...o });
    s.kanbanCustomFieldValue = [v("fa", { valueText: "081-234-5678 คุณนัท" }), v("fb", { valueNumber: 4500 }), v("fd", { valueOption: edit === "k7g-odd" ? "ด่วนมาก" : "สูง" }), v("fe", { valueBool: true })];
    if (edit === "k7g-plain" || edit === "k7g-nodue") r1.recurrenceRule = null;
    if (edit === "k7g-nodue") Object.assign(r1, { dueAt: null, reminderMinutesBefore: null });
    if (edit === "k7g-spent") Object.assign(r1, { reminderMinutesBefore: 1440, recurrenceRule: null }); // เวลาเตือนที่เก็บอยู่ผ่านไปแล้ว
    // K7i: "-told" เซิร์ฟเวอร์บอกว่าเตือนกำหนดส่งนี้ไปแล้ว · "-kid" ใบจากงานซ้ำที่ยังรอใบเตือน
    if (edit === "k7g-told") Object.assign(r1, { reminderMinutesBefore: 1440, recurrenceRule: null, reminderSentAt: at("2026-12-22T18:00:00") });
    if (edit.startsWith("k7g-hr")) Object.assign(r1, { title: "ครบทดลองงาน: สมชาย ใจดี", description: "นัดคุยผลก่อนสิ้นเดือน", sourceKey: edit === "k7g-hr" ? "hrlife:e1" : null, recurrenceRule: null }); // K7i R2 · "-late" = กลายเป็นงานบุคคลหลังเปิดการ์ด (ตอนกดบันทึกแม่แบบ)
    if (edit === "k7g-kid") Object.assign(r1, { reminderMinutesBefore: 1440, recurrenceRule: null, recurrenceParentId: "r2", recurrenceKey: "r2.2026-12-23", createdAt: at("2026-12-23T03:00:00") });
    if (edit === "k7g-early") Object.assign(r1, { reminderMinutesBefore: 1440, recurrenceRule: "FREQ=DAILY", dueAt: at("2026-12-28T18:00:00"), startAt: at("2026-12-26T00:00:00") });
    if (edit === "k7g-odd") Object.assign(r1, { reminderMinutesBefore: 10080, recurrenceRule: "FREQ=DAILY;INTERVAL=3", dueAt: at("2026-12-31T18:00:00") });
    if (edit === "k7g-born") Object.assign(r1, { recurrenceRule: null, recurrenceParentId: "r2" });
    if (edit === "k7g-mirror") { Object.assign(s.kanbanCard.find((c) => c.id === "r2"), { recurrenceRule: "FREQ=DAILY", reminderMinutesBefore: 1440, boardId: "b6", columnId: "c-b6" }); Object.assign(r1, { mirrorOfId: "r2", dueAt: null, reminderMinutesBefore: null, recurrenceRule: null }); s.kanbanCustomField[0].boardId = "b6"; }
    if (edit === "k7g-empty") s.kanbanCustomField = [];
    if (edit === "k7g-full") for (let i = 5; i < 20; i++) s.kanbanCustomField.push({ ...s.kanbanCustomField[0], id: `x${i}`, name: `ช่องที่ ${i + 1}`, showOnCard: false, sortOrder: i });
    if (edit === "k7g-view") s.kanbanBoardMember.find((m) => m.boardId === "b1" && m.userId === "u3").role = "VIEWER";
    if (edit === "k7g-done") Object.assign(r1, { completedAt: at("2026-12-22T10:00:00"), columnId: "k4" });
  }
  // K7h: แม่แบบ 3 · มุมมองของบอร์ด 2 + ของ u1/u3 คนละอัน + จากเว็บ (ปฏิทิน) · "-none" ไม่มีทั้งคู่ · "-view" u3 เป็นผู้ดู · "-long" ชื่อยาว
  if (edit.startsWith("k7h")) {
    const names = ["ล้างแท็งก์น้ำ", "เช็กเข็มขัดตะกั่ว", "ซ่อมเรกกูเลเตอร์ 2 ชุด", "จองรถรับส่งลูกค้า", "ปรินต์ใบยินยอมลูกค้า", "ถ่ายรูปเรือลงเพจ", "สั่งน้ำดื่ม 6 แพ็ก", "ตอบอีเมลเอเจนซี่", "นัดช่างแอร์", "ต่อประกันอุปกรณ์", "อบรมพนักงานใหม่"];
    s.kanbanCard.filter((c) => /^b1-/.test(c.id)).forEach((c, i) => Object.assign(c, { title: names[i % names.length], columnId: i < 4 ? "k2" : i < 8 ? "k3" : i < 9 ? "k1" : "k4", dueAt: i % 3 === 0 ? at(`2026-12-${19 + i}T18:00:00`) : null, completedAt: i >= 9 ? at("2026-12-21T10:00:00") : null, assigneeUserId: ["u1", "u2", "u3"][i % 3] }));
    s.kanbanCard.filter((c) => /^b1-/.test(c.id)).forEach((c, i) => s.kanbanCardAssignee.push({ id: `bs${i}`, cardId: c.id, userId: c.assigneeUserId, tenantId: "t", assignedAt: at("2026-12-20T10:00:00") }));
    const r2 = s.kanbanCard.find((c) => c.id === "r2"); s.kanbanCardLabel.push({ id: "clr2", cardId: "r2", labelId: "l1", tenantId: "t" }); r2.labels = ["เอกสาร"]; s.kanbanCard.find((c) => c.id === "r1").labels = ["ด่วน"];
    s.kanbanChecklist = [{ id: "ch", cardId: "r1", tenantId: "t", title: "ขั้นตอนงาน", position: "a0" }]; s.kanbanChecklistItem = ["นับถังเปล่าในห้องอุปกรณ์", "เติมและวัดแรงดันทุกใบ", "ขนขึ้นรถ"].map((text, i) => ({ id: `s${i}`, checklistId: "ch", tenantId: "t", text, done: i === 0, position: `a${i}`, assigneeUserId: null, dueAt: null }));
    const long = edit === "k7h-long";
    const tpl = (id, name, title, items, i) => ({ id, tenantId: "t", systemId: "s1", boardId: "b1", name, title, description: "ใช้ถัง 12 ลิตร", labelIds: ["l0"], checklists: items ? [{ title: "ขั้นตอนงาน", items: Array.from({ length: items }, (_, k) => `ข้อ ${k + 1}`) }] : [], fieldValues: {}, reminderMinutesBefore: null, sortOrder: i, createdById: "u1", createdAt: at("2026-12-01T09:00:00"), updatedAt: at("2026-12-01T09:00:00") });
    s.kanbanCardTemplate = edit === "k7h-none" ? [] : [tpl("t1", long ? "เตรียมของก่อนทริปดำน้ำสามวันสองคืนสำหรับลูกค้ากลุ่ม" : "เตรียมทริปดำน้ำ", "เติมถังอากาศและเช็กอุปกรณ์ก่อนออกทริป", 6, 0), tpl("t2", "ใบเสนอราคา", "ทำใบเสนอราคาให้ลูกค้า", 3, 1), tpl("t3", "แจ้งซ่อม", "ซ่อม: ", 0, 2)];
    const vw = (id, name, config, ownerUserId, i, boardId = "b1") => ({ id, tenantId: "t", systemId: "s1", boardId, ownerUserId, name, scope: ownerUserId ? "PRIVATE" : "BOARD", config, sortOrder: i, createdAt: at("2026-12-01T09:00:00"), updatedAt: at("2026-12-01T09:00:00") });
    s.kanbanBoardView = edit === "k7h-none" ? [] : [vw("v1", "งานเลยกำหนด", { view: "table", filters: { due: "overdue", status: "open" }, sort: "due", group: "column" }, null, 0), vw("v2", long ? "งานด่วนของทีมหน้าร้านที่ต้องตามทุกเช้าวันจันทร์" : "ปฏิทินงานด่วน", { view: "calendar", sort: "created", filters: { label: "ด่วน" } }, null, 1), vw("v3", "งานของฉัน", { view: "table", filters: { assignee: "me", status: "open" }, sort: "due", group: "due" }, "u1", 0), vw("v4", "ของปุ๊ก", { view: "table", filters: { assignee: "me" } }, "u3", 0), vw("o1", "งานของสมชาย", { view: "table", sort: "due", filters: { assignee: "u2" } }, null, 0, null)];
    s.membership.forEach((m) => (m.user = { ...s.user.find((u) => u.id === m.userId) })); s.kanbanCard.find((c) => c.id === "r1").assigneeUserId = "u1";
    if (edit === "k7h-web") { // มุมมองที่บันทึกจากหน้าบอร์ดของเว็บ + การ์ดสะท้อนหนึ่งใบ
      s.kanbanBoardView.push(vw("v5", "ของฉันหน้าร้าน", { view: "board", filters: { assignee: "me", q: "ถัง" } }, null, 2), vw("v6", "ส่งวันไหน", { view: "table", filters: { status: "open" }, sort: "due", group: "due" }, null, 3)); s.kanbanCard.find((c) => /^b1-/.test(c.id)).mirrorOfId = "r2";
    }
    if (edit === "k7h-view") s.kanbanBoardMember.find((m) => m.boardId === "b1" && m.userId === "u3").role = "VIEWER";
    s.membership.forEach((m) => (m.acceptedAt = at("2026-01-01T00:00:00")));
  }
  void now; void who;
  return s;
}
if (process.argv.includes("--serve")) {
  const { createServer } = await import("node:http");
  const RD = Date; let delta = 0;
  // ที่เก็บไฟล์จำลอง: ค่าทดสอบ + ดัก PUT ไม่ให้ออกเน็ต
  Object.assign(process.env, { SHARK_BUNNY_ZONE: "test", SHARK_BUNNY_KEY: "test", SHARK_BUNNY_CDN: "https://shark-in-th.b-cdn.net" });
  const net = globalThis.fetch; globalThis.fetch = async (u, o) => (String(u).startsWith("https://sg.storage.bunnycdn.com/") ? { ok: true, status: 201 } : net(u, o));
  globalThis.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + delta); } static now() { return RD.now() + delta; } };
  const S = await shelfServer(process.env.SERVER_ROOT); const dbs = new Map(); let turn = Promise.resolve();
  const srv = createServer((req, res) => {
    let raw = ""; req.on("data", (x) => (raw += x)); req.on("end", () => {
      // ทีละคำขอ: ฐาน/คน/เวลา เป็นของกลางของโปรเซส
      turn = turn.then(async () => {
        const { sid, now, who, edit, q } = JSON.parse(raw); delta = RD.parse(now) - RD.now();
        if (!dbs.has(sid)) dbs.set(sid, memoryDb(shotSeed({ now, who, edit }))); useDb(dbs.get(sid)); globalThis.__who = who;
        if (edit === "k7g-hr-late" && q.path === "/cards/r1/card-templates") dbs.get(sid).T.kanbanCard.find((c) => c.id === "r1").sourceKey = "hrlife:e1";
        const out = await S.call(q).catch((e) => ({ status: 599, json: { error: { code: "mock", message_th: e.message } } })); res.end(JSON.stringify(out));
      });
    });
  });
  srv.listen(0, "127.0.0.1", () => console.log(`PORT ${srv.address().port}`));
}
