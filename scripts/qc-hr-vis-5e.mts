// QC HR VIS-5e cross-page clean-up (language · dates/periods · layout · behaviour) · brief hr-brief-VIS-5e.md (+ owner answers 20 Nov · controller rulings C1–C7) · notes hr-VIS-5e-oracle.md · ⚠️ ORACLE-EDIT only · QC_FORCE=1 · --list
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-vis-5e.mts
// HR VIS-5e oracle (lane C0 · 19 Nov) ▸ BASE = merge-base(HEAD, local session/hr) · C0 = D11 component (src/lib/modules/hr/date-fields.tsx + date-fields-rules.ts) · lanes A/B/C/D + controller append their sections below (one file — COMMON §G) ◂
// Method: statics on files + diff vs BASE · pure vectors on the rules file · the client component rendered with renderToStaticMarkup inside NextIntlClientProvider (real message files) —
//   no DB in C0 (lanes that add DB sections: qc4Env + cleanup in finally + extend C0-Z1). Tapping/picker behaviour = walker NATIVE-PICKER (controller).
import { D_DEFS, dRun } from "./qc-hr-vis-5e-d-lib.mjs"; // HR VIS-5e · D ◂ FIRST import (sets AsyncLocalStorage before any next/* module loads)
import { retiredAt, retiredLine } from "./qc-hr-retired.mjs"; // ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ register of retired scope judges ◂
import { mmIsMainFile } from "./qc-hr-main-merge-set.mjs"; // ORACLE-EDIT (audit 1214 POST3) ▸ main-merge set (pinned origin/main releases) for the C0-S1 file freeze ◂
import { tv2Accepts } from "./qc-hr-tenant-v2-set.mjs"; // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ shared predicate "TENANT-V2 change set" ◂
import { F_DEFS, fRun } from "./qc-hr-vis-5e-fix-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
import { A_SET_DEFS } from "./qc-hr-vis-5e-aset-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂ settings-page checks of lane A
import { execFileSync } from "node:child_process";
import { type Any, type Def, ROOT, rd, errText, makeRegistry, stripComments, importsOf, flat, jsonOf, fileAt, srcFiles } from "./qc-hr-lib.mjs";
import { installNetGuard, NET } from "./qc-hr-h4.3-lib.mjs";
import { v5eBRun } from "./qc-hr-vis-5e-b-lib.mjs"; // HR VIS-5e · B oracle 20 Nov ▸ lane-B helpers ◂
import { H, BASE, TH, EN, INV, installIntl, renderTree, h, textOfHtml, unent, ticketBase } from "./qc-hr-vis-5-lib.mjs";
import { vis5eOk, vis5eKeyOk, vis5eJudge, pinnedBase, VIS5E_TICKET_BASE, VIS5E_ORACLE_EDITS, laneOf, type Judge } from "./qc-hr-vis-5e-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ▸ VIS5E_ALLOW + ticket-base pin (X-N* · X-B1 · C0-S1/S2/S5 post-merge) ◂
import { laneCSection } from "./qc-hr-vis-5e-c-lib.mjs"; // HR VIS-5e · C ▸ lane-C section body ◂
import { vis5eEnPluralOk, vis5eEnPluralControls } from "./qc-hr-vis-5e-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2 (C0-S5 · X-N11) ◂

const SUITE = "qc-hr-vis-5e", ARGV = process.argv.slice(2), FORCE = process.env.QC_FORCE === "1" || ARGV.includes("--force-run");
const MK = "HR VIS-5e";
const F = { comp: `${H}date-fields.tsx`, rules: `${H}date-fields-rules.ts`, plabel: `${H}period-label.ts`, uidate: "src/lib/ui/date.ts" };
const C0_FILES = [F.comp, F.rules, TH, EN, INV]; // + this oracle (+ optional scripts/qc-hr-vis-5e-lib.mts) + ledger/**
const ORACLES = ["scripts/qc-hr-vis-5e.mts", "scripts/qc-hr-vis-5e-lib.mts"];
const COMP_EXPORTS = ["HrDateField", "HrTimeField", "HrMonthField", "HrDateTimeField", "HrYearField"]; // HrDateTimeField = correction-ui.tsx:100 datetime-local
const RULE_EXPORTS = ["dateFieldLang", "isDateFieldValue", "formatDateFieldValue", "toBuddhistYear", "toCommonYear", "yearFieldText", "yearFieldValue"];
const DF_KEYS = ["empty", "era"]; // required leaves of hr.datefield (builder may add more · th = en key set)

const D = (id: string, g: string, sb: string, t: string): Def => [id, g, ({ C: "CRITICAL", M: "MAJOR", m: "MINOR" } as const)[sb[0] as "C"], sb[1] === "R" ? "RED" : "GREEN", t];
const CHECKS: Def[] = [
 // ═════════════ lane C0 — D11 component (date / time / month / tax-year field) ═════════════
 D("C0-S1", "§8 C0 · §7.2", "MG", "[static] [control] diff vs BASE: only C0 files (date-fields.tsx · date-fields-rules.ts · messages th/en hr.datefield block · inventory rows wo VIS-5e · VIS-5e oracle files · ledger) · src/lib/ui/date.ts + period-label.ts unchanged (no formatThaiDate edit) · no action/page/service file touched"),
 D("C0-S2", "§8 C0", "MR", "[static] date-fields.tsx + date-fields-rules.ts are new (absent at BASE) and carry \"HR VIS-5e\" in lines 1–3"),
 D("C0-S3", "D11 · contract", "MR", "[static] rules file pure: not \"use client\" · type-only imports · no Date / Intl / toLocale* / fetch / await / prisma / JSON import · no Thai literal · exports dateFieldLang isDateFieldValue formatDateFieldValue toBuddhistYear toCommonYear yearFieldText yearFieldValue"),
 D("C0-S4", "D11 · L10 · B7", "MR", "[static] component file: \"use client\" first · exports HrDateField HrTimeField HrMonthField HrDateTimeField HrYearField · imports ./date-fields-rules · no toLocale*String(\"th-TH\" · no toLocale* / new Date( · no Thai literal · native type only date|time|month|datetime-local (+ text/hidden for the year) · 44 px class (min-h-11 | min-h-[44px] | h-11)"),
 D("C0-S5", "§7.7 · F16.4", "MR", "[static] messages: hr.datefield in th and en · same key set · every value a non-empty string · en values no Thai · keys ⊇ empty, era · no other message key changed vs BASE"),
 D("C0-S6", "§7.7 · O18", "MR", "[static] test ids: every literal data-testid in the two files has an inventory row (wo VIS-5e) · component hard-codes no id for the native input (testId prop) · every BASE inventory row still present (rows changed/added only with wo VIS-5e)"),
 D("C0-P1", "OQ2 · OQ3(1)", "CR", "[pure] formatDateFieldValue(\"date\"): th Buddhist-era «14 พ.ย. 2569» · en Gregorian «14 Nov 2026» · all 12 month names · day without leading zero · year boundary 31 Dec / 1 Jan · leap day 2024-02-29 / 2000-02-29 · dateFieldLang(en-US)=en, (th|null|xx)=th"),
 D("C0-P2", "OQ2", "MR", "[pure] formatDateFieldValue(\"time\"): 24-hour «09:00» «00:00» «23:59» both languages · HH:mm:ss shown as HH:mm · never AM/PM · (\"datetime-local\") «14 พ.ย. 2569 17:00» / «14 Nov 2026 17:00»"),
 D("C0-P3", "OQ2 · D5", "MR", "[pure] formatDateFieldValue(\"month\"): th «พ.ย. 2569» · en «Nov 2026» · Dec→Jan boundary"),
 D("C0-P4", "D11", "MR", "[pure] empty / invalid / non-string → \"\" and isDateFieldValue false: 2026-02-29 · 2100-02-29 · 2026-13-01 · 2026-04-31 · 2026-1-5 · 24:00 · 09:60 · 9:00 · 2026-00 · 2026-1 · null · number · Date · valid ones true"),
 D("C0-P5", "OQ2 (tax year B.E.)", "CR", "[pure] toBuddhistYear/toCommonYear ±543 · yearFieldText(\"2025\", th)=2568 · (en)=2025 · yearFieldValue(\"2568\", th)=2025 · (\"2025\", en)=2025 · round-trip 1900..2100 both languages · junk (\"\", 25680, abc, 12, null) → \"\""),
 D("C0-P6", "VIS-5a F9", "MR", "[pure] consistency: formatDateFieldValue = period-label dayLabel / periodLabel for 60 valid days and 24 months in th and en (one date style across HR)"),
 D("C0-R1", "D11 · §7.2", "CR", "[render] HrDateField name+defaultValue (th · en): visible text «14 พ.ย. 2569» / «14 Nov 2026» · ONE native <input type=date> with the same name, value=ISO unchanged, data-testid=testId, aria-label, min/max/required pass-through · no other input carries the name"),
 D("C0-R2", "D11", "MR", "[render] HrTimeField: «09:00» (th · en) · native type=time name/value unchanged · no AM/PM in visible text · HrDateTimeField «14 พ.ย. 2569 17:00» / «14 Nov 2026 17:00» native type=datetime-local name/value unchanged"),
 D("C0-R3", "D11", "MR", "[render] HrMonthField: «พ.ย. 2569» / «Nov 2026» · native type=month name/value unchanged"),
 D("C0-R4", "D11", "MR", "[render] empty value → visible text = hr.datefield.empty (th · en) · invalid 2026-02-30 → same placeholder · ISO never in visible text"),
 D("C0-R5", "B7 · D11 tap", "MR", "[render] wrapper [data-hr-datefield=<kind>] has a 44 px class · native input covers it (absolute inset-0 · opacity-0) so a tap anywhere opens the device picker · visible text in [data-hr-datefield-text]"),
 D("C0-R6", "OQ2 tax year", "CR", "[render] HrYearField name=ty defaultValue=2025: th visible text input value 2568 + hr.datefield.era · en 2025 · hidden input name=ty value=2025 (C.E. — the action is unchanged) · visible input has no name · testId on the visible input"),
 D("C0-R7", "D11 (self-ui)", "MR", "[render] controlled mode value+onChange without name: value attr = value · text «1 ม.ค. 2569» · no name attribute"),
 D("C0-R8", "§9 EN-THAI", "MR", "[render] every en render (5 fields × filled/empty) has no Thai character · [control-in-check] th renders do"),
 D("C0-Z1", "-", "CG", "residue: no new/changed file under src/ prisma/ scripts/ during the run · no outbound request · C0 opens no DB connection"),
 // ═════════════ lane A — TODO (append here) ═════════════
 // HR VIS-5e · A ▸ lane A (page frame · language · hub) · oracle writer lane A 20 Nov · files = brief §8 row A minus hr/payroll/page.tsx (lane B) · notes hr-VIS-5e-A-oracle.md ◂
 D("A-S1", "§7.2 · C3 · lane rules", "MG", "[static] [control] lane-A diff: every hunk of a lane-A file adds a line \"HR VIS-5e · A … ◂\" · sys/[id]/page.tsx hunks only in the HR branch · module-tabs hunks only in the wrap branch · no \"HR VIS-5e · A\" claim in any other file (hr/payroll/page.tsx = lane B · settings pages = VIS-5d)"),
 D("A-S2", "L1 L2 L4 L5 L9 · §9", "MR", "[static] no Thai literal in code of lane-A files (ui.tsx · hr pages exc. payroll/settings · hub-ui · overview-ui · InboxBatch · BulkLeaveApprovals · PinField · lifecycle-ui · labor-ui · law-ui · module-tabs) · named exception: hrTabs body (frozen — C6) · \"฿\" is not language"),
 D("A-S3", "§7.4 · F16.4 · L1", "MR", "[static] messages: hr.nav block exists (L1) · every NEW key under hr.nav/hub/inbox/legacy/life/labor has th + en · non-empty · en without Thai · th value = old literal (Thai segments found in the lane-A sources / th messages at BASE, or owner wording OQ7/Y6/Y8/Y9)"),
 D("A-S4", "L10 · D12 · OQ3(1)", "MR", "[static] no Thai-only date output in lane-A files: formatThaiDate* / formatDateTh calls · toLocaleDateString(\"th-TH\" · toLocaleString(\"th-TH\", {day|month|year|weekday}) (incl. InboxBatch monthLabel · profile LINE chip · lifecycle · law-ui) · named exception: HrOtSection body (priv-3 S3 pin)"),
 D("A-S5", "D11 (ui.tsx)", "MR", "[static] no native type=date|time|month|datetime-local in lane-A files · ui.tsx imports ./date-fields · leave form HrDateField name=fromDate / toDate · schedule HrTimeField name start-${wd} / end-${wd} with testId hr-sched-start-/end-${wd} (names + ids unchanged)"),
 D("A-S6", "Y1", "MR", "[static] every <ModuleTabs …/> in lane-A HR pages and ui.tsx passes wrap"),
 D("A-S7", "L1 · C6", "CR", "[pure] hrTabs body = BASE (7 suites compare its Thai labels) · hrTabsFor(owner) th labels = hrTabs labels (same hrefs · order) · en labels: no Thai · each = an hr.nav en value · distinct · [control] th ≠ en"),
 D("A-S8", "L2 · L3 · R4 · R8", "MR", "[static] sys/[id]/page.tsx HR branch: desc + «จัดการการเชื่อมระบบ →» come from hr.nav (th values = the old literals «ระบบ<label of HR>» / «จัดการการเชื่อมระบบ →» · en added) · both old lines replaced only by the narrow aSysLineOk change (old literal kept for other modules) · kiosk/leave page desc covered by A-S2"),
 D("A-Y10", "Y10 (ruling 21 Nov)", "MR", "[static proxy · walker LIMITED-NOTE decides] labour card: the scope note is printed once — LaborCardView no longer prints the month smallGroup line on month.partial alone · hr-labor-note kept · month lines not deleted (H4.2-FIX1 b)"), // HR VIS-5e · A ◂ mop-up 21 Nov (was info-only)
 D("A-S13", "law «As of» (ruling 21 Nov)", "MR", "[static] hr/settings/law/page.tsx: the As-of date is locale-aware (no formatThaiDate / th-TH date) · the asOf line is still there · lane A changed ONLY that line (+ import) — aLawPageOk · hr.law.asOf th/en values unchanged"), // HR VIS-5e · A ◂ mop-up 21 Nov
 D("A-S14", "VIS-5d r1 N5 (ruling 21 Nov)", "MR", "[static] LaborSettingsCard: the read-only branch (viewer cannot edit) shows a reason line — a translator key the BASE body did not use (wording: A-S3 old-text rule or an ORACLE-EDIT with the exact string)"), // HR VIS-5e · A ◂ mop-up 21 Nov
 D("A-S15", "inbox result name (ruling 21 Nov)", "MR", "[static proxy · builder's press decides] InboxBatch result line shows the employee name, never the request id: no `?? id` fallback · send() keeps the names of the sent requests (the viewer's own items) · no raw r.id in the result block"), // HR VIS-5e · A ◂ mop-up 21 Nov
 D("A-S9", "OQ6 (owner 20 Nov takeover) · O6", "MG", "[static+pure] [control] the leave page STAYS this round: hr/leave/page.tsx has no redirect to the request page and still renders HrLeaveSection + HrOtSection · the «ใบลา» tab of the frozen hrTabs → …/hr/leave and hrTabsFor(owner) th/en still lists it · HrHub leave card → …/hr/leave"), // HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover): replaces the redirect check (old OQ6)
 D("A-S10", "OQ7 · Y11", "MR", "[static] HrHub has the no-permission card: a NEW lane-A key whose th value contains «ติดต่อเจ้าของร้าน» is used in HrHub · HrHub gains a data-testid with an inventory row wo VIS-5e"),
 D("A-S11", "OQ10 · C3", "MR", "[static] /app/approvals: one marked lane-A code hunk (additions only · + at most one import-only hunk) · links to …/hr/requests · shows a count · no Thai literal"),
 D("A-S12", "§9 testid ↔ inventory", "MG", "[static] [control] test ids on added lines of lane-A files have inventory rows wo VIS-5e · every BASE inventory test id found in BASE lane-A sources is still in the sources"),
 D("A-R1", "L10 · Y6 · B1 (inbox)", "MR", "[render] InboxBatch (requests mode + hub selectable mode) with synthetic LEAVE ×2 + ADJUSTMENT: en html no Thai · [control] th shows «14 พ.ย.» · hub bar label = hr.inbox.batch.selectAll when nothing selected (Y6) · the non-batchable check box is absent or disabled WITH a reason (aria-describedby → text · or title) · disabled bar buttons have a reason"),
 D("A-R2", "L9 · 5c-N1", "MR", "[render] PinField (hasPin false · true): en no Thai · th = old literals «PIN ลงเวลาเอง (4-6 หลัก)» «เช่น 1234» «ตั้งไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน» «บันทึก PIN» · no ‹MISSING›"),
 D("A-R3", "L9 · B10 · B1", "MR", "[render] BulkLeaveApprovals: en no Thai · th = old literals «เลือกทั้งหมด (0/1)» «อนุมัติที่เลือก (0)» «ไม่อนุมัติที่เลือก (0)» · disabled buttons carry a reason (aria-describedby → text · or title)"),
 D("A-N1", "§7.8 · neg controls", "CG", "[pure] [control] synthetic inputs every lane-A rule must REFUSE (Thai literal · comment/฿/hrTabs not flagged · formatThaiDate / th-TH date · th-TH number allowed · native date · ModuleTabs without wrap · unmarked / lane-B hunk · sys hunk outside HR · approvals 0/2-code/removing/no-link · leave page WITH a redirect / without a section · leave tab moved or hidden · reworded th value · kept-literal + new-id rules of the takeover round) + accept cases"), // HR VIS-5e · A ◂ takeover 20 Nov
 // ═════════════ lane B — TODO (append here) ═════════════
 // HR VIS-5e · B oracle 20 Nov ▸ payroll · documents · reports (brief §8 lane B + owner answers 20 Nov + VIS-5d hand-overs) · helpers v5eB* in qc-hr-vis-5e-lib · notes hr-VIS-5e-B-oracle.md ◂
 D("B-S1", "§8 B · rulings", "MG", "[static] [control] lane-B files (+ hr/payroll/page.tsx, moved to B): every hunk adds \"HR VIS-5e · B … ◂\" · a hunk inside a VIS-5d settings card names its VIS-5d item · companion files unchanged (V5EB_FROZEN)"),
 D("B-L1", "L7 L11 · §9", "MR", "[static] no Thai literal (string/template/regex/JSX text · ฿ not Thai) in lane-B files except V5EB_TH_KEEP (deptName default value only — R-B2)"),
 D("B-L2", "L10 · OQ3(1)", "MR", "[static] lane-B files: no \"th-TH\" · formatThaiDate* · beDate( · account-v2 DateInput"),
 D("B-L3", "§7.4 · F16.4", "MR", "[static] every Thai literal removed vs BASE = a th value under hr.* char for char ({x}↔${x}) · lane-B blocks th = en keys · non-empty · en no Thai"),
 D("B-L4", "§7.7", "mG", "[static] every literal translator key used in lane-B files exists in th and en"),
 D("B-L5", "L11 · C5", "CR", "[static] PAY_SCOPE_EXCLUDED_TEXT on screen via a lane-B key whose th IS the constant (en no Thai, keeps {n}) in payroll-run-ui + payroll-ui · constant only in the reports.ts CSV note"),
 D("B-D1", "D1–D9 · L10", "MR", "[static] no raw periodKey/day/payDay/asOfDay/consentAt/runStatus as ICU value or JSX child · no bkkTime file times · no \"งวด ${periodKey}\" titles in lane-B files"),
 D("B-D3", "D11", "MR", "[static] no native date/time/month/datetime-local input or DateInput in lane-B files · each base field = Hr*Field, same name (+ test id; consentAt keeps required + max)"),
 D("B-D4", "OQ2 · D5", "CR", "[static] filings: ty = HrYearField hr-taxcert-year · fp = HrMonthField / HrYearField hr-filing-period · no visible ty/fp text input · hidden C.E. ty kept · no ค.ศ./ปปปป label key used · bulk year by locale"),
 D("B-V1", "Y14 · OQ5", "MR", "[pure] run2WorkedDays(days, id) → null (\"—\") with no rows / no day with workMin > 0 · used by table + drawer · no `days.get(…) ?? 0`"),
 D("B-V2", "B3", "MR", "[static] page pay → paid · reverse → reversed · r2Ok ⊇ both · hr.run2.paid «บันทึกว่าจ่ายแล้ว» · reversed «กลับรายการแล้ว» · RUN2_MSG/run2MsgCode never paid/reversed"),
 D("B-V3", "B4 · B5 · OQ9", "MR", "[pure] run2ReviewSplit {fix, warn} (V5EB_WARN = warn) + run2DraftTexts(t, split) {banner, step}: «ต้องแก้ N · เตือน M» · no zero part · none → «พร้อมอนุมัติ» · en no Thai · used by banner + stepper"),
 D("B-V4", "B6", "mR", "[static] hr-run2-flash = bordered box (border + rounded) · #hr-run2 section has scroll-mt-*"),
 D("B-W1", "Y1", "MR", "[static] payroll page passes `wrap` to ModuleTabs"),
 D("B-T44", "B7", "MR", "[static] lane-B buttons/SubmitButton/ConfirmDialog triggers/summary/button-like links have a 44 px class (VIS-5d cards + unresolvable classes skipped)"),
 D("B-M1", "OQ1", "MG", "[static] [control] money stays «฿x.00»: no compact/0-decimal format added · 2-decimal helper kept"),
 D("B-I1", "§7.7 · O18", "MG", "[static] new lane-B test ids have inventory rows wo VIS-5e · no inventoried BASE id gone"),
 D("B-O17", "O17 (owner 20 Nov · controller scope ruling)", "MR", "[render] payroll report (payroll-month · payroll-year) shows ALL THREE deduction-type cells — SSO (employee) · deductions · withholding tax — as NEGATIVE amounts like the pay-run page (payroll-run-ui.tsx:135-138 · :142): row + totals «-฿750.00» «-฿500.00» «-฿100.00» · «0.00» stays «฿0.00» · a hidden (blank) money cell stays blank · gross / net / SSO (employer) unchanged · [control] tax-month keeps «฿750.00» / «฿100.00» · [control] CSV of the same DTO still carries 750.00 · 500.00 · 100.00 unsigned (reports.ts / reports-rules.ts frozen — B-S1)"), // HR VIS-5e · B ◂ takeover 20 Nov (scope ruling 2)
 D("B-N1", "§9 controls", "CG", "[pure] [control] synthetic: scanners flag bad / pass good · normaliser · marker · reference-good helpers pass the judges, reference-bad fail"),
 // ═════════════ lane C — TODO (append here) ═════════════
 // HR VIS-5e · C ▸ lane C oracle (20 Nov) — attendance · correction · roster · ot · self/"me" · kiosk · employee form/profile (VIS5E_ALLOW.C files) · base = lane-C ticket pin e2831c861 (LCB) · helpers lane-C-prefixed in qc-hr-vis-5e-lib ◂
 D("C-S1", "§1 L8 L10 · §9", "MG", "[static] [control] no Thai in any string / template part / JSX text (TS AST — comments never count) of lane-C files · named exception: the baht sign ฿ (OQ1) · in-check control: synthetic source with a Thai literal + a Thai comment"), // HR VIS-5e · C ◂
 D("C-S2", "§7.4 (LANES)", "MG", "[static] every NEW key (vs LCB) under hr.{attendance,correction,roster,ot,self,kiosk,people,line} (R3): th value = a literal of a lane-C file at LCB (`${x}`/`{x}` ↔ `{x}`) or = an existing th value at LCB or verbatim in a mockup ledger/design-hr/*.body.html or ruled in VIS5E_C_NEW_TH («แผนก» R7) · existing keys of these blocks unchanged · controls: synthetic + mockup found/not found"), // HR VIS-5e · C ◂
 D("C-S3", "F16.4 · §9 EN-THAI", "MG", "[static] [control] blocks attendance correction roster ot self kiosk people line: th keys = en keys · non-empty strings · en values without Thai"), // HR VIS-5e · C ◂
 D("C-S4", "L10 · OQ3(1)", "MR", "[static] lane-C files: no \"th-TH\" locale literal (toLocale*/Intl) · every formatThaiDate* call sits on a line gated by locale (en → other formatter) — base: line-ui bkkTime/bkkDate · self-ui beDate"), // HR VIS-5e · C ◂
 D("C-S5", "D11", "MR", "[static] no native <input type=date|time|month|datetime-local> left in lane-C files (incl. correction-ui datetime-local · line-ui digestAt · self-ui DateField)"), // HR VIS-5e · C ◂
 D("C-S6", "D11 · §7.2", "CR", "[static] every native date/time input of a lane-C file at LCB ↔ one Hr<Kind>Field in the same file: same name / value / defaultValue / min / max / step / required / disabled / form / id · data-testid → testId · aria-label → label · onChange kept · component imported from ./date-fields"), // HR VIS-5e · C ◂
 D("C-S7", "LANES line-ui:186 · R4", "MR", "[static] line-ui inside LineSettingsCard (VIS-5d card, range at LCB): every hunk accepted by vis5eCardHunkOk (same guard as qc-hr-vis-5d S2: marked, own lane; date/time changes only as the listed swap) · the digestAt swap present exactly once"), // HR VIS-5e · C ◂
 D("C-N1", "LANES card guard", "CG", "[pure] [control] vis5eCardHunkOk (R4): ACCEPTED marked N4-style class change (· C / untagged) · lane-A marked change in lifecycle-ui card · the exact digestAt swap (1 line / split) — REFUSED: unmarked swap / class change · claims another lane (A in line-ui · C in lifecycle-ui) · extra element · extra prop · renamed · second swap · other removed line · date field in lifecycle-ui card · native digestAt restyle"), // HR VIS-5e · C ◂
 D("C-S8", "B7 · 5c-r2 §8.12", "MR", "[static] lane-C files: every <input> (not hidden/checkbox/radio) · <select> · <button> · .btn element whose className is a literal/const carries a ≥44 px height class — base: EmployeeProfileForm inputs/selects (41 px)"), // HR VIS-5e · C ◂
 D("C-S9", "B1 · B12", "MR", "[static] lane-C test ids hr-roster-rule-* · hr-self-clock-btn · hr-self-break-btn · hr-self-submit · hr-kiosk-submit · hr-kiosk-break: a disabled expression beyond the pending flag needs title / aria-describedby / data-reason / data-disabled-until on the element (or the control is not shown)"), // HR VIS-5e · C ◂
 D("C-S10", "O18 · §9 testid↔inventory", "MG", "[static] [control] test ids of lane-C files: every id new vs LCB has an inventory row wo VIS-5e · every LCB id (literal or template prefix) is still in lane-C source"), // HR VIS-5e · C ◂
 D("C-R1", "L10 · OQ3(1)", "MR", "[render] LineSelfCard ACTIVE linkedAt 2026-11-14: th «14 พ.ย. 2569» · en «14 Nov 2026» · en html without Thai (base: th-TH date on en)"), // HR VIS-5e · C ◂
 D("C-R2", "L10 · r1:113", "MR", "[render] SelfWeek week 2026-11-16: range + 7 day lines = dayLabel th/en · en html without Thai"), // HR VIS-5e · C ◂
 D("C-R3", "B12 · B1(1) · §7.3", "MR", "[render] SelfToday: clock refused (ok:false) → no hr-self-clock-btn · canWrite=false → no clock/break button · ok:true but site:null (branch without a usable mobile clock site — the action always refuses) → no clock button, no break button, the hint hr.self.gpsOff still shown · [control] clock ok + usable site + canWrite → button shown and enabled; open state → clock + break buttons, no off-hint · en html without Thai"), // HR VIS-5e · C ◂ mop-up 21 Nov (ruling B12: control fixture has a site · + site:null case)
 D("C-R4", "D11 · OQ2", "MR", "[render] OtRequestForm (date/start/end) · LineSettingsCard (digestAt 17:30) · EmployeeProfileForm (5 dates): each named field = ONE native input inside [data-hr-datefield=<kind>] with the same name + value + test id · en visible text «14 Nov 2026» / «17:30» · en html without Thai"), // HR VIS-5e · C ◂
 ...A_SET_DEFS, ...D_DEFS, ...F_DEFS, // HR VIS-5e · D ◂ lane D (qc-hr-vis-5e-d-lib) + lane-A settings-page addendum (qc-hr-vis-5e-aset-lib)
 // ═════════════ controller — VIS5E_ALLOW negative control (append when the allowlists land · design in hr-VIS-5e-oracle.md §4) ═════════════
 // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ▸ X-N1…X-N8 synthetic inputs that vis5eJudge must REFUSE · X-N9 the accept case (control: not vacuous) · X-B1 ticket-base pin ◂
 D("X-N1", "§7.8", "CG", "[pure] [control] refused: a lane file with one marked + one unmarked hunk · a hunk with no added line (bare removal)"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N2", "§7.8", "CG", "[pure] [control] refused: \"HR VIS-5e … ◂\" only on a REMOVED line"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N3", "§7.8", "CG", "[pure] [control] refused: \"HR VIS-5e\" on the added line without \"◂\""), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N4", "§7.8", "CG", "[pure] [control] refused: fully marked hunks in files of no lane (hr/payroll-rules.ts · prisma/schema.prisma · settings/ApiKeysCard.tsx = VIS-5d)"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov · 27 Nov ◂
 D("X-N5", "§7.8", "CG", "[pure] [control] refused: fresh file with the marker on line 4 · new file with the marker that is not in a fresh list"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N6", "§7.8", "CG", "[pure] [control] refused: messages — existing key outside hr.datefield changed (hr.run2.done th value) · new key outside every lane block · an existing lane-block key re-valued · inventory row without wo VIS-5e / base row gone"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N7", "§7.8", "CG", "[pure] [control] refused: cross-lane — lane-B file (payroll-ui.tsx) whose marked hunk claims lane A"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N8", "§7.8", "CG", "[pure] [control] refused: older oracle edited with \"HR VIS-5e … ◂\" but no \"ORACLE-EDIT (HR VIS-5e\" · an oracle not in VIS5E_ORACLE_EDITS"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N9", "§7.8", "CG", "[pure] [control] ACCEPTED: lane-B file all hunks marked (one claims B) · ui.tsx lane A · C0 fresh file marker line 1 · new hr.nav key + hr.datefield key · VIS-5e inventory row · controller oracle edit"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 D("X-N10", "takeover 20 Nov", "CG", "[pure] [control] shared helpers of the takeover round: vis5eFrozenOk refuses an unlisted file / a file its lane judge refuses / an unknown check · every listed file belongs to a lane or is a listed oracle edit · a next-intl client probe THROWS without a provider and renders inside vis5eIntlWrap (th · en · missing key visible)"), // HR VIS-5e ◂ shared (takeover)
 D("X-N11", "merge 26 Nov", "CG", "[pure] [control] R2: vis5eEnPluralOk (en-only ICU plurals, lane A/B/C blocks · hr.people.search) — cases in qc-hr-vis-5e-lib vis5eEnPluralControls"), // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2 ◂
 D("A-N2", "merge 26 Nov", "CG", "[pure] [control] priv-3 S3 HrOtSection date-locale rule aOtDateOnly — cases in qc-hr-vis-5e-a-lib aOtControls"), // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov ◂
 D("X-B1", "post-merge", "CG", "[git] [control] ticket bases: pinnedBase(VIS-5e 747095210) = pin (ancestor of HEAD) · non-ancestor pin → falls back to merge-base · vis-5c ticketBase = 7d532038e"), // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
];
const R = makeRegistry(SUITE, "", CHECKS);
if (ARGV.includes("--list")) { R.printList(); process.exit(0); }
const { chk } = R;
const all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true);
const fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
const THAI = /[฀-๿]/;
const git = (a: string[]) => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const built = rd(F.comp).includes(MK) || rd(F.rules).includes(MK);
if (!built && !FORCE) R.skipExit([`no "${MK}" marker in ${F.comp} / ${F.rules} (lane C0 not built)`]);
const TB = pinnedBase(VIS5E_TICKET_BASE, BASE, "QC_VIS5E_TICKET_BASE"), C0_IN_BASE = fileAt(BASE, F.comp) !== null; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ▸ TB = frozen pre-ticket base (C0-S2 "new file" keeps its meaning after the merge) · C0_IN_BASE = a later lane / session/hr: other lanes' files under VIS5E_ALLOW (C0-S1/S5) ◂
console.log(`base=${BASE.slice(0, 9)} ticketBase=${TB.slice(0, 9)} c0InBase=${C0_IN_BASE} built=${built}`); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂

// residue snapshot (C0-Z1) — before anything runs
const snap = () => git(["status", "--porcelain", "--untracked-files=all", "--", "src", "prisma", "scripts"]);
const SNAP0 = snap();
installNetGuard();

// census (information only — the "no native date input outside date-fields.tsx" check belongs to lanes A/B/C)
{
 const hits: string[] = [];
 for (const f of [...srcFiles("src/lib/modules/hr"), ...srcFiles("src/app/app/sys/[id]/hr"), ...srcFiles("src/app/app/me")].filter((x) => x.endsWith(".tsx") && x !== F.comp))
  rd(f).split("\n").forEach((l, i) => { if (/type=["'{`]*(date|time|month|datetime-local)["'}`]/.test(l)) hits.push(`${f.replace(H, "").replace("src/app/app/", "")}:${i + 1}`); });
 console.log(`census D11: ${hits.length} native date/time/month/datetime-local inputs left in HR tsx — ${hits.slice(0, 40).join(" ")}`);
}

let crashed = "";
const imp = async (s: string) => (await import(s).catch((e: unknown) => ({ __err: errText(e) }))) as Any;
const tryF = (f: Any, ...a: Any[]): Any => { try { return typeof f === "function" ? f(...a) : "∅fn"; } catch (e) { return `throw:${errText(e).slice(0, 40)}`; } };
try {
// ═════════════ C0 statics ═════════════
{
 const ch = [...new Set([...git(["diff", "--name-only", BASE, "--"]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", "src", "scripts", "prisma"]).split("\n")].filter(Boolean))];
 const outside = ch.filter((f) => !f.startsWith("ledger/") && !C0_FILES.includes(f) && !ORACLES.includes(f) && !((C0_IN_BASE || VIS5E_ORACLE_EDITS.includes(f) || laneOf(f) === "T") && vis5eOk(BASE, f) === true) && !tv2Accepts(BASE, f)); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov C0-S1: the controller's marked oracle edits (VIS5E_ORACLE_EDITS) · once C0 is in base, a later lane's files under VIS5E_ALLOW (on the C0 lane itself: C0 files only) ◂ · ORACLE-EDIT (HR VIS-5e · controller) 20 Nov integration: + controller tools lane T (walk-hr · seed-hr-walk · walk-hr-lib · matrix — merged together with C0) under the same predicate ◂ /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 const frozen = [F.uidate, F.plabel].filter((f) => (fileAt(BASE, f) ?? "∅") !== rd(f) && !mmIsMainFile(f)); // ORACLE-EDIT (audit 1214 POST3) ▸ date.ts changed by the audited accounting release on origin/main (c1ad8526a · c4b3974a0): byte-equal to the pinned release = main's own (MM_MAINS) · any other edit still fails ◂
 const retC0 = retiredAt("qc-hr-vis-5e", "C0-S1"); if (retC0) console.log(retiredLine(retC0)); /* ORACLE-EDIT (HR LEAVE-CAP · oracle pass 2 · COMMON §H.1) 8 Dec ▸ C0-S1: the "only C0 files" scope (outside) is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor of HEAD · date.ts + period-label.ts unchanged (frozen) keeps judging ◂ */
 chk("C0-S1", (!!retC0 || !outside.length) && !frozen.length, "C0 files only", `outside=${L(outside)} frozen=${L(frozen)} base=${BASE.slice(0, 9)}`);
 const head3 = (f: string) => rd(f).split("\n").slice(0, 3).join("\n");
 const s2 = { comp: (!!rd(F.comp) && fileAt(TB, F.comp) === null && head3(F.comp).includes(MK)) || (rd(F.comp) ? "marker/new" : "absent"), rules: (!!rd(F.rules) && fileAt(TB, F.rules) === null && head3(F.rules).includes(MK)) || (rd(F.rules) ? "marker/new" : "absent") }; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov C0-S2: new vs the ticket base TB (post-merge BASE = HEAD would have both files) ◂
 chk("C0-S2", all(s2), "both new + marked", fails(s2));
 const rs = rd(F.rules), rc = stripComments(rs);
 const exportsOf = (s: string) => new Set([...s.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map((m) => m[1]!).concat([...s.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) => m[1]!.split(",").map((x) => x.trim().split(/\s+as\s+/).pop()!))));
 const s3 = { exists: !!rs, notClient: !!rs && !/^\s*["']use client["']/.test(rs), typeImports: !!rs && importsOf(rs).every((i) => i.type), noDateIntl: !!rs && !/\bnew Date\b|\bDate\.|\bIntl\b|toLocale\w*|\bfetch\(|\bawait\b|prisma|\.json["']/.test(rc), noThai: !!rs && !THAI.test(rc),
  exports: (!!rs && RULE_EXPORTS.every((n) => exportsOf(rs).has(n))) || RULE_EXPORTS.filter((n) => !exportsOf(rs).has(n)).join("/") };
 chk("C0-S3", all(s3), "all", fails(s3));
 const cs = rd(F.comp), cc = stripComments(cs).replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
 const types = [...cc.matchAll(/\btype=\{?["'`]([\w-]+)["'`]/g)].map((m) => m[1]!); // literal types only · type={kind} with kind: DateFieldKind is fine (typecheck pins the union)
 const s4 = { exists: !!cs, useClient: !!cs && /^\s*["']use client["']/.test(cs), exports: (!!cs && COMP_EXPORTS.every((n) => exportsOf(cs).has(n))) || COMP_EXPORTS.filter((n) => !exportsOf(cs).has(n)).join("/"),
  rulesImport: !!cs && importsOf(cs).some((i) => i.spec === "./date-fields-rules"), noThTH: !!cs && !/toLocale\w*String\(\s*["']th-TH/.test(cc), noLocaleDate: !!cs && !/toLocale\w*|\bnew Date\(/.test(cc), noThai: !!cs && !THAI.test(cc),
  nativeTypes: (!!cs && types.every((t) => ["date", "time", "month", "datetime-local", "text", "hidden"].includes(t))) || types.filter((t) => !["date", "time", "month", "datetime-local", "text", "hidden"].includes(t)).join("/"), tap44: !!cs && /\b(min-h-11|min-h-\[44px\]|h-11)\b/.test(cc) };
 chk("C0-S4", all(s4), "all", fails(s4));
 const base = (p: string) => { try { return flat(JSON.parse(fileAt(BASE, p) ?? "{}")); } catch { return {}; } };
 const s5: Record<string, boolean | string> = {};
 const blk = { th: flat((jsonOf(TH) ?? {}).hr?.datefield ?? {}), en: flat((jsonOf(EN) ?? {}).hr?.datefield ?? {}) };
 s5.exists = Object.keys(blk.th).length > 0 && Object.keys(blk.en).length > 0;
 s5.parity = (s5.exists && Object.keys(blk.th).sort().join() === Object.keys(blk.en).sort().join()) || `th=${Object.keys(blk.th).join("/")} en=${Object.keys(blk.en).join("/")}`;
 s5.nonEmpty = s5.exists && [...Object.values(blk.th), ...Object.values(blk.en)].every((v) => typeof v === "string" && v.trim() !== "");
 s5.enNoThai = s5.exists && Object.values(blk.en).every((v) => !THAI.test(String(v)));
 s5.required = (s5.exists && DF_KEYS.every((k) => k in blk.th)) || DF_KEYS.filter((k) => !(k in blk.th)).join("/");
 for (const [lc, p] of [["th", TH], ["en", EN]] as const) {
  const b = base(p), n = flat(jsonOf(p) ?? {}), moved = [...new Set([...Object.keys(b), ...Object.keys(n)])].filter((k) => JSON.stringify(b[k]) !== JSON.stringify(n[k]) && !k.startsWith("hr.datefield.") && !(C0_IN_BASE && vis5eKeyOk({ key: k, isNew: !(k in b) })) && !vis5eEnPluralOk(lc, k, b[k], n[k]) /* ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2: + en-only ICU plural of `{n} people` on the 12 ruled keys (vis5eEnPluralOk) ◂ */); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov C0-S5: later lanes' new keys under their blocks once C0 is in base ◂
  s5[`${lc}Only`] = !moved.length || moved.slice(0, 3).join(",");
 }
 { const r5 = retiredAt("qc-hr-vis-5e", "C0-S5.keys"); if (r5) { s5.thOnly = s5.enOnly = true; console.log(retiredLine(r5)); } } /* ORACLE-EDIT (audit 1214 POST3 · COMMON §H.1) 19 Dec ▸ C0-S5: "no other message key changed vs BASE" is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor (later tickets add their own keys — POST3 hr.slip.unpaid) · the hr.datefield block (exists · parity · non-empty · en no Thai · required keys) stays judged ◂ */
 chk("C0-S5", all(s5), "all", fails(s5));
 const rows = ((jsonOf(INV) ?? {}).rows ?? []) as Any[], bRows = ((() => { try { return JSON.parse(fileAt(BASE, INV) ?? "{}"); } catch { return {}; } })().rows ?? []) as Any[];
 const lit = [...new Set([...(stripComments(cs) + stripComments(rs)).matchAll(/data-testid=["']([^"']+)["']|testId[:=]\s*["']([^"']+)["']/g)].map((m) => (m[1] ?? m[2])!))];
 const key = (r: Any) => JSON.stringify(r), bSet = new Set(rows.map(key));
 const goneRows = bRows.filter((r) => !bSet.has(key(r)) && !rows.some((x) => x.page === r.page && x.testid === r.testid && x.wo === "VIS-5e"));
 const newRows = rows.filter((r) => !bRows.some((x) => key(x) === key(r)) && r.wo !== "VIS-5e");
 const s6 = { exists: !!cs, literalRows: !lit.filter((id) => !rows.some((r) => r.testid === id && r.wo === "VIS-5e")).length || lit.join("/"), passThrough: !!cs && /data-testid=\{\s*(\w+\.)?testId\s*\}/.test(cc), baseRows: !goneRows.length || goneRows.slice(0, 3).map((r) => r.testid).join("/"), onlyVis5e: !newRows.length || newRows.slice(0, 3).map((r) => r.testid).join("/") };
 { const r6 = retiredAt("qc-hr-vis-5e", "C0-S6.rows"); if (r6) { s6.onlyVis5e = true; console.log(retiredLine(r6)); } } /* ORACLE-EDIT (audit 1214 POST3 · COMMON §H.1) 19 Dec ▸ C0-S6: "rows added/changed only with wo VIS-5e" is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor (later tickets add rows with their own wo — the B2/POST2 filing rows) · literal rows of the C0 files · pass-through · every BASE row kept stay judged ◂ */
 chk("C0-S6", all(s6), "all", fails(s6));
}

// ═════════════ C0 pure vectors ═════════════
const MTH = Object.values((jsonOf(TH) ?? {}).hr?.self?.m ?? {}) as string[], MEN = Object.values((jsonOf(EN) ?? {}).hr?.self?.m ?? {}) as string[];
const TH_M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."], EN_M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const RU = rd(F.rules) ? await imp("@/lib/modules/hr/date-fields-rules") : { __err: "absent" };
const ruErr = RU.__err ? `rules ${RU.__err}` : "";
{
 const fmt = (k: string, v: Any, l: string, m = l === "en" ? MEN : MTH) => tryF(RU.formatDateFieldValue, k, v, l, m);
 const vec: [string, string, string, string][] = [
  ["date", "2026-11-14", "th", "14 พ.ย. 2569"], ["date", "2026-11-14", "en", "14 Nov 2026"], ["date", "2026-11-05", "th", "5 พ.ย. 2569"], ["date", "2026-11-05", "en", "5 Nov 2026"],
  ["date", "2026-12-31", "th", "31 ธ.ค. 2569"], ["date", "2027-01-01", "th", "1 ม.ค. 2570"], ["date", "2026-12-31", "en", "31 Dec 2026"], ["date", "2027-01-01", "en", "1 Jan 2027"],
  ["date", "2024-02-29", "th", "29 ก.พ. 2567"], ["date", "2024-02-29", "en", "29 Feb 2024"], ["date", "2000-02-29", "th", "29 ก.พ. 2543"], ["date", "1999-12-31", "en", "31 Dec 1999"],
  ...TH_M.map((m, i) => ["date", `2026-${String(i + 1).padStart(2, "0")}-10`, "th", `10 ${m} 2569`] as [string, string, string, string]),
  ...EN_M.map((m, i) => ["date", `2026-${String(i + 1).padStart(2, "0")}-10`, "en", `10 ${m} 2026`] as [string, string, string, string]),
 ];
 const bad1 = vec.filter(([k, v, l, w]) => fmt(k, v, l) !== w).map(([, v, l, w]) => `${v}/${l}→«${fmt("date", v, l)}»≠${w}`);
 const lang = { en: tryF(RU.dateFieldLang, "en") === "en", enUS: tryF(RU.dateFieldLang, "en-US") === "en", th: tryF(RU.dateFieldLang, "th") === "th", nul: tryF(RU.dateFieldLang, null) === "th", other: tryF(RU.dateFieldLang, "xx") === "th" };
 chk("C0-P1", !ruErr && !bad1.length && all(lang), "all vectors", ruErr || `${L(bad1, 4)} lang=${fails(lang)}`);
 const tv: [string, string][] = [["09:00", "09:00"], ["00:00", "00:00"], ["23:59", "23:59"], ["13:05", "13:05"], ["07:30:00", "07:30"]];
 const bad2 = tv.flatMap(([v, w]) => ["th", "en"].filter((l) => fmt("time", v, l) !== w).map((l) => `${v}/${l}→«${fmt("time", v, l)}»`));
 const ampm = ["13:05", "00:00", "23:59"].some((v) => /am|pm|น\./i.test(String(fmt("time", v, "en")) + String(fmt("time", v, "th"))));
 for (const [v, l, w] of [["2026-11-14T17:00", "th", "14 พ.ย. 2569 17:00"], ["2026-11-14T17:00", "en", "14 Nov 2026 17:00"], ["2026-12-31T23:59", "th", "31 ธ.ค. 2569 23:59"], ["2027-01-01T00:00", "en", "1 Jan 2027 00:00"]]) if (fmt("datetime-local", v, l) !== w) bad2.push(`${v}/${l}→«${fmt("datetime-local", v, l)}»`);
 chk("C0-P2", !ruErr && !bad2.length && !ampm, "24-hour", ruErr || `${L(bad2, 4)} ampm=${ampm}`);
 const mv: [string, string, string][] = [["2026-11", "th", "พ.ย. 2569"], ["2026-11", "en", "Nov 2026"], ["2026-12", "th", "ธ.ค. 2569"], ["2027-01", "th", "ม.ค. 2570"], ["2027-01", "en", "Jan 2027"]];
 const bad3 = mv.filter(([v, l, w]) => fmt("month", v, l) !== w).map(([v, l, w]) => `${v}/${l}→«${fmt("month", v, l)}»≠${w}`);
 chk("C0-P3", !ruErr && !bad3.length, "all vectors", ruErr || L(bad3, 4));
 const inval: [string, Any][] = [["date", "2026-02-29"], ["date", "2100-02-29"], ["date", "2026-13-01"], ["date", "2026-04-31"], ["date", "2026-1-5"], ["date", "2026-11-14T00:00"], ["date", ""], ["date", null], ["date", undefined], ["date", 20261114], ["date", new Date(Date.UTC(2026, 10, 14))],
  ["time", "24:00"], ["time", "09:60"], ["time", "9:00"], ["time", ""], ["time", "0900"], ["month", "2026-00"], ["month", "2026-13"], ["month", "2026-1"], ["month", ""], ["month", "2026-11-01"], ["datetime-local", "2026-11-14 17:00"], ["datetime-local", "2026-02-30T10:00"], ["datetime-local", "2026-11-14T24:00"], ["datetime-local", "2026-11-14"]];
 const valid: [string, string][] = [["date", "2024-02-29"], ["date", "2026-11-14"], ["time", "00:00"], ["time", "23:59"], ["month", "2026-12"], ["datetime-local", "2026-11-14T17:00"]];
 const bad4 = [...inval.filter(([k, v]) => fmt(k, v, "th") !== "" || fmt(k, v, "en") !== "" || tryF(RU.isDateFieldValue, k, v) !== false).map(([k, v]) => `${k}:${String(v).slice(0, 12)}→«${fmt(k, v, "th")}»/${tryF(RU.isDateFieldValue, k, v)}`),
  ...valid.filter(([k, v]) => tryF(RU.isDateFieldValue, k, v) !== true).map(([k, v]) => `${k}:${v} not valid`)];
 chk("C0-P4", !ruErr && !bad4.length, "\"\" + false", ruErr || L(bad4, 4));
 const yr = { be: tryF(RU.toBuddhistYear, 2026) === 2569, ce: tryF(RU.toCommonYear, 2569) === 2026, txtTh: tryF(RU.yearFieldText, "2025", "th") === "2568", txtEn: tryF(RU.yearFieldText, "2025", "en") === "2025", txtNum: tryF(RU.yearFieldText, 2025, "th") === "2568",
  valTh: tryF(RU.yearFieldValue, "2568", "th") === "2025", valTrim: tryF(RU.yearFieldValue, " 2568 ", "th") === "2025", valEn: tryF(RU.yearFieldValue, "2025", "en") === "2025" };
 const rt = [] as string[];
 for (let y = 1900; y <= 2100; y++) for (const l of ["th", "en"]) { const t = tryF(RU.yearFieldText, String(y), l); if (tryF(RU.yearFieldValue, t, l) !== String(y) || tryF(RU.toCommonYear, tryF(RU.toBuddhistYear, y)) !== y) rt.push(`${y}/${l}`); }
 const junk = ["", "25680", "abc", "12", null, undefined, "２５６８"].flatMap((j) => ["th", "en"].filter((l) => tryF(RU.yearFieldValue, j, l) !== "" || tryF(RU.yearFieldText, j, l) !== "").map((l) => `${String(j)}/${l}`));
 chk("C0-P5", !ruErr && all(yr) && !rt.length && !junk.length, "all", ruErr || `${fails(yr)} roundtrip=${L(rt, 3)} junk=${L(junk, 3)}`);
 const PL = rd(F.plabel) ? await imp("@/lib/modules/hr/period-label") : { __err: "absent" }, diff6: string[] = [];
 if (!PL.__err) for (let i = 0; i < 60; i++) { const d = new Date(Date.UTC(2023, 11, 15) + i * 17 * 86_400_000).toISOString().slice(0, 10); for (const l of ["th", "en"]) if (fmt("date", d, l) !== PL.dayLabel(d, l)) diff6.push(`${d}/${l}`); }
 if (!PL.__err) for (let i = 0; i < 24; i++) { const k = `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; for (const l of ["th", "en"]) if (fmt("month", k, l) !== PL.periodLabel(k, l)) diff6.push(`${k}/${l}`); }
 chk("C0-P6", !ruErr && !PL.__err && !diff6.length, "same as period-label", ruErr || PL.__err || L(diff6, 4));
}

// ═════════════ C0 render (client component, real messages) ═════════════
{
 installIntl();
 const CM = rd(F.comp) ? await imp("@/lib/modules/hr/date-fields") : { __err: "absent" }, cmErr = CM.__err ? `component ${CM.__err}` : "";
 const msg = (lc: string) => (jsonOf(lc === "th" ? TH : EN) ?? {}).hr?.datefield ?? {};
 const render = async (name: string, props: Any, lc: "th" | "en") => {
  if (cmErr || typeof CM[name] !== "function") return { html: "", err: cmErr || `no export ${name}` };
  const r = await renderTree(h(CM[name], props), lc);
  return { html: r.html, err: r.err };
 };
 type Inp = Record<string, string>;
 const inputsOf = (html: string): Inp[] => [...html.matchAll(/<input\b([^>]*?)\/?>/g)].map((m) => Object.fromEntries([...m[1]!.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((a) => [a[1]!.toLowerCase(), unent(a[2] ?? "")])));
 const textEl = (html: string) => { const m = /<(\w+)\b[^>]*data-hr-datefield-text[^>]*>([\s\S]*?)<\/\1>/.exec(html); return m ? textOfHtml(m[2]!) : "∅"; };
 const wrapEl = (html: string, kind: string) => /<\w+\b[^>]*data-hr-datefield="([^"]*)"[^>]*>/.exec(html)?.[0] ?? (kind ? "" : "");
 const named = (ins: Inp[], n: string) => ins.filter((i) => i.name === n);
 const E = (r: { err: string }) => (r.err ? `err:${r.err.slice(0, 50)}` : "");
 // R1 date
 const P1 = { name: "from", defaultValue: "2026-11-14", min: "2026-01-01", max: "2026-12-31", required: true, label: "Start date", testId: "qc-df-from" };
 const r1 = { th: await render("HrDateField", P1, "th"), en: await render("HrDateField", P1, "en") };
 const c1 = (lc: "th" | "en", want: string) => { const r = r1[lc], ins = inputsOf(r.html), n = named(ins, "from"), i = n[0] ?? {};
  return E(r) || (textEl(r.html) === want && n.length === 1 && i.type === "date" && i.value === "2026-11-14" && i["data-testid"] === "qc-df-from" && i["aria-label"] === "Start date" && i.min === "2026-01-01" && i.max === "2026-12-31" && "required" in i) || `«${textEl(r.html)}» n=${n.length} ${JSON.stringify(i).slice(0, 120)}`; };
 const s1 = { th: c1("th", "14 พ.ย. 2569"), en: c1("en", "14 Nov 2026") };
 chk("C0-R1", all(s1), "all", fails(s1));
 // R2 time
 const r2 = { th: await render("HrTimeField", { name: "start", defaultValue: "09:00", testId: "qc-df-start" }, "th"), en: await render("HrTimeField", { name: "start", defaultValue: "09:00", testId: "qc-df-start" }, "en") };
 const c2 = (lc: "th" | "en") => { const r = r2[lc], n = named(inputsOf(r.html), "start"); return E(r) || (textEl(r.html) === "09:00" && n.length === 1 && n[0]!.type === "time" && n[0]!.value === "09:00" && !/\b(AM|PM)\b/i.test(textOfHtml(r.html))) || `«${textEl(r.html)}» n=${n.length}`; };
 const dt = async (lc: "th" | "en", want: string) => { const r = await render("HrDateTimeField", { name: "at", defaultValue: "2026-11-14T17:00", testId: "hr-corr-time" }, lc), n = named(inputsOf(r.html), "at"); return E(r) || (textEl(r.html) === want && n.length === 1 && n[0]!.type === "datetime-local" && n[0]!.value === "2026-11-14T17:00" && n[0]!["data-testid"] === "hr-corr-time") || `«${textEl(r.html)}» n=${n.length}`; };
 const s2 = { th: c2("th"), en: c2("en"), dtTh: await dt("th", "14 พ.ย. 2569 17:00"), dtEn: await dt("en", "14 Nov 2026 17:00") };
 chk("C0-R2", all(s2), "all", fails(s2));
 // R3 month
 const r3 = { th: await render("HrMonthField", { name: "period", defaultValue: "2026-11" }, "th"), en: await render("HrMonthField", { name: "period", defaultValue: "2026-11" }, "en") };
 const c3 = (lc: "th" | "en", want: string) => { const r = r3[lc], n = named(inputsOf(r.html), "period"); return E(r) || (textEl(r.html) === want && n.length === 1 && n[0]!.type === "month" && n[0]!.value === "2026-11") || `«${textEl(r.html)}» n=${n.length}`; };
 const s3 = { th: c3("th", "พ.ย. 2569"), en: c3("en", "Nov 2026") };
 chk("C0-R3", all(s3), "all", fails(s3));
 // R4 empty / invalid
 const s4: Record<string, true | string> = {};
 for (const lc of ["th", "en"] as const) for (const [k, v] of [["empty", ""], ["invalid", "2026-02-30"]] as const) {
  const r = await render("HrDateField", { name: "d", defaultValue: v }, lc), t = textEl(r.html), want = String(msg(lc).empty ?? "∅msg");
  s4[`${lc}-${k}`] = E(r) || (t === want && !/\d{4}-\d{2}/.test(textOfHtml(r.html))) || `«${t}»≠«${want}»`;
 }
 chk("C0-R4", all(s4), "all", fails(s4));
 // R5 44 px + overlay
 const s5: Record<string, true | string> = {};
 for (const [nm, kind, dv] of [["HrDateField", "date", "2026-11-14"], ["HrTimeField", "time", "09:00"], ["HrMonthField", "month", "2026-11"], ["HrDateTimeField", "datetime-local", "2026-11-14T17:00"]] as const) {
  const r = await render(nm, { name: "x", defaultValue: dv }, "th"), w = wrapEl(r.html, kind), cls = (w.match(/class="([^"]*)"/)?.[1] ?? ""), nat = named(inputsOf(r.html), "x")[0]?.class ?? "";
  s5[kind] = E(r) || ((w.includes(`data-hr-datefield="${kind}"`)) && /\b(min-h-11|min-h-\[44px\]|h-11)\b/.test(cls) && /\babsolute\b/.test(nat) && /\binset-0\b/.test(nat) && /\bopacity-0\b/.test(nat) && textEl(r.html) !== "∅") || `wrap=«${w.slice(0, 80)}» native=«${nat}»`;
 }
 chk("C0-R5", all(s5), "all", fails(s5));
 // R6 tax year (B.E. on th · C.E. submitted)
 const c6 = async (lc: "th" | "en", shown: string) => {
  const r = await render("HrYearField", { name: "ty", defaultValue: "2025", label: "Tax year", testId: "qc-df-ty" }, lc), ins = inputsOf(r.html);
  const hid = ins.filter((i) => i.type === "hidden" && i.name === "ty"), vis = ins.filter((i) => i.type !== "hidden"), era = String(msg(lc).era ?? "∅msg");
  return E(r) || (hid.length === 1 && hid[0]!.value === "2025" && ins.filter((i) => i.name === "ty").length === 1 && vis.length === 1 && vis[0]!.value === shown && !("name" in vis[0]!) && vis[0]!["data-testid"] === "qc-df-ty" && textOfHtml(r.html).includes(era))
   || `hidden=${JSON.stringify(hid).slice(0, 60)} visible=${JSON.stringify(vis).slice(0, 100)} era=${textOfHtml(r.html).includes(era)}`;
 };
 const s6 = { th: await c6("th", "2568"), en: await c6("en", "2025") };
 chk("C0-R6", all(s6), "all", fails(s6));
 // R7 controlled
 const r7 = await render("HrDateField", { value: "2026-01-01", onChange: () => undefined, label: "From" }, "th"), i7 = inputsOf(r7.html).filter((i) => i.type === "date");
 chk("C0-R7", !E(r7) && i7.length === 1 && i7[0]!.value === "2026-01-01" && !("name" in i7[0]!) && textEl(r7.html) === "1 ม.ค. 2569", "controlled", E(r7) || `«${textEl(r7.html)}» ${JSON.stringify(i7).slice(0, 100)}`);
 // R8 no Thai on en · th has
 const s8: Record<string, true | string> = {};
 for (const [nm, dv] of [["HrDateField", "2026-11-14"], ["HrTimeField", "09:00"], ["HrMonthField", "2026-11"], ["HrDateTimeField", "2026-11-14T17:00"], ["HrYearField", "2025"]] as const) for (const v of [dv, ""]) {
  const en = await render(nm, { name: "q", defaultValue: v, label: "Field" }, "en"), th = await render(nm, { name: "q", defaultValue: v, label: "Field" }, "th");
  s8[`${nm}:${v || "empty"}`] = E(en) || (!THAI.test(en.html) && (nm === "HrTimeField" && v ? true : THAI.test(th.html))) || `en=${THAI.test(en.html)} th=${THAI.test(th.html)}`;
 }
 chk("C0-R8", all(s8), "all", fails(s8));
}

// ═════════════ lane A — layout · language · hub (TODO · not implemented in C0) ═════════════
// HR VIS-5e · A ▸ lane-A section (static + pure + client renders · no DB · helpers A_* / a* in qc-hr-vis-5e-lib.mts) · vis-5a A1/A2 (inline "use server") stay with vis-5a · walker/visual items: hr-VIS-5e-A-oracle.md §3 ◂
{ // HR VIS-5e · A ◂
 const AL = (await import("./qc-hr-vis-5e-a-lib.mjs")) as Any; // HR VIS-5e · A ◂ dynamic (shared import lines stay untouched for lanes B/C) · the section itself = aRun in the lib (file-size cap COMMON §G)
 await AL.aRun({ BASE, chk, imp, SUITE }); // HR VIS-5e · A ◂
}
// ═════════════ lane B — payroll · documents · reports (TODO) ═════════════
// (TODO list of the lane-B writer: see hr-VIS-5e-B-oracle.md) HR VIS-5e · D ◂ trimmed for the 60 KB cap
// HR VIS-5e · B oracle 20 Nov ▸ lane B section — statics + pure vectors, logic in qc-hr-vis-5e-lib v5eBRun (no DB query; qc4Env only loads the QC env so payroll-run-ui can be imported) · contract + walker list in hr-VIS-5e-B-oracle.md ◂
for (const [id, ok, want, got] of await v5eBRun(BASE, imp)) chk(id, ok, want, got); // HR VIS-5e · B ◂
// ═════════════ lane C — attendance · roster · kiosk · self · employee form (TODO) ═════════════
// HR VIS-5e · C ▸ lane C section (ids C-*) — body in qc-hr-vis-5e-lib laneCSection (60 KB cap · COMMON §G): statics vs the lane-C pin · pure card-guard control · client renders · walker/visual items in hr-VIS-5e-C-oracle.md ◂
await laneCSection({ chk, BASE, renderTree, h, textOfHtml, imp }); // HR VIS-5e · C ◂
// ═════════════ lane D — action results (B2 · B11 · opening per-person buttons) ═════════════
await dRun({ BASE, chk, SUITE }); // HR VIS-5e · D ◂ statics + pure + real actions on the lane DB (qc-hr-vis-5e-d-lib · cleanup inside)
await fRun({ BASE, chk, imp, SUITE }); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂ fix round F-* (qc-hr-vis-5e-fix-lib)
// ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ▸ VIS5E_ALLOW negative control (pure · synthetic) ◂
{
 const hk = (added: string[], removed: string[] = []) => ({ added, removed }), OK = "// HR VIS-5e ◂", PU = `${H}payroll-ui.tsx`; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const refused = (cases: [string, Judge][]) => cases.map(([n, j]) => [n, vis5eJudge(j)] as const).filter(([, v]) => v === true).map(([n]) => n); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const say = (cases: [string, Judge][]) => cases.map(([n, j]) => `${n}:${String(vis5eJudge(j)).slice(0, 40)}`).join(" | "); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const N: Record<string, [string, Judge][]> = { // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N1": [["mixed", { file: PU, isNew: false, hunks: [hk([`x ${OK}`]), hk(["y"])] }], ["bare", { file: PU, isNew: false, hunks: [hk([`x ${OK}`]), hk([], ["z"])] }], ["none", { file: PU, isNew: false, hunks: [] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N2": [["removedOnly", { file: PU, isNew: false, hunks: [hk(["x"], [`old ${OK}`])] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N3": [["noTri", { file: PU, isNew: false, hunks: [hk(["x // HR VIS-5e"])] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N4": [["rules", { file: `${H}payroll-rules.ts`, isNew: false, hunks: [hk([`x ${OK}`])] }], ["prisma", { file: "prisma/schema.prisma", isNew: false, hunks: [hk([`x ${OK}`])] }], ["settings", { file: "src/app/app/sys/[id]/hr/settings/ApiKeysCard.tsx" /* ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂ settings/page.tsx is lane A now (narrow) — another VIS-5d file of no lane */, isNew: false, hunks: [hk([`x ${OK}`])] }], ["str", { file: `${H}payroll.ts`, isNew: false, hunks: [hk([`const s = "HR VIS-5e ◂";`])] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N5": [["line4", { file: `${H}date-fields.tsx`, isNew: true, head3: "\"use client\";\n// date fields\n" }], ["notFresh", { file: `${H}hub-ui2.tsx`, isNew: true, head3: "// HR VIS-5e ◂" }], ["newInEdited", { file: PU, isNew: true, head3: "// HR VIS-5e ◂" }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N6": [["run2", { file: TH, isNew: false, keys: [{ key: "hr.run2.done", isNew: false }] }], ["foreignNew", { file: EN, isNew: false, keys: [{ key: "hr.datefield.empty", isNew: true }, { key: "hr.foo.bar", isNew: true }] }], ["reValued", { file: TH, isNew: false, keys: [{ key: "hr.hub.title", isNew: false }] }], ["noKeys", { file: TH, isNew: false, keys: [] }],
   ["invWo", { file: INV, isNew: false, rows: { added: [{ wo: "VIS-5d" }], gone: 0 } }], ["invGone", { file: INV, isNew: false, rows: { added: [{ wo: "VIS-5e" }], gone: 1 } }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N7": [["crossAB", { file: PU, isNew: false, hunks: [hk(["x // HR VIS-5e · A ◂"])] }], ["crossC0", { file: `${H}ui.tsx`, isNew: false, hunks: [hk(["x // HR VIS-5e C ◂"])] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  "X-N8": [["oracleNoOE", { file: "scripts/qc-hr-priv-2.mts", isNew: false, hunks: [hk([`x ${OK}`])] }], ["oracleNotListed", { file: "scripts/qc-hr-h1.2.mts" /* HR VIS-5e ◂ shared (takeover): was h3.6 — h3.6 is a listed oracle edit of the takeover round now */, isNew: false, hunks: [hk(["x // ORACLE-EDIT (HR VIS-5e · controller) ◂"])] }]], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 }; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 for (const [id, cases] of Object.entries(N)) { const acc = refused(cases); chk(id, !acc.length, "all refused", acc.length ? `ACCEPTED ${acc.join(",")}` : say(cases)); } // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const P: [string, Judge][] = [["laneB", { file: PU, isNew: false, hunks: [hk([`x ${OK}`]), hk(["y // HR VIS-5e · B ◂"], ["old"])] }], ["uiA", { file: `${H}ui.tsx`, isNew: false, hunks: [hk([`x ${OK}`])] }], ["c0", { file: `${H}date-fields-rules.ts`, isNew: true, head3: "// HR VIS-5e ◂ rules" }], // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
  ["msg", { file: TH, isNew: false, keys: [{ key: "hr.nav.home", isNew: true }, { key: "hr.datefield.empty", isNew: false }] }], ["inv", { file: INV, isNew: false, rows: { added: [{ wo: "VIS-5e" }], gone: 0 } }], ["oe", { file: "scripts/qc-hr-vis-5a.mts", isNew: false, hunks: [hk(["x // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂"])] }], ["mePage", { file: "src/app/app/me/hr/pay/page.tsx", isNew: false, hunks: [hk([`x ${OK}`])] }]]; // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 const rej = P.filter(([, j]) => vis5eJudge(j) !== true); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 chk("X-N9", !rej.length && vis5eKeyOk({ key: "hr.legacy.x", isNew: true }) && !vis5eKeyOk({ key: "hr.legacy.x", isNew: false }), "all accepted", rej.map(([n, j]) => `${n}:${vis5eJudge(j)}`).join(" | ") || `ok ${P.length}`); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 { const sc = ((await import("./qc-hr-vis-5e-lib.mjs" as string)) as Any).vis5eSharedControls(); chk("X-N10", !sc.length, "all controls", sc.join(" | ") || "ok"); } // HR VIS-5e ◂ shared (takeover)
 { const pc = vis5eEnPluralControls(); chk("X-N11", !pc.length, "all controls", pc.join(" | ") || "ok"); } // ORACLE-EDIT (HR VIS-5e · controller) R2 ◂
 { const oc = ((await import("./qc-hr-vis-5e-a-lib.mjs" as string)) as Any).aOtControls() as string[]; chk("A-N2", !oc.length, "all controls", oc.join(" | ") || "ok"); } // ORACLE-EDIT (HR VIS-5e · controller) ◂
 const tb = pinnedBase(VIS5E_TICKET_BASE, BASE), fb = pinnedBase("0123456789abcdef0123456789abcdef01234567", BASE), t5c = ticketBase("5c"); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
 chk("X-B1", tb === VIS5E_TICKET_BASE && fb === BASE && t5c.startsWith("7d532038e"), "pin · fallback · 5c pin", `vis5e=${tb.slice(0, 9)} bogus→${fb.slice(0, 9)} 5c=${t5c.slice(0, 9)} base=${BASE.slice(0, 9)}`); // ORACLE-EDIT (HR VIS-5e · controller) 20 Nov ◂
}
} catch (e) {
 crashed = errText(e);
 console.log(`🔴 harness error: ${crashed} ${(e as Error)?.stack?.split("\n").slice(1, 4).join(" | ")}`);
} finally {
 const after = snap(), net = NET.attempts.filter((a) => !/fetch:\??$/.test(a));
 chk("C0-Z1", after === SNAP0 && !net.length, "no residue", `files=${after === SNAP0 ? "same" : after.split("\n").filter((l) => !SNAP0.includes(l)).slice(0, 4).join(",")} outbound=${net.join(",") || 0}`);
}
process.exit(R.finish({ forced: FORCE, crashed, missing: [] }));
