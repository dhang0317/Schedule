# Schedule MCP Server

讓 AI 透過 MCP 直接新增、查詢與刪除課表的**臨時行程**（同步至 Firestore `schedule-8236b` 的 `temp_events` collection）。

## 安裝

```bash
cd mcp
npm install
```

## 設定到 MCP Client（Claude Desktop / Cursor / Antigravity）

```json
{
  "mcpServers": {
    "schedule": {
      "command": "node",
      "args": ["/你的路徑/Schedule/mcp/index.js"],
      "env": {
        "FIREBASE_PROJECT_ID": "schedule-8236b"
      }
    }
  }
}
```

## 可用工具

- `add_temp_event`：新增臨時行程（`date`, `start`, `end?`, `title`, `sub?`, `tag?`）
- `list_temp_events`：查詢臨時行程（可選 `date` 篩選）
- `delete_temp_event`：依 `id` 刪除臨時行程
