// QC — ใบ B2c: สวิตช์ "ให้ AI ทำทันที" สองชั้น (SW-*) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md ข้อ 3.4 + มติเจ้าของ 24 ธ.ค.
//   ชั้น 1 = เจ้าของร้านเปิดรายระบบ · ชั้น 2 = เจ้าของการเชื่อมเปิดของตัวเอง · ค่าเริ่มต้นปิดทั้งสอง · รอบนี้ยังไม่มีอะไรอ่านสวิตช์ไปลงมือ
//   ทุกข้อที่ต้องไม่ทำ ตรวจแถวในฐานว่าไม่เปลี่ยน และไม่มี audit
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-immediate-switch.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `SW-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [SW-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-sw-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];

try {
  const { asScreen } = await import("./qc-immediate-lib.mjs"); // B2-R7 S-2: เปิดสวิตช์ต้องส่งรายการคำสั่งที่จอแสดง
  const { sw, gsw } = asScreen(await import("@/lib/ai/secretary/immediate" as string), await import("@/lib/oauth/immediate" as string)) as Any;
  const { getAccess, setAccess, setAccessAsPlatform } = (await import("@/lib/ai/secretary/access" as string)) as Any;
  const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const { tierOf } = (await import("@/lib/api/risk" as string)) as Any;
  const { KANBAN_RISK } = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any;
  const oc = (await import("@/lib/oauth/config" as string)) as Any;
  const { issueTokens } = (await import("@/lib/oauth/tokens" as string)) as Any;

  const mkTenant = async (s: string) => {
    const t = await P.tenant.create({ data: { name: `QC SW ${s} ${rand}`, slug: `${TAG}-${s}` } });
    TENANTS.push(t.id);
    return t.id as string;
  };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const mkUser = async (s: string, role: string, tenantId = T, accepted = true) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId, role, permissions: { "ai.chat.send": true, "kanban.*": true }, unitAccess: ["*"], acceptedAt: accepted ? new Date(Date.now() - 60_000) : null } });
    return u.id as string;
  };
  const OWNER = await mkUser("owner", "OWNER");
  const OWNER2 = await mkUser("owner2", "OWNER");
  const MGR = await mkUser("mgr", "MANAGER");
  const STAFF = await mkUser("staff", "STAFF");
  const INVITED = await mkUser("invited", "OWNER", T, false);
  const OTHER = await mkUser("other", "OWNER", TB);
  const SYS = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: "บอร์ดงาน", settings: { mcpImmediate: { enabled: true, commands: ["kanban.cards.create"] } } } })).id as string;
  const level = async (m = "kanban") => (await P.aiSystemAccess.findFirst({ where: { tenantId: T, module: m } })) as Any;
  const audits = (action?: string) => P.auditLog.count({ where: { tenantId: T, action: action ?? { startsWith: "ai.immediate" } } });
  const err = async (fn: () => Promise<unknown>) => { try { await fn(); return "ok"; } catch (e) { return (e as Any).code ?? (e as Error).name; } };
  const ready = KANBAN_RISK.immediateReady;

  // ═══ ค่าเริ่มต้น ═══
  chk("1", "ค่าเริ่มต้น: ไม่มีระบบไหนเปิด · ระบบที่ยังไม่ผ่านการตรวจบอกว่ายังไม่พร้อมพร้อมเหตุผล", (await sw.liveImmediateModules(T)).size === 0 && (await sw.immediateView(T)).every((r: Any) => r.enabled === false && (r.ready || r.reason.length > 5)) && (await sw.immediateView(T)).some((r: Any) => r.module === "kanban"), await sw.immediateView(T));
  const notReady = await err(() => sw.setImmediate(T, OWNER, "kanban", true));
  chk("2.1", "ระบบที่ยังไม่พร้อม: แม้เจ้าของก็เปิดไม่ได้ ไม่เขียน", notReady === "state_conflict" && !(await level()) && (await audits()) === 0, notReady);
  // จำลองว่าผู้ตรวจอิสระผ่านบอร์ดงานแล้ว
  KANBAN_RISK.immediateReady = "ข้อสอบ";
  KANBAN_RISK.rows["cards.create"].immediate = { row: "x", input: "x", test: "x", review: "x", since: "2026-01-01T00:00:00Z" };

  // ═══ ชั้นร้าน ═══
  const denied: string[] = [];
  for (const [who, id] of [["ผู้จัดการ", MGR], ["พนักงาน", STAFF], ["เจ้าของที่ยังไม่รับคำเชิญ", INVITED], ["เจ้าของร้านอื่น", OTHER], ["ทีมงานแพลตฟอร์ม", "platform:x"], ["ว่าง", ""]] as const) {
    for (const on of [true, false]) { const r = await err(() => sw.setImmediate(T, id, "kanban", on)); if (r === "ok") denied.push(`${who} ${on}`); }
  }
  chk("2.2", "เปิด/ปิดชั้นร้านได้เฉพาะเจ้าของร้านนี้ (6 แบบถูกปฏิเสธ) ไม่เขียน ไม่มี audit", denied.length === 0 && !(await level()) && (await audits()) === 0, denied);
  chk("2.3", "ระบบที่ไม่รู้จัก/ไม่รองรับ = ปฏิเสธ", (await err(() => sw.setImmediate(T, OWNER, "ไม่มี", true))) !== "ok" && (await err(() => sw.setImmediate(T, OWNER, "chat", true))) !== "ok" && (await err(() => sw.setImmediate(T, OWNER, "__proto__", true))) !== "ok" && (await P.aiSystemAccess.count({ where: { tenantId: T } })) === 0);
  await sw.setImmediate(T, OWNER, "kanban", true);
  const row = await level();
  const log = await P.auditLog.findFirst({ where: { tenantId: T, action: "ai.immediate.system.set" } });
  chk("3.1", "เจ้าของเปิด: เก็บ AUTO + ผู้ตั้ง · audit ก่อน/หลัง · มีผลเฉพาะระบบนี้ร้านนี้", row?.level === "AUTO" && row.setById === OWNER && log?.actorId === OWNER && log.targetId === "kanban" && log.before?.enabled === false && log.after?.enabled === true && [...(await sw.liveImmediateModules(T))].join() === "kanban" && (await sw.liveImmediateModules(TB)).size === 0, [row, log]);
  await sw.setImmediate(T, OWNER, "kanban", true);
  chk("3.2", "เปิดซ้ำ = ไม่เขียนซ้ำ ไม่มี audit ซ้ำ · ตัวอ่านระดับเดิมยังเห็น DRAFT (โค้ดเก่า/ถอยรุ่น = ข้อเสนอ)", (await audits()) === 1 && (await getAccess(T)).kanban === "DRAFT");
  await P.membership.updateMany({ where: { tenantId: T, userId: OWNER }, data: { role: "MANAGER" } });
  const demoted = [(await sw.liveImmediateModules(T)).size, (await sw.immediateView(T)).find((r: Any) => r.module === "kanban")];
  chk("4.1", "คนที่เปิดไม่ได้เป็นเจ้าของแล้ว = ปิดทันที และจอบอกเหตุ", demoted[0] === 0 && demoted[1].enabled === false && /เจ้าของ/.test(demoted[1].reason), demoted);
  await sw.setImmediate(T, OWNER2, "kanban", true);
  chk("4.2", "เจ้าของคนปัจจุบันเปิดใหม่ในนามตัวเองได้", (await level()).setById === OWNER2 && (await sw.liveImmediateModules(T)).has("kanban"));
  await P.membership.updateMany({ where: { tenantId: T, userId: OWNER }, data: { role: "OWNER" } });
  await sw.setImmediate(T, OWNER, "kanban", false);
  chk("4.3", "ปิด: กลับเป็นข้อเสนอ (DRAFT) + audit · ปิดซ้ำไม่เขียน", (await level()).level === "DRAFT" && (await audits()) === 3 && (await sw.setImmediate(T, OWNER, "kanban", false), (await audits()) === 3));

  // ═══ อยู่ร่วมกับระดับเดิม ═══
  const levelAudit0 = await audits("ai.access.set");
  await setAccess(T, { userId: OWNER }, "kanban", "READ");
  const fromRead = await err(() => sw.setImmediate(T, OWNER, "kanban", true));
  await setAccess(T, { userId: OWNER }, "kanban", "OFF");
  const fromOff = await err(() => sw.setImmediate(T, OWNER, "kanban", true));
  chk("5.1", "ระบบที่ตั้งปิด/ดูอย่างเดียว: เปิดทำทันทีไม่ได้ และระดับไม่ถูกยกขึ้น", fromRead === "state_conflict" && fromOff === "state_conflict" && (await level()).level === "OFF", [fromRead, fromOff]);
  await setAccess(T, { userId: OWNER }, "kanban", "DRAFT");
  await sw.setImmediate(T, OWNER, "kanban", true);
  await setAccess(T, { userId: OWNER }, "kanban", "READ");
  chk("5.2", "ตั้งระดับจากจอเดิม = ปิดทำทันทีไปด้วย · การตั้งระดับลง audit (G9)", (await level()).level === "READ" && (await sw.liveImmediateModules(T)).size === 0 && (await audits("ai.access.set")) === levelAudit0 + 4, await audits("ai.access.set"));
  const auto = [await err(() => setAccess(T, { userId: OWNER }, "kanban", "AUTO")), await err(() => setAccessAsPlatform(T, "kanban", "AUTO", "p1"))];
  chk("5.3", "ทางเดิมและทีมงานแพลตฟอร์มตั้ง AUTO ไม่ได้", auto.every((x) => x !== "ok") && (await level()).level === "READ", auto);
  await setAccess(T, { userId: OWNER }, "kanban", "DRAFT");
  const race = await Promise.all(Array.from({ length: 8 }, () => err(() => sw.setImmediate(T, OWNER, "kanban", true))));
  chk("5.4", "กดเปิดพร้อมกัน 8 ครั้ง: แถวเดียว ผลเปิด · ไม่มี error แปลก", (await P.aiSystemAccess.count({ where: { tenantId: T, module: "kanban" } })) === 1 && (await level()).level === "AUTO" && race.every((r) => r === "ok" || r === "state_conflict") && race.includes("ok"), race);

  // ═══ ชั้นการเชื่อมต่อ ═══
  const resource = oc.mcpResource(oc.oauthOrigin().origin);
  const connect = (userId: string, over: Any = {}) => P.mcpOAuthGrant.create({ data: { tenantId: T, userId, clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource, skills: ["tasks"], ...over } });
  const grant = async (id: string) => (await P.mcpOAuthGrant.findUnique({ where: { id } })) as Any;
  const gs = await connect(STAFF);
  chk("6.1", "เชื่อมใหม่ = ปิด", (await grant(gs.id)).immediateAt === null);
  const gBad: string[] = [];
  for (const [who, id] of [["เจ้าของร้าน", OWNER], ["ผู้จัดการ", MGR], ["ร้านอื่น", OTHER], ["ว่าง", ""]] as const) if ((await err(() => gsw.setGrantImmediate(T, gs.id, id, true))) === "ok") gBad.push(who);
  if ((await err(() => gsw.setGrantImmediate(TB, gs.id, STAFF, true))) === "ok") gBad.push("id ร้านอื่น");
  chk("6.2", "เปิดได้เฉพาะเจ้าของการเชื่อม — เจ้าของร้านก็เปิดแทนไม่ได้", gBad.length === 0 && (await grant(gs.id)).immediateAt === null, gBad);
  const [m404, x404] = [await err(() => gsw.setGrantImmediate(T, gs.id, MGR, false)), await err(() => gsw.setGrantImmediate(T, "ไม่มีจริง", MGR, false))];
  chk("6.3", "การเชื่อมของคนอื่น = ไม่พบ เหมือนรหัสที่ไม่มี", m404 === "not_found" && x404 === "not_found", [m404, x404]);
  const n0 = await audits();
  await gsw.setGrantImmediate(T, gs.id, STAFF, true);
  await gsw.setGrantImmediate(T, gs.id, STAFF, true);
  const on = await grant(gs.id);
  await gsw.setGrantImmediate(T, gs.id, OWNER, false);
  chk("6.4", "เจ้าของการเชื่อมเปิด (กดซ้ำไม่เขียนซ้ำ) · เจ้าของร้านปิดได้ · audit 2 แถว", !!on.immediateAt && (await grant(gs.id)).immediateAt === null && (await audits()) === n0 + 2, on);
  const gRead = await connect(STAFF, { scope: oc.SCOPE_READ });
  const gDead = await connect(STAFF, { revokedAt: new Date() });
  const gOld = await connect(STAFF, { createdAt: new Date(Date.now() - 366 * 86_400_000) });
  const dead = [await err(() => gsw.setGrantImmediate(T, gRead.id, STAFF, true)), await err(() => gsw.setGrantImmediate(T, gDead.id, STAFF, true)), await err(() => gsw.setGrantImmediate(T, gOld.id, STAFF, true))];
  chk("6.5", "เชื่อมแบบอ่านอย่างเดียว/ถูกตัด/หมดอายุ เปิดไม่ได้", dead.join() === "state_conflict,not_found,not_found", dead);
  const gLeft = await connect(INVITED);
  chk("6.6", "คนที่ไม่ได้เป็นสมาชิกร้านแล้ว เปิดไม่ได้", (await err(() => gsw.setGrantImmediate(T, gLeft.id, INVITED, true))) !== "ok" && (await grant(gLeft.id)).immediateAt === null);

  // ═══ คำสั่งของจอแอป ═══
  const op = (id: string) => ASSISTANT_OPS.find((o: Any) => o.id === id)!;
  const person = (userId: string, role: string, x: Any = {}) => ({ kind: "user", module: "assistant", tenantId: T, systemId: "", userId, via: "app", keyName: "จอ", scopes: [], membership: { role, unitAccess: ["*"], permissions: {} }, can: () => true, ...x });
  const run = (id: string, actor: Any, params: Any = {}, input: Any = {}) => runOpAsActor(op(id), actor, { params, input, requestId: TAG }).then((r: Any) => r.data, (e: Any) => e.code ?? e.name);
  await sw.setImmediate(T, OWNER, "kanban", false);
  const outs = [
    await run("immediate.set", person(OWNER, "OWNER", { kind: "apikey", keyId: "k", via: undefined }), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] }),
    await run("immediate.set", person(OWNER, "OWNER", { kind: "assistant" }), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] }),
    await run("immediate.set", person(OWNER, "OWNER", { via: "assistant" }), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] }),
    await run("immediate.set", person(OWNER, "OWNER", { via: undefined }), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] }), // คนยืนยันข้อเสนอ — เปิดทางนี้ใน B2g
    await run("connections.immediate.set", person(STAFF, "STAFF", { via: "assistant" }), { id: gs.id }, { enabled: true, commands: ["kanban.cards.create"] }),
    await run("connections.immediate.set", person(STAFF, "STAFF", { via: undefined }), { id: gs.id }, { enabled: true, commands: ["kanban.cards.create"] }),
  ];
  chk("7.1", "คีย์ API · ผู้ช่วย · ผู้ช่วยในนามคน · คนยืนยันข้อเสนอ ตั้งสวิตช์ไม่ได้ (6 แบบ)", outs.every((o) => typeof o === "string") && (await level()).level === "DRAFT" && (await grant(gs.id)).immediateAt === null, outs);
  const forged = await run("immediate.set", person(STAFF, "OWNER"), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] });
  chk("7.2", "บทบาทที่ปลอมมากับผู้เรียกไม่มีผล (ตรวจจากฐาน)", typeof forged === "string" && (await level()).level === "DRAFT", forged);
  const r1 = await run("immediate.set", person(OWNER, "OWNER"), { module: "kanban" }, { enabled: true, commands: ["kanban.cards.create"] });
  const r2 = await run("connections.immediate.set", person(STAFF, "STAFF"), { id: gs.id }, { enabled: true, commands: ["kanban.cards.create"] });
  const get = await run("immediate.get", person(STAFF, "STAFF"));
  const listS = await run("connections.list", person(STAFF, "STAFF"));
  const listO = await run("connections.list", person(OWNER, "OWNER"));
  chk("7.3", "คนบนจอแอป: เจ้าของเปิดระบบ · พนักงานเปิดของตัวเอง · อ่านสถานะได้", r1?.enabled === true && r2?.enabled === true && get.items.find((i: Any) => i.module === "kanban")?.enabled === true && get.canChange === false && get.items.find((i: Any) => i.module === "kanban")?.commands.length === 1, [r1, r2, get]);
  chk("7.4", "รายการการเชื่อม: พนักงานเห็นของตัวเอง · เจ้าของเห็นทุกคน และบอกว่าใครเปิด/ปิดได้", listS.items.every((c: Any) => c.mine) && listS.items.find((c: Any) => c.id === gs.id)?.immediate === true && listO.items.find((c: Any) => c.id === gs.id)?.canTurnOn === false && listO.items.find((c: Any) => c.id === gs.id)?.canTurnOff === true && listS.items.find((c: Any) => c.id === gRead.id)?.canTurnOn === false, [listS, listO]);
  chk("7.5", "ชั้นที่ประกาศ: เปิด = 4 · ปิด = 3 (AI เสนอได้ในอนาคต ไม่มีวันทำทันที) · ไม่บอกค่า = 4 · ไม่มีคำสั่งไหนเป็นเครื่องมือ", ["immediate.set", "connections.immediate.set"].every((id) => tierOf(op(id), { input: { enabled: true, commands: ["kanban.cards.create"] } }) === 4 && tierOf(op(id), { input: { enabled: false } }) === 3 && tierOf(op(id)) === 4) && ASSISTANT_OPS.every((o: Any) => !o.tool && o.risk));
  const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
  const dirs = readdirSync("src/app/api/v1");
  chk("7.6", "ทางเข้าเดียว = ประตูแอป (B2f · qc-b2f): ไม่มีทาง REST ของคีย์", !dirs.includes("assistant") && (await loadAppModule("assistant"))?.ops === ASSISTANT_OPS, dirs);

  // ═══ ยังไม่มีอะไรอ่านสวิตช์ไปลงมือ ═══
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
  walk("src");
  const allowed = /^src\/lib\/(ai\/secretary\/immediate|ai\/secretary\/actions|ai\/immediate(-outcome|-log)?|mcp\/at-once-tools|oauth\/(immediate|revoke)|modules\/assistant\/api\/)/;
  const readers = files.filter((f) => !allowed.test(f) && /immediateAt|liveImmediateModules|secretary\/immediate|oauth\/immediate|autoGrantId/.test(readFileSync(f, "utf8")));
  chk("8.1", "ในโค้ดไม่มีใครอ่านสวิตช์นอกจากบริการตั้งค่าและตัวลงมือ (`ai/immediate.ts` — ผู้อ่านรายเดียว)", readers.length === 0 && files.length > 1000, readers);
  const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const b = await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS, name: "บอร์ด", visibility: "TENANT" } });
  const c = await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, name: "ทำ", sortOrder: 0, position: "a0" } });
  const token = (await issueTokens(P, { grantId: gs.id, tenantId: T, clientId: gs.clientId, scope: gs.scope, resource })).access_token as string;
  const res = await (await mcp.POST(new Request(resource, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "kanban_create_card", arguments: { boardId: b.id, columnId: c.id, title: "x" } } }) }))).text();
  chk("8.2", "เปิดครบสองชั้นแล้ว AI สั่งสร้างการ์ด → ยังเป็นข้อเสนอ ไม่มีการ์ดเกิด", /proposalId/.test(res) && (await P.kanbanCard.count({ where: { tenantId: T } })) === 0 && (await P.aiProposal.findFirst({ where: { tenantId: T } }))?.autoGrantId === null, res);
  delete KANBAN_RISK.rows["cards.create"].immediate;
  KANBAN_RISK.immediateReady = ready;
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-immediate-switch")).slice(0, 2).join(" ")}` : String(e));
} finally {
  await new Promise((r) => setTimeout(r, 1000));
  if (TENANTS.length > 0) {
    let left = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    for (let pass = 0; pass < 8 && left.length > 0; pass++) {
      const still: string[] = [];
      for (const t of left) try { await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, TENANTS); } catch { still.push(t); }
      left = still;
    }
    try { await P.tenant.deleteMany({ where: { id: { in: TENANTS } } }); await P.user.deleteMany({ where: { id: { in: USERS } } }); } catch { /* รายงานข้างล่าง */ }
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", tn === 0 && us === 0, `${left.join(" ")} ${tn} ${us}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Immediate Switch (B2c) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
