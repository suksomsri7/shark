// QC — ผลของข้อเสนอขาย/แผนเมื่อฐานสะดุดกลางทาง (FOLLOW2 รอบแก้ 2 · 2 ม.ค. 2027) · ต่อจากหมวด 18 ของ qc-ai-proposal-branch-gaps
//   A ทางเว็บจริง (`confirmProposalAction` `confirmPlanAction`): ใบ/แผนที่ไม่ทราบผล ห้ามมีคำตอบใดชวนเสนอใหม่
//   B แผน: เขียน/อ่านสถานะท้ายแผนล้ม = คืนผลจริงของแต่ละขั้น ไม่โยน
//   G กดซ้ำทางแอป (`executePlan` `executeProposal` ตรง ๆ แบบที่ route ของแอปเรียก) · H ชุดข้อเสนอ · I แผนที่ขั้นถูกแก้ระหว่างทำ · J ข้อความดิบตอนอ่านย้อนหลัง · K กดพร้อมกัน/ส่วนลดสมาชิก
//   L แผนที่ไม่พบ/มองไม่เห็น · M แข่งกันตอนหมดอายุ/ตอนจองใบ · N ไม่ทราบผลในรอบเดียวกันของชุด · O เหตุล้มละเอียดเฉพาะคนที่ยืนยันงานชนิดนั้นได้ (รอบแก้ 4)
//   P ถ้อยคำของใบลูกเมื่อใบที่กันอยู่ปนกัน · Q แพ้ในชุดหลังผู้ชนะทำเสร็จ · R ตีกลับใบที่เลยเวลา (รอบแก้ 5)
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
const SESSION: { tenantId: string; userId: string; role: string; permissions: Record<string, unknown> } = { tenantId: "", userId: "u-owner", role: "OWNER", permissions: {} };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
putModule(resolvePath(import.meta.dirname, "..", "src/lib/core/context.ts"), {
  requireTenant: async () => ({ user: { id: SESSION.userId, email: "qc@example.com", name: "QC" }, memberships: [], active: { tenantId: SESSION.tenantId, userId: SESSION.userId, tenant: { id: SESSION.tenantId, name: "QC", status: "ACTIVE" }, role: SESSION.role, unitAccess: ["*"], permissions: SESSION.permissions } }),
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
    offer: async (satang = 92000, more: J = {}) => {
      const n = tag(), cv = await conv();
      const text = await tools.runTool({ tenantId: t.id, actor, access, conversationId: cv }, "pos_create_sale", { ...sale(n, satang), ...more });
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
      if (k !== "aiProposal" && k !== "aiPlan" && k !== "patientRecord") return model;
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

  const go = (id: string) => plans.executePlan(OWNER, ctx, id, { userId: "u-owner", confirm2x: true });
  const planSet = (id: string, data: J) => prisma.aiPlan.update({ where: { id }, data: data as never });
  const planRow = async (id: string) => { const r = await prisma.aiPlan.findUniqueOrThrow({ where: { id }, select: { status: true, stepsJson: true } }); return { status: r.status, steps: r.stepsJson as unknown as { status: string; summary: string; note?: string }[] }; };
  /** ข้อความที่จอของแอปแสดงเมื่อไม่สำเร็จ (ApprovalCard.tsx: note ของขั้นที่ล้ม → note ของแผน → คำสำรองของแอป) */
  const appSays = (r: { results?: { ok: boolean; note: string }[]; note?: string }) => r.results?.find((x) => x.ok === false)?.note || r.note || "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";
  const wait = (s: string) => /อย่า(เพิ่ง)?สั่ง/.test(s) && !INVITE.test(s) && !RAW.test(s);

  console.log("── G กดซ้ำทางแอป ──");
  {
    let [n, p] = [tag(), tag()];
    let id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }, S.patient(p)]);
    const first = await go(id), done = await go(id);
    chk("RC-G1", "แผนทำครบแล้ว กดซ้ำ = บอกว่าทำไปแล้ว ไม่ใช่คำสำรอง \"ลองใหม่\" · บิลเดียว", first.ok && !done.ok && done.doneCount === 0 && appSays(done).includes("ทำไปแล้ว") && !INVITE.test(appSays(done)) && (await S.bills(n)) === 1, done);
    await planSet(id, { status: "RUNNING" });
    const running = await go(id);
    chk("RC-G2", "แผนกำลังทำ/ค้าง RUNNING กดซ้ำ = บอกว่ากำลังทำอยู่ อย่าเพิ่งสั่งใหม่ · บิลเดียว", !running.ok && appSays(running).includes("กำลังทำอยู่") && wait(appSays(running)) && (await S.bills(n)) === 1, running);
    [n, p] = [tag(), tag()];
    id = await S.plan([S.patient(p), { kind: "pos_create_sale", payload: S.sale(n, 92000) }, S.patient(tag())]);
    await cut(n, "after", true, () => go(id));
    const unk = await go(id), unkWeb = await web.confirmPlanAction(id);
    chk("RC-G3", "แผนจบแบบไม่ทราบผล กดซ้ำ = ไม่ทราบผล ขั้นไหนทำแล้ว/ยัง อย่าสั่งทั้งชุดใหม่ · เว็บได้ข้อความเดียวกัน · บิลเดียว", unsure(appSays(unk)) && appSays(unk).includes("920") && /ขั้นที่ 1 ทำแล้ว/.test(appSays(unk)) && appSays(unk).includes("อย่าสั่งแผนเดิมทั้งชุด") && unkWeb.note === appSays(unk) && unkWeb.closed === true && (await S.bills(n)) === 1, [unk, unkWeb]);
    id = await S.plan([S.patient(tag()), { kind: "kanban_create_board", payload: { name: "ก" } }, S.patient(tag())]);
    await go(id);
    const sure = await go(id), sureWeb = await web.confirmPlanAction(id);
    chk("RC-G4", "แผนล้มด้วยเหตุชัด กดซ้ำ = เหตุจริง + ขั้นที่ทำแล้ว + ให้สั่งเฉพาะขั้นที่ยังไม่ทำ · เว็บเหมือนกัน", appSays(sure).includes("ยังไม่ได้เปิดระบบบอร์ดงาน") && /ขั้นที่ 1 ทำแล้ว/.test(appSays(sure)) && appSays(sure).includes("สั่งเฉพาะขั้นที่ยังไม่ทำ") && sureWeb.note === appSays(sure), [sure, sureWeb]);
    id = await S.plan([S.patient(tag())]);
    const lost = await withDb((h, hits) => (h.model === "aiPlan" && h.data.status === "RUNNING" && hits === 0 ? () => planSet(id, { status: "RUNNING" }) : null), () => go(id));
    chk("RC-G5", "อีกคนจองแผนไปก่อนพอดี (แพ้ตอนจอง) = บอกว่ากำลังทำอยู่ อย่าเพิ่งสั่งใหม่", lost.hits === 1 && lost.threw === "" && !lost.v!.ok && appSays(lost.v!).includes("กำลังทำอยู่") && wait(appSays(lost.v!)), lost);
    id = await S.plan([S.patient(tag())]);
    await planSet(id, { status: "REJECTED" });
    const rej = await go(id);
    id = await S.plan([S.patient(tag())]);
    await planSet(id, { expiresAt: new Date(Date.now() - 1000) });
    const exp = await go(id), exp2 = await go(id);
    chk("RC-G6", "แผนถูกตีกลับ/หมดอายุ (ครั้งแรกและกดซ้ำ) = บอกตามจริงว่าไม่มีอะไรเปลี่ยน", appSays(rej).includes("ตีกลับ") && [exp, exp2].every((x) => appSays(x).includes("หมดอายุ") && appSays(x).includes("ไม่มีอะไรเปลี่ยน")), [rej, exp, exp2]);
    const u = await unknown("after"), u2 = await press(u.pid), k = await stuck(true), k2 = await press(k.pid), kWeb = await web.confirmProposalAction(k.pid);
    chk("RC-G7", "ใบเดี่ยวไม่ทราบผล / ค้างไม่มีบันทึกผล กดซ้ำทางแอป = ยังไม่ทราบผล อย่าเพิ่งสั่งใหม่ · เว็บเหมือนกัน · บิลเดียว", unsure(u2.note) && u2.note.includes("920") && k2.note.includes("ยังไม่ทราบผล") && k2.note.includes("ตรวจที่รายการจริง") && wait(k2.note) && kWeb.note === k2.note && (await S.bills(u.n)) === 1 && (await S.bills(k.n)) === 1, [u2, k2, kWeb]);
    const f = await props.createProposal(ctx, { conversationId: await S.conv(), kind: "kanban_create_board", summary: "บอร์ด", payload: { name: "ก" } });
    await press(f.id);
    const ok8 = await S.offer();
    await press(ok8.pid);
    const [f2, d2] = [await press(f.id), await press(ok8.pid)];
    chk("RC-G8", "[คุม] ใบเดี่ยวล้มด้วยเหตุชัด = เหตุจริง · ใบสำเร็จ = บอกว่าทำไปแล้ว", !f2.ok && f2.note.includes("ยังไม่ได้เปิดระบบบอร์ดงาน") && !d2.ok && d2.note.includes("ทำไปแล้ว") && !d2.note.includes("ไม่ทราบผล"), [f2, d2]);
    const tw = await S.offer();
    await prisma.aiProposal.update({ where: { id: tw.pid }, data: { status: "EXPIRED", resultNote: "ทำไปแล้วจากคำขอเดียวกัน" } });
    const [tA, tW] = [await press(tw.pid), await web.confirmProposalAction(tw.pid)];
    chk("RC-G10", "ใบที่ถูกปิดเพราะใบคู่แฝดทำไปแล้ว (EXPIRED มีบันทึก) = บอกเหตุนั้น ไม่ชวนเสนอใหม่", [tA, tW].every((x) => !x.ok && x.note.includes("ทำไปแล้ว") && !INVITE.test(x.note)), [tA, tW]);
    await prisma.aiProposal.update({ where: { id: tw.pid }, data: { resultNote: "STALE" } });
    const st = await press(tw.pid);
    chk("RC-G11", "[คุม] EXPIRED ที่บันทึกเป็นรหัสภายใน = ข้อความหมดอายุ ไม่เห็นรหัส", st.note.includes("หมดอายุ") && !st.note.includes("STALE"), st);
    const c9 = await unknown("after");
    const conv9 = (await prisma.aiProposal.findUniqueOrThrow({ where: { id: c9.pid }, select: { conversationId: true } })).conversationId;
    await prisma.aiRoom.create({ data: { tenantId: S.tid, conversationId: conv9, title: "qc", startedById: "u-owner", closedAt: new Date() } });
    const r9 = await press(c9.pid);
    chk("RC-G9", "ใบไม่ทราบผลในห้องงานที่ปิดไปแล้ว = ยังบอกว่าไม่ทราบผล ไม่ใช่ \"เปิดห้องใหม่แล้วสั่งอีกครั้ง\"", unsure(r9.note), r9);
  }

  console.log("── H ชุดข้อเสนอ ──");
  {
    const M2 = { role: "MANAGER" as const, unitAccess: ["*"], permissions: {} };
    const conv2 = async () => (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: S.tid, actor: actorMod.aiMemberActor(S.tid, "u-mgr", M2) }), tenantId: S.tid, title: "qc" } })).id;
    /** ชุดสามใบ: 1 จบไปก่อนตาม `first` · 2 ขึ้นกับใบ 1 · 3 อิสระ */
    const batch = async (first: { status: "EXECUTED" | "FAILED"; resultNote: string | null }, firstConv: string, cv: string) => {
      const bid = `qcb-${tag()}`, names = [tag(), tag(), tag()], ids: string[] = [];
      for (const [i, name] of names.entries()) ids.push((await props.createProposal(ctx, { conversationId: i === 0 ? firstConv : cv, kind: "clinic_create_patient", summary: `ผู้ป่วย ${name}`, payload: { ...S.patient(name).payload, _fence: { batch: { id: bid, title: "ชุด", index: i + 1, count: 3, ...(i === 1 ? { dependsOn: [1] } : {}) } } } })).id);
      await prisma.aiProposal.update({ where: { id: ids[0]! }, data: { ...first, executedAt: new Date() } });
      return { bid, names, ids };
    };
    const run = async (b: { bid: string; names: string[]; ids: string[] }, m: typeof OWNER | typeof M2 = OWNER, userId = "u-owner") => {
      const r = await props.executeProposalBatch(m, ctx, b.bid, { userId, confirm2x: true });
      const at = (i: number) => r.items.find((x) => x.index === i);
      return { r, one: at(1), two: at(2), made: [await S.patients(b.names[1]!), await S.patients(b.names[2]!)], st2: (await rowOf(b.ids[1]!)).status };
    };
    const a = await S.conv();
    const h1 = await run(await batch({ status: "EXECUTED", resultNote: null }, a, a));
    chk("RC-H1", "ใบ 1 จองแล้วไม่มีผล = ยังไม่ทราบผล (ไม่ใช่ \"ทำไปแล้ว\") · ใบที่ขึ้นกับมันไม่ถูกทำและยังรอ · ใบอิสระทำ · ทั้งชุดไม่ใช่สำเร็จ", h1.one?.ok === false && h1.one.skipped === true && h1.one.note.includes("ไม่ทราบผล") && h1.two?.dependencySkipped === true && JSON.stringify(h1.two.blockedBy) === "[1]" && h1.two.note.includes("ไม่ทราบผล") && h1.st2 === "PENDING" && JSON.stringify(h1.made) === "[0,1]" && !h1.r.ok && h1.r.note.includes("ไม่ทราบผล 1"), h1);
    const h2 = await run(await batch({ status: "EXECUTED", resultNote: "เพิ่มผู้ป่วยแล้ว" }, a, a));
    chk("RC-H2", "[คุม] ใบ 1 สำเร็จมีบันทึกผล = ข้าม (ทำไปแล้ว) ใบที่ขึ้นกับมันทำต่อ", h2.one?.ok === true && h2.one.note === "ทำไปแล้ว" && h2.two?.ok === true && JSON.stringify(h2.made) === "[1,1]" && h2.r.ok, h2);
    const h3 = await run(await batch({ status: "FAILED", resultNote: "ลงมือแล้วไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่" }, a, a));
    chk("RC-H3", "ใบ 1 FAILED แบบไม่ทราบผล = บอกว่าไม่ทราบผล ไม่ใช่แค่ \"ปิดไปแล้ว\" · ใบที่ขึ้นกับมันไม่ถูกทำ", h3.one?.ok === false && h3.one.note.includes("ไม่ทราบผล") && h3.two?.dependencySkipped === true && JSON.stringify(h3.made) === "[0,1]", h3);
    const mine = await conv2();
    const h4 = await run(await batch({ status: "EXECUTED", resultNote: null }, a, mine), M2, "u-mgr"), h5 = await run(await batch({ status: "EXECUTED", resultNote: "เพิ่มผู้ป่วยแล้ว" }, a, mine), M2, "u-mgr");
    chk("RC-H4", "ใบ 1 ที่คนกดมองไม่เห็นและไม่มีผล = ใบที่ขึ้นกับมันไม่ถูกทำ (ไม่คืนใบ 1) · [คุม] มีผล = ทำต่อ", h4.one === undefined && h4.two?.dependencySkipped === true && JSON.stringify(h4.made) === "[0,1]" && h5.one === undefined && h5.two?.ok === true && JSON.stringify(h5.made) === "[1,1]", [h4, h5]);
  }

  console.log("── I ขั้นของแผนถูกแก้ระหว่างทำ ──");
  {
    const ends = (h: Hit) => h.model === "aiPlan" && h.op === "updateMany" && h.data.status === "FAILED";
    const masked = (id: string) => async () => planSet(id, { stepsJson: (await planRow(id)).steps.map((s) => ({ ...s, summary: "[ลบแล้ว]" })) });
    let n = tag();
    let id = await S.plan([S.patient(tag()), { kind: "pos_create_sale", payload: S.sale(n, 92000) }]);
    const w = await withDb((h, hits) => (ends(h) && hits === 0 ? masked(id) : null), () => cut(n, "after", true, () => go(id)));
    const row = await planRow(id), again = appSays(await go(id)), againWeb = (await web.confirmPlanAction(id)).note;
    chk("RC-I1", "ขั้นถูกแก้ (ลบข้อมูลตาม PDPA) ระหว่างทำ แล้วขั้นขายไม่ทราบผล = คำเตือนไม่ทราบผลยังอยู่ทั้งแอปและเว็บ · ค่าที่ลบไม่กลับมา", w.hits === 1 && row.status === "FAILED" && row.steps.every((s) => s.summary === "[ลบแล้ว]") && row.steps[1]?.note === "ลงมือแล้วไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่" && !JSON.stringify(row.steps.map((s) => s.note ?? "")).includes("920") && [again, againWeb].every((t) => t.includes("ไม่ทราบผล") && t.includes("อย่าสั่งแผนเดิมทั้งชุด") && t.includes("ขั้นที่ 2") && !INVITE.test(t)) && (await S.bills(n)) === 1, [w, row, again, againWeb]);
    id = await S.plan([S.patient(tag()), { kind: "kanban_create_board", payload: { name: "ก" } }]);
    await withDb((h, hits) => (ends(h) && hits === 0 ? masked(id) : null), () => go(id));
    const r2 = await planRow(id), a2 = appSays(await go(id));
    chk("RC-I2", "[คุม] แบบเดียวกันแต่ขั้นล้มด้วยเหตุชัด = ไม่เก็บเหตุ ไม่บอกว่าไม่ทราบผล · ยังบอกขั้นที่ทำแล้ว", r2.status === "FAILED" && r2.steps[1]?.note === undefined && !a2.includes("ไม่ทราบผล") && /ขั้นที่ 1 ทำแล้ว/.test(a2) && !INVITE.test(a2), [r2, a2]);
    n = tag();
    id = await S.plan([{ kind: "pos_create_sale", payload: S.sale(n, 92000) }]);
    const w3 = await withDb((h, hits) => (ends(h) && hits === 0 ? "after" : null), () => cut(n, "after", true, () => go(id)));
    const a3 = appSays(await go(id));
    chk("RC-I3", "เขียนผลแผนลงแล้วแต่คำตอบหาย (เขียนซ้ำเจอค่าของตัวเอง) = ยังเห็นยอดและสาขาที่ต้องตรวจ", w3.hits === 1 && unsure(a3) && a3.includes("920"), [w3, a3]);
  }

  console.log("── J ข้อความดิบตอนอ่านย้อนหลัง ──");
  {
    const p = tag();
    let id = await S.plan([S.patient(tag()), S.patient(p), S.patient(tag())]);
    const w = await withDb((h) => (h.model === "patientRecord" && h.op === "create" && JSON.stringify(h.data).includes(p) ? "before" : null), () => go(id));
    const says = [appSays(await go(id)), (await web.confirmPlanAction(id)).note, (await web.rejectPlanAction(id)).note];
    chk("RC-J1", "ขั้นที่ไม่ใช่ขายล้มด้วยข้อความดิบ → กดซ้ำทางแอป/เว็บ/ตีกลับ = ไม่เห็นข้อความดิบ ยังบอกขั้นที่ทำแล้วและอย่าสั่งทั้งชุด", w.hits === 1 && w.v?.ok === false && (await planRow(id)).steps[1]?.status === "FAILED" && says.every((t) => !RAW.test(t) && /ขั้นที่ 1 ทำแล้ว/.test(t) && wait(t)), [w, says]);
    const bad = 'Unique constraint failed: value "กาแฟ" Connection terminated';
    const long = `จำนวนของ "${"ก".repeat(600)}" ต้องมากกว่า 0`;
    const put = async (note: string) => {
      const pl = await S.plan(Array.from({ length: 8 }, () => S.patient(tag())));
      await planSet(pl, { status: "FAILED", stepsJson: (await planRow(pl)).steps.map((s, i) => ({ ...s, status: i < 6 ? "DONE" : i === 6 ? "FAILED" : "PENDING", ...(i === 6 ? { note } : {}) })) });
      const f = await props.createProposal(ctx, { conversationId: await S.conv(), kind: "kanban_create_board", summary: "บอร์ด", payload: { name: "ก" } });
      await prisma.aiProposal.update({ where: { id: f.id }, data: { status: "FAILED", resultNote: note } });
      return [appSays(await go(pl)), (await web.confirmPlanAction(pl)).note, (await press(f.id)).note, (await web.confirmProposalAction(f.id)).note];
    };
    const [raws, longs] = [await put(bad), await put(long)];
    chk("RC-J2", "ข้อความดิบที่มีคำไทยปน (แผนและใบเดี่ยว · แอปและเว็บ) = ไม่หลุด ให้ตรวจที่รายการจริง", raws.every((t) => !RAW.test(t) && !t.includes("กาแฟ") && !/[A-Za-z]{4}/.test(t) && t.includes("ตรวจที่รายการจริง")), raws);
    chk("RC-J3", "เหตุไทยที่ยาวมาก = เห็นต้นเหตุ ความยาวรวมไม่เกิน 300 ท้ายข้อความของแผนไม่ถูกตัด", longs.every((t) => t.includes('จำนวนของ "ก') && t.length <= 300) && longs.slice(0, 2).every((t) => t.endsWith("สั่งเฉพาะขั้นที่ยังไม่ทำ")), longs.map((t) => [t.length, t.slice(-60)]));
  }

  console.log("── K เสริม ──");
  {
    const o = await S.offer();
    const both = await Promise.all([press(o.pid), press(o.pid)]), lose = both.find((x) => !x.ok);
    chk("RC-K1", "สองคนกดใบขายใบเดียวพร้อมกัน = บิลเดียว · คนที่แพ้ไม่ถูกชวนสั่งใหม่", both.filter((x) => x.ok).length === 1 && !!lose && !INVITE.test(lose.note) && /อย่าเพิ่งสั่งใหม่|ทำไปแล้ว/.test(lose.note) && (await S.bills(o.n)) === 1, both);
    const mem = (await sys.createSystem(S.tid, "MEMBER", "สมาชิก")) as { id: string };
    await sys.linkUnit(S.tid, mem.id, S.shop.id);
    const tier = await prisma.memberTierDef.create({ data: { tenantId: S.tid, systemId: mem.id, key: `rc-${tag().toLowerCase()}`, name: "ทอง" } });
    await prisma.memberTierBenefit.create({ data: { tenantId: S.tid, tierDefId: tier.id, type: "DISCOUNT_PCT", config: { pct: 10 } } });
    const gold = await prisma.customer.create({ data: { tenantId: S.tid, memberSystemId: mem.id, memberCode: "RC-GOLD", name: "คุณทอง", tierDefId: tier.id } });
    const g = await S.offer(90000, { memberId: gold.id });
    const r = await cut(g.n, "after", true, () => press(g.pid));
    await age(g.pid, 20);
    await sweep();
    const [row, bill] = [await rowOf(g.pid), await prisma.posSale.findFirst({ where: { tenantId: S.tid, sourceId: g.pid }, select: { grandTotalSatang: true, receiptNo: true } })];
    chk("RC-K2", "ตัวเก็บตกกับใบขายที่ผูกสมาชิกระดับลด 10% = จับคู่ด้วยยอดสุทธิ 810 ได้บิลเดียว", unsure(r.note) && bill?.grandTotalSatang === 81000 && row.status === "EXECUTED" && (row.resultNote ?? "").includes("810.00") && (row.resultNote ?? "").includes(String(bill.receiptNo)) && (await S.bills(g.n)) === 1, [r, row, bill]);
  }
  type Who = { id: string; m: { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: J } };
  const boss: Who = { id: "u-owner", m: OWNER };
  const person = (id: string, role: "MANAGER" | "STAFF", permissions: J = {}): Who => ({ id, m: { role, unitAccess: ["*"], permissions } });
  const asWeb = async <T,>(w: Who, fn: () => Promise<T>): Promise<T> => {
    Object.assign(SESSION, { userId: w.id, role: w.m.role, permissions: w.m.permissions });
    try { return await fn(); } finally { Object.assign(SESSION, { userId: "u-owner", role: "OWNER", permissions: {} }); }
  };
  const pressBy = (w: Who, id: string) => props.executeProposal(w.m, ctx, id, { userId: w.id, confirm2x: true });
  const goBy = (w: Who, id: string) => plans.executePlan(w.m, ctx, id, { userId: w.id, confirm2x: true });
  const convOf = async (w: Who) => (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: S.tid, actor: actorMod.aiMemberActor(S.tid, w.id, w.m) }), tenantId: S.tid, title: "qc" } })).id;
  /** ห้องงานของเจ้าของที่มีสมาชิก */
  const room = async (members: { w: Who; seeHistory?: boolean }[]) => {
    const conversationId = await S.conv();
    const r = await prisma.aiRoom.create({ data: { tenantId: S.tid, conversationId, title: "qc", startedById: "u-owner" } });
    const add = (x: { w: Who; seeHistory?: boolean }) => prisma.aiRoomMember.create({ data: { tenantId: S.tid, roomId: r.id, userId: x.w.id, addedById: "u-owner", seeHistory: x.seeHistory ?? true } });
    for (const x of members) await add(x);
    return { conversationId, add, kick: (w: Who) => prisma.aiRoomMember.deleteMany({ where: { roomId: r.id, userId: w.id } }) };
  };
  const planIn = async (conversationId: string, steps = [S.patient(tag())]) => (await plans.createPlan(ctx, { conversationId, title: "แผน", steps: steps.map((s) => ({ ...s, summary: "ขั้น" })) as never })).id;

  console.log("── L แผนที่ไม่พบ/มองไม่เห็น ──");
  {
    const mgr = person("u-mgr", "MANAGER"), late = person("u-late", "MANAGER");
    const rm = await room([{ w: mgr }]);
    const name = tag();
    const done = await planIn(rm.conversationId, [S.patient(name)]), waiting = await planIn(rm.conversationId);
    const first = await goBy(mgr, done);
    await rm.kick(mgr);
    await rm.add({ w: late, seeHistory: false }); // เห็นห้อง แต่ไม่เห็นของก่อนถูกชวน
    const none = await goBy(mgr, "ไม่มีแผนนี้จริง");
    const app = [none, await goBy(mgr, done), await goBy(mgr, waiting), await goBy(late, done), await goBy(late, waiting)];
    const same = (xs: unknown[]) => new Set(xs.map((x) => JSON.stringify(x))).size === 1;
    chk("RC-L1", "ทำแผนไปแล้ว ถูกถอดจากห้อง กดซ้ำ · แผนที่ไม่มีจริง · แผนก่อนถูกชวน = คำตอบเดียวกันทุกตัวอักษร ไม่ชวนสั่งใหม่ ไม่บอกใบ้ว่ามีอยู่", first.ok && same(app) && appSays(none).includes("ไม่พบแผนนี้") && appSays(none).includes("ตรวจที่รายการจริง") && wait(appSays(none)) && (await S.patients(name)) === 1, [first, app]);
    const web5 = await asWeb(mgr, async () => [await web.confirmPlanAction("ไม่มีแผนนี้จริง"), await web.confirmPlanAction(done), await web.confirmPlanAction(waiting)]);
    web5.push(...(await asWeb(late, async () => [await web.confirmPlanAction(done), await web.confirmPlanAction(waiting)])));
    chk("RC-L2", "ทางเว็บ = ข้อความเดียวกับแอป และทุกช่องของคำตอบเหมือนกันหมด (รวมธงเอาการ์ดออก)", same(web5) && web5[0]!.note === appSays(none), web5);
  }

  console.log("── M แข่งกันตอนหมดอายุ/ตอนจอง ──");
  {
    const past = { expiresAt: new Date(Date.now() - 1000) };
    const shutP = (h: Hit, hits: number) => h.model === "aiProposal" && h.data.status === "EXPIRED" && hits === 0;
    const shutL = (h: Hit, hits: number) => h.model === "aiPlan" && h.data.status === "EXPIRED" && hits === 0;
    const setP = (id: string, data: J) => () => prisma.aiProposal.update({ where: { id }, data: data as never });
    const taken = { status: "EXECUTED", resultNote: null, executedAt: new Date() };
    const noAgain = (t: string | undefined) => !!t && !t.includes("หมดอายุ") && !/ลองสั่งใหม่|ให้เสนอใหม่/.test(t) && wait(t);
    const old = async () => { const o = await S.offer(); await setP(o.pid, past)(); return o.pid; };
    let id = await old();
    const a = await withDb((h, n) => (shutP(h, n) ? setP(id, taken) : null), () => press(id));
    id = await old();
    const b = await withDb((h, n) => (shutP(h, n) ? setP(id, taken) : null), () => web.confirmProposalAction(id));
    chk("RC-M1", "ใบเลยเวลา แต่อีกคนจองไปก่อนคำสั่งปิดใบพอดี = บอกว่ายังไม่ทราบผล อย่าเพิ่งสั่งใหม่ ไม่ใช่หมดอายุ · เว็บเหมือนกัน", [a, b].every((w) => w.hits === 1 && w.threw === "" && w.v?.ok === false && w.v.note.includes("ยังไม่ทราบผล") && noAgain(w.v.note)) && (b.v as J | null)?.closed === true, [a, b]);
    id = await old();
    const c = await withDb((h, n) => (shutP(h, n) ? setP(id, taken) : n > 0 && h.model === "aiProposal" && h.op === "findFirst" ? "before" : null), () => press(id));
    chk("RC-M2", "แบบเดียวกันแต่อ่านใบซ้ำไม่ได้ = ยังไม่ทราบสถานะ อย่าเพิ่งสั่งใหม่", c.hits === 2 && c.threw === "" && c.v?.note === props.CLAIM_UNSURE_NOTE, c);
    id = await old();
    const d = await withDb((h, n) => (shutP(h, n) ? setP(id, { status: "EXPIRED" }) : null), () => press(id));
    id = await old();
    const d2 = await press(id);
    chk("RC-M3", "[คุม] หมดอายุจริง (ปิดเอง · อีกคนปิดเป็นหมดอายุไปก่อน) = บอกว่าหมดอายุ", d.hits === 1 && [d.v!, d2].every((x) => !x.ok && x.note.includes("หมดอายุ")) && (await rowOf(id)).status === "EXPIRED", [d, d2]);
    const oldPlan = async () => { const p = await S.plan([S.patient(tag())]); await planSet(p, past); return p; };
    id = await oldPlan();
    const e = await withDb((h, n) => (shutL(h, n) ? () => planSet(id, { status: "RUNNING" }) : null), () => go(id));
    id = await oldPlan();
    const f = await withDb((h, n) => (shutL(h, n) ? () => planSet(id, { status: "RUNNING" }) : null), () => web.confirmPlanAction(id));
    id = await oldPlan();
    const g = await withDb((h, n) => (shutL(h, n) ? () => planSet(id, { status: "RUNNING" }) : n > 0 && h.model === "aiPlan" && h.op === "findFirst" ? "before" : null), () => go(id));
    chk("RC-M4", "แผนเลยเวลาแต่อีกคนจองไปก่อน = กำลังทำอยู่ อย่าเพิ่งสั่งใหม่ · เว็บเหมือนกัน · อ่านซ้ำไม่ได้ = ยังไม่ทราบสถานะ", [e, f].every((w) => w.hits === 1 && w.threw === "" && w.v?.ok === false && (w.v.note ?? "").includes("กำลังทำอยู่") && noAgain(w.v.note)) && (f.v as J | null)?.closed === true && g.hits === 2 && g.v?.note === props.CLAIM_UNSURE_NOTE, [e, f, g]);
    const take = (h: Hit, hits: number) => h.model === "aiProposal" && h.data.status === "EXECUTED" && hits === 0;
    const o = await S.offer(), o2 = await S.offer();
    const k = await withDb((h, n) => (take(h, n) ? setP(o.pid, taken) : null), () => press(o.pid));
    const k2 = await withDb((h, n) => (take(h, n) ? setP(o2.pid, taken) : null), () => web.confirmProposalAction(o2.pid));
    chk("RC-M5", "ใบเดี่ยวแพ้ตอนจองพอดี = ยังไม่ทราบผล อย่าเพิ่งสั่งใหม่ · ผู้แพ้ไม่เปิดบิล · เว็บเหมือนกัน", [k, k2].every((w) => w.hits === 1 && w.threw === "" && w.v?.ok === false && w.v.note.includes("ยังไม่ทราบผล") && noAgain(w.v.note)) && (await S.bills(o.n)) + (await S.bills(o2.n)) === 0, [k, k2]);
  }

  console.log("── N ไม่ทราบผลในรอบเดียวกันของชุด ──");
  {
    /** ชุดสามใบที่ยังรอทั้งหมด: 1 = `first` · 2 ขึ้นกับใบ 1 · 3 อิสระ */
    const batch = async (first: "sale" | "board") => {
      const bid = `qcb-${tag()}`, cv = await S.conv(), [n2, n3] = [tag(), tag()];
      const fence = (i: number) => ({ _fence: { batch: { id: bid, title: "ชุด", index: i, count: 3, ...(i === 2 ? { dependsOn: [1] } : {}) } } });
      const o = first === "sale" ? await S.offer() : null;
      if (o) {
        const was = (await prisma.aiProposal.findUniqueOrThrow({ where: { id: o.pid }, select: { payload: true } })).payload as J;
        await prisma.aiProposal.update({ where: { id: o.pid }, data: { payload: { ...was, ...fence(1) } as never } });
      }
      const one = o?.pid ?? (await props.createProposal(ctx, { conversationId: cv, kind: "kanban_create_board", summary: "บอร์ด", payload: { name: "ก", ...fence(1) } })).id;
      const mk = async (i: number, n: string) => (await props.createProposal(ctx, { conversationId: cv, kind: "clinic_create_patient", summary: `ผู้ป่วย ${n}`, payload: { ...S.patient(n).payload, ...fence(i) } })).id;
      return { bid, n: o?.n ?? "", one, two: await mk(2, n2), three: await mk(3, n3), n2, n3 };
    };
    type B = Awaited<ReturnType<typeof batch>>;
    const all = (b: B) => props.executeProposalBatch(OWNER, ctx, b.bid, { userId: "u-owner", confirm2x: true });
    const view = async (b: B, r: Awaited<ReturnType<typeof all>> | null) => ({ note: r?.note ?? "", ok: r?.ok, one: r?.items.find((i) => i.index === 1), two: r?.items.find((i) => i.index === 2), made: [await S.patients(b.n2), await S.patients(b.n3)], st2: (await rowOf(b.two)).status });
    type V = Awaited<ReturnType<typeof view>>;
    const exit = (t: string | undefined) => !!t && t.includes("ไม่ทราบผล") && t.includes("ตรวจผลของใบก่อนหน้าที่รายการจริง") && t.includes("กดยืนยันใบนี้ทีละใบ") && !t.includes("ยืนยันใหม่");
    const good = (v: V) => v.ok === false && v.note.includes("ยังไม่ทราบผล 1") && v.note.includes("อย่าเพิ่งสั่งใหม่") && !v.note.includes("ไม่สำเร็จ 1") && v.one?.ok === false && v.two?.dependencySkipped === true && exit(v.two.note) && v.st2 === "PENDING" && JSON.stringify(v.made) === "[0,1]";
    const b1 = await batch("sale");
    const v1 = await view(b1, await cut(b1.n, "after", true, () => all(b1)));
    chk("RC-N1", "ใบขายไม่ทราบผลในรอบนี้เอง = นับเป็นยังไม่ทราบผล มีคำเตือน · ใบลูกถูกกันและบอกทางออกจริง · ใบอิสระทำ · บิลเดียว", good(v1) && unsure(v1.one?.note) && (await S.bills(b1.n)) === 1, v1);
    const alone = await press(b1.two);
    chk("RC-N2", "ทางออกที่บอกใช้ได้จริง: กดใบลูกทีละใบแล้วทำได้", alone.ok && (await S.patients(b1.n2)) === 1, alone);
    const mine = (b: B) => (h: Hit) => h.model === "aiProposal" && h.data.status === "EXECUTED" && (h.args.where as J | undefined)?.id === b.one;
    const b3 = await batch("sale"), lost = await withDb((h, n) => (n === 0 && mine(b3)(h) ? () => prisma.aiProposal.update({ where: { id: b3.one }, data: { status: "EXECUTED", resultNote: null, executedAt: new Date() } }) : null), () => all(b3));
    const b4 = await batch("sale"), gone = await withDb((h, n) => (n === 0 && mine(b4)(h) ? "after" : null), () => all(b4));
    const [v3, v4] = [await view(b3, lost.v), await view(b4, gone.v)];
    chk("RC-N3", "ใบ 1 แพ้การจอง / จองแล้วคำตอบหาย ในรอบเดียวกัน = นับเป็นยังไม่ทราบผลเหมือนกัน · ไม่มีบิล", lost.hits === 1 && gone.hits === 1 && good(v3) && good(v4) && (await S.bills(b3.n)) + (await S.bills(b4.n)) === 0, [lost, v3, gone, v4]);
    const b5 = await batch("board"), v5 = await view(b5, await all(b5));
    chk("RC-N4", "[คุม] ใบ 1 ล้มด้วยเหตุชัด = นับว่าไม่สำเร็จ ไม่ใช่ไม่ทราบผล · ใบลูกบอกให้แก้ใบนั้นก่อน", v5.ok === false && v5.note.includes("ไม่สำเร็จ 1") && !v5.note.includes("ไม่ทราบผล") && v5.two?.dependencySkipped === true && v5.two.note.includes("ยังไม่สำเร็จ") && v5.two.note.includes("แก้รายการนั้นก่อน") && JSON.stringify(v5.made) === "[0,1]", v5);
    const b6 = await batch("board");
    const blind = await withDb((h) => (h.model === "aiProposal" && h.op === "findFirst" && (h.args.where as J).id === b6.one && !!h.args.select ? "before" : null), () => all(b6));
    const v6 = await view(b6, blind.v);
    chk("RC-N5", "อ่านผลของใบ 1 ซ้ำไม่ได้ = ถือว่ายังไม่ทราบผลไว้ก่อน ไม่โยน", blind.hits === 1 && blind.threw === "" && good(v6), [blind, v6]);
  }

  console.log("── O เหตุล้มละเอียด ──");
  {
    const why = "เบอร์ 081-234-5678 ของคุณสมชาย ถูกใช้กับผู้ป่วยคนอื่นแล้ว";
    const secret = /081|สมชาย|ผู้ป่วยคนอื่น/;
    const warn = "ลงมือแล้วไม่ทราบผล อาจเปิดบิลไปแล้ว — ตรวจหาบิลยอด 920.00 บาท ก่อน อย่าสั่งใหม่จนกว่าจะตรวจ";
    const closedP = async (cv: string, resultNote: string) => { const p = await props.createProposal(ctx, { conversationId: cv, kind: "clinic_create_patient", summary: "ผู้ป่วย", payload: S.patient(tag()).payload }); await prisma.aiProposal.update({ where: { id: p.id }, data: { status: "FAILED", resultNote } }); return p.id; };
    const closedL = async (cv: string, note: string) => { const id = await planIn(cv, [S.patient(tag()), S.patient(tag()), S.patient(tag())]); await planSet(id, { status: "FAILED", stepsJson: (await planRow(id)).steps.map((s, i) => ({ ...s, status: ["DONE", "FAILED", "PENDING"][i], ...(i === 1 ? { note } : {}) })) }); return id; };
    /** ใบและแผน · ทางแอปและเว็บ ของคนคนหนึ่ง */
    const four = async (w: Who, pid: string, plan: string) => [(await pressBy(w, pid)).note, (await asWeb(w, () => web.confirmProposalAction(pid))).note, appSays(await goBy(w, plan)), (await asWeb(w, () => web.confirmPlanAction(plan))).note];
    const neutral = (t: string[]) => t.every((x) => !secret.test(x) && x.includes("ทำไม่สำเร็จ ตรวจที่รายการจริง") && !INVITE.test(x)) && t.slice(2).every((x) => /ขั้นที่ 1 ทำแล้ว/.test(x));
    const mgr = person("u-mgr", "MANAGER"), staff = person("u-staff", "STAFF", { "clinic.*": true }), out = person("u-out", "MANAGER");
    const rm = await room([{ w: mgr }, { w: staff }]);
    const [fp, fl, up, ul] = [await closedP(rm.conversationId, why), await closedL(rm.conversationId, why), await closedP(rm.conversationId, warn), await closedL(rm.conversationId, warn)];
    const low = await four(staff, fp, fl), high = [...(await four(mgr, fp, fl)), ...(await four(boss, fp, fl))];
    chk("RC-O1", "พนักงานในห้องงานที่อนุมัติไม่ได้ = ข้อความกลาง ไม่เห็นเหตุละเอียด (ใบ/แผน · แอป/เว็บ) · ยังเห็นว่าขั้นไหนทำแล้ว", neutral(low), low);
    chk("RC-O2", "ผู้จัดการในห้องและเจ้าของ (ยืนยันงานนี้ได้) = เห็นเหตุจริง", high.every((x) => x.includes(why)), high);
    const warned = [...(await four(staff, up, ul)), ...(await four(mgr, up, ul))];
    chk("RC-O3", "คำเตือนไม่ทราบผล = ทุกคนที่เห็นห้องได้เต็มเหมือนเดิม", warned.every((x) => x.includes("ไม่ทราบผล") && x.includes("920") && wait(x)), warned);
    const blind = [...(await four(out, fp, fl)), ...(await four(out, up, ul))];
    chk("RC-O4", "คนที่มองไม่เห็นห้อง = ไม่ได้ข้อความของใบ/แผนที่จบแล้วเลย", blind.every((x) => x.startsWith("ไม่พบ") && !secret.test(x) && !/ไม่ทราบผล|920|ทำแล้ว|มีคนยืนยัน/.test(x)), blind);
    const cv = await convOf(staff), bare: Who = { id: staff.id, m: { ...staff.m, permissions: { "kanban.*": true } } };
    const [op, ol] = [await closedP(cv, why), await closedL(cv, why)];
    const [without, withKey] = [await four(bare, op, ol), await four(staff, op, ol)];
    chk("RC-O5", "ห้องปกติของพนักงานเอง: ไม่มีสิทธิ์ของงานชนิดนั้น = ข้อความกลาง · มีสิทธิ์ = เห็นเหตุ", neutral(without) && withKey.every((x) => x.includes(why)), [without, withKey]);
  }

  console.log("── P ใบที่กันอยู่ปนกันสองแบบ ──");
  {
    type Item = "sale" | "stuck" | "fail" | "waits1" | "free" | "both" | "close";
    /** ชุดตามรายการ: sale = ใบขายที่รอ · stuck = จองแล้วไม่มีผล · fail = ล้มด้วยเหตุชัดในรอบนี้ · waits1 = ขึ้นกับใบ 1 · both = ขึ้นกับใบ 1, 2 · close = ใบปิดงวด (ขึ้นกับทุกใบก่อนหน้าเอง) */
    const make = async (kinds: Item[]) => {
      const bid = `qcb-${tag()}`, cv = await S.conv(), ids: string[] = [], names: string[] = [];
      for (const [i, k] of kinds.entries()) {
        const fence = { _fence: { batch: { id: bid, title: "ชุด", index: i + 1, count: kinds.length, ...(k === "waits1" ? { dependsOn: [1] } : k === "both" ? { dependsOn: [1, 2] } : {}) } } };
        if (k === "sale") {
          const o = await S.offer();
          const was = (await prisma.aiProposal.findUniqueOrThrow({ where: { id: o.pid }, select: { payload: true } })).payload as J;
          await prisma.aiProposal.update({ where: { id: o.pid }, data: { payload: { ...was, ...fence } as never } });
          ids.push(o.pid); names.push(o.n);
          continue;
        }
        const n = tag();
        const p = await props.createProposal(ctx, k === "fail" ? { conversationId: cv, kind: "kanban_create_board", summary: `บอร์ด ${n}`, payload: { name: "ก", ...fence } } : { conversationId: cv, kind: "clinic_create_patient", summary: `ใบ ${n}`, payload: { ...S.patient(n).payload, ...fence } });
        if (k === "stuck") await prisma.aiProposal.update({ where: { id: p.id }, data: { status: "EXECUTED", resultNote: null, executedAt: new Date() } });
        if (k === "close") await prisma.aiProposal.update({ where: { id: p.id }, data: { kind: "account.periods.close" } });
        ids.push(p.id); names.push(n);
      }
      return { bid, ids, names };
    };
    const go3 = async (kinds: Item[]) => {
      const b = await make(kinds);
      const all = () => props.executeProposalBatch(OWNER, ctx, b.bid, { userId: "u-owner", confirm2x: true });
      const r = kinds[0] === "sale" ? await cut(b.names[0]!, "after", true, all) : await all();
      const last = r.items.find((i) => i.index === kinds.length);
      return { b, r, last, note: last?.note ?? "", st: (await rowOf(b.ids.at(-1)!)).status };
    };
    type G = Awaited<ReturnType<typeof go3>>;
    const held = (g: G, by: number[]) => g.last?.dependencySkipped === true && JSON.stringify(g.last.blockedBy) === JSON.stringify(by) && g.st === "PENDING" && g.r.ok === false;
    const split = (g: G, blind: string, todo: string) => g.note.includes(`รายการที่ ${blind} ยังไม่ทราบผล`) && g.note.includes(`รายการที่ ${todo} ยังไม่ได้ทำ`) && g.note.includes("ให้ทำก่อน") && !g.note.includes("ทีละใบ");
    const SURE = "เมื่อแน่ใจว่าทุกรายการก่อนหน้าลงครบแล้วเท่านั้น";
    const p1 = await go3(["sale", "fail", "close"]);
    chk("RC-P1", "ใบปิดงวด: ใบ 1 ไม่ทราบผล ใบ 2 ล้มชัด = แยกสองกลุ่ม ให้ทำใบ 2 ก่อน ไม่แนะนำให้กดทีละใบ · เตือนว่าต้องลงครบทุกใบก่อน · ชื่ออยู่ถูกกลุ่ม · บิลเดียว", held(p1, [1, 2]) && split(p1, "1", "2") && p1.note.includes(SURE) && p1.note.indexOf(p1.b.names[1]!) > p1.note.indexOf("รายการที่ 2 ยังไม่ได้ทำ") && (await S.bills(p1.b.names[0]!)) === 1, p1);
    const p2 = await go3(["stuck", "waits1", "stuck", "close"]);
    chk("RC-P2", "ใบปิดงวด: ใบ 1, 3 ไม่ทราบผล ใบ 2 ถูกกันในรอบนี้ = ใบ 2 นับว่ายังไม่ได้ทำ ไม่แนะนำให้กดทีละใบ", held(p2, [1, 2, 3]) && split(p2, "1, 3", "2") && p2.note.includes(SURE), p2);
    const p3 = await go3(["stuck", "fail", "both"]);
    chk("RC-P3", "ใบธรรมดาที่ขึ้นกับทั้งสองใบ = แยกสองกลุ่มเหมือนกัน และบอกว่าอย่าเพิ่งยืนยันใบนี้", held(p3, [1, 2]) && split(p3, "1", "2") && p3.note.includes("อย่าเพิ่งยืนยันใบนี้"), p3);
    const p4 = await go3(["stuck", "stuck", "close"]), p5 = await go3(["stuck", "stuck", "both"]);
    chk("RC-P4", "[คุม] ทุกใบที่กันอยู่ไม่ทราบผล = ยังแนะนำให้ตรวจแล้วกดทีละใบ · เฉพาะใบปิดงวดมีคำเตือนเข้มขึ้น", [p4, p5].every((g) => held(g, [1, 2]) && g.note.includes("รายการที่ 1, 2 ซึ่งยังไม่ทราบผล") && g.note.includes("กดยืนยันใบนี้ทีละใบ") && !g.note.includes("ยังไม่ได้ทำ")) && p4.note.includes(SURE) && !p5.note.includes(SURE), [p4, p5]);
    const p6 = await go3(["free", "fail", "close"]);
    chk("RC-P5", "[คุม] กันด้วยใบที่ล้มชัดอย่างเดียว = ให้แก้ใบนั้นก่อน ไม่พูดถึงไม่ทราบผล · ใบปิดงวดมีคำเตือนลงครบ", held(p6, [2]) && p6.note.includes("รายการที่ 2 ซึ่งยังไม่สำเร็จ") && p6.note.includes("แก้รายการนั้นก่อน") && !/ไม่ทราบผล|ทีละใบ/.test(p6.note) && p6.note.includes(SURE), p6);
  }

  console.log("── Q แพ้ในชุดหลังผู้ชนะทำเสร็จ ──");
  {
    const run = async (rival: (one: string) => Promise<unknown>) => {
      const bid = `qcb-${tag()}`, cv = await S.conv(), o = await S.offer(), n = [tag(), tag()];
      const fence = (i: number) => ({ _fence: { batch: { id: bid, title: "ชุด", index: i, count: 3, ...(i === 2 ? { dependsOn: [1] } : {}) } } });
      const was = (await prisma.aiProposal.findUniqueOrThrow({ where: { id: o.pid }, select: { payload: true } })).payload as J;
      await prisma.aiProposal.update({ where: { id: o.pid }, data: { payload: { ...was, ...fence(1) } as never } });
      for (const [i, name] of n.entries()) await props.createProposal(ctx, { conversationId: cv, kind: "clinic_create_patient", summary: `ผู้ป่วย ${name}`, payload: { ...S.patient(name).payload, ...fence(i + 2) } });
      const w = await withDb((h, hits) => (hits === 0 && h.model === "aiProposal" && h.data.status === "EXECUTED" && (h.args.where as J | undefined)?.id === o.pid ? () => rival(o.pid) : null), () => props.executeProposalBatch(OWNER, ctx, bid, { userId: "u-owner", confirm2x: true }));
      const at = (i: number) => w.v?.items.find((x) => x.index === i);
      return { w, one: at(1), two: at(2), made: [await S.patients(n[0]!), await S.patients(n[1]!)], bills: await S.bills(o.n), row: await rowOf(o.pid) };
    };
    const q1 = await run(press);
    chk("RC-Q1", "อีกคนทำใบ 1 เสร็จและบันทึกผลแล้วก่อนเราจอง = นับว่าทำไปแล้ว ใบลูกทำต่อ ทั้งชุดสำเร็จ · บิลเดียว", q1.w.hits === 1 && q1.w.threw === "" && q1.row.status === "EXECUTED" && q1.row.resultNote !== null && q1.one?.ok === true && q1.one.skipped === true && q1.one.note === "ทำไปแล้ว" && q1.two?.ok === true && JSON.stringify(q1.made) === "[1,1]" && q1.w.v?.ok === true && q1.w.v.note.includes("ทำแล้ว 2 รายการ") && q1.w.v.note.includes("ข้าม 1") && !/ไม่สำเร็จ|ไม่ทราบผล/.test(q1.w.v.note) && q1.bills === 1, q1);
    const q2 = await run((one) => prisma.aiProposal.update({ where: { id: one }, data: { status: "FAILED", resultNote: "ของหมด" } }));
    chk("RC-Q2", "[คุม] อีกคนทำแล้วล้มด้วยเหตุชัด = ยังนับว่าไม่สำเร็จ ใบลูกถูกกัน", q2.w.hits === 1 && q2.one?.ok === false && !q2.one.skipped && q2.two?.dependencySkipped === true && q2.w.v?.ok === false && q2.w.v.note.includes("ไม่สำเร็จ 1") && JSON.stringify(q2.made) === "[0,1]" && q2.bills === 0, q2);
  }

  console.log("── R ตีกลับใบที่เลยเวลา ──");
  {
    const setR = (id: string, data: J) => prisma.aiProposal.update({ where: { id }, data: data as never });
    const past = () => ({ expiresAt: new Date(Date.now() - 1000) });
    const shut = (h: Hit, hits: number) => h.model === "aiProposal" && h.data.status === "REJECTED" && hits === 0;
    const old = async () => { const o = await S.offer(); await setR(o.pid, past()); return o; };
    const a = await old();
    const r1 = await web.rejectProposalAction(a.pid), st1 = (await rowOf(a.pid)).status;
    await setR(a.pid, { expiresAt: new Date(Date.now() + 3_600_000) }); // แม้เวลากลับมา ใบที่ตีกลับแล้วก็กดไม่ได้
    const later = await press(a.pid);
    chk("RC-R1", "ไม่มีคนแข่ง = ใบถูกตีกลับจริง บอกว่าหมดอายุและเสนอใหม่ได้ · กดยืนยันทีหลังไม่ได้ ไม่มีบิล", r1.ok === true && st1 === "REJECTED" && r1.note.includes("หมดอายุ") && r1.note.includes("เสนอใหม่") && !later.ok && later.note.includes("ตีกลับ") && (await S.bills(a.n)) === 0, [r1, st1, later]);
    const b = await S.offer();
    let mid: unknown = null;
    const w = await withDb((h, n) => (n === 0 && h.model === "aiProposal" && h.data.status === "EXECUTED" ? async () => { await setR(b.pid, past()); mid = await web.rejectProposalAction(b.pid); } : null), () => press(b.pid));
    chk("RC-R2", "อีกคนผ่านด่านเวลาแล้วแต่ยังไม่จอง คนนี้ตีกลับก่อน = ตีกลับชนะ คนจองได้คำตอบว่าถูกตีกลับ ไม่มีบิล", w.hits === 1 && w.threw === "" && (mid as J | null)?.ok === true && w.v?.ok === false && w.v.note.includes("ตีกลับ") && (await rowOf(b.pid)).status === "REJECTED" && (await S.bills(b.n)) === 0, [mid, w]);
    const c = await old(), d = await old();
    const inflight = await withDb((h, n) => (shut(h, n) ? () => setR(c.pid, { status: "EXECUTED", resultNote: null, executedAt: new Date() }) : null), () => web.rejectProposalAction(c.pid));
    const finished = await withDb((h, n) => (shut(h, n) ? async () => { await setR(d.pid, { expiresAt: new Date(Date.now() + 3_600_000) }); await press(d.pid); await setR(d.pid, past()); } : null), () => web.rejectProposalAction(d.pid));
    chk("RC-R3", "อีกคนจองไปก่อนพอดี (กำลังทำ · ทำเสร็จแล้ว) = คนตีกลับได้ผลจริงของใบ ไม่ชวนเสนอใหม่ · บิลเดียว", [inflight, finished].every((x) => x.hits === 1 && x.threw === "" && x.v?.ok === false && x.v.closed === true && !x.v.note.includes("หมดอายุ") && !/เสนอใหม่/.test(x.v.note) && !INVITE.test(x.v.note)) && inflight.v!.note.includes("ยังไม่ทราบผล") && finished.v!.note.includes("ทำไปแล้ว") && (await S.bills(d.n)) === 1, [inflight, finished]);
    const e = await S.offer();
    const plain = await web.rejectProposalAction(e.pid);
    const gone = await old();
    await setR(gone.pid, { status: "EXPIRED" });
    const dead = await web.rejectProposalAction(gone.pid);
    chk("RC-R4", "[คุม] ใบยังไม่หมดเวลา = ข้อความเดิม · ใบที่ถูกปิดเป็นหมดอายุไปแล้ว = บอกว่าหมดอายุ เอาการ์ดออก สถานะไม่เปลี่ยน", plain.ok && plain.note === "ยกเลิกข้อเสนอแล้ว" && !dead.ok && dead.closed === true && dead.note.includes("หมดอายุ") && (await rowOf(gone.pid)).status === "EXPIRED", [plain, dead]);
    const crm = await props.createProposal(ctx, { conversationId: await S.conv(), kind: "clinic_create_patient", summary: "ดีล", payload: {} });
    await setR(crm.id, { kind: "crm.assist.tasks", payload: { systemId: "ไม่มีระบบนี้", items: [] }, ...past() });
    const door = await web.rejectProposalAction(crm.id);
    chk("RC-R5", "ใบของประตู CRM ที่เลยเวลาและประตูไม่รับ = เอาการ์ดออกเหมือนเดิม · ใบยังไม่ถูกปิดจริง จึงไม่ชวนเสนอใหม่", !door.ok && door.closed === true && !!door.note && !/เสนอใหม่/.test(door.note), door);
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
