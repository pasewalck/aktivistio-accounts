import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3-multiple-ciphers';
import adapterMigration000 from '../../../src/migrations/adapter/adapter.migration.000.js';
import adapterMigration001 from '../../../src/migrations/adapter/adapter.migration.001.js';

const runMigrations = (db, migrationVersion) => {
	migrationVersion.migrations.forEach((migration) => migration.up(db));
};

const insertLegacyEntry = (db, id, payload, expire = null) => {
	db.prepare('INSERT INTO entries (id, model, value, expire) VALUES (?, ?, ?, ?)').run(
		id,
		'Client',
		JSON.stringify(payload),
		expire
	);
};

const getClientRow = (db, clientId) => db.prepare('SELECT * FROM clients WHERE client_id = ?').get(clientId);

describe('adapter.migration.001', () => {
	it('migrates legacy clients into the clients table and clears old entries', () => {
		const db = new Database(':memory:');
		runMigrations(db, adapterMigration000);

		insertLegacyEntry(db, 'confidential', {
			client_id: 'confidential',
			client_name: 'Confidential Client',
			client_secret: 'legacy-secret',
			grant_types: ['authorization_code', 'refresh_token'],
			redirect_uris: ['https://legacy.example.com/callback'],
			post_logout_redirect_uris: ['https://legacy.example.com/logout'],
			client_uri: 'https://legacy.example.com',
			hidden: false,
			custom_metadata: 'kept',
		});
		insertLegacyEntry(db, 'public', {
			client_id: 'public',
			client_name: 'Public Client',
			grant_types: ['authorization_code'],
			response_types: ['code'],
			redirect_uris: ['https://legacy.example.com/other'],
			hidden: true,
		});

		runMigrations(db, adapterMigration001);

		const confidential = getClientRow(db, 'confidential');
		expect(confidential).toMatchObject({
			client_id: 'confidential',
			client_name: 'Confidential Client',
			client_secret: 'legacy-secret',
			application_type: 'web',
			token_endpoint_auth_method: 'client_secret_basic',
			grant_types: JSON.stringify(['authorization_code', 'refresh_token']),
			redirect_uris: JSON.stringify(['https://legacy.example.com/callback']),
			post_logout_redirect_uris: JSON.stringify(['https://legacy.example.com/logout']),
			client_uri: 'https://legacy.example.com',
			hidden: 0,
		});
		expect(JSON.parse(confidential.advanced)).toEqual({ custom_metadata: 'kept' });

		const publik = getClientRow(db, 'public');
		expect(publik).toMatchObject({
			client_id: 'public',
			token_endpoint_auth_method: 'none',
			client_secret: null,
			response_types: JSON.stringify(['code']),
			hidden: 1,
		});

		expect(db.prepare("SELECT COUNT(*) AS count FROM entries WHERE model = 'Client'").pluck().get()).toBe(0);
	});

	it('skips expired, malformed and non-object legacy entries', () => {
		const db = new Database(':memory:');
		runMigrations(db, adapterMigration000);

		const now = Math.floor(Date.now() / 1000);
		insertLegacyEntry(
			db,
			'expired-client',
			{ client_id: 'expired-client', client_name: 'Expired', redirect_uris: [] },
			now - 100
		);
		db.prepare("INSERT INTO entries (id, model, value, expire) VALUES ('broken', 'Client', '{oops', NULL)").run();
		insertLegacyEntry(db, 'array', ['nope']);

		runMigrations(db, adapterMigration001);

		expect(db.prepare('SELECT COUNT(*) AS count FROM clients').pluck().get()).toBe(0);
		expect(db.prepare("SELECT COUNT(*) AS count FROM entries WHERE model = 'Client'").pluck().get()).toBe(0);
	});

	it('falls back to the entry id and defaults when fields are missing', () => {
		const db = new Database(':memory:');
		runMigrations(db, adapterMigration000);

		insertLegacyEntry(db, 'fallback-id', {});

		runMigrations(db, adapterMigration001);

		expect(getClientRow(db, 'fallback-id')).toMatchObject({
			client_id: 'fallback-id',
			client_name: 'fallback-id',
			token_endpoint_auth_method: 'none',
			grant_types: JSON.stringify(['authorization_code']),
			response_types: JSON.stringify(['code']),
			redirect_uris: JSON.stringify([]),
			advanced: JSON.stringify({}),
			hidden: 0,
		});
	});
});
