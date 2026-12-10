// metadata ร่วมของทุกหน้า /agent (RUN TRIPS A1.2b) — noindex/nofollow + referrer no-referrer (H2 · §2.8) · ไม่ฝังชื่อแบรนด์แพลตฟอร์ม
import type { Metadata } from "next";

export const AGENT_METADATA: Metadata = {
  title: "พอร์ทัลเอเจนซี่ · Agency portal",
  description: "พอร์ทัลสำหรับเอเจนซี่และตัวแทนขายทัวร์ · For travel agencies and resellers",
  appleWebApp: { title: "Agency portal", capable: true, statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
