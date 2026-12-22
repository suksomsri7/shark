// QC — HRAPI-11 employee self-service: writes (me.*) — proposal by the person, confirmed by the same person, rows equal to the screen's own server action
//   Technique of qc-hr-api-svc: the same person, the same starting rows; once through the real server action (session cookie), once through proposal + confirm; new and changed rows must be equal.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-10b.mts
import { type Any, type Base, type Sev, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";
import { fd, settle } from "./qc-hr-api-svc-lib.mjs";
import { at, delta, isErr, mods, rollback, snap, world } from "./qc-hr-api-10-lib.mjs";

const SUITE = "qc-hr-api-10b";
const SLUG_PREFIX = "qc-hr-api10b-";
const TW: [string, string][] = [
  ["leaveNew", "me.leaves.create (staff, half day, reason): PENDING + approval request, exactly the screen's rows"], ["leaveOwn", "me.leaves.create (shop owner): approved at once, quota used, card said so"],
  ["leaveCxl", "me.leaves.cancel (waiting)"], ["leaveOwnCxl", "me.leaves.cancel (owner, approved): quota refunded at once, card said so"],
  ["otNew", "me.ot.create"], ["otCxl", "me.ot.cancel"],
  ["swNew", "me.swaps.create (exchange)"], ["swYes", "me.swaps.respond accept: waits for the manager, shift not moved"], ["swOwner", "me.swaps.respond accept, owner is the other side: shift moves at once, card said so"], ["swNo", "me.swaps.respond refuse: closed at once"], ["swCxl", "me.swaps.cancel"],
  ["coNew", "me.corrections.create (staff CHANGE): PENDING, clock row untouched"], ["coOwn", "me.corrections.create (owner VOID): applied at once, card said so"], ["coAdd", "me.corrections.create (staff ADD)"], ["coCxl", "me.corrections.cancel"],
  ["adNew", "me.advances.create"], ["adCxl", "me.advances.cancel"], ["ceNew", "me.salaryCerts.request"], ["ceCxl", "me.salaryCerts.cancel"], ["noAck", "me.notes.ack: stored for good, card said so"], ["liDel", "me.line.delete: ended at once, card said so"],
];
const CHECKS: [string, string, string][] = [
  ...TW.map(([id, t]) => [`T.${id}`, "C", `[db] ${t} · other people cannot confirm (PENDING, nothing written) · replay writes nothing`] as [string, string, string]),
  ["X.twostep", "C", "[db] advance, swap answer and acknowledgement need the second confirmation; the first tap writes nothing"],
  ["X.link", "C", "[db] link removed while waiting ⇒ refused, PENDING, nothing written · account moved to another employee ⇒ refused, nothing written for either"],
  ["X.basis", "C", "[db] state changed while waiting ⇒ refused, nothing more written (10 ops)"],
  ["X.role", "C", "[db] staff became shop owner while waiting ⇒ the old card (it said: waits for approval) no longer runs"],
  ["X.state", "C", "[db] state-machine refusals are errors: decided requests cannot be cancelled or answered; overlapping leave fails with the service's text"],
  ["X.ids", "C", "[db] ids of other people (leave, OT, swap both roles, correction, punch, advance, certificate, note, shift entry, colleague) = the same answer as an unknown id, nothing proposed"],
  ["X.tamper", "C", "[db] payload changed in the database to another person's id ⇒ nothing written to that person's row"],
  ["X.cards", "C", "[db] every input field changes the card (8 ops with input)"],
  ["X.text", "C", "[db] the person's reason is on their own card and in the request row, and in no audit row, action log or notification · card amount not in the action log"],
  ["Z1", "C", "no residue"],
];
const { chk, finish } = makeRegistry(SUITE, "API10B-", CHECKS.map(([id, sv, t]) => [`API10B-${id}`, "HRAPI-11", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const));
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const M = await mods();
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);

async function run(): Promise<void> {
  const x = await world(P, fx, M, tag, SUITE);
  const { W, e, base, TA, day, tool, confirm, prop, sa, polQ, polS } = x as Any;
  const [S, O, Mg, Pe] = [W.S, W.O, W.M, W.P];
  const sharedRoom = await x.room(S, [O, Mg, Pe]);
  const now = () => snap(P, TA);
  const same = async (a: Map<string, Any>) => delta(a, await now(), x.labels).length === 0;
  const status = async (id: string) => (await prop(id))?.status as string;
  const refusedCode = async (id: string) => (await x.audits({ action: "hr.ai.proposal.refused", targetId: id }))[0]?.after?.code;
  const ok = async (r: Promise<Any>, what: string) => { const v = await r; if (v?.ok !== true) throw new Error(`setup ${what}: ${JSON.stringify(v)}`); return v; };
  const SF = M.SELF, SA = M.SA;
  const myst = `เหตุผลลับ${tag}`;

  // ── fixtures through the screen's own service ──
  const mkLeave = async (w: Any, d: string) => (await ok(SF.selfRequestLeave(await sa(w), { policyId: polQ, fromDate: d, toDate: d, reason: myst }), "leave")).id as string;
  const mkOt = async (w: Any) => (await ok(SF.selfRequestOt(await sa(w), { date: day(4), start: "18:00", end: "20:00", reason: myst }), "ot")).id as string;
  const mkSwap = async (from: Any, fromE: string, to: string) => { const a = await x.entry(fromE, day(7)); return { from: a, id: (await ok(SF.selfRequestSwap(await sa(from), { fromEntryId: a, targetEmployeeId: to, reason: myst }), "swap")).id as string }; };
  const mkCorr = async (w: Any, wE: string) => { const p = await x.punch(wE, "IN", at(day(-1), "09:10")); return { p, id: (await ok(SF.selfRequestCorrection(await sa(w), { action: "CHANGE", attendanceId: p, at: `${day(-1)}T09:00:00+07:00`, reason: myst }), "corr")).id as string }; };
  const mkAdv = async (w: Any) => (await ok(SF.selfRequestAdvance(await sa(w), { amountBaht: 1500, note: myst }), "adv")).id as string;
  const mkCert = async (w: Any) => (await ok(M.SLIP.requestSalaryCertificate(await sa(w), { purpose: "BANK" }), "cert")).certId as string;
  const mkLink = async (w: Any, wE: string) => (await P.hrLineLink.create({ data: { ...base, employeeId: wE, issuedForUserId: w.id, status: "ACTIVE", connectionId: "qc", chatContactId: `c${tag}${wE}`, expiresAt: new Date(Date.now() + 6e5), linkedAt: new Date(), createdAt: new Date() } })).id as string;
  // สองวันที่อยู่ปีเดียวกันเสมอ (ใบข้ามปีการลาถูกปฏิเสธ)
  const n12 = day(12).slice(0, 4) === day(13).slice(0, 4) ? 12 : 14;
  const [L1, L2] = [day(n12), day(n12 + 1)];
  const used = async (w: Any) => ((await SF.myBalances(await sa(w), { year: Number(L1.slice(0, 4)) })).items as Any[]).find((b) => b.policyId === polQ)?.used as string;

  type Case = { w: Any; t: string; setup?: () => Promise<Any>; screen: (a: Any) => Promise<Any>; args: (a: Any) => Any; more?: (o: { a: Any; card: string; note: string }) => Promise<Record<string, unknown>>; redirect?: string };
  const cases: Record<string, Case> = {
    leaveNew: { w: S, t: "hr_me_leaves_create", screen: () => SA.selfRequestLeaveAction({ policyId: polQ, fromDate: L1, toDate: L1, halfDay: "AM", reason: myst }), args: () => ({ policyId: polQ, fromDate: L1, toDate: L1, halfDay: "AM", reason: myst }), more: async ({ card, note }) => ({ card: card.includes(myst) && card.includes("ครึ่งวันเช้า") && /ส่งคำขอให้ผู้อนุมัติ/.test(card) && !/ทันที/.test(card), note: /รออนุมัติ/.test(note), row: (await P.hrLeave.findFirst({ where: { employeeId: e.S, reason: myst } }))?.status === "PENDING" }) },
    leaveOwn: { w: O, t: "hr_me_leaves_create", screen: () => SA.selfRequestLeaveAction({ policyId: polQ, fromDate: L1, toDate: L2, reason: "" }), args: () => ({ policyId: polQ, fromDate: L1, toDate: L2, reason: "" }), more: async ({ card, note }) => ({ card: /มีผลทันที: คุณเป็นเจ้าของร้าน ใบลานี้อนุมัติทันที/.test(card), note: /อนุมัติทันที/.test(note), row: (await P.hrLeave.findFirst({ where: { employeeId: e.O } }))?.status === "APPROVED", used: (await used(O)) === "2.0" }) },
    leaveCxl: { w: S, t: "hr_me_leaves_cancel", setup: () => mkLeave(S, L1), screen: (a) => SA.selfCancelLeaveAction(a), args: (a) => ({ leaveId: a }), more: async ({ a, card }) => ({ card: /คำขอถูกถอน/.test(card), row: (await P.hrLeave.findFirst({ where: { id: a } })).status === "CANCELLED" }) },
    leaveOwnCxl: { w: O, t: "hr_me_leaves_cancel", setup: async () => { const id = await mkLeave(O, L1); return { id, before: await used(O) }; }, screen: (a) => SA.selfCancelLeaveAction(a.id), args: (a) => ({ leaveId: a.id }), more: async ({ a, card }) => ({ card: /มีผลทันที: ใบลาที่อนุมัติแล้วถูกยกเลิก · คืนวันลา 1 วัน · วันเหล่านั้นกลับเป็นวันทำงาน/.test(card), row: (await P.hrLeave.findFirst({ where: { id: a.id } })).status === "CANCELLED", refund: a.before === "1.0" && (await used(O)) === "0.0" }) },
    otNew: { w: S, t: "hr_me_ot_create", screen: () => SA.selfRequestOtAction({ date: day(4), start: "22:00", end: "01:00", reason: myst }), args: () => ({ date: day(4), start: "22:00", end: "01:00", reason: myst }), more: async ({ card }) => ({ card: card.includes("เลิกวันถัดไป") && card.includes(myst), row: (await P.hrOtRequest.findFirst({ where: { employeeId: e.S } }))?.minutes === 180 }) },
    otCxl: { w: S, t: "hr_me_ot_cancel", setup: () => mkOt(S), screen: (a) => SA.selfCancelOtAction(a), args: (a) => ({ otId: a }), more: async ({ a }) => ({ row: (await P.hrOtRequest.findFirst({ where: { id: a } })).status === "CANCELLED" }) },
    swNew: { w: S, t: "hr_me_swaps_create", setup: async () => ({ a: await x.entry(e.S, day(6)), p: await x.entry(e.P, day(6), x.EVE) }), screen: (a) => SA.selfRequestSwapAction({ fromEntryId: a.a, targetEmployeeId: e.P, toEntryId: a.p, reason: myst }), args: (a) => ({ fromEntryId: a.a, targetEmployeeId: e.P, toEntryId: a.p, reason: myst }), more: async ({ card, a }) => ({ card: card.includes("ปรีดา") && /แลกกับ: กะ เย็น/.test(card) && /กะยังเป็นของคุณ/.test(card), held: (await P.hrRosterEntry.findFirst({ where: { id: a.a } })).employeeId === e.S }) },
    swYes: { w: S, t: "hr_me_swaps_respond", setup: () => mkSwap(Mg, e.M, e.S), screen: (a) => SA.selfRespondSwapAction(a.id, true), args: (a) => ({ swapId: a.id, accept: true }), more: async ({ card, note, a }) => ({ card: /ส่งให้ผู้จัดตารางอนุมัติ/.test(card) && !/มีผลทันที/.test(card), note: /รอผู้จัดตาราง/.test(note), row: (await P.hrShiftSwapRequest.findFirst({ where: { id: a.id } })).status === "PENDING", held: (await P.hrRosterEntry.findFirst({ where: { id: a.from } })).employeeId === e.M }) },
    swOwner: { w: S, t: "hr_me_swaps_respond", setup: () => mkSwap(O, e.O, e.S), screen: (a) => SA.selfRespondSwapAction(a.id, true), args: (a) => ({ swapId: a.id, accept: true }), more: async ({ card, note, a }) => ({ card: /มีผลทันที: กะย้ายเป็นของคุณทันที/.test(card), note: /กะย้ายเป็นของคุณแล้ว/.test(note), row: (await P.hrShiftSwapRequest.findFirst({ where: { id: a.id } })).status === "APPROVED", moved: (await P.hrRosterEntry.findMany({ where: { ...base, employeeId: e.S, publishedAt: { not: null } } })).length === 1 && (await P.hrRosterEntry.count({ where: { ...base, employeeId: e.O } })) === 0 }) },
    swNo: { w: S, t: "hr_me_swaps_respond", setup: () => mkSwap(Mg, e.M, e.S), screen: (a) => SA.selfRespondSwapAction(a.id, false), args: (a) => ({ swapId: a.id, accept: false }), more: async ({ card, a }) => ({ card: /มีผลทันที: คำขอนี้ปิดทันที/.test(card), row: (await P.hrShiftSwapRequest.findFirst({ where: { id: a.id } })).status === "REJECTED" }) },
    swCxl: { w: S, t: "hr_me_swaps_cancel", setup: () => mkSwap(S, e.S, e.P), screen: (a) => SA.selfCancelSwapAction(a.id), args: (a) => ({ swapId: a.id }), more: async ({ a }) => ({ row: (await P.hrShiftSwapRequest.findFirst({ where: { id: a.id } })).status === "CANCELLED" }) },
    coNew: { w: S, t: "hr_me_corrections_create", setup: () => x.punch(e.S, "IN", at(day(-1), "09:10")), screen: (a) => SA.selfRequestCorrectionAction({ action: "CHANGE", attendanceId: a, at: `${day(-1)}T09:00:00+07:00`, reason: myst }), args: (a) => ({ action: "CHANGE", attendanceId: a, date: day(-1), time: "09:00", reason: myst }), more: async ({ card, a }) => ({ card: /09:10 น\. → .*09:00 น\./.test(card) && card.includes(myst) && /เวลาเดิมยังใช้อยู่/.test(card), row: (await P.hrTimeCorrection.findFirst({ where: { employeeId: e.S } })).proposedAt.toISOString() === at(day(-1), "09:00").toISOString(), kept: (await P.hrAttendance.findFirst({ where: { id: a } })).voidedAt === null }) },
    coOwn: { w: O, t: "hr_me_corrections_create", setup: () => x.punch(e.O, "IN", at(day(-1), "09:10")), screen: (a) => SA.selfRequestCorrectionAction({ action: "VOID", attendanceId: a, reason: myst }), args: (a) => ({ action: "VOID", attendanceId: a, reason: myst }), more: async ({ card, note, a }) => ({ card: /มีผลทันที: คุณเป็นเจ้าของร้าน บันทึกเวลาเปลี่ยนทันที/.test(card) && /ค่าจ้างของงวดที่ยังไม่อนุมัติคิดใหม่/.test(card), note: /มีผลทันที/.test(note), gone: (await P.hrAttendance.findFirst({ where: { id: a } })).voidedAt !== null, self: (await P.hrTimeCorrection.findFirst({ where: { employeeId: e.O } })).selfApplied === true }) },
    coAdd: { w: S, t: "hr_me_corrections_create", screen: () => SA.selfRequestCorrectionAction({ action: "ADD", kind: "IN", at: `${day(-2)}T08:00:00+07:00`, reason: "ลืมลงเวลา" }), args: () => ({ action: "ADD", kind: "IN", date: day(-2), time: "08:00", reason: "ลืมลงเวลา" }) },
    coCxl: { w: S, t: "hr_me_corrections_cancel", setup: () => mkCorr(S, e.S), screen: (a) => SA.selfCancelCorrectionAction(a.id), args: (a) => ({ correctionId: a.id }), more: async ({ a }) => ({ row: (await P.hrTimeCorrection.findFirst({ where: { id: a.id } })).status === "CANCELLED" }) },
    adNew: { w: S, t: "hr_me_advances_create", screen: () => SA.selfRequestAdvanceAction({ amountBaht: 1500, note: myst }), args: () => ({ amountBaht: 1500, note: myst }), more: async ({ card }) => { const r = await P.hrPayAdjustment.findFirst({ where: { employeeId: e.S, kind: "ADVANCE" } }); return { card: card.includes("1,500.00 บาท") && /ยังไม่มีเงินออก/.test(card), row: r.status === "PENDING" && r.amountSatang === 150_000 && r.requestedById === S.id }; } },
    adCxl: { w: S, t: "hr_me_advances_cancel", setup: () => mkAdv(S), screen: (a) => SA.selfCancelAdvanceAction(a), args: (a) => ({ advanceId: a }), more: async ({ a, card }) => ({ card: card.includes("1,500.00 บาท"), row: (await P.hrPayAdjustment.findFirst({ where: { id: a } })) === null }) },
    ceNew: { w: S, t: "hr_me_salary_certs_request", redirect: "requested", screen: () => M.PA.requestSalaryCertAction(fd({ purpose: "VISA" })), args: () => ({ purpose: "VISA" }), more: async ({ card }) => ({ card: card.includes("ยื่นขอวีซ่า") }) },
    ceCxl: { w: S, t: "hr_me_salary_certs_cancel", redirect: "cancelled", setup: () => mkCert(S), screen: (a) => M.PA.cancelSalaryCertRequestAction(fd({ certId: a })), args: (a) => ({ certId: a }) },
    noAck: { w: S, t: "hr_me_notes_ack", setup: () => x.note(e.S), screen: (a) => SA.selfAcknowledgeNoteAction(a), args: (a) => ({ noteId: a }), more: async ({ a, card }) => ({ card: /ตักเตือนเป็นหนังสือ/.test(card) && card.includes("มาสายสามครั้ง") && /มีผลทันที: บันทึกวันเวลาที่คุณรับทราบไว้ถาวร/.test(card), row: (await P.hrReviewNote.findFirst({ where: { id: a } })).acknowledgedAt !== null }) },
    liDel: { w: S, t: "hr_me_line_delete", setup: () => mkLink(S, e.S), screen: () => M.LA.unlinkMyLineAction(), args: () => ({}), more: async ({ a, card }) => ({ card: /มีผลทันที: หยุดส่งแจ้งเตือน/.test(card), row: (await P.hrLineLink.findFirst({ where: { id: a } })).endReason === "SELF" }) },
  };
  const clean = await now();
  for (const [id] of TW) {
    const c = cases[id]!;
    try {
      let a = await c.setup?.();
      let b0 = await now();
      const r1 = await settle(() => x.inScope(c.w.cookie, () => c.screen(a)) as Promise<Any>);
      const screenOk = c.redirect ? r1.kind === "redirect" && String(r1.err).includes(`sc=${c.redirect}`) : r1.value?.ok === true;
      const want = delta(b0, await now(), x.labels);
      await rollback(P, TA, clean);
      a = await c.setup?.();
      b0 = await now();
      const p = await tool(c.w, c.t, c.args(a));
      if (!p.proposalId) { ck(`T.${id}`, { proposed: false }, JSON.stringify([r1, p]).slice(0, 600)); await rollback(P, TA, clean); continue; }
      const card = (await prop(p.proposalId)).summary as string;
      // คนอื่นกด: ในแชทส่วนตัว = มองไม่เห็น · ย้ายใบไปห้องที่ทุกคนอยู่ (บทบาทผู้อนุมัติผ่านด่านห้อง) = ต้องยังถูกปฏิเสธเพราะไม่ใช่เจ้าตัว
      const others = [O, Mg, Pe].filter((y) => y.id !== c.w.id);
      const tries: Any[] = [];
      for (const o of others) tries.push(await confirm(o, p.proposalId));
      await P.aiProposal.update({ where: { id: p.proposalId }, data: { conversationId: sharedRoom } });
      const codes: string[] = [];
      for (const o of others) { const r = await confirm(o, p.proposalId); tries.push(r); if (o.role !== "STAFF") codes.push(/เจ้าตัว/.test(r.note) ? await refusedCode(p.proposalId) : `?${r.note}`); }
      const guarded = tries.every((r) => r.ok === false) && codes.every((y) => y === "REQUESTER") && (await status(p.proposalId)) === "PENDING" && (await same(b0));
      await P.aiProposal.update({ where: { id: p.proposalId }, data: { conversationId: await x.chat(c.w) } });
      const r2 = await confirm(c.w, p.proposalId);
      const after = await now();
      const got = delta(b0, after, x.labels);
      const replay = await confirm(c.w, p.proposalId);
      const again = await same(after);
      const more = r2.ok ? await c.more?.({ a, card, note: r2.note }) : {};
      const diff = want.filter((l) => !got.includes(l)).slice(0, 2).join(" ## ") + " <> " + got.filter((l) => !want.includes(l)).slice(0, 2).join(" ## ");
      ck(`T.${id}`, { screen: screenOk && want.length > 0, guarded, ok: r2.ok === true, same: JSON.stringify(want) === JSON.stringify(got), replay: replay.ok === false && again, ...more }, `${JSON.stringify([r1.value ?? r1.err, tries.map((t) => t.note), codes, r2, card]).slice(0, 900)} DIFF ${diff.slice(0, 900)}`);
    } catch (err) {
      ck(`T.${id}`, { crashed: false }, String(err).slice(-500));
    }
    await rollback(P, TA, clean);
  }

  const guard = async (id: string, fn: () => Promise<[Record<string, unknown>, unknown]>) => {
    try { const [r, extra] = await fn(); ck(id, r, JSON.stringify(extra)?.slice(0, 1200)); } catch (err) { ck(id, { crashed: false }, String(err).slice(-600)); }
    await rollback(P, TA, clean);
  };
  const propose = async (w: Any, t: string, a: Any = {}) => { const r = await tool(w, t, a); if (!r.proposalId) throw new Error(`propose ${t}: ${JSON.stringify(r)}`); return r.proposalId as string; };

  await guard("X.twostep", async () => {
    const [sw, nt] = [await mkSwap(Mg, e.M, e.S), await x.note(e.S)];
    const ids = [await propose(S, "hr_me_advances_create", { amountBaht: 10 }), await propose(S, "hr_me_swaps_respond", { swapId: sw.id, accept: true }), await propose(S, "hr_me_notes_ack", { noteId: nt })];
    const s0 = await now();
    const rs: Any[] = [];
    for (const i of ids) rs.push(await confirm(S, i, {}));
    const one = await confirm(S, await propose(S, "hr_me_ot_create", { date: day(4), start: "18:00", end: "19:00" }), {});
    return [{ second: rs.every((r) => r.ok === false && r.needsSecondConfirm === true), pending: (await Promise.all(ids.map(status))).every((s) => s === "PENDING"), one: one.ok === true, none: delta(s0, await now(), x.labels).every((l) => /HrOtRequest|hr\.ot/.test(l)) }, [rs, one]];
  });
  await guard("X.link", async () => {
    const ot = await mkOt(S);
    const ids = [await propose(S, "hr_me_leaves_create", { policyId: polQ, fromDate: day(14), toDate: day(14) }), await propose(S, "hr_me_advances_create", { amountBaht: 10 }), await propose(S, "hr_me_ot_cancel", { otId: ot }), await propose(S, "hr_me_ot_create", { date: day(8), start: "18:00", end: "19:00" }), await propose(S, "hr_me_salary_certs_request", { purpose: "VISA" }), await propose(S, "hr_me_corrections_create", { action: "ADD", kind: "IN", date: day(-2), time: "08:00", reason: "ลืมลงเวลา" })];
    const s0 = await now();
    await P.hrEmployee.update({ where: { id: e.S }, data: { linkedUserId: null } });
    const rs: Any[] = [];
    for (const i of ids) rs.push(await confirm(S, i));
    const [st, codes] = [await Promise.all(ids.map(status)), await Promise.all(ids.map(refusedCode))];
    const none = await same(s0);
    // บัญชีเดิมถูกย้ายไปผูกกับพนักงานอีกคน
    const other = await fx.mkEmp(TA, x.sA, `คนใหม่ ${tag}`, { linkedUserId: S.id, startDate: "2025-01-01", unitId: x.u1 });
    await P.hrSalaryProfile.create({ data: { ...base, employeeId: other, payType: "MONTHLY", baseSalarySatang: 2_000_000 } }); // ขอ OT ผ่านด่านค่าจ้างได้ ⇒ ถูกปฏิเสธเพราะบัญชีถูกย้ายเท่านั้น
    const rm: Any[] = [];
    for (const i of ids) rm.push(await confirm(S, i));
    const none2 = await same(s0);
    await P.hrEmployee.update({ where: { id: other }, data: { linkedUserId: null } });
    await P.hrEmployee.update({ where: { id: e.S }, data: { linkedUserId: S.id } });
    return [{ refused: rs.every((r) => r.ok === false && /ผูก/.test(r.note)), pending: st.every((s) => s === "PENDING"), codes: codes.every((c) => c === "LINKED"), none, moved: rm.every((r) => r.ok === false), none2 }, [rs, st, codes, rm]];
  });
  await guard("X.basis", async () => {
    const bad: string[] = [];
    const t = async (name: string, w: Any, args: Any, change: () => Promise<unknown>) => {
      const id = await propose(w, name, args);
      await change();
      const s0 = await now();
      const r = await confirm(w, id);
      const st = await status(id);
      if (r.ok || st === "EXECUTED" || !(await same(s0))) bad.push(`${name}: ${JSON.stringify([r, st])}`);
    };
    const lv = await mkLeave(S, L1); await t("hr_me_leaves_cancel", S, { leaveId: lv }, () => P.hrLeave.update({ where: { id: lv }, data: { status: "APPROVED", decidedById: O.id } }));
    await t("hr_me_leaves_create", S, { policyId: polQ, fromDate: day(15), toDate: day(15) }, () => x.entry(e.S, day(15)));
    const o1 = await mkOt(S); await t("hr_me_ot_cancel", S, { otId: o1 }, () => P.hrOtRequest.update({ where: { id: o1 }, data: { status: "APPROVED" } }));
    const s1 = await mkSwap(Mg, e.M, e.S); await t("hr_me_swaps_respond", S, { swapId: s1.id, accept: true }, () => P.hrRosterEntry.update({ where: { id: s1.from }, data: { startMin: 540 } }));
    const s2 = await x.entry(e.S, day(6)); await t("hr_me_swaps_create", S, { fromEntryId: s2, targetEmployeeId: e.P }, () => P.hrRosterEntry.update({ where: { id: s2 }, data: { endMin: 1080 } }));
    const c1 = await mkCorr(S, e.S); await t("hr_me_corrections_cancel", S, { correctionId: c1.id }, () => P.hrTimeCorrection.update({ where: { id: c1.id }, data: { status: "REJECTED" } }));
    const p1 = await x.punch(e.S, "IN", at(day(-3), "08:10")); await t("hr_me_corrections_create", S, { action: "VOID", attendanceId: p1, reason: "ลงผิด" }, () => P.hrAttendance.update({ where: { id: p1 }, data: { at: at(day(-3), "08:20") } }));
    const a1 = await mkAdv(S); await t("hr_me_advances_cancel", S, { advanceId: a1 }, () => P.hrPayAdjustment.update({ where: { id: a1 }, data: { status: "APPROVED" } }));
    await P.hrPayAdjustment.delete({ where: { id: a1 } }); await t("hr_me_advances_create", S, { amountBaht: 10 }, () => mkAdv(S));
    const n1 = await x.note(e.S); await t("hr_me_notes_ack", S, { noteId: n1 }, () => P.hrReviewNote.update({ where: { id: n1 }, data: { body: "ข้อความที่ถูกแก้" } }));
    return [{ all: bad.length === 0 }, bad];
  });
  await guard("X.role", async () => {
    const pu = await x.punch(e.S, "IN", at(day(-1), "09:10"));
    const ids = [await propose(S, "hr_me_leaves_create", { policyId: polQ, fromDate: day(16), toDate: day(16) }), await propose(S, "hr_me_corrections_create", { action: "VOID", attendanceId: pu, reason: "ลงผิด" })];
    const s0 = await now();
    await P.membership.updateMany({ where: { tenantId: TA, userId: S.id }, data: { role: "OWNER" } });
    const rs = [await confirm(S, ids[0]!), await confirm(S, ids[1]!)];
    const none = await same(s0);
    await P.membership.updateMany({ where: { tenantId: TA, userId: S.id }, data: { role: "STAFF" } });
    return [{ refused: rs.every((r) => r.ok === false), none }, rs];
  });
  await guard("X.state", async () => {
    const lv = await mkLeave(S, L1); const o1 = await mkOt(S); const s1 = await mkSwap(Mg, e.M, e.S); const s2 = await mkSwap(S, e.S, e.P); const c1 = await mkCorr(S, e.S); const a1 = await mkAdv(S); const ce = await mkCert(S); const n1 = await x.note(e.S, { acknowledgedAt: new Date() });
    const dup = [await tool(S, "hr_me_advances_create", { amountBaht: 10 }), await tool(S, "hr_me_salary_certs_request", { purpose: "BANK" })];
    await P.hrLeave.update({ where: { id: lv }, data: { status: "REJECTED" } }); await P.hrOtRequest.update({ where: { id: o1 }, data: { status: "APPROVED" } }); await P.hrShiftSwapRequest.updateMany({ where: { id: { in: [s1.id, s2.id] } }, data: { status: "REJECTED" } }); await P.hrTimeCorrection.update({ where: { id: c1.id }, data: { status: "APPROVED" } }); await P.hrPayAdjustment.update({ where: { id: a1 }, data: { status: "APPROVED" } }); await P.hrSalaryCertificate.update({ where: { id: ce }, data: { status: "REJECTED" } });
    const s0 = await now(); const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const rs = [await tool(S, "hr_me_leaves_cancel", { leaveId: lv }), await tool(S, "hr_me_ot_cancel", { otId: o1 }), await tool(S, "hr_me_swaps_respond", { swapId: s1.id, accept: true }), await tool(S, "hr_me_swaps_cancel", { swapId: s2.id }), await tool(S, "hr_me_corrections_cancel", { correctionId: c1.id }), await tool(S, "hr_me_advances_cancel", { advanceId: a1 }), await tool(S, "hr_me_salary_certs_cancel", { certId: ce }), await tool(S, "hr_me_notes_ack", { noteId: n1 }), await tool(S, "hr_me_line_delete"), ...dup];
    const shape = [await tool(S, "hr_me_corrections_create", { action: "CHANGE", kind: "IN", attendanceId: "x", date: day(-1), time: "09:00", reason: "ทดสอบ" }), await tool(S, "hr_me_corrections_create", { action: "ADD", date: day(-1), time: "09:00", reason: "ทดสอบ" }), await tool(S, "hr_me_corrections_create", { action: "VOID", attendanceId: "x", time: "09:00", reason: "ทดสอบ" })];
    const none = await same(s0) && (await P.aiProposal.count({ where: { tenantId: TA } })) === n0;
    // ใบลาทับกัน: เสนอสองใบ ใบแรกผ่าน ใบที่สองล้มด้วยข้อความของบริการ
    const [p1, p2] = [await propose(S, "hr_me_leaves_create", { policyId: polS, fromDate: day(18), toDate: day(18) }), await propose(S, "hr_me_leaves_create", { policyId: polS, fromDate: day(18), toDate: day(18) })];
    const r1 = await confirm(S, p1); const s1b = await now(); const r2 = await confirm(S, p2);
    return [{ refused: rs.every(isErr) && rs.every((r) => /[฀-๿]/.test(r.error)), shape: shape.every(isErr), none, first: r1.ok, second: r2.ok === false && (await status(p2)) === "FAILED" && /ใบลา/.test(r2.note), nothing: await same(s1b) }, [rs, shape, r1, r2]];
  });
  await guard("X.ids", async () => {
    const [lv, o1, sB, sM, c1, a1, ce, nt] = [await mkLeave(Pe, L1), await mkOt(Pe), await mkSwap(Mg, e.M, e.P), await mkSwap(S, e.S, e.P), await mkCorr(Pe, e.P), await mkAdv(Pe), await mkCert(Pe), await x.note(e.P)];
    const [entP, entS, hid] = [await x.entry(e.P, day(6), x.EVE), await x.entry(e.S, day(6)), await x.note(e.S, { visibleToEmployee: false })];
    const s0 = await now(); const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const why = { reason: "ทดสอบ" };
    const list: [string, Any, Any][] = [
      ["hr_me_leaves_cancel", { leaveId: lv }, { leaveId: "nope" }], ["hr_me_leaves_cancel", { leaveId: x.lX }, { leaveId: "nope" }], ["hr_me_ot_cancel", { otId: o1 }, { otId: "nope" }], ["hr_me_swaps_respond", { swapId: sB.id, accept: true }, { swapId: "nope", accept: true }], ["hr_me_swaps_respond", { swapId: sM.id, accept: true }, { swapId: "nope", accept: true }], ["hr_me_swaps_cancel", { swapId: sB.id }, { swapId: "nope" }],
      ["hr_me_corrections_cancel", { correctionId: c1.id }, { correctionId: "nope" }], ["hr_me_corrections_create", { action: "VOID", attendanceId: c1.p, ...why }, { action: "VOID", attendanceId: "nope", ...why }], ["hr_me_corrections_create", { action: "CHANGE", attendanceId: c1.p, date: day(-1), time: "09:00", ...why }, { action: "CHANGE", attendanceId: "nope", date: day(-1), time: "09:00", ...why }],
      ["hr_me_advances_cancel", { advanceId: a1 }, { advanceId: "nope" }], ["hr_me_salary_certs_cancel", { certId: ce }, { certId: "nope" }], ["hr_me_notes_ack", { noteId: nt }, { noteId: "nope" }], ["hr_me_notes_ack", { noteId: hid }, { noteId: "nope" }],
      ["hr_me_swaps_create", { fromEntryId: entP, targetEmployeeId: e.M }, { fromEntryId: "nope", targetEmployeeId: e.M }], ["hr_me_swaps_create", { fromEntryId: entS, targetEmployeeId: x.E.eB }, { fromEntryId: entS, targetEmployeeId: "nope" }], ["hr_me_swaps_create", { fromEntryId: entS, targetEmployeeId: e.P, toEntryId: sB.from }, { fromEntryId: entS, targetEmployeeId: e.P, toEntryId: "nope" }],
    ];
    const bad: string[] = [];
    for (const [n, theirs, unknown] of list) { const [a, b] = [await tool(S, n, theirs), await tool(S, n, unknown)]; if (!isErr(a) || JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${n} ${JSON.stringify([a, b])}`); }
    return [{ all: bad.length === 0, none: (await same(s0)) && (await P.aiProposal.count({ where: { tenantId: TA } })) === n0 }, bad];
  });
  await guard("X.tamper", async () => {
    const [mineO, theirs, mineN, theirN] = [await mkOt(S), await mkOt(Pe), await x.note(e.S), await x.note(e.P)];
    const ids = [await propose(S, "hr_me_ot_cancel", { otId: mineO }), await propose(S, "hr_me_notes_ack", { noteId: mineN })];
    for (const [i, params] of [[ids[0]!, { otId: theirs }], [ids[1]!, { noteId: theirN }]] as [string, Any][]) { const pl = (await prop(i)).payload; await P.aiProposal.update({ where: { id: i }, data: { payload: { ...pl, params, ...params, basis: undefined } } }); }
    const s0 = await now();
    const rs = [await confirm(S, ids[0]!), await confirm(S, ids[1]!)];
    // และเรียก handler ตรงด้วย id ของคนอื่น (ไม่ผ่าน target/basis)
    const RUN = (await import("@/lib/api/run")) as Any;
    const direct: string[] = [];
    for (const [id, params, input] of [["me.ot.cancel", { otId: theirs }, {}], ["me.notes.ack", { noteId: theirN }, {}], ["me.leaves.cancel", { leaveId: await mkLeave(Pe, L1) }, {}], ["me.advances.cancel", { advanceId: await mkAdv(Pe) }, {}], ["me.salaryCerts.cancel", { certId: await mkCert(Pe) }, {}]] as [string, Any, Any][]) {
      const s1 = await now();
      const pv = await M.ACT.loadHrPerson(TA, S.id, "STAFF");
      const actor = M.ACT.hrPersonActor("user", { tenantId: TA, systemId: x.sA }, pv, x.op(id));
      const out = await RUN.runOpAsActor(x.op(id), actor, { input, params, requestId: "qc" }).then(() => "ran", (err: Any) => `${err.status}`);
      if (out !== "404" || !(await same(s1))) direct.push(`${id}:${out}`);
    }
    const rows = [(await P.hrOtRequest.findFirst({ where: { id: theirs } })).status, (await P.hrReviewNote.findFirst({ where: { id: theirN } })).acknowledgedAt];
    return [{ refused: rs.every((r) => r.ok === false), rows: rows[0] === "PENDING" && rows[1] === null, direct: direct.length === 0, s0: s0.size > 0 }, [rs, rows, direct]];
  });
  await guard("X.cards", async () => {
    const [a1, a2, p1, p2] = [await x.entry(e.S, day(6)), await x.entry(e.S, day(8)), await x.entry(e.P, day(6), x.EVE), await x.punch(e.S, "IN", at(day(-1), "09:10"))];
    const p3 = await x.punch(e.S, "IN", at(day(-5), "09:20"));
    const sw = await mkSwap(Mg, e.M, e.S);
    const tc = x.tcOf(S);
    const g = async (id: string, b: Any, alts: Any) => (await cardGaps(M.BR, tc, x.op(id), b, alts)).map((s) => `${id}.${s}`);
    const respond = await (async () => { const [y, n] = [await M.BR.runHrTool(tc, "hr_me_swaps_respond", { swapId: sw.id, accept: true }), await M.BR.runHrTool(tc, "hr_me_swaps_respond", { swapId: sw.id, accept: false })]; return y.summary && n.summary && y.summary !== n.summary ? [] : ["me.swaps.respond.accept"]; })();
    const gaps = [
      ...(await g("me.leaves.create", { policyId: polQ, fromDate: day(20), toDate: day(20) }, { policyId: polS, fromDate: day(19), toDate: day(21), halfDay: "PM", hours: 3, reason: "ไปธุระ" })),
      ...(await g("me.ot.create", { date: day(2), start: "18:00", end: "20:00" }, { date: day(3), start: "18:30", end: "21:00", reason: "งานด่วน" })),
      ...(await g("me.swaps.create", { fromEntryId: a1, targetEmployeeId: e.P }, { fromEntryId: a2, targetEmployeeId: e.M, toEntryId: p1, reason: "ติดเรียน" })), ...respond,
      ...(await g("me.corrections.create", { action: "CHANGE", attendanceId: p2, date: day(-1), time: "09:00", reason: "ลืม" }, { action: { value: "VOID", $with: { date: undefined, time: undefined } }, attendanceId: p3, kind: { value: "OUT", $with: { action: "ADD", attendanceId: undefined } }, date: day(-2), time: "09:05", reason: "ลืมจริง" })),
      ...(await g("me.advances.create", { amountBaht: 100 }, { amountBaht: 200, note: "ค่าเทอม" })),
      ...(await g("me.salaryCerts.request", { purpose: "BANK" }, { purpose: "VISA" })),
    ];
    return [{ gaps: gaps.length === 0 }, gaps];
  });
  await guard("X.text", async () => {
    const secret = `ผ่าตัด${tag}`;
    const ids = [await propose(S, "hr_me_leaves_create", { policyId: polQ, fromDate: day(20), toDate: day(20), reason: secret }), await propose(S, "hr_me_advances_create", { amountBaht: 4321, note: secret }), await propose(S, "hr_me_corrections_create", { action: "ADD", kind: "IN", date: day(-2), time: "08:00", reason: secret }), await propose(S, "hr_me_ot_create", { date: day(8), start: "18:00", end: "19:00", reason: secret })];
    const cards = await Promise.all(ids.map(async (i) => (await prop(i)).summary as string));
    const rs: Any[] = [];
    for (const i of ids) rs.push(await confirm(S, i));
    const stored = [await P.hrLeave.count({ where: { reason: secret } }), await P.hrPayAdjustment.count({ where: { note: secret } }), await P.hrTimeCorrection.count({ where: { reason: secret } }), await P.hrOtRequest.count({ where: { reason: secret } })];
    const logs = JSON.stringify([await P.auditLog.findMany({ where: { tenantId: TA } }), await P.appNotification.findMany({ where: { tenantId: TA } }), await P.outboxEvent.findMany({ where: { tenantId: TA } })]);
    const act = (await P.aiActionLog.findMany({ where: { tenantId: TA, proposalId: { in: ids } } })) as Any[];
    return [{ cards: cards.every((c) => c.includes(secret)) && cards[1]!.includes("4,321.00 บาท"), ran: rs.every((r) => r.ok), stored: stored.every((n) => n === 1), logs: !logs.includes(secret), action: act.length === 4 && !JSON.stringify(act).includes(secret) && !JSON.stringify(act).includes("4,321") }, [rs, stored, act.map((y) => y.summary)]];
  });
}

let crashed = "";
try { await run(); } catch (err) { console.log(String(err).slice(-600)); crashed = `${errText(err)} ${err instanceof Error ? (err.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
