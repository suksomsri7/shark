// qc-fake-bunny.cjs — ที่เก็บไฟล์จำลองของชุดตรวจ (RUN TRIPS K1.3 b2) · โหลดด้วย NODE_OPTIONS=--require ก่อน `next start` หรือ require จากชุดตรวจ
// 🔴 .env.qc-trips มีค่า SHARK_BUNNY_* ที่ใช้งานได้ ⇒ เซิร์ฟเวอร์ QC ที่ไม่มีไฟล์นี้อัปรูปขึ้นที่เก็บจริง · ไฟล์นี้ทับค่าทั้งสามและดัก fetch ไป bunny ทุกโฮสต์
// วัตถุเก็บเป็นไฟล์ใต้ QC_FAKE_BUNNY_DIR (ค่าเริ่ม /tmp/qc-fake-bunny) ใช้ร่วมระหว่างเซิร์ฟเวอร์กับชุดตรวจ · `pid-<pid>` = เครื่องหมายว่าโปรเซสนี้ใช้ที่เก็บจำลอง
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs"), path = require("node:path"), { createHash } = require("node:crypto");
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") throw new Error("qc-fake-bunny: ห้ามใช้ใน production");
const DIR = process.env.QC_FAKE_BUNNY_DIR || "/tmp/qc-fake-bunny";
fs.mkdirSync(DIR, { recursive: true });
process.env.SHARK_BUNNY_ZONE = "qcfake"; process.env.SHARK_BUNNY_KEY = "qcfake"; process.env.SHARK_BUNNY_CDN = "https://qcfake.invalid";
delete process.env.BUNNY_ACCOUNT_KEY;
fs.writeFileSync(path.join(DIR, `pid-${process.pid}`), "");
process.on("exit", () => { try { fs.unlinkSync(path.join(DIR, `pid-${process.pid}`)); } catch { /* */ } });
const real = globalThis.fetch;
if (!real.__qcFakeBunny) {
  const fake = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (!/(^|\.)(bunnycdn\.com|b-cdn\.net|bunny\.net)$/.test(url.hostname)) return real(input, init);
    const f = path.join(DIR, `obj-${createHash("sha256").update(url.pathname).digest("hex")}`);
    const method = String(init?.method ?? input.method ?? "GET").toUpperCase();
    if (method === "PUT") { fs.writeFileSync(f, Buffer.from(await new Response(init?.body).arrayBuffer())); return new Response("{}", { status: 201 }); }
    if (method === "DELETE") { fs.rmSync(f, { force: true }); return new Response("{}", { status: 200 }); }
    if (method === "GET" && fs.existsSync(f)) return new Response(fs.readFileSync(f), { status: 200 });
    return new Response(null, { status: 404 });
  };
  fake.__qcFakeBunny = true;
  globalThis.fetch = fake;
}
module.exports = { DIR };
