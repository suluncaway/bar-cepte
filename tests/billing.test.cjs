'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createHmac, randomBytes} = require('node:crypto');
const {createPolarProvider, verifyStandardWebhook} = require('../scripts/billing/polar');
const {createFileStore} = require('../scripts/license-store');
const {createServer} = require('../scripts/shopier-webhook');

const SECRET = 'whsec_' + randomBytes(24).toString('base64');
const PRODUCTS = {monthly: 'prod-monthly', annual: 'prod-annual'};
const DAY = 86400000;

function sign(body, {secret = SECRET, id = 'msg_' + randomBytes(6).toString('hex'), timestamp = Math.floor(Date.now() / 1000), legacy = false} = {}) {
    const key = legacy ? Buffer.from(secret, 'utf8') : Buffer.from(secret.slice(6), 'base64');
    const signature = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
    return {'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': 'v1,' + signature};
}

test('Polar webhook signatures: valid, legacy key, tampered, stale and missing', () => {
    const body = Buffer.from('{"type":"subscription.active"}');
    const now = Date.now();
    assert.equal(verifyStandardWebhook(body, sign(body), SECRET, now), true);
    assert.equal(verifyStandardWebhook(body, sign(body, {legacy: true}), SECRET, now), true);
    assert.equal(verifyStandardWebhook(Buffer.from('{"type":"subscription.revoked"}'), sign(body), SECRET, now), false);
    assert.equal(verifyStandardWebhook(body, sign(body, {timestamp: Math.floor(now / 1000) - 3600}), SECRET, now), false);
    assert.equal(verifyStandardWebhook(body, sign(body, {secret: 'whsec_' + randomBytes(24).toString('base64')}), SECRET, now), false);
    assert.equal(verifyStandardWebhook(body, {}, SECRET, now), false);
});

function setup(t, {provider} = {}) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bar-billing-'));
    const calls = [];
    const fetchImpl = async (url, options) => {
        const body = JSON.parse(options.body);
        calls.push({url, body, auth: options.headers.Authorization});
        if (url.endsWith('/v1/checkouts/')) return {ok: true, status: 201, json: async () => ({url: 'https://sandbox.polar.sh/checkout/abc'})};
        return {ok: true, status: 201, json: async () => ({customer_portal_url: 'https://sandbox.polar.sh/portal/xyz'})};
    };
    const polar = provider === undefined
        ? createPolarProvider({accessToken: 'polar_oat_test', webhookSecret: SECRET, products: PRODUCTS, server: 'sandbox', fetchImpl})
        : provider;
    let now = Date.now();
    const server = createServer({store: createFileStore(directory), now: () => now, billingProvider: polar,
        verifyGoogle: async credential => {
            if (!['alice', 'bob'].includes(credential)) throw new Error('bad');
            return {uid: 'google_' + {alice: '1001', bob: '1002'}[credential], email: credential + '@example.invalid', provider: 'google', name: credential};
        }});
    t.after(async () => { await new Promise(resolve => server.close(resolve)); fs.rmSync(directory, {recursive: true, force: true}); });
    const ready = new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const request = async (method, url, {body, token, headers = {}} = {}) => {
        await ready;
        const raw = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
        const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {method, body: raw,
            headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}), ...headers}});
        return {status: response.status, data: await response.json().catch(() => null)};
    };
    const login = async name => (await request('POST', '/api/auth/google', {body: {credential: name}})).data.token;
    const webhook = (type, data, signOptions) => {
        const body = JSON.stringify({type, timestamp: new Date().toISOString(), data});
        return request('POST', '/webhook/polar', {body, headers: sign(body, signOptions)});
    };
    return {request, login, webhook, calls, advance: ms => { now += ms; }, now: () => now};
}

function subscription(overrides = {}) {
    const start = Date.now();
    return {id: 'sub_1', status: 'active', product_id: PRODUCTS.monthly, customer_id: 'cus_1',
        customer: {external_id: 'google_1001'}, started_at: new Date(start).toISOString(),
        current_period_end: new Date(start + 30 * DAY).toISOString(), cancel_at_period_end: false,
        modified_at: new Date(start).toISOString(), ...overrides};
}

test('checkout requires a Google session and sends the account id to Polar', async t => {
    const {request, login, calls} = setup(t);
    assert.equal((await request('POST', '/api/billing/checkout', {body: {plan: 'monthly'}})).status, 401);
    const token = await login('alice');
    assert.equal((await request('POST', '/api/billing/checkout', {body: {plan: 'lifetime'}, token})).status, 400);
    const checkout = await request('POST', '/api/billing/checkout', {body: {plan: 'annual'}, token});
    assert.equal(checkout.status, 200);
    assert.equal(checkout.data.url, 'https://sandbox.polar.sh/checkout/abc');
    assert.equal(calls[0].url, 'https://sandbox-api.polar.sh/v1/checkouts/');
    assert.deepEqual(calls[0].body.products, [PRODUCTS.annual]);
    assert.equal(calls[0].body.external_customer_id, 'google_1001');
    assert.equal(calls[0].auth, 'Bearer polar_oat_test');
    const portal = await request('POST', '/api/billing/portal', {token});
    assert.equal(portal.data.url, 'https://sandbox.polar.sh/portal/xyz');
    assert.equal(calls[1].body.external_customer_id, 'google_1001');
});

test('signed webhooks grant, renew, cancel and revoke Reserve for the right account only', async t => {
    const {request, login, webhook} = setup(t);
    const alice = await login('alice');
    const bob = await login('bob');
    const t0 = Date.now();

    // Forged events change nothing.
    const forged = await webhook('subscription.active', subscription(), {secret: 'whsec_' + randomBytes(24).toString('base64')});
    assert.equal(forged.status, 403);
    assert.equal((await request('GET', '/api/account', {token: alice})).data.subscription, null);

    assert.equal((await webhook('subscription.active', subscription())).status, 202);
    let sub = (await request('GET', '/api/account', {token: alice})).data.subscription;
    assert.equal(sub.plan, 'monthly');
    assert.equal(sub.provider, 'polar');
    assert.equal(sub.autoRenew, true);
    assert.ok(sub.expiresAt > t0 + 29 * DAY);
    assert.equal((await request('GET', '/api/account', {token: bob})).data.subscription, null);

    // An active subscriber cannot open a second checkout.
    assert.equal((await request('POST', '/api/billing/checkout', {body: {plan: 'monthly'}, token: alice})).status, 409);

    // Renewal moves the period end forward; a late, older event does not move it back.
    const renewedEnd = t0 + 60 * DAY;
    await webhook('subscription.updated', subscription({current_period_end: new Date(renewedEnd).toISOString(), modified_at: new Date(t0 + 30 * DAY).toISOString()}));
    await webhook('subscription.updated', subscription({modified_at: new Date(t0 + 1000).toISOString()}));
    sub = (await request('GET', '/api/account', {token: alice})).data.subscription;
    assert.equal(sub.expiresAt, Date.parse(new Date(renewedEnd).toISOString()));

    // Cancel at period end: still Reserve, but no longer renewing.
    await webhook('subscription.canceled', subscription({current_period_end: new Date(renewedEnd).toISOString(), cancel_at_period_end: true, modified_at: new Date(t0 + 31 * DAY).toISOString()}));
    sub = (await request('GET', '/api/account', {token: alice})).data.subscription;
    assert.equal(sub.autoRenew, false);
    assert.equal(sub.plan, 'monthly');

    // Revoked: Reserve ends.
    await webhook('subscription.revoked', subscription({status: 'canceled', current_period_end: new Date(renewedEnd).toISOString(), modified_at: new Date(t0 + 32 * DAY).toISOString()}));
    assert.equal((await request('GET', '/api/account', {token: alice})).data.subscription, null);
});

test('an unpaid period ends Reserve, and unknown products are ignored', async t => {
    const {request, login, webhook, advance} = setup(t);
    const alice = await login('alice');
    await webhook('subscription.active', subscription({product_id: 'someone-elses-product'}));
    assert.equal((await request('GET', '/api/account', {token: alice})).data.subscription, null);
    await webhook('subscription.active', subscription());
    advance(31 * DAY);
    const fresh = await login('alice');
    assert.equal((await request('GET', '/api/account', {token: fresh})).data.subscription, null);
});

test('billing endpoints answer 503 until a provider is configured', async t => {
    const {request, login} = setup(t, {provider: null});
    const token = await login('alice');
    const result = await request('POST', '/api/billing/checkout', {body: {plan: 'monthly'}, token});
    assert.equal(result.status, 503);
    assert.equal(result.data.billing, false);
});

test('webhooks cannot move a subscription to another account or revive a revoked one', async t => {
    const {request, login, webhook} = setup(t);
    const alice = await login('alice');
    const bob = await login('bob');
    const t0 = Date.now();
    // metadata alone never links an account.
    await webhook('subscription.active', subscription({customer: {external_id: null}, metadata: {uid: 'google_1002'}}));
    assert.equal((await request('GET', '/api/account', {token: bob})).data.subscription, null);

    await webhook('subscription.active', subscription({modified_at: new Date(t0).toISOString()}));
    await webhook('subscription.updated', subscription({customer: {external_id: 'google_1002'}, modified_at: new Date(t0 + 5000).toISOString()}));
    assert.equal((await request('GET', '/api/account', {token: bob})).data.subscription, null);
    assert.equal((await request('GET', '/api/account', {token: alice})).data.subscription.plan, 'monthly');

    const ended = new Date(t0 + 10000).toISOString();
    await webhook('subscription.revoked', subscription({status: 'canceled', modified_at: ended}));
    await webhook('subscription.active', subscription({modified_at: ended})); // replay at the same timestamp
    assert.equal((await request('GET', '/api/account', {token: alice})).data.subscription, null);
});

test('sandbox subscriptions never grant Reserve on a production server', () => {
    const {toEntitlement} = require('../scripts/billing/service');
    const record = {provider: 'polar', server: 'sandbox', plan: 'monthly', status: 'active', currentPeriodEnd: Date.now() + DAY};
    assert.equal(toEntitlement(record, Date.now(), 'production'), null);
    assert.equal(toEntitlement(record, Date.now(), 'sandbox').plan, 'monthly');
    const {providerFromEnv} = require('../scripts/billing/service');
    assert.throws(() => providerFromEnv({NODE_ENV: 'production', POLAR_ACCESS_TOKEN: 'x', POLAR_WEBHOOK_SECRET: 'y', POLAR_PRODUCT_MONTHLY: 'p'}), /POLAR_SERVER/);
});
