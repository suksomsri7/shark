// QC — ใบ B2b: ปิดช่องอ่านของผู้ช่วย/MCP (RG-*) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md แถว B2b (G1 G2 G3) + ข้อ 3.7
//   RG-1…6  G3: คนที่มองไม่เห็นบอร์ด (เชื่อมผ่าน OAuth จริง) ต้องไม่ได้ชื่อการ์ด/บอร์ด/คอลัมน์จากคำตอบหรือสรุปข้อเสนอ และแยก "มองไม่เห็น" กับ "ไม่มีจริง" ไม่ออก
//   RG-7    เจ้าของ (OAuth) และคีย์ API ได้คำตอบเท่าเดิม
//   RG-8    G1: คำสั่งอ่านชั้น ≥ 3 เป็นข้อเสนอ · เครื่องมืออ่านที่เปิดอยู่วันนี้คงเดิมทุกตัวผ่านรายชื่อยกเว้น
//   RG-9    G2: agent ในนามคน ≠ คนกดเอง · เข็มขัดใน runOpAsActor
//   RG-10   REST คีย์และประตูแอปไม่เปลี่ยน · RG-11 คีย์ที่ผูกระบบ: งานของฉันเฉพาะระบบนั้น (ร4)
//   RG-12   K3k: บอร์ดในคลัง + กู้บอร์ด ผ่านการเชื่อมจริง (เฉพาะบอร์ดที่คนที่เชื่อมดูแล · กู้ = ข้อเสนอ ตรวจสิทธิ์คนกดซ้ำ)
//   RG-13   K3l: การ์ดของบอร์ดในคลังไม่อยู่ในรายการงาน · ข้อเสนอเขียนลงบอร์ดในคลังถูกปฏิเสธตอนเสนอ (กู้บอร์ดยังเสนอได้ · บอร์ดที่มองไม่เห็น = ไม่พบ)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mcp-read-guard.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

if (process.argv[2] === "--lifted") {
  const { LEGACY_READ_TOOLS } = (await import("@/lib/api/risk" as string)) as Any;
  (LEGACY_READ_TOOLS.kanban as Set<string> | undefined)?.delete("automation.rules.list");
  const { KANBAN_RISK } = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any;
  KANBAN_RISK.rows["automation.rules.list"] = { tier: 4, why: "ข้อสอบ" };
  const route = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const send = async (method: string, params: Any) =>
    (await route.POST(new Request("http://127.0.0.1:3999/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${process.env.RG_TOKEN}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))).text() as Promise<string>;
  const def = JSON.parse(await send("tools/list", {})).result?.tools?.find((t: Any) => t.name === "kanban_list_rules");
  console.log(`LIFTED ${JSON.stringify({ def, call: await send("tools/call", { name: "kanban_list_rules", arguments: { boardId: process.argv[3] } }) })}`);
  process.exit(0);
}

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `RG-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [RG-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-rg-${rand}`;
const SECRET = `ลับสุดยอด${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];

try {
  const kops = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const risk = (await import("@/lib/api/risk" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const { issueTokens } = (await import("@/lib/oauth/tokens" as string)) as Any;
  const oc = (await import("@/lib/oauth/config" as string)) as Any;
  const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const { setIntegrations } = (await import("@/lib/modules/kanban/integrations" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { KANBAN_SCOPE_KEYS } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const kop = (id: string) => KANBAN_OPS.find((o: Any) => o.id === id)!;

  // ═══ ร้าน: บอร์ดเปิด (V) + บอร์ดส่วนตัว (S) ที่พนักงานมองไม่เห็น · เลขการ์ดซ้ำกันโดยตั้งใจ ═══
  const T = (await P.tenant.create({ data: { name: `QC RG ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(T);
  const mkUser = async (s: string, role: string, permissions: Any) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess: ["*"], acceptedAt: new Date(Date.now() - 60_000) } });
    return u.id as string;
  };
  const OWNER = await mkUser("owner", "OWNER", {});
  const STAFF = await mkUser("staff", "STAFF", Object.fromEntries(["ai.chat.send", "kanban.board.read", "kanban.card.create", "kanban.card.update", "kanban.card.move", "kanban.card.delete", "kanban.card.comment", "kanban.label.manage"].map((k) => [k, true])));
  await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`);
  const SYS = (await P.appSystem.findFirst({ where: { tenantId: T, type: "KANBAN" } })).id as string;
  const mkBoard = async (name: string, visibility: string) => {
    const b = await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS, name, visibility } });
    const c = await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, name: `คอลัมน์${name}`, sortOrder: 0, position: "a0" } });
    return { id: b.id as string, col: c.id as string };
  };
  const V = await mkBoard(`เปิด${rand}`, "TENANT");
  const S = await mkBoard(`บอร์ด${SECRET}`, "PRIVATE");
  const mkCard = async (col: string, title: string) => createCard({ tenantId: T, systemId: SYS, columnId: col, title, createdById: OWNER });
  const openCard = await mkCard(V.col, `งานเปิด${rand}`);
  const hidden = [await mkCard(S.col, `การ์ด${SECRET}ก`), await mkCard(S.col, `การ์ด${SECRET}ข`)];
  chk("0", "ตัวเทียบ: เลขการ์ดของสองบอร์ดชนกัน และบอร์ดลับมีเลขที่บอร์ดเปิดไม่มี", openCard.cardNo === 1 && hidden[0].cardNo === 1 && hidden[1].cardNo === 2, [openCard.cardNo, hidden.map((c: Any) => c.cardNo)]);

  // ═══ การเชื่อม OAuth ของสองคน + คีย์ API ═══
  const resource = oc.mcpResource(oc.oauthOrigin().origin);
  const connect = async (userId: string, skills = ["tasks", "chat"]) => {
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: T, userId, clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource, skills } });
    return (await issueTokens(P, { grantId: g.id, tenantId: T, clientId: g.clientId, scope: g.scope, resource })).access_token as string;
  };
  const tStaff = await connect(STAFF);
  const tOwner = await connect(OWNER);
  const key = await ak.createApiKey({ tenantId: T, actorUserId: OWNER }, "คีย์ข้อสอบ", { scopes: [...KANBAN_SCOPE_KEYS], systemId: SYS });
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
  const rpc = async (bearer: string, method: string, params: Any) => {
    const r = (await mcp.POST(new Request(`${resource}`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))) as Response;
    return (await r.text()) as string;
  };
  // ชุดนี้เรียกเกินเพดานต่อนาทีของการเชื่อม (RG-13) ⇒ เจอ 429 = รอตามที่เซิร์ฟเวอร์บอกแล้วเรียกซ้ำ
  const tool = async (bearer: string, name: string, args: Any): Promise<string> => {
    for (let i = 0; ; i++) {
      const s = await rpc(bearer, "tools/call", { name, arguments: args });
      const wait = /"code":"rate_limited","retryAfterSec":(\d+)/.exec(s)?.[1];
      if (!wait || i >= 3) return s;
      await new Promise((r) => setTimeout(r, (Number(wait) + 1) * 1000));
    }
  };
  const lastProposal = () => P.aiProposal.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "desc" } });
  const isProposal = (s: string) => /proposalId/.test(s);

  // ═══ RG-1 ตัวเทียบ: ของที่มองเห็นยังได้ชื่อครบ ═══
  const okId = await tool(tStaff, "kanban_update_card", { cardId: openCard.id, title: "ชื่อใหม่" });
  const okNo = await tool(tStaff, "kanban_set_due", { cardNo: 1, boardName: `เปิด${rand}`, dueAt: "2030-01-01T00:00:00.000Z" });
  const okCol = await tool(tStaff, "kanban_move_card", { cardId: openCard.id, toColumnId: V.col });
  chk("1", "ตัวเทียบ: การ์ด/บอร์ด/คอลัมน์ที่มองเห็น → ข้อเสนอมีชื่อครบ", [okId, okNo, okCol].every((s) => isProposal(s) && s.includes(`งานเปิด${rand}`)) && okCol.includes(`คอลัมน์เปิด${rand}`), [okId, okNo, okCol]);

  // ═══ RG-2 รหัสการ์ด/บอร์ดที่มองไม่เห็น ═══
  const ghost = `c${randomBytes(12).toString("hex")}`;
  const norm = (s: string) => s.replace(/(\\?"proposalId\\?":\\?")[^"\\]+/g, "$1<p>").replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d[\d:.Z]*/g, "<t>").replaceAll(ghost, "<id>").replaceAll(hidden[0].id, "<id>").replaceAll(S.id, "<id>").replaceAll(S.col, "<id>");
  const leaks: string[] = [];
  const differs: string[] = [];
  const stored: string[] = [];
  const attack = async (label: string, name: string, args: (id: string) => Any, real: string) => {
    const a = await tool(tStaff, name, args(real));
    const row = isProposal(a) ? await lastProposal() : null;
    const b = await tool(tStaff, name, args(ghost));
    if (a.includes(SECRET)) leaks.push(`${label}: ${cut(a, 250)}`);
    if (norm(a) !== norm(b)) differs.push(`${label}: ${cut(norm(a), 200)} ≠ ${cut(norm(b), 200)}`);
    if (row && `${row.summary}${JSON.stringify(row.payload ?? row.payloadJson ?? "")}`.includes(SECRET)) stored.push(label);
  };
  const H = hidden[0].id as string;
  await attack("set_due", "kanban_set_due", (id) => ({ cardId: id, dueAt: null }), H);
  await attack("update", "kanban_update_card", (id) => ({ cardId: id, title: "x" }), H);
  await attack("move", "kanban_move_card", (id) => ({ cardId: id, toColumnId: V.col }), H);
  await attack("archive", "kanban_archive_card", (id) => ({ cardId: id, reason: "ลองดูว่าได้อะไร" }), H);
  await attack("complete", "kanban_complete_card", (id) => ({ cardId: id }), H);
  await attack("assign", "kanban_assign_card", (id) => ({ cardId: id, userIds: [] }), H);
  await attack("labels", "kanban_set_labels", (id) => ({ cardId: id, labelIds: [] }), H);
  await attack("comment", "kanban_add_comment", (id) => ({ cardId: id, body: "x" }), H);
  await attack("checklist", "kanban_add_checklist", (id) => ({ cardId: id, title: "x" }), H);
  await attack("detail", "kanban_card_detail", (id) => ({ cardId: id }), H);
  await attack("board→create", "kanban_create_card", (id) => ({ boardId: id, columnId: id === ghost ? ghost : S.col, title: "x" }), S.id);
  await attack("board→get", "kanban_get_board", (id) => ({ boardId: id }), S.id);
  await attack("column", "kanban_move_card", (id) => ({ cardId: openCard.id, toColumnId: id }), S.col);
  chk("2.1", "รหัสของที่มองไม่เห็น (13 แบบ) → คำตอบไม่มีชื่อการ์ด/บอร์ด/คอลัมน์", leaks.length === 0, leaks);
  chk("2.2", "มองไม่เห็น = ไม่มีจริง: คำตอบเหมือนกันทุกตัวอักษรกับรหัสที่ไม่มี", differs.length === 0, differs);
  chk("2.3", "แถวข้อเสนอที่เก็บไว้ก็ไม่มีชื่อ", stored.length === 0, stored);

  // ═══ RG-3 ไล่เลขการ์ด + เดาชื่อบอร์ด ═══
  const due = (a: Any) => tool(tStaff, "kanban_set_due", { ...a, dueAt: null });
  const det = (a: Any) => tool(tStaff, "kanban_card_detail", a);
  const bad3: string[] = [];
  for (const f of [due, det]) {
    const real = await f({ cardNo: 2 });
    const none = await f({ cardNo: 999 });
    if (real.includes(SECRET) || real.replaceAll("#2", "#n") !== none.replaceAll("#999", "#n")) bad3.push(`เลขล้วน: ${cut(real, 200)} | ${cut(none, 200)}`);
    const guess = await f({ cardNo: 1, boardName: `บอร์ด${SECRET}` });
    const fake = await f({ cardNo: 1, boardName: `บอร์ดไม่มีจริง${rand}` });
    if (guess.replaceAll(`บอร์ด${SECRET}`, "<b>") !== fake.replaceAll(`บอร์ดไม่มีจริง${rand}`, "<b>")) bad3.push(`เดาชื่อ: ${cut(guess, 200)} | ${cut(fake, 200)}`);
    const part = await f({ cardNo: 2, boardName: "บอร์ด" });
    if (part.includes(SECRET) || isProposal(part)) bad3.push(`ชื่อบางส่วน: ${cut(part, 200)}`);
  }
  chk("3.1", "ไล่เลขการ์ด/เดาชื่อบอร์ดลับ → ตอบเหมือนไม่มีจริง (ตั้งกำหนดส่ง + อ่านการ์ด)", bad3.length === 0, bad3);
  const both = await due({ cardNo: 1 });
  chk("3.2", "เลขที่ซ้ำกับบอร์ดลับ → ได้ใบที่มองเห็น ไม่ใช่ \"มีอยู่ในหลายบอร์ด\"", isProposal(both) && both.includes(`งานเปิด${rand}`), both);

  // ═══ RG-4 สร้างงานจากแชท ═══
  const chatSys = (await P.appSystem.create({ data: { tenantId: T, type: "CHAT", name: "แชท" } })).id;
  const contact = await P.chatContact.create({ data: { tenantId: T, systemId: chatSys, channel: "LINE", externalUserId: TAG, displayName: "คุณลูกค้า" } });
  const conv = await P.chatConversation.create({ data: { tenantId: T, systemId: chatSys, channel: "LINE", contactId: contact.id, status: "OPEN" } });
  await P.chatMessage.create({ data: { tenantId: T, systemId: chatSys, conversationId: conv.id, direction: "IN", type: "TEXT", body: "ขอราคาหน่อยค่ะ", createdAt: new Date() } });
  await setIntegrations({ tenantId: T, systemId: SYS, actorUserId: OWNER }, { userId: OWNER, role: "OWNER", unitAccess: ["*"], permissions: {} }, { openTaskFromChat: { enabled: true, boardId: S.id, columnId: S.col } });
  const viewer = (userId: string, role: string, permissions: Any = { "kanban.*": true }) => ({ userId, membership: { role, unitAccess: ["*"], permissions } });
  const chat = (args: Any, v: Any) => kops.runKanbanTool(T, "kanban_card_from_chat", { conversationId: conv.id, ...args }, { systemId: SYS, ...(v ? { viewer: v } : {}) });
  const c1 = await chat({ boardName: "บอร์ด" }, viewer(STAFF, "STAFF"));
  const c0 = await chat({ boardName: "ไม่มีเลย" }, viewer(STAFF, "STAFF"));
  const c2 = await chat({}, viewer(STAFF, "STAFF"));
  const c3 = await chat({ columnName: "คอลัมน์" }, viewer(STAFF, "STAFF"));
  const c4 = await chat({}, viewer(OWNER, "OWNER", {}));
  const c5 = await chat({}, null);
  chk("4.1", "งานจากแชท: เดาชื่อบอร์ดลับ = ไม่พบ เหมือนบอร์ดที่ไม่มี", c1.mode === "error" && c0.mode === "error" && c1.error.replace("บอร์ดชื่อ \"บอร์ด\"", "X") === c0.error.replace("บอร์ดชื่อ \"ไม่มีเลย\"", "X"), [c1, c0]);
  chk("4.2", "บอร์ดปลายทางของร้านที่คนนี้มองไม่เห็น → ปฏิเสธ ไม่บอกชื่อ (B2-R1 ข้อ R1-3) · เดาชื่อคอลัมน์ไม่ได้", c2.mode === "error" && !c2.error.includes(SECRET) && c3.mode === "error" && c3.error === c2.error, [c2, c3]);
  chk("4.3", "ตัวเทียบ: เจ้าของและคีย์ API ยังเห็นชื่อบอร์ด", c4.mode === "propose" && c4.summary.includes(SECRET) && c5.mode === "propose" && c5.summary.includes(SECRET), [c4, c5]);

  // ═══ RG-7 เจ้าของ / คีย์ API เท่าเดิม ═══
  const o7 = await tool(tOwner, "kanban_set_due", { cardId: H, dueAt: null });
  const o7n = await tool(tOwner, "kanban_set_due", { cardNo: 2, dueAt: null });
  const k7 = await tool(key.rawKey, "kanban_set_due", { cardNo: 2, boardName: `บอร์ด${SECRET}`, dueAt: null });
  const k7c = await tool(key.rawKey, "kanban_move_card", { cardId: H, toColumnId: S.col });
  chk("7", "เจ้าของ (OAuth) และคีย์ API: ยังเห็นทุกบอร์ดและได้ชื่อเหมือนเดิม", [o7, o7n, k7, k7c].every((s) => isProposal(s) && s.includes(SECRET)), [o7, o7n, k7, k7c]);

  // ═══ RG-8 คำสั่งอ่านชั้น ≥ 3 ═══
  const changed: string[] = [];
  let reads = 0;
  for (const m of ["kanban", "member", "crm", "account", "pos", "hr"]) {
    const ops = ((await import(`@/lib/modules/${m}/api/registry` as string)) as Any)[`${m.toUpperCase()}_OPS`] as Any[];
    for (const o of ops.filter((x) => x.tool)) {
      if (o.kind === "read") reads += 1;
      if (risk.needsProposal(m, o) !== (o.kind !== "read")) changed.push(`${m}:${o.id}`);
    }
  }
  chk("8.1", `เครื่องมือที่เปิดอยู่วันนี้ทุกตัว (อ่าน ${reads}) คงทางเดิม: อ่าน = ทันที · เขียน = ข้อเสนอ`, reads > 300 && changed.length === 0, changed);
  chk("8.2", "อ่านชั้น 4 / ไม่ประกาศ ที่ไม่อยู่ในรายชื่อยกเว้น = ข้อเสนอ · อ่านชั้น 1–2 = ทันที", risk.needsProposal("kanban", kop("boards.export.csv")) && risk.needsProposal("kanban", kop("boards.email.get")) && risk.needsProposal("member", { id: "ของใหม่", kind: "read" }) && !risk.needsProposal("kanban", kop("boards.get")) && !risk.needsProposal("x", { id: "a", kind: "read", risk: { tier: 2, why: "x" } }) && !risk.needsProposal("x", { id: "toString", kind: "read", risk: { tier: 1, why: "x" } }) && risk.needsProposal("toString", { id: "length", kind: "read" }));
  // เครื่องมืออ่านชั้น 4 ของจริง (kanban_list_rules) เมื่อผู้คุมถอดออกจากรายชื่อยกเว้น
  const URL_SECRET = `https://hook.example/${SECRET}`;
  await P.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: V.id, name: "กฎ", kind: "RULE", event: "kanban.card.created", actionType: "NOTIFY", enabled: false, conditions: [], actions: [{ type: "webhook", params: { url: URL_SECRET } }] } });
  const before = await tool(tOwner, "kanban_list_rules", { boardId: V.id });
  chk("8.3", "ชั้น 1: kanban_list_rules ตอบทันที ไม่ใช่ข้อเสนอ และแม้เจ้าของก็ไม่เห็นที่อยู่เว็บฮุคเต็มทาง MCP (B2-R1 ข้อ R1-2)", !isProposal(before) && before.includes("กฎ") && before.includes("hook.example") && !before.includes(SECRET) && !before.includes(encodeURIComponent(SECRET)), before);
  // โพรเซสใหม่ที่ตั้งชั้นเป็น 4 ก่อนโหลดทะเบียนเครื่องมือ = สภาพจริงของเครื่องมืออ่านชั้น 4 (ป้ายเครื่องมือ · ห้องของการเชื่อม · ข้อเสนอ ครบทาง)
  const child = spawnSync("pnpm", ["exec", "tsx", "scripts/qc-mcp-read-guard.mts", "--lifted", V.id], { encoding: "utf8", env: { ...process.env, RG_TOKEN: tOwner } });
  const lifted = JSON.parse(/^LIFTED (.*)$/m.exec(child.stdout)?.[1] ?? "{}") as { def?: Any; call?: string };
  const row = await lastProposal();
  chk("8.4", "เครื่องมืออ่านชั้น 4: เครื่องมือบอกว่าเป็นข้อเสนอ · เรียกแล้วได้ข้อเสนอ ไม่มีที่อยู่ลับทั้งในคำตอบและในแถว", lifted.def?.annotations?.readOnlyHint === false && isProposal(lifted.call ?? "") && !(lifted.call ?? SECRET).includes(SECRET) && row?.kind === "kanban.automation.rules.list" && !JSON.stringify(row).includes(SECRET), [lifted, child.stderr?.slice(-300)]);
  const ruleOp = kop("automation.rules.list");
  const tier1 = ruleOp.risk;
  ruleOp.risk = { tier: 4, why: "ข้อสอบ" };
  const exempt = risk.LEGACY_READ_TOOLS.kanban as Set<string> | undefined;
  const wasExempt = exempt?.delete("automation.rules.list") === true;
  const access8 = kops.kanbanKindAccess()["kanban.automation.rules.list"];
  const note = await kops.dispatchKanbanKind({ role: "OWNER", unitAccess: ["*"], permissions: {} }, T, `${TAG}-p`, "kanban.automation.rules.list", row?.payload, OWNER).catch((e: Error) => `ล้ม ${e.message}`);
  ruleOp.risk = tier1;
  if (wasExempt) exempt!.add("automation.rules.list");
  chk("8.5", "คนยืนยันแล้ว: ตรวจสิทธิ์ของคำสั่งนั้น · ข้อความผลบอกแค่ว่าเสร็จ ไม่มีข้อมูลที่อ่าน", access8?.action === "kanban.board.read" && /เรียบร้อยแล้ว$/.test(note) && !note.includes(SECRET), [access8, note]);

  // ═══ RG-9 agent ≠ คน ═══
  const person = kops.userActor(T, SYS, { role: "OWNER", unitAccess: ["*"], permissions: {} }, OWNER);
  const agent = { ...person, via: "assistant" };
  const pure = { ...person, kind: "assistant", via: undefined };
  const run = async (id: string, actor: Any, params: Any = {}, input: Any = {}) => runOpAsActor(kop(id), actor, { input, params, requestId: TAG }).then(() => "ok", (e: Any) => e.code ?? e.message);
  const belt = [await run("boards.export.csv", agent, { id: V.id }), await run("settings.apiKeys.list", agent), await run("cards.archive", agent, { id: openCard.id }, { reason: "ทดสอบ" }), await run("cards.move", pure, { id: openCard.id }, { toColumnId: V.col })];
  chk("9.1", "เข็มขัด: agent รันคำสั่งอ่านชั้น 4 หรือคำสั่งเขียนตรง ๆ ไม่ได้ ไม่ว่าผู้เรียกจะลืมตรวจ", belt.every((x) => x === "human_confirmation_required") && (await P.kanbanCard.findUnique({ where: { id: openCard.id } })).status === "ACTIVE", belt);
  chk("9.2", "ตัวเทียบ: คนยืนยันเอง และคนในแอป รันได้ · agent อ่านชั้น 1 และกฎของบอร์ดได้", [await run("boards.export.csv", person, { id: V.id }), await run("boards.export.csv", { ...person, via: "app" }, { id: V.id }), await run("settings.apiKeys.list", person), await run("boards.get", agent, { id: V.id }), await run("automation.rules.list", agent, { id: V.id })].every((x) => x === "ok"));
  chk("9.3", "ค่าส่วนตัวที่ต้องเป็นคน (requirePerson): agent ถูกปฏิเสธ · คนผ่าน", (await run("settings.notify.get", agent)) === "person_required" && (await run("settings.notify.get", person)) === "ok", [await run("settings.notify.get", agent)]);

  // ═══ RG-10 REST คีย์ + ประตูแอป ═══
  const rest = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const mt = (await issueMobileToken(OWNER, { userAgent: TAG })).token as string;
  const get = async (h: Any, url: string, auth: string, params: Any, headers: Any = {}) => (await h.GET(new Request(`http://x${url}`, { headers: { authorization: `Bearer ${auth}`, ...headers } }), { params: Promise.resolve(params) })) as Response;
  const st: number[] = [];
  for (const p of [`boards/${V.id}/export`, `boards/${V.id}/automation/rules`]) st.push((await get(rest, `/api/v1/kanban/${p}`, key.rawKey, { path: p.split("/") })).status);
  for (const p of [`boards/${V.id}/export`, "settings/api-keys", "settings/notifications"]) st.push((await get(gw, `/api/mobile/v1/kanban/${p}`, mt, { module: "kanban", path: p.split("/") }, { "x-tenant-id": T, "x-shark-system": SYS })).status);
  const kr = await get(rest, "/api/v1/kanban/settings/api-keys", key.rawKey, { path: ["settings", "api-keys"] });
  chk("10", "คีย์ REST และคนในแอป: คำสั่งอ่านชั้น 4 ยังตอบ 200 · คีย์ดูรายการคีย์ยังได้ 403 เดิม", st.every((s) => s === 200) && kr.status === 403, [st, kr.status]);

  // ═══ RG-11 ร4: งานของฉัน — คีย์ที่ผูกระบบได้เฉพาะระบบนั้น (ร้านมีบอร์ดงาน 2 ระบบ) ═══
  const SYS2 = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: `บอร์ดงานสอง ${rand}`, active: true } })).id as string;
  const b2 = await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS2, name: "สอง", visibility: "TENANT" } });
  const col2 = await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS2, boardId: b2.id, name: "ทำ", sortOrder: 0, position: "a0" } });
  const two = `งานระบบสอง${rand}`;
  await createCard({ tenantId: T, systemId: SYS2, columnId: col2.id, title: two, assigneeUserId: OWNER, createdById: OWNER });
  await createCard({ tenantId: T, systemId: SYS, columnId: V.col, title: `งานระบบแรก${rand}`, assigneeUserId: OWNER, createdById: OWNER });
  const mkKey = async (systemId: string) => {
    const k = await ak.createApiKey({ tenantId: T, actorUserId: OWNER }, `คีย์ ${systemId}`, { scopes: ["kanban.board.read"], systemId });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return k.rawKey as string;
  };
  const key2 = await mkKey(SYS2);
  const mine2 = [await tool(key2, "kanban_my_tasks", {}), await tool(key2, "kanban_my_tasks", { assignee: `คน owner ${rand}` })];
  const mine1 = [await tool(key.rawKey, "kanban_my_tasks", {}), await tool(key.rawKey, "kanban_my_tasks", { assignee: `คน owner ${rand}` })];
  chk("11.1", "คีย์ของระบบที่สอง: เห็นงานของระบบตัวเอง ไม่เห็นงานของระบบแรก (รวมบอร์ดลับ)", mine2.every((s) => s.includes(two) && !s.includes("งานระบบแรก") && !s.includes("งานเปิด") && !s.includes(SECRET)), mine2);
  chk("11.2", "ตัวเทียบ: คีย์ของระบบแรกและเจ้าของที่ไม่ได้ผูกระบบ ได้ระบบแรกเหมือนเดิม", mine1.every((s) => s.includes(`งานระบบแรก${rand}`) && !s.includes(two)) && (await tool(tOwner, "kanban_my_tasks", {})).includes(`งานระบบแรก${rand}`), mine1);
  await P.appSystem.update({ where: { id: SYS2 }, data: { active: false } });
  const off = await tool(key2, "kanban_my_tasks", {});
  chk("11.3", "ระบบที่คีย์ผูกถูกปิด → ไม่ตกไปใช้ระบบอื่น", !off.includes("งานระบบแรก") && !off.includes(SECRET) && !off.includes("งานเปิด"), off);

  // ═══ RG-12 K3k: คลังบอร์ด + กู้บอร์ด — คนที่เชื่อม (BOSS) ดูแลบอร์ดเดียว · อีกใบเห็นแต่ไม่ได้ดูแล · อีกสองใบลับ ═══
  const ALL = Object.fromEntries(["ai.chat.send", ...KANBAN_SCOPE_KEYS].map((k: string) => [k, true]));
  const BOSS = await mkUser("boss", "STAFF", ALL);
  const PEER = await mkUser("peer", "MANAGER", ALL);
  const archived = async (name: string, visibility: string) => {
    const b = await mkBoard(name, visibility);
    await P.kanbanBoard.update({ where: { id: b.id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    return b.id;
  };
  const [MINE, SEEN, DARK] = [await archived(`ของฉัน${rand}`, "PRIVATE"), await archived(`เห็นเฉย${rand}`, "TENANT"), await archived(`คลัง${SECRET}`, "PRIVATE")];
  await archived(`คลังสอง${SECRET}`, "PRIVATE");
  await P.kanbanBoardMember.createMany({ data: [{ tenantId: T, boardId: MINE, userId: BOSS, role: "ADMIN" }, { tenantId: T, boardId: MINE, userId: PEER, role: "EDITOR" }] });
  const [LIST, RESTORE] = ["kanban_list_archived_boards", "kanban_restore_board"];
  const tBoss = await connect(BOSS);
  const tChat = await connect(BOSS, ["chat"]);
  const defs = async (bearer: string) => (JSON.parse(await rpc(bearer, "tools/list", {})).result?.tools ?? []) as Any[];
  const [dBoss, dChat] = [await defs(tBoss), await defs(tChat)];
  const [dl, dr] = [LIST, RESTORE].map((n) => dBoss.find((d) => d.name === n));
  console.log(`  ℹ️ เครื่องมือบอร์ดงานทั้งทะเบียน ${kops.kanbanToolInfos().length} · ในรายการของคนที่เชื่อม ${dBoss.filter((d) => d.name.startsWith("kanban_")).length}`);
  chk("12.1", "การเชื่อมที่ได้หัวข้อบอร์ดงานเห็นเครื่องมือทั้งสอง (รายการ = อ่าน · กู้ = เขียน ต้องยืนยัน)", dl?.annotations?.readOnlyHint === true && dr?.annotations?.readOnlyHint === false && /boardId/.test(JSON.stringify(dr?.inputSchema?.required)), [dl, dr]);
  const noSkill = [await tool(tChat, LIST, {}), await tool(tChat, RESTORE, { boardId: MINE })];
  chk("12.2", "การเชื่อมที่ไม่ได้หัวข้อบอร์ดงาน: มีเครื่องมืออื่น แต่ไม่มีสองตัวนี้ และเรียกตรงไม่ได้", dChat.length > 0 && !dChat.some((d) => d.name.startsWith("kanban_")) && noSkill.every((s) => /"isError":true|"error":\{/.test(s) && !isProposal(s) && !s.includes(`ของฉัน${rand}`)), [dChat.map((d) => d.name), noSkill]);
  const rows = (s: string): Any[] => { const v = JSON.parse(JSON.parse(s).result?.content?.[0]?.text ?? "[]"); return Array.isArray(v) ? v : []; };
  const lb = await tool(tBoss, LIST, {});
  chk("12.3", "รายการมีแค่บอร์ดที่คนนี้ดูแล (1 จาก 4) — ใบที่เห็นเฉย ๆ และใบลับไม่ติดมาทั้งชื่อ รหัส และจำนวน", rows(lb).length === 1 && rows(lb)[0]!.id === MINE && ![SECRET, DARK, SEEN, `เห็นเฉย${rand}`].some((x) => lb.includes(x)), lb);
  const [lo, lk, ls] = [await tool(tOwner, LIST, {}), await tool(key.rawKey, LIST, {}), await tool(tStaff, LIST, {})];
  chk("12.4", "ตัวเทียบ: เจ้าของร้านเห็นครบ 4 · คีย์ API (ไม่รู้ว่าใครถาม) และคนไม่มีสิทธิ์เก็บบอร์ด = ปฏิเสธ ไม่ใช่รายการว่าง", rows(lo).length === 4 && [lk, ls].every((s) => /"isError":true/.test(s) && !s.includes(SECRET) && !s.includes(rand)), [lo, lk, ls]);

  const pending = () => P.aiProposal.count({ where: { tenantId: T, kind: "kanban.boards.restore" } }) as Promise<number>;
  const statusOf = async (id: string) => (await P.kanbanBoard.findUnique({ where: { id } })).status as string;
  const none = await tool(tBoss, RESTORE, { boardId: ghost });
  const no = [await tool(tBoss, RESTORE, { boardId: DARK }), await tool(tBoss, RESTORE, { boardId: SEEN })];
  chk("12.5", "กู้บอร์ดลับ หรือบอร์ดที่เห็นแต่ไม่ได้ดูแล = คำตอบเดียวกับรหัสที่ไม่มีจริงทุกตัวอักษร · ไม่มีข้อเสนอเกิด", no.every((s) => s.replaceAll(DARK, ghost).replaceAll(SEEN, ghost) === none) && none.includes("ไม่พบบอร์ดนี้") && (await pending()) === 0, [none, no]);
  const { executeProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const confirm = (id: string, userId: string) => executeProposal({ role: userId === PEER ? "MANAGER" : "STAFF", unitAccess: ["*"], permissions: ALL }, { tenantId: T }, id, { userId });
  const role = (r: string) => P.kanbanBoardMember.updateMany({ where: { boardId: MINE, userId: BOSS }, data: { role: r } });
  const ask = await tool(tBoss, RESTORE, { boardId: MINE });
  const p1 = await lastProposal();
  chk("12.6", "บอร์ดที่ดูแล: ได้ข้อเสนอที่รอคนยืนยัน บอร์ดยังอยู่ในคลัง · ใบยืนยันบอกชื่อบอร์ด", isProposal(ask) && p1?.kind === "kanban.boards.restore" && p1.status === "PENDING" && p1.summary.includes(`ของฉัน${rand}`) && (await statusOf(MINE)) === "ARCHIVED", [ask, p1]);
  await role("EDITOR");
  const demoted = await confirm(p1?.id ?? "", BOSS);
  await role("ADMIN");
  // PEER ต้องเห็นข้อเสนอ (สมาชิกของห้องที่ข้อเสนอเกิด) และเป็นผู้อนุมัติได้ (ผู้จัดการ — ด่านของห้องร่วม) แต่ในบอร์ดเป็นแค่ EDITOR · ไม่งั้นได้ "ไม่พบข้อเสนอนี้" โดยไม่เคยถึงด่านบทบาทบอร์ด · เทียบก่อน/หลังเข้าห้องด้วยใบเดียวกัน
  await tool(tBoss, RESTORE, { boardId: MINE });
  const p2 = await lastProposal();
  const outsider = await confirm(p2.id, PEER);
  const room = await P.aiRoom.create({ data: { tenantId: T, conversationId: p2.conversationId, startedById: BOSS, title: "ห้องข้อสอบ" } });
  await P.aiRoomMember.create({ data: { tenantId: T, roomId: room.id, userId: PEER, addedById: BOSS, seeHistory: true } });
  const peer = await confirm(p2.id, PEER);
  await P.aiRoom.delete({ where: { id: room.id } });
  chk("12.7", "คนที่ไม่ใช่ผู้ดูแลกดยืนยัน (ผู้จัดการที่เห็นข้อเสนอแต่เป็นแค่ผู้แก้ไขของบอร์ด · คนที่เสนอแต่ถูกลดบทบาทไปแล้ว) = ปฏิเสธเพราะไม่ใช่ผู้ดูแลบอร์ด · คนที่ไม่เห็นข้อเสนอ = ไม่พบ · บอร์ดยังอยู่ในคลัง", outsider.gone === true && [peer, demoted].every((r) => r.ok === false && !r.gone && /ต้องเป็นผู้ดูแลบอร์ด/.test(r.note)) && (await statusOf(MINE)) === "ARCHIVED", [outsider, peer, demoted]);
  await tool(tBoss, RESTORE, { boardId: MINE });
  const done = await confirm((await lastProposal()).id, BOSS);
  chk("12.8", "ผู้ดูแลกดยืนยัน = บอร์ดกลับมา · ใบอื่นในคลังไม่ขยับ", done.ok === true && (await statusOf(MINE)) === "ACTIVE" && (await statusOf(SEEN)) === "ARCHIVED" && (await statusOf(DARK)) === "ARCHIVED", done);
  const viaKey = await tool(key.rawKey, RESTORE, { boardId: DARK });
  chk("12.9", "คีย์ API ระดับร้าน (เห็นทุกบอร์ดตาม D18 เหมือน RG-7): ได้แค่ข้อเสนอ ไม่กู้เอง", isProposal(viaKey) && (await lastProposal()).status === "PENDING" && (await statusOf(DARK)) === "ARCHIVED", viaKey);
  const dKey = await defs(key.rawKey);
  chk("12.10", "คีย์ API ไม่เห็นเครื่องมือรายการคลังใน tools/list (ยังเห็นตัวกู้และรายการบอร์ด) · คนที่เชื่อมยังเห็น", !dKey.some((d) => d.name === LIST) && [RESTORE, "kanban_list_boards"].every((n) => dKey.some((d) => d.name === n)) && dBoss.some((d) => d.name === LIST), dKey.map((d) => d.name));
  const byKey = await tool(key.rawKey, "kanban_list_boards", { includeArchived: "true" });
  chk("12.11", "ทางที่คำใบ้และคำปฏิเสธชี้ให้คีย์ใช้ได้จริง: รายการบอร์ดแบบรวมคลังให้รหัสของบอร์ดในคลัง", rows(byKey).some((b) => b.id === DARK && b.status === "ARCHIVED") && /kanban_list_boards/.test(dKey.find((d) => d.name === RESTORE)?.description ?? "") && lk.includes("kanban_list_boards"), [byKey, lk]);
  // ═══ RG-13 K3l: บอร์ดในคลัง — คำถามชุดเดียวกันก่อนและหลังเก็บบอร์ด (ก่อนเก็บ = ตัวคุมบวก) ═══
  const K = await mkBoard(`พัก${rand}`, "TENANT");
  const D = await mkBoard(`พัก${SECRET}`, "PRIVATE");
  const mk13 = async (col: string, title: string, assigneeUserId?: string) => createCard({ tenantId: T, systemId: SYS, columnId: col, title, createdById: OWNER, ...(assigneeUserId ? { assigneeUserId } : {}) });
  const parked = [await mk13(K.col, `งานพักมีคนทำ${rand}`, OWNER), await mk13(K.col, `งานพักไร้คน${rand}`)];
  const darkCard = await mk13(D.col, `งานพัก${SECRET}`, OWNER);
  const shelf = (ids: string[], on: boolean) => P.kanbanBoard.updateMany({ where: { id: { in: ids } }, data: on ? { status: "ARCHIVED", archivedAt: new Date() } : { status: "ACTIVE", archivedAt: null } });
  const callers: [string, string][] = [["พนักงาน", tStaff], ["เจ้าของ", tOwner], ["คีย์", key.rawKey]];
  const lists = async (bearer: string) => ({ all: await tool(bearer, "kanban_my_tasks", {}), mine: await tool(bearer, "kanban_my_tasks", { assignee: `คน owner ${rand}` }), search: await tool(bearer, "kanban_search_cards", { q: rand, take: 100 }), late: await tool(bearer, "kanban_overdue_report", {}) });
  const writes = (card: string, board: string, col: string): [string, string, Any][] => [
    ["ตั้งกำหนดส่ง", "kanban_set_due", { cardId: card, dueAt: null }],
    ["แก้ชื่อ", "kanban_update_card", { cardId: card, title: "x" }],
    ["ย้ายคอลัมน์", "kanban_move_card", { cardId: card, toColumnId: col }],
    ["เก็บการ์ด", "kanban_archive_card", { cardId: card, reason: "ลองดูว่าได้อะไร" }],
    ["ปิดงาน", "kanban_complete_card", { cardId: card }],
    ["มอบหมาย", "kanban_assign_card", { cardId: card, userIds: [] }],
    ["ติดป้าย", "kanban_set_labels", { cardId: card, labelIds: [] }],
    ["ความเห็น", "kanban_add_comment", { cardId: card, body: "x" }],
    ["เช็กลิสต์", "kanban_add_checklist", { cardId: card, title: "x" }],
    ["สร้างการ์ด", "kanban_create_card", { boardId: board, columnId: col, title: "x" }],
    ["ย้ายเข้าคอลัมน์ของบอร์ดนั้น", "kanban_move_card", { cardId: openCard.id, toColumnId: col }],
  ];
  const countAll = () => P.aiProposal.count({ where: { tenantId: T } }) as Promise<number>;
  const SHELVED_TH = "บอร์ดนี้ถูกเก็บเข้าคลังแล้ว";
  const pre: string[] = [];
  for (const [who, b] of callers) {
    const l = await lists(b);
    if (!parked.every((c: Any) => l.all.includes(c.title) && l.search.includes(c.title)) || !l.mine.includes(parked[0].title)) pre.push(`${who}: รายการ ${cut(l, 500)}`);
  }
  for (const [label, name, args] of writes(parked[1].id, K.id, K.col)) { const a = await tool(tStaff, name, args); if (!isProposal(a)) pre.push(`${label}: ${cut(a, 250)}`); }
  chk("13.0", "ตัวคุมบวก: ก่อนเก็บบอร์ด รายการงานมีการ์ดทั้งสองใบ (3 ผู้เรียก) และคำสั่งเขียน 11 แบบเสนอได้", pre.length === 0, pre);
  await shelf([K.id, D.id], true);
  const inList: string[] = [];
  const lost: string[] = [];
  for (const [who, b] of callers) {
    for (const [k, s] of Object.entries(await lists(b))) {
      if (s.includes("งานพัก")) inList.push(`${who}/${k}`);
      if (k !== "late" && !s.includes(`งานระบบแรก${rand}`)) lost.push(`${who}/${k}: ${cut(s, 250)}`);
      if (k === "all" && !s.includes(`งานเปิด${rand}`)) lost.push(`${who}/ไม่มีผู้รับ`);
    }
  }
  chk("13.1", "บอร์ดอยู่ในคลัง: รายการงานของผู้ช่วย (งานของคน · งานทั้งหมด · ไม่มีผู้รับ · ค้นหา · เลยกำหนด) ไม่มีการ์ดของบอร์ดนั้น", inList.length === 0, inList);
  chk("13.2", "ตัวคุมบวก: การ์ดของบอร์ดที่ใช้งานอยู่ยังอยู่ครบในคำตอบเดียวกัน", lost.length === 0, lost);
  const n13 = await countAll();
  const slipped: string[] = [];
  for (const [who, b] of callers) for (const [label, name, args] of writes(parked[1].id, K.id, K.col)) {
    const a = await tool(b, name, args);
    if (isProposal(a) || !a.includes(SHELVED_TH) || a.includes("งานพัก")) slipped.push(`${who}/${label}: ${cut(a, 160)}`);
  }
  chk("13.3", "คำสั่งเขียน 11 แบบ × 3 ผู้เรียกที่เห็นบอร์ด: ปฏิเสธตอนเสนอ บอกว่าบอร์ดอยู่ในคลัง · ไม่มีแถวข้อเสนอเกิด", slipped.length === 0 && (await countAll()) === n13, [slipped.length, (await countAll()) - n13, slipped]);
  await setIntegrations({ tenantId: T, systemId: SYS, actorUserId: OWNER }, { userId: OWNER, role: "OWNER", unitAccess: ["*"], permissions: {} }, { openTaskFromChat: { enabled: true, boardId: V.id, columnId: V.col } });
  const chatOpen = await chat({}, viewer(STAFF, "STAFF"));
  await shelf([V.id], true);
  const chatShut = [await chat({}, viewer(STAFF, "STAFF")), await chat({}, null)];
  await shelf([V.id], false);
  chk("13.4", "งานจากแชท: บอร์ดปลายทางของร้านถูกเก็บเข้าคลัง = เสนอไม่ได้ · ยังใช้งานอยู่ = เสนอได้", chatOpen.mode === "propose" && chatShut.every((r) => r.mode === "error"), [chatOpen, chatShut]);
  const tells: string[] = [];
  const same = (s: string) => s.replace(/(\\?"proposalId\\?":\\?")[^"\\]+/g, "$1<p>").replaceAll(ghost, "<id>").replaceAll(darkCard.id, "<id>").replaceAll(D.id, "<id>").replaceAll(D.col, "<id>");
  const unreal = writes(ghost, ghost, ghost);
  for (const [i, [label, name, args]] of writes(darkCard.id, D.id, D.col).entries()) {
    const [a, b] = [await tool(tStaff, name, args), await tool(tStaff, unreal[i]![1], unreal[i]![2])];
    if (same(a) !== same(b) || !a.includes("ไม่พบ") || a.includes("คลัง") || a.includes(SECRET)) tells.push(`${label}: ${cut(a, 200)} | ${cut(b, 200)}`);
  }
  chk("13.5", "บอร์ดลับในคลังที่มองไม่เห็น: 11 แบบตอบ \"ไม่พบ\" เหมือนรหัสที่ไม่มีจริงทุกตัวอักษร ไม่เอ่ยถึงคลัง", tells.length === 0, tells);
  await shelf([MINE], true);
  const back = [await tool(tBoss, RESTORE, { boardId: MINE }), await tool(tOwner, RESTORE, { boardId: K.id }), await tool(key.rawKey, RESTORE, { boardId: K.id })];
  chk("13.6", "กู้บอร์ดในคลังยังเสนอได้ (ผู้ดูแลบอร์ด · เจ้าของ · คีย์)", back.every(isProposal), back);
  const bossDark = await tool(tBoss, "kanban_create_card", { boardId: DARK, columnId: D.col, title: "x" });
  chk("13.7", "คนที่ดูแลบอร์ดในคลังใบอื่นก็ไม่รู้ว่ามีบอร์ดลับ · เปิดหัวบอร์ดในคลังที่เห็น (คำสั่งอ่าน) ยังได้", bossDark.includes("ไม่พบบอร์ดนี้") && !bossDark.includes("คลัง") && (await tool(tStaff, "kanban_get_board", { boardId: K.id })).includes(`พัก${rand}`), bossDark);
  await shelf([K.id], false);
  const again = [await tool(tOwner, "kanban_my_tasks", {}), await tool(tStaff, "kanban_set_due", { cardId: parked[1].id, dueAt: null })];
  chk("13.8", "กู้แล้ว: การ์ดกลับมาในรายการ และเสนอแก้ได้เหมือนเดิม", parked.every((c: Any) => again[0]!.includes(c.title)) && isProposal(again[1]!), again);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-mcp-read-guard")).slice(0, 2).join(" ")}` : String(e));
} finally {
  await new Promise((r) => setTimeout(r, 1500));
  const ids = TENANTS;
  if (ids.length > 0) {
    let left = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    for (let pass = 0; pass < 8 && left.length > 0; pass++) {
      const still: string[] = [];
      for (const t of left) try { await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, ids); } catch { still.push(t); }
      left = still;
    }
    try { await P.tenant.deleteMany({ where: { id: { in: ids } } }); await P.user.deleteMany({ where: { id: { in: USERS } } }); } catch { /* รายงานข้างล่าง */ }
    const [tn, us] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", tn === 0 && us === 0, `${left.join(" ")} ${tn} ${us}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC MCP Read Guard (B2b) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
