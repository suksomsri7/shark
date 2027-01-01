// QC — CRM ใบ C11 · `optOutsOfMember` (โมดูลสมาชิกถามตอนรวมสมาชิก): สมาชิกคนนี้ผูกกับผู้ติดต่อ CRM ที่ขอไม่รับช่องทางไหน
// เกณฑ์: ledger/native-plan/crm/briefs/C11-notes.md
//
// ผู้ติดต่อถูกเก็บ/รวม/ลบตาม PDPA ด้วยบริการจริง ⇒ ถ้าบริการพวกนั้นเริ่มล้างการผูกหรือธง ข้อสอบนี้ล้ม
// ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrm11-<rand>-*`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c11
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm11-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

try {
  // ลำดับโหลดแบบเดียวกับที่โมดูลสมาชิกจะใช้: facade สมาชิกก่อน แล้ว CRM แบบ lazy
  const M = (await import("@/lib/modules/member" as string)) as Any;
  const crm = (await import("@/lib/modules/crm" as string)) as Any;
  const party = (await import("@/lib/modules/party" as string)) as Any;
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { consentChannels } = await import("@/lib/core/channels");
  const { optOutsOfMember, contacts, consents, canContact, privacy } = crm;
  const ALL = consentChannels().map((d) => d.key as string);

  // ═══ ร้าน · สมาชิก · ผู้ติดต่อ ═══
  const u = await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } }); USERS.push(u.id);
  const boss = { userId: u.id, role: "OWNER", unitAccess: ["*"], permissions: {} };
  let n = 0;
  const phone = () => `08${String(10_000_000 + ((parseInt(rand, 16) + ++n * 7919) % 89_999_999))}`;
  const shop = async (k: string) => {
    const t = (await P.tenant.create({ data: { name: `C11ทดสอบ ${k} ${rand}`, slug: `${TAG}-${k}` } })).id as string; TENANTS.push(t);
    await P.membership.create({ data: { userId: u.id, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    const sys = async (type: string, name: string) => ({ tenantId: t, systemId: (await createSystem(t, type, `${name} ${rand}`)).id as string, actorUserId: u.id as string });
    return { t, crm: await sys("CRM", "ขาย1"), crm2: await sys("CRM", "ขาย2"), mem: await sys("MEMBER", "สมาชิก") };
  };
  const A = await shop("a"), B = await shop("b");
  type Mem = { id: string; partyId: string; phone: string };
  const member = async (tel = phone()): Promise<Mem> => { const id = (await M.createMember(A.mem, boss, { firstName: `สมาชิก${++n} ${rand}`, phone: tel, source: "WALK_IN" })).customerId as string; return { id, partyId: (await P.customer.findUnique({ where: { id }, select: { partyId: true } })).partyId, phone: tel }; };
  /** `to` = ผูกสมาชิก · `tel` = เบอร์เดียวกับใคร (บริการจับ Party ให้เอง) */
  const contact = async (cx: Any, o: { to?: Mem; tel?: string } = {}) => {
    const id = (await contacts.createContact(cx, boss, { firstName: `ลูกค้า${++n} ${rand}`, phone: o.tel ?? phone(), email: `c${n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true })).contact.id as string;
    if (o.to) await P.crmContact.update({ where: { id }, data: { memberCustomerId: o.to.id } });
    return id;
  };
  const row = (id: string) => P.crmContact.findUnique({ where: { id } });
  const noNews = (cx: Any, c: string, optOut = true) => contacts.setOptOut(cx, boss, c, { optOut, source: "UNSUBSCRIBE" });
  const noMail = (cx: Any, c: string) => P.$transaction((tx: Any) => contacts.markEmailOptOutInTx(tx, cx, c));
  const say = (cx: Any, c: string, channel: string, granted: boolean) => consents.set(cx, boss, c, { channel, granted, source: "STAFF" });
  const why = { confirm: true, reason: `ทดสอบ ${rand}` };
  const merge = (keepId: string, mergeId: string) => contacts.mergeContacts(A.crm, boss, { keepId, mergeId, ...why });
  const ask = async (...ms: Mem[]) => (await optOutsOfMember(A.t, ms)) as Any;
  /** ช่องทาง + (รหัส:ที่มา) เรียงแล้ว */
  const sum = (o: Any) => ({ ch: o.channels.map((c: Any) => c.channel), by: o.contacts.map((c: Any) => `${c.id}:${c.via}${c.erased ? ":erased" : ""}`).sort() });
  const want = (ch: string[], ...by: string[]) => ({ ch, by: by.sort() });
  const EMPTY = { channels: [], contacts: [] };

  // ═══ 1 ผูกตรง: ปกติ · เก็บถาวร · ถูกรวม · สองระบบ · ลบ PDPA ═══
  const plain = await member(), arch = await member(), merged = await member(), two = await member(), soft = await member(), none = await member(), gone = await member(), back = await member();
  const c1 = await contact(A.crm, { to: plain }); await noNews(A.crm, c1);
  const c2 = await contact(A.crm, { to: arch }); await noMail(A.crm, c2); await contacts.archiveContact(A.crm, boss, c2, why);
  const c3 = await contact(A.crm, { to: merged }), c3k = await contact(A.crm); await noNews(A.crm, c3); await merge(c3k, c3); const kept = await row(c3k); await noNews(A.crm, c3k, false);
  const c4 = await contact(A.crm, { to: two }), c4b = await contact(A.crm2, { to: two }); await noMail(A.crm, c4); await noNews(A.crm2, c4b);
  const c5 = await contact(A.crm, { to: soft }); await P.crmContact.update({ where: { id: c5 }, data: { emailBouncedAt: new Date(), trackingOptOut: true } });
  const c7 = await contact(A.crm, { to: gone }); await privacy.eraseContact(A.crm, boss, { contactId: c7, ...why });
  const c8 = await contact(A.crm, { to: back }); await noNews(A.crm, c8); await noNews(A.crm, c8, false);
  const foreign = await contact(B.crm, { to: none }); await P.crmContact.update({ where: { id: foreign }, data: { partyId: none.partyId } }); await noNews(B.crm, foreign); // ร้านอื่นชี้รหัสสมาชิก/Party ของร้านนี้ (ไม่มี FK)
  const foreign2 = await contact(B.crm); await P.crmContact.update({ where: { id: foreign2 }, data: { partyId: none.partyId, marketingOptOut: true } });
  const direct = [plain, arch, merged, two, soft, none, gone, back];
  const got = await ask(...direct);
  const is = (m: Mem, w: Any) => same(sum(got.byCustomer[m.id]), w);
  chk("C11-S1.1", "ผูกตรง ธงไม่รับข่าวสาร = ทุกช่องทางที่เก็บความยินยอมได้", is(plain, want(ALL, `${c1}:linked`)), got.byCustomer[plain.id]);
  chk("C11-S1.2", "เก็บถาวร ธงไม่รับอีเมล = EMAIL อย่างเดียว", is(arch, want(["EMAIL"], `${c2}:linked`)), got.byCustomer[arch.id]);
  chk("C11-S1.3", "ถูกรวมไปแล้วแต่ยังผูกสมาชิกและธงยังอยู่ = นับ แม้คนที่เก็บไว้กลับมารับข่าวสาร", kept.memberCustomerId === merged.id && kept.marketingOptOut === true && is(merged, want(ALL, `${c3}:linked`)), { kept: [kept.memberCustomerId, kept.marketingOptOut], got: got.byCustomer[merged.id] });
  chk("C11-S1.4", "สองระบบ CRM ในร้านเดียว = รวมทั้งสอง · บอกช่องทางรายผู้ติดต่อ", is(two, want(ALL, `${c4}:linked`, `${c4b}:linked`)) && same(got.byCustomer[two.id].contacts.find((c: Any) => c.id === c4).channels, ["EMAIL"]), got.byCustomer[two.id]);
  chk("C11-S1.5", "อีเมลเด้ง · ไม่ให้ติดตาม · เคยขอไม่รับแล้วกลับมารับ = ไม่มี", same(got.byCustomer[soft.id], EMPTY) && same(got.byCustomer[back.id], EMPTY), [got.byCustomer[soft.id], got.byCustomer[back.id]]);
  chk("C11-S1.6", "ลบตาม PDPA = นับ และติดป้าย erased", is(gone, want(ALL, `${c7}:linked:erased`)), got.byCustomer[gone.id]);
  const other = (await optOutsOfMember(B.t, direct)) as Any;
  chk("C11-S1.7", "ร้านอื่นที่รหัสสมาชิก/Party ชนกันไม่ปน (ทั้งสองทิศ)", same(got.byCustomer[none.id], EMPTY) && same(sum(other.byCustomer[none.id]), want(ALL, `${foreign}:linked`, `${foreign2}:sameParty`)) && direct.filter((m) => m !== none).every((m) => same(other.byCustomer[m.id], EMPTY)), { none: got.byCustomer[none.id], other: other.all });
  chk("C11-S1.8", "all = รวมทั้งชุด · ครบทุกรหัส · มีแต่รหัส คีย์ และเวลา · incomplete = false", got.incomplete === false && same(Object.keys(got.byCustomer).sort(), direct.map((m) => m.id).sort()) && got.all.contacts.length === 6 && same(sum(got.all).ch, ALL) && !JSON.stringify(got).includes("@") && !JSON.stringify(got).includes(rand) && got.all.contacts.every((c: Any) => same(Object.keys(c), ["id", "via", "erased", "channels"])), got.all);

  // ═══ 2 Party เดียวกันแต่ยังไม่ผูก ═══
  const pos = await member(), lead = await contact(A.crm, { tel: pos.phone }); await noNews(A.crm, lead);
  const p1 = await ask(pos);
  chk("C11-S2.1", "สมัครสมาชิกก่อน แล้วมาเป็นลีดด้วยเบอร์เดียวกัน (ไม่ผูก) = เจอทาง Party", (await row(lead)).memberCustomerId === null && (await row(lead)).partyId === pos.partyId && same(sum(p1.byCustomer[pos.id]), want(ALL, `${lead}:sameParty`)), p1);
  const m1 = await member(), m2 = await member(), m3 = await member(), l3 = await contact(A.crm, { tel: m3.phone }), l1 = await contact(A.crm, { tel: m1.phone }); await noMail(A.crm, l3); await say(A.crm, l1, "SMS", false);
  await party.mergeParties(A.t, m2.partyId, m3.partyId); await party.mergeParties(A.t, m1.partyId, m2.partyId); // m3 → m2 → m1
  const p2 = await ask(m1), p3 = await ask(m3), both = await ask(m1, m3);
  chk("C11-S2.2", "Party ที่ถูกรวมสองทอด: ถามจากตัวที่เหลือหรือตัวที่ถูกรวม เจอผู้ติดต่อชุดเดียวกัน", [p2.all, p3.all, both.all, both.byCustomer[m1.id], both.byCustomer[m3.id]].every((o) => same(sum(o), want(["EMAIL", "SMS"], `${l3}:sameParty`, `${l1}:sameParty`))), [p2.all, p3.all]);
  await P.party.update({ where: { id: m1.partyId }, data: { mergedIntoId: m3.partyId } }); // วงวน (ข้อมูลเสีย)
  const loop = await ask(m2); await P.party.update({ where: { id: m1.partyId }, data: { mergedIntoId: null } });
  chk("C11-S2.3", "Party วงวน = จบและยังเจอครบ", loop.incomplete === false && same(sum(loop.byCustomer[m2.id]), sum(p2.all)), loop);
  const rival = await member(); await P.crmContact.update({ where: { id: lead }, data: { memberCustomerId: rival.id } });
  const solo = await ask(pos), duo = await ask(pos, rival);
  chk("C11-S2.4", "Party เดียวกันแต่ผูกกับสมาชิกคนอื่น = นับ พร้อมป้าย samePartyOtherMember · สมาชิกคนนั้นอยู่ในชุดด้วย = linked และนับให้ทั้งสองคน (R1: เดิมไม่นับ)", same(sum(solo.byCustomer[pos.id]), want(ALL, `${lead}:samePartyOtherMember`)) && same(sum(solo.all), sum(solo.byCustomer[pos.id])) && [pos, rival].every((m) => same(sum(duo.byCustomer[m.id]), want(ALL, `${lead}:linked`))), { solo, duo });
  const noParty = (await optOutsOfMember(A.t, [{ id: m1.id, partyId: null }])) as Any;
  chk("C11-S2.5", "สมาชิกไม่มี Party = หาเฉพาะที่ผูกตรง ไม่ล้ม", same(noParty.all, EMPTY) && noParty.incomplete === false, noParty);

  const mem2 = { ...A.mem, systemId: (await createSystem(A.t, "MEMBER", `สมาชิก2 ${rand}`)).id as string };
  const first = await member(), twinId = (await M.createMember(mem2, boss, { firstName: `คนเดิม ${rand}`, phone: first.phone, source: "WALK_IN" })).customerId as string;
  const twin: Mem = { id: twinId, partyId: (await P.customer.findUnique({ where: { id: twinId }, select: { partyId: true } })).partyId, phone: first.phone };
  const ct = await contact(A.crm, { tel: first.phone, to: first }); await noNews(A.crm, ct);
  chk("C11-S2.6", "สองระบบสมาชิก คนเดียวกัน: ผู้ติดต่อผูกสมาชิกของระบบแรก ถามด้วยสมาชิกของระบบที่สอง = เจอ", twin.partyId === first.partyId && same(sum((await ask(twin)).byCustomer[twin.id]), want(ALL, `${ct}:samePartyOtherMember`)), await ask(twin));

  // ═══ 3 ถูกรวมหลายทอด · แถวความยินยอม · เวลา ═══
  const deep = await member(), d1 = await contact(A.crm, { to: deep }), d2 = await contact(A.crm), d3 = await contact(A.crm);
  await say(A.crm, d3, "LINE", false); await merge(d2, d3); await merge(d1, d2); // d3 → d2 → d1
  await P.crmContactConsent.deleteMany({ where: { contactId: d2 } }); // เหลือหลักฐานที่ตัวลึกสุดตัวเดียว
  const [r2, r3] = [await row(d2), await row(d3)];
  const x = await ask(deep);
  chk("C11-S3.1", "ถูกรวมสองทอด ขอไม่รับด้วยแถวรายช่องทางอย่างเดียว ไม่มีธง ไม่ผูกสมาชิก = เจอ", !r3.marketingOptOut && !r3.emailOptOut && r3.memberCustomerId === null && r2.memberCustomerId === null && r3.mergedIntoId === d2 && r2.mergedIntoId === d1 && same(sum(x.byCustomer[deep.id]), want(["LINE"], `${d3}:mergedInto`)), { r3: [r3.memberCustomerId, r3.mergedIntoId], x });
  await P.crmContact.update({ where: { id: d1 }, data: { mergedIntoId: d3 } });
  const ring = await ask(deep);
  chk("C11-S3.2", "ผู้ติดต่อวงวน = จบและยังเจอครบ", ring.incomplete === false && same(sum(ring.byCustomer[deep.id]), want(["LINE"], `${d3}:mergedInto`)), ring);
  await P.crmContact.update({ where: { id: d1 }, data: { mergedIntoId: null } });
  const lineRow = await P.crmContactConsent.findFirst({ where: { contactId: d3, channel: "LINE" }, orderBy: { createdAt: "desc" } });
  chk("C11-S3.3", "at = เวลาของแถวที่บันทึกว่าไม่รับ", x.all.channels[0]?.at?.getTime() === lineRow.createdAt.getTime(), [x.all.channels, lineRow.createdAt]);
  // ลีดเบอร์เดียวกับสมาชิกถูกรวมเข้าลีดที่มีแต่เบอร์ โดยเลือกเบอร์ของคนที่ถูกรวม ⇒ คนที่เก็บไว้ได้ Party ใหม่ (`partyAfterChange`) แล้วค่อยขอไม่รับ
  const up = await member(), um = await contact(A.crm, { tel: up.phone }), uk = await contact(A.crm), us = await contact(A.crm); await say(A.crm, us, "LINE", false);
  await P.crmContact.update({ where: { id: uk }, data: { email: null } }); await P.party.update({ where: { id: (await row(uk)).partyId }, data: { email: null } });
  await contacts.mergeContacts(A.crm, boss, { keepId: uk, mergeId: um, ...why, fieldChoices: { phone: "merge" } });
  await P.crmContact.update({ where: { id: us }, data: { mergedIntoId: uk, archivedAt: new Date() } }); await noNews(A.crm, uk);
  const [ukRow, above] = [await row(uk), await ask(up)];
  chk("C11-S3.7", "ตัวที่เก็บไว้ซึ่งย้าย Party ไปแล้ว ขอไม่รับ = เจอทาง keptAfterMerge · คนอื่นที่ถูกรวมเข้าตัวเดียวกัน = mergedInto", ukRow.partyId !== up.partyId && ukRow.memberCustomerId === null && same(sum(above.byCustomer[up.id]), want(ALL, `${uk}:keptAfterMerge`, `${us}:mergedInto`)) && above.incomplete === false, { uk: [ukRow.partyId, up.partyId, ukRow.memberCustomerId], above });
  // `at` ของธง: แถวถูกย้อนเป็น ม.ค. แล้วธงถูกตั้งวันนี้โดยไม่มีแถวคู่
  const jan = new Date("2026-01-10T00:00:00Z"), mar = new Date("2026-03-10T00:00:00Z"); const date = (id: string, createdAt: Date) => P.crmContactConsent.updateMany({ where: { contactId: id }, data: { createdAt } });
  const atOf = (o: Any, ch: string) => { const c = o.channels.find((x: Any) => x.channel === ch); return c === undefined ? "ไม่มีช่อง" : (c.at?.getTime() ?? null); };
  const e1 = await member(), k1 = await contact(A.crm); await say(A.crm, k1, "EMAIL", false); await date(k1, jan); await P.crmContact.update({ where: { id: k1 }, data: { memberCustomerId: e1.id } });
  const before1 = atOf((await ask(e1)).all, "EMAIL"); await noMail(A.crm, k1);
  chk("C11-S3.8", "ธงไม่รับอีเมล + แถว EMAIL เก่า: ไม่ยืมเวลาของแถว = null (ก่อนตั้งธง = เวลาของแถว)", before1 === jan.getTime() && atOf((await ask(e1)).all, "EMAIL") === null, [before1, (await ask(e1)).all]);
  const e2 = await member(), k2 = await contact(A.crm, { to: e2 }); await noNews(A.crm, k2); await date(k2, jan); await noMail(A.crm, k2); const two2 = (await ask(e2)).all;
  chk("C11-S3.9", "ธงข่าวสารรู้เวลา + ธงอีเมล: EMAIL = null · ช่องอื่น = เวลาของธงข่าวสาร", atOf(two2, "EMAIL") === null && ALL.filter((c) => c !== "EMAIL").every((c) => atOf(two2, c) === jan.getTime()), two2);
  const e3 = await member(), k3 = await contact(A.crm, { tel: e3.phone }), k3b = await contact(A.crm2, { tel: e3.phone }); await say(A.crm, k3, "SMS", false); await say(A.crm2, k3b, "SMS", false); await date(k3, jan); await date(k3b, mar);
  const known = atOf((await ask(e3)).all, "SMS"); await P.crmContact.update({ where: { id: k3 }, data: { marketingOptOut: true } });
  chk("C11-S3.10", "หลายผู้ติดต่อ: รู้เวลาครบ = ล่าสุด · มีคนหนึ่งไม่รู้เวลา = null", known === mar.getTime() && atOf((await ask(e3)).all, "SMS") === null, [known, (await ask(e3)).all]);
  const e4 = await member(), k4 = await contact(A.crm, { to: e4 }); await noNews(A.crm, k4); await date(k4, jan); await privacy.eraseContact(A.crm, boss, { contactId: k4, ...why }); const wiped = (await ask(e4)).all;
  chk("C11-S3.11", "ลบตาม PDPA ตั้งธงโดยไม่มีแถว = ทุกช่อง null แม้เคยมีแถวเก่า", wiped.contacts[0]?.erased === true && ALL.every((c) => atOf(wiped, c) === null), wiped);
  const e5 = await member(), k5 = await contact(A.crm, { tel: e5.phone }); await noNews(A.crm, k5); const seen5 = (await ask(e5)).all.contacts.length; await privacy.eraseContact(A.crm, boss, { contactId: k5, ...why });
  chk("C11-S3.12", "ข้อจำกัดที่รู้: ลีด Party เดียวกันที่ไม่ผูกสมาชิก ถูกลบ PDPA แล้วหาไม่เจอ (ระบบตัด Party ออกจากแถว)", seen5 === 1 && (await row(k5)).partyId === null && same((await ask(e5)).all, EMPTY), [seen5, await ask(e5)], "MINOR");
  const talk = await member(), t1 = await contact(A.crm, { tel: talk.phone });
  await say(A.crm, t1, "SMS", false); await say(A.crm, t1, "SMS", true); await say(A.crm, t1, "PHONE", true); await say(A.crm, t1, "PHONE", false);
  chk("C11-S3.4", "ดูแถวล่าสุดของช่องทาง: ไม่รับแล้วกลับมารับ = ไม่นับ · รับแล้วถอน = นับ", same(sum((await ask(talk)).all), want(["PHONE"], `${t1}:sameParty`)), (await ask(talk)).all);
  await noNews(A.crm, t1); await say(A.crm, t1, "SMS", true);
  const clash = (await ask(talk)).all; const newsRow = await P.crmContactConsent.findFirst({ where: { contactId: t1, channel: "MARKETING" }, orderBy: { createdAt: "desc" } });
  chk("C11-S3.5", "ธงไม่รับ + แถวล่าสุดของช่องทางเป็น \"รับ\" = ยังไม่รับ · at = เวลาที่ธงถูกเปิด", same(sum(clash).ch, ALL) && clash.channels.every((c: Any) => c.at?.getTime() === newsRow.createdAt.getTime()), [clash, newsRow.createdAt]);
  await P.crmContactConsent.deleteMany({ where: { contactId: t1, channel: "MARKETING" } });
  chk("C11-S3.6", "ธงเปิดแต่ไม่มีแถวบอกเวลา = at null แม้ช่องทางนั้นมีแถวเก่า (ไม่แต่งเวลา)", (await ask(talk)).all.channels.every((c: Any) => c.at === null) && got.byCustomer[arch.id].channels[0].at === null, (await ask(talk)).all.channels);

  // ═══ 4 ตรงกับ canContact ═══
  for (const m of [...direct, pos, rival, deep]) for (const channel of ALL) await M.setConsent(A.mem, boss, m.id, { channel, granted: true, source: "STAFF" }); // ผูกสมาชิก: ให้ครบ ⇒ ที่ canContact ตอบ false เหลือเหตุเดียวคือธง
  for (const id of [l1, l3]) for (const channel of ALL) if (!(id === l1 && channel === "SMS")) await say(A.crm, id, channel, true); // ไม่ผูก: แถวฝั่ง CRM
  const every = await ask(...direct, pos, rival, m1, talk), claims = new Map<string, string[]>(every.all.contacts.map((c: Any) => [c.id, c.channels]));
  const bad: Any[] = []; let no = 0, yes = 0;
  for (const id of [c1, c2, c3, c4, c4b, c5, c7, c8, c3k, lead, l1, l3, t1]) {
    const c = await row(id);
    for (const channel of ALL) {
      const said = claims.get(id)?.includes(channel) === true, can = await canContact(c, channel);
      if (said ? can : !can && !(channel === "EMAIL" && c.emailBouncedAt)) bad.push({ id, channel, said, can });
      if (said) no += 1; else yes += 1;
    }
  }
  chk("C11-S4.1", `ช่องทางที่บอกว่าไม่รับ canContact ตอบ false · ที่ไม่บอก canContact ตอบ true (ไม่รับ ${no} · รับ ${yes})`, bad.length === 0 && no > 0 && yes > 0, bad);

  // ═══ 5 tx · จำนวนคิวรี · เพดาน · ขอบเขต ═══
  let inside: Any = null, outside: Any = null;
  await P.$transaction(async (tx: Any) => {
    await tx.crmContact.update({ where: { id: c5 }, data: { marketingOptOut: true } });
    inside = await optOutsOfMember(A.t, [soft], tx); outside = await optOutsOfMember(A.t, [soft]);
    throw new Error("ย้อน");
  }).catch((e: Error) => { if (e.message !== "ย้อน") throw e; });
  chk("C11-S5.1", "ส่ง tx = เห็นค่าที่ยังไม่ commit ของผู้เรียก · ไม่ส่ง = ไม่เห็น", inside?.all.channels.length === ALL.length && outside?.all.channels.length === 0, { inside, outside });
  const spy = () => { // คำสั่งอื่น (เขียน/ล็อก) = ไม่มีให้เรียก
    const calls: string[] = []; const m = (k: string) => ({ findMany: (a: Any) => { calls.push(k); return P[k].findMany(a); } });
    return { calls, db: { crmContact: m("crmContact"), auditLog: m("auditLog"), party: m("party"), $queryRaw: (q: TemplateStringsArray, ...v: Any[]) => { calls.push(q.join("?").trim().split(/\s+/)[0]!); return P.$queryRaw(q, ...v); } } };
  };
  const cost = async (ms: Any[]) => { const s = spy(); const r = await optOutsOfMember(A.t, ms, s.db); return { calls: s.calls, r }; };
  const fake = (k: number) => Array.from({ length: k }, (_, i) => ({ id: `none-${rand}-${i}`, partyId: `noparty-${rand}-${i}` }));
  const one = await cost([plain]), many = await cost([...direct, ...fake(192)]), deepCost = await cost([deep]);
  chk("C11-S5.2", "จำนวนคิวรีไม่โตตามจำนวนรหัส (1 รหัส = 200 รหัส) · รวมสองทอด = เพิ่มตามทอด · อ่านล้วน", one.calls.length <= 6 && many.calls.length <= one.calls.length + 1 && deepCost.calls.filter((k) => k === "crmContact").length === 4 && many.r.incomplete === false && Object.keys(many.r.byCustomer).length === 200 && many.calls.includes("SELECT"), [one.calls, many.calls, deepCost.calls]);
  const over = (await optOutsOfMember(A.t, [plain, ...fake(200)])) as Any;
  chk("C11-S5.3", "เกิน 200 รหัส = incomplete (มีคำตอบครบทุกรหัส)", over.incomplete === true && Object.keys(over.byCustomer).length === 201, over.incomplete);
  const long = await member(), chain: string[] = [];
  const bulk = async (rows: Any[]) => P.crmContact.createMany({ data: rows.map((r) => ({ tenantId: A.t, systemId: A.crm.systemId, name: `แถว ${rand}`, ...r })) });
  for (let i = 0; i <= 22; i += 1) chain.push(`${TAG}-ch${String(i).padStart(2, "0")}`);
  await bulk(chain.map((id, i) => ({ id, memberCustomerId: i === 0 ? long.id : null, mergedIntoId: i === 0 ? null : chain[i - 1], marketingOptOut: i === 20 })));
  const tooDeep = await ask(long); await P.crmContact.deleteMany({ where: { id: { in: chain.slice(21) } } }); const fits = await ask(long);
  chk("C11-S5.4", "รวมเกิน 20 ทอด = incomplete · 20 ทอดพอดี = ครบและเจอตัวลึกสุด", tooDeep.incomplete === true && fits.incomplete === false && same(sum(fits.all), want(ALL, `${chain[20]}:mergedInto`)), { tooDeep: tooDeep.incomplete, fits });
  const crowd = await member(); await bulk(Array.from({ length: 1001 }, () => ({ memberCustomerId: crowd.id })));
  chk("C11-S5.5", "ผู้ติดต่อเกิน 1,000 = incomplete", (await ask(crowd)).incomplete === true && (await ask(crowd, plain)).incomplete === true);
  const big = await member(); await P.party.createMany({ data: Array.from({ length: 1001 }, () => ({ tenantId: A.t, name: `พ ${rand}`, mergedIntoId: big.partyId })) });
  chk("C11-S5.6", "Party ที่ถูกรวมเกิน 1,000 = incomplete", (await ask(big)).incomplete === true);
  const noShop = await optOutsOfMember("", [plain]).then(() => null, (e: Any) => e);
  chk("C11-S5.7", "ไม่ระบุร้าน = โยน · รายการว่าง = ว่าง ไม่ล้ม · รหัสซ้ำไม่นับซ้ำ", noShop instanceof Error && same(await optOutsOfMember(A.t, []), { byCustomer: {}, all: EMPTY, incomplete: false }) && (await ask(plain, plain)).all.contacts.length === 1);
  const callers = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && readFileSync(`src/${f}`, "utf8").includes("optOutsOfMember"));
  const allowed = (f: string) => ["lib/modules/crm/member-opt-outs.ts", "lib/modules/crm/index.ts"].includes(f) || f.startsWith("lib/modules/member/");
  chk("C11-S5.8", "ทั้ง src: ไม่มี route/op/เครื่องมือ/หน้าจอเรียกฟังก์ชันนี้ (ไม่ตรวจสิทธิ์) — ได้เฉพาะโมดูลสมาชิก", callers.length >= 2 && callers.every(allowed), callers);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c11")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) {
      for (const id of TENANTS) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("C11-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C11 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
