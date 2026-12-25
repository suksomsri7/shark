// เปิดแผ่นที่ "ตั้งค่า" = ถามค่าจริงเงียบ ๆ หนึ่งครั้ง · ปุ่มกดไม่ได้จนรู้ค่า (จออาจเปิดค้างจนเก่ากว่าของจริง)
import { useCallback, useEffect, useState } from "react";
import type { Seen } from "./entityStore";

export type Fresh = { state: "wait" | "ok" | "fail"; retry: () => void };
export function useFresh(store: { fresh(on: Seen): () => void } | null): Fresh {
  const [state, setState] = useState<Fresh["state"]>("wait");
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!store) return;
    setState("wait");
    return store.fresh((ok) => setState((was) => (ok || was === "ok" ? "ok" : "fail"))); // รู้ค่าแล้ว โหลดเบื้องหลังล้มทีหลังไม่ล็อกปุ่มคืน
  }, [store, n]);
  return { state, retry: useCallback(() => setN((x) => x + 1), []) };
}
