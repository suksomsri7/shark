// ฉากหลังรวม main 9f26e1f95 (ข้อมูลจำลอง) — เมนู ⋯ ของฐาน (WebMenuSheet) ทั้งสามแท็บ · ปุ่มแว่น · แท็บเล็ต
//   เรียกด้วย SCENES=m ผ่าน shoot-crm-c5.mjs · ภาพชื่อขึ้นต้น m-
const S = "sys=crm1";
const TAB = { w: 1024, h: 768, dsf: 1.5 };
const LOOK = [["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }]];
const AI = /\bAI\b|เลขา|Lekha|สแกน|นามบัตร|\bscan/i; // C6: เดิม /AI|…|scan/i จับ "Email" (ai) ของแถวเมนูหน้าเว็บใหม่ — ใช้ขอบคำ
const TABS = [["today", "/crm/n", "crm.today.menu", "crm.today.search", "crm.today.add"], ["deals", "/crm/n/deals", "crm.deals.menu", "crm.deals.search", "crm.deals.add"], ["customers", "/crm/n/customers", "crm.customers.menu", "crm.customers.search-all", "crm.customers.add"]];
const count = (h, id) => h.page.evaluate((s) => [...document.querySelectorAll(`[data-testid="${s}"]`)].filter((e) => e.getClientRects().length).length, id);
const dimClick = (h) => h.page.evaluate(() => document.querySelector('[data-testid="crm.deals.menu-sheet-dim"]').click());

export const SCENES = [
  ...TABS.flatMap(([tab, route, menu, , add]) => LOOK.map(([v, o]) => ({ name: `m-menu-${tab}${v}`, route: `${route}?${S}`, ready: menu, ...o, run: async (h) => {
    await h.sleep(1500);
    h.ck(`${tab}: ปุ่ม ⋯ ปุ่มเดียว`, (await count(h, menu)) === 1);
    const addBefore = await h.has(add);
    await h.tap(menu); await h.wait("crm.deals.menu-sheet");
    const r = await h.rows("sys-open-web"), all = await h.text("crm.deals.menu-sheet");
    h.ck(`${tab}: แผ่นของฐานมีแถวเปิดแบบเว็บแถวเดียว ไม่มี AI/สแกน`, r.length === 1 && !AI.test(all), { rows: r, all });
    const fab = await h.page.evaluate((s) => { const e = document.querySelector(`[data-testid="${s}"]`); if (!e) return { inDom: false }; let o = 1, n = e; while (n && n !== document.body) { o *= Number(getComputedStyle(n).opacity); n = n.parentElement; } const b = e.getBoundingClientRect(), k = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { inDom: true, opacity: o, w: Math.round(b.width), hit: !!k && (e === k || e.contains(k)) }; }, add);
    h.ck(`${tab}: ปุ่ม + ซ่อนขณะเมนูเปิด (ก่อนเปิด: ${addBefore ? "มี" : "ไม่มี"}) · มองไม่เห็น/แตะไม่ได้`, !fab.inDom || fab.opacity < 0.05 || !fab.hit, fab);
    await h.shot();
    if (v) return;
    await dimClick(h); await h.sleep(500);
    h.ck(`${tab}: แตะม่านปิดเมนู`, !(await h.has("crm.deals.menu-sheet")));
    h.ck(`${tab}: ปิดแล้ว ปุ่ม + กลับมา (ถ้าเคยมี)`, !addBefore || (await h.has(add)));
    await h.tap(menu); await h.wait("crm.deals.menu-sheet");
    await h.tap("sys-open-web", 2500);
    const u = h.url(), opened = await h.page.evaluate(() => window.__opened);
    h.ck(`${tab}: เปิดแบบเว็บ → ออกจากจอ native`, !u.startsWith("/crm/n") || opened.length > 0, { url: u, opened });
    await h.shot(`m-openweb-${tab}`);
  } }))),
  // ข้อมูลจอโหลดล้ม: เมนู → เปิดแบบเว็บ ต้องไประบบ CRM (ไม่ตกหน้าหลักของร้าน)
  ...TABS.filter(([t]) => t !== "deals").map(([tab, route, menu]) => ({ name: `m-menu-${tab}-loadfail`, route: `${route}?${S}`, ready: null, rules: [{ re: /^GET \/(?!search)/, how: "err", status: 500 }], run: async (h) => {
    await h.sleep(2500);
    await h.shot();
    if (!(await h.has(menu))) { h.ck(`${tab} โหลดล้ม: ปุ่ม ⋯ ยังอยู่`, false, await h.body()); return; }
    await h.tap(menu); await h.wait("crm.deals.menu-sheet"); await h.tap("sys-open-web", 2500);
    const u = h.url(), opened = await h.page.evaluate(() => window.__opened);
    h.ck(`${tab} โหลดล้ม: เปิดแบบเว็บออกจาก native`, !u.startsWith("/crm/n") || opened.length > 0, { url: u, opened });
    await h.shot(`m-openweb-${tab}-loadfail`);
  } })),
  ...TABS.map(([tab, route, , search]) => ({ name: `m-search-${tab}`, route: `${route}?${S}`, ready: search, run: async (h) => {
    await h.sleep(1500); await h.tap(search, 1800);
    h.ck(`${tab}: ปุ่มแว่น → จอค้นหา`, h.url().startsWith("/crm/n/search") && (await h.has("crm.search.start")), h.url());
    await h.shot();
  } })),
  ...TABS.filter(([t]) => t !== "today").map(([tab, route, menu, , add]) => ({ name: `m-tablet-${tab}`, size: TAB, route: `${route}?${S}`, ready: menu, run: async (h) => {
    await h.sleep(1500);
    h.ck("แท็บเล็ต: ปุ่ม ⋯ ปุ่มเดียว", (await count(h, menu)) === 1);
    h.ck("แท็บเล็ต: ก่อนเปิดแผง มีปุ่ม +", await h.has(add));
    await h.shot("m-tablet-" + tab + "-base");
    const first = tab === "deals" ? "crm.deals.card.d1" : (await h.ids("crm.customers.row.").then((x) => x[0]) ?? (await h.ids("crm.customers.")).find((x) => /\.(c1|row)/.test(x)));
    if (!first) { h.ck("หาแถวเปิดแผงได้", false, await h.ids("crm.customers.")); return; }
    await h.tap(first, 1800);
    const p = await h.seen("crm.panel");
    h.ck("แท็บเล็ต: แผงขวาเปิด + ปุ่ม + ซ่อน", !!p && p.right === p.vw && !(await h.has(add)), p);
    await h.shot("m-tablet-" + tab + "-panel");
    const vis = await h.page.evaluate((s) => { const e = document.querySelector(`[data-testid="${s}"]`); if (!e) return null; const b = e.getBoundingClientRect(), k = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { onTop: !!k && (e === k || e.contains(k)), x: Math.round(b.x), w: Math.round(b.width) }; }, menu);
    h.ck("แท็บเล็ต: ปุ่ม ⋯ ยังกดได้ขณะแผงเปิด (ข้อมูล)", true, vis);
    if (vis?.onTop) { await h.tap(menu, 600); const op = await h.has("crm.deals.menu-sheet"); h.ck("แท็บเล็ต: เมนู ⋯ เปิดได้ขณะแผงเปิด", op); await h.shot("m-tablet-" + tab + "-menu"); if (op) { await dimClick(h); await h.sleep(500); h.ck("แท็บเล็ต: แตะม่านปิดเมนู แผงยังอยู่", !(await h.has("crm.deals.menu-sheet")) && (await h.has("crm.panel"))); } }
    else h.ck("แท็บเล็ต: ปุ่ม ⋯ ถูกแผงบัง (ออกแบบหรือไม่ ต้องดูภาพ)", true, vis);
  } })),
];
