import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "คู่มือนักพัฒนา — Lekaa API",
  description: "REST API สำหรับดึงข้อมูลร้านของคุณจากเลขาแบบอ่านอย่างเดียว",
};

const BASE = "https://shark.in.th";

type Endpoint = {
  method: string;
  path: string;
  desc: string;
  sample: string;
};

const ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: "/api/v1/me",
    desc: "ข้อมูลร้านของคีย์ที่ใช้เรียก (id, ชื่อ, slug)",
    sample: `{ "tenant": { "id": "clx...", "name": "ร้านของฉัน", "slug": "my-shop" } }`,
  },
  {
    method: "GET",
    path: "/api/v1/customers?take=50",
    desc: "รายชื่อสมาชิกในระบบสมาชิกของร้าน (สูงสุด take รายการ, ค่าเริ่มต้น 50, สูงสุด 200)",
    sample: `{ "data": [ { "id": "clx...", "name": "สมชาย", "phone": "0812223333", "tier": "MEMBER" } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/inventory/items?take=50",
    desc: "รายการสินค้าคงคลัง (ถ้าร้านยังไม่เปิดระบบคลัง จะได้ data ว่าง)",
    sample: `{ "data": [ { "id": "clx...", "sku": "A001", "name": "สินค้า", "onHand": 12 } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/shop/orders?take=50",
    desc: "คำสั่งซื้อร้านค้าออนไลน์ทุกกิจการของร้าน เรียงจากใหม่ไปเก่า",
    sample: `{ "data": [ { "id": "clx...", "code": "SO-0001", "status": "PAID", "totalSatang": 25000 } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/sales?take=50",
    desc: "รายการขาย POS ที่ชำระแล้ว (PAID) ทุกระบบ POS ของร้าน เรียงจากใหม่ไปเก่า",
    sample: `{ "data": [ { "id": "clx...", "receiptNo": "R-0001", "grandTotalSatang": 12000, "status": "PAID", "createdAt": "2026-07-18T..." } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/appointments?take=50",
    desc: "รายการนัดหมายทุกกิจการของร้าน เรียงจากเวลานัดล่าสุดไปเก่า",
    sample: `{ "data": [ { "id": "clx...", "customerName": "สมชาย", "customerPhone": "0812223333", "startAt": "2026-07-18T...", "status": "CONFIRMED", "serviceName": "ตัดผม" } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/reservations?take=50",
    desc: "รายการจองห้องพักทุกกิจการของร้าน เรียงจากวันเช็คอินล่าสุดไปเก่า",
    sample: `{ "data": [ { "id": "clx...", "code": "HR-2607-0001", "guestName": "สมหญิง", "checkInDate": "2026-07-20", "checkOutDate": "2026-07-22", "status": "BOOKED", "roomTypeName": "Deluxe Sea View" } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/tickets/orders?take=50",
    desc: "คำสั่งซื้อตั๋วเข้างานทุกกิจการของร้าน เรียงจากใหม่ไปเก่า",
    sample: `{ "data": [ { "id": "clx...", "orderNo": "TO-250718-0001", "status": "PAID", "totalSatang": 50000, "createdAt": "2026-07-18T..." } ] }`,
  },
  {
    method: "GET",
    path: "/api/v1/queue/tickets?date=2026-07-18&take=50",
    desc: "บัตรคิวตามวัน (ไม่ระบุ date จะใช้วันนี้ตามเวลาไทย) ทุกกิจการของร้าน",
    sample: `{ "data": [ { "id": "clx...", "number": "A012", "status": "WAITING", "businessDate": "2026-07-18", "issuedAt": "2026-07-18T..." } ], "date": "2026-07-18" }`,
  },
];

const codeBox = "block overflow-x-auto rounded-lg bg-neutral-900 p-3 text-xs text-neutral-100";

export default function DevelopersPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">คู่มือนักพัฒนา — Lekaa API</h1>
        <p className="text-sm text-neutral-600">
          REST API สำหรับดึงข้อมูลร้านของคุณจากเลขาแบบ <strong>อ่านอย่างเดียว</strong> (read-only)
          เหมาะสำหรับเชื่อมกับระบบบัญชี เว็บไซต์ หรือแอปภายในองค์กร ข้อมูลทุกอย่างเป็น JSON
        </p>
      </header>

      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-lg font-semibold">Accounting API — เชื่อมโมดูลบัญชี (อ่าน+เขียนได้)</h2>
        <p className="text-sm text-neutral-700">
          ถ้าร้านของคุณเปิดใช้โมดูลบัญชี มี API แยกต่างหากที่ทำได้มากกว่าอ่านอย่างเดียว: สร้าง/ออกเอกสาร
          บันทึกรับ-จ่ายเงิน จัดการผู้ติดต่อ/สินค้า อ่านผังบัญชี/งบการเงิน กระทบยอดธนาคาร ไปจนถึงรับ
          webhook เมื่อมีการเปลี่ยนแปลง คีย์ของโมดูลนี้มี <strong>scope</strong> ของตัวเอง (ทำได้ไม่เกิน
          สิทธิ์ที่ติ๊กไว้ตอนสร้างคีย์ที่หน้าตั้งค่าบัญชี) — คนละชุดจากคีย์แพลตฟอร์มด้านล่างนี้
        </p>
        <p className="text-sm">
          <a className="font-medium text-emerald-700 underline" href="/developers/account">
            อ่านคู่มือ Accounting API ฉบับเต็ม (/developers/account)
          </a>
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-lg font-semibold">Task Board API — เชื่อมโมดูลบอร์ดงาน (อ่าน+เขียนได้)</h2>
        <p className="text-sm text-neutral-700">
          ถ้าร้านของคุณเปิดใช้โมดูลบอร์ดงาน (Kanban) มี API แยกต่างหากที่ทำได้มากกว่าอ่านอย่างเดียว: สร้างบอร์ด/คอลัมน์
          สร้าง-แก้-ย้าย-ปิดการ์ดงาน มอบหมายงาน ติดป้าย เช็คลิสต์ ความเห็น ไฟล์แนบ ค้นหาการ์ดข้ามบอร์ด เปิดกล่อง
          “งานของฉัน” ไปจนถึงรับ webhook เมื่อการ์ดถูกย้ายหรือเลยกำหนดส่ง คีย์ของโมดูลนี้มี <strong>scope</strong>{" "}
          ของตัวเอง (เลือกได้ 3 ชุด: อ่านอย่างเดียว / ทำงานกับการ์ด / ผู้ดูแล ที่หน้าบอร์ดงาน › ตั้งค่า › API) —
          คนละชุดจากคีย์แพลตฟอร์มด้านล่างนี้
        </p>
        <p className="text-sm">
          <a className="font-medium text-emerald-700 underline" href="/developers/kanban">
            อ่านคู่มือ Task Board API ฉบับเต็ม (/developers/kanban)
          </a>
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-lg font-semibold">Member API — เชื่อมระบบสมาชิก (อ่าน+เขียนได้)</h2>
        <p className="text-sm text-neutral-700">
          ถ้าร้านของคุณเปิดใช้ระบบสมาชิก มี API แยกต่างหากที่ทำได้มากกว่าอ่านอย่างเดียว: ค้นหา/สมัคร/แก้ข้อมูลสมาชิก
          พร้อมฟิลด์ที่ร้านสร้างเอง บันทึกความยินยอมรายช่องทาง ผูกบัญชีไลน์/วอทส์แอปเข้ากับสมาชิก หาและรวมคนซ้ำ
          ดูรายงานว่าลูกค้ามาจากช่องทางไหน ไปจนถึงระดับสมาชิกและกฎเลื่อนระดับ และรับ webhook เมื่อสมาชิกเปลี่ยนแปลง
          คีย์ของโมดูลนี้มี <strong>scope</strong> ของตัวเอง (เลือกได้ 3 ชุด: อ่านอย่างเดียว / งานหน้าร้าน / ผู้ดูแล
          ที่หน้าสมาชิก › ตั้งค่า › API) — และ <strong>ชุดอ่านกับชุดหน้าร้านไม่เห็นข้อมูลอ่อนไหวของลูกค้าเลย</strong>
        </p>
        <p className="text-sm">
          <a className="font-medium text-emerald-700 underline" href="/developers/member">
            อ่านคู่มือ Member API ฉบับเต็ม (/developers/member)
          </a>
        </p>
      </section>

      {/* POS P2.13 ▸ ลิงก์คู่มือ API ระบบขายหน้าร้าน (/developers/pos) ◂ */}
      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-lg font-semibold">POS API — เชื่อมระบบขายหน้าร้าน (อ่าน+เขียนได้)</h2>
        <p className="text-sm text-neutral-700">
          ถ้าร้านของคุณเปิดใช้ระบบขายหน้าร้าน (POS) มี API แยกต่างหากที่ขายได้จริงด้วยราคาเดียวกับหน้าขาย: คิดราคาตะกร้า ขาย ตัดสต็อก ลงบัญชี
          ออกใบเสร็จ คืนเงิน ยกเลิกบิล รับออเดอร์จากแอปหรือแพลตฟอร์มเดลิเวอรี แจ้งของหมด และดึงรายงานทุกชนิด (ส่งออก CSV ได้) คีย์ของโมดูลนี้มี{" "}
          <strong>scope</strong> ของตัวเอง (เลือกได้ 3 ชุด: อ่านอย่างเดียว / งานหน้าเคาน์เตอร์ / ผู้ดูแล ที่หน้าขาย › ตั้งค่า › การเชื่อมต่อระบบเลขา)
        </p>
        <p className="text-sm">
          <a className="font-medium text-emerald-700 underline" href="/developers/pos">
            อ่านคู่มือ POS API ฉบับเต็ม (/developers/pos)
          </a>
        </p>
      </section>

      {/* HR H4.8 ▸ ลิงก์คู่มือ API ระบบงานบุคคล (/developers/hr.md) ◂ */}
      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <h2 className="text-lg font-semibold">HR API — อ่านข้อมูลงานบุคคล (อ่านเป็นหลัก + ยื่นใบลา)</h2>
        <p className="text-sm text-neutral-700">
          ถ้าร้านของคุณเปิดใช้ระบบงานบุคคล มี API แยกต่างหากสำหรับอ่านรายชื่อพนักงาน ตารางกะที่ประกาศแล้ว การมาทำงาน ใบลา และยอดวันลา
          และยื่นใบลาแทนพนักงาน (รออนุมัติตามปกติเสมอ) — ไม่มีเลขบัตร ที่อยู่ บัญชีธนาคาร เบอร์โทร PIN หรือรูปเลย คีย์ออกได้เฉพาะเจ้าของร้าน
          (งานบุคคล › ตั้งค่า › คีย์ API) และคีย์ที่อ่านสลิป/รายงานเงินเดือนได้ต้องยืนยันว่าข้อมูลเงินเดือนจะออกจากระบบ
        </p>
        <p className="text-sm">
          <a className="font-medium text-emerald-700 underline" href="/developers/hr.md">
            อ่านคู่มือ HR API ฉบับเต็ม (/developers/hr.md)
          </a>
        </p>
      </section>

      {/* รอบแก้ MCP (C5) ▸ ปลายทาง MCP ของผู้ช่วย AI ภายนอก (/api/v1/mcp · docs/api/MCP.md) ◂ */}
      <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4" data-testid="developers-mcp">
        <h2 className="text-lg font-semibold">Leka MCP — ต่อผู้ช่วย AI ของคุณเอง (Claude · ChatGPT · ผู้ช่วยที่รองรับ MCP)</h2>
        <p className="text-sm text-neutral-700">
          ปลายทาง <code>POST /api/v1/mcp</code> (Model Context Protocol แบบ HTTP) ให้ผู้ช่วย AI ที่คุณใช้อยู่เรียกเครื่องมือของเลขาด้วยคีย์ API ของร้าน
          เปิดใช้ต่อคีย์ที่เมนู <a href="/app/settings/api" className="font-semibold underline">ตั้งค่า → API สำหรับนักพัฒนา → ผู้ช่วย AI ภายนอก (MCP)</a> (หน้านั้นมีที่อยู่ปลายทางและคำสั่งให้คัดลอก)
          คีย์ของระบบบัญชี สมาชิก CRM บอร์ดงาน และขายหน้าร้านเปิดได้ที่เดียวกัน และเห็นเฉพาะเครื่องมือของระบบตัวเอง
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-neutral-700">
          <li>เครื่องมืออ่านตอบทันที · อะไรที่จะเปลี่ยนข้อมูลกลายเป็น <strong>ข้อเสนอ</strong> ให้เจ้าของร้านเปิดแอปเลขา ไปที่กล่องรออนุมัติ แล้วกดอนุมัติ — หมดอายุใน 24 ชั่วโมง</li>
          <li>ผู้ช่วยแจ้งปัญหาหรือขอฟีเจอร์ถึงทีมเลขาได้เอง (<code>leka_report_problem</code> · <code>leka_request_feature</code>) และได้เลขเรื่องกลับมา</li>
          <li>ทุกการเรียกถูกบันทึกโดยปิดบังข้อมูลส่วนบุคคล · ปิด MCP หรือเพิกถอนคีย์ได้ทุกเมื่อ</li>
        </ul>
        {/* Leka MCP phase 2 ▸ เชื่อมแบบเข้าสู่ระบบ (OAuth 2.1) — docs/api/MCP.md §9 ◂ */}
        <h3 className="text-base font-semibold" data-testid="developers-mcp-oauth">เชื่อมแบบเข้าสู่ระบบ (OAuth) — ไม่ต้องใช้คีย์</h3>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-neutral-700">
          <li>
            Claude (claude.ai · แอปบนคอมพิวเตอร์ · มือถือ): ตั้งค่า › Connectors › Add custom connector แล้ววางที่อยู่ <code>/api/v1/mcp</code> ของร้าน (ดูที่หน้าตั้งค่า API) → เข้าสู่ระบบเลขา → เลือกร้าน → อนุญาต ·
            Claude Code: <code>claude mcp add --transport http leka &lt;ที่อยู่&gt;/api/v1/mcp</code> แล้ว <code>/mcp</code>
          </li>
          <li>ผู้ช่วยทำงานในนามคนที่เชื่อม ด้วยสิทธิ์เท่าที่คนนั้นมีในร้านนั้นเท่านั้น · ข้อเสนอเป็นของคนนั้น กดอนุมัติเองในแอปเลขา (กล่องรออนุมัติ) · ตัดการเชื่อมได้ที่ ตั้งค่า › API สำหรับนักพัฒนา › แอปที่เชื่อมไว้</li>
          <li>
            สำหรับนักพัฒนาลูกข่าย: เมทาดาทาที่ <code>/.well-known/oauth-protected-resource/api/v1/mcp</code> และ <code>/.well-known/oauth-authorization-server</code> ·
            authorization code + PKCE S256 บังคับ · ต้องส่ง <code>resource</code> (RFC 8707) · ลงทะเบียนเอง (DCR · <code>/api/oauth/register</code>) หรือใช้ Client ID Metadata Document ·
            redirect เป็น https หรือ loopback (ไม่สนพอร์ต) · ขอบเขต <code>leka:read</code> / <code>leka:propose</code> · access 1 ชั่วโมง · refresh 60 วัน หมุนทุกครั้ง
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">1. การยืนยันตัวตน (Authentication)</h2>
        <p className="text-sm text-neutral-700">
          ทุกคำขอต้องแนบ API key ในส่วนหัว <code>Authorization</code> แบบ Bearer token
          สร้างคีย์ได้ที่เมนู <strong>ตั้งค่า → API สำหรับนักพัฒนา</strong> ในแอป
          คีย์จะขึ้นต้นด้วย <code>shark_</code> และแสดงให้เห็นเพียงครั้งเดียวตอนสร้าง —
          หากทำหาย ให้เพิกถอนแล้วสร้างใหม่
        </p>
        <pre className={codeBox}>
          <code>{`Authorization: Bearer shark_xxxxxxxxxxxxxxxxxxxxxxxxxxxx`}</code>
        </pre>
        <p className="text-sm text-neutral-700">
          ถ้าไม่แนบคีย์ หรือคีย์ผิด/ถูกเพิกถอน จะได้สถานะ <code>401</code> พร้อม JSON{" "}
          <code>{`{ "error": "..." }`}</code>
        </p>
        <p className="text-sm text-neutral-700">
          endpoint ในหน้านี้ แชทโหมดเซิร์ฟเวอร์ (<code>/api/v1/chat/*</code>) และเครื่องมือ AI ที่ไม่ใช่ของระบบบัญชี บอร์ดงาน สมาชิก หรือ CRM
          ใช้ได้กับคีย์จากเมนูนี้เท่านั้น — คีย์ที่ออกจากหน้าตั้งค่าของแต่ละระบบ (มีขอบเขตสิทธิ์หรือผูกระบบไว้) จะได้สถานะ{" "}
          <code>403</code> พร้อม <code>{`"code": "key_not_general"`}</code>
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">2. ขีดจำกัดการเรียก (Rate limit)</h2>
        <p className="text-sm text-neutral-700">
          แต่ละคีย์เรียกได้สูงสุด <strong>60 ครั้งต่อนาที</strong> หากเกินจะได้สถานะ{" "}
          <code>429</code> พร้อมส่วนหัว <code>Retry-After</code> (จำนวนวินาทีที่ควรรอก่อนลองใหม่)
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">3. ตัวอย่างการเรียก (curl)</h2>
        <pre className={codeBox}>
          <code>{`curl -H "Authorization: Bearer shark_xxxxxxxxxxxx" \\
  ${BASE}/api/v1/me`}</code>
        </pre>
        <p className="text-sm text-neutral-700">ตัวอย่างดึงรายชื่อสมาชิก 20 รายการแรก:</p>
        <pre className={codeBox}>
          <code>{`curl -H "Authorization: Bearer shark_xxxxxxxxxxxx" \\
  "${BASE}/api/v1/customers?take=20"`}</code>
        </pre>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">4. รายการ Endpoint</h2>
        {ENDPOINTS.map((e) => (
          <div key={e.path} className="flex flex-col gap-2 rounded-lg border p-4">
            <div className="flex items-center gap-2">
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                {e.method}
              </span>
              <code className="text-sm font-medium">{e.path}</code>
            </div>
            <p className="text-sm text-neutral-700">{e.desc}</p>
            <details className="text-sm">
              <summary className="cursor-pointer text-neutral-600">ตัวอย่างผลลัพธ์</summary>
              <pre className={`${codeBox} mt-2`}>
                <code>{e.sample}</code>
              </pre>
            </details>
            <pre className={codeBox}>
              <code>{`curl -H "Authorization: Bearer shark_xxxxxxxxxxxx" \\
  "${BASE}${e.path}"`}</code>
            </pre>
          </div>
        ))}
      </section>

      <footer className="border-t pt-4 text-xs text-neutral-500">
        API เวอร์ชัน v1 · อ่านอย่างเดียว · ข้อมูลทั้งหมดจำกัดเฉพาะร้านที่เป็นเจ้าของคีย์
      </footer>
    </main>
  );
}
