// agent-secrets.ts — รหัสที่ "ใครถือก็ใช้ได้" ไม่ออกในคำตอบของเครื่องมือ AI (รอบ 17 · 17ค · 17ง)
//
// โค้ด voucher = แบบปิดบัง (ตัวเดียวกับทางแอป) · รหัสรับของรางวัล = ไม่ส่งเลย (6 ตัว ปิดบังหัวท้ายแล้วเดาที่เหลือได้)
// AI ทำงานต่อด้วย `id` ของใบอยู่แล้ว (`voucherIds` ของ wallet.quote · `redemptionId` ของการส่งมอบ) จึงไม่ต้องใช้รหัส
// 🔴 ผูกที่ `defineMemberOp` ⇒ ปิดที่ตัวคำสั่ง ทุกทางที่ผู้เรียกเป็น AI (`isAgentActor`) · แอป · คีย์ API ของร้าน · ลูกค้าเอง · คนกดยืนยัน = เท่าเดิม
//    คำสั่งอ่านใหม่ต้องอยู่ในตารางตัวปิด หรือใน `AGENT_CLEARED_OPS` ท้ายไฟล์ — ไม่อยู่ทั้งสองที่ = ข้อสอบ AS.22 แดง (scripts/qc-member-r17-unit.mts)
//    คนพิมพ์โค้ดลงช่องไหนก็ได้ (ชื่อ เหตุผล คำตอบรีวิว) ⇒ คำตอบมีข้อความที่คนพิมพ์แม้ช่องเดียว = ใส่ตาราง ไม่ใช่รายชื่อเคลียร์
// ไม่ปิด: โค้ดคูปองทั่วไปของร้าน (ใครพิมพ์ก็ใช้ได้อยู่แล้ว และ `wallet.quote` รับเป็นโค้ด) · รหัสสมาชิก · โค้ดแนะนำเพื่อน

import type { ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { CODE_IN_TEXT, HIDDEN_CODE, HIDDEN_URL, PERSONAL_IN_TEXT, hasMasked, veilCode } from "../bearer-codes";
import { isMaskedContact } from "../contact-mask";
import { publicCouponCodes } from "./campaign-coupon";
import { maskExternalId } from "./serialize";

type Row = Record<string, unknown>;
/** วัตถุธรรมดาเท่านั้น — Date · Decimal · Map · Buffer ส่งผ่านตามเดิม */
const isRow = (v: unknown): v is Row => {
  if (typeof v !== "object" || v === null) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === null || proto === Object.prototype;
};
const each = (v: unknown, f: (r: Row) => Row): unknown => (Array.isArray(v) ? v.map((x) => (isRow(x) ? f(x) : x)) : v);
const maskCode = (r: Row): Row => (typeof r.code === "string" ? { ...r, code: maskExternalId(r.code) } : r);
const dropPickup = (r: Row): Row => ({ ...r, ...("code" in r ? { code: null } : {}), ...("qrCode" in r ? { qrCode: null } : {}) });

/** ไม่ใช่ข้อความที่คนพิมพ์โค้ดลงไปได้ — ปิดแล้ว AI อ้างต่อไม่ได้ */
const KEEP: ReadonlySet<string> = new Set(["memberCode", "href"]);

type How = {
  /** รหัสที่รู้แน่ว่าลับ ปิดทุกที่รวมในลิงก์ */
  known?: readonly string[];
  /** โค้ดทั่วไปของร้านที่รูปชนกับรหัสลับ (`V-SUMMER`) — ออกตามจริง */
  open?: { has(code: string): boolean };
  /** ข้อความที่ร้านจะส่งออก (แคมเปญ · journey · แม่แบบ): โค้ดหลังคำว่า "โค้ด" คือโค้ดแจกทั่วไป และไม่ปิดภายในลิงก์ (ปิดแล้วลิงก์เสีย) */
  outgoing?: boolean;
  /** ช่องที่ไม่ใช่ข้อความ ส่งตามเดิม: โค้ดสั้นของใบเก่า (`ED`) อยู่ใน `SCHEDULED` และในรหัสอ้างอิงได้ */
  fixed?: RegExp;
};
/** ช่องของแคมเปญที่ระบบกำหนดเอง */
const CAMPAIGN_FIXED = /^(?:id|status|channels?)$|(?:Id|At)$/;
const LINK_IN_TEXT = /(https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]+)/gi;

/** รหัสในทุกข้อความทุกชั้น + `data.code`/`data.number` ของแถว voucher/บัตรในไทม์ไลน์ (รูปอื่นก็ปิด) · `above` = วัตถุชั้นนอก (วนกลับ = ตัดทิ้ง) */
function maskTexts(v: unknown, how: How = {}, above: readonly unknown[] = []): unknown {
  if (typeof v === "string") {
    const cover = (veil: (c: string) => string): string => {
      const hide = (c: string): string => (how.open?.has(c) ? c : veil(c));
      const plain = (t: string): string => { const s = t.replace(CODE_IN_TEXT, hide); return how.outgoing ? s : s.replace(PERSONAL_IN_TEXT, hide); };
      const t = (how.known ?? []).reduce((s, c) => s.replaceAll(c, () => veil(c)), v);
      return how.outgoing ? t.split(LINK_IN_TEXT).map((x, i) => (i % 2 ? x : plain(x))).join("") : plain(t);
    };
    const out = cover(veilCode);
    return out === v || hasMasked(out) ? out : cover(() => HIDDEN_CODE); // โค้ดติดตัวอักษรข้างเคียง ("codeV-xxxxSL") ตัวปฏิเสธจำรูป x ไม่ได้
  }
  const list = Array.isArray(v);
  if (!list && !isRow(v)) return v;
  if (above.includes(v)) return null;
  const path = [...above, v];
  if (list) return v.map((x) => maskTexts(x, how, path));
  const own = (v.module === "voucher" || v.module === "giftcard") && isRow(v.data) ? [v.data.code, v.data.number].filter((c): c is string => typeof c === "string" && c.length >= 4) : [];
  const next = own.length ? { ...how, known: own } : how;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, KEEP.has(k) || (how.fixed?.test(k) && [x].flat().every((y) => typeof y === "string")) ? x : maskTexts(x, next, path)]));
}

/** ในคำตอบนี้ ตัวไหนรูปเหมือนรหัสลับแต่เป็นโค้ดคูปองทั่วไปของร้าน (ถามฐานเฉพาะเมื่อมีรูปนั้น · เลขบัตรไม่ถาม) · `also` = ค่าในช่องคูปอง */
async function openCodes(d: unknown, actor: ApiActor, how: How, also: readonly string[] = []): Promise<Set<string>> {
  const codes = new Set(also);
  maskTexts(d, { ...how, open: { has: (c) => (/^[gs]c/i.test(c) ? false : !!codes.add(c)) } });
  return codes.size ? publicCouponCodes(actor.tenantId, actor.systemId, [...codes]) : codes;
}

const texts = (d: unknown): unknown => maskTexts(d);
const outgoing = async (d: unknown, actor: ApiActor): Promise<unknown> => maskTexts(d, { outgoing: true, open: await openCodes(d, actor, { outgoing: true }) });
/** คำตอบที่ทวนโค้ดคูปองที่ผู้ถามส่งมา */
const quoted = async (d: unknown, actor: ApiActor): Promise<unknown> => maskTexts(d, { open: await openCodes(d, actor, {}) });
/** ช่องที่ต้องปิดเฉพาะ แล้วตามด้วยข้อความทุกช่อง */
const andTexts = (f: (d: Row) => unknown) => (d: unknown): unknown => (isRow(d) ? texts(f(d)) : texts(d));
const items = (f: (r: Row) => Row) => andTexts((d) => ({ ...d, items: each(d.items, f) }));

/** บัตรกำนัล: เลขเต็ม → เลขปิดบังที่อยู่ในแถวเดียวกัน · เหตุผลที่คนพิมพ์ (`preReg.reason`) อาจมีเลขบัตร */
const maskCard = (r: Row): Row => ({ ...r, number: r.numberMasked ?? null });

/** คูปอง: โค้ดทั่วไปออกตามจริงแม้รูปชนกับโค้ด voucher (`V-SUMMER`) · โค้ดเฉพาะคนปิด */
const coupon = (r: Row): Row => ({ ...(texts(r) as Row), ...("code" in r ? { code: r.perMemberCode === true ? veilCode(String(r.code ?? "")) : r.code } : {}) });

/** แคมเปญ: โค้ดคูปองที่ไม่ใช่โค้ดทั่วไปของร้าน (แถวเก่าถือโค้ดเฉพาะคนไว้) ปิดทั้งช่องและในข้อความของใบนั้น */
async function campaigns(d: unknown, actor: ApiActor): Promise<unknown> {
  const rows = isRow(d) && Array.isArray(d.items) ? d.items : [d];
  const shared = await openCodes(d, actor, { outgoing: true }, rows.flatMap((r) => (isRow(r) && typeof r.couponCode === "string" && r.couponCode.trim() ? [r.couponCode] : [])));
  const one = (r: unknown): unknown => {
    const code = isRow(r) && typeof r.couponCode === "string" ? r.couponCode : "";
    const how: How = { outgoing: true, open: shared, fixed: CAMPAIGN_FIXED };
    return !code || shared.has(code) ? { ...(maskTexts(r, how) as Row), ...(code ? { couponCode: code } : {}) } : { ...(maskTexts(r, { ...how, known: [code] }) as Row), couponCode: veilCode(code) };
  };
  return isRow(d) && Array.isArray(d.items) ? { ...(maskTexts({ ...d, items: null }, { outgoing: true, open: shared }) as Row), items: d.items.map(one) } : one(d);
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
    return HIDDEN_URL;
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
  ...all(quoted, ["coupons.validate", "wallet.quote"]), // voucher ที่แบบไม่มีชื่อ ใช้โค้ดเป็นป้าย
  // เรื่องของคนและเหตุการณ์: ชื่อ หมายเหตุ เหตุผล ไทม์ไลน์ ฟิลด์ที่ร้านเพิ่มเอง
  ...all(texts, [
    "members.get", "members.activity", "members.history", "members.summary", "members.list", "members.search", "members.brief", "members.identities.list", "members.duplicates.list", "members.duplicates.compare", "members.recommendOffer",
    "segments.members", "segments.count", "consents.get", "privacy.hrPositions", "privacy.accessLog", "privacy.requests.list",
    "tiers.history", "tiers.evaluate", "tiers.rules.dryRun", "points.ledger", "points.balance", "points.expiring", "points.quoteEarn", "points.quoteBurn", "stamps.progress", "stamps.stats",
    "rewards.redemptions.lookup", "giftcards.balance", "giftcards.postings.pending",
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
export const maskResultNote = (note: string, data: unknown): string => codesIn(data).reduce((t, c) => t.replaceAll(c, HIDDEN_CODE), note).replace(CODE_IN_TEXT, veilCode);

export const MASKED_INPUT_TH = "ข้อความนี้มีส่วนที่ถูกปิดบัง ส่งเฉพาะช่องที่จะแก้ หรือพิมพ์ข้อความจริงใหม่";
const maskedContact = (v: unknown): boolean => typeof v === "object" && v !== null && Object.entries(v).some(([k, x]) => isMaskedContact(k, x) || maskedContact(x));
/** ข้อความรูปปิดบังช่องใดก็ได้ หรือเบอร์/อีเมลรูปปิดบังในช่องเบอร์/อีเมล */
export const carriesMasked = (input: unknown, params?: unknown): boolean => hasMasked(input) || hasMasked(params) || maskedContact(input);
/** 🔴 คำสั่งเขียนจาก AI ที่พกข้อความที่ตัวปิดข้างบนผลิต = ไม่ทำ (เขียนทับข้อความจริงที่จะส่งถึงลูกค้า) · ใช้ที่ `defineMemberOp` และก่อนออกข้อเสนอใน `runMemberTool` */
export function refuseMasked(input: unknown, params?: unknown): void {
  if (carriesMasked(input, params)) throw nothingWritten(new ApiError(422, "unprocessable", MASKED_INPUT_TH, "This text contains masked parts. Send only the fields you are changing, or write the real text again."));
}
