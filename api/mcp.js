const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "schedule-8236b";
const COLLECTION = "temp_events";
const OVERRIDES_COLLECTION = "schedule_overrides";
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${COLLECTION}`;
const OVERRIDES_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${OVERRIDES_COLLECTION}`;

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

const TOOLS = [
  {
    name: "add_temp_event",
    description: "新增一筆臨時行程到課表（同步至 Firestore）。若為一整天的事件可設 allDay: true，將置頂顯示。",
    inputSchema: {
      type: "object",
      required: ["date", "title"],
      properties: {
        date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "日期，格式 YYYY-MM-DD" },
        start: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "開始時間，格式 HH:MM（allDay: true 時可省略）" },
        end: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "結束時間，格式 HH:MM（可選）" },
        title: { type: "string", minLength: 1, maxLength: 100, description: "行程標題" },
        sub: { type: "string", maxLength: 120, description: "備註或地點（可選）" },
        tag: { type: "string", maxLength: 20, description: "標籤，預設為「臨時」或「整日」" },
        allDay: { type: "boolean", description: "是否為整日置頂行程（可選）" },
      },
    },
  },
  {
    name: "list_temp_events",
    description: "查詢目前已新增的臨時行程。",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "篩選特定日期 YYYY-MM-DD（可選）" },
      },
    },
  },
  {
    name: "delete_temp_event",
    description: "依 ID 刪除一筆臨時行程。",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", minLength: 1, description: "臨時行程的 Firestore document ID" },
      },
    },
  },
  {
    name: "override_class",
    description: "調課、代課或停課：覆蓋指定日期與節次（1-8）的科目與老師。",
    inputSchema: {
      type: "object",
      required: ["date", "period", "subj"],
      properties: {
        date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "日期，格式 YYYY-MM-DD" },
        period: { type: "integer", minimum: 1, maximum: 8, description: "節次（1 到 8）" },
        subj: { type: "string", minLength: 1, maxLength: 40, description: "調整後的科目名稱（例如：數學、停課、自習）" },
        teacher: { type: "string", maxLength: 40, description: "授課老師（可選）" },
        note: { type: "string", maxLength: 80, description: "調課備註（可選）" },
      },
    },
  },
  {
    name: "list_class_overrides",
    description: "查詢調課/代課紀錄。",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "篩選特定日期 YYYY-MM-DD（可選）" },
      },
    },
  },
  {
    name: "delete_class_override",
    description: "依 ID 刪除一筆調課紀錄（恢復原課表）。",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", minLength: 1, description: "調課紀錄的 Firestore document ID" },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  if (name === "add_temp_event") {
    const { date, start, end, title, sub, tag, allDay } = args;
    const isAllDay = Boolean(allDay);
    const effectiveStart = start || (isAllDay ? "00:00" : "");
    if (!date || !effectiveStart || !title) {
      return { isError: true, content: [{ type: "text", text: "缺少必要欄位：date, start (或 allDay: true), title" }] };
    }
    const fields = toFirestoreFields({
      date,
      start: effectiveStart,
      end: end || "",
      title,
      sub: sub || "",
      tag: tag || (isAllDay ? "整日" : "臨時"),
      createdAt: new Date().toISOString(),
    });
    if (isAllDay) {
      fields.allDay = { booleanValue: true };
    }
    const res = await fetch(BASE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `Firestore 寫入失敗 (${res.status}): ${await res.text()}` }] };
    }
    const created = fromFirestoreDoc(await res.json());
    return {
      content: [
        {
          type: "text",
          text: isAllDay
            ? `已新增整日置頂行程：${created.date} ${created.title}（id: ${created.id}）`
            : `已新增臨時行程：${created.date} ${created.start}${created.end ? "-" + created.end : ""} ${created.title}（id: ${created.id}）`,
        },
      ],
    };
  }

  if (name === "list_temp_events") {
    const res = await fetch(`${BASE_URL}?pageSize=100`);
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `Firestore 讀取失敗 (${res.status}): ${await res.text()}` }] };
    }
    const json = await res.json();
    let items = (json.documents || []).map(fromFirestoreDoc);
    if (args.date) items = items.filter((it) => it.date === args.date);
    items.sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
    return {
      content: [{ type: "text", text: items.length ? JSON.stringify(items, null, 2) : "目前沒有臨時行程。" }],
    };
  }

  if (name === "delete_temp_event") {
    if (!args.id) {
      return { isError: true, content: [{ type: "text", text: "缺少必要欄位：id" }] };
    }
    const res = await fetch(`${BASE_URL}/${encodeURIComponent(args.id)}`, { method: "DELETE" });
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `Firestore 刪除失敗 (${res.status}): ${await res.text()}` }] };
    }
    return { content: [{ type: "text", text: `已刪除臨時行程（id: ${args.id}）。` }] };
  }

  if (name === "override_class") {
    const { date, period, subj, teacher, note } = args;
    const pNum = Number(period);
    if (!date || !pNum || pNum < 1 || pNum > 8 || !subj) {
      return { isError: true, content: [{ type: "text", text: "缺少必要欄位或節次無效：date, period (1-8), subj" }] };
    }
    const docId = `${date}_p${pNum}`;
    const res = await fetch(`${OVERRIDES_URL}/${encodeURIComponent(docId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: toFirestoreFields({
          date,
          period: String(pNum),
          subj,
          teacher: teacher || "",
          note: note || "",
          updatedAt: new Date().toISOString(),
        }),
      }),
    });
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `調課寫入失敗 (${res.status}): ${await res.text()}` }] };
    }
    const saved = fromFirestoreDoc(await res.json());
    return {
      content: [
        {
          type: "text",
          text: `已調課：${saved.date} 第 ${saved.period} 節 → ${saved.subj}${saved.teacher ? `（${saved.teacher}）` : ""}（id: ${saved.id}）`,
        },
      ],
    };
  }

  if (name === "list_class_overrides") {
    const res = await fetch(`${OVERRIDES_URL}?pageSize=100`);
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `讀取調課失敗 (${res.status}): ${await res.text()}` }] };
    }
    const json = await res.json();
    let items = (json.documents || []).map(fromFirestoreDoc);
    if (args.date) items = items.filter((it) => it.date === args.date);
    items.sort((a, b) => `${a.date} ${a.period}`.localeCompare(`${b.date} ${b.period}`));
    return {
      content: [{ type: "text", text: items.length ? JSON.stringify(items, null, 2) : "目前沒有調課紀錄。" }],
    };
  }

  if (name === "delete_class_override") {
    if (!args.id) {
      return { isError: true, content: [{ type: "text", text: "缺少必要欄位：id" }] };
    }
    const res = await fetch(`${OVERRIDES_URL}/${encodeURIComponent(args.id)}`, { method: "DELETE" });
    if (!res.ok) {
      return { isError: true, content: [{ type: "text", text: `刪除調課失敗 (${res.status}): ${await res.text()}` }] };
    }
    return { content: [{ type: "text", text: `已恢復原課表（id: ${args.id}）。` }] };
  }

  return { isError: true, content: [{ type: "text", text: `未知的工具：${name}` }] };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept, Mcp-Session-Id");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method === "GET") {
    return res.status(200).json({
      name: "schedule-mcp",
      version: "1.1.0",
      status: "ok",
      tools: TOOLS.map((t) => t.name),
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const { jsonrpc = "2.0", id = null, method, params } = body || {};

  if (method === "initialize") {
    return res.status(200).json({
      jsonrpc,
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "schedule-mcp", version: "1.1.0" },
      },
    });
  }

  if (method === "notifications/initialized") {
    return res.status(204).end();
  }

  if (method === "tools/list") {
    return res.status(200).json({
      jsonrpc,
      id,
      result: { tools: TOOLS },
    });
  }

  if (method === "tools/call") {
    const result = await handleToolCall(params?.name, params?.arguments);
    return res.status(200).json({ jsonrpc, id, result });
  }

  return res.status(200).json({
    jsonrpc,
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
};
