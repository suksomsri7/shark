-- ACC T6.12 ตัวต่อ MCP ของบัญชี: เปิดใช้ MCP ต่อคีย์ API (additive · null = ปิด · คีย์เดิมทุกใบปิด)
ALTER TABLE "ApiKey" ADD COLUMN "mcpEnabledAt" TIMESTAMP(3);
