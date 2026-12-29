const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "schedule-8236b";
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function getTaipeiDateStr() {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date());
}

function getTaipeiWeekday() {
  const fmt = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    weekday: "short",
  });
  return fmt.format(new Date());
}

function fromDoc(doc) {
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

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();

  const today = getTaipeiDateStr();
  const weekday = getTaipeiWeekday();
  let isOddWeek = true;
  let events = [];

  try {
    const sRes = await fetch(`${BASE_URL}/settings/schedule`);
    if (sRes.ok) {
      const sDoc = fromDoc(await sRes.json());
      if (typeof sDoc.isOddWeek === "boolean") isOddWeek = sDoc.isOddWeek;
    }
  } catch (_) {}

  try {
    const eRes = await fetch(`${BASE_URL}/temp_events?pageSize=100`);
    if (eRes.ok) {
      const eJson = await eRes.json();
      events = (eJson.documents || [])
        .map(fromDoc)
        .filter((e) => e.date === today)
        .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
    }
  } catch (_) {}

  return res.status(200).json({
    date: today,
    weekday,
    isOddWeek,
    parityLabel: isOddWeek ? "單週" : "雙週",
    events,
  });
};
