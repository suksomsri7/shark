# wo-notes · TRIPS A1.4a1 — ผู้เขียนข้อสอบอิสระ รอบ 0 (3 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4`)

ไฟล์ของรอบนี้: `scripts/qc-trips-a1.4a1.mts` (97 ข้อ · พายุอยู่ในชุด กลุ่ม ST แบบ t0.4 DL/RC) · `scripts/trips-lane-a14.mts` (ตัวช่วยเลน + ตัวควบคุม)
ยังไม่ลง ORACLE-EDIT ของ §2.3 · ยังไม่เขียน/ลง migration (ตามคำสั่ง — ลงพร้อมโค้ด a1 ของผู้สร้าง)

## ผลรันรอบ 0 (โค้ดวันนี้ · ฐานเลน ep-polished-art-aoux8zyb)
- `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.4a1.mts`
- ผ่าน 14/36 (ข้อที่รันได้) · notBuilt 22 · broken 0 · otherRed 0 · FATAL 0 · ฟิกซ์เจอร์ค้างหลังลบ 0 ร้าน
- กลุ่มที่ของยังไม่มีแดงข้อเดียว `<กลุ่ม>-0` (M C F R J G D X EV EX ST) · ข้อจริงในไฟล์: PC 7 · S 12 · M 4 · C 2 · K 4 · F 13 · R 7 · J 9 · G 12 · D 5 · X 2 · EV 2 · EX 7 · ST 9 · Z 2 = 97
- เขียวก่อนมีงาน (ตรวจแล้วว่าไม่ใช่เขียวปลอม):
  - PC-1…PC-7 ตัวควบคุม (ฐาน · สูตร §4.4 · ตัวตรวจ I2 จับค่าผิด · 40P01 มองเห็นได้ · ตัวช่วยเลนปฏิเสธไฟล์นอกตาราง · ของเดิมที่ข้อสอบใช้มีครบ · ฟิกซ์เจอร์ดิบรักษาค่าคงที่)
  - S-1 S-3 ขอบเขต: ยังไม่มีไฟล์ของผู้สร้าง ⇒ ว่างโดยนิยาม (PC-5 พิสูจน์ว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบจริง) · S-2 = ความสอดคล้องของไฟล์ข้อสอบเอง
  - K-1…K-4 = ด่านที่ใบสั่งให้ "คงปิด/ไม่เปลี่ยน" (§1.9 :871 ทางแปลงที่ส่งออก · :1160 reserveInTx · parseCtx AGENT · สูตร R2) — เขียววันนี้ถูกต้องและต้องเขียวต่อหลังงาน
- `pnpm fitness` 54/54 (FINDINGS 0)

## ORACLE-EDIT plan (§2.3 ตรวจกับไฟล์จริง — ผู้เขียนข้อสอบลงพร้อม migration/โค้ด a1)
| # | ชุด · ข้อ | ไฟล์:บรรทัดจริง | ใบว่า | แก้ที่วางแผน |
|---|---|---|---|---|
| 1 | t0.4 CAP-7 | `scripts/qc-trips-t0.4.mts:1230–1245` · INSERT `:1237` | :1229–1240 / :1236 (เลื่อน 1) | `:1237` เพิ่ม `agentAccountId: \`qc-${hex(4)}\`` ในวัตถุ insertSql (ยังจับ "เพดาน SEATS เกิน" เดิม) |
| 2 | t0.4 S-2 | `SVC_FNS :85–86` (สี่ชื่ออยู่ `:86`) · ข้อ `:339–346` | :84–85 · :338–340 | ตัดสี่ชื่อออกจาก `:86` · เพิ่มใน S-2: `for (const n of ["reserveSeatsInTx","unreserveSeatsInTx","holdFromReservedInTx","unholdToReservedInTx"]) ok(typeof t[n] !== "function", …)` |
| 3 | t0.4 RS-4 RS-5 | RS-4 `:1129–1137` · RS-5 `:1138–1146` · ตัวช่วย `txOn :1127` · `fnTx :234` | :1128–1145 | ทางเลือก (ผู้คุมเลือก): (ก) ถ้า capacity.ts ยังส่งออกตัวห่อระหว่างไฟล์ ⇒ `fnTx` ของสองข้อนี้ import `@/lib/modules/trips/capacity` ตรง (คงความหมายเดิม) · (ข) ถ้าผู้สร้างลบตัวห่อ ⇒ ย้ายไป a1.4a1 (มีแล้ว: F-3 SOLD_OUT · F-4 BELOW_USED · F-8 STATE_CONFLICT · F-9 ดึง) แล้ว RS-4/RS-5 เป็น "ย้ายไป qc-trips-a1.4a1" |
| 4 | t0.4 "พายุ" | จริงคือ **DL-3** `:1065–1081` · op `:1075` · ค่าคาด `:1080` `[10, 0, 60]` | :1074 (เรียกว่า "พายุ" — ผิด) | แบบเดียวกับข้อ 3 (ก) import capacity.ts ตรง หรือ (ข) แทน op ด้วยฟิกซ์เจอร์ 50 แถวโควตา qty 1 (บัญชีสุ่ม) + `releaseAllotmentsInTx` ต่อแถว และคงค่าคาด `[10, 0, 60]` |
| 5 | t0.4 ข้อที่ตรึง release `qtyAllot > 0 ⇒ AGENCY_NOT_ENABLED` (`capacity.ts:948`) | **ไม่พบในชุดใด** (grep ทุก `qc-trips-*`/`probe-*`: ไม่มี hold `qtyAllot > 0` ที่ปล่อยแล้วคาดรหัสนี้) | "ระบุตอนรันถดถอย" | ไม่ต้องแก้ (ยืนยันอีกครั้งตอนรันถดถอย) |
| 6 | t0.1 checkValues | `scripts/qc-trips-t0.1.mts:350–358` (ข้อยกเว้นแบบ C9 `:353`) · ผู้ใช้: C-* `:634` และ **insertRow `:369`** | :350–358 / :353 ✓ | เพิ่มหลัง `:353`: `if (table === "TripHold" && /"agentAccountId" IS NOT NULL/.test(d)) continue; // ORACLE-EDIT A1.4a1` — ครอบทั้ง C-* และ insertRow (คอลัมน์ `purpose` ที่ไม่ส่งค่า) |
| 7 | a1.1 (ใบว่า "เพิ่มชื่อถ้าตรึงรายการ") | **ขาดในใบ (ร้ายแรง):** `valid("AgentAllotment")` `scripts/qc-trips-a1.1.mts:567` ไม่มี `releaseAt` ⇒ หลัง CHECK `AgentAllotment_releaseAt_trip_check` ทุกแถว AgentAllotment ของ a1.1 ผิด CHECK ใหม่ — NUM_CASES `:218–219` (คาดชื่อ `_used_check` ฯลฯ จะได้ชื่อใหม่แทน) · CROSS_CASES `:252` · U-7 `:920–922` (คาด `["", "23505", ""]`) | — | `:567` เพิ่ม `releaseAt: new Date("2027-01-01T00:00:00Z")` |
| 8 | a1.1 M-1 | **ขาดในใบ:** `:594–606` `eq(newMigs, [migDir])` — โฟลเดอร์ `20270202000000_agency_a14` จะถูกนับเป็นโฟลเดอร์ใหม่ | — | `:594` กรอง `&& d !== "20270202000000_agency_a14"` (หรือ `!fromA14Lane(ROOT, \`prisma/migrations/${d}/migration.sql\`)`) |
| 9 | a1.1 D-1 drift | `:270` DRIFT_OK · `:1717–1725` | — | ดัชนีใหม่ทั้ง 3 เป็น partial — Prisma ไม่น่าเสนอ DROP (แบบ `AgentRequest_expiresAt_pending_idx` เดิม) ⇒ น่าจะไม่ต้องแก้ · ยืนยันตอนรัน (ถ้าเสนอ DROP ⇒ เพิ่มชื่อใน `:270`) · D-2 `:271` HAND_SQL_NAMES ไม่ตรึงชื่อใหม่ (ไม่ต้องแก้) |
| 10 | a1.3 S-9 | `scripts/qc-trips-a1.3.mts:1003–1011` — **เหตุจริงไม่ใช่ AGENCY_NOT_ENABLED** (ยังอยู่ใน capacity/state/money และ holdTrips AGENT ยัง FORBIDDEN) แต่เป็นข้อ "ไฟล์ trips ทั้งโมดูลตรง session/trips" `:1006` | "ระบุตอนรัน" | `:1006` เติม `&& !fromA14Lane(ROOT, f)` + import ตัวช่วย |
| 11 | ทุกชุดที่มีตัวกรองเลน (**ขาดในใบ**) | 25 ชุดที่เรียก `fromT19Lane(` : a1.1 (`:1150` `:1154` `:1162` `:1169`) · a1.2 (`:500` `:509` `:517`) · a1.3 (`:980` `:986` `:993` `:1006`) · t0.2 t0.3 t0.4 (S-14 `:474`) t0.4c t0.4d t0.6 t0.7 t0.8 t1.1 t1.2 t1.3 t1.4 t1.6 t1.7 t1.7a2 t1.8 w1.1 w1.2 w1.2b w1.3 w1.4 w1.4b w1.4b2 | — | ทุกจุดที่มี `!fromT19Lane(ROOT, f)` เติม `&& !fromA14Lane(ROOT, f)` (ไฟล์ a1 = migration · minute-jobs · permissions · labels · trips/agency) — มิฉะนั้นข้อขอบเขตของชุดเก่าแดงทั้งหมด |
| 12 | t1.3 / t1.2 HAS_BOOKINGS | t1.2/t1.3 ไม่มีข้อ cancel ที่ `reserved > 0` (grep) · ที่ตรึงจริง: t0.3 X9-1…X9-3 `scripts/qc-trips-t0.3.mts:1137–1161` (sold/hold/booking — ไม่ใช่ reserved) · t1.6 PC-2 `:545–547` (dC มีการจอง) | "น่าจะไม่ต้องแก้" | ไม่ต้องแก้ (ทั้งหมดไม่ใช่กรณีมีแต่โควตา) · t0.3 ไม่อยู่รายการถดถอย §7.2 แต่ควรรันด้วยเพราะ departures.ts เปลี่ยน |
| 13 | ความเสี่ยงที่ใบไม่ได้ระบุ | `checkLits` แบบไม่เรียงใน ~23 ชุด (เช่น t0.4 `:118`) เติม `TripHold.purpose` ที่ไม่ส่งค่าด้วย literal ตัวแรกของ CHECK แรกที่อ้างคอลัมน์ — ถ้าได้ `TripHold_agent_check` ⇒ ได้ `AGENT_HOLD` แล้วชน CHECK ใหม่ | — | ดูตอนรันถดถอย (ชุดที่ INSERT TripHold ส่ง purpose เองไม่กระทบ) |
| 14 | probe t0.4 storm/races | `probe-trips-t0.4-storm.mts:109` (reserve/unreserve) · `probe-trips-t0.4-races.mts:284,313` | ✓ | ใช้ไม่ได้อีก (§1.9) — ไม่อยู่ในชุดถดถอย · จดไว้ ไม่แก้ |

## จุดที่ใบกำกวม/ขัดโค้ด/ทดสอบตามที่เขียนไม่ได้ (ให้ผู้คุมตัดสิน — ข้อสอบเลือกทางที่ระบุไว้ข้างหลัง)
1. **HAS_BOOKINGS + `details {reason QUOTA_ONLY, agents, seats}` (§1.7 · §4.4 ซ)** — `DepartureFail` (`departures-core.ts:80–89`) และ `DeskFail` (`departure-desk.ts:22`) ไม่มีช่อง `details` · `departures-core.ts` อยู่ในรายการห้ามแตะ ⇒ ผู้สร้างเพิ่มช่องในชนิดไม่ได้ · ข้อสอบ D-1/D-4 ตรึงตามใบ (`r.details.reason/agents/seats`)
2. **ทาง BELOW_MIN** — `departure-desk.ts:79–81` ส่งรอบที่ `sold+held+reserved > 0` (รวมมีแต่โควตา) ไปทาง T1.6 `cancelDepartureWithBookings` ซึ่งบังคับ expectedVersion/confirmBookings/idempotencyKey และ `cancel-departure.ts` ห้ามแตะ · ใบ §1.7 ให้ธงใช้กับ "ทาง BELOW_MIN" ⇒ ข้อสอบ D-5 คาด `decideBelowMin CANCEL + releaseAgentQuota` ⇒ CANCELLED + คืนโควตา · ชื่อธงบน input ของ decideBelowMin (strictObject `:32–41`) ใบไม่ระบุ — ข้อสอบใช้ `releaseAgentQuota` เหมือน cancelDeparture
3. **รูป ctx/ผลของตัวอ่าน §5.3** (`departureAllotmentsOf` · `departuresForBlock`) ไม่ระบุ — ข้อสอบเรียก `(ctx ชั้นความจุ STAFF + now, input)` และยอมผล `{ok, value: rows[]}` หรือ array
4. **งาน**: `runReleaseAllotments(now, ctrl)` ไม่มีตัวกรองร้าน — ข้อสอบส่ง `{ tenantIds }` แบบ `runExpireHolds` (ถ้าผู้สร้างไม่รับ ข้อยังถูกต้องแต่จะเก็บแถวของร้านอื่นในฐานเลน) · `runMaterializeAllotments` อยู่ `agency/entry.ts` — ใบไม่บอกว่าส่งออกทาง facade agency: ข้อสอบรับทั้งสองที่ · ผลของงานไม่มีรูป — ข้อสอบใช้เฉพาะ `failed` (array หรือจำนวน)
5. **AgencyFail ของบริการร้าน** — รหัส trips (SOLD_OUT · STATE_CONFLICT reason STALE/BELOW_USED/…) และเหตุ §5.4 (BLOCK_OVERLAP ACCOUNT_NOT_ACTIVE SCOPE_REQUIRED CHANNEL_NOT_AGENT BAD_RANGE) ไม่ได้บอกว่าอยู่ `code` หรือ `reason` (SOLD_OUT ไม่อยู่ใน AGENCY_ERROR_CODES) ⇒ ข้อสอบยอม `code` หรือ `reason` หรือ `details.reason` · `PRODUCT_NOT_FOUND` (§5.4) ขัดกติกา "ร้านอื่น = NOT_FOUND ข้อความเดียว" ⇒ ข้อสอบยอมทั้งสอง
6. **รูปผลบริการร้าน** ไม่ครบ: listDepartureAllotments/listAllotmentBlocks (rows/value/items) · agentQuotaSummary · createAgentStopSell (`{id, replayed}`) · `applied.deferredAfter` "ymd" ของอะไร (ข้อสอบยอมค่าระหว่างรอบสุดท้ายที่ ≤ 31 วัน กับรอบแรกที่ > 31 วัน) · "ป้ายที่มา" (Q-11) ไม่มีชื่อช่อง (ข้อสอบหา source/origin/fromBlock/fromSetting)
7. **primitive ภายในที่ใบไม่ให้รูป**: `convertCoreTx(…allowAllot)` (§4.4 ก ข้อ 3 · ข 3ข) · `returnAllotSeatsInTx` (ง · 5b/5c) · `releaseAtOf` · `splitAgentQty` ⇒ ข้อสอบใช้ฟิกซ์เจอร์ SQL แทนขั้นแปลง (ก3) · ไม่ทดสอบ ข 3ข และ ง ในรอบนี้ · releaseAtOf ตรวจผ่านแถวจริง (J-8) — ถ้าผู้คุมให้รูป จะเพิ่มข้อ
8. **คืนแถวที่เหลือ 0** (§4.4 ค ท้าย "ยังตั้ง releasedAt") — ใบไม่บอกว่าต้องมี event `agency.allotment.released` qty 0 หรือไม่ ⇒ EV-1 ยอม 0 หรือ 1 event (qty 0)
9. **"reportFailures ครั้งเดียวต่อ (แถว, วัน)"** (§1.3) — สังเกตได้ทาง `OpsEvent` เท่านั้น · ST-16 คาด: รันรอบสองวันเดียวกันไม่มี OpsEvent ใหม่ที่อ้างงาน/ร้าน (ถ้าผู้สร้างรายงานรวมทุกรอบแบบ runExpireHolds ข้อนี้แดง)
10. **พนักงาน extendHold บน hold เอเจนซี่ในรอบ a1** — §7.3 ข้อ 10 ว่า "ได้ (ใช้ระยะของเอเจนซี่)" แต่ `extendAgentHoldInTx` อยู่ a2 (§5.3) และ `extendCoreTx` วันนี้ตอบ STATE_CONFLICT PURPOSE_NOT_EXTENDABLE (`capacity.ts:992–995`) ⇒ a1 ไม่ตรึงผล extend (ST-18 ยอม STATE_CONFLICT)
11. **ดึงโควตาหน้าร้าน** — §4.2 "ลด d แล้วถือสาธารณะ ในธุรกรรมเดียว" แต่ §5.3 `pullAllotmentForCounterInTx` ไม่มีจำนวนถือ/ไม่คืน holdId ⇒ ข้อสอบถือว่าฟังก์ชันลดโควตาอย่างเดียว ผู้เรียกถือเอง · audit `agency.quota.pull` (§5.4) ไม่มีบริการร้านตัวไหนรับผิดชอบ ⇒ ไม่ทดสอบใน a1
12. **ลดโควตาหลังเลยวันคืน (งานยังไม่วิ่ง)** — §4.2 (7) ลดไม่มีเงื่อนไข releaseAt แต่ §1.1 ว่า `releaseAt ≤ now ⇒ RELEASE_PASSED` ⇒ ข้อสอบตรึงเฉพาะ "สร้าง" และ "เพิ่ม" (F-5)
13. **งบไฟล์** — ใบให้เฉพาะงบเพิ่ม ⇒ งบลบเป็นค่าชั่วคราวของผู้เขียนข้อสอบ (`trips-lane-a14.mts`): capacity.ts −40 · jobs −6 · departures/desk −6 · capacity-core −4 · entry −4 · index.ts ±35 · rates ±2 · ไฟล์อื่น −1/−2 · migration+คอมเมนต์ prisma รวม +30/−4 · แถว "a1/a2" ให้ a1 ใช้งบเต็ม · `agency/agent-side.ts` (+8) อยู่ตาราง a1/a2 แต่ a1 ไม่มีทาง AGENT — ควรเป็น 0 ใน a1?
14. **เลขบรรทัดในใบเลื่อน**: rates.ts admit `:835` (ใบ :832) · ตัวห่อ capacity.ts `:1086–1117` (ใบ :1084–1116) · t0.4 ดูตารางข้างบน
15. **I5** ตรวจไม่ได้เมื่อฟิกซ์เจอร์ "แปลง" (used > 0 ไม่มีแถว TripBookingItem) ⇒ ตัวสุ่มอ่านตรวจ I1–I4 I6 I7 I9 I10 I11 I12 · I8 = a2
16. **พายุ §7.4 ไม่ระบุรอบ** — ข้อสอบนี้ถือ a1 = ST-4 ST-5 ST-9 ST-10 ST-11 ST-12 ST-15 (= EX-4) ST-16 ST-17 ST-18 · ขา "เอเจนซี่ถือ" ใน ST-4/9/12/17 แทนด้วย hold ฟิกซ์เจอร์ ⇒ ต้องยิงซ้ำแบบเต็มใน a2 · ST-1–3 6–8 13–14 = a2
17. **I11 "releaseAt ≤ startsAt ณ เวลาสร้าง"** แต่ตัวตรวจข้อสอบตรวจทุกขณะ (ใบนี้ไม่มีทางเลื่อนรอบที่มีโควตาในข้อสอบ) — ถ้ามีเส้นทางเลื่อนวันรอบในพายุภายหลัง ต้องผ่อนเป็น "ณ เวลาสร้าง"
18. ใบ §2.2 ให้ผู้คุมรันคิวรีตรวจก่อนลง — ข้อสอบ M-4 รันซ้ำหลังลง (ทั้งฐานเลน) และจดตัวเลขลง INFO

## ไม่ได้ยืนยัน
- ลำดับ `pg_constraint` จริงบนฐานเลนหลังลง CHECK (ข้อ 6 · 13 ของแผน) · drift ของ Prisma ต่อดัชนี partial ใหม่ (ข้อ 9)
- ผลของข้อที่เป็นบริการทั้งหมด (ยังไม่มีโค้ด) — โดยเฉพาะรูป input/ผลที่เดาตามใบ (ข้อ 3–6 ข้างบน) อาจต้อง ORACLE-EDIT เมื่อผู้คุมตัดสิน
- เวลารันของพายุ ST-16 (≈ 250 แถว + 20 บัญชี) และ ST-4 บนฐานเลน

---

# ผู้สร้าง รอบ 1 (builder r1 · 3 ธ.ค. 2569 · เลน l4 · `wip/trips-a1.4`)

## §2.2 คิวรีตรวจก่อนลง (ฐานเลน `ep-polished-art-aoux8zyb` · รันก่อน `prisma migrate deploy`)
| บรรทัด | ผล |
|---|---|
| TripHold `qtyAllot`↔`allotmentId` ไม่ตรง | 0 |
| TripHold AGENT_HOLD/AGENT_REQUEST/allotment ไม่มี `agentAccountId` | 0 |
| AgentAllotment TRIP `releaseAt` NULL | 0 |
| AgentRequest `holdId` ซ้ำ | 0 (ว่าง) |
| count AgentAllotment / AgentRequest | 0 / 0 |
- ทุกบรรทัด 0 ⇒ ลง migration `20270202000000_agency_a14` บนฐานเลนแล้ว (`prisma migrate deploy` · 1 applied) · ไม่ได้ลบข้อมูลใด

## รูปที่ผู้สร้างเลือก (H3 H4 H6 H7 — ให้ผู้เขียนข้อสอบรัดตามนี้)
**facade trips (§5.3 · ในธุรกรรมของผู้เรียก · ปฏิเสธ = โยน `CapacityAbort` · ctx ชั้นความจุ STAFF/SYSTEM — PUBLIC ⇒ VALIDATION/FORBIDDEN · AGENT ⇒ FORBIDDEN AGENCY_NOT_ENABLED)**
- `setAllotmentInTx(tx, ctx, {departureId, agentAccountId, qty, expectedQty, releaseAt, blockId?})` → `{ok:true, value:{allotmentId, qty, reserved, publicLeft, replayed}}` · ลำดับตัดสิน: คืนแล้ว ⇒ `STATE_CONFLICT ALLOTMENT_RELEASED` → เป้าเท่าค่าปัจจุบัน ⇒ `replayed` → expectedQty ≠ ปัจจุบัน ⇒ `STALE` → releaseAt (ของแถว/ที่ส่งตอนสร้าง) ≤ now ⇒ `RELEASE_PASSED` (สร้าง·เพิ่ม·ลด · H12) → เพิ่ม: FULL/ไม่พอ ⇒ `SOLD_OUT {publicLeft}` · ไม่ OPEN/GUARANTEED ⇒ `SLOT_CLOSED` · ลดต่ำกว่า used+held+rtp ⇒ `STATE_CONFLICT BELOW_USED` · releaseAt ของแถวใหม่ = min(ที่ส่ง, startsAt)
- `grantFromBlockInTx(tx, ctx, {departureId, agentAccountId, qtyWanted, releaseAt, blockId})` → `{ok:true, value:{allotmentId: string|null, granted, wanted, existed}}` · ข้าม (allotmentId null · ไม่มีแถว) เมื่อ releaseAt ≤ now หรือรอบไม่ OPEN/GUARANTEED
- `releaseAllotmentsInTx(tx, ctx, {departureId, allotmentIds?, mode})` → `{ok:true, value:{released:[{allotmentId, agentAccountId, qty}], reserved}}` (released รวมแถวที่คืน 0 ด้วย · event เฉพาะ qty > 0 · H8) · reserved ของรอบ < Σ ⇒ `STATE_CONFLICT {reason: INTEGRITY}` (ไม่ติด incident — ดูข้อเบี่ยง 3)
- `pullAllotmentForCounterInTx(tx, ctx, {departureId, allotmentId, qty ≥ 1})` → `{ok:true, value:{reserved, allotLeft}}` · ไม่ผ่าน ⇒ `SOLD_OUT {allotLeft}`
- `lockDeparturesInTx(tx, ctx, {departureIds 1–62})` → `{ok:true, value:{departureIds}}` · `lockProductForStopSellInTx(tx, ctx, {productId})` → `{ok:true, value:{productId}}` · ไม่พบ ⇒ NOT_FOUND
- ตัวอ่าน (H3 · นอก tx): `departureAllotmentsOf(ctx, {departureIds ≤ 62})` → array ตรง (แถว §5.3 · `releaseAt/releasedAt` เป็น ISO string) · `departuresForBlock(ctx, {unitId, productId, optionId?, from, to})` → array `{departureId, localDate, startsAt(ISO), status, hasAllotmentFor}` (ทุกสถานะ · ช่วง ≤ 400 วัน · unitId ≠ ctx ⇒ NOT_FOUND) · ปฏิเสธ = คืนวัตถุ `Failure` (ไม่ throw)
- `agentAccountAdmits({status, unitIds}, unitId)` (capacity-core) · `releaseAtOf(tz, localDate, daysBefore, startsAt)` (capacity-core · **ส่งออกทาง facade ด้วย** เพราะ agency ต้องคำนวณ releaseAt — ดูข้อเบี่ยง 1)
- `runReleaseAllotments(now, {tenantIds?, signal?, deadline?})` → `{released, departures, more, failed: CapacityJobFailure[]}` (H4)
**primitive ภายใน (H7 · ส่งออกระดับไฟล์ ไม่ผ่าน index.ts)**
- `convertCoreTx(tx, g, c, holdId, capKey, forBookingId?, allowAllot = false)` (capacity.ts) — g = `gateOfTx` · c = `parseCtx(...).c` · allowAllot ⇒ 1b ล็อกโควตาของ hold ก่อน CAS แล้ว (3e′) held − qa, used + qa
- `returnAllotSeatsInTx(tx, ctx, {departureId, allotmentId, qty, returnToQuota: boolean})` (quota.ts) → `{ok:true, value:{departureId, capacity, sold, held, reserved, status}}` · returnToQuota = X25 ที่ผู้เรียกอ่านจาก snapshot `agency.booking` ของการจอง · 5b เมื่อ returnToQuota ∧ ยังไม่คืน · อื่น 5c
- `splitAgentQty(n, allotLeft, freeSale)` → `{nAllot, nPublic} | null` (capacity-core) — a2 ใช้
- quota.ts ส่งออกระดับไฟล์ให้ capacity.ts/jobs.ts/departures.ts/departure-desk.ts: `lockAllotsOfHoldsTx` `releaseHeldSeatsTx` `convertAllotTx` `settleRequestsTx` `releaseAllotmentsCoreTx` `releaseDepartureQuotaTx` `quotaOnlyOf`
**บริการร้าน agency (§5.4 · `(ctx {tenantId, actorUserId}, input, opts?{now})` · ไม่ throw)** — รูปตาม rates.ts (`items` สำหรับรายการ)
- `listAllotmentBlocks` → `{ok, items: [{id, agentAccountId, productId, optionId, qtyPerSlot, releaseDaysBefore, requestFirst, freeSale, holdHours, validFrom, validTo, active, updatedAt, resolved: {freeSale|requestFirst|holdMinutes|requestHours|maxSeats|releaseDays: {value, source: "BLOCK"|"SETTING"}} | null}]}`
- `saveAllotmentBlock` → `{ok, id, replayed, applied: {created: number, partial: [{departureId, granted, wanted}], deferredAfter: ymd|null}}` (แก้ = ต้องส่ง expectedUpdatedAt ตรง ไม่งั้น STALE)
- `setDepartureAllotment` → `{ok, allotmentId, qty, reserved, publicLeft, replayed}` · `releaseAllotmentNow` → `{ok, releasedQty, replayed}` · `listDepartureAllotments` → `{ok, items: [แถว §5.3 + code + displayName]}` · `agentQuotaSummary` → `{ok, openAllotments, seats, departures}` · `listAgentStopSells` → `{ok, items}` · `createAgentStopSell` / `liftAgentStopSell` → `{ok, id, replayed}`
- AgencyFail (H5): รหัสใน AGENCY_ERROR_CODES เท่านั้น · STATE_CONFLICT STALE ⇒ `STALE` · STATE_CONFLICT อื่น ⇒ `BAD_STATE` reason = เหตุ (BELOW_USED · RELEASE_PASSED · ALLOTMENT_RELEASED) · SOLD_OUT/SLOT_CLOSED ⇒ `BAD_STATE` reason = รหัส trips · BLOCK_OVERLAP/ACCOUNT_NOT_ACTIVE/AGENT_NOT_IN_UNIT ⇒ `BAD_STATE` reason · SCOPE_REQUIRED/CHANNEL_NOT_AGENT/BAD_RANGE ⇒ `VALIDATION` reason · ไม่มี PRODUCT_NOT_FOUND
- `runMaterializeAllotments(now, {tenantIds?, signal?, deadline?})` (agency/entry.ts · ส่งออกทาง facade agency) → `{blocks, created, partial, more, failed: [{tenantId, blockId, code}]}`

## ข้อเบี่ยง / ข้อสงสัย (ให้ผู้คุม/ผู้ตรวจดู)
1. `releaseAtOf` + `agentAccountAdmits` ส่งออกทาง facade trips (H7 บอก primitive ไม่ผ่าน index) — agency ต้องใช้ทั้งสอง (คำนวณ releaseAt ตอนตั้งรายรอบ/สร้างจากแม่แบบ · กฎรับบัญชี) และ import ไฟล์ใน trips ตรงไม่ได้ (F2) · `splitAgentQty` ไม่ส่งออก
2. ตัวอ่านนอก tx สองตัวใน quota.ts ขอ client ของหน่วยจาก `capacity-service` ด้วย `await import("./capacity-service")` (หัวไฟล์จด) — ฟังก์ชัน *InTx ไม่แตะ connection ที่สอง
3. reserved ของรอบ < Σ ที่จะคืน ⇒ STATE_CONFLICT INTEGRITY **ไม่ติด incident** (ใบ §4.2 (6) ว่า "incident") — ถ้าติด incident ทุกครั้ง runTx จะลง ERROR+อีเมลทุก 15 นาทีต่อรอบที่ค้าง ขัด H9 "รายงานครั้งเดียวต่อ (แถว, วัน)" · งานคืนรายงานเองแบบ WARN (source trips.jobs · message `trips.releaseAllotments: …` · detail มีคีย์ `"<allotmentId>@<YYYY-MM-DD>"` ใช้กันซ้ำ) · ทางร้าน/ยกเลิกรอบเห็นผลเป็น STATE_CONFLICT ตรง ๆ
4. งานคืน: หน้า LIMIT 200 เลือก "รอบ" แล้วคืน **ทุกแถวของรอบ** ในธุรกรรมเดียว (DUE ทั้งรอบ · รอบ CANCELLED ⇒ NOW ทั้งรอบ · บัญชี CLOSED ⇒ NOW เฉพาะแถวนั้น — อ่านก่อน tx) แทนการส่งเฉพาะแถวในหน้า (แบบหลังทำให้แถวที่ไม่อยู่ในหน้าแรกของรอบนั้นค้างถึงรอบงานหน้าเพราะรอบเข้า skip — เจอจริงใน ST-16 รันแรก) · แถวที่รายงานล้ม = ทุกแถวที่ยังไม่คืนของรอบที่ล้ม (รวมแถวที่ยังไม่ถึงวันคืนของรอบนั้น)
5. agency อ่าน `AgentAllotment` ตรงผ่าน tenantDb (ORM อ่านอย่างเดียว) สองที่: `releaseAllotmentNow` (หา slotId/unitId ของแถว) · `agentQuotaSummary` (นับข้ามรอบของบัญชี) — §5.1 ว่า agency อ่านผ่าน facade trips แต่ facade §5.3 ไม่มีตัวอ่านตาม allotmentId/บัญชี · การเขียนทั้งหมดผ่าน trips · agency อ่าน `TripProduct/TripDeparture/TripOption` ด้วย SQL อ่านอย่างเดียวที่ผูก tenantId (ตาราง unit-scoped ใน tenantDb · แบบ rates.ts loadFacts)
6. ปล่อย hold (releaseLockedHold) ปิดคำขอ ⇒ CANCELLED เฉพาะ purpose AGENT_REQUEST (CAS PENDING) · ตัวกวาด ⇒ EXPIRED · ปฏิเสธ (REJECTED) = a2
7. ยกเลิกรอบแบบง่าย + ธง: ถ้า UPDATE ยกเลิกไม่ผ่านหลังคืนโควตาแล้ว ⇒ `abortTx` (rollback การคืน) · คืนโควตาโยน CapacityAbort (INTEGRITY) ใน inTx ของ departures.ts ⇒ cancelDeparture throw (ไม่แปลงรหัส · เกิดเฉพาะข้อมูลเพี้ยน)
8. รวมรอบ + ธง: `isMergeTarget` คิดที่ต้องการของต้นทางโดยไม่นับ reserved (โควตาคืน ไม่ย้าย)
9. setDepartureAllotment: เพิ่มให้บัญชีที่ไม่ผ่าน agentAccountAdmits ⇒ `BAD_STATE ACCOUNT_NOT_ACTIVE | AGENT_NOT_IN_UNIT` (ใบไม่ระบุ) · ลดได้ทุกสถานะบัญชี · N วันคืน = แม่แบบเปิดที่ครอบวัน (releaseDaysBefore ไม่ null) ?? A18
10. แม่แบบ: ช่วงซ้อนเทียบเฉพาะ optionId เดียวกัน (null = null) ตามใบ · บันทึกแม่แบบ active=false ⇒ ไม่สร้างทันที · ACCOUNT_NOT_ACTIVE เช็คเฉพาะ active=true · หยุดขายซ้ำ = มิติ (agentAccountId · productId · slotId · channel) เท่ากัน (ไม่เทียบ from/to)
11. T8 = null (ปิดสร้างล่วงหน้า) ⇒ งานสร้างโควตามองไปไม่เกิน 365 วัน (QUOTA_LIMITS.horizonFallbackDays)

## ข้อสอบที่ผู้สร้างเห็นว่าผิด (ไม่ได้แก้ · ให้ผู้เขียนข้อสอบ)
- **F-7 ฟิกซ์เจอร์ละเมิด I11 ของข้อสอบเอง**: `fxAllot(d, ACC.BP, 5, addMin(REL20, 3 * 24 * 60))` = releaseAt 21 มี.ค. 00:00 +07 > startsAt ของรอบ (20 มี.ค. 08:00 +07) ⇒ แถวนี้ค้างในร้าน A ⇒ `invOk` ทุกข้อหลังจากนั้น (F-9 R-* J-* D-* EX-* ST-* Z-2) แดงด้วย `I11 <id ของแถวนี้>` · ผู้สร้างรันสำเนาใน `scratchpad/a14b/qc-copy.mts` ที่เปลี่ยนเฉพาะค่านี้เป็น `addMin(REL20, 1 * 24 * 60)` (ยัง "ไม่ถึงวันคืน" ตอน DUE) ⇒ **97/97** · แนะนำแก้ที่ `scripts/qc-trips-a1.4a1.mts:671`

## ผลรันของผู้สร้าง (ฐานเลน l4 · หลังลง migration · commit e4875fd14)
- `qc-trips-a1.4a1` (ไฟล์จริง): **61/97** · notBuilt 0 · broken 0 · แดง 36 = **ทั้งหมดเป็น `I11 <แถวฟิกซ์เจอร์ของ F-7>`** (ข้อสอบผิด ดูข้างบน) — ไม่มีแดงจากเหตุอื่น · สำเนาที่แก้เฉพาะฟิกซ์เจอร์ F-7 (`scratchpad/a14b/qc-copy.mts`) = **97/97**
- `qc-trips-t0.4` 104/110 · แดง S-2 RS-4 RS-5 DL-3 (สี่ตัวห่อเลิกส่งออก · ORACLE-EDIT แถว 2 3 4) · CAP-7 (TripHold_agent_check · แถว 1) · S-14 (ไฟล์ของเลน a14 · แถว 11)
- `qc-trips-a1.3` 118/121 · แดง S-6 S-7 S-9 (ขอบเขตไฟล์ trips/agency ของเลน · แถว 10 11)
- `qc-trips-a1.1` 112/125 · แดง M-1 (แถว 8) · C-6 C-10 C-11 C-14 U-7 X1-1 X1-3 (valid AgentAllotment ไม่มี releaseAt · แถว 7) · S-9 S-10 S-11 (แถว 11) · G-1 (t0.1 C-1 · แถว 6) · G-2 (p0.1 C-9 · checkLits ไม่เรียง · แถว 13)
- typecheck (ครั้งเดียว): 4 error (allotment.ts ×2 ชนิด · departure-desk.ts ×2 `CancelFail` ไม่เข้า `DecideBelowMinResult` เพราะช่อง details) — แก้แล้วก่อน commit e4875fd14 (รวมอยู่ใน commit นั้น) **ยังไม่ได้รัน typecheck ซ้ำ** (กติกา: ครั้งเดียว) · fitness 54/54
