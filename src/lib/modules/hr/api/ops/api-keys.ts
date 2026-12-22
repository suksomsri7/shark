// ops/api-keys.ts — รายการคีย์ API ของระบบงานบุคคล + เพิกถอน (ใบ HRAPI-4 · K1 K3) — กติกาทั้งหมดอยู่ที่ api/keys.ts (เจ้าของร้านในฐาน + สิทธิ์แพลตฟอร์ม + คีย์ผูกระบบนี้)
//   🔴 ออกคีย์ (K2) ไม่มีวันเป็น op (R3) · คำตอบไม่มีตัวคีย์/ต้นคีย์/แฮช
//   คีย์เสนอเพิกถอน "ตัวเอง" ไม่ได้: ข้อเสนอของคีย์ใช้ได้เฉพาะตอนคีย์ผู้เสนอยังใช้ได้ ⇒ เพิกถอนแล้วข้อเสนออื่นของมันตายหมด — ให้คนสั่งเอง
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { API_SCOPE_BUNDLES } from "@/lib/api-keys/scopes";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrNotFound, hrResultRefusal, hrStateConflict } from "../http-errors";
import { listHrApiKeys, revokeHrApiKey, type HrKeyAuth, type HrKeyRow } from "../keys";
import { defineHrOp, line, ownerOnly, typed, type HrApiOp, type HrCardLine } from "../op";
import { serializeApiKey, serializeKeyRevoked } from "../serialize-employees";

const TEST = "qc-hr-api-4";
/** เพดานของ listHrApiKeys */
const KEY_CAP = 200;
const info = (th: string): HrCardLine => ({ f: [], th });

/** เจ้าของร้านจริงที่อยู่เบื้องหลังคำขอ (คนกด / ผู้ออกคีย์) ในรูปที่ keys.ts รับ */
async function authOf(actor: ApiActor): Promise<HrKeyAuth> {
  const v = await hrOpViewer(actor);
  return { user: { id: v.userId }, active: { tenantId: actor.tenantId, role: v.role, unitAccess: v.unitAccess, permissions: v.permissions } };
}
async function keysOf(actor: ApiActor): Promise<HrKeyRow[]> {
  const r = await listHrApiKeys(await authOf(actor), { systemId: actor.systemId });
  if (!r.ok) throw hrResultRefusal(r);
  return r.keys;
}
const keyOf = async (actor: ApiActor, id: string | undefined): Promise<HrKeyRow | null> => (await keysOf(actor)).find((k) => k.id === id) ?? null;

const list = defineHrOp({
  id: "apiKeys.list",
  method: "GET",
  path: "/api-keys",
  kind: "read",
  action: "hr.settings.read",
  summary: "API keys of this HR system, newest first: name, permission bundle (custom = not one of the bundles), whether it can reach pay data, dates, last use and status (ACTIVE, EXPIRED, REVOKED). The key itself or any part of it is never returned. Keys are created on screen by the shop owner only. truncated: true at 200 keys.",
  label: "คีย์ API ของระบบงานบุคคล",
  tool: { name: "hr_api_keys_list", skill: "hr_settings" },
  hr: { personKeys: ["api.key.create"], personGate: ownerOnly }, // การ์ดหน้าตั้งค่าแสดงให้เจ้าของร้านเท่านั้น
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const rows = await keysOf(actor);
    const now = Date.now();
    return { keys: rows.map((k) => serializeApiKey(k, now)), truncated: rows.length >= KEY_CAP };
  },
});

const thDay = (iso: string | null): string => (iso ? formatThaiDateFull(new Date(Date.parse(iso) + 7 * 3_600_000).toISOString()) : "");
const bundleText = (id: string): string => API_SCOPE_BUNDLES.find((b) => b.id === id)?.label ?? "กำหนดเอง";
const REVOKED_TH = "คีย์นี้ถูกเพิกถอนไปแล้ว";
const revoke = defineHrOp({
  id: "apiKeys.revoke",
  method: "DELETE",
  path: "/api-keys/{keyId}",
  kind: "danger",
  action: "hr.settings.write",
  summary: "Revoke an API key of this HR system. It stops working at once and cannot be turned on again. A key cannot propose its own revocation.",
  label: "เพิกถอนคีย์ API",
  tool: { name: "hr_api_keys_revoke", skill: "hr_settings", risk: "DESTRUCTIVE", hint: "Take keyId from hr_api_keys_list and confirm the key's name with the user." },
  hr: {
    channel: "tool",
    tier: 3,
    private: { none: "เหตุผลของการปิดคีย์ ไม่ใช่เรื่องของพนักงาน" },
    personKeys: ["api.key.revoke"],
    personGate: ownerOnly,
    params: { keyId: { type: "string", description: "Key id (from hr_api_keys_list)." } },
    target: async ({ actor, params }) => {
      const k = await keyOf(actor, params.keyId);
      if (!k) return { ok: false };
      if (actor.kind === "apikey" && actor.keyId === k.id) throw hrForbidden("คีย์เสนอเพิกถอนตัวเองไม่ได้ — ให้เจ้าของร้านเพิกถอนที่หน้าตั้งค่า หรือสั่งผ่านผู้ช่วยในแอป", "A key cannot propose its own revocation. Ask the shop owner to revoke it.");
      return { ok: true, label: typed(k.name) ?? "คีย์ที่ไม่มีชื่อ" };
    },
    basis: async ({ actor, params }) => {
      const k = await keyOf(actor, params.keyId);
      if (k?.revokedAt) throw hrStateConflict(REVOKED_TH);
      return k ? JSON.stringify([k.id, k.name, k.bundle, k.expiresAt]) : "hidden";
    },
    card: async (i, { actor, params }) => {
      const k = await keyOf(actor, params.keyId);
      if (!k) throw hrNotFound();
      return [
        info(`ชุดสิทธิ์: ${bundleText(k.bundle)}${k.pay ? " (ใช้กับข้อมูลเงินเดือนได้)" : ""}`),
        info(`สร้างเมื่อ ${thDay(k.createdAt)} · ใช้ล่าสุด ${thDay(k.lastUsedAt) || "ยังไม่เคยใช้"} · หมดอายุ ${thDay(k.expiresAt) || "ไม่หมดอายุ"}`),
        info("แอปหรือผู้ช่วยที่ต่อด้วยคีย์นี้หยุดทำงานทันที · รายการที่คีย์นี้เสนอค้างไว้จะกดยืนยันไม่ได้ · เปิดคีย์เดิมกลับไม่ได้ ต้องสร้างใหม่"),
        info(`ต้นคีย์ที่หน้าตั้งค่าลงท้ายด้วย ${k.prefix.split("_").pop() ?? ""}`), // เฉพาะคนกดยืนยัน — คีย์ที่เสนอได้แค่หัวการ์ด (tools.ts `say`) (N2)
        line("reason", "เหตุผล", typed(i.reason)),
      ];
    },
    doneTh: "เพิกถอนคีย์แล้ว — คีย์นี้ใช้งานไม่ได้อีก",
  },
  test: TEST,
  input: z.object({ reason: z.string().trim().min(5).max(300).describe("Why (at least 5 characters). Shown on the confirmation card and stored in the audit log.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "ApiKey", targetId: params.keyId ?? "" }),
  async handler({ actor, params }) {
    const id = params.keyId ?? "";
    const r = await revokeHrApiKey(await authOf(actor), { systemId: actor.systemId, keyId: id });
    if (!r.ok) throw hrResultRefusal(r);
    return serializeKeyRevoked(id);
  },
});

export const API_KEYS_OPS: HrApiOp[] = [list, revoke];
