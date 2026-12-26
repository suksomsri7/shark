// คำสั่งเขียนของแผ่นในดีลที่มีผลมากกว่า "สำเร็จ/ล้ม" — ล้วน ไม่แตะ React · ใช้ทั้งในจอ (useDeal) และข้อสอบ
import type { Why } from "./api";
import { bodyOfDeal, linesRisk, linesStep, linesWhy, type LinesBody } from "./dealMoney";
import type { Deal } from "./dealStore";
import { codeOf } from "./net";
import type { CrmKey } from "./strings";

export type Asked = { why: Why | null; /** ยื่นขออนุมัติแล้ว ดีลยังไม่เปลี่ยน */ asked: boolean };
/** 409 approval_required = ยื่นคำขอไปแล้ว ⇒ จบ ไม่ใช่ล้ม (ให้กดซ้ำ = คำขออีกใบ) · `run` ส่งคำสั่งผ่าน `watch` */
export async function withApproval(run: (watch: <R>(go: () => Promise<R>) => Promise<R>) => Promise<Why | null>): Promise<Asked> {
  let asked = false;
  const why = await run(async (go) => {
    try {
      return await go();
    } catch (e) {
      if (codeOf(e) === "approval_required") asked = true;
      throw e;
    }
  });
  return asked ? { why: null, asked } : { why, asked };
}

export type LinesSaved = Asked & { /** ไม่ได้ส่งเพราะของจริงเปลี่ยนไปแล้ว: เริ่มใหม่จากของจริงใบนี้ */ now: Deal | null };
/** บันทึกรายการสินค้าทั้งชุด: อ่านของจริงก่อนทุกครั้ง (ดู linesStep) — อ่านไม่ได้ = ไม่ส่ง
 *  🔴 ของจริงที่เพิ่งอ่านต้องผ่านเงื่อนไขเดียวกับปุ่ม (linesWhy): มีคำขอส่วนลดรออยู่ = ส่งแล้วคำขอนั้นถูกล้างเงียบ (เซิร์ฟเวอร์ applyLinesInTx)
 *  `sure` = ผู้ใช้ยืนยันแล้วว่ามูลค่าเดิมจะหาย · `tried` = ครั้งก่อนไม่รู้ผล ⇒ อ่านไม่ได้ก็ยังพูดไม่ได้ว่ายังไม่ได้บันทึก */
export async function saveLinesFlow(o: { base: LinesBody; mine: LinesBody; tried: boolean; read(): Promise<Deal>; write(): Promise<Asked>; whyRead(e: unknown): Why; clash: string; sure: boolean; say(k: CrmKey): string }): Promise<LinesSaved> {
  let now: Deal;
  try {
    now = await o.read();
  } catch (e) {
    const w = o.whyRead(e);
    return { why: o.tried ? { ...w, unsure: true } : { ...w, unsure: false }, asked: false, now: null };
  }
  const step = linesStep({ base: o.base, now: bodyOfDeal(now), mine: o.mine });
  const off = linesWhy(now);
  if (step === "already" && off !== "waitApproval") return { why: null, asked: false, now: null };
  const refuse = (text: string): LinesSaved => ({ why: { text, unsure: false }, asked: false, now });
  if (off) return refuse(o.say(off));
  if (step === "clash") return refuse(o.clash);
  const risk = linesRisk(o.mine, now);
  if (risk === "offOnly") return refuse(o.say("offNeedsItem"));
  if (risk === "empty" && !o.sure) return refuse(o.say("emptyChanged"));
  return { ...(await o.write()), now: null };
}
