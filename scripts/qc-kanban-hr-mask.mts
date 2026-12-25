// QC — ตัวปิดการ์ดงานบุคคลบนบอร์ดงานต้องไม่เป็น "เครื่องตอบคำเดา" (H1) และต้องปิดเท่าเดิม
//   แอปภายนอกที่ไม่ได้รับอนุญาตงานบุคคล เดาชื่อการ์ด ("หาคนแทน: <ชื่อ> ลาป่วย …") ถูกหรือผิดต้องได้คำตอบแบบเดียวกันทุกทาง
//   การ์ดงานบุคคลและใบที่แตกออกจากมัน (ใบสะท้อน · งานประจำ · สำเนา · จากเทมเพลต) ต้องยังไม่ออกไปถึงแอปนั้น
// เรียกผ่าน `runTool` ตัวเดียวกับที่ MCP เรียก · ทุกอย่างอยู่ในร้านชั่วคราว `qc-hrmask-<rand>` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-hr-mask.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, 1200);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => {
  cks.push({ id, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(3).toString("hex");
const TAG = `qc-hrmask-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];

try {
  const imp = async (p: string) => (await import(p)) as Any;
  const { createSystem } = await imp("@/lib/modules/system/service");
  const { createCard } = await imp("@/lib/modules/kanban/service");
  const { duplicateCard, updateCardFields } = await imp("@/lib/modules/kanban/cards");
  const { mirrorCard } = await imp("@/lib/modules/kanban/mirror");
  const TPL = await imp("@/lib/modules/kanban/card-templates");
  const { runTool } = await imp("@/lib/ai/tools");
  const { aiMemberActor } = await imp("@/lib/ai/actor");
  const { HR_CARD_HIDDEN_TH } = await imp("@/lib/ai/kanban-hr-mask");
  const { HR_GRANT_SKILL_TH } = await imp("@/lib/modules/hr/api/consent");

  const T = (await P.tenant.create({ data: { name: `QC HRMASK ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(T);
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const who: Record<string, { id: string; m: Any }> = {};
  const person = async (k: string, role: string, keys: string[]) => {
    const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name: `คน${k}` } });
    USERS.push(u.id);
    const m = await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions: Object.fromEntries(keys.map((x) => [x, true])), unitAccess: [], acceptedAt: new Date() } });
    who[k] = { id: u.id, m };
  };
  await person("owner", "OWNER", []);
  await person("staff", "STAFF", ["kanban.board.read", "kanban.board.create", "kanban.report.view", "kanban.card.create", "kanban.card.update", "kanban.card.move", "kanban.card.delete", "kanban.card.comment", "kanban.checklist.manage"]);

  const board = async (name: string, visibility: string) => {
    const b = await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS, name: `${name} ${rand}`, visibility } });
    const c = await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, name: "รอทำ", position: "a0" } });
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: b.id, userId: who.owner!.id, role: "ADMIN" } });
    return { id: b.id as string, col: c.id as string };
  };
  const [OPEN, SECRET, SIDE] = [await board("เปิด", "TENANT"), await board("ลับ", "PRIVATE"), await board("ข้างเคียง", "TENANT")];
  await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: OPEN.id, userId: who.staff!.id, role: "EDITOR" } });
  const past = new Date(Date.now() - 86_400_000);
  const own = { tenantId: T, systemId: SYS, actorUserId: who.owner!.id };
  const card = async (b: { col: string }, title: string, o: Any = {}) =>
    (await createCard({ tenantId: T, systemId: SYS, columnId: b.col, title, dueAt: past, assigneeUserId: who.owner!.id, createdById: who.owner!.id, ...o })).id as string;
  const hrTitle = (name: string, kind = "ลาป่วย") => `หาคนแทน: ${name}${rand} ${kind} 6 ม.ค.–7 ม.ค.`;
  const REAL = hrTitle("สมปอง"); // มีการ์ดจริง — อยู่บอร์ดลับที่ผู้เชื่อมต่อมองไม่เห็น
  const FAKE = hrTitle("สมปอง", "ลากิจ"); // เดาผิด
  const hid = await card(SECRET, REAL, { sourceType: "AUTOMATION", sourceKey: `hrleave:${rand}-1` });

  const ext = { grantId: `none-${rand}`, clientName: "QC", channel: "mcp" };
  const conv: Record<string, string> = {};
  const { grantConversation } = await imp("@/lib/oauth/grants"); // ห้องของการเชื่อม — ตัวเดียวกับทาง MCP
  for (const w of ["owner", "staff"]) conv[w] = await grantConversation({ tenantId: T, grantId: ext.grantId, clientName: "QC", actor: aiMemberActor(T, who[w]!.id, who[w]!.m), conversationId: null });
  const ask = async (w: string, tool: string, args: Any, external = true) =>
    (await runTool({ tenantId: T, systemId: SYS, conversationId: conv[w], actor: aiMemberActor(T, who[w]!.id, who[w]!.m), ...(external ? { external: ext } : {}) }, tool, args)) as string;
  /** ตัดสิ่งที่ต่างกันโดยธรรมชาติ (รหัส · เวลา · ชื่อที่ถาม) ⇒ สองคำตอบที่เหลือต้องเท่ากัน */
  const shape = (s: string, guess: string) => s.split(guess).join("<ชื่อที่ถาม>").replace(/cm[a-z0-9]{20,}/g, "ID").replace(/"(createdAt|updatedAt|at)":"[^"]*"/g, '"$1":"TS"');

  // ═══ A. เดาชื่อในคำสั่งเขียน — แค่เสนอก็ห้ามรู้คำตอบ ═══
  const mine = await card(OPEN, `งานของฉัน ${rand}`);
  const writes: [string, (g: string) => Any][] = [
    ["kanban_create_card", (g) => ({ boardId: OPEN.id, columnId: OPEN.col, title: g })],
    ["kanban_create_card", (g) => ({ boardId: OPEN.id, columnId: OPEN.col, title: "งาน", description: g })],
    ["kanban_update_card", (g) => ({ cardId: mine, title: g })],
    ["kanban_add_comment", (g) => ({ cardId: mine, body: g })],
    ["kanban_add_checklist", (g) => ({ cardId: mine, title: g })],
    ["kanban_archive_card", (g) => ({ cardId: mine, reason: g })],
    ["kanban_create_board", (g) => ({ name: g })],
    ["kanban_inbox_add", (g) => ({ title: g })],
  ];
  const told: string[] = [];
  for (const [t, a] of writes) {
    const [r, f] = [await ask("staff", t, a(REAL)), await ask("staff", t, a(FAKE))];
    const same = shape(r, REAL) === shape(f, FAKE) && r.includes("proposalId") && f.includes(FAKE);
    if (!same) told.push(`${t} ${Object.keys(a("")).join()}: ถูก=${r.slice(0, 160)} ผิด=${f.slice(0, 160)}`);
  }
  chk("A1", `เสนอเขียนด้วยชื่อที่เดา (${writes.length} แบบ): เดาถูกกับเดาผิดได้คำตอบแบบเดียวกัน`, told.length === 0, told);

  // ═══ B. เดาชื่อผ่านการ์ดของตัวเอง — การ์ดที่คนพิมพ์ชื่อตรงกันต้องไม่หาย ═══
  const [gR, gF] = [await board("เดาถูก", "TENANT"), await board("เดาผิด", "TENANT")];
  const [cR, cF] = [await card(gR, REAL, { assigneeUserId: who.staff!.id }), await card(gF, FAKE, { assigneeUserId: who.staff!.id })];
  for (const [c, g] of [[cR, REAL], [cF, FAKE]] as const) await P.kanbanComment.create({ data: { tenantId: T, cardId: c, body: g, authorUserId: who.staff!.id } });
  const reads: [string, (b: string, c: string, g: string) => Any][] = [
    ["kanban_list_cards", (b) => ({ boardId: b })],
    ["kanban_get_board", (b) => ({ boardId: b })],
    ["kanban_search_cards", (_b, _c, g) => ({ q: g, take: 5 })],
    ["kanban_overdue_report", (b) => ({ boardId: b })],
    ["kanban_card_detail", (_b, c) => ({ cardId: c })],
  ];
  const gone: string[] = [];
  for (const [t, a] of reads) {
    const [r, f] = [await ask("staff", t, a(gR.id, cR, REAL)), await ask("staff", t, a(gF.id, cF, FAKE))];
    if (shape(r, REAL).replace(/เดาถูก/g, "") !== shape(f, FAKE).replace(/เดาผิด/g, "") || !f.includes(FAKE)) gone.push(`${t}: ถูก=${r.slice(0, 200)} ผิด=${f.slice(0, 200)}`);
  }
  chk("B1", `อ่านการ์ดของตัวเองที่ตั้งชื่อตามที่เดา (${reads.length} เครื่องมือ): เห็นเหมือนกันทั้งเดาถูกและผิด`, gone.length === 0, gone);
  const mt = await ask("staff", "kanban_my_tasks", { assignee: "คนstaff" });
  chk("B2", "งานของฉัน: การ์ดของตัวเองที่ตั้งชื่อตามที่เดาอยู่ครบทั้งสองใบ", mt.includes(REAL) && mt.includes(FAKE), mt);

  // ═══ C. การปิดเดิมต้องอยู่ครบ — การ์ดงานบุคคลและใบที่แตกออกมา ═══
  const N = `วิชัย${rand}`; // ชื่อนี้มีเฉพาะบนการ์ดงานบุคคล ⇒ เจอในคำตอบ = รั่ว
  const src = `หาคนแทน: ${N} ลาป่วย 9 ม.ค.–9 ม.ค.`;
  const kids: Record<string, string> = {};
  kids.leave = await card(OPEN, src, { sourceType: "AUTOMATION", sourceKey: `hrleave:${rand}-2` });
  kids.life = await card(OPEN, `ครบทดลองงาน: ${N}`, { sourceType: "AUTOMATION", sourceKey: `hrlife:${rand}:PROBATION_END:2027-01-02` });
  kids.task = await card(OPEN, `ออกจากงาน: ${N} · คืนกุญแจ`, { sourceType: "AUTOMATION", sourceKey: `hrtask:${rand}` });
  kids.approval = await card(OPEN, `คำขออนุมัติ: ใบลา ${N}`, { sourceType: "AUTOMATION", sourceKey: `approval:gone-${rand}` });
  const secretSrc = await card(SECRET, `หาคนแทน: ${N} ลาคลอด`, { sourceType: "AUTOMATION", sourceKey: `hrleave:${rand}-3` });
  kids.mirror = (await mirrorCard(own, { cardId: kids.leave, toBoardId: SIDE.id })).mirrorId;
  kids.mirrorOfSecret = (await mirrorCard(own, { cardId: secretSrc, toBoardId: OPEN.id })).mirrorId;
  kids.child = await card(OPEN, src);
  await P.kanbanCard.update({ where: { id: kids.child }, data: { recurrenceParentId: kids.leave, recurrenceKey: `kanban.recur.${kids.leave}.2027-01-09` } });
  kids.copy = (await duplicateCard(own, kids.leave)).id;
  kids.copyOfCopy = (await duplicateCard(own, kids.copy)).id;
  const tpl = await TPL.saveAsCardTemplate(own, undefined, kids.leave, { name: `แบบ ${rand}` });
  kids.template = (await TPL.createCardFromTemplate(own, undefined, { templateId: tpl.id, columnId: OPEN.col, dueAt: past, assigneeUserIds: [who.owner!.id] })).id;
  const hand = await card(OPEN, `ซื้อถุงขยะ ${rand}`);
  await P.kanbanCardLink.create({ data: { tenantId: T, cardId: hand, linkType: "HR_LEAVE", linkId: `x-${rand}`, role: "RELATED", createdById: who.owner!.id } }).catch(() => null);
  const plainTpl = await TPL.saveAsCardTemplate(own, undefined, hand, { name: `แบบธรรมดา ${rand}` });
  const plainKid = (await TPL.createCardFromTemplate(own, undefined, { templateId: plainTpl.id, columnId: OPEN.col, title: `จากแบบธรรมดา ${rand}` })).id as string;
  const plainCopy = (await duplicateCard(own, hand)).id as string;

  const looks: [string, Any][] = [
    ["kanban_list_cards", { boardId: OPEN.id }], ["kanban_list_cards", { boardId: SIDE.id }], ["kanban_get_board", { boardId: OPEN.id }], ["kanban_get_board", { boardId: SIDE.id }],
    ["kanban_search_cards", { q: N }], ["kanban_search_cards", { take: 100 }], ["kanban_overdue_report", {}], ["kanban_my_tasks", {}], ["kanban_my_tasks", { assignee: "คนowner" }],
    ["kanban_board_summary", { boardId: OPEN.id }], ["kanban_list_boards", {}], ["kanban_workload_report", {}], ["kanban_list_rules", { boardId: OPEN.id }], ["kanban_card_detail", { cardId: hand }],
  ];
  const ids = Object.values(kids);
  const leaked: string[] = [];
  const seenByApp: string[] = [];
  for (const [t, a] of looks) {
    const s = await ask("owner", t, a);
    if (s.includes(N) || ids.some((i) => s.includes(i)) || s.includes("ลาคลอด")) leaked.push(`${t} ${cut(a)}: ${s.slice(Math.max(0, s.indexOf(N) - 80), s.indexOf(N) + 80)}`);
    if ((await ask("owner", t, a, false)).includes(N)) seenByApp.push(t);
  }
  chk("C1", `เครื่องมืออ่าน (${looks.length} คำถาม): ไม่มีการ์ดงานบุคคล ใบสะท้อน งานประจำ สำเนา หรือใบจากเทมเพลตของมัน`, leaked.length === 0, leaked);
  chk("C2", "คนในแอปถามเหมือนกันยังเห็นครบ (ข้อ C1 ไม่ได้ผ่านเพราะข้อมูลว่าง)", ["kanban_list_cards", "kanban_get_board", "kanban_search_cards", "kanban_overdue_report", "kanban_my_tasks"].every((t) => seenByApp.includes(t)), seenByApp);
  const direct: string[] = [];
  for (const [k, id] of Object.entries(kids)) { const s = await ask("owner", "kanban_card_detail", { cardId: id }); if (JSON.parse(s).error !== HR_GRANT_SKILL_TH) direct.push(`${k}: ${s.slice(0, 160)}`); }
  chk("C3", `เปิดการ์ดตรง ๆ ด้วยรหัส (${ids.length} แบบ) = ปฏิเสธ`, direct.length === 0, direct);
  const l = await ask("owner", "kanban_list_cards", { boardId: OPEN.id });
  chk("C4", "การ์ดทั่วไป สำเนาของมัน และใบจากเทมเพลตทั่วไป ยังเห็น", [hand, plainKid, plainCopy, mine].every((i) => l.includes(i)), l);

  // ═══ D. ข้อเสนอที่ชี้การ์ดงานบุคคลด้วยรหัส — ปิดเฉพาะชื่อที่เซิร์ฟเวอร์เติม ═══
  const aim: string[] = [];
  for (const [k, id] of Object.entries(kids)) {
    const s = await ask("owner", "kanban_add_comment", { cardId: id, body: "รับทราบ" });
    if (!s.includes("proposalId") || s.includes(N) || !s.includes(HR_CARD_HIDDEN_TH) || !s.includes("รับทราบ")) aim.push(`${k}: ${s.slice(0, 200)}`);
  }
  chk("D1", `เสนอทำกับการ์ดงานบุคคล (${ids.length} แบบ): ไม่บอกชื่อการ์ด ข้อความที่ผู้เรียกพิมพ์อยู่ครบ`, aim.length === 0, aim);
  const secretOf = await P.kanbanCard.findUnique({ where: { id: hid }, select: { title: true } });
  const [rr, rf] = [await ask("owner", "kanban_update_card", { cardId: hid, title: secretOf.title }), await ask("owner", "kanban_update_card", { cardId: hid, title: FAKE })];
  chk("D2", "รู้รหัสแล้วเดาชื่อ (เปลี่ยนชื่อเป็นคำเดา): เดาถูกกับผิดได้คำตอบแบบเดียวกัน", shape(rr, REAL) === shape(rf, FAKE) && rr.includes(HR_CARD_HIDDEN_TH) && rf.includes(FAKE), [rr, rf]);
  const pid = JSON.parse(rr).proposalId as string;
  const row = await P.aiProposal.findUnique({ where: { id: pid } });
  chk("D3", "ใบยืนยันในแอป (ที่คนกด) ยังเป็นข้อความเต็ม", row?.summary?.split(REAL).length === 3 && !row.summary.includes(HR_CARD_HIDDEN_TH), row?.summary);
  // เปลี่ยนชื่อการ์ดงานบุคคล = ใบสะท้อนเปลี่ยนตาม ยังปิดทั้งคู่
  await updateCardFields(own, kids.leave!, { title: `ชื่อใหม่ ${N}` });
  const after = [await ask("owner", "kanban_list_cards", { boardId: OPEN.id }), await ask("owner", "kanban_list_cards", { boardId: SIDE.id })];
  chk("C5", "เปลี่ยนชื่อการ์ดงานบุคคลแล้วยังปิด (ต้นฉบับ ใบสะท้อน สำเนาชื่อเก่า)", after.every((s) => !s.includes(N)), after);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((x) => x.includes("hr-mask")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC kanban hr-mask =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
