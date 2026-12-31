// ฉากรอบแก้ R2 ของ C5 ส่วน ข (ผู้ทดสอบ · ข้อมูลจำลองล้วน) — SCENES=br2 ผ่าน shoot-crm-c5.mjs · ภาพ c5b-shots/br2-*
import { S, D, C, CO, CU, DL, TD, N, LOOK, DR, CR, COR, NEW, OLD, ap, noSelf, MOVES_SELF, press, drag, eq, sel, off, firms, newFirm, firm, MANY, old, consent, menuRows, iso } from "./b-flows.mjs";

const EN = LOOK[2][1], N360 = { size: N };
const vague = { status: 422, code: "action_failed", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง", en: "failed" };
const e500 = { status: 500, code: "internal", th: "ขัดข้อง", en: "error" };
const deal = (w) => w.deals.d1;
const isEn = (v) => v === "-en";
const apState = async (h) => { const all = await h.ids("crm.deal.approval."); return { rows: all.filter((x) => !x.endsWith(".go")), go: all.filter((x) => x.endsWith(".go")), text: (await h.text("crm.deal.approvals")) ?? "" }; };
const openOwner = async (h) => { await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(500); };
const L3 = [["", {}], ["-en", EN], ["-360", N360]];
const YDAY = iso("2024-12-24T10:00:00+07:00"), TODAY = iso("2024-12-25T08:00:00+07:00");
const own = (at, o = {}) => ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา", ...(at === undefined ? {} : { requestedAt: at }), ...o });
const NOTADDED = /ยังไม่ได้เพิ่ม|not (?:been )?added yet|has not been added/i;

export const SCENES = [
  // ร2 ขอวันนี้ = ปิด
  ...L3.map(([v, o]) => ({ name: `br2-ap-own-today${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [own(TODAY)]; }), run: async (h) => {
    const s = await apState(h); await h.shot();
    h.ck(`ร2 ขอวันนี้ อนุมัติแล้ว: ไม่มีปุ่ม + ให้แจ้งผู้จัดการ ${v}`, s.go.length === 0 && (isEn(v) ? /manager|owner/i.test(s.text) : /แจ้งผู้จัดการ/.test(s.text)), s);
    await openOwner(h); await h.shot(`br2-ap-own-today-sheet${v}`); h.ck(`ร2 ขอวันนี้: แถวปุ๊กในแผ่นปิด · 0 คำขอเขียน ${v}`, (await h.off("crm.deal.owner.u3")) === true && h.st.bodies.length === 0, await h.text("crm.deal.owner-sheet"));
  } })),
  // ขอเมื่อวาน = เปิดให้ลอง · ไม่พูดว่าโอนเองไม่ได้ · ลอง → 409 → จบสวย
  ...L3.map(([v, o]) => ({ name: `br2-ap-own-yday${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { b.askOwner = true; deal(w).approvals = [own(YDAY)]; }), run: async (h) => {
    const s0 = await apState(h); await h.shot();
    h.ck(`ร2 ขอเมื่อวาน: มีปุ่มโอน ${v}`, s0.go.length === 1, s0);
    h.ck(`ร2 ขอเมื่อวาน: ก่อนลอง ไม่พูดว่า "คุณโอนเองไม่ได้" ${v}`, !/โอนเอง(ดีลนี้)?ไม่ได้|cannot (?:transfer|move|reassign)|can.t (?:transfer|move|reassign)/i.test(s0.text), s0.text);
    await h.tap("crm.deal.approval.a3.go", 900); await h.gone("crm.deal.owner.checking"); await h.sleep(500); await h.shot(`br2-ap-own-yday-sheet${v}`);
    await h.tap("crm.deal.owner.u3", 2200); await h.shot(`br2-ap-own-yday-after${v}`);
    const s = await apState(h), all = `${(await h.text("crm.deal.owner-sheet")) ?? ""} ${(await h.text("crm.deal.toast")) ?? ""} ${s.text}`;
    h.ck(`ร2 ลองแล้ว 409: บอกว่าโอนเองไม่ได้ ให้ผู้จัดการ ${v}`, isEn(v) ? /cannot|can't|manager/i.test(all) : /คุณโอนดีลนี้เองไม่ได้ ให้ผู้จัดการโอนให้/.test(all), all);
    h.ck(`ร2 ลองแล้ว: ไม่มีปุ่มโอนชวนกดซ้ำ (ไม่วน) ${v}`, s.go.length === 0, s);
    h.ck(`ร2 ส่งคำขอครั้งเดียว ${v}`, h.sent().length === 1 && h.sent()[0].out === 409, h.sent());
    if (await h.has("crm.deal.owner-sheet")) h.ck(`ร2 แถวปุ๊กปิด ${v}`, (await h.off("crm.deal.owner.u3")) === true, 1); else { await openOwner(h); h.ck(`ร2 เปิดแผ่นใหม่ แถวปุ๊กปิด ${v}`, (await h.off("crm.deal.owner.u3")) === true, await h.text("crm.deal.owner-sheet")); await h.shot(`br2-ap-own-yday-sheet2${v}`); }
    await noSelf(h, "ขอเมื่อวานแล้วลอง");
  } })),
  // requestedAt ไม่มา / อ่านไม่ออก = ปิดเหมือนขอวันนี้
  ...[["missing", undefined], ["junk", "ไม่ใช่วันที่"]].flatMap(([k, at]) => L3.slice(0, 2).map(([v, o]) => ({ name: `br2-ap-own-noat-${k}${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w) => { const a = own(at); if (at === undefined) delete a.requestedAt; deal(w).approvals = [a]; }), run: async (h) => {
    const s = await apState(h); await h.shot();
    h.ck(`ร2 requestedAt ${k}: ปิด ไม่มีปุ่ม + แจ้งผู้จัดการ ${v}`, s.go.length === 0 && (isEn(v) ? /manager|owner/i.test(s.text) : /แจ้งผู้จัดการ/.test(s.text)), s);
  } }))),
  // ร1 ผู้ดูแลเดิมคือผู้รับอยู่แล้ว (อนุมัติแล้ว) + ไม่รู้ผล = ไม่ขึ้น "บันทึกแล้ว"
  ...[["422", vague], ["500", e500]].flatMap(([k, rule]) => L3.slice(0, 2).map(([v, o]) => ({ name: `br2-owner-same-unsure-${k}${v}`, ...o, role: "OWNER", route: D(), ready: DR, setup: NEW((w) => { const d = deal(w); d.ownerUserId = "u3"; d.ownerName = "ปุ๊ก"; d.approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => {
    const s0 = await apState(h); await h.shot(`br2-owner-same-before-${k}${v}`);
    await openOwner(h); h.st.rules.push({ re: /^PUT \/deals\/d1\/owner/, how: "err", n: 1, ...rule });
    const open = await h.has("crm.deal.owner.u3"); if (open) await h.tap("crm.deal.owner.u3", 2200); await h.sleep(600); await h.shot();
    const body = await h.body(), toast = (await h.text("crm.deal.toast")) ?? "", sheet = (await h.text("crm.deal.owner-sheet")) ?? "";
    h.ck(`ร1 ผู้ดูแลเดิม=ผู้รับ + ${k} ไม่รู้ผล: แถว u3 กดได้ (พิสูจน์ว่าลองจริง) ${v}`, open, { s0 });
    h.ck(`ร1 ไม่ขึ้น "บันทึกแล้ว"/"saved" ${v}`, !/บันทึกแล้ว|(?<!if this was )\bsaved\b/i.test(`${toast} ${sheet}`), { toast, sheet, sent: h.sent() });
    h.ck(`ร1 มีข้อความ ยังไม่รู้ผล (ไม่เงียบ) ${v}`, /ยังไม่รู้|do not know|not sure/i.test(`${toast} ${sheet} ${body}`), { toast, sheet });
    h.ck(`ร1 ส่งครั้งเดียว ไม่ส่งซ้ำเอง ${v}`, h.sent().length === 1, h.sent());
  } }))),
  // ร3 เมนูว่าง ดีล/บริษัท/ลูกค้า
  ...L3.flatMap(([v, o]) => {
    const T = isEn(v) ? /nothing you can edit from this menu/i : /ไม่มีรายการที่คุณแก้ได้จากเมนูนี้ ถ้าต้องแก้ไข ให้ผู้จัดการเปิดสิทธิ์/;
    return [
      { name: `br2-menu-deal-none${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { off(b.can.deal); off(b.can.acts); }), run: async (h) => { await h.tap("crm.deal.menu", 700); await h.sleep(600); const n = (await h.text("crm.deal.menu.none")) ?? ""; await h.shot(); h.ck(`ร3 ดีลว่าง: ข้อความใหม่ ${v}`, T.test(n) && !/เก็บเข้าคลัง|archived/i.test(n), n); } },
      { name: `br2-menu-company-none${v}`, ...o, role: "STAFF", route: CO(), ready: COR, setup: NEW((w, b) => off(b.can.company)), run: async (h) => { await h.tap("crm.company.menu"); await h.wait("crm.company.menu.none"); const n = (await h.text("crm.company.menu.none")) ?? ""; await h.shot(); h.ck(`ร3 บริษัทว่าง: ข้อความใหม่ ${v}`, T.test(n) && !/เก็บเข้าคลัง|archived/i.test(n), n); } },
      { name: `br2-menu-contact-none${v}`, ...o, role: "STAFF", route: C(), ready: CR, setup: NEW((w, b) => { off(b.can.contact); off(b.can.deal); off(b.can.board); }), run: async (h) => { await h.tap("crm.contact.menu"); await h.sleep(900); const n = await h.text("crm.contact.menu.none"), rows = await h.ids("crm.contact.menu."); await h.shot(); h.ck(`ร3 ลูกค้า (ปิดสิทธิ์ดีล/กระดานด้วย): ถ้าเมนูว่างต้องเป็นข้อความใหม่ ${v}`, n ? T.test(n) : true, { n, rows }); } },
    ];
  }),
  // ร4 แผ่นบริษัทชื่อคล้ายหลังไม่รู้ผล = ไม่มี "…ยังไม่ได้เพิ่ม"
  ...[["422", vague], ["500", e500]].flatMap(([k, rule]) => L3.slice(0, 2).map(([v, o]) => ({ name: `br2-firm-unsure-nonew-${k}${v}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); h.st.rules.push({ re: /^POST \/companies/, how: "err", n: 1, ...rule });
    await h.tap("crm.company-new.ask-new", 2200); const a = (await h.body()) ?? ""; await h.shot();
    h.ck(`ร4 ${k} ทันทีหลังไม่รู้ผล: ไม่มี "ยังไม่ได้เพิ่ม" + มีข้อความยังไม่รู้ ${v}`, !NOTADDED.test(a) && /ยังไม่รู้|do not know/i.test(a), a.slice(-600));
    await h.tap("crm.company-new.ask-new", 2200); const b = (await h.body()) ?? ""; await h.shot(`br2-firm-unsure-nonew-${k}-2${v}`);
    h.ck(`ร4 ${k} รอบสอง (ได้รายชื่อ): ไม่มี "ยังไม่ได้เพิ่ม" · เหลือคำเตือน ${v}`, !NOTADDED.test(b) && /ไม่รู้ว่าเพิ่มสำเร็จไหม|do not know/i.test(b), b.slice(-600));
  } }))),
  // ร4 ควบคุม
  { name: "br2-firm-ask-control", route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); await h.shot();
    const a = (await h.body()) ?? ""; h.ck("ร4 ควบคุม: ถามปกติ (ไม่มีไม่รู้ผล) ยังมีบรรทัด ยังไม่ได้เพิ่ม", NOTADDED.test(a), a.slice(-400));
  } },
  // ร5 ยอดจอบริษัท ฿1,234,567.89
  ...[["320", { w: 320, h: 568, dsf: 2 }], ["360", N], ["390", { w: 390, h: 844, dsf: 2 }], ["tablet-820", { w: 820, h: 1180, dsf: 1.5 }]].flatMap(([k, size]) => ["th", "en"].map((lang) => ({ name: `br2-kpi-${k}${lang === "en" ? "-en" : ""}`, size, lang, route: CO(), ready: COR, setup: NEW((w, b) => { b.firms[0].seen.openValueSatang = 123456789; b.outstanding = 123456789; }), run: async (h) => {
    await h.sleep(900); await h.shot();
    const m = await h.page.evaluate(() => { const out = {}; for (const id of ["crm.company.kpi.open", "crm.company.kpi.money"]) { const box = document.querySelector(`[data-testid="${id}"]`); if (!box) { out[id] = null; continue; } const bb = box.getBoundingClientRect(); out[id] = { box: [Math.round(bb.x), Math.round(bb.y), Math.round(bb.width), Math.round(bb.height)], texts: [...box.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { t: e.textContent.trim(), fs: cs.fontSize, clip: e.scrollWidth > e.clientWidth + 1, inside: r.left >= bb.left - 1 && r.right <= bb.right + 1, w: Math.round(r.width) }; }) }; } return out; });
    const flat = Object.values(m).filter(Boolean).flatMap((x) => x.texts), nums = flat.filter((x) => /\d/.test(x.t) && /฿|[,.]/.test(x.t));
    h.ck(`ร5 ${k}/${lang}: ไม่ถูกตัด ไม่มี … ทุกตัวเลข`, flat.length >= 2 && flat.every((x) => !x.clip && x.inside && !/…|\.\.\./.test(x.t)), m);
    h.ck(`ร5 ${k}/${lang}: มีเลขเต็ม ฿1,234,567.89`, /1,234,567\.89/.test(await h.body()), (await h.body()).match(/฿[\d,.]+/g));
    h.ck(`ร5 ${k}/${lang}: ตัวเลขทุกตัวขนาดตัวอักษรเท่ากัน`, nums.length >= 2 && new Set(nums.map((x) => x.fs)).size === 1, nums.map((x) => [x.t, x.fs]));
  } }))),
  // ข้อสังเกต 2 · ไม่มีชื่อทั้งสองฝั่ง
  ...L3.map(([v, o]) => ({ name: `br2-ap-noname${v}`, ...o, role: "OWNER", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("w1", "REASSIGN", "PENDING", { byName: null, toOwnerUserId: "u8", ownerName: null }), ap("w2", "REASSIGN", "PENDING", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" }), ap("y1", "REASSIGN", "APPROVED", { byName: null, toOwnerUserId: "u8", ownerName: null }), ap("y2", "REASSIGN", "APPROVED", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" }), ap("r1", "REASSIGN", "REJECTED", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" })]; }), run: async (h) => {
    await h.page.$eval(sel("crm.deal.approvals"), (e) => e.scrollIntoView({ block: "start" })); await h.sleep(300); await h.shot();
    const per = await Promise.all(["w1", "w2", "y1", "y2", "r1"].map(async (k) => [k, (await h.text(`crm.deal.approval.${k}`)) ?? ""]));
    const bad = per.filter(([, x]) => !x || /null|undefined/.test(x) || /ผู้ใช้.*ผู้ใช้|คนที่ออกจากร้านแล้ว.*คนที่ออกจากร้านแล้ว/.test(x));
    h.ck(`ข้อสังเกต2 ไม่มีชื่อทั้งสองฝั่ง: ไม่ซ้ำชื่อเดียวกันสองฝั่ง ไม่มี null ${v}`, bad.length === 0, per);
    if (!isEn(v)) h.ck("ข้อสังเกต2 ใช้ประโยค คำขอโอนดีล · รออนุมัติ / อนุมัติแล้ว / ไม่ผ่าน", /คำขอโอนดีล\s*·\s*รออนุมัติ/.test(per[0][1]) && /คำขอโอนดีล\s*·\s*อนุมัติแล้ว/.test(per[2][1]) && /คำขอโอนดีลไม่ผ่าน/.test(per[4][1]), per);
    await noSelf(h, "ไม่มีชื่อ รอ/อนุมัติแล้ว");
  } })),
];
