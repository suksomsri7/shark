// จอที่ถือของกู้ไม่ได้ (PIN ครั้งเดียว · งานเงินที่ส่งแล้วยังไม่ตอบ) ประกาศว่า "ห้ามถอด" ตลอดเวลาที่ `on` — กติกาและผู้เคารพอยู่ที่ ./zone-stack (holdRoute)
import { useEffect } from "react";
import { useRoute } from "expo-router";
import { holdRoute } from "./zone-stack";

export function useHoldRoute(on: boolean): void {
  const { key } = useRoute();
  useEffect(() => (on ? holdRoute(key) : undefined), [on, key]);
}
