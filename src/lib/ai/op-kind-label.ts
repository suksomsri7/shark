// op-kind-label.ts — ชื่องานไทยของ kind ทุกชนิด (H2-R1 ข้อ 1–2): ตารางคงที่ (kind-labels) + `label` ของ op ในทะเบียนโมดูล (`<โมดูล>.<op id>`)
//   ชื่อมาจากเซิร์ฟเวอร์เท่านั้น ไม่ใช่ข้อความที่ AI เขียน · ไม่รู้จัก = null
import { ownAiEnabled } from "@/lib/core/own-ai";
import { ACCOUNT_OPS } from "@/lib/modules/account/api/registry";
import { crmApi } from "@/lib/modules/crm";
import { hrOpKindLabel } from "@/lib/modules/hr/api/tools";
import { KANBAN_OPS } from "@/lib/modules/kanban/api/registry";
import { MEMBER_OPS } from "@/lib/modules/member/api/registry";
import { POS_OPS } from "@/lib/modules/pos/api/registry";
import { kindLabelTh } from "./kind-labels";
import { neutralAiWords } from "./neutral-words";

const TABLES: Record<string, () => readonly { id: string; label?: string }[]> = {
  account: () => ACCOUNT_OPS,
  kanban: () => KANBAN_OPS,
  member: () => MEMBER_OPS,
  crm: () => crmApi.CRM_OPS,
  pos: () => POS_OPS,
};

export function opKindLabelTh(kind: string | null | undefined): string | null {
  if (!kind) return null;
  const fixed = kindLabelTh(kind) ?? hrOpKindLabel(kind);
  if (fixed) return fixed;
  const dot = kind.indexOf(".");
  const label = dot > 0 ? (TABLES[kind.slice(0, dot)]?.().find((o) => o.id === kind.slice(dot + 1))?.label ?? null) : null;
  return label && !ownAiEnabled() ? neutralAiWords(label) : label;
}
