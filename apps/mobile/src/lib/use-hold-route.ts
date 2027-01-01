// จอที่ถือของกู้ไม่ได้ (PIN ครั้งเดียว · งานเงินที่ส่งแล้วยังไม่ตอบ) ประกาศว่า "ห้ามถอด" ตลอดเวลาที่ `on` — กติกาและผู้เคารพอยู่ที่ ./zone-stack (holdRoute)
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useNavigation, useRoute } from "expo-router";
import { heldUnder, holdRoute, onHolds } from "./zone-stack";

export function useHoldRoute(on: boolean, pin = false, who?: string): void {
  const { key } = useRoute();
  useEffect(() => (on ? holdRoute(key, { pin, who }) : undefined), [on, key, pin, who]);
}

type Nav = { getState: () => Parameters<typeof heldUnder>[0] & { key: string }; addListener: (type: "state" | "focus", f: () => void) => () => void; dispatch: (a: object) => void };

/** จอห้ามถอดของ `who` ที่ค้างอยู่ใต้จอนี้ · `go` = ถอยกลับไปจอเดิมจอนั้น (ไม่สร้างจอใหม่) */
export function useHeldUnder(who: string): { pin: boolean; go: () => void } | null {
  const { key } = useRoute();
  const nav = useNavigation() as unknown as Nav;
  const sub = useCallback(
    (f: () => void) => {
      const off = [onHolds(f), nav.addListener("state", f), nav.addListener("focus", f)];
      return () => off.forEach((x) => x());
    },
    [nav],
  );
  const snap = () => {
    const h = heldUnder(nav.getState(), key, who);
    return h ? `${h.back}:${h.pin ? 1 : 0}` : "";
  };
  const at = useSyncExternalStore(sub, snap, snap);
  if (!at) return null;
  const [back, pin] = at.split(":").map(Number);
  return { pin: pin === 1, go: () => nav.dispatch({ type: "POP", payload: { count: back }, target: nav.getState().key }) };
}
