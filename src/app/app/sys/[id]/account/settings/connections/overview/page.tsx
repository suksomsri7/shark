// ACC T6.8 (เลน 2 · T6b) — ภาพรวมการเชื่อมบัญชีกับระบบอื่นของร้าน (อ่านอย่างเดียว · ไม่มีสวิตช์ · ลิงก์ไปที่แก้)
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { integrationOverview } from "@/lib/modules/account/integration-overview";

export const dynamic = "force-dynamic";
const ymd = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "ยังไม่เคย");
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function IntegrationOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId, systemId } = await requireAccountPage(id, "account.report.view");
  const base = `/app/sys/${id}/account`;
  const rows = await integrationOverview({ tenantId, systemId }, base);
  return (
    <div className="flex max-w-5xl flex-col gap-4" data-testid="integrations-page">
      <h1 className="text-2xl font-semibold">ภาพรวมการเชื่อมระบบ</h1>
      <p className="text-sm text-neutral-600">บัญชีของร้านต่อกับระบบอื่นอย่างไร · ลงบัญชีล่าสุดเมื่อไร · มีรายการค้างลงไหม — เปิด/ปิดการเชื่อมที่ <Link className="underline" href={`${base}/settings/connections`}>การเชื่อมต่อ</Link></p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm" data-testid="integrations-table">
          <thead>
            <tr className="border-b text-left text-xs text-neutral-600">
              <th className="py-2 pr-3">ระบบ</th>
              <th className="py-2 pr-3">การเชื่อม</th>
              <th className="py-2 pr-3">ลงบัญชีล่าสุด</th>
              <th className="py-2 pr-3 text-right">ใบสำคัญ 30 วัน</th>
              <th className="py-2 pr-3">ค้างลงบัญชี</th>
              <th className="py-2">ไปแก้ที่</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b align-top" data-testid={`integrations-${r.key}`}>
                <td className="py-2 pr-3 font-medium">{r.label}</td>
                <td className="py-2 pr-3">{r.connectedNote}</td>
                <td className="py-2 pr-3">{ymd(r.lastPostedAt)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{r.postedLast30}</td>
                <td className="py-2 pr-3">{r.pending ? `${r.pending.textTh}${r.pending.amountSatang ? ` · ฿${baht(r.pending.amountSatang)}` : ""}` : r.connected && r.key !== "POS" ? "— (ระบบนี้ไม่มีตัวนับรายการค้าง)" : "—"}</td>
                <td className="py-2">
                  <div className="flex flex-col gap-1">
                    {r.fix.map((f) => (
                      <Link key={f.href} className="underline" href={f.href}>{f.labelTh}</Link>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
