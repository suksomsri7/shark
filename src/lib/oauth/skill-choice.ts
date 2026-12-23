// skill-choice.ts — "ให้แอปนี้เข้าถึงระบบไหนบ้าง" บนหน้าความยินยอมของ OAuth ของ Leka MCP (รอบแก้ 20 ธ.ค. · B1)
//
//   เจ้าของร้านที่เปิดบัญชีได้เครื่องมือ ~470 ตัว (~150k token) ใน tools/list ⇒ ผู้ช่วยช้า/เลือกเครื่องมือผิด
//   ⇒ คนเลือกระบบ (สกิลของทะเบียน `skills.ts`) ต่อการเชื่อม · เก็บที่ McpOAuthGrant.skills · บังคับที่ tools.personSurfaceVerdict ทั้ง list และ call
//   ชุดที่แสดง = สกิลที่ร้านเปิด (skillsForTenant) ที่มีเครื่องมืออย่างน้อย 1 ตัวที่ "คนนี้" ใช้ได้ทาง MCP (personSurfaceVerdict ตัวเดียวกับปลายทาง)
//   ⇒ ตัวเลขบนหน้า = ขนาดรายการจริงของปลายทาง (ข้อสอบ qc-mcp-oauth ตรวจ)
//   แกนกลาง (list_systems · kb_search ฯลฯ) + leka_* แจ้งทีม = มีเสมอ ไม่ต้องเลือก
//   🔴 ค่าในฟอร์มแก้ได้ — sanitizeSkillChoice ตัดให้เหลือเฉพาะสกิลที่คนนี้ใช้ได้จริงในร้านนั้น ณ ตอนกด (ใส่สกิลที่ใช้ไม่ได้ = ไม่ได้อะไรเพิ่ม)
import { prisma, tenantDb } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { aiMemberActor } from "@/lib/ai/actor";
import { CORE_TOOLS, SKILLS, expandSkillIds, skillsForTenant, type Skill } from "@/lib/ai/skills";
import { getAccess } from "@/lib/ai/secretary/access";
import { toolRegistry } from "@/lib/ai/tools";
import { TOOL_NAME_RE, annotationsOf, listTokens, mcpToolDefOf, personSurfaceVerdict, type McpPersonCtx } from "@/lib/mcp/tools";
import { FEEDBACK_TOOLS } from "@/lib/mcp/feedback";
import { hrToolLabel } from "@/lib/modules/hr/api/tools"; // HRAPI-FINAL-FIX L6 ◂
import { HR_CONSENT_MARK, hrConsentTextFor, hrGrantHasSkill, isHrSkillId } from "@/lib/modules/hr/api/consent"; // HRAPI-SYNC ◂

/** กลุ่มบัญชี (สกิล account + account_*) แสดงเป็นกลุ่มย่อยพับได้ มีช่องติ๊กแม่ */
export const ACCOUNT_GROUP = "account";
export const isAccountSkill = (id: string) => id === ACCOUNT_GROUP || id.startsWith(`${ACCOUNT_GROUP}_`);

/** ขนาดเป้าหมายของชุดเริ่มต้น + เกณฑ์เตือน (จำนวนเครื่องมือ) */
export const DEFAULT_TARGET_TOOLS = 120;
export const SOFT_WARN_TOOLS = 150;

/** คำอธิบายบรรทัดเดียวภาษาคนทั่วไป (ไทย) — ไม่มี = ใช้ชื่อสกิล */
const DESC_TH: Record<string, string> = {
  sales: "ยอดขาย บิล กะ สินค้าขายดี ราคา ของหมด ใบสั่งซื้อร่าง ค่าใช้จ่าย",
  account: "ภาพรวมสมุดบัญชี ค้นเอกสาร ผู้ติดต่อ และรายงานหลัก (งบรวมค่าจ้างทั้งร้านเป็นยอดเดียว)",
  account_documents: "ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ ใบสั่งซื้อ ค่าใช้จ่าย ใบลดหนี้",
  account_records: "สมุดผู้ติดต่อ เอกสารที่ออกเป็นประจำ ไฟล์แนบ",
  account_stock: "สินค้าในสมุดบัญชี หน่วย ต้นทุน การเบิกและปรับสต็อก",
  account_payments: "บันทึกรับเงินและจ่ายเงินตามเอกสาร ไฟล์โอนเงิน",
  account_money: "เงินสด บัญชีธนาคาร เช็ค การโอนระหว่างบัญชี (ยอดคงเหลือรวมเงินเดือนที่จ่ายแล้ว แต่ไม่บอกยอดของรายการนั้นถ้าไม่ติ๊กหัวข้อเงินเดือน)",
  account_reconcile: "เทียบรายการเดินบัญชีธนาคารกับสมุด",
  account_vat: "รายงานภาษีซื้อ ภาษีขาย และ ภ.พ.30",
  account_wht: "หนังสือรับรองหัก ณ ที่จ่าย และแบบ ภ.ง.ด.",
  account_ledger: "สมุดรายวัน ผังบัญชี ทะเบียนสินทรัพย์",
  account_close: "ตรวจสมุด ปิดงวด งบการเงินสิ้นปี",
  account_tax: "ภาษีเงินได้ของกิจการ และค่าตามกฎหมาย",
  account_settings: "ตั้งค่าสมุดบัญชี เลขที่เอกสาร ช่องทางรับเงิน",
  account_daily: "งานประจำวัน ลูกหนี้ค้าง เอกสารรอจัดการ",
  account_advanced: "สกุลเงินต่างประเทศ แม่แบบใบพิมพ์ กติกาอนุมัติ",
  account_approvals: "อนุมัติเอกสาร รับสินค้า โครงการและมิติ",
  account_sending: "ส่งเอกสารให้ลูกค้า เตือนชำระ",
  account_accountant: "งานของนักบัญชีภายนอก",
  account_marketplace: "รายการจากตลาดออนไลน์ (Shopee · Lazada ฯลฯ)",
  inventory: "สินค้าและบริการ สต็อก รับเข้า ปรับ โอนย้าย",
  members: "สมาชิก แต้ม รางวัล คูปอง กลุ่มลูกค้า แคมเปญ รีวิว",
  booking: "นัดหมาย คิว บริการ เวลาว่าง วันหยุด",
  shop: "คำสั่งซื้อร้านค้าออนไลน์ ยืนยันหรือคืนเงิน",
  restaurant: "โต๊ะและออร์เดอร์วันนี้ ปิดบิล",
  hotel: "จองห้องพัก",
  rental: "สัญญาเช่าที่ใช้อยู่ จองเช่า",
  ticket: "ยอดขายตั๋วต่องาน รับชำระตั๋ว",
  school: "ลงทะเบียนนักเรียน รับค่าเรียน",
  clinic: "ลงทะเบียนผู้ป่วย",
  crm: "ลูกค้ามุ่งหวัง ดีล แคมเปญการตลาด",
  tasks: "บอร์ดงาน การ์ด ผู้รับผิดชอบ งานค้าง",
  approvals: "คำขอที่รอคุณอนุมัติ",
  chat: "แชทลูกค้าทุกช่องทาง อ่าน มอบหมาย ร่างข้อความตอบ",
  knowledge: "บทความในคลังความรู้ของร้าน อ่านและเขียน",
  meeting: "แชทภายในทีม ห้องที่คุณอยู่",
  coupons: "คูปองส่วนลด สถานะ ตรวจโค้ด เปิด/ปิด",
  automation: "งานประจำของผู้ช่วย กติกาอัตโนมัติ",
  calendar: "ปฏิทินและเตือนความจำส่วนตัวของคุณ (อ่าน)",
  memory: "สิ่งที่ผู้ช่วยจำไว้",
};

/** ร้านที่ไม่มี POS: สกิล sales เหลือเฉพาะเครื่องมือการเงิน (personSurfaceVerdict) ⇒ ใช้ชื่อที่ตรงกับของที่ได้จริง */
const SALES_NO_POS = { label: "รายจ่ายและสรุปการเงิน", desc: "บันทึกค่าใช้จ่าย และดูสรุปการเงินของร้าน" };

export type SkillChoice = {
  id: string;
  label: string;
  desc: string;
  /** จำนวนเครื่องมือเมื่อ "อ่าน + เสนอ" / "อ่านอย่างเดียว" + token โดยประมาณ */
  tools: number;
  readTools: number;
  tokens: number;
  readTokens: number;
  /** กลุ่มบัญชี (แสดงใต้ช่องแม่) */
  inAccountGroup: boolean;
  /** HRAPI-SYNC ▸ งานบุคคล: แสดงเป็นกลุ่มแยก คนต้องติ๊กเอง (ไม่อยู่ในชุดเริ่มต้นเสมอ) + คำอธิบายอังกฤษ ◂ */
  inHrGroup: boolean;
  descEn?: string;
  /** สกิลที่ติดมาเมื่อเลือกตัวนี้ (account_* → account) */
  alsoLoads: string[];
  /** อยู่ในชุดเริ่มต้นไหม */
  defaultOn: boolean;
};

export type SkillChoices = {
  /** แกนกลาง + leka_* (มีเสมอ) */
  base: { tools: number; readTools: number; tokens: number; readTokens: number };
  skills: SkillChoice[];
  defaults: string[];
};

/** บริบทคนทาง MCP ของ userId ในร้าน (null = เชื่อมไม่ได้) */
async function personCtx(userId: string, tenantId: string, propose: boolean): Promise<McpPersonCtx | null> {
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, include: { tenant: { select: { status: true } } } });
  if (!m || !m.acceptedAt || m.tenant.status === "SUSPENDED" || m.tenant.status === "CLOSED") return null;
  const actor = aiMemberActor(tenantId, userId, { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions });
  if (!evaluate(actor.membership, { module: "ai", action: "ai.chat.send" })) return null;
  const [access, systems] = await Promise.all([getAccess(tenantId), tenantDb({ tenantId }).appSystem.findMany({ where: { active: true }, select: { type: true } })]);
  return { tenantId, actor, access, openedSystemTypes: systems.map((s) => s.type), propose, grantSkills: null, choosing: true };
}

const regByName = () => new Map(toolRegistry().map((t) => [t.def.name, t]));

/** ระบบที่คนนี้เลือกให้แอปได้ในร้านนี้ + ขนาด (เท่ารายการจริงของปลายทาง) · null = คนนี้เชื่อมร้านนี้ไม่ได้ */
export async function skillChoicesFor(userId: string, tenantId: string): Promise<SkillChoices | null> {
  const pc = await personCtx(userId, tenantId, true);
  if (!pc) return null;
  const reg = regByName();
  const measure = (names: readonly string[]) => {
    const ok = names.filter((n) => TOOL_NAME_RE.test(n) && reg.has(n) && personSurfaceVerdict(n, pc).ok);
    const read = ok.filter((n) => annotationsOf(n).readOnlyHint);
    const defs = ok.map((n) => mcpToolDefOf(reg.get(n)!));
    const readDefs = read.map((n) => mcpToolDefOf(reg.get(n)!));
    return { tools: ok.length, readTools: read.length, tokens: listTokens(defs), readTokens: listTokens(readDefs) };
  };
  const core = measure(CORE_TOOLS);
  const fbTokens = listTokens(FEEDBACK_TOOLS);
  const base = { tools: core.tools + FEEDBACK_TOOLS.length, readTools: core.readTools + FEEDBACK_TOOLS.length, tokens: core.tokens + fbTokens, readTokens: core.readTokens + fbTokens };
  const skills: SkillChoice[] = [];
  for (const s of skillsForTenant(pc.openedSystemTypes) as Skill[]) {
    const m = measure(s.tools);
    if (m.tools === 0) continue;
    const own = isHrSkillId(s.id) ? s.tools.filter((n) => TOOL_NAME_RE.test(n) && reg.has(n) && personSurfaceVerdict(n, pc).ok).map((n) => ({ name: n, th: hrToolLabel(n), read: annotationsOf(n).readOnlyHint })) : []; // HRAPI-FINAL-FIX L6 ▸ สิ่งที่ "คนนี้" ได้จริง ◂
    const noPos = s.id === "sales" && !pc.openedSystemTypes.includes("POS");
    skills.push({ id: s.id, label: noPos ? SALES_NO_POS.label : s.label, desc: noPos ? SALES_NO_POS.desc : isHrSkillId(s.id) ? hrConsentTextFor(s.id, own).th : DESC_TH[s.id] ?? s.label, ...(isHrSkillId(s.id) ? { descEn: hrConsentTextFor(s.id, own).en } : {}), ...m, inAccountGroup: isAccountSkill(s.id), inHrGroup: isHrSkillId(s.id), alsoLoads: [...(s.alsoLoads ?? [])], defaultOn: false });
  }
  const defaults = defaultChoice(skills, base.tools);
  for (const s of skills) s.defaultOn = defaults.includes(s.id);
  return { base, skills, defaults };
}

/**
 * ชุดเริ่มต้น: ทุกระบบยกเว้นบัญชีและงานบุคคล (ข้อมูลส่วนตัว/เงินเดือน — คนต้องติ๊กเอง · HRAPI-SYNC) · ถ้ายังเกินเป้า (≈120 เครื่องมือ) ตัดระบบที่ใหญ่ที่สุดออกทีละระบบจนไม่เกิน
 *   (ระบบเล็ก ๆ ที่ร้านใช้ประจำยังอยู่ — คนติ๊กเพิ่มเองได้ เห็นยอดรวมสด)
 */
export function defaultChoice(skills: (Pick<SkillChoice, "id" | "tools" | "inAccountGroup"> & { alsoLoads?: string[] })[], baseTools = 0): string[] {
  // หมวดย่อย (alsoLoads แม่ เช่น members_* · crm_*) ไม่อยู่ในชุดเริ่มต้น: ตอนเก็บจะขยายแม่กลับเข้ามา ⇒ ชุดเริ่มต้นบวมเกินเป้า — คนติ๊กเพิ่มเองได้
  const on = skills.filter((s) => !s.inAccountGroup && !isHrSkillId(s.id) && !(s.alsoLoads?.length)).sort((a, b) => b.tools - a.tools);
  let total = baseTools + on.reduce((n, s) => n + s.tools, 0);
  while (total > DEFAULT_TARGET_TOOLS && on.length > 1) {
    const big = on.shift()!;
    total -= big.tools;
  }
  return on.map((s) => s.id);
}

/**
 * ค่าที่ฟอร์มส่งมา → ชุดที่เก็บที่การเชื่อม (ขยายสกิลที่ติดมา · ตัดสิ่งที่คนนี้ใช้ไม่ได้) · raw null = ชุดเริ่มต้น
 *   คืน [] ได้ (เลือกไม่มีระบบเลย = แกนกลาง + แจ้งทีมเท่านั้น)
 */
export async function sanitizeSkillChoice(userId: string, tenantId: string, raw: string[] | null): Promise<string[]> {
  const ch = await skillChoicesFor(userId, tenantId);
  if (!ch) return [];
  const allowed = new Set(ch.skills.map((s) => s.id));
  const picked = raw === null ? ch.defaults : raw.filter((x) => typeof x === "string" && allowed.has(x));
  const kept = expandSkillIds(picked).filter((id) => allowed.has(id));
  // HRAPI-SYNC ▸ ติ๊กงานบุคคลบนหน้าฉบับนี้ = มีเครื่องหมายว่าเห็นคำอธิบายแล้ว (ไม่มีเครื่องหมาย = ปลายทางไม่ให้สกิลงานบุคคล) ◂
  return kept.some(isHrSkillId) ? [...kept, HR_CONSENT_MARK] : kept;
}

/** ชื่อระบบ (ไทย) ของชุดที่เก็บ — รายการการเชื่อมต่อ (ร้านไม่มี POS = ชื่อเดียวกับหน้าความยินยอม) · null = การเชื่อมรุ่นก่อนเลือกระบบ (ทุกระบบที่คนนั้นใช้ได้) */
export function skillLabels(ids: readonly string[] | null, hasPos: boolean): string[] | null {
  if (!ids) return null;
  // HRAPI-SYNC ▸ แสดงเฉพาะที่ใช้ได้จริง: เครื่องหมายไม่ใช่ระบบ · "hr" ของการเชื่อมเก่าใช้ไม่ได้จนกว่าจะเชื่อมใหม่ ◂
  return ids.filter((id) => id !== HR_CONSENT_MARK && (!isHrSkillId(id) || hrGrantHasSkill(ids, id))).map((id) => (id === "sales" && !hasPos ? SALES_NO_POS.label : undefined) ?? SKILLS.find((s) => s.id === id)?.label ?? id);
}
