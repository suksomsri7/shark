"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { findActiveNav, type AccountNavGroup } from "@/lib/modules/account/nav";
import { useBreadcrumbTail } from "./breadcrumb-tail";

// breadcrumb ใต้แถบเมนูบัญชี — "บัญชี › รายรับ › ใบแจ้งหนี้" (SPEC §1) — ลิงก์ทุกระดับยกเว้นตัวสุดท้าย
export function AccountBreadcrumb({ groups, base, allowedHrefs }: { groups: AccountNavGroup[]; base: string; allowedHrefs?: string[] }) {
  // UR8: ชื่อหน้าหาจากชุดเต็ม แต่ "ลิงก์" ของหมวด/รายการแสดงเฉพาะที่ผู้ใช้เปิดได้ (แหล่งกลาง accountNavFor) — ไม่ได้ = ข้อความเฉย ๆ
  const linkable = (href: string) => (allowedHrefs ? (allowedHrefs.includes(href) ? href : undefined) : href);
  const pathname = usePathname();
  const active = findActiveNav(pathname, base, groups);
  // WO 3.4: หน้ารายละเอียดเติมชื่อของแถวที่เปิดอยู่ต่อท้าย (g6: "บัญชี › ผู้ติดต่อ › ปิยธิดา อินสุ่ม")
  const tail = useBreadcrumbTail();

  const crumbs: { label: string; href?: string }[] = [{ label: "บัญชี", href: base }];
  // WO 9.4 — /help ไม่ได้ลงทะเบียนใน ACCOUNT_NAV (เข้าถึงผ่าน ⌘K/เช็กลิสต์เท่านั้น ไม่ใช่เมนูหลัก 9 หมวด)
  // ⇒ findActiveNav หาไม่เจอ ถ้าไม่ตัดเคสนี้ก่อนจะตกไป fallback "หน้าหลัก" ทำให้ดูเหมือนอยู่หน้าอื่น
  if (pathname === `${base}/help`) {
    crumbs.push({ label: "วิธีใช้งาน" });
  } else if (!active || active.group.key === "home") {
    crumbs.push({ label: "หน้าหลัก" });
  } else {
    // WO 6.1: หมวด "บัญชี" ชื่อซ้ำกับรากพอดี ("บัญชี › บัญชี › ผังบัญชี") — f8 เขียน "บัญชี › ผังบัญชี"
    if (active.group.label !== crumbs[0].label) crumbs.push({ label: active.group.label, href: linkable(active.group.href) });
    // WO 3.4: ชื่อหมวดกับชื่อเมนูซ้ำกัน (เช่น "ผู้ติดต่อ › ผู้ติดต่อ") = ไม่ต้องซ้ำ — f5/g6 วาดไว้ระดับเดียว
    if (active.item && active.item.label !== active.group.label)
      crumbs.push({ label: active.item.label, href: linkable(active.item.href) });
  }
  if (tail) crumbs.push({ label: tail });

  return (
    <nav data-testid="acc-breadcrumb" aria-label="breadcrumb" className="flex items-center gap-1.5 text-xs text-[color:var(--color-muted)]">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>›</span>}
          {c.href && i < crumbs.length - 1 ? (
            <Link href={c.href} className="hover:text-[color:var(--color-ink)] hover:underline">
              {c.label}
            </Link>
          ) : (
            <span className={i === crumbs.length - 1 ? "text-[color:var(--color-ink-soft)]" : ""}>{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export default AccountBreadcrumb;
