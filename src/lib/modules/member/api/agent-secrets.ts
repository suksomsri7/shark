// agent-secrets.ts — รหัสที่ "ใครถือก็ใช้ได้" ไม่ออกในคำตอบของเครื่องมือ AI (รอบ 17 · 17ค)
//
// โค้ด voucher = แบบปิดบัง (ตัวเดียวกับทางแอป) · รหัสรับของรางวัล = ไม่ส่งเลย (6 ตัว ปิดบังหัวท้ายแล้วเดาที่เหลือได้)
// AI ทำงานต่อด้วย `id` ของใบอยู่แล้ว (`voucherIds` ของ wallet.quote · `redemptionId` ของการส่งมอบ) จึงไม่ต้องใช้รหัส
// 🔴 ผูกที่ `defineMemberOp` ⇒ ปิดที่ตัวคำสั่ง ทุกทางที่ผู้เรียกเป็น AI (`isAgentActor`) · แอป · คีย์ API ของร้าน · ลูกค้าเอง · คนกดยืนยัน = เท่าเดิม
//    คำสั่งอ่านใหม่ต้องอยู่ในตารางตัวปิด หรือใน `AGENT_CLEARED_OPS` ท้ายไฟล์ — ไม่อยู่ทั้งสองที่ = ข้อสอบ AS.22 แดง (scripts/qc-member-r17-unit.mts)
//    คนพิมพ์โค้ดลงช่องไหนก็ได้ (ชื่อ เหตุผล คำตอบรีวิว) ⇒ คำตอบมีข้อความที่คนพิมพ์แม้ช่องเดียว = ใส่ตาราง ไม่ใช่รายชื่อเคลียร์
// ไม่ปิด: โค้ดคูปองทั่วไปของร้าน (ใครพิมพ์ก็ใช้ได้อยู่แล้ว และ `wallet.quote` รับเป็นโค้ด) · รหัสสมาชิก · โค้ดแนะนำเพื่อน

import type { ApiActor } from "@/lib/api/actor";
import { maskCodes } from "../bearer-codes";
import { publicCouponCodes } from "./campaign-coupon";
import { maskExternalId } from "./serialize";

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
const each = (v: unknown, f: (r: Row) => Row): unknown => (Array.isArray(v) ? v.map((x) => (isRow(x) ? f(x) : x)) : v);
const maskCode = (r: Row): Row => (typeof r.code === "string" ? { ...r, code: maskExternalId(r.code) } : r);
const dropPickup = (r: Row): Row => ({ ...r, ...("code" in r ? { code: null } : {}), ...("qrCode" in r ? { qrCode: null } : {}) });

/**
 * โค้ดคูปองเฉพาะคนที่คนพิมพ์ = `<โค้ดต้นแบบ>-<สุ่ม 6 ตัว>` (`coupon/service.ts` issuePerMemberCodes) — รูปเดียวกับเลขเอกสาร/รุ่นสินค้า
 * ⇒ ปิดเฉพาะที่ตามหลังคำว่า "โค้ด/คูปอง" และ 6 ตัวท้ายมีทั้งตัวอักษรและตัวเลข (ที่สุ่มได้ตัวอักษรล้วน/เลขล้วน หรือไม่มีคำนำ = ปิดไม่ได้)
 */
const PERSONAL_IN_TEXT = /(?<=(?:คูปอง|โค้ด|[Cc]oupon|[Cc]ode)[\s:：="'“(]{0,3})[A-Za-z0-9][A-Za-z0-9_-]{0,38}-(?=[A-Z]*\d)(?=\d*[A-Z])[A-Z0-9]{6}(?![A-Za-z0-9_-])/g;

/** ไม่ใช่ข้อความที่คนพิมพ์โค้ดลงไปได้ — ปิดแล้ว AI อ้างต่อไม่ได้ */
const KEEP: ReadonlySet<string> = new Set(["memberCode", "href"]);

type How = { known?: readonly string[]; /** ข้อความที่ร้านจะส่งออก (แคมเปญ · แม่แบบ): โค้ดหลังคำว่า "โค้ด" คือโค้ดแจกทั่วไป */ outgoing?: boolean };

/** รหัสในทุกข้อความทุกชั้น + `data.code`/`data.number` ของแถว voucher/บัตรในไทม์ไลน์ (รูปอื่นก็ปิด) */
function maskTexts(v: unknown, how: How = {}): unknown {
  if (typeof v === "string") {
    const t = maskCodes((how.known ?? []).reduce((s, c) => s.replaceAll(c, maskExternalId(c)), v));
    return how.outgoing ? t : t.replace(PERSONAL_IN_TEXT, maskExternalId);
  }
  if (Array.isArray(v)) return v.map((x) => maskTexts(x, how));
  if (!isRow(v)) return v;
  const own = (v.module === "voucher" || v.module === "giftcard") && isRow(v.data) ? [v.data.code, v.data.number].filter((c): c is string => typeof c === "string" && c.length >= 4) : [];
  const next = own.length ? { ...how, known: own } : how;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, KEEP.has(k) ? x : maskTexts(x, next)]));
}

const texts = (d: unknown): unknown => maskTexts(d);
const outgoing = (d: unknown): unknown => maskTexts(d, { outgoing: true });
/** ช่องที่ต้องปิดเฉพาะ แล้วตามด้วยข้อความทุกช่อง */
const andTexts = (f: (d: Row) => unknown) => (d: unknown): unknown => (isRow(d) ? texts(f(d)) : texts(d));
const items = (f: (r: Row) => Row) => andTexts((d) => ({ ...d, items: each(d.items, f) }));

/** บัตรกำนัล: เลขเต็ม → เลขปิดบังที่อยู่ในแถวเดียวกัน · เหตุผลที่คนพิมพ์ (`preReg.reason`) อาจมีเลขบัตร */
const maskCard = (r: Row): Row => ({ ...r, number: r.numberMasked ?? null });

/** คูปอง: โค้ดทั่วไปออกตามจริงแม้รูปชนกับโค้ด voucher (`V-SUMMER`) · โค้ดเฉพาะคนปิด */
const coupon = (r: Row): Row => ({ ...(texts(r) as Row), ...("code" in r ? { code: r.perMemberCode === true ? maskExternalId(String(r.code ?? "")) : r.code } : {}) });

/** แคมเปญ: โค้ดคูปองที่ไม่ใช่โค้ดทั่วไปของร้าน (แถวเก่าถือโค้ดเฉพาะคนไว้) ปิดทั้งช่องและในข้อความของใบนั้น */
async function campaigns(d: unknown, actor: ApiActor): Promise<unknown> {
  const rows = isRow(d) && Array.isArray(d.items) ? d.items : [d];
  const codes = [...new Set(rows.flatMap((r) => (isRow(r) && typeof r.couponCode === "string" && r.couponCode.trim() ? [r.couponCode] : [])))];
  const shared = codes.length ? await publicCouponCodes(actor.tenantId, actor.systemId, codes) : new Set<string>();
  const one = (r: unknown): unknown => {
    const code = isRow(r) && typeof r.couponCode === "string" ? r.couponCode : "";
    if (!code) return outgoing(r);
    const open = shared.has(code);
    return { ...(maskTexts(r, { outgoing: true, known: open ? [] : [code] }) as Row), couponCode: open ? code : maskExternalId(code) };
  };
  return isRow(d) && Array.isArray(d.items) ? { ...(outgoing({ ...d, items: null }) as Row), items: d.items.map(one) } : one(d);
}

/** ท่อนของทางเดินยาวเท่านี้ = น่าจะเป็นโทเคน (เว็บแชทหลายเจ้าฝังโทเคนในทางเดินของ webhook) */
const TOKEN_LEN = 20;
/** ปลายทาง webhook → ชื่อเว็บและทางเดิน · ผู้ใช้/รหัสผ่าน ค่าต่อท้าย และท่อนที่เหมือนโทเคนไม่ออก */
function maskUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const path = u.pathname.split("/").map((p) => (p.length >= TOKEN_LEN ? "…" : p)).join("/");
    return `${u.protocol}//${u.host}${path}${u.search || u.hash ? "?…" : ""}`;
  } catch {
    return "(อ่านที่อยู่ไม่ได้)";
  }
}
const urls = (v: unknown): unknown => (typeof v === "string" ? v.replace(/https?:\/\/[^\s"'<>]+/gi, maskUrl) : v);
const hook = (r: Row): Row => ({ ...r, ...("url" in r ? { url: urls(r.url) } : {}), ...("lastError" in r ? { lastError: urls(r.lastError) } : {}) });

type Hide = (data: unknown, actor: ApiActor) => unknown;
const all = (f: Hide, ids: readonly string[]): Record<string, Hide> => Object.fromEntries(ids.map((id) => [id, f]));

const FOR_AGENT: Readonly<Record<string, Hide>> = {
  "wallet.get": (d) => {
    const out = andTexts((w) => ({ ...w, vouchers: each(w.vouchers, maskCode), rewardsPending: each(w.rewardsPending, dropPickup) }))(d);
    return isRow(d) && isRow(out) && Array.isArray(d.coupons) ? { ...out, coupons: each(d.coupons, coupon) } : out;
  },
  "vouchers.list": items(maskCode),
  "vouchers.forMember": items(maskCode),
  "vouchers.validate": andTexts(maskCode),
  "rewards.redemptions.list": items(dropPickup),
  "coupons.list": (d) => (isRow(d) && Array.isArray(d.items) ? { ...(texts({ ...d, items: null }) as Row), items: each(d.items, coupon) } : texts(d)),
  "giftcards.list": andTexts((d) => ({ ...d, rows: each(d.rows, maskCard) })),
  "webhooks.list": items(hook),
  "webhooks.deliveries": items(hook),
  ...all(campaigns, ["campaigns.list", "campaigns.get", "campaigns.preview", "campaigns.stats"]),
  // แม่แบบและค่าตั้งของร้าน: ชื่อ คำอธิบาย ข้อความที่จะส่งออก
  ...all(outgoing, [
    "journeys.list", "journeys.presets", "journeys.get", "journeys.stats", "notifications.templates.list", "vouchers.templates.list", "stamps.cards.list", "rewards.list",
    "reviews.settings.get", "referrals.program.get", "settings.get", "points.rules.list", "tiers.list", "tiers.rules.get", "fields.layout", "segments.fields", "segments.list", "segments.get",
    "privacy.policies.list", "privacy.sensitive.list", "sources.links.list", "join.form",
  ]),
  // เรื่องของคนและเหตุการณ์: ชื่อ หมายเหตุ เหตุผล ไทม์ไลน์ ฟิลด์ที่ร้านเพิ่มเอง
  ...all(texts, [
    "members.get", "members.activity", "members.history", "members.summary", "members.list", "members.search", "members.brief", "members.identities.list", "members.duplicates.list", "members.duplicates.compare", "members.recommendOffer",
    "segments.members", "segments.count", "consents.get", "privacy.hrPositions", "privacy.accessLog", "privacy.requests.list",
    "tiers.history", "tiers.evaluate", "tiers.rules.dryRun", "points.ledger", "points.balance", "points.expiring", "points.quoteEarn", "points.quoteBurn", "stamps.progress", "stamps.stats",
    "wallet.quote", // voucher ที่แบบไม่มีชื่อ ใช้โค้ดเป็นป้าย
    "rewards.redemptions.lookup", "coupons.validate", "giftcards.balance", "giftcards.postings.pending",
    "journeys.runs", "reviews.list", "reviews.get", "reviews.summary", "reviews.stats", "referrals.list", "referrals.leaderboard", "referrals.stats", "notifications.stats",
    "units.mine", "sources.report", "reports.rfm", "reports.tiers", "reports.promotions", "reports.sources", "reports.export", "apikeys.list",
  ]),
};
export const AGENT_SECRET_OPS: readonly string[] = Object.keys(FOR_AGENT);

/**
 * คำสั่งอ่านที่ไม่ต้องปิดอะไร (ไล่คำตอบถึงบริการปลายทาง 27 ธ.ค.) — ทุกกลุ่มประกาศว่าทำไม:
 *   `no-free-text` ไม่มีข้อความที่คนพิมพ์หรือที่ระบบประกอบจากโค้ดเลย · `no-code` มีข้อความ แต่ไม่มีทางถึง AI/ไม่มีรหัส
 * 🔴 เพิ่มชื่อที่นี่หลังเปิดดูคำตอบจริงเท่านั้น · สงสัย = ใส่ตารางตัวปิด (ปิดเกินเสียแค่คำเดียว เปิดเกินเสียบัตรทั้งใบ)
 */
export const AGENT_CLEARED_OPS: readonly { clear: "no-free-text" | "no-code"; why: string; ops: readonly string[] }[] = [
  { clear: "no-free-text", why: "สถานะและป้ายที่ระบบกำหนดเอง", ops: ["ping", "channels.list", "members.import.status", "settings.visibility.get"] },
  { clear: "no-free-text", why: "ค่าตั้งที่เป็นตัวเลขและตัวเลือก", ops: ["points.settings.get", "giftcards.settings.get"] },
  { clear: "no-free-text", why: "รายงานที่เป็นยอดรวมและเดือน", ops: ["reports.overview", "reports.points", "reports.cohort"] },
  { clear: "no-code", why: "ลูกค้าเรียกด้วยตัวเองเท่านั้น — AI เรียกเลนลูกค้าไม่ได้ (`selfId` ปฏิเสธ)", ops: ["me.get", "me.card", "me.wallet", "me.vouchers", "me.stamps", "me.giftcards", "me.referral", "me.history"] },
];

/** ตัวปิดของคำสั่งนี้ (ไม่มี = คำตอบไม่มีรหัสลับ) */
export const agentSecretsOf = (opId: string): Hide | undefined => (Object.hasOwn(FOR_AGENT, opId) ? FOR_AGENT[opId] : undefined);

const CODE_KEYS: ReadonlySet<string> = new Set(["code", "qrCode", "number", "cardNumber", "pin"]);
/** รหัสทุกตัวที่ผลของคำสั่งเขียนพกมา (คูปองทั่วไปของร้านไม่นับ) */
function codesIn(v: unknown): string[] {
  if (Array.isArray(v)) return v.flatMap(codesIn);
  if (!isRow(v)) return [];
  return Object.entries(v).flatMap(([k, x]) => (typeof x === "string" ? (CODE_KEYS.has(k) && x.length >= 4 && v.perMemberCode !== false ? [x] : []) : codesIn(x)));
}

/** ข้อความผลหลังคนกดยืนยัน (`AiProposal.resultNote` — โมเดลอ่านกลับได้): รหัสที่คำสั่งเพิ่งออกให้ไม่อยู่ในข้อความ */
export const maskResultNote = (note: string, data: unknown): string => maskCodes(codesIn(data).reduce((t, c) => t.replaceAll(c, "x".repeat(c.length)), note));
