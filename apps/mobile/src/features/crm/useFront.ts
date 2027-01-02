// จอนี้อยู่ข้างหน้าไหม — ใช้กับข้อความข้ามจอ · การโหลดเบื้องหลัง · การปิดตัวเองเมื่อของหาย
import { useCallback, useRef, type RefObject } from "react";
import { BackHandler } from "react-native";
import { useFocusEffect } from "expo-router";
import { onSay, type Say } from "./bus";

export function useFront(): RefObject<boolean> {
  // 🔴 เริ่มที่ false: จอที่ถูกวางไว้ข้างใต้ตั้งแต่แรก (เปิดด้วยลิงก์ตรง = จอวันนี้อยู่ใต้จอลูกค้า) ไม่เคยได้โฟกัส จึงต้องไม่โหลดตาม/ไม่แสดงข้อความ
  const front = useRef(false);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      return () => {
        front.current = false;
      };
    }, []),
  );
  return front;
}

/** รับข้อความข้ามจอขณะจอนี้อยู่ข้างหน้า · `single` = จอรายตัวเต็มจอ */
export function useEar(owner: string, fn: (s: Say) => void, single = false, /** จอที่ทับจออื่นอยู่ในหน้าเดียวกัน */ top = false): void {
  const to = useRef(fn);
  to.current = fn;
  useFocusEffect(useCallback(() => onSay(owner, (s) => to.current(s), single, undefined, top), [owner, single, top]));
}

/** ปิดจอ/แผงของตัวเอง · ถูกจออื่นทับอยู่ = รอจนกลับมา (ไม่งั้นการถอยจะปิดจอที่ผู้ใช้กำลังดู) */
export function useLeave(leave: () => void, front: RefObject<boolean>): () => void {
  const go = useRef(leave);
  go.current = leave;
  const due = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!due.current) return;
      due.current = false;
      go.current();
    }, []),
  );
  return useCallback(() => {
    if (front.current) go.current();
    else due.current = true;
  }, [front]);
}

/** ปุ่มย้อนของ Android = ปิดเนื้อจอนี้ (ในแผง = ถอยใบก่อนหน้า) · เฉพาะเมื่อจออยู่ข้างหน้า */
export function useHardwareBack(go: () => void): void {
  const to = useRef(go);
  to.current = go;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        to.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}
