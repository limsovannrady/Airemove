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
    "👋 សូមស្វាគមន៍!\n\n" +
      "📎 ផ្ញើរូបភាពជា *ឯកសារ (File)* ហើយខ្ញុំនឹងដកផ្ទៃខាងក្រោយចេញ។\n\n" +
      "របៀបផ្ញើ:\nចុច 📎 → ឯកសារ → ជ្រើសរូបភាព → ផ្ញើ\n\n" +
      "/help - ជំនួយ",
    { parse_mode: "Markdown" },
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "📖 *របៀបប្រើ:*\n\n" +
      "1. ចុច 📎 → *ឯកសារ* (File)\n" +
      "2. ជ្រើសរូបភាព (JPG, PNG, WEBP...)\n" +
      "3. ផ្ញើ → ទទួល PNG គ្មានផ្ទៃខាងក្រោយ\n\n" +
      "⚠️ ផ្ញើជា *ឯកសារ* ប៉ុណ្ណោះ (មិនមែន Photo)\n" +
      "ព្រោះ Telegram បង្ហាប់ Photo ស្វ័យប្រវត្តិ។\n\n" +
      "/start - ចាប់ផ្តើម\n/help - ជំនួយ",
    { parse_mode: "Markdown" },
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
    "⏳ កំពុងដំណើរការ... (AI Model ខ្ពស់បំផុត)\nសូមរង់ចាំ ១-៣ នាទី។",
    { reply_to_message_id: messageId },
  );

  const tmpDir = os.tmpdir();
  const ext = getMimeExtension(mimeType);
  const timestamp = Date.now();
  const inputPath = path.join(tmpDir, `input_${timestamp}.${ext}`);
  const outputPath = path.join(tmpDir, `output_${timestamp}.png`);

  try {
    console.log(`[${timestamp}] Downloading file... mime=${mimeType} ext=${ext}`);
    const fileLink = await bot.getFileLink(fileId);
    const response = await fetch(fileLink);
    if (!response.ok) {
      throw new Error(`Download failed: HTTP ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(inputPath, inputBuffer);
    console.log(`[${timestamp}] Downloaded: ${inputBuffer.length} bytes → ${inputPath}`);

    console.log(`[${timestamp}] Starting background removal...`);
    const blob = await removeBackground(inputPath, {
      model: "large",
      output: {
        format: "image/png",
        quality: 1.0,
      },
    });
    console.log(`[${timestamp}] Background removal done. Blob size: ${blob.size}`);

    const resultBuffer = Buffer.from(await blob.arrayBuffer());
    fs.writeFileSync(outputPath, resultBuffer);

    const originalSizeKB = Math.round(inputBuffer.length / 1024);
    const resultSizeKB = Math.round(resultBuffer.length / 1024);
    console.log(`[${timestamp}] Output saved: ${resultBuffer.length} bytes → ${outputPath}`);

    await bot.sendDocument(
      chatId,
      outputPath,
      {
        reply_to_message_id: messageId,
        caption:
          `✅ ដកផ្ទៃខាងក្រោយចេញបានជោគជ័យ!\n` +
          `📁 Format: PNG (lossless)\n` +
          `📥 Input: ${originalSizeKB} KB → 📤 Output: ${resultSizeKB} KB`,
      },
      {
        filename: "background_removed.png",
        contentType: "image/png",
      },
    );

    await bot.deleteMessage(chatId, statusMsg.message_id);
  } catch (error: unknown) {
    const errMsg = error instanceof Error
      ? `${error.message}\n${error.stack ?? ""}`
      : String(error);
    console.error(`[${timestamp}] Error processing image:\n${errMsg}`);

    await bot.editMessageText(
      "❌ មិនអាចដំណើរការរូបភាពបានទេ។\nសូមព្យាយាមម្តងទៀត ឬផ្ញើជា JPG/PNG ។",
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
    "❌ *មិនទទួលរូបថតធម្មតាទេ!*\n\n" +
      "Telegram បង្ហាប់រូបថតស្វ័យប្រវត្តិ → គុណភាពធ្លាក់ចុះ\n\n" +
      "📎 *សូមផ្ញើជា ឯកសារ (File):*\n" +
      "ចុច 📎 → *ឯកសារ* → ជ្រើសរូបភាព → ផ្ញើ",
    { reply_to_message_id: msg.message_id, parse_mode: "Markdown" },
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
