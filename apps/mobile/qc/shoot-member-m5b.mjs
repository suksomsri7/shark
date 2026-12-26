// ถ่ายภาพจอสมาชิก native (M5b) บน Expo web — แบบเดียวกับ shoot-kanban-k4.mjs · mock คำขอ shark.in.th ทั้งหมดในเบราว์เซอร์ (ไม่มีข้อมูลจำลองในโค้ดจริง)
// ใช้ (จากรากรีโป):
//   bash scripts/iso.sh env QC_PREPARE=1 node apps/mobile/qc/shoot-member-m5b.mjs                      (export --dev + ถ่ายทุกภาพ)
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=home-phone-light-th node apps/mobile/qc/shoot-member-m5b.mjs
// ภาพแท็บเล็ตไปที่ ledger/native-plan/member/m5-tablet-shots (QC_TAB_OUT)
// ตัวแปร: QC_COPY (ปริยาย /root/qc-shark-mobile-m5b) · QC_OUT (ปริยาย <repo>/ledger/native-plan/member/m5b-shots) · QC_PORT (4743) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_MOBILE = resolve(HERE, "..");
const OUT = resolve(process.env.QC_OUT ?? join(REPO_MOBILE, "../../ledger/native-plan/member/m5b-shots"));
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-m5b";
const BASE_MODULES = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
const PORT = Number(process.env.QC_PORT ?? 4743);
const NOW = "2026-12-24T09:00:00+07:00";
/** ภาพแท็บเล็ตของทั้งสองชุดอยู่ที่เดียว */
const TAB_OUT = resolve(process.env.QC_TAB_OUT ?? join(REPO_MOBILE, "../../ledger/native-plan/member/m5-tablet-shots"));
for (const d of [OUT, TAB_OUT]) mkdirSync(d, { recursive: true });

// ───────── ข้อมูล mock ─────────
// 🔴 รูปเดียวกับคำตอบจริงของทางเข้าแอปทุกช่อง (ชื่อ ชนิด รหัสสถานะ รูป error): src/lib/modules/member/api/{app-loyalty,ops/*}.ts · lib/api/{respond,dispatch,app-gateway}.ts
//    สัญญาเปลี่ยน = แก้ที่นี่ด้วย · วันที่เป็น ISO UTC เหมือน JSON ของเซิร์ฟเวอร์
const SYS = "ms1";
/** เวลาไทย → ISO UTC (รูปที่ JSON ของเซิร์ฟเวอร์ส่ง) */
const iso = (th) => new Date(th.replace(" ", "T") + "+07:00").toISOString();
const TIER = (n) => ({ id: "t" + n, key: n, name: n, color: "AMBER" });
const M = {
  m1: { id: "m1", memberCode: "M-00124", name: "สมหญิง ใจดี", phoneMasked: "081-xxx-4412", tier: TIER("ทอง"), points: 1240, status: "ACTIVE" },
  m2: { id: "m2", memberCode: "M-00131", name: "ธนา วงศ์ทอง", phoneMasked: "089-xxx-0901", tier: TIER("ทั่วไป"), points: 80, status: "ACTIVE" },
  m3: { id: "m3", memberCode: "M-00140", name: "มาลี ศรีสุข", phoneMasked: "086-xxx-7731", tier: TIER("เงิน"), points: 410, status: "ACTIVE" },
};
const CARDS = [{ id: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, pinRequired: false, rewardKind: "REWARD", rewardConfig: {}, active: true, ruleConfig: { allowStaffScan: true } }];
const PROG = [{ cardId: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, stamps: 7, cycle: 1 }];
// เซิร์ฟเวอร์ไม่ส่งโค้ด voucher/คูปองแล้ว · ภาพที่ตั้ง flag `leaky` ใส่โค้ดเข้าไปโดยตั้งใจ เพื่อตรวจว่าจอไม่แสดงแม้หลุดมา
const SECRET_CODES = ["V-SECRET1", "BDAY-SECRET"];
const VOUCHERS = [
  { id: "v1", name: "ส่วนลด 50 บาท", kind: "FIXED", value: 5000, minSatang: 30000, expiresAt: iso("2026-12-31 23:59:00"), status: "ACTIVE" },
  { id: "v2", name: "เค้กวันเกิดฟรี 1 ชิ้น", kind: "FREE_ITEM", value: 0, minSatang: null, expiresAt: iso("2027-01-15 23:59:00"), status: "ACTIVE" },
  { id: "v3", name: "ใบที่ใช้ไปแล้ว", kind: "FIXED", value: 1000, minSatang: null, expiresAt: iso("2027-01-15 23:59:00"), status: "USED" },
  { id: "v4", name: "ใบที่หมดอายุ", kind: "FIXED", value: 1000, minSatang: null, expiresAt: iso("2026-11-15 23:59:00"), status: "EXPIRED" },
];
const COUPONS = [
  { id: "k1", name: "ปีใหม่ลด 15%", type: "PERCENT", percent: 15, valueSatang: null, minSpendSatang: 50000, endAt: iso("2027-01-05 23:59:00") },
  { id: "k2", name: "ลดค่าส่ง 40 บาท", type: "FIXED", percent: null, valueSatang: 4000, minSpendSatang: null, endAt: null },
];
const WALLET = { points: { balance: 1240, expiringSoon: [] }, vouchers: VOUCHERS, coupons: COUPONS, giftCards: [{ id: "g1", numberMasked: "GC-****4821", balanceSatang: 50000, expiresAt: iso("2028-12-24 23:59:00"), status: "ACTIVE" }, { id: "g2", numberMasked: "GC-****0007", balanceSatang: 0, expiresAt: null, status: "DEPLETED" }], rewardsPending: [{ redemptionId: "r1", rewardName: "กาแฟฟรี 1 แก้ว", qrCode: "QR-1001", expiresAt: iso("2026-12-31 18:00:00") }], stamps: PROG.map(({ cardId, name, stamps, slots, cycle }) => ({ cardId, name, stamps, slots, cycle })), tierBenefits: { tier: TIER("ทอง"), discountPct: 5, discountMaxSatang: 0, discountFixedSatang: 0, pointMultiplier: 1.5, priorityBookingDays: 0, noPointExpiry: false, cancelFeeDiscountPct: 0, freeServices: [] } };
const RW = (o) => ({ description: null, pointsCost: 0, stampCardId: null, stampsCost: null, stock: null, active: true, tierDefIds: [], startAt: null, endAt: null, unitIds: [], pickupDays: 14, showToCustomer: true, ...o });
const REWARDS = [
  RW({ id: "w1", name: "แก้วน้ำร้าน", pointsCost: 500, stock: 3, description: "แก้วเก็บความเย็น 500 มล. เลือกสีได้ที่เคาน์เตอร์" }),
  RW({ id: "w2", name: "เสื้อยืดลายพิเศษ", pointsCost: 2000, stock: 10 }),
  RW({ id: "w3", name: "กาแฟฟรี 1 แก้ว", stampCardId: "c1", stampsCost: 5 }),
  RW({ id: "w4", name: "เค้ก 1 ชิ้น", pointsCost: 200, stampCardId: "c1", stampsCost: 9 }),
  RW({ id: "w5", name: "กระเป๋าผ้า", pointsCost: 300, stock: 0 }),
  RW({ id: "w6", name: "ที่นั่งพิเศษงานปีใหม่", pointsCost: 100, tierDefIds: ["tแพลทินัม"] }),
  RW({ id: "w7", name: "ของที่ปิดแล้ว", pointsCost: 1, active: false }),
  RW({ id: "w8", name: "ของที่ซ่อนจากลูกค้า", pointsCost: 1, showToCustomer: false }),
  RW({ id: "w9", name: "ของเฉพาะเชียงใหม่", pointsCost: 50, unitIds: ["u2"] }),
];
const RED = { redemptionId: "r9", qrCode: "aB3_x-Zk91QwErTy", code: "K7M3QX", expiresAt: iso("2027-01-07 09:00:00") };
const GC = { "GC-12344821": { balanceSatang: 50000, status: "ACTIVE", expiresAt: iso("2028-12-24 23:59:00"), reloadable: true }, "GC-55550007": { balanceSatang: 0, status: "EXPIRED", expiresAt: iso("2026-11-01 23:59:00"), reloadable: false } };
const GIFT_PIN = "738105", GIFT_NO = "GC-90417736", NEW_PIN = "264951";
const CARD_NO = { g1: "GC-12344821", g9: GIFT_NO }; // id → เลขเต็ม (รู้เฉพาะเซิร์ฟเวอร์)
const DENY = "บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน";
const REFUSE = {
  points_not_enough: ["แต้มคงเหลือไม่พอ (มี 240 แต้ม ต้องใช้ 500 แต้ม)", "The member does not have enough points for this reward."],
  stamps_not_enough: ["ตราไม่พอสำหรับแลกรางวัลนี้ (มี 3 ตรา ต้องใช้ 5 ตรา) — สะสมเพิ่มก่อนแล้วลองใหม่", "The member does not have enough stamps for this reward."],
  reward_out_of_stock: ["ของรางวัลนี้หมดแล้ว — รอร้านเติมสต็อกใหม่", "This reward is out of stock."],
  reward_monthly_limit: ["ของรางวัลนี้แลกได้ไม่เกิน 1 ชิ้น/คน/เดือน — เดือนนี้แลกครบแล้ว", "The member has already redeemed this reward as often as allowed this month."],
  reward_tier_required: ["สมาชิกคนนี้ยังไม่ถึงระดับที่ของรางวัลนี้กำหนดไว้", "The member's tier is not eligible for this reward."],
  reward_unit_mismatch: ["ของรางวัลนี้รับได้เฉพาะบางสาขา — เลือกสาขาที่ร่วมรายการ", "This reward is not available at this branch."],
  reward_closed: ["ของรางวัลนี้ปิดใช้งานอยู่ — เลือกรายการอื่นแทน", "This reward is not open for redemption right now."],
};
const GIFT_SHOP = { enabled: true, reloadable: true, posReady: true, denominations: [50000, 100000, 200000, 500000], expiryMonths: 24, can: { sell: true, reissuePin: false } };
const PIN_PROBE = "member.sell.new-pin";
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };
const UNITS_ONE = { items: [{ id: "u1", name: "สาขาสยาม" }], total: 1, scoped: false };
const UNITS_MANY = { items: [{ id: "u1", name: "สาขาสยาม" }, { id: "u2", name: "สาขาเชียงใหม่" }], total: 2, scoped: true };
const SYSTEMS = { items: [{ key: "s-ms1", kind: "system", code: "MEMBER", href: `/app/sys/${SYS}`, label: "สมาชิก", badge: 0 }] };

// ───────── จอที่ถ่าย ─────────
// steps: {wait} {tap} {type:[testID,text]} {sleep}
const P = { w: 390, h: 844 }, T = { w: 1180, h: 820 }, PT = { w: 820, h: 1180 };
const mk = (screen, route, steps, o = {}) => ["light", "dark"].filter((m) => !o.only || o.only.includes(m)).flatMap((mode) => [["th"], ...(o.en ? [["en"]] : [])].map(([lang]) => ({ name: `${screen}-${o.tab ? "tablet" : "phone"}-${mode}-${lang}`, route, dark: mode === "dark", lang, tab: !!o.tab, flags: o.flags ?? {}, steps })));
const D = `?sys=${SYS}`;
const RIGHTS = [{ wait: "member.detail.right.v-v1" }, { sleep: 500 }];
const RED_OPEN = [{ wait: "member.detail.redeem" }, { tap: "member.detail.redeem" }, { wait: "member.redeem.item.w1" }, { sleep: 500 }];
const RED_PICK = [...RED_OPEN, { tap: "member.redeem.item.w1" }, { wait: "member.redeem.submit" }, { sleep: 300 }];
const RED_GO = [...RED_PICK, { tap: "member.redeem.submit" }];
const RED_DONE = [...RED_GO, { wait: "member.redeem.qr" }, { sleep: 500 }];
const SELL = `/member/giftcard${D}&customerId=m1&open=sell`;
const SELL_FORM = [{ wait: "member.sell.amount" }, { tap: "member.sell.preset.100000" }, { sleep: 300 }];
const SELL_CONF = [...SELL_FORM, { tap: "member.sell.next" }, { wait: "member.sell.submit" }, { sleep: 300 }];
const SELL_GO = [...SELL_CONF, { tap: "member.sell.submit" }];
const SELL_DONE = [...SELL_GO, { wait: "member.sell.result" }, { sleep: 500 }];
const SELL_LOST = [...SELL_GO, { wait: "member.sell.unsure" }, { tap: "member.sell.recheck" }, { wait: "member.sell.pin-lost" }, { sleep: 500 }];
const G = `/member/giftcard${D}`;
const BAL = [{ wait: "member.gift.number" }, { type: ["member.gift.number", "12344821"] }, { tap: "member.gift.check" }, { wait: "member.gift.card" }, { sleep: 400 }];
const REL_FORM = [...BAL, { tap: "member.gift.reload" }, { wait: "member.reload.amount" }, { type: ["member.reload.amount", "300"] }, { sleep: 300 }];
const REL_GO = [...REL_FORM, { tap: "member.reload.next" }, { wait: "member.reload.submit" }, { tap: "member.reload.submit" }];
const PIN_FORM_0 = [...BAL, { tap: "member.gift.pin" }, { wait: "member.pin.reason" }, { sleep: 300 }];
const PIN_FORM = [...PIN_FORM_0, { tap: "member.pin.quick.lost" }, { sleep: 300 }];
const PIN_GO = [...PIN_FORM, { tap: "member.pin.submit" }];
const PIN_DONE = [...PIN_GO, { wait: "member.pin.result" }, { sleep: 500 }];
const one = (screen, route, steps, flags = {}, o = {}) => ({ name: `${screen}-${o.tab ? "tablet" : "phone"}-light-th`, route, flags, steps, ...o });
const M1 = `/member/m1${D}`;
const TAB = `/member${D}`;
const OPEN = [{ wait: "member.home.recent.m1" }, { tap: "member.home.recent.m1" }, { wait: "member.detail.earn" }, { sleep: 500 }, { absent: ["member.home.new"] }];
const SHOTS = [
  // 1) สิทธิ์ที่ใช้ได้
  ...mk("rights", M1, RIGHTS, { en: true }),
  one("rights-all", M1, [...RIGHTS, { tap: "member.detail.rights-all" }, { sleep: 400 }, { secrets: 1 }], { leaky: 1 }),
  ...mk("right-voucher", M1, [...RIGHTS, { tap: "member.detail.right.v-v1" }, { wait: "member.right.facts" }, { sleep: 400 }, { secrets: 1 }], { only: ["light"], flags: { leaky: 1 } }),
  one("right-coupon", M1, [...RIGHTS, { tap: "member.detail.rights-all" }, { tap: "member.detail.right.c-k1" }, { wait: "member.right.facts" }, { sleep: 400 }, { secrets: 1 }], { leaky: 1 }),
  one("right-gift", M1, [...RIGHTS, { tap: "member.detail.right.g-g1" }, { wait: "member.right.facts" }, { sleep: 400 }, { probe: "member.right.new-pin" }]),
  one("right-gift-pin", M1, [...RIGHTS, { tap: "member.detail.right.g-g1" }, { wait: "member.right.new-pin" }, { sleep: 400 }], { canPin: 1 }),
  one("rights-empty", `/member/m2${D}`, [{ wait: "member.detail.rights-empty" }, { sleep: 400 }]),
  one("rights-fail", M1, [{ wait: "member.detail.rights-fail" }, { sleep: 400 }], { walletFail: 1 }),
  one("detail-noredeem", M1, [...RIGHTS, { probe: "member.detail.redeem" }], { noCan: 1 }),
  one("detail-menu", M1, [...RIGHTS, { tap: "member.detail.menu" }, { sleep: 400 }]),
  // 2) แลกรางวัล
  ...mk("redeem", M1, RED_OPEN, { en: true }),
  ...mk("redeem-confirm", M1, RED_PICK),
  ...mk("redeem-done", M1, RED_DONE, { en: true }),
  one("redeem-stamps-confirm", M1, [...RED_OPEN, { tap: "member.redeem.item.w3" }, { wait: "member.redeem.submit" }, { sleep: 300 }]),
  one("redeem-empty", M1, [{ wait: "member.detail.redeem" }, { tap: "member.detail.redeem" }, { wait: "member.redeem.empty" }, { sleep: 400 }], { noRewards: 1 }),
  one("redeem-loadfail", M1, [{ wait: "member.detail.redeem" }, { tap: "member.detail.redeem" }, { wait: "member.redeem.load-error" }, { sleep: 400 }], { rewardsFail: 1 }),
  one("redeem-units-unset", M1, [...RED_OPEN, { tap: "member.redeem.item.w1" }, { sleep: 400 }], { units: 1 }),
  one("redeem-units", M1, [{ wait: "member.detail.redeem" }, { tap: "member.detail.redeem" }, { tap: "member.redeem.unit.u2" }, { wait: "member.redeem.item.w9" }, { sleep: 400 }], { units: 1 }),
  one("redeem-nopoints", M1, [...RED_GO, { wait: "member.redeem.error" }, { sleep: 800 }], { reject: "points_not_enough" }),
  one("redeem-outofstock", M1, [...RED_GO, { wait: "member.redeem.error" }, { sleep: 800 }], { reject: "reward_out_of_stock" }),
  ...["stamps_not_enough", "reward_monthly_limit", "reward_tier_required", "reward_unit_mismatch", "reward_closed"].flatMap((h) => mk(`redeem-${h.replace(/^reward_|_not_enough$/g, "").replace(/_.*/, "")}`, M1, [...RED_GO, { wait: "member.redeem.error" }, { sleep: 800 }], { only: ["light"], en: h === "reward_monthly_limit", flags: { reject: h } })),
  one("redeem-busy", M1, [...RED_GO, { wait: "member.redeem.unsure" }, { sleep: 1000 }], { busyRedeem: 1 }),
  one("redeem-busy-recheck", M1, [...RED_GO, { wait: "member.redeem.unsure" }, { sleep: 800 }, { tap: "member.redeem.recheck" }, { wait: "member.redeem.qr" }, { sleep: 500 }], { busyRedeem: 1 }),
  one("redeem-nohint", M1, [...RED_GO, { wait: "member.redeem.error" }, { sleep: 800 }], { rejectPlain: 1 }),
  one("redeem-denied", M1, [...RED_GO, { wait: "member.redeem.denied" }, { sleep: 400 }], { redeemDenied: 1 }),
  one("redeem-denied-closed", M1, [...RED_GO, { wait: "member.redeem.denied" }, { tap: "member.redeem.denied-close" }, { sleep: 400 }, { probe: "member.detail.redeem" }], { redeemDenied: 1 }),
  one("redeem-unsure", M1, [...RED_GO, { wait: "member.redeem.unsure" }, { sleep: 1000 }], { lostRedeem: 1 }),
  one("redeem-unsure-recheck", M1, [...RED_GO, { wait: "member.redeem.unsure" }, { sleep: 800 }, { tap: "member.redeem.recheck" }, { wait: "member.redeem.qr" }, { sleep: 500 }], { lostRedeem: 1 }),
  one("redeem-unsure-stuck", M1, [...RED_GO, { wait: "member.redeem.unsure" }, { sleep: 800 }, { tap: "member.redeem.recheck" }, { wait: "member.redeem.unsure.done" }, { sleep: 1000 }], { deadRedeem: 1 }),
  one("redeem-deliver", M1, [...RED_DONE, { tap: "member.redeem.deliver" }, { wait: "member.detail.toast" }, { sleep: 500 }]),
  one("redeem-deliver-unsure", M1, [...RED_DONE, { tap: "member.redeem.deliver" }, { wait: "member.redeem.deliver-unsure" }, { sleep: 400 }], { deadFulfil: 1 }),
  one("redeem-finish", M1, [...RED_DONE, { tap: "member.redeem.finish" }, { wait: "member.detail.toast" }, { sleep: 500 }]),
  // 3) บัตรของขวัญ
  ...mk("gift", G, [{ wait: "member.gift.sell" }, { sleep: 400 }], { en: true }),
  one("home-menu", `/member${D}`, [{ wait: "member.home.recent.m1" }, { tap: "member.home.menu" }, { sleep: 400 }]),
  ...mk("gift-balance", G, BAL),
  one("gift-balance-expired", G, [{ wait: "member.gift.number" }, { type: ["member.gift.number", "gc-55550007"] }, { tap: "member.gift.check" }, { wait: "member.gift.card" }, { sleep: 400 }]),
  one("gift-notfound", G, [{ wait: "member.gift.number" }, { type: ["member.gift.number", "GC-00000000"] }, { tap: "member.gift.check" }, { wait: "member.gift.msg" }, { sleep: 400 }]),
  one("gift-nopos", G, [{ wait: "member.gift.why" }, { sleep: 400 }, { probe: "member.gift.sell" }], { noPos: 1 }),
  one("gift-toomany", G, [{ wait: "member.gift.number" }, { type: ["member.gift.number", "12344821"] }, { tap: "member.gift.check" }, { wait: "member.gift.msg" }, { sleep: 400 }], { tooMany: 1 }),
  one("gift-off", G, [{ wait: "member.gift.why" }, { sleep: 400 }], { giftOff: 1 }),
  one("gift-viewonly", G, [...BAL, { probe: "member.gift.sell" }, { probe: "member.gift.reload" }], { giftViewOnly: 1 }),
  ...mk("sell", SELL, SELL_FORM, { en: true }),
  one("sell-other", SELL, [...SELL_FORM, { tap: "member.sell.who.other" }, { wait: "member.sell.other" }, { type: ["member.sell.other", "น้องฟ้า"] }, { tap: "member.sell.pay.PROMPTPAY" }, { sleep: 300 }]),
  one("sell-walkin", G, [{ wait: "member.gift.sell" }, { tap: "member.gift.sell" }, ...SELL_FORM]),
  one("sell-units-unset", SELL, [...SELL_FORM, { tap: "member.sell.guard" }, { sleep: 400 }], { units: 1 }),
  ...mk("sell-confirm", SELL, SELL_CONF),
  ...mk("sell-done", SELL, SELL_DONE, { en: true }),
  one("sell-done-hold", SELL, [...SELL_DONE, { tapXY: [190, 80] }, { wait: "member.sell.hold" }, { sleep: 400 }]),
  one("sell-closed", SELL, [...SELL_DONE, { tap: "member.sell.close" }, { gone: "member.sell.sheet" }, { sleep: 400 }, { pinGone: 1 }]),
  one("sell-unsure", SELL, [...SELL_GO, { wait: "member.sell.unsure" }, { sleep: 500 }], { lostSell: 1 }),
  one("sell-pinlost", SELL, [...SELL_LOST, { probe: PIN_PROBE }], { lostSell: 1 }),
  ...mk("sell-pinlost-fix", SELL, SELL_LOST, { only: ["light"], en: true, flags: { lostSell: 1, canPin: 1 } }),
  one("sell-pinlost-form", SELL, [...SELL_LOST, { tap: PIN_PROBE }, { wait: "member.pin.submit" }, { sleep: 400 }], { lostSell: 1, canPin: 1 }),
  one("sell-pinlost-cancel", SELL, [...SELL_LOST, { tap: PIN_PROBE }, { tap: "member.pin.cancel" }, { wait: "member.sell.pin-lost" }, { sleep: 400 }], { lostSell: 1, canPin: 1 }),
  one("sell-pinlost-done", SELL, [...SELL_LOST, { tap: PIN_PROBE }, { tap: "member.pin.submit" }, { wait: "member.pin.result" }, { sleep: 500 }], { lostSell: 1, canPin: 1 }),
  one("sell-pinlost-closed", SELL, [...SELL_LOST, { tap: PIN_PROBE }, { tap: "member.pin.submit" }, { wait: "member.pin.result" }, { tap: "member.pin.close" }, { gone: "member.pin.sheet" }, { sleep: 400 }, { probe: "member.sell.sheet" }, { pinGone: 1 }], { lostSell: 1, canPin: 1 }),
  one("sell-unknown", SELL, [...SELL_GO, { wait: "member.sell.unsure" }, { tap: "member.sell.recheck" }, { wait: "member.sell.unsure.done" }, { sleep: 500 }], { unknownSell: 1 }),
  // ออก PIN ใหม่ (ชั้น 4)
  one("gift-balance-pin", G, [...BAL, { wait: "member.gift.pin" }], { canPin: 1 }),
  ...mk("pin-form", G, PIN_FORM, { en: true, flags: { canPin: 1 } }),
  one("pin-short", G, [...PIN_FORM_0, { type: ["member.pin.reason", "หาย"] }, { probe: "member.pin.submit" }], { canPin: 1 }),
  ...mk("pin-done", G, PIN_DONE, { en: true, flags: { canPin: 1 } }),
  one("pin-hold", G, [...PIN_DONE, { tapXY: [190, 80] }, { wait: "member.pin.hold" }, { sleep: 400 }], { canPin: 1 }),
  one("pin-closed", G, [...PIN_DONE, { tap: "member.pin.close" }, { gone: "member.pin.sheet" }, { sleep: 400 }, { pinGone: 1 }], { canPin: 1 }),
  one("pin-from-member", M1, [...RIGHTS, { tap: "member.detail.right.g-g1" }, { tap: "member.right.new-pin" }, { wait: "member.pin.quick.lost" }, { tap: "member.pin.quick.lost" }, { tap: "member.pin.submit" }, { wait: "member.pin.result" }, { sleep: 500 }], { canPin: 1 }),
  one("pin-from-member-closed", M1, [...RIGHTS, { tap: "member.detail.right.g-g1" }, { tap: "member.right.new-pin" }, { wait: "member.pin.quick.lost" }, { tap: "member.pin.quick.lost" }, { tap: "member.pin.submit" }, { wait: "member.pin.result" }, { tap: "member.pin.close" }, { gone: "member.pin.sheet" }, { sleep: 800 }, { pinGone: 1 }], { canPin: 1 }),
  one("pin-notfound", G, [...PIN_GO, { wait: "member.pin.error" }, { sleep: 400 }], { canPin: 1, pinFail: "gone" }),
  one("pin-denied", G, [...PIN_GO, { wait: "member.pin.error" }, { sleep: 400 }], { canPin: 1, pinFail: "denied" }),
  one("pin-frozen", G, [...PIN_GO, { wait: "member.pin.error" }, { sleep: 400 }], { canPin: 1, pinFail: "frozen" }),
  one("pin-unsure", G, [...PIN_GO, { wait: "member.pin.unsure" }, { sleep: 400 }], { canPin: 1, lostPin: 1 }),
  one("pin-unsure-again", G, [...PIN_GO, { wait: "member.pin.unsure" }, { tap: "member.pin.recheck" }, { wait: "member.pin.submit" }, { sleep: 400 }], { canPin: 1, lostPin: 1 }),
  one("pin-unsure-stuck", G, [...PIN_GO, { wait: "member.pin.unsure" }, { tap: "member.pin.recheck" }, { wait: "member.pin.unsure.done" }, { sleep: 400 }], { canPin: 1, deadPin: 1 }),
  one("sell-unsure-stuck", SELL, [...SELL_GO, { wait: "member.sell.unsure" }, { tap: "member.sell.recheck" }, { wait: "member.sell.unsure.done" }, { sleep: 500 }], { deadSell: 1 }),
  one("sell-refused", SELL, [...SELL_GO, { wait: "member.sell.error" }, { sleep: 500 }], { sellRefused: 1 }),
  ...mk("reload", G, REL_FORM, { only: ["light"] }),
  one("reload-confirm", G, [...REL_FORM, { tap: "member.reload.next" }, { wait: "member.reload.submit" }, { sleep: 300 }]),
  one("reload-refused", G, [...REL_GO, { wait: "member.reload.error" }, { sleep: 500 }], { reloadRefused: 1 }),
  one("reload-done", G, [...REL_GO, { wait: "member.gift.toast" }, { sleep: 900 }]),
  one("reload-unsure", G, [...REL_GO, { wait: "member.reload.unsure" }, { sleep: 1000 }], { lostReload: 1 }),
  // แท็บเล็ต
  one("rights", TAB, [...OPEN, ...RIGHTS], {}, { tab: true }),
  one("right-sheet", TAB, [...OPEN, ...RIGHTS, { tap: "member.detail.right.v-v1" }, { wait: "member.right.sheet" }, { overAll: "member.right.sheet" }, { sleep: 400 }], {}, { tab: true }),
  ...[["", {}], ["-port", { size: PT }], ["-dark", { dark: true }], ["-port-dark", { size: PT, dark: true }]].flatMap(([k, o]) => [
    one(`redeem${k}`, TAB, [...OPEN, ...RED_OPEN, { overAll: "member.redeem.sheet" }], {}, { tab: true, ...o }),
    one(`redeem-done${k}`, TAB, [...OPEN, ...RED_DONE], {}, { tab: true, ...o }),
  ]),
  one("redeem-finish", TAB, [...OPEN, ...RED_DONE, { tap: "member.redeem.finish" }, { wait: "member.detail.toast" }, { sleep: 900 }], {}, { tab: true }),
  // รอบ 11: ขายบัตรจากแผงสมาชิก → แผ่นขาย → PIN → ปิด PIN = กลับมาที่แผงคนเดิม (รายชื่อไม่ขยับ)
  ...[["", {}], ["-port-dark", { size: PT, dark: true }]].flatMap(([k, o]) => [
    one(`r11-sell-panel${k}`, TAB, [...OPEN, { mark: "member.home.recent.m2" }, { tap: "member.detail.menu" }, { tap: "member.detail.gift" }, { wait: "member.sell.amount" }, { url: "/member/giftcard" }, { sleep: 400 }, { tap: "member.sell.preset.100000" }, { sleep: 300 }, { tap: "member.sell.next" }, { wait: "member.sell.submit" }, { sleep: 300 }], {}, { tab: true, ...o }),
    one(`r11-sell-pin${k}`, TAB, [...OPEN, { tap: "member.detail.menu" }, { tap: "member.detail.gift" }, ...SELL_DONE, { overAll: "member.sell.sheet" }], {}, { tab: true, ...o }),
    one(`r11-sell-back${k}`, TAB, [...OPEN, { mark: "member.home.recent.m2" }, { tap: "member.detail.menu" }, { tap: "member.detail.gift" }, ...SELL_DONE, { tap: "member.sell.close" }, { gone: "member.sell.sheet" }, { pinGone: true }, { wait: "member.detail.earn" }, { url: "/member" }, { same: "member.home.recent.m2" }, { sleep: 600 }], {}, { tab: true, ...o }),
  ]),
  one("r11-sell-cancel-back", TAB, [...OPEN, { tap: "member.detail.menu" }, { tap: "member.detail.gift" }, { wait: "member.sell.amount" }, { tapXY: [60, 60] }, { gone: "member.sell.sheet" }, { wait: "member.detail.earn" }, { url: "/member" }, { sleep: 500 }], {}, { tab: true }),
  one("r11-sell-phone-back", M1, [{ wait: "member.detail.menu" }, { tap: "member.detail.menu" }, { tap: "member.detail.gift" }, ...SELL_DONE, { tap: "member.sell.close" }, { gone: "member.sell.sheet" }, { pinGone: true }, { wait: "member.detail.earn" }, { url: "/member/m1" }, { sleep: 600 }]),
  one("gift-menu", G, [{ wait: "member.gift.number" }, { tap: "member.gift.menu" }, { sleep: 400 }], {}, { tab: true }),
  one("gift-balance", G, BAL, {}, { tab: true }),
  one("sell-done", SELL, [...SELL_DONE, { overAll: "member.sell.sheet" }], {}, { tab: true }),
  one("sell-closed", SELL, [...SELL_DONE, { tap: "member.sell.close" }, { gone: "member.sell.sheet" }, { pinGone: true }, { sleep: 400 }], {}, { tab: true }),
  one("sell", SELL, [...SELL_FORM, { overAll: "member.sell.sheet" }], {}, { tab: true }),
  one("reload", G, [...REL_FORM, { overAll: "member.reload.sheet" }], {}, { tab: true }),
  one("reload-done", G, [...REL_GO, { wait: "member.gift.toast" }, { sleep: 900 }], {}, { tab: true, size: PT }),
  one("pin", G, [...PIN_FORM, { overAll: "member.pin.sheet" }], { canPin: 1 }, { tab: true }),
  one("pin-done", G, [...PIN_DONE], { canPin: 1 }, { tab: true, size: PT, dark: true }),
  // ข้ามเส้น 700 ขณะมีแผ่น/คำขอค้าง: PIN และผลต้องไม่หาย · แผ่นขายต้องไม่เปิดใหม่เอง
  one("x-pin", G, [...PIN_DONE, { view: P }, { wait: "member.pin.pin" }, { view: T }, { wait: "member.pin.pin" }, { view: P }, { wait: "member.pin.pin" }], { canPin: 1 }, { tab: true }),
  one("x-pin-grow", G, [...PIN_DONE, { view: T }, { wait: "member.pin.pin" }, { sleep: 300 }], { canPin: 1 }),
  one("x-sell", SELL, [...SELL_GO, { view: P }, { absent: ["member.sell.amount", "member.sell.result"] }, { tapXY: [190, 60] }, { wait: "member.sell.pin" }, { sleep: 400 }], { slow: 5000 }, { tab: true }),
  one("x-sell-grow", SELL, [...SELL_GO, { view: T }, { absent: ["member.sell.amount", "member.sell.result"] }, { wait: "member.sell.pin" }, { sleep: 400 }], { slow: 5000 }),
  one("x-sell-closed", SELL, [...SELL_GO, { view: P }, { wait: "member.sell.pin" }, { tap: "member.sell.close" }, { gone: "member.sell.sheet" }, { wait: "member.home.new" }, { sleep: 2000 }, { absent: ["member.sell.sheet"] }, { view: T }, { wait: "member.home.new" }, { sleep: 2000 }, { absent: ["member.sell.sheet"] }, { pinGone: 1 }], { slow: 4000 }, { tab: true }),
  one("x-reload", G, [...REL_GO, { view: P }, { absent: ["member.gift.toast"] }, { wait: "member.gift.toast" }, { inside: "member.gift.toast-close" }, { sleep: 300 }], { slow: 4000 }, { tab: true }),
  one("x-redeem", TAB, [...OPEN, ...RED_GO, { view: P }, { absent: ["member.redeem.qr"] }, { wait: "member.redeem.qr" }, { sleep: 400 }], { slow: 4000 }, { tab: true }),
];
const ONLY = process.env.SHOTS ? new Set(process.env.SHOTS.split(",").map((s) => s.trim())) : null;

const SESSION_WEB = `// QC ONLY PATCH: web export ไม่มี SecureStore → localStorage
const get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));
const set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };
const del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };
export const getToken = () => get("shark_token");
export const setToken = (t: string) => set("shark_token", t);
export const getTenantId = () => get("shark_tenant");
export const setTenantId = (id: string) => set("shark_tenant", id);
export const getCachedBrand = () => get("shark_brand");
export const setCachedBrand = (json: string) => set("shark_brand", json);
export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }
`;

function prepare() {
  const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(BASE_MODULES, join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const acPath = join(COPY, "src/lib/auth-context.tsx");
  const ac = readFileSync(acPath, "utf8");
  if (!ac.includes("__qcRefreshMe")) writeFileSync(acPath, ac.replace("  const value = useMemo(", '  if (typeof window !== "undefined") (window as any).__qcRefreshMe = refreshMe; // QC ONLY PATCH\n  const value = useMemo('));
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
function serve(dir, port) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://x");
      let f = join(dir, decodeURIComponent(u.pathname));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
      res.end(readFileSync(f));
    });
    s.listen(port, "127.0.0.1", () => ok(s));
  });
}

let server = null;
if (process.env.QC_PREPARE === "1") {
  if (process.env.QC_SKIP_EXPORT !== "1") prepare();
  server = await serve(join(COPY, "dist"), PORT);
}
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;
const UDD = `/tmp/chr-m5b-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const size = spec.size ?? (spec.tab ? T : P);
    const flags = spec.flags ?? {};
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: spec.dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], consoleErr = [], calls = [], probes = [];
    const state = { add: {}, seen: {}, n: 0 };
    let curUser = "u1";
    const mem = (id) => (M[id] ? { ...M[id], points: M[id].points + (state.add[id] ?? 0) } : null);
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const send = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) }).catch(() => undefined);
      // slow = งานเขียน/สแกนตอบช้า (มิลลิวินาที) — ไว้ลองย่อจอ/แตะม่านระหว่างรอผล
      const j = (status, body) => (flags.slow && req.method() === "POST" && !u.pathname.endsWith("/quote-earn") ? void setTimeout(() => send(status, body), flags.slow) : send(status, body));
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      if (p === "/api/mobile/me") return j(200, { ...ME, user: { ...ME.user, id: curUser } });
      if (p === "/api/mobile/secretary/systems") return j(200, SYSTEMS);
      const K = "/api/mobile/v1/member";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: "not_found" }); }
      const r = p.slice(K.length), q = u.searchParams;
      const body = m === "POST" ? JSON.parse(req.postData() ?? "{}") : null;
      const hd = req.headers();
      const key = hd["idempotency-key"] ?? null;
      calls.push(`${m} ${r}${body ? " " + JSON.stringify(body).slice(0, 110) : ""}${key ? " key=" + key : ""}`);
      const RID = "req_0123456789abcdef";
      const ok = (data) => j(200, { data, requestId: RID });
      const err = (status, code, th, en, extra = {}) => j(status, { error: { code, message_th: th, message_en: en, ...extra }, requestId: RID });
      const bad = (paths, th = "ข้อมูลที่ส่งมาไม่ถูกต้องตามรูปแบบที่กำหนด", en = "Request payload failed validation.", message = "ไม่ถูกต้อง") => err(422, "validation", th, en, { details: paths.map((p) => ({ path: p, message })) });
      const missing = (th) => err(404, "not_found", th, "The requested resource was not found.");
      const denied = (action) => err(403, "scope_missing", DENY, "Your account does not have the permission required for this operation.", { hint: `ต้องการสิทธิ์ ${action}` });
      const conflict = (th) => err(409, "state_conflict", th, "The record is not in a state that allows this operation."); // ข้อความอังกฤษกลางของเซิร์ฟเวอร์
      // ตรวจรูปคำขอเข้มเหมือนเซิร์ฟเวอร์: header ระบบ · ช่องเกิน = 422 · งานเขียนต้องมีรหัสกันกดซ้ำ (บทเรียนรอบก่อน: mock หลวมทำให้ภาพผ่านทั้งที่คำสั่งจริง 422)
      if (hd["x-shark-system"] !== SYS) return err(403, "system_mismatch", "ระบบที่ระบุใช้กับร้านนี้ไม่ได้", "The requested system is not available in this shop.");
      const extra = (allowed) => Object.keys(body ?? {}).filter((k) => !allowed.includes(k));
      if (m === "POST" && !key) return err(400, "idempotency_required", "คำสั่งที่เปลี่ยนข้อมูลต้องส่งส่วนหัว Idempotency-Key (ค่าที่ไม่ซ้ำต่อ 1 คำสั่ง) เพื่อกันรายการซ้ำ", "Write operations require an Idempotency-Key header with a value unique per logical request.");
      const many = !!flags.units;
      const fail = () => err(503, "upstream_unavailable", "ระบบไม่ว่างชั่วคราว — กรุณาลองใหม่อีกครั้งในอีกสักครู่", "Temporarily unavailable. Please try again shortly.");
      /** งานเขียนที่ฐานสะดุด (`retrySafe`): ส่งรหัสเดิมซ้ำได้ */
      const busyWrite = () => err(503, "upstream_unavailable", "ระบบไม่ว่างชั่วคราว ยังยืนยันผลไม่ได้ — กดตรวจอีกครั้ง", "Temporarily unavailable; the result is not confirmed. Send the same request again with the same Idempotency-Key.");
      const unknown = () => err(409, "idempotency_outcome_unknown", "ระบบสะดุดชั่วคราวระหว่างทำรายการนี้ จึงยืนยันไม่ได้ว่ารายการถูกบันทึกแล้วหรือยัง", "A temporary database or network failure happened while this request was running, so it is unknown whether it took effect.");
      const lost = () => req.abort("failed");
      /** รหัสเดิม+เนื้อเดิม = ผลเดิม (ตัดค่าลับ) · รหัสเดิม+เนื้อใหม่ = 409 */
      const once = (make, secrets = []) => {
        const bj = JSON.stringify(body), prev = state.seen[key];
        if (prev && prev.body !== bj) return { conflict: true };
        if (prev) return { res: { ...prev.res, ...Object.fromEntries(secrets.map((k) => [k, null])) } };
        const res = make();
        state.seen[key] = { body: bj, res };
        return { res };
      };
      const answer = (o) => (o.conflict ? err(409, "idempotency_conflict", "ค่า Idempotency-Key นี้เคยใช้กับคำสั่งอื่นไปแล้ว", "This Idempotency-Key was already used with a different request.") : ok(o.res));
      const money = (b) => Number.isInteger(b.satang) && b.satang > 0 && b.unitId && Array.isArray(b.payMethods) && b.payMethods.every((x) => ["CASH", "TRANSFER", "PROMPTPAY"].includes(x.type) && Object.keys(x).length === 2) && b.payMethods.reduce((n, x) => n + x.amountSatang, 0) === b.satang;
      let x;
      if (r === "/units/mine") return ok(many ? UNITS_MANY : UNITS_ONE);
      if (m === "GET" && r === "/members/brief") return ok({ items: (q.get("ids") ?? "").split(",").map((i) => mem(i)).filter(Boolean), total: 0 });
      if (m === "GET" && r === "/rewards/redemptions") return ok({ items: [], total: 0 });
      if (m === "GET" && (x = /^\/members\/([^/]+)$/.exec(r))) return M[x[1]] ? ok({ profile: mem(x[1]), stats: { points: mem(x[1]).points }, sections: [], identities: [], history: [] }) : missing("ไม่พบสมาชิกคนนี้");
      if (m === "GET" && (x = /^\/members\/([^/]+)\/wallet$/.exec(r))) {
        if (flags.walletFail) return fail();
        const pendingNew = state.redeemed ? [{ redemptionId: "r9", rewardName: "แก้วน้ำร้าน", qrCode: RED.qrCode, expiresAt: RED.expiresAt }] : [];
        const w = x[1] === "m2" ? { ...WALLET, vouchers: [], coupons: [], giftCards: [], rewardsPending: [], stamps: [] } : { ...WALLET, rewardsPending: [...pendingNew, ...WALLET.rewardsPending] };
        if (flags.leaky) (w.vouchers = w.vouchers.map((v) => ({ ...v, code: SECRET_CODES[0] })), w.coupons = w.coupons.map((c) => ({ ...c, code: SECRET_CODES[1] })));
        const can = !flags.noCan;
        return ok({ ...w, can: { redeem: can, sellGiftCard: can }, points: { balance: mem(x[1]).points, expiringSoon: [] }, rewardsPending: w.rewardsPending.map((y) => ({ ...y, qrCode: can ? y.qrCode : null })) });
      }
      if (m === "GET" && /\/stamps$/.test(r)) return ok({ items: PROG, total: 1 });
      if (m === "GET" && r === "/stamps/cards") return ok({ items: CARDS, total: 1 });
      if (m === "GET" && r === "/rewards") return flags.rewardsFail ? fail() : ok({ items: flags.noRewards ? [] : REWARDS, total: flags.noRewards ? 0 : REWARDS.length });
      if (m === "POST" && (x = /^\/members\/([^/]+)\/rewards\/redeem$/.exec(r))) {
        const bad2 = extra(["rewardId", "unitId"]);
        if (bad2.length) return bad(bad2);
        if (many && !body.unitId) return bad(["unitId"], "เลือกสาขาที่แลกก่อน", "Choose which of your branches this belongs to.", "เลือกสาขา");
        if (flags.redeemDenied) return denied("member.loyalty.fulfil");
        if (flags.reject) { if (flags.reject === "points_not_enough") state.add.m1 = -1000; return err(409, "state_conflict", ...REFUSE[flags.reject], { hint: flags.reject }); }
        if (flags.rejectPlain) return bad(["rewardId"], "ของรางวัลนี้แลกไม่ได้ในตอนนี้ — เลือกรายการอื่นแทน");
        if (flags.busyRedeem && !state.lost) { state.lost = 1; return busyWrite(); }
        if (flags.deadRedeem) return lost();
        const o = once(() => { state.add.m1 = (state.add.m1 ?? 0) - 500; state.redeemed = 1; return RED; });
        if (flags.lostRedeem && !state.lost) { state.lost = 1; return lost(); }
        return answer(o);
      }
      if (m === "POST" && (x = /^\/rewards\/redemptions\/([^/]+)\/fulfil$/.exec(r))) {
        const bad2 = extra(["unitId"]);
        if (bad2.length) return bad(bad2);
        if (flags.deadFulfil) return lost();
        state.redeemed = 0;
        return ok({ ok: true });
      }
      if (m === "GET" && r === "/giftcards/settings") return ok({ ...GIFT_SHOP, ...(flags.giftOff ? { enabled: false } : {}), ...(flags.noPos ? { posReady: false } : {}), can: { sell: !flags.giftViewOnly, reissuePin: !!flags.canPin } });
      if (m === "GET" && (x = /^\/giftcards\/([^/]+)\/balance$/.exec(r))) {
        if (flags.tooMany) return err(429, "rate_limited", "ค้นเลขบัตรถี่เกินไป — รออีกประมาณ 40 วินาทีแล้วลองใหม่อีกครั้ง", "Too many gift card lookups. Wait and try again.");
        const no = decodeURIComponent(x[1]), g = GC[no];
        return ok(g ? { numberMasked: `GC-****${no.slice(-4)}`, balanceSatang: g.balanceSatang + (state.gc ?? 0), expiresAt: g.expiresAt, status: g.status, reloadable: g.reloadable } : null);
      }
      if (m === "POST" && r === "/giftcards") {
        const bad2 = extra(["satang", "buyerCustomerId", "recipient", "message", "expiresAt", "payMethods", "unitId"]);
        const rk = Object.keys(body.recipient ?? {});
        if (bad2.length || !money(body) || rk.length !== 1 || !["customerId", "contact", "print"].includes(rk[0])) return bad(bad2.length ? bad2 : ["recipient"]);
        if (flags.sellRefused) return conflict("ยังไม่ได้ผูกระบบขายหน้าร้าน (POS) กับระบบสมาชิก — ผูกก่อนจึงจะรับเงินค่าบัตรได้");
        if (flags.unknownSell) return unknown();
        if (flags.deadSell) return lost();
        const o = once(() => ({ giftCardId: "g9", cardNumber: GIFT_NO, numberMasked: `GC-****${GIFT_NO.slice(-4)}`, pin: GIFT_PIN, expiresAt: iso("2028-12-24 09:00:00") }), ["pin", "cardNumber"]);
        if (flags.lostSell && !state.lost) { state.lost = 1; return lost(); }
        return answer(o);
      }
      if (m === "POST" && (x = /^\/giftcards\/([^/]+)\/reload$/.exec(r))) {
        const bad2 = extra(["satang", "payMethods", "unitId"]);
        if (bad2.length || !money(body)) return bad(bad2.length ? bad2 : ["payMethods"]);
        if (flags.reloadRefused) return conflict("ร้านปิดการเติมเงินเข้าบัตรกำนัลไว้ — เปิดที่หน้าตั้งค่าบัตรกำนัลก่อน");
        const o = once(() => { state.gc = (state.gc ?? 0) + body.satang; return { balanceAfter: 50000 + state.gc }; });
        if (flags.lostReload && !state.lost) { state.lost = 1; return lost(); }
        return answer(o);
      }
      if (m === "POST" && (x = /^\/giftcards\/([^/]+)\/pin\/reissue$/.exec(r))) {
        if (!flags.canPin || flags.pinFail === "denied") return denied("member.giftcard.manage");
        if (body.confirm !== true) return err(409, "confirm_required", "คำสั่งนี้ย้อนกลับยาก — ต้องส่ง confirm: true (ค่าตรรกะ ไม่ใช่ข้อความ) มาด้วย", "This operation is irreversible. Send confirm: true (boolean) to proceed.");
        if (typeof body.reason !== "string" || body.reason.trim().length < 5) return bad(["reason"], "ต้องระบุเหตุผล (reason) อย่างน้อย 5 ตัวอักษร", "A reason of at least 5 characters is required.", "ต้องมีอย่างน้อย 5 ตัวอักษร");
        const bad2 = extra(["confirm", "reason"]);
        if (bad2.length || body.reason.length > 300) return bad(bad2.length ? bad2 : ["reason"]);
        const ref = decodeURIComponent(x[1]), id = CARD_NO[ref] ? ref : Object.keys(CARD_NO).find((k) => CARD_NO[k] === ref);
        if (!id || flags.pinFail === "gone") return missing("ไม่พบบัตรของขวัญนี้ — ตรวจเลขบนบัตรอีกครั้ง");
        if (flags.pinFail === "frozen") return conflict("บัตรใบนี้ถูกระงับอยู่ — ปลดระงับก่อนจึงจะออก PIN ใหม่ได้");
        if (flags.deadPin) return lost();
        const o = once(() => ({ giftCardId: id, cardNumber: CARD_NO[id], numberMasked: `GC-****${CARD_NO[id].slice(-4)}`, pin: NEW_PIN }), ["pin", "cardNumber"]);
        if (flags.lostPin && !state.lost) { state.lost = 1; return lost(); }
        return answer(o);
      }
      unmocked.push(`${m} ${p}`);
      return missing("ไม่พบคำสั่งนี้");
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso, recents) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        localStorage.setItem("lekha_member_recent_u1_t1_ms1", JSON.stringify(recents));
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      spec.dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
      ["m1", "m2", "m3"],
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); if ([GIFT_PIN, NEW_PIN].some((w) => msg.text().includes(w))) errors.push("PIN IN CONSOLE"); });
    await page.goto(BASE + spec.route, { waitUntil: "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(4000);
    for (const st of spec.steps ?? []) {
      try {
        if (st.wait) await page.waitForSelector(`[data-testid="${st.wait}"]`, { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); await page.click(`[data-testid="${st.tap}"]`); await sleep(700); }
        if (st.type) { const el = await page.waitForSelector(`[data-testid="${st.type[0]}"]`, { timeout: 20000 }); await el.click(); await page.keyboard.type(st.type[1], { delay: 30 }); await sleep(400); }
        if (st.sleep) await sleep(st.sleep);
        // รายชื่อต้องอยู่ที่เดิมขนาดเดิม: mark = จำตำแหน่ง · same = ต้องเท่าเดิม · tapFast = กดแล้วถ่ายระหว่างแผงเลื่อน · url = ต้องอยู่หน้านี้
        if (st.mark) globalThis.__marks = { ...(globalThis.__marks ?? {}), [st.mark]: await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }, st.mark) };
        if (st.same) { const now = await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }, st.same); probes.push(`same ${st.same}: ${now} เดิม ${globalThis.__marks?.[st.same]}`); if (JSON.stringify(now) !== JSON.stringify(globalThis.__marks?.[st.same])) throw new Error(`รายชื่อขยับ ${now}`); }
        if (st.tapFast) { await page.click(`[data-testid="${st.tapFast}"]`); await sleep(st.ms ?? 130); }
        if (st.url) { const p = await page.evaluate(() => location.pathname); probes.push(`url ${p}`); if (p !== st.url) throw new Error(`url=${p}`); }
        if (st.probe) probes.push(`${st.probe}: ` + (await page.evaluate((id) => { const e = document.querySelector(`[data-testid="${id}"]`); return e ? `exists disabled=${e.getAttribute("aria-disabled") ?? e.disabled ?? "none"}` : "absent"; }, st.probe)));
        if (st.inside) { const ok = await page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }, st.inside); if (!ok) throw new Error("ล้นขอบจอ"); }
        if (st.absent) { const l = await page.evaluate((ids) => ids.filter((id) => document.querySelector(`[data-testid="${id}"]`)), st.absent); if (l.length) throw new Error(`ยังอยู่: ${l}`); }
        if (st.apart) { const hit = await page.evaluate(([a, b]) => { const [x, y] = [a, b].map((id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect()); return x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; }, st.apart); if (hit) throw new Error("ทับกัน"); }
        // แผ่นอยู่เหนือทั้งจอ: ม่านเต็มจอ (รวมรางซ้าย+แผง) และเป็นของบนสุดที่มุมทุกมุม
        if (st.overAll) { const ok = await page.evaluate((id) => { const d = document.querySelector(`[data-testid="${id}-dim"]`), r = d.getBoundingClientRect(); return r.x === 0 && r.y === 0 && r.width === innerWidth && r.height === innerHeight && [[5, 5], [innerWidth - 5, 5], [5, innerHeight - 5], [innerWidth - 5, innerHeight - 5]].every(([x, y]) => document.elementFromPoint(x, y) === d); }, st.overAll); if (!ok) throw new Error("ม่านไม่คลุมเต็มจอ"); }
        if (st.value) { const v = await page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`).value, st.value[0]); if (v !== st.value[1]) throw new Error(`value=${v}`); }
        if (st.view) { await page.setViewport({ width: st.view.w, height: st.view.h, deviceScaleFactor: 2 }); await sleep(900); }
        if (st.frames) {
          // ตำแหน่งซ้ายของแผงทุกเฟรม 900 ms หลังแตะ: in = เลื่อนเข้าทางเดียวจากขวา · out = เลื่อนออกแล้วหายจากจอ · still = เปลี่ยนคนโดยไม่เลื่อนซ้ำ
          const [id, want] = st.frames;
          const xs = await page.evaluate(async (id2) => { document.querySelector(`[data-testid="${id2}"]`).click(); const out = [], t0 = performance.now(); while (performance.now() - t0 < 900) { await new Promise(requestAnimationFrame); const p2 = document.querySelector('[data-testid="member.panel"]'); out.push(p2 ? Math.round(p2.getBoundingClientRect().x) : null); } return out; }, id);
          const seen = xs.filter((v) => v !== null), n = new Set(seen).size;
          const mono = seen.every((v, i) => !i || (want === "out" ? v >= seen[i - 1] : v <= seen[i - 1]));
          const good = want === "in" ? n >= 6 && mono && seen[0] > seen.at(-1) + 200 : want === "out" ? n >= 5 && mono && xs.at(-1) === null : n === 1;
          probes.push(`panel ${want}: ${n} ตำแหน่ง ${seen[0]}→${seen.at(-1)}`);
          if (!good) throw new Error(`เลื่อนแผงผิด ${JSON.stringify([...new Set(xs)])}`);
        }
        if (st.gone) await page.waitForFunction((id) => !document.querySelector(`[data-testid="${id}"]`), { timeout: 15000 }, st.gone);
        if (st.tapXY) { await page.mouse.click(...st.tapXY); await sleep(500); }
        // โค้ด voucher/คูปองต้องไม่โผล่ในจอแม้เซิร์ฟเวอร์ส่งมา · PIN ต้องไม่เหลือในจอ/ที่เก็บ/ลิงก์หลังปิดแผ่น
        const leak = (words) => page.evaluate((ws) => { const all = [document.body.innerHTML, JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage }), location.href, JSON.stringify(history.state)].join("\n"); return ws.filter((w) => all.includes(w)); }, words);
        if (st.secrets) { const l = await leak(SECRET_CODES); probes.push(`codes-in-page: ${l.length ? l.join(",") : "none"}`); if (l.length) errors.push("LEAK " + l.join(",")); }
        if (st.pinGone) { const l = await leak([GIFT_PIN, NEW_PIN]); probes.push(`pin-after-close: ${l.length ? "FOUND" : "none"}`); if (l.length) errors.push("PIN LEAK"); }
        if (st.switchUser) { curUser = st.switchUser; await page.evaluate(() => window.__qcRefreshMe()); await sleep(800); }
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(800);
    await page.screenshot({ path: join(spec.tab ? TAB_OUT : OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 700).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, probes, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], calls, texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
  rmSync(UDD, { recursive: true, force: true });
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));
