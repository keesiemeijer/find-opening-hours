const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "find-opening-hours.user.js"), "utf8");
const instrumented = source.replace(
    'window.addEventListener("find-opening-hours-bookmarklet:run", () => {\n        bookmarkletTriggered = true;\n        return run();\n    });',
    'globalThis.parser = { TIME_RANGE_RE, PHRASE_RE, LINK_RE, AROUND_CLOCK_RE, YEAR_ROUND_RE, looksLikeHours, findHours, LANGUAGES, STRINGS, getLanguage, saveLanguage, showPanel }; window.addEventListener("find-opening-hours-bookmarklet:run", () => {\n        bookmarkletTriggered = true;\n        return run();\n    });',
);
assert.notEqual(source, instrumented);

const localStorage = {
    values: new Map(),
    getItem(key) { return this.values.get(key) || null; },
    setItem(key, value) { this.values.set(key, String(value)); },
    removeItem(key) { this.values.delete(key); },
};
const window = {
    localStorage,
    listeners: {},
    addEventListener(type, callback) {
        this.listeners[type] = callback;
    },
};
window.top = window.self = window;
const context = {
    window,
    console,
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    document: {
        createElement: () => ({}),
        documentElement: { appendChild() {} },
    },
};
vm.runInNewContext(instrumented, context);
const { TIME_RANGE_RE, PHRASE_RE, LINK_RE, AROUND_CLOCK_RE, YEAR_ROUND_RE, looksLikeHours, findHours, LANGUAGES, STRINGS, getLanguage, saveLanguage, showPanel } = context.parser;

test("waits for the bookmarklet event before showing the panel", async () => {
    context.document.createElement = panelElement;
    context.document.body = panelElement("body");
    context.document.createTreeWalker = () => ({ nextNode: () => null });
    context.document.querySelectorAll = () => [];
    context.document.getElementById = (id) => context.document.body.children.find((element) => element.id === id);
    assert.equal(context.document.body.children.length, 0);

    await window.listeners["find-opening-hours-bookmarklet:run"]();

    assert.equal(context.document.body.children.length, 1);
    assert.equal(context.document.body.children[0].id, "foh-panel");
    assert.equal(localStorage.getItem("foh-panel-visible"), "true");

    await window.listeners["find-opening-hours-bookmarklet:run"]();

    assert.equal(context.document.body.children.length, 1);
    assert.equal(context.document.body.children[0].id, "foh-panel");

    const panel = context.document.body.children[0];
    panel.children.find((element) => element.id === "foh-panel-content").children[0].listeners.click();
    assert.equal(localStorage.getItem("foh-panel-visible"), null);
    assert.equal(context.document.body.children.length, 0);
});

test("automatically shows the panel when the origin preference is enabled", async () => {
    const storedValues = new Map([["foh-panel-visible", "true"]]);
    const autoWindow = {
        localStorage: {
            getItem(key) { return storedValues.get(key) || null; },
            setItem(key, value) { storedValues.set(key, String(value)); },
            removeItem(key) { storedValues.delete(key); },
        },
        addEventListener() {},
    };
    autoWindow.top = autoWindow.self = autoWindow;
    const body = panelElement("body");
    const scheduled = [];
    const autoContext = {
        window: autoWindow,
        console,
        NodeFilter: context.NodeFilter,
        setTimeout(callback) { scheduled.push(callback); },
        document: {
            createElement: panelElement,
            documentElement: { appendChild() {} },
            body,
            createTreeWalker: () => ({ nextNode: () => null }),
            querySelectorAll: () => [],
            getElementById: (id) => body.children.find((element) => element.id === id),
        },
    };
    vm.runInNewContext(instrumented, autoContext);

    assert.equal(body.children.length, 0);
    assert.equal(scheduled.length, 1);
    scheduled[0]();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(body.children.length, 1);
    assert.equal(body.children[0].id, "foh-panel");
});

test("recognises Arabic hours with the hour word after a separator", () => {
    for (const text of [
        "من السبت إلى الخميس: من الساعة 7 صباحًا حتى الساعة 1 صباحاً",
        "الجمعة: من الساعة 7 صباحاً حتى الساعة 11 ظهراً",
        "الجمعة: ومن الساعة 12:30 ظهراً حتى الساعة 1 صباحاً",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
});

test("consumes afternoon suffixes and rejects a missing end time", () => {
    for (const suffix of ["ظهر", "ظهرا", "ظهرًا", "ظهراً"]) {
        const range = `7 صباحاً حتى الساعة 11 ${suffix}`;
        assert.equal(range.match(TIME_RANGE_RE)?.[0], range);
    }
    assert.equal(looksLikeHours("الجمعة: 7 صباحاً حتى الساعة غداً"), false);
});

test("preserves existing Arabic and English time ranges", () => {
    assert.ok(looksLikeHours("من يوم السبت الى الأربعاء: 11 صباحاً حتى 12 ص"));
    assert.ok(looksLikeHours("السبتِ 9:00-17:00"));
    assert.ok(looksLikeHours("Monday 9am - 5pm"));
});

test("recognises Hindi opening hours, days and Devanagari digits", () => {
    for (const text of [
        "सोमवार से शुक्रवार: सुबह ९:०० बजे से शाम ५:३० बजे तक",
        "शनिवार: 10 बजे सुबह से 6 बजे शाम",
        "सोमवार: प्रातः १० बजे से सायं ५ बजे तक",
        "सोमवार: 10 बजे प्रातः से 5 बजे सायं",
        "सोमवार: सायं 4:30 से रात्रि 8:30 बजे तक",
        "सोमवार: 6 बजे शाम से 10 बजे रात्रि",
        "रविवार 10:00 - आधी रात",
        "कार्यदिवस 9:00 से 17:00",
        "प्रतिदिन ९ से ५",
        "रोज़ाना 10:00 से 17:00",
        "रोजाना 10:00 से 17:00",
        "खुलने का समय: सुबह 10 बजे से रात 8 बजे तक",
        "दर्शन का समय: सुबह 10 बजे से शाम 5 बजे तक",
        "रविवार को बंद",
        "रविवार: अवकाश",
        "रविवार: साप्ताहिक अवकाश",
        "साप्ताहिक अवकाश: सोमवार",
        "रविवार को अवकाश",
        "अवकाश रविवार",
        "शनिवार की छुट्टी",
        "बंद सोमवार",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
    const range = "सुबह ९:०० बजे से शाम ५:३० बजे";
    assert.equal(range.match(TIME_RANGE_RE)?.[0], range);
    const formalRange = "प्रातः १० बजे से सायं ५ बजे";
    assert.equal(formalRange.match(TIME_RANGE_RE)?.[0], formalRange);
    const eveningRange = "सायं 4:30 से रात्रि 8:30 बजे";
    assert.equal(eveningRange.match(TIME_RANGE_RE)?.[0], eveningRange);
    assert.equal(looksLikeHours("सोमवारों 9:00-17:00"), false);
    assert.equal(looksLikeHours("रविवार का बंद दरवाजा"), false);
    assert.equal(looksLikeHours("अवकाश"), false);
    assert.equal(looksLikeHours("साप्ताहिक अवकाश"), false);
    assert.equal(looksLikeHours("10:00 से 17:00"), false);
});

test("recognises Hindi mentions, links and all-day opening", () => {
    for (const text of ["खुलने का समय", "खुलने और बंद होने का समय", "कार्यालय के समय", "दर्शन का समय"]) {
        assert.ok(PHRASE_RE.test(text), text);
    }
    for (const text of ["हमसे संपर्क करें", "हमारे बारे में", "कैसे पहुँचें", "दर्शन का समय"]) {
        assert.ok(LINK_RE.test(text), text);
    }
    for (const text of ["२४ घंटे खुला", "खुला 24 घंटे", "खुलने का समय: २४ घंटे", "२४/७"]) {
        assert.ok(looksLikeHours(text), text);
    }
    assert.ok(looksLikeHours("साल भर खुला"));
    assert.equal(looksLikeHours("२४ घंटे ग्राहक सहायता"), false);
});

test("finds Hindi opening hours and a separate mention on a page", () => {
    const body = {};
    function block(text) {
        const el = {
            tagName: "P",
            parentElement: body,
            innerText: text,
            closest: (selector) => selector === "a" ? null : el,
            contains: (element) => element === el,
        };
        return el;
    }
    const hours = block("सोमवार: सुबह ९ बजे से शाम ५ बजे तक");
    const closed = block("रविवार: साप्ताहिक अवकाश");
    const mention = block("कार्यालय समय");
    const nodes = [hours, closed, mention].map((el) => ({ nodeValue: el.innerText, parentElement: el }));
    context.document.body = body;
    context.document.createTreeWalker = () => ({ nextNode: () => nodes.shift() || null });

    const result = findHours();
    assert.equal(result.hits.length, 2);
    assert.equal(result.hits[0], hours);
    assert.equal(result.hits[1], closed);
    assert.equal(result.mentions.length, 1);
    assert.equal(result.mentions[0], mention);
});

test("recognises midnight endpoints in all supported languages", () => {
    for (const text of [
        "Monday 9 - midnight",
        "maandag 9 - middernacht",
        "Montag 9 bis Mitternacht",
        "lundi 9 à minuit",
        "lunes 9 hasta medianoche",
        "lunedì 9 fino a mezzanotte",
        "segunda 9 até meia-noite",
        "السبت 9 حتى منتصف الليل",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
});

test("recognises days marked closed in all supported languages", () => {
    for (const text of [
        "Monday: closed",
        "dinsdag gesloten",
        "Montag geschlossen",
        "lundi fermé",
        "lunes cerrado",
        "lunedì chiuso",
        "segunda-feira fechada",
        "الجمعة مغلق",
        "الجمعة إجازة",
        "Closed on Monday",
        "gesloten op dinsdag",
        "مغلق يوم الجمعة",
        "Mon.\tclosed",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
});

test("finds a closed day split across table cells", () => {
    const body = {};
    const row = {
        parentElement: body,
        innerText: "Monday\tclosed",
        contains: (element) => element === row,
    };
    const day = {
        tagName: "TD",
        parentElement: row,
        innerText: "Monday",
        closest: () => day,
    };
    const status = {
        tagName: "TD",
        parentElement: row,
        innerText: "closed",
        closest: () => status,
    };
    const nodes = [
        { nodeValue: "Monday", parentElement: day },
        { nodeValue: "closed", parentElement: status },
    ];
    context.document.body = body;
    context.document.createTreeWalker = () => ({
        nextNode: () => nodes.shift() || null,
    });

    const result = findHours();
    assert.equal(result.hits.length, 1);
    assert.equal(result.hits[0], row);
});

test("does not report an unrelated day or closed status as hours", () => {
    for (const text of [
        "closed",
        "Monday",
        "Monday open",
        "Monday has a closed door",
        "The store is closed for renovations on Monday",
    ]) {
        assert.equal(looksLikeHours(text), false, text);
    }
});

test("consumes all forms of the Arabic morning marker", () => {
    for (const suffix of ["صباح", "صباحا", "صباحًا", "صباحاً"]) {
        const range = `9 - 11 ${suffix}`;
        assert.equal(range.match(TIME_RANGE_RE)?.[0], range);
    }
});

test("recognises simplified and traditional Chinese opening hours", () => {
    for (const text of [
        "从周六到周三：上午11:00 至 午夜12:00",
        "周四：上午11:00 至 凌晨1:30",
        "週一至週五：上午９：３０～晚上１０：３０",
        "每天上午九点半至晚上十点",
        "星期一至星期五：9點30分到18點",
        "本店每日：９：００～２２：００",
        "周一上午9点至午夜",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
    const range = "上午九点半至晚上十点";
    assert.equal(range.match(TIME_RANGE_RE)?.[0], range);
});

test("recognises full-width dashes between times", () => {
    for (const range of ["11:00－14:00", "17:00－21:00", "０９：３０－１７：３０"]) {
        assert.equal(range.match(TIME_RANGE_RE)?.[0], range);
    }
    assert.ok(looksLikeHours("營業時間：11:00－14:00｜17:00－21:00"));
});

test("recognises parenthesised Chinese days with hours or a closed status", () => {
    for (const day of "一二三四五六日天") {
        assert.ok(looksLikeHours(`(${day}) 10:00-18:00`), day);
        assert.ok(looksLikeHours(`（${day}） 10:00-18:00`), day);
    }
    assert.ok(looksLikeHours("(二)~(五) 12:00-20:00 / (六)(日) 11:00-21:00"));
    assert.ok(looksLikeHours("（二）休館"));
    for (const text of ["二 10:00-18:00", "(二)", "(二） 10:00-18:00", "（二) 10:00-18:00"]) {
        assert.equal(looksLikeHours(text), false, text);
    }
});

test("recognises Chinese mentions, links and closed days without spaces", () => {
    for (const text of ["本店营业时间", "餐廳營業時間", "营业时段", "營業時段", "开放时间", "開放時間", "参观时间", "參觀時間", "服务时间", "服務時間"]) {
        assert.ok(PHRASE_RE.test(text), text);
    }
    for (const text of ["联系我们", "聯絡我們", "关于我们", "關於我們", "营业时段", "營業時段", "参观时间", "參觀時間", "服务时间", "服務時間"]) {
        assert.ok(LINK_RE.test(text), text);
    }
    assert.ok(looksLikeHours("營業時段 10:00-19:00"));
    assert.ok(looksLikeHours("营业时段 10:00-19:00"));
    assert.ok(looksLikeHours("服務時間 早上 11:00 至 晚上 09:00"));
    assert.ok(looksLikeHours("服务时间 早上 11:00 至 晚上 09:00"));
    for (const text of ["本店周一休息", "本店週日公休", "星期二：休業", "休息周一", "周一休馆", "週一休館"]) {
        assert.ok(looksLikeHours(text), text);
    }
    for (const text of ["本店休息", "周一开放", "周一的故事休息", "假日：早上 10:30 至 晚上 09:30"]) {
        assert.equal(looksLikeHours(text), false, text);
    }
});

test("recognises weekday and weekend time ranges across languages", () => {
    for (const text of [
        "Weekdays 9:00-17:00",
        "Weekends 10:00-18:00",
        "Werkdagen 9:00-17:00",
        "Wochenende 10:00-18:00",
        "Fins de semaine 10:00-18:00",
        "Fines de semana 10:00-18:00",
        "Fine settimana 10:00-18:00",
        "Fim de semana 10:00-18:00",
        "أيام الأسبوع 9:00-17:00",
        "平日 9:00-17:00",
        "周末 9:00-18:00",
        "週末 9:00-18:00",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
    assert.ok(looksLikeHours("Weekends closed"));
    assert.ok(looksLikeHours("週末休館"));
});

test("recognises around-the-clock opening without confusing it with year-round opening", () => {
    for (const text of [
        "Open 24/7",
        "Opening hours: 24/7",
        "Open 24 hours",
        "Dag en nacht geopend",
        "24 Stunden geöffnet",
        "Ouvert 24h/24",
        "Abierto 24 horas",
        "Aperto 24 ore su 24",
        "Aberto 24 horas",
        "مفتوح على مدار الساعة",
        "24小时营业",
        "24小時營業",
        "２４小時營業",
        "营业时间：24小时",
        "營業時間：24小時",
        "營業時間：２４小時",
        "24小时",
    ]) {
        assert.ok(looksLikeHours(text), text);
    }
    for (const text of ["全年无休", "全年無休", "Open year-round", "ouvert toute l’année"]) {
        assert.ok(YEAR_ROUND_RE.test(text), text);
        assert.equal(AROUND_CLOCK_RE.test(text), false, text);
        assert.ok(looksLikeHours(text), text);
    }
    assert.equal(looksLikeHours("24 hours of customer support"), false);
    assert.equal(looksLikeHours("售后服务24小时"), false);
});

test("finds a standalone Chinese year-round statement on the page", () => {
    const body = {};
    const block = {
        tagName: "P",
        parentElement: body,
        innerText: "全年无休",
        closest: () => block,
        contains: (element) => element === block,
    };
    const nodes = [{ nodeValue: "全年无休", parentElement: block }];
    context.document.body = body;
    context.document.createTreeWalker = () => ({ nextNode: () => nodes.shift() || null });
    const result = findHours();
    assert.equal(result.hits.length, 1);
    assert.equal(result.hits[0], block);
});

test("remembers Hindi and either Chinese panel language", async () => {
    let stored;
    context.GM = {
        getValue: async () => stored,
        setValue: async (key, value) => { stored = value; },
    };
    for (const language of ["hi", "zh-Hans", "zh-Hant"]) {
        assert.ok(LANGUAGES[language]);
        assert.ok(STRINGS[language].hits);
        await saveLanguage(language);
        assert.equal(await getLanguage(), language);
    }
});

function panelElement(tagName) {
    return {
        tagName,
        children: [],
        style: {},
        listeners: {},
        attributes: {},
        set textContent(value) { this.text = value; this.children = []; },
        appendChild(child) { this.children.push(child); child.parentElement = this; },
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(name, callback) { this.listeners[name] = callback; },
        remove() {
            this.removed = true;
            if (this.parentElement) this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
        },
    };
}

test("switches the panel to Hindi and both Chinese translations", async () => {
    let stored;
    context.GM = {
        getValue: async () => stored,
        setValue: async (key, value) => { stored = value; },
    };
    context.document.createElement = panelElement;
    context.document.body = panelElement("body");
    showPanel([], [], [], "en");
    const panel = context.document.body.children[0];
    assert.equal(panel.className, "notranslate");
    assert.equal(panel.attributes.translate, "no");
    const initialSelect = panel.children.find((child) => child.id === "foh-panel-content").children.find((child) => child.tagName === "select");
    assert.equal(initialSelect.children[0].value, "en");
    assert.equal(initialSelect.children.find((option) => option.value === "en").selected, true);

    for (const language of ["hi", "en", "zh-Hans", "zh-Hant"]) {
        const content = panel.children.find((child) => child.id === "foh-panel-content");
        const select = content.children.find((child) => child.tagName === "select");
        select.value = language;
        select.listeners.change();
        assert.equal(panel.lang, language);
        assert.equal(panel.dir, "ltr");
        const updatedContent = panel.children.find((child) => child.id === "foh-panel-content");
        assert.equal(updatedContent.children.find((child) => child.tagName === "select").attributes["aria-label"], STRINGS[language].language);
        assert.equal(updatedContent.children.find((child) => child.tagName === "div").text, STRINGS[language].none);
        const toggle = panel.children.find((child) => child.tagName === "button");
        assert.equal(toggle.attributes["aria-label"], STRINGS[language].minimize);
        toggle.listeners.click();
        assert.equal(toggle.text, STRINGS[language].restore);
        assert.equal(await getLanguage(), language);
    }
});

test("minimizes and restores the panel without losing results or scroll position", () => {
    context.document.createElement = panelElement;
    context.document.body = panelElement("body");
    showPanel([], [], [{ el: { href: "https://example.com/hours" }, label: "Hours" }], "ar");
    const panel = context.document.body.children[0];
    const toggle = panel.children.find((child) => child.tagName === "button");
    const content = panel.children.find((child) => child.id === "foh-panel-content");
    const results = content.children.find((child) => child.tagName === "ul");
    panel.scrollTop = 42;

    toggle.listeners.click();
    assert.equal(content.style.display, "none");
    assert.equal(toggle.attributes["aria-expanded"], "false");
    assert.equal(toggle.text, STRINGS.ar.restore);

    panel.scrollTop = 0;
    toggle.listeners.click();
    assert.equal(content.style.display, "");
    assert.equal(toggle.attributes["aria-expanded"], "true");
    assert.equal(toggle.attributes["aria-label"], STRINGS.ar.minimize);
    assert.equal(panel.scrollTop, 42);
    assert.equal(content.children.find((child) => child.tagName === "ul"), results);
    assert.equal(results.children[0].children[0].href, "https://example.com/hours");
    content.children.find((child) => child.tagName === "span").listeners.click();
    assert.equal(panel.removed, true);
});
