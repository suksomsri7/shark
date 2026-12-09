"use client";
// TRIPS T1.5 รอบ b ▸ แอปหน้าลิงก์ทีมงาน (/crew/<ร้าน>): แลกโทเค็นจาก #k= เป็นคุกกี้ (ลบ # ออกจากแถบที่อยู่ก่อนส่งคำขอ) → จอเช็กอินเดียวกับพนักงาน (actor=link)
//   transport = POST /crew/<ร้าน>/api?c=<ป้ายคุกกี้> (same-origin · คุกกี้ httpOnly) · ไม่มีสัญญาณ ⇒ net ⇒ คิวในเครื่อง
//   🔴 โทเค็นไม่ถูกเก็บถาวร (ไม่ลง localStorage/IndexedDB/URL) — ถือในหน่วยความจำจนแลกสำเร็จ (มติรอบ 7 ข้อ 8) และสำหรับปุ่ม "คัดลอกลิงก์ไปเปิดในเบราว์เซอร์" (G8) ของหน้านี้
import { useEffect, useMemo, useRef, useState } from "react";
import OpsScreen, { type OpsRoster, type OpsTransport, type TFail } from "./OpsScreen";
import { G } from "./OpsParts";

const LINK_BATCH = 50;
const SEL_RE = /^[0-9a-f]{12}$/;
const selKey = (shop: string, sel: string) => `shark-trips-ops:sel:${shop}:${sel}`;
const net = (): TFail => ({ ok: false, code: "NET", net: true });

/** มติรอบ 7 ข้อ 7: fetch ล้ม = เครือข่าย (throw) · ได้คำตอบที่ไม่ใช่ JSON = ข้อผิดพลาดของเซิร์ฟเวอร์ตามรหัส HTTP (ไม่ใช่ "ไม่มีสัญญาณ") */
async function post(shop: string, sel: string | null, body: Record<string, unknown>): Promise<{ status: number; j: Record<string, unknown> }> {
  const r = await fetch(`/crew/${encodeURIComponent(shop)}/api${sel ? `?c=${sel}` : ""}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer" });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: r.status, j: j && typeof j === "object" ? j : { ok: false, code: r.status >= 500 ? "SERVER" : "HTTP" } };
}
const failOf = (x: { status: number; j: Record<string, unknown> }): TFail => ({ ok: false, code: String(x.j.code ?? "BUSY"), reason: typeof x.j.reason === "string" ? x.j.reason : null, status: x.status });

export default function CrewApp({ shop }: { shop: string }) {
  const [state, setState] = useState<{ sel: string | null; ready: boolean; bad: boolean }>({ sel: null, ready: false, bad: false });
  // มติรอบ 7 ข้อ 8: โทเค็นจาก #k= อยู่ในหน่วยความจำ (ไม่ลง storage/URL) จนแลกสำเร็จ — เน็ตหลุดตอนเปิดครั้งแรก ⇒ กด "ลองอีกครั้ง" แลกใหม่ได้ ·
  //   ระหว่างยังแลกไม่สำเร็จ ไม่ส่งคำขอรายชื่อ (กัน route เลือกคุกกี้เดี่ยวของรอบอื่น)
  const tokenRef = useRef<string | null>(null);
  const redeemedRef = useRef(false);
  const selRef = useRef<string | null>(null);
  const copyRef = useRef<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const m = /(?:^#|&)k=([A-Za-z0-9_-]{22,128})/.exec(url.hash);
    const cur = url.searchParams.get("c");
    const sel0 = cur && SEL_RE.test(cur) ? cur : null;
    if (m) {
      tokenRef.current = m[1] as string;
      // ลบโทเค็นออกจากแถบที่อยู่ทันที (ก่อนคำขอใด ๆ) — ประวัติ/การแชร์หน้าจอไม่เห็น
      window.history.replaceState(null, "", url.pathname + (sel0 ? `?c=${sel0}` : ""));
    }
    selRef.current = sel0;
    setState({ sel: sel0, ready: true, bad: !shop });
  }, [shop]);

  const transport = useMemo<OpsTransport | null>(() => {
    if (!state.ready) return null;
    let dep: string | null = null;
    try {
      dep = state.sel ? localStorage.getItem(selKey(shop, state.sel)) : null;
    } catch {
      dep = null;
    }
    const bad = state.bad;
    /** แลกโทเค็นที่ค้างอยู่ (ถ้ามี) · ok = แลกแล้ว/ไม่มีโทเค็นค้าง */
    const redeem = async (): Promise<true | TFail> => {
      const token = tokenRef.current;
      if (!token || redeemedRef.current) return true;
      let x: Awaited<ReturnType<typeof post>>;
      try {
        x = await post(shop, null, { op: "redeem", token });
      } catch {
        return net();
      }
      if (x.j.ok === true && typeof x.j.sel === "string" && SEL_RE.test(x.j.sel)) {
        redeemedRef.current = true;
        selRef.current = x.j.sel;
        copyRef.current = `${window.location.origin}/crew/${encodeURIComponent(shop)}#k=${token}`;
        window.history.replaceState(null, "", `${window.location.pathname}?c=${x.j.sel}`);
        return true;
      }
      tokenRef.current = null; // โทเค็นใช้ไม่ได้ (401/410/429…) ⇒ ไม่ลองซ้ำ
      return failOf(x);
    };
    const call = async (body: Record<string, unknown>): Promise<{ status: number; j: Record<string, unknown> } | TFail> => {
      const rd = await redeem();
      if (rd !== true) return rd;
      try {
        return await post(shop, selRef.current, body);
      } catch {
        return net();
      }
    };
    const isFail = (x: { status: number; j: Record<string, unknown> } | TFail): x is TFail => "ok" in x && x.ok === false && !("j" in x);
    return {
      actor: "link",
      scope: `s-${shop}`,
      departureId: dep,
      maxBatch: LINK_BATCH,
      get copyLink() {
        return copyRef.current;
      },
      rememberDeparture: (id) => {
        try {
          if (selRef.current) localStorage.setItem(selKey(shop, selRef.current), id);
        } catch {
          /* ไม่มีที่เก็บ */
        }
      },
      async roster() {
        if (bad) return { ok: false, code: "UNAUTHORIZED", reason: "INVALID", status: 401 };
        const x = await call({ op: "roster" });
        if (isFail(x)) return x;
        return x.j.ok === true ? { ok: true as const, vm: x.j.vm as OpsRoster } : failOf(x);
      },
      async submit(events) {
        const x = await call({ op: "checkin", events });
        if (isFail(x)) return x;
        return x.j.ok === true ? { ok: true as const, results: (x.j.results as never[]) ?? [], departureClosed: typeof x.j.departureClosed === "string" ? x.j.departureClosed : null } : failOf(x);
      },
      async report(i) {
        const x = await call({ op: "report", ...i });
        if (isFail(x)) return x;
        return x.j.ok === true ? { ok: true as const } : failOf(x);
      },
    };
  }, [state, shop]);

  if (!transport)
    return (
      <div data-testid="trips-ops" data-actor="link" data-phase="loading" className={G.page}>
        <p role="status" className="p-6 text-center text-[color:var(--color-ink-soft)]">
          …
        </p>
      </div>
    );
  return <OpsScreen key={state.sel ?? "none"} transport={transport} />;
}
