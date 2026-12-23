// QC — HRAPI-3: decision ops (leave · time correction · swap · overtime · request inbox · publish roster · clock for an employee · recompute a day)
//   Twin technique (qc-hr-api-svc): system A = the REAL server action of the screen (user cookie) · system W = the op through its real door
//   (REST key · tool proposal + executeProposal) — rows, history, events and notifications must be equal.
//   Matrix: a key proposes, then every kind of person presses confirm on own-branch / other-branch / loaned employees.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-3.mts
import { type Any, type Def, type Who, HR_FORBIDDEN_DTO_KEYS, addDay, canon, cleanupFx, dbDate, errText, keysDeep, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf, vOf } from "./qc-hr-lib.mjs";
import { HR_LEAVE } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { buildWorld, diffState, fd, grant, nextScope, norm, settle, type World } from "./qc-hr-api-svc-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";

const SUITE = "qc-hr-api-3";
const SLUG_PREFIX = "qc-hr-api3-";
type Side = "A" | "W";
type E = "A" | "B" | "L";
/** คำขอ/งานหนึ่งชิ้นบนฝั่งหนึ่ง: args = พารามิเตอร์ + input ของเครื่องมือ */
type H = { args: Any; path: string; body: Any; act?: (w: Who) => Promise<Any>; ids: string[]; done: () => Promise<boolean>; spoil?: () => Promise<unknown>; undo?: () => Promise<unknown> };
type OpT = { id: string; tool: string; rest: boolean; make: (s: Side, e: E, x?: Any) => Promise<H>; keys: Record<string, boolean>; /** ผู้จัดการสาขา A ที่ไม่มีคีย์ชัด */ plainMgr: boolean; alts: (h: H) => Promise<Any> };
const OP_IDS = ["leaves.decide", "leaves.decideBatch", "leaves.revoke", "corrections.decide", "swaps.decide", "otRequests.decide", "otRequests.revoke", "requests.decideBatch", "roster.publish", "attendance.clockFor", "attendance.recompute"] as const;
const TOOL_ONLY = [...OP_IDS]; // มติผู้คุม 22 ธ.ค.: ทุกอย่างที่กลายเป็นค่าจ้างต้องมีคนยืนยัน · ORACLE-EDIT (HRAPI-24-FIX · B1): รวม roster.publish ทุกช่วงวัน ◂
const REQ_IDS = OP_IDS.filter((x) => !["roster.publish", "attendance.clockFor"].includes(x));

const T = (id: string, t: string): Def => [`API3-${id}`, "HRAPI-3", "CRITICAL", "GREEN", t] as const;
const CHECKS: Def[] = [
  T("S1", "registry: 11 ops, tier/channel/scope/risk as declared · all of them tier 3 tool-only with an explicit risk, batches two-step · no op on hr.leave.decide"),
  ...["leaves.decide.APPROVED", "leaves.decide.REJECTED", "leaves.decideBatch", "leaves.revoke", "corrections.decide.APPROVED", "corrections.decide.REJECTED", "swaps.decide.APPROVED", "swaps.decide.REJECTED", "otRequests.decide.APPROVED", "otRequests.decide.REJECTED", "otRequests.revoke", "requests.decideBatch.APPROVED", "requests.decideBatch.REJECTED", "roster.publish", "attendance.clockFor", "attendance.recompute"].map((x) => T(`T.${x}`, `twin: ${x} = the screen action (rows, history, events, notifications)`)),
  ...OP_IDS.map((x) => T(`V.${x}`, `matrix ${x}: OWNER · branch manager own/loaned/other branch · STAFF with the key · without · the person concerned — refused = nothing written, still PENDING`)),
  ...OP_IDS.map((x) => T(`P.${x}`, `proposal ${x}: changed while the card waited = stale, not written · right person = written once · replay = nothing more`)),
  ...OP_IDS.map((x) => T(`G.${x}`, `card ${x}: every input field is on the card and a change shows`)),
  T("K1", "REST: key without the scope = 403 scope_missing on every op · old hr-leave key reaches none of them (REST and tool)"),
  T("K2", "REST by key: every decision, clock and recompute op = 403 human_confirmation_required with the tool name, nothing written"),
  T("K3", "roster.publish by key: this week / today / past / next week / next month = 403, drafts kept and the judgement unchanged · the same draft confirmed by a person does change the judgement and the card says so"),
  T("N1", "404 same body: random id · row of another HR system · row of another shop · nothing written"),
  T("I1", "roster.publish by a key never runs on REST: same Idempotency-Key twice = the same 403, nothing written; the proposal of the key writes once"),
  T("I2", "self: the decider's own leave / correction / swap, and a correction they filed = 409 code=SELF_DECISION, unchanged"),
  T("C1", "approval chain: leave, correction, swap in a chain — screen action, op (409 IN_APPROVAL_CHAIN), batch item and proposal all refuse, unchanged"),
  T("C2", "a leave approved by the chain cannot be revoked (DECIDED_BY_CHAIN), same as the screen action"),
  T("M1", "state machine: decide twice · revoke a pending one · re-approve a rejected one = 409 STALE, unchanged"),
  T("M2", "approved payroll month: recompute = PAYROLL_APPROVED, day unchanged · correction = cancelled, code ends in _CANCELLED"),
  T("B1", "batch op: mixed result = 200 partial with a reason per item · none succeeded = error · duplicates 422 · more than 20 = 422"),
  T("B2", "batch proposal: partial result is said on the card answer, not 'done' · all refused = FAILED"),
  T("B3", "inbox: reject without a reason = 422 · reason kept in history only · OT / ADJUSTMENT / CERT not accepted"),
  T("R1", "recompute is idempotent: stale day changes once, then changed=false and no new version"),
  T("U1", "publish: card says shifts, people, dates, branch · nothing to publish = refused proposal, op published=0 · bad range 422 · unknown branch 404"),
  T("Q1", "clock: no time/location/device/photo accepted · repeat within 60 s = deduped, one row · ended employee 404"),
  T("H1", "hr_leaves_decide serves persons and keys; hr_decide_leave stays refused for keys"),
  T("F1", "no reason / note text and no forbidden field in any answer, card or API history"),
  T("Z1", "no residue"),
];
const { chk, finish } = makeRegistry(SUITE, "API3-", CHECKS);

const { P, coreHash } = await qc4Env(SUITE);
const inScope = await nextScope(SUITE); // ก่อนโหลดโมดูลที่ลาก next/headers
const imp = async (s: string) => (await import(s)) as Any;
const M: Any = {
  sys: await imp("@/lib/modules/system/service"), act: await imp("@/lib/modules/hr/actions"), corr: await imp("@/lib/modules/hr/correction-actions"), swap: await imp("@/lib/modules/hr/swap-actions"), ot: await imp("@/lib/modules/hr/ot-actions"),
  att: await imp("@/lib/modules/hr/attendance-actions"), ros: await imp("@/lib/modules/hr/roster-actions"), inb: await imp("@/lib/modules/hr/inbox-actions"),
  svc: await imp("@/lib/modules/hr/service"), otS: await imp("@/lib/modules/hr/ot"), corrS: await imp("@/lib/modules/hr/correction"), pay: await imp("@/lib/modules/hr/payroll"), appr: await imp("@/lib/modules/approval/service"),
};
const REG = await imp("@/lib/modules/hr/api/registry");
const RT = await imp("@/app/api/v1/hr/[...path]/route");
const TOOLS = await imp("@/lib/ai/tools");
const PROPS = await imp("@/lib/ai/proposals");
const AIA = await imp("@/lib/ai/actor");
const CONV = await imp("@/lib/ai/conversation-owner");
const BR = await imp("@/lib/modules/hr/api/tools");
const ACT = await imp("@/lib/modules/hr/api/actor");
const RUN = await imp("@/lib/api/run");
const RESP = await imp("@/lib/api/respond");
const JUDGE = await imp("@/lib/modules/hr/judge");
const AK = await imp("@/lib/api-keys/service");
const STALE_TH = (await imp("@/lib/modules/hr/ai-rules")).HR_AI_TEXT.th.stale as string;

const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);
const SECRET = `ความลับทางการแพทย์${tag}`;
const said: unknown[] = []; // ทุกคำตอบ/การ์ด — ตรวจของต้องห้ามตอนจบ
const outside: unknown[] = []; // HRAPI-INT-3 ▸ เฉพาะที่ผู้เรียกภายนอก (คีย์ REST · คีย์ผ่านเครื่องมือ) ได้รับ — ต้องไม่มีการ์ดเต็มเลย
const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
let seq = 0;

const guard = async (id: string, fn: () => Promise<string[]>) => {
  try {
    const bad = await fn();
    chk(id, bad.length === 0, "as titled", bad.join(" ¦ ").slice(0, 1500));
  } catch (e) {
    chk(id, false, "as titled", `CRASH ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`);
  }
};
/** แถวของพนักงานในบอร์ด (ไม่ผูกกับรูปของ DTO) */
const findRow = (v: Any, id: string): Any => {
  if (!v || typeof v !== "object") return null;
  if (!Array.isArray(v) && v.employeeId === id) return v;
  for (const x of Object.values(v)) {
    const r = findRow(x, id);
    if (r) return r;
  }
  return null;
};
const need = (o: Record<string, unknown>, note: unknown = ""): string[] => Object.entries(o).filter(([, v]) => !v).map(([k]) => `${k} ${typeof note === "string" ? note : JSON.stringify(note)}`.slice(0, 500));

async function main(): Promise<void> {
  const W: World = await buildWorld(P, fx, M, tag);
  const ctx = (s: Side) => ({ tenantId: W.T, systemId: W.sys[s] });
  const { owner, mgrA, filer } = W.who as Record<string, Who>;
  const mk = (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>) => fx.mkUser(W.T, t, `QC ${t} ${tag}`, r, ua, p) as Promise<Who>;
  const mgrKey = await mk("mgrkey", "MANAGER", [W.uA], { "hr.employee.create": true, "hr.payroll.read": true }); // ผู้จัดการสาขา A ที่มีคีย์ชัด + เห็นเงินเดือน
  const staffKey = await mk("staffkey", "STAFF", ["*"], {});
  const none = await mk("none", "STAFF", ["*"], { "hr.leave.read": true });
  const asker = await mk("asker", "MANAGER", ["*"], {}); // ผู้ยื่นแทนของทุกคำขอ (ไม่ใช่ผู้ตัดสิน)
  // เพื่อนร่วมสาขาของคู่สลับกะ + กะ
  const mate = {} as Record<"A" | "B", Record<Side, string>>;
  const shift = {} as Record<Side, string>;
  for (const s of ["A", "W"] as const) {
    for (const [k, u] of [["A", W.uA], ["B", W.uB]] as const) (mate[k] ??= {} as Any)[s] = await fx.mkEmp(W.T, W.sys[s], `เพื่อน ${k}`, { unitId: u, startDate: "2025-01-01", status: "ACTIVE" });
    shift[s] = (await P.hrShift.create({ data: { ...ctx(s), unitId: null, name: "กะเช้า", startMin: 480, endMin: 1020, breakMin: 60 } })).id;
    W.labels.set(shift[s], "SHIFT").set(mate.A[s], "MA").set(mate.B[s], "MB");
    for (const e of [W.emp.A[s], W.emp.B[s], W.emp.L[s]]) await M.pay.setSalaryProfile(ctx(s), { employeeId: e, baseSalarySatang: 2_000_000 });
    const r = await M.otS.saveOtPolicy(ctx(s), vOf(owner!), { maxAheadDays: 90 });
    if (!r.ok) throw new Error(`otPolicy ${r.reason}`);
  }
  for (const [k, w] of Object.entries({ mgrKey, staffKey, none, asker })) W.labels.set(w.id, `U:${k}`);

  // ── doors ──
  const key = async (label: string, scopes: string[]) => {
    const k = await AK.createApiKey({ tenantId: W.T }, `QC API3 ${label}`, { scopes, systemId: W.sys.W, createdById: owner!.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes };
  };
  const K = { full: await key("full", [...HR_LEAVE, "hr.time.decide", "hr.time.write", "hr.roster.write"]), legacy: await key("legacy", [...HR_LEAVE]), other: await key("other", [...HR_LEAVE, "hr.requests.read"]) };
  let idem = 0;
  const calm = () => P.chatRateBucket.deleteMany({ where: { OR: [{ key: { contains: K.full.id } }, { key: { contains: K.legacy.id } }, { key: { contains: K.other.id } }] } }).catch(() => undefined);
  const rest = async (k: Any, path: string, body: unknown, o: { idem?: string | null } = {}) => {
    await calm();
    const headers: Record<string, string> = { authorization: `Bearer ${k.raw}`, "content-type": "application/json" };
    const ik = o.idem === undefined ? `api3-${tag}-${++idem}` : o.idem;
    if (ik) headers["idempotency-key"] = ik;
    const r: Response = await RT.POST(new Request(`http://x/api/v1/hr${path}`, { method: "POST", headers, body: JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const b = JSON.parse((await r.text()) || "{}");
    said.push(b);
    outside.push(b);
    return { st: r.status, code: b?.error?.code ?? "", hint: String(b?.error?.hint ?? ""), th: String(b?.error?.message_th ?? ""), data: b?.data, body: b };
  };
  const mem = (x: Who) => P.membership.findFirst({ where: { tenantId: W.T, userId: x.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const actorOf = async (x: Any) => (x.raw ? AIA.aiApiKeyActor({ tenantId: W.T, keyId: x.id, scopes: x.scopes, systemId: W.sys.W }) : AIA.aiMemberActor(W.T, x.id, await mem(x)));
  const convs = new Map<string, string>();
  const chat = async (x: Any): Promise<string> => {
    if (!convs.has(x.id)) convs.set(x.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: W.T, actor: await actorOf(x) }), tenantId: W.T, title: "qc api3" } })).id);
    return convs.get(x.id)!;
  };
  const tool = async (x: Any, name: string, args: Any): Promise<Any> => {
    const r = JSON.parse(await TOOLS.runTool({ tenantId: W.T, actor: await actorOf(x), conversationId: await chat(x), systemId: W.sys.W }, name, args));
    said.push(r);
    if (x.raw) outside.push(r);
    return r;
  };
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  /** กดยืนยัน — ย้ายข้อเสนอไปแชทของผู้กดก่อน (ด่าน "เห็นบทสนทนาไหม" ของแพลตฟอร์มไม่ใช่สิ่งที่ทดสอบที่นี่) */
  const confirm = async (x: Who, id: string) => {
    if ((await prop(id))?.conversationId !== (await chat(x))) await P.aiProposal.update({ where: { id }, data: { conversationId: await chat(x) } });
    const r = await PROPS.executeProposal(await mem(x), { tenantId: W.T }, id, { userId: x.id, confirm2x: true });
    said.push(r.note);
    return r as { ok: boolean; note: string };
  };
  /** ตัวรัน op ในนามคนที่กดยืนยัน (ชั้นใต้ข้อเสนอ) — เห็นรหัสของคำปฏิเสธที่การ์ดไม่แสดง */
  const go = async (path: string, body: Any, who: Who = owner!) => {
    const m = REG.matchOp("POST", path.split("/").filter(Boolean));
    if (!m) throw new Error(`no op ${path}`);
    const no = (e: Any) => ({ st: e.status as number, code: String(e.code), hint: String(e.hint ?? ""), th: String(e.message_th ?? ""), data: undefined as Any, body: { error: { code: e.code, message_th: e.message_th, hint: e.hint } } as Any });
    let out;
    const v = RUN.validateOpInput(m.op, body);
    if (!v.ok) out = no({ status: 422, code: "validation" });
    else {
      try {
        const person = await ACT.loadHrPerson(W.T, who.id);
        const n = `api3-go-${tag}-${++idem}`;
        const actor = ACT.hrPersonActor("user", ctx("W"), person, m.op);
        if (m.op.id === "attendance.clockFor") ACT.bindHrOp(actor, m.op.id, { at: new Date().toISOString(), mark: "" }); // ORACLE-EDIT (HRAPI-24-FIX · F4): the time comes from the card ◂
        const r = await RUN.runOpAsActor(m.op, actor, { input: v.input, params: m.params, requestId: n, idempotencyKey: n });
        out = { st: 200, code: "", hint: "", th: "", data: r.data as Any, body: { data: r.data } as Any };
      } catch (e) {
        out = no(RESP.mapError(e));
      }
    }
    said.push(out.body);
    return out;
  };
  const propose = async (x: Any, o: OpT, h: H): Promise<string> => {
    const r = await tool(x, o.tool, h.args);
    if (typeof r?.proposalId !== "string") throw new Error(`propose ${o.id}: ${JSON.stringify(r).slice(0, 300)}`);
    said.push((await prop(r.proposalId)).summary);
    return r.proposalId;
  };

  // ── เป้าหมายของแต่ละ op (คู่แฝดสร้างเหมือนกัน) ──
  const used: Record<string, number> = {};
  const nth = (s: Side, k: string) => (used[`${s}:${k}`] = (used[`${s}:${k}`] ?? 0) + 1) - 1;
  const leaveRow = async (s: Side, emp: string, o: Any = {}) => {
    const day = addDay("2029-01-01", nth(s, "leave") * 3);
    const id = (await M.svc.requestLeave(ctx(s), { employeeId: emp, type: "PERSONAL", fromDate: day, toDate: day, reason: SECRET, actorUserId: filer!.id })).id as string;
    if (o.approved) await M.svc.decideLeave(ctx(s), id, "APPROVED", filer!.id, { from: "PENDING" });
    return id;
  };
  const corrRow = async (s: Side, emp: string) => {
    const day = addDay(today, -1 - nth(s, `corr:${emp}`));
    await P.hrTimeCorrection.updateMany({ where: { employeeId: emp, status: "PENDING" }, data: { status: "CANCELLED" } }); // เพดาน 5 คำขอค้าง
    const r = await M.corrS.requestCorrection(ctx(s), vOf(asker), { action: "ADD", kind: "IN", at: new Date(`${day}T08:00:00+07:00`), reason: SECRET, employeeId: emp });
    if (!r.ok) throw new Error(`correction ${r.reason}`);
    return r.id as string;
  };
  const entry = async (s: Side, emp: string, unitId: string, day: string, published = true) =>
    (await P.hrRosterEntry.create({ data: { ...ctx(s), employeeId: emp, date: dbDate(day), shiftId: shift[s], unitId, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published, publishedAt: published ? new Date() : null } })).id as string;
  const swapRow = async (s: Side, emp: string, e: E) => {
    const [u, k] = e === "B" ? [W.uB, "B" as const] : [W.uA, "A" as const];
    const n = nth(s, "swap") * 2;
    const [a, b] = [await entry(s, emp, u, addDay("2027-08-01", n)), await entry(s, mate[k][s], u, addDay("2027-08-01", n + 1))];
    const id = (await P.hrShiftSwapRequest.create({ data: { ...ctx(s), requesterEmployeeId: emp, fromEntryId: a, targetEmployeeId: mate[k][s], toEntryId: b, status: "PENDING", reason: SECRET, requestedByUserId: asker.id, peerDecidedAt: new Date(), createdAt: new Date(Date.now() + 2_000) } })).id as string;
    return { id, entries: [a, b] };
  };
  const otRow = async (s: Side, emp: string, approved = false) => {
    const day = addDay(today, 2 + nth(s, "ot"));
    const r = await M.otS.requestOt(ctx(s), vOf(asker), { employeeId: emp, date: day, start: "18:00", end: "20:00", reason: SECRET });
    if (!r.ok) throw new Error(`ot ${r.reason}`);
    if (approved) {
      const d = await M.otS.decideOtRequest(ctx(s), vOf(owner!), r.id, "APPROVED");
      if (!d.ok) throw new Error(`ot approve ${d.reason}`);
    }
    return r.id as string;
  };
  const st = async (model: string, id: string) => (await P[model].findUnique({ where: { id } }))?.status as string | undefined;
  const emp = (s: Side, e: E) => W.emp[e][s];
  const link = (id: string, userId: string | null) => P.hrEmployee.update({ where: { id }, data: { linkedUserId: userId } });

  const OPS: OpT[] = [
    {
      id: "leaves.decide", tool: "hr_leaves_decide", rest: false, keys: { "hr.leave.decide": true }, plainMgr: true,
      make: async (s, e, x = {}) => {
        const id = x.id ?? (await leaveRow(s, emp(s, e)));
        const decision = x.decision ?? "APPROVED";
        return { args: { leaveId: id, decision }, path: `/leaves/${id}/decision`, body: { decision }, ids: [id], act: () => M.act.decideLeaveAction(fd({ systemId: W.sys[s], leaveId: id, status: decision })), done: async () => (await st("hrLeave", id)) !== "PENDING", spoil: () => M.svc.decideLeave(ctx(s), id, "REJECTED", filer!.id, { from: "PENDING" }) };
      },
      alts: async () => ({ decision: "REJECTED" }),
    },
    {
      id: "leaves.decideBatch", tool: "hr_leaves_decide_batch", rest: false, keys: { "hr.leave.decide": true }, plainMgr: true,
      make: async (s, e, x = {}) => {
        const ids: string[] = x.ids ?? [await leaveRow(s, emp(s, e)), await leaveRow(s, emp(s, e))];
        const decision = x.decision ?? "APPROVED";
        return { args: { leaveIds: ids, decision }, path: "/leaves/decisions", body: { leaveIds: ids, decision }, ids, act: () => M.act.bulkDecideLeaveAction(W.sys[s], { status: "idle" }, fd({ leaveIds: ids, status: decision })), done: async () => (await Promise.all(ids.map((i) => st("hrLeave", i)))).some((v) => v !== "PENDING"), spoil: () => M.svc.decideLeave(ctx(s), ids[1], "REJECTED", filer!.id, { from: "PENDING" }) };
      },
      alts: async () => ({ decision: "REJECTED", leaveIds: [await leaveRow("W", emp("W", "B"))] }),
    },
    {
      id: "leaves.revoke", tool: "hr_leaves_revoke", rest: false, keys: { "hr.leave.decide": true }, plainMgr: true,
      make: async (s, e) => {
        const id = await leaveRow(s, emp(s, e), { approved: true });
        return { args: { leaveId: id }, path: `/leaves/${id}/revoke`, body: {}, ids: [id], act: () => M.act.decideLeaveAction(fd({ systemId: W.sys[s], leaveId: id, status: "REJECTED", from: "APPROVED" })), done: async () => (await st("hrLeave", id)) !== "APPROVED", spoil: () => M.svc.decideLeave(ctx(s), id, "REJECTED", filer!.id, { from: "APPROVED" }) };
      },
      alts: async () => ({}),
    },
    {
      id: "corrections.decide", tool: "hr_corrections_decide", rest: false, keys: { "hr.employee.create": true }, plainMgr: false,
      make: async (s, e, x = {}) => {
        const id = x.id ?? (await corrRow(s, emp(s, e)));
        const decision = x.decision ?? "APPROVED";
        return { args: { correctionId: id, decision }, path: `/corrections/${id}/decision`, body: { decision }, ids: [id], act: () => M.corr.decideCorrectionAction(fd({ systemId: W.sys[s], correctionId: id, decision })), done: async () => (await st("hrTimeCorrection", id)) !== "PENDING", spoil: () => M.corrS.decideCorrection(ctx(s), vOf(owner!), id, { decision: "REJECTED" }) };
      },
      alts: async () => ({ decision: "REJECTED" }),
    },
    {
      id: "swaps.decide", tool: "hr_swaps_decide", rest: false, keys: { "hr.employee.create": true }, plainMgr: false,
      make: async (s, e, x = {}) => {
        const r = x.id ? { id: x.id as string, entries: [] as string[] } : await swapRow(s, emp(s, e), e);
        const decision = x.decision ?? "APPROVED";
        return { args: { swapId: r.id, decision }, path: `/swaps/${r.id}/decision`, body: { decision }, ids: [r.id, ...r.entries], act: () => M.swap.decideSwapAction(fd({ systemId: W.sys[s], swapId: r.id, decision })), done: async () => (await st("hrShiftSwapRequest", r.id)) !== "PENDING", spoil: () => P.hrShiftSwapRequest.update({ where: { id: r.id }, data: { status: "CANCELLED" } }) };
      },
      alts: async () => ({ decision: "REJECTED" }),
    },
    {
      id: "otRequests.decide", tool: "hr_ot_requests_decide", rest: false, keys: { "hr.payadjust.approve": true, "hr.payroll.read": true }, plainMgr: false,
      make: async (s, e, x = {}) => {
        const id = await otRow(s, emp(s, e));
        const decision = x.decision ?? "APPROVED";
        return { args: { otRequestId: id, decision }, path: `/ot-requests/${id}/decision`, body: { decision }, ids: [id], act: () => M.ot.decideOtAction(null, fd({ systemId: W.sys[s], id, decision })), done: async () => (await st("hrOtRequest", id)) !== "PENDING", spoil: () => M.otS.decideOtRequest(ctx(s), vOf(owner!), id, "REJECTED") };
      },
      alts: async () => ({ decision: "REJECTED" }),
    },
    {
      id: "otRequests.revoke", tool: "hr_ot_requests_revoke", rest: false, keys: { "hr.payadjust.approve": true, "hr.payroll.read": true }, plainMgr: false,
      make: async (s, e) => {
        const id = await otRow(s, emp(s, e), true);
        const reason = "ลูกค้ายกเลิกงานแล้ว";
        return { args: { otRequestId: id, reason }, path: `/ot-requests/${id}/revoke`, body: { reason }, ids: [id], act: () => M.ot.revokeOtAction(null, fd({ systemId: W.sys[s], id, reason })), done: async () => (await st("hrOtRequest", id)) !== "APPROVED", spoil: () => M.otS.revokeOtRequest(ctx(s), vOf(owner!), id, { reason: "ยกเลิกจากหน้าจอ" }) };
      },
      alts: async () => ({ reason: "ยกเลิกเพราะเหตุอื่น" }),
    },
    {
      id: "requests.decideBatch", tool: "hr_requests_decide_batch", rest: false, keys: { "hr.leave.decide": true, "hr.employee.create": true }, plainMgr: false,
      make: async (s, e, x = {}) => {
        const [l, c, w] = [await leaveRow(s, emp(s, e)), await corrRow(s, emp(s, e)), await swapRow(s, emp(s, e), e)];
        const items = [{ type: "LEAVE", id: l }, { type: "CORRECTION", id: c }, { type: "SWAP", id: w.id }];
        const decision = x.decision ?? "APPROVED";
        const body = { items, decision, ...(decision === "REJECTED" ? { reason: SECRET } : {}) };
        return { args: body, path: "/requests/decisions", body, ids: [l, c, w.id, ...w.entries], act: () => M.inb.decideInboxAction(W.sys[s], { batchKey: `ib-qc-${tag}-${++seq}`, ...body }), done: async () => (await st("hrLeave", l)) !== "PENDING" || (await st("hrTimeCorrection", c)) !== "PENDING" || (await st("hrShiftSwapRequest", w.id)) !== "PENDING", spoil: () => P.hrShiftSwapRequest.update({ where: { id: w.id }, data: { status: "CANCELLED" } }) };
      },
      alts: async () => ({ decision: { value: "REJECTED", $with: { reason: "คนไม่พอ" } }, items: [{ type: "LEAVE", id: await leaveRow("W", emp("W", "B")) }], reason: { value: "คนไม่พอ", $with: { decision: "REJECTED" } } }),
    },
    {
      id: "roster.publish", tool: "hr_roster_publish", rest: false, keys: { "hr.employee.create": true }, plainMgr: true,
      make: async (s, e) => {
        const monday = addDay("2028-01-03", nth(s, "publish") * 7);
        const unitId = e === "B" ? W.uB : W.uA;
        const ids = [await entry(s, emp(s, e), unitId, monday, false), await entry(s, emp(s, e), unitId, addDay(monday, 2), false)];
        const body = { from: monday, to: addDay(monday, 6), unitId };
        return { args: body, path: "/roster/publish", body, ids, act: () => M.ros.publishRosterAction({ systemId: W.sys[s], ...body }), done: async () => (await P.hrRosterEntry.count({ where: { id: { in: ids }, published: true } })) > 0, spoil: () => P.hrRosterEntry.update({ where: { id: ids[0] }, data: { startMin: 540 } }) };
      },
      alts: async (h) => ({ from: addDay(h.args.from, 1), to: addDay(h.args.to, -1), unitId: undefined }),
    },
    {
      id: "attendance.clockFor", tool: "hr_attendance_clock_for", rest: false, keys: { "hr.attendance.clock": true, "hr.employee.create": true }, plainMgr: true,
      make: async (s, e) => {
        const id = emp(s, e);
        await P.hrAttendance.deleteMany({ where: { employeeId: id, at: { gte: new Date(`${today}T00:00:00+07:00`) } } });
        return { args: { employeeId: id, kind: "IN" }, path: "/attendance/punches", body: { employeeId: id, kind: "IN" }, ids: [id], act: () => M.act.clockAction(fd({ systemId: W.sys[s], employeeId: id, kind: "IN" })), done: async () => (await P.hrAttendance.count({ where: { employeeId: id, source: "MANAGER", at: { gte: new Date(`${today}T00:00:00+07:00`) } } })) > 0, spoil: () => P.hrAttendance.create({ data: { ...ctx(s), employeeId: id, kind: "IN", at: new Date(), source: "KIOSK" } }) };
      },
      alts: async () => ({ employeeId: emp("W", "B"), kind: "OUT", note: SECRET }),
    },
    {
      id: "attendance.recompute", tool: "hr_attendance_recompute", rest: false, keys: { "hr.employee.create": true }, plainMgr: true,
      make: async (s, e) => {
        const day = addDay(today, -40 - nth(s, "recompute"));
        const id = (await P.hrAttendanceDay.create({ data: { ...ctx(s), employeeId: emp(s, e), date: dbDate(day), slotKey: "DAY", unitId: e === "B" ? W.uB : W.uA, status: "ABSENT", judgedAt: new Date() } })).id as string;
        for (const [kind, h] of [["IN", "08"], ["OUT", "17"]]) await P.hrAttendance.create({ data: { ...ctx(s), employeeId: emp(s, e), kind, at: new Date(`${day}T${h}:00:00+07:00`), source: "MANAGER" } });
        return { args: { dayId: id, reason: SECRET }, path: `/attendance/days/${id}/recompute`, body: { reason: SECRET }, ids: [id], act: () => M.att.recomputeAttendanceDayAction(fd({ systemId: W.sys[s], dayId: id, reason: SECRET })), done: async () => (await P.hrAttendanceDay.findUnique({ where: { id } }))?.version !== 1, spoil: () => P.hrAttendanceDay.update({ where: { id }, data: { version: 2, lateMin: 3 } }) };
      },
      alts: async () => ({ reason: "ข้อมูลเปลี่ยน" }),
    },
  ];
  const opT = (id: string) => OPS.find((o) => o.id === id)!;

  // ── S1 ──
  {
    const bad = OP_IDS.flatMap((id) => {
      const o = op(id);
      const t3 = TOOL_ONLY.includes(id as never);
      return o && o.tool.skill === "hr_time" && o.hr.tier === (t3 ? 3 : 2) && o.hr.channel === (t3 ? "tool" : "rest+tool") && (!t3 || o.kind === "danger" || o.tool.risk === "DESTRUCTIVE" || o.hr.risk?.level === "NORMAL") && o.hr.basis && o.hr.card && o.hr.target && /^hr\.(time\.(decide|write)|roster\.write)$/.test(o.action) && !o.hr.needs.length ? [] : [id];
    });
    chk("S1", !bad.length && op("otRequests.revoke").kind === "danger" && op("leaves.revoke").tool.risk === "DESTRUCTIVE" && op("leaves.decideBatch").tool.risk === "DESTRUCTIVE" && op("requests.decideBatch").tool.risk === "DESTRUCTIVE" && ["leaves.decide", "leaves.decideBatch", "corrections.decide", "swaps.decide", "requests.decideBatch"].every((x) => op(x).action === "hr.time.decide"), "declared", bad.join(","));
  }

  // ── คู่แฝด: หน้าจอ (เจ้าของร้าน) = op (คีย์ที่เจ้าของร้านออก / เจ้าของร้านกดยืนยัน) ──
  const snap = async (s: Side, h: H, since: Date, seen: Set<string>): Promise<string> => {
    const people = [W.emp.A[s], W.emp.B[s], W.emp.L[s], mate.A[s], mate.B[s]];
    const w = { ...ctx(s) };
    const [leave, corr, swap, ot, days, att, roster, txn, adj, out, notes, audits] = await Promise.all([
      P.hrLeave.findMany({ where: { id: { in: h.ids } }, orderBy: { fromDate: "asc" } }), P.hrTimeCorrection.findMany({ where: { id: { in: h.ids } } }), P.hrShiftSwapRequest.findMany({ where: { id: { in: h.ids } } }), P.hrOtRequest.findMany({ where: { id: { in: h.ids } } }),
      P.hrAttendanceDay.findMany({ where: { id: { in: h.ids } } }), P.hrAttendance.findMany({ where: { ...w, employeeId: { in: people } }, orderBy: [{ at: "asc" }, { kind: "asc" }] }), P.hrRosterEntry.findMany({ where: { id: { in: h.ids } }, orderBy: { date: "asc" } }),
      P.hrLeaveBalanceTxn.findMany({ where: { ...w, createdAt: { gte: since } }, orderBy: { sourceKey: "asc" } }), P.hrPayAdjustment.findMany({ where: { ...w, employeeId: { in: people } }, orderBy: { createdAt: "asc" } }),
      P.outboxEvent.findMany({ where: { tenantId: W.T, systemId: W.sys[s], createdAt: { gte: since } }, orderBy: [{ createdAt: "asc" }, { type: "asc" }] }), P.appNotification.findMany({ where: { tenantId: W.T, createdAt: { gte: since } }, orderBy: [{ title: "asc" }, { recipientUserId: "asc" }] }),
      P.auditLog.findMany({ where: { tenantId: W.T, createdAt: { gte: since } }, orderBy: { createdAt: "asc" } }),
    ]);
    const hist = (audits as Any[]).filter((a) => !seen.has(a.id) && !/^(hr\.api\.|hr\.ai\.|ai\.)/.test(a.action)).map((a) => ({ action: a.action, actor: W.labels.get(a.actorId) ?? a.actorId, kind: a.actorType, type: a.targetType, before: a.before, after: a.after }));
    const text = norm({ leave, corr, swap, ot, days, att: (att as Any[]).map((a) => ({ e: a.employeeId, kind: a.kind, source: a.source, note: a.note, voided: !!a.voidedAt, j: a.judgement, late: a.lateMin === null ? null : "n" })), roster, txn, adj, out: (out as Any[]).map((x) => ({ type: x.type, payload: x.payload, unitId: x.unitId })), notes: (notes as Any[]).map((x) => ({ to: x.recipientUserId, title: x.title, body: x.body })), hist }, W.labels);
    return text.replace(/"batchKey":"[^"]*"/g, '"batchKey":"K"').replace(/"anchorAt":"[^"]*"/g, '"anchorAt":"t"').replace(/"publishId":"[^"]*"/g, '"publishId":"p"');
  };
  const auditSeen = async () => new Set(((await P.auditLog.findMany({ where: { tenantId: W.T }, select: { id: true } })) as Any[]).map((a) => a.id as string));
  for (const [id, x] of [["leaves.decide", "APPROVED"], ["leaves.decide", "REJECTED"], ["leaves.decideBatch"], ["leaves.revoke"], ["corrections.decide", "APPROVED"], ["corrections.decide", "REJECTED"], ["swaps.decide", "APPROVED"], ["swaps.decide", "REJECTED"], ["otRequests.decide", "APPROVED"], ["otRequests.decide", "REJECTED"], ["otRequests.revoke"], ["requests.decideBatch", "APPROVED"], ["requests.decideBatch", "REJECTED"], ["roster.publish"], ["attendance.clockFor"], ["attendance.recompute"]] as [string, string?][]) {
    await guard(`T.${id}${x ? `.${x}` : ""}`, async () => {
      const o = opT(id);
      const got = {} as Record<Side, string>;
      let note = "";
      const wrote: boolean[] = [];
      for (const s of ["A", "W"] as const) {
        const h = await o.make(s, "A", { decision: x });
        for (const i of h.ids) if (!W.labels.has(i)) W.labels.set(i, "ROW");
        const [seen, since] = [await auditSeen(), new Date()];
        if (s === "A") {
          const r = await inScope(owner!.cookie, () => settle(() => h.act!(owner!)));
          if (r.kind === "throw") note += `action ${r.err} `;
        } else if (o.rest) {
          const r = await rest(K.full, h.path, h.body);
          if (r.st !== 200) note += `rest ${r.st} ${JSON.stringify(r.body).slice(0, 300)}`;
        } else {
          const r = await confirm(owner!, await propose(K.full, o, h));
          if (!r.ok) note += `confirm ${r.note}`;
        }
        wrote.push(await h.done());
        got[s] = await snap(s, h, since, seen);
      }
      return need({ wrote: wrote.every(Boolean), clean: !note, equal: got.A === got.W }, `${note} ${got.A === got.W ? "" : diffState(got.A, got.W)}`);
    });
  }

  // ── ผู้กดทุกแบบ × สาขา (คีย์เสนอ → คนกด) ──
  for (const o of OPS) {
    await guard(`V.${o.id}`, async () => {
      await grant(P, staffKey, o.keys);
      const bad: string[] = [];
      const cases: [string, Who, E, boolean, boolean?][] = [
        ["owner.B", owner!, "B", true], ["mgrKey.own", mgrKey, "A", true], ["mgrKey.loan", mgrKey, "L", true], ["mgrKey.other", mgrKey, "B", false],
        ["mgrPlain.own", mgrA!, "A", o.plainMgr], ["mgrPlain.loan", mgrA!, "L", o.plainMgr], ["mgrPlain.other", mgrA!, "B", false],
        ["staffKey.B", staffKey, "B", true], ["none.A", none, "A", false],
        // เจ้าตัว: คำขอของตัวเองตัดสินไม่ได้ แม้มีคีย์ · เผยแพร่/ลงเวลาแทน ไม่มีกติกานี้บนหน้าจอ
        ...(REQ_IDS.includes(o.id as never) && !["leaves.decideBatch", "requests.decideBatch"].includes(o.id) ? ([["self", staffKey, "A", false, true]] as [string, Who, E, boolean, boolean][]) : []),
      ];
      for (const [name, who, e, want, self] of cases) {
        const h = await o.make("W", e);
        const pid = await propose(K.full, o, h);
        if (self) await link(emp("W", e), who.id);
        const r = await confirm(who, pid);
        if (self) await link(emp("W", e), null);
        const [done, p] = [await h.done(), await prop(pid)];
        const ok = want ? r.ok && done && p.status === "EXECUTED" : !r.ok && !done && p.status === "PENDING";
        if (!ok) bad.push(`${name}: ok=${r.ok} done=${done} ${p.status} ${r.note}`);
        if (!done) await h.spoil?.().catch?.(() => undefined);
      }
      return bad;
    });
  }

  // ── การ์ดค้าง → ข้อมูลเปลี่ยน · กดซ้ำ ──
  for (const o of OPS) {
    await guard(`P.${o.id}`, async () => {
      const a = await o.make("W", "A");
      const pa = await propose(K.full, o, a);
      await a.spoil!();
      const [seen, since] = [await auditSeen(), new Date()];
      const before = await snap("W", a, since, seen);
      const r1 = await confirm(owner!, pa);
      const same = before === (await snap("W", a, since, seen));
      const b = await o.make("W", "A");
      const pb = await propose(K.full, o, b);
      const hist = () => P.auditLog.count({ where: { tenantId: W.T, action: `hr.api.${o.id}` } });
      const n0 = await hist();
      const many = await Promise.all([confirm(owner!, pb), confirm(owner!, pb), confirm(owner!, pb)]);
      const after = await snap("W", b, since, new Set());
      const again = await confirm(owner!, pb);
      return need({ stale: !r1.ok && r1.note.includes(STALE_TH), failed: (await prop(pa)).status === "FAILED", same, once: many.filter((x) => x.ok).length === 1 && (await b.done()) && (await hist()) === n0 + 1, replay: !again.ok && after === (await snap("W", b, since, new Set())) }, JSON.stringify([r1, many, again]));
    });
  }

  // ── การ์ดครบทุกช่อง ──
  for (const o of OPS) {
    await guard(`G.${o.id}`, async () => {
      const h = await o.make("W", "A");
      const tc = { tenantId: W.T, systemId: W.sys.W, key: null, person: { userId: owner!.id, role: "OWNER" }, ownChat: true, conversationId: "qc-card-helper" };
      return cardGaps(BR, tc, op(o.id), h.args, await o.alts(h));
    });
  }

  // ── K1 K2 ──
  await guard("K1", async () => {
    const bad: string[] = [];
    for (const o of OPS) {
      const h = await o.make("W", "A");
      for (const [n, k] of [["legacy", K.legacy], ["other", K.other]] as const) {
        const r = await rest(k, h.path, h.body);
        if (r.st !== 403 || r.code !== "scope_missing") bad.push(`${o.id}/${n} ${r.st} ${r.code}`);
        const t = await tool(k, o.tool, h.args);
        if (typeof t.error !== "string") bad.push(`${o.id}/${n} tool ${JSON.stringify(t).slice(0, 80)}`);
      }
      if (await h.done()) bad.push(`${o.id} written`);
      await h.spoil?.();
    }
    return bad;
  });
  await guard("K2", async () => {
    const bad: string[] = [];
    for (const id of TOOL_ONLY) {
      const h = await opT(id).make("W", "A");
      const r = await rest(K.full, h.path, h.body);
      if (r.st !== 403 || r.code !== "human_confirmation_required" || !r.hint.includes(opT(id).tool) || (await h.done())) bad.push(`${id} ${r.st} ${r.code} ${r.hint}`);
      await h.spoil?.();
    }
    return bad;
  });

  await guard("K3", async () => {
    const back = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    const [monday, next] = [addDay(today, -back), addDay(today, 7 - back)];
    const who = await fx.mkEmp(W.T, W.sys.W, "ตัดสินวันนี้", { unitId: W.uA, startDate: "2025-01-01", status: "ACTIVE" });
    // กะร่างที่เริ่มแล้วของเมื่อวาน/วันนี้ + ลงเวลาเข้าสายมาก
    const day = addDay(today, -1);
    const draft = await entry("W", who, W.uA, day, false);
    await P.hrAttendance.create({ data: { ...ctx("W"), employeeId: who, kind: "IN", at: new Date(`${day}T11:00:00+07:00`), source: "MANAGER" } });
    const judged = async () => {
      const b = await JUDGE.loadAttendanceBoard(ctx("W"), vOf(owner!), { day });
      return JSON.stringify(findRow(b, who));
    };
    const before = await judged();
    const ranges: [string, string][] = [[monday, addDay(monday, 6)], [today, today], [day, day], [addDay(monday, 6), addDay(monday, 12)], [addDay(monday, -7), addDay(monday, -1)], [next, addDay(next, 6)], [addDay(next, 28), addDay(next, 34)]]; // ORACLE-EDIT (HRAPI-24-FIX · B1): + next week, next month ◂
    const refused = [];
    for (const [from, to] of ranges) {
      const r = await rest(K.full, "/roster/publish", { from, to, unitId: W.uA });
      refused.push(`${r.st}:${r.code}:${r.hint.includes("hr_roster_publish")}`);
    }
    const all = await rest(K.full, "/roster/publish", { from: monday, to: addDay(monday, 6) });
    const kept = (await P.hrRosterEntry.findUnique({ where: { id: draft } })).published === false && before === (await judged()) && before !== "null";
    // ตัวควบคุม: คนกดยืนยันช่วงเดียวกัน = ประกาศจริง และผลตัดสินเปลี่ยน
    const t = await tool(K.full, "hr_roster_publish", { from: day, to: day, unitId: W.uA });
    const card = (await prop(t.proposalId))?.summary ?? "";
    const r = await confirm(owner!, t.proposalId);
    const after = await judged();
    return need({ refused: refused.every((x) => x === "403:human_confirmation_required:true") && all.st === 403, kept, card: /มีผลทันที: คิดสาย ขาด วันหยุด/.test(card) && /ใบลาที่รออนุมัติ/.test(card), person: r.ok && after !== before }, [refused, all.st, card, r, before, after]);
  });

  // ── N1 ──
  await guard("N1", async () => {
    const bad: string[] = [];
    const fctx = { tenantId: W.T2, systemId: W.foreignSys };
    const F = {
      leave: (await M.svc.requestLeave(fctx, { employeeId: W.foreignEmp, type: "PERSONAL", fromDate: "2027-06-01", toDate: "2027-06-01" })).id as string,
      corr: (await P.hrTimeCorrection.create({ data: { ...fctx, employeeId: W.foreignEmp, kind: "IN", proposedAt: new Date(), reason: SECRET, day: dbDate(today) } })).id as string,
      day: (await P.hrAttendanceDay.create({ data: { ...fctx, employeeId: W.foreignEmp, date: dbDate("2026-06-01"), slotKey: "DAY", status: "ABSENT", judgedAt: new Date() } })).id as string,
    };
    const x = async (s: Side) => ({ leave: await leaveRow(s, emp(s, "A")), corr: await corrRow(s, emp(s, "A")), swap: (await swapRow(s, emp(s, "A"), "A")).id, day: (await opT("attendance.recompute").make(s, "A")).args.dayId as string });
    const other = await x("A"); // ระบบอื่นของร้านเดียวกัน
    const RAND = "c" + "q4w8x".repeat(4) + tag.slice(0, 4);
    const calls: [string, (id: string) => [string, Any], string[]][] = [
      ["leaves.decide", (i) => [`/leaves/${i}/decision`, { decision: "APPROVED" }], [other.leave, F.leave]],
      ["leaves.revoke", (i) => [`/leaves/${i}/revoke`, {}], [other.leave, F.leave]],
      ["leaves.decideBatch", (i) => ["/leaves/decisions", { leaveIds: [i], decision: "APPROVED" }], [other.leave, F.leave]],
      ["corrections.decide", (i) => [`/corrections/${i}/decision`, { decision: "APPROVED" }], [other.corr, F.corr]],
      ["swaps.decide", (i) => [`/swaps/${i}/decision`, { decision: "APPROVED" }], [other.swap]],
      ["requests.decideBatch", (i) => ["/requests/decisions", { items: [{ type: "CORRECTION", id: i }], decision: "APPROVED" }], [other.corr, F.corr]],
      ["attendance.recompute", (i) => [`/attendance/days/${i}/recompute`, { reason: "ตรวจใหม่" }], [other.day, F.day]],
      ["attendance.clockFor", (i) => ["/attendance/punches", { employeeId: i, kind: "IN" }], [emp("A", "A"), W.foreignEmp]],
      ["roster.publish", (i) => ["/roster/publish", { from: "2028-01-03", to: "2028-01-09", unitId: i }], []],
    ];
    const bodyOf = (r: Any) => canon({ ...r.body?.error, requestId: 0, request_id: 0 });
    for (const [id, f, foreign] of calls) {
      const base = await go(...f(RAND));
      if (base.st !== 404) bad.push(`${id} random ${base.st} ${base.code}`);
      for (const i of foreign) {
        const r = await go(...f(i));
        if (r.st !== 404 || bodyOf(r) !== bodyOf(base)) bad.push(`${id} ${i === foreign[0] ? "system" : "shop"} ${r.st} ${bodyOf(r)}`);
      }
    }
    const left = [await st("hrLeave", other.leave), await st("hrLeave", F.leave), await st("hrTimeCorrection", other.corr), await st("hrTimeCorrection", F.corr), await st("hrShiftSwapRequest", other.swap)];
    if (left.some((v) => v !== "PENDING")) bad.push(`written ${left.join()}`);
    for (const o of ["hr_leaves_decide", "hr_ot_requests_decide"]) {
      const t = await tool(K.full, o, { [o.includes("ot_") ? "otRequestId" : "leaveId"]: RAND, decision: "APPROVED" });
      if (typeof t.error !== "string") bad.push(`${o} tool`);
    }
    return bad;
  });

  // ── I1 I2 ──
  // ORACLE-EDIT (HRAPI-24-FIX · B1): publishing is a proposal now — the REST replay check became "never runs" + one write per proposal ◂
  await guard("I1", async () => {
    const h = await opT("roster.publish").make("W", "A");
    const k = `api3-same-${tag}-publish`;
    const [a, b] = [await rest(K.full, h.path, h.body, { idem: k }), await rest(K.full, h.path, h.body, { idem: k })];
    const kept = !(await h.done());
    const pid = await propose(K.full, opT("roster.publish"), h);
    const c = [await confirm(owner!, pid), await confirm(owner!, pid)];
    const ev = await P.outboxEvent.count({ where: { tenantId: W.T, systemId: W.sys.W, type: "hr.roster.published", payload: { path: ["from"], equals: h.body.from } } });
    return need({ refused: [a, b].every((r) => r.st === 403 && r.code === "human_confirmation_required"), kept, once: c[0]!.ok && !c[1]!.ok && ev === 1 }, [a.body, b.body, c, ev]);
  });
  await guard("I2", async () => {
    const [L, C, S] = [await opT("leaves.decide").make("W", "A"), await opT("corrections.decide").make("W", "A"), await opT("swaps.decide").make("W", "A")];
    await link(emp("W", "A"), owner!.id);
    const r = [await go(L.path, L.body), await go(C.path, C.body), await go(S.path, S.body)];
    await link(emp("W", "A"), null);
    const kept = !(await L.done()) && !(await C.done()) && !(await S.done()); // ก่อน corrRow (ล้างคำขอค้างของคนเดียวกัน)
    const mine = await corrRow("W", emp("W", "A"));
    await P.hrTimeCorrection.update({ where: { id: mine }, data: { requestedByUserId: owner!.id } });
    r.push(await go(`/corrections/${mine}/decision`, { decision: "APPROVED" }));
    const open = kept && (await st("hrTimeCorrection", mine)) === "PENDING";
    return need({ code: r.every((x) => x.st === 409 && x.hint === "code=SELF_DECISION"), open }, r.map((x) => `${x.st} ${x.hint} ${x.th}`).join(" | "));
  });

  // ── C1 C2 สายอนุมัติ ──
  await guard("C1", async () => {
    const pol = [];
    for (const entityType of ["HrLeave", "HrTimeCorrection", "HrShiftSwapRequest"]) pol.push((await P.approvalPolicy.create({ data: { tenantId: W.T, name: `QC ${entityType}`, entityType, active: true, steps: { create: [{ tenantId: W.T, order: 1, approverRole: "OWNER" }] } } })).id);
    const bad: string[] = [];
    try {
      const L = await leaveRow("W", emp("W", "A"));
      const C = await corrRow("W", emp("W", "A"));
      const S = (await swapRow("W", emp("W", "A"), "A")).id;
      await M.appr.submitForApproval({ tenantId: W.T }, { entityType: "HrShiftSwapRequest", entityId: S, systemId: W.sys.W, unitId: W.uA, requestedById: asker.id });
      const routed = await P.approvalRequest.count({ where: { tenantId: W.T, entityId: { in: [L, C, S] }, status: "PENDING" } });
      if (routed !== 3) bad.push(`routed=${routed}`);
      for (const [o, id, model] of [["leaves.decide", L, "hrLeave"], ["corrections.decide", C, "hrTimeCorrection"], ["swaps.decide", S, "hrShiftSwapRequest"]] as const) {
        const h = await opT(o).make("W", "A", { id });
        const scr = await inScope(owner!.cookie, () => settle(() => h.act!(owner!)));
        const r = await go(h.path, h.body);
        const t = await tool(K.full, opT(o).tool, h.args);
        if (!(scr.kind === "throw" || scr.value?.ok === false)) bad.push(`${o} screen accepted ${JSON.stringify(scr)}`);
        if (r.st !== 409 || r.hint !== "code=IN_APPROVAL_CHAIN" || !/อนุมัติ/.test(r.th)) bad.push(`${o} rest ${r.st} ${r.hint}`);
        if (!/สายอนุมัติ/.test(t.error ?? "")) bad.push(`${o} tool ${JSON.stringify(t).slice(0, 120)}`);
        if ((await st(model, id)) !== "PENDING") bad.push(`${o} written`);
      }
      const items = [{ type: "LEAVE", id: L }, { type: "CORRECTION", id: C }, { type: "SWAP", id: S }];
      const b = await go("/requests/decisions", { items, decision: "APPROVED" });
      if (b.st !== 409 || b.hint !== "code=IN_APPROVAL_CHAIN") bad.push(`batch ${b.st} ${b.hint}`);
      if ((await P.approvalRequest.count({ where: { tenantId: W.T, entityId: { in: [L, C, S] }, status: "PENDING" } })) !== 3) bad.push("chain touched");
    } finally {
      await P.approvalPolicy.updateMany({ where: { id: { in: pol } }, data: { active: false } });
    }
    return bad;
  });
  await guard("C2", async () => {
    const id = await leaveRow("W", emp("W", "A"));
    await P.hrLeave.update({ where: { id }, data: { status: "APPROVED", decidedById: "approval-engine" } });
    const scr = await inScope(owner!.cookie, () => settle(() => M.act.decideLeaveAction(fd({ systemId: W.sys.W, leaveId: id, status: "REJECTED", from: "APPROVED" }))));
    const r = await go(`/leaves/${id}/revoke`, {});
    const t = await tool(owner!, "hr_leaves_revoke", { leaveId: id });
    return need({ screen: scr.kind === "throw", rest: r.st === 409 && r.hint === "code=DECIDED_BY_CHAIN", tool: typeof t.error === "string", kept: (await st("hrLeave", id)) === "APPROVED" }, [scr, r.st, r.hint, t]);
  });

  // ── M1 M2 ──
  await guard("M1", async () => {
    const bad: string[] = [];
    for (const id of ["leaves.decide", "leaves.revoke", "corrections.decide", "swaps.decide"]) {
      const h = await opT(id).make("W", "A");
      const [a, b] = [await go(h.path, h.body), await go(h.path, h.body)];
      if (a.st !== 200 || b.st !== 409 || b.hint !== "code=STALE") bad.push(`${id} twice ${a.st}/${b.st} ${b.hint}`);
      const t = await tool(K.full, opT(id).tool, h.args);
      if (typeof t.error !== "string") bad.push(`${id} proposed after decided`);
    }
    const L = await leaveRow("W", emp("W", "A"));
    const r1 = await go(`/leaves/${L}/revoke`, {});
    const r2 = await go(`/leaves/${L}/decision`, { decision: "REJECTED" });
    const r3 = await go(`/leaves/${L}/decision`, { decision: "APPROVED" });
    if (r1.hint !== "code=STALE" || r2.st !== 200 || r3.hint !== "code=STALE" || (await st("hrLeave", L)) !== "REJECTED") bad.push(`leave ${r1.hint} ${r2.st} ${r3.hint}`);
    return bad;
  });
  await guard("M2", async () => {
    const h = await opT("attendance.recompute").make("W", "A");
    const day = (await P.hrAttendanceDay.findUnique({ where: { id: h.args.dayId } })).date.toISOString().slice(0, 10) as string;
    const c = await corrRow("W", emp("W", "A"));
    const cd = (await P.hrTimeCorrection.findUnique({ where: { id: c } })).day.toISOString().slice(0, 10) as string;
    const runs = [];
    for (const periodKey of new Set([day.slice(0, 7), cd.slice(0, 7)])) runs.push((await P.hrPayrollRun.create({ data: { ...ctx("W"), periodKey, payDate: dbDate(`${periodKey}-28`), status: "APPROVED", totalGrossSatang: 0, totalSsoEmployeeSatang: 0, totalSsoEmployerSatang: 0, totalWhtSatang: 0, totalNetSatang: 0 } })).id);
    const r = await go(h.path, h.body);
    const k = await go(`/corrections/${c}/decision`, { decision: "APPROVED" });
    const cst = await st("hrTimeCorrection", c);
    await P.hrPayrollRun.deleteMany({ where: { id: { in: runs } } });
    return need({ recompute: r.st === 422 && r.hint === "code=PAYROLL_APPROVED" && !(await h.done()), correction: k.st >= 400 && k.hint === "code=PAID_CANCELLED" && /ถูกยกเลิก/.test(k.th) && cst === "CANCELLED" }, [r.st, r.hint, k.st, k.hint, k.th, cst]);
  });

  // ── B1 B2 B3 ──
  await guard("B1", async () => {
    const [a, b, c] = [await leaveRow("W", emp("W", "A")), await leaveRow("W", emp("W", "B")), await leaveRow("W", emp("W", "A"))];
    await M.svc.decideLeave(ctx("W"), b, "REJECTED", filer!.id, { from: "PENDING" });
    const r = await go("/leaves/decisions", { leaveIds: [a, b, "nope", c], decision: "APPROVED" });
    const d = r.data;
    const none1 = await go("/leaves/decisions", { leaveIds: [a, b], decision: "APPROVED" });
    const dup = await go("/leaves/decisions", { leaveIds: [a, a], decision: "APPROVED" });
    const many = await go("/leaves/decisions", { leaveIds: Array.from({ length: 21 }, (_, i) => `x${i}`), decision: "APPROVED" });
    const kn = await opT("corrections.decide").make("W", "A");
    const mix = await go("/requests/decisions", { items: [{ type: "CORRECTION", id: kn.args.correctionId }, { type: "LEAVE", id: b }], decision: "APPROVED" });
    return need({
      mixed: r.st === 200 && d?.partial === true && d.done === 2 && d.failed === 2 && canon(d.results.map((x: Any) => [x.n, x.ok, x.code])) === canon([[1, true, null], [2, false, "STALE"], [3, false, "NOT_FOUND"], [4, true, null]]) && /สถานะใบลา/.test(d.results[1].message),
      rows: (await st("hrLeave", a)) === "APPROVED" && (await st("hrLeave", b)) === "REJECTED" && (await st("hrLeave", c)) === "APPROVED",
      none: none1.st === 409 && none1.hint === "code=STALE", dup: dup.st === 422, many: many.st === 422, inbox: mix.st === 200 && mix.data.partial === true && mix.data.results[1].code === "STALE",
    }, [r.body, none1.st, none1.hint, dup.st, many.st, mix.body]);
  });
  await guard("B2", async () => {
    // ใบที่สองเป็นของผู้กดเอง ⇒ เขากดได้แค่ใบแรก
    const [a, b] = [await leaveRow("W", emp("W", "B")), await leaveRow("W", emp("W", "A"))];
    const o = opT("leaves.decideBatch");
    const p1 = await propose(K.full, o, await o.make("W", "A", { ids: [a, b] }));
    await link(emp("W", "A"), owner!.id);
    const r1 = await confirm(owner!, p1);
    const p2 = await propose(K.full, o, await o.make("W", "A", { ids: [b] }));
    const r2 = await confirm(owner!, p2);
    await link(emp("W", "A"), null);
    return need({ partial: r1.ok && /สำเร็จบางส่วน/.test(r1.note) && /1 จาก 2/.test(r1.note) && /รายการที่ 2/.test(r1.note) && !/เรียบร้อย|ครบ/.test(r1.note), rows: (await st("hrLeave", a)) === "APPROVED" && (await st("hrLeave", b)) === "PENDING", all: !r2.ok && (await prop(p2)).status === "FAILED" }, [r1, r2]);
  });
  await guard("B3", async () => {
    const L = await leaveRow("W", emp("W", "A"));
    const items = [{ type: "LEAVE", id: L }];
    const a = await go("/requests/decisions", { items, decision: "REJECTED" });
    const b = await go("/requests/decisions", { items, decision: "REJECTED", reason: "x" });
    const types = [];
    for (const type of ["OT", "ADJUSTMENT", "CERT"]) types.push((await go("/requests/decisions", { items: [{ type, id: L }], decision: "APPROVED" })).st);
    const c = await go("/requests/decisions", { items, decision: "REJECTED", reason: SECRET });
    const hist = (await P.auditLog.findMany({ where: { tenantId: W.T, action: "hr.inbox.decide" }, orderBy: { createdAt: "desc" }, take: 1 }))[0];
    return need({ need: a.st === 422 && b.st === 422, types: types.every((x) => x === 422), ok: c.st === 200 && (await st("hrLeave", L)) === "REJECTED", hist: hist?.after?.reason === SECRET && hist.after.id === L && hist.actorId === owner!.id }, [a.st, b.st, types, c.body, hist?.after]);
  });

  // ── R1 U1 Q1 H1 ──
  await guard("R1", async () => {
    const h = await opT("attendance.recompute").make("W", "A");
    const [a, b] = [await go(h.path, h.body), await go(h.path, h.body)];
    const row = await P.hrAttendanceDay.findUnique({ where: { id: h.args.dayId } });
    const n = await P.auditLog.count({ where: { tenantId: W.T, action: "hr.attendance.day_recomputed", targetId: h.args.dayId } });
    return need({ first: a.data?.changed === true && a.data.version === 2, second: b.st === 200 && b.data.changed === false && b.data.version === 2, row: row.version === 2 && row.status !== "ABSENT" && row.workedMin > 0 && row.recomputedById === owner!.id, hist: n === 1 }, [a.body, b.body, row]);
  });
  await guard("U1", async () => {
    const o = opT("roster.publish");
    const h = await o.make("W", "A");
    await entry("W", mate.A.W, W.uA, h.body.from, false);
    const p = await prop(await propose(owner!, o, h));
    const r = await go(h.path, h.body);
    const again = await tool(owner!, o.tool, h.args);
    const zero = await go(h.path, h.body);
    const long = await go("/roster/publish", { from: "2028-01-01", to: "2028-03-01" });
    const back = await go("/roster/publish", { from: "2028-01-09", to: "2028-01-03" });
    const ghost = await go("/roster/publish", { ...h.body, unitId: "nope" });
    const ev = await P.outboxEvent.count({ where: { tenantId: W.T, systemId: W.sys.W, type: "hr.roster.published", payload: { path: ["from"], equals: h.body.from } } });
    const unit = (await P.businessUnit.findUnique({ where: { id: W.uA } })).name as string;
    return need({ card: /3 กะ ของพนักงาน 2 คน/.test(p.summary) && p.summary.includes(unit) && /2571/.test(p.summary), done: r.data?.published === 3, again: /ไม่มีกะที่ยังไม่เผยแพร่/.test(again.error ?? ""), zero: zero.st === 200 && zero.data.published === 0, range: long.st === 422 && back.st === 422, ghost: ghost.st === 404, once: ev === 1 }, [p.summary, r.body, again, zero.body, long.st, back.st, ghost.st, ev]);
  });
  await guard("Q1", async () => {
    const o = opT("attendance.clockFor");
    const h = await o.make("W", "A");
    const extra = [];
    for (const x of [{ at: "2026-01-01T00:00:00Z" }, { lat: 1, lng: 1 }, { deviceId: "d" }, { photoKey: "p" }, { source: "KIOSK" }, { pin: "1234" }]) extra.push((await go(h.path, { ...h.body, ...x })).st);
    const clean = !(await h.done());
    const [a, b] = [await go(h.path, h.body), await go(h.path, h.body)];
    const rows = await P.hrAttendance.findMany({ where: { employeeId: emp("W", "A"), at: { gte: new Date(`${today}T00:00:00+07:00`) } } });
    const gone = await fx.mkEmp(W.T, W.sys.W, "พ้นสภาพ", { unitId: W.uA, startDate: "2025-01-01", status: "ENDED", active: false });
    const e = await go(h.path, { employeeId: gone, kind: "IN" });
    return need({ extra: extra.every((x) => x === 422) && clean, dedupe: a.data?.deduped === false && b.data?.deduped === true && a.data.attendanceId === b.data.attendanceId, row: rows.length === 1 && rows[0].source === "MANAGER" && rows[0].lat === null && rows[0].deviceId === null && String(rows[0].note).includes(owner!.name), ended: e.st === 404 }, [extra, a.body, b.body, rows, e.st]);
  });
  await guard("H1", async () => {
    const L = await leaveRow("W", emp("W", "A"));
    const [p, k, old] = [await tool(owner!, "hr_leaves_decide", { leaveId: L, decision: "APPROVED" }), await tool(K.full, "hr_leaves_decide", { leaveId: L, decision: "APPROVED" }), await tool(K.full, "hr_decide_leave", { leaveId: L, decision: "APPROVED" })];
    return need({ person: !!p.proposalId /* ORACLE-EDIT (HRAPI-24-FIX · F10) ◂ */, key: !!k.proposalId, old: typeof old.error === "string" }, [p, k, old]);
  });

  // ── F1 ──
  {
    // ORACLE-EDIT (HRAPI-FINAL-FIX · L3): a whole card (made in the app, read by the person who proposes and the one who confirms) shows the typed reason; everything else still never does
    const text = JSON.stringify(said, (_k, v) => (typeof v === "string" && /รายละเอียด \d+ บรรทัด\n- /.test(v) ? "card" : v));
    const api = JSON.stringify(await P.auditLog.findMany({ where: { tenantId: W.T, action: { startsWith: "hr.api." } } }));
    const ai = JSON.stringify([await P.aiProposal.findMany({ where: { tenantId: W.T }, select: { resultNote: true } }), await P.aiActionLog.findMany({ where: { tenantId: W.T } })]);
    const keys = [...keysDeep(said)].filter((k) => [...HR_FORBIDDEN_DTO_KEYS, "lat", "lng", "deviceId", "photoKey", "linkedUserId"].includes(k));
    // HRAPI-INT-3 (คืนความเข้มของข้อเดิม): ผู้เรียกภายนอกได้การ์ดเต็มหรือข้อความที่พิมพ์ = แดง · มีคำตอบของการเสนอจริงให้ดู
    const ext = JSON.stringify(outside);
    const extCards = (ext.match(/รายละเอียด \d+ บรรทัด/g) ?? []).length, extProposed = outside.filter((r) => typeof (r as Any)?.proposalId === "string").length;
    chk("F1", extCards === 0 && extProposed > 0 && !ext.includes(SECRET) && said.length > 200 && !text.includes(SECRET) && !api.includes(SECRET) && !ai.includes(SECRET) && !keys.length, "clean", `outside=${outside.length} proposed=${extProposed} cards=${extCards} n=${said.length} answers=${text.includes(SECRET)} history=${api.includes(SECRET)} ai=${ai.includes(SECRET)} keys=${keys.join()} ${text.includes(SECRET) ? text.slice(Math.max(0, text.indexOf(SECRET) - 500), text.indexOf(SECRET) + 60) : ""}`);
  }
}

let crashed = "";
try {
  await main();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
