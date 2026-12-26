# สร้างไฟล์ร่างภาพจอ CRM รอบ 1 (จอใช้ทุกวัน) — โครงและ kb.css เดียวกับบอร์ดงาน + crm.css
# ใช้: python3 gen.py  → เขียน <ชื่อ>.html ในโฟลเดอร์นี้ + screens.json (ชื่อ · หัวข้อ · ขนาด)
import os, json
P = os.path.dirname(os.path.abspath(__file__)) + "/"

def ic(d, cls="i"): return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{d}</svg>'
BACK = ic('<path d="M15 5l-7 7 7 7"></path>'); X = ic('<path d="M6 6l12 12M18 6L6 18"></path>')
DOTS = ic('<circle cx="5" cy="12" r="1.3"></circle><circle cx="12" cy="12" r="1.3"></circle><circle cx="19" cy="12" r="1.3"></circle>')
SRCH = ic('<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>')
SRCHS = ic('<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>', "i sm")
PLUS = ic('<path d="M12 5v14M5 12h14"></path>')
CH = ic('<path d="M9 5l7 7-7 7"></path>', "i sm chev")
DN = ic('<path d="M6 9l6 6 6-6"></path>', "i sm")
OK = ic('<path d="M5 12.5l4.5 4.5L19 7.5"></path>'); OKS = ic('<path d="M5 12.5l4.5 4.5L19 7.5"></path>', "i sm")
SEND = ic('<path d="M5 12h14M13 6l6 6-6 6"></path>')
PHONE = ic('<path d="M6 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z"></path>')
PHONES = ic('<path d="M6 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z"></path>', "i sm")
CAL = ic('<rect x="4" y="5" width="16" height="15" rx="3"></rect><path d="M4 10h16M8 3v4M16 3v4"></path>')
MAIL = ic('<rect x="3" y="5" width="18" height="14" rx="3"></rect><path d="M4 7l8 6 8-6"></path>')
CHART = ic('<path d="M5 20V10M12 20V4M19 20v-7"></path>')
COIN = ic('<circle cx="12" cy="12" r="8"></circle><path d="M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"></path>')
BOX = ic('<rect x="4" y="4" width="16" height="16" rx="3"></rect><path d="M4 10h16M10 10v10"></path>')
GEAR = ic('<circle cx="12" cy="12" r="3"></circle><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"></path>')
WEB = ic('<circle cx="12" cy="12" r="8.5"></circle><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"></path>')
NOTE = ic('<path d="M5 4h14v11l-5 5H5z"></path><path d="M14 20v-5h5"></path>')
USER = ic('<circle cx="12" cy="8" r="4"></circle><path d="M4 20c1.5-4 5-5.5 8-5.5s6.5 1.5 8 5.5"></path>')
BLDG = ic('<path d="M5 20V6l8-2v16M13 9h6v11M3 20h18M8 9h2M8 13h2M16 13h1M16 16h1"></path>')

def ib(icon, label, cls="ib"): return f'<button class="{cls}" aria-label="{label}">{icon}</button>'
def top(title, left=BACK, ll="กลับ", right="", small=False):
    l = ib(left, ll) if left else ""
    st = ' style="font-size: 15px; font-weight: 500; color: var(--tx2)"' if small else ""
    return f'<div class="top">{l}<div class="tt"{st}>{title}</div>{right}</div>'
def chip(t, c=""): return f'<span class="chip {c}">{t}</span>'
def av(t, big=False): return f'<span class="av{" big" if big else ""}">{t}</span>'
def fab(t): return f'<button class="fab" aria-label="{t}">{PLUS}</button>'
def cta(t, cls=""): return f'<button class="cta {cls}">{t}</button>'
def lst(*r, cls="", style=""): return f'<div class="list {cls}" style="{style}">' + "".join(r) + '</div>'
def sec(t, n="", red=False, right=""): return f'<div class="sec{" red" if red else ""}"><b>{t}</b> {n}<span style="flex: 1"></span>{right}</div>'
def row(t, s="", right="", ck=None, pre="", strike=False):
    sub = f'<p class="s">{s}</p>' if s else ""
    c = ""
    if ck == "done": c = f'<button class="ck" aria-label="ยกเลิกติ๊ก"><span class="tick">{OKS}</span></button>'
    elif ck: c = '<button class="ck" aria-label="ทำเสร็จ"><i></i></button>'
    tc = "t strike" if strike else "t"
    return f'<div class="row{"" if ck else " pad"}">{c}{pre}<div class="mid"><p class="{tc}">{t}</p>{sub}</div>{right}</div>'
def lrow(l, v, ch=True, vcls="t"): return f'<div class="row pad"><span class="lbl">{l}</span><div class="mid {vcls}">{v}</div>{CH if ch else ""}</div>'
def opt(t, val="", ch=False, extra="", red=False, pre=""):
    v = f'<span class="s">{val}</span>' if val else ""
    return f'<button class="opt{" red" if red else ""}" style="width: 100%; text-align: left">{pre}<span class="mid">{t}</span>{v}{extra}{CH if ch else ""}</button>'
def sheet(title, *body, sub=""):
    s = f'<p class="s" style="padding-bottom: 10px">{sub}</p>' if sub else ""
    return f'<div class="dim"></div><div class="sheet"><div class="grab"></div><h2>{title}</h2>{s}' + "".join(body) + '</div>'
def field(t, ph=False, focus=False, label="", right=""):
    lb = f'<p class="flb">{label}</p>' if label else ""
    return f'{lb}<label class="field{" focus" if focus else ""}"><span class="{"ph0" if ph else ""}" style="flex: 1; font-weight: {400 if ph else 600}">{t}</span>{right}</label>'
def toast(t): return f'<div class="toast">{t}<b>ย้อนกลับ</b></div>'
def callbtn(): return f'<button class="ib call" aria-label="โทร">{PHONE}</button>'
def seg(a, n_today="4"):
    items = [("วันนี้ " + n_today, 0), ("ดีล", 1), ("ลูกค้า", 2)]
    return '<div class="seg">' + "".join(f'<span class="{"a" if i == a else ""}">{t}</span>' for t, i in items) + '</div>'
SYS = "ขายทริปและคอร์ส"  # ชื่อที่ร้านตั้งให้ระบบ · ไม่ได้ตั้ง = "CRM" (มติเจ้าของ 25 ธ.ค.)
def home_top(name=None): return top(name or SYS, left=None, right=ib(SRCH, "ค้นหา") + ib(DOTS, "เมนูของระบบ"))
def stages(a, drop=None):
    names = [("ลูกค้าใหม่", 4), ("เสนอราคา", 3), ("ต่อรอง", 2), ("ชนะ", None), ("แพ้", None)]
    out = ""
    for i, (n, c) in enumerate(names):
        cls = "a" if i == a else ("drop" if i == drop else "")
        out += f'<span class="{cls}">{n}{" " + str(c) if c is not None else ""}</span>'
    return f'<div class="cols">{out}</div>'
def deal(t, who, amt, chips, cls=""):
    return f'<div class="kc {cls}"><div class="dh"><p class="t">{t}</p><p class="amt">{amt}</p></div><p class="s">{who}</p><div class="meta">{chips}</div></div>'
def stepper(a, names=("ลูกค้าใหม่", "เสนอราคา", "ต่อรอง", "ชนะ", "แพ้")):
    out = ""
    for i, n in enumerate(names):
        cls = "done" if i < a else ("a" if i == a else "")
        out += f'<button class="{cls}">{n}</button>'
    return f'<div class="stg">{out}</div>'

FILT = '<div class="fl"><span class="chip on">ของฉัน' + DN + '</span><span class="s">3 ดีล · ฿218,000</span></div>'
D1 = deal("ทริปดำน้ำกรุ๊ป 12 คน", "อันดามัน ทัวร์ · คุณมานพ", "฿96,000", chip("นัดโทร วันนี้ 14:00") + '<span class="sp"></span>' + av("ธ"))
D2 = deal("คอร์ส Open Water 4 คน", "คุณศิริพร", "฿62,000", chip("นิ่ง 9 วัน", "red") + '<span class="sp"></span>' + av("ธ"))
D3 = deal("เช่าเรือเหมาลำ 2 วัน", "บลูโอเชียน จำกัด · คุณเค็น", "฿60,000", chip("ส่งใบเสนอราคา ศ. 27") + '<span class="sp"></span>' + av("ป"))
DEALS_BODY = home_top() + seg(1) + stages(1) + FILT + '<div class="body" style="padding-top: 0">' + D1 + D2 + D3 + '</div>'
TODAY_ROWS_OVER = lst(
    row("โทรตามใบเสนอราคา", "คุณศิริพร · คอร์ส Open Water", chip("เลย 2 วัน", "red") + callbtn(), ck=True))
TODAY_ROWS = lst(
    row("โทรยืนยันจำนวนคน", "คุณมานพ · ทริปดำน้ำกรุ๊ป", chip("14:00") + callbtn(), ck=True),
    row("ส่งใบเสนอราคาเรือเหมาลำ", "บลูโอเชียน จำกัด", chip("16:00"), ck=True),
    row("นัดพบที่ร้าน ดูอุปกรณ์", "คุณวิทยา", chip("17:30"), ck=True))
TODAY = home_top() + seg(0) + '<div class="body">' + sec("เลยกำหนด", "1", red=True) + TODAY_ROWS_OVER + sec("วันนี้", "3") + TODAY_ROWS + \
    sec("ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ", "2") + lst(row("คุณเจน", "มาจากฟอร์มหน้าเว็บ · เมื่อวาน", callbtn(), pre=av("จ")), row("คุณอาทิตย์", "มาจากแชท · 2 ชม. ที่แล้ว", callbtn(), pre=av("อ"))) + '</div>' + fab("เพิ่มงานติดตาม")

DEAL_HEAD = '<div class="dhead"><h1 class="big">ทริปดำน้ำกรุ๊ป 12 คน</h1><p class="amt xl">฿96,000</p></div>'
DEAL_TOP = top("ดีล", left=X, ll="ปิด", small=True, right=ib(DOTS, "เมนูของดีล"))
def deal_body(step=1):
    return DEAL_TOP + '<div class="body" style="padding-bottom: 92px">' + DEAL_HEAD + stepper(step) + \
        lst(row("คุณมานพ ศรีสุข", "อันดามัน ทัวร์ · ผู้ติดต่อหลัก", callbtn(), pre=av("ม")), style="margin-top: 14px") + \
        lst(lrow("สิ่งที่ต้องทำต่อ", "ส่งราคาแพ็กเกจรวมที่พัก"), lrow("คาดว่าปิดได้", "30 ธ.ค."), lrow("ผู้ดูแล", "ธนา"), cls="tight", style="margin-top: 12px") + \
        sec("งานติดตาม", "1") + lst(row("โทรยืนยันจำนวนคน", "วันนี้ 14:00", ck=True), cls="tight") + \
        lst(row("รายการสินค้าและเอกสาร", "", '<span class="val">3 รายการ</span>' + CH), row("ความเคลื่อนไหวและไฟล์", "", '<span class="val">8</span>' + CH), cls="tight", style="margin-top: 12px") + \
        '</div><div class="bar"><div class="field"><span class="ph0">จดโน้ต</span></div>' + ib(SEND, "บันทึก", "go") + '</div>'

CONTACT_TOGGLE = '<div class="tg"><span class="a">คน</span><span>บริษัท</span></div>'
SEARCHF = f'<div class="srch">{SRCHS}<span class="ph0">ค้นชื่อ เบอร์ หรือบริษัท</span></div>'
def crow(name, sub, st, a, call=True): return row(name, sub, (chip(st) if st else "") + (callbtn() if call else ""), pre=av(a))
CONTACTS = home_top() + seg(2) + '<div class="body">' + SEARCHF + '<div class="fl" style="padding: 10px 0 0"><span class="chip on">ของฉัน' + DN + '</span>' + CONTACT_TOGGLE + '</div>' + \
    lst(crow("คุณเจน", "มาจากฟอร์มหน้าเว็บ", "ใหม่", "จ"), crow("คุณมานพ ศรีสุข", "อันดามัน ทัวร์", "", "ม"), crow("คุณศิริพร ใจดี", "ลูกค้าทั่วไป", "", "ศ"),
        crow("คุณเค็น ทานากะ", "บลูโอเชียน จำกัด", "", "ค"), crow("คุณวิทยา", "ลูกค้าทั่วไป", "คุยแล้ว", "ว"), crow("คุณอาทิตย์", "มาจากแชท", "ใหม่", "อ"), style="margin-top: 12px") + '</div>' + fab("เพิ่มลูกค้าใหม่")
COMPANIES = home_top() + seg(2) + '<div class="body">' + SEARCHF + '<div class="fl" style="padding: 10px 0 0"><span class="chip on">ของฉัน' + DN + '</span><div class="tg"><span>คน</span><span class="a">บริษัท</span></div></div>' + \
    lst(row("อันดามัน ทัวร์", "3 คน · 2 ดีลเปิดอยู่", '<p class="amt">฿156,000</p>', pre=av("อ")), row("บลูโอเชียน จำกัด", "2 คน · 1 ดีลเปิดอยู่", '<p class="amt">฿60,000</p>', pre=av("บ")),
        row("โรงแรมกะตะ ซีวิว", "1 คน · ยังไม่มีดีล", "", pre=av("ร")), row("ภูเก็ต อินเตอร์ สคูล", "4 คน · ชนะแล้ว 3 ดีล", "", pre=av("ภ")), style="margin-top: 12px") + '</div>' + fab("เพิ่มบริษัท")
CONTACT = top("ลูกค้า", left=X, ll="ปิด", small=True, right=ib(DOTS, "เมนูของลูกค้า")) + '<div class="body" style="padding-bottom: 100px">' + \
    '<div class="who">' + av("ม", big=True) + '<div class="mid"><h1 class="big">คุณมานพ ศรีสุข</h1><p class="s" style="font-size: 15px">อันดามัน ทัวร์ · ผู้จัดการ</p></div></div>' + \
    '<div class="meta" style="display: flex; gap: 6px; padding: 10px 0 0">' + chip("คุยแล้ว มีโอกาส") + chip("สนใจมาก") + '</div>' + \
    lst(lrow("เบอร์โทร", "081 234 5678", ch=False), lrow("อีเมล", "manop@andaman.co", ch=False), lrow("ผู้ดูแล", "ธนา"), cls="tight", style="margin-top: 14px") + \
    sec("ดีล", "2") + lst(row("ทริปดำน้ำกรุ๊ป 12 คน", "เสนอราคา", '<p class="amt">฿96,000</p>'), row("ทริปบริษัทประจำปี", "ลูกค้าใหม่", '<p class="amt">฿60,000</p>'), cls="tight") + \
    sec("งานติดตาม", "1") + lst(row("โทรยืนยันจำนวนคน", "วันนี้ 14:00", ck=True), cls="tight") + \
    lst(row("ความเคลื่อนไหวและไฟล์", "", '<span class="val">12</span>' + CH), cls="tight", style="margin-top: 12px") + \
    '</div><div class="bar two"><button class="btn2">' + NOTE + 'จดโน้ต</button><button class="cta in">' + PHONE + 'โทร</button></div>'
COMPANY = top("บริษัท", left=X, ll="ปิด", small=True, right=ib(DOTS, "เมนูของบริษัท")) + '<div class="body" style="padding-bottom: 92px">' + \
    '<div class="who">' + av("อ", big=True) + '<div class="mid"><h1 class="big">อันดามัน ทัวร์</h1><p class="s" style="font-size: 15px">บริษัททัวร์ · ภูเก็ต</p></div></div>' + \
    '<div class="kpi" style="margin-top: 14px"><div><b>฿156,000</b><span>ดีลที่เปิดอยู่ 2</span></div><div><b>฿38,500</b><span>ยอดค้างชำระ</span></div></div>' + \
    sec("คนในบริษัท", "3") + lst(crow("คุณมานพ ศรีสุข", "ผู้จัดการ · ผู้ติดต่อหลัก", "", "ม"), crow("คุณนิดา", "บัญชี", "", "น"), cls="tight") + \
    sec("ดีล", "2") + lst(row("ทริปดำน้ำกรุ๊ป 12 คน", "เสนอราคา", '<p class="amt">฿96,000</p>'), row("ทริปบริษัทประจำปี", "ลูกค้าใหม่", '<p class="amt">฿60,000</p>'), cls="tight") + \
    lst(row("เอกสารและยอดค้าง", "", '<span class="val">4</span>' + CH), row("ความเคลื่อนไหวและไฟล์", "", '<span class="val">21</span>' + CH), cls="tight", style="margin-top: 12px") + \
    '</div><div class="bar"><div class="field"><span class="ph0">จดโน้ต</span></div>' + ib(SEND, "บันทึก", "go") + '</div>'

def pills(items, a=0): return '<div class="pills">' + "".join(f'<span class="{"a" if i == a else ""}">{t}</span>' for i, t in enumerate(items)) + '</div>'
MORE = '<a class="link">เพิ่มรายละเอียด</a>'
S = {}
S["Today"] = ("1 วันนี้ (หน้าแรกของระบบ)", "ph", TODAY)
S["Deals"] = ("2 ดีล — ทีละขั้น ปัดซ้ายขวาเปลี่ยนขั้น", "ph", DEALS_BODY + fab("เปิดดีลใหม่"))
S["DealDrag"] = ("3 กดค้างแล้วลากดีลไปวางบนชื่อขั้น", "ph", home_top() + seg(1) + stages(1, drop=2) + FILT + '<div class="body" style="padding-top: 0">' + '<div class="kc ghost"></div>' + D2 + D3 + '</div>' +
    deal("ทริปดำน้ำกรุ๊ป 12 คน", "อันดามัน ทัวร์ · คุณมานพ", "฿96,000", chip("นัดโทร วันนี้ 14:00") + '<span class="sp"></span>' + av("ธ"), cls="drag") + '<p class="hint">วางบนชื่อขั้นเพื่อย้าย · ลากไปขอบจอเพื่อเลื่อนขั้น</p>')
S["Deal"] = ("4 ดีล (แตะชื่อขั้นเพื่อย้าย)", "ph", deal_body(1))
S["DealMoved"] = ("5 ย้ายขั้นแล้ว — ไม่ถามยืนยัน มีย้อนกลับ", "ph", deal_body(2) + toast("ย้ายไป ต่อรอง แล้ว"))
S["LostSheet"] = ("6 ปิดดีลเป็นแพ้ — ต้องบอกเหตุผล", "ph", deal_body(1) + sheet("ทำไมถึงไม่ได้งานนี้", pills(["ราคาสูงไป", "เลือกเจ้าอื่น", "เลื่อนไม่มีกำหนด", "ติดต่อไม่ได้", "อื่น ๆ"], 0), '<div style="height: 12px"></div>', field("เขียนเพิ่มได้ (ไม่บังคับ)", ph=True), cta("ปิดดีลเป็นแพ้", "in"), sub="ใช้ดูในรายงานว่าแพ้เพราะอะไรบ่อยที่สุด"))
S["StageNeed"] = ("7 ขั้นที่ร้านตั้งให้กรอกก่อนย้าย", "ph", deal_body(1) + sheet("ก่อนย้ายไป ต่อรอง", field("30 ธ.ค. 2569", label="คาดว่าปิดได้เมื่อไร", right=CAL), field("ยังไม่ได้ใส่", ph=True, focus=True, label="งบของลูกค้า (บาท)"), cta("บันทึกแล้วย้าย", "in"), sub="ร้านตั้งไว้ว่าขั้นนี้ต้องมีข้อมูล 2 อย่างนี้"))
S["DealMenu"] = ("8 เมนู ⋯ ของดีล", "ph", deal_body(1) + sheet("ทริปดำน้ำกรุ๊ป 12 คน", opt("ออกใบเสนอราคา", ch=True), opt("ออกใบแจ้งหนี้", ch=True), opt("แก้ชื่อ มูลค่า วันปิด", ch=True), opt("เปลี่ยนผู้ดูแล", "ธนา", ch=True), opt("ความมั่นใจว่าจะปิดได้", "ปานกลาง", ch=True), opt("ย้ายไปสายงานขายอื่น", ch=True), opt("สร้างการ์ดงานบนบอร์ด", ch=True), opt("ลบดีลนี้", red=True)))
S["Lines"] = ("9 รายการสินค้าและเอกสาร", "ph", top("รายการสินค้าและเอกสาร") + '<div class="body">' + sec("รายการสินค้า", "3", right='<a class="s" style="text-decoration: underline; font-weight: 600">แก้ไข</a>') +
    lst(row("ทริปดำน้ำ 2 ไดฟ์", "12 × ฿6,500", '<p class="amt">฿78,000</p>'), row("เช่าอุปกรณ์ครบชุด", "12 × ฿1,000", '<p class="amt">฿12,000</p>'), row("รถรับส่ง", "2 × ฿3,000", '<p class="amt">฿6,000</p>'),
        '<div class="row pad"><div class="mid t">รวม</div><p class="amt" style="font-size: 20px">฿96,000</p></div>') +
    sec("เอกสาร", "1") + lst(row("ใบเสนอราคา QT-2569-0142", "ออกเมื่อ 20 ธ.ค. · รอลูกค้าตอบ", CH)) + '<p class="note" style="padding-top: 12px">ยอดเงินคิดที่ระบบ แอปแสดงผลอย่างเดียว</p></div>' + cta("ออกใบเสนอราคา"))
S["Timeline"] = ("10 ความเคลื่อนไหวและไฟล์", "ph", top("ความเคลื่อนไหว") + '<div class="tabs"><span class="a">ทั้งหมด</span><span>โน้ต</span><span>สาย</span><span>ไฟล์ 2</span></div><div class="body" style="padding-bottom: 92px">' +
    '<div class="msg"><div class="who2">' + av("ธ") + '<b>ธนา</b> โทรออก · รับสาย · วันนี้ 10:12</div><p>ลูกค้าขอราคารวมที่พัก 1 คืน จะยืนยันจำนวนคนบ่ายนี้</p></div>' +
    '<div class="msg"><div class="who2">' + av("ธ") + '<b>ธนา</b> โน้ต · เมื่อวาน 16:40</div><p>ส่งใบเสนอราคาทางไลน์แล้ว</p></div>' +
    '<p class="act">ธนา ย้ายดีลจาก ลูกค้าใหม่ ไป เสนอราคา · 20 ธ.ค.</p><p class="act">ธนา ออกใบเสนอราคา QT-2569-0142 · 20 ธ.ค.</p>' +
    '<div class="msg"><div class="who2">' + av("ป") + '<b>ปุ๊ก</b> แนบไฟล์ · 19 ธ.ค.</div><p>รายชื่อผู้ร่วมทริป.pdf</p></div>' +
    '</div><div class="bar"><div class="field"><span class="ph0">จดโน้ต</span></div>' + ib(SEND, "บันทึก", "go") + '</div>')
S["Contacts"] = ("11 ลูกค้า — รายชื่อคน", "ph", CONTACTS)
S["Companies"] = ("12 ลูกค้า — รายชื่อบริษัท", "ph", COMPANIES)
S["Contact"] = ("13 ลูกค้ารายคน", "ph", CONTACT)
S["Company"] = ("14 บริษัท", "ph", COMPANY)
S["ContactMenu"] = ("15 เมนู ⋯ ของลูกค้า", "ph", CONTACT + sheet("คุณมานพ ศรีสุข", opt("แก้ไขข้อมูล", ch=True), opt("เปิดดีลใหม่กับคนนี้", ch=True), opt("สถานะ", "คุยแล้ว มีโอกาส", ch=True), opt("ป้าย", "ลูกค้าองค์กร", ch=True), opt("เปลี่ยนผู้ดูแล", "ธนา", ch=True), opt("การรับข่าวสารและความยินยอม", ch=True), opt("เก็บเข้าคลัง"), opt("ลบข้อมูลส่วนบุคคล", red=True)))
S["CallLog"] = ("16 บันทึกสาย — เด้งเองหลังวางสาย", "ph", CONTACT + sheet("คุยกับคุณมานพเป็นอย่างไร", pills(["รับสาย", "ไม่รับ", "สายไม่ว่าง", "ฝากข้อความ"], 0), '<div style="height: 12px"></div>',
    field("คุยเรื่องอะไร (ไม่บังคับ)", ph=True), opt("นัดงานถัดไป", "พรุ่งนี้ 10:00", ch=True), MORE, cta("บันทึก", "in"), sub="โทรออก · 3 นาที 12 วินาที · ทริปดำน้ำกรุ๊ป 12 คน"))
S["QuickLead"] = ("17 เพิ่มลูกค้าใหม่ (เร็ว)", "ph", CONTACTS.replace(fab("เพิ่มลูกค้าใหม่"), "") + sheet("ลูกค้าใหม่", field("คุณสมหญิง", focus=True, label="ชื่อ"), field("เบอร์โทร", ph=True, label="เบอร์โทร หรือ อีเมล (อย่างใดอย่างหนึ่ง)"), MORE, cta("บันทึก", "in"), sub="ใส่แค่ชื่อกับช่องทางติดต่อก็บันทึกได้"))
S["QuickLeadDup"] = ("18 เจอคนที่น่าจะซ้ำ", "ph", CONTACTS.replace(fab("เพิ่มลูกค้าใหม่"), "") + sheet("มีคนนี้อยู่แล้วหรือเปล่า", lst(crow("คุณสมหญิง แก้วใส", "เบอร์ลงท้าย 5678 · ผู้ดูแล ปุ๊ก", "", "ส", call=False), style="box-shadow: none; border: 1.5px solid var(--line)"),
    cta("เปิดดูคนนี้", "in"), '<button class="btn2" style="width: 100%; margin-top: 10px">ไม่ใช่คนเดียวกัน — บันทึกเป็นคนใหม่</button>', sub="เบอร์โทรตรงกับลูกค้าที่มีอยู่"))
S["NewDeal"] = ("19 เปิดดีลใหม่", "ph", top("ดีลใหม่", left=X, ll="ปิด") + '<div class="body">' + field("ทริปดำน้ำ 2 วัน", focus=True, label="ชื่อดีล") + field("คุณมานพ ศรีสุข · อันดามัน ทัวร์", label="ลูกค้า", right=CH) + field("0", ph=True, label="มูลค่า (บาท)") + field("ยังไม่กำหนด", ph=True, label="คาดว่าปิดได้เมื่อไร", right=CAL) + MORE + '<p class="note" style="text-align: left; padding-top: 14px">ดีลจะเริ่มที่ขั้น ลูกค้าใหม่ และคุณเป็นผู้ดูแล</p></div>' + cta("บันทึก"))
S["NewTask"] = ("20 เพิ่มงานติดตาม", "ph", TODAY.replace(fab("เพิ่มงานติดตาม"), "") + sheet("งานติดตามใหม่", pills(["โทร", "นัดพบ", "ส่งข้อความ", "งานอื่น"], 0), '<div style="height: 12px"></div>', field("โทรตามผล", focus=True), opt("เมื่อไร", "พรุ่งนี้ 10:00", ch=True), opt("เกี่ยวกับ", "เลือกลูกค้าหรือดีล", ch=True), cta("บันทึก", "in")))
S["CrmMenu"] = ("21 เมนู ⋯ ของระบบ — ของนาน ๆ ใช้", "ph", TODAY.replace(fab("เพิ่มงานติดตาม"), "") + sheet(SYS, opt("ปฏิทินนัดหมาย", ch=True, pre=CAL), opt("อีเมลลูกค้า", ch=True, pre=MAIL), opt("รายงานและยอดคาดการณ์", ch=True, pre=CHART), opt("ค่าคอมมิชชันของฉัน", ch=True, pre=COIN), opt("ข้อมูลอื่นของร้าน", ch=True, pre=BOX), opt("ตั้งค่า", ch=True, pre=GEAR), opt("เปิดแบบเว็บ", pre=WEB)))
S["Search"] = ("22 ค้นหาทั้งระบบ", "ph", '<div class="top">' + ib(BACK, "กลับ") + f'<div class="srch" style="flex: 1; margin-right: 8px">{SRCHS}<span style="font-weight: 600">มานพ</span></div></div><div class="body">' +
    sec("ลูกค้า", "1") + lst(crow("คุณมานพ ศรีสุข", "อันดามัน ทัวร์", "", "ม")) + sec("ดีล", "2") + lst(row("ทริปดำน้ำกรุ๊ป 12 คน", "คุณมานพ · เสนอราคา", '<p class="amt">฿96,000</p>'), row("ทริปบริษัทประจำปี", "คุณมานพ · ลูกค้าใหม่", '<p class="amt">฿60,000</p>')) + sec("บริษัท", "0") + '<p class="s" style="padding: 0 4px">ไม่พบบริษัทที่ตรงกับคำนี้</p></div>')
S["Empty"] = ("23 จอว่าง — บอกขั้นถัดไป (ร้านที่ไม่ได้ตั้งชื่อระบบ ขึ้น CRM)", "ph", home_top("CRM") + seg(1, "0") + '<div class="body" style="align-items: center; justify-content: center; text-align: center; padding-bottom: 120px"><p class="big">ยังไม่มีดีล</p><p class="s" style="font-size: 16px; padding-top: 8px">ดีลคือโอกาสขายหนึ่งงาน เปิดดีลแรกเพื่อเริ่มติดตามลูกค้า</p><button class="cta in" style="width: auto; padding: 0 28px">เปิดดีลแรก</button></div>')
S["TodayDark"] = ("24 วันนี้ — โหมดมืด", "ph dark", TODAY)
S["DealsDark"] = ("25 ดีล — โหมดมืด", "ph dark", DEALS_BODY + fab("เปิดดีลใหม่"))
S["DealDark"] = ("26 ดีล — โหมดมืด", "ph dark", deal_body(1))

# ── แท็บเล็ต (ไม่แบ่งสองคอลัมน์ล่วงหน้า · แผงเลื่อนเข้าจากขวา · ปุ่ม + ซ่อนเมื่อแผงเปิด) ──
def rail(a=3):
    icons = [('<path d="M5 5h14v10H10l-5 4z"></path>', "แชทลูกค้า"), ('<rect x="4" y="5" width="16" height="15" rx="3"></rect><path d="M4 10h16M8 3v4M16 3v4"></path>', "ปฏิทิน"),
             ('<rect x="4" y="4" width="6" height="16" rx="1.5"></rect><rect x="14" y="4" width="6" height="10" rx="1.5"></rect>', "บอร์ดงาน"), ('<path d="M4 18l5-6 4 3 7-9"></path><path d="M15 6h5v5"></path>', "งานขาย"),
             ('<circle cx="12" cy="8" r="4"></circle><path d="M4 20c1.5-4 5-5.5 8-5.5s6.5 1.5 8 5.5"></path>', "สมาชิก")]
    out = '<span class="av" style="width: 44px; height: 44px; border-radius: 22px; background: var(--acc); color: var(--onacc)">SD</span>'
    for i, (d, l) in enumerate(icons): out += f'<button class="ib{" a" if i == a else ""}" aria-label="{l}">{ic(d)}</button>'
    return f'<div class="rail">{out}</div>'
def ttop(a): return '<div class="top" style="height: 64px; padding: 8px 20px 0 20px"><div class="tt" style="font-size: 22px; flex: none; padding-right: 20px">' + SYS + '</div><div class="seg" style="margin: 0; width: 360px">' + \
    "".join(f'<span class="{"a" if i == a else ""}">{t}</span>' for i, t in enumerate(["วันนี้ 4", "ดีล", "ลูกค้า"])) + '</div><span style="flex: 1"></span>' + ib(SRCH, "ค้นหา") + ib(DOTS, "เมนูของระบบ") + '</div>'
def kcol(name, n, total, *cards): return f'<div class="kcol"><div class="hd">{name} <span>{n}</span><span style="flex: 1"></span><span>{total}</span></div>' + "".join(cards) + '</div>'
def sdeal(t, who, amt, c): return f'<div class="kc"><p class="t">{t}</p><p class="s">{who}</p><div class="meta">{c}<span class="sp"></span><p class="amt">{amt}</p></div></div>'
TB_DEALS = ttop(1) + '<div class="fl" style="padding: 12px 20px 0"><span class="chip on">ของฉัน' + DN + '</span><span class="s">9 ดีลเปิดอยู่ · ฿612,000</span></div><div style="display: flex; gap: 12px; padding: 12px 20px 0; flex: 1; overflow: hidden">' + \
    kcol("ลูกค้าใหม่", 4, "฿224,000", sdeal("ทริปบริษัทประจำปี", "อันดามัน ทัวร์", "฿60,000", chip("พรุ่งนี้")), sdeal("คอร์ส Advanced 2 คน", "คุณเจน", "฿28,000", chip("ยังไม่มีงานนัด", "line")), sdeal("ทริปครอบครัว 5 คน", "คุณอาทิตย์", "฿40,000", chip("ศ. 27"))) + \
    kcol("เสนอราคา", 3, "฿218,000", sdeal("ทริปดำน้ำกรุ๊ป 12 คน", "อันดามัน ทัวร์ · คุณมานพ", "฿96,000", chip("วันนี้ 14:00")), sdeal("คอร์ส Open Water 4 คน", "คุณศิริพร", "฿62,000", chip("นิ่ง 9 วัน", "red")), sdeal("เช่าเรือเหมาลำ 2 วัน", "บลูโอเชียน จำกัด", "฿60,000", chip("ศ. 27"))) + \
    kcol("ต่อรอง", 2, "฿170,000", sdeal("แพ็กเกจโรงเรียน 30 คน", "ภูเก็ต อินเตอร์ สคูล", "฿135,000", chip("จ. 30")), sdeal("ทริปถ่ายภาพใต้น้ำ", "คุณวิทยา", "฿35,000", chip("เลย 1 วัน", "red"))) + \
    kcol("ชนะ", 6, "เดือนนี้", sdeal("คอร์ส Rescue 3 คน", "คุณเค็น", "฿45,000", chip("ปิดเมื่อ 22 ธ.ค.", "line"))) + '</div>'
def tb(inner, extra=""): return rail() + f'<div class="pane" style="flex: 1; position: relative">{inner}{extra}</div>'
def slide(inner): return f'<div class="dim" style="left: 0"></div><div class="slide"><div class="ph in">{inner}</div></div>'
TB_TODAY = ttop(0) + '<div class="body" style="max-width: 760px; width: 100%; margin: 0 auto">' + sec("เลยกำหนด", "1", red=True) + TODAY_ROWS_OVER + sec("วันนี้", "3") + TODAY_ROWS + '</div>'
S["TabToday"] = ("27 แท็บเล็ต — วันนี้ (รายการเต็มจอ ไม่แบ่งคอลัมน์)", "tb", tb(TB_TODAY, fab("เพิ่มงานติดตาม")))
S["TabDeals"] = ("28 แท็บเล็ต — ดีลทุกขั้นเรียงข้างกัน ลากข้ามขั้นได้", "tb", tb(TB_DEALS, fab("เปิดดีลใหม่")))
S["TabDealOpen"] = ("29 แท็บเล็ต — แตะดีล แผงเลื่อนเข้าจากขวา (ปุ่ม + ซ่อน)", "tb", tb(TB_DEALS, slide(deal_body(1))))
TB_CONTACTS = ttop(2) + '<div class="body" style="max-width: 760px; width: 100%; margin: 0 auto; padding-top: 14px">' + SEARCHF + '<div class="fl" style="padding: 10px 0 0"><span class="chip on">ของฉัน' + DN + '</span>' + CONTACT_TOGGLE + '</div>' + \
    lst(crow("คุณเจน", "มาจากฟอร์มหน้าเว็บ", "ใหม่", "จ"), crow("คุณมานพ ศรีสุข", "อันดามัน ทัวร์", "", "ม"), crow("คุณศิริพร ใจดี", "ลูกค้าทั่วไป", "", "ศ"), crow("คุณเค็น ทานากะ", "บลูโอเชียน จำกัด", "", "ค"), crow("คุณวิทยา", "ลูกค้าทั่วไป", "คุยแล้ว", "ว"), style="margin-top: 12px") + '</div>'
S["TabContactOpen"] = ("30 แท็บเล็ต — แตะลูกค้า แผงเลื่อนเข้าจากขวา", "tb", tb(TB_CONTACTS, slide(CONTACT)))
S["TabDealsDark"] = ("31 แท็บเล็ต — ดีล โหมดมืด", "tb dark", tb(TB_DEALS, fab("เปิดดีลใหม่")))

HTML = '''<!doctype html>
<html lang="th"><head><meta charset="utf-8"><title>{title}</title>
<link rel="stylesheet" href="./kb.css"><link rel="stylesheet" href="./crm.css">
<style>body{{margin:0}}</style></head>
<body><div class="{cls}">{body}</div></body></html>
'''
meta = []
for name, (title, cls, body) in S.items():
    with open(P + name + ".html", "w", encoding="utf-8") as f: f.write(HTML.format(title=title, cls=cls, body=body))
    w, h = (1180, 820) if cls.startswith("tb") else (390, 844)
    meta.append({"name": name, "title": title, "w": w, "h": h})
json.dump(meta, open(P + "screens.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(meta), "screens")
