// app-modules.ts — โมดูลที่เปิดให้แอป Lekha เรียกผ่าน `/api/mobile/v1/<module>/*` (native B1)
//
// 🔴 รายการตายตัว — โมดูลที่ไม่อยู่ในนี้ (รวม `hr` · `pos`) = 404 · เพิ่มได้โดย session ฐานเท่านั้น (ledger/native-plan/CONTRACT.md)
// 🔴 `refuse` = เงื่อนไขที่ "ปุ่มบนเว็บ" มี แต่ op ในทะเบียนตรวจเฉพาะคีย์ API (`actor.kind === "apikey"`) หรือไม่ได้ตรวจ
//    เพราะเดิม kind `user` มีทางมาทางเดียวคือยืนยันข้อเสนอของผู้ช่วย — คนในแอปต้องไม่ได้มากกว่าปุ่มเว็บ
// โหลดแบบ lazy ต่อโมดูล: คำขอของบอร์ดงานไม่ต้องโหลดทะเบียนบัญชี

import { evaluate } from "@/lib/core/rbac";
import type { AppModule, AppRefusalInput } from "./app-gateway";
import { APP_DENY_TH } from "./app-gateway";
import { fail } from "./respond";

const forbidden = (requestId: string, th: string, en: string, hint?: string): Response => fail(403, "forbidden", th, en, requestId, hint ? { hint } : {});

/**
 * คีย์ API / webhook: หน้าเว็บตรวจสิทธิ์แพลตฟอร์มอีกชั้นนอกจากสิทธิ์ของโมดูล
 * (`member/api-actions.ts` gate → `api.key.*` · `webhooks/actions.ts` → `webhook.endpoint.*`) — op ในทะเบียนตรวจแต่สิทธิ์ของโมดูล
 */
function platformKeyRefusal({ op, actor, requestId }: AppRefusalInput): Response | null {
  if (op.kind === "read") return null;
  const root = op.path.split("/")[1];
  const q =
    root === "api-keys"
      ? { module: "api", action: op.method === "DELETE" ? "api.key.revoke" : "api.key.create" }
      : root === "webhooks"
        ? { module: "webhook", action: op.method === "DELETE" ? "webhook.endpoint.delete" : op.path === "/webhooks" ? "webhook.endpoint.create" : "webhook.endpoint.update" }
        : null;
  if (!q || evaluate(actor.membership, q)) return null;
  return forbidden(requestId, APP_DENY_TH, "This also needs the shop-level API key / webhook permission.", `ต้องการสิทธิ์ ${q.action}`);
}

const LOADERS = {
  kanban: async (): Promise<AppModule> => {
    const [{ KANBAN_OPS }, { KANBAN_API_CONFIG }, { userActor }] = await Promise.all([
      import("@/lib/modules/kanban/api/registry"),
      import("@/lib/modules/kanban/api/config"),
      import("@/lib/ai/kanban-ops"),
    ]);
    return {
      ops: KANBAN_OPS,
      cfg: KANBAN_API_CONFIG,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
      refuse: ({ req, op, actor, requestId }) => {
        // `my-tasks?userId=` กันเฉพาะคีย์ API (ops/misc.ts) แล้วอ่านด้วย "บทบาทของฉัน + id ของเขา" = เห็นบอร์ดส่วนตัวของเขา · เว็บมีแต่งานของตัวเอง
        if (op.id !== "my-tasks") return null;
        const other = Object.fromEntries(new URL(req.url).searchParams).userId;
        return other && other !== actor.userId ? forbidden(requestId, "ดูงานของคนอื่นจากหน้านี้ไม่ได้ — ดูได้เฉพาะงานของคุณ", "Only your own tasks are available here.") : null;
      },
    };
  },
  member: async (): Promise<AppModule> => {
    const [{ MEMBER_OPS }, { MEMBER_API_CONFIG }, { userActor }, { memberAuthOf }] = await Promise.all([
      import("@/lib/modules/member/api/registry"),
      import("@/lib/modules/member/api/config"),
      import("@/lib/modules/member/api/tools"),
      import("@/lib/modules/member/api/op"),
    ]);
    return {
      ops: MEMBER_OPS,
      cfg: MEMBER_API_CONFIG,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
      // เลน `customer` (/me/*) และ `public` (/join/*) — ช่อง `auth` ของ op เองเป็นตัวบอก
      exclude: (op) => memberAuthOf(op) !== "key",
      refuse: platformKeyRefusal,
    };
  },
  crm: async (): Promise<AppModule> => {
    const { crmApi, wakeOutbox } = await import("@/lib/modules/crm");
    return {
      ops: crmApi.CRM_OPS,
      cfg: crmApi.CRM_API_CONFIG,
      personActor: (a) => crmApi.crmUserActor(a.tenantId, a.systemId, { tenantId: a.tenantId, userId: a.userId, ...a.membership }),
      // op ของพอร์ทัลลูกค้าอยู่คนละทะเบียน (`PORTAL_OPS` · ไม่อยู่ใน CRM_OPS) — กันไว้อีกชั้นเผื่อมีใครย้ายมา
      exclude: (op) => op.path === "/portal" || op.path.startsWith("/portal/"),
      refuse: async ({ op, actor, requestId }) => {
        // ส่งออกทั้งชุด: `assertAdminKeyForExport` กันเฉพาะคีย์ · สิทธิ์ของ op เป็นแค่ crm.record.read · เว็บไม่มีปุ่มนี้ ⇒ ใช้เกณฑ์ผู้ดูแลเดียวกับคีย์
        if (op.id === "records.export" && !crmApi.CRM_ADMIN_MARKERS.some((k) => actor.can(k)))
          return forbidden(requestId, "การส่งออกข้อมูลทั้งชุดทำได้เฉพาะผู้ดูแลระบบ CRM — ขอสิทธิ์จากเจ้าของร้าน", "Exports need a CRM administrator.");
        return crmApi.crmV1Refusal(actor, op, requestId);
      },
      bodyCap: (op) => (op?.id === "contacts.import.start" ? crmApi.CRM_IMPORT_BODY_MAX_BYTES : crmApi.CRM_BODY_MAX_BYTES),
      afterWrite: wakeOutbox,
    };
  },
  account: async (): Promise<AppModule> => {
    const [{ ACCOUNT_OPS }, { ACCOUNT_API_CONFIG }, { userActor }] = await Promise.all([
      import("@/lib/modules/account/api/registry"),
      import("@/lib/modules/account/api/require"),
      import("@/lib/ai/account-ops"),
    ]);
    return {
      ops: ACCOUNT_OPS,
      cfg: ACCOUNT_API_CONFIG,
      personActor: (a) => userActor(a.tenantId, a.systemId, a.membership, a.userId),
      refuse: platformKeyRefusal,
    };
  },
} satisfies Record<string, () => Promise<AppModule>>;

export const APP_MODULES = Object.keys(LOADERS) as (keyof typeof LOADERS)[];

/** โมดูลที่เปิด — ชื่ออื่นทุกชื่อ (รวมชื่อบน prototype) = null */
export function loadAppModule(name: string): Promise<AppModule> | null {
  return Object.hasOwn(LOADERS, name) ? LOADERS[name as keyof typeof LOADERS]() : null;
}
