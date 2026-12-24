// ถ่ายภาพจอบอร์ดงาน native (K4) บน Expo web — แบบเดียวกับ shoot-cal.mjs · mock คำขอ shark.in.th ทั้งหมดในเบราว์เซอร์
// ใช้ (จากรากรีโป):
//   ISO_MEM=8G bash scripts/iso.sh env QC_PREPARE=1 node apps/mobile/qc/shoot-kanban-k4.mjs            (export --dev + ถ่ายทุกภาพ)
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=board-th-light node apps/mobile/qc/shoot-kanban-k4.mjs
// ตัวแปร: QC_COPY (ปริยาย /root/qc-shark-mobile-k4) · QC_OUT (ปริยาย <repo>/.qc-shots/native-kanban/k4) · QC_PORT (4741) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_MOBILE = resolve(HERE, "..");
const OUT = resolve(process.env.QC_OUT ?? join(REPO_MOBILE, "../../.qc-shots/native-kanban/k4"));
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-k4";
const BASE_MODULES = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
const PORT = Number(process.env.QC_PORT ?? 4741);
const NOW = "2024-12-24T09:00:00+07:00"; // วันในภาพแบบ: พฤ. 26 ธ.ค. / ส. 28 ธ.ค. = ปฏิทิน 2024
mkdirSync(OUT, { recursive: true });

// ───────── ข้อมูล mock (ชุดเดียวกับภาพแบบ) ─────────
const D = (s) => new Date(s).toISOString();
const card = (id, columnId, title, o = {}) => ({ id, columnId, title, description: null, dueAt: o.due ? D(o.due) : null, completedAt: o.done ? D(o.done) : null, labels: o.l ?? [], assigneeUserId: o.u ?? null });
const PEOPLE = [{ userId: "u1", name: "ธนา" }, { userId: "u2", name: "สมชาย" }, { userId: "u3", name: "ปราณี" }];
const LABELS = [{ name: "ด่วน", color: "AMBER" }, { name: "เอกสาร", color: "BLUE" }, { name: "งานขาย", color: "GREEN" }, { name: "ทีมงาน", color: "PURPLE" }, { name: "ลูกค้า", color: "BLUE" }, { name: "ซ่อม", color: "SLATE" }];
const col = (id, name, cards, isDoneColumn = false) => ({ id, name, isDoneColumn, cards });
function filler(prefix, columnId, n, from, titles, done) {
  return Array.from({ length: n }, (_, i) => card(`${prefix}${from + i}`, columnId, titles[i % titles.length] + (i >= titles.length ? ` (${i + 1})` : ""), done ? { done: "2024-12-22T10:00:00+07:00", u: ["u1", "u2", "u3"][i % 3] } : { u: ["u1", "u2", "u3"][i % 3] }));
}
const INBOX = (n) => filler("i", "k1", n, 1, ["ลูกค้าถามคอร์ส Open Water รอบเดือนหน้า", "แจ้งซ่อมไฟใต้น้ำ ห้องล้างอุปกรณ์", "สอบถามราคาเช่าอุปกรณ์รายสัปดาห์", "ลูกค้าขอเลื่อนวันดำน้ำ", "ตอบแชตเพจเรื่องโปรโมชัน"]);
const TODO5 = [
  card("r1", "k2", "เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า", { due: "2024-12-24T18:00:00+07:00", l: ["ด่วน"], u: "u1" }),
  card("r2", "k2", "ต่อทะเบียนเรือ Sea Fox", { due: "2024-12-21T20:00:00+07:00", l: ["เอกสาร"], u: "u2" }),
  card("r3", "k2", "เช็กสต็อกตะกั่วและชุดเว็ตสูท ไซซ์ M", { due: "2024-12-28T12:00:00+07:00", u: "u3" }),
  card("r4", "k2", "ทำใบเสนอราคาทริป 3 วัน 2 คืน", { due: "2024-12-26T12:00:00+07:00", l: ["งานขาย"], u: "u1" }),
  card("r5", "k2", "อบรมพนักงานใหม่ 2 คน เรื่องระบบขายหน้าร้าน", { l: ["ทีมงาน"], u: "u3" }),
];
const DOING = [
  card("d1", "k3", "ตอบลูกค้าเรื่องคอร์ส Open Water", { due: "2024-12-24T23:59:00+07:00", u: "u1" }),
  card("d2", "k3", "ถ่ายรูปเรือใหม่ลงเพจ", { due: "2024-12-27T12:00:00+07:00", u: "u3" }),
  card("d3", "k3", "อบรมพนักงานใหม่ 2 คน", { l: ["ทีมงาน"], u: "u3" }),
];
const DONE = (n) => [
  card("x1", "k4", "เช็กวันว่างเรือ Sea Fox", { done: "2024-12-22T10:00:00+07:00", u: "u1" }),
  card("x2", "k4", "ส่งชุดเว็ตสูทไปซ่อม", { done: "2024-12-21T10:00:00+07:00", u: "u2" }),
  ...filler("x", "k4", n - 2, 3, ["สั่งซื้อสายยางใหม่", "ล้างอุปกรณ์หลังทริป", "ปิดบิลลูกค้ากลุ่มเช้า"], true),
];
const BOARDS = {
  b1: (role = "ADMIN") => ({ id: "b1", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 26, starred: true, role, columns: [col("k1", "งานเข้า", INBOX(5)), col("k2", "รอทำ", [...TODO5, card("r6", "k2", "จองรถรับส่งลูกค้ากลุ่มวันเสาร์", { u: "u2" })]), col("k3", "กำลังทำ", DOING), col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  // ชุดของแท็บเล็ต: จำนวนตามหัวคอลัมน์ในแบบ TabBoard (2/4/3/12)
  b2: () => ({ id: "b2", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 21, starred: true, role: "ADMIN", columns: [
    col("k1", "งานเข้า", [card("i1", "k1", "ลูกค้าถามคอร์ส Open Water รอบเดือนหน้า", { l: ["ลูกค้า"], u: "u3" }), card("i2", "k1", "แจ้งซ่อมไฟใต้น้ำ ห้องล้างอุปกรณ์", { l: ["ซ่อม"], u: "u2" })]),
    col("k2", "รอทำ", [TODO5[0], TODO5[1], card("r3", "k2", "เช็กสต็อกตะกั่วและชุดเว็ตสูท", { due: "2024-12-28T12:00:00+07:00", u: "u3" }), card("r4", "k2", "ทำใบเสนอราคาทริป 3 วัน 2 คืน", { due: "2024-12-26T12:00:00+07:00", u: "u1" })]),
    col("k3", "กำลังทำ", [card("d1", "k3", "ตอบลูกค้าเรื่องคอร์ส Open Water", { due: "2024-12-24T23:59:00+07:00", u: "u1" }), card("d2", "k3", "ถ่ายรูปเรือใหม่ลงเพจ", { due: "2024-12-27T12:00:00+07:00", u: "u3" }), DOING[2]]),
    col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  b3: () => ({ id: "b3", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 14, starred: true, role: "ADMIN", columns: [col("k1", "งานเข้า", INBOX(5)), col("k2", "รอทำ", []), col("k3", "กำลังทำ", DOING), col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  b5: () => BOARDS.b1("VIEWER"),
};
const BOARD_LIST = [
  { id: "b1", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 26, starred: true },
  { id: "b6", name: "งานขาย", unitId: null, cardCount: 9, starred: true },
  { id: "b7", name: "ซ่อมบำรุงเรือ", unitId: null, cardCount: 6, starred: false },
  { id: "b8", name: "อบรมพนักงานใหม่", unitId: null, cardCount: 3, starred: false },
  { id: "b9", name: "งานร้าน กะตะ", unitId: null, cardCount: 8, starred: false },
  { id: "b10", name: "การตลาดและคอนเทนต์", unitId: null, cardCount: 11, starred: false },
];
const SYSTEMS = { items: [{ key: "s-kb1", kind: "system", code: "KANBAN", href: "/app/sys/kb1", label: "บอร์ดงาน", badge: 0 }] };
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };

// ───────── จอที่ถ่าย ─────────
// mock: {move|create: "403" | "hang" | "end"} = ให้คำสั่งนั้นถูกปฏิเสธ / เงียบไม่ตอบ / วางไว้ท้ายคอลัมน์ · expect: ข้อความที่ต้องมีบนจอ · posts: จำนวน POST ที่ต้องยิง
// steps: {type:[testID,text]} {drag:[testID,dx,dy]} = ลากจริงด้วยเมาส์ {drag:[...],resize:{w,h}} = เปลี่ยนขนาดจอระหว่างยก {gone:testID}
// steps: {wait} {tap} {hold:[testID,ms]} {sleep} {end:testID = เลื่อนรายการลงสุดด้วยล้อเมาส์}
const P = { w: 390, h: 844 }, T = { w: 1180, h: 820 };
const B1 = "/kanban/b/b1?sys=kb1&col=1";
const SHOTS = [
  { name: "boards-th-light", route: "/kanban", steps: [{ wait: "kanban.boards.open.b1" }] },
  { name: "board-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-th-dark", route: B1, dark: true, steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-en-light", route: B1, lang: "en", steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "drag-th-light", route: B1 + "&demoDrag=1&demoOver=2", steps: [{ wait: "kanban.board.lifted" }, { sleep: 1500 }] },
  { name: "move-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "add-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { wait: "kanban.add.title" }, { sleep: 600 }] },
  { name: "undo-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "empty-th-light", route: "/kanban/b/b3?sys=kb1&col=1", steps: [{ wait: "kanban.board.column.1" }, { sleep: 800 }] },
  { name: "error-th-light", route: "/kanban/b/b4?sys=kb1&col=1", steps: [{ wait: "kanban.board.load-error" }] },
  { name: "viewer-th-light", route: "/kanban/b/b5?sys=kb1&col=1", steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-end-th-light", route: "/kanban/b/b1?sys=kb1&col=3", steps: [{ wait: "kanban.board.card.x1" }, { sleep: 800 }, { end: "kanban.board.column.3" }] },
  { name: "tab-end-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.x1" }, { sleep: 800 }, { end: "kanban.board.column.3" }] },
  { name: "tab-move-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "tab-undo-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "tab-board-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }] },
  { name: "tab-board-th-dark", route: "/kanban/b/b2?sys=kb1", tab: true, dark: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }] },
  { name: "tab-drag-th-light", route: "/kanban/b/b2?sys=kb1&demoDrag=1&demoOver=2", tab: true, steps: [{ wait: "kanban.board.lifted" }, { sleep: 1500 }] },
  // ── รอบแก้ตามผู้ตรวจ ──
  { name: "tap-move-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "added-th-light", route: B1, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย “รอทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }, { end: "kanban.board.column.1" }] },
  { name: "tab-add-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { wait: "kanban.add.column.0" }, { sleep: 600 }] },
  { name: "tab-added-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย “กำลังทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { tap: "kanban.add.column.2" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }] },
  { name: "denied-th-light", route: B1, mock: { move: "403" }, posts: 1, expect: "คุณยังไม่มีสิทธิ์ย้ายการ์ดในบอร์ดนี้", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.error" }, { sleep: 400 }, { tap: "kanban.board.card.r2" }, { gone: "kanban.move.sheet" }] },
  { name: "denied-add-th-light", route: B1, mock: { create: "403" }, posts: 1, expect: "คุณยังไม่มีสิทธิ์เพิ่มการ์ดในบอร์ดนี้", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { wait: "kanban.board.error" }, { gone: "kanban.board.add" }, { sleep: 300 }] },
  { name: "timeout-move-th-light", route: B1, mock: { move: "hang" }, posts: 2, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, { tap: "kanban.move.column.2" }, { sleep: 28000 }, { wait: "kanban.board.error" }, { sleep: 400 }] },
  { name: "timeout-add-th-light", route: B1, mock: { create: "hang" }, posts: 1, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { wait: "kanban.add.error" }, { sleep: 400 }] },
  { name: "placed-end-th-light", route: B1, mock: { move: "end" }, posts: 1, expect: "วางไว้ท้าย “รอทำ” ให้แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r3", 0, -110] }, { wait: "kanban.board.toast" }, { sleep: 500 }] },
  { name: "dragged-th-light", route: B1, posts: 1, expect: "จัดลำดับการ์ดแล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 0, 220] }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // จับชิดขอบซ้ายแล้วลากลง 700 ms: ต้องยังอยู่คอลัมน์เดิม (เดิมพลิกไปคอลัมน์ก่อนหน้า)
  { name: "dragged-edge-th-light", route: B1, posts: 1, expect: "จัดลำดับการ์ดแล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 0, 220], atX: 30 }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  { name: "tab-dragged-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "ย้ายไป “กำลังทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 274, 60] }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // เริ่มที่คอลัมน์ท้ายบนจอกว้าง: คอลัมน์ซ้ายต้องไม่ว่าง
  { name: "tab-col3-th-light", route: "/kanban/b/b2?sys=kb1&col=3", tab: true, steps: [{ wait: "kanban.board.card.i1" }, { sleep: 600 }] },
  // จอแคบลงข้ามเกณฑ์แท็บเล็ตระหว่างยกการ์ด: ปุ่มเพิ่มต้องกลับมา และเพิ่มการ์ดได้จริง
  { name: "resize-drag-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 60, 40], resize: { w: 600, h: 820 } }, { sleep: 800 }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }] },
];
const ONLY = process.env.SHOTS ? new Set(process.env.SHOTS.split(",").map((s) => s.trim())) : null;

const SESSION_WEB = `// QC ONLY PATCH: web export ไม่มี SecureStore → localStorage
const get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));
const set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };
const del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };
export const getToken = () => get("shark_token");
export const setToken = (t: string) => set("shark_token", t);
export const getTenantId = () => get("shark_tenant");
export const setTenantId = (id: string) => set("shark_tenant", id);
export const getCachedBrand = () => get("shark_brand");
export const setCachedBrand = (json: string) => set("shark_brand", json);
export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }
`;

function prepare() {
  const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(BASE_MODULES, join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function serve(dir, port) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://x");
      let f = join(dir, decodeURIComponent(u.pathname));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
      res.end(readFileSync(f));
    });
    s.listen(port, "127.0.0.1", () => ok(s));
  });
}

let server = null;
if (process.env.QC_PREPARE === "1") {
  if (process.env.QC_SKIP_EXPORT !== "1") prepare();
  server = await serve(join(COPY, "dist"), PORT);
}
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;
const UDD = `/tmp/chr-k4-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const dark = !!spec.dark;
    const size = spec.tab ? T : P;
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], posts = [], reqs = [], consoleErr = [];
    // ข้อมูลบอร์ดต่อเพจ (ย้ายแล้วจำไว้)
    const live = {};
    const boardOf = (id) => (live[id] ??= structuredClone(BOARDS[id]?.()));
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      reqs.push(`${m} ${p}`);
      if (p === "/api/mobile/me") return j(200, ME);
      if (p === "/api/mobile/secretary/systems") return j(200, SYSTEMS);
      const K = "/api/mobile/v1/kanban";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: "not_found" }); }
      const r = p.slice(K.length);
      let x;
      if (m === "GET" && r === "/boards") return j(200, { data: BOARD_LIST });
      if (m === "GET" && (x = /^\/boards\/([^/]+)$/.exec(r))) {
        if (x[1] === "b4") return j(500, { error: { code: "internal", message_th: "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง", message_en: "Server error" } });
        const b = boardOf(x[1]);
        return b ? j(200, { data: b }) : j(404, { error: { code: "not_found", message_th: "ไม่พบบอร์ด" } });
      }
      if (m === "GET" && /^\/boards\/[^/]+\/labels$/.test(r)) return j(200, { data: LABELS });
      if (m === "GET" && /^\/boards\/[^/]+\/table$/.test(r)) return j(200, { data: { rows: PEOPLE.map((p2) => ({ assignees: [p2] })) } });
      const how = m === "POST" ? spec.mock?.[r.endsWith("/move") ? "move" : "create"] : undefined;
      if (m === "POST") posts.push({ path: r, key: req.headers()["idempotency-key"], tenant: req.headers()["x-tenant-id"], body: req.postData() });
      if (how === "hang") return; // เงียบ: ไม่ตอบเลย
      if (how === "403") return j(403, { error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้", message_en: "Not allowed" } });
      if (m === "POST" && (x = /^\/cards\/([^/]+)\/move$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}");
        for (const b of Object.values(live)) {
          let c = null;
          for (const cl of b.columns) { const i = cl.cards.findIndex((k) => k.id === x[1]); if (i >= 0) c = cl.cards.splice(i, 1)[0]; }
          const to = b.columns.find((cl) => cl.id === body.toColumnId);
          if (c && to) {
            let at = to.cards.length;
            if (how === "end") { /* เพื่อนบ้านหายไปแล้ว ⇒ ท้ายคอลัมน์ */ }
            else if (body.beforeCardId) at = Math.max(0, to.cards.findIndex((k) => k.id === body.beforeCardId));
            else if (body.afterCardId) at = to.cards.findIndex((k) => k.id === body.afterCardId) + 1;
            to.cards.splice(at, 0, c);
          }
        }
        return j(200, { data: { columnId: body.toColumnId, completedAt: null, placedAt: how === "end" || !(body.beforeCardId || body.afterCardId) ? "end" : "between" } });
      }
      if (m === "POST" && (x = /^\/boards\/([^/]+)\/cards$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}");
        const made = card("n1", body.columnId, body.title);
        boardOf(x[1])?.columns.find((cl) => cl.id === body.columnId)?.cards.push(made);
        return j(200, { data: made });
      }
      unmocked.push(`${m} ${p}`);
      return j(404, { error: { code: "not_found" } });
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(4000); // รอฉากเปิดแอป (โลโก้) หายก่อน
    for (const st of spec.steps ?? []) {
      try {
        if (st.wait) await page.waitForSelector(`[data-testid="${st.wait}"]`, { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); await page.click(`[data-testid="${st.tap}"]`); await sleep(700); }
        if (st.hold) {
          const el = await page.waitForSelector(`[data-testid="${st.hold[0]}"]`, { timeout: 20000 });
          const b = await el.boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await page.mouse.down();
          await sleep(st.hold[1]);
          await page.mouse.up();
          await sleep(500);
        }
        if (st.type) { await page.waitForSelector(`[data-testid="${st.type[0]}"]`, { timeout: 20000 }); await page.type(`[data-testid="${st.type[0]}"]`, st.type[1]); }
        if (st.gone) await page.waitForSelector(`[data-testid="${st.gone}"]`, { hidden: true, timeout: 5000 });
        if (st.drag) {
          const b = await (await page.waitForSelector(`[data-testid="${st.drag[0]}"]`, { timeout: 20000 })).boundingBox();
          const x0 = st.atX ?? b.x + b.width / 2, y0 = b.y + b.height / 2;
          await page.mouse.move(x0, y0);
          await page.mouse.down();
          await sleep(500);
          for (let i = 1; i <= 12; i++) { await page.mouse.move(x0 + (st.drag[1] * i) / 12, y0 + (st.drag[2] * i) / 12); await sleep(30); }
          await sleep(700);
          if (st.resize) { await page.setViewport({ width: st.resize.w, height: st.resize.h, deviceScaleFactor: 2 }); await sleep(600); }
          await page.mouse.up();
          await sleep(500);
        }
        if (st.end) {
          const b = await (await page.waitForSelector(`[data-testid="${st.end}"]`, { timeout: 20000 })).boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3);
          for (let i = 0; i < 12; i++) { await page.mouse.wheel({ deltaY: 400 }); await sleep(60); }
          await sleep(400);
        }
        if (st.sleep) await sleep(st.sleep);
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(800);
    const file = join(OUT, `${spec.name}.png`);
    await page.screenshot({ path: file });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 600).replace(/\n+/g, " | ");
    const all = String(await page.evaluate(() => document.body.innerText).catch(() => ""));
    if (spec.expect && !all.includes(spec.expect)) errors.push(`ไม่พบข้อความ "${spec.expect}"`);
    if (spec.posts !== undefined && posts.length !== spec.posts) errors.push(`POST ${posts.length} ครั้ง ควรเป็น ${spec.posts}`);
    if (new Set(posts.map((q) => q.key)).size > 1) errors.push("ส่งซ้ำด้วยคีย์ต่างกัน");
    await page.close();
    results.push({ name: spec.name, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], posts, texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
  rmSync(UDD, { recursive: true, force: true });
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));

// ───────── แผ่นเทียบคู่: ซ้าย = แบบ · ขวา = จอจริง ─────────
const MOCK = join(REPO_MOBILE, "../../ledger/native-plan/kanban-mockups/png");
const PAIRS = [["board", "Board", "board-th-light"], ["drag", "BoardDrag", "drag-th-light"], ["move", "MoveSheet", "move-th-light"], ["dark", "BoardDark", "board-th-dark"], ["tab", "TabBoard", "tab-board-th-light"], ["boards", "Boards", "boards-th-light"]];
for (const [name, mock, shot] of PAIRS) {
  if (ONLY && !ONLY.has(shot)) continue;
  const a = join(MOCK, `${mock}.png`), b = join(OUT, `${shot}.png`);
  if (!existsSync(a) || !existsSync(b)) continue;
  execSync(`convert \\( "${a}" -resize 200% -background gray50 -gravity east -splice 8x0 \\) "${b}" +append "${join(OUT, `pair-${name}.png`)}"`);
}
