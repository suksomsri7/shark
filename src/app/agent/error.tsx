"use client";
// C27 — พอร์ทัลยังไม่พร้อม (RUN TRIPS A1.2b รอบ b) · agentPage โยน error เมื่อ APP_URL ของแพลตฟอร์มไม่ผ่านเกณฑ์ (S3 · OC-2) และเมื่อเกิดข้อผิดพลาดอื่นที่ไม่คาด
// 🔴 เปลือกคงที่ (F-AG11): ไม่ async · ไม่อ่านเซสชัน · ไม่แสดงรายละเอียดข้อผิดพลาด (production ส่งแค่ digest)
import { useTranslations } from "next-intl";
import { GateBody, PublicTop } from "./_ui/kit";

export default function AgentError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  const t = useTranslations("agent.brand");
  return (
    <>
      <PublicTop />
      <main className="pg" aria-label={t("title")}>
        <GateBody kind="UNAVAILABLE" portalHref="/agent/login" onRetry={() => unstable_retry()} />
      </main>
    </>
  );
}
