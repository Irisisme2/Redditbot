import express from "express";
import cors from "cors";
import fs from "fs/promises"; 
import path from "path";      
import { runBot } from "./bot.js";
import { exec } from "child_process"; 

const profilesFolder = "./profiles";
const app = express();
app.use(cors());
app.use(express.json());

app.get("/profiles", async (req, res) => {
  try {
    const files = await fs.readdir(profilesFolder);
    const profiles = files.filter(f => f.endsWith(".json")).map(f => path.basename(f, ".json"));
    res.json(profiles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Nie udało się pobrać profili" });
  }
});

app.get("/run-bot-sse", async (req, res) => {
  const { profileName, durationMinutes, chosenSubs, maxComments, maxUpvotes } = req.query;


  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const sendLog = (msg) => {
    res.write(`data: ${msg.replace(/\n/g, "\\n")}\n\n`);
  };

  try {
    await runBot({
      profileName,
      durationMinutes: parseInt(durationMinutes),
      chosenSubs: chosenSubs.split(","),
      limits: { maxComments: parseInt(maxComments), maxUpvotes: parseInt(maxUpvotes) },
      logCb: sendLog,
    });
    sendLog("✅ Bot zakończył działanie");
    res.write("event: end\ndata: end\n\n");
    res.end();
  } catch (err) {
  console.error(err);
  sendLog(`❌ Błąd: ${err.message || JSON.stringify(err)}`);
  res.end();
  }
});

app.listen(3001, () => {
  console.log("Backend działa na http://localhost:3001");
});
