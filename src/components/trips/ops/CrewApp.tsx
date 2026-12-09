"use client";
// TRIPS T1.5 รอบ b ▸ แอปหน้าลิงก์ทีมงาน (/crew/<ร้าน>): แลกโทเค็นจาก #k= เป็นคุกกี้ (ลบ # ออกจากแถบที่อยู่ก่อนส่งคำขอ) → จอเช็กอินเดียวกับพนักงาน (actor=link)
//   transport = POST /crew/<ร้าน>/api?c=<ป้ายคุกกี้> (same-origin · คุกกี้ httpOnly) · ไม่มีสัญญาณ ⇒ net ⇒ คิวในเครื่อง
//   🔴 โทเค็นไม่ถูกเก็บถาวร (ไม่ลง localStorage/IndexedDB/URL) — ถือในหน่วยความจำเฉพาะปุ่ม "คัดลอกลิงก์ไปเปิดในเบราว์เซอร์" (G8) ของหน้านี้
import { useEffect, useMemo, useState } from "react";
import OpsScreen, { type OpsRoster, type OpsTransport, type TFail } from "./OpsScreen";
import { G } from "./OpsParts";

const LINK_BATCH = 50;
const SEL_RE = /^[0-9a-f]{12}$/;
const selKey = (shop: string, sel: string) => `shark-trips-ops:sel:${shop}:${sel}`;
const net = (): TFail => ({ ok: false, code: "NET", net: true });

async function post(shop: string, sel: string | null, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch(`/crew/${encodeURIComponent(shop)}/api${sel ? `?c=${sel}` : ""}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer" });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!j) throw new Error("bad");
  return j;
}
const failOf = (j: Record<string, unknown>): TFail => ({ ok: false, code: String(j.code ?? "BUSY"), reason: typeof j.reason === "string" ? j.reason : null });

export default function CrewApp({ shop }: { shop: string }) {
  const [state, setState] = useState<{ sel: string | null; token: string | null; ready: boolean; redeemFail: TFail | null }>({ sel: null, token: null, ready: false, redeemFail: null });

  useEffect(() => {
    const url = new URL(window.location.href);
    const m = /(?:^#|&)k=([A-Za-z0-9_-]{22,128})/.exec(url.hash);
    const cur = url.searchParams.get("c");
    const sel0 = cur && SEL_RE.test(cur) ? cur : null;
    if (!m) {
      setState({ sel: sel0, token: null, ready: true, redeemFail: shop ? null : { ok: false, code: "UNAUTHORIZED", reason: "INVALID" } });
      return;
    }
    const token = m[1] as string;
    // ลบโทเค็นออกจากแถบที่อยู่ทันที (ก่อนคำขอใด ๆ) — ประวัติ/การแชร์หน้าจอไม่เห็น
    window.history.replaceState(null, "", url.pathname + (sel0 ? `?c=${sel0}` : ""));
    if (!shop) {
      setState({ sel: null, token: null, ready: true, redeemFail: { ok: false, code: "UNAUTHORIZED", reason: "INVALID" } });
      return;
    }
    void (async () => {
      try {
        const j = await post(shop, null, { op: "redeem", token });
        if (j.ok === true && typeof j.sel === "string" && SEL_RE.test(j.sel)) {
          window.history.replaceState(null, "", `${url.pathname}?c=${j.sel}`);
          setState({ sel: j.sel, token, ready: true, redeemFail: null });
        } else setState({ sel: sel0, token: null, ready: true, redeemFail: failOf(j) });
      } catch {
        setState({ sel: sel0, token: null, ready: true, redeemFail: null });
      }
    })();
  }, [shop]);

  const transport = useMemo<OpsTransport | null>(() => {
    if (!state.ready) return null;
    const sel = state.sel;
    let dep: string | null = null;
    try {
      dep = sel ? localStorage.getItem(selKey(shop, sel)) : null;
    } catch {
      dep = null;
    }
    const fail0 = state.redeemFail;
    return {
      actor: "link",
      scope: `s-${shop}`,
      departureId: dep,
      maxBatch: LINK_BATCH,
      copyLink: state.token ? `${window.location.origin}/crew/${encodeURIComponent(shop)}#k=${state.token}` : null,
      rememberDeparture: (id) => {
        try {
          if (sel) localStorage.setItem(selKey(shop, sel), id);
        } catch {
          /* ไม่มีที่เก็บ */
        }
      },
      async roster() {
        if (fail0) return fail0;
        try {
          const j = await post(shop, sel, { op: "roster" });
          return j.ok === true ? { ok: true as const, vm: j.vm as OpsRoster } : failOf(j);
        } catch {
          return net();
        }
      },
      async submit(events) {
        try {
          const j = await post(shop, sel, { op: "checkin", events });
          return j.ok === true ? { ok: true as const, results: (j.results as never[]) ?? [], departureClosed: typeof j.departureClosed === "string" ? j.departureClosed : null } : failOf(j);
        } catch {
          return net();
        }
      },
      async report(i) {
        try {
          const j = await post(shop, sel, { op: "report", ...i });
          return j.ok === true ? { ok: true as const } : failOf(j);
        } catch {
          return net();
        }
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
