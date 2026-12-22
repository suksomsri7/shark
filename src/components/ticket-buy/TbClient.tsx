"use client";
// components/ticket-buy/TbClient.tsx — ชิ้นส่วนฝั่งเบราว์เซอร์ของหน้าซื้อตั๋ว (นาฬิกาถือ · ตรวจสถานะทุก 10 วิ · ส่งฟอร์มอัตโนมัติ) · RUN TRIPS K1.3 b1
// นาฬิกา: เวลาที่เหลือ = until − serverNow (จากบริการ) ลบเวลาที่ผ่านไปบนเครื่องนับจากโหลดหน้า ⇒ นาฬิกาเครื่องผิดก็ไม่เพี้ยน
// หมดเวลา ⇒ ซ่อนส่วน live แสดงส่วน expired (เนื้อหาทั้งสองมาจากเซิร์ฟเวอร์)
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

const mmss = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
};

function useLeft(serverNow: string, until: string): number {
  const base = useRef<{ left: number; t0: number } | null>(null);
  if (base.current === null) base.current = { left: Date.parse(until) - Date.parse(serverNow), t0: Date.now() };
  const [left, setLeft] = useState(base.current.left);
  useEffect(() => {
    const tick = () => {
      const b = base.current;
      if (b) setLeft(b.left - (Date.now() - b.t0));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return left;
}

/** นาฬิกานับถอยหลัง + สลับเนื้อหาเมื่อหมดเวลา */
export function TbTimer({ serverNow, until, label, live, expired, testId = "tb-timer" }: { serverNow: string; until: string; label: string; live: ReactNode; expired: ReactNode; testId?: string }) {
  const left = useLeft(serverNow, until);
  const over = left <= 0;
  return (
    <>
      <p data-testid={testId} data-until={until} data-expired={over ? "true" : "false"} className="flex items-center gap-1.5 text-sm font-semibold text-[color:var(--color-accent)]">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        <span>
          {label} <span className="tabular-nums">{mmss(left)}</span>
        </span>
      </p>
      {over ? expired : live}
    </>
  );
}

/** ตรวจสถานะออเดอร์ทุก 10 วิ (server action POST) · ลายเซ็นเปลี่ยน ⇒ รีเฟรชหน้า · แท็บที่ไม่ได้เปิดดูอยู่ข้ามรอบ (ถังอ่านใช้ร่วมทั้ง IP) */
export function TbPoll({ sig, poll, everyMs = 10_000 }: { sig: string; poll: () => Promise<string | null>; everyMs?: number }) {
  const router = useRouter();
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const now = await poll();
        if (!alive) return;
        setN((x) => x + 1);
        if (now !== null && now !== sig) router.refresh();
      } catch {
        /* เครือข่ายหลุด ⇒ รอบถัดไป */
      }
    }, everyMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [sig, poll, everyMs, router]);
  return <span data-testid="tb-poll" data-sig={sig} data-n={n} hidden />;
}

/** ส่งฟอร์มแม่อัตโนมัติครั้งเดียวหลังโหลด (มีปุ่มให้กดเองเมื่อ JS ปิด) */
export function TbAutoSubmit() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const f = ref.current?.closest("form");
    const id = setTimeout(() => f?.requestSubmit(), 300);
    return () => clearTimeout(id);
  }, []);
  return <span ref={ref} hidden />;
}
