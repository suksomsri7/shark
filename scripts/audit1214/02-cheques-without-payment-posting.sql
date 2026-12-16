-- audit 1214 B2 · item 7b (old data from R3 S3-H2, fixed by S2-B 082e8e181) — READ-ONLY detection · SELECT only
-- What it finds: document-linked cheques recorded through the old cheque path (cheques.create with a documentId) that set the
--   document's status and posted only "Dr cheques in transit / Cr AR" (the cheque REGISTER entry) instead of the normal
--   payment path. Signature: a live payment row with channel CHEQUE that has NO journal entry of its own
--   (refType AccountDocumentPayment). Consequences seen by the auditors: deposit receipts without 2110 and without the deposit
--   tax invoice/output VAT; service invoices (VAT on receipt) whose output VAT stayed in VAT_OUTPUT_UNDUE; AR going negative.
-- Correcting action (do NOT script): per row, void the cheque/payment in the app and record the receipt again through the
--   normal payment screen with the cheque (recordPaymentWithChequeInOneTx), so the deposit/tax-invoice/VAT logic runs; if the
--   VAT month was already filed, the corrected output VAT needs an additional PP30 for that month (accountant).
-- Parameter: :tenant_id
SELECT
  p."tenantId",
  p."systemId"          AS book_id,
  d."docType",
  d."docNo",
  d."status"            AS doc_status,
  d."vatMode",
  p."id"                AS payment_id,
  p."paidAt",
  p."amount"            AS amount_satang,
  c."id"                AS cheque_id,
  c."chequeNo",
  c."status"            AS cheque_status,
  (SELECT count(*) FROM "AccountJournalEntry" e
     WHERE e."systemId" = p."systemId" AND e."refType" = 'AccountCheque' AND e."refId" = c."id") AS cheque_jvs
FROM "AccountDocumentPayment" p
JOIN "AccountDocument" d ON d."id" = p."documentId"
LEFT JOIN "AccountCheque" c ON c."id" = p."chequeId"
WHERE p."tenantId" = :tenant_id
  AND p."voidedAt" IS NULL
  AND p."channel"::text = 'CHEQUE'
  AND NOT EXISTS (
    SELECT 1 FROM "AccountJournalEntry" e
    WHERE e."systemId" = p."systemId" AND e."refType" = 'AccountDocumentPayment' AND e."refId" = p."id"
  )
ORDER BY p."systemId", p."paidAt", p."id";
