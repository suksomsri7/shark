"use client";
// components/book/BookLiveRefresh.tsx — ส่วนรีเฟรชของตัวเกาะที่ว่างสด (RUN TRIPS W1.5b r4 · มติรอบ 12 O1)
// ไฟล์นี้ถูกโหลดด้วย import() ตอนตัวเกาะตัดสินว่าต้องรีเฟรช (หรือลูกค้ากดปุ่มอัปเดต) เท่านั้น ⇒ next/navigation ไม่อยู่ใน JS หน้าแรก
// n = จำนวนครั้งที่ขอรีเฟรช · mount ครั้งแรก (n ≥ 1) และทุกครั้งที่ n เพิ่ม ⇒ router.refresh() หนึ่งครั้ง · ถอดตัวเกาะ ⇒ ถอดตัวนี้ด้วย (N5)
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function BookLiveRefresh({ n }: { n: number }) {
  const router = useRouter();
  useEffect(() => {
    if (n > 0) router.refresh();
  }, [n, router]);
  return null;
}
