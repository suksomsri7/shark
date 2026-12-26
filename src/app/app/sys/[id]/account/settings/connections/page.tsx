import { requireAccountPage } from "@/lib/modules/account/guard";
import {
  CONNECTION_SETTINGS_SUBS,
  DEFAULT_CONNECTION_SUB,
  connectionSubLabel,
} from "@/lib/modules/account/settings-nav";
import { CONNECTION_SOON, buildConnectionCards } from "@/lib/modules/account/connections";
import {
  connectAction,
  createApiKeyAction,
  createWebhookAction,
  disconnectAction,
  revokeApiKeyAction,
  rotateApiKeyAction,
  setKeyMcpAction,
  setLinkOptionAction,
  testWebhookAction,
  updateWebhookAction,
} from "@/lib/modules/account/connections-actions";
import { pendingExternalProposals } from "@/lib/modules/account/mcp-pending"; // ACC T6.12 ◂
import { McpCard } from "@/components/account-v2/McpCard"; // ACC T6.12 ◂
import { listApiKeys } from "@/lib/api-keys/service";
import { accountKeysNeedReissue, accountKeysWiderThanCreator } from "@/lib/modules/account/access";
import { ACCOUNT_SCOPE_KEYS } from "@/lib/api-keys/scopes"; // CRM C5.5-fix8 r2 ◂
import { listDeliveries, listEndpoints } from "@/lib/webhooks/service";
import { WEBHOOK_EVENTS, webhookEventLabel } from "@/lib/webhooks/labels";
import { SettingsNav } from "@/components/account-v2/SettingsNav";
import { ConnectionsPanel } from "@/components/account-v2/ConnectionsPanel";
import { formatDateTh } from "@/lib/ui/date";
import { prisma } from "@/lib/core/db";
import { publicOrigin } from "@/lib/core/origin"; // ACC T6.12 ◂

// หน้า "ตั้งค่า › การเชื่อมต่อ" (SPEC §9.5 · WO 8.3 · เฟรม g14)
// หัวข้อย่อย `?s=` : shark (ระบบใน SHARK) · etax (🕓) · api (แอปภายนอก/API)
export const dynamic = "force-dynamic";

/** เหตุการณ์บัญชีที่ให้เลือกสมัคร (กรองจากทะเบียนกลางของแพลตฟอร์ม — ไม่พิมพ์ลิสต์ซ้ำ) */
const ACCOUNT_EVENTS = WEBHOOK_EVENTS.filter((e) => e.value.startsWith("account."));

/** "ดูรายการที่ลง" — พาไปหน้าที่เห็นรายการที่ระบบนั้นลงบัญชีให้จริง */
function recentHrefFor(base: string, kind: string): string {
  switch (kind) {
    case "POS":
      return `${base}/docs/TAX_INVOICE_ABB`;
    case "CRM":
      return `${base}/docs/QUOTATION`;
    case "CHAT":
      return `${base}/documents/inbox`;
    case "INVENTORY":
      return `${base}/journal?q=สินค้าคงเหลือ`;
    default:
      return `${base}/journal`;
  }
}

export default async function AccountConnectionsSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const { id } = await params;
  const { s: subRaw } = await searchParams;
  const { auth, tenantId, systemId, sys, userId } = await requireAccountPage(id, "account.settings.manage");
  const base = `/app/sys/${id}/account`;
  const ctx = { tenantId, systemId };

  const hasSub = !!subRaw && CONNECTION_SETTINGS_SUBS.some((x) => x.key === subRaw);
  const sub = hasSub ? subRaw! : DEFAULT_CONNECTION_SUB;

  // อ่านเฉพาะที่หัวข้อนั้นใช้จริง (คีย์/ฮุคเป็น query ของแพลตฟอร์ม — ไม่ควรจ่ายทุกครั้งที่เปิดหน้าการ์ด)
  // SVC D.15-K1 ▸ หน้านี้แสดงการ์ด "หอพัก" ต่อหน่วย DORM ด้วย (REST /links คงชุดเดิม) ◂
  const cards = sub === "shark" ? await buildConnectionCards(ctx, new Date(), { dormUnits: true }) : [];
  const [keysAll, endpoints, deliveries] =
    sub === "api"
      ? await Promise.all([listApiKeys({ tenantId }), listEndpoints({ tenantId }), listDeliveries({ tenantId }, 10)])
      : [[], [], []];
  // CRM C5.4-B ▸ hunter H2: แสดง/จัดการเฉพาะคีย์ของบัญชี (ผูกระบบบัญชีเล่มใดก็ได้) —
  //   คีย์ของโมดูลอื่นจัดการจากหน้าตั้งค่า API ของโมดูลนั้น (action ก็ปฏิเสธซ้ำ — accountManagedKey)
  const accountSystemIds = new Set(
    keysAll.some((k) => !!k.systemId)
      ? (await prisma.appSystem.findMany({ where: { tenantId, type: "ACCOUNT" }, select: { id: true } })).map((x) => x.id)
      : [],
  );
  // CRM C5.5-fix8 r2 ▸ (RV-5 · Q2) กติกาเดียวกับ accountManagedKey: ผูกระบบบัญชี และทุกสิทธิ์อยู่ใน ACCOUNT_SCOPE_KEYS — คีย์กลางของร้าน
  //   (ไม่ผูกระบบ) และคีย์ที่ถือสิทธิ์ของระบบอื่นไม่แสดงที่นี่แล้ว (ปุ่มหมุน/เพิกถอนจะถูกปฏิเสธอยู่ดี) ◂
  const keys = keysAll.filter((k) => !!k.systemId && accountSystemIds.has(k.systemId) && k.scopes.every((sc) => ACCOUNT_SCOPE_KEYS.includes(sc)));
  // audit 1214 รอบ 2 (C6) ▸ ป้าย "ใช้ไม่ได้" ของคีย์ที่กว้างกว่าสิทธิ์ปัจจุบันของผู้ออก (ด่านเดียวกับ REST ทุกคำขอ) ◂
  const widerKeys = sub === "api" && keys.length ? await accountKeysWiderThanCreator(tenantId, keys) : new Map<string, string>();
  const reissueKeys = sub === "api" && keys.length ? await accountKeysNeedReissue(tenantId, keys) : new Map<string, string>(); // audit 1214 RV2 (SF5) ◂

  // ป้ายชื่อสมุดบัญชีต่อคีย์ (WO A2) — คีย์ของทั้ง tenant อาจผูกสมุดอื่นนอกจากเล่มนี้ด้วย
  const otherSystemIds = Array.from(
    new Set(keys.map((k) => k.systemId).filter((x): x is string => !!x && x !== systemId)),
  );
  const otherSystems =
    otherSystemIds.length > 0
      ? await prisma.appSystem.findMany({ where: { id: { in: otherSystemIds } }, select: { id: true, name: true } })
      : [];
  // ACC T6.12 ▸ การ์ด MCP (เฉพาะหัวข้อ api) — สถานะเปิด MCP ต่อคีย์ + ข้อเสนอจากผู้ช่วยภายนอกที่รอยืนยัน ◂
  const mcpOn =
    sub === "api" && keys.length
      ? new Set((await prisma.apiKey.findMany({ where: { tenantId, id: { in: keys.map((k) => k.id) }, mcpEnabledAt: { not: null } }, select: { id: true } })).map((k) => k.id))
      : new Set<string>();
  const mcpPending = sub === "api" ? await pendingExternalProposals({ userId, membership: { role: auth.active.role } }, tenantId, systemId) : { count: 0, hidden: false, items: [] };
  const origin = await publicOrigin().catch(() => "");
  const systemNameById = new Map<string, string>([[systemId, sys.name], ...otherSystems.map((x) => [x.id, x.name] as const)]);

  return (
    <ConnectionsPanel
      systemId={systemId}
      base={base}
      sub={sub}
      subLabel={connectionSubLabel(sub)}
      cards={cards}
      soonCards={CONNECTION_SOON}
      mappingHref={`${base}/accounts/mapping`}
      recentHrefs={Object.fromEntries(cards.map((c) => [c.key, c.key.startsWith("DORM-") ? `${base}/documents` : recentHrefFor(base, c.kind)]))}
      apiKeys={keys.map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        createdAt: formatDateTh(k.createdAt),
        revoked: !!k.revokedAt,
        scopes: k.scopes,
        systemLabel: k.systemId ? (systemNameById.get(k.systemId) ?? "สมุดอื่น") : "ทั้งร้าน",
        expiresLabel: k.expiresAt ? formatDateTh(k.expiresAt) : "ไม่หมดอายุ",
        lastUsedLabel: k.lastUsedAt ? formatDateTh(k.lastUsedAt) : "ยังไม่เคยใช้",
        widerThanCreator: widerKeys.get(k.id) ?? null,
        reissue: reissueKeys.get(k.id) ?? null,
      }))}
      webhooks={endpoints.map((e) => ({
        id: e.id,
        url: e.url,
        active: e.active,
        events: (Array.isArray(e.eventsJson) ? (e.eventsJson as unknown[]) : [])
          .filter((x): x is string => typeof x === "string")
          .map((x) => webhookEventLabel(x)),
        secret: e.secret,
      }))}
      deliveries={deliveries.map((d) => ({
        id: d.id,
        url: d.endpoint?.url ?? "",
        event: webhookEventLabel(d.eventType),
        status: d.status,
        at: formatDateTh(d.createdAt),
      }))}
      accountEvents={ACCOUNT_EVENTS}
      connect={connectAction}
      disconnect={disconnectAction}
      setOption={setLinkOptionAction}
      createKey={createApiKeyAction}
      revokeKey={revokeApiKeyAction}
      rotateKey={rotateApiKeyAction}
      createHook={createWebhookAction}
      updateHook={updateWebhookAction}
      testHook={testWebhookAction}
      nav={<SettingsNav base={base} activeGroup="connections" activeSub={sub} />}
      mobileNav={<SettingsNav base={base} activeGroup="connections" activeSub={hasSub ? sub : ""} />}
      showMobileNavOnly={!hasSub}
      mcpCard={
        sub === "api" ? (
          <McpCard
            systemId={systemId}
            endpoint={`${origin}/api/v1/account/mcp`}
            keys={keys.filter((k) => k.systemId === systemId).map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, revoked: !!k.revokedAt, enabled: mcpOn.has(k.id), scopesCount: k.scopes.length }))}
            pendingCount={mcpPending.count}
            pendingHidden={mcpPending.hidden}
            pending={mcpPending.items.map((p) => ({ id: p.id, summary: p.summary, keyName: p.keyName, createdAt: formatDateTh(p.createdAt), destructive: p.risk === "DESTRUCTIVE" }))}
            setMcp={setKeyMcpAction}
          />
        ) : undefined
      }
    />
  );
}
