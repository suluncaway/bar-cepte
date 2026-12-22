'use strict';
// Anonymous usage counters: {day: {event: count}}. PostgreSQL when DATABASE_URL is set, otherwise a local JSON file.
const fs = require('node:fs');
const path = require('node:path');

function createFileStore(directory) {
    const file = path.join(directory, 'metrics.json');
    const read = () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    return {
        async bump(day, counts) {
            const all = read();
            const row = all[day] = all[day] || {};
            for (const [name, n] of Object.entries(counts)) row[name] = (row[name] || 0) + n;
            fs.mkdirSync(directory, { recursive: true });
            fs.writeFileSync(file + '.tmp', JSON.stringify(all));
            fs.renameSync(file + '.tmp', file);
        },
        async since(day) {
            return Object.fromEntries(Object.entries(read()).filter(([key]) => key >= day));
        }
    };
}

function createPostgresStore(connectionString) {
    const { Pool } = require('pg');
    const url = new URL(connectionString);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) url.searchParams.set('sslmode', 'verify-full');
    const pool = new Pool({ connectionString: url.toString(), max: 4, connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000, statement_timeout: 15000 });
    // Never log connection strings or errors that may contain credentials.
    pool.on('error', () => console.error('PostgreSQL connection error'));
    let table;
    const ready = () => table ||= pool.query(`CREATE TABLE IF NOT EXISTS barcepte_metrics (
        day TEXT NOT NULL, name TEXT NOT NULL, count BIGINT NOT NULL, PRIMARY KEY(day, name))`)
        .catch(error => { table = null; throw error; });
    return {
        async bump(day, counts) {
            await ready();
            for (const [name, n] of Object.entries(counts)) {
                await pool.query(`INSERT INTO barcepte_metrics(day,name,count) VALUES($1,$2,$3)
                    ON CONFLICT(day,name) DO UPDATE SET count=barcepte_metrics.count+EXCLUDED.count`, [day, name, n]);
            }
        },
        async since(day) {
            await ready();
            const out = {};
            for (const row of (await pool.query('SELECT day,name,count FROM barcepte_metrics WHERE day>=$1 ORDER BY day', [day])).rows) {
                (out[row.day] = out[row.day] || {})[row.name] = Number(row.count);
            }
            return out;
        },
        close: () => pool.end()
    };
}

function createMetricsStore() {
    return process.env.DATABASE_URL
        ? createPostgresStore(process.env.DATABASE_URL)
        : createFileStore(process.env.METRICS_DATA_DIR || path.resolve(__dirname, '..', '.data'));
}
module.exports = { createMetricsStore, createPostgresStore };
