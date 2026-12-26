# AI Layer — ชั้น AI ของ SHARK (จากวิสัยทัศน์ "AI Business OS")

> **สถานะ:** Phase 1 กำลังสร้าง (WO-0014/0015) · Phase 2-3 วางแผนแล้ว
> **หลักคิดจากเจ้าของ:** เราไม่ได้ขาย software ไม่ได้ขายฟอร์ม — AI เป็นผู้ช่วยธุรกิจที่ user "สั่ง" ได้
> ทุก Account มี AI ตัวเดียว แต่เปลี่ยน persona ตามงาน

## ภาพรวม

```
ปุ่ม orb (AiDock) ─→ AiChat ─→ actions.ts (assertCan "ai.chat.send")
                                  │
                                  ▼
                            service.ts  ── guard: cost/วัน ต่อ tenant (AiUsage)
                                  │        history: AiConversation/AiMessage
                                  ▼
                            provider.ts ── resolveProvider()
                              ├─ OpenRouterProvider  (SHARK_AI_KEY — key ชื่อ "shark" เท่านั้น)
                              ├─ MockProvider        (SHARK_AI_MOCK=1 — oracle/dev ไม่เผาเงิน)
                              └─ null                (ยังไม่ใส่ key → UI แจ้งสุภาพ ไม่พัง)
```

**กฎเหล็ก**
1. **ห้ามใช้ key ข้ามโปรเจกต์** — env `SHARK_AI_KEY` ต้องเป็น OpenRouter key ที่สร้างชื่อ "shark" เท่านั้น
2. **ไม่มี key = ระบบยังทำงานปกติ** — ปุ่ม orb เปิดได้ แจ้ง "ผู้ช่วย AI กำลังจะเปิดใช้" ห้าม throw
3. **ทุก mutation ที่ AI ทำแทน user ต้องผ่าน server action เดิม + assertCan เดิม** — AI ไม่มีทางลัดเข้า DB
4. **cost guard ต่อ tenant ต่อวัน** (requests + tokens) — เกินแล้วตอบสุภาพ ไม่เงียบหาย
5. **oracle ใช้ MockProvider เสมอ** — ข้อสอบต้อง deterministic และรันได้โดยไม่มี key

## Env

| ตัวแปร | ค่า | หมายเหตุ |
|---|---|---|
| `LEKHA_OWN_AI` | `1` = เปิด AI ของเราเอง · ค่าอื่น/ไม่ตั้ง = **ปิด (ปริยาย)** | มติเจ้าของ 23 ธ.ค. 2026 · อ่านผ่าน `ownAiEnabled()` (`src/lib/core/own-ai.ts`) ที่เดียว · ปิด = `resolveProvider()` คืน null ก่อนทุกกรณี (รวม mock) · MCP/REST ของ AI ภายนอกไม่ขึ้นกับค่านี้ ยกเว้นเครื่องมือที่มีความหมายเฉพาะกับ AI ของเรา (`OWN_AI_ONLY_TOOLS`) ไม่ถูกยื่น · `chat.send` ที่คนอนุมัติส่งเหมือนพนักงานตอบเอง (ไม่มีลายเซ็นเลขา) · ข้อสอบ `scripts/qc-hide-own-ai.mts` |
| `SHARK_AI_KEY` | OpenRouter key ชื่อ "shark" | ไม่มี = ปิดชั้น AI อย่างสุภาพ |
| `SHARK_AI_MODEL` | default `anthropic/claude-haiku-4.5` | เปลี่ยนได้โดยไม่แตะโค้ด |
| `SHARK_AI_MOCK` | `1` = MockProvider | ใช้ใน oracle/dev |
| `SHARK_AI_DAILY_REQ` | default 300 | เพดาน request/tenant/วัน |
| `SHARK_AI_DAILY_TOKENS` | default 400000 | เพดาน tokens in+out/tenant/วัน |
| `AI_PROVIDER` | ว่าง/`openrouter` (ปริยาย) · `anthropic` | S1.20 · เลือกผู้ให้บริการโมเดล |
| `SHARK_ANTHROPIC_KEY` | Anthropic key ชื่อ "shark" (console.anthropic.com) | ใช้เมื่อ `AI_PROVIDER=anthropic` เท่านั้น · ไม่มี = ปิดชั้น AI สุภาพ (ไม่ตกไป OpenRouter) |

**ผู้ให้บริการตรง Anthropic (S1.20 · R-K18b)** — `src/lib/ai/provider.ts`
- `resolveProvider(tier)`: `LEKHA_OWN_AI` ไม่ใช่ `1` ⇒ null → `SHARK_AI_MOCK=1` ⇒ Mock → `AI_PROVIDER=anthropic` ⇒ `AnthropicProvider` (ต้องมี `SHARK_ANTHROPIC_KEY`) → อื่น ๆ ⇒ OpenRouter ทางเดิม
- `FAST_MODEL`/`SMART_MODEL` คงเป็น slug OpenRouter · `toAnthropicModelId` แม็ปเป็น id ตรงตอน resolve (`ANTHROPIC_MODEL_IDS`) · `SHARK_AI_MODEL` รับได้ทั้ง slug และ id ตรง
- Messages API ด้วย fetch ล้วน (ไม่มี SDK): `system` + tools ตัวสุดท้ายมี `cache_control` · tool result ที่ติดกันรวมเป็น user message เดียว · รูป data URL ⇒ base64 · http ⇒ url
- `tokensIn` = input + cache_creation + cache_read (คิดเงินครบ) · refusal ⇒ throw ไทย · ไม่ส่งพารามิเตอร์สุ่ม/thinking/tool_choice
- ข้อสอบ `scripts/qc-sec-s1.20.mts` ใช้ fetch ปลอม — ไม่เรียก API จริง

## เฟส

**Phase 1 — ผู้ช่วยถาม-ตอบ (WO-0014 kernel + WO-0015 UI)**
persona "ผู้ช่วยประจำกิจการ": รู้ชื่อกิจการ + ระบบที่เปิด ตอบคำถามการใช้งาน/แนะนำระบบ
เก็บบทสนทนา (AiConversation/AiMessage, tenant-scoped) + cost guard (AiUsage)

**Phase 2 — M4: สัมภาษณ์ธุรกิจแบบพิมพ์อิสระ (WO-0016)**
LLM สกัด DnaFacts จากบทสนทนา → **compile เดิมยังเป็น deterministic** (LLM แค่ฟัง ไม่ได้ประกอบเอง)
ตรวจ ZDnaFacts ที่ boundary เสมอ — LLM มโนโครงสร้างไม่ได้

**Phase 3 v1 — อ่านข้อมูลจริง (WO-0018)**
tool registry read-only 5 ตัว (list_systems/sales_summary/low_stock/pending_leaves/member_count) + agent loop เพดาน 5 รอบ

**Phase 3.5 — ทำงานแทน user (WO-0020) 🔴 คำสั่งตรงจาก user 2026-07-16**
> "user บางคนไม่ทราบวิธีใช้ จะถามแล้วสั่งให้ทำแทน — AI ต้องแนะนำสิ่งที่ถูกต้อง ให้ user เป็นคนตัดสินว่าเลือกทิศทางไหน แล้ว AI ต้องทำงานแทนได้"

สถาปัตยกรรม **proposal → confirm → execute**:
1. AI เรียก action-tool → ระบบ**ไม่ execute ทันที** แต่สร้าง proposal (การกระทำ + พารามิเตอร์ + คำอธิบายไทย) เก็บฝั่ง server
2. UI แสดง confirm card ในแชท (สรุปว่าจะทำอะไร + ทางเลือก) — **user กดยืนยัน/ยกเลิก/เลือกทางอื่น**
3. ยืนยันแล้ว execute ผ่าน service เดิม + **assertCan ณ ตอน execute** (สิทธิ์ของ user คนที่กด ไม่ใช่ของ AI)
4. ห้ามเชื่อ payload จาก client — execute อ่าน proposal จาก DB ด้วย id เท่านั้น
5. persona: เสนอทางเลือก 2-3 ทางพร้อมเหตุผลเมื่อ user ไม่แน่ใจ — ไม่ตัดสินใจแทน

action-tools ชุดแรก (ปลอดภัย มีประโยชน์จริง): รับสินค้าเข้าสต็อก · อนุมัติ/ไม่อนุมัติใบลา · สร้างแคมเปญ (ฉบับร่าง — ส่งจริงยังกดใน UI)
persona เพิ่มตามโมดูล (บัญชี/สต็อก/การตลาด/HR) ตามวิสัยทัศน์ "AI ตัวเดียวเปลี่ยน persona"

## โครงไฟล์

```
src/lib/ai/            ← core layer (แบบเดียวกับ dna/ — ไม่ใช่ module ธุรกิจ)
  rules.ts             ← pure functions (dayKey BKK, overBudget, trimHistory) — oracle ยิงตรง
  provider.ts          ← AiProvider iface + OpenRouter + Mock + resolveProvider
  persona.ts           ← system prompt ต่อ persona (ไทย)
  service.ts           ← sendMessage/listMessages/getOrCreateConversation + guard + persist
  actions.ts           ← "use server" + assertCan("ai.chat.send")
src/components/app-shell/AiChat.tsx  ← client chat ใน sheet ของ AiDock
prisma/schema/ai.prisma              ← AiConversation/AiMessage/AiUsage
scripts/qc-ai.mts                    ← oracle (MockProvider + neon branch)
```

## ข้อสอบ (oracle qc-ai.mts)

- RULES: dayKey ข้ามเที่ยงคืน BKK ถูก · overBudget ครบ 3 แกน · trimHistory ตัดหัวเก็บท้าย
- SVC (Mock): ส่งข้อความ → ได้คำตอบ + persist 2 แถว · usage นับสะสม · เกิน budget → error สุภาพ
  · ไม่มี provider → ai_disabled ไม่ throw · conversation เดิมต่อได้ · tenant อื่นมองไม่เห็น (kernel guard)

## สกิล `account` (WO E1–E2 · "API บัญชีครอบทุกฟังก์ชัน + สกิล AI" 5 ก.ย. 2026)

โมดูลบัญชีเป็นสกิลแรกที่ **generate tool จากทะเบียน API แทนการเขียนมือ** — ต้นแบบสำหรับสกิลของโมดูลอื่นในอนาคต (ดู Phase 3.5 ด้านบน)

```
src/lib/modules/account/api/registry.ts   ← ทะเบียน 199 op (แหล่งความจริงเดียว: REST + OpenAPI + tool ของสกิลนี้)
        │  op ที่ตั้ง `tool: { name: "account_*" }`
        ▼
src/lib/ai/tools-account.ts   ← accountTools(): generate AiTool[] จาก op ที่มี tool (36 ตัว)
        │
        ├─ อ่าน  (14 tool) → execute เรียก op.handler ทันที (actor "assistant", scope = read-only+report+journal+tax) → คืน JSON คีย์ไทย เงินเป็นบาท
        ├─ เขียน (18 tool) → propose(kind:"account.<op.id>", summary ไทย, payload) — ไม่ execute ทันที
        └─ อันตราย (4 tool) → propose เหมือนกัน + ต้องยืนยัน 2 ชั้น (การ์ดยืนยัน + reason) ก่อน execute
```

- **`api/run.ts`** = pipeline เดียวที่ทั้ง REST (`/api/v1/account/*`) และ AI (proposal execute + ai-lane อ่านตรง) เดินผ่าน: validate ด้วย zod schema เดียวกับ REST → เรียก `op.handler` เดียวกัน → เขียน audit เดียวกัน — ปุ่มบนจอ, คีย์ API, และ AI agent จึงทำสิ่งเดียวกันเป๊ะ ไม่มีทางลัด
- **REST lane vs AI lane**: REST lane ที่ actor เป็น `apikey` (คีย์ที่เจ้าของสร้าง) ทำงานได้ทันทีตาม scope ของคีย์ (ไม่ต้องมีคนกดยืนยันเพิ่ม — เจ้าของอนุมัติไว้ล่วงหน้าตอนสร้างคีย์แล้ว) ส่วน AI lane (`assistant` อ่าน / `user` เขียนหลังยืนยัน) ต้องผ่าน**สถาปัตยกรรม proposal → confirm → execute** เดิมของ Phase 3.5 เสมอ แม้ AI จะ "รู้วิธีเรียก" endpoint เดียวกับ REST ก็ตาม — เขียนทุกอย่างเป็นข้อเสนอ ไม่ใช่คำสั่งตรง
- **Proposal**: `ProposalKind` แบบ `` `account.${string}` `` (มาจากทะเบียนตรง ๆ ห้ามพิมพ์ซ้ำ) · execute ใช้สิทธิ์ของคนที่กดยืนยัน (ไม่ใช่สิทธิ์ AI) · เอกสารที่ AI สร้างสำเร็จตั้ง `source: "AI"` แยกจาก `"API"` (คีย์) และของเดิม (ผู้ใช้กดเอง) · audit เขียน `actorType: USER` เป็นคนกดยืนยัน
- **ผิวหน้าภายนอก** (WO E2): `GET /api/v1/ai/skills/account` = manifest ของสกิลนี้ (รูปแบบ OpenAI tools) · `POST /api/v1/ai/tools/account_*` = เรียก tool ตรง (อ่านทันที, เขียน→`pendingConfirmation`) — ให้ agent/แอปภายนอกที่ไม่ได้อยู่ในแชท SHARK ก็ต่อเข้าได้ผ่านคีย์เดียวกับ REST
- **ข้อมูลจริงเท่านั้น**: read tool ทุกตัวดึงจาก `op.handler` เดียวกับ REST — ห้ามให้โมเดลคำนวณ/ประมาณตัวเลขเอง ตัวเลขทุกตัวต้องมาจากเครื่องมือ (persona บัญชี, WO E2)
- ทะเบียน tool เต็ม (ชื่อ → op → class → scope) อยู่ที่ `docs/api/ACCOUNT-API.md` หัวข้อ "AI tools" · รายละเอียด endpoint ที่ tool แต่ละตัวเรียกอยู่ในเอกสารเดียวกัน
- oracle: `scripts/qc-account-api-ai-skill.mts` (E1, MockProvider) · `scripts/qc-account-api-ai-external.mts` (E2)
