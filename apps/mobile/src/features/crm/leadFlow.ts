// เพิ่มลูกค้าใหม่เร็ว: บันทึก → เจอคนซ้ำ (เบอร์/อีเมลตรง) = ถามก่อน · "ไม่ใช่คนเดียวกัน" = บันทึกเป็นคนใหม่ด้วย force — ล้วน ไม่แตะ React
import { attempt } from "./net";
import { leadBody, type Created, type Person } from "./wire";

export type LeadResult = { kind: "created"; id: string } | { kind: "dup"; existing: Person; reason: "PHONE" | "EMAIL" | null } | { kind: "failed"; error: unknown };

export function leadFlow(deps: { send(body: Record<string, unknown>, key: string): Promise<Created>; newKey(): string }) {
  const tries = attempt(deps.newKey);
  const run = async (name: string, contact: string, force: boolean): Promise<LeadResult> => {
    const body: Record<string, unknown> = { ...leadBody(name, contact), ...(force ? { force: true } : {}) };
    try {
      const r = await deps.send(body, tries.keyFor(body));
      tries.settled();
      // created:false = เซิร์ฟเวอร์ไม่ได้เพิ่ม (มีคนนี้อยู่แล้ว) — ต้องถามคนก่อน ไม่ใช่บอกว่าบันทึกแล้ว
      if (!r.created && r.existing) return { kind: "dup", existing: r.existing, reason: r.reason };
      return { kind: "created", id: r.id };
    } catch (e) {
      tries.settled(e);
      return { kind: "failed", error: e };
    }
  };
  return {
    save: (name: string, contact: string) => run(name, contact, false),
    /** ไม่ใช่คนเดียวกัน */
    saveAsNew: (name: string, contact: string) => run(name, contact, true),
  };
}
