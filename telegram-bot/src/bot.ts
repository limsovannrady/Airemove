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

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
  "image/gif": "gif",
};

function getMimeExtension(mimeType: string): string {
  return MIME_TO_EXT[mimeType.toLowerCase()] ?? "jpg";
}

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "👋 *សូមស្វាគមន៍មក Background Remover Bot\\!*\n\n" +
      "🤖 ខ្ញុំប្រើ AI ដើម្បីដកផ្ទៃខាងក្រោយចេញពីរូបភាព ដោយរក្សាគុណភាពខ្ពស់បំផុត\\.\n\n" +
      "📎 *របៀបផ្ញើ \\(សំខាន់ណាស់\\):*\n" +
      "✅ ផ្ញើជា *ឯកសារ \\(File/Document\\)* ← គុណភាពខ្ពស់បំផុត\n" +
      "❌ រូបថតធម្មតា ← Telegram បង្ហាប់, Bot មិនទទួលទេ\n\n" +
      "📌 នៅក្នុង Telegram :\\nចុច 📎 → *ឯកសារ* → ជ្រើស *Gallery ឬ Files* → ផ្ញើ\n\n" +
      "/help \\- ជំនួយ",
    { parse_mode: "MarkdownV2" },
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "📖 *របៀបប្រើប្រាស់:*\n\n" +
      "*ជំហាន ១:* ចុចរូបបន្ទាត់ 📎\n" +
      "*ជំហាន ២:* ជ្រើស *File* \\(មិនមែន Photo\\)\n" +
      "*ជំហាន ៣:* ជ្រើសរូបភាពពី Gallery ឬ Files\n" +
      "*ជំហាន ៤:* ផ្ញើ → Bot ដំណើរការ\n" +
      "*ជំហាន ៥:* ទទួលបាន PNG គ្មានផ្ទៃខាងក្រោយ ✅\n\n" +
      "⚠️ *ចំណាំ:* ផ្ញើជា *File* ប៉ុណ្ណោះ \\- Telegram Photo ត្រូវបានបង្ហាប់ ដែលកាត់បន្ថយគុណភាព\\.\n\n" +
      "*ទម្រង់ដែលអាចប្រើ:* JPG, PNG, WEBP, BMP, TIFF\n\n" +
      "⚙️ *ពាក្យបញ្ជា:*\n" +
      "/start \\- ចាប់ផ្តើម\n" +
      "/help \\- ជំនួយ",
    { parse_mode: "MarkdownV2" },
  );
});

async function processImage(
  chatId: number,
  fileId: string,
  messageId: number,
  mimeType: string,
) {
  const statusMsg = await bot.sendMessage(
    chatId,
    "⏳ កំពុងដំណើរការ (AI Model ខ្ពស់បំផុត)...\nសូមរង់ចាំ ១-៣ នាទី។",
    { reply_to_message_id: messageId },
  );

  const tmpDir = os.tmpdir();
  const ext = getMimeExtension(mimeType);
  const timestamp = Date.now();
  const inputPath = path.join(tmpDir, `input_${timestamp}.${ext}`);
  const outputPath = path.join(tmpDir, `output_${timestamp}.png`);

  try {
    const fileLink = await bot.getFileLink(fileId);

    const response = await fetch(fileLink);
    if (!response.ok) {
      throw new Error(`Failed to download file: ${response.status}`);
    }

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

    const originalSizeKB = Math.round(inputBuffer.length / 1024);
    const resultSizeKB = Math.round(resultBuffer.length / 1024);

    await bot.sendDocument(
      chatId,
      outputPath,
      {
        reply_to_message_id: messageId,
        caption:
          `✅ ដកផ្ទៃខាងក្រោយចេញបានជោគជ័យ!\n` +
          `📁 Format: PNG (lossless)\n` +
          `📥 ទំហំ input: ${originalSizeKB} KB\n` +
          `📤 ទំហំ output: ${resultSizeKB} KB`,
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
      "❌ មិនអាចដំណើរការរូបភាពនេះបានទេ។\nសូមព្យាយាមម្តងទៀតជាមួយរូបភាពផ្សេង។",
      { chat_id: chatId, message_id: statusMsg.message_id },
    );
  } finally {
    if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
}

bot.on("photo", async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    "❌ *មិនទទួលរូបថតធម្មតាទេ\\!*\n\n" +
      "Telegram បង្ហាប់រូបថតស្វ័យប្រវត្តិ ដែលកាត់បន្ថយគុណភាព\\.\n\n" +
      "📎 *សូមផ្ញើជា ឯកសារ \\(File\\):*\n" +
      "ចុច 📎 → *ឯកសារ* → ជ្រើសរូបភាព → ផ្ញើ",
    { reply_to_message_id: msg.message_id, parse_mode: "MarkdownV2" },
  );
});

bot.on("document", async (msg) => {
  const doc = msg.document;
  if (!doc) return;

  const mimeType = doc.mime_type ?? "";
  if (!mimeType.startsWith("image/")) {
    await bot.sendMessage(
      msg.chat.id,
      "⚠️ សូមផ្ញើឯកសារជារូបភាព (JPG, PNG, WEBP, BMP, TIFF)",
      { reply_to_message_id: msg.message_id },
    );
    return;
  }

  const maxSizeBytes = 20 * 1024 * 1024;
  if (doc.file_size && doc.file_size > maxSizeBytes) {
    await bot.sendMessage(
      msg.chat.id,
      "⚠️ រូបភាពធំពេក! ទំហំអតិបរមា 20MB។",
      { reply_to_message_id: msg.message_id },
    );
    return;
  }

  await processImage(msg.chat.id, doc.file_id, msg.message_id, mimeType);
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
