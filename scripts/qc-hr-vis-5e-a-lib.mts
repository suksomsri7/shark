// HR VIS-5e · A ▸ lane-A block (page frame · language · hub) — moved VERBATIM out of scripts/qc-hr-vis-5e-lib.mts at the VIS-5e merge (26 Nov · lib > 60 KB, COMMON §G); only these import lines are new ◂
import { ROOT, rd } from "./qc-hr-lib.mjs"; // HR VIS-5e · merge 26 Nov (split) ◂
import { MK5E, OE5E, VIS5E_TICKET_BASE, pinnedBase, type Lane, VIS5E_ALLOW, VIS5E_ORACLE_EDITS, VIS5E_OWN_ORACLES, LANES, laneOf, vis5eIntlWrap, vis5eFrozenOk, VIS5E_FROZEN_SRC, vis5eFrozen, type Hk, type Judge, vis5eJudge, vis5eKeys, vis5eKeyOk, vis5eOk, vis5eAccepts, H, PG, TH, EN, INV, git, gitOk, LANE_TAG, isMsg, hunksAt, atBase, flatJ } from "./qc-hr-vis-5e-lib.mjs"; // HR VIS-5e · merge 26 Nov (split) ◂
import { aCode, A_MARK, A_LAW, A_TRE, A_LABOR, aLawPageOk, VIS5E_NARROW, aHunks } from "./qc-hr-vis-5e-lib.mjs"; // HR VIS-5e · A ◂ merge 26 Nov (split): lane-A hooks that stay in the core
import { A_SET, aSettingsPageOk, D_MARK } from "./qc-hr-vis-5e-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ settings page → lane A (narrow) · lane-D hunks of the shared approvals page ◂
export { aCode, A_MARK, A_LAW, A_TRE, A_LABOR, aLawPageOk, VIS5E_NARROW, aHunks }; // HR VIS-5e · A ◂ merge 26 Nov (split): same names reachable from the lane-A file
// (lines 124–413 of the merged lib follow; the 24 hook lines listed in the core were taken out) ◂
// ═════════════ HR VIS-5e · A ▸ lane A (page frame · language · hub) — helpers of the A-* checks in qc-hr-vis-5e.mts (oracle writer lane A · 20 Nov) · pure (strings in → verdict out) so every rule has a synthetic negative control (A-N1) ◂ ═════════════
import { stripComments as aStrip, fileAt as aFileAt, srcFiles as aSrcFiles, flat, jsonOf, importsOf, errText, type Any } from "./qc-hr-lib.mjs"; // HR VIS-5e · A ◂
export const A_SYS = "src/app/app/sys/[id]/page.tsx", A_APPROVALS = "src/app/app/approvals/page.tsx", A_TABS = "src/components/module-tabs.tsx", A_UI = `${H}ui.tsx`, A_PG = "src/app/app/sys/[id]/hr"; // HR VIS-5e · A ◂
/** HR pages that are NOT lane A: payroll (lane B · brief §8 last paragraph) · the two settings pages (VIS-5d) */
export const A_NOT_PAGES = ["payroll/page.tsx", "settings/page.tsx", "settings/law/page.tsx"].map((p) => `${A_PG}/${p}`);
/** lane-A src files (brief §8 row A) — `withShared` adds the two shared files (sys/[id]/page.tsx: HR branch only · approvals: one hunk) */
export const aFiles = (withShared = false): string[] => [...new Set([...VIS5E_ALLOW.A.files, ...aSrcFiles(A_PG).filter((f) => f.endsWith("/page.tsx") && !A_NOT_PAGES.includes(f))])].filter((f) => withShared || (f !== A_SYS && f !== A_APPROVALS && f !== A_LAW /* HR VIS-5e · A ◂ mop-up: one-hunk file like the two shared ones — judged by A-S1 + A-S13 only */ && f !== A_SET /* ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ settings page: narrow lane-A file — judged by A-S1 (aSettingsPageOk) + A-S16/A-S17 only ◂ */));
/** Thai letters/marks only — "฿" (U+0E3F) is not language (money stays "฿x.00" — OQ1) */
export const A_THAI = /[ก-ฺเ-๛]/;
/** body of `function <name>(` up to the first column-0 `}` · "" when absent */
export function aBody(src: string, name: string): string { const i = src.search(new RegExp(`function\\s+${name}\\s*\\(`)); if (i < 0) return ""; const j = src.indexOf("\n}", i); return src.slice(i, j < 0 ? src.length : j + 2); }
const aBlank = (src: string, name: string) => { const b = aBody(src, name); return b ? src.replace(b, b.replace(/[^\n]/g, " ")) : src; };
/** bodies frozen by older suites (C6: hrTabs labels are compared by h2.2 S1.3 · h2.5 · h2.11 S12.1 · h3.9 S1.8 · qc-hr-roster NM-3 · priv-3 S3 sha · vis-5b S3 sha) — Thai stays there; en comes from hrTabsFor */
export const A_FROZEN_THAI: Record<string, string[]> = { [`${H}ui.tsx`]: ["hrTabs"] };
/** bodies frozen by priv-3 S3 (sha of HrOtSection = base) — its formatThaiDate cannot move without an ORACLE-EDIT · HR VIS-5e · A ◂ takeover 20 Nov: the owner keeps the leave page (new OQ6), so the OT list on the en leave page still prints Thai-format dates until priv-3 S3 is re-pinned (controller item — see notes) */
export const A_FROZEN_DATE: Record<string, string[]> = { [`${H}ui.tsx`]: ["HrOtSection"] };
/** L1 L2 L4 L5 L9 · line numbers of Thai literals in code (named exceptions blanked) */
export function aThaiLines(file: string, src: string): number[] { let c = aCode(src); for (const n of A_FROZEN_THAI[file] ?? []) c = aBlank(c, n); return c.split("\n").flatMap((l, i) => (A_THAI.test(l) ? [i + 1] : [])); }
/** L10 · Thai-only date output: formatThaiDate* / formatDateTh calls · toLocaleDateString("th-TH" · toLocaleString("th-TH", {…day|month|year|weekday…}) — times/numbers via th-TH print the same as en (ruling R5) */
export function aDateLines(file: string, src: string): number[] {
 let c = aCode(src); for (const n of A_FROZEN_DATE[file] ?? []) c = aBlank(c, n); // HR VIS-5e · A ◂
 return c.split("\n").flatMap((l, i) => (/\b(formatThaiDate|formatThaiDateTime|formatThaiDateLong|formatDateTh)\s*\(/.test(l) || /toLocaleDateString\(\s*["'`]th-TH/.test(l) || /toLocaleString\(\s*["'`]th-TH[^)]*\b(day|month|year|weekday)\b/.test(l) ? [i + 1] : []));
}
/** D11 · native date/time/month inputs left (C0 components only) */
export const aNativeLines = (src: string): number[] => aCode(src).split("\n").flatMap((l, i) => (/\btype=\{?["'`](date|time|month|datetime-local)["'`]/.test(l) ? [i + 1] : []));
/** Y1 · <ModuleTabs …/> tags without `wrap` */
export const aNoWrap = (src: string): string[] => [...aCode(src).matchAll(/<ModuleTabs\b(?:(?!\/>)[\s\S])*\/>/g)].map((m) => m[0]).filter((t) => !/\swrap(\s|=|\/)/.test(t)).map((t) => t.replace(/\s+/g, " ").slice(0, 60));
/** lane-A diff hygiene for one file: every hunk adds a line "HR VIS-5e · A … ◂" · sys/[id]/page.tsx: every hunk names the HR branch ("HR" / hr.) · module-tabs: every hunk is about `wrap` */
export function aHunkOk(file: string, hs: Hk[]): true | string {
 const i = hs.findIndex((h) => !h.added.some((l) => A_MARK.test(l)));
 if (i >= 0) return `hunk ${i + 1}/${hs.length} without "HR VIS-5e · A … ◂"`;
 if (file === A_SYS) { const j = hs.findIndex((h) => !h.added.some((l) => /"HR"|\bhr\.|\bHr[A-Z]/.test(aCode(l)))); if (j >= 0) return `sys page hunk ${j + 1} outside the HR branch`; }
 if (file === A_LAW) return aLawPageOk(hs); // HR VIS-5e · A ◂ mop-up 21 Nov
 if (file === A_SET) return aSettingsPageOk(hs); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 if (file === A_TABS) { const j = hs.findIndex((h) => !h.added.some((l) => /\bwrap\b/.test(aCode(l)))); if (j >= 0) return `module-tabs hunk ${j + 1} not in the wrap branch`; }
 return true;
}
/** OQ10 (ruling C3): one marked code hunk, additions only, link to the HR inbox (/hr/requests) + a count, no Thai literal · one extra import-only hunk tolerated (an import cannot sit inside the JSX hunk — ruling R2) */
export function aApprovalsOk(hs: Hk[]): true | string {
 if (!hs.length) return "no hunk";
 if (hs.some((h) => h.removed.length)) return "removes/changes existing lines";
 const imp = (h: Hk) => h.added.every((l) => /^\s*(import\b|$|\/\/)/.test(l)), code = hs.filter((h) => !imp(h));
 if (code.length !== 1 || hs.length > 2) return `${hs.length} hunks (${code.length} code)`;
 if (!hs.every((h) => h.added.some((l) => A_MARK.test(l)))) return "unmarked hunk";
 const body = aCode(code[0]!.added.join("\n"));
 return !/\/hr\/requests/.test(body) ? "no link to /hr/requests" : A_THAI.test(body) ? "Thai literal" : !/count|total|decidable|pending/i.test(body) ? "no count" : true;
}
/** HR VIS-5e · A ◂ OQ6 (owner ruling 20 Nov takeover — replaces the redirect): the leave page STAYS — no redirect to the request page from it, and it still renders the old leave + OT sections */
export const aLeaveStaysOk = (src: string): true | string => { const c = aCode(src); return /\b(redirect|permanentRedirect)\(\s*[`"'][^`"']*\/hr\/requests/.test(c) || /\b(redirect|permanentRedirect)\([^)\n]*requests/i.test(c) ? "redirects to the request page" : !/<HrLeaveSection\b/.test(c) ? "HrLeaveSection gone" : !/<HrOtSection\b/.test(c) ? "HrOtSection gone" : true; }; // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ OQ6 (takeover): the "ใบลา" tab (label looked up in the frozen hrTabs) still points at …/hr/leave in the list a viewer gets */
export const aLeaveTabOk = (frozen: { href: string; label: string }[], shown: { href: string; label: string }[], sid = "S"): true | string => { const want = `/app/sys/${sid}/hr/leave`, f = frozen.find((t) => t.label === "ใบลา"); return !f ? "hrTabs has no «ใบลา» tab" : f.href !== want ? `«ใบลา» → ${f.href}` : !shown.some((t) => t.href === want) ? "owner tab list has no …/hr/leave" : shown.some((t) => t.href === want && /requests/.test(t.href)) ? "leave tab → requests" : true; }; // HR VIS-5e · A ◂
/** "th value of a moved key = the old literal": normalised Thai segments of the value must occur in the old-text corpus (placeholders {x} / ${…} / JSX {…} → one gap mark) */
export const aNorm = (s: string) => s.replace(/\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "\u0001").replace(/\{[^{}]*\}/g, "\u0001").replace(/[“”]/g, '"').replace(/\s+/g, " ");
export function aOldText(value: string, corpus: string): true | string {
 const segs = aNorm(value).split("\u0001").map((s) => s.trim()).filter((s) => A_THAI.test(s));
 const miss = segs.find((s) => !corpus.includes(s));
 return !miss || `«${miss.slice(0, 40)}» not in the old text`;
}
/** owner/brief wording that is NEW Thai text (not a moved literal): OQ7 card · Y8 legend · Y9 labour-card label · Y6 select-all */
export const A_NEW_TEXT = ["ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน", "สาย / ยังไม่มา", "วันนี้", "เลือกทั้งหมด", "คำขอพนักงานรอตัดสิน {n} รายการ →"]; // HR VIS-5e · A ◂ + approvals link (controller ruling 20 Nov · en "HR requests waiting: {n} →")
/** old-text corpus at `base`: lane-A files (+ shared) · layout.tsx · systems.ts-built "ระบบ<label>" · every th message value · A_NEW_TEXT
 *  HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) A-S3: + the same text with only white space normalised — aNorm blanks every `{…}`, so a literal inside a one-line object (`{ href, label: "ลงเวลา", desc: "เข้า/ออกงาน + ประวัติ" }`, BASE ui.tsx:1060-1063) was invisible */
export function aCorpus(base: string, thBase: Record<string, unknown>): string {
 const hrLabel = /code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(aFileAt(base, "src/lib/systems.ts") ?? "")?.[1] ?? "";
 return aNorm([...aFiles(true), "src/app/app/layout.tsx"].map((f) => aFileAt(base, f) ?? "").join("\n") + `\nระบบ${hrLabel}\n` + Object.values(thBase).map(String).join("\n") + "\n" + A_NEW_TEXT.join("\n")) + "\n" + aRaw(base); // HR VIS-5e · A ◂ takeover: + raw text (object literals)
}
const aRaw = (base: string) => [...aFiles(true), "src/app/app/layout.tsx"].map((f) => aFileAt(base, f) ?? "").join("\n").replace(/[“”]/g, '"').replace(/\s+/g, " "); // HR VIS-5e · A ◂ takeover
/** controller ruling R4/R8 (20 Nov): qc-hr-vis-5b S10 is edited by the controller's oracle writer (ORACLE-EDIT (HR VIS-5e …) hunks) */
/** R4/R8 · the only sys/[id]/page.tsx lines lane A may REPLACE (old literal stays for the other modules) → hr.nav th value that must equal the old text */
export const A_SYS_OLD: { removed: string; keep: string; th: () => string }[] = [ // HR VIS-5e · A ◂
 { removed: 'desc={`ระบบ${def?.label ?? ""}`}', keep: "ระบบ${def?.label", th: () => `ระบบ${/code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(rd("src/lib/systems.ts"))?.[1] ?? "∅"}` },
 { removed: "จัดการการเชื่อมระบบ →", keep: "จัดการการเชื่อมระบบ →", th: () => "จัดการการเชื่อมระบบ →" },
];
/** R4/R8 · a sys-page hunk is the narrow L2/L3 change: marked "HR VIS-5e · A … ◂" · every removed line is one of A_SYS_OLD · every added code line names "HR" · for each removed line an added line keeps the old literal (non-HR modules) and reads an hr.nav key whose th value = the old text */
/** ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ row 14: the ONE other line lane A may replace on sys/[id]/page.tsx = the condition of the «จัดการการเชื่อมระบบ →» link, only by AND-ing `(sys.type !== "HR" || <rule>)` behind the old condition (other modules keep their link exactly) · <rule> = one identifier or one evaluate(…) call · the rule itself is judged by F-R14 (rendered viewer matrix vs the destination's own answers) ◂ */
export const A_SYS_COND = "{!isChat && unitCount > 1 && ("; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
export const aSysCondOk = (removed: string[], code: string[]): boolean => removed.length === 1 && removed[0]!.trim() === A_SYS_COND && code.length === 1 && /^\{!isChat && unitCount > 1 && \(sys\.type !== "HR" \|\| (?:[a-zA-Z_]\w*|evaluate\([\w.]+, \{[^{}]*\}\))\) && \($/.test(code[0]!); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
export function aSysLineOk(h: Hk, th: Record<string, unknown> = flat(jsonOf(TH) ?? {})): true | string {
 if (!h.added.some((l) => A_MARK.test(l))) return "unmarked";
 if (aSysCondOk(h.removed, h.added.map((l) => aCode(l).replace(/\{\s*\}/g, "").trim()).filter(Boolean))) return true; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ row 14 ◂
 const olds = h.removed.map((r) => A_SYS_OLD.find((o) => o.removed === r.trim()));
 if (!h.removed.length || olds.some((o) => !o)) return "changes a line outside the HR description / link";
 const code = h.added.map((l) => aCode(l).trim()).filter(Boolean);
 if (code.some((l) => !/"HR"/.test(l))) return "added line outside the HR branch";
 for (const o of olds) {
  const ok = code.some((l) => l.includes(o!.keep) && [...l.matchAll(/\b\w+\(\s*["'`]([\w.]+)["'`]\s*\)/g)].some((m) => (th[`hr.nav.${m[1]}`] ?? (m[1]!.startsWith("hr.nav.") ? th[m[1]!] : undefined)) === o!.th()));
  if (!ok) return `no hr.nav key with th = «${o!.th()}» next to the kept literal`;
 }
 return true;
}
/** HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) · R4/R8 make lane A KEEP the old Thai literal on the two replaced sys-page lines (other modules still print it) ⇒ older "no Thai literal on added lines" checks (vis-5b S5 · vis-5d I4) read the added line through this: inside a hunk that passes aSysLineOk the kept literals (A_SYS_OLD.keep) are removed, nothing else — any OTHER Thai on the line is still seen */
export const aSysKeep = (file: string, h: Hk, line: string, th?: Record<string, unknown>): string => (file === A_SYS && aSysLineOk(h, th) === true ? A_SYS_OLD.reduce((l, o) => l.split(o.keep).join(""), line) : line); // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) · vis-5b S6 "every hr-hub-* id in code has a VIS-5b row": an id that did not exist in `srcAtTicketBase` (the pre-VIS-5e text of the same files) and has an inventory row wo "VIS-5e" on the same page is VIS-5e's id, not a VIS-5b id without a row */
export const aNewIdRow = (id: string, page: string, rows: { page?: string; testid?: string; wo?: string }[], srcAtTicketBase: string): boolean => !srcAtTicketBase.includes(id.replace(/\*$/, "")) && rows.some((r) => r.page === page && r.wo === "VIS-5e" && r.testid === id); // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ text of `files` at the frozen VIS-5e ticket base (not merge-base: after the lanes merge, merge-base already contains the VIS-5e ids) */
export const aTicketSrc = (files: string[]): string => { const tb = pinnedBase(VIS5E_TICKET_BASE, git(["merge-base", "HEAD", "session/hr"]), "QC_VIS5E_TICKET_BASE"); return files.map((f) => aFileAt(tb, f) ?? "").join("\n"); }; // HR VIS-5e · A ◂
export const aVis5eId = (id: string, page: string, files: string[]): boolean => aNewIdRow(id, page, ((jsonOf(INV) ?? {}).rows ?? []) as Any[], aTicketSrc(files)); // HR VIS-5e · A ◂ live inputs of aNewIdRow (inventory file · sources at the ticket base)
/** HR VIS-5e · A ◂ mop-up · Y10 (brief: scope note printed twice in the labour card of a limited viewer — "print once"): static proxy, the walker's LIMITED-NOTE decides — in LaborCardView the month line `{month.partial && <span …smallGroup…}` may no longer be printed on `month.partial` alone (it repeats the note of hr-labor-note when the head count is the same) · the note block stays · the month line is not simply deleted (H4.2-FIX1 (b): a different month head count must still be told) */
export function aLaborNoteOk(body: string): true | string {
 const c = aCode(body);
 if (!/data-testid="hr-labor-note"/.test(c)) return "hr-labor-note gone";
 if (/\{\s*month\.partial\s*&&\s*<span\b/.test(c)) return "month smallGroup line still printed on month.partial alone (duplicate of the note)";
 return (c.match(/t\(\s*["'`]smallGroup["'`]/g) ?? []).length >= 3 || "month / previous-month smallGroup line deleted";
}
/** HR VIS-5e · A ◂ mop-up · VIS-5d r1 N5: the read-only LaborSettingsCard (viewer cannot edit) names its reason — a translator call with a key the BASE body did not use, placed in the read-only branch (after `) : (`) or behind `!edit &&` */
export function aRoReasonOk(body: string, baseBody: string): true | string {
 const c = aCode(body), keys = (x: string) => [...x.matchAll(/\bt\(\s*["'`]([\w.]+)["'`]/g)].map((m) => m[1]!), old = new Set(keys(aCode(baseBody)));
 const i = c.indexOf(") : ("), ro = (i < 0 ? "" : c.slice(i)) + [...c.matchAll(/\{\s*!edit\s*&&[^\n]*/g)].map((m) => m[0]).join("\n");
 const fresh = keys(ro).filter((k) => !old.has(k));
 return fresh.length > 0 || "read-only branch has no new reason text";
}
/** HR VIS-5e · A ◂ mop-up · ruling 4 (static proxy — the result line is client state after a press, not reachable by a static render): the inbox result line shows the employee NAME, never the request id — no `?? id` fallback · the names of the sent requests are kept when they are sent (the `send` body reads employeeName; the items are the viewer's own list, so no new data reaches the viewer) · the result block prints no raw `r.id` */
export function aInboxNameOk(src: string): true | string {
 const c = aCode(src);
 if (/employeeName\s*\?\?\s*(?:r\.)?id\b/.test(c)) return "name falls back to the request id";
 const i = c.search(/const\s+send\s*=/), j = i < 0 ? -1 : c.indexOf("start(", i);
 if (i < 0 || j < 0 || !/employeeName/.test(c.slice(i, j))) return "send() does not keep the names of the sent requests";
 const k = c.indexOf('data-testid="hr-inbox-result"'), blk = k < 0 ? "" : c.slice(k, k + 2400).replace(/key=\{(?:`[^`]*`|[^}]*)\}/g, "");
 return !blk ? "hr-inbox-result gone" : /\$\{\s*r\.id\s*\}|\{\s*r\.id\s*\}/.test(blk) ? "result line prints r.id" : true;
}
/** HR VIS-5e · A ▸ the lane-A section of qc-hr-vis-5e.mts (A-S1…A-S12 · A-R1…A-R3 · A-N1) — `chk` = that suite's registry · no DB (env loaded only so src/lib/env.ts parses at import) ◂ */
/** ORACLE-EDIT (HR VIS-5e · controller) 26 Nov ▸ HrOtSection (OT list on the leave page, body pinned by priv-3 S3): the ONE change lane A may make = the date output follows the page locale.
 *  Inputs = the BASE body and the current body (code only, as priv-3 reads them). Accepted iff, line by line: every line is unchanged, EXCEPT
 *   (a) a line whose base text calls formatThaiDate(ARG) and whose new text is the same line with that call replaced by formatShortDate(ARG, LOC) or dayLabel(ARG, LOC) — ARG byte-identical, LOC = the identifier declared by the locale line (b) or `await getLocale()`;
 *   (b) at most ONE added line that only reads the locale (`const <id> = await getLocale();` or `= useLocale();`).
 *  Anything else (another line, another helper, ARG changed, two locale lines, a removed line) is refused. After the builder's commit the controller pins the new body sha in V5E_OT_PIN (procedure: hr-VIS-5e-merge.md §HrOtSection) ◂ */
export const V5E_OT_PIN = "e9457428e5933eb7"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ pinned: sha16 of the built HrOtSection body (3ddea94c3 · ot-pin.mjs judge true · uiMarked true · diff = locale line 1177 + date line 1199 only) — any other body is now refused by priv-3 S3 ◂
export function aOtDateOnly(baseBody: string, nowBody: string): true | string {
 const b = baseBody.split("\n"), n = nowBody.split("\n"), locRe = /^\s*const\s+(\w+)\s*=\s*(?:await\s+getLocale\(\)|useLocale\(\))\s*;?\s*$/;
 const callArgs = (l: string, name: RegExp): { pre: string; args: string; post: string } | null => { const m = name.exec(l); if (!m) return null; let d = 0, i = m.index + m[0].length - 1; for (; i < l.length; i++) { if (l[i] === "(") d++; else if (l[i] === ")" && --d === 0) break; } return i >= l.length ? null : { pre: l.slice(0, m.index), args: l.slice(m.index + m[0].length, i), post: l.slice(i + 1) }; };
 let loc = 0, j = 0, swaps = 0; const locName = n.map((l) => locRe.exec(l)?.[1]).find(Boolean) ?? "\u0000";
 for (let i = 0; i < n.length; i++) {
  if (j < b.length && n[i] === b[j]) { j++; continue; }
  if (locRe.test(n[i]!) && !loc) { loc++; continue; }
  const o = j < b.length ? callArgs(b[j]!, /\bformatThaiDate\(/) : null, c = callArgs(n[i]!, /\b(?:formatShortDate|dayLabel)\(/);
  if (!o || !c) return `line ${i + 1} changed outside the date call: «${n[i]!.trim().slice(0, 60)}»`;
  const extra = c.args.startsWith(o.args) ? c.args.slice(o.args.length) : null;
  if (c.pre !== o.pre || c.post !== o.post || extra === null || !(/^\s*,\s*await\s+getLocale\(\)\s*$/.test(extra) || extra.replace(/^\s*,\s*/, "").trim() === locName)) return `line ${i + 1}: not formatThaiDate(ARG) → formatShortDate|dayLabel(ARG, locale)`;
  swaps++; j++;
 }
 if (j !== b.length) return `${b.length - j} base line(s) removed`;
 return swaps > 0 || (loc ? "only a locale line added" : "unchanged");
}
/** pure controls of aOtDateOnly (qc-hr-vis-5e A-N2) — names of the cases that went the wrong way */
export function aOtControls(): string[] { // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov ◂
 const B = ["export async function HrOtSection() {", " const t = await getTranslations(\"hr.ot\");", " return (", "  <b>", "   {formatThaiDate(new Date(`${x.date}T00:00:00Z`))} {OT_HHMM(x.startAt)}", "  </b>", " );", "}"].join("\n");
 const sw = (r: string, loc = " const locale = await getLocale();") => B.replace("formatThaiDate(new Date(`${x.date}T00:00:00Z`))", r).replace(" return (", `${loc}${loc ? "\n" : ""} return (`);
 const acc: [string, true | string][] = [["shortDate", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), locale)"))], ["dayLabel", aOtDateOnly(B, sw("dayLabel(new Date(`${x.date}T00:00:00Z`), locale)"))], ["inlineLocale", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), await getLocale())", ""))]];
 const ref: [string, true | string][] = [["unchanged", aOtDateOnly(B, B)], ["argChanged", aOtDateOnly(B, sw("formatShortDate(new Date(x.date), locale)"))], ["otherHelper", aOtDateOnly(B, sw("formatThaiDateLong(new Date(`${x.date}T00:00:00Z`))"))], ["noLocaleArg", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`))"))],
  ["extraLine", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), locale)").replace("  </b>", "  <i>{x.employeeId}</i>\n  </b>"))], ["otherLineChanged", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), locale)").replace("{OT_HHMM(x.startAt)}", "{x.startAt}"))], ["lineRemoved", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), locale)").replace("  </b>\n", ""))],
  ["twoLocaleLines", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), locale)", " const locale = await getLocale();\n const lc = await getLocale();"))], ["badLocaleExpr", aOtDateOnly(B, sw("formatShortDate(new Date(`${x.date}T00:00:00Z`), x.employeeName)", ""))]];
 return [...acc.filter(([, v]) => v !== true).map(([k, v]) => `refused:${k}:${v}`), ...ref.filter(([, v]) => v === true).map(([k]) => `accepted:${k}`)];
}
/** ORACLE-EDIT (HR VIS-5e · controller) 26 Nov merge ▸ lane-A ticket base = session/hr when lane A was cut (e2831c861, same pin as lane C) · env QC_VIS5E_A_BASE ◂ */
export const VIS5E_A_TICKET_BASE = "e2831c8610c29c6088ca65b2190d498ac537fc32";
export async function aRun(x: { BASE: string; chk: (id: string, ok: boolean, want: string, got: string) => void; imp: (s: string) => Promise<Any>; SUITE: string }): Promise<void> {
 const { BASE: SCOPE_BASE, chk, imp, SUITE } = x, BASE = pinnedBase(VIS5E_A_TICKET_BASE, SCOPE_BASE, "QC_VIS5E_A_BASE"), V5 = (await import("./qc-hr-vis-5-lib.mjs" as string)) as Any; // HR VIS-5e · A ◂ ORACLE-EDIT (HR VIS-5e · controller) 26 Nov merge ▸ lane-A "what changed" checks read the lane-A ticket pin (e2831c861, kept after the merge into session/hr); A-S1 scope stays on merge-base ◂
 const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok", all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true), fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
 // ui.tsx / PinField / BulkLeaveApprovals reach src/lib/env.ts (zod at import) ⇒ the same QC env loading as qc4Env (QC_ENV_FILE ??= .env.qc · never .env) — nothing is queried, no DB connection is opened
 process.env.QC_ENV_FILE ??= ".env.qc"; if (process.env.QC_ENV_FILE !== ".env") ((await import("./qc-env-guard.mjs" as string)) as Any).loadLegacyQcEnv(SUITE);
 const files: string[] = aFiles(), filesS: string[] = aFiles(true), at = (f: string) => aFileAt(BASE, f), short = (f: string) => f.replace(H, "").replace("src/app/app/sys/[id]/", "").replace("src/", "");
 const changedSrc = [...new Set([...git(["diff", "--name-only", SCOPE_BASE, "--", "src"]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", "src"]).split("\n")].filter(Boolean))]; // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov merge ▸ lane-A "what changed" checks read the lane-A ticket pin (e2831c861, kept after the merge into session/hr); A-S1 scope stays on merge-base ◂
 // A-S1 hygiene
 const s1: string[] = [];
 for (const f of filesS.filter((x) => x !== A_APPROVALS && changedSrc.includes(x))) { const v = aFileAt(SCOPE_BASE, f) === null ? "new file" : aHunkOk(f, aHunks(SCOPE_BASE, f)); if (v !== true) s1.push(`${short(f)}: ${v}`); } // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov merge ▸ lane-A "what changed" checks read the lane-A ticket pin (e2831c861, kept after the merge into session/hr); A-S1 scope stays on merge-base ◂
 for (const f of changedSrc.filter((x) => !filesS.includes(x))) if (aHunks(SCOPE_BASE, f).some((hk: Any) => hk.added.some((l: string) => /HR VIS-5e\s*·\s*A\b/.test(l)))) s1.push(`${short(f)}: lane-A claim outside lane A`); // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov merge ▸ lane-A "what changed" checks read the lane-A ticket pin (e2831c861, kept after the merge into session/hr); A-S1 scope stays on merge-base ◂
 const RT = (await import("./qc-hr-retired.mjs" as string)) as Any, retAS1 = RT.retiredAt("qc-hr-vis-5e", "A-S1"); if (retAS1) console.log(RT.retiredLine(retAS1)); /* ORACLE-EDIT (HR-SCREENFIX-1223) 23 Dec ▸ A-S1 hunk marks retired (COMMON §H.1) ◂ */
 chk("A-S1", !!retAS1 || !s1.length, "lane-A hunks marked · HR branch · wrap branch", L(s1, 4));
 // A-S2 Thai literals
 const s2 = files.flatMap((f) => { const n = aThaiLines(f, rd(f)); return n.length ? [`${short(f)}:${n.slice(0, 8).join(",")}${n.length > 8 ? `…(${n.length})` : ""}`] : []; });
 chk("A-S2", !s2.length, "no Thai literal", L(s2, 8));
 // A-S3 messages
 const thB = flat(JSON.parse(at(TH) ?? "{}")), enB = flat(JSON.parse(at(EN) ?? "{}")), thN = flat(jsonOf(TH) ?? {}), enN = flat(jsonOf(EN) ?? {});
 const blk = /^hr\.(nav|hub|inbox|legacy|life|labor)\./, newTh = Object.keys(thN).filter((k) => blk.test(k) && !(k in thB)), newEn = Object.keys(enN).filter((k) => blk.test(k) && !(k in enB));
 const corpus: string = aCorpus(BASE, thB), reworded = newTh.map((k) => [k, aOldText(String(thN[k]), corpus)] as const).filter(([, v]) => v !== true).map(([k, v]) => `${k} ${v}`);
 const s3 = { nav: Object.keys(thN).some((k) => k.startsWith("hr.nav.")) || "hr.nav absent", parity: (newTh.every((k) => k in enN) && newEn.every((k) => k in thN)) || `th-only ${newTh.filter((k) => !(k in enN)).slice(0, 2)} en-only ${newEn.filter((k) => !(k in thN)).slice(0, 2)}`,
  nonEmpty: [...newTh.map((k) => thN[k]), ...newEn.map((k) => enN[k])].every((v) => typeof v === "string" && v.trim() !== ""), enNoThai: newEn.filter((k) => A_THAI.test(String(enN[k]))).slice(0, 3).join(",") || true, oldText: !reworded.length || L(reworded, 3) };
 chk("A-S3", all(s3), "all", `${fails(s3)} new=${newTh.length}`);
 // A-S4 dates
 const s4 = files.flatMap((f) => { const n = aDateLines(f, rd(f)); return n.length ? [`${short(f)}:${n.slice(0, 6).join(",")}${n.length > 6 ? `…(${n.length})` : ""}`] : []; });
 chk("A-S4", !s4.length, "locale-aware dates only", L(s4, 8));
 // A-S5 D11 in ui.tsx (+ any lane-A file)
 const ui = rd(A_UI), uc = aCode(ui), tagWith = (tag: string, attr: RegExp) => [...uc.matchAll(new RegExp(`<${tag}\\b(?:(?!/>)[\\s\\S])*/>`, "g"))].some((m) => attr.test(m[0]));
 const s5 = { native: files.flatMap((f) => aNativeLines(rd(f)).map((n: number) => `${short(f)}:${n}`)).slice(0, 6).join(",") || true, imp: importsOf(uc).some((i) => i.spec === "./date-fields" || i.spec === "@/lib/modules/hr/date-fields"),
  from: tagWith("HrDateField", /name="fromDate"/), to: tagWith("HrDateField", /name="toDate"/), start: tagWith("HrTimeField", /name=\{`start-\$\{\w+\}`\}[\s\S]*testId=\{`hr-sched-start-\$\{\w+\}`\}|testId=\{`hr-sched-start-\$\{\w+\}`\}[\s\S]*name=\{`start-\$\{\w+\}`\}/), end: tagWith("HrTimeField", /name=\{`end-\$\{\w+\}`\}[\s\S]*testId=\{`hr-sched-end-\$\{\w+\}`\}|testId=\{`hr-sched-end-\$\{\w+\}`\}[\s\S]*name=\{`end-\$\{\w+\}`\}/) };
 chk("A-S5", all(s5), "all", fails(s5));
 // A-S6 wrap
 const s6 = files.filter((f) => f.startsWith(A_PG) || f === A_UI).flatMap((f) => aNoWrap(rd(f)).map((t: string) => `${short(f)}: ${t}`));
 chk("A-S6", !s6.length, "wrap everywhere", L(s6, 8));
 // A-S7 nav labels (C6)
 const UIM = await imp("@/lib/modules/hr/ui"), own = { role: "OWNER", unitAccess: [], permissions: {}, userId: "qc-vis5e-a" };
 const tabsAt = async (lc: "th" | "en") => { await V5.renderTree(V5.h("i", null), lc); try { return (await UIM.hrTabsFor("S", own, false)) as { href: string; label: string }[]; } catch (e) { return errText(e); } };
 const old = UIM.__err ? [] : (UIM.hrTabs("S") as { href: string; label: string }[]), tTh = UIM.__err ? UIM.__err : await tabsAt("th"), tEn = UIM.__err ? UIM.__err : await tabsAt("en");
 const navEn = new Set(Object.entries(enN).filter(([k]) => k.startsWith("hr.nav.")).map(([, v]) => String(v)));
 type Tab = { href: string; label: string }; const T1 = (typeof tTh === "string" ? [] : tTh) as Tab[], T2 = (typeof tEn === "string" ? [] : tEn) as Tab[]; // HR VIS-5e · A ◂
 const s7 = typeof tTh === "string" || typeof tEn === "string" ? { load: `${tTh}`.slice(0, 60) || `${tEn}`.slice(0, 60) } as Record<string, true | string> : {
  frozen: aCode(aBody(ui, "hrTabs")) === aCode(aBody(at(A_UI) ?? "", "hrTabs")) || "hrTabs body changed",
  th: (T1.length === old.length && T1.every((t: Tab, i: number) => t.href === old[i]!.href && t.label === old[i]!.label)) || `th=${T1.map((t: Tab) => t.label).join("/")}`,
  en: (T2.length === old.length && T2.every((t: Tab, i: number) => t.href === old[i]!.href && !A_THAI.test(t.label) && navEn.has(t.label)) && new Set(T2.map((t: Tab) => t.label)).size === T2.length) || `en=${T2.map((t: Tab) => t.label).join("/")}`,
  control: (T1.length > 0 && T1.some((t: Tab, i: number) => t.label !== T2[i]?.label)) || "th = en",
 };
 chk("A-S7", all(s7), "all", fails(s7));
 // A-S8 L2 HR description
 const sysC = aCode(rd(A_SYS)), descExpr = [...sysC.matchAll(/desc=\{([^\n]*)\}/g)].map((m) => m[1]!).join(" ¦ "), hrLabel = /code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(rd("src/lib/systems.ts"))?.[1] ?? "∅";
 const s8 = { nav: /["'`]hr\.nav["'`]|["'`]hr\.nav\./.test(sysC) || "no hr.nav translator", desc: /"HR"/.test(descExpr) || `desc=${descExpr.slice(0, 60)}`, oldText: Object.entries(thN).some(([k, v]) => k.startsWith("hr.nav.") && v === `ระบบ${hrLabel}`) || `no hr.nav th = «ระบบ${hrLabel}»` };
 const sysH = aHunks(BASE, A_SYS), rem = sysH.flatMap((x) => x.removed.map((r) => r.trim())); // HR VIS-5e · A ◂ R4/R8
 Object.assign(s8, { link: Object.entries(thN).some(([k, v]) => k.startsWith("hr.nav.") && v === "จัดการการเชื่อมระบบ →") || "no hr.nav th = «จัดการการเชื่อมระบบ →» (L3 · R8)", replaced: A_SYS_OLD.every((o) => rem.includes(o.removed)) || "desc line / link text not replaced", narrow: sysH.filter((x) => x.removed.length).map((x) => aSysLineOk(x, thN)).find((v) => v !== true) ?? true });
 chk("A-S8", all(s8), "all", fails(s8));
 // A-Y10 (mop-up 21 Nov · was info-only): the labour-card scope note is printed once · HR VIS-5e · A ◂
 const labNow = rd(A_LABOR), labBase = aFileAt(BASE, A_LABOR) ?? "", y10 = aLaborNoteOk(aBody(labNow, "LaborCardView")); // HR VIS-5e · A ◂
 chk("A-Y10", y10 === true, "note once", String(y10)); // HR VIS-5e · A ◂
 // A-S14 VIS-5d r1 N5 · read-only labour settings card names its reason · HR VIS-5e · A ◂
 const s14 = aRoReasonOk(aBody(labNow, "LaborSettingsCard"), aBody(labBase, "LaborSettingsCard")); // HR VIS-5e · A ◂
 chk("A-S14", s14 === true, "reason line in the read-only branch", String(s14)); // HR VIS-5e · A ◂
 // A-S13 ruling 1 · "As of" date on the statutory page · HR VIS-5e · A ◂
 const lawH = aHunks(BASE, A_LAW), s13 = { date: !aDateLines(A_LAW, rd(A_LAW)).length || `law page:${aDateLines(A_LAW, rd(A_LAW)).join(",")} Thai-only date`, asOf: /\bt\(\s*["'`]asOf["'`]/.test(aCode(rd(A_LAW))) || "asOf line gone", narrow: !lawH.length || aLawPageOk(lawH), thKept: thN["hr.law.asOf"] === thB["hr.law.asOf"] && enN["hr.law.asOf"] === enB["hr.law.asOf"] || "hr.law.asOf message changed" }; // HR VIS-5e · A ◂
 chk("A-S13", all(s13), "locale-aware As-of date · only that line", fails(s13)); // HR VIS-5e · A ◂
 // A-S15 ruling 4 · inbox result line shows the name · HR VIS-5e · A ◂
 const s15 = aInboxNameOk(rd(`${H}InboxBatch.tsx`)); // HR VIS-5e · A ◂
 chk("A-S15", s15 === true, "name, never the request id", String(s15)); // HR VIS-5e · A ◂
 // A-S9 OQ6 (owner ruling 20 Nov takeover): the leave page stays · HR VIS-5e · A ◂
 const leaveP = `${A_PG}/leave/page.tsx`, s9 = { page: aLeaveStaysOk(rd(leaveP)), tabTh: UIM.__err ? String(UIM.__err).slice(0, 60) : aLeaveTabOk(old, T1), tabEn: UIM.__err ? true : aLeaveTabOk(old, T2), hubCard: /\/hr\/leave`/.test(aCode(aBody(ui, "HrHub"))) || "HrHub leave card no longer links …/hr/leave" }; // HR VIS-5e · A ◂
 chk("A-S9", all(s9), "leave page kept · tab → /hr/leave · no redirect to /hr/requests", fails(s9)); // HR VIS-5e · A ◂
 // A-S10 OQ7
 const hub = aCode(aBody(ui, "HrHub")), hubB = aCode(aBody(at(A_UI) ?? "", "HrHub")), inv = ((jsonOf(INV) ?? {}).rows ?? []) as Any[];
 const cardKeys = newTh.filter((k) => String(thN[k]).includes("ติดต่อเจ้าของร้าน")), used = cardKeys.filter((k) => hub.includes(`"${k.split(".").pop()}"`) || hub.includes(k.replace(/^hr\.\w+\./, "")));
 const newIds = [...hub.matchAll(/data-testid=["']([\w-]+)["']/g)].map((m) => m[1]!).filter((id) => !hubB.includes(id));
 const s10 = { key: cardKeys.length > 0 || "no new key with «ติดต่อเจ้าของร้าน»", used: used.length > 0 || "key not used in HrHub", testid: (newIds.length > 0 && newIds.every((id) => inv.some((r) => r.testid === id && r.wo === "VIS-5e"))) || `ids=${newIds.join("/") || "none"}` };
 chk("A-S10", all(s10), "all", fails(s10));
 // A-S11 OQ10
 const s11 = aApprovalsOk(aHunks(BASE, A_APPROVALS).filter((hk: Hk) => !hk.added.some((l) => D_MARK.test(l)))); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane-D hunks of the shared page are judged by dSharedOk (vis5eOk) + D-S3, not counted here ◂
 chk("A-S11", s11 === true, "one marked hunk · link + count", String(s11));
 // A-S12 testid ↔ inventory
 const idsIn = (s: string) => [...s.matchAll(/data-testid=["']([\w-]+)["']|testId=["']([\w-]+)["']|data-testid=\{`([\w-]+)\$\{/g)].map((m) => m[1] ?? m[2] ?? `${m[3]}*`);
 const addIds = filesS.flatMap((f) => (at(f) === null ? [] : aHunks(BASE, f).filter((hk: Any) => !(f === A_APPROVALS && hk.added.some((l: string) => D_MARK.test(l)))).flatMap((hk: Any) => idsIn(aCode(hk.added.join("\n")))))); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane-D hunks of /app/approvals: the page is outside the fitness-hr F16.8 roots (a row there = «row without code») — the flash id is pinned by D-S3 instead ◂
 const noRow = [...new Set(addIds)].filter((id) => id !== "hr-people-restore-end-*" /* ORACLE-EDIT (HR-SCREENFIX-1223) 23 Dec: this id has its own inventory row (B5) ◂ */ && !inv.some((r) => r.wo === "VIS-5e" && (r.testid === id || (id.endsWith("*") && r.testid.startsWith(id.slice(0, -1))))) && !idsIn(filesS.map((f) => at(f) ?? "").join("\n")).includes(id));
 const baseSrc = filesS.map((f) => aCode(at(f) ?? "")).join("\n"), nowSrc = filesS.map((f) => aCode(rd(f))).join("\n"), invB = ((JSON.parse(at(INV) ?? "{}").rows ?? []) as Any[]);
 const gone = [...new Set(invB.map((r) => String(r.testid).replace(/\*$/, "")).filter((id) => id.length > 6 && baseSrc.includes(id) && !nowSrc.includes(id)))];
 chk("A-S12", !noRow.length && !gone.length, "rows for new ids · base ids kept", `noRow=${L(noRow, 4)} gone=${L(gone, 4)}`);
 // A-R1 InboxBatch
 const IB = await imp("@/lib/modules/hr/InboxBatch"), lv = (id: string, from: string) => ({ id, type: "LEAVE", employeeId: `e-${id}`, employeeName: `Somchai ${id}`, unitId: null, createdAt: "2026-11-14T03:00:00.000Z", ageDays: 1, canDecide: true, blocker: null, batchable: true,
  detail: { category: "SICK", days: "1", fromDate: from, halfDay: null, hours: null, needsAttachment: false, policyName: null, toDate: from, reason: null }, impact: { balance: null, duty: null, othersOff: [] } });
 const adj = { id: "adj1", type: "ADJUSTMENT", employeeId: "e-adj", employeeName: "Mint Adj", unitId: null, createdAt: "2026-11-14T03:00:00.000Z", ageDays: 0, canDecide: true, blocker: null, batchable: false, detail: { amountSatang: 15000, consent: null, kind: "BONUS", note: null, periodKey: "2026-11", source: "MANUAL" }, impact: { targetPeriod: "2026-11" } };
 const items = [lv("l1", "2026-11-14"), lv("l2", "2026-12-01"), adj], ib = async (lc: "th" | "en", sel: boolean) => (IB.__err ? { html: "", err: IB.__err } : await V5.renderTree(V5.h(IB.default, { systemId: "S", items, selectable: sel }), lc));
 const reason = (html: string, el: string) => { const d = V5.attrOf(el, "aria-describedby"), t = V5.attrOf(el, "title"); return !!t.trim() || (!!d && d.split(/\s+/).every((x: string) => { const m = new RegExp(`<(\\w+)\\b[^>]*\\sid="${x}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html); return !!m && V5.textOfHtml(m[2]!) !== ""; })); };
 const r1: Record<string, true | string> = {};
 for (const sel of [false, true]) {
  const en = await ib("en", sel), th = await ib("th", sel), tag = sel ? "hub" : "req";
  r1[`${tag}En`] = en.err || th.err || (!A_THAI.test(V5.textOfHtml(en.html)) && !en.html.includes("‹MISSING")) || `en Thai «${(V5.textOfHtml(en.html).match(/\S*[ก-ฺเ-๛]+\S*/g) ?? []).slice(0, 3).join(" ")}»`;
  r1[`${tag}ThCtl`] = /14\s*พ\.ย\./.test(V5.textOfHtml(th.html)) || "th date absent";
  const chk1 = V5.elOf(th.html, "hr-inbox-check-adj1"); r1[`${tag}AdjCheck`] = !chk1 || !/\sdisabled=/.test(chk1) || reason(th.html, chk1) || "disabled without reason";
  if (sel) { const bar = V5.elOf(th.html, "hr-inbox-batch"), lab = /<label\b[\s\S]*?<\/label>/.exec(bar)?.[0] ?? "", want = String(thN["hr.inbox.batch.selectAll"] ?? "∅");
   r1.y6 = V5.textOfHtml(lab).includes(want) || `label «${V5.textOfHtml(lab)}»`;
   r1.barReason = ["hr-inbox-batch-approve", "hr-inbox-batch-reject"].every((id) => { const e = V5.elOf(th.html, id); return !!e && (!/\sdisabled=/.test(e) || reason(th.html, e)); }) || "bar button without reason"; }
 }
 chk("A-R1", all(r1), "all", fails(r1));
 // A-R2 PinField
 const PF = await imp("@/lib/modules/hr/PinField"), pin = async (lc: "th" | "en", hasPin: boolean) => (PF.__err ? { html: "", err: PF.__err } : await V5.renderTree(V5.h(PF.default, { systemId: "S", employeeId: "E", hasPin }), lc));
 const p0 = { th: await pin("th", false), en: await pin("en", false) }, p1 = { th: await pin("th", true), en: await pin("en", true) }, all2 = (r: Any) => `${r.html} ${V5.unent(r.html)}`;
 const r2 = { err: [p0.th, p0.en, p1.th, p1.en].map((r) => r.err).filter(Boolean).join(";").slice(0, 60) || true, en: (!A_THAI.test(V5.unent(p0.en.html) + V5.unent(p1.en.html)) && !/‹MISSING/.test(p0.en.html + p1.en.html)) || "en has Thai/missing",
  th: ["PIN ลงเวลาเอง (4-6 หลัก)", "เช่น 1234", "บันทึก PIN"].every((s) => all2(p0.th).includes(s)) && all2(p1.th).includes("ตั้งไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน") || "th ≠ old literals" };
 chk("A-R2", all(r2), "all", fails(r2));
 // A-R3 BulkLeaveApprovals
 const BL = await imp("@/lib/modules/hr/BulkLeaveApprovals"), bl = async (lc: "th" | "en") => (BL.__err ? { html: "", err: BL.__err } : await V5.renderTree(V5.h(BL.default, { systemId: "S", items: [{ id: "l1", label: "Somchai · Sick", meta: "1 day" }] }), lc));
 const b0 = { th: await bl("th"), en: await bl("en") }, btns = [...b0.th.html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]).filter((b) => /\sdisabled=/.test(b));
 const r3 = { err: b0.th.err || b0.en.err || true, en: (!A_THAI.test(V5.textOfHtml(b0.en.html)) && !/‹MISSING/.test(b0.en.html)) || "en has Thai/missing", th: ["เลือกทั้งหมด (0/1)", "อนุมัติที่เลือก (0)", "ไม่อนุมัติที่เลือก (0)"].every((s) => V5.textOfHtml(b0.th.html).includes(s)) || "th ≠ old literals",
  reason: (btns.length > 0 && btns.every((b) => reason(b0.th.html, b))) || `disabled=${btns.length} without reason` };
 chk("A-R3", all(r3), "all", fails(r3));
 // A-N1 synthetic negative controls (each REFUSED) + accept cases (not vacuous)
 const hk = (added: string[], removed: string[] = []) => ({ added, removed }), M = "// HR VIS-5e · A ◂";
 const thX = { "hr.nav.desc": "ระบบพนักงาน HR", "hr.nav.links": "จัดการการเชื่อมระบบ →", "hr.nav.bad": "ระบบ HR" }, oldD = 'desc={`ระบบ${def?.label ?? ""}`}', goodD = 'desc={sys.type === "HR" && tNav ? tNav("desc") : `ระบบ${def?.label ?? ""}`}'; // HR VIS-5e · A ◂ R4/R8 controls
 const refuse: [string, boolean][] = [
  ["thai", aThaiLines("x.tsx", `const a = "ทดสอบ";`).length === 1], ["jsxThai", aThaiLines("x.tsx", `<p>\n  ทดสอบ\n</p>`).length === 1], ["date", aDateLines("x.tsx", "x = formatThaiDate(d);").length === 1], ["thDate", aDateLines("x.tsx", `d.toLocaleDateString("th-TH", { timeZone: "UTC" })`).length === 1],
  ["thMonth", aDateLines("x.tsx", `d.toLocaleString("th-TH", { month: "short" })`).length === 1], ["otOutsideBody", aDateLines(A_UI, `function HrOtSectionX() {\n formatThaiDate(d)\n}\n`).length === 1], ["native", aNativeLines(`<input type="date" name="a" />`).length === 1], ["nowrap", aNoWrap(`<ModuleTabs items={t} />`).length === 1],
  ["unmarked", aHunkOk(`${H}hub-ui.tsx`, [hk([`x ${M}`]), hk(["y"])]) !== true], ["laneB", aHunkOk(`${H}hub-ui.tsx`, [hk(["x // HR VIS-5e · B ◂"])]) !== true], ["sysNonHr", aHunkOk(A_SYS, [hk([`<Foo /> ${M}`])]) !== true], ["tabsNonWrap", aHunkOk(A_TABS, [hk([`const a = 1; ${M}`])]) !== true],
  ["appr0", aApprovalsOk([]) !== true], ["appr2", aApprovalsOk([hk([`<a href="/hr/requests">{n}</a> ${M}`]), hk([`<b>{count}</b> ${M}`])]) !== true], ["apprRemove", aApprovalsOk([hk([`<a href={"/hr/requests"}>{count}</a> ${M}`], ["old"])]) !== true],
  ["apprNoLink", aApprovalsOk([hk([`<span>{count}</span> ${M}`])]) !== true], ["apprThai", aApprovalsOk([hk([`<a href={"/hr/requests"}>คำขอ {count}</a> ${M}`])]) !== true], ["leaveRedirect", aLeaveStaysOk("export default async function P() { redirect(`/app/sys/${id}/hr/requests`); return <><HrLeaveSection systemId={id} /><HrOtSection systemId={id} /></>; }") !== true], // HR VIS-5e · A ◂ OQ6 takeover
  ["leaveRedirectVar", aLeaveStaysOk("permanentRedirect(requestsHref); <HrLeaveSection systemId={id} /><HrOtSection systemId={id} />") !== true], ["leaveNoSection", aLeaveStaysOk("export default function P() { return <HrOtSection systemId={id} />; }") !== true], ["leaveNoOt", aLeaveStaysOk("export default function P() { return <HrLeaveSection systemId={id} />; }") !== true], // HR VIS-5e · A ◂
  ["leaveTabMoved", aLeaveTabOk([{ href: "/app/sys/S/hr/requests", label: "ใบลา" }], [{ href: "/app/sys/S/hr/requests", label: "Leave" }]) !== true], ["leaveTabHidden", aLeaveTabOk([{ href: "/app/sys/S/hr/leave", label: "ใบลา" }], [{ href: "/app/sys/S/hr/requests", label: "Requests" }]) !== true], ["leaveTabGone", aLeaveTabOk([{ href: "/app/sys/S/hr/requests", label: "คำขอ" }], []) !== true], // HR VIS-5e · A ◂
  ["objLiteralReworded", aOldText("เข้า/ออกงาน และ ประวัติ", `desc: "เข้า/ออกงาน + ประวัติ" }`) !== true], ["sysKeepExtraThai", /[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([`${goodD} ${M}`], [oldD]), `${goodD} + "ทดสอบ"`, thX))], ["sysKeepBadHunk", /[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([goodD], [oldD]), goodD, thX))], ["sysKeepOtherFile", /[ก-ฺเ-๛]/.test(aSysKeep(A_UI, hk([`${goodD} ${M}`], [oldD]), goodD, thX))], // HR VIS-5e · A ◂ takeover
  ["idOldAtBase", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5e" }], `data-testid="hr-hub-x"`)], ["idNoRow", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5b" }], "")], ["idOtherPage", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/other", testid: "hr-hub-x", wo: "VIS-5e" }], "")], // HR VIS-5e · A ◂ takeover ["reworded", aOldText("ใบลารออนุมัติแล้ว {n}", aNorm("ใบลารออนุมัติ (${pending.length})")) !== true],
 ];
 const accept: [string, boolean][] = [
  ["comment", aThaiLines("x.tsx", `// ทดสอบ\n/** ทดสอบ\n * ทดสอบ */\n{/* ทดสอบ */}\nconst b = "฿1";`).length === 0], ["hrTabsFrozen", aThaiLines(A_UI, `export function hrTabs(s: string) {\n  return [{ label: "ภาพรวม" }];\n}\n`).length === 0],
  ["thNumber", aDateLines("x.tsx", `n.toLocaleString("th-TH", { maximumFractionDigits: 2 })`).length === 0], ["otBody", aDateLines(A_UI, `export async function HrOtSection() {\n formatThaiDate(d)\n}\n`).length === 0], ["wrap", aNoWrap(`<ModuleTabs items={t} wrap />`).length === 0],
  ["marked", aHunkOk(`${H}hub-ui.tsx`, [hk([`x ${M}`], ["old"])]) === true], ["sysHr", aHunkOk(A_SYS, [hk([`desc={sys.type === "HR" ? tNav("desc") : d} ${M}`], ["old"])]) === true],
  ["appr1", aApprovalsOk([hk([`import { x } from "@/lib/modules/hr/inbox"; ${M}`]), hk([`{hrCount > 0 && <a href={\`/app/sys/\${s}/hr/requests\`}>{t("x", { n: hrCount })}</a>} ${M}`])]) === true],
  ["leaveOk", aLeaveStaysOk("export default async function P({ params }) { const { id } = await params; if (!sys) notFound(); return <><HrLeaveSection systemId={id} /><HrOtSection systemId={id} /></>; }") === true], ["leaveTabOk", aLeaveTabOk([{ href: "/app/sys/S/hr/leave", label: "ใบลา" }], [{ href: "/app/sys/S/hr/leave", label: "Leave" }]) === true], // HR VIS-5e · A ◂ OQ6 takeover
  ["objLiteral", aOldText("เข้า/ออกงาน + ประวัติ", `{ href: x, label: "ลงเวลา", desc: "เข้า/ออกงาน + ประวัติ" }`) === true], ["sysKeep", !/[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([`${goodD} ${M}`], [oldD]), goodD, thX))], ["idNew", aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5e" }], "hr-hub-y")], // HR VIS-5e · A ◂ takeover ["oldText", aOldText("{n} รออนุมัติ", aNorm("value: `${pending.length} รออนุมัติ`,")) === true],
 ];
 refuse.push(["sysUnmarked", aSysLineOk(hk([goodD], [oldD]), thX) !== true], ["sysOtherLine", aSysLineOk(hk([`{!isChat && sys.type !== "HR" && ( ${M}`], ["{!isChat && ("]), thX) !== true], ["sysWrongKey", aSysLineOk(hk([goodD.replace('"desc"', '"bad"') + ` ${M}`], [oldD]), thX) !== true],
  ["sysDropsOld", aSysLineOk(hk([`desc={sys.type === "HR" ? tNav("desc") : ""} ${M}`], [oldD]), thX) !== true], ["sysNonHrAdd", aSysLineOk(hk([`${goodD} ${M}`, "const x = 1;"], [oldD]), thX) !== true]);
 const cond = (x: string) => aSysLineOk(hk([`${x} ${M}`], ["      {!isChat && unitCount > 1 && ("]), thX); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ row 14 ◂
 refuse.push(["condHidesHr", cond('{!isChat && unitCount > 1 && sys.type !== "HR" && (') !== true], ["condAllModules", cond("{!isChat && unitCount > 1 && canLink && (") !== true], ["condUnits", cond('{!isChat && unitCount > 2 && (sys.type !== "HR" || canLink) && (') !== true], ["condNoUnits", cond('{!isChat && (sys.type !== "HR" || canLink) && (') !== true], ["condOtherType", cond('{!isChat && unitCount > 1 && (sys.type !== "POS" || canLink) && (') !== true], ["condExtra", aSysLineOk(hk([`{!isChat && unitCount > 1 && (sys.type !== "HR" || canLink) && ( ${M}`, 'const y = "HR";'], [A_SYS_COND]), thX) !== true], ["condTwoOld", aSysLineOk(hk([`{!isChat && unitCount > 1 && (sys.type !== "HR" || canLink) && ( ${M}`], [A_SYS_COND, "<Link"]), thX) !== true]); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 accept.push(["condVar", cond('{!isChat && unitCount > 1 && (sys.type !== "HR" || canLink) && (') === true], ["condEval", cond('{!isChat && unitCount > 1 && (sys.type !== "HR" || evaluate(m, { module: "systems", action: "systems.link.create" })) && (') === true]); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 accept.push(["sysDesc", aSysLineOk(hk([`${goodD} ${M}`], [oldD]), thX) === true], ["sysLink", aSysLineOk(hk([`{sys.type === "HR" && tNav ? tNav("links") : "จัดการการเชื่อมระบบ →"} ${M}`], ["          จัดการการเชื่อมระบบ →"]), thX) === true]);
 { const lw = '          {allBranches ? "" : ` · ${t("sharedBranch")}`} · {t("asOf", { day: formatThaiDate(`${view.onDay}T00:00:00+07:00`) })}', lwNew = `          {allBranches ? "" : \` · \${t("sharedBranch")}\`} · {t("asOf", { day: dayLabel(view.onDay, locale) })} {/* HR VIS-5e · A ◂ */}`, imp0 = 'import { formatThaiDate, thaiDateKey } from "@/lib/ui/date";', imp1 = `import { thaiDateKey } from "@/lib/ui/date"; ${M}`; // HR VIS-5e · A ◂ mop-up 21 Nov controls
  const lab = (x: string) => `function LaborCardView() {\n const notes = [t("estimateNote"), ...(m.partial ? [t("smallGroup", { n: 1 })] : [])];\n return (<section>\n ${x}\n {month.prev.partial && <span>{t("smallGroup", { n: 2 })}</span>}\n <div data-testid="hr-labor-note" role="note">{notes}</div></section>);\n}\n`, ro0 = 'function LaborSettingsCard() {\n return (<section>{t("settingsDesc")}{edit ? (<form>{t("save")}</form>) : (<dl>{t("targetLabel")}</dl>)}</section>);\n}\n';
  const ib = (name: string, sendBody: string, li: string) => `const nameOf = (id: string) => ${name};\nconst send = (ids: string[]) => { ${sendBody} start(async () => {}); };\nreturn (<div data-testid="hr-inbox-result"><li key={\`\${r.type}:\${r.id}\`}>${li}</li></div>);`;
  refuse.push(["lawUnmarked", aLawPageOk([hk([lwNew.replace(/ \{\/\*.*$/, "")], [lw])]) !== true], ["lawOtherLine", aLawPageOk([hk([lwNew], [lw]), hk([`<p>{t("howPicked")}</p> ${M}`], ["<p>x</p>"])]) !== true], ["lawExtraAdd", aLawPageOk([hk([lwNew, `const x = 1; ${M}`], [lw])]) !== true], ["lawNoAsOf", aLawPageOk([hk([imp1], [imp0])]) !== true], ["lawTwice", aLawPageOk([hk([lwNew], [lw]), hk([lwNew], [])]) !== true],
   ["lawThaiDate", aDateLines(A_LAW, lw).length === 1], ["y10Base", aLaborNoteOk(lab('{month.partial && <span>{t("smallGroup", { n: 3 })}</span>}')) !== true], ["y10Deleted", aLaborNoteOk(lab("")) !== true], ["y10NoNote", aLaborNoteOk(lab("{same ? null : <span>{t(\"smallGroup\", { n: 3 })}</span>}").replace("hr-labor-note", "x")) !== true],
   ["roBase", aRoReasonOk(ro0, ro0) !== true], ["roInEditBranch", aRoReasonOk(ro0.replace('{t("save")}', '{t("save")}{t("roNote")}'), ro0) !== true], ["roOldKey", aRoReasonOk(ro0.replace("<dl>", '<dl>{t("settingsDesc")}'), ro0) !== true],
   ["ibBase", aInboxNameOk(ib("byId.get(id)?.employeeName ?? id", "", "{nameOf(r.id)}")) !== true], ["ibBlank", aInboxNameOk(ib('byId.get(id)?.employeeName ?? ""', "", "{nameOf(r.id)}")) !== true], ["ibRawId", aInboxNameOk(ib('names.current.get(id) ?? "—"', "for (const x of list) names.current.set(x.id, x.employeeName);", "{`${nameOf(r.id)} ${r.id}`}")) !== true]);
  accept.push(["lawOk", aLawPageOk([hk([imp1], [imp0]), hk([lwNew], [lw])]) === true], ["lawOkOneHunk", aLawPageOk([hk([lwNew], [lw])]) === true], ["lawDateOk", aDateLines(A_LAW, lwNew).length === 0], ["y10Ok", aLaborNoteOk(lab('{month.partial && !(m.partial && m.excludedHeadcount === month.excludedHeadcount) && <span>{t("smallGroup", { n: 3 })}</span>}')) === true],
   ["roOk", aRoReasonOk(ro0.replace("<dl>", '<p>{t("roNote")}</p><dl>'), ro0) === true], ["roOkGuard", aRoReasonOk(ro0.replace("</section>", '{!edit && <p>{t("roNote")}</p>}</section>'), ro0) === true], ["ibOk", aInboxNameOk(ib('names.current.get(id) ?? byId.get(id)?.employeeName ?? "—"', "for (const x of list) names.current.set(x.id, x.employeeName);", "{nameOf(r.id)}")) === true]); }
 const nBad = [...refuse.filter(([, ok]) => !ok).map(([n]) => `accepted:${n}`), ...accept.filter(([, ok]) => !ok).map(([n]) => `refused:${n}`)];
 chk("A-N1", !nBad.length, `${refuse.length} refused · ${accept.length} accepted`, L(nBad, 6));
 await ((await import("./qc-hr-vis-5e-aset-lib.mjs" as string)) as Any).aSetRun(chk, BASE); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ settings page (A-S16 · A-S17 · A-N3) — body in qc-hr-vis-5e-aset-lib.mts (60 KB cap) ◂
}
