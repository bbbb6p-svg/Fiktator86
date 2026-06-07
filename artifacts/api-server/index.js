// ─── إخماد رسائل Signal الداخلية الصاخبة من Baileys ──
const _origLog = console.log.bind(console);
console.log = (...args) => {
  const s = args[0];
  if (typeof s === "string" && (
    s.startsWith("Closing session") ||
    s.startsWith("Closing open session") ||
    s.startsWith("SessionEntry")
  )) return;
  _origLog(...args);
};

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
const { SubBotManager } = require("./subbot-manager");

// ─── خادم HTTP لإبقاء المنفذ مفتوحاً ────────────────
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

// ─── مدير البوتات الفرعية ────────────────────────────
const subBotManager = new SubBotManager();

// ─── تنظيف عند إغلاق العملية ─────────────────────────
process.on("SIGINT", () => { subBotManager.destroy(); process.exit(0); });
process.on("SIGTERM", () => { subBotManager.destroy(); process.exit(0); });

// ─── كاش الرسائل (مطلوب لـ getMessage) ──────────────
const msgCache = new Map();
function storeMessage(msg) {
  if (!msg?.key?.id) return;
  msgCache.set(msg.key.id, msg);
  if (msgCache.size > 500) msgCache.delete(msgCache.keys().next().value);
}

// ─── تنظيف أحرف Unicode غير المرئية ─────────────────
// واتساب يُضيف أحرف مثل RLM (U+200F) في نصوص العربية
function cleanUnicode(text) {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD\u2060\u180E]/g, "")
    .trim();
}

// ─── استخراج نص الرسالة (يدعم كل أنواع التغليف) ─────
function extractText(msg) {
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

  return cleanUnicode(raw);
}

// ─── دالة الإرسال المركزية — مباشر بدون شروط ────────
async function sendText(client, jid, text, _quotedMsg) {
  console.log(`📤 محاولة إرسال إلى: ${jid}`);
  try {
    await client.sendMessage(jid, { text });
    console.log(`✅ تم الإرسال بنجاح إلى: ${jid}`);
  } catch (err) {
    console.error(`❌ فشل الإرسال إلى ${jid}:`);
    console.error(`   الرسالة: ${err?.message}`);
    console.error(`   الكود: ${err?.output?.statusCode || err?.code || "غير معروف"}`);
    console.error(err?.stack);
  }
}

// ─── البوت الرئيسي ────────────────────────────────────
async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");
  const { version, isLatest } = await fetchLatestBaileysVersion();

  console.log("\n══════════════════════════════════════════════════");
  console.log("   🤖  بوت سلطان الشامل - جاري التشغيل...  🤖   ");
  console.log("══════════════════════════════════════════════════");
  console.log(`   📦 v${version.join(".")} | ${isLatest ? "✅ أحدث نسخة" : "⚠️ تحديث متاح"}`);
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
      return cached ? cached.message : { conversation: "" };
    },
  });

  // ── تحديثات الاتصال ──────────────────────────────
  client.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log("\n📲 امسح رمز QR:\n");
      qrcode.generate(qr, { small: true });
      console.log("\n   1️⃣ إعدادات واتساب > الأجهزة المرتبطة > ربط جهاز\n");
    }
    if (connection === "close") {
      const code = lastDisconnect?.error instanceof Boom
        ? lastDisconnect.error.output?.statusCode : null;
      console.log(`⚠️ انقطع الاتصال (${code}) — ${code !== DisconnectReason.loggedOut ? "جاري إعادة الاتصال..." : "تسجيل خروج نهائي"}`);
      if (code !== DisconnectReason.loggedOut) startBot();
    }
    if (connection === "open") {
      console.log("\n══════════════════════════════════════════════════");
      console.log("✅ بوت سلطان الشامل متصل وجاهز!");
      console.log("══════════════════════════════════════════════════\n");

      // ── اختبار النبضات — مؤقت للتشخيص ──────────────
      const OWNER_JID = "967737116116@s.whatsapp.net";
      let heartbeatCount = 0;
      const heartbeatTimer = setInterval(async () => {
        heartbeatCount++;
        const now = new Date().toLocaleTimeString("ar-SA");
        console.log(`💓 إرسال نبضة #${heartbeatCount} إلى المالك...`);
        try {
          await client.sendMessage(OWNER_JID, {
            text: `💓 نبضة #${heartbeatCount} — البوت حي ويعمل\n🕐 الوقت: ${now}\n🛡️ بوت سلطان`,
          });
          console.log(`✅ نبضة #${heartbeatCount} أُرسلت بنجاح`);
        } catch (err) {
          console.error(`❌ فشل إرسال النبضة #${heartbeatCount}: ${err?.message}`);
        }
      }, 30000);

      // إيقاف النبضات عند انقطاع الاتصال
      client.ev.on("connection.update", ({ connection: c }) => {
        if (c === "close") clearInterval(heartbeatTimer);
      });
    }
  });

  client.ev.on("creds.update", saveCreds);

  // ── معالج الرسائل ────────────────────────────────
  console.log("🎧 Listening for messages... | المعالج نشط ويستمع للرسائل");

  client.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      try {
        if (!msg.message || msg.key.fromMe) continue;

        storeMessage(msg);

        const chatId = msg.key.remoteJid;
        if (!chatId) continue;

        const isGroup = chatId.endsWith("@g.us");
        const senderJid = isGroup
          ? (msg.key.participant || msg.key.remoteJid)
          : msg.key.remoteJid;

        const text = extractText(msg);
        if (!text) continue;

        // سجل تشخيصي
        const codes = [...text.slice(0, 4)].map((c) => c.charCodeAt(0).toString(16).toUpperCase()).join(",");
        console.log(`📨 [${isGroup ? "G" : "P"}] ${senderJid.split("@")[0]}: "${text}" [${codes}]`);

        // لا تتابع ما لم يبدأ بنقطة
        if (!text.startsWith(".")) continue;

        // اختبار اتصال مباشر — .بنج
        if (text === ".بنج" || text === ".ping") {
          await sendText(client, chatId, "🏓 بونق! البوت يعمل بكفاءة ✅\n🛡️ بوت سلطان", msg);
          continue;
        }

        // توجيه للمعالج الرئيسي
        console.log(`🔀 أمر: "${text}"`);
        await handleBotCommands(client, msg, text, senderJid, isGroup, sendText, subBotManager);

      } catch (err) {
        console.error("❌ خطأ في معالج الرسائل:", err?.message);
        console.error(err?.stack);
      }
    }
  });

  // ── ترحيب بالأعضاء الجدد ─────────────────────────
  client.ev.on("group-participants.update", async ({ id, participants, action }) => {
    if (action !== "add") return;
    try {
      await client.sendMessage(id, {
        text: `🎉 أهلاً وسهلاً @${participants[0].split("@")[0]}!\n\n🤖 أنا بوت سلطان الشامل\nأرسل .اوامر لعرض القائمة\n\n🛡️ بوت سلطان`,
        mentions: participants,
      });
    } catch (_) {}
  });

  return client;
}

startBot().catch((err) => {
  console.error("❌ فشل تشغيل البوت:", err);
  process.exit(1);
});
