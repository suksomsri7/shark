// QC — ผลของข้อเสนอขาย/แผนเมื่อฐานสะดุดกลางทาง (FOLLOW2 รอบแก้ 2 · 2 ม.ค. 2027) · ต่อจากหมวด 18 ของ qc-ai-proposal-branch-gaps
//   A ทางเว็บจริง (`confirmProposalAction` `confirmPlanAction`): ใบ/แผนที่ไม่ทราบผล ห้ามมีคำตอบใดชวนเสนอใหม่
//   B แผน: เขียน/อ่านสถานะท้ายแผนล้ม = คืนผลจริงของแต่ละขั้น ไม่โยน
//   C ตัวเก็บตกรายชั่วโมงของใบขาย · D ไม่เขียนทับผลที่ปิดแล้ว · E จองใบแล้วคำตอบหาย · F ข้อความเหตุ
// ร้านชั่วคราวของตัวเอง (slug `qc-aifol2-`) ลบเมื่อจบ · session ปลอมแบบ qc-mcp-platform
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-ai-sale-recovery (ฐาน QC เท่านั้น)
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-sale-recovery"); // 🔴 กัน prod
const { createRequire } = await import("node:module");
const { resolve: resolvePath } = await import("node:path");
const { AsyncLocalStorage } = await import("node:async_hooks");
const SESSION = { tenantId: "", userId: "u-owner" };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
putModule(resolvePath(import.meta.dirname, "..", "src/lib/core/context.ts"), {
  requireTenant: async () => ({ user: { id: SESSION.userId, email: "qc@example.com", name: "QC" }, memberships: [], active: { tenantId: SESSION.tenantId, userId: SESSION.userId, tenant: { id: SESSION.tenantId, name: "QC", status: "ACTIVE" }, role: "OWNER", unitAccess: ["*"], permissions: {} } }),
  requireAuth: async () => ({ user: { id: SESSION.userId }, memberships: [], active: null }),
  requireMembership: async () => ({}),
  getAuth: async () => null,
});
putModule(nreq.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: <T,>(f: T) => f });

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const actorMod = await import("@/lib/ai/actor");
const props = await import("@/lib/ai/proposals");
const plans = await import("@/lib/ai/plans");
const web = await import("@/lib/ai/actions");
const owner$ = await import("@/lib/ai/conversation-owner");
const { getAccess } = await import("@/lib/ai/secretary/access");
const { settleStuckImmediate } = await import("@/lib/ai/immediate-outcome");
const sys = await import("@/lib/modules/system/service");
const pos = await import("@/lib/modules/pos/service");

type J = Record<string, unknown>;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "") => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ได้: ${(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 900)}`}`);
};
const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
let seq = 0;
const tag = () => `RC${String(++seq).padStart(3, "0")}X`;
const OWNER = { role: "OWNER" as const, unitAccess: ["*"], permissions: {} };
const tids: string[] = [];
const RAW = /QC:|Connection|terminated|prisma/i;
const INVITE = /เสนอใหม่อีกครั้ง|ลองใหม่|สั่งใหม่ได้|สั่งใหม่อีกครั้ง/;

/** ร้านหนึ่งร้าน: สาขาขาย + ผูก POS + คลินิก */
async function openShop(no: number) {
  const t = await prisma.tenant.create({ data: { name: `QC AIFOL2 ${no}`, slug: `qc-aifol2-${no}-${stamp}` } });
  tids.push(t.id);
  const mk = (type: "SHOP" | "CLINIC", name: string) => prisma.businessUnit.create({ data: { tenantId: t.id, type, name, slug: `af2-${type.toLowerCase()}-${stamp}-${no}` } });
  const shop = await mk("SHOP", "หน้าร้าน"), clinic = await mk("CLINIC", "คลินิก");
  const ps = (await sys.createSystem(t.id, "POS", "POS")) as { id: string };
  await sys.linkUnit(t.id, ps.id, shop.id);
  const actor = actorMod.aiMemberActor(t.id, "u-owner", OWNER);
  const access = await getAccess(t.id);
  const conv = async () => (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: t.id, actor }), tenantId: t.id, title: "qc" } })).id;
  const sale = (n: string, satang: number): J => ({ lines: [{ name: n, qty: 1, unitPriceSatang: satang }], payType: "CASH", unitName: shop.name });
  const patient = (name: string) => ({ kind: "clinic_create_patient", payload: { name, phone: "1", unitName: clinic.name } as J });
  return {
    tid: t.id, shop, posId: ps.id, conv, sale, patient,
    offer: async (satang = 92000) => {
      const n = tag(), cv = await conv();
      const text = await tools.runTool({ tenantId: t.id, actor, access, conversationId: cv }, "pos_create_sale", sale(n, satang));
      const row = await prisma.aiProposal.findFirst({ where: { tenantId: t.id, conversationId: cv }, select: { id: true } });
      if (!row) throw new Error(`เสนอบิลไม่ได้: ${text}`);
      return { n, pid: row.id };
    },
    plan: async (steps: { kind: string; payload: J }[]) => {
      const cv = await conv();
      const text = await tools.runTool({ tenantId: t.id, actor, access, conversationId: cv }, "propose_plan", { title: "แผน", steps: steps.map((y) => ({ summary: "คำของผู้ช่วย", ...y })) });
      const row = await prisma.aiPlan.findFirst({ where: { tenantId: t.id, conversationId: cv }, select: { id: true } });
      if (!row) throw new Error(`เสนอแผนไม่ได้: ${text}`);
      return row.id;
    },
    bills: async (n: string) => prisma.posSale.count({ where: { tenantId: t.id, lines: { some: { name: n } } } }),
    patients: (name: string) => prisma.patientRecord.count({ where: { tenantId: t.id, name } }),
  };
}

// ── จำลองฐานสะดุด ──
const ext = prisma as unknown as { $extends: (x: unknown) => unknown };
const realExt = ext.$extends;
type Hit = { model: string; op: string; args: J; data: J };
/** ตอนเรียกผ่าน tenantDb: `when` คืน "before" = โยนก่อนถึงฐาน · "after" = ฐานทำแล้วแต่คำตอบหาย · ฟังก์ชัน = ทำสิ่งนั้นก่อนแล้วปล่อยผ่าน */
const withDb = async <T,>(when: (h: Hit, hits: number) => "before" | "after" | (() => Promise<unknown>) | null, fn: () => Promise<T>): Promise<{ v: T | null; threw: string; hits: number }> => {
  let hits = 0;
  ext.$extends = function (x: unknown) {
    const db = realExt.call(prisma, x) as Record<string | symbol, unknown>;
    return new Proxy(db, { get: (q, k) => {
      const model = Reflect.get(q, k) as Record<string | symbol, unknown>;
      if (k !== "aiProposal" && k !== "aiPlan") return model;
      return new Proxy(model, { get: (m, op) => {
        const real = m[op];
        if (typeof real !== "function") return real;
        return async (args: J) => {
          const act = when({ model: String(k), op: String(op), args, data: (args?.data ?? {}) as J }, hits);
          const call = () => (real as (a: unknown) => Promise<unknown>).call(m, args);
          if (!act) return call();
          hits += 1;
          if (typeof act === "function") { await act(); return call(); }
          if (act === "after") await call();
          throw new Error("QC: Connection terminated unexpectedly");
        };
      } });
    } });
  };
  try { return { v: await fn(), threw: "", hits }; } catch (e) { return { v: null, threw: String(e), hits }; } finally { ext.$extends = realExt; }
};
const tx$ = prisma as unknown as { $transaction: (...a: unknown[]) => Promise<unknown> };
const realTx = tx$.$transaction;
const sale$ = prisma.posSale as unknown as { findUnique: (a: unknown) => Promise<unknown> };
const realSale = sale$.findUnique;
const inside = new AsyncLocalStorage<true>();
/** บิล `n`: after = ลงแล้วแต่การเชื่อมต่อขาด · before = ไม่ถึงฐาน · blind = ค้นบิลไม่ได้ตลอด */
const cut = async <T,>(n: string, how: "after" | "before", blind: boolean, fn: () => Promise<T>): Promise<T> => {
  let done = false;
  tx$.$transaction = async (...a: unknown[]) => {
    if (!inside.getStore() || done) return realTx.apply(prisma, a);
    if (how === "before") { done = true; throw new Error("QC: Connection terminated unexpectedly"); }
    const v = await realTx.apply(prisma, a);
    if ((await prisma.posSaleLine.count({ where: { name: n } })) > 0) { done = true; throw new Error("QC: Connection terminated unexpectedly"); }
    return v;
  };
  if (blind) sale$.findUnique = async () => { throw new Error("QC: ฐานยังต่อไม่ติด"); };
  try { return await inside.run(true, fn); } finally { tx$.$transaction = realTx; sale$.findUnique = realSale; }
};
const rowOf = (id: string) => prisma.aiProposal.findUniqueOrThrow({ where: { id }, select: { status: true, resultNote: true } });
const age = (id: string, minutes: number) => prisma.aiProposal.update({ where: { id }, data: { executedAt: new Date(Date.now() - minutes * 60_000) } });
const logs = (id: string) => prisma.aiActionLog.count({ where: { proposalId: id } });
const sweep = () => settleStuckImmediate(new Date());

try {
  const S = await openShop(1);
  SESSION.tenantId = S.tid;
  const ctx = { tenantId: S.tid };
  const press = (pid: string) => props.executeProposal(OWNER, ctx, pid, { userId: "u-owner", confirm2x: true });
  const unsure = (s: string | undefined) => !!s && s.includes("ไม่ทราบผล") && s.includes("อย่าสั่งใหม่") && !INVITE.test(s) && !RAW.test(s);
  /** ใบที่จบแบบไม่ทราบผล (บิลลงแล้วหรือไม่ลงก็ได้) */
  const unknown = async (how: "after" | "before") => { const o = await S.offer(); const r = await cut(o.n, how, true, () => press(o.pid)); return { ...o, r }; };
  /** ใบค้าง EXECUTED ไม่มีบันทึกผล */
  const stuck = async (billed: boolean) => { const o = await S.offer(); if (billed) await press(o.pid); await prisma.aiProposal.update({ where: { id: o.pid }, data: { status: "EXECUTED", resultNote: null, executedAt: new Date() } }); return o; };
  const billOf = (pid: string, satang: number, sourceId: string, tenant = S) => pos.createSale({ tenantId: tenant.tid, unitId: tenant.shop.id, systemId: tenant.posId, sourceModule: "AI", sourceId, idempotencyKey: `ai-${pid}`, lines: [{ name: tag(), qty: 1, unitPriceSatang: satang }], payMethods: [{ type: "CASH", amountSatang: satang }] });

  console.log("── A ทางเว็บ ──");
  {
    const o = await S.offer();
    const first = await cut(o.n, "after", true, () => web.confirmProposalAction(o.pid));
    const second = await web.confirmProposalAction(o.pid), reject = await web.rejectProposalAction(o.pid);
    chk("RC-A1", "ไม่ทราบผล แล้วกดซ้ำ/คนที่สองกด/กดตีกลับบนเว็บ = บอกผลจริงของใบ ไม่ชวนเสนอใหม่ · บิลเดียว", unsure(first.note) && !second.ok && second.closed === true && unsure(second.note) && unsure(reject.note) && (await S.bills(o.n)) === 1, [first, second, reject]);
    const k = await stuck(true);
    const s2 = await web.confirmProposalAction(k.pid);
    chk("RC-A2", "ใบค้างไม่มีบันทึกผล = ให้ตรวจที่รายการจริงก่อน ไม่บอกว่าทำแล้ว/ไม่ชวนเสนอใหม่", !s2.ok && s2.note.includes("ตรวจที่รายการจริง") && !INVITE.test(s2.note) && (await S.bills(k.n)) === 1, s2);
    const f = await props.createProposal(ctx, { conversationId: await S.conv(), kind: "kanban_create_board", summary: "บอร์ด", payload: { name: "ก" } });
    await press(f.id);
    const s3 = await web.confirmProposalAction(f.id);
    chk("RC-A3", "ใบที่ล้มจริง = กดซ้ำเห็นเหตุจริงของใบ", !s3.ok && s3.note.includes("ยังไม่ได้เปิดระบบบอร์ดงาน"), s3);
    const o4 = await S.offer();
    const w4 = await withDb((h) => (h.model === "aiProposal" && h.op === "findFirst" && JSON.stringify(h.args.select) === '{"status":true}' ? "before" : null), () => cut(o4.n, "after", true, () => web.confirmProposalAction(o4.pid)));
    chk("RC-A4", "กดแล้วไม่ทราบผล และอ่านสถานะใบต่อไม่ได้ = ยังได้คำตอบไม่ทราบผล ไม่ใช่ \"ลองใหม่\"", w4.hits === 1 && w4.threw === "" && unsure(w4.v?.note), w4);
    const o5 = await S.offer();
    const ok5 = await web.confirmProposalAction(o5.pid), again5 = await web.confirmProposalAction(o5.pid);
    chk("RC-A5", "[คุม] ใบสำเร็จ: กดซ้ำบอกว่าทำไปแล้ว บิลเดียว", ok5.ok && !again5.ok && again5.note.includes("ทำไปแล้ว") && (await S.bills(o5.n)) === 1, [ok5, again5]);
  }

  console.log("── B แผน ──");
  {
    const planStatus = async (id: string) => (await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
    const go = (id: string) => plans.executePlan(OWNER, ctx, id, { userId: "u-owner", confirm2x: true });
    const ends = (h: Hit) => h.model === "aiPlan" && (h.data.status === "DONE" || h.data.status === "FAILED");
    let [n, p] = [tag(), tag()];
    let id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }, S.patient(p)]);
    let w = await withDb((h) => (ends(h) ? "before" : null), () => go(id));
    const again = await withDb(() => null, () => go(id)), webAgain = await web.confirmPlanAction(id);
    chk("RC-B1", "ทำครบแต่เขียนสถานะแผนไม่ได้เลย = ไม่โยน คืนผลจริงทุกขั้น · กดซ้ำไม่ได้บิลที่สอง ไม่ชวนสั่งใหม่", w.hits >= 1 && w.threw === "" && w.v?.ok === true && w.v.doneCount === 2 && w.v.results.length === 2 && again.v?.ok === false && !webAgain.ok && !INVITE.test(webAgain.note) && webAgain.note.includes("ตรวจที่รายการจริง") && (await S.bills(n)) === 1 && (await S.patients(p)) === 1, [w, again, webAgain]);
    [n, p] = [tag(), tag()];
    id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }, S.patient(p)]);
    w = await withDb((h, hits) => (ends(h) && hits === 0 ? "before" : null), () => go(id));
    chk("RC-B2", "เขียนสถานะแผนล้มครั้งแรก = ลองซ้ำจนได้ DONE", w.hits === 1 && w.v?.ok === true && (await planStatus(id)) === "DONE", [w, await planStatus(id)]);
    [n, p] = [tag(), tag()];
    const q = tag();
    id = await S.plan([S.patient(p), { kind: "pos_create_sale", payload: S.sale(n, 92000) }, S.patient(q)]);
    const w3 = await withDb((h) => (h.model === "aiPlan" && h.op === "findFirst" && JSON.stringify(h.args.select) === '{"status":true}' ? "before" : null), () => cut(n, "after", true, () => web.confirmPlanAction(id)));
    const s3 = await web.confirmPlanAction(id);
    const tells = (t: string | undefined) => unsure(t) && /ขั้นที่ 1 ทำแล้ว/.test(t!) && t!.includes("ขั้นที่ 3") && t!.includes("อย่าสั่งแผนเดิมทั้งชุด");
    chk("RC-B3", "ขั้นขายไม่ทราบผล และอ่านสถานะแผนต่อไม่ได้ = บอกผลจริง ขั้นไหนทำแล้ว ขั้นไหนยัง อย่าสั่งทั้งชุดใหม่ · กดซ้ำได้คำตอบเดียวกัน", w3.hits === 1 && w3.threw === "" && tells(w3.v?.note) && !s3.ok && tells(s3.note) && (await S.bills(n)) === 1 && (await S.patients(p)) === 1 && (await S.patients(q)) === 0, [w3, s3]);
    p = tag();
    id = await S.plan([S.patient(p), { kind: "kanban_create_board", payload: { name: "ก" } }, S.patient(tag())]);
    const r4 = await go(id), last = r4.results.at(-1)?.note ?? "";
    chk("RC-B4", "ขั้นกลางล้มด้วยเหตุชัด = ข้อความของขั้นนั้นบอกเหตุ + ขั้นที่ทำแล้ว + ให้สั่งเฉพาะขั้นที่ยังไม่ทำ", !r4.ok && r4.doneCount === 1 && last.startsWith("ยังไม่ได้เปิดระบบบอร์ดงาน") && /ขั้นที่ 1 ทำแล้ว/.test(last) && last.includes("สั่งเฉพาะขั้น"), r4);
    id = await S.plan([{ kind: "kanban_create_board", payload: { name: "ก" } }, S.patient(tag())]);
    const r5 = await go(id);
    chk("RC-B5", "[คุม] ขั้นแรกล้มด้วยเหตุชัด (ยังไม่มีขั้นไหนทำ) = ข้อความเหตุเดิมทุกตัวอักษร", !r5.ok && r5.doneCount === 0 && r5.results[0]?.note === "ยังไม่ได้เปิดระบบบอร์ดงาน (Kanban)", r5);
    n = tag();
    id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }]);
    const claim = (h: Hit) => h.model === "aiPlan" && h.data.status === "RUNNING";
    let w6 = await withDb((h) => (claim(h) ? "after" : null), () => go(id));
    chk("RC-B6", "จองแผนสำเร็จแต่คำตอบหาย = ไม่โยน ไม่บอกให้กดใหม่/สั่งใหม่ ไม่มีบิล", w6.hits === 1 && w6.threw === "" && w6.v?.ok === false && (w6.v.note ?? "").includes("ยังไม่ทราบสถานะ") && !INVITE.test(w6.v.note ?? "") && (await S.bills(n)) === 0, w6);
    n = tag();
    id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }]);
    w6 = await withDb((h) => (claim(h) ? "before" : null), () => go(id));
    const r7 = await go(id);
    chk("RC-B7", "[คุม] จองแผนไม่ถึงฐาน = บอกว่ายังไม่ได้ทำสักขั้น กดแผนเดิมได้บิลเดียว", w6.threw === "" && w6.v?.ok === false && (w6.v.note ?? "").includes("ยังไม่ได้ทำ") && r7.ok && (await S.bills(n)) === 1, [w6, r7]);
  }

  console.log("── C ตัวเก็บตก ──");
  {
    const T2 = await openShop(2);
    const late = await unknown("after"), none = await unknown("before"), young = await unknown("after"), youngStuck = await stuck(false);
    const voided = await stuck(true), other = await stuck(false), otherSum = await stuck(false), raced = await stuck(true), fake = await S.offer(), lost = await stuck(true);
    await prisma.posSale.updateMany({ where: { tenantId: S.tid, sourceId: voided.pid }, data: { status: "VOIDED" } });
    await billOf(other.pid, 92000, "ใบอื่น");
    await billOf(otherSum.pid, 500, otherSum.pid);
    await prisma.aiActionLog.deleteMany({ where: { proposalId: lost.pid } }); // โพรเซสตายก่อนลงบันทึกการกระทำ
    const fakeNote = `จำนวนของ "${late.r.note}" ต้องมากกว่า 0`;
    await prisma.aiProposal.update({ where: { id: fake.pid }, data: { status: "FAILED", resultNote: fakeNote } });
    // ร้านสองมีใบค้างไม่มีบิล · ร้านหนึ่งมีบิลที่ใช้รหัสใบของร้านสอง (ยอดและ sourceId ตรงทุกอย่าง)
    const two = await T2.offer();
    await prisma.aiProposal.update({ where: { id: two.pid }, data: { status: "EXECUTED" } });
    await billOf(two.pid, 92000, two.pid);
    for (const x of [late, none, voided, other, otherSum, raced, fake, two, lost]) await age(x.pid, 20);
    for (const x of [young, youngStuck]) await age(x.pid, 10);
    const before = { young: await rowOf(young.pid), youngStuck: await rowOf(youngStuck.pid) };
    sale$.findUnique = async (a: unknown) => { if (JSON.stringify(a).includes(raced.pid)) await prisma.aiProposal.update({ where: { id: raced.pid }, data: { resultNote: "ปิดโดยโพรเซสอื่น" } }); return realSale.call(prisma.posSale, a); };
    try { await sweep(); } finally { sale$.findUnique = realSale; }
    const receipt = async (pid: string) => String((await prisma.posSale.findFirst({ where: { tenantId: S.tid, sourceId: pid }, select: { receiptNo: true } }))?.receiptNo);
    let r = await rowOf(late.pid);
    chk("RC-C1", "ใบ FAILED ไม่ทราบผล ที่บิลลงแล้ว = กลายเป็นสำเร็จพร้อมเลขใบเสร็จ · มีบันทึกการกระทำ 1 แถว", unsure(late.r.note) && r.status === "EXECUTED" && (r.resultNote ?? "").includes(await receipt(late.pid)) && (await logs(late.pid)) === 1, [late.r, r, await logs(late.pid)]);
    r = await rowOf(none.pid);
    chk("RC-C2", "ใบ FAILED ไม่ทราบผล ที่ไม่มีบิลหลังพ้นระยะ = ยืนยันว่าไม่ได้เปิดบิล สั่งใหม่ได้", unsure(none.r.note) && r.status === "FAILED" && (r.resultNote ?? "").includes("ไม่ได้เปิดบิล") && (r.resultNote ?? "").includes("สั่งใหม่ได้") && (await logs(none.pid)) === 0, [none.r, r]);
    chk("RC-C3", "ยังไม่พ้น 15 นาที = ไม่แตะ (ทั้งใบค้างและใบไม่ทราบผล)", JSON.stringify([await rowOf(young.pid), await rowOf(youngStuck.pid)]) === JSON.stringify([before.young, before.youngStuck]), [await rowOf(young.pid), await rowOf(youngStuck.pid)]);
    r = await rowOf(two.pid);
    chk("RC-C4", "สองร้านไม่ปนกัน: บิลของร้านหนึ่งที่ใช้รหัสใบของร้านสอง ไม่ทำให้ใบของร้านสองสำเร็จ", r.status === "FAILED" && (r.resultNote ?? "").includes("ไม่ได้เปิดบิล"), r);
    r = await rowOf(voided.pid);
    chk("RC-C5", "บิลถูกยกเลิกไปแล้ว = สำเร็จ และบอกว่าเคยเปิดบิลแล้วถูกยกเลิก · ไม่ลงบันทึกซ้ำ", r.status === "EXECUTED" && (r.resultNote ?? "").includes("เคยเปิดบิล") && (r.resultNote ?? "").includes("ถูกยกเลิก") && (await logs(voided.pid)) === 1, [r, await logs(voided.pid)]);
    const odd = [await rowOf(other.pid), await rowOf(otherSum.pid)];
    chk("RC-C6", "บิลของคีย์นี้ไม่ตรงใบ (ที่มา หรือยอด) = ไม่ทราบผล ให้ตรวจก่อน ไม่ใช่สำเร็จ และไม่ใช่ \"สั่งใหม่ได้\"", odd.every((x) => x.status === "FAILED" && (x.resultNote ?? "").includes("ไม่ทราบผล") && (x.resultNote ?? "").includes("ตรวจที่รายการจริง") && !INVITE.test(x.resultNote ?? "")), odd);
    chk("RC-C7", "ใบถูกปิดระหว่างตัวเก็บตกอ่านกับเขียน = ไม่ทับ", (await rowOf(raced.pid)).resultNote === "ปิดโดยโพรเซสอื่น", await rowOf(raced.pid));
    chk("RC-C8", "ใบที่ล้มด้วยเหตุอื่น แม้ชื่อสินค้ามีคำว่าไม่ทราบผล = ไม่แตะ", (await rowOf(fake.pid)).resultNote === fakeNote, await rowOf(fake.pid));
    chk("RC-C9", "ใบค้างที่ยังไม่มีบันทึกการกระทำ = ลงให้ 1 แถว", (await rowOf(lost.pid)).status === "EXECUTED" && (await logs(lost.pid)) === 1, [await rowOf(lost.pid), await logs(lost.pid)]);
    const all = [late, none, voided, other, otherSum, raced, fake, two, lost, young, youngStuck];
    const shot = async () => JSON.stringify([await Promise.all(all.map((x) => rowOf(x.pid))), await Promise.all(all.map((x) => logs(x.pid)))]);
    const one = await shot();
    await sweep();
    chk("RC-C10", "รันตัวเก็บตกสองรอบ = ผลเท่าเดิม", one === (await shot()), [one, await shot()]);
    const live = await S.offer();
    await billOf(live.pid, 92000, "ใบอื่น");
    const lr = await cut(live.n, "before", false, () => press(live.pid));
    chk("RC-C11", "ทางสด: พบบิลยอดเท่ากันแต่ที่มาไม่ใช่ใบนี้ = ไม่ทราบผล", !lr.ok && unsure(lr.note), lr);
  }

  console.log("── D ไม่ทับผลที่ปิดแล้ว ──");
  {
    const put = (pid: string, data: { status?: "FAILED"; resultNote: string }) => () => prisma.aiProposal.update({ where: { id: pid }, data });
    const o = await S.offer();
    const w = await withDb((h, hits) => (h.model === "aiProposal" && typeof h.data.resultNote === "string" && hits === 0 ? put(o.pid, { resultNote: "ตัวเก็บตกปิดแล้ว" }) : null), () => press(o.pid));
    const f = await props.createProposal(ctx, { conversationId: await S.conv(), kind: "kanban_create_board", summary: "บอร์ด", payload: { name: "ก" } });
    const w2 = await withDb((h, hits) => (h.model === "aiProposal" && h.data.status === "FAILED" && hits === 0 ? put(f.id, { resultNote: "ตัวเก็บตกปิดแล้ว" }) : null), () => press(f.id));
    const [r1, r2] = [await rowOf(o.pid), await rowOf(f.id)];
    chk("RC-D1", "โพรเซสเดิมเขียนผลทีหลังตัวเก็บตก (สำเร็จ/ล้ม) = ไม่ทับ", w.hits === 1 && w2.hits === 1 && w.threw === "" && w2.threw === "" && r1.resultNote === "ตัวเก็บตกปิดแล้ว" && r2.resultNote === "ตัวเก็บตกปิดแล้ว" && r2.status === "EXECUTED", [w, w2, r1, r2]);
  }

  console.log("── E จองใบแล้วคำตอบหาย ──");
  {
    const claim = (h: Hit) => h.model === "aiProposal" && h.data.status === "EXECUTED";
    const o = await S.offer();
    const w = await withDb((h) => (claim(h) ? "after" : null), () => press(o.pid));
    const again = await press(o.pid);
    chk("RC-E1", "จองใบลงฐานแล้วแต่คำตอบหาย = บอกว่ายังไม่ทราบสถานะ อย่าเพิ่งสั่งใหม่ (ไม่ใช่ \"ยังไม่ได้ทำ กดใบเดิม\") · ไม่มีบิล", w.hits === 1 && w.threw === "" && w.v?.ok === false && w.v.note.includes("ยังไม่ทราบสถานะ") && w.v.note.includes("อย่าเพิ่งสั่งใหม่") && !again.ok && (await S.bills(o.n)) === 0, [w, again]);
    await age(o.pid, 20);
    await sweep();
    const r = await rowOf(o.pid);
    chk("RC-E2", "ใบนั้นพ้นระยะ = ตัวเก็บตกบอกว่าไม่ได้เปิดบิล สั่งใหม่ได้", r.status === "FAILED" && (r.resultNote ?? "").includes("สั่งใหม่ได้"), r);
    const o2 = await S.offer();
    const w2 = await withDb((h) => (claim(h) ? "before" : null), () => press(o2.pid));
    const ok = await press(o2.pid);
    chk("RC-E3", "[คุม] จองใบไม่ถึงฐาน (ใบยังรอ) = กดใบเดิมใหม่ได้ บิลเดียว", w2.threw === "" && w2.v?.ok === false && w2.v.note.includes("ยังไม่ได้ทำรายการ") && ok.ok && (await S.bills(o2.n)) === 1, [w2, ok]);
  }

  console.log("── F ข้อความเหตุ ──");
  {
    const long = props.failNote("pos_create_sale", new Error(`จำนวนของ "${"ก".repeat(500)}" ต้องมากกว่า 0`));
    const mixed = props.failNote("pos_create_sale", Object.assign(new Error('\nInvalid `prisma.customer.findFirst()` invocation: value "กาแฟ"'), { name: "PrismaClientKnownRequestError" }));
    chk("RC-F1", "เหตุก่อนเปิดบิลที่ยาว = ตัดความยาว ยังเห็นเหตุจริง · ข้อความดิบที่มีคำไทยปน = ไม่หลุด", long.startsWith('จำนวนของ "ก') && [...long].length <= 300 && !RAW.test(mixed) && mixed.includes("ยังไม่ได้เปิดบิล"), [long.slice(0, 80), long.length, mixed]);
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 900)}` : String(e));
} finally {
  ext.$extends = realExt; tx$.$transaction = realTx; sale$.findUnique = realSale;
  await new Promise((ok) => setTimeout(ok, 3000)); // การระบายคิวของบิลท้าย ๆ
  for (const own of tids) {
    const tables = (await prisma.$queryRaw<{ t: string }[]>`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`).map((r) => r.t).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
    const left = async () => (await prisma.$queryRawUnsafe<{ t: string }[]>(`SELECT * FROM (${tables.map((n) => `SELECT '${n}' AS t, count(*) AS n FROM "${n}" WHERE "tenantId" = $1`).join(" UNION ALL ")}) x WHERE n > 0`, own)).map((r) => r.t);
    let rest = await left();
    for (let round = 0; round < 8 && rest.length > 0; round++) {
      for (const n of rest) await prisma.$executeRawUnsafe(`DELETE FROM "${n}" WHERE "tenantId" = $1`, own).catch(() => undefined);
      rest = await left();
    }
    const gone = await prisma.tenant.delete({ where: { id: own } }).then(() => true, () => false);
    chk(`RC-0.${tids.indexOf(own) + 1}`, "เก็บกวาดร้านทดสอบครบ", rest.length === 0 && gone, rest.join(","));
  }
  await prisma.$disconnect();
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC AI sale recovery =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, failed: failed.map((c) => c.id) })}`);
process.exit(failed.length > 0 ? 1 : 0);
