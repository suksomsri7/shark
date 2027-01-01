// QC — CRM ใบ C9 · ชั้นความเสี่ยงของเครื่องมือเขียนครบทุกตัว · ส่งถึงลูกค้า = ยืนยันสองชั้นเท่ากันทุกทาง · คำใบ้เครื่องมือตรงกับช่องที่มีจริง
// เกณฑ์: ledger/native-plan/crm/briefs/C9-notes.md
//
// ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrm9-<rand>`) ที่สร้างเองและลบเมื่อจบ · 🔴 ไม่มีอีเมลออกจริง: fetch ไป api.resend.com ถูกดักทุกครั้ง
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c9
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const realFetch = globalThis.fetch.bind(globalThis);
let mailCalls = 0;
globalThis.fetch = (async (input: Any, init?: Any): Promise<Response> => {
  const url = typeof input === "string" ? input : (input?.url ?? String(input));
  if (/resend\.com/i.test(url)) { mailCalls += 1; return new Response(JSON.stringify({ id: `qc_${mailCalls}` }), { status: 200, headers: { "content-type": "application/json" } }); }
  return realFetch(input, init);
}) as typeof fetch;

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1100) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm9-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const J = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };

/** ชั้นที่ตกลงไว้ของเครื่องมือเขียน 21 ตัวที่ C9 ประกาศ (ledger/native-plan/crm/RISK-TIERS.md) — เปลี่ยนชั้น = ต้องแก้ที่นี่ด้วยเจตนา */
const TIERS: Record<string, 2 | 3 | 4> = {
  "contacts.import.start": 4, "records.create": 3, "records.update": 3, "records.archive": 4,
  "emails.send": 3, "emails.schedule": 3, "emails.templates.upsert": 3,
  "sequences.create": 4, "sequences.enroll": 3, "sequences.stop": 3,
  "assignment.rules.create": 4, "scoring.rules.create": 4, "tracking.links.create": 3,
  "quotas.set": 3, "commissions.approve": 4, "portal.invite": 4,
  "pipelines.create": 3, "pipelines.update": 3, "stages.add": 3, "stages.update": 3, "stages.reorder": 2,
};
/** ยกชั้นตามช่องที่ส่ง */
const RAISED: [string, Any, number][] = [
  ["pipelines.update", { name: "x" }, 3], ["pipelines.update", { isDefault: true }, 3], ["pipelines.update", { stageOnQuoteAcceptedId: "s" }, 4], ["pipelines.update", { stageOnQuoteRejectedId: null }, 4],
  ["stages.update", { color: "x" }, 3], ["stages.update", { staleDays: 7 }, 3], ["stages.update", { probability: 10 }, 3], ["stages.update", { kind: "WON" }, 3],
];
/** เครื่องมือที่ส่งของถึงลูกค้าโดยตรง — ต้องยืนยันสองชั้นทุกตัว */
const TO_CUSTOMER = ["crm_send_email", "crm_schedule_email", "crm_enroll_sequence", "crm_portal_invite"];

try {
  const { CRM_OPS, matchOp } = (await import("@/lib/modules/crm/api/registry" as string)) as Any;
  const ct = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
  const { CRM_RISK } = (await import("@/lib/modules/crm/api/risk-tiers" as string)) as Any;
  const { tierOf, withRisk, needsProposal } = (await import("@/lib/api/risk" as string)) as Any;
  const { riskProblems } = (await import("@/lib/api/risk-problems" as string)) as Any;
  const { DESTRUCTIVE_KINDS } = (await import("@/lib/ai/kind-tables" as string)) as Any;
  const props = (await import("@/lib/ai/proposals" as string)) as Any;
  const aiTools = (await import("@/lib/ai/tools" as string)) as Any;
  const mcpTools = (await import("@/lib/mcp/tools" as string)) as Any;
  const op = (id: string) => (CRM_OPS as Any[]).find((o) => o.id === id);

  // ════════════════════════════ 1 ชั้นความเสี่ยง ════════════════════════════
  {
    const undeclared = (ops: Any[]) => ops.filter((o) => o.tool && o.kind !== "read" && !o.risk).map((o) => o.id as string);
    const miss = undeclared(CRM_OPS);
    chk("C9-T1.1", `เครื่องมือเขียนของ CRM ทุกตัว (${(CRM_OPS as Any[]).filter((o) => o.tool && o.kind !== "read").length}) ประกาศชั้นแล้ว — ไม่มีตัวตกเป็นค่าปริยาย`, miss.length === 0, `${miss.length} ตัว: ${miss.join(" ")}`);
    const fake = withRisk([{ id: "qc.newWrite", kind: "write", tool: { name: "crm_qc_new" } }], CRM_RISK) as Any[];
    chk("C9-T1.2", "ตัวตรวจจับได้จริง: เครื่องมือเขียนใหม่ที่ไม่มีแถว = ล้ม และตอนรันนับเป็นชั้น 4", undeclared(fake).join() === "qc.newWrite" && tierOf(fake[0]) === 4, fake);
    const off = Object.entries(TIERS).filter(([id, t]) => op(id)?.risk?.tier !== t).map(([id, t]) => `${id}: ควร ${t} ได้ ${op(id)?.risk?.tier ?? "ไม่ประกาศ"}`);
    chk("C9-T1.3", "ชั้นของ 21 ตัวตรงกับที่ตกลงไว้", off.length === 0, off.join(" · "));
    const up = RAISED.filter(([id, input, t]) => tierOf(op(id), { input }) !== t).map(([id, input, t]) => `${id} ${JSON.stringify(input)}: ควร ${t} ได้ ${tierOf(op(id), { input })}`);
    chk("C9-T1.4", "ยกชั้นตามช่องที่ส่ง (ขั้นอัตโนมัติเมื่อลูกค้าตอบใบเสนอราคา = 4 · นอกนั้นของสายงานและขั้น = 3)", up.length === 0, up.join(" · "));
    const keep = { "stages.reorder": 2, "sequences.enroll": 3, "sequences.stop": 3 }; const moved = Object.entries(keep).filter(([id, t]) => tierOf(op(id)) !== t || tierOf(op(id), { input: {} }) !== t).map(([id, t]) => `${id}: ควร ${t} ได้ ${tierOf(op(id))}`);
    chk("C9-T1.8", "สามตัวที่เจ้าของไม่ให้ยก (เรียงขั้น 2 · ใส่ลำดับ 3 · หยุดลำดับ 3) ไม่ถูกยกตาม และไม่มีเงื่อนไขยกชั้นซ่อน", moved.length === 0, moved.join(" · "));
    const nowProposal = ["records.update", "stages.update", "pipelines.update", "commissions.approve"].map((id) => { const o = op(id); const i = (ct.crmToolInfos() as Any[]).find((t) => t.opId === id); return `${id} ${o.kind} ${needsProposal("crm", o)} ${i?.danger} ${CRM_RISK.immediateReady}`; });
    chk("C9-T1.9", "ยกชั้นแล้วพฤติกรรมวันนี้เท่าเดิม: สี่ตัวยังเป็นเครื่องมือเขียนที่เป็นข้อเสนอ · จำนวนชั้นการยืนยันเท่าเดิม (อนุมัติค่าคอม = สองชั้น นอกนั้นชั้นเดียว) · ทำทันทีไม่ได้", nowProposal.join("|") === "records.update write true false null|stages.update write true false null|pipelines.update write true false null|commissions.approve write true true null", nowProposal);
    const bad = riskProblems({ name: "crm", ops: CRM_OPS, table: CRM_RISK, complete: false }) as string[];
    chk("C9-T1.5", "ตารางชั้นของ CRM ถูกรูป (คำสั่งมีจริง · ชั้น 2 มีคำสั่งย้อน · ช่องมีจริง)", bad.length === 0, bad.join(" · "));
    // ตลอดเส้น: ทะเบียน → REST (ตัวจับคู่ path) → ข้อเสนอ → รายการเครื่องมือ → MCP
    const line = Object.keys(TIERS).flatMap((id) => {
      const o = op(id); const info = (ct.crmToolInfos() as Any[]).find((t) => t.opId === id); const hit = matchOp(o.method, (o.path as string).split("/").filter(Boolean).map((s: string) => (s.startsWith("{") ? "x" : s)));
      const a = mcpTools.annotationsOf(o.tool.name);
      const out: string[] = [];
      if (hit?.op !== o || !hit?.op.risk) out.push(`${id}: REST ไม่ได้ตัวที่มีชั้น`);
      if (!needsProposal("crm", o) || !info?.write || !ct.isCrmKind(ct.crmKindOf(id))) out.push(`${id}: ไม่ใช่ข้อเสนอ`);
      if (a.readOnlyHint !== false || a.destructiveHint !== DESTRUCTIVE_KINDS.has(ct.crmKindOf(id))) out.push(`${id}: MCP ${JSON.stringify(a)}`);
      return out;
    });
    chk("C9-T1.6", "ชั้นอยู่บนคำสั่งตัวเดียวกันตลอดเส้น · ทุกตัวเป็นข้อเสนอ · ป้าย MCP ตรงกับขั้นยืนยัน", line.length === 0, line.join(" · "));
    const two = TO_CUSTOMER.filter((n) => { const i = (ct.crmToolInfos() as Any[]).find((t) => t.name === n); return !i?.danger || !DESTRUCTIVE_KINDS.has(ct.crmKindOf(i.opId)); });
    chk("C9-T1.7", "เครื่องมือที่ส่งถึงลูกค้าทุกตัวยืนยันสองชั้น", two.length === 0, two.join(" "));
  }

  // ════════════════════════════ 5 คำใบ้ตรงกับช่องที่มีจริง ════════════════════════════
  {
    const infos = ct.crmToolInfos() as Any[]; const names = new Set(infos.map((t) => t.name as string));
    const propsOf = (t: Any) => Object.keys(t.parameters.properties ?? {});
    /** ประโยคที่อ้างความสามารถของตัวเอง: ตัดประโยคที่บอกว่าทำไม่ได้ และประโยคที่ชี้ไปเครื่องมืออื่น */
    const claims = (t: Any) => String(op(t.opId).tool.hint ?? "").split(/(?<=[.;:])\s+/).filter((x) => !/\b(it does not|there is no|no tool|cannot|never|is not|not the)\b/i.test(x) && ![...x.matchAll(/crm_[a-z0-9_]+/g)].some((m) => m[0] !== t.name)).join(" ");
    /** คำในคำใบ้ → ช่องที่ต้องมีใน input (เครื่องมือเขียน) */
    const VOCAB: [RegExp, RegExp][] = [
      [/\bowner\b/i, /^(ownerUserId|userId)$/], [/\baddress\b/i, /address/i], [/\bon a channel\b|\bper channel\b/i, /channel/i], [/\blifecycle\b/i, /lifecycle/i],
      [/\bfor a contact\b|\bor a contact\b/i, /contactId/], [/\bgiven record\b/i, /^(recordId|contactId|dealId|companyId|activityId)$/], [/\btags?\b/i, /^(tags|add|remove)$/], [/\bclose date\b/i, /^expectedCloseAt$/], [/\bprobability\b/i, /^probability/], [/\btax id\b/i, /^taxId$/],
    ];
    const over = (list: Any[]) => list.flatMap((t) => VOCAB.filter(([w, p]) => w.test(claims(t)) && !propsOf(t).some((k) => p.test(k))).map(([w]) => `${t.name}: ${w.source}`));
    const SIX = ["crm_update_deal", "crm_update_company", "crm_set_contact_opt_out", "crm_set_lead_status", "crm_enroll_sequence", "crm_automation_dry_run"];
    const six = over(infos.filter((t) => SIX.includes(t.name)));
    chk("C9-T5.1", "คำใบ้ของ 6 ตัวไม่เอ่ยช่องที่ไม่มีใน input", SIX.every((n) => names.has(n)) && six.length === 0, six.join(" · "));
    const rest = over(infos.filter((t) => t.write && !SIX.includes(t.name) && !["crm_convert", "crm_import_contacts", "crm_issue_quotation", "crm_issue_invoice"].includes(t.name)));
    chk("C9-T5.2", "คำใบ้ของเครื่องมือเขียนตัวอื่นไม่เอ่ยช่องที่ไม่มีใน input", rest.length === 0, rest.join(" · "));
    const ghost = infos.flatMap((t) => [...JSON.stringify([op(t.opId).tool.hint, t.parameters]).matchAll(/crm_[a-z0-9_]+/g)].map((m) => m[0]).filter((n) => !names.has(n)).map((n) => `${t.name} → ${n}`));
    chk("C9-T5.3", "ทุกเครื่องมือที่คำใบ้อ้างถึงมีจริง", ghost.length === 0, ghost.join(" · "));
    // ทุกรหัสใน path: เครื่องมือที่คำใบ้บอกให้ไปหา ต้องเป็นตัวอ่านที่คืนของชนิดนั้น · crm_search คืนแค่ลูกค้า/บริษัท/ดีล
    const pathArg = infos.flatMap((t) => propsOf(t).map((k) => [t, k, String(t.parameters.properties[k]?.description ?? "")] as const).filter(([, k, d]) => /find it with/.test(d) || /^(sequenceId|enrollmentId|stageId|pipelineId|commissionId)$/.test(k) && op(t.opId).path.includes("{id}") && d !== ""));
    const wrong = pathArg.filter(([, k, d]) => /crm_search/.test(d) && !/^(contactId|companyId|dealId)$/.test(k)).map(([t, k]) => `${t.name}.${k}`);
    const enrollHint = String(op("sequences.enroll").tool.hint);
    chk("C9-T5.4", "รหัสที่ crm_search หาไม่ได้ ไม่ถูกบอกให้หาด้วย crm_search (ทั้งคำใบ้ของช่องและคำใบ้ของ crm_enroll_sequence)", pathArg.length > 20 && wrong.length === 0 && !/crm_search/.test(enrollHint) && /crm_sequences\b/.test(enrollHint), { n: pathArg.length, wrong, enrollHint });
    const merge = infos.filter((t) => /propos\w* a merge/i.test(t.description)).map((t) => t.name);
    chk("C9-T5.5", "ไม่มีคำใบ้ชวนเสนอรวมคนซ้ำ (ไม่มีเครื่องมือรวม)", merge.length === 0, merge.join(" "));
    const ascii = infos.filter((t) => /[^\x20-\x7E]/.test(t.description + JSON.stringify(t.parameters))).map((t) => t.name);
    chk("C9-T5.6", "คำอธิบายเครื่องมือเป็นอังกฤษล้วนตามกติกา", ascii.length === 0, ascii.join(" "), "MINOR");
  }

  // ═══ ร้าน · คน · ข้อมูล ═══
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const consents = (await import("@/lib/modules/crm/consents" as string)) as Any;
  const sequences = (await import("@/lib/modules/crm/sequences" as string)) as Any;
  const emails = (await import("@/lib/modules/crm/emails" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const mcpRoute = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const { newConversationId } = (await import("@/lib/ai/conversation-owner" as string)) as Any;
  const T = (await P.tenant.create({ data: { name: `C9ทดสอบ ${rand}`, slug: TAG } })).id as string; TENANTS.push(T);
  const SYS = (await createSystem(T, "CRM", `งานขาย ${rand}`)).id as string;
  await P.appSystem.update({ where: { id: SYS }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
  const boss = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } })).id as string; USERS.push(boss);
  const M = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  await P.membership.create({ data: { userId: boss, tenantId: T, ...M, acceptedAt: new Date() } });
  const cx = { tenantId: T, systemId: SYS, actorUserId: boss };
  const me = { userId: boss, ...M };
  const mkContact = async (n: number) => (await contacts.createContact(cx, me, { firstName: `ลูกค้า${n} ${rand}`, email: `c${n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true })).contact.id as string;
  const c1 = await mkContact(1), c2 = await mkContact(2);
  await consents.set(cx, me, c1, { channel: "EMAIL", granted: true, source: "STAFF" });
  const seq = (await sequences.createSequence(cx, me, { name: `ติดตาม ${rand}`, active: true, steps: [{ kind: "EMAIL", subject: "สวัสดี", body: "ทดสอบ" }] })).id as string;
  const key = await ak.createApiKey({ tenantId: T }, `${TAG} admin`, { scopes: expandBundles(["crm.admin"]), systemId: SYS, createdById: boss }); KEY_IDS.push(key.id);
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
  const actor = aiMemberActor(T, boss, M);
  const conv = newConversationId({ tenantId: T, actor }) as string;
  await P.aiConversation.create({ data: { id: conv, tenantId: T, title: TAG } });

  const propose = async (name: string, args: Any) => J(await aiTools.runTool({ tenantId: T, actor, conversationId: conv }, name, args));
  const press = (id: string, confirm2x: boolean) => props.executeProposal(M, { tenantId: T }, id, { userId: boss, confirm2x });
  const row = (id: string) => P.aiProposal.findFirst({ where: { id }, select: { status: true, risk: true } });
  const sent = async () => ({ mails: await P.crmEmailMessage.count({ where: { tenantId: T } }), enrolled: await P.crmSequenceEnrollment.count({ where: { tenantId: T } }), calls: mailCalls });
  const same = (a: Any, b: Any) => JSON.stringify(a) === JSON.stringify(b);

  // ════════════════════════════ 2 ยืนยันสองชั้นจริง (ผู้ช่วย) ════════════════════════════
  const levels: Record<string, Any> = {};
  for (const [no, name, args, done] of [
    ["1", "crm_send_email", { contactId: c1, subject: `ส่ง ${rand}`, body: "ทดสอบ" }, async () => (await P.crmEmailMessage.count({ where: { tenantId: T, subject: `ส่ง ${rand}`, status: { not: "QUEUED" } } })) === 1],
    ["2", "crm_schedule_email", { contactId: c1, subject: `ตั้งเวลา ${rand}`, body: "ทดสอบ", scheduledAt: new Date(Date.now() + 7 * 86_400_000).toISOString() }, async () => (await P.crmEmailMessage.count({ where: { tenantId: T, subject: `ตั้งเวลา ${rand}`, status: "QUEUED" } })) === 1],
    ["3", "crm_enroll_sequence", { sequenceId: seq, contactId: c2 }, async () => (await P.crmSequenceEnrollment.count({ where: { tenantId: T, sequenceId: seq, contactId: c2 } })) === 1],
  ] as [string, string, Any, () => Promise<boolean>][]) {
    const s0 = await sent();
    const p = await propose(name, args); const pid = String(p.proposalId ?? "");
    const r0 = pid ? await row(pid) : null; const s1 = await sent();
    const a = pid ? await press(pid, false) : null; const r1 = pid ? await row(pid) : null; const s2 = await sent();
    const b = pid ? await press(pid, true) : null; const r2 = pid ? await row(pid) : null; const s3 = await sent();
    const c = pid ? await press(pid, true) : null; const s4 = await sent();
    const ok2 = await done();
    levels[name] = { risk: r0?.risk, first: { ok: a?.ok, second: a?.needsSecondConfirm === true } };
    chk(`C9-T2.${no}`, `${name}: เสนอ = ไม่ส่ง · กดครั้งแรก = ถามอีกครั้ง ยังไม่ส่ง · กดครั้งที่สอง = ทำครั้งเดียว · กดซ้ำ = ไม่ทำอีก`,
      !!pid && r0?.status === "PENDING" && same(s0, s1) && a?.ok === false && a?.needsSecondConfirm === true && r1?.status === "PENDING" && same(s0, s2) && b?.ok === true && r2?.status === "EXECUTED" && ok2 && c?.ok === false && same(s3, s4),
      { p: cut(p, 200), r0, a, r1, s0, s2, b, r2, s3, ok2, c, s4 });
  }
  chk("C9-T2.4", "ส่งทันทีกับตั้งเวลาต้องการการยืนยันระดับเดียวกัน", same(levels.crm_send_email, levels.crm_schedule_email) && levels.crm_send_email?.risk === "DESTRUCTIVE", levels);

  // ════════════════════════════ 3 ทาง MCP (คีย์ภายนอก) ════════════════════════════
  {
    let rid = 0;
    const mcp = async (method: string, params: Any = {}) => { await P.chatRateBucket.deleteMany({ where: { key: { contains: key.id } } }); return J(await (await mcpRoute.POST(new Request("http://qc.local/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }))).text()); };
    const list = ((await mcp("tools/list"))?.result?.tools ?? []) as Any[];
    const ann = Object.fromEntries(["crm_send_email", "crm_schedule_email", "crm_enroll_sequence"].map((n) => [n, list.find((t) => t.name === n)?.annotations?.destructiveHint]));
    const s0 = await sent();
    const call = await mcp("tools/call", { name: "crm_send_email", arguments: { contactId: c1, subject: `เอ็มซีพี ${rand}`, body: "ทดสอบ" } });
    const p = await P.aiProposal.findFirst({ where: { tenantId: T, kind: "crm.emails.send", status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { id: true, risk: true } });
    const a = p ? await press(p.id, false) : null; const s1 = await sent();
    const b = p ? await press(p.id, true) : null; const s2 = await sent();
    chk("C9-T3.1", "MCP: ป้ายบอกว่าต้องยืนยันสองชั้นทั้งสามตัว · ส่งอีเมล = ข้อเสนอสองชั้น · ครั้งแรกไม่ส่ง · ครบแล้วส่งหนึ่งฉบับ",
      Object.values(ann).every((x) => x === true) && p?.risk === "DESTRUCTIVE" && a?.needsSecondConfirm === true && same(s0, s1) && b?.ok === true && s2.mails === s0.mails + 1, { ann, call: cut(call, 200), p, a, b, s0, s1, s2 });
  }

  // ════════════════════════════ 4 คนส่งเอง / REST = เหมือนเดิม ════════════════════════════
  {
    const s0 = await sent();
    const r = await v1.POST(new Request("http://x/api/v1/crm/emails/send", { method: "POST", headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", "idempotency-key": `${TAG}-rest` }, body: JSON.stringify({ contactId: c1, subject: `เรสต์ ${rand}`, body: "ทดสอบ" }) }), { params: Promise.resolve({ path: ["emails", "send"] }) });
    const s1 = await sent();
    const seen: Any[] = [];
    await emails.sendEmail(cx, me, { contactId: c1, subject: `หน้าเว็บ ${rand}`, bodyHtml: "<p>ทดสอบ</p>" }, { transport: async (m: Any) => { seen.push(m); return { ok: true, providerId: "qc" }; } });
    const s2 = await sent();
    chk("C9-T4.1", "REST ด้วยคีย์ และบริการที่หน้าเว็บเรียก: ส่งในคำขอเดียวเหมือนเดิม ไม่ถามยืนยัน", r.status === 200 && s1.mails === s0.mails + 1 && seen.length === 1 && s2.mails === s1.mails + 1 && op("emails.send").kind === "write", { status: r.status, s0, s1, s2, seen: seen.length });
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c9")).slice(0, 3).join(" ")}` : String(e));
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
    chk("C9-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C9 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
