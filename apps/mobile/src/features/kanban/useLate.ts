// คำสั่งของการ์ดที่ปิดไปแล้วเพิ่งล้ม ⇒ จอที่อยู่ข้างหน้าบอกผู้ใช้ (จอที่ถูกทับ/อยู่โซนอื่นรอจนได้โฟกัส)
import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { onLate } from "./bus";
import { useKbT } from "./strings";
import { lateText } from "./useCard";

export function useLateFails(tenantId: string, say: (text: string) => void): void {
  const { user } = useAuth();
  const t = useKbT();
  const ref = useRef({ say, t });
  ref.current = { say, t };
  const owner = `${user?.id ?? ""}:${tenantId}`;
  useFocusEffect(useCallback(() => onLate(owner, null, (l) => ref.current.say(lateText(l, ref.current.t))), [owner]));
}
