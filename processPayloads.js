// processPayloads.js
const fs = require("fs");
const path = require("path");
const axios = require("axios");

const payloadDir = path.join(__dirname, "payloads");
const files = fs.readdirSync(payloadDir).filter((f) => f.endsWith(".json"));

(async () => {
  for (const file of files) {
    const raw = fs.readFileSync(path.join(payloadDir, file), "utf-8");
    const json = JSON.parse(raw);
    console.log(`📦 Sending ${file} ...`);
    try {
      await axios.post("http://localhost:5000/webhook", json);
      console.log(`Processed ${file}`);
    } catch (err) {
      console.error(` Error ${file}:`, err.message);
    }
  }
})();
