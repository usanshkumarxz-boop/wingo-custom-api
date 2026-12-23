const express = require("express");
const axios = require("axios");
const admin = require("firebase-admin");

// Firebase Setup
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://start-7868c-default-rtdb.firebaseio.com"
});

const db = admin.database();
const app = express();
const PORT = process.env.PORT || 3000;

// 🔥 Original APIs
const API_URL_30S = "https://draw.ar-lottery01.com/WinGo/WinGo_30S/GetHistoryIssuePage.json";
const API_URL_1M  = "https://draw.ar-lottery01.com/WinGo/WinGo_1M/GetHistoryIssuePage.json";

app.get("/", (req, res) => {
  res.send("🤖 WinGo 30S & 1M Custom API is Running 24/7!");
});

// 🔥 30S API
app.get("/api/history", async (req, res) => {
  try {
    const historyRef = db.ref("wingo_db/history");
    const snapshot = await historyRef.once("value");
    const data = snapshot.val() || {};
    let records = Object.values(data).sort((a, b) => a.period > b.period ? -1 : 1);
    records = records.slice(0, 250);
    res.json({
      status: true,
      message: "WinGo 30S Latest 250 Records",
      total_records: records.length,
      data: records
    });
  } catch (error) {
    res.status(500).json({ status: false, error: error.message });
  }
});

// 🔥 1M API (Naya)
app.get("/api/history-1m", async (req, res) => {
  try {
    const historyRef = db.ref("wingo_1m_db/history");
    const snapshot = await historyRef.once("value");
    const data = snapshot.val() || {};
    let records = Object.values(data).sort((a, b) => a.period > b.period ? -1 : 1);
    records = records.slice(0, 250);
    res.json({
      status: true,
      message: "WinGo 1M Latest 250 Records",
      total_records: records.length,
      data: records
    });
  } catch (error) {
    res.status(500).json({ status: false, error: error.message });
  }
});

// 🔥 Common Sync Function
async function syncData(apiUrl, dbPath, gameName) {
  try {
    console.log(`⏰ [${gameName}] Fetching data...`);

    // 🔥 No-Cache Headers add kiye hain
    const response = await axios.get(apiUrl + "?ts=" + Date.now(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Expires": "0"
      }
    });

    const list = response.data.list || (response.data.data && response.data.data.list);
    if (!list || list.length === 0) return;

    const historyRef = db.ref(dbPath + "/history");
    const snapshot = await historyRef.once("value");
    let existingData = snapshot.val() || {};
    let updates = {};
    let newCount = 0;

    for (const item of list) {
      const period = item.issueNumber || item.period || item.drawNo;
      const number = parseInt(item.number ?? item.winNumber ?? item.result);

      if (!period || isNaN(number) || number < 0 || number > 9) continue;

      if (!existingData[period]) {
        updates[period] = {
          period: period,
          number: number,
          bigSmall: number >= 5 ? "B" : "S",
          color: item.color || "green",
          ts: Date.now()
        };
        existingData[period] = true;
        newCount++;
      }
    }

    if (newCount > 0) {
      await historyRef.update(updates);
      console.log(`✅ [${gameName}] Added ${newCount} new records.`);
    } else {
      console.log(`ℹ️ [${gameName}] No new records.`);
    }

    // 🔥 250 Records Limit
    const allKeys = Object.keys(existingData);
    if (allKeys.length > 250) {
      allKeys.sort((a, b) => b > a ? 1 : -1);
      const keysToRemove = allKeys.slice(250);
      const removeUpdates = {};
      keysToRemove.forEach(key => { removeUpdates[key] = null; });
      await historyRef.update(removeUpdates);
      console.log(`✂️ [${gameName}] Trimmed old records. Total is now 250.`);
    }

  } catch (error) {
    console.error(`❌ [${gameName}] Sync Error:`, error.message);
  }
}

// ⏱️ 30S: Har 30 second me
setInterval(() => syncData(API_URL_30S, "wingo_db", "WinGo 30S"), 30000);

// ⏱️ 1M: Har 10 second me (Fast fetch ke liye) 🔥
setInterval(() => syncData(API_URL_1M, "wingo_1m_db", "WinGo 1M"), 10000);

// Turant start karo
syncData(API_URL_30S, "wingo_db", "WinGo 30S");
syncData(API_URL_1M, "wingo_1m_db", "WinGo 1M");

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`🌐 30S API: /api/history`);
  console.log(`🌐 1M  API: /api/history-1m`);
});
