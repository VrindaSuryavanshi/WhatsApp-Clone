// dedupeMessages.js
const mongoose = require("mongoose");

const MONGO_URI =
  "mongodb+srv://chatadmin:chatAdmin123@cluster0.d9mwufu.mongodb.net/whatsapp";

const MessageSchema = new mongoose.Schema({}, { strict: false });
const Message = mongoose.model("Message", MessageSchema, "processed_messages");

(async () => {
  try {
    await mongoose.connect(MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ Connected to MongoDB");

    const duplicates = await Message.aggregate([
      {
        $group: {
          _id: "$message_id",
          ids: { $push: "$_id" },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
    ]);

    console.log(`📌 Found ${duplicates.length} duplicate groups`);

    for (const dup of duplicates) {
      // Keep first document, delete the rest
      dup.ids.shift();
      await Message.deleteMany({ _id: { $in: dup.ids } });
    }

    console.log("✅ Duplicates removed successfully");
    process.exit();
  } catch (err) {
    console.error("❌ Error:", err);
    process.exit(1);
  }
})();
