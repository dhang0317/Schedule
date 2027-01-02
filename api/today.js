const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "schedule-8236b";
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

const SCHOOL_CLASSES = {
  1: [
    { subj: "生物", teacher: "陳郁蕙" },
    { subj: "生物", teacher: "陳郁蕙" },
    { subj: "物理", teacher: "蔡汶鴻" },
    { subj: "國防", teacher: "黃柏翔" },
    { subj: "英文", teacher: "林玠薰" },
    "DYNAMIC_MON_GROUP",
    "DYNAMIC_MON_GROUP",
    null,
  ],
  2: [
    { subj: "英文", teacher: "林玠薰" },
    { subj: "英文", teacher: "林玠薰" },
    { subj: "音樂", teacher: "張毓淇" },
    { subj: "數學", teacher: "簡子豪" },
    { subj: "國文", teacher: "方獻儀" },
    { subj: "國文", teacher: "方獻儀" },
    { subj: "歷史", teacher: "黃寶慧" },
    { subj: "化學", teacher: "胡雅蕙" },
  ],
  3: [
    { subj: "物理", teacher: "蔡汶鴻" },
    { subj: "物理", teacher: "蔡汶鴻" },
    { subj: "體育", teacher: "余姿穎" },
    { subj: "體育", teacher: "余姿穎" },
    { subj: "化學", teacher: "胡雅蕙" },
    { subj: "化學", teacher: "胡雅蕙" },
    { subj: "國文", teacher: "方獻儀" },
    "DYNAMIC_WED_P8",
  ],
  4: [
    { subj: "國文", teacher: "方獻儀" },
    { subj: "英文", teacher: "林玠薰" },
    { subj: "自主學習", teacher: "" },
    { subj: "自主學習", teacher: "" },
    { subj: "地理", teacher: "陳加奇" },
    { subj: "數學", teacher: "簡子豪" },
    { subj: "數學", teacher: "簡子豪" },
    null,
  ],
  5: [
    { subj: "化學探究", teacher: "胡雅蕙、陳郁蕙" },
    { subj: "化學探究", teacher: "胡雅蕙、陳郁蕙" },
    { subj: "地理", teacher: "陳加奇" },
    { subj: "數學", teacher: "簡子豪" },
    { subj: "歷史", teacher: "黃寶慧" },
    { subj: "專題", teacher: "" },
    { subj: "專題", teacher: "" },
    { subj: "生物", teacher: "陳郁蕙" },
  ],
};

const DEFAULT_PERIOD_TIMES = [
  { num: 1, start: "08:05", end: "08:55" },
  { num: 2, start: "09:05", end: "09:55" },
  { num: 3, start: "10:15", end: "11:05" },
  { num: 4, start: "11:15", end: "12:05" },
  { num: 5, start: "13:10", end: "14:00" },
  { num: 6, start: "14:10", end: "15:00" },
  { num: 7, start: "15:10", end: "16:00" },
  { num: 8, start: "16:10", end: "17:00" },
];

function toMin(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  return h * 60 + m;
}

function getGroupActivityForMonday(mondayDateStr, cfg) {
  const ga = (cfg && cfg.groupActivity) || {};
  if (ga.enabled === false) return "團體活動";
  const anchorStr = ga.anchorMonday || "2027-01-04";
  const anchorLabel = ga.anchorLabel || "社團";
  const altLabel = ga.alternateLabel || "集會";
  const [ay, am, ad] = anchorStr.split("-").map(Number);
  const [my, mm, md] = mondayDateStr.split("-").map(Number);
  const diffDays = Math.round((Date.UTC(my, mm - 1, md) - Date.UTC(ay, am - 1, ad)) / 86400000);
  const diffWeeks = Math.floor(diffDays / 7);
  return Math.abs(diffWeeks) % 2 === 0 ? anchorLabel : altLabel;
}

function getTaipeiNow() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const timeStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const weekdayShort = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    weekday: "short",
  }).format(now);
  const weekdayEn = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    weekday: "short",
  }).format(now);
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { dateStr, timeStr, weekdayShort, dayOfWeek: dayMap[weekdayEn] ?? 0 };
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

  const { dateStr: today, timeStr: nowTime, weekdayShort: weekday, dayOfWeek } = getTaipeiNow();
  const nowMin = toMin(nowTime);
  let isOddWeek = true;
  let events = [];
  let overrides = [];
  let appConfig = {};

  try {
    const cRes = await fetch(`${BASE_URL}/settings/config`);
    if (cRes.ok) {
      const cDoc = fromDoc(await cRes.json());
      if (cDoc.json) appConfig = JSON.parse(cDoc.json);
    }
  } catch (_) {}

  const mode = appConfig.mode || "normal";
  const periodTimes = Array.isArray(appConfig.periodTimes) && appConfig.periodTimes.length === 8
    ? appConfig.periodTimes.map((pt, i) => ({ num: Number(pt.num || i + 1), start: pt.start, end: pt.end }))
    : DEFAULT_PERIOD_TIMES;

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

  // Compute Mon-Fri date strings for the current week
  const [ty, tm, td] = today.split("-").map(Number);
  const baseUtc = new Date(Date.UTC(ty, tm - 1, td));
  const currOffset = dayOfWeek === 0 ? 7 : dayOfWeek;
  const weekDates = {};
  for (let d = 1; d <= 5; d++) {
    const dt = new Date(baseUtc);
    dt.setUTCDate(dt.getUTCDate() + (d - currOffset));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    weekDates[d] = `${yy}-${mm}-${dd}`;
  }

  const mondayGroupLabel = getGroupActivityForMonday(weekDates[1], appConfig);

  let allOverrides = [];
  try {
    const oRes = await fetch(`${BASE_URL}/schedule_overrides?pageSize=100`);
    if (oRes.ok) {
      const oJson = await oRes.json();
      allOverrides = (oJson.documents || []).map(fromDoc);
      overrides = allOverrides.filter((o) => o.date === today);
    }
  } catch (_) {}

  const overrideMap = {};
  for (const o of overrides) overrideMap[String(o.period)] = o;

  const weekOverrideMap = {};
  for (const o of allOverrides) weekOverrideMap[`${o.date}_p${o.period}`] = o;

  let currentPeriod = 0;
  if (mode !== "vacation") {
    for (const pt of periodTimes) {
      if (nowMin >= toMin(pt.start) && nowMin < toMin(pt.end)) {
        currentPeriod = pt.num;
        break;
      }
    }
  }

  const resolveItem = (item, idx) => {
    if (item === "DYNAMIC_WED_P8") {
      return isOddWeek
        ? { subj: "國文", teacher: "方獻儀" }
        : { subj: "英文", teacher: "林玠薰" };
    }
    if (item === "DYNAMIC_MON_GROUP") {
      return { subj: mondayGroupLabel, teacher: idx === 5 ? "林玠薰" : "" };
    }
    return item;
  };

  const baseList = mode === "vacation" ? [] : (SCHOOL_CLASSES[dayOfWeek] || []);
  const classes = periodTimes.map((pt, idx) => {
    const item = resolveItem(baseList[idx] ?? null, idx);
    const ov = overrideMap[String(pt.num)];
    const subj = ov ? ov.subj : item ? item.subj : "";
    const teacher = ov ? (ov.teacher || "") : item ? (item.teacher || "") : "";
    return {
      period: pt.num,
      start: pt.start,
      end: pt.end,
      subj,
      teacher,
      isOverridden: Boolean(ov),
      isCurrent: pt.num === currentPeriod,
      note: ov ? (ov.note || "") : "",
    };
  });

  const weekClasses = periodTimes.map((pt, idx) => {
    const cols = [];
    for (let d = 1; d <= 5; d++) {
      const dList = mode === "vacation" ? [] : (SCHOOL_CLASSES[d] || []);
      const item = resolveItem(dList[idx] ?? null, idx);
      const ov = weekOverrideMap[`${weekDates[d]}_p${pt.num}`];
      const subj = ov ? ov.subj : item ? item.subj : "";
      cols.push({
        day: d,
        subj,
        isOverridden: Boolean(ov),
        isCurrent: d === dayOfWeek && pt.num === currentPeriod,
        isToday: d === dayOfWeek,
      });
    }
    return { period: pt.num, start: pt.start, end: pt.end, cols };
  });

  return res.status(200).json({
    date: today,
    weekday,
    nowTime,
    dayOfWeek,
    mode,
    isOddWeek,
    parityLabel: mode === "vacation" ? (appConfig.vacationLabel || "寒暑假") : (isOddWeek ? "單週" : "雙週"),
    mondayGroupLabel,
    currentPeriod,
    classes,
    weekClasses,
    overrides,
    events,
  });
};
