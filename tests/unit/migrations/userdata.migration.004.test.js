import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3-multiple-ciphers';
import userdataMigration000 from '../../../src/migrations/userdata/userdata.migration.000.js';
import userdataMigration001 from '../../../src/migrations/userdata/userdata.migration.001.js';
import userdataMigration002 from '../../../src/migrations/userdata/userdata.migration.002.js';
import userdataMigration003 from '../../../src/migrations/userdata/userdata.migration.003.js';
import userdataMigration004 from '../../../src/migrations/userdata/userdata.migration.004.js';

const runMigrations = (db, migrationVersion) => {
	migrationVersion.migrations.forEach((migration) => migration.up(db));
};

const insertAuditLog = (db, accountId, actionTypeId, count = 1) =>
	db
		.prepare(
			'INSERT INTO audit_log (account_id, action_type_id, start_time, end_time, count) VALUES (?, ?, ?, ?, ?)'
		)
		.run(accountId, actionTypeId, 100, 100, count);

describe('userdata.migration.004', () => {
	it('adds target columns, backfills account names and removes the account cascade', () => {
		const db = new Database(':memory:');
		db.pragma('foreign_keys = ON');
		for (const migration of [
			userdataMigration000,
			userdataMigration001,
			userdataMigration002,
			userdataMigration003,
		]) {
			runMigrations(db, migration);
		}

		db.prepare("INSERT INTO accounts (id, username, role_id) VALUES ('u1', 'alice', 0)").run();
		insertAuditLog(db, 'u1', 1);
		insertAuditLog(db, 'u1', 19, 2);

		runMigrations(db, userdataMigration004);

		const rows = db.prepare('SELECT * FROM audit_log ORDER BY id').all();
		expect(rows).toEqual([
			expect.objectContaining({
				account_id: 'u1',
				target_type: 'account',
				target_id: 'u1',
				target_name: 'alice',
				action_type_id: 1,
				count: 1,
			}),
			expect.objectContaining({
				account_id: 'u1',
				target_type: 'service',
				target_id: null,
				target_name: null,
				action_type_id: 19,
				count: 2,
			}),
		]);

		const indexes = db
			.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'audit_log'")
			.pluck()
			.all();
		expect(indexes).toEqual(expect.arrayContaining(['idx_audit_log_source_time', 'idx_audit_log_target_time']));

		db.prepare("DELETE FROM accounts WHERE id = 'u1'").run();
		expect(db.prepare('SELECT COUNT(*) FROM audit_log').pluck().get()).toBe(2);
	});
});
