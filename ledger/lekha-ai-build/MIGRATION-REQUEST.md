# คำขอลง migration · Lekha AI v2 (W01 + W06)

ผู้ขอ: ผู้สร้าง W01/W06 · สาขา `wip/lekha-ai-r1s1` · 30 ธ.ค. 2569
ไฟล์: `ledger/lekha-ai-build/lekha.prisma.draft` → จะเป็น `prisma/schema/lekha.prisma` (ใหม่ · ยังวางไม่ได้ ดูข้อ scope.ts) · `prisma/migrations/20270129090000_lekha_ai_v2/migration.sql` (ใหม่)
**เพิ่มอย่างเดียว:** สร้างตารางใหม่ 3 ตาราง + index ของตารางใหม่ · ไม่มี ALTER/DROP/UPDATE · ไม่มี FK ไปตารางเดิม · ไม่แตะ enum · โค้ดเก่าไม่รู้จักตารางเหล่านี้จึงทำงานเหมือนเดิม
ยังไม่ได้ลงฐานใด · ไม่ได้รัน prisma generate/migrate บน VPS

| ตาราง | ใช้ทำอะไร | เหตุผลของรูป |
|---|---|---|
| `LekhaAiShop` | สถานะต่อร้าน 1 แถว: อนุญาตโดยแพลตฟอร์ม · ร้านเปิด · พัก (ใคร เมื่อไร) | ไม่มีแถว = ปิด · แยกจาก `AppSystem.settings`/`Tenant` เพราะโค้ดร้านเขียนสองที่นั้นได้ · เขียนจาก `scripts/lekha-ai-shop.mts` เท่านั้น |
| `LekhaAiConsent` | ประวัติความยินยอม (ใช้ข้อมูลฝึก) | เพิ่มแถวทุกครั้ง แถวล่าสุด = ค่าปัจจุบัน · ไม่มีแถว = ไม่ยินยอม |
| `LekhaAiTask` | 1 คำสั่ง = 1 แถว (ประวัติ ผล ต้นทุน) | ช่องข้อความว่างได้ (ครบ 180 วัน/ถูกขอลบ) แถวสรุปคงอยู่ |

| index | ใช้กับ |
|---|---|
| `LekhaAiConsent(tenantId, kind, createdAt)` | อ่านค่าล่าสุด |
| `LekhaAiTask(tenantId, userId, clientMessageId)` ไม่ซ้ำ | กันส่งซ้ำ (NULL ซ้ำได้) |
| `LekhaAiTask(tenantId, userId, createdAt)` | ประวัติของตัวเอง |
| `LekhaAiTask(tenantId, createdAt)` | งานของร้าน (เจ้าของ) |
| `LekhaAiTask(wipedAt, createdAt)` | งานล้างข้อความตามอายุ |

## ต้องแก้ไฟล์เขตฐานคู่กัน 1 จุด — ขออนุญาต
`src/lib/core/scope.ts` (ต่อจากแถว `AiFeedback: tenant,` ใน `MODULE_SCOPES`):
```ts
  // Lekha AI v2 (prisma/schema/lekha.prisma)
  LekhaAiShop: tenant,
  LekhaAiConsent: tenant,
  LekhaAiTask: tenant,
```
- `assertRegistryComplete` โยนตอนเปิดโปรแกรมทั้งสองทาง: schema มีแต่ทะเบียนไม่มี **และ** ทะเบียนมีแต่ client ยังไม่มี
- ⇒ 3 บรรทัดนี้ต้องเข้าพร้อมกับ `prisma generate` ของทรีนั้น: ใส่แล้วรันบน VPS (client ร่วมรุ่นเก่า) = ทุกชุดของสาขานี้ล้ม · ทาง studio ใช้ได้เพราะ generate ต่อทรี
- ด่านก่อน commit ของ repo (fitness F1.1) ก็ปฏิเสธ schema ที่ไม่มี 3 บรรทัดนี้ ⇒ commit migration ตอนนี้มีเฉพาะไฟล์ SQL · ไฟล์ schema เข้าพร้อม `scope.ts`
- ผู้สร้างจะใส่เป็น commit แยกหลังได้รับอนุญาต (ยังไม่ได้แก้)

## ลำดับที่ขอ
1. ฐานตรวจ SQL → ลงบนฐาน QC ร่วม (`wo-native-qc`) 2. อนุญาตบรรทัดใน `scope.ts` 3. แจ้งกลับ → รันข้อสอบ W01/W06 ทาง studio
บน production: migration ลงก่อนโค้ดได้ · ถ้าโค้ดขึ้นก่อน ตัวถามสถานะอ่านตารางไม่ได้ = ปิดทุกร้าน (ไม่ล้ม)

## SQL เต็ม
```sql
-- Lekha AI v2 (W01 per-shop state, W06 task history + consent).
-- Additive only: three new tables with their own indexes; no existing table, column, type or row is touched. No foreign keys to existing tables.
CREATE TABLE "LekhaAiShop" (
    "tenantId" TEXT NOT NULL,
    "allowedAt" TIMESTAMP(3),
    "allowedBy" TEXT,
    "openedAt" TIMESTAMP(3),
    "openedBy" TEXT,
    "termsVersion" TEXT,
    "pausedAt" TIMESTAMP(3),
    "pausedBy" TEXT,
    "pauseReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiShop_pkey" PRIMARY KEY ("tenantId")
);

CREATE TABLE "LekhaAiConsent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT false,
    "termsVersion" TEXT NOT NULL,
    "byUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LekhaAiTask" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientMessageId" TEXT,
    "roomId" TEXT,
    "messageId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'TYPE',
    "jobId" TEXT,
    "screen" JSONB,
    "focus" JSONB NOT NULL DEFAULT '[]',
    "appVersion" TEXT,
    "platform" TEXT,
    "fileCount" INTEGER NOT NULL DEFAULT 0,
    "commandText" TEXT,
    "answerText" TEXT,
    "askOptions" JSONB,
    "wipedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "step" TEXT,
    "tools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "systems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resultKind" TEXT,
    "reason" TEXT,
    "money" BOOLEAN NOT NULL DEFAULT false,
    "proposalIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "caseId" TEXT,
    "decision" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),
    "tier" TEXT,
    "model" TEXT,
    "escalateReason" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "cacheRead" INTEGER NOT NULL DEFAULT 0,
    "cacheWrite" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "trainingConsent" BOOLEAN NOT NULL DEFAULT false,
    "consentVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LekhaAiTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LekhaAiConsent_tenantId_kind_createdAt_idx" ON "LekhaAiConsent"("tenantId", "kind", "createdAt");
CREATE UNIQUE INDEX "LekhaAiTask_tenantId_userId_clientMessageId_key" ON "LekhaAiTask"("tenantId", "userId", "clientMessageId");
CREATE INDEX "LekhaAiTask_tenantId_userId_createdAt_idx" ON "LekhaAiTask"("tenantId", "userId", "createdAt");
CREATE INDEX "LekhaAiTask_tenantId_createdAt_idx" ON "LekhaAiTask"("tenantId", "createdAt");
CREATE INDEX "LekhaAiTask_wipedAt_createdAt_idx" ON "LekhaAiTask"("wipedAt", "createdAt");
```
