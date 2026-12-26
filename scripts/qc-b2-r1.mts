// QC — รอบแก้ B2-R1 (ผู้ตรวจความปลอดภัยอิสระ 24 ธ.ค.) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ "รอบแก้ B2-R1"
//   รหัสข้อ = เลขข้อของผู้ตรวจ (R1-1 … R1-10) · ทุกข้อโจมตีมีตัวเทียบที่ทำสำเร็จ
//   R1-9 (ตรึงรายชื่อยกเว้น) = fitness F13.44 · R1-3 ส่วนรหัสที่มองไม่เห็น = qc-mcp-read-guard RG-2
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-b2-r1.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 1000) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `R1-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [R1-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-r1-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.CRASH`, "ส่วนนี้ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-600)} ${e.stack?.split("\n").filter((l) => l.includes("qc-b2-r1")).slice(0, 2).join(" ")}` : String(e)); }
};

try {
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const { tierOf, needsProposal, LEGACY_READ_TOOLS } = (await import("@/lib/api/risk" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const kops = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { issueTokens } = (await import("@/lib/oauth/tokens" as string)) as Any;
  const oc = (await import("@/lib/oauth/config" as string)) as Any;
  const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const kanbanRest = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const SC = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const kop = (id: string) => KANBAN_OPS.find((o: Any) => o.id === id)!;

  const T = (await P.tenant.create({ data: { name: `QC R1 ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(T);
  const unit = async (s: string) => (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${s}`, slug: `${TAG}-${s}` } })).id as string;
  const UA = await unit("a");
  const UB = await unit("b");
  const mkUser = async (s: string, role: string, permissions: Any, unitAccess: string[] = ["*"]) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess, acceptedAt: new Date(Date.now() - 60_000) } });
    return { userId: u.id as string, role, permissions, unitAccess };
  };
  const on = (...k: string[]) => Object.fromEntries(["ai.chat.send", ...k].map((x) => [x, true]));
  const OWNER = await mkUser("owner", "OWNER", {});
  const VIEW = await mkUser("view", "STAFF", on("kanban.board.read"));
  const EDIT = await mkUser("edit", "STAFF", on("kanban.board.read", "kanban.card.create", "kanban.card.update", "kanban.card.move", "chat.conversation.read"));
  const mkSys = async (type: string, settings?: Any) => (await P.appSystem.create({ data: { tenantId: T, type, name: `${type} ${rand}`, active: true, ...(settings ? { settings } : {}) } })).id as string;
  const KB = await mkSys("KANBAN");
  const board = async (name: string, visibility = "TENANT") => {
    const b = (await P.kanbanBoard.create({ data: { tenantId: T, systemId: KB, name, visibility } })).id as string;
    const col = async (n: string, isDoneColumn = false, i = 0) => (await P.kanbanColumn.create({ data: { tenantId: T, systemId: KB, boardId: b, name: n, sortOrder: i, position: `a${i}`, isDoneColumn } })).id as string;
    return { id: b, todo: await col("รอทำ"), doing: await col("กำลังทำ", false, 1), done: await col("เสร็จ", true, 2) };
  };
  const B = await board("เปิด");
  await P.kanbanBoardMember.create({ data: { boardId: B.id, tenantId: T, userId: EDIT.userId, role: "EDITOR" } });
  const mkCard = (title: string, columnId = B.todo) => createCard({ tenantId: T, systemId: KB, columnId, title, createdById: OWNER.userId });
  const member = (w: Any) => aiMemberActor(T, w.userId, { role: w.role, unitAccess: w.unitAccess, permissions: w.permissions });
  const resource = oc.mcpResource(oc.oauthOrigin().origin);
  const connect = async (w: Any, skills = ["tasks", "chat", "members", "crm", "account", "account_sending"]) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId: w.userId, clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource, skills } });
    return (await issueTokens(P, { grantId: g.id, tenantId: T, clientId: g.clientId, scope: g.scope, resource })).access_token as string;
  };
  const rpc = async (bearer: string, method: string, params: Any) => (await (await mcp.POST(new Request(resource, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))).text()) as string;
  const tool = (bearer: string, name: string, args: Any) => rpc(bearer, "tools/call", { name, arguments: args });
  const mkKey = async (scopes: string[], systemId: string | null) => {
    const k = await ak.createApiKey({ tenantId: T, actorUserId: OWNER.userId }, `คีย์ ${scopes.length}`, { scopes, ...(systemId ? { systemId } : {}) });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string };
  };
  const tView = await connect(VIEW);
  const tOwner = await connect(OWNER);

  // ═══ R1-2 ที่อยู่เว็บฮุคของกฎ ═══
  await section("2", async () => {
    const pass = `รหัส${rand}`.replace(/[^a-z0-9]/g, "") + "tok";
    const url = `https://u${pass}:p${pass}@hooks.example.com:8443/services/${pass}?key=${pass}#${pass}`;
    await P.automationRule.create({ data: { tenantId: T, systemId: KB, boardId: B.id, name: "กฎ", kind: "RULE", event: "kanban.card.created", actionType: "NOTIFY", enabled: false, conditions: [], actions: [{ type: "webhook", params: { url } }, { type: "comment", params: { text: "ทักทาย" } }] } });
    const kRead = await mkKey(["kanban.board.read"], KB);
    const kAdmin = await mkKey([...SC.KANBAN_SCOPE_KEYS], KB);
    const rest = async (k: string) => (await (await kanbanRest.GET(new Request(`http://x/api/v1/kanban/boards/${B.id}/automation/rules`, { headers: { authorization: `Bearer ${k}` } }), { params: Promise.resolve({ path: ["boards", B.id, "automation", "rules"] }) })).text()) as string;
    const masked = { "ผู้ดูบอร์ดทาง MCP": await tool(tView, "kanban_list_rules", { boardId: B.id }), "เจ้าของทาง MCP (agent)": await tool(tOwner, "kanban_list_rules", { boardId: B.id }), "คีย์ผู้ดูแลทาง MCP (agent)": await tool(kAdmin.raw, "kanban_list_rules", { boardId: B.id }), "คีย์อ่านทาง REST": await rest(kRead.raw) };
    const bad = Object.entries(masked).filter(([, s]) => s.includes(pass) || !s.includes("hooks.example.com") || !s.includes("ทักทาย"));
    chk("2.1", "กฎที่ยิงเว็บฮุค: ผู้ดูบอร์ด · agent ทุกแบบ · คีย์อ่าน เห็นแค่โดเมน (ไม่มี path/query/รหัสผ่าน) ส่วนอื่นของกฎครบ", bad.length === 0, bad);
    const full = await rest(kAdmin.raw);
    const { listRules } = (await import("@/lib/modules/kanban/automation" as string)) as Any;
    const web = JSON.stringify(await listRules({ tenantId: T, systemId: KB, actorUserId: OWNER.userId }, { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, B.id));
    chk("2.2", "ตัวเทียบ: คีย์ REST ระดับผู้ดูแล และหน้าจอของผู้ดูแล เห็นที่อยู่เต็มเหมือนเดิม (ทั้งการกระทำและประโยค)", full.split(pass).length === web.split(pass).length && full.split(pass).length > 10 && full.includes(JSON.stringify(url).slice(1, -1)), [full, web]);
    chk("2.3", "ลดเป็นชั้น 1 และออกจากรายชื่อยกเว้นแล้ว — ยังตอบทันที", tierOf(kop("automation.rules.list")) === 1 && !(LEGACY_READ_TOOLS.kanban?.has("automation.rules.list")) && !needsProposal("kanban", kop("automation.rules.list")) && !masked["ผู้ดูบอร์ดทาง MCP"].includes("proposalId"));
    // CRM แบบเดียวกัน
    const CRM = await mkSys("CRM", { crm: { uiVersion: 2, bridgesEnabled: true } });
    await P.automationRule.create({ data: { tenantId: T, name: "กฎ CRM", event: "crm.contact.created", actionType: "NOTIFY", enabled: false, scope: "CRM", crmSystemId: CRM, trigger: { event: "crm.contact.created" }, conditions: [], actions: [{ type: "WEBHOOK", params: { url } }, { type: "WAIT", params: { days: 1, thenActions: [{ type: "WEBHOOK", params: { url } }] } }] } });
    const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as Any;
    const crmTools = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
    const viaTool = JSON.stringify(await crmTools.runCrmTool({ tenantId: T, systemId: CRM, ...OWNER }, "crm_automation_rules", {}));
    const person = crmTools.userActor(T, CRM, { tenantId: T, ...OWNER });
    const direct = JSON.stringify((await runOpAsActor(CRM_OPS.find((o: Any) => o.id === "automation.rules.list"), { ...person, via: "app" }, { input: {}, requestId: TAG })).data);
    chk("2.4", "กฎของ CRM: ผู้ช่วยเห็นแค่โดเมน (รวมขั้นที่ซ้อนในขั้นรอ) · คนเห็นเต็มเหมือนเดิม", !viaTool.includes(pass) && viaTool.split("hooks.example.com").length === 3 && direct.split(pass).length > 5, [viaTool, direct]);
  });

  // ═══ R1-1 ปลายทางคอลัมน์เสร็จ / การ์ดผูกกับระบบอื่น ═══
  await section("1", async () => {
    const { kanbanRiskCleared } = (await import("@/lib/ai/kanban-risk-state" as string)) as Any;
    const tier = async (id: string, cardId: string, input: Any = {}) => tierOf(kop(id), { input, cleared: await kanbanRiskCleared({ tenantId: T, systemId: KB }, id, { id: cardId }, input) });
    const plain = await mkCard("ธรรมดา");
    chk("1.1", "ตัวเทียบ: การ์ดธรรมดาไปคอลัมน์ที่ไม่ใช่คอลัมน์เสร็จ = ชั้น 2", (await tier("cards.move", plain.id, { toColumnId: B.doing })) === 2, await tier("cards.move", plain.id, { toColumnId: B.doing }));
    chk("1.2", "ย้ายเข้าคอลัมน์เสร็จ = ชั้น 3 · ทำเสร็จ = ชั้น 3 เสมอ แม้การ์ดไม่ผูกอะไร", (await tier("cards.move", plain.id, { toColumnId: B.done })) === 3 && (await tier("cards.complete", plain.id)) === 3);
    const linkTypes = ["PARTY", "CRM_CONTACT", "CHAT_CONVERSATION", "ACCOUNT_DOC", "APPROVAL_REQUEST", "DEAL"];
    const low: string[] = [];
    for (const linkType of linkTypes) {
      const c = await mkCard(`ผูก ${linkType}`);
      await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: c.id, linkType, linkId: `x-${linkType}` } });
      const t = await tier("cards.move", c.id, { toColumnId: B.doing });
      if (t !== 3) low.push(`${linkType}=${t}`);
    }
    chk("1.3", `การ์ดที่ผูกกับระบบอื่น (${linkTypes.join(" ")}) = ชั้น 3 แม้ไม่ได้ไปคอลัมน์เสร็จ`, low.length === 0, low);
    const free = await mkCard("ลิงก์เว็บ");
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: free.id, linkType: "URL", linkId: "https://a.b" } });
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: free.id, linkType: "PARTY", linkId: "ถอดแล้ว", removedAt: new Date() } });
    chk("1.4", "ตัวเทียบ: ผูกแค่ลิงก์เว็บ หรือถอดการผูกแล้ว = ชั้น 2", (await tier("cards.move", free.id, { toColumnId: B.doing })) === 2);
    const act = await mkCard("งานของ CRM");
    await P.crmActivity.create({ data: { tenantId: T, systemId: "x", title: "โทรหา", kanbanCardId: act.id } });
    const mirrorOf = await mkCard("ต้นฉบับ");
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: mirrorOf.id, linkType: "PARTY", linkId: "p" } });
    const mirror = await P.kanbanCard.create({ data: { tenantId: T, systemId: KB, boardId: B.id, columnId: B.todo, title: "สะท้อน", mirrorOfId: mirrorOf.id } });
    const repair = await mkCard("ซ่อมแอร์");
    await P.kanbanCard.update({ where: { id: repair.id }, data: { sourceKey: `dorm.repair#${rand}` } });
    chk("1.5", "กิจกรรม CRM ชี้มาที่การ์ด = 3 · การ์ดสะท้อนของการ์ดที่ผูก = 3 · การ์ดแจ้งซ่อมหอ = 4", (await tier("cards.move", act.id, { toColumnId: B.doing })) === 3 && (await tier("cards.move", mirror.id, { toColumnId: B.doing })) === 3 && (await tier("cards.move", repair.id, { toColumnId: B.doing })) === 4 && (await tier("cards.complete", repair.id)) === 4);
    const S = await board("ส่วนตัว", "PRIVATE");
    const secret = await mkCard("ลับ", S.todo);
    chk("1.6", "สะท้อนการ์ด: ต้นฉบับบอร์ดส่วนตัว = 4 · บอร์ดเปิด = 2", (await tier("cards.mirror", secret.id, { toBoardId: B.id })) === 4 && (await tier("cards.mirror", plain.id, { toBoardId: S.id })) === 2);
    chk("1.7", "ตรวจไม่ได้ (การ์ด/คอลัมน์ไม่มีจริง · ไม่บอกคอลัมน์ · คนละระบบ) = ถือว่าเข้าเงื่อนไข", (await tier("cards.move", "ไม่มี", { toColumnId: B.doing })) === 4 && (await tier("cards.move", plain.id, { toColumnId: "ไม่มี" })) >= 3 && (await tier("cards.move", plain.id, {})) >= 3 && (await kanbanRiskCleared({ tenantId: T, systemId: "อื่น" }, "cards.move", { id: plain.id }, { toColumnId: B.doing })).size === 0);
  });

  // ═══ R1-3 ปฏิเสธตั้งแต่ตอนเสนอ + คนที่เชื่อมกดยืนยันของที่มองไม่เห็น ═══
  await section("3", async () => {
    const S = await board(`ลับ${rand}`, "PRIVATE");
    const hidden = await mkCard(`การ์ดลับ${rand}`, S.todo);
    const label = await P.kanbanLabel.create({ data: { tenantId: T, systemId: KB, boardId: S.id, name: `ป้ายลับ${rand}`, color: "RED" } });
    const mine = await mkCard("ของฉัน");
    const tEdit = await connect(EDIT);
    const MGR = await mkUser("mgr", "MANAGER", {}, [UA]);
    const tMgr = await connect(MGR);
    const pending = () => P.aiProposal.count({ where: { tenantId: T } });
    const n0 = await pending();
    const cases: [string, string, (id: string) => Any, string][] = [
      ["การ์ด", "kanban_update_card", (id) => ({ cardId: id, title: "x" }), hidden.id],
      ["การ์ดข้างเคียงก่อน", "kanban_move_card", (id) => ({ cardId: mine.id, toColumnId: B.doing, beforeCardId: id }), hidden.id],
      ["การ์ดข้างเคียงหลัง", "kanban_move_card", (id) => ({ cardId: mine.id, toColumnId: B.doing, afterCardId: id }), hidden.id],
      ["คอลัมน์ปลายทาง", "kanban_move_card", (id) => ({ cardId: mine.id, toColumnId: id }), S.todo],
      ["คอลัมน์ที่สร้าง", "kanban_create_card", (id) => ({ boardId: B.id, columnId: id, title: "x" }), S.todo],
      ["บอร์ด", "kanban_create_card", (id) => ({ boardId: id, columnId: B.todo, title: "x" }), S.id],
      ["ป้าย", "kanban_set_labels", (id) => ({ cardId: mine.id, labelIds: [id] }), label.id],
    ];
    const bad: string[] = [];
    for (const [who, tk] of [["พนักงาน", tEdit], ["ผู้จัดการ", tMgr]] as const) for (const [name, t, args, real] of cases) {
      if (who === "ผู้จัดการ" && name !== "การ์ด" && name !== "บอร์ด") continue;
      const ghost = `c${randomBytes(12).toString("hex")}`;
      const [a, b] = [await tool(tk, t, args(real)), await tool(tk, t, args(ghost))];
      if (/proposalId/.test(a) || /proposalId/.test(b) || a.replaceAll(real, "<id>") !== b.replaceAll(ghost, "<id>") || a.includes(rand)) bad.push(`${who}/${name}: ${cut(a, 200)} | ${cut(b, 200)}`);
    }
    chk("3.1", `อ้างของที่มองไม่เห็น (${cases.length} แบบ · พนักงานและผู้จัดการ) = ปฏิเสธทันที เหมือนรหัสที่ไม่มีจริง`, bad.length === 0, bad);
    chk("3.2", "ไม่มีข้อเสนอเกิดในกล่องรออนุมัติ", (await pending()) === n0, (await pending()) - n0);
    const ok = await tool(tEdit, "kanban_move_card", { cardId: mine.id, toColumnId: B.doing });
    const okO = await tool(tOwner, "kanban_update_card", { cardId: hidden.id, title: "x" });
    chk("3.3", "ตัวเทียบ: ของที่มองเห็นยังเสนอได้ · เจ้าของเสนอกับบอร์ดส่วนตัวได้", /proposalId/.test(ok) && /proposalId/.test(okO), [ok, okO]);
    // ใบเก่าที่ถูกสร้างก่อนแก้ (หรือปลอม): คนที่เชื่อมกดยืนยันเอง
    const { executeProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
    const old = await P.aiProposal.create({ data: { tenantId: T, conversationId: `u~${EDIT.userId}~${rand}`, kind: "kanban.cards.update", summary: "แก้การ์ด", payload: { opId: "cards.update", input: { title: "โดนแก้" }, params: { id: hidden.id }, systemId: KB }, expiresAt: new Date(Date.now() + 3600_000) } });
    const res = await executeProposal({ role: "STAFF", unitAccess: ["*"], permissions: EDIT.permissions }, { tenantId: T }, old.id, { userId: EDIT.userId });
    chk("3.4", "ใบเก่าที่อ้างของที่มองไม่เห็น: คนที่เชื่อมกดยืนยันเอง = ไม่สำเร็จ ข้อมูลไม่เปลี่ยน ไม่มีชื่อหลุด", res.ok === false && !JSON.stringify(res).includes(rand) && (await P.kanbanCard.findUnique({ where: { id: hidden.id } })).title === `การ์ดลับ${rand}`, res);
  });

  // ═══ R1-4 เข็มขัดกับคีย์ของ POS / HR ═══
  await section("4", async () => {
    const { isAgentActor } = (await import("@/lib/api/actor" as string)) as Any;
    const pos = (await import("@/lib/modules/pos/api/tools" as string)) as Any;
    const { posApiKeyActor } = (await import("@/lib/modules/pos/api/actor" as string)) as Any;
    const { hrToolKeyActor, hrApiKeyActor } = (await import("@/lib/modules/hr/api/actor" as string)) as Any;
    const { POS_OPS } = (await import("@/lib/modules/pos/api/registry" as string)) as Any;
    const { HR_OPS } = (await import("@/lib/modules/hr/api/registry" as string)) as Any;
    const POS = await mkSys("POS");
    const HR = await mkSys("HR");
    const kHr = await mkKey([...SC.HR_SCOPE_KEYS], HR);
    const base = { tenantId: T, systemId: POS, keyId: "k", keyName: "k", scopes: [...SC.POS_SCOPE_KEYS] };
    const posAgent = pos.posToolKeyActor(base);
    const hrAgent = await hrToolKeyActor(T, kHr.id);
    const code = (ops: Any[], pick: (o: Any) => boolean, a: Any) => { const o = ops.find((x) => pick(x) && a.can(x.action))!; return runOpAsActor(o, a, { input: {}, params: { id: "x" }, requestId: TAG }).then(() => `ok ${o.id}`, (e: Any) => `${e.code ?? e.name} ${o.id}`); };
    const w = [await code(POS_OPS, (o) => o.kind === "write", posAgent), await code(POS_OPS, (o) => o.kind === "danger", posAgent), await code(HR_OPS, (o) => o.kind === "write" && !o.hr.person, hrAgent), await code(HR_OPS, (o) => o.kind === "read" && !o.tool && !o.hr.person && o.id !== "ping", hrAgent)];
    chk("4.1", "คีย์ทาง MCP ของ POS/HR รันคำสั่งเขียน หรืออ่านที่ไม่ได้เปิดเป็นเครื่องมือ ตรง ๆ ไม่ได้", isAgentActor(posAgent) && isAgentActor(hrAgent) && w.every((x) => x.startsWith("human_confirmation_required")), w);
    chk("4.2", "ตัวเทียบ: คีย์ทาง REST ไม่ใช่ผู้ช่วย (ไม่เข้าเข็มขัด) · ยังเป็นคีย์ในบันทึก", !isAgentActor(posApiKeyActor(base)) && !isAgentActor(hrApiKeyActor({ tenantId: T, systemId: HR, keyId: "k", keyName: "k", scopes: [], createdById: null, bound: true })) && posAgent.kind === "apikey" && hrAgent.kind === "apikey");
    const kPos = await mkKey([...SC.POS_SCOPE_KEYS], POS);
    const read = await tool(kPos.raw, "sales_summary", { days: 1 });
    chk("4.3", "ตัวเทียบ: เครื่องมืออ่านของคีย์ POS ทาง MCP ยังตอบเหมือนเดิม", /"isError":false/.test(read), read);
  });

  // ═══ R1-5 สรุปข้อเสนอข้ามสาขา/สิทธิ์ ═══
  await section("5", async () => {
    const MEM = await mkSys("MEMBER");
    const cust = (name: string, homeUnitId: string) => P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name, memberCode: `M${randomBytes(3).toString("hex")}`, homeUnitId } });
    const a = await cust("ลูกค้าสาขาเอ", UA);
    const b = await cust(`ลูกค้าลับ${rand}`, UB);
    const SA = await mkUser("sa", "STAFF", on("member.*"), [UA]);
    const call = async (w: Any, name: string, args: Any) => JSON.parse(await runTool({ tenantId: T, actor: member(w), systemId: MEM, conversationId: `u~${w.userId}~${rand}` }, name, args));
    const ghost = `c${randomBytes(12).toString("hex")}`;
    const cases: [string, string, (id: string) => Any][] = [
      ["แท็ก", "member_set_tags", (id) => ({ customerId: id, add: ["x"] })],
      ["รวม (ตัวที่ถูกรวม)", "member_merge", (id) => ({ customerId: a.id, mergeId: id, reason: "ซ้ำกันจริง ๆ" })],
      ["ให้แต้ม", "member_points_credit", (id) => ({ customerId: id, points: 1, reason: "ทดสอบให้แต้ม" })],
      ["ออก voucher หลายคน", "member_vouchers_issue", (id) => ({ templateId: "t", customerIds: [a.id, id] })],
    ];
    const bad: string[] = [];
    for (const [n, t, args] of cases) {
      const [x, y] = [await call(SA, t, args(b.id)), await call(SA, t, args(ghost))];
      if (x.proposalId || JSON.stringify(x).includes(rand) || JSON.stringify(x) !== JSON.stringify(y)) bad.push(`${n}: ${cut(x, 250)} | ${cut(y, 250)}`);
    }
    chk("5.1", `สมาชิกสาขาอื่น (${cases.length} แบบ): ไม่มีชื่อ ไม่มีข้อเสนอ ตอบเหมือนรหัสที่ไม่มีจริง`, bad.length === 0, bad);
    const okA = await call(SA, "member_set_tags", { customerId: a.id, add: ["x"] });
    const okO = await call(OWNER, "member_set_tags", { customerId: b.id, add: ["x"] });
    chk("5.2", "ตัวเทียบ: สมาชิกสาขาตัวเอง และเจ้าของ ยังเสนอได้พร้อมชื่อ", !!okA.proposalId && okA.summary.includes("ลูกค้าสาขาเอ") && !!okO.proposalId && okO.summary.includes(`ลูกค้าลับ${rand}`), [okA, okO]);
    const kMem = await mkKey([...SC.MEMBER_SCOPE_KEYS], MEM);
    const kOut = await tool(kMem.raw, "member_set_tags", { customerId: b.id, add: ["x"] });
    // ORACLE-EDIT (รวมสาขาซ่อน AI · H2-R3b): คำตอบถึงคีย์ไม่มีชื่อที่ได้จากการค้นรหัส — ชื่ออยู่บนการ์ดที่เจ้าของร้านอ่าน
    const kRow = await P.aiProposal.findFirst({ where: { tenantId: T, kind: "member.members.setTags", conversationId: { startsWith: "k~" } }, orderBy: { createdAt: "desc" } });
    chk("5.3", "คีย์ API (เห็นทั้งร้าน) เสนอได้ · คำตอบไม่มีชื่อ · การ์ดมีชื่อ", /proposalId/.test(kOut) && !kOut.includes(`ลูกค้าลับ${rand}`) && kOut.includes(kRow?.id ?? "-") && kRow.summary.includes(`ลูกค้าลับ${rand}`), [kOut, kRow]);

    // บัญชี: คนที่ทำรายการได้แต่ดูเอกสาร/ผู้ติดต่อฝั่งนั้นไม่ได้
    const ACC = await mkSys("ACCOUNT");
    const vendor = await P.accountContact.create({ data: { tenantId: T, systemId: ACC, name: `ผู้ขายลับ${rand}`, kind: "VENDOR" } });
    const bill = await P.accountDocument.create({ data: { tenantId: T, systemId: ACC, docType: "EXPENSE", direction: "IN", docNo: `EXP-${rand}`, contactId: vendor.id, grandTotal: 987654321, status: "DRAFT" } });
    const ops = (await import("@/lib/ai/account-ops" as string)) as Any;
    const sale = { role: "STAFF", unitAccess: ["*"], permissions: { "account.doc.create": true, "account.doc.view": true, "account.doc.void": true, "account.doc.issue": true } };
    const runAcc = (m: Any, uid: string | null, name: string, args: Any) => ops.runAccountTool(T, name, args, { systemId: ACC, viewer: m, askerUserId: uid });
    const v1 = await runAcc(sale, VIEW.userId, "account_void_document", { documentId: bill.id, reason: "ลองดูว่าเห็นอะไร" });
    const v2 = await runAcc(sale, VIEW.userId, "account_void_document", { documentId: ghost, reason: "ลองดูว่าเห็นอะไร" });
    const v3 = await runAcc(sale, VIEW.userId, "account_create_document", { type: "QUOTATION", contactId: vendor.id, lines: [{ name: "ก", qty: 1, unitPriceSatang: 100 }] });
    const all = JSON.stringify([v1, v3]);
    chk("5.4", "บัญชี: เอกสารฝั่งรายจ่าย/ผู้ติดต่อที่ผู้ถามดูไม่ได้ → ไม่มีเลข ชื่อ ยอด · เอกสารเหมือนไม่มีจริง", v1.mode === "error" && JSON.stringify(v1) === JSON.stringify(v2) && !(v3.summary ?? "").includes(rand) && !all.includes("9,876,543"), [v1, v2, v3]);
    const vO = await runAcc({ role: "OWNER", unitAccess: ["*"], permissions: {} }, OWNER.userId, "account_void_document", { documentId: bill.id, reason: "ยกเลิกจริง ๆ" });
    chk("5.5", "ตัวเทียบ: เจ้าของเห็นเลข ผู้ติดต่อ และยอดในสรุปเหมือนเดิม", vO.mode === "propose" && vO.summary.includes(`EXP-${rand}`) && vO.summary.includes(`ผู้ขายลับ${rand}`) && vO.summary.includes("9,876,543"), vO);

    // CRM: ค่าคอมของดีลที่มองไม่เห็น
    const CRM = await mkSys("CRM", { crm: { uiVersion: 2, bridgesEnabled: true } });
    const comm = await P.crmCommission.create({ data: { tenantId: T, systemId: CRM, dealId: "ดีลลับ", ruleId: "r", userId: OWNER.userId, amountSatang: BigInt(7654321), basisSatang: BigInt(1), basis: (await import("@prisma/client")).CrmCommissionBasis ? Object.values(((await import("@prisma/client")) as Any).CrmCommissionBasis)[0] : "WON", periodKey: "2026-12" } });
    const crmT = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
    const APP = await mkUser("app", "STAFF", on("crm.commission.approve", "crm.commission.view", "crm.deal.read"));
    const run = (w: Any, id: string) => crmT.runCrmTool({ tenantId: T, systemId: CRM, ...w }, "crm_approve_commission", { commissionId: id });
    const [c1, c2, c3] = [await run(APP, comm.id), await run(APP, ghost), await run(OWNER, comm.id)];
    chk("5.6", "CRM: ค่าคอมของดีลที่มองไม่เห็น = เหมือนไม่มีจริง ไม่มียอด · เจ้าของเห็นยอด", c1.mode === "error" && JSON.stringify(c1) === JSON.stringify(c2) && c3.mode === "propose" && c3.summary.includes("76,543.21"), [c1, c2, c3]);
  });

  // ═══ R1-6 รายชื่อยกเว้น ═══
  await section("6", async () => {
    const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry" as string)) as Any;
    const { ACCOUNT_OPS } = (await import("@/lib/modules/account/api/registry" as string)) as Any;
    const mt = (await import("@/lib/mcp/tools" as string)) as Any;
    const listed = await rpc(tOwner, "tools/list", {});
    const called = await tool(tOwner, "review_summary", {});
    chk("6.1", "สรุปรีวิวด้วยโมเดลของเรา: ไม่อยู่ในรายการ MCP และเรียกไม่ได้ · โค้ดและเครื่องมือในแอปยังอยู่", !listed.includes('"review_summary"') && /not_for_mcp|เฉพาะใน/.test(called) && mt.MCP_EXCLUDED_TOOLS.has("review_summary") && MEMBER_OPS.some((o: Any) => o.id === "reviews.summary" && o.tool), called);
    const mop = MEMBER_OPS.find((o: Any) => o.id === "points.settings.get");
    chk("6.2", "ตั้งค่าแต้ม (อ่านที่สร้างแถวเริ่มต้น) = ชั้น 2 ประกาศแล้ว ไม่พึ่งรายชื่อ", tierOf(mop) === 2 && !LEGACY_READ_TOOLS.member.has("points.settings.get") && !needsProposal("member", mop));
    const lw = ACCOUNT_OPS.find((o: Any) => o.id === "documents.legal-warnings");
    const ACC = (await P.appSystem.findFirst({ where: { tenantId: T, type: "ACCOUNT" } })).id as string;
    const inv = await P.accountDocument.create({ data: { tenantId: T, systemId: ACC, docType: "TAX_INVOICE", docNo: null, grandTotal: 107000, vatAmount: 7000, status: "DRAFT", lines: { create: [] } } }).catch(() => P.accountDocument.create({ data: { tenantId: T, systemId: ACC, docType: "INVOICE", grandTotal: 107000, status: "DRAFT" } }));
    const fence = (await import("@/lib/ai/account-fence" as string)) as Any;
    const warn = await fence.knownWarningsOf("documents.issue", { id: inv.id }, T, ACC);
    chk("6.3", "คำเตือนกฎหมายก่อนออกเอกสาร: ชั้น 1 และรั้วบัญชี (เรียกด้วยผู้ช่วยภายใน) ยังได้คำเตือน", tierOf(lw) === 1 && !LEGACY_READ_TOOLS.account.has("documents.legal-warnings") && warn.length > 0, warn);
    const doc = await P.accountDocument.findFirst({ where: { tenantId: T, docNo: `EXP-${rand}` } });
    const ops = (await import("@/lib/ai/account-ops" as string)) as Any;
    const st = ACCOUNT_OPS.find((o: Any) => o.id === "documents.send-status");
    const renderOf = (id: string, data: Any) => JSON.stringify(ops.renderToolResult(ACCOUNT_OPS.find((o: Any) => o.id === id), { data }));
    const LINK = `https://shark.in.th/d/${rand}secret`;
    const r1 = renderOf("documents.send-status", { ok: true, publicUrl: LINK, link: { url: LINK }, sends: [{ id: "s", body: `เปิดดูที่ ${LINK} ได้เลย` }] });
    const r2 = renderOf("documents.send-preview", { subject: "ใบแจ้งหนี้", body: `สวัสดีค่ะ ${LINK}`, html: `<a href="${LINK}">เปิด</a>` });
    const { userActor } = ops;
    const person = await runOpAsActor(st, userActor(T, ACC, { role: "OWNER", unitAccess: ["*"], permissions: {} }, OWNER.userId), { input: {}, params: { id: doc.id }, requestId: TAG }).then((r: Any) => r.data, (e: Any) => e);
    chk("6.4", "สถานะ/ตัวอย่างการส่งเอกสาร: ผู้ช่วยไม่เห็นลิงก์สาธารณะ แต่ยังเห็นข้อความ · คำสั่งเดิมไม่เปลี่ยน", !r1.includes("secret") && !r2.includes("secret") && r2.includes("สวัสดีค่ะ") && tierOf(st) === 1 && !LEGACY_READ_TOOLS.account.has("documents.send-preview") && !(person instanceof Error), [r1, r2, String(person)]);

    // คำสั่งในรายชื่อยกเว้นไม่เขียนฐาน — นับแถวจริงก่อน/หลัง ไม่ใช่ดูจากชื่อ
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t) && t !== "AuditLog"); // งานบุคคลจดว่าใครเปิดดูเงินเดือนโดยตั้งใจ (บันทึกการดู ไม่ใช่การเปลี่ยนข้อมูล)
    const count = async () => new Map(((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t, count(*)::int AS n FROM "${t}" WHERE "tenantId" = '${T}'`).join(" UNION ALL "))) as Any[]).map((r) => [r.t as string, r.n as number]));
    const regs: Record<string, Any[]> = {};
    for (const m of Object.keys(LEGACY_READ_TOOLS)) regs[m] = ((await import(`@/lib/modules/${m}/api/registry` as string)) as Any)[`${m.toUpperCase()}_OPS`];
    const sys: Record<string, string> = {};
    for (const t of ["ACCOUNT", "CRM", "HR", "KANBAN", "MEMBER", "POS"]) sys[t.toLowerCase()] = (await P.appSystem.findFirst({ where: { tenantId: T, type: t }, orderBy: { createdAt: "asc" } }))!.id;
    const wrote: string[] = [];
    let ran = 0;
    let total = 0;
    const one = async (m: string, name: string) => JSON.parse(await runTool({ tenantId: T, actor: member(OWNER), systemId: sys[m], conversationId: `u~${OWNER.userId}~${rand}` }, name, {}));
    for (const [m, list] of Object.entries(LEGACY_READ_TOOLS) as [string, Set<string>][]) {
      const names = [...list].map((id) => regs[m]!.find((o) => o.id === id)).filter((o) => o && !mt.MCP_EXCLUDED_TOOLS.has(o.tool.name)).map((o: Any) => ({ id: o.id as string, name: o.tool.name as string }));
      total += names.length;
      for (let i = 0; i < names.length; i += 12) {
        const part = names.slice(i, i + 12);
        const before = await count();
        for (const x of part) if (!(await one(m, x.name)).error) ran += 1;
        const after = await count();
        const grew = [...after].filter(([t, n]) => n !== before.get(t));
        if (grew.length === 0) continue;
        for (const x of part) { await P.pointSettings.deleteMany({ where: { tenantId: T } }); const b0 = await count(); await one(m, x.name); const a0 = await count(); const d = [...a0].filter(([t, n]) => n !== b0.get(t)).map(([t]) => t); if (d.length > 0) wrote.push(`${m}:${x.id} → ${d.join(",")}`); }
        wrote.push(`${m} ชุด ${part.map((x) => x.id).join(" ")} → ${grew.map(([t, n]) => `${t}${n - (before.get(t) ?? 0) > 0 ? "+" : ""}${n - (before.get(t) ?? 0)}`).join(",")}`);
      }
    }
    chk("6.5", `เครื่องมืออ่านในรายชื่อยกเว้น (ตอบสำเร็จโดยไม่ต้องมีพารามิเตอร์ ${ran}/${total}) ไม่เพิ่ม/ลบแถวใดของร้าน รวมตารางเครดิต AI (นอกจากบันทึกการดูใน AuditLog)`, wrote.length === 0 && ran > 100, wrote);
  });

  // ═══ R1-7 ตารางชั้น + ตัวตรวจ ═══
  await section("7", async () => {
    const plain = new Set(["linkedCard", "dormRepairCard", "outboundEffect"]); // การ์ดธรรมดาในบอร์ดที่ไม่มีผลต่อเนื่อง (B2d · B2-R3)
    const t = (id: string, input: Any) => tierOf(kop(id), { input, cleared: plain });
    chk("7.1", "ย้อนไม่จริง = ชั้น 3: งานประจำ · แก้ความเห็น · สร้าง/กู้บอร์ด · แก้ชื่อหรือรายละเอียดการ์ด · สร้างการ์ดที่สร้างป้ายใหม่", t("cards.recurrence.set", { rule: null }) === 3 && t("comments.update", { body: "x" }) === 3 && t("boards.create", { name: "x" }) === 3 && t("boards.restore", {}) === 3 && t("cards.update", { title: "x" }) === 3 && t("cards.update", { description: null }) === 3 && t("cards.create", { columnId: "c", title: "x", labels: ["ด่วน"] }) === 3);
    chk("7.2", "ตัวเทียบ: แก้แค่วัน · สร้างการ์ดธรรมดา = ชั้น 2", t("cards.update", { dueAt: null }) === 2 && t("cards.create", { columnId: "c", title: "x" }) === 2);
    const { riskProblems } = (await import("@/lib/api/risk-problems" as string)) as Any;
    const o = (id: string, kind: string) => ({ id, kind, method: "POST", path: `/${id}`, action: "a", summary: id, label: id, test: "x", handler: async () => ({}) });
    const imm = { row: "a:1 b", input: "", test: "qc-x.mts#a", review: "ledger/x" };
    const probs = (undo: Any, backTier: number) => riskProblems({ name: "x", ops: [o("w", "write"), o("back", "danger"), o("back2", "danger")], table: { immediateReady: "x", rows: { w: { tier: 2, why: "x", undo, immediate: imm }, back: { tier: backTier, why: "x" }, back2: { tier: 3, why: "x" } } }, complete: true, open: new Set(["w"]), undoableKinds: new Set(["x.w"]), evidenceOk: () => true });
    chk("7.3", "ตัวตรวจ: ทำทันทีได้โดยที่คำสั่งย้อนทุกตัวเป็นชั้น 4 = แดง · มีตัวหนึ่งต่ำกว่า = ผ่าน", probs("back", 4).some((p: string) => p.includes("ชั้น 4")) && probs("back", 3).length === 0 && probs(["back", "back2"], 4).length === 0, [probs("back", 4), probs("back", 3)]);
  });

  // ═══ R1-8 ข้อมูลอ่อนไหวในคำสั่งอ่าน ═══
  await section("8", async () => {
    chk("8.1", "อ่านที่คืนลิงก์ไฟล์สาธารณะหรืออีเมลพนักงาน = ชั้น 3 จนกว่าจะปิดบัง", ["attachments.list", "cards.get", "boards.members.list"].every((id) => tierOf(kop(id)) === 3));
    const S = await board("งานส่วนตัวของเจ้าของ", "PRIVATE");
    const c = await mkCard(`งานลับเจ้าของ${rand}`, S.todo);
    await P.kanbanCard.update({ where: { id: c.id }, data: { assigneeUserId: OWNER.userId } });
    const person = kops.userActor(T, KB, { role: "STAFF", unitAccess: ["*"], permissions: VIEW.permissions }, VIEW.userId);
    const run = (a: Any, userId?: string) => runOpAsActor(kop("my-tasks"), a, { input: userId ? { userId } : {}, requestId: TAG }).then((r: Any) => JSON.stringify(r.data), (e: Any) => e.code);
    const agent = { ...person, via: "assistant" };
    chk("8.2", "งานของคนอื่น: ผู้ช่วยขอด้วยรหัสคนอื่น = ปฏิเสธ · ของตัวเองได้", (await run(agent, OWNER.userId)) === "forbidden" && (await run(agent, VIEW.userId)).startsWith("{") && (await run(agent)).startsWith("{"), await run(agent, OWNER.userId));
  });

  // ═══ R1-10 งานจากแชท ═══
  await section("10", async () => {
    const CH = await mkSys("CHAT");
    const contact = await P.chatContact.create({ data: { tenantId: T, systemId: CH, channel: "LINE", externalUserId: TAG, displayName: `คุณลูกค้า${rand}` } });
    const conv = await P.chatConversation.create({ data: { tenantId: T, systemId: CH, channel: "LINE", contactId: contact.id, status: "OPEN" } });
    await P.chatMessage.create({ data: { tenantId: T, systemId: CH, conversationId: conv.id, direction: "IN", type: "TEXT", body: "ขอราคา", createdAt: new Date() } });
    const { setIntegrations } = (await import("@/lib/modules/kanban/integrations" as string)) as Any;
    const set = (v: Any) => setIntegrations({ tenantId: T, systemId: KB, actorUserId: OWNER.userId }, { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, { openTaskFromChat: v });
    const S = await board(`ปลายทางลับ${rand}`, "PRIVATE");
    const withChat = await connect(EDIT, ["tasks", "chat"]);
    const noChat = await connect(EDIT, ["tasks"]);
    const ask = (tk: string, x: Any = {}) => tool(tk, "kanban_card_from_chat", { conversationId: conv.id, ...x });
    await set({ enabled: false });
    const offText = await ask(withChat);
    await set({ enabled: true, boardId: S.id, columnId: S.todo });
    const hiddenText = await ask(withChat);
    chk("10.1", "บอร์ดปลายทางที่มองไม่เห็น ตอบข้อความเดียวกับยังไม่เปิดใช้ ⇒ ไม่บอกว่ามีบอร์ดลับ และไม่มีข้อเสนอ", offText === hiddenText && !/proposalId/.test(hiddenText) && !hiddenText.includes(rand), [offText, hiddenText]);
    const okV = await ask(withChat, { boardName: "เปิด" });
    const lst = await rpc(noChat, "tools/list", {});
    const no = await ask(noChat, { boardName: "เปิด" });
    chk("10.2", "การเชื่อมที่ไม่ได้ติ๊กแชท: ไม่เห็นและเรียกเครื่องมือนี้ไม่ได้ (ไม่ได้ชื่อลูกค้า/เนื้อแชท)", !lst.includes("kanban_card_from_chat") && lst.includes("kanban_create_card") && !no.includes(rand) && !/proposalId/.test(no), no);
    chk("10.3", "ตัวเทียบ: ติ๊กแชทแล้วและบอร์ดที่มองเห็น → เสนอได้", /proposalId/.test(okV), okV);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-b2-r1")).slice(0, 2).join(" ")}` : String(e));
} finally {
  await new Promise((r) => setTimeout(r, 1500));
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
console.log(`\n===== QC B2-R1 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
