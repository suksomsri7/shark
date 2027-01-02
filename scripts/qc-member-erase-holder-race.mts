// QC — ลบข้อมูลสมาชิกชนกับ "ผู้ถือตัวตนกลาง (Party) รายใหม่": มีผู้ถือแล้ว Party ต้องไม่ถูกล้าง (EH-*)
//
// ที่มา: qc-member-m1.7 รอบ e-3 (2 ม.ค. 2570) Party ถูกล้างทั้งที่มีผู้ติดต่อบัญชีชี้อยู่ — ชุดนี้บังคับลำดับเองทุกฉาก ไม่พึ่งคิวหรือโปรเซสอื่น
// ผู้ถือรายใหม่สร้างด้วยทางจริงของบัญชี (`ensureAccountContact`) · การลบเรียก `eraseMember` ตรง · ผู้ถือนับตรงจากตาราง ไม่ผ่านทะเบียน PARTY_HOLDERS
//   A  ผู้ถือเขียนแล้วแต่ยังไม่ commit ตลอดการลบ       B  ผู้ถือ commit ระหว่างที่การลบรอคิวความยินยอม (ก่อนได้ล็อก)
//   C  ผู้ถือ commit หลังการลบได้ล็อกและผ่านจุดนับไปแล้ว แต่ก่อนการลบ commit
// 🔴 ข้อ x.1 แดง = ระบบล้าง Party ทั้งที่มีผู้ถือจริง — ห้ามแก้ข้อสอบให้เขียว · ข้อ x.0 แดง = จัดลำดับไม่สำเร็จ ผลของฉากนั้นใช้ไม่ได้
// ร้านชั่วคราว `qc-eholder-<rand>` สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-erase-holder-race.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
/** พิมพ์ผลจริงทุกข้อ ทั้งเขียวและแดง — ใช้เทียบข้ามสาขา */
const chk = (id: string, n: string, ok: unknown, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `EH-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [EH-${id}] ${n} — exp ${exp} | act ${(JSON.stringify(act) ?? String(act)).slice(0, 900)}`);
};
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.crash`, "หมวดนี้จบโดยไม่ล้ม", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-500)}` : String(e)); }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Out = { ok: boolean; msg?: string; err?: unknown; val?: Any };
const run = (p: Promise<Any>): Promise<Out> => p.then((val) => ({ ok: true, val }), (err: Any) => ({ ok: false, msg: String(err?.message ?? err).slice(-300), err }));

/** ธุรกรรมที่ข้อสอบคุมเอง: ทำ `body` แล้วค้างไว้จน `release()` แล้วย้อนทิ้งเสมอ (มีไว้ถือล็อกอย่างเดียว) */
async function hold(body: (tx: Any) => Promise<unknown>) {
  let release!: () => void;
  let ready!: (pid: number) => void;
  const gate = new Promise<void>((r) => { release = r; });
  const at = new Promise<number>((r) => { ready = r; });
  const undo = new Error("ย้อนทิ้งตามแผน");
  const done = run(P.$transaction(async (tx: Any) => {
    const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
    await body(tx);
    ready(pid);
    await gate;
    throw undo;
  }, { timeout: 60_000, maxWait: 20_000 }));
  const pid = await Promise.race([at, done.then((d) => { throw d.err ?? new Error("ธุรกรรมที่ถือล็อกจบก่อนเวลา"); })]);
  return { pid: Number(pid), release: async () => { release(); return (await done).err === undo; } };
}
/** รอจนฐานรายงานว่ามีคนติดรอ `pid` จริง · คำสั่งจบไปก่อน/หมดเวลา = false */
async function blockedBy(pid: number, p: Promise<unknown>): Promise<boolean> {
  let over = false;
  void p.then(() => { over = true; });
  for (let i = 0; i < 150 && !over; i += 1) {
    const [{ n }] = (await P.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND ${pid}::int = ANY(pg_blocking_pids(pid))`) as { n: number }[];
    if (n > 0) return true;
    await sleep(60);
  }
  return false;
}

const rand = randomBytes(4).toString("hex");
const TAG = `qc-eholder-${rand}`;
let T = "";
const USERS: string[] = [];
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PT = (await import("@/lib/modules/party" as string)) as Any;
  const ACC = (await import("@/lib/modules/account/service" as string)) as Any;
  const ERASED = "ลูกค้าที่ถูกลบ";
  T = (await P.tenant.create({ data: { name: `QC erase holder ${rand}`, slug: TAG } })).id;
  const u = await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } });
  USERS.push(u.id);
  await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const ctx = { tenantId: T, systemId: SYS, actorUserId: u.id as string };

  type Who = { id: string; partyId: string; name: string; phone: string; email: string };
  let seq = 0;
  /** สมาชิก 1 คน + Party ของตัวเอง + ความยินยอม LINE (แถวที่ฉาก C ใช้หยุดการลบ) */
  const person = async (): Promise<Who> => {
    seq += 1;
    const phone = `07${String(10_000_000 + ((parseInt(rand, 16) + seq * 7919) % 89_999_999))}`;
    const [name, email] = [`เดิม ${seq}`, `h${seq}-${rand}@qc.invalid`];
    const pt = await P.party.create({ data: { tenantId: T, kind: "PERSON", name, phone, phoneNorm: PT.normalizePartyPhone(phone), email } });
    const c = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `EH${rand}${seq}`, name, phone, email, partyId: pt.id, marketingConsent: true, consentAt: new Date() } });
    await P.memberConsent.create({ data: { tenantId: T, customerId: c.id, channel: "LINE", granted: true, source: "SIGNUP_FORM", grantedAt: new Date() } });
    return { id: c.id, partyId: pt.id, name, phone, email };
  };
  /** สมุดบัญชีใหม่ต่อฉาก — เลขที่ผู้ติดต่อรายแรกเป็นค่าที่รู้ล่วงหน้า */
  const book = async () => (await createSystem(T, "ACCOUNT", `บัญชี ${rand} ${seq}`)).id as string;
  const addHolder = (w: Who, acc: string) => run(ACC.ensureAccountContact({ tenantId: T, systemId: acc }, { partyId: w.partyId, name: w.name, phone: w.phone, email: w.email, legalType: "PERSON" }));
  const erase = (w: Who) => run(PV.eraseMember(ctx, w.id));
  /** ลำดับเวลา (มิลลิวินาทีจากเริ่มฉาก) */
  const clock = () => { const t0 = Date.now(); const at: Record<string, number> = {}; return { at, mark: (k: string) => { at[k] = Date.now() - t0; }, when: <V,>(k: string, p: Promise<V>) => p.then((v) => { at[k] = Date.now() - t0; return v; }) }; };
  const outcome = async (w: Who) => {
    const p = await P.party.findUnique({ where: { id: w.partyId } });
    const c = await P.customer.findUnique({ where: { id: w.id } });
    const where = { tenantId: T, partyId: w.partyId };
    const audit = await P.auditLog.findFirst({ where: { tenantId: T, targetId: w.id, action: "member.erase" } });
    const party = p.name === w.name && p.phone === w.phone && p.email === w.email ? "คง" : p.name === ERASED && p.phone === null && p.email === null ? "ถูกล้าง" : `ปนกัน ${JSON.stringify([p.name, p.phone, p.email])}`;
    return { party, holders: { accountContact: await P.accountContact.count({ where }), crmContact: await P.crmContact.count({ where }), chatContact: await P.chatContact.count({ where }), posSale: await P.posSale.count({ where: { tenantId: T, customerPartyId: w.partyId } }) }, member: c.name === ERASED && c.status === "CLOSED" ? "ลบแล้ว" : c.status, auditPartyAnonymized: (audit?.after as Any)?.partyAnonymized };
  };
  const erasedOk = (e: Out) => e.ok && e.val?.erased === true;
  const KEPT = "มีผู้ถือ 1 · Party คงชื่อ/เบอร์/อีเมล";

  // ═══ ตัวเทียบ: เครื่องวัดเห็นทั้งสองผล ═══
  await section("0", async () => {
    const a = await person();
    const ea = await erase(a);
    const ra = await outcome(a);
    chk("0.1", "ไม่มีผู้ถือ → ลบสมาชิกแล้ว Party ถูกล้าง", erasedOk(ea) && ra.party === "ถูกล้าง" && ra.holders.accountContact === 0, "ถูกล้าง", { ...ra, erase: ea.msg ?? ea.val });
    const b = await person();
    const h = await addHolder(b, await book());
    const eb = await erase(b);
    const rb = await outcome(b);
    chk("0.2", "ผู้ถือ commit ก่อนเริ่มลบ → Party คงเดิม", h.ok && erasedOk(eb) && rb.party === "คง" && rb.holders.accountContact === 1, KEPT, { ...rb, holder: h.msg ?? h.val, erase: eb.msg ?? eb.val });
  });

  // ═══ W ความกว้างของช่องแข่งเมื่อไม่มีใครแย่งล็อก (พิมพ์อย่างเดียว ไม่ตัดสิน — ใช้เทียบข้ามสาขา) ═══
  //   วัดจากผล: ผู้ถือ commit ที่จังหวะต่าง ๆ หลังเริ่มลบ แล้วดูว่า Party ถูกล้างไหม · นับเฉพาะที่ commit ก่อนคำสั่งล้าง Party (`updatedAt` ตั้งจากนาฬิกาโปรเซสนี้)
  //   ไม่จับเวลาที่ตัวนับคืนค่า — ในธุรกรรม คำสั่งเข้าคิวกัน เวลาที่คืนค่าไม่ใช่เวลาที่ฐานอ่าน
  await section("W", async () => {
    const STEP = 150;
    const acc = await book();
    const rows: { at: number; wiped: boolean; wipeAt: number; total: number }[] = [];
    let late = false;
    for (let wait = 0; wait <= 6_000 && !late; wait += STEP) {
      const w = await person();
      const from = Date.now();
      let total = 0;
      const er = erase(w).then((r) => { total = Date.now() - from; return r; });
      await sleep(wait);
      await P.accountContact.create({ data: { tenantId: T, systemId: acc, name: w.name, partyId: w.partyId } });
      const at = Date.now() - from;
      const e = await er;
      const p = await P.party.findUnique({ where: { id: w.partyId } });
      const wiped = p.name === ERASED;
      const wipeAt = wiped ? p.updatedAt.getTime() - from : 0;
      late = wiped && at > wipeAt; // ผู้ถือเกิดหลังล้างแล้ว = พ้นช่องแข่ง
      if (erasedOk(e) && !late) rows.push({ at, wiped, wipeAt, total });
    }
    const hit = rows.filter((r) => r.wiped);
    const mid = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)] ?? 0;
    const safe = Math.max(0, ...rows.filter((r) => !r.wiped).map((r) => r.at));
    console.log(`  · [EH-W] ผู้ถือ commit แล้วยังถูกล้าง ${hit.length}/${rows.length} จังหวะ (ห่างกัน ${STEP}ms) ≈ ช่องกว้าง ${hit.length * STEP}ms · จังหวะปลอดภัยสุดท้าย ${safe}ms · จังหวะแรกที่ถูกล้าง ${hit[0]?.at ?? "-"}ms · ล้าง Party ที่ ~${mid(hit.map((r) => r.wipeAt))}ms · เวลาลบรวม ~${mid(rows.map((r) => r.total))}ms`);
    console.log(`  · [EH-W] รายจังหวะ ${JSON.stringify(rows.map((r) => [r.at, r.wiped ? "ล้าง" : "คง"]))}`);
  });

  // ═══ A ผู้ถือเขียนแล้ว ยังไม่ commit ═══
  await section("A", async () => {
    const w = await person();
    const acc = await book();
    const { at, mark, when } = clock();
    // จองเลขที่ผู้ติดต่อรายแรกไว้ (ไม่ commit) ⇒ ทางจริงเขียนแถวผู้ถือแล้วค้างรอดัชนีไม่ซ้ำ ในธุรกรรมของมันเอง
    const code = (await ACC.nextContactCode(acc)) as string;
    const h = await hold((tx) => tx.accountContact.create({ data: { tenantId: T, systemId: acc, name: "ตัวจองเลขที่", code } }));
    const adding = when("ผู้ถือ commit", addHolder(w, acc));
    const stuck = await blockedBy(h.pid, adding);
    mark("ผู้ถือเขียนแล้วค้าง");
    const erasing = when("ลบเสร็จ", erase(w));
    // ระบบที่แก้แล้วอาจให้การลบรอผู้ถือ — ไม่บังคับว่าต้องจบก่อน แค่จดไว้ แล้วปล่อยผู้ถือต่อ
    const early = await Promise.race([erasing.then(() => true), sleep(12_000).then(() => false)]);
    const beforeCommit = await P.accountContact.count({ where: { tenantId: T, partyId: w.partyId } });
    mark("ปล่อยผู้ถือ");
    const undone = await h.release();
    const [add, er] = await Promise.all([adding, erasing]);
    const r = await outcome(w);
    const info = { early: early ? "ลบจบโดยไม่รอผู้ถือ" : "ลบรอผู้ถือ", at, stuck, undone, seenBeforeCommit: beforeCommit, holder: add.msg ?? add.val, erase: er.msg ?? er.val };
    const order = stuck && undone && beforeCommit === 0 && add.ok && erasedOk(er);
    chk("A.0", "จัดลำดับได้: ผู้ถือค้างก่อน commit ตอนเริ่มลบ แล้วทั้งสองฝั่งสำเร็จ", order, "ค้างจริง · สำเร็จทั้งคู่", info, "MAJOR");
    chk("A.1", "🔴 ผู้ถือเขียนแล้วยังไม่ commit ขณะลบ → จบแล้ว Party ที่มีผู้ถือต้องไม่ถูกล้าง", order && r.party === "คง" && r.holders.accountContact === 1, KEPT, { ...r, at });
  });

  /** ฉาก B/C: หยุดการลบด้วยล็อกที่ `body` ถือ → ผู้ถือรายใหม่ commit → ปล่อย */
  const during = async (id: string, title: string, lock: (tx: Any, w: Who) => Promise<unknown>) => section(id, async () => {
    const w = await person();
    const acc = await book();
    const { at, mark, when } = clock();
    const h = await hold((tx) => lock(tx, w));
    const erasing = when("ลบเสร็จ", erase(w));
    const stuck = await blockedBy(h.pid, erasing);
    mark("ลบค้างรอล็อก");
    const adding = when("ผู้ถือ commit", addHolder(w, acc));
    const early = await Promise.race([adding.then(() => true), sleep(12_000).then(() => false)]); // ระบบที่แก้แล้วอาจให้ผู้ถือรอการลบ
    mark("ปล่อยการลบ");
    const undone = await h.release();
    const [add, er] = await Promise.all([adding, erasing]);
    const r = await outcome(w);
    const info = { early: early ? "ผู้ถือ commit ระหว่างการลบค้าง" : "ผู้ถือรอการลบ", at, stuck, undone, holder: add.msg ?? add.val, erase: er.msg ?? er.val };
    const order = stuck && undone && add.ok && erasedOk(er);
    chk(`${id}.0`, "จัดลำดับได้: การลบค้างรอล็อกจริงตอนผู้ถือเกิด แล้วทั้งสองฝั่งสำเร็จ", order, "ค้างจริง · สำเร็จทั้งคู่", info, "MAJOR");
    chk(`${id}.1`, title, order && r.party === "คง" && r.holders.accountContact === 1, KEPT, { ...r, at });
  });
  // กุญแจเดียวกับ `holdConsents` (consent-lock.ts) — เขียนตรงเพื่อให้ชุดนี้รันได้ทุกสาขา · กุญแจเปลี่ยน = B.0 แดง ไม่ใช่เขียวลอย
  await during("B", "🔴 ผู้ถือ commit ระหว่างที่การลบรอคิวความยินยอม → Party ต้องไม่ถูกล้าง", (tx, w) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${w.id}`}, 0))`);
  // การลบเขียนแถวความยินยอมหลังจุดนับผู้ถือและก่อนล้าง Party
  await during("C", "🔴 ผู้ถือ commit หลังการลบนับผู้ถือไปแล้ว ก่อนการลบ commit → Party ต้องไม่ถูกล้าง", (tx, w) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${w.id} FOR UPDATE`);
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
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: T } })) === 0, "0", left, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member erase vs new Party holder =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(f.length > 0 ? 1 : 0);
