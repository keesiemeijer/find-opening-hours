// ==UserScript==
// @name         Find Opening Hours
// @namespace    https://github.com/keesiemeijer
// @version      1.0.0
// @description  Finds opening hours and related links when enabled on a site.
// @license      MIT
// @match        *://*/*
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

/*
 * What the script looks for (runs when enabled by bookmarklet or site preference, top window only):
 * 1. Opening hours in the page text: a block that contains a time range and a
 *    day name, day group or hours word; a day with a closed status; or an
 *    around-the-clock or year-round opening statement. Hidden blocks are listed too.
 * 2. Links that may lead to opening hours: link text, title, aria-label or URL
 *    words like "opening hours", "contact", "about", "location", "visit".
 *    Links about hours specifically are listed first.
 * 3. Mentions: hours words (e.g. "Horário") without a recognised time range,
 *    shown separately because the hours may be in another format.
 * Results are shown in a minimizable panel at the top right. The page is only changed
 * (outline + scroll) when you click a found opening hours entry in the panel.
 */

(function () {
    "use strict";

    if (window.top !== window.self) return;

    // Words per language. All languages are combined into the shared lists below,
    // so a language can be added or edited in one place.
    // Every entry is a regular expression source string.
    // "boundaries: false" is for languages without spaces between words (e.g. Chinese)
    const LANG_CONFIG = {
        en: {
            boundaries: true,
            // Hours words: "Opening hours"
            phrases: [
                "opening hours",
                "opening times",
                "business hours",
                "hours of operation",
                "open hours",
                "visiting hours",
                "store hours",
                "shop hours",
                "office hours",
                "operating hours",
                "working hours",
                "trading hours",
                "hours & location",
                "location & hours",
                "open daily",
                "open now",
                "when we['’]re open",
            ],
            // Link text and URL words that may lead to opening hours
            pageParts: [
                // Contact ("contact" is also French/Spanish)
                "contact(?:o|ez)?",
                "(?:customer|klanten|kunden) service",
                // About
                "about",
                // Locations
                "locations?",
                "branch(?:es)?",
                // Directions
                "find us",
                "where to find us",
                "directions?",
                "getting here",
                // Visit & practical info
                "(?:plan your )?visit(?:ors?)?",
                "info",
            ],
            days: [
                "mo(?:n(?:day)?)?",
                "tu(?:e(?:s|sday)?)?",
                "we(?:d(?:nesday)?)?",
                "th(?:u(?:r|rs|rsday)?)?",
                "fr(?:i(?:day)?)?",
                "sa(?:t(?:urday)?)?",
                "su(?:n(?:day)?)?",
            ],
            dayGroups: ["weekdays?", "weekends?"],
            // Phrases meaning "every day", used instead of a day name
            everyDay: ["daily", "every ?day", "seven days(?: a week)?", "7 days(?: a week)?"],
            // Words between the start and end time of a range
            separators: ["to", "through", "thru", "until", "till"],
            // The end of a range can be open: "5pm - late"
            openEnd: ["late", "close", "closing", "midnight"],
            aroundClock: ["open 24\\s*hours?(?: a day)?", "open 24\\s*\\/\\s*7"],
            yearRound: ["open (?:all year(?: round)?|year[- ]round)"],
            closed: ["closed"],
            closedJoiners: ["on", "is"],
            // Suffixes after a time: "5pm"
            timeSuffixes: ["am", "pm"],
        },
        nl: {
            boundaries: true,
            phrases: ["openingstijden", "openingsuren", "bezoekuren", "geopend", "winkeltijden", "spreekuren", "kantoortijden", "werktijden", "bereikbaarheid"],
            pageParts: [
                // About
                "over ons",
                // Locations
                "locaties?",
                "vestigingen",
                // Directions
                "vind ons",
                "route(?:beschrijving)?",
                "bereikbaarheid",
                // Visit & practical info
                "(?:plan je )?bezoek(?:ers)?",
                "praktisch(?:e info)?",
            ],
            days: ["ma(?:andag)?", "di(?:nsdag)?", "wo(?:e(?:nsdag)?)?", "do(?:n(?:derdag)?)?", "vr(?:ij(?:dag)?)?", "za(?:t(?:erdag)?)?", "zo(?:n(?:dag)?)?"],
            dayGroups: ["werkdagen", "weekdagen", "weekends?"],
            everyDay: ["dagelijks", "elke dag", "alle dagen"],
            separators: ["tot en met", "tot", "t\\/m", "t\\.e\\.m"],
            openEnd: ["sluiting", "open end", "middernacht"],
            aroundClock: ["24\\s*uur (?:per dag )?(?:open|geopend)", "(?:open|geopend) 24\\s*uur(?: per dag)?", "dag en nacht geopend"],
            yearRound: ["(?:het )?hele jaar(?: door)? (?:open|geopend)"],
            closed: ["gesloten"],
            closedJoiners: ["op", "is"],
            timeSuffixes: ["uur"],
        },
        de: {
            boundaries: true,
            phrases: [
                "(?:laden)?[oö]ffnungszeiten",
                "geschäftszeiten",
                "besuchszeiten",
                "geöffnet",
                "sprechzeiten",
                "betriebszeiten",
                "servicezeiten",
                "bürozeiten",
                "küchenzeiten",
            ],
            pageParts: [
                // Contact
                "kontakt",
                // About
                "(?:[uü]|ue)ber uns",
                // Locations ("adressen" is also Dutch)
                "adress?en?",
                "standorte?",
                "filialen",
                // Directions
                "anfahrt",
                "wegbeschreibung",
                "so finden sie uns",
                // Visit & practical info
                "(?:ihr )?besuch(?:erinfo)?",
            ],
            days: ["mo(?:ntag)?", "mi(?:ttwoch)?", "do(?:nnerstag)?", "fr(?:eitag)?", "sa(?:mstag)?", "so(?:nntag)?"],
            dayGroups: ["werktags", "wochentags", "wochenenden?"],
            everyDay: ["t[äa]glich", "jeden tag"],
            separators: ["bis"],
            openEnd: ["ende", "mitternacht"],
            aroundClock: ["24\\s*stunden ge[öo]ffnet", "rund um die uhr ge[öo]ffnet"],
            yearRound: ["ganzj[äa]hrig ge[öo]ffnet", "das ganze jahr ge[öo]ffnet"],
            closed: ["geschlossen"],
            closedJoiners: ["am", "ist"],
            timeSuffixes: ["Uhr"],
        },
        fr: {
            boundaries: true,
            phrases: [
                "horaires?(?: d['’]ouverture| du magasin)?",
                "heures d['’](?:ouverture|affaires)",
                "heures? de (?:bureau|service)",
                "jours et heures",
                "ouvert(?:ure)?",
            ],
            pageParts: [
                // Contact
                "service client",
                // About
                "[aà] propos",
                // Locations
                "agences?",
                "nos adresses",
                // Directions
                "nous trouver",
                "acc[eè]s",
                "plan d['’ ]?acc[eè]s",
                "itin[eé]raire",
                // Visit & practical info
                "visite",
                "infos?(?: pratiques)?",
                "informations?(?: pratiques)?",
            ],
            days: [
                "lu(?:n(?:di)?)?",
                "ma(?:r(?:di)?)?",
                "me(?:r(?:c(?:redi)?)?)?",
                "je(?:u(?:di)?)?",
                "ve(?:n(?:d(?:redi)?)?)?",
                "sa(?:m(?:edi)?)?",
                "di(?:m(?:anche)?)?",
            ],
            dayGroups: ["jours? de semaine", "en semaine", "fins? de semaine", "week[- ]?ends?"],
            everyDay: ["tous les jours", "quotidien(?:nement)?", "7j ?\\/ ?7"],
            separators: ["à", "au", "jusqu['’](?:à|au)"],
            openEnd: ["fermeture", "minuit"],
            aroundClock: ["ouvert(?:e)? 24\\s*(?:h|heures?)\\s*(?:\\/|sur)\\s*24"],
            yearRound: ["ouvert(?:e)? toute l['’]ann[ée]e"],
            closed: ["ferm[ée]e?"],
            closedJoiners: ["le", "est"],
            timeSuffixes: [],
        },
        es: {
            boundaries: true,
            phrases: [
                "horarios?(?: de (?:apertura|atenci[oó]n|oficina|tienda|servicio))?",
                "horario comercial",
                "horas de apertura",
                "atenci[oó]n al p[uú]blico",
                "abierto",
            ],
            pageParts: [
                // Contact
                "atenci[oó]n al cliente",
                // About
                "sobre nosotros",
                // Locations
                "ubicaci[oó]n(?:es)?",
                "sucursales",
                // Directions
                "c[oó]mo llegar",
                "d[oó]nde estamos",
                "encu[eé]ntranos",
                // Visit & practical info
                "(?:planifica tu )?visita",
                "informaci[oó]n(?: pr[aá]ctica)?",
            ],
            days: [
                "lu(?:n(?:es)?)?",
                "ma(?:r(?:tes)?)?",
                "mi(?:[eé](?:rcoles)?)?",
                "ju(?:e(?:ves)?)?",
                "vi(?:e(?:rnes)?)?",
                "s[aá]b(?:ados?)?",
                "dom(?:ingos?)?", // also Portuguese
            ],
            dayGroups: ["d[ií]as? laborables?", "fines? de semana", "entre semana"],
            everyDay: ["todos los d[ií]as", "diariamente"],
            separators: ["a", "al", "hasta"],
            openEnd: ["cierre", "tarde", "medianoche"],
            aroundClock: ["abiert[oa] 24\\s*horas(?: al d[ií]a)?"],
            yearRound: ["abiert[oa] todo el a[ñn]o"],
            closed: ["cerrad[oa]s?"],
            closedJoiners: ["el", "est[áa]"],
            timeSuffixes: [],
        },
        it: {
            boundaries: true,
            phrases: ["orari(?:o)?(?: di (?:apertura|lavoro)| d['’]ufficio| al pubblico| del negozio)?", "ore di apertura", "apertura", "aperto"],
            pageParts: [
                // Contact
                "contatt(?:aci|i)",
                // About
                "chi siamo",
                "su di noi",
                // Locations
                "sedi",
                "filiali",
                "indirizz[oi]",
                // Directions
                "dove siamo",
                "come arrivarci",
                "come raggiungerci",
                "indicazioni",
                // Visit & practical info
                "pianifica la visita",
                "info utili",
                "informazioni (?:pratiche|utili)",
            ],
            days: [
                "lu(?:n(?:ed[iì])?)?",
                "mar(?:ted[iì])?",
                "mer(?:coled[iì])?",
                "gi(?:o(?:ved[iì])?)?",
                "ve(?:n(?:erd[iì])?)?",
                "sa(?:b(?:ato|ati)?)?",
                "dom(?:enica|eniche)?",
            ],
            dayGroups: ["giorni feriali", "feriali", "fine settimana"],
            everyDay: ["tutti i giorni", "ogni giorno", "giornalmente"],
            separators: ["alle", "fino alle", "fino a"],
            openEnd: ["chiusura", "tardi", "mezzanotte"],
            aroundClock: ["aperto 24\\s*ore(?: su 24)?"],
            yearRound: ["aperto tutto l['’]anno"],
            closed: ["chius[oi]"],
            closedJoiners: ["il", "[èe]"],
            timeSuffixes: [],
        },
        pt: {
            boundaries: true,
            phrases: [
                "hor[aá]rios?(?: de (?:funcionamento|abertura|atendimento|expediente|loja|escrit[oó]rio))?",
                "horas de abertura",
                "atendimento ao p[uú]blico",
                "aberto",
            ],
            pageParts: [
                // Contact
                "contato",
                "contacte[- ]nos",
                "contate[- ]nos",
                "fale conosco",
                // About
                "sobre n[oó]s",
                "quem somos",
                // Locations
                "unidades",
                "filiais",
                "endere[cç]os?",
                "moradas?",
                // Directions
                "onde estamos",
                "localiza[cç][aã]o",
                "como chegar",
                "dire[cç][oõ]es",
                "encontre[- ]nos",
                // Visit & practical info
                "planeje sua visita",
                "planeie a sua visita",
                "informa[cç][oõ]es (?:[uú]teis|pr[aá]ticas)",
            ],
            days: [
                "seg(?:unda)?(?:[- ]feira)?",
                "ter(?:[cç]a)?(?:[- ]feira)?",
                "qua(?:rta)?(?:[- ]feira)?",
                "qui(?:nta)?(?:[- ]feira)?",
                "sex(?:ta)?(?:[- ]feira)?",
            ],
            dayGroups: ["dias? [úu]teis", "(?:fim|fins) de semana"],
            everyDay: ["todos os dias", "diariamente"],
            separators: ["às", "até"],
            openEnd: ["fecho", "fechamento", "meia[- ]noite"],
            aroundClock: ["aberto 24\\s*horas(?: por dia)?"],
            yearRound: ["aberto todo o ano"],
            closed: ["fechad[oa]s?"],
            closedJoiners: ["aos?", "[àa]s", "est[áa]"],
            timeSuffixes: [],
        },
        ar: {
            boundaries: true,
            // The optional first letter is an attached prefix (و "and", ب "in", ل "for", ف "so")
            phrases: ["[وبلف]?(?:[أإا]وقات|ساعات|مواعيد) (?:ال)?(?:عمل|دوام|افتتاح|فتح|زيارة|استقبال)", "(?:ال)?دوام", "مفتوح(?:ة)?"],
            pageParts: [
                // Contact
                "اتصل(?:وا)? بنا",
                "تواصل(?:وا)? معنا",
                // About
                "من نحن",
                // Locations
                "موقعنا",
                "مواقعنا",
                "(?:ال)?عنوان",
                "(?:ال)?عناوين",
                "فروعنا",
                "(?:ال)?فروع",
                // Directions
                "أين تجدنا",
                "كيف تصل(?: إلينا)?",
                "(?:ال)?اتجاهات",
                // Visit & practical info
                "زيارة",
                "زورونا",
                "معلومات (?:مفيدة|عملية|الزيارة)",
            ],
            // Optional و ("and") and ال ("the"), with spelling variants
            days: ["و?(?:ال)?[إأا]ثنين", "و?(?:ال)?ثلاثاء", "و?(?:ال)?[أا]ربعاء", "و?(?:ال)?خميس", "و?(?:ال)?جمع[ةه]", "و?(?:ال)?سبت", "و?(?:ال)?[أا]حد"],
            dayGroups: ["أيام الأسبوع", "أيام العمل", "نهاية الأسبوع"],
            everyDay: ["يومي(?:ا|ًا|اً)", "كل يوم", "(?:كل|جميع) أيام الأسبوع", "طوال أيام الأسبوع"],
            separators: ["[إا]لى", "حتى"],
            openEnd: ["متأخر", "(?:ال)?[إا]غلاق", "منتصف الليل"],
            aroundClock: ["مفتوح (?:على مدار الساعة|٢٤ ساعة|24 ساعة)"],
            yearRound: ["مفتوح طوال العام"],
            closed: ["مغلق(?:ة)?", "[إا]جازة"],
            closedJoiners: ["يوم"],
            timePrefixes: ["الساعة"],
            // "ص" and "م" are the AM/PM markers
            timeSuffixes: ["صباح(?:ًا|اً|ا)?", "مساء(?:ً)?", "ظهر(?:ًا|اً|ا)?", "ص", "م"],
            digits: ["٠-٩"],
        },
        hi: {
            boundaries: true,
            phrases: [
                "खुलने का समय",
                "खुलने और बंद होने का समय",
                "खुलने के घंटे",
                "कार्यालय समय",
                "कार्यालय के समय",
                "काम के घंटे",
                "कार्य समय",
                "संचालन समय",
                "मिलने का समय",
                "दर्शन का समय",
            ],
            pageParts: [
                "संपर्क(?: करें)?",
                "हमसे संपर्क करें",
                "हमारे बारे में",
                "हमारे पते",
                "पता",
                "स्थान",
                "शाखाएं",
                "शाखाएँ",
                "कैसे पहुंचें",
                "कैसे पहुँचें",
                "दिशा निर्देश",
                "यात्रा की जानकारी",
            ],
            days: ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "बृहस्पतिवार", "शुक्रवार", "शनिवार", "रविवार"],
            dayGroups: ["कार्यदिवस", "कार्य दिवस", "सप्ताहांत"],
            everyDay: ["हर दिन", "हर रोज", "प्रतिदिन", "रोज़?ाना", "सभी दिन"],
            separators: ["से", "तक"],
            openEnd: ["बंद होने तक", "आधी रात"],
            aroundClock: ["(?:24|२४)\\s*घंटे खुल[ाीे]", "खुल[ाीे] (?:24|२४)\\s*घंटे", "चौबीसों घंटे खुल[ाीे]"],
            yearRound: ["साल भर खुल[ाीे]", "पूरे साल खुल[ाीे]"],
            closed: ["बंद", "छुट्टी", "साप्ताहिक अवकाश", "अवकाश"],
            closedJoiners: ["को", "की"],
            timePrefixes: ["सुबह", "दोपहर", "शाम", "रात", "रात्रि", "प्रातः", "सायं"],
            timeSuffixes: ["बजे(?:\\s*(?:सुबह|दोपहर|शाम|रात|रात्रि|प्रातः|सायं))?"],
            digits: ["०-९"],
        },
        zh: {
            boundaries: false,
            phrases: ["[营營][业業][时時][间間段]", "[开開]放[时時][间間]", "[开開]店[时時][间間]", "[参參][观觀][时時][间間]", "服[务務][时時][间間]"],
            pageParts: [
                "[联聯][系繫络絡](?:我们|我們)",
                "[关關]于我们",
                "關於我們",
                "地址",
                "位置",
                "分店",
                "交通",
                "如何到达",
                "如何到達",
                "参观信息",
                "參觀資訊",
            ],
            days: ["(?:星期|[周週]|[礼禮]拜)[一二三四五六日天]", "(?:\\([一二三四五六日天]\\)|（[一二三四五六日天]）)"],
            dayGroups: ["平日", "工作日", "[周週]末"],
            everyDay: ["每天", "每日"],
            separators: ["至", "到", "~", "～"],
            openEnd: ["午夜", "半夜"],
            aroundClock: ["[2２][4４]\\s*小[时時][营營][业業]", "[营營][业業][2２][4４]\\s*小[时時]"],
            yearRound: ["全年[无無]休", "全年[营營][业業]"],
            closed: ["休息", "公休", "休[业業馆館]", "[歇停][业業]", "[关關][门門]", "[闭閉][馆館]", "不[营營][业業]"],
            digits: ["０-９"],
            timePrefixesNoSpace: ["凌晨", "午夜", "早上", "上午", "中午", "下午", "晚上", "傍晚"],
            timeForms: ["(?:[\\d０-９]{1,2}|[〇零一二三四五六七八九十两兩]{1,3})[点點时時](?:半|(?:[\\d０-９]{1,2}|[〇零一二三四五六七八九十]{1,3})分?)?"],
        },
    };

    // Entries that apply to every language
    const COMMON = {
        // Character class parts for digits, e.g. "\\d" (add "٠-٩" for Arabic-Indic digits)
        digits: ["\\d"],
        separators: ["-", "–", "—", "－", "\\/"],
        timeSuffixes: ["h"],
    };

    // Combine the common entries and all languages into one list
    const collect = (key) => Object.values(LANG_CONFIG).reduce((all, lang) => all.concat(lang[key] || []), COMMON[key] || []);

    // Words of the given lists, only from languages that do (true) or do not (false) use word boundaries
    const words = (keys, bounded) =>
        Object.values(LANG_CONFIG)
            .filter((lang) => (lang.boundaries !== false) === bounded)
            .reduce((all, lang) => all.concat(...keys.map((key) => lang[key] || [])), []);

    // Regex source matching any of the words. Languages with boundaries (spaces between words)
    // must not be part of a longer word; languages without boundaries (e.g. Chinese) match anywhere.
    const wordPattern = (keys, before, after) => {
        const bounded = words(keys, true);
        const unbounded = words(keys, false);
        const parts = [];
        if (bounded.length) parts.push(before + "(?:" + bounded.join("|") + ")" + after);
        if (unbounded.length) parts.push("(?:" + unbounded.join("|") + ")");
        return parts.join("|");
    };

    // Devanagari vowel signs and other marks are part of a word, not boundaries.
    const NOT_LETTER_BEFORE = "(?:^|[^\\p{L}\\u0900-\\u097F])";
    const NOT_LETTER_AFTER = "(?![\\p{L}\\u0900-\\u097F])";

    const DIGIT = "[" + collect("digits").join("") + "]";
    const TIME =
        "(?:" +
        collect("timeForms")
            .concat(DIGIT + "{1,2}(?:[:：.h]" + DIGIT + "{2})?\\s?(?:" + collect("timeSuffixes").join("|") + ")?")
            .join("|") +
        ")";
    const TIME_PREFIX = "(?:(?:" + collect("timePrefixes").join("|") + ")\\s+|(?:" + collect("timePrefixesNoSpace").join("|") + ")\\s*)?";
    const OPEN_END = wordPattern(["openEnd"], "", NOT_LETTER_AFTER);

    const DAY_RE = new RegExp(wordPattern(["days", "dayGroups", "everyDay"], "(?:^|[^\\p{L}\\u0900-\\u097F\\d])", "\\.?" + NOT_LETTER_AFTER), "iu");
    const DAY_WORD = "(?:" + words(["days", "dayGroups"], true).join("|") + ")\\.?" + NOT_LETTER_AFTER;
    const CLOSED_WORD = "(?:" + words(["closed"], true).join("|") + ")" + NOT_LETTER_AFTER;
    const CLOSED_GAP = "(?:\\s*[:–—-]\\s*|\\s+(?:(?:" + collect("closedJoiners").join("|") + ")\\s+)?)";
    const UNBOUNDED_DAY = "(?:" + words(["days", "dayGroups"], false).join("|") + ")";
    const UNBOUNDED_CLOSED = "(?:" + words(["closed"], false).join("|") + ")";
    const UNBOUNDED_GAP = "\\s*[:：–—-]?\\s*";
    const CLOSED_DAY_RE = new RegExp(
        "(?:^|[^\\p{L}\\u0900-\\u097F\\d])(?:(?:" +
            DAY_WORD +
            ")" +
            CLOSED_GAP +
            "(?:" +
            CLOSED_WORD +
            ")|(?:" +
            CLOSED_WORD +
            ")" +
            CLOSED_GAP +
            "(?:" +
            DAY_WORD +
            "))" +
            "|" +
            UNBOUNDED_DAY +
            UNBOUNDED_GAP +
            UNBOUNDED_CLOSED +
            "|" +
            UNBOUNDED_CLOSED +
            UNBOUNDED_GAP +
            UNBOUNDED_DAY,
        "iu",
    );
    const TIME_RANGE_RE = new RegExp(
        TIME_PREFIX + TIME + "\\s*(?:" + collect("separators").join("|") + ")\\s*(?:" + TIME_PREFIX + TIME + "|" + OPEN_END + ")",
        "iu",
    );
    const PHRASE_RE = new RegExp(wordPattern(["phrases"], NOT_LETTER_BEFORE, NOT_LETTER_AFTER), "iu");
    const LINK_RE = new RegExp(wordPattern(["phrases", "pageParts"], NOT_LETTER_BEFORE, NOT_LETTER_AFTER), "iu");
    const AROUND_CLOCK_RE = new RegExp(wordPattern(["aroundClock"], NOT_LETTER_BEFORE, NOT_LETTER_AFTER), "iu");
    const YEAR_ROUND_RE = new RegExp(wordPattern(["yearRound"], NOT_LETTER_BEFORE, NOT_LETTER_AFTER), "iu");
    const CLOCK_INDICATOR = "(?:(?:24|٢٤|२४|２４)\\s*[/／]\\s*[7٧७７]|(?:24|٢٤|२४|２４)\\s*(?:hours?|uur|stunden|heures?|horas?|ore|ساعة|घंटे|小[时時]))";
    const CLOCK_INDICATOR_RE = new RegExp("(?:^|[^\\p{N}])" + CLOCK_INDICATOR + "(?![\\p{N}])", "iu");
    const CLOCK_ONLY_RE = new RegExp("^\\s*" + CLOCK_INDICATOR + "\\s*$", "iu");

    const style = document.createElement("style");
    style.textContent =
        ".foh-hit{outline:3px solid #e53935!important;outline-offset:3px!important;background:rgba(255,235,59,.35)!important;}" +
        ".foh-link{outline:3px solid #e53935!important;outline-offset:3px!important;}";
    document.documentElement.appendChild(style);

    const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "HEAD"]);
    const BLOCK = "p,li,div,tr,td,dd,dt,section,article,address,table,ul,dl,h1,h2,h3,h4,h5,h6,span,footer";

    function visible(el) {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    }

    // innerText is empty-ish for hidden elements, so fall back to textContent
    function elText(el) {
        return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    }

    function looksLikeHours(text) {
        return (
            CLOSED_DAY_RE.test(text) ||
            AROUND_CLOCK_RE.test(text) ||
            YEAR_ROUND_RE.test(text) ||
            CLOCK_ONLY_RE.test(text) ||
            (CLOCK_INDICATOR_RE.test(text) && PHRASE_RE.test(text)) ||
            (TIME_RANGE_RE.test(text) && (DAY_RE.test(text) || PHRASE_RE.test(text)))
        );
    }

    function findHours() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode(n) {
                const p = n.parentElement;
                if (!p || SKIP.has(p.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
                return n.nodeValue.trim().length > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
            },
        });
        const candidates = new Set();
        const phraseBlocks = new Set();
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = n.nodeValue;
            const block = n.parentElement.closest(BLOCK) || n.parentElement;
            if (PHRASE_RE.test(t) && !n.parentElement.closest("a")) phraseBlocks.add(block);
            if (
                PHRASE_RE.test(t) ||
                TIME_RANGE_RE.test(t) ||
                DAY_RE.test(t) ||
                AROUND_CLOCK_RE.test(t) ||
                YEAR_ROUND_RE.test(t) ||
                CLOCK_INDICATOR_RE.test(t)
            ) {
                candidates.add(block);
            }
        }
        // Grow each candidate to the smallest ancestor containing recognised hours or a closed day
        const hits = new Set();
        for (const el of candidates) {
            let cur = el;
            for (let i = 0; i < 5 && cur && cur !== document.body; i++) {
                const text = cur.innerText || cur.textContent || "";
                if (text.length > 1500) break;
                if (looksLikeHours(text)) {
                    hits.add(cur);
                    break;
                }
                cur = cur.parentElement;
            }
        }
        // Keep only the innermost matches, and skip duplicates (e.g. a mobile and desktop copy)
        const seen = new Set();
        const unique = (el) => {
            const key = elText(el).toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        };
        const found = [...hits].filter((el) => ![...hits].some((o) => o !== el && el.contains(o))).filter(unique);

        // Mentions: hours words without a recognised time range (the hours may be in another format)
        const mentions = [];
        for (let el of phraseBlocks) {
            // A short heading like "Horário" is shown together with the text around it
            if (elText(el).length < 40 && el.parentElement && el.parentElement !== document.body && elText(el.parentElement).length <= 300) {
                el = el.parentElement;
            }
            if (found.some((h) => h.contains(el) || el.contains(h))) continue;
            if (unique(el)) mentions.push(el);
        }
        return { hits: found, mentions: mentions.slice(0, 8) };
    }

    function hrefWords(a) {
        try {
            return decodeURIComponent(a.getAttribute("href")).replace(/[-_/+.]/g, " ");
        } catch (e) {
            return a.getAttribute("href");
        }
    }

    function findLinks() {
        const seen = new Set();
        const strong = [];
        const weak = [];
        for (const a of document.querySelectorAll("a[href]")) {
            const href = a.getAttribute("href") || "";
            if (/^(javascript:|mailto:|tel:|#)/i.test(href)) continue;
            const label = (a.textContent || "").replace(/\s+/g, " ").trim();
            const text = label + " " + (a.getAttribute("title") || "") + " " + (a.getAttribute("aria-label") || "");
            const words = hrefWords(a);
            if (!(LINK_RE.test(text.slice(0, 120)) || LINK_RE.test(words))) continue;
            if (seen.has(a.href)) continue;
            seen.add(a.href);
            const item = { el: a, label: label || a.href };
            (PHRASE_RE.test(text + " " + words) ? strong : weak).push(item);
        }
        return strong.concat(weak);
    }

    function addSection(panel, title, items) {
        const h = document.createElement("div");
        h.textContent = title + " (" + items.length + ")";
        h.style.cssText = "font-weight:bold;margin:8px 0 2px;";
        panel.appendChild(h);

        const list = document.createElement("ul");
        list.style.cssText = "list-style:disc;margin:0;padding:0;padding-inline-start:20px;";
        items.forEach(({ label, onClick, href }) => {
            const li = document.createElement("li");
            li.style.cssText = "display:list-item;list-style:disc;margin:0;padding:2px 0;color:#fff;";
            const a = document.createElement("a");
            a.textContent = label;
            a.href = href || "#";
            a.style.cssText = "color:#90caf9;text-decoration:underline;cursor:pointer;word-break:break-word;";
            if (onClick) {
                a.addEventListener("click", (e) => {
                    e.preventDefault();
                    onClick();
                });
            }
            li.appendChild(a);
            list.appendChild(li);
        });
        panel.appendChild(list);
    }

    // Highlight an element and scroll to it (opens collapsed <details> around hidden text first)
    function reveal(el) {
        for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
        if (!visible(el)) return;
        document.querySelectorAll(".foh-hit").forEach((o) => o.classList.remove("foh-hit"));
        el.classList.add("foh-hit");
        el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const LANGUAGES = {
        en: "English",
        nl: "Nederlands",
        de: "Deutsch",
        fr: "Français",
        es: "Español",
        it: "Italiano",
        pt: "Português",
        ar: "العربية",
        hi: "हिन्दी",
        "zh-Hans": "简体中文",
        "zh-Hant": "繁體中文",
    };

    // Panel texts per language
    const STRINGS = {
        en: {
            hits: "Opening hours on this page",
            none: "No opening hours with times found on this page.",
            mentions: "Mentions hours (no times recognised)",
            linksOther: "Other pages that may help",
            links: "Pages that may have opening hours",
            hidden: "hidden",
            language: "Language",
            minimize: "Minimize panel",
            restore: "Show opening hours",
        },
        nl: {
            hits: "Openingstijden op deze pagina",
            none: "Geen openingstijden met tijden gevonden op deze pagina.",
            mentions: "Noemt openingstijden (geen tijden herkend)",
            linksOther: "Andere pagina's die kunnen helpen",
            links: "Pagina's die openingstijden kunnen hebben",
            hidden: "verborgen",
            language: "Taal",
            minimize: "Paneel minimaliseren",
            restore: "Toon openingstijden",
        },
        de: {
            hits: "Öffnungszeiten auf dieser Seite",
            none: "Keine Öffnungszeiten mit Uhrzeiten auf dieser Seite gefunden.",
            mentions: "Erwähnt Öffnungszeiten (keine Zeiten erkannt)",
            linksOther: "Andere Seiten, die helfen könnten",
            links: "Seiten, die Öffnungszeiten haben könnten",
            hidden: "versteckt",
            language: "Sprache",
            minimize: "Panel minimieren",
            restore: "Öffnungszeiten anzeigen",
        },
        fr: {
            hits: "Horaires d'ouverture sur cette page",
            none: "Aucun horaire d'ouverture avec heures trouvé sur cette page.",
            mentions: "Mentionne les horaires (aucune heure reconnue)",
            linksOther: "Autres pages qui peuvent aider",
            links: "Pages pouvant contenir les horaires",
            hidden: "masqué",
            language: "Langue",
            minimize: "Réduire le panneau",
            restore: "Afficher les horaires",
        },
        es: {
            hits: "Horario de apertura en esta página",
            none: "No se encontró ningún horario con horas en esta página.",
            mentions: "Menciona el horario (no se reconocieron horas)",
            linksOther: "Otras páginas que pueden ayudar",
            links: "Páginas que pueden tener el horario",
            hidden: "oculto",
            language: "Idioma",
            minimize: "Minimizar el panel",
            restore: "Mostrar horarios",
        },
        it: {
            hits: "Orari di apertura in questa pagina",
            none: "Nessun orario di apertura con orari trovato in questa pagina.",
            mentions: "Menziona gli orari (nessun orario riconosciuto)",
            linksOther: "Altre pagine che possono aiutare",
            links: "Pagine che possono avere gli orari",
            hidden: "nascosto",
            language: "Lingua",
            minimize: "Riduci il pannello",
            restore: "Mostra orari",
        },
        pt: {
            hits: "Horário de funcionamento nesta página",
            none: "Nenhum horário com horas encontrado nesta página.",
            mentions: "Menciona o horário (nenhuma hora reconhecida)",
            linksOther: "Outras páginas que podem ajudar",
            links: "Páginas que podem ter o horário",
            hidden: "oculto",
            language: "Idioma",
            minimize: "Minimizar o painel",
            restore: "Mostrar horários",
        },
        ar: {
            hits: "ساعات العمل في هذه الصفحة",
            none: "لم يتم العثور على ساعات عمل بأوقات في هذه الصفحة.",
            mentions: "يذكر ساعات العمل (لم يتم التعرف على أوقات)",
            linksOther: "صفحات أخرى قد تساعد",
            links: "صفحات قد تحتوي على ساعات العمل",
            hidden: "مخفي",
            language: "اللغة",
            minimize: "تصغير اللوحة",
            restore: "عرض ساعات العمل",
        },
        hi: {
            hits: "इस पृष्ठ पर खुलने का समय",
            none: "इस पृष्ठ पर खुलने का समय नहीं मिला।",
            mentions: "खुलने के समय का उल्लेख (समय पहचाना नहीं गया)",
            linksOther: "अन्य उपयोगी पृष्ठ",
            links: "पृष्ठ जिन पर खुलने का समय हो सकता है",
            hidden: "छिपा हुआ",
            language: "भाषा",
            minimize: "पैनल छोटा करें",
            restore: "खुलने का समय दिखाएं",
        },
        "zh-Hans": {
            hits: "此页面上的营业时间",
            none: "此页面未找到营业时间。",
            mentions: "提及营业时间（未识别出具体时间）",
            linksOther: "其他可能有帮助的页面",
            links: "可能包含营业时间的页面",
            hidden: "隐藏",
            language: "语言",
            minimize: "最小化面板",
            restore: "显示营业时间",
        },
        "zh-Hant": {
            hits: "此頁面上的營業時間",
            none: "此頁面未找到營業時間。",
            mentions: "提及營業時間（未識別出具體時間）",
            linksOther: "其他可能有幫助的頁面",
            links: "可能包含營業時間的頁面",
            hidden: "隱藏",
            language: "語言",
            minimize: "最小化面板",
            restore: "顯示營業時間",
        },
    };

    // Languages written right to left
    const RTL_LANGUAGES = ["ar"];

    const LANGUAGE_KEY = "foh-language";
    const PANEL_VISIBLE_KEY = "foh-panel-visible";

    function panelIsEnabled() {
        try {
            return window.localStorage.getItem(PANEL_VISIBLE_KEY) === "true";
        } catch (error) {
            console.error("Find Opening Hours could not read its visibility preference.", error);
            return false;
        }
    }

    function setPanelEnabled(enabled) {
        try {
            if (enabled) window.localStorage.setItem(PANEL_VISIBLE_KEY, "true");
            else window.localStorage.removeItem(PANEL_VISIBLE_KEY);
        } catch (error) {
            console.error("Find Opening Hours could not save its visibility preference.", error);
        }
    }

    // Stored with the userscript manager (shared across all websites).
    // GM.* is used by Greasemonkey 4+, GM_* by Tampermonkey and older managers.
    async function getLanguage() {
        try {
            const saved =
                typeof GM !== "undefined" && GM.getValue
                    ? await GM.getValue(LANGUAGE_KEY)
                    : typeof GM_getValue === "function"
                      ? GM_getValue(LANGUAGE_KEY)
                      : null;
            if (saved && LANGUAGES[saved]) return saved;
        } catch (e) {
            // Fall back to English
        }
        return "en";
    }

    async function saveLanguage(lang) {
        try {
            if (typeof GM !== "undefined" && GM.setValue) await GM.setValue(LANGUAGE_KEY, lang);
            else if (typeof GM_setValue === "function") GM_setValue(LANGUAGE_KEY, lang);
        } catch (e) {
            // Ignore: the language just isn't remembered
        }
    }

    function elementItem(el, strings) {
        const text = elText(el);
        return {
            label: !visible(el) ? "(" + strings.hidden + ") " + text.slice(0, 200) : text.slice(0, 120) + (text.length > 120 ? "…" : ""),
            onClick: () => reveal(el),
        };
    }

    function showPanel(hits, mentions, links, language) {
        const panel = document.createElement("div");
        panel.id = "foh-panel";
        panel.className = "notranslate";
        panel.setAttribute("translate", "no");
        panel.style.cssText =
            "position:fixed;top:10px;right:10px;z-index:2147483647;max-width:320px;max-height:70vh;overflow:auto;" +
            "background:#212121;color:#fff;font:13px/1.4 sans-serif;padding:8px 12px;border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.4);";
        document.body.appendChild(panel);

        function render() {
            const lang = language;
            const strings = STRINGS[lang];
            panel.textContent = "";
            panel.lang = lang;
            panel.dir = RTL_LANGUAGES.includes(lang) ? "rtl" : "ltr";

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.style.cssText =
                "float:inline-end;cursor:pointer;font:13px sans-serif;color:#fff;background:#444;border:1px solid #888;border-radius:3px;padding:2px 6px;margin-inline-start:8px;";
            toggle.setAttribute("aria-controls", "foh-panel-content");
            panel.appendChild(toggle);

            const content = document.createElement("div");
            content.id = "foh-panel-content";
            panel.appendChild(content);
            let minimized = false;
            let scrollTop = 0;
            function updateToggle() {
                toggle.textContent = minimized ? strings.restore : "−";
                toggle.setAttribute("aria-label", minimized ? strings.restore : strings.minimize);
                toggle.setAttribute("aria-expanded", String(!minimized));
                toggle.title = minimized ? strings.restore : strings.minimize;
                toggle.style.float = minimized ? "none" : "inline-end";
                content.style.display = minimized ? "none" : "";
            }
            toggle.addEventListener("click", () => {
                if (!minimized) scrollTop = panel.scrollTop;
                minimized = !minimized;
                updateToggle();
                if (!minimized) panel.scrollTop = scrollTop;
            });
            updateToggle();

            const close = document.createElement("span");
            close.textContent = "×";
            close.style.cssText = "float:inline-end;cursor:pointer;font-size:18px;margin-inline-start:8px;";
            close.addEventListener("click", () => {
                setPanelEnabled(false);
                panel.remove();
            });
            content.appendChild(close);

            const select = document.createElement("select");
            select.setAttribute("aria-label", strings.language);
            select.style.cssText =
                "font:12px sans-serif;color:#000;background:#fff;border:1px solid #888;border-radius:3px;padding:1px 2px;margin:0 0 4px;width:auto;height:auto;";
            Object.keys(LANGUAGES).forEach((code) => {
                const option = document.createElement("option");
                option.value = code;
                option.textContent = LANGUAGES[code];
                option.selected = code === lang;
                select.appendChild(option);
            });
            select.addEventListener("change", () => {
                language = select.value;
                saveLanguage(language);
                render();
            });
            content.appendChild(select);

            if (hits.length) {
                addSection(
                    content,
                    strings.hits,
                    hits.map((el) => elementItem(el, strings)),
                );
            } else {
                const none = document.createElement("div");
                none.textContent = strings.none;
                content.appendChild(none);
            }
            if (mentions.length) {
                addSection(
                    content,
                    strings.mentions,
                    mentions.map((el) => elementItem(el, strings)),
                );
            }
            if (links.length) {
                addSection(
                    content,
                    hits.length ? strings.linksOther : strings.links,
                    links.map(({ el, label }) => ({
                        label: label.slice(0, 60),
                        href: el.href,
                    })),
                );
            }
        }

        render();
    }

    let running = false;
    let bookmarkletTriggered = false;
    async function run() {
        if (!document.body || running) return;
        running = true;
        try {
            const { hits, mentions } = findHours();
            const links = findLinks();
            const language = await getLanguage();
            document.getElementById("foh-panel")?.remove();
            showPanel(hits, mentions, links, language);
            setPanelEnabled(true);
        } finally {
            running = false;
        }
    }

    window.addEventListener("find-opening-hours-bookmarklet:run", () => {
        bookmarkletTriggered = true;
        return run();
    });
    if (panelIsEnabled()) {
        setTimeout(() => {
            if (!bookmarkletTriggered) run();
        }, 1500);
    }
})();
