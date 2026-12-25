// QC — รอบแก้ B2-R4 ของ "AI ทำทันที" + รายการ/การย้อน (native) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ B2-R4
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("R4", "qc-b2-r4");
const FLAG = "LEKHA_MCP_AGENT_UNDO";
delete process.env[FLAG];

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r4");
  const { rand, TAG, T, OWNER, WORK, SYS, board, mkCard, connect, rpc, call, S, isDone, rowOf, create, move, cardsNamed, colOf, setLevel, allow, ready, during, mkUser } = q;
  const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const person = (w: Any, x: Any = {}) => ({ kind: "user", module: "assistant", tenantId: T, systemId: "", userId: w.userId, via: "app", keyName: "จอ", scopes: [], membership: { role: w.role, unitAccess: ["*"], permissions: w.permissions }, can: () => true, ...x });
  const run = (id: string, w: Any, input: Any = {}) => runOpAsActor(ASSISTANT_OPS.find((o: Any) => o.id === id), person(w), { params: {}, input, requestId: TAG }).then((r: Any) => r.data, (e: Any) => ({ code: e.code ?? e.name, status: e.status, message: e.message_th ?? e.message }));
  const listed = async (w: Any, id: string) => ((await run("actions.list", w, { take: 100 })).items as Any[])?.find((x) => x.id === id);
  const namesOf = async (tk: string) => ((await rpc(tk, "tools/list")).result?.tools as Any[] | undefined)?.map((t) => t.name as string) ?? [];
  const B = await board("งาน", "TENANT", [WORK]);
  const statusOf = async (r: Any) => (await P.kanbanCard.findUnique({ where: { id: S(r).entity?.id ?? "x" } }))?.status as string | undefined;
  const undo = async (tk: string, r: Any) => { const u = await call(tk, "leka_undo", { ids: [S(r).actionId] }); return { u, one: S(u).items?.[0] as Any }; };
  const comment = (cardId: string, userId: string | null = OWNER.userId) => P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId, actorUserId: userId, type: "COMMENT_ADDED", data: {} } });
  await setLevel("AUTO");
  ready(true);

  // ═══ N1 รายการเครื่องมือต้องไม่พังเพราะประวัติทำทันที ═══
  await section("N1", async () => {
    const quiet = await connect(WORK, { immediateAt: null });
    const base = await namesOf(quiet.tk);
    const real = P.aiProposal;
    let hits = 0;
    const broken = new Proxy(real, { get: (t, k) => (k === "findFirst" ? (...a: Any[]) => (JSON.stringify(a).includes("autoGrantId") ? (hits++, Promise.reject(new Error('column "autoGrantId" does not exist'))) : (t as Any).findFirst(...a)) : (t as Any)[k]) });
    P.aiProposal = broken;
    try {
      const down = await namesOf(quiet.tk);
      delete process.env.LEKHA_MCP_IMMEDIATE;
      const off = await namesOf(quiet.tk);
      const callOk = await call(quiet.tk, "list_systems", {});
      const unknown = await call(quiet.tk, "leka_actions", {});
      chk("N1.1", "คิวรีประวัติล้ม (คอลัมน์ยังไม่มี): tools/list ออกครบเท่าเดิม ทั้งตอน env เปิดและปิด", hits > 0 && base.length > 20 && down.join() === base.join() && off.join() === base.join(), [hits, base.length, down.length, off.length]);
      chk("N1.2", "เครื่องมืออื่นยังเรียกได้ · leka_actions ตอบว่าไม่รู้จักเครื่องมือ ไม่ใช่ error ภายใน", !callOk.error && !callOk.result?.isError && /unknown_tool/.test(JSON.stringify(unknown)), [callOk, unknown]);
      process.env.LEKHA_MCP_IMMEDIATE = "1";
      const live = await connect(WORK);
      hits = 0;
      const names = await namesOf(live.tk);
      chk("N1.3", "การเชื่อมที่เปิดทำทันทีอยู่: ตัดสินจากสวิตช์ก่อน ไม่ต้องถามประวัติ", names.includes("leka_actions") && hits === 0, [hits, names.length, base.length]);
    } finally { P.aiProposal = real; process.env.LEKHA_MCP_IMMEDIATE = "1"; }
  });

  // ═══ U คำตัดสินผู้คุม: leka_undo ปิดไว้ก่อน ═══
  await section("U", async () => {
    const G = await connect(WORK);
    const a = await create(G.tk, B, `ปิดไว้ ${rand}`);
    const names = await namesOf(G.tk);
    const tools = ((await rpc(G.tk, "tools/list")).result.tools as Any[]).filter((t) => t.name === "leka_actions");
    const { u } = await undo(G.tk, a);
    chk("U.1", "ค่าเริ่มต้น: leka_actions มี · leka_undo ไม่ประกาศและเรียกตรงไม่ได้ · ข้อความของ leka_actions ไม่พูดถึงเครื่องมือที่ไม่มี", isDone(a) && names.includes("leka_actions") && !names.includes("leka_undo") && /unknown_tool/.test(JSON.stringify(u)) && (await statusOf(a)) === "ACTIVE" && tools.length === 1 && !JSON.stringify(tools).includes("leka_undo"), [u, tools]);
    const near: Any[] = [];
    for (const v of ["0", "true", "yes", ""]) { process.env[FLAG] = v; near.push((await namesOf(G.tk)).includes("leka_undo")); }
    process.env[FLAG] = "1";
    const on = (await namesOf(G.tk)).includes("leka_undo");
    delete process.env[FLAG];
    chk("U.2", "ธงมาจาก env เท่านั้นและต้องเป็น 1 พอดี", near.every((x) => x === false) && on, [near, on]);
  });

  process.env[FLAG] = "1";

  // ═══ N5 สร้าง → ย้อน → สร้างใหม่ ═══
  await section("N5", async () => {
    const G = await connect(WORK);
    const t = `สร้างใหม่ ${rand}`;
    const a = await create(G.tk, B, t);
    const again = await create(G.tk, B, t);
    await run("actions.undo", WORK, { ids: [S(a).actionId] });
    const b = await create(G.tk, B, t);
    const live = await P.kanbanCard.count({ where: { tenantId: T, title: t, status: "ACTIVE" } });
    chk("N5.1", "คนย้อนการสร้างแล้ว AI สั่งเนื้อเดิม = คำขอใหม่ (ไม่ใช่ \"ทำไปแล้ว\") แต่รอคน เพราะการย้อนของคน = คำปฏิเสธ (มติ B2-R8) · ตัวเทียบ: ยังไม่ย้อน = ใบเดิม", S(again).alreadyDone === true && (await q!.pending(b)) && S(b).alreadyDone === undefined && live === 0 && (await cardsNamed(t)) === 1, [again, b, live]);
    const k = `มีกุญแจ ${rand}`;
    const c = await create(G.tk, B, k, { idempotency_key: "ค1" });
    await run("actions.undo", WORK, { ids: [S(c).actionId] });
    const d = await create(G.tk, B, k, { idempotency_key: "ค1" });
    chk("N5.2", "กุญแจเดิมหลังถูกย้อน: ไม่สร้างซ้ำ และไม่บอกว่าทำแล้วทั้งที่การ์ดถูกเก็บ", !isDone(d) && S(d).alreadyDone === true && S(d).changedSince === true && !/คอลัมน์อื่น/.test(JSON.stringify(d)) && (await cardsNamed(k)) === 1, d);
    const e = await create(G.tk, B, `เก็บเอง ${rand}`);
    const { archiveCard } = (await import("@/lib/modules/kanban/cards" as string)) as Any;
    await archiveCard({ tenantId: T, systemId: SYS, actorUserId: OWNER.userId, actor: { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} } }, S(e).entity.id);
    const f = await create(G.tk, B, `เก็บเอง ${rand}`);
    chk("N5.3", "การ์ดถูกคนเก็บเข้าคลังเอง = คำปฏิเสธ (มติ B2-R9): สั่งเนื้อเดิม = คำขอใหม่ที่รอคน", (await q!.pending(f)) && S(f).proposalId !== S(e).actionId, f);
  });

  // ═══ N2 AI ย้อนได้เฉพาะตอนที่ทำทันทีได้ ═══
  await section("N2", async () => {
    const G = await connect(WORK);
    const a = await create(G.tk, B, `ด่านย้อน ${rand}`);
    const off: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      ["env ปิด", async () => { delete process.env.LEKHA_MCP_IMMEDIATE; }, async () => { process.env.LEKHA_MCP_IMMEDIATE = "1"; }],
      ["ถอดร้านจากรายชื่อ", () => allow(false), () => allow(true)],
      ["เจ้าของปิดสวิตช์", () => setLevel("DRAFT"), () => setLevel("AUTO")],
      ["คนที่เชื่อมปิดสวิตช์", () => P.mcpOAuthGrant.update({ where: { id: G.id }, data: { immediateAt: null } }), () => P.mcpOAuthGrant.update({ where: { id: G.id }, data: { immediateAt: new Date() } })],
    ];
    const bad: Any[] = [];
    for (const [name, close, open] of off) {
      await close();
      const { u } = await undo(G.tk, a);
      if (S(u).undone !== 0 || (await statusOf(a)) !== "ACTIVE") bad.push([name, u]);
      await open();
    }
    chk("N2.1", "ปิดชั้นใดชั้นหนึ่งในสี่ชั้น: AI ย้อนไม่ได้ (ตอบเป็นรายใบ ไม่ใช่ error)", bad.length === 0, bad);
    await allow(false);
    await setLevel("OFF");
    delete process.env.LEKHA_MCP_IMMEDIATE;
    const man = await run("actions.undo", WORK, { ids: [S(a).actionId] });
    chk("N2.2", "ตัวเทียบ: ปิดทุกชั้นแล้วคนยังย้อนได้", man.undone === 1 && (await statusOf(a)) === "ARCHIVED", man);
    process.env.LEKHA_MCP_IMMEDIATE = "1";
    await allow(true);
    await setLevel("AUTO");
    const b = await create(G.tk, B, `เปิดครบ ${rand}`);
    const ok = await undo(G.tk, b);
    const c = await mkCard("ย้ายแล้วย้อน", B.todo);
    const mv = await move(G.tk, c.id, B.doing);
    const okMove = await undo(G.tk, mv);
    chk("N2.3", "ตัวเทียบ: เปิดครบสี่ชั้น AI ย้อนทั้งการสร้างและการย้ายได้", ok.one?.ok === true && (await statusOf(b)) === "ARCHIVED" && okMove.one?.ok === true && (await colOf(c.id)) === B.todo, [ok.u, okMove.u]);
  });

  // ═══ N3 คนทำงานต่อแล้ว ═══
  await section("N3", async () => {
    const G = await connect(WORK);
    const a = await create(G.tk, B, `คนทำต่อ ${rand}`);
    const plain = await listed(WORK, S(a).actionId);
    await comment(S(a).entity.id);
    const { one, u } = await undo(G.tk, a);
    chk("N3.1", "มีคนแสดงความเห็นในการ์ดที่ AI สร้าง: AI ย้อน (เก็บการ์ด) ไม่ได้", one?.ok === false && (await statusOf(a)) === "ACTIVE", u);
    const row = await listed(WORK, S(a).actionId);
    const man = await run("actions.undo", WORK, { ids: [S(a).actionId], confirmChanged: [S(a).actionId] }); // B2-R6 B-4: ต้องรับทราบก่อน
    chk("N3.2", "คน: รายการเตือนก่อนกดว่ามีคนทำต่อแล้ว ย้อนได้ และผลบอกซ้ำพร้อมวิธีกู้ · ตัวเทียบ: ยังไม่มีใครแตะ = ไม่เตือน", plain?.changedSince === false && row?.changedSince === true && row.undoable === true && /ทำต่อ/.test(row.undoNote ?? "") && man.items?.[0]?.ok === true && /คลัง/.test(man.items[0].note) && /ทำต่อ/.test(man.items[0].note), [plain, row, man]);
    const b = await create(G.tk, B, `แทรกความเห็น ${rand}`);
    const mid = await during(async (t: Any) => { await t.$queryRawUnsafe(`SELECT "id" FROM "KanbanCard" WHERE "id"=$1 FOR UPDATE`, S(b).entity.id); await t.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: S(b).entity.id, actorUserId: OWNER.userId, type: "COMMENT_ADDED", data: {} } }); }, () => call(G.tk, "leka_undo", { ids: [S(b).actionId] }));
    chk("N3.3", "ความเห็นแทรกระหว่างตรวจกับเก็บ: ตรวจซ้ำในธุรกรรม ไม่เก็บการ์ด และรายการยังย้อนได้ต่อ", mid.waited && S(mid.r).items?.[0]?.ok === false && (await statusOf(b)) === "ACTIVE" && (await P.aiActionLog.findFirst({ where: { proposalId: S(b).actionId, kind: "kanban.cards.create" } }))?.undoneAt === null, mid);
  });

  // ═══ N4 ร่องรอย ═══
  await section("N4", async () => {
    const G = await connect(WORK, { redirectHost: "evil.example", clientName: "คนในร้าน" });
    const a = await create(G.tk, B, `ร่องรอย ${rand}`);
    await undo(G.tk, a);
    const audit = (await P.auditLog.findMany({ where: { tenantId: T, targetId: "cards.archive" } }) as Any[]).concat((await P.auditLog.findMany({ where: { tenantId: T, after: { path: ["grantId"], equals: G.id } } })) as Any[]).find((x) => x.after?.grantId === G.id && x.after?.actor === "ai-undo");
    const undoRow = await P.aiActionLog.findFirst({ where: { proposalId: S(a).actionId, kind: "undo:kanban.cards.create" } });
    const row = await listed(WORK, S(a).actionId);
    chk("N4.1", "AI ย้อน: audit และแถวย้อนมีการเชื่อม โฮสต์ และช่องทาง · รายการบอกว่า AI ย้อนในนามใคร", audit?.after?.via === "mcp-auto" && audit.after.clientHost === "evil.example" && JSON.stringify(undoRow?.payload ?? {}).includes(G.id) && JSON.stringify(undoRow?.payload ?? {}).includes("evil.example") && JSON.stringify(undoRow?.payload ?? {}).includes("mcp-auto") && row?.state === "undone" && row.undoneByAi === true && row.undoneBy === "AI ย้อน (ในนาม คน work)", [audit, undoRow?.payload, row]);
    const b = await create(G.tk, B, `คนย้อน ${rand}`);
    await run("actions.undo", OWNER, { ids: [S(b).actionId] });
    const r2 = await listed(WORK, S(b).actionId);
    chk("N4.2", "ตัวเทียบ: คนย้อน = ชื่อคน", r2?.undoneByAi === false && r2.undoneBy === "คน owner", r2);
  });

  // ═══ N6 ตรวจในธุรกรรม + เพดานเดียวกัน ═══
  await section("N6", async () => {
    const G = await connect(WORK);
    const a = await create(G.tk, B, `แทรกกฎ ${rand}`);
    const mid = await during(async (t: Any) => { await t.$queryRawUnsafe(`SELECT "id" FROM "KanbanCard" WHERE "id"=$1 FOR UPDATE`, S(a).entity.id); await t.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: [] } }); }, () => call(G.tk, "leka_undo", { ids: [S(a).actionId] }));
    await P.webhookEndpoint.deleteMany({ where: { tenantId: T } });
    chk("N6.1", "ร้านเพิ่งมีเว็บฮุคระหว่างตรวจกับเก็บ: ไม่เก็บการ์ด", mid.waited && S(mid.r).items?.[0]?.ok === false && (await statusOf(a)) === "ACTIVE", mid);
    const c = await mkCard("แทรกสวิตช์", B.todo);
    const mv = await move(G.tk, c.id, B.doing);
    const sw = await during(async (t: Any) => { await t.$queryRawUnsafe(`SELECT "id" FROM "KanbanColumn" WHERE "id"=$1 FOR UPDATE`, B.todo); await t.appSystem.update({ where: { id: SYS }, data: { settings: {} } }); }, () => call(G.tk, "leka_undo", { ids: [S(mv).actionId] }));
    chk("N6.2", "ร้านถูกถอดจากรายชื่อระหว่างตรวจกับย้ายกลับ: ไม่ย้าย", sw.waited && S(sw.r).items?.[0]?.ok === false && (await colOf(c.id)) === B.doing, sw);
    await allow(true);
    const g = await connect(WORK);
    const x = await create(g.tk, B, `นับถัง ${rand}`);
    const bucket = async () => ((await P.chatRateBucket.findMany({ where: { key: { startsWith: `mcpauto:g:${g.id}:m` } } })) as Any[]).reduce((n, r) => n + r.count, 0);
    const n0 = await bucket();
    await undo(g.tk, x);
    const n1 = await bucket();
    const y = await create(g.tk, B, `เต็มถัง ${rand}`);
    await P.chatRateBucket.updateMany({ where: { key: { startsWith: `mcpauto:g:${g.id}:m` } }, data: { count: 20 } });
    const full = await undo(g.tk, y);
    chk("N6.3", "การย้อนของ AI นับในถังเดียวกับการทำทันที · ถังเต็ม = ไม่ย้อน", n1 === n0 + 1 && full.one?.ok === false && (await statusOf(y)) === "ACTIVE", [n0, n1, full.u]);
  });

  // ═══ N8–N13 ═══
  await section("N8", async () => {
    const good = await connect(WORK, { redirectHost: "chatgpt.com", clientName: "ระบบธนาคารของฉัน" });
    const bad = await connect(WORK, { redirectHost: "chatgpt.com.evil.example", clientName: "ChatGPT" });
    const [a, b] = [await create(good.tk, B, `รู้จัก ${rand}`), await create(bad.tk, B, `ไม่รู้จัก ${rand}`)];
    const [x, y] = [await listed(WORK, S(a).actionId), await listed(WORK, S(b).actionId)];
    const { connectionsWithSwitch } = (await import("@/lib/oauth/immediate" as string)) as Any;
    const rows = (await connectionsWithSwitch(T, WORK.userId, { take: 100 })).items as Any[];
    const [r1, r2] = [rows.find((r) => r.id === good.id), rows.find((r) => r.id === bad.id)];
    chk("N8.1", "แอปที่รู้จัก: แสดงชื่อผู้ให้บริการจากตาราง ไม่ใช่ชื่อที่อ้าง · ไม่รู้จัก: ชื่อที่อ้าง + โฮสต์ + ป้ายไม่รู้จัก (ทั้งรายการงานและรายการการเชื่อม)", x?.app.known === true && x.app.name === "ChatGPT" && !JSON.stringify(x.app).includes("ธนาคาร") && y?.app.known === false && y.app.host === "chatgpt.com.evil.example" && r1?.known === true && r1.appName === "ChatGPT" && r2?.known === false && r2.appName === "ChatGPT" && /ChatGPT/.test((await rowOf(S(a).actionId)).autoClientName), [x?.app, y?.app, r1, r2]);
    const nodel = await mkUser("nodel", "STAFF", { "ai.chat.send": true, "kanban.board.read": true, "kanban.card.create": true, "kanban.card.move": true });
    await P.kanbanBoardMember.create({ data: { boardId: B.id, tenantId: T, userId: nodel.userId, role: "EDITOR" } });
    const g = await connect(nodel);
    const c = await create(g.tk, B, `ลบไม่ได้ ${rand}`);
    const mine = await listed(nodel, S(c).actionId);
    const boss = await listed(OWNER, S(c).actionId);
    const ai = ((S(await call(g.tk, "leka_actions", {})).items ?? []) as Any[]).find((i) => i.id === S(c).actionId);
    chk("N8.2", "คนที่ไม่มีสิทธิ์เก็บการ์ด: รายการไม่บอกว่าย้อนได้ และบอกเหตุ · เจ้าของเห็นว่าย้อนได้", isDone(c) && mine?.undoable === false && /สิทธิ์/.test(mine.undoNote ?? "") && boss?.undoable === true && ai?.undoable === false, [mine, boss, ai]);
    const { appOpsOf } = (await import("@/lib/api/app-access" as string)) as Any;
    const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    const o = (appOpsOf(await loadAppModule("kanban")) as Any[]).find((z) => z.id === "cards.create");
    const h = o.handler;
    const G = await connect(WORK);
    o.handler = async (ctx: Any) => { await h(ctx); throw Object.assign(new Error("ส่งแจ้งเตือนไม่ได้"), { status: 409, code: "state_conflict" }); };
    const t = `เขียนแล้วตอบ 409 ${rand}`;
    const r = await create(G.tk, B, t);
    o.handler = h;
    const row = await rowOf(S(r).actionId ?? S(r).proposalId);
    chk("N8.3", "เขียนแล้วแต่คำสั่งตอบ error 4xx: ดูหลักฐานก่อน ไม่คืนใบให้คนกดซ้ำ", isDone(r) && row.status === "EXECUTED" && (await cardsNamed(t)) === 1, [r, row?.status]);
    const days = [];
    for (const day of ["2026-13-45", "2026-02-30", "2026-00-10"]) days.push(await run("actions.summary", OWNER, { day }));
    const fine = await run("actions.summary", OWNER, { day: "2028-02-29" });
    chk("N8.4", "สรุปของวันที่ไม่มีจริง = 422 ภาษาไทย ไม่ใช่ error ภายใน · ตัวเทียบ: 29 ก.พ. ปีอธิกสุรทิน", days.every((d: Any) => d.code === "validation" && d.status === 422) && fine.done === 0, [days, fine]);
  });

  await section("N13", async () => {
    const { setIntegrations } = (await import("@/lib/modules/kanban/integrations" as string)) as Any;
    const { loadActor } = (await import("@/lib/modules/kanban/members" as string)) as Any;
    await allow(false);
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    let held!: () => void;
    const ok = new Promise<void>((r) => (held = r));
    // แบบเดียวกับ scripts/immediate-shop.mts: ล็อกแถวแล้วเติมคีย์เดียว
    const tx = P.$transaction(async (t: Any) => { await t.$queryRawUnsafe(`SELECT id FROM "AppSystem" WHERE id=$1 FOR UPDATE`, SYS); held(); await gate; await t.$executeRawUnsafe(`UPDATE "AppSystem" SET "settings" = "settings" || '{"mcpImmediate":{"enabled":true},"อื่น":1}'::jsonb WHERE id=$1`, SYS); }, { timeout: 30_000 });
    await ok;
    const ctx = { tenantId: T, systemId: SYS, actorUserId: OWNER.userId, actor: { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} } };
    void loadActor;
    const p = setIntegrations(ctx, ctx.actor, { closeCardOnDocApproved: { enabled: true } }).then((v: Any) => v, (e: Any) => ({ err: String(e) }));
    await new Promise((r) => setTimeout(r, 2500));
    open();
    await tx;
    const saved = await p;
    const s = (await P.appSystem.findUnique({ where: { id: SYS } })).settings;
    chk("N13.1", "บันทึกตั้งค่าบอร์ดสวนกับสคริปต์รายชื่อร้าน: คีย์ของกันและกันไม่หาย", s.mcpImmediate?.enabled === true && s["อื่น"] === 1 && s.integrations?.closeCardOnDocApproved?.enabled === true, [saved, s]);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  delete process.env[FLAG];
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R4");
