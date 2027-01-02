// ปุ่มบันทึกในแผ่น: ล็อกตอนส่ง · ล้ม = ข้อความในแผ่น · ปิดแผ่นไปก่อนรู้ผล = บอกที่จอที่เห็นอยู่ + เก็บสิ่งที่พิมพ์ไว้ (กติกาอยู่ใน sheetSend.ts)
import { useEffect, useRef, useState } from "react";
import type { Why } from "./api";
import { say } from "./bus";
import { dropDraft, peekDraft, settleSheet } from "./sheetSend";
import { useCrmT, type CrmT } from "./strings";

type Kept<V> = { values: V; why: string; /** ครั้งนั้นไม่รู้ผล */ unsure: boolean };
/** สิ่งที่พิมพ์ค้างไว้จากครั้งก่อนที่บันทึกไม่สำเร็จ (อ่านตอนเปิดแผ่น แล้วทิ้ง) */
export function useKept<V>(key: string): Kept<V> | undefined {
  const [was] = useState(() => peekDraft<Kept<V>>(key));
  useEffect(() => dropDraft(key), [key]);
  return was;
}

/** ล้มหลังแผ่นปิดไปแล้ว */
export const lateText = (t: CrmT, what: string, title: string, why: Why): string => (why.unsure ? t("lateUnsureSave", { what, title }) : `${t("lateFail", { what, title })} · ${why.text}`);

/** `who` = คน+ร้าน · `what` = กำลังทำอะไร · `title` = ของใคร (ใช้ตอนแผ่นปิดไปแล้ว ผู้ใช้อาจดูลูกค้าคนอื่นอยู่) */
export function useSend<V = undefined>(o: { who: string; what: string; title: string; okText: string | (() => string); draftKey?: string; why?: string; /** ข้อความสำเร็จหลังแผ่นปิดไปแล้ว (ไม่ส่ง = "… บันทึกแล้ว") */ lateOk?: () => string; /** ไม่รู้ผล: ใช้คำนี้แทนคำกลาง ทั้งในแผ่นและหลังปิดแผ่น (ปิดแล้ว = ไม่ชวนเปิดแผ่นเดิมกดอีก) */ unsureText?: { open: string; late: () => string }; /** จอ/แผงที่ส่งกำลังปิดตัวเอง (ลบดีล) ⇒ ให้จอถัดไปแสดง */ leaving?: true }) {
  const t = useCrmT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(o.why ?? null);
  /** ครั้งล่าสุดไม่รู้ผล: ค่าที่จอแสดงว่าเลือกอยู่อาจไม่จริง ⇒ แตะตัวนั้นต้องส่ง */
  const [unsure, setUnsure] = useState(false);
  const lock = useRef(false);
  const on = useRef(true);
  useEffect(() => {
    on.current = true;
    return () => {
      on.current = false;
    };
  }, []);
  /** `close` = ทำเมื่อสำเร็จขณะแผ่นยังเปิด · `stay` = แผ่นใช้ต่อหลังสำเร็จ (ปุ่มต้องกดได้อีก) · `values` = สิ่งที่พิมพ์ (อ่านตอนล้ม) */
  const run = async (fn: () => Promise<Why | string | null>, close?: () => void, values?: () => V, stay = !close) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setUnsure(false);
    let ok = true;
    const tell = (text: string, bad: boolean) => say({ owner: o.who, text, bad, ...(o.leaving && !bad ? { leaving: true as const } : {}) });
    const go = async (): Promise<Why | null> => {
      const r = await fn();
      if (typeof r === "string") return { text: r, unsure: false };
      return r?.unsure && o.unsureText ? { ...r, text: o.unsureText.open } : r;
    };
    await settleSheet(go, {
      isOpen: () => on.current,
      done: (late) => tell(late ? (o.lateOk?.() ?? t("lateSaved", { what: o.what, title: o.title })) : typeof o.okText === "function" ? o.okText() : o.okText, false),
      close,
      failed: (why) => {
        ok = false;
        setError(why.text);
        setUnsure(why.unsure);
      },
      // ไม่รู้ผล = ห้ามบอกว่ายังไม่ได้บันทึก (เซิร์ฟเวอร์อาจรับไปแล้ว)
      late: (why) => tell(why.unsure && o.unsureText ? o.unsureText.late() : `${lateText(t, o.what, o.title, why)}${values !== undefined && o.draftKey ? ` · ${t("lateKept")}` : ""}`, true),
      draft: values !== undefined && o.draftKey ? { key: o.draftKey, values: (why): Kept<V> => ({ values: values(), why: why.text, unsure: why.unsure }) } : undefined,
    });
    if (ok && !stay) return; // สำเร็จแล้วแผ่นกำลังปิด: ไม่ปลดล็อก — แตะซ้ำระหว่างนั้น = ไม่มีใบที่สอง
    lock.current = false;
    if (on.current) setBusy(false); // แผ่นที่ใช้ต่อ (ป้าย) ต้องกดต่อได้
  };
  return { busy, error, unsure, run, setError };
}
