// QC — CRM ใบ C8 · ช่องชื่อพนักงานในคำตอบของ op CRM ไม่มีอีเมลพนักงาน (คีย์ API 3 ชุด · เครื่องมือ MCP/ผู้ช่วย · ประตูแอป) · หน้าเว็บ (บริการตรง) เหมือนเดิม
// เกณฑ์: ledger/native-plan/crm/briefs/C8-notes.md
//
// พนักงาน 3 แบบเป็นเจ้าของ/ผู้ร่วม/ผู้กระทำ: ไม่มีชื่อ (null) · ตั้งชื่อเป็นอีเมล · มีชื่อ — ค้นอีเมลเต็ม **และส่วนหน้า @** ในคำตอบทั้งก้อน
// ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrm8-<rand>`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c8
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm8-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Res = { status: number; data: Any; text: string };
/** ส่วนหน้า @ ไม่ซ้ำกับชื่อ/slug ใดในร้านทดสอบ ⇒ เจอในคำตอบ = มาจากอีเมลพนักงานแน่นอน */
const LOCAL = { nn: `zqnoname${rand}`, mail: `zqboss${rand}` };
const MAIL = { nn: `${LOCAL.nn}@staff-${rand}.invalid`, mail: `${LOCAL.mail}@staff-${rand}.invalid` };
const NAMED = `สมหญิง ${rand}`;
const NAMELESS = "ผู้ใช้";
/** อีเมลเต็ม · ส่วนหน้า @ · โดเมน (รูปที่ปิดบังแบบ `z***@โดเมน` ก็ยังเป็นส่วนของอีเมล) */
const leaks = (text: string) => [LOCAL.nn, LOCAL.mail, `staff-${rand}`].filter((x) => text.includes(x));

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as { CRM_OPS: Any[] };
  const { runCrmTool } = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
  const { present } = (await import("@/lib/modules/crm/api/serialize" as string)) as Any;
  const deals = (await import("@/lib/modules/crm/deals" as string)) as Any;
  const pipes = (await import("@/lib/modules/crm/pipelines" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const companies = (await import("@/lib/modules/crm/companies" as string)) as Any;
  const acts = (await import("@/lib/modules/crm/activities" as string)) as Any;
  const reports = (await import("@/lib/modules/crm/reports" as string)) as Any;
  const { periodKeyOf } = (await import("@/lib/modules/crm/quotas-shared" as string)) as Any;

  // ═══ ร้าน · คน · ข้อมูล ═══
  const T = (await P.tenant.create({ data: { name: `C8ทดสอบ ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
  await P.appSystem.update({ where: { id: SYS }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
  const uid = {} as Record<string, string>; const tok = {} as Record<string, string>;
  for (const [k, email, name] of [["boss", `${TAG}@qc.invalid`, `เจ้าของ ${rand}`], ["nn", MAIL.nn, null], ["mail", MAIL.mail, MAIL.mail], ["named", `${TAG}-n@qc.invalid`, NAMED]] as const) {
    const u = await P.user.create({ data: { email, name } }); USERS.push(u.id); uid[k] = u.id;
    await P.membership.create({ data: { userId: u.id, tenantId: T, role: k === "boss" ? "OWNER" : "MANAGER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    tok[k] = (await issueMobileToken(u.id, { userAgent: TAG })).token;
  }
  const act = (k: string) => ({ userId: uid[k], role: k === "boss" ? "OWNER" : "MANAGER", unitAccess: ["*"], permissions: {} });
  const cx = (k = "boss") => ({ tenantId: T, systemId: SYS, actorUserId: uid[k]! });
  const pipe = await pipes.createPipeline(cx(), act("boss"), { name: `สาย ${rand}`, stages: [{ name: "เริ่ม" }, { name: "เสนอ" }, { name: "ชนะ", kind: "WON" }, { name: "แพ้", kind: "LOST" }], isDefault: true });
  const st = Object.fromEntries((pipe.stages as Any[]).map((s) => [s.name, s.id])) as Record<string, string>;
  const team = await P.team.create({ data: { tenantId: T, name: `ทีม ${rand}` } });
  for (const k of ["nn", "mail", "named"]) await P.teamMember.create({ data: { tenantId: T, teamId: team.id, userId: uid[k] } });
  const id = {} as Record<string, { contact: string; company: string; deal: string; activity: string }>;
  let n = 0;
  for (const k of ["nn", "mail", "named"]) {
    n += 1;
    const c = (await contacts.createContact(cx(), act("boss"), { firstName: `ลูกค้า${n} ${rand}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`, email: `c${n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true })).contact.id as string;
    const co = (await companies.createCompany(cx(), act("boss"), { name: `บริษัท${n} ${rand}` })).company.id as string;
    const d = (await deals.createDeal(cx(), act("boss"), { pipelineId: pipe.id, title: `ดีล${n} ${rand}`, contactId: c, valueSatang: 100_000 * n })).id as string;
    await deals.moveDeal(cx(k), act(k), d, { stageId: st["เสนอ"] }); // ผู้กระทำในประวัติ = คนนี้
    await P.crmContact.update({ where: { id: c }, data: { ownerUserId: uid[k], teamId: team.id } });
    await P.crmCompany.update({ where: { id: co }, data: { ownerUserId: uid[k], teamId: team.id } });
    await P.crmDeal.update({ where: { id: d }, data: { ownerUserId: uid[k], teamId: team.id, collaboratorUserIds: ["nn", "mail", "named"].filter((x) => x !== k).map((x) => uid[x]!), expectedCloseAt: new Date() } });
    const a = await acts.logActivity(cx(k), act(k), { type: "NOTE", title: `โน้ต${n} ${rand}`, contactId: c, dealId: d });
    await P.crmActivity.create({ data: { tenantId: T, systemId: SYS, type: "TASK", title: `งาน${n} ${rand}`, contactId: c, dealId: d, ownerUserId: uid[k], dueAt: new Date(Date.now() - 3_600_000) } });
    id[k] = { contact: c, company: co, deal: d, activity: (a.activity?.id ?? a.id) as string };
  }
  await P.crmDeal.updateMany({ where: { tenantId: T }, data: { stalledAt: new Date() } }); // หลังบันทึกกิจกรรม (กิจกรรมล้างธงดีลนิ่ง)
  const month = periodKeyOf(new Date(), "MONTH") as string;
  const rule = await P.crmCommissionRule.create({ data: { tenantId: T, systemId: SYS, name: `กฎ ${rand}`, kind: "PCT", config: { bp: 100 } } });
  for (const k of ["nn", "mail", "named"]) {
    await P.crmCommission.create({ data: { tenantId: T, systemId: SYS, dealId: id[k]!.deal, ruleId: rule.id, userId: uid[k], amountSatang: BigInt(1000), basisSatang: BigInt(100_000), basis: "PAID", periodKey: month } });
    await P.crmQuota.create({ data: { tenantId: T, systemId: SYS, ownerType: "USER", ownerId: uid[k], periodKey: month, targetSatang: BigInt(500_000) } });
  }

  // ═══ ผู้เรียก (route จริง) ═══
  const KEY: Record<string, string> = {};
  for (const b of ["crm.readonly", "crm.operate", "crm.admin"]) { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${b}`, { scopes: expandBundles([b]), systemId: SYS, createdById: uid.boss }); KEY_IDS.push(k.id); KEY[b] = k.rawKey as string; }
  let seq = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, text }; };
  const init = (method: string, headers: Record<string, string>, body: unknown) => { if (method !== "GET") { headers["idempotency-key"] = `${TAG}-${++seq}`; headers["content-type"] = "application/json"; } return { method, headers, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }; };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const rest = async (key: string, method: string, path: string, body?: unknown) => shape(await v1[method](new Request(`http://x/api/v1/crm${path}`, init(method, { authorization: `Bearer ${KEY[key]}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (path: string) => shape(await gw.GET(new Request(`http://x/api/mobile/v1/crm${path}`, init("GET", { authorization: `Bearer ${tok.boss}`, "x-tenant-id": T, "x-shark-system": SYS }, null)), { params: Promise.resolve({ module: "crm", path: segs(path) }) }));
  const tool = async (name: string, args: Any) => { const r = await runCrmTool({ tenantId: T, systemId: SYS, userId: uid.boss, role: "OWNER", unitAccess: ["*"], permissions: {} }, name, args); return { r, text: JSON.stringify(r) }; };
  const day = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  const all = (text: string) => ({ leak: leaks(text), named: text.includes(NAMED), nameless: text.includes(NAMELESS) });
  const clean = (t: string) => { const x = all(t); return x.leak.length === 0 && x.named && x.nameless; };

  // ════════════════════════════ 1 จุดในตาราง: คีย์ API ════════════════════════════
  for (const b of Object.keys(KEY)) {
    await cool();
    const full = await Promise.all(["nn", "mail", "named"].map((k) => rest(b, "GET", `/deals/${id[k]!.deal}`)));
    const okDeal = full.every((r, i) => {
      const own = i === 2 ? NAMED : NAMELESS; const d = r.data;
      return r.status === 200 && leaks(r.text).length === 0 && d.owner.name === own && d.collaborators.length === 2 && d.collaborators.every((x: Any) => x.name === (x.id === uid.named ? NAMED : NAMELESS))
        && d.history.some((h: Any) => h.byName === own) && d.timeline.some((t: Any) => t.kind === "STAGE" && t.detail === own);
    });
    chk(`C8-S1.${b}.deal`, `${b}: ดีลรายตัว — เจ้าของ · ผู้ร่วมดูแล · ประวัติ · ไทม์ไลน์ = "ผู้ใช้" · คนมีชื่อได้ชื่อเดิม`, okDeal, full.map((r) => ({ s: r.status, l: leaks(r.text), o: r.data?.owner, c: r.data?.collaborators, h: r.data?.history?.map((h: Any) => h.byName) })));
    const rows: Record<string, unknown> = {};
    for (const p of ["/deals", "/deals/board", "/deals/stale", "/contacts", `/contacts/search?q=${encodeURIComponent(rand)}`, `/search?q=${encodeURIComponent(rand)}`, "/activities", "/activities/due", `/calendar?from=${day(-1)}&to=${day(1)}`]) {
      const r = await rest(b, "GET", p); const ok = r.status === 200 && clean(r.text);
      if (!ok) rows[p] = { s: r.status, ...all(r.text), t: r.text.slice(0, 200) };
    }
    chk(`C8-S1.${b}.list`, `${b}: รายการดีล/กระดาน/ดีลนิ่ง/ลูกค้า/ค้นหา/กิจกรรม — ชื่อผู้ดูแลไม่มีอีเมล`, Object.keys(rows).length === 0, rows);
    const one = await Promise.all(["nn", "mail", "named"].flatMap((k) => [rest(b, "GET", `/contacts/${id[k]!.contact}`), rest(b, "GET", `/companies/${id[k]!.company}`)]));
    chk(`C8-S1.${b}.one`, `${b}: ลูกค้า/บริษัทรายตัว — owner.name`, one.every((r, i) => r.status === 200 && leaks(r.text).length === 0 && r.data.owner?.name === (i > 3 ? NAMED : NAMELESS)), one.map((r) => ({ s: r.status, o: r.data?.owner, l: leaks(r.text) })));
  }
  await cool();
  const K = "crm.admin";
  const byOwner = await rest(K, "GET", "/deals/forecast?groupBy=owner");
  chk("C8-S2.1", "พยากรณ์แยกตามผู้ดูแล: label", byOwner.status === 200 && byOwner.data.rows.length === 3 && clean(byOwner.text), byOwner.text);
  const reps = [await rest(K, "GET", "/reports/reps"), await rest(K, "GET", "/reports/activities"), await rest(K, "GET", "/reports/forecast?groupBy=owner")];
  chk("C8-S2.2", "รายงานที่แบ่งตามคน (ผลงาน · กิจกรรม · พยากรณ์): label", reps.every((r) => r.status === 200 && r.data.rows.length > 0 && leaks(r.text).length === 0 && r.text.includes(NAMED)), reps.map((r) => ({ s: r.status, ...all(r.text) })));
  const sale = [await rest(K, "GET", "/quotas/board"), await rest(K, "GET", "/commissions")];
  chk("C8-S2.3", "ตารางโควตา · คอมมิชชัน: ชื่อพนักงาน", sale.every((r) => r.status === 200 && leaks(r.text).length === 0 && r.text.includes(NAMED)), sale.map((r) => ({ s: r.status, ...all(r.text), t: r.text.slice(0, 300) })));
  const csv = await rest(K, "POST", "/contacts/export", { confirm: true, reason: `ตรวจ ${rand}` });
  chk("C8-S2.4", "ส่งออกลูกค้าเป็น CSV: คอลัมน์ผู้ดูแล", csv.status === 200 && clean(csv.text), { s: csv.status, ...all(csv.text), t: csv.text.slice(0, 400) });
  const files: Any[] = [];
  for (const [t, extra] of [["reps", {}], ["activities", {}], ["forecast", { groupBy: "owner" }]] as const) {
    const j = await rest(K, "POST", `/reports/${t}/export`, { confirm: true, reason: `ตรวจ ${rand}`, ...extra });
    await reports.runExportJobs({ tenantIds: [T] });
    const f = await rest(K, "GET", `/reports/exports/${j.data?.jobId}`); files.push({ t, s: [j.status, f.status, f.data?.status], ...all(f.text), text: f.text.slice(0, 300) });
  }
  chk("C8-S2.5", "ไฟล์รายงานที่คีย์ขอ (รวมรายชื่อดีลในพยากรณ์)", files.every((f) => f.s[2] === "DONE" && f.leak.length === 0 && f.named), files);

  // ════════════════════════════ 3 MCP/ผู้ช่วย · ประตูแอป · หน้าเว็บ ════════════════════════════
  const calls: [string, Any][] = [["crm_deal_360", { dealId: id.nn!.deal }], ["crm_deal_360", { dealId: id.mail!.deal }], ["crm_search", { q: rand }], ["crm_contact_360", { contactId: id.nn!.contact }], ["crm_forecast", { groupBy: "owner" }], ["crm_reports", { tab: "reps" }]];
  const outs = []; for (const [name, args] of calls) { const o = await tool(name, args); outs.push({ name, mode: o.r.mode, ...all(o.text), t: o.text.slice(0, 200) }); }
  chk("C8-S3.1", "เครื่องมือที่ AI ภายนอก/ผู้ช่วยเรียก: ไม่มีอีเมลพนักงาน แม้แบบปิดบัง (z***@…)", outs.every((o) => o.mode === "read" && o.leak.length === 0), outs);
  const a = [await app(`/deals/${id.nn!.deal}`), await app(`/deals/${id.mail!.deal}`), await app(`/contacts/${id.nn!.contact}`), await app("/deals"), await app("/contacts"), await app("/activities")];
  chk("C8-S3.2", "ประตูแอป (เจ้าของร้าน): เห็น \"ผู้ใช้\" เหมือนก่อนใบนี้ · คนมีชื่อเห็นชื่อ", a.every((r) => r.status === 200 && leaks(r.text).length === 0 && r.text.includes(NAMELESS)) && a[3]!.text.includes(NAMED), a.map((r) => ({ s: r.status, ...all(r.text) })));
  {
    const o = act("boss"); const d = await deals.getDeal360(cx(), o, id.nn!.deal); const list = await deals.listDeals(cx(), o, {}); const cs = await contacts.listContacts(cx(), o, {});
    const fc = await deals.forecast(cx(), o, { groupBy: "owner" }); const file = (await contacts.exportContacts(cx(), o, { confirm: true, reason: `ตรวจ ${rand}` })) as string; const xl = (await deals.exportDeals(cx(), o, {})) as string; const rp = await reports.getReport(cx(), o, "reps", {});
    const has = { ดีล: d.owner.name === MAIL.nn, ผู้ร่วม: d.collaborators.some((x: Any) => x.name === MAIL.mail), ประวัติ: d.history.some((h: Any) => h.byName === MAIL.nn), ตาราง: list.items.some((x: Any) => x.ownerName === MAIL.nn), ลูกค้า: cs.items.some((x: Any) => x.ownerName === MAIL.nn), พยากรณ์: fc.rows.some((r: Any) => r.label === MAIL.nn), ไฟล์ลูกค้า: file.includes(MAIL.nn), ไฟล์ดีล: xl.includes(MAIL.nn), รายงาน: rp.rows.some((r: Any) => r.label === MAIL.mail) };
    chk("C8-S3.3", "หน้าเว็บ (เรียกบริการตรง) แสดงเหมือนเดิมทุกจุด", Object.values(has).every(Boolean), has);
  }
  {
    const row = { ownerName: "a@b.co", fields: { ownerName: "pet@home.co" }, values: { owner: { name: "pet@home.co" } }, contact: { name: "x@y.co", email: "x@y.co" }, timeline: [{ kind: "ACTIVITY", detail: "x@y.co" }] };
    const r = present({ kind: "apikey", scopes: expandBundles(["crm.admin"]) }, row);
    chk("C8-S3.4", "ข้อมูลที่ร้านกรอก (ฟิลด์กำหนดเอง) และชื่อ/อีเมลลูกค้าไม่ถูกแตะ", r.ownerName === NAMELESS && JSON.stringify({ ...r, ownerName: 0 }) === JSON.stringify({ ...row, ownerName: 0 }), r);
  }

  // ════════════════════════════ 4 กวาดทุก op อ่านของทะเบียนสด ════════════════════════════
  {
    const bad: Any[] = [], not200: string[] = []; let hit = 0, tried = 0;
    const query: Record<string, string> = { "contacts.search": `?q=${rand}`, "search": `?q=${rand}`, "contacts.brief": `?ids=${id.nn!.contact},${id.mail!.contact}`, "calendar.list": `?from=${day(-1)}&to=${day(1)}`, "activities.calls.prompt": `?contactId=${id.nn!.contact}`, "quotas.progress": `?ownerType=USER&ownerId=${uid.mail}`, "emails.threads.list": `?contactId=${id.nn!.contact}` };
    for (const o of CRM_OPS.filter((x) => x.kind === "read" && x.method === "GET")) {
      const kind = (o.path as string).split("/")[1]!;
      const own = { contacts: "contact", companies: "company", deals: "deal", activities: "activity" }[kind] as "contact" | undefined;
      const paths = !o.path.includes("{") ? [o.path] : o.path.includes("{tab}") ? ["overview", "forecast", "funnel", "reps", "activities", "lost", "sources", "scores"].map((t) => o.path.replace("{tab}", t))
        : own ? ["nn", "mail"].map((k) => o.path.replace(/\{\w+\}/, id[k]![own])) : kind === "teams" ? [o.path.replace("{id}", team.id)] : [o.path.replace(/\{\w+\}/g, "none")];
      for (const p of paths) {
        tried += 1; if (tried % 40 === 0) await cool();
        const r = await rest(K, "GET", `${p}${query[o.id] ?? ""}`);
        if (r.status === 200) hit += 1; else not200.push(`${o.id}=${r.status}`);
        if (leaks(r.text).length > 0) bad.push({ op: o.id, l: leaks(r.text) });
      }
    }
    const sim = await rest(K, "POST", "/assignment/simulate", { rows: [{ sourceKind: "CRM" }] }); if (leaks(sim.text).length > 0) bad.push({ op: "assignment.simulate" });
    console.log(`  ▸ กวาด ${tried} คำขอ · 200 = ${hit} · อื่น: ${not200.join(" ")} · simulate=${sim.status}`);
    chk("C8-S4.1", "ทุก op อ่าน (GET) ของทะเบียน + จำลองแจกลีด ด้วยคีย์ผู้ดูแล: ไม่มีอีเมลพนักงานทดสอบในคำตอบใด · ตอบ 200 เกิน 50 คำขอ", bad.length === 0 && hit > 50, { bad, hit, not200 });
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c8")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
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
    chk("C8-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C8 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
