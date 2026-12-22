"use client";
// กล่องความลับแบบแสดงครั้งเดียว — ใช้ร่วม: คีย์ API · รหัสลับของ webhook (RUN TRIPS A2.4 c2 · รอบแก้ r1)
// 🔴 สถานะ + ตัวกล่องอยู่ที่ OneTimeHost ในเปลือกคงที่ (app/agent/layout.tsx) ไม่ใช่ในหน้า — หน้าโหลดซ้ำล้ม/ถูกถอด/เปลี่ยน กล่องยังอยู่จนผู้ใช้ปิดเอง
// 🔴 ค่าลับอยู่ในสถานะของ host เท่านั้น (context ส่งลงไปแค่ฟังก์ชัน open) — ไม่ลง URL/history/ที่เก็บของเบราว์เซอร์/console · ปิดกล่อง = ทิ้งทั้งรายการ
// ทีละกล่อง: อันถัดไปเข้าคิว · ทับทั้งจอ + ทุกอย่างนอกกล่องเป็น inert · Escape/แตะพื้นหลังไม่ปิด · ปิดได้ทางปุ่ม "คัดลอกแล้ว ปิดกล่อง"
// ทางออกอื่น: ลิงก์ในแอป / ปุ่มย้อนกลับ (กี่ขั้นก็ได้) ⇒ ถามยืนยัน · ปิดแท็บ/โหลดใหม่ ⇒ beforeunload ของเบราว์เซอร์
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { CopyButton, Dialog } from "./kit";

export type SecretBox = {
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
  /** ผู้ใช้ปิดกล่องแล้ว (จุดที่ผู้เรียกโหลดรายการใหม่) */
  onClose: () => void;
  testId: string;
  rawTestId: string;
};
type Leave = { kind: "back" } | { kind: "link"; href: string };

const OpenBox = createContext<(b: SecretBox) => void>(() => {
  throw new Error("OneTimeHost missing"); // ไม่มี host = ความลับจะหายเงียบ
});
/** เปิดกล่อง (เข้าคิวถ้ามีกล่องเปิดอยู่) */
export const useOneTimeBox = (): ((b: SecretBox) => void) => useContext(OpenBox);

export function OneTimeHost({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<{ id: number; box: SecretBox }[]>([]);
  const seq = useRef(0);
  const open = useCallback((box: SecretBox) => {
    const id = ++seq.current;
    setQueue((q) => [...q, { id, box }]);
  }, []);
  const now = queue[0];
  return (
    <OpenBox.Provider value={open}>
      {/* ตัวห่อถาวร: ถูกตั้ง inert ระหว่างกล่องเปิด ⇒ ครอบเนื้อหาที่หน้าโหลดมาแทนทีหลังด้วย */}
      <div style={{ display: "contents" }}>{children}</div>
      {now ? <Box key={now.id} {...now.box} onDone={() => setQueue((q) => q.filter((x) => x.id !== now.id))} /> : null}
    </OpenBox.Provider>
  );
}

// popstate ยิงที่ window ตัวเดียว ⇒ ผู้ฟังทำงานตามลำดับที่ลงทะเบียน (capture ไม่ช่วยให้มาก่อน) — ลงทะเบียนตอนโหลดโมดูล จึงมาก่อนผู้ฟังของ Next (ลงใน effect)
// ถ้า Next เห็นก่อน มันเปลี่ยนหน้าทันที · กรณีนั้นกล่องยังอยู่ (host ไม่ถูกถอด) แค่หน้าข้างหลังเปลี่ยน
let onBack: ((e: PopStateEvent) => void) | null = null;
if (typeof window !== "undefined") window.addEventListener("popstate", (e) => onBack?.(e));

function Box(p: SecretBox & { onDone: () => void }) {
  const t = useTranslations("agent.portal.dev");
  const router = useRouter();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const here = useRef("");
  /** กำลังปิดกล่อง (ทำครั้งเดียว) · ค่า = สิ่งที่ทำหลังถอดรายการประวัติที่เพิ่มไว้ */
  const closing = useRef<(() => void) | null>(null);
  const release = useRef<() => void>(() => undefined);
  const [leave, setLeave] = useState<Leave | null>(null);
  const [gone, setGone] = useState(false);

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

    // ปุ่มย้อนกลับ: หน้านี้มีสองรายการในประวัติ (ฐาน + ตัวบน) ⇒ ย้อนหนึ่งครั้งยังอยู่หน้านี้ · ย้อนข้ามฐานไปแล้ว ⇒ ใส่กลับทั้งคู่
    // สถานะของ Next ถูกเก็บไว้ครบ (__NA) จึงผ่านตัวครอบ pushState ของ Next โดยไม่สั่งเปลี่ยนหน้า
    const state = window.history.state as Record<string, unknown> | null;
    const url = window.location.href;
    here.current = url;
    const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    const entry = (level: 0 | 1) => ({ ...state, __box: `${token}:${level}` });
    window.history.replaceState(entry(0), "", url);
    window.history.pushState(entry(1), "", url);
    const pop = (e: PopStateEvent) => {
      e.stopImmediatePropagation(); // Next ต้องไม่เห็น (จะเปลี่ยนหน้าหรือทิ้งการโหลดที่ค้าง)
      const after = closing.current;
      if (after) {
        release.current();
        after();
        return;
      }
      if ((e.state as { __box?: unknown } | null)?.__box !== `${token}:0`) window.history.pushState(entry(0), "", url);
      window.history.pushState(entry(1), "", url);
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
    onBack = pop;
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    release.current = () => {
      if (onBack === pop) onBack = null;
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

  const { onDone, onClose } = p;
  /** ปิดกล่อง: ถอดรายการประวัติที่เพิ่มไว้ก่อน แล้วค่อยแจ้งผู้เรียก (ผู้เรียกโหลดหน้าใหม่ได้โดยไม่ชนกับการย้อน) */
  function close() {
    if (closing.current) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      release.current();
      onDone();
      onClose();
    };
    closing.current = finish;
    if (window.location.href !== here.current) return finish(); // หน้าถูกเปลี่ยนเองระหว่างกล่องเปิด (เช่นเซสชันหลุด) — ไม่มีอะไรให้ถอด
    window.history.back();
    setTimeout(finish, 1000); // เบราว์เซอร์ที่ไม่ส่ง popstate กลับมา
  }

  function goAway() {
    if (!leave || closing.current) return;
    closing.current = () => undefined;
    release.current();
    setGone(true); // ความลับออกจากจอทันที · กล่องถัดไปในคิวรอจนการเปลี่ยนหน้านิ่ง
    if (leave.kind === "back") window.history.go(-2); // ตัวบน + ฐาน
    else if (new URL(leave.href).origin === window.location.origin) router.replace(leave.href.slice(window.location.origin.length));
    else window.location.assign(leave.href);
    setTimeout(() => {
      onDone();
      if (window.location.href === here.current) onClose(); // ไม่มีหน้าก่อนหน้า ⇒ ยังอยู่ที่เดิม: เท่ากับปิดกล่อง
    }, 1000);
  }

  if (gone) return null;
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
