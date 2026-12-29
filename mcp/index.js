import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "schedule-8236b";
const COLLECTION = "temp_events";
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${COLLECTION}`;

function toFirestoreFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    fields[key] = { stringValue: String(value) };
  }
  return fields;
}

function fromFirestoreDoc(doc) {
  const parts = (doc.name || "").split("/");
  const id = parts[parts.length - 1] || "";
  const out = { id };
  if (doc.fields) {
    for (const [k, v] of Object.entries(doc.fields)) {
      out[k] = v.stringValue ?? v.booleanValue ?? v.integerValue ?? null;
    }
  }
  return out;
}

const server = new McpServer({
  name: "schedule-mcp",
  version: "1.0.0",
});

server.tool(
  "add_temp_event",
  "新增一筆臨時行程到課表（同步至 Firestore）。",
  {
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("日期，格式 YYYY-MM-DD"),
    start: z.string().regex(/^\d{2}:\d{2}$/).describe("開始時間，格式 HH:MM（24小時制）"),
    end: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("結束時間，格式 HH:MM（可選）"),
    title: z.string().min(1).max(100).describe("行程標題"),
    sub: z.string().max(120).optional().describe("備註或地點（可選）"),
    tag: z.string().max(20).optional().describe("標籤，預設為「臨時」"),
  },
  async ({ date, start, end, title, sub, tag }) => {
    const payload = {
      fields: toFirestoreFields({
        date,
        start,
        end: end || "",
        title,
        sub: sub || "",
        tag: tag || "臨時",
        createdAt: new Date().toISOString(),
      }),
    };

    const res = await fetch(BASE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        isError: true,
        content: [{ type: "text", text: `Firestore 寫入失敗 (${res.status}): ${errText}` }],
      };
    }

    const created = fromFirestoreDoc(await res.json());
    return {
      content: [
        {
          type: "text",
          text: `已新增臨時行程：${created.date} ${created.start}${created.end ? "-" + created.end : ""} ${created.title}（id: ${created.id}）`,
        },
      ],
    };
  }
);

server.tool(
  "list_temp_events",
  "查詢目前已新增的臨時行程。",
  {
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("篩選特定日期 YYYY-MM-DD（可選）"),
  },
  async ({ date }) => {
    const res = await fetch(`${BASE_URL}?pageSize=100`);
    if (!res.ok) {
      const errText = await res.text();
      return {
        isError: true,
        content: [{ type: "text", text: `Firestore 讀取失敗 (${res.status}): ${errText}` }],
      };
    }

    const json = await res.json();
    let items = (json.documents || []).map(fromFirestoreDoc);
    if (date) {
      items = items.filter((it) => it.date === date);
    }
    items.sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));

    return {
      content: [
        {
          type: "text",
          text: items.length ? JSON.stringify(items, null, 2) : "目前沒有臨時行程。",
        },
      ],
    };
  }
);

server.tool(
  "delete_temp_event",
  "依 ID 刪除一筆臨時行程。",
  {
    id: z.string().min(1).describe("臨時行程的 Firestore document ID"),
  },
  async ({ id }) => {
    const res = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const errText = await res.text();
      return {
        isError: true,
        content: [{ type: "text", text: `Firestore 刪除失敗 (${res.status}): ${errText}` }],
      };
    }
    return {
      content: [{ type: "text", text: `已刪除臨時行程（id: ${id}）。` }],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
