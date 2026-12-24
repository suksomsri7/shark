// tools-write-misc.ts — เครื่องมือ "เสนอ" ของคลังความรู้ · คูปอง · สินค้า/สต็อก (MCP batch B · 16 ธ.ค.)
//   สกิล `knowledge` (kb_update_article) · `coupons` (coupon_set_active) · `inventory` (3 ตัว)
//
// ประตูเว็บที่เลียนแบบ:
//   kb_update_article  = app/kb/actions.ts updateArticleAction / toggleActiveAction (kb.article.update) → kb/service.updateArticle
//   coupon_set_active  = coupon/actions.ts toggleCouponAction (coupon.coupon.toggle) → coupon/service.setCouponActive (ตั้งค่าตรง ไม่สลับ —
//                        ผลเท่าปุ่มสลับเมื่อสถานะไม่เปลี่ยนระหว่างรอ · เปลี่ยน = ข้อเสนอใช้ไม่ได้) · โค้ดเฉพาะคน = ต้อง member.promo.manage ด้วย
//                        (ตัวเดียวกับ coupon_list/coupon_get)
//   inventory_update_item   = inventory/actions.ts updateItemAction (สินค้า) / updateServiceAction (บริการ: ราคา/มัดจำ/เวลา) — inventory.item.update
//   inventory_transfer_stock = transferAction (inventory.movement.transfer) → transfer (idempotencyKey = id ข้อเสนอ)
//   inventory_archive_item  = archiveItemAction (inventory.item.update) → archiveItem (ไม่มีปุ่มคืนบนเว็บ ⇒ ยืนยัน 2 ชั้น)

import { card, cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { prisma, tenantDb } from "@/lib/core/db";
import { contactDataRefusal, findContactData } from "./contact-data";
import { CARD_BODY_MAX, INV_EDIT_FIELDS, maskPersonalCode } from "./proposals-batch-b";
import { canSeePersonalCodes, PERSONAL_HIDDEN } from "./tools-coupon";
import type { AiTool, ToolCtx } from "./tools";
import { json, str } from "./tools-read-kit";
import { PROPOSAL_NOTE, proposeB, writeTool } from "./tools-write-kit";

// ─────────────────────────── คลังความรู้ ───────────────────────────

const kbUpdate = writeTool(
  {
    name: "kb_update_article",
    description: `Propose editing a knowledge base article (แก้บทความคลังความรู้): new title, new full body (at most ${CARD_BODY_MAX.toLocaleString("en-US")} characters, shown in full on the confirmation card), category (empty string = none) and/or switch it on/off (active). Only the fields you pass change. No personal contact data (phone, e-mail, ID numbers). Applied only if nobody edited the article in between. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: {
        articleId: { type: "string" },
        title: { type: "string" },
        body: { type: "string", description: `The complete new body (replaces the old one), max ${CARD_BODY_MAX} characters.` },
        category: { type: "string" },
        active: { type: "boolean" },
      },
      required: ["articleId"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const art = await prisma.kbArticle.findFirst({ where: { tenantId: ctx.tenantId, id: str(a.articleId, 60) }, select: { id: true, title: true, body: true, category: true, active: true, updatedAt: true } });
    if (!art) return json({ error: "ไม่พบบทความนี้ในคลังความรู้ของร้าน" });
    const patch: Record<string, unknown> = {};
    const lines: string[] = [];
    if (typeof a.title === "string") {
      const t = a.title.trim().slice(0, 200);
      if (!t) return json({ error: "ชื่อบทความต้องไม่ว่าง" });
      if (t !== art.title) { patch.title = t; lines.push(`ชื่อ: "${art.title}" → "${t}"`); }
    }
    if (typeof a.body === "string") {
      const b = a.body.trim();
      if (!b) return json({ error: "เนื้อหาบทความต้องไม่ว่าง" });
      // การ์ดยืนยันต้องแสดงเนื้อหาใหม่ทั้งหมดที่จะถูกเขียน ⇒ เพดาน = ที่การ์ดแสดงเต็ม (ไม่ตัด)
      if ([...b].length > CARD_BODY_MAX) return json({ error: `เนื้อหาใหม่ยาวเกิน ${CARD_BODY_MAX.toLocaleString("th-TH")} ตัวอักษร (การ์ดยืนยันต้องแสดงเนื้อหาทั้งหมด) — ย่อให้สั้นลง หรือแยกเป็นหลายบทความ` });
      if (b !== art.body) { patch.body = b; lines.push(`เนื้อหาใหม่ (${[...art.body].length} → ${[...b].length} ตัวอักษร): ${b}`); }
    }
    if (typeof a.category === "string") {
      const c = a.category.trim().slice(0, 80) || null;
      if (c !== art.category) { patch.category = c; lines.push(`หมวด: ${art.category ?? "ไม่มี"} → ${c ?? "ไม่มี"}`); }
    }
    if (typeof a.active === "boolean" && a.active !== art.active) { patch.active = a.active; lines.push(a.active ? "เปิดใช้บทความ" : "ปิดใช้บทความ (ผู้ช่วยจะไม่ค้นเจอ)"); }
    if (lines.length === 0) return json({ error: "ไม่มีอะไรเปลี่ยนจากบทความเดิม" });
    // ด่านเดียวกับ kb_auto_save (tools.ts): คลังความรู้ทุกคนในร้านอ่าน ⇒ ห้ามข้อมูลติดต่อของบุคคลในหัวข้อ/เนื้อหา/หมวดที่จะเขียน
    const contact = findContactData(`${(patch.title as string | undefined) ?? ""}\n${(patch.body as string | undefined) ?? ""}\n${(patch.category as string | null | undefined) ?? ""}`);
    if (contact.length > 0) return json({ error: contactDataRefusal(contact, "ลงคลังความรู้") });
    return proposeB(ctx, "kb_update_article", `แก้บทความ "${cardText(art.title)}"\n${[...lines.filter((l) => !l.startsWith("เนื้อหาใหม่")), ...lines.filter((l) => l.startsWith("เนื้อหาใหม่"))].map(cardBody).join("\n")}`, { articleId: art.id, patch, expectUpdatedAt: art.updatedAt.toISOString() });
  },
);

// ─────────────────────────── คูปอง ───────────────────────────

const couponActive = writeTool(
  {
    name: "coupon_set_active",
    description: `Propose switching a discount coupon on or off (เปิด/ปิดใช้คูปอง), by code or couponId (coupon_list). ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { code: { type: "string" }, couponId: { type: "string" }, active: { type: "boolean" } },
      required: ["active"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    if (typeof a.active !== "boolean") return json({ error: "ต้องระบุ active (true/false)" });
    const code = str(a.code, 60).toUpperCase();
    const id = str(a.couponId, 60);
    if (!code && !id) return json({ error: "ต้องระบุ code หรือ couponId" });
    const systems = await prisma.appSystem.findMany({ where: { tenantId: ctx.tenantId, type: "COUPON" }, select: { id: true }, take: 10 });
    if (systems.length === 0) return json({ error: "ร้านนี้ยังไม่ได้เปิดระบบคูปอง" });
    const rows = await prisma.coupon.findMany({ where: { tenantId: ctx.tenantId, systemId: { in: systems.map((x) => x.id) }, ...(id ? { id } : { code }) }, select: { id: true, systemId: true, code: true, name: true, active: true, perMemberCode: true, usedCount: true }, take: 2 });
    if (rows.length === 0) return json({ error: "ไม่พบคูปองนี้" });
    if (rows.length > 1) return json({ error: "โค้ดนี้มีมากกว่าหนึ่งระบบคูปอง — ระบุ couponId" });
    const c = rows[0]!;
    if (c.perMemberCode && !(await canSeePersonalCodes(ctx))) return json({ error: PERSONAL_HIDDEN });
    if (c.active === a.active) return json({ error: `คูปอง ${maskPersonalCode(c.code, c.perMemberCode)} ${a.active ? "เปิดใช้" : "ปิดใช้"}อยู่แล้ว` });
    // การ์ดอาจถูกเห็นในห้องรวมโดยคนที่ไม่มี member.promo.manage ⇒ โค้ดเฉพาะคนแสดงแค่ 2 ตัวแรก
    const summary = card`${a.active ? "เปิด" : "ปิด"}ใช้คูปอง ${maskPersonalCode(c.code, c.perMemberCode)} "${c.name}"${c.perMemberCode ? " (โค้ดเฉพาะคน)" : ""} · ใช้ไปแล้ว ${c.usedCount} ครั้ง`;
    return proposeB(ctx, "coupon_set_active", summary, { systemId: c.systemId, couponId: c.id, active: a.active });
  },
);

// ─────────────────────────── สินค้า/สต็อก ───────────────────────────

const SYSTEM_ARG = { type: "string", description: "Inventory system id, only when the shop has more than one. Absent = the first one." } as const;

async function itemOf(ctx: ToolCtx, systemId: string, itemId: string) {
  const sys = await prisma.appSystem.findFirst({ where: { tenantId: ctx.tenantId, type: "INVENTORY", ...(systemId ? { id: systemId } : {}) }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!sys || !itemId) return null;
  const item = await tenantDb({ tenantId: ctx.tenantId, systemId: sys.id }).invItem.findFirst({
    where: { id: itemId },
    select: { id: true, name: true, sku: true, barcode: true, category: true, unitLabel: true, reorderPoint: true, kind: true, priceSatang: true, depositSatang: true, durationMin: true, onHand: true, archivedAt: true, updatedAt: true },
  });
  return item ? { sys: sys.id, item } : null;
}
const NO_ITEM = json({ error: "ไม่พบสินค้านี้ในระบบสินค้า/บริการของร้าน" });
const bahtStr = (satang: number) => (satang / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 });

const invUpdate = writeTool(
  {
    name: "inventory_update_item",
    description: `Propose editing a catalogue item (แก้ข้อมูลสินค้า/บริการ): name, SKU, barcode, category, unit, reorder point; for SERVICE items also price, deposit (baht) and minutes. Price changes are called out separately in the proposal. Stock and cost only change through stock movements. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: {
        itemId: { type: "string" },
        name: { type: "string" }, sku: { type: "string" }, barcode: { type: "string" }, category: { type: "string" }, unitLabel: { type: "string" },
        reorderPoint: { type: "integer", minimum: 0 },
        priceBaht: { type: "number", minimum: 0, description: "SERVICE items only." },
        depositBaht: { type: "number", minimum: 0, description: "SERVICE items only." },
        durationMin: { type: "integer", minimum: 1, description: "SERVICE items only." },
        systemId: SYSTEM_ARG,
      },
      required: ["itemId"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const got = await itemOf(ctx, str(a.systemId, 60), str(a.itemId, 60));
    if (!got) return NO_ITEM;
    const { item } = got;
    if (item.archivedAt) return json({ error: `"${item.name}" ถูกเก็บถาวรแล้ว` });
    const service = item.kind === "SERVICE";
    const patch: Record<string, unknown> = {};
    const lines: string[] = [];
    const price: string[] = [];
    const text = (k: "name" | "sku" | "unitLabel", label: string, max: number) => {
      if (typeof a[k] !== "string") return null;
      const v = (a[k] as string).trim().slice(0, max);
      if (!v) return `${label}ต้องไม่ว่าง`;
      if (v !== item[k]) { patch[k] = v; lines.push(`${label}: ${item[k]} → ${v}`); }
      return null;
    };
    for (const [k, label, max] of [["name", "ชื่อ", 200], ["sku", "รหัส SKU", 60], ["unitLabel", "หน่วย", 30]] as const) {
      const bad = text(k, label, max);
      if (bad) return json({ error: bad });
    }
    for (const [k, label] of [["barcode", "บาร์โค้ด"], ["category", "หมวด"]] as const) {
      if (typeof a[k] !== "string") continue;
      const v = (a[k] as string).trim().slice(0, 80) || null;
      if (v !== item[k]) { patch[k] = v; lines.push(`${label}: ${item[k] ?? "ไม่มี"} → ${v ?? "ไม่มี"}`); }
    }
    if (a.reorderPoint !== undefined) {
      const n = Math.round(Number(a.reorderPoint));
      if (!Number.isFinite(n) || n < 0) return json({ error: "จุดสั่งซื้อต้องเป็นจำนวนเต็มตั้งแต่ 0" });
      if (n !== item.reorderPoint) { patch.reorderPoint = n; lines.push(`จุดสั่งซื้อ: ${item.reorderPoint} → ${n}`); }
    }
    const money = [["priceBaht", "priceSatang", "ราคา"], ["depositBaht", "depositSatang", "มัดจำ"]] as const;
    for (const [arg, col, label] of money) {
      if (a[arg] === undefined) continue;
      if (!service) return json({ error: "ราคา/มัดจำของสินค้า (ไม่ใช่บริการ) แก้ที่ระบบขาย/บัญชี — เครื่องมือนี้แก้ได้เฉพาะรายการชนิดบริการ" });
      const n = Math.round(Number(a[arg]) * 100);
      if (!Number.isFinite(n) || n < 0) return json({ error: `${label}ต้องเป็นตัวเลขตั้งแต่ 0` });
      if (n !== item[col]) { patch[col] = n; price.push(`${label}: ${bahtStr(item[col])} → ${bahtStr(n)} บาท`); }
    }
    if (a.durationMin !== undefined) {
      if (!service) return json({ error: "เวลาให้บริการแก้ได้เฉพาะรายการชนิดบริการ" });
      const n = Math.round(Number(a.durationMin));
      if (!Number.isFinite(n) || n < 1) return json({ error: "เวลาให้บริการต้องอย่างน้อย 1 นาที" });
      if (n !== item.durationMin) { patch.durationMin = n; lines.push(`เวลา: ${item.durationMin ?? "-"} → ${n} นาที`); }
    }
    if (lines.length === 0 && price.length === 0) return json({ error: "ไม่มีอะไรเปลี่ยนจากข้อมูลเดิม" });
    if ("sku" in patch && (await tenantDb({ tenantId: ctx.tenantId, systemId: got.sys }).invItem.findFirst({ where: { sku: patch.sku as string, id: { not: item.id } }, select: { id: true } }))) {
      return json({ error: "มีสินค้ารหัส (SKU) นี้อยู่แล้ว" });
    }
    const summary = `แก้${service ? "บริการ" : "สินค้า"} "${cardText(item.name)}" (${cardText(item.sku)})${lines.length ? `\n${lines.map(cardText).join("\n")}` : ""}${price.length ? `\n⚠ เปลี่ยนราคา — ${price.join(" · ")}` : ""}`;
    // expect = ค่าตอนเสนอของฟิลด์ที่แก้ (ตอนกดเทียบรายฟิลด์ — การขาย/รับ/ปรับสต็อกไม่ทำให้ข้อเสนอเก่า)
    const cur = item as unknown as Record<string, unknown>;
    const expect = Object.fromEntries(Object.keys(patch).filter((k) => (INV_EDIT_FIELDS as readonly string[]).includes(k)).map((k) => [k, cur[k] ?? null]));
    return proposeB(ctx, "inventory_update_item", summary, { systemId: got.sys, itemId: item.id, patch, expect, expectUpdatedAt: item.updatedAt.toISOString(), ...(price.length ? { priceChange: true } : {}) });
  },
);

const invTransfer = writeTool(
  {
    name: "inventory_transfer_stock",
    description: `Propose moving stock of a product between two warehouses/locations (โอนสต็อกระหว่างคลัง). from/to = location name or id (inventory_get_item shows stock per warehouse). Total stock does not change. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { itemId: { type: "string" }, from: { type: "string" }, to: { type: "string" }, qty: { type: "integer", minimum: 1 }, systemId: SYSTEM_ARG },
      required: ["itemId", "from", "to", "qty"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const qty = Math.round(Number(a.qty));
    if (!Number.isFinite(qty) || qty < 1) return json({ error: "จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 1" });
    const got = await itemOf(ctx, str(a.systemId, 60), str(a.itemId, 60));
    if (!got) return NO_ITEM;
    const { item } = got;
    if (item.archivedAt) return json({ error: `"${item.name}" ถูกเก็บถาวรแล้ว` });
    if (item.kind === "SERVICE") return json({ error: "บริการไม่มีสต็อกให้โอน" });
    const inv = await import("@/lib/modules/inventory/service");
    const ictx = { tenantId: ctx.tenantId, systemId: got.sys };
    const locs = await inv.listLocations(ictx);
    const pick = (w: string) => {
      const x = w.trim().toLowerCase();
      const hits = locs.filter((l) => l.id === w || l.name.trim().toLowerCase() === x);
      return hits.length === 1 ? hits[0]! : null;
    };
    const from = pick(str(a.from, 80));
    const to = pick(str(a.to, 80));
    if (!from || !to) return json({ error: "ไม่พบคลังต้นทาง/ปลายทาง", คลังที่มี: locs.slice(0, 30).map((l) => l.name) });
    if (from.id === to.id) return json({ error: "คลังต้นทางและปลายทางต้องต่างกัน" });
    const per = await inv.onHandByLocation(ictx, item.id);
    const atFrom = per.find((r) => r.locationId === from.id)?.onHand ?? (per.length === 0 && from.isDefault ? item.onHand : 0);
    const warn = atFrom < qty ? ` · ⚠ ต้นทางมีอยู่ ${atFrom} ${item.unitLabel} (โอนแล้วติดลบ — ระบบทำเครื่องหมายให้ตรวจ)` : "";
    return proposeB(ctx, "inventory_transfer", card`โอน "${item.name}" ${qty} ${item.unitLabel} จาก ${from.name} ไป ${to.name}${warn}`, { systemId: got.sys, itemId: item.id, fromLocationId: from.id, toLocationId: to.id, qty });
  },
);

const invArchive = writeTool(
  {
    name: "inventory_archive_item",
    description: `Propose archiving a catalogue item (เก็บสินค้า/บริการถาวร) so it no longer appears for sale or in stock lists; there is no unarchive button in the app. Needs a second confirmation. ${PROPOSAL_NOTE}`,
    parameters: { type: "object", properties: { itemId: { type: "string" }, systemId: SYSTEM_ARG }, required: ["itemId"], additionalProperties: false },
  },
  async (ctx, a) => {
    const got = await itemOf(ctx, str(a.systemId, 60), str(a.itemId, 60));
    if (!got) return NO_ITEM;
    const { item } = got;
    if (item.archivedAt) return json({ error: `"${item.name}" ถูกเก็บถาวรอยู่แล้ว` });
    const stock = item.kind === "SERVICE" ? "" : ` · คงเหลือ ${item.onHand} ${item.unitLabel}`;
    return proposeB(ctx, "inventory_archive_item", card`เก็บ${item.kind === "SERVICE" ? "บริการ" : "สินค้า"} "${item.name}" (${item.sku}) ถาวร — ไม่แสดงในรายการขาย/สต็อกอีก${stock}`, { systemId: got.sys, itemId: item.id });
  },
);

/** kb 1 · คูปอง 1 · คลัง 3 — ลงทะเบียนใน tools.ts ด้วย `...miscWriteTools()` */
export function miscWriteTools(): AiTool[] {
  return [kbUpdate, couponActive, invUpdate, invTransfer, invArchive];
}
