// ฉากรอบแก้ R1 ของ C5 ส่วน ข (ผู้ทดสอบ · ข้อมูลจำลองล้วน) — SCENES=br1 ผ่าน shoot-crm-c5.mjs · ภาพ c5b-shots/br1-* · ผลรวมใน c5b-shots/b-mock.json
//   ใช้โลกจำลองสองรุ่น (NEW/OLD) ของ b-flows.mjs · ไม่มีเครือข่ายจริง ไม่มีฐานข้อมูล
import { S, D, C, CO, CU, DL, TD, N, LOOK, DR, CR, COR, NEW, OLD, ap, noSelf, MOVES_SELF, press, drag, eq, sel, off, firms, newFirm, firm, MANY, old, consent, menuRows, iso } from "./b-flows.mjs";

const EN = LOOK[2][1], N360 = { size: N }, EN360 = { lang: "en", size: N };
const UNSURE_TH = /ยังไม่รู้ว่า/, UNSURE_EN = /do not know if/i;
const vague = { status: 422, code: "action_failed", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง", en: "failed" };
const NO_SELF_CONFIRM = /ลูกค้ายืนยันเอง|ลูกค้ากรอกเอง|ลูกค้าตอบเอง|confirmed by the customer|customer confirmed|customer (?:opted|signed) (?:in|up) (?:themselves|himself|herself)|by the customer/i;
const deal = (w) => w.deals.d1;
const isEn = (v) => v === "-en";
const t = (h, id) => h.text(id);

/** ปุ่ม/ข้อความของหมวดคำขอบนจอดีล */
const apState = async (h) => ({ rows: (await h.ids("crm.deal.approval.")).filter((x) => !x.endsWith(".go")), go: (await h.ids("crm.deal.approval.")).filter((x) => x.endsWith(".go")), text: (await h.text("crm.deal.approvals")) ?? "" });
const openOwner = async (h) => { await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(500); };

export const SCENES = [
  // ═════════ 1 ปุ่ม "โอนให้" ═════════
  // (ก) ผู้ขอเองที่เป็นพนักงาน · ใบอนุมัติแล้ว
  ...[["", {}], ["-en", EN], ["-360", N360]].map(([v, o]) => ({ name: `br1-ap-staff-approved${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => {
    const s = await apState(h); await h.shot(); const me = v === "-en";
    h.ck(`1ก ผู้ขอเอง (พนักงาน) ใบอนุมัติแล้ว: ไม่มีปุ่ม + บอกให้แจ้งผู้จัดการ/เจ้าของ ${v}`, s.go.length === 0 && (me ? /manager|owner/i.test(s.text) : /แจ้งผู้จัดการให้โอนให้ ปุ๊ก/.test(s.text)), s);
    await noSelf(h, "ผู้ขอพนักงาน อนุมัติแล้ว"); await openOwner(h); const o = await h.text("crm.deal.owner-sheet"); await h.shot(`br1-ap-staff-approved-sheet${v}`);
    h.ck(`1ก แผ่นผู้ดูแล: แถวปุ๊กปิด + มีคำอธิบาย · 0 คำขอเขียน ${v}`, (await h.off("crm.deal.owner.u3")) === true && h.st.bodies.length === 0, o); await noSelf(h, "แผ่นผู้ดูแล ผู้ขอพนักงาน");
  } })),
  // ขอซ้ำไว้ยังรออยู่คู่เดียวกัน
  ...[["", {}], ["-en", EN]].map(([v, o]) => ({ name: `br1-ap-staff-pending${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" }), ap("a4", "REASSIGN", "PENDING", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => {
    const s = await apState(h); await h.shot();
    h.ck(`1ก ผู้ขอเอง + ใบรออยู่คู่เดียวกัน: เหลือแถว "รออนุมัติ" แถวเดียว ไม่ชวนกด ${v}`, s.rows.length === 1 && s.go.length === 0 && (v ? /pending|waiting/i.test(s.text) : /รออนุมัติ/.test(s.text) && !/แจ้งผู้จัดการ/.test(s.text)), s);
    await noSelf(h, "ผู้ขอ + ใบรอ"); await openOwner(h); const o = await h.text("crm.deal.owner-sheet"); await h.shot(`br1-ap-staff-pending-sheet${v}`);
    h.ck(`1ก แผ่นผู้ดูแล: คำของคุณรออนุมัติอยู่ · แถวปิด ${v}`, (await h.off("crm.deal.owner.u3")) === true && (v ? /pending|waiting/i.test(o) : /คำขอของคุณรออนุมัติอยู่/.test(o)), o);
  } })),
  // (ข) ผู้ขอที่เป็นผู้จัดการ
  ...[["", {}], ["-en", EN]].map(([v, o]) => ({ name: `br1-ap-mgr-requester${v}`, ...o, role: "MANAGER", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => {
    const s = await apState(h); await h.shot();
    h.ck(`1ข ผู้ขอเป็นผู้จัดการ ใบอนุมัติแล้ว: ไม่มีปุ่ม + แจ้งเจ้าของร้านหรือผู้จัดการคนอื่น ${v}`, s.go.length === 0 && (v ? /owner|another manager|other manager/i.test(s.text) : /แจ้งเจ้าของร้านหรือผู้จัดการคนอื่น/.test(s.text)), s);
    await noSelf(h, "ผู้ขอเป็นผู้จัดการ"); await openOwner(h); await h.shot(`br1-ap-mgr-requester-sheet${v}`);
    h.ck(`1ข แผ่นผู้ดูแล: แถวปุ๊กปิด · 0 คำขอเขียน ${v}`, (await h.off("crm.deal.owner.u3")) === true && h.st.bodies.length === 0, await h.text("crm.deal.owner-sheet"));
  } })),
  // เจ้าของร้านแม้เป็นผู้ขอ = มีปุ่ม
  { name: "br1-ap-owner-requester", role: "OWNER", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => {
    const s = await apState(h); await h.shot(); h.ck("1 เจ้าของร้านแม้เป็นผู้ขอ: มีปุ่ม โอนให้ ปุ๊ก", s.go.length === 1 && /โอนให้ ปุ๊ก/.test((await h.text("crm.deal.approval.a3.go")) ?? ""), s);
  } },
  // (ค) ผู้จัดการ/เจ้าของคนอื่น: ปุ่ม → แผ่นผู้ดูแลพร้อมผู้รับที่ถูก → โอน
  ...[["mgr", "MANAGER", ""], ["mgr", "MANAGER", "-en"], ["owner", "OWNER", ""], ["staff-ok", "STAFF", ""]].map(([k, role, v]) => ({ name: `br1-ap-other-${k}${v}`, ...(v ? EN : {}), role, route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u7", byName: "วี" })]; }), run: async (h) => {
    const s = await apState(h); await h.shot(); h.ck(`1ค ผู้ขอคนอื่น · ${role}: มีปุ่ม โอนให้ ปุ๊ก ${v}`, s.go.length === 1 && (v ? /Transfer to|Reassign to|ปุ๊ก/i.test((await h.text("crm.deal.approval.a3.go")) ?? "") : /โอนให้ ปุ๊ก/.test((await h.text("crm.deal.approval.a3.go")) ?? "")), { s, btn: await h.text("crm.deal.approval.a3.go") });
    await h.tap("crm.deal.approval.a3.go", 900); await h.gone("crm.deal.owner.checking"); await h.sleep(500); const o = await h.text("crm.deal.owner-sheet"); await h.shot(`br1-ap-other-${k}-sheet${v}`);
    const ids = await h.ids("crm.deal.owner."); const firstRow = ids.find((x) => /^crm\.deal\.owner\.u/.test(x));
    h.ck(`1ค กดแล้วเปิดแผ่นผู้ดูแล ผู้รับ (ปุ๊ก) อยู่บนสุดพร้อมป้ายอนุมัติแล้ว · 0 คำขอเขียน ${v}`, firstRow === "crm.deal.owner.u3" && (v ? /approved|ready/i.test(o) : /อนุมัติแล้ว รอโอน/.test(o)) && h.st.bodies.length === 0, { ids, o });
    await noSelf(h, `แผ่นผู้ดูแล ${role}`);
    await h.tap("crm.deal.owner.u3", 1800); h.ck(`1ค เลือกแล้ว = โอนครั้งเดียว ผู้ดูแลเป็นปุ๊ก แถวอนุมัติหาย ${v}`, h.sent().length === 1 && /owner/.test(h.sent()[0].r) && h.sent()[0].body.ownerUserId === "u3" && !(await h.has("crm.deal.approval.a3")), { s: h.sent(), ap: await h.text("crm.deal.approvals") }); await h.shot(`br1-ap-other-${k}-done${v}`);
  } })),
  // (ง) กดโอนแล้วเซิร์ฟเวอร์ให้ขออนุมัติ (ครบเพดานของตัวเอง)
  ...[["", {}], ["-en", EN], ["-360", N360]].map(([v, o]) => ({ name: `br1-ap-cap-again${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { b.askOwner = true; deal(w).approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u7", byName: "วี" })]; }), run: async (h) => {
    const s0 = await apState(h); h.ck(`1ง ก่อนกด: คนอื่นที่ธงโอนไม่ใช่ false เห็นปุ่ม ${v}`, s0.go.length === 1, s0);
    await h.tap("crm.deal.approval.a3.go", 900); await h.gone("crm.deal.owner.checking"); await h.sleep(500); await h.tap("crm.deal.owner.u3", 2200); await h.shot();
    const s = await apState(h), body = await h.body(), sheet = await h.text("crm.deal.owner-sheet"), toast = await h.text("crm.deal.toast");
    h.ck(`1ง เซิร์ฟเวอร์ตอบต้องขออนุมัติ: ข้อความว่าโอนเองไม่ได้ ให้ผู้จัดการโอนให้ ${v}`, isEn(v) ? /cannot|can't|manager/i.test(`${sheet} ${toast} ${s.text}`) : /คุณโอนดีลนี้เองไม่ได้ ให้ผู้จัดการโอนให้/.test(`${sheet} ${toast} ${s.text}`), { sheet, toast, s });
    h.ck(`1ง ไม่มีปุ่ม "โอนให้" ชวนกดซ้ำบนหมวดคำขอ ${v}`, s.go.length === 0, s);
    if (await h.has("crm.deal.owner-sheet")) h.ck(`1ง แผ่นผู้ดูแล: แถวปุ๊กปิด ${v}`, (await h.off("crm.deal.owner.u3")) === true, sheet); else { await openOwner(h); h.ck(`1ง เปิดแผ่นใหม่: แถวปุ๊กปิด ${v}`, (await h.off("crm.deal.owner.u3")) === true, await h.text("crm.deal.owner-sheet")); await h.shot(`br1-ap-cap-again-sheet${v}`); }
    await noSelf(h, "หลังเซิร์ฟเวอร์ให้ขออนุมัติ"); h.ck(`1ง กดโอนครั้งเดียว (ไม่ส่งซ้ำเอง) ${v}`, h.sent().length === 1, h.sent());
  } })),
  // ไม่มีชื่อทั้งสองฝั่ง / ฝั่งเดียว
  ...[["", {}], ["-en", EN], ["-360", N360]].map(([v, o]) => ({ name: `br1-ap-noname${v}`, ...o, role: "OWNER", route: D(), ready: DR, setup: NEW((w) => { deal(w).approvals = [ap("n1", "REASSIGN", "REJECTED", { byName: null, toOwnerUserId: null, ownerName: null }), ap("n2", "REASSIGN", "REJECTED", { byName: "วี", toOwnerUserId: null, ownerName: null }), ap("n3", "REASSIGN", "REJECTED", { byName: null, toOwnerUserId: "u3", ownerName: "ปุ๊ก" }), ap("n4", "REASSIGN", "PENDING", { byName: null, toOwnerUserId: null, ownerName: null }), ap("n5", "REASSIGN", "PENDING", { byName: "วี", toOwnerUserId: null, ownerName: null }), ap("n6", "REASSIGN", "PENDING", { byName: null, toOwnerUserId: "u3", ownerName: "ปุ๊ก" }), ap("n7", "REASSIGN", "REJECTED", { byName: null, toOwnerUserId: "u8", ownerName: null }), ap("n8", "REASSIGN", "PENDING", { byName: null, toOwnerUserId: "u8", ownerName: null }), ap("n9", "REASSIGN", "APPROVED", { byName: null, toOwnerUserId: "u8", ownerName: null }), ap("s1", "REASSIGN", "REJECTED", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" }), ap("s2", "REASSIGN", "REJECTED", { byName: "ผู้ใช้", toOwnerUserId: "u3", ownerName: "ปุ๊ก" }), ap("s3", "REASSIGN", "REJECTED", { byName: "วี", toOwnerUserId: "u8", ownerName: "ผู้ใช้" }), ap("s4", "REASSIGN", "PENDING", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" }), ap("s5", "REASSIGN", "APPROVED", { byName: "ผู้ใช้", toOwnerUserId: "u8", ownerName: "ผู้ใช้" })]; }), run: async (h) => {
    const s = await apState(h); await h.page.$eval(sel("crm.deal.approvals"), (e) => e.scrollIntoView({ block: "start" })); await h.shot();
    const per = await Promise.all(["n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8", "n9", "s1", "s2", "s3", "s4", "s5"].map(async (k) => [k, await h.text(`crm.deal.approval.${k}`)]));
    h.ck(`1 ประโยคไม่มีชื่อ: 14 แถวมีข้อความทุกแถว ไม่มี null/undefined/ว่าง/ช่องว่างซ้อน ${v}`, per.every(([, x]) => x && !/null|undefined|\{|\}/.test(x) && !/  /.test(x) && x.trim().length > 6), per);
    await noSelf(h, "หมวดคำขอไม่มีชื่อ");
  } })),

  // ═════════ 2 ที่มาข่าวสาร ═════════
  ...[["", {}], ["-en", EN], ["-360", N360]].map(([v, o]) => ({ name: `br1-mkt-src${v}`, ...o, route: C(), ready: CR, setup: NEW(), run: async (h) => {
    const en = v === "-en", want = en ? { STAFF: /Recorded by staff/, API: /Recorded through an outside system/, CHAT: /Recorded through an outside system/, IMPORT: /Recorded through an outside system/, WEIRD_SOURCE: /^Recorded(?! by| through)/, NONE: null } : { STAFF: /พนักงานบันทึก/, API: /บันทึกผ่านระบบภายนอก/, CHAT: /บันทึกผ่านระบบภายนอก/, IMPORT: /บันทึกผ่านระบบภายนอก/, WEIRD_SOURCE: /มีการบันทึกไว้/, NONE: null };
    const all = [];
    for (const [src, grant] of [["STAFF", true], ["API", true], ["CHAT", false], ["IMPORT", true], ["WEIRD_SOURCE", true], ["CUSTOMER_SELF", true], ["PORTAL", true], ["NONE", null]]) {
      h.w.b.people[0].marketing = src === "NONE" ? null : { granted: grant, source: src, at: iso("2024-12-20T13:05:00+07:00") }; h.w.b.people[0].optOut = grant === false;
      await h.goto(C()); await h.wait(CR); await h.sleep(900); await consent(h);
      const from = await h.text("crm.contact.marketing-from"), state = await h.text("crm.contact.marketing-state"), body = await h.body();
      const r = want[src] ?? (src === "CUSTOMER_SELF" || src === "PORTAL" ? (en ? /Recorded through an outside system/ : /บันทึกผ่านระบบภายนอก/) : null);
      all.push({ src, from, state });
      h.ck(`2 ที่มา ${src} → ${en ? "อังกฤษ" : "ไทย"}: ${r ?? "ไม่มีบรรทัดที่มา"}`, r ? r.test(from ?? "") : !from, { from, state });
      h.ck(`2 ${src}: ไม่มี "ลูกค้ายืนยันเอง" หรือเทียบเท่าทั้งจอ`, !NO_SELF_CONFIRM.test(body), body.match(NO_SELF_CONFIRM)?.[0] ?? null);
      if (src !== "WEIRD_SOURCE" || v !== "-360") await h.shot(`br1-mkt-${src.toLowerCase()}${v}`);
    }
    h.ck("2 ยังไม่เคยถาม: ขึ้น \"ยังไม่เคยถาม\"/Not asked ที่สถานะ", all.at(-1).state != null && (en ? /not asked|never asked|not yet asked/i : /ยังไม่เคยถาม/).test(all.at(-1).state ?? ""), all.at(-1));
  } })),

  // ═════════ 3 เมนู ⋯ เมื่อไม่มีสิทธิ์สักอย่าง ═════════
  ...[["", {}], ["-en", EN], ["-360", N360]].flatMap(([v, o]) => [
    { name: `br1-menu-company-none${v}`, ...o, role: "STAFF", route: CO(), ready: COR, setup: NEW((w, b) => off(b.can.company)), run: async (h) => { await h.tap("crm.company.menu"); await h.wait("crm.company.menu.none"); const n = await h.text("crm.company.menu.none"), rows = await h.ids("crm.company.menu."); await h.shot(); h.ck(`3 บริษัทที่ยังใช้งาน ธงทุกตัว false: บอกว่าไม่มีรายการให้แก้ ไม่พูดเรื่องคลัง ${v}`, (isEn(v) ? /nothing you can edit from this menu/i : /ไม่มีรายการที่คุณแก้ได้จากเมนูนี้/).test(n ?? "") && !/เก็บเข้าคลัง|archived/i.test(n ?? "") && rows.filter((x) => !/none$/.test(x) && !/-sheet$/.test(x)).length === 0, { n, rows }); } },
    { name: `br1-menu-contact-none${v}`, ...o, role: "STAFF", route: C(), ready: CR, setup: NEW((w, b) => off(b.can.contact)), run: async (h) => { await h.tap("crm.contact.menu"); await h.sleep(900); const n = await h.text("crm.contact.menu.none"), rows = await h.ids("crm.contact.menu."); await h.shot(); h.ck(`3 ลูกค้า ธงทุกตัว false: เมนูไม่ว่าง (มีแถว เปิดดีลใหม่ แถวเดียว) ไม่มี "เก็บเข้าคลังแล้ว" ${v}`, !n && rows.length === 1 && rows[0] === "crm.contact.menu.new-deal" && !/เก็บเข้าคลัง|archived/i.test(await h.body()), { n, rows }); } },
    { name: `br1-menu-deal-none${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { off(b.can.deal); off(b.can.acts); }), run: async (h) => { await h.tap("crm.deal.menu", 700); await h.sleep(600); const n = await h.text("crm.deal.menu.none"), rows = await h.ids("crm.deal.menu."); await h.shot(); h.ck(`3 ดีล ธงทุกตัว false: ไม่มีรายการให้แก้ ไม่พูดเรื่องคลัง ${v}`, n && (isEn(v) ? /nothing you can edit from this menu/i : /ไม่มีรายการที่คุณแก้ได้จากเมนูนี้/).test(n) && !/เก็บเข้าคลัง|archived/i.test(n), { n, rows }); } },
    { name: `br1-menu-company-archived${v}`, ...o, role: "STAFF", route: CO("f5"), ready: COR, setup: NEW((w, b) => { b.can.company.restore = false; }), run: async (h) => { await h.tap("crm.company.menu"); await h.sleep(900); const n = await h.text("crm.company.menu.none"); await h.shot(); h.ck(`3 บริษัทที่เก็บเข้าคลังจริง + ไม่มีสิทธิ์กู้คืน: ข้อความ "เก็บเข้าคลังแล้ว ให้ผู้จัดการกู้คืน…" ${v}`, (isEn(v) ? /archived/i : /เก็บเข้าคลังแล้ว ให้ผู้จัดการกู้คืน/).test(n ?? ""), n); } },
    { name: `br1-menu-contact-archived${v}`, ...o, role: "STAFF", route: C("c3"), ready: CR, setup: NEW((w, b) => { b.can.contact.restore = false; }), run: async (h) => { await h.tap("crm.contact.menu"); await h.sleep(900); const n = await h.text("crm.contact.menu.none"); await h.shot(); h.ck(`3 ลูกค้าที่เก็บเข้าคลังจริง + ไม่มีสิทธิ์กู้คืน: ข้อความคลังถูกที่ ${v}`, (isEn(v) ? /archived/i : /เก็บเข้าคลังแล้ว ให้ผู้จัดการกู้คืน/).test(n ?? ""), n); } },
  ]),
  // รุ่นเก่า (ธงไม่มา) = เมนูเดิมครบ · รุ่นใหม่ ธงเต็ม = รายการแถวเทียบ
  ...[["old", OLD], ["new", NEW]].flatMap(([g, G]) => [
    { name: `br1-menu-full-${g}`, route: C(), ready: CR, setup: G(), run: async (h) => { const a = await menuRows(h, "contact"); await h.shot(`br1-menu-contact-full-${g}`); await h.tap("crm.contact.menu-sheet-dim").catch(() => {}); await h.goto(CO()); await h.wait(COR); const b = await menuRows(h, "company"); await h.shot(`br1-menu-company-full-${g}`); await h.goto(D()); await h.wait(DR); await h.sleep(700); const c = await menuRows(h, "deal"); await h.shot(`br1-menu-deal-full-${g}`); h.ck(`3 ${g === "old" ? "รุ่นเก่า (ธงไม่มา)" : "รุ่นใหม่ ธงเต็ม"}: เมนูครบ ไม่มี .none`, ![a, b, c].some((l) => l.includes("none")) && a.length >= 5 && b.length >= 3 && c.length >= 5, { contact: a, company: b, deal: c }); if (g === "old") old(h); } },
  ]),

  // ═════════ 4 ตัวกรองคลัง · ยอดเศษสตางค์ ═════════
  ...[["th", {}, "mine"], ["en", EN, "mine"], ["th-360", N360, "mine"], ["en-360", EN360, "mine"], ["th-team", {}, "team"], ["th-360-team", N360, "team"]].map(([k, o, pre]) => ({ name: `br1-arch-${k}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    const lbl = () => h.text("crm.customers.whose"), note = () => h.text("crm.customers.archive-note");
    await h.tap("crm.customers.whose"); await h.tap(`crm.whose.${pre}`, 1500); const before = await lbl();
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1600); const mid = await lbl(), n1 = await note(); await h.shot();
    const fit = await h.page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), sw: e.scrollWidth, cw: e.clientWidth, h: Math.round(b.height), right: Math.round(b.right), vw: innerWidth, wraps: Math.round(b.height) > 30 }; }, sel("crm.customers.archive-note"));
    h.ck(`4 ${pre}: ระหว่างดูคลังมีบรรทัดบอก + ไม่ถูกตัด (${k})`, !!n1 && fit && fit.sw <= fit.cw + 1 && fit.right <= fit.vw, { n1, fit, mid });
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1600); const after = await lbl(), n2 = await note();
    h.ck(`4 ${pre}: ปิดโหมดคลัง → ป้ายกลับเป็นค่าเดิมที่เลือก ("${before}") และบรรทัดบอกหาย (${k})`, after === before && !n2, { before, mid, after, n2 }); await h.shot("br1-arch-closed-" + k);
    // รวมที่เก็บเข้าคลัง (ไม่ใช่เฉพาะ)
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived", 1600); const n3 = await note(), l3 = await lbl(); await h.shot("br1-arch-with-" + k); h.ck(`4 รวมที่เก็บเข้าคลัง: บรรทัดบอก "กำลังดูรวม…" ป้ายคงเดิม (${k})`, !!n3 && l3 === before, { n3, l3 });
  } })),
  { name: "br1-arch-auto-team", route: CU, ready: "crm.customers.person.c1", setup: NEW((w, b) => { b.people[2].ownerUserId = "u3"; }), run: async (h) => {
    const b0 = await h.text("crm.customers.whose"); await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1800); const m = await h.text("crm.customers.whose"), nn = await h.text("crm.customers.archive-note"); await h.shot();
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1800); const a = await h.text("crm.customers.whose"); await h.shot("br1-arch-auto-team-closed");
    h.ck("4 ข้อผิด 3: ของฉันไม่มีที่เก็บ ทีมมี → ดูคลังเปลี่ยนเป็นทั้งทีมเอง → ปิดแล้วกลับเป็น ของฉัน", /ของฉัน/.test(b0 ?? "") && /ทั้งทีม/.test(m ?? "") && /ของฉัน/.test(a ?? ""), { b0, m, nn, a });
    // เลือกเองระหว่างดูคลัง = ใช้ค่าที่เลือก
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1500); await h.tap("crm.customers.whose"); await h.tap("crm.whose.team", 1500); const m2 = await h.text("crm.customers.whose"); await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1500); const a2 = await h.text("crm.customers.whose");
    h.ck("4: เลือกเอง 'ทั้งทีม' ระหว่างดูคลัง → ปิดแล้วอยู่ที่ ทั้งทีม (ค่าที่เลือก)", /ทั้งทีม/.test(m2 ?? "") && /ทั้งทีม/.test(a2 ?? ""), { m2, a2 });
  } },
  ...[["360", N, "th"], ["390", { w: 390, h: 844, dsf: 2 }, "th"], ["360-en", N, "en"], ["390-en", { w: 390, h: 844, dsf: 2 }, "en"], ["320", { w: 320, h: 568, dsf: 2 }, "th"]].map(([k, size, lang]) => ({ name: `br1-kpi-${k}`, size, lang, route: CO(), ready: COR, setup: NEW((w, b) => { b.firms[0].seen.openValueSatang = 123456789; b.outstanding = 123456789; }), run: async (h) => {
    await h.sleep(600); await h.shot();
    const m = await h.page.evaluate(() => { const out = {}; for (const id of ["crm.company.kpi.open", "crm.company.kpi.money"]) { const box = document.querySelector(`[data-testid="${id}"]`); if (!box) { out[id] = null; continue; } const bb = box.getBoundingClientRect(); const texts = [...box.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim(), fs: cs.fontSize, clip: e.scrollWidth > e.clientWidth + 1, inside: r.left >= bb.left - 1 && r.right <= bb.right + 1, w: Math.round(r.width), box: Math.round(bb.width) }; }); out[id] = texts; } return out; });
    const flat = Object.values(m).flat().filter(Boolean);
    h.ck(`4 จอบริษัท ยอดมีเศษสตางค์ ที่ ${k}: ไม่ถูกตัด (scrollWidth ≤ clientWidth · ไม่มี …) ทุกตัวเลข`, flat.length >= 2 && flat.every((x) => !x.clip && x.inside && !/…|\.\.\./.test(x.t)), m);
    h.ck(`4 มีเลขเต็ม ฿1,234,567.89 ในจอ (${k})`, /1,234,567\.89/.test(await h.body()), (await h.body()).match(/฿[\d,.]+/g));
  } })),

  // ═════════ 5 สร้างต่อ หลังไม่รู้ผล ═════════
  ...[["422", { status: 422, code: "action_failed", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง", en: "failed" }], ["outcome", { status: 409, code: "idempotency_outcome_unknown", th: "ไม่ทราบผล", en: "outcome unknown" }], ["500", { status: 500, code: "internal", th: "ขัดข้อง", en: "error" }]].flatMap(([k, rule]) => [["", {}], ["-en", EN]].map(([v, o]) => ({ name: `br1-firm-doubt-${k}${v}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    // A: เซิร์ฟเวอร์ไม่ได้เพิ่ม (ล้มก่อนทำ) · คำตอบนั้นถูกจำไว้กับรหัส
    const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); h.st.rules.push({ re: /^POST \/companies/, how: "err", n: 1, ...rule }); await h.tap("crm.company-new.ask-new", 2200); const e1 = await h.text("crm.company-new.ask-error"); await h.shot();
    h.ck(`5 ${k}: ครั้งแรกไม่รู้ผล = ข้อความ ยังไม่รู้ (ไม่บอกว่าไม่ได้บันทึก) ${v}`, (v ? UNSURE_EN : UNSURE_TH).test(e1 ?? "") || (k === "500" && !!e1), e1);
    const s0 = h.sent().length; await h.tap("crm.company-new.ask-new", 2200); const s = h.sent().slice(s0), tx = await h.text("crm.company-new.ask"), still = await h.has("crm.company-new.sheet"); await h.shot(`br1-firm-doubt-${k}-2${v}`);
    h.ck(`5 ${k}: "สร้างต่อ" ครั้งที่สอง = ดูรายชื่อก่อน (force:false) ไม่เพิ่มเอง ${v}`, s.length === 1 && s[0].body.force === false && h.w.b.firms.length === n0 && still, { s, firms: h.w.b.firms.length - n0, tx });
    h.ck(`5 ${k}: มีข้อความว่าอาจเพิ่มไปแล้ว ${v}`, /ไม่รู้ว่าเพิ่มสำเร็จไหม|do not know|not sure|may have|already/i.test(tx ?? ""), tx);
    await h.tap("crm.company-new.ask-new", 2200); const s2 = h.sent().slice(s0 + 1);
    h.ck(`5 ${k}: เห็นรายชื่อแล้วกดอีก = เพิ่มจริง force:true → ได้บริษัทใหม่เพียงหนึ่งบริษัท ${v}`, s2.length === 1 && s2[0].body.force === true && h.w.b.firms.length === n0 + 1 && !(await h.has("crm.company-new.sheet")), { s2, firms: h.w.b.firms.length - n0 }); await h.shot(`br1-firm-doubt-${k}-done${v}`);
  } }))),
  // B: เซิร์ฟเวอร์เพิ่มไปแล้วแต่ตอบ 422 กลาง → ครั้งถัดไปเห็นของที่เพิ่ม · เปิดดู = ไม่ซ้ำ
  { name: "br1-firm-doubt-created", route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300);
    h.st.rules.push({ re: /^POST \/companies/, how: "err", n: 1, ...vague }); h.w.b.firms.push(firm("fnew", "อันดามัน ทัวร์ จำกัด", [0, 0, 0])); // เซิร์ฟเวอร์ทำแล้ว แต่ตอบ 422 กลาง
    await h.tap("crm.company-new.ask-new", 2200); await h.tap("crm.company-new.ask-new", 2200); const ids = await h.ids("crm.company-new.ask."), tx = await h.text("crm.company-new.ask"); await h.shot();
    h.ck("5 เซิร์ฟเวอร์เพิ่มไปแล้ว+ตอบ 422: ครั้งสองเห็นบริษัทที่เพิ่งเพิ่มในรายชื่อ + ข้อความอาจเพิ่มไปแล้ว", /อันดามัน ทัวร์ จำกัด/.test(tx ?? "") && /ไม่รู้ว่าเพิ่มสำเร็จไหม/.test(tx ?? "") && h.w.b.firms.length === n0 + 1, { ids, tx });
    const target = ids.find((x) => /ask\.\d+$/.test(x) && true); const rows = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.company-new.ask."]')].map((e) => [e.getAttribute("data-testid"), e.innerText.replace(/\n+/g, " | ")])); const idx = rows.find(([, x]) => /อันดามัน ทัวร์ จำกัด/.test(x))?.[0];
    if (idx) { await h.tap(idx, 1800); h.ck("5 เปิดดูบริษัทที่เพิ่งเพิ่ม: ไปจอบริษัท ไม่มีบริษัทเพิ่ม (รวม n0+1)", h.w.b.firms.length === n0 + 1 && /\/co\//.test(h.url()), { url: h.url(), rows }); } else h.ck("5 พบแถวบริษัทที่เพิ่งเพิ่ม", false, rows);
  } },
  // โหลดต่อของขั้น: กระดานโหลดใหม่ก่อนคำตอบหน้าต่อมา → ไม่มีดีลซ้ำสองขั้น
  { name: "br1-more-race", route: DL, ready: "crm.deals.card.v1", setup: NEW((w, b) => { MANY(w); w.deals.d1 = { ...w.deals.v1, id: "d1", title: "ดีลขั้นสอง", stageId: "s2", history: [], lines: [] }; }), run: async (h) => {
    h.st.rules.push({ re: /^GET \/deals\?/, how: "hold", early: true, n: 1 });
    for (let i = 0; i < 14 && h.gets(/^\/deals\?/).length === 0; i++) { await h.page.evaluate((s) => { const e = document.querySelector(s); e.scrollTop = e.scrollHeight; }, sel("crm.deals.stage.0")); await h.sleep(350); }
    h.ck("5 โหลดต่อ: คำขอหน้าถัดไปถูกส่งและค้างอยู่", h.gets(/^\/deals\?/).length === 1 && h.st.held.length === 1, h.gets(/^\/deals\?/).map((x) => x.q));
    // ระหว่างค้าง: คนอื่นย้ายดีลในหน้าที่กำลังมา (v61) ไปขั้นสอง → ผู้ใช้ลากอีกใบ → กระดานโหลดใหม่
    h.w.deals.v61.stageId = "s2"; const nb0 = h.gets(/^\/deals\/board/).length;
    await h.page.evaluate((x) => { document.querySelector(x).scrollTop = 0; }, sel("crm.deals.stage.0")); await h.sleep(500);
    const up = await drag(h, "crm.deals.card.v1", "crm.deals.card.d1"); await h.sleep(1500);
    h.ck("5 ลากย้ายระหว่างหน้าต่อค้าง: ส่งคำสั่งย้ายแล้ว กระดานโหลดใหม่ (≥1 ครั้ง)", up && h.sent().length >= 1 && h.gets(/^\/deals\/board/).length > nb0, { up, sent: h.sent(), board: h.gets(/^\/deals\/board/).length - nb0 });
    h.release(); await h.sleep(2500);
    const cards = await h.ids("crm.deals.card."), count = (id) => cards.filter((x) => x === `crm.deals.card.${id}`).length;
    const where = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid="crm.deals.card.v61"]')].map((e) => { const st = e.closest('[data-testid^="crm.deals.stage."]'); return st?.getAttribute("data-testid"); }));
    h.ck("5 โหลดต่อ+กระดานโหลดใหม่ก่อนคำตอบ: ดีล v61 ขึ้นครั้งเดียว ไม่ซ้ำสองขั้น", where.length <= 1 && new Set(cards).size === cards.length, { where, dup: cards.length - new Set(cards).size, v61: count("v61") }); await h.shot();
    // v61 ต้องไปอยู่ขั้นสอง (ชุดใหม่) ไม่ใช่ขั้นแรก
    const inStage1 = await h.page.evaluate(() => !!document.querySelector('[data-testid="crm.deals.stage.1"] [data-testid="crm.deals.card.v61"]')); h.ck("5 v61 (ถูกย้ายไปขั้นสอง) ไม่ปรากฏในขั้นแรกจากหน้าเก่า", !(await h.page.evaluate(() => !!document.querySelector('[data-testid="crm.deals.stage.0"] [data-testid="crm.deals.card.v61"]'))), { inStage1 });
  } },

  // ═════════ 6 ไม่รู้ผลของ ลากย้ายขั้น / ติ๊กงาน ═════════
  ...[["422", vague], ["500", { status: 500, code: "internal", th: "ขัดข้อง", en: "error" }]].flatMap(([k, rule]) => [["", {}], ["-en", EN]].map(([v, o]) => ({ name: `br1-unsure-move-${k}${v}`, ...o, size: { w: 1024, h: 768, dsf: 1.5 }, route: DL, ready: "crm.deals.card.n1", setup: NEW(), run: async (h) => {
    h.st.rules.push({ re: /^(POST|PUT|PATCH) \/deals\//, how: "err", n: 1, ...rule }); await drag(h, "crm.deals.card.n1", "crm.deals.card.d1"); await h.sleep(800); const bar = (await h.text("crm.deals.error")) ?? (await h.text("crm.deals.toast")); await h.shot(); const n = h.sent().length;
    h.ck(`6 ลากย้าย ${k} ข้อความกลาง: "ยังไม่รู้ว่าบันทึกสำเร็จไหม" (ไม่ใช่ข้อความขัดข้องดิบ) ${v}`, (v ? UNSURE_EN : UNSURE_TH).test(bar ?? ""), bar);
    await h.sleep(9000); h.ck(`6 ไม่ส่งซ้ำเอง (รอ 9 วิ) ${v}`, h.sent().length === n && n === 1, h.sent());
  } }))),
  ...[["422", vague], ["500", { status: 500, code: "internal", th: "ขัดข้อง", en: "error" }]].map(([k, rule]) => ({ name: `br1-unsure-tick-${k}`, role: "STAFF", route: TD, ready: "crm.today.task.o2", setup: NEW(), run: async (h) => {
    h.st.rules.push({ re: /\/complete$/, how: "err", n: 1, ...rule }); await h.tap("crm.today.tick.o2"); await h.sleep(7500); const bar = (await h.text("crm.today.error")) ?? (await h.text("crm.today.toast")); await h.shot();
    h.ck(`6 ติ๊กงานวันนี้ ${k} ข้อความกลาง: ยังไม่รู้ว่าบันทึกสำเร็จไหม`, UNSURE_TH.test(bar ?? ""), bar); const n = h.sent().length; await h.sleep(8000); h.ck(`6 ติ๊กงาน ${k}: ไม่ส่งซ้ำเอง`, h.sent().length === n && n === 1, h.sent());
  } })),
  { name: "br1-unsure-late-move", route: DL, ready: "crm.deals.card.n1", size: { w: 1024, h: 768, dsf: 1.5 }, setup: NEW(), run: async (h) => {
    // ย้ายค้าง → ออกจากจอ → ตอบ 422 ข้อความกลางหลังออกไปแล้ว
    h.st.rules.push({ re: /^(POST|PUT|PATCH) \/deals\//, how: "hold", n: 1, ...vague }); await drag(h, "crm.deals.card.n1", "crm.deals.card.d1"); const held = h.st.held.length;
    await h.tap("crm.deals.card.d1", 1500); const u = h.url(); h.release(); await h.sleep(2500); const body = await h.body(); await h.shot();
    h.ck("6 ย้ายค้าง→ออกจากจอ→422 ข้อความกลาง: ถ้ามีข้อความ = บอกว่ายังไม่รู้ว่าย้ายแล้วหรือไม่", held === 1 && (UNSURE_TH.test(body) || !/ย้ายไป/.test(body)), { held, u, หา: body.match(/ยังไม่รู้ว่า[^|]{0,80}/)?.[0] ?? null });
  } },
];
