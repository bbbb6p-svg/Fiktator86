// الجزء الخاص بمعالجة الأرقام
export function extractSpecialNumbers(text: string): string[] {
    const allNumbers = text.match(/\d{4,}/g) || [];
    return [...new Set(allNumbers.filter(num => /(\d)\1{3,}/.test(num) || /(\d{3})(\1)/.test(num)))]
        .sort((a, b) => b.length - a.length || b.localeCompare(a));
}

// الجزء الخاص بفك الملفات
export function formatFileContent(text: string): string {
    return text.split('\n').map(line => line.trim()).filter(line => line.length > 0)
        .map(line => line.startsWith('+') ? line : `+${line}`).join('\n');
}

// ذاكرة مؤقتة للأرقام
let numberStorage: string[] = [];

export function storeNumbers(text: string) {
    const matches = text.match(/\d{4,}/g) || [];
    numberStorage = [...new Set([...numberStorage, ...matches])];
    return matches.length;
}

export function getStoredNumbers(): string[] {
    return numberStorage;
}

export function clearStorage() {
    numberStorage = [];
}

export async function checkNumbersStatus(client: any, numbers: string[]) {
    const notExist: string[] = [];
    for (const num of numbers) {
        await new Promise(res => setTimeout(res, 1500)); // فاصل زمني 1.5 ثانية
        const cleanNum = num.replace(/[^0-9]/g, '');
        const [result] = await client.onWhatsApp(cleanNum);
        if (!result || !result.exists) {
            notExist.push(num);
        }
    }
    return notExist;
}
export async function handleNumberCommands(command: string, m: any, client: any) {
    const text = m.quoted ? (m.quoted.text || m.quoted.caption) : m.text;

    if (command === '.مميز') {
        const special = extractSpecialNumbers(text);
        return special.length > 0 ? `᚛أفضل الارقام المميزة᚜\n\n${special.join('\n')}` : "لا توجد أرقام مميزة.";
    }

    if (command === '.فك') {
        return `᚛محتوى الملف المفكوك᚜\n\n${formatFileContent(text)}`;
    }

    if (command === '.إضافة') {
        const count = storeNumbers(text);
        return `✅ تم إضافة ${count} رقم. الإجمالي: ${getStoredNumbers().length}`;
    }

    if (command === '.تحقق') {
        const all = getStoredNumbers();
        const special = all.filter(num => /(\d)\1{3,}/.test(num) || /(\d{3})(\1)/.test(num));
        return `᚛أفضل الارقام المميزة المكتشفة᚜\n\n${special.sort((a, b) => b.length - a.length).join('\n')}`;
    }

    if (command === '.فححص') { // الأمر الذي طلبته
        const allNumbers = text.match(/\d{9,15}/g) || [];
        const boker = await checkNumbersStatus(client, allNumbers);
        if (boker.length === 0) return "جميع الأرقام مرتبطة بحسابات.";
        
        storeNumbers(boker.join('\n')); // إضافة البكر للذاكرة
        return { 
            text: `✅ تم اكتشاف ${boker.length} رقم بكر.`,
            file: Buffer.from(boker.join('\n')),
            fileName: "ارقام_بكر_᚛𝕱ɪ𝖐ᴛᴀ𝖙ᴜʀ⁸⁶᚜.txt"
        };
    }

    if (command === '.تفريغ') {
        clearStorage();
        return "🗑 تم تفريغ الذاكرة.";
    }

    return null;
}
