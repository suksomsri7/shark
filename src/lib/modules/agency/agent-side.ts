// ─────────────────────────────────────────────────────────────
// agency/agent-side.ts — ทางเข้าฝั่งเอเจนซี่ (ฟังก์ชันที่รับ actor { agentUserId }) · RUN TRIPS A1.2a (ใบสั่ง §2 §5.3 §6 §9 · มติ R1 ข้อ 10)
//
// 🔴 import ได้เฉพาะจาก src/lib/platform/agent-auth.ts (ข้อสอบ S-12) — actor ต้องมาจาก session ที่ resolve แล้วเท่านั้น
// 🔴 ไม่อยู่บน facade agency/index.ts · re-export รายการชัด (ไม่มี export *)
// ─────────────────────────────────────────────────────────────
export { applyToShop, acceptShopInvite, withdrawApplication } from "./accounts";
export type { AgentActor, AgentApplication, AccountWriteResult, AgencyDeps, AgencyMail, AgencyOpts, AgencyRateLimiter } from "./accounts";
export { setAgentUserRole, disableAgentUser, eraseAgentUser, closeAgentIdentity, setAgentAccountMember, listAgentTeam } from "./entry";
// ตัวช่วยของ platform/agent-auth.ts (กุญแจ/token · ตัวช่วยตาราง global ใน tx · ค่าคงที่ชุดเดียว)
export {
  AGENT_AUTH_LIMITS,
  AGENT_CLIENT_KEY_RE,
  AGENT_LOGIN_CODE_ID_RE,
  agencyFail,
  agentLoginCodeMail,
  agentTeammateInviteMail,
  bucketOpts,
  canonicalAgentIp,
  cleanAgencyText,
  cleanAgentEmailInput,
  isPgRetryable,
  maskEmail,
  pgErrorCode,
  pgErrorHints,
} from "./accounts-core";
export type { AgencyFail, AgentAuthLimits } from "./accounts-core";
export {
  AgentKeyMissing,
  agentAuthHash,
  agentAuthKeyReady,
  isAgentLoginCodeShape,
  isAgentSessionTokenShape,
  newAgentLoginCode,
  newAgentRowId,
  newAgentSessionToken,
  openTeammateToken,
  safeEqualStr,
  signTeammateToken,
} from "./tokens";
export {
  agentActorNow,
  agentUserOfEmailLoginInTx,
  consumeTeammateJtiInTx,
  createAgentIdentityInTx,
  createTeammateUserInTx,
  lockAgencyKeyInTx,
  teammateInviterValidInTx,
} from "./entry";
export type { AgentIdentityPublic } from "./entry";
export { AGENT_ROLES, normalizeAgentLogin } from "./identity-core";
export type { AgentRole } from "./identity-core";
// TRIPS A1.4a2 ▸ ทางเข้าขายของเอเจนซี่ (ใบสั่ง A1.4 §5.5 · ส่งออกที่นี่ที่เดียว · ไม่มีต่ออายุฝั่งเอเจนซี่ OQ104) ◂
export { agentAvailability, placeAgentHold, releaseAgentHold, cancelAgentRequest, listMyHolds } from "./agent-sell";
export type { AgentSellOpts, AgentSlotDTO, PlaceAgentHoldResult, AgentHoldDTO } from "./agent-sell";
// TRIPS A1.5a3b ▸ ยืนยันการจองของเอเจนซี่ + วงเงิน (agent-book.ts · ใบ a3b ข้อ 7) ◂
export { confirmAgentBooking, myMoney } from "./agent-book";
export type { AgentBookOpts, AgentConfirmResult, MyMoneyResult } from "./agent-book";
// TRIPS A2.1a ▸ พอร์ทัลมือถือของเอเจนซี่ (ใบ A2.1 §3 · มติ D2): ชุด …InScope (scope บังคับในชนิด) + บริการพอร์ทัล (agent-portal.ts) + ชนิดขอบเขต — ผู้เรียก = platform/agent-auth.ts ◂
export { agentAvailabilityInScope, placeAgentHoldInScope, releaseAgentHoldInScope, cancelAgentRequestInScope, listMyHoldsInScope } from "./agent-sell";
export { confirmAgentBookingInScope, myMoneyInScope } from "./agent-book";
export {
  portalHomeOf,
  portalCatalogOf,
  portalAvailabilityOf,
  portalQuoteOf,
  portalHoldOf,
  portalBookOf,
  portalBookReplayOf,
  portalConfirmOf,
  portalReleaseOf,
  portalCancelRequestOf,
  portalLinkResultsOf,
} from "./agent-portal";
export type { PortalOpts, PortalTodo, PortalCatalogItem, PortalSlot, PortalHoldResult, PortalBookResult, PortalLink, PortalLinkRow } from "./agent-portal";
export type { PortalScope, Numbers } from "./portal-core";
// TRIPS A2.1 งานเสริมหลังจอ b ▸ ชนิดฟิลด์อ่านที่เพิ่ม (ประเภทผู้เดินทาง · ผลที่ว่างระดับบน · แถวเดินทางเร็ว ๆ นี้ · ผลล้มของพอร์ทัล) ◂
export type { PortalAvailability, PortalUpcoming, PortalLinkUrls } from "./agent-portal";
export type { PortalPaxType, PortalText, PortalFail, PortalFailCode, PortalTripsFailCode, PortalHoldCause } from "./portal-core";
// TRIPS A2.2a ▸ การจองของฉัน · ผู้เดินทาง (AGENT) · วอเชอร์ฉบับเอเจนซี่ · โลโก้ · ฟีด (ใบ A2.2 §2 · ไม่มี portalPaxLink — มติรอบ 1 B2) — ผู้เรียก = platform/agent-auth.ts ◂
export { portalBookingsOf, portalBookingOf, portalPaxPrepareOf, portalPaxSaveOf, portalVoucherOf, portalLogoOf, portalSetLogoOf, portalAlertsOf } from "./agent-portal";
export type { PortalPaxFail, PortalBookingDetail, PortalPaxSaveResult, PortalStorageOpts, PortalVoucherOpts } from "./agent-portal";
export type { PortalBookingRow, PortalVoucherVM, PortalAlert } from "./portal-core";
// TRIPS A2.3a ▸ พอร์ทัลจอใหญ่ (บริการอ่าน · ใบ A2.3 §2) — ผู้เรียก = platform/agent-auth.ts ◂
export { portalDeskOf, portalTableOf, portalExportOf, portalStatementsOf, portalStatementOf, portalPayOf, portalQuotaOf, PORTAL_EXPORT_LIMITS } from "./agent-portal";
export type { PortalQuotaRow, PortalTableRow, PortalPay, PortalPayBlock } from "./agent-portal";
export type { PortalRowMoney, PortalDeskAlert } from "./portal-core";
// TRIPS A2.4a ▸ คลังสื่อการขาย — ผู้เรียก = platform/agent-auth.ts ◂
export { portalMediaOf } from "./agent-portal";
export type { PortalMedia } from "./agent-portal";
export type { AgentMediaItem, AgentMediaKind } from "./media";
// TRIPS A2.4b ▸ คีย์ API ของเอเจนซี่ (บริการคีย์ · ตัวตรวจคีย์ในร้าน · จุดอ่าน 5 จุดที่ฉายผลใหม่) — ผู้เรียก = platform/agent-auth.ts ◂
export {
  AGENT_API_KEY_MAX,
  AGENT_API_KEY_RE,
  apiAvailabilityOf,
  apiBookingOf,
  apiBookingsOf,
  apiKeyGateOf,
  apiKeyRateOf,
  apiIpRateOf,
  apiKeyTouchOf,
  apiMediaOf,
  apiProductsOf,
  portalApiKeysOf,
  portalCreateApiKeyOf,
  portalRevokeApiKeyOf,
} from "./api-keys";
export type { AgentApiKeyPass, AgentApiKeyRow, AgentApiKeyList, AgentApiKeyCreated, AgentApiKeyReplay, AgentApiOk, AgentApiProduct, AgentApiSlot, AgentApiBooking, AgentApiBookingDetail, AgentApiMedia } from "./api-keys";
// TRIPS A2.4c ▸ webhook ขาออกของเอเจนซี่ (บริการพอร์ทัล · ตัวรับเหตุ/งานส่งอยู่ที่ facade agency) — ผู้เรียก = platform/agent-auth.ts ◂
export { AGENT_WEBHOOK_EVENTS, AGENT_WEBHOOK_MAX, portalCreateWebhookOf, portalDeleteWebhookOf, portalTestWebhookOf, portalUpdateWebhookOf, portalWebhookDeliveriesOf, portalWebhooksOf } from "./agent-webhooks";
export type { AgentWebhookCreated, AgentWebhookDeliveryRow, AgentWebhookError, AgentWebhookEventType, AgentWebhookList, AgentWebhookReplay, AgentWebhookRow, AgentWebhookTestResult } from "./agent-webhooks";
