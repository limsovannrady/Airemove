import TelegramBot from "node-telegram-bot-api";
import { removeBackground } from "@imgly/background-removal-node";
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IMGLY_DIST = path.resolve(
  __dirname,
  "../node_modules/@imgly/background-removal-node/dist",
);
const IMGLY_PUBLIC_PATH = "file://" + IMGLY_DIST + "/";
console.log("IMGLY dist path:", IMGLY_DIST);
console.log("resources.json exists:", fs.existsSync(path.join(IMGLY_DIST, "resources.json")));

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
    "👋 សូមស្វាគមន៍!\n\n" +
      "📷 ផ្ញើរូបភាព (Photo ឬ File) ហើយខ្ញុំនឹងដកផ្ទៃខាងក្រោយចេញ!\n\n" +
      "💡 *គន្លឹះ:* ដើម្បីគុណភាពខ្ពស់បំផុត សូមផ្ញើជា *ឯកសារ (File)*\n" +
      "ចុច 📎 → ឯកសារ → ជ្រើសរូបភាព → ផ្ញើ\n\n" +
      "/help - ជំនួយ",
    { parse_mode: "Markdown" },
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "📖 *របៀបប្រើ:*\n\n" +
      "📷 *ផ្ញើជា Photo:* ងាយស្រួល (Telegram អាចបង្ហាប់)\n" +
      "📎 *ផ្ញើជា File:* គុណភាពខ្ពស់បំផុត (ណែនាំ!)\n\n" +
      "ទម្រង់: JPG, PNG, WEBP, BMP, TIFF\n" +
      "ទំហំអតិបរមា: 20MB\n\n" +
      "/start - ចាប់ផ្តើម",
    { parse_mode: "Markdown" },
  );
});

async function downloadFile(fileId: string): Promise<Buffer> {
  const fileLink = await bot.getFileLink(fileId);
  const response = await fetch(fileLink);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function tryRemoveBackground(inputBuffer: Buffer, mimeType: string): Promise<Buffer> {
  const models: Array<"large" | "medium" | "small"> = ["large", "medium", "small"];

  for (const model of models) {
    try {
      console.log(`Trying model: ${model}`);
      const blob = new Blob([inputBuffer], { type: mimeType });
      const resultBlob = await removeBackground(blob, {
        publicPath: IMGLY_PUBLIC_PATH,
        model,
        output: {
          format: "image/png",
          quality: 1.0,
        },
      });
      console.log(`Success with model: ${model}`);
      return Buffer.from(await resultBlob.arrayBuffer());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Model ${model} failed: ${msg}`);
      if (model === "small") throw err;
    }
  }
  throw new Error("All models failed");
}

async function processImage(
  chatId: number,
  fileId: string,
  messageId: number,
  mimeType: string,
  label: string,
) {
  const statusMsg = await bot.sendMessage(
    chatId,
    `⏳ កំពុងដំណើរការ${label}...\nAI Model ខ្ពស់បំផុត — សូមរង់ចាំ ១-៣ នាទី។`,
    { reply_to_message_id: messageId },
  );

  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, `output_${Date.now()}.png`);

  try {
    console.log(`Downloading file... mime=${mimeType}`);
    const inputBuffer = await downloadFile(fileId);
    console.log(`Downloaded: ${inputBuffer.length} bytes`);

    const resultBuffer = await tryRemoveBackground(inputBuffer, mimeType);
    fs.writeFileSync(outputPath, resultBuffer);

    const inKB = Math.round(inputBuffer.length / 1024);
    const outKB = Math.round(resultBuffer.length / 1024);

    await bot.sendDocument(
      chatId,
      outputPath,
      {
        reply_to_message_id: messageId,
        caption:
          `✅ ដកផ្ទៃខាងក្រោយចេញបានជោគជ័យ!\n` +
          `📁 PNG (lossless) | Input: ${inKB}KB → Output: ${outKB}KB`,
      },
      {
        filename: "background_removed.png",
        contentType: "image/png",
      },
    );

    await bot.deleteMessage(chatId, statusMsg.message_id);
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error(`Processing failed: ${errMsg}`);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }

    await bot.editMessageText(
      "❌ មិនអាចដំណើរការរូបភាពបានទេ។\n\n" +
        "សូមព្យាយាម:\n" +
        "• ផ្ញើរូបភាព JPG ឬ PNG ធម្មតា\n" +
        "• ទំហំតូចជា 10MB\n" +
        "• រូបភាពមានការបញ្ចូលព័ត៌មានល្អ",
      { chat_id: chatId, message_id: statusMsg.message_id },
    );
  } finally {
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
}

bot.on("photo", async (msg) => {
  const photo = msg.photo!;
  const largest = photo[photo.length - 1];
  await processImage(
    msg.chat.id,
    largest.file_id,
    msg.message_id,
    "image/jpeg",
    " (Photo)",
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

  await processImage(
    msg.chat.id,
    doc.file_id,
    msg.message_id,
    mimeType,
    " (File)",
  );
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
