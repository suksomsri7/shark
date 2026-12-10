// สถานะโหลดไม่สำเร็จของหน้าในพอร์ทัลมือถือ (RUN TRIPS A2.1 รอบ b) — server component (ไม่ async) · ข้อความ + ทางไปต่อเสมอ (ลองใหม่ · กลับร้านของฉัน)
import Link from "next/link";
import { useTranslations } from "next-intl";
import { StateBox } from "@/components/agent/ui";
import { failText } from "./portal-fail";

export function PortalLoadFail(p: { retry?: boolean; title?: string; code: string; reason?: string; retryAfterSec?: number; href: string; backHref?: string; backLabel?: string }) {
  const t = useTranslations("agent.portal");
  return (
    <>
      <StateBox mark="!" tone="wn" title={p.title ?? t("load.title")} lead={failText(t, { ok: false, code: p.code, reason: p.reason, retryAfterSec: p.retryAfterSec })} />
      {p.retry === false ? null : (
        <a className="inbtn" href={p.href}>
          {t("load.retry")}
        </a>
      )}
      <Link className={p.retry === false ? "inbtn" : "inbtn gh"} href={p.backHref ?? "/agent"}>
        {p.backLabel ?? t("load.shops")}
      </Link>
    </>
  );
}
