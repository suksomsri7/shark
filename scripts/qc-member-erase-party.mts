// QC — ลบข้อมูลสมาชิกแล้วตัวตนกลาง (Party) ต้องไม่เหลือข้อมูลของเขา · งานลบตามอายุต้องเห็นบัญชีที่ปิดไว้ (EP-*)
//
// ข้อที่ลงท้ายชื่อด้วย ◆ = ตัวจับบั๊ก ต้องแดงบนโค้ดก่อนแก้ (8ca905f6b) · ข้ออื่นเป็นตัวเทียบ/กันถอยหลัง
// ร้านชั่วคราว `qc-epa-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed · `sweepAutoErase` เรียกแบบระบุระบบเสมอ (ไม่กวาดร้านอื่นในฐาน)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-erase-party.mts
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
  cks.push({ id: `EP-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [EP-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};
const section = async (id: string, fn: () => Promise<void>) => {
  try { await fn(); } catch (e) { chk(`${id}.crash`, "หมวดนี้จบโดยไม่ล้ม", false, "จบ", e instanceof Error ? `${e.name}: ${e.message.slice(-500)}` : String(e)); }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const rand = randomBytes(4).toString("hex");
const TAG = `qc-epa-${rand}`;
let T = "";
const USERS: string[] = [];
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const PT = (await import("@/lib/modules/party" as string)) as Any;
  const AP = (await import("@/lib/modules/approval/service" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC epa ${rand}`, slug: TAG } })).id;
  const u = await P.user.create({ data: { email: `${TAG}-owner@qc.invalid`, name: `เจ้าของ ${rand}` } });
  USERS.push(u.id);
  await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  const owner = { userId: u.id as string, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const AGED = (await createSystem(T, "MEMBER", `สมาชิกสอง ${rand}`)).id as string;
  const ACC = (await createSystem(T, "ACCOUNT", `บัญชี ${rand}`)).id as string;
  const ctx = { tenantId: T, systemId: SYS, actorUserId: owner.userId };
  const aged = { tenantId: T, systemId: AGED, actorUserId: null };
  const ERASED = PV.ERASED_NAME as string;

  let seq = 0;
  const num = () => { seq += 1; return String(10_000_000 + ((parseInt(rand, 16) + seq * 7919) % 89_999_999)); };
  const FIELDS = ["phone", "phoneNorm", "email", "taxId", "address"] as const;
  /** ตัวตนกลางที่มีข้อมูลจริงครบทุกช่อง */
  const mkParty = async (): Promise<Any> => {
    const n = num();
    return P.party.create({ data: { tenantId: T, kind: "PERSON", name: `สมหมาย ${n}`, phone: `+6669${n.slice(1)}`, phoneNorm: PT.normalizePartyPhone(`+6669${n.slice(1)}`), email: `p${n}@qc.invalid`, taxId: `10000${n}`, address: `บ้านเลขที่ ${n}` } });
  };
  const partyNow = (p: Any) => P.party.findUnique({ where: { id: p.id } }) as Promise<Any>;
  const brief = (p: Any) => (p ? [p.name, ...FIELDS.map((k) => p[k])] : null);
  const wiped = (p: Any) => p.name === ERASED && FIELDS.every((k) => p[k] === null);
  const kept = (was: Any, p: Any) => p.name === was.name && FIELDS.every((k) => was[k] !== null && p[k] === was[k]);
  const person = async (data: Any = {}): Promise<string> => {
    const n = num();
    return (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `EP${rand}${seq}`, name: `เดิม ${n}`, phone: `07${n}`, email: `m${n}@qc.invalid`, ...data } })).id as string;
  };
  const rowOf = (id: string) => P.customer.findUnique({ where: { id } }) as Promise<Any>;
  const withParty = async (): Promise<{ id: string; p: Any }> => { const p = await mkParty(); return { id: await person({ name: p.name, phone: p.phoneNorm, email: p.email, partyId: p.id }), p }; };
  const heldByAccount = (p: Any) => P.accountContact.create({ data: { tenantId: T, systemId: ACC, name: p.name, partyId: p.id } });

  // ═══ 1 ช่องของตัวตนกลางหลังการลบ ═══
  await section("1", async () => {
    const a = await withParty();
    const r = await PV.eraseMember(ctx, a.id);
    const pa = await partyNow(a.p);
    chk("1.1", "ไม่มีผู้ถืออื่น → ชื่อเป็นป้ายลบ และเบอร์ · เบอร์รูปแบบค้นหา · อีเมล · เลขภาษี · ที่อยู่ ว่างทุกช่อง ◆", r.erased === true && wiped(pa), "ว่าง 5 ช่อง", brief(pa));

    const b = await withParty();
    await heldByAccount(b.p);
    const r2 = await PV.eraseMember(ctx, b.id);
    const pb = await partyNow(b.p);
    chk("1.2", "ผู้ติดต่อบัญชียังถือ → ตัวตนกลางคงครบทุกช่อง · แถวสมาชิกถูกล้าง", r2.erased === true && kept(b.p, pb) && (await rowOf(b.id)).name === ERASED && (await rowOf(b.id)).phone === null, "คงครบ", brief(pb));

    // ล้างสองตัวในคำสั่งเดียว + อีกตัวที่ล้างไปก่อน = ช่องว่างซ้ำกันหลายแถวในร้านเดียวไม่ชนข้อจำกัดใด
    const [keep, old, oldHeld] = [await withParty(), await withParty(), await withParty()];
    for (const x of [old, oldHeld]) await PR.mergeMembers(ctx, owner, { keepId: keep.id, mergeId: x.id, confirm: "MERGE" });
    await heldByAccount(oldHeld.p);
    const ids = [(await rowOf(old.id)).partyId, (await rowOf(oldHeld.id)).partyId];
    await PV.eraseMember(ctx, keep.id);
    const [pk, po, ph] = [await partyNow(keep.p), await partyNow(old.p), await partyNow(oldHeld.p)];
    chk("1.3", "รหัสเก่าที่ถูกรวมถือตัวตนกลางคนละตัว → ล้างครบทุกช่องเหมือนกันทั้งของคนที่เก็บไว้และของรหัสเก่า ◆", ids[0] === old.p.id && wiped(pk) && wiped(po), "ว่างทั้งสองตัว", { ids, pk: brief(pk), po: brief(po) });
    chk("1.4", "รหัสเก่าที่ตัวตนกลางมีผู้ติดต่อบัญชีถืออยู่ → ตัวนั้นคงครบ", ids[1] === oldHeld.p.id && kept(oldHeld.p, ph), "คงครบ", { ids, ph: brief(ph) });
  });

  // ═══ 2 คนใหม่ใช้เบอร์เดิมหลังการลบ ═══
  await section("2", async () => {
    const a = await withParty();
    const phone = a.p.phoneNorm as string;
    const before = await PT.findOrCreate(T, { name: "คนใหม่", phone });
    chk("2.1", "ตัวเทียบ: ก่อนลบ เบอร์นี้จับคู่เจอตัวตนกลางเดิม", before.id === a.p.id && before.created === false, "ตัวเดิม", before);
    await PV.eraseMember(ctx, a.id);
    const byPhone = await PT.findOrCreate(T, { name: "คนใหม่", phone });
    chk("2.2", "หลังลบ: จับคู่ด้วยเบอร์เดิม → ได้ตัวตนกลางใหม่ ไม่ใช่ตัวที่ถูกล้าง ◆", byPhone.created === true && byPhone.id !== a.p.id, "ตัวใหม่", { byPhone, old: a.p.id });

    const b = await withParty();
    await PV.eraseMember(ctx, b.id);
    const byTax = await PT.findOrCreate(T, { name: "คนใหม่", taxId: b.p.taxId });
    const byMail = await PT.findOrCreate(T, { name: b.p.name, email: b.p.email });
    chk("2.3", "หลังลบ: จับคู่ด้วยเลขภาษีเดิม หรือชื่อ+อีเมลเดิม → ไม่ได้ตัวที่ถูกล้าง ◆", byTax.created === true && byTax.id !== b.p.id && byMail.id !== b.p.id, "ตัวใหม่", { byTax, byMail, old: b.p.id });

    const c = await withParty();
    await PV.eraseMember(ctx, c.id);
    const made = await PR.createMember(ctx, owner, { firstName: "สมัครใหม่", phone: c.p.phoneNorm, source: "POS", consents: [] });
    const fresh = await rowOf(made.customerId);
    const pc = await partyNow(c.p);
    chk("2.4", "สมัครสมาชิกใหม่ด้วยเบอร์ของคนที่ลบไปแล้ว → รหัสใหม่ ตัวตนกลางใหม่ · ตัวที่ถูกล้างไม่ถูกเขียนกลับ ◆", made.created === true && made.customerId !== c.id && !!fresh.partyId && fresh.partyId !== c.p.id && wiped(pc), "ตัวใหม่", { made, party: fresh.partyId, old: c.p.id, pc: brief(pc) });
  });

  // ═══ 3 งานลบตามอายุ ═══
  const setYears = (years: number) => PV.setAutoEraseYears({ ...aged, actorUserId: owner.userId }, owner, years);
  const OLD = new Date(Date.now() - 3 * 365 * 86_400_000);
  const member = (data: Any = {}) => person({ memberSystemId: AGED, lastActivityAt: OLD, ...data });
  const reqs = (id: string) => P.memberPrivacyRequest.findMany({ where: { tenantId: T, customerId: id }, select: { type: true, status: true, requestedVia: true, approvalRequestId: true } }) as Promise<Any[]>;
  const sweep = () => PV.sweepAutoErase(aged, new Date()) as Promise<{ created: number }>;
  const waitingOne = (r: Any[]) => r.length === 1 && r[0].type === "DELETE" && r[0].status === "PENDING" && r[0].requestedVia === "API" && !!r[0].approvalRequestId;

  await section("3", async () => {
    const closed = await member({ status: "CLOSED" });
    await sweep();
    chk("3.1", "ร้านไม่ได้ตั้งจำนวนปี (ค่าเริ่มต้น) → ไม่แตะใครเลย", (await PV.getAutoEraseYears(aged)) === 0 && (await reqs(closed)).length === 0, "0", await reqs(closed));

    await setYears(1);
    const s = await sweep();
    const row = await rowOf(closed);
    const rq = await reqs(closed);
    chk("3.2", "ไม่มีสายอนุมัติ: บัญชีที่ปิดไว้ ชื่อจริงยังอยู่ ไม่เคลื่อนไหวเกินกำหนด → ขอลบและลบทันที ◆", s.created === 1 && rq.length === 1 && rq[0].status === "DONE" && row.name === ERASED && row.phone === null && row.status === "CLOSED", "ลบ", { s, rq, name: row.name });
  });

  await section("4", async () => {
    await AP.createPolicy({ tenantId: T }, { name: `ลบข้อมูล ${rand}`, entityType: "member.erase", steps: [{ order: 1, approverRole: "OWNER" }] });
    const [closed, noName, active, recent] = [await member({ status: "CLOSED" }), await member({ status: "CLOSED", name: null }), await member(), await member({ status: "CLOSED", lastActivityAt: new Date() })];
    const gone = await member();
    await PV.eraseMember(aged, gone); // ลบโดยไม่ผ่านคำขอ ⇒ ตารางคำขอกันให้ไม่ได้
    const keeper = await member({ lastActivityAt: new Date() });
    const merged = await member({ status: "MERGED", mergedIntoId: keeper });
    const closedCode = await member({ status: "CLOSED", mergedIntoId: keeper });
    const orphan = await member({ status: "CLOSED", mergedIntoId: gone });
    const asked: string[] = [];
    for (const status of ["PENDING", "APPROVED", "DONE"]) {
      const id = await member({ status: "CLOSED" });
      await P.memberPrivacyRequest.create({ data: { tenantId: T, customerId: id, type: "DELETE", status, requestedVia: "STAFF" } });
      asked.push(id);
    }
    const s1 = await sweep();
    const r = { closed: await reqs(closed), noName: await reqs(noName), active: await reqs(active), orphan: await reqs(orphan) };
    chk("4.1", "มีสายอนุมัติ: บัญชีที่ปิดไว้ (รวมแถวไม่มีชื่อ) → คำขอลบรออนุมัติ 1 ใบ ◆", waitingOne(r.closed) && waitingOne(r.noName), "PENDING", r);
    chk("4.2", "สมาชิกที่ใช้งานอยู่ → ขอลบเหมือนเดิม", waitingOne(r.active), "PENDING", r.active);
    const still = [await rowOf(closed), await rowOf(active)];
    chk("4.3", "ระหว่างรออนุมัติ ข้อมูลยังอยู่ครบ", still.every((c) => c.name?.startsWith("เดิม") && c.phone !== null) && still[0].status === "CLOSED", "ยังอยู่", still.map((c) => [c.name, c.status]));
    chk("4.4", "เพิ่งเคลื่อนไหว → ไม่ขอ", (await reqs(recent)).length === 0, "0", await reqs(recent));
    chk("4.5", "ลบข้อมูลไปแล้ว → ไม่ขอ", (await reqs(gone)).length === 0 && (await rowOf(gone)).name === ERASED, "0", await reqs(gone));
    chk("4.6", "รหัสเก่าที่ถูกรวม (MERGED หรือถูกปิดทีหลัง) → ไม่ขอ เพราะล้างพร้อมคนที่เก็บไว้ซึ่งยังใช้งานอยู่", (await reqs(merged)).length === 0 && (await reqs(closedCode)).length === 0 && (await reqs(keeper)).length === 0, "0", [await reqs(merged), await reqs(closedCode), await reqs(keeper)]);
    chk("4.7", "รหัสเก่าที่ปิดไว้แต่คนที่เก็บไว้ลบข้อมูลไปแล้ว → ขอ เพราะไม่มีใครล้างให้อีก ◆", waitingOne(r.orphan), "PENDING", r.orphan);
    const dup = await Promise.all(asked.map(async (id) => (await reqs(id)).map((x) => x.status)));
    chk("4.8", "บัญชีที่ปิดไว้และมีคำขออยู่แล้ว (รอ · อนุมัติ · เสร็จ) → ไม่ขอซ้ำ", JSON.stringify(dup) === JSON.stringify([["PENDING"], ["APPROVED"], ["DONE"]]), "อย่างละ 1", dup);
    const s2 = await sweep();
    chk("4.9", "จำนวนที่สร้างตรงกับคำขอจริง · รันซ้ำ = 0 ◆", s1.created === 4 && s2.created === 0, "4 แล้ว 0", { s1, s2 });

    const rq = await P.memberPrivacyRequest.findFirst({ where: { tenantId: T, customerId: closed } });
    if (rq) await PV.applyEraseApproved(aged, { requestId: rq.id, approved: true });
    const done = await rowOf(closed);
    chk("4.10", "อนุมัติคำขอของบัญชีที่ปิดไว้ → ลบจริง คำขอจบ ◆", done.name === ERASED && done.phone === null && done.status === "CLOSED" && (await reqs(closed))[0]?.status === "DONE", "ลบ", { name: done.name, rq: await reqs(closed) });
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
console.log(`\n===== QC Member erase party =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
