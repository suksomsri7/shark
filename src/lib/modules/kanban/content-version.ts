// content-version.ts — ตัวบอกรุ่นของเนื้อหาที่ผู้เรียกส่งกลับมาเป็น `ifContentVersion` (K3b · แยกไฟล์ใน K3s ให้ช่องข้อมูลใช้ร่วม)
import { createHmac } from "node:crypto";

/**
 * 🔴 K3c: เป็นตัวอักษร a–p ล้วน 32 ตัว (ไม่มีตัวเลข) — ผลของเครื่องมือผ่านตัวปิดเบอร์/เลขยาวของฐาน เลขฐานสิบหกเคยโดนปิดราว 5% แล้วส่งกลับมาไม่ตรงอีกเลย
 * 🔴 K3c: มีกุญแจของเซิร์ฟเวอร์ + id ใน `parts` — แบบไม่มีกุญแจใช้เดาเลขที่ถูกปิดกลับได้ (รู้ข้อความรอบ ๆ แล้วไล่เทียบ) · ห้ามถอดกลับเป็น hash ธรรมดา
 */
export function contentVersionOf(parts: unknown[]): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET missing or too short — card content version unavailable"); // ห้ามถอยไปใช้ค่าที่เดาได้
  const mac = createHmac("sha256", `kanban-content-version:v1:${secret}`).update(JSON.stringify(parts)).digest("hex").slice(0, 32);
  return mac.replace(/./g, (x) => "abcdefghijklmnop"[parseInt(x, 16)]!);
}

/** ช่องข้อมูลถูกแก้หลังจากที่ผู้เรียกอ่าน (K3s) — `latest` = ค่าล่าสุดเป็นข้อความ */
export class FieldChangedError extends Error {
  constructor(message: string, readonly latest: Record<string, string>) {
    super(message);
    this.name = "FieldChangedError";
  }
}
