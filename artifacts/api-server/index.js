const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  isJidBroadcast,
} = require("@whiskeysockets/baileys");

const { Boom } = require("@hapi/boom");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const http = require("http");
const { handleBotCommands } = require("./commands");

// ─── خادم HTTP بسيط لإبقاء المنفذ مفتوحاً ───────────
const PORT = process.env.PORT || 8080;
const httpServer = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({
    status: "running",
    bot: "بوت سلطان الشامل",
    developer: "سلطان",
    uptime: process.uptime(),
  }));
});
httpServer.listen(PORT, () => {
  console.log(`🌐 خادم المراقبة يعمل على المنفذ ${PORT}`);
});

const logger = pino({ level: "silent" });

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");
  const { version, isLatest } = await fetchLatestBaileysVersion();

  console.log("\n");
  console.log("══════════════════════════════════════════════════");
  console.log("   🤖  بوت سلطان الشامل - جاري التشغيل...  🤖   ");
  console.log("══════════════════════════════════════════════════");
  console.log(`   📦 إصدار واتساب: v${version.join(".")} | ${isLatest ? "✅ أحدث نسخة" : "⚠️ تحديث متاح"}`);
  console.log("══════════════════════════════════════════════════\n");

  const client = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    msgRetryCounterCache: new Map(),
    generateHighQualityLinkPreview: true,
    shouldIgnoreJid: (jid) => isJidBroadcast(jid),
  });

  client.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("\n📲 امسح رمز QR التالي لربط الجهاز بالبوت:\n");
      qrcode.generate(qr, { small: true });
      console.log("\n⚠️  تعليمات الربط:");
      console.log("   1️⃣  افتح تطبيق واتساب على هاتفك");
      console.log("   2️⃣  اذهب إلى الإعدادات > الأجهزة المرتبطة");
      console.log("   3️⃣  اضغط على 'ربط جهاز' وامسح الكود أعلاه\n");
    }

    if (connection === "close") {
      const shouldReconnect =
        (lastDisconnect?.error instanceof Boom)
          ? lastDisconnect.error.output?.statusCode !== DisconnectReason.loggedOut
          : true;

      if (shouldReconnect) {
        console.log("⚠️  انقطع الاتصال، جاري إعادة الاتصال تلقائياً...");
        startBot();
      } else {
        console.log("❌ تم تسجيل الخروج، يرجى حذف مجلد auth_info_baileys وإعادة التشغيل.");
      }
    }

    if (connection === "open") {
      console.log("\n══════════════════════════════════════════════════");
      console.log("✅ تم تشغيل بوت سلطان الشامل بنجاح، متصل وجاهز!");
      console.log("══════════════════════════════════════════════════\n");
    }
  });

  client.ev.on("creds.update", saveCreds);

  client.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      if (!msg.message) continue;
      if (msg.key.fromMe) continue;

      const isGroup = msg.key.remoteJid?.endsWith("@g.us") || false;
      const senderNumber = isGroup
        ? msg.key.participant || msg.key.remoteJid
        : msg.key.remoteJid;

      let messageText = "";

      if (msg.message.conversation) {
        messageText = msg.message.conversation;
      } else if (msg.message.extendedTextMessage?.text) {
        messageText = msg.message.extendedTextMessage.text;
      } else if (msg.message.imageMessage?.caption) {
        messageText = msg.message.imageMessage.caption;
      } else if (msg.message.videoMessage?.caption) {
        messageText = msg.message.videoMessage.caption;
      } else if (msg.message.buttonsResponseMessage?.selectedButtonId) {
        messageText = msg.message.buttonsResponseMessage.selectedButtonId;
      } else if (msg.message.listResponseMessage?.singleSelectReply?.selectedRowId) {
        messageText = msg.message.listResponseMessage.singleSelectReply.selectedRowId;
      }

      messageText = messageText.trim();
      if (!messageText) continue;

      try {
        await handleBotCommands(client, msg, messageText, senderNumber, isGroup);
      } catch (err) {
        console.error("❌ خطأ في معالجة الأمر:", err.message);
      }
    }
  });

  client.ev.on("group-participants.update", async ({ id, participants, action }) => {
    if (action === "add") {
      const welcomeMsg = `🎉 أهلاً وسهلاً بك في المجموعة!\n\n👋 مرحباً بعضونا الجديد @${participants[0].split("@")[0]}\n\n🤖 أنا بوت سلطان الشامل، لعرض قائمة الأوامر أرسل:\n.اوامر\n\n🛡️ بوت سلطان الشامل`;
      await client.sendMessage(id, {
        text: welcomeMsg,
        mentions: participants,
      });
    }
  });

  return client;
}

startBot().catch((err) => {
  console.error("❌ فشل تشغيل البوت:", err);
  process.exit(1);
});
