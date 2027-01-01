// card-messages.ts — ข้อความที่ลูกค้าจะได้รับ → บรรทัดของการ์ดยืนยัน (ล้วน ๆ · ไม่แตะฐาน — ผู้เรียกอ่านของที่บันทึกไว้มาให้)
//   🔴 ข้อความดิบเต็มผ่าน `cardBody` เท่านั้น ไม่ผ่านตัวแสดงค่าทั่วไป (ตัวนั้นตัดที่ 400 ตัว และเรียกข้อความยาวไม่เว้นวรรคว่า "ข้อมูลไฟล์") ·
//      คนยืนยันต้องเห็นเครื่องหมายตรงของจริง ⇒ ทุกข้อความอยู่บรรทัดของตัวเองท้ายการ์ด ห้ามขึ้นหัว · ทุกช่องทางมีบรรทัดลิงก์
import { cardBody } from "@/lib/core/card-text";
import { JOURNEY_ACTION_CHANNEL, journeyActionLabel } from "../journeys-shared";
import { hiddenCount, lineMentions, messageLinks, type MessageVars } from "./card-links";

/** [ช่องทาง (ขึ้นหัว) · ชื่อบรรทัด · ข้อความ] */
export type MessageLine = [channel: string, label: string, text: string];

export const CHANNEL_TH: Record<string, string> = { LINE: "LINE", EMAIL: "อีเมล", SMS: "SMS", PUSH: "แจ้งเตือนในแอป" };

type Text = { label: string; raw: unknown };
type Piece = { channel: string; texts: Text[]; links: string; hidden: string; vars?: MessageVars };

/** ข้อความหนึ่งชิ้น (หัวเรื่อง+เนื้อ) → บรรทัดข้อความ + ลิงก์ + อักขระซ่อน */
function piece({ channel, texts, links, hidden, vars }: Piece): MessageLine[] {
  const given = texts.filter((t): t is { label: string; raw: string } => typeof t.raw === "string");
  const out: MessageLine[] = given.map((t) => [channel, t.label, cardBody(t.raw) || "(ว่าง)"]);
  const all = given.map((t) => t.raw).join("\n");
  const to = messageLinks(all, vars);
  if (to) out.push([channel, links, to]);
  const who = lineMentions(all);
  if (who) out.push([channel, "บัญชี LINE ที่ถูกเอ่ยถึง", who]);
  const n = hiddenCount(all);
  if (n > 0) out.push([channel, hidden, `คำเตือน: ข้อความมีอักขระซ่อน ${n.toLocaleString("th-TH")} ตัว (มองไม่เห็นบนการ์ดนี้ แต่อยู่ในข้อความที่จะส่งจริง)`]);
  return out;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** ข้อความของช่องทางหนึ่ง · `tag` = คำต่อท้ายชื่อบรรทัด (แบบ B · ข้อความเดิม) */
function channelPiece(channel: string, c: Record<string, unknown>, tag = "", vars?: MessageVars): MessageLine[] {
  const th = CHANNEL_TH[channel] ?? "ช่องทางอื่น";
  const titled = channel === "EMAIL" || channel === "PUSH";
  return piece({
    channel: `${th}${tag}`,
    texts: titled ? [{ label: `หัวข้อ${th}${tag}`, raw: channel === "EMAIL" ? c.subject : c.title }, { label: `เนื้อหา${th}${tag}`, raw: c.body }] : [{ label: `ข้อความ ${th}${tag}`, raw: c.body }],
    links: `${titled ? "ลิงก์ใน" : "ลิงก์ใน "}${th}${tag}`,
    hidden: `อักขระซ่อนใน${titled ? "" : " "}${th}${tag}`,
    vars,
  });
}

/** เนื้อหาแคมเปญหนึ่งแบบ ({ line, sms, email, push }) */
export function contentMessages(content: unknown, tag: string, vars: MessageVars): MessageLine[] {
  if (!isRecord(content)) return [];
  return [
    ...channelPiece("LINE", { body: content.line }, tag, vars),
    ...channelPiece("SMS", { body: content.sms }, tag, vars),
    ...(isRecord(content.email) ? channelPiece("EMAIL", content.email, tag, vars) : []),
    ...(isRecord(content.push) ? channelPiece("PUSH", content.push, tag, vars) : []),
  ];
}

/** ข้อความรายช่องทาง ({ LINE: { body }, EMAIL: { subject, body } … }) ของแม่แบบแจ้งเตือน */
export const templateMessages = (channels: unknown, tag: string, vars: MessageVars): MessageLine[] =>
  isRecord(channels) ? Object.entries(channels).flatMap(([ch, cfg]) => (isRecord(cfg) ? channelPiece(ch, cfg, tag, vars) : [])) : [];

/** ข้อความเดี่ยวที่ไม่บอกช่องทาง (ตอบรีวิว · ข้อความกับบัตรของขวัญ · ข้อความชวนเพื่อน) */
export const plainMessage = (label: string, raw: unknown, vars?: MessageVars): MessageLine[] => piece({ channel: "", texts: [{ label, raw }], links: `ลิงก์ใน${label}`, hidden: `อักขระซ่อนใน${label}`, vars });

/** ข้อความที่ระบบเขียนเอง (ผู้เสนอแก้ไม่ได้) */
export const REVIEW_REQUEST_TEXT = "ข้อความขอรีวิวมาตรฐานของระบบ (ชื่อร้าน + ลิงก์รีวิวของร้าน — แก้ข้อความไม่ได้)";

// ───────────────────────── ขั้นของ journey ─────────────────────────

/** ตัวแปรที่ตัวส่งของ journey แทน (`varsFor` ใน journeys.ts) — ไม่มีตัวไหนรู้ค่าตอนอนุมัติ */
export const JOURNEY_MESSAGE_VARS: MessageVars = { ชื่อ: null, ระดับ: null, voucher: null, แต้ม: null, รหัสสมาชิก: null };

/** ช่องที่เป็นข้อความ — แสดงดิบเต็มทุกชนิดขั้น (ข้อความถึงพนักงานด้วย) */
const TEXT_KEYS = ["subject", "title", "template"] as const;
const TEXT_TH: Record<(typeof TEXT_KEYS)[number], string> = { subject: "หัวเรื่อง", title: "หัวข้อ", template: "เนื้อหา" };

/**
 * ทุกขั้นทุกชั้นของ journey (ขั้นที่ซ้อนใน "รอ n วัน" กี่ชั้นก็ตาม) เป็นบรรทัดของตัวเองพร้อมลำดับขั้น — เลขเดียวกับหน้าจอ (ไล่ลึกก่อน)
 *   `details` = ค่าอื่นของขั้น (แบบ voucher · แต้ม · บอร์ด …) ที่ผู้เรียกแปลงรหัสเป็นชื่อแล้ว · รับชนิดขั้นแบบตัดช่องว่างหัวท้ายเหมือนตัวบันทึก
 */
export function journeyMessages(actions: unknown, details: (params: Record<string, unknown>) => string): MessageLine[] {
  const out: MessageLine[] = [];
  let step = 0;
  const walk = (list: unknown[], parent: number): void => {
    for (const a of list) {
      const at = ++step;
      const type = isRecord(a) && typeof a.type === "string" ? a.type.trim() : "";
      const params = isRecord(a) && isRecord(a.params) ? a.params : {};
      const channel = Object.hasOwn(JOURNEY_ACTION_CHANNEL, type) ? CHANNEL_TH[JOURNEY_ACTION_CHANNEL[type]!]! : "";
      const known = journeyActionLabel(type) !== type;
      const name = `ขั้น ${at} · ${channel || (known ? journeyActionLabel(type) : `การกระทำที่ระบบไม่รู้จัก ${cardBody(type).replace(/["·]/g, "-").slice(0, 40)}`)}`;
      const after = parent > 0 ? ` (หลังรอขั้น ${parent})` : "";
      const texts = TEXT_KEYS.filter((k) => typeof params[k] === "string");
      const rest = Object.fromEntries(Object.entries(params).filter(([k]) => k !== "thenActions" && !(texts as string[]).includes(k)));
      const said = details(rest);
      if (type === "REQUEST_REVIEW") out.push([CHANNEL_TH.LINE!, `${name}${after}`, REVIEW_REQUEST_TEXT]);
      if (said || (texts.length === 0 && type !== "REQUEST_REVIEW")) out.push([channel, `${name}${after}`, said || (type === "ISSUE_VOUCHER" ? "แบบแรกที่ร้านเปิดใช้อยู่" : "(ไม่มีค่าเพิ่ม)")]);
      // LINE/SMS มีข้อความเดียว ⇒ ไม่ต้องบอกว่า "เนื้อหา"
      const single = channel !== "" && texts.length === 1 && texts[0] === "template" && type !== "SEND_EMAIL" && type !== "SEND_PUSH";
      out.push(...piece({ channel, texts: texts.map((k) => ({ label: `${name}${single ? "" : ` · ${TEXT_TH[k]}`}${after}`, raw: params[k] })), links: `${name} · ลิงก์${after}`, hidden: `${name} · อักขระซ่อน${after}`, vars: JOURNEY_MESSAGE_VARS }));
      if (Array.isArray(params.thenActions)) walk(params.thenActions, at);
    }
  };
  if (Array.isArray(actions)) walk(actions, 0);
  return out;
}
