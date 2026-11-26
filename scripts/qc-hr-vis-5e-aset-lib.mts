// QC HR VIS-5e · lane A addendum — hr/settings/page.tsx (VIS-5d page) D11 swaps + holiday dates / B.E. year follow the page locale · ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
//   called from aRun (qc-hr-vis-5e-a-lib.mts) · defs A_SET_DEFS are registered by qc-hr-vis-5e.mts · pure + static (no DB)
import { mkdtempSync, writeFileSync, rmSync } from "node:fs"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { rd, fileAt as aFileAt } from "./qc-hr-lib.mjs";
import { A_SET, aSettingsPageOk, aCode, aHunks, type Hk } from "./qc-hr-vis-5e-lib.mjs";
// ═════════════ ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane A — settings/page.tsx (VIS-5d page) D11 swaps + holiday dates / B.E. year follow the page locale ◂ ═════════════
const aDef = (id: string, g: string, sev: "CRITICAL" | "MAJOR", base: "RED" | "GREEN", t: string) => [id, g, sev, base, t] as const;
export const A_SET_DEFS = [ // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 aDef("A-S16", "D11 settings page (ruling 27 Nov)", "MAJOR", "RED", "[static] hr/settings/page.tsx: no native type=date|time|month|datetime-local left · shift start/end = <HrTimeField name=start|end required testId=hr-settings-shift-start|end> · holiday date = <HrDateField name=date required testId=hr-settings-holiday-date> · imports ./date-fields · every hunk of the page vs the lane-A pin accepted by aSettingsPageOk (= the two ruled kinds only)"),
 aDef("A-S17", "L10 settings page (ruling 27 Nov)", "MAJOR", "RED", "[static] hr/settings/page.tsx: the holiday list date is formatShortDate/dayLabel(h.date, <page locale>) (no formatThaiDate call left) · every `year + 543` (card title «วันหยุด 2569» · preset button) sits in a page-locale ternary (en → year) · one `const <id> = await getLocale()`"),
 aDef("A-N3", "settings page · neg controls", "CRITICAL", "GREEN", "[pure] [control] aSettingsPageOk: the realistic patch on the real BASE page (3 swaps · date line · 2 year lines · locale line · imports) accepted, and 22 synthetic hunks that must be refused (unmarked · other lane · name/required/testId changed · extra prop · two elements · swap twice · other native input · other line · wrong date arg · other year expression · other locale var · two locale lines · import of another module …) refused"),
];
/** the realistic builder patch on a page text (pure — used by A-N3 and by the notes) */
export function aSetPatch(src: string, mk = " {/* HR VIS-5e · A ◂ */}"): string { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 return src
  .replace('import { formatThaiDate, thaiDateKey } from "@/lib/ui/date";', `import { formatShortDate, thaiDateKey } from "@/lib/ui/date"; // HR VIS-5e · A ◂\nimport { HrDateField, HrTimeField } from "@/lib/modules/hr/date-fields"; // HR VIS-5e · A ◂\nimport { getLocale } from "next-intl/server"; // HR VIS-5e · A ◂`)
  .replace('<input name="start" type="time" required className="input min-h-[44px]" data-testid="hr-settings-shift-start" />', `<HrTimeField name="start" required className="input min-h-[44px]" testId="hr-settings-shift-start" />${mk}`)
  .replace('<input name="end" type="time" required className="input min-h-[44px]" data-testid="hr-settings-shift-end" />', `<HrTimeField name="end" required testId="hr-settings-shift-end" label={t("shifts.end")} />${mk}`)
  .replace('<input name="date" type="date" required className="input min-h-[44px]" data-testid="hr-settings-holiday-date" />', `<HrDateField name="date" required className="input min-h-[44px]" testId="hr-settings-holiday-date" />${mk}`)
  .replace("{formatThaiDate(h.date)}</span>", `{formatShortDate(h.date, locale)}</span>${mk}`)
  .replace("title={`${t(\"holidays.title\")} ${year + 543}`}", `title={\`\${t("holidays.title")} \${locale === "en" ? year : year + 543}\`} // HR VIS-5e · A ◂`)
  .replace('{t("holidays.presetApply", { year: year + 543 })}', `{t("holidays.presetApply", { year: locale === "en" ? year : year + 543 })}${mk}`)
  .replace(/(\n  const \[shifts, policies, holidays, units\] = )/, `\n  const locale = await getLocale(); // HR VIS-5e · A ◂$1`);
}
/** -U0 hunks between two in-memory texts (git diff --no-index on two files under the OS temp dir, removed right after) */
function aTextHunks(a: string, b: string): Hk[] {
 const d = mkdtempSync(join(tmpdir(), "qc-v5e-aset-")), fa = join(d, "a.tsx"), fb = join(d, "b.tsx");
 try { writeFileSync(fa, a); writeFileSync(fb, b); let out = ""; try { out = execFileSync("git", ["diff", "--no-index", "-U0", fa, fb], { encoding: "utf8" }); } catch (e) { out = String((e as { stdout?: string }).stdout ?? ""); }
  const hs: Hk[] = []; for (const l of out.split("\n")) { if (l.startsWith("@@")) hs.push({ added: [], removed: [] }); else if (hs.length && l.startsWith("+") && !l.startsWith("+++")) hs.at(-1)!.added.push(l.slice(1)); else if (hs.length && l.startsWith("-") && !l.startsWith("---")) hs.at(-1)!.removed.push(l.slice(1)); } return hs;
 } finally { rmSync(d, { recursive: true, force: true }); }
}
export async function aSetRun(chk: (id: string, ok: boolean, want: string, got: string) => void, BASE: string): Promise<void> { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const now = rd(A_SET), was = aFileAt(BASE, A_SET) ?? "", code = aCode(now), L = (xs: string[]) => xs.slice(0, 6).join(" | ") || "ok";
 // A-S16
 const nat = [...code.matchAll(/<input\b[^>]*\btype=["'{`]*(date|time|month|datetime-local)\b[^>]*>/g)].map((m) => (/data-testid="([^"]+)"/.exec(m[0])?.[1] ?? m[1]!));
 const want: [string, string, string][] = [["HrTimeField", "start", "hr-settings-shift-start"], ["HrTimeField", "end", "hr-settings-shift-end"], ["HrDateField", "date", "hr-settings-holiday-date"]];
 const miss = want.filter(([c, n, id]) => !new RegExp(`<${c}\\b(?=[^>]*\\bname="${n}")(?=[^>]*\\brequired\\b)(?=[^>]*\\btestId="${id}")[^>]*/>`).test(code)).map(([, , id]) => id);
 const hs = aHunks(BASE, A_SET), jv = hs.length ? aSettingsPageOk(hs) : "page unchanged since the lane-A pin";
 const s16 = { native: !nat.length || `left=${nat.join(",")}`, fields: !miss.length || `missing=${miss.join(",")}`, imp: /from\s+["']@\/lib\/modules\/hr\/date-fields["']/.test(code) || "no date-fields import", judge: jv };
 chk("A-S16", Object.values(s16).every((v) => v === true), "no native input · 3 C0 fields · ruled hunks only", Object.entries(s16).filter(([, v]) => v !== true).map(([k, v]) => `${k}:${v}`).join(" · ") || "all");
 // A-S17
 const loc = /\bconst\s+(\w+)\s*=\s*await\s+getLocale\(\)/.exec(code)?.[1] ?? "", y = [...code.matchAll(/year \+ 543/g)].length, yT = loc ? [...code.matchAll(new RegExp(`${loc} === "en" \\? year : year \\+ 543|${loc} === "th" \\? year \\+ 543 : year`, "g"))].length : 0;
 const s17 = { locale: !!loc || "no getLocale line", thaiDate: !/\bformatThaiDate\(/.test(code) || "formatThaiDate( still called", holidayDate: (!!loc && new RegExp(`(formatShortDate|dayLabel)\\(h\\.date, ?${loc}\\)`).test(code)) || "holiday date not locale-aware", year: (y > 0 && y === yT) || `year+543 ${y} · in locale ternary ${yT}` };
 chk("A-S17", Object.values(s17).every((v) => v === true), "date + year follow the page locale", Object.entries(s17).filter(([, v]) => v !== true).map(([k, v]) => `${k}:${v}`).join(" · ") || "all");
 // A-N3
 const M = " {/* HR VIS-5e · A ◂ */}", hk = (added: string[], removed: string[] = []): Hk => ({ added, removed });
 const st = '            <input name="start" type="time" required className="input min-h-[44px]" data-testid="hr-settings-shift-start" />', dt = '                <span className="text-sm tabular-nums">{formatThaiDate(h.date)}</span>{/* HR VIS-5d ▸ date · name · kind · branch as columns ◂ */}';
 const swap = (x: string) => hk([`            ${x}${M}`], [st]), lc = hk([`  const locale = await getLocale(); // HR VIS-5e · A ◂`]);
 const realOk = was ? aSettingsPageOk(aTextHunks(was, aSetPatch(was))) : "no base page", realExtra = was ? aSettingsPageOk(aTextHunks(was, aSetPatch(was).replace('maxLength={60} className="input min-h-[44px]" data-testid="hr-settings-shift-name"', 'maxLength={80} className="input min-h-[44px]" data-testid="hr-settings-shift-name" /* HR VIS-5e · A ◂ */'))) : true;
 const acc: [string, true | string][] = [["real", realOk], ["swapStart", aSettingsPageOk([swap('<HrTimeField name="start" required testId="hr-settings-shift-start" />')])], ["swapLabel", aSettingsPageOk([swap('<HrTimeField testId="hr-settings-shift-start" name="start" label={t("shifts.start")} required />')])],
  ["date", aSettingsPageOk([lc, hk([dt.replace("formatThaiDate(h.date)", "formatShortDate(h.date, locale)") + M], [dt])])], ["dayLabel", aSettingsPageOk([lc, hk([dt.replace("formatThaiDate(h.date)", "dayLabel(h.date, locale)") + M], [dt])])],
  ["yearTh", aSettingsPageOk([lc, hk([`  {t("holidays.presetApply", { year: locale === "th" ? year + 543 : year })}${M}`], ['  {t("holidays.presetApply", { year: year + 543 })}'])])], ["importOnly", aSettingsPageOk([hk([`import { HrTimeField } from "@/lib/modules/hr/date-fields"; // HR VIS-5e · A ◂`])])]];
 const ref: [string, true | string][] = [["none", aSettingsPageOk([])], ["realExtraLine", realExtra], ["unmarked", aSettingsPageOk([hk(['            <HrTimeField name="start" required testId="hr-settings-shift-start" />'], [st])])], ["laneB", aSettingsPageOk([hk([`            <HrTimeField name="start" required testId="hr-settings-shift-start" /> {/* HR VIS-5e · B ◂ */}`], [st])])],
  ["nameChanged", aSettingsPageOk([swap('<HrTimeField name="startAt" required testId="hr-settings-shift-start" />')])], ["requiredDropped", aSettingsPageOk([swap('<HrTimeField name="start" testId="hr-settings-shift-start" />')])], ["testIdChanged", aSettingsPageOk([swap('<HrTimeField name="start" required testId="hr-settings-start" />')])],
  ["extraProp", aSettingsPageOk([swap('<HrTimeField name="start" required step={900} testId="hr-settings-shift-start" />')])], ["dateComp", aSettingsPageOk([swap('<HrDateField name="start" required testId="hr-settings-shift-start" />')])], ["twoEls", aSettingsPageOk([swap('<HrTimeField name="start" required testId="hr-settings-shift-start" /><input name="x" />')])],
  ["swapTwice", aSettingsPageOk([swap('<HrTimeField name="start" required testId="hr-settings-shift-start" />'), swap('<HrTimeField name="start" required testId="hr-settings-shift-start" />')])], ["otherNative", aSettingsPageOk([hk([`<HrTimeField name="x" testId="y" />${M}`], ['<input name="breakAt" type="time" data-testid="hr-x" />'])])],
  ["otherLine", aSettingsPageOk([hk([`<h2>{t("x")}</h2>${M}`], ["<h2>{t(\"y\")}</h2>"])])], ["dateWrongArg", aSettingsPageOk([lc, hk([dt.replace("formatThaiDate(h.date)", "formatShortDate(h.createdAt, locale)") + M], [dt])])], ["dateNoLocale", aSettingsPageOk([hk([dt.replace("formatThaiDate(h.date)", "formatShortDate(h.date, locale)") + M], [dt])])],
  ["dateOtherFn", aSettingsPageOk([lc, hk([dt.replace("formatThaiDate(h.date)", "formatThaiDateLong(h.date)") + M], [dt])])], ["yearOther", aSettingsPageOk([lc, hk([`  {t("holidays.presetApply", { year: year + 542 })}${M}`], ['  {t("holidays.presetApply", { year: year + 543 })}'])])], ["yearAlways", aSettingsPageOk([lc, hk([`  {t("holidays.presetApply", { year })}${M}`], ['  {t("holidays.presetApply", { year: year + 543 })}'])])],
  ["otherLocaleVar", aSettingsPageOk([lc, hk([dt.replace("formatThaiDate(h.date)", "formatShortDate(h.date, lang)") + M], [dt])])], ["twoLocale", aSettingsPageOk([lc, hk([`  const lang = await getLocale(); // HR VIS-5e · A ◂`])])], ["importOther", aSettingsPageOk([hk([`import { upsertShiftAction } from "@/lib/modules/hr/settings-actions"; // HR VIS-5e · A ◂`])])],
  ["removeOtherImport", aSettingsPageOk([hk([`import { x } from "@/lib/ui/date"; // HR VIS-5e · A ◂`], ['import { canManageHrSettings } from "@/lib/modules/hr/settings";'])])]];
 const bad = [...acc.filter(([, v]) => v !== true).map(([n, v]) => `refused:${n}:${String(v).slice(0, 50)}`), ...ref.filter(([, v]) => v === true).map(([n]) => `accepted:${n}`)];
 chk("A-N3", !bad.length, `${acc.length} accepted · ${ref.length} refused`, L(bad));
}
