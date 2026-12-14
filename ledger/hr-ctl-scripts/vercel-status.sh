#!/usr/bin/env bash
# สถานะ deploy production ของ SHARK บน Vercel (อ่านอย่างเดียว · เจ้าของอนุญาต 8 ธ.ค. 2026) — ไม่พิมพ์ค่าลับ
set -euo pipefail
E=/root/projects/shark-crm/.env
g() { grep -m1 "^$1=" "$E" | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
T=$(g SHARK_VERCEL_TOKEN); P=$(g SHARK_VERCEL_PROJECT); TEAM=$(g SHARK_VERCEL_TEAM || true)
Q="projectId=$P&limit=5&target=production"; [ -n "${TEAM:-}" ] && Q="$Q&teamId=$TEAM"
curl -sS -H "Authorization: Bearer $T" "https://api.vercel.com/v6/deployments?$Q" | python3 -c '
import sys,json,datetime
d=json.load(sys.stdin)
if "error" in d: print("ERROR",d["error"].get("code"),d["error"].get("message")); sys.exit(0)
for x in d.get("deployments",[]):
    m=x.get("meta",{}); t=datetime.datetime.utcfromtimestamp(x["created"]/1000).strftime("%m-%d %H:%MZ")
    print(t, x.get("state") or x.get("readyState"), (m.get("githubCommitSha") or "")[:9], m.get("githubCommitRef"), x.get("readySubstate",""))'
