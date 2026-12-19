-- audit 1214 B2 · item 7a (old data from R3 S3-H1, fixed by S2-B 082e8e181) — READ-ONLY detection · SELECT only
-- What it finds: money recorded directly on a GROUP HEAD (billing note BILLING_NOTE / combined payment COMBINED_PAYMENT).
--   Group heads have no GL of their own; a payment on the head reduced AR/AP in the GL while the child documents stayed open
--   ⇒ collecting the children later reduces AR/AP a second time; a bad-debt write-off on the head could also double up.
-- Correcting action (do NOT script — owner/accountant decides per row): void that payment row in the app (which reverses its JV),
--   then receive/pay through the group screen (which settles each child). Check the period is open first; if the month was
--   filed, the reversal lands in the current open month.
-- Parameter: :tenant_id  (psql: \set tenant_id '''<tenantId>''' then \i this file) — production must only be read.
SELECT
  p."tenantId",
  p."systemId"              AS book_id,
  d."docType"               AS head_type,
  d."docNo"                 AS head_no,
  d."status"                AS head_status,
  p."id"                    AS payment_id,
  p."paidAt",
  p."channel",
  p."amount"                AS amount_satang,
  p."whtAmountSatang",
  (SELECT count(*) FROM "AccountJournalEntry" e
     WHERE e."systemId" = p."systemId" AND e."refType" = 'AccountDocumentPayment' AND e."refId" = p."id" AND e."status"::text = 'POSTED') AS live_payment_jvs
FROM "AccountDocumentPayment" p
JOIN "AccountDocument" d ON d."id" = p."documentId"
WHERE p."tenantId" = :tenant_id
  AND p."voidedAt" IS NULL
  AND d."docType"::text IN ('BILLING_NOTE', 'COMBINED_PAYMENT')
ORDER BY p."systemId", p."paidAt", p."id";
