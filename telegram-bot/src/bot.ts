import TelegramBot from "node-telegram-bot-api";
import { removeBackground } from "@imgly/background-removal-node";
import fs from "fs";
import path from "path";
import os from "os";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

console.log("Telegram Background Remover Bot is running...");

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "👋 សូមស្វាគមន៍! ផ្ញើរូបភាពមកខ្ញុំ ហើយខ្ញុំនឹងដកផ្ទៃខាងក្រោយចេញសម្រាប់អ្នក។\n\n" +
      "📌 ដើម្បីទទួលបានរូបភាពគុណភាពខ្ពស់បំផុត សូមផ្ញើរូបភាពជា *ឯកសារ (File/Document)* មិនមែនជារូបថតធម្មតាទេ។\n\n" +
      "📷 ផ្ញើរូបភាពជា រូបថត ឬ ឯកសារ ហើយខ្ញុំនឹងដំណើរការភ្លាមៗ!",
    { parse_mode: "Markdown" },
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "📖 *របៀបប្រើប្រាស់ Bot នេះ:*\n\n" +
      "1️⃣ ផ្ញើរូបភាពជា *ឯកសារ (Document)* ដើម្បីទទួលបានគុណភាពខ្ពស់បំផុត\n" +
      "2️⃣ រង់ចាំខណៈពេលខ្ញុំកំពុងដំណើរការ\n" +
      "3️⃣ ទទួលបានរូបភាព PNG គ្មានផ្ទៃខាងក្រោយ!\n\n" +
      "📌 *ចំណាំ:* ប្រសិនបើផ្ញើជារូបថតធម្មតា Telegram នឹងកាត់បន្ថយគុណភាព។ " +
      "ផ្ញើជា *ឯកសារ* ដើម្បីរក្សាគុណភាពដើម។\n\n" +
      "⚙️ *ពាក្យបញ្ជា:*\n" +
      "/start - ចាប់ផ្តើម Bot\n" +
      "/help - បង្ហាញជំនួយ",
    { parse_mode: "Markdown" },
  );
});

async function processImage(chatId: number, fileId: string, messageId: number) {
  const statusMsg = await bot.sendMessage(
    chatId,
    "⏳ កំពុងដំណើរការរូបភាព (AI Model ខ្ពស់បំផុត)...\nសូមរង់ចាំ ១-៣ នាទី។",
    { reply_to_message_id: messageId },
  );

  const tmpDir = os.tmpdir();
  const inputPath = path.join(tmpDir, `input_${Date.now()}`);
  const outputPath = path.join(tmpDir, `output_${Date.now()}.png`);

  try {
    const fileLink = await bot.getFileLink(fileId);
    const response = await fetch(fileLink);
    const arrayBuffer = await response.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(inputPath, inputBuffer);

    const blob = await removeBackground(inputPath, {
      model: "large",
      proxyToWorker: false,
      output: {
        format: "image/png",
        quality: 1.0,
      },
    });

    const resultBuffer = Buffer.from(await blob.arrayBuffer());
    fs.writeFileSync(outputPath, resultBuffer);

    await bot.sendDocument(
      chatId,
      outputPath,
      {
        reply_to_message_id: messageId,
        caption: "✅ ដកផ្ទៃខាងក្រោយចេញបានជោគជ័យ! 🎉\n📁 ឯកសារ PNG គុណភាពខ្ពស់បំផុត",
      },
      {
        filename: "background_removed.png",
        contentType: "image/png",
      },
    );

    await bot.deleteMessage(chatId, statusMsg.message_id);
  } catch (error) {
    console.error("Error processing image:", error);
    await bot.editMessageText(
      "❌ សូមទោស! មិនអាចដំណើរការរូបភាពនេះបានទេ។ សូមព្យាយាមម្តងទៀតជាមួយរូបភាពផ្សេង។",
      { chat_id: chatId, message_id: statusMsg.message_id },
    );
  } finally {
    if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
}

bot.on("photo", async (msg) => {
  const photo = msg.photo!;
  const largestPhoto = photo[photo.length - 1];

  await bot.sendMessage(
    msg.chat.id,
    "📌 *ណែនាំ:* ដើម្បីទទួលបានគុណភាពខ្ពស់បំផុត សូមផ្ញើរូបភាពជា *ឯកសារ (Document)* " +
      "ព្រោះ Telegram កាត់បន្ថយទំហំរូបថតធម្មតា។ កំពុងដំណើរការ...",
    { reply_to_message_id: msg.message_id, parse_mode: "Markdown" },
  );

  await processImage(msg.chat.id, largestPhoto.file_id, msg.message_id);
});

bot.on("document", async (msg) => {
  const doc = msg.document;
  if (!doc) return;

  const mimeType = doc.mime_type || "";
  if (!mimeType.startsWith("image/")) {
    await bot.sendMessage(
      msg.chat.id,
      "⚠️ សូមផ្ញើឯកសារជារូបភាព (PNG, JPG, WEBP ។ល។)",
      { reply_to_message_id: msg.message_id },
    );
    return;
  }

  await processImage(msg.chat.id, doc.file_id, msg.message_id);
});

bot.on("polling_error", (error) => {
  console.error("Polling error:", error);
});

process.on("SIGINT", () => {
  console.log("Shutting down...");
  bot.stopPolling();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("Shutting down...");
  bot.stopPolling();
  process.exit(0);
});
