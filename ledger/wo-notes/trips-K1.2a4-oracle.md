# K1.2 a4 — รายการ ORACLE-EDIT ชุดเดิม (ผู้เขียนข้อสอบรอบ 0 เสนอ · ผู้คุมอนุมัติ · ผู้สร้างทำใน commit เดียวกับงาน)

> ที่มา: ใบ `ledger/trips-briefs/K1.2-current.md` §8.3 · ชุดใหม่ `scripts/qc-trips-k1.2a4.mts` · บรรทัดอ้างอิงจากทรี `wip/trips-k1.2a4` @ 5406bef4f (ก่อนงาน)
> หลักการ: หลัง a4 `TicketType.sold` ไม่ถูกเขียนอีก ⇒ ทุกข้อที่อ่านสำเนาเป็น "ตัวนับ" เปลี่ยนไปอ่าน Σ แถว (type,"*").(sold+held) (= นิยามสำเนาเดิม มติ 2.10) หรือตัดทิ้ง · ข้อที่ใช้ภาพรวม "ไม่เขียน" ที่รวมคอลัมน์ `sold` ไว้ ไม่ต้องแก้ (หลัง a4 ยิ่งไม่เปลี่ยน)
> ข้อที่ไม่ต้องแก้ (ตรวจแล้ว): ตัวขวาง `SELECT … FROM "TicketType" … FOR UPDATE` ในชุด k1.1/a1/a2 (เส้นขายยังรอเพราะ SHARE ขัดกับ UPDATE) · probe `FOR UPDATE NOWAIT` ใน k1.1 (ผู้ถือ SHARE ⇒ ยัง LOCKED) · UPDATE สำเนาด้วย SQL ในฟิกซ์เจอร์ (a1:727 · a2:392 · k1.1:958 :961 :1045 :1058 — ไม่มีผลหลัง E-1) · ภาพรวม a2 `snapW` :694 · a2v :144 · a3-0 :260 :505 · a3 :321 :334 · a2 R-8 :829 (createOrderAs กับ createOrder เทียบกันเอง — ไม่เปลี่ยนทั้งคู่) · a3-0 P-3 :548 :558 (คาด 0 อยู่แล้ว) · b1a/b1b/b2 (ไม่อ่านสำเนา · CORE_CMDS ตรวจ grep จอ ไม่ใช่ facade)

## E-1 `scripts/qc-ticket-cancel.mts` (TC-1.0 TC-1.4 TC-2.1 TC-3.1 · 6 จุด)
- เพิ่มหลัง :42 (`const ttId = …`):
  `const starSold = async (id: string) => { const a = await prisma.ticketChannelQuota.aggregate({ where: { ticketTypeId: id, channel: "*" }, _sum: { sold: true, held: true } }); return (a._sum.sold ?? 0) + (a._sum.held ?? 0); };`
- :50 `const soldBefore = (await prisma.ticketType.findUnique({ where: { id: ttId } }))?.sold;` → `const soldBefore = await starSold(ttId);`
- :59 `const soldAfter = (await prisma.ticketType.findUnique({ where: { id: ttId } }))?.sold;` → `const soldAfter = await starSold(ttId);`
- :73 `const soldAfter2 = (await prisma.ticketType.findUnique({ where: { id: ttId } }))?.sold;` → `const soldAfter2 = await starSold(ttId);`
- :81 `const soldPBefore = (await prisma.ticketType.findUnique({ where: { id: ttId } }))?.sold; // 1` → `const soldPBefore = await starSold(ttId); // 1`
- :86 `const soldPAfter = (await prisma.ticketType.findUnique({ where: { id: ttId } }))?.sold; // 0` → `const soldPAfter = await starSold(ttId); // 0`
- ข้อความ chk คงเดิม (ค่าคาด 2 / 0 / 0 / 1→0 เท่าเดิม เพราะ Σ แถว = สำเนาเดิม)

## E-2 `scripts/qc-ticket-public.mts` (TP-6.1 · 2 จุด)
- :129 `const soldRow = await prisma.ticketType.findUnique({ where: { id: ttAId } });` →
  `const soldAgg = await prisma.ticketChannelQuota.aggregate({ where: { ticketTypeId: ttAId, channel: "*" }, _sum: { sold: true, held: true } }); const soldRow = { sold: (soldAgg._sum.sold ?? 0) + (soldAgg._sum.held ?? 0) };`
- :130 ไม่ต้องแก้ (อ่าน `soldRow?.sold` เหมือนเดิม)

## E-3 `scripts/qc-trips-k1.1.mts` (`typeRow(` 29 จุด + นิยาม 1 บรรทัด · แก้ 2 จุด)
- :422 นิยาม (จุดเดียว — ครอบทั้ง 29 จุดเรียก):
  `const typeRow = async (typeId: string) => (await q<{ quota: number; sold: number; name: string }>(\`SELECT quota, sold, name FROM "TicketType" WHERE id = $1\`, [typeId]))[0];` →
  `const typeRow = async (typeId: string) => (await q<{ quota: number; sold: number; name: string }>(\`SELECT t.quota, (SELECT coalesce(sum(r.sold + r.held), 0)::int FROM "TicketChannelQuota" r WHERE r."ticketTypeId" = t.id AND r.channel = '*') AS sold, t.name FROM "TicketType" t WHERE t.id = $1\`, [typeId]))[0];`
  (ORACLE-EDIT a4: `.sold` = Σ ทุกรอบของ (type,"*").(sold+held) = นิยามสำเนามติ 2.10 · `.quota`/`.name` อ่านแถวประเภทเหมือนเดิม)
- :1070 C-13 (ตัวนับย้อน · แถวถูกแก้เป็น sold 1 ด้วย SQL ⇒ Σ = 1 ไม่ใช่สำเนาเดิม 2): `["PENDING", 0, 1, 2], "ย้อน"` → `["PENDING", 0, 1, 1], "ย้อน"`
- ตรวจแล้ว 29 จุดที่เหลือคาด "สำเนา = sold + held ของแถว" (เช่น :1166 [2,1] · :1211 2 · :1390 30 · :1779 8) ⇒ ผ่านด้วยนิยามใหม่ · ข้อ :433 (invariant) กลายเป็น Σ แถว = แถวเดียว (อีเวนต์รอบเดียว) ไม่แดงเท็จ
- หมายเหตุ: นิยามใหม่ทำให้ 29 จุดตรวจ "Σ แถว" แทนสำเนา (อ่อนลงเล็กน้อย แต่ไม่มีอะไรให้ตรวจแล้ว) — ทางเลือก: ลบคอลัมน์สำเนาออกจาก eq ทีละจุด (29 จุด · เสี่ยงพิมพ์ผิดกว่า)

## E-4 `scripts/qc-trips-k1.2a1.mts` (ข้อ "สำเนา = Σ" + setChannelQuota จาก facade · 7 จุด)
- :212 (ตัวตรวจสมดุล) ลบทั้งบรรทัด `for (const [t, n] of copy) { … bad.push(\`สำเนา ${v} ≠ ${n}\`); }` (ตัวแปร `copy` เหลือไม่ใช้ — ลบการ `copy.set(…)` :207 ด้วยได้)
- :310 PC-5 ตัด `await pool.query(\`UPDATE "TicketType" SET sold = sold + 1 WHERE id = $1\`, [ty]); ` ออก
- :312 PC-5 `ok(bad.some((b) => b.includes("COUNTER")) && bad.some((b) => b.startsWith("สำเนา")) && bad.some((b) => b.startsWith("session")), …)` → `ok(bad.some((b) => b.includes("COUNTER")) && bad.some((b) => b.startsWith("session")), …)`
- :599 Q-4 `eq([(await row(s, ty, "*"))?.sold, (await row(s, ty, "COUNTER"))?.sold, (await q<{ sold: number }>(\`SELECT sold FROM "TicketType" WHERE id = $1\`, [ty]))[0].sold], [3, 3, 3], "แถว */กลุ่ม/สำเนา");` →
  `eq([(await row(s, ty, "*"))?.sold, (await row(s, ty, "COUNTER"))?.sold, (await q<{ sold: number }>(\`SELECT sold FROM "TicketType" WHERE id = $1\`, [ty]))[0].sold], [3, 3, 0], "แถว */กลุ่ม/สำเนาไม่เขียน (a4)");` (ฟิกซ์เจอร์ :594 แทรก sold 0)
- :901–:903 R-2 เปลี่ยนความหมายเป็น "สำเนาไม่ถูกเขียน": ชื่อข้อ `"สำเนา TicketType.sold ยังเขียนและ = Σ (sold+held) หลังทุกคำสั่ง …"` → `"สำเนา TicketType.sold ไม่ถูกเขียนหลังทุกคำสั่ง (K1.2 a4) · สมดุล I-1 …"` (ส่วนท้ายรายการคำสั่งคงเดิม) · :902 ท้ายบรรทัดเพิ่ม `const C0 = (await q<{ sold: number }>(\`SELECT sold FROM "TicketType" WHERE id = $1\`, [ev.types[0]]))[0].sold;` · :903 `if (t !== (r?.sold ?? 0) + (r?.held ?? 0)) bad.push(\`${w}: สำเนา ${t}\`);` → `void r; if (t !== C0) bad.push(\`${w}: สำเนาถูกเขียน ${t}\`);`
- :228 หลัง `const FAC = await tryImport("@/lib/modules/ticket");` เพิ่ม `const SESM = await tryImport("@/lib/modules/ticket/sessions"); // ORACLE-EDIT a4 (MINOR-12): setChannelQuota ถอดจาก facade`
- :237 `const f = facFn("setChannelQuota");` → `const f = (SESM.mod?.setChannelQuota ?? FAC.mod?.setChannelQuota) as AnyFn; if (typeof f !== "function") nb("ticket/sessions ยังไม่ส่งออก setChannelQuota");`
- :480 `const needC = () => { needA1(); facFn("setChannelQuota"); };` → `const needC = () => { needA1(); if (typeof (SESM.mod?.setChannelQuota ?? FAC.mod?.setChannelQuota) !== "function") nb("ไม่มี setChannelQuota"); };`
- (คอมเมนต์) :14 SN-7 "facade … ส่งออก setChannelQuota" → "ticket/sessions ส่งออก setChannelQuota (facade ถอดใน a4 · MINOR-12)" · :24 OC-2 ตัด "· สำเนา TicketType.sold = Σ"

## E-5 `scripts/qc-trips-k1.2a2.mts` (1 จุด + ข้อความ)
- :160 (ตัวตรวจสมดุล) ลบทั้งบรรทัด `for (const [t, n] of copy) { … }`
- :627 ข้อความ `"สำเนา = Σ"` → `"สมดุล"` (ไม่บังคับ)

## E-6 `scripts/qc-trips-k1.2a3-0.mts` (2 จุด)
- :167 (ตัวตรวจสมดุล) ลบทั้งบรรทัด `for (const [t, n] of copy) { … }`
- :564 P-5 `["PENDING", ["VALID", "VALID"], [2, 0, [[2, 0]], 2], [], null]` → `["PENDING", ["VALID", "VALID"], [2, 0, [[2, 0]], 0], [], null]` (ตัวที่ 4 ของ zeroCounters = สำเนา ⇒ คง 0 หลัง a4)

## E-7 `scripts/qc-trips-k1.2a3.mts` (1 จุด)
- :201 (ตัวตรวจสมดุล) ลบทั้งบรรทัด `for (const [t, n] of copy) { … }`

## E-8 สัญญา `ledger/TRIPS-CORE-CONTRACT.md` (ผู้คุม · ไม่ใช่ชุดข้อสอบ)
- :224 ข้อ 2 `L-12 / L-46: TicketType.sold **ไม่หยุดเดิน** — เป็นสำเนา … จนกว่า K1.2 ย้ายจอ` → เติมท้าย `· **K1.2 a4: หยุดเขียนแล้ว** (คอลัมน์คงอยู่ · ค่าค้างไม่มีผู้อ่าน · ตัวอ่านทุกตัวใช้ Σ แถว (type,"*") / I-1)`
- :226 ข้อ 8 `ยังเขียนสำเนา TicketType.sold และ 1b′ คง FOR UPDATE จนถึง K1.2 a4` → `K1.2 a4: หยุดเขียนสำเนา + 1b′ = FOR SHARE (เส้นขาย/ถือ/ยกเลิก/ตัวกวาด) · updateTicketType{quota} / setTypeDefaultQuota ถือ TicketType FOR UPDATE`

## นับ
| ไฟล์ | จุด |
|---|---|
| qc-ticket-cancel | 6 (helper 1 + 5 บรรทัด) |
| qc-ticket-public | 1 |
| qc-trips-k1.1 | 2 (นิยาม typeRow ครอบ 29 จุดเรียก + :1070) |
| qc-trips-k1.2a1 | 7 (+ คอมเมนต์ 2) |
| qc-trips-k1.2a2 | 1 (+ ข้อความ 1) |
| qc-trips-k1.2a3-0 | 2 |
| qc-trips-k1.2a3 | 1 |
| CC (ผู้คุม) | 2 |

ผู้คุมรันหลังงาน: k1.2a4 · qc-ticket-cancel · qc-ticket-public · k1.1 · k1.2a1 · a2 · a2v · a3-0 · a3 · b1a · b1b (เพื่อนบ้าน §8.4.4)
