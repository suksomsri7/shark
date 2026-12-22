"use client";
// ตัวล็อกเดียวของหน้า "นักพัฒนา" (คีย์ API + webhook · RUN TRIPS A2.4 c2 r1) — ทำทีละงานทั้งหน้า จนรายการโหลดใหม่เสร็จ
// เหตุ: ผลของงานหนึ่ง (โหลดหน้าใหม่) ชนกับความลับที่อีกส่วนเพิ่งสร้าง · ปุ่มทุกปุ่มที่เขียน/โหลด ใช้ blocked เดียวกัน
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useOneTimeBox, type SecretBox } from "./one-time-box";

type DevLock = {
  /** งานที่กำลังทำ (ชื่อ) */
  busy: string | null;
  /** ห้ามเริ่มงานใหม่: มีงานค้าง · กล่องความลับเปิด · หน้ากำลังโหลดใหม่ */
  blocked: boolean;
  /** เริ่มงาน — false = ไม่ว่าง */
  start: (what: string) => boolean;
  end: () => void;
  reload: () => void;
  /** แสดงความลับ · ปิดกล่องแล้วเรียก onClose และโหลดรายการใหม่ */
  show: (b: SecretBox) => void;
};
const Ctx = createContext<DevLock | null>(null);
export function useDevLock(): DevLock {
  const v = useContext(Ctx);
  if (!v) throw new Error("DevLockProvider missing");
  return v;
}
/** โหลดหน้าใหม่นานกว่านี้ ⇒ ปลดล็อก (จอต้องไม่ค้าง · การตั้งสถานะยังปลุก React ที่พลาดสัญญาณโหลดเสร็จ — OQ285) */
const RELOAD_MAX_MS = 8_000;

export function DevLockProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const open = useOneTimeBox();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  const [late, setLate] = useState(false);
  // ref: กันกดซ้ำก่อนจอวาดใหม่
  const working = useRef(false);
  const reloading = useRef(false);
  useEffect(() => {
    if (!pending) {
      reloading.current = false;
      return;
    }
    const timer = setTimeout(() => {
      reloading.current = false;
      setLate(true);
    }, RELOAD_MAX_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);
  const blocked = busy !== null || showing || (pending && !late);
  const reload = () => {
    reloading.current = true;
    startTransition(() => router.refresh());
  };
  const value: DevLock = {
    busy,
    blocked,
    start: (what) => {
      if (working.current || reloading.current || showing) return false;
      working.current = true;
      setBusy(what);
      return true;
    },
    end: () => {
      working.current = false;
      setBusy(null);
    },
    reload,
    show: (b) => {
      setShowing(true);
      open({
        ...b,
        onClose: () => {
          setShowing(false);
          b.onClose();
          reload();
        },
      });
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
