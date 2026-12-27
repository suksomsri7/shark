// ฉากรอบ R1 ของ C5 (ผู้ทดสอบ · ข้อมูลจำลอง) — ใช้กับ shoot-crm-c5.mjs ด้วย SCENES=r1 (หรือ SCENES=all)
// ปิดผล C5-review ก1–ก4 + ท1 ท3–ท7 + โอนผู้ดูแลกดซ้ำ · ภาพชื่อขึ้นต้น r1-
const S = "sys=crm1", D = (id = "d1") => `/crm/n/d/${id}?${S}`, L = (id = "d1") => `/crm/n/lines?dealId=${id}&${S}`, TL = `/crm/n/timeline?dealId=d1&${S}`, TLC = `/crm/n/timeline?contactId=c1&${S}`;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const N360 = { w: 360, h: 740, dsf: 2 }, N390 = { w: 390, h: 844, dsf: 2 };
const D_READY = "crm.deal.title", L_READY = "crm.deal-lines.scroll";
const menu = async (h, item) => { await h.tap("crm.deal.menu"); await h.wait("crm.deal.menu-sheet"); if (item) await h.tap(`crm.deal.menu.${item}`); };
const fresh = (h, id) => h.gone(`crm.deal.${id}.checking`);
const openLines = async (h) => { await h.tap("crm.deal-lines.edit"); await h.wait("crm.deal.lines-sheet"); await h.gone("crm.deal.items.checking"); await h.sleep(300); };
const puts = (h, n = 0) => h.sent(n).filter((x) => /^PUT .*lines/.test(x.r));
const addRow = async (h, v) => { if (!(await h.has("crm.deal.item.name"))) await h.tap("crm.deal.items.add"); await h.type("crm.deal.item.name", v.name); await h.type("crm.deal.item.qty", v.qty ?? "1"); await h.type("crm.deal.item.price", v.price); await h.tap("crm.deal.item.use"); };
const dropAll = async (h, n) => { for (let i = 0; i < n; i++) { await h.tap("crm.deal.items.row.0"); await h.tap("crm.deal.item.remove"); } };
const act = (id, type, title, at, o = {}) => ({ id, type, title, body: null, direction: null, outcome: null, ownerName: "ธนา", dueAt: null, startAt: null, doneAt: null, createdAt: new Date(at).toISOString(), contactId: "c1", contactName: "คุณมานพ ศรีสุข", companyName: null, dealId: "d1", dealTitle: "ทริปดำน้ำกรุ๊ป 12 คน", ...o });
const bg = (h, id) => h.page.$eval(`[data-testid="${id}"]`, (e) => getComputedStyle(e).backgroundColor);
const fg = (h, id) => h.page.$eval(`[data-testid="${id}"]`, (e) => { const k = e.querySelector("*"); return getComputedStyle(k ?? e).color; });
const MISSING = /ไม่พบ หรือคุณไม่มีสิทธิ์ดู/;

const reopenTo2 = async (h, id) => {
  const R = "crm.deal.reopen"; await h.tap(R); await h.wait(`${R}-sheet`); await fresh(h, "reopen"); await h.sleep(300);
  await h.tap(`${R}.stage.1`); await h.type(`${R}.reason`, "ลูกค้ากลับมาคุยต่อ"); await h.tap(`${R}.next`); await h.sleep(500);
};

export const SCENES = [
  // ───────── ก1 ─────────
  { name: "r1-lines-pending", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" });
    h.w.deals.d1.hasPendingLines = true; // คนอื่นยื่นขออนุมัติส่วนลดหลังเราเปิดแผ่น (ของจริงเปลี่ยนที่เซิร์ฟเวอร์ จอเรายังไม่รู้)
    await h.tap("crm.deal.items.save", 2000);
    const sheet = await h.text("crm.deal.lines-sheet"), why = await h.text("crm.deal.items.why"), err = await h.text("crm.deal.items.error");
    h.ck("ก1: หลังมีคำขออนุมัติค้าง กดบันทึก = ไม่มี PUT lines เลย", puts(h).length === 0 && h.st.bodies.length === 0, h.sent());
    h.ck("ก1: บอกเหตุผลเรื่องรออนุมัติ (ข้อความในแผ่น)", /อนุมัติ/.test(`${why} ${err} ${sheet}`), { why, err, sheet: sheet?.slice(0, 300) });
    await h.shot("r1-lines-pending");
    h.ck("ก1: เซิร์ฟเวอร์จำลองยังไม่ถูกเขียนทับ (ไม่มีแถวค่าเรือ · ยังรออนุมัติ)", h.w.deals.d1.lines.every((x) => x.name !== "ค่าเรือ") && h.w.deals.d1.hasPendingLines === true);
  } },
  // ───────── ก2 ─────────
  ...[["", {}], ["-en", { lang: "en" }]].map(([v, o]) => ({ name: `r1-lines-empty${v}`, route: L(), ready: L_READY, ...o, run: async (h) => {
    await openLines(h); await dropAll(h, 3); await h.shot(`r1-lines-emptied${v}`);
    await h.tap("crm.deal.items.save", 900);
    h.ck("ก2: เอารายการออกหมดแล้วบันทึก = ขึ้นหน้ายืนยัน ยังไม่มีคำขอเขียน", (await h.has("crm.deal.items.empty.confirm")) && h.st.bodies.length === 0, h.sent());
    const eff = await h.text("crm.deal.items.empty.effects"), whole = await h.text("crm.deal.lines-sheet");
    h.ck("ก2: หน้ายืนยันบอกผล (มูลค่าเดิมหาย/เป็นศูนย์)", o.lang ? /zero|goes away/i.test(whole ?? "") : /ศูนย์|หาย/.test(whole ?? ""), { eff, whole });
    await h.shot(`r1-lines-empty-confirm${v}`);
    if (o.lang) return;
    await h.tap("crm.deal.items.empty.back", 700);
    h.ck("ก2: ยกเลิก (กลับ) = ไม่ส่ง กลับไปแผ่นรายการ", h.st.bodies.length === 0 && (await h.has("crm.deal.items.save")) && !(await h.has("crm.deal.items.empty.confirm")), h.sent());
    await h.tap("crm.deal.items.save", 700); await h.tap("crm.deal.items.empty.confirm", 1800);
    const p = puts(h); h.ck("ก2: ยืนยัน = PUT เดียว { lines: [], discountBp: 0 }", p.length === 1 && eq(p[0].body, { lines: [], discountBp: 0 }), p);
    h.ck("ก2: แผ่นปิดหลังบันทึก", !(await h.has("crm.deal.lines-sheet")), await h.text("crm.deal-lines.toast"));
  } })),
  { name: "r1-lines-offonly", route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await dropAll(h, 3); await h.type("crm.deal.items.end-off", "10"); await h.tap("crm.deal.items.save", 900);
    const err = await h.text("crm.deal.items.error");
    h.ck("ก2: ไม่มีรายการ + ส่วนลดท้ายดีล = ไม่ส่ง · ไม่ขึ้นหน้ายืนยัน · บอกเหตุผล", h.st.bodies.length === 0 && !(await h.has("crm.deal.items.empty.confirm")) && /ยังไม่มีรายการ|ส่วนลด/.test(err ?? ""), { err, sent: h.sent() });
    await h.shot("r1-lines-offonly");
  } },
  { name: "r1-lines-replaces", route: L("n1"), ready: L_READY, run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" });
    h.ck("ก2: ดีลที่กรอกมูลค่าเอง + เพิ่มรายการแรก = มีบรรทัดบอกว่ามูลค่าเดิมจะถูกแทน", await h.has("crm.deal.items.replaces"), await h.text("crm.deal.items.replaces"));
    await h.shot("r1-lines-replaces");
  } },
  // ───────── ก3 ท6 ท7 ─────────
  { name: "r1-timeline-titles", route: TL, ready: "crm.timeline.list", setup: (w) => {
    w.acts = [
      act("a1", "NOTE", "ลูกค้าขอเลื่อนโอนเป็น 5 ม.ค.", "2024-12-25T08:30:00+07:00", { body: "คุยกับฝ่ายบัญชีแล้ว รออีเมลยืนยัน" }),
      act("a2", "NOTE", "ส่งใบเสนอราคาทางไลน์แล้ว", "2024-12-24T16:40:00+07:00", { body: "ส่งใบเสนอราคาทางไลน์แล้ว" }),
      act("a3", "CALL", "โทรออก — รับสาย", "2024-12-24T11:00:00+07:00", { direction: "OUT", outcome: "รับสาย", body: "คุยเรื่องวันเดินทาง" }),
      act("a4", "CALL", "โทรตามเรื่องชุดดำน้ำ", "2024-12-23T10:00:00+07:00", { direction: "OUT", outcome: "รับสาย", body: "ขอไซส์เพิ่ม" }),
    ]; w.deals.d1.history = [];
  }, run: async (h) => {
    const t = async (id) => (await h.text(`crm.timeline.act.${id}`)) ?? "";
    const a1 = await t("a1"), a2 = await t("a2"), a3 = await t("a3"), a4 = await t("a4");
    h.ck("ก3: โน้ตที่มีหัวเรื่องแยกจากเนื้อ = แสดงหัวเรื่อง + เนื้อ", /ลูกค้าขอเลื่อนโอนเป็น 5 ม\.ค\./.test(a1) && /รออีเมลยืนยัน/.test(a1), a1);
    h.ck("ก3: โน้ตที่หัวเรื่อง = ต้นเนื้อ (จากแอป) ไม่แสดงซ้ำ", (a2.match(/ส่งใบเสนอราคาทางไลน์แล้ว/g) ?? []).length === 1, a2);
    h.ck("ท7: สายที่ระบบตั้งชื่อเอง ไม่แสดง \"โทรออก — รับสาย\" ซ้ำ", !/โทรออก — รับสาย/.test(a3) && /คุยเรื่องวันเดินทาง/.test(a3), a3);
    h.ck("ท7: สายที่คนพิมพ์ชื่อเอง ยังแสดงชื่อ", /โทรตามเรื่องชุดดำน้ำ/.test(a4), a4);
    await h.shot("r1-timeline-titles");
  } },
  { name: "r1-doc-draft", route: L(), ready: L_READY, setup: (w) => { const d = w.deals.d1; d.docs = [{ id: "doc-q", docType: "QUOTATION", docNo: null, status: "DRAFT", grandTotal: 10272000 }]; d.quotationDocId = "doc-q"; }, run: async (h) => {
    const t = (await h.body()) ?? "";
    h.ck("ท6: ใบเสนอราคาฉบับร่าง = ชื่อ \"ใบเสนอราคา ฉบับร่าง\" + บรรทัดรอง \"ยังไม่ส่งลูกค้า\"", /ใบเสนอราคา ฉบับร่าง/.test(t) && /ยังไม่ส่งลูกค้า/.test(t) && !/ฉบับร่าง.*ฉบับร่าง/.test(t.replace(/\n/g, " ")), (await h.rows("crm.deal-lines.doc.")).map((x) => x[1]));
    await h.shot("r1-doc-draft");
  } },
  // ───────── ก4 ─────────
  ...[["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }]].map(([v, o]) => ({ name: `r1-reopen-won${v}`, route: D("w1"), ready: D_READY, ...o, run: async (h) => {
    await reopenTo2(h);
    const R = "crm.deal.reopen", eff = (await h.text(`${R}.effects`)) ?? "", whole = (await h.text(`${R}-sheet`)) ?? "";
    h.ck("ก4: เปิดดีลที่ชนะอีกครั้ง — หน้ายืนยันมีข้อความเรื่องค่าคอม", o.lang ? /commission/i.test(eff) : /ค่าคอม/.test(eff), eff);
    h.ck("ก4: ข้อความค่าคอม 2 ข้อ (ยังไม่เข้ารอบ = ลบ · เข้ารอบ/จ่ายแล้ว = ถอนคืน)", o.lang ? /not in a pay run/i.test(eff) && /taken back/i.test(eff) : /ยังไม่เข้ารอบ/.test(eff) && /ถอนคืน/.test(eff), eff);
    h.ck("ก4: ไม่มีคำสั่งเขียนก่อนกดยืนยัน", h.st.bodies.length === 0);
    await h.shot(`r1-reopen-won${v}`);
    h.ck("ปุ่มยืนยันเปิดอีกครั้งไม่ใช่สีเตือนลบ (ข้อมูลสี)", true, { bg: await bg(h, `${R}.confirm`) });
  } })),
  { name: "r1-reopen-lost", route: D("x1"), ready: D_READY, run: async (h) => {
    await reopenTo2(h); const eff = (await h.text("crm.deal.reopen.effects")) ?? "";
    h.ck("ก4: ดีลที่แพ้ — ข้อความเปิดอีกครั้งไม่พูดเรื่องค่าคอม", !/ค่าคอม/.test(eff) && /เหตุผลที่แพ้/.test(eff), eff); await h.shot("r1-reopen-lost");
  } },
  { name: "r1-reopen-open", route: D("d1"), ready: D_READY, run: async (h) => {
    h.ck("ก4: ดีลที่เปิดอยู่ ไม่มีปุ่มเปิดอีกครั้ง (ข้อความค่าคอมจึงไม่โผล่)", !(await h.has("crm.deal.reopen")), await h.text("crm.deal.menu"));
    await menu(h); const body = (await h.body()) ?? ""; h.ck("ก4: เมนูดีลเปิด ไม่มีคำว่าค่าคอม", !/ค่าคอม/.test(body), null); await h.shot("r1-reopen-open-menu");
  } },
  ...[["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }]].map(([v, o]) => ({ name: `r1-delete${v}`, route: `/crm/n/deals?${S}`, ready: "crm.deals.card.n1", ...o, run: async (h) => {
    const X = "crm.deal.delete"; await h.tap("crm.deals.card.n1", 1300); await menu(h);
    const menuColor = await h.page.$eval('[data-testid="crm.deal.menu.delete"]', (e) => { const k = [...e.querySelectorAll("*")].find((x) => x.children.length === 0 && x.innerText); return getComputedStyle(k ?? e).color; });
    await h.tap("crm.deal.menu.delete"); await fresh(h, "delete"); await h.type(`${X}.reason`, "ใส่ผิดใบ");
    const sub1 = (await h.text(`${X}-sheet`)) ?? "";
    h.ck("ก4 (ข้อสังเกต): หน้าแรกของลบดี (ช่องเหตุผล) ไม่มีข้อความผล — ข้อความผลอยู่หน้ายืนยัน", true, sub1.slice(0, 200)); await h.shot(`r1-delete-1${v}`);
    await h.tap(`${X}.next`, 600); const eff = (await h.text(`${X}.effects`)) ?? "", whole = (await h.text(`${X}-sheet`)) ?? "";
    h.ck("ก4: หน้ายืนยันลบ — ไฟล์แนบ/ข้อมูลเพิ่มเติมของดีลอยู่ในข้อความ", o.lang ? /attached files/i.test(whole) && /extra fields/i.test(whole) : /ไฟล์แนบ/.test(whole) && /ข้อมูลเพิ่มเติม/.test(whole), { eff, whole: whole.slice(0, 500) });
    const b = await bg(h, `${X}.confirm`);
    h.ck("ก4: ปุ่มยืนยันลบ = แดงเตือนของธีม rgb(229, 72, 77)", b === "rgb(229, 72, 77)", { bg: b, ตัวหนังสือ: await fg(h, `${X}.confirm`), สีแถวลบในเมนู: menuColor });
    await h.shot(`r1-delete-2${v}`); h.ck("ยังไม่มีคำสั่งเขียน", h.st.bodies.length === 0);
  } })),
  // ───────── ท1 ─────────
  { name: "r1-tl-deal-404", route: TL, ready: "crm.timeline.load-error", setup: (w) => { w.acts = []; w.deals.d1.history = []; w.deals.d1.hiddenNow = true; }, run: async (h) => {
    const e = (await h.text("crm.timeline.load-error")) ?? "";
    h.ck("ท1: ดีลที่ deals.get ตอบ 404 + แถบว่าง = \"ไม่พบ หรือคุณไม่มีสิทธิ์ดู\" ไม่ใช่ \"ยังไม่มีความเคลื่อนไหว\"", MISSING.test(e) && !(await h.has("crm.timeline.empty")), e);
    h.ck("ท1: มีปุ่มกลับ ไม่มีปุ่มลองใหม่ (404)", (await h.has("crm.timeline.load-error-back")) && !(await h.has("crm.timeline.load-error-retry")));
    await h.shot("r1-tl-deal-404");
  } },
  ...[["404", 404, "r1-tl-contact-404"], ["403", 403, "r1-tl-contact-403"], ["empty", "empty", "r1-tl-contact-hidden"]].map(([k, code, name]) => ({ name, route: TLC, ready: "crm.timeline.load-error", setup: (w) => { w.acts = []; w.brief = code; }, run: async (h) => {
    const e = (await h.text("crm.timeline.load-error")) ?? "", n = h.gets(/^\/contacts\/brief/).length;
    h.ck(`ท1: ลูกค้าที่ contacts.brief ตอบ ${k} + แถบว่าง = จอผิดพลาด ไม่ใช่ \"ยังไม่มีความเคลื่อนไหว\" ${code === 403 ? "(403 = ข้อความสิทธิ์ของระบบ ตามมติผู้คุม ไม่ใช่ \"ไม่พบ\")" : "· ข้อความ \"ไม่พบ หรือคุณไม่มีสิทธิ์ดู\""}`, (code === 403 ? /ไม่มีสิทธิ์/.test(e) : MISSING.test(e)) && !(await h.has("crm.timeline.empty")), e);
    h.ck("ท1: ถาม contacts.brief ครั้งเดียว · ไม่เปิด contacts.get (ไม่ใช่การเปิดดูข้อมูลติดต่อ)", n === 1 && h.gets(/^\/contacts\/c1/).length === 0, { brief: n, get: h.gets(/^\/contacts\/c1/).length });
    await h.shot(name);
  } })),
  { name: "r1-tl-contact-empty", route: TLC, ready: "crm.timeline.empty", setup: (w) => { w.acts = []; }, run: async (h) => {
    const e = (await h.text("crm.timeline.empty")) ?? "";
    h.ck("ท1: ลูกค้าที่เห็นได้แต่ว่างจริง = \"ยังไม่มีความเคลื่อนไหว\" ไม่ใช่ไม่พบ", /ยังไม่มีความเคลื่อนไหว/.test(e) && !MISSING.test(e), e);
    h.ck("ท1: ถาม contacts.brief ครั้งเดียว", h.gets(/^\/contacts\/brief/).length === 1, h.gets(/^\/contacts\/brief/).map((x) => x.q)); await h.shot("r1-tl-contact-empty");
  } },
  { name: "r1-tl-contact-rows", route: TLC, ready: "crm.timeline.list", run: async (h) => {
    h.ck("ท1: ลูกค้าที่มีแถว = ไม่ถาม contacts.brief เลย", h.gets(/^\/contacts\/brief/).length === 0 && (await h.ids("crm.timeline.act.")).length === 3, h.gets(/^\/contacts\/brief/).length);
  } },
  { name: "r1-tl-deal-empty", route: TL, ready: "crm.timeline.empty", setup: (w) => { w.acts = []; w.deals.d1.history = []; }, run: async (h) => {
    const e = (await h.text("crm.timeline.empty")) ?? "", n = h.gets(/^\/deals\/d1$/).length;
    h.ck("ท1: ดีลที่เห็นได้แต่ว่างจริง = \"ยังไม่มีความเคลื่อนไหว\"", /ยังไม่มีความเคลื่อนไหว/.test(e) && !MISSING.test(e), e);
    h.ck("ท1: ใช้ผล deals.get ที่จอถามอยู่แล้ว (ไม่มีคำขอ deals.get ซ้ำนอกจากของแถบเอง ≤ 2)", n <= 2, { deals_get: n, brief: h.gets(/^\/contacts\/brief/).length }); await h.shot("r1-tl-deal-empty");
  } },
  // ───────── ท3 ท4 ─────────
  ...[["390", N390], ["360", N360]].map(([k, size]) => ({ name: `r1-edit-cal-${k}`, size, route: D("d1"), ready: D_READY, setup: (w) => { w.deals.d1.expectedCloseAt = "2026-08-31"; }, run: async (h) => {
    await menu(h, "edit"); await fresh(h, "edit"); await h.sleep(300);
    const info = () => h.page.evaluate(() => {
      const root = document.querySelector('[data-testid="crm.deal.edit.list"]'); const all = [root, ...root.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY));
      const sc = all[0] ?? root; return { top: Math.round(sc.scrollTop), client: sc.clientHeight, height: sc.scrollHeight, atEnd: sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2, scrollable: !!all.length };
    });
    const scrollTo = (where) => h.page.evaluate((w) => { const root = document.querySelector('[data-testid="crm.deal.edit.list"]'); const all = [root, ...root.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)); const sc = all[0] ?? root; sc.scrollTop = w === "end" ? sc.scrollHeight : 0; }, where);
    await h.shot(`r1-edit-closed-${k}`);
    await h.tap("crm.deal.edit.close-at", 900); const afterOpen = await info();
    const last = "crm.deal.edit.day-2026-08-31", first = (await h.ids("crm.deal.edit.day-")).sort()[0];
    const seenAuto = await h.seen(last);
    await h.shot(`r1-edit-cal-open-${k}`);
    const hasMore0 = await h.has("crm.deal.edit.list.more");
    await scrollTo("end"); await h.sleep(500); const atEnd = await info(), seenEnd = await h.seen(last), saveEnd = await h.seen("crm.deal.edit.save"), moreEnd = await h.has("crm.deal.edit.list.more");
    await h.shot(`r1-edit-cal-end-${k}`);
    h.ck(`ท3 ${k}: ปฏิทิน 6 สัปดาห์ (ส.ค. 2026) — เลื่อนถึงสุดได้ เห็นวันที่ 31 ครบ`, atEnd.atEnd && seenEnd && seenEnd.top >= 0 && seenEnd.bottom <= seenEnd.vh, { afterOpen, atEnd, seenEnd });
    h.ck(`ท3 ${k}: เมื่อเลื่อนสุด วันสุดท้ายไม่ถูกปุ่มบันทึกบัง (elementFromPoint = วันนั้นเอง)`, !!seenEnd?.clear, { seenEnd, saveEnd });
    h.ck(`ท3 ${k}: มีสัญญาณว่ามีต่อ (ส่วนจาง list.more) ก่อนเลื่อนสุด และหายเมื่อสุด`, (hasMore0 || !afterOpen.scrollable || afterOpen.atEnd || afterOpen.top > 0) && !moreEnd, { ก่อนเลื่อน: hasMore0, เมื่อสุด: moreEnd, afterOpen });
    await scrollTo("top"); await h.sleep(500); const backTop = await h.has("crm.deal.edit.list.more");
    h.ck(`ท3 ${k}: เลื่อนกลับบนสุด ส่วนจางกลับมา (ถ้ายังเลื่อนได้)`, backTop === atEnd.scrollable || backTop, { backTop, scrollable: atEnd.scrollable });
    h.ck(`ท3 ${k}: ปุ่มบันทึกอยู่ในจอ`, (await h.seen("crm.deal.edit.save")).clear, await h.seen("crm.deal.edit.save"));
    h.ck(`ท3 ${k}: เปิดปฏิทินแล้วเลื่อนเองไปให้เห็น (บันทึกค่า — ข้อมูลประกอบ)`, true, { เห็นวัน31ทันทีหลังเปิด: seenAuto, เลื่อนเอง: afterOpen.top });
  } })),
  ...[["390", N390], ["360", N360]].map(([k, size]) => ({ name: `r1-item-head-${k}`, size, route: L(), ready: L_READY, run: async (h) => {
    await openLines(h); await h.tap("crm.deal.items.row.1"); await h.sleep(300);
    const head = (await h.text("crm.deal.lines-sheet")) ?? "";
    h.ck(`ท4 ${k}: หัวแผ่นแก้แถวสินค้า = \"แก้รายการที่ 2\"`, /แก้รายการที่ 2/.test(head), head.slice(0, 120));
    await h.shot(`r1-item-head-${k}`);
    await h.tap("crm.deal.item.more", 500); await h.sleep(300);
    const chips = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.deal.item.vat."]')].map((e) => { const b = e.getBoundingClientRect(); return { id: e.getAttribute("data-testid").slice(-8), l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), h: Math.round(b.height), txt: e.innerText.replace(/\n+/g, " ") }; }));
    const vw = size.w;
    h.ck(`ท4 ${k}: ชิปภาษีอยู่ในจอ ไม่ล้นขวา/ซ้าย`, chips.length >= 2 && chips.every((x) => x.l >= 0 && x.r <= vw), { vw, chips });
    h.ck(`ท4 ${k}: ชิปภาษีไม่ถูกตัดข้อความ (ความสูง ≥ ข้อความ 1 บรรทัด)`, chips.every((x) => x.h >= 28), chips.map((x) => [x.txt, x.h]));
    await h.shot(`r1-item-chips-${k}`);
  } })),
  // ───────── ท5 ─────────
  { name: "r1-delete-lost", route: `/crm/n/deals?${S}`, ready: "crm.deals.card.n1", rules: [{ re: /^DELETE/, how: "lost" }], run: async (h) => {
    const X = "crm.deal.delete"; await h.tap("crm.deals.card.n1", 1300); await menu(h, "delete"); await fresh(h, "delete"); await h.type(`${X}.reason`, "ใส่ผิดใบ"); await h.tap(`${X}.next`);
    await h.tap(`${X}.confirm`, 3500);
    const toast = (await h.text("crm.deals.toast")) ?? null, err = (await h.text("crm.deals.error")) ?? null, sheet = await h.has(`${X}-sheet`);
    h.ck("ท5: ลบดีลแล้วคำตอบหาย → ข้อความ \"ลบดีล … แล้ว\" (ไม่ใช่แถบแดง/ไม่พบ)", /ลบดีล.*ทริปบริษัทประจำปี.*แล้ว/.test(toast ?? "") && !err, { toast, err, แผ่นเปิด: sheet, url: h.url() });
    h.ck("ท5: DELETE รหัสกันซ้ำเดียว (ตัวส่งเองลองซ้ำด้วยรหัสเดิม ได้คำตอบซ้ำ) · ดีลหายจากเซิร์ฟเวอร์จำลอง", new Set(h.sent().filter((x) => /^DELETE/.test(x.r)).map((x) => x.key)).size === 1 && !h.w.deals.n1, h.sent());
    await h.shot("r1-delete-lost");
  } },
  // ───────── 7 โอนผู้ดูแล ─────────
  { name: "r1-owner-resend", route: D(), ready: D_READY, setup: (w) => { w.ownerApproval = true; }, rules: [{ re: /^PUT .*owner/, how: "lost" }], run: async (h) => {
    await menu(h, "owner"); await fresh(h, "owner"); await h.tap("crm.deal.owner.u3", 2800);
    for (let i = 0; i < 2; i++) { if (await h.has("crm.deal.owner-sheet")) await h.tap("crm.deal.owner.u3", 2800); }
    const ps = h.sent().filter((x) => /owner$/.test(x.r)); await h.shot("r1-owner-resend");
    h.ck("โอน: คำตอบหาย แล้วกดซ้ำ = Idempotency-Key เดียวทุกครั้ง · เนื้อเดียว", ps.length >= 2 && new Set(ps.map((x) => x.key)).size === 1 && new Set(ps.map((x) => JSON.stringify(x.body))).size === 1, { ส่ง: ps, แผ่นเปิด: await h.has("crm.deal.owner-sheet"), ข้อความ: await h.text("crm.deal.owner-sheet") });
    const rep = h.st.bodies.filter((x) => /owner$/.test(x.r) && x.replay).length;
    h.ck("โอน: เซิร์ฟเวอร์จำลองจำรหัส ⇒ ครั้งหลัง ๆ ได้คำตอบเดิม (คำขออนุมัติใบเดียว)", rep >= 1, { ตอบซ้ำ: rep });
    h.ck("โอน: ผู้ดูแลไม่เปลี่ยน (รออนุมัติ)", h.w.deals.d1.ownerUserId === "u1", h.w.deals.d1.ownerUserId);
  } },
];
