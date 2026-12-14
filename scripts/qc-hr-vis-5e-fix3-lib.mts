// QC HR VIS-5e · fix round 3 (3 Dec) — checks F3-* of qc-hr-vis-5e.mts · ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂
//   rulings G4–G7 of ledger/hr-briefs/hr-brief-VIS-5e-FIX.md "Fix round 3" (G1 · G2 live in F2-L6 / F2-M1 of the fix-2 lib · G3 in D-F7 of the lane-D lib) ·
//   judged on what the real pages render and the real actions answer (Next request scope + lane DB) · contract + walker/press list: ledger/wo-notes/hr-VIS-5e-FIX3-oracle.md
import { type Any, type Def, rd, errText, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf, dbDate } from "./qc-hr-lib.mjs";
import { flatJ, TH, EN, dTops, D_ACT } from "./qc-hr-vis-5e-lib.mjs";
import { renderPage, inScope, textOfHtml, unent, type Rendered } from "./qc-hr-vis-5-lib.mjs";

const d = (id: string, g: string, sev: "C" | "M", base: "RED" | "GREEN", t: string): Def => [id, g, sev === "C" ? "CRITICAL" : "MAJOR", base, t];
export const F3_DEFS: Def[] = [
 d("F3-G7a", "G7 · live proof", "C", "GREEN", "[db] [control] what the decide actions answer today: staff (hr.leave.request only) on their own pending leave and on a colleague's — decideLeaveAction THROWS ForbiddenError, bulkDecideLeaveAction THROWS ForbiddenError · branch manager on their own leave — decide THROWS HrLeaveDecisionError (no self-decision), bulk = done 0 / failed 1 · branch manager on a leave of another branch — decide THROWS HrBranchError, bulk = done 0 / failed 1 · no leave row, audit or event changed by any of them · 3b: branch manager of A on a leave of a HOME employee of A who is on loan to another branch on the first day of the leave: decide and bulk ACCEPT (row REJECTED ×2; the actions resolve the branch home-first) · positive control: the branch manager rejects a colleague's leave of the own branch (row REJECTED)"),
 d("F3-G7b", "G7 · decide controls", "M", "RED", "[db] leave page, pending list: checkboxes and the «อนุมัติที่เลือก» / «ไม่อนุมัติที่เลือก» buttons are NOT offered to a viewer for whom the decide action refuses every listed row — staff looking at their own request · branch manager whose only listed leave is their own (rows still listed) — · 3b: offered to the branch manager of A whose only listed row is the leave of a home employee on loan elsewhere that day (the action accepts it) · and ARE offered to owner · manager · staff with the decide key · branch manager with a colleague's leave in the branch (th · en)"),
 d("F3-G7c", "G7 · 3b", "M", "RED", "[static] HrLeaveSection (ui.tsx) and hr/leave/page.tsx make no listInbox( call (ruled predicate: decide key · a listed row not the viewer's own · leaveBranchRefusal === null) · the read-only pending list (hr-leave-pending-readonly) carries what the normal row has: the shift-impact line (pendingImpact / impactOf) and the wrapping classes of the meta line in BulkLeaveApprovals (whitespace-normal · break-words) · every line of the catch around the target lookup in requestLeaveAction carries «HR VIS-5e · D … ◂»"), // ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ◂
 d("F3-G5", "G5 · result first", "M", "RED", "[db] leave page opened with a refusal code, viewer with pending rows (th · en): the role=alert line comes after the page header and BEFORE the pending list (its title, its rows) and the form · exactly one · framed and written in the danger colour like the cancel-leave refusal of the approvals page (border + text token of hr-leave-cancel-flash)"),
 d("F3-G6", "G6 · no-permission block", "M", "RED", "[db] leave page of a linked employee without hr.leave.request (th · en): a heading «ยื่นใบลา» / «File leave» (the form button's wording without «+») with the no-permission sentence as the first text under it — not under the pending-list heading · the sentence is on the page exactly once, also when the page is opened with the no-permission code · no heading of that name is required for viewers who have the form"),
 d("F3-G4", "G4 · year bound", "M", "RED", "[db] settings page ?tab=holidays as owner: year=1483 · 1999 · 3000 · 99999 · abc · empty → the field and the submitted year are the CURRENT year (th shows B.E.) · year=2000 · 2031 · 2999 are honoured"),
 d("F3-Z1", "residue", "M", "GREEN", "[db] fix-round-3 fixtures removed"),
];
type Chk = (id: string, ok: boolean, want: string, got: string) => void;
type Res = { kind: "RET" | "THROW" | "REDIRECT"; v?: unknown; name?: string; msg?: string; url?: string };
const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
const j = (p: string): Any => { try { return JSON.parse(p || "{}"); } catch { return {}; } };
const show = (r: Res) => (r.kind === "RET" ? `RET ${JSON.stringify(r.v) ?? "undefined"}` : r.kind === "REDIRECT" ? `REDIRECT ${r.url}` : `THROW ${r.name}: ${r.msg}`).slice(0, 140);
/** role=alert elements: opening tag + text */
const alertEls = (html: string) => [...html.matchAll(/<(p|div|section|span|li)\b([^>]*\srole="alert"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ at: m.index ?? -1, tag: m[2]!, text: textOfHtml(m[3]!) }));
const headings = (html: string) => [...html.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({ at: m.index ?? -1, end: (m.index ?? 0) + m[0].length, text: textOfHtml(m[2]!) }));
const count = (hay: string, needle: string) => (needle ? hay.split(needle).length - 1 : 0);

export async function f3Run(x: { BASE: string; chk: Chk; imp: (s: string) => Promise<Any>; SUITE: string }): Promise<void> {
 const { chk, imp, SUITE } = x, thN = flatJ(j(rd(TH))), enN = flatJ(j(rd(EN))), msg = (lc: "th" | "en", k: string) => String((lc === "en" ? enN : thN)[k] ?? `∅${k}`);
 const { P, coreHash } = await qc4Env(SUITE), SYS = (await import("@/lib/modules/system/service" as string)) as Any;
 const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q"), SLUG = `qc-hr-v5e3-${tag}`, fx = makeFixtures(P, coreHash, SLUG);
 const mute = async <T,>(f: () => Promise<T>): Promise<T> => { const e = console.error; console.error = () => undefined; try { return await f(); } finally { console.error = e; } };
 const call = async (fn: unknown, w: Any, args: (fd: FormData) => unknown[], form: Record<string, string | string[]>, path: string): Promise<Res> => {
  if (typeof fn !== "function") return { kind: "THROW", name: "MISSING", msg: "function absent" };
  const fd = new FormData(); for (const [k, v] of Object.entries(form)) for (const q of [v].flat()) fd.append(k, q);
  try { return { kind: "RET", v: await mute(() => inScope(w.cookie, path, () => (fn as Any)(...args(fd)))) }; } catch (e) { const g = String((e as Any)?.digest ?? ""); return g.startsWith("NEXT_REDIRECT") ? { kind: "REDIRECT", url: g.split(";").slice(2, -2).join(";") } : { kind: "THROW", name: (e as Any)?.name ?? "Error", msg: (e as Any)?.message ?? String(e) }; }
 };
 try {
  const T = await fx.newTenant("", "QC V5e3 shop"), U1 = await fx.newUnit(T, `QCV5e3 one ${tag}`, "u1"), U2 = await fx.newUnit(T, `QCV5e3 two ${tag}`, "u2");
  const S = (await SYS.createSystem(T, "HR", `HRG ${tag}`)).id as string; for (const u of [U1, U2]) await SYS.linkUnit(T, S, u).catch(() => undefined);
  const mk = (k: string, r: "OWNER" | "MANAGER" | "STAFF", p: Record<string, boolean>, ua: string[] = []) => fx.mkUser(T, k, `QCV5e3 ${k} ${tag}`, r, ua, p);
  const U3 = await fx.newUnit(T, `QCV5e3 three ${tag}`, "u3"); await SYS.linkUnit(T, S, U3).catch(() => undefined); // ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ◂ branch A of the loan-out case
  const W: Record<string, Any> = { mgrU3: await mk("mgru3", "MANAGER", {}, [U3]), owner: await mk("owner", "OWNER", {}), mgr: await mk("mgr", "MANAGER", {}), mgrU1: await mk("mgru1", "MANAGER", {}, [U1]), mgrU2: await mk("mgru2", "MANAGER", {}, [U2]), decider: await mk("decider", "STAFF", { "hr.leave.decide": true, "hr.leave.request": true }),
   self: await mk("self", "STAFF", { "hr.leave.request": true }), paySelf: await mk("payself", "STAFF", { "hr.payroll.read": true }) };
  const emp = (n: string, unitId: string, linkedUserId?: string) => fx.mkEmp(T, S, `QCV5e3 ${n} ${tag}`, { unitId, startDate: "2020-01-01", linkedUserId });
  const E = { self: await emp("eSelf", U1, W.self.id), col: await emp("eCol", U1), sac: await emp("eSac", U1), m2: await emp("eMgrTwo", U2, W.mgrU2.id), ps: await emp("ePs", U1, W.paySelf.id) };
  const lv = async (employeeId: string, day: string) => (await P.hrLeave.create({ data: { tenantId: T, systemId: S, employeeId, type: "PERSONAL", fromDate: dbDate(day), toDate: dbDate(day), status: "PENDING" } })).id as string;
  const eOut = await emp("eOut", U3); const U4 = await fx.newUnit(T, `QCV5e3 four ${tag}`, "u4"); await SYS.linkUnit(T, S, U4).catch(() => undefined); await P.hrEmployeeUnit.create({ data: { tenantId: T, systemId: S, employeeId: eOut, unitId: U4, fromDate: dbDate("2031-09-01"), toDate: dbDate("2031-09-30") } }); // ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ◂ home U3, on loan to U4 (a branch no fixture viewer is limited to) all September 2031
  const OUT = { list: await lv(eOut, "2031-09-08"), one: await lv(eOut, "2031-09-09"), bulk: await lv(eOut, "2031-09-10") };
  const LV = { self: await lv(E.self, "2031-08-04"), col: await lv(E.col, "2031-08-05"), m2: await lv(E.m2, "2031-08-06"), sac: await lv(E.sac, "2031-08-07") };
  const ACT = await imp("@/lib/modules/hr/actions"), LP = await imp("@/app/app/sys/[id]/hr/leave/page"), SP = await imp("@/app/app/sys/[id]/hr/settings/page"), PATH = `/app/sys/${S}/hr/leave`;
  const page = (mod: Any, path: string, w: Any, sp: Record<string, string>, lc: "th" | "en"): Promise<Rendered> => (mod.__err ? Promise.resolve({ html: "", client: [], clientText: "", err: String(mod.__err) }) : mute(() => renderPage(mod, w.cookie, path, { id: S }, sp, lc)));
  const snap = async () => JSON.stringify([await P.hrLeave.findMany({ where: { tenantId: T }, select: { id: true, status: true, decidedById: true }, orderBy: { id: "asc" } }), await P.auditLog.count({ where: { tenantId: T } }), await P.outboxEvent.count({ where: { tenantId: T } })]);
  // ── F3-G7a · live proof (ruling G7: FIRST) ──
  {
   const bad: string[] = [], seen: string[] = [], s0 = await snap();
   const one = (w: Any, id: string) => call(ACT.decideLeaveAction, w, (fd) => [fd], { systemId: S, leaveId: id, status: "APPROVED" }, PATH), bulk = (w: Any, ids: string[]) => call(ACT.bulkDecideLeaveAction, w, (fd) => [S, { status: "idle" }, fd], { leaveIds: ids, status: "APPROVED" }, PATH);
   const thrown = (r: Res, name: string) => r.kind === "THROW" && r.name === name, none = (r: Res, n: number) => r.kind === "RET" && (r.v as Any)?.status === "done" && (r.v as Any)?.done === 0 && ((r.v as Any)?.failed ?? []).length === n;
   const CASES: [string, Res, boolean][] = [];
   for (const [n, id] of [["own", LV.self], ["colleague's", LV.col]] as const) { const a = await one(W.self, id); CASES.push([`staff · decide · ${n}`, a, thrown(a, "ForbiddenError")]); }
   { const b = await bulk(W.self, [LV.self, LV.col]); CASES.push(["staff · bulk · own + colleague's", b, thrown(b, "ForbiddenError")]); }
   { const a = await one(W.mgrU2, LV.m2), b = await bulk(W.mgrU2, [LV.m2]); CASES.push(["branch manager · decide · own", a, thrown(a, "HrLeaveDecisionError")], ["branch manager · bulk · own", b, none(b, 1)]); }
   { const a = await one(W.mgrU2, LV.col), b = await bulk(W.mgrU2, [LV.col]); CASES.push(["branch manager · decide · other branch", a, thrown(a, "HrBranchError")], ["branch manager · bulk · other branch", b, none(b, 1)]); }
   for (const [n, r, ok] of CASES) { seen.push(`${n} = ${show(r).slice(0, 70)}`); if (!ok) bad.push(`NOT REFUSED AS EXPECTED — ${n}: ${show(r)}`); }
   if (s0 !== (await snap())) bad.push("a leave row / audit / event changed during the refusals");
   const pos = await call(ACT.decideLeaveAction, W.mgrU1, (fd) => [fd], { systemId: S, leaveId: LV.sac, status: "REJECTED" }, PATH), st = (await P.hrLeave.findUnique({ where: { id: LV.sac }, select: { status: true } }))?.status;
   if (pos.kind === "THROW" || st !== "REJECTED") bad.push(`positive control: ${show(pos)} status=${st}`);
   { // ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ▸ review F1: home employee of the approver's branch, on loan elsewhere on the leave's first day — the actions ACCEPT ◂
    const a = await call(ACT.decideLeaveAction, W.mgrU3, (fd) => [fd], { systemId: S, leaveId: OUT.one, status: "REJECTED" }, PATH), b = await call(ACT.bulkDecideLeaveAction, W.mgrU3, (fd) => [S, { status: "idle" }, fd], { leaveIds: [OUT.bulk], status: "REJECTED" }, PATH);
    const st1 = (await P.hrLeave.findUnique({ where: { id: OUT.one }, select: { status: true } }))?.status, st2 = (await P.hrLeave.findUnique({ where: { id: OUT.bulk }, select: { status: true } }))?.status;
    seen.push(`3b loan-out · decide = ${show(a).slice(0, 60)} → ${st1}`, `3b loan-out · bulk = ${show(b).slice(0, 80)} → ${st2}`);
    if (a.kind === "THROW" || st1 !== "REJECTED") bad.push(`3b loan-out decide NOT ACCEPTED: ${show(a)} status=${st1}`);
    if (b.kind !== "RET" || (b.v as Any)?.done !== 1 || st2 !== "REJECTED") bad.push(`3b loan-out bulk NOT ACCEPTED: ${show(b)} status=${st2}`);
   }
   console.log(`  · G7 live proof: ${seen.join(" · ")} · rows unchanged=${s0 !== "" && !bad.some((b) => b.startsWith("a leave row"))} · positive control status=${st}`);
   chk("F3-G7a", !bad.length, "every case refused · rows unchanged · positive control decides", L(bad, 8));
  }
  // ── F3-G7b · decide controls ──
  {
   const WANT: Record<string, boolean> = { owner: true, mgr: true, decider: true, mgrU1: true, self: false, mgrU2: false, mgrU3: true /* ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ◂ */ }, ROW: Record<string, string> = { self: `QCV5e3 eSelf ${tag}`, mgrU2: `QCV5e3 eMgrTwo ${tag}`, mgrU3: `QCV5e3 eOut ${tag}` }, bad: string[] = [], got: string[] = [];
   for (const [k, want] of Object.entries(WANT)) for (const lc of ["th", "en"] as const) {
    const r = await page(LP, PATH, W[k], {}, lc), cut = r.html.search(/data-testid="hr-ot-/), part = cut > 0 ? r.html.slice(0, cut) : r.html, txt = textOfHtml(part);
    const boxes = count(part, 'type="checkbox"'), btn = ["approve", "reject"].filter((b) => txt.includes(msg(lc, `hr.legacy.bulk.${b}`).split("(")[0]!.trim())).length, has = boxes > 0 || btn > 0;
    got.push(`${k}/${lc}=${r.err ? `err ${r.err.slice(0, 30)}` : `${boxes}☐ ${btn}btn`}`);
    if (r.err) bad.push(`${k}/${lc}: ${r.err.slice(0, 60)}`); else if (want ? !(boxes > 0 && btn === 2) : has) bad.push(`${k}/${lc}: controls ${has ? "offered" : "missing"}`);
    if (!r.err && ROW[k] && !txt.includes(ROW[k]!)) bad.push(`${k}/${lc}: the pending row is not listed`);
   }
   chk("F3-G7b", !bad.length, "controls ⇔ the viewer can decide a listed row", `${L(bad, 8)} · ${got.join(" ")}`);
  }
  // ── F3-G7c · static (round 3b) ── // ORACLE-EDIT (HR VIS-5e · controller) 4 Dec 3b ◂
  {
   const bad: string[] = [], strip = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1"), ui = rd("src/lib/modules/hr/ui.tsx"), sec = dTops(ui).find((t) => t.kind === "fn" && t.name === "HrLeaveSection")?.text ?? "", pg = rd("src/app/app/sys/[id]/hr/leave/page.tsx");
   if (!sec) bad.push("HrLeaveSection not found");
   if (/\blistInbox\s*\(/.test(strip(sec))) bad.push("HrLeaveSection calls listInbox(");
   if (/\blistInbox\b/.test(strip(pg))) bad.push("leave page uses listInbox");
   const ro = /<ul\b[^>]*data-testid="hr-leave-pending-readonly"[\s\S]*?<\/ul>/.exec(sec)?.[0] ?? "", bulk = rd("src/lib/modules/hr/BulkLeaveApprovals.tsx"), wrap = ["whitespace-normal", "break-words"].filter((c) => new RegExp(`\\{i\\.meta[\\s\\S]{0,200}${c}`).test(bulk));
   if (ro) { if (/\bextra:\s*impactOf\(/.test(sec) && !(/pendingImpact\.(has|get)\(it\.id\)/.test(ro) && /impactOf\(/.test(ro))) bad.push("read-only list without the shift-impact line"); const miss = wrap.filter((c) => !ro.includes(c)); if (miss.length) bad.push(`read-only list without ${miss.join(" + ")}`); if (wrap.length !== 2) bad.push("control: the normal row has no wrapping classes"); }
   const fn = dTops(rd(D_ACT)).find((t) => t.kind === "fn" && t.name === "requestLeaveAction")?.text ?? "", at = fn.indexOf("await hrTarget("), c0 = at < 0 ? -1 : fn.indexOf("} catch (", at), body = c0 < 0 ? [] : fn.slice(c0).split("\n"), end = body.findIndex((l, i) => i > 0 && /^\s*\}/.test(l)), lines = end < 0 ? [] : body.slice(0, end + 1), un = lines.filter((l) => !/HR VIS-5e\s*·\s*D\b[^\n]*◂/.test(l));
   if (at >= 0 && c0 >= 0 && c0 - at < 600) { if (!lines.length || un.length) bad.push(`G1 catch: ${un.length} of ${lines.length} line(s) without the lane-D marker («${(un[0] ?? "").trim().slice(0, 40)}»)`); } else bad.push("G1 catch around the target lookup not found");
   chk("F3-G7c", !bad.length, "no inbox reader · read-only row = normal row · catch marked", L(bad));
  }
  // ── F3-G5 · result line first ──
  {
   const bad: string[] = [], AP = rd("src/app/app/approvals/page.tsx"), cls = /data-testid="hr-leave-cancel-flash"\s+className="([^"]*)"|className="([^"]*)"\s+data-testid="hr-leave-cancel-flash"/.exec(AP), tokens = (cls?.[1] ?? cls?.[2] ?? "").split(/\s+/).filter((c) => /^(border|text)-\[color:var\(--color-danger\)\]$/.test(c));
   if (tokens.length !== 2) bad.push(`control: danger tokens of hr-leave-cancel-flash = ${tokens.join(",") || "∅"}`);
   for (const lc of ["th", "en"] as const) {
    const sentence = msg(lc, "hr.leave.requestMsg.overlap"), r = await page(LP, PATH, W.self, { lmsg: "overlap" }, lc), al = alertEls(r.html).filter((a) => a.text.includes(sentence)), row = r.html.indexOf(`QCV5e3 eSelf ${tag}`), head = r.html.indexOf(`HRG ${tag}`), form = r.html.indexOf('name="toDate"'), hs = headings(r.html).filter((h) => h.at > head);
    if (r.err || al.length !== 1) { bad.push(`${lc}: ${al.length} alert(s) with the sentence ${r.err.slice(0, 50)}`); continue; }
    const a = al[0]!;
    if (!(head >= 0 && a.at > head)) bad.push(`${lc}: alert before the page header`);
    if (!(row > 0 && a.at < row) || !(form > 0 && a.at < form)) bad.push(`${lc}: alert after ${a.at > row ? "the pending rows" : "the form"}`);
    if (hs.length && a.at > hs[0]!.at) bad.push(`${lc}: alert under the heading «${hs[0]!.text.slice(0, 30)}», not first in the content`);
    const miss = tokens.filter((t) => !a.tag.includes(t)); if (miss.length) bad.push(`${lc}: alert without ${miss.join(" + ")}`);
   }
   chk("F3-G5", !bad.length, "one alert · first in the content · danger frame", L(bad, 8));
  }
  // ── F3-G6 · no-permission block ──
  {
   const bad: string[] = [];
   for (const lc of ["th", "en"] as const) {
    const title = msg(lc, "hr.legacy.leave.submit").replace(/^\+\s*/, ""), sentence = msg(lc, "hr.hub.noAccess");
    for (const sp of [{}, { lmsg: "noPermission" }] as Record<string, string>[]) {
     const r = await page(LP, PATH, W.paySelf, sp, lc), txt = textOfHtml(r.html), n = count(txt, sentence), at = `${lc}${sp.lmsg ? "+code" : ""}`;
     if (r.err) { bad.push(`${at}: ${r.err.slice(0, 60)}`); continue; }
     if (n !== 1) bad.push(`${at}: the sentence is on the page ×${n}`);
     if (sp.lmsg) continue;
     const hs = headings(r.html), h = hs.find((q) => q.text === title), pos = r.html.indexOf(sentence), before = hs.filter((q) => q.at < pos).at(-1);
     if (!h) { bad.push(`${at}: no heading «${title}» (headings: ${hs.map((q) => q.text.slice(0, 18)).join(" / ")})`); continue; }
     if (before !== h) bad.push(`${at}: the sentence sits under «${before?.text.slice(0, 30) ?? "no heading"}»`);
     else if (textOfHtml(r.html.slice(h.end, pos)).length > 0) bad.push(`${at}: «${textOfHtml(r.html.slice(h.end, pos)).slice(0, 30)}» between the heading and the sentence`);
    }
   }
   chk("F3-G6", !bad.length, "own block, headed, once", L(bad, 8));
  }
  // ── F3-G4 · year bound ──
  {
   const bad: string[] = [], now = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric" }).format(new Date()));
   for (const [q, want] of [["1483", now], ["1999", now], ["3000", now], ["99999", now], ["abc", now], ["", now], ["2000", 2000], ["2031", 2031], ["2999", 2999]] as [string, number][]) for (const lc of (q === "1483" || q === "2031" ? ["th", "en"] : ["th"]) as ("th" | "en")[]) {
    const r = await page(SP, `/app/sys/${S}/hr/settings`, W.owner, { tab: "holidays", year: q }, lc), i = r.html.indexOf('data-testid="hr-settings-holiday-year"'), s = i < 0 ? -1 : r.html.lastIndexOf("<form", i), f = s < 0 ? "" : r.html.slice(s, r.html.indexOf("</form>", i)), inputs = [...f.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]), val = (t: string) => unent(/\svalue="([^"]*)"/.exec(t)?.[1] ?? "∅");
    const vis = val(inputs.find((t) => t.includes('data-testid="hr-settings-holiday-year"')) ?? ""), sub = inputs.filter((t) => /\sname="year"/.test(t)).map(val).join("+"), shown = String(lc === "th" ? want + 543 : want);
    if (!f) bad.push(`year=${q}/${lc}: no year form ${r.err.slice(0, 50)}`); else if (vis !== shown && sub !== String(want)) bad.push(`year=${q}/${lc}: field «${vis}» submits ${sub}, want ${shown} / ${want}`); else if (vis !== shown || (sub !== String(want) && sub !== `${want}+${want}`)) bad.push(`year=${q}/${lc}: field «${vis}» submits ${sub}, want ${shown} / ${want}`);
   }
   chk("F3-G4", !bad.length, "outside 2000–2999 = the current year", L(bad, 8));
  }
 } catch (e) { console.log(`🔴 fix-round-3 DB part: ${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 3).join(" | ")}`); } finally {
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, "qc-hr-v5e3-");
  chk("F3-Z1", !res.length, "none", res.join(",") || "none");
 }
}
