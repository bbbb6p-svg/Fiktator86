// ══════════════════════════════════════════════════════
//   مدير البوتات الفرعية — بوت سلطان الشامل
//   نظام Multi-Session مع تنظيف تلقائي للذاكرة
// ══════════════════════════════════════════════════════

const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  DisconnectReason,
  Browsers,
} = require("@whiskeysockets/baileys");

const { Boom } = require("@hapi/boom");
const pino = require("pino");
const path = require("path");
const fs = require("fs");

// كلمة المرور للوصول إلى نظام البوتات الفرعية
const PAIRING_PASSWORD = "Sultan_86";

// مدة الخمول قبل حذف الجلسة (30 دقيقة)
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

// ──────────────────────────────────────────────────────
class SubBotManager {
  constructor() {
    // Map: phoneNumber → { client, status, lastActive, pairingCode, authDir }
    this.sessions = new Map();
    this.logger = pino({ level: "silent" });

    // تنظيف تلقائي كل 10 دقائق
    this.cleanupTimer = setInterval(() => this._cleanup(), 10 * 60 * 1000);

    console.log("🤖 مدير البوتات الفرعية جاهز");
  }

  // ── استخراج رقم الهاتف من JID ─────────────────────
  _phone(jid) {
    return jid?.split("@")[0]?.replace(/\D/g, "") || null;
  }

  // ── مسار مجلد التوثيق للبوت الفرعي ──────────────────
  _authDir(phone) {
    return path.join(__dirname, "auth_info_baileys", `sub_${phone}`);
  }

  // ── إنشاء بوت فرعي جديد وإرسال كود الربط ───────────
  async pair(senderJid, mainClient, chatId) {
    const phone = this._phone(senderJid);
    if (!phone) return { ok: false, msg: "❌ تعذّر استخراج رقم الهاتف" };

    // إذا كانت الجلسة متصلة بالفعل
    const existing = this.sessions.get(phone);
    if (existing?.status === "connected") {
      return { ok: false, msg: `✅ البوت الفرعي للرقم +${phone} متصل بالفعل!\nاستخدم .حالة لمعرفة التفاصيل` };
    }

    // تهيئة بيانات الجلسة
    const session = {
      status: "جاري الربط",
      lastActive: Date.now(),
      client: null,
      pairingCode: null,
      phone,
      chatId,
      mainClient,
    };
    this.sessions.set(phone, session);

    try {
      const authDir = this._authDir(phone);
      fs.mkdirSync(authDir, { recursive: true });

      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const { version } = await fetchLatestBaileysVersion();

      const subClient = makeWASocket({
        version,
        logger: this.logger,
        printQRInTerminal: false,
        browser: Browsers.ubuntu("Chrome"),
        syncFullHistory: false,
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, this.logger),
        },
        msgRetryCounterCache: new Map(),
      });

      session.client = subClient;

      // طلب كود الربط إذا لم يكن مسجلاً
      let pairingCode = null;
      if (!state.creds.registered) {
        await new Promise((r) => setTimeout(r, 3000)); // انتظر اتصال WS
        try {
          pairingCode = await subClient.requestPairingCode(phone);
          pairingCode = pairingCode?.match(/.{1,4}/g)?.join("-") || pairingCode;
          session.pairingCode = pairingCode;
        } catch (e) {
          console.error(`❌ فشل requestPairingCode: ${e?.message}`);
        }
      } else {
        session.status = "connected";
      }

      // معالجة تحديثات الاتصال
      subClient.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect } = update;
        session.lastActive = Date.now();

        if (connection === "open") {
          session.status = "connected";
          console.log(`✅ بوت فرعي متصل: +${phone}`);
          try {
            await mainClient.sendMessage(chatId, {
              text: `✅ تم تنصيب البوت الفرعي بنجاح!\n\n📱 الرقم: +${phone}\n🟢 الحالة: متصل ونشط\n\n🛡️ المالك الرسمي والمطور: سلطان`,
            });
          } catch (_) {}
        }

        if (connection === "close") {
          const code = lastDisconnect?.error instanceof Boom
            ? lastDisconnect.error.output?.statusCode
            : null;

          if (code === DisconnectReason.loggedOut) {
            session.status = "تم تسجيل الخروج";
            try { subClient.end(); } catch (_) {}
            // احذف مجلد التوثيق عند تسجيل الخروج
            try { fs.rmSync(this._authDir(phone), { recursive: true, force: true }); } catch (_) {}
          } else {
            session.status = "منقطع";
          }
        }
      });

      subClient.ev.on("creds.update", saveCreds);

      return { ok: true, phone, pairingCode };

    } catch (err) {
      session.status = "خطأ";
      console.error(`❌ خطأ في إنشاء بوت فرعي [${phone}]: ${err?.message}`);
      return { ok: false, msg: `❌ خطأ تقني: ${err?.message}` };
    }
  }

  // ── حالة بوت فرعي ──────────────────────────────────
  getStatus(senderJid) {
    const phone = this._phone(senderJid);
    const s = this.sessions.get(phone);
    if (!s) return { phone, status: "غير مُنصَّب", code: null };
    return { phone, status: s.status, code: s.pairingCode };
  }

  // ── جميع الجلسات ──────────────────────────────────
  getAllSessions() {
    const list = [];
    for (const [phone, s] of this.sessions) {
      list.push({ phone, status: s.status, lastActive: s.lastActive });
    }
    return list;
  }

  // ── تنظيف الجلسات المنتهية/الخاملة ───────────────
  _cleanup() {
    const now = Date.now();
    let count = 0;
    for (const [phone, s] of this.sessions) {
      const inactive = now - s.lastActive > SESSION_TIMEOUT_MS;
      const dead = ["خطأ", "تم تسجيل الخروج"].includes(s.status);
      if (inactive || dead) {
        try { s.client?.end(); } catch (_) {}
        this.sessions.delete(phone);
        count++;
        console.log(`🧹 حذف جلسة [${phone}] — السبب: ${dead ? s.status : "خمول"}`);
      }
    }
    if (count > 0) {
      console.log(`🧹 تنظيف الذاكرة: حُذفت ${count} جلسة/جلسات`);
    }
  }

  // ── إيقاف المدير وتحرير الذاكرة ──────────────────
  destroy() {
    clearInterval(this.cleanupTimer);
    for (const [, s] of this.sessions) {
      try { s.client?.end(); } catch (_) {}
    }
    this.sessions.clear();
    console.log("🛑 تم إيقاف مدير البوتات الفرعية");
  }
}

module.exports = { SubBotManager, PAIRING_PASSWORD };
