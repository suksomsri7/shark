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
    await untilWaiting(h3.pid, 1, p3);
    await h3.release();
    const r3 = await p3;
    const s3 = await see(c);
    chk("1.3", "ถอนช่องหนึ่งพร้อมให้อีกช่องที่ไม่เคยมีแถว → ธงรวม = ยินยอม", r3.ok && same(s3, { flag: true, rows: { LINE: false, SMS: true } }), "flag true", { r3: r3.msg, s3 });
  });

  // ═══ 2 รวมสมาชิกซ้ำ ═══
  await section("2", async () => {
    const merge = (keepId: string, mergeId: string) => run(PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" }));
    const [k, m] = [await person({ LINE: false }), await person({ LINE: true })];
    const h = await hold((tx) => withdraw(m, "LINE", tx));
    const p = merge(k, m);
    const waited = await untilWaiting(h.pid, 1, p);
    const wd = await h.release();
    const mr = await p;
    const s = await see(k);
    chk("2.1", "ลูกค้าถอนแทรกตอนกำลังรวม → คนที่เก็บไว้ต้องไม่กลับเป็นยินยอม", waited && wd.ok && mr.ok && same(s, { flag: false, rows: { LINE: false } }), "LINE false", { waited, wd: wd.msg, mr: mr.msg, s });

    const [k2, m2] = [await person({ LINE: false }), await person({ LINE: true })];
    const h2 = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k2} FOR UPDATE`);
    const p2 = merge(k2, m2); // ผ่านช่วงความยินยอมไปแล้ว ค้างที่แถวของคนที่เก็บไว้
    const w2 = await untilWaiting(h2.pid, 1, p2);
    const late = run(withdraw(m2, "LINE"));
    const w3 = await untilWaiting(h2.pid, 2, late);
    await h2.release();
    const [mr2, wd2] = await Promise.all([p2, late]);
    chk("2.2", "ถอนที่รออยู่หลังคนนี้ถูกรวมไปแล้ว → 409 ภาษาไทย (ไม่ตอบว่าสำเร็จแล้วไปค้างที่แถวที่ปิด)", w2 && w3 && mr2.ok && !wd2.ok && wd2.status === 409 && /[ก-๙]/.test(wd2.msg ?? "") && same(await rowsOf(m2), {}), "409 + ไม่มีแถวค้าง", { w2, w3, mr2: mr2.msg, wd2: [wd2.ok, wd2.status, wd2.msg], rows: await rowsOf(m2) });

    const [k3, m3] = [await person({ EMAIL: false }), await person({ LINE: true, EMAIL: true })];
    const r3 = await merge(k3, m3);
    chk("2.3", "รวมตามปกติ: ยินยอมที่ใดที่หนึ่ง = ยินยอม (กติกาเดิม) และธงรวมของคนที่เก็บไว้ตรงกับแถว", r3.ok && same(await see(k3), { flag: true, rows: { EMAIL: true, LINE: true } }), "flag true", { r3: r3.msg, s: await see(k3) });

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

    const save = (id: string, patch: Any) => run(SV.updateCustomer({ tenantId: T }, owner, id, patch));
    const b = await person({ LINE: false, EMAIL: false });
    const r1 = await save(b, { name: "แก้ชื่อ", marketingConsent: true });
    const s1 = await see(b);
    const c = await person({});
    const r2 = await save(c, { name: "ไม่มีแถว", marketingConsent: true });
    const s2 = await see(c);
    const r3 = await save(c, { name: "เอาออก", marketingConsent: false });
    const s3 = await see(c);
    chk("3.2", "ฟอร์มหน้าเดิม: คนที่ถอนครบแล้ว ติ๊กค้างจากฟอร์มเก่าไม่ทำให้ธงกลับ · คนที่ไม่มีแถวตั้ง/เอาออกได้เหมือนเดิม", r1.ok && r2.ok && r3.ok && !s1.flag && s2.flag && !s3.flag && same(s2.rows, {}), "false true false", { r1: r1.msg, r2: r2.msg, r3: r3.msg, s1, s2, s3 });

    const d = await person({ LINE: true });
    const h3 = await hold((tx) => withdraw(d, "LINE", tx));
    const p3 = save(d, { name: "แก้ชื่ออย่างเดียว" });
    await untilWaiting(h3.pid, 1, p3);
    await h3.release();
    const r4 = await p3;
    chk("3.3", "แก้ชื่ออย่างเดียวระหว่างที่ลูกค้ากำลังถอน → ไม่เขียนธงเก่าทับ", r4.ok && same(await see(d), { flag: false, rows: { LINE: false } }), "flag false", { r4: r4.msg, s: await see(d) });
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

  // ═══ 5 ล็อกไขว้กับ CRM รุ่นที่ยังล็อกแถวเอง (`holdMemberConsents`) ═══
  await section("5", async () => {
    const isTxConflict = CL.isTxConflict as undefined | ((e: unknown) => boolean);
    const [x, y] = [await person({}), await person({})];
    const touch = (tx: Any, id: string) => tx.$executeRaw`UPDATE "Customer" SET "note" = 'x' WHERE "id" = ${id}`;
    const cross = async (one: string, two: string) => run(P.$transaction(async (tx: Any) => { await touch(tx, one); await sleep(1_000); await touch(tx, two); }, { timeout: 30_000 }));
    const viaModel = async (one: string, two: string) => run(P.$transaction(async (tx: Any) => { await tx.customer.update({ where: { id: one }, data: { note: "y" } }); await sleep(1_000); await tx.customer.update({ where: { id: two }, data: { note: "y" } }); }, { timeout: 30_000 }));
    const raw = (await Promise.all([cross(x, y), cross(y, x)])).filter((r) => !r.ok);
    const model = (await Promise.all([viaModel(x, y), viaModel(y, x)])).filter((r) => !r.ok);
    chk("5.1", "รู้จักล็อกไขว้จริงจากฐาน ทั้งคำสั่ง SQL ตรงและคำสั่งของตัวแบบ", raw.length === 1 && model.length === 1 && [raw[0]!, model[0]!].every((r) => isTxConflict?.(r.err) === true), "จับได้ทั้งสอง", { raw: raw.map((r) => r.msg), model: model.map((r) => r.msg), has: typeof isTxConflict });

    // เรารอแถวที่เขาถืออยู่ เขารอคิวที่เราถืออยู่ · ใครถูกยกเลิกขึ้นกับฐาน ⇒ ทำจนเห็นรอบที่ฝั่งเราเป็นคนถูกยกเลิก (เขาผ่านในรอบเดียว)
    const seen: string[] = [];
    let bad: unknown = null;
    for (let i = 0; i < 6 && !(seen.includes("เรา") && i >= 1); i += 1) {
      const a = await person({ LINE: true, EMAIL: true });
      let go!: () => void;
      const gate = new Promise<void>((r) => { go = r; });
      let pidOut!: (n: number) => void;
      const pidAt = new Promise<number>((r) => { pidOut = r; });
      const crm = run(P.$transaction(async (tx: Any) => {
        const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
        await tx.memberConsent.createMany({ data: [{ tenantId: T, customerId: a, channel: "SMS", granted: false, source: "STAFF" }], skipDuplicates: true });
        await tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${a} AND "tenantId" = ${T} ORDER BY "channel" COLLATE "C" FOR UPDATE`;
        pidOut(Number(pid));
        await gate;
        await grant(a, "SMS", true, tx);
      }, { timeout: 30_000 }));
      const pid = await pidAt;
      const ours = run(withdraw(a, "LINE"));
      const w = await untilWaiting(pid, 1, ours);
      go();
      const [o, c] = await Promise.all([ours, crm]);
      const s = await see(a);
      const okRows = s.rows.LINE === false && s.rows.EMAIL === true && s.flag === true && (c.ok ? s.rows.SMS === true : s.rows.SMS === undefined);
      seen.push(c.ok ? "เรา" : "เขา");
      if (!w || !o.ok || !okRows || (!c.ok && !isTxConflict?.(c.err))) bad = { i, w, o: o.msg, c: c.msg, s };
    }
    chk("5.2", `ล็อกไขว้กับ CRM รุ่นเดิม: การถอนของเราสำเร็จทุกรอบ ไม่หลุดเป็น error (ผู้ถูกยกเลิกต่อรอบ: ${seen.join(" ")})`, bad === null, "สำเร็จทุกรอบ", bad);
    chk("5.3", "ได้เห็นรอบที่ฝั่งเราถูกยกเลิกแล้วทำใหม่เองสำเร็จ", seen.includes("เรา") && typeof isTxConflict === "function", "อย่างน้อย 1 รอบ", seen, "MAJOR");

    const retry = CL.retryTxConflict as undefined | ((f: () => Promise<Any>) => Promise<Any>);
    let n = 0;
    const always = await run(Promise.resolve().then(() => retry!(async () => { n += 1; throw Object.assign(new Error("deadlock detected"), { code: "P2034" }); })));
    let once = 0;
    const other = await run(Promise.resolve().then(() => retry!(async () => { once += 1; throw new Error("อื่น"); })));
    chk("5.4", "ชนไม่เลิก = หยุดตามจำนวนรอบแล้วตอบ 409 ภาษาไทย · ข้อผิดพลาดอื่นไม่ทำซ้ำ", n > 1 && n <= 5 && always.status === 409 && /[ก-๙]/.test(always.msg ?? "") && once === 1 && other.msg === "อื่น", "409 / 1 รอบ", { n, always: [always.status, always.msg], once, other: other.msg });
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
