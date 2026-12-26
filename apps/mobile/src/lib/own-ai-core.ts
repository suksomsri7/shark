// สวิตช์ "AI ของเราเอง" (ใบ H3 · 23 ธ.ค.) — ตัวอ่านกลางตัวเดียวของแอป
//   ค่ามาจาก GET /api/mobile/me → features.ownAi · ไม่มีช่องนี้ (เซิร์ฟเวอร์รุ่นเก่า) หรือ false = ปิด
//   ทุกจุดที่ซ่อนจอ/ปุ่ม/ข้อความที่สื่อว่าเรามีผู้ช่วย AI เรียก useOwnAi() (React) หรือ getOwnAi() (นอก React) จากที่นี่เท่านั้น
//   ห้ามอ่าน me.features ตรงที่อื่น · ห้ามกระจายเงื่อนไขหลายแบบ
let value = false;
const listeners = new Set<() => void>();

/** ตั้งค่า (auth-context เรียกหลังโหลด /me · ล้างตอนออกจากระบบ) — ค่าอื่นนอกจาก true เป็นปิดทั้งหมด */
export function setOwnAi(v: unknown): void {
  const next = v === true;
  if (next === value) return;
  value = next;
  for (const l of listeners) l();
}

export function getOwnAi(): boolean {
  return value;
}

export function subscribeOwnAi(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** พาธ (ของ expo-router · ไม่มีกลุ่ม) ที่ต้องซ่อนเมื่อปิด — เข้าตรง (deep link/push เก่า) = พาไป "/" */
const HIDDEN_EXACT = new Set(["/secretary", "/secretary/new", "/secretary/scheduled", "/sessions", "/crm/scan-card", "/secretary/_gallery", "/secretary/_loader"]);
const HIDDEN_PREFIX = ["/secretary/room/", "/secretary/onboarding", "/chat/"];
const HIDDEN_SETTINGS = new Set(["rules", "knowledge", "quota", "secretary"]);

export function isHiddenWhenOff(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const p = (pathname.split("?")[0] ?? "").replace(/\/+$/, "") || "/";
  if (HIDDEN_EXACT.has(p)) return true;
  if (HIDDEN_PREFIX.some((x) => p === x.replace(/\/$/, "") || p.startsWith(x))) return true;
  const m = /^\/secretary\/settings\/([^/]+)$/.exec(p);
  return !!m && HIDDEN_SETTINGS.has(m[1]!);
}

/** ปลายทางแทนจอเลขา: ปิด = หน้าหลักของร้าน "/" (จอเดียวกับจอแรกตอนเปิดแอป · มติเจ้าของ 25 ธ.ค.: ไม่ใช่กล่องรออนุมัติ) · เปิด = พาธเดิม */
export function secretaryHome(on: boolean): string {
  return on ? "/secretary" : "/";
}

/** ปลายทาง "กลับหน้าหลัก" ณ ตอนนี้ (ใช้ในตัวจัดการที่ไม่ใช่ hook) */
export function secretaryHomeNow(): string {
  return secretaryHome(value);
}
