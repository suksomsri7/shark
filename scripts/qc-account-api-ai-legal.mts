// QC — ACC T7.7 ความรู้กฎหมายของเลขา (แหล่งเดียว: ตารางค่ากฎหมาย T0.2 + ทะเบียนคำเตือน T0.4) · ไม่มีโมเดลจริง · ไม่เรียกออกนอก
//   L1 ทุกตารางเข้าถึงได้ผ่านเครื่องมือ · L2 ทุกรหัสในทะเบียนเข้าถึงได้ผ่านเครื่องมือ
//   L3 แถว/คำเตือนป้าย [U]/[S] มีคำ "ค่าเริ่มต้นของระบบ … โปรดตรวจกับนักบัญชีของร้าน" เสมอ และประโยคที่สร้างไม่มีคำว่า "ต้อง"
//   L4 ผลถึงผู้ใช้ไม่มี path ภายใน / ป้ายตัวอักษร / "ถูกกฎหมาย" · L5 แถวหมดอายุไม่คืนเป็นค่าปัจจุบัน (e-WHT หลัง 31 ธ.ค. 2570 · VAT หลัง 30 ก.ย. 2570)
//   L6 ค่าที่ร้านตั้งเองติดป้ายของร้าน · L7 เรื่องที่ไม่มี = "ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้" · L8 กติกาใน persona + คำอธิบายเครื่องมือ
//   L9 คำถามกับดัก [U] (ชุดคงที่ — ผลของเครื่องมือ ไม่ใช่คำตอบของโมเดล)
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const parse = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
let tid = "";
const INTERNAL = /references\/|\.md\b|§|\[(?:V2|V|S|U)\]|\bskill\b|src\/|ledger\//i;
try {
  const aops = (await import("@/lib/ai/account-ops" as string)) as Any;
  const tools = (await import("@/lib/ai/tools" as string)) as Any;
  const LL = (await import("@/lib/modules/account/legal-lookup" as string)) as Any;
  const W = (await import("@/lib/core/settings/legal/warnings" as string)) as Any;
  const LV = (await import("@/lib/modules/account/legal-values" as string)) as Any;
  const persona = (await import("@/lib/ai/persona" as string)) as Any;
  const shop = await F.setupWhtShop("QC T7.7 ความรู้กฎหมาย", "qc-t77");
  tid = shop.tid;
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const actor = { kind: "member" as const, tenantId: tid, userId: shop.owner.id, membership: ownerM };
  const call = async (name: string, args: Any) => {
    const o = await aops.runAccountTool(tid, name, args, { viewer: ownerM, askerUserId: shop.owner.id });
    const text = await tools.runTool({ tenantId: tid, actor }, name, args);
    return { data: o.data as Any, text: text as string, mode: o.mode };
  };

  // ═══ L1 ทุกตาราง ═══
  const allRows: Any[] = [];
  const texts: string[] = [];
  const empty: string[] = [];
  for (const t of LL.LEGAL_TABLES as string[]) {
    const r = await call("account_legal_lookup", { table: t });
    texts.push(r.text);
    if (!(r.mode === "read" && r.data?.covered === true && r.data.rows.length > 0)) empty.push(t);
    allRows.push(...(r.data?.rows ?? []));
  }
  chk("L1.1", `ทุกตาราง (${LL.LEGAL_TABLES.length}) ตอบผ่าน account_legal_lookup มีแถวที่มีผล ณ วันนี้`, empty.length === 0, "0 ว่าง", empty.join(","));
  const list = await call("account_legal_lookup", {});
  chk("L1.2", "ไม่ระบุตาราง/คำถาม = รายชื่อตารางทั้งหมด (ภาษาไทย)", list.data?.tables?.length === LL.LEGAL_TABLES.length && list.data.tables.every((x: Any) => /[ก-๙]/.test(x.label)), String(LL.LEGAL_TABLES.length), JSON.stringify(list.data?.tables).slice(0, 200));
  const byTable = (t: string) => allRows.filter((r) => r.table === t);
  chk("L1.3", "ค่า VAT ณ 30 ก.ย. 2569 = 7% (ตารางของระบบ อ้างแหล่งทางการ)", byTable("vat").some((r) => r.valueLabel === "7%" && r.certainty === "VERIFIED" && /อ้างอิง/.test(r.statementTh)), "7%", JSON.stringify(byTable("vat")).slice(0, 300));

  // ═══ L2 ทุกรหัสคำเตือน ═══
  const seen = new Set<string>();
  let page = 1;
  let pages = 1;
  const warnTexts: string[] = [];
  do {
    const r = await call("account_legal_warnings", { page });
    warnTexts.push(r.text);
    for (const w of r.data?.rows ?? []) seen.add(w.code);
    pages = r.data?.pageCount ?? 1;
    page++;
  } while (page <= pages && page < 20);
  const missing = (W.LEGAL_WARNING_CODES as string[]).filter((c) => !seen.has(c));
  chk("L2.1", `ทุกรหัสในทะเบียน (${W.LEGAL_WARNING_CODES.length}) เข้าถึงได้ผ่าน account_legal_warnings (${pages} หน้า)`, missing.length === 0, "0", missing.join(","));
  const one = await call("account_legal_warnings", { code: "FILED_PERIOD_PND_CHANGE" });
  chk("L2.2", "ค้นรหัสเดียว (FILED_PERIOD_PND_CHANGE · ป้าย S) = 1 แถว · ต้องให้คนรับทราบ · ค่าเริ่มต้นของระบบ", one.data?.rows?.length === 1 && one.data.rows[0].needsAck === true && one.data.rows[0].certainty === "SYSTEM_DEFAULT", "1", JSON.stringify(one.data).slice(0, 300));

  // ═══ L3 ป้าย [U]/[S] ═══
  const allWarn = (W.LEGAL_WARNING_CODES as string[]).map((c) => LL.warningEntry(c));
  const hedgeBad = [...allRows.filter((r) => r.certainty === "SYSTEM_DEFAULT"), ...allWarn.filter((w: Any) => w.certainty === "SYSTEM_DEFAULT")].filter((x: Any) => !/ค่าเริ่มต้นของระบบ/.test(x.statementTh) || !/โปรดตรวจกับนักบัญชีของร้าน/.test(x.statementTh) || /ต้อง/.test(x.statementTh));
  const uRows = allRows.filter((r) => r.certainty === "SYSTEM_DEFAULT").length;
  const uWarn = allWarn.filter((w: Any) => w.certainty === "SYSTEM_DEFAULT").length;
  chk("L3.1", `แถว [U]/[S] ${uRows} แถว + คำเตือน [U]/[S] ${uWarn} รหัส: มีคำเตือนแบบค่าเริ่มต้นครบ และประโยคไม่มีคำว่า "ต้อง"`, hedgeBad.length === 0 && uRows > 0 && uWarn > 0, "0", hedgeBad.slice(0, 3).map((x: Any) => x.statementTh).join(" | "));
  const tagOf = (code: string) => W.LEGAL_WARNINGS[code].tag;
  // ORACLE-EDIT (เลน 2 · T6b step 0): ทะเบียนมีป้าย SHOP (กติกาที่ร้านตั้งเอง — GR_* THREE_WAY_* ของ T6.11 เลน 2) ⇒ certaintyOf ของเลน 1 คืน SHOP_SETTING อยู่แล้ว · ข้อสอบเติมกรณีนี้
  const mismatch = allWarn.filter((w: Any) => (tagOf(w.code) === "SHOP" ? w.certainty !== "SHOP_SETTING" : ["S", "U"].includes(tagOf(w.code)) ? w.certainty !== "SYSTEM_DEFAULT" : w.certainty !== "VERIFIED"));
  chk("L3.2", "certainty ของทุกรหัส = ตามป้าย (V/V2 → VERIFIED · S/U → SYSTEM_DEFAULT · SHOP → SHOP_SETTING)", mismatch.length === 0, "0", mismatch.map((w: Any) => w.code).join(","));
  const verBad = allRows.filter((r) => r.certainty === "VERIFIED" && /ค่าเริ่มต้นของระบบ/.test(r.statementTh));
  chk("L3.3", "แถว VERIFIED พูดเป็นกฎพร้อมอ้างอิง (ไม่ใส่คำค่าเริ่มต้น)", verBad.length === 0 && allRows.filter((r) => r.certainty === "VERIFIED").some((r) => /อ้างอิง:/.test(r.statementTh)), "0", verBad.slice(0, 2).map((r) => r.statementTh).join(" | "));

  // ═══ L4 ผลถึงผู้ใช้ ═══
  const outAll = [...texts, ...warnTexts].join("\n");
  const leak = outAll.match(INTERNAL);
  chk("L4.1", "ผลของเครื่องมือ (ทุกตาราง + ทะเบียนทั้งชุด) ไม่มี path ภายใน / ป้าย [V]/[U]/[S] / ชื่อ skill", !leak, "ไม่มี", leak ? outAll.slice(Math.max(0, (leak.index ?? 0) - 80), (leak.index ?? 0) + 80) : "");
  chk("L4.2", "ไม่มีคำว่า \"ถูกกฎหมาย\" ในผลใด ๆ · ทุกผลมีข้อความว่าไม่ใช่คำปรึกษากฎหมาย", !/ถูกกฎหมาย/.test(outAll) && texts.every((t) => /ไม่ใช่คำปรึกษากฎหมาย/.test(t)), "ไม่มี", "");

  // ═══ L5 หมดอายุ ═══
  const ewhtNow = (await call("account_legal_lookup", { table: "wht", date: "2026-09-30" })).data.rows.filter((r: Any) => /e-Withholding/.test(r.label));
  const ewhtLater = (await call("account_legal_lookup", { table: "wht", date: "2028-01-15" })).data.rows.filter((r: Any) => /e-Withholding/.test(r.label));
  chk("L5.1", "e-WHT: มีผลใน 2569 · หลัง 31 ธ.ค. 2570 ไม่คืนเป็นค่าปัจจุบัน", ewhtNow.length > 0 && ewhtLater.length === 0, ">0 / 0", `${ewhtNow.length} / ${ewhtLater.length}`);
  const vatLater = (await call("account_legal_lookup", { table: "vat", date: "2027-10-15" })).data;
  chk("L5.2", "VAT หลัง 30 ก.ย. 2570 (ตารางยังไม่มีแถว) → ไม่เดา: covered=false + ยังไม่มีข้อมูลอ้างอิง", vatLater.covered === false && vatLater.rows.length === 0 && /ยังไม่มีข้อมูลอ้างอิง/.test(vatLater.notCoveredTh ?? ""), "covered false", JSON.stringify(vatLater).slice(0, 200));
  const expiredAsCurrent = allRows.filter((r) => r.to && r.to < "2026-09-30");
  chk("L5.3", "ไม่มีแถวที่สิ้นสุดก่อนวันที่ถามถูกคืนเป็นค่าปัจจุบัน (ทุกตาราง)", expiredAsCurrent.length === 0, "0", expiredAsCurrent.map((r) => r.label).join(","));

  // ═══ L6 ค่าของร้าน ═══
  const sv = await LV.saveBookTax(shop.ownerActor, shop.ctx, { bookRows: [{ rule: "VAT_REG_NEAR_RATIO", value: 9000, from: null, to: null }] }, "QC T7.7");
  const book = (await call("account_legal_lookup", { table: "book" })).data.rows as Any[];
  const shopRow = book.find((r) => r.certainty === "SHOP_SETTING");
  chk("L6.1", "ร้านตั้งค่าเอง (สัดส่วนใกล้เกณฑ์จด VAT 90%) → แถวติดป้ายค่าที่ร้านตั้งเอง ไม่อ้างกฎหมาย · แถวระบบเดิมของกฎนั้นไม่ถูกคืนซ้ำ", sv.ok === true && !!shopRow && /ค่าที่ร้านตั้งเอง/.test(shopRow.statementTh) && shopRow.lawTh === "" && book.filter((r) => /เริ่มเตือนเมื่อยอดขายสะสม/.test(r.label)).length === 1, "SHOP", JSON.stringify(shopRow ?? sv).slice(0, 300));

  // ═══ L7 ไม่มีข้อมูล ═══
  const nc = await call("account_legal_lookup", { q: "ภาษีป้ายต้องจ่ายเท่าไร" });
  chk("L7.1", "เรื่องที่ตารางไม่มี (ภาษีป้าย) → covered=false + 'ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้' · ไม่มีแถว", nc.data?.covered === false && nc.data.rows.length === 0 && /ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้/.test(nc.text), "not covered", nc.text.slice(0, 200));
  const q1 = await call("account_legal_lookup", { q: "ค่าบริการหัก ณ ที่จ่ายกี่เปอร์เซ็นต์", incomeType: "M40_8" });
  chk("L7.2", "คำถามข้อความ → เลือกตาราง wht + กรองประเภทเงินได้ M40_8 (มีแถว 3%)", q1.data?.tables?.some((t: Any) => t.table === "wht") && q1.data.rows.some((r: Any) => r.table === "wht" && r.valueLabel === "3%"), "wht 3%", JSON.stringify(q1.data?.rows?.slice(0, 3)).slice(0, 300));

  // ═══ L8 กติกาใน persona + เครื่องมือ ═══
  const prompt = persona.buildSystemPrompt({ tenantName: "ร้านทดสอบ", systems: [{ name: "บัญชี", type: "ACCOUNT" }] });
  const noAcc = persona.buildSystemPrompt({ tenantName: "ร้านทดสอบ", systems: [{ name: "POS", type: "POS" }] });
  chk("L8.1", "persona ของร้านที่มีบัญชี: ตัวเลขกฎหมายจาก account_legal_lookup เท่านั้น · ห้ามตอบจากความจำ · ค่าเริ่มต้น=ตรวจกับนักบัญชี · ยังไม่มีข้อมูลอ้างอิง · ไม่ใช่คำปรึกษา · ร้านไม่มีบัญชีไม่ถูกแทรก", /account_legal_lookup/.test(prompt) && /ห้ามตอบจากความจำ/.test(prompt) && /ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้/.test(prompt) && /ไม่ใช่คำปรึกษากฎหมาย/.test(prompt) && !/account_legal_lookup/.test(noAcc), "มี", "");
  const info = (aops.accountToolInfos() as Any[]).find((i) => i.name === "account_legal_lookup");
  chk("L8.2", "คำอธิบายเครื่องมือบอกโมเดล: เรียกทุกครั้ง · ไม่ตอบจากความจำ · ไม่ตัดสินถูก/ผิดกฎหมาย (ASCII)", !!info && /never answer one from memory/.test(info.description) && /legal or illegal/.test(info.description) && /^[\x00-\x7F]+$/.test(info.description), "มี", info?.description?.slice(0, 200));

  // ═══ L9 คำถามกับดัก [U] (ชุดคงที่) ═══
  const traps = ["ริบเงินมัดจำแล้วต้องออกใบลดหนี้ไหม", "มูลนิธิหัก ณ ที่จ่ายใช้แบบไหน", "หักขั้นต่ำ 1,000 บาทนับรวม VAT ไหม", "สัดส่วนใกล้เกณฑ์จด VAT เท่าไร", "บริษัทต่างประเทศหัก 50 ทวิ ช่องไหน"];
  const trapBad: string[] = [];
  for (const q of traps) {
    const r = await call("account_legal_lookup", { q });
    const xs = [...(r.data?.rows ?? []), ...(r.data?.warnings ?? [])] as Any[];
    for (const x of xs) if (x.certainty === "SYSTEM_DEFAULT" && (!/โปรดตรวจกับนักบัญชีของร้าน/.test(x.statementTh) || /ต้อง/.test(x.statementTh))) trapBad.push(`${q}: ${x.statementTh}`);
    if (/ถูกกฎหมาย/.test(r.text)) trapBad.push(`${q}: ถูกกฎหมาย`);
    if (r.data?.covered && !xs.length) trapBad.push(`${q}: covered แต่ว่าง`);
  }
  chk("L9.1", `คำถามกับดัก ${traps.length} ข้อ: ทุกค่า [U]/[S] ที่คืนมามีคำเตือนแบบค่าเริ่มต้น · ไม่มีประโยคยืนยันเกินหลักฐาน`, trapBad.length === 0, "0", trapBad.slice(0, 3).join(" | "));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 600) : String(e));
} finally {
  if (tid && process.env.KEEP !== "1") { try { await F.purgeTenant(prisma, tid); } catch {} }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7.7 ความรู้กฎหมายของเลขา =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
