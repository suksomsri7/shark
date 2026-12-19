// QC — ด่านสิทธิ์ของแชทภายในองค์กร (Meeting) ฝั่งเว็บ (รีวิว MCP · ใบงาน wip/mcp-tools-1216)
//
// เรียก service ที่ server action / หน้าเว็บเรียกจริง (actions.ts ส่ง tenantId จาก session · ui.tsx ส่งห้องที่กำลังดู + ผู้ดู):
//   [J] joinChannel     — ห้อง PRIVATE เข้าเองด้วย id ไม่ได้ · ห้องร้านอื่น/ระบบอื่น/เก็บถาวร ไม่ได้ · ห้อง PUBLIC ได้ (positive control) ·
//                          ensureWorkspace ยังพาเข้า #general
//   [T] listThread      — ไม่ใช่สมาชิกอ่านเธรดห้องส่วนตัวไม่ได้ · สมาชิกอ่านได้ · ต้นเธรดห้อง A ขอขณะดูห้อง B = ไม่พบ · ร้านอื่น = ไม่พบ ·
//                          ห้องสาธารณะที่ยังไม่เข้าร่วม = ไม่พบ (กติกาเดียวกับที่หน้าแสดงข้อความห้อง) · id ของคำตอบ (ไม่ใช่ต้นเธรด) = ไม่พบ
//   [P] postMessage     — ต้นเธรดห้องอื่น/ร้านอื่น/ที่เป็นคำตอบ = ปฏิเสธ (ต้นเธรดที่ถูกลบในห้องเดียวกันยังตอบได้) ไม่สร้างแถว ไม่เพิ่ม replyCount · ต้นเธรดห้องเดียวกัน = ได้
//   [I] addChannelMember — ห้องร้านอื่น (แม้ผู้เชิญเป็นแอดมินห้องนั้น) ด้วย tenantId ของผู้เชิญ = ปฏิเสธ · ร้านเดียวกัน = ได้
//   [E] อื่น ๆ          — createChannel ลง systemId ของร้านอื่น = ปฏิเสธ · leave/archive/edit/delete ด้วย tenantId ผิด = ไม่พบ ไม่เปลี่ยน ·
//                          archive โดยคนนอกห้อง = ปฏิเสธ
//
// รัน: QC_ENV_FILE=.env.qc.local bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-meeting-access.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-meeting-access"); // 🔴 กัน prod: .env ดิบ = production

const { prisma } = await import("@/lib/core/db");
const svc = await import("@/lib/modules/meeting/service");

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, name: string, ok: boolean, exp: string, act: string, sev: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — exp ${exp} | act ${act.slice(0, 400)}`}`);
};

const stamp = Date.now().toString(36);
const created = { tenants: [] as string[], users: [] as string[] };

async function user(tag: string) {
  const u = await prisma.user.create({ data: { email: `qc-meet-${tag}-${stamp}@example.test`, name: `QCM ${tag}` } });
  created.users.push(u.id);
  return u.id;
}

async function seed(tag: string) {
  const t = await prisma.tenant.create({ data: { name: `QC meeting ${tag}`, slug: `qc-meet-${tag.toLowerCase()}-${stamp}` } });
  created.tenants.push(t.id);
  const tid = t.id;
  const owner = await user(`${tag}-owner`);
  const outsider = await user(`${tag}-outsider`);
  const invitee = await user(`${tag}-invitee`);
  for (const u of [owner, outsider, invitee]) {
    await prisma.membership.create({ data: { userId: u, tenantId: tid, role: u === owner ? "OWNER" : "STAFF", unitAccess: ["*"], acceptedAt: new Date() } });
  }
  const sys = await prisma.appSystem.create({ data: { tenantId: tid, type: "MEETING", name: `${tag} ทีม` } });
  const sys2 = await prisma.appSystem.create({ data: { tenantId: tid, type: "MEETING", name: `${tag} ทีม 2` } });
  const ch = (name: string, kind: "PUBLIC" | "PRIVATE", systemId = sys.id) =>
    prisma.meetingChannel.create({ data: { tenantId: tid, systemId, name: `${tag}${name}`, kind, createdByUserId: owner } });
  const pub = await ch("pub", "PUBLIC");
  const pub2 = await ch("pub2", "PUBLIC");
  const priv = await ch("priv", "PRIVATE");
  const archived = await ch("arch", "PUBLIC");
  await prisma.meetingChannel.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });
  const otherSys = await ch("other-sys", "PUBLIC", sys2.id);
  for (const c of [pub, pub2, priv]) await prisma.meetingChannelMember.create({ data: { tenantId: tid, systemId: sys.id, channelId: c.id, userId: owner, isAdmin: true } });
  const msg = (channelId: string, body: string, threadParentId: string | null = null) =>
    prisma.meetingMessage.create({ data: { tenantId: tid, systemId: sys.id, channelId, authorUserId: owner, body: `${tag}${body}`, threadParentId } });
  const privParent = await msg(priv.id, "PRIV-PARENT");
  const privReply = await msg(priv.id, "PRIV-REPLY", privParent.id);
  await prisma.meetingMessage.update({ where: { id: privParent.id }, data: { replyCount: 1 } });
  const pubParent = await msg(pub.id, "PUB-PARENT");
  const pub2Parent = await msg(pub2.id, "PUB2-PARENT");
  const deletedParent = await msg(pub.id, "DELETED-PARENT");
  await prisma.meetingMessage.update({ where: { id: deletedParent.id }, data: { deletedAt: new Date() } });
  return { tid, owner, outsider, invitee, sys: sys.id, sys2: sys2.id, pub: pub.id, pub2: pub2.id, priv: priv.id, archived: archived.id, otherSys: otherSys.id, privParent: privParent.id, privReply: privReply.id, pubParent: pubParent.id, pub2Parent: pub2Parent.id, deletedParent: deletedParent.id };
}

const isMember = (channelId: string, userId: string) => svc.isChannelMember(channelId, userId);
const memberRows = (channelId: string, userId: string) => prisma.meetingChannelMember.count({ where: { channelId, userId } });

try {
  const A = await seed("A");
  const B = await seed("B");

  // ─────────────────────────── [J] เข้าห้องเอง ───────────────────────────
  console.log("── J: joinChannel ──");
  {
    const r1 = await svc.joinChannel(A.tid, A.sys, A.priv, A.outsider);
    chk("J1", "ไม่ใช่สมาชิก เข้าห้อง PRIVATE ด้วย id = ปฏิเสธ (ไม่บอกว่ามีห้อง) ไม่มีแถวสมาชิก", !r1.ok && (await memberRows(A.priv, A.outsider)) === 0 && !JSON.stringify(r1).includes("Apriv"), "ปฏิเสธ", JSON.stringify(r1));
    const r2 = await svc.joinChannel(A.tid, A.sys, B.pub, A.outsider);
    chk("J2", "เข้าห้องของร้านอื่นด้วย tenantId/systemId ของร้านตัวเอง = ปฏิเสธ ไม่มีแถว", !r2.ok && (await memberRows(B.pub, A.outsider)) === 0, "ปฏิเสธ", JSON.stringify(r2));
    const r3 = await svc.joinChannel(A.tid, B.sys, B.pub, A.outsider);
    chk("J3", "เข้าห้องของร้านอื่นด้วย systemId ของร้านนั้นแต่ tenantId ตัวเอง = ปฏิเสธ ไม่มีแถว", !r3.ok && (await memberRows(B.pub, A.outsider)) === 0, "ปฏิเสธ", JSON.stringify(r3));
    const r4 = await svc.joinChannel(A.tid, A.sys, A.otherSys, A.outsider);
    chk("J4", "ห้องของระบบ MEETING อื่นในร้านเดียวกัน แต่ส่ง systemId ไม่ตรง = ปฏิเสธ", !r4.ok && (await memberRows(A.otherSys, A.outsider)) === 0, "ปฏิเสธ", JSON.stringify(r4));
    const r5 = await svc.joinChannel(A.tid, A.sys, A.archived, A.outsider);
    chk("J5", "ห้องที่เก็บถาวร = เข้าไม่ได้", !r5.ok && (await memberRows(A.archived, A.outsider)) === 0, "ปฏิเสธ", JSON.stringify(r5));
    const r6 = await svc.joinChannel(A.tid, A.sys, A.pub, A.outsider);
    chk("J6", "ห้อง PUBLIC ของร้าน/ระบบนี้ = เข้าได้ (positive control) · เป็นสมาชิก", r6.ok && (await isMember(A.pub, A.outsider)), "เข้าได้", JSON.stringify(r6));
    await prisma.meetingChannelMember.updateMany({ where: { channelId: A.pub, userId: A.outsider }, data: { leftAt: new Date() } });
    const r6b = await svc.joinChannel(A.tid, A.sys, A.pub, A.outsider);
    chk("J7", "ออกแล้วเข้าใหม่ (re-join) = ได้ · แถวเดิม (ไม่ซ้ำ)", r6b.ok && (await isMember(A.pub, A.outsider)) && (await memberRows(A.pub, A.outsider)) === 1, "ได้", JSON.stringify(r6b));
    const r7 = await svc.joinChannel(A.tid, A.sys2, A.otherSys, A.outsider);
    chk("J8", "ห้อง PUBLIC ของระบบที่ 2 ด้วย systemId ที่ถูก = เข้าได้ (positive control)", r7.ok && (await isMember(A.otherSys, A.outsider)), "เข้าได้", JSON.stringify(r7));
    // ensureWorkspace: สร้าง #general (ครั้งแรก) + พาเข้า · ครั้งถัดไป = ห้องเดิม พาคนใหม่เข้า
    const g1 = await svc.ensureWorkspace(A.tid, A.sys, A.owner);
    const g2 = await svc.ensureWorkspace(A.tid, A.sys, A.invitee);
    const gen = await prisma.meetingChannel.findUnique({ where: { id: g1.id } });
    chk("J9", "ensureWorkspace: สร้าง #general (PUBLIC · isDefault) + เจ้าของและคนถัดไปเป็นสมาชิก · ห้องเดียวกัน", g1.id === g2.id && gen?.isDefault === true && gen.kind === "PUBLIC" && (await isMember(g1.id, A.owner)) && (await isMember(g1.id, A.invitee)), "เข้าได้", JSON.stringify({ g1, g2 }));
    await prisma.meetingChannelMember.updateMany({ where: { channelId: g1.id, userId: A.invitee }, data: { leftAt: new Date() } });
    await svc.ensureWorkspace(A.tid, A.sys, A.invitee);
    chk("J10", "ensureWorkspace: สมาชิกที่ leftAt ใน #general ถูกพากลับเข้า (เหมือนเดิม)", await isMember(g1.id, A.invitee), "สมาชิก", "ไม่ใช่");
    // #general ที่เป็น PRIVATE (ข้อมูลเก่า/แก้มือ) — ensureWorkspace ยังพาเข้าได้ (ห้องรวมของทั้งทีม) แต่ self-join ตรงไม่ได้
    const gB = await svc.ensureWorkspace(B.tid, B.sys, B.owner);
    await prisma.meetingChannel.update({ where: { id: gB.id }, data: { kind: "PRIVATE" } });
    await svc.ensureWorkspace(B.tid, B.sys, B.invitee);
    const selfB = await svc.joinChannel(B.tid, B.sys, gB.id, B.outsider);
    chk("J11", "ensureWorkspace ไม่ผ่านด่าน self-join (#general ของ workspace = ทุกคนอยู่) · self-join ห้อง PRIVATE เดียวกัน = ปฏิเสธ", (await isMember(gB.id, B.invitee)) && !selfB.ok && !(await isMember(gB.id, B.outsider)), "ตามนั้น", JSON.stringify(selfB));
    await prisma.meetingChannel.update({ where: { id: gB.id }, data: { kind: "PUBLIC" } });
  }

  // ─────────────────────────── [T] อ่านเธรด ───────────────────────────
  console.log("── T: listThread ──");
  {
    const th = (channelId: string, threadParentId: string, viewerUserId: string, tenantId = A.tid, systemId = A.sys) =>
      svc.listThread({ tenantId, systemId, channelId, threadParentId, viewerUserId });
    const leaks = (r: Awaited<ReturnType<typeof th>>) => r.parent !== null || r.replies.length > 0;
    const t1 = await th(A.priv, A.privParent, A.outsider);
    chk("T1", "ไม่ใช่สมาชิก ขอเธรดของห้องส่วนตัว (ดูห้องนั้น) = ไม่พบ ไม่มีคำตอบ", !leaks(t1), "ไม่พบ", JSON.stringify(t1).slice(0, 200));
    const t2 = await th(A.pub, A.privParent, A.outsider);
    chk("T2", "ไม่ใช่สมาชิกห้องส่วนตัว ขอต้นเธรดห้องส่วนตัวขณะดูห้องสาธารณะที่ตัวเองอยู่ = ไม่พบ", (await isMember(A.pub, A.outsider)) && !leaks(t2), "ไม่พบ", JSON.stringify(t2).slice(0, 200));
    const t3 = await th(A.priv, A.privParent, A.owner);
    chk("T3", "สมาชิกห้องส่วนตัว = อ่านเธรดได้ (ต้นเธรด + คำตอบ) — positive control", t3.parent?.id === A.privParent && t3.replies.length === 1 && t3.replies[0]!.id === A.privReply, "อ่านได้", JSON.stringify(t3).slice(0, 200));
    const t4 = await th(A.pub2, A.pubParent, A.owner);
    chk("T4", "สมาชิกทั้งสองห้อง: ต้นเธรดของห้อง A ขอขณะดูห้อง B = ไม่พบ (ต้องเปิดจากห้องของมันเอง)", !leaks(t4), "ไม่พบ", JSON.stringify(t4).slice(0, 200));
    const t5 = await th(A.pub, A.pubParent, A.owner);
    chk("T5", "ห้องเดียวกัน = อ่านได้", t5.parent?.id === A.pubParent, "อ่านได้", JSON.stringify(t5).slice(0, 200));
    const t6 = await th(B.priv, B.privParent, B.owner, A.tid, A.sys);
    const t6b = await th(B.priv, B.privParent, B.owner, A.tid, B.sys);
    chk("T6", "ข้อความของร้าน B ผ่าน tenantId ของร้าน A = ไม่พบ (แม้ userId เป็นสมาชิกห้องนั้น)", !leaks(t6) && !leaks(t6b), "ไม่พบ", JSON.stringify([t6, t6b]).slice(0, 200));
    const nonMemberPub = await user("A-nonmember");
    await prisma.membership.create({ data: { userId: nonMemberPub, tenantId: A.tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date() } });
    const t7 = await th(A.pub, A.pubParent, nonMemberPub);
    chk("T7", "ห้องสาธารณะที่ยังไม่เข้าร่วม = ไม่พบเธรด (หน้าไม่แสดงข้อความห้องจนกว่าจะเข้าร่วม)", !leaks(t7), "ไม่พบ", JSON.stringify(t7).slice(0, 200));
    const t8 = await th(A.priv, A.privReply, A.owner);
    chk("T8", "id ของคำตอบ (ไม่ใช่ต้นเธรด) = ไม่พบ", !leaks(t8), "ไม่พบ", JSON.stringify(t8).slice(0, 200));
    const t9 = await th(A.pub, A.deletedParent, A.owner);
    chk("T9", "ต้นเธรดที่ถูกลบ = ยังเปิดได้ (หน้าแสดง 'ข้อความถูกลบ' แบบเดิม)", t9.parent?.id === A.deletedParent && t9.parent.deletedAt !== null, "เปิดได้", JSON.stringify(t9).slice(0, 200), "MINOR");
  }

  // ─────────────────────────── [P] โพสต์คำตอบ ───────────────────────────
  console.log("── P: postMessage ──");
  {
    const post = (channelId: string, threadParentId: string, body: string) =>
      svc.postMessage({ tenantId: A.tid, systemId: A.sys, channelId, authorUserId: A.owner, body, threadParentId });
    const rc = async (id: string) => (await prisma.meetingMessage.findFirst({ where: { id }, select: { replyCount: true } }))?.replyCount ?? -1;
    const count = (body: string) => prisma.meetingMessage.count({ where: { body } });
    const before = await rc(A.privParent);
    const p1 = await post(A.pub, A.privParent, "XCHAN-REPLY");
    chk("P1", "คำตอบในห้อง pub ที่ชี้ต้นเธรดของห้อง priv = ปฏิเสธ · ไม่มีแถว · replyCount ไม่เพิ่ม", !p1.ok && (await count("XCHAN-REPLY")) === 0 && (await rc(A.privParent)) === before, "ปฏิเสธ", JSON.stringify(p1));
    const bBefore = await rc(B.pubParent);
    const p2 = await post(A.pub, B.pubParent, "XTENANT-REPLY");
    chk("P2", "ต้นเธรดของร้านอื่น = ปฏิเสธ · replyCount ของร้านอื่นไม่เพิ่ม", !p2.ok && (await count("XTENANT-REPLY")) === 0 && (await rc(B.pubParent)) === bBefore, "ปฏิเสธ", JSON.stringify(p2));
    const p3 = await post(A.pub, A.deletedParent, "DELETED-REPLY");
    chk("P3", "ต้นเธรดที่ถูกลบ (ห้องเดียวกัน) = ยังตอบต่อได้แบบเดิม (หน้าเธรดยังเปิดและมีช่องพิมพ์ — คำตอบต้องไม่หายเงียบ)", p3.ok && (await count("DELETED-REPLY")) === 1, "ตอบได้", JSON.stringify(p3));
    const p4 = await post(A.priv, A.privReply, "NESTED-REPLY");
    chk("P4", "ชี้คำตอบเป็นต้นเธรด (ซ้อนชั้น) = ปฏิเสธ", !p4.ok && (await count("NESTED-REPLY")) === 0, "ปฏิเสธ", JSON.stringify(p4));
    const p5 = await post(A.pub, "no-such-id", "GHOST-REPLY");
    chk("P5", "ต้นเธรดที่ไม่มีอยู่ = ปฏิเสธ (ไม่ throw)", !p5.ok && (await count("GHOST-REPLY")) === 0, "ปฏิเสธ", JSON.stringify(p5));
    const p6 = await post(A.pub, A.pubParent, "OK-REPLY");
    chk("P6", "ต้นเธรดห้องเดียวกัน = โพสต์ได้ · replyCount +1 (positive control)", p6.ok && (await count("OK-REPLY")) === 1 && (await rc(A.pubParent)) === 1, "ได้", JSON.stringify(p6));
    const p7 = await svc.postMessage({ tenantId: A.tid, systemId: A.sys, channelId: A.pub, authorUserId: A.owner, body: "TOP-LEVEL" });
    chk("P7", "ข้อความหลัก (ไม่มีต้นเธรด) = โพสต์ได้เหมือนเดิม", p7.ok && (await count("TOP-LEVEL")) === 1, "ได้", JSON.stringify(p7));
  }

  // ─────────────────────────── [I] เชิญเข้าห้อง ───────────────────────────
  console.log("── I: addChannelMember ──");
  {
    // ผู้เชิญที่เป็นแอดมินห้องของร้าน B อยู่แล้ว (userId เดียวกันเป็นสมาชิกได้หลายร้าน) — แต่สั่งจาก session ของร้าน A
    await prisma.membership.create({ data: { userId: A.owner, tenantId: B.tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date() } });
    await prisma.meetingChannelMember.create({ data: { tenantId: B.tid, systemId: B.sys, channelId: B.priv, userId: A.owner, isAdmin: true } });
    await prisma.membership.create({ data: { userId: A.invitee, tenantId: B.tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date() } });
    const i1 = await svc.addChannelMember(A.tid, B.sys, B.priv, A.owner, A.invitee);
    chk("I1", "เชิญเข้าห้องของร้านอื่นด้วย tenantId ของ session ร้าน A = ปฏิเสธ ไม่มีแถวสมาชิก", !i1.ok && (await memberRows(B.priv, A.invitee)) === 0, "ปฏิเสธ", JSON.stringify(i1));
    const i2 = await svc.addChannelMember(A.tid, A.sys, A.priv, A.owner, A.invitee);
    chk("I2", "แอดมินห้องเชิญพนักงานร้านเดียวกัน = ได้ (positive control)", i2.ok && (await isMember(A.priv, A.invitee)), "ได้", JSON.stringify(i2));
    const i3 = await svc.addChannelMember(A.tid, A.sys, A.priv, A.owner, B.outsider);
    chk("I3", "เชิญคนที่ไม่ใช่พนักงานของร้าน = ปฏิเสธ (เดิม)", !i3.ok && (await memberRows(A.priv, B.outsider)) === 0, "ปฏิเสธ", JSON.stringify(i3));
    const i4 = await svc.addChannelMember(A.tid, A.sys, A.priv, A.outsider, A.outsider);
    chk("I4", "คนนอกห้องเชิญตัวเองเข้าห้องส่วนตัว = ปฏิเสธ (เดิม)", !i4.ok && (await memberRows(A.priv, A.outsider)) === 0, "ปฏิเสธ", JSON.stringify(i4));
  }

  // ─────────────────────────── [E] action อื่นในกลุ่มเดียวกัน ───────────────────────────
  console.log("── E: create · leave · archive · edit · delete ──");
  {
    const c1 = await svc.createChannel({ tenantId: A.tid, systemId: B.sys, name: "general", kind: "PUBLIC", createdByUserId: A.owner });
    chk("E1", "สร้างห้องลง systemId ของร้านอื่น (ชื่อชน #general ของเขาได้) = ปฏิเสธ ไม่มีแถว", !c1.ok && (await prisma.meetingChannel.count({ where: { systemId: B.sys, tenantId: A.tid } })) === 0, "ปฏิเสธ", JSON.stringify(c1));
    const c2 = await svc.createChannel({ tenantId: A.tid, systemId: A.sys, name: "qc-new", kind: "PRIVATE", createdByUserId: A.owner });
    chk("E2", "สร้างห้องในระบบของร้านตัวเอง = ได้ · ผู้สร้างเป็นแอดมิน (positive control)", c2.ok && (await prisma.meetingChannelMember.findFirst({ where: { channelId: c2.ok ? c2.id : "", userId: A.owner } }))?.isAdmin === true, "ได้", JSON.stringify(c2));
    // ห้องร้าน B ที่ A.owner เป็นสมาชิก (จาก [I]) — ออก/เก็บถาวรด้วย tenantId ของร้าน A = ไม่พบ ไม่เปลี่ยน
    const l1 = await svc.leaveChannel(A.tid, B.sys, B.priv, A.owner);
    chk("E3", "leaveChannel ห้องร้านอื่นด้วย tenantId ร้าน A = ไม่พบ · ยังเป็นสมาชิก", !l1.ok && (await isMember(B.priv, A.owner)), "ไม่พบ", JSON.stringify(l1), "MAJOR");
    const a1 = await svc.archiveChannel(A.tid, B.sys, B.priv, A.owner);
    chk("E4", "archiveChannel ห้องร้านอื่นด้วย tenantId ร้าน A = ไม่พบ · ไม่ถูกเก็บถาวร", !a1.ok && (await prisma.meetingChannel.findUnique({ where: { id: B.priv } }))?.archivedAt === null, "ไม่พบ", JSON.stringify(a1));
    const a2 = await svc.archiveChannel(A.tid, A.sys, A.pub2, A.outsider);
    chk("E5", "archiveChannel โดยคนที่ไม่อยู่ในห้อง = ปฏิเสธ (เดิมตรวจที่ action)", !a2.ok && (await prisma.meetingChannel.findUnique({ where: { id: A.pub2 } }))?.archivedAt === null, "ปฏิเสธ", JSON.stringify(a2));
    const a3 = await svc.archiveChannel(A.tid, A.sys, A.pub2, A.owner);
    chk("E6", "archiveChannel โดยสมาชิกห้อง = ได้ (positive control)", a3.ok && (await prisma.meetingChannel.findUnique({ where: { id: A.pub2 } }))?.archivedAt !== null, "ได้", JSON.stringify(a3));
    const l2 = await svc.leaveChannel(A.tid, A.sys, A.pub, A.outsider);
    chk("E7", "leaveChannel ห้องตัวเองในร้านตัวเอง = ได้ (positive control)", l2.ok && !(await isMember(A.pub, A.outsider)), "ได้", JSON.stringify(l2));
    // ข้อความของ A.owner ในร้าน B
    const bMsg = await prisma.meetingMessage.create({ data: { tenantId: B.tid, systemId: B.sys, channelId: B.priv, authorUserId: A.owner, body: "B-OWN-MSG" } });
    const e1 = await svc.editMessage({ tenantId: A.tid, systemId: B.sys, messageId: bMsg.id, userId: A.owner, body: "EDITED-X" });
    const d1 = await svc.deleteMessage({ tenantId: A.tid, systemId: B.sys, messageId: bMsg.id, userId: A.owner });
    const bNow = await prisma.meetingMessage.findUnique({ where: { id: bMsg.id } });
    chk("E8", "edit/delete ข้อความของร้านอื่นด้วย tenantId ร้าน A = ไม่พบ · ไม่เปลี่ยน", !e1.ok && !d1.ok && bNow?.body === "B-OWN-MSG" && bNow.deletedAt === null, "ไม่พบ", JSON.stringify({ e1, d1 }), "MAJOR");
    const aMsg = await prisma.meetingMessage.findFirst({ where: { body: "TOP-LEVEL" } });
    const e2 = await svc.editMessage({ tenantId: A.tid, systemId: A.sys, messageId: aMsg!.id, userId: A.owner, body: "TOP-LEVEL-EDITED" });
    const e3 = await svc.editMessage({ tenantId: A.tid, systemId: A.sys, messageId: aMsg!.id, userId: A.invitee, body: "HIJACK" });
    const d2 = await svc.deleteMessage({ tenantId: A.tid, systemId: A.sys, messageId: aMsg!.id, userId: A.owner });
    const aNow = await prisma.meetingMessage.findUnique({ where: { id: aMsg!.id } });
    chk("E9", "edit/delete ข้อความตัวเองในร้านตัวเอง = ได้ · คนอื่นแก้ = ปฏิเสธ (เดิม)", e2.ok && !e3.ok && d2.ok && aNow?.body === "TOP-LEVEL-EDITED" && aNow.deletedAt !== null, "ตามนั้น", JSON.stringify({ e2, e3, d2 }));
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, "จบ", e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 800)}` : String(e));
} finally {
  const models = ["meetingMessage", "meetingChannelMember", "meetingChannel", "appSystem", "membership"];
  const PX = prisma as unknown as Record<string, { deleteMany?: (a: unknown) => Promise<unknown> }>;
  for (let round = 0; round < 3; round++) {
    for (const tid of created.tenants) {
      for (const m of models) {
        try {
          // ข้อความ: คำตอบก่อนต้นเธรด (FK threadParentId)
          if (m === "meetingMessage") await prisma.meetingMessage.deleteMany({ where: { tenantId: tid, threadParentId: { not: null } } });
          await PX[m]?.deleteMany?.({ where: { tenantId: tid } });
        } catch {
          /* ลำดับ FK — รอบถัดไปเก็บ */
        }
      }
    }
  }
  const left: string[] = [];
  for (const tid of created.tenants) {
    try {
      await prisma.tenant.delete({ where: { id: tid } });
    } catch (e) {
      left.push(`${tid}: ${(e as Error).message.slice(0, 160)}`);
    }
  }
  try {
    await prisma.user.deleteMany({ where: { id: { in: created.users } } });
  } catch (e) {
    left.push(`users: ${(e as Error).message.slice(0, 160)}`);
  }
  chk("CLEANUP", "ลบร้าน/ผู้ใช้ทดสอบครบ", left.length === 0, "0", left.join(" | "), "MAJOR");
  await prisma.$disconnect();
}

const failed = cks.filter((c) => !c.ok);
const bySev = (s: Sev) => failed.filter((c) => c.sev === s).length;
console.log(`\n===== QC meeting access =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${bySev("CRITICAL")} · MAJOR ${bySev("MAJOR")} · MINOR ${bySev("MINOR")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(bySev("CRITICAL") > 0 || bySev("MAJOR") > 0 ? 1 : 0);
