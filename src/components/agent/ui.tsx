// ชิ้นส่วนจอพอร์ทัลเอเจนซี่ที่ใช้ร่วมกัน (RUN TRIPS A1.2b รอบ b) — แสดงผลล้วน: ไม่มี hook · ไม่เรียก action · ไม่รู้จักเซสชัน
// ใช้ได้ทั้งจาก server component และ client component · ข้อความมาจากผู้เรียก (แปลแล้ว) · คลาส CSS อยู่ใน ./agent.css (ใต้ .agp)
import Link from "next/link";
import type { ReactNode } from "react";
import { firstName, initials } from "./format";

/** หัวจอหลังเข้าระบบ: ป้ายเอเจนซี่ · ชื่อเอเจนซี่ · "ชื่อ · บทบาท" · วงกลมชื่อย่อ (ลิงก์ไปบัญชีของฉัน) */
export function AgentTopBar(p: { agency: string; who: string; person: string; accountHref: string; accountLabel: string }) {
  return (
    <header className="agtop">
      <span className="mk" aria-hidden="true">{initials(p.agency)}</span>
      <span className="nm">
        <b>{p.agency}</b>
        <small>{p.who}</small>
      </span>
      <Link className="av" href={p.accountHref} aria-label={p.accountLabel}>
        {initials(firstName(p.person))}
      </Link>
    </header>
  );
}

export function Note(p: { tone?: "acc" | "dg" | "ink"; icon?: string; title?: ReactNode; children?: ReactNode; role?: "status" | "alert" }) {
  return (
    <div className={`note${p.tone ? ` ${p.tone}` : ""}`} role={p.role}>
      <span className="ic" aria-hidden="true">{p.icon ?? (p.tone === "acc" ? "✓" : p.tone === "dg" || p.tone === "ink" ? "!" : "i")}</span>
      <span>
        {p.title ? <b>{p.title}</b> : null}
        {p.children}
      </span>
    </div>
  );
}

const PILL: Record<string, string> = { ACTIVE: "ok", INVITED: "inv", PENDING: "wait", SUSPENDED: "sus" };
export function Pill(p: { status: string; label: string }) {
  return <span className={`st ${PILL[p.status] ?? "inv"}`}>{p.label}</span>;
}

export function ShopMark(p: { name: string; muted?: boolean }) {
  return (
    <span className={`lg${p.muted ? " g" : ""}`} aria-hidden="true">
      {initials(p.name)}
    </span>
  );
}

/** แถบขั้น (1 อีเมล · 2 รหัส · 3 ชื่อ) — done = จำนวนขั้นที่ผ่านแล้ว · on = ขั้นปัจจุบัน (0-based) */
export function Steps(p: { items: string[]; on: number }) {
  return (
    <ol className="steps2">
      {p.items.map((s, i) => (
        <li key={s} className={i <= p.on ? (i === p.on ? "dn on" : "dn") : undefined} aria-current={i === p.on ? "step" : undefined}>
          {i + 1} {s}
        </li>
      ))}
    </ol>
  );
}

/** กล่องสถานะกลางจอ (สำเร็จ / เตือน / รอ / ข้อมูล) */
export function StateBox(p: { mark: string; tone?: "wn" | "wt" | "nu" | "inf"; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="stbox">
      <span className={`okc${p.tone ? ` ${p.tone}` : ""}`} aria-hidden="true">{p.mark}</span>
      <h1>{p.title}</h1>
      {p.lead ? <p className="lead">{p.lead}</p> : null}
      {p.children}
    </div>
  );
}

/** ประกาศความเป็นส่วนตัวแบบย่อ 2–3 บรรทัด + "อ่านทั้งหมด" (details — ไม่ต้องใช้สคริปต์) · ป้ายร่างยังไม่ยืนยันกับทนาย */
export function PrivacyNotice(p: { title: string; draft: string; summary: string[]; full: string[]; readAll: string; id?: string }) {
  return (
    <section className="pn" id={p.id} aria-label={p.title}>
      <h4>{p.title}</h4>
      <span className="draft" style={{ alignSelf: "flex-start" }}>{p.draft}</span>
      <ul>
        {p.summary.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <details>
        <summary>{p.readAll}</summary>
        <ol>
          {p.full.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
