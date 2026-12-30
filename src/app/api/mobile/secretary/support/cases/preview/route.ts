// POST /api/mobile/secretary/support/cases/preview — ข้อมูลประกอบที่จะต่อท้ายเรื่องแจ้งปัญหา (ใบ W09) · แอปแสดงให้ผู้แจ้งเห็นก่อนส่ง · ไม่เขียนฐาน
import { z } from "zod";
import { ReportContextSchema, reportLines } from "@/lib/ai/lekha/report";
import { gate, ok, readBody, thrown, withErrors, withRateLimit } from "../../../_shared";

const Body = z.object({ context: ReportContextSchema }).strict();

async function POST_(req: Request) {
  const a = await gate(req, null);
  if (!a.ok) return a.res;
  const rl = await withRateLimit(`${a.c.tenantId}:${a.c.userId}`, "support-preview");
  if (rl) return rl;
  const b = await readBody(req, Body);
  if (!b.ok) return b.res;
  try {
    return ok({ lines: await reportLines(a.c.conv.actor, b.v.context) });
  } catch (e) {
    return thrown(e, "support.preview");
  }
}

export const POST = withErrors("secretary/support/cases/preview POST", POST_);
