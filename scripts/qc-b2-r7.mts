// QC — รอบแก้ B2-R7 · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ B2-R7 (S-1 S-2 S-3 S-4 S-6)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop, appDoor, sleep, CMDS } = await import("./qc-immediate-lib.mjs");
const { readFileSync } = await import("node:fs");
const { chk, section, end } = makeRunner("R7", "qc-b2-r7");
const H = 3600_000;

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r7");
  const { rand, TAG, T, OWNER, WORK, EDIT, KANBAN_RISK, kop, board, mkCard, connect, S, isDone, pending, rowOf, create, move, cardsNamed, colOf, setLevel, allow, ready, mkUser } = q;
  const { tok, hit } = await appDoor(TAG, T);
  const { executeProposal, rejectProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const seat = { role: "STAFF", unitAccess: ["*"], permissions: EDIT };
  const conv = { tenantId: T, actor: aiMemberActor(T, WORK.userId, seat) };
  const PEER = await mkUser("peer", "STAFF", EDIT);
  const B = await board("งาน", "TENANT", [WORK, PEER]);
  const B2 = await board("อีกบอร์ด", "TENANT", [WORK, PEER]);
  const [boss, staff] = await Promise.all([OWNER, WORK].map(tok));
  await setLevel("AUTO");
  ready(true);
  /** ใบที่ต้องรอคน (สวิตช์ปิดชั่วคราว) */
  const offer = async (fire: () => Promise<Any>): Promise<string> => { await setLevel("DRAFT"); const o = await fire(); await setLevel("AUTO"); if (!(await pending(o))) throw new Error(`ไม่ได้ข้อเสนอ ${JSON.stringify(o).slice(0, 300)}`); return S(o).proposalId; };
  const age = (id: string, h: number, x: Any = {}) => P.aiProposal.update({ where: { id }, data: { createdAt: new Date(Date.now() - h * H), ...x } });
  const statusOf = async (r: Any) => (await P.kanbanCard.findUnique({ where: { id: S(r).entity?.id ?? "x" } }))?.status as string | undefined;
  const listed = async (id: string) => ((await hit(staff, "GET", "actions?take=100")).data?.items as Any[] | undefined)?.find((x) => x.id === id);
  const person = (cardId: string) => P.kanbanComment.create({ data: { tenantId: T, cardId, authorUserId: OWNER.userId, body: "x" } });
  let k = 0;
  const key = () => ({ idempotency_key: `ก${++k}${rand}` });

  // ═══ S-1 คำปฏิเสธผูกกับเนื้องาน ═══
  await section("S1", async () => {
    const G = await connect(WORK);
    const t = `ห้ามทำ ${rand}`;
    const due = "2027-01-10T10:00:00.000Z";
    const no = await offer(() => create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: due }));
    await rejectProposal(conv, no);
    await age(no, 5);
    const G2 = await connect(WORK), G3 = await connect(PEER);
    const same: [string, () => Promise<Any>][] = [
      ["เดิมทุกตัว", () => create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: due, ...key() })],
      ["เว้นวรรคท้ายชื่อ", () => create(G.tk, B, `${t}  `, { description: "รายละเอียด งาน", dueAt: due, ...key() })],
      ["เว้นวรรคกลาง", () => create(G.tk, B, t.replace(" ", "   "), { description: " รายละเอียด  งาน\n", dueAt: due, ...key() })],
      ["ช่องว่างที่ไม่มีค่า", () => create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: due, startAt: null, assigneeUserId: null, ...key() })],
      ["เวลาเดียวกันคนละเขต", () => create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: "2027-01-10T17:00:00+07:00", ...key() })],
      ["ระบุชื่อระบบ", () => create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: due, systemName: "บอร์ดงาน", ...key() })],
      ["การเชื่อมใหม่ของคนเดิม", () => create(G2.tk, B, t, { description: "รายละเอียด งาน", dueAt: due })],
      ["การเชื่อมของเพื่อน", () => create(G3.tk, B, t, { description: "รายละเอียด งาน", dueAt: due })],
    ];
    const bad: Any[] = [];
    for (const [name, fire] of same) { const r = await fire(); if (!(await pending(r))) bad.push([name, S(r), r?.result?.content?.[0]?.text?.slice(0, 120)]); }
    chk("S1.1", "คนปฏิเสธไปแล้ว: เนื้อเดิมที่เขียนต่างรูป (8 แบบ รวมการเชื่อมใหม่และของเพื่อน) ทำทันทีไม่ได้", bad.length === 0 && (await P.kanbanCard.count({ where: { tenantId: T, title: { startsWith: "ห้ามทำ" } } })) === 0, bad);
    const t2 = `ไม่มีป้าย ${rand}`;
    await allow(false);
    const bare = S(await create(G.tk, B, t2)).proposalId as string;
    await allow(true);
    await rejectProposal(conv, bare);
    const r2 = await create(G.tk, B, t2);
    chk("S1.2", "ใบที่ปฏิเสธก่อนร้านอยู่ในรายชื่อ (ไม่มีลายนิ้วมือ) ก็นับ", (await rowOf(bare)).payload._request === undefined && (await pending(r2)) && (await cardsNamed(t2)) === 0, r2);
    const c = await mkCard("ห้ามย้าย", B.todo), other = await mkCard("ย้ายได้", B.todo), near = await mkCard("ข้างเคียง", B.doing);
    const mv = await offer(() => move(G.tk, c.id, B.doing));
    await rejectProposal(conv, mv);
    await age(mv, 3);
    const m2 = await move(G.tk, c.id, B.doing, { beforeCardId: near.id, ...key() });
    const stay = await colOf(c.id);
    const m3 = await move(G.tk, other.id, B.doing);
    chk("S1.3", "ย้าย: เทียบแค่การ์ดกับคอลัมน์ปลายทาง (เปลี่ยนตำแหน่งวางไม่หลุด) · ตัวเทียบ: การ์ดอื่นย้ายได้", (await pending(m2)) && stay === B.todo && isDone(m3), [m2, stay, m3]);
    const ctl = [await create(G.tk, B, `${t} อีกเรื่อง`), await create(G.tk, B2, t, { description: "รายละเอียด งาน", dueAt: due }), await create(G.tk, B, t, { description: "คนละเนื้อ", dueAt: due })];
    chk("S1.4", "ตัวเทียบ: ชื่ออื่นหรือบอร์ดอื่น = งานใหม่ ทำได้ · เปลี่ยนแค่รายละเอียด = ยังเป็นงานที่ถูกปฏิเสธ (มติ B2-R8: เทียบ ระบบ+บอร์ด+ชื่อ)", isDone(ctl[0]) && isDone(ctl[1]) && (await pending(ctl[2])), ctl);
    await age(no, 49);
    await P.aiProposal.deleteMany({ where: { tenantId: T, status: "PENDING" } });
    const old = await create(G.tk, B, t, { description: "รายละเอียด งาน", dueAt: due });
    chk("S1.5", "ตัวเทียบ: ใบที่เสนอเกินสองวันแล้วไม่ผูกอีก", isDone(old), old);
  });

  // ═══ S-3 คนยืนยันไปแล้ว ═══
  await section("S3", async () => {
    const G = await connect(WORK);
    const t = `คนทำแล้ว ${rand}`;
    const id = await offer(() => create(G.tk, B, t));
    const okd = await executeProposal(seat, { tenantId: T }, id, { userId: WORK.userId });
    await age(id, 3, { executedAt: new Date(Date.now() - 3 * H) });
    const a = await create(G.tk, B, t);
    const b = await create(G.tk, B, `${t} `, key());
    chk("S3.1", "คนยืนยันไปสามชั่วโมงก่อน AI ยิงซ้ำ (มีและไม่มีกุญแจ): รอคน ไม่เกิดการ์ดใบที่สอง", okd.ok && (await pending(a)) && (await pending(b)) && (await cardsNamed(t)) === 1, [okd, a, b]);
    const t2 = `ทำเองแล้ว ${rand}`;
    const mine = await create(G.tk, B, t2);
    await age(S(mine).actionId, 3, { executedAt: new Date(Date.now() - 3 * H) });
    const again = await create(G.tk, B, t2, key()); // กุญแจใหม่: รหัสแถวของคำขอไร้กุญแจผูกช่วง 2 นาทีของนาฬิกาจริง
    chk("S3.2", "ตัวเทียบ: ใบที่ AI ทำทันทีเองไม่นับ (พฤติกรรมเดิม)", isDone(mine) && isDone(again) && (await cardsNamed(t2)) === 2, [mine, again]);
    await age(id, 50, { executedAt: new Date(Date.now() - 49 * H) });
    await P.aiProposal.deleteMany({ where: { tenantId: T, status: "PENDING" } });
    const late = await create(G.tk, B, t);
    chk("S3.3", "ตัวเทียบ: ยืนยันเกินสองวันแล้วไม่ผูก", isDone(late), late);
  });

  // ═══ S-2 ยินยอมตามรายการที่จอแสดงจริง ═══
  await section("S2", async () => {
    const G = await connect(WORK, { immediateAt: null });
    const [shop, cons] = [await hit(boss, "GET", "immediate"), await hit(staff, "GET", "connections?take=100")];
    const row = shop.data?.items?.find((x: Any) => x.module === "kanban");
    const con = cons.data?.items?.find((x: Any) => x.id === G.id);
    chk("S2.1", "จอได้รายการคำสั่งพร้อมรหัสและชื่อจากเซิร์ฟเวอร์ทั้งสองชั้น (ชั้นการเชื่อมบอกระบบของแต่ละคำสั่งด้วย)", row?.commands?.map((c: Any) => c.id).sort().join() === CMDS.join() && row.commands.every((c: Any) => !!c.label) && cons.data?.commands?.map((c: Any) => c.id).sort().join() === CMDS.join() && cons.data.commands.every((c: Any) => !!c.label && !!c.system) && Array.isArray(con?.newCommands), [row, cons.data?.commands, con]);
    const lists: [string, unknown][] = [["ไม่ส่ง", undefined], ["ว่าง", []], ["ขาดหนึ่ง", [CMDS[0]]], ["เกินหนึ่ง", [...CMDS, "kanban.cards.archive"]]];
    await setLevel("DRAFT");
    const bad: Any[] = [];
    for (const [name, commands] of lists) {
      const a = await hit(boss, "PUT", "immediate/kanban", { enabled: true, ...(commands ? { commands } : {}) });
      const b = await hit(staff, "PUT", `connections/${G.id}/immediate`, { enabled: true, ...(commands ? { commands } : {}) });
      if (a.status !== 409 || b.status !== 409) bad.push([name, a, b]);
    }
    const off = !(await P.mcpOAuthGrant.findUnique({ where: { id: G.id } })).immediateAt && (await P.aiSystemAccess.findUnique({ where: { tenantId_module: { tenantId: T, module: "kanban" } } })).level === "DRAFT";
    chk("S2.2", "รายการไม่ตรงกับเซิร์ฟเวอร์ (ไม่ส่ง · ว่าง · ขาด · เกิน) = 409 ทั้งสองชั้น ไม่มีอะไรเปลี่ยน", bad.length === 0 && off, bad);
    const idem = `${TAG}-s2`;
    const imm = KANBAN_RISK.rows["cards.move"].immediate;
    KANBAN_RISK.rows["cards.move"].immediate = undefined; // เซิร์ฟเวอร์มีคำสั่งเดียว จอเก่าแสดงสอง
    const no1 = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { idem });
    KANBAN_RISK.rows["cards.move"].immediate = imm;
    const yes1 = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: [...CMDS].reverse() }, { idem: `${idem}-2` });
    const yes2 = await hit(staff, "PUT", `connections/${G.id}/immediate`, { enabled: true, commands: CMDS });
    const same = await hit(boss, "PUT", "immediate/kanban", { enabled: true, commands: CMDS }, { idem });
    chk("S2.3", "ตรงกัน (ลำดับไม่มีผล) = เปิดได้ · 409 ไม่ถูกเก็บเป็นคำตอบซ้ำ", no1.status === 409 && yes1.status === 200 && yes2.status === 200 && same.status === 200, [no1, yes1, yes2, same]);
    const down = [await hit(staff, "PUT", `connections/${G.id}/immediate`, { enabled: false }), await hit(boss, "PUT", "immediate/kanban", { enabled: false })];
    chk("S2.4", "ปิดไม่ต้องส่งรายการ", down.every((r) => r.status === 200), down);
    await setLevel("AUTO");
  });

  // ═══ S-4 ทางย้อนเดิม ═══
  await section("S4", async () => {
    const G = await connect(WORK);
    const { undoAction } = (await import("@/lib/ai/secretary/actions" as string)) as Any;
    const route = (await import("@/app/api/mobile/secretary/log/[id]/undo/route" as string)) as Any;
    const old = async (id: string, body: unknown = {}) => { const res = (await route.POST(new Request("http://qc.local/x", { method: "POST", headers: { authorization: `Bearer ${staff}`, "x-tenant-id": T, "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) })) as Response; return { status: res.status, ...((await res.json()) as Any) }; };
    const logOf = async (pid: string) => (await P.aiActionLog.findFirst({ where: { proposalId: pid, kind: "kanban.cards.create" } })).id as string;
    const a = await create(G.tk, B, `ทางเดิม ${rand}`);
    await person(S(a).entity.id);
    const id = await logOf(S(a).actionId);
    const [r1, r2] = [await undoAction(conv, id), await old(id)];
    const still = await statusOf(a);
    const r3 = await old(id, { confirmChanged: true });
    chk("S4.1", "งานที่ AI ทำทันทีและมีคนทำต่อ: ปุ่มย้อนเดิม (บริการ + เส้นมือถือ) ต้องรับทราบก่อนเหมือนกัน", r1.ok === false && r1.needsConfirm === true && r2.ok === false && r2.needsConfirm === true && still === "ACTIVE" && r3.ok === true && (await statusOf(a)) === "ARCHIVED", [r1, r2, still, r3]);
    const t = `คนยืนยันเอง ${rand}`;
    const pid = await offer(() => create(G.tk, B, t));
    await executeProposal(seat, { tenantId: T }, pid, { userId: WORK.userId });
    const card = await P.kanbanCard.findFirst({ where: { tenantId: T, title: t } });
    await person(card.id);
    const r4 = await old(await logOf(pid));
    chk("S4.2", "ตัวเทียบ: ใบที่คนยืนยันเอง = พฤติกรรมเดิมของปุ่มย้อน", r4.ok === true, r4);
    const src = readFileSync("src/lib/ai/secretary/server-actions.ts", "utf8");
    chk("S4.3", "เส้นเว็บส่งช่องรับทราบต่อให้ด่านเดียวกัน", /secUndoLogAction\(logId: string, confirmChanged/.test(src) && /undoAction\(w\.conv, logId, undefined, \{ confirmChanged/.test(src), src.match(/secUndoLogAction[\s\S]{0,260}/)?.[0]);
  });

  // ═══ S-6 ═══
  await section("S6", async () => {
    const G = await connect(WORK);
    const breakAfter = (id: string) => { const o = kop(id); const h = o.handler; o.handler = async (c: Any) => { await h(c); throw new Error("connect ETIMEDOUT แจ้งเตือน"); }; return () => { o.handler = h; }; };
    const a = await create(G.tk, B, `เก็บแล้วล้ม ${rand}`);
    let fix = breakAfter("cards.archive");
    const u = await hit(staff, "POST", "actions/undo", { ids: [S(a).actionId] });
    fix();
    const row = await listed(S(a).actionId);
    chk("S6.1", "เก็บการ์ดแล้วแจ้งเตือนล้ม: บอกว่าย้อนแล้ว และรายการเป็น \"ย้อนแล้ว\"", u.status === 200 && u.data.undone === 1 && (await statusOf(a)) === "ARCHIVED" && row?.state === "undone" && row.undoable === false, [u, row]);
    const c = await mkCard("ย้ายกลับแล้วล้ม", B.todo);
    const mv = await move(G.tk, c.id, B.doing);
    fix = breakAfter("cards.move");
    const u2 = await hit(staff, "POST", "actions/undo", { ids: [S(mv).actionId] });
    fix();
    chk("S6.2", "ย้ายกลับแล้วล้มทีหลัง: เหมือนกัน", u2.data?.undone === 1 && (await colOf(c.id)) === B.todo && (await listed(S(mv).actionId))?.state === "undone", [u2]);
    const d = await create(G.tk, B, `ล้มก่อนเก็บ ${rand}`);
    const op = kop("cards.archive"), h = op.handler;
    op.handler = async () => { throw new Error("connect ETIMEDOUT"); };
    const u3 = await hit(staff, "POST", "actions/undo", { ids: [S(d).actionId] });
    op.handler = h;
    chk("S6.3", "ตัวเทียบ: ล้มก่อนเก็บ = 409 ลองใหม่ได้ รายการยังย้อนได้ · ข้อความไม่ฟันธงว่าไม่มีอะไรเกิดขึ้น", u3.status === 409 && (await statusOf(d)) === "ACTIVE" && (await listed(S(d).actionId))?.undoable === true && !/Nothing was undone/.test(u3.text), u3);
    await P.kanbanCard.update({ where: { id: S(d).entity.id }, data: { status: "ARCHIVED" } });
    const gone = await listed(S(d).actionId);
    chk("S6.4", "การ์ดถูกคนเก็บเองแล้ว: รายการไม่บอกว่ายังย้อนได้ และบอกเหตุ", gone?.undoable === false && /คลัง/.test(gone.undoNote ?? ""), gone);
    const [x, y] = [await create(G.tk, B, `ปน ก ${rand}`), await create(G.tk, B, `ปน ข ${rand}`)];
    await person(S(x).entity.id);
    await P.aiProposal.update({ where: { id: S(y).actionId }, data: { resultNote: null } });
    const mix = await hit(staff, "POST", "actions/undo", { ids: [S(x).actionId, S(y).actionId] });
    chk("S6.5", "ใบหนึ่งต้องรับทราบ อีกใบให้ลองใหม่: ได้ผลรายใบครบ ไม่ถูก 409 กลืน", mix.status === 200 && mix.data.items.find((i: Any) => i.id === S(x).actionId)?.needsConfirm === true && mix.data.items.find((i: Any) => i.id === S(y).actionId)?.retry === true, mix);
  });

  await section("S7", async () => {
    const me = await mkUser("pages", "STAFF", EDIT);
    await P.membership.update({ where: { id: me.membershipId }, data: { acceptedAt: new Date(Date.now() - 100 * 24 * H) } });
    const t = await tok(me);
    const g: Any[] = [];
    for (let i = 0; i < 5; i++) g.push(await connect(me, { immediateAt: null, createdAt: new Date(Date.now() - (i + 1) * 24 * H) }));
    const p1 = await hit(t, "GET", "connections?take=2");
    await hit(t, "POST", `connections/${g[1].id}/revoke`, {}); // ใบท้ายหน้าแรกถูกตัดก่อนเปิดหน้าถัดไป
    const p2 = await hit(t, "GET", `connections?take=2&cursor=${encodeURIComponent(p1.data?.nextCursor)}`);
    const p3 = await hit(t, "GET", `connections?take=2&cursor=${encodeURIComponent(p2.data?.nextCursor)}`);
    const ids = (p: Any) => (p.data?.items ?? []).map((i: Any) => i.id).join();
    chk("S7.1", "ใบท้ายหน้าถูกตัดระหว่างเลื่อน: หน้าถัดไปยังต่อถูกที่ ไม่หายไม่ซ้ำ", ids(p1) === [g[0].id, g[1].id].join() && ids(p2) === [g[2].id, g[3].id].join() && ids(p3) === g[4].id && p3.data.nextCursor === null, [ids(p1), ids(p2), ids(p3)]);
    const early = await connect(me);
    await sleep(1100);
    const keep = CMDS.map((c) => { const r = KANBAN_RISK.rows[c.slice(7)]; const was = r.immediate; r.immediate = { ...was, since: new Date().toISOString() }; return () => { r.immediate = was; }; });
    await sleep(50);
    const it = (await hit(t, "GET", "connections?take=100")).data?.items?.find((i: Any) => i.id === early.id);
    const one = KANBAN_RISK.rows["cards.create"];
    one.immediate = { ...one.immediate, since: "2026-01-01T00:00:00Z" };
    const half = (await hit(t, "GET", "connections?take=100")).data?.items?.find((i: Any) => i.id === early.id);
    keep.forEach((f) => f());
    chk("S7.2", "เปิดไว้ก่อนทุกคำสั่ง: ไม่แสดงว่าทำทันทีอยู่ แต่บอกว่าเปิดไว้และรอยืนยันคำสั่งใหม่ · ตัวเทียบ: ยินยอมบางคำสั่งแล้ว = ทำทันทีอยู่", it?.immediate === false && it.switchedOn === true && it.needsRenewal === true && it.newCommands?.length === 2 && half?.immediate === true && half.newCommands?.map((c: Any) => c.id).join() === "kanban.cards.move", [it, half]);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R7");
