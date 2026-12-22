// Every visit to the website opens the intro page (landing.html) first; its buttons lead to the app.
// Runs before anything is painted. A visit is one browser tab: reloading the app or coming from
// another page of the site does not show the intro again. Installed apps, shared recipe links and
// crawlers go straight to the app.
(function () {
    const SHOWN = 'barcepte_intro_shown';
    try {
        const installed = window.AndroidBridge || location.hostname === 'appassets.androidplatform.net' ||
            /Electron/i.test(navigator.userAgent) || navigator.standalone === true ||
            matchMedia('(display-mode: standalone)').matches;
        if (installed || /bot|crawl|spider|mediapartners/i.test(navigator.userAgent)) return;
        const direct = location.hash || location.search || document.referrer.startsWith(location.origin + '/');
        const shown = sessionStorage.getItem(SHOWN);
        // Saved first: if storage is blocked this throws and the app opens instead of looping.
        sessionStorage.setItem(SHOWN, '1');
        if (!direct && !shown) location.replace('landing.html');
    } catch { /* Storage unavailable: open the app. */ }
})();
