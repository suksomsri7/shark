// nav-access.ts — U15/G8 ▸ ซ่อนแท็บ/ลิงก์ที่พาไปหน้าซึ่งผู้ใช้เข้าไม่ได้ (หน้า 404 ตามสิทธิ์)
//   ใช้ทะเบียนเดียวกับด่านหน้า (`ACCOUNT_PAGE_PERMISSIONS` ใน guard.ts) + `accountCan` ตัวเดียวกัน ⇒ ซ่อน = ตรงกับที่เข้าได้จริง
//   🔴 เป็นแค่ผิวหน้า — ด่านจริงยังอยู่ที่ `loadAccountSystem({can})` ของแต่ละหน้า (ไม่ได้แทนด่าน)
import { ACCOUNT_PAGE_PERMISSIONS } from "./guard";
import { accountCan } from "./access";
import type { AccountNavGroup, AccountNavItem } from "./nav";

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
  return perm ? accountCan(auth, perm) : true;
}

/** กรองเมนูหมวดตามสิทธิ์ — หมวดที่ไม่เหลือรายการเปิดได้ถูกตัดทิ้ง · href ของหมวดย้ายไปรายการแรกที่เปิดได้ */
export function filterNavGroups(auth: Auth, base: string, groups: AccountNavGroup[]): AccountNavGroup[] {
  const out: AccountNavGroup[] = [];
  for (const g of groups) {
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
