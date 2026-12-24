// gen-coupon-api-docs.mts — สร้าง docs/api/COUPON-API.md จากทะเบียน op ของระบบคูปอง (ห้ามแก้คู่มือด้วยมือ)
// รัน:  pnpm exec tsx scripts/gen-coupon-api-docs.mts          → เขียนไฟล์
//       pnpm exec tsx scripts/gen-coupon-api-docs.mts --check  → exit 1 ถ้าไฟล์เก่า (ข้อสอบ M21.1-S1.3 ตรวจอยู่ด้วย)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCouponOpenApi, COUPON_DOC_INFO } from "@/lib/modules/coupon/api/openapi";
import { COUPON_OPS } from "@/lib/modules/coupon/api/registry";

const SELF = fileURLToPath(import.meta.url);
const DOC = resolve(dirname(SELF), "../docs/api/COUPON-API.md");
type Schema = { type?: string; description?: string; enum?: unknown[]; anyOf?: Schema[]; items?: Schema; minimum?: number; maximum?: number; properties?: Record<string, Schema>; required?: string[] };

const typeOf = (s: Schema): string =>
  s.enum ? s.enum.map((v) => `\`${v}\``).join(" or ") : s.anyOf ? s.anyOf.map(typeOf).join(" or ") : s.type === "array" ? `list of ${typeOf(s.items ?? {})}` : (s.type ?? "any");
const row = (name: string, s: Schema, required: boolean) => `| \`${name}\` | ${typeOf(s)} | ${required ? "yes" : "no"} | ${s.description ?? ""} |`;

export function renderDocs(): string {
  const doc = buildCouponOpenApi();
  const out = [`# ${COUPON_DOC_INFO.title}`, "", "Generated from the operation registry by `scripts/gen-coupon-api-docs.mts`. Do not edit by hand.", "", `Base URL: \`${COUPON_DOC_INFO.serverUrl}\` · contract: \`/openapi.json\` (no key needed)`, "", COUPON_DOC_INFO.description, "", "## Operations", "", "| Operation | Method and path | Kind | Scope |", "| --- | --- | --- | --- |"];
  for (const o of COUPON_OPS) out.push(`| \`${o.id}\` | ${o.method} \`${o.path}\` | ${o.kind} | \`${o.action}\` |`);
  for (const o of COUPON_OPS) {
    const spec = doc.paths[o.path]![o.method.toLowerCase()]!;
    const body = spec.requestBody?.content["application/json"]?.schema as Schema | undefined;
    const fields = body?.properties
      ? Object.entries(body.properties).map(([k, s]) => row(k, s, (body.required ?? []).includes(k)))
      : spec.parameters.filter((p) => p.in === "query").map((p) => row(p.name, { ...(p.schema as Schema), description: p.description }, p.required));
    out.push("", `### ${o.method} ${o.path}`, "", o.summary, "", `Scope \`${o.action}\`${o.kind === "read" ? "" : " · needs `Idempotency-Key`"}`);
    if (fields.length) out.push("", "| Field | Type | Required | Rules |", "| --- | --- | --- | --- |", ...fields);
  }
  return out.join("\n") + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  const text = renderDocs();
  if (process.argv.includes("--check")) {
    const ok = existsSync(DOC) && readFileSync(DOC, "utf8") === text;
    console.log(ok ? "docs/api/COUPON-API.md ตรงกับทะเบียน" : "docs/api/COUPON-API.md เก่า — รัน scripts/gen-coupon-api-docs.mts");
    process.exit(ok ? 0 : 1);
  }
  writeFileSync(DOC, text);
  console.log(`เขียน ${DOC} (${COUPON_OPS.length} op)`);
}
