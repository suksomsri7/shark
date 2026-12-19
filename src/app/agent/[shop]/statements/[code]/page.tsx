// /agent/[shop]/statements/[code] — ค · รายละเอียดใบแจ้งยอด + พิมพ์ A4 (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-2 · 05ค-2b · 05ค-2c)
// 🔴 portalStatement ตัวเดียว: รหัสใบจาก URL ผ่านบริการที่กรองตามบัญชีของ session (ใบของบัญชีอื่น/DRAFT/รหัสผิด ⇒ NOT_FOUND รูปเดียว · SALES ⇒ FORBIDDEN ก่อนแตะรหัส)
// ไม่มี QR ในหน้านี้: payAccount ⇒ ปุ่มไปแผงจ่ายรวม (/statements/pay) · หน้า GET ไม่เขียน
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { dayMonth } from "@/components/agent/portal-format";
import { portalLogo, portalStatement } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../../_lib/meta";
import { needAgent, shopSlugOf } from "../../../_lib/need";
import { dateY } from "../../../_ui/portal-desk";
import { failText } from "../../../_ui/portal-fail";
import { PrintButton } from "../../../_ui/portal-print";
import { StShell } from "../../../_ui/portal-st-shell";
import { StBox, StDetail, StDetailHead, StPrint, StVoidPrint, type StDetailView } from "../../../_ui/portal-statements";

export const metadata: Metadata = AGENT_METADATA;

const ST_CODE_RE = /^[A-Za-z0-9_-]{1,40}$/;

export default agentPage(
  async ({ req: maybe, params }) => {
    const prm = await params;
    const slug = shopSlugOf(prm.shop);
    if (!slug) notFound();
    let raw = "";
    try {
      raw = typeof prm.code === "string" ? decodeURIComponent(prm.code) : "";
    } catch {
      raw = "";
    }
    const code = ST_CODE_RE.test(raw) ? raw : "";
    const list = `/agent/${slug}/statements`;
    const here = code ? `${list}/${encodeURIComponent(code)}` : list;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const locale = await getLocale();
    const [r, logo] = await Promise.all([
      code ? withAgentToken(req, (t) => portalStatement(t, { shopSlug: slug, code })) : Promise.resolve({ ok: false as const, code: "NOT_FOUND" }),
      withAgentToken(req, (t) => portalLogo(t, { shopSlug: slug })),
    ]);
    const shell = (title: string, sub: string | undefined, body: ReactNode) => (
      <StShell shop={slug} role={g.scope.role} me={req.me} shopName={g.shop.name} logoUrl={logo.ok ? logo.url : null} back={list} backLabel={tr("common.back")} title={title} sub={sub}>
        {body}
      </StShell>
    );
    if (!r.ok) {
      const kind = r.code === "FORBIDDEN" ? "forbidden" : r.code === "NOT_FOUND" || r.code === "VALIDATION" ? "notFound" : "fail";
      const lead = kind === "fail" && r.code === "RATE_LIMITED" ? failText(tr as unknown as Parameters<typeof failText>[0], r) : undefined;
      return shell(tr("st.title"), tr("nav.agentOf", { shop: g.shop.name }), <StBox shop={slug} kind={kind} retryHref={here} lead={lead} />);
    }
    const d = r as unknown as StDetailView;
    const printedAt = new Date().toISOString(); // "พิมพ์เมื่อ" ของสำเนาพิมพ์ = เวลาเรนเดอร์ที่เซิร์ฟเวอร์ (ไม่ใช่ client)
    return shell(
      d.code,
      tr("st.period", { from: dayMonth(d.periodFrom, locale), to: dateY(d.periodTo, locale) }),
      <>
        <StDetailHead shop={slug} d={d} printButton={<PrintButton label={tr("st.print")} disabled={false} />} />
        <StDetail shop={slug} d={d} />
        {d.status === "VOID" ? <StVoidPrint d={d} /> : <StPrint d={d} shopName={g.shop.name} printedAt={printedAt} />}
      </>,
    );
  },
  { public: true },
);
