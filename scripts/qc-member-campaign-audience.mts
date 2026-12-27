// QC — กลุ่มเป้าหมายของแคมเปญหลังแก้ (ฐาน QC จริง · ร้าน siam-dive-member-qc)
//   แก้แคมเปญผ่าน REST จริง (คีย์จริง · ในโปรเซส) → งานตามเวลาจริง `sendDueCampaigns` → รายชื่อผู้รับที่งานนั้นบันทึก
//   🔴 ไม่มีข้อความออกจริง: ทุกใบใช้ช่องทาง push และตรวจก่อนทุกครั้งว่า "จะส่งจริง" = 0 คน (ไม่มีใครลงเครื่อง) — ทั้งกลุ่มถูกบันทึกเป็น "ข้าม"
//   🔴 งานตามเวลาทำทุกร้านในฐาน ⇒ ใบของชุดนี้ถูกตั้งเวลาเป็นปี 1990 แล้วเรียกงานที่ "ตอนนี้ = ปี 1990": ใบของชุดอื่น/ร้านอื่นยังไม่ถึงเวลา
//   CA.14–CA.18 (การจองใบ) ใช้ตัวส่งจำลองทุกช่อง · "โปรเซสดับ" = ตัวส่งที่ไม่ตอบกลับมา แล้วเรียกงานตามเวลาของเวลาถัดไป
//   CA.19–CA.23 (สิทธิ์ของคนตั้งเวลา) ใช้พนักงานชั่วคราวที่ชุดนี้สร้างเอง (จำกัดสาขาป่าตอง) และตัวส่งจำลอง
//   CA.24–CA.25 แก้แบบ voucher ใต้ใบที่ตั้งเวลาไว้ · ยกเลิกชนรอบส่งที่เพิ่งเริ่ม (ตัวส่งจำลอง)
//   CA.26 กดส่งใบที่ถึงเวลาแล้วสะดุดหลังมีคนได้รับไป 2 คน แล้วแบบ voucher ถูกแก้ = ปิดเป็นส่งไม่ครบ ไม่กลับเป็นร่าง (ตัวส่งจำลอง)
//   🔴 ห้ามรันชุดนี้ซ้อนกันสองที่ (ตัวเก็บกวาดต้นชุดลบของทุกรอบที่มีป้าย `QCAUD-` รวมรอบที่กำลังวิ่ง) — ตรวจต้นชุด: เจอของที่เพิ่งสร้างไม่เกิน 10 นาที = หยุด ไม่ลบ
//   🔴 ห้ามรันพร้อม `qc-member-m3.2` (ชุดนั้นเปลี่ยนเพดานข้อความของร้านเดียวกันชั่วคราว และทั้งสองชุดกินเพดานแคมเปญต่อเดือนร่วมกัน) — ตรวจไม่ได้จากในชุดนี้ ผู้รันต้องดูเอง
//   สร้างและลบของตัวเองทั้งหมด (รันซ้ำได้) · ใช้เพดานแคมเปญต่อเดือนของร้าน: เหลือไม่พอ = หยุดบอกตรง ๆ ตั้งแต่ต้น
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
const made = { campaigns: [] as string[], segments: [] as string[], keys: [] as string[], customers: [] as string[], templates: [] as string[], users: [] as string[] };
let tid = "";
const j = (x: Any) => JSON.stringify(x);
/** jsonb เรียงคีย์ใหม่ ⇒ เทียบโครงสร้างโดยเรียงคีย์ก่อน */
const canon = (x: Any): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** ลบ voucher ที่แคมเปญ/แบบของชุดนี้ออก (พร้อมร่องรอย) */
const dropVouchersWhere = async (where: Any) => {
  const vs = (await P.voucher.findMany({ where: { ...where, tenantId: tid, origin: "CAMPAIGN" }, select: { id: true } })).map((v: Any) => v.id);
  for (const v of vs) await P.outboxEvent.deleteMany({ where: { tenantId: tid, type: { startsWith: "voucher." }, payload: { path: ["voucherId"], equals: v } } });
  if (vs.length) { await P.memberActivity.deleteMany({ where: { tenantId: tid, module: "voucher", refId: { in: vs } } }); await P.voucher.deleteMany({ where: { id: { in: vs } } }); }
};
const dropVouchers = (id: string) => dropVouchersWhere({ originRef: { path: ["campaignId"], equals: id } });
/** ของค้างจากรอบก่อนที่ถูกตัดกลางคัน — เฉพาะที่มีป้ายของชุดนี้ (`QCAUD-` · อีเมล `qcaud-…@qc.invalid`) ห้ามแตะของชุดอื่น · เรียกก่อนสร้างของรอบนี้ */
const RUNNING_MS = 10 * 60_000;
/** มีรอบอื่นของชุดนี้กำลังวิ่ง (หรือเพิ่งถูกตัด) — ชุดนี้สร้างของเรื่อย ๆ ตลอดรอบ ⇒ ชิ้นล่าสุดอายุน้อย = ห้ามลบ */
const refuseIfRunning = async () => {
  const where = { tenantId: tid, name: { startsWith: "QCAUD-" }, createdAt: { gte: new Date(Date.now() - RUNNING_MS) } };
  const newest = (await Promise.all([P.apiKey, P.mktCampaign, P.voucherTemplate].map((m) => m.findFirst({ where, orderBy: { createdAt: "desc" }, select: { name: true, createdAt: true } })))).filter(Boolean).sort((a: Any, b: Any) => b.createdAt - a.createdAt)[0] as Any;
  if (newest) throw new Error(`หยุด ไม่ลบอะไร: มีรอบอื่นของชุดนี้กำลังวิ่งหรือเพิ่งถูกตัดกลางคัน ("${newest.name}" สร้างเมื่อ ${Math.round((Date.now() - newest.createdAt.getTime()) / 1000)} วินาทีก่อน) — ห้ามรันซ้อน ถ้าไม่มีรอบอื่นแล้วให้รออีก ${Math.ceil((RUNNING_MS - (Date.now() - newest.createdAt.getTime())) / 60_000)} นาทีแล้วรันใหม่`);
};
const sweepStale = async () => {
  const mine = { tenantId: tid, name: { startsWith: "QCAUD-" } }, idsOf = async (m: Any, where: Any): Promise<string[]> => (await m.findMany({ where, select: { id: true } })).map((x: Any) => x.id);
  const camps = await idsOf(P.mktCampaign, mine), tpls = await idsOf(P.voucherTemplate, mine), users = await idsOf(P.user, { email: { startsWith: "qcaud-", endsWith: "@qc.invalid" } }), n: Record<string, number> = { แคมเปญ: camps.length, "แบบ voucher": tpls.length, ผู้ใช้: users.length };
  for (const id of camps) {
    await dropVouchers(id);
    await P.opsEvent.deleteMany({ where: { tenantId: tid, detail: { contains: id } } });
    await P.outboxEvent.deleteMany({ where: { tenantId: tid, type: "campaign.sent", idempotencyKey: { startsWith: `campaign.sent#${id}#` } } });
  }
  if (tpls.length) { await dropVouchersWhere({ templateId: { in: tpls } }); await P.voucherTemplate.deleteMany({ where: { id: { in: tpls } } }); }
  if (camps.length) { const of = { campaignId: { in: camps } }; await P.campaignVariantStat.deleteMany({ where: of }); await P.mktRecipient.deleteMany({ where: of }); await P.mktCampaign.deleteMany({ where: { id: { in: camps } } }); }
  n.แจ้งเตือน = (await P.appNotification.deleteMany({ where: { tenantId: tid, title: { contains: "QCAUD-" } } })).count;
  n.กลุ่ม = (await P.memberSegment.deleteMany({ where: mine })).count; n.สมาชิก = (await P.customer.deleteMany({ where: mine })).count; n.คีย์ = (await P.apiKey.deleteMany({ where: mine })).count;
  if (users.length) { n.สมาชิกภาพ = (await P.membership.deleteMany({ where: { tenantId: tid, userId: { in: users } } })).count; await P.user.deleteMany({ where: { id: { in: users } } }); }
  const left = Object.entries(n).filter(([, k]) => k > 0);
  if (left.length) console.log(`    เก็บของค้างของชุดนี้: ${left.map(([k, v]) => `${k} ${v}`).join(" · ")}`);
};
try {
  const scope = await mq.resolveMemberScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed");
  tid = scope.tenantId; const SYS = scope.systemId;
  await refuseIfRunning();
  await sweepStale();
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

  const NEED = 44, { MEMBER_LIMITS } = (await import("@/lib/modules/member" as string)) as Any, cap = Number(((await P.tenant.findUnique({ where: { id: tid }, select: { limits: true } }))?.limits as Any)?.member?.campaignsPerMonth ?? MEMBER_LIMITS.campaignsPerMonth);
  const used = await P.mktCampaign.count({ where: { tenantId: tid, systemId: ctx.systemId, createdAt: { gte: new Date(`${new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 7)}-01T00:00:00+07:00`) } } });
  console.log(`    แคมเปญเดือนนี้ของร้าน (ไม่รวมของชุดนี้) ${used}/${cap} · ชุดนี้ใช้ไม่เกิน ${NEED}`);
  if (cap - used < NEED) throw new Error(`เพดานแคมเปญต่อเดือนของร้านทดสอบไม่พอ: เหลือ ${cap - used} ใบ ต้องใช้ ${NEED} — เป็นของชุดอื่น ชุดนี้ไม่ลบให้`);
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

  /** ใบรุ่นเก่า (คอลัมน์ `memberSystemId` ว่าง): แก้กี่ครั้งก็ไม่ถูกส่งเอง — บันทึกได้ คำตอบบอกเหตุ คอลัมน์ยังว่าง ถึงเวลาแล้วงานตามเวลาไม่ทำใบนี้และไม่มีแถวผู้รับ · กลุ่มเดิมวัดจากพรีวิว */
  const NEVER = "แคมเปญรุ่นเก่านี้ระบบจะไม่ส่งเอง แม้ตั้งเวลาไว้ — สร้างแคมเปญใหม่เพื่อส่ง";
  const oldStays = async (id: string, r: Any, want: number): Promise<string> => {
    const c = await row(id), pv = await MKT.previewCampaign(ctx, owner, id), got = await cronRecipients(id), n = await P.mktRecipient.count({ where: { campaignId: id } }), after = await row(id);
    const no = [r.status === 200 && r.body?.note_th === NEVER && /will not be sent on its own/.test(r.body?.note ?? "") ? "" : `คำตอบ ${r.status} ${j(r.body)}`, c.memberSystemId === null && after.memberSystemId === null ? "" : "คอลัมน์เจ้าของถูกเขียน", pv.audience === want ? "" : `กลุ่ม ${pv.audience} ควรเป็น ${want}`, String(got).startsWith("งานตามเวลาไม่ได้ทำใบนี้") && n === 0 && after.status === "SCHEDULED" ? "" : `งานตามเวลาทำใบนี้: ${size(got)} ผู้รับ ${n} ${after.status}`].filter(Boolean);
    return no.join(", ");
  };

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
    if (label.startsWith("รุ่นแรก")) { const no = await oldStays(id, r, want.length); console.log(`    ${label}: PATCH ${r.status} · ${no || "ไม่ถูกส่งเอง กลุ่มเดิม"}`); if (!kept || no) bad1.push(`${label}: ${kept ? "" : "เวลาเปลี่ยน "}${no}`); continue; }
    const got = await cronRecipients(id);
    console.log(`    ${label}: PATCH ${r.status} · ผู้รับ ${want.length} คน → ${size(got)}`);
    if (r.status !== 200 || !kept || !same(got, want)) bad1.push(`${label}: PATCH ${r.status} ${r.body?.error?.message_th ?? ""} · ควรได้ ${want.length} คน งานตามเวลาจะส่ง ${size(got)}${same(got, everyone) ? " (สมาชิกทุกคน)" : ""}`);
  }
  chk("CA.1", "PATCH ที่ไม่ส่งกลุ่มมา (5 ใบ): เวลาเดิม กลุ่มเดิม · มีเจ้าของ (เงื่อนไขเอง · ผูกกลุ่ม) = งานตามเวลาส่งถึงชุดเดิม · รุ่นแรก 3 ใบ = งานตามเวลาไม่ส่ง + คำตอบมีหมายเหตุ", bad1.length === 0, bad1.join(" ‖ "));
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
  chk("CA.5", "เวลาส่งเดิมผ่านไปแล้ว ไม่ได้ส่งเวลาใหม่ = กลับเป็นร่าง ล้างเวลา คำตอบบอกเหตุ · ใบรุ่นแรก = คงเวลาไว้ ไม่ถูกประทับเจ้าของ บอกว่าระบบจะไม่ส่งเอง", r5.every((r) => r.status === 200) && /กลับเป็นร่าง/.test(r5[0]!.body?.note_th ?? "") && /back to draft/.test(r5[0]!.body?.note ?? "") && c5[0].status === "DRAFT" && c5[0].scheduledAt === null && r5[1]!.body?.note_th === NEVER && c5[1].status === "SCHEDULED" && c5[1].scheduledAt?.getTime() === past.getTime() && c5[1].memberSystemId === null, j(c5.map((c) => [c.status, c.scheduledAt])));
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
  chk("CA.7", "ใบรุ่นแรก (ส่งแล้ว · แก้แล้วถูกกดส่งบนเว็บรุ่นแรก · ร่างที่ยังไม่บันทึกใหม่): POST send ถูกปฏิเสธ แถวผู้รับไม่เปลี่ยน ไม่มีเหตุการณ์ส่ง · แก้ชื่อแล้วกดส่งก็ยังปฏิเสธ บอกให้สร้างใบใหม่", bad7.length === 0 && p2.status === 200 && p3.status === 200 && s3.status === 422 && /สร้างแคมเปญใหม่/.test(s3.body?.error?.message_th ?? "") && (await recs(old3)).length === 0 && (await outbox(old3)) === 0, `${bad7.join(" ‖ ")} · ${p3.status}/${s3.status} ${j(s3.body)}`);
  const idle = { inactiveDays: 3000 }, idleId = await old(idle), pIdle = await rest("PATCH", ["campaigns", idleId], { name: `${tag} ไม่มานาน` }), noIdle = await oldStays(idleId, pIdle, v1(idle).length);
  chk("CA.8", `ใบรุ่นแรก "ไม่มาเกิน N วัน" บนฐานจริง: กลุ่ม ${v1(idle).length} คนตามกติการุ่นแรก · แก้แล้วไม่ถูกส่งเอง`, proper(v1(idle)) && noIdle === "", noIdle);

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
  // วนหลายรอบบนใบเดิม (ล้างผู้รับแล้วตั้งเวลาใหม่ ⇒ ไม่กินเพดานแคมเปญ) · รอบสองเริ่มช้ากว่าทีละน้อย ให้ชนกันหลายจังหวะ
  const ROUNDS = 12, dbl = await due9(1), dblId = dbl.ids[0]!, bad10: string[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    const now = new Date(dbl.now.getTime() + i * 60_000);
    if (i > 0) { await P.mktRecipient.deleteMany({ where: { campaignId: dblId } }); await P.mktCampaign.update({ where: { id: dblId }, data: { status: "SCHEDULED", sentAt: null, scheduledAt: new Date(now.getTime() - 60_000) } }); }
    const pair = await Promise.all([MKT.sendDueCampaigns({ now }), wait(i * 4).then(() => MKT.sendDueCampaigns({ now }))]), rec = await recs(dblId), st = (await row(dblId)).status;
    if (pair[0].campaigns + pair[1].campaigns !== 1 || !same(rec.map((x: Any) => x.customerId), kata) || st !== "SENT") bad10.push(`รอบ ${i}: ${j([pair, rec.length, st])}`);
  }
  chk("CA.10", `งานตามเวลาสองรอบซ้อน (${ROUNDS} ครั้ง): ใบเดียวกันทำครั้งเดียวทุกครั้ง`, bad10.length === 0, bad10.join(" ‖ "));
  // กดส่งซ้อนสองครั้งพร้อมแนบ voucher — ตัวส่งจำลอง (ไม่มีข้อความจริง) · ทุกคนได้ไม่เกินหนึ่งฉบับ หนึ่งใบ
  const V = (await import("@/lib/modules/voucher" as string)) as Any, tpl = await V.createTemplate(mctx, owner, { name: `${tag} ฿50`, kind: "FIXED", value: 5_000, config: { stackWithCoupon: true, unitIds: [] }, validDays: 30, origin: "CAMPAIGN" });
  made.templates.push(tpl.id);
  const vId = await create({ definition: unitDef(E.units.patong), channels: ["LINE"], content: { line: "ทดสอบ {voucher}" }, attachVoucherTemplateId: tpl.id, scheduledAt: null }), never = async () => { throw new Error("ห้ามออกช่องอื่น"); };
  const bad11: string[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    if (i > 0) { await dropVouchers(vId); await P.mktRecipient.deleteMany({ where: { campaignId: vId } }); await P.mktCampaign.update({ where: { id: vId }, data: { status: "DRAFT", sentAt: null } }); }
    const calls: string[] = [], deps = { line: async (q: Any) => { calls.push(q.customerId); await wait(20); return { ok: true }; }, email: never, sms: never, push: never };
    const race = await Promise.all([0, 1].map((k) => wait(k * i * 4).then(() => MKT.sendCampaignV2(ctx, owner, vId, { deps })).then((v: Any) => `ส่ง ${v.sent}`, (e: Any) => `ปฏิเสธ ${e.message}`)));
    const vs = await P.voucher.findMany({ where: { tenantId: tid, origin: "CAMPAIGN", originRef: { path: ["campaignId"], equals: vId } }, select: { customerId: true } });
    if (i === 0) console.log(`    กดส่งซ้อน ${j(race)} · ตัวส่งจำลองถูกเรียก ${calls.length} ครั้ง ${new Set(calls).size} คน · voucher ${vs.length} ใบ`);
    if (!(calls.length > 0 && new Set(calls).size === calls.length && race.filter((x) => x.startsWith("ปฏิเสธ")).length === 1 && vs.length === calls.length && new Set(vs.map((v: Any) => v.customerId)).size === vs.length)) bad11.push(`รอบ ${i}: ${j([race, calls.length, vs.length])}`);
  }
  chk("CA.11", `กดส่งซ้อนสองครั้ง (${ROUNDS} รอบ): รอบเดียวส่ง อีกรอบถูกปฏิเสธ · คนละหนึ่งฉบับ หนึ่ง voucher ทุกรอบ`, bad11.length === 0, bad11.join(" ‖ "));
  await P.mktRecipient.updateMany({ where: { campaignId: vId, status: "SENT" }, data: { status: "SKIPPED" } }); // ตัวส่งจำลอง ไม่ใช่ข้อความจริง (CA.6 นับเฉพาะของจริง)

  // ═══ CA.12 — กลุ่มที่อ่านไม่ออก/ใช้ไม่ได้ ═══
  const NOPE = { groups: [{ conditions: [{ field: "nope", op: "eq", value: 1 }] }] }, bad12: string[] = [];
  for (const [k, frozen] of [["tags", { tags: ["VIP"] }], ["null", null], ["กลุ่มไม่มีเงื่อนไข", { segmentId: "x", name: "VIP", definition: null }], ["เงื่อนไขใช้ไม่ได้", { definition: NOPE }]] as [string, Any][]) {
    const id = await create({ name: `${tag} เสีย ${k}`, definition: unitDef(E.units.kata) });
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
  const edit13 = await create({ definition: unitDef(E.units.kata) }), was13 = await row(edit13);
  const n13 = await P.mktCampaign.count({ where: { tenantId: tid } }), r13 = [await rest("POST", ["campaigns"], { name: `${tag} เสีย`, channels: ["PUSH"], content, definition: NOPE }), await rest("PATCH", ["campaigns", edit13], { definition: NOPE })];
  if (r13[0]!.body?.id) made.campaigns.push(r13[0]!.body.id);
  const seen13 = await rest("GET", ["campaigns", edit13], undefined), now13 = await row(edit13);
  console.log(`    ${j(r13.map((r) => r.body?.error))}\n    GET audience ${j(seen13.body?.audience)}`);
  chk("CA.13b", "คำตอบ 422 ของ definition ที่ใช้ไม่ได้ชี้ช่องใน error.details (ชั้นกันส่งซ้ำของ REST ต้องไม่ทิ้ง details)", r13.every((r) => r.body?.error?.details?.[0]?.path === "definition"), j(r13.map((r) => r.body?.error)));
  chk("CA.13", "definition ที่ใช้ไม่ได้ = 422 บอกช่องที่ผิดเป็นภาษาไทย ไม่บันทึก · GET บอกเงื่อนไขที่จะใช้ส่งจริง", r13.every((r) => r.status === 422 && r.body.error.message_th.includes("nope")) && canon(now13.segmentJson) === canon(was13.segmentJson) && (await P.mktCampaign.count({ where: { tenantId: tid, name: { startsWith: tag } } })) === (await P.mktCampaign.count({ where: { id: { in: made.campaigns } } })) && n13 > 0 && seen13.body?.audience?.kind === "definition" && canon(seen13.body.audience.definition) === canon(unitDef(E.units.kata)) && /สาขาหลัก/.test(seen13.body.audience.summary_th), j([r13, seen13.body?.audience]));
  // ═══ CA.14–CA.18 — การจองใบ (ตัวส่งจำลองทุกช่อง) ═══
  const HOUR = 3_600_000, MIN = 60_000, NO_CLAIM = ["sendClaimedAt", "sendClaimId", "sendClaimBy", "sendStartedAt"];
  const out = (box: string[], on?: (n: number) => Promise<void>) => ({ line: async (q: Any) => { box.push(q.customerId); await on?.(box.length); return { ok: true }; }, email: never, sms: never, push: never });
  /** ลงมือแล้ว "โปรเซสดับ" ตอนกำลังส่งคนที่ `k` (คำสั่งค้างไม่กลับมา) */
  const diesAt = async (box: string[], k: number, act: (deps: Any) => Promise<Any>) => { let dead!: () => void; const gone = new Promise<string>((ok) => { dead = () => ok("ดับ"); }); const r = await Promise.race([gone, act(out(box, async (n) => { if (n === k) { dead(); await new Promise<never>(() => {}); } })).then((v: Any) => `จบก่อนดับ ${j(v)}`)]); if (r !== "ดับ") throw new Error(`จำลองโปรเซสดับไม่ได้: ${r}`); };
  const lineCampaign = async (name: string) => create({ name: `${tag} ${name}`, definition: unitDef(E.units.patong), channels: ["LINE"], content: { line: "ทดสอบการจอง" }, scheduledAt: null });
  const at14 = () => new Date(Date.UTC(1997, 0, 1 + slot++ * 20)), setDue = async (id: string, at: Date) => P.mktCampaign.update({ where: { id }, data: { status: "SCHEDULED", scheduledAt: new Date(at.getTime() - MIN), scheduledBy: owner.userId } });
  const due14 = (at: Date, box: string[], ms = 0, on?: (n: number) => Promise<void>) => MKT.sendDueCampaigns({ now: new Date(at.getTime() + ms), deps: out(box, on) });
  const tally = async (id: string) => (await recs(id)).reduce((m: Any, x: Any) => ({ ...m, [x.status]: (m[x.status] ?? 0) + 1 }), {});
  const settle = async (id: string) => P.mktRecipient.updateMany({ where: { campaignId: id, status: "SENT" }, data: { status: "SKIPPED" } }); // ตัวส่งจำลอง (CA.6 นับเฉพาะของจริง)
  const opsN = (id: string) => P.opsEvent.count({ where: { tenantId: tid, detail: { contains: id } } }), toldOf = (name: string) => P.appNotification.findMany({ where: { tenantId: tid, title: { contains: `${tag} ${name}` } }, select: { title: true, body: true, recipientUserId: true } });
  const clean = (c: Any) => NO_CLAIM.every((x) => c[x] === null), once14 = (box: string[], want: number) => box.length === want && new Set(box).size === want;

  const c14 = await lineCampaign("ส่งต่อ"), a14 = at14(), box14: string[] = [], want14 = (await MKT.previewCampaign(ctx, owner, c14)).willSend;
  if (want14 < 4) throw new Error(`กลุ่มทดสอบรับไลน์ได้ ${want14} คน ต้องมีอย่างน้อย 4`);
  await setDue(c14, a14);
  await diesAt(box14, 3, (deps) => MKT.sendDueCampaigns({ now: a14, deps }));
  const mid14 = await row(c14), busy14 = await due14(a14, box14, 5 * MIN); await MKT.campaignStats(ctx, owner, c14); const seen14 = await row(c14);
  const next14 = await due14(a14, box14, 45 * MIN), end14 = await row(c14), t14 = await tally(c14);
  console.log(`    [ส่งต่อ] ระหว่างดับ ${mid14.status} · รอบที่มาก่อนหมดอายุ ${j(busy14)} · รอบถัดไป ${j(next14)} · ${end14.status} ${j(t14)} · ตัวส่งถูกเรียก ${box14.length}/${want14}`);
  chk("CA.14", "โปรเซสดับกลางคัน: สถานะยังเป็นตั้งเวลา · การจองที่ยังไม่หมดอายุไม่ถูกแย่ง · เปิดสถิติไม่ขยับใบ · รอบถัดไปส่งต่อจนครบคนละครั้งเดียว แล้วล้างช่องจอง", mid14.status === "SCHEDULED" && !!mid14.sendClaimId && busy14.campaigns === 0 && seen14.updatedAt.getTime() === mid14.updatedAt.getTime() && seen14.sendClaimId === mid14.sendClaimId && seen14.stats?.sent === 2 && next14.campaigns === 1 && once14(box14, want14) && end14.status === "SENT" && !!end14.sentAt && clean(end14) && t14.SENT === want14 - 1 && !t14.PENDING && !t14.SENDING, j([mid14.status, busy14, next14, t14, box14.length, want14, end14.status]));
  await settle(c14);

  const c15 = await lineCampaign("ค้างนาน"), a15 = at14(), box15: string[] = []; await setDue(c15, a15);
  await diesAt(box15, 2, (deps) => MKT.sendDueCampaigns({ now: a15, deps })); await MKT.campaignStats(ctx, owner, c15);
  const late15 = await due14(a15, box15, 49 * HOUR), again15 = await due14(a15, box15, 51 * HOUR), end15 = await row(c15), told15 = await toldOf("ค้างนาน"), ops15 = await opsN(c15);
  console.log(`    [ค้างเกิน 48 ชม.] ${j(late15)} ${end15.status} ${j(await tally(c15))} · แจ้ง ${j(told15)}`);
  chk("CA.15", "ค้างเกิน 48 ชม. (มีคนเปิดสถิติ): ไม่ส่งโปรเก่า ปิดเป็นส่งไม่ครบ แจ้งคนตั้งเวลา + บันทึกเหตุครั้งเดียว", late15.campaigns === 0 && again15.campaigns === 0 && box15.length === 2 && end15.status === "SENT" && !!end15.sentAt && clean(end15) && told15.length === 1 && told15[0].recipientUserId === owner.userId && /ส่งไม่ครบ/.test(told15[0].title) && ops15 === 1, j([late15, box15.length, end15.status, told15.length, ops15]));
  await settle(c15);

  const bad16: string[] = [];
  const create0 = P.mktRecipient.createMany;
  for (const [k, where] of [["ก่อนสร้างแถว", "ก่อน"], ["หลังสร้างแถว", "หลัง"], ["หลังคนที่สอง", "คน"]] as [string, string][]) {
    const id = await lineCampaign(`ยกเลิก${k}`), at = at14(), box: string[] = []; await setDue(id, at);
    let said: Any = null; const stop = async () => { said = await MKT.cancelCampaign(ctx, owner, id, { now: at }); }; // รอบส่งของชุดนี้อยู่ในปี 1997: ไม่บอกเวลา = การจองดู "หมดอายุ" แล้วคนที่กำลังส่งถูกนับเป็นรอบที่ดับไปแล้ว
    if (where !== "คน") P.mktRecipient.createMany = async (a: Any) => { if (where === "ก่อน") await stop(); const r = await create0(a); if (where === "หลัง") await stop(); return r; };
    try { await due14(at, box, 0, async (n) => { if (where === "คน" && n === 2) await stop(); }); } finally { P.mktRecipient.createMany = create0; }
    const t = await tally(id), c = await row(id), allowed = where === "คน" ? 2 : 0;
    console.log(`    [ยกเลิก${k}] ตอบ ${j(said)} · ออก ${box.length} · ${c.status} ${j(t)}`);
    if (!said || box.length !== allowed || c.status !== "CANCELLED" || !clean(c) || t.PENDING || t.SENDING || said.alreadySent + said.inFlight !== allowed) bad16.push(`${k}: ${j([said, box.length, c.status, t])}`);
    await settle(id);
  }
  chk("CA.16", "ยกเลิกแทรก (ก่อนสร้างแถวผู้รับ · หลังสร้าง · หลังคนที่สอง): ไม่มีข้อความออกหลังคำตอบยกเลิก · คำตอบบอกจำนวนที่ออกไปแล้ว", bad16.length === 0, bad16.join(" ‖ "));

  const pm = (await prisma.membership.findFirst({ where: { tenantId: tid, userId: E.users.staff.pook.userId } }))! as Any, pook = { userId: pm.userId, role: pm.role, unitAccess: pm.unitAccess, permissions: pm.permissions };
  const hand = async (name: string, by: string) => { const id = await lineCampaign(name), at = at14(), box: string[] = []; await diesAt(box, 2, (deps) => MKT.sendCampaignV2({ ...ctx, actorUserId: by }, pook, id, { now: at, deps })); const mid = await row(id), r = await due14(at, box, HOUR); return { id, box, mid, r, end: await row(id) }; };
  const h1 = await hand("กดเอง", pook.userId), h2 = await hand("คนสั่งหายไป", `${tag}-ไม่มีคนนี้`), told17 = await toldOf("คนสั่งหายไป");
  console.log(`    [กดเองแล้วดับ] ${h1.mid.status}/${h1.mid.sendClaimBy === pook.userId} → ${j(h1.r)} ${h1.end.status} ออก ${h1.box.length} · [คนสั่งไม่อยู่ในร้าน] ${j(h2.r)} ${h2.end.status} ออก ${h2.box.length} แจ้ง ${j(told17)}`);
  chk("CA.17", "กดส่งเองแล้วโปรเซสดับ: คงเป็นร่าง จำคนสั่ง งานตามเวลาส่งต่อให้ครบ · คนสั่งไม่อยู่ในร้าน = ไม่ส่งต่อ ปิดเป็นส่งไม่ครบ แจ้งทั้งร้าน", h1.mid.status === "DRAFT" && h1.mid.sendClaimBy === pook.userId && h1.r.campaigns === 1 && once14(h1.box, want14) && h1.end.status === "SENT" && clean(h1.end) && h2.r.campaigns === 0 && h2.box.length === 2 && h2.end.status === "SENT" && clean(h2.end) && told17.length === 1 && told17[0].recipientUserId === null, j([h1.r, h1.box.length, h1.end.status, h2.r, h2.box.length, h2.end.status, told17]));
  await settle(h1.id); await settle(h2.id);

  const c18 = await lineCampaign("กำลังส่ง"), box18: string[] = []; let mid18: Any[] = [];
  await MKT.sendCampaignV2(ctx, owner, c18, { deps: out(box18, async (n) => { if (n === 1) mid18 = [await rest("GET", ["campaigns", c18], undefined), await rest("PATCH", ["campaigns", c18], { name: `${tag} แทรก` })]; }) });
  const after18 = await rest("GET", ["campaigns", c18], undefined);
  chk("CA.18", "ระหว่างส่ง: GET sending: true · PATCH = 409 บอกว่ายกเลิกได้ · ส่งจบ sending: false", mid18[0]?.body?.sending === true && mid18[1]?.status === 409 && /ยกเลิก/.test(mid18[1]?.body?.error?.message_th ?? "") && after18.body?.sending === false && after18.body?.status === "SENT" && once14(box18, want14), j([mid18.map((x) => [x?.status, x?.body?.sending, x?.body?.error?.message_th]), after18.body?.sending, box18.length]));
  await settle(c18);
  // ═══ CA.19–CA.23 — ใบที่ตั้งเวลาไว้ส่งด้วยสิทธิ์ปัจจุบันของผู้รับผิดชอบการส่ง (ตัวส่งจำลองทุกช่อง) ═══
  const tu = await P.user.create({ data: { email: `${tag.toLowerCase()}@qc.invalid`, name: `${tag} พนักงาน` } }); made.users.push(tu.id);
  const PERMS = { "member.promo.manage": true, "member.promo.issue": true, "member.customer.read": true, "member.customer.update": true }, mem = { userId: tu.id, tenantId: tid, role: "STAFF", unitAccess: [E.units.patong], permissions: PERMS, acceptedAt: new Date() };
  await P.membership.create({ data: mem });
  const tmp = { userId: tu.id as string, role: "STAFF", unitAccess: [E.units.patong], permissions: PERMS }, tctx = { ...ctx, actorUserId: tu.id };
  // ลูกค้าสาขากะตะที่รับ LINE ได้: ข้อมูลตั้งต้นผูก LINE เฉพาะคนของป่าตอง ⇒ ไม่มีใครให้ "ลูกค้าสาขาอื่น" วัด (ลบตอนจบ — ช่องทาง/ความยินยอมหายตามสมาชิก)
  for (let i = 0; i < 2; i++) {
    const c = await P.customer.create({ data: { tenantId: tid, memberSystemId: SYS, name: `${tag} กะตะ ${i}`, homeUnitId: E.units.kata } }); made.customers.push(c.id);
    await P.memberChannelIdentity.create({ data: { tenantId: tid, customerId: c.id, channel: "LINE", externalId: `${tag}-kata-${i}`, linkedBy: "MANUAL" } });
    await P.memberConsent.create({ data: { tenantId: tid, customerId: c.id, channel: "LINE", granted: true, source: "STAFF", grantedAt: new Date() } });
  }
  const big = await V.createTemplate(mctx, owner, { name: `${tag} ฿900`, kind: "FIXED", value: 90_000, config: { stackWithCoupon: true, unitIds: [] }, validDays: 30, origin: "CAMPAIGN" }); made.templates.push(big.id);
  const both19 = { groups: [{ conditions: [{ field: "unit", op: "in", value: [E.units.patong, E.units.kata] }] }] };
  const inp = (name: string, x: Any = {}) => ({ name: `${tag} ${name}`, channels: ["LINE"], content: { line: "ทดสอบสิทธิ์ {voucher}" }, definition: both19, attachVoucherTemplateId: tpl.id, scheduledAt: FUTURE, ...x });
  const plan19 = async (c: Any, who: Any, name: string, x: Any = {}) => { const { id } = await MKT.createCampaignV2(c, who, inp(name, x)); made.campaigns.push(id); return id as string; };
  /** เลื่อนเวลาที่ตั้งไว้ให้ถึงแล้ว (แตะช่องเวลาช่องเดียว — คนตั้งเวลาเป็นค่าที่บริการบันทึก) แล้วรันงานตามเวลาจริง */
  const run19 = async (id: string, box: string[] = []) => { const at = at14(); await P.mktCampaign.update({ where: { id }, data: { scheduledAt: new Date(at.getTime() - MIN) } }); const r = await due14(at, box); return { r, at, box }; };
  const per19 = async (id: string) => (await P.mktRecipient.findMany({ where: { campaignId: id }, select: { customerId: true, status: true, error: true }, orderBy: { customerId: "asc" } })).map((x: Any) => [x.customerId, x.status, x.error]);
  const gave = async (id: string) => (await P.voucher.findMany({ where: { tenantId: tid, origin: "CAMPAIGN", originRef: { path: ["campaignId"], equals: id } }, select: { customerId: true } })).map((v: Any) => v.customerId).sort();
  const wipe = async (id: string) => { await dropVouchers(id); await P.mktRecipient.deleteMany({ where: { campaignId: id } }); };

  const c19 = await plan19(tctx, tmp, "จำกัดสาขา"), by19 = (await row(c19)).scheduledBy, t19 = await run19(c19), timed = [await per19(c19), await gave(c19)];
  await wipe(c19); await P.mktCampaign.update({ where: { id: c19 }, data: { status: "DRAFT", sentAt: null, scheduledAt: null } });
  const hand19 = await MKT.sendCampaignV2(tctx, tmp, c19, { deps: out([]) }), pressed = [await per19(c19), await gave(c19)];
  await wipe(c19); await P.mktCampaign.update({ where: { id: c19 }, data: { status: "DRAFT", sentAt: null } }); await MKT.updateCampaignV2(ctx, owner, c19, inp("จำกัดสาขา"));
  const o19 = await run19(c19), full19 = [await per19(c19), await gave(c19)], n19 = (x: Any[], st: string) => x[0].filter((q: Any) => q[1] === st).length;
  console.log(`    [พนักงานจำกัดสาขา] ตั้งเวลา ส่ง ${n19(timed, "SENT")} ไม่สำเร็จ ${n19(timed, "FAILED")} voucher ${timed[1].length} · กดเอง ${j(hand19)} voucher ${pressed[1].length} · เจ้าของตั้งเวลา ส่ง ${n19(full19, "SENT")} voucher ${full19[1].length}`);
  chk("CA.19", "พนักงานจำกัดสาขาตั้งเวลาแคมเปญแนบ voucher: ผลรายคนและ voucher เท่ากับตอนเขากดส่งเอง (ลูกค้าสาขาอื่นไม่ได้) · เจ้าของตั้งเวลาใบเดียวกัน = ออกครบ", by19 === tu.id && t19.r.campaigns === 1 && j(timed) === j(pressed) && n19(timed, "FAILED") > 0 && timed[1].length > 0 && timed[1].length < full19[1].length && o19.r.campaigns === 1 && n19(full19, "FAILED") === 0, j([by19, t19.r, timed[1].length, pressed[1].length, full19[1].length]));
  await settle(c19);

  const c20 = await plan19(tctx, tmp, "คนตั้งเวลาไม่อยู่แล้ว", { attachVoucherTemplateId: null, content: { line: "ทดสอบสิทธิ์" } }), bad20: string[] = [];
  for (const [k, lose] of [["ถูกถอดสิทธิ์", () => P.membership.updateMany({ where: { userId: tu.id, tenantId: tid }, data: { permissions: { "member.customer.read": true } } })], ["ยกเลิกการเข้าร้าน", () => P.membership.updateMany({ where: { userId: tu.id, tenantId: tid }, data: { permissions: PERMS, acceptedAt: null } })], ["ออกจากร้าน", () => P.membership.deleteMany({ where: { userId: tu.id, tenantId: tid } })]] as [string, () => Promise<Any>][]) {
    await P.appNotification.deleteMany({ where: { tenantId: tid, title: { contains: `${tag} คนตั้งเวลาไม่อยู่แล้ว` } } });
    await MKT.updateCampaignV2(tctx, tmp, c20, inp("คนตั้งเวลาไม่อยู่แล้ว", { attachVoucherTemplateId: null, content: { line: "ทดสอบสิทธิ์" } })); await lose();
    const x = await run19(c20), again = await due14(x.at, x.box, 2 * HOUR), c = await row(c20), t = await toldOf("คนตั้งเวลาไม่อยู่แล้ว"), view = await rest("GET", ["campaigns", c20], undefined);
    console.log(`    [คนตั้งเวลา${k}] ${j(x.r)} ${c.status} · แจ้ง ${j(t)} · GET ${j(view.body?.note_th)}`);
    if (x.r.campaigns || again.campaigns || x.box.length || (await recs(c20)).length || c.status !== "DRAFT" || c.scheduledAt !== null || t.length !== 1 || t[0].recipientUserId !== null || !/สร้างแคมเปญใหม่/.test(t[0].body) || !/กลับเป็นร่าง/.test(view.body?.note_th ?? "") || !/back to draft/.test(view.body?.note ?? "")) bad20.push(`${k}: ${j([x.r, x.box.length, c.status, t.length, view.body?.note_th])}`);
  }
  chk("CA.20", "คนตั้งเวลาถูกถอดสิทธิ์/ถูกยกเลิกการเข้าร้าน/ออกจากร้านก่อนถึงเวลา: ส่ง 0 ฉบับ กลับเป็นร่าง แจ้งทั้งร้านครั้งเดียว GET บอกเหตุ", bad20.length === 0, bad20.join(" ‖ "));
  await P.appNotification.deleteMany({ where: { tenantId: tid, title: { contains: `${tag} คนตั้งเวลาไม่อยู่แล้ว` } } }); await P.mktCampaign.update({ where: { id: c20 }, data: { status: "SCHEDULED", scheduledBy: null } });
  const x21 = await run19(c20), c21 = await row(c20), t21 = await toldOf("คนตั้งเวลาไม่อยู่แล้ว");
  chk("CA.21", "ใบตั้งเวลาที่ไม่รู้ว่าใครตั้ง: ไม่ส่ง กลับเป็นร่าง แจ้งทั้งร้านให้สร้างแคมเปญใหม่", x21.r.campaigns === 0 && x21.box.length === 0 && c21.status === "DRAFT" && c21.scheduledAt === null && t21.length === 1 && /สร้างแคมเปญใหม่/.test(t21[0].body), j([x21.r, x21.box.length, c21.status, t21]));

  await P.membership.create({ data: mem });
  const c22 = await plan19(ctx, owner, "คนแก้ล่าสุด", { attachVoucherTemplateId: big.id }); await MKT.updateCampaignV2(tctx, tmp, c22, inp("คนแก้ล่าสุด", { attachVoucherTemplateId: big.id, scheduledAt: undefined }));
  const s22 = await row(c22), x22 = await run19(c22), p22 = await per19(c22), g22 = await gave(c22);
  await wipe(c22); await P.mktCampaign.update({ where: { id: c22 }, data: { status: "DRAFT", sentAt: null, scheduledAt: null } }); await MKT.updateCampaignV2(tctx, tmp, c22, inp("คนแก้ล่าสุด", { attachVoucherTemplateId: big.id })); await MKT.updateCampaignV2(ctx, owner, c22, inp("คนแก้ล่าสุด", { attachVoucherTemplateId: big.id, scheduledAt: undefined }));
  const x22b = await run19(c22), g22b = await gave(c22); await settle(c22);
  chk("CA.22", "คนอื่นแก้ใบที่ตั้งเวลาแล้วโดยไม่แตะเวลา: พนักงานแก้ใบของเจ้าของ = ติดเพดาน voucher ของพนักงาน (0 ใบ) · เจ้าของแก้ใบของพนักงาน = สิทธิ์เจ้าของ (ออกได้)", s22.scheduledBy === tu.id && s22.scheduledAt?.getTime() === FUTURE.getTime() && x22.r.campaigns === 1 && x22.box.length === 0 && g22.length === 0 && p22.some((q: Any) => /พนักงานออก voucher/.test(q[2] ?? "")) && x22b.box.length > 0 && g22b.length === x22b.box.length, j([s22.scheduledBy === tu.id, x22.r, g22.length, x22b.box.length, g22b.length]));

  const k2 = await ak.createApiKey({ tenantId: tid }, `${tag} คีย์สอง`, { scopes: expandBundles(["member-admin"]), systemId: SYS }); made.keys.push(k2.id);
  const keyActor = { userId: owner.userId, role: "MANAGER", unitAccess: ["*"], permissions: Object.fromEntries(expandBundles(["member-admin"]).map((x: string) => [x, true])), apiRole: "ADMIN", keyId: k2.id };
  const c23 = await plan19(ctx, keyActor, "คีย์", { attachVoucherTemplateId: null, content: { line: "ทดสอบสิทธิ์" } }), by23 = (await row(c23)).scheduledBy, x23 = await run19(c23), st23 = (await row(c23)).status; await settle(c23);
  await P.mktRecipient.deleteMany({ where: { campaignId: c23 } }); await P.mktCampaign.update({ where: { id: c23 }, data: { status: "SCHEDULED", sentAt: null } }); await P.apiKey.update({ where: { id: k2.id }, data: { revokedAt: new Date() } });
  const x23b = await run19(c23), end23 = await row(c23);
  chk("CA.23", "ตั้งเวลาทางคีย์ API: จำตัวคีย์ ไม่ใช่คนออกคีย์ · คีย์ใช้ได้ = ส่ง · คีย์ถูกปิด = ไม่ส่ง กลับเป็นร่าง", by23 === `apikey:${k2.id}` && x23.r.campaigns === 1 && x23.box.length > 0 && st23 === "SENT" && x23b.r.campaigns === 0 && x23b.box.length === 0 && end23.status === "DRAFT", j([by23, x23.r, st23, x23b.r, end23.status]));

  // ═══ CA.24 — แบบ voucher ถูกแก้หลังตั้งเวลา (ลายนิ้วมือเขียนแล้วอ่านกลับจาก jsonb จริง) ═══
  const t24 = await V.createTemplate(mctx, owner, { name: `${tag} แก้ทีหลัง`, kind: "FIXED", value: 5_000, config: { unitIds: [], stackWithCoupon: true }, validDays: 30, origin: "CAMPAIGN" }); made.templates.push(t24.id);
  const c24 = await plan19(ctx, owner, "แก้แบบ", { attachVoucherTemplateId: t24.id }), mark24 = (await row(c24)).segmentJson?.voucherMark, get24 = await rest("GET", ["campaigns", c24], undefined);
  await V.updateTemplate(mctx, owner, t24.id, { name: `${tag} แก้ทีหลัง ชื่อใหม่` });
  const same24 = await run19(c24), box24 = same24.box.length, gave24 = (await gave(c24)).length; await wipe(c24);
  await P.mktCampaign.update({ where: { id: c24 }, data: { status: "SCHEDULED", sentAt: null } }); await V.updateTemplate(mctx, owner, t24.id, { value: 90_000 });
  const x24 = await run19(c24), again24 = await due14(x24.at, x24.box, 2 * HOUR), end24 = await row(c24), told24 = await toldOf("แก้แบบ"), view24 = await rest("GET", ["campaigns", c24], undefined);
  const box24b: string[] = [], stale24 = await MKT.sendCampaignV2(ctx, owner, c24, { deps: out(box24b), seenVoucher: mark24 }).then((v: Any) => `ส่ง ${v.sent}`, (e: Any) => `ปฏิเสธ ${e.message}`);
  console.log(`    [แก้แบบ voucher] แก้ชื่อแบบ ส่ง ${box24} voucher ${gave24} · แก้มูลค่า ${j(x24.r)} ${end24.status} แจ้ง ${j(told24)} · GET ${j(view24.body?.note_th)} · กดส่งด้วยแบบที่เห็นเดิม ${stale24}`);
  chk("CA.24", "แบบ voucher ถูกแก้มูลค่าหลังตั้งเวลา: ส่ง 0 ฉบับ ไม่ออก voucher กลับเป็นร่าง แจ้งผู้ตั้งเวลาครั้งเดียว GET บอกเหตุ · กดส่งพร้อมแบบที่เห็นเดิม = ปฏิเสธ ไม่ส่ง · ตัวควบคุม: แก้แค่ชื่อแบบ = ส่งครบ", typeof mark24 === "string" && get24.body?.voucherMark === mark24 && same24.r.campaigns === 1 && box24 > 0 && gave24 === box24 && x24.r.campaigns === 0 && again24.campaigns === 0 && x24.box.length === 0 && (await gave(c24)).length === 0 && (await recs(c24)).length === 0 && end24.status === "DRAFT" && end24.scheduledAt === null && told24.length === 1 && told24[0].recipientUserId === owner.userId && /แบบ voucher ที่แนบถูกแก้/.test(told24[0].body) && /แบบ voucher ที่แนบถูกแก้/.test(view24.body?.note_th ?? "") && view24.body?.voucherMark !== mark24 && /^ปฏิเสธ .*แบบ voucher/.test(stale24) && box24b.length === 0, j([mark24, get24.body?.voucherMark, same24.r, box24, gave24, x24.r, x24.box.length, end24.status, told24, view24.body?.note_th, stale24]));

  // ═══ CA.25 — ยกเลิกชนรอบส่งที่เพิ่งเริ่ม: การยกเลิกอ่านใบแล้ว รอบส่งจอง+ข้อความแรกกำลังออก แล้วคำสั่งยกเลิกจึงถึงฐาน ═══
  const c25 = await lineCampaign("ยกเลิกชนรอบเริ่ม"), a25 = at14(), box25: string[] = [], upd0 = P.mktCampaign.updateMany; await setDue(c25, a25);
  let go25!: () => void, inAir25!: () => void, run25: Any = null; const gate25 = new Promise<void>((ok) => { go25 = ok; }), air25 = new Promise<void>((ok) => { inAir25 = ok; });
  P.mktCampaign.updateMany = async (a: Any) => { if (a?.data?.status === "CANCELLED" && !run25) { run25 = due14(a25, box25, 0, async () => { inAir25(); await gate25; }); await Promise.race([air25, run25]); } return upd0(a); };
  let said25: Any = null; try { said25 = await MKT.cancelCampaign(ctx, owner, c25, { now: a25 }); } finally { P.mktCampaign.updateMany = upd0; go25(); await run25; }
  const end25 = await row(c25), n25 = await tally(c25);
  console.log(`    [ยกเลิกชนรอบเริ่ม] ตอบ ${j(said25)} · ออก ${box25.length} · ${end25.status} ${j(n25)}`);
  chk("CA.25", "ยกเลิกชนรอบส่งที่เพิ่งเริ่ม: กดครั้งเดียวสำเร็จ · ส่งแล้ว + กำลังออก = ฉบับที่ออกจริง · ไม่มีฉบับออกหลังคำตอบ", box25.length === 1 && said25?.status === "CANCELLED" && said25.alreadySent + said25.inFlight === 1 && end25.status === "CANCELLED" && clean(end25) && n25.SENT === 1 && !n25.PENDING && !n25.SENDING, j([said25, box25.length, end25.status, n25]));
  await settle(c25);

  // ═══ CA.26 — เจ้าของกดส่งใบที่ถึงเวลาแล้ว ออกไป 2 คนแล้วฐานสะดุด · แบบ voucher ถูกแก้ก่อนกด ⇒ งานตามเวลาส่งต่อไม่ได้ ═══
  const t26 = await V.createTemplate(mctx, owner, { name: `${tag} แก้ก่อนกดส่ง`, kind: "FIXED", value: 5_000, config: { unitIds: [], stackWithCoupon: true }, validDays: 30, origin: "CAMPAIGN" }); made.templates.push(t26.id);
  const c26 = await plan19(ctx, owner, "สะดุดหลังส่งบางคน", { attachVoucherTemplateId: t26.id, definition: unitDef(E.units.patong) }), a26 = at14(), box26: string[] = [], claim0 = P.mktRecipient.updateMany; let broke26 = false;
  await P.mktCampaign.update({ where: { id: c26 }, data: { scheduledAt: new Date(a26.getTime() - MIN) } }); await V.updateTemplate(mctx, owner, t26.id, { value: 6_000 });
  P.mktRecipient.updateMany = async (a: Any) => { if (!broke26 && box26.length === 2) { broke26 = true; throw new Error("ฐานสะดุด (จำลอง)"); } return claim0(a); };
  let hand26 = ""; try { hand26 = await MKT.sendCampaignV2(ctx, owner, c26, { now: a26, deps: out(box26) }).then(() => "ส่งจบ", (e: Any) => e.message); } finally { P.mktRecipient.updateMany = claim0; }
  const back26 = await row(c26), r26 = await due14(a26, box26, HOUR), again26 = await due14(a26, box26, 2 * HOUR), end26 = await row(c26), n26 = await tally(c26), told26 = await toldOf("สะดุดหลังส่งบางคน"), first26 = box26.length;
  const rest26 = await MKT.sendCampaignV2(ctx, owner, c26, { now: new Date(a26.getTime() + 3 * HOUR), deps: out(box26) }).catch((e: Any) => e.message);
  console.log(`    [สะดุดหลังส่งบางคน] กดส่ง ${hand26} → ${back26.status} เริ่มส่ง ${j(back26.sendStartedAt)} · งานตามเวลา ${j(r26)} ${end26.status} ${j(n26)} · แจ้ง ${j(told26)} · ส่งอีกครั้ง ${j(rest26)} รวม ${box26.length} คน`);
  chk("CA.26", "กดส่งใบที่ถึงเวลา ออกไป 2 คนแล้วสะดุด + แบบ voucher ถูกแก้: ปิดเป็นส่งไม่ครบ ไม่กลับเป็นร่าง แจ้งครั้งเดียวให้เลือกกลุ่มที่ไม่รวม 2 คน · ส่งอีกครั้ง = เฉพาะคนที่เหลือ", broke26 && back26.status === "SCHEDULED" && back26.sendStartedAt === null && r26.campaigns === 0 && again26.campaigns === 0 && first26 === 2 && end26.status === "SENT" && !!end26.sentAt && clean(end26) && n26.SENT === 2 && told26.length === 1 && /ส่งไม่ครบ/.test(told26[0].title) && /ไม่รวม 2 คนที่ได้รับไปแล้ว/.test(told26[0].body) && box26.length > 2 && new Set(box26).size === box26.length, j([hand26, back26.status, r26, end26.status, n26, told26, rest26, box26.length]));
  await settle(c26);
  const sentAny = await P.mktRecipient.count({ where: { campaignId: { in: made.campaigns }, status: "SENT" } });
  chk("CA.6", "ไม่มีข้อความออกจริงจากชุดนี้", sentAny === 0, String(sentAny));
} catch (e) {
  cks.push({ id: "CA.ERR", ok: false, sev: "CRITICAL" });
  console.log(`  ❌ [CA.ERR] ${e instanceof Error ? e.message : String(e)}`);
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log(`  เก็บกวาดไม่ได้: ${e instanceof Error ? e.message.slice(0, 200) : e}`); } };
  const own = { campaignId: { in: made.campaigns } };
  for (const id of made.campaigns) await d(async () => {
    await dropVouchers(id);
    await P.opsEvent.deleteMany({ where: { tenantId: tid, detail: { contains: id } } });
  });
  await d(() => P.voucherTemplate.deleteMany({ where: { id: { in: made.templates } } })); await d(() => P.appNotification.deleteMany({ where: { tenantId: tid, title: { contains: tag } } })); // เฉพาะของรอบนี้ (หยุดเพราะมีรอบอื่นวิ่งอยู่ = ต้องไม่ลบของรอบนั้น)
  await d(() => P.campaignVariantStat.deleteMany({ where: own })); await d(() => P.mktRecipient.deleteMany({ where: own })); await d(() => P.mktCampaign.deleteMany({ where: { id: { in: made.campaigns } } }));
  for (const id of made.campaigns) await d(() => P.outboxEvent.deleteMany({ where: { tenantId: tid, type: "campaign.sent", idempotencyKey: { startsWith: `campaign.sent#${id}#` } } }));
  await d(() => P.memberSegment.deleteMany({ where: { id: { in: made.segments } } })); await d(() => P.apiKey.deleteMany({ where: { id: { in: made.keys } } }));
  await d(() => P.customer.deleteMany({ where: { id: { in: made.customers } } }));
  await d(() => P.membership.deleteMany({ where: { userId: { in: made.users } } })); await d(() => P.user.deleteMany({ where: { id: { in: made.users } } }));
  await prisma.$disconnect();
}
const total = cks.length, passed = cks.filter((c) => c.ok).length;
console.log(`\n${passed === total ? "🟢" : "🔴"} campaign-audience: ${passed}/${total}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total, passed, findings: cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev })) })}`);
process.exit(passed === total ? 0 : 1);
