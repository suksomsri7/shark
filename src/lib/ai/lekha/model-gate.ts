// model-gate.ts — ทางเดียวที่ Lekha AI v2 ใช้เรียกโมเดล (ใบ W02 · เพดาน W08) · ต้องบอกร้านและแถวงานเสมอ
//
//   lekhaModelFor({ tenantId, tier, taskId }) → { ok: true, model } | { ok: false, reason }
//   • ได้โมเดลเฉพาะร้านที่ `lekhaAiStateOf` บอกว่าเปิด · โมเดลผูกร้านนั้น และถามสถานะสดก่อนเรียกทุกครั้ง (ร้านถูกพัก = หยุดทันที แม้ถือโมเดลไว้แล้ว)
//   • 🔴 ทุกครั้งที่ยิงผู้ให้บริการ (รวมการยกระดับหลังล่ม) จองยอดของร้านก่อน แล้วลงยอดจริง (cost.ts) · ผลไม่แน่ชัด = คิดเท่ายอดจอง · จองไม่ได้ = โยน LekhaAiBudgetError ไม่ยิง
//   • ไม่มีความจำระดับโมดูล ⇒ ไม่มีอะไรปนข้ามร้าน · ไม่มีร้าน (งานแพลตฟอร์ม/งานประจำ) = ปฏิเสธ
//   • แยกขาดจาก `resolveProvider()`: ไม่เรียกมัน ไม่อ่านสวิตช์เดิม และทางเดิมห้าม import ไฟล์นี้ (ข้อสอบ LAI-2.7)
//   • 🔴 ผู้รับข้อมูลรายเดียว = Anthropic (ข้อความยินยอมระบุรายเดียว) ⇒ ล่มแล้วไม่ตกไปผู้ให้บริการอื่น ·
//     เปลี่ยน/เพิ่มผู้รับ = แก้ที่นี่พร้อมข้อความยินยอม ห้ามทำเป็นค่าตั้ง
//   • สองระดับ: กลาง (mid) ล่ม → ใหญ่ (large) → หยุด · งานที่เริ่มระดับใหญ่ไม่ถอยไปกลาง · ชื่อรุ่น: LEKHA_AI_MODEL_MID / LEKHA_AI_MODEL_LARGE (รหัส claude-…)
import { AnthropicProvider, FAST_MODEL, MockProvider, SMART_MODEL, classifyAiProviderError, parseAnthropicReply, toAnthropicModelId, type AiChatMessage, type AiProvider, type AiReply, type AiToolDef } from "../provider";
import { answerTokens, lekhaBudget, worstCallMicroUsd, type LekhaBudget, type TokenUse } from "./cost";
import { defaultStateSource, noteOps, readLekhaAiState, type LekhaAiOffReason, type LekhaAiStateSource } from "./state";

export const LEKHA_TIERS = ["mid", "large"] as const;
export type LekhaTier = (typeof LEKHA_TIERS)[number];
/** ผู้รับข้อมูลรายเดียวที่ข้อความยินยอมต้องระบุ */
export const LEKHA_AI_RECIPIENT = "anthropic";

type Target = { slot: LekhaTier; vendor: typeof LEKHA_AI_RECIPIENT; model: string; key: string };
export type LekhaServed = {
  tenantId: string;
  /** ระดับที่ขอ · slot = ระดับที่ตอบจริง */
  tier: LekhaTier;
  slot: LekhaTier;
  /** ระดับที่ล้มก่อนหน้า (รหัส HTTP · null = หมดเวลา/ต่อไม่ได้) */
  failed: { slot: LekhaTier; status: number | null }[];
};
export type LekhaReply = AiReply & { served: LekhaServed };
export interface LekhaModel {
  readonly tenantId: string;
  readonly tier: LekhaTier;
  chat(messages: AiChatMessage[], opts?: { maxTokens?: number; tools?: AiToolDef[] }): Promise<LekhaReply>;
}
export type LekhaModelRefusal = LekhaAiOffReason | "bad_tier" | "no_provider";
export type LekhaModelResult = { ok: true; model: LekhaModel } | { ok: false; reason: LekhaModelRefusal };

/** ร้านปิด/ถูกพักหลังได้โมเดลไปแล้ว */
export class LekhaAiOffError extends Error {
  constructor(readonly reason: LekhaAiOffReason) {
    super("Lekha AI ของร้านนี้ปิดอยู่");
    this.name = "LekhaAiOffError";
  }
}
/** โมเดลล่มทุกระดับ — ข้อความแสดงผู้ใช้ได้ ไม่มีรายละเอียดของผู้ให้บริการ */
export class LekhaAiUnavailableError extends Error {
  constructor(readonly failed: LekhaServed["failed"]) {
    super("ตอนนี้ Lekha AI ตอบไม่ได้ ลองใหม่อีกครั้งในอีกสักครู่");
    this.name = "LekhaAiUnavailableError";
  }
}

function modelIdOf(slot: LekhaTier): string | null {
  const set = (slot === "mid" ? process.env.LEKHA_AI_MODEL_MID : process.env.LEKHA_AI_MODEL_LARGE)?.trim();
  const id = toAnthropicModelId(set || (slot === "mid" ? FAST_MODEL : SMART_MODEL));
  return /^claude-[\w.-]+$/.test(id) ? id : null; // รุ่นของเจ้าอื่น/ค่าเพี้ยน = ไม่ใช้
}

function targetsOf(tier: LekhaTier): Target[] {
  const key = process.env.SHARK_AI_MOCK === "1" ? "mock" : process.env.SHARK_ANTHROPIC_KEY?.trim();
  if (!key) return [];
  const out: Target[] = [];
  for (const slot of tier === "mid" ? LEKHA_TIERS : (["large"] as const)) {
    const model = modelIdOf(slot);
    if (model && !out.some((t) => t.model === model)) out.push({ slot, vendor: LEKHA_AI_RECIPIENT, model, key });
  }
  return out;
}

/** ผู้ให้บริการ + ยอดใช้ของคำขอล่าสุด (`used`) — โมเดลปฏิเสธ/ตอบว่างถูกโยนเป็น error โดยยอดใช้หาย จึงต้องอ่านจากคำตอบดิบ */
type Metered = AiProvider & { used?: () => TokenUse | null };
function realProvider(t: Target): Metered {
  if (process.env.SHARK_AI_MOCK === "1") return new MockProvider();
  let used: TokenUse | null = null;
  const p = new AnthropicProvider(t.key, t.model, {
    fetchImpl: async (url, init) => {
      const res = await fetch(url, init);
      const body = res.ok ? ((await res.clone().json().catch(() => null)) as { usage?: unknown } | null) : null;
      // ใช้ตัวอ่านเดิมกับเฉพาะช่องยอดใช้ (ใส่ข้อความแทนเพื่อไม่ให้โยน "ตอบว่าง")
      used = body?.usage ? parseAnthropicReply({ usage: body.usage, content: [{ type: "text", text: "-" }] }, t.model) : null;
      return res;
    },
  });
  return Object.assign(p, { used: () => used });
}

const REFUSED_STATUS = new Set([400, 401, 402, 403, 404, 413, 422, 429, 529]);
const NEVER_CONNECTED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);
/**
 * แน่ใจไหมว่าผู้ให้บริการไม่คิดเงินครั้งนี้ — รายชื่อที่แน่ใจเท่านั้น นอกนั้น (หมดเวลา · 408 · 5xx · สายหลุดกลางทาง · ปฏิเสธเนื้อหา · ตอบว่าง · ไม่รู้จัก) = ไม่แน่ใจ
 *   คำขอถูกปัดก่อนประมวลผล (4xx ข้างบน · 529 ของ Anthropic = คนใช้เต็ม) หรือต่อไม่ติดตั้งแต่ต้น
 */
function notBilled(e: unknown): boolean {
  const { status } = classifyAiProviderError(e);
  if (status !== null) return REFUSED_STATUS.has(status);
  const code = (e as { cause?: { code?: unknown } } | null)?.cause?.code;
  return typeof code === "string" && NEVER_CONNECTED.has(code);
}

/** ล้มแบบนี้ระดับถัดไปช่วยได้ไหม: ล่ม/หมดเวลา/ช้า/ตอบว่าง/ไม่พบรุ่น = ได้ · คำขอผิดรูป · เนื้อหาถูกปฏิเสธ · บัญชี/คีย์เสีย = ไม่ได้ */
function worthNextTier(e: unknown): boolean {
  const f = classifyAiProviderError(e);
  if (f.kind === "account") return false;
  if (f.status !== null) return f.status >= 500 || f.status === 429 || f.status === 408 || f.status === 404;
  return !(e instanceof Error && e.message.startsWith("AI ปฏิเสธคำขอนี้"));
}

/**
 * ตัวสร้างประตู — 🔴 ข้อสอบเท่านั้นที่เรียกได้ (เสียบสถานะ/ผู้ให้บริการ/เพดานปลอม) · ใน src/ ใช้ `lekhaModelFor` ตัวเดียว (LAI-2.7)
 */
export function createLekhaModelGate(deps: { stateSource?: LekhaAiStateSource; stateTimeoutMs?: number; makeProvider?: (t: Target) => Metered; budget?: LekhaBudget } = {}) {
  const source = deps.stateSource ?? defaultStateSource;
  const make = deps.makeProvider ?? realProvider;
  const budget = deps.budget ?? lekhaBudget;
  const stateOf = (tenantId: unknown) => readLekhaAiState(source, tenantId, deps.stateTimeoutMs);

  return async function modelFor(req: { tenantId: string; tier: LekhaTier; taskId: string }): Promise<LekhaModelResult> {
    // อ่านครั้งเดียวแล้วใช้ค่าที่ตรวจ (ผู้เรียกแก้ object ทีหลังไม่มีผล)
    const tenantId = req?.tenantId;
    const tier = req?.tier;
    const taskId = req?.taskId;
    const st = await stateOf(tenantId);
    if (!st.on) return { ok: false, reason: st.reason };
    if (!LEKHA_TIERS.includes(tier)) return { ok: false, reason: "bad_tier" };
    const targets = targetsOf(tier);
    if (!targets.length) return { ok: false, reason: "no_provider" };

    const chat: LekhaModel["chat"] = async (messages, opts) => {
      const failed: LekhaServed["failed"] = [];
      const maxTokens = answerTokens(opts?.maxTokens);
      for (const t of targets) {
        const now = await stateOf(tenantId);
        if (!now.on) throw new LekhaAiOffError(now.reason);
        const hold = await budget.reserve({ tenantId, taskId, model: t.model, worstMicroUsd: worstCallMicroUsd(t.model, messages, opts?.tools, maxTokens) });
        let p: Metered | null = null;
        let r: AiReply;
        try {
          p = make(t);
          r = await p.chat(messages, { ...opts, maxTokens });
        } catch (e) {
          const use = p?.used?.() ?? null;
          if (!p || (!use && notBilled(e))) await budget.release(hold);
          else await budget.settle(hold, use, t.slot, false);
          const { status } = classifyAiProviderError(e);
          failed.push({ slot: t.slot, status });
          // ไม่เก็บเนื้อ error (ผู้ให้บริการอาจสะท้อนข้อความของร้านกลับมา)
          await noteOps(`โมเดลระดับ ${t.slot} ล้ม`, tenantId, `status=${status ?? "-"}`);
          if (!worthNextTier(e)) break;
          continue;
        }
        await budget.settle(hold, r, t.slot, true);
        return { ...r, served: { tenantId, tier, slot: t.slot, failed } };
      }
      throw new LekhaAiUnavailableError(failed);
    };
    return { ok: true, model: Object.freeze({ tenantId, tier, chat }) };
  };
}

/** โมเดลของ Lekha AI สำหรับร้านนี้ */
export const lekhaModelFor = createLekhaModelGate();
