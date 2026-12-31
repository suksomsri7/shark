// ฉากรอบ R2 ของ C5 (ผู้ทดสอบ · ข้อมูลจำลอง) — SCENES=r2 (หรือ all2 = C5 + R1 + R2) · ภาพชื่อขึ้นต้น r2-
const S = "sys=crm1", D = (id = "d1") => `/crm/n/d/${id}?${S}`, L = (id = "d1") => `/crm/n/lines?dealId=${id}&${S}`;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const D_READY = "crm.deal.title", L_READY = "crm.deal-lines.scroll";
const menu = async (h, item) => { await h.tap("crm.deal.menu"); await h.wait("crm.deal.menu-sheet"); if (item) await h.tap(`crm.deal.menu.${item}`); };
const fresh = (h, id) => h.gone(`crm.deal.${id}.checking`);
const openLines = async (h) => { await h.tap("crm.deal-lines.edit"); await h.wait("crm.deal.lines-sheet"); await h.gone("crm.deal.items.checking"); await h.sleep(300); };
const addRow = async (h, v) => { if (!(await h.has("crm.deal.item.name"))) await h.tap("crm.deal.items.add"); await h.type("crm.deal.item.name", v.name); await h.type("crm.deal.item.qty", v.qty ?? "1"); await h.type("crm.deal.item.price", v.price); await h.tap("crm.deal.item.use"); };
const dropAll = async (h, n) => { for (let i = 0; i < n; i++) { await h.tap("crm.deal.items.row.0"); await h.tap("crm.deal.item.remove"); } };
const puts = (h) => h.sent().filter((x) => /^PUT .*lines/.test(x.r));
const N360x560 = { w: 360, h: 560, dsf: 2 }, N320 = { w: 320, h: 568, dsf: 2 }, N320x420 = { w: 320, h: 420, dsf: 2 };
const X = "crm.deal.delete";
const toConfirm = async (h) => { await menu(h, "delete"); await fresh(h, "delete"); await h.type(`${X}.reason`, "ใส่ผิดใบ"); await h.tap(`${X}.next`, 700); };

export const SCENES = [
  // ───────── 1 ลบแล้วคำตอบหาย ─────────
  { name: "r2-del-late", route: D("n1"), ready: D_READY, rules: [{ re: /^DELETE/, how: "never", n: 2 }], run: async (h) => {
    await toConfirm(h); await h.tap(`${X}.confirm`, 3500);
    const after1 = { sheet: await h.has(`${X}-sheet`), txt: (await h.text(`${X}-sheet`))?.slice(0, 300), url: h.url() };
    await h.shot("r2-del-late-1-unsure");
    h.ck("1: คำสั่งลบแรกไปไม่ถึง ⇒ ดีลยังอยู่ในเซิร์ฟเวอร์จำลอง", !!h.w.deals.n1, after1);
    await h.sleep(1500); // ให้จอโหลดค่าจริงใหม่ (เห็นดีลยังอยู่)
    const g = h.gets(/^\/deals\/n1$/).length;
    delete h.w.deals.n1; // เซิร์ฟเวอร์ลบช้าเสร็จทีหลัง
    if (await h.has(`${X}.confirm`)) await h.tap(`${X}.confirm`, 3500);
    const txt = (await h.body()) ?? "";
    await h.shot("r2-del-late-2-after");
    h.ck("1: กดยืนยันซ้ำได้ 404 ⇒ ข้อความ \"ลบดีล … แล้ว\"", /ลบดีล.*ทริปบริษัทประจำปี.*แล้ว/.test(txt), { found: txt.match(/ลบดีล[^|]*/)?.[0], gets: g, url: h.url() });
    h.ck("1: ไม่ขึ้น \"ถูกลบหรือโอนไปแล้ว\"", !/ถูกลบหรือโอนไปแล้ว/.test(txt), txt.slice(0, 300));
    h.ck("1 (ข้อมูล): DELETE ที่ส่ง = 2 ครั้งไปไม่ถึง (รหัสเดียว) + 1 ครั้งหลังกดซ้ำได้ 404", h.sent().filter((x) => /^DELETE/.test(x.r)).map((x) => x.out).join() === "never,never,404", h.sent().map((x) => [x.r, x.key, x.out]));
  } },
  { name: "r2-del-others", route: D("n1"), ready: D_READY, run: async (h) => {
    // ไม่เคยสั่งลบเอง: คนอื่นลบดีลไปแล้วระหว่างเปิดอยู่ แล้วเราลองลบ
    await toConfirm(h); h.w.deals.n1.hiddenNow = true; await h.tap(`${X}.confirm`, 2500);
    const txt = (await h.body()) ?? "";
    await h.shot("r2-del-others");
    h.ck("1 (ตรงข้าม): คนอื่นลบไปแล้ว ไม่เคยสั่งลบเอง ⇒ ข้อความเดิม \"ถูกลบหรือโอนไปแล้ว\"", /ถูกลบหรือโอนไปแล้ว|ไม่พบ/.test(txt) && !/ลบดีล.*แล้ว/.test(txt), { m: txt.match(/[^|]*(ถูกลบ|ไม่พบ)[^|]*/)?.[0], head: txt.slice(0, 260) });
    h.ck("1 (ตรงข้าม): ไม่ใช่ข้อความ \"ลบดีล … แล้ว\"", !/ลบดีล “?.*”? แล้ว/.test(txt), txt.slice(0, 200));
  } },
  { name: "r2-del-others-open", route: D("n1"), ready: null, setup: (w) => { w.deals.n1.hiddenNow = true; }, run: async (h) => {
    const txt = (await h.body()) ?? "";
    h.ck("1 (ตรงข้าม): เปิดดีลที่ถูกลบไปแล้ว = ข้อความเดิม", !/ลบดีล.*แล้ว/.test(txt), txt.slice(0, 260)); await h.shot("r2-del-others-open");
  } },
  // ───────── 2 แถบเวลาไม่มี sys ─────────
  { name: "r2-tl-nosys", route: "/crm/n/timeline?dealId=d1", ready: "crm.timeline.filter.all", rules: [{ re: /^GET \/deals\/d1/, how: "hold" }], run: async (h) => {
    await h.sleep(800);
    const lst0 = h.gets(/^\/activities\?.*dealId=d1/).filter((x) => !/status=/.test(x.q)).length;
    h.ck("2: ระหว่างยังไม่รู้ระบบ (deals.get ค้าง) ยังไม่ถาม activities.list", lst0 === 0, { lst0, reqs: h.st.reqs.map((x) => `${x.m} ${x.r}${x.q}`).slice(-8) });
    await h.page.click('[data-testid="crm.timeline.filter.CALL"]'); await h.sleep(400);
    await h.page.click('[data-testid="crm.timeline.filter.NOTE"]'); await h.sleep(400);
    await h.shot("r2-tl-nosys-held");
    const sel0 = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.timeline.filter."]')].filter((e) => { const t = getComputedStyle(e.querySelector("*") ?? e).color.match(/[\d.]+/g).map(Number); return t[0] + t[1] + t[2] > 600; }).map((e) => e.getAttribute("data-testid").replace("crm.timeline.filter.", "")));
    h.release(); await h.sleep(2500);
    const lst = h.gets(/^\/activities\?.*dealId=d1/).filter((x) => !/status=/.test(x.q));
    const sel = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.timeline.filter."]')].filter((e) => { const t = getComputedStyle(e.querySelector("*") ?? e).color.match(/[\d.]+/g).map(Number); return t[0] + t[1] + t[2] > 600; }).map((e) => e.getAttribute("data-testid").replace("crm.timeline.filter.", "")));
    const types = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.timeline.act."]')].map((e) => e.innerText.replace(/\n+/g, " ").slice(0, 40)));
    await h.shot("r2-tl-nosys");
    h.ck("2: คำขอ activities.list รอบเดียว (ตัวกรองล่าสุด = NOTE)", lst.length === 1 && /type=NOTE/.test(lst[0].q), lst.map((x) => x.q));
    h.ck("2: ชิปที่เลือก = NOTE ตรงกับรายการที่แสดง (ไม่มีแถวสาย)", eq(sel, ["NOTE"]) && !types.some((t) => /โทรออก/.test(t)) && types.length >= 1, { sel, sel0, types });
  } },
  { name: "r2-tl-nosys-plain", route: "/crm/n/timeline?dealId=d1", ready: "crm.timeline.list", run: async (h) => {
    const lst = h.gets(/^\/activities\?.*dealId=d1/).filter((x) => !/status=/.test(x.q));
    h.ck("2: ไม่มี sys ปกติ: activities.list รอบเดียว", lst.length === 1, lst.map((x) => x.q)); await h.shot("r2-tl-nosys-plain");
  } },
  { name: "r2-tl-nosys-dead", route: "/crm/n/timeline?dealId=d1", ready: "crm.timeline.load-error", setup: (w) => { w.deals.d1.hiddenNow = true; w.acts = []; w.deals.d1.history = []; }, run: async (h) => {
    h.ck("2: ดีลเปิดไม่ได้ (404) = จอผิดพลาดของดีล ไม่หมุนค้าง", !(await h.has("crm.timeline.loading")), await h.text("crm.timeline.load-error")); await h.shot("r2-tl-nosys-dead");
  } },
  // ───────── 3 หน้ายืนยันเปิดดีลที่ชนะอีกครั้ง บนจอเตี้ย ─────────
  ...[["360x560", N360x560], ["320x568", N320], ["320x420", N320x420]].map(([k, size]) => ({ name: `r2-reopen-short-${k}`, size, route: D("w1"), ready: D_READY, run: async (h) => {
    const R = "crm.deal.reopen"; await h.tap(R); await h.wait(`${R}-sheet`); await h.gone(`crm.deal.reopen.checking`).catch?.(() => {}); await h.sleep(300);
    await h.tap(`${R}.stage.1`); await h.type(`${R}.reason`, "ลูกค้ากลับมาคุยต่อ"); await h.tap(`${R}.next`); await h.sleep(600);
    await h.shot(`r2-reopen-short-${k}-top`);
    const info = await h.page.evaluate(() => { const root = document.querySelector('[data-testid="crm.deal.reopen.sure"]'); const q = (id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const b = e.getBoundingClientRect(), p = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { top: Math.round(b.top), bottom: Math.round(b.bottom), inView: b.top >= 0 && b.bottom <= innerHeight, clear: !!p && (e.contains(p) || p.contains(e)) }; }; return { root: root && { ch: root.clientHeight, sh: root.scrollHeight, scrollable: root.scrollHeight > root.clientHeight + 2, ov: getComputedStyle(root).overflowY }, back: q("crm.deal.reopen.back"), confirm: q("crm.deal.reopen.confirm"), vh: innerHeight }; });
    const scr = await h.page.evaluate(() => { const r = document.querySelector('[data-testid="crm.deal.reopen.sure"]'); if (!r) return null; r.scrollTop = r.scrollHeight; return Math.round(r.scrollTop); });
    await h.sleep(400); await h.shot(`r2-reopen-short-${k}-end`);
    h.ck(`3 ${k}: ปุ่ม กลับ/ยืนยัน อยู่ในจอและไม่ถูกบัง`, info.back?.inView && info.back?.clear && info.confirm?.inView && info.confirm?.clear, info);
    h.ck(`3 ${k}: ส่วนเนื้อเลื่อนได้ (ถ้าเนื้อยาวกว่าจอ) · เลื่อนถึงท้ายได้`, !!info.root && (info.root.scrollable ? scr > 0 : true), { info: info.root, scrolledTo: scr });
    h.ck(`3 ${k}: หลังเลื่อนสุด ข้อความผล (ค่าคอม) อ่านครบ`, /ค่าคอม/.test((await h.text(`${R}.effects`)) ?? ""), await h.text(`${R}.effects`));
    h.ck(`3 ${k}: กด กลับ ได้ (ไม่มีคำขอเขียน)`, await (async () => { await h.tap(`${R}.back`, 600); return h.st.bodies.length === 0 && !(await h.has(`${R}.confirm`)); })(), h.sent());
    await h.tap(`${R}.next`, 600); await h.tap(`${R}.confirm`, 1800);
    const rs = h.sent().filter((x) => /reopen$/.test(x.r)); h.ck(`3 ${k}: กด ยืนยัน ได้ = คำขอ reopen เดียว`, rs.length === 1, rs);
  } })),
  // ───────── 4 โอนซ้ำ Idempotent-Replayed ─────────
  { name: "r2-owner-old", route: D(), ready: D_READY, setup: (w) => { w.ownerApproval = true; w.replayHeader = true; }, rules: [{ re: /^PUT .*owner/, how: "lost", n: 2 }], run: async (h) => {
    await menu(h, "owner"); await fresh(h, "owner");
    await h.tap("crm.deal.owner.u3", 2800); // ครั้งแรก: คำขอไปถึง (ยื่นอนุมัติ) แต่คำตอบหาย
    const t1 = (await h.body()) ?? ""; await h.shot("r2-owner-old-1");
    for (let i = 0; i < 2; i++) { if (await h.has("crm.deal.owner-sheet")) await h.tap("crm.deal.owner.u3", 2800); }
    const txt = (await h.body()) ?? "", ps = h.sent().filter((x) => /owner$/.test(x.r));
    await h.shot("r2-owner-old-2");
    h.ck("4: กดซ้ำได้คำตอบเก่า (หัว Idempotent-Replayed) ⇒ บอกว่าครั้งนี้ไม่ได้ส่งใหม่", /ไม่ได้ส่งใหม่/.test(`${t1} ${txt}`), { ข้อความ: (txt.match(/[^|]*(ส่งใหม่|ส่งขออนุมัติ)[^|]*/g) ?? []).slice(0, 3), t1: (t1.match(/[^|]*(ส่งใหม่|ส่งขออนุมัติ)[^|]*/g) ?? []).slice(0, 3) });
    h.ck("4: ไม่ขึ้น \"ส่งขออนุมัติแล้ว\" แบบส่งใหม่ในครั้งที่เป็นคำตอบเก่า", !/^.*ส่งขออนุมัติแล้ว/.test((txt.match(/[^|]*(ส่งใหม่|ส่งขออนุมัติ)[^|]*/g) ?? []).join("|")) || /ไม่ได้ส่งใหม่/.test(txt), { ps, replays: h.st.bodies.filter((x) => x.replay).length });
  } },
  { name: "r2-owner-new", route: D(), ready: D_READY, setup: (w) => { w.ownerApproval = true; w.replayHeader = true; }, run: async (h) => {
    await menu(h, "owner"); await fresh(h, "owner"); await h.tap("crm.deal.owner.u3", 2500);
    const txt = (await h.body()) ?? ""; await h.shot("r2-owner-new");
    h.ck("4 (ตรงข้าม): ส่งครั้งแรกปกติ ⇒ \"ส่งคำขอถึงผู้จัดการแล้ว\" ไม่ใช่ \"ไม่ได้ส่งใหม่\"", /ส่งคำขอถึงผู้จัดการแล้ว/.test(txt) && !/ไม่ได้ส่งใหม่/.test(txt), (txt.match(/[^|]*ส่งคำขอถึงผู้จัดการแล้ว[^|]*/) ?? [])[0]);
  } },
  // ───────── 5 คนอื่นยื่นส่วนลดระหว่างแก้ ─────────
  { name: "r2-lines-unsaved", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" });
    h.w.deals.d1.hasPendingLines = true;
    await h.tap("crm.deal.items.save", 2000);
    const un = await h.has("crm.deal.items.unsaved"), t = await h.text("crm.deal.items.unsaved");
    await h.shot("r2-lines-unsaved");
    h.ck("5: มีบรรทัด crm.deal.items.unsaved \"รายการที่คุณเพิ่งแก้ยังไม่ได้บันทึก\"", un && /ยังไม่ได้บันทึก/.test(t ?? ""), { t, why: await h.text("crm.deal.items.why"), err: await h.text("crm.deal.items.error") });
    h.ck("5: ไม่มีคำขอเขียน", h.st.bodies.length === 0, h.sent());
    h.ck("5: เซิร์ฟเวอร์ไม่ถูกทับ", h.w.deals.d1.lines.every((x) => x.name !== "ค่าเรือ"));
  } },
  { name: "r2-lines-unsaved-en", lang: "en", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await addRow(h, { name: "Boat", price: "1000" }); h.w.deals.d1.hasPendingLines = true; await h.tap("crm.deal.items.save", 2000);
    h.ck("5 EN: บรรทัดยังไม่ได้บันทึก", await h.has("crm.deal.items.unsaved"), await h.text("crm.deal.items.unsaved")); await h.shot("r2-lines-unsaved-en");
  } },
  { name: "r2-lines-unsaved-none", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); h.ck("5 (ตรงข้าม): ไม่มีคำขอค้าง ไม่เปิดแผ่นก็ไม่มีบรรทัด unsaved", !(await h.has("crm.deal.items.unsaved"))); await h.shot("r2-lines-unsaved-none");
  } },
  // ───────── 6 ลบดีลที่มีคำขอส่วนลดค้าง ─────────
  { name: "r2-del-pending", route: D("d1"), ready: D_READY, setup: (w) => { w.deals.d1.hasPendingLines = true; }, run: async (h) => {
    await toConfirm(h); const eff = (await h.text(`${X}.effects`)) ?? "", whole = (await h.text(`${X}-sheet`)) ?? ""; await h.shot("r2-del-pending");
    h.ck("6: ดีลมีคำขอส่วนลดค้าง ⇒ มีบรรทัด \"คำขออนุมัติส่วนลดที่รออยู่จะถูกยกเลิก\"", /คำขออนุมัติส่วนลดที่รออยู่จะถูกยกเลิก/.test(whole), { eff, whole: whole.slice(0, 400) });
    h.ck("6: ยังไม่มีคำขอเขียน", h.st.bodies.length === 0);
  } },
  { name: "r2-del-pending-en", lang: "en", route: D("d1"), ready: D_READY, setup: (w) => { w.deals.d1.hasPendingLines = true; }, run: async (h) => {
    await toConfirm(h); const whole = (await h.text(`${X}-sheet`)) ?? ""; await h.shot("r2-del-pending-en");
    h.ck("6 EN: บรรทัดยกเลิกคำขอ", /cancel/i.test(whole), whole.slice(0, 400));
  } },
  { name: "r2-del-nopending", route: D("d1"), ready: D_READY, run: async (h) => {
    await toConfirm(h); const whole = (await h.text(`${X}-sheet`)) ?? ""; await h.shot("r2-del-nopending");
    h.ck("6 (ตรงข้าม): ไม่มีคำขอค้าง ⇒ ไม่มีบรรทัดนั้น", !/จะถูกยกเลิก/.test(whole), whole.slice(0, 400));
  } },
  // ───────── 7 เอารายการออกหมด ─────────
  { name: "r2-lines-empty", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await dropAll(h, 3); await h.tap("crm.deal.items.save", 900);
    h.ck("7: เอาออกหมดแล้วบันทึก ⇒ หน้ายืนยัน · 0 คำขอเขียน", (await h.has("crm.deal.items.empty.confirm")) && h.st.bodies.length === 0, h.sent());
    await h.shot("r2-lines-empty-confirm");
    await h.tap("crm.deal.items.empty.back", 800);
    h.ck("7: กด กลับ = 0 คำขอเขียน", h.st.bodies.length === 0 && !(await h.has("crm.deal.items.empty.confirm")), h.sent());
    await h.tap("crm.deal.items.save", 800); await h.tap("crm.deal.items.empty.confirm", 2000);
    const p = puts(h); h.ck("7: ยืนยันบันทึก = คำขอเดียว { lines: [], discountBp: 0 }", p.length === 1 && eq(p[0].body, { lines: [], discountBp: 0 }) && h.st.bodies.length === 1, p);
    await h.shot("r2-lines-empty-done");
  } },
];
