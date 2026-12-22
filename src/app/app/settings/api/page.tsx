import Link from "next/link";
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { listApiKeys } from "@/lib/api-keys/service";
import { bundleLabelForScopes } from "@/lib/api-keys/scopes";
import { revokeConnectionAction, revokeKeyAction, setKeyMcpGeneralAction } from "./actions";
import { OAuthConnections } from "./OAuthConnections"; // Leka MCP phase 2 ◂
import { grantRoomsOf, listConnections } from "@/lib/oauth/grants"; // Leka MCP phase 2 ◂
import { mcpResource, oauthOrigin } from "@/lib/oauth/config"; // Leka MCP phase 2 ◂
import { tenantDb } from "@/lib/core/db"; // Leka MCP phase 2 ◂
import { ApiKeyForm } from "./ApiKeyForm";
import { LekaMcpCard } from "./LekaMcpCard"; // Leka MCP ◂
import { publicOrigin } from "@/lib/core/origin"; // Leka MCP ◂
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusChip } from "@/components/ui/StatusChip";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { formatThaiDateTime, formatDateTh } from "@/lib/ui/date";
import { evaluate } from "@/lib/core/rbac"; // รอบแก้ MCP (A2) ◂
import { keyRoomPendingProposals } from "@/lib/ai/key-room-pending"; // รอบแก้ MCP (A1) ◂

// ตั้งค่า API สำหรับนักพัฒนา (WO-0061): ออก/เพิกถอนคีย์ให้ระบบอื่นดึงข้อมูลร้านผ่าน REST · ผู้ช่วย AI ภายนอก (MCP) — อ่านทันที · เขียน = ข้อเสนอให้คนยืนยัน
// WO A2: เพิ่มคอลัมน์ขอบเขต/หมดอายุของคีย์ (มาจาก A1) + ลิงก์ไปหน้าคีย์ผูกสมุดบัญชี (เพิ่งมีในหน้าบัญชี)
// รอบแก้ MCP (C2) ▸ ป้ายของคีย์กลางบนหน้านี้ (ป้ายกลาง "อ่าน API กลาง (คีย์รุ่นเดิม)" ของ scopes.ts ใช้หลายหน้า — ไม่แตะ)
const GENERAL_KEY_LABEL = "คีย์กลางของร้าน — อ่านข้อมูลได้ · งานที่เปลี่ยนข้อมูลเป็นข้อเสนอให้คนยืนยัน";

export default async function ApiSettingsPage() {
  const auth = await requireTenant();
  const tenantId = auth.active.tenantId;
  const keys = await listApiKeys({ tenantId });
  // คีย์ของระบบบัญชี: สวิตช์ MCP อยู่ที่หน้าการเชื่อมต่อของระบบบัญชีที่เดียว (ด่านสิทธิ์ของหน้านั้นเข้มกว่า)
  const { accountManagedKey } = await import("@/lib/modules/account/connections");
  const accountKeyIds = new Set<string>();
  for (const k of keys) if (k.systemId && k.revokedAt == null && (await accountManagedKey(tenantId, k.id))) accountKeyIds.add(k.id);
  const accountSystem = await prisma.appSystem.findFirst({
    where: { tenantId, type: "ACCOUNT" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  // Leka MCP ▸ สถานะเปิด MCP ต่อคีย์ + ที่อยู่ปลายทางจากโดเมนของคำขอ (ไม่ผูกโดเมนตายตัว) ◂
  const mcpOn = new Set(
    keys.length
      ? (await prisma.apiKey.findMany({ where: { tenantId, id: { in: keys.map((k) => k.id) }, mcpEnabledAt: { not: null } }, select: { id: true } })).map((k) => k.id)
      : [],
  );
  const mcpEndpoint = `${await publicOrigin().catch(() => "")}/api/v1/mcp`;
  // รอบแก้ MCP (A2) ▸ ปุ่มที่ต้องใช้สิทธิ์ แสดงเฉพาะคนที่มีสิทธิ์ (ด่านเดียวกับ action — evaluate ของ assertCan) · หน้านี้เปิดได้ทุกคนในร้านแบบหน้าตั้งค่าอื่น (ไม่มีด่านระดับหน้า)
  const m = { role: auth.active.role, unitAccess: auth.active.unitAccess as string[], permissions: auth.active.permissions as Record<string, unknown> };
  const canCreate = evaluate(m, { module: "api", action: "api.key.create" });
  const canRevoke = evaluate(m, { module: "api", action: "api.key.revoke" });
  // รอบแก้ MCP (A1) ▸ จำนวนข้อเสนอจากผู้ช่วยภายนอกที่ผู้ใช้นี้ยืนยันได้ (กติกาเดียวกับแผงผู้ช่วย/กล่องงานเข้า) ◂
  const mcpPending = (await keyRoomPendingProposals(tenantId, auth.user.id, { role: auth.active.role }, 100).catch(() => [])).length;
  // Leka MCP phase 2 ▸ การเชื่อมแบบล็อกอิน (OAuth): ที่อยู่ตามแบบ (ไม่ใช่โดเมนของคำขอ — issuer/resource ต้องตรงกันทุกที่) · ข้อเสนอที่รอในห้องของแอปที่ผู้ใช้เชื่อม ◂
  const oo = oauthOrigin();
  const oauthEndpoint = oo.ok ? mcpResource(oo.origin) : null;
  const connections = await listConnections(tenantId, { userId: auth.user.id, role: auth.active.role }).catch(() => []);
  const grantRooms = [...(await grantRoomsOf(tenantId, auth.user.id).catch(() => new Map<string, string>())).keys()];
  const oauthPending = grantRooms.length
    ? await tenantDb({ tenantId }).aiProposal.count({ where: { conversationId: { in: grantRooms }, status: "PENDING", expiresAt: { gt: new Date() } } }).catch(() => 0)
    : 0;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title="API สำหรับนักพัฒนา"
        desc="ออกคีย์ให้ระบบอื่นหรือผู้ช่วย AI ที่คุณใช้ (เช่น เว็บไซต์ แอปภายนอก Claude หรือ ChatGPT) เชื่อมกับร้าน — คีย์อ่านข้อมูลได้ทันที ส่วนอะไรที่จะเปลี่ยนข้อมูลจะกลายเป็นข้อเสนอให้คนในร้านกดยืนยันก่อนเสมอ"
      />

      <Section title="เอกสารการเชื่อมต่อ" card>
        <p className="text-sm text-[color:var(--color-muted)]">
          ดูวิธีเรียกใช้ รายการ endpoint และตัวอย่างคำสั่งได้ที่หน้า{" "}
          <Link href="/developers" className="font-medium underline" target="_blank">
            คู่มือนักพัฒนา
          </Link>
          . แต่ละคีย์เรียกได้สูงสุด 60 ครั้งต่อนาที · REST API ของหน้านี้อ่านอย่างเดียว ส่วนเครื่องมือของผู้ช่วย AI (รวม MCP ด้านล่าง) เสนอการเปลี่ยนแปลงได้
          แต่ทุกอย่างที่เปลี่ยนข้อมูลต้องมีคนในร้านกดยืนยันก่อน
        </p>
        <p className="mt-2 text-sm text-[color:var(--color-muted)]">
          {accountSystem ? (
            <>
              ต้องการคีย์ที่ผูกกับสมุดบัญชีเล่มใดเล่มหนึ่ง (จำกัดขอบเขต/วันหมดอายุ/หมุนได้) ไปที่{" "}
              <Link
                href={`/app/sys/${accountSystem.id}/account/settings/connections?s=api`}
                className="font-medium underline"
                data-testid="platform-api-key-account-link"
              >
                ตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API ของระบบบัญชี
              </Link>
            </>
          ) : (
            <>
              ยังไม่ได้เปิดระบบบัญชีในร้านนี้ —{" "}
              <Link href="/app" className="font-medium underline" data-testid="platform-api-key-account-link">
                เปิดระบบบัญชีก่อน
              </Link>{" "}
              จึงจะออกคีย์ที่ผูกกับสมุดบัญชีได้
            </>
          )}
        </p>
      </Section>

      <Section title="คีย์ทั้งหมด" card>
        {keys.length === 0 ? (
          <EmptyState text="ยังไม่มีคีย์ — สร้างคีย์แรกด้านล่างเพื่อเริ่มเชื่อมต่อระบบอื่น" />
        ) : (
          <div className="flex flex-col gap-2">
            {keys.map((k) => {
              const revoked = k.revokedAt != null;
              return (
                <div
                  key={k.id}
                  className="flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{k.name}</span>
                      <StatusChip
                        value={revoked ? "off" : "on"}
                        map={{ on: "ใช้งานอยู่", off: "เพิกถอนแล้ว" }}
                        tone={revoked ? "muted" : "strong"}
                      />
                    </div>
                    <div className="truncate text-xs text-[color:var(--color-muted)]">
                      <code>{k.prefix}…</code>
                      {" · "}
                      {k.lastUsedAt ? `ใช้ล่าสุด ${formatThaiDateTime(k.lastUsedAt)}` : "ยังไม่เคยใช้"}
                    </div>
                    <div className="text-xs text-[color:var(--color-muted)]" data-testid={`api-key-row-scopes-${k.id}`}>
                      ขอบเขต: {k.scopes.length === 0 && k.systemId == null ? GENERAL_KEY_LABEL : bundleLabelForScopes(k.scopes)}
                      {" · "}
                      {k.expiresAt ? `หมดอายุ ${formatDateTh(k.expiresAt)}` : "ไม่หมดอายุ"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!revoked && canRevoke && (
                      <ConfirmDialog
                        triggerLabel="เพิกถอน"
                        triggerClassName="btn-sm"
                        title="เพิกถอนคีย์นี้?"
                        detail={`"${k.name}" จะใช้เรียก API ไม่ได้อีกทันที ระบบที่ใช้คีย์นี้จะถูกตัดการเชื่อมต่อ`}
                        confirmLabel="ยืนยันเพิกถอน"
                        danger
                        action={revokeKeyAction}
                        fields={{ id: k.id }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="ผู้ช่วย AI ภายนอก (MCP)" card>
        <LekaMcpCard
          endpoint={mcpEndpoint}
          keys={keys.map((k) => ({
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            revoked: k.revokedAt != null,
            enabled: mcpOn.has(k.id),
            general: k.scopes.length === 0 && k.systemId == null,
            scopeLabel: bundleLabelForScopes(k.scopes),
            accountManaged: accountKeyIds.has(k.id),
          }))}
          setMcp={setKeyMcpGeneralAction}
          canManage={canCreate}
          pendingCount={mcpPending + oauthPending}
          oauthEndpoint={oauthEndpoint}
        />
      </Section>

      <Section title="แอปที่เชื่อมไว้ (เข้าสู่ระบบด้วยบัญชีเลขา)" card>
        <OAuthConnections rows={connections} owner={auth.active.role === "OWNER"} revoke={revokeConnectionAction} />
      </Section>

      <Section title="สร้างคีย์ใหม่" card>
        {canCreate ? (
          <ApiKeyForm />
        ) : (
          <p className="text-sm text-[color:var(--color-muted)]" data-testid="api-key-no-permission">
            บัญชีนี้ไม่มีสิทธิ์ออกคีย์ API — ขอให้เจ้าของร้านสร้างให้ หรือเปิดสิทธิ์ &quot;ออกคีย์ API&quot; ให้ก่อน
          </p>
        )}
      </Section>
    </div>
  );
}
