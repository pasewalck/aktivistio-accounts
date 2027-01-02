import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3-multiple-ciphers';
import userdataMigration000 from '../../../src/migrations/userdata/userdata.migration.000.js';
import userdataMigration003 from '../../../src/migrations/userdata/userdata.migration.003.js';

const runMigration = (db, migrationVersion) => {
	migrationVersion.migrations.forEach((migration) => migration.up(db));
};

describe('userdata.migration.003', () => {
	it('reduces positive last_login timestamps to YYYYMMDD without touching zero or null', () => {
		const db = new Database(':memory:');
		runMigration(db, userdataMigration000);

		db.prepare(
			"INSERT INTO accounts (id, username, role_id, last_login) VALUES ('u1', 'alice', 0, 0), ('u2', 'bob', 0, NULL), ('u3', 'carol', 0, 1700000000)"
		).run();

		runMigration(db, userdataMigration003);

		const rows = db.prepare('SELECT id, last_login FROM accounts ORDER BY id').all();
		expect(rows).toEqual([
			{ id: 'u1', last_login: 0 },
			{ id: 'u2', last_login: null },
			{ id: 'u3', last_login: expect.any(Number) },
		]);
		expect(rows[2].last_login).toBeGreaterThan(20000000);
	});
});
