// คำสั่งเขียนของแผ่นในดีลที่มีผลมากกว่า "สำเร็จ/ล้ม" — ล้วน ไม่แตะ React · ใช้ทั้งในจอ (useDeal) และข้อสอบ
import type { Why } from "./api";
import { bodyOfDeal, linesStep, type LinesBody } from "./dealMoney";
import type { Deal } from "./dealStore";
import { codeOf } from "./net";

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

export type LinesSaved = Asked & { /** คนอื่นแก้ไปก่อน: เริ่มใหม่จากของจริงใบนี้ */ now: Deal | null };
/** บันทึกรายการสินค้าทั้งชุด: อ่านของจริงก่อนทุกครั้ง (ดู linesStep) — อ่านไม่ได้ = ไม่ส่ง
 *  `tried` = ครั้งก่อนไม่รู้ผล ⇒ อ่านไม่ได้ก็ยังพูดไม่ได้ว่ายังไม่ได้บันทึก */
export async function saveLinesFlow(o: { base: LinesBody; mine: LinesBody; tried: boolean; read(): Promise<Deal>; write(): Promise<Asked>; whyRead(e: unknown): Why; clash: string }): Promise<LinesSaved> {
  let now: Deal;
  try {
    now = await o.read();
  } catch (e) {
    const w = o.whyRead(e);
    return { why: o.tried ? { ...w, unsure: true } : { ...w, unsure: false }, asked: false, now: null };
  }
  const step = linesStep({ base: o.base, now: bodyOfDeal(now), mine: o.mine });
  if (step === "already") return { why: null, asked: false, now: null };
  if (step === "clash") return { why: { text: o.clash, unsure: false }, asked: false, now };
  return { ...(await o.write()), now: null };
}
