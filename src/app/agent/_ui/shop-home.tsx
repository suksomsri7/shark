// หน้าแรกพอร์ทัลของร้าน (RUN TRIPS A1.2b รอบ b) — ว่าง "เร็ว ๆ นี้" จนกว่า A2.1b จะใส่จอขาย/ที่ว่าง/จอง
// server component (ไม่ async) · รับเฉพาะชื่อ/slug ร้านและบทบาท (ไม่มี id ภายใน) · A2.1b: แทนเนื้อในส่วน .soon ด้วยหน้าแรกจริง (ใช้ token + shopSlug ผ่าน portal* ในหน้า)
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Pill, ShopMark } from "@/components/agent/ui";

export function ShopHome(p: { shopName: string; role: string }) {
  const t = useTranslations("agent");
  const role = (["OWNER", "ADMIN", "SALES", "ACCOUNTING"] as const).find((r) => r === p.role);
  return (
    <>
      <Link className="back" href="/agent">
        {t("common.shops")}
      </Link>
      <section className="mcd hi">
        <div className="shop">
          <ShopMark name={p.shopName} />
          <span className="i">
            <b>{p.shopName}</b>
            <small>{t("home.yourRole", { role: role ? t(`roles.${role}`) : p.role })}</small>
          </span>
          <Pill status="ACTIVE" label={t("shops.status.ACTIVE")} />
        </div>
      </section>
      <div className="soon" role="status">
        <b>{t("home.soonTitle", { shop: p.shopName })}</b>
        <span>{t("home.soon")}</span>
      </div>
    </>
  );
}
