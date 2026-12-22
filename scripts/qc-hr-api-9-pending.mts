// QC — HRAPI-9-FIX ▸ requirements that belong to shared assistant files (ai/secretary/inbox.ts · teach.ts · learn.ts) and are fixed on the integration branch, not here.
//   Default run = PENDING: the checks run for real and print PASS/FAIL, exit 0. After the merge with main + the integration fix run with QC_INTEGRATED=1: a FAIL is then a failure.
//   INT4 (FIX-4)  an approver must read the full account number / employer number he is confirming (inbox DTO of hr.bankProfile.update · hr.filingProfile.update · hr.bankPresets.create)
//   INT5 (FIX-5)  sending an HR proposal back with a reason must not copy its content (account no., tax id, names, void reason, amounts) into AiTrainingSample / AiLesson
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 [QC_INTEGRATED=1] pnpm exec tsx scripts/qc-hr-api-9-pending.mts
import { type Any, type Base, type Sev, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { NID, PAYER, world } from "./qc-hr-api-9-lib.mjs";

const SUITE = "qc-hr-api-9-pending";
const SLUG_PREFIX = "qc-hr-api9p-";
const ON = process.env.QC_INTEGRATED !== "0"; // HRAPI-INT-2: platform edits are in — enforced by default
const CHECKS = `
INT4|C|[db] inbox DTO for the OWNER who may approve: payer account starting with 0, employer SSO account starting with 0 and a preset constant starting with 0 are readable in full (not masked as phone numbers)
INT5|C|[db] OWNER sends 5 HR proposals back with a reason (once only / remember as rule): AiTrainingSample and AiLesson rows hold no account number, tax id, employer or signer name, employee name, void reason or amount; no "before" copy
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API9P-${id}`, "HRAPI-INT", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, (id === "Z1" || ON ? "GREEN" : "RED") as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API9P-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1200));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const HR_OPS = ((await import("@/lib/modules/hr/api/registry")) as Any).HR_OPS as Any[];
const nm = (id: string) => HR_OPS.find((o) => o.id === id).tool.name as string;
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);

async function db(): Promise<void> {
  const w = await world(P, fx, tag, SUITE);
  const { W, SA, A, TA, tool, prop, K } = w;
  const ZERO = { acct: "0123456780", sso: "0987654321", konst: "0112223334" };
  const PRESET = { name: "ชุดเลขศูนย์", kind: "CSV", columns: [{ field: "accountNo", header: "Acc" }, { field: "amount", header: "Amt" }, { field: "const", value: ZERO.konst, header: "Payer" }], includeHeader: true, includeSummary: false, amountStyle: "BAHT_2DP", dateStyle: "ISO_CE", encoding: "UTF8_BOM" };
  const asks: [string, Any, string][] = [
    ["bankProfile.update", { debitBankCode: "004", debitAccountNo: ZERO.acct }, ZERO.acct],
    ["filingProfile.update", { ssoAccountNo: ZERO.sso, employerName: "บริษัท ลับเฉพาะ จำกัด", signerName: "นางลับ ลงนาม" }, ZERO.sso],
    ["bankPresets.create", PRESET, ZERO.konst],
  ];
  const ids: string[] = [];
  const bad: string[] = [];
  const INBOX = (await import("@/lib/ai/secretary/inbox")) as Any;
  for (const [o, args, secret] of asks) {
    const p = await tool(K.full, nm(o), args); // คีย์ MCP เป็นผู้เสนอ — เจ้าของร้านเห็นครั้งแรกในกล่อง
    ids.push(p.proposalId);
    const full = (await prop(p.proposalId)).summary as string;
    const item = ((await INBOX.inboxForUser(W.owner.id, { tenantId: TA })) as Any[]).find((x) => x.id === p.proposalId);
    if (!full.includes(secret)) bad.push(`${o}: fixture`);
    if (!item?.canApprove || !item.summary.includes(secret)) bad.push(`${o}: canApprove=${item?.canApprove} ${String(item?.summary).slice(0, 200)}`);
  }
  chk("INT4", bad.length === 0, "readable", bad.join(" | ") || "ok");

  const TEACH = (await import("@/lib/ai/secretary/teach")) as Any;
  w.must(await w.FIL.issueTaxCertificate(SA.ctx, w.V(W.owner), { employeeId: SA.E.e1, taxYear: 2025, kind: "ANNUAL" }), "cert");
  const cert = await P.hrTaxCertificate.findFirst({ where: { systemId: A, voidedAt: null } });
  const more = [await tool(W.owner, nm("taxCerts.void"), { certId: cert.id, voidReason: "เหตุผลลับสุดยอด" }), await tool(W.owner, nm("filingPerson.update"), { employeeId: SA.E.e1, lastName: "นามสกุลลับ" })];
  ids.push(...more.map((x) => x.proposalId));
  const ctx = { tenantId: TA, actor: w.AIA.aiMemberActor(TA, W.owner.id, await w.mem(W.owner)) };
  const sent: Any[] = [];
  for (const [i, id] of ids.entries()) sent.push(await TEACH.rejectFor(ctx, id, { note: `ยังไม่ใช่ตอนนี้ ${"กขคงจ"[i]}`, remember: i % 2 ? "RULE" : "JOB" }));
  const samples = (await P.aiTrainingSample.findMany({ where: { tenantId: TA } })) as Any[];
  const lessons = (await P.aiLesson.findMany({ where: { tenantId: TA } })) as Any[];
  const text = JSON.stringify([samples, lessons]);
  const secrets = [...Object.values(ZERO), PAYER.taxId, PAYER.ssoAccountNo, ...Object.values(NID), "ลับเฉพาะ", "นางลับ", "นามสกุลลับ", "ลับสุดยอด", "เอกชัย", "บาท", "หนึ่งดี"];
  const leaked = secrets.filter((s) => text.includes(s));
  const before = samples.filter((s) => s.stepsJson?.before !== null && s.stepsJson?.before !== undefined).length;
  ck("INT5", { sent: sent.every((r) => r.ok), rows: samples.length >= ids.length && lessons.length >= 2, clean: leaked.length === 0, before: before === 0 }, `${JSON.stringify(sent)} samples=${samples.length} lessons=${lessons.length} before=${before} leaked=${leaked}`);
}

let crashed = "";
try {
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
for (const m of ["aiTrainingSample", "aiLesson"]) await P[m].deleteMany({ where: { tenantId: { in: fx.tenants } } });
const keys = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keys) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
const clean = chk("Z1", left.length === 0, "none", left.join(",") || "none");
const code = finish({ forced: true, crashed, missing: [] });
if (!ON) console.log(`PENDING — INT4 INT5 are enforced only with QC_INTEGRATED=1 (integration ticket)`);
process.exitCode = ON ? code : crashed || !clean ? 1 : 0;
await P.$disconnect?.();
