// คำสั่งของการ์ดที่ปิดไปแล้วเพิ่งล้ม ⇒ จอที่อยู่ข้างหน้าบอกผู้ใช้ (จอที่ถูกทับ/อยู่โซนอื่นรอจนได้โฟกัส)
import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { onLate, type Late } from "./bus";
import { useKbT } from "./strings";
import { lateText } from "./lateText";

/** ตั้งวันล้มหลายใบไล่กันมา: ข้อความใหม่รวมใบก่อนที่เพิ่งบอกไป (จอนี้มีแถบเดียว ใบหลังจึงทับใบก่อน) */
const TOGETHER_MS = 12_000;
/** `news` = เฉพาะที่เพิ่งมา (จอที่เก็บข้อความล้มเองเป็นใบ ๆ) */
export function useLateFails(tenantId: string, say: (text: string, news: Late[]) => void): void {
  const { user } = useAuth();
  const t = useKbT();
  const ref = useRef({ say, t });
  ref.current = { say, t };
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const told = useRef<{ at: number; l: Late[] }>({ at: 0, l: [] });
  useFocusEffect(
    useCallback(
      () =>
        onLate(owner, null, (l) => {
          const now = Date.now();
          const before = now - told.current.at < TOGETHER_MS ? told.current.l.filter((x) => x.dates !== undefined && !l.some((y) => y.cardId === x.cardId)) : [];
          told.current = { at: now, l: [...before, ...l] };
          ref.current.say(lateText(told.current.l, ref.current.t), l);
        }),
      [owner],
    ),
  );
}
