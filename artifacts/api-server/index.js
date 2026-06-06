const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  isJidBroadcast,
  Browsers,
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

// ─── كاش بسيط للرسائل ────────────────────────────────
const msgCache = new Map();
function storeMessage(msg) {
  if (!msg?.key?.id) return;
  msgCache.set(msg.key.id, msg);
  if (msgCache.size > 500) {
    msgCache.delete(msgCache.keys().next().value);
  }
}

// ─── تنظيف أحرف Unicode غير المرئية ─────────────────
function cleanText(text) {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD\u2060\u180E]/g, "")
    .trim();
}

// ─── استخراج نص الرسالة من جميع أنواع التغليف ────────
function extractMessageText(msg) {
  // فك تغليف ephemeral / viewOnce / document
  const inner =
    msg.message?.ephemeralMessage?.message ||
    msg.message?.viewOnceMessage?.message ||
    msg.message?.viewOnceMessageV2?.message ||
    msg.message?.documentWithCaptionMessage?.message ||
    msg.message;

  if (!inner) return "";

  const raw =
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    inner.buttonsResponseMessage?.selectedButtonId ||
    inner.listResponseMessage?.singleSelectReply?.selectedRowId ||
    inner.templateButtonReplyMessage?.selectedId ||
    "";

  return cleanText(raw);
}

// ─── إرسال نص مباشر إلى محادثة ──────────────────────
async function sendText(client, jid, text, quotedMsg) {
  try {
    if (quotedMsg) {
      await client.sendMessage(jid, { text }, { quoted: quotedMsg });
    } else {
      await client.sendMessage(jid, { text });
    }
    console.log(`✅ أُرسلت رسالة إلى ${jid?.slice(0, 25)}`);
  } catch (err) {
    console.error(`❌ فشل sendMessage: ${err?.message}`);
    // محاولة بديلة بدون quoted
    try {
      await client.sendMessage(jid, { text });
      console.log(`✅ أُرسلت (بديلة) إلى ${jid?.slice(0, 25)}`);
    } catch (err2) {
      console.error(`❌ فشل sendMessage (بديلة): ${err2?.message}`);
    }
  }
}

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
    browser: Browsers.ubuntu("Chrome"),
    syncFullHistory: false,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    msgRetryCounterCache: new Map(),
    generateHighQualityLinkPreview: true,
    shouldIgnoreJid: (jid) => isJidBroadcast(jid),
    getMessage: async (key) => {
      const cached = msgCache.get(key.id);
      if (cached) return cached.message;
      return { conversation: "" };
    },
  });

  // ─── تحديث الاتصال ────────────────────────────────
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
      const reason = lastDisconnect?.error instanceof Boom
        ? lastDisconnect.error.output?.statusCode
        : null;
      console.log(`⚠️  انقطع الاتصال (سبب: ${reason}) — جاري إعادة الاتصال...`);
      if (reason !== DisconnectReason.loggedOut) {
        startBot();
      } else {
        console.log("❌ تم تسجيل الخروج — احذف auth_info_baileys وأعد التشغيل.");
      }
    }

    if (connection === "open") {
      console.log("\n══════════════════════════════════════════════════");
      console.log("✅ تم تشغيل بوت سلطان الشامل بنجاح، متصل وجاهز!");
      console.log("══════════════════════════════════════════════════\n");
    }
  });

  client.ev.on("creds.update", saveCreds);

  // ─── معالج الرسائل الرئيسي ────────────────────────
  client.ev.on("messages.upsert", async (upsert) => {
    // تأكد أن الحدث من نوع notify
    if (upsert.type !== "notify") return;

    for (const msg of upsert.messages) {
      try {
        // تجاهل الرسائل الفارغة والرسائل الصادرة من البوت نفسه
        if (!msg.message) continue;
        if (msg.key.fromMe) continue;

        // خزّن الرسالة في الكاش
        storeMessage(msg);

        // معرّف المحادثة
        const chatId = msg.key.remoteJid;
        if (!chatId) continue;

        // هل هي مجموعة؟
        const isGroup = chatId.endsWith("@g.us");

        // مُرسِل الرسالة
        const senderJid = isGroup
          ? (msg.key.participant || msg.key.remoteJid)
          : msg.key.remoteJid;

        // استخراج النص
        const messageText = extractMessageText(msg);
        if (!messageText) continue;

        // سجل كل رسالة واردة
        const firstCodes = [...messageText.slice(0, 4)]
          .map((c) => c.charCodeAt(0).toString(16).toUpperCase())
          .join(",");
        console.log(`📨 [${isGroup ? "G" : "P"}] ${senderJid?.split("@")[0]}: "${messageText}" codes=[${firstCodes}]`);

        // ─── اختبار مباشر: .بنج ← يرد مباشرةً بدون commands.js ──
        if (messageText === ".بنج" || messageText === ".ping") {
          console.log("🏓 اختبار .بنج — جاري الإرسال المباشر...");
          await sendText(client, chatId, "🏓 بونق! البوت يعمل بكفاءة ✅\n🛡️ بوت سلطان", msg);
          continue;
        }

        // ─── توجيه بقية الأوامر لـ commands.js ──────────────
        if (messageText.startsWith(".")) {
          console.log(`🔀 توجيه الأمر "${messageText}" لمعالج الأوامر...`);
          try {
            await handleBotCommands(client, msg, messageText, senderJid, isGroup, sendText);
          } catch (cmdErr) {
            console.error(`❌ خطأ في الأمر "${messageText}": ${cmdErr?.message}`);
            console.error(cmdErr?.stack);
          }
        }

      } catch (outerErr) {
        console.error("❌ خطأ خارجي في معالج الرسائل:", outerErr?.message);
        console.error(outerErr?.stack);
      }
    }
  });

  // ─── ترحيب بالأعضاء الجدد ─────────────────────────
  client.ev.on("group-participants.update", async ({ id, participants, action }) => {
    if (action === "add") {
      const welcomeMsg = `🎉 أهلاً وسهلاً بك في المجموعة!\n\n👋 مرحباً بعضونا الجديد @${participants[0].split("@")[0]}\n\n🤖 أنا بوت سلطان الشامل، لعرض قائمة الأوامر أرسل:\n.اوامر\n\n🛡️ بوت سلطان الشامل`;
      try {
        await client.sendMessage(id, { text: welcomeMsg, mentions: participants });
      } catch (e) {
        console.error("❌ فشل رسالة الترحيب:", e?.message);
      }
    }
  });

  return client;
}

startBot().catch((err) => {
  console.error("❌ فشل تشغيل البوت:", err);
  process.exit(1);
});
