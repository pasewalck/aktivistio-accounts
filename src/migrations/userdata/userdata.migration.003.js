import MigrationVersion from '../../models/migration-version.js';
import Migration from '../../models/migration.js';

export default new MigrationVersion(3, [
	new Migration((db) => {
		// Reduce existing last_login timestamps to day precision as YYYYMMDD integers
		db.exec(`
			UPDATE accounts
			SET last_login = CAST(strftime('%Y%m%d', last_login, 'unixepoch', 'localtime') AS INTEGER)
			WHERE last_login IS NOT NULL AND last_login > 0;
		`);
	}),
]);
