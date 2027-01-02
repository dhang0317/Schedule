const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "schedule-8236b";
const BASE_DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const BASE_URL = `${BASE_DOCS}/temp_events`;
const OVERRIDES_URL = `${BASE_DOCS}/schedule_overrides`;
const CONFIG_URL = `${BASE_DOCS}/settings/config`;

const DEFAULT_CONFIG = {
  appTitle: "213 課表",
  defaultView: "week", // "week" | "month" | "day"
  mode: "normal", // "normal" | "vacation" | "exam"
  vacationLabel: "寒暑假",
  examLabel: "段考倒數",
  examDate: "2027-01-15",
  // Monday P6/P7 團體活動 alternation: 2027-01-04 week is 社團, next week 2027-01-11 is 集會
  groupActivity: {
    enabled: true,
    anchorMonday: "2027-01-04",
    anchorLabel: "社團",
    alternateLabel: "集會",
  },
  theme: {
    bg: "#000000",
    surface: "#0A0A0A",
    surfaceElevated: "#141414",
    border: "#242424",
    borderStrong: "#3A3A3A",
    textPrimary: "#F0F0F0",
    textSecondary: "#8A8A8A",
    textMuted: "#5A5A5A",
    accent: "#FFFFFF",
    accentSoft: "#1F1F1F",
  },
  layout: {
    borderWidth: "1px",
    lineWidth: "1px",
    radius: "10px",
    cardRadius: "6px",
    gap: "6px",
    paddingX: "6px",
    fontScale: 1,
    dotSize: "5px",
  },
  notifications: {
    enabled: false,
    leadMinutes: 5,
    notifyClasses: true,
    notifyTempEvents: true,
    notifyCram: true,
    notifyAllDay: true,
    quietStart: "23:00",
    quietEnd: "06:00",
  },
  periodTimes: [
    { num: "1", start: "08:05", end: "08:55" },
    { num: "2", start: "09:05", end: "09:55" },
    { num: "3", start: "10:15", end: "11:05" },
    { num: "4", start: "11:15", end: "12:05" },
    { num: "5", start: "13:10", end: "14:00" },
    { num: "6", start: "14:10", end: "15:00" },
    { num: "7", start: "15:10", end: "16:00" },
    { num: "8", start: "16:10", end: "17:00" },
  ],
  vacationSchedule: [
    { start: "08:30", end: "", title: "起床", sub: "", tag: "假日", subtle: true },
    { start: "10:00", end: "12:00", title: "自主複習 / 興趣", sub: "", tag: "假期" },
    { start: "14:00", end: "17:00", title: "自由時間", sub: "", tag: "假期" },
  ],
  examNote: "段考模式：專注複習與考程",
  customCss: "",
};

function deepMerge(target, source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return source !== undefined ? source : target;
  }
  const out = Object.assign({}, target);
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === "object" && !Array.isArray(val) && target && typeof target[key] === "object" && !Array.isArray(target[key])) {
      out[key] = deepMerge(target[key], val);
    } else if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

function toFirestoreFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "boolean") {
      fields[key] = { booleanValue: value };
    } else {
      fields[key] = { stringValue: String(value) };
    }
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

async function readAppConfig() {
  try {
    const res = await fetch(CONFIG_URL);
    if (!res.ok) return DEFAULT_CONFIG;
    const doc = fromFirestoreDoc(await res.json());
    if (doc.json) {
      const parsed = JSON.parse(doc.json);
      return deepMerge(DEFAULT_CONFIG, parsed);
    }
  } catch (_) {}
  return DEFAULT_CONFIG;
}

async function writeAppConfig(cfg) {
  const res = await fetch(CONFIG_URL, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        json: { stringValue: JSON.stringify(cfg) },
        mode: { stringValue: String(cfg.mode || "normal") },
        defaultView: { stringValue: String(cfg.defaultView || "week") },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Firestore 寫入設定失敗 (${res.status}): ${await res.text()}`);
  }
  return cfg;
}

const TOOLS = [
  {
    name: "get_app_config",
    description: "讀取整個 Schedule App 的完整設定（包含主題顏色、線條粗細、圓角、間距、字體比例、預設畫面、模式 normal/vacation/exam、週一團體活動輪替、通知設定、節次時間、自訂 CSS）。",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "update_app_config",
    description: "以 deep-merge 方式修改 App 的任何細節：大到 defaultView（week/month/day）、mode（normal/vacation/exam）、theme（顏色）、layout（線條粗細 lineWidth/borderWidth、圓角 radius、間距 gap、字體 fontScale、點大小 dotSize），小到 periodTimes、examDate、groupActivity（社團/集會輪替）、notifications（通知設定）、vacationSchedule、customCss。",
    inputSchema: {
      type: "object",
      required: ["patch"],
      properties: {
        patch: {
          type: "object",
          description: "要合併更新的設定物件（支援巢狀，例如 { theme: { accent: '#00FFAA' }, layout: { lineWidth: '2px' } }）",
        },
      },
    },
  },
  {
    name: "set_mode",
    description: "快速切換 App 模式：normal（平常上課）、vacation（寒暑假無上課）、exam（段考適配模式）。",
    inputSchema: {
      type: "object",
      required: ["mode"],
      properties: {
        mode: { type: "string", enum: ["normal", "vacation", "exam"], description: "目標模式" },
        vacationLabel: { type: "string", description: "寒暑假標籤文字，例如 暑假 / 寒假（可選）" },
        examDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "段考日期 YYYY-MM-DD（可選）" },
        examNote: { type: "string", description: "段考備註文字（可選）" },
      },
    },
  },
  {
    name: "reset_app_config",
    description: "將 App 的外觀與進階設定重設回預設值。",
    inputSchema: { type: "object", properties: {} },
  },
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
    name: "add_temp_events_batch",
    description: "批次新增多筆臨時行程（一次匯入多筆，適合 AI 排好一整天或整週行程）。",
    inputSchema: {
      type: "object",
      required: ["events"],
      properties: {
        events: {
          type: "array",
          minItems: 1,
          maxItems: 30,
          items: {
            type: "object",
            required: ["date", "title"],
            properties: {
              date: { type: "string" },
              start: { type: "string" },
              end: { type: "string" },
              title: { type: "string" },
              sub: { type: "string" },
              tag: { type: "string" },
              allDay: { type: "boolean" },
            },
          },
        },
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

async function createSingleEvent(args) {
  const { date, start, end, title, sub, tag, allDay } = args;
  const isAllDay = Boolean(allDay);
  const effectiveStart = start || (isAllDay ? "00:00" : "");
  if (!date || !effectiveStart || !title) {
    throw new Error("缺少必要欄位：date, start (或 allDay: true), title");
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
  if (isAllDay) fields.allDay = { booleanValue: true };
  const res = await fetch(BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    throw new Error(`Firestore 寫入失敗 (${res.status}): ${await res.text()}`);
  }
  return { created: fromFirestoreDoc(await res.json()), isAllDay };
}

async function handleToolCall(name, args = {}) {
  try {
    if (name === "get_app_config") {
      const cfg = await readAppConfig();
      return { content: [{ type: "text", text: JSON.stringify(cfg, null, 2) }] };
    }

    if (name === "update_app_config") {
      if (!args.patch || typeof args.patch !== "object") {
        return { isError: true, content: [{ type: "text", text: "缺少 patch 物件" }] };
      }
      const current = await readAppConfig();
      const updated = deepMerge(current, args.patch);
      await writeAppConfig(updated);
      return { content: [{ type: "text", text: "已更新 App 設定：\n" + JSON.stringify(updated, null, 2) }] };
    }

    if (name === "set_mode") {
      const current = await readAppConfig();
      const patch = { mode: args.mode };
      if (args.vacationLabel) patch.vacationLabel = args.vacationLabel;
      if (args.examDate) patch.examDate = args.examDate;
      if (args.examNote) patch.examNote = args.examNote;
      const updated = deepMerge(current, patch);
      await writeAppConfig(updated);
      return { content: [{ type: "text", text: `已切換模式為：${updated.mode}` }] };
    }

    if (name === "reset_app_config") {
      await writeAppConfig(DEFAULT_CONFIG);
      return { content: [{ type: "text", text: "已將 App 設定重設回預設值。" }] };
    }

    if (name === "add_temp_event") {
      const { created, isAllDay } = await createSingleEvent(args);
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

    if (name === "add_temp_events_batch") {
      const list = Array.isArray(args.events) ? args.events : [];
      if (!list.length) {
        return { isError: true, content: [{ type: "text", text: "events 陣列不能為空" }] };
      }
      const results = [];
      for (const item of list) {
        const { created } = await createSingleEvent(item);
        results.push(`${created.date} ${created.allDay ? "整日" : created.start} ${created.title} (id: ${created.id})`);
      }
      return {
        content: [{ type: "text", text: `已批次新增 ${results.length} 筆行程：\n` + results.join("\n") }],
      };
    }

    if (name === "list_temp_events") {
      const res = await fetch(`${BASE_URL}?pageSize=200`);
      if (!res.ok) {
        return { isError: true, content: [{ type: "text", text: `Firestore 讀取失敗 (${res.status}): ${await res.text()}` }] };
      }
      const json = await res.json();
      let items = (json.documents || []).map(fromFirestoreDoc);
      if (args.date) items = items.filter((it) => it.date === args.date);
      items.sort((a, b) => `${a.date} ${a.allDay ? "00:00" : a.start}`.localeCompare(`${b.date} ${b.allDay ? "00:00" : b.start}`));
      return {
        content: [{ type: "text", text: items.length ? JSON.stringify(items, null, 2) : "目前沒有臨時行程。" }],
      };
    }

    if (name === "delete_temp_event") {
      if (!args.id) return { isError: true, content: [{ type: "text", text: "缺少必要欄位：id" }] };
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
      if (!args.id) return { isError: true, content: [{ type: "text", text: "缺少必要欄位：id" }] };
      const res = await fetch(`${OVERRIDES_URL}/${encodeURIComponent(args.id)}`, { method: "DELETE" });
      if (!res.ok) {
        return { isError: true, content: [{ type: "text", text: `刪除調課失敗 (${res.status}): ${await res.text()}` }] };
      }
      return { content: [{ type: "text", text: `已恢復原課表（id: ${args.id}）。` }] };
    }

    return { isError: true, content: [{ type: "text", text: `未知的工具：${name}` }] };
  } catch (err) {
    return { isError: true, content: [{ type: "text", text: String(err.message || err) }] };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept, Mcp-Session-Id");

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method === "GET") {
    return res.status(200).json({
      name: "schedule-mcp",
      version: "2.0.0",
      status: "ok",
      tools: TOOLS.map((t) => t.name),
    });
  }

  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const { jsonrpc = "2.0", id = null, method, params } = body || {};

  if (method === "initialize") {
    return res.status(200).json({
      jsonrpc,
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "schedule-mcp", version: "2.0.0" },
      },
    });
  }

  if (method === "notifications/initialized") return res.status(204).end();

  if (method === "tools/list") {
    return res.status(200).json({ jsonrpc, id, result: { tools: TOOLS } });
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
