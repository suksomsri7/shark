// probe-trips-book-a11y.mts — ส่วน --a11y ของ probe-trips-book.mts (ใบ W1.5 §1.2 B1–B8 B10 B11 · B9 = ใบ b) · ผู้เขียนข้อสอบ W1.5a รอบ 0 (2 ธ.ค. 2569)
// builder ห้ามแก้ (แย้ง = wo-notes) · เรียกจาก probe-trips-book.mts เท่านั้น (ไม่มี main ของตัวเอง)
// ตัวตรวจที่เขียนเองเป็นเกณฑ์ · axe-core 4.11.1 (ทรี crm · ฉีดด้วย addScriptTag · ไม่แตะ package.json) เป็นตัวตรวจไขว้แบบรายงาน
// 3 ตราสินค้า (B1 B10): none = ลบสีแบรนด์ · seed = ค่าเดิมของร้าน seed (ไม่มีแถว/ไม่มีสี ⇒ เท่ากับ none — รายงานไว้) · yellow = #facc15
//   ตั้งผ่าน TenantBranding ของร้าน seed (brandColor + brandFg ตาม pickReadableFg แบบเดียวกับบริการ branding) · คืนแถวเดิมทุกช่องใน finally (ไม่มีแถวเดิม ⇒ ลบแถวที่สร้าง)
// จอ 390 (isMobile) + 1440 · th/en · ข้อที่ตกมีป้าย src: "book" = อยู่ใน [data-testid=book-shell] หรือหน้าไม่พบของ /book · "branding" = ตัวอักษรบนพื้นสีแบรนด์ (G7 · หนี้ branding) · "other" = นอกนั้น (ตัวประกาศเส้นทางของ Next ฯลฯ)
// เกณฑ์ (ใบ): B1 ≥ 4.5 (≥ 3 เมื่อ ≥ 24px หรือ ≥ 18.66px หนา ≥ 600) · พื้นลาย/ภาพ ⇒ unknown (ไม่นับผ่าน) · B2 ≥ 14px · B3 หลัก ≥ 44×44 ทุกเป้า ≥ 24×24 (ลิงก์ในย่อหน้ายกเว้น)
//   B4 ชื่อ accessible (AX tree) · B5 Tab: วงโฟกัส · ไม่ถูกบัง (elementFromPoint) · ลำดับตาม DOM · B6 จอ 320 ไม่ล้น · B7 reduced-motion ⇒ ไม่มีแอนิเมชัน · B8 หลังกด +/− อยู่ที่ #book-select
//   B10 ขอบ [data-selected=true] + สัญลักษณ์ "เลือกอยู่" ในคำอธิบาย ≥ 3 กับพื้นด้านนอก · B11 ระยะตัวอักษร WCAG 1.4.12 ⇒ ไม่ล้น/ถูกตัด (กล่อง truncate รายงานแยก)
import type { PBrowser, PPage, PageId } from "./probe-trips-book.mjs";

const AXE = "/root/projects/crm/node_modules/axe-core/axe.min.js";
const YELLOW = "#facc15";
const SPACING_CSS = "*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}";
type Ctx = { brands?: string[] | null; browser: PBrowser; base: string; p5: string; langs: string[]; ids: PageId[]; pathOf: (id: PageId, lang: string, p5?: string) => string; nextIp: () => string; shop: string; expect: Record<PageId, number> };
type Fail = { b: string; src: string; where: string; detail: string };

/** ฟังก์ชันในหน้า (ส่งเป็นข้อความ — ไม่ผ่านตัวแปลงของ tsx) · คืนรายการข้อตก B1 B2 B3 B6 B10 B11 */
const PAGE_CHECKS = String.raw`(() => {
  const out = []; const vw = document.documentElement.clientWidth;
  // ตัวควบคุม (positive control): ตัวอักษร 12px สี #888 บนพื้น color-mix 8% ⇒ ต้องติด B1 + B2 · ตัวควบคุมไม่ติด ⇒ ข้อ CTL
  const ctl = document.createElement("p"); ctl.id = "__probe_ctl"; ctl.textContent = "ctl"; ctl.setAttribute("style", "position:absolute;left:0;top:0;margin:0;font-size:12px;color:#888;background:color-mix(in srgb, #1d4ed8 8%, white)"); document.body.appendChild(ctl);
  const parse = (c) => { c = c || ""; let m = /rgba?\(([^)]+)\)/.exec(c); if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = /color\(srgb\s+([^)]+)\)/.exec(c); if (m) { const p = m[1].split(/[ \/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; } return null; }; // color-mix() ⇒ color(srgb …)
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage && s.backgroundImage !== "none") return { unknown: true }; const c = parse(s.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } } let bg = [255, 255, 255, 1]; for (const l of layers.reverse()) bg = over(l, bg); return { c: bg, el }; };
  const accent = parse(getComputedStyle(document.querySelector('[data-testid="book-shell"]') || document.body).getPropertyValue("--color-accent").trim().replace(/^#(..)(..)(..)$/, (_, r, g, b) => "rgb(" + parseInt(r, 16) + "," + parseInt(g, 16) + "," + parseInt(b, 16) + ")"));
  const srcOf = (el) => (el.closest('[data-testid="book-shell"],[data-testid^="book-"]') ? "book" : "other");
  const where = (el) => { const t = el.closest("[data-testid]"); return (t ? t.getAttribute("data-testid") + " › " : "") + el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(/\s+/).slice(0, 3).join(".") : ""); };
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0 && !el.closest("[aria-hidden=true],.sr-only,[hidden]"); };
  const texts = new Set(); const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = tw.nextNode(); n; n = tw.nextNode()) if (n.textContent.trim() && n.parentElement && !["SCRIPT", "STYLE", "NOSCRIPT"].includes(n.parentElement.tagName)) texts.add(n.parentElement);
  for (const el of texts) { if (!visible(el)) continue; const s = getComputedStyle(el); const px = parseFloat(s.fontSize), w = Number(s.fontWeight) || 400;
    if (px < 14) out.push({ b: "B2", src: srcOf(el), where: where(el), detail: px + "px · " + el.textContent.trim().slice(0, 30) });
    if (el.closest(":disabled,[aria-disabled=true]")) continue; const bg = bgOf(el); if (bg.unknown) { out.push({ b: "B1", src: srcOf(el), where: where(el), detail: "unknown (พื้นลาย/ภาพ)" }); continue; }
    const fg = parse(s.color); if (!fg) continue; const r = ratio(over(fg, bg.c), bg.c); const need = px >= 24 || (px >= 18.66 && w >= 600) ? 3 : 4.5;
    if (r < need) { const brandBg = accent && bg.c.slice(0, 3).every((v, i) => Math.abs(v - accent[i]) < 1); out.push({ b: "B1", src: brandBg ? "branding" : srcOf(el), where: where(el), detail: r.toFixed(2) + " < " + need + " · " + s.color + " on rgb(" + bg.c.slice(0, 3).map(Math.round) + ") · " + el.textContent.trim().slice(0, 30) }); } }
  for (const el of document.querySelectorAll("a[href],button,select,textarea,input:not([type=hidden]),summary,[role=button]")) {
    if (!visible(el) && !(el.tagName === "INPUT" && el.closest("label"))) continue; const box = el.matches("input[type=checkbox],input[type=radio]") && el.closest("label") ? el.closest("label") : el; const r = box.getBoundingClientRect();
    const inline = el.tagName === "A" && el.closest("p,li") && (el.closest("p,li").textContent.trim().length > el.textContent.trim().length + 2);
    const main = !inline && (el.matches("button,[role=button],a[href],summary") || box !== el); const min = main ? 44 : 24;
    if (!inline && (r.width + 0.5 < min || r.height + 0.5 < min)) out.push({ b: "B3", src: srcOf(el), where: where(box), detail: Math.round(r.width) + "×" + Math.round(r.height) + " < " + min });
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push({ b: "B6", src: "book", where: "document", detail: "scrollWidth " + document.documentElement.scrollWidth + " > " + vw });
  const marks = [...document.querySelectorAll('[data-selected="true"]'), ...document.querySelectorAll('[data-testid="book-legend"] li:first-child [aria-hidden="true"]')];
  for (const el of marks) { if (!visible(el)) continue; const s = getComputedStyle(el); const bc = parse(s.borderTopColor); const bg = bgOf(el.parentElement); if (!bc || bg.unknown) continue; const r = ratio(over(bc, bg.c), bg.c); if (r < 3) out.push({ b: "B10", src: srcOf(el), where: where(el), detail: r.toFixed(2) + " < 3 · " + s.borderTopColor + " on rgb(" + bg.c.slice(0, 3).map(Math.round) + ")" }); }
  ctl.remove(); const mine = out.filter((f) => f.where.indexOf("__probe_ctl") >= 0 || f.detail.indexOf(" · ctl") >= 0); const rest = out.filter((f) => mine.indexOf(f) < 0);
  for (const b of ["B1", "B2"]) if (!mine.some((f) => f.b === b)) rest.push({ b: "CTL", src: "probe", where: "__probe_ctl", detail: "ตัวตรวจ " + b + " ไม่จับตัวควบคุม" });
  return rest;
})()`;
const SPACING_CHECK = String.raw`(() => { const out = []; const ctl = document.createElement("div"); ctl.id = "__probe_ctl"; ctl.textContent = "ctl ctl ctl ctl"; ctl.setAttribute("style", "position:absolute;left:0;top:0;width:20px;height:10px;overflow:hidden;white-space:nowrap"); document.body.appendChild(ctl);
  for (const el of document.querySelectorAll("body *")) { const s = getComputedStyle(el); if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
  if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) { const t = el.closest("[data-testid]"); out.push({ b: s.textOverflow === "ellipsis" ? "B11-truncate" : "B11", src: el.closest('[data-testid^="book-"]') ? "book" : "other", where: (t ? t.getAttribute("data-testid") + " › " : "") + el.tagName.toLowerCase(), detail: el.scrollWidth + "×" + el.scrollHeight + " > " + el.clientWidth + "×" + el.clientHeight + " · " + (el.textContent || "").trim().slice(0, 30), ctl: el === ctl }); } }
  ctl.remove(); const rest = out.filter((f) => !f.ctl); if (rest.length === out.length) rest.push({ b: "CTL", src: "probe", where: "__probe_ctl", detail: "ตัวตรวจ B11 ไม่จับตัวควบคุม" }); return rest.map(({ ctl: _c, ...f }) => f); })()`;
const FOCUS_INFO = String.raw`(() => { const el = document.activeElement; if (!el || el === document.body) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect();
  const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1); const hit = document.elementFromPoint(cx, cy);
  const all = [...document.querySelectorAll("*")]; const t = el.closest("[data-testid]");
  return { idx: all.indexOf(el), where: (t ? t.getAttribute("data-testid") + " › " : "") + el.tagName.toLowerCase(), ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== "none"),
    covered: !(hit && (hit === el || el.contains(hit) || hit.contains(el) || (el.labels && [...el.labels].some((l) => l.contains(hit))))), coveredBy: hit ? hit.tagName.toLowerCase() + (hit.closest("[data-testid]") ? "@" + hit.closest("[data-testid]").getAttribute("data-testid") : "") : null, book: !!el.closest('[data-testid^="book-"]') }; })()`;
const INTERACTIVE = new Set(["link", "button", "checkbox", "radio", "textbox", "combobox", "spinbutton", "menuitem", "switch", "tab", "searchbox", "slider"]);

async function newPage(c: Ctx, width: number, opts: { reduced?: boolean } = {}): Promise<{ page: PPage; close: () => Promise<void> }> {
  const ctx = await c.browser.createBrowserContext(); const page = await ctx.newPage();
  await page.setViewport({ width, height: width < 600 ? 844 : 900, deviceScaleFactor: width < 600 ? 2 : 1, isMobile: width < 600, hasTouch: width < 600 });
  await page.setExtraHTTPHeaders({ "x-forwarded-for": c.nextIp() });
  if (opts.reduced) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  return { page, close: () => ctx.close().catch(() => undefined) };
}

async function checkPage(c: Ctx, id: PageId, lang: string, width: number): Promise<{ status: number; fails: Fail[]; axe: unknown }> {
  const { page, close } = await newPage(c, width, { reduced: true });
  const fails: Fail[] = [];
  try {
    const resp = await page.goto(`${c.base}${c.pathOf(id, lang, c.p5)}`, { waitUntil: "networkidle2", timeout: 90_000 });
    await new Promise((r) => setTimeout(r, 800));
    fails.push(...(await page.evaluate<Fail[]>(PAGE_CHECKS)));
    const anim = await page.evaluate<number>("document.getAnimations().length");
    if (anim > 0) fails.push({ b: "B7", src: "book", where: "document", detail: `${anim} แอนิเมชันภายใต้ prefers-reduced-motion` });
    // B4 ชื่อ accessible (AX tree เต็ม)
    const cdp = await page.createCDPSession();
    const ax = (await cdp.send("Accessibility.getFullAXTree")) as { nodes: { ignored?: boolean; role?: { value?: string }; name?: { value?: string } }[] };
    for (const n of ax.nodes) if (!n.ignored && INTERACTIVE.has(String(n.role?.value)) && !String(n.name?.value ?? "").trim()) fails.push({ b: "B4", src: "book", where: String(n.role?.value), detail: "ไม่มีชื่อ" });
    await cdp.detach().catch(() => undefined);
    // B5 Tab ไล่ทั้งหน้า (สูงสุด 120 ครั้ง · วนกลับต้น ⇒ จบ)
    let last = -1;
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate<{ idx: number; where: string; ring: boolean; covered: boolean; coveredBy: string | null; book: boolean } | null>(FOCUS_INFO);
      if (!f) { if (i > 0) break; continue; } // ออกนอกเอกสาร = ครบรอบ
      if (f.idx === last) continue;
      if (f.idx < last) { const back = await page.evaluate<boolean>("document.activeElement === [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]')].find((e) => e.tabIndex >= 0 && !e.disabled)"); if (!back) fails.push({ b: "B5", src: f.book ? "book" : "other", where: f.where, detail: "ลำดับ Tab ไม่ตาม DOM" }); break; }
      last = f.idx;
      if (!f.ring) fails.push({ b: "B5", src: f.book ? "book" : "other", where: f.where, detail: "ไม่เห็นวงโฟกัส" });
      if (f.covered) fails.push({ b: "B5", src: f.book ? "book" : "other", where: f.where, detail: `ถูกบังโดย ${f.coveredBy}` });
    }
    // axe ไขว้ (รายงาน)
    let axe: unknown = null;
    try {
      await page.addScriptTag({ path: AXE });
      axe = await page.evaluate(`axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }).then((r) => r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0] && v.nodes[0].target.join(" ") })))`);
    } catch (e) { axe = `axe ไม่ได้: ${String(e).slice(0, 100)}`; }
    return { status: resp?.status() ?? 0, fails, axe };
  } finally { await close(); }
}

async function extraChecks(c: Ctx, lang: string): Promise<Fail[]> {
  const fails: Fail[] = [];
  // B6 จอ 320 (ทุกหน้า)
  for (const id of c.ids) {
    if (id === "P5" && !c.p5) continue;
    const { page, close } = await newPage(c, 320);
    try { await page.goto(`${c.base}${c.pathOf(id, lang, c.p5)}`, { waitUntil: "networkidle2", timeout: 90_000 }); const sw = await page.evaluate<number>("document.documentElement.scrollWidth"); if (sw > 321) fails.push({ b: "B6", src: "book", where: `${id} @320`, detail: `scrollWidth ${sw}` }); } finally { await close(); }
  }
  // B11 ระยะตัวอักษร (390 + 1440 · P1–P4)
  for (const id of c.ids.filter((x) => ["P1", "P2", "P3", "P4", "P5"].includes(x) && (x !== "P5" || c.p5))) for (const w of [390, 1440]) {
    const { page, close } = await newPage(c, w);
    try {
      await page.goto(`${c.base}${c.pathOf(id, lang, c.p5)}`, { waitUntil: "networkidle2", timeout: 90_000 });
      await page.evaluate(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(SPACING_CSS)}; document.head.appendChild(s); })()`);
      await new Promise((r) => setTimeout(r, 300));
      for (const f of await page.evaluate<Fail[]>(SPACING_CHECK)) fails.push({ ...f, where: `${id} @${w} ${f.where}` });
    } finally { await close(); }
  }
  // B8 หลังกด + ในแผงเลือก (P4) ⇒ hash #book-select และกล่องอยู่ในจอ
  if (c.ids.includes("P4")) {
    const { page, close } = await newPage(c, 390);
    try {
      await page.goto(`${c.base}${c.pathOf("P4", lang)}`, { waitUntil: "networkidle2", timeout: 90_000 });
      const sel = await page.evaluate<string | null>(String.raw`(() => { const b = [...document.querySelectorAll('#book-select form[method="get" i] button, #book-select form:not([method]) button')].find((x) => !x.disabled && /\+|เพิ่ม|add|increase/i.test((x.getAttribute("aria-label") || "") + x.textContent)); if (!b) return null; b.setAttribute("data-probe-plus", "1"); return '[data-probe-plus="1"]'; })()`);
      if (!sel) fails.push({ b: "B8", src: "book", where: "P4", detail: "หาปุ่ม + ในแผงเลือกไม่เจอ" });
      else {
        await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 90_000 }), page.click(sel)]);
        const st = await page.evaluate<{ hash: string; top: number | null }>(`({ hash: location.hash, top: (document.getElementById("book-select") || { getBoundingClientRect: () => null }).getBoundingClientRect()?.top ?? null })`);
        if (st.hash !== "#book-select" || st.top === null || st.top < -5 || st.top > 844) fails.push({ b: "B8", src: "book", where: "P4", detail: `หลังกด + : hash "${st.hash}" · #book-select top ${st.top === null ? "—" : Math.round(st.top)}` });
      }
    } finally { await close(); }
  }
  return fails;
}

type BrandRow = { brandColor: string | null; brandFg: string | null } | null;
/** ตราสินค้าของหน้าสาธารณะแคชในเซิร์ฟเวอร์ 60 วิ (branding/service.ts TOKENS_TTL_MS) ⇒ รอจน P1 แสดงสีที่ตั้ง (สูงสุด 150 วิ) ก่อนวัด */
async function waitBrand(c: Ctx, color: string | null): Promise<boolean> {
  for (let i = 0; i < 30; i++) {
    const html = await (await fetch(`${c.base}${c.pathOf("P1", "th")}`, { headers: { "x-forwarded-for": c.nextIp() } })).text();
    const m = /--color-accent:\s*(#[0-9a-fA-F]{6})/.exec(html);
    if ((m?.[1]?.toLowerCase() ?? null) === (color?.toLowerCase() ?? null)) return true;
    await new Promise((r) => setTimeout(r, 5_000));
  }
  return false;
}
async function setBrand(tenantId: string, color: string | null, orig: BrandRow): Promise<void> {
  const { prisma } = (await import("@/lib/core/db")) as { prisma: any };
  const { pickReadableFg } = (await import("@/lib/branding/color")) as { pickReadableFg: (h: string) => string };
  const data = { brandColor: color, brandFg: color ? pickReadableFg(color) : null, applyStorefront: true };
  if (orig) await prisma.tenantBranding.update({ where: { tenantId }, data });
  else await prisma.tenantBranding.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
}

export async function runA11y(c: Ctx): Promise<Record<string, unknown>> {
  const { prisma } = (await import("@/lib/core/db")) as { prisma: any };
  const tenant = await prisma.tenant.findUnique({ where: { slug: c.shop }, select: { id: true } });
  if (!tenant) throw new Error(`ไม่พบร้าน ${c.shop} — รัน seed ก่อน`);
  const origFull = await prisma.tenantBranding.findUnique({ where: { tenantId: tenant.id } });
  const orig: BrandRow = origFull ? { brandColor: origFull.brandColor, brandFg: origFull.brandFg } : null;
  // --brands: none · seed · yellow (#facc15) · หรือ hex ใดก็ได้ (#rrggbb = สีทดสอบเพิ่ม)
  const brands = ([["none", null], ["seed", "keep"], ["yellow", YELLOW], ...(c.brands ?? []).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).map((x) => [x.toLowerCase(), x.toLowerCase()])] as [string, string | null | "keep"][]).filter(([n]) => !c.brands || c.brands.map((x) => x.toLowerCase()).includes(n));
  const out: Record<string, unknown> = { seedBrand: orig?.brandColor ?? null, seedApplyStorefront: origFull?.applyStorefront ?? null, brands: {} as Record<string, unknown> };
  const summary: Record<string, Record<string, number>> = {};
  try {
    for (const [name, color] of brands) {
      if (color === "keep") { if (origFull) await prisma.tenantBranding.update({ where: { tenantId: tenant.id }, data: { brandColor: origFull.brandColor, brandFg: origFull.brandFg, applyStorefront: origFull.applyStorefront } }); else await prisma.tenantBranding.deleteMany({ where: { tenantId: tenant.id } }); }
      else await setBrand(tenant.id, color, origFull ? orig : null);
      const seen = await waitBrand(c, color === "keep" ? (origFull?.applyStorefront === false ? null : (orig?.brandColor ?? null)) : color);
      if (!seen) throw new Error(`เซิร์ฟเวอร์ยังไม่แสดงตราสินค้า ${name} หลังรอ 150 วิ`);
      const pages: Record<string, unknown> = {};
      for (const lang of c.langs) {
        for (const id of c.ids) for (const w of [390, 1440]) {
          if (id === "P5" && !c.p5) { pages[`${id}.${lang}.${w}`] = { skipped: "ถือที่ไม่สำเร็จ" }; continue; }
          const r = await checkPage(c, id, lang, w);
          if (r.status !== c.expect[id]) r.fails.push({ b: "HTTP", src: "book", where: id, detail: `HTTP ${r.status} ≠ ${c.expect[id]}` });
          pages[`${id}.${lang}.${w}`] = r;
          for (const f of r.fails) { const k = `${f.b}.${f.src}`; (summary[name] ??= {})[k] = (summary[name][k] ?? 0) + 1; }
          console.log(`  ♿ ${name} ${id} ${lang} ${w}: ${r.fails.length} ข้อตก · axe ${Array.isArray(r.axe) ? r.axe.length : "—"}`);
        }
        if (name === "none" || name === "seed") { /* B6 B8 B11 ไม่ขึ้นกับสี */ const ex = await extraChecks(c, lang); pages[`extra.${lang}`] = ex; for (const f of ex) { const k = `${f.b}.${f.src}`; (summary[name] ??= {})[k] = (summary[name][k] ?? 0) + 1; } }
      }
      (out.brands as Record<string, unknown>)[name] = pages;
    }
  } finally {
    if (origFull) await prisma.tenantBranding.update({ where: { tenantId: tenant.id }, data: { brandColor: origFull.brandColor, brandFg: origFull.brandFg, applyStorefront: origFull.applyStorefront, navTone: origFull.navTone } });
    else await prisma.tenantBranding.deleteMany({ where: { tenantId: tenant.id } });
    const back = await prisma.tenantBranding.findUnique({ where: { tenantId: tenant.id } });
    out.restored = (back?.brandColor ?? null) === (origFull?.brandColor ?? null) && !!back === !!origFull;
  }
  out.summary = summary;
  return out;
}
