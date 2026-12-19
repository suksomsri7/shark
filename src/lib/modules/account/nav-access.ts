// nav-access.ts — U15/G8 ▸ ซ่อนแท็บ/ลิงก์ที่พาไปหน้าซึ่งผู้ใช้เข้าไม่ได้ (หน้า 404 ตามสิทธิ์)
//   ใช้ทะเบียนเดียวกับด่านหน้า (`ACCOUNT_PAGE_PERMISSIONS` ใน guard.ts) + `accountCan` ตัวเดียวกัน ⇒ ซ่อน = ตรงกับที่เข้าได้จริง
//   🔴 เป็นแค่ผิวหน้า — ด่านจริงยังอยู่ที่ `loadAccountSystem({can})` ของแต่ละหน้า (ไม่ได้แทนด่าน)
import { ACCOUNT_PAGE_PERMISSIONS } from "./guard";
import { accountCan } from "./access";
import { docSideAction } from "./doc-side";
import { ACCOUNT_NAV, type AccountNavGroup, type AccountNavItem } from "./nav";

type Auth = Parameters<typeof accountCan>[0];

const PAGE_KEYS = Object.entries(ACCOUNT_PAGE_PERMISSIONS)
  .filter(([k]) => k === "page.tsx" || k.endsWith("/page.tsx"))
  .map(([k, perm]) => ({ segs: k === "page.tsx" ? [] : k.slice(0, -"/page.tsx".length).split("/"), perm }));

/** สิทธิ์ที่หน้านี้ต้องมี (null = ไม่อยู่ในทะเบียน) — `sub` = path ใต้ /account ไม่รวม query */
export function accountPagePermission(sub: string): string | null {
  const segs = sub.split("/").filter(Boolean);
  let best: { score: number; perm: string } | null = null;
  for (const k of PAGE_KEYS) {
    if (k.segs.length !== segs.length) continue;
    let score = 0;
    let ok = true;
    for (let i = 0; i < segs.length; i++) {
      if (k.segs[i].startsWith("[")) continue;
      if (k.segs[i] !== segs[i]) {
        ok = false;
        break;
      }
      score++;
    }
    if (ok && (!best || score > best.score)) best = { score, perm: k.perm };
  }
  return best?.perm ?? null;
}

/** ลิงก์นี้เปิดได้ไหม — href นอกโมดูลบัญชี/"#" = ปล่อยผ่าน */
export function canOpenAccountHref(auth: Auth, base: string, href: string): boolean {
  if (!href.startsWith(`${base}/`) && href !== base) return true;
  const sub = href.slice(base.length).split(/[?#]/)[0];
  const perm = accountPagePermission(sub);
  if (!perm) return true;
  // audit 1214 รอบ 2 (A) ▸ "a|b" = หน้าที่ใช้ร่วมสองฝั่ง (ผ่านเมื่อข้อใดข้อหนึ่งผ่าน) · docs/<ชนิดฝั่งจ่าย> = คีย์ฝั่งรายจ่าย ◂
  const docsType = sub.split("/").filter(Boolean)[0] === "docs" ? sub.split("/").filter(Boolean)[1] : null;
  return perm.split("|").some((p) => accountCan(auth, docSideAction(p, docsType)));
}

/** กรองเมนูหมวดตามสิทธิ์ — หมวดที่ไม่เหลือรายการเปิดได้ถูกตัดทิ้ง · href ของหมวดย้ายไปรายการแรกที่เปิดได้ */
export function filterNavGroups(auth: Auth, base: string, groups: AccountNavGroup[]): AccountNavGroup[] {
  const out: AccountNavGroup[] = [];
  for (const g of groups) {
    // audit 1214 S2-A (ของค้างรอบ 2) ▸ แท็บฝั่งรายรับ/รายจ่ายแสดงเมื่อดูฝั่งนั้นได้เท่านั้น — รายการที่ใช้ร่วม (เอกสารประจำ · นำเข้า)
    //   มีอยู่ในทั้งสองแท็บ ⇒ ยังเข้าถึงได้จากแท็บของฝั่งที่ผู้ใช้ดูได้ (เดิมพนักงานขายเห็นแท็บ "รายจ่าย" ที่มีแต่เอกสารประจำ) ◂
    if (g.key === "expense" && !accountCan(auth, "account.expense.view")) continue;
    if (g.key === "revenue" && !accountCan(auth, "account.doc.view")) continue;
    const items: AccountNavItem[] = [];
    for (const it of g.items) {
      if (it.status === "ready" && !canOpenAccountHref(auth, base, it.href)) continue;
      const flyout = it.flyout?.filter((f) => canOpenAccountHref(auth, base, f.href));
      items.push(flyout ? { ...it, flyout } : it);
    }
    // กลุ่มที่เป็นลิงก์ตรง (ไม่มีรายการย่อย เช่น "หน้าหลัก") → เหลือเมื่อเปิดหน้าปลายทางได้
    if (g.items.length === 0) {
      if (canOpenAccountHref(auth, base, g.href)) out.push(g);
      continue;
    }
    if (!items.some((i) => i.status === "ready")) continue;
    const first = items.find((i) => i.status === "ready");
    out.push({ ...g, items, href: canOpenAccountHref(auth, base, g.href) ? g.href : (first?.href ?? g.href) });
  }
  return out;
}

/** ลิงก์ที่เปิดได้ หรือ null (ผู้เรียกเรนเดอร์เป็นข้อความธรรมดา — ห้ามใช้ "#" ที่ยังกดได้) */
export function allowedAccountHref(auth: Auth, base: string, href: string): string | null {
  return canOpenAccountHref(auth, base, href) ? href : null;
}

/**
 * UR8 — แหล่งเมนูกลางตัวเดียวที่รู้สิทธิ์ สำหรับทุกพื้นผิวนำทางของโมดูลบัญชี
 *   (แถบแท็บ · ⌘K สร้างด่วน · breadcrumb · เมนู "+ สร้างเอกสาร" หน้าหลัก) — ทุกที่อ่านจากก้อนนี้ ไม่สร้าง ACCOUNT_NAV เอง
 *   `all` = ชุดเต็ม (ใช้หา "ชื่อหน้า" ปัจจุบันเท่านั้น) · `groups` = เฉพาะที่เปิดได้ · `allowedHrefs` = ลิงก์หมวด/รายการที่เปิดได้
 *   🔴 ผิวหน้าเท่านั้น — ด่านจริงคือ loadAccountSystem({can}) ของแต่ละหน้า
 */
export function accountNavFor(auth: Auth, base: string, vatRegistered: boolean) {
  const all = ACCOUNT_NAV(base, vatRegistered);
  const groups = filterNavGroups(auth, base, all);
  const allowedHrefs: string[] = [];
  for (const g of groups) {
    allowedHrefs.push(g.href);
    for (const it of g.items) if (it.status === "ready") allowedHrefs.push(it.href);
  }
  return { all, groups, allowedHrefs };
}

/** เมนู "+ สร้างเอกสาร" (หน้าหลัก) — ตัดชนิดที่ผู้ใช้เปิดฟอร์มสร้างไม่ได้ */
export function filterCreateMenu<T extends { href: string }>(auth: Auth, base: string, menu: { revenue: T[]; expense: T[] }) {
  return {
    revenue: menu.revenue.filter((i) => canOpenAccountHref(auth, base, i.href)),
    expense: menu.expense.filter((i) => canOpenAccountHref(auth, base, i.href)),
  };
}
