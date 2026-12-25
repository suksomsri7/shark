// QC — รอบแก้ B2-R6 · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ B2-R6 (B-1…B-6 · A-1 A-2 · ตัดการเชื่อมจากแอป)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop, appDoor, sleep, CMDS } = await import("./qc-immediate-lib.mjs");
const { chk, section, end } = makeRunner("R6", "qc-b2-r6");

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r6");
  const { rand, TAG, T, TENANTS, OWNER, WORK, EDIT, SYS, KANBAN_RISK, board, mkCard, connect, rpc, call, S, isDone, pending, rowOf, create, move, cardsNamed, colOf, setLevel, allow, ready, mkUser } = q;
  const { tok, hit } = await appDoor(TAG, T);
  const { executeProposal, rejectProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const seat = { role: "STAFF", unitAccess: ["*"], permissions: EDIT };
  const confirm = (id: string) => executeProposal(seat, { tenantId: T }, id, { userId: WORK.userId });
  const B = await board("งาน", "TENANT", [WORK]);
  const MANAGER = await mkUser("mgr", "MANAGER", EDIT);
  const PEER = await mkUser("peer", "STAFF", EDIT);
  const NOAI = await mkUser("noai", "STAFF", { "kanban.board.read": true });
  await P.kanbanBoardMember.create({ data: { boardId: B.id, tenantId: T, userId: PEER.userId, role: "EDITOR" } });
  const [boss, staff, mgr, peer, noai] = await Promise.all([OWNER, WORK, MANAGER, PEER, NOAI].map(tok));
  const T2 = (await P.tenant.create({ data: { name: `QC ${TAG} 2`, slug: `${TAG}-2`, status: "ACTIVE" } })).id as string;
  TENANTS.push(T2);
  const boss2 = await tok(await mkUser("boss2", "OWNER", {}, T2));
  await setLevel("AUTO");
  ready(true);
  const statusOf = async (r: Any) => (await P.kanbanCard.findUnique({ where: { id: S(r).entity?.id ?? "x" } }))?.status as string | undefined;
  const listed = async (t: string, id: string) => ((await hit(t, "GET", "actions?take=100")).data?.items as Any[] | undefined)?.find((x) => x.id === id);

  // ═══ B-1 คำขอที่เสนอตอนสวิตช์ปิด ═══
  await section("B1", async () => {
    const G = await connect(WORK);
    const whileOff = async (fire: () => Promise<Any>, person: (id: string) => Promise<unknown>) => { await setLevel("DRAFT"); const o = await fire(); const was = await pending(o); await person(S(o).proposalId); await setLevel("AUTO"); return { o, was }; };
    const t1 = `ปิดแล้วยืนยัน ${rand}`;
    const a = await whileOff(() => create(G.tk, B, t1), confirm);
    const again = await create(G.tk, B, t1);
    chk("B1.1", "เสนอตอนปิด → คนยืนยัน → เปิด → AI ยิงซ้ำ (ไม่มีกุญแจ): ใบเดิม การ์ดใบเดียว", a.was && isDone(again) && S(again).alreadyDone === true && (await cardsNamed(t1)) === 1, [a, again]);
    const t2 = `ปิดแล้วปฏิเสธ ${rand}`;
    const no = (id: string) => rejectProposal({ tenantId: T, actor: aiMemberActor(T, WORK.userId, seat) }, id);
    const b = await whileOff(() => create(G.tk, B, t2), no);
    const id2 = S(b.o).proposalId as string;
    const soon = await create(G.tk, B, t2);
    await P.aiProposal.update({ where: { id: id2 }, data: { createdAt: new Date(Date.now() - 23 * 3600_000) } });
    const later = await create(G.tk, B, t2);
    const newKey = await create(G.tk, B, t2, { idempotency_key: `ใหม่${rand}` });
    chk("B1.2", "เสนอตอนปิด → คนปฏิเสธ → เปิด: AI ทำสิ่งนั้นทันทีไม่ได้ (ยิงซ้ำทันที · เกือบวันต่อมา · กุญแจใหม่) — กลับไปรอคน", (await rowOf(id2)).status === "REJECTED" && !isDone(soon) && (await pending(later)) && (await pending(newKey)) && (await cardsNamed(t2)) === 0, [soon, later, newKey]);
    await P.aiProposal.update({ where: { id: id2 }, data: { createdAt: new Date(Date.now() - 49 * 3600_000) } });
    await P.aiProposal.deleteMany({ where: { id: { in: [S(later).proposalId, S(newKey).proposalId] } } });
    const other = await create(G.tk, B, `เนื้ออื่น ${rand}`);
    const day = await create(G.tk, B, t2);
    chk("B1.3", "ตัวเทียบ: เนื้ออื่นทำได้ตามปกติ · การปฏิเสธเก่าเกินสองวันไม่ผูกอีก", isDone(other) && isDone(day) && (await cardsNamed(t2)) === 1, [other, day]);
    await allow(false);
    const plain = await create(G.tk, B, `นอกรายชื่อ ${rand}`);
    await allow(true);
    await setLevel("DRAFT");
    const two = [await create(G.tk, B, `สองใบ ${rand}`), await create(G.tk, B, `สองใบ ${rand}`)];
    await setLevel("AUTO");
    chk("B1.4", "ร้านนอกรายชื่อ = ทางเดิม ไม่ประทับอะไร · ร้านในรายชื่อที่ปิดอยู่ ยิงสองครั้งยังได้สองข้อเสนอเหมือนเดิม", (await rowOf(S(plain).proposalId)).payload._request === undefined && S(two[0]).proposalId !== S(two[1]).proposalId && (await pending(two[0])) && (await pending(two[1])), [plain, two]);
  });

  // ═══ B-2 คำตอบชั่วคราวต้องไม่ถูกเก็บเป็นคำตอบซ้ำ ═══
  await section("B2", async () => {
    await setLevel("DRAFT");
    await allow(false);
    const k1 = `${TAG}-b2a`;
    const no1 = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { idem: k1 });
    await allow(true);
    const yes1 = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { idem: k1 });
    chk("B2.1", "สวิตช์ร้าน: 409 แล้วเหตุหมดไป ส่งคีย์เดิม = ทำจริง", no1.status === 409 && yes1.status === 200 && yes1.data.enabled === true, [no1, yes1]);
    await setLevel("AUTO");
    const ro = await connect(WORK, { scope: "leka:read", immediateAt: null });
    const k2 = `${TAG}-b2b`;
    const no2 = await hit(staff, "PUT", `connections/${ro.id}/immediate`, { enabled: true, commands: CMDS }, { idem: k2 });
    await P.mcpOAuthGrant.update({ where: { id: ro.id }, data: { scope: "leka:read leka:propose" } });
    const yes2 = await hit(staff, "PUT", `connections/${ro.id}/immediate`, { enabled: true, commands: CMDS }, { idem: k2 });
    chk("B2.2", "สวิตช์การเชื่อม: 409 แล้วเหตุหมดไป ส่งคีย์เดิม = ทำจริง", no2.status === 409 && yes2.status === 200 && !!(await P.mcpOAuthGrant.findUnique({ where: { id: ro.id } })).immediateAt, [no2, yes2]);
    const G = await connect(WORK);
    const a = await create(G.tk, B, `กำลังทำ ${rand}`);
    const note = (await rowOf(S(a).actionId)).resultNote;
    await P.aiProposal.update({ where: { id: S(a).actionId }, data: { resultNote: null } });
    const k3 = `${TAG}-b2c`;
    const busy = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem: k3 });
    await P.aiProposal.update({ where: { id: S(a).actionId }, data: { resultNote: note } });
    const ok = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem: k3 });
    const replay = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] }, { idem: k3 });
    chk("B2.3", "ย้อน: \"ลองใหม่\" ไม่ถูกเก็บ ส่งคีย์เดิมอีกครั้งย้อนจริง · ตัวเทียบ: คำตอบที่สำเร็จถูกตอบซ้ำ", busy.status === 409 && /ลองใหม่/.test(busy.th ?? "") && ok.status === 200 && ok.data.undone === 1 && replay.data?.undone === 1 && (await statusOf(a)) === "ARCHIVED", [busy, ok, replay]);
    const b = await create(G.tk, B, `ปนกัน ก ${rand}`);
    const c = await create(G.tk, B, `ปนกัน ข ${rand}`);
    await P.aiProposal.update({ where: { id: S(c).actionId }, data: { resultNote: null } });
    const mix = await hit(staff, "POST", "actions/undo", { ids: [S(b).actionId, S(c).actionId] });
    chk("B2.4", "บางใบสำเร็จ: ตอบ 200 รายใบ และติดธงใบที่ให้ลองใหม่", mix.status === 200 && mix.data.undone === 1 && mix.data.items.find((x: Any) => x.id === S(c).actionId)?.retry === true && mix.data.items.find((x: Any) => x.id === S(b).actionId)?.retry === undefined, mix);
  });

  // ═══ B-3 ความยินยอมผูกกับชุดคำสั่ง ═══
  await section("B3", async () => {
    const imm = KANBAN_RISK.rows["cards.move"].immediate;
    const set = (since: unknown) => { KANBAN_RISK.rows["cards.move"].immediate = since === null ? { ...imm, since: undefined } : { ...imm, since }; };
    const G = await connect(WORK);
    const c = await mkCard("ความยินยอม", B.todo);
    await sleep(1100);
    set(new Date().toISOString().replace(/\.\d+Z$/, "Z"));
    await sleep(1100);
    const mv = await move(G.tk, c.id, B.doing);
    const cr = await create(G.tk, B, `คำสั่งเดิม ${rand}`);
    const tools = (await rpc(G.tk, "tools/list")).result.tools as Any[];
    const says = (n: string) => /may do this at once/.test(tools.find((t) => t.name === n)?.description ?? "");
    chk("B3.1", "คำสั่งที่เพิ่มหลังวันยินยอม = ข้อเสนอ (และไม่โฆษณาว่าทำทันทีได้) · คำสั่งที่ยินยอมไว้แล้วยังทำได้", (await pending(mv)) && (await colOf(c.id)) === B.todo && isDone(cr) && says("kanban_create_card") && !says("kanban_move_card"), [mv, cr, says("kanban_create_card"), says("kanban_move_card")]);
    const view = await hit(boss, "GET", "immediate");
    const row = view.data?.items?.find((x: Any) => x.module === "kanban");
    const cons = await hit(staff, "GET", "connections?take=100");
    const con = cons.data?.items?.find((x: Any) => x.id === G.id);
    chk("B3.2", "จอรู้ว่าต้องยืนยันใหม่และคำสั่งใหม่คืออะไร ทั้งสองชั้น", row?.enabled === true && row.needsRenewal === true && row.newCommands?.length === 1 && con?.needsRenewal === true, [row, con]);
    const shop = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS });
    const mv2 = await move(G.tk, c.id, B.doing, { idempotency_key: `ย2${rand}` });
    const wait2 = await pending(mv2); // ก่อน mv3: ใบคู่แฝดถูกปิดเมื่ออีกใบทำไปแล้ว
    const mine = await hit(staff, "PUT", `connections/${G.id}/immediate`, { enabled: true, commands: CMDS });
    const mv3 = await move(G.tk, c.id, B.doing, { idempotency_key: `ย3${rand}` });
    const after = (await hit(boss, "GET", "immediate")).data?.items?.find((x: Any) => x.module === "kanban");
    chk("B3.3", "เปิดซ้ำทับของเดิม = ยินยอมใหม่ · ต้องครบทั้งสองชั้นจึงทำทันที", shop.status === 200 && wait2 && mine.status === 200 && isDone(mv3) && (await colOf(c.id)) === B.doing && after?.needsRenewal === false, [shop, mv2, mine, mv3, after]);
    const audits = (await P.auditLog.findMany({ where: { tenantId: T, action: { in: ["ai.immediate.system.set", "ai.immediate.connection.set"] } }, orderBy: { createdAt: "desc" }, take: 2 })) as Any[];
    chk("B3.4", "ร่องรอยบอกว่ายินยอมคำสั่งใดบ้าง", audits.length === 2 && audits.every((a) => Array.isArray(a.after?.commands) && a.after.commands.includes("kanban.cards.move")), audits.map((a) => a.after));
    const c2 = await mkCard("ยังไม่ถึงวัน", B.todo);
    set(new Date(Date.now() + 3600_000).toISOString());
    const early = await move(G.tk, c2.id, B.doing);
    const cmds = (await hit(boss, "GET", "immediate")).data?.items?.find((x: Any) => x.module === "kanban")?.commands;
    set(null);
    const none = await move(G.tk, c2.id, B.doing);
    KANBAN_RISK.rows["cards.move"].immediate = imm;
    chk("B3.5", "วันเริ่มยังไม่ถึง หรือไม่ระบุวันเริ่ม = คำสั่งนั้นทำทันทีไม่ได้เลย และไม่อยู่ในรายการของจอ", (await pending(early)) && (await pending(none)) && cmds?.length === 1, [early, none, cmds]);
  });

  // ═══ B-4 ย้อนใบที่มีคนทำต่อ ═══
  await section("B4", async () => {
    const G = await connect(WORK);
    const [a, b] = [await create(G.tk, B, `ทำต่อ ก ${rand}`), await create(G.tk, B, `ทำต่อ ข ${rand}`)];
    for (const r of [a, b]) await P.kanbanActivity.create({ data: { tenantId: T, boardId: B.id, cardId: S(r).entity.id, actorUserId: OWNER.userId, type: "COMMENT_ADDED", data: {} } });
    const first = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] });
    const it = first.data?.items?.[0];
    const wrong = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId], confirmChanged: [S(b).actionId] });
    const still = await statusOf(a);
    const yes = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId, S(b).actionId], confirmChanged: [S(a).actionId] });
    chk("B4.1", "มีคนทำต่อ: ไม่ย้อนจนกว่าคำขอจะรับทราบใบนั้นโดยตรง (รับทราบใบอื่นไม่นับ)", first.status === 200 && it?.ok === false && it.needsConfirm === true && /ทำต่อ/.test(it.note) && wrong.data?.items?.[0]?.needsConfirm === true && still === "ACTIVE" && yes.data?.undone === 1 && (await statusOf(a)) === "ARCHIVED" && (await statusOf(b)) === "ACTIVE", [first, wrong, yes]);
    const c = await create(G.tk, B, `ไม่มีใครแตะ ${rand}`);
    const plain = await hit(staff, "POST", "actions/undo", { ids: [S(c).actionId] });
    chk("B4.2", "ตัวเทียบ: ไม่มีใครทำต่อ = ย้อนเลย", plain.data?.undone === 1 && plain.data.items[0].needsConfirm === undefined, plain);
  });

  // ═══ B-5 โหมดไม่ถามหัวระบบ ═══
  await section("B5", async () => {
    const { systemTypeProblems } = (await import("./app-system-types.mts" as string)) as Any;
    const { APP_MODULES, loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
    const real = await Promise.all((APP_MODULES as string[]).map(async (name) => ({ name, systemType: (await loadAppModule(name)).cfg.systemType })));
    const bad = [{ name: "kanban", systemType: null }, { name: "kanban", systemType: undefined }, { name: "assistant", systemType: undefined }, { name: "kanban", systemType: "" }, { name: "assistant", systemType: "KANBAN" }].map((m) => (systemTypeProblems([m]) as string[]).length);
    const { readFileSync } = await import("node:fs");
    chk("B5.1", "ตัวตรวจ: null ได้เฉพาะ assistant · undefined/ว่างไม่ได้เลย · ของจริงผ่าน และอยู่ใน fitness", systemTypeProblems(real).length === 0 && bad.every((n) => n === 1) && /systemTypeProblems/.test(readFileSync("scripts/fitness.mts", "utf8")), [systemTypeProblems(real), bad]);
    const { dispatchApp } = (await import("@/lib/api/app-gateway" as string)) as Any;
    const k = await loadAppModule("kanban");
    const wrongSys = (await P.appSystem.create({ data: { tenantId: T, type: "CRM", name: "ผิดชนิด", active: true } })).id;
    const res = (await dispatchApp(async () => ({ ...k, cfg: { ...k.cfg, systemType: undefined } }), "GET", new Request("http://qc.local/api/mobile/v1/kanban/boards", { headers: { authorization: `Bearer ${boss}`, "x-tenant-id": T, "x-shark-system": wrongSys } }), ["boards"])) as Response;
    chk("B5.2", "ค่าตั้งที่ลืมชนิดระบบ: ประตูปฏิเสธ ไม่ใช่รับระบบชนิดใดก็ได้", res.status >= 400, res.status);
  });

  // ═══ B-6 รายการการเชื่อม ═══
  await section("B6", async () => {
    const me = await mkUser("many", "STAFF", EDIT);
    const t = await tok(me);
    const day = 86_400_000;
    const mk = (over: Any) => connect(me, { immediateAt: null, ...over });
    const member = await P.membership.findUnique({ where: { id: me.membershipId } });
    await P.membership.update({ where: { id: me.membershipId }, data: { acceptedAt: new Date(Date.now() - 400 * day) } });
    const old = await mk({ createdAt: new Date(Date.now() - 366 * day) });
    const mid = await mk({ createdAt: new Date(Date.now() - 20 * day), immediateAt: new Date(Date.now() - 19 * day) });
    const news = [await mk({ createdAt: new Date(Date.now() - 3 * day) }), await mk({ createdAt: new Date(Date.now() - 2 * day) }), await mk({ createdAt: new Date(Date.now() - 1 * day) })];
    const p1 = await hit(t, "GET", "connections?take=2");
    const p2 = await hit(t, "GET", `connections?take=2&cursor=${p1.data?.nextCursor}`);
    const p3 = await hit(t, "GET", `connections?take=2&cursor=${p2.data?.nextCursor}`);
    const ids = [p1, p2, p3].flatMap((p) => (p.data?.items ?? []).map((x: Any) => x.id));
    chk("B6.1", "ตัวที่เปิดทำทันทีอยู่หน้าแรกก่อน ที่เหลือใหม่→เก่า · แบ่งหน้าไม่ซ้ำไม่ตก", ids.join() === [mid.id, news[2]!.id, news[1]!.id, news[0]!.id, old.id].join() && p1.data.items.length === 2 && p3.data?.nextCursor === null, [ids, p3.data?.nextCursor]);
    const dead = [p1, p2, p3].flatMap((p) => p.data?.items ?? []).find((x: Any) => x.id === old.id);
    const onOld = await hit(t, "PUT", `connections/${old.id}/immediate`, { enabled: true, commands: CMDS });
    await P.membership.update({ where: { id: me.membershipId }, data: { acceptedAt: new Date(Date.now() - 10 * day) } }); // ถอนแล้วเชิญกลับ
    const all = await hit(t, "GET", "connections?take=100");
    const rejoin = all.data?.items?.find((x: Any) => x.id === mid.id);
    const live = all.data?.items?.find((x: Any) => x.id === news[2]!.id);
    await P.mcpOAuthGrant.update({ where: { id: mid.id }, data: { immediateAt: null } });
    const onRejoin = await hit(t, "PUT", `connections/${mid.id}/immediate`, { enabled: true, commands: CMDS });
    chk("B6.2", "การเชื่อมที่ตายแล้ว (เกินปี · เกิดก่อนกลับเข้าร้าน): ติดป้าย กดเปิดไม่ได้ทั้งในรายการและที่เซิร์ฟเวอร์ · ตัวเทียบ: ที่ยังใช้ได้", dead?.expired === true && dead.canTurnOn === false && onOld.status >= 400 && rejoin?.expired === true && rejoin.canTurnOn === false && onRejoin.status >= 400 && !(await P.mcpOAuthGrant.findUnique({ where: { id: mid.id } })).immediateAt && live?.expired === false && live.canTurnOn === true, [dead, onOld, rejoin, onRejoin, live]);
    await P.membership.update({ where: { id: me.membershipId }, data: { acceptedAt: member.acceptedAt } });
    const junk = await hit(t, "GET", `connections?cursor=${news[0]!.id}x`);
    chk("B6.3", "cursor มั่ว = หน้าว่าง ไม่ใช่เริ่มใหม่", junk.status === 200 && junk.data.items.length === 0 && junk.data.nextCursor === null, junk);
  });

  // ═══ A-1 มีคนทำต่อ ═══
  await section("A1", async () => {
    process.env.LEKHA_MCP_AGENT_UNDO = "1";
    const G = await connect(WORK);
    const uid = { tenantId: T };
    const kinds: [string, (cardId: string) => Promise<unknown>, boolean, boolean][] = [
      ["ความเห็นของคน", (cardId) => P.kanbanComment.create({ data: { ...uid, cardId, authorUserId: OWNER.userId, body: "x" } }), true, false],
      ["เช็กลิสต์", (cardId) => P.kanbanChecklist.create({ data: { ...uid, cardId, title: "x", position: "a0" } }), true, false],
      ["ไฟล์แนบ", (cardId) => P.kanbanAttachment.create({ data: { ...uid, cardId, fileId: "f", name: "x", contentType: "image/png", bytes: 1, uploadedById: OWNER.userId } }), true, false],
      ["ความเห็นของกฎ", (cardId) => P.kanbanComment.create({ data: { ...uid, cardId, authorUserId: OWNER.userId, body: "x", automationRuleId: "r" } }), false, true],
      ["กิจกรรมไร้ผู้กระทำ ไม่มีรหัสกฎ", (cardId) => P.kanbanActivity.create({ data: { ...uid, boardId: B.id, cardId, actorUserId: null, type: "CARD_UPDATED", data: {} } }), false, false],
      ["กิจกรรมของกฎ", (cardId) => P.kanbanActivity.create({ data: { ...uid, boardId: B.id, cardId, actorUserId: null, type: "CARD_UPDATED", data: { automation: { ruleId: "r" } } } }), false, true],
    ];
    const bad: Any[] = [];
    for (const [name, touch, human, ai] of kinds) {
      const r = await create(G.tk, B, `${name} ${rand}`);
      await touch(S(r).entity.id);
      const row = await listed(staff, S(r).actionId);
      const u = await call(G.tk, "leka_undo", { ids: [S(r).actionId] });
      if (row?.changedSince !== human || (S(u).undone === 1) !== ai) bad.push([name, row?.changedSince, S(u)]);
    }
    chk("A1.1", "ความเห็น เช็กลิสต์ ไฟล์แนบ = มีคนทำต่อ แม้ไม่มีแถวกิจกรรม · ของกฎไม่นับ · กิจกรรมไร้ผู้กระทำที่ไม่รู้ที่มา: AI ย้อนไม่ได้", bad.length === 0, bad);
    const { moveCard } = (await import("@/lib/modules/kanban/moves" as string)) as Any;
    const c = await mkCard("กฎย้าย", B.todo);
    await moveCard({ tenantId: T, systemId: SYS, actorUserId: null, actor: { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} }, automation: { ruleId: "r1" } }, { cardId: c.id, toColumnId: B.doing });
    const act = await P.kanbanActivity.findFirst({ where: { cardId: c.id, type: "CARD_MOVED" } });
    chk("A1.2", "การย้ายของกฎเขียนรหัสกฎลงประวัติ", act?.data?.automation?.ruleId === "r1" && act.data.toColumnId === B.doing, act);
    delete process.env.LEKHA_MCP_AGENT_UNDO;
  });

  // ═══ A-2 ย้อนแล้วแต่การ์ดยังอยู่ ═══
  await section("A2", async () => {
    const G = await connect(WORK);
    const t = `กู้คืน ${rand}`;
    const a = await create(G.tk, B, t);
    await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] });
    await P.kanbanCard.update({ where: { id: S(a).entity.id }, data: { status: "ACTIVE", archivedAt: null } }); // คนกู้คืน
    const b = await create(G.tk, B, t);
    chk("A2.1", "ย้อนแล้วคนกู้การ์ดคืน: คำขอเดิม = ยังทำแล้ว ไม่สร้างใบที่สอง", S(b).alreadyDone === true && (await cardsNamed(t)) === 1, b);
    const t2 = `ย้อนจริง ${rand}`;
    const c = await create(G.tk, B, t2);
    await hit(staff, "POST", "actions/undo", { ids: [S(c).actionId] });
    const d = await create(G.tk, B, t2);
    chk("A2.2", "ตัวเทียบ: ย้อนแล้วการ์ดอยู่ในคลัง = คำขอใหม่ที่รอคน (มติ B2-R8: คนย้อน = ปฏิเสธ)", (await pending(d)) && S(d).alreadyDone === undefined && (await cardsNamed(t2)) === 1, d);
  });

  // ═══ ตัดการเชื่อมจากแอป ═══
  await section("RV", async () => {
    const mine = await connect(WORK), peers = await connect(PEER), forBoss = await connect(PEER);
    const cut = async (id: string) => !!(await P.mcpOAuthGrant.findUnique({ where: { id } })).revokedAt;
    const go = (t: string, id: string, o: Any = {}) => hit(t, "POST", `connections/${id}/revoke`, {}, o);
    const tries = [["เพื่อน", await go(staff, peers.id), 404], ["ผู้จัดการ", await go(mgr, peers.id), 404], ["เจ้าของร้านอื่น", await go(boss2, peers.id, { tenant: T2 }), 404], ["ข้ามร้าน", await go(staff, peers.id, { tenant: T2 }), 403], ["รหัสมั่ว", await go(staff, "ไม่มี"), 404], ["ไม่มีสิทธิ์ผู้ช่วย", await go(noai, peers.id), 403], ["โทเคนแอป AI", await go(peers.tk, peers.id), 401], ["คีย์มั่ว", await go("sk_live_x", peers.id), 401], ["ไม่มีคีย์กันซ้ำ", await go(peer, peers.id, { idem: null }), 400]] as const;
    chk("RV.1", "ตัดของคนอื่น/ข้ามร้าน/ไม่ใช่คน = ปฏิเสธ (คนนอกได้คำตอบเหมือนไม่มีจริง)", tries.every(([, r, s]) => (s === 400 ? r.status >= 400 && r.status < 500 : r.status === s)) && !(await cut(peers.id)), tries.map(([n, r]) => [n, r.status, r.code]));
    const { ASSISTANT_OPS } = (await import("@/lib/modules/assistant/api/registry" as string)) as Any;
    const { runOpAsActor } = (await import("@/lib/api/run" as string)) as Any;
    const { tierOf } = (await import("@/lib/api/risk" as string)) as Any;
    const op = ASSISTANT_OPS.find((o: Any) => o.id === "connections.revoke");
    const leak: Any[] = [];
    for (const x of [{ via: "assistant" }, { via: "mcp-auto" }, {}, { kind: "apikey", keyId: "k" }, { kind: "assistant" }]) {
      const r = op ? await runOpAsActor(op, { kind: "user", module: "assistant", tenantId: T, systemId: "", userId: PEER.userId, keyName: "x", scopes: ["*"], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true, ...x }, { params: { id: peers.id }, input: {}, requestId: "x" }).then(() => "ผ่าน", (e: Any) => e.status) : "ไม่มีคำสั่ง";
      if (r !== 403) leak.push([x, r]);
    }
    chk("RV.2", "ผู้ช่วย ตัวทำทันที คนยืนยันข้อเสนอ และคีย์ ตัดไม่ได้แม้ข้ามประตู · ชั้น 4 · ไม่ใช่เครื่องมือ", leak.length === 0 && !(await cut(peers.id)) && tierOf(op ?? {}) === 4 && !!op?.risk && !op.tool, leak);
    const did = await create(mine.tk, B, `ก่อนตัด ${rand}`);
    const works = !!(await rpc(mine.tk, "tools/list")).result;
    const idem = `${TAG}-rv`;
    const r1 = await go(staff, mine.id, { idem });
    const r2 = await go(staff, mine.id, { idem });
    const r3 = await go(boss, forBoss.id);
    const dead = await rpc(mine.tk, "tools/list").then((x) => !x.result, () => true);
    const g = await P.mcpOAuthGrant.findUnique({ where: { id: mine.id } });
    const aud = await P.auditLog.count({ where: { tenantId: T, action: "mcp.oauth.revoke", targetId: mine.id } });
    chk("RV.3", "คนที่เชื่อมตัดของตัวเอง เจ้าของร้านตัดของพนักงานได้ · โทเคนใช้ไม่ได้ทันที · กดซ้ำคีย์เดิมได้คำตอบเดิม · ร่องรอยแถวเดียว", works && r1.status === 200 && r2.status === 200 && r3.status === 200 && (await cut(forBoss.id)) && dead && g.revokedById === WORK.userId && aud === 1, [works, r1, r2, r3, dead, aud]);
    const again = await go(staff, mine.id);
    const list = await hit(staff, "GET", "connections?take=100");
    const back = await hit(staff, "POST", "actions/undo", { ids: [S(did).actionId] });
    chk("RV.4", "ตัดไปแล้ว: ตัดซ้ำ = ไม่พบ · หายจากรายการ · งานที่ทำไว้ยังย้อนได้", again.status === 404 && !list.data.items.some((x: Any) => x.id === mine.id) && back.data?.undone === 1 && (await statusOf(did)) === "ARCHIVED", [again, list.data?.items?.length, back]);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  delete process.env.LEKHA_MCP_AGENT_UNDO;
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R6");
