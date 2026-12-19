// /agent/[shop]/statements/pay — ค · จ่ายยอดค้างทั้งหมด (QR พร้อมเพย์รวมระดับบัญชี · RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-3 · 05ค-3b · 05ค-3c)
// 🔴 portalPay({}) ตัวเดียว: ไม่รับยอด/ผู้รับ/รหัสใบจาก URL หรือ client · บัญชี/บทบาทจาก session (SALES ⇒ FORBIDDEN ที่บริการ) · บริการไม่เขียนฐาน (ไม่มีรายการจ่ายให้สร้างซ้ำ)
//   ยอด = Σ คงเหลือใบเปิดตามบริการ · ผู้รับ = หน่วยรับเงินของใบเก่าสุด · QR วาดจาก payload ที่บริการคืน · ไม่ cache (ยอด ณ เวลาสร้าง · "โหลดยอดใหม่" = โหลดหน้านี้)
// กันโอนซ้ำ: ข้อความ "อย่าโอนซ้ำ" ถาวร + แถบ "เปิด QR ยอดนี้ไปแล้วเมื่อ …" ข้ามการโหลดหน้า (PaySeen · sessionStorage ต่อ ร้าน+เลขอ้างอิง+ยอด)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalLogo, portalPay } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../../_lib/meta";
import { needAgent, shopSlugOf } from "../../../_lib/need";
import { qrSvgDataUrl } from "@/components/agent/portal-qr";
import { failText } from "../../../_ui/portal-fail";
import { PayBlockBox, PayPanel, type PayView } from "../../../_ui/portal-pay";
import { StShell } from "../../../_ui/portal-st-shell";
import { StBox } from "../../../_ui/portal-statements";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const here = `/agent/${slug}/statements/pay`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const [r, logo] = await Promise.all([withAgentToken(req, (t) => portalPay(t, { shopSlug: slug })), withAgentToken(req, (t) => portalLogo(t, { shopSlug: slug }))]);
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    const pay = r.ok && r.pay ? (r.pay as PayView) : null;
    const qr = pay ? await qrSvgDataUrl(pay.payload) : null;
    return (
      <StShell
        shop={slug}
        role={g.scope.role}
        me={req.me}
        shopName={g.shop.name}
        logoUrl={logo.ok ? logo.url : null}
        back={`/agent/${slug}/statements`}
        backLabel={tr("common.back")}
        title={tr("pay.title")}
        sub={tr("pay.subShort")}
      >
        <div className="dh">
          <span className="t dkt">
            <a className="mback" href={`/agent/${slug}/statements`}>
              ‹ {tr("st.title")}
            </a>
            <h1>{tr("pay.title")}</h1>
            <small>{tr("pay.sub")}</small>
          </span>
        </div>
        {!r.ok ? (
          r.code === "FORBIDDEN" ? (
            <StBox shop={slug} kind="forbidden" />
          ) : (
            <StBox shop={slug} kind="fail" retryHref={here} lead={failText(tr as unknown as Parameters<typeof failText>[0], r)} />
          )
        ) : pay ? (
          <PayPanel shop={slug} kind="account" pay={pay} tz={r.tz} qr={qr} openCount={r.openCount} refreshHref={here} />
        ) : (
          <PayBlockBox shop={slug} kind="account" block={r.block ?? "OTHER"} retryHref={here} />
        )}
      </StShell>
    );
  },
  { public: true },
);
