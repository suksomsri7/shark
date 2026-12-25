// app-modules.ts — โมดูลที่เปิดให้แอป Lekha เรียกผ่าน `/api/mobile/v1/<module>/*` (native B1)
//
// 🔴 รายการตายตัว — โมดูลที่ไม่อยู่ในนี้ (รวม `hr` · `pos`) = 404 · เพิ่มได้โดย session ฐานเท่านั้น (ledger/native-plan/CONTRACT.md)
// 🔴 op ไหนเปิดในโมดูล = ตาราง `access` ของโมดูลนั้น (`src/lib/modules/<โมดูล>/api/app-access.ts`)
// โหลดแบบ lazy ต่อโมดูล: คำขอของบอร์ดงานไม่ต้องโหลดทะเบียนบัญชี

import type { AppModule } from "./app-gateway";

const LOADERS = {
  kanban: async (): Promise<AppModule> => {
    const [{ KANBAN_OPS }, { KANBAN_API_CONFIG }, { KANBAN_APP_ACCESS }, { userActor }] = await Promise.all([
      import("@/lib/modules/kanban/api/registry"),
      import("@/lib/modules/kanban/api/config"),
      import("@/lib/modules/kanban/api/app-access"),
      import("@/lib/ai/kanban-ops"),
    ]);
    return {
      ops: KANBAN_OPS,
      cfg: KANBAN_API_CONFIG,
      access: KANBAN_APP_ACCESS,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
    };
  },
  member: async (): Promise<AppModule> => {
    const [{ MEMBER_OPS }, { MEMBER_API_CONFIG }, { MEMBER_APP_ACCESS }, { userActor }] = await Promise.all([
      import("@/lib/modules/member/api/registry"),
      import("@/lib/modules/member/api/config"),
      import("@/lib/modules/member/api/app-access"),
      import("@/lib/modules/member/api/tools"),
    ]);
    return {
      ops: MEMBER_OPS,
      cfg: MEMBER_API_CONFIG,
      access: MEMBER_APP_ACCESS,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
    };
  },
  crm: async (): Promise<AppModule> => {
    const { crmApi, wakeOutbox } = await import("@/lib/modules/crm");
    return {
      ops: crmApi.CRM_OPS,
      cfg: crmApi.CRM_API_CONFIG,
      access: crmApi.CRM_APP_ACCESS,
      personActor: (a) => crmApi.crmUserActor(a.tenantId, a.systemId, { tenantId: a.tenantId, userId: a.userId, ...a.membership }),
      refuse: ({ op, actor, requestId }) => crmApi.crmV1Refusal(actor, op, requestId),
      bodyCap: (op) => (op?.id === "contacts.import.start" ? crmApi.CRM_IMPORT_BODY_MAX_BYTES : crmApi.CRM_BODY_MAX_BYTES),
      afterWrite: wakeOutbox,
    };
  },
  account: async (): Promise<AppModule> => {
    const [{ ACCOUNT_OPS }, { ACCOUNT_API_CONFIG }, { ACCOUNT_APP_ACCESS }, { userActor }] = await Promise.all([
      import("@/lib/modules/account/api/registry"),
      import("@/lib/modules/account/api/require"),
      import("@/lib/modules/account/api/app-access"),
      import("@/lib/ai/account-ops"),
    ]);
    return {
      ops: ACCOUNT_OPS,
      cfg: ACCOUNT_API_CONFIG,
      access: ACCOUNT_APP_ACCESS,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
    };
  },
  // B2f ▸ คำสั่งระดับร้านของ "ให้ AI ทำทันที" (ไม่มีใบระบบ) ◂
  assistant: async (): Promise<AppModule> => {
    const [{ ASSISTANT_OPS }, { ASSISTANT_API_CONFIG, assistantPersonActor }, { ASSISTANT_APP_ACCESS }] = await Promise.all([
      import("@/lib/modules/assistant/api/registry"),
      import("@/lib/modules/assistant/api/config"),
      import("@/lib/modules/assistant/api/app-access"),
    ]);
    return { ops: ASSISTANT_OPS, cfg: ASSISTANT_API_CONFIG, access: ASSISTANT_APP_ACCESS, personActor: assistantPersonActor };
  },
} satisfies Record<string, () => Promise<AppModule>>;

export const APP_MODULES = Object.keys(LOADERS) as (keyof typeof LOADERS)[];

/** โมดูลที่เปิด — ชื่ออื่นทุกชื่อ (รวมชื่อบน prototype) = null */
export function loadAppModule(name: string): Promise<AppModule> | null {
  return Object.hasOwn(LOADERS, name) ? LOADERS[name as keyof typeof LOADERS]() : null;
}
