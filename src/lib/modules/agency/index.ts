// ─────────────────────────────────────────────────────────────
// agency — facade ของโมดูลเอเจนซี่ (โมดูลอื่นเรียกผ่านไฟล์นี้เท่านั้น) · RUN TRIPS A1.1
// ใบนี้: ฟังก์ชันพื้นฐานของตัวตนเอเจนซี่ระดับแพลตฟอร์ม (ใบสั่ง §5) — บัญชีต่อร้าน/ราคา/โควตา/สมุด = A1.2–A2.5
// 🔴 ไม่มี `export *` · ผู้กระทำ AGENT ในเส้นทางขาย/จอง/คืนเงินของ trips ยังคง FORBIDDEN AGENCY_NOT_ENABLED จน A1.4
// ─────────────────────────────────────────────────────────────
export {
  AGENT_ROLES,
  AGENT_LOGIN_KINDS,
  AGENT_PUBLIC_CODE_ALPHABET,
  AGENT_PUBLIC_CODE_RE,
  AGENT_IDENTITY_PUBLIC_FIELDS,
  makeAgentPublicCode,
  isAgentPublicCode,
  normalizeAgentLogin,
  normalizeJuristicTaxId,
} from "./identity-core";
export type { AgentRole, AgentLoginKind } from "./identity-core";
export {
  agentTaxIdHash,
  createAgentIdentity,
  findAgentIdentityByCode,
  agentUserByLogin,
  updateAgentIdentity,
  setAgentIdentityTaxId,
  verifyAgentIdentityTaxId,
  addAgentLogin,
  listAgentAccountsOfUser,
} from "./entry";
export type { AgentIdentityPublic, AgentEntryFail, AgentLoginInput } from "./entry";
// TRIPS A1.2a ▸ ทะเบียนเอเจนซี่ต่อร้าน (ใบสั่ง §3 + §7) — ฝั่งร้าน + ส่วนบริสุทธิ์ · ฟังก์ชันฝั่งเอเจนซี่ (รับ actor { agentUserId }) ไม่อยู่ที่นี่
//   (อยู่ใน agency/agent-side.ts ซึ่ง import ได้เฉพาะจาก platform/agent-auth.ts · มติ R1 ข้อ 10)
export {
  AGENT_ACCOUNT_STATUSES,
  AGENT_ACCOUNT_ACTIONS,
  AGENT_CLOSE_REASONS,
  STICKY_CLOSE_REASONS,
  AGENCY_ERROR_CODES,
  AGENCY_APPLY_PRIVACY_NOTICE_VERSION,
  AGENT_CLIENT_KEY_RE,
  AGENT_SESSION_TOKEN_RE,
  SHOP_AGENT_ACCOUNT_KEYS,
  SHOP_AGENT_LIST_KEYS,
  NEVER_SHOW_TO_SHOP_KEYS,
  agentAccountTransition,
  cleanAgencyText,
  licenceWarnings,
  maskEmail,
  agentLoginCodeMail,
} from "./accounts-core";
export type { AgentAccountStatus, AgentAccountAction, AgentCloseReason, AgencyErrorCode, AgencyFail, AgentTransition, LicenceWarning } from "./accounts-core";
export {
  listAgentAccounts,
  getAgentAccount,
  inviteAgent,
  reissueAgentInvite,
  revokeAgentInvite,
  approveAgentAccount,
  rejectAgentAccount,
  suspendAgentAccount,
  reinstateAgentAccount,
  closeAgentAccount,
  updateAgentAccountProfile,
  lookupAgentIdentityByCode,
  linkAgentCrmCompany,
  unlinkAgentCrmCompany,
  removeAgentAccountMember, // r2 (มติ §10 ข้อ 12)
} from "./accounts";
export type { ShopCtx, AgencyOpts, AgencyDeps, AccountWriteResult, ShopAgentAccountDTO, ShopAgentListItem, InviteAgentInput, InviteResult, AgentProfilePatch, AgentPayeeType } from "./accounts";
// ◂ TRIPS A1.2a
// TRIPS A1.3a ▸ ระดับ A/B/C · rate card · แถวราคา 3 แบบ + คอมฯ บาทต่อที่นั่ง · ช่วงพิเศษ · ตัวเลือกชั้นเอเจนซี่ · port ราคาเอเจนซี่ · เครื่องลองคิด (ใบสั่ง §3 §6–§9)
//   ฝั่งร้านเท่านั้น — ไม่มีฟังก์ชันฝั่งเอเจนซี่ · port ลงทะเบียนเข้า trips ผ่าน installAgencyPricingPort (จุดติดตั้ง platform/sellables.ts)
export {
  AGENT_TIER_CODES,
  AGENT_RATE_MODES,
  AGENT_RATE_CARD_STATUSES,
  AGENT_RATE_CARD_ACTIONS,
  AGENT_RATE_LIMITS,
  AGENT_RATE_REASONS,
  SHOP_RATE_CARD_KEYS,
  SHOP_RATE_KEYS,
  AGENT_RATE_AUDIT_KEYS,
  rateCardTransition,
  normalizeAgentRate,
  dateRangesOverlap,
  rateRowsConflict,
  resolveAgentLayer,
  decideCommissionVatMode,
  buildAgencyPricingInput,
} from "./rates-core";
export type {
  AgentTierCode,
  AgentRateMode,
  AgentRateCardStatus,
  AgentRateCardAction,
  AgentRateReason,
  RateRow,
  RateCardRow,
  RateFacts,
  LayerTrace,
  RateTrace,
  AgencyPricingBuilt,
} from "./rates-core";
export {
  ensureAgentTiers,
  listAgentTiers,
  setAgentAccountTier,
  listAgentRateCards,
  getAgentRateCard,
  createAgentRateCard,
  updateAgentRateCard,
  setAgentRateCardStatus,
  upsertAgentRate,
  setAgentRateActive,
  agencyPricingPort,
  installAgencyPricingPort,
  tryAgentPrice,
} from "./rates";
export type { RatesCtx, RatesOpts, AgentTierDTO, ShopRateDTO, ShopRateCardDTO, ShopRateCardListItem, TryAgentPriceResult } from "./rates";
// ◂ TRIPS A1.3a
// TRIPS A1.4 ▸ โควตาเอเจนซี่ รอบ a1 (ใบสั่ง ledger/trips-briefs/A1.4.md §5.4 · ผู้กระทำ STAFF/SYSTEM): แม่แบบ · โควตารายรอบ · คืน · หยุดขาย · สรุป · งานสร้างจากแม่แบบ
//   ตัวนับโควตาเป็นของ trips/quota.ts (Q-9) — บริการร้านเรียก *InTx ของ facade trips ในธุรกรรมของตัวเอง
export { AGENT_SELL_LIMITS, AGENT_CHANNELS, QUOTA_LIMITS, QUOTA_REASONS, sellPolicyOf, overlappingBlock, stopSellError, agencyFailOfTrips } from "./allotment-core";
export type { AgentSellPolicy, SourcedPolicy, PolicySource, QuotaReason, AgentChannel } from "./allotment-core";
export {
  listAllotmentBlocks,
  saveAllotmentBlock,
  setDepartureAllotment,
  releaseAllotmentNow,
  listDepartureAllotments,
  agentQuotaSummary,
  listAgentStopSells,
  createAgentStopSell,
  liftAgentStopSell,
} from "./allotment";
export type { QuotaCtx, QuotaOpts, QuotaApplied, ShopAllotmentBlockDTO, ShopStopSellDTO } from "./allotment";
export { runMaterializeAllotments } from "./entry";
export type { MaterializeAllotmentsResult } from "./entry";
// TRIPS A1.4a2 ▸ คิวคำขอ "ต้องขอก่อน" ของร้าน (§5.6 · agency.request.decide) — ทางเข้าของเอเจนซี่อยู่ agent-side.ts เท่านั้น ◂
export { listAgentRequests, decideAgentRequest, extendAgentHold } from "./requests";
export type { RequestsCtx, RequestsOpts, ShopAgentRequestDTO } from "./requests";
// ◂ TRIPS A1.4
// TRIPS A1.5a2 ▸ บริการเงินเอเจนซี่ฝั่งร้าน (ใบสั่ง A1.5 §5.4 · มติ §14) — สมุดเขียนผ่าน facade trips · คำอนุมัติผ่าน trips (ไม่มีเส้น agency→approval)
//   AGENCY_FAIL_MESSAGES ของ facade = ข้อความต่อรหัสเดิม (accounts-core) + ข้อความของเหตุ §5.8 (มติ §14 ข้อ 8 · accounts-core เป็นไฟล์ต้องห้ามของ a2 ⇒ รวมที่นี่) ◂
import { AGENCY_FAIL_MESSAGES as AGENCY_CODE_MESSAGES } from "./accounts-core";
import { AGENT_MONEY_REASON_MESSAGES } from "./agent-money-core";
export const AGENCY_FAIL_MESSAGES = { ...AGENCY_CODE_MESSAGES, ...AGENT_MONEY_REASON_MESSAGES } as const;
export {
  AGENT_MONEY_PERMS,
  AGENT_MONEY_REASON_CODES,
  AGENT_MONEY_REASON_LABELS,
  AGENT_MONEY_REASON_MESSAGES,
  AGENT_MONEY_WARNINGS,
  AGENT_MONEY_WARNING_TH,
  moneyPolicyOf,
} from "./agent-money-core";
export type { AgentMoneyWarning, MoneyPolicy } from "./agent-money-core";
export { agentMoneySummary, listAgentLedger, recordAgentReceipt, requestAgentRefundApproval, requestAgentAdjustApproval, refundToAgent, adjustAgentLedger, pendingAgencyMoneyDocs } from "./agent-money";
export type { MoneyCtx, MoneyOpts, MoneyWriteResult, AgentMoneySummaryDTO } from "./agent-money";
// ◂ TRIPS A1.5a2
// TRIPS A1.6a2 ▸ ใบแจ้งยอดรายงวดเอเจนซี่ฝั่งร้าน (ใบสั่ง A1.6 §3.2 · มติรอบ 5–6 · OB-1…OB-11) ◂
export { generateAgentStatement, issueAgentStatement, voidAgentStatement, listAgentStatements, agentStatementDetail, agencyAging, AGENT_STATEMENT_PERMS } from "./agent-money-statement";
export type { StatementCtx, StatementOpts, GenerateAgentStatementDTO, IssueAgentStatementDTO, VoidAgentStatementDTO, AgencyAgingTotals } from "./agent-money-statement";
// TRIPS A1.8a ▸ ลิงก์ขายของเอเจนซี่ฝั่งร้าน (ใบสั่ง A1.8 §3.1 · OE-1 OE-2): สร้าง/เพิกถอน/รายการ + ตัวแก้รหัสของหน้าจอง (ลงทะเบียนผ่าน installAgencyPricingPort) ◂
export { createAgentLink, revokeAgentLink, listAgentLinks, resolveAgentLinkForBook } from "./links";
export type { AgentLinkCtx, AgentLinkOpts, AgentLinkDTO, AgentLinkFail, AgentLinkErrorCode } from "./links";
export { newLinkCode, AGENT_LINK_CODE_RE } from "./links-core";
// TRIPS A2.3c ▸ อีเมลแจ้งเอเจนซี่ (ใบ A2.3 §4 · มติรอบ 4): ตัวรับเหตุ (outbox-consumers ผ่าน compose · ไม่ throw) + ตัวส่งซ้ำของงานรายชั่วโมง ◂
export { onAgencyNotifyEvent, runAgentNotifyRetry, AGENT_NOTIFY_TEMPLATES, AGENT_NOTIFY_MAX_TRIES } from "./agent-notify";
export type { AgentNotifyKind, AgentNotifyOutcome, AgentNotifyRetryResult } from "./agent-notify";
// TRIPS A2.4c ▸ webhook ขาออกของเอเจนซี่ (ใบ A2.4 §4.3 §4.4): ตัวรับเหตุ (outbox-consumers ผ่าน compose · จองแถวอย่างเดียว · ไม่ throw) + งานส่งรายนาที ◂
export { onAgentWebhookEvent, runAgentWebhookDeliveries } from "./agent-webhooks";
export type { AgentWebhookRunOpts, AgentWebhookRunResult } from "./agent-webhooks";
// TRIPS A2.5c1 ▸ ร้านดู/เพิกถอนคีย์ API · ปิด webhook · สวิตช์รายเอเจนซี่ (ใบ A2.5-current §c1) ◂
export { listAgentConnections, revokeAgentApiKeyByShop, disableAgentWebhookByShop, setAgentConnectionSwitch, AGENT_CONNECTION_SWITCHES } from "./shop-connections";
export type { ShopConnectionsCtx, AgentConnections, AgentConnectionSwitch, ShopAgentKeyRow, ShopAgentHookRow } from "./shop-connections";
