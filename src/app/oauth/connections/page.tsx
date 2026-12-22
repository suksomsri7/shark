// /oauth/connections — "แอปที่เชื่อมไว้" นอก /app (รอบแก้ 20 ธ.ค. · A15)
//   บน production เบราว์เซอร์ทั่วไปเปิด /app/* ไม่ได้ (proxy.ts browserBlockedFromApp → /use-app) แต่หน้าความยินยอมเปิดในเบราว์เซอร์
//   ⇒ คนที่เชื่อม Claude จากเบราว์เซอร์ต้องตัดการเชื่อมได้จากเบราว์เซอร์เดียวกัน: หน้านี้ใช้ session เดียวกัน · รายการ/ตัดการเชื่อมชุดเดียวกับ ตั้งค่า › API
//   ทุกร้านที่บัญชีเป็นสมาชิก (ของตัวเอง · เจ้าของร้านเห็นของทุกคนในร้าน) · ฝัง iframe ไม่ได้ + ไม่แคช (proxy: /oauth/*)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/core/context";
import { listConnections } from "@/lib/oauth/grants";
import { CONNECTIONS_PATH } from "@/lib/oauth/return-to";
import { OAuthConnections } from "@/app/app/settings/api/OAuthConnections";
import { revokeMyConnectionAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "แอปที่เชื่อมกับเลขา", robots: { index: false, follow: false } };

export default async function ConnectionsPage() {
  const auth = await getAuth();
  if (!auth) redirect(`/api/oauth/login?next=${encodeURIComponent(CONNECTIONS_PATH)}`);
  const shops = await Promise.all(
    auth.memberships.map(async (m) => ({ tenantId: m.tenantId, name: m.tenant.name, owner: m.role === "OWNER", rows: await listConnections(m.tenantId, { userId: auth.user.id, role: m.role }).catch(() => []) })),
  );
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-12" data-testid="oauth-connections-page">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">แอปที่เชื่อมกับเลขา</h1>
        <p className="text-sm text-[color:var(--color-muted)]">
          ผู้ช่วยภายนอก (เช่น Claude) ที่เชื่อมด้วยบัญชี <span className="font-medium text-[color:var(--color-ink)]">{auth.user.email}</span> — ตัดการเชื่อมแล้วแอปนั้นใช้เลขาในนามคุณไม่ได้อีกทันที
        </p>
      </div>
      {shops.length === 0 && <p className="text-sm">บัญชีนี้ยังไม่ได้อยู่ในร้านใด</p>}
      {shops.map((s) => (
        <section key={s.tenantId} className="card flex flex-col gap-3" data-testid="oauth-connections-shop">
          <h2 className="text-base font-semibold">{s.name}</h2>
          <OAuthConnections rows={s.rows} owner={s.owner} revoke={revokeMyConnectionAction} tenantId={s.tenantId} />
        </section>
      ))}
    </main>
  );
}
