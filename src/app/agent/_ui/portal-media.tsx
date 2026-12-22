// คลังสื่อการขาย (RUN TRIPS A2.4 รอบ a · ไม่มีภาพออกแบบ · ต้นแบบ = /agent/[shop]/links) — server component (ไม่ async) · อ่านอย่างเดียว
// 🔴 รายการจาก portalMedia เท่านั้น (สื่อของร้านใน URL · ทั่วไป + สินค้าที่บัญชีขายได้) · ไม่มีที่เก็บของเบราว์เซอร์ · ไม่มี HTML ดิบ
//    กรองสินค้า = ฟอร์ม GET (?p=) ใช้ได้โดยไม่มี JS · เปิดไฟล์ = ลิงก์ตรงไป CDN ของร้าน (แท็บใหม่ · noopener noreferrer)
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { CopyButton } from "./kit";

export type MediaView = { id: string; title: { th: string; en: string }; caption: { th: string; en: string }; kind: "IMAGE" | "PDF"; url: string; bytes: number; product: { id: string; title: { th: string; en: string } } | null };
export type MediaProductView = { id: string; title: { th: string; en: string } };

const pick = (v: { th: string; en: string }, locale: string): string => (locale === "en" && v.en ? v.en : v.th || v.en);
const sizeOf = (n: number): string => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function PortalMedia(p: { shop: string; items: MediaView[]; products: MediaProductView[]; productId: string | null }) {
  const t = useTranslations("agent.portal.media");
  const locale = useLocale();
  return (
    <>
      <Note>{t("about")}</Note>
      {p.products.length > 0 ? (
        <form method="get" action={`/agent/${p.shop}/media`} className="r" style={{ flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
          <label className="fld2" style={{ flex: "1 1 220px" }}>
            <span>{t("filter")}</span>
            <select name="p" defaultValue={p.productId ?? ""}>
              <option value="">{t("all")}</option>
              {p.products.map((x) => (
                <option key={x.id} value={x.id}>
                  {pick(x.title, locale)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn">
            {t("apply")}
          </button>
        </form>
      ) : null}
      {p.items.length === 0 ? (
        <div className="soon" role="status" data-testid="agent-media-empty">
          <b>{p.productId ? t("emptyFiltered") : t("emptyTitle")}</b>
          <span>{t("emptyBody")}</span>
        </div>
      ) : (
        <div data-testid="agent-media-list" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12, minWidth: 0 }}>
          {p.items.map((m) => {
            const title = pick(m.title, locale);
            const caption = pick(m.caption, locale);
            return (
              <section className="mcd" key={m.id} data-testid="agent-media-item" style={{ gap: 8, minWidth: 0 }} aria-label={title}>
                <div style={{ aspectRatio: "4 / 3", borderRadius: 12, overflow: "hidden", background: "var(--ag-sf2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {m.kind === "IMAGE" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url} alt={title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <b aria-hidden="true" style={{ fontSize: 28, letterSpacing: ".08em", color: "var(--ag-mut)" }}>
                      PDF
                    </b>
                  )}
                </div>
                <b style={{ overflowWrap: "anywhere" }}>{title}</b>
                {caption ? (
                  <span className="mu2" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
                    {caption}
                  </span>
                ) : null}
                <small className="mu2">
                  {m.product ? pick(m.product.title, locale) : t("general")} · {m.kind === "PDF" ? "PDF" : t("image")} · {sizeOf(m.bytes)}
                </small>
                <div className="r" style={{ flexWrap: "wrap", gap: 8 }}>
                  <a className="btn sm" href={m.url} target="_blank" rel="noopener noreferrer" data-testid="agent-media-open">
                    {t("open")}
                  </a>
                  <CopyButton text={m.url} failText={t("copyFail")} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
