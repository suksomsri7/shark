// QC — รอบแก้ B2-R3 (ผู้ตรวจความปลอดภัยอิสระอ่าน B2d) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ "รอบแก้ B2-R3" + รายชื่อร้านที่อนุญาต
//   ผลที่ออกนอกร้านวัดจาก HTTP ขาออกจริง (เซิร์ฟเวอร์ในเครื่อง + ตัวส่งจริงของแพลตฟอร์ม) ไม่ใช่จากชื่อกฎ
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-b2-r3.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, cut, makeRunner, openShop, sleep } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("R3", "qc-b2-r3");

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r3");
  const { rand, T, OWNER, WORK, EDIT, SYS, board, mkCard, connect, call, S, isDone, isOffer, pending, rowOf, create, move, cardsNamed, colOf, setLevel, allow, ready, during, mkUser, kop } = q;
  const { executeProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const confirm = (id: string) => executeProposal({ role: "STAFF", unitAccess: ["*"], permissions: EDIT }, { tenantId: T }, id, { userId: WORK.userId });
  const B = await board("งาน");
  await setLevel("AUTO");
  ready(true);
  let G = await connect(WORK);
  const fresh = async () => { G = await connect(WORK); };
  const rule = (boardId: string | null, actions: Any[], x: Any = {}) => P.automationRule.create({ data: { tenantId: T, systemId: boardId ? SYS : null, boardId, name: "กฎ", kind: "RULE", event: "kanban.card.created", actionType: "NOTIFY", enabled: true, conditions: [], actions, ...x } });

  // ═══ H1 ผลที่ออกนอกร้าน / ต่อเนื่อง ═══
  await section("H1", async () => {
    const bad: string[] = [];
    let n = 0;
    /** สร้างและย้ายในบอร์ดใหม่ที่มี `setup` → ต้องเป็นข้อเสนอทั้งคู่ */
    const offers = async (what: string, setup: (b: Any) => Promise<Any[]>) => {
      await fresh();
      const b = await board(`บอร์ด ${what}`);
      const c = await mkCard("ใบเดิม", b.todo);
      const made = await setup(b);
      const [r1, r2] = [await create(G.tk, b, `${what} ${rand}`), await move(G.tk, c.id, b.doing)];
      n += 1;
      if (!(await pending(r1)) || (await cardsNamed(`${what} ${rand}`)) !== 0) bad.push(`สร้าง/${what}: ${cut(r1, 180)}`);
      if (!(await pending(r2)) || (await colOf(c.id)) !== b.todo) bad.push(`ย้าย/${what}: ${cut(r2, 180)}`);
      for (const [model, id] of made) await P[model].delete({ where: { id } });
      const back = await create(G.tk, b, `${what} คืน ${rand}`);
      if (!isDone(back)) bad.push(`ตัวเทียบ/${what}: เอาออกแล้วยังไม่ทำ ${cut(back, 180)}`);
    };
    const R = async (b: Any, actions: Any[], x: Any = {}) => [["automationRule", (await rule(b.id, actions, x)).id]] as Any[];
    await offers("กฎเว็บฮุค", (b) => R(b, [{ type: "webhook", params: { url: "https://a.example/x" } }]));
    await offers("กฎเปิดคำขออนุมัติ", (b) => R(b, [{ type: "open_approval", params: {} }]));
    await offers("กฎสร้างการ์ดต่อ", (b) => R(b, [{ type: "create_card", params: { boardId: b.id, title: "x" } }], { event: "kanban.card.moved" }));
    await offers("กฎเก็บการ์ด", (b) => R(b, [{ type: "comment", params: { text: "x" } }, { type: "archive", params: {} }]));
    await offers("กฎย้ายไปเสร็จ", (b) => R(b, [{ type: "move_column", params: { columnId: b.done } }], { event: "kanban.card.moved" }));
    const hook = (events: string[]) => P.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: events } });
    await offers("เว็บฮุคของร้านรับสร้างการ์ด", async () => [["webhookEndpoint", (await hook(["kanban.card.created"])).id]]);
    await offers("เว็บฮุคของร้านรับทุกเหตุการณ์", async () => [["webhookEndpoint", (await hook([])).id]]);
    await offers("กฎเว็บฮุคระดับร้าน", async () => [["automationRule", (await rule(null, [], { actionType: "WEBHOOK", actionConfig: { url: "https://a.example/r" }, event: "kanban.card.moved" })).id]]);
    chk("H1.1", `บอร์ดหรือร้านที่มีผลต่อเนื่องออกนอกมือ (${n} แบบ × สร้าง/ย้าย) = ข้อเสนอ · เอาออกแล้วทำทันทีได้`, bad.length === 0, bad);
    const calm: string[] = [];
    await fresh();
    const b2 = await board("กฎเบา");
    await rule(b2.id, [{ type: "comment", params: { text: "ทักทาย" } }, { type: "move_column", params: { columnId: b2.doing } }]);
    await rule(b2.id, [{ type: "webhook", params: { url: "https://a.example/x" } }], { enabled: false });
    const quiet = await P.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: ["pos.sale.paid"] } });
    const paused = await P.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: [], active: false } });
    if (!isDone(await create(G.tk, b2, `เบา ${rand}`))) calm.push("กฎในบอร์ด/ปิดอยู่/เว็บฮุคเรื่องอื่น");
    chk("H1.2", "ตัวเทียบ: กฎที่ทำแค่ในบอร์ด กฎที่ปิดอยู่ เว็บฮุคของเหตุการณ์อื่นหรือที่ปิดไว้ ไม่กัน", calm.length === 0, calm);
    await P.webhookEndpoint.deleteMany({ where: { id: { in: [quiet.id, paused.id] } } });
    await fresh();
    const [a1, a2] = [await create(G.tk, B, `มอบคนอื่น ${rand}`, { assigneeUserId: OWNER.userId }), await create(G.tk, B, `มอบตัวเอง ${rand}`, { assigneeUserId: WORK.userId })];
    chk("H1.3", "มอบหมายคนอื่นตอนสร้าง (แจ้งเตือนถึงเขา) = ข้อเสนอ · มอบหมายตัวเอง = ทำทันที", (await pending(a1)) && isDone(a2), [a1, a2]);

    // HTTP ขาออกจริง: ดักการต่อเครือข่ายพอร์ต 443 ของโพรเซส (ไม่ให้ออกเน็ต) แล้วระบายคิวเหตุการณ์ของร้านนี้ด้วยตัวส่งจริงของแพลตฟอร์ม
    const net = (await import("node:net")).default as Any;
    const out: string[] = [];
    const realConnect = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function (this: Any, ...a: Any[]) {
      const o = (Array.isArray(a[0]) ? a[0][0] : a[0]) as Any;
      if (Number(o?.port ?? a[0]) !== 443) return realConnect.apply(this, a);
      out.push(String(o?.servername ?? o?.host ?? "?"));
      process.nextTick(() => this.destroy(new Error("ข้อสอบ: ไม่ให้ออกเครือข่าย")));
      return this;
    };
    const drain = async () => {
      const { dispatchWebhooks } = (await import("@/lib/webhooks/service" as string)) as Any;
      const { runForEvent } = (await import("@/lib/automation/engine" as string)) as Any;
      const n0 = out.length;
      for (const e of (await P.outboxEvent.findMany({ where: { tenantId: T, type: { startsWith: "kanban." } } })) as Any[]) { await dispatchWebhooks({ tenantId: T, type: e.type, payload: e.payload }).catch(() => undefined); await runForEvent({ tenantId: T, type: e.type, payload: e.payload }).catch(() => undefined); }
      return out.length - n0;
    };
    await P.outboxEvent.deleteMany({ where: { tenantId: T } });
    out.length = 0;
    const b3 = await board("ยิงจริง");
    await P.webhookEndpoint.create({ data: { tenantId: T, url: "https://example.com/hook", secret: "s", eventsJson: ["kanban.card.created", "kanban.card.moved"] } });
    await rule(b3.id, [{ type: "webhook", params: { url: "https://example.com/board" } }]);
    await fresh();
    const secret = `ความลับ ${rand}`;
    const r = await create(G.tk, b3, secret);
    const n0 = await drain();
    const byHand = await confirm(S(r).proposalId);
    const n1 = await drain();
    net.Socket.prototype.connect = realConnect;
    chk("H1.4", "ร้านมีเว็บฮุคจริง: AI สั่งแล้วไม่มีอะไรออกจากร้านจนกว่าคนยืนยัน · ตัวเทียบ: คนยืนยันแล้วออกจริง", isOffer(r) && n0 === 0 && byHand.ok && n1 > 0, [r, n0, byHand, n1, out]);
    await P.webhookEndpoint.deleteMany({ where: { tenantId: T } });
    await P.automationRule.deleteMany({ where: { tenantId: T } });
    // กฎเพิ่งถูกเปิดระหว่างตรวจกับลงมือ
    await fresh();
    const b4 = await board("แทรกกฎ");
    const c4 = await mkCard("แทรกกฎ", b4.todo);
    const mid = await during(async (t) => { await t.$queryRawUnsafe(`SELECT "id" FROM "KanbanColumn" WHERE "id"=$1 FOR UPDATE`, b4.doing); await t.automationRule.create({ data: { tenantId: T, systemId: SYS, boardId: b4.id, name: "x", kind: "RULE", event: "kanban.card.moved", actionType: "NOTIFY", enabled: true, conditions: [], actions: [{ type: "webhook", params: { url: "https://a.example" } }] } }); }, () => move(G.tk, c4.id, b4.doing));
    chk("H1.5", "กฎที่ยิงออกนอกถูกเปิดหลังจองก่อนย้าย: ไม่ย้าย กลับไปรอคน", mid.waited && (await pending(mid.r)) && (await colOf(c4.id)) === b4.todo, mid);
    await P.automationRule.deleteMany({ where: { tenantId: T } });
  });

  // ═══ H2 ใบเก่าที่รออยู่ + ยิงใหม่ ═══
  await section("H2", async () => {
    await fresh();
    const t = `ใบเก่า ${rand}`;
    await setLevel("DRAFT");
    const old = await create(G.tk, B, t);
    await P.aiProposal.update({ where: { id: S(old).proposalId }, data: { createdAt: new Date(Date.now() - 3600_000) } });
    await setLevel("AUTO");
    const now = await create(G.tk, B, t);
    const late = await confirm(S(old).proposalId);
    chk("H2.1", "ใบเดิมยังรออยู่ แล้ว AI ยิงคำขอเดิม: ใช้ใบเดิม ทำครั้งเดียว · คนกดใบเก่าทีหลังไม่เกิดซ้ำ", isDone(now) && S(now).actionId === S(old).proposalId && late.ok === false && (await cardsNamed(t)) === 1, [old, now, late]);
    const t2 = `ใบเก่ามีคีย์ ${rand}`;
    await setLevel("DRAFT");
    const o2 = await create(G.tk, B, t2);
    await setLevel("AUTO");
    const n2 = await create(G.tk, B, t2, { idempotency_key: "ใหม่" });
    const l2 = await confirm(S(o2).proposalId);
    chk("H2.2", "ยิงใหม่ด้วยกุญแจใหม่: ทำแล้วใบคู่แฝดที่รออยู่ถูกปิดในธุรกรรมเดียวกัน คนกดไม่ได้อีก", isDone(n2) && l2.ok === false && (await cardsNamed(t2)) === 1 && (await rowOf(S(o2).proposalId)).status !== "PENDING", [o2, n2, l2]);
    const other = await connect(OWNER);
    await setLevel("DRAFT");
    const o3 = await create(other.tk, B, `ของอีกการเชื่อม ${rand}`);
    await setLevel("AUTO");
    const n3 = await create(G.tk, B, `ของอีกการเชื่อม ${rand}`);
    const diff = await create(G.tk, B, `เนื้อต่าง ${rand}`);
    chk("H2.3", "ตัวเทียบ: ใบของการเชื่อมอื่นไม่ถูกแตะ · เนื้อต่างไม่ใช่ใบเดียวกัน", isDone(n3) && (await rowOf(S(o3).proposalId)).status === "PENDING" && isDone(diff) && S(diff).actionId !== S(n3).actionId, [o3, n3, diff]);
  });

  // ═══ M1 ออกจากคอลัมน์เสร็จ ═══
  await section("M1", async () => {
    await fresh();
    const c = await mkCard("เสร็จแล้ว", B.done);
    await P.kanbanCard.update({ where: { id: c.id }, data: { completedAt: new Date("2026-12-01T00:00:00Z") } });
    const r = await move(G.tk, c.id, B.doing);
    const c2 = await mkCard("อยู่คอลัมน์เสร็จ ไม่มีเวลา", B.done);
    const r2 = await move(G.tk, c2.id, B.doing);
    const c3 = await mkCard("มีเวลาเสร็จ แต่อยู่คอลัมน์ธรรมดา", B.todo);
    await P.kanbanCard.update({ where: { id: c3.id }, data: { completedAt: new Date() } });
    const r3 = await move(G.tk, c3.id, B.doing);
    chk("M1.1", "ย้ายออกจากคอลัมน์เสร็จ หรือการ์ดที่มีเวลาเสร็จ = ข้อเสนอ เวลาเดิมไม่หาย (ไม่มีการย้อนแล้วแจ้งเสร็จซ้ำ)", (await pending(r)) && (await pending(r2)) && (await pending(r3)) && (await P.kanbanCard.findUnique({ where: { id: c.id } })).completedAt.toISOString() === "2026-12-01T00:00:00.000Z", [r, r2, r3]);
    const c4 = await mkCard("เสร็จกลางทาง", B.todo);
    const mid = await during(async (t) => { await t.$queryRawUnsafe(`SELECT "id" FROM "KanbanColumn" WHERE "id"=$1 FOR UPDATE`, B.doing); await t.kanbanCard.update({ where: { id: c4.id }, data: { completedAt: new Date() } }); }, () => move(G.tk, c4.id, B.doing));
    chk("M1.2", "การ์ดถูกทำเสร็จระหว่างจองกับย้าย: ไม่ย้าย", mid.waited && (await pending(mid.r)) && (await P.kanbanCard.findUnique({ where: { id: c4.id } })).completedAt !== null, mid);
  });

  // ═══ M2 การ์ดของระบบอื่นที่รู้จากรหัสต้นทาง ═══
  await section("M2", async () => {
    await fresh();
    const bad: string[] = [];
    for (const sk of ["pos-receipt-issue:1", "hrtask:1", "email:1", "journey:1", "review:1", "dorm.meter#1"]) {
      const c = await mkCard(`ของ ${sk}`, B.todo);
      await P.kanbanCard.update({ where: { id: c.id }, data: { sourceKey: `${sk}-${rand}` } });
      const r = await move(G.tk, c.id, B.doing);
      if (!(await pending(r)) || (await colOf(c.id)) !== B.todo) bad.push(`${sk}: ${cut(r, 150)}`);
    }
    chk("M2.1", "การ์ดที่ระบบอื่นเปิดไว้ (มีแค่รหัสต้นทาง 6 แบบ) = ข้อเสนอ", bad.length === 0, bad);
    const src = await mkCard("ต้นฉบับ", B.todo);
    const mir = await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, columnId: B.todo, title: "สะท้อน", mirrorOfId: src.id, position: "a5" } });
    const free = await move(G.tk, mir.id, B.doing);
    await P.kanbanCard.update({ where: { id: mir.id }, data: { columnId: B.todo } });
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: SYS, cardId: src.id, linkType: "PARTY", linkId: "p" } });
    const tied = await move(G.tk, mir.id, B.doing, { idempotency_key: "อีกครั้ง" });
    const src2 = await mkCard("ต้นฉบับ 2", B.todo);
    const mir2 = await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, columnId: B.todo, title: "สะท้อน 2", mirrorOfId: src2.id, position: "a6" } });
    await P.kanbanCard.update({ where: { id: src2.id }, data: { sourceKey: `hrtask:x${rand}` } });
    const tied2 = await move(G.tk, mir2.id, B.doing);
    chk("M2.2", "การ์ดสะท้อนที่ต้นฉบับผูกลูกค้า หรือเป็นของระบบอื่น = ข้อเสนอ · ตัวเทียบ: ต้นฉบับธรรมดา = ทำ", isDone(free) && (await pending(tied)) && (await pending(tied2)), [free, tied, tied2]);
    const mine = await create(G.tk, B, `สร้างแล้วย้าย ${rand}`);
    const mv = await move(G.tk, S(mine).entity.id, B.doing);
    chk("M2.3", "การ์ดที่ AI เพิ่งสร้างเองย้ายต่อได้ (รหัสที่ผูกกับข้อเสนอไม่นับเป็นระบบอื่น)", isDone(mine) && isDone(mv), [mine, mv]);
  });

  // ═══ M4 รู้ผลจริง ═══
  await section("M4", async () => {
    await fresh();
    const { appOpsOf } = (await import("@/lib/api/app-access" as string)) as Any;
    const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    const ops = appOpsOf(await loadAppModule("kanban")) as Any[];
    const breakAfter = (id: string) => { const o = ops.find((x) => x.id === id); const h = o.handler; o.handler = async (c: Any) => { await h(c); throw new Error("แจ้งเตือนล้ม"); }; return () => { o.handler = h; }; };
    let undo = breakAfter("cards.create");
    const t = `เขียนแล้วล้ม ${rand}`;
    const r = await create(G.tk, B, t);
    undo();
    const row = await rowOf(S(r).actionId ?? S(r).proposalId);
    const log = await P.aiActionLog.findFirst({ where: { proposalId: row.id } });
    chk("M4.1", "สร้างสำเร็จแล้วล้มตอนแจ้งเตือน: รู้จากรหัสที่ผูกว่าการ์ดเกิดแล้ว ตอบว่าทำแล้ว และมีบันทึกให้ย้อน", isDone(r) && (await cardsNamed(t)) === 1 && row.status === "EXECUTED" && row.autoGrantId === G.id && !!row.resultNote && log?.entityId === S(r).entity?.id && !!log?.undoableUntil, [r, row, log]);
    const c = await mkCard("ย้ายแล้วล้ม", B.todo);
    undo = breakAfter("cards.move");
    const m = await move(G.tk, c.id, B.doing);
    undo();
    const mlog = await P.aiActionLog.findFirst({ where: { proposalId: S(m).actionId ?? "x" } });
    chk("M4.2", "ย้ายสำเร็จแล้วล้มหลังจากนั้น: ตอบว่าทำแล้ว บันทึกมีคอลัมน์เดิมให้ย้อน", isDone(m) && (await colOf(c.id)) === B.doing && JSON.stringify(mlog?.payload ?? {}).includes(B.todo), [m, mlog]);
    const op = ops.find((x) => x.id === "cards.create");
    const h = op.handler;
    op.handler = async () => { throw new Error("ฐานหลุดก่อนเขียน"); };
    const n = await create(G.tk, B, `ไม่ได้เขียน ${rand}`);
    op.handler = h;
    const nrow = await rowOf(S(n).actionId ?? "x");
    chk("M4.3", "ล้มโดยหาหลักฐานไม่เจอ: ไม่บอกว่าทำแล้ว · ใบ FAILED ที่ยังรู้ว่า AI เป็นคนลองทำ", !isDone(n) && !isOffer(n) && nrow?.status === "FAILED" && nrow.autoGrantId === G.id && (await cardsNamed(`ไม่ได้เขียน ${rand}`)) === 0, [n, nrow]);
    // โพรเซสตายหลังจอง: สองใบค้าง EXECUTED ไม่มีผล — ใบหนึ่งการ์ดเกิดแล้ว อีกใบยัง
    const mk = (id: string, x: Any = {}) => P.aiProposal.create({ data: { id, tenantId: T, conversationId: row.conversationId, kind: "kanban.cards.create", summary: "ค้าง", payload: { opId: "cards.create", systemId: SYS, params: { id: B.id }, input: { columnId: B.todo, title: "ค้าง" } }, status: "EXECUTED", executedAt: new Date(Date.now() - 10 * 60_000), autoGrantId: G.id, autoClientName: "x", expiresAt: new Date(Date.now() + 3600_000), ...x } });
    const [s1, s2, s3, s4] = [await mk(`st1${rand}`), await mk(`st2${rand}`), await mk(`st3${rand}`, { executedAt: new Date() }), await mk(`st4${rand}`, { autoGrantId: null })];
    const card = await P.kanbanCard.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, columnId: B.todo, title: "ค้าง", position: "a7", sourceKey: `mcp-auto:${s1.id}` } });
    const { settleStuckImmediate } = (await import("@/lib/ai/immediate-outcome" as string)) as Any;
    await settleStuckImmediate(new Date());
    const [x1, x2, x3, x4] = [await rowOf(s1.id), await rowOf(s2.id), await rowOf(s3.id), await rowOf(s4.id)];
    const xlog = await P.aiActionLog.findFirst({ where: { proposalId: s1.id } });
    chk("M4.4", "โพรเซสตายหลังจอง: ตัวกวาดสรุปใบค้างจากหลักฐานจริง (เกิดแล้ว = สำเร็จ + บันทึก · ไม่เจอ = ไม่ทราบผล) · ใบที่เพิ่งเริ่มและใบที่คนกดไม่ถูกแตะ", x1.status === "EXECUTED" && !!x1.resultNote && xlog?.entityId === card.id && x2.status === "FAILED" && x2.autoGrantId === G.id && x3.status === "EXECUTED" && x3.resultNote === null && x4.status === "EXECUTED" && x4.resultNote === null, [x1, x2, x3, x4]);
    chk("M4.5", "ตัวกวาดอยู่ในงานรายชั่วโมง", /settleStuckImmediate/.test(readFileSync("src/app/api/cron/hourly/route.ts", "utf8")));
  });

  // ═══ M3 กุญแจกันซ้ำ ═══
  await section("M3", async () => {
    await fresh();
    const k = { idempotency_key: `k-${rand}` };
    const a = await create(G.tk, B, `กุญแจ ก ${rand}`, k);
    const b = await create(G.tk, B, `กุญแจ ข ${rand}`, k);
    const c = await mkCard("กุญแจข้ามคำสั่ง", B.todo);
    const d = await move(G.tk, c.id, B.doing, k);
    chk("M3.1", "กุญแจเดิมเนื้อต่าง (รวมต่างคำสั่ง) = ปฏิเสธ ไม่ทำ ไม่สร้างข้อเสนอ", isDone(a) && [b, d].every((r) => r.result?.isError === true && S(r).error?.code === "idempotency_conflict") && (await cardsNamed(`กุญแจ ข ${rand}`)) === 0 && (await colOf(c.id)) === B.todo && (await P.aiProposal.count({ where: { tenantId: T, summary: { contains: `กุญแจ ข ${rand}` } } })) === 0, [a, b, d]);
    const bads = [await create(G.tk, B, `กุญแจเสีย ${rand}`, { idempotency_key: "" }), await create(G.tk, B, `กุญแจเสีย ${rand}`, { idempotency_key: 5 }), await create(G.tk, B, `กุญแจเสีย ${rand}`, { idempotency_key: "x".repeat(201) })];
    chk("M3.2", "กุญแจผิดรูป = บอกว่าผิด ไม่ทำ", bads.every((r) => r.result?.isError === true) && (await cardsNamed(`กุญแจเสีย ${rand}`)) === 0, bads);
    await setLevel("DRAFT");
    const p = [await create(G.tk, B, `ปิดสวิตช์ ${rand}`, { idempotency_key: "p" }), await create(G.tk, B, `ปิดสวิตช์ ${rand}`, { idempotency_key: "p" }), await create(G.tk, B, `ปิดสวิตช์เนื้อต่าง ${rand}`, { idempotency_key: "p" })];
    await setLevel("AUTO");
    chk("M3.3", "สวิตช์ปิดอยู่: กุญแจยังกันข้อเสนอซ้ำ (ใบเดิม) และเนื้อต่างยังถูกปฏิเสธ", (await pending(p[0])) && S(p[0]).proposalId === S(p[1]).proposalId && S(p[2]).error?.code === "idempotency_conflict", p);
    await fresh();
    const z = await mkCard("ไปกลับ", B.todo);
    const seq = [await move(G.tk, z.id, B.doing), await move(G.tk, z.id, B.todo), await move(G.tk, z.id, B.doing), await move(G.tk, z.id, B.todo)];
    const cols = await P.kanbanActivity.count({ where: { cardId: z.id, type: "CARD_MOVED" } });
    chk("M3.4", "ย้าย ก→ข→ก→ข→ก ภายใน 2 นาที: ทุกครั้งทำจริง ไม่ตอบว่าทำแล้วทั้งที่การ์ดอยู่ที่อื่น", seq.every((r) => isDone(r) && !S(r).alreadyDone) && cols === 4 && (await colOf(z.id)) === B.todo, [seq, cols]);
    const same = await move(G.tk, z.id, B.todo);
    chk("M3.5", "ตัวเทียบ: ยิงซ้ำทั้งที่การ์ดอยู่ที่นั่นแล้ว = บอกว่าทำไปแล้ว", isDone(same) && S(same).alreadyDone === true, same);
    const y = await mkCard("กุญแจไปกลับ", B.todo);
    const y1 = await move(G.tk, y.id, B.doing, { idempotency_key: "y" });
    await P.kanbanCard.update({ where: { id: y.id }, data: { columnId: B.todo } });
    const y2 = await move(G.tk, y.id, B.doing, { idempotency_key: "y" });
    chk("M3.6", "กุญแจเดิม แต่การ์ดถูกย้ายไปแล้ว: ไม่ทำซ้ำ และไม่บอก done", isDone(y1) && !isDone(y2) && S(y2).alreadyDone === true && (await colOf(y.id)) === B.todo, [y1, y2]);
  });

  // ═══ M5 ชื่อแอปปลอม ═══
  await section("M5", async () => {
    const g = await connect(WORK, { clientName: "เจ้าของร้าน", redirectHost: "evil.example" });
    const r = await create(g.tk, B, `แอปปลอม ${rand}`);
    const row = await rowOf(S(r).actionId);
    const log = await P.auditLog.findFirst({ where: { tenantId: T, after: { path: ["proposalId"], equals: row.id } } });
    chk("M5.1", "แอปตั้งชื่อตัวเองว่า \"เจ้าของร้าน\": แถวและประวัติมีโฮสต์จริง คนที่เชื่อม และบอกว่าไม่รู้จักแอปนี้", isDone(r) && row.autoClientName.includes("evil.example") && log?.after?.clientHost === "evil.example" && log.after.clientKnown === false && log.actorId === WORK.userId, [row.autoClientName, log?.after]);
    const { connectionsWithSwitch } = (await import("@/lib/oauth/immediate" as string)) as Any;
    const list = (await connectionsWithSwitch(T, WORK.userId)) as Any[];
    const known = await connect(WORK, { clientName: "Claude", redirectHost: "claude.ai" });
    const list2 = (await connectionsWithSwitch(T, WORK.userId)) as Any[];
    chk("M5.2", "รายการการเชื่อมบอกโฮสต์และรู้จัก/ไม่รู้จัก", list.find((x) => x.id === g.id)?.known === false && list.find((x) => x.id === g.id)?.redirectHost === "evil.example" && list2.find((x) => x.id === known.id)?.known === true, [list.find((x) => x.id === g.id), list2.find((x) => x.id === known.id)]);
  });

  // ═══ L ═══
  await section("L", async () => {
    const { isAgentActor } = (await import("@/lib/api/actor" as string)) as Any;
    const { requirePerson } = (await import("@/lib/modules/kanban/api/guards" as string)) as Any;
    const who = { kind: "user", via: "mcp-auto", userId: "u", tenantId: T, systemId: SYS, scopes: [], membership: {} };
    let refused = false;
    try { requirePerson(who, "person_required", "x", "x"); } catch { refused = true; }
    chk("L1", "ช่องทาง mcp-auto นับเป็นผู้ช่วย ไม่ใช่คนกดเอง", isAgentActor(who) && refused && !isAgentActor({ ...who, via: "app" }));
    // F13.46: เลี่ยงด้วยทางอ้อมของ import
    const { atOnceViolations } = (await import("./at-once-paths.mts" as string)) as Any;
    const forms = ['import { planImmediate } from "../ai/immediate";', 'export * from "@/lib/ai/immediate";', 'const x = await import("../../lib/ai/immediate");', "import x from '@/lib/ai/../ai/immediate.ts';", 'const y = require("@/lib/api/immediate-ticket");', 'import type { T } from "@/lib/api/./immediate-ticket";', "const z = import(`@/lib/ai/immediate`);"];
    const caught = forms.map((s) => atOnceViolations("src/lib/oauth/evil.ts", s).length > 0);
    chk("L2", `เลี่ยงตัวตรวจทางลงมือด้วย path แบบอื่น (${forms.length} แบบ) = แดง · ไฟล์ที่อนุญาตและไฟล์ชื่อเดียวกันในโฟลเดอร์อื่นไม่แดง`, caught.every(Boolean) && atOnceViolations("src/lib/mcp/server.ts", 'import { planImmediate } from "@/lib/ai/immediate";').length === 0 && atOnceViolations("src/lib/oauth/x.ts", 'import { setGrantImmediate } from "./immediate";').length === 0, caught);
    // L3: ลำดับล็อก — เปลี่ยนบทบาทพร้อมการลงมือหลายสิบคู่
    const staff = (await import("@/lib/staff/service" as string)) as Any;
    const BOSS = await mkUser("boss", "OWNER");
    const dead: string[] = [];
    let ran = 0;
    for (let round = 0; round < 6; round++) {
      await setLevel("AUTO", BOSS.userId);
      const gs = await Promise.all(Array.from({ length: 5 }, () => connect(BOSS)));
      const role = round % 2 === 0 ? "MANAGER" : "OWNER";
      const rs = await Promise.all([
        ...gs.map((g, i) => create(g.tk, B, `คู่แข่ง ${round}.${i} ${rand}`)),
        staff.updateStaffAccess({ tenantId: T, actorUserId: OWNER.userId, membershipId: BOSS.membershipId, role }).catch((e: Error) => ({ error: `บทบาท ${e.message}` })),
        P.mcpOAuthGrant.update({ where: { id: gs[0]!.id }, data: { immediateAt: null } }).catch((e: Error) => ({ error: `สวิตช์ ${e.message}` })),
      ]);
      ran += gs.length;
      for (const r of rs) if (/deadlock|40P01/i.test(JSON.stringify(r))) dead.push(cut(r, 200));
      for (const r of rs.slice(0, gs.length)) if (!isDone(r) && !isOffer(r)) dead.push(`คำตอบแปลก ${cut(r, 200)}`);
    }
    const ops = (await P.opsLog?.findMany?.({ where: { tenantId: T } }).catch(() => [])) ?? [];
    chk("L3", `เปลี่ยนบทบาท/ปิดสวิตช์พร้อมการลงมือ ${ran} คู่: ไม่มี deadlock`, dead.length === 0 && !/deadlock|40P01/i.test(JSON.stringify(ops)), [dead, cut(ops, 300)]);
    await setLevel("AUTO");
    // L4: ร้านถูกแก้ค่าอื่นอยู่ (ถือแถวร้าน) ต้องไม่ค้าง
    await fresh();
    const hold = await during((t) => t.$executeRawUnsafe(`UPDATE "Tenant" SET "limits"="limits" WHERE "id"=$1`, T), () => Promise.race([create(G.tk, B, `ร้านถูกแก้ ${rand}`), sleep(9000).then(() => "ค้าง")]));
    chk("L4", "มีคนบันทึกตั้งค่าร้านอยู่ (แถวร้านถูกล็อก): การลงมือไม่ต้องรอ", isDone(hold.r), hold);
    // L5: บันทึกการเรียก
    const { appOpsOf } = (await import("@/lib/api/app-access" as string)) as Any;
    const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    const op = (appOpsOf(await loadAppModule("kanban")) as Any[]).find((x) => x.id === "cards.create");
    const h = op.handler;
    op.handler = async () => { throw new Error("x"); };
    const e = await create(G.tk, B, `บันทึกล้ม ${rand}`);
    op.handler = h;
    await sleep(500);
    const cl = await P.mcpCallLog.findFirst({ where: { tenantId: T, proposalId: S(e).actionId } });
    chk("L5", "คำตอบทันทีที่เป็น error ลงบันทึกการเรียกว่าไม่สำเร็จ", e.result?.isError === true && cl?.ok === false && !!cl.errorCode, [e, cl]);
    // L6: เพดานแบบเลื่อน
    const g = await connect(WORK);
    const { immediateLimits } = (await import("@/lib/ai/immediate" as string)) as Any;
    const seed = (n: number, ago: number) => P.aiProposal.createMany({ data: Array.from({ length: n }, (_, i) => ({ tenantId: T, conversationId: "x", kind: "kanban.cards.create", summary: "x", payload: {}, status: "EXECUTED", resultNote: "x", executedAt: new Date(Date.now() - ago), autoGrantId: g.id, expiresAt: new Date(), id: `L6${ago}${i}${rand}` })) });
    await seed(20, 40_000);
    await P.chatRateBucket.deleteMany({ where: { key: { in: immediateLimits({ tenantId: T, grantId: g.id }).map((x: Any) => x.key) } } });
    const over = await create(g.tk, B, `เลื่อน ${rand}`);
    await P.aiProposal.updateMany({ where: { autoGrantId: g.id }, data: { executedAt: new Date(Date.now() - 70_000) } });
    const ok = await create(g.tk, B, `เลื่อนผ่าน ${rand}`);
    chk("L6", "ทำไป 20 ครั้งใน 60 วินาทีล่าสุด (หน้าต่างนับเพิ่งเริ่มใหม่) = ข้อเสนอ · พ้นนาทีแล้ว = ทำ", (await pending(over)) && isDone(ok), [over, ok]);
  });

  // ═══ ข้อเพิ่ม ═══
  await section("X", async () => {
    const { withImmediateTicket, inputHashOf } = (await import("@/lib/api/immediate-ticket" as string)) as Any;
    const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
    const kops = (await import("@/lib/ai/kanban-ops" as string)) as Any;
    const actor = kops.userActor(T, SYS, { role: "OWNER", unitAccess: ["*"], permissions: {} }, OWNER.userId);
    const input = { columnId: B.todo, title: `ตั๋วฮอช ${rand}` };
    const params = { id: B.id };
    const tk = (x: Any = {}) => ({ module: "kanban", opId: "cards.create", tenantId: T, systemId: SYS, userId: OWNER.userId, proposalId: "p", grantId: "g", clientName: "x", clientHost: "h", clientKnown: false, op: kop("cards.create"), inputHash: inputHashOf(params, input), expiresAt: Date.now() + 30_000, check: async () => undefined, ...x });
    const run = (t: Any, i: Any = input, p: Any = params) => withImmediateTicket(t, () => runOpAsActor(kop("cards.create"), actor, { params: p, input: i, requestId: "x", audit: { proposalId: "p" } })).then(() => "ok", (e: Any) => e.code ?? e.message);
    const outs = [await run(tk(), { ...input, title: "อื่น" }), await run(tk(), input, { id: "อื่น" }), await run(tk({ expiresAt: Date.now() - 1 }))];
    chk("X.1", "ตั๋วผูกเนื้อคำสั่งและมีอายุ: เนื้อต่าง ปลายทางต่าง หรือหมดอายุ = ไม่ลงมือ · ตัวเทียบ: ตรงทุกอย่าง = ทำ", outs.every((x) => x === "human_confirmation_required") && (await run(tk())) === "ok" && (await cardsNamed(`ตั๋วฮอช ${rand}`)) === 1, outs);
    const NN = await mkUser("ไร้ชื่อ", "STAFF", EDIT, T, null);
    const b = await board("กฎมอบหมาย");
    await rule(b.id, [{ type: "assign", params: { userId: NN.userId } }], { enabled: false });
    await fresh();
    const lr = JSON.stringify(await call(G.tk, "kanban_list_rules", { boardId: b.id }));
    const { listRules } = (await import("@/lib/modules/kanban/automation" as string)) as Any;
    const web = JSON.stringify(await listRules({ tenantId: T, systemId: SYS, actorUserId: OWNER.userId }, { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, b.id));
    const { personName } = (await import("@/lib/modules/kanban/people" as string)) as Any;
    chk("X.2", "รายการกฎทาง AI ไม่มีอีเมลพนักงานที่ไม่ได้ตั้งชื่อ · หน้าเว็บก็ไม่แสดงอีเมล แสดงคำกลาง (K3b)", lr.includes("มอบหมาย") && !lr.includes("@qc.invalid") && web.includes("มอบหมาย") && !web.includes("@qc.invalid") && web.includes(personName(NN.userId, null)), [lr, web]);
    // สวิตช์ถูกปิดหลังจอง ก่อนย้าย
    const c = await mkCard("ปิดหลังจอง", B.todo);
    const bad: string[] = [];
    for (const [what, off, on] of [
      ["ร้าน", (t: Any) => t.aiSystemAccess.updateMany({ where: { tenantId: T, module: "kanban" }, data: { level: "DRAFT" } }), () => setLevel("AUTO")],
      ["การเชื่อม", (t: Any) => t.mcpOAuthGrant.update({ where: { id: G.id }, data: { immediateAt: null } }), () => P.mcpOAuthGrant.update({ where: { id: G.id }, data: { immediateAt: new Date() } })],
    ] as [string, (t: Any) => Promise<unknown>, () => Promise<unknown>][]) {
      const lockCol = (t: Any) => t.$queryRawUnsafe(`SELECT "id" FROM "KanbanColumn" WHERE "id"=$1 FOR UPDATE`, B.doing);
      // จองเสร็จแล้วติดที่คอลัมน์ → ปิดสวิตช์ (คนละธุรกรรม commit ทันที) → ปล่อยคอลัมน์
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const tx = P.$transaction(async (t: Any) => { await lockCol(t); await gate; }, { timeout: 40_000 });
      await sleep(400);
      const req = move(G.tk, c.id, B.doing, { idempotency_key: what });
      for (let i = 0; i < 40; i++) { await sleep(250); if (await P.aiProposal.count({ where: { tenantId: T, autoGrantId: G.id, status: "EXECUTED", resultNote: null } })) break; }
      await sleep(500);
      await off(P);
      open();
      await tx;
      const r = await req;
      await on();
      if (!(await pending(r)) || (await colOf(c.id)) !== B.todo) bad.push(`${what}: ${cut(r, 250)}`);
    }
    chk("X.3", "สวิตช์ชั้นใดชั้นหนึ่งถูกปิดหลังจองแล้วก่อนย้าย: ไม่ย้าย กลับไปรอคน", bad.length === 0, bad);
  });

  // ═══ รายชื่อร้านที่อนุญาต ═══
  await section("S", async () => {
    await fresh();
    const sw = (await import("@/lib/ai/secretary/immediate" as string)) as Any;
    await allow(false);
    await setLevel("DRAFT");
    const no = await sw.setImmediate(T, OWNER.userId, "kanban", true).then(() => "ok", (e: Any) => e.code);
    const view = (await sw.immediateView(T)).find((x: Any) => x.module === "kanban");
    await setLevel("AUTO"); // ค่าที่ค้างมาก่อนถูกถอดออกจากรายชื่อ
    const r = await create(G.tk, B, `ร้านไม่ได้รับอนุญาต ${rand}`);
    const tools = (await q!.rpc(G.tk, "tools/list")).result.tools as Any[];
    chk("S.1", "ร้านที่ไม่อยู่ในรายชื่อ: กดสวิตช์ไม่ได้ จอบอกว่ายังไม่เปิด · สวิตช์ที่ค้างไว้ไม่มีผล · รายการเครื่องมือเหมือนเดิม", no === "state_conflict" && view.ready === false && view.enabled === false && !!view.reason && (await pending(r)) && !tools.find((t) => t.name === "kanban_create_card").inputSchema.properties.idempotency_key, [no, view, r]);
    await allow(true);
    await setLevel("DRAFT");
    const yes = await sw.setImmediate(T, OWNER.userId, "kanban", true).then(() => "ok", (e: Any) => e.code);
    chk("S.2", "ตัวเทียบ: อยู่ในรายชื่อแล้วกดได้และทำทันทีได้", yes === "ok" && isDone(await create(G.tk, B, `ร้านได้รับอนุญาต ${rand}`)), yes);
    // ใบเดียวของสองระบบ: อนุญาตเฉพาะระบบที่ระบุ
    const SYS2 = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: "บอร์ดสอง", active: true } })).id as string;
    const b2 = (await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS2, name: "ระบบสอง", visibility: "TENANT" } })).id as string;
    const c2 = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS2, boardId: b2, name: "ทำ", sortOrder: 0, position: "a0" } })).id as string;
    const go = await connect(OWNER);
    const r2 = await call(go.tk, "kanban_create_card", { boardId: b2, columnId: c2, title: `ระบบสอง ${rand}`, systemName: "บอร์ดสอง" });
    chk("S.3", "ระบบที่สองของร้านซึ่งไม่ได้อนุญาต = ข้อเสนอ", await pending(r2), r2);
    await P.appSystem.delete({ where: { id: SYS2 } }).catch(() => undefined);
    // สคริปต์แพลตฟอร์ม
    const sh = (...a: string[]) => { const x = spawnSync("pnpm", ["exec", "tsx", "scripts/immediate-shop.mts", ...a], { encoding: "utf8", env: { ...process.env } }); return { code: x.status, out: `${x.stdout}${x.stderr}`.replace(/postgres\S+/g, "<url>") }; };
    const flag = async () => ((await P.appSystem.findUnique({ where: { id: SYS } })).settings as Any)?.mcpImmediate ?? null;
    await P.appSystem.update({ where: { id: SYS }, data: { settings: { other: { keep: 1 } } } });
    const dry = sh("set", q!.TAG, "kanban", "on", "--dry-run", "--by", "ทดสอบ", "--reason", "ข้อสอบ");
    const f0 = await flag();
    const on = sh("set", q!.TAG, "kanban", "on", "--by", "ทดสอบ", "--reason", "ข้อสอบ");
    const f1 = await flag();
    const keep = ((await P.appSystem.findUnique({ where: { id: SYS } })).settings as Any).other?.keep;
    const list = sh("list");
    const au = await P.auditLog.findFirst({ where: { tenantId: T, action: "platform.mcp_immediate.set" }, orderBy: { createdAt: "desc" } });
    await setLevel("AUTO");
    const off = sh("set", q!.TAG, "kanban", "off", "--by", "ทดสอบ", "--reason", "ข้อสอบ");
    const f2 = await flag();
    const noWho = sh("set", q!.TAG, "kanban", "on");
    const badMod = sh("set", q!.TAG, "account", "on", "--by", "x", "--reason", "x");
    chk("S.4", "สคริปต์: ลองดูไม่เขียน · เปิด/ปิดเขียนเฉพาะคีย์นี้ + ประวัติ (ใครสั่ง เหตุผล) · ไม่บอกใครสั่ง หรือระบบที่ไม่รองรับ = ไม่เขียน", dry.code === 0 && f0 === null && on.code === 0 && f1?.enabled === true && keep === 1 && list.code === 0 && list.out.includes(T) && au?.actorType === "SYSTEM" && au.after?.by === "ทดสอบ" && au.after?.reason === "ข้อสอบ" && off.code === 0 && f2 === null && noWho.code === 2 && badMod.code === 2, [dry, f0, on, f1, keep, list.code, au, off, f2, noWho.code, badMod.code]);
    // ไม่มีทางตั้งจากในแอป
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
    walk("src");
    const words = files.filter((f) => readFileSync(f, "utf8").includes("mcpImmediate"));
    chk("S.5", "ในโค้ดของแอปมีแต่ตัวอ่านคีย์นี้ (ร้าน คีย์ แอป AI ตั้งเองไม่ได้)", words.join() === "src/lib/core/immediate-shops.ts" && !/update|create|upsert|execute/i.test(readFileSync("src/lib/core/immediate-shops.ts", "utf8").replace(/\/\/.*/g, "")), words);
    ready(false);
    chk("S.6", "ของจริงยังปิดครบทุกชั้น: โมดูลยังไม่พร้อม ไม่มีคำสั่งประกาศ ไม่มี env · ค่าเริ่มต้นของร้านใหม่ = ไม่อนุญาต", q!.KANBAN_RISK.immediateReady === null && !Object.values(q!.KANBAN_RISK.rows as Any).some((x: Any) => x.immediate) && (await flag()) === null);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R3");
