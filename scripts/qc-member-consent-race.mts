// QC — ความยินยอมรับข่าวสาร: สองคำสั่งพร้อมกันต้องไม่ทำให้คนที่ถอนแล้วกลับเป็น "ยินยอม" (CR-*)
//
// จังหวะแข่งกำหนดเองทุกข้อ (ไม่สุ่มวน): ธุรกรรมของข้อสอบถือล็อกค้างไว้ → ปล่อยคำสั่งจริง → รอจนฐานรายงานว่าคำสั่งนั้น "ติดรออยู่" จริง → ปล่อยล็อก
// ร้านชั่วคราว `qc-crace-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-consent-race.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, 700);
const chk = (id: string, n: string, ok: unknown, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `CR-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [CR-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.crash`, "หมวดนี้จบโดยไม่ล้ม", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-500)}` : String(e)); }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Out = { ok: boolean; status?: number; msg?: string; err?: unknown; val?: Any };
const run = (p: Promise<Any>): Promise<Out> => p.then((val) => ({ ok: true, val }), (err: Any) => ({ ok: false, status: err?.status, msg: String(err?.message ?? err).slice(-300), err }));

/** ธุรกรรมที่ข้อสอบคุมเอง: ทำ `body` แล้วค้างไว้จนกว่าจะ `release()` */
async function hold(body: (tx: Any) => Promise<unknown>) {
  let release!: () => void;
  let ready!: (pid: number) => void;
  const gate = new Promise<void>((r) => { release = r; });
  const at = new Promise<number>((r) => { ready = r; });
  const done = run(P.$transaction(async (tx: Any) => {
    const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
    await body(tx);
    ready(pid);
    await gate;
  }, { timeout: 60_000, maxWait: 20_000 }));
  const pid = await Promise.race([at, done.then((d) => { throw d.err ?? new Error("ธุรกรรมที่ถือล็อกจบก่อนเวลา"); })]);
  return { pid: Number(pid), release: async () => { release(); return done; } };
}
/** จำนวนการเชื่อมต่อที่ติดรอ `pid` อยู่ (นับต่อกันเป็นทอด) */
async function waiting(pid: number): Promise<number> {
  const rows = (await P.$queryRaw`SELECT pid, pg_blocking_pids(pid) AS by FROM pg_stat_activity WHERE wait_event_type = 'Lock'`) as { pid: number; by: number[] }[];
  const seen = new Set<number>([pid]);
  for (let grew = true; grew; ) { grew = false; for (const r of rows) if (!seen.has(Number(r.pid)) && r.by.some((b) => seen.has(Number(b)))) { seen.add(Number(r.pid)); grew = true; } }
  return seen.size - 1;
}
/** รอจนมีคนติดรอครบ `n` · คืนว่าติดรอจริงไหม (คำสั่งจบไปก่อน = false) */
async function untilWaiting(pid: number, n: number, p?: Promise<unknown>): Promise<boolean> {
  let over = false;
  void p?.then(() => { over = true; });
  for (let i = 0; i < 150; i += 1) {
    if ((await waiting(pid)) >= n) return true;
    if (over) return false;
    await sleep(60);
  }
  return false;
}

const rand = randomBytes(4).toString("hex");
const TAG = `qc-crace-${rand}`;
let T = "";
let userId = "";
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const M = (await import("@/lib/modules/member" as string)) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const SV = (await import("@/lib/modules/member/service" as string)) as Any;
  const CL = (await import("@/lib/modules/member/consent-lock" as string).catch(() => ({}))) as Any;
  T = (await P.tenant.create({ data: { name: `QC consent ${rand}`, slug: TAG } })).id;
  userId = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `คน ${rand}` } })).id;
  await P.membership.create({ data: { userId, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const ctx = { tenantId: T, systemId: SYS, actorUserId: userId };
  const owner = { userId, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const self = (customerId: string) => ({ userId: "", role: "CUSTOMER", unitAccess: [] as string[], permissions: {}, customerId });

  let seq = 0;
  /** ลูกค้าใหม่ 1 คน · `rows` = แถวความยินยอมตั้งต้น · ธงรวมตรงกับแถว */
  const person = async (rows: Record<string, boolean>, extra: Any = {}): Promise<string> => {
    seq += 1;
    const flag = ["LINE", "EMAIL", "SMS"].some((c) => rows[c]);
    const c = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `CR${rand}${seq}`, name: `ทดสอบ ${seq}`, marketingConsent: flag, consentAt: flag ? new Date() : null, ...extra } });
    for (const [channel, granted] of Object.entries(rows)) {
      await P.memberConsent.create({ data: { tenantId: T, customerId: c.id, channel, granted, source: "SIGNUP_FORM", grantedAt: granted ? new Date() : null, revokedAt: granted ? null : new Date() } });
    }
    return c.id as string;
  };
  const flagOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { marketingConsent: true } })).marketingConsent as boolean;
  const rowsOf = async (id: string) => Object.fromEntries(((await P.memberConsent.findMany({ where: { customerId: id }, orderBy: { channel: "asc" } })) as Any[]).map((r) => [r.channel, r.granted])) as Record<string, boolean>;
  const see = async (id: string) => ({ flag: await flagOf(id), rows: await rowsOf(id) });
  const grant = (id: string, channel: string, granted: boolean, tx?: Any) => PV.setConsent(ctx, owner, id, { channel, granted, source: "STAFF" }, tx);
  const withdraw = (id: string, channel: string, tx?: Any) => PV.setConsent({ ...ctx, actorUserId: null }, self(id), id, { channel, granted: false, source: "CUSTOMER_SELF" }, tx);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  // ═══ 1 ธงรวมหลังสองคำสั่งพร้อมกัน ═══
  await section("1", async () => {
    const a = await person({ LINE: false });
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${a} FOR UPDATE`);
    const give = run(grant(a, "LINE", true));
    const w1 = await untilWaiting(h.pid, 1);
    const take = run(withdraw(a, "LINE"));
    const w2 = await untilWaiting(h.pid, 2);
    await h.release();
    const [g, t] = await Promise.all([give, take]);
    const s = await see(a);
    chk("1.1", "พนักงานให้ LINE แล้วลูกค้าถอน LINE ที่รอคิวอยู่ → แถวถอน และธงรวม = ไม่ยินยอม", w1 && w2 && g.ok && t.ok && same(s, { flag: false, rows: { LINE: false } }), "flag false", { w1, w2, g: g.msg, t: t.msg, s });

    const b = await person({ LINE: true, EMAIL: true });
    const h2 = await hold((tx) => withdraw(b, "LINE", tx));
    const p2 = run(withdraw(b, "EMAIL"));
    const wait2 = await untilWaiting(h2.pid, 1, p2);
    const first = await h2.release();
    const second = await p2;
    const s2 = await see(b);
    chk("1.2", "ถอนคนละช่องทางพร้อมกันจนครบ → ธงรวม = ไม่ยินยอม (นับหลังได้คิว)", wait2 && first.ok && second.ok && same(s2, { flag: false, rows: { EMAIL: false, LINE: false } }), "รอคิว + flag false", { wait2, first: first.msg, second: second.msg, s2 });

    const c = await person({ LINE: true });
    const h3 = await hold((tx) => withdraw(c, "LINE", tx));
    const p3 = run(grant(c, "SMS", true));
    const w3 = await untilWaiting(h3.pid, 1, p3);
    await h3.release();
    const r3 = await p3;
    const s3 = await see(c);
    chk("1.3", "ถอนช่องหนึ่งพร้อมให้อีกช่องที่ไม่เคยมีแถว → ธงรวม = ยินยอม", w3 && r3.ok && same(s3, { flag: true, rows: { LINE: false, SMS: true } }), "flag true", { w3, r3: r3.msg, s3 });
  });

  // ═══ 2 รวมสมาชิกซ้ำ ═══
  await section("2", async () => {
    const merge = (keepId: string, mergeId: string) => run(PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" }));
    const [k, m] = [await person({ LINE: true }), await person({ LINE: true })];
    const h = await hold((tx) => withdraw(m, "LINE", tx));
    const p = merge(k, m);
    const waited = await untilWaiting(h.pid, 1, p);
    const wd = await h.release();
    const mr = await p;
    const s = await see(k);
    chk("2.1", "ลูกค้าถอนแทรกตอนกำลังรวม (เดิมยินยอมทั้งคู่) → ผลรวมไม่ยินยอม", waited && wd.ok && mr.ok && same(s, { flag: false, rows: { LINE: false } }), "LINE false", { waited, wd: wd.msg, mr: mr.msg, s });

    const [k2, m2] = [await person({ LINE: false }), await person({ LINE: true })];
    const h2 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k2} FOR UPDATE`);
    const p2 = merge(k2, m2); // ผ่านช่วงความยินยอมไปแล้ว ค้างที่แถวของคนที่เก็บไว้
    const w2 = await untilWaiting(h2.pid, 1, p2);
    const late = run(withdraw(m2, "LINE"));
    const w3 = await untilWaiting(h2.pid, 2, late);
    await h2.release();
    const [mr2, wd2] = await Promise.all([p2, late]);
    chk("2.2", "ถอนที่รออยู่หลังคนนี้ถูกรวมไปแล้ว → ถอนที่คนที่เก็บไว้จริง ไม่ไปค้างที่แถวที่ปิด", w2 && w3 && mr2.ok && wd2.ok && same(await rowsOf(m2), {}) && same(await see(k2), { flag: false, rows: { LINE: false } }), "คนที่เก็บไว้ LINE false", { w2, w3, mr2: mr2.msg, wd2: wd2.msg, rows: await rowsOf(m2), keep: await see(k2) });

    const [k3, m3] = [await person({ EMAIL: true }), await person({ LINE: true })];
    const r3 = await merge(k3, m3);
    chk("2.3", "รวมตามปกติ: ยินยอม + ไม่เคยถาม = ยินยอม และธงรวมของคนที่เก็บไว้ตรงกับแถว", r3.ok && same(await see(k3), { flag: true, rows: { EMAIL: true, LINE: true } }), "flag true", { r3: r3.msg, s: await see(k3) });

    const [k5, m5] = [await person({ LINE: true }), await person({ LINE: true })];
    const h5 = await hold((tx) => withdraw(k5, "LINE", tx));
    const p5 = merge(k5, m5);
    const w5 = await untilWaiting(h5.pid, 1, p5);
    const wd5 = await h5.release();
    const mr5 = await p5;
    const [k6, m6] = [await person({ LINE: true }), await person({ LINE: true })];
    const h6 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k6} FOR UPDATE`);
    const p6 = merge(k6, m6);
    const w6 = await untilWaiting(h6.pid, 1, p6);
    const late6 = run(withdraw(k6, "LINE"));
    const w7 = await untilWaiting(h6.pid, 2, late6);
    await h6.release();
    const [mr6, wd6] = await Promise.all([p6, late6]);
    const off = { flag: false, rows: { LINE: false } };
    chk("2.5", "ถอนที่คนที่เก็บไว้ระหว่างรวม (ก่อนและหลังการรวมได้คิว) → ผลสุดท้ายไม่ยินยอม", w5 && w6 && w7 && wd5.ok && mr5.ok && mr6.ok && wd6.ok && same(await see(k5), off) && same(await see(k6), off), "ไม่ยินยอมทั้งคู่", { w5, w6, w7, wd5: wd5.msg, mr5: mr5.msg, mr6: mr6.msg, wd6: wd6.msg, a: await see(k5), b: await see(k6) });

    const [a, b] = [await person({ LINE: true }), await person({ LINE: true })];
    const h4 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" IN (${a}, ${b}) FOR UPDATE`);
    const both = [merge(a, b), merge(b, a)];
    const w4 = await untilWaiting(h4.pid, 2);
    await h4.release();
    const r4 = await Promise.all(both);
    const st = ((await P.customer.findMany({ where: { id: { in: [a, b] } }, select: { status: true } })) as Any[]).map((x) => x.status).sort().join(" ");
    const lost = r4.find((x) => !x.ok);
    chk("2.4", "รวม ก→ข พร้อม ข→ก: สำเร็จฝั่งเดียว อีกฝั่งได้คำปฏิเสธภาษาไทย ไม่ล็อกไขว้ ไม่ถูกปิดทั้งคู่", w4 && r4.filter((x) => x.ok).length === 1 && [400, 409].includes(lost?.status ?? 0) && st === "ACTIVE MERGED", "1 สำเร็จ", { w4, r4: r4.map((x) => [x.ok, x.status, x.msg]), st });
  });

  // ═══ 3 ลบข้อมูล / ฟอร์มเดิม ═══
  await section("3", async () => {
    const a = await person({ LINE: true });
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${a} FOR UPDATE`);
    const er = run(PV.eraseMember(ctx, a));
    const w1 = await untilWaiting(h.pid, 1, er);
    const late = run(grant(a, "LINE", true));
    const w2 = await untilWaiting(h.pid, 2, late);
    await h.release();
    const [e, g] = await Promise.all([er, late]);
    chk("3.1", "ให้ความยินยอมที่รออยู่หลังลบข้อมูลส่วนบุคคล → 409 · คนที่ลบแล้วไม่กลับเป็นยินยอม", w1 && w2 && e.ok && e.val?.erased === true && g.status === 409 && same(await see(a), { flag: false, rows: { LINE: false } }), "409 + false", { w1, w2, e: e.msg ?? e.val, g: [g.ok, g.status, g.msg], s: await see(a) });

    const save = (id: string, patch: Any) => run(SV.updateCustomer({ tenantId: T }, id, patch, owner));
    const b = await person({ LINE: false, EMAIL: false });
    const r1 = await save(b, { name: "แก้ชื่อ", marketingConsent: true });
    const s1 = await see(b);
    const c = await person({});
    const r2 = await save(c, { name: "ไม่มีแถว", marketingConsent: true });
    const s2 = await see(c);
    const r3 = await save(c, { name: "เอาออก", marketingConsent: false });
    const s3 = await see(c);
    const act = (await P.memberActivity.findMany({ where: { customerId: c, type: "MARKETING_FLAG_OFF" } })) as Any[];
    const aud = (await P.auditLog.findMany({ where: { tenantId: T, action: "member.privacy.consent", targetId: c } })) as Any[];
    chk("3.6", "เอาติ๊กออกโดยไม่มีแถวรายช่องทาง: LINE/อีเมล/SMS มีแถวถอนจริงครบ · ประวัติหนึ่งบรรทัด สมุดตรวจช่องละหนึ่ง บอกว่าใครเอาออก", same(s3.rows, { EMAIL: false, LINE: false, SMS: false }) && act.length === 1 && act[0].actorUserId === userId && same(act[0].data?.channels, ["EMAIL", "LINE", "SMS"]) && aud.length === 3 && aud.every((a) => a.actorId === userId && a.after?.granted === false) && act[0].summary === "ร้านบันทึกว่าไม่รับข่าวสาร", "3 แถว · ประวัติ 1 · สมุดตรวจ 3", { s3, act, aud });
    chk("3.2", "ฟอร์มหน้าเดิม: คนที่ถอนครบแล้ว ติ๊กค้างจากฟอร์มเก่าไม่ทำให้ธงกลับ · คนที่ไม่มีแถวตั้ง/เอาออกได้เหมือนเดิม", r1.ok && r2.ok && r3.ok && !s1.flag && s2.flag && !s3.flag && same(s2.rows, {}), "false true false", { r1: r1.msg, r2: r2.msg, r3: r3.msg, s1, s2, s3 });

    const dbl = await person({});
    await P.customer.update({ where: { id: dbl }, data: { marketingConsent: true } });
    const h7 = await hold((tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${dbl}`}, 0))`);
    const p7 = [save(dbl, { name: "กดซ้อน", marketingConsent: false }), save(dbl, { name: "กดซ้อน", marketingConsent: false })];
    const w8 = await untilWaiting(h7.pid, 2);
    await h7.release();
    const r7 = await Promise.all(p7);
    const n7 = [await P.memberActivity.count({ where: { customerId: dbl, type: "MARKETING_FLAG_OFF" } }), await P.auditLog.count({ where: { tenantId: T, action: "member.privacy.consent", targetId: dbl } })];
    chk("3.7", "กดเอาติ๊กออกซ้อนกัน → บันทึกผ่านทั้งคู่ หลักฐานลงครั้งเดียว", w8 && r7.every((x) => x.ok) && same(n7, [1, 3]) && (await flagOf(dbl)) === false, "1/3", { w8, r7: r7.map((x) => x.msg), n7 });

    const d = await person({ LINE: true });
    const h3 = await hold((tx) => withdraw(d, "LINE", tx));
    const p3 = save(d, { name: "แก้ชื่ออย่างเดียว" });
    const w3 = await untilWaiting(h3.pid, 1, p3);
    await h3.release();
    const r4 = await p3;
    chk("3.3", "แก้ชื่ออย่างเดียวระหว่างที่ลูกค้ากำลังถอน → ไม่เขียนธงเก่าทับ", w3 && r4.ok && same(await see(d), { flag: false, rows: { LINE: false } }), "flag false", { w3, r4: r4.msg, s: await see(d) });

    const f = await person({});
    const h4 = await hold((tx) => grant(f, "LINE", true, tx));
    const p4 = save(f, { name: "ไม่ติ๊กอยู่แล้ว", marketingConsent: false });
    const w4 = await untilWaiting(h4.pid, 1, p4);
    await h4.release();
    const r5 = await p4;
    chk("3.4", "บันทึกฟอร์มที่ไม่ติ๊กอยู่แล้ว ระหว่างที่ลูกค้ากำลังยินยอม → ธงตรงกับแถว (ยินยอม)", w4 && r5.ok && r5.val?.name === "ไม่ติ๊กอยู่แล้ว" && same(await see(f), { flag: true, rows: { LINE: true } }), "flag true", { w4, r5: r5.msg, s: await see(f) });

    const g1 = await person({ LINE: true });
    const h5 = await hold((tx) => withdraw(g1, "LINE", tx));
    const p5 = run(PV.eraseMember(ctx, g1));
    const w5 = await untilWaiting(h5.pid, 1, p5);
    const wd5 = await h5.release();
    const e5 = await p5;
    const g2 = await person({ LINE: true });
    const h6 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${g2} FOR UPDATE`);
    const p6 = run(PV.eraseMember(ctx, g2));
    const w6 = await untilWaiting(h6.pid, 1, p6);
    const late6 = run(withdraw(g2, "LINE"));
    const w7 = await untilWaiting(h6.pid, 2, late6);
    await h6.release();
    const [e6, wd6] = await Promise.all([p6, late6]);
    const off = { flag: false, rows: { LINE: false } };
    chk("3.5", "ถอนชนกับลบข้อมูลส่วนบุคคล ทั้งสองลำดับ → ลบสำเร็จ ไม่ยินยอม · การถอนที่มาทีหลังสำเร็จหรือได้ 409 ไม่หลุดเป็น error", w5 && w6 && w7 && wd5.ok && e5.ok && e5.val?.erased === true && e6.ok && e6.val?.erased === true && (wd6.ok || wd6.status === 409) && same(await see(g1), off) && same(await see(g2), off), "ไม่ยินยอมทั้งคู่", { w5, w6, w7, wd5: wd5.msg, e5: e5.msg ?? e5.val, e6: e6.msg ?? e6.val, wd6: [wd6.ok, wd6.status, wd6.msg], a: await see(g1), b: await see(g2) });
  });

  // ═══ 6 เอาติ๊กออกในหน้าเดิม = ลูกค้าหยุดได้รับข้อความจริง · รหัสที่ถูกรวมแล้ว ═══
  const MKT = (await import("@/lib/modules/marketing" as string)) as Any;
  const ctxM = { tenantId: T, systemId: (await createSystem(T, "MARKETING", `การตลาด ${rand}`)).id as string, memberSystemId: SYS, actorUserId: userId };
  /** คนที่แคมเปญจะส่งถึงจริง (ตัวคัดผู้รับของจริง · กลุ่มเป้าหมาย = สมาชิกที่ติดแท็กนี้) */
  const reach = async (tag: string): Promise<number> => {
    const c = await MKT.createCampaignV2(ctxM, owner, { name: `ทดสอบ ${tag}`, definition: { groups: [{ conditions: [{ field: "tags", op: "hasAny", value: [tag] }] }] }, channels: ["EMAIL"], content: { email: { subject: "หัว", body: "เนื้อ" } }, holdoutPct: 0 });
    const p = await MKT.previewCampaign(ctxM, owner, c.id);
    if (p.audience < 1) throw new Error(`กลุ่มเป้าหมาย ${tag} ว่าง: ${JSON.stringify(p)}`);
    return p.willSend as number;
  };
  const tagged = (tag: string) => ({ email: `${tag}@qc.invalid`, tags: [tag] });
  await section("6", async () => {
    const save = (id: string, patch: Any) => run(SV.updateCustomer({ tenantId: T }, id, patch, owner));
    const t1 = `cr${rand}a`;
    const a = await person({ EMAIL: true, LINE: true, PUSH: true, SMS: false }, tagged(t1));
    const before = await reach(t1);
    const r1 = await save(a, { name: "เอาติ๊กออก", marketingConsent: false });
    const s1 = await see(a);
    const after = await reach(t1);
    const kept = (await P.memberConsent.findMany({ where: { customerId: a, channel: { in: ["EMAIL", "LINE", "PUSH"] } } })) as Any[];
    const events = await P.outboxEvent.count({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: a } } });
    const audits = await P.auditLog.count({ where: { tenantId: T, action: "member.privacy.consent", targetId: a } });
    chk("6.1", "เอาติ๊กออก → ถอนทุกช่องทางที่ยังยินยอม และแคมเปญไม่เลือกคนนี้อีก", before === 1 && r1.ok && r1.val?.name === "เอาติ๊กออก" && after === 0 && same(s1, { flag: false, rows: { EMAIL: false, LINE: false, PUSH: false, SMS: false } }), "1 → 0", { before, after, r1: r1.msg, s1 });
    chk("6.2", "หลักฐานแบบเดียวกับพนักงานถอน: ที่มา STAFF · ผู้ทำ · เวลาถอน · เหตุการณ์และสมุดตรวจช่องละหนึ่ง + สมุดตรวจหนึ่งแถวบอกช่องที่ถอนอยู่ก่อน", kept.length === 3 && kept.every((r) => r.source === "STAFF" && r.byUserId === userId && r.revokedAt && !r.grantedAt) && events === 3 && audits === 4, "3/3/4", { kept: kept.map((r) => [r.channel, r.source, !!r.byUserId, !!r.revokedAt]), events, audits });

    const b = await person({ PUSH: true });
    const r2 = await save(b, { name: "แก้ชื่อเฉย ๆ", marketingConsent: false });
    const c = await person({ LINE: true });
    const r3 = await save(c, { name: "ไม่ส่งช่องนี้" });
    chk("6.3", "ธงไม่ได้ติ๊กอยู่แล้ว (ยินยอมเฉพาะ PUSH) หรือไม่ส่งช่องนี้มา → ไม่ถอนอะไร", r2.ok && r3.ok && same(await rowsOf(b), { PUSH: true }) && same(await see(c), { flag: true, rows: { LINE: true } }), "ไม่ถอน", { r2: r2.msg, r3: r3.msg, b: await rowsOf(b), c: await see(c) });

    const t4 = `cr${rand}b`;
    const d = await person({}, tagged(t4));
    const r4 = await save(d, { name: "ติ๊กเพิ่ม", marketingConsent: true });
    chk("6.4", "ติ๊กเพิ่ม → ไม่สร้างความยินยอมรายช่องทาง แคมเปญยังไม่เลือก", r4.ok && same(await rowsOf(d), {}) && (await reach(t4)) === 0, "ไม่มีแถว", { r4: r4.msg, s: await see(d) });
  });

  await section("7", async () => {
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    const t1 = `cr${rand}c`;
    const [k, mid, old] = [await person({ EMAIL: true, LINE: true }, tagged(t1)), await person({}), await person({})];
    await merge(mid, old);
    await merge(k, mid); // สาย old → mid → k
    const before = await reach(t1);
    const wd = await run(grant(old, "EMAIL", false));
    chk("7.1", "ถอนด้วยรหัสที่ถูกรวมไปแล้ว (สองทอด) → ถอนที่คนที่เก็บไว้ แคมเปญไม่เลือกอีก · ช่องอื่นคงเดิม · ไม่มีแถวค้างที่รหัสเก่า", before === 1 && wd.ok && wd.val?.granted === false && (await reach(t1)) === 0 && same(await see(k), { flag: true, rows: { EMAIL: false, LINE: true } }) && same(await rowsOf(old), {}) && same(await rowsOf(mid), {}), "EMAIL false ที่คนสุดท้าย", { before, wd: wd.msg, k: await see(k), old: await rowsOf(old), mid: await rowsOf(mid) });
    const ev = await P.outboxEvent.findFirst({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: k } }, orderBy: { createdAt: "desc" } });
    const au = await P.auditLog.findFirst({ where: { tenantId: T, action: "member.privacy.consent", targetId: k }, orderBy: { createdAt: "desc" } });
    chk("7.2", "เหตุการณ์และสมุดตรวจชี้คนที่ถูกถอนจริง · สมุดตรวจจดรหัสที่ส่งมา", ev?.payload?.granted === false && JSON.stringify(au ?? {}).includes(old), "ชี้คนที่เก็บไว้", { ev: ev?.payload, au });

    const give = await run(grant(old, "EMAIL", true));
    chk("7.3", "ให้ความยินยอมด้วยรหัสที่ถูกรวมแล้ว → 409 ภาษาไทย ไม่เขียนที่ไหนเลย", !give.ok && give.status === 409 && /[ก-๙]/.test(give.msg ?? "") && same(await rowsOf(old), {}) && (await rowsOf(k)).EMAIL === false, "409", { give: [give.ok, give.status, give.msg], old: await rowsOf(old), k: await rowsOf(k) });

    const form = await run(SV.updateCustomer({ tenantId: T }, old, { name: "รหัสเก่า", marketingConsent: false }, owner));
    const kFlagOnly = await see(k);
    const [k2, m2] = [await person({ LINE: true }), await person({ LINE: true })];
    await merge(k2, m2);
    const form2 = await run(SV.updateCustomer({ tenantId: T }, m2, { name: "รหัสเก่า", marketingConsent: false }, owner));
    chk("7.4", "เอาติ๊กออกที่หน้าของรหัสที่ถูกรวมแล้ว → ถอนที่คนที่เก็บไว้ · รหัสที่ไม่ได้ติ๊กอยู่ไม่ถอนใคร", form.ok && kFlagOnly.rows.LINE === true && form2.ok && same(await see(k2), { flag: false, rows: { EMAIL: false, LINE: false, SMS: false } }) && same(await rowsOf(m2), {}), "k2 ถอนครบ", { form: form.msg, kFlagOnly, form2: form2.msg, k2: await see(k2) });

    if (typeof M.lockConsents === "function") {
      const st: Any[] = await P.$transaction((tx: Any) => M.lockConsents(ctx, old, tx));
      chk("7.5", "lockConsents ด้วยรหัสที่ถูกรวมแล้ว → สถานะของคนที่เก็บไว้", same([st.find((x) => x.channel === "EMAIL")?.granted, st.find((x) => x.channel === "LINE")?.granted], [false, true]), "false true", st.map((x) => [x.channel, x.granted]));
    }

    const ring: unknown[] = [];
    for (const from of [0, 1, 2]) {
      const ids = [await person({ LINE: true }), await person({ LINE: true, EMAIL: true }), await person({})];
      for (let i = 0; i < 3; i += 1) await P.customer.update({ where: { id: ids[i] }, data: { status: i === 1 ? "ACTIVE" : "MERGED", mergedIntoId: ids[(i + 1) % 3] } });
      const give = await run(grant(ids[from]!, "LINE", true));
      const take = await run(grant(ids[from]!, "LINE", false));
      const all = await Promise.all(ids.map((id) => see(id)));
      if (give.status !== 409 || !take.ok || all.some((s) => s.rows.LINE === true) || all[0]!.flag || !all[1]!.flag) ring.push([from, give.status, take.msg, all]);
    }
    chk("7.6", "ข้อมูลการรวมวนกันเอง: ถอนได้จากทุกรหัส มีผลทุกรหัสในวง ธงตรงแถว · ให้ = 409", ring.length === 0, "ถอนครบวง", ring);

    // รหัสที่ถูกรวมแล้วถูกเปิดกลับเป็นใช้งาน = ยังเป็นผู้รับของแคมเปญ
    const reopened = async (tag: string, kRows: Record<string, boolean>, mRows: Record<string, boolean>) => {
      const [k, m] = [await person({}, tagged(tag)), await person({}, { email: `m-${tag}@qc.invalid`, tags: [tag] })];
      await merge(k, m);
      await P.customer.update({ where: { id: m }, data: { status: "ACTIVE" } }); // ข้อมูลเดิมก่อนมีกฎห้ามเปิดกลับ
      for (const [id, rows] of [[k, kRows], [m, mRows]] as const) {
        for (const channel of Object.keys(rows)) await P.memberConsent.create({ data: { tenantId: T, customerId: id, channel, granted: rows[channel], source: "SIGNUP_FORM", grantedAt: new Date() } });
        await P.customer.update({ where: { id }, data: { marketingConsent: true } });
      }
      return [k, m] as const;
    };
    const t9 = `cr${rand}e`;
    const [k9, m9] = await reopened(t9, { EMAIL: true }, { EMAIL: true, LINE: true });
    const r9 = await reach(t9);
    const wd9 = await run(grant(m9, "EMAIL", false));
    chk("7.9", "รหัสที่ถูกเปิดกลับยังมีแถวยินยอมของตัวเอง: ถอนที่รหัสนั้น → แคมเปญไม่เลือกทั้งสองคน · ช่องอื่นคงเดิม", r9 === 2 && wd9.ok && (await reach(t9)) === 0 && same(await see(k9), { flag: false, rows: { EMAIL: false } }) && same(await see(m9), { flag: true, rows: { EMAIL: false, LINE: true } }), "2 → 0", { r9, wd9: wd9.msg, after: await reach(t9), k: await see(k9), m: await see(m9) });

    const st9: Any[] = typeof M.lockConsents === "function" ? await P.$transaction((tx: Any) => M.lockConsents(ctx, m9, tx)) : [];
    chk("7.10", "lockConsents: คนที่เก็บไว้ไม่ยินยอม/ไม่เคยถาม แต่รหัสในสายยังยินยอม → ยินยอม (ผู้เรียกจึงไม่ข้ามการถอน)", same(["EMAIL", "LINE"].map((c) => st9.find((x) => x.channel === c)?.granted), [false, true]), "false true", st9.map((x) => [x.channel, x.granted]));

    const back = [await run(merge(m9, k9)), await run(merge(k9, m9)), await run(merge(m9, await person({})))];
    const okMerge = await run(merge(k9, await person({})));
    const links = (await P.customer.findUnique({ where: { id: k9 }, select: { mergedIntoId: true, status: true } })) as Any;
    chk("7.11", "รวมด้วยรหัสที่เคยถูกรวมแล้ว (ฝั่งใดก็ได้) → 409 ไม่เกิดวง · คนที่เก็บไว้รวมคนใหม่เข้ามาได้ตามปกติ", back.every((b) => b.status === 409 && /[ก-๙]/.test(b.msg ?? "")) && okMerge.ok && links.mergedIntoId === null && links.status === "ACTIVE", "409 ×3 แล้วรวมได้", { back: back.map((b) => [b.ok, b.status, b.msg]), okMerge: okMerge.msg, links });

    const t12 = `cr${rand}f`;
    const [k12, m12] = await reopened(t12, { EMAIL: true }, { EMAIL: true, LINE: true });
    const r12 = await reach(t12);
    const u12 = await run(SV.updateCustomer({ tenantId: T }, m12, { name: "เปิดกลับ", marketingConsent: false }, owner));
    chk("7.12", "เอาติ๊กออกที่รหัสที่ถูกเปิดกลับ → ถอนทุกแถวของทั้งสาย แคมเปญไม่เลือกใคร", r12 === 2 && u12.ok && (await reach(t12)) === 0 && same(await see(m12), { flag: false, rows: { EMAIL: false, LINE: false } }) && same(await see(k12), { flag: false, rows: { EMAIL: false, LINE: false, SMS: false } }), "2 → 0", { r12, u12: u12.msg, m: await see(m12), k: await see(k12) });

    const [k13, m13] = await reopened(`cr${rand}g`, {}, {});
    const u13 = await run(SV.updateCustomer({ tenantId: T }, m13, { name: "ธงล้วน", marketingConsent: false }, owner));
    const act13 = await P.memberActivity.count({ where: { customerId: k13, type: "MARKETING_FLAG_OFF" } });
    chk("7.13", "เอาติ๊กออกที่รหัสที่ถูกรวม โดยไม่มีแถวรายช่องทาง → ถอนครบสามช่องที่คนที่เก็บไว้ ธงดับทั้งคู่", u13.ok && act13 === 1 && same(await see(k13), { flag: false, rows: { EMAIL: false, LINE: false, SMS: false } }) && same(await see(m13), { flag: false, rows: {} }), "ดับทั้งคู่ หลักฐาน 1", { u13: u13.msg, act13, k: await see(k13), m: await see(m13) });

    const odd: unknown[] = [];
    for (const status of ["ACTIVE", "SUSPENDED", "CLOSED"]) {
      const [k3, m3] = [await person({ LINE: true }), await person({ LINE: true })];
      await merge(k3, m3);
      await P.customer.update({ where: { id: m3 }, data: { status } });
      const no = await run(grant(m3, "SMS", true));
      const yes = await run(grant(m3, "LINE", false));
      const s3 = await see(k3);
      if (no.status !== 409 || !yes.ok || !same(s3, { flag: false, rows: { LINE: false } }) || !same(await rowsOf(m3), {})) odd.push([status, no.ok, no.status, yes.msg, s3, await rowsOf(m3)]);
    }
    chk("7.8", "รหัสที่ถูกรวมแล้วแต่ถูกเปลี่ยนสถานะทีหลัง (ใช้งาน/ระงับ/ปิด): ถอนยังไปถึงคนที่เก็บไว้ · ให้ยังได้ 409", odd.length === 0, "ครบทุกสถานะ", odd);

    const s = await person({ EMAIL: true });
    const token = `cs_${randomBytes(24).toString("hex")}`;
    const { sha256 } = (await import("@/lib/core/hash")) as Any;
    await P.customerSession.create({ data: { tenantId: T, customerId: s, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3_600_000) } });
    const { getCustomerSession } = (await import("@/lib/modules/member/customer-session" as string)) as Any;
    const live = await getCustomerSession(token);
    await merge(await person({}), s);
    chk("7.7", "ลูกค้าที่ล็อกอินค้างไว้ก่อนถูกรวม → ต้องเข้าใหม่ (ไม่เห็นหน้าความยินยอมของรหัสที่ปิดแล้ว)", live?.customerId === s && (await getCustomerSession(token)) === null, "null", live, "MAJOR");
  });

  // ═══ 8 กติกาการรวม (มติเจ้าของ 31 ธ.ค.): ถอนจริงชนะ · ไม่ติ๊กตอนสมัครไม่นับเป็นถอน ═══
  await section("8", async () => {
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    /** สมาชิกที่สร้างผ่าน createMember จริง — `consents`/`source` แบบเดียวกับทางเข้านั้น (join.ts · register-member.ts · ฟอร์มพนักงาน · CRM · API) */
    let ph = 0;
    const signup = async (source: string, row: string, granted: boolean, sourceDetail: Any = {}): Promise<string> => {
      ph += 1;
      const phone = `09${String(10_000_000 + ((parseInt(rand, 16) + ph * 7919) % 89_999_999))}`;
      return (await PR.createMember(ctx, owner, { phone, name: `สมัคร ${ph}`, source, sourceDetail, consents: [{ channel: "LINE", granted, source: row }] })).customerId as string;
    };
    const POS = { heardFrom: "WALK_IN" };
    const kinds: Record<string, { make: () => Promise<string>; v: "yes" | "quit" | "off" | "none" }> = {
      "ยินยอม": { v: "yes", make: () => signup("LIFF", "LIFF", true) },
      "ถอนจริง": { v: "quit", make: async () => { const id = await signup("LIFF", "LIFF", true); await withdraw(id, "LINE"); return id; } },
      "ไม่ติ๊กที่หน้าขาย": { v: "off", make: () => signup("POS", "STAFF", false, POS) },
      "ไม่ติ๊กตอนสมัครเอง": { v: "off", make: () => signup("LIFF", "LIFF", false, { via: "join" }) },
      "ไม่มีแถว": { v: "none", make: () => person({}) },
    };
    let n = 0;
    for (const [kn, kk] of Object.entries(kinds)) for (const [mn, mm] of Object.entries(kinds)) {
      n += 1;
      const vs = [kk.v, mm.v];
      const want = vs.includes("quit") ? false : vs.includes("yes") ? true : vs.includes("off") ? false : null;
      const [k, m] = [await kk.make(), await mm.make()];
      await merge(k, m);
      const s = await see(k);
      chk(`8.t${n}`, `คนที่เก็บไว้ ${kn} + คนที่ถูกรวม ${mn} → ${want === null ? "ไม่มีแถว" : want ? "ยินยอม" : "ไม่ยินยอม"} (แถวและธงรวม)`, same(s, { flag: want === true, rows: want === null ? {} : { LINE: want } }) && same(await rowsOf(m), {}), String(want), s);
    }

    // แยกไม่ได้/ไม่ใช่การไม่ติ๊ก = ถอนจริง (อีกฝั่งยินยอม)
    const strict: Record<string, () => Promise<string>> = {
      "แปลงจาก CRM (คัดลอกการขอไม่รับ)": () => signup("CRM", "STAFF", false, { crmContactId: "x" }),
      "สร้างผ่าน API": () => signup("API", "API", false),
      "พนักงานบันทึกว่าไม่รับ หลังไม่ติ๊กที่หน้าขาย": async () => { const id = await signup("POS", "STAFF", false, POS); await grant(id, "LINE", false); return id; },
      "ลบข้อมูลส่วนบุคคล": async () => { const id = await signup("LIFF", "LIFF", true); await PV.eraseMember(ctx, id); return id; },
      "ย้ายข้อมูลเดิม (IMPORT ไม่มีเวลา)": async () => { const id = await person({}); await P.memberConsent.create({ data: { tenantId: T, customerId: id, channel: "LINE", granted: false, source: "IMPORT" } }); return id; },
    };
    const leak: unknown[] = [];
    for (const [name, make] of Object.entries(strict)) for (const flip of [false, true]) {
      const [no, yes] = [await make(), await signup("LIFF", "LIFF", true)];
      const erased = name.startsWith("ลบข้อมูล"); // คนที่ลบข้อมูลแล้วเป็นคนที่เก็บไว้ไม่ได้ (ดู 10.3)
      const [k, m] = flip || erased ? [yes, no] : [no, yes];
      await merge(k, m);
      const s = await see(k);
      if (!same(s, { flag: false, rows: { LINE: false } })) leak.push([name, flip, s]);
    }
    chk("8.14", "ไม่ยินยอมที่ไม่ใช่การไม่ติ๊กตอนสมัคร (CRM · API · พนักงานบันทึก · ลบข้อมูล · ข้อมูลเดิม) + ยินยอม → ไม่ยินยอม ทั้งสองทิศ", leak.length === 0, "ไม่ยินยอมทั้งหมด", leak);
    const web = await signup("WALK_IN", "SIGNUP_FORM", false);
    await merge(web, await signup("LIFF", "LIFF", true));
    chk("8.15", "ไม่ติ๊กในฟอร์มสมัครของพนักงาน + ยินยอม → ยินยอม", same(await see(web), { flag: true, rows: { LINE: true } }), "ยินยอม", await see(web));

    // รวมหลายทอด: หลักฐานต้องไม่หาย
    const g1 = await person({});
    await merge(g1, await kinds["ไม่ติ๊กที่หน้าขาย"]!.make());
    await merge(g1, await kinds["ยินยอม"]!.make());
    const g2 = await kinds["ไม่ติ๊กที่หน้าขาย"]!.make();
    await merge(g2, await kinds["ถอนจริง"]!.make());
    const mid2 = (await P.memberConsent.findFirst({ where: { customerId: g2, channel: "LINE" } })) as Any;
    await merge(g2, await kinds["ยินยอม"]!.make());
    chk("8.16", "รวมหลายทอด: การไม่ติ๊กที่ย้ายมายังไม่นับเป็นถอน · การถอนที่รวมเข้าแถวไม่ติ๊กยังชนะการรวมครั้งถัดไป", same((await see(g1)).rows, { LINE: true }) && mid2?.source === "CUSTOMER_SELF" && same(await see(g2), { flag: false, rows: { LINE: false } }), "ยินยอม / ไม่ยินยอม", { g1: await see(g1), mid2, g2: await see(g2) });

    const h1 = await kinds["ไม่ติ๊กที่หน้าขาย"]!.make();
    const y1 = await kinds["ยินยอม"]!.make();
    const yRow = (await P.memberConsent.findFirst({ where: { customerId: y1, channel: "LINE" } })) as Any;
    await merge(h1, y1);
    const hRow = (await P.memberConsent.findFirst({ where: { customerId: h1, channel: "LINE" } })) as Any;
    const hAct = (await P.memberActivity.findFirst({ where: { customerId: h1, type: "MERGED_IN" } })) as Any;
    const hAud = (await P.auditLog.findFirst({ where: { tenantId: T, action: "member.merged", targetId: h1 } })) as Any;
    const hEv = (await P.outboxEvent.findMany({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: h1 } } })) as Any[];
    chk("8.17", "ความยินยอมที่ชนะการไม่ติ๊ก: เวลา/ที่มาของคนที่ยินยอมอยู่ในแถว · ประวัติและสมุดตรวจบอกที่มา · เหตุการณ์หนึ่งครั้ง", hRow?.source === "LIFF" && hRow.grantedAt?.getTime() === yRow.grantedAt.getTime() && hRow.revokedAt === null && [hAct?.data, hAud?.after].every((v) => v?.consentAgreed?.length === 1 && v.consentAgreed[0].from === y1 && !v.consentRefused) && hEv.length === 1 && hEv[0].payload.granted === true, "มีหลักฐาน", { hRow, hAct: hAct?.data, hAud: hAud?.after, hEv: hEv.map((e) => e.payload) });

    const pos = (await import("node:fs")).readFileSync("src/lib/modules/pos/register-member.ts", "utf8");
    const join = (await import("node:fs")).readFileSync("src/lib/modules/member/join.ts", "utf8");
    chk("8.18", "ทางสมัครจริงยังส่งรูปเดียวกับที่เกณฑ์ใช้ (หน้าขาย: ที่มา POS + STAFF · สมัครเอง: LIFF)", /source: "POS",[\s\S]{0,300}source: "STAFF"/.test(pos) && /granted: c\?\.granted === true, source: "LIFF"/.test(join), "ตรง", "รูปเปลี่ยน", "MAJOR");
  });

  // ═══ 9 รหัสที่ถูกรวมแล้วห้ามเปิดกลับ (มติเจ้าของ 31 ธ.ค.) ═══
  await section("9", async () => {
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    const statusOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { status: true } })).status as string;
    const [k, m] = [await person({}), await person({})];
    await merge(k, m);
    const tries: Out[] = [];
    for (const st of ["ACTIVE", "SUSPENDED", "CLOSED"]) { tries.push(await run(PR.setStatus(ctx, owner, m, st, "ทดสอบ"))); tries.push(await run(PR.updateMember(ctx, owner, m, { status: st }))); }
    chk("9.1", "เปลี่ยนสถานะรหัสที่ถูกรวมแล้ว (ตั้งสถานะ/แก้ข้อมูล · ทุกค่า) → 409 ภาษาไทย สถานะไม่เปลี่ยน", tries.every((r) => r.status === 409 && /ถูกรวมเข้ากับอีกรายการแล้ว/.test(r.msg ?? "")) && [0, 1].every((i) => /เปิดกลับไม่ได้/.test(tries[i]!.msg ?? "")) && [2, 3, 4, 5].every((i) => /เปลี่ยนสถานะไม่ได้/.test(tries[i]!.msg ?? "")) && (await statusOf(m)) === "MERGED", "409 ×6", { tries: tries.map((r) => [r.ok, r.status, r.msg]), st: await statusOf(m) });

    const [k2, m2] = [await person({ LINE: true }), await person({ LINE: true })];
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k2} FOR UPDATE`);
    const p = run(merge(k2, m2));
    const w1 = await untilWaiting(h.pid, 1, p);
    const late = run(PR.setStatus(ctx, owner, m2, "ACTIVE", "แทรก"));
    const w2 = await untilWaiting(h.pid, 2, late);
    await h.release();
    const [mr, sr] = await Promise.all([p, late]);
    chk("9.2", "เปลี่ยนสถานะแทรกระหว่างกำลังรวม → การรวมสำเร็จ คำสั่งที่แทรกได้ 409 รหัสยังเป็นถูกรวม", w1 && w2 && mr.ok && sr.status === 409 && (await statusOf(m2)) === "MERGED", "MERGED", { w1, w2, mr: mr.msg, sr: [sr.ok, sr.status, sr.msg], st: await statusOf(m2) });

    const er = await run(PV.eraseMember(ctx, m));
    const st1 = await statusOf(m);
    const back = await run(PR.setStatus(ctx, owner, m, "ACTIVE", "หลังลบ"));
    chk("9.3", "ลบข้อมูลของรหัสที่ถูกรวมแล้วยังทำได้ → ปิด ไม่ใช่ใช้งาน และเปิดกลับไม่ได้", er.ok && er.val?.erased === true && st1 === "CLOSED" && back.status === 409, "CLOSED + 409", { er: er.msg ?? er.val, st1, back: [back.ok, back.status] });

    const a = await person({});
    const r1 = await run(PR.setStatus(ctx, owner, a, "SUSPENDED", "ทดสอบ"));
    const r2 = await run(PR.setStatus(ctx, owner, a, "ACTIVE", "ทดสอบ"));
    const [k3, m3] = [await person({}), await person({})];
    await merge(k3, m3);
    await P.customer.update({ where: { id: m3 }, data: { status: "ACTIVE" } });
    const r3 = await run(PR.setStatus(ctx, owner, m3, "CLOSED", "ปิดรหัสค้าง"));
    const r4 = await run(PR.setStatus(ctx, owner, m3, "ACTIVE", "เปิด"));
    chk("9.4", "สมาชิกปกติระงับ/เปิดได้เหมือนเดิม · รหัสที่เคยถูกเปิดกลับไว้ก่อนหน้า ปิดได้แต่เปิดไม่ได้", r1.ok && r2.ok && r3.ok && r4.status === 409, "ได้ ได้ ได้ 409", [r1, r2, r3, r4].map((r) => [r.ok, r.status, r.msg]));

    const pid = async (name: string) => (await P.party.create({ data: { tenantId: T, name, kind: "PERSON" } })).id as string;
    const [pa, pb] = [await pid("ซ้ำ ก"), await pid("ซ้ำ ข")];
    const [da, db] = [await person({}, { partyId: pa }), await person({}, { partyId: pb })];
    const pair = (await P.partyMergeCandidate.create({ data: { tenantId: T, partyAId: pa, partyBId: pb, reason: "PHONE" } })).id as string;
    const has = async () => ((await PR.listDuplicates(ctx, owner, { pairId: pair })) as Any[]).length;
    const d0 = await has();
    await P.customer.update({ where: { id: db }, data: { mergedIntoId: da } });
    const d1 = await has();
    chk("9.5", "รายการคนซ้ำไม่เสนอรหัสที่เคยถูกรวมแล้ว (แม้สถานะเป็นใช้งาน)", d0 === 1 && d1 === 0, "1 → 0", [d0, d1]);
  });

  // ═══ 8ข หลักฐานของการถอน ═══
  await section("8b", async () => {
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    // หลักฐานของการถอนตามมาที่แถวผลรวม
    const t = `cr${rand}d`;
    const at = new Date("2026-03-04T05:06:07.000Z");
    const [k, m] = [await person({ EMAIL: true, LINE: true, PUSH: true }, tagged(t)), await person({})];
    await P.memberConsent.create({ data: { tenantId: T, customerId: m, channel: "EMAIL", granted: false, source: "CUSTOMER_SELF", policyVersion: 3, revokedAt: at } });
    const before = await reach(t);
    await merge(k, m);
    const row = await P.memberConsent.findFirst({ where: { customerId: k, channel: "EMAIL" } });
    const act = await P.memberActivity.findFirst({ where: { customerId: k, type: "MERGED_IN" } });
    const au = await P.auditLog.findFirst({ where: { tenantId: T, action: "member.merged", targetId: k } });
    const ev = await P.outboxEvent.count({ where: { tenantId: T, type: "member.consent.changed", payload: { path: ["customerId"], equals: k } } });
    const proof = [{ channel: "EMAIL", from: m, source: "CUSTOMER_SELF", revokedAt: at.toISOString() }];
    const sameProof = (v: Any) => Array.isArray(v) && v.length === 1 && Object.entries(proof[0]!).every(([key, x]) => v[0][key] === x);
    chk("8.10", "การถอนของคนที่ถูกรวม: เวลา/ที่มา/เวอร์ชันนโยบายเดิมอยู่ในแถวผลรวม · แคมเปญไม่เลือกอีก · ช่องอื่นคงเดิม", before === 1 && (await reach(t)) === 0 && row?.granted === false && row.source === "CUSTOMER_SELF" && row.policyVersion === 3 && row.grantedAt === null && row.revokedAt?.getTime() === at.getTime() && same(await see(k), { flag: true, rows: { EMAIL: false, LINE: true, PUSH: true } }), "คงหลักฐาน", { before, row, s: await see(k) });
    chk("8.11", "ประวัติและสมุดตรวจของการรวมบอกช่องทางและคนที่ไม่ยินยอม · เหตุการณ์เปลี่ยนความยินยอมหนึ่งครั้ง", sameProof(act?.data?.consentRefused) && sameProof(au?.after?.consentRefused) && /ไม่รับข่าวสาร/.test(act?.summary ?? "") && ev === 1, "มีหลักฐาน", { act, au: au?.after, ev });

    const [k2, m2] = [await person({}), await person({ LINE: true })];
    await P.memberConsent.create({ data: { tenantId: T, customerId: k2, channel: "LINE", granted: false, source: "LIFF", revokedAt: at } });
    await merge(k2, m2);
    const own = await P.memberConsent.findFirst({ where: { customerId: k2, channel: "LINE" } });
    const act2 = await P.memberActivity.findFirst({ where: { customerId: k2, type: "MERGED_IN" } });
    chk("8.12", "คนที่เก็บไว้ถอนไว้เอง: แถวเดิมไม่ถูกแตะ · ประวัติบอกว่าคนที่เก็บไว้เป็นคนไม่ยินยอม", own?.granted === false && own.source === "LIFF" && own.revokedAt?.getTime() === at.getTime() && act2?.data?.consentRefused?.[0]?.from === k2, "แถวเดิม", { own, act2 });
  });

  // ═══ 4 ตัวล็อกให้โมดูลอื่น (facade) ═══
  await section("4", async () => {
    const lock = M.lockConsents as undefined | ((c: Any, id: string, tx: Any) => Promise<Any[]>);
    chk("4.0", "facade สมาชิกมี lockConsents", typeof lock === "function", "function", typeof lock);
    if (!lock) return;
    const { consentChannels } = (await import("@/lib/core/channels")) as Any;
    const a = await person({ LINE: false });
    const st: Any[] = await P.$transaction((tx: Any) => lock(ctx, a, tx));
    chk("4.1", "คืนครบทุกช่องทาง แยก \"ไม่เคยมีแถว\" (null) กับ \"ไม่ยินยอม\" (false) · ไม่สร้างแถวใดค้างไว้", st.length === consentChannels().length && st.find((x) => x.channel === "LINE")?.granted === false && st.filter((x) => x.channel !== "LINE").every((x) => x.granted === null) && same(await rowsOf(a), { LINE: false }), "null/false", { st: st.map((x) => [x.channel, x.granted]), rows: await rowsOf(a) });

    const r2 = await run(P.$transaction(async (tx: Any) => {
      await lock(ctx, a, tx);
      await grant(a, "EMAIL", true, tx);
      await grant(a, "SMS", true, tx);
      await lock(ctx, a, tx);
      return (await PV.getConsents(ctx, a, tx)).find((x: Any) => x.channel === "EMAIL")?.granted;
    }));
    chk("4.2", "เรียกคู่กับ setConsent/getConsents ในธุรกรรมเดียว ไม่ติดล็อกตัวเอง", r2.ok && r2.val === true && same(await see(a), { flag: true, rows: { EMAIL: true, LINE: false, SMS: true } }), "true", { r2: r2.msg ?? r2.val, s: await see(a) });

    // แบบที่ CRM ใช้: ล็อก → เทียบ → เขียน · อีกฝั่งบันทึกอยู่ก่อน
    const b = await person({ LINE: true });
    const h = await hold((tx) => withdraw(b, "LINE", tx));
    const crm = run(P.$transaction(async (tx: Any) => {
      const cur = (await lock(ctx, b, tx)).find((x) => x.channel === "LINE")?.granted;
      if (cur !== true) return { moved: cur };
      await grant(b, "LINE", true, tx);
      return { wrote: true };
    }, { timeout: 30_000 }));
    const w = await untilWaiting(h.pid, 1, crm);
    await h.release();
    const c = await crm;
    chk("4.3", "ล็อกแล้วเทียบ: รอคนที่กำลังถอนจนจบ แล้วเห็นค่าใหม่ จึงไม่เขียนทับ", w && c.ok && c.val?.moved === false && same(await see(b), { flag: false, rows: { LINE: false } }), "moved=false", { w, c: c.msg ?? c.val, s: await see(b) });

    const d = await person({});
    const h2 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${d} FOR UPDATE`);
    const two = [["LINE", "EMAIL"], ["EMAIL", "LINE"]].map((order, i) => run(P.$transaction(async (tx: Any) => { await lock(ctx, d, tx); for (const ch of order) await grant(d, ch, i === 0, tx); }, { timeout: 30_000 })));
    const w2 = await untilWaiting(h2.pid, 2);
    await h2.release();
    const rr = await Promise.all(two);
    const s = await see(d);
    chk("4.4", "สองธุรกรรมเขียนสองช่องทางสลับลำดับกัน → ผ่านทั้งคู่ ไม่ล็อกไขว้ · ผลเป็นของฝั่งใดฝั่งหนึ่งทั้งก้อน", w2 && rr.every((x) => x.ok) && s.rows.LINE === s.rows.EMAIL && s.flag === s.rows.LINE, "ผ่านทั้งคู่", { w2, rr: rr.map((x) => x.msg), s });
  });

  // ═══ 5 ล็อกไขว้ และการแข่งกับ CRM ตัวจริงที่คิวเดียวกัน (`lockConsents` · ใบ C7) ═══
  await section("5", async () => {
    const isTxConflict = CL.isTxConflict as undefined | ((e: unknown) => boolean);
    const [x, y] = [await person({}), await person({})];
    const touch = (tx: Any, id: string) => tx.$executeRaw`UPDATE "Customer" SET "note" = 'x' WHERE "id" = ${id}`;
    const cross = async (one: string, two: string) => run(P.$transaction(async (tx: Any) => { await touch(tx, one); await sleep(1_000); await touch(tx, two); }, { timeout: 30_000 }));
    const viaModel = async (one: string, two: string) => run(P.$transaction(async (tx: Any) => { await tx.customer.update({ where: { id: one }, data: { note: "y" } }); await sleep(1_000); await tx.customer.update({ where: { id: two }, data: { note: "y" } }); }, { timeout: 30_000 }));
    const raw = (await Promise.all([cross(x, y), cross(y, x)])).filter((r) => !r.ok);
    const model = (await Promise.all([viaModel(x, y), viaModel(y, x)])).filter((r) => !r.ok);
    chk("5.1", "รู้จักล็อกไขว้จริงจากฐาน ทั้งคำสั่ง SQL ตรงและคำสั่งของตัวแบบ", raw.length === 1 && model.length === 1 && [raw[0]!, model[0]!].every((r) => isTxConflict?.(r.err) === true), "จับได้ทั้งสอง", { raw: raw.map((r) => r.msg), model: model.map((r) => r.msg), has: typeof isTxConflict });

    // ── แข่งกับคำสั่งจริงของ CRM (`consents.set` ที่ส่ง `expected`) ──
    // ใบ C7: CRM ใช้ `lockConsents` แล้ว ไม่ล็อก/จองแถวเอง ⇒ ข้อสอบถือคิว advisory ของลูกค้าไว้ รอจนทั้งสองคำสั่งต่อคิวจริง แล้วปล่อย · ทำทั้งสองลำดับ
    const CONS = (await import("@/lib/modules/crm/consents" as string)) as Any;
    const CONT = (await import("@/lib/modules/crm/contacts" as string)) as Any;
    const CRM = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
    const cx = { tenantId: T, systemId: CRM, actorUserId: userId };
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    let cn = 0;
    const contactOf = async (memberCustomerId: string): Promise<string> => {
      cn += 1;
      const r = await CONT.createContact(cx, owner, { firstName: `ผู้ติดต่อ${cn} ${rand}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + cn * 7919) % 89_999_999))}`, sourceKind: "CRM", force: true });
      await P.crmContact.update({ where: { id: r.contact.id }, data: { memberCustomerId } });
      return r.contact.id as string;
    };
    const crmSet = (contactId: string, channel: string, granted: boolean, opts: Any) => run(CONS.set(cx, owner, contactId, { channel, granted }, opts));
    /** แถวไม่ยินยอมที่ไม่มีเวลา = แถวจองของ CRM ที่หลุดค้าง */
    const stray = async (...ids: string[]) => P.memberConsent.count({ where: { customerId: { in: ids }, granted: false, revokedAt: null } }) as Promise<number>;
    /** หลักฐานต่อช่อง: [ยินยอม, ที่มา, ผู้ทำ, เวลา] */
    const evid = async (id: string) => Object.fromEntries(((await P.memberConsent.findMany({ where: { customerId: id } })) as Any[]).map((r) => [r.channel, [r.granted, r.source, r.byUserId, (r.grantedAt ?? r.revokedAt)?.getTime() ?? null]])) as Record<string, [boolean, string, string | null, number | null]>;
    /** ผู้ที่ต่อคิว advisory ตัวเดียวกับที่ `pid` ถืออยู่ (ไม่นับการรอแถว) */
    const queued = async (pid: number) => ((await P.$queryRaw`SELECT w.pid FROM pg_locks w JOIN pg_locks h ON h.locktype = 'advisory' AND h.granted AND h.pid = ${pid} AND h.database = w.database AND h.classid = w.classid AND h.objid = w.objid AND h.objsubid = w.objsubid WHERE w.locktype = 'advisory' AND NOT w.granted`) as { pid: number }[]).map((r) => Number(r.pid));
    const untilQueued = async (pid: number, n: number, p: Promise<unknown>): Promise<boolean> => {
      let over = false;
      void p.then(() => { over = true; });
      for (let i = 0; i < 150 && !over; i += 1) { if ((await queued(pid)).length >= n) return true; await sleep(60); }
      return (await queued(pid)).length >= n;
    };
    /** ตารางที่ผู้รอคิวแตะแบบล็อกแถว/เขียนไว้แล้ว (RowShare/RowExclusive) — ต้องว่าง: ถือแถวแล้วมารอคิว = ล็อกไขว้กับคนที่ถือคิวแล้วรอแถว */
    const grip: unknown[] = [];
    const touched = async (pid: number) => ((await P.$queryRaw`SELECT DISTINCT c.relname AS t FROM pg_locks l JOIN pg_class c ON c.oid = l.relation WHERE l.pid = ANY(${await queued(pid)}::int[]) AND l.granted AND l.mode IN ('RowShareLock', 'RowExclusiveLock') AND c.relname IN ('MemberConsent', 'Customer')`) as { t: string }[]).map((r) => r.t);
    /** C7: CRM รอที่คิว advisory แทนแถวจอง ⇒ ข้อสอบถือคิวเอง · `first` ต่อคิวก่อน `second` (คิวของฐานเรียงตามมาก่อน) แล้วปล่อย */
    const line = async (name: string, lockOn: string, first: () => Promise<Out>, second: () => Promise<Out>) => {
      const before = await evid(lockOn);
      const h = await hold((tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${lockOn}`}, 0))`);
      const a = first();
      const w1 = await untilQueued(h.pid, 1, a);
      if (name.endsWith("CRM ก่อน")) { const t = await touched(h.pid); if (!w1 || t.length > 0) grip.push([name, w1, t]); }
      const b = second();
      const w2 = await untilQueued(h.pid, 2, b);
      const still = same(await evid(lockOn), before); // ระหว่างรอ ยังไม่มีใครเขียนอะไร
      await sleep(50);
      const freed = Date.now();
      await h.release();
      const [ar, br] = await Promise.all([a, b]);
      return { met: w1 && w2 && still, freed, a: ar, b: br };
    };
    const race = async (name: string, lockOn: string, crm: () => Promise<Out>, ours: () => Promise<Out>) => { const r = await line(`${name} CRM ก่อน`, lockOn, crm, ours); return { met: r.met, freed: r.freed, crm: r.a, ours: r.b }; };
    const raceBack = async (name: string, lockOn: string, crm: () => Promise<Out>, ours: () => Promise<Out>) => { const r = await line(`${name} สมาชิกก่อน`, lockOn, ours, crm); return { met: r.met, freed: r.freed, crm: r.b, ours: r.a }; };
    const show = (r: { met: boolean; crm: Out; ours: Out }) => ({ met: r.met, crm: [r.crm.ok, (r.crm.err as Any)?.code, (r.crm.err as Any)?.current, r.crm.msg], ours: [r.ours.ok, r.ours.status, r.ours.msg] });
    /** CRM ถูกปฏิเสธพร้อมค่าปัจจุบัน */
    const refusedAs = (r: { crm: Out }, current: string) => !r.crm.ok && (r.crm.err as Any)?.code === "CONFLICT" && (r.crm.err as Any)?.current === current;
    /** ถอนโดยใคร หลังได้คิวจริง */
    const by = (e: [boolean, string, string | null, number | null] | undefined, who: "STAFF" | "SELF", freed: number) => !!e && e[0] === false && e[1] === (who === "STAFF" ? "STAFF" : "CUSTOMER_SELF") && e[2] === (who === "STAFF" ? userId : null) && (e[3] ?? 0) >= freed;

    for (const back of [false, true]) {
      const a1 = await person({ LINE: true, EMAIL: true, SMS: true });
      const c1 = await contactOf(a1);
      const r1 = await (back ? raceBack : race)("5.2", a1, () => crmSet(c1, "EMAIL", false, { expected: { granted: true } }), () => run(withdraw(a1, "LINE")));
      const v1 = await evid(a1);
      const inOrder = back ? v1.LINE![3]! <= v1.EMAIL![3]! : v1.EMAIL![3]! <= v1.LINE![3]!;
      chk(back ? "5.2b" : "5.2", `CRM ตัวจริงถอน EMAIL ชนกับลูกค้าถอน LINE (${back ? "ลูกค้า" : "CRM "}ได้คิวก่อน) → สำเร็จทั้งคู่ ผลครบสองคำสั่ง ผู้ทำและเวลาถูกคน เรียงตามคิว`, r1.met && r1.ours.ok && r1.crm.ok && same(await see(a1), { flag: true, rows: { EMAIL: false, LINE: false, SMS: true } }) && by(v1.EMAIL, "STAFF", r1.freed) && by(v1.LINE, "SELF", r1.freed) && inOrder && (await stray(a1)) === 0, "ครบสองคำสั่ง", { ...show(r1), freed: r1.freed, v1 });

      const a2 = await person({ LINE: true, SMS: true });
      const c2 = await contactOf(a2);
      const r2 = await (back ? raceBack : race)("5.3", a2, () => crmSet(c2, "LINE", true, { expected: { granted: true } }), () => run(withdraw(a2, "LINE")));
      const s2 = await see(a2);
      const v2 = await evid(a2);
      chk(back ? "5.3b" : "5.3", `CRM บันทึกยินยอม LINE ชนกับลูกค้าถอน LINE (ช่องเดียวกัน · ${back ? "ลูกค้าได้คิวก่อน → CRM เห็นการถอนแล้วได้ CONFLICT" : "CRM ได้คิวก่อน"}) → การถอนไม่หาย เป็นของลูกค้า ธงตรงแถว`, r2.met && r2.ours.ok && (back ? refusedAs(r2, "withdrawn") : r2.crm.ok) && same(s2, { flag: true, rows: { LINE: false, SMS: true } }) && by(v2.LINE, "SELF", r2.freed), "LINE false", { ...show(r2), s2, v2 });

      const [k3, m3] = [await person({ LINE: true, EMAIL: true, SMS: true }), await person({ LINE: false })];
      const c3 = await contactOf(k3);
      const own3 = (await evid(m3)).LINE;
      const r3 = await (back ? raceBack : race)("5.5", k3, () => crmSet(c3, "EMAIL", false, { expected: { granted: true } }), () => run(merge(k3, m3)));
      const v3 = await evid(k3);
      chk(back ? "5.5b" : "5.5", `CRM ตัวจริงถอน EMAIL ชนกับการรวม (อีกฝั่งถอน LINE · ${back ? "การรวม" : "CRM "}ได้คิวก่อน) → รวมสำเร็จ ทั้งสองการถอนอยู่ครบ หลักฐานของใครของมัน`, r3.met && r3.ours.ok && r3.crm.ok && same(await see(k3), { flag: true, rows: { EMAIL: false, LINE: false, SMS: true } }) && by(v3.EMAIL, "STAFF", r3.freed) && same(v3.LINE, own3) && (await stray(k3, m3)) === 0, "EMAIL LINE false", { ...show(r3), own3, v3 });

      // ช่องที่คนที่เก็บไว้ไม่เคยถาม · ความยินยอมย้ายมากับการรวม: ก่อนรวม = ไม่ตรงที่คาด ไม่เขียน · หลังรวม = ตรง ถอนจริง
      const [k4, m4] = [await person({ SMS: true }), await person({ EMAIL: true })];
      const c4 = await contactOf(k4);
      const own4 = (await evid(m4)).EMAIL;
      const r4 = await (back ? raceBack : race)("5.6", k4, () => crmSet(c4, "EMAIL", false, { expected: { granted: true } }), () => run(merge(k4, m4)));
      const s4 = await see(k4);
      const v4 = await evid(k4);
      chk(back ? "5.6b" : "5.6", back ? "การรวมย้ายความยินยอม EMAIL มาก่อน แล้ว CRM ที่รอคิวอยู่ถอน EMAIL → เห็นค่าที่ย้ายมา ถอนจริงในชื่อผู้กด" : "CRM ถอน EMAIL ที่ไม่เคยถามโดยคาดว่ายินยอม ชนกับการรวมที่กำลังย้ายความยินยอมมา → CONFLICT (ไม่เคยบันทึก) ไม่มีแถวจองค้าง ไม่ถูกนับเป็นการถอน", r4.met && r4.ours.ok && (back ? r4.crm.ok && by(v4.EMAIL, "STAFF", r4.freed) : refusedAs(r4, "none") && same(v4.EMAIL, own4)) && same(s4, { flag: true, rows: { EMAIL: !back, SMS: true } }) && (await stray(k4, m4)) === 0, `EMAIL ${!back}`, { ...show(r4), s4, own4, v4 });

      const a5 = await person({ LINE: true, SMS: true });
      const c5 = await contactOf(a5);
      const r5 = await (back ? raceBack : race)("5.7", a5, () => crmSet(c5, "EMAIL", true, { expected: { granted: null } }), () => run(SV.updateCustomer({ tenantId: T }, a5, { name: "เอาติ๊กออก", marketingConsent: false }, owner)));
      const s5 = await see(a5);
      const v5 = await evid(a5);
      chk(back ? "5.7b" : "5.7", `CRM ตัวจริงให้ EMAIL (ไม่เคยถาม) ชนกับพนักงานเอาติ๊กออก (${back ? "เอาติ๊กออกได้คิวก่อน → CRM ได้ CONFLICT" : "CRM ได้คิวก่อน → ความยินยอมที่เพิ่งให้ถูกถอนด้วย"}) → ถอนครบสามช่องในชื่อพนักงาน ธงตรงแถว`, r5.met && r5.ours.ok && (back ? refusedAs(r5, "withdrawn") : r5.crm.ok) && same(s5, { flag: false, rows: { EMAIL: false, LINE: false, SMS: false } }) && ["EMAIL", "LINE", "SMS"].every((c) => by(v5[c], "STAFF", r5.freed)) && (await stray(a5)) === 0, "สามช่อง false", { ...show(r5), s5, v5 });
    }
    chk("5.11", "CRM ที่กำลังรอคิวความยินยอม ไม่ถือ/ไม่จองแถว MemberConsent และไม่แตะแถว Customer ไว้ก่อน (ลำดับล็อกของ C7 — ไม่มีทางไขว้)", grip.length === 0, "ว่าง", grip);

    // แถวที่ CRM จองแล้วบันทึกสำเร็จ ต้องมีเวลาและที่มาจริงก่อนเข้ากติกาการรวม
    const [k6, m6] = [await person({}), await person({})];
    const c6 = await contactOf(k6);
    const g6 = await crmSet(c6, "LINE", true, { expected: { granted: null } });
    const n6 = await crmSet(c6, "EMAIL", true, { expected: { granted: true } });
    const y6 = await person({ EMAIL: true });
    const before6 = await rowsOf(k6);
    const mg6 = [await run(merge(k6, m6)), await run(merge(k6, y6))];
    chk("5.8", "แถวจองของ CRM: บันทึกสำเร็จ = แถวยินยอมจริง · ถูกปฏิเสธ = ไม่มีแถวเหลือ ⇒ รวมกับคนที่ยินยอมแล้วยังยินยอม", g6.ok && !n6.ok && (n6.err as Any)?.code === "CONFLICT" && same(before6, { LINE: true }) && mg6.every((r) => r.ok) && same(await see(k6), { flag: true, rows: { EMAIL: true, LINE: true } }), "ยินยอมทั้งคู่", { g6: g6.msg, n6: [(n6.err as Any)?.code, n6.msg], before6, mg6: mg6.map((r) => r.msg), s: await see(k6) });

    // ผู้ติดต่อยังชี้รหัสที่ถูกรวมแล้ว (ก่อนตัวรับ member.merged ย้ายให้)
    const old = async () => { const [k, m] = [await person({ LINE: true, EMAIL: true }), await person({})]; await merge(k, m); return { k, m, c: await contactOf(m) }; };
    const o1 = await old();
    // C7: `expected` ของรหัสเก่าเทียบกับสถานะจริงของสาย (คนที่เก็บไว้) — จอเก่าที่เห็น "ไม่เคยบันทึก" ได้ 409 พร้อมค่าจริง แล้วส่งซ้ำจึงถอน
    const was1 = await evid(o1.k);
    const e1 = await crmSet(o1.c, "LINE", false, { expected: { granted: null } });
    const e2 = await crmSet(o1.c, "EMAIL", false, { expected: { granted: false } });
    const e3 = await crmSet(o1.c, "SMS", true, { expected: { granted: null } });
    const e4 = await crmSet(o1.c, "EMAIL", true, { expected: { granted: true } });
    const code = (r: Out) => [r.ok, (r.err as Any)?.code, (r.err as Any)?.current];
    const view1 = ((await CONS.current(cx, owner, o1.c)) as Any).channels.find((x: Any) => x.channel === "LINE")?.granted;
    const quiet1 = same(await evid(o1.k), was1) && same(await rowsOf(o1.m), {}) && (await flagOf(o1.k)) === true;
    chk("5.9", "CRM ส่ง expected กับรหัสที่ถูกรวมแล้ว: ค่าที่คาดไม่ตรง = CONFLICT พร้อมค่าจริงของคนที่เก็บไว้ (จออ่านได้ค่าเดียวกัน) · ให้ = CONFLICT ไม่มี current · ไม่เขียนอะไรเลย", [e1, e2].every((r) => same(code(r), [false, "CONFLICT", "granted"])) && [e3, e4].every((r) => !r.ok && (r.err as Any)?.code === "CONFLICT" && (r.err as Any).current === undefined && /ถูกรวม/.test(r.msg ?? "")) && view1 === true && quiet1, "CONFLICT ×4", { e: [e1, e2, e3, e4].map((r) => [...code(r), r.msg]), view1, was1, k: await evid(o1.k), m: await rowsOf(o1.m) });
    const again1 = Date.now();
    const seen1 = ({ none: null, granted: true, withdrawn: false } as Record<string, boolean | null>)[(e1.err as Any)?.current];
    const e5 = await crmSet(o1.c, "LINE", false, { expected: { granted: seen1 ?? null } });
    const mid1 = await evid(o1.k);
    const line1 = mid1.LINE;
    const e6 = await crmSet(o1.c, "EMAIL", false, { expected: { granted: true } });
    const end1 = await evid(o1.k);
    chk("5.9b", "ส่งซ้ำด้วยค่าที่ 409 บอก → ถอนถึงคนที่เก็บไว้ทีละช่อง (STAFF · ผู้กด · เวลาที่ส่งซ้ำ) ช่องอื่นไม่ขยับ · ธงตรงแถว · ไม่มีแถวที่รหัสเก่า", seen1 === true && e5.ok && same(line1?.slice(0, 3), [false, "STAFF", userId]) && line1![3]! >= again1 && same(mid1.EMAIL, was1.EMAIL) && e6.ok && same(end1.LINE, line1) && same(end1.EMAIL?.slice(0, 3), [false, "STAFF", userId]) && end1.EMAIL![3]! >= line1![3]! && same(await see(o1.k), { flag: false, rows: { EMAIL: false, LINE: false } }) && same(await rowsOf(o1.m), {}) && (await stray(o1.k, o1.m)) === 0, "ถอนครบ", { seen1, e5: e5.msg, e6: e6.msg, was1, mid1, end1, m: await rowsOf(o1.m), flag: await flagOf(o1.k) });
    const o2 = await old();
    const f1 = await crmSet(o2.c, "LINE", false, { ifChanged: true });
    const f2 = await crmSet(o2.c, "EMAIL", true, { ifChanged: true });
    chk("5.10", "CRM ส่ง ifChanged กับรหัสที่ถูกรวมแล้ว: ถอนไปถึงคนที่เก็บไว้ · ให้ = CONFLICT", f1.ok && f1.val?.unchanged !== true && !f2.ok && (f2.err as Any)?.code === "CONFLICT" && same(await see(o2.k), { flag: true, rows: { EMAIL: true, LINE: false } }), "LINE false · CONFLICT", { f1: f1.msg ?? f1.val, f2: [(f2.err as Any)?.code, f2.msg], k: await see(o2.k) });
    const o3 = await old();
    await P.memberConsent.create({ data: { tenantId: T, customerId: o3.m, channel: "LINE", granted: false, source: "STAFF", revokedAt: new Date() } });
    const g1 = await crmSet(o3.c, "LINE", false, { ifChanged: true });
    chk("5.12", "รหัสเก่ามีแถวไม่ยินยอมค้าง + ifChanged ถอน (C7: เดิมถูกข้าม) → ไม่ตอบ unchanged · ถอนถึงคนที่เก็บไว้พร้อมผู้กด", g1.ok && g1.val?.unchanged !== true && same(await see(o3.k), { flag: true, rows: { EMAIL: true, LINE: false } }) && same((await evid(o3.k)).LINE?.slice(0, 3), [false, "STAFF", userId]), "LINE false", { g1: g1.msg ?? g1.val, k: await see(o3.k), e: await evid(o3.k) });

    const retry = CL.retryTxConflict as undefined | ((f: () => Promise<Any>) => Promise<Any>);
    let n = 0;
    const always = await run(Promise.resolve().then(() => retry!(async () => { n += 1; throw Object.assign(new Error("deadlock detected"), { code: "P2034" }); })));
    let once = 0;
    const other = await run(Promise.resolve().then(() => retry!(async () => { once += 1; throw new Error("อื่น"); })));
    chk("5.4", "ชนไม่เลิก = หยุดตามจำนวนรอบแล้วตอบ 409 ภาษาไทย · ข้อผิดพลาดอื่นไม่ทำซ้ำ", n > 1 && n <= 5 && always.status === 409 && /[ก-๙]/.test(always.msg ?? "") && once === 1 && other.msg === "อื่น", "409 / 1 รอบ", { n, always: [always.status, always.msg], once, other: other.msg });
  });

  // ═══ 10 ถอนจริงบนแถวที่เป็น "ไม่ติ๊กตอนสมัคร" อยู่แล้ว ต้องกลายเป็นถอนจริง ═══
  await section("10", async () => {
    const CONS = (await import("@/lib/modules/crm/consents" as string)) as Any;
    const CONT = (await import("@/lib/modules/crm/contacts" as string)) as Any;
    const CRM = (await createSystem(T, "CRM", `งานขายสอง ${rand}`)).id as string;
    const cx = { tenantId: T, systemId: CRM, actorUserId: userId };
    const merge = (keepId: string, mergeId: string) => PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" });
    let i = 0;
    const phone = () => { i += 1; return `06${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`; };
    const signup = async (rows: Record<string, boolean>): Promise<string> =>
      (await PR.createMember(ctx, owner, { phone: phone(), name: `สมัครสอง ${i}`, source: "LIFF", consents: Object.entries(rows).map(([channel, granted]) => ({ channel, granted, source: "LIFF" })) })).customerId as string;
    const contactOf = async (memberCustomerId: string | null, samePhoneAs?: string): Promise<string> => {
      const tel = samePhoneAs ? (await P.customer.findUnique({ where: { id: samePhoneAs } })).phone : phone();
      const r = await CONT.createContact(cx, owner, { firstName: `คู่ค้า ${phone()}`, phone: tel, sourceKind: "CRM", force: true });
      if (memberCustomerId) await P.crmContact.update({ where: { id: r.contact.id }, data: { memberCustomerId } });
      return r.contact.id as string;
    };
    const link = (contactId: string, memberCustomerId: string) => P.crmContact.update({ where: { id: contactId }, data: { memberCustomerId } });
    const optOut = (contactId: string, on: boolean) => CONT.setOptOut(cx, owner, contactId, { optOut: on });
    /** คนที่ไม่ได้ติ๊ก EMAIL แล้วขอไม่รับทางใดทางหนึ่ง */
    const quit: Record<string, () => Promise<string>> = {
      "พนักงานเอาติ๊กออก (updateCustomer)": async () => { const id = await signup({ LINE: true, EMAIL: false }); await SV.updateCustomer({ tenantId: T }, id, { name: "เลิกรับ", marketingConsent: false }, owner); return id; },
      "ลูกค้ากดไม่รับเอง (setConsent)": async () => { const id = await signup({ EMAIL: false }); await withdraw(id, "EMAIL"); return id; },
      "CRM ขอไม่รับทุกช่อง (setOptOut)": async () => { const id = await signup({ EMAIL: false }); await optOut(await contactOf(id), true); return id; },
      "แจ้งสแปม (ธงอีเมล + ifChanged)": async () => { const id = await signup({ EMAIL: false }); const c = await contactOf(id); await P.$transaction((tx: Any) => CONT.markEmailOptOutInTx(tx, cx, c)); await CONS.set(cx, owner, c, { channel: "EMAIL", granted: false, source: "UNSUBSCRIBE" }, { ifChanged: true }); return id; },
      "CRM บันทึกไม่รับก่อนผูกสมาชิก": async () => { const id = await signup({ EMAIL: false }); const c = await contactOf(null); await CONS.set(cx, owner, c, { channel: "EMAIL", granted: false }); await link(c, id); return id; },
    };
    let n = 0;
    for (const [name, make] of Object.entries(quit)) {
      n += 1;
      const out: unknown[] = [];
      for (const flip of [false, true]) {
        const [no, yes] = [await make(), await signup({ EMAIL: true })];
        const [k, m] = flip ? [yes, no] : [no, yes];
        await merge(k, m);
        const got = (await rowsOf(k)).EMAIL;
        if (got !== false) out.push([flip ? "เป็นคนที่ถูกรวม" : "เป็นคนที่เก็บไว้", got]);
      }
      chk(`10.1${"abcde"[n - 1]}`, `ไม่ติ๊กตอนสมัคร → ${name} → รวมกับคนที่ยินยอม = ไม่ยินยอม ทั้งสองทิศ`, out.length === 0, "ไม่ยินยอม", out);
    }
    const plain = await signup({ EMAIL: false });
    await contactOf(plain);
    await merge(plain, await signup({ EMAIL: true }));
    chk("10.2", "ตัวเทียบ: ผูกผู้ติดต่อ CRM ที่ไม่ได้ขอไม่รับ → ไม่ติ๊กยังไม่นับเป็นการถอน", (await rowsOf(plain)).EMAIL === true, "ยินยอม", await rowsOf(plain));

    const e1 = await signup({ EMAIL: false, LINE: true });
    const er = await PV.eraseMember(ctx, e1);
    const y1 = await signup({ EMAIL: true, LINE: true });
    await merge(y1, e1);
    const e2 = await signup({ EMAIL: false });
    await PV.eraseMember(ctx, e2);
    const y2 = await signup({ EMAIL: true });
    const keepErased = await run(merge(e2, y2));
    const pii = (await P.customer.findUnique({ where: { id: e2 }, select: { phone: true, email: true, status: true } })) as Any;
    chk("10.3", "ลบข้อมูลของคนที่มีช่องไม่ติ๊ก: เป็นฝั่งที่ถูกรวม → ไม่ยินยอมทุกช่องที่เคยถาม · เป็นคนที่เก็บไว้ → 409 ไม่มีอะไรกลับไปอยู่บนรหัสที่ลบ", er.erased === true && same(await rowsOf(y1), { EMAIL: false, LINE: false }) && keepErased.status === 409 && /[ก-๙]/.test(keepErased.msg ?? "") && same(await rowsOf(e2), { EMAIL: false }) && pii.phone === null && pii.status === "CLOSED" && same(await rowsOf(y2), { EMAIL: true }), "ไม่ยินยอม / 409", { y1: await rowsOf(y1), keepErased: [keepErased.ok, keepErased.status, keepErased.msg], e2: await rowsOf(e2), pii });

    // C7: ผู้ติดต่อที่ผูกสมาชิก — การขอไม่รับประทับทุกช่องที่แถวสมาชิกทันทีพร้อมชื่อผู้กด (เดิมรอการรวมประทับแบบไม่มีชื่อ · ทางเดิมอยู่ที่ 10.6b/10.4b)
    const ALL = ((await import("@/lib/core/channels")) as Any).consentChannels().map((d: Any) => d.key).sort() as string[];
    const evidence = async (id: string) => Object.fromEntries(((await P.memberConsent.findMany({ where: { customerId: id }, orderBy: { channel: "asc" } })) as Any[]).map((r) => [r.channel, [r.granted, r.source, r.byUserId, r.grantedAt, r.revokedAt?.toISOString()]])) as Record<string, Any[]>;
    const pressOut = async (contactId: string, id: string) => {
      const t0 = Date.now();
      await optOut(contactId, true);
      const t1 = Date.now();
      const ev = await evidence(id);
      return { ev, ok: same(Object.keys(ev), ALL) && Object.values(ev).every((v) => v[0] === false && v[1] === "STAFF" && v[2] === userId && v[3] === null && Date.parse(v[4]) >= t0 && Date.parse(v[4]) <= t1) };
    };
    const [o1, o2] = [await signup({ EMAIL: false }), await signup({ EMAIL: true, LINE: true, SMS: true })];
    const oc = await contactOf(o1);
    const p1 = await pressOut(oc, o1);
    await merge(o1, o2);
    await optOut(oc, false);
    await merge(o1, await signup({ EMAIL: true, LINE: true, SMS: true }));
    const moved = await person({});
    const o3 = await signup({ EMAIL: false });
    const oc3 = await contactOf(o3);
    const p3 = await pressOut(oc3, o3);
    await merge(moved, o3);
    await optOut(oc3, false);
    await merge(moved, await signup({ EMAIL: true, LINE: true, SMS: true }));
    const [st1, st3] = [await evidence(o1), await evidence(moved)];
    chk("10.6", "ขอไม่รับที่ CRM ของคนที่ผูกสมาชิก: ทุกช่อง (รวม LINE/อีเมล/SMS) เป็นถอนจริงทันที ที่มา STAFF · ชื่อผู้กด · เวลาที่กด · หลักฐานเดิมไม่ขยับแม้รวมกับคนที่ยินยอมสองรอบ", p1.ok && p3.ok && same(st1, p1.ev) && same(st3, p3.ev), "STAFF + ผู้กด", { p1, st1, p3, st3 });
    chk("10.4", "การขอไม่รับฝั่ง CRM ที่ใช้ตัดสินตอนรวม ถูกประทับลงแถวสมาชิก → CRM ยกเลิกธงทีหลัง รวมอีกครั้งก็ยังไม่ยินยอม", (await rowsOf(o1)).EMAIL === false && (await rowsOf(moved)).EMAIL === false && !(await flagOf(o1)) && !(await flagOf(moved)), "ไม่ยินยอม", [await see(o1), await see(moved)]);

    // ผู้ติดต่อคนเดียวกันที่ยังไม่ผูก: CRM มีแค่ธง ⇒ การรวมเป็นผู้ประทับ
    const late6: unknown[] = [];
    const late4: unknown[] = [];
    for (const move of [false, true]) {
      const no = await signup({ EMAIL: false });
      const was = await evidence(no);
      const c = await contactOf(null, no);
      await optOut(c, true);
      const loose = (await P.crmContact.findUnique({ where: { id: c }, select: { memberCustomerId: true } })).memberCustomerId === null && same(await evidence(no), was);
      const k = move ? await person({}) : no;
      const t0 = Date.now();
      await merge(k, move ? no : await signup({ EMAIL: true }));
      const r = (await evidence(k)).EMAIL;
      if (!loose || !(r?.[0] === false && r[1] === "STAFF" && r[2] === null && r[3] === null && Date.parse(r[4]) >= t0)) late6.push([move, loose, was, r]);
      await optOut(c, false);
      await merge(k, await signup({ EMAIL: true }));
      if (!same((await evidence(k)).EMAIL, r) || (await flagOf(k))) late4.push([move, r, await evidence(k)]);
    }
    chk("10.6b", "ผู้ติดต่อที่ไม่ผูกขอไม่รับ: แถวสมาชิกไม่ขยับจนกว่าจะรวม · การรวมประทับที่มา STAFF ไม่มีชื่อผู้ทำ (ไม่อ่านเหมือนลูกค้ากดถอนเอง)", late6.length === 0, "STAFF ไม่มีผู้ทำ", late6);
    chk("10.4b", "แถวที่การรวมประทับให้ (ผู้ติดต่อไม่ผูก) → CRM ยกเลิกธงทีหลัง รวมอีกครั้งก็ยังไม่ยินยอม หลักฐานเดิม", late4.length === 0, "ไม่ยินยอม", late4);

    // ผู้ติดต่อที่ขอไม่รับถูกรวมเข้าผู้ติดต่อที่ผูกสมาชิก (CRM ตัวจริง · สองทอด)
    const mergeCrm = (keepId: string, mergeId: string) => CONT.mergeContacts(cx, owner, { keepId, mergeId, confirm: true, reason: "คนเดียวกันในข้อสอบ" });
    const deep: unknown[] = [];
    for (const hops of [1, 2]) for (const flip of [false, true]) {
      const who = await signup({ EMAIL: false });
      const top = await contactOf(who);
      const said = await contactOf(null);
      await CONS.set(cx, owner, said, { channel: "EMAIL", granted: false });
      let last = said;
      if (hops === 2) { last = await contactOf(null); await mergeCrm(last, said); }
      await mergeCrm(top, last);
      const yes = await signup({ EMAIL: true });
      const [k, m] = flip ? [yes, who] : [who, yes];
      await merge(k, m);
      const got = (await rowsOf(k)).EMAIL;
      if (got !== false) deep.push([hops, flip, got]);
    }
    chk("10.7", "ผู้ติดต่อที่ขอไม่รับถูกรวมเข้าผู้ติดต่อที่ผูกสมาชิก (หนึ่ง/สองทอด) → รวมสมาชิกกับคนที่ยินยอม = ไม่ยินยอม ทั้งสองทิศ", deep.length === 0, "ไม่ยินยอม", deep);

    // ผู้ติดต่อ Party เดียวกันที่ยังไม่ผูก · สมาชิกที่ไม่มีแถวความยินยอมเลย
    const party = async (id: string) => (await P.customer.findUnique({ where: { id } })).partyId as string;
    const flagMail = (c: string) => P.$transaction((tx: Any) => CONT.markEmailOptOutInTx(tx, cx, c));
    const say = (c: string) => CONS.set(cx, owner, c, { channel: "EMAIL", granted: false });
    const hidden: Record<string, () => Promise<string>> = {
      "Party เดียวกัน ไม่ผูก · เลิกรับอีเมล": async () => { const id = await signup({ EMAIL: false }); const c = await contactOf(null, id); if ((await P.crmContact.findUnique({ where: { id: c } })).partyId !== (await party(id))) throw new Error("fixture: คนละ Party"); await flagMail(c); return id; },
      "Party เดียวกัน ไม่ผูก · ขอไม่รับทุกช่อง": async () => { const id = await signup({ EMAIL: false }); await optOut(await contactOf(null, id), true); return id; },
      "Party ถูกรวมเข้าอีกราย": async () => { const id = await signup({ EMAIL: false }); const c = await contactOf(null); await say(c); const cp = (await P.crmContact.findUnique({ where: { id: c } })).partyId; await (await import("@/lib/modules/party")).mergeParties(T, cp, await party(id)); return id; },
      "ผูกแล้ว ไม่มีแถว · เลิกรับอีเมลก่อนผูก": async () => { const c = await contactOf(null); await flagMail(c); const id = await signup({}); await link(c, id); return id; },
      "ผูกแล้ว ไม่มีแถว · บันทึกไม่รับก่อนผูก": async () => { const c = await contactOf(null); await say(c); const id = await signup({}); await link(c, id); return id; },
      "ไม่ผูก ไม่มีแถว · Party เดียวกัน": async () => { const id = await signup({}); await say(await contactOf(null, id)); return id; },
    };
    let hn = 0;
    for (const [name, make] of Object.entries(hidden)) {
      hn += 1;
      const out: unknown[] = [];
      for (const flip of [false, true]) {
        const [no, yes] = [await make(), await signup({ EMAIL: true })];
        const [k, m] = flip ? [yes, no] : [no, yes];
        await merge(k, m);
        const r = (await P.memberConsent.findFirst({ where: { customerId: k, channel: "EMAIL" } })) as Any;
        const act = (await P.memberActivity.findFirst({ where: { customerId: k, type: "MERGED_IN" } })) as Any;
        const why = act?.data?.consentRefused?.find((x: Any) => x.channel === "EMAIL");
        if (!(r?.granted === false && r.source === "STAFF" && r.revokedAt && !r.grantedAt && why?.source === "CRM" && why.from === no && (await flagOf(k)) === false)) out.push([flip, r?.granted, r?.source, why, await flagOf(k)]);
      }
      chk(`10.8${"abcdef"[hn - 1]}`, `CRM มีบันทึกไม่รับ (${name}) → รวมกับคนที่ยินยอม = ไม่ยินยอม ทั้งสองทิศ พร้อมประวัติว่ามาจาก CRM`, out.length === 0, "ไม่ยินยอม", out);
    }
    const [q1, q2] = [await signup({}), await signup({})];
    await optOut(await contactOf(null, q1), true);
    await merge(q1, q2);
    const [q3, q4] = [await signup({ EMAIL: true }), await signup({})];
    await contactOf(null, q4);
    await merge(q3, q4);
    chk("10.9", "ตัวเทียบ: ไม่มีแถวทั้งสองคน = ไม่สร้างแถวไม่ยินยอม · ผู้ติดต่อ Party เดียวกันที่ไม่ได้ขอไม่รับ = ความยินยอมคงอยู่", same(await rowsOf(q1), {}) && same(await rowsOf(q3), { EMAIL: true }), "{} / ยินยอม", [await rowsOf(q1), await rowsOf(q3)]);

    // มติเจ้าของ 1 ม.ค.: สมาชิกที่ยินยอมแค่ธง (หน้าสมัครเดิม/เช็กอินโรงแรม ผ่าน findOrCreate) → เอาติ๊กออก = ถอนจริงสามช่อง
    const store = async () => (await SV.findOrCreate({ tenantId: T, memberSystemId: SYS, name: `หน้าร้าน ${phone()}`, phone: phone(), source: "SELF", consents: ["marketing"] })).id as string;
    const untick = (id: string) => SV.updateCustomer({ tenantId: T }, id, { name: "เลิกรับ", marketingConsent: false }, owner);
    const three = { EMAIL: false, LINE: false, SMS: false };
    const f1 = await store();
    const start = await see(f1);
    await untick(f1);
    const made = (await P.memberConsent.findMany({ where: { customerId: f1 } })) as Any[];
    chk("10.10", "สมาชิกยินยอมแค่ธง → พนักงานเอาติ๊กออก: LINE/อีเมล/SMS มีแถวถอนจริง (STAFF · ผู้กด · เวลา) · ไม่สร้างช่องอื่น", same(start, { flag: true, rows: {} }) && same(await see(f1), { flag: false, rows: three }) && made.every((r) => r.source === "STAFF" && r.byUserId === userId && r.revokedAt && !r.grantedAt), "3 แถว", { start, now: await see(f1), made: made.map((r) => [r.channel, r.source, r.byUserId, r.revokedAt]) });
    const flagOut: unknown[] = [];
    for (const flip of [false, true]) {
      const no = await store();
      await untick(no);
      const yes = await signup({ EMAIL: true, LINE: true });
      const [k, m] = flip ? [yes, no] : [no, yes];
      await merge(k, m);
      if (!same(await see(k), { flag: false, rows: three })) flagOut.push([flip, await see(k)]);
    }
    chk("10.11", "ยินยอมแค่ธง → เอาติ๊กออก → รวมกับคนที่ยินยอม = ไม่ยินยอม ทั้งสองทิศ", flagOut.length === 0, "ไม่ยินยอม", flagOut);
    const part = await signup({ LINE: true, PUSH: false });
    await untick(part);
    const part2 = await signup({ EMAIL: true, PUSH: true });
    await untick(part2);
    chk("10.12", "มีแถวบางช่อง: ช่องที่ขาดในสามช่องถูกสร้าง · PUSH ถอนเฉพาะเมื่อมีแถวอยู่ ไม่สร้างใหม่", same(await rowsOf(part), { EMAIL: false, LINE: false, PUSH: false, SMS: false }) && same(await rowsOf(part2), { EMAIL: false, LINE: false, PUSH: false, SMS: false }) && !("PUSH" in (await rowsOf(f1))), "ครบสามช่อง", [await rowsOf(part), await rowsOf(part2)]);

    // C7: ifChanged ไม่ข้ามแถวไม่ติ๊กอีกแล้ว (เดิมพิมพ์เฉย ๆ ไม่ตัดสิน)
    const bare = await signup({ EMAIL: false });
    const fromU = Date.now();
    const u = await CONS.set(cx, owner, await contactOf(bare), { channel: "EMAIL", granted: false }, { ifChanged: true });
    const uRow = (await P.memberConsent.findFirst({ where: { customerId: bare, channel: "EMAIL" } })) as Any;
    await merge(bare, await signup({ EMAIL: true }));
    chk("10.13", "ไม่ติ๊กตอนสมัคร → CRM บันทึกไม่รับแบบ ifChanged ล้วน (ไม่มีธง) → ประทับเป็นถอนจริงของผู้กด · รวมกับคนที่ยินยอมแล้วยังไม่ยินยอม", u.unchanged !== true && uRow.source === "STAFF" && uRow.byUserId === userId && uRow.revokedAt.getTime() >= fromU && same(await see(bare), { flag: false, rows: { EMAIL: false } }), "ถอนจริง", { u, uRow, s: await see(bare) });

    // ── หลักฐานของคนที่ถอนก่อนต้องไม่ถูกทับ ──
    const rowOf = async (id: string, channel = "LINE") => (await P.memberConsent.findFirst({ where: { customerId: id, channel } })) as Any;
    const proof = (r: Any) => JSON.stringify([r?.granted, r?.source, r?.revokedAt, r?.byUserId, r?.updatedAt]);
    const acts = (id: string, type: string) => P.memberActivity.findMany({ where: { customerId: id, type } }) as Promise<Any[]>;
    const quitSelf = async (rows: Record<string, boolean> = { LINE: true }) => { const id = await signup(rows); await withdraw(id, "LINE"); return { id, was: proof(await rowOf(id)) }; };

    const s1 = await quitSelf();
    const again = await run(grant(s1.id, "LINE", false));
    const a1 = await acts(s1.id, "CONSENT_REFUSED_AGAIN");
    const u1 = (await P.auditLog.findMany({ where: { tenantId: T, action: "member.privacy.consent", targetId: s1.id, actorId: userId } })) as Any[];
    chk("11.1", "ลูกค้าถอนเอง → พนักงานกดไม่รับซ้ำ (setConsent): แถวเดิมทุกช่อง · มีประวัติและสมุดตรวจของพนักงานเพิ่ม", again.ok && again.val?.source === "CUSTOMER_SELF" && proof(await rowOf(s1.id)) === s1.was && a1.length === 1 && a1[0].actorUserId === userId && a1[0].data?.source === "STAFF" && u1.length === 1 && u1[0].after?.alreadyRefused === true, "หลักฐานเดิม + ประวัติ 1", { was: s1.was, now: proof(await rowOf(s1.id)), a1: a1.map((x) => [x.actorUserId, x.data]), u1: u1.map((x) => x.after) });

    const s2 = await quitSelf({ LINE: true, EMAIL: true });
    const f2 = await run(SV.updateCustomer({ tenantId: T }, s2.id, { name: "เอาออก", marketingConsent: false }, owner));
    const a2 = await acts(s2.id, "MARKETING_FLAG_OFF");
    chk("11.2", "ลูกค้าถอน LINE เอง → พนักงานเอาติ๊กออก: แถว LINE เดิม · EMAIL เป็นของพนักงาน · ประวัติบอกช่องที่ถอนอยู่ก่อน", f2.ok && proof(await rowOf(s2.id)) === s2.was && (await rowOf(s2.id, "EMAIL")).source === "STAFF" && a2.length === 1 && a2[0].actorUserId === userId && same(a2[0].data?.alreadyRefused, ["LINE"]) && same(a2[0].data?.channels, ["EMAIL", "SMS"]), "LINE เดิม", { was: s2.was, now: proof(await rowOf(s2.id)), a2: a2.map((x) => x.data) });

    const crmWays: Record<string, (c: string) => Promise<unknown>> = {
      "บันทึกไม่รับ": (c) => CONS.set(cx, owner, c, { channel: "LINE", granted: false }),
      "บันทึกไม่รับ (expected)": (c) => CONS.set(cx, owner, c, { channel: "LINE", granted: false }, { expected: { granted: false } }),
      "ifChanged": (c) => CONS.set(cx, owner, c, { channel: "LINE", granted: false }, { ifChanged: true }),
      "ขอไม่รับทุกช่อง": (c) => optOut(c, true),
    };
    const bent: unknown[] = [];
    for (const [name, act] of Object.entries(crmWays)) {
      const x = await quitSelf();
      const r = await run(act(await contactOf(x.id)));
      const n = (await acts(x.id, "CONSENT_REFUSED_AGAIN")).length;
      if (!r.ok || proof(await rowOf(x.id)) !== x.was || (name.startsWith("บันทึก") && n !== 1)) bent.push([name, r.msg, x.was, proof(await rowOf(x.id)), n]);
    }
    chk("11.3", "ลูกค้าถอนเอง → CRM ตัวจริงบันทึกไม่รับซ้ำทุกทาง: แถวเดิม · ทางที่เรียก setConsent มีประวัติเพิ่ม", bent.length === 0, "หลักฐานเดิม", bent);

    const s4 = await quitSelf({ LINE: true, EMAIL: false });
    const beforeErase = Date.now();
    await PV.eraseMember(ctx, s4.id);
    chk("11.4", "ลูกค้าถอนเอง → ลบข้อมูล: แถวที่ถอนแล้วคงเวลาเดิม · ช่องไม่ติ๊กถูกประทับ", proof(await rowOf(s4.id)) === s4.was && (await rowOf(s4.id, "EMAIL")).revokedAt.getTime() >= beforeErase - 5_000 && (await rowOf(s4.id, "EMAIL")).revokedAt.getTime() !== (await P.memberAttribution.findFirst({ where: { customerId: s4.id, touch: "FIRST" } })).occurredAt.getTime(), "LINE เดิม", { was: s4.was, now: proof(await rowOf(s4.id)) });

    const s5 = await quitSelf();
    const old5 = await signup({});
    await merge(s5.id, old5);
    const r5 = await run(grant(old5, "LINE", false));
    const a5 = await acts(s5.id, "CONSENT_REFUSED_AGAIN");
    chk("11.5", "ถอนที่รหัสที่ถูกรวมแล้ว: ไม่ทับหลักฐานของคนที่เก็บไว้ที่ถอนเองไว้ก่อน · ประวัติบอกรหัสที่สั่ง", r5.ok && proof(await rowOf(s5.id)) === s5.was && a5.length === 1 && a5[0].data?.requestedCustomerId === old5, "หลักฐานเดิม", { was: s5.was, now: proof(await rowOf(s5.id)), a5: a5.map((x) => x.data) });

    const s8 = await quitSelf();
    const seen8 = async () => ((await M.getConsents(ctx, s8.id)) as Any[]).find((x) => x.channel === "LINE")?.revokedAt?.getTime();
    const t0 = await seen8();
    const r8 = await M.setConsent({ ...ctx, actorUserId: null }, self(s8.id), s8.id, { channel: "LINE", granted: false, source: "CUSTOMER_SELF" });
    const t1 = await seen8();
    const g8 = await run(CONS.set(cx, owner, await contactOf(s8.id), { channel: "LINE", granted: true }, { expected: { granted: false, at: new Date(t0).toISOString() } }));
    chk("11.8", "ลูกค้ายืนยันไม่รับซ้ำหลังพนักงานเปิดจอ: เวลาที่อ่านได้ขยับ (แถวไม่ขยับ) → CRM ที่ถือสถานะเก่าได้ CONFLICT", t1 > t0 && r8.revokedAt.getTime() === t1 && proof(await rowOf(s8.id)) === s8.was && (g8.err as Any)?.code === "CONFLICT" && (await rowOf(s8.id)).granted === false, "CONFLICT", { t0, t1, r8: r8.revokedAt, g8: [g8.ok, (g8.err as Any)?.code, g8.msg], now: proof(await rowOf(s8.id)) });

    const s9 = await quitSelf();
    const at9 = JSON.parse(s9.was)[2] as string;
    const c9 = await contactOf(s9.id);
    const h9 = await hold((tx) => withdraw(s9.id, "LINE", tx));
    const p9 = run(CONS.set(cx, owner, c9, { channel: "LINE", granted: true }, { expected: { granted: false, at: at9 } }));
    const w9 = await untilWaiting(h9.pid, 1, p9);
    await h9.release();
    const g9 = await p9;
    chk("11.9", "ลูกค้ากำลังยืนยันไม่รับซ้ำ (ยังไม่จบ) ขณะ CRM ตัวจริงกดยินยอม → CRM รอแล้วได้ CONFLICT ไม่เขียนทับ", w9 && (g9.err as Any)?.code === "CONFLICT" && proof(await rowOf(s9.id)) === s9.was, "CONFLICT", { w9, g9: [g9.ok, (g9.err as Any)?.code, g9.msg], now: proof(await rowOf(s9.id)) });

    // หลักฐานที่คนอ่าน (API · ส่งออก PDPA) = การถอนครั้งแรกทั้งเวลาและที่มา · การกดซ้ำอยู่ช่องแยก
    const s10 = await quitSelf();
    const first10 = JSON.parse(s10.was)[2] as string;
    await grant(s10.id, "LINE", false);
    const w10 = await grant(s10.id, "LINE", false);
    const again10 = (await acts(s10.id, "CONSENT_REFUSED_AGAIN")).map((x) => x.createdAt.toISOString()).sort();
    const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry" as string)) as Any;
    const listOp = MEMBER_OPS.find((o: Any) => o.id === "consents.get");
    const viaApi = (await listOp.handler({ actor: { kind: "key", via: "rest", module: "member", tenantId: T, systemId: SYS, userId: null, keyName: "qc", scopes: [], can: () => true }, params: { id: s10.id }, input: {} })) as Any;
    const readers: Record<string, Any[]> = { "getConsents": await PV.getConsents(ctx, s10.id), "ส่งออก PDPA": (await PV.exportBundle(ctx, s10.id)).consents, "consents.get": viaApi.items };
    const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
    const off10 = Object.entries(readers).map(([n, list]) => [n, list.find((x) => x.channel === "LINE")] as const).filter(([, r]) => !(iso(r?.revokedAt) === first10 && r?.source === "CUSTOMER_SELF" && r?.byUserId === null && iso(r?.lastRefusedAt) === again10[1]));
    const fresh = ((await PV.getConsents(ctx, (await quitSelf()).id)) as Any[]).find((x) => x.channel === "LINE");
    chk("11.10", "ถอนเองแล้วพนักงานกดซ้ำสองครั้ง: ทุกผู้อ่านหลักฐานแสดงเวลา+ที่มาของลูกค้า และ lastRefusedAt = ครั้งล่าสุด · ไม่เคยกดซ้ำ = null", again10.length === 2 && off10.length === 0 && iso(w10.revokedAt) === first10 && iso(w10.lastRefusedAt) === again10[1] && fresh.lastRefusedAt === null && fresh.revokedAt, "ของลูกค้า", { first10, again10, off10, w10, fresh });
    await grant(s10.id, "LINE", true);
    await grant(s10.id, "LINE", false);
    const re10 = ((await PV.getConsents(ctx, s10.id)) as Any[]).find((x) => x.channel === "LINE");
    chk("11.11", "ยินยอมใหม่แล้วถอนอีกครั้ง: การกดซ้ำก่อนหน้าไม่ติดมากับการถอนครั้งใหม่", re10.source === "STAFF" && iso(re10.revokedAt)! > again10[1]! && re10.lastRefusedAt === null, "null", re10);

    const s12 = await signup({ LINE: true });
    const h12 = await hold((tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${s12}`}, 0))`);
    const p12 = run(withdraw(s12, "LINE"));
    const w12 = await untilWaiting(h12.pid, 1, p12);
    await sleep(400);
    const freed = Date.now();
    await h12.release();
    const r12b = await p12;
    chk("11.12", "เวลาถอน = หลังได้คิว ไม่ใช่ตอนเริ่มรอ", w12 && r12b.ok && (await rowOf(s12)).revokedAt.getTime() >= freed, "หลังปล่อย", { w12, freed, at: (await rowOf(s12)).revokedAt });

    const [d1, d2] = [await quitSelf(), await quitSelf()];
    await merge(d1.id, d2.id);
    const dAct = (await acts(d1.id, "MERGED_IN"))[0];
    chk("11.13", "รวมสองคนที่ถอนจริงทั้งคู่: แถวเป็นของคนที่เก็บไว้ · หลักฐานของอีกคนอยู่ในประวัติการรวม", proof(await rowOf(d1.id)) === d1.was && dAct?.data?.consentAlsoRefused?.length === 1 && dAct.data.consentAlsoRefused[0].from === d2.id && dAct.data.consentAlsoRefused[0].revokedAt === JSON.parse(d2.was)[2] && dAct.data.consentAlsoRefused[0].source === "CUSTOMER_SELF", "มีหลักฐานสองคน", { dAct: dAct?.data });

    const s6 = await signup({ LINE: false });
    await grant(s6, "LINE", false);
    const st6 = await rowOf(s6);
    await withdraw(s6, "LINE");
    chk("11.6", "ไม่ติ๊กตอนสมัคร → พนักงานบันทึกไม่รับ (ประทับ STAFF) → ลูกค้ากดซ้ำ: คงของครั้งแรก", st6.source === "STAFF" && st6.byUserId === userId && proof(await rowOf(s6)) === proof(st6), "STAFF เดิม", { st6: proof(st6), now: proof(await rowOf(s6)) });

    // C7: ผู้ติดต่อที่ผูกสมาชิกขอไม่รับ = แถวไม่ติ๊กกลายเป็นถอนจริงของพนักงานทันที ⇒ การรวมเจอถอนจริงทั้งสองฝั่ง (กติกาเดียวกับ 11.13) · กรณี "มีแค่ธง CRM" เดิมอยู่ที่ 11.7b
    const both7: unknown[] = [];
    for (const flip of [false, true]) {
      const c7 = await signup({ LINE: false });
      const from7 = Date.now();
      await optOut(await contactOf(c7), true);
      const staff = await rowOf(c7);
      const self7 = await quitSelf();
      const selfRow = await rowOf(self7.id);
      const [keep, gone, keepRow, goneRow] = flip ? [self7.id, c7, selfRow, staff] : [c7, self7.id, staff, selfRow];
      await merge(keep, gone);
      const also = ((await acts(keep, "MERGED_IN"))[0]?.data?.consentAlsoRefused ?? []) as Any[];
      const real = staff.granted === false && staff.source === "STAFF" && staff.byUserId === userId && staff.revokedAt.getTime() >= from7;
      const line = also.filter((x) => x.channel === "LINE");
      const told = line.length === 1 && line[0].from === gone && line[0].source === goneRow.source && line[0].byUserId === goneRow.byUserId && line[0].revokedAt === goneRow.revokedAt.toISOString();
      if (!real || proof(await rowOf(keep)) !== proof(keepRow) || !told || (await flagOf(keep)) !== false) both7.push([flip, proof(staff), proof(keepRow), proof(await rowOf(keep)), also]);
    }
    chk("11.7", "รวม: คนหนึ่งพนักงานขอไม่รับให้ผ่าน CRM · อีกคนถอนเอง (ทั้งสองทิศ) → แถวเป็นหลักฐานเดิมของคนที่เก็บไว้ · หลักฐานครบของอีกคน (ที่มา ผู้ทำ เวลา) อยู่ในประวัติการรวม", both7.length === 0, "หลักฐานครบสองคน", both7);

    const k7 = await signup({ LINE: false });
    const was7 = proof(await rowOf(k7));
    await optOut(await contactOf(null, k7), true); // ไม่ผูก = CRM ถอนที่สมาชิกให้ไม่ได้ มีแค่ธง
    const only7 = proof(await rowOf(k7)) === was7;
    const m7 = await quitSelf();
    await merge(k7, m7.id);
    const r7 = await rowOf(k7);
    chk("11.7b", "รวม: คนที่เก็บไว้มีแค่การขอไม่รับฝั่ง CRM (ผู้ติดต่อไม่ผูก) · อีกคนถอนเอง → ใช้หลักฐานของคนที่ถอนเอง", only7 && r7.granted === false && r7.source === "CUSTOMER_SELF" && r7.byUserId === null && JSON.parse(m7.was)[2] === JSON.parse(JSON.stringify(r7.revokedAt)), "CUSTOMER_SELF", { only7, was: m7.was, now: proof(r7) });

    const z = await person({});
    const ours: { p?: Promise<Out> } = {};
    const theirs = await run(P.$transaction(async (tx: Any) => {
      const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
      await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${z} FOR UPDATE`;
      ours.p = run(PR.setStatus(ctx, owner, z, "SUSPENDED", "ชน"));
      if (!(await untilWaiting(Number(pid), 1, ours.p))) throw new Error("ไม่ได้ชนกันจริง");
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${z}`}, 0))`;
    }, { timeout: 30_000 }));
    const st = await ours.p!;
    chk("10.5", "เปลี่ยนสถานะชนล็อกไขว้ → ทำใหม่เองสำเร็จ ไม่หลุดข้อผิดดิบของฐาน", st.ok && (theirs.ok || !/ไม่ได้ชน/.test(theirs.msg ?? "")) && (await P.customer.findUnique({ where: { id: z } })).status === "SUSPENDED", "สำเร็จ", { st: [st.ok, st.status, st.msg], theirs: theirs.msg });
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-700)}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(800);
  if (/^[a-z0-9]+$/i.test(T)) {
    const tables = ((await P.$queryRawUnsafe(`select table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`)) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" = '${T}')`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass += 1) {
      for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${T}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${T}'`)]));
      left = await dirty();
    }
    await del(() => P.tenant.delete({ where: { id: T } }));
    if (userId) await del(() => P.user.delete({ where: { id: userId } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: T } })) === 0, "0", left, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member consent race =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
