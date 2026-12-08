// branding/tokens.ts — ทางอ่านโทเคนธีม (ไม่มีการเขียน · ไม่ import audit/outbox) แยกจาก service.ts
// เหตุผล (RUN TRIPS W1.5c · ข้อเสนอ): service.ts มี `await import("@/lib/outbox-consumers")` ในทางเขียน ⇒ หน้าสาธารณะที่ import ทางอ่าน
//   ลากกราฟทั้งแอป (ai → account/ui.tsx → client component บัญชี) เข้าชุด chunk ของหน้า · service.ts re-export ทุกชื่อเดิม
import type { NavTone } from "@prisma/client";
import { prisma, tenantDb } from "@/lib/core/db";
import { fgAlpha, isHex, pickReadableFg, softOf, FG_DARK, FG_LIGHT } from "./color";

export type PublicBranding = {
  displayName: string;
  logoUrl: string | null;
  brandColor: string | null;
  /** สีตัวอักษรที่อ่านออกบน brandColor — null เมื่อไม่มีสี (B4) */
  brandFg: string | null;
};

/** โทเคนธีมสำเร็จรูป — ผู้ใช้ทุกฝั่ง (เว็บ/หน้าร้าน/เอกสาร/แอป) รับชุดนี้ชุดเดียว */
export type BrandingTokens = {
  displayName: string;
  logoUrl: string | null;
  /** สีหลักของกิจการ (#RRGGBB) */
  accent: string;
  /** สีตัวอักษรบนสีหลัก — คำนวณจาก contrast ไม่ใช่เดา */
  accentFg: string;
  /** สีหลักแบบจาง 8% (พื้นชิป/แถวที่เลือก) */
  accentSoft: string;
  navTone: NavTone;
  /** พื้นแถบเมนู/รางไอคอน */
  navBg: string;
  /** ตัวอักษรหลักบนแถบเมนู */
  navFg: string;
  /** ตัวอักษรรอง/ไอคอนจาง บนแถบเมนู */
  navFg2: string;
  /** พื้นของรายการที่ถูกเลือกบนแถบเมนู */
  navOn: string;
  applyStorefront: boolean;
  applyMobile: boolean;
  /** true = ร้านยังไม่เลือกสีแบรนด์ → ใช้ธีมปริยายของแพลตฟอร์ม */
  isDefault: boolean;
};

// ── ค่าปริยายของแพลตฟอร์ม (ร้านที่ยังไม่ตั้งธีม เห็นหน้าตาเหมือนเดิมทุกประการ) ──
const DEFAULT_ACCENT = "#1d4ed8";
const LIGHT_NAV = { navBg: "#fafafa", navFg: FG_DARK, navFg2: "#737373", navOn: "#ffffff" } as const;
const DARK_NAV = { navBg: "#111827", navFg: "#f9fafb", navFg2: "#9ca3af", navOn: "rgba(255, 255, 255, 0.1)" } as const;

export const NAV_TONES = ["LIGHT", "BRAND", "DARK"] as const;
export const isNavTone = (v: unknown): v is NavTone =>
  typeof v === "string" && (NAV_TONES as readonly string[]).includes(v);

// ─────────────────────────────────────────────────────────────────────────────
// แคชโทเคนธีมในหน่วยความจำ (ต่อร้าน · TTL 60 วิ)
//
// 🔴 ทำไมต้องมี: โทเคนถูกอ่าน **ทุกคำขอ** (layout ของทุกหน้า + ทุก membership ใน /api/mobile/me)
//    แต่เปลี่ยนปีละไม่กี่ครั้ง ⇒ ไม่แคช = query ฟรี ๆ ต่อการเปิดหน้าจอ 1 ครั้ง
// 🔴 TTL สั้น (60 วิ) + invalidate ตอนบันทึก ⇒ คนกดบันทึกเห็นผลทันทีในอินสแตนซ์ที่กด
//    ส่วนอินสแตนซ์อื่น (serverless หลายตัว) รอไม่เกิน 60 วิ · outbox `tenant.branding.updated`
//    เป็นตัวบอกอินสแตนซ์/แอปให้ล้างแคชของตัวเองอีกชั้น
// ─────────────────────────────────────────────────────────────────────────────
const TOKENS_TTL_MS = 60_000;
const tokensCache = new Map<string, { at: number; tokens: BrandingTokens }>();

/** ล้างแคชธีมของร้าน (ไม่ส่ง tenantId = ล้างทั้งโปรเซส — ใช้ในข้อสอบ/สคริปต์) */
export function invalidateBrandingCache(tenantId?: string): void {
  if (tenantId) tokensCache.delete(tenantId);
  else tokensCache.clear();
}

/** สร้างโทเคนจากแถว (pure — ทดสอบง่าย และเป็นสูตรเดียวของทั้งระบบ) */
function tokensFrom(
  row: {
    displayName: string | null;
    logoUrl: string | null;
    brandColor: string | null;
    brandFg: string | null;
    navTone: NavTone;
    applyStorefront: boolean;
    applyMobile: boolean;
  } | null,
  tenantName: string,
): BrandingTokens {
  const accent = row?.brandColor && isHex(row.brandColor) ? row.brandColor : DEFAULT_ACCENT;
  // brandFg ที่เก็บไว้เชื่อได้เฉพาะเมื่อเป็น hex ที่ระบบเลือกเอง — ไม่งั้นคำนวณใหม่
  const accentFg =
    row?.brandFg === FG_LIGHT || row?.brandFg === FG_DARK ? row.brandFg : pickReadableFg(accent);
  const navTone: NavTone = row?.navTone ?? "LIGHT";

  let nav: { navBg: string; navFg: string; navFg2: string; navOn: string };
  if (navTone === "BRAND") {
    nav = {
      navBg: accent,
      navFg: accentFg,
      navFg2: fgAlpha(accentFg, 0.72),
      navOn: fgAlpha(accentFg, 0.16),
    };
  } else if (navTone === "DARK") {
    nav = { ...DARK_NAV };
  } else {
    nav = { ...LIGHT_NAV };
  }

  return {
    displayName: row?.displayName?.trim() || tenantName,
    logoUrl: row?.logoUrl ?? null,
    accent,
    accentFg,
    accentSoft: softOf(accent),
    navTone,
    ...nav,
    applyStorefront: row?.applyStorefront ?? true,
    applyMobile: row?.applyMobile ?? true,
    isDefault: !row?.brandColor,
  };
}

/**
 * โทเคนธีมของร้าน — จุดเดียวที่ทุกฝั่งเรียกใช้ (แคช 60 วิ)
 * ร้านที่ยังไม่ตั้งอะไรเลย → ค่าปริยายของแพลตฟอร์ม + ชื่อร้านเป็น displayName
 */
export async function getBrandingTokens(tenantId: string): Promise<BrandingTokens> {
  const hit = tokensCache.get(tenantId);
  if (hit && Date.now() - hit.at < TOKENS_TTL_MS) return hit.tokens;

  const [row, tenant] = await Promise.all([
    tenantDb({ tenantId }).tenantBranding.findUnique({ where: { tenantId } }),
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
  ]);
  const tokens = tokensFrom(row, tenant?.name ?? "");
  tokensCache.set(tenantId, { at: Date.now(), tokens });
  return tokens;
}

// สำหรับ storefront สาธารณะ — รับ tenantId ตรง ๆ
// ยังไม่ตั้งแบรนด์ (หรือ displayName ว่าง) → default ใช้ชื่อ tenant
// 🔴 applyStorefront = false → หน้าร้านกลับไปใช้หน้าตาปริยาย (ไม่มีสี/โลโก้ของร้าน)
//    แต่ **ชื่อที่แสดงยังใช้** เพราะเป็นชื่อกิจการ ไม่ใช่ธีม (ลูกค้าต้องรู้ว่าจองกับใคร)
export async function getPublicBranding(tenantId: string): Promise<PublicBranding> {
  const t = await getBrandingTokens(tenantId);
  if (!t.applyStorefront) {
    return { displayName: t.displayName, logoUrl: null, brandColor: null, brandFg: null };
  }
  // ยังไม่เลือกสี = null เหมือนเดิม (หน้าร้านมีค่าปริยายของตัวเอง — ห้ามยัด #1d4ed8 ให้)
  const brandColor = t.isDefault ? null : t.accent;
  return {
    displayName: t.displayName,
    logoUrl: t.logoUrl,
    brandColor,
    brandFg: brandColor ? t.accentFg : null,
  };
}
