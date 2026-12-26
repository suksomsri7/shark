// access-rules.ts — กติกาสิทธิ์ต่อระบบ 3 ระดับของเลขา ส่วน pure (S1.3 · ไม่ import อะไรเลย)
//
// ระดับ: OFF = เลขาแตะระบบนี้ไม่ได้เลย · READ = ดูได้อย่างเดียว · DRAFT = ร่างให้คนอนุมัติ (ค่าเริ่มต้น)
// AUTO (ทำเองไม่ต้องอนุมัติ) ไม่มีในรุ่นแรก (มติเจ้าของ 5)
// สิทธิ์สุทธิ = สิทธิ์ของคนที่พิมพ์ (membership) ∩ ระดับของร้าน — ตัวตรวจ membership อยู่ที่ tool-access.ts (ตรวจก่อน)
//   แล้วค่อยระดับที่นี่ (`levelVerdict`) · ใช้ 3 ที่: ยื่นเครื่องมือ (service) · runTool · executeProposal/runKind
// ไฟล์นี้ไม่ import อะไร: tool-access.ts (pure) และ persona.ts ใช้ได้โดยไม่เกิดวงโหลด · ส่วนฐานข้อมูลอยู่ที่ ./access.ts

import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ไฟล์ pure ไม่มี import ต่อ — ข้อความตามสวิตช์ ◂

export const ACCESS_LEVELS = ["OFF", "READ", "DRAFT"] as const; // AUTO ไม่มีในรุ่นแรก
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/**
 * โมดูลที่เจ้าของตั้งระดับได้ — ชื่อ = `module` ของ AccessQuery ที่ด่านเครื่องมือ/ข้อเสนอใช้จริง
 * (HAND_TOOL_ACCESS.needs · HAND_TOOL_MODULE · KIND_ACCESS ของ proposals.ts · ทะเบียน op ของ 5 โมดูล) — ข้อสอบ B-0 ตรวจว่าครบ
 */
export const AI_MODULES = [
  "pos", "crm", "member", "account", "kanban", "chat", "inventory", "hr", "booking", "queue", "hotel", "dorm",
  "rental", "school", "clinic", "shop", "kb", "approval", "automation", "system",
  "marketing", "coupon", "reward", "point", "ticket", "restaurant", "calendar",
  "meeting", // MCP batch A ▸ แชทภายในองค์กร (เครื่องมือ meeting_*) — ค่าเริ่มต้น OFF (มติเจ้าของ: เลขาไม่อ่านแชทภายในทีมจนกว่าเจ้าของร้านจะเปิด) · เปิดเป็นดูอย่างเดียว/ร่างให้อนุมัติได้ที่ ตั้งค่าเลขา › สิทธิ์ต่อระบบ ◂
] as const;
export type AiModule = (typeof AI_MODULES)[number];

/** โมดูลแกนกลางที่ปิดไม่ได้ (ask_clarify · list_systems · support_open_case · remember_fact · งานประจำของผู้ช่วย ฯลฯ) */
export const ALWAYS_ON = ["ai", "support", "secretary"] as const;

/** map ระดับต่อโมดูล — ครบทุก AI_MODULES เสมอ (ค่าที่ไม่มีแถว = ค่าเริ่มต้น) */
export type AccessMap = Readonly<Record<string, AccessLevel>>;

export const DEFAULT_LEVEL: AccessLevel = "DRAFT";
/**
 * แชทลูกค้าเริ่มที่ดูอย่างเดียวจนกว่าเจ้าของจะเปิด (ส่งถึงลูกค้า = ต้องอนุมัติเสมอ) ·
 * MCP ▸ แชทภายในองค์กร (meeting) เริ่มที่ปิด — เลขาไม่อ่าน/ไม่เสนออะไรในห้องทีมจนกว่าเจ้าของร้านจะเปิดเอง ◂
 */
export const DEFAULT_OVERRIDES = { chat: "READ", meeting: "OFF" } as const;

export const MODULE_LABEL_TH: Readonly<Record<AiModule, string>> = {
  pos: "ขายหน้าร้าน (POS)",
  crm: "ลูกค้าสัมพันธ์ (CRM)",
  member: "สมาชิก",
  account: "บัญชี",
  kanban: "บอร์ดงาน",
  chat: "แชทลูกค้า",
  inventory: "คลังสินค้า",
  hr: "พนักงาน/ใบลา",
  booking: "นัดหมาย",
  queue: "บัตรคิว",
  hotel: "ห้องพัก/โรงแรม",
  dorm: "หอพัก",
  rental: "เช่าของ",
  school: "โรงเรียน/คอร์สเรียน",
  clinic: "คลินิก",
  shop: "ร้านค้าออนไลน์",
  kb: "คลังความรู้",
  approval: "สายอนุมัติ",
  automation: "กฎอัตโนมัติ",
  system: "เปิดระบบใหม่",
  marketing: "การตลาด/แคมเปญ",
  coupon: "คูปอง",
  reward: "แลกรางวัล",
  point: "แต้มสะสม",
  ticket: "ตั๋วอีเวนต์",
  restaurant: "ร้านอาหาร (โต๊ะ/บิล)",
  calendar: "ปฏิทิน",
  meeting: "แชทภายในองค์กร",
};

export const isAiModule = (m: string): m is AiModule => (AI_MODULES as readonly string[]).includes(m);
export const isAlwaysOn = (m: string): boolean => (ALWAYS_ON as readonly string[]).includes(m);
export const isAccessLevel = (v: unknown): v is AccessLevel => typeof v === "string" && (ACCESS_LEVELS as readonly string[]).includes(v);
export const moduleLabel = (m: string): string => (isAiModule(m) ? MODULE_LABEL_TH[m] : m);

export function defaultLevelOf(module: string): AccessLevel {
  return (DEFAULT_OVERRIDES as Readonly<Record<string, AccessLevel>>)[module] ?? DEFAULT_LEVEL;
}

/**
 * แถวในฐาน → map ครบทุกโมดูล · โมดูลที่ไม่รู้จัก = ข้าม ·
 * ระดับที่ไม่รู้จัก = OFF (ปิดไว้ก่อน) ยกเว้น "AUTO" (จากรุ่นถัดไปที่ถูกถอยกลับ) = DRAFT (ยังต้องอนุมัติ)
 */
export function accessFromRows(rows: readonly { module: string; level: string }[]): AccessMap {
  const out: Record<string, AccessLevel> = {};
  for (const m of AI_MODULES) out[m] = defaultLevelOf(m);
  for (const r of rows) {
    if (!isAiModule(r.module)) continue;
    out[r.module] = isAccessLevel(r.level) ? r.level : r.level === "AUTO" ? "DRAFT" : "OFF";
  }
  return Object.freeze(out);
}

export type LevelVerdict = { ok: true } | { ok: false; reason: string };
const OK: LevelVerdict = { ok: true };

/**
 * ระดับของร้านยอมให้แตะโมดูลนี้ไหม · module null / ALWAYS_ON = แกนกลาง (ผ่านเสมอ)
 * โมดูลที่ไม่อยู่ในรายการ = ปฏิเสธ (ปิดไว้ก่อน — B-0 รับประกันว่าทุกโมดูลที่ด่านรู้จักอยู่ในรายการ)
 * map ที่ไม่มีคีย์ของโมดูล = ค่าเริ่มต้นของโมดูลนั้น
 */
export function levelVerdict(access: AccessMap, module: string | null, write: boolean): LevelVerdict {
  if (module === null || isAlwaysOn(module)) return OK;
  // H2-R1 ข้อ 6 ▸ AI ของเราเองปิด: ผู้ถูกจำกัดคือ AI ภายนอกที่ร้านเชื่อม และไม่มีจอ "ตั้งค่าเลขา" บนเว็บ (ตั้งในแอป › ตั้งค่ากิจการ) ◂
  const own = ownAiEnabled();
  if (!isAiModule(module)) {
    if (!own) return { ok: false, reason: `ระบบ "${module}" ยังไม่อยู่ในรายการสิทธิ์ของ AI ภายนอก จึงยังให้ AI ภายนอกใช้ไม่ได้ — แจ้งทีมงานได้ที่ศูนย์ช่วยเหลือ` };
    return { ok: false, reason: `ระบบ "${module}" ยังไม่อยู่ในรายการสิทธิ์ของเลขา จึงยังให้เลขาใช้ไม่ได้ — แจ้งทีมงานเลขาได้ที่เมนูช่วยเหลือ` };
  }
  const level = access[module] ?? defaultLevelOf(module);
  if (level === "OFF") {
    if (!own) return { ok: false, reason: `ร้านปิดไม่ให้ AI ภายนอกใช้ระบบ${MODULE_LABEL_TH[module]} — ถ้าต้องการใช้ ให้เจ้าของร้านเปิดในแอปที่ ตั้งค่ากิจการ › AI ภายนอกทำอะไรได้ในแต่ละระบบ` };
    return { ok: false, reason: `เจ้าของร้านปิดไม่ให้เลขาใช้ระบบ${MODULE_LABEL_TH[module]} — ถ้าต้องการให้ช่วยเรื่องนี้ ให้เจ้าของร้านเปิดที่ ตั้งค่าเลขา › สิทธิ์ต่อระบบ` };
  }
  if (level === "READ" && write) {
    if (!own) return { ok: false, reason: `ระบบ${MODULE_LABEL_TH[module]} ตั้งไว้ให้ AI ภายนอกดูได้อย่างเดียว จึงเสนอหรือแก้ไขรายการไม่ได้ — เจ้าของร้านปรับเป็น "เสนอให้ยืนยัน" ได้ในแอปที่ ตั้งค่ากิจการ › AI ภายนอกทำอะไรได้ในแต่ละระบบ` };
    return { ok: false, reason: `ระบบ${MODULE_LABEL_TH[module]} ตั้งไว้ให้เลขาดูได้อย่างเดียว จึงเสนอหรือแก้ไขรายการไม่ได้ — เจ้าของร้านปรับเป็น "ร่างให้อนุมัติ" ได้ที่ ตั้งค่าเลขา › สิทธิ์ต่อระบบ` };
  }
  return OK;
}

/**
 * pure · บรรทัดสำหรับ system prompt — "" เมื่อทุกโมดูลอยู่ที่ค่าเริ่มต้นหรือ DRAFT (chat READ ค่าเริ่มต้น = ไม่พูดถึง)
 * ⇒ ร้านที่ไม่เคยตั้งระดับได้ prompt เดิมทุกไบต์
 */
export function accessSummaryForPrompt(access: Readonly<Record<string, string>>): string {
  const off: string[] = [];
  const read: string[] = [];
  for (const m of AI_MODULES) {
    const level = access[m];
    if (level === undefined || level === defaultLevelOf(m)) continue;
    if (level === "OFF") off.push(MODULE_LABEL_TH[m]);
    else if (level === "READ") read.push(MODULE_LABEL_TH[m]);
  }
  const lines: string[] = [];
  if (off.length > 0) lines.push(`- ระบบที่เจ้าของร้านปิดไม่ให้เลขาแตะ (ห้ามดู ห้ามเสนอ — ถ้าผู้ใช้ขอ ให้บอกตรง ๆ ว่าเจ้าของร้านปิดไว้): ${off.join(" · ")}`);
  if (read.length > 0) lines.push(`- ระบบที่ดูได้อย่างเดียว (ดูข้อมูลได้ แต่ห้ามเสนอการเพิ่ม/แก้ไข/ลบ): ${read.join(" · ")}`);
  return lines.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// S1.3b ▸ เครื่องมือที่ "อ่านข้ามโมดูล" (รีวิวย้อนหลัง S1-2 C1 C4 D2) — ระดับของโมดูลหลักตรวจที่ด่าน (`accessVerdict`)
//   ส่วนที่อ่านจากโมดูลอื่นตรวจในตัวเครื่องมือ: โมดูลนั้น OFF ⇒ ตัดส่วนนั้นออก + บอกในผลว่าข้าม (ไม่ปฏิเสธทั้งเครื่องมือ)
//   ยกเว้น customer_points: แต้มคือเนื้อหาทั้งหมด ⇒ point OFF = ปฏิเสธทั้งเครื่องมือ ◂
// ─────────────────────────────────────────────────────────────────────────────

/** ทะเบียน "อ่านเพิ่ม" — เครื่องมือ → โมดูลอื่นที่มันอ่านมาประกอบผล (นอกจากโมดูลหลักของ `toolModuleOf`) */
export const TOOL_EXTRA_MODULES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  upcoming_schedule: Object.freeze(["booking", "hotel", "hr"]), // นัดหมาย · การเข้าพัก · วันลา (โมดูลหลัก = calendar)
  financial_summary: Object.freeze(["pos"]), // รายได้จากบิล POS (โมดูลหลัก = account)
  growth_recommendations: Object.freeze(["member", "pos"]), // จำนวนลูกค้า · จำนวนบิล (แกนกลาง)
  customer_points: Object.freeze(["point"]), // แต้มคงเหลือ (โมดูลหลัก = member)
});

/** pure · โมดูลนี้ถูกเจ้าของปิด (OFF) ไหม — `access` ไม่ส่ง (ประตูเดิม) = ไม่ตัด = พฤติกรรมเดิม · โมดูลแกนกลาง = ไม่ตัด */
export function moduleOff(access: AccessMap | undefined, module: string): boolean {
  if (!access || isAlwaysOn(module)) return false;
  return !levelVerdict(access, module, false).ok;
}

/** pure · บรรทัดที่ใส่ในผลของเครื่องมือเมื่อตัดส่วนของโมดูลที่ปิดไว้ (โมเดลจะบอกผู้ใช้ตรง ๆ ว่าส่วนนี้ไม่ได้ดู) */
export function skippedSectionNote(module: string): string {
  return `ข้ามส่วน ${moduleLabel(module)} (เจ้าของปิดไว้)`;
}
