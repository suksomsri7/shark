// trips-scope-info.mts — ที่เดียวของ "ข้อตรวจขอบเขต → ข้อมูล" ของชุดตรวจ TRIPS (ledger/TRIPS-PROCESS-LEAN.md §2 · เจ้าของเห็นชอบ 7 ธ.ค. 2569)
//   ข้อตรวจที่ผล ผ่าน/แดง ขึ้นกับ git diff / merge-base / numstat เทียบ session/trips · main · BASE ที่ตรึงไว้ หรือกับตารางตัวช่วยเลน (trips-lane-*.mts)
//   ไม่ใช่ด่านอีกต่อไป: ตัวข้อยังคำนวณและพิมพ์สิ่งที่พบ (บรรทัดขึ้นต้น "ℹ️ scope:") แต่นับว่าผ่านเสมอ
//   หา: grep -n "scopeInfo(" scripts/qc-trips-*.mts   ·   ในผลรัน: grep "ℹ️ scope:" <log>
//   🔴 ห้ามใช้ครอบข้อที่ตรวจพฤติกรรม (ผลบริการ · สถานะฐาน · HTML ที่เรนเดอร์ · ตัวเลขเงิน) หรือกฎคงที่ที่ไม่ขึ้นกับ diff
//   🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)

export const SCOPE_INFO_TAG = "ℹ️ scope:";

const msgOf = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 600);

/**
 * รันตัวข้อขอบเขตเดิม (`body`) แล้วพิมพ์ผลเป็นข้อมูล — ไม่โยนข้อผิดพลาดเลย (ข้อที่ครอบจึงนับผ่านในตัวนับของชุด)
 * ใช้: `await st("S-3", name, () => scopeInfo("S-3", () => { …ตัวข้อเดิม… }))`
 * คืน true ถ้าตัวข้อเดิมจะผ่าน (ไว้พิมพ์/ทดสอบ เท่านั้น ห้ามนำไปตัดสินผ่าน/แดง)
 */
export async function scopeInfo(id: string, body: () => unknown | Promise<unknown>): Promise<boolean> {
  try {
    await body();
    console.log(`  ${SCOPE_INFO_TAG} [${id}] ไม่พบไฟล์/บรรทัดนอกขอบเขตเดิม`);
    return true;
  } catch (e) {
    console.log(`  ${SCOPE_INFO_TAG} [${id}] (ไม่ใช่ด่าน) ${msgOf(e)}`);
    return false;
  }
}

/** แบบ sync สำหรับชุดที่ตัวข้อเป็นค่าบูลีน/ฟังก์ชัน sync — ความหมายเดียวกับ scopeInfo */
export function scopeInfoSync(id: string, body: () => unknown): boolean {
  try {
    const r = body();
    if (r === false) { console.log(`  ${SCOPE_INFO_TAG} [${id}] (ไม่ใช่ด่าน) ตัวข้อเดิมให้ false`); return false; }
    console.log(`  ${SCOPE_INFO_TAG} [${id}] ไม่พบไฟล์/บรรทัดนอกขอบเขตเดิม`);
    return true;
  } catch (e) {
    console.log(`  ${SCOPE_INFO_TAG} [${id}] (ไม่ใช่ด่าน) ${msgOf(e)}`);
    return false;
  }
}
