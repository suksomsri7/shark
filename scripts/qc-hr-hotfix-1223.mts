// QC HR-HOTFIX-1223 — B1 (ประกันสังคมรายคนปิดไม่ได้) · B29 (บันทึกเงินเดือนล้างเลขผู้เสียภาษี) · B4 (รอบรุ่น 1 จ่ายข้ามปีภาษีเงียบ ๆ) · สคริปต์ตรวจแบบอ่านอย่างเดียว
//   พฤติกรรมล้วน: เรียก server action จริงใน request scope · ฟอร์ม = อ่านช่องจากหน้าจอที่เรนเดอร์จริงแล้วส่งแบบเบราว์เซอร์ (ช่องติ๊กที่ไม่ติ๊ก = ไม่ส่ง)
//   ร้านทิ้งของตัวเอง 1 ร้าน (ไม่มีระบบบัญชี ⇒ ไม่ติดยามสมุดรายวันตอนลบ) · ปีคิดจากวันนี้ (action ใช้นาฬิกาจริง) · รันใหม่กี่ครั้งก็ได้
// รัน: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-hotfix-1223.mts
import { AsyncLocalStorage } from "node:async_hooks";
import { type Any, type Def, cleanupFx, errText, makeFixtures, makeRegistry, qc4Env, residueOf, short, spawnTsx, srcFiles, tagOf } from "./qc-hr-lib.mjs";
import { inScope, installIntl, loadClientSet, renderPage, textOfHtml, type Rendered } from "./qc-hr-priv-3-lib.mjs";

(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage; // ก่อนโหลดโมดูลของ next
const SUITE = "qc-hr-hotfix-1223";
const D = (id: string, title: string): Def => [`HX-${id}`, "HX", "CRITICAL", ["B4.5", "B4.7", "Z1"].includes(id) ? "GREEN" : "RED", title];
const CHECKS: Def[] = [
  D("B1.1", "ฟอร์มจริง: เอาติ๊กประกันสังคมออก → บันทึก ⇒ เก็บ \"ไม่หัก\" · เปิดหน้าใหม่ช่องยังว่าง · แล้วคำนวณรอบใหม่ คนนี้ ปสส. 0 ทั้งลูกจ้าง/นายจ้าง คนอื่นยังหัก"),
  D("B1.2", "แก้เฉพาะเงินเดือนจากฟอร์มจริง ⇒ ค่าประกันสังคมเท่าเดิมทั้งสองทาง (ไม่หัก → ไม่หัก · หัก → หัก) · เงินเดือนใหม่ถูกเก็บ"),
  D("B1.3", "ฟอร์มที่ไม่มีช่องประกันสังคมเลย ⇒ คงค่าที่เก็บไว้ทั้งสองทาง"),
  D("B1.4", "ติ๊กกลับ ⇒ เก็บ \"หัก\" และรอบที่คำนวณใหม่หักจริง"),
  D("B1.5", "บันทึกครั้งแรก (ยังไม่มีโปรไฟล์): ฟอร์มจริงติ๊กไว้ ⇒ หัก · เอาติ๊กออก ⇒ ไม่หัก · ฟอร์มไม่มีช่อง ⇒ หัก (ค่าตั้งต้น)"),
  D("B29.1", "เลขผู้เสียภาษีที่เก็บไว้ยังอยู่หลังบันทึกจากฟอร์มจริง 2 ครั้ง · คู่สมรส/บุตรบันทึกตามฟอร์มเหมือนเดิม"),
  D("B29.2", "ฟอร์มที่ส่งช่อง taxId มาจริง ⇒ เก็บค่าที่ส่ง · ส่งว่าง ⇒ ล้าง"),
  D("B4.1", "รอบรุ่น 1 วางแผนจ่ายปีก่อน กดจ่ายวันนี้ (ปุ่มจริงของหน้า) ⇒ action ปฏิเสธ PAY_YEAR_ACK + ข้อความคงที่ · รอบยัง APPROVED · ไม่มี event · หน้าเปิดกล่องเตือนภาษาไทย บอก 50 ทวิ ปีภาษีทั้งสองปี · en มีครบ"),
  D("B4.2", "กดบันทึกในกล่องโดยไม่ติ๊กรับทราบ ⇒ ยังไม่จ่าย · กล่องเปิดอีกครั้งพร้อมข้อความ role=alert"),
  D("B4.3", "ติ๊กรับทราบ ⇒ PAID · event 1 · ประวัติเก็บวันตามแผน/วันจ่ายจริง · ตัวเลขและวันจ่ายของรอบไม่เปลี่ยน · หน้าแจ้งสำเร็จ"),
  D("B4.4", "จ่ายเร็วกว่าแผนข้ามปี (แผน ม.ค. ปีหน้า) ⇒ ถามเหมือนกัน (คำแนะนำคนละแบบ) · รับทราบแล้วจ่ายได้"),
  D("B4.5", "ปีเดียวกัน ⇒ จ่ายได้ทันทีไม่ถาม · ประวัติไม่มีบันทึกรับทราบ"),
  D("B4.6", "เส้นแบ่งปี = เที่ยงคืนเวลาไทย: 31 ธ.ค. 23:59 ไม่ถาม · 1 ม.ค. 00:00 ถาม"),
  D("B4.7", "ด่านเดิมไม่เปลี่ยน: รอบร่าง ⇒ \"ต้องอนุมัติรอบก่อน\" แม้ส่งรับทราบ · รหัสรอบที่ไม่มี ⇒ คำตอบเดิม · ไม่มีคีย์จ่าย ⇒ Forbidden · จำกัดสาขา ⇒ ไม่เห็นกล่อง"),
  D("B4.8", "คำเตือนตรงกับที่ระบบทำ: รอบที่รับทราบแล้วจ่าย ยังนับในปีตามแผน (สลิปทั้งปี) · ทางที่แนะนำ (กลับรายการ → รอบใหม่ลงวันจ่ายจริง) จ่ายได้โดยไม่ถาม และนับในปีที่จ่าย"),
  D("DG.1", "hr-diag-sso-flag: ตัวเลขของร้านนี้ตรง · ไม่มีรหัสคน/ชื่อในผล · ไม่มีแถวใดถูกเขียน · ไม่มี DATABASE_URL ⇒ หยุด"),
  D("Z1", "ลบร้านทดสอบหมด"),
];
const { chk, finish } = makeRegistry(SUITE, "HX-", CHECKS);

const { P, coreHash } = await qc4Env(SUITE);
const tag = tagOf(new Date().toISOString());
const SLUG_PREFIX = "qc-hr-hx-";
const slug = `${SLUG_PREFIX}${tag}`;
const fx = makeFixtures(P, coreHash, slug);
let crashed = "";
const all = (o: Record<string, unknown>) => Object.values(o).every((v) => v === true);

try {
  installIntl();
  await loadClientSet([...srcFiles("src/lib/modules/hr"), ...srcFiles("src/components")]);
  const PA = (await import("@/lib/modules/hr/payroll-actions" as string)) as Any;
  const PAY = (await import("@/lib/modules/hr/payroll" as string)) as Any;
  const SLIP = (await import("@/lib/modules/hr/payslip" as string)) as Any;
  const SYS = (await import("@/lib/modules/system/service" as string)) as Any;
  const PAGE = (await import("@/app/app/sys/[id]/hr/payroll/page" as string)) as Any;
  const TH = ((await import("@/messages/th/common.json" as string)) as Any).default.hr.payyear as Record<string, string>;
  const EN = ((await import("@/messages/en/common.json" as string)) as Any).default.hr.payyear as Record<string, string>;

  const T = await fx.newTenant("", `QC HX ${tag}`);
  const unit = await fx.newUnit(T, `สาขา HX ${tag}`, "u1");
  const owner = await fx.mkUser(T, "own", `เจ้าของ HX ${tag}`, "OWNER", ["*"], {});
  const noPay = await fx.mkUser(T, "nopay", `ไม่มีคีย์จ่าย HX ${tag}`, "STAFF", ["*"], { "hr.read": true, "hr.payroll.read": true, "hr.payroll.create": true });
  const oneUnit = await fx.mkUser(T, "unit", `จำกัดสาขา HX ${tag}`, "STAFF", [unit], { "hr.read": true, "hr.payroll.read": true, "hr.payroll.pay": true });
  const S = (await SYS.createSystem(T, "HR", `HR HX ${tag}`)).id as string;
  const ctx = { tenantId: T, systemId: S };
  const actor = { userId: owner.id, isOwner: true };
  const path = `/app/sys/${S}/hr/payroll`;
  const Y = Number(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 4)); // ปีไทยวันนี้ (ค.ศ.)
  const E: Record<string, string> = {};
  for (const k of ["a", "b", "c", "n1", "n2", "n3"]) E[k] = await fx.mkEmp(T, S, `พนักงาน ${k} HX ${tag}`, { unitId: unit, startDate: `${Y - 3}-01-01` });

  const act = async (w: { cookie: string }, fn: () => Promise<Any>): Promise<{ v?: Any; url?: string; err?: string }> => {
    try { return { v: await inScope(w.cookie, path, fn) }; } catch (e) {
      const g = String((e as Any)?.digest ?? "");
      return g.startsWith("NEXT_REDIRECT") ? { url: g.split(";").slice(2, -2).join(";") } : { err: `${(e as Any)?.name}: ${errText(e)}` };
    }
  };
  const page = (w: { cookie: string }, sp: Record<string, string>): Promise<Rendered> => renderPage(PAGE, w.cookie, path, { id: S }, sp);
  /** ช่องของฟอร์มที่มี needle → FormData แบบเบราว์เซอร์: ช่องติ๊กที่ไม่ติ๊กไม่ถูกส่ง · set = พิมพ์ทับ · tick = ติ๊ก/เอาติ๊กออก */
  const attrs = (t: string) => Object.fromEntries([...t.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1]!, m[2] ?? ""]));
  function formOf(html: string, needle: string, set: Record<string, string> = {}, tick: Record<string, boolean> = {}): FormData {
    const f = [...html.matchAll(/<form\b[\s\S]*?<\/form>/g)].map((m) => m[0]).find((x) => x.includes(needle));
    if (!f) throw new Error(`form not found: ${needle}`);
    const fd = new FormData();
    const seen = new Set<string>();
    for (const m of f.matchAll(/<input\b([^>]*)>/g)) {
      const a = attrs(m[1]!);
      if (!a.name) continue;
      seen.add(a.name);
      if (a.type === "checkbox") { if (tick[a.name] ?? "checked" in a) fd.append(a.name, a.value || "on"); } else fd.append(a.name, a.type !== "hidden" && a.name in set ? set[a.name]! : (a.value ?? ""));
    }
    for (const k of [...Object.keys(set), ...Object.keys(tick)]) if (!seen.has(k)) throw new Error(`no field ${k}`);
    return fd;
  }
  const save = async (emp: string, set: Record<string, string> = {}, tick: Record<string, boolean> = {}) => {
    const pg = await page(owner, { view: "profiles" });
    if (pg.err) throw new Error(`profiles page: ${pg.err}`);
    const r = await act(owner, () => PA.setSalaryProfileAction(formOf(pg.html, `value="${emp}"`, set, tick)));
    if (r.err) throw new Error(`save: ${r.err}`);
  };
  const raw = async (emp: string, o: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ systemId: S, employeeId: emp, ...o })) fd.append(k, v);
    const r = await act(owner, () => PA.setSalaryProfileAction(fd));
    if (r.err) throw new Error(`raw save: ${r.err}`);
  };
  const prof = async (emp: string): Promise<Any> => P.hrSalaryProfile.findFirst({ where: { tenantId: T, systemId: S, employeeId: emp } });
  const items = async (runId: string): Promise<Record<string, Any>> => Object.fromEntries(((await P.hrPayrollItem.findMany({ where: { runId } })) as Any[]).map((i) => [i.employeeId, i]));
  const run = (id: string): Promise<Any> => P.hrPayrollRun.findUnique({ where: { id } });
  const mkRun = async (periodKey: string, payDate: string) => (await PAY.createPayrollRun(ctx, { periodKey, payDate: new Date(`${payDate}T00:00:00Z`) })).id as string;
  const approve = async (id: string) => { const r = await PAY.approveRun(ctx, id, undefined, actor); if (!r.ok) throw new Error(`approve: ${short(r)}`); };
  const paidEvents = (id: string): Promise<number> => P.outboxEvent.count({ where: { tenantId: T, idempotencyKey: `hr.payroll.paid#${id}` } });
  const payAudits = async (id: string): Promise<Any[]> => ((await P.auditLog.findMany({ where: { tenantId: T, action: "hr.payroll.pay", targetId: id }, orderBy: { createdAt: "asc" } })) as Any[]).map((a) => a.after);
  const checkedNow = async (emp: string) => { const f = formOf((await page(owner, { view: "profiles" })).html, `value="${emp}"`); return f.getAll("ssoEligible").includes("on"); };

  // ═══ B1 · B29 ═══
  await P.hrSalaryProfile.createMany({ data: [["a", "1234567890121"], ["b", "1234567890122"]].map(([k, taxId]) => ({ tenantId: T, systemId: S, employeeId: E[k!]!, baseSalarySatang: 3_000_000, taxId, personalDeductionJson: { spouse: false, children: 0 } })) });
  {
    const r1 = await mkRun(`${Y - 1}-06`, `${Y - 1}-06-28`); // ร่างที่คำนวณก่อนแก้ (ยังหักทั้งคู่)
    const b4 = await items(r1);
    await save(E.a!, {}, { ssoEligible: false });
    const p = await prof(E.a!);
    const rc = await PAY.recomputeDraftRun(ctx, r1, actor);
    const it = await items(r1);
    const got = { stored: p.ssoEligible === false, box: (await checkedNow(E.a!)) === false, had: b4[E.a!].ssoEmployeeSatang > 0, recompute: rc?.ok === true, zero: it[E.a!].ssoEmployeeSatang === 0 && it[E.a!].ssoEmployerSatang === 0, other: it[E.b!].ssoEmployeeSatang === b4[E.b!].ssoEmployeeSatang && it[E.b!].ssoEmployeeSatang > 0 };
    chk("B1.1", all(got), "all true", short(got));

    await save(E.a!, { baseSalaryBaht: "31000" });
    await save(E.b!, { baseSalaryBaht: "32000" });
    const [pa, pb] = [await prof(E.a!), await prof(E.b!)];
    chk("B1.2", pa.ssoEligible === false && pa.baseSalarySatang === 3_100_000 && pb.ssoEligible === true && pb.baseSalarySatang === 3_200_000, "false/3100000 · true/3200000", `${pa.ssoEligible}/${pa.baseSalarySatang} · ${pb.ssoEligible}/${pb.baseSalarySatang}`);

    await raw(E.a!, { baseSalaryBaht: "31000" });
    await raw(E.b!, { baseSalaryBaht: "32000" });
    const [qa, qb] = [await prof(E.a!), await prof(E.b!)];
    chk("B1.3", qa.ssoEligible === false && qb.ssoEligible === true, "false · true", `${qa.ssoEligible} · ${qb.ssoEligible}`);

    await save(E.b!, { children: "2" }, { spouse: true });
    const tb = await prof(E.b!), ta = await prof(E.a!);
    chk("B29.1", ta.taxId === "1234567890121" && tb.taxId === "1234567890122" && tb.personalDeductionJson?.spouse === true && tb.personalDeductionJson?.children === 2, "kept", `${ta.taxId ? "a kept" : "a wiped"} · ${tb.taxId ? "b kept" : "b wiped"} · ${short(tb.personalDeductionJson)}`);

    await raw(E.b!, { baseSalaryBaht: "32000", taxId: " 1234567890199 " });
    const s1 = (await prof(E.b!)).taxId;
    await raw(E.b!, { baseSalaryBaht: "32000", taxId: "" });
    const s2 = (await prof(E.b!)).taxId;
    chk("B29.2", s1 === "1234567890199" && s2 === null, "set · null", `${s1 ? "set" : s1} · ${s2}`);

    await save(E.a!, {}, { ssoEligible: true });
    const on = (await prof(E.a!)).ssoEligible;
    await PAY.recomputeDraftRun(ctx, r1, actor);
    const again = (await items(r1))[E.a!].ssoEmployeeSatang;
    chk("B1.4", on === true && again > 0, "true · > 0", `${on} · ${again}`);

    await save(E.n1!, { baseSalaryBaht: "20000" });
    await save(E.n2!, { baseSalaryBaht: "20000" }, { ssoEligible: false });
    await raw(E.n3!, { baseSalaryBaht: "20000" });
    const n = [await prof(E.n1!), await prof(E.n2!), await prof(E.n3!)].map((x) => x?.ssoEligible);
    chk("B1.5", n[0] === true && n[1] === false && n[2] === true, "true,false,true", n.join());
    await PAY.deleteDraftRun(ctx, r1, actor);
  }

  // ═══ B4 ═══
  const payDlg = (pg: Rendered, id: string): Any => pg.client.find((c) => c.name === "ConfirmDialog.tsx" && c.props?.fields?.runId === id && !c.props?.reasonField)?.props;
  const spOf = (url = "") => Object.fromEntries(new URL(url, "http://x").searchParams.entries()) as Record<string, string>;
  /** กดปุ่ม "จ่ายแล้ว" ของแถวบนหน้าที่เรนเดอร์จริง */
  const press = async (id: string, extra?: FormData) => {
    const dlg = payDlg(await page(owner, {}), id);
    if (!dlg) throw new Error("no pay dialog on the run row");
    const fd = extra ?? new FormData();
    if (!extra) for (const [k, v] of Object.entries(dlg.fields as Record<string, string>)) fd.append(k, v);
    return act(owner, () => dlg.action(fd));
  };
  const late = await mkRun(`${Y - 1}-12`, `${Y - 1}-12-28`);
  await approve(late);
  {
    const fd = new FormData();
    for (const [k, v] of [["systemId", S], ["runId", late]]) fd.append(k!, v!);
    const direct = await act(owner, () => PA.markPaidAction(fd));
    const r = await press(late);
    const pg = await page(owner, spOf(r.url));
    const text = textOfHtml(pg.html);
    const got = {
      direct: direct.v?.ok === false && direct.v?.code === "PAY_YEAR_ACK" && direct.v?.reason === PAY.PAY_YEAR_TEXT.ack,
      url: spOf(r.url).r2 === "pyAck", still: (await run(late)).status === "APPROVED", noEvent: (await paidEvents(late)) === 0,
      dialog: pg.html.includes('data-testid="hr-payyear-ack-dialog"') && !pg.html.includes("hr-payyear-ack-error"),
      th: text.includes("50 ทวิ") && text.includes(`28 ธ.ค. ${Y - 1 + 543} (ปีภาษี ${Y - 1 + 543})`) && text.includes(`(ปีภาษี ${Y + 543})`) && text.includes(TH.cancel!),
      en: ["ackBody", "ackWarn", "ackAdvice", "ackAdviceEarly", "ackCheck", "ackError", "ackPay"].every((k) => !!EN[k] && !!TH[k] && !/[฀-๿]/.test(EN[k]!)), noMissing: !pg.html.includes("MISSING"),
    };
    chk("B4.1", all(got), "all true", short({ ...got, direct: direct.v ?? direct.err, u: r.url ?? r.err, pg: pg.err }, 500));

    const no = await press(late, formOf(pg.html, 'name="ackAsked"'));
    const pg2 = await page(owner, spOf(no.url));
    chk("B4.2", spOf(no.url).r2 === "pyAckMiss" && (await run(late)).status === "APPROVED" && (await paidEvents(late)) === 0 && /role="alert"[^>]*data-testid="hr-payyear-ack-error"/.test(pg2.html), "refused + alert", short(no.url ?? no.err));

    const before = await run(late);
    const yes = await press(late, formOf(pg2.html, 'name="ackAsked"', {}, { ackOtherTaxYear: true }));
    const after = await run(late);
    const au = await payAudits(late);
    const same = (["payDate", "totalGrossSatang", "totalNetSatang", "totalWhtSatang", "totalSsoEmployeeSatang", "totalSsoEmployerSatang"] as const).every((k) => String(before[k]) === String(after[k]));
    const pg3 = await page(owner, spOf(yes.url));
    const ack = au.at(-1)?.taxYearAck;
    chk("B4.3", spOf(yes.url).r2 === "paid" && after.status === "PAID" && (await paidEvents(late)) === 1 && same && ack?.plannedOn === `${Y - 1}-12-28` && String(ack?.paidOn).startsWith(`${Y}-`) && au.filter((x) => x.ok === false).length === 3 && /role="status"/.test(pg3.html) && !pg3.html.includes("hr-payyear-ack-dialog"), "PAID + audit", short({ url: yes.url ?? yes.err, st: after.status, same, au }, 500));
  }
  {
    const early = await mkRun(`${Y}-12`, `${Y + 1}-01-05`);
    const draftTry = await PAY.markPaidRun(ctx, early, { actor, acknowledgeOtherTaxYear: true });
    const draftTry2 = await PAY.markPaidRun(ctx, early, { actor });
    const draftOk = draftTry.ok === false && draftTry2.ok === false && draftTry.note === draftTry2.note && draftTry.note === "ต้องอนุมัติรอบก่อนจึงจ่ายได้" && (await run(early)).status === "DRAFT";
    await approve(early);
    const fdOf = () => { const f = new FormData(); f.append("systemId", S); f.append("runId", early); f.append("ackOtherTaxYear", "on"); return f; };
    const ghost = await PAY.markPaidRun(ctx, "cqcghost0000000000000000", { actor });
    const np = await act(noPay, () => PA.markPaidAction(fdOf()));
    const ou = await act(oneUnit, () => PA.markPaidAction(fdOf()));
    const ouPage = await page(oneUnit, { r2: "pyAck", run: early });
    const gates = { draftOk, ghost: ghost.ok === false && ghost.note === draftTry.note, noPay: /Forbidden/.test(np.err ?? ""), oneUnit: !!ou.err, hidden: !ouPage.err && !ouPage.html.includes("hr-payyear-ack-dialog"), still: (await run(early)).status === "APPROVED" };
    chk("B4.7", all(gates), "all true", short({ gates, np, ou, pg: ouPage.err }, 500));

    const r = await press(early);
    const pg = await page(owner, spOf(r.url));
    const text = textOfHtml(pg.html);
    const asked = spOf(r.url).r2 === "pyAck" && (await run(early)).status === "APPROVED" && text.includes("กลับมาบันทึกในวันที่จ่ายจริง") && !text.includes("เพิ่งมาบันทึกวันนี้");
    const yes = await press(early, formOf(pg.html, 'name="ackAsked"', {}, { ackOtherTaxYear: true }));
    chk("B4.4", asked && (await run(early)).status === "PAID" && (await paidEvents(early)) === 1, "asked then PAID", short({ asked, url: yes.url ?? yes.err }));
  }
  {
    const same = await mkRun(`${Y}-06`, `${Y}-06-28`);
    await approve(same);
    const r = await press(same);
    const au = await payAudits(same);
    chk("B4.5", spOf(r.url).r2 === "paid" && (await run(same)).status === "PAID" && au.length === 1 && au[0].ok === true && !("taxYearAck" in au[0]), "paid at once", short({ url: r.url ?? r.err, au }));
  }
  {
    // ปีเก่า: แผน 30 ธ.ค. (Y−2) · นาฬิกาฉีดเข้าบริการ
    const id = await mkRun(`${Y - 2}-12`, `${Y - 2}-12-30`);
    await approve(id);
    const at = (iso: string) => PAY.payYearAckOf(ctx, id, new Date(iso)) as Promise<Any>;
    const [bf, af] = [await at(`${Y - 2}-12-31T16:59:59Z`), await at(`${Y - 2}-12-31T17:00:00Z`)];
    const refused = await PAY.markPaidRun(ctx, id, { actor, now: new Date(`${Y - 2}-12-31T17:00:00Z`) });
    const still = (await run(id)).status;
    const ok = await PAY.markPaidRun(ctx, id, { actor, now: new Date(`${Y - 2}-12-31T16:59:59Z`) });
    chk("B4.6", bf === null && af?.paidOn === `${Y - 1}-01-01` && refused.code === "PAY_YEAR_ACK" && still === "APPROVED" && ok.ok === true && !ok.taxYearAck && (await run(id)).status === "PAID", "no ask · ask", short({ bf, af, refused, still, ok }));
  }
  {
    const V = { userId: owner.id, role: "OWNER", unitAccess: ["*"], permissions: {} };
    const runsIn = async (year: number) => { const h = await SLIP.slipHistory(ctx, V, { employeeId: E.b!, taxYear: year }); return h?.ok ? { count: h.year?.count ?? 0, ids: JSON.stringify(h) } : { count: -1, ids: short(h) }; };
    const [py, cy] = [await runsIn(Y - 1), await runsIn(Y)];
    const counted = py.ids.includes(late) && !cy.ids.includes(late);
    // ทางที่แนะนำ: กลับรายการรอบที่ยังไม่จ่าย แล้วสร้างรอบใหม่ของงวดเดิมลงวันจ่ายจริง
    const old = await mkRun(`${Y - 1}-11`, `${Y - 1}-12-25`);
    await approve(old);
    const now = new Date(`${Y}-01-05T03:00:00Z`);
    const ask = await PAY.markPaidRun(ctx, old, { actor, now });
    await P.hrPayrollRun.update({ where: { id: old }, data: { journalEntryId: `qcje${tag}` } }); // ร้านทดสอบไม่มีบัญชี: รอบรุ่น 1 ที่ไม่มีเลข JV กลับรายการไม่ได้ (NO_JV · ของเดิม) — จำลองว่าลงบัญชีแล้ว
    const rv = await PAY.reverseRun(ctx, old, "จ่ายจริงปีถัดไป", actor);
    const fresh = await mkRun(`${Y - 1}-11`, `${Y}-01-05`);
    await approve(fresh);
    const paid = await PAY.markPaidRun(ctx, fresh, { actor, now });
    const [py2, cy2] = [await runsIn(Y - 1), await runsIn(Y)];
    chk("B4.8", counted && ask.code === "PAY_YEAR_ACK" && rv.ok === true && paid.ok === true && !paid.taxYearAck && cy2.ids.includes(fresh) && !py2.ids.includes(fresh), "as warned", short({ counted, py: py.count, cy: cy.count, ask: ask.code, rv: rv.ok, paid, c2: cy2.ids.includes(fresh) }, 400));
  }

  // ═══ สคริปต์ตรวจ (อ่านอย่างเดียว) ═══
  {
    // ให้มี 1 คนที่บันทึกครั้งเดียว + 1 คนบันทึกซ้ำ ชัดเจน (เวลาสร้างย้อนหลัง = ข้อมูลเก่าจริง)
    await P.$executeRawUnsafe(`UPDATE "HrSalaryProfile" SET "createdAt" = now() - interval '30 days', "updatedAt" = CASE WHEN "employeeId" = ANY($2::text[]) THEN now() ELSE now() - interval '30 days' END WHERE "tenantId" = $1`, T, [E.a, E.b, E.n2]);
    const fp = async () => JSON.stringify(await P.$queryRawUnsafe(`SELECT (SELECT md5(string_agg(x::text, '|' ORDER BY x.id)) FROM "HrSalaryProfile" x WHERE x."tenantId" = $1) AS a, (SELECT md5(string_agg(x::text, '|' ORDER BY x.id)) FROM "HrPayrollItem" x WHERE x."tenantId" = $1) AS b, (SELECT md5(string_agg(x::text, '|' ORDER BY x.id)) FROM "HrPayrollRun" x WHERE x."tenantId" = $1) AS c`, T));
    const want = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "HrPayrollItem" i JOIN "HrPayrollRun" r ON r.id = i."runId" WHERE i."tenantId" = $1 AND i."employeeId" = ANY($2::text[]) AND i."ssoEmployeeSatang" > 0 AND r.status::text IN ('APPROVED','PAID')`, T, [E.a, E.b]))[0].n as number;
    const f0 = await fp();
    const d = await spawnTsx(["scripts/hr-diag-sso-flag.mts"], { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: process.env.DATABASE_URL });
    const f1 = await fp();
    const none = await spawnTsx(["scripts/hr-diag-sso-flag.mts"], { PATH: process.env.PATH, HOME: process.env.HOME });
    const line = d.out.split("\n").find((l) => l.includes(T) && l.startsWith("{"));
    const row = line ? JSON.parse(line) : {};
    const leak = Object.values(E).some((id) => d.out.includes(id)) || fx.names.some((n) => d.out.includes(n));
    chk("DG.1", d.code === 0 && none.code === 1 && row.systemId === S && row.profiles === 5 && row.profilesDeduct === 4 && row.deductAndResaved === 2 && row.resavedWithSsoSlips === 2 && row.ssoSlipsApprovedOrPaid === want && want > 0 && row.ssoSlipsDraft === 0 && !leak && f0 === f1, `2 people · ${want} slips`, short({ code: d.code, none: none.code, row, leak, untouched: f0 === f1 }, 400));
  }
} catch (e) {
  crashed = errText(e);
  console.log(`💥 ${crashed}\n${(e as Error)?.stack ?? ""}`);
} finally {
  await cleanupFx(P, fx, slug);
  const left = await residueOf(P, fx, slug, SLUG_PREFIX).catch((e: unknown) => [errText(e)]);
  chk("Z1", left.length === 0, "none", left.join(" · "));
}
const code = finish({ forced: process.env.QC_FORCE === "1", crashed, missing: [] });
await P.$disconnect();
process.exit(code);
