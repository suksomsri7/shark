// C22 — เปิดหน้าร้านไม่ได้ (RUN TRIPS A1.2b รอบ b) · ทุกกรณี (ไม่มีร้าน · ไม่มีบัญชี · รออนุมัติของคนอื่น · ร้านระงับ · ตัวพิมพ์ต่าง) = จอนี้จอเดียว ไบต์เดียวกัน (H5)
// 🔴 เปลือกคงที่ (F-AG11): ไม่อ่านเซสชัน/ร้าน ⇒ หัวจอเป็นแบบกลาง (ไม่มีชื่อเอเจนซี่ — ต่างจากภาพ C22 โดยตั้งใจ) · ไม่ async
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Note, StateBox } from "@/components/agent/ui";

export default function AgentNotFound() {
  const t = useTranslations("agent");
  return (
    <>
      <header className="agtop">
        <span className="mk o" aria-hidden="true">{t("brand.mark")}</span>
        <span className="nm">
          <b>{t("brand.title")}</b>
          <small>{t("brand.sub")}</small>
        </span>
      </header>
      <main className="pg">
        <StateBox mark="?" tone="inf" title={t("state.notFoundTitle")} lead={t("state.notFoundLead")} />
        <Note>{t("state.notFoundNote")}</Note>
        <Link className="inbtn" href="/agent">
          {t("common.goShops")}
        </Link>
      </main>
    </>
  );
}
