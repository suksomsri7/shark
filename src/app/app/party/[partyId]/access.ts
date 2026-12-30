// access.ts — ตัวตัดสินของหน้าโปรไฟล์ผู้ติดต่อ `/app/party/{id}`: เปิดได้ไหม · เห็นข้อมูลติดต่อไหม (บริสุทธิ์ ไม่แตะฐาน · ข้อสอบ `scripts/qc-party-page-gate.mts`)

/** มีคีย์สิทธิ์สักตัวที่ขึ้นต้นด้วย prefix นี้ไหม (เช่น "crm.") — ค่าอื่นที่ไม่ใช่ `true` ไม่นับ */
function hasPermPrefix(permissions: Record<string, unknown>, prefix: string): boolean {
  return Object.entries(permissions).some(([k, v]) => k.startsWith(prefix) && v === true);
}

/** เห็นเบอร์/อีเมล/เลขผู้เสียภาษี/ที่อยู่ = OWNER/MANAGER หรือมีคีย์ `crm.*` / `member.*` */
export function canSeePartyContact(role: string, permissions: Record<string, unknown>): boolean {
  return role === "OWNER" || role === "MANAGER" || hasPermPrefix(permissions, "crm.") || hasPermPrefix(permissions, "member.");
}

/**
 * เปิดหน้าได้ = เห็นข้อมูลติดต่อได้ หรือมีคีย์บอร์ดงานคู่กับ `account.*` / `party.*` (เห็นแค่ชื่อ + งานที่เชื่อม) — คลุมคนที่เห็นการ์ดและผ่าน
 * ด่าน `LINK_TYPES.PARTY.canView` ไม่ให้ปุ่ม "เปิด" บนการ์ดพาไปหน้าไม่พบ · คีย์บัญชีอย่างเดียวไม่มีทางมาหน้านี้ จึงเปิดไม่ได้
 * 🔴 คีย์บอร์ดงานอย่างเดียวเปิดไม่ได้ (คำสั่งเจ้าของ 27 ธ.ค. 2569 แทน K3.4): ไม่งั้นรหัสผู้ติดต่อจากแถวเชื่อมที่ปิดชื่อไว้ เอามาเปิดดูชื่อที่นี่ได้
 */
export function canOpenParty(role: string, permissions: Record<string, unknown>): boolean {
  return (
    canSeePartyContact(role, permissions) ||
    (hasPermPrefix(permissions, "kanban.") && ["account.", "party."].some((m) => hasPermPrefix(permissions, m)))
  );
}
