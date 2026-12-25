// QC — รายการ "AI ทำไปแล้ว" · ย้อน · สรุปรายวัน (native B2e) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md ข้อ 3.5 + เงื่อนไขก่อนเปิดของ B2-R3
//   คำสั่งของจอแอป (โมดูล assistant — ยังไม่ต่อประตู รอ B2f) และเครื่องมือ MCP `leka_actions` / `leka_undo`
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-immediate-log.mts
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, cut, makeRunner, openShop } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("IL", "qc-immediate-log");

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-il");
  const { rand, TAG, T, TENANTS, USERS, OWNER, WORK, EDIT, SYS, board, mkCard, connect, rpc, call, S, isDone, rowOf, create, move, colOf, setLevel, ready, mkUser } = q;
  const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
  const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
  const log = (await import("@/lib/ai/immediate-log" as string)) as Any;
  const { setAccess } = (await import("@/lib/ai/secretary/access" as string)) as Any;
  const op = (id: string) => ASSISTANT_OPS.find((o: Any) => o.id === id)!;
  const person = (w: Any, x: Any = {}) => ({ kind: "user", module: "assistant", tenantId: T, systemId: "", userId: w.userId, via: "app", keyName: "จอ", scopes: [], membership: { role: w.role, unitAccess: ["*"], permissions: w.permissions }, can: () => true, ...x });
  const run = (id: string, w: Any, input: Any = {}, x: Any = {}) => runOpAsActor(op(id), person(w, x), { params: {}, input, requestId: TAG }).then((r: Any) => r.data, (e: Any) => ({ code: e.code ?? e.name, message: e.message_th ?? e.message }));
  const items = async (w: Any, input: Any = {}) => (await run("actions.list", w, input)).items as Any[];
  const B = await board("งาน", "TENANT", [WORK]);
  const PEER = await mkUser("peer", "STAFF", EDIT);
  await P.kanbanBoardMember.create({ data: { boardId: B.id, tenantId: T, userId: PEER.userId, role: "EDITOR" } });
  await setLevel("AUTO");
  ready(true);
  const G = await connect(WORK, { clientName: "เจ้าของร้าน", redirectHost: "evil.example" });
  const G2 = await connect(PEER);

  const made = await create(G.tk, B, `งานของ AI ${rand}`);
  const cardId = S(made).entity?.id as string;
  const moved = await move(G.tk, cardId, B.doing);
  const peers = await create(G2.tk, B, `งานของเพื่อน ${rand}`);
  const waiting = await create(G.tk, B, `รอคน ${rand}`, { labels: ["x"] });

  await section("1", async () => {
    const mine = await items(WORK);
    const row = mine.find((x) => x.id === S(moved).actionId);
    chk("1.1", "คนที่เชื่อมเห็นเฉพาะงานที่ AI ทำแล้วในนามตัวเอง เรียงใหม่ก่อน · ข้อเสนอที่ยังรอไม่อยู่ในรายการ", [made, moved, peers].every(isDone) && mine.map((x) => x.id).join() === [S(moved).actionId, S(made).actionId].join() && !mine.some((x) => x.id === S(waiting).proposalId), mine);
    chk("1.2", "แต่ละรายการบอก: ทำอะไร เมื่อไร แอปไหน (โฮสต์ + ไม่รู้จัก) ใครเชื่อม ย้อนได้ถึงเมื่อไร", row?.state === "done" && !!row.label && !!row.at && row.app.host === "evil.example" && row.app.known === false && row.app.name === "เจ้าของร้าน" && row.by.userId === WORK.userId && row.undoable === true && !!row.undoUntil && row.entity?.id === cardId && row.summary.includes("ย้าย"), row);
    const all = await items(OWNER);
    const one = await items(OWNER, { connectionId: G2.id });
    chk("1.3", "เจ้าของร้านเห็นของทุกคน กรองตามการเชื่อมได้ · เพื่อนพนักงานขอดูการเชื่อมคนอื่น = ว่าง", all.length === 3 && one.length === 1 && one[0].id === S(peers).actionId && (await items(PEER, { connectionId: G.id })).length === 0, [all.length, one]);
    // แถวเป็นแหล่งข้อมูล ไม่ใช่บันทึกย้อน
    await P.aiActionLog.deleteMany({ where: { proposalId: S(peers).actionId } });
    const noLog = (await items(OWNER)).find((x) => x.id === S(peers).actionId);
    chk("1.4", "บันทึกสำหรับย้อนหายไป รายการยังอยู่ (อ่านจากแถวข้อเสนอ) และบอกว่าย้อนไม่ได้", noLog?.state === "done" && noLog.undoable === false && !!noLog.undoNote, noLog);
    const p1 = await run("actions.list", OWNER, { take: 2 });
    const p2 = await run("actions.list", OWNER, { take: 2, cursor: p1.nextCursor });
    chk("1.5", "แบ่งหน้าได้ ไม่ซ้ำ ไม่ตก", p1.items.length === 2 && p2.items.length === 1 && p2.nextCursor === null && new Set([...p1.items, ...p2.items].map((x: Any) => x.id)).size === 3, [p1, p2]);
  });

  await section("2", async () => {
    const outs = [await run("actions.list", WORK, {}, { kind: "apikey", keyId: "k", via: undefined }), await run("actions.list", WORK, {}, { via: "assistant" }), await run("actions.undo", WORK, { ids: [S(moved).actionId] }, { kind: "apikey", keyId: "k", via: undefined }), await run("actions.undo", WORK, { ids: [S(moved).actionId] }, { via: "mcp-auto" }), await run("actions.undo", WORK, { ids: [S(moved).actionId] }, { via: undefined })];
    chk("2.1", "คำสั่งของจอ: คีย์ API ผู้ช่วย และคนยืนยันข้อเสนอเรียกไม่ได้", outs.every((o) => typeof o.code === "string") && (await colOf(cardId)) === B.doing, outs);
    const steal = await run("actions.undo", PEER, { ids: [S(moved).actionId] });
    const ghost = await run("actions.undo", PEER, { ids: ["ไม่มีจริง"] });
    chk("2.2", "ย้อนงานของคนอื่น = ไม่พบ เหมือนรหัสที่ไม่มีจริง", steal.items?.[0]?.ok === false && steal.items[0].note === ghost.items?.[0]?.note && (await colOf(cardId)) === B.doing, [steal, ghost]);
  });

  await section("3", async () => {
    // G5: ระบบถูกปิด/ดูอย่างเดียว/เอาร้านออกจากรายชื่อ/ปิดทั้งแพลตฟอร์ม — คนยังย้อนได้
    await setAccess(T, { userId: OWNER.userId }, "kanban", "OFF");
    await q!.allow(false);
    delete process.env.LEKHA_MCP_IMMEDIATE;
    const r = await run("actions.undo", WORK, { ids: [S(moved).actionId] });
    const row = (await items(WORK)).find((x) => x.id === S(moved).actionId);
    chk("3.1", "ปิดระบบ เอาร้านออกจากรายชื่อ และปิดทั้งแพลตฟอร์มแล้ว คนยังย้อนได้ · การ์ดกลับที่เดิม · รายการบอกว่าย้อนแล้วโดยใคร", r.items?.[0]?.ok === true && (await colOf(cardId)) === B.todo && row?.state === "undone" && row.undoable === false && row.undoneBy === "คน work", [r, row]);
    chk("3.2", "ข้อความบอกชัดว่าการแจ้งเตือน เว็บฮุค และผลของกฎไม่ถอยตาม (ทั้งก่อนกดและหลังย้อน)", [r.warning, (await run("actions.list", WORK)).undoWarning].every((s) => /แจ้งเตือน/.test(s ?? "") && /เว็บฮุค/.test(s) && /กฎ/.test(s)), r);
    const again = await run("actions.undo", WORK, { ids: [S(moved).actionId] });
    chk("3.3", "ย้อนซ้ำ = บอกว่าย้อนไปแล้ว ไม่ทำอีก", again.items?.[0]?.ok === false && (await colOf(cardId)) === B.todo, again);
    // ตัวเทียบ: รายการที่คนยืนยันเอง (ไม่ใช่ AI ทำทันที) ยังติดด่านระดับเดิม
    const { undoAction } = (await import("@/lib/ai/secretary/actions" as string)) as Any;
    const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
    const c = await mkCard("คนยืนยัน", B.todo);
    const prop = await P.aiProposal.create({ data: { tenantId: T, conversationId: `u~${WORK.userId}~x`, kind: "kanban.cards.create", summary: "x", payload: {}, status: "EXECUTED", executedAt: new Date(), resultNote: "x", expiresAt: new Date() } });
    const lg = await P.aiActionLog.create({ data: { tenantId: T, userId: WORK.userId, approverId: WORK.userId, module: "kanban", kind: "kanban.cards.create", summary: "x", payload: { entity: { type: "kanban.card", id: c.id }, before: null, after: { columnId: B.todo }, ids: {} }, proposalId: prop.id, entityType: "kanban.card", entityId: c.id, undoableUntil: new Date(Date.now() + 3600_000) } });
    const old = await undoAction({ tenantId: T, actor: aiMemberActor(T, WORK.userId, { role: "STAFF", unitAccess: ["*"], permissions: EDIT }) }, lg.id);
    chk("3.4", "ตัวเทียบ: รายการที่คนยืนยันเองยังติดด่านระดับของระบบเหมือนเดิม", old.ok === false && (await P.kanbanCard.findUnique({ where: { id: c.id } })).status === "ACTIVE", old);
    await setAccess(T, { userId: OWNER.userId }, "kanban", "DRAFT");
    await setLevel("AUTO");
    await q!.allow(true);
    process.env.LEKHA_MCP_IMMEDIATE = "1";
  });

  await section("4", async () => {
    // ย้อนหลายใบ: ก→ข→เสร็จไม่ได้ → ใช้ ก→ข→ก→ข แล้วย้อนทั้งชุด + สร้าง
    const g = await connect(WORK);
    const mk = await create(g.tk, B, `ชุด ${rand}`);
    const id = S(mk).entity.id;
    const steps = [mk, await move(g.tk, id, B.doing), await move(g.tk, id, B.todo), await move(g.tk, id, B.doing)];
    const ids = steps.map((s) => S(s).actionId);
    const mix = await run("actions.undo", OWNER, { ids: [ids[3], S(made).actionId] });
    chk("4.1", "ย้อนหลายใบได้ทีละการเชื่อมเดียว — ปนการเชื่อม = ปฏิเสธทั้งชุด", mix.code === "validation" && (await colOf(id)) === B.doing, mix);
    const r = await run("actions.undo", WORK, { ids: [...ids].reverse().sort() });
    const card = await P.kanbanCard.findUnique({ where: { id } });
    chk("4.2", "ย้อนทั้งชุดในครั้งเดียว: เรียงใหม่→เก่าเอง สำเร็จทุกใบ การ์ดที่ AI สร้างถูกเก็บ", r.items?.length === 4 && r.items.every((x: Any) => x.ok) && card.status === "ARCHIVED" && r.undone === 4, r);
    const a = await create(g.tk, B, `บางใบ ก ${rand}`);
    const b = await create(g.tk, B, `บางใบ ข ${rand}`);
    await P.kanbanCard.update({ where: { id: S(a).entity.id }, data: { status: "ARCHIVED" } });
    const part = await run("actions.undo", WORK, { ids: [S(a).actionId, S(b).actionId] });
    chk("4.3", "ใบหนึ่งย้อนไม่ได้ ใบที่เหลือยังย้อน และบอกผลรายใบ", part.undone === 1 && part.items.filter((x: Any) => !x.ok).length === 1 && part.items.find((x: Any) => !x.ok)?.note.length > 5, part);
    const many = await run("actions.undo", WORK, { ids: Array.from({ length: 51 }, (_, i) => `x${i}`) });
    const { validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
    chk("4.4", "เกิน 50 ใบต่อครั้ง หรือไม่ส่งรหัส = ปฏิเสธ", validateOpInput(op("actions.undo"), { ids: Array.from({ length: 51 }, (_, i) => `x${i}`) }).ok === false && validateOpInput(op("actions.undo"), { ids: [] }).ok === false, many);
    const c = await create(g.tk, B, `แก้ต่อแล้ว ${rand}`);
    const mv = await move(g.tk, S(c).entity.id, B.doing);
    await P.kanbanCard.update({ where: { id: S(c).entity.id }, data: { columnId: B.done } });
    const late = await run("actions.undo", WORK, { ids: [S(mv).actionId] });
    chk("4.5", "คนย้ายการ์ดต่อไปแล้ว: ย้อนไม่ได้ ไม่ทับงานของคน", late.items?.[0]?.ok === false && (await colOf(S(c).entity.id)) === B.done, late);
  });

  await section("5", async () => {
    const mkRow = (id: string, x: Any) => P.aiProposal.create({ data: { id: `${id}${rand}`, tenantId: T, conversationId: `u~${WORK.userId}~x`, kind: "kanban.cards.create", summary: `ใบ ${id}`, payload: {}, autoGrantId: G.id, autoClientName: "x", executedAt: new Date(), expiresAt: new Date(), ...x } });
    await mkRow("unk", { status: "FAILED", resultNote: "ลงมือแล้วไม่ทราบผล" });
    await mkRow("wrk", { status: "EXECUTED", resultNote: null });
    const l = await items(WORK, { take: 50 });
    const u = l.find((x) => x.id === `unk${rand}`), w = l.find((x) => x.id === `wrk${rand}`);
    const only = await items(WORK, { state: "unknown" });
    chk("5.1", "ใบที่ไม่ทราบผล = สถานะแยก พร้อมบอกให้ตรวจของจริง ย้อนไม่ได้ · ใบที่กำลังทำ = อีกสถานะ · กรองเฉพาะไม่ทราบผลได้", u?.state === "unknown" && u.undoable === false && /ตรวจ/.test(u.undoNote) && w?.state === "working" && only.length === 1 && only[0].id === `unk${rand}`, [u, w, only]);
    const un = await run("actions.undo", WORK, { ids: [`unk${rand}`] });
    chk("5.2", "สั่งย้อนใบที่ไม่ทราบผล = บอกว่าย้อนไม่ได้", un.items?.[0]?.ok === false, un);
  });

  await section("6", async () => {
    process.env.LEKHA_MCP_AGENT_UNDO = "1"; // B2-R4: เครื่องมือย้อนของ AI ปิดเป็นค่าเริ่มต้น (qc-b2-r4 U.*) — ที่นี่ตรวจด่านของมันตอนเปิด
    const tools = (await rpc(G.tk, "tools/list")).result.tools as Any[];
    const names = tools.map((t) => t.name);
    const quiet = await connect(PEER, { immediateAt: null });
    const none = ((await rpc(quiet.tk, "tools/list")).result.tools as Any[]).map((t) => t.name);
    chk("6.1", "เครื่องมือ leka_actions / leka_undo มีเฉพาะการเชื่อมที่ทำทันทีได้หรือเคยทำ · การเชื่อมอื่นเห็นรายการเดิม", ["leka_actions", "leka_undo"].every((n) => names.includes(n) && !none.includes(n)), [names.filter((n: string) => n.startsWith("leka")), none.filter((n: string) => n.startsWith("leka"))]);
    const denied = await call(quiet.tk, "leka_undo", { ids: ["x"] });
    chk("6.2", "การเชื่อมที่ไม่เคยทำ เรียกตรงก็ไม่รู้จักเครื่องมือ", !!denied.error && /unknown_tool/.test(JSON.stringify(denied)), denied);
    const x = await create(G.tk, B, `ผ่าน MCP ${rand}`);
    const l = await call(G.tk, "leka_actions", {});
    const text = JSON.stringify(l);
    chk("6.3", "AI เห็นเฉพาะงานของการเชื่อมตัวเอง ไม่มีชื่อการ์ด ชื่อบอร์ด หรือชื่อคน", (S(l).items as Any[]).some((i) => i.id === S(x).actionId) && !(S(l).items as Any[]).some((i) => i.id === S(peers).actionId) && !text.includes(` ${rand}`) && !text.includes("ผ่าน MCP") && !text.includes("คน work"), l);
    const other = await call(G.tk, "leka_undo", { ids: [S(peers).actionId] });
    chk("6.4", "AI ย้อนงานของการเชื่อมอื่นไม่ได้ แม้เป็นคนเดียวกันหรือเจ้าของ", S(other).items?.[0]?.ok === false, other);
    const u = await call(G.tk, "leka_undo", { ids: [S(x).actionId] });
    chk("6.5", "AI ย้อนงานของตัวเองได้ และได้คำเตือนเรื่องผลต่อเนื่อง", S(u).items?.[0]?.ok === true && (await P.kanbanCard.findUnique({ where: { id: S(x).entity.id } })).status === "ARCHIVED" && /แจ้งเตือน/.test(S(u).warning ?? ""), u);
    await setLevel("AUTO");
    const y = await create(G.tk, B, `ผูกแล้ว ${rand}`);
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: SYS, cardId: S(y).entity.id, linkType: "PARTY", linkId: "p" } });
    const tied = await call(G.tk, "leka_undo", { ids: [S(y).actionId] });
    const z = await create(G.tk, B, `มีเว็บฮุค ${rand}`);
    const hook = await P.webhookEndpoint.create({ data: { tenantId: T, url: "https://a.example/h", secret: "s", eventsJson: [] } });
    const out = await call(G.tk, "leka_undo", { ids: [S(z).actionId] });
    const byPerson = await run("actions.undo", WORK, { ids: [S(z).actionId] });
    await P.webhookEndpoint.delete({ where: { id: hook.id } });
    chk("6.6", "การย้อนที่มีผลออกนอกบอร์ด (การ์ดถูกผูกลูกค้า · ร้านเพิ่งมีเว็บฮุค): AI ย้อนเองไม่ได้ ต้องให้คนกด · ตัวเทียบ: คนกดได้", S(tied).items?.[0]?.ok === false && S(out).items?.[0]?.ok === false && /คน/.test(S(out).items[0].note) && byPerson.items?.[0]?.ok === true, [tied, out, byPerson]);
    await setAccess(T, { userId: OWNER.userId }, "kanban", "READ");
    const v = await call(G.tk, "leka_undo", { ids: [S(y).actionId] });
    await setAccess(T, { userId: OWNER.userId }, "kanban", "DRAFT");
    await P.mcpOAuthGrant.update({ where: { id: G.id }, data: { revokedAt: new Date() } });
    const dead = await call(G.tk, "leka_undo", { ids: [S(y).actionId] });
    chk("6.7", "ร้านปิดระบบนี้จาก AI ทั้งหมด หรือการเชื่อมถูกตัด: AI ย้อนไม่ได้", S(v).items?.[0]?.ok === false && !!dead.error, [v, dead]);
    const logs = await P.mcpCallLog.findMany({ where: { tenantId: T, tool: { in: ["leka_actions", "leka_undo"] } } });
    const reader = await connect(WORK, { scope: "leka:read", immediateAt: null });
    await P.aiProposal.update({ where: { id: S(y).actionId }, data: { autoGrantId: reader.id } });
    const namesOf = async (query = "") => ((await rpc(reader.tk, "tools/list", {}, query)).result.tools as Any[]).map((t) => t.name);
    const ro = [await namesOf(), await call(reader.tk, "leka_undo", { ids: [S(y).actionId] }), await call(reader.tk, "leka_actions", {})];
    const full = await connect(WORK);
    await P.aiProposal.update({ where: { id: S(y).actionId }, data: { autoGrantId: full.id } });
    const mode = await rpc(full.tk, "tools/call", { name: "leka_undo", arguments: { ids: [S(y).actionId] } }, "?mode=read");
    const modeNames = ((await rpc(full.tk, "tools/list", {}, "?mode=read")).result.tools as Any[]).map((t) => t.name);
    chk("6.9", "การเชื่อม/ปลายทางแบบอ่านอย่างเดียว: ดูรายการได้ แต่ย้อนไม่ได้และไม่เห็นเครื่องมือย้อน", ro[0].includes("leka_actions") && !ro[0].includes("leka_undo") && S(ro[1]).items === undefined && Array.isArray(S(ro[2]).items) && modeNames.includes("leka_actions") && !modeNames.includes("leka_undo") && S(mode).items === undefined && !(await P.aiActionLog.findFirst({ where: { proposalId: S(y).actionId } }))?.undoneAt, [ro, mode, modeNames.length]);
    delete process.env.LEKHA_MCP_AGENT_UNDO;
    chk("6.8", "ทุกการเรียกลงบันทึก", logs.length >= 6 && logs.some((x: Any) => x.write) && logs.some((x: Any) => !x.write), logs.length);
    await setLevel("AUTO");
  });

  await section("7", async () => {
    const T2 = (await P.tenant.create({ data: { name: `QC ${TAG} 2`, slug: `${TAG}-2`, status: "ACTIVE" } })).id as string;
    TENANTS.push(T2);
    const boss = await mkUser("boss2", "OWNER", {}, T2);
    const staff2 = await mkUser("staff2", "STAFF", {}, T2);
    const T3 = (await P.tenant.create({ data: { name: `QC ${TAG} 3`, slug: `${TAG}-3`, status: "ACTIVE" } })).id as string;
    TENANTS.push(T3);
    await mkUser("boss3", "OWNER", {}, T3);
    const day = new Date("2026-12-20T20:00:00+07:00");
    const mk = (i: number, x: Any = {}) => P.aiProposal.create({ data: { id: `sm${i}${rand}`, tenantId: T2, conversationId: "x", kind: "kanban.cards.create", summary: `ความลับ ${i}`, payload: {}, status: "EXECUTED", resultNote: "x", executedAt: day, autoGrantId: "g", autoClientName: "x", expiresAt: day, ...x } });
    for (let i = 0; i < 4; i++) await mk(i);
    await mk(5, { status: "FAILED" });
    await mk(6, { executedAt: new Date("2026-12-21T00:30:00+07:00") }); // วันถัดไปตามเวลาไทย
    await P.aiActionLog.create({ data: { tenantId: T2, userId: boss.userId, module: "kanban", kind: "kanban.cards.create", summary: "x", payload: {}, proposalId: `sm0${rand}`, undoneAt: day } });
    const sent: Any[] = [];
    const deps = { tenantIds: [T2, T3], push: async (...a: Any[]) => { sent.push(a); } }; // B2-R4 N7: ไม่มี push แล้ว — ส่งตัวรับไว้เพื่อพิสูจน์ว่าไม่ถูกเรียก
    const now = new Date("2026-12-21T01:00:00+07:00");
    const n = await log.sweepAtOnceDaily(now, deps);
    const n2 = await log.sweepAtOnceDaily(now, deps);
    const notes = (await P.appNotification.findMany({ where: { tenantId: { in: [T2, T3] } } })) as Any[];
    chk("7.1", "สรุปรายวัน: ใบเดียวถึงเจ้าของร้านที่มีรายการเท่านั้น นับถูก (ทำ 4 ย้อน 1 ไม่ทราบผล 1) รันซ้ำไม่ส่งซ้ำ", n === 1 && n2 === 0 && notes.length === 1 && notes[0].tenantId === T2 && notes[0].recipientUserId === boss.userId && notes[0].recipientUserId !== staff2.userId && /4/.test(notes[0].body) && /ย้อนแล้ว 1/.test(notes[0].body) && /ไม่ทราบผล 1/.test(notes[0].body), [n, n2, notes]);
    const { readFileSync } = await import("node:fs");
    chk("7.2", "ข้อความมีแต่ตัวเลข ไม่มีชื่องาน · ไม่ส่ง push (รันตี 3) · ไม่ชี้ไปจอที่ยังไม่มี", !JSON.stringify(notes).includes("ความลับ") && sent.length === 0 && !/sendPush/.test(readFileSync("src/lib/ai/immediate-log.ts", "utf8")) && !/ในแอปเลขา/.test(notes[0]?.body ?? ""), [sent, notes[0]?.body]);
    const sum = await runOpAsActor(op("actions.summary"), person({ userId: boss.userId, role: "OWNER", permissions: {} }, { tenantId: T2 }), { params: {}, input: { day: "2026-12-20" }, requestId: "x" }).then((r: Any) => r.data);
    chk("7.3", "คำสั่งสรุปของจอให้ตัวเลขเดียวกัน", sum.done === 4 && sum.undone === 1 && sum.unknown === 1, sum);
    chk("7.4", "อยู่ในงานรายวัน", /sweepAtOnceDaily/.test(readFileSync("src/lib/platform/cron.ts", "utf8")));
    void USERS;
  });

  await section("8", async () => {
    const { ASSISTANT_APP_ACCESS } = (await import("@/lib/modules/assistant/api/app-access" as string)) as Any;
    const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
    const { tierOf } = (await import("@/lib/api/risk" as string)) as Any;
    const probs = appAccessProblems(ASSISTANT_OPS, ASSISTANT_APP_ACCESS) as string[];
    chk("8.1", "ทุกคำสั่งของโมดูลมีแถวในตารางทางเข้าแอป ช่อง input ตรง", probs.length === 0 && Object.keys(ASSISTANT_APP_ACCESS.open).length === ASSISTANT_OPS.length, probs);
    chk("8.2", "ชั้นความเสี่ยง: อ่าน = 1 · ย้อน = 3 (AI ทำทันทีผ่านคำสั่งนี้ไม่ได้) · ไม่มีตัวไหนเป็นเครื่องมือของทะเบียน", tierOf(op("actions.list")) === 1 && tierOf(op("actions.summary")) === 1 && tierOf(op("actions.undo"), { input: { ids: ["x"] } }) === 3 && ASSISTANT_OPS.every((o: Any) => !o.tool && o.risk));
    const { loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    chk("8.3", "ต่อทางเข้าแอปแล้ว (B2f · ข้อสอบ qc-b2f)", (await loadAppModule("assistant"))?.ops === ASSISTANT_OPS);
  });
  void rowOf; void cut;
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC Immediate Log (B2e)");
