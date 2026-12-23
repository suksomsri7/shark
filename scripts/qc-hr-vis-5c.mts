// QC HR VIS-5c employee register + profile (mockup 02) · number masking · brief hr-brief-VIS-5c.md (+ CONTROLLER RULINGS) · notes hr-VIS-5bc-oracle.md · ⚠️ ORACLE-EDIT only · QC_FORCE=1 · --list
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 QC_H06_BASE=d350c26cb95cec22c9b0bcb6e897f79a18a7b0f7 pnpm exec tsx scripts/qc-hr-vis-5c.mts
// HR VIS-5c oracle (17 Nov · after VIS-5b merge) ▸ BASE = merge-base(HEAD, local session/hr) = 8df167086 (VIS-5b + PRIV-3 in base) · + role matrix G1 · payload-wide PII G2 · action surface A1 · owner-list absences A2 · leave-today R10 · tab data V10 · no pay on profile V11 · notes hr-VIS-5c-oracle.md ◂
// ORACLE-EDIT (HR VIS-5c · controller r2) ▸ round 2 (visual review r1 FIX REQUIRED): W1 + B4 wording · D1 panel (A1) · D2 profile banner/stats/แก้ไข (B6/B7) · D3 contract chip (B5) · D4 header/filters/type line/footer (B11) · D5 en edit form (B3) — layout items are walker r2 assertions (walk-hr-matrix.json) ◂
// No browser: pages rendered in-process (server components awaited, "use client" components kept with their props = what the browser/RSC receives).
//   Table/card layout per size, sticky footer, fold and clipping are the controller's walk.
import { type Any, type Def, ROOT, rd, errText, makeRegistry, qc4Env, makeFixtures, cleanupFx, residueOf, tagOf, addDay, dbDate, PAYROLL_RULES_FILE, PAYROLL_RULES_SHA, sha, stripComments, importsOf, fileAt } from "./qc-hr-lib.mjs";
import { retiredAt, retiredLine } from "./qc-hr-retired.mjs"; // ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ register of retired scope judges ◂
import { installNetGuard, NET, sweepTenants, sweepResidue } from "./qc-hr-h4.3-lib.mjs";
import { textOfAny } from "./qc-hr-priv-2-lib.mjs";
import { H, BASE, UI, diffStatics, msgStatics, invHas, invRows, baseIdsGone, pinned, installIntl, loadClientSet, renderPage, inScope, overrideMessages, CUR, idsWith, elOf, showsNum, attrOf, hrefsIn, queryOf, textOfHtml, isClientFile, type Rendered, renderTree, h, headingWith, beforeTabs, dayMonRe, thaiTokens } from "./qc-hr-vis-5-lib.mjs"; // HR VIS-5c oracle ▸ + inScope (G1 outcomes) ◂
import { srcFiles } from "./qc-hr-lib.mjs"; // HR VIS-5c oracle ▸ A2 ◂
import { ticketBase } from "./qc-hr-vis-5-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ▸ post-merge: S6/S7 judge "what VIS-5c changed" against its frozen pre-ticket base (7d532038e when an ancestor of HEAD, else BASE) — same meaning on the lane, on session/hr and on later branches ◂

const SUITE = "qc-hr-vis-5c", ARGV = process.argv.slice(2), FORCE = process.env.QC_FORCE === "1" || ARGV.includes("--force-run"), PFX = "qc-hr-vis5c-";
const F = { list: "src/app/app/sys/[id]/hr/employees/page.tsx", prof: "src/app/app/sys/[id]/hr/employees/[employeeId]/page.tsx", form: `${H}EmployeeProfileForm.tsx`, pui: `${H}people-ui.tsx`, prules: `${H}people-rules.ts` };
const PG_LIST = "/app/sys/[id]/hr/employees", PG_PROF = "/app/sys/[id]/hr/employees/[employeeId]";
const NEW_LIST = ["hr-people-add", "hr-people-add-name", "hr-people-tab-*", "hr-people-search", "hr-people-dept", "hr-people-ended", "hr-people-table", "hr-people-row-*", "hr-people-more-*", "hr-people-page-*", "hr-people-panel"];
const NEW_PROF = ["hr-profile-tab-*", "hr-profile-edit", "hr-profile-mask-*", "hr-profile-reveal-*", "hr-profile-connections", "hr-profile-footer"];
const PIN: Record<string, [string, string, string]> = {
 loadEmployeeProfileForViewer: [`${H}privacy.ts`, "f81f520fb7d77683", "PRIV-2"], employeeProfileInputFromForm: [`${H}privacy.ts`, "4881fef53b09c73e", "save"], hrAccessOf: [`${H}privacy.ts`, "f43b250508aacf7a", ""],
 saveEmployeeProfileAction: [`${H}actions.ts`, "a6b692f433368d6c", "action"], createEmployeeAction: [`${H}actions.ts`, "9c1d60297014fae7", "action"] /* HR VIS-5c re-merge ▸ PRIV-3 R12 hrTargetOwned line · was c68d95dd92bd1867 ◂ */, updateEmployeeAction: [`${H}actions.ts`, "6a17e260ed2a0b9c", "action"] /* HR VIS-5c re-merge ▸ PRIV-3 R12 · was 137847337e737078 ◂ */, setWorkScheduleAction: [`${H}actions.ts`, "dddbcec35f25a1bd", "action"], removeEmployeeAction: [`${H}actions.ts`, "522b543a32fb3f5d", "action"] /* HR VIS-5c re-merge ▸ PRIV-3 R12 · was b399879cfad42bc0 ◂ */,
 leaveBalances: [`${H}leave.ts`, "44b7c4aa34a74ca7", ""], cardSubjectOf: [`${H}lifecycle.ts`, "5057bcecdc12fe88", ""], employeeLineStatus: [`${H}line-link.ts`, "6fa7baa0c6e4a7e0", ""], loadLifecycleForViewer: [`${H}lifecycle.ts`, "7bbf9b480808bea4", ""],
 employeesOnLeave: [`${H}service.ts`, "1520032d528518dd", ""], listEmployees: [`${H}service.ts`, "fefee646530f092a", ""], listRemovedEmployees: [`${H}service.ts`, "ef0397108564fb00", ""],
};

const D = (id: string, g: string, sb: string, t: string): Def => [id, g, ({ C: "CRITICAL", M: "MAJOR", m: "MINOR" } as const)[sb[0] as "C"], sb[1] === "R" ? "RED" : "GREEN", t];
const CHECKS: Def[] = [
 D("S1", "§7 §8", "MG", "[static] diff vs merge-base(session/hr) (= 8df167086 after the VIS-5b merge): only VIS-5c files + shared lists + marked oracle edits · VIS-5b-only files refused"),
 D("S2", "§8", "MG", "[static] every hunk of a VIS-5c file adds \"HR VIS-5c\" · ui.tsx hunks only in base 453-730 / import block · new files marked in first 3 lines"),
 D("S3", "§8", "CG", "[static] [control] payroll-rules.ts byte-identical · pinned bodies (profile loader · form parser · employee actions · lifecycle/leave/line readers) unchanged"),
 D("S4", "F16.1", "CG", "[static] [control] fitness F16.1 clean"),
 D("S5", "§5", "MR", "[static] hr.people block: th = en keys · right after hr.life · en values have no Thai · no other message key changed · no Thai literal in new JSX/TS"),
 D("S6", "§5", "MR", "[static] inventory rows (wo VIS-5c) for every new id of both pages · hr-profile-unit / -employment-status rows' conditional updated · every hr-people-*/new hr-profile-* id in code has a row"),
 D("S7", "§5", "MG", "[static] [control] every test id of both pages in the base inventory still exists in the source"),
 D("S8", "§5 careless build", "CG", "[static] [control] EmployeeProfileForm <form> tag unchanged + ./privacy-shared import · employees page gains no guard import (PAGE_GUARD_BASELINE) · profile page S-2 shape (one <EmployeeProfileForm …/>, view.* refs, no raw reads) · ui.tsx employees marker kept"),
 D("S9", "§3 §5", "MR", "[static] people-ui.tsx + people-rules.ts exist, neither \"use client\" · people-rules no IO · no money in people-* · ui.tsx exports HrScheduleEditor"),
 D("S10", "§3 §8", "CR", "[pure] mask helpers: 1100000000021 → x-xxxx-xxxxx-02-1 · SSO → xxx-xxx-xx21 · bank → <bank> xxx-x-x4321 · < 4 digits/junk → —"),
 D("R1", "§2 9", "MR", "[db] register table hr-people-table: a row per person with name · code · position · start date"),
 D("R2", "§2 4", "MR", "[db] status tabs (links): rows per tab = data (all · full-time · part-time/daily · probation · ended = removed only) · tab counts shown · counts sum to all"),
 D("R3", "§2 5", "MR", "[db] search box (GET param read from the input): code · phone · part of name → exactly the matching rows"),
 D("R4", "§2 13", "MR", "[db] pagination 20 per page via hr-people-page-* links · pages disjoint · union = all"),
 D("R5", "§2 3 §4", "MR", "[db] + employee hr-people-add · ?add=1 opens the add panel (details open) with hr-people-add-name"),
 D("R6", "§1", "MR", "[db] branch-limited manager: register rows exist and only its scope (home branch + borrowed in)"),
 D("R7", "§1", "CG", "[db] [control] branch-limited manager: no other-branch person in register HTML or client props"),
 D("R8", "5c-2", "CG", "[db] [control] no pay rate / salary figure in the register (owner · HTML + client props)"),
 D("R9", "§2 15", "MR", "[db] ?emp= side panel hr-people-panel = read view of that person (masked numbers only)"),
 D("V1", "5c-1 §3", "CR", "[db] profile default view, entitled viewers (owner · payroll-all · payroll-U1 own branch): only masked ID/SSO/bank strings · no full number / house address in HTML or client props"),
 D("V2", "5c-1 5c-4", "CG", "[db] [control] not entitled today (manager · branch manager · leave-read staff · payroll-U1 on a borrowed person): no full number default or ?edit=1 (HTML + client props) · no mask · no eye"),
 D("V3", "5c-1 Q1", "MR", "[db] eye hr-profile-reveal-* is a link to ?edit=1 (no client reveal) for viewers who see numbers AND hold hr.employee.create (owner) · edit link hr-profile-edit for every hr.employee.create holder (owner · M · M-U1) — ruling 17 Nov (1)"), // HR VIS-5c oracle ▸ V2 + leave-read staff · V3 + managers' edit link ◂
 D("V4", "5c-1", "MG", "[db] [control] ?edit=1 for an entitled viewer: full value in the edit form (as today)"),
 D("V5", "§3 §5", "MR", "[db] EmployeeProfileForm only with ?edit=1 (no viewer gets it in the read view) · edit view has hr-profile-footer + hr-profile-unit"),
 D("V6", "§2 17 24", "MR", "[db] read view: hr-profile-tab-* links (?tab=, one aria-current) · hr-profile-connections"),
 D("V7", "§2 19 23", "MG", "[db] [control] probation banner + onboarding checklist progress 5/7 from lifecycle data (bow)"),
 D("V8", "§5", "MR", "[db] read-view dates: th Buddhist-year formatThaiDateFull · en formatShortDate · no ISO / mm/dd/yyyy / date input"),
 D("V9", "§5 §9", "MR", "[db] en profile + register (+ panel, add, edit, every tab): hr.people exists · no missing key · no th hr.people string reaches the en page (sentinel bundle — Thai data does not count)"), // ORACLE-EDIT (HR VIS-5c · controller) R1 ◂
 // HR VIS-5c oracle ▸ added 17 Nov (role matrix · payload-wide PII · action surface · owner-list absences · tab data) ◂
 D("G1", "PRIV-3 R2 Q1 · H2.10", "CG", "[db] [control] page matrix: register + profile render for O · payroll-all · payroll-U1 · M · M-U1 · leave-read staff (also ?emp= / ?add=1 / ?edit=1) · staff/kiosk/member → 404 on the register · staff on own profile → redirect /app/me/hr/profile · staff on another profile, kiosk, member → 404"),
 D("G2", "5c-1 5c-4", "CG", "[db] [control] register states (default · ?emp=namfon · ?add=1 · payroll-U1 ?emp=borrowed) for every register viewer: no full ID/SSO/bank/house value of ANY employee in HTML or client props · viewers not entitled for that person: no mask string, no eye"),
 D("A1", "§2 3 12 · 5c-1", "CG", "[db] [control] action surface: server actions bound on register (default · ?add=1) and profile (default · ?edit=1) ⊆ today's set for every viewer (no reveal/audit/import action) · owner register keeps create/update/schedule/remove + PinField"),
 D("A2", "owner list", "CG", "[db] [control] owner-list items absent: no CSV import control (th/en) · no ยืมตัว tag · no document expiry dates (ruling 4) · no booking ตั้งเป็นช่าง / CRM commission in the profile (all tabs, th/en) · no sensitive_view audit action in src/"),
 D("R10", "§2 10 · §6 1", "MR", "[db] leave-today badge from employeesOnLeave: row of a person on approved leave today shows it (th text has «ลา…วันนี้» and does not claim ลาป่วย — no leave type in employeesOnLeave, ruling 17 Nov (5) · en text has leave) · a person not on leave does not"),
 D("V10", "§2 18 · §6 3", "MR", "[db] ?tab=leave = leaveBalances(viewer) (policy name + balance) · a viewer leaveBalances refuses (payroll-U1) gets no balances · ?tab=schedule = HrScheduleEditor (setWorkScheduleAction · start-<wd> inputs)"),
 D("A3", "ruling 17 Nov (1)(2)", "MR", "[db] editor controls only for hr.employee.create holders (the key every register/profile editor action asserts): payroll-all · payroll-U1 · leave-read staff get no create/update/schedule/remove/restore/doc/save action, no PinField, no EmployeeProfileForm, no hr-people-add(-name) / hr-people-more-* / hr-profile-edit / hr-profile-reveal-* — register default · ?add=1 · ?emp= and profile default · every tab · ?edit=1 · their ?edit=1 = 200 with the same test ids as their default view (the flag is ignored — no new refusal) · [control] O · M · M-U1 keep the register editors"),
 D("W1", "R1 (controller 18 Nov) · mockup 02", "MR", "[static+db] approved mockup wording restored: th hr.people.title = พนักงาน · branches = {n} สาขา · unitPeople = {name} {n} คน · col.unit = สาขา · branch = สาขา · owner th register shows «2 สาขา · <unit> N คน» · r2 B4: prof.conn.pin = PIN POS · prof.conn.pinChange = เปลี่ยน PIN · form.save = บันทึก · dept filter shows «แผนก» · ต้องจัดการ tiles «Onboarding ค้าง» / «Offboarding» · bow banner action «ประเมิน» (not ผ่านทดลองงาน) · checklist heading «Onboarding checklist» · [exception a] col.pin stays (F16.4 forbids th = PIN)"), // ORACLE-EDIT (HR VIS-5c · controller) R1 ◂ · r2 ◂
 D("V11", "§5 5c-2", "CG", "[db] [control] no pay figure on the profile: every hr-profile-tab-* state (and the default) for every profile viewer — no salary of the person in HTML or client props"),
 // ORACLE-EDIT (HR VIS-5c · controller r2) ▸ round-2 rulings (17 Nov) ◂
 D("D1", "r2 A1", "MR", "[db] ?emp=bow panel: แก้ไข on the «ข้อมูลส่วนตัว» heading not the header · «ครบ <date> (อีก N วัน)» · hr-people-prob-stats «เริ่ม <date> · 90 วัน · สาย L · ขาด A · OT H ชม.» (loadAttendanceMonth summed) · [exception] footer = profile link"),
 D("D2", "r2 B6 B7", "MR", "[db] profile: banner + hr-people-prob-stats below the tabs · แก้ไข on the «ข้อมูลส่วนตัว» heading (O · M) · no late/absent/OT for viewers loadAttendanceMonth refuses"),
 D("D3", "r2 B5", "MR", "[db] register row of a person with a contract end date shows «สัญญาถึง <date>» (en «Contract until») · a person without one does not"),
 D("D4", "r2 B11", "MR", "[db] register: header tail sentence · filters search → branch → dept → ended · no visible ค้นหา (sr-only ok) · type line 2 = pay type (O; never for non-payroll) · hr-people-summary per-branch counts (+ สิ้นสุด N)"),
 D("D5", "r2 B3", "MR", "[db] EmployeeProfileForm alone (owner ?edit=1 props): en has no Thai label/legend/option · [control] th has"),
 D("Z1", "-", "CG", "residue · outbound"),
];
const R = makeRegistry(SUITE, "", CHECKS);
if (ARGV.includes("--list")) { R.printList(); process.exit(0); }
const { chk } = R;
const all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true);
const fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
const L = (xs: string[], n = 8) => xs.slice(0, n).join(" | ") || "ok";
const built = rd(F.prules).includes("HR VIS-5c") || rd(F.pui).includes("HR VIS-5c");
if (!built && !FORCE) R.skipExit(["no HR VIS-5c marker in people-rules.ts / people-ui.tsx"]);

// ═════════════ statics ═════════════
{
 const d = diffStatics("5c");
 const retS1 = retiredAt("qc-hr-vis-5c", "S1"); if (retS1) console.log(retiredLine(retS1)); /* ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ S1: the VIS-5C "changed files ⊆ the ticket's list" scope is RETIRED once its merge 471f6fc69 is an ancestor of HEAD (register: qc-hr-retired) ◂ */
 chk("S1", !!retS1 || !d.outside.length, "none outside", `outside=${L(d.outside)} base=${BASE.slice(0, 9)}`);
 const retS2 = retiredAt("qc-hr-vis-5c", "S2"); if (retS2) console.log(retiredLine(retS2)); /* ORACLE-EDIT (HR-SCREENFIX-1223) 23 Dec ▸ S2 retired (COMMON §H.1) ◂ */
 chk("S2", !!retS2 || !d.bad.length, "all marked", L(d.bad));
 const retPin = retiredAt("qc-hr-vis-5c", "S3.employeeLineStatus"); if (retPin) console.log(retiredLine(retPin)); /* ORACLE-EDIT (HRAPI-INT) 22 Dec ▸ S3: that one pinned body only ◂ */
 const pins = pinned(PIN).filter((x: string) => !(retPin && x === "employeeLineStatus")), ps = sha(rd(PAYROLL_RULES_FILE)) === PAYROLL_RULES_SHA;
 const retActs = retiredAt("qc-hr-vis-5c", "S3.actions"); if (retActs) { console.log(retiredLine(retActs)); for (let i = pins.length - 1; i >= 0; i--) if (/^(saveEmployeeProfile|createEmployee|updateEmployee|setWorkSchedule)Action\(/.test(pins[i]!)) pins.splice(i, 1); } /* ORACLE-EDIT (HR-SCREENFIX-1223) 23 Dec ▸ S3: these four pinned bodies only ◂ */
 chk("S3", ps && !pins.length, "identical", `payroll-rules=${ps} changed=${L(pins)}`);
 let f161 = "not run", pageGuard: Any = null;
 try { const fit = (await import("./fitness-hr.mjs" as string)) as Any, { hits } = fit.scanF161(ROOT); f161 = hits.length ? hits.slice(0, 4).map((h: Any) => `${h.file}:${h.line} ${h.field}`).join(" | ") : ""; pageGuard = fit.pageGuard(ROOT, `${ROOT}/${F.list}`); } catch (e) { f161 = errText(e); }
 chk("S4", f161 === "", "clean", f161 || "clean");
 const m = msgStatics("5c") as Record<string, unknown>; { const k = retiredAt("qc-hr-vis-5c", "S5.keys"); if (k) { m.thOnly = m.enOnly = true; console.log(retiredLine(k)); } } /* ORACLE-EDIT (HRAPI-INT) 22 Dec ▸ S5: "no other message key changed vs BASE" retired once merged (COMMON §H.1) ◂ */
 chk("S5", all(m), "all", fails(m));
 const src = [UI, F.list, F.prof, F.pui, F.form].map(rd).join("\n");
 const inv = [...invHas(NEW_LIST, PG_LIST, "VIS-5c"), ...invHas(NEW_PROF, PG_PROF, "VIS-5c")], missing = [...NEW_LIST, ...NEW_PROF].filter((id) => !src.includes(id.replace(/\*$/, "")));
 const cond = (rows: Any[], id: string) => rows.find((r) => r.page === PG_PROF && r.testid === id)?.conditional ?? "";
 const TB = ticketBase("5c"); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const condMoved = ["hr-profile-unit", "hr-profile-employment-status"].filter((id) => cond(invRows(false), id) === cond(invRows(true, TB), id) || !/edit/i.test(cond(invRows(false), id))); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov S6: base = ticket base TB ◂
 const inCode = [...new Set([...src.matchAll(/hr-(people|profile-(tab|edit|mask|reveal|connections|footer))[a-z0-9-]*[a-z0-9-]?(\$\{)?/g)].map((x) => (x[3] ? `${x[0].slice(0, -2)}*` : x[0])))];
 const noRow = inCode.filter((id) => invHas([id], id.startsWith("hr-people") ? PG_LIST : PG_PROF, "VIS-5c").length && !(id.startsWith("hr-people") && !invHas([id], PG_PROF, "VIS-5c").length));
 chk("S6", !inv.length && !missing.length && !condMoved.length && !noRow.length, "rows + code", `noRow=${L(inv, 4)} notInCode=${L(missing, 4)} conditional=${L(condMoved)} codeNoRow=${L(noRow, 3)}`);
 const gone = [...baseIdsGone(PG_LIST, TB), ...baseIdsGone(PG_PROF, TB)]; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov S7: ticket base TB ◂
 chk("S7", !gone.length, "all present", `${L(gone)} ticketBase=${TB.slice(0, 9)}`); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const formTag = (s: string) => /<form\b[^>]*>/.exec(s)?.[0] ?? "∅", guardImp = (s: string) => importsOf(s).filter((i) => /hr\/(privacy|scope)$/.test(i.spec)).map((i) => i.spec).sort().join();
 const pg = stripComments(rd(F.prof)), forms = pg.match(/<EmployeeProfileForm\b[^>]*\/>/g) ?? [];
 const s8 = { formTag: formTag(rd(F.form)) === formTag(fileAt(BASE, F.form) ?? ""), sharedImp: /from\s+["']\.\/privacy-shared["']/.test(rd(F.form)), noGuardImport: guardImp(rd(F.list)) === guardImp(fileAt(BASE, F.list) ?? "") && pageGuard?.guarded === true, /* HR VIS-5c re-merge ▸ PRIV-3 R1 gated the register page (requireHrPage · row dropped from PAGE_GUARD_BASELINE) ⇒ the page must stay guarded · was guarded === false ◂ */
  oneForm: forms.length === 1 && /systemId=\{id\}\s+emp=\{view\.profile\}\s+canSeeSensitive=\{sensitive\}/.test(forms[0] ?? ""), viewRefs: [...new Set([...pg.matchAll(/\bview\.(\w+)/g)].map((x) => x[1]))].sort().join() === "canSeeSensitive,docs,profile", noRaw: !/getEmployee|tenantDb|hrEmployee|hr\/service/.test(pg), marker: rd(UI).includes("// ───────────── พนักงาน (employees)") };
 chk("S8", all(s8), "all", fails(s8));
 const pr = rd(F.prules), pu = rd(F.pui);
 const s9 = { exist: !!pr && !!pu, notClient: !!pu && !isClientFile(F.pui) && !isClientFile(F.prules), rulesPure: !!pr && importsOf(pr).every((i) => i.type) && !/\bawait\b|prisma|tenantDb|fetch\(/.test(stripComments(pr)), noMoney: !!pu && !/฿|Satang|formatBaht|baseSalary|hourlyRate/.test(stripComments(pr + pu)), scheduleEditor: /export\s+(async\s+)?function\s+HrScheduleEditor\b/.test(rd(UI)) };
 chk("S9", all(s9), "all", fails(s9));
}

// ═════════════ pure: mask helpers (found by behaviour — the brief names formats, not function names) ═════════════
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const NID = "1100000000021", SSO = "1234567821", ACC = "1234564321";
const imp = async (s: string) => (await import(s).catch((e: unknown) => ({ __err: errText(e) }))) as Any;
{
 const pr = rd(F.prules) ? await imp("@/lib/modules/hr/people-rules") : null, fns = Object.values(pr ?? {}).filter((f) => typeof f === "function") as ((...a: Any[]) => Any)[];
 const tryF = (f: (...a: Any[]) => Any, ...a: Any[]) => { try { return f(...a); } catch { return undefined; } };
 const nid = fns.find((f) => tryF(f, NID) === "x-xxxx-xxxxx-02-1"), sso = fns.find((f) => tryF(f, SSO) === "xxx-xxx-xx21");
 const bankCall = (f: (...a: Any[]) => Any, b: string, a: string) => [tryF(f, b, a), tryF(f, { bankName: b, bankAccountNo: a })].find((x) => typeof x === "string" && x.includes("x"));
 const bank = fns.find((f) => bankCall(f, "KBank", ACC) === "KBank xxx-x-x4321");
 const junk = ["12", "abc", "", null, undefined, "12-3"];
 const r = { nid: !!nid, sso: !!sso, bank: !!bank, nidDash: !!nid && tryF(nid, "1-1000-00000-02-1") === "x-xxxx-xxxxx-02-1", nidJunk: !!nid && junk.every((j) => tryF(nid, j) === "—"), ssoJunk: !!sso && junk.every((j) => tryF(sso, j) === "—"),
  bankJunk: !!bank && ["12", ""].every((j) => { const v = [tryF(bank, "KBank", j), tryF(bank, { bankName: "KBank", bankAccountNo: j })].find((x) => typeof x === "string"); return typeof v === "string" && v.includes("—") && !v.includes("12"); }), noFull: [nid && tryF(nid, NID), sso && tryF(sso, SSO), bank && bankCall(bank, "KBank", ACC)].every((v) => typeof v === "string" && !v.includes(NID) && !v.includes(SSO) && !v.includes(ACC)) };
 chk("S10", all(r), "all", `${fails(r)} exports=${fns.length}`);
}

// ═════════════ render + DB ═════════════
installNetGuard();
const { P, coreHash } = await qc4Env(SUITE);
installIntl();
console.log(`client components known: ${await loadClientSet()}`);
const M = { sys: await imp("@/lib/modules/system/service"), list: await imp("@/app/app/sys/[id]/hr/employees/page"), prof: await imp("@/app/app/sys/[id]/hr/employees/[employeeId]/page"), date: await imp("@/lib/ui/date"), svc: await imp("@/lib/modules/hr/service") /* HR VIS-5c oracle ▸ R10 premise ◂ */ };
const badImp = Object.entries(M).filter(([, m]) => m?.__err).map(([k, m]) => `${k}:${m.__err}`);
if (badImp.length) console.log(`import problems: ${badImp.join(" | ")}`);

const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${PFX}${Date.now()}${tag}`, fx = makeFixtures(P, coreHash, SLUG);
const D0 = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const digits = (n: number, seed: number) => String(Math.floor(seed) % 10 ** n).padStart(n, "7");
const SEED = Date.now();
const SAL = 2_765_431;
type Emp = { k: string; id: string; name: string; code: string; phone: string; unit: string; cls: "full" | "part" | "prob" | "ended"; nid: string; sso: string; acc: string; house: string };
async function buildFixture() {
 const T = await fx.newTenant("", "QC VIS5c shop");
 const U1 = await fx.newUnit(T, `QCV5c สาขาหนึ่ง ${tag}`, "u1"), U2 = await fx.newUnit(T, `QCV5c สาขาสอง ${tag}`, "u2");
 const HRS = (await M.sys.createSystem(T, "HR", `HR ${tag}`)).id as string;
 for (const u of [U1, U2]) await M.sys.linkUnit(T, HRS, u).catch(() => undefined);
 const sc = { tenantId: T, systemId: HRS };
 const PAY = { "hr.payroll.read": true, "hr.payroll.create": true, "hr.payroll.approve": true, "hr.payroll.pay": true, "hr.payroll.reverse": true };
 const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(T, t, `QCV5c ${t} ${tag}`, r, ua, p);
 const W = { owner: await mk("owner", "OWNER", [], {}), payAll: await mk("payall", "STAFF", ["*"], PAY), payU1: await mk("payu1", "STAFF", [U1], { "hr.payroll.read": true }), mgr: await mk("mgr", "MANAGER", [], {}), mgrU1: await mk("mgru1", "MANAGER", [U1], {}),
  staff: await mk("staff", "STAFF", ["*"], { "hr.leave.request": true }), kiosk: await mk("kiosk", "STAFF", ["*"], { "hr.attendance.clock": true }), member: await mk("member", "STAFF", [], {}), leaveRead: await mk("leaveread", "STAFF", ["*"], { "hr.leave.read": true }) }; // HR VIS-5c oracle ▸ + S K N (PRIV-3 viewers) · leave-read staff (register yes · sensitive no) ◂
 const defs: [string, string, Emp["cls"], string, string][] = [];
 for (let i = 1; i <= 12; i++) defs.push([`f${String(i).padStart(2, "0")}`, U1, "full", "FULL_TIME", "ACTIVE"]);
 defs.push(["namfon", U1, "full", "FULL_TIME", "ACTIVE"]);
 for (let i = 1; i <= 6; i++) defs.push([`p${i}`, U1, "part", i % 2 ? "PART_TIME" : "DAILY", "ACTIVE"]);
 for (let i = 1; i <= 5; i++) defs.push([i === 1 ? "bow" : `b${i}`, U1, "prob", "PROBATION", "PROBATION"]);
 defs.push(["u2a", U2, "full", "FULL_TIME", "ACTIVE"], ["u2b", U2, "part", "PART_TIME", "ACTIVE"], ["brw", U2, "full", "FULL_TIME", "ACTIVE"], ["e1", U1, "ended", "FULL_TIME", "ENDED"], ["e2", U2, "ended", "FULL_TIME", "ENDED"]);
 const E: Record<string, Emp> = {};
 for (const [i, [k, u, cls, type, st]] of defs.entries()) {
  const name = `QCV5c ${k} ${tag}`, code = `C5${tag.slice(0, 3)}${String(i + 1).padStart(2, "0")}`, phone = `08${digits(8, SEED / 7 + i * 7919)}`;
  const nid = `1${digits(12, SEED / 3 + i * 104729)}`, sso = digits(10, SEED / 11 + i * 15485863), acc = digits(10, SEED / 13 + i * 32452843), house = `zHOUSE${tag}${k}`;
  const id = await fx.mkEmp(T, HRS, name, { code, startDate: k === "bow" ? addDay(D0, -76) : "2023-03-20" /* ORACLE-EDIT (HR VIS-5c · controller r2): bow 90-day probation (D1/D2 stats) ◂ */, position: `ตำแหน่ง${k}`, unitId: u, status: st, ...(cls === "ended" ? { active: false, endDate: addDay(D0, -10) } : {}) });
  await P.hrEmployee.update({ where: { id }, data: { phone, employmentType: type, department: k.startsWith("p") ? "บาร์" : "หน้าร้าน", nationalId: nid, ssoNumber: sso, bankName: "KBank", bankAccountNo: acc, bankAccountName: `BN${tag}`, houseRegAddress: house, birthDate: new Date("1998-11-14T00:00:00Z"), ...(cls === "prob" ? { probationEndAt: dbDate(addDay(D0, 14)) } : {}), ...(k === "f02" ? { contractEndAt: dbDate(addDay(D0, 20)) } : {}) /* ORACLE-EDIT (HR VIS-5c · controller r2): D3 ◂ */ } });
  await P.hrSalaryProfile.create({ data: { ...sc, employeeId: id, payType: "MONTHLY", baseSalarySatang: SAL + i, ssoEligible: true } });
  E[k] = { k, id, name, code, phone, unit: u, cls, nid, sso, acc, house };
 }
 await P.hrEmployeeUnit.create({ data: { ...sc, employeeId: E.brw!.id, unitId: U1, fromDate: dbDate(addDay(D0, -3)), toDate: null } });
 await P.hrEmployee.update({ where: { id: E.namfon!.id }, data: { linkedUserId: W.staff.id } }); // HR VIS-5c oracle ▸ staff = namfon (own-profile redirect) ◂
 const policy = await P.hrLeavePolicy.create({ data: { ...sc, category: "VACATION", name: `zPOL${tag}`, quotaDays: 6 } }); // HR VIS-5c oracle ▸ V10 ◂
 await P.hrLeave.create({ data: { ...sc, employeeId: E.p1!.id, type: "SICK", fromDate: dbDate(D0), toDate: dbDate(D0), status: "APPROVED", days: 1 } }); // HR VIS-5c oracle ▸ R10 (on leave today) ◂
 for (let i = 0; i < 7; i++) await P.hrOnboardingTask.create({ data: { ...sc, employeeId: E.bow!.id, kind: "ONBOARDING", title: `งาน ${i + 1}`, sortOrder: i, ...(i < 5 ? { doneAt: new Date(), doneById: W.owner.id } : {}) } });
 return { T, U1, U2, HRS, W, E, policy: policy.name }; // HR VIS-5c oracle ▸ + policy ◂
}

let crashed = "";
try {
 const X = await buildFixture();
 const { W, E } = X, emps = Object.values(E);
 const list = (w: Any, sp: Record<string, string> = {}, lc: "th" | "en" = "th") => { CUR.missing = []; return renderPage(M.list, w.cookie, `/app/sys/${X.HRS}/hr/employees`, { id: X.HRS }, sp, lc); };
 const prof = (w: Any, e: Emp, sp: Record<string, string> = {}, lc: "th" | "en" = "th") => renderPage(M.prof, w.cookie, `/app/sys/${X.HRS}/hr/employees/${e.id}`, { id: X.HRS, employeeId: e.id }, sp, lc);
 const keyOfRow = (suffix: string) => emps.find((e) => e.id === suffix || e.code === suffix)?.k ?? `?${suffix.slice(0, 6)}`;
 const rowsOf = (r: Rendered) => idsWith(r.html, "hr-people-row-").map((x) => keyOfRow(x.slice(14)));
 /** rows of a list state across its hr-people-page-* links (≤ 6 pages) */
 async function collect(w: Any, sp: Record<string, string>): Promise<{ pages: string[][]; keys: Set<string>; first: Rendered }> {
  const first = await list(w, sp), pages = [rowsOf(first)], seen = new Set<string>([JSON.stringify(sp)]);
  const queue = idsWith(first.html, "hr-people-page-").map((id) => attrOf(elOf(first.html, id), "href")).filter(Boolean);
  while (queue.length && pages.length < 6) { const q = queryOf(queue.shift()!); if (seen.has(JSON.stringify(q))) continue; seen.add(JSON.stringify(q)); const r = await list(w, q); pages.push(rowsOf(r)); }
  return { pages, keys: new Set(pages.flat()), first };
 }
 const set = (ks: string[]) => [...ks].sort().join(",");
 const active = emps.filter((e) => e.cls !== "ended").map((e) => e.k);
 // R1 table
 const o = await list(W.owner), nf = E.namfon!, row = elOf(o.html, idsWith(o.html, "hr-people-row-").find((x) => keyOfRow(x.slice(14)) === "namfon") ?? "∅"), rt = textOfHtml(row);
 const start = [M.date.formatThaiDateFull?.("2023-03-20"), M.date.formatThaiDate?.(new Date("2023-03-20T00:00:00Z"))];
 const r1 = { rendered: !o.err || o.err, table: !!elOf(o.html, "hr-people-table"), row: !!row && rt.includes(nf.name), code: rt.includes(nf.code), position: rt.includes("ตำแหน่งnamfon"), start: start.some((s) => !!s && rt.includes(s)) };
 chk("R1", all(r1), "all", fails(r1));
 // R2 tabs
 const tabs = idsWith(o.html, "hr-people-tab-").map((id) => ({ id, el: elOf(o.html, id) })), want: Record<string, string[]> = { all: active, full: emps.filter((e) => e.cls === "full").map((e) => e.k), part: emps.filter((e) => e.cls === "part").map((e) => e.k), prob: emps.filter((e) => e.cls === "prob").map((e) => e.k), ended: emps.filter((e) => e.cls === "ended").map((e) => e.k) };
 const LBL: [keyof typeof want, string][] = [["all", "ทั้งหมด"], ["part", "พาร์ทไทม์"], ["prob", "ทดลองงาน"], ["ended", "สิ้นสุด"], ["full", "ประจำ"]];
 const r2: string[] = [];
 for (const [cls, label] of LBL) {
  const t = tabs.find((x) => textOfHtml(x.el).includes(label));
  if (!t) { r2.push(`${cls}:no tab`); continue; }
  if (!showsNum(t.el, want[cls]!.length)) r2.push(`${cls}:count≠${want[cls]!.length}`);
  const c = await collect(W.owner, queryOf(attrOf(t.el, "href") || "/"));
  if (set([...c.keys]) !== set(want[cls]!)) r2.push(`${cls}:rows ${c.keys.size}≠${want[cls]!.length}`);
 }
 chk("R2", !r2.length && want.full!.length + want.part!.length + want.prob!.length === want.all!.length, "tabs = data", L(r2));
 // R3 search
 const sEl = elOf(o.html, "hr-people-search"), qName = attrOf(/^<input/.test(sEl) ? sEl : (/<input\b[^>]*>/.exec(sEl)?.[0] ?? ""), "name");
 const r3: string[] = [];
 if (!qName) r3.push("no search input");
 else for (const [q, wantK] of [[nf.code, ["namfon"]], [E.p3!.phone, ["p3"]], [`QCV5c f0`, want.full!.filter((k) => /^f0/.test(k))]] as [string, string[]][]) { const c = await collect(W.owner, { [qName]: q }); if (set([...c.keys]) !== set(wantK)) r3.push(`${q.slice(0, 10)}:${c.keys.size}≠${wantK.length}`); }
 chk("R3", !r3.length, "matches only", L(r3));
 // R4 pagination
 const pg = await collect(W.owner, {}), flat = pg.pages.flat();
 const r4 = { first20: pg.pages[0]!.length === 20, pages: pg.pages.length >= 2, disjoint: flat.length === new Set(flat).size, union: set([...pg.keys]) === set(active) || `${pg.keys.size}≠${active.length}` };
 chk("R4", all(r4), "all", fails(r4));
 // R5 add panel
 const ad = await list(W.owner, { add: "1" }), det = (() => { const i = ad.html.indexOf('data-testid="hr-people-add-name"'), s = ad.html.lastIndexOf("<details", i); return i > 0 && s >= 0 ? ad.html.slice(s, ad.html.indexOf(">", s) + 1) : ""; })();
 const r5 = { addControl: !!elOf(o.html, "hr-people-add"), openOnAdd: /\sopen(=""|\s|>)/.test(det), nameInput: !!elOf(ad.html, "hr-people-add-name") };
 chk("R5", all(r5), "all", fails(r5));
 // R6/R7 branch-limited manager
 const mg = await collect(W.mgrU1, {}), scope = new Set(emps.filter((e) => e.unit === X.U1 || e.k === "brw").map((e) => e.k)), out = [...mg.keys].filter((k) => !scope.has(k));
 chk("R6", mg.keys.size > 0 && !out.length, "rows ⊂ scope", `rows=${mg.keys.size} out=${out.join(",") || "none"}`);
 const u2 = ["u2a", "u2b", "e2"].map((k) => E[k]!), leak = u2.flatMap((e) => [e.name, e.id]).filter((s) => mg.first.html.includes(s) || mg.first.clientText.includes(s));
 chk("R7", !mg.first.err && mg.first.html.length > 300 && !leak.length, "no U2", mg.first.err || L(leak));
 // R8 no pay in register
 const pay = emps.flatMap((e, i) => [String(SAL + i), ((SAL + i) / 100).toFixed(2), ((SAL + i) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })]).concat(["27,654", "27,655"]);
 const payHit = pay.filter((s) => o.html.includes(s) || o.clientText.includes(s));
 chk("R8", !o.err && !payHit.length && !/฿/.test(o.html), "no pay", o.err || L(payHit, 3));
 // profile: masking
 const full = (e: Emp) => [e.nid, `${e.nid[0]}-${e.nid.slice(1, 5)}-${e.nid.slice(5, 10)}-${e.nid.slice(10, 12)}-${e.nid[12]}`, e.sso, e.acc, `${e.acc.slice(0, 3)}-${e.acc[3]}-${e.acc.slice(4, 9)}-${e.acc[9]}`, e.house];
 const mask = (e: Emp) => [`x-xxxx-xxxxx-${e.nid.slice(10, 12)}-${e.nid[12]}`, `xxx-xxx-xx${e.sso.slice(-2)}`, `KBank xxx-x-x${e.acc.slice(-4)}`];
 const hits = (r: Rendered, e: Emp) => full(e).filter((s) => r.html.includes(s) || r.clientText.includes(s));
 const v1: string[] = [], v3: string[] = [], v5: string[] = [];
 const entitled: [string, Any, Emp][] = [["owner", W.owner, nf], ["payAll", W.payAll, nf], ["payU1", W.payU1, nf], ["owner/brw", W.owner, E.brw!]];
 const EDITOR = new Set(["owner", "owner/brw"]); // HR VIS-5c oracle ▸ ruling 17 Nov (1): eye/edit only where saveEmployeeProfileAction (hr.employee.create) would not refuse · payroll-only viewers: A3 pins absence ◂
 let ownDefault: Rendered | null = null;
 for (const [n, w, e] of entitled) {
  const r = await prof(w, e);
  if (n === "owner") ownDefault = r;
  if (r.err || r.html.length < 300) { v1.push(`${n}:render ${r.err.slice(0, 40)}`); continue; }
  const h = hits(r, e), mk = mask(e).filter((m) => !r.html.includes(m));
  if (h.length) v1.push(`${n}:full×${h.length}`);
  if (mk.length || idsWith(r.html, "hr-profile-mask-").length < 2) v1.push(`${n}:mask ${mk.length ? "missing" : "ids"}`);
  const eyes = idsWith(r.html, "hr-profile-reveal-");
  if (EDITOR.has(n) && (!eyes.length || !eyes.every((id) => /^<a\b/.test(elOf(r.html, id)) && queryOf(attrOf(elOf(r.html, id), "href") || "/").edit === "1"))) v3.push(`${n}:eye`); // HR VIS-5c oracle ▸ editors only ◂
  if (EDITOR.has(n) && queryOf(attrOf(elOf(r.html, "hr-profile-edit"), "href") || "/").edit !== "1") v3.push(`${n}:edit link`); // HR VIS-5c oracle ▸ editors only ◂
  if (r.client.some((c) => c.name === "EmployeeProfileForm.tsx")) v5.push(`${n}:form in read view`);
 }
 for (const [n, w] of [["mgr", W.mgr], ["mgrU1", W.mgrU1]] as [string, Any][]) { const r = await prof(w, nf); if (queryOf(attrOf(elOf(r.html, "hr-profile-edit"), "href") || "/").edit !== "1") v3.push(`${n}:edit link`); } // HR VIS-5c oracle ▸ managers get the form today ⇒ they keep a way to it ◂
 chk("V1", !v1.length, "masked only", L(v1));
 chk("V3", !v3.length, "links to ?edit=1", L(v3));
 // V2 non-entitled (default + edit)
 const v2: string[] = [];
 for (const [n, w, e] of [["mgr", W.mgr, nf], ["mgrU1", W.mgrU1, nf], ["leaveRead", W.leaveRead, nf] /* HR VIS-5c oracle ▸ + leave-read staff ◂ */, ["payU1/brw", W.payU1, E.brw!]] as [string, Any, Emp][]) for (const sp of [{}, { edit: "1" }] as Record<string, string>[]) {
  const r = await prof(w, e, sp);
  if (r.err || r.html.length < 300) { v2.push(`${n}${sp.edit ? "+edit" : ""}:render ${r.err.slice(0, 40)}`); continue; }
  if (hits(r, e).length) v2.push(`${n}${sp.edit ? "+edit" : ""}:full`);
  if (mask(e).some((m) => r.html.includes(m)) || idsWith(r.html, "hr-profile-reveal-").length) v2.push(`${n}${sp.edit ? "+edit" : ""}:mask/eye`);
  if (!sp.edit && r.client.some((c) => c.name === "EmployeeProfileForm.tsx")) v5.push(`${n}:form in read view`);
 }
 chk("V2", !v2.length, "nothing", L(v2));
 // V4/V5 edit view
 const ed = await prof(W.owner, nf, { edit: "1" }), edForm = ed.client.find((c) => c.name === "EmployeeProfileForm.tsx");
 chk("V4", !ed.err && !!edForm && textOfAny(edForm.props).includes(nf.nid), "full in edit form", ed.err || `form=${!!edForm}`);
 if (!edForm) v5.push("edit: no form");
 if (!elOf(ed.html, "hr-profile-footer") || !elOf(ed.html, "hr-profile-unit")) v5.push("edit: footer/unit");
 chk("V5", !v5.length, "form only on edit", L(v5));
 // V6 tabs + connections
 const od = ownDefault ?? (await prof(W.owner, nf)), ptabs = idsWith(od.html, "hr-profile-tab-").map((id) => elOf(od.html, id));
 const v6 = { tabs: ptabs.length >= 4 && ptabs.every((t) => /^<a\b/.test(t) && "tab" in queryOf(attrOf(t, "href") || "/")) || `n=${ptabs.length}`, current: ptabs.filter((t) => /aria-current="(page|true)"/.test(t)).length === 1, connections: !!elOf(od.html, "hr-profile-connections") };
 chk("V6", all(v6), "all", fails(v6));
 // V7 lifecycle (bow)
 const bw = await prof(W.owner, E.bow!), bt = textOfHtml(bw.html);
 const v7 = { rendered: !bw.err || bw.err, banner: !!elOf(bw.html, "hr-life-banner"), checklist: !!elOf(bw.html, "hr-life-checklist"), progress: bt.includes("5/7") };
 chk("V7", all(v7), "all", fails(v7));
 // V8 dates
 const odT = textOfHtml(od.html), en = await prof(W.owner, nf, {}, "en"), enT = textOfHtml(en.html);
 // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov V8 ▸ enNoBE judged on the en text MINUS the fixtures' own data values (name · code · phone · nid/sso/acc full + masked · house) — the phone/acc digits are seeded from Date.now() (l.166-167) and a run whose phone held «2541» was red with no B.E. date on the page; any «2541»/«พ.ย.» produced by rendering (dates, labels, other text) is still caught ◂
 const enTD = Object.values(E).flatMap((e) => [e.name, e.code, e.phone, ...full(e), ...mask(e)]).filter(Boolean).sort((a, b) => b.length - a.length).reduce((t, v) => t.split(v).join(" "), enT);
 const v8 = { thBirth: odT.includes(M.date.formatThaiDateFull?.("1998-11-14") ?? "∅"), thStart: odT.includes(M.date.formatThaiDateFull?.("2023-03-20") ?? "∅"), noIso: !/1998-11-14|11\/14\/1998|type="date"/.test(od.html),
  enBirth: enT.includes(M.date.formatShortDate?.(new Date("1998-11-14T00:00:00Z"), "en") ?? "∅"), enNoBE: !/2541|พ\.ย\./.test(enTD) /* ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂ */ };
 chk("V8", all(v8), "all", fails(v8));
 // R9 side panel
 const sp = await list(W.owner, { emp: nf.id }), panel = elOf(sp.html, "hr-people-panel");
 const r9 = { panel: !!panel && panel.includes(nf.name), masked: mask(nf).every((m) => panel.includes(m)), noFull: !hits(sp, nf).length };
 chk("R9", all(r9), "all", fails(r9));
 // V9 en
 const enL = await list(W.owner, {}, "en"), thPeople = Object.values(((JSON.parse(rd("src/messages/th/common.json")).hr ?? {}).people ?? {}) as Record<string, unknown>).flatMap((v) => (typeof v === "string" ? [v] : Object.values(v as object).filter((x) => typeof x === "string"))) as string[];
 const enAll = enT + " " + textOfHtml(enL.html);
 // ORACLE-EDIT (HR VIS-5c · controller) R1: V9 judged only on text that comes FROM the hr.people block — the th bundle's hr.people leaves are replaced by sentinels ‹TH:key› and the en pages are rendered again; a sentinel in en HTML/props = a th hr.people string reached the en page · Thai DATA on the en page (unit names, departments, module tabs) no longer counts (it made the builder rename approved wording) · was: first 12 chars of every th value vs the en text ◂
 const sentinel = (o: Any, p: string): Any => (typeof o === "string" ? `‹TH:${p}›` : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sentinel(v, `${p}.${k}`)])) : o); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 overrideMessages("th", (m) => ({ ...m, hr: { ...m.hr, people: sentinel(m.hr?.people ?? {}, "hr.people") } })); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 const enS: Rendered[] = [await list(W.owner, {}, "en"), await list(W.owner, { emp: nf.id }, "en"), await list(W.owner, { add: "1" }, "en"), await prof(W.owner, nf, {}, "en"), await prof(W.owner, nf, { edit: "1" }, "en"), ...(await Promise.all(["docs", "schedule", "leave", "pay", "history"].map((t) => prof(W.owner, nf, { tab: t }, "en"))))]; // ORACLE-EDIT (HR VIS-5c · controller) ◂
 const thCtl = await list(W.owner, {}, "th"); // ORACLE-EDIT (HR VIS-5c · controller) R1 positive control: the th page under the sentinel bundle must show sentinels (the override reaches the renderer) ◂
 overrideMessages("th"); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 const thLeak = enS.flatMap((r) => [...(r.html + r.clientText).matchAll(/‹TH:([^›]+)›/g)].map((m) => m[1]!)); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 const v9 = { block: thPeople.length > 0, rendered: (enS.every((r) => !r.err) && !en.err && !enL.err) || `${en.err}${enL.err}${enS.map((r) => r.err).join("")}`.slice(0, 80), noMissing: !/‹MISSING:hr\.people/.test(en.html + enL.html + enS.map((r) => r.html).join("")), noThaiFromBlock: !thLeak.length || [...new Set(thLeak)].slice(0, 4).join(","), control: /‹TH:hr\.people\./.test(thCtl.html) || "sentinel not rendered on th" }; // ORACLE-EDIT (HR VIS-5c · controller) R1 ◂
 chk("V9", all(v9), "all", fails(v9));
 // ORACLE-EDIT (HR VIS-5c · controller) R1 ▸ W1 mockup wording (02-employees.png: «พนักงาน» · «2 สาขา · หัวหิน 9 คน · สวนผึ้ง 5 คน» · column «สาขา» · filter «สาขา:») ◂
 const thP = (JSON.parse(rd("src/messages/th/common.json")).hr ?? {}).people ?? {}, WANT: [string, unknown, string][] = [["title", thP.title, "พนักงาน"], ["branches", thP.branches, "{n} สาขา"], ["unitPeople", thP.unitPeople, "{name} {n} คน"], ["col.unit", thP.col?.unit, "สาขา"], ["branch", thP.branch, "สาขา"]]; // ORACLE-EDIT (HR VIS-5c · controller) ◂
 const oT = textOfHtml(o.html), w1: string[] = WANT.filter(([, got, want]) => got !== want).map(([k, got]) => `${k}=${JSON.stringify(got)}`); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 if (!/(^|\s)2 สาขา ·/.test(oT) || !new RegExp(`สาขาหนึ่ง ${tag} \\d+ คน`).test(oT)) w1.push("rendered count line"); // ORACLE-EDIT (HR VIS-5c · controller) ◂
 // ORACLE-EDIT (HR VIS-5c · controller r2) ▸ B4: the other renamed labels, mockup strings (key values where the key is ours · rendered text where a base component draws it) ◂
 for (const [k, got, want] of [["prof.conn.pin", thP.prof?.conn?.pin, "PIN POS"], ["prof.conn.pinChange", thP.prof?.conn?.pinChange, "เปลี่ยน PIN"], ["form.save", thP.form?.save, "บันทึก"]] as [string, unknown, string][]) if (got !== want) w1.push(`${k}=${JSON.stringify(got)}`);
 if (!/^แผนก(\s|$)/.test(textOfHtml(elOf(o.html, "hr-people-dept")))) w1.push(`dept filter «${textOfHtml(elOf(o.html, "hr-people-dept")).slice(0, 12)}»≠แผนก`);
 const dueT = textOfHtml(elOf(o.html, "hr-life-due"));
 if (!dueT.includes("Onboarding ค้าง") || !dueT.includes("Offboarding") || /รับพนักงานใหม่ค้าง|ออกจากงานค้าง/.test(dueT)) w1.push(`ต้องจัดการ tiles «${dueT.slice(0, 50)}»`);
 if (!bt.includes("ประเมิน") || bt.includes("ผ่านทดลองงาน")) w1.push("bow banner action ≠ ประเมิน");
 if (!textOfHtml(elOf(bw.html, "hr-life-checklist")).includes("Onboarding checklist")) w1.push("checklist heading ≠ Onboarding checklist");
 chk("W1", !w1.length, "mockup wording", L(w1)); // ORACLE-EDIT (HR VIS-5c · controller) ◂ · r2 ◂

 // ═════════════ HR VIS-5c oracle ▸ role matrix · payload-wide PII · action surface · absences · tab data (17 Nov) ◂ ═════════════
 const outcome = async (mod: Any, w: Any, path: string, params: Record<string, string>, sp: Record<string, string>): Promise<string> => {
  try { await inScope(`${w.cookie}; LOCALE=th`, path, async () => mod.default({ params: Promise.resolve(params), searchParams: Promise.resolve(sp) })); return "200"; }
  catch (e) { const d = String((e as Any)?.digest ?? (e as Any)?.message ?? ""); return /^NEXT_REDIRECT/.test(d) ? `redirect:${d.split(";")[2] ?? ""}` : /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/.test(d) ? "404" : `err:${errText(e).slice(0, 40)}`; }
 };
 const regViewers: [string, Any][] = [["O", W.owner], ["payAll", W.payAll], ["payU1", W.payU1], ["M", W.mgr], ["MU1", W.mgrU1], ["LR", W.leaveRead]];
 const g1: string[] = [];
 for (const sp of [{}, { emp: nf.id }, { add: "1" }] as Record<string, string>[]) {
  for (const [n, w] of regViewers) { const r = await list(w, sp); if (r.err || r.html.length < 300) g1.push(`reg${sp.emp ? "?emp" : sp.add ? "?add" : ""}:${n} ${r.err.slice(0, 40) || "empty"}`); }
  for (const [n, w] of [["S", W.staff], ["K", W.kiosk], ["N", W.member]] as [string, Any][]) { const o2 = await outcome(M.list, w, `/app/sys/${X.HRS}/hr/employees`, { id: X.HRS }, sp); if (o2 !== "404") g1.push(`reg${sp.emp ? "?emp" : sp.add ? "?add" : ""}:${n}=${o2}`); }
 }
 for (const sp of [{}, { edit: "1" }] as Record<string, string>[]) {
  for (const [n, w] of regViewers) { const r = await prof(w, nf, sp); if (r.err || r.html.length < 300) g1.push(`prof${sp.edit ? "+edit" : ""}:${n} ${r.err.slice(0, 40) || "empty"}`); }
  const pp = (e: Emp) => `/app/sys/${X.HRS}/hr/employees/${e.id}`, pa = (e: Emp) => ({ id: X.HRS, employeeId: e.id });
  for (const [n, w, e, want] of [["S/own", W.staff, nf, "redirect:/app/me/hr/profile"], ["S/other", W.staff, E.f01!, "404"], ["K", W.kiosk, nf, "404"], ["N", W.member, nf, "404"]] as [string, Any, Emp, string][]) { const o2 = await outcome(M.prof, w, pp(e), pa(e), sp); if (o2 !== want) g1.push(`prof${sp.edit ? "+edit" : ""}:${n}=${o2}≠${want}`); }
 }
 chk("G1", !g1.length, "matrix = PRIV-3", L(g1));
 // G2 register payload
 const g2: string[] = [], anyFull = (r: Rendered) => emps.flatMap((e) => full(e).map((x) => [e.k, x] as const)).filter(([, x]) => r.html.includes(x) || r.clientText.includes(x)).map(([k]) => k);
 const sensFor = new Set(["O", "payAll", "payU1"]); // canSeeSensitive for namfon (U1) today
 const regRuns: [string, Any, Record<string, string>, Emp | null][] = [...regViewers.flatMap(([n, w]) => [[n, w, {}, null], [n, w, { emp: nf.id }, nf], [n, w, { add: "1" }, null]] as [string, Any, Record<string, string>, Emp | null][]), ["payU1/brw", W.payU1, { emp: E.brw!.id }, E.brw!], ["O/brw", W.owner, { emp: E.brw!.id }, null]];
 const regActs: Record<string, string[]> = {};
 for (const [n, w, sp, e] of regRuns) {
  const r = await list(w, sp), st = `${n}${sp.emp ? "?emp" : sp.add ? "?add" : ""}`;
  if (r.err) { g2.push(`${st}:render`); continue; }
  regActs[st] = r.actions ?? [];
  const f = anyFull(r);
  if (f.length) g2.push(`${st}:full(${[...new Set(f)].slice(0, 3).join(",")})`);
  if (e && !(sensFor.has(n) && e === nf) && (mask(e).some((m) => r.html.includes(m) || r.clientText.includes(m)) || idsWith(r.html, "hr-profile-reveal-").length)) g2.push(`${st}:mask/eye`);
 }
 chk("G2", !g2.length, "no PII leak", L(g2));
 // A1 action surface (today = base 8df167086, measured 17 Nov)
 const TODAY_REG = ["createEmployeeAction", "removeEmployeeAction", "restoreEmployeeAction", "setWorkScheduleAction", "updateEmployeeAction"], TODAY_PROF = ["addEmployeeDocAction", "removeEmployeeDocAction", "saveEmployeeProfileAction", "saveRegisterFieldsAction", "onUnlinkLine", "adminUnlinkLineAction", "setWorkScheduleAction" /* ตารางงาน tab = HrScheduleEditor (brief §5) */, "addReviewNoteAction", "confirmProbationAction", "offboardEmployeeAction", "saveLifecyclePolicyAction", "setTaskDoneAction", "startChecklistAction"]; // measured 17 Nov on 8df167086 (QC_VIS5C_MEASURE=1: O addEmployeeDoc·addReviewNote·offboardEmployee·saveRegisterFields·startChecklist) ∪ actions the same page/components bind in other data states (doc rows · LINE linked · lifecycle-ui exports) ∪ the schedule action the brief moves into the tab
 const a1: string[] = [];
 for (const [st, acts] of Object.entries(regActs)) { const extra = acts.filter((a) => !TODAY_REG.includes(a)); if (extra.length) a1.push(`reg ${st}:+${extra.join("+")}`); }
 for (const [n, w] of regViewers) for (const sp of [{}, { edit: "1" }] as Record<string, string>[]) { const r = await prof(w, nf, sp), extra = (r.actions ?? []).filter((a) => !TODAY_PROF.includes(a)); if (process.env.QC_VIS5C_MEASURE === "1") console.log(`  measure prof ${n}${sp.edit ? "+edit" : ""}: ${(r.actions ?? []).join(",")}`); if (extra.length) a1.push(`prof ${n}${sp.edit ? "+edit" : ""}:+${extra.join("+")}`); }
 if (process.env.QC_VIS5C_MEASURE === "1") for (const [st, acts] of Object.entries(regActs)) console.log(`  measure reg ${st}: ${acts.join(",")}`);
 const oAll = new Set([...(regActs.O ?? []), ...(regActs["O?add"] ?? [])]), oPin = o.client.some((c) => c.name === "PinField.tsx") || ad.client.some((c) => c.name === "PinField.tsx");
 const ownerMiss = ["createEmployeeAction", "updateEmployeeAction", "setWorkScheduleAction", "removeEmployeeAction"].filter((a) => !oAll.has(a));
 if (ownerMiss.length || !oPin) a1.push(`owner register lost ${ownerMiss.join("+")}${oPin ? "" : " PinField"}`);
 chk("A1", !a1.length, "⊆ today · owner keeps editors", L(a1));
 // A2 absences (owner list)
 const a2: string[] = [], enReg = textOfHtml(enL.html), thReg = textOfHtml(o.html);
 if (/นำเข้า|\bCSV\b/i.test(thReg + " " + enReg) || /data-testid="[^"]*import[^"]*"/i.test(o.html + enL.html)) a2.push("register: CSV import");
 if (/ยืมตัว|\bon loan\b/i.test(thReg + " " + enReg)) a2.push("register: borrow tag");
 const profStates: [string, Rendered][] = [["th", od], ["en", en]];
 for (const id of idsWith(od.html, "hr-profile-tab-")) { const q = queryOf(attrOf(elOf(od.html, id), "href") || "/"); if (!q.tab) continue; profStates.push([`th?tab=${q.tab}`, await prof(W.owner, nf, q)], [`en?tab=${q.tab}`, await prof(W.owner, nf, q, "en")]); }
 for (const [st, r] of profStates) if (/ตั้งเป็นช่าง|ค่าคอม|commission/i.test(textOfHtml(r.html))) a2.push(`profile ${st}: booking/CRM`);
 for (const [st, r] of profStates) if (/หมดอายุ|expir(y|es|ed|ation)|valid until/i.test(textOfHtml(r.html))) a2.push(`profile ${st}: document expiry`); // HR VIS-5c oracle ▸ ruling 17 Nov (4): document expiry dates ABSENT (no backend) ◂
 const audit = srcFiles("src").filter((f2) => /\.(ts|tsx)$/.test(f2) && /sensitive_view/.test(rd(f2)));
 if (audit.length) a2.push(`sensitive_view in ${audit.slice(0, 2).join(",")}`);
 chk("A2", !a2.length, "absent", L(a2));
 // R10 leave today (p1 approved SICK today · f01 not)
 const rowTxt = (r: Rendered, k: string) => textOfHtml(elOf(r.html, idsWith(r.html, "hr-people-row-").find((x) => keyOfRow(x.slice(14)) === k) ?? "∅"));
 const onLeave = await M.svc?.employeesOnLeave?.({ tenantId: X.T, systemId: X.HRS }, [E.p1!.id, E.f01!.id], dbDate(D0)) /* Bangkok today as a UTC-midnight Date — rules.isAvailable compares UTC dates, so `new Date()` is the wrong day 00:00–07:00 Bangkok */.catch(() => null) as Set<string> | null; // premise: the service the builder must call
 const r10 = { premise: (!!onLeave && onLeave.has(E.p1!.id) && !onLeave.has(E.f01!.id)) || `employeesOnLeave=${onLeave ? [...onLeave].length : "err"} svc=${M.svc?.__err ?? typeof M.svc?.employeesOnLeave}`, p1th: /ลา\s*วันนี้/.test(rowTxt(o, "p1")) && !/ลาป่วย/.test(rowTxt(o, "p1")) /* HR VIS-5c oracle ▸ ruling (5) ◂ */, f01th: !!rowTxt(o, "f01") && !/วันนี้/.test(rowTxt(o, "f01")), p1en: /leave/i.test(rowTxt(enL, "p1")), f01en: !!rowTxt(enL, "f01") && !/leave/i.test(rowTxt(enL, "f01")) };
 chk("R10", all(r10), "badge iff on leave", fails(r10));
 // V10 tab data
 const LV = await imp("@/lib/modules/hr/leave"), vOf = (role: string, ua: string[], perm: Record<string, boolean>, uid: string) => ({ role, unitAccess: ua, permissions: perm, userId: uid });
 const balO = await LV.leaveBalances?.({ tenantId: X.T, systemId: X.HRS }, vOf("OWNER", [], {}, W.owner.id), { employeeId: nf.id, at: D0 }) /* current leave year (today, Bangkok) — the tab shows this year */.catch((e: unknown) => ({ ok: false, reason: errText(e) }));
 const balP = await LV.leaveBalances?.({ tenantId: X.T, systemId: X.HRS }, vOf("STAFF", [X.U1], { "hr.payroll.read": true }, W.payU1.id), { employeeId: nf.id, at: D0 }).catch(() => ({ ok: false }));
 const item = balO?.ok ? (balO.items as Any[]).find((i) => i.name === X.policy) : null;
 const lvO = await prof(W.owner, nf, { tab: "leave" }), lvP = await prof(W.payU1, nf, { tab: "leave" }), lvOT = textOfHtml(lvO.html);
 const sc0 = await prof(W.owner, nf, { tab: "schedule" });
 const v10 = { premise: (!!item && balP?.ok === false) || `owner=${JSON.stringify(balO ?? LV.__err ?? null).slice(0, 120)} payU1 ok=${balP?.ok}`, ownerLeave: !!item && lvOT.includes(X.policy) && [item.balance, String(Number(item.balance))].some((b: string) => lvOT.includes(b)), payU1None: !lvP.err && !textOfHtml(lvP.html).includes(X.policy), schedule: !sc0.err && (sc0.actions ?? []).includes("setWorkScheduleAction") && /name="start-1"/.test(sc0.html) };
 chk("V10", all(v10), "all", fails(v10));
 // V11 no pay on the profile
 const v11: string[] = [], payOf = (e: Emp) => { const i = emps.indexOf(e), v = SAL + i; return [String(v), (v / 100).toFixed(2), (v / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }), (v / 100).toLocaleString("en-US")]; };
 const tabQs = [{}, ...idsWith(od.html, "hr-profile-tab-").map((id) => queryOf(attrOf(elOf(od.html, id), "href") || "/")).filter((q) => q.tab)] as Record<string, string>[];
 for (const [n, w] of regViewers) for (const q of tabQs) { const r = await prof(w, nf, q); if (r.err) { v11.push(`${n}?tab=${q.tab ?? "-"}:render`); continue; } if (payOf(nf).some((x) => r.html.includes(x) || r.clientText.includes(x))) v11.push(`${n}?tab=${q.tab ?? "-"}:pay`); }
 chk("V11", !v11.length, "no pay", `${L(v11)} states=${tabQs.length}`);
 // A3 ▸ HR VIS-5c oracle · ruling 17 Nov (1)(2): controls whose action refuses are not shown ◂
 const EDIT_ACTS = ["createEmployeeAction", "updateEmployeeAction", "setWorkScheduleAction", "removeEmployeeAction", "restoreEmployeeAction", "saveEmployeeProfileAction", "addEmployeeDocAction", "removeEmployeeDocAction"], EDIT_CLIENT = ["PinField.tsx", "EmployeeProfileForm.tsx"], EDIT_IDS = ["hr-people-add", "hr-people-add-name", "hr-people-more-", "hr-profile-edit", "hr-profile-reveal-"];
 const a3: string[] = [], dead = (st: string, r: Rendered) => {
  if (r.err) { a3.push(`${st}:render`); return; }
  const acts = (r.actions ?? []).filter((a) => EDIT_ACTS.includes(a)), cl = r.client.map((c) => c.name).filter((c) => EDIT_CLIENT.includes(c)), ids = EDIT_IDS.filter((id) => idsWith(r.html, id).length);
  if (acts.length || cl.length || ids.length) a3.push(`${st}:${[...new Set([...acts, ...cl, ...ids])].slice(0, 4).join("+")}`);
 };
 for (const [n, w] of [["payAll", W.payAll], ["payU1", W.payU1], ["LR", W.leaveRead]] as [string, Any][]) {
  for (const sp of [{}, { add: "1" }, { emp: nf.id }] as Record<string, string>[]) dead(`reg ${n}${sp.add ? "?add" : sp.emp ? "?emp" : ""}`, await list(w, sp));
  const d0 = await prof(w, nf), e1 = await prof(w, nf, { edit: "1" });
  dead(`prof ${n}`, d0); dead(`prof ${n}?edit`, e1);
  for (const q of tabQs.filter((x) => x.tab)) dead(`prof ${n}?tab=${q.tab}`, await prof(w, nf, q));
  dead(`prof ${n}?tab=schedule`, await prof(w, nf, { tab: "schedule" }));
  const idSet = (r: Rendered) => [...new Set(idsWith(r.html, ""))].sort().join();
  if (!e1.err && idSet(e1) !== idSet(d0)) a3.push(`prof ${n}?edit:ids≠default`);
 }
 const ctl = Object.entries(regActs).filter(([st]) => ["O", "M", "MU1"].includes(st)).filter(([, acts]) => !["createEmployeeAction", "updateEmployeeAction", "setWorkScheduleAction", "removeEmployeeAction"].every((a) => acts.includes(a))).map(([st]) => `${st}:lost editors`);
 chk("A3", !a3.length && !ctl.length, "editors only for hr.employee.create", L([...ctl, ...a3]));
 // ═════════════ ORACLE-EDIT (HR VIS-5c · controller r2) ▸ D1–D5 (visual review r1 → controller rulings 17 Nov) ◂ ═════════════
 const dm = (ymd: string) => dayMonRe(ymd, (M.date.THAI_MONTH_SHORT ?? []) as string[]);
 const JV = await imp("@/lib/modules/hr/judge"), bowStart = addDay(D0, -76), months: string[] = [];
 for (let m = bowStart.slice(0, 7); m <= D0.slice(0, 7); m = addDay(`${m}-28`, 7).slice(0, 7)) months.push(m);
 const statsOf = async (role: string, ua: string[], perm: Record<string, boolean>, uid: string) => { let late = 0, abs = 0, ot = 0; for (const m of months) { const r = await JV.loadAttendanceMonth?.({ tenantId: X.T, systemId: X.HRS }, vOf(role, ua, perm, uid), { employeeId: E.bow!.id, month: m }).catch(() => null); if (!r) return null; late += r.summary.lateCount; abs += r.summary.absentDays; ot += r.summary.otMin; } return { late, abs, ot: String(+(ot / 60).toFixed(2)) }; };
 const stO = await statsOf("OWNER", [], {}, W.owner.id), statsRe = (st: { late: number; abs: number; ot: string }) => new RegExp(`เริ่ม\\s*${M.date.formatThaiDateFull?.(bowStart).replace(/\./g, "\\.")}[\\s\\S]*90\\s*วัน[\\s\\S]*สาย\\s*${st.late}[\\s\\S]*ขาด\\s*${st.abs}[\\s\\S]*OT\\s*${st.ot}\\s*ชม`);
 // D1 panel (owner ?emp=bow)
 const pb = await list(W.owner, { emp: E.bow!.id }), pnl = elOf(pb.html, "hr-people-panel"), pnT = textOfHtml(pnl);
 const d1 = { premise: !!stO || "loadAttendanceMonth(owner)=null", panel: !!pnl, editOnHeading: headingWith(pnl, "ข้อมูลส่วนตัว", "hr-profile-edit"), notInHeader: !beforeTabs(pnl, "hr-profile-edit"), strip: new RegExp(`ครบ\\s*${dm(addDay(D0, 14))}[^()]*\\(อีก\\s*14\\s*วัน\\)`).test(pnT) || `«${pnT.slice(0, 60)}»`, stats: (!!stO && statsRe(stO).test(textOfHtml(elOf(pnl, "hr-people-prob-stats")))) || `«${textOfHtml(elOf(pnl, "hr-people-prob-stats")).slice(0, 70)}»`, footerLink: queryOf(attrOf(elOf(pnl, "hr-people-panel-open"), "href") || "/?x=1").x !== "1" };
 chk("D1", all(d1), "all", fails(d1));
 // D2 profile banner + stats + แก้ไข
 const d2: string[] = [], tabAt = bw.html.search(/data-testid="hr-profile-tab-/), banAt = bw.html.indexOf('data-testid="hr-life-banner"'), stAt = bw.html.indexOf('data-testid="hr-people-prob-stats"');
 if (tabAt < 0 || banAt < tabAt) d2.push(`banner@${banAt} not below tabs@${tabAt}`);
 if (stAt < tabAt || !stO || !statsRe(stO).test(textOfHtml(elOf(bw.html, "hr-people-prob-stats")))) d2.push(`stats «${textOfHtml(elOf(bw.html, "hr-people-prob-stats")).slice(0, 60)}»`);
 for (const [n, w] of [["O", W.owner], ["M", W.mgr]] as [string, Any][]) { const r = n === "O" ? od : await prof(w, nf); if (!headingWith(r.html, "ข้อมูลส่วนตัว", "hr-profile-edit") || beforeTabs(r.html, "hr-profile-edit")) d2.push(`${n}: แก้ไข not on the ข้อมูลส่วนตัว heading`); }
 for (const [n, w, ua, perm] of [["payAll", W.payAll, ["*"], { "hr.payroll.read": true }], ["payU1", W.payU1, [X.U1], { "hr.payroll.read": true }]] as [string, Any, string[], Record<string, boolean>][]) { if (await statsOf("STAFF", ua, perm, w.id)) continue; const r = await prof(w, E.bow!); if (/สาย\s*\d|ขาด\s*\d|OT\s*[\d.]+\s*ชม/.test(textOfHtml(r.html))) d2.push(`${n}: late/absent/OT shown though loadAttendanceMonth refuses`); }
 chk("D2", !d2.length, "all", L(d2));
 // D3 contract chip (f02 contract ends D0+20)
 const st = (r: Rendered, k: string) => rowTxt(r, k);
 const d3 = { th: new RegExp(`สัญญาถึง\\s*${dm(addDay(D0, 20))}`).test(st(o, "f02")) || `«${st(o, "f02").slice(-40)}»`, en: /contract until/i.test(st(enL, "f02")), noneTh: !!st(o, "f01") && !/สัญญาถึง/.test(st(o, "f01")), noneEn: !/contract until/i.test(st(enL, "f01")) };
 chk("D3", all(d3), "all", fails(d3));
 // D4 header · filters · type line · footer
 const pos = (id: string) => o.html.indexOf(`data-testid="${id}"`), ord = ["hr-people-search", "hr-people-branch", "hr-people-dept", "hr-people-ended"].map(pos), goEl = elOf(o.html, "hr-people-search-go");
 const sumO = textOfHtml(elOf(o.html, "hr-people-summary")), en1 = await list(W.owner, { ended: "1" }), sumE = textOfHtml(elOf(en1.html, "hr-people-summary"));
 const n1 = emps.filter((e) => e.cls !== "ended" && e.unit === X.U1).length, n2 = emps.filter((e) => e.cls !== "ended" && e.unit === X.U2).length, nEnd = emps.filter((e) => e.cls === "ended").length;
 const mgrRegs = [await list(W.mgr), mg.first, await list(W.leaveRead)];
 const d4 = { tail: oT.includes("ทะเบียนลูกจ้างตามกฎหมายแรงงานออกจากหน้านี้"), order: (ord.every((x) => x >= 0) && ord.every((x, i) => i === 0 || x > ord[i - 1]!)) || ord.join("<"), noSearchButton: !goEl || /\bsr-only\b/.test(attrOf(goEl, "class")), typeLine: st(o, "namfon").includes("รายเดือน"), noPayTypeNonPayroll: mgrRegs.every((r) => !r.err && !(r.html + r.clientText).includes("รายเดือน")), summary: (new RegExp(`สาขาหนึ่ง ${tag}\\s*${n1}\\b`).test(sumO) && new RegExp(`สาขาสอง ${tag}\\s*${n2}\\b`).test(sumO)) || `«${sumO.slice(0, 80)}»`, summaryEnded: new RegExp(`สิ้นสุด\\s*${nEnd}\\b`).test(sumE) || `«${sumE.slice(0, 80)}»` };
 chk("D4", all(d4), "all", fails(d4));
 // D5 the edit form alone (owner ?edit=1 props): en without Thai labels · th control
 const FM = await imp("@/lib/modules/hr/EmployeeProfileForm"), Form = FM.default ?? FM.EmployeeProfileForm, fp = edForm?.props;
 const rf = async (lc: "th" | "en") => (Form && fp ? await renderTree(h(Form, fp), lc) : null), fEn = await rf("en"), fTh = await rf("th");
 const dataTxt = textOfAny(fp ?? {}), thaiTok = (t: string) => thaiTokens(t, dataTxt);
 const enTok = fEn ? thaiTok(textOfHtml(fEn.html)) : ["∅form"];
 const d5 = { rendered: (!!fEn && !fEn.err && textOfHtml(fEn.html).length > 40) || `${fEn?.err ?? "no form/props"}`.slice(0, 60), noThai: !enTok.length || `${enTok.length}: ${enTok.slice(0, 10).join(" ")}`, thControl: !!fTh && thaiTok(textOfHtml(fTh.html)).length > 0 };
 chk("D5", all(d5), "all", fails(d5)); // ◂ HR VIS-5c r2
} catch (e) {
 crashed = errText(e);
 console.log(`🔴 harness error: ${crashed} ${(e as Error)?.stack?.split("\n").slice(1, 4).join(" | ")}`);
} finally {
 try { await sweepTenants(P, fx.tenants); } catch (e) { console.log(`sweep: ${errText(e)}`); }
 await cleanupFx(P, fx, SLUG);
 const r1 = await sweepResidue(P, fx.tenants), r2 = await residueOf(P, fx, SLUG, PFX), left = await P.tenant.count({ where: { slug: { startsWith: PFX } } }), net = NET.attempts.filter((a) => !/fetch:\??$/.test(a));
 chk("Z1", !r1.length && !r2.length && left === 0 && !net.length, "", `sweep=${r1.join(",") || "none"} fx=${r2.join(",") || "none"} tenants=${left} outbound=${net.join(",") || 0}`);
 await P.$disconnect?.();
}
process.exit(R.finish({ forced: FORCE, crashed, missing: [] }));
