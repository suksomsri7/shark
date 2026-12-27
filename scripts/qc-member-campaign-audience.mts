// QC — กลุ่มเป้าหมายของแคมเปญหลังแก้ (ฐาน QC จริง · ร้าน siam-dive-member-qc)
//   แก้แคมเปญผ่าน REST จริง (คีย์จริง · ในโปรเซส) → งานตามเวลาจริง `sendDueCampaigns` → รายชื่อผู้รับที่งานนั้นบันทึก
//   🔴 ไม่มีข้อความออกจริง: ทุกใบใช้ช่องทาง push และตรวจก่อนทุกครั้งว่า "จะส่งจริง" = 0 คน (ไม่มีใครลงเครื่อง) — ทั้งกลุ่มถูกบันทึกเป็น "ข้าม"
//   🔴 งานตามเวลาทำทุกร้านในฐาน ⇒ ใบของชุดนี้ถูกตั้งเวลาเป็นปี 1990 แล้วเรียกงานที่ "ตอนนี้ = ปี 1990": ใบของชุดอื่น/ร้านอื่นยังไม่ถึงเวลา
//   สร้างและลบของตัวเองทั้งหมด (รันซ้ำได้)
// requires: member-seed
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { readFileSync } from "node:fs";
const { prisma } = await import("@/lib/core/db");
const mq = (await import("./member-qc-env.mts" as string)) as { MQC: Any; resolveMemberScope: (p: Any) => Promise<{ tenantId: string; systemId: string } | null> };
const cks: { id: string; ok: boolean; sev: string }[] = [];
const chk = (id: string, n: string, ok: unknown, a: string) => { cks.push({ id, ok: !!ok, sev: "CRITICAL" }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${a}`}`); };
const P = prisma as Any, tag = `QCAUD-${Date.now().toString(36)}`;
const made = { campaigns: [] as string[], segments: [] as string[], keys: [] as string[], customers: [] as string[], templates: [] as string[] };
let tid = "";
const j = (x: Any) => JSON.stringify(x);
try {
  const scope = await mq.resolveMemberScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed");
  tid = scope.tenantId; const SYS = scope.systemId;
  const E = JSON.parse(readFileSync(mq.MQC.expectedPath, "utf8"));
  const MKT = (await import("@/lib/modules/marketing" as string)) as Any;
  const { createCampaign } = (await import("@/lib/modules/marketing/service" as string)) as Any;
  const { matchesSegment } = (await import("@/lib/modules/marketing/rules" as string)) as Any;
  const S = (await import("@/lib/modules/member/segments" as string)) as Any;
  const { dispatch } = (await import("@/lib/modules/member/api/dispatch" as string)) as Any;
  const { runMemberTool } = (await import("@/lib/modules/member/api/tools" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any, { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const mm = (await prisma.membership.findFirst({ where: { tenantId: tid, userId: E.users.owner.userId } }))! as Any;
  const owner = { userId: E.users.owner.userId as string, role: mm.role, unitAccess: mm.unitAccess, permissions: mm.permissions };
  const mctx = { tenantId: tid, systemId: SYS, actorUserId: owner.userId };
  const ctx = await MKT.resolveCampaignCtx(tid, SYS, owner.userId, { create: true });
  const k = await ak.createApiKey({ tenantId: tid }, tag, { scopes: expandBundles(["member-admin"]), systemId: SYS });
  made.keys.push(k.id);
  const rest = async (method: string, path: string[], body: Any): Promise<{ status: number; body: Any }> => {
    const r: Response = await dispatch(method, new Request(`http://qc.local/api/v1/member/${path.join("/")}`, { method, headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", "idempotency-key": `${tag}-${Math.random().toString(36).slice(2)}` }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }), { path });
    const out: Any = await r.json().catch(() => null);
    return { status: r.status, body: out?.data ?? out };
  };
  const row = (id: string) => P.mktCampaign.findUnique({ where: { id } });
  const FUTURE = new Date(Date.now() + 400 * 86_400_000), content = { push: { title: "ทดสอบ", body: "ข้อความทดสอบ {ชื่อ}" } };

  // เก็บของค้างจากรอบก่อนที่ถูกตัดกลางคัน (ชื่อขึ้นต้นด้วยป้ายของชุดนี้เท่านั้น)
  const stale = (await P.mktCampaign.findMany({ where: { tenantId: tid, name: { startsWith: "QCAUD-" } }, select: { id: true } })).map((c: Any) => c.id);
  if (stale.length) { await P.mktRecipient.deleteMany({ where: { campaignId: { in: stale } } }); await P.mktCampaign.deleteMany({ where: { id: { in: stale } } }); console.log(`    ลบแคมเปญค้างของชุดนี้ ${stale.length} ใบ`); }
  await P.memberSegment.deleteMany({ where: { tenantId: tid, name: { startsWith: "QCAUD-" } } });
  await P.customer.deleteMany({ where: { tenantId: tid, name: { startsWith: "QCAUD-" } } });
  // สมาชิกของชุดนี้ที่ไม่มีความเคลื่อนไหวมานาน ⇒ กติกา "ไม่มาเกิน N วัน" ของใบรุ่นแรกแบ่งกลุ่มได้แน่นอนไม่ว่าฐานจะ seed เมื่อไร
  for (let i = 0; i < 2; i++) made.customers.push((await P.customer.create({ data: { tenantId: tid, memberSystemId: SYS, name: `${tag} ไม่มานาน ${i}`, updatedAt: new Date(Date.now() - 4000 * 86_400_000) } })).id);

  // ── คนในร้าน และผู้รับที่ควรได้ (คำนวณจากตารางสมาชิกตรง ๆ ไม่ผ่านโค้ดที่ตรวจ) ──
  const all: Any[] = await prisma.customer.findMany({ where: { tenantId: tid, memberSystemId: SYS, status: { not: "MERGED" as Any } }, orderBy: { id: "asc" } });
  const ids = (f: (c: Any) => boolean) => all.filter(f).map((c) => c.id).sort();
  const golds = all.filter((c) => c.tier === "GOLD").map((c) => c.totalSpentSatang).sort((a, b) => a - b), rule = { tier: "GOLD", minSpentSatang: golds[Math.floor(golds.length / 2)] };
  const spent = all.map((c) => c.totalSpentSatang).sort((a, b) => a - b), rule2 = { minSpentSatang: spent[Math.floor(spent.length / 2)] };
  const unitDef = (u: string) => ({ groups: [{ conditions: [{ field: "unit", op: "in", value: [u] }] }] });
  const v1 = (r: Any) => ids((c) => matchesSegment({ tier: c.tier, totalSpentSatang: c.totalSpentSatang, lastVisitAt: c.updatedAt }, r, new Date()));
  const patong = ids((c) => c.homeUnitId === E.units.patong), kata = ids((c) => c.homeUnitId === E.units.kata), everyone = ids(() => true);
  const proper = (x: string[]) => x.length > 0 && x.length < everyone.length;
  chk("CA.0", `ข้อมูลตั้งต้นวัดได้: ทุกคน ${everyone.length} · ป่าตอง ${patong.length} · กะตะ ${kata.length} · รุ่นแรก ${v1(rule).length}/${v1(rule2).length} (แต่ละกลุ่มไม่ว่างและน้อยกว่าทุกคน)`, [patong, kata, v1(rule), v1(rule2)].every(proper), j([patong.length, kata.length, v1(rule).length, v1(rule2).length]));

  const seg = await S.saveSegment(mctx, owner, { name: `${tag} กลุ่ม`, definition: unitDef(E.units.patong), scope: "TEAM" });
  made.segments.push(seg.id);
  const create = async (x: Any): Promise<string> => { const r = await rest("POST", ["campaigns"], { name: `${tag} เดิม`, channels: ["PUSH"], content, scheduledAt: FUTURE.toISOString(), ...x }); if (!r.body?.id) throw new Error(`สร้างแคมเปญไม่ได้ ${j(r)}`); made.campaigns.push(r.body.id); return r.body.id; };
  /** ใบรุ่นแรก: ผ่านบริการรุ่นแรกจริง (ตัวเดียวกับหน้าเว็บ/AI เดิม) แล้วตั้งเวลา */
  const old = async (segment: Any, at: Date | null = FUTURE): Promise<string> => { const { id } = await createCampaign({ tenantId: tid, systemId: ctx.systemId }, { name: `${tag} รุ่นแรก`, channel: "PUSH", message: "ข้อความรุ่นแรก", segment, memberSystemId: SYS }); made.campaigns.push(id); if (at) await P.mktCampaign.update({ where: { id }, data: { status: "SCHEDULED", scheduledAt: at } }); return id; };
  /** งานตามเวลาจริง → รายชื่อผู้รับที่บันทึก */
  let slot = 0;
  const cronRecipients = async (id: string): Promise<string[] | string> => {
    const before = await row(id);
    if (before.status !== "SCHEDULED") return `ไม่ได้ตั้งเวลา (${before.status})`;
    const pv = await MKT.previewCampaign(ctx, owner, id);
    if (pv.willSend !== 0) throw new Error(`หยุด: ใบนี้จะส่งข้อความจริง ${pv.willSend} คน`);
    const at = new Date(Date.UTC(1990, 0, 1 + slot++));
    await P.mktCampaign.update({ where: { id }, data: { scheduledAt: at } });
    const r = await MKT.sendDueCampaigns({ now: new Date(at.getTime() + 60_000) });
    const recs = await P.mktRecipient.findMany({ where: { campaignId: id }, select: { customerId: true, status: true } });
    if (recs.some((x: Any) => x.status === "SENT")) throw new Error("มีข้อความออกจริง");
    return r.campaigns === 1 ? recs.map((x: Any) => x.customerId).sort() : `งานตามเวลาไม่ได้ทำใบนี้ ${j(r)}`;
  };
  const same = (a: Any, b: string[]) => j(a) === j(b), size = (a: Any) => (Array.isArray(a) ? `${a.length} คน` : String(a));

  // ═══ CA.1 — แก้ชื่ออย่างเดียว: ผู้รับชุดเดิม ═══
  const own = await create({ definition: unitDef(E.units.kata) }), bound = await create({ segmentId: seg.id });
  await S.saveSegment(mctx, owner, { id: seg.id, name: `${tag} กลุ่ม`, definition: unitDef(E.units.kata), scope: "TEAM" }); // กลุ่มถูกแก้หลังแช่แข็งลงแคมเปญ
  const FORMS: [string, string, string[], Any][] = [
    ["เงื่อนไขเอง", own, kata, { name: `${tag} ใหม่` }], ["ผูกกลุ่ม (กลุ่มถูกแก้ภายหลัง)", bound, patong, { name: `${tag} ใหม่` }],
    ["รุ่นแรก ระดับ+ยอดซื้อ", await old(rule), v1(rule), { name: `${tag} ใหม่` }], ["รุ่นแรก ยอดซื้อ", await old(rule2), v1(rule2), { name: `${tag} ใหม่` }], ["รุ่นแรก แก้ข้อความ+ช่องทาง", await old(rule), v1(rule), { channels: ["PUSH"], content }],
  ];
  const bad1: string[] = [];
  for (const [label, id, want, body] of FORMS) {
    const card = await runMemberTool({ tenantId: tid, systemId: SYS, userId: owner.userId, role: owner.role, unitAccess: owner.unitAccess, permissions: owner.permissions }, "campaign_update", { campaignId: id, ...body });
    console.log(`    [การ์ด ${label}]\n      ${String(card.summary ?? card.error).split("\n").join("\n      ")}`);
    const r = await rest("PATCH", ["campaigns", id], body), c = await row(id), kept = c.scheduledAt?.getTime() === FUTURE.getTime();
    const got = await cronRecipients(id);
    console.log(`    ${label}: PATCH ${r.status} · ผู้รับ ${want.length} คน → ${size(got)}`);
    if (r.status !== 200 || !kept || !same(got, want)) bad1.push(`${label}: PATCH ${r.status} ${r.body?.error?.message_th ?? ""} · ควรได้ ${want.length} คน งานตามเวลาจะส่ง ${size(got)}${same(got, everyone) ? " (สมาชิกทุกคน)" : ""}`);
  }
  chk("CA.1", "PATCH ที่ไม่ส่งกลุ่มมา (5 ใบ: เงื่อนไขเอง · ผูกกลุ่ม · รุ่นแรก): เวลาเดิม และผู้รับที่งานตามเวลาใช้เป็นชุดเดิม", bad1.length === 0, bad1.join(" ‖ "));
  const plain = await old(rule, null), pvOld = await MKT.previewCampaign(ctx, owner, plain);
  chk("CA.2", "ใบรุ่นแรกที่ยังไม่เคยแก้: พรีวิวนับกลุ่มที่บันทึกไว้", pvOld.audience === v1(rule).length, `${pvOld.audience} ควรเป็น ${v1(rule).length}`);

  // ═══ CA.3 — ส่งกลุ่มมา ═══
  const swap = await create({ segmentId: seg.id }), toSeg = await create({ definition: unitDef(E.units.patong) }), toAll = await create({ segmentId: seg.id }), two = await create({ definition: unitDef(E.units.patong) });
  const r3 = [await rest("PATCH", ["campaigns", swap], { definition: unitDef(E.units.patong) }), await rest("PATCH", ["campaigns", toSeg], { segmentId: seg.id }), await rest("PATCH", ["campaigns", toAll], { segmentId: null }), await rest("PATCH", ["campaigns", two], { segmentId: seg.id, definition: unitDef(E.units.kata) })];
  const bind = await Promise.all([swap, toSeg, toAll, two].map(async (id) => (await row(id)).segmentId)), got3 = [await cronRecipients(swap), await cronRecipients(toSeg), await cronRecipients(toAll), await cronRecipients(two)];
  console.log(`    definition ใหม่ ${size(got3[0])} · segmentId ใหม่ ${size(got3[1])} · segmentId:null ${size(got3[2])} · ส่งทั้งคู่ ${r3[3]!.status} ${r3[3]!.body?.error?.message_th ?? ""}`);
  chk("CA.3", "definition ใหม่ให้ใบผูกกลุ่ม = ใช้ definition เลิกผูก · segmentId ใหม่ = ผูกกลุ่มนั้น · null = ทุกคน", r3.slice(0, 3).every((r) => r.status === 200) && j(bind.slice(0, 3)) === j([null, seg.id, null]) && same(got3[0], patong) && same(got3[1], kata) && same(got3[2], everyone), j({ status: r3.map((r) => r.status), bind, got: got3.map(size) }));
  chk("CA.4", "ส่งทั้งคู่ = 422 ใบเดิมไม่ถูกแตะ", r3[3]!.status === 422 && bind[3] === null && same(got3[3], patong), j({ status: r3[3]!.status, bind: bind[3], got: size(got3[3]) }));

  // ═══ CA.5 — เวลาส่งเดิมผ่านไปแล้ว ═══
  const past = new Date(Date.now() - 30 * 86_400_000), late = [await create({ definition: unitDef(E.units.kata) }), await old(rule, past)];
  await P.mktCampaign.update({ where: { id: late[0] }, data: { scheduledAt: past } });
  const r5 = [await rest("PATCH", ["campaigns", late[0]!], { name: `${tag} เลย` }), await rest("PATCH", ["campaigns", late[1]!], { name: `${tag} เลย` })], c5 = await Promise.all(late.map(row));
  console.log(`    คำตอบ ${j(r5.map((r) => r.body))}`);
  chk("CA.5", "เวลาส่งเดิมผ่านไปแล้ว ไม่ได้ส่งเวลาใหม่ = กลับเป็นร่าง ล้างเวลา คำตอบบอกเหตุ (รวมใบรุ่นแรก)", r5.every((r) => r.status === 200 && /กลับเป็นร่าง/.test(r.body?.note ?? "")) && c5.every((c) => c.status === "DRAFT" && c.scheduledAt === null), j(c5.map((c) => [c.status, c.scheduledAt])));
  // ═══ CA.7 — ใบรุ่นแรก ═══
  const V1 = (await import("@/lib/modules/marketing/service" as string)) as Any, v1ctx = { tenantId: tid, systemId: ctx.systemId };
  const recs = (id: string) => P.mktRecipient.findMany({ where: { campaignId: id }, select: { customerId: true, status: true, sentAt: true }, orderBy: { customerId: "asc" } });
  const outbox = (id: string) => P.outboxEvent.count({ where: { tenantId: tid, type: "campaign.sent", idempotencyKey: { startsWith: `campaign.sent#${id}#` } } });
  const quiet = async (id: string) => { const n = await MKT.previewCampaign(ctx, owner, id).then((v: Any) => v.willSend, () => 0); if (n !== 0) throw new Error(`หยุด: ใบนี้จะส่งข้อความจริง ${n} คน`); };
  const pressSend = async (id: string) => { await quiet(id); return rest("POST", ["campaigns", id, "send"], { confirm: true, reason: "ข้อสอบชุดกลุ่มเป้าหมาย" }); };
  const old1 = await old(rule, null), old2 = await old(rule, null), old3 = await old(rule, null), bad7: string[] = [];
  await V1.sendCampaign(v1ctx, old1); // ปุ่มส่งของเว็บรุ่นแรก: บันทึกอย่างเดียว
  const p2 = await rest("PATCH", ["campaigns", old2], { name: `${tag} แก้แล้ว` }); await V1.sendCampaign(v1ctx, old2);
  for (const [k, id] of [["ส่งแล้วรุ่นแรก", old1], ["แก้แล้วกดส่งบนเว็บรุ่นแรก", old2], ["ร่างรุ่นแรก", old3]] as [string, string][]) {
    const b = await recs(id), st = (await row(id)).status, r = await pressSend(id), a = await recs(id), ev = await outbox(id);
    console.log(`    [${k}] สถานะ ${st} ผู้รับ ${b.length} → POST send ${r.status} ${r.body?.error?.message_th ?? j(r.body)}`);
    if (![409, 422].includes(r.status) || j(a) !== j(b) || ev !== 0 || (await row(id)).status !== st) bad7.push(`${k}: ${r.status} ${j(r.body)} ผู้รับ ${j(a.reduce((m: Any, x: Any) => ({ ...m, [x.status]: (m[x.status] ?? 0) + 1 }), {}))}`);
  }
  const p3 = await rest("PATCH", ["campaigns", old3], { name: `${tag} พร้อมส่ง` }), s3 = await pressSend(old3);
  chk("CA.7", "ใบรุ่นแรก (ส่งแล้ว · แก้แล้วถูกกดส่งบนเว็บรุ่นแรก · ร่างที่ยังไม่บันทึกใหม่): POST send ถูกปฏิเสธ แถวผู้รับไม่เปลี่ยน ไม่มีเหตุการณ์ส่ง · แก้แล้วส่งได้", bad7.length === 0 && p2.status === 200 && p3.status === 200 && s3.status === 200 && same((await recs(old3)).map((x: Any) => x.customerId), v1(rule)), `${bad7.join(" ‖ ")} · ${p3.status}/${s3.status} ${j(s3.body)}`);
  const idle = { inactiveDays: 3000 }, idleId = await old(idle), pIdle = await rest("PATCH", ["campaigns", idleId], { name: `${tag} ไม่มานาน` }), gotIdle = await cronRecipients(idleId);
  chk("CA.8", `ใบรุ่นแรก "ไม่มาเกิน N วัน" บนฐานจริง: ผู้รับ ${v1(idle).length} คนตามกติการุ่นแรก`, pIdle.status === 200 && proper(v1(idle)) && same(gotIdle, v1(idle)), size(gotIdle));

  // ═══ CA.9 — ชนกับงานตามเวลา ═══
  const due9 = async (n: number) => { const ids = await Promise.all(Array.from({ length: n }, () => create({ definition: unitDef(E.units.kata) }))); const base = Date.UTC(1991, 0, 1 + slot++ * 2); for (const [i, id] of ids.entries()) { await quiet(id); await P.mktCampaign.update({ where: { id }, data: { scheduledAt: new Date(base + i * 60_000) } }); } return { ids, now: new Date(base + 3_600_000) }; };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const line9 = await due9(3), [first, edited, cancelled] = line9.ids as [string, string, string];
  let run9: Promise<Any> | null = null, act9: number[] = [];
  // ล็อกใบแรกไว้ ⇒ งานตามเวลาดึงรายการ 3 ใบแล้วค้างที่ใบแรก ระหว่างนั้นคนแก้ใบที่สองและยกเลิกใบที่สาม
  await prisma.$transaction(async (tx: Any) => {
    await tx.$queryRaw`SELECT "id" FROM "MktCampaign" WHERE "id" = ${first} FOR UPDATE`;
    run9 = MKT.sendDueCampaigns({ now: line9.now });
    await wait(4000);
    act9 = [(await rest("PATCH", ["campaigns", edited], { name: `${tag} แก้ทัน` })).status, (await rest("POST", ["campaigns", cancelled, "cancel"], {})).status];
  }, { timeout: 60_000, maxWait: 20_000 });
  const got9 = await run9!, st9 = await Promise.all(line9.ids.map(async (id) => [(await row(id)).status, (await recs(id)).length]));
  console.log(`    แก้/ยกเลิก ${j(act9)} · งานตามเวลา ${j(got9)} · ใบ ${j(st9)}`);
  chk("CA.9", "แก้/ยกเลิกหลังใบถูกดึงรายการแต่ก่อนถึงคิว = ไม่ส่งใคร สถานะตามที่คนสั่ง (ใบแรกที่ไม่ถูกแตะส่งครบ)", j(act9) === "[200,200]" && got9.campaigns === 1 && j(st9) === j([["SENT", kata.length], ["DRAFT", 0], ["CANCELLED", 0]]), j([act9, got9, st9]));
  const dbl = await due9(1), r2x = await Promise.all([MKT.sendDueCampaigns({ now: dbl.now }), MKT.sendDueCampaigns({ now: dbl.now })]), rec2 = await recs(dbl.ids[0]!);
  chk("CA.10", "งานตามเวลาสองรอบซ้อน: ใบเดียวกันทำครั้งเดียว", r2x[0].campaigns + r2x[1].campaigns === 1 && same(rec2.map((x: Any) => x.customerId), kata) && (await row(dbl.ids[0]!)).status === "SENT", j([r2x, rec2.length]));
  // กดส่งซ้อนสองครั้งพร้อมแนบ voucher — ตัวส่งจำลอง (ไม่มีข้อความจริง) · ทุกคนได้ไม่เกินหนึ่งฉบับ หนึ่งใบ
  const V = (await import("@/lib/modules/voucher" as string)) as Any, tpl = await V.createTemplate(mctx, owner, { name: `${tag} ฿50`, kind: "FIXED", value: 5_000, config: { stackWithCoupon: true, unitIds: [] }, validDays: 30, origin: "CAMPAIGN" });
  made.templates.push(tpl.id);
  const vId = await create({ definition: unitDef(E.units.patong), channels: ["LINE"], content: { line: "ทดสอบ {voucher}" }, attachVoucherTemplateId: tpl.id, scheduledAt: null }), calls: string[] = [], never = async () => { throw new Error("ห้ามออกช่องอื่น"); };
  const deps = { line: async (q: Any) => { calls.push(q.customerId); await wait(20); return { ok: true }; }, email: never, sms: never, push: never };
  const race = await Promise.all([0, 1].map(() => MKT.sendCampaignV2(ctx, owner, vId, { deps }).then((v: Any) => `ส่ง ${v.sent}`, (e: Any) => `ปฏิเสธ ${e.message}`)));
  const vs = await P.voucher.findMany({ where: { tenantId: tid, origin: "CAMPAIGN", originRef: { path: ["campaignId"], equals: vId } }, select: { customerId: true } });
  console.log(`    กดส่งซ้อน ${j(race)} · ตัวส่งจำลองถูกเรียก ${calls.length} ครั้ง ${new Set(calls).size} คน · voucher ${vs.length} ใบ`);
  chk("CA.11", "กดส่งซ้อนสองครั้ง: รอบเดียวส่ง อีกรอบถูกปฏิเสธ · คนละหนึ่งฉบับ หนึ่ง voucher", calls.length > 0 && new Set(calls).size === calls.length && race.filter((x) => x.startsWith("ปฏิเสธ")).length === 1 && vs.length === calls.length && new Set(vs.map((v: Any) => v.customerId)).size === vs.length, j([race, calls.length, vs.length]));
  await P.mktRecipient.updateMany({ where: { campaignId: vId, status: "SENT" }, data: { status: "SKIPPED" } }); // ตัวส่งจำลอง ไม่ใช่ข้อความจริง (CA.6 นับเฉพาะของจริง)

  // ═══ CA.12 — กลุ่มที่อ่านไม่ออก/ใช้ไม่ได้ ═══
  const NOPE = { groups: [{ conditions: [{ field: "nope", op: "eq", value: 1 }] }] }, bad12: string[] = [];
  for (const [k, frozen] of [["tags", { tags: ["VIP"] }], ["null", null], ["กลุ่มไม่มีเงื่อนไข", { segmentId: "x", name: "VIP", definition: null }], ["เงื่อนไขใช้ไม่ได้", { definition: NOPE }]] as [string, Any][]) {
    const id = await create({ definition: unitDef(E.units.kata) });
    await prisma.$executeRaw`UPDATE "MktCampaign" SET "segmentJson" = ${JSON.stringify(frozen)}::jsonb WHERE "id" = ${id}`;
    const card = await runMemberTool({ tenantId: tid, systemId: SYS, userId: owner.userId, role: owner.role, unitAccess: owner.unitAccess, permissions: owner.permissions }, "campaign_update", { campaignId: id, name: `${tag} x` }), view = await rest("GET", ["campaigns", id], undefined), p = await rest("PATCH", ["campaigns", id], { name: `${tag} x` });
    await quiet(id);
    const at = new Date(Date.UTC(1995, 0, 1 + slot++)); await P.mktCampaign.update({ where: { id }, data: { scheduledAt: at } });
    const r = await MKT.sendDueCampaigns({ now: new Date(at.getTime() + 60_000) }), c = await row(id), n = (await recs(id)).length;
    const ops = await P.opsEvent.count({ where: { tenantId: tid, detail: { contains: id } } }), told = await P.appNotification.findMany({ where: { tenantId: tid, title: { contains: c.name } }, select: { title: true, body: true }, orderBy: { createdAt: "desc" }, take: 1 });
    console.log(`    [${k}] GET ${j(view.body?.audience)} · PATCH {name} ${p.status} ${p.body?.error?.message_th ?? ""} · งานตามเวลา ${j(r)} → ${c.status} ผู้รับ ${n} · แจ้ง ${j(told[0]?.body)}`);
    if (view.body?.audience?.kind !== "unreadable" || p.status !== 422 || r.campaigns !== 0 || c.status !== "DRAFT" || c.scheduledAt !== null || n !== 0 || ops !== 1 || told.length === 0 || !/กลุ่มเป้าหมาย/.test(String(card.summary)) || /สมาชิกทุกคน/.test(String(card.summary))) bad12.push(`${k}: ${j({ kind: view.body?.audience?.kind, patch: p.status, run: r, status: c.status, n, ops, told: told.length })}`);
  }
  chk("CA.12", "กลุ่มที่อ่านไม่ออก/ใช้ไม่ได้: GET บอก unreadable · PATCH ที่ไม่ส่งกลุ่ม = 422 · งานตามเวลาไม่ส่งใคร ถอยเป็นร่าง + แจ้ง + บันทึกเหตุ", bad12.length === 0, bad12.join(" ‖ "));
  const n13 = await P.mktCampaign.count({ where: { tenantId: tid } }), r13 = [await rest("POST", ["campaigns"], { name: `${tag} เสีย`, channels: ["PUSH"], content, definition: NOPE }), await rest("PATCH", ["campaigns", idleId], { definition: NOPE })];
  if (r13[0]!.body?.id) made.campaigns.push(r13[0]!.body.id);
  const seen13 = await rest("GET", ["campaigns", await create({ definition: unitDef(E.units.kata) })], undefined);
  console.log(`    ${j(r13.map((r) => r.body?.error))}\n    GET audience ${j(seen13.body?.audience)}`);
  chk("CA.13", "definition ที่ใช้ไม่ได้ = 422 ชี้ช่อง definition ไม่บันทึก · GET บอกเงื่อนไขที่จะใช้ส่งจริง", r13[0]!.status === 422 && r13[0]!.body?.error?.details?.[0]?.path === "definition" && r13[0]!.body.error.message_th.includes("nope") && [409, 422].includes(r13[1]!.status) && (await P.mktCampaign.count({ where: { tenantId: tid } })) === n13 + 1 && seen13.body?.audience?.kind === "definition" && j(seen13.body.audience.definition) === j(unitDef(E.units.kata)) && /สาขาหลัก/.test(seen13.body.audience.summary_th), j([r13, seen13.body?.audience]));
  const sentAny = await P.mktRecipient.count({ where: { campaignId: { in: made.campaigns }, status: "SENT" } });
  chk("CA.6", "ไม่มีข้อความออกจริงจากชุดนี้", sentAny === 0, String(sentAny));
} catch (e) {
  cks.push({ id: "CA.ERR", ok: false, sev: "CRITICAL" });
  console.log(`  ❌ [CA.ERR] ${e instanceof Error ? e.message : String(e)}`);
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log(`  เก็บกวาดไม่ได้: ${e instanceof Error ? e.message.slice(0, 200) : e}`); } };
  const own = { campaignId: { in: made.campaigns } };
  for (const id of made.campaigns) await d(async () => {
    const vs = (await P.voucher.findMany({ where: { tenantId: tid, origin: "CAMPAIGN", originRef: { path: ["campaignId"], equals: id } }, select: { id: true } })).map((v: Any) => v.id);
    for (const v of vs) await P.outboxEvent.deleteMany({ where: { tenantId: tid, type: { startsWith: "voucher." }, payload: { path: ["voucherId"], equals: v } } });
    if (vs.length) { await P.memberActivity.deleteMany({ where: { tenantId: tid, module: "voucher", refId: { in: vs } } }); await P.voucher.deleteMany({ where: { id: { in: vs } } }); }
    await P.opsEvent.deleteMany({ where: { tenantId: tid, detail: { contains: id } } });
  });
  await d(() => P.voucherTemplate.deleteMany({ where: { id: { in: made.templates } } })); await d(() => P.appNotification.deleteMany({ where: { tenantId: tid, title: { contains: "QCAUD-" } } }));
  await d(() => P.campaignVariantStat.deleteMany({ where: own })); await d(() => P.mktRecipient.deleteMany({ where: own })); await d(() => P.mktCampaign.deleteMany({ where: { id: { in: made.campaigns } } }));
  for (const id of made.campaigns) await d(() => P.outboxEvent.deleteMany({ where: { tenantId: tid, type: "campaign.sent", idempotencyKey: { startsWith: `campaign.sent#${id}#` } } }));
  await d(() => P.memberSegment.deleteMany({ where: { id: { in: made.segments } } })); await d(() => P.apiKey.deleteMany({ where: { id: { in: made.keys } } }));
  await d(() => P.customer.deleteMany({ where: { id: { in: made.customers } } }));
  await prisma.$disconnect();
}
const total = cks.length, passed = cks.filter((c) => c.ok).length;
console.log(`\n${passed === total ? "🟢" : "🔴"} campaign-audience: ${passed}/${total}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total, passed, findings: cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(passed === total ? 0 : 1);
