// walk-hr-lib.mts — ส่วนที่ walk-hr.mts และ seed-hr-walk.mts ใช้ร่วมกัน (ใบ HR VIS-5e · ผู้สร้างเครื่องมือ)
//   (1) ข้อมูลเสริมของ walk seed: ผู้ดูคีย์ (MK · MKB · MP) + พนักงานเสริม (รายวัน · รายชั่วโมง · มีเบอร์+ที่อยู่ · ยอดใหญ่ · เติมให้เกิน 20 คน)
//   (2) ฟังก์ชันในหน้า (ส่งเข้า page.evaluate — ห้ามอ้างตัวแปรนอกฟังก์ชัน): FIT-CLIP เทียบกรอบ · ISO-LABEL · NATIVE-PICKER · DISABLED-NO-REASON (ชั้น "ปิดจนกรอกครบ") ·
//       TAP-44 ปุ่มหลัก · HSCROLL-EL ของกล่องห่อตารางที่ ≥ 1024
//   (3) ฟังก์ชันล้วนฝั่ง node: ความรุนแรงของ PAGE-CRASH (BLOCKED-BY-WALKER) · บีบ results.jsonl เหลือแถวล่าสุดต่อช่อง · ขนาดจอต่อ state · INV-LEAK · REFUSAL-LEAK · --only หลายค่า
//   (4) ชุดทดสอบตัวเอง (`walk-hr.mts --selftest`): ทุกกติกามี positive + negative control บน HTML คงที่ (ไม่มีเซิร์ฟเวอร์/ฐานข้อมูล)
// 🔴 ไฟล์นี้ไม่แตะฐานข้อมูล ไม่ import service ใด ๆ — ไม่ import hr-qc-env (walk-hr import อยู่แล้ว) ◂ HR VIS-5e

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

// ═══════════════════ 1. ข้อมูลเสริมของ walk seed ═══════════════════
/** ผู้ดูคีย์ของข้อสอบหน้าตั้งค่า (qc-hr-vis-5d `mk(...)`): MK = STAFF + hr.employee.create ทุกสาขา · MKB = เหมือนกัน สาขาหัวหิน · MP = MANAGER + คีย์เงินเดือน (read + pay) ทุกสาขา */
export const WALK_KEY_USERS = {
  "key-all": { code: "MK", email: "hr-qc-key-all@shark.local", name: "ผู้ถือคีย์พนักงาน ทุกสาขา (QC HR walk)", role: "STAFF", keys: { "hr.employee.create": true }, units: [] as string[] },
  "key-branch": { code: "MKB", email: "hr-qc-key-branch@shark.local", name: "ผู้ถือคีย์พนักงาน สาขาหัวหิน (QC HR walk)", role: "STAFF", keys: { "hr.employee.create": true }, units: ["huahin"] },
  "manager-payroll": { code: "MP", email: "hr-qc-manager-payroll@shark.local", name: "ผู้จัดการ + คีย์เงินเดือน (QC HR walk)", role: "MANAGER", keys: { "hr.payroll.read": true, "hr.payroll.pay": true }, units: [] as string[] },
} as const;
export type WalkKeyUser = keyof typeof WALK_KEY_USERS;

export type WalkEmp = {
  name: string; code: string; position: string; department: string; unit: "huahin" | "suanphueng";
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "DAILY" | "PROBATION";
  payType: "MONTHLY" | "DAILY" | "HOURLY"; baseSalarySatang: number; dailyRateSatang?: number; hourlyRateSatang?: number;
  /** inRuns = เริ่ม 24 เดือนก่อน (อยู่ในรอบรุ่น 2 ทุกรอบของ walk) · thisMonth = เริ่มวันที่ 1 เดือนนี้ (ไม่อยู่ในรอบใด — รอบของ walk อยู่ที่ −2 … −5) */
  start: "inRuns" | "thisMonth";
  phone?: string; profile?: Record<string, string>; sensitive?: { nationalId: string; bankName: string; bankAccountNo: string; bankAccountName: string };
};
/** สตริงเลขประจำตัว 13 หลักที่หลักตรวจถูก (ข้อมูลทดสอบ) */
export function thaiId(prefix12: string): string {
  const d = prefix12.split("").map(Number);
  return prefix12 + String((11 - (d.reduce((a, x, i) => a + x * (13 - i), 0) % 11)) % 10);
}
/** พนักงานเสริม 8 คน: ทะเบียน 14 → 22 คน (> PAGE_SIZE 20 ⇒ ตัวแบ่งหน้า) · ใหญ่ = ยอดหลักล้าน (Y17) + ภ.ง.ด.1 > 0 · ขวัญ/บีม = รายวัน/รายชั่วโมง · แก้วตา = เบอร์+อีเมล+ที่อยู่+ผู้ติดต่อฉุกเฉิน */
export const WALK_EMPLOYEES: Record<string, WalkEmp> = {
  big: { name: "ใหญ่", code: "EMP-W02", position: "ผู้จัดการทั่วไป", department: "บริหาร", unit: "huahin", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 125_000_000, start: "inRuns",
    profile: { addressLine: "1/1 ถ.ดำเนินเกษม", subdistrict: "หัวหิน", district: "หัวหิน", province: "ประจวบคีรีขันธ์", postcode: "77110" }, // ภ.ง.ด.1 ต้องมีที่อยู่ครบ (rdPersonFields) ◂
    sensitive: { nationalId: thaiId("110000000992"), bankName: "KBank", bankAccountNo: "0000099123", bankAccountName: "ใหญ่ ทดสอบ" } },
  daily: { name: "ขวัญ", code: "EMP-W03", position: "พนักงานเสิร์ฟ", department: "หน้าร้าน", unit: "huahin", employmentType: "DAILY", payType: "DAILY", baseSalarySatang: 0, dailyRateSatang: 42_000, start: "thisMonth" },
  hourly: { name: "บีม", code: "EMP-W04", position: "บาริสต้า", department: "บาร์", unit: "suanphueng", employmentType: "PART_TIME", payType: "HOURLY", baseSalarySatang: 0, hourlyRateSatang: 7_000, start: "thisMonth" },
  contact: { name: "แก้วตา", code: "EMP-W05", position: "แคชเชียร์", department: "หน้าร้าน", unit: "huahin", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 1_550_000, start: "thisMonth", phone: "0812345678",
    profile: { email: "kaewta.qc@shark.local", addressLine: "45/6 ซ.หัวหิน 51 ถ.เพชรเกษม", subdistrict: "หัวหิน", district: "หัวหิน", province: "ประจวบคีรีขันธ์", postcode: "77110", emergencyName: "สมใจ ทดสอบ", emergencyPhone: "0898765432", emergencyRelation: "มารดา" } },
  fill1: { name: "ปาล์ม", code: "EMP-W06", position: "พนักงานเสิร์ฟ", department: "หน้าร้าน", unit: "huahin", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 1_210_000, start: "thisMonth" },
  fill2: { name: "เฟิร์น", code: "EMP-W07", position: "ผู้ช่วยครัว", department: "ครัว", unit: "huahin", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 1_220_000, start: "thisMonth" },
  fill3: { name: "ใบเตย", code: "EMP-W08", position: "บาริสต้า", department: "บาร์", unit: "suanphueng", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 1_230_000, start: "thisMonth" },
  fill4: { name: "ต่าย", code: "EMP-W09", position: "พนักงานเสิร์ฟ", department: "หน้าร้าน", unit: "suanphueng", employmentType: "FULL_TIME", payType: "MONTHLY", baseSalarySatang: 1_240_000, start: "thisMonth" },
};
/** OT + เงินเพิ่มในแถวเดียว (r4b "OT plus another addition on one row"): น้ำฝน ค่าตำแหน่ง ฿500 ในงวดร่าง (นอกจาก OT 6 ชม. ที่มีอยู่) */
export const WALK_ALLOWANCE = { employee: "namfon", kind: "ALLOWANCE", amountSatang: 50_000, note: "ค่าตำแหน่ง (QC walk · OT + เงินเพิ่มในแถวเดียว)" } as const;
/** Y14: วันทำงานในงวดรอบร่าง — วันจันทร์–ศุกร์ทุกวัน 480 นาที · ยกเว้นคนนี้ = มีแถวแต่ workMin 0 ทุกวัน (ขาด) ⇒ เคส "0 วัน" / "—" (OQ5) */
export const WALK_WORKDAYS = { zeroEmployee: "pui", workMin: 480 } as const;
/** ข้อความของ walk ทุกตัว (ชื่อ ที่อยู่ ตำแหน่ง ฯลฯ) — walker นับเป็นข้อมูล ไม่ใช่ข้อความ UI ไทยบนหน้า en */
export const WALK_DATA_STRINGS: string[] = (() => {
  const out = new Set<string>();
  const visit = (x: unknown) => { if (typeof x === "string") { if (/[฀-๿]/.test(x)) out.add(x); } else if (x && typeof x === "object") Object.values(x).forEach(visit); };
  visit(WALK_EMPLOYEES); visit(WALK_KEY_USERS); visit(WALK_ALLOWANCE);
  return [...out];
})();

// ═══════════════════ 2. ฟังก์ชันในหน้า (page.evaluate) ═══════════════════
/** FIT-CLIP (VIS-5e แก้): box ที่เป็น <table> เอง ⇒ เทียบกับ "กรอบ" ของมัน (บรรพบุรุษตัวแรกที่มีขอบ/พื้น/เงา/overflow ≠ visible · ไม่มี = parent)
 *  แต่ก่อนใช้ตัวตารางเป็นกรอบของตัวเอง ⇒ ตารางกว้างกว่าการ์ดผ่านเสมอ · box ที่เป็นกล่องห่อ = เดิม (ตารางข้างในต้องไม่กว้างกว่า box) */
export function fitBoxOf(o: { box: string; cells: string; must: string }) {
  const box = document.querySelector(o.box) as HTMLElement | null;
  if (!box) return { missing: true, out: [] as string[], frame: "" };
  const framed = (e: HTMLElement) => { const cs = getComputedStyle(e); const bw = ["Top", "Right", "Bottom", "Left"].some((s) => parseFloat((cs as Any)[`border${s}Width`]) > 0 && (cs as Any)[`border${s}Style`] !== "none"); const bg = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor); return bw || !!bg || (cs.boxShadow && cs.boxShadow !== "none") || cs.overflowX !== "visible"; };
  const tbl = (box.tagName === "TABLE" ? box : box.querySelector("table")) as HTMLElement | null;
  let frame: HTMLElement = box;
  if (box.tagName === "TABLE") {
    let p = box.parentElement;
    while (p && p !== document.body && p.tagName !== "MAIN" && !framed(p)) p = p.parentElement;
    frame = (p && p !== document.body ? p : box.parentElement) ?? box;
  }
  const fr = frame.getBoundingClientRect();
  const inner = { left: fr.left + frame.clientLeft, right: fr.left + frame.clientLeft + frame.clientWidth };
  const name = `${frame.tagName.toLowerCase()}${frame.getAttribute("data-testid") ? `[${frame.getAttribute("data-testid")}]` : ""}`;
  const out: string[] = [];
  if (tbl) {
    const tr = tbl.getBoundingClientRect();
    if (frame !== box || box.tagName !== "TABLE") {
      if (tbl.scrollWidth > frame.clientWidth + 1 || tr.right > inner.right + 1 || tr.left < inner.left - 1) out.push(`table ${Math.round(Math.max(tbl.scrollWidth, tr.width))} > ${frame === box ? "box" : `container ${name}`} ${frame.clientWidth} (${Math.round(tr.left)}–${Math.round(tr.right)} vs ${Math.round(inner.left)}–${Math.round(inner.right)})`);
    }
  }
  const heads = Array.from(box.querySelectorAll("thead th")).filter((h) => (h as HTMLElement).getBoundingClientRect().width > 0).map((h) => (h as HTMLElement).innerText.trim());
  for (const c of Array.from(box.querySelectorAll(o.cells)) as HTMLElement[]) {
    const r = c.getBoundingClientRect();
    if (!r.width || getComputedStyle(c).display === "none") continue;
    const col = c.tagName === "TH" ? c.innerText.trim() : heads[Array.from(c.parentElement?.children ?? []).filter((x) => (x as HTMLElement).getBoundingClientRect().width > 0).indexOf(c)] ?? "?";
    if (r.right > inner.right + 1 || r.left < inner.left - 1) out.push(`${col}: cell ${Math.round(r.left)}–${Math.round(r.right)} outside ${frame === box ? "box" : name} ${Math.round(inner.left)}–${Math.round(inner.right)} «${c.innerText.trim().slice(0, 24)}»`);
  }
  if (o.must) for (const c of Array.from(document.querySelectorAll(o.must)) as HTMLElement[]) if (c.getBoundingClientRect().width > 0 && c.scrollWidth > c.clientWidth + 1) out.push(`clipped text «${c.innerText.trim().slice(0, 30)}» ${c.scrollWidth}>${c.clientWidth}`);
  return { missing: false, out, frame: name };
}

/** VIS-5e ข้อยืนยันใหม่ในหน้าเดียว: iso · picker · disabled (พร้อมชั้น) · tapPrimary · tableScroll (≥ 1024 เท่านั้น) */
export function v5eOf(o: { mobile: boolean; width: number; declared: string[] }) {
  const shown = (e: Element) => { const r = (e as HTMLElement).getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const desc = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}]` : ""}${el.className && typeof el.className === "string" ? "." + el.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : ""}`;
  const txt = (e: Element) => (((e as HTMLElement).innerText || e.getAttribute("aria-label") || (e as HTMLInputElement).value || "").trim().replace(/\s+/g, " ").slice(0, 40));
  // ISO-LABEL: YYYY-MM-DD ในข้อความที่มองเห็น (ไม่นับค่าในช่องกรอก/ตัวเลือก · href เป็น attribute อยู่แล้ว)
  const iso: string[] = [];
  const ISO = /(?<![\d-])\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?![\d-])/g;
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|SELECT|TEXTAREA)$/.test(p.tagName) || p.closest("select, textarea, [contenteditable], [data-iso-ok]") || !shown(p)) continue;
    const m = (n.textContent ?? "").match(ISO);
    if (m) for (const x of m) iso.push(`«${x}» in ${desc(p.closest("[data-testid]") ?? p)}`);
  }
  // NATIVE-PICKER: ช่อง date/time/month/week/datetime-local ที่มองเห็น (โปร่งใส/1 px ทับปุ่ม = ไม่นับ — แบบ "แตะเปิดปฏิทินของเครื่อง")
  const picker: string[] = [];
  for (const el of Array.from(document.querySelectorAll('input[type="date"], input[type="time"], input[type="month"], input[type="week"], input[type="datetime-local"]')) as HTMLInputElement[]) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!shown(el) || r.width < 4 || r.height < 4 || parseFloat(cs.opacity) < 0.05 || cs.clipPath === "inset(50%)" || cs.clip === "rect(0px, 0px, 0px, 0px)") continue;
    picker.push(`${desc(el)}[type=${el.type}]${el.name ? `[name=${el.name}]` : ""} in ${el.parentElement?.closest("[data-testid]")?.getAttribute("data-testid") ?? "-"}`);
  }
  // DISABLED-NO-REASON: ปุ่ม/ช่อง testid ที่ปิดอยู่ ไม่มี title/aria-describedby/data-reason · untilFilled = ชั้น "ปิดจนกรอกครบ":
  //   data-disabled-until="filled" หรือเป็นปุ่มส่งของฟอร์ม (form เดียวกัน · ไม่มี form = กล่อง testid ที่ใกล้ที่สุด) ที่ยังมีช่องที่มองเห็นว่างอยู่
  const disabled: { tid: string; untilFilled: boolean }[] = [];
  const empty = (f: HTMLInputElement) => (f.type === "checkbox" || f.type === "radio" ? !f.checked && f.required : !String(f.value ?? "").trim());
  for (const el of Array.from(document.querySelectorAll("[data-testid]")) as (HTMLElement & { disabled?: boolean })[]) {
    if (!(el.disabled || el.getAttribute("aria-disabled") === "true") || !shown(el) || el.getAttribute("title") || el.getAttribute("aria-describedby") || el.getAttribute("data-reason")) continue;
    let until = el.getAttribute("data-disabled-until") === "filled";
    if (!until && /^(BUTTON|INPUT)$/.test(el.tagName)) {
      const scope = (el as HTMLButtonElement).form ?? el.closest("form") ?? el.parentElement?.closest("[data-testid]") ?? null;
      if (scope) until = (Array.from(scope.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea')) as HTMLInputElement[]).some((f) => f !== el && !f.disabled && shown(f) && empty(f));
    }
    disabled.push({ tid: el.getAttribute("data-testid")!, untilFilled: until });
  }
  // TAP-44 ปุ่มหลัก (จอมือถือเท่านั้น): .btn-primary · button/input[type=submit] ที่มองเห็น < 44 px ด้านใดด้านหนึ่ง
  const tapPrimary: string[] = [];
  // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ "ซ่อนด้วยสายตา" = กล่อง ≤ 1×1 px และถูกตัดทิ้ง (clip: rect(0 0 0 0) แบบ Tailwind 3 · clip-path: inset(50%) แบบ Tailwind 4) — 1×1 ที่ไม่ถูกตัด / ปุ่มเล็กที่มองเห็น ยังนับ ◂
  const visuallyHidden = (e: Element) => { const r = (e as HTMLElement).getBoundingClientRect(), cs = getComputedStyle(e); return r.width <= 1 && r.height <= 1 && (/^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(cs.clip) || cs.clipPath === "inset(50%)"); };
  if (o.mobile) for (const el of Array.from(document.querySelectorAll('.btn-primary, button[type="submit"], input[type="submit"]'))) {
    if (!shown(el) || visuallyHidden(el)) continue; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ ปุ่มซ่อนสำหรับโปรแกรมอ่านจอ (sr-only: ≤ 1×1 + ตัดด้วย clip/clip-path) ไม่ใช่ปุ่มที่นิ้วกด — ไม่นับ ◂
    const r = (el as HTMLElement).getBoundingClientRect();
    if (r.height < 44 || r.width < 44) tapPrimary.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)} "${txt(el)}"`);
  }
  // HSCROLL-EL ของกล่องห่อตาราง ที่จอ ≥ 1024: FAIL เว้นแต่ตรงรายการประกาศ (matrix hscrollDeclared) — allowScroll/tableWrap แบบเหมาทั้งหน้าไม่ยกเว้นแล้ว
  const tableScroll: { el: string; sw: number; cw: number; declared: string }[] = [];
  if (o.width >= 1024) {
    const main = document.querySelector("main") ?? document.body;
    for (const el of Array.from(main.querySelectorAll("*")) as HTMLElement[]) {
      if (!(el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox !== "auto" && ox !== "scroll") continue;
      if (!el.querySelector(":scope > table, :scope > div > table")) continue;
      const hit = o.declared.find((s) => { try { return el.matches(s) || !!el.closest(s); } catch { return false; } }) ?? "";
      tableScroll.push({ el: desc(el), sw: el.scrollWidth, cw: el.clientWidth, declared: hit });
    }
  }
  return { iso: [...new Set(iso)], picker, disabled, tapPrimary, tableScroll };
}

// ═══════════════════ 3. ฟังก์ชันล้วนฝั่ง node ═══════════════════
export type Sev = "BLOCKER" | "FAIL" | "WARN" | "INFO";
/** PAGE-CRASH: หน้าพังหลังคำขอที่ walker ตัดเอง = WARN BLOCKED-BY-WALKER (ทุกทาง: โหลด · state.click · กดปุ่ม · press probe) · ก่อนมีคำขอ = FAIL PAGE-CRASH */
export function crashFinding(crash: string, blockedDuring: boolean, where: string): { sev: Sev; kind: string; detail: string } | null {
  if (!crash) return null;
  return blockedDuring
    ? { sev: "WARN", kind: "BLOCKED-BY-WALKER", detail: `${where} → "${crash}" after the walker blocked a request (not a page defect by itself)` }
    : { sev: "FAIL", kind: "PAGE-CRASH", detail: `${where} → "${crash}" before any request left` };
}
/** results.jsonl = 1 แถวต่อช่อง (แถวล่าสุดชนะ · บรรทัดเสียทิ้ง · ลำดับ = ครั้งล่าสุดที่เห็น) */
export function compactResults(text: string): { lines: string[]; kept: number; dropped: number } {
  const last = new Map<string, string>();
  let bad = 0, total = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    total++;
    try { const k = (JSON.parse(line) as { key?: string }).key; if (!k) { bad++; continue; } last.delete(k); last.set(k, line); } catch { bad++; }
  }
  return { lines: [...last.values()], kept: last.size, dropped: total - last.size };
}
/** ขนาดจอของ state: sizes (แทนชุดปริยาย) ∪ extraSizes ∪ matrix.extraSizesFor[id | prefix*] — ไม่ซ้ำ · เรียงตามลำดับใน matrix.sizes */
export function effectiveSizes(s: { id: string; sizes?: string[]; extraSizes?: string[] }, m: { sizes: { id: string; extra?: boolean }[]; extraSizesFor?: Record<string, string[]> }): string[] {
  const norm = (z: string) => m.sizes.find((x) => x.id === z || x.id.startsWith(z))?.id ?? z;
  const want = new Set<string>((s.sizes ?? m.sizes.filter((x) => !x.extra).map((x) => x.id)).map(norm));
  for (const z of s.extraSizes ?? []) want.add(norm(z));
  for (const [k, zs] of Object.entries(m.extraSizesFor ?? {})) if (k.startsWith("$") ? false : k.endsWith("*") ? s.id.startsWith(k.slice(0, -1)) : s.id === k) for (const z of zs) want.add(norm(z));
  return m.sizes.map((x) => x.id).filter((id) => want.has(id)).concat([...want].filter((z) => !m.sizes.some((x) => x.id === z)));
}
/** ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ #16: แทน {key} ใน path/selector — คีย์มีตัวเลขได้ ({emp.fill1}) · ไม่รู้จัก/ว่าง = โยน · เหลือ {…} = โยน (เดิมปล่อยผ่านเงียบ ๆ) ◂ */
export function fillTpl(tpl: string, ids: Record<string, string>): string {
  const out = tpl.replace(/\{([a-zA-Z][a-zA-Z0-9.]*)\}/g, (_m, k: string) => {
    if (!(k in ids) || !ids[k]) throw new Error(`ไม่รู้จักค่า {${k}} ใน "${tpl}"`);
    return ids[k]!;
  });
  if (/\{[^}]*\}/.test(out)) throw new Error(`เหลือ placeholder ที่แทนไม่ได้ใน "${out}"`);
  return out;
}
/** INV-LEAK: แถวทะเบียนที่ hiddenFor บทบาทนี้ แต่มี testid ตรงบนหน้า */
export function invLeaks(inv: { testid: string; hiddenFor?: string[]; re: RegExp }[], testids: string[], role: string | null): string[] {
  if (!role) return [];
  return inv.filter((r) => (r.hiddenFor ?? []).includes(role) && testids.some((t) => r.re.test(t))).map((r) => `${r.testid} hiddenFor ${role}`);
}
/** REFUSAL-LEAK: ชื่อพนักงานบนหน้าปฏิเสธ (ขอบเขตอักษรไทยทั้งสองข้าง: "เจ" ไม่ตรง "เจ้าของร้าน") */
export function refusalLeakNames(leafText: string, names: string[]): string[] {
  return names.filter((n) => new RegExp(`(?<![\u0E01-\u0E4E])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\u0E01-\u0E4E])`).test(leafText));
}
/** --only รับหลายค่าคั่นด้วยจุลภาค: id ตรง · ขึ้นต้นด้วย · ชื่อแถว (เช่น `--only refusal,cov-` = กวาดหน้าปฏิเสธ + ช่องครอบคลุมเท่านั้น) */
export function onlyMatch(only: string | undefined, c: { state: string; row: string }): boolean {
  if (!only) return true;
  return only.split(",").map((x) => x.trim()).filter(Boolean).some((o) => c.state === o || c.state.startsWith(o) || c.row === o);
}

// ═══════════════════ 4. ชุดทดสอบตัวเอง (HTML คงที่) ═══════════════════
const CSS = `<style>body{margin:0;font:14px sans-serif}.card{border:1px solid #ccc;padding:8px;width:400px;overflow:hidden}.btn{display:inline-block;padding:4px 8px}.btn-primary{background:#111;color:#fff}.tall{height:3000px}</style>`;
export const FIXTURES: Record<string, string> = {
  fitPos: `${CSS}<main><div class="card" data-testid="card"><table data-testid="t" style="width:600px;table-layout:fixed"><thead><tr><th>ชื่อ</th><th>สุทธิ</th><th>สถานะ</th></tr></thead><tbody><tr><td>น้ำฝน</td><td>฿1,250,000.00</td><td>ร่าง</td></tr></tbody></table></div></main>`,
  fitNeg: `${CSS}<main><div class="card" data-testid="card"><table data-testid="t" style="width:100%"><thead><tr><th>ชื่อ</th><th>สุทธิ</th></tr></thead><tbody><tr><td>น้ำฝน</td><td>฿16,000.00</td></tr></tbody></table></div></main>`,
  fitWrapPos: `${CSS}<main><div class="card" data-testid="w"><table style="width:700px"><tr><td>a</td><td>b</td></tr></table></div></main>`,
  isoPos: `${CSS}<main><p data-testid="lbl">งวด 2030-01-15 ถึง 2030-01-31</p></main>`,
  isoNeg: `${CSS}<main><input data-testid="d" value="2030-01-15"><a href="/x?day=2030-01-15">วันนี้</a><select><option>2030-01-15</option></select><span style="display:none">2030-01-15</span><p>14 พ.ย. 2569 · EMP-2030-01 · 12030-01-150</p></main>`,
  pickerPos: `${CSS}<main><div data-testid="f"><input type="date" name="from"><input type="time" name="at"></div></main>`,
  pickerNeg: `${CSS}<main><input type="text" value="14 พ.ย. 2569"><input type="date" style="position:absolute;opacity:0;width:1px;height:1px"><input type="hidden" value="2030-01-15"><input type="date" style="display:none"></main>`,
  disPos: `${CSS}<main><div data-testid="box"><button data-testid="x-save" class="btn btn-primary" disabled>บันทึก</button></div></main>`,
  disNeg: `${CSS}<main><form data-testid="frm"><input name="name" value=""><button type="submit" data-testid="x-add" class="btn btn-primary" disabled>เพิ่ม</button></form><button data-testid="x-del" disabled title="ลบไม่ได้ — มีรอบจ่ายแล้ว">ลบ</button><button data-testid="x-mark" disabled data-disabled-until="filled">ส่ง</button></main>`,
  tapPos: `${CSS}<main><button class="btn btn-primary" style="height:32px">บันทึก</button></main>`,
  tapNeg: `${CSS}<main><button class="btn btn-primary" style="height:48px;min-width:96px">บันทึก</button><button class="btn btn-ghost" style="height:30px">ยกเลิก</button></main>`,
  // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ TAP-44 ปุ่มซ่อน sr-only (ทั้งแบบ clip-path ของ Tailwind 4 และ clip ของ Tailwind 3) = ไม่นับ · 1×1 ที่ไม่ถูกตัด + ปุ่ม 32 px ข้างปุ่มซ่อน = ยังนับ ◂
  tapSrNeg: `${CSS}<main><form><input name="q"><button type="submit" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border-width:0">ค้นหา</button><button type="submit" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border-width:0">ไป</button></form></main>`,
  tapSrPos: `${CSS}<main><form><button type="submit" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);border-width:0">ค้นหา</button><button type="submit" style="width:1px;height:1px;padding:0;overflow:hidden;border-width:0">x</button><button type="submit" class="btn btn-primary" style="height:32px">บันทึก</button></form></main>`,
  scrollPos: `${CSS}<main><div data-testid="wrap" style="overflow-x:auto;width:500px"><table style="width:900px"><tr><td>a</td></tr></table></div></main>`,
  scrollNeg: `${CSS}<main><div data-testid="wrap" style="overflow-x:auto;width:500px"><table style="width:400px"><tr><td>a</td></tr></table></div></main>`,
  tall: `${CSS}<header style="position:sticky;top:0;background:#fff">HEAD</header><main class="tall"><a id="far" style="position:absolute;top:2500px">far</a></main>`,
};
type Check = { rule: string; control: "positive" | "negative"; ok: boolean; got: string };
/** รันทุก control — page = puppeteer Page (ตั้ง window.__name แล้ว) · คืนรายการผล (ok = กติกาทำตามที่ควร) */
export async function selfTest(page: Any): Promise<Check[]> {
  const out: Check[] = [];
  const at = async (k: string, w = 1440, h = 900, mobile = false) => { await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile }); await page.setContent(FIXTURES[k]!, { waitUntil: "load" }); };
  const push = (rule: string, control: Check["control"], ok: boolean, got: unknown) => out.push({ rule, control, ok, got: JSON.stringify(got).slice(0, 220) });
  // (b) FIT-CLIP
  await at("fitPos"); let f = await page.evaluate(fitBoxOf, { box: '[data-testid="t"]', cells: "th, td", must: "" });
  push("FIT-CLIP table-as-box wider than its card", "positive", f.out.length > 0 && /container div\[card\]/.test(f.out.join(" ")), f.out);
  await at("fitNeg"); f = await page.evaluate(fitBoxOf, { box: '[data-testid="t"]', cells: "th, td", must: "" });
  push("FIT-CLIP table fits its card", "negative", f.out.length === 0 && !f.missing, f.out);
  await at("fitWrapPos"); f = await page.evaluate(fitBoxOf, { box: '[data-testid="w"]', cells: "td", must: "" });
  push("FIT-CLIP wrapper box (old path kept)", "positive", f.out.some((x: string) => x.startsWith("table")), f.out);
  // (d) ISO-LABEL · NATIVE-PICKER · DISABLED · TAP-44
  const v = async (k: string, w = 1440, mobile = false, declared: string[] = []) => { await at(k, w, mobile ? 844 : 900, mobile); return page.evaluate(v5eOf, { mobile, width: w, declared }); };
  let r = await v("isoPos"); push("ISO-LABEL raw YYYY-MM-DD in text", "positive", r.iso.length === 2, r.iso);
  r = await v("isoNeg"); push("ISO-LABEL input value / href / option / hidden / Thai date / longer digit runs", "negative", r.iso.length === 0, r.iso);
  r = await v("pickerPos"); push("NATIVE-PICKER visible date+time", "positive", r.picker.length === 2, r.picker);
  r = await v("pickerNeg"); push("NATIVE-PICKER text / transparent 1px / hidden", "negative", r.picker.length === 0, r.picker);
  r = await v("disPos"); push("DISABLED-NO-REASON no reason, nothing to fill → FAIL class", "positive", r.disabled.length === 1 && r.disabled[0].untilFilled === false, r.disabled);
  r = await v("disNeg"); push("DISABLED-NO-REASON until-filled form / title / data-disabled-until", "negative", r.disabled.length === 2 && r.disabled.every((d: Any) => d.untilFilled), r.disabled);
  r = await v("tapPos", 390, true); push("TAP-44 primary 32 px at 390", "positive", r.tapPrimary.length === 1, r.tapPrimary);
  r = await v("tapNeg", 390, true); push("TAP-44 primary 48 px · small ghost not primary", "negative", r.tapPrimary.length === 0, r.tapPrimary);
  r = await v("tapPos", 1440, false); push("TAP-44 primary rule only at mobile sizes", "negative", r.tapPrimary.length === 0, r.tapPrimary);
  r = await v("tapSrNeg", 390, true); push("TAP-44 sr-only submit (clip-path inset(50%) · clip rect 0) not counted", "negative", r.tapPrimary.length === 0, r.tapPrimary); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
  r = await v("tapSrPos", 390, true); push("TAP-44 unclipped 1×1 submit + visible 32 px still counted next to an sr-only one", "positive", r.tapPrimary.length === 2 && r.tapPrimary.some((x: string) => /1×1/.test(x)) && r.tapPrimary.some((x: string) => /×32/.test(x)), r.tapPrimary); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
  // (c) table wrapper h-scroll ≥ 1024
  r = await v("scrollPos", 1440); push("HSCROLL-EL table wrapper at 1440 undeclared → FAIL", "positive", r.tableScroll.length === 1 && !r.tableScroll[0].declared, r.tableScroll);
  r = await v("scrollPos", 1440, false, ['[data-testid="wrap"]']); push("HSCROLL-EL declared wrapper → WARN", "negative", r.tableScroll.length === 1 && !!r.tableScroll[0].declared, r.tableScroll);
  r = await v("scrollPos", 390, true); push("HSCROLL-EL table wrapper rule not applied < 1024", "negative", r.tableScroll.length === 0, r.tableScroll);
  r = await v("scrollNeg", 1440); push("HSCROLL-EL no overflow", "negative", r.tableScroll.length === 0, r.tableScroll);
  // (f) full-page capture from scroll top
  await at("tall"); await page.evaluate("window.scrollTo(0, 2000)");
  const before = (await page.evaluate("window.scrollY")) as number;
  await scrollTop(page);
  const after = (await page.evaluate("window.scrollY")) as number;
  push("SCROLL-TOP before full-page shot (control: page was scrolled)", "positive", before >= 1500 && after === 0, { before, after });
  // (a) PAGE-CRASH after the walker's own blocked POST
  const c1 = crashFinding("This page couldn't load", true, "pressed x"), c2 = crashFinding("This page couldn't load", false, "pressed x"), c3 = crashFinding("", true, "load");
  push("PAGE-CRASH after blocked POST → WARN BLOCKED-BY-WALKER", "positive", c1?.sev === "WARN" && c1.kind === "BLOCKED-BY-WALKER", c1);
  push("PAGE-CRASH with no request → FAIL PAGE-CRASH", "negative", c2?.sev === "FAIL" && c2.kind === "PAGE-CRASH", c2);
  push("no crash → no finding", "negative", c3 === null, c3);
  // (e) results.jsonl one row per cell
  const jl = [`{"key":"a","n":1}`, `{"key":"b","n":1}`, `broken`, `{"key":"a","n":2}`, ``].join("\n");
  const cr = compactResults(jl);
  push("results.jsonl duplicate key → latest kept", "positive", cr.kept === 2 && cr.lines[1] === `{"key":"a","n":2}` && cr.dropped === 2, cr);
  const cr2 = compactResults(`{"key":"a"}\n{"key":"b"}\n`);
  push("results.jsonl unique keys unchanged", "negative", cr2.kept === 2 && cr2.dropped === 0, cr2);
  // sizes
  const MS = { sizes: [{ id: "1440x900" }, { id: "1024x768" }, { id: "390x844" }, { id: "1280x800", extra: true }, { id: "1366x768", extra: true }, { id: "1536x864", extra: true }], extraSizesFor: { "14v-*": ["1280x800", "1366x768", "1536x864"], "15-law": ["1536x864"] } };
  push("sizes: extraSizesFor prefix 14v-*", "positive", effectiveSizes({ id: "14v-settings-pay" }, MS).join() === "1440x900,1024x768,390x844,1280x800,1366x768,1536x864", effectiveSizes({ id: "14v-settings-pay" }, MS));
  push("sizes: exact key + explicit sizes kept", "positive", effectiveSizes({ id: "15-law", sizes: ["1440x900"], extraSizes: ["1280"] }, MS).join() === "1440x900,1280x800,1536x864", effectiveSizes({ id: "15-law", sizes: ["1440x900"], extraSizes: ["1280"] }, MS));
  push("sizes: other states unchanged", "negative", effectiveSizes({ id: "16-approvals" }, MS).join() === "1440x900,1024x768,390x844" && effectiveSizes({ id: "15-law-x" }, MS).length === 3, effectiveSizes({ id: "16-approvals" }, MS));
  // O18 INV-LEAK / REFUSAL-LEAK still fire
  const inv = [{ testid: "hr-people-add", hiddenFor: ["staff", "member"], re: /^hr-people-add$/ }, { testid: "hr-run2-row-*", hiddenFor: ["manager"], re: /^hr-run2-row-.+$/ }];
  push("INV-LEAK hidden row seen by that role", "positive", invLeaks(inv, ["hr-people-add", "x"], "staff").length === 1 && invLeaks(inv, ["hr-run2-row-abc"], "manager").length === 1, invLeaks(inv, ["hr-people-add"], "staff"));
  push("INV-LEAK other role / row not seen / no role", "negative", invLeaks(inv, ["hr-people-add"], "owner").length === 0 && invLeaks(inv, ["y"], "staff").length === 0 && invLeaks(inv, ["hr-people-add"], null).length === 0, []);
  push("REFUSAL-LEAK employee name on refusal page", "positive", refusalLeakNames("ไม่พบหน้านี้\nน้ำฝน", ["น้ำฝน", "เจ"]).join() === "น้ำฝน", refusalLeakNames("ไม่พบหน้านี้\nน้ำฝน", ["น้ำฝน", "เจ"]));
  push("REFUSAL-LEAK name inside a Thai word (เจ ⊂ เจ้าของร้าน)", "negative", refusalLeakNames("ติดต่อเจ้าของร้าน", ["เจ", "ต้น"]).length === 0, []);
  // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec #16 ▸ placeholder fill ◂
  const ft = (t: string) => { try { return fillTpl(t, { hr: "S1", "emp.fill1": "E9", "emp.empty": "" }); } catch { return "throw"; } };
  push("FILL {emp.fill1} (digit in the key) + {hr} resolved", "positive", ft('/app/sys/{hr}/x [data-testid="hr-people-more-{emp.fill1}"]') === '/app/sys/S1/x [data-testid="hr-people-more-E9"]', ft("{emp.fill1}"));
  push("FILL unknown · empty · malformed placeholder throws (never left in the selector)", "negative", ["{emp.nobody1}", "{emp.empty}", "{emp_fill1}", "{1}"].every((t) => ft(t) === "throw"), ["{emp.nobody1}", "{emp.empty}", "{emp_fill1}", "{1}"].map(ft));
  push("--only refusal,cov- picks refusals + coverage only", "positive", onlyMatch("refusal,cov-", { state: "r-law", row: "refusal" }) && onlyMatch("refusal,cov-", { state: "cov-15-law", row: "cov" }) && !onlyMatch("refusal,cov-", { state: "15-law", row: "15" }), []);
  return out;
}
/** ภาพเต็มหน้าเริ่มที่บนสุดเสมอ (E2: ภาพ extra/ ถูกถ่ายตอนเลื่อนลง ชื่อหน้าหายใต้แถบบน) */
export async function scrollTop(page: Any): Promise<void> {
  await page.evaluate("window.scrollTo(0, 0); document.scrollingElement && (document.scrollingElement.scrollTop = 0)");
  await new Promise((x) => setTimeout(x, 150));
}
