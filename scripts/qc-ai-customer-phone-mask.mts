// QC — ผู้ช่วย AI/MCP: `customer_search` · `customer_points` ไม่คืนเบอร์ดิบไม่ว่าใครถาม (ACPM-*)
// เบอร์ทุกแถว = `maskStrangerPhone` (ท้ายไม่เกิน 4 หลักและไม่เกินครึ่ง) แม้เจ้าของร้านหรือคนสาขาตัวเอง · คนที่เห็นเพราะสวิตช์ "เห็นทุกสาขา" ชื่อผ่าน `maskContactText`
//   + ค้นด้วยเบอร์บางส่วนไม่เจอ และเบอร์เต็มมีเพดาน (ไม่งั้น "เจอ/ไม่เจอ" ใช้ไล่เบอร์ได้)
// ร้านชั่วคราว `qc-acpm-<rand>` สร้างเองลบเอง
// รัน: bash scripts/studio-run.sh --vps qc qc-ai-customer-phone-mask
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
((await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => unknown }).loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 500) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `ACPM-${id}`, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [ACPM-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const TAG = `qc-acpm-${randomBytes(4).toString("hex")}`;
let tid = "";
let uid = "";
const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);

try {
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const { toMemberActor } = (await import("@/lib/modules/member/access" as string)) as Any;
  const { listMembers } = (await import("@/lib/modules/member/list" as string)) as Any;
  const { setSeesAllBranches } = (await import("@/lib/modules/member/visibility" as string)) as Any;
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;

  uid = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: "เจ้าของ" } })).id;
  tid = (await P.tenant.create({ data: { name: TAG, slug: TAG } })).id;
  const unit = async (n: string) => (await P.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: `สาขา ${n}`, slug: `${TAG}-${n}` } })).id as string;
  const [UA, UB] = [await unit("a"), await unit("b")];
  const sys = (await createSystem(tid, "MEMBER", "สมาชิก")).id as string;
  for (const u of [UA, UB]) await linkUnit(tid, sys, u);

  let n = 0;
  const mk = async (name: string, phone: string | null, homeUnitId: string) =>
    P.customer.create({ data: { tenantId: tid, memberSystemId: sys, name, phone, homeUnitId, memberCode: `QCM-${++n}` } });
  const A = await mk("กานดา", "0812345678", UA);
  const B = await mk("บุษบา", "0898765432", UB);
  const B2 = await mk("เบญจา", "0861112233", UB);
  const Bshort = await mk("ชาวต่างชาติ", "91234567", UB); // เบอร์ต่างประเทศ 8 หลัก
  const Blink = await mk("ไลน์ line.me/ti/p/nokshop", "0877778888", UB);
  await mk("ไม่มีเบอร์", null, UA);
  const S7 = await mk("เบอร์สั้นเจ็ด", "7654321", UA);
  const S8 = await mk("เบอร์สั้นแปด", "87654321", UA);

  const OWNER = { id: uid, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const STAFF = { id: `${TAG}-staff`, role: "STAFF", unitAccess: [UA], permissions: { "member.customer.read": true } };
  type Who = typeof OWNER | typeof STAFF;
  const KEY: Record<string, string> = { customer_search: "ลูกค้า", customer_points: "แต้มลูกค้า" };
  const ask = async (who: Who, tool: string, query: string) => {
    const out = (await runTool({ tenantId: tid, actor: aiMemberActor(tid, who.id, who) }, tool, { query })) as string;
    const rows = (JSON.parse(out)[KEY[tool]!] ?? []) as Any[];
    return { out, rows };
  };
  const raw = (out: string, phone: string) => out.includes(phone) || out.replace(/[-\s]/g, "").includes(phone);
  const listed = async (who: Who, id: string, q: string) =>
    ((await listMembers({ tenantId: tid, systemId: sys, actorUserId: who.id }, toMemberActor(who.id, who), { q })).items as Any[]).find((r) => r.id === id);
  const TOOLS = ["customer_search", "customer_points"] as const;

  // ═══ สวิตช์ปิด ═══
  for (const [i, t] of TOOLS.entries()) {
    const k = i + 1;
    const own = await ask(STAFF, t, "กานดา");
    chk(`${k}.1`, `${t} · สวิตช์ปิด · พนักงานสาขา ก ค้นคนสาขา ก = xxx-xxx-5678`, own.rows.length === 1 && own.rows[0].เบอร์ === "xxx-xxx-5678" && !raw(own.out, A.phone), own.out);
    const other = await ask(STAFF, t, "บุษบา");
    chk(`${k}.2`, `${t} · สวิตช์ปิด · คนสาขา ข ไม่โผล่`, other.rows.length === 0 && !raw(other.out, B.phone), other.out);
    const boss = await ask(OWNER, t, "บุษบา");
    chk(`${k}.3`, `${t} · เจ้าของร้าน = xxx-xxx-5432 ไม่ใช่เบอร์ดิบ`, boss.rows.length === 1 && boss.rows[0].เบอร์ === "xxx-xxx-5432" && !raw(boss.out, B.phone), boss.out);
    const row = own.rows[0] ?? {};
    chk(`${k}.4`, `${t} · ตัวเทียบ: เจอคนและข้อมูลอื่นครบ (ชื่อ · รหัสสมาชิก · ${i ? "แต้ม" : "id · ระดับ"})`,
      row.ชื่อ === "กานดา" && row.รหัสสมาชิก === A.memberCode && (i ? row.แต้มคงเหลือ === 0 : row.id === A.id && row.ระดับ === A.tier), own.out);
    const shortBoss = await ask(OWNER, t, "ชาวต่างชาติ");
    chk(`${k}.5`, `${t} · เจ้าของร้าน · เบอร์ต่างประเทศ 8 หลักไม่ออกดิบ`, shortBoss.rows.length === 1 && !raw(shortBoss.out, Bshort.phone), shortBoss.out);
    const none = await ask(OWNER, t, "ไม่มีเบอร์");
    for (const [w, who] of [["พนักงานสาขาตัวเอง", STAFF], ["เจ้าของร้าน", OWNER]] as const) {
      const got = await Promise.all([S7, S8].map(async (m) => ({ m, r: await ask(who, t, m.name) })));
      chk(`${k}.7-${who.role}`, `${t} · ${w} · เบอร์ 7/8 หลักอ่านไม่ครบ (เปิดไม่เกินครึ่งและไม่เกิน 4 หลัก)`,
        got.every(({ m, r }) => {
          const shown = String(r.rows[0]?.เบอร์ ?? "").replace(/\D/g, "").length;
          return r.rows.length === 1 && shown > 0 && shown <= Math.min(4, m.phone.length / 2) && !raw(r.out, m.phone);
        }), got.map(({ r }) => r.out));
    }
    chk(`${k}.6`, `${t} · สมาชิกที่ไม่มีเบอร์ = null (ไม่แต่งเบอร์ปิดบังขึ้นมา)`, none.rows.length === 1 && none.rows[0].เบอร์ === null, none.out);
  }

  // ═══ สวิตช์เปิด ═══
  await setSeesAllBranches({ tenantId: tid, systemId: sys, actorUserId: uid }, toMemberActor(uid, OWNER), true);
  for (const [i, t] of TOOLS.entries()) {
    const k = i + 3;
    const s = await ask(STAFF, t, "บุษบา");
    chk(`${k}.1`, `${t} · สวิตช์เปิด · พนักงานสาขา ก ค้นคนสาขา ข = xxx-xxx-5432 เท่ากับรายชื่อสมาชิก`,
      s.rows.length === 1 && s.rows[0].เบอร์ === "xxx-xxx-5432" && s.rows[0].เบอร์ === (await listed(STAFF, B.id, "บุษบา"))?.phoneMasked && !raw(s.out, B.phone), s.out);
    chk(`${k}.2`, `${t} · ตัวเทียบ: คนสาขาอื่นยังได้ชื่อ/รหัส${i ? "/แต้ม" : "/id/ระดับ"}`,
      s.rows[0]?.ชื่อ === "บุษบา" && s.rows[0]?.รหัสสมาชิก === B.memberCode && (i ? s.rows[0]?.แต้มคงเหลือ === 0 : s.rows[0]?.id === B.id && s.rows[0]?.ระดับ === B.tier), s.out);
    const own = await ask(STAFF, t, "กานดา");
    chk(`${k}.3`, `${t} · สวิตช์เปิด · คนสาขาตัวเองยังเป็น xxx-xxx-5678`, own.rows.length === 1 && own.rows[0].เบอร์ === "xxx-xxx-5678", own.out);
    const sh = await ask(STAFF, t, "ชาวต่างชาติ");
    chk(`${k}.4`, `${t} · เบอร์ต่างประเทศ 8 หลักของคนสาขาอื่น = xxx-xxx-x567`, sh.rows.length === 1 && sh.rows[0].เบอร์ === "xxx-xxx-x567" && !raw(sh.out, Bshort.phone), sh.out);
    const ln = await ask(STAFF, t, Blink.memberCode);
    chk(`${k}.5`, `${t} · ชื่อของคนสาขาอื่นที่มีลิงก์บัญชีถูกปิดเหมือนรายชื่อสมาชิก`,
      ln.rows.length === 1 && !ln.out.includes("nokshop") && ln.rows[0].ชื่อ === (await listed(STAFF, Blink.id, Blink.memberCode))?.name, ln.out);
    const part = await ask(STAFF, t, B.phone.slice(0, 7));
    const partOwn = await ask(STAFF, t, A.phone.slice(0, 7));
    chk(`${k}.6`, `${t} · ค้นด้วยเบอร์บางส่วน: คนสาขาอื่นไม่เจอ (ไล่ทีละหลักไม่ได้) · คนสาขาตัวเองเจอ`, part.rows.length === 0 && partOwn.rows.length === 1, [part.out, partOwn.out]);
    const full = await ask(STAFF, t, B.phone);
    chk(`${k}.7`, `${t} · ค้นด้วยเบอร์เต็มที่ลูกค้าบอกเอง: เจอ แต่คืนแบบปิดบัง`, full.rows.length === 1 && full.rows[0].เบอร์ === "xxx-xxx-5432", full.out);
  }
  // เพดานค้นเบอร์เต็มของคนสาขาอื่น 30 ครั้ง/นาที — นับรวมครั้งที่ไม่เจอ · สองรอบเผื่อคร่อมนาที
  let seq = 0;
  let capped = false;
  let last = "";
  for (let round = 0; round < 2 && !capped; round++) {
    for (let j = 0; j < 32; j += 8) await Promise.all(Array.from({ length: 8 }, () => ask(STAFF, TOOLS[seq % 2]!, `09${String(10_000_000 + ++seq)}`)));
    last = (await ask(STAFF, "customer_search", B2.phone)).out;
    capped = !last.includes(B2.id);
  }
  chk("5.1", "ไล่เดาเบอร์เต็มเกินเพดาน: เบอร์จริงของคนสาขาอื่นก็ตอบว่าไม่เจอ", capped, last);
  const after = await ask(STAFF, "customer_search", A.phone);
  const boss = await ask(OWNER, "customer_search", B2.phone);
  chk("5.2", "ชนเพดานแล้วยังค้นคนสาขาตัวเองด้วยเบอร์ได้ · เจ้าของร้านไม่ถูกจำกัด", after.rows.length === 1 && boss.rows.length === 1, [after.out, boss.out]);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.message.slice(-400)} ${e.stack?.split("\n").slice(1, 4).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1000));
  if (tid) {
    await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: tid } } }));
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" = '${tid}')`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${tid}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${tid}'`)]));
      left = await dirty();
    }
    await del(() => P.tenant.delete({ where: { id: tid } }));
    if (uid) await del(() => P.user.delete({ where: { id: uid } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: tid } })) === 0 && (await P.user.count({ where: { id: uid } })) === 0, left.join(" "));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC AI customer phone mask =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
