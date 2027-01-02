// QC — ช่องที่เหลือหลังการลบข้อมูลส่วนบุคคลของสมาชิก (EF-*): ผูกแชทกลับ · รหัสเก่าที่ถูกรวม · ตัวตนกลาง · แท็ก
//
// จังหวะแข่งกำหนดเอง (วิธีเดียวกับ qc-member-erase-race.mts): ถือล็อกค้าง → ปล่อยคำสั่งจริง → รอจนฐานรายงานว่า "ติดรออยู่" จริง → ปล่อยล็อก
// ข้อที่ลงท้ายชื่อด้วย ◆ = ตัวจับบั๊ก ต้องแดงบนโค้ดก่อนแก้ (639065324) · ข้ออื่นเป็นตัวเทียบ/กันถอยหลัง
// ร้านชั่วคราว `qc-efu-<rand>` บนฐาน QC สร้างเองลบเอง · ไม่ต้องมี seed
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-erase-followup.mts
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

const rand = randomBytes(4).toString("hex");
const TAG = `qc-efu-${rand}`;
let T = "";
const USERS: string[] = [];
try {
  const { createSystem } = (await import("@/lib/modules/system/service")) as Any;
  const PV = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const SV = (await import("@/lib/modules/member/service" as string)) as Any;
  const CB = (await import("@/lib/modules/member/chat-bridge" as string)) as Any;
  const LS = (await import("@/lib/modules/member/list" as string)) as Any;
  const JN = (await import("@/lib/modules/member/journeys" as string)) as Any;
  const MB = (await import("@/lib/modules/member" as string)) as Any;
  const PT = (await import("@/lib/modules/party" as string)) as Any;
  const BR = (await import("@/lib/member-bridges" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC efu ${rand}`, slug: TAG } })).id;
  const u = await P.user.create({ data: { email: `${TAG}-owner@qc.invalid`, name: `เจ้าของ ${rand}` } });
  USERS.push(u.id);
  await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
  const owner = { userId: u.id as string, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const UA = (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${rand}`, slug: `${TAG}-a` } })).id as string;
  const SYS = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const CHAT = (await createSystem(T, "CHAT", `แชท ${rand}`)).id as string;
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
    chk("2.9", "ผูกตัวตนกลางจากโมดูลบัญชีเข้ารหัสที่ลบแล้ว → ไม่ผูก ◆", (await SV.setCustomerPartyId(T, SYS, k, parties[0], "system").catch(() => false)) === false && (await SV.setCustomerPartyId(T, SYS, x, parties[0], "system").catch(() => false)) === false, "false", "-", "MAJOR");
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
    const bill = run(P.$transaction(async (tx: Any) => {
      const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
      await MB.recordOnce(ctx, { customerId: k3, unitId: UA, module: "pos", type: "VOID", refType: "PosSale", refId: `efu-${rand}`, summary: "ยกเลิกบิล" }, tx);
      pidOf(Number(pid));
      await gate;
      await MB.recordSpend(T, x3, -12_300, tx);
    }, { timeout: 30_000, maxWait: 15_000 }));
    const pid = await pidAt;
    const er3 = run(PV.eraseMember(ctx, k3));
    const w3 = await untilWaiting(pid, 1, er3);
    go();
    const [b3, e3] = await Promise.all([bill, er3]);
    console.log(`     (2.18 การลบติดรอบิลจริง: ${w3})`);
    chk("2.18", "ยกเลิกบิลที่จ่ายก่อนถูกรวม ลงครึ่งทางชนกับการลบ → สำเร็จทั้งคู่ ไม่ไขว้กัน ยอดของรหัสเก่าหักครบ", b3.ok && e3.ok && e3.val?.erased === true && (await rowOf(x3)).totalSpentSatang === 7_700, "สำเร็จทั้งคู่", { w3, b3: b3.msg, e3: e3.msg ?? e3.val, spent: (await rowOf(x3)).totalSpentSatang });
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
