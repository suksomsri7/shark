// fitness-agent.mts — ด่าน fitness ของพื้นที่เอเจนซี่ (F-AG1…F-AG10 · RUN TRIPS A1.2b รอบ a · SN-5)
//
// เรียกจาก `scripts/fitness.mts` (ท้ายไฟล์ ถัดจาก runPosFitness) ผ่าน `runAgentFitness(chk, ROOT)` · หรือรันเดี่ยว: `pnpm exec tsx scripts/fitness-agent.mts`
//   F-AG1  src/app/agent/** import ได้เฉพาะ allowlist §4.3 (r1) — ห้าม next/headers · core/** · modules/** · @prisma/client และอื่นทั้งหมด (รวม relative/import()/require)
//   F-AG2  นอก scripts/** มีเพียง src/app/agent/** · platform/agent-web.ts · platform/minute-jobs.ts ที่ import platform/agent-auth ·
//          platform/agent-web import ได้จาก src/app/agent/** เท่านั้น · agent-web ห้าม import core/session (m4 · OC-6 แทน server-only)
//   F-AG3  src/app/agent/** + agent-web.ts ห้าม `now:` / `deps:` (meta มาจาก agentWebMeta เท่านั้น · §2.4)
//   F-AG4  agency/agent-side import ได้จาก platform/agent-auth.ts เท่านั้น (นอก scripts/**)
//   F-AG5  สตริง `shark_agent` (ทุกรูป) ใน src/ มีได้เฉพาะ platform/agent-web.ts + platform/agent-auth.ts (ตั้ง/ลบคุกกี้ที่เดียว)
//   F-AG6  (ก) ไฟล์ "use server" ใต้ src/app/agent/** ส่งออกได้เฉพาะ `export const x = agentAction(`/`agentPublicAction(` (+ type/interface)
//          (ข) "use server" ต้องเป็นคำสั่งแรกของไฟล์เท่านั้น (ห้ามแบบ inline) (ค) page.tsx = `export default agentPage(` ·
//          route.ts ส่งออกเฉพาะ `export const <METHOD> = agentRoute(` (ง) agent-web.ts ห้าม "use server"/"use client"
//   F-AG7  src/app/agent/** ห้าม JSX attribute `token=` และ `.bind(` (โทเค็นไม่ผูกเข้า action/ลูกข่าย · S2)
//   F-AG8  src/app/agent/** + agent-web.ts ห้าม "use cache" · unstable_cache · cacheLife · cacheTag · export const dynamic|revalidate|fetchCache · generateStaticParams
//   F-AG9  src/app/agent/** + src/components/agent/** ห้าม dangerouslySetInnerHTML · <Script · <script src · next/script (ยังไม่มี CSP · OQ-B3)
//   F-AG10 โฟลเดอร์คงที่ใต้ src/app/agent/ ⊆ AGENT_RESERVED_SEGMENTS (อ่านจากข้อความ agent-web.ts · m12)
//   F-AG11 (r1) ไฟล์พิเศษ layout/template/not-found/default/error/loading/opengraph-image … = เปลือกคงที่ (ไม่ import agent-web/agent-auth · ไม่มี requireAgent*/withAgentToken · ไม่มี async/await/cookies()/headers())
//   F-AG6 (r1) page.* ส่งออกได้แค่ default (agentPage) + metadata · F-AG0 ตัวควบคุมของกฎ r1 (agentFitnessControl)
//
// 🔴 static ล้วน: อ่านไฟล์อย่างเดียว · ไม่ import `@/…` · agentFitnessCheck บริสุทธิ์ (รับรายการไฟล์ · คืนผล) — ข้อสอบป้อนตัวอย่างผิดได้
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, posix } from "node:path";
import { fileURLToPath } from "node:url";

export type AgentFitFile = { path: string; text: string };
export type AgentFitRow = { id: string; ok: boolean; detail: string };
type Chk = (id: string, name: string, ok: boolean, detail: string, sev?: "CRITICAL" | "MAJOR" | "MINOR") => void;

const WEB = "src/lib/platform/agent-web.ts";
const AUTH = "src/lib/platform/agent-auth.ts";
const MINUTE_JOBS = "src/lib/platform/minute-jobs.ts";
const API = "src/lib/platform/agent-api.ts"; // ORACLE-EDIT A2.4 b — REST เอเจนซี่ (ประตูคีย์ + จุดอ่าน) import agent-auth ได้
const AGENT_SIDE = "src/lib/modules/agency/agent-side";
const APP_AGENT = "src/app/agent/";
const COMP_AGENT = "src/components/agent/";

export const AGENT_FIT_NAMES: Record<string, string> = {
  "F-AG1": "src/app/agent/** import ได้เฉพาะ allowlist (agent-web · agent-auth · components/agent · next/* ยกเว้น next/headers · react · next-intl · messages/i18n · ไฟล์ใต้ src/app/agent)",
  "F-AG2": "platform/agent-auth import ได้เฉพาะ src/app/agent/** · agent-web · minute-jobs · agent-api (ORACLE-EDIT A2.4 b) · agent-web import ได้จาก src/app/agent/** เท่านั้น และไม่ import core/session",
  "F-AG3": "src/app/agent/** + agent-web.ts ไม่มี now: / deps: (meta จาก agentWebMeta เท่านั้น)",
  "F-AG4": "agency/agent-side import ได้จาก platform/agent-auth.ts เท่านั้น · agency/api-keys import ได้จาก agency/agent-side เท่านั้น (ORACLE-EDIT A2.4 b) · agency/agent-webhooks import ได้จาก agency/agent-side + agency/index เท่านั้น (ORACLE-EDIT A2.4 c)",
  "F-AG5": "ชื่อคุกกี้ shark_agent (ทุกรูป) อยู่ได้เฉพาะ agent-web.ts + agent-auth.ts",
  "F-AG6": "ด่านด้วยโครง: action = agentAction/agentPublicAction · page = agentPage · route = agentRoute · \"use server\" บรรทัดแรกเท่านั้น",
  "F-AG7": "src/app/agent/** ไม่มี JSX token= และ .bind(",
  "F-AG8": "src/app/agent/** + agent-web.ts ไม่แคช/ไม่สแตติก",
  "F-AG9": "src/app/agent/** + components/agent/** ไม่มี dangerouslySetInnerHTML / สคริปต์ภายนอก",
  "F-AG10": "โฟลเดอร์คงที่ใต้ src/app/agent/ อยู่ใน AGENT_RESERVED_SEGMENTS",
  "F-AG11": "ไฟล์พิเศษ (layout/template/not-found/…) ใต้ /agent เป็นเปลือกคงที่ — ไม่มีเซสชัน/async/agent-web",
  "F-AG0": "ตัวควบคุมของกฎ r1: ชุดดีเขียว · ตัวอย่างผิดแต่ละแบบทำให้ข้อเป้าหมายแดง",
};

// ─────────────────── helpers (บริสุทธิ์) ───────────────────
/** ตัดคอมเมนต์ (บล็อก + บรรทัด · ไม่ตัด `//` หลัง `:` เช่น https:// หรือในเครื่องหมายคำพูดแบบง่าย) */
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const norm = (p: string): string => p.replace(/\\/g, "/").replace(/^\.\//, "");
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`]([^"'`\n]+)["'`]/g;
/** spec ที่ import → path ในรีโป (ไม่มีนามสกุล) · ของนอกรีโปคืนตามเดิม */
function resolveSpec(fromPath: string, spec: string): string {
  let p = spec;
  if (spec.startsWith("@/")) p = `src/${spec.slice(2)}`;
  else if (spec.startsWith(".")) p = posix.normalize(posix.join(posix.dirname(fromPath), spec));
  else return spec;
  return p.replace(/\.(tsx?|mts|mjs|jsx?)$/, "").replace(/\/index$/, "");
}
const importsOf = (f: AgentFitFile): string[] => [...strip(f.text).matchAll(IMPORT_RE)].map((m) => resolveSpec(f.path, m[1]));
const inAppAgent = (p: string) => p.startsWith(APP_AGENT);
const inScripts = (p: string) => p.startsWith("scripts/");
const inSrc = (p: string) => p.startsWith("src/");
const isCode = (p: string) => /\.(tsx?|mts|mjs|jsx?)$/.test(p);
const sameMod = (resolved: string, mod: string) => resolved === mod || resolved === `${mod}.ts` || resolved === `${mod}.tsx`;
const show = (xs: string[]) => (xs.length ? xs.slice(0, 8).join(" · ") + (xs.length > 8 ? ` … (+${xs.length - 8})` : "") : "ครบ");

/** รายการคำสงวนจากข้อความของ agent-web.ts (ไม่ import) */
function reservedFrom(text: string | undefined): string[] | null {
  if (!text) return null;
  const m = /AGENT_RESERVED_SEGMENTS\s*(?::[^=]+)?=\s*\[([^\]]*)\]/.exec(strip(text));
  if (!m) return null;
  return [...m[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((x) => x[1]);
}

/** F-AG1 allowlist (path ที่ resolve แล้ว) */
function agentImportAllowed(r: string): boolean {
  if (r === "next/headers" || r.startsWith("next/headers/")) return false;
  if (r.startsWith(APP_AGENT)) return true;
  if (sameMod(r, "src/lib/platform/agent-web") || sameMod(r, "src/lib/platform/agent-auth")) return true;
  if (r.startsWith(COMP_AGENT)) return true;
  if (r.startsWith("src/messages/") || r.startsWith("src/i18n/")) return true;
  return /^(next|react|react-dom|next-intl)(\/[\w./-]+)?$/.test(r);
}
/** ไฟล์พิเศษของ App Router ที่ไม่ผ่าน agentPage (r1 ข้อ 3ค) */
const SPECIAL_RE = /^(layout|template|not-found|default|error|global-error|loading|forbidden|unauthorized|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(tsx?|jsx?|mts|mjs)$/;

// ─────────────────── ด่าน ───────────────────
export function agentFitnessCheck(input: AgentFitFile[]): AgentFitRow[] {
  const files = input.map((f) => ({ path: norm(f.path), text: f.text })).filter((f) => isCode(f.path));
  const rows: AgentFitRow[] = [];
  const add = (id: string, bad: string[]) => rows.push({ id, ok: bad.length === 0, detail: show(bad) });
  const appAgent = files.filter((f) => inAppAgent(f.path));
  const web = files.find((f) => f.path === WEB);

  // F-AG1 (r1: allowlist ตามใบ §4.3) — import ได้เฉพาะ: ไฟล์ใต้ src/app/agent/** · platform/agent-web · platform/agent-auth · components/agent/** ·
  //   next / next/* (ยกเว้น next/headers — cookies()/headers() อยู่ใน agent-web ที่เดียว) · react · react-dom · next-intl(/*) · src/messages/** · src/i18n/**
  {
    const bad: string[] = [];
    for (const f of appAgent)
      for (const r of importsOf(f)) if (!agentImportAllowed(r)) bad.push(`${f.path} → ${r}`);
    add("F-AG1", bad);
  }
  // F-AG2
  {
    const bad: string[] = [];
    for (const f of files) {
      if (inScripts(f.path)) continue;
      const imps = importsOf(f);
      if (imps.some((r) => sameMod(r, "src/lib/platform/agent-auth")) && !(inAppAgent(f.path) || f.path === WEB || f.path === MINUTE_JOBS || f.path === API || f.path === AUTH)) bad.push(`${f.path} import agent-auth`); // ORACLE-EDIT A2.4 b: + agent-api
      if (imps.some((r) => sameMod(r, "src/lib/platform/agent-web")) && !inAppAgent(f.path) && f.path !== WEB) bad.push(`${f.path} import agent-web`);
    }
    if (web && importsOf(web).some((r) => sameMod(r, "src/lib/core/session"))) bad.push(`${WEB} import core/session`);
    add("F-AG2", bad);
  }
  // F-AG3
  {
    const bad: string[] = [];
    for (const f of [...appAgent, ...(web ? [web] : [])]) {
      const s = strip(f.text);
      if (/\bnow\s*:/.test(s)) bad.push(`${f.path}: now:`);
      if (/\bdeps\s*:/.test(s)) bad.push(`${f.path}: deps:`);
    }
    add("F-AG3", bad);
  }
  // F-AG4
  {
    const bad = files.filter((f) => !inScripts(f.path) && f.path !== AUTH && f.path !== `${AGENT_SIDE}.ts` && importsOf(f).some((r) => sameMod(r, AGENT_SIDE))).map((f) => f.path);
    // ORACLE-EDIT A2.4 b (r1 ข้อ 8): agency/api-keys (บริการคีย์ + ตัวตรวจคีย์ + จุดอ่าน API) import ได้จาก agency/agent-side เท่านั้น
    const API_KEYS = "src/lib/modules/agency/api-keys";
    for (const f of files) if (!inScripts(f.path) && f.path !== `${AGENT_SIDE}.ts` && importsOf(f).some((r) => sameMod(r, API_KEYS))) bad.push(`${f.path} import agency/api-keys`);
    // ORACLE-EDIT A2.4 c (ผู้คุมอนุมัติ · ใบ §4.6): agency/agent-webhooks import ได้จาก agency/agent-side (บริการพอร์ทัล) และ agency/index (ตัวรับเหตุ + งานส่ง) เท่านั้น
    const HOOKS = "src/lib/modules/agency/agent-webhooks";
    for (const f of files) if (!inScripts(f.path) && f.path !== `${AGENT_SIDE}.ts` && f.path !== "src/lib/modules/agency/index.ts" && importsOf(f).some((r) => sameMod(r, HOOKS))) bad.push(`${f.path} import agency/agent-webhooks`);
    add("F-AG4", bad);
  }
  // F-AG5 (ข้อความดิบ — รวมคอมเมนต์ · เข้มกว่า)
  {
    const bad = files.filter((f) => inSrc(f.path) && f.path !== WEB && f.path !== AUTH && /shark_agent/.test(f.text)).map((f) => f.path);
    add("F-AG5", bad);
  }
  // F-AG6
  {
    const bad: string[] = [];
    const USE_SERVER = /["']use server["']/g;
    for (const f of appAgent) {
      const s = strip(f.text);
      const hits = [...s.matchAll(USE_SERVER)].map((m) => m.index ?? 0);
      if (hits.length > 1 || (hits.length === 1 && s.slice(0, hits[0]).trim() !== "")) bad.push(`${f.path}: "use server" ไม่ใช่คำสั่งแรกของไฟล์`);
      if (hits.length >= 1) {
        for (const m of s.matchAll(/^[ \t]*export\b[^\n]*/gm)) {
          const line = m[0].trim();
          if (/^export\s+(type|interface)\s/.test(line)) continue;
          if (!/^export\s+const\s+\w+\s*(?::[^=]+)?=\s*(agentAction|agentPublicAction)\(/.test(line)) bad.push(`${f.path}: ${line.slice(0, 60)}`);
        }
      }
      const base = posix.basename(f.path);
      if (/^page\.(tsx?|jsx?)$/.test(base) && !/export\s+default\s+agentPage\(/.test(s)) bad.push(`${f.path}: page ไม่ใช่ agentPage`);
      if (/^page\.(tsx?|jsx?)$/.test(base))
        for (const m of s.matchAll(/^[ \t]*export\b[^\n]*/gm)) {
          const line = m[0].trim();
          if (!/^export\s+default\s+agentPage\(/.test(line) && !/^export\s+const\s+metadata\s*(?::[^=]+)?=/.test(line)) bad.push(`${f.path}: page ส่งออกได้แค่ default + metadata (${line.slice(0, 50)})`);
        }
      if (/^route\.(tsx?|jsx?)$/.test(base)) {
        for (const m of s.matchAll(/^[ \t]*export\b[^\n]*/gm)) {
          const line = m[0].trim();
          if (!/^export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*agentRoute\(/.test(line)) bad.push(`${f.path}: ${line.slice(0, 60)}`);
        }
      }
    }
    if (web && /["']use (server|client)["']/.test(strip(web.text))) bad.push(`${WEB}: มี "use server"/"use client"`);
    add("F-AG6", bad);
  }
  // F-AG7
  {
    const bad: string[] = [];
    for (const f of appAgent) {
      const s = strip(f.text);
      if (/<[A-Za-z][\w.]*\b[^<>]*\stoken\s*=/.test(s)) bad.push(`${f.path}: token=`);
      if (/\.bind\(/.test(s)) bad.push(`${f.path}: .bind(`);
    }
    add("F-AG7", bad);
  }
  // F-AG8
  {
    const bad: string[] = [];
    const pats: [string, RegExp][] = [
      ["use cache", /["']use cache/],
      ["unstable_cache", /\bunstable_cache\b/],
      ["cacheLife", /\bcacheLife\b/],
      ["cacheTag", /\bcacheTag\b/],
      ["export const dynamic/revalidate/fetchCache", /export\s+(const|let|var)\s+(dynamic|revalidate|fetchCache)\b/],
      ["generateStaticParams", /\bgenerateStaticParams\b/],
    ];
    for (const f of [...appAgent, ...(web ? [web] : [])]) {
      const s = strip(f.text);
      for (const [n, re] of pats) if (re.test(s)) bad.push(`${f.path}: ${n}`);
    }
    add("F-AG8", bad);
  }
  // F-AG9
  {
    const bad: string[] = [];
    for (const f of files.filter((x) => inAppAgent(x.path) || x.path.startsWith(COMP_AGENT))) {
      const s = strip(f.text);
      if (/dangerouslySetInnerHTML/.test(s)) bad.push(`${f.path}: dangerouslySetInnerHTML`);
      if (/<Script\b/.test(s)) bad.push(`${f.path}: <Script`);
      if (/<script\b[^>]*\bsrc\s*=/i.test(s)) bad.push(`${f.path}: <script src`);
      if (/["']next\/script["']/.test(s)) bad.push(`${f.path}: next/script`);
    }
    add("F-AG9", bad);
  }
  // F-AG10
  {
    const bad: string[] = [];
    const reserved = reservedFrom(web?.text);
    if (!reserved) bad.push(`อ่าน AGENT_RESERVED_SEGMENTS จาก ${WEB} ไม่ได้`);
    else {
      const seen = new Set<string>();
      for (const f of appAgent) {
        // โฟลเดอร์กลุ่ม (x) / ช่องขนาน @x ไม่เพิ่มส่วนของ URL ⇒ มองทะลุ
        const segs = f.path.slice(APP_AGENT.length).split("/").slice(0, -1).filter((x) => !/^\(.*\)$/.test(x) && !x.startsWith("@"));
        const first = segs[0];
        if (!first || first.startsWith("[") || first.startsWith("_")) continue;
        if (!reserved.includes(first) && !seen.has(first)) {
          seen.add(first);
          bad.push(`/agent/${first} ไม่อยู่ใน AGENT_RESERVED_SEGMENTS`);
        }
      }
    }
    add("F-AG10", bad);
  }
  // F-AG11 (r1 ข้อ 3ค) — ไฟล์พิเศษ (layout/template/not-found/default/error/loading/opengraph-image …) ใต้ /agent เป็นเปลือกคงที่:
  //   ไม่ import agent-web/agent-auth · ไม่เรียก requireAgent*/withAgentToken · ไม่มี async/await · ไม่อ่าน cookies()/headers()
  //   (ข้อมูลของผู้ใช้อยู่ในหน้าที่ผ่าน agentPage เท่านั้น · layout ของพอร์ทัลรอบ b = โครง/เมนูคงที่ + children ได้)
  {
    const bad: string[] = [];
    for (const f of appAgent) {
      if (!SPECIAL_RE.test(posix.basename(f.path))) continue;
      const s = strip(f.text);
      const imps = importsOf(f);
      if (imps.some((r) => sameMod(r, "src/lib/platform/agent-web") || sameMod(r, "src/lib/platform/agent-auth"))) bad.push(`${f.path}: import agent-web/agent-auth`);
      if (/\b(requireAgent\w*|withAgentToken)\b/.test(s)) bad.push(`${f.path}: requireAgent*/withAgentToken`);
      if (/\basync\b|\bawait\b/.test(s)) bad.push(`${f.path}: async/await`);
      if (/\b(cookies|headers)\s*\(/.test(s)) bad.push(`${f.path}: cookies()/headers()`);
    }
    add("F-AG11", bad);
  }
  return rows;
}

// ─────────────────── ต่อกับ fitness.mts ───────────────────
function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    if (e === "node_modules" || e === ".next" || e === ".git" || e === ".qc-shots") continue;
    const p = join(dir, e);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, out);
    else if (isCode(p)) out.push(p);
  }
  return out;
}

export function runAgentFitness(chk: Chk, root: string): void {
  console.log("\n── F-AG: พื้นที่เอเจนซี่ (A1.2b) ──");
  let rows: AgentFitRow[];
  try {
    const files = walk(join(root, "src")).map((p) => ({ path: relative(root, p).split("\\").join("/"), text: readFileSync(p, "utf8") }));
    rows = agentFitnessCheck(files);
  } catch (e) {
    rows = Object.keys(AGENT_FIT_NAMES).map((id) => ({ id, ok: false, detail: `สแกนล้ม: ${e instanceof Error ? e.message : String(e)}` }));
  }
  for (const r of rows) chk(r.id, AGENT_FIT_NAMES[r.id] ?? r.id, r.ok, r.detail, "CRITICAL");
  const c = agentFitnessControl();
  chk("F-AG0", AGENT_FIT_NAMES["F-AG0"], c.length === 0, c.join(" · ") || "ครบ", "CRITICAL");
}

/** ตัวควบคุมของกฎที่เพิ่มรอบแก้ r1 (F-AG1 allowlist · next/headers · page exports · F-AG11) — คืนรายการที่ผิดคาด (ว่าง = ดี) */
export function agentFitnessControl(): string[] {
  const P = "src/app/agent";
  const base: AgentFitFile[] = [
    { path: WEB, text: `import { agentCookieName } from "@/lib/platform/agent-auth";\nexport const AGENT_RESERVED_SEGMENTS = ["join", "login", "logout", "me"];\n` },
    { path: `${P}/actions.ts`, text: `"use server";\nimport { agentAction } from "@/lib/platform/agent-web";\nexport const a = agentAction(async () => ({ ok: true }));\n` },
    { path: `${P}/login/page.tsx`, text: `import type { Metadata } from "next";\nimport { useTranslations } from "next-intl";\nimport { agentPage } from "@/lib/platform/agent-web";\nimport { Shell } from "./shell";\nimport { Badge } from "@/components/agent/Badge";\nexport const metadata: Metadata = {};\nexport default agentPage(async () => <Shell />, { public: true });\n` },
    { path: `${P}/login/shell.tsx`, text: `"use client";\nimport { useState } from "react";\nimport { a } from "../actions";\nexport function Shell() { return null; }\n` },
    { path: "src/lib/modules/agency/index.ts", text: `export { runAgentWebhookDeliveries } from "./agent-webhooks";\n` }, // ORACLE-EDIT A2.4 c: ตัวบวกของ F-AG4
    { path: `${P}/layout.tsx`, text: `import Link from "next/link";\nexport default function L({ children }: { children: React.ReactNode }) { return <div><Link href="/agent">x</Link>{children}</div>; }\n` },
  ];
  const mutants: [string, string, AgentFitFile][] = [
    ["F-AG1", "page import next/headers", { path: `${P}/me/page.tsx`, text: `import { cookies } from "next/headers";\nimport { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async () => null);\n` }],
    ["F-AG1", "page import @/lib/platform/billing (นอก allowlist)", { path: `${P}/me/page.tsx`, text: `import { x } from "@/lib/platform/billing";\nimport { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async () => null);\n` }],
    ["F-AG1", "client import @/lib/env", { path: `${P}/login/shell.tsx`, text: `"use client";\nimport { env } from "@/lib/env";\nexport function Shell() { return null; }\n` }],
    ["F-AG6", "page export generateMetadata", { path: `${P}/me/page.tsx`, text: `import { agentPage } from "@/lib/platform/agent-web";\nexport async function generateMetadata() { return {}; }\nexport default agentPage(async () => null);\n` }],
    ["F-AG6", "page export อื่น", { path: `${P}/me/page.tsx`, text: `import { agentPage } from "@/lib/platform/agent-web";\nexport const viewport = {};\nexport default agentPage(async () => null);\n` }],
    ["F-AG11", "layout เรียก requireAgent", { path: `${P}/layout.tsx`, text: `import { requireAgent } from "@/lib/platform/agent-web";\nexport default function L({ children }: { children: React.ReactNode }) { void requireAgent; return children; }\n` }],
    ["F-AG11", "layout async", { path: `${P}/layout.tsx`, text: `export default async function L({ children }: { children: React.ReactNode }) { await Promise.resolve(); return children; }\n` }],
    ["F-AG11", "not-found import agent-auth", { path: `${P}/not-found.tsx`, text: `import { agentScope } from "@/lib/platform/agent-auth";\nexport default function N() { void agentScope; return null; }\n` }],
    ["F-AG11", "template อ่าน headers()", { path: `${P}/me/template.tsx`, text: `import { x } from "./x";\nexport default function T({ children }: { children: React.ReactNode }) { void headers(); return children; }\n` }],
    ["F-AG4", "โมดูลอื่น import agency/agent-webhooks (ORACLE-EDIT A2.4 c)", { path: "src/lib/modules/agency/agent-notify.ts", text: `import { x } from "./agent-webhooks";\nexport const y = x;\n` }],
  ];
  const out: string[] = [];
  const good = agentFitnessCheck(base).filter((r) => !r.ok);
  if (good.length) out.push(`ชุดดีแดง: ${good.map((r) => `${r.id} ${r.detail}`).join(" · ")}`);
  for (const [id, name, f] of mutants) {
    const files = [...base.filter((b) => b.path !== f.path), f];
    if (agentFitnessCheck(files).find((r) => r.id === id)?.ok !== false) out.push(`ไม่จับ ${id}: ${name}`);
  }
  return out;
}

// รันเดี่ยว
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let bad = 0;
  runAgentFitness((id, name, ok, detail) => {
    if (!ok) bad++;
    console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${detail}`}`);
  }, join(fileURLToPath(new URL(".", import.meta.url)), ".."));
  process.exit(bad ? 1 : 0);
}
