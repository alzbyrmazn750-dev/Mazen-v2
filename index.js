/*
╔══════════════════════════════════════╗
║        LASINDU MINI BOT V32.0        ║
║        Programmer: Mazen Al-Zubair  ║
║        المبرمج: مازن الزبير         ║
║        جميع الحقوق محفوظة           ║
╚══════════════════════════════════════╝
*/

require('dotenv').config();
const fs = require('fs');
const http = require('http');
const axios = require('axios');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');

const PORT = process.env.PORT || 8080;
// ⚠️ ضع رقمك هنا (الرقم الآخر أو الأساسي)
const PHONE_NUMBER = "967784693919"; 
const OWNER_NUMBER = "967784693919";
const OPENROUTER_API_KEY = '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';

const SESSION_DIR = './session';
const ABSENCE_FILE = './absence-data.json';

let sock;
let absenceMode = false;
const processedMessages = new Set();
const absenceReplied = new Set();
const activeRiddles = new Map();

const randomReply = (list) => list[Math.floor(Math.random() * list.length)];
const isOwner = (jid) => {
    const number = String(jid || '').split('@')[0].split(':')[0];
    return OWNER_NUMBER && number === OWNER_NUMBER;
};

function loadAbsenceData() {
    try {
        if (fs.existsSync(ABSENCE_FILE)) {
            const data = JSON.parse(fs.readFileSync(ABSENCE_FILE, 'utf8'));
            absenceMode = Boolean(data.absenceMode);
        }
    } catch (e) {}
}
function saveAbsenceData() {
    try { fs.writeFileSync(ABSENCE_FILE, JSON.stringify({ absenceMode }, null, 2)); } catch (e) {}
}
loadAbsenceData();

// 🌟 أسماء للزواج
const girlNames = ["سارة", "فاطمة", "ليلى", "نورة", "هند", "مريم", "زينب", "خديجة", "أمل", "رنا", "جنى", "لينا", "دانة", "شهد"];
const fatherNames = ["عبدالله", "أحمد", "محمد", "علي", "عمر", "خالد", "سعيد", "يوسف", "إبراهيم", "حسن", "حسين", "عبدالعزيز"];

// 🌟 الألغاز
const riddlesList = [
    { q: "ما هو الشيء الذي كلما زاد نقص؟", a: "العمر" },
    { q: "ما هو الشيء الذي يكتب ولا يقرأ؟", a: "القلم" },
    { q: "ما هو الشيء الذي له أسنان ولا يعض؟", a: "المشط" },
    { q: "ما هو الشيء الذي يسمع بلا أذن ويتكلم بلا لسان؟", a: "الهاتف" },
    { q: "ما هو الشيء الذي يذهب ولا يعود؟", a: "الوقت" },
    { q: "ما هو الشيء الذي يقرصك ولا تراه؟", a: "الجوع" },
    { q: "ما هو الشيء الذي ينام ولا يستيقظ؟", a: "الميت" },
    { q: "ما هو الشيء الذي يطير بلا جناح؟", a: "السحاب" },
    { q: "ما هو الشيء الذي يبكي بلا عيون؟", a: "السحاب" },
    { q: "ما هو الشيء الذي يخترق الزجاج ولا يكسره؟", a: "الضوء" },
    { q: "ما هو الشيء الذي إذا دخل الماء لم يبتل؟", a: "الضوء" },
    { q: "ما هو الشيء الذي كلما أخذت منه كبر؟", a: "الحفرة" },
    { q: "ما هو الشيء الذي يرفع أثقال ولا يقدر يرفع مسمار؟", a: "البحر" },
    { q: "ما هو الشيء الذي له رأس ولا عين له؟", a: "الدبوس" },
    { q: "ما هو الشيء الذي يتكلم جميع اللغات؟", a: "صدى الصوت" },
    { q: "ما هو الشيء الذي يمتلك أوراقاً وليس شجرة؟", a: "الكتاب" },
    { q: "ما هو الشيء الذي يوجد في وسط باريس؟", a: "حرف الراء" },
    { q: "ما هو الشيء الذي يغسل وجهه ولا يمشط شعره؟", a: "القط" },
    { q: "ما هو الشيء الذي يكسو الناس وهو عريان؟", a: "الإبرة" }
];

// 🌟 الردود التلقائية
const botReplies = {
    islamic: ["سبحان الله وبحمده 🤍", "الله أكبر 🌹", "لا إله إلا الله 🤲", "أستغفر الله العظيم 🤍"],
    love: ["يا سلام على الكلام الجميل 🤍", "الله يديم المحبة ❤️", "تدلل يا غالي 🌹", "قلبك بخير 🤍", "عيونك الحلوة يا ذوق 😍"],
    jokes: ["مرة واحد اشترى سرير، نام عليه بالتقسيط 😂", "واحد سأل الكمبيوتر: ليش زعلان؟ قال عندي مشاكل في الذاكرة 🤣", "واحد دخل اختبار ذكاء، خرج يسأل عن النتيجة 😂"],
    thoughts: ["لا تيأس، فبعد العسر يسراً 🌹", "ابتسم، فالحياة أجمل بابتسامتك ✨", "من جد وجد ومن زرع حصد 🤍"],
    friendship: ["الصديق الحقيقي هو من يكون معك في الشدة قبل الفرح 🤍", "الصداقة نعمة، حافظ عليها 🌹"],
    marriage: [
        `تم زواجك بـ ${randomReply(girlNames)} بنت ${randomReply(fatherNames)}! يرجى الحرص عليها، تراها عصبية 😂💍`,
        "خطوبة؟ ألف مبروك! جهزوا الشبكة، والله يتمم على خير 💍🎉", 
        "عقد؟ أي عقد؟ أنا البوت مو محامي 😂📜", 
        "طلاق؟ الله يعينك، راحت عليك! 😂💔"
    ],
    morning: ["صباح الورد والسرور ☀️", "صباحك سكر يا عسل 🍯"],
    evening: ["مساء الورد والهدوء 🌙", "مساءك نور وسرور ✨"],
    howAreYou: ["الحمدلله بخير دامك بخير ❤️", "بخير ما دام الكلام الجميل موجود 😄"],
    tired: ["لا تعبت يا غالي، ارتاح شوي 🤍", "الله يعينك ويقويك 🌹"],
    sad: ["لا تزعل، الدنيا ما تسوى 🤍", "ابتسم، الفرج قريب ✨"],
    happy: ["دوم الفرحة يا رب 🎉", "الحمدلله، الله يديمها عليك ❤️"],
    thanks: ["العفو، يسعدنا خدمتك 🤍", "لا شكر على واجب 🌷"],
    mazen: ["يا هلا ومرحبا بمازن، صاحب البوت الأسطوري! أمرك تدلل 👑"],
    sleep: ["نمت؟ يا بختك! أنا البوت ما أنام، أراقبك 24 ساعة 😂👀", "نوم العوافي يا غالي 💤🌙"],
    whoAreYou: ["أنا LASINDU MINI، البوت الأسطوري الذي صنعه مازن الزبير 👑"],
    whoMadeYou: ["صممني وطورني المبرمج مازن الزبير 👑"],
    hello: ["ألو؟ مين معي؟ 😂", "هلا والله، نورت ✨"],
    whereAreYou: ["موجود، بس كنت أبحث عن نفسي 😂"],
    whoWithMe: ["أنا معك دايماً، بس أنت اللي تغيب 🤍"]
};

// 🌟 الإيموجيات
const emojiReplies = {
    '😀': ['ضحكة حلوة 😀', 'هشاشة وفرحة 😀'], '😂': ['ضحكتك تفتح النفس 😂', 'الله يبعد عنك الحزن 😂'], '🤣': ['دوم هالضحكة 🤣', 'ضحكتك من القلب 😂'], '😊': ['ابتسامتك حلوة 😊', 'نورت المكان بابتسامتك ✨'], '😡': ['غاضب جداً 😡', 'هدي شوي 😡'], '🤬': ['أعوذ بالله 🤬', 'لا تسب 😂'],
    '❤️': ['قلبي معك ❤️', 'الحب كله لك ❤️'], '💖': ['قلوب وردية لك 💖', 'حبك في قلبي 💖'], '💔': ['لا تزعل، القلب يتصلح 💔', 'الله يجبر بخاطرك 🤍'], '💋': ['بوسة على الخد 💋', 'قبلة على الجبين 💋'], '🌹': ['وردة لشخص يستاهل 🌹', 'يا زين الورد 🌹']
};

function findReply(text) {
    const msg = text.toLowerCase().trim();
    
    for (const [emoji, replies] of Object.entries(emojiReplies)) {
        if (text.includes(emoji)) return randomReply(replies);
    }

    if (msg.includes('زواج') || msg.includes('خطوبة') || msg.includes('خطوبه') || msg.includes('طلاق') || msg.includes('عقد')) return randomReply(botReplies.marriage);
    if (msg.includes('نكتة') || msg.includes('نكته')) return randomReply(botReplies.jokes);
    if (msg.includes('لغز')) {
        const riddle = randomReply(riddlesList);
        return `🧠 *لغز:* ${riddle.q}\n\n_أرسل إجابتك الآن._`;
    }
    
    if (msg.includes('خاطرة') || msg.includes('خواطر') || msg.includes('عبارات')) return randomReply(botReplies.thoughts);
    if (msg.includes('إسلامية') || msg.includes('اسلامية') || msg.includes('دين')) return randomReply(botReplies.islamic);
    if (msg.includes('حب') || msg.includes('رومانسية') || msg.includes('رومانسيه')) return randomReply(botReplies.love);
    if (msg.includes('صداقة') || msg.includes('صداقه')) return randomReply(botReplies.friendship);

    if (msg.includes('من انت') || msg.includes('من أنت')) return randomReply(botReplies.whoAreYou);
    if (msg.includes('من صنعك') || msg.includes('من طورك') || msg.includes('من صممك')) return randomReply(botReplies.whoMadeYou);
    if (msg.includes('الو') || msg.includes('ألو')) return randomReply(botReplies.hello);
    if (msg.includes('وينك')) return randomReply(botReplies.whereAreYou);
    if (msg.includes('من معي')) return randomReply(botReplies.whoWithMe);

    if (msg.includes('صباح الخير') || msg.includes('صباحو')) return randomReply(botReplies.morning);
    if (msg.includes('مساء الخير') || msg.includes('مساء النور')) return randomReply(botReplies.evening);
    if (msg.includes('السلام عليكم') || msg.includes('سلام عليكم')) return 'وعليكم السلام ورحمة الله وبركاته 🌹';
    if (msg.includes('هلا') || msg.includes('مرحبا')) return 'أهلاً وسهلاً 🌹';
    
    if (msg.includes('كيفك') || msg.includes('كيف حالك') || msg.includes('اخبارك')) return randomReply(botReplies.howAreYou);
    if (msg.includes('تعبان') || msg.includes('تعبت')) return randomReply(botReplies.tired);
    if (msg.includes('زعلان') || msg.includes('حزين')) return randomReply(botReplies.sad);
    if (msg.includes('فرحان') || msg.includes('مبسوط')) return randomReply(botReplies.happy);
    if (msg.includes('شكرا') || msg.includes('مشكور')) return randomReply(botReplies.thanks);
    if (msg.includes('مازن')) return randomReply(botReplies.mazen);

    if (msg.includes('تصبح على خير') || msg.includes('نمت') || msg.includes('نوم') || msg.includes('باي') || msg.includes('مع السلامة')) {
        return randomReply(botReplies.sleep);
    }
    
    if (msg.includes('أحبك') || msg.includes('حبيبي') || msg.includes('حبيبتي') || msg.includes('حياتي') || msg.includes('يا عمري') || msg.includes('يا روحي') || msg.includes('يا قلبي') || msg.includes('يا عيوني') || msg.includes('أعشقك') || msg.includes('أهواك') || msg.includes('يا عسل') || msg.includes('يا حلو') || msg.includes('يا كبدي') || msg.includes('يانخسب')) {
        return randomReply(botReplies.love);
    }

    return null;
}

// ==========================================
// القائمة الفخمة
// ==========================================
function mainMenu() {
    return `╭─────♡◉◉◉♡─────⌬\n💖 *Hello User...!* 🌸\n🌷 *Welcome to 𝐋𝐀𝐒𝐈𝐍𝐃𝐔 𝐌𝐈𝐍𝐈 Menu* ✨\n╰─────♡◉◉◉♡─────⌬\n\n🔰 *Prefix:* [ . ]\n\n✨ *Reply with a number:* ✨\n① 🛠️ System\n② 🎮 Fun & Games\n③ 🧠 AI Chat\n④ 🛠️ Tools\n⑤ 👥 Group Admin\n⑥ 📥 Downloads\n⑦ 🖼️ Media & Stickers\n⑧ 🌐 Info\n⑨ 💎 Premium\n⑩ 📜 ALL COMMANDS (.allmenu)\n─────────────── 🌸\n🌐 *LASINDU MINI Bot* 💕\n> © المبرمج: مازن الزبير`;
}

// ==========================================
// الذكاء الاصطناعي
// ==========================================
async function askAI(question) {
    if (!OPENROUTER_API_KEY || OPENROUTER_API_KEY === '') return 'ميزة الذكاء الاصطناعي غير مفعلة.';
    try {
        const response = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
            model: 'google/gemini-2.0-flash-001',
            messages: [{ role: 'system', content: 'أنت مساعد عربي مهذب.' }, { role: 'user', content: question }],
        }, { headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' } });
        return response.data.choices[0].message.content;
    } catch (error) { 
        console.log('❌ خطأ AI:', error.response ? error.response.data : error.message);
        return 'تعذر الاتصال بالذكاء الاصطناعي.'; 
    }
}

// ==========================================
// تنفيذ الأوامر
// ==========================================
async function handleCommand(text, jid) {
    const command = text.trim().toLowerCase();

    if (command === '.غياب' || command === '.حضور' || command === 'غياب' || command === 'حضور') {
        if (!isOwner(jid)) return sock.sendMessage(jid, { text: 'هذا الأمر للمالك فقط.' });
        absenceMode = (command.includes('غياب'));
        absenceReplied.clear();
        saveAbsenceData();
        await sock.sendMessage(jid, { text: absenceMode ? '✅ تم تفعيل وضع الغياب.' : '✅ تم إيقاف وضع الغياب.' });
        return true;
    }

    if (command === '.القائمة' || command === '.menu' || command === 'القائمة' || command === 'menu') { await sock.sendMessage(jid, { text: mainMenu() }); return true; }
    
    if (command.startsWith('.ai ') || command.startsWith('.ذكاء ') || command.startsWith('ai ') || command.startsWith('ذكاء ')) {
        const question = text.slice(text.indexOf(' ') + 1).trim();
        if (!question) { await sock.sendMessage(jid, { text: 'اكتب سؤالك.' }); return true; }
        await sock.sendMessage(jid, { text: 'جاري التفكير... 🧠' });
        await sock.sendMessage(jid, { text: await askAI(question) });
        return true;
    }
    return false;
}

// ==========================================
// تشغيل البوت
// ==========================================
async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    sock = makeWASocket({ auth: state, browser: Browsers.ubuntu('Chrome'), printQRInTerminal: false });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async update => {
        const { connection, lastDisconnect } = update;
        
        if (connection === 'connecting' && !state.creds.registered && PHONE_NUMBER) {
            try {
                const code = await sock.requestPairingCode(PHONE_NUMBER);
                console.log(`🔑 رمز الاقتران: ${code}`);
            } catch (error) {}
        }
        
        if (connection === 'open') console.log('✅ تم الاتصال بواتساب بنجاح');
        
        if (connection === 'close') {
            if (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) setTimeout(startBot, 4000);
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
            try {
                if (!msg.message || msg.key.fromMe) continue;
                const jid = msg.key.remoteJid;
                if (!jid || jid === 'status@broadcast' || jid.endsWith('@g.us')) continue; 

                const id = msg.key.id;
                if (!id || processedMessages.has(id)) continue;
                processedMessages.add(id);

                const content = msg.message.conversation || msg.message.extendedMessage?.text || '';
                const text = String(content).trim();
                if (!text) continue;

                if (activeRiddles.has(jid)) {
                    const currentRiddle = activeRiddles.get(jid);
                    if (text.toLowerCase().trim() === currentRiddle.a.toLowerCase()) {
                        activeRiddles.delete(jid); 
                        await sock.sendMessage(jid, { text: `🎉 *أحسنت يا حلوو 🤍✨*` });
                        continue;
                    } else {
                        if (!text.startsWith('.') && !text.includes('لغز')) {
                            activeRiddles.delete(jid);
                            await sock.sendMessage(jid, { text: `❌ *الاجابة غلط يا غبي🐒👌🏻*\nالإجابة الصحيحة هي: *${currentRiddle.a}*` });
                            continue;
                        }
                    }
                }

                if (await handleCommand(text, jid)) continue;

                if (absenceMode && !isOwner(jid)) {
                    if (!absenceReplied.has(jid)) {
                        absenceReplied.add(jid);
                        await sock.sendMessage(jid, { 
                            text: `╭━━〔 🌹 〕━━╮\nأهلاً بك،\nمازن مشغول حالياً أو غير متصل 📴\nلكن رسالتك وصلت وسيراها فور عودته.\nنشكر لك تواصلك وتفهمك 🤍\n╰━━〔 👑 〕━━╯` 
                        });
                    }
                    continue;
                }

                const autoReply = findReply(text);
                if (autoReply) await sock.sendMessage(jid, { text: autoReply });

            } catch (error) {}
        }
    });
}

http.createServer((req, res) => { res.end('ALIVE'); }).listen(PORT);
startBot();
