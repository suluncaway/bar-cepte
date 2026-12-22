// Privacy page TR/EN switch. The Turkish text lives in privacy.html; only the English copy is kept here.
(function () {
    'use strict';
    const EN = {
        title: "Privacy Policy & 18+ Legal Notice — Pocket Bar",
        back: "← Back to Pocket Bar",
        h1: "Privacy Policy & 18+ Legal Notice",
        updated: "Last updated: December 2026",
        sec1Title: "Adult Content & Advertising Policy",
        sec1P1: "Cocktail recipes, mixology guides, editorial content, and all advertisements displayed on Pocket Bar (<strong>barcepte.com.tr</strong>) are intended exclusively for <strong>adult users aged 18 and older</strong>.",
        sec1P2: "Our platform does not sell alcoholic beverages under any circumstances and strictly discourages underage drinking. Under applicable laws, purchasing or consuming alcohol under the legal drinking age (18+) is prohibited. Please drink responsibly and in moderation.",
        sec2Title: "Google AdSense & Cookie Usage",
        sec2P: "Pocket Bar uses third-party advertising networks like Google AdSense to sustain its free service. Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other sites.",
        sec2L1: "Google's use of advertising cookies enables it and its partners to serve relevant ads based on users' visits to Pocket Bar and/or other sites on the Internet.",
        sec2L2: "Users may opt out of personalized advertising by visiting the <a href=\"https://adssettings.google.com\" target=\"_blank\" rel=\"noopener noreferrer\">Google Ad Settings</a> page.",
        sec2L3: "You can block or delete cookies anytime through your web browser preferences.",
        sec3Title: "Data Privacy & Local Storage",
        sec3P: "Your bar, favourites, custom recipes, taste preferences and the ratings and notes for your last 100 preparations are stored on your device (LocalStorage). This is not an encrypted vault; avoid sensitive information. You can delete preparation history in My Bar. Manual backup codes include this data. Pocket Bar has no accounts and, apart from what is sent when you ask the AI Bartender, does not send this data to a server. Google sign-in and cloud backup have been removed; if you used them before, you can ask us by email (below) to delete the account and backup records left on the server. Backup copies left on this device by old sessions are deleted when you clear the site data in your browser.",
        sec4Title: "Contact & Legal Inquiries",
        sec4P: "For any questions, suggestions, or copyright inquiries regarding our privacy policy or content, reach us by email or via our GitHub repository:",
        footer: "&copy; 2026 Pocket Bar — All rights reserved.",
        metricsTitle: "Anonymous Usage Counts",
        metricsP: "To improve the app, we send Pocket Bar’s server daily totals of which sections were opened, which recipes were viewed and how often a few actions (sharing a link, changing the theme, shopping suggestions) were used. These counts do not include your identity, device, IP address, search text or chosen ingredients, and cannot be linked to you.",
        aiTitle: "AI Bartender and Data Processing",
        aiP1: "When you use the AI Bartender, your message, the bar ingredients you selected, your unit of measure and the limited recipe context needed for an answer are sent to the OpenAI API through Pocket Bar’s server. The OpenAI API key is kept only on the server and is never sent to the browser. Response storage is turned off for these requests (store=false). The chat history is used while the session is open on this device; Pocket Bar does not save chat messages.",
        aiP2: "Do not write personal, financial, health or other sensitive information to the AI. Generated recipes are automatic suggestions; check measures, contents and allergens before serving. The AI feature is only for users aged 18 and over. AI answers and usage records are also subject to the third-party providers’ own terms."
    };
    const TITLE_TR = document.title;
    const nodes = [...document.querySelectorAll('[data-i18n]')].map(el => ({ el, tr: el.innerHTML, en: EN[el.dataset.i18n] }));
    const button = document.getElementById('privacy-lang-toggle');
    let lang = 'tr';
    try { lang = (localStorage.getItem('bar_cepte_lang') || localStorage.getItem('bar_language')) === 'en' ? 'en' : 'tr'; } catch {}

    function apply() {
        document.documentElement.lang = lang;
        document.title = lang === 'en' ? EN.title : TITLE_TR;
        nodes.forEach(({ el, tr, en }) => { el.innerHTML = lang === 'en' ? en : tr; });
        button.textContent = lang === 'en' ? 'Türkçe' : 'English';
        button.lang = lang === 'en' ? 'tr' : 'en';
    }

    button.addEventListener('click', () => {
        lang = lang === 'en' ? 'tr' : 'en';
        try {
            localStorage.setItem('bar_cepte_lang', lang);
            localStorage.setItem('bar_language', lang);
        } catch {}
        apply();
    });
    if (lang === 'en') apply();
})();
