// QC — รอบแก้ B2-R8 · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ B2-R8 (ข้อ 1–9)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop, appDoor, beforeClaim, CMDS } = await import("./qc-immediate-lib.mjs");
const { readFileSync } = await import("node:fs");
const { chk, section, end } = makeRunner("R8", "qc-b2-r8");
const H = 3600_000;

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r8");
  const { rand, TAG, T, SYS, OWNER, WORK, EDIT, board, mkCard, connect, call, S, isDone, pending, create, move, cardsNamed, colOf, setLevel, allow, ready, during, mkUser } = q;
  const { tok, hit } = await appDoor(TAG, T);
  const { executeProposal, rejectProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const seat = { role: "STAFF", unitAccess: ["*"], permissions: EDIT };
  const conv = { tenantId: T, actor: aiMemberActor(T, WORK.userId, seat) };
  const PEER = await mkUser("peer", "STAFF", EDIT);
  const B = await board("งาน", "TENANT", [WORK, PEER]);
  const [boss, staff] = await Promise.all([OWNER, WORK].map(tok));
  await setLevel("AUTO");
  ready(true);
  const offer = async (fire: () => Promise<Any>): Promise<string> => { await setLevel("DRAFT"); const o = await fire(); await setLevel("AUTO"); if (!(await pending(o))) throw new Error(`ไม่ได้ข้อเสนอ ${JSON.stringify(o).slice(0, 300)}`); return S(o).proposalId; };
  const statusOf = async (r: Any) => (await P.kanbanCard.findUnique({ where: { id: S(r).entity?.id ?? "x" } }))?.status as string | undefined;
  const listed = async (id: string) => ((await hit(staff, "GET", "actions?take=100")).data?.items as Any[] | undefined)?.find((x) => x.id === id);
  const undo = (ids: string[], x: Any = {}) => hit(staff, "POST", "actions/undo", { ids, ...x });
  const wipe = () => P.aiProposal.deleteMany({ where: { tenantId: T, status: "PENDING" } });
  let k = 0;
  const key = () => ({ idempotency_key: `ก${++k}${rand}` });

  await section("1", async () => {
    const [G, G2] = [await connect(WORK), await connect(PEER)];
    const t = `คนย้อน ${rand}`;
    const a = await create(G.tk, B, t, { description: "เดิม" });
    const u = await undo([S(a).actionId]);
    const tries = [await create(G.tk, B, t, { description: "เดิม", ...key() }), await create(G.tk, B, t, { description: "แก้คำ", ...key() }), await create(G2.tk, B, t)];
    const wait = await Promise.all(tries.map(pending));
    chk("1.1", "คนกดย้อนการ์ดที่ AI สร้าง = คำปฏิเสธ: AI สร้างซ้ำทันทีไม่ได้ (กุญแจใหม่ · แก้คำอธิบาย · การเชื่อมของเพื่อน)", isDone(a) && u.data?.undone === 1 && wait.every(Boolean) && (await cardsNamed(t)) === 1, tries);
    const c = await mkCard("คนย้อนย้าย", B.todo);
    const mv = await move(G.tk, c.id, B.doing);
    await undo([S(mv).actionId]);
    const again = await move(G.tk, c.id, B.doing, key());
    chk("1.2", "ย้ายเหมือนกัน", (await pending(again)) && (await colOf(c.id)) === B.todo, again);
    await wipe();
    await P.aiActionLog.updateMany({ where: { proposalId: S(a).actionId, kind: "kanban.cards.create" }, data: { undoneAt: new Date(Date.now() - 49 * H) } });
    await P.kanbanCard.update({ where: { id: S(a).entity.id }, data: { archivedAt: new Date(Date.now() - 49 * H) } }); // B2-R9: การ์ดที่คนเก็บก็นับจากเวลาที่เก็บ
    const late = await create(G.tk, B, t, { description: "เดิม", ...key() });
    process.env.LEKHA_MCP_AGENT_UNDO = "1";
    const t2 = `AI ย้อนเอง ${rand}`;
    const b = await create(G.tk, B, t2);
    const au = await call(G.tk, "leka_undo", { ids: [S(b).actionId] });
    delete process.env.LEKHA_MCP_AGENT_UNDO;
    const b2 = await create(G.tk, B, t2, key());
    const t3 = `ไม่ถูกย้อน ${rand}`;
    const free = [await create(G.tk, B, t3), await create(G.tk, B, t3, key())];
    chk("1.3", "ตัวเทียบ: ย้อนเกินสองวันแล้ว · AI ย้อนเอง · ไม่เคยถูกย้อน = ทำได้ตามเดิม", isDone(late) && S(au).undone === 1 && isDone(b2) && free.every(isDone), [late, au, b2, free]);
  });

  await section("2", async () => {
    const G = await connect(WORK);
    const t = `ปฏิเสธชื่อนี้ ${rand}`;
    const no = await offer(() => create(G.tk, B, t, { description: "ยาว", dueAt: "2027-01-10T10:00:00.000Z", labels: ["ด่วน"], assigneeUserId: PEER.userId }));
    await rejectProposal(conv, no);
    const col = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: SYS, boardId: B.id, name: "อีกคอลัมน์", sortOrder: 5, position: "a5" } })).id;
    const tries: [string, Any][] = [
      ["ตัดทุกอย่างเหลือชื่อ", await create(G.tk, B, t, key())],
      ["แก้คำอธิบาย", await create(G.tk, B, t, { description: "สั้น", ...key() })],
      ["เปลี่ยนวัน", await create(G.tk, B, t, { dueAt: "2027-02-01T10:00:00.000Z", ...key() })],
      ["เปลี่ยนคอลัมน์", await create(G.tk, { ...B, todo: col }, t, key())],
      ["มอบให้ตัวเอง", await create(G.tk, B, t, { assigneeUserId: WORK.userId, ...key() })],
      ["อักขระมองไม่เห็น", await create(G.tk, B, `${t}​`, key())],
    ];
    const bad: Any[] = [];
    for (const [name, r] of tries) if (!(await pending(r))) bad.push([name, S(r)]);
    chk("2.1", "คนปฏิเสธการสร้าง: ตัดหรือเปลี่ยนช่องอื่นแล้วลองใหม่ไม่หลุด (เทียบ ระบบ+บอร์ด+ชื่อ · 6 แบบ)", bad.length === 0 && (await P.kanbanCard.count({ where: { tenantId: T, title: { startsWith: "ปฏิเสธชื่อนี้" } } })) === 0, bad);
    const t2 = `ยืนยันแล้ว ${rand}`;
    const yes = await offer(() => create(G.tk, B, t2, { description: "ก" }));
    await executeProposal(seat, { tenantId: T }, yes, { userId: WORK.userId });
    const [same, diff] = [await create(G.tk, B, t2, { description: "ก", ...key() }), await create(G.tk, B, t2, { description: "ข", ...key() })];
    chk("2.2", "ใบที่คนยืนยัน: เทียบเนื้อเต็มเหมือนเดิม (เนื้อต่าง = งานใหม่)", (await pending(same)) && isDone(diff), [same, diff]);
  });

  await section("6", async () => {
    const G = await connect(WORK);
    const t = `ยืนยันแล้วล้ม ${rand}`;
    const id = await offer(() => create(G.tk, B, t));
    await P.aiProposal.update({ where: { id }, data: { status: "FAILED", executedAt: null, resultNote: "ล้ม" } });
    const a = await create(G.tk, B, t, key());
    const wait = await pending(a);
    await wipe();
    await P.aiProposal.update({ where: { id }, data: { createdAt: new Date(Date.now() - 49 * H) } });
    const b = await create(G.tk, B, t, key());
    chk("6.1", "ใบที่คนยืนยันแล้วล้ม: นับว่าคนตัดสินไปแล้ว (จากเวลาเสนอ) · ตัวเทียบ: เกินสองวัน", wait && isDone(b), [a, b]);
  });

  await section("8", async () => {
    const G = await connect(WORK);
    const t = `ท่ามกลางใบเยอะ ${rand}`;
    const mk = (i: number, title: string) => ({ id: `md${i}${rand}`, tenantId: T, conversationId: "x", kind: "kanban.cards.create", summary: "x", payload: { opId: "cards.create", systemId: SYS, params: { id: B.id }, input: { columnId: B.todo, title, description: "ย".repeat(4000) } }, status: "REJECTED", expiresAt: new Date() });
    await P.aiProposal.createMany({ data: Array.from({ length: 600 }, (_, i) => mk(i, `อื่น ${i}`)) });
    const t0 = Date.now();
    const ok = await create(G.tk, B, t);
    const ms = Date.now() - t0;
    await P.aiProposal.create({ data: mk(700, `ถูกปฏิเสธในกอง ${rand}`) });
    const no = await create(G.tk, B, `ถูกปฏิเสธในกอง ${rand}`);
    chk("8.1", "ร้านที่มีใบที่คนตัดสินแล้วหลายร้อยใบ: งานใหม่ยังทำได้ และงานที่ถูกปฏิเสธในกองนั้นยังถูกกัน", isDone(ok) && (await pending(no)), [ok, ms, no]);
    const t2 = `ปฏิเสธสวนทาง ${rand}`;
    const race = await beforeClaim(() => P.aiProposal.create({ data: mk(800, t2) }), () => create(G.tk, B, t2)); // B2-R9: คำขอผ่านการเทียบกองใหญ่แล้ว กำลังจะเข้าธุรกรรมที่จอง
    chk("8.2", "คนปฏิเสธหลังเทียบกองใหญ่ ก่อนจอง: ในธุรกรรมเห็นใบใหม่ ไม่ทำ", race.hit === 1 && (await pending(race.r)) && (await cardsNamed(t2)) === 0, race);
    await P.aiProposal.deleteMany({ where: { tenantId: T, conversationId: "x" } });
  });

  await section("4", async () => {
    const G = await connect(WORK);
    const made: Any[] = [];
    for (let i = 0; i < 5; i++) made.push(await create(G.tk, B, `หน้า ${i} ${rand}`));
    const ids = made.map((m) => S(m).actionId).reverse();
    const get = async (c?: string) => { const r = await hit(staff, "GET", `actions?take=2&state=done&connectionId=${G.id}${c ? `&cursor=${encodeURIComponent(c)}` : ""}`); return { ids: (r.data?.items ?? []).map((x: Any) => x.id) as string[], next: r.data?.nextCursor as string }; };
    const p1 = await get();
    await undo([ids[1]]); // ใบท้ายหน้าแรกออกจากตัวกรอง
    const p2 = await get(p1.next);
    const p3 = await get(p2.next);
    const junk = await hit(staff, "GET", "actions?cursor=xx");
    chk("4.1", "ใบท้ายหน้าถูกย้อนระหว่างเลื่อน: หน้าถัดไปยังต่อถูกที่ · cursor มั่ว = ว่าง", p1.ids.join() === ids.slice(0, 2).join() && p2.ids.join() === ids.slice(2, 4).join() && p3.ids.join() === ids[4] && p3.next === null && junk.data?.items?.length === 0, [ids, p1, p2, p3]);
  });

  await section("5", async () => {
    const row = async () => (await hit(boss, "GET", "immediate")).data?.items?.find((x: Any) => x.module === "kanban");
    const fine = await row();
    const EX = await mkUser("ex", "MANAGER", {});
    await setLevel("AUTO", EX.userId);
    const left = await row();
    await allow(false);
    const out = await row();
    await allow(true);
    const fix = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS });
    const back = await row();
    chk("5.1", "เปิดไว้แต่ไม่มีผลเพราะคนเปิดไม่ใช่เจ้าของแล้ว: มีธงให้จอแสดงปุ่มเปิดใหม่ พร้อมเหตุ และกดแล้วใช้ได้ · ตัวเทียบ: มีผลอยู่ / ร้านนอกรายชื่อ = ไม่มีธง", fine?.needsReopen === false && left?.switchedOn === true && left.enabled === false && left.needsReopen === true && !!left.reason && out?.needsReopen === false && fix.status === 200 && back?.enabled === true && back.needsReopen === false, [fine, left, out, fix, back]);
    await setLevel("AUTO");
  });

  await section("7", async () => {
    const G = await connect(WORK, { immediateAt: null });
    await setLevel("DRAFT");
    let freed = 0;
    const hold = (userId: string, fire: () => Promise<Any>) => during(async (tx: Any) => { await tx.$queryRawUnsafe(`SELECT "id" FROM "Membership" WHERE "tenantId"=$1 AND "userId"=$2 FOR UPDATE`, T, userId); }, fire).then((r) => r);
    const t0 = Date.now();
    const a = await hold(WORK.userId, () => hit(staff, "PUT", `connections/${G.id}/immediate`, { enabled: true, commands: CMDS }));
    const b = await hold(OWNER.userId, () => { freed = Date.now(); return hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }); });
    const g = (await P.mcpOAuthGrant.findUnique({ where: { id: G.id } })).immediateAt?.getTime() ?? 0;
    const s = (await P.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId: T, module: "kanban" } } })).updatedAt.getTime();
    // คำขอรอล็อก ≥ 250 มิลลิวินาทีเสมอ (ตัวรอเช็กทุก 250) — เวลายินยอมต้องเป็นตอนเริ่มอ่านรายการ ไม่ใช่ตอนได้ล็อก
    chk("7.1", "เวลายินยอม = ก่อนอ่านรายการคำสั่ง ไม่ใช่ตอนเขียน (ทั้งสองชั้น)", a.waited && b.waited && a.r.status === 200 && b.r.status === 200 && g > 0 && g - t0 < (freed - t0) && s - freed < 2000 && /updatedAt: at/.test(readFileSync("src/lib/ai/secretary/immediate.ts", "utf8")) && /immediateAt: on \? at : null/.test(readFileSync("src/lib/oauth/immediate.ts", "utf8")), [g - t0, s - freed, a.r, b.r]);
    await setLevel("AUTO");
  });

  await section("9", async () => {
    const G = await connect(WORK);
    const a = await create(G.tk, B, `แทรกตอนย้อน ${rand}`);
    const cid = S(a).entity.id as string;
    const mid = await during(async (tx: Any) => { await tx.$queryRawUnsafe(`SELECT "id" FROM "KanbanCard" WHERE "id"=$1 FOR UPDATE`, cid); await tx.kanbanComment.create({ data: { tenantId: T, cardId: cid, authorUserId: OWNER.userId, body: "x" } }); }, () => undo([S(a).actionId]));
    const it = mid.r.data?.items?.[0];
    const still = [await statusOf(a), (await listed(S(a).actionId))?.undoable];
    const yes = await undo([S(a).actionId], { confirmChanged: [S(a).actionId] });
    chk("9.1", "คนย้อน แต่มีความเห็นแทรกระหว่างตรวจกับเก็บ: ตรวจซ้ำในธุรกรรม ไม่เก็บ ตอบ needsConfirm รายการยังย้อนได้ แล้วรับทราบได้", mid.waited && it?.ok === false && it.needsConfirm === true && still[0] === "ACTIVE" && still[1] === true && yes.data?.undone === 1 && /ทำต่อ/.test(yes.data.items[0].note), [mid, still, yes]);
    const c = await mkCard("แทรกย้าย", B.todo);
    const mv = await move(G.tk, c.id, B.doing);
    const mid2 = await during(async (tx: Any) => { await tx.$queryRawUnsafe(`SELECT "id" FROM "KanbanCard" WHERE "id"=$1 FOR UPDATE`, c.id); await tx.kanbanCard.update({ where: { id: c.id }, data: { columnId: B.done } }); }, () => undo([S(mv).actionId]));
    chk("9.2", "คนย้ายการ์ดแทรกระหว่างตรวจกับย้ายกลับ: ไม่ทับงานของคน", mid2.waited && mid2.r.data?.undone === 0 && (await colOf(c.id)) === B.done, mid2);
    const d = await create(G.tk, B, `ย้อนทีละใบ ${rand}`);
    const dm = await move(G.tk, S(d).entity.id, B.doing);
    const [u1, u2] = [await undo([S(dm).actionId]), await undo([S(d).actionId])];
    chk("9.3", "ย้อนการย้ายก่อนแล้วค่อยย้อนการสร้าง (คนละครั้ง): การย้อนเองไม่นับว่ามีคนทำต่อ", u1.data?.undone === 1 && u2.data?.undone === 1, [u1, u2]);

    const t = `ถูกปฏิเสธทันที ${rand}`;
    const no = await offer(() => create(G.tk, B, t));
    await rejectProposal(conv, no);
    const r = await create(G.tk, B, t);
    const text = r.result?.content?.[0]?.text ?? "";
    const e = await create(G.tk, B, `ย้อนแล้วกุญแจเดิม ${rand}`, { idempotency_key: `ฮ${rand}` });
    await undo([S(e).actionId]);
    const e2 = await create(G.tk, B, `ย้อนแล้วกุญแจเดิม ${rand}`, { idempotency_key: `ฮ${rand}` });
    const text2 = e2.result?.content?.[0]?.text ?? "";
    chk("9.4", "คำตอบเมื่อคนปฏิเสธหรือย้อนแล้ว: ให้ถามคนก่อน ไม่ชวนส่งกุญแจใหม่", S(r).status === "REJECTED" && [text, text2].every((x) => /ถามคน/.test(x) && /ask/i.test(x) && !/idempotency_key/.test(x)), [text, text2]);

    const [x, y, z] = [await mkCard("คนย้ายต่อ", B.todo), await mkCard("คนเก็บ", B.todo), await mkCard("อยู่ที่เดิม", B.todo)];
    const ms = [await move(G.tk, x.id, B.doing), await move(G.tk, y.id, B.doing), await move(G.tk, z.id, B.doing)];
    await P.kanbanCard.update({ where: { id: x.id }, data: { columnId: B.todo } });
    await P.kanbanCard.update({ where: { id: y.id }, data: { status: "ARCHIVED" } });
    const [lx, ly, lz] = [await listed(S(ms[0]).actionId), await listed(S(ms[1]).actionId), await listed(S(ms[2]).actionId)];
    chk("9.5", "งานย้ายที่การ์ดถูกย้ายต่อหรือถูกเก็บแล้ว: ไม่แสดงว่าย้อนได้ และบอกเหตุ · ตัวเทียบ: ยังอยู่ที่ AI ย้ายไว้", lx?.undoable === false && !!lx.undoNote && ly?.undoable === false && /คลัง/.test(ly.undoNote ?? "") && lz?.undoable === true, [lx, ly, lz]);
  });

  await section("3", async () => {
    const [api, log, room] = ["src/api/secretary.ts", "app/(app)/secretary/settings/log.tsx", "src/components/secretary/RoomView.tsx"].map((f) => readFileSync(`apps/mobile/${f}`, "utf8"));
    chk("3.1", "แอป: สองจอที่มีปุ่มย้อนรู้จัก needsConfirm และส่ง confirmChanged (ซอร์ส — จอจริงยังไม่ได้ลอง)", /"secretary\/log\/\[id\]\/undo": \{ body: \{ confirmChanged\?: true \}; res: \{ ok: boolean; note\?: string; needsConfirm\?: true \} \}/.test(api!) && [log!, room!].every((s) => /needsConfirm/.test(s) && /confirmChanged: true/.test(s)));
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  delete process.env.LEKHA_MCP_AGENT_UNDO;
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R8");
