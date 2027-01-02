// QC — ช่องที่เหลือหลังการลบข้อมูลส่วนบุคคลของสมาชิก (EF-*): ผูกแชทกลับ · รหัสเก่าที่ถูกรวม · ตัวตนกลาง · แท็ก
//
// จังหวะแข่งกำหนดเอง (วิธีเดียวกับ qc-member-erase-race.mts): ถือล็อกค้าง → ปล่อยคำสั่งจริง → รอจนฐานรายงานว่า "ติดรออยู่" จริง → ปล่อยล็อก
// ข้อที่ลงท้ายชื่อด้วย ◆ = ตัวจับบั๊ก ต้องแดงบนโค้ดก่อนแก้ (639065324) · ◆◆ = ต้องแดงบน 85bad7398 (รอบ 2) · ◆◆◆ = ต้องแดงบน 24923d43e (รอบ 3) · ข้ออื่นเป็นตัวเทียบ/กันถอยหลัง
// 2.18–2.20 = ตัวจับลำดับล็อก: ต้องแดงถ้า `eraseMember` ล็อก "รหัสเก่า → คนที่เก็บไว้"
// ร้านชั่วคราว `qc-efu-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-erase-followup.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, 700);
const chk = (id: string, n: string, ok: unknown, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `EF-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [EF-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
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

/** นับว่างานใน `meter.run` เปิดธุรกรรมกี่รอบ — ฐานยกเลิกแล้วทำใหม่เงียบ ๆ (`retryTxConflict`) = มากกว่า 1 */
const meter = new AsyncLocalStorage<{ n: number }>();
const openTx = P.$transaction.bind(P);
P.$transaction = (...a: Any[]) => { const m = meter.getStore(); if (m) m.n += 1; return openTx(...a); };

const rand = randomBytes(4).toString("hex");
const TAG = `qc-efu-${rand}`;
let T = "";
const USERS: string[] = [];
try {
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const SV = (await import("@/lib/modules/member/service" as string)) as Any;
  const CB = (await import("@/lib/modules/member/chat-bridge" as string)) as Any;
  const LS = (await import("@/lib/modules/member/list" as string)) as Any;
  const JN = (await import("@/lib/modules/member/journeys" as string)) as Any;
  const MB = (await import("@/lib/modules/member" as string)) as Any;
  const PT = (await import("@/lib/modules/party" as string)) as Any;
  const BR = (await import("@/lib/member-bridges" as string)) as Any;
  const SO = (await import("@/lib/modules/member/sources" as string)) as Any;
  const RV = (await import("@/lib/modules/member/reviews" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC efu ${rand}`, slug: TAG } })).id;
  const u = await P.user.create({ data: { email: `${TAG}-owner@qc.invalid`, name: `เจ้าของ ${rand}` } });
  USERS.push(u.id);
  await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  const owner = { userId: u.id as string, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const UA = (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${rand}`, slug: `${TAG}-a` } })).id as string;
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const CHAT = (await createSystem(T, "CHAT", `แชท ${rand}`)).id as string;
  const POS = (await createSystem(T, "POS", `ขาย ${rand}`)).id as string;
  await linkUnit(T, SYS, UA);
  await linkUnit(T, POS, UA);
  const ctx = { tenantId: T, systemId: SYS, actorUserId: owner.userId };
  const sec = (await P.memberSection.create({ data: { tenantId: T, systemId: SYS, key: "main", label: "ข้อมูลหลัก", isSystem: true } })).id as string;
  for (const key of ["firstName", "phone"]) await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec, key, systemKey: key, label: key, type: "TEXT", isSystem: true } });
  const allergy = (await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec, key: "allergy", label: "แพ้อาหาร", type: "TEXT" } })).id as string;

  const ERASED = PV.ERASED_NAME as string;
  const json = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === "bigint" ? String(x) : x));
  const same = (a: unknown, b: unknown) => json(a) === json(b);
  const thai409 = (r: Out) => !r.ok && r.status === 409 && /[ก-๙]/.test(r.msg ?? "");
  const say = (r: Out) => [r.ok, r.status, r.msg];
  let seq = 0;
  const tel = () => { seq += 1; return `06${String(10_000_000 + ((parseInt(rand, 16) + seq * 7919) % 89_999_999))}`; };
  /** ลูกค้าใหม่ 1 คน · ยินยอม LINE อยู่ 1 แถว (ให้การลบมีแถวที่ต้องรอ) · ยังไม่มีตัวตนกลาง */
  const person = async (extra: Any = {}): Promise<string> => {
    const phone = tel();
    const c = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `EF${rand}${seq}`, name: `เดิม ${seq}`, phone, email: `p${seq}-${rand}@qc.invalid`, marketingConsent: true, consentAt: new Date(), ...extra } });
    await P.memberConsent.create({ data: { tenantId: T, customerId: c.id, channel: "LINE", granted: true, source: "SIGNUP_FORM", grantedAt: new Date() } });
    return c.id as string;
  };
  const rowOf = (id: string) => P.customer.findUnique({ where: { id } }) as Promise<Any>;
  const mkParty = async (name: string, phone: string) => (await P.party.create({ data: { tenantId: T, kind: "PERSON", name, phone, phoneNorm: PT.normalizePartyPhone(phone), email: `${phone}@qc.invalid` } })).id as string;
  /** ห้องแชท WEBCHAT (`chatChannelToKey` เดียวกับของจริง) */
  const room = async (data: Any = {}) => (await P.chatContact.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", externalUserId: `${TAG}-${++seq}`, displayName: `ชื่อในแชท ${seq}`, ...data } })) as Any;
  const roomOf = (id: string) => P.chatContact.findUnique({ where: { id } }) as Promise<Any>;
  const idsOf = (customerId: string) => P.memberChannelIdentity.count({ where: { customerId } }) as Promise<number>;
  const merge = (keepId: string, mergeId: string) => run(PR.mergeMembers(ctx, owner, { keepId, mergeId, confirm: "MERGE" }));
  const pii = (c: Any) => Object.fromEntries(["phone", "phone2", "email", "firstName", "lastName", "nickname", "titleTh", "birthDate", "gender", "nationality", "avatarFileId", "lineUserId", "facebook", "note"].filter((k) => c[k] !== null).map((k) => [k, c[k]]));
  /** เริ่มลบข้อมูล แล้วนับว่าธุรกรรมลบวิ่งกี่รอบ */
  const meteredErase = (id: string) => { const m = { n: 0 }; return { p: meter.run(m, () => run(PV.eraseMember(ctx, id))), runs: () => m.n }; };
  /** บิลจริงหนึ่งใบ */
  const bill = async (memberId: string, satang: number, extra: Any = {}): Promise<string> => {
    seq += 1;
    const s = await P.posSale.create({ data: { tenantId: T, unitId: UA, systemId: POS, memberId, idempotencyKey: `${TAG}-s-${seq}`, receiptNo: `EF-${seq}`, status: "PAID", subtotalSatang: satang, grandTotalSatang: satang, paidAt: new Date(), ...extra } });
    return s.id as string;
  };
  const evtOf = (type: string, payload: Any) => ({ id: `efu-${++seq}`, tenantId: T, type, payload, systemId: null, unitId: null });
  const acts = (customerId: string, type: string) => P.memberActivity.count({ where: { customerId, type } }) as Promise<number>;
  /** ลบข้อมูล `id` ให้เสร็จระหว่างที่ `act` (เริ่มหลังการลบได้ล็อกแถวลูกค้า) กำลังรอ */
  const duringErase = async (id: string, act: () => Promise<Out>) => {
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "MemberConsent" WHERE "customerId" = ${id} FOR UPDATE`);
    const er = run(PV.eraseMember(ctx, id));
    const w1 = await untilWaiting(h.pid, 1, er);
    const p = act();
    const w2 = await untilWaiting(h.pid, 2, p);
    await h.release();
    const [e, r] = await Promise.all([er, p]);
    return { raced: w1 && w2 && e.ok && e.val?.erased === true, r, info: { w1, w2, erase: e.msg ?? e.val, r: say(r) } };
  };

  // ═══ 1 ผูกบัญชีแชทกับรหัสที่ลบข้อมูลแล้ว ═══
  await section("1", async () => {
    const live = await person();
    const r0 = await room();
    const ok = await run(CB.linkContact(ctx, { contactId: r0.id, customerId: live, method: "MANUAL" }, owner));
    const ident = await P.memberChannelIdentity.findFirst({ where: { customerId: live } });
    chk("1.1", "สมาชิกปกติ: ผูกห้องด้วยมือได้ แถวช่องทางและห้องชี้คนเดียวกัน", ok.ok && ok.val?.customerId === live && (await roomOf(r0.id)).customerId === live && ident?.contactId === r0.id && ident?.linkedBy === "MANUAL", "ผูก", { ok: say(ok), ident });

    const gone = await person();
    await PV.eraseMember(ctx, gone);
    const r1 = await room();
    const late = await run(CB.linkContact(ctx, { contactId: r1.id, customerId: gone, method: "MANUAL" }, owner));
    chk("1.2", "ผูกห้องด้วยมือกับรหัสที่ลบข้อมูลไปแล้ว → 409 ภาษาไทย ไม่มีแถวช่องทาง ห้องไม่ถูกแตะ ไม่มีเหตุการณ์ ◆", thai409(late) && (await idsOf(gone)) === 0 && (await roomOf(r1.id)).customerId === null && (await P.outboxEvent.count({ where: { tenantId: T, type: "chat.contact.linked", payload: { path: ["customerId"], equals: gone } } })) === 0, "409", { late: say(late), ids: await idsOf(gone) });

    const c = await person();
    const r2 = await room();
    const x = await duringErase(c, () => run(CB.linkContact(ctx, { contactId: r2.id, customerId: c, method: "MANUAL" }, owner)));
    chk("1.3", "ผูกด้วยมือ: ลบข้อมูลเสร็จระหว่างรอ → 409 ไม่ผูก ◆", x.raced && thai409(x.r) && (await idsOf(c)) === 0 && (await roomOf(r2.id)).customerId === null, "409", { ...x.info, ids: await idsOf(c) });

    const d = await person();
    const phone = (await rowOf(d)).phone as string;
    const ext = `${TAG}-wa-${++seq}`;
    const y = await duringErase(d, () => run(PR.linkIdentity(ctx, { channel: "WHATSAPP", externalId: ext, phone, displayName: "ชื่อจริงลูกค้า" })));
    chk("1.4", "linkIdentity (เบอร์ตรง): ลบข้อมูลเสร็จระหว่างรอ → 409 ไม่มีแถวช่องทาง ไม่มีเหตุการณ์ ◆", y.raced && thai409(y.r) && (await idsOf(d)) === 0 && (await P.outboxEvent.count({ where: { tenantId: T, type: "member.identity.linked", payload: { path: ["customerId"], equals: d } } })) === 0, "409", { ...y.info, ids: await idsOf(d) });

    const e = await person();
    const r3 = await room({ phone: (await rowOf(e)).phone });
    const z = await duringErase(e, () => run(CB.linkContact({ ...ctx, actorUserId: null }, { contactId: r3.id })));
    chk("1.5", "ผูกอัตโนมัติจากข้อความเข้า (ไม่มีคนกด): ลบข้อมูลเสร็จระหว่างรอ → ไม่ผูก ห้องยังว่าง ◆", z.raced && !z.r.ok && (await idsOf(e)) === 0 && (await roomOf(r3.id)).customerId === null, "ไม่ผูก", { ...z.info, ids: await idsOf(e), room: (await roomOf(r3.id)).customerId });
    const again = await run(CB.linkContact({ ...ctx, actorUserId: null }, { contactId: r3.id }));
    chk("1.6", "ข้อความถัดไปหลังลบเสร็จ → ไม่จับคู่กับใคร", again.ok && again.val?.customerId === null && (await idsOf(e)) === 0, "null", say(again));

    const auto = await person();
    const r4 = await room({ phone: (await rowOf(auto)).phone });
    const hit = await run(CB.linkContact({ ...ctx, actorUserId: null }, { contactId: r4.id }));
    chk("1.7", "ผูกอัตโนมัติกับสมาชิกปกติยังทำงาน (เบอร์ตรง)", hit.ok && hit.val?.matchedBy === "PHONE" && hit.val?.customerId === auto && (await roomOf(r4.id)).customerId === auto && (await idsOf(auto)) === 1, "PHONE", say(hit));

    // ฐาน QC ใช้ร่วมกันหลายห้อง: โปรเซสอื่นที่ระบายคิวทั้งฐานหยิบเหตุการณ์ของร้านนี้ไปทำด้วยโค้ดของเขาได้ (ข้อสอบนี้ไม่เคยระบายคิวเอง)
    // ⇒ ผูกห้องตรงในฐานโดยไม่ผ่าน `linkContact` = ไม่มีเหตุการณ์ในคิวให้ใครหยิบ เหลือแต่ตัวจัดการที่เราเรียกเอง
    const [was, still] = [await person(), await person()];
    const [r5, r6] = [await room({ customerId: was, linkedBy: "PHONE" }), await room({ customerId: still, linkedBy: "PHONE" })];
    await PV.eraseMember(ctx, was);
    const evt = (customerId: string, contactId: string) => ({ id: `efu-${++seq}`, tenantId: T, type: "chat.contact.linked", payload: { customerId, contactId, method: "PHONE" }, systemId: SYS, unitId: null });
    const linkedActs = (id: string) => P.memberActivity.count({ where: { customerId: id, type: "CHANNEL_LINKED" } }) as Promise<number>;
    const before = [await linkedActs(was), await linkedActs(still)];
    await BR.onChatContactLinked(evt(was, r5.id));
    await BR.onChatContactLinked(evt(still, r6.id));
    const after = [await linkedActs(was), await linkedActs(still)];
    chk("1.8", "เหตุการณ์ผูกแชทที่ค้างคิวจากก่อนลบ → ไม่เขียนชื่อในแชทลงประวัติของรหัสที่ลบ · สมาชิกปกติยังเขียน ◆", same(before, [0, 0]) && same(after, [0, 1]), "0 / 1", { before, after });
  });

  await section("1a", async () => {
    // ห้องยังชี้รหัสที่ลบแล้ว (การลบไม่ถอดห้อง) แล้วลูกค้าทักเข้ามา
    const [was, still] = [await person(), await person()];
    const talk = async (customerId: string) => {
      const r = await room({ customerId, linkedBy: "PHONE" });
      return (await P.chatConversation.create({ data: { tenantId: T, systemId: CHAT, channel: "WEBCHAT", contactId: r.id, lastMessagePreview: `โทรกลับที่ ${customerId}`, lastMessageAt: new Date() } })).id as string;
    };
    const [v1, v2] = [await talk(was), await talk(still)];
    await PV.eraseMember(ctx, was);
    for (const conversationId of [v1, v2]) await BR.onChatMessageReceived(evtOf("chat.message.received", { conversationId }));
    const leak = await P.memberActivity.count({ where: { tenantId: T, customerId: was, data: { path: ["preview"], string_contains: "โทรกลับ" } } });
    const kept = ((await P.memberActivity.findFirst({ where: { customerId: still, type: "MESSAGE" } })) as Any)?.data?.preview;
    chk("1.12", "ลูกค้าทักเข้าห้องเดิมหลังลบข้อมูล → ไม่มีแถวข้อความ/ตัวอย่างข้อความบนรหัสที่ลบ · สมาชิกปกติยังบันทึก ◆◆", (await acts(was, "MESSAGE")) === 0 && leak === 0 && (await acts(still, "MESSAGE")) === 1 && kept === `โทรกลับที่ ${still}`, "0 / 1", { was: await acts(was, "MESSAGE"), leak, still: await acts(still, "MESSAGE"), kept });
  });

  await section("1b", async () => {
    // ห้องของคนที่กำลังถูกลบ ย้ายไปผูกอีกคนพอดี: การลบถือแถวลูกค้า+แถวช่องทางอยู่ การผูกรอ ไม่ไขว้กัน
    const [x, y] = [await person(), await person()];
    const r = await room();
    await CB.linkContact(ctx, { contactId: r.id, customerId: x, method: "MANUAL" }, owner);
    const z = await duringErase(x, () => run(CB.linkContact(ctx, { contactId: r.id, customerId: y, method: "MANUAL" }, owner)));
    chk("1.9", "ย้ายห้องของคนที่กำลังถูกลบไปผูกอีกคน → สำเร็จทั้งคู่ ช่องทางเป็นของคนใหม่ ◆", z.raced && z.r.ok && (await idsOf(x)) === 0 && (await idsOf(y)) === 1 && (await roomOf(r.id)).customerId === y, "สำเร็จทั้งคู่", { ...z.info, ids: [await idsOf(x), await idsOf(y)] });

    // กลับลำดับ: การผูกได้ก่อน การลบตามมา
    const a = await person();
    const ra = await room();
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "ChatContact" WHERE "id" = ${ra.id} FOR UPDATE`);
    const p = run(CB.linkContact(ctx, { contactId: ra.id, customerId: a, method: "MANUAL" }, owner));
    const w1 = await untilWaiting(h.pid, 1, p);
    const er = run(PV.eraseMember(ctx, a));
    const w2 = await untilWaiting(h.pid, 2, er);
    await h.release();
    const [l, e] = await Promise.all([p, er]);
    chk("1.10", "ผูกได้ก่อน การลบที่รออยู่ตามมา → ไม่ไขว้กัน แถวช่องทางที่เพิ่งผูกถูกลบ", w1 && w2 && l.ok && e.ok && e.val?.erased === true && (await idsOf(a)) === 0, "สะอาด", { w1, w2, l: say(l), e: e.msg ?? e.val, ids: await idsOf(a) });

    // คนที่จะผูกถูกรวมไประหว่างรอ = ตามกติกาเดิมของไฟล์ (ไม่พบ)
    const [k, m] = [await person(), await person()];
    const rm = await room();
    const h2 = await hold((tx) => tx.customer.update({ where: { id: m }, data: { status: "MERGED", mergedIntoId: k } }));
    const p2 = run(CB.linkContact(ctx, { contactId: rm.id, customerId: m, method: "MANUAL" }, owner));
    const w3 = await untilWaiting(h2.pid, 1, p2);
    await h2.release();
    const r2 = await p2;
    chk("1.11", "คนที่จะผูกถูกรวมเข้าคนอื่นระหว่างรอ → \"ไม่พบ\" ไม่ผูกกับรหัสเก่า ◆", w3 && !r2.ok && r2.status === 404 && (await idsOf(m)) === 0, "404", { w3, r: say(r2) });
  });

  // ═══ 2 รหัสเก่าที่ถูกรวมเข้ามา ═══
  /** เติมข้อมูลส่วนบุคคลที่ค้างบนรหัสหนึ่งได้จริง ครบทุกตารางที่การลบล้าง */
  const load = async (id: string) => {
    const phone = ((await rowOf(id)).phone ?? tel()) as string;
    const file = (await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/${id}`, cdnUrl: "", contentType: "image/png", bytes: 1 } })).id as string;
    await P.customer.update({ where: { id }, data: { firstName: "ชื่อจริง", lastName: "นามสกุล", nickname: "เล่น", phone2: "020000000", birthDate: new Date("1990-01-01"), note: "โน้ต", facebook: "fb", lineUserId: "U1", tags: ["ประจำ"], avatarFileId: file } });
    await P.memberFieldValue.create({ data: { tenantId: T, customerId: id, fieldId: allergy, valueText: "กุ้ง" } });
    await P.memberFieldValueHistory.create({ data: { tenantId: T, customerId: id, fieldId: allergy, oldValue: "ปู", newValue: "กุ้ง", changedVia: "STAFF" } });
    await P.memberAddress.create({ data: { tenantId: T, customerId: id, line1: "บ้านลูกค้า" } });
    await P.memberChannelIdentity.create({ data: { tenantId: T, customerId: id, channel: "LINE", externalId: `${TAG}-${id}`, displayName: "ชื่อไลน์", linkedBy: "MANUAL" } });
    if ((await P.memberConsent.count({ where: { customerId: id, channel: "PUSH" } })) === 0) await P.memberConsent.create({ data: { tenantId: T, customerId: id, channel: "PUSH", granted: true, source: "SIGNUP_FORM", grantedAt: new Date() } });
    await P.memberReview.create({ data: { tenantId: T, systemId: SYS, customerId: id, refType: "PosSale", refId: id, rating: 5, body: "ติดต่อฉันได้", status: "NEW" } });
    await P.memberNotification.create({ data: { tenantId: T, systemId: SYS, customerId: id, event: "x", channel: "LINE", status: "SENT", subject: "ถึงคุณ", body: "สวัสดีคุณชื่อจริง" } });
    await P.customerSession.create({ data: { tenantId: T, customerId: id, tokenHash: `${TAG}-${id}`, expiresAt: new Date(Date.now() + 86_400_000) } });
    await P.customerOtp.create({ data: { id: `${TAG}-${id}`, tenantId: T, target: phone, channel: "PHONE", codeHash: "x", expiresAt: new Date(Date.now() + 60_000) } });
    await P.memberPrivacyRequest.create({ data: { tenantId: T, customerId: id, type: "ERASE", status: "PENDING", requestedVia: "LIFF" } });
    return { phone, file };
  };
  /** ทุกอย่างที่ยังระบุตัวคนได้บนรหัส `id` (ว่าง = สะอาด) */
  const dirt = async (id: string, status: string, loaded?: { phone: string; file: string }): Promise<unknown[]> => {
    const bad: unknown[] = [];
    const c = await rowOf(id);
    const left = pii(c);
    if (c.name !== ERASED || c.status !== status || c.marketingConsent || (c.tags ?? []).length > 0 || Object.keys(left).length > 0) bad.push({ name: c.name, status: c.status, flag: c.marketingConsent, tags: c.tags, left });
    const n = {
      values: await P.memberFieldValue.count({ where: { customerId: id } }),
      history: await P.memberFieldValueHistory.count({ where: { customerId: id } }),
      address: await P.memberAddress.count({ where: { customerId: id } }),
      identities: await idsOf(id),
      granted: await P.memberConsent.count({ where: { customerId: id, granted: true } }),
      review: await P.memberReview.count({ where: { customerId: id, body: { not: null } } }),
      notif: await P.memberNotification.count({ where: { customerId: id, OR: [{ body: { not: "" } }, { subject: { not: null } }] } }),
      session: await P.customerSession.count({ where: { customerId: id, revokedAt: null } }),
      otp: loaded ? await P.customerOtp.count({ where: { tenantId: T, target: loaded.phone } }) : 0,
      file: loaded ? await P.fileAsset.count({ where: { id: loaded.file } }) : 0,
      request: await P.memberPrivacyRequest.count({ where: { customerId: id, status: { in: ["PENDING", "APPROVED"] } } }),
    };
    if (Object.values(n).some((v) => v > 0)) bad.push(n);
    return bad;
  };
  const erasedEvents = (id: string) => P.outboxEvent.count({ where: { tenantId: T, type: "member.erased", payload: { path: ["customerId"], equals: id } } }) as Promise<number>;

  await section("2", async () => {
    const [k, x, y] = [await person(), await person(), await person()];
    const parties: string[] = [];
    for (const id of [k, x, y]) { const r = await rowOf(id); const pid = await mkParty(r.name, r.phone); parties.push(pid); await P.customer.update({ where: { id }, data: { partyId: pid } }); }
    const m1 = await merge(x, y); // y → x → k (สองทอด)
    const m2 = await merge(k, x);
    const before = await rowOf(x);
    chk("2.0", "[ตัวตั้ง] รวมแล้วรหัสเก่ายังมีชื่อ เบอร์ อีเมลค้างอยู่จริง", m1.ok && m2.ok && before.status === "MERGED" && before.name !== ERASED && !!before.phone && !!before.email, "ค้าง", { m1: m1.msg, m2: m2.msg, before: [before.status, before.name, before.phone] });
    const loaded = new Map([[k, await load(k)], [x, await load(x)], [y, await load(y)]]);
    const e = await run(PV.eraseMember(ctx, k));
    const bad = { k: await dirt(k, "CLOSED", loaded.get(k)), x: await dirt(x, "MERGED", loaded.get(x)), y: await dirt(y, "MERGED", loaded.get(y)) };
    chk("2.1", "ลบคนที่เก็บไว้ → รหัสเก่าทุกทอดไม่เหลือข้อมูลส่วนบุคคลในทุกตารางที่การลบล้าง คำขอลบที่ค้างปิดหมด ◆", e.ok && e.val?.erased === true && Object.values(bad).every((b) => b.length === 0), "สะอาดทั้งสาม", { e: e.msg ?? e.val, bad });
    const [kx, xx, yx] = [await rowOf(k), await rowOf(x), await rowOf(y)];
    chk("2.2", "สายการรวมยังเดินได้ครบ (y → x → k) และรหัสเก่าคงสถานะ MERGED", yx.mergedIntoId === x && xx.mergedIntoId === k && kx.mergedIntoId === null && xx.status === "MERGED" && yx.status === "MERGED", "y→x→k", [yx.mergedIntoId === x, xx.mergedIntoId === k, kx.status]);
    const ps = (await P.party.findMany({ where: { id: { in: parties } } })) as Any[];
    chk("2.3", "ตัวตนกลาง (Party) ของทั้งสามรหัสที่ไม่มีใครใช้ → ชื่อ เบอร์ อีเมลถูกล้าง ◆", ps.length === 3 && ps.every((p) => p.name === ERASED && p.phone === null && p.email === null), "ล้างครบ", ps.map((p) => [p.name, p.phone, p.email]));
    chk("2.4", "เหตุการณ์ member.erased ออกรหัสละหนึ่งครั้ง (ผู้ติดต่อ CRM และชื่อบนบิลผูกกับรหัสเก่า) ◆", (await erasedEvents(k)) === 1 && (await erasedEvents(x)) === 1 && (await erasedEvents(y)) === 1, "1/1/1", [await erasedEvents(k), await erasedEvents(x), await erasedEvents(y)]);
    const aud = (await P.auditLog.findMany({ where: { tenantId: T, action: "member.erase", targetId: { in: [k, x, y] } } })) as Any[];
    chk("2.5", "สมุดตรวจมีหนึ่งแถวต่อรหัส บอกว่าลบตามใคร ◆", aud.length === 3 && same([...(aud.find((a) => a.targetId === k)?.after?.mergedCodes ?? [])].sort(), [x, y].sort()) && aud.find((a) => a.targetId === x)?.after?.withCustomerId === k, "3 แถว", aud.map((a) => a.after), "MAJOR");

    const again = await run(PV.eraseMember(ctx, k));
    const old = await run(PV.eraseMember(ctx, x));
    chk("2.6", "สั่งลบซ้ำทั้งคนที่เก็บไว้และรหัสเก่า → เงียบ ไม่มีเหตุการณ์ซ้ำ รหัสเก่ายังเป็น MERGED ◆", again.ok && again.val?.erased === false && old.ok && old.val?.erased === false && (await erasedEvents(x)) === 1 && (await rowOf(x)).status === "MERGED", "erased: false", { again: again.msg ?? again.val, old: old.msg ?? old.val, st: (await rowOf(x)).status });

    const f = tel();
    const form = [await run(SV.updateCustomer({ tenantId: T }, owner, x, { name: "กลับมา", phone: f })), await run(PR.updateMember(ctx, owner, x, { fields: { firstName: "กลับมา" } })), await run(SV.updateCustomer({ tenantId: T }, owner, x, { name: "กลับมา", marketingConsent: true }))];
    const give = await run(PV.setConsent(ctx, owner, x, { channel: "LINE", granted: true, source: "STAFF" }));
    chk("2.7", "ฟอร์มที่เปิดรหัสเก่าค้างไว้กดบันทึก / ให้ความยินยอมที่รหัสเก่า → 409 ไม่มีอะไรกลับมา ไม่มีตัวตนกลางใหม่ ◆", form.every(thai409) && thai409(give) && (await dirt(x, "MERGED")).length === 0 && (await P.party.count({ where: { tenantId: T, phone: f } })) === 0, "409 ทุกทาง", { form: form.map(say), give: say(give), bad: await dirt(x, "MERGED") });
    const take = await run(PV.setConsent(ctx, owner, y, { channel: "LINE", granted: false, source: "STAFF" }));
    chk("2.8", "ถอนความยินยอมผ่านรหัสเก่าหลังลบ → ยังผ่าน (ลงที่ปลายสาย)", take.ok && take.val?.granted === false, "ผ่าน", say(take));
    const tie = [await run(SV.setCustomerPartyId(T, SYS, k, parties[0], "system")), await run(SV.setCustomerPartyId(T, SYS, x, parties[0], "system"))];
    chk("2.9", "ผูกตัวตนกลางจากโมดูลบัญชีเข้ารหัสที่ลบแล้ว → ไม่ผูก ◆", tie.every((r) => r.ok && r.val === false) && (await rowOf(x)).partyId === null, "false โดยไม่มี error", tie.map((r) => [r.ok, r.val, r.msg]), "MAJOR");
  });

  await section("2b", async () => {
    // ทิศกลับ: ลบรหัสเก่าอย่างเดียว
    const [k, x] = [await person(), await person()];
    await merge(k, x);
    await load(k);
    const lx = await load(x);
    const pid = await mkParty("ใช้ร่วม", (await rowOf(k)).phone);
    await P.customer.updateMany({ where: { id: { in: [k, x] } }, data: { partyId: pid } });
    const snap = async () => json([await rowOf(k), await P.party.findUnique({ where: { id: pid } }), await P.memberFieldValue.findMany({ where: { customerId: k } }), await P.memberAddress.findMany({ where: { customerId: k } }), await P.memberChannelIdentity.findMany({ where: { customerId: k } }), await P.memberConsent.findMany({ where: { customerId: k }, orderBy: { channel: "asc" } }), await P.memberReview.findMany({ where: { customerId: k } }), await P.memberNotification.findMany({ where: { customerId: k } }), await P.customerSession.findMany({ where: { customerId: k } }), await P.memberPrivacyRequest.findMany({ where: { customerId: k } })]);
    const was = await snap();
    const e = await run(PV.eraseMember(ctx, x));
    chk("2.10", "ลบที่รหัสเก่าที่ถูกรวมแล้ว → รหัสเก่าสะอาด · ข้อมูลของคนที่เก็บไว้ (รวมตัวตนกลางที่ใช้ร่วม) ไม่เปลี่ยนแม้ตัวเดียว", e.ok && e.val?.erased === true && (await snap()) === was && (await dirt(x, "CLOSED", lx)).length === 0 && (await rowOf(x)).mergedIntoId === k, "ไม่แตะ k", { e: e.msg ?? e.val, same: (await snap()) === was, bad: await dirt(x, "CLOSED", lx) });

    const e2 = await run(PV.eraseMember(ctx, k));
    chk("2.11", "แล้วลบคนที่เก็บไว้ตามมา → สำเร็จ รหัสเก่าที่ลบไปก่อนไม่มีเหตุการณ์ซ้ำ ตัวตนกลางที่ใช้ร่วมถูกล้าง", e2.ok && e2.val?.erased === true && (await erasedEvents(x)) === 1 && (await P.party.findUnique({ where: { id: pid } })).name === ERASED, "1", { e2: e2.msg ?? e2.val, n: await erasedEvents(x) });

    // ตัวตนกลางใช้ร่วม และมีผู้ถืออื่นตอนลบ: รหัสเก่าที่ล้างแล้วต้องไม่กันการล้างรอบหลัง
    const [k2, x2] = [await person(), await person()];
    await merge(k2, x2);
    const p2 = await mkParty("ใช้ร่วม 2", (await rowOf(k2)).phone);
    await P.customer.updateMany({ where: { id: { in: [k2, x2] } }, data: { partyId: p2 } });
    await PV.eraseMember(ctx, k2);
    const holders = await PT.countPartyHolders(T, p2, { customerIds: [] }, prisma);
    const row = await P.party.findUnique({ where: { id: p2 } });
    await P.customer.update({ where: { id: x2 }, data: { partyId: p2 } });
    const ifKept = await PT.countPartyHolders(T, p2, { customerIds: [] }, prisma);
    await P.customer.update({ where: { id: x2 }, data: { partyId: null } });
    console.log(`     (2.12 ถ้าไม่ถอด partyId จากรหัสเก่าที่ล้างแล้ว ตัวนับผู้ถือจะได้: ${ifKept})`);
    chk("2.12", "คนที่เก็บไว้กับรหัสเก่าใช้ตัวตนกลางเดียวกัน → ถูกล้าง และไม่เหลือใครถูกนับเป็นผู้ถือ ◆", row.name === ERASED && row.phone === null && holders === 0, "0", { row: [row.name, row.phone], holders });

    const alone = await person();
    await PV.eraseMember(ctx, alone);
    const after = ((await P.auditLog.findFirst({ where: { tenantId: T, action: "member.erase", targetId: alone } })) as Any)?.after;
    chk("2.13", "ลบคนที่ไม่มีรหัสเก่า = เหมือนเดิม (หนึ่งเหตุการณ์ · สมุดตรวจไม่มีช่องเพิ่ม · ไม่ถอด partyId)", (await erasedEvents(alone)) === 1 && same(Object.keys(after ?? {}).sort(), ["filesRemoved", "partyAnonymized", "requestId", "step"]) && (await dirt(alone, "CLOSED")).length === 0, "เหมือนเดิม", { after });
  });

  await section("2c", async () => {
    // ข้อมูลเก่าผิดรูป: สายวนกันเอง · รหัสที่เคยถูกรวมแล้วเปิดกลับมาใช้
    const [a, b] = [await person(), await person()];
    await P.customer.update({ where: { id: a }, data: { mergedIntoId: b } });
    await P.customer.update({ where: { id: b }, data: { mergedIntoId: a, status: "MERGED" } });
    const loop = await run(PV.eraseMember(ctx, a));
    chk("2.14", "สายการรวมวนกัน → จบ ไม่วนไม่รู้จบ ล้างทั้งสองรหัส ◆", loop.ok && loop.val?.erased === true && (await dirt(a, "CLOSED")).length === 0 && (await dirt(b, "MERGED")).length === 0, "ล้างสอง", { loop: loop.msg ?? loop.val, b: await dirt(b, "MERGED") });

    const [k, r, sub] = [await person(), await person(), await person()];
    await P.customer.update({ where: { id: r }, data: { mergedIntoId: k } }); // ACTIVE แต่ชี้ไป k
    await P.customer.update({ where: { id: sub }, data: { mergedIntoId: r, status: "MERGED" } });
    const was = [await rowOf(r), await rowOf(sub)];
    const e = await run(PV.eraseMember(ctx, k));
    const aud = ((await P.auditLog.findFirst({ where: { tenantId: T, action: "member.erase", targetId: k } })) as Any)?.after;
    chk("2.15", "รหัสที่เคยถูกรวมแต่เปิดกลับมาใช้อยู่ (และรหัสใต้เขา) → ไม่ถูกล้าง และสมุดตรวจบอกว่าข้ามใคร", e.ok && same(was, [await rowOf(r), await rowOf(sub)]) && same(aud?.reopenedNotErased, [r]), "ไม่แตะ", { e: e.msg ?? e.val, aud });
  });

  await section("2d", async () => {
    // ฟอร์มของรหัสเก่ารออยู่ แล้วการลบเสร็จก่อน
    const [k, x] = [await person(), await person()];
    await merge(k, x);
    const f = tel();
    const z = await duringErase(k, () => run(SV.updateCustomer({ tenantId: T }, owner, x, { name: `กรอก ${f}`, phone: f })));
    chk("2.16", "ฟอร์มแก้รหัสเก่ารออยู่ระหว่างลบคนที่เก็บไว้ → 409 ไม่เขียนกลับ ไม่มีตัวตนกลางใหม่ ◆", z.raced && thai409(z.r) && (await dirt(x, "MERGED")).length === 0 && (await P.party.count({ where: { tenantId: T, phone: f } })) === 0, "409", { ...z.info, bad: await dirt(x, "MERGED") });

    // การรวมได้คิวก่อน การลบที่เริ่มตอนยังไม่เห็นรหัสเก่ารออยู่
    const [k2, x2] = [await person(), await person()];
    const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k2} FOR UPDATE`);
    const mg = merge(k2, x2);
    const w1 = await untilWaiting(h.pid, 1, mg);
    const er = run(PV.eraseMember(ctx, k2));
    const w2 = await untilWaiting(h.pid, 2, er);
    await h.release();
    const [g, e] = await Promise.all([mg, er]);
    chk("2.17", "มีคนถูกรวมเข้ามาระหว่างที่การลบรอคิว → รหัสที่เพิ่งรวมถูกล้างด้วย ◆", w1 && w2 && g.ok && e.ok && e.val?.erased === true && (await dirt(k2, "CLOSED")).length === 0 && (await dirt(x2, "MERGED")).length === 0, "ล้างสอง", { w1, w2, g: g.msg, e: e.msg ?? e.val, x2: await dirt(x2, "MERGED") });

    // คืนเงินบิลที่จ่ายก่อนถูกรวม: ลงแถวประวัติที่ปลายสายแล้วหักยอดที่รหัสเก่า (ลำดับของ `member-bridges.ts recordSpendOnce`) ชนกับการลบ
    const [k3, x3] = [await person(), await person()];
    await merge(k3, x3);
    await P.customer.update({ where: { id: x3 }, data: { totalSpentSatang: 20_000 } });
    let go!: () => void;
    const gate = new Promise<void>((res) => { go = res; });
    let pidOf!: (n: number) => void;
    const pidAt = new Promise<number>((res) => { pidOf = res; });
    const cancel = run(P.$transaction(async (tx: Any) => {
      const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
      await MB.recordOnce(ctx, { customerId: k3, unitId: UA, module: "pos", type: "VOID", refType: "PosSale", refId: `efu-${rand}`, summary: "ยกเลิกบิล" }, tx);
      pidOf(Number(pid));
      await gate;
      await MB.recordSpend(T, x3, -12_300, tx);
    }, { timeout: 30_000, maxWait: 15_000 }));
    const pid = await pidAt;
    const er3 = meteredErase(k3);
    const w3 = await untilWaiting(pid, 1, er3.p);
    go();
    const [b3, e3] = await Promise.all([cancel, er3.p]);
    chk("2.18", "ยกเลิกบิลที่จ่ายก่อนถูกรวม ลงครึ่งทางชนกับการลบ → การลบติดรอจริง สำเร็จทั้งคู่ในรอบเดียว ยอดของรหัสเก่าหักครบ", w3 && er3.runs() === 1 && b3.ok && e3.ok && e3.val?.erased === true && (await rowOf(x3)).totalSpentSatang === 7_700, "ติดรอ · ลบรอบเดียว · สำเร็จทั้งคู่", { w3, runs: er3.runs(), b3: b3.msg, e3: e3.msg ?? e3.val, spent: (await rowOf(x3)).totalSpentSatang });
  });

  await section("2e", async () => {
    // บิลจริงผ่านสะพานจริง ชนกับการลบ: จ่ายตอนเป็น x → x ถูกรวมเข้า k → ยกเลิก/คืนเงิน ระหว่างที่การลบ k ค้างรอแถวของ k
    // ผู้ถือล็อกใช้ KEY SHARE: กันการลบ (FOR UPDATE) แต่ไม่กันบิลลงแถวประวัติ ⇒ ลำดับถูก = บิลจบได้เลยขณะที่การลบยังรอ · ลำดับกลับ = การลบถือ x ไว้ บิลติด แล้วไขว้กัน
    const TOTAL = 50_000;
    const setup = async () => {
      const [k, x] = [await person(), await person()];
      const sale = await bill(x, TOTAL);
      await BR.onPosSalePaid(T, sale);
      await P.customer.update({ where: { id: x }, data: { totalSpentSatang: { increment: 7_700 } } });
      const m = await merge(k, x);
      const spent = async () => [(await rowOf(k)).totalSpentSatang, (await rowOf(x)).totalSpentSatang];
      return { k, x, sale, spent, ready: m.ok && same(await spent(), [0, TOTAL + 7_700]) };
    };
    const voided = async (sale: string) => { await P.posSale.update({ where: { id: sale }, data: { status: "VOIDED" } }); return () => BR.onPosSaleVoided(T, sale); };
    const refunded = async (sale: string) => {
      const doc = await bill((await P.posSale.findUnique({ where: { id: sale } })).memberId, TOTAL, { docType: "REFUND", refSaleId: sale });
      await P.posSale.update({ where: { id: sale }, data: { status: "REFUNDED", refundedSatang: TOTAL } });
      return () => BR.onPosSaleRefunded(T, doc, true);
    };
    for (const [id, label, type, prep] of [["2.19", "ยกเลิกบิล", "VOID", voided], ["2.20", "คืนเงินทั้งบิล", "REFUND", refunded]] as const) {
      const { k, x, sale, spent, ready } = await setup();
      const go = await prep(sale);
      const h = await hold((tx) => tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${k} FOR KEY SHARE`);
      const er = meteredErase(k);
      const waits = await untilWaiting(h.pid, 1, er.p);
      const b = run(go());
      const stuck = await untilWaiting(h.pid, 2, b); // บิลติดรอการลบ
      await h.release();
      const [br, e] = await Promise.all([b, er.p]);
      const now = await spent();
      chk(id, `${label}ผ่านสะพานจริงระหว่างที่การลบรออยู่ → บิลไม่ติดการลบ ยอดที่เคยบวกถูกหักครบ การลบสำเร็จในรอบเดียว`, ready && waits && !stuck && br.ok && e.ok && e.val?.erased === true && er.runs() === 1 && same(now, [0, 7_700]) && (await acts(k, type)) === 1, "หักครบ · ลบรอบเดียว", { ready, waits, stuck, runs: er.runs(), b: br.msg, e: e.msg ?? e.val, now, rows: await acts(k, type) });
    }
    const { k, sale, spent, ready } = await setup();
    const go = await voided(sale);
    const z = await duringErase(k, () => run(go()));
    chk("2.21", "ยกเลิกบิลรออยู่ระหว่างที่การลบทำงาน → สำเร็จทั้งคู่ ยอดถูกหักครบหลังลบ", ready && z.raced && z.r.ok && same(await spent(), [0, 7_700]) && (await acts(k, "VOID")) === 1, "หักครบ", { ...z.info, ready, now: await spent() });
  });

  await section("2f", async () => {
    const picture = async () => (await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/pic-${++seq}`, cdnUrl: "", contentType: "image/png", bytes: 1 } })).id as string;
    const files = (id: string) => P.fileAsset.count({ where: { id } }) as Promise<number>;
    // การรวมคัดลอกรูปของ x ให้ k ที่ยังไม่มีรูป ⇒ สองรหัสชี้ไฟล์เดียวกัน
    const pic = await picture();
    const [k, x] = [await person(), await person({ avatarFileId: pic })];
    const m = await merge(k, x);
    const shared = (await rowOf(k)).avatarFileId === pic && (await rowOf(x)).avatarFileId === pic;
    const e = await run(PV.eraseMember(ctx, x));
    chk("2.22", "ลบที่รหัสเก่าซึ่งใช้รูปโปรไฟล์ร่วมกับคนที่เก็บไว้ → ไฟล์และรูปของคนที่เก็บไว้ยังอยู่ รหัสเก่าไม่เหลือรูป ◆◆", m.ok && shared && e.ok && e.val?.erased === true && (await files(pic)) === 1 && (await rowOf(k)).avatarFileId === pic && (await rowOf(x)).avatarFileId === null, "ไฟล์อยู่", { m: m.msg, shared, e: e.msg ?? e.val, files: await files(pic) });
    const last = await run(PV.eraseMember(ctx, k));
    chk("2.23", "แล้วลบคนที่เก็บไว้ (ไม่มีใครใช้ไฟล์แล้ว) → ไฟล์ถูกลบ", last.ok && last.val?.erased === true && (await files(pic)) === 0, "0", { last: last.msg ?? last.val, files: await files(pic) });

    const pic2 = await picture();
    const [k2, r2] = [await person({ avatarFileId: pic2 }), await person({ avatarFileId: pic2 })];
    await P.customer.update({ where: { id: r2 }, data: { mergedIntoId: k2 } }); // เคยถูกรวมแต่เปิดกลับมาใช้
    const e2 = await run(PV.eraseMember(ctx, k2));
    chk("2.24", "ลบคนที่เก็บไว้ ขณะที่รหัสที่เปิดกลับมาใช้ชี้ไฟล์เดียวกัน → ไฟล์ของรหัสที่ไม่ถูกล้างยังอยู่ ◆◆", e2.ok && e2.val?.erased === true && (await files(pic2)) === 1 && (await rowOf(r2)).avatarFileId === pic2 && (await rowOf(k2)).avatarFileId === null, "ไฟล์อยู่", { e2: e2.msg ?? e2.val, files: await files(pic2) });
  });

  await section("2i", async () => {
    // ไฟล์ในรีวิวของคนที่ถูกลบ ซึ่งรีวิวของคนอื่นก็อ้างอยู่
    const [gone, other] = [await person(), await person()];
    const mk = async () => (await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/rv-${++seq}`, cdnUrl: "", contentType: "image/png", bytes: 1 } })).id as string;
    const [both, mine] = [await mk(), await mk()];
    for (const [customerId, photoFileIds] of [[gone, [both, mine]], [other, [both]]] as const) await P.memberReview.create({ data: { tenantId: T, systemId: SYS, customerId, refType: "PosSale", refId: `rv-${customerId}`, rating: 5, status: "NEW", photoFileIds } });
    const e = await run(PV.eraseMember(ctx, gone));
    const left = [await P.fileAsset.count({ where: { id: both } }), await P.fileAsset.count({ where: { id: mine } })];
    chk("2.27", "รูปในรีวิวที่รีวิวของคนอื่นใช้อยู่ด้วย → ไม่ถูกลบ · รูปของคนที่ลบคนเดียว → ลบ ◆◆◆", e.ok && e.val?.erased === true && same(left, [1, 0]), "1 / 0", { e: e.msg ?? e.val, left }, "MAJOR");
  });

  await section("2j", async () => {
    const secret = { via: "join", lineUserIdUnverified: `U${rand}first` };
    const [a, gone] = [await person({ sourceDetail: secret }), await person({ sourceDetail: secret })];
    const first = await run(SO.recordFirstPurchase(ctx, a, "sale-a"));
    const second = await run(SO.recordFirstPurchase(ctx, a, "sale-b"));
    chk("2.28", "ซื้อครั้งแรกของสมาชิกปกติ → เพิ่มธงโดยรายละเอียดที่มาเดิมอยู่ครบ · บิลถัดไปไม่นับซ้ำ", first.val?.counted === true && second.val?.counted === false && second.val?.saleId === "sale-a" && same(Object.entries((await rowOf(a)).sourceDetail).sort(), Object.entries({ ...secret, firstPurchaseSaleId: "sale-a" }).sort()), "นับครั้งเดียว", { first: first.msg ?? first.val, second: second.msg ?? second.val, now: (await rowOf(a)).sourceDetail });
    const z = await duringErase(gone, () => run(SO.recordFirstPurchase(ctx, gone, "sale-c")));
    const now = (await rowOf(gone)).sourceDetail;
    chk("2.29", "นับซื้อครั้งแรกรออยู่ระหว่างลบข้อมูล → ไอดีไลน์ในรายละเอียดที่มาไม่ถูกเขียนกลับ ◆◆◆", z.raced && z.r.ok && !json(now)?.includes(secret.lineUserIdUnverified), "ไม่มีไอดีไลน์", { ...z.info, now });
  });

  const CRM = (await createSystem(T, "CRM", `ลูกค้า ${rand}`)).id as string;
  const lead = async (data: Any) => (await P.crmContact.create({ data: { tenantId: T, systemId: CRM, name: `ผู้ติดต่อ ${++seq}`, ...data } })).id as string;

  await section("2g", async () => {
    // รหัสที่ลบแล้วยังถือ partyId (CRM ใช้ตัวตนกลางเดียวกันตอนลบ) แล้วถูกรวมเข้าคนอื่น
    const [k, gone, plain] = [await person(), await person(), await person()];
    const [p1, p2] = [await mkParty("ใช้ร่วมกับ CRM", tel()), await mkParty("ปกติ", tel())];
    await P.customer.update({ where: { id: gone }, data: { partyId: p1 } });
    await P.customer.update({ where: { id: plain }, data: { partyId: p2 } });
    const contact = await lead({ partyId: p1 });
    await PV.eraseMember(ctx, gone);
    const held = (await rowOf(gone)).partyId === p1 && (await P.party.findUnique({ where: { id: p1 } })).name !== ERASED;
    const m = [await merge(k, gone), await merge(k, plain)];
    const left = await PT.countPartyHolders(T, p1, { crmContactIds: [contact] }, prisma);
    chk("2.25", "รวมรหัสที่ลบข้อมูลแล้วเข้าคนอื่น → ถอดตัวตนกลางออกจากรหัสนั้น พอ CRM ลบตามมาไม่เหลือผู้ถือ · รหัสปกติที่ถูกรวมยังถือของตัวเอง ◆◆", held && m.every((r) => r.ok) && (await rowOf(gone)).partyId === null && (await rowOf(gone)).status === "MERGED" && left === 0 && (await rowOf(plain)).partyId === p2, "null / 0", { held, m: m.map((r) => r.msg), gone: (await rowOf(gone)).partyId, left });
  });

  await section("2h", async () => {
    const [k, x] = [await person(), await person()];
    await merge(k, x);
    const secret = `U${rand}lineid`;
    await P.customer.update({ where: { id: k }, data: { sourceDetail: { via: "join", lineUserIdUnverified: secret, idempotencyKey: "t-1", firstPurchaseSaleId: "sale-1" } } });
    await P.customer.update({ where: { id: x }, data: { sourceDetail: { via: "join", lineUserIdUnverified: secret, staffUserId: owner.userId } } });
    const e = await run(PV.eraseMember(ctx, k));
    const [dk, dx] = [(await rowOf(k)).sourceDetail, (await rowOf(x)).sourceDetail];
    chk("2.26", "รายละเอียดที่มา (sourceDetail · มีไอดีไลน์ที่ยังไม่ยืนยัน) ถูกล้างทั้งคนที่เก็บไว้และรหัสเก่า เหลือเฉพาะธงเลขบิลแรก (กันนับซื้อครั้งแรกซ้ำ) ◆◆", e.ok && e.val?.erased === true && same(dk, { firstPurchaseSaleId: "sale-1" }) && dx === null, "ธงบิลแรก / null", { e: e.msg ?? e.val, dk, dx });
  });

  // ═══ 3 findOrCreate เติมตัวตนกลางให้สมาชิกเก่า ═══
  await section("3", async () => {
    const a = await person();
    const phone = (await rowOf(a)).phone as string;
    const ok = await run(SV.findOrCreate({ tenantId: T, memberSystemId: SYS, phone, name: "ลูกค้าเดิม", source: "AUTO" }));
    chk("3.1", "สมาชิกเก่าที่ไม่มีตัวตนกลาง → เติมให้เหมือนเดิม คืนคนเดิมพร้อม partyId", ok.ok && ok.val?.id === a && !!ok.val?.partyId && (await rowOf(a)).partyId === ok.val.partyId, "เติม", [ok.msg, ok.val?.id === a, ok.val?.partyId]);

    const b = await person();
    const phoneB = (await rowOf(b)).phone as string;
    const x = await duringErase(b, () => run(SV.findOrCreate({ tenantId: T, memberSystemId: SYS, phone: phoneB, name: "ชื่อจากบิล", source: "AUTO" })));
    const gone = await rowOf(b);
    chk("3.2", "ลบข้อมูลเสร็จระหว่างเติม → รหัสที่ลบไม่ถูกผูกตัวตนกลางที่มีชื่อ/เบอร์ · ผู้เรียกได้สมาชิกใหม่ที่ถือตัวตนกลางนั้น ◆", x.raced && x.r.ok && gone.partyId === null && gone.name === ERASED && x.r.val?.id !== b && x.r.val?.phone === phoneB && !!x.r.val?.partyId && (await P.party.count({ where: { tenantId: T, phone: phoneB } })) === 1, "ไม่ผูก", { ...x.info, gone: [gone.name, gone.partyId], got: [x.r.val?.id === b, x.r.val?.phone] });
  });

  // ═══ 4 แท็กกลับบนรหัสที่ลบแล้ว ═══
  await section("4", async () => {
    const [a, gone, noName] = [await person(), await person(), await person({ name: null })];
    await PV.eraseMember(ctx, gone);
    const r = await run(LS.bulkSetTags(ctx, owner, [a, gone, noName], { add: ["วีไอพี"] }));
    const tags = async (id: string) => (await rowOf(id)).tags as string[];
    chk("4.1", "ใส่แท็กหลายคนที่มีรหัสลบแล้วปนอยู่ → รหัสนั้นถูกข้ามและไม่มีแท็ก คนอื่น (รวมคนไม่มีชื่อ) ได้แท็ก ◆", r.ok && r.val?.updated === 2 && r.val?.skipped === 1 && same(await tags(a), ["วีไอพี"]) && same(await tags(noName), ["วีไอพี"]) && (await tags(gone)).length === 0, "2/1", { r: r.msg ?? r.val, tags: [await tags(a), await tags(gone), await tags(noName)] });

    const b = await person();
    const x = await duringErase(b, () => run(LS.bulkSetTags(ctx, owner, [b], { add: ["วีไอพี"] })));
    chk("4.2", "ใส่แท็กหลายคน: ลบข้อมูลเสร็จระหว่างรอ → แท็กไม่กลับมา นับเป็นข้าม ◆", x.raced && x.r.ok && x.r.val?.skipped === 1 && (await tags(b)).length === 0, "ข้าม", { ...x.info, val: x.r.val, tags: await tags(b) });

    await JN.createJourney(ctx, owner, { name: `แท็กต้อนรับ ${rand}`, trigger: { event: "member.created" }, conditions: { groups: [] }, actions: [{ type: "ADD_TAG", params: { tag: "ใหม่" } }], holdoutPct: 0, enabled: true });
    const fire = (id: string) => run(JN.runForEvent({ tenantId: T, type: "member.created", payload: { customerId: id }, idempotencyKey: `${TAG}-${id}` }, { deps: {} }));
    const c = await person();
    const f = await fire(c);
    chk("4.3", "journey ใส่แท็กให้สมาชิกปกติยังทำงาน", f.ok && f.val?.runs === 1 && same(await tags(c), ["ใหม่"]), "แท็ก", { f: f.msg ?? f.val, tags: await tags(c) });
    const d = await person();
    const y = await duringErase(d, () => fire(d));
    chk("4.4", "journey ใส่แท็ก: ลบข้อมูลเสร็จระหว่างรอ → แท็กไม่กลับมา ◆", y.raced && y.r.ok && (await tags(d)).length === 0, "ไม่มีแท็ก", { ...y.info, tags: await tags(d) });
    const g = await fire(gone);
    chk("4.5", "journey ของรหัสที่ลบไปก่อนแล้ว (เหตุการณ์ค้างคิว) → ไม่มีแท็ก ไม่ล้ม ◆", g.ok && (await tags(gone)).length === 0, "ไม่มีแท็ก", { g: g.msg ?? g.val, tags: await tags(gone) });
  });

  // ═══ 5 ทางที่เขียนข้อความกลับลงรหัสที่ลบแล้ว ═══
  await section("5", async () => {
    const refused = (r: Out) => !r.ok && (r.err as Any)?.name === "MemberInputError" && /[ก-๙]/.test(r.msg ?? "");
    const reviewOf = (refId: string) => P.memberReview.findUnique({ where: { tenantId_refType_refId: { tenantId: T, refType: "PosSale", refId } } }) as Promise<Any>;
    const ask = async (customerId: string) => { const refId = await bill(customerId, 10_000); return { refId, token: (await RV.requestReview(ctx, { customerId, refType: "PosSale", refId })).token as string }; };
    const send = (token: string) => run(RV.submitReview({ token, rating: 5, body: "โทรหาฉันที่ 0812345678" }));

    const live = await person();
    const a = await ask(live);
    const good = await send(a.token);
    chk("5.1", "สมาชิกปกติส่งรีวิวจากลิงก์ได้เหมือนเดิม", good.ok && (await reviewOf(a.refId)).status === "NEW" && (await acts(live, "REVIEW_RECEIVED")) === 1, "NEW", say(good));

    const [k, x] = [await person(), await person()];
    await merge(k, x);
    const b = await ask(k);
    const oldRef = await bill(x, 10_000);
    const oldToken = `${TAG}-old-token-${seq}`;
    await P.memberReview.create({ data: { tenantId: T, systemId: SYS, customerId: x, refType: "PosSale", refId: oldRef, status: "REQUESTED", requestSentAt: new Date(), requestTokenHash: createHash("sha256").update(oldToken).digest("hex") } });
    const open = [await RV.reviewTokenTenant(TAG, b.token), await RV.reviewTokenTenant(TAG, oldToken)];
    await PV.eraseMember(ctx, k);
    const hashes = [(await reviewOf(b.refId)).requestTokenHash, (await reviewOf(oldRef)).requestTokenHash];
    chk("5.2", "ลบข้อมูล → ลิงก์รีวิวที่ค้างของทุกรหัสที่ถูกล้างใช้ไม่ได้ (รวมหน้าแนบรูป) ◆◆", open.every((o) => o?.tenantId === T) && hashes.every((h) => h === null) && (await RV.reviewTokenTenant(TAG, b.token)) === null && (await RV.reviewTokenTenant(TAG, oldToken)) === null, "null ทั้งหมด", { open, hashes: hashes.map((h) => h !== null) });
    const late = [await send(b.token), await send(oldToken)];
    const body = [(await reviewOf(b.refId)).body, (await reviewOf(oldRef)).body];
    chk("5.3", "ลูกค้ากดลิงก์รีวิวเดิมหลังลบ → ปฏิเสธภาษาไทย ไม่มีข้อความในรีวิวและประวัติ ◆◆", late.every(refused) && body.every((v) => v === null) && (await acts(k, "REVIEW_RECEIVED")) === 0 && (await acts(x, "REVIEW_RECEIVED")) === 0, "ปฏิเสธ", { late: late.map(say), body });

    // ลิงก์ที่ออกคาบเกี่ยวกับการลบ (โทเคนถูกเขียนหลังลบ) และหน้าใบเสร็จออนไลน์ที่ไม่ต้องมีโทเคน
    await P.memberReview.update({ where: { tenantId_refType_refId: { tenantId: T, refType: "PosSale", refId: b.refId } }, data: { requestTokenHash: createHash("sha256").update(b.token).digest("hex") } });
    const again = await send(b.token);
    const fresh = await bill(k, 10_000);
    const receipt = await run(RV.submitReviewForRef(ctx, { customerId: k, refType: "PosSale", refId: fresh, rating: 5, body: "โทรหาฉันที่ 0812345678" }));
    chk("5.4", "โทเคนที่ยังเปิดอยู่ของรหัสที่ลบแล้ว / รีวิวจากหน้าใบเสร็จของเขา → ปฏิเสธ ไม่เขียนอะไร ◆◆", refused(again) && (await reviewOf(b.refId)).body === null && !receipt.ok && receipt.status === 404 && (await reviewOf(fresh)) === null && (await acts(k, "REVIEW_RECEIVED")) === 0, "ปฏิเสธ", { again: say(again), receipt: say(receipt), row: (await reviewOf(fresh))?.status });
  });

  await section("5b", async () => {
    const KB = (await createSystem(T, "KANBAN", `งาน ${rand}`)).id as string;
    const [gone, live] = [await person(), await person()];
    const pid = await mkParty("ใช้ร่วมกับการ์ด", tel());
    await P.customer.updateMany({ where: { id: { in: [gone, live] } }, data: { partyId: pid } });
    const board = (await P.kanbanBoard.create({ data: { tenantId: T, systemId: KB, name: "บอร์ด" } })).id as string;
    const column = (await P.kanbanColumn.create({ data: { tenantId: T, systemId: KB, boardId: board, name: "เสร็จ" } })).id as string;
    const card = (await P.kanbanCard.create({ data: { tenantId: T, systemId: KB, boardId: board, columnId: column, title: "ส่งของให้คุณสมชาย", completedAt: new Date() } })).id as string;
    await P.kanbanCardLink.create({ data: { tenantId: T, systemId: KB, cardId: card, linkType: "PARTY", linkId: pid } });
    await PV.eraseMember(ctx, gone);
    const held = (await rowOf(gone)).partyId === pid;
    await BR.onKanbanCardCompleted(evtOf("kanban.card.completed", { cardId: card }));
    const n = [await acts(gone, "CARD_COMPLETED"), await acts(live, "CARD_COMPLETED")];
    chk("5.5", "ปิดการ์ดที่ผูกตัวตนกลางเดียวกับรหัสที่ลบแล้ว → ไม่เขียนชื่อการ์ดลงรหัสนั้น · สมาชิกปกติที่ใช้ตัวตนกลางเดียวกันยังได้แถว ◆◆", held && same(n, [0, 1]), "0 / 1", { held, n });
  });

  await section("5c", async () => {
    const pipeline = (await P.crmPipeline.create({ data: { tenantId: T, systemId: CRM, name: "ขาย" } })).id as string;
    const stage = (await P.crmStage.create({ data: { tenantId: T, systemId: CRM, pipelineId: pipeline, name: "ปิดได้", kind: "WON" } })).id as string;
    const win = async (contactId: string) => {
      const d = await P.crmDeal.create({ data: { tenantId: T, systemId: CRM, contactId, pipelineId: pipeline, stageId: stage, title: "ทริปของคุณสมชาย", valueSatang: 100_000, kind: "WON", closedAt: new Date() } });
      return run(BR.onCrmDealWon(evtOf("crm.deal.won", { dealId: d.id })));
    };
    const tied = async (id: string) => (await P.crmContact.findUnique({ where: { id } })).memberCustomerId as string | null;

    const live = await person();
    const p0 = await mkParty("ปกติ", tel());
    await P.customer.update({ where: { id: live }, data: { partyId: p0 } });
    const c0 = await lead({ partyId: p0 });
    const w0 = await win(c0);
    chk("5.6", "ปิดดีลของสมาชิกปกติ → มีแถวชื่อดีลและผูกผู้ติดต่อกลับเหมือนเดิม", w0.ok && (await acts(live, "DEAL_WON")) === 1 && (await tied(c0)) === live, "1 · ผูก", { w0: w0.msg, n: await acts(live, "DEAL_WON") });

    // ผู้ติดต่อใช้ตัวตนกลางเดียวกับรหัสที่ลบแล้ว / ผูกรหัสนั้นไว้ตรง ๆ (ผู้ติดต่อมีเบอร์ = ทางสมัครสมาชิกใหม่เปิดอยู่)
    const gone = await person();
    const [p1, phone, phone2] = [await mkParty("ใช้ร่วมกับ CRM", tel()), tel(), tel()];
    await P.customer.update({ where: { id: gone }, data: { partyId: p1 } });
    const c1 = await lead({ partyId: p1, phone });
    await PV.eraseMember(ctx, gone);
    const c2 = await lead({ memberCustomerId: gone, phone: phone2 });
    const held = (await rowOf(gone)).partyId === p1;
    const w = [await win(c1), await win(c2)];
    const born = await P.customer.count({ where: { tenantId: T, phone: { in: [phone, phone2] } } });
    chk("5.7", "ปิดดีลของผู้ติดต่อที่เป็นคนเดียวกับรหัสที่ลบแล้ว → ไม่เขียนชื่อดีล ไม่ผูกกลับเข้ารหัสนั้น ไม่สมัครสมาชิกใหม่ให้เอง ◆◆", held && w.every((r) => r.ok) && (await acts(gone, "DEAL_WON")) === 0 && (await tied(c1)) === null && born === 0, "0 · null", { held, w: w.map((r) => r.msg), n: await acts(gone, "DEAL_WON"), tied: await tied(c1), born });

    // ตัวตนกลางเดียวกันมีสมาชิกที่ยังใช้งานอยู่ด้วย → ลงที่คนนั้น
    const both = await person();
    await P.customer.update({ where: { id: both }, data: { partyId: p1 } });
    const w3 = await win(c1);
    chk("5.8", "ตัวตนกลางเดียวกันมีทั้งรหัสที่ลบแล้วและสมาชิกที่ใช้อยู่ → ลงและผูกกับคนที่ใช้อยู่ ◆◆", w3.ok && (await acts(both, "DEAL_WON")) === 1 && (await acts(gone, "DEAL_WON")) === 0 && (await tied(c1)) === both, "ลงที่คนที่ใช้อยู่", { w3: w3.msg, n: [await acts(both, "DEAL_WON"), await acts(gone, "DEAL_WON")], tied: (await tied(c1)) === both });

    // ── รหัสที่ลบแล้วซึ่งเคยผ่านการรวม: หาสมาชิกไม่เจอ ≠ เป็นลูกค้าใหม่ ──
    type Who = { id: string; phone: string; email: string; name: string };
    const who = async (data: Any): Promise<Who> => { const phone1 = tel(); const email = `${phone1}@qc.invalid`; const name = `คนที่ขอลบ ${phone1}`; return { id: await lead({ ...data, phone: phone1, email, name }), phone: phone1, email, name }; };
    const withParty = async () => { const id = await person(); const r = await rowOf(id); const pid = await mkParty(r.name, r.phone); await P.customer.update({ where: { id }, data: { partyId: pid } }); return { id, pid }; };
    const bornOf = (w1: Who) => P.customer.count({ where: { tenantId: T, OR: [{ phone: w1.phone }, { email: w1.email }, { name: w1.name }] } }) as Promise<number>;
    const wonOn = (ids: string[]) => P.memberActivity.count({ where: { customerId: { in: ids }, type: "DEAL_WON" } }) as Promise<number>;
    const quiet = async (w1: Who, ids: string[], link: string | null) => {
      const r = await win(w1.id);
      const act = { r: r.msg, born: await bornOf(w1), won: await wonOn(ids), titled: await P.memberActivity.count({ where: { tenantId: T, type: "DEAL_WON", data: { path: ["crmContactId"], equals: w1.id } } }), link: (await tied(w1.id)) === link };
      return { ok: r.ok && act.born === 0 && act.won === 0 && act.titled === 0 && act.link, act };
    };

    // ก. ผู้ติดต่อผูกรหัสเก่า (ผูกหลังลบ: ตัวรับ member.erased ของโปรเซสอื่นบนฐาน QC ร่วมลบผู้ติดต่อที่ผูกไว้ก่อนได้ — สภาพตอนคิววิ่งเหมือนกัน)
    const [ka, xa, ya] = [await withParty(), await withParty(), await withParty()];
    const ma = [await merge(xa.id, ya.id), await merge(ka.id, xa.id)];
    await PV.eraseMember(ctx, ka.id);
    const a1 = await quiet(await who({ memberCustomerId: xa.id }), [ka.id, xa.id, ya.id], xa.id);
    const a2 = await quiet(await who({ memberCustomerId: ya.id }), [ka.id, xa.id, ya.id], ya.id);
    chk("5.9", "ก. ผู้ติดต่อผูกรหัสเก่าที่ถูกรวมแล้วถูกล้างตามคนที่เก็บไว้ (หนึ่งทอด/สองทอด) → ปิดดีลไม่สมัครคนใหม่ ไม่มีชื่อดีลบนรหัสใด ◆◆◆", ma.every((m) => m.ok) && a1.ok && a2.ok, "0 · 0", { a1: a1.act, a2: a2.act });

    // ข. ผู้ติดต่อถือตัวตนกลางของรหัสเก่า ไม่ได้ผูกสมาชิก — คนที่เก็บไว้มี/ไม่มีตัวตนกลางของตัวเอง
    for (const [id, label, keepHasParty] of [["5.10", "คนที่เก็บไว้มีตัวตนกลาง", true], ["5.11", "คนที่เก็บไว้ไม่มีตัวตนกลาง", false]] as const) {
      const k = keepHasParty ? (await withParty()).id : await person();
      const x = await withParty();
      const w1 = await who({ partyId: x.pid });
      const m = await merge(k, x.id);
      await PV.eraseMember(ctx, k);
      const r = await quiet(w1, [k, x.id], null);
      chk(id, `ข. ผู้ติดต่อใช้ตัวตนกลางของรหัสเก่าโดยไม่ผูกสมาชิก (${label}) → ไม่สมัครคนใหม่ ไม่ผูกกลับ ◆◆◆`, m.ok && r.ok, "0 · 0 · null", { m: m.msg, ...r.act });
    }

    // ค. ลบก่อน แล้วรหัสที่ลบถูกรวมเข้าคนอื่น — มติผู้คุม: จบ ไม่ลงที่คนนั้น ไม่สมัครใหม่
    for (const [id, label, keepHasParty] of [["5.12", "คนที่เก็บไว้มีตัวตนกลาง", true], ["5.13", "คนที่เก็บไว้ไม่มีตัวตนกลาง", false]] as const) {
      const x = await withParty();
      const w1 = await who({ partyId: x.pid });
      await PV.eraseMember(ctx, x.id);
      const k2 = keepHasParty ? (await withParty()).id : await person();
      const m = await merge(k2, x.id);
      const r = await quiet(w1, [k2, x.id], null);
      const direct = await quiet(await who({ memberCustomerId: x.id }), [k2, x.id], x.id);
      chk(id, `ค. รหัสที่ลบแล้วถูกรวมเข้าคนอื่นทีหลัง (${label}) → ปิดดีลจบ ไม่ลงที่คนนั้น ไม่สมัครคนใหม่ ทั้งผู้ติดต่อที่ใช้ตัวตนกลางเดิมและที่ผูกรหัสไว้ ◆◆◆`, m.ok && r.ok && direct.ok, "0 · 0", { m: m.msg, party: r.act, direct: direct.act });
    }

    // ปกติ: ไม่มีรหัสที่ลบแล้วเกี่ยวข้อง = เหมือนเดิม
    const n1 = await who({});
    const r1 = await win(n1.id);
    const made = (await P.customer.findFirst({ where: { tenantId: T, phone: n1.phone } })) as Any;
    const [kn, xn] = [await withParty(), await withParty()];
    const phoneK = (await rowOf(kn.id)).phone as string;
    await merge(kn.id, xn.id);
    const [n2, n3] = [await lead({ partyId: xn.pid, phone: phoneK }), await lead({ memberCustomerId: xn.id, phone: phoneK })];
    const r2 = [await win(n2), await win(n3)];
    chk("5.14", "ผู้ติดต่อปกติ: คนใหม่ → สมัครและลงประวัติ · เคยถูกรวมแต่ไม่มีใครขอลบ → ลงที่คนที่เก็บไว้เหมือนเดิม", r1.ok && made?.name === n1.name && made?.email === n1.email && (await wonOn([made.id])) === 1 && (await tied(n1.id)) === made.id && r2.every((r) => r.ok) && (await wonOn([kn.id])) === 2 && (await wonOn([xn.id])) === 0 && (await tied(n2)) === kn.id && (await tied(n3)) === xn.id, "สมัคร 1 · ลง 2", { r1: r1.msg, made: made?.id, r2: r2.map((r) => r.msg), kn: await wonOn([kn.id]), xn: await wonOn([xn.id]) });
  });

  const taken = (await P.outboxEvent.findMany({ where: { tenantId: T, OR: [{ status: { not: "PENDING" } }, { attempts: { gt: 0 } }] }, select: { type: true, status: true } })) as Any[];
  console.log(`     (เหตุการณ์ของร้านทดสอบที่โปรเซสอื่นหยิบไปทำ: ${taken.length}${taken.length ? ` — ${[...new Set(taken.map((e) => `${e.type}:${e.status}`))].join(" · ")}` : ""})`);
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
console.log(`\n===== QC Member erase followup =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
