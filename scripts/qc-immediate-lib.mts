// qc-immediate-lib.mts — ร้านชั่วคราว + ตัวยิง MCP ของข้อสอบ "AI ทำทันที" (ใช้ร่วม qc-b2-r3 · qc-immediate-log)
//   ผู้เรียกต้องตั้ง env ฐาน QC ก่อน import · เปิด `immediateReady` + `immediate` เฉพาะในโพรเซส (ของจริงยังปิด)
import { randomBytes } from "node:crypto";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

const { prisma } = await import("@/lib/core/db");
export const P = prisma as Any;
export const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function makeRunner(prefix: string, file: string) {
  const cks: { id: string; ok: boolean }[] = [];
  const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
    cks.push({ id: `${prefix}-${id}`, ok });
    console.log(`  ${ok ? "✅" : "❌"} [${prefix}-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
  };
  const section = async (id: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { chk(`${id}.CRASH`, "ส่วนนี้ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-600)} ${e.stack?.split("\n").filter((l) => l.includes(file)).slice(0, 2).join(" ")}` : String(e)); }
  };
  const end = (title: string): never => {
    const f = cks.filter((c) => !c.ok);
    console.log(`\n===== ${title} =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
    console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
    process.exit(f.length > 0 ? 1 : 0);
  };
  return { chk, section, end };
}

export async function openShop(tag: string) {
  const { issueTokens } = (await import("@/lib/oauth/tokens" as string)) as Any;
  const oc = (await import("@/lib/oauth/config" as string)) as Any;
  const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { KANBAN_RISK } = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const rand = randomBytes(4).toString("hex");
  const TAG = `${tag}-${rand}`;
  const TENANTS: string[] = [];
  const USERS: string[] = [];
  const T = (await P.tenant.create({ data: { name: `QC ${TAG}`, slug: TAG, status: "ACTIVE" } })).id as string;
  TENANTS.push(T);
  const mkUser = async (s: string, role: string, permissions: Any = {}, tenantId = T, name: string | null = `คน ${s}`) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name } });
    USERS.push(u.id);
    const m = await P.membership.create({ data: { userId: u.id, tenantId, role, permissions, unitAccess: ["*"], acceptedAt: new Date(Date.now() - 60_000) } });
    return { userId: u.id as string, membershipId: m.id as string, role, permissions };
  };
  const EDIT = { "ai.chat.send": true, "kanban.board.read": true, "kanban.card.create": true, "kanban.card.move": true, "kanban.card.update": true, "kanban.card.delete": true, "kanban.label.manage": true };
  const OWNER = await mkUser("owner", "OWNER");
  const WORK = await mkUser("work", "STAFF", EDIT);
  /** รายชื่อร้านที่แพลตฟอร์มอนุญาต = คีย์ในตั้งค่าของระบบ (ของจริงเขียนโดย scripts/immediate-shop.mts เท่านั้น) */
  const SYS = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: "บอร์ดงาน", active: true, settings: { mcpImmediate: { enabled: true } } } })).id as string;
  const board = async (name: string, visibility = "TENANT", editors: { userId: string }[] = [WORK]) => {
    const b = (await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS, name, visibility } })).id as string;
    const col = async (n: string, i: number, isDoneColumn = false) => (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: b, name: n, sortOrder: i, position: `a${i}`, isDoneColumn } })).id as string;
    for (const e of editors) await P.kanbanBoardMember.create({ data: { boardId: b, tenantId: T, userId: e.userId, role: "EDITOR" } });
    return { id: b, todo: await col("รอทำ", 0), doing: await col("กำลังทำ", 1), done: await col("เสร็จ", 2, true) };
  };
  type Board = Awaited<ReturnType<typeof board>>;
  const mkCard = (title: string, columnId: string) => createCard({ tenantId: T, systemId: SYS, columnId, title, createdById: OWNER.userId });
  const resource = oc.mcpResource(oc.oauthOrigin().origin);
  const connect = async (w: { userId: string }, over: Any = {}) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId: w.userId, clientId: `lkc_${TAG}`, clientName: "แอปทดสอบ", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource, skills: ["tasks"], immediateAt: new Date(), ...over } });
    return { id: g.id as string, tk: (await issueTokens(P, { grantId: g.id, tenantId: g.tenantId, clientId: g.clientId, scope: g.scope, resource })).access_token as string };
  };
  const rpc = async (bearer: string, method: string, params: Any = {}, query = "") => JSON.parse(await (await mcp.POST(new Request(resource + query, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))).text()) as Any;
  const call = (bearer: string, name: string, args: Any) => rpc(bearer, "tools/call", { name, arguments: args });
  const S = (r: Any): Any => r?.result?.structuredContent ?? {};
  const isDone = (r: Any) => S(r).done === true;
  const isOffer = (r: Any) => typeof S(r).proposalId === "string" && S(r).pendingConfirmation === true && S(r).done === undefined;
  const rowOf = async (id: string) => (await P.aiProposal.findUnique({ where: { id } })) as Any;
  const pending = async (r: Any) => { const row = S(r).proposalId ? await rowOf(S(r).proposalId) : null; return isOffer(r) && row?.status === "PENDING" && row.autoGrantId === null && row.executedAt === null; };
  const create = (tk: string, b: Board, title: string, x: Any = {}) => call(tk, "kanban_create_card", { boardId: b.id, columnId: b.todo, title, ...x });
  const move = (tk: string, cardId: string, toColumnId: string, x: Any = {}) => call(tk, "kanban_move_card", { cardId, toColumnId, ...x });
  const cardsNamed = (title: string) => P.kanbanCard.count({ where: { tenantId: T, title } }) as Promise<number>;
  const colOf = async (id: string) => (await P.kanbanCard.findUnique({ where: { id } })).columnId as string;
  const setLevel = (level: string, setById: string = OWNER.userId) => P.aiSystemAccess.upsert({ where: { tenantId_module: { tenantId: T, module: "kanban" } }, create: { tenantId: T, module: "kanban", level, setById }, update: { level, setById } });
  const allow = (on: boolean) => P.appSystem.update({ where: { id: SYS }, data: { settings: on ? { mcpImmediate: { enabled: true } } : {} } });
  const realReady = KANBAN_RISK.immediateReady;
  const imm = { row: "x", input: "x", test: "x", review: "x", since: "2026-01-01T00:00:00Z" };
  const ready = (on: boolean) => {
    KANBAN_RISK.immediateReady = on ? "ข้อสอบ" : realReady;
    for (const id of ["cards.create", "cards.move"]) if (on) KANBAN_RISK.rows[id].immediate = imm; else delete KANBAN_RISK.rows[id].immediate;
    if (on) process.env.LEKHA_MCP_IMMEDIATE = "1"; else delete process.env.LEKHA_MCP_IMMEDIATE;
  };
  /** ถือแถวไว้ด้วย `hold` → ยิง `fire` → รอจนคำขอติดล็อก → ปล่อย commit */
  const during = async (hold: (tx: Any) => Promise<unknown>, fire: () => Promise<Any>): Promise<{ r: Any; waited: boolean }> => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    let held!: () => void;
    const ok = new Promise<void>((r) => (held = r));
    const tx = P.$transaction(async (t: Any) => { await hold(t); held(); await gate; }, { timeout: 40_000, maxWait: 10_000 });
    await Promise.race([ok, tx]);
    const req = fire();
    let waited = false;
    for (let i = 0; i < 60 && !waited; i++) {
      await sleep(250);
      const [w] = (await P.$queryRawUnsafe(`select count(*)::int n from pg_locks l join pg_stat_activity a on a.pid=l.pid where not l.granted and a.datname=current_database() and (a.query like '%McpOAuthGrant%' or a.query like '%"Membership"%' or a.query like '%AiSystemAccess%' or a.query like '%KanbanColumn%' or a.query like '%KanbanCard%' or a.query like '%AiProposal%')`)) as Any[];
      waited = w.n > 0;
    }
    open();
    await tx;
    return { r: await req, waited };
  };
  const cleanup = async (): Promise<{ ok: boolean; left: string }> => {
    ready(false);
    await sleep(1500);
    const grants = ((await P.mcpOAuthGrant.findMany({ where: { tenantId: { in: TENANTS } }, select: { id: true } })) as Any[]).map((g) => g.id as string);
    await P.chatRateBucket.deleteMany({ where: { OR: [...grants, ...TENANTS].map((x) => ({ key: { contains: x } })) } }).catch(() => undefined);
    let left = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    for (let pass = 0; pass < 8 && left.length > 0; pass++) {
      const still: string[] = [];
      for (const t of left) try { await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, TENANTS); } catch { still.push(t); }
      left = still;
    }
    try { await P.tenant.deleteMany({ where: { id: { in: TENANTS } } }); await P.user.deleteMany({ where: { id: { in: USERS } } }); } catch { /* รายงานข้างล่าง */ }
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    return { ok: tn === 0 && us === 0, left: `${left.join(" ")} ${tn} ${us}` };
  };
  return { rand, TAG, T, TENANTS, USERS, OWNER, WORK, EDIT, SYS, KANBAN_RISK, KANBAN_OPS, kop: (id: string) => KANBAN_OPS.find((o: Any) => o.id === id)!, mkUser, board, mkCard, connect, rpc, call, S, isDone, isOffer, pending, rowOf, create, move, cardsNamed, colOf, setLevel, allow, ready, during, cleanup, oc };
}

/** ยิงประตูแอปของโมดูล assistant ด้วย session ของคน (route จริง) */
export async function appDoor(TAG: string, T: string) {
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  let seq = 0;
  const tok = async (w: { userId: string }) => (await issueMobileToken(w.userId)).token as string;
  const hit = async (bearer: string, method: string, path: string, body?: unknown, o: { tenant?: string; idem?: string | null } = {}) => {
    const h: Record<string, string> = { authorization: `Bearer ${bearer}`, "x-tenant-id": o.tenant ?? T };
    if (method !== "GET" && o.idem !== null) h["idempotency-key"] = o.idem ?? `${TAG}-${++seq}`;
    if (body !== undefined) h["content-type"] = "application/json";
    const url = new URL(`http://qc.local/api/mobile/v1/assistant/${path}`);
    const res = (await gw[method](new Request(url, { method, headers: h, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({ module: "assistant", path: url.pathname.split("/").slice(5) }) })) as Response;
    const text = await res.text();
    let json: Any = null; try { json = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { status: res.status, data: json?.data, code: json?.error?.code as string | undefined, th: json?.error?.message_th as string | undefined, text };
  };
  return { tok, hit };
}

/** บริการตั้งสวิตช์แบบที่จอเรียก: ส่งรายการคำสั่งที่เซิร์ฟเวอร์แสดงอยู่ไปด้วยเสมอ (B2-R7 S-2) */
export function asScreen(sw: Any, gsw: Any = {}) {
  const shown = async (module?: string) => ((module ? await sw.immediateCommands(module) : await sw.allImmediateCommands()) as Any[]).map((c) => c.id as string);
  return {
    sw: { ...sw, setImmediate: async (t: string, u: string, m: string, on: boolean) => sw.setImmediate(t, u, m, on, on ? await shown(m) : undefined) },
    gsw: { ...gsw, setGrantImmediate: async (t: string, g: string, u: string, on: boolean) => gsw.setGrantImmediate(t, g, u, on, on ? await shown() : undefined) },
  };
}
/** คำสั่งที่ข้อสอบเปิด (`ready(true)`) ตามรหัสที่จอเห็น */
export const CMDS = ["kanban.cards.create", "kanban.cards.move"];

/** รัน `act` แทรกก่อนธุรกรรมที่จองใบ (หลังตรวจทุกอย่างนอกล็อกแล้ว) · `hit` = แทรกจริงกี่ครั้ง */
export async function beforeClaim(act: () => Promise<unknown>, fire: () => Promise<Any>): Promise<{ r: Any; hit: number }> {
  const real = P.$transaction;
  let hit = 0;
  P.$transaction = async (fn: Any, ...x: Any[]) => {
    if (hit === 0 && typeof fn === "function" && /decidedSince/.test(String(fn))) { hit++; await act(); }
    return real.call(P, fn, ...x);
  };
  try { return { r: await fire(), hit }; } finally { P.$transaction = real; }
}
