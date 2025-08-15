require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const cors = require("cors");

const app = express();
app.use(bodyParser.json());
app.use(cors());

const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.error("❌ MONGO_URI not found in .env file");
  process.exit(1);
}

mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("  MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Connection Error:", err));

const MessageSchema = new mongoose.Schema({
  wa_id: String,
  name: String,
  text: mongoose.Schema.Types.Mixed,
  from: String,
  timestamp: Date,
  direction: String,
  delivery_status: String,
  message_id: String,
});

const Message = mongoose.model("Message", MessageSchema, "processed_messages");

//   Messages endpoint
app.get("/messages/:waId", async (req, res) => {
  const { waId } = req.params;
  const businessNumber = process.env.BUSINESS_NUMBER || "918329446654";

  try {
    const msgs = await Message.find({ wa_id: waId }).sort({ timestamp: 1 });
    const formatted = msgs.map((m) => ({
      message_id: m.message_id,
      text: m.text,
      timestamp: m.timestamp,
      direction: m.from === businessNumber ? "sent" : "received",
      delivery_status: (m.delivery_status || "sent").toLowerCase(),
    }));
    res.json(formatted);
  } catch (err) {
    console.error("❌ Error fetching messages:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

//   Webhook endpoint
app.post("/webhook", async (req, res) => {
  const payload = req.body;
  try {
    const change = payload.metaData?.entry?.[0]?.changes?.[0];
    const value = change?.value;
    const businessNumber = value?.metadata?.display_phone_number;

    // Save new messages
    if (value?.messages && value.messages.length > 0) {
      const messageObj = value.messages[0];
      const contact = value.contacts?.[0] || {};
      const from = messageObj.from;
      const wa_id = contact.wa_id || from;
      const name = contact.profile?.name || "Unknown";
      const direction = from === businessNumber ? "sent" : "received";
      const textValue =
        messageObj.text && messageObj.text.body
          ? messageObj.text.body
          : typeof messageObj.text === "string"
          ? messageObj.text
          : "";
      const ts = messageObj.timestamp
        ? new Date(parseInt(messageObj.timestamp, 10) * 1000)
        : new Date();

      await Message.updateOne(
        { message_id: messageObj.id },
        {
          $setOnInsert: {
            wa_id,
            name,
            from,
            text: textValue,
            timestamp: ts,
            direction,
            delivery_status: "sent",
            message_id: messageObj.id,
          },
        },
        { upsert: true }
      );

      console.log(`  Upserted message ${messageObj.id} (${direction})`);
    }

    // Update status
    if (value?.statuses && value.statuses.length > 0) {
      const statusObj = value.statuses[0];
      const msgId = statusObj.id || statusObj.meta_msg_id;
      const status = statusObj.status;
      if (msgId) {
        await Message.updateOne(
          { message_id: msgId },
          { $set: { delivery_status: status } }
        );
        console.log(`  Updated delivery_status for ${msgId} → ${status}`);
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error("❌ Error processing payload:", err);
    res.sendStatus(500);
  }
});

//   Conversations endpoint
app.get("/conversations", async (req, res) => {
  const businessNumber = process.env.BUSINESS_NUMBER || "918329446654";
  const messages = await Message.find({}).sort({ timestamp: 1 }).lean();
  const grouped = {};

  messages.forEach((m) => {
    if (!grouped[m.wa_id]) {
      grouped[m.wa_id] = { wa_id: m.wa_id, name: m.name, messages: [] };
    }
    grouped[m.wa_id].messages.push({
      message_id: m.message_id,
      text: m.text,
      timestamp: m.timestamp,
      direction: m.from === businessNumber ? "sent" : "received",
      delivery_status: (m.delivery_status || "sent").toLowerCase(),
    });
  });

  res.json(Object.values(grouped));
});

//   Send message endpoint
app.post("/send", async (req, res) => {
  const { wa_id, name, text } = req.body;
  const businessNumber = process.env.BUSINESS_NUMBER || "918329446654";
  const newMessage = await Message.create({
    wa_id,
    name,
    text: text || "",
    from: businessNumber,
    timestamp: new Date(),
    direction: "sent",
    delivery_status: "sent",
    message_id: Date.now().toString(),
  });
  res.json({
    message_id: newMessage.message_id,
    text: newMessage.text,
    timestamp: newMessage.timestamp,
    direction: newMessage.direction,
    status: (newMessage.delivery_status || "sent").toLowerCase(),
    wa_id: newMessage.wa_id,
    from: newMessage.from,
  });
});

// Server listen
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
