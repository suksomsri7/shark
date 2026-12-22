"use client";
// กล่องความลับแบบแสดงครั้งเดียว — ใช้ร่วม: คีย์ API · รหัสลับของ webhook (RUN TRIPS A2.4 c2)
// 🔴 ค่าลับอยู่ใน props/DOM ของกล่องนี้เท่านั้น — ไม่ลง URL/history/ที่เก็บของเบราว์เซอร์/console · ผู้เรียกล้างค่าใน onClose
// 🔴 ผู้เรียกห้ามโหลดหน้าใหม่ (router.refresh) ระหว่างกล่องเปิด — โหลดล้ม = หน้าถูกถอด ความลับหายถาวร ⇒ โหลดใน onClose
// ทับทั้งจอ + ปิดการใช้งานทุกอย่างนอกกล่อง (inert) · Escape/แตะพื้นหลังไม่ปิด · ปิดได้ทางปุ่ม "คัดลอกแล้ว ปิดกล่อง"
// ทางออกอื่น: ลิงก์ในแอป / ปุ่มย้อนกลับ ⇒ ถามยืนยัน · ปิดแท็บ/โหลดใหม่ ⇒ beforeunload ของเบราว์เซอร์
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { CopyButton, Dialog } from "./kit";

type Leave = { kind: "back" } | { kind: "link"; href: string };

export function OneTimeBox(p: {
  title: string;
  value: string;
  /** ข้อความเมื่อคัดลอกไม่ได้ */
  failText: string;
  warn: ReactNode;
  keep: ReactNode;
  closeLabel: string;
  /** คำถามตอนจะออกโดยยังไม่ปิดกล่อง */
  leaveTitle: string;
  leaveBody: string;
  onClose: () => void;
  testId: string;
  rawTestId: string;
}) {
  const t = useTranslations("agent.portal.dev");
  const router = useRouter();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** ปิดกล่องอยู่ (ทำครั้งเดียว) · ค่า = สิ่งที่ทำหลังถอดรายการประวัติที่เพิ่มไว้ */
  const closing = useRef<(() => void) | null>(null);
  const release = useRef<() => void>(() => undefined);
  const [leave, setLeave] = useState<Leave | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // นอกกล่องใช้งานไม่ได้ทั้งหมด (แถบเมนูล่าง · หัวจอ · รายการ) ทั้งเมาส์ คีย์บอร์ด และโปรแกรมอ่านจอ
    const off: HTMLElement[] = [];
    for (let n: HTMLElement = el; n.parentElement && n !== document.body; n = n.parentElement)
      for (const s of n.parentElement.children)
        if (s !== n && s instanceof HTMLElement && !s.inert) {
          s.inert = true;
          off.push(s);
        }

    // ปุ่มย้อนกลับ: เพิ่มรายการประวัติซ้ำหน้าเดิมหนึ่งรายการ — ย้อนครั้งแรกจึงยังอยู่หน้านี้ (สถานะของ Next เก็บไว้ครบ ใช้ค่าเดิมทั้งก้อน)
    const state: unknown = window.history.state;
    const here = window.location.href;
    window.history.pushState(state, "", here);
    const onPop = (e: PopStateEvent) => {
      // Next ต้องไม่เห็นเหตุนี้ (จะเปลี่ยนหน้าหรือทิ้งการโหลดที่ค้าง)
      e.stopImmediatePropagation();
      const after = closing.current;
      if (after) {
        release.current();
        after();
        return;
      }
      window.history.pushState(state, "", here);
      setLeave({ kind: "back" });
    };
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setLeave({ kind: "link", href: a.href });
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("popstate", onPop, true);
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    release.current = () => {
      window.removeEventListener("popstate", onPop, true);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
      for (const s of off.splice(0)) s.inert = false;
    };
    return () => release.current();
  }, []);

  // กลับจากคำถาม ⇒ โฟกัสกลับเข้ากล่อง (ตัวกล่องถูก inert ระหว่างถาม)
  useEffect(() => {
    if (!leave) box.current?.focus();
  }, [leave]);

  /** ปิดกล่อง: ถอดรายการประวัติที่เพิ่มไว้ก่อน แล้วค่อยแจ้งผู้เรียก (ผู้เรียกโหลดหน้าใหม่ได้โดยไม่ชนกับการย้อน) */
  function close() {
    if (closing.current) return;
    let done = false;
    closing.current = () => {
      if (done) return;
      done = true;
      p.onClose();
    };
    window.history.back();
    // เบราว์เซอร์ที่ไม่ส่ง popstate กลับมา: ปิดกล่องให้อยู่ดี
    setTimeout(() => {
      release.current();
      closing.current?.();
    }, 1000);
  }

  function goAway() {
    if (!leave || closing.current) return;
    closing.current = () => undefined;
    release.current();
    if (leave.kind === "back") {
      window.history.go(-2); // รายการที่เพิ่มไว้ + หน้านี้
      // ไม่มีหน้าก่อนหน้า ⇒ อยู่ที่เดิม: ปิดกล่องตามที่ผู้ใช้เลือก (ออกจากหน้าแล้ว root = null)
      setTimeout(() => {
        if (root.current) p.onClose();
      }, 1000);
    } else if (new URL(leave.href).origin === window.location.origin) router.replace(leave.href.slice(window.location.origin.length));
    else window.location.assign(leave.href);
  }

  return (
    <div className="dim" ref={root} style={{ overscrollBehavior: "contain" }} data-testid={p.testId}>
      <div className="dlg" role="alertdialog" aria-modal="true" aria-labelledby={id} ref={box} tabIndex={-1} inert={leave !== null} style={{ outline: "none", minWidth: 0 }}>
        <h3 id={id} style={{ overflowWrap: "anywhere" }}>
          {p.title}
        </h3>
        <div className="url mono" data-testid={p.rawTestId} translate="no" spellCheck={false}>
          {p.value}
        </div>
        <CopyButton text={p.value} className="inbtn gh" failText={p.failText} />
        <Note tone="dg" title={t("oneWarnTitle")}>
          {" "}
          {p.warn}
        </Note>
        <span className="mu2">{p.keep}</span>
        <button type="button" className="inbtn" data-testid={`${p.testId}-close`} onClick={close}>
          {p.closeLabel}
        </button>
      </div>
      {leave ? (
        <Dialog title={p.leaveTitle} onClose={() => setLeave(null)}>
          <p data-testid="agent-dev-leave">{p.leaveBody}</p>
          <div className="acts">
            <button type="button" className="inbtn" data-testid="agent-dev-leave-stay" onClick={() => setLeave(null)}>
              {t("leaveStay")}
            </button>
            <button type="button" className="inbtn gh" data-testid="agent-dev-leave-go" onClick={goAway}>
              {t("leaveGo")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
