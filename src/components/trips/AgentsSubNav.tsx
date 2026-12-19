// TRIPS A1.2b รอบ c ▸ แถบย่อยของแท็บ "เอเจนซี่": ลิงก์ขาย | บัญชีและสัญญา (| สื่อการขาย · A2.4a) (ภาพ 04b/04c) — ใช้ร่วม AgentLinks + AgentsAccounts ◂
import Link from "next/link";
import { useTranslations } from "next-intl";

const ON = "inline-flex min-h-11 items-center rounded-full bg-[color:var(--color-ink)] px-4 text-sm font-bold text-[color:var(--color-surface)]";
const OFF = "inline-flex min-h-11 items-center rounded-full border border-[color:var(--color-line)] px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]";

export default function AgentsSubNav({ unitSlug, active }: { unitSlug: string; active: "links" | "accounts" | "media" }) {
  const t = useTranslations("trips");
  const base = `/app/u/${encodeURIComponent(unitSlug)}/trips/agents`;
  return (
    <nav data-testid="trips-agent-links-subnav" aria-label={t("nav.agents")} className="flex min-w-0 flex-wrap items-center gap-2">
      {active === "links" ? (
        <span aria-current="page" className={ON}>
          {t("agentLinks.nav.links")}
        </span>
      ) : (
        <Link href={`${base}/links`} className={OFF}>
          {t("agentLinks.nav.links")}
        </Link>
      )}
      {active === "accounts" ? (
        <span aria-current="page" className={ON}>
          {t("agentLinks.nav.accounts")}
        </span>
      ) : (
        <Link href={`${base}/accounts`} className={OFF} data-testid="trips-agent-accounts-tab">
          {t("agentLinks.nav.accounts")}
        </Link>
      )}
      {/* TRIPS A2.4a ▸ สื่อการขาย ◂ */}
      {active === "media" ? (
        <span aria-current="page" className={ON}>
          {t("agentLinks.nav.media")}
        </span>
      ) : (
        <Link href={`${base}/media`} className={OFF} data-testid="trips-agent-media-tab">
          {t("agentLinks.nav.media")}
        </Link>
      )}
    </nav>
  );
}
