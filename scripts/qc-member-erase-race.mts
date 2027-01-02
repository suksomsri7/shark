// QC — แก้ข้อมูลสมาชิกชนกับการลบข้อมูลส่วนบุคคล: ข้อมูลที่ลบแล้วต้องไม่ถูกเขียนกลับ (ER-*)
//
// จังหวะแข่งกำหนดเองทุกข้อ (วิธีเดียวกับ qc-member-consent-race.mts): ธุรกรรมของข้อสอบถือล็อกค้าง → ปล่อยคำสั่งจริง → รอจนฐานรายงานว่า "ติดรออยู่" จริง → ปล่อยล็อก
// ข้อที่ลงท้ายชื่อด้วย ◆ = ตัวจับบั๊ก ต้องแดงบนโค้ดก่อนแก้ (ea0bd9ded) · ◆(เฉพาะโค้ดรอบแรก) = แดงบน cb30a5365 · ข้ออื่นเป็นตัวเทียบ/กันถอยหลัง
// ร้านชั่วคราว `qc-erace-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-erase-race.mts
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
  cks.push({ id: `ER-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [ER-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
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
const TAG = `qc-erace-${rand}`;
let T = "";
const USERS: string[] = [];
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const SV = (await import("@/lib/modules/member/service" as string)) as Any;
  const ME = (await import("@/lib/modules/member/me" as string)) as Any;
  const VIS = (await import("@/lib/modules/member/visibility" as string)) as Any;
  const MB = (await import("@/lib/modules/member" as string)) as Any;
  const IM = (await import("@/lib/modules/member/import" as string)) as Any;
  const PT = (await import("@/lib/modules/party" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC erase ${rand}`, slug: TAG } })).id;
  const user = async (s: string, role: string, unitAccess: string[]) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions: {}, unitAccess, acceptedAt: new Date() } });
    return { userId: u.id as string, role, unitAccess, permissions: {} };
  };
  const unit = async (s: string) => (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
  const [UA, UB] = [await unit("a"), await unit("b")];
  const owner = { ...(await user("owner", "OWNER", [])), unitAccess: ["*"] };
  const mgrA = await user("mgr-a", "MANAGER", [UA]);
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const ctx = { tenantId: T, systemId: SYS, actorUserId: owner.userId };
  const sec = (await P.memberSection.create({ data: { tenantId: T, systemId: SYS, key: "main", label: "ข้อมูลหลัก", isSystem: true } })).id as string;
  for (const key of ["firstName", "phone", "nickname"]) {
    await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec, key, systemKey: key, label: key, type: "TEXT", isSystem: true, customerEditable: key === "nickname" } });
  }
  await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec, key: "allergy", label: "แพ้อาหาร", type: "TEXT" } });

  const ERASED = PV.ERASED_NAME as string;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const thai409 = (r: Out) => !r.ok && r.status === 409 && /[ก-๙]/.test(r.msg ?? "");
  let seq = 0;
  const tel = () => { seq += 1; return `07${String(10_000_000 + ((parseInt(rand, 16) + seq * 7919) % 89_999_999))}`; };
  /** ลูกค้าใหม่ 1 คน มีชื่อ/เบอร์/อีเมล ยังไม่มีตัวตนกลาง (Party) · `rows` = แถวความยินยอม ธงรวมตรงกับแถว */
  const person = async (rows: Record<string, boolean>, extra: Any = {}): Promise<string> => {
    const phone = tel();
    const flag = ["LINE", "EMAIL", "SMS"].some((c) => rows[c]);
    const c = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `ER${rand}${seq}`, name: `เดิม ${seq}`, phone, email: `p${seq}-${rand}@qc.invalid`, marketingConsent: flag, consentAt: flag ? new Date() : null, ...extra } });
    for (const [channel, granted] of Object.entries(rows)) {
      await P.memberConsent.create({ data: { tenantId: T, customerId: c.id, channel, granted, source: "SIGNUP_FORM", grantedAt: granted ? new Date() : null, revokedAt: granted ? null : new Date() } });
    }
    return c.id as string;
  };
  const rowOf = (id: string) => P.customer.findUnique({ where: { id } }) as Promise<Any>;
  const rowsOf = async (id: string) => Object.fromEntries(((await P.memberConsent.findMany({ where: { customerId: id }, orderBy: { channel: "asc" } })) as Any[]).map((r) => [r.channel, r.granted])) as Record<string, boolean>;
  const edit = (who: Any, id: string, patch: Any) => run(SV.updateCustomer({ tenantId: T }, who, id, patch));
  const queue = (tx: Any, id: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${T}:${id}`}, 0))`;
  const merge = (keepId: string, mergeId: string) => run(PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" }));
  /** ข้อมูลที่คนกรอกในฟอร์ม — เบอร์ไม่ซ้ำใคร จึงค้นหาของค้างในตัวตนกลางได้ */
  const form = () => { const phone = tel(); return { name: `กรอก ${phone}`, phone, email: `f${phone}@qc.invalid` }; };

  /** ทุกอย่างที่ผิดบนรหัสที่ลบแล้ว (ว่าง = สะอาด) · `rows` = ช่องความยินยอมที่มีก่อนลบ · `typed` = ข้อมูลที่ฟอร์มพยายามบันทึก */
  const dirt = async (id: string, rows: string[], typed: { phone?: string } = {}): Promise<unknown[]> => {
    const bad: unknown[] = [];
    const c = await rowOf(id);
    const pii = Object.fromEntries(["phone", "phone2", "email", "firstName", "lastName", "nickname"].filter((k) => c[k] !== null).map((k) => [k, c[k]]));
    if (c.name !== ERASED || c.status !== "CLOSED" || c.marketingConsent || Object.keys(pii).length > 0 || (c.tags ?? []).length > 0) bad.push({ name: c.name, status: c.status, flag: c.marketingConsent, tags: c.tags, pii });
    const values = await P.memberFieldValue.count({ where: { customerId: id } });
    if (values > 0) bad.push({ values });
    const consents = await rowsOf(id);
    if (!same(Object.keys(consents), [...rows].sort()) || Object.values(consents).some(Boolean)) bad.push({ consents });
    const acts = ((await P.memberActivity.findMany({ where: { customerId: id, type: { not: "PDPA_ERASED" } } })) as Any[]).map((a) => a.type);
    if (acts.length > 0) bad.push({ acts });
    const audits = ((await P.auditLog.findMany({ where: { tenantId: T, targetId: id, action: { not: "member.erase" } } })) as Any[]).map((a) => a.action);
    if (audits.length > 0) bad.push({ audits });
    const events = ((await P.outboxEvent.findMany({ where: { tenantId: T, payload: { path: ["customerId"], equals: id } } })) as Any[]).map((e) => e.type).sort();
    if (!same(events, ["member.erased", "member.updated"])) bad.push({ events }); // สองเหตุการณ์ของการลบเอง
    if (typed.phone && (await P.party.count({ where: { tenantId: T, phone: typed.phone } })) > 0) bad.push("ตัวตนกลางยังมีเบอร์ที่กรอก");
    return bad;
  };
  /** ลบข้อมูล `id` ให้เสร็จระหว่างที่ `act` (เริ่มหลังการลบได้ล็อก) กำลังรอ · `id` ต้องมีแถวความยินยอมที่ยินยอมอยู่อย่างน้อยหนึ่งแถว */
  const duringErase = async (id: string, act: () => Promise<Out>) => {
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${id} FOR UPDATE`);
    const er = run(PV.eraseMember(ctx, id));
    const w1 = await untilWaiting(h.pid, 1, er);
    const p = act();
    const w2 = await untilWaiting(h.pid, 2, p);
    await h.release();
    const [e, r] = await Promise.all([er, p]);
    return { raced: w1 && w2 && e.ok && e.val?.erased === true, r, info: { w1, w2, erase: e.msg ?? e.val, r: [r.ok, r.status, r.msg] } };
  };

  // ═══ 1 ฟอร์มแก้ข้อมูล (updateCustomer) รออยู่ แล้วการลบเสร็จก่อน ═══
  await section("1", async () => {
    const ways: [string, string, Record<string, boolean>, Any][] = [
      ["1.1", "เอาติ๊กออก", { LINE: true }, { marketingConsent: false }],
      ["1.2", "ติ๊กเพิ่ม", { PUSH: true }, { marketingConsent: true }],
      ["1.3", "ไม่แตะธง (ไม่ส่งมา)", { LINE: true }, {}],
      ["1.4", "ไม่แตะธง (ไม่ได้ติ๊กอยู่แล้ว)", { PUSH: true }, { marketingConsent: false }],
    ];
    for (const [n, label, rows, flag] of ways) {
      const id = await person(rows);
      const typed = form();
      const x = await duringErase(id, () => edit(owner, id, { ...typed, ...flag }));
      const bad = await dirt(id, Object.keys(rows), typed);
      chk(n, `${label}: ลบข้อมูลเสร็จระหว่างรอ → 409 ภาษาไทย ไม่มีข้อมูล ประวัติ สมุดตรวจ เหตุการณ์ หรือตัวตนกลางจากฟอร์มหลงเหลือ ◆`, x.raced && thai409(x.r) && bad.length === 0, "409 + สะอาด", { ...x.info, bad });
    }
  });

  // ═══ 2 ลบไปก่อนแล้ว / ลำดับกลับกัน ═══
  await section("2", async () => {
    const id = await person({ LINE: true });
    const old = form();
    await PV.eraseMember(ctx, id);
    const late = [await edit(owner, id, { ...old, marketingConsent: true }), await edit(owner, id, { ...old, marketingConsent: false }), await edit(owner, id, { name: old.name })];
    const bad = await dirt(id, ["LINE"], old);
    chk("2.1", "ฟอร์มที่เปิดค้างไว้ตั้งแต่ก่อนลบ กดบันทึกหลังลบเสร็จ → 409 ข้อมูลไม่กลับมา ◆", late.every(thai409) && bad.length === 0, "409 ×3", { late: late.map((r) => [r.ok, r.status, r.msg]), bad });

    const b = await person({ LINE: true });
    const typed = form();
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${b} FOR UPDATE`);
    const p = edit(owner, b, typed);
    const w1 = await untilWaiting(h.pid, 1, p);
    const er = run(PV.eraseMember(ctx, b)); // อ่านแถวก่อนที่ฟอร์มจะบันทึก
    const w2 = await untilWaiting(h.pid, 2, er);
    await h.release();
    const [r, e] = await Promise.all([p, er]);
    const bad2 = await dirt(b, ["LINE"], typed);
    chk("2.2", "ฟอร์มบันทึกก่อน การลบที่รออยู่ตามมา → ลบข้อมูลที่เพิ่งบันทึกด้วย รวมตัวตนกลางที่เพิ่งผูก ◆", w1 && w2 && r.ok && e.ok && e.val?.erased === true && bad2.length === 0, "สะอาด", { w1, w2, r: r.msg, e: e.msg ?? e.val, bad2 });
  });

  await section("2b", async () => {
    const [a, b] = [await person({ LINE: true }), await person({})];
    const phone = tel();
    const shared = (await P.party.create({ data: { tenantId: T, kind: "PERSON", name: "ใช้ร่วม", phone, phoneNorm: PT.normalizePartyPhone(phone) } })).id as string;
    await P.customer.updateMany({ where: { id: { in: [a, b] } }, data: { partyId: shared } });
    await PV.eraseMember(ctx, a);
    const kept = await P.party.findUnique({ where: { id: shared } });
    await PV.eraseMember(ctx, b);
    const wiped = await P.party.findUnique({ where: { id: shared } });
    chk("2.3", "ตัวตนกลางที่ลูกค้าอีกคนใช้อยู่ → ไม่ถูกล้าง · ลบคนสุดท้าย = ล้างชื่อและเบอร์", kept.name === "ใช้ร่วม" && kept.phone === phone && wiped.name === ERASED && wiped.phone === null, "คงอยู่ แล้วล้าง", { kept: [kept.name, kept.phone], wiped: [wiped.name, wiped.phone] });
    // ── พฤติกรรมวันนี้ที่รู้ว่าผิด รอใบถัดไป (F1: การลบยังไม่ล้าง phoneNorm/taxId/address) — แดง = พฤติกรรมเปลี่ยนแล้ว ให้กลับด้านข้อนี้ ──
    chk("2.4", "[บั๊กที่รู้แล้ว] ล้างตัวตนกลางแล้ว เบอร์รูปแบบค้นหา (phoneNorm) ยังค้าง", wiped.phoneNorm === PT.normalizePartyPhone(phone), "ยังค้าง", wiped.phoneNorm, "MINOR");

    const c = await person({});
    const tp = tel();
    const tenantParty = (await P.party.create({ data: { tenantId: T, kind: "PERSON", name: "ผู้เช่า", phone: tp, phoneNorm: PT.normalizePartyPhone(tp), taxId: "1234567890123", address: "ที่อยู่ผู้เช่า" } })).id as string;
    await P.customer.update({ where: { id: c }, data: { partyId: tenantParty } });
    const roomTypeId = (await P.hotelRoomType.create({ data: { tenantId: T, unitId: UA, name: "มาตรฐาน", rentMode: "MONTHLY" } })).id as string;
    const roomId = (await P.hotelRoom.create({ data: { tenantId: T, unitId: UA, roomTypeId, number: "101" } })).id as string;
    await P.dormLease.create({ data: { tenantId: T, unitId: UA, roomId, partyId: tenantParty, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00Z"), rentSatang: 450_000 } });
    await PV.eraseMember(ctx, c);
    const lessee = await P.party.findUnique({ where: { id: tenantParty } });
    chk("2.5", "สมาชิกที่เป็นผู้เช่าหอถูกลบ → ชื่อ/เบอร์ของผู้เช่าคงอยู่ เพราะสัญญาอ่านจากตัวตนกลางสด (ตัวนับผู้ถือรวมหอพักแล้ว)", lessee.name === "ผู้เช่า" && lessee.phone === tp && (await rowOf(c)).name === ERASED, "คงอยู่", [lessee.name, lessee.phone]);
    chk("2.6", "สิ่งที่กู้คืนไม่ได้ของผู้เช่าหอ (เลขผู้เสียภาษี ที่อยู่ เบอร์รูปแบบค้นหา) ต้องไม่ถูกล้าง", lessee.taxId === "1234567890123" && lessee.address === "ที่อยู่ผู้เช่า" && lessee.phoneNorm !== null, "คงอยู่", [lessee.taxId, lessee.address, lessee.phoneNorm]);
  });

  // ═══ 3 ถูกรวม/ปิดไประหว่างรอ ═══
  /** ตอบ 409 แต่บอกว่าการขอเลิกรับลงแล้ว */
  const halfSaved = (r: Out) => thai409(r) && /บันทึกไม่รับข่าวสารแล้ว/.test(r.msg ?? "");
  /** การถอนลงครบที่ `id`: สามช่อง มีผู้ทำและเวลา · ประวัติหนึ่งบรรทัด · สมุดตรวจสามแถว · ธงดับ */
  const quitAt = async (id: string, by: string) => {
    const rows = (await P.memberConsent.findMany({ where: { customerId: id, channel: { in: ["EMAIL", "LINE", "SMS"] } } })) as Any[];
    const acts = (await P.memberActivity.findMany({ where: { customerId: id, type: "MARKETING_FLAG_OFF" } })) as Any[];
    const aud = await P.auditLog.count({ where: { tenantId: T, targetId: id, action: "member.privacy.consent", actorId: by } });
    const ok = rows.length === 3 && rows.every((r) => !r.granted && r.source === "STAFF" && r.byUserId === by && r.revokedAt) && acts.length === 1 && acts[0].actorUserId === by && aud === 3 && (await rowOf(id)).marketingConsent === false;
    return { ok, rows: rows.map((r) => [r.channel, r.granted, r.source, r.byUserId === by]), acts: acts.length, aud };
  };
  await section("3", async () => {
    for (const [n, label, flag] of [["3.1", "เอาติ๊กออก", false], ["3.2", "ติ๊กเพิ่ม", true]] as const) {
      const [k, m] = [await person({ LINE: true }), await person({ LINE: true })];
      const typed = form();
      const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k} FOR UPDATE`);
      const mg = merge(k, m); // ผ่านคิวความยินยอมไปแล้ว ค้างที่แถวของคนที่เก็บไว้
      const w1 = await untilWaiting(h.pid, 1, mg);
      const p = edit(owner, m, { ...typed, marketingConsent: flag });
      const w2 = await untilWaiting(h.pid, 2, p);
      await h.release();
      const [g, r] = await Promise.all([mg, p]);
      const [keep, gone] = [await rowOf(k), await rowOf(m)];
      const same3 = gone.status === "MERGED" && gone.name !== typed.name && gone.phone !== typed.phone && gone.email !== typed.email;
      if (flag) {
        const flagOff = await P.memberActivity.count({ where: { customerId: { in: [k, m] }, type: "MARKETING_FLAG_OFF" } });
        chk(n, `${label}: ถูกรวมเข้าคนอื่นระหว่างรอ → 409 ไม่เขียนลงรหัสที่ปิดไปแล้ว และไม่แตะความยินยอมของคนที่เก็บไว้ ◆`, w1 && w2 && g.ok && thai409(r) && same3 && keep.marketingConsent === true && same(await rowsOf(k), { LINE: true }) && flagOff === 0, "409", { w1, w2, g: g.msg, r: [r.ok, r.status, r.msg], gone: [gone.status, gone.name, gone.phone], keep: [keep.marketingConsent, await rowsOf(k)], flagOff });
      } else {
        const q = await quitAt(k, owner.userId);
        chk(n, `${label}: ถูกรวมเข้าคนอื่นระหว่างรอ → การถอนลงที่คนที่เก็บไว้พร้อมหลักฐาน · ชื่อ/เบอร์/อีเมลไม่เขียน · 409 บอกว่าอะไรลงแล้ว ◆`, w1 && w2 && g.ok && halfSaved(r) && same3 && q.ok && gone.marketingConsent === false, "ถอนแล้ว + 409", { w1, w2, g: g.msg, r: [r.ok, r.status, r.msg], gone: [gone.status, gone.name, gone.phone, gone.marketingConsent], q });
      }
    }

    const c = await person({ LINE: true });
    const typed = form();
    const h = await hold(async (tx) => { await queue(tx, c); await tx.customer.update({ where: { id: c }, data: { status: "CLOSED" } }); });
    const p = edit(owner, c, { ...typed, marketingConsent: false });
    const w = await untilWaiting(h.pid, 1, p);
    await h.release();
    const r = await p;
    const [now, q] = [await rowOf(c), await quitAt(c, owner.userId)];
    chk("3.3", "เอาติ๊กออก: บัญชีถูกปิด (ไม่ได้ลบข้อมูล) ระหว่างรอ → การถอนยังอยู่ครบ · ข้อมูลในฟอร์มไม่เขียน · 409 ◆", w && halfSaved(r) && q.ok && now.status === "CLOSED" && now.name !== typed.name && now.phone !== typed.phone, "ถอนแล้ว + 409", { w, r: [r.ok, r.status, r.msg], now: [now.status, now.name, now.phone], q });

    const [k4, m4] = [await person({ LINE: true }), await person({ LINE: true })];
    const mg4 = await merge(k4, m4);
    await P.memberConsent.create({ data: { tenantId: T, customerId: m4, channel: "PUSH", granted: true, source: "SIGNUP_FORM", grantedAt: new Date() } }); // ให้การลบมีแถวที่ต้องรอ
    const typed4 = form();
    const x = await duringErase(m4, () => edit(owner, m4, { ...typed4, marketingConsent: false }));
    const [old, q4] = [await rowOf(m4), await quitAt(k4, owner.userId)];
    chk("3.4", "เอาติ๊กออกที่รหัสที่ถูกรวมแล้ว ซึ่งถูกลบข้อมูลระหว่างรอ → คนที่เก็บไว้ยังถูกถอนครบ · รหัสที่ลบไม่มีข้อมูลกลับมา ◆", mg4.ok && x.raced && halfSaved(x.r) && q4.ok && old.name === ERASED && old.phone === null && old.email === null && !old.marketingConsent && (await P.party.count({ where: { tenantId: T, phone: typed4.phone } })) === 0, "ถอนแล้ว + 409", { mg4: mg4.msg, ...x.info, old: [old.name, old.phone, old.email], q4 });
  });

  // ═══ 4 ทางแก้ข้อมูลของแอป/API และหน้าลูกค้า ═══
  await section("4", async () => {
    const a = await person({ LINE: true });
    const typed = form();
    const x = await duringErase(a, () => run(PR.updateMember(ctx, owner, a, { fields: { firstName: typed.name, phone: typed.phone, allergy: "กุ้ง" }, tags: ["ลูกค้าประจำ"] })));
    const bad = await dirt(a, ["LINE"], typed);
    chk("4.1", "updateMember (แอป/API): ลบข้อมูลเสร็จระหว่างรอ → 409 ไม่มีชื่อ เบอร์ แท็ก ค่าฟิลด์กลับมา ◆", x.raced && thai409(x.r) && bad.length === 0, "409 + สะอาด", { ...x.info, bad });

    const b = await person({ LINE: true });
    const self = { userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: b };
    const y = await duringErase(b, () => run(ME.meUpdate({ ...ctx, actorUserId: null }, self, b, { fields: { nickname: "ชื่อเล่นเดิม" } })));
    const bad2 = await dirt(b, ["LINE"]);
    chk("4.2", "ลูกค้าแก้ข้อมูลตัวเอง (meUpdate): ลบข้อมูลเสร็จระหว่างรอ → 409 ไม่มีชื่อเล่นกลับมา ◆", y.raced && thai409(y.r) && bad2.length === 0, "409 + สะอาด", { ...y.info, bad2 });

    const c = await person({ LINE: true });
    await PV.eraseMember(ctx, c);
    const late = await run(PR.updateMember(ctx, owner, c, { fields: { firstName: "เปิดค้าง" } }));
    const bad3 = await dirt(c, ["LINE"]);
    chk("4.3", "updateMember บนรหัสที่ลบไปก่อนแล้ว → 409 ◆", thai409(late) && bad3.length === 0, "409", { late: [late.ok, late.status, late.msg], bad3 });
  });

  await section("4b", async () => {
    const id = await person({ LINE: true }, { homeUnitId: UA });
    const h = await hold(async (tx) => { await queue(tx, id); await tx.customer.update({ where: { id }, data: { homeUnitId: UB } }); });
    const p = run(PR.updateMember({ ...ctx, actorUserId: mgrA.userId }, mgrA, id, { fields: { firstName: "ย้ายแล้ว" } }));
    const w = await untilWaiting(h.pid, 1, p);
    await h.release();
    const r = await p;
    const c = await rowOf(id);
    chk("4.4", "updateMember: สมาชิกถูกย้ายไปสาขาอื่นระหว่างรอ → \"ไม่พบ\" ไม่เขียนอะไร ◆", w && !r.ok && r.status === 404 && c.firstName === null && (await P.memberActivity.count({ where: { customerId: id } })) === 0, "404", { w, r: [r.ok, r.status, r.msg], first: c.firstName });

    const gone = await person({ LINE: true });
    const [phone, fresh] = [(await rowOf(gone)).phone as string, tel()];
    const x = await duringErase(gone, () => run(IM.importMembers(ctx, owner, { rows: [{ p: phone, n: "จากไฟล์" }, { p: fresh, n: "คนถัดไป" }], mapping: { p: "phone", n: "firstName" }, options: { onDuplicate: "update" } })));
    const bad = await dirt(gone, ["LINE"]);
    chk("4.5", "นำเข้าไฟล์: คนในแถวแรกถูกลบข้อมูลระหว่างรอ → แถวนั้นนับเป็นแถวผิด แถวถัดไปนำเข้าต่อ ◆", x.raced && x.r.ok && x.r.val?.failed === 1 && x.r.val?.created === 1 && x.r.val?.errors?.[0]?.row === 1 && bad.length === 0, "ผิด 1 สร้าง 1", { ...x.info, val: x.r.val, bad });
  });

  // ═══ 5 คนที่ปิดบัญชีไว้ก่อน (สถานะ CLOSED อยู่แล้ว) ถูกลบข้อมูลระหว่างรอ ═══
  await section("5", async () => {
    const [k, m] = [await person({ LINE: true }, { status: "CLOSED" }), await person({})];
    const phone = (await rowOf(m)).phone as string;
    const x = await duringErase(k, () => merge(k, m));
    const bad = await dirt(k, ["LINE"]);
    const other = await rowOf(m);
    chk("5.1", "รวมคนอื่นเข้าบัญชีที่ปิดอยู่ ซึ่งถูกลบข้อมูลระหว่างรอ → 409 เบอร์ของอีกคนไม่ไปอยู่บนรหัสที่ลบ อีกคนไม่ถูกแตะ ◆", x.raced && thai409(x.r) && bad.length === 0 && other.status === "ACTIVE" && other.phone === phone, "409", { ...x.info, bad, other: [other.status, other.phone] });

    const g = await person({ LINE: true }, { status: "CLOSED" });
    const y = await duringErase(g, () => run(PV.setConsent(ctx, owner, g, { channel: "LINE", granted: true, source: "STAFF" })));
    const bad2 = await dirt(g, ["LINE"]);
    chk("5.2", "ให้ความยินยอมกับบัญชีที่ปิดอยู่ ซึ่งถูกลบข้อมูลระหว่างรอ → 409 ไม่กลับเป็นยินยอม ◆", y.raced && thai409(y.r) && bad2.length === 0, "409", { ...y.info, bad2 });

    const dead = await person({ LINE: true });
    await PV.eraseMember(ctx, dead);
    const give = await run(PV.setConsent(ctx, owner, dead, { channel: "LINE", granted: true, source: "STAFF" }));
    const bad4 = await dirt(dead, ["LINE"]);
    const take = await run(PV.setConsent(ctx, owner, dead, { channel: "LINE", granted: false, source: "STAFF" }));
    chk("5.4", "รหัสที่ลบข้อมูลไปก่อนแล้ว: ให้ความยินยอม → 409 ไม่เขียนอะไร · ถอนยังผ่านเหมือนเดิม ◆", thai409(give) && bad4.length === 0 && take.ok && take.val?.granted === false, "409 / ผ่าน", { give: [give.ok, give.status, give.msg], bad4, take: take.msg });

    const c = await person({ LINE: true }, { status: "CLOSED" });
    const typed = form();
    const z = await duringErase(c, () => edit(owner, c, typed));
    const bad3 = await dirt(c, ["LINE"], typed);
    chk("5.3", "ฟอร์มของบัญชีที่ปิดอยู่ ซึ่งถูกลบข้อมูลระหว่างรอ → 409 ◆", z.raced && thai409(z.r) && bad3.length === 0, "409", { ...z.info, bad3 });
  });

  // ═══ 6 ตัวเทียบ: ไม่มีการลบ = บันทึกได้เหมือนเดิม ═══
  await section("6", async () => {
    const out: unknown[] = [];
    for (const [rows, flag, wantFlag] of [[{ LINE: true }, { marketingConsent: false }, false], [{}, { marketingConsent: true }, true], [{ LINE: true }, {}, true]] as const) {
      const id = await person({ ...rows } as Record<string, boolean>);
      const typed = form();
      const r = await edit(owner, id, { ...typed, ...flag });
      const c = await rowOf(id);
      const party = c.partyId ? await P.party.findUnique({ where: { id: c.partyId } }) : null;
      if (!r.ok || c.name !== typed.name || c.phone !== typed.phone || c.email !== typed.email || c.marketingConsent !== wantFlag || party?.phone !== typed.phone) out.push([flag, r.msg, c.name, c.phone, c.email, c.marketingConsent, party?.phone]);
    }
    chk("6.1", "แก้ตามปกติทั้งสามทาง: ข้อมูลลงครบ ธงถูก และผูกตัวตนกลางให้สมาชิกเก่า", out.length === 0, "บันทึกครบ", out);

    const closed = await person({}, { status: "CLOSED" });
    const r2 = await edit(owner, closed, { name: "แก้ตอนปิด" });
    const r3 = await run(PR.updateMember(ctx, owner, closed, { fields: { firstName: "แก้ได้" } }));
    const [k, m] = [await person({}), await person({})];
    await merge(k, m);
    const r4 = await edit(owner, m, { name: "รหัสเก่า" });
    chk("6.2", "ปิดไว้เฉย ๆ (ไม่ได้ลบข้อมูล) หรือถูกรวมไปก่อนเปิดฟอร์ม → แก้ได้เหมือนเดิม", r2.ok && r3.ok && r4.ok && (await rowOf(closed)).name === "แก้ตอนปิด" && (await rowOf(m)).name === "รหัสเก่า", "แก้ได้", { r2: r2.msg, r3: r3.msg, r4: r4.msg });

    const two = await person({});
    const phone = tel();
    const h = await hold((tx) => tx.customer.update({ where: { id: two }, data: { phone } }));
    const p = edit(owner, two, { name: "แก้แต่ชื่อ" });
    const w = await untilWaiting(h.pid, 1, p);
    await h.release();
    const r5 = await p;
    const c5 = await rowOf(two);
    chk("6.3", "แก้ชื่ออย่างเดียวระหว่างที่อีกคนกำลังเปลี่ยนเบอร์ → ได้ทั้งสองอย่าง ไม่เขียนเบอร์เก่าทับ ◆", w && r5.ok && c5.name === "แก้แต่ชื่อ" && c5.phone === phone, "เบอร์ใหม่", { w, r5: r5.msg, c5: [c5.name, c5.phone], phone });
  });

  await section("6b", async () => {
    const id = await person({});
    const old = (await rowOf(id)).phone as string;
    const h = await hold((tx) => tx.customer.update({ where: { id }, data: { phone: tel() } }));
    const p = edit(owner, id, { name: "ส่งเบอร์เดิมมาด้วย", phone: old });
    const w = await untilWaiting(h.pid, 1, p);
    await h.release();
    const r = await p;
    const c = await rowOf(id);
    chk("6.4", "ฟอร์มส่งเบอร์เดิม แต่เบอร์ถูกเปลี่ยนคั่นระหว่างรอ (ต้องล็อกแรงขึ้น) → เริ่มใหม่เองแล้วบันทึกตามฟอร์ม", w && r.ok && c.name === "ส่งเบอร์เดิมมาด้วย" && c.phone === old, "ตามฟอร์ม", { w, r: [r.ok, r.status, r.msg], c: [c.name, c.phone], old });
  });

  // ═══ 7 พนักงานจำกัดสาขาในฟอร์มเดิม ═══
  await section("7", async () => {
    const near = await person({ LINE: true }, { homeUnitId: UA });
    const r1 = await edit(mgrA, near, { name: "สาขาตน", marketingConsent: false });
    const made = (await P.memberConsent.findMany({ where: { customerId: near }, orderBy: { channel: "asc" } })) as Any[];
    const act = (await P.memberActivity.findMany({ where: { customerId: near, type: "MARKETING_FLAG_OFF" } })) as Any[];
    const aud = (await P.auditLog.findMany({ where: { tenantId: T, targetId: near, action: "member.privacy.consent" } })) as Any[];
    chk("7.1", "เอาติ๊กออกของสมาชิกสาขาตน → ถอนครบสามช่อง ทุกหลักฐานมีชื่อผู้ทำ", r1.ok && same(await rowsOf(near), { EMAIL: false, LINE: false, SMS: false }) && made.every((r) => r.byUserId === mgrA.userId && r.source === "STAFF" && r.revokedAt) && act.length === 1 && act[0].actorUserId === mgrA.userId && aud.length === 3 && aud.every((a) => a.actorId === mgrA.userId), "3 ช่อง", { r1: r1.msg, made: made.map((r) => [r.channel, r.granted, r.source, r.byUserId]), act: act.length, aud: aud.length });

    const far = await person({ LINE: true }, { homeUnitId: UB });
    const visit = await person({ LINE: true }, { homeUnitId: UB });
    await P.memberActivity.create({ data: { tenantId: T, customerId: visit, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
    await VIS.setSeesAllBranches(ctx, owner, true);
    const snap = async (ids: string[]) => {
      const where = { customerId: { in: ids } };
      return JSON.stringify([await P.customer.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } }), await P.memberConsent.findMany({ where, orderBy: { id: "asc" } }), await P.memberActivity.count({ where }), await P.auditLog.count({ where: { tenantId: T, targetId: { in: ids } } }), await P.outboxEvent.count({ where: { tenantId: T } })], (_k, v) => (typeof v === "bigint" ? String(v) : v)); // แถวลูกค้ามีคอลัมน์ BigInt
    };
    const before = await snap([far, visit]);
    const no = [await edit(mgrA, far, { name: "ข้าม", marketingConsent: false }), await edit(mgrA, visit, { name: "ข้าม", marketingConsent: false }), await edit(mgrA, `c${rand}ghost`, { name: "ข้าม" })];
    chk("7.2", "สมาชิกสาขาอื่น หรือแค่เคยแวะสาขาตน (สวิตช์เห็นทุกสาขาเปิดอยู่) → \"ไม่พบ\" ข้อความเดียวกับรหัสที่ไม่มีจริง ไม่มีอะไรขยับ", no.every((r) => !r.ok && /ไม่พบ/.test(r.msg ?? "") && r.msg === no[2]!.msg) && (await snap([far, visit])) === before, "ไม่พบ ×3", no.map((r) => [r.ok, r.msg]));
    await VIS.setSeesAllBranches(ctx, owner, false);

    const [k, old] = [await person({ LINE: true }, { homeUnitId: UB }), await person({ LINE: true }, { homeUnitId: UA })];
    const mg = await merge(k, old);
    const r3 = await edit(mgrA, old, { name: "รหัสเก่า", marketingConsent: false });
    const kept = (await P.memberConsent.findMany({ where: { customerId: k } })) as Any[];
    chk("7.3", "รหัสเก่าอยู่สาขาตน คนที่เก็บไว้อยู่สาขาอื่น → ถอนถึงคนที่เก็บไว้ (ตั้งใจ: ลูกค้าขอเลิกรับต้องมีผลจริง)", mg.ok && r3.ok && same(await rowsOf(k), { EMAIL: false, LINE: false, SMS: false }) && kept.every((r) => r.byUserId === mgrA.userId) && (await rowOf(k)).marketingConsent === false, "ถอนครบ", { mg: mg.msg, r3: r3.msg, rows: await rowsOf(k) });

    for (const [n, label, flag] of [["7.4", "เอาติ๊กออก", { marketingConsent: false }], ["7.5", "ไม่แตะธง", {}]] as const) {
      const id = await person({ LINE: true }, { homeUnitId: UA });
      const h = await hold(async (tx) => { await queue(tx, id); await tx.customer.update({ where: { id }, data: { homeUnitId: UB } }); });
      const p = edit(mgrA, id, { name: "ย้ายแล้ว", ...flag });
      const w = await untilWaiting(h.pid, 1, p);
      await h.release();
      const r = await p;
      const c = await rowOf(id);
      chk(n, `${label}: สมาชิกถูกย้ายไปสาขาอื่นระหว่างรอ → "ไม่พบ" ไม่เขียนอะไร ◆`, w && !r.ok && /ไม่พบ/.test(r.msg ?? "") && c.name !== "ย้ายแล้ว" && c.marketingConsent === true && same(await rowsOf(id), { LINE: true }) && (await P.memberActivity.count({ where: { customerId: id } })) === 0 && (await P.auditLog.count({ where: { tenantId: T, targetId: id } })) === 0, "ไม่พบ", { w, r: [r.ok, r.msg], c: [c.name, c.marketingConsent], rows: await rowsOf(id) });
    }
  });
  await section("7b", async () => {
    const [k, m] = [await person({ LINE: true }, { homeUnitId: UB }), await person({ LINE: true }, { homeUnitId: UA })];
    const typed = form();
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k} FOR UPDATE`);
    const mg = merge(k, m);
    const w1 = await untilWaiting(h.pid, 1, mg);
    const p = edit(mgrA, m, { ...typed, marketingConsent: false });
    const w2 = await untilWaiting(h.pid, 2, p);
    await h.release();
    const [g, r] = await Promise.all([mg, p]);
    const [q, gone] = [await quitAt(k, mgrA.userId), await rowOf(m)];
    chk("7.6", "พนักงานสาขา ก เอาติ๊กออก ขณะรหัสนั้นถูกรวมเข้าคนของสาขา ข ระหว่างรอ → การถอนลงที่คนที่เก็บไว้ในชื่อผู้กด · ข้อมูลในฟอร์มไม่เขียน · 409 ◆", w1 && w2 && g.ok && halfSaved(r) && q.ok && gone.name !== typed.name && gone.phone !== typed.phone, "ถอนแล้ว + 409", { w1, w2, g: g.msg, r: [r.ok, r.status, r.msg], q, gone: [gone.name, gone.phone] });
  });

  // ═══ 8 ล็อกไม่ไขว้กับบิลและ CRM ═══
  await section("8", async () => {
    for (const [n, label, extra] of [["8.1", "แก้แค่ชื่อ", {}], ["8.2", "แก้เบอร์ด้วย", { phone: tel() }]] as const) {
      // ถอน EMAIL = ธงดับ (แก้แถวลูกค้า) แล้วไปค้างที่แถว SMS ซึ่งข้อสอบถือไว้ → บิลลงแถวลูกแล้วรอแก้แถวลูกค้า → ปล่อย
      const id = await person({ EMAIL: true, SMS: false });
      await P.memberConsent.updateMany({ where: { customerId: id, channel: "SMS" }, data: { revokedAt: null } }); // ยังไม่มีหลักฐานถอนจริง ⇒ การเอาติ๊กออกต้องประทับแถวนี้
      const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${id} AND "channel" = 'SMS' FOR UPDATE`);
      const ours = edit(owner, id, { name: "เลิกรับ", ...extra, marketingConsent: false });
      const w1 = await untilWaiting(h.pid, 1, ours);
      const ref = `qc-${rand}-${n}`;
      // ลำดับคำสั่งเดียวกับ `member-bridges.ts recordSpendOnce`
      const bill = run(P.$transaction(async (tx: Any) => {
        const flag = await MB.recordOnce(ctx, { customerId: id, unitId: UA, module: "pos", type: "PURCHASE", refType: "PosSale", refId: ref, summary: "ชำระเงิน" }, tx);
        if (flag.created) await MB.recordSpend(T, id, 12_300, tx);
      }, { timeout: 30_000, maxWait: 15_000 }));
      const w2 = await untilWaiting(h.pid, 2, bill);
      await h.release(); // ต้องปล่อยภายใน 1 วินาทีหลังบิลเริ่มรอ — ฐานตรวจล็อกไขว้ครั้งเดียวต่อผู้รอ บิลจึงเป็นคนพบ
      const [o, b] = await Promise.all([ours, bill]);
      const c = await rowOf(id);
      chk(n, `เอาติ๊กออก (${label}) ชนกับบิลที่ลงแถวประวัติแล้วรอบวกยอด → สำเร็จทั้งคู่ บิลไม่ถูกยกเลิก ยอดเข้าครบ ◆(เฉพาะโค้ดรอบแรก)`, w1 && w2 && o.ok && b.ok && c.totalSpentSatang === 12_300 && c.name === "เลิกรับ" && same(await rowsOf(id), { EMAIL: false, LINE: false, SMS: false }), "สำเร็จทั้งคู่", { w1, w2, o: [o.ok, o.status, o.msg], b: [b.ok, b.msg], spent: c.totalSpentSatang, rows: await rowsOf(id) });
    }

    const CONS = (await import("@/lib/modules/crm/consents" as string)) as Any;
    const CONT = (await import("@/lib/modules/crm/contacts" as string)) as Any;
    const CRM = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
    const cx = { tenantId: T, systemId: CRM, actorUserId: owner.userId };
    const id = await person({ LINE: true, SMS: true });
    const contact = (await CONT.createContact(cx, owner, { firstName: `ผู้ติดต่อ ${rand}`, phone: tel(), sourceKind: "CRM", force: true })).contact.id as string;
    await P.crmContact.update({ where: { id: contact }, data: { memberCustomerId: id } });
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${id} AND "channel" = 'SMS' FOR UPDATE`);
    const crm = run(CONS.set(cx, owner, contact, { channel: "EMAIL", granted: true }, { expected: { granted: null } })); // จองแถว EMAIL แล้วค้างที่ SMS
    const w = await untilWaiting(h.pid, 1, crm);
    const tags = run(PR.updateMember(ctx, owner, id, { tags: ["ประจำ"] }));
    const early = await Promise.race([tags, sleep(6_000).then(() => null)]); // ข้อสอบยังถือล็อกอยู่
    await h.release();
    const [t, g] = await Promise.all([tags, crm]);
    chk("8.3", "CRM จองช่องความยินยอมค้างอยู่ → แก้แท็กสมาชิกคนนั้นเสร็จได้ทันทีไม่ต้องรอ และ CRM บันทึกสำเร็จ ◆(เฉพาะโค้ดรอบแรก)", w && early !== null && t.ok && g.ok && same((await rowOf(id)).tags, ["ประจำ"]) && (await rowsOf(id)).EMAIL === true, "ไม่รอกัน", { w, early: early !== null, t: t.msg, g: g.msg });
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
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: T } })) === 0, "0", left, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member erase race =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
