// ฉากของ C6 เก็บงานฝั่งจอ (ผู้ทดสอบ · ข้อมูลจำลองล้วน) — SCENES=c6 ผ่าน shoot-crm-c5.mjs · ภาพ c6-shots/c6-*
//   a ปุ่มโทร · b แถบขออนุมัติบนดีล (ผู้ขอเอง/คนอื่น/เจ้าของร้าน) · c โน้ตซ้ำ · d เมนู ⋯ ห้าแถวหน้าเว็บ
import { S, D, C, CO, TD, N, TAB, LOOK, DR, NEW, ap, iso, sel } from "./b-flows.mjs";

const EN = LOOK[2][1], DARK = LOOK[1][1];
const DL = `/crm/n/deals?${S}`, CUS = `/crm/n/customers?${S}`;
const YDAY = iso("2024-12-24T10:00:00+07:00"), TODAY = iso("2024-12-25T08:00:00+07:00");
const vague = { status: 422, code: "action_failed", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง", en: "failed" };
const e500 = { status: 500, code: "internal", th: "ขัดข้อง", en: "error" };
const THEME = [["", {}], ["-dark", DARK]];
const BAD = /pipeline|shark/i;

// ═════════ a ปุ่มโทร ═════════
const TEL = [["today", TD, "crm.today.task.o2", "crm.today.call.o2", "o2"], ["deal", D(), "crm.deal.contact", "crm.deal.call", "deal"], ["company", CO(), "crm.company.person.c1", "crm.company.call.c1", "c1"]];
const TELV = [["ok", "0899990000", true], ["null", null, false], ["mask", "xxxxxxx678", false]];
const tel = TEL.flatMap(([k, route, row, id, key]) => TELV.flatMap(([v, phone, want]) => THEME.map(([t, o]) => ({ name: `c6-tel-${k}-${v}${t}`, ...o, route, ready: row, setup: NEW((w, b) => { b.phones[key] = phone; }), run: async (h) => {
  await h.sleep(900); await h.shot();
  const has = await h.has(id), asked = h.gets(/^\/contacts\/c1$/).length;
  h.ck(`a ${k} เบอร์=${v}: แถวอยู่ · ปุ่มโทร ${want ? "มี" : "ไม่มี"}`, (await h.has(row)) && has === want, { has });
  h.ck(`a ${k} เบอร์=${v}: ไม่ขอเบอร์ (contacts.get) ตอนเปิดจอ`, asked === 0, asked);
} }))));
// จอลูกค้า: ผู้ติดต่อที่เห็นเบอร์ / ไม่มีเบอร์ / ถูกปิด
const telContact = [["c1", "ok", true, {}], ["c4", "null", false, {}], ["c1", "mask", false, { mask: true }]].flatMap(([id, v, want, x]) => THEME.map(([t, o]) => ({ name: `c6-tel-contact-${v}${t}`, ...o, route: C(id), ready: "crm.contact.name", setup: NEW((w, b) => { if (x.mask) b.people.find((p) => p.id === id).phone = "xxxxxxx678"; }), run: async (h) => {
  await h.sleep(900); await h.shot();
  h.ck(`a จอลูกค้า ${id} เบอร์=${v}: ปุ่มโทร ${want ? "มี" : "ไม่มี"}`, (await h.has("crm.contact.call")) === want, await h.ids("crm.contact."));
} })));

// ═════════ b แถบขออนุมัติ ═════════
// รายการเรียงใหม่สุดก่อน: ไม่ผ่านวันนี้ (ขอซ้ำ) · อนุมัติเมื่อวาน — คู่เดียวกันถึงปุ่ก (u3)
const pair = (by, byName) => [ap("a2", "REASSIGN", "REJECTED", { byUserId: by, byName, requestedAt: TODAY }), ap("a1", "REASSIGN", "APPROVED", { byUserId: by, byName, requestedAt: YDAY })];
const apState = async (h) => { const all = await h.ids("crm.deal.approval."); return { rows: all.filter((x) => !x.endsWith(".go")).map((x) => x.replace("crm.deal.approval.", "")), go: all.filter((x) => x.endsWith(".go")), text: (await h.text("crm.deal.approvals")) ?? "" }; };
const PAST = /ขอซ้ำทีหลัง|Asked again later/;
const SIZES = [["", {}], ["-tab", { size: TAB }]];
const WHO = [
  // ชื่อ · บทบาทผู้เปิดดู · ผู้ขอ · คาดว่าเห็นกี่แถว · มีปุ่มโอน · มีบรรทัดรอง "ขอซ้ำทีหลัง"
  ["requester", "STAFF", ["u1", "ธนา"], 1, false, false],      // ผู้ขอเอง (ธนา = ผู้ใช้ที่เปิด): ใบที่ถูกทับ (overruled) หายไป เหลือ "ไม่ผ่าน" บรรทัดเดียว
  ["other", "STAFF", ["u7", "วี"], 2, true, true],            // เพื่อนร่วมทีม: เห็นทั้งสองบรรทัด + ปุ่ม
  ["owner-asked", "OWNER", ["u1", "ธนา"], 2, true, true],     // เจ้าของร้านที่เป็นผู้ขอเอง: ไม่มีเพดาน เห็นแบบคนอื่น
  ["manager-other", "MANAGER", ["u7", "วี"], 2, true, true],  // ผู้จัดการดูใบของคนอื่น
];
const apScenes = WHO.flatMap(([k, role, [by, name], rows, go, past]) => SIZES.flatMap(([sz, so]) => THEME.concat(sz ? [] : [["-en", EN], ["-en-dark", { ...EN, ...DARK }]]).map(([t, o]) => ({ name: `c6-ap-${k}${sz}${t}`, ...so, ...o, role, route: D(), ready: DR, setup: NEW((w) => { w.deals.d1.approvals = pair(by, name); }), run: async (h) => {
  await h.sleep(600); const s = await apState(h); await h.shot();
  h.ck(`b ${k}: ${rows} แถวอนุมัติ`, s.rows.length === rows, s.rows);
  h.ck(`b ${k}: ปุ่มโอน ${go ? "มี (หนึ่งปุ่ม)" : "ไม่มี"}`, go ? s.go.length === 1 : s.go.length === 0, s.go);
  h.ck(`b ${k}: บรรทัด "ขอซ้ำทีหลัง · ใบที่อนุมัติไว้ก่อนยังใช้ได้" ${past ? "มี" : "ไม่มี"}`, PAST.test(s.text) === past, s.text);
  const isEn = !!o.lang;
  h.ck(`b ${k}: มีคำว่าไม่ผ่าน/declined${rows === 2 ? " และ อนุมัติ/approved" : " (ไม่มีคำอนุมัติแล้ว)"}`, isEn ? /declined/i.test(s.text) && (rows === 2 ? /approved/i.test(s.text) : !/approved/i.test(s.text)) : /ไม่ผ่าน/.test(s.text) && (rows === 2 ? /อนุมัติให้โอน/.test(s.text) : !/อนุมัติให้โอน|อนุมัติแล้ว/.test(s.text)), s.text);
  h.ck(`b ${k}: ไม่มีคำ pipeline/Shark`, !BAD.test(s.text), s.text);
  if (rows === 2) { const order = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.deal.approval."]')].filter((e) => !e.getAttribute("data-testid").endsWith(".go")).map((e) => e.getAttribute("data-testid").replace("crm.deal.approval.", ""))); h.ck(`b ${k}: ใบอนุมัติอยู่บน ใบไม่ผ่านย้ายลงใต้`, order[0] === "a1" && order[1] === "a2", order); }
} }))));
// อนุมัติเดี่ยว · ไม่ผ่านเดี่ยว (ผู้ขอเอง ขอเมื่อวาน) = บรรทัดเดียว
const apSingle = [["approved", "APPROVED"], ["rejected", "REJECTED"]].flatMap(([k, st]) => THEME.map(([t, o]) => ({ name: `c6-ap-single-${k}${t}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w) => { w.deals.d1.approvals = [ap("a1", "REASSIGN", st, { byUserId: "u7", byName: "วี", requestedAt: YDAY })]; }), run: async (h) => {
  const s = await apState(h); await h.shot(); h.ck(`b เดี่ยว ${k}: หนึ่งแถว ไม่มีบรรทัด "ขอซ้ำทีหลัง"`, s.rows.length === 1 && !PAST.test(s.text), s);
} })));

// ═════════ c โน้ต ═════════
const NOTE = "โทรไม่ติด ฝากข้อความไว้";
const noteW = (w) => { w.c6notes = true; };
const POSTS = (h) => h.st.bodies.filter((x) => x.m === "POST" && x.r === "/activities");
const mineAsks = (h) => h.gets(/^\/activities\?.*scope=mine.*type=NOTE|^\/activities\?.*type=NOTE.*scope=mine/).length;
const stored = (h) => h.w.acts.filter((a) => a.type === "NOTE" && a.body === NOTE).length;
const hid = (w) => { w.acts.unshift({ id: "saved1", type: "NOTE", title: NOTE, body: NOTE, direction: null, outcome: null, ownerName: "ธนา", dueAt: null, startAt: null, doneAt: null, createdAt: iso("2024-12-25T09:00:00+07:00"), contactId: "c1", dealId: "d1" }); };
const send = async (h, ms = 1300) => { await h.tap("crm.deal.note-send", ms); };
const noteScenes = [
  ...THEME.map(([t, o]) => ({ name: `c6-note-same-text${t}`, ...o, route: D(), ready: DR, setup: NEW(noteW), run: async (h) => {
    await h.type("crm.deal.note", NOTE); await send(h); await h.type("crm.deal.note", NOTE); await h.shot(`c6-note-same-text${t}-typed`); await send(h); await h.shot();
    const p = POSTS(h);
    h.ck("c ข้อความเดิมพิมพ์ใหม่แล้วส่ง = ส่งใบใหม่ (2 คำขอ รหัสต่างกัน ทั้งคู่สำเร็จ)", p.length === 2 && p[0].key !== p[1].key && p.every((x) => x.out === 200) && p.every((x) => x.body.body === NOTE), h.sent());
    h.ck("c ไม่ถามเทียบโน้ต (ไม่เคยไม่รู้ผล) · เซิร์ฟเวอร์เก็บสองใบ", mineAsks(h) === 0 && stored(h) === 2, { asks: mineAsks(h), stored: stored(h) });
    h.ck("c ช่องโน้ตว่างหลังส่ง", (await h.val("crm.deal.note")) === "", await h.val("crm.deal.note"));
  } })),
  // ไม่รู้ผล (422 กลาง / 500) ทั้งที่เซิร์ฟเวอร์บันทึกแล้ว · กดส่งซ้ำโดยไม่แตะช่อง = ไม่เกิดใบซ้ำ
  ...[["422", vague], ["500", e500]].flatMap(([c, rule]) => THEME.map(([t, o]) => ({ name: `c6-note-unsure-saved-${c}${t}`, ...o, route: D(), ready: DR, setup: NEW(noteW), rules: [{ re: /^POST \/activities$/, how: "err", n: 1, ...rule }], run: async (h) => {
    await h.type("crm.deal.note", NOTE); hid(h.w); await send(h); await h.shot(`c6-note-unsure-saved-${c}${t}-back`);
    h.ck("c ส่งครั้งแรกไม่รู้ผล: ข้อความกลับเข้าช่อง", (await h.val("crm.deal.note")) === NOTE, await h.val("crm.deal.note"));
    await send(h, 1800); await h.shot();
    h.ck("c กดส่งซ้ำโดยไม่แตะช่อง: ไม่เกิดคำขอเขียนใบที่สอง (ส่งมาแล้วครั้งเดียว) · ถามโน้ตของตัวเองหนึ่งครั้ง", POSTS(h).length === 1 && mineAsks(h) === 1, { posts: POSTS(h).length, asks: mineAsks(h) });
    h.ck("c เซิร์ฟเวอร์มีโน้ตข้อความนี้ใบเดียว · ช่องว่าง", stored(h) === 1 && (await h.val("crm.deal.note")) === "", { stored: stored(h) });
  } }))),
  // ตัวควบคุม: ไม่รู้ผลแต่เซิร์ฟเวอร์ไม่ได้บันทึก = ส่งซ้ำจริง (พิสูจน์ว่าไม่ใช่แค่ไม่ยอมส่ง)
  { name: "c6-note-unsure-notsaved-422", route: D(), ready: DR, setup: NEW(noteW), rules: [{ re: /^POST \/activities$/, how: "err", n: 1, ...vague }], run: async (h) => {
    await h.type("crm.deal.note", NOTE); await send(h); await send(h, 1800); await h.shot();
    h.ck("c ควบคุม: ไม่ได้บันทึกจริง กดซ้ำ = ส่งสำเร็จ (2 คำขอ · ใบเดียวในเซิร์ฟเวอร์)", POSTS(h).length === 2 && POSTS(h)[1].out === 200 && stored(h) === 1 && mineAsks(h) === 1, { posts: POSTS(h).map((x) => x.out), stored: stored(h), asks: mineAsks(h) });
  } },
  // ไม่รู้ผลแล้วลบช่องพิมพ์ข้อความเดิมใหม่ = ใบใหม่ (ไม่ถือว่าบันทึกแล้ว)
  ...THEME.map(([t, o]) => ({ name: `c6-note-unsure-retype${t}`, ...o, route: D(), ready: DR, setup: NEW(noteW), rules: [{ re: /^POST \/activities$/, how: "err", n: 1, ...vague }], run: async (h) => {
    await h.type("crm.deal.note", NOTE); hid(h.w); await send(h); await h.type("crm.deal.note", NOTE); await send(h, 1800); await h.shot();
    const p = POSTS(h);
    h.ck("c ไม่รู้ผลแล้วพิมพ์ข้อความเดิมใหม่ = ส่งใบใหม่ (2 คำขอ รหัสต่างกัน · ไม่ถามเทียบ)", p.length === 2 && p[0].key !== p[1].key && p[1].out === 200 && mineAsks(h) === 0, { keys: p.map((x) => x.key), asks: mineAsks(h) });
    h.ck("c เซิร์ฟเวอร์มีสองใบ (ใบที่ซ่อนไว้ + ใบใหม่)", stored(h) === 2, stored(h));
  } })),
  // เน็ตหลุดหลังบันทึก (คำตอบหาย) · กดซ้ำรหัสเดิม = เซิร์ฟเวอร์ตอบผลเก่า ไม่เกิดใบซ้ำ
  { name: "c6-note-lost-reply", route: D(), ready: DR, setup: NEW(noteW), rules: [{ re: /^POST \/activities$/, how: "lost", n: 1 }], run: async (h) => {
    await h.type("crm.deal.note", NOTE); await send(h, 1800); await send(h, 1800); await h.shot();
    const p = POSTS(h);
    h.ck("c เน็ตหลุดหลังบันทึก กดซ้ำ: รหัสเดิม · เซิร์ฟเวอร์ตอบซ้ำ · ใบเดียว", p.length === 2 && p[0].key === p[1].key && p[1].replay === true && stored(h) === 1 && (await h.val("crm.deal.note")) === "", { keys: p.map((x) => x.key?.slice(-6)), outs: h.sent().map((x) => x.out), stored: stored(h) });
  } },
];

// ═════════ d เมนู ⋯ ═════════
const WEB = [["settings", "/crm/settings", "ตั้งค่า", "Settings"], ["reports", "/crm/reports", "รายงาน", "Reports"], ["commissions", "/crm/commissions", "ค่าคอม", "Commissions"], ["emails", "/crm/emails", "อีเมล", "Email"]];
const TABS = [["today", TD, "crm.today.menu", "crm.today.task.o2"], ["deals", DL, "crm.deals.menu", null], ["customers", CUS, "crm.customers.menu", null]];
const menuOpen = async (h, menu) => { await h.tap(menu, 700); await h.wait("crm.deals.menu-sheet"); await h.sleep(500); };
const menuChecks = async (h, en, tag) => {
  const ids = (await h.ids("crm.menu.web.")), txt = await h.text("crm.deals.menu-sheet");
  { const ct = ((await h.text("crm.menu.calendar")) ?? "").replace(/[^\p{L}\p{M}]+$/u, ""); h.ck(`d ${tag}: แถวปฏิทิน (ปฏิทินกลางของแอป) มีและข้อความถูก · ไม่มี crm.menu.web.calendar`, ct === (en ? "Calendar" : "ปฏิทิน") && !(await h.has("crm.menu.web.calendar")), ct); }
  h.ck(`d ${tag}: แถวหน้าเว็บ ${WEB.length} แถวตามลำดับ`, JSON.stringify(ids) === JSON.stringify(WEB.map(([k]) => `crm.menu.web.${k}`)), ids);
  const bad = [];
  for (const [k, , th, e] of WEB) { const t = (await h.text(`crm.menu.web.${k}`)) ?? ""; if (t.replace(/[^\p{L}\p{M}]+$/u, "") !== (en ? e : th)) bad.push([k, t, [...t].map((c) => c.codePointAt(0).toString(16)).join(",")]); }
  h.ck(`d ${tag}: ข้อความแถว${en ? "อังกฤษ" : "ไทย"}ถูกทั้ง 5`, bad.length === 0, bad);
  h.ck(`d ${tag}: แถวเดิม "เปิดแบบเว็บ" ยังอยู่ (sys-open-web) หนึ่งแถว`, (await h.ids("sys-open-web")).length === 1, await h.ids("sys-open-web"));
  h.ck(`d ${tag}: ไม่มีคำ pipeline/Shark`, !BAD.test(txt ?? ""), txt);
  const fit = await h.page.evaluate(() => { const e = document.querySelector('[data-testid="crm.deals.menu-sheet"]'); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, rows: [...document.querySelectorAll('[data-testid^="crm.menu.web."],[data-testid="sys-open-web"]')].map((x) => { const b = x.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), x.scrollWidth > x.clientWidth + 1]; }) }; });
  h.ck(`d ${tag}: ทุกแถวอยู่ในจอ ไม่ซ้อนกัน ไม่ล้นแนวนอน`, fit.rows.every(([t, b, o], i, a) => t >= 0 && b <= fit.vh && !o && (i === 0 || t >= a[i - 1][1] - 1)), fit);
};
const menu = [
  ...TABS.flatMap(([tab, route, id, ready]) => THEME.flatMap(([t, o]) => [["th", {}], ["en", EN]].map(([lg, lo]) => ({ name: `c6-menu-${tab}-${lg}${t}`, ...o, ...lo, route, ready: ready ?? id, setup: NEW(), run: async (h) => { await h.sleep(1500); await menuOpen(h, id); await h.shot(); await menuChecks(h, lg === "en", `${tab} ${lg}`); } })))
    .filter((s) => tab === "today" || (!s.name.includes("-dark") && s.name.includes("-th")) || s.name.includes("-en-dark"))),
  ...[["th", {}, ""], ["en", EN, ""], ["th", DARK, "-dark"], ["en", { ...EN, ...DARK }, "-dark"]].map(([lg, o, t]) => ({ name: `c6-menu-tab-${lg}${t}`, ...o, size: TAB, route: TD, ready: "crm.today.menu", setup: NEW(), run: async (h) => { await h.sleep(1500); await menuOpen(h, "crm.today.menu"); await h.shot(); await menuChecks(h, lg === "en", `แท็บเล็ต ${lg}${t}`); } })),
  { name: "c6-menu-tab-360", size: N, route: TD, ready: "crm.today.menu", lang: "en", dark: true, setup: NEW(), run: async (h) => { await h.sleep(1500); await menuOpen(h, "crm.today.menu"); await h.shot(); await menuChecks(h, true, "360 en dark"); } },
  // แตะแต่ละแถว → ไปปลายทาง /app/sys/<id>/crm/<หน้า> (เว็บจำลองเปิด WebView ไม่ได้ ตรวจแค่ URL ที่ router ไป)
  { name: "c6-menu-tap", route: TD, ready: "crm.today.menu", setup: NEW(), run: async (h) => {
    const got = [];
    for (const [k, sub] of WEB) {
      await h.goto(TD); await h.wait("crm.today.menu"); await h.sleep(1500); await menuOpen(h, "crm.today.menu");
      await h.tap(`crm.menu.web.${k}`, 1500);
      const u = decodeURIComponent(h.url()); got.push([k, u]);
      h.ck(`d แตะแถว ${k}: เมนูปิด · ไปที่ ?open=/app/sys/crm1${sub}`, !(await h.has("crm.deals.menu-sheet")) && u.includes(`open=/app/sys/crm1${sub}`), u);
    }
    await h.shot();
    await h.goto(TD); await h.wait("crm.today.menu"); await h.sleep(1500); await menuOpen(h, "crm.today.menu");
    await h.tap("crm.menu.calendar", 2000);
    { const u = h.page.url(); h.ck("d แตะแถวปฏิทิน: เมนูปิด · ไปจอปฏิทินกลาง /secretary/calendar (ไม่ใช่ ?open= หน้าเว็บ)", !(await h.has("crm.deals.menu-sheet")) && u.includes("/secretary/calendar") && !u.includes("open="), u); await h.shot("c10-menu-calendar-opened"); }
    await h.goto(TD); await h.wait("crm.today.menu"); await h.sleep(1500); await menuOpen(h, "crm.today.menu"); await h.tap("sys-open-web", 1500);
    const u0 = decodeURIComponent(h.url()); h.ck("d แถวเดิม เปิดแบบเว็บ: ไป ?open=/app/sys/crm1 (หน้าหลักระบบ ไม่มีหน้าย่อย)", /open=\/app\/sys\/crm1(&|$)/.test(u0), u0);
  } },
  // ไม่มี systemId: ลองให้แอปหา systemId ไม่ได้ (รายการระบบของร้านว่าง · ไม่ใส่ ?sys=)
  { name: "c6-menu-nosystem", route: "/crm/n", ready: null, noSystems: true, setup: NEW(), run: async (h) => {
    await h.sleep(2500); await h.shot(); const m = await h.has("crm.today.menu");
    if (!m) { h.ck("d ไม่มี systemId: จอ CRM ไม่เปิดเมนู (ตรวจแถวหน้าย่อยไม่ได้บนเว็บจำลอง — ดูรายงาน)", true, await h.body()); return; }
    await menuOpen(h, "crm.today.menu"); await h.shot("c6-menu-nosystem-open");
    h.ck("d ไม่มี systemId: ไม่มีแถวหน้าย่อย crm.menu.web.*", (await h.ids("crm.menu.web.")).length === 0, await h.ids("crm.menu.web."));
  } },
];

export const SCENES = [...tel, ...telContact, ...apScenes, ...apSingle, ...noteScenes, ...menu];
