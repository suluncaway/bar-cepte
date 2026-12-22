// First visit on the website: show the intro page (landing.html) once, then always the app.
// Runs before anything is painted. Installed apps, shared recipe links, crawlers and people
// who already have saved data go straight to the app.
(function () {
    const SEEN = 'barcepte_intro_seen';
    const OWN_DATA = /^(bar_|barcepte_|personal|selectedIngredients$|favoriteCocktails$|customRecipes$|shoppingList$)/;
    try {
        const installed = window.AndroidBridge || location.hostname === 'appassets.androidplatform.net' ||
            /Electron/i.test(navigator.userAgent) || navigator.standalone === true ||
            matchMedia('(display-mode: standalone)').matches;
        if (installed || location.hash || location.search || /bot|crawl|spider|mediapartners/i.test(navigator.userAgent)) return;
        for (let i = 0; i < localStorage.length; i++) if (OWN_DATA.test(localStorage.key(i))) return;
        // Saved first: if storage is blocked this throws and the app opens instead of looping.
        localStorage.setItem(SEEN, '1');
        location.replace('landing.html');
    } catch { /* Storage unavailable: open the app. */ }
})();
