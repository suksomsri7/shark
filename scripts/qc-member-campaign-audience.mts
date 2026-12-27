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
const made = { campaigns: [] as string[], segments: [] as string[], keys: [] as string[] };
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
    const r: Response = await dispatch(method, new Request(`http://qc.local/api/v1/member/${path.join("/")}`, { method, headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", "idempotency-key": `${tag}-${Math.random().toString(36).slice(2)}` }, body: JSON.stringify(body) }), { path });
    const out: Any = await r.json().catch(() => null);
    return { status: r.status, body: out?.data ?? out };
  };
  const row = (id: string) => P.mktCampaign.findUnique({ where: { id } });
  const FUTURE = new Date(Date.now() + 400 * 86_400_000), content = { push: { title: "ทดสอบ", body: "ข้อความทดสอบ {ชื่อ}" } };

  // เก็บของค้างจากรอบก่อนที่ถูกตัดกลางคัน (ชื่อขึ้นต้นด้วยป้ายของชุดนี้เท่านั้น)
  const stale = (await P.mktCampaign.findMany({ where: { tenantId: tid, name: { startsWith: "QCAUD-" } }, select: { id: true } })).map((c: Any) => c.id);
  if (stale.length) { await P.mktRecipient.deleteMany({ where: { campaignId: { in: stale } } }); await P.mktCampaign.deleteMany({ where: { id: { in: stale } } }); console.log(`    ลบแคมเปญค้างของชุดนี้ ${stale.length} ใบ`); }
  await P.memberSegment.deleteMany({ where: { tenantId: tid, name: { startsWith: "QCAUD-" } } });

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
  const sentAny = await P.mktRecipient.count({ where: { campaignId: { in: made.campaigns }, status: "SENT" } });
  chk("CA.6", "ไม่มีข้อความออกจริงจากชุดนี้", sentAny === 0, String(sentAny));
} catch (e) {
  cks.push({ id: "CA.ERR", ok: false, sev: "CRITICAL" });
  console.log(`  ❌ [CA.ERR] ${e instanceof Error ? e.message : String(e)}`);
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log(`  เก็บกวาดไม่ได้: ${e instanceof Error ? e.message.slice(0, 200) : e}`); } };
  const own = { campaignId: { in: made.campaigns } };
  await d(() => P.campaignVariantStat.deleteMany({ where: own })); await d(() => P.mktRecipient.deleteMany({ where: own })); await d(() => P.mktCampaign.deleteMany({ where: { id: { in: made.campaigns } } }));
  for (const id of made.campaigns) await d(() => P.outboxEvent.deleteMany({ where: { tenantId: tid, type: "campaign.sent", idempotencyKey: { startsWith: `campaign.sent#${id}#` } } }));
  await d(() => P.memberSegment.deleteMany({ where: { id: { in: made.segments } } })); await d(() => P.apiKey.deleteMany({ where: { id: { in: made.keys } } }));
  await prisma.$disconnect();
}
const total = cks.length, passed = cks.filter((c) => c.ok).length;
console.log(`\n${passed === total ? "🟢" : "🔴"} campaign-audience: ${passed}/${total}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total, passed, findings: cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(passed === total ? 0 : 1);
