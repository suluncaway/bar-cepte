'use strict';
// Polar (polar.sh) adapter. Polar is the merchant of record: it charges the card, renews the
// subscription and handles tax/invoices. We only open checkouts/portals and read its webhooks.
const {createHmac, timingSafeEqual} = require('node:crypto');

const API_BASE = {production: 'https://api.polar.sh', sandbox: 'https://sandbox-api.polar.sh'};
const TOLERANCE_SECONDS = 5 * 60;

// Standard Webhooks key: "whsec_<base64>" is base64-decoded. Polar secrets issued before
// 8 Sep 2026 ("Polar HMAC") use the UTF-8 bytes of the whole string. Both are accepted.
function signingKeys(secret) {
    const keys = [Buffer.from(secret, 'utf8')];
    const encoded = secret.startsWith('whsec_') ? secret.slice(6) : secret;
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) keys.unshift(Buffer.from(encoded, 'base64'));
    return keys;
}

function verifyStandardWebhook(rawBody, headers, secret, nowMs) {
    const id = String(headers['webhook-id'] || '');
    const timestamp = String(headers['webhook-timestamp'] || '');
    const signatures = String(headers['webhook-signature'] || '').split(' ')
        .map(part => part.split(',')).filter(([version, value]) => version === 'v1' && value).map(([, value]) => value);
    if (!id || !/^\d{1,12}$/.test(timestamp) || !signatures.length) return false;
    if (Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > TOLERANCE_SECONDS) return false;
    const content = Buffer.concat([Buffer.from(`${id}.${timestamp}.`, 'utf8'), rawBody]);
    for (const key of signingKeys(secret)) {
        const expected = createHmac('sha256', key).update(content).digest();
        for (const candidate of signatures) {
            const given = Buffer.from(candidate, 'base64');
            if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
        }
    }
    return false;
}

function toMillis(value) {
    const ms = value ? Date.parse(value) : NaN;
    return Number.isFinite(ms) ? ms : 0;
}

function createPolarProvider({accessToken, webhookSecret, products, server = 'production', fetchImpl = globalThis.fetch}) {
    if (!accessToken || !webhookSecret) throw new Error('Polar access token and webhook secret are required');
    if (!API_BASE[server]) throw new Error('POLAR_SERVER must be sandbox or production');
    const planByProduct = new Map(Object.entries(products).filter(([, id]) => id).map(([plan, id]) => [id, plan]));
    if (!planByProduct.size) throw new Error('At least one Polar product id is required');

    async function call(path, body) {
        const response = await fetchImpl(API_BASE[server] + path, {
            method: 'POST',
            headers: {Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json', Accept: 'application/json'},
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15000)
        });
        let data = null;
        try { data = await response.json(); } catch {}
        // Polar's error bodies are not shown to users and never logged with the token.
        if (!response.ok || !data) throw Object.assign(new Error('Polar request failed'), {status: response.status});
        return data;
    }

    return {
        name: 'polar',
        server,
        plans: [...planByProduct.values()],
        async createCheckout({plan, user, successUrl, returnUrl}) {
            const productId = products[plan];
            if (!productId) throw new Error('Unknown plan');
            const data = await call('/v1/checkouts/', {
                products: [productId],
                external_customer_id: user.uid,
                ...(user.email ? {customer_email: user.email} : {}),
                success_url: successUrl,
                ...(returnUrl ? {return_url: returnUrl} : {}),
                metadata: {uid: user.uid, plan}
            });
            if (typeof data.url !== 'string' || !data.url.startsWith('https://')) throw new Error('Polar checkout URL missing');
            return {url: data.url};
        },
        async createPortal({user, returnUrl}) {
            const data = await call('/v1/customer-sessions/', {external_customer_id: user.uid, ...(returnUrl ? {return_url: returnUrl} : {})});
            if (typeof data.customer_portal_url !== 'string' || !data.customer_portal_url.startsWith('https://')) throw new Error('Polar portal URL missing');
            return {url: data.customer_portal_url};
        },
        // Returns a provider-neutral subscription record, null for events we ignore, or throws on a bad signature.
        parseWebhook(rawBody, headers, nowMs) {
            if (!verifyStandardWebhook(rawBody, headers, webhookSecret, nowMs)) throw Object.assign(new Error('Invalid signature'), {status: 403});
            let event;
            try { event = JSON.parse(rawBody.toString('utf8')); } catch { throw Object.assign(new Error('Invalid JSON'), {status: 400}); }
            if (!event || typeof event.type !== 'string' || !event.type.startsWith('subscription.')) return null;
            const sub = event.data || {};
            // Only the external id we set when opening the checkout links a subscription to an account;
            // metadata or a dashboard-made checkout never does.
            const uid = sub.customer?.external_id;
            const plan = planByProduct.get(sub.product_id);
            if (typeof sub.id !== 'string' || !sub.id || typeof uid !== 'string' || !/^google_[0-9]{1,64}$/.test(uid) || !plan) {
                // Ids only: a paid subscription that grants nothing must be traceable without personal data.
                console.warn(`Polar ${event.type} ignored (subscription ${typeof sub.id === 'string' ? sub.id.slice(0, 64) : '?'}): unknown account or product.`);
                return null;
            }
            return {
                provider: 'polar',
                server,
                subscriptionId: sub.id,
                uid,
                plan,
                status: String(sub.status || ''),
                currentPeriodEnd: toMillis(sub.current_period_end),
                cancelAtPeriodEnd: sub.cancel_at_period_end === true,
                startedAt: toMillis(sub.started_at || sub.created_at),
                updatedAt: toMillis(sub.modified_at) || toMillis(sub.created_at),
                customerId: typeof sub.customer_id === 'string' ? sub.customer_id : ''
            };
        }
    };
}

module.exports = {createPolarProvider, verifyStandardWebhook};
