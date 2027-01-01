// ฉากของ shoot-crm-c5.mjs (ข้อมูลจำลอง) — ค้นหา · เมนู ⋯ · รายการสินค้า · ออกเอกสาร · ความเคลื่อนไหว · แผ่นของดีล · 403/404/ว่าง · แท็บเล็ต/จอแคบ
const S = "sys=crm1", SEARCH = `/crm/n/search?${S}`, D = (id = "d1") => `/crm/n/d/${id}?${S}`, L = (id = "d1") => `/crm/n/lines?dealId=${id}&${S}`, TL = `/crm/n/timeline?dealId=d1&${S}`;
const N = { w: 360, h: 740, dsf: 2 }, TAB = { w: 1024, h: 768, dsf: 1.5 };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LOOK = [["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }]];
const AI = /\bAI\b|เลขา|Lekha|สแกน|นามบัตร|\bscan/i; // C6: เดิม /AI|…|scan/i จับ "Email" (ai) ของแถวเมนูหน้าเว็บใหม่ — ใช้ขอบคำ
const Q = { id: "doc-q", docType: "QUOTATION", docNo: "QT-2569-0142", status: "AWAITING_ACCEPT", grandTotal: 10272000 };
const I = { id: "doc-i", docType: "INVOICE", docNo: "IV-2569-0077", status: "AWAITING_PAYMENT", grandTotal: 10272000 };
const withDocs = (...docs) => (w) => { const d = w.deals.d1; d.docs = docs.map((x) => ({ ...x })); d.quotationDocId = docs.find((x) => x.docType === "QUOTATION")?.id ?? null; d.invoiceDocId = docs.find((x) => x.docType === "INVOICE")?.id ?? null; };
const menu = async (h, item) => { await h.tap("crm.deal.menu"); await h.wait("crm.deal.menu-sheet"); if (item) await h.tap(`crm.deal.menu.${item}`); };
const fresh = (h, id) => h.gone(`crm.deal.${id}.checking`);
const D_READY = "crm.deal.title", L_READY = "crm.deal-lines.scroll";
const typeRow = async (h, v) => { for (const k of ["name", "qty", "price"]) if (v[k] !== undefined) await h.type(`crm.deal.item.${k}`, v[k]); if (v.off !== undefined || v.note !== undefined || v.vat) { if (await h.has("crm.deal.item.more")) await h.tap("crm.deal.item.more"); if (v.off !== undefined) await h.type("crm.deal.item.off", v.off); if (v.vat) await h.tap(`crm.deal.item.vat.${v.vat}`); if (v.note !== undefined) await h.type("crm.deal.item.note", v.note); } };
const addRow = async (h, v) => { if (!(await h.has("crm.deal.item.name"))) await h.tap("crm.deal.items.add"); await typeRow(h, v); await h.tap("crm.deal.item.use"); };
const openLines = async (h) => { await h.tap("crm.deal-lines.edit"); await h.wait("crm.deal.lines-sheet"); await h.gone("crm.deal.items.checking"); await h.sleep(300); };
const puts = (h, n = 0) => h.sent(n).filter((x) => /^PUT .*lines/.test(x.r));
const fire = (h, id, n) => h.page.evaluate((s, k) => { const e = document.querySelector(s); for (let i = 0; i < k; i++) e.click(); }, `[data-testid="${id}"]`, n);

export const SCENES = [
  // ───────── 1 ค้นหา ─────────
  ...LOOK.map(([v, o]) => ({ name: `search${v}`, route: SEARCH, ready: "crm.search.start", ...o, ...(v ? {} : { mock: [["Search", "search"]] }), run: async (h) => {
    const n = () => h.gets(/^\/search/).length;
    h.ck("ยังไม่พิมพ์ = คำแนะนำ ไม่ยิงคำขอ", n() === 0, await h.text("crm.search.start"));
    await h.shot(`search-start${v}`);
    await h.type("crm.search.input", "   "); await h.sleep(700);
    h.ck("พิมพ์แต่ช่องว่าง = ไม่ยิงคำขอ", n() === 0 && (await h.has("crm.search.start")));
    await h.type("crm.search.input", "มานพ"); await h.wait("crm.search.group.contact"); await h.sleep(500);
    h.ck("พิมพ์ 4 ตัวเร็ว = คำขอเดียว", n() === 1, h.gets(/^\/search/).map((x) => decodeURIComponent(x.q)));
    const g = {}; for (const k of ["contact", "deal", "company"]) g[k] = await h.text(`crm.search.group.${k}`);
    h.ck("แยกสามกลุ่ม ลูกค้า 1 · ดีล 2 · บริษัท 0 พร้อมข้อความไม่พบ", /1/.test(g.contact) && (await h.ids("crm.search.deal.")).length === 2 && /0/.test(g.company), g);
    h.ck("จำนวนดีลทั้งระบบของบริษัท (99) ไม่แสดง", !(await h.body()).includes("99"));
    await h.shot();
    if (v) return;
    await h.tap("crm.search.contact.c1", 1500); h.ck("แตะลูกค้า → จอลูกค้า", h.url().startsWith("/crm/n/c/c1") && (await h.has("crm.contact.name")), h.url());
    await h.page.goBack(); await h.sleep(1200); h.ck("กลับมา ผลค้นเดิมยังอยู่", (await h.val("crm.search.input")) === "มานพ" && (await h.has("crm.search.deal.d1")));
    await h.tap("crm.search.deal.n1", 1500); h.ck("แตะดีล → จอดีลใบนั้น", h.url().startsWith("/crm/n/d/n1") && (await h.has(D_READY)), h.url());
    await h.page.goBack(); await h.sleep(1200);
    await h.type("crm.search.input", "อันดามัน"); await h.wait("crm.search.company.f1"); await h.tap("crm.search.company.f1", 1500); h.ck("แตะบริษัท → จอบริษัท", h.url().startsWith("/crm/n/co/f1") && (await h.has("crm.company.name")), h.url());
    await h.page.goBack(); await h.sleep(1200);
    await h.tap("crm.search.clear"); h.ck("ล้างช่อง = กลับไปคำแนะนำ", await h.has("crm.search.start"));
  } })),
  { name: "search-race", route: SEARCH, ready: "crm.search.start", rules: [{ re: /^GET \/search\?q=อันดามัน/, how: "hold" }], run: async (h) => {
    await h.type("crm.search.input", "อันดามัน"); await h.sleep(700);
    h.ck("คำแรกค้าง = กำลังโหลด", await h.has("crm.search.loading"), h.gets(/^\/search/).length);
    await h.type("crm.search.input", "เจน"); await h.wait("crm.search.contact.c2"); await h.sleep(300);
    const a = await h.ids("crm.search.contact.");
    h.release(); await h.sleep(1200);
    h.ck("คำตอบของคำเก่ามาทีหลัง ไม่ทับผลใหม่", eq(a, await h.ids("crm.search.contact.")) && !(await h.has("crm.search.company.f1")) && (await h.val("crm.search.input")) === "เจน", { ก่อน: a, หลัง: await h.ids("crm.search.contact.") });
    h.st.rules.length = 0; h.st.rules.push({ re: /^GET \/search\?q=มานพ/, how: "delay", ms: 1500 });
    await h.type("crm.search.input", "มานพ"); await h.sleep(500);
    h.ck("ระหว่างรอคำใหม่ ไม่แสดงแถวของคำเก่า", !(await h.has("crm.search.contact.c2")) && (await h.has("crm.search.loading")));
    await h.type("crm.search.input", ""); await h.sleep(1800);
    h.ck("ลบคำหมดระหว่างรอ = คำแนะนำ ผลไม่โผล่ทีหลัง", (await h.has("crm.search.start")) && !(await h.has("crm.search.contact.c1")));
  } },
  { name: "search-empty", route: SEARCH, ready: "crm.search.start", run: async (h) => { await h.type("crm.search.input", "ไม่มีชื่อนี้"); await h.wait("crm.search.empty"); h.ck("ว่าง: ข้อความชัด", true, await h.text("crm.search.empty")); await h.shot(); } },
  { name: "search-fail", route: SEARCH, ready: "crm.search.start", rules: [{ re: /^GET \/search/, how: "err", status: 500, n: 1 }], run: async (h) => {
    await h.type("crm.search.input", "มานพ"); await h.wait("crm.search.load-error"); h.ck("500: ข้อความ + ลองใหม่", await h.has("crm.search.load-error-retry"), await h.text("crm.search.load-error")); await h.shot("search-fail-500");
    await h.tap("crm.search.load-error-retry"); await h.wait("crm.search.contact.c1"); h.ck("ลองใหม่ = ได้ผล", true);
    h.st.rules.push({ re: /^GET \/search/, how: "never" }); await h.type("crm.search.input", "เจน"); await h.wait("crm.search.load-error"); h.ck("เน็ตหลุด: ข้อความ + ไม่ค้างแถวเก่า", !(await h.has("crm.search.contact.c1")), await h.text("crm.search.load-error"));
    h.st.rules.length = 0; h.st.rules.push({ re: /^GET \/search/, how: "err", status: 403, code: "scope_missing", th: "ไม่มีสิทธิ์" }); await h.type("crm.search.input", "มาน"); await h.wait("crm.search.load-error-back"); h.ck("403: ปุ่มกลับ ไม่มีลองใหม่", !(await h.has("crm.search.load-error-retry")), await h.text("crm.search.load-error")); await h.shot("search-403");
  } },
  { name: "search-staff", role: "STAFF", route: SEARCH, ready: "crm.search.start", setup: (w) => { w.staff = true; w.leak = true; }, run: async (h) => {
    await h.type("crm.search.input", "0812345678"); await h.sleep(1200); const e = await h.text("crm.search.empty");
    h.ck("พนักงานค้นด้วยเบอร์ = ไม่พบ ข้อความเดียวกับไม่พบทั่วไป", /ไม่พบอะไรที่ตรงกับคำนี้/.test(e ?? ""), e);
    await h.type("crm.search.input", "มานพ"); await h.wait("crm.search.contact.c1"); await h.sleep(400);
    const html = await h.page.evaluate(() => document.querySelector('[data-testid="crm.search"]').outerHTML);
    h.ck("ไม่มีเบอร์/อีเมลในจอ (รวม aria-label) แม้เซิร์ฟเวอร์จำลองแอบส่งมา", !/0812345678|manop@|081-234|x{5,}\d/.test(html) && !/เบอร์|อีเมล|phone|email/i.test(await h.text("crm.search.scroll")), await h.text("crm.search.scroll"));
    await h.shot();
    const n = h.gets(/^\/contacts\/c1/).length; await h.tap("crm.search.call.c1", 1500);
    h.ck("กดโทรเมื่อเบอร์ถูกปิด = ขอเบอร์ตอนกดครั้งเดียว + ข้อความ ไม่เปิดหน้าโทร ไม่โชว์เบอร์", n === 0 && h.gets(/^\/contacts\/c1/).length === 1 && !/678/.test(await h.body()), await h.text("crm.search.error"));
    await h.shot("search-staff-call");
  } },
  { name: "search-capped", route: SEARCH, ready: "crm.search.start", setup: (w) => { w.many = true; }, run: async (h) => { await h.type("crm.search.input", "มานพ"); await h.wait("crm.search.capped"); h.ck("ครบ 10 = '10+' และคำแนะนำ", /10\+/.test(await h.text("crm.search.group.contact")), await h.text("crm.search.capped")); await h.shot(); } },
  { name: "search-tablet", size: TAB, route: SEARCH, ready: "crm.search.start", run: async (h) => {
    await h.type("crm.search.input", "มานพ"); await h.wait("crm.search.deal.d1"); await h.sleep(500); await h.tap("crm.search.deal.d1", 1800);
    const p = await h.seen("crm.panel"); h.ck("แท็บเล็ต: แตะผล = แผงชิดขวา ไม่เปลี่ยนจอ", (await h.has(D_READY)) && p.right === p.vw && h.url().startsWith("/crm/n/search"), { p, url: h.url() });
    await h.shot();
    await h.tap("crm.deal.lines", 1200); h.ck("ในแผง: รายการสินค้าแทนเนื้อเดิม", (await h.has(L_READY)) && !(await h.has(D_READY))); await h.shot("tablet-panel-lines");
    await h.tap("crm.deal-lines.back", 900); h.ck("กลับ = ใบดีลในแผง", await h.has(D_READY));
    await h.page.evaluate(() => document.querySelector(`[data-testid="crm.panel.dim"]`).click()); await h.sleep(1000); h.ck("แตะม่าน = แผงปิด ผลค้นยังอยู่", !(await h.has("crm.panel")) && (await h.has("crm.search.deal.d1")));
  } },
  // ───────── 2 เมนู ─────────
  ...LOOK.map(([v, o]) => ({ name: `sysmenu${v}`, route: `/crm/n?${S}`, ready: "crm.today.menu", ...o, ...(v ? {} : { mock: [["CrmMenu", "sysmenu"]] }), run: async (h) => {
    await h.tap("crm.today.menu"); await h.wait("crm.deals.menu-sheet"); const r = await h.rows("sys-open-web"); const all = await h.text("crm.deals.menu-sheet");
    h.ck("เมนูระบบ: แถวเดียว เปิดแบบเว็บ · ไม่มี AI/สแกนนามบัตร", r.length === 1 && r[0][0] === "" && !AI.test(all), all); await h.shot();
    if (v) return;
    await h.tap("crm.deals.menu-sheet-dim"); h.ck("แตะม่านปิดเมนู", !(await h.has("crm.deals.menu-sheet")));
    for (const [r2, id] of [["/crm/n/deals", "crm.deals.menu"], ["/crm/n/customers", "crm.customers.menu"]]) { await h.goto(`${r2}?${S}`); await h.wait(id); await h.sleep(1800); await h.tap(id); await h.wait("crm.deals.menu-sheet"); h.ck(`เปิดจาก ${r2} ได้เมนูเดียวกัน`, eq((await h.rows("sys-open-web")).map((x) => x[0]), [""])); }
    await h.tap("sys-open-web", 2500); h.ck("เปิดแบบเว็บ → ออกจากจอ native ไปหน้าระบบใน WebView", !h.url().startsWith("/crm/n"), h.url());
    for (const [r3, id] of [["/crm/n", "crm.today.search"], ["/crm/n/deals", "crm.deals.search"], ["/crm/n/customers", "crm.customers.search-all"]]) { await h.goto(`${r3}?${S}`); await h.wait(id); await h.sleep(1800); await h.tap(id, 1800); h.ck(`แว่นบนหัวจอ ${r3} → จอค้นหา`, h.url().startsWith("/crm/n/search") && h.url().includes("sys=crm1"), h.url()); }
  } })),
  ...LOOK.map(([v, o]) => ({ name: `dealmenu${v}`, route: D(), ready: D_READY, ...o, ...(v ? {} : { mock: [["DealMenu", "dealmenu"], ["Deal", "deal"]] }), run: async (h) => {
    if (!v) await h.shot("deal"); else await h.shot(`deal${v}`);
    await menu(h); const r = await h.rows("crm.deal.menu.");
    h.ck("เจ้าของ · ดีลเปิด · ไม่มีเอกสาร: แถวครบตามลำดับ ไม่มีแถวปิด ไม่มี AI/การ์ดงาน", eq(r.map((x) => x[0]), ["quote", "invoice", "edit", "owner", "forecast", "pipeline", "delete"]) && r.every((x) => !x[2]) && !AI.test(r.map((x) => x[1]).join()), r.map((x) => x[1])); await h.shot();
    if (v) return;
    for (const [k, sheet] of [["quote", "crm.deal.quote-sheet"], ["invoice", "crm.deal.invoice-sheet"], ["edit", "crm.deal.edit-sheet"], ["owner", "crm.deal.owner-sheet"], ["forecast", "crm.deal.forecast-sheet"], ["pipeline", "crm.deal.pipeline-sheet"], ["delete", "crm.deal.delete-sheet"]]) {
      if (!(await h.has("crm.deal.menu-sheet"))) await menu(h);
      await h.tap(`crm.deal.menu.${k}`, 700); const ok = (await h.has(sheet)) && !(await h.has("crm.deal.menu-sheet")); h.ck(`แตะ ${k} → ${sheet}`, ok); await h.page.evaluate((s) => document.querySelector(s)?.click(), `[data-testid="${sheet}-dim"]`); await h.sleep(500); if (await h.has(sheet)) h.ck(`ปิด ${sheet} ด้วยม่าน`, false);
    }
    h.ck("เปิดดูทุกแผ่น = ไม่มีคำสั่งเขียน", h.st.bodies.length === 0, h.sent());
    await h.tap("crm.deal.close-at"); h.ck("แตะแถวคาดว่าปิดได้ = แผ่นแก้ดีล", await h.has("crm.deal.edit-sheet")); await h.page.evaluate(() => document.querySelector('[data-testid="crm.deal.edit-sheet-dim"]').click()); await h.sleep(500);
    await h.tap("crm.deal.owner"); h.ck("แตะแถวผู้ดูแล = แผ่นเปลี่ยนผู้ดูแล", await h.has("crm.deal.owner-sheet"));
  } })),
  ...[["staff-open", "STAFF", "d1", null, ["quote", "invoice", "edit", "owner", "forecast", "delete"]], ["manager-open", "MANAGER", "d1", null, ["quote", "invoice", "edit", "owner", "forecast", "pipeline", "delete"]], ["won", "OWNER", "w1", null, ["reopen", "quote", "invoice", "edit", "owner", "forecast"]], ["lost", "OWNER", "x1", null, ["reopen", "quote", "invoice", "edit", "owner", "forecast", "delete"]], ["staff-won", "STAFF", "w1", null, ["quote", "invoice", "edit", "owner", "forecast"]], ["quoted", "OWNER", "d1", withDocs(Q), ["invoice", "edit", "owner", "forecast", "pipeline"]], ["both", "OWNER", "d1", withDocs(Q, I), ["edit", "owner", "forecast", "pipeline"]], ["invoiced", "OWNER", "d1", withDocs(I), ["quote", "edit", "owner", "forecast", "pipeline"]], ["novalue", "OWNER", "z1", null, ["quote", "invoice", "edit", "owner", "forecast", "pipeline", "delete"]]].map(([k, role, id, setup, want]) => ({ name: `dealmenu-${k}`, role, route: D(id), ready: D_READY, ...(setup ? { setup } : {}), run: async (h) => {
    if (/won|lost/.test(k)) { h.ck("แถบดีลปิดแล้ว + ปุ่มเปิดอีกครั้งเฉพาะผู้จัดการขึ้นไป", (await h.has("crm.deal.closed")) && (await h.has("crm.deal.reopen")) === (role !== "STAFF"), await h.text("crm.deal.closed")); await h.shot(`deal-${k}`); }
    await menu(h); const r = await h.rows("crm.deal.menu."); h.ck(`แถว = ${want.join(" ")}`, eq(r.map((x) => x[0]), want), r.map((x) => x[0]));
    if (k === "invoiced" || k === "novalue") { const off = r.filter((x) => x[1].includes(" | ") && /แล้ว|ก่อน/.test(x[1])); h.ck("แถวที่กดไม่ได้มีเหตุผล", off.length === (k === "invoiced" ? 1 : 2), off.map((x) => x[1])); await h.poke("crm.deal.menu.quote"); await h.sleep(500); h.ck("กดแถวที่ปิด = ไม่เกิดอะไร", (await h.has("crm.deal.menu-sheet")) && !(await h.has("crm.deal.quote-sheet"))); }
    await h.shot();
  } })),
  // ───────── 3 รายการสินค้า ─────────
  ...LOOK.map(([v, o]) => ({ name: `lines${v}`, route: L(), ready: L_READY, ...o, setup: (w) => { withDocs(Q)(w); }, ...(v ? {} : { mock: [["Lines", "lines"]] }), run: async (h) => {
    h.ck("ยอดรวม + เอกสาร + ปุ่มถัดไป = ใบแจ้งหนี้", (await h.has("crm.deal-lines.issue.invoice")) && /96,000/.test(await h.text("crm.deal-lines.total")), { รวม: await h.text("crm.deal-lines.total"), เอกสาร: await h.text("crm.deal-lines.doc.0") }); await h.shot();
    if (v) { await openLines(h); await h.shot(`lines-sheet${v}`); }
  } })),
  { name: "lines-server-total", route: L(), ready: L_READY, setup: (w) => { w.skew = 1234567; w.deals.d1.discountBp = 1000; w.deals.d1.lines[0].discountBp = 525; w.deals.d1.lines[1].vatRateBp = 700; w.deals.d1.lines[2].vatRateBp = -1; }, run: async (h) => {
    const m = (n) => "฿" + (n / 100).toLocaleString("en-US", { minimumFractionDigits: n % 100 ? 2 : 0 });
    const exp = await h.page.evaluate(async () => (await (await fetch("https://shark.in.th/api/mobile/v1/crm/deals/d1")).json()).data);
    const total = await h.text("crm.deal-lines.total"), sub = await h.text("crm.deal-lines.subtotal"), disc = await h.text("crm.deal-lines.discount");
    h.ck("ยอดบนจอ = ตัวเลขของเซิร์ฟเวอร์ (จำลองบวกเพี้ยน 12,345.67 เพื่อจับการคิดเอง)", total.includes(m(exp.deal.valueSatang)) && sub.includes(m(exp.subtotalSatang)) && disc.includes(m(exp.discountSatang)), { เซิร์ฟเวอร์: [exp.subtotalSatang, exp.discountSatang, exp.deal.valueSatang], จอ: [sub, disc, total] });
    h.ck("ยอดแถวตรงเซิร์ฟเวอร์", (await Promise.all(exp.lines.map(async (x, i) => (await h.text(`crm.deal-lines.item.${i}`)).includes(m(x.amountSatang))))).every(Boolean), await h.text("crm.deal-lines.item.0")); await h.shot("lines-discount");
  } },
  { name: "lines-edit", route: L(), ready: L_READY, run: async (h) => {
    const base = h.w.deals.d1.lines.map((x) => ({ name: x.name, qty: x.qty, unitPriceSatang: x.unitPriceSatang, discountBp: 0 }));
    await openLines(h); h.ck("แผ่นไม่แสดงยอดรวม", !/96,000/.test(await h.text("crm.deal.lines-sheet")), await h.text("crm.deal.lines-sheet")); await h.shot("lines-sheet");
    await h.tap("crm.deal.items.add"); await h.shot("lines-row-new");
    await h.tap("crm.deal.item.use"); h.ck("ไม่มีชื่อ = ข้อความ ไม่รับแถว", !!(await h.text("crm.deal.item.error")), await h.text("crm.deal.item.error"));
    await typeRow(h, { name: "ค่าเรือ" }); await h.tap("crm.deal.item.use"); h.ck("ราคาว่าง = ข้อความ", /ราคา/.test((await h.text("crm.deal.item.error")) ?? ""), await h.text("crm.deal.item.error")); await h.shot("lines-row-error");
    await typeRow(h, { price: "1,250.50" }); h.ck("ช่องราคาแสดง 1,250.50", (await h.val("crm.deal.item.price")) === "1,250.50", await h.val("crm.deal.item.price"));
    await typeRow(h, { qty: "0" }); await h.tap("crm.deal.item.use"); h.ck("จำนวน 0 = ข้อความ", /จำนวน/.test((await h.text("crm.deal.item.error")) ?? ""), await h.text("crm.deal.item.error"));
    await typeRow(h, { qty: "" }); await h.tap("crm.deal.item.use"); h.ck("จำนวนว่าง = ข้อความ", /จำนวน/.test((await h.text("crm.deal.item.error")) ?? ""));
    await typeRow(h, { qty: "2" }); await h.tap("crm.deal.item.use");
    await addRow(h, { name: "ของแถม", price: "0" });
    await h.tap("crm.deal.items.add"); await typeRow(h, { name: "ทะเลใหญ่", price: "20000000.01" }); await h.tap("crm.deal.item.use"); h.ck("ราคาเกิน 20 ล้าน = ข้อความ", /20,000,000/.test((await h.text("crm.deal.item.error")) ?? ""), { ช่อง: await h.val("crm.deal.item.price"), ข้อความ: await h.text("crm.deal.item.error") });
    await typeRow(h, { price: "20000000" }); await h.tap("crm.deal.item.use");
    await h.tap("crm.deal.items.add"); await typeRow(h, { name: "ติดลบ", price: "-500" }); const neg = await h.val("crm.deal.item.price"); h.ck("พิมพ์ -500: ช่องตัดเครื่องหมายลบทันที (เห็น 500 ไม่มีทางส่งค่าลบ)", neg === "500", neg); await h.tap("crm.deal.item.back");
    h.ck("ยังไม่มีคำสั่งเขียนก่อนกดบันทึก", h.st.bodies.length === 0);
    await h.tap("crm.deal.items.save", 1800); const p = puts(h);
    const want = [...base, { name: "ค่าเรือ", qty: 2, unitPriceSatang: 125050, discountBp: 0 }, { name: "ของแถม", qty: 1, unitPriceSatang: 0, discountBp: 0 }, { name: "ทะเลใหญ่", qty: 1, unitPriceSatang: 2000000000, discountBp: 0 }];
    h.ck("เพิ่ม 3 แถว: ส่ง PUT ครั้งเดียว ทั้งชุด · 1,250.50 → 125050 · 0 → 0 · 20 ล้าน → 2000000000 · ไม่มียอดรวมในเนื้อ", p.length === 1 && eq(p[0].body, { lines: want, discountBp: 0 }), p[0]?.body);
    h.ck("แผ่นปิด จอเห็น 6 แถว ยอดใหม่จากเซิร์ฟเวอร์", !(await h.has("crm.deal.lines-sheet")) && (await h.ids("crm.deal-lines.item.")).length === 6, await h.text("crm.deal-lines.total")); await h.shot("lines-saved");
    // แก้ + ลบ + ส่วนลด/ภาษี
    await h.gone("crm.deal-lines.toast", 9000); await openLines(h); await h.tap("crm.deal.items.row.0"); await typeRow(h, { qty: "1.5", price: "99.99", off: "10.5", vat: "7", note: "หมายเหตุทดสอบ" }); await h.shot("lines-row-more"); await h.tap("crm.deal.item.use");
    for (const i of [5, 4]) { await h.tap(`crm.deal.items.row.${i}`); await h.tap("crm.deal.item.remove"); }
    await h.type("crm.deal.items.end-off", "101"); await h.tap("crm.deal.items.save"); h.ck("ส่วนลดท้ายดีล 101% = ข้อความ ไม่ส่ง", puts(h).length === 1 && !!(await h.text("crm.deal.items.error")), await h.text("crm.deal.items.error"));
    await h.type("crm.deal.items.end-off", "5.25"); await h.tap("crm.deal.items.save", 1800); const q = puts(h)[1]?.body;
    h.ck("แก้แถวแรก + ลบ 2 แถว + ส่วนลด 5.25%: เนื้อถูก (99.99→9999 · 10.5%→1050 · 5.25%→525 · ภาษี 700)", eq(q, { lines: [{ name: "ทริปดำน้ำ 2 ไดฟ์", qty: 1.5, unitPriceSatang: 9999, discountBp: 1050, vatRateBp: 700, note: "หมายเหตุทดสอบ" }, ...want.slice(1, 4)], discountBp: 525 }), q);
    await h.gone("crm.deal-lines.toast", 9000); await openLines(h); const n = puts(h).length; await h.tap("crm.deal.items.save", 900); h.ck("ไม่แก้อะไรแล้วบันทึก = ไม่ส่ง แผ่นปิด", puts(h).length === n && !(await h.has("crm.deal.lines-sheet")));
  } },
  ...["lost", "never"].map((how) => ({ name: `lines-unsure-${how}`, route: L(), ready: L_READY, run: async (h) => {
    h.st.rules.push({ re: /^PUT .*lines/, how });
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 2200);
    h.ck(`ไม่รู้ผล (${how === "lost" ? "เซิร์ฟเวอร์บันทึกแล้ว" : "คำขอไปไม่ถึง"}): แผ่นค้าง + ข้อความ`, await h.has("crm.deal.lines-sheet"), { ข้อความ: await h.text("crm.deal.items.error"), ส่ง: puts(h).map((x) => [x.key, x.out]) }); await h.shot();
    h.st.rules.length = 0; const n = puts(h).length; await h.tap("crm.deal.items.save", 2000); const more = puts(h, 0).slice(n);
    h.ck(how === "lost" ? "กดอีกครั้ง: อ่านของจริงก่อน เห็นว่าบันทึกแล้ว ไม่ส่งซ้ำ แผ่นปิด" : "กดอีกครั้ง: ส่งอีกหนึ่งครั้ง แผ่นปิด", more.length === (how === "lost" ? 0 : 1) && !(await h.has("crm.deal.lines-sheet")), more.length);
    h.ck("แถวบนเซิร์ฟเวอร์ไม่ซ้ำ (ค่าเรือ 1 แถว) และจอตรงกัน", h.w.deals.d1.lines.filter((x) => x.name === "ค่าเรือ").length === 1 && (await h.ids("crm.deal-lines.item.")).length === 4, h.w.deals.d1.lines.map((x) => x.name));
  } })),
  { name: "lines-rapid", route: L(), ready: L_READY, rules: [{ re: /^PUT .*lines/, how: "delay", ms: 1200 }], run: async (h) => { await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await fire(h, "crm.deal.items.save", 3); await h.poke("crm.deal.items.save", 4); await h.sleep(600); await h.shot("lines-saving"); await h.sleep(2200); h.ck("กดบันทึกรัว 7 ครั้ง = PUT เดียว", puts(h).length === 1, puts(h).length); } },
  { name: "lines-clash", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); h.w.deals.d1.lines.push({ id: "o1", productId: "pr9", name: "คนอื่นเพิ่ม", qty: 1, unitPriceSatang: 5000, discountBp: 0, vatRateBp: null, note: null });
    await h.tap("crm.deal.items.save", 1600); h.ck("คนอื่นแก้ก่อน = ไม่ส่ง PUT + ข้อความชน + แสดงของล่าสุด", puts(h).length === 0 && /คนอื่นเพิ่ม/.test(await h.text("crm.deal.lines-sheet")), await h.text("crm.deal.items.error")); await h.shot();
    await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 1600); h.ck("แก้ต่อแล้วบันทึกได้ แถวคนอื่น + รหัสสินค้าของเขายังอยู่", puts(h).length === 1 && puts(h)[0].body.lines.some((x) => x.productId === "pr9"), puts(h)[0]?.body.lines.slice(-2));
  } },
  { name: "lines-approval", route: L(), ready: L_READY, rules: [{ re: /^PUT .*lines/, how: "err", status: 409, code: "approval_required", th: "ต้องขออนุมัติ" }], run: async (h) => { await openLines(h); await h.type("crm.deal.items.end-off", "50"); await h.tap("crm.deal.items.save", 1200); h.ck("เกินเพดานส่วนลด = ส่งขออนุมัติแล้ว แผ่นปิด PUT เดียว", !(await h.has("crm.deal.lines-sheet")) && puts(h).length === 1, await h.text("crm.deal-lines.toast")); await h.shot(); } },
  ...[["waiting", (w) => { w.deals.d1.hasPendingLines = true; }, "d1"], ["masked", (w) => { w.deals.d1.lines[0].note = "โทร xxxxxxx678"; }, "d1"], ["closed", null, "w1"]].map(([k, setup, id]) => ({ name: `lines-locked-${k}`, route: L(id), ready: L_READY, ...(setup ? { setup } : {}), run: async (h) => { h.ck("ไม่มีปุ่มแก้ มีเหตุผล", !(await h.has("crm.deal-lines.edit")) && !!(await h.text("crm.deal-lines.edit-why")), await h.text("crm.deal-lines.edit-why")); await h.shot(); } })),
  { name: "lines-empty", route: L("z1"), ready: L_READY, run: async (h) => {
    h.ck("ว่าง: ยังไม่มีรายการ/เอกสาร · ปุ่มออกใบปิดพร้อมเหตุผล", (await h.has("crm.deal-lines.no-items")) && (await h.has("crm.deal-lines.no-docs")) && (await h.off("crm.deal-lines.issue.quote")), await h.text("crm.deal-lines.issue-why")); await h.shot();
    await h.tap("crm.deal-lines.edit"); await h.wait("crm.deal.item.name"); h.ck("เพิ่มรายการแรก = เข้าช่องกรอกเลย", true); await typeRow(h, { name: "ทริปทดสอบ", price: "1500" }); await h.tap("crm.deal.item.use"); await h.tap("crm.deal.items.save", 1500);
    h.ck("บันทึกแล้วยอดขึ้น ปุ่มออกใบเปิด", (await h.off("crm.deal-lines.issue.quote")) === false, await h.text("crm.deal-lines.total"));
    await h.gone("crm.deal-lines.toast", 9000); await openLines(h); await h.tap("crm.deal.items.row.0"); await h.tap("crm.deal.item.remove"); await h.shot("lines-sheet-none"); const n = puts(h).length; await h.tap("crm.deal.items.save", 900); h.ck("เอาแถวสุดท้ายออก = หน้ายืนยันก่อน ยังไม่ส่ง", (await h.has("crm.deal.items.empty.confirm")) && puts(h).length === n, puts(h).length - n); await h.tap("crm.deal.items.empty.confirm", 1500); h.ck("ยืนยันแล้ว = ส่งชุดว่าง", puts(h).length === n + 1 && eq(puts(h).at(-1).body, { lines: [], discountBp: 0 }), puts(h).at(-1).body);
  } },
  { name: "lines-403", route: L(), ready: L_READY, rules: [{ re: /^PUT .*lines/, how: "err", status: 403, code: "scope_missing", th: "ไม่มีสิทธิ์" }], run: async (h) => { await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 1500); h.ck("403 ตอนบันทึก = ข้อความในแผ่น สิ่งที่พิมพ์ยังอยู่", /ค่าเรือ/.test(await h.text("crm.deal.lines-sheet")), await h.text("crm.deal.items.error")); } },
  { name: "lines-draft", route: L(), ready: L_READY, rules: [{ re: /^PUT .*lines/, how: "never", ms: 900 }], run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 60); await h.page.evaluate(() => document.querySelector('[data-testid="crm.deal.lines-sheet-dim"]').click()); await h.sleep(2500);
    h.ck("ปิดแผ่นก่อนรู้ผล = จอบอกว่ายังไม่รู้ผล", !!(await h.text("crm.deal-lines.error")), await h.text("crm.deal-lines.error")); await h.shot(); h.st.rules.length = 0;
    await openLines(h); h.ck("เปิดใหม่ ร่างเดิมกลับมา", /ค่าเรือ/.test(await h.text("crm.deal.lines-sheet")), await h.text("crm.deal.items.error")); await h.tap("crm.deal.items.save", 1500); h.ck("บันทึกได้ แถวไม่ซ้ำ", h.w.deals.d1.lines.filter((x) => x.name === "ค่าเรือ").length === 1, h.w.deals.d1.lines.length);
  } },
  // ───────── 4 ออกเอกสาร ─────────
  ...["quote", "invoice"].flatMap((k) => {
    const path = k === "quote" ? "quotation" : "invoice", type = k === "quote" ? "QUOTATION" : "INVOICE", route = L(), setup = k === "invoice" ? withDocs(Q) : undefined, re = new RegExp(`^POST .*${path}`);
    const posts = (h, n = 0) => h.st.bodies.filter((x) => re.test(`${x.m} ${x.r}`)).slice(n), made = (h) => h.w.deals.d1.docs.filter((x) => x.docType === type).length;
    const open = async (h) => { await h.tap(`crm.deal-lines.issue.${k}`); await h.wait(`crm.deal.${k}-sheet`); await fresh(h, k); await h.sleep(300); };
    const base = { route, ready: L_READY, ...(setup ? { setup } : {}) }, SAVE = `crm.deal.${k}.save`;
    return [
      { name: `${k}-rapid`, ...base, rules: [{ re, how: "delay", ms: 1500 }], run: async (h) => {
        await open(h); await h.shot(`${k}-sheet`); await fire(h, SAVE, 4); await h.poke(SAVE, 5); await h.sleep(500); h.ck("ระหว่างส่ง ปุ่มปิด", await h.off(SAVE), await h.text(SAVE)); await h.shot(`${k}-issuing`); await h.sleep(2200);
        h.ck("กดรัว 9 ครั้ง = คำขอเดียว ใบเดียว", posts(h).length === 1 && made(h) === 1, posts(h).map((x) => ({ body: x.body, key: x.key })));
        h.ck(k === "quote" ? "เนื้อ = { validDays: 30 }" : "เนื้อ = {}", eq(posts(h)[0].body, k === "quote" ? { validDays: 30 } : {}));
        h.ck("แผ่นปิด · แถบบอก · เอกสารขึ้นบนจอ", !(await h.has(`crm.deal.${k}-sheet`)), { แถบ: await h.text("crm.deal-lines.toast"), เอกสาร: await h.rows("crm.deal-lines.doc.").then((r) => r.map((x) => x[1])) }); await h.shot(`${k}-done`);
        h.ck("ปุ่มหลักเปลี่ยนตามเอกสาร", k === "quote" ? (await h.has("crm.deal-lines.issue.invoice")) && !(await h.has("crm.deal-lines.issue.quote")) : !(await h.has("crm.deal-lines.issue.invoice")) && !(await h.has("crm.deal-lines.issue.quote")));
      } },
      { name: `${k}-never`, ...base, rules: [{ re, how: "never" }], run: async (h) => {
        await open(h); await h.tap(SAVE, 2500); h.ck("คำขอไปไม่ถึง: ตรวจดีลแล้วบอกว่ายังไม่เห็น · ปุ่มกดได้อีก", (await h.off(SAVE)) === false, await h.text(`crm.deal.${k}.error`)); await h.shot(`${k}-unsure`);
        const n = posts(h).length; await h.tap(SAVE, 2500); await h.page.evaluate((s) => document.querySelector(s).click(), `[data-testid="crm.deal.${k}-sheet-dim"]`); await h.sleep(700); await open(h); h.st.rules.length = 0; await h.tap(SAVE, 2000);
        const all = posts(h); h.ck("ทุกครั้งที่กด (รวมปิดแผ่นเปิดใหม่) = Idempotency-Key เดียว เนื้อเดียว", new Set(all.map((x) => x.key)).size === 1 && new Set(all.map((x) => JSON.stringify(x.body))).size === 1, { ครั้งแรกส่ง: n, รวม: all.length, keys: [...new Set(all.map((x) => x.key))] }); h.ck("สุดท้ายได้ใบเดียว แผ่นปิด", made(h) === 1 && !(await h.has(`crm.deal.${k}-sheet`)), made(h));
      } },
      { name: `${k}-lost`, ...base, rules: [{ re, how: "lost" }], run: async (h) => {
        await open(h); await h.tap(SAVE, 3000); const all = posts(h);
        h.ck("ออกแล้วแต่คำตอบหาย: ถามดีลจริงเอง เห็นใบ → แผ่นปิด บอกว่าออกแล้ว · ใบเดียว รหัสเดียว", made(h) === 1 && !(await h.has(`crm.deal.${k}-sheet`)) && new Set(all.map((x) => x.key)).size === 1, { ส่ง: all.length, แถบ: await h.text("crm.deal-lines.toast") });
      } },
      { name: `${k}-lost-blind`, ...base, rules: [{ re, how: "lost" }], run: async (h) => {
        await open(h); h.st.rules.push({ re: /^GET \/deals\/d1$/, how: "never" }); await h.tap(SAVE, 3000);
        h.ck("คำตอบหาย + ถามดีลไม่ได้: ปุ่มล็อก + ลองใหม่", (await h.off(SAVE)) === true && (await h.has(`crm.deal.${k}.stale-retry`)), await h.text(`crm.deal.${k}-sheet`)); await h.shot(`${k}-blind`); const n = posts(h).length; await h.poke(SAVE, 3); await h.sleep(500); h.ck("กดตอนล็อก = ไม่ส่ง", posts(h).length === n);
        h.st.rules.length = 0; await h.tap(`crm.deal.${k}.stale-retry`, 2000); h.ck("เน็ตกลับ: เห็นใบจริง ปิดแผ่น ใบเดียว", made(h) === 1 && !(await h.has(`crm.deal.${k}-sheet`)), await h.text("crm.deal-lines.toast"));
      } },
      { name: `${k}-refused`, ...base, rules: [{ re, how: "err", status: 422, code: "validation", th: "ร้านยังไม่ได้เปิดระบบบัญชี", n: 1 }, { re, how: "err", status: 403, code: "scope_missing", th: "x", n: 1 }], run: async (h) => {
        await open(h); await h.tap(SAVE, 1200); h.ck("422 = ข้อความของเซิร์ฟเวอร์ในแผ่น", /ระบบบัญชี/.test((await h.text(`crm.deal.${k}.error`)) ?? ""), await h.text(`crm.deal.${k}.error`)); await h.shot(`${k}-refused`); await h.tap(SAVE, 1200); h.ck("403 = ไม่มีสิทธิ์", /สิทธิ์/.test((await h.text(`crm.deal.${k}.error`)) ?? ""), await h.text(`crm.deal.${k}.error`));
        const [a, b] = posts(h); h.ck("ปฏิเสธชัดแล้วกดใหม่ = รหัสใหม่", a.key !== b.key);
      } },
    ];
  }),
  { name: "quote-already", route: L(), ready: L_READY, run: async (h) => { await h.tap("crm.deal-lines.issue.quote"); await fresh(h, "quote"); await h.sleep(300); withDocs(Q)(h.w); await h.tap("crm.deal.quote.save", 1500); h.ck("เครื่องอื่นออกไปแล้ว (created:false) = บอกว่ามีอยู่แล้ว ไม่ได้ออกเพิ่ม", h.w.deals.d1.docs.length === 1, await h.text("crm.deal-lines.toast")); } },
  { name: "quote-blocked-invoiced", route: L(), ready: L_READY, setup: withDocs(I), run: async (h) => { h.ck("มีใบแจ้งหนี้ ไม่มีใบเสนอราคา: ปุ่มปิด + เหตุผล", (await h.off("crm.deal-lines.issue.quote")) === true, await h.text("crm.deal-lines.issue-why")); await h.poke("crm.deal-lines.issue.quote", 3); await h.sleep(600); h.ck("กดแล้วไม่เปิดแผ่น ไม่ส่งคำขอ", !(await h.has("crm.deal.quote-sheet")) && h.st.bodies.length === 0); await h.shot(); } },
  { name: "doc-blocked-differs", route: L(), ready: L_READY, setup: (w) => { withDocs(Q)(w); w.deals.d1.differs = true; }, run: async (h) => { h.ck("ปุ่มปิด + เหตุผล", (await h.off("crm.deal-lines.issue.invoice")) === true, await h.text("crm.deal-lines.issue-why")); await h.shot(); } },
  { name: "doc-blocked-voided", route: L(), ready: L_READY, setup: withDocs({ ...Q, status: "VOIDED" }), run: async (h) => { h.ck("ใบเสนอราคาถูกยกเลิก = ปุ่มหลักเป็น \"ออกใบแจ้งหนี้\" กดได้ ไม่มีปุ่มใบเสนอราคา", (await h.off("crm.deal-lines.issue.invoice")) === false && !(await h.has("crm.deal-lines.issue.quote")), await h.text("crm.deal-lines.issue-why")); await h.shot(); } },
  // ───────── 5 ความเคลื่อนไหว ─────────
  ...LOOK.map(([v, o]) => ({ name: `timeline${v}`, route: TL, ready: "crm.timeline.list", ...o, ...(v ? {} : { mock: [["Timeline", "timeline"]] }), run: async (h) => {
    await h.shot(); if (v) return; const ids = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.timeline.act."],[data-testid^="crm.timeline.move."]')].map((e) => e.getAttribute("data-testid").replace("crm.timeline.", "")));
    h.ck("ใหม่สุดก่อน กิจกรรม+ย้ายขั้นเรียงตามเวลาเดียวกัน", eq(ids, ["act.t1", "act.t2", "move.h2", "act.t3", "move.h1"]), ids);
    const tall = () => h.page.$eval('[data-testid="crm.timeline.act.t3"]', (e) => e.getBoundingClientRect().height); const a = await tall(); await h.tap("crm.timeline.act.t3"); h.ck("ข้อความยาวพับ แตะแล้วกาง", (await tall()) > a + 60, [a, await tall()]);
    await h.tap("crm.timeline.filter.NOTE", 900); h.ck("กรองโน้ต = คำขอ type=NOTE เหลือแต่โน้ต ไม่มีแถวย้ายขั้น", eq(await h.ids("crm.timeline.act."), ["crm.timeline.act.t2", "crm.timeline.act.t3"]) && !(await h.ids("crm.timeline.move.")).length, h.gets(/type=NOTE/).length);
    await h.tap("crm.timeline.filter.CALL", 900); h.ck("กรองสาย", eq(await h.ids("crm.timeline.act."), ["crm.timeline.act.t1"])); await h.tap("crm.timeline.filter.all", 900);
    await h.type("crm.deal.note", "โน้ตใหม่จากแถบเวลา"); await h.tap("crm.deal.note-send", 1500); h.ck("จดโน้ต = ส่งครั้งเดียว ขึ้นบนสุด", h.st.bodies.length === 1 && /โน้ตใหม่จากแถบเวลา/.test(await h.text("crm.timeline.list")), h.sent());
    await h.tap("crm.timeline.back", 900); h.ck("ปุ่มกลับทำงาน (ลิงก์ตรง → จอแรกของระบบ เหมือนจออื่น)", !(await h.has("crm.timeline.list")) && h.url().startsWith("/crm/n"), h.url());
  } })),
  { name: "timeline-more", route: TL, ready: "crm.timeline.list", setup: (w) => { w.overlap = true; w.acts = Array.from({ length: 75 }, (_, i) => ({ id: `a${String(i).padStart(2, "0")}`, type: "NOTE", title: `โน้ต ${i}`, body: `โน้ต ${i}`, direction: null, outcome: null, ownerName: "ธนา", dueAt: null, startAt: null, doneAt: null, createdAt: new Date(Date.parse("2024-12-24T20:00:00+07:00") - i * 6 * 3600e3).toISOString(), contactId: "c1", dealId: "d1" })); w.deals.d1.history = [{ id: "h1", fromStageName: null, toStageName: "ลูกค้าใหม่", byName: "ธนา", enteredAt: "2024-12-10T02:00:00.000Z" }, { id: "h2", fromStageName: "ลูกค้าใหม่", toStageName: "เสนอราคา", byName: "ธนา", enteredAt: "2024-12-20T02:00:00.000Z" }]; }, run: async (h) => {
    const list = () => h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.timeline.act."],[data-testid^="crm.timeline.move."]')].map((e) => e.getAttribute("data-testid").replace("crm.timeline.", "")));
    const seen = new Set(); let first = (await list()); first.forEach((x) => seen.add(x)); const dupe = [];
    h.ck("หน้าแรก: แถวย้ายขั้นเก่ากว่าที่โหลดยังไม่โผล่", !first.includes("move.h1"), first.filter((x) => x.startsWith("move")));
    h.st.rules.push({ re: /cursor=30/, how: "err", status: 500, n: 1 });
    const order = []; const down = async (px) => { await h.page.evaluate((k) => { const r = document.querySelector('[data-testid="crm.timeline.list"]'); r.scrollTop += k; }, px); await h.sleep(260); const l = await list(); if (new Set(l).size !== l.length) dupe.push(l); l.forEach((x) => { if (!order.includes(x)) order.push(x); }); };
    order.push(...first); for (let i = 0; i < 12; i++) await down(500);
    if (await h.has("crm.timeline.list-retry")) { await h.page.$eval('[data-testid="crm.timeline.list-error"]', (e) => e.scrollIntoView()); await h.shot("timeline-more-failed"); h.ck("หน้าถัดไปล้ม: บอกท้ายรายการ แถวเดิมอยู่ ไม่ยิงซ้ำเอง", h.gets(/cursor=30/).length === 1, await h.text("crm.timeline.list-error")); await h.tap("crm.timeline.list-retry", 900); } else h.ck("หน้าถัดไปล้ม: มีปุ่มลองใหม่", false);
    for (let i = 0; i < 40; i++) await down(400);
    const acts = order.filter((x) => x.startsWith("act.")), want = Array.from({ length: 75 }, (_, i) => `act.a${String(i).padStart(2, "0")}`);
    h.ck("โหลดต่อครบ 75 ไม่ข้าม ไม่ซ้ำ (หน้าถัดไปจำลองมีแถวซ้ำ 2 แถว) เรียงใหม่→เก่า", eq(acts, want) && !dupe.length, { ได้: acts.length, ซ้ำ: dupe.length, คำขอ: h.gets(/^\/activities\?dealId=d1&take=30/).map((x) => /cursor=(\d+)/.exec(x.q)?.[1] ?? "แรก") });
    h.ck("แถวย้ายขั้นแทรกตรงเวลา", order.includes("move.h1") && order.includes("move.h2"), order.filter((x) => x.startsWith("move"))); await h.shot();
  } },
  { name: "timeline-empty", route: TL, ready: "crm.timeline.empty", setup: (w) => { w.acts = []; w.deals.d1.history = []; }, run: async (h) => { h.ck("ว่าง", true, await h.text("crm.timeline.empty")); await h.shot(); await h.tap("crm.timeline.filter.CALL", 900); h.ck("ว่างของตัวกรองสาย", true, await h.text("crm.timeline.empty")); } },
  { name: "timeline-contact", route: `/crm/n/c/c1?${S}`, ready: "crm.contact.name", run: async (h) => { await h.tap("crm.contact.timeline", 1500); h.ck("จากจอลูกค้า → แถบเวลาของลูกค้า", h.url().includes("contactId=c1") && (await h.ids("crm.timeline.act.")).length === 3, h.url()); h.ck("ไม่ขอ contacts.get เพิ่มในจอนี้", h.gets(/^\/contacts\/c1/).length === 1, h.gets(/^\/contacts\/c1/).length); await h.shot(); await h.tap("crm.timeline.back", 900); h.ck("กลับ = จอลูกค้า", h.url().startsWith("/crm/n/c/c1")); } },
  // ───────── 6 แผ่นของดีล ─────────
  { name: "deal-edit", route: D("n1"), ready: D_READY, run: async (h) => {
    const patches = () => h.sent().filter((x) => x.r === "PATCH /deals/n1");
    await menu(h, "edit"); await fresh(h, "edit"); await h.shot(); await h.type("crm.deal.edit.value", "1,250.50"); await h.tap("crm.deal.edit.save", 1500);
    h.ck("แก้มูลค่าอย่างเดียว = ส่งช่องเดียว 125050", eq(patches().map((x) => x.body), [{ valueSatang: 125050 }]), patches()); h.ck("จอข้างหลังเป็นค่าใหม่", /1,250\.5/.test(await h.text("crm.deal.value")), await h.text("crm.deal.value"));
    await menu(h, "edit"); await h.type("crm.deal.edit.value", ""); await h.tap("crm.deal.edit.save"); h.ck("มูลค่าว่าง = ข้อความ ไม่ส่ง", patches().length === 1, await h.text("crm.deal.edit.error"));
    await h.type("crm.deal.edit.value", "20000000.01"); await h.tap("crm.deal.edit.save"); h.ck("เกินเพดาน = ข้อความ ไม่ส่ง", patches().length === 1, await h.text("crm.deal.edit.error"));
    await h.type("crm.deal.edit.value", "0"); await h.tap("crm.deal.edit.save", 1500); h.ck("0 = ส่ง 0", eq(patches()[1]?.body, { valueSatang: 0 }), patches()[1]?.body);
    await menu(h, "edit"); await h.type("crm.deal.edit.title", ""); await h.tap("crm.deal.edit.save"); h.ck("ชื่อว่าง = ไม่ส่ง + ข้อความ", patches().length === 2, await h.text("crm.deal.edit.error"));
    await h.type("crm.deal.edit.title", "ชื่อใหม่"); await h.tap("crm.deal.edit.close-at"); await h.shot("deal-edit-day"); const day = (await h.ids("crm.deal.edit.day-2024-12-")).find((x) => x.endsWith("28")) ?? (await h.ids("crm.deal.edit.day-")).at(-1); await h.tap(day); await h.tap("crm.deal.edit.save", 1500);
    h.ck("ชื่อ + วันปิด = สองช่อง วันเป็น YYYY-MM-DD", eq(patches()[2]?.body, { title: "ชื่อใหม่", expectedCloseAt: "2024-12-28" }), patches()[2]?.body); h.ck("หัวจอ + แถววันเปลี่ยน", (await h.text(D_READY)) === "ชื่อใหม่", await h.text("crm.deal.close-at"));
    await menu(h, "edit"); await h.tap("crm.deal.edit.day-clear"); await h.tap("crm.deal.edit.save", 1500); h.ck("ล้างวัน = null", eq(patches()[3]?.body, { expectedCloseAt: null }), patches()[3]?.body);
    // ไม่รู้ผล
    h.st.rules.push({ re: /^PATCH/, how: "lost" }); await menu(h, "edit"); await h.type("crm.deal.edit.value", "777"); await h.tap("crm.deal.edit.save", 2500); const e = await h.text("crm.deal.edit.error"), open = await h.has("crm.deal.edit-sheet"); h.ck("คำตอบหาย: ไม่พูดว่ายังไม่บันทึก", !open || !!e, { แผ่นเปิด: open, ข้อความ: e }); await h.shot("deal-edit-unsure"); h.st.rules.length = 0;
    if (open) { const n = patches().length; await h.tap("crm.deal.edit.save", 1500); h.ck("กดอีก: เนื้อเดิม ค่าเดียว", patches().slice(n).every((x) => eq(x.body, { valueSatang: 77700 })) && h.w.deals.n1.valueSatang === 77700, patches().slice(n).map((x) => x.body)); }
  } },
  { name: "deal-edit-locked", route: D(), ready: D_READY, run: async (h) => { await menu(h, "edit"); await fresh(h, "edit"); h.ck("ดีลมีรายการ: ช่องมูลค่าล็อก + เหตุผล", await h.page.$eval('[data-testid="crm.deal.edit.value"]', (e) => e.readOnly || e.disabled), await h.text("crm.deal.edit-sheet")); await h.shot(); } },
  { name: "deal-owner", route: D(), ready: D_READY, run: async (h) => {
    const puts2 = () => h.sent().filter((x) => /owner$/.test(x.r)); h.st.rules.push({ re: /^PUT .*owner/, how: "lost" }); await menu(h, "owner"); await fresh(h, "owner"); await h.shot(); await h.tap("crm.deal.owner.u3", 2800);
    h.ck("คำตอบหาย: ส่งแต่ u3 ทุกครั้ง", puts2().every((x) => eq(x.body, { ownerUserId: "u3" })), { ส่ง: puts2(), แผ่น: await h.text("crm.deal.owner-sheet") }); h.st.rules.length = 0;
    if (await h.has("crm.deal.owner-sheet")) await h.tap("crm.deal.owner.u3", 1500); h.ck("จบที่ปุ๊ก ทั้งจอและเซิร์ฟเวอร์ ไม่สลับ", h.w.deals.d1.ownerUserId === "u3" && /ปุ๊ก/.test(await h.text("crm.deal.owner")), await h.text("crm.deal.owner"));
    h.st.rules.push({ re: /^PUT .*owner/, how: "err", status: 409, code: "approval_required", th: "x" }); await menu(h, "owner"); await fresh(h, "owner"); await h.tap("crm.deal.owner.u1", 1500); h.ck("409 ต้องอนุมัติ = แถบ 'ส่งขออนุมัติแล้ว' ผู้ดูแลไม่เปลี่ยน แผ่นปิด", !(await h.has("crm.deal.owner-sheet")) && /ปุ๊ก/.test(await h.text("crm.deal.owner")), await h.text("crm.deal.toast")); await h.shot("deal-owner-approval");
  } },
  { name: "deal-owner-gone", route: `/crm/n/deals?${S}`, ready: "crm.deals.card.d1", setup: (w) => { w.loseSight = true; }, run: async (h) => { await h.tap("crm.deals.card.d1", 1200); await menu(h, "owner"); await fresh(h, "owner"); await h.tap("crm.deal.owner.u3", 2500); h.ck("โอนแล้วมองไม่เห็น = ออกจากจอดีล ไม่ค้าง", h.url().startsWith("/crm/n/deals") && !(await h.has(D_READY)), { url: h.url(), แถบ: (await h.text("crm.deals.toast")) ?? (await h.text("crm.deals.error")) }); await h.shot(); } },
  { name: "deal-forecast", route: D(), ready: D_READY, run: async (h) => {
    const ps = () => h.sent().filter((x) => /^PATCH/.test(x.r)); await menu(h, "forecast"); await fresh(h, "forecast"); await h.shot(); await h.tap("crm.deal.forecast.BEST_CASE", 800); h.ck("แตะค่าเดิม = ปิด ไม่ส่ง", ps().length === 0 && !(await h.has("crm.deal.forecast-sheet")));
    h.st.rules.push({ re: /^PATCH/, how: "never" }); await menu(h, "forecast"); await fresh(h, "forecast"); await h.tap("crm.deal.forecast.COMMIT", 2500); h.ck("ไม่ถึงเซิร์ฟเวอร์: ข้อความ · ตัวเลือกไม่สลับเอง", h.w.deals.d1.forecastCategory === "BEST_CASE", await h.text("crm.deal.forecast.error")); h.st.rules.length = 0;
    await h.tap("crm.deal.forecast.COMMIT", 1200); h.ck("ส่ง { forecastCategory: COMMIT }", ps().every((x) => eq(x.body, { forecastCategory: "COMMIT" })) && h.w.deals.d1.forecastCategory === "COMMIT", ps()); await menu(h); h.ck("เมนูแสดงค่าใหม่", /มั่นใจ/.test(await h.text("crm.deal.menu.forecast")), await h.text("crm.deal.menu.forecast"));
  } },
  { name: "deal-pipeline", route: D(), ready: D_READY, rules: [], run: async (h) => {
    const ps = () => h.sent().filter((x) => /pipeline$/.test(x.r)); await menu(h, "pipeline"); await fresh(h, "pipeline"); await h.sleep(500); const r = (await h.rows("crm.deal.pipeline.")).filter((x) => /^p\d/.test(x[0])); h.ck("เลือกได้เฉพาะสายงานอื่นที่ยังใช้ (ไม่มีสายปัจจุบัน/ที่เก็บแล้ว) บอกขั้นแรก", eq(r.map((x) => x[0]), ["p2"]), r); h.ck("ยังไม่เลือก = ปุ่มปิด", (await h.off("crm.deal.pipeline.save")) === true);
    await h.tap("crm.deal.pipeline.p2"); await h.shot(); h.ck("แตะเลือกยังไม่ส่ง", ps().length === 0); h.st.rules.push({ re: /^PUT .*pipeline/, how: "lost" }); await fire(h, "crm.deal.pipeline.save", 3); await h.sleep(3000);
    h.ck("คำตอบหายแต่ย้ายแล้ว: ปิดเองว่าย้ายแล้ว รหัสเดียว", !(await h.has("crm.deal.pipeline-sheet")) && new Set(ps().map((x) => x.key)).size === 1 && ps().every((x) => eq(x.body, { pipelineId: "p2" })), { ส่ง: ps(), แถบ: await h.text("crm.deal.toast") }); h.ck("แถบขั้นเป็นของสายงานใหม่", /นัดสำรวจ/.test(await h.text("crm.deal.stage.0")), await h.text("crm.deal.stage.0")); await h.shot("deal-pipeline-moved");
  } },
  { name: "deal-pipeline-none", route: D(), ready: D_READY, setup: (w) => { w.onePipe = true; }, run: async (h) => { await menu(h, "pipeline"); await h.wait("crm.deal.pipeline.none"); h.ck("ไม่มีสายงานอื่น = ข้อความ", true, await h.text("crm.deal.pipeline.none")); await h.shot(); } },
  ...[["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }], ["-lost", { how: "lost" }], ["-never", { how: "never" }]].map(([v, o]) => ({ name: `deal-reopen${v}`, route: D(v === "-lost" ? "w1" : "x1"), ready: D_READY, ...o, run: async (h) => {
    const ps = () => h.sent().filter((x) => /reopen$/.test(x.r)), R = "crm.deal.reopen"; await h.tap(R); await h.wait(`${R}-sheet`); await fresh(h, "reopen"); await h.sleep(300);
    h.ck("จังหวะแรก: ไม่มีเหตุผล = ต่อไปไม่ได้", (await h.off(`${R}.next`)) === true); await h.type(`${R}.reason`, "ก  ข"); h.ck("เหตุผลสั้นกว่า 5 = ยังปิด", (await h.off(`${R}.next`)) === true); await h.tap(`${R}.stage.1`); await h.type(`${R}.reason`, "ลูกค้ากลับมาคุยต่อ"); await h.shot(`deal-reopen-1${v}`); await h.tap(`${R}.next`); h.ck("หน้ายืนยันบอกผล · ยังไม่ส่ง", ps().length === 0 && (await h.has(`${R}.effects`)), await h.text(`${R}.effects`)); await h.shot(`deal-reopen-2${v}`);
    await h.tap(`${R}.back`); h.ck("กลับ = เหตุผลที่พิมพ์ยังอยู่", (await h.val(`${R}.reason`)) === "ลูกค้ากลับมาคุยต่อ"); await h.tap(`${R}.next`); if (o.how) h.st.rules.push({ re: /reopen/, how: o.how });
    await fire(h, `${R}.confirm`, 4); await h.poke(`${R}.confirm`, 2); await h.sleep(2600);
    if (o.how === "never") { h.ck("ไม่ถึง: ข้อความไม่รู้ผล แผ่นค้าง", await h.has(`${R}-sheet`), await h.text(`${R}.error`)); await h.shot("deal-reopen-unsure"); h.st.rules.length = 0; await h.tap((await h.has(`${R}.confirm`)) ? `${R}.confirm` : `${R}.next`, 2000); }
    h.ck("เนื้อ = confirm + ขั้นที่เลือก + เหตุผล · กดรัวแล้วไม่มีคำสั่งซ้ำผิด", ps().length >= 1 && (o.how || ps().length === 1) && ps().every((x) => eq(x.body, { confirm: true, stageId: "s2", reason: "ลูกค้ากลับมาคุยต่อ" })), ps());
    h.ck("จอเป็นดีลเปิดอยู่ แผ่นปิด", !(await h.has(`${R}-sheet`)) && !(await h.has("crm.deal.closed")), await h.text("crm.deal.toast")); await h.shot(`deal-reopen-3${v}`);
  } })),
  ...[["", null], ["-lost", "lost"], ["-never", "never"], ["-409", "err"]].map(([v, how]) => ({ name: `deal-delete${v}`, route: `/crm/n/deals?${S}`, ready: "crm.deals.card.n1", run: async (h) => {
    const X = "crm.deal.delete", ps = () => h.sent().filter((x) => /^DELETE/.test(x.r)); await h.tap("crm.deals.card.n1", 1300); await menu(h, "delete"); await fresh(h, "delete"); await h.type(`${X}.reason`, "ใส่ผิดใบ"); await h.shot(`deal-delete-1${v}`); await h.tap(`${X}.next`); h.ck("จังหวะแรกไม่ส่ง · หน้ายืนยันบอกว่ากู้คืนไม่ได้", ps().length === 0 && /กู้คืนไม่ได้/.test(await h.text(`${X}.effects`)), await h.text(`${X}-sheet`)); await h.shot(`deal-delete-2${v}`);
    if (how) h.st.rules.push({ re: /^DELETE/, how, status: 409, code: "conflict", th: "ดีลนี้มีเอกสารบัญชี ลบไม่ได้" }); await fire(h, `${X}.confirm`, 4); await h.sleep(2800);
    if (how === "err") { h.ck("409 = ข้อความของเซิร์ฟเวอร์ ดีลยังอยู่", !!h.w.deals.n1 && (await h.has(`${X}-sheet`)), await h.text(`${X}.error`)); return; }
    if (how === "never") { h.ck("ไม่ถึง: ข้อความไม่รู้ผล ดีลยังอยู่", await h.has(`${X}-sheet`), await h.text(`${X}.error`)); h.st.rules.length = 0; await h.tap((await h.has(`${X}.confirm`)) ? `${X}.confirm` : `${X}.next`, 2500); }
    h.ck("เนื้อ = confirm + เหตุผล", ps().every((x) => eq(x.body, { confirm: true, reason: "ใส่ผิดใบ" })) && (how || ps().length === 1), ps()); const bar = (await h.text("crm.deals.toast")) ?? (await h.text("crm.deals.error"));
    h.ck("ออกจากจอดีล การ์ดหาย มีแถบบอก", h.url().startsWith("/crm/n/deals") && !(await h.has("crm.deals.card.n1")) && !!bar, { url: h.url(), แถบ: bar }); await h.shot(`deal-delete-3${v}`);
  } })),
  // ───────── 7 403 / 404 / ล้ม / โหลด ─────────
  ...[["lines", L, "crm.deal-lines", /^GET \/deals\/d1$/], ["timeline", () => TL, "crm.timeline", /^GET \/activities/], ["deal", D, "crm.deal", /^GET \/deals\/d1$/], ["contact", () => `/crm/n/c/c1?${S}`, "crm.contact", /^GET \/contacts\/c1$/], ["company", () => `/crm/n/co/f1?${S}`, "crm.company", /^GET \/companies\/f1$/]].flatMap(([k, r, id, re]) => [
    ...[[403, "scope_missing"], [404, "not_found"]].map(([status, code]) => ({ name: `state-${k}-${status}`, route: r(), ready: `${id}.load-error`, rules: [{ re, how: "err", status, code, th: "ไม่พบ" }], run: async (h) => { h.ck(`${status}: มีแต่ปุ่มกลับ`, (await h.has(`${id}.load-error-back`)) && !(await h.has(`${id}.load-error-retry`)), await h.text(`${id}.load-error`)); await h.shot(); await h.tap(`${id}.load-error-back`, 1200); h.ck("กลับ = ออกจากจอ", !(await h.has(`${id}.load-error`)), h.url()); } })),
    { name: `state-${k}-500`, route: r(), ready: `${id}.load-error`, rules: [{ re, how: "err", status: 500 }], run: async (h) => { h.ck("500: ลองใหม่", await h.has(`${id}.load-error-retry`), await h.text(`${id}.load-error`)); h.st.rules.length = 0; await h.tap(`${id}.load-error-retry`, 1500); h.ck("ลองใหม่ได้จริง", !(await h.has(`${id}.load-error`))); } },
  ]),
  { name: "deals-empty", label: "CRM (ลูกค้า/ดีล)", route: `/crm/n/deals?${S}`, ready: "crm.deals.empty", setup: (w) => { w.noDeals = true; }, mock: [["Empty", "deals-empty"]], run: async (h) => { h.ck("จอดีลว่าง + ปุ่มเปิดดีลแรก", await h.has("crm.deals.first"), await h.text("crm.deals.empty")); await h.shot(); } },
  // ───────── 8 จอดีลหลังต่อแถบเวลา ─────────
  { name: "deal-scroll", size: N, route: D(), ready: D_READY, run: async (h) => {
    const m = () => h.page.evaluate(() => { const s = document.querySelector('[data-testid="crm.deal.scroll"]'); s.scrollTop = s.scrollHeight; return [s.clientHeight, s.scrollHeight, s.scrollTop]; }); const s = await m(); await h.sleep(300); const a = await h.seen("crm.deal.timeline"), b = await h.seen("crm.deal.lines");
    h.ck("360×740: เลื่อนถึงท้าย แถวรายการสินค้า/ความเคลื่อนไหวเห็นครบ ไม่ถูกแถบจดโน้ตบัง", s[1] > s[0] && a.clear && b.clear, { s, a, b }); await h.shot(); await h.tap("crm.deal.timeline", 1300); await h.page.goBack(); await h.sleep(900); const st = await h.page.evaluate(() => document.querySelector('[data-testid="crm.deal.scroll"]').scrollTop); h.ck("กลับจากแถบเวลา: ตำแหน่งเลื่อนเดิม", Math.abs(st - s[2]) < 3, [s[2], st]);
    await h.page.evaluate(() => { document.querySelector('[data-testid="crm.deal.scroll"]').scrollTop = 0; }); await h.tap("crm.deal.stage.2", 1500); h.ck("แตะแถบขั้น = ย้ายขั้นตามเดิม (คำสั่งเดียว)", h.sent().length === 1 && h.w.deals.d1.stageId === "s3", h.sent());
  } },
  { name: "board-drag", size: TAB, route: `/crm/n/deals?${S}`, ready: "crm.deals.card.n1", run: async (h) => {
    const at = (id) => h.page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x + b.width / 2, b.y + Math.min(b.height / 2, 60)]; }, `[data-testid="${id}"]`), a = await at("crm.deals.card.n1"), b = await at("crm.deals.card.d1");
    await h.page.mouse.move(...a); await h.page.mouse.down(); await h.sleep(700); const lifted = await h.has("crm.deals.lifted"); for (let i = 1; i <= 12; i++) { await h.page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 12, a[1] + 8); await h.sleep(40); } await h.sleep(300); await h.shot(); await h.page.mouse.up(); await h.sleep(1500);
    h.ck("กดค้างแล้วลากการ์ดข้ามขั้น = ย้ายขั้นครั้งเดียว", lifted && h.sent().length === 1 && h.w.deals.n1.stageId === "s2", { ยกขึ้น: lifted, ส่ง: h.sent(), ขั้น: h.w.deals.n1.stageId }); await h.shot("board-dragged");
  } },
  // ───────── 9 จอแคบ/แท็บเล็ต ─────────
  { name: "narrow-dealmenu", size: N, route: D("x1"), ready: D_READY, run: async (h) => { await menu(h); h.ck("เมนู 7 แถวอยู่ในจอ", (await h.seen("crm.deal.menu.delete"))?.clear, await h.seen("crm.deal.menu.delete")); await h.shot(); } },
  { name: "narrow-lines", size: N, route: L(), ready: L_READY, setup: (w) => { for (let i = 0; i < 9; i++) w.deals.d1.lines.push({ id: `e${i}`, productId: null, name: `รายการเสริมชื่อยาวมากเพื่อดูการตัดบรรทัด ${i + 1}`, qty: 1, unitPriceSatang: 123456, discountBp: 500, vatRateBp: 700, note: "หมายเหตุยาวของรายการนี้", priceChanged: true }); }, run: async (h) => {
    await h.shot(); await openLines(h); h.ck("แผ่น 12 แถว: ปุ่มบันทึกอยู่ในจอ หัวแผ่นไม่เลยขอบบน", (await h.seen("crm.deal.items.save")).clear, await h.seen("crm.deal.items.save")); await h.shot("narrow-lines-sheet"); await h.tap("crm.deal.items.row.0"); await h.tap("crm.deal.item.more"); h.ck("แก้แถว + รายละเอียดเพิ่ม: ปุ่มใช้อยู่ในจอ", (await h.seen("crm.deal.item.use")).clear, await h.seen("crm.deal.item.use")); await h.shot("narrow-lines-row");
    await h.page.$eval('[data-testid="crm.deal.item.remove"]', (e) => e.scrollIntoView({ block: "end" })); h.ck("เลื่อนถึงปุ่มเอาออกได้", (await h.seen("crm.deal.item.remove")).clear, await h.seen("crm.deal.item.remove"));
  } },
  { name: "narrow-edit", size: N, route: D("n1"), ready: D_READY, run: async (h) => { await menu(h, "edit"); await fresh(h, "edit"); await h.tap("crm.deal.edit.close-at"); h.ck("แก้ดีล + ปฏิทินกาง: ปุ่มบันทึกอยู่ในจอ", (await h.seen("crm.deal.edit.save")).clear, await h.seen("crm.deal.edit.save")); await h.shot(); } },
  { name: "narrow-reopen", size: N, route: D("x1"), ready: D_READY, run: async (h) => { await h.tap("crm.deal.reopen"); await fresh(h, "reopen"); h.ck("เปิดอีกครั้ง: ปุ่มต่อไปอยู่ในจอ", (await h.seen("crm.deal.reopen.next")).clear, await h.seen("crm.deal.reopen.next")); await h.shot(); } },
  { name: "tablet-deals", size: TAB, route: `/crm/n/deals?${S}`, ready: "crm.deals.card.d1", run: async (h) => {
    h.ck("ก่อนเปิดแผง มีปุ่ม +", await h.has("crm.deals.add")); await h.tap("crm.deals.card.d1", 1800); const p = await h.seen("crm.panel"); h.ck("แผงเลื่อนจากขวา · ปุ่ม + ซ่อน", p.right === p.vw && !(await h.has("crm.deals.add")), p); await h.shot("tablet-deal-panel");
    await h.tap("crm.deal.timeline", 1300); h.ck("ความเคลื่อนไหวในแผงเดิม", (await h.has("crm.timeline.list")) && h.url().startsWith("/crm/n/deals")); await h.shot("tablet-panel-timeline"); await h.tap("crm.timeline.back", 900); h.ck("กลับ = ใบดีลในแผง", await h.has(D_READY));
    await h.tap("crm.deal.lines", 1000); await h.tap("crm.deal-lines.issue.quote", 900); h.ck("ออกใบจากแผง: แผ่นขึ้นเหนือแผง", (await h.seen("crm.deal.quote.save"))?.clear, await h.seen("crm.deal.quote.save")); await h.shot("tablet-quote-sheet"); await h.tap("crm.deal.quote.save", 1500); h.ck("แถบสำเร็จขึ้นในแผง", !!(await h.text("crm.deal-lines.toast")), await h.text("crm.deal-lines.toast"));
    await h.tap("crm.deal-lines.back", 900); await menu(h); await h.shot("tablet-dealmenu"); await h.page.evaluate(() => document.querySelector('[data-testid="crm.deal.menu-sheet-dim"]').click()); await h.sleep(500);
    await h.page.evaluate(() => document.querySelector('[data-testid="crm.panel.dim"]').click()); await h.sleep(1200); h.ck("ปิดแผง ปุ่ม + กลับมา", !(await h.has("crm.panel")) && (await h.has("crm.deals.add")));
    await h.tap("crm.deals.card.n1", 1600); await menu(h, "delete"); await fresh(h, "delete"); await h.type("crm.deal.delete.reason", "ใส่ผิดใบ"); await h.tap("crm.deal.delete.next"); await h.tap("crm.deal.delete.confirm", 2500); h.ck("ลบจากแผง: แผงปิดเอง การ์ดหาย แถบขึ้นที่จอหลัก", !(await h.has("crm.panel")) && !(await h.has("crm.deals.card.n1")), (await h.text("crm.deals.toast")) ?? (await h.text("crm.deals.error"))); await h.shot("tablet-deleted");
  } },
];
