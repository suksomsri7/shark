// QC — รอบแก้ B2-R9 · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md หัวข้อ B2-R9 (ข้อ 1–7)
// ร้านชั่วคราวของตัวเอง ลบเมื่อจบ
process.env.SHARK_AI_MOCK = "1";
process.env.LEKA_OAUTH_ORIGIN = "http://127.0.0.1:3999";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
type Any = import("./qc-immediate-lib.mjs").Any;
const { P, makeRunner, openShop, appDoor, beforeClaim } = await import("./qc-immediate-lib.mjs");
const { readFileSync } = await import("node:fs");
const { chk, section, end } = makeRunner("R9", "qc-b2-r9");
const H = 3600_000;

let q: Awaited<ReturnType<typeof openShop>> | null = null;
try {
  q = await openShop("qc-r9");
  const { rand, TAG, T, SYS, OWNER, WORK, EDIT, KANBAN_RISK, board, mkCard, connect, S, isDone, pending, create, move, cardsNamed, colOf, setLevel, ready } = q;
  const { tok, hit } = await appDoor(TAG, T);
  const { rejectProposal } = (await import("@/lib/ai/proposals" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const cards = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const { moveCard } = (await import("@/lib/modules/kanban/moves" as string)) as Any;
  const conv = { tenantId: T, actor: aiMemberActor(T, WORK.userId, { role: "STAFF", unitAccess: ["*"], permissions: EDIT }) };
  const byHand = { tenantId: T, systemId: SYS, actorUserId: OWNER.userId, actor: { userId: OWNER.userId, role: "OWNER", unitAccess: ["*"], permissions: {} } };
  const byRule = { ...byHand, actorUserId: null, automation: { ruleId: "r" } };
  const B = await board("งาน", "TENANT", [WORK]);
  const [boss, staff] = await Promise.all([OWNER, WORK].map(tok));
  await setLevel("AUTO");
  ready(true);
  const undo = (ids: string[]) => hit(staff, "POST", "actions/undo", { ids });
  const bucket = async (g: Any) => ((await P.chatRateBucket.findMany({ where: { key: { startsWith: `mcpauto:g:${g.id}:m` } } })) as Any[]).reduce((n, r) => n + r.count, 0);
  let k = 0;
  const key = () => ({ idempotency_key: `ก${++k}${rand}` });
  const refuse = async (title: string) => { const G = await connect(WORK); await setLevel("DRAFT"); const o = await create(G.tk, B, title); await setLevel("AUTO"); await rejectProposal(conv, S(o).proposalId); };

  await section("1", async () => {
    const t = `ชนคำปฏิเสธ ${rand}`;
    await refuse(t);
    const G = await connect(WORK);
    const n0 = await bucket(G);
    const r = [await create(G.tk, B, t, key()), await create(G.tk, B, t, key()), await create(G.tk, B, t, key())];
    const n1 = await bucket(G);
    await P.chatRateBucket.updateMany({ where: { key: { startsWith: `mcpauto:g:${G.id}:m` } }, data: { count: 20 } });
    const full = await create(G.tk, B, `งานปกติ ${rand}`);
    chk("1.1", "คำขอที่ชนคำปฏิเสธถูกนับในเพดาน · เพดานเต็มแล้วงานอื่นก็ต้องรอคน", (await Promise.all(r.map(pending))).every(Boolean) && n1 - n0 === 3 && (await pending(full)), [n0, n1, full]);
    // ลำดับ: สวิตช์ปิดหรือเพดานเต็ม = ไม่ต้องแตะกองคำตัดสิน
    const src = readFileSync("src/lib/ai/immediate.ts", "utf8");
    const at = src.slice(src.indexOf("async function attempt("));
    chk("1.2", "เทียบกองคำตัดสินหลังตรวจสวิตช์และหลังนับเพดาน ก่อนเข้าธุรกรรมที่จอง", at.indexOf("await live(p, op, systemId)") < at.indexOf("checkRateLimitDbMany(") && at.indexOf("checkRateLimitDbMany(") < at.indexOf("await decidedByPerson(") && at.indexOf("await decidedByPerson(") < at.indexOf("claim: () =>"));
  });

  await section("2", async () => {
    const G = await connect(WORK);
    const t = `คนเก็บเอง ${rand}`;
    const a = await create(G.tk, B, t);
    await cards.archiveCard(byHand, S(a).entity.id);
    const a2 = await create(G.tk, B, t, { description: "แก้คำ", ...key() });
    chk("2.1", "AI สร้าง → คนเก็บเข้าคลังเองบนบอร์ด = ปฏิเสธการสร้าง", isDone(a) && (await pending(a2)) && (await cardsNamed(t)) === 1, a2);
    const c = await mkCard("คนย้ายกลับ", B.todo);
    const m = await move(G.tk, c.id, B.doing);
    await moveCard(byHand, { cardId: c.id, toColumnId: B.todo });
    const m2 = await move(G.tk, c.id, B.doing, key());
    chk("2.2", "AI ย้าย → คนลากกลับคอลัมน์เดิมเอง = ปฏิเสธการย้าย", isDone(m) && (await pending(m2)) && (await colOf(c.id)) === B.todo, m2);
    const wipe = () => P.aiProposal.deleteMany({ where: { tenantId: T, status: "PENDING" } });
    await wipe();

    const t2 = `คนทำต่อปกติ ${rand}`;
    const b = await create(G.tk, B, t2);
    await moveCard(byHand, { cardId: S(b).entity.id, toColumnId: B.doing });
    const b2 = await create(G.tk, B, t2, key());
    const d = await mkCard("เดินหน้า", B.todo);
    const e1 = await move(G.tk, d.id, B.doing);
    await moveCard(byHand, { cardId: d.id, toColumnId: B.done });
    await moveCard(byHand, { cardId: d.id, toColumnId: B.doing });
    const back = await move(G.tk, d.id, B.todo);
    const again = await move(G.tk, d.id, B.doing, key());
    chk("2.3", "ตัวเทียบ: คนลากการ์ดไปคอลัมน์ถัดไปตามงาน ไม่ใช่คำปฏิเสธการสร้าง · ย้ายเดินหน้าไม่ใช่คำปฏิเสธการย้าย", isDone(b2) && isDone(e1) && isDone(back) && isDone(again), [b2, e1, back, again]);
    const t3 = `กฎเก็บ ${rand}`;
    const f = await create(G.tk, B, t3);
    await cards.archiveCard(byRule, S(f).entity.id);
    const g = await mkCard("กฎย้ายกลับ", B.todo);
    await move(G.tk, g.id, B.doing);
    await moveCard(byRule, { cardId: g.id, toColumnId: B.todo });
    const free = [await create(G.tk, B, t3, key()), await move(G.tk, g.id, B.doing, key())];
    const t4 = `กู้คืนแล้ว ${rand}`;
    const h = await create(G.tk, B, t4);
    await cards.archiveCard(byHand, S(h).entity.id);
    await cards.restoreCard(byHand, S(h).entity.id);
    const h2 = await create(G.tk, B, t4, key());
    await P.kanbanCard.update({ where: { id: S(a).entity.id }, data: { archivedAt: new Date(Date.now() - 49 * H) } });
    const late = await create(G.tk, B, t, { description: "แก้คำ", ...key() });
    chk("2.4", "ตัวเทียบ: กฎเป็นผู้เก็บ/ย้ายกลับ · คนเก็บแล้วกู้คืน · เก็บเกินสองวัน = ไม่นับ", free.every(isDone) && isDone(h2) && isDone(late), [free, h2, late]);
  });

  await section("3", async () => {
    const G = await connect(WORK);
    const c = await mkCard("ข้อความย้าย", B.todo);
    const same = { idempotency_key: `ย${rand}` };
    const m = await move(G.tk, c.id, B.doing, same);
    await undo([S(m).actionId]);
    const r = await move(G.tk, c.id, B.doing, same);
    const text = r.result?.content?.[0]?.text ?? "";
    chk("3.1", "งานย้ายที่ถูกย้อน กุญแจเดิม: ให้ถามคนในร้านก่อน ไม่ชวนส่งกุญแจใหม่", S(r).done === false && /ถามคนในร้านก่อน/.test(text) && /ask/i.test(text) && !/idempotency_key/.test(text), text);
  });

  await section("5", async () => {
    const rows = ["cards.create", "cards.move"].map((id) => KANBAN_RISK.rows[id]);
    const was = rows.map((r) => r.immediate);
    await setLevel("AUTO");
    await new Promise((r) => setTimeout(r, 1100));
    rows.forEach((r) => { r.immediate = { ...r.immediate, since: new Date().toISOString() }; });
    await new Promise((r) => setTimeout(r, 50));
    const get = async () => (await hit(boss, "GET", "immediate")).data?.items?.find((x: Any) => x.module === "kanban");
    const all = await get();
    rows[0]!.immediate = was[0];
    const one = await get();
    rows.forEach((r, i) => { r.immediate = was[i]; });
    chk("5.1", "ไม่เคยยินยอมคำสั่งใดเลย: ธงเดียว = เปิดใหม่ (ไม่ใช่สองปุ่ม) · ยินยอมบางคำสั่ง: ธงเดียว = ยืนยันคำสั่งใหม่", all?.needsReopen === true && all.needsRenewal === false && !!all.reason && one?.needsReopen === false && one.needsRenewal === true, [all, one]);
  });

  await section("7", async () => {
    const t = `อักขระแฝง ${rand}`;
    await refuse(t);
    const G = await connect(WORK);
    const marks = ["‎", "‏", "‪", "‮", "⁦", "⁩", "️"];
    const bad: string[] = [];
    for (const m of marks) if (!(await pending(await create(G.tk, B, `${m}อักขระ${m}แฝง ${rand}`, key())))) bad.push(m.codePointAt(0)!.toString(16));
    chk("7.1", "อักขระคุมทิศทางและตัวเลือกรูปอักขระในชื่อไม่ทำให้หลุด", bad.length === 0, bad);
    const far = [await hit(staff, "GET", "actions?cursor=999999999999999.x"), await hit(staff, "GET", "actions?cursor=99999999999999.x"), await hit(staff, "GET", "actions?cursor=9999999999999.x")];
    chk("7.2", "cursor ที่เวลาเกินจริง = หน้าว่าง ไม่ใช่ error · 13 หลักยังใช้ได้", far.every((r) => r.status === 200) && far[0]!.data.items.length === 0 && far[1]!.data.items.length === 0 && far[2]!.data.items.length > 0, far.map((r) => [r.status, r.data?.items?.length]));
    const t2 = `ย้อนสวน ${rand}`;
    const a = await create(G.tk, B, t2);
    const race = await beforeClaim(() => undo([S(a).actionId]), () => create(G.tk, B, t2, key()));
    chk("7.3", "คนกดย้อนหลัง AI ผ่านการเทียบแล้วกำลังจะจอง: ในธุรกรรมเห็นการย้อน ไม่สร้างซ้ำ", race.hit === 1 && (await pending(race.r)) && (await cardsNamed(t2)) === 1, race);
    const t3 = `เก็บสวน ${rand}`;
    const b = await create(G.tk, B, t3);
    const race2 = await beforeClaim(() => cards.archiveCard(byHand, S(b).entity.id), () => create(G.tk, B, t3, key()));
    chk("7.4", "คนเก็บการ์ดเข้าคลังสวน: เหมือนกัน", race2.hit === 1 && (await pending(race2.r)) && (await cardsNamed(t3)) === 1, race2);
  });

  await section("4", async () => {
    const [log, room, th, en] = ["app/(app)/secretary/settings/log.tsx", "src/components/secretary/RoomView.tsx", "src/i18n/th.ts", "src/i18n/en.ts"].map((f) => readFileSync(`apps/mobile/${f}`, "utf8"));
    chk("4.1", "แอป: ยืนยันครั้งที่สองเป็นแผ่นแยก คำปุ่มต่างจากครั้งแรก และกันแตะซ้ำ ทั้งสองจอ (ซอร์ส — จอจริงยังไม่ได้ลอง)", [log!, room!].every((s) => /<ConfirmSheet testID="sec-(log|room)-undo-(confirm|changed)"/.test(s) && /sec\.undo\.anyway/.test(s) && /TAP_GAP_MS/.test(s)) && [th!, en!].every((s) => /"sec\.undo\.anyway"/.test(s) && /"sec\.undo\.changed"/.test(s)));
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-")).slice(0, 2).join(" ")}` : String(e));
} finally {
  if (q) { const c = await q.cleanup(); chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", c.ok, c.left); }
  await P.$disconnect();
}
end("QC B2-R9");
