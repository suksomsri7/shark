# รวมภาพร่างจอ CRM เป็นหน้าเดียวให้เจ้าของดู (ภาพฝังในไฟล์) → CRM-mockups-round1.html
import os, json, base64
P = os.path.dirname(os.path.abspath(__file__)) + "/"
M = {s["name"]: s for s in json.load(open(P + "screens.json", encoding="utf-8"))}
def img(n):
    b = base64.b64encode(open(P + "png/" + n + ".png", "rb").read()).decode()
    s = M[n]; cls = "tb" if s["w"] > 500 else "ph"
    return f'<figure class="{cls}"><img alt="{s["title"]}" src="data:image/png;base64,{b}"><figcaption>{s["title"]}</figcaption></figure>'
def grp(title, note, names): return f'<h2>{title}</h2><p class="n">{note}</p><div class="g">' + "".join(img(n) for n in names) + '</div>'
TAPS = [("ติ๊กงานติดตามว่าเสร็จ", "1", "แตะวงกลมหน้าแถว (มีย้อนกลับ)"),
        ("โทรหาลูกค้าแล้วบันทึกผล", "3", "แตะปุ่มโทรในแถว → วางสาย แผ่นบันทึกเด้งเอง → เลือกผล → บันทึก"),
        ("เพิ่มลูกค้าใหม่", "3", "แท็บ ลูกค้า → + → พิมพ์ชื่อกับเบอร์ → บันทึก"),
        ("ย้ายดีลไปขั้นถัดไป", "2–3", "แท็บ ดีล → กดค้างแล้วลากไปวางบนชื่อขั้น (2) หรือ เปิดดีล → แตะชื่อขั้น (3)"),
        ("จดโน้ตหลังคุยกับลูกค้า", "3", "แท็บ ดีล → เปิดดีล → พิมพ์ในช่องล่าง → ส่ง"),
        ("(เสริม) เปิดดีลใหม่", "3", "แท็บ ดีล → + → กรอก 4 ช่อง → บันทึก")]
DEC = ["หน้าแรกของระบบ = “วันนี้” (งานที่ต้องตาม + ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ) ไม่ใช่หน้าตัวเลขภาพรวมแบบเว็บ",
       "แท็บบนมี 3 อัน: วันนี้ · ดีล · ลูกค้า — ปฏิทิน อีเมล รายงาน ค่าคอมมิชชัน ข้อมูลอื่น ตั้งค่า อยู่หลัง ⋯",
       "รวม “ดีลของฉัน” กับ “ไปป์ไลน์” เป็นจอเดียว: แท็บดีลเปิดมาเป็นของฉัน สลับดูทั้งทีมได้ที่ปุ่ม ของฉัน",
       "โทรศัพท์ = ทีละขั้น มีแถบชื่อขั้นให้แตะข้าม · แท็บเล็ต = ทุกขั้นเรียงข้างกัน · ลากใช้โครงเดียวกับบอร์ดงานที่ลองแล้ว",
       "ในจอดีล ขั้นทั้งหมดเป็นแถบปุ่ม แตะแล้วย้ายเลย ไม่ถามยืนยัน มี “ย้อนกลับ” — ยกเว้น แพ้ (ต้องบอกเหตุผล) และขั้นที่ร้านตั้งให้กรอกข้อมูลก่อน",
       "รวม ผู้ติดต่อ กับ บริษัท ไว้แท็บเดียวชื่อ “ลูกค้า” สลับ คน / บริษัท",
       "ชื่อระบบบนจอ = ชื่อที่ร้านตั้ง ถ้าไม่ได้ตั้งขึ้น CRM (เจ้าของ 25 ธ.ค.) · ใช้คำคนทั่วไป: ลูกค้าใหม่ (แทน lead) · สิ่งที่ต้องทำต่อ · ความมั่นใจว่าจะปิดได้ (แทนหมวดพยากรณ์) · สายงานขาย (แทน pipeline) — คำว่า “ดีล” คงไว้",
       "ไม่มีปุ่ม AI ของเราเอง: ไม่มีสแกนนามบัตร สรุปดีล ร่างอีเมล ถอดเสียงสาย ในจอ — งานพวกนี้ให้ AI ภายนอกทำผ่าน MCP (อ่านข้อมูล + บันทึกผลกลับ)",
       "ยอดเงินทุกตัวคิดที่ระบบ แอปแสดงอย่างเดียว · ออกใบเสนอราคา/ใบแจ้งหนี้ และ ลบ มีกล่องยืนยัน · เบอร์และอีเมลแสดงตามสิทธิ์ของคนที่เปิด"]
Q = ["ชื่อระบบบนจอ: ใช้ “งานขาย” ตามแบบ หรืออยากให้เขียน “CRM” / ชื่อที่ร้านตั้งเอง",
     "หน้าแรกเป็น “วันนี้” ตกลงไหม (เจ้าของร้าน/ผู้จัดการจะดูตัวเลขรวมได้ที่ ⋯ → รายงาน ซึ่งวาดในรอบสอง)",
     "จอ “สแกนนามบัตร” ที่มีอยู่ในแอปตอนนี้ใช้ AI ของเราอ่านรูป — เสนอให้ซ่อนตามมติซ่อน AI ตกลงไหม"]
html = '''<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ร่างภาพจอ งานขาย (CRM) — รอบ 1</title><style>
body{font-family:"IBM Plex Sans Thai","Noto Sans Thai",system-ui,sans-serif;margin:0;background:#f2f2ef;color:#1a1a18;line-height:1.55}
main{max-width:1500px;margin:0 auto;padding:28px 20px 80px}h1{font-size:28px;margin:0 0 4px}h2{font-size:21px;margin:44px 0 2px}
.n{color:#5f5f5a;margin:0 0 14px;max-width:900px}.g{display:flex;flex-wrap:wrap;gap:20px}
figure{margin:0}figure img{display:block;border-radius:22px;box-shadow:0 4px 18px rgba(0,0,0,.12);background:#fff}
figure.ph img{width:300px}figure.tb img{width:min(100%,940px)}figcaption{font-size:14px;font-weight:600;padding:8px 4px 0;max-width:300px}
figure.tb figcaption{max-width:none}table{border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.06)}
td,th{padding:10px 16px;border-top:1px solid #e4e4df;text-align:left;vertical-align:top}tr:first-child th{border-top:0;color:#5f5f5a;font-size:14px}
td.c{font-weight:700;font-size:18px;text-align:center}li{margin:6px 0;max-width:940px}.box{background:#fff;border-radius:16px;padding:6px 22px 10px;box-shadow:0 2px 10px rgba(0,0,0,.06);max-width:980px}
</style></head><body><main>
<h1>ร่างภาพจอ งานขาย (CRM) ในแอป Lekha — รอบ 1: จอที่ใช้ทุกวัน</h1>
<p class="n">31 ภาพ · โทรศัพท์ สว่าง/มืด + แท็บเล็ตแนวใหม่ (ไม่แบ่งสองคอลัมน์ · แผงเลื่อนเข้าจากขวา · ปุ่มเพิ่มเป็น + อย่างเดียว) · ยังไม่ได้เขียนจอจริง รอเจ้าของดูก่อน · ข้อมูลในภาพเป็นตัวอย่าง</p>
<h2>งาน 5 อันดับแรก × จำนวนแตะ (นับจากหน้าแรก “วันนี้”)</h2><table><tr><th>งาน</th><th>แตะ</th><th>ทาง</th></tr>''' + \
"".join(f'<tr><td>{a}</td><td class="c">{b}</td><td>{c}</td></tr>' for a, b, c in TAPS) + '</table>' + \
grp("1 · หน้าแรกและดีล", "เปิดระบบมาเจองานที่ต้องทำวันนี้ · แท็บดีลแสดงทีละขั้น ลากดีลไปวางบนชื่อขั้นเพื่อย้าย", ["Today", "Deals", "DealDrag", "Deal", "DealMoved"]) + \
grp("2 · ย้ายขั้นกรณีพิเศษ และของที่อยู่ในดีล", "แพ้ต้องบอกเหตุผล · บางขั้นร้านตั้งให้กรอกก่อน · ของนาน ๆ ใช้อยู่ใน ⋯", ["LostSheet", "StageNeed", "DealMenu", "Lines", "Timeline"]) + \
grp("3 · ลูกค้า", "คนและบริษัทอยู่แท็บเดียว · ปุ่มโทรอยู่ในแถว", ["Contacts", "Companies", "Contact", "Company", "ContactMenu"]) + \
grp("4 · บันทึกสาย และการเพิ่มของใหม่", "ฟอร์มจอแรกไม่เกิน 4 ช่อง ที่เหลืออยู่ใต้ “เพิ่มรายละเอียด”", ["CallLog", "QuickLead", "QuickLeadDup", "NewDeal", "NewTask"]) + \
grp("5 · เมนู ค้นหา จอว่าง", "", ["CrmMenu", "Search", "Empty"]) + \
grp("6 · โหมดมืด", "สลับชุดสีอย่างเดียว โครงเดิม", ["TodayDark", "DealsDark", "DealDark"]) + \
grp("7 · แท็บเล็ต", "รายการเต็มความกว้าง · แตะแล้วแผงเลื่อนเข้าจากขวา และปุ่ม + ซ่อน", ["TabToday", "TabDeals", "TabDealOpen", "TabContactOpen", "TabDealsDark"]) + \
'<h2>สิ่งที่ผู้คุมตัดสินใจในแบบ (ขอให้ยืนยันหรือแก้)</h2><div class="box"><ol>' + "".join(f"<li>{d}</li>" for d in DEC) + '</ol></div>' + \
'<h2>คำถามถึงเจ้าของ</h2><div class="box"><ol>' + "".join(f"<li>{d}</li>" for d in Q) + '</ol></div>' + \
'<h2>ยังไม่ได้วาด (รอบสอง หลังเคาะหน้าตารอบนี้)</h2><p class="n">ปฏิทินนัดหมาย · อีเมลลูกค้า · รายงานและยอดคาดการณ์ · โควตา · ค่าคอมมิชชัน · ข้อมูลอื่นของร้าน · เลือกหลายรายการ · ตัวกรองละเอียด · นำเข้า/ส่งออก · รายการซ้ำและการรวม · ตั้งค่าทั้งหมวด · ภาษาอังกฤษ · โหมดมืดและแท็บเล็ตของจอที่เหลือ</p></main></body></html>'
open(P + "CRM-mockups-round1.html", "w", encoding="utf-8").write(html); print(len(html) // 1024, "KB")
