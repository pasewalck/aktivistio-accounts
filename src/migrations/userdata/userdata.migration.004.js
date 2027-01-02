import MigrationVersion from '../../models/migration-version.js';
import Migration from '../../models/migration.js';
import { AuditActionType } from '../../models/audit-action-types.js';

const SERVICE_ACTION_TYPE_IDS = [
	AuditActionType.SERVICE_CREATED.id,
	AuditActionType.SERVICE_UPDATED.id,
	AuditActionType.SERVICE_DELETED.id,
	AuditActionType.SERVICE_SECRET_ROTATED.id,
];

export default new MigrationVersion(4, [
	new Migration((db) => {
		const serviceIds = SERVICE_ACTION_TYPE_IDS.join(',');
		db.pragma('foreign_keys = OFF');
		try {
			const migrate = db.transaction(() => {
				db.exec(`
					ALTER TABLE audit_log RENAME TO audit_log_old;

					CREATE TABLE audit_log (
						id INTEGER PRIMARY KEY AUTOINCREMENT,
						account_id TEXT NOT NULL,
						target_type TEXT NOT NULL DEFAULT 'account',
						target_id TEXT,
						target_name TEXT DEFAULT NULL,
						start_time INTEGER NOT NULL,
						end_time INTEGER NOT NULL,
						action_type_id INTEGER NOT NULL,
						count INTEGER NOT NULL DEFAULT 1
					);

					-- Historical service entries predate target tracking, so their
					-- target_id and target_name cannot be recovered and remain NULL.
					INSERT INTO audit_log (
						id, account_id, target_type, target_id, target_name, start_time, end_time, action_type_id, count
					)
					SELECT
						id,
						account_id,
						CASE WHEN action_type_id IN (${serviceIds}) THEN 'service' ELSE 'account' END,
						CASE WHEN action_type_id IN (${serviceIds}) THEN NULL ELSE account_id END,
						CASE
							WHEN action_type_id IN (${serviceIds}) THEN NULL
							ELSE (
								SELECT accounts.username
								FROM accounts
								WHERE accounts.id = audit_log_old.account_id
							)
						END,
						start_time,
						end_time,
						action_type_id,
						count
					FROM audit_log_old;

					DROP TABLE audit_log_old;

					CREATE INDEX idx_audit_log_source_time ON audit_log (account_id, end_time);
					CREATE INDEX idx_audit_log_target_time ON audit_log (target_type, target_id, end_time);
				`);
			});
			migrate();
		} finally {
			db.pragma('foreign_keys = ON');
		}
	}),
]);
