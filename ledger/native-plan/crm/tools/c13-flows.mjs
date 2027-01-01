// ฉากของ C13/CM-2 แถวสมาชิกบนจอลูกค้า (ข้อมูลจำลองล้วน) — SCENES=c13 ผ่าน shoot-crm-c5.mjs · ภาพ c13-shots/c13-*
//   แบบ: mockups/c13/c13-contact-member-alt.png (แถวแรกในการ์ดเบอร์โทร/อีเมล/ผู้ดูแล)
import { C, CR, CU as CUS, N, TAB, NEW, OLD } from "./b-flows.mjs";

const ROW = "crm.contact.member", DOT = `${ROW}.dot`;
const FULL = { customerId: "cm1", systemId: "mem1", memberCode: "M-00421", name: "คุณมานพ ศรีสุข", tierName: "Gold", tierColor: "AMBER", points: 1250, status: "ACTIVE", phoneMasked: "081-xxx-5678" };
/** ก้อนของเซิร์ฟเวอร์วันนี้ (ก่อน CM-1) */
const { points: _p, tierColor: _t, status: _s, ...TODAY } = FULL;
const GONE_OLD = { customerId: "cm1", systemId: null, memberCode: null, name: null, tierName: null, phoneMasked: null };
const DARK_EN = { dark: true, lang: "en" };
const mem = (member) => NEW((w, b) => { b.member = member; });

/** รูปของแถว: ตำแหน่งเทียบแถวเบอร์ · มีลูกศร · ความกว้างล้นไหม */
const look = (h) => h.page.evaluate((row, dot) => {
  const q = (id) => document.querySelector(`[data-testid="${id}"]`), e = q(row), ph = q("crm.contact.phone"), d = q(dot);
  if (!e) return { row: null, phoneBorder: getComputedStyle(ph).borderTopWidth, phoneIsFirst: ph.parentElement.firstElementChild === ph };
  const b = e.getBoundingClientRect(), p = ph.getBoundingClientRect();
  const P = ["points", "code", "gone"].map((k) => q(`${row}.${k}`)).filter(Boolean), T = ["tier", "held"].map((k) => q(`${row}.${k}`)).filter(Boolean), mid = e.children[1].getBoundingClientRect();
  // ฉากชื่อระดับยาวต้องวัดได้ว่าถูกตัด (ยืนยันว่าตัววัดจับได้จริง)
  // ตัดด้วย … หรือล้นกรอบ = ตัด (innerText ได้ข้อความเต็มเสมอ จึงต้องวัดกล่อง) · ระดับวัดแยก (ชื่อยาวตัดได้)
  const isCut = (x) => x.scrollWidth > x.clientWidth || x.getBoundingClientRect().right > mid.right + 0.5 || x.getBoundingClientRect().left < mid.left - 0.5;
  return { row: [e.children[0].innerText, T.map((x) => x.innerText).join(" "), P.map((x) => x.innerText).join(" · ")].filter(Boolean).join(" | "), cut: [...P, ...T.slice(1)].filter(isCut).map((x) => x.innerText), tierCut: isCut(T[0]), lines: new Set(P.map((x) => Math.round(x.getBoundingClientRect().top))).size, label: e.getAttribute("aria-label"), role: e.getAttribute("role"), sameCard: e.parentElement === ph.parentElement, first: e.parentElement.firstElementChild === e, above: Math.abs(b.bottom - p.top) <= 1, h: Math.round(b.height), arrow: [...e.children].length === 3, dot: d ? getComputedStyle(d).backgroundColor : null, over: [...e.querySelectorAll("*")].some((x) => x.getBoundingClientRect().right > b.right + 0.5), wide: document.documentElement.scrollWidth > innerWidth };
}, ROW, DOT);

// ═════════ หน้าตา ═════════
const good = (h, v, o) => h.ck(`แถวสมาชิก: ${o.row} · แถวแรกในการ์ดเดียวกับเบอร์ · มีลูกศร · ไม่ล้น`, v.row === o.row && v.sameCard && v.first && v.above && v.arrow && v.role === "button" && !v.over && !v.wide && v.cut.length === 0 && v.tierCut === !!o.longTier && v.h === (o.h ?? 64) && (o.dot === ANY ? !!v.dot && v.dot !== GOLD : v.dot === o.dot), v);
const GOLD = "rgb(224, 138, 43)", ANY = "ตามธีมมืด"; // AMBER ของธีมสว่าง
const shown = (name, member, row, dot, { h: tall, longTier, ...o } = {}) => ({ name, route: C(), ready: CR, setup: mem(member), ...o, run: async (h) => { await h.wait(ROW); await h.sleep(800); await h.shot(); good(h, await look(h), { row, dot, h: tall, longTier }); } });
const WIDE = { ...FULL, tierName: "แพลทินัม เอ็กซ์คลูซีฟ สำหรับนักดำน้ำตัวยง", memberCode: "SDC-2569-000000421", points: 1234567 };
/** ค่าปกติของร้านจริงบนจอแคบ: รหัส 6 ตัว (member/service.ts randCode) × แต้ม 4 · 6 · 7 หลัก × สองภาษา */
const TWO = new Set(["360-4", "360-4-en", "360-6", "360-6-en", "360-7", "360-7-en", "375-4-en", "375-6", "375-6-en", "375-7", "375-7-en", "390-6-en", "390-7", "390-7-en"]); // รหัสขึ้นบรรทัดใหม่
const NORMAL = [[360, 740], [375, 812], [390, 844]].flatMap(([w, ht]) => [1250, 123456, 1234567].flatMap((points) => [["", "แต้ม", "สมาชิก"], ["-en", "points", "Member"]].map(([l, u, head]) => {
  const n = points.toLocaleString("en-US");
  return shown(`c13-normal-${w}-${String(points).length}${l}`, { ...FULL, memberCode: "HK7M2Q", points }, `${head} | Gold | ${n} ${u} · HK7M2Q`, GOLD, { size: { w, h: ht, dsf: 2 }, h: TWO.has(`${w}-${String(points).length}${l}`) ? 80 : 64, ...(l ? { lang: "en" } : {}) });
})));
const looks = [
  shown("c13-member", FULL, "สมาชิก | Gold | 1,250 แต้ม · M-00421", GOLD),
  shown("c13-member-dark", FULL, "สมาชิก | Gold | 1,250 แต้ม · M-00421", ANY, { dark: true }),
  shown("c13-member-dark-en", FULL, "Member | Gold | 1,250 points · M-00421", ANY, DARK_EN),
  shown("c13-member-en", FULL, "Member | Gold | 1,250 points · M-00421", GOLD, { lang: "en" }),
  shown("c13-member-today-server", TODAY, "สมาชิก | Gold | M-00421", null),
  shown("c13-member-bad-color", { ...FULL, tierColor: "#C9951A" }, "สมาชิก | Gold | 1,250 แต้ม · M-00421", null),
shown("c13-member-suspended", { ...FULL, status: "SUSPENDED" }, "สมาชิก | Gold · ระงับ | 1,250 แต้ม · M-00421", GOLD),
  shown("c13-member-suspended-long-360", { ...WIDE, status: "SUSPENDED" }, `สมาชิก | ${WIDE.tierName} · ระงับ | 1,234,567 แต้ม · SDC-2569-000000421`, GOLD, { size: N, longTier: true, h: 100 }),
  shown("c13-member-suspended-en", { ...FULL, tierColor: "PURPLE", status: "SUSPENDED" }, "Member | Gold · Suspended | 1,250 points · M-00421", "rgb(138, 91, 214)", { lang: "en" }),
  shown("c13-member-no-tier", { ...FULL, tierName: null, tierColor: null, points: 0 }, "สมาชิก | ยังไม่มีระดับ | 0 แต้ม · M-00421", null),
  shown("c13-member-long-360", WIDE, `สมาชิก | ${WIDE.tierName} | 1,234,567 แต้ม · SDC-2569-000000421`, GOLD, { size: N, longTier: true, h: 100 }),
  ...NORMAL,
  { name: "c13-member-label", route: C(), ready: CR, setup: mem(FULL), run: async (h) => { const v = await look(h); h.ck("เสียงอ่านหน้าจอ: แถวเดียวครบ", v.label === "สมาชิก Gold 1,250 แต้ม · M-00421", v.label); } },
];

// ═════════ ไม่มีสมาชิก = จอเดิม ═════════
const none = [["null", mem(null)], ["absent", NEW()], ["junk", mem("x")], ["linked-only", NEW((w, b) => { b.member = null; b.linked = true; })], ["old-server", OLD()]].map(([k, setup]) => ({ name: `c13-no-member${k === "null" ? "" : `-${k}`}`, route: C(), ready: CR, setup, run: async (h) => {
  await h.sleep(500); const v = await look(h); if (k === "null") await h.shot();
  h.ck(`ไม่มีสมาชิก (${k}): ไม่มีแถว · แถวเบอร์เป็นแถวแรก ไม่มีเส้นบน`, v.row === null && v.phoneIsFirst && v.phoneBorder === "0px", v);
} }));

const PROFILE = { profile: { id: "cm1", memberCode: "M-00421", name: "คุณมานพ ศรีสุข", phoneMasked: "081-xxx-5678", tier: { id: "g", name: "Gold" }, points: 1250 } };
const memberApi = (m, r, sys, st) => { (st.member ??= []).push(`${m} ${r} ${sys}`); return m === "GET" && r === "/members/cm1" && sys === "mem1" ? PROFILE : r === "/members/cm1/wallet" ? { points: { balance: 1250, expiringSoon: [] } } : null; };

// ═════════ ไม่พบในระบบสมาชิก ═════════
/** สมาชิกที่ปิด/รวมแล้ว (รูปของ CM-1): ยังมี systemId แต่ช่องอื่นว่าง — พบบ่อยกว่าแถวที่ถูกลบจริง */
const CLOSED = { ...GONE_OLD, tierColor: null, points: null, status: null, systemId: "mem1", missing: true }, GONE = { ...CLOSED, systemId: null };
const SIZE = (w, h) => ({ size: { w, h, dsf: 2 } }), EN = { lang: "en" };
const gone = [["", GONE, {}], ["-old", GONE_OLD, {}], ["-dark-en", GONE, DARK_EN], ["-closed", CLOSED, {}], ["-360", CLOSED, SIZE(360, 740)], ["-360-en", CLOSED, { ...EN, ...SIZE(360, 740) }], ["-375-en", CLOSED, { ...EN, ...SIZE(375, 812) }], ["-390-en", CLOSED, EN]].map(([k, member, o]) => ({ name: `c13-member-gone${k}`, route: C(), ready: CR, setup: mem(member), memberApi, ...o, run: async (h) => {
  await h.wait(ROW); await h.sleep(800); await h.shot(); const v = await look(h), u = h.url();
  h.ck("ไม่พบ: ข้อความสองบรรทัดครบไม่ถูกตัด ไม่มีลูกศร ไม่มีจุด ไม่ใช่ปุ่ม", v.row === (o.lang ? "Member | Linked to a member | Member not found" : "สมาชิก | ผูกสมาชิกแล้ว | ไม่พบในระบบสมาชิก") && v.cut.length === 0 && !v.tierCut && v.h === 64 && !v.arrow && !v.dot && v.role !== "button" && v.first && v.sameCard, v);
  await h.poke(ROW); await h.sleep(900); h.ck("ไม่พบ: แตะแล้วไม่ไปไหน", h.url() === u && (await h.has(ROW)) && !h.st.member, h.url());
} }));

// ═════════ แตะแล้วไปหน้าสมาชิก ═════════
const arrived = async (h, shot) => {
  await h.wait("member.detail.menu"); await h.sleep(900); if (shot) await h.shot(shot);
  h.ck("แตะ 1 ครั้ง → /member/cm1?sys=mem1", h.url() === "/member/cm1?sys=mem1", h.url());
  h.ck("หน้าสมาชิกขอข้อมูลคนเดิมจากระบบสมาชิกที่ถูก", h.st.member?.includes("GET /members/cm1 mem1"), h.st.member);
  h.ck("หน้าสมาชิกแสดงคนนั้น", /M-00421/.test(await h.body()) || /คุณมานพ/.test(await h.body()));
};
const back = async (h, want) => { await h.tap("member.detail.back", 1800); const v = { url: h.url(), row: await h.ids(ROW) }; h.ck(`ย้อนกลับ → ${want}`, v.url.startsWith(want) && v.row.length > 0, v); };
/** จำนวนหน้าสมาชิกที่ซ้อนอยู่ (รวมใบที่อยู่ข้างใต้) */
const pages = (h) => h.page.evaluate(() => document.querySelectorAll('[data-testid="member.detail.menu"]').length);
const twice = [["click", (h) => h.poke(ROW, 2)], ["same-tick", (h) => h.page.evaluate((r) => { const e = document.querySelector(`[data-testid="${r}"]`); e.click(); e.click(); }, ROW)]].map(([k, hit]) => ({ name: `c13-double-${k}`, route: C(), ready: CR, setup: mem(FULL), memberApi, run: async (h) => {
  await h.wait(ROW); await h.sleep(800); await hit(h); await h.sleep(900); await arrived(h);
  const n = await pages(h); h.ck("แตะรัวสองครั้ง = หน้าสมาชิกใบเดียว", n === 1, n); await back(h, "/crm/n/c/c1");
  await h.tap(ROW, 900); await h.wait("member.detail.menu"); h.ck("กลับมาแล้วแตะใหม่ยังเปิดได้", h.url() === "/member/cm1?sys=mem1", h.url());
} }));
const opens = [
  ...twice,
  { name: "c13-open", route: C(), ready: CR, setup: mem(FULL), memberApi, run: async (h) => { await h.tap(ROW, 900); await arrived(h, "c13-open-member-page"); await back(h, "/crm/n/c/c1"); } },
  { name: "c13-open-from-list", route: CUS, ready: "crm.customers.person.c1", setup: mem(FULL), memberApi, run: async (h) => { await h.tap("crm.customers.person.c1", 1500); await h.tap(ROW, 900); await arrived(h); await back(h, "/crm/n/c/c1"); } },
  ...[["", {}], ["-dark-en", DARK_EN]].map(([k, o]) => ({ name: `c13-tablet${k}`, route: CUS, size: TAB, ready: "crm.customers.person.c1", setup: mem(FULL), memberApi, ...o, run: async (h) => {
    await h.tap("crm.customers.person.c1", 1500); await h.wait(ROW); await h.sleep(800); await h.shot(); good(h, await look(h), { row: o.lang ? "Member | Gold | 1,250 points · M-00421" : "สมาชิก | Gold | 1,250 แต้ม · M-00421", dot: o.dark ? ANY : GOLD });
    h.ck("แท็บเล็ต: เปิดเป็นแผงขวา ไม่เปลี่ยนหน้า", h.url().startsWith("/crm/n/customers"), h.url());
    if (k) return; await h.tap(ROW, 900); await arrived(h, "c13-tablet-member-page"); await back(h, "/crm/n/customers");
  } })),
];
export const SCENES = [...looks, ...none, ...gone, ...opens];
