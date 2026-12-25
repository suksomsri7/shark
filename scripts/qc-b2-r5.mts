// QC — รอบแก้ B2-R5 ของ "AI ทำทันที" · คำสั่งผู้คุม 24 ธ.ค. (R1 ถอยจาก H2 เพราะ N5 · R2 "มีคนทำต่อ" · R3 ตั๋วย้อน)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("R5", "qc-b2-r5");

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r5");
  const { rand, TAG, T, OWNER, WORK, EDIT, SYS, KANBAN_OPS, board, mkCard, connect, call, S, isDone, pending, rowOf, create, move, cardsNamed, colOf, setLevel, ready } = q;
  const { executeProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
  const confirm = (id: string) => executeProposal({ role: "STAFF", unitAccess: ["*"], permissions: EDIT }, { tenantId: T }, id, { userId: WORK.userId });
  const person = { kind: "user", module: "assistant", tenantId: T, systemId: "", userId: WORK.userId, via: "app", keyName: "จอ", scopes: [], membership: { role: "STAFF", unitAccess: ["*"], permissions: EDIT }, can: () => true };
  const run = (id: string, input: Any = {}) => runOpAsActor(ASSISTANT_OPS.find((o: Any) => o.id === id), person, { params: {}, input, requestId: TAG }).then((r: Any) => r.data);
  const listed = async (id: string) => ((await run("actions.list", { take: 100 })).items as Any[]).find((x) => x.id === id);
  const B = await board("งาน", "TENANT", [WORK]);
  await setLevel("AUTO");
  ready(true);

  await section("R1", async () => {
    const G = await connect(WORK);
    /** ใบที่ต้องรอคนทั้งที่เปิดทำทันทีอยู่ (ร้านมีเว็บฮุค) → คนกดยืนยัน → AI ยิงคำขอเดิม */
    const hook = async (on: boolean) => { if (on) await P.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: [] } }); else await P.webhookEndpoint.deleteMany({ where: { tenantId: T } }); };
    const byPerson = async (fire: () => Promise<Any>) => {
      await hook(true);
      const offer = await fire();
      const wait = await pending(offer);
      const ok = await confirm(S(offer).proposalId);
      await hook(false);
      return { id: S(offer).proposalId as string, ok: wait && ok.ok, again: await fire() };
    };
    const t1 = `คนยืนยัน ${rand}`;
    const a = await byPerson(() => create(G.tk, B, t1));
    chk("R1.1", "คนยืนยันใบสร้างแล้ว AI ยิงคำขอเดิม (ไม่มีกุญแจ) ใน 2 นาที: ใบเดิม การ์ดใบเดียว", a.ok && (await cardsNamed(t1)) === 1 && S(a.again).alreadyDone === true && isDone(a.again) && S(a.again).actionId === a.id, a);
    const t2 = `คนยืนยันมีกุญแจ ${rand}`;
    const b = await byPerson(() => create(G.tk, B, t2, { idempotency_key: "ร1" }));
    chk("R1.2", "แบบมีกุญแจ: ตอบว่าทำแล้ว ไม่ตอบว่าการ์ดถูกย้อนหรือถูกเก็บ", b.ok && (await cardsNamed(t2)) === 1 && isDone(b.again) && S(b.again).alreadyDone === true && S(b.again).changedSince === undefined, b);
    const t3 = `ไม่มีบันทึก ${rand}`;
    await hook(true);
    const o = await create(G.tk, B, t3);
    await confirm(S(o).proposalId);
    await P.aiActionLog.deleteMany({ where: { proposalId: S(o).proposalId } });
    await hook(false);
    const c = await create(G.tk, B, t3);
    chk("R1.3", "หาการ์ดของใบนั้นไม่เจอเลย (ไม่มีทั้งบันทึกและรหัส): ถือว่ายังอยู่ ไม่สร้างซ้ำ", (await cardsNamed(t3)) === 1 && S(c).alreadyDone === true, c);
    const card = await P.kanbanCard.findFirst({ where: { tenantId: T, title: t1 } });
    await P.kanbanCard.update({ where: { id: card.id }, data: { status: "ARCHIVED" } });
    const d = await create(G.tk, B, t1);
    chk("R1.4", "ตัวเทียบ: การ์ดที่คนยืนยันถูกเก็บเข้าคลังแล้ว สั่งเนื้อเดิม = คำขอใหม่ (ไม่ใช่ \"ทำไปแล้ว\") แต่รอคน (B2-R7 S-3)", (await pending(d)) && S(d).alreadyDone === undefined && (await cardsNamed(t1)) === 1, d);
    const mc = await mkCard("คนยืนยันย้าย", B.todo);
    const m = await byPerson(() => move(G.tk, mc.id, B.doing));
    const moved = await P.kanbanActivity.count({ where: { cardId: mc.id, type: "CARD_MOVED" } });
    chk("R1.5", "ย้ายที่คนยืนยันแล้ว AI ยิงซ้ำ: ย้ายครั้งเดียว", m.ok && moved === 1 && S(m.again).alreadyDone === true && (await colOf(mc.id)) === B.doing, [m, moved]);
  });

  await section("R2", async () => {
    process.env.LEKHA_MCP_AGENT_UNDO = "1";
    const G = await connect(WORK);
    const a = await create(G.tk, B, `มอบให้ตัวเอง ${rand}`, { assigneeUserId: WORK.userId });
    const id = S(a).entity?.id as string;
    const n = await P.kanbanActivity.count({ where: { cardId: id, type: "CARD_ASSIGNED" } });
    const row = await listed(S(a).actionId);
    const act = (x: Any) => P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: id, data: {}, ...x } });
    // กฎในบอร์ดทำต่อเอง: ย้ายและติดป้าย (มีรหัสกฎ — B2-R6 A-1: การย้ายของกฎเขียนรหัสแล้ว) — ไม่มีคนกด
    await act({ actorUserId: null, type: "CARD_MOVED", data: { automation: { ruleId: "r" } } });
    await act({ actorUserId: null, type: "CARD_LABELED", data: { labelIds: [], automation: { ruleId: "r" } } });
    const auto = await listed(S(a).actionId);
    chk("R2.1", "มอบหมายให้ตัวเองตอนสร้าง และผลของกฎ ไม่นับว่ามีคนทำต่อ", isDone(a) && n === 1 && row?.changedSince === false && auto?.changedSince === false, [a, n, row, auto]);
    const u = await call(G.tk, "leka_undo", { ids: [S(a).actionId] });
    chk("R2.2", "AI (ตอนเปิดธง) ย้อนการ์ดแบบนั้นได้", S(u).undone === 1, u);
    const mk = async (x: Any) => { const r = await create(G.tk, B, `ต่อ ${x.type} ${rand}`, { assigneeUserId: WORK.userId }); await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: S(r).entity.id, data: {}, ...x } }); return (await listed(S(r).actionId))?.changedSince; };
    const real = [await mk({ actorUserId: OWNER.userId, type: "CARD_ASSIGNED", data: { userIds: [OWNER.userId] } }), await mk({ actorUserId: WORK.userId, type: "CARD_UNASSIGNED", data: { userIds: [WORK.userId] } }), await mk({ actorUserId: OWNER.userId, type: "CARD_LABELED", data: { automation: { ruleId: "ปุ่ม" } } })];
    chk("R2.3", "ตัวเทียบ: คนมอบหมาย/ปลดทีหลัง หรือคนกดปุ่มกฎ = มีคนทำต่อ", real.every((x) => x === true), real);
    delete process.env.LEKHA_MCP_AGENT_UNDO;
  });

  await section("R3", async () => {
    const { withImmediateTicket, inputHashOf } = (await import("@/lib/api/immediate-ticket" as string)) as Any;
    const danger = (KANBAN_OPS as Any[]).filter((o) => o.kind === "danger");
    const go = async (op: Any, undo: boolean) => {
      let ran = false;
      const [params, input] = [{ id: "x" }, { reason: "ข้อสอบ" }];
      const fake = { ...op, action: "kanban.board.read", altActions: [], handler: async () => { ran = true; return {}; } };
      const t = { ...(undo ? { undo: true } : {}), module: "kanban", opId: op.id, tenantId: T, systemId: SYS, userId: OWNER.userId, proposalId: "undo-x", grantId: "g", clientName: "x", clientHost: "x", clientKnown: false, inputHash: inputHashOf(params, input), expiresAt: Date.now() + 9000, op: fake, check: async () => undefined };
      const actor = { kind: "user", module: "kanban", tenantId: T, systemId: SYS, userId: OWNER.userId, keyName: "x", scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true };
      await withImmediateTicket(t, () => runOpAsActor(op, actor, { params, input, requestId: "x", audit: { proposalId: "undo-x" } })).catch(() => undefined);
      return ran;
    };
    const ok: string[] = [], plain: string[] = [];
    for (const o of danger) { if (await go(o, true)) ok.push(o.id); if (await go(o, false)) plain.push(o.id); }
    const writes: string[] = [];
    for (const o of (KANBAN_OPS as Any[]).filter((x) => x.kind === "write")) if (await go(o, true)) writes.push(o.id);
    chk("R3.1", `ตั๋วย้อน: คำสั่งอันตราย ${danger.length} ตัว รันได้แค่ cards.archive · คำสั่งเขียนรันได้แค่ cards.move · ตั๋วธรรมดารันคำสั่งอันตรายไม่ได้เลย`, danger.length > 5 && ok.join() === "cards.archive" && writes.join() === "cards.move" && plain.length === 0, [ok, writes, plain]);
  });
  void rowOf;
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  delete process.env.LEKHA_MCP_AGENT_UNDO;
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R5");
