// agent-secrets.ts — รหัสที่ "ใครถือก็ใช้ได้" ไม่ออกในคำตอบของเครื่องมือ AI (รอบ 17)
//
// โค้ด voucher = แบบปิดบัง (ตัวเดียวกับทางแอป) · รหัสรับของรางวัล = ไม่ส่งเลย (6 ตัว ปิดบังหัวท้ายแล้วเดาที่เหลือได้)
// AI ทำงานต่อด้วย `id` ของใบอยู่แล้ว (`voucherIds` ของ wallet.quote · `redemptionId` ของการส่งมอบ) จึงไม่ต้องใช้รหัส
// 🔴 ผูกที่ `defineMemberOp` ⇒ ปิดที่ตัวคำสั่ง ทุกทางที่ผู้เรียกเป็น AI (`isAgentActor`) · แอป · คีย์ API ของร้าน · ลูกค้าเอง · คนกดยืนยัน = เท่าเดิม
//    คำสั่งอ่านใหม่ต้องอยู่ในตารางตัวปิด หรือใน `AGENT_CLEARED_OPS` ท้ายไฟล์ — ไม่อยู่ทั้งสองที่ = ข้อสอบ AS.22 แดง (scripts/qc-member-r17-unit.mts)
// ไม่ปิด: โค้ดคูปองทั่วไปของร้าน (ใครพิมพ์ก็ใช้ได้อยู่แล้ว และ `wallet.quote` รับเป็นโค้ด) · รหัสสมาชิก · โค้ดแนะนำเพื่อน

import { maskExternalId } from "./serialize";

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
const each = (v: unknown, f: (r: Row) => Row): unknown => (Array.isArray(v) ? v.map((x) => (isRow(x) ? f(x) : x)) : v);
const maskCode = (r: Row): Row => (typeof r.code === "string" ? { ...r, code: maskExternalId(r.code) } : r);
const dropPickup = (r: Row): Row => ({ ...r, ...("code" in r ? { code: null } : {}), ...("qrCode" in r ? { qrCode: null } : {}) });

/**
 * โค้ดจริงที่อยู่ในข้อความ — รูปตรงกับตัวออกโค้ด ไม่งั้นคำธรรมดา ("V-NECK" · "SC-2000") ถูกปิดไปด้วย:
 *   voucher `V-` + 6 ตัว (ชนกันหลายรอบ = 10) จากชุดที่ไม่มี I O 0 1 (`voucher/service.ts` nextCode) · บัตรกำนัล `GC-` และเครดิตร้าน `SC-` + เลข 8 หลัก (`giftcard/service.ts`)
 * 🔴 แก้รูปโค้ดที่ตัวออก = ต้องแก้ที่นี่ด้วย · คำอังกฤษ 6 ตัวพอดีหลัง `V-` แยกจากโค้ดไม่ได้ ⇒ ปิด
 */
export const CODE_IN_TEXT = /\b(?:V-[A-HJ-NP-Z2-9]{6}(?:[A-HJ-NP-Z2-9]{4})?|(?:GC|SC)-\d{8})\b/g;

/** ไทม์ไลน์: รหัสในทุกข้อความทุกชั้น + `data.code`/`data.number` ของแถว voucher/บัตร (รูปอื่นก็ปิด) */
function maskTexts(v: unknown, known: readonly string[] = []): unknown {
  if (typeof v === "string") return known.reduce((t, c) => t.replaceAll(c, maskExternalId(c)), v).replace(CODE_IN_TEXT, maskExternalId);
  if (Array.isArray(v)) return v.map((x) => maskTexts(x, known));
  if (!isRow(v)) return v;
  const own = (v.module === "voucher" || v.module === "giftcard") && isRow(v.data) ? [v.data.code, v.data.number].filter((c): c is string => typeof c === "string" && c.length >= 4) : [];
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, maskTexts(x, own.length ? own : known)]));
}

const items = (f: (r: Row) => Row) => (d: unknown): unknown => (isRow(d) ? { ...d, items: each(d.items, f) } : d);

/** บัตรกำนัล: เลขเต็ม → เลขปิดบังที่อยู่ในแถวเดียวกัน · เหตุผลที่คนพิมพ์ (`preReg.reason`) อาจมีเลขบัตร */
const maskCard = (r: Row): Row => ({ ...(maskTexts(r) as Row), number: r.numberMasked ?? null });
const texts = (d: unknown): unknown => maskTexts(d);

const FOR_AGENT: Readonly<Record<string, (data: unknown) => unknown>> = {
  "wallet.get": (d) => (isRow(d) ? { ...d, vouchers: each(d.vouchers, maskCode), rewardsPending: each(d.rewardsPending, dropPickup) } : d),
  "vouchers.list": items(maskCode),
  "vouchers.forMember": items(maskCode),
  "vouchers.validate": (d) => (isRow(d) ? maskCode(d) : d),
  "rewards.redemptions.list": items(dropPickup),
  "coupons.list": items((r) => (r.perMemberCode === true ? maskCode(r) : r)),
  "giftcards.list": (d) => (isRow(d) ? { ...d, rows: each(d.rows, maskCard) } : d),
  "wallet.quote": texts, // voucher ที่แบบไม่มีชื่อ ใช้โค้ดเป็นป้าย
  "points.ledger": texts, // เหตุผลที่พนักงานพิมพ์
  "members.get": texts,
  "members.duplicates.compare": texts, // โปรไฟล์เต็มของสองคน รวมไทม์ไลน์
  "members.activity": texts,
  "members.history": texts,
  "members.summary": texts,
};
export const AGENT_SECRET_OPS: readonly string[] = Object.keys(FOR_AGENT);

/**
 * คำสั่งอ่านที่ไล่คำตอบแล้วไม่คืนโค้ด voucher · เลขบัตรเต็ม · รหัสรับของ · โค้ดคูปองเฉพาะคน (ไล่ถึงบริการปลายทาง 27 ธ.ค.)
 * 🔴 เพิ่มชื่อที่นี่หลังเปิดดูคำตอบจริงเท่านั้น · คำสั่งที่คืนไทม์ไลน์หรือโปรไฟล์เต็มของสมาชิก = ใส่ตารางตัวปิด
 */
export const AGENT_CLEARED_OPS: readonly { why: string; ops: readonly string[] }[] = [
  { why: "ข้อมูลระบบ สาขา ช่องทาง ฟิลด์ — ไม่มีของลูกค้า", ops: ["ping", "channels.list", "units.mine", "fields.layout", "members.import.status"] },
  { why: "รายชื่อ/การ์ดย่อของสมาชิก: จำนวนแต้ม ระดับ ติดต่อ — ไม่มีรายใบของสิทธิ์และไม่มีไทม์ไลน์", ops: ["members.list", "members.search", "members.brief", "members.identities.list", "members.duplicates.list", "segments.members", "segments.count"] },
  { why: "คำแนะนำประกอบจากจำนวนและยอด — ไม่อ้างโค้ดของใบ", ops: ["members.recommendOffer"] },
  { why: "ความยินยอม นโยบาย บันทึกการเข้าถึง — ชื่อเอกสาร/ฟิลด์ ไม่มีของมีมูลค่า", ops: ["consents.get", "privacy.policies.list", "privacy.sensitive.list", "privacy.hrPositions", "privacy.accessLog", "privacy.requests.list"] },
  { why: "ลิงก์สมัครสมาชิก: รหัสในลิงก์เป็นของสาธารณะ", ops: ["sources.links.list", "sources.report"] },
  { why: "ระดับสมาชิก: เกณฑ์ ยอด ประวัติการเลื่อน", ops: ["tiers.list", "tiers.rules.get", "tiers.rules.dryRun", "tiers.evaluate", "tiers.history"] },
  { why: "แต้มเป็นตัวเลขและวันหมดอายุ (รายการพร้อมเหตุผลอยู่ที่ points.ledger ในตารางตัวปิด)", ops: ["points.balance", "points.quoteEarn", "points.quoteBurn", "points.expiring", "points.rules.list", "points.settings.get"] },
  { why: "ใบสะสมตราและแคตตาล็อก: กติกาและจำนวนตรา — ไม่มีใบที่ออกให้คน", ops: ["stamps.cards.list", "stamps.progress", "stamps.stats", "rewards.list", "vouchers.templates.list"] },
  { why: "ผู้เรียกต้องส่งรหัสครบมาเอง: คำตอบไม่มีรหัส หรือทวนตัวที่ส่งมา", ops: ["rewards.redemptions.lookup", "coupons.validate", "giftcards.balance"] },
  { why: "บัตรกำนัล: เลขปิดบังอยู่แล้ว / ค่าตั้ง", ops: ["giftcards.postings.pending", "giftcards.settings.get"] },
  { why: "กลุ่มเป้าหมาย: เงื่อนไขที่บันทึกไว้", ops: ["segments.fields", "segments.list", "segments.get"] },
  { why: "แคมเปญ: เนื้อหาและตัวเลขผล · `couponCode` = โค้ดที่ร้านเลือกแจกทั้งกลุ่ม ไม่มีโค้ดของผู้รับ", ops: ["campaigns.list", "campaigns.get", "campaigns.preview", "campaigns.stats"] },
  { why: "journey: ขั้นตอน ตัวเลขผล และชื่อขั้นล่าสุดของคน (`computeStats` ไม่ส่ง note ที่มีโค้ด)", ops: ["journeys.list", "journeys.presets", "journeys.get", "journeys.stats", "journeys.runs"] },
  { why: "รีวิว: ข้อความลูกค้า คะแนน ค่าตั้ง (token ของลิงก์ไม่อยู่ในคำตอบ)", ops: ["reviews.list", "reviews.summary", "reviews.stats", "reviews.settings.get", "reviews.get"] },
  { why: "แนะนำเพื่อน: รางวัลอ้างด้วย id ของใบ และป้ายมูลค่า", ops: ["referrals.program.get", "referrals.list", "referrals.leaderboard", "referrals.stats"] },
  { why: "แจ้งเตือน: ข้อความตั้งต้นและจำนวน — ไม่มีข้อความที่ส่งถึงคน", ops: ["notifications.templates.list", "notifications.stats"] },
  { why: "รายงานเป็นยอดรวม", ops: ["reports.overview", "reports.rfm", "reports.tiers", "reports.points", "reports.promotions", "reports.sources", "reports.cohort", "reports.export"] },
  { why: "ค่าตั้ง คีย์ และปลายทาง webhook: คีย์เห็นแค่คำนำหน้า ไม่มี secret", ops: ["settings.get", "settings.visibility.get", "apikeys.list", "webhooks.list", "webhooks.deliveries"] },
  { why: "ลูกค้าเรียกด้วยตัวเองหรือหน้าสาธารณะเท่านั้น — AI เรียกเลนลูกค้าไม่ได้ (`selfId` ปฏิเสธ)", ops: ["me.get", "me.card", "me.wallet", "me.vouchers", "me.stamps", "me.giftcards", "me.referral", "me.history", "join.form"] },
];

/** ตัวปิดของคำสั่งนี้ (ไม่มี = คำตอบไม่มีรหัสลับ) */
export const agentSecretsOf = (opId: string): ((data: unknown) => unknown) | undefined => (Object.hasOwn(FOR_AGENT, opId) ? FOR_AGENT[opId] : undefined);
