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
    "👋 Welcome! Send me a photo and I'll remove its background for you.\n\n" +
      "Just send any image as a photo or file, and I'll process it.",
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "📖 How to use this bot:\n\n" +
      "1. Send me a photo (as photo or document)\n" +
      "2. Wait while I process it\n" +
      "3. Receive the image with background removed!\n\n" +
      "Commands:\n" +
      "/start - Start the bot\n" +
      "/help - Show this help message",
  );
});

async function processImage(chatId: number, fileId: string, messageId: number) {
  const statusMsg = await bot.sendMessage(
    chatId,
    "⏳ Processing your image... This may take a moment.",
    { reply_to_message_id: messageId },
  );

  const tmpDir = os.tmpdir();
  const inputPath = path.join(tmpDir, `input_${Date.now()}.jpg`);
  const outputPath = path.join(tmpDir, `output_${Date.now()}.png`);

  try {
    const fileLink = await bot.getFileLink(fileId);
    const response = await fetch(fileLink);
    const arrayBuffer = await response.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(inputPath, inputBuffer);

    const blob = await removeBackground(inputPath);
    const resultBuffer = Buffer.from(await blob.arrayBuffer());
    fs.writeFileSync(outputPath, resultBuffer);

    await bot.sendDocument(
      chatId,
      outputPath,
      {
        reply_to_message_id: messageId,
        caption: "✅ Background removed!",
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
      "❌ Sorry, I couldn't process this image. Please try again with a different image.",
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
  await processImage(msg.chat.id, largestPhoto.file_id, msg.message_id);
});

bot.on("document", async (msg) => {
  const doc = msg.document;
  if (!doc) return;

  const mimeType = doc.mime_type || "";
  if (!mimeType.startsWith("image/")) {
    await bot.sendMessage(msg.chat.id, "⚠️ Please send an image file.", {
      reply_to_message_id: msg.message_id,
    });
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
