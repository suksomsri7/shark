// แถบล่าง 4 ปุ่มของพอร์ทัลมือถือ + หัวจอมีปุ่มย้อนกลับ (RUN TRIPS A2.1 รอบ b · ภาพ 04 ก ข) — server component (ไม่ async · ไม่มี hook นอกจากข้อความ)
// สรุป · จอง · การจอง (เปิดแล้ว A2.2b) · บัญชี (/agent/me) — ปุ่มอยู่ล่างจอให้นิ้วโป้งกดถึง · เป้ากดสูง 60 px
import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { firstName, initials } from "@/components/agent/format";
import type { AgentMe } from "@/lib/platform/agent-web";

const ICON: Record<string, ReactNode> = {
  home: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z" />,
  book: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  account: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M16 14.5h2" />
    </>
  ),
};
const Svg = ({ k }: { k: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON[k]}
  </svg>
);

export function PortalTabs(p: { shop: string; on: "home" | "book" | "bookings" | null }) {
  const t = useTranslations("agent.portal.nav");
  return (
    <nav className="tabs" aria-label={t("label")}>
      <ul>
        <li>
          <Link href={`/agent/${p.shop}`} aria-current={p.on === "home" ? "page" : undefined}>
            <Svg k="home" />
            {t("home")}
          </Link>
        </li>
        <li>
          <Link href={`/agent/${p.shop}/book`} aria-current={p.on === "book" ? "page" : undefined}>
            <Svg k="book" />
            {t("book")}
          </Link>
        </li>
        <li>
          <Link href={`/agent/${p.shop}/bookings`} aria-current={p.on === "bookings" ? "page" : undefined}>
            <Svg k="list" />
            {t("bookings")}
          </Link>
        </li>
        <li>
          <Link href="/agent/me">
            <Svg k="account" />
            {t("account")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** หัวจอย่อย: ปุ่มย้อนกลับ (เป้ากด 44 px) + ชื่อจอ + บรรทัดรอง */
export function PortalHead(p: { back: string; backLabel: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="mh">
      <div>
        <Link className="bk" href={p.back} aria-label={p.backLabel}>
          ‹
        </Link>
        <h1>
          {p.title}
          {p.sub ? <small>{p.sub}</small> : null}
        </h1>
        {p.right}
      </div>
    </header>
  );
}

// ── TRIPS A2.3 รอบ b1 ▸ หัวจอใหญ่ ≥ 1024 (ภาพ 05ง · .dtop) — < 1024 ซ่อนด้วย CSS (คง .agtop + แถบล่างเดิม) ──
// เมนูตามบทบาท (สเปก 05b §3 · Q-5 · Q-20): OWNER/ADMIN = สรุป · จอง · การจอง · ใบแจ้งยอด · ลิงก์ขาย · ทีมงาน · SALES = ไม่มีใบแจ้งยอด/ทีมงาน · ACCOUNTING = ไม่มีจอง/ทีมงาน
// ใบแจ้งยอด (/statements) เป็นรอบ b2 ⇒ STATEMENTS_READY = false วาดเป็นเมนูปิด (ไม่มีลิงก์ไปเส้นทางที่ยังไม่มี) · ไม่มีสื่อการขาย/ชิประดับ
export const STATEMENTS_READY = false;
export type DeskTab = "home" | "book" | "bookings" | "statements" | "links" | "team";
export function deskTabsOf(role: string): DeskTab[] {
  if (role === "SALES") return ["home", "book", "bookings", "links"];
  if (role === "ACCOUNTING") return ["home", "bookings", "statements", "links"];
  return ["home", "book", "bookings", "statements", "links", "team"];
}
export function PortalDeskTop(p: { shop: string; role: string; agentName: string; shopName: string; logoUrl: string | null; me: AgentMe; on: DeskTab | null }) {
  const t = useTranslations("agent");
  const href: Record<DeskTab, string> = {
    home: `/agent/${p.shop}`,
    book: `/agent/${p.shop}/book`,
    bookings: `/agent/${p.shop}/bookings`,
    statements: `/agent/${p.shop}/statements`,
    links: `/agent/${p.shop}/links`,
    team: "/agent/me/team",
  };
  const label: Record<DeskTab, string> = {
    home: t("portal.nav.home"),
    book: t("portal.nav.book"),
    bookings: t("portal.nav.bookings"),
    statements: t("portal.nav.statements"),
    links: t("portal.nav.links"),
    team: t("portal.nav.team"),
  };
  const role = (["OWNER", "ADMIN", "SALES", "ACCOUNTING"] as const).find((r) => r === p.me.role);
  return (
    <header className="dtop">
      <span className="lg">
        {p.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logoUrl} alt={t("portal.nav.logo")} width={36} height={36} style={{ objectFit: "contain" }} />
        ) : (
          <span aria-hidden="true">{initials(p.agentName)}</span>
        )}
      </span>
      <span className="nm">
        <b>{p.agentName}</b>
        <small>{t("portal.nav.agentOf", { shop: p.shopName })}</small>
      </span>
      <nav aria-label={t("portal.nav.label")}>
        {deskTabsOf(p.role).map((k) =>
          k === "statements" && !STATEMENTS_READY ? (
            <span key={k} aria-disabled title={t("portal.nav.soon")}>
              {label[k]}
            </span>
          ) : (
            <Link key={k} href={href[k]} aria-current={p.on === k ? "page" : undefined}>
              {label[k]}
            </Link>
          ),
        )}
      </nav>
      <span className="sp" />
      <span className="who">
        {t("home.role", { name: firstName(p.me.displayName), role: role ? t(`roles.${role}`) : p.me.role })}
        <Link className="av" href="/agent/me" aria-label={t("common.openAccount", { name: p.me.displayName })}>
          {initials(firstName(p.me.displayName))}
        </Link>
      </span>
    </header>
  );
}
