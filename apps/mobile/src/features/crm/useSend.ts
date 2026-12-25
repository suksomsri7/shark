// ปุ่มบันทึกในแผ่น: ล็อกตอนส่ง · ล้ม = ข้อความในแผ่น · ปิดแผ่นไปก่อนรู้ผล = บอกที่จอที่เห็นอยู่ + เก็บสิ่งที่พิมพ์ไว้ (กติกาอยู่ใน sheetSend.ts)
import { useEffect, useRef, useState } from "react";
import { say } from "./bus";
import { dropDraft, peekDraft, settleSheet } from "./sheetSend";
import { useCrmT } from "./strings";

type Kept<V> = { values: V; why: string };
/** สิ่งที่พิมพ์ค้างไว้จากครั้งก่อนที่บันทึกไม่สำเร็จ (อ่านตอนเปิดแผ่น แล้วทิ้ง) */
export function useKept<V>(key: string): Kept<V> | undefined {
  const [was] = useState(() => peekDraft<Kept<V>>(key));
  useEffect(() => dropDraft(key), [key]);
  return was;
}

/** `who` = คน+ร้าน · `what` = กำลังทำอะไร · `title` = ของใคร (ใช้ตอนแผ่นปิดไปแล้ว ผู้ใช้อาจดูลูกค้าคนอื่นอยู่) */
export function useSend<V = undefined>(o: { who: string; what: string; title: string; okText: string; draftKey?: string; why?: string; /** ข้อความสำเร็จหลังแผ่นปิดไปแล้ว (ไม่ส่ง = "… บันทึกแล้ว") */ lateOk?: () => string }) {
  const t = useCrmT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(o.why ?? null);
  const lock = useRef(false);
  const on = useRef(true);
  useEffect(() => {
    on.current = true;
    return () => {
      on.current = false;
    };
  }, []);
  /** `close` = ทำเมื่อสำเร็จขณะแผ่นยังเปิด · `stay` = แผ่นใช้ต่อหลังสำเร็จ (ปุ่มต้องกดได้อีก) · `values` = สิ่งที่พิมพ์ (อ่านตอนล้ม) */
  const run = async (fn: () => Promise<string | null>, close?: () => void, values?: () => V, stay = !close) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    let ok = true;
    const tell = (text: string, bad: boolean) => say({ owner: o.who, text, bad });
    await settleSheet(fn, {
      isOpen: () => on.current,
      done: (late) => tell(late ? (o.lateOk?.() ?? t("lateSaved", { what: o.what, title: o.title })) : o.okText, false),
      close,
      failed: (why) => {
        ok = false;
        setError(why);
      },
      late: (why) => tell(`${t("lateFail", { what: o.what, title: o.title })} · ${why}${values !== undefined && o.draftKey ? ` · ${t("lateKept")}` : ""}`, true),
      draft: values !== undefined && o.draftKey ? { key: o.draftKey, values: (why): Kept<V> => ({ values: values(), why }) } : undefined,
    });
    if (ok && !stay) return; // สำเร็จแล้วแผ่นกำลังปิด: ไม่ปลดล็อก — แตะซ้ำระหว่างนั้น = ไม่มีใบที่สอง
    lock.current = false;
    if (on.current) setBusy(false); // แผ่นที่ใช้ต่อ (ป้าย · ความยินยอม) ต้องกดต่อได้
  };
  return { busy, error, run, setError };
}
