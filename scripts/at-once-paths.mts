// at-once-paths.mts — ใครแตะ "ทางลงมือทันที" ได้บ้าง (fitness F13.46 · B2-R3 L2) · แปลง import ทุกแบบเป็น path จริงก่อนเทียบ
import { dirname, join, normalize } from "node:path";

const TARGETS: Readonly<Record<string, readonly string[]>> = {
  "src/lib/ai/immediate": ["src/lib/mcp/server.ts", "src/lib/mcp/at-once-tools.ts"],
  "src/lib/api/immediate-ticket": ["src/lib/ai/immediate.ts", "src/lib/api/run.ts"],
};
/** ข้อความที่เจอได้เฉพาะในไฟล์เหล่านี้ */
const WORDS: readonly [RegExp, string, readonly string[]][] = [
  [/["'`]mcp-auto["'`]/, "ช่องทาง mcp-auto", ["src/lib/api/run.ts", "src/lib/api/actor.ts", "src/lib/modules/kanban/api/ops/cards.ts"]],
  [/\bAT_ONCE_VIA\b/, "ป้ายช่องทาง mcp-auto", ["src/lib/api/actor.ts", "src/lib/ai/secretary/actions.ts", "src/lib/ai/immediate-log.ts", "src/lib/ai/immediate.ts"]],
  [/\bagentUndoGate\b/, "ด่านย้อนของ AI", ["src/lib/ai/immediate.ts", "src/lib/mcp/at-once-tools.ts"]],
  [/\bauto:\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*)?claim\b/, "ตัวเลือก auto ของ executeProposal", ["src/lib/ai/immediate.ts"]],
  [/\blockLiveSwitches\b/, "อ่านสวิตช์เพื่อลงมือ", ["src/lib/ai/immediate.ts", "src/lib/oauth/immediate.ts"]],
];

const SPEC = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*(["'`])([^"'`\n]+)\1/g;
/** `@/x` · `./x` · `../x` → path จากรากรีโปโดยไม่มีนามสกุล */
function resolved(rel: string, spec: string): string | null {
  const raw = spec.startsWith("@/") ? join("src", spec.slice(2)) : spec.startsWith(".") ? join(dirname(rel), spec) : null;
  return raw === null ? null : normalize(raw).replace(/\.(?:[cm]?[jt]sx?)$/, "").replace(/\/index$/, "");
}

export function atOnceViolations(rel: string, source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(SPEC)) {
    const path = resolved(rel, m[2]!);
    if (path && Object.hasOwn(TARGETS, path) && !TARGETS[path]!.includes(rel)) out.push(`${rel}: import ${path}`);
  }
  for (const [re, what, allowed] of WORDS) if (re.test(source) && !allowed.includes(rel)) out.push(`${rel}: ${what}`);
  return out;
}

/** ไฟล์ที่คาดว่าใช้จริง — หายไป = ตัวตรวจจับไม่ถูกตัวแล้ว */
export const AT_ONCE_USERS: readonly string[] = [...new Set([...Object.values(TARGETS).flat(), ...WORDS.flatMap(([, , a]) => a)])];
export const usesAtOnce = (rel: string, source: string): boolean => [...source.matchAll(SPEC)].some((m) => { const p = resolved(rel, m[2]!); return !!p && Object.hasOwn(TARGETS, p); }) || WORDS.some(([re]) => re.test(source));
