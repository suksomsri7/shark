// neutral-words.ts — คำกลางเมื่อสวิตช์ AI ของเราเองปิด (pure): ข้อความกลางที่เรียกผู้ทำว่า "เลขา/ผู้ช่วย AI" → "AI ภายนอก" (ผู้เสนอตัวจริงคือ AI ที่ร้านเชื่อมเอง)
export const neutralAiWords = (s: string): string => s.replace(/ผู้ช่วย AI(?! ภายนอก)|ผู้ช่วย(?! AI|ภายนอก)|เลขา AI|เลขา/g, " AI ภายนอก ").replace(/ {2,}/g, " ").trim();
