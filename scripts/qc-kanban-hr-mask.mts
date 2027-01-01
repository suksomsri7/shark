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
  const shape = (s: string, guess: string) => s.split(guess).join("<ชื่อที่ถาม>").replace(/cm[a-z0-9]{20,}/g, "ID").replace(/"(createdAt|updatedAt|at)":"[^"]*"/g, '"$1":"TS"').replace(/"contentVersion":"[^"]*"/g, '"contentVersion":"V"'); // contentVersion = ลายเซ็นของการ์ดใบนั้น (มีรหัสการ์ดอยู่ข้างใน) ต่างทุกใบเสมอ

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
  /** แม่แบบที่บันทึกจากการ์ดงานบุคคลไว้ก่อน K3v (ตั้งแต่ K3v บันทึกไม่ได้แล้ว — แถวเก่ายังอยู่ ตัวปิดต้องครอบต่อ) · รูปแถวเดียวกับ `saveAsCardTemplate` */
  const oldTpl = async (cardId: string, input: { name: string }): Promise<{ id: string }> => {
    const c = await P.kanbanCard.findUniqueOrThrow({ where: { id: cardId } });
    const t = await P.kanbanCardTemplate.create({ data: { tenantId: c.tenantId, systemId: c.systemId, boardId: c.boardId, name: input.name, title: c.title, sortOrder: 0, createdById: own.actorUserId } });
    await P.kanbanActivity.create({ data: { tenantId: c.tenantId, boardId: c.boardId, cardId, actorUserId: own.actorUserId, type: "BOARD_UPDATED", data: { cardTemplateCreated: t.name, cardTemplateId: t.id } } });
    return t;
  };
  const tpl = await oldTpl(kids.leave, { name: `แบบ ${rand}` });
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

  // ═══ E. ทางคัดชื่อการ์ดงานบุคคลไปการ์ดใหม่โดยเซิร์ฟเวอร์ (R1–R3) ═══
  const BT = await imp("@/lib/modules/kanban/templates");
  const AU = await imp("@/lib/modules/kanban/automation");
  const TITLES = await imp("@/lib/platform/hr-card-titles").catch(() => null);
  const actor = { userId: who.owner!.id, role: "OWNER", unitAccess: [], permissions: {} };
  /** แถวที่เกิดก่อนมีการจดต้นทาง = ไม่มีรหัสต้นทางในประวัติ */
  const forget = async (ids: string[]) => { for (const id of ids) await P.$executeRawUnsafe(`UPDATE "KanbanActivity" SET data = data - 'copiedFromCardId' WHERE "cardId" = $1`, id); };
  /** แอปที่ไม่ได้รับอนุญาตต้องไม่เห็นชื่อ ทุกทางที่อ่านได้ */
  const leaksOf = async (boardId: string, cards: string[], word: string): Promise<string[]> => {
    const out: string[] = [];
    for (const [t, a] of [["kanban_list_cards", { boardId }], ["kanban_get_board", { boardId }], ["kanban_search_cards", { q: word }], ["kanban_my_tasks", {}], ...cards.map((cardId) => ["kanban_card_detail", { cardId }])] as [string, Any][]) {
      const r = await ask("owner", t, a);
      if (r.includes(word) || (t !== "kanban_card_detail" && cards.some((c) => r.includes(c)))) out.push(`${t}: ${r.slice(Math.max(0, r.indexOf(word) - 60), r.indexOf(word) + 80)}`);
    }
    return out;
  };
  const cardsOn = async (boardId: string) => ((await P.kanbanCard.findMany({ where: { boardId }, select: { id: true, title: true } })) as Any[]);
  const SRC = await board("ต้นทาง", "TENANT");
  const W = `มานะ${rand}`;
  const heads = [`หาคนแทน: ${W} ลากิจ 3 มี.ค.–3 มี.ค.`, `ครบทดลองงาน: ${W} · 1 มี.ค.`, `สัญญาจ้างใกล้หมด: ${W} · 2 มี.ค.`, `รับพนักงานใหม่: ${W} · บัตรพนักงาน`, `ออกจากงาน: ${W} · คืนกุญแจ`];
  const keys = ["hrleave:", "hrlife:", "hrlife:", "hrtask:", "hrtask:"];
  const srcIds: string[] = [];
  for (const [i, t] of heads.entries()) srcIds.push(await card(SRC, t, { sourceType: "AUTOMATION", sourceKey: `${keys[i]}${rand}-e${i}` }));
  const pol = (await P.approvalPolicy.create({ data: { tenantId: T, name: TAG, entityType: "HrLeave", active: false } })).id as string;
  const req = (await P.approvalRequest.create({ data: { tenantId: T, policyId: pol, entityType: "HrLeave", entityId: "x", requestedById: who.owner!.id, idempotencyKey: `qc-${rand}` } })).id as string;
  srcIds.push(await card(SRC, `คำขออนุมัติ: ใบลา`, { sourceType: "AUTOMATION", sourceKey: `approval:${req}` }));
  const plainOnSrc = await card(SRC, `ล้างแอร์ ${rand}`);

  // R1 เทมเพลตบอร์ด
  const bt = await BT.saveBoardAsTemplate(own, actor, SRC.id, { name: `แม่แบบบอร์ด ${rand}` });
  // K3x: แม่แบบไม่พาการ์ดงานบุคคลไปแล้ว ⇒ เขียนการ์ดปลายทางตรง ๆ ตามรูปที่ `createBoardFromTemplate` รุ่นก่อนเขียน — ใบแบบนี้มีอยู่แล้วบนบอร์ดของร้าน และตัวปิดยังต้องครอบ
  const made = async (n: string, from = SRC.id) => {
    const b = await board(n, "TENANT");
    for (const [i, c] of (await cardsOn(from)).entries()) {
      const made1 = await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: b.id, columnId: b.col, title: c.title, sourceType: "TEMPLATE", createdById: who.owner!.id, cardNo: i + 1, sortOrder: i + 1, position: `b${String(i).padStart(4, "0")}V` } });
      await P.kanbanActivity.create({ data: { tenantId: T, boardId: b.id, cardId: made1.id, actorUserId: who.owner!.id, type: "CARD_CREATED", data: { title: c.title, columnId: b.col, sourceType: "TEMPLATE", copiedFromCardId: c.id } } });
    }
    return b.id;
  };
  const [bNew, bOld] = [await made("จากแม่แบบ"), await made("จากแม่แบบเดิม")];
  await forget((await cardsOn(bOld)).map((c) => c.id));
  const r1: string[] = [];
  for (const b of [bNew, bOld]) {
    const all = await cardsOn(b); const hrs = all.filter((c) => !c.title.startsWith("ล้างแอร์")); const text = await ask("owner", "kanban_list_cards", { boardId: b });
    if (hrs.length !== 6 || !text.includes(`ล้างแอร์ ${rand}`)) r1.push(`ข้อมูลทดสอบผิด ${all.length}: ${text.slice(0, 200)}`);
    r1.push(...(await leaksOf(b, hrs.map((c) => c.id), W)), ...(text.includes("คำขออนุมัติ: ใบลา") ? ["คำขออนุมัติ: ใบลา"] : []));
  }
  chk("E1", "บอร์ดจากเทมเพลตบอร์ด (จดต้นทาง และแถวเก่าที่ไม่ได้จด): การ์ดงานบุคคลทั้ง 6 ชนิดไม่ออก · การ์ดทั่วไปยังเห็น", r1.length === 0, r1);
  chk("E2", "รหัสต้นทางในเทมเพลตบอร์ดไม่ออกไปกับคำตอบรายการเทมเพลต", !srcIds.some((i) => JSON.stringify(bt).includes(i)) && !JSON.stringify(await BT.listTemplates(own)).includes(srcIds[0]!), JSON.stringify(bt).slice(0, 300));

  // R2 กฎอัตโนมัติสร้างการ์ดด้วย {ชื่อการ์ด}
  const DST = await board("ปลายทางกฎ", "TENANT");
  for (const [i, title] of ["{ชื่อการ์ด}", "ติดตาม: {ชื่อการ์ด}", "ติดตามงานใหม่"].entries()) {
    const rule = await AU.createRule(own, actor, { boardId: SRC.id, name: `ปุ่ม ${i} ${rand}`, kind: "CARD_BUTTON", conditions: [], actions: [{ type: "create_card", params: { boardId: DST.id, columnId: DST.col, title } }] });
    for (const id of i === 2 ? [srcIds[0]!] : [...srcIds.slice(0, 5), plainOnSrc]) await AU.runButton(own, actor, rule.id, { cardId: id });
  }
  const r2: string[] = [];
  for (const old of [false, true]) {
    const all = await cardsOn(DST.id); const hrs = all.filter((c) => c.title.includes(W));
    if (old) await forget(hrs.map((c) => c.id));
    const text = await ask("owner", "kanban_list_cards", { boardId: DST.id });
    if (hrs.length !== 10 || !text.includes(`ติดตาม: ล้างแอร์ ${rand}`) || !text.includes("ติดตามงานใหม่")) r2.push(`ข้อมูลทดสอบผิด ${all.length}: ${text.slice(0, 300)}`);
    r2.push(...(await leaksOf(DST.id, hrs.map((c) => c.id), W)));
  }
  chk("E3", "กฎอัตโนมัติที่คัด {ชื่อการ์ด} (ทั้งชื่อ และ “ติดตาม: …” · จดต้นทาง และแถวเก่า): ไม่ออก · การ์ดของกฎที่ไม่ได้คัดชื่อยังเห็น", r2.length === 0, r2);

  // R3 เทมเพลตการ์ดถูกเปลี่ยนชื่อ/ลบ — ทั้งใบที่สร้างก่อนและหลังเปลี่ยนชื่อ
  const TB = await board("แบบการ์ด", "TENANT");
  const V = `ปิติ${rand}`;
  const tplSrc = await card(TB, `หาคนแทน: ${V} ลาป่วย 5 มี.ค.–5 มี.ค.`, { sourceType: "AUTOMATION", sourceKey: `hrleave:${rand}-t` });
  const fromTpl = async (id: string) => (await TPL.createCardFromTemplate(own, undefined, { templateId: id, columnId: TB.col })).id as string;
  const [t1, t2] = [await oldTpl(tplSrc, { name: `ก ${rand}` }), await oldTpl(tplSrc, { name: `ข ${rand}` })];
  const made3 = [await fromTpl(t1.id), await fromTpl(t2.id)];
  await TPL.updateCardTemplate(own, undefined, t1.id, { name: `เปลี่ยนชื่อ ${rand}` });
  made3.push(await fromTpl(t1.id));
  await TPL.deleteCardTemplate(own, undefined, t2.id);
  const r3 = await leaksOf(TB.id, made3, V);
  await forget(made3);
  r3.push(...(await leaksOf(TB.id, made3, V)));
  chk("E4", "ใบจากเทมเพลตการ์ดที่ถูกเปลี่ยนชื่อ (สร้างก่อน/หลัง) และที่ถูกลบ: ไม่ออก ทั้งที่จดต้นทางและแถวเก่า", r3.length === 0, r3);
  // ต้นทางถูกคนเปลี่ยนชื่อจนไม่เหลือรูปแบบ ⇒ พึ่งรหัสต้นทางอย่างเดียว
  const free = `${V} ไม่มา`;
  await updateCardFields(own, tplSrc, { title: free });
  const t3 = await oldTpl(tplSrc, { name: `ค ${rand}` });
  const beforeRename = await fromTpl(t3.id);
  await TPL.updateCardTemplate(own, undefined, t3.id, { name: `ง ${rand}` });
  const afterRename = await fromTpl(t3.id);
  await TPL.deleteCardTemplate(own, undefined, t3.id);
  const bFree = await made("จากแม่แบบ 2", TB.id);
  const ruleFree = await AU.createRule(own, actor, { boardId: TB.id, name: `ปุ่มท้าย ${rand}`, kind: "CARD_BUTTON", conditions: [], actions: [{ type: "create_card", params: { boardId: DST.id, columnId: DST.col, title: "ดู {ชื่อการ์ด}" } }] });
  await AU.runButton(own, actor, ruleFree.id, { cardId: tplSrc });
  const r5 = [...(await leaksOf(TB.id, [beforeRename, afterRename], V)), ...(await leaksOf(bFree, (await cardsOn(bFree)).map((c) => c.id), V)), ...(await leaksOf(DST.id, (await cardsOn(DST.id)).filter((c) => c.title.includes(V)).map((c) => c.id), V))];
  chk("E5", "ต้นทางที่คนตั้งชื่อใหม่เองแล้วถูกคัดผ่านสามทาง: ไม่ออก (พึ่งรหัสต้นทางที่จดไว้)", r5.length === 0, r5);

  // H1 ต้องไม่กลับมาทางรูปแบบ: ใบที่เซิร์ฟเวอร์สร้างจากชื่อที่คนเดาเอง ถูก/ผิดได้ผลเดียวกัน
  const G = [await board("เดาแบบถูก", "TENANT"), await board("เดาแบบผิด", "TENANT")];
  const guesses: string[] = [];
  for (const [i, g] of [REAL, FAKE].entries()) {
    const b = G[i]!; const s = await card(b, g, { assigneeUserId: null });
    const t = await TPL.saveAsCardTemplate(own, undefined, s, { name: `เดา ${i} ${rand}` });
    const kid = (await TPL.createCardFromTemplate(own, undefined, { templateId: t.id, columnId: b.col })).id as string;
    const rule = await AU.createRule(own, actor, { boardId: b.id, name: `เดา ${rand}`, kind: "CARD_BUTTON", conditions: [], actions: [{ type: "create_card", params: { boardId: b.id, columnId: b.col, title: "ติดตาม: {ชื่อการ์ด}" } }] });
    await AU.runButton(own, actor, rule.id, { cardId: s });
    const parts = [await ask("owner", "kanban_list_cards", { boardId: b.id }), await ask("owner", "kanban_get_board", { boardId: b.id }), await ask("owner", "kanban_card_detail", { cardId: kid }), await ask("owner", "kanban_card_detail", { cardId: s }), await ask("owner", "kanban_add_comment", { cardId: kid, body: g }), await ask("owner", "kanban_update_card", { cardId: s, title: g }), await ask("owner", "kanban_create_card", { boardId: b.id, columnId: b.col, title: g })];
    guesses.push(shape(parts.join("\n"), g).replace(/เดาแบบ(ถูก|ผิด)/g, "B"));
  }
  chk("E6", "เดาถูกกับเดาผิดผ่านใบที่เซิร์ฟเวอร์คัดชื่อ (เทมเพลต · กฎ) และข้อเสนอ: คำตอบแบบเดียวกัน · การ์ดที่คนพิมพ์เองยังเห็น", guesses[0] === guesses[1] && guesses[0]!.includes("<ชื่อที่ถาม>"), guesses);

  // เพดานความลึก: ไล่ต้นทางไม่สุดใน 20 ชั้น = ซ่อน
  const D = await board("ลึก", "TENANT");
  const chain: string[] = [];
  for (let i = 0; i < 24; i++) { const id = await card(D, `ชั้น ${i} ${rand}`); if (i) await P.kanbanCard.update({ where: { id }, data: { recurrenceParentId: chain[i - 1] } }); chain.push(id); }
  const deep = [];
  for (const i of [0, 10, 20, 23]) deep.push(!!JSON.parse(await ask("owner", "kanban_card_detail", { cardId: chain[i]! })).error);
  chk("E7", "สายต้นทาง 24 ชั้นของการ์ดทั่วไป: ≤ 20 ชั้นยังเห็น · เกิน = ปฏิเสธ (ไม่ไล่ไม่รู้จบ)", JSON.stringify(deep) === "[false,false,false,true]", deep);

  // L1: ชื่อในสรุปไม่ตรงกับชื่อในฐาน (ถูกเปลี่ยนระหว่างนั้น / รูปสรุปเปลี่ยน) ⇒ ไม่คืนสรุปเต็ม
  const MASK = await imp("@/lib/ai/kanban-hr-mask");
  const HIDE = { leave: true, people: true, approvals: true };
  const l1 = MASK.hideHrTarget ? [await MASK.hideHrTarget(T, HIDE, `แก้ไขการ์ดงาน · การ์ด "#1 หาคนแทน: ${V} ลาป่วย"`, { params: { id: tplSrc } }), await MASK.hideHrTarget(T, HIDE, `รูปใหม่ — ${free}`, { params: { id: tplSrc } }), await MASK.hideHrTarget(T, HIDE, `แก้ ${free}`, { params: { id: plainOnSrc } })] : [];
  chk("E8", "การ์ดงานบุคคลที่ชื่อไม่ตรงหัวสรุป = คำกลาง ไม่ใช่สรุปเต็ม · การ์ดทั่วไปคืนตามเดิม", l1.length === 3 && !l1[0]!.includes(V) && l1[0]!.includes(HR_CARD_HIDDEN_TH) && !l1[1]!.includes(V) && l1[2] === `แก้ ${free}`, l1);
  chk("E9", "คำขึ้นต้นมาจากชุดเดียวกับสะพานที่สร้างชื่อ (hr-card-titles)", !!TITLES && TITLES.leaveCardTitle(W, "กิจ", "3 มี.ค.–3 มี.ค.") === heads[0] && TITLES.lifeCardTitle("PROBATION_END", W, "1 มี.ค.") === heads[1] && TITLES.lifeCardTitle("CONTRACT_END", W, "2 มี.ค.") === heads[2] && TITLES.lifeCardTitle("ONBOARDING", W, "บัตรพนักงาน") === heads[3] && TITLES.lifeCardTitle("OFFBOARDING", W, "คืนกุญแจ") === heads[4], TITLES ? Object.keys(TITLES) : "ไม่มีไฟล์");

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
