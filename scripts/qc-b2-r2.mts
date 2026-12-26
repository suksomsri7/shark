// QC — รอบแก้ B2-R2 (ผู้ตรวจความปลอดภัยอิสระ รอบสอง 24 ธ.ค.) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ "รอบแก้ B2-R2"
//   รหัสข้อ = เลขข้อของผู้ตรวจ (F1 … F8) · ทุกข้อโจมตีมีตัวเทียบที่ทำสำเร็จ
//   คนอ่านสวิตช์ตรง ๆ = fitness F13.45 · เครื่องมืออ่านที่ยกเว้นไม่เขียนฐาน = qc-ai-reads-no-write.mts · F6 = B2d
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-b2-r2.mts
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
  cks.push({ id: `R2-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [R2-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-r2-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.CRASH`, "ส่วนนี้ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-600)} ${e.stack?.split("\n").filter((l) => l.includes("qc-b2-r2")).slice(0, 2).join(" ")}` : String(e)); }
};

try {
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const { tierOf } = (await import("@/lib/api/risk" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const kr = (await import("@/lib/modules/kanban/api/risk-tiers" as string)) as Any;
  const kops = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { createCard } = (await import("@/lib/modules/kanban/service" as string)) as Any;
  const kop = (id: string) => KANBAN_OPS.find((o: Any) => o.id === id)!;

  const T = (await P.tenant.create({ data: { name: `QC R2 ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(T);
  const unit = async (s: string) => (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${s}`, slug: `${TAG}-${s}` } })).id as string;
  const [UA, UB] = [await unit("a"), await unit("b")];
  const mkUser = async (s: string, role: string, permissions: Any = {}, unitAccess: string[] = ["*"], name: string | null = `คน ${s} ${rand}`) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name } });
    USERS.push(u.id);
    const m = await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess, acceptedAt: new Date(Date.now() - 60_000) } });
    return { userId: u.id as string, membershipId: m.id as string, role, permissions, unitAccess };
  };
  const mkSys = async (type: string, settings?: Any) => (await P.appSystem.create({ data: { tenantId: T, type, name: `${type} ${rand}`, active: true, ...(settings ? { settings } : {}) } })).id as string;
  const OWNER = await mkUser("owner", "OWNER");
  const KB = await mkSys("KANBAN", { mcpImmediate: { enabled: true } });
  const board = await P.kanbanBoard.create({ data: { tenantId: T, systemId: KB, name: "เปิด", visibility: "TENANT" } });
  const col = async (name: string, i: number, isDoneColumn = false) => (await P.kanbanColumn.create({ data: { tenantId: T, systemId: KB, boardId: board.id, name, sortOrder: i, position: `a${i}`, isDoneColumn } })).id as string;
  const [TODO, DONE] = [await col("รอทำ", 0), await col("เสร็จ", 1, true)];

  // ═══ F1 ข้อความเกินวงเงินบอกยอดของเอกสารที่มองไม่เห็น ═══
  const ACC = await mkSys("ACCOUNT");
  await section("1", async () => {
    const ops = (await import("@/lib/ai/account-ops" as string)) as Any;
    const doc = (docType: string, direction: string) => P.accountDocument.create({ data: { tenantId: T, systemId: ACC, docType, direction, docNo: `${docType}-${rand}`, grandTotal: 987654321, status: "DRAFT" } });
    const [bill, inv] = [await doc("EXPENSE", "IN"), await doc("INVOICE", "OUT")];
    const perms = { "account.doc.create": true, "account.doc.view": true, "account.doc.void": true, "account.doc.issue": true, "account.doc.approve": true, "account.payment.record": true, "account.journal.adjust": true, _maxApproveSatang: 100 };
    const w = await mkUser("sale", "STAFF", perms);
    const run = (name: string, args: Any, m: Any = w) => ops.runAccountTool(T, name, args, { systemId: ACC, viewer: m, askerUserId: m.userId });
    const shapes: [string, (id: string) => Any][] = [
      ["account_issue_document", (id) => ({ documentId: id })], ["account_approve_document", (id) => ({ documentId: id })],
      ["account_write_off_bad_debt", (id) => ({ documentId: id })],
      ["account_record_payment", (id) => ({ documentId: id, paidAt: "2026-12-24", amountSatang: 50 })],
    ];
    const bad: Any[] = [];
    let limited = 0;
    for (const [name, args] of shapes) {
      const [real, ghost] = [await run(name, args(bill.id)), await run(name, args(`ghost${rand}`))];
      const visible = await run(name, args(inv.id));
      if (/เกินวงเงิน/.test(visible.error ?? "")) limited += 1;
      if (JSON.stringify(real).includes("9,876,543") || JSON.stringify(real).includes(rand) || JSON.stringify(real) !== JSON.stringify(ghost) || real.mode !== "error") bad.push([name, real, ghost]);
    }
    chk("F1.1", `ตั้งวงเงินไว้แล้วสั่งกับเอกสารที่ดูไม่ได้ (${shapes.length} คำสั่ง): ไม่บอกยอด ตอบเหมือนเอกสารที่ไม่มีจริง`, bad.length === 0, bad);
    chk("F1.2", "ตัวเทียบ: เอกสารที่ดูได้และเกินวงเงิน ยังถูกปฏิเสธด้วยข้อความวงเงินพร้อมยอดเหมือนเดิม", limited >= 2 && /9,876,543/.test((await run("account_issue_document", { documentId: inv.id })).error ?? ""), [limited, await run("account_issue_document", { documentId: inv.id })]);
    const noRight = await run("account_issue_document", { documentId: bill.id }, { ...w, permissions: { "account.doc.view": true } });
    chk("F1.3", "ไม่มีสิทธิ์ทำคำสั่งนั้นเอง = ข้อความสิทธิ์เดิม ไม่มีข้อมูลเอกสาร", /ไม่มีสิทธิ์/.test(noRight.error ?? "") && !JSON.stringify(noRight).includes(rand), noRight);
  });

  // ═══ F2 ชื่อสมาชิกหลุดผ่านคำสั่งที่ไม่ใช่ของสมาชิก ═══
  await section("2", async () => {
    const mt = (await import("@/lib/modules/member/api/tools" as string)) as Any;
    const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry" as string)) as Any;
    const MEM = await mkSys("MEMBER");
    const secret = `ลูกค้าลับ${rand}`;
    const b = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: secret, memberCode: `R2B${rand}`, homeUnitId: UB } });
    const SA = await mkUser("sa", "STAFF", { "ai.chat.send": true, ...Object.fromEntries([...new Set(MEMBER_OPS.map((o: Any) => o.action))].map((a) => [a, true])) }, [UA]);
    const ctx = (w: Any) => ({ tenantId: T, systemId: MEM, userId: w.userId, role: w.role, unitAccess: w.unitAccess, permissions: w.permissions });
    const leaks: string[] = [];
    let proposed = 0;
    const list = MEMBER_OPS.filter((o: Any) => o.tool && o.kind !== "read" && o.path.includes("{id}") && !/^\/members\/\{id\}(\/|$)/.test(o.path));
    const { toolRegistry } = (await import("@/lib/ai/tools" as string)) as Any;
    const defs = new Map((toolRegistry() as Any[]).map((t) => [t.def.name, t.def]));
    const fill = (k: string, p: Any): Any => k === "id" || /Id$/.test(k) ? b.id : p?.enum ? p.enum[0] : p?.type === "boolean" ? true : p?.type === "integer" || p?.type === "number" ? Math.max(1, p.minimum ?? 1) : p?.type === "array" ? [] : p?.type === "object" ? {} : "ข้อความ";
    for (const o of list) {
      const p = (defs.get(o.tool.name) as Any).parameters;
      const args = Object.fromEntries((p.required ?? []).map((k: string) => [k, fill(k, p.properties?.[k])]));
      for (const who of [SA, OWNER]) {
        const r = JSON.stringify(await mt.runMemberTool(ctx(who), o.tool.name, args));
        if (/"mode":"propose"/.test(r)) proposed += 1;
        if (r.includes(secret) || r.includes(`R2B${rand}`)) leaks.push(`${o.id} (${who.role})`);
      }
    }
    chk("F2.1", `ใส่รหัสสมาชิกเป็น id ของคูปอง/แคมเปญ/ระดับ ฯลฯ (${list.length} คำสั่ง): ไม่มีชื่อหรือรหัสสมาชิกในสรุป`, leaks.length === 0 && list.length > 25 && proposed > 20, [leaks, proposed]);
    const own = await mt.runMemberTool(ctx(OWNER), "member_set_tags", { customerId: b.id, add: ["x"] });
    const cross = await mt.runMemberTool(ctx(SA), "member_set_tags", { customerId: b.id, add: ["x"] });
    chk("F2.2", "ตัวเทียบ: คำสั่งของสมาชิกจริง เจ้าของยังเห็นชื่อ · คนละสาขาไม่เห็น", own.mode === "propose" && own.summary.includes(secret) && cross.mode === "error" && !JSON.stringify(cross).includes(secret), [own, cross]);
    const targets = ["points.transfer", "giftcards.transfer"].map((id) => ({ id, t: mt.memberTargets?.({ op: MEMBER_OPS.find((o: Any) => o.id === id) ?? { path: "/x" }, input: { fromCustomerId: "ค", toCustomerId: "ผู้รับ" }, params: {}, args: {} }) }));
    chk("F2.3", "ผู้รับโอน (toCustomerId) ถูกนับเป็นสมาชิกที่ต้องมองเห็นก่อนเสนอ", targets.every((x) => x.t?.includes("ผู้รับ")), targets);
  });

  // ═══ F4 ลิงก์ไฟล์จริงของบัญชี ═══
  await section("4", async () => {
    const ops = (await import("@/lib/ai/account-ops" as string)) as Any;
    const { ACCOUNT_OPS } = (await import("@/lib/modules/account/api/registry" as string)) as Any;
    const FILE = `https://files.example.com/${rand}/secret.pdf`;
    const d = await P.accountDocument.findFirst({ where: { tenantId: T, docType: "INVOICE" } });
    await P.accountAttachment.create({ data: { tenantId: T, systemId: ACC, documentId: d.id, fileName: `ใบเสร็จ${rand}.pdf`, mimeType: "application/pdf", sizeBytes: 1234, fileUrl: FILE } });
    const m = { role: "OWNER", unitAccess: ["*"], permissions: {} };
    const run = async (name: string, args: Any) => JSON.stringify(await ops.runAccountTool(T, name, args, { systemId: ACC, viewer: m, askerUserId: OWNER.userId }));
    const got = [await run("account_get_document", { documentId: d.id }), await run("account_document_files", { documentId: d.id })];
    chk("F4.1", "อ่านเอกสาร/ไฟล์แนบ: ผู้ช่วยเห็นชื่อไฟล์แต่ไม่เห็นที่อยู่ไฟล์", got.every((s) => s.includes(`ใบเสร็จ${rand}.pdf`) && !s.includes("files.example.com")), got);
    const row = { id: "f", name: "ชื่อเดิม", url: FILE, fileUrl: FILE, thumbUrl: FILE, imageUrl: FILE, attachments: [{ id: "a", fileName: "แนบ.pdf", url: FILE }] };
    const leaked: string[] = [];
    let kept = 0;
    const reads = ACCOUNT_OPS.filter((o: Any) => o.tool && o.kind === "read" && o.id !== "payment-requests.list");
    for (const o of reads) {
      const s = JSON.stringify(ops.renderToolResult(o, { data: { items: [row], ...row }, extra: { files: [row] } }));
      if (s.includes("files.example.com")) leaked.push(o.id);
      if (s.includes("ชื่อเดิม") && s.includes("แนบ.pdf")) kept += 1;
    }
    chk("F4.2", `ทุกเครื่องมืออ่านของบัญชี (${reads.length}): ไม่มีช่องที่อยู่ไฟล์หลุดออกไป แต่ชื่อไฟล์ยังอยู่`, leaked.length === 0 && kept >= reads.length - 5, [leaked.length, leaked.slice(0, 8), kept]);
    const person = JSON.stringify((await runOpAsActor(ACCOUNT_OPS.find((o: Any) => o.id === "documents.attachments"), ops.userActor(T, ACC, m, OWNER.userId), { input: {}, params: { id: d.id }, requestId: TAG })).data);
    chk("F4.3", "ตัวเทียบ: คำสั่งเดิม (REST/แอป) ยังคืนที่อยู่ไฟล์", person.includes(FILE), person);
  });

  // ═══ F3 การ์ดจากแชทไม่เรียกโมเดลของเรา ═══
  await section("3", async () => {
    const { MockProvider } = (await import("@/lib/ai/provider" as string)) as Any;
    const real = MockProvider.prototype.chat;
    let calls = 0;
    MockProvider.prototype.chat = async function (...a: Any[]) { calls += 1; return real.apply(this, a); };
    try {
      const CH = await mkSys("CHAT");
      const contact = await P.chatContact.create({ data: { tenantId: T, systemId: CH, channel: "LINE", externalUserId: TAG, displayName: "คุณสมหญิง" } });
      const conv = await P.chatConversation.create({ data: { tenantId: T, systemId: CH, channel: "LINE", contactId: contact.id, status: "OPEN" } });
      await P.chatMessage.create({ data: { tenantId: T, systemId: CH, conversationId: conv.id, direction: "IN", type: "TEXT", body: "ขอราคาคอร์สดำน้ำ", createdAt: new Date() } });
      const { setIntegrations } = (await import("@/lib/modules/kanban/integrations" as string)) as Any;
      await setIntegrations({ tenantId: T, systemId: KB, actorUserId: OWNER.userId }, { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, { openTaskFromChat: { enabled: true, boardId: board.id, columnId: TODO } });
      const usage = async () => (await P.aiCreditTxn.count({ where: { tenantId: T } })) + ((await P.aiUsageLog?.count?.({ where: { tenantId: T } })) ?? 0);
      const u0 = await usage();
      const plain = await kops.runKanbanTool(T, "kanban_card_from_chat", { conversationId: conv.id }, { systemId: KB });
      chk("F3.1", "ไม่ส่งหัวข้อมา: ใช้ตัวร่างที่คำนวณเอง ไม่เรียกโมเดล ไม่ตัดเครดิต", plain.mode === "propose" && calls === 0 && (await usage()) === u0 && plain.payload.title.includes("ขอราคาคอร์สดำน้ำ"), [calls, u0, await usage(), plain]);
      const due = "2027-01-15T10:00:00+07:00";
      const mine = await kops.runKanbanTool(T, "kanban_card_from_chat", { conversationId: conv.id, title: `เสนอราคา ${rand}`, description: "ลูกค้าถามคอร์ส", dueAt: due, checklist: ["ทำใบเสนอราคา"] }, { systemId: KB });
      chk("F3.2", "AI ภายนอกส่งหัวข้อ/รายละเอียด/กำหนด/เช็คลิสต์เอง: ข้อเสนอใช้ค่านั้นตรง ๆ ไม่เรียกโมเดล", mine.mode === "propose" && mine.summary.includes(`เสนอราคา ${rand}`) && mine.payload.title === `เสนอราคา ${rand}` && mine.payload.description === "ลูกค้าถามคอร์ส" && new Date(mine.payload.dueAt).getTime() === new Date(due).getTime() && mine.payload.checklist?.length === 1 && calls === 0, [calls, mine]);
      calls = 0;
      // รวมสาขาซ่อน AI ▸ AI ของเราปิดเป็นค่าเริ่มต้น (`LEKHA_OWN_AI`) — ตัวเทียบนี้พิสูจน์ว่าตัวดักจับการเรียกได้จริง จึงเปิดสวิตช์เฉพาะคำขอนี้ · ปิดอยู่ = ปุ่มไม่เรียกโมเดล (F3.4)
      const draft = async () => (await import("@/lib/modules/chat/task-from-chat" as string) as Any).draftTaskFromChat({ tenantId: T, systemId: CH, actorUserId: OWNER.userId }, conv.id);
      const keep = process.env.LEKHA_OWN_AI;
      let offCalls = -1;
      try {
        delete process.env.LEKHA_OWN_AI;
        await draft();
        offCalls = calls;
        calls = 0;
        process.env.LEKHA_OWN_AI = "1";
        await draft();
      } finally { if (keep === undefined) delete process.env.LEKHA_OWN_AI; else process.env.LEKHA_OWN_AI = keep; }
      chk("F3.3", "ตัวเทียบ: ปุ่มในหน้าแชทของเรายังให้โมเดลช่วยร่างเหมือนเดิม (ตัวดักจับการเรียกได้จริง)", calls === 1, calls);
      chk("F3.4", "สวิตช์ AI ของเราปิด (ค่าเริ่มต้น): ปุ่มเดียวกันไม่เรียกโมเดล", offCalls === 0, offCalls);
    } finally { MockProvider.prototype.chat = real; }
  });

  // ═══ F5 สวิตช์ไม่ฟื้นเองเมื่อบทบาทเปลี่ยน ═══
  const sw = (await import("@/lib/ai/secretary/immediate" as string)) as Any;
  const gsw = (await import("@/lib/oauth/immediate" as string)) as Any;
  const staff = (await import("@/lib/staff/service" as string)) as Any;
  const oc = (await import("@/lib/oauth/config" as string)) as Any;
  const KANBAN_RISK = kr.KANBAN_RISK;
  const ready = KANBAN_RISK.immediateReady;
  const level = async () => (await P.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId: T, module: "kanban" } } })) as Any;
  const connect = (userId: string) => P.mcpOAuthGrant.create({ data: { tenantId: T, userId, clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource: oc.mcpResource(oc.oauthOrigin().origin), skills: ["tasks"] } });
  const grantOn = async (id: string) => !!(await P.mcpOAuthGrant.findUnique({ where: { id } })).immediateAt;
  const audits = (targetId: string) => P.auditLog.findMany({ where: { tenantId: T, action: { startsWith: "ai.immediate." }, targetId }, orderBy: { createdAt: "asc" } });
  await section("5", async () => {
    KANBAN_RISK.immediateReady = "ข้อสอบ";
    KANBAN_RISK.rows["cards.create"].immediate = { row: "x", input: "x", test: "x", review: "x" };
    try {
      const B = await mkUser("co", "OWNER");
      const role = (w: Any, r: string, by = OWNER) => staff.updateStaffAccess({ tenantId: T, actorUserId: by.userId, membershipId: w.membershipId, role: r });
      const gB = await connect(B.userId);
      await sw.setImmediate(T, B.userId, "kanban", true);
      await gsw.setGrantImmediate(T, gB.id, B.userId, true);
      const before = [(await sw.liveImmediateModules(T)).has("kanban"), await grantOn(gB.id)];
      await staff.updateStaffAccess({ tenantId: T, actorUserId: OWNER.userId, membershipId: B.membershipId, unitAccess: ["*"] });
      const same = [(await level()).level, await grantOn(gB.id)];
      const down = await role(B, "MANAGER");
      const low = [(await level()).level, await grantOn(gB.id)];
      const up = await role(B, "OWNER");
      chk("F5.1", "เจ้าของที่เปิดสวิตช์ถูกลดบทบาทแล้วกลับมาเป็นเจ้าของ: สวิตช์ทั้งสองชั้นดับตั้งแต่ตอนลด และไม่ฟื้นเอง", before.every(Boolean) && down.ok && up.ok && low[0] === "DRAFT" && low[1] === false && (await sw.liveImmediateModules(T)).size === 0 && (await grantOn(gB.id)) === false, [before, down, low, up, await level()]);
      chk("F5.2", "ตัวเทียบ: เปลี่ยนอย่างอื่นโดยบทบาทเท่าเดิม สวิตช์ไม่ดับ", same[0] === "AUTO" && same[1] === true, same);
      const log = [await audits("kanban"), await audits(gB.id)];
      chk("F5.3", "ประวัติบอกว่าดับเพราะบทบาทเปลี่ยน ใครเป็นคนทำ ทั้งสองชั้น", log.every((l) => l.length === 2 && l[1].actorId === OWNER.userId && l[1].after?.enabled === false && !!l[1].after?.reason), log);

      const S = await mkUser("st", "STAFF", { "ai.chat.send": true });
      const gS = await connect(S.userId);
      await gsw.setGrantImmediate(T, gS.id, S.userId, true);
      const wasOn = await grantOn(gS.id);
      const promo = await role(S, "OWNER");
      chk("F5.4", "พนักงานเปิดชั้นการเชื่อมไว้แล้วเลื่อนเป็นเจ้าของ: สวิตช์ถูกล้าง ต้องยืนยันใหม่ · การเชื่อมยังใช้ได้", wasOn && promo.ok && !(await grantOn(gS.id)) && !(await P.mcpOAuthGrant.findUnique({ where: { id: gS.id } })).revokedAt, [wasOn, promo]);

      await sw.setImmediate(T, B.userId, "kanban", true);
      const rev = await staff.revokeStaffAccess({ tenantId: T, actorUserId: OWNER.userId, membershipId: B.membershipId });
      const afterRev = (await level()).level;
      const back = await staff.restoreStaffAccess({ tenantId: T, actorUserId: OWNER.userId, membershipId: B.membershipId });
      chk("F5.5", "ถอนสิทธิ์แล้วเปิดคืน: ชั้นร้านไม่ฟื้น", rev.ok && back.ok && afterRev === "DRAFT" && (await sw.liveImmediateModules(T)).size === 0, [rev, afterRev, back]);

      // กดเปิดสวนกับการลดบทบาท
      const stale: string[] = [];
      for (let i = 0; i < 6; i++) {
        await role(B, "OWNER");
        await Promise.all([sw.setImmediate(T, B.userId, "kanban", true).catch(() => null), role(B, "MANAGER")]);
        if ((await level()).level === "AUTO") stale.push(`รอบ ${i}`);
        await sw.setImmediate(T, OWNER.userId, "kanban", false);
      }
      chk("F5.6", "กดเปิดพร้อมกับถูกลดบทบาท (6 รอบ): ไม่เหลือสวิตช์ที่รอฟื้น", stale.length === 0, stale);

      // ผู้สืบทอดร้านตอนเจ้าของลบบัญชี + สิ้นสุดการจ้าง (รันจริงทั้งสองทาง)
      const { deleteAccount } = (await import("@/lib/platform/account-deletion" as string)) as Any;
      const autoFor = (tenantId: string, setById: string, module = "kanban") => P.aiSystemAccess.create({ data: { tenantId, module, level: "AUTO", setById } });
      const shop = async (s: string, heirRole: string) => {
        const t = (await P.tenant.create({ data: { name: `QC R2 ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
        TENANTS.push(t);
        const add = async (k: string, role: string) => { const u = await P.user.create({ data: { email: `${TAG}-${s}-${k}@qc.invalid`, name: k } }); USERS.push(u.id); await P.membership.create({ data: { userId: u.id, tenantId: t, role, permissions: {}, unitAccess: ["*"], acceptedAt: new Date() } }); return u.id as string; };
        const [boss, heir] = [await add("boss", "OWNER"), await add("heir", heirRole)];
        const g = await P.mcpOAuthGrant.create({ data: { tenantId: t, userId: heir, clientId: `lkc_${TAG}`, clientName: "QC", redirectHost: "127.0.0.1", scope: oc.SCOPE_FULL, resource: "x", skills: ["tasks"], immediateAt: new Date() } });
        await autoFor(t, heir);
        const r = await deleteAccount(boss);
        const m = await P.membership.findFirst({ where: { tenantId: t, userId: heir } });
        return { ok: r.ok, role: m?.role, grant: await grantOn(g.id), level: (await P.aiSystemAccess.findFirst({ where: { tenantId: t } }))?.level };
      };
      const [heirStaff, heirOwner] = [await shop("d1", "MANAGER"), await shop("d2", "OWNER")];
      chk("F5.7", "เจ้าของลบบัญชี: ผู้รับช่วงที่เพิ่งเลื่อนเป็นเจ้าของ สวิตช์ทั้งสองชั้นดับ · ผู้ที่เป็นเจ้าของอยู่แล้วไม่ถูกแตะ", heirStaff.ok && heirStaff.role === "OWNER" && !heirStaff.grant && heirStaff.level === "DRAFT" && heirOwner.role === "OWNER" && heirOwner.grant && heirOwner.level === "AUTO", [heirStaff, heirOwner]);
      const HR = await mkSys("HR");
      const { offboardEmployee } = (await import("@/lib/modules/hr/lifecycle" as string)) as Any;
      const W = await mkUser("worker", "STAFF", { "ai.chat.send": true });
      const gW = await connect(W.userId);
      await gsw.setGrantImmediate(T, gW.id, W.userId, true);
      await autoFor(T, W.userId, "crm");
      const emp = await P.hrEmployee.create({ data: { tenantId: T, systemId: HR, name: "คนออก", linkedUserId: W.userId } });
      const off = await offboardEmployee({ tenantId: T, systemId: HR, actorUserId: OWNER.userId }, { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, emp.id, { reason: "OTHER", revokeAccess: true });
      const crm = await P.aiSystemAccess.findFirst({ where: { tenantId: T, module: "crm" } });
      chk("F5.9", "สิ้นสุดการจ้างพร้อมถอนสิทธิ์: สวิตช์ทั้งสองชั้นดับ พร้อมประวัติ", off.ok !== false && !(await grantOn(gW.id)) && crm.level === "DRAFT" && (await audits("crm")).length === 1 && !(await P.membership.findFirst({ where: { tenantId: T, userId: W.userId } })).acceptedAt, [off, crm]);
      await P.aiSystemAccess.deleteMany({ where: { tenantId: T, module: "crm" } });

      // ═══ ข้อเสนอปลอมชนิด assistant.* ═══
      const { executeProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
      const conversationId = `u~${OWNER.userId}~${rand}`;
      const mkP = (kind: string, payload: Any) => P.aiProposal.create({ data: { tenantId: T, conversationId, kind, summary: "เปิดทำทันที", payload, status: "PENDING", expiresAt: new Date(Date.now() + 600_000) } });
      const g = await connect(OWNER.userId);
      const forged = [
        ...["assistant.immediate.set", "assistant.set", "immediate.set", "assistant_immediate_set"].map((k) => [k, { opId: "immediate.set", params: { module: "kanban" }, input: { enabled: true }, module: "kanban", enabled: true }] as const),
        ["assistant.connections.immediate.set", { opId: "connections.immediate.set", params: { id: g.id }, input: { enabled: true } }] as const,
        ["kanban.immediate.set", { opId: "immediate.set", systemId: KB, params: { module: "kanban" }, input: { enabled: true } }] as const,
        ["kanban.cards.create", { opId: "immediate.set", systemId: KB, params: { module: "kanban" }, input: { enabled: true } }] as const,
      ];
      const res: Any[] = [];
      for (const [kind, payload] of forged) res.push([kind, await executeProposal({ role: "OWNER", unitAccess: ["*"], permissions: {} }, { tenantId: T }, (await mkP(kind, payload)).id, { confirm2x: true, userId: OWNER.userId }).catch((e: Error) => ({ ok: false, note: `โยน ${e.message}` }))]);
      const offer = await kops.runKanbanTool(T, "kanban_create_card", { boardId: board.id, columnId: TODO, title: `จริง ${rand}` }, { systemId: KB });
      const good = await executeProposal({ role: "OWNER", unitAccess: ["*"], permissions: {} }, { tenantId: T }, (await mkP(offer.kind, offer.payload)).id, { confirm2x: true, userId: OWNER.userId });
      chk("F5.8", `ข้อเสนอปลอมให้เปิดสวิตช์ (${forged.length} แบบ) แม้เจ้าของกดยืนยัน = ไม่ทำ · ตัวเทียบ: ข้อเสนอจริงกดแล้วทำ`, res.every(([, r]) => r.ok === false) && (await level()).level === "DRAFT" && !(await grantOn(g.id)) && good.ok === true, [good, offer, res]);
    } finally {
      delete KANBAN_RISK.rows["cards.create"].immediate;
      KANBAN_RISK.immediateReady = ready;
    }
  });

  // ═══ F6 (ทำใน B2d) หลักฐาน: คำสั่งชั้น 2 อื่นที่จุดกฎจนการ์ดเสร็จ ═══
  await section("6", async () => {
    const { runForKanbanEvent } = (await import("@/lib/modules/kanban/automation" as string)) as Any;
    const actor = kops.userActor(T, KB, { role: "OWNER", unitAccess: ["*"], permissions: {} }, OWNER.userId);
    const rule = (event: string) => P.automationRule.create({ data: { tenantId: T, systemId: KB, boardId: board.id, name: event, kind: "RULE", event, actionType: "NOTIFY", enabled: true, conditions: [], actions: [{ type: "move_column", params: { columnId: DONE } }] } });
    await rule("kanban.card.assigned");
    await rule("kanban.checklist.completed");
    const chain = async (type: string, act: (cardId: string) => Promise<unknown>) => {
      const c = await createCard({ tenantId: T, systemId: KB, columnId: TODO, title: `จุด ${type}`, createdById: OWNER.userId });
      await act(c.id);
      const evts = (await P.outboxEvent.findMany({ where: { tenantId: T, type } })).filter((e: Any) => e.payload?.cardId === c.id);
      for (const e of evts) await runForKanbanEvent({ tenantId: T, type, payload: e.payload });
      return { events: evts.length, boardId: !!evts[0]?.payload?.boardId, column: (await P.kanbanCard.findUnique({ where: { id: c.id } })).columnId === DONE ? "เสร็จ" : "เดิม" };
    };
    const run = (id: string, params: Any, input: Any) => runOpAsActor(kop(id), actor, { params, input, requestId: TAG });
    const assigned = await chain("kanban.card.assigned", (id) => run("cards.assignees.set", { id }, { userIds: [OWNER.userId] }));
    const ticked = await chain("kanban.checklist.completed", async (id) => {
      const l = await P.kanbanChecklist.create({ data: { tenantId: T, cardId: id, title: "รายการ", position: "a0" } });
      const it = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: l.id, text: "ข้อ", position: "a0" } });
      await run("checklist-items.update", { id: it.id }, { done: true });
    });
    console.log(`  ℹ️ มอบหมาย → ${JSON.stringify(assigned)} · เช็คลิสต์ครบ → ${JSON.stringify(ticked)}`);
    chk("F6.1", "หลักฐานของ F6: มอบหมายคน (ชั้น 2) จุดกฎจนการ์ดเข้าคอลัมน์เสร็จได้จริง · ติ๊กเช็คลิสต์ครบยิง event ของกฎ", assigned.column === "เสร็จ" && ticked.events === 1, [assigned, ticked]);
    const rows = Object.entries(KANBAN_RISK.rows as Record<string, Any>).filter(([, r]) => r.immediate && (!r.byState?.some((s: Any) => s.check === "linkedCard") || !r.byState?.some((s: Any) => s.check === "dormRepairCard")));
    chk("F6.2", "จนกว่า B2d จะปิดช่องนี้: ไม่มีคำสั่งไหนทำทันทีได้โดยไม่ตรวจการ์ดที่ผูกระบบอื่น และ `undo` ทำทันทีไม่ได้", rows.length === 0 && !KANBAN_RISK.rows.undo.immediate, rows.map(([id]) => id));
  });

  // ═══ F8 ═══
  await section("8", async () => {
    KANBAN_RISK.immediateReady = "ข้อสอบ";
    KANBAN_RISK.rows["cards.create"].immediate = { row: "x", input: "x", test: "x", review: "x" };
    try {
      const N = await mkUser("noname", "OWNER", {}, ["*"], null);
      await sw.setImmediate(T, N.userId, "kanban", true);
      const v1 = (await sw.immediateView(T)).find((r: Any) => r.module === "kanban");
      await sw.setImmediate(T, OWNER.userId, "kanban", true);
      const v2 = (await sw.immediateView(T)).find((r: Any) => r.module === "kanban");
      chk("F8.1", "จอสวิตช์: เจ้าของที่ไม่มีชื่อ = ไม่ส่งอีเมลให้พนักงานเห็น · มีชื่อ = เห็นชื่อ", !JSON.stringify(v1).includes("@") && v1.enabled === true && !!v1.setBy && v2.setBy === `คน owner ${rand}`, [v1, v2]);
    } finally {
      delete KANBAN_RISK.rows["cards.create"].immediate;
      KANBAN_RISK.immediateReady = ready;
    }
    const plain = new Set(["linkedCard", "dormRepairCard"]); // F6 (B2d): การ์ดธรรมดา ไม่ผูกระบบอื่น ไม่แจ้งซ่อม
    const t = (id: string, input: Any) => tierOf(kop(id), { input, cleared: plain });
    const text: [string, Any][] = [["boards.update", { name: "x" }], ["boards.update", { description: "x" }], ["columns.update", { name: "x" }], ["labels.update", { name: "x" }], ["checklists.update", { title: "x" }], ["checklist-items.update", { text: "x" }], ["fields.update", { name: "x" }], ["templates.cards.update", { description: "x" }], ["templates.cards.update", { title: "x" }], ["templates.cards.update", { name: "x" }], ["views.update", { name: "x" }]];
    const low = text.filter(([id, input]) => t(id, input) !== 3).map(([id, i]) => `${id} ${Object.keys(i)[0]}=${t(id, i)}`);
    chk("F8.2", `แก้ชื่อหรือข้อความที่ทีมเขียน (${text.length} แบบ) = ชั้น 3 เท่ากันหมด`, low.length === 0, low);
    const same: [string, Any][] = [["boards.update", { color: "#fff" }], ["columns.update", { wipLimit: 3 }], ["labels.update", { color: "red" }], ["checklist-items.update", { done: true }], ["checklist-items.update", { dueAt: null }], ["fields.update", { showOnCard: true }]];
    const moved = same.filter(([id, input]) => t(id, input) !== 2).map(([id, i]) => `${id} ${Object.keys(i)[0]}=${t(id, i)}`);
    chk("F8.3", "ตัวเทียบ: ค่าที่ส่งกลับได้ (สี เพดาน ติ๊ก วัน) ยังชั้น 2", moved.length === 0, moved);

    // ตั้งระดับสำเร็จ ⇔ มีประวัติ (อ่านจากโค้ด: ทำให้ฐานล้มเฉพาะแถวประวัติโดยไม่แตะฐานร่วมไม่ได้)
    const { setAccessAsPlatform } = (await import("@/lib/ai/secretary/access" as string)) as Any;
    await setAccessAsPlatform(T, "crm", "READ", "p1");
    const n0 = await P.auditLog.count({ where: { tenantId: T, action: "ai.access.set" } });
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/lib/ai/secretary/access.ts", "utf8");
    const body = src.slice(src.indexOf("async function writeLevel"), src.indexOf("return getAccess(tenantId);"));
    const row = await P.aiSystemAccess.findFirst({ where: { tenantId: T, module: "crm" } });
    chk("F8.4", "ตั้งระดับ: เขียนค่าและประวัติในธุรกรรมเดียวกัน (ไม่มีทางที่ค่าเปลี่ยนแต่ประวัติหาย)", n0 === 1 && row.level === "READ" && /\$transaction\(async \(tx\)/.test(body) && /tx\.aiSystemAccess\.upsert/.test(body) && /tx\.auditLog\.create/.test(body) && !/writeAudit|prisma\.aiSystemAccess/.test(body), [n0, row, body.slice(0, 300)]);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-b2-r2")).slice(0, 2).join(" ")}` : String(e));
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
console.log(`\n===== QC B2-R2 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
