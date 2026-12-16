-- audit 1214 B2 · item 7c (old data from R2 S2-H3, fixed by S2-B 71b4e402d) — READ-ONLY detection · SELECT only
-- What it finds: POS sales where a gift card / stored-value card was applied as a member-wallet DISCOUNT (old createSale /
--   wallet.apply path) instead of as a GIFT_CARD tender. The card part was taken out of the sale before VAT, so output VAT was
--   short by 7/107 of that part and the card spend went to 4030 (Dr 2110 / Cr 4030, no VAT).
--   Signature: PosSale.giftCardTxnId set AND memberBenefits.lines has an entry of kind GIFTCARD.
-- Correcting action (do NOT script — accountant): for each affected month, additional PP30 for the missing output VAT
--   (7/107 × gift-card part, per the rule S2-B documented: CVI §8 [U] — VAT at use, full bill base) and a manual JV moving the
--   amount from 4030 to sales revenue + output VAT. The receipts already issued stay as they are.
-- Parameter: :tenant_id
SELECT
  s."tenantId",
  s."systemId"                  AS pos_system_id,
  s."id"                        AS sale_id,
  s."receiptNo",
  s."paidAt",
  s."grandTotalSatang",
  s."vatSatang",
  s."giftCardTxnId",
  gl.elem->>'ref'               AS card_ref,
  (gl.elem->>'discountSatang')::int AS card_discount_satang,
  round(((gl.elem->>'discountSatang')::numeric) * 7 / 107) AS est_vat_short_satang
FROM "PosSale" s
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s."memberBenefits"->'lines', '[]'::jsonb)) AS gl(elem)
WHERE s."tenantId" = :tenant_id
  AND s."giftCardTxnId" IS NOT NULL
  AND gl.elem->>'kind' = 'GIFTCARD'
ORDER BY s."paidAt", s."id";
