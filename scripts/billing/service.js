'use strict';
// Provider-neutral auto-renewing Reserve subscriptions. A provider adapter (see polar.js) opens
// checkout/portal pages and turns its signed webhooks into subscription records; this service
// stores them per Google account. Swapping providers means writing another adapter.
const ENTITLED_STATUSES = new Set(['active', 'trialing', 'past_due']);
const PLANS = new Set(['monthly', 'annual']);
const MAX_WEBHOOK_BYTES = 256 * 1024;
const TERMINAL_STATUSES = new Set(['canceled', 'unpaid', 'incomplete_expired']);

// Webhooks arrive out of order and can be replayed. A newer update wins; at the same timestamp an
// ending state wins, so a replayed "active" never revives a revoked subscription. A subscription
// never moves to another account.
function shouldReplace(previous, next) {
    if (!previous) return true;
    if (previous.uid !== next.uid) return false;
    if ((next.updatedAt || 0) !== (previous.updatedAt || 0)) return (next.updatedAt || 0) > (previous.updatedAt || 0);
    return !TERMINAL_STATUSES.has(previous.status) || TERMINAL_STATUSES.has(next.status);
}

// Reserve stays on while the provider says the subscription is live and the paid period has not ended.
// A cancelled subscription keeps status "active" with cancelAtPeriodEnd until the period ends.
function toEntitlement(record, now, server) {
    if (!record || (server && record.server && record.server !== server) || !ENTITLED_STATUSES.has(record.status) || !PLANS.has(record.plan) ||
        !Number.isFinite(record.currentPeriodEnd) || record.currentPeriodEnd <= now) return null;
    return {plan: record.plan, expiresAt: record.currentPeriodEnd, claimedAt: record.startedAt || 0,
        provider: record.provider, autoRenew: !record.cancelAtPeriodEnd};
}

function readRawBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
        const chunks = []; let bytes = 0; let failed = false;
        req.on('data', chunk => {
            if (failed) return;
            bytes += chunk.length;
            if (bytes > maxBytes) { failed = true; return reject(Object.assign(new Error('Payload Too Large'), {status: 413})); }
            chunks.push(chunk);
        });
        req.on('end', () => { if (!failed) resolve(Buffer.concat(chunks)); });
        req.on('error', reject);
    });
}

function createBillingService({store, provider, authenticate, readJsonBody, now = Date.now,
    successUrl = 'https://barcepte.com.tr/?reserve=success', returnUrl = 'https://barcepte.com.tr/?reserve=open'}) {
    const json = (res, status, value) => {
        res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
        res.end(JSON.stringify(value));
    };
    const webhookPath = provider ? '/webhook/' + provider.name : null;
    // Each checkout/portal call uses the shop's provider token; a few accounts must not exhaust its quota.
    const attempts = new Map();
    function allow(uid) {
        const at = now(); const windowMs = 10 * 60 * 1000;
        const row = attempts.get(uid);
        const recent = (row || []).filter(time => at - time < windowMs);
        if (recent.length >= 10) return false;
        recent.push(at); attempts.set(uid, recent);
        if (attempts.size > 5000) for (const [key, times] of attempts) if (!times.some(time => at - time < windowMs)) attempts.delete(key);
        return true;
    }

    async function activeSubscription(uid) {
        if (typeof store.getProviderSubscriptions !== 'function') return null;
        const at = now();
        // Sandbox (test card) subscriptions never count on a production server, and vice versa.
        return (await store.getProviderSubscriptions(uid)).map(record => toEntitlement(record, at, provider && provider.server)).filter(Boolean)
            .sort((a, b) => b.expiresAt - a.expiresAt)[0] || null;
    }

    async function handle(req, res, path) {
        if (path !== '/api/billing/checkout' && path !== '/api/billing/portal' && path !== webhookPath) return false;
        if (req.method !== 'POST') { json(res, 405, {success: false, reason: 'Method not allowed'}); return true; }
        if (!provider) { json(res, 503, {success: false, billing: false, reason: 'Otomatik abonelik henüz etkin değil.'}); return true; }

        if (path === webhookPath) {
            try {
                const raw = await readRawBody(req, MAX_WEBHOOK_BYTES);
                const record = provider.parseWebhook(raw, req.headers, now());
                if (record && !(await store.saveProviderSubscription(record, shouldReplace))) {
                    console.warn('Billing webhook for subscription ' + record.subscriptionId + ' not applied (older, replayed or other account).');
                }
                json(res, 202, {received: true});
            } catch (error) {
                const status = error.status === 403 || error.status === 400 || error.status === 413 ? error.status : 500;
                if (status === 500) console.error('Billing webhook could not be stored.');
                json(res, status, {received: false});
            }
            return true;
        }

        const user = await authenticate(req);
        if (!user || user.provider !== 'google') {
            json(res, 401, {success: false, reason: 'Abonelik için Google ile giriş yapınız.'}); return true;
        }
        if (!allow(user.uid)) { json(res, 429, {success: false, reason: 'Çok fazla deneme. Birkaç dakika sonra tekrar dene.'}); return true; }
        try {
            if (path === '/api/billing/checkout') {
                const body = await readJsonBody(req, 4 * 1024);
                if (!PLANS.has(body.plan) || !provider.plans.includes(body.plan)) {
                    json(res, 400, {success: false, reason: 'Geçersiz plan.'}); return true;
                }
                // A second checkout would charge twice; changes go through the portal.
                if (await activeSubscription(user.uid)) {
                    json(res, 409, {success: false, manage: true, reason: 'Zaten aktif bir aboneliğin var. Planını "Aboneliği yönet" bölümünden değiştirebilirsin.'});
                    return true;
                }
                const {url} = await provider.createCheckout({plan: body.plan, user, successUrl, returnUrl});
                json(res, 200, {success: true, url}); return true;
            }
            const {url} = await provider.createPortal({user, returnUrl});
            json(res, 200, {success: true, url}); return true;
        } catch (error) {
            if (/Payload Too Large|Invalid JSON/.test(error.message)) { json(res, 400, {success: false, reason: 'Geçersiz istek.'}); return true; }
            console.error('Billing provider request failed' + (error.status ? ' (' + error.status + ')' : '') + '.');
            json(res, 502, {success: false, reason: 'Ödeme sayfası şu an açılamadı. Biraz sonra tekrar dene.'}); return true;
        }
    }

    return {handle, activeSubscription, webhookPath, enabled: Boolean(provider), providerName: provider ? provider.name : null,
        server: provider ? provider.server : null};
}

// Builds the provider from environment variables; returns null (billing off) when not configured.
function providerFromEnv(env = process.env) {
    const name = (env.BILLING_PROVIDER || (env.POLAR_ACCESS_TOKEN ? 'polar' : '')).toLowerCase();
    if (!name) return null;
    if (name === 'polar') {
        // Test-card subscriptions must never be possible by accident in production.
        if (env.NODE_ENV === 'production' && !env.POLAR_SERVER) throw new Error('POLAR_SERVER must be set (sandbox or production)');
        const server = env.POLAR_SERVER || 'sandbox';
        if (server === 'sandbox') console.warn('Billing runs in Polar SANDBOX mode: test cards grant Reserve.');
        return require('./polar').createPolarProvider({
            accessToken: env.POLAR_ACCESS_TOKEN,
            webhookSecret: env.POLAR_WEBHOOK_SECRET,
            server,
            products: {monthly: env.POLAR_PRODUCT_MONTHLY || '', annual: env.POLAR_PRODUCT_ANNUAL || ''}
        });
    }
    throw new Error('Unknown BILLING_PROVIDER: ' + name);
}

module.exports = {createBillingService, providerFromEnv, toEntitlement, shouldReplace};
