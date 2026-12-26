// QC — พิสูจน์ว่าเครื่องมืออ่านของผู้ช่วย/MCP ไม่เขียนฐานและไม่เรียกโมเดลของเรา (B2-R2 "ข้อสอบที่ต้องเพิ่ม")
//
// วิธี: โพรเซสแม่สร้างร้านชั่วคราว + แถวตัวอย่างของทุกชนิดที่เครื่องมือต้องใช้ แล้วเปิดโพรเซสลูกที่ต่อฐานแบบ `default_transaction_read_only=on`
//   ลูกเรียกเครื่องมืออ่านทุกตัวในรายชื่อยกเว้น (`risk-legacy-reads.ts`) + ทุกตัวที่ประกาศชั้น 1–2 ในนามเจ้าของร้าน
//   ดักทุกคำสั่ง SQL ที่ชั้น pg (เขียน = ฐานปฏิเสธ 25006 + จดไว้ แม้เครื่องมือกลืน error) · ดักโมเดล (resolveProvider → MockProvider) และ fetch
//   แต่ละตัวเรียก 2 รอบ: ร้านใหม่ (ยังไม่มีแถวค่าเริ่มต้น — จับการสร้างแถวตอนอ่าน) และร้านตัวอย่างที่มีข้อมูล (อ่านอย่างเดียว ไม่แตะ)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-ai-reads-no-write.mts
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const child = process.argv[2] === "--child";
if (!child) ((await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => unknown }).loadQcEnv();
/** ตั้งใจเขียน: งานบุคคลจดว่าใครเปิดดูเงินเดือน (บันทึกการดู) · ถังนับอัตราการเรียก */
const ALLOWED_TABLES = new Set(["AuditLog", "ChatRateBucket"]);
/** ตัวนับเพดานอัตราของเครื่องมืออ่าน (ยกเว้นแบบแคบ รายเครื่องมือ รายคำสั่ง SQL): `giftcards.balance` นับการค้นเลขบัตรกันไล่เดา
 *  (`countCardLookup` → `checkRateLimitDb("member:app-giftcard:…")` เก็บตัวนับเป็นแถว OpsEvent · ไม่มีเลขบัตร/ข้อมูลลูกค้าในแถว) — การเขียนอื่นของเครื่องมือนี้ยังต้องแดง */
const RATE_COUNTER_WRITES: Record<string, Set<string>> = { "member:giftcards.balance": new Set(["insert into OpsEvent"]) };
/** `proposes` = เครื่องมือที่ผลคือชุดข้อเสนอ (`tool.batch`) — เขียนได้เฉพาะ AiProposal ซึ่งคนต้องกดยืนยันอยู่ดี */
type Job = { name: string; id: string; module: string; tier: number | null; proposes: boolean; args: Any[] };
/** ไม่ตอบผลสำเร็จโดยตั้งใจ (ปฏิเสธก่อนถึงข้อมูล) — นับเป็นอธิบายได้ */
const REFUSES = new Map([
  ["contacts.lookup-tax-id", "ยังไม่ได้เชื่อมบริการภายนอก"], ["attendance.day", "ชี้ไปเครื่องมืออื่น"], ["leaveBalances.list", "ชี้ไปเครื่องมืออื่น"],
  ["marketplace.mappings", "ผู้ช่วยไม่มีสิทธิ์"], ["marketplace.preview", "ผู้ช่วยไม่มีสิทธิ์"], ["marketplace.imports", "ผู้ช่วยไม่มีสิทธิ์"],
]);
type Out = { name: string; ok: boolean; error: string | null; writes: string[]; model: number; net: string[]; views: number[] };

if (child) {
  const pg = ((await import("pg")) as Any).default;
  let sink: Out | null = null;
  const orig = pg.Client.prototype.query;
  const WRITE = /^\s*(?:with\b[\s\S]*?\)\s*)?(insert\s+into|update|delete\s+from|merge\s+into|truncate|alter|create|drop)\s+(?:only\s+)?(?:"?public"?\.)?"?(\w+)"?/i;
  pg.Client.prototype.query = function (this: Any, ...a: Any[]) {
    const text = String(typeof a[0] === "string" ? a[0] : (a[0]?.text ?? ""));
    const hit = WRITE.exec(text);
    // บันทึกการดู (AuditLog) = เขียนโดยตั้งใจ → ตอบเหมือนเขียนสำเร็จโดยไม่เขียน เพื่อพิสูจน์ส่วนที่เหลือของเครื่องมือต่อ
    if (hit && sink?.name !== "control" && hit[2] === "AuditLog" && /insert/i.test(hit[1]!)) {
      sink?.views.push(1);
      const ret = /RETURNING\s+([\s\S]+)$/i.exec(text)?.[1];
      const sql = ret ? `SELECT ${ret} FROM "AuditLog" LIMIT 1` : "SELECT 1";
      const cfg = typeof a[0] === "string" ? { text: sql } : { ...a[0], text: sql, values: [], name: undefined };
      const cb = a.find((x) => typeof x === "function");
      const p = orig.call(this, cfg).then((r: Any) => ({ ...r, command: "INSERT", rowCount: 1 }));
      return cb ? p.then((r: Any) => cb(null, r), cb) : p;
    }
    // ล็อกอ่านร่วม (FOR SHARE) ไม่เปลี่ยนข้อมูล แต่ธุรกรรมอ่านอย่างเดียวไม่รับ → ตัดคำออกแล้วเดินต่อ (FOR UPDATE ยังนับเป็นเขียน)
    if (/\bfor\s+share\b/i.test(text)) {
      const next = text.replace(/\bfor\s+share(\s+of\s+[\w", ]+)?/gi, "");
      return orig.apply(this, [typeof a[0] === "string" ? next : { ...a[0], text: next }, ...a.slice(1)]);
    }
    if (hit && sink) sink.writes.push(`${hit[1]!.toLowerCase().replace(/\s+/g, " ")} ${hit[2]}`);
    else if (sink && /\bfor\s+(update|no key update)\b|\b(nextval|setval|pg_advisory)/i.test(text)) sink.writes.push(`lock/seq ${text.slice(0, 60)}`);
    return orig.apply(this, a);
  };
  const { MockProvider } = (await import("@/lib/ai/provider" as string)) as Any;
  for (const k of Object.getOwnPropertyNames(MockProvider.prototype)) {
    if (k === "constructor" || typeof Object.getOwnPropertyDescriptor(MockProvider.prototype, k)?.value !== "function") continue;
    MockProvider.prototype[k] = async () => { if (sink) sink.model += 1; throw new Error("ข้อสอบ: ห้ามเรียกโมเดล"); };
  }
  globalThis.fetch = (async (u: Any) => { sink?.net.push(String(u?.url ?? u).slice(0, 80)); throw new Error("ข้อสอบ: ห้ามออกเครือข่าย"); }) as Any;
  const { prisma } = await import("@/lib/core/db");
  const P = prisma as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const plan = JSON.parse(readFileSync(process.argv[3]!, "utf8")) as { passes: { label: string; tenantId: string; userId: string; systems: Record<string, string>; jobs: Job[] }[] };
  // ตัวเทียบ: การเชื่อมนี้เขียนไม่ได้จริง และตัวดักเห็นการเขียน
  sink = { name: "control", ok: false, error: null, writes: [], model: 0, net: [], views: [] };
  const [ro] = (await P.$queryRawUnsafe("show default_transaction_read_only")) as Any[];
  const refused = await P.appNotification.updateMany({ where: { tenantId: "ไม่มี" }, data: { title: "x" } }).then(() => false, () => true);
  const out: { control: Any; passes: { label: string; results: Out[] }[] } = { control: { ro: ro?.default_transaction_read_only, refused, seen: sink.writes }, passes: [] };
  for (const p of plan.passes) {
    const results: Out[] = [];
    for (const j of p.jobs) {
      const o: Out = { name: j.name, ok: false, error: null, writes: [], model: 0, net: [], views: [] };
      sink = o;
      for (const args of j.args) {
        const actor = aiMemberActor(p.tenantId, p.userId, { role: "OWNER", unitAccess: ["*"], permissions: {} });
        const r = JSON.parse(await runTool({ tenantId: p.tenantId, actor, systemId: p.systems[j.module], conversationId: `u~${p.userId}~qc` }, j.name, args).catch((e: Error) => JSON.stringify({ error: `โยน ${e.message}` })));
        if (!r?.error) o.ok = true;
        else o.error ??= String(r.error).slice(0, 160);
      }
      await new Promise((r) => setTimeout(r, 5));
      results.push(o);
    }
    out.passes.push({ label: p.label, results });
  }
  sink = null;
  writeFileSync(process.argv[4]!, JSON.stringify(out));
  process.exit(0);
}

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 2500) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `RO-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [RO-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ro-${rand}`;
let T = "";
const USERS: string[] = [];
const dir = mkdtempSync(join(tmpdir(), "qc-ro-"));
try {
  const { LEGACY_READ_TOOLS, tierOf } = (await import("@/lib/api/risk" as string)) as Any;
  const { toolRegistry } = (await import("@/lib/ai/tools" as string)) as Any;
  T = (await P.tenant.create({ data: { name: `QC RO ${rand}`, slug: TAG } })).id;
  const u = await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } });
  USERS.push(u.id);
  await P.membership.create({ data: { userId: u.id, tenantId: T, role: "OWNER", permissions: {}, unitAccess: ["*"], acceptedAt: new Date() } });
  const unit = await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: "สาขา", slug: TAG } });
  const systems: Record<string, string> = {};
  for (const t of ["ACCOUNT", "CRM", "HR", "KANBAN", "MEMBER", "POS", "POINT", "REWARD", "COUPON", "MARKETING"]) {
    systems[t.toLowerCase()] = (await P.appSystem.create({ data: { tenantId: T, type: t, name: t, active: true, ...(t === "CRM" ? { settings: { crm: { uiVersion: 2, bridgesEnabled: true } } } : {}) } })).id;
    await P.appSystemUnit.create({ data: { tenantId: T, systemId: systems[t.toLowerCase()], unitId: unit.id, type: t } });
  }

  // ── แถวตัวอย่างจากโครงตารางจริง: เติมทุกคอลัมน์ที่บังคับ + สร้างแถวแม่ตาม FK ──
  const cols = (await P.$queryRawUnsafe(`select table_name t, column_name c, data_type d, udt_name u, is_nullable n, column_default dflt from information_schema.columns where table_schema='public'`)) as Any[];
  const fks = (await P.$queryRawUnsafe(`select k.table_name t, k.column_name c, u.table_name pt from information_schema.referential_constraints r join information_schema.key_column_usage k on k.constraint_name=r.constraint_name and k.constraint_schema=r.constraint_schema join information_schema.constraint_column_usage u on u.constraint_name=r.unique_constraint_name and u.constraint_schema=r.unique_constraint_schema where r.constraint_schema='public' and u.column_name='id'`)) as Any[];
  const enums = new Map<string, string>();
  for (const e of (await P.$queryRawUnsafe(`select t.typname n, e.enumlabel l from pg_enum e join pg_type t on t.oid=e.enumtypid order by e.enumsortorder`)) as Any[]) if (!enums.has(e.n)) enums.set(e.n, e.l);
  const id = () => `c${randomBytes(12).toString("hex")}`;
  const made: string[] = [];
  const row = async (table: string, sys: string | null, over: Any = {}): Promise<string> => {
    const v: Record<string, unknown> = {};
    for (const c of cols.filter((x) => x.t === table)) {
      if (c.c in over) { v[c.c] = over[c.c]; continue; }
      if (c.c === "tenantId") { v[c.c] = T; continue; }
      if (sys && /^(systemId|memberSystemId|crmSystemId)$/.test(c.c)) { v[c.c] = sys; continue; }
      if (c.n === "YES" || c.dflt !== null) continue;
      const fk = fks.find((f) => f.t === table && f.c === c.c);
      if (c.c === "id") v.id = id();
      else if (c.c === "unitId") v[c.c] = unit.id;
      else if (/userId$/i.test(c.c)) v[c.c] = u.id;
      else if (fk && fk.pt !== "Tenant") v[c.c] = await row(fk.pt, sys);
      else if (c.d === "USER-DEFINED") v[c.c] = enums.get(c.u);
      else if (/int|numeric|double|real/.test(c.d)) v[c.c] = 1;
      else if (c.d === "boolean") v[c.c] = false;
      else if (/timestamp|date/.test(c.d)) v[c.c] = new Date();
      else if (/json/.test(c.d)) v[c.c] = {};
      else if (c.d === "ARRAY") v[c.c] = [];
      else v[c.c] = `${c.c.slice(0, 8)}${randomBytes(3).toString("hex")}`;
    }
    const keys = Object.keys(v);
    const type = (k: string) => { const c = cols.find((x) => x.t === table && x.c === k)!; return c.d === "USER-DEFINED" ? `::"${c.u}"` : /json/.test(c.d) ? "::jsonb" : c.d === "ARRAY" ? `::${c.u.slice(1)}[]` : /timestamp/.test(c.d) ? "::timestamp" : c.d === "date" ? "::date" : ""; };
    await P.$executeRawUnsafe(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map((k, i) => `$${i + 1}${type(k)}`).join(",")})`, ...keys.map((k) => { const x = v[k]; return x instanceof Date ? x.toISOString() : x !== null && typeof x === "object" && !Array.isArray(x) ? JSON.stringify(x) : x; }));
    made.push(table);
    return String(v.id ?? "");
  };
  const failed: string[] = [];
  const fx = async (key: string, table: string, sys: string | null, over: Any = {}): Promise<[string, string]> => [key, await row(table, sys, over).catch((e: Error) => { failed.push(`${key}/${table}: ${e.message.slice(-160)}`); return "ไม่มี"; })];
  const S = systems;
  const customer = (await fx("customerId", "Customer", S.member!, { name: "ลูกค้า", memberCode: "QC1" }))[1];
  const emp = (await fx("employeeId", "HrEmployee", S.hr!, { linkedUserId: u.id, name: "พนักงาน" }))[1];
  const run = (await fx("runId", "HrPayrollRun", S.hr!, { periodKey: "2026-12", status: "APPROVED", approvedAt: new Date() }))[1];
  await fx("item", "HrPayrollItem", S.hr!, { runId: run, employeeId: emp });
  const ledger = (await fx("ledger", "AccountLedger", S.account!, { code: "1010" }))[1];
  const contact = (await fx("contactId", "CrmContact", S.crm!))[1];
  const object = (await fx("objectId", "CustomObject", S.crm!, { key: `obj${rand}`, titleFieldKey: "title" }))[1];
  const objectKey = `obj${rand}`;
  const message = (await fx("message", "CrmEmailMessage", S.crm!, { threadKey: `th${rand}`, contactId: contact }))[1];
  const F: Record<string, Record<string, unknown>> = {
    account: Object.fromEntries([
      await fx("assetId", "AccountFixedAsset", S.account!), await fx("chequeId", "AccountCheque", S.account!), await fx("contactId", "AccountContact", S.account!, { name: "ผู้ติดต่อ" }),
      await fx("documentId", "AccountDocument", S.account!, { docType: "INVOICE", grandTotal: 10700 }), await fx("financeAccountId", "AccountFinance", S.account!, { type: "BANK", ledgerAccountId: ledger }), await fx("journalId", "AccountJournalEntry", S.account!),
      await fx("productId", "AccountProduct", S.account!), await fx("purchaseOrderId", "AccountDocument", S.account!, { docType: "PURCHASE_ORDER", direction: "IN" }), await fx("recurringId", "AccountRecurringRule", S.account!), await fx("certId", "AccountDocument", S.account!, { docType: "WHT_CERT" }),
      await fx("billId", "AccountDocument", S.account!, { docType: "EXPENSE", direction: "IN", grandTotal: 10700, status: "AWAITING_PAYMENT" }), ["docType", "QUOTATION"], ["customer", { name: "ลูกค้า" }], ["items", [{ description: "ของ", qty: 1, unitPriceSatang: 100 }]], ["check", "TAXINV_INCOMPLETE"], ["key", "x"], ["direction", "OUT"], ["taxId", "0105500000001"], ["type", "BILLING_NOTE"], ["text", "ใบเสร็จ 100 บาท"], ["platform", "SHOPEE"],
      ["period", "2026-12"], ["periodKey", "2026-12"], ["branch", "00000"], ["kind", "profit-loss"], ["from", "2026-01"], ["to", "2026-12"], ["form", "PND3"], ["year", 2026],
    ]),
    crm: Object.fromEntries([
      await fx("activityId", "CrmActivity", S.crm!), await fx("companyId", "CrmCompany", S.crm!), await fx("dealId", "CrmDeal", S.crm!), ["contactId", contact], await fx("sequenceId", "CrmSequence", S.crm!), await fx("linkId", "CrmTrackedLink", S.crm!), await fx("recordId", "CustomRecord", S.crm!, { objectId: object }),
      ["threadKey", message && `th${rand}`], ["objectKey", objectKey], ["rows", [{ sourceKind: "WALK_IN" }]], ["name", "กฎ"], ["trigger", { event: "crm.contact.created" }], ["actions", [{ type: "WEBHOOK", params: { url: "https://hooks.example.com/x" } }]], ["from", "2026-12-01"], ["to", "2026-12-31"], ["tab", "overview"], ["q", "ก"],
    ]),
    hr: Object.fromEntries([
      ["employeeId", emp], ["runId", run], await fx("adjustmentId", "HrPayAdjustment", S.hr!, { employeeId: emp }), await fx("leaveId", "HrLeave", S.hr!, { employeeId: emp, status: "PENDING", startDate: new Date("2027-01-05"), endDate: new Date("2027-01-05") }), await fx("policyId", "HrLeavePolicy", S.hr!), await fx("fromEntryId", "HrRosterEntry", S.hr!, { employeeId: emp }),
      ["month", "2026-12"], ["period", "2026-12"], ["fromDate", "2027-01-05"], ["toDate", "2027-01-05"], ["taxYear", 2026], ["from", "2026-12-01"], ["to", "2026-12-07"], ["report", "time"],
    ]),
    kanban: { boardId: (await fx("boardId", "KanbanBoard", S.kanban!))[1] },
    member: Object.fromEntries([
      ["customerId", customer], await fx("campaignId", "MktCampaign", S.marketing!, { memberSystemId: S.member! }), await fx("journeyId", "AutomationRule", S.member!, { scope: "MEMBER_JOURNEY", trigger: { event: "member.created" }, actions: [] }), await fx("pairId", "PartyMergeCandidate", S.member!), await fx("reviewId", "MemberReview", S.member!, { customerId: customer, status: "NEW" }),
      await fx("segmentId", "MemberSegment", S.member!, { definition: { groups: [] } }), await fx("cardId", "StampCard", S.member!), await fx("tierId", "MemberTierDef", S.member!), ["jobId", "x"], ["points", 1], ["netSatang", 10000], ["code", "x"], ["definition", { groups: [] }], ["q", "ลูกค้า"], ["cart", { lines: [{ name: "ของ", qty: 1, unitPriceSatang: 10000 }] }], ["number", "GC-1"],
    ]),
    pos: Object.fromEntries([["unitId", unit.id], ["barcode", "885"], await fx("shiftId", "PosShift", S.pos!)]),
  };

  // ── งาน: รายชื่อยกเว้นทุกตัว + เครื่องมืออ่านที่ประกาศชั้น 1–2 ──
  const reg = new Map((toolRegistry() as Any[]).map((t) => [t.def.name as string, t]));
  const { MCP_EXCLUDED_TOOLS } = (await import("@/lib/mcp/tools" as string)) as Any;
  const jobs: Job[] = [];
  for (const m of ["account", "crm", "hr", "kanban", "member", "pos"]) {
    const ops = ((await import(`@/lib/modules/${m}/api/registry` as string)) as Any)[`${m.toUpperCase()}_OPS`] as Any[];
    for (const o of ops) {
      if (o.kind !== "read" || !o.tool || MCP_EXCLUDED_TOOLS.has(o.tool.name)) continue;
      if (!LEGACY_READ_TOOLS[m]?.has(o.id) && tierOf(o) > 2) continue;
      const p = reg.get(o.tool.name)?.def.parameters ?? {};
      const req: string[] = p.required ?? [];
      const enumOf = (k: string) => p.properties?.[k]?.enum as string[] | undefined;
      const pick = (k: string) => { const v = F[m]?.[k]; const e = enumOf(k); return e && !e.includes(v as string) ? e[0] : v; };
      const full = Object.fromEntries(req.map((k) => [k, pick(k)]));
      if (o.id === "wht.pnd") full.type = 3;
      if (o.id === "wht.filing-state") full.form = "3";
      if (o.id === "payment-files.preview") full.docIds = [F.account!.billId];
      if (o.id.startsWith("labor.")) full.day = "2026-12-24";
      if (m === "kanban" && o.tool.name === "kanban_card_detail") full.cardId = (await fx("cardId", "KanbanCard", S.kanban!))[1];
      if (o.id === "reports.profit-loss") Object.assign(full, { from: "2026-01", to: "2026-12" });
      jobs.push({ name: o.tool.name, id: o.id, module: m, tier: o.risk?.tier ?? null, proposes: o.tool.batch === true, args: [full] });
    }
  }
  const legacyN = Object.values(LEGACY_READ_TOOLS as Record<string, Set<string>>).reduce((n, s) => n + s.size, 0);

  // รอบสอง: ร้านตัวอย่างที่มีข้อมูลจริงของชุด QC (อ่านอย่างเดียว) — id จากแถวแรกของตารางเดียวกัน
  const passes: Any[] = [{ label: "ร้านใหม่", tenantId: T, userId: u.id, systems: S, jobs }];
  const tableOf: Record<string, string> = { contactId: "AccountContact", documentId: "AccountDocument", financeAccountId: "AccountFinance", journalId: "AccountJournalEntry", productId: "AccountProduct", assetId: "AccountFixedAsset", chequeId: "AccountCheque", recurringId: "AccountRecurringRule", customerId: "Customer", tierId: "MemberTierDef", unitId: "BusinessUnit", billId: "AccountDocument", employeeId: "HrEmployee", runId: "HrPayrollRun", leaveId: "HrLeave", adjustmentId: "HrPayAdjustment", fromEntryId: "HrRosterEntry", policyId: "HrLeavePolicy", campaignId: "MktCampaign", journeyId: "AutomationRule", pairId: "PartyMergeCandidate", reviewId: "MemberReview", segmentId: "MemberSegment", cardId: "StampCard", shiftId: "PosShift", dealId: "CrmDeal", companyId: "CrmCompany", activityId: "CrmActivity", sequenceId: "CrmSequence", linkId: "CrmTrackedLink" };
  const more: Record<string, string> = { financeAccountId: ` and "ledgerAccountId" is not null`, journeyId: ` and scope='MEMBER_JOURNEY'`, pairId: ` and status='OPEN'` };
  for (const [slug, mods] of [["siam-dive-qc", ["account", "crm"]], ["siam-dive-member-qc", ["member", "pos", "hr"]], ["siam-dive-hr-qc", ["hr"]]] as const) {
    const t = await P.tenant.findFirst({ where: { slug } });
    const own = t && (await P.membership.findFirst({ where: { tenantId: t.id, role: "OWNER", acceptedAt: { not: null } } }));
    if (!t || !own) continue;
    const sys: Record<string, string> = {};
    for (const m of mods) { const s = await P.appSystem.findFirst({ where: { tenantId: t.id, type: m.toUpperCase() }, orderBy: { createdAt: "asc" } }); if (s) sys[m] = s.id; }
    const ids: Record<string, string> = {};
    for (const [k, table] of Object.entries(tableOf)) { const [r] = (await P.$queryRawUnsafe(`select id from "${table}" where "tenantId"=$1${more[k] ?? ""} order by id limit 1`, t.id).catch(() => [])) as Any[]; if (r) ids[k] = r.id; }
    passes.push({ label: slug, tenantId: t.id, userId: own.userId, systems: sys, jobs: jobs.filter((j) => sys[j.module] && (mods as readonly string[]).includes(j.module)).map((j) => ({ ...j, args: j.args.map((a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, ids[k] && !(j.module === "crm" && k === "contactId") ? ids[k] : v]))) })) });
  }
  writeFileSync(join(dir, "plan.json"), JSON.stringify({ passes }));
  const url = new URL(process.env.DIRECT_URL!);
  url.searchParams.set("options", "-c default_transaction_read_only=on");
  const r = spawnSync("pnpm", ["exec", "tsx", "scripts/qc-ai-reads-no-write.mts", "--child", join(dir, "plan.json"), join(dir, "out.json")], { encoding: "utf8", env: { ...process.env, DATABASE_URL: url.toString(), DIRECT_URL: url.toString() }, timeout: 1_500_000, maxBuffer: 64 * 1024 * 1024 });
  const out = (() => { try { return JSON.parse(readFileSync(join(dir, "out.json"), "utf8")); } catch { return null; } })() as Any;
  if (!out) throw new Error(`โพรเซสลูกไม่จบ: ${(r.stderr ?? "").replace(/postgres\S+/g, "<url>").slice(-900)}`);
  chk("0", "ตัวเทียบ: การเชื่อมอ่านอย่างเดียวจริง (ฐานปฏิเสธการเขียน) และตัวดักเห็นคำสั่งเขียน", out.control.ro === "on" && out.control.refused === true && out.control.seen.length > 0, out.control);

  const all = (out.passes as Any[]).flatMap((p) => p.results.map((x: Out) => ({ ...x, pass: p.label as string })));
  const byName = new Map<string, Any[]>();
  for (const x of all) byName.set(x.name, [...(byName.get(x.name) ?? []), x]);
  const jobOf = new Map(jobs.map((j) => [j.name, j]));
  const wrote: string[] = [];
  const wroteDeclared: string[] = [];
  for (const [n, xs] of byName) {
    const w = [...new Set(xs.flatMap((x) => x.writes as string[]))].filter((s) => !ALLOWED_TABLES.has(s.split(" ").pop()!) && !(jobOf.get(n)!.proposes && s === "insert into AiProposal") && !RATE_COUNTER_WRITES[`${jobOf.get(n)!.module}:${jobOf.get(n)!.id}`]?.has(s));
    if (w.length === 0) continue;
    const j = jobOf.get(n)!;
    (j.tier === 2 ? wroteDeclared : wrote).push(`${j.module}:${j.id} → ${w.join(", ")}`);
  }
  chk("1", `เครื่องมืออ่าน ${jobs.length} ตัว (รายชื่อยกเว้น ${legacyN} รวมตัวที่ปิดจาก MCP): ไม่มีตัวไหนพยายามเขียนฐาน นอกจากที่ประกาศชั้น 2`, wrote.length === 0, wrote);
  console.log(`  ℹ️ ประกาศชั้น 2 เพราะเขียนแถวที่คำนวณซ้ำได้: ${wroteDeclared.join(" · ") || "-"}`);
  const model = [...byName].filter(([, xs]) => xs.some((x) => x.model > 0)).map(([n]) => `${jobOf.get(n)!.module}:${jobOf.get(n)!.id}`);
  const net = [...byName].filter(([, xs]) => xs.some((x) => x.net.length > 0)).map(([n, xs]) => `${jobOf.get(n)!.module}:${jobOf.get(n)!.id} ${xs.flatMap((x) => x.net)[0]}`);
  chk("2", "ไม่มีตัวไหนเรียกโมเดลของเรา", model.length === 0, model);
  chk("3", "ไม่มีตัวไหนออกเครือข่าย", net.length === 0, net);
  const viewed = [...byName].filter(([, xs]) => xs.some((x) => x.views.length > 0)).length;
  const proposers = jobs.filter((j) => j.proposes).map((j) => j.id);
  console.log(`  ℹ️ จดบันทึกการดูลง AuditLog โดยตั้งใจ ${viewed} ตัว · ผลเป็นชุดข้อเสนอ (เขียนแค่ AiProposal): ${proposers.join(" ")}`);
  const refused = [...byName].filter(([n, xs]) => REFUSES.has(jobOf.get(n)!.id) && !xs.some((x) => x.ok)).map(([n]) => `${jobOf.get(n)!.id} (${REFUSES.get(jobOf.get(n)!.id)})`);
  console.log(`  ℹ️ ปฏิเสธก่อนถึงข้อมูลเสมอ: ${refused.join(" · ")}`);
  // เขียนจริง (จดไว้แล้วข้างบน) ⇒ ฐานอ่านอย่างเดียวปฏิเสธ จึงตอบสำเร็จไม่ได้ — พฤติกรรมพิสูจน์แล้ว ไม่ใช่ "ยังไม่รู้"
  const never = [...byName].filter(([n, xs]) => !xs.some((x) => (x.writes as string[]).some((w) => !ALLOWED_TABLES.has(w.split(" ").pop()!))) && !REFUSES.has(jobOf.get(n)!.id) && !xs.some((x) => x.ok)).map(([n, xs]) => `${jobOf.get(n)!.module}:${jobOf.get(n)!.id} (${xs[0].error})`);
  const okN = [...byName].filter(([, xs]) => xs.some((x) => x.ok)).length;
  chk("4", `ตอบสำเร็จจริงอย่างน้อยหนึ่งรอบ ${okN}/${byName.size} · ยังพิสูจน์ไม่ได้ ${never.length} (ไม่ใช่ผ่าน)`, never.length <= 8, never);
  if (never.length > 0) console.log(`  ℹ️ ยังไม่ตอบสำเร็จสักรอบ (${never.length}): ${never.join(" | ").slice(0, 6000)}`);
  if (failed.length > 0) console.log(`  ℹ️ สร้างแถวตัวอย่างไม่ได้: ${failed.join(" | ").slice(0, 2000)}`);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-1200)} ${e.stack?.split("\n").filter((l) => l.includes("qc-ai-reads")).slice(0, 2).join(" ")}` : String(e));
} finally {
  rmSync(dir, { recursive: true, force: true });
  if (T) {
    let left = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((x) => x.table_name as string);
    for (let pass = 0; pass < 10 && left.length > 0; pass++) {
      const still: string[] = [];
      for (const t of left) try { await P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${T}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, T)]); } catch { still.push(t); }
      left = still;
    }
    await P.tenant.deleteMany({ where: { id: T } }).catch(() => undefined);
    await P.user.deleteMany({ where: { id: { in: USERS } } }).catch(() => undefined);
    const [tn, us] = [await P.tenant.count({ where: { id: T } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", tn === 0 && us === 0, `${left.join(" ")} ${tn} ${us}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC AI Reads No Write (B2-R2) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
