const fs = require("fs");
const path = require("path");

// ══════════════════════════════════════════════════
//          بوت سلطان الشامل - ملف الأوامر
//              المطور الحصري: سلطان
// ══════════════════════════════════════════════════

// رقم المطور والمالك الحصري
const OWNER_JID = "967737116116@s.whatsapp.net";
const OWNER_NUMBER = "967737116116";

// قاعدة بيانات الاقتصاد المحلية (تُخزَّن في الذاكرة)
const economy = {};
const marriages = {};
const botStartTime = Date.now();

// نظام التحذيرات — { groupId: { memberJid: count } }
const warnings = {};

// نظام الحماية من الروابط — Set لمعرّفات المجموعات المفعّلة
const antilinkGroups = new Set();

// عدد مخالفات الروابط — { groupId: { memberJid: count } }
const linkViolations = {};

// ─── مساعدات ───────────────────────────────────────

function isOwner(jid) {
  return jid === OWNER_JID || jid?.split("@")[0] === OWNER_NUMBER;
}

function getWarnings(groupId, memberJid) {
  if (!warnings[groupId]) warnings[groupId] = {};
  if (!warnings[groupId][memberJid]) warnings[groupId][memberJid] = 0;
  return warnings[groupId][memberJid];
}

function addWarning(groupId, memberJid) {
  if (!warnings[groupId]) warnings[groupId] = {};
  warnings[groupId][memberJid] = (warnings[groupId][memberJid] || 0) + 1;
  return warnings[groupId][memberJid];
}

function resetWarnings(groupId, memberJid) {
  if (warnings[groupId]) warnings[groupId][memberJid] = 0;
}

function containsLink(text) {
  return /https?:\/\/|wa\.me\/|chat\.whatsapp\.com\/|bit\.ly|t\.me\/|youtu\.be|www\./i.test(text);
}

function getLinkViolations(groupId, memberJid) {
  if (!linkViolations[groupId]) linkViolations[groupId] = {};
  return linkViolations[groupId][memberJid] || 0;
}

function addLinkViolation(groupId, memberJid) {
  if (!linkViolations[groupId]) linkViolations[groupId] = {};
  linkViolations[groupId][memberJid] = (linkViolations[groupId][memberJid] || 0) + 1;
  return linkViolations[groupId][memberJid];
}

function getEconomy(jid) {
  if (!economy[jid]) {
    economy[jid] = { points: 0, registered: false, lastDaily: 0, lastWeekly: 0, lastMonthly: 0 };
  }
  return economy[jid];
}

function formatNumber(n) {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function msToTime(ms) {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return `${hours} ساعة و ${minutes} دقيقة`;
}

function extractNumbers(text) {
  const regex = /(?:\+?966|0)?5\d{8}|\+?\d{10,15}/g;
  return text.match(regex) || [];
}

function isPremiumNumber(num) {
  const clean = num.replace(/\D/g, "").slice(-9);
  const last6 = clean.slice(-6);
  // AAA pattern
  if (/(.)\1{5}/.test(last6)) return true;
  // AABB pattern
  if (/(.)\1(.)\2/.test(last6)) return true;
  // ABAB pattern
  if (/(..)\1/.test(last6)) return true;
  // Sequential
  const digits = last6.split("").map(Number);
  const isAsc = digits.every((d, i) => i === 0 || d === digits[i - 1] + 1);
  const isDesc = digits.every((d, i) => i === 0 || d === digits[i - 1] - 1);
  if (isAsc || isDesc) return true;
  return false;
}

// ─── نصوص الأذكار والاستغفار ───────────────────────

const adhkar = [
  "سبحان الله وبحمده، سبحان الله العظيم 💎",
  "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير 🌟",
  "اللهم صلِّ وسلم على نبينا محمد ﷺ 💚",
  "اللهم اغفر لي وارحمني واهدني وعافني وارزقني 🤲",
  "سبحان الله (33) والحمد لله (33) والله أكبر (33) ولا إله إلا الله وحده لا شريك له له الملك وله الحمد وهو على كل شيء قدير 🌙",
  "رب اغفر لي وتب عليّ إنك أنت التواب الرحيم 🌹",
  "حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم ✨",
  "اللهم إني أسألك الهدى والتقى والعفاف والغنى 🌿",
  "بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم ⭐",
  "اللهم بارك لنا في أرزاقنا وأعمارنا وأولادنا وأهلينا 🌺",
];

const astaghfar = [
  "أستغفر الله العظيم الذي لا إله إلا هو الحي القيوم وأتوب إليه 💚",
  "أستغفر الله وأتوب إليه × 100 🌟",
  "اللهم اغفر لي ذنبي كله دقّه وجلّه وأوله وآخره وعلانيته وسره 🤲",
  "رب اغفر لي وتب عليَّ إنك أنت التواب الغفور 🌹",
  "سبحانك اللهم وبحمدك أشهد أن لا إله إلا أنت أستغفرك وأتوب إليك ✨",
];

// ─── الصفات العشوائية ────────────────────────────────

const personalityCommands = {
  ".اجمل": "أجمل شخص",
  ".اذكى": "أذكى شخص",
  ".اغبى": "أغبى شخص",
  ".اقوى": "أقوى شخص",
  ".اضعف": "أضعف شخص",
  ".مزعج": "الشخص المزعج",
  ".محبوب": "الشخص المحبوب",
  ".هيبة": "صاحب أكبر هيبة",
  ".مشهور": "الشخص الأكثر شهرة",
  ".غني": "أغنى شخص",
  ".فقير": "أفقر شخص",
  ".كسول": "أكسل شخص",
  ".نشط": "أنشط شخص",
  ".نوب": "أكبر نوب",
  ".اسطوره": "أسطورة المجموعة",
  ".طفل": "أطفل شخص",
  ".رومنسي": "أرومنسي شخص",
  ".بارد": "أبرد شخص",
  ".خطير": "الشخص الخطير",
  ".شرير": "أشرير شخص",
  ".مجنون": "أجنّ شخص",
  ".عصبي": "أعصبي شخص",
  ".طيب": "أطيب شخص",
  ".كذاب": "أكذب شخص",
  ".حرامي": "أكبر حرامي",
  ".مز": "أكبر مز",
  ".وسيم": "أوسم شخص",
  ".حمار": "الحمار رقم 1",
  ".حماره": "الحمارة رقم 1",
  ".بقره": "البقرة الشهيرة",
  ".ثور": "الثور الهائج",
  ".حيوان": "أكبر حيوان",
  ".عمتكم": "عمة المجموعة",
  ".عمك": "عم المجموعة",
  ".عمكم": "عم الجميع",
  ".خالتكم": "خالة المجموعة",
  ".ملعون": "الملعون الأول",
  ".خبيث": "الشخص الأخبث",
  ".قصير": "أقصر شخص",
  ".نرجسي": "الشخص النرجسي",
  ".نفسيه": "صاحب أعقد نفسية",
  ".لطيف": "أكثر شخص لطيفاً",
  ".متواضع": "أكثر شخص تواضعاً",
  ".متكبر": "الشخص المتكبر",
  ".فتال": "الشخص الفتّال",
  ".جاموسه": "الجاموسة الكبرى",
  ".جنيه": "الجنيه الذهبي",
  ".خطابه": "الخطّابة الشهيرة",
  ".خنزير": "أكبر خنزير",
  ".خنزيره": "أكبر خنزيرة",
  ".دب": "الدب الأكبر",
  ".مجنونه": "المجنونة الشهيرة",
  ".كلب": "الكلب الأول",
  ".كلبه": "الكلبة الأولى",
  ".وحيد": "الشخص الأكثر وحدة",
  ".فرس": "الفرس السريعة",
  ".تمساح": "التمساح الهادئ",
  ".تمساحه": "التمساحة الكبيرة",
  ".خوافه": "أكثر خوّافة",
  ".خاروفه": "أشهر خاروفة",
  ".نقاله": "النقّالة الشهيرة",
  ".قصيره": "القصيرة الشهيرة",
  ".طباخه": "أشهر طبّاخة",
  ".فاشل": "أكبر فاشل",
  ".فاشله": "أكبر فاشلة",
  ".ورده": "الوردة الجميلة",
  ".جميله": "أجمل فتاة",
  ".زرافه": "الزرافة الطويلة",
  ".ناقه": "الناقة الصبورة",
  ".تافه": "أكثر شخص تافهاً",
  ".نذل": "أكبر نذل",
  ".وقح": "أوقح شخص",
  ".اسجف": "أسجف شخص",
  ".مقرون": "أكثر شخص مقرون",
};

// ═══════════════════════════════════════════════════
//            الدالة الرئيسية: معالجة الأوامر
// ═══════════════════════════════════════════════════

async function handleBotCommands(client, msg, messageText, senderNumber, isGroup, sendText, subBotManager) {
  const chatId = msg.key.remoteJid;

  // تطبيع النص: إزالة أي أحرف Unicode غير مرئية + مسافات زائدة
  const cleanText = messageText
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD\u2060\u180E]/g, "")
    .trim();

  const cmd = cleanText.split(" ")[0].toLowerCase();
  const args = cleanText.slice(cmd.length).trim();

  // سجل تشخيصي
  const codes = [...cmd.slice(0, 8)].map((c) => c.charCodeAt(0).toString(16).toUpperCase()).join(",");
  console.log(`🛠️ cmd="${cmd}" codes=[${codes}] args="${args.slice(0,30)}"`);
  console.log('Command matched:', cmd);

  // ─── مساعد الإرسال — يستخدم sendText المركزية ────
  const reply = async (text, opts = {}) => {
    if (opts.mentions) {
      // للرسائل مع mentions نستخدم sendMessage مباشرة
      try {
        await client.sendMessage(chatId, { text, ...opts });
      } catch (e) {
        console.error("❌ فشل reply مع mentions:", e?.message);
      }
    } else {
      // رد عادي عبر sendText المركزية
      await sendText(client, chatId, text, msg);
    }
  };

  // ─── كشف الروابط التلقائي (Antilink) ────────────
  if (isGroup && antilinkGroups.has(chatId) && !isOwner(senderNumber) && containsLink(messageText)) {
    const memberNum = senderNumber.split("@")[0];

    try {
      await client.sendMessage(chatId, {
        delete: {
          remoteJid: chatId,
          fromMe: false,
          id: msg.key.id,
          participant: senderNumber,
        },
      });
    } catch (_) {}

    const violations = addLinkViolation(chatId, senderNumber);

    if (violations >= 2) {
      linkViolations[chatId][senderNumber] = 0;
      try {
        await client.groupParticipantsUpdate(chatId, [senderNumber], "remove");
      } catch (_) {}
      await client.sendMessage(chatId, {
        text: `⛔ @${memberNum} تم طردك بسبب تكرار إرسال الروابط!\n\n🛡️ المالك الرسمي والمطور: سلطان`,
        mentions: [senderNumber],
      });
    } else {
      await client.sendMessage(chatId, {
        text: `@${memberNum} تم حذف رابطك للمرة الاولى، إن أعدت ذلك فسأقوم بطردك يا فتال!`,
        mentions: [senderNumber],
      });
    }
    return;
  }

  // ─── جلب أعضاء المجموعة ──────────────────────────
  const getGroupMembers = async () => {
    if (!isGroup) return [];
    try {
      const metadata = await client.groupMetadata(chatId);
      return metadata.participants || [];
    } catch {
      return [];
    }
  };

  // ─── اختيار عضو عشوائي ────────────────────────────
  const getRandomMember = async () => {
    const members = await getGroupMembers();
    if (!members.length) return null;
    return members[Math.floor(Math.random() * members.length)];
  };

  // ═══════════════════════════════════════════
  //  1️⃣  القائمة الرئيسية
  // ═══════════════════════════════════════════
  if (cmd === ".اوامر" || cmd === ".menu" || cmd === ".help" || cmd === ".مساعده") {
    const menuText = `╔══════════════════════════════╗
║  👋 مرحباً في بوت سلطان الشامل 🤖  ║
╚══════════════════════════════╝

🛡️ المطور الحصري: سلطان

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 الأقسام المتوفرة:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1️⃣ أدوات البيانات والأرقام
   .فحص | .مميز | .فك | .قص | .نانو

2️⃣ أوامر التحميل والميديا
   .انستا | .فيس | .ميديافاير | .تيك
   .تلي | .شغل | .فيديو | .يوتيوب
   .يوت_اغنيه | .ستوري | .جوده_فيديو

3️⃣ أدوات المجموعات والإدارة
   .منشن | .ارفعني | .اضافه-مطور
   .اخرج | .رستارت | .تنصيب
   .حذف_بوت | .الجروبات
   .broadcast | .بث | .ban | .طرد | .unban | .رفع_حظر
   .مسح | .تحذير | .تحذيرات | .مسح_تحذير | .antilink
   .قفل | .فتح | .تغيير_اسم | .تغيير_وصف
   .رابط | .رابط_جديد | .جلسات
   (هذه الأوامر للمطور سلطان حصراً)

8️⃣ نظام البوتات الفرعية
   .سلطان Sultan_86 — تنصيب بوت فرعي (بكود الربط)
   .حالة — التحقق من حالة بوتك الفرعي
   .status — نفس .حالة

4️⃣ الترفيه، الألعاب والنسب التفاعلية
   .يومي | .اسبوعي | .شهري | .بروفايل
   .سرقة | .تسجيل | .حذف_تسجيلي
   .علم | .مسابقه | .طلاق | .بنج
   .معلومات | .فضح | .زوجت | .زوجتي
   .اربعين | .مشعوذه | .ام | .ايموجي

5️⃣ القسم الديني والتعليمي
   .اذكار | .استغفار | .انطق
   .شيخ1 | .تست2 | .تست3 | .تست4

6️⃣ ألقاب ونسب الأعضاء العشوائية
   .اجمل | .اذكى | .اغبى | .اقوى
   .اضعف | .مزعج | .محبوب | .هيبة
   .مشهور | .غني | .فقير | .كسول
   .نشط | .نوب | .اسطوره | .طفل
   .رومنسي | .بارد | .خطير | .شرير
   .مجنون | .عصبي | .طيب | .كذاب
   .حرامي | .مز | .وسيم | .حمار
   .حماره | .بقره | .ثور | .حيوان
   .ملعون | .خبيث | .قصير | .نرجسي
   .نفسيه | .لطيف | .متواضع | .متكبر
   .فتال | .جاموسه | .جنيه | .خطابه
   .خنزير | .خنزيره | .دب | .مجنونه
   .كلب | .كلبه | .وحيد | .فرس
   .تمساح | .تمساحه | .خوافه | .خاروفه
   .نقاله | .قصيره | .طباخه | .فاشل
   .فاشله | .ورده | .جميله | .زرافه
   .ناقه | .تافه | .نذل | .وقح
   .اسجف | .مقرون

7️⃣ تحويل الوسائط
   .لرابط | .نسخ | .لجيف | .لصوره | .لفيديو

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🛡️ حقوق بوت سلطان الحصرية ©
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
    return reply(menuText);
  }

  // ═══════════════════════════════════════════
  //  2️⃣  أدوات البيانات والأرقام
  // ═══════════════════════════════════════════

  // .فك - استخراج الأرقام
  if (cmd === ".فك") {
    if (!args) {
      return reply("📋 أرسل النص الذي تريد استخراج الأرقام منه بعد الأمر:\n.فك [النص]\n\n🛡️ بوت سلطان");
    }
    const numbers = extractNumbers(args);
    if (!numbers.length) {
      return reply("❌ لم أجد أي أرقام في النص المُرسَل.\n\n🛡️ بوت سلطان");
    }
    const formatted = numbers.map((n) => {
      const clean = n.replace(/\D/g, "");
      return clean.startsWith("966") ? `+${clean}` : clean.startsWith("05") ? `+966${clean.slice(1)}` : `+${clean}`;
    });
    const unique = [...new Set(formatted)];
    const fileContent = unique.join("\n");
    const filePath = path.join(__dirname, "numbers_with_plus.txt");
    fs.writeFileSync(filePath, fileContent, "utf8");

    await client.sendMessage(chatId, {
      document: fs.readFileSync(filePath),
      mimetype: "text/plain",
      fileName: "numbers_with_plus.txt",
      caption: `✅ تم استخراج ${unique.length} رقم بنجاح!\n\n📂 الملف جاهز للتحميل 📥\n\n🛡️ بوت سلطان`,
    }, { quoted: msg });

    try { fs.unlinkSync(filePath); } catch (_) {}
    return;
  }

  // .قص - تصفية الأرقام بادئة
  if (cmd === ".قص") {
    const parts = args.split("\n");
    const prefix = parts[0]?.trim();
    const textBody = parts.slice(1).join("\n");
    if (!prefix || !textBody) {
      return reply("📋 الاستخدام:\n.قص [البادئة]\n[النص]\n\nمثال:\n.قص 0505\nالنص هنا\n\n🛡️ بوت سلطان");
    }
    const numbers = extractNumbers(textBody);
    const filtered = numbers.filter((n) => n.replace(/\D/g, "").startsWith(prefix.replace(/\D/g, "")));
    if (!filtered.length) return reply(`❌ لا توجد أرقام تبدأ بـ ${prefix}\n\n🛡️ بوت سلطان`);
    return reply(`✅ تمت التصفية بنجاح!\nالبادئة: ${prefix}\nالأرقام الموجودة: ${filtered.length}\n\n${filtered.join("\n")}\n\n🛡️ بوت سلطان`);
  }

  // .مميز - كشف الأرقام المميزة
  if (cmd === ".مميز") {
    if (!args) return reply("📋 أرسل النص بعد الأمر:\n.مميز [النص]\n\n🛡️ بوت سلطان");
    const numbers = extractNumbers(args);
    const premium = numbers.filter(isPremiumNumber);
    if (!premium.length) return reply("😔 لا توجد أرقام مميزة في النص.\n\n🛡️ بوت سلطان");
    return reply(`🌟 الأرقام المميزة التي رصدها رادار سلطان:\n\n${premium.map((n) => `✨ ${n}`).join("\n")}\n\nإجمالي المميزة: ${premium.length} من ${numbers.length}\n\n🛡️ بوت سلطان`);
  }

  // .فحص - التحقق من وجود الأرقام على واتساب
  if (cmd === ".فحص") {
    if (!args) return reply("📋 الاستخدام:\n.فحص [الأرقام]\n\n🛡️ بوت سلطان");
    const numbers = extractNumbers(args);
    if (!numbers.length) return reply("❌ لم أجد أرقاماً للفحص.\n\n🛡️ بوت سلطان");
    await reply(`🔍 جاري فحص ${numbers.length} رقم بواسطة نظام سلطان...\n⏳ قد يستغرق هذا بعض الوقت\n\n🛡️ بوت سلطان`);

    const results = { found: [], notFound: [] };
    for (const num of numbers) {
      const clean = num.replace(/\D/g, "");
      try {
        const [result] = await client.onWhatsApp(clean + "@s.whatsapp.net");
        if (result?.exists) results.found.push(clean);
        else results.notFound.push(clean);
      } catch {
        results.notFound.push(clean);
      }
      await new Promise((r) => setTimeout(r, 500));
    }

    const text = `📊 نتائج فحص سلطان للأرقام:
━━━━━━━━━━━━━━━━
✅ موجود على واتساب: ${results.found.length}
${results.found.map((n) => `  ✔️ ${n}`).join("\n")}

❌ غير موجود: ${results.notFound.length}
${results.notFound.slice(0, 10).map((n) => `  ✘ ${n}`).join("\n")}${results.notFound.length > 10 ? `\n  ... و${results.notFound.length - 10} آخرين` : ""}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`;
    return reply(text);
  }

  // .نانو - مواصفات المعالجة
  if (cmd === ".نانو") {
    const uptime = process.uptime();
    const uptimeStr = `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m ${Math.floor(uptime % 60)}s`;
    const mem = process.memoryUsage();
    return reply(`⚡ مواصفات نظام سلطان:
━━━━━━━━━━━━━━━━
🖥️ البيئة: Node.js ${process.version}
🧠 الذاكرة المستخدمة: ${(mem.heapUsed / 1024 / 1024).toFixed(2)} MB
📦 الذاكرة الكلية: ${(mem.heapTotal / 1024 / 1024).toFixed(2)} MB
⏱️ وقت التشغيل: ${uptimeStr}
🏓 المنصة: ${process.platform}
🔢 معالج: ${process.arch}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // ═══════════════════════════════════════════
  //  3️⃣  نظام الاقتصاد والـ RPG
  // ═══════════════════════════════════════════

  // .تسجيل
  if (cmd === ".تسجيل") {
    const eco = getEconomy(senderNumber);
    if (eco.registered) return reply("✅ أنت مسجل مسبقاً في نظام سلطان الاقتصادي!\n💰 رصيدك الحالي: " + formatNumber(eco.points) + " نقطة\n\n🛡️ بوت سلطان");
    eco.registered = true;
    eco.points = 500;
    return reply(`🎉 تم تسجيلك بنجاح في نظام سلطان الاقتصادي!

👤 المستخدم: @${senderNumber.split("@")[0]}
💰 رصيدك الابتدائي: 500 نقطة 🎁
📈 استخدم .يومي لاستلام مكافأتك اليومية!

🛡️ بوت سلطان`, { mentions: [senderNumber] });
  }

  // .حذف_تسجيلي
  if (cmd === ".حذف_تسجيلي") {
    if (!economy[senderNumber]) return reply("❌ أنت غير مسجل أصلاً!\n\n🛡️ بوت سلطان");
    delete economy[senderNumber];
    return reply("🗑️ تم حذف حسابك من نظام سلطان الاقتصادي بنجاح.\n\n🛡️ بوت سلطان");
  }

  // .يومي
  if (cmd === ".يومي") {
    const eco = getEconomy(senderNumber);
    if (!eco.registered) return reply("❌ يجب التسجيل أولاً! استخدم: .تسجيل\n\n🛡️ بوت سلطان");
    const now = Date.now();
    const cooldown = 24 * 60 * 60 * 1000;
    if (now - eco.lastDaily < cooldown) {
      const remaining = cooldown - (now - eco.lastDaily);
      return reply(`⏰ لا يمكنك استلام مكافأتك اليومية الآن!\n\n⏳ الوقت المتبقي: ${msToTime(remaining)}\n\n🛡️ بوت سلطان`);
    }
    const reward = randomBetween(100, 500);
    eco.points += reward;
    eco.lastDaily = now;
    return reply(`🎁 تم استلام مكافأتك اليومية!
━━━━━━━━━━━━━━━━
💰 المكافأة: +${formatNumber(reward)} نقطة
💎 رصيدك الإجمالي: ${formatNumber(eco.points)} نقطة
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // .اسبوعي
  if (cmd === ".اسبوعي") {
    const eco = getEconomy(senderNumber);
    if (!eco.registered) return reply("❌ يجب التسجيل أولاً! استخدم: .تسجيل\n\n🛡️ بوت سلطان");
    const now = Date.now();
    const cooldown = 7 * 24 * 60 * 60 * 1000;
    if (now - eco.lastWeekly < cooldown) {
      const remaining = cooldown - (now - eco.lastWeekly);
      return reply(`⏰ لا يمكنك استلام مكافأتك الأسبوعية الآن!\n\n⏳ الوقت المتبقي: ${msToTime(remaining)}\n\n🛡️ بوت سلطان`);
    }
    const reward = randomBetween(1000, 3000);
    eco.points += reward;
    eco.lastWeekly = now;
    return reply(`🌟 تم استلام مكافأتك الأسبوعية!
━━━━━━━━━━━━━━━━
💰 المكافأة: +${formatNumber(reward)} نقطة
💎 رصيدك الإجمالي: ${formatNumber(eco.points)} نقطة
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // .شهري
  if (cmd === ".شهري") {
    const eco = getEconomy(senderNumber);
    if (!eco.registered) return reply("❌ يجب التسجيل أولاً! استخدم: .تسجيل\n\n🛡️ بوت سلطان");
    const now = Date.now();
    const cooldown = 30 * 24 * 60 * 60 * 1000;
    if (now - eco.lastMonthly < cooldown) {
      const remaining = cooldown - (now - eco.lastMonthly);
      return reply(`⏰ لا يمكنك استلام مكافأتك الشهرية الآن!\n\n⏳ الوقت المتبقي: ${msToTime(remaining)}\n\n🛡️ بوت سلطان`);
    }
    const reward = randomBetween(5000, 15000);
    eco.points += reward;
    eco.lastMonthly = now;
    return reply(`🏆 تم استلام مكافأتك الشهرية!
━━━━━━━━━━━━━━━━
💰 المكافأة: +${formatNumber(reward)} نقطة
💎 رصيدك الإجمالي: ${formatNumber(eco.points)} نقطة
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // .بروفايل
  if (cmd === ".بروفايل") {
    const eco = getEconomy(senderNumber);
    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.participant || senderNumber;
    const targetNum = targetJid.split("@")[0];
    try {
      const ppUrl = await client.profilePictureUrl(targetJid, "image").catch(() => null);
      const status = await client.fetchStatus(targetJid).catch(() => null);
      const profileText = `👤 بروفايل العضو - نظام سلطان
━━━━━━━━━━━━━━━━
📱 الرقم: +${targetNum}
🖼️ الصورة: ${ppUrl ? "✅ متاحة" : "❌ مخفية"}
📝 الحالة: ${status?.status || "لا توجد حالة"}
💰 النقاط: ${eco.registered ? formatNumber(eco.points) : "غير مسجل"}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`;
      if (ppUrl) {
        await client.sendMessage(chatId, {
          image: { url: ppUrl },
          caption: profileText,
        }, { quoted: msg });
      } else {
        await reply(profileText);
      }
    } catch {
      await reply(`👤 بروفايل: @${targetNum}\n💰 النقاط: ${eco.registered ? formatNumber(eco.points) : "غير مسجل"}\n\n🛡️ بوت سلطان`);
    }
    return;
  }

  // .سرقة
  if (cmd === ".سرقة") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const victim = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (!victim) return reply("📋 يجب الرد على رسالة الشخص الذي تريد سرقته!\n\n🛡️ بوت سلطان");
    const thiefEco = getEconomy(senderNumber);
    const victimEco = getEconomy(victim);
    if (!thiefEco.registered) return reply("❌ يجب التسجيل أولاً! .تسجيل\n\n🛡️ بوت سلطان");
    if (!victimEco.registered) return reply("❌ الضحية غير مسجلة!\n\n🛡️ بوت سلطان");
    if (victimEco.points < 50) return reply("😅 الضحية لا تملك ما يكفي للسرقة!\n\n🛡️ بوت سلطان");

    const success = Math.random() > 0.4;
    if (success) {
      const stolen = randomBetween(50, Math.min(500, victimEco.points));
      thiefEco.points += stolen;
      victimEco.points -= stolen;
      return reply(`🦹 عملية السرقة نجحت!
━━━━━━━━━━━━━━━━
🎯 المسروق منه: @${victim.split("@")[0]}
💰 المبلغ المسروق: ${formatNumber(stolen)} نقطة
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`, { mentions: [victim] });
    } else {
      const penalty = randomBetween(50, 200);
      thiefEco.points = Math.max(0, thiefEco.points - penalty);
      return reply(`🚔 فشلت عملية السرقة وتم القبض عليك!
━━━━━━━━━━━━━━━━
💸 الغرامة: -${formatNumber(penalty)} نقطة
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
    }
  }

  // ═══════════════════════════════════════════
  //  4️⃣  أوامر المجموعات والإدارة
  // ═══════════════════════════════════════════

  // .منشن
  if (cmd === ".منشن") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const members = await getGroupMembers();
    if (!members.length) return reply("❌ لا يوجد أعضاء!\n\n🛡️ بوت سلطان");
    const mentions = members.map((m) => m.id);
    const mentionText = `📢 إعلان من بوت سلطان للجميع:\n\n${args || "تنبيه لجميع أعضاء المجموعة!"}\n\n${members.map((m) => `@${m.id.split("@")[0]}`).join(" ")}\n\n🛡️ بوت سلطان`;
    return await client.sendMessage(chatId, { text: mentionText, mentions }, { quoted: msg });
  }

  // .ارفعني
  if (cmd === ".ارفعني") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    try {
      await client.groupParticipantsUpdate(chatId, [senderNumber], "promote");
      return reply(`👑 تمت ترقيتك لمشرف بنجاح!\n\n👤 @${senderNumber.split("@")[0]}\n\n🛡️ بوت سلطان`, { mentions: [senderNumber] });
    } catch {
      return reply("❌ لا أملك صلاحية الترقية في هذه المجموعة.\n\n🛡️ بوت سلطان");
    }
  }

  // .اضافه-مطور
  if (cmd === ".اضافه-مطور") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const botJid = client.user?.id;
    try {
      await client.groupParticipantsUpdate(chatId, [botJid], "promote");
      return reply("✅ تمت إضافة البوت كمشرف في المجموعة!\n\n🛡️ بوت سلطان - المطور الحصري");
    } catch {
      return reply("❌ تعذّرت العملية، يرجى منح البوت صلاحيات يدوياً.\n\n🛡️ بوت سلطان");
    }
  }

  // .اخرج
  if (cmd === ".اخرج") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    await reply("👋 وداعاً! تم طلب مغادرة المجموعة.\n\n🛡️ بوت سلطان");
    await client.groupLeave(chatId);
    return;
  }

  // .رستارت
  if (cmd === ".رستارت") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    await reply("🔄 جاري إعادة تشغيل بوت سلطان...\n\n🛡️ بوت سلطان");
    setTimeout(() => process.exit(0), 1000);
    return;
  }

  // .الجروبات
  if (cmd === ".الجروبات") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    try {
      const chats = await client.groupFetchAllParticipating();
      const groups = Object.values(chats);
      if (!groups.length) return reply("❌ البوت لا يوجد في أي مجموعة حالياً.\n\n🛡️ بوت سلطان");
      const list = groups.map((g, i) => `${i + 1}. ${g.subject} (${g.participants.length} عضو)`).join("\n");
      return reply(`📋 قائمة مجموعات بوت سلطان:
━━━━━━━━━━━━━━━━
${list}
━━━━━━━━━━━━━━━━
الإجمالي: ${groups.length} مجموعة
🛡️ بوت سلطان`);
    } catch {
      return reply("❌ تعذّر جلب قائمة المجموعات.\n\n🛡️ بوت سلطان");
    }
  }

  // .حذف_بوت
  if (cmd === ".حذف_بوت") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    await reply("⚠️ تم استلام أمر الإيقاف.\n\n🛡️ المالك الرسمي والمطور: سلطان\nيتم إيقاف البوت الآن...");
    setTimeout(() => process.exit(0), 2000);
    return;
  }

  // .ban - طرد عضو من المجموعة
  if (cmd === ".ban" || cmd === ".طرد") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (!targetJid) return reply(`📋 طريقة الاستخدام:
━━━━━━━━━━━━━━━━
رُد على رسالة العضو واكتب:
.ban

أو اكتب الأمر مع المنشن:
.ban @رقم_العضو
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);

    if (isOwner(targetJid)) return reply("🚫 لا يمكن طرد المطور سلطان!\n\n🛡️ المالك الرسمي والمطور: سلطان");

    try {
      await client.groupParticipantsUpdate(chatId, [targetJid], "remove");
      return reply(`🔨 تم تنفيذ أمر الطرد بنجاح!
━━━━━━━━━━━━━━━━
👤 العضو المطرود: @${targetJid.split("@")[0]}
⚖️ القرار: طرد نهائي من المجموعة
🛡️ المنفّذ: بوت سلطان
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`, { mentions: [targetJid] });
    } catch {
      return reply(`❌ فشل طرد العضو!
━━━━━━━━━━━━━━━━
تأكد من أن البوت مشرف في المجموعة
🛡️ بوت سلطان`);
    }
  }

  // .unban - إعادة عضو للمجموعة
  if (cmd === ".unban" || cmd === ".رفع_حظر") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    const rawArg = args.replace(/[@+\s]/g, "").trim();
    if (!rawArg) return reply(`📋 طريقة الاستخدام:
━━━━━━━━━━━━━━━━
.unban [رقم الهاتف]

مثال:
.unban 966501234567
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);

    const targetJid = `${rawArg}@s.whatsapp.net`;
    try {
      await client.groupParticipantsUpdate(chatId, [targetJid], "add");
      return reply(`✅ تم رفع الحظر وإعادة العضو بنجاح!
━━━━━━━━━━━━━━━━
👤 العضو: @${rawArg}
🎉 تمت إعادته للمجموعة
🛡️ المنفّذ: بوت سلطان
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`, { mentions: [targetJid] });
    } catch {
      return reply(`❌ فشل رفع الحظر!
━━━━━━━━━━━━━━━━
تأكد من صحة الرقم وأن البوت مشرف
🛡️ بوت سلطان`);
    }
  }

  // .مسح - حذف رسالة بالرد عليها
  if (cmd === ".مسح" || cmd === ".delete") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");

    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const quotedMsgId = contextInfo?.stanzaId;
    const quotedParticipant = contextInfo?.participant || chatId;

    if (!quotedMsgId) {
      return reply(`📋 طريقة الاستخدام:
━━━━━━━━━━━━━━━━
رُد على الرسالة التي تريد حذفها واكتب:
.مسح
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    }

    try {
      await client.sendMessage(chatId, {
        delete: {
          remoteJid: chatId,
          fromMe: false,
          id: quotedMsgId,
          participant: quotedParticipant,
        },
      });
      return reply(`🗑️ تم حذف الرسالة بنجاح!
━━━━━━━━━━━━━━━━
✅ الرسالة تم مسحها للجميع
🛡️ المنفّذ: بوت سلطان
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply(`❌ فشل حذف الرسالة!
━━━━━━━━━━━━━━━━
تأكد من أن البوت مشرف في المجموعة
🛡️ بوت سلطان`);
    }
  }

  // .قفل - إغلاق المجموعة (للمشرفين فقط)
  if (cmd === ".قفل" || cmd === ".lock") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    try {
      await client.groupSettingUpdate(chatId, "announcement");
      return reply(`🔒 تم قفل المجموعة بنجاح!
━━━━━━━━━━━━━━━━
⛔ الإرسال الآن للمشرفين فقط
👑 قرار من: سلطان
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply(`❌ فشل قفل المجموعة!
━━━━━━━━━━━━━━━━
تأكد من أن البوت مشرف في المجموعة
🛡️ بوت سلطان`);
    }
  }

  // .فتح - فتح المجموعة للجميع
  if (cmd === ".فتح" || cmd === ".unlock") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    try {
      await client.groupSettingUpdate(chatId, "not_announcement");
      return reply(`🔓 تم فتح المجموعة بنجاح!
━━━━━━━━━━━━━━━━
✅ جميع الأعضاء يستطيعون الإرسال الآن
👑 قرار من: سلطان
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply(`❌ فشل فتح المجموعة!
━━━━━━━━━━━━━━━━
تأكد من أن البوت مشرف في المجموعة
🛡️ بوت سلطان`);
    }
  }

  // .تغيير_اسم - تغيير اسم المجموعة
  if (cmd === ".تغيير_اسم") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    if (!args) return reply(`📋 طريقة الاستخدام:\n.تغيير_اسم [الاسم الجديد]\n\n🛡️ المالك الرسمي والمطور: سلطان`);
    try {
      await client.groupUpdateSubject(chatId, args);
      return reply(`✅ تم التعديل بنجاح بواسطة نظام سلطان
━━━━━━━━━━━━━━━━
📝 الاسم الجديد: ${args}
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply(`❌ فشل تغيير اسم المجموعة!\n\nتأكد من أن البوت مشرف في المجموعة\n\n🛡️ بوت سلطان`);
    }
  }

  // .تغيير_وصف - تغيير وصف المجموعة
  if (cmd === ".تغيير_وصف") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    if (!args) return reply(`📋 طريقة الاستخدام:\n.تغيير_وصف [الوصف الجديد]\n\n🛡️ المالك الرسمي والمطور: سلطان`);
    try {
      await client.groupUpdateDescription(chatId, args);
      return reply(`✅ تم التعديل بنجاح بواسطة نظام سلطان
━━━━━━━━━━━━━━━━
📄 الوصف الجديد: ${args}
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply(`❌ فشل تغيير وصف المجموعة!\n\nتأكد من أن البوت مشرف في المجموعة\n\n🛡️ بوت سلطان`);
    }
  }

  // .رابط - توليد رابط دعوة جديد للمجموعة
  if (cmd === ".رابط" || cmd === ".invite") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    try {
      const code = await client.groupInviteCode(chatId);
      return reply(`🔗 رابط دعوة المجموعة:
━━━━━━━━━━━━━━━━
https://chat.whatsapp.com/${code}
━━━━━━━━━━━━━━━━
⚠️ لإلغاء هذا الرابط وتوليد رابط جديد أرسل:
.رابط_جديد
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply("❌ فشل جلب رابط المجموعة!\n\nتأكد من أن البوت مشرف في المجموعة\n\n🛡️ بوت سلطان");
    }
  }

  // .رابط_جديد - إعادة تعيين رابط الدعوة
  if (cmd === ".رابط_جديد" || cmd === ".reset_invite") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    try {
      const code = await client.groupRevokeInvite(chatId);
      return reply(`✅ تم إنشاء رابط دعوة جديد بنجاح!
━━━━━━━━━━━━━━━━
🔗 الرابط الجديد:
https://chat.whatsapp.com/${code}
━━━━━━━━━━━━━━━━
⚠️ الرابط القديم لم يعد يعمل
🛡️ المالك الرسمي والمطور: سلطان`);
    } catch {
      return reply("❌ فشل إعادة تعيين رابط المجموعة!\n\nتأكد من أن البوت مشرف في المجموعة\n\n🛡️ بوت سلطان");
    }
  }

  // .antilink - تفعيل/تعطيل الحماية من الروابط
  if (cmd === ".antilink") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    if (antilinkGroups.has(chatId)) {
      antilinkGroups.delete(chatId);
      return reply(`🔓 تم تعطيل الحماية من الروابط في هذه المجموعة
━━━━━━━━━━━━━━━━
⚠️ الأعضاء الآن يستطيعون إرسال روابط
🛡️ المالك الرسمي والمطور: سلطان`);
    } else {
      antilinkGroups.add(chatId);
      return reply(`🔒 تم تفعيل الحماية من الروابط!
━━━━━━━━━━━━━━━━
✅ أي رابط يُرسَل سيُحذف فوراً
⚠️ التحذير الأول: حذف الرابط + تنبيه
🔨 التحذير الثاني: طرد تلقائي
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    }
  }

  // .تحذير - إرسال تحذير لعضو مع حظر تلقائي عند الثالث
  if (cmd === ".تحذير" || cmd === ".warn") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (!targetJid) return reply(`📋 طريقة الاستخدام:
━━━━━━━━━━━━━━━━
رُد على رسالة العضو واكتب:
.تحذير

أو مع سبب:
.تحذير [السبب]
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);

    if (isOwner(targetJid)) return reply("🚫 لا يمكن تحذير المطور سلطان!\n\n🛡️ المالك الرسمي والمطور: سلطان");

    const reason = args || "مخالفة قوانين المجموعة";
    const count = addWarning(chatId, targetJid);
    const MAX_WARNS = 3;
    const remaining = MAX_WARNS - count;
    const stars = "⭐".repeat(count) + "☆".repeat(MAX_WARNS - count);

    if (count >= MAX_WARNS) {
      resetWarnings(chatId, targetJid);
      try {
        await client.groupParticipantsUpdate(chatId, [targetJid], "remove");
      } catch (_) {}
      return await client.sendMessage(chatId, {
        text: `⛔ تم تنفيذ الحظر التلقائي!
━━━━━━━━━━━━━━━━
👤 العضو: @${targetJid.split("@")[0]}
📊 التحذيرات: ${stars}
⚠️ السبب: ${reason}
━━━━━━━━━━━━━━━━
🔨 وصل العضو للحد الأقصى (${MAX_WARNS}/${MAX_WARNS}) وتم طرده تلقائياً
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`,
        mentions: [targetJid],
      }, { quoted: msg });
    }

    return await client.sendMessage(chatId, {
      text: `⚠️ تحذير رسمي من إدارة سلطان!
━━━━━━━━━━━━━━━━
👤 العضو: @${targetJid.split("@")[0]}
📊 التحذيرات: ${stars} (${count}/${MAX_WARNS})
⚠️ السبب: ${reason}
${remaining === 1
  ? "🔴 تحذير أخير! التحذير القادم يؤدي للطرد الفوري!"
  : `🟡 تبقّى ${remaining} تحذير قبل الحظر التلقائي`}
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`,
      mentions: [targetJid],
    }, { quoted: msg });
  }

  // .تحذيرات - عرض تحذيرات الأعضاء في المجموعة
  if (cmd === ".تحذيرات" || cmd === ".warns") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    const groupWarns = warnings[chatId] || {};
    const activeWarns = Object.entries(groupWarns).filter(([, c]) => c > 0);

    if (!activeWarns.length) return reply(`✅ لا يوجد أي تحذيرات في هذه المجموعة حالياً
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);

    const MAX_WARNS = 3;
    const list = activeWarns
      .map(([jid, count]) => {
        const stars = "⭐".repeat(count) + "☆".repeat(MAX_WARNS - count);
        return `👤 @${jid.split("@")[0]} — ${stars} (${count}/${MAX_WARNS})`;
      })
      .join("\n");

    return await client.sendMessage(chatId, {
      text: `📋 سجل التحذيرات - بوت سلطان:
━━━━━━━━━━━━━━━━
${list}
━━━━━━━━━━━━━━━━
إجمالي المحذَّرين: ${activeWarns.length} عضو
🛡️ المالك الرسمي والمطور: سلطان`,
      mentions: activeWarns.map(([jid]) => jid),
    }, { quoted: msg });
  }

  // .مسح_تحذير - إعادة تعيين تحذيرات عضو
  if (cmd === ".مسح_تحذير" || cmd === ".resetwarn") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");

    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (!targetJid) return reply(`📋 طريقة الاستخدام:
━━━━━━━━━━━━━━━━
رُد على رسالة العضو واكتب:
.مسح_تحذير
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);

    const before = getWarnings(chatId, targetJid);
    resetWarnings(chatId, targetJid);

    return reply(`✅ تم مسح تحذيرات العضو!
━━━━━━━━━━━━━━━━
👤 العضو: @${targetJid.split("@")[0]}
🗑️ التحذيرات المحذوفة: ${before}
📊 الرصيد الحالي: ☆☆☆ (0/3)
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`, { mentions: [targetJid] });
  }

  // .broadcast - إرسال رسالة جماعية لجميع المجموعات
  if (cmd === ".broadcast" || cmd === ".بث") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!args) {
      return reply(`📢 أمر البث الجماعي - بوت سلطان
━━━━━━━━━━━━━━━━
📋 الاستخدام:
.broadcast [الرسالة]

مثال:
.broadcast مرحباً بالجميع من سلطان! 👑
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    }

    let groups = [];
    try {
      const chats = await client.groupFetchAllParticipating();
      groups = Object.values(chats);
    } catch {
      return reply("❌ تعذّر جلب قائمة المجموعات.\n\n🛡️ بوت سلطان");
    }

    if (!groups.length) return reply("❌ البوت غير موجود في أي مجموعة حالياً.\n\n🛡️ بوت سلطان");

    await reply(`📡 جاري البث لـ ${groups.length} مجموعة...\n⏳ يرجى الانتظار\n\n🛡️ المالك الرسمي والمطور: سلطان`);

    const broadcastMsg = `📢 رسالة من المطور سلطان:
━━━━━━━━━━━━━━━━
${args}
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`;

    let sent = 0;
    let failed = 0;
    for (const group of groups) {
      try {
        await client.sendMessage(group.id, { text: broadcastMsg });
        sent++;
        await new Promise((r) => setTimeout(r, 1000));
      } catch {
        failed++;
      }
    }

    return reply(`✅ اكتمل البث الجماعي!
━━━━━━━━━━━━━━━━
📤 تم الإرسال: ${sent} مجموعة
❌ فشل الإرسال: ${failed} مجموعة
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // .تنصيب
  if (cmd === ".تنصيب") {
    return reply(`📦 معلومات تنصيب بوت سلطان الشامل:
━━━━━━━━━━━━━━━━
1️⃣ npm install
2️⃣ node index.js
3️⃣ امسح رمز QR
━━━━━━━━━━━━━━━━
🔗 المكتبة: @whiskeysockets/baileys
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // ═══════════════════════════════════════════
  //  5️⃣  الترفيه والألعاب
  // ═══════════════════════════════════════════

  // .بنج
  if (cmd === ".بنج") {
    const start = Date.now();
    const sentMsg = await client.sendMessage(chatId, { text: "🏓 جاري القياس..." }, { quoted: msg });
    const ping = Date.now() - start;
    const totalUptime = Date.now() - botStartTime;
    const days = Math.floor(totalUptime / 86400000);
    const hours = Math.floor((totalUptime % 86400000) / 3600000);
    return reply(`🏓 بونج! نتائج سلطان:
━━━━━━━━━━━━━━━━
⚡ سرعة الاستجابة: ${ping}ms
🟢 حالة البوت: متصل وجاهز
⏱️ وقت التشغيل: ${days}د ${hours}س
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // .معلومات
  if (cmd === ".معلومات") {
    return reply(`ℹ️ معلومات بوت سلطان الشامل:
━━━━━━━━━━━━━━━━
🤖 الاسم: بوت سلطان الشامل
👨‍💻 المطور الحصري: سلطان
📦 الإصدار: 3.0.0
🔧 المحرك: @whiskeysockets/baileys
💻 Node.js: ${process.version}
━━━━━━━━━━━━━━━━
⚡ الميزات:
  ✅ أوامر الميديا والتحميل
  ✅ نظام اقتصاد متكامل
  ✅ أدوات المجموعات
  ✅ القسم الديني
  ✅ 80+ أمر متكامل
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // .حقوق
  if (cmd === ".حقوق") {
    return reply(`🛡️ المالك الرسمي والمطور: سلطان

جميع حقوق هذا البوت محفوظة حصرياً لـ سلطان ©
يُمنع نسخ أو توزيع هذا البوت دون إذن صريح.

🤖 بوت سلطان الشامل - النسخة الحصرية
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // .طلاق
  if (cmd === ".طلاق") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const member1 = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (member1 && marriages[member1]) {
      const partner = marriages[member1];
      delete marriages[member1];
      delete marriages[partner];
      return reply(`📜 وثيقة الطلاق الرسمية - بوت سلطان
━━━━━━━━━━━━━━━━
💔 تم الطلاق بين:
👤 @${member1.split("@")[0]}
💔 و @${partner.split("@")[0]}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`, { mentions: [member1, partner] });
    }
    return reply("❌ لا يوجد زواج مسجل لهذا الشخص!\n\n🛡️ بوت سلطان");
  }

  // .زوجت / .زوجتي
  if (cmd === ".زوجت" || cmd === ".زوجتي") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const members = await getGroupMembers();
    if (members.length < 2) return reply("❌ لا يوجد أعضاء كافيون!\n\n🛡️ بوت سلطان");

    let partner1 = senderNumber;
    let partner2 = members.filter((m) => m.id !== senderNumber)[Math.floor(Math.random() * (members.length - 1))]?.id;
    if (!partner2) return reply("❌ لا يوجد عضو مناسب للزواج!\n\n🛡️ بوت سلطان");

    marriages[partner1] = partner2;
    marriages[partner2] = partner1;

    return reply(`💍 وثيقة الزواج الرسمية - بوت سلطان
━━━━━━━━━━━━━━━━
🎊 تم عقد الزواج بين:
💑 @${partner1.split("@")[0]}
💕 و @${partner2.split("@")[0]}
━━━━━━━━━━━━━━━━
تهانينا للعروسين! 🎉
🛡️ بوت سلطان`, { mentions: [partner1, partner2] });
  }

  // .اربعين
  if (cmd === ".اربعين") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const percent = randomBetween(1, 100);
    const targetJid = msg.message?.extendedTextMessage?.contextInfo?.participant || senderNumber;
    return reply(`🎯 رادار سلطان - نسبة الأربعين:
━━━━━━━━━━━━━━━━
👤 @${targetJid.split("@")[0]}
📊 نسبة الأربعين: ${percent}%
${percent > 50 ? "😂 ماشاء الله عليك!" : "😅 تقدر تتحسن!"}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`, { mentions: [targetJid] });
  }

  // .مشعوذه
  if (cmd === ".مشعوذه") {
    const fortunes = [
      "🔮 رادار سلطان يقول: سيأتيك خير كثير قريباً!",
      "🔮 رادار سلطان يقول: احذر من شخص قريب منك يحسدك!",
      "🔮 رادار سلطان يقول: ستتحقق أمنيتك الكبرى هذا الشهر!",
      "🔮 رادار سلطان يقول: فرصة ذهبية ستطرق بابك قريباً!",
      "🔮 رادار سلطان يقول: الخير قادم لك بإذن الله!",
      "🔮 رادار سلطان يقول: ابتعد عن الناس السلبيين حولك!",
    ];
    return reply(`${fortunes[Math.floor(Math.random() * fortunes.length)]}\n\n🛡️ بوت سلطان`);
  }

  // .ام
  if (cmd === ".ام") {
    if (!isGroup) return reply("❌ هذا الأمر للمجموعات فقط!\n\n🛡️ بوت سلطان");
    const member = await getRandomMember();
    if (!member) return reply("❌ لا يوجد أعضاء!\n\n🛡️ بوت سلطان");
    return reply(`👩 أم المجموعة - اختيار بوت سلطان:
━━━━━━━━━━━━━━━━
👑 @${member.id.split("@")[0]} هي أم الجميع في هذه المجموعة! 😂
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`, { mentions: [member.id] });
  }

  // .ايموجي
  if (cmd === ".ايموجي") {
    const emojis = ["😂", "🔥", "💎", "🌟", "🎯", "👑", "💪", "🚀", "🌈", "❤️", "🎉", "🤣", "😎", "🌙", "⭐"];
    const randomEmojis = Array.from({ length: 10 }, () => emojis[Math.floor(Math.random() * emojis.length)]).join(" ");
    return reply(`🎨 إيموجي عشوائي من سلطان:\n\n${randomEmojis}\n\n🛡️ بوت سلطان`);
  }

  // .علم
  if (cmd === ".علم") {
    const facts = [
      "🌍 الماء يغطي 71% من سطح الأرض!",
      "🧠 دماغ الإنسان يحتوي على 86 مليار خلية عصبية!",
      "🌙 القمر يبعد عن الأرض 384,400 كيلومتر!",
      "⚡ البرق يمكن أن يصل حرارته إلى 30,000 كلفن!",
      "🐋 قلب الحوت الأزرق يزن 600 كيلوغرام!",
      "🌞 الضوء يستغرق 8 دقائق للوصول من الشمس إلى الأرض!",
      "🦋 الفراشة تتذوق بأرجلها!",
      "🐘 الفيل هو الحيوان الوحيد الذي لا يستطيع القفز!",
    ];
    return reply(`💡 معلومة علمية من بوت سلطان:\n\n${facts[Math.floor(Math.random() * facts.length)]}\n\n🛡️ بوت سلطان`);
  }

  // .مسابقه
  if (cmd === ".مسابقه") {
    const questions = [
      { q: "ما عاصمة المملكة العربية السعودية؟", a: "الرياض" },
      { q: "كم عدد أيام السنة الميلادية؟", a: "365" },
      { q: "ما أكبر قارة في العالم؟", a: "آسيا" },
      { q: "ما اسم أول إنسان خلقه الله؟", a: "آدم" },
      { q: "كم عدد سور القرآن الكريم؟", a: "114" },
    ];
    const q = questions[Math.floor(Math.random() * questions.length)];
    return reply(`🎯 مسابقة سلطان الثقافية:
━━━━━━━━━━━━━━━━
❓ السؤال: ${q.q}
💡 أرسل إجابتك للفوز بنقاط!
🏆 الإجابة الصحيحة: ${q.a}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // .فضح
  if (cmd === ".فضح") {
    const contextMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!contextMsg) return reply("❌ يجب الرد على رسالة المشاهدة مرة واحدة!\n\n🛡️ بوت سلطان");

    const viewOnceMsg = contextMsg?.viewOnceMessage?.message || contextMsg?.viewOnceMessageV2?.message;
    if (!viewOnceMsg) return reply("❌ الرسالة المردود عليها ليست رسالة مشاهدة مرة!\n\n🛡️ بوت سلطان");

    try {
      if (viewOnceMsg.imageMessage) {
        const buffer = await client.downloadMediaMessage(viewOnceMsg.imageMessage);
        await client.sendMessage(chatId, {
          image: buffer,
          caption: "🕵️ تم الفضح بواسطة بوت سلطان! 😂\n\n🛡️ بوت سلطان",
        }, { quoted: msg });
      } else if (viewOnceMsg.videoMessage) {
        const buffer = await client.downloadMediaMessage(viewOnceMsg.videoMessage);
        await client.sendMessage(chatId, {
          video: buffer,
          caption: "🕵️ تم الفضح بواسطة بوت سلطان! 😂\n\n🛡️ بوت سلطان",
        }, { quoted: msg });
      } else {
        return reply("❌ نوع الوسائط غير مدعوم للفضح.\n\n🛡️ بوت سلطان");
      }
    } catch {
      return reply("❌ فشل في فضح الرسالة. قد تكون منتهية الصلاحية.\n\n🛡️ بوت سلطان");
    }
    return;
  }

  // ═══════════════════════════════════════════
  //  6️⃣  القسم الديني والتعليمي
  // ═══════════════════════════════════════════

  // .اذكار
  if (cmd === ".اذكار") {
    const dhikr = adhkar[Math.floor(Math.random() * adhkar.length)];
    return reply(`📿 ذكر من بوت سلطان:
━━━━━━━━━━━━━━━━
${dhikr}
━━━━━━━━━━━━━━━━
🌙 اللهم اجعلنا من الذاكرين
🛡️ بوت سلطان`);
  }

  // .استغفار
  if (cmd === ".استغفار") {
    const istighfar = astaghfar[Math.floor(Math.random() * astaghfar.length)];
    return reply(`🤲 استغفار من بوت سلطان:
━━━━━━━━━━━━━━━━
${istighfar}
━━━━━━━━━━━━━━━━
🌹 اللهم اغفر لنا ولوالدينا
🛡️ بوت سلطان`);
  }

  // .شيخ1 / .تست2 / .تست3 / .تست4
  if (cmd === ".شيخ1" || cmd === ".تست2" || cmd === ".تست3" || cmd === ".تست4") {
    const islamicContent = {
      ".شيخ1": "📖 قال الله تعالى: ﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا * وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ﴾ [الطلاق: 2-3]\n\n💚 التفسير: من خاف الله وراقبه في أفعاله وتركاته، فتح الله له أبواب الفرج والرزق من حيث لا يخطر بباله.",
      ".تست2": "📖 قال النبي ﷺ: «مَنْ كَانَ آخِرُ كَلَامِهِ لَا إِلَهَ إِلَّا اللَّهُ دَخَلَ الْجَنَّةَ» [رواه أبو داود]\n\n💚 الفائدة: احرص على إكثار ذكر لا إله إلا الله في حياتك.",
      ".تست3": "📖 قال الله تعالى: ﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾ [الشرح: 6]\n\n💚 بشرى: مهما اشتدّ الكرب فإن الفرج قريب بإذن الله.",
      ".تست4": "📖 قال النبي ﷺ: «عَجَبًا لِأَمْرِ الْمُؤْمِنِ، إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ» [رواه مسلم]\n\n💚 الفائدة: المؤمن يشكر في السراء ويصبر في الضراء، وكلاهما خير له.",
    };
    return reply(`${islamicContent[cmd]}\n\n🛡️ بوت سلطان`);
  }

  // .انطق
  if (cmd === ".انطق") {
    if (!args) return reply("📋 الاستخدام:\n.انطق [النص]\n\n🛡️ بوت سلطان");
    return reply(`🔊 سلطان ينطق:\n\n"${args}"\n\n🛡️ بوت سلطان`);
  }

  // ═══════════════════════════════════════════
  //  7️⃣  أوامر التحميل والميديا (محاكاة)
  // ═══════════════════════════════════════════

  const mediaCommands = {
    ".انستا": { name: "إنستاغرام", tip: "أرسل رابط المنشور أو الريلز" },
    ".تيك": { name: "تيك توك", tip: "أرسل رابط الفيديو" },
    ".فيس": { name: "فيسبوك", tip: "أرسل رابط الفيديو أو المنشور" },
    ".ميديافاير": { name: "ميديافاير", tip: "أرسل رابط الملف" },
    ".تلي": { name: "تيليغرام", tip: "أرسل رابط الملف" },
    ".يوتيوب": { name: "يوتيوب", tip: "أرسل رابط الفيديو" },
    ".يوت_اغنيه": { name: "يوتيوب موسيقى", tip: "أرسل رابط الأغنية أو اسمها" },
    ".ستوري": { name: "الستوري", tip: "أرسل رابط الستوري أو معرف الحساب" },
    ".شغل": { name: "الصوت", tip: "أرسل اسم الأغنية أو الرابط" },
    ".فيديو": { name: "الفيديو", tip: "أرسل اسم الفيديو أو الرابط" },
    ".جوده_فيديو": { name: "جودة الفيديو", tip: "أرسل الرابط واختر الجودة: 360p/720p/1080p" },
  };

  if (mediaCommands[cmd]) {
    const { name, tip } = mediaCommands[cmd];
    if (!args) {
      return reply(`📥 أمر التحميل - ${name}
━━━━━━━━━━━━━━━━
📋 الاستخدام: ${cmd} [الرابط]
💡 نصيحة: ${tip}
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
    }
    return reply(`⏳ نظام سلطان يعمل على تحضير ملف ${name}...
━━━━━━━━━━━━━━━━
🔗 الرابط: ${args.slice(0, 50)}${args.length > 50 ? "..." : ""}
📊 الحالة: جاري المعالجة...
⚡ سيصلك الملف خلال لحظات
━━━━━━━━━━━━━━━━
🛡️ بوت سلطان`);
  }

  // ═══════════════════════════════════════════
  //  8️⃣  تحويل الوسائط
  // ═══════════════════════════════════════════

  // .نسخ
  if (cmd === ".نسخ") {
    const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quotedMsg) return reply("❌ يجب الرد على الرسالة التي تريد نسخها!\n\n🛡️ بوت سلطان");
    const text = quotedMsg.conversation || quotedMsg.extendedTextMessage?.text || "لا يوجد نص";
    return reply(`📋 النص المنسوخ:\n\n${text}\n\n🛡️ بوت سلطان`);
  }

  // .لجيف / .لصوره / .لفيديو / .لرابط
  if (cmd === ".لجيف" || cmd === ".لصوره" || cmd === ".لفيديو" || cmd === ".لرابط") {
    const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quotedMsg) return reply("❌ يجب الرد على الوسائط التي تريد تحويلها!\n\n🛡️ بوت سلطان");

    const conversionMap = {
      ".لجيف": "GIF متحرك",
      ".لصوره": "صورة",
      ".لفيديو": "فيديو",
      ".لرابط": "رابط مباشر",
    };

    try {
      const mediaMsg = quotedMsg.imageMessage || quotedMsg.videoMessage || quotedMsg.stickerMessage;
      if (!mediaMsg) return reply("❌ لا توجد وسائط في الرسالة المردود عليها!\n\n🛡️ بوت سلطان");

      const buffer = await client.downloadMediaMessage(
        { message: quotedMsg },
        "buffer",
        {}
      );

      if (cmd === ".لصوره") {
        await client.sendMessage(chatId, { image: buffer, caption: "🖼️ تم التحويل إلى صورة!\n🛡️ بوت سلطان" }, { quoted: msg });
      } else if (cmd === ".لجيف") {
        await client.sendMessage(chatId, { video: buffer, gifPlayback: true, caption: "🎞️ تم التحويل إلى GIF!\n🛡️ بوت سلطان" }, { quoted: msg });
      } else if (cmd === ".لفيديو") {
        await client.sendMessage(chatId, { video: buffer, caption: "🎥 تم التحويل إلى فيديو!\n🛡️ بوت سلطان" }, { quoted: msg });
      } else {
        return reply(`🔗 تحويل الوسائط إلى رابط:\n\nسيتم رفع الملف وإرسال الرابط قريباً...\n\n🛡️ بوت سلطان`);
      }
    } catch (e) {
      return reply(`❌ فشل التحويل إلى ${conversionMap[cmd]}.\n🔄 حاول مجدداً.\n\n🛡️ بوت سلطان`);
    }
    return;
  }

  // ═══════════════════════════════════════════
  //  9️⃣  الصفات العشوائية للأعضاء
  // ═══════════════════════════════════════════

  if (personalityCommands[cmd]) {
    const trait = personalityCommands[cmd];
    let targetJid;

    const mentionedJid = msg.message?.extendedTextMessage?.contextInfo?.participant;
    if (mentionedJid) {
      targetJid = mentionedJid;
    } else if (isGroup) {
      const member = await getRandomMember();
      targetJid = member?.id || senderNumber;
    } else {
      targetJid = senderNumber;
    }

    const percent = randomBetween(70, 100);
    const funResponses = [
      `😂 ماشاء الله عليه/عليها!`,
      `🤣 والله ما في كلام!`,
      `😅 الرادار ما يكذب!`,
      `🔥 مؤكد 100% من نظام سلطان!`,
      `👑 الأول والأخير!`,
    ];
    const funResponse = funResponses[Math.floor(Math.random() * funResponses.length)];

    return reply(`🎯 تم تحليل الحساب بواسطة رادار سلطان:
━━━━━━━━━━━━━━━━
👤 العضو: @${targetJid.split("@")[0]}
✨ الصفة: ${trait}
📊 النسبة: ${percent}%
${funResponse}
━━━━━━━━━━━━━━━━
🛡️ حقوق بوت سلطان`, { mentions: [targetJid] });
  }

  // ═══════════════════════════════════════════
  //  🔟  أوامر الإحصاءات والإدارة الإضافية
  // ═══════════════════════════════════════════

  // .احصائيات_البوتات
  if (cmd === ".احصائيات_البوتات") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    const totalUsers = Object.keys(economy).length;
    const registeredUsers = Object.values(economy).filter((u) => u.registered).length;
    const totalMarriages = Object.keys(marriages).length / 2;
    const uptime = process.uptime();

    return reply(`📊 إحصاءات بوت سلطان الشامل:
━━━━━━━━━━━━━━━━
👥 إجمالي المستخدمين: ${totalUsers}
✅ المسجلين: ${registeredUsers}
💍 الزيجات الحالية: ${Math.floor(totalMarriages)}
⏱️ وقت التشغيل: ${Math.floor(uptime / 3600)}س ${Math.floor((uptime % 3600) / 60)}د
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // ═══════════════════════════════════════════
  //  🤖  نظام البوتات الفرعية
  // ═══════════════════════════════════════════

  // .سلطان [كلمة_المرور] — تنصيب بوت فرعي
  if (cmd === ".سلطان") {
    if (!subBotManager) return reply("❌ مدير البوتات الفرعية غير متاح\n\n🛡️ بوت سلطان");
    const { PAIRING_PASSWORD } = require("./subbot-manager");

    if (!args || args.trim() !== PAIRING_PASSWORD) {
      return reply(`🔐 نظام البوتات الفرعية — بوت سلطان
━━━━━━━━━━━━━━━━
❌ كلمة المرور غير صحيحة أو مفقودة

📋 الاستخدام:
.سلطان ${PAIRING_PASSWORD}

⚠️ كلمة المرور مطلوبة للوصول للنظام
🛡️ المالك الرسمي والمطور: سلطان`);
    }

    const senderPhone = senderNumber.split("@")[0];

    // رسالة الانتظار
    await reply(`⏳ جاري تنصيب بوت للرقم ${senderPhone}...
━━━━━━━━━━━━━━━━
🔄 جاري الاتصال بخوادم واتساب
⏱️ قد يستغرق هذا 10-20 ثانية
🛡️ بوت سلطان`);

    // استدعاء نظام الربط
    const result = await subBotManager.pair(senderNumber, client, chatId);

    if (!result.ok) {
      return reply(`${result.msg}\n\n🛡️ المالك الرسمي والمطور: سلطان`);
    }

    const pairingMsg = result.pairingCode
      ? `🔐⤿ نـظـام الـبـوتـات الـفـرعـيـه 𑁍
⊱⋅ ──────────── ⋅⊰
📱 — الرقم: ${result.phone}
🔑 — الكود: ${result.pairingCode}
⊱⋅ ──────────── ⋅⊰
📲 خطوات الربط:
1️⃣ افتح واتساب على هاتفك
2️⃣ اذهب إلى الأجهزة المرتبطة
3️⃣ اضغط "ربط جهاز"
4️⃣ اختر "ربط برقم الهاتف"
5️⃣ أدخل الكود أعلاه
⊱⋅ ──────────── ⋅⊰
⏰ الكود صالح لمدة 60 ثانية
🛡️ المالك الرسمي والمطور: سلطان`
      : `✅ البوت الفرعي مسجّل مسبقاً للرقم ${result.phone}
━━━━━━━━━━━━━━━━
جاري إعادة الاتصال...
🛡️ بوت سلطان`;

    return reply(pairingMsg);
  }

  // .حالة / .status — التحقق من حالة البوت الفرعي
  if (cmd === ".حالة" || cmd === ".status") {
    if (!subBotManager) return reply("❌ مدير البوتات الفرعية غير متاح\n\n🛡️ بوت سلطان");

    const info = subBotManager.getStatus(senderNumber);
    const statusIcon = {
      "connected": "🟢",
      "جاري الربط": "🔄",
      "منقطع": "🔴",
      "خطأ": "⛔",
      "تم تسجيل الخروج": "⚪",
      "غير مُنصَّب": "⭕",
    }[info.status] || "❓";

    return reply(`📊 حالة البوت الفرعي — نظام سلطان
━━━━━━━━━━━━━━━━
📱 الرقم: ${info.phone}
${statusIcon} الحالة: ${info.status}
${info.code ? `🔑 كود الربط: ${info.code}` : ""}
━━━━━━━━━━━━━━━━
${info.status === "غير مُنصَّب"
  ? "💡 لتنصيب بوت فرعي أرسل:\n.سلطان Sultan_86"
  : info.status === "connected"
    ? "✅ البوت الفرعي يعمل بكفاءة"
    : info.status === "جاري الربط"
      ? "⏳ الرجاء إدخال كود الربط في واتساب"
      : "💡 أرسل .سلطان Sultan_86 لإعادة الربط"
}
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // .جلسات — قائمة كل البوتات الفرعية (للمالك فقط)
  if (cmd === ".جلسات") {
    if (!isOwner(senderNumber)) return reply("🚫 هذا الأمر حصري للمطور سلطان فقط!\n\n🛡️ المالك الرسمي والمطور: سلطان");
    if (!subBotManager) return reply("❌ مدير البوتات الفرعية غير متاح\n\n🛡️ بوت سلطان");

    const sessions = subBotManager.getAllSessions();
    if (!sessions.length) {
      return reply(`📋 لا توجد بوتات فرعية نشطة حالياً
━━━━━━━━━━━━━━━━
🛡️ المالك الرسمي والمطور: سلطان`);
    }

    const icons = { connected: "🟢", "جاري الربط": "🔄", "منقطع": "🔴", "خطأ": "⛔" };
    const list = sessions.map((s) => {
      const icon = icons[s.status] || "❓";
      const idle = Math.floor((Date.now() - s.lastActive) / 60000);
      return `${icon} +${s.phone} — ${s.status} (خمول: ${idle}د)`;
    }).join("\n");

    return reply(`📊 قائمة البوتات الفرعية — بوت سلطان:
━━━━━━━━━━━━━━━━
${list}
━━━━━━━━━━━━━━━━
المجموع: ${sessions.length} بوت
🛡️ المالك الرسمي والمطور: سلطان`);
  }

  // أوامر غير معروفة - لا نرد لتجنب الإزعاج
  console.log('Command matched: NO_MATCH —', cmd);
}

module.exports = { handleBotCommands };
