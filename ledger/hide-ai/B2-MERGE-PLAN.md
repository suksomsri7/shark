# แผนรวมสาขาซ่อน AI กับชุดที่สาม (B2)

อ่านโค้ดและลองรวมด้วย `git merge-tree` เท่านั้น · **ไม่ได้รันข้อสอบ ไม่ได้ตรวจชนิด ไม่ได้รวมจริง** · โค้ดในแผนนี้ยังไม่เคยคอมไพล์

| สิ่งที่ใช้วิเคราะห์ | commit |
|---|---|
| ซ่อน AI `wip/hide-own-ai` | `c4134d683` |
| B2 `wip/native-b2` (ถึงรอบ R9) | `ee7a73ae5` |
| จุดร่วม | `9b3022c90` |
| `origin/main` ตอนเขียน | `32e42d20c` (มีตัวแก้ด่วนปิดการ์ดงานบุคคลแล้ว · **ทั้งสองสาขายังไม่มี**) |
| `session/native-base` | `c8ddb1bff` (มีตัวแก้ด่วนแล้ว แต่มี B2 แค่ถึง R5) |

ตรวจซ้ำเมื่อ B2 ขยับ (ไม่แตะ working tree):
```bash
H=wip/hide-own-ai; B=wip/native-b2          # หลัง B2 ขึ้นแล้วใช้ B=origin/main
T=$(git merge-tree --write-tree $H $B | head -1)
git merge-tree --write-tree --name-only $H $B | grep CONFLICT
git show $T:src/lib/ai/account-ops.ts | grep -n '^<<<<<<<\|^=======\|^>>>>>>>'
```
จำนวนก้อนเท่าข้อ 1 = แผนใช้ได้ตามเดิม · ต่างไป = เทียบเฉพาะไฟล์นั้นด้วย `git diff ee7a73ae5 <B2 ใหม่> -- <ไฟล์>`

---

## 1. ไฟล์ที่ชน

7 ไฟล์ 14 ก้อน — รายชื่อตรงกับของฐาน · `HEAD × session/native-base` ก็ชน 7 ไฟล์เดียวกัน

| ไฟล์ | ก้อน | เรื่อง |
|---|---|---|
| `src/lib/ai/account-ops.ts` | 5 | import · หัว `summarize` · เนื้อ `summarize` · จุดสร้างข้อเสนอ · ตัวลงมือ |
| `src/lib/modules/member/api/tools.ts` | 3 | `summarize` + `seesTargets` · จุดสร้างข้อเสนอ · ตัวลงมือ |
| `src/lib/mcp/server.ts` | 2 | เรียกเครื่องมือ/อ่านผล · ลำดับการตอบ |
| `src/lib/ai/tools-account.ts` | 1 | เรียกชุดข้อเสนอเดิมซ้ำ |
| `src/lib/ai/proposals.ts` | 1 | สร้างแถวข้อเสนอ |
| `src/lib/ai/kanban-ops.ts` | 1 | ตัวลงมือ |
| `src/lib/modules/crm/api/tools.ts` | 1 | ตัวลงมือ |

### จุดที่ไม่มีเครื่องหมายชน แต่ต้องแก้ด้วยมือ

แก้แค่ในเครื่องหมายชนแล้วจบ = ยังรั่วหรือคอมไพล์ไม่ผ่าน

| # | ที่ | ปัญหา | ตรวจชนิดจับได้ไหม |
|---|---|---|---|
| X1 | `account-ops.ts` บรรทัดใต้ก้อนที่ 3 (`const ownContact = await contactNameOf(…)` และ `body.mergeId`) | โค้ดซ่อน AI ที่ค้นชื่อผู้ติดต่อ**โดยไม่กรองสิทธิ์** รวมเข้ามาเงียบ ๆ | **ไม่ได้** |
| X2 | `account-ops.ts` `idNamesWithin(…, fields)` | ช่องรายละเอียดบนการ์ดค้นชื่อผู้ติดต่อ/เลขเอกสารของทุกช่อง ไม่กรองสิทธิ์ (B2 ไม่มีบรรทัดรายละเอียด จึงไม่เคยต้องกรอง) | **ไม่ได้** |
| X3 | `account-ops.ts` `summarizeAccountOp` ← `secretary/teach.ts` `editProposal` | แก้ก่อนอนุมัติสร้างคำสรุปใหม่ ต้องส่งผู้ดูการ์ดเข้าไปด้วย | ได้เฉพาะเมื่อพารามิเตอร์ `can` บังคับส่ง |
| X4 | `kanban-ops.ts` `summarizeKanbanPayload` ← `teach.ts` | เรียก `summarize` 3 ตัว แต่ B2 ต้องการตัวที่ 4 (`viewer`) · **ใส่ `null` ให้ผ่านชนิด = เห็นทุกบอร์ด** | ได้ แต่ทางแก้ที่ง่ายที่สุดคือทางที่ผิด |
| X5 | `account-ops.ts` ประกาศ `summarize` | ก้อนที่ 2 มีฟังก์ชันชื่อเดียวกันสองลายเซ็น เนื้อที่เหลืออยู่นอกก้อน ต้องได้ฟังก์ชันเดียว | ได้ |

---

## 2. ผลที่ถูกต้องรายก้อน

### 2.1 `src/lib/ai/account-ops.ts`

**ซ่อน AI:** การ์ดบอกทุกช่องที่จะบันทึก · ยอดบนหัว = ยอดที่รั้ววงเงินนับ (`postingAmountOf`) · คืนสองหัว `text` (การ์ด + บันทึกภายใน) / `publicHead` (AI ภายนอก) · ปิดยอดเงินเดือนในข้อความเกินวงเงิน · `opId` ต้องตรง `kind`
**B2:** `can` = สิทธิ์ของผู้ถาม · ดูเอกสาร/ผู้ติดต่อไม่ได้ = ไม่มีชื่อ เลข ยอด · `unseenTarget` ปฏิเสธ**ก่อน**คิดวงเงิน · `needsProposal` แทน `op.kind`

**ก้อน 1 — import: เอาทั้งสองฝั่ง** (`withoutPayroll` บรรทัดเดียว)
```ts
import { proposalWithoutPayroll, withoutPayroll } from "@/lib/modules/account/payroll-tool-mask";
import { needsProposal } from "@/lib/api/risk";
import { withoutLinks } from "@/lib/core/mask-url";
import { isDocScopedOp } from "@/lib/modules/account/api/side-guard";
import { EXPENSE_VIEW, isExpenseSideDoc } from "@/lib/modules/account/doc-side";
```

**ก้อน 2 — เก็บ `seesAs` + `unseenTarget` ของ B2 แล้วใช้ลายเซ็นรวม** (คอมเมนต์อธิบายหัวของซ่อน AI คงไว้)
```ts
async function summarize(prepared: Prepared, tenantId: string, systemId: string, can: (action: string) => boolean): Promise<{ text: string; publicHead: string }> {
```
`can` ต้อง**บังคับส่ง** ห้ามใส่ค่าเริ่มต้น

**ก้อน 3 + X1 + X2 — ใช้เนื้อของซ่อน AI แล้วใส่ตัวกรองของ B2 ทุกจุดที่ค้นชื่อ** ทิ้งเนื้อเดิมของ B2 ทั้งก้อน (เป็นคำสรุปรุ่นเก่า)
```ts
const names = await visibleNames(tenantId, systemId, can, fields);   // แทน idNamesWithin (X2)
…
const doc = await documentLabelOf(tenantId, systemId, docId, can);
if (doc) { pushLooked(cardText(doc.text)); for (const [k, v] of Object.entries(fields)) if (v === docId) shown.add(k); }
// … รายการชำระ · งวด · ยอด · สูตรแยกยอด = ของซ่อน AI ทุกบรรทัด …
const contactId = body.contactId ?? body.keepId ?? args.contactId ?? params.id;
const seeContacts = can("account.contact.view");                     // X1
const ownContact = seeContacts ? await contactNameOf(tenantId, systemId, contactId) : null;
const contactName = ownContact ?? doc?.contact ?? null;
…
if (typeof body.mergeId === "string" && seeContacts) { …ของซ่อน AI… }
```
ตัวกรองใหม่ (รูปเดียวกับ CRM/สมาชิก: มองไม่เห็น = เหมือนไม่พบ)
```ts
async function visibleNames(tenantId: string, systemId: string, can: (action: string) => boolean, fields: unknown) {
  const names = await idNamesWithin(tenantId, ["account", "org"], { account: systemId }, fields);
  const of = (kind: string) => [...names.guards].filter(([, g]) => g.kind === kind);
  if (!can("account.contact.view")) names.hide(of("ACC_CONTACT").map(([id]) => id));
  const docs = of("ACC_DOC");
  if (docs.length > 0 && !(can("account.doc.view") && can(EXPENSE_VIEW))) {
    const rows = await tenantDb({ tenantId, systemId }).accountDocument.findMany({ where: { id: { in: docs.map(([, g]) => g.id) } }, select: { id: true, docType: true, direction: true } });
    const seen = new Set(rows.filter((r) => can(isExpenseSideDoc(r.docType, r.direction) ? EXPENSE_VIEW : "account.doc.view")).map((r) => r.id));
    names.hide(docs.filter(([, g]) => !seen.has(g.id)).map(([id]) => id));
  }
  return names;
}
```
ต้องแก้ `src/lib/api/payload-detail.ts` (ไฟล์ของซ่อน AI ไม่ชน) คู่กัน: เพิ่ม `"ACC_CONTACT" | "ACC_DOC"` ใน `GuardKind` และคืน `guard` จาก 4 แถวใน `TABLES` กลุ่ม `account` — ผู้ติดต่อ (`ACC_CONTACT`, ตัวเอง) · เอกสาร (`ACC_DOC`, ตัวเอง) · รายการชำระและคำขอชำระ (`ACC_DOC`, `document.id` ซึ่ง `docSel` อ่านมาแล้ว)

**ก้อน 4 — ลำดับ: รั้ว (มี `unseenTarget` ข้างใน) → ข้อความเกินวงเงินที่ปิดเงินเดือน → สรุป**
```ts
const can = seesAs(opts.viewer);
const fenced = await fenceProposal(prepared, tenantId, system.id, opts);
if ("error" in fenced) {
  if (fenced.amountText && opts.hidePayInProposals) {
    const amount = fenced.amountText;
    const { text } = await summarize(prepared, tenantId, system.id, can);
    const seen = await proposalWithoutPayroll({ tenantId, systemId: system.id }, [prepared.input, prepared.params, text.split("\n")], { amount });
    return { mode: "error", error: fenced.error.replace(amount, () => seen.amount) };
  }
  return { mode: "error", error: fenced.error };
}
const { text: summary, publicHead } = await summarize(prepared, tenantId, system.id, can);
```
`fenceProposal` รวมอัตโนมัติถูกแล้ว: `unseenTarget` อยู่ก่อน `accountFenceFacts` — **ห้ามสลับ**
ตัวกรอง `visibleNames` กรองเฉพาะเอกสาร/ผู้ติดต่อ จึงไม่ลบเบาะแสของใบเงินเดือน (ใบสำคัญ แถว statement และรหัสดิบใน `refs`)

**ก้อน 5**
```ts
if (!op || !needsProposal("account", op)) throw new Error("ไม่รู้จักคำสั่งบัญชีของข้อเสนอนี้");
if (accountKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH);
```

**X3 — `summarizeAccountOp` และ `teach.ts`**
```ts
export async function summarizeAccountOp(opId, input, params, tenantId, systemId, viewers: readonly MembershipCtx[] = []) {
  …summarize({ op, input, params, args: {} } as Prepared, tenantId, systemId, (a) => viewers.every((v) => membershipCanAccount(v, a)))…
```
ค่าเริ่มต้น `[]` มีไว้ให้ข้อสอบ 6 จุดใน `qc-hide-own-ai-web.mts` เท่านั้น · **`teach.ts` ต้องส่ง `await cardViewers(ctx, actor, row.conversationId)`** (เหมือน CRM/สมาชิก) · ถ้าผู้คุมอยากให้ตรวจชนิดจับการลืมได้ ให้บังคับส่งแล้วแก้ข้อสอบแทน

**ถ้าเลือกข้างเดียว**
- ซ่อน AI ทั้งไฟล์: พนักงานขายที่ไม่มีสิทธิ์ฝั่งรายจ่าย ยิง `account_void_document` ด้วยรหัสบิล ได้เลขบิล ผู้ขาย และยอด · ตั้งวงเงินต่ำแล้วยิง ได้ยอดจากข้อความเกินวงเงิน
- B2 ทั้งไฟล์: AI ภายนอกได้เลขเอกสาร/ชื่อผู้ติดต่อกลับไป · ยอดใบเงินเดือนหลุดให้คีย์ที่ไม่มี `hr.payroll.read` · งานลงบัญชีที่ยอดอยู่ในฐาน (เช็ค QR statement) การ์ดบอกยอดผิดหรือไม่บอก · ใบที่ `opId` ไม่ตรง `kind` ลงมือด้วยสิทธิ์ของอีกคำสั่ง

### 2.2 `src/lib/modules/member/api/tools.ts`

**ซ่อน AI:** ชื่อทุกตารางผ่าน `visibleNames` (สาขาของคนถาม · กลุ่มส่วนตัว) · ค่าใหม่ทุกช่อง · สองหัว
**B2:** `seesTargets` — อ้างสมาชิกที่มองไม่เห็น = ปฏิเสธ ไม่สร้างใบ · รหัสคูปอง/แคมเปญไม่ใช่สมาชิก (F2)

**ก้อน 1 — เก็บทั้งคู่ เรียงดังนี้**
1. `memberInPath` · `memberTargets` (ต้อง export ให้ `qc-b2-r2`) · `seesTargets` ของ B2 ทั้งหมด
2. `HEAD_KEYS` · `FULL_CARD_OPS` · `summarize` ของซ่อน AI ทั้งหมด

ทิ้ง `summarize` ของ B2 (เรียก `nameOfMember` ซึ่งซ่อน AI ลบแล้ว) · ข้อ F2 ยังปิดอยู่ เพราะซ่อน AI ดูชื่อช่องของรหัส (`own.customerId`) ไม่ใช่ `params.id` ลอย ๆ

**ก้อน 2 — ปฏิเสธก่อน แล้วค่อยสรุป**
```ts
if (!(await seesTargets(target, prepared, tenantId, system.id))) return { mode: "error", error: "ไม่พบสมาชิกนี้" };
const viewer = await viewerOf(target, tenantId);
const { text: summary, publicHead } = await summarize(prepared, tenantId, system.id, viewer ? [viewer] : []);
```
**ก้อน 3**
```ts
if (!op || !needsProposal("member", op)) throw new Error("ไม่รู้จักคำสั่งของระบบสมาชิกในข้อเสนอนี้");
if (memberKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH);
```
**ถ้าเลือกข้างเดียว** — ซ่อน AI: พนักงานสาขา ก เสนอให้แต้ม/ระงับสมาชิกสาขา ข ได้ ใบขึ้นกล่องโดยไม่มีชื่อ คนกดไม่รู้ว่าเป็นใคร · B2: ชื่อสมาชิกกลับไป AI ภายนอกทุกใบ การ์ดไม่บอกเบอร์/อีเมลที่จะเปลี่ยน และ `teach.ts` คอมไพล์ไม่ผ่าน

### 2.3 `src/lib/mcp/server.ts`

**ซ่อน AI:** `structuredOf` (array → `{ items }` · อ่านไม่ได้ = ไม่ส่ง) · แจ้งคนอนุมัติ
**B2:** `plan?.args` (ตัด `idempotency_key` ของชั้นนี้ออก) · `withToolCallKey` · ทำทันทีแล้วตอบ `done`

**ก้อน 1**
```ts
      name,
      plan?.args ?? argsObj ?? {},
    ));
    const structured = structuredOf(raw);
    const parsed = structured ?? {};
```
**ก้อน 2 — ลำดับสำคัญ: จดบันทึก → ตอบผลทำทันที → ผลอ่าน → แจ้งเตือน → ข้อความรอยืนยัน**
```ts
    await log({ write, ok: !atOnce?.isError, ...(atOnce?.isError ? { errorCode: "at_once_not_done" } : {}), proposalId: proposalIds[0] ?? null });
    if (atOnce) return toolResult(id, atOnce);
    if (!pending) return toolResult(id, { text: raw, structured, isError: false });   // structured ไม่ใช่ parsed
    if (ctx.conversationId) await (await import("@/lib/ai/external-proposal-notify")).scheduleExternalProposalNotice({ tenantId, conversationId: ctx.conversationId, proposalIds });
```
**ถ้าเลือกข้างเดียว** — ซ่อน AI: `idempotency_key` ถูกส่งเข้าเครื่องมือ (สคีมาเข้มปฏิเสธทั้งคำขอ) · ไม่ผ่าน `withToolCallKey` ⇒ ยิงซ้ำได้สองใบ · ทำทันทีไม่ทำงาน · B2: AI ภายนอกอ่าน `structuredContent: {}` ของรายการบอร์ด/สมุดรายวันว่า "ไม่มีข้อมูล" · ไม่มีใครได้รับแจ้งว่ามีใบรออนุมัติ
**แจ้งเตือนก่อน `atOnce`** = เจ้าของได้แจ้ง "รออนุมัติ" ของงานที่ทำเสร็จแล้ว

### 2.4 `src/lib/ai/tools-account.ts`

**ซ่อน AI:** AI ภายนอกได้แค่ชื่อรายการก่อน " — " · **B2:** เรียกซ้ำต้องผ่านตัวซ่อนเงินเดือน (แต่ดูแค่ `payHidden` ไม่ครอบคีย์ และตัดหัวก่อนซ่อน จึงเสียเบาะแสในบรรทัดล่าง)

ผลที่ถูก: **ซ่อนจากสรุปเต็มก่อน แล้วค่อยเลือกหัว** ใช้ `hidePayInProposals` (ครอบทั้ง OAuth และคีย์)
```ts
const proposals = await Promise.all(existing.map(async (r) => {
  const pl = (r.payload ?? {}) as { systemId?: string; input?: unknown; params?: unknown };
  const told = { summary: r.summary, publicHead: r.summary.split(" — ")[0]! };
  const seen = runOpts?.hidePayInProposals ? await proposalWithoutPayroll({ tenantId: ctx.tenantId, systemId: pl.systemId ?? "" }, [pl.input, pl.params], told) : told;
  return { proposalId: r.id, title: headForCaller(ctx, seen) };
}));
return { batchId, proposals, waiting: "user_confirm" };
```
หลังแก้ `isOutsideCaller`/`summaryHead` อาจไม่ถูกใช้ในไฟล์นี้ ⇒ เอา import ที่ค้างออก · ห้ามใช้บล็อก B2 ตรง ๆ (`withoutPayroll` ไม่ได้ import ในไฟล์นี้แล้ว)
**ถ้าเลือกข้างเดียว** — ซ่อน AI: ชื่อรายการที่มีคำเงินเดือนกลับไปแอปที่ไม่ได้ติ๊ก · B2: คีย์ที่ไม่มี `hr.payroll.read` ได้ยอด และ AI ภายนอกทุกตัวได้เลขเอกสาร/ผู้ติดต่อจากการเรียกซ้ำ

### 2.5 `src/lib/ai/proposals.ts`
```ts
summary: safeCardSummary(input.summary, input.payload),
payload: { ...input.payload, ...(request ? { _request: request.print } : {}) } as Prisma.InputJsonValue,
```
ส่ง `input.payload` (ไม่มี `_request`) ให้ `safeCardSummary` · `opKindProblem` ต้นฟังก์ชันรวมเองถูกแล้ว อยู่ก่อนการหาใบคู่แฝดของ B2 ให้คงลำดับนั้น
**ถ้าเลือกข้างเดียว** — ซ่อน AI: ไม่มีลายนิ้วมือคำขอ ⇒ กุญแจเดิมเนื้อต่างไม่ถูกปฏิเสธ และยิงซ้ำสร้างใบใหม่ · B2: ค่าที่มีขึ้นบรรทัด/อักขระซ่อนปลอมบรรทัดของเซิร์ฟเวอร์บนการ์ดได้

### 2.6 `src/lib/ai/kanban-ops.ts`
```ts
if (!op || !needsProposal("kanban", op)) throw new Error("ไม่รู้จักคำสั่งบอร์ดงานของข้อเสนอนี้");
if (kanbanKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH);
```
การย้อนของ B2 เรียก `kanban.cards.archive`/`.move` โดยไม่ส่ง `opId` ⇒ ผ่านด่านชนิดได้

**X4 — คำสรุปหลังแก้ใบ** ให้ `boardsSeenBy` (`kanban-adapter.ts`) รับหลายคน แล้วส่งผู้ดูการ์ดทุกคน
```ts
export type KanbanSight = KanbanToolViewer | readonly KanbanToolViewer[] | null | undefined;
export function boardsSeenBy(viewer: KanbanSight): Prisma.KanbanBoardWhereInput {
  if (Array.isArray(viewer)) return { AND: viewer.map((v) => boardsSeenBy(v)) };   // ทุกคนต้องเห็น
  …เดิม…
```
- `summarize` `nameOfCard` `nameOfBoard` เปลี่ยนชนิดพารามิเตอร์ `viewer` เป็น `KanbanSight` (`unseenTarget` คงเดิม)
- `summarizeKanbanPayload(tenantId, viewers: readonly KanbanToolViewer[], payload)`
- `teach.ts`: `(await cardViewers(…)).map(({ userId, ...membership }) => ({ userId, membership }))`

**ถ้าพลาด X4** — เจ้าของแก้ใบของพนักงาน แล้วชื่อบอร์ดส่วนตัว/การ์ดลับขึ้นบนการ์ดที่พนักงานคนนั้นอ่าน
**ถ้าเลือกข้างเดียวในก้อน** — ซ่อน AI: คำสั่งอ่านชั้น 3 ขึ้นไปที่กลายเป็นข้อเสนอ กดยืนยันแล้วล้ม · B2: ใบชื่อ "สร้างการ์ด" แต่ `opId` เป็น "เก็บการ์ด" ลงมือได้

### 2.7 `src/lib/modules/crm/api/tools.ts`
```ts
if (op && crmKindOf(op.id) !== kind) throw new Error(OP_KIND_MISMATCH_TH);
if (!op || !needsProposal("crm", op)) throw new Error("ไม่รู้จักคำสั่งของ CRM ในข้อเสนอนี้");
```
จุดสร้างข้อเสนอรวมเองถูกแล้ว (B2 ปฏิเสธค่าคอมที่มองไม่เห็น → ซ่อน AI สรุป) · `viewerOf(ctx)` ถูกเรียกสองครั้ง ยุบเหลือครั้งเดียวได้ ไม่บังคับ
**ถ้าเลือกข้างเดียว** — แบบเดียวกับ 2.6

---

## 3. ไฟล์ที่ไม่ชนแต่ทั้งสองฝั่งแก้ (11 ไฟล์)

| ไฟล์ | ผลอ่าน |
|---|---|
| `src/lib/ai/kanban-op-from-chat.ts` | รวมถูก แต่**ผลรวมมีช่องว่างใหม่**: B2 ให้ AI เขียนรายละเอียด กำหนดส่ง เช็คลิสต์เอง ส่วนคำสรุปบอกแค่หัวข้อ ลูกค้า บอร์ด ⇒ คนกดไม่เห็นสิ่งที่จะบันทึก (ขัดหลักการ์ดของซ่อน AI) · คำถาม Q6 |
| `src/lib/mcp/tools.ts` | รวมถูก: `review_summary` ถูกตัดจาก MCP (B2) + ข้อความตามสวิตช์ (ซ่อน AI) · ตรวจว่า `notForMcpMessage()` ใช้ทั้งทางคีย์และทาง OAuth |
| `src/lib/ai/tool-access.ts` | รวมถูก: `DENY_KEY_PLAN` + `secondModulesOf` คนละจุด |
| `src/lib/modules/pos/api/tools.ts` | รวมถูก · `summarizePosPayload` ใช้แค่ตัวหาแถวเป้าหมาย ไม่ได้รันคำสั่งเขียน จึงไม่น่าชนเข็มขัดของ B2 (ไม่ได้รัน) |
| `src/lib/ai/secretary/server-actions.ts` | คนละฟังก์ชัน |
| `src/lib/modules/crm/api/index.ts` | export เพิ่มทั้งคู่ |
| `src/lib/modules/kanban/automation.ts` | คนละจุด · main มีตัวแก้ด่วนแตะไฟล์นี้ด้วย |
| `src/lib/platform/cron.ts` | คนละจุด · สรุปรายวันของ B2 ไม่เรียกโมเดล ไม่ต้องดูสวิตช์ AI |
| `apps/mobile/app/(app)/secretary/settings/log.tsx` | รวมถูก: หัวเรื่องตามสวิตช์ + แผ่นถามซ้ำก่อนย้อน |
| `apps/mobile/src/i18n/en.ts` · `th.ts` | เพิ่มคีย์คนละชุด |

ไฟล์ที่แก้ฝั่งเดียวแต่พึ่งอีกฝั่ง
- `src/lib/ai/secretary/teach.ts` (ซ่อน AI) → X3 X4
- `src/lib/api/payload-detail.ts` (ซ่อน AI) → ต้องเพิ่ม `guard` (X2)
- `src/lib/ai/tools-kanban.ts` (B2 + ตัวแก้ด่วนบน main · ซ่อน AI ไม่แตะ) → **B2 ชนกับ main ที่ไฟล์นี้** ฐานเป็นคนแก้ก่อนขึ้น · ฝั่งเราตรวจว่า `hideHrTarget` ยังอยู่ · ตัวนี้หาชื่อการ์ดในสรุปแบบตรงตัว ส่วนซ่อน AI ผ่าน `cardBody` ⇒ ชื่อที่มีอักขระแปลกจะหาไม่เจอ ซึ่งตกไปคืนคำกลางทั้งก้อน (ปลอดภัย)
- ข้อความใหม่ของ B2 ที่ยังพูดถึง "เลขา/ผู้ช่วย" เมื่อ AI ปิด → Q5

---

## 4. ลำดับลงมือที่แนะนำ

1. B2 อยู่บน `origin/main` แล้ว → รันคำสั่งหัวไฟล์ เทียบจำนวนก้อน
2. ตั้งสาขาสำรอง → รวม `origin/main` → แก้ 2.5, 2.3, 2.7, 2.6, 2.2, 2.4 แล้ว 2.1 ท้ายสุด
3. ทำ X1–X5 และ `payload-detail.ts` ใน commit เดียวกับการรวม
4. ค้นด้วยตาก่อนตรวจชนิด
```bash
git grep -n '^<<<<<<<\|^>>>>>>>' -- src apps scripts
git grep -n 'summarizeAccountOp(\|summarizeKanbanPayload(' -- src          # ต้องส่งผู้ดูทุกจุด
git grep -n 'idNamesWithin(' -- src/lib/ai                                 # เหลือใน visibleNames ที่เดียว
git grep -n 'op.kind === "read"\|op.kind !== "read"' -- src/lib/ai 'src/lib/modules/*/api/tools.ts'
```
   ข้อสุดท้ายที่ยอมให้เหลือ: `noteOf(op, op.kind === "read" ? null : …)` ของ B2 · บรรทัด `const d = op.kind !== "read" …` ของ CRM · `editableOpOf` ใน `teach.ts` (คำสั่งอ่านแก้ก่อนอนุมัติไม่ได้ = ปลอดภัย)
5. ผู้ตรวจอิสระอ่าน `account-ops.ts` `member/api/tools.ts` `tools-account.ts` + `teach.ts` `kanban-ops.ts` `payload-detail.ts`

---

## 5. คุณสมบัติที่ต้องคงอยู่

**ซ่อน AI**
- [ ] A1 เงินเดือนไม่ถึง OAuth ที่ไม่ติ๊ก / คีย์ไม่มี `hr.payroll.read`: หัวข้อเสนอ · ข้อความเกินวงเงิน · เรียกชุดซ้ำ — การ์ดของคนอนุมัติยังมียอดเต็ม
- [ ] A2 ชื่อที่คนถามมองไม่เห็นไม่ขึ้นการ์ด ทั้งบรรทัดหัว**และบรรทัดรายละเอียด** ทั้งตอนเสนอ**และหลังแก้ใบ** (บัญชี สมาชิก CRM บอร์ดงาน)
- [ ] A3 ชื่อ/เลขที่ได้จากการค้นรหัสไม่กลับไป AI ภายนอก (`publicHead`: บัญชี สมาชิก CRM) · บันทึกภายในมีเลขเอกสาร
- [ ] A4 ยอดบนหัว = ยอดที่รั้วนับ = ยอดที่จะลงจริง · อ่านยอดไม่ได้ + มีวงเงิน = เสนอ/ยืนยันไม่ได้
- [ ] A5 array → `structuredContent.items` ทั้งทางคีย์และ OAuth · ผลที่ไม่ใช่ object = ไม่ส่ง
- [ ] A6 AI ภายนอกเสนอแผนหลายขั้นไม่ได้ทั้ง REST และ MCP
- [ ] A7 `opId` ตรง `kind` ตอนสร้าง ตอนกด และตอนลงมือ (4 โมดูล)
- [ ] A8 ใบที่ยังรอคน = คนที่กดได้ได้รับแจ้ง · ปิดสวิตช์ = ไม่เรียกโมเดล

**B2** (อ่านจากโค้ด · `CONTRACT.md` 8.6 · `base/B2-WORKORDER.md` R1–R9)
- [ ] B1 อ้างสมาชิก/การ์ด/บอร์ด/คอลัมน์/ป้าย/เอกสาร/ผู้ติดต่อ/ค่าคอมที่มองไม่เห็น = ปฏิเสธ ไม่เกิดใบ คำตอบเหมือนรหัสที่ไม่มีจริง
- [ ] B2 ตรวจการมองเห็น**ก่อน**คิดวงเงิน
- [ ] B3 `needsProposal` ทุกทางของผู้ช่วย · `runOpAsActor` กันผู้ช่วยรันเอง · ผลอ่านไม่ลงข้อความผล
- [ ] B4 ทำทันทีเฉพาะ OAuth (ไม่มีทางคีย์ แชทของเรา ชุด แผน) · ทุกชั้นยังปิดเป็นค่าเริ่มต้น
- [ ] B5 `idempotency_key` ไม่ถึงเครื่องมือ · คีย์เดิมเนื้อต่าง = ปฏิเสธ · ใบเนื้อเดียวกันที่รอคน = ใบเดิม
- [ ] B6 คำตอบทำทันทีและ `leka_actions` ไม่มีชื่องาน/บอร์ด/คน
- [ ] B7 การย้อนของคนผ่านด่าน "มีคนทำต่อ" (เว็บและแอป)
- [ ] B8 `review_summary` ไม่อยู่ใน MCP · `kanban_card_from_chat` ไม่เรียกโมเดล ไม่ตัดเครดิต และต้องติ๊กหัวข้อแชท
- [ ] B9 ลิงก์ไฟล์/ลิงก์สาธารณะไม่อยู่ในผลอ่านของบัญชี (`renderToolResult`)

**จากทั้งคู่ประกอบกัน**
- [ ] C1 งานทำทันทีสำเร็จ = ไม่มีแจ้งเตือน "รออนุมัติ" · ถูกคืนเป็นข้อเสนอ = มีแจ้งเตือน
- [ ] C2 ตัวปิดการ์ดงานบุคคลของ main (`hideHrTarget`) ยังทำงาน

---

## 6. ข้อสอบ

ทุกชุดที่ใช้ฐานรันทีละชุดผ่าน `scripts/iso.sh` + `scripts/with-gate-lock.sh`

**รอบแรก — ตรงจุดชน**
- ตรวจชนิดเว็บ + แอป · `scripts/fitness.mts` (F13.42–F13.47)
- ซ่อน AI: `qc-hide-own-ai` · `qc-hide-own-ai-web` · `qc-account-api-ai-fence` · `qc-account-api-ai-daily`
- B2: `qc-b2-r1` ถึง `qc-b2-r9` · `qc-b2f` · `qc-mcp-read-guard` · `qc-immediate-run` · `qc-immediate-log` · `qc-immediate-switch` · `qc-risk-tiers` · `qc-ai-reads-no-write`
- MCP: `qc-mcp-platform` · `qc-mcp-oauth` · `qc-mobile-inbox-mcp` · `qc-account-api-mcp` · `qc-account-api-ai-external`
- main: `qc-kanban-hr-mask`

**รอบสอง — ผู้เรียกข้างเคียง:** `qc-native-switch` (ปิดและ `QC_OWN_AI=1`) · `qc-account-api-ai-gaps` `-legal` `-skill` · `qc-acc-v2-month-close` · `qc-acc-v2-audit-engine` · `qc-sec-s1.14` `s1.14b` `s1.14c` (แก้ก่อนอนุมัติ) · `qc-crm-c2.4` · `qc-member-m3.10` · `qc-pos-p3.9` · `qc-kanban-k3.6` · `qc-kanban-k1.15` `-k3.5` · `qc-kanban-native-k2a` `-k2b` `-k2c` · `qc-kanban-app-live` · `qc-app-gateway` · ชุดแอปใน `apps/mobile/qc/`: `flow-hideai-r1.mjs` `flow-hideai-r2.mjs` `push-link-test.mjs`

**คาดว่าแดงเพราะพฤติกรรมอีกฝั่ง (แก้ข้อสอบ ไม่ใช่โค้ด · ผู้คุมต้องอนุมัติ)**

| ข้อ | เหตุ | แก้เป็น |
|---|---|---|
| `qc-hide-own-ai` HIDEAI-8.1 | คาดว่า `review_summary` ตอบทาง MCP · B2 (R1-6) ตัดออก | คำตอบ = `not_for_mcp` และไม่อยู่ในรายการ |
| `qc-hide-own-ai-web` HIDEWEB-22.4 | คาดว่าสมาชิกนอกสาขายังเกิดข้อเสนอแบบไม่มีชื่อ · `seesTargets` ปฏิเสธ | `mode === "error"` และไม่มีชื่อ · ครึ่งแรก (กลุ่มส่วนตัว) คงเดิม |
| `qc-b2-r1` 5.3 | คาดว่าคีย์ได้ชื่อสมาชิกในคำตอบ MCP · ซ่อน AI คืน `publicHead` | คำตอบไม่มีชื่อ + แถวข้อเสนอในฐานมีชื่อ |

**ถ้าแดง = โค้ดรวมผิด ห้ามแก้ข้อสอบ**
- `qc-b2-r1` 5.4 → ลืม X1/X2 · 5.1 → `seesTargets` หาย
- `qc-b2-r2` F1.1 → ลำดับ `unseenTarget`/วงเงินสลับ · F2.1 → การ์ดค้นรหัสผิดตาราง (ดูผลจริงก่อน เพราะการ์ดของซ่อน AI แสดงช่องมากกว่าเดิม)
- HIDEWEB-26.1 → ใช้ `parsed` แทน `structured` · HIDEWEB-28.x → สองหัวสลับกัน · HIDEWEB-29.x/30.x → เงินเดือนหลุด
- `qc-immediate-run` กลุ่ม 6 → `plan?.args` / `withToolCallKey` / `_request` หาย

**ช่องที่ไม่มีข้อสอบฝั่งใดครอบ — ควรเขียนก่อนรวม**
1. บัญชี: ผู้ติดต่อ/เอกสารที่ดูไม่ได้ในช่องซ้อน (`journal.create` `lines[].contactId` · `documentIds`) ไม่มีชื่อในการ์ด
2. เจ้าของแก้ใบบอร์ดงานและใบบัญชีของพนักงาน แล้วการ์ดไม่มีชื่อที่พนักงานมองไม่เห็น (X3 X4)
3. เรียกชุดข้อเสนอเดิมซ้ำด้วยคีย์ที่ไม่มี `hr.payroll.read` และด้วย OAuth ที่ไม่ติ๊ก (ชุดที่มีใบเงินเดือน)
4. ทำทันทีสำเร็จไม่เกิดแจ้งเตือน "รออนุมัติ" · คืนเป็นข้อเสนอแล้วเกิด (C1)

---

## 7. คำถามที่ตัดสินไม่ได้

- **Q1 (ผู้คุม+ฐาน) การ์ดจากคีย์ API ที่ไม่มีสิทธิ์ดูผู้ติดต่อ:** `can` ของ B2 ใช้กับคีย์ด้วย ⇒ เจ้าของเปิดการ์ดเห็น "ไม่พบในร้าน (รหัสลงท้าย …)" ทั้งที่ผู้ติดต่อมีจริง แต่ใบของคีย์มีแต่เจ้าของเห็น และ AI ได้แค่ `publicHead` ที่ไม่มีชื่ออยู่แล้ว · (ก) กรองเหมือนคนตาม B2 หรือ (ข) การ์ดของคีย์แสดงชื่อเต็ม โดยยังปฏิเสธเป้าหมายที่มองไม่เห็นเหมือนเดิม — โค้ดในแผนเป็นแบบ (ก)
- **Q2 (ฐาน) แก้ใบก่อนอนุมัติให้ชี้ของที่คนแก้มองไม่เห็น:** ตอนเสนอ B2 ปฏิเสธ แต่ทางแก้ (`teach.ts`) ไม่มีด่านนี้ แผนนี้แค่ซ่อนชื่อ และยอดของเอกสารใหม่ยังขึ้นหัวการ์ด · ต้องปฏิเสธตอนแก้ด้วยไหม
- **Q3 (ฐาน) งานบัญชีที่อ้างเอกสารผ่านแถวอื่น** (`paymentId` · คำขอชำระ · `groupId` · ใบมัดจำ): `unseenTarget` ไม่ครอบ และยอดที่ซ่อน AI อ่านจากฐานขึ้นทั้ง `publicHead` และข้อความเกินวงเงิน ⇒ คนมีสิทธิ์ทำงานนั้นแต่ดูเอกสารไม่ได้ ได้ยอด · ขยายการปฏิเสธ หรือยอมรับ
- **Q4 (ผู้คุม) ชื่อรายการของชุดตอนสร้างครั้งแรก:** คีย์ที่ไม่มี `hr.payroll.read` ได้ `itemTitle` ดิบ (ของเดิม จดใน FOLLOWUPS) แต่หลังรวม การเรียกซ้ำจะถูกปิด · ปิดครั้งแรกด้วยเลยไหม
- **Q5 (ฐาน) ข้อความใหม่ของ B2 เมื่อ AI ของเราปิด:** `ai/secretary/immediate.ts:83,142` ("ตั้งไว้ให้เลขาใช้ไม่ได้…") · `mcp/at-once-tools.ts:70` ("แอปเลขา") · `modules/assistant/api/config.ts:19,25` ("ผู้ช่วย") · ใครแก้ และแก้ในรอบรวมหรือใบแยก
- **Q6 (ผู้คุม) การ์ดของ `kanban_card_from_chat`:** ต้องแสดงรายละเอียด กำหนดส่ง เช็คลิสต์ที่ AI เขียนไหม (แนะนำ: แสดง)
- **Q7 (ฐาน · นอกเรื่องรวม · อ่านจากโค้ด ไม่ได้ทดลอง):** คนแก้ใบบอร์ดงานที่ยังรออยู่ → `_request` เดิมติดไปกับใบ → AI ยิงคำขอเดิมซ้ำขณะเปิดทำทันที → `sameRequest` คืนใบนั้น แล้ว `attempt` ลงมือด้วยเนื้อที่คนแก้**โดยคนยังไม่ได้กดยืนยัน** · ตั้งใจไหม · ตอนนี้ยังไม่มีผลเพราะฟีเจอร์ปิด

---

## 8. สิ่งที่ไม่ได้ตรวจ

- ไม่ได้ตรวจชนิด รันข้อสอบ build หรือใช้ฐานข้อมูล · ข้อที่ "คาดว่าแดง" มาจากการอ่านข้อสอบเทียบโค้ด
- ไม่ได้ไล่ข้อสอบ B2 R3–R9 และชุดรอบสองทีละข้อว่าอะไรจะแดง
- ไม่ได้อ่านจอแอปของทั้งสองฝั่งนอกจากไฟล์ที่ทั้งคู่แก้
- ไม่ได้ลองรวมสามทาง (ซ่อน AI + B2 + ตัวแก้ด่วนบน main) — ซ่อน AI กับ main ปัจจุบันไม่ชน · B2 กับ main ชน 1 ไฟล์ (`tools-kanban.ts`)

---

## คำตัดสินของผู้คุมซ่อน AI ต่อคำถาม Q1–Q7 (25 ธ.ค. คืน · ย้อนได้ทุกข้อ · ใช้ตอนรวมจริง)

- **Q1** การ์ดกรองตาม **คนที่ดูการ์ด** ไม่ใช่ตามผู้เรียก: เจ้าของหรือคนที่มีสิทธิ์ดูผู้ติดต่อเห็นชื่อ · คำตอบที่ส่งกลับ AI/คีย์ไม่มีชื่อ (กติกาเดิมของ H2-R2/R3b)
- **Q2** แก้ใบให้ชี้ของที่คนแก้มองไม่เห็น = **ปฏิเสธ** (ทางปลอดภัย · เท่ากับที่คนนั้นทำเองบนจอไม่ได้)
- **Q3** ยอดที่ยังบอกได้ผ่านแถวอื่น (เช่น รายการชำระ): **ไม่ปิดตอนรวม** จดลง `FOLLOWUPS.md` (นอกขอบเขตการรวม · เป็นพฤติกรรมเดิม)
- **Q4** ชื่อรายการของชุดตอนสร้างครั้งแรก: **ปิดเรื่องเงินเดือนสำหรับคีย์ที่ไม่มี `hr.payroll.read` ด้วย** ใช้ธง `hidePayInProposals` ตัวเดียวกับ H2-R3d
- **Q5** ข้อความใหม่ของ B2 ที่ยังพูดถึง "เลขา/ผู้ช่วย" ตอนสวิตช์ปิด: **session ซ่อน AI แก้ตอนรวม** ให้ใช้คำกลาง "AI ภายนอก" และเพิ่มในข้อสอบ HIDEAI/HIDEWEB ชุดคำต้องห้าม
- **Q6** การ์ดต้องแสดงทุกอย่างที่ AI เขียนและจะถูกบันทึก (รายละเอียด · เช็คลิสต์) — คนอนุมัติสิ่งที่มองไม่เห็นไม่ได้ · ถ้าแก้ได้เล็กใน `payload-detail.ts` ทำตอนรวม ถ้าไม่ ให้เป็นเงื่อนไขก่อนเปิด "ทำทันที" และแจ้งฐาน
- **Q7 → ฐาน** (ยังไม่ได้ลองจริง): คนแก้ใบบอร์ดงานที่รออยู่ แล้ว AI ยิงคำขอเดิมซ้ำขณะเปิด "ทำทันที" อาจลงมือด้วยเนื้อที่แก้โดยคนยังไม่กดยืนยัน — ตอนนี้ฟีเจอร์ปิด · ขอให้ฐานพิสูจน์/ปิดก่อนเปิดใช้

ข้อสอบที่คาดว่าแดงเพราะพฤติกรรมเปลี่ยน (HIDEAI-8.1 · HIDEWEB-22.4 · `qc-b2-r1` 5.3): แก้ข้อสอบได้เฉพาะเมื่อพฤติกรรมใหม่ตรงกับคำตัดสินข้างบน และต้องระบุเหตุผลใน commit · 4 เรื่องที่ไม่มีข้อสอบครอบ: เขียนข้อสอบก่อนรวม (แดงบนผลรวมแบบเลือกข้าง)
