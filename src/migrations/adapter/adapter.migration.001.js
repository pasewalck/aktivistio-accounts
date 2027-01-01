import MigrationVersion from '../../models/migration-version.js';
import Migration from '../../models/migration.js';

const MANAGED_LEGACY_FIELDS = new Set([
	'client_id',
	'client_name',
	'client_secret',
	'client_secret_expires_at',
	'application_type',
	'token_endpoint_auth_method',
	'grant_types',
	'response_types',
	'redirect_uris',
	'post_logout_redirect_uris',
	'client_uri',
	'initiate_login_uri',
	'logo_uri',
	'hidden',
]);

export default new MigrationVersion(1, [
	new Migration((db) => {
		db.exec(`
			CREATE TABLE IF NOT EXISTS clients (
				client_id TEXT PRIMARY KEY,
				client_name TEXT NOT NULL,
				client_secret TEXT,
				client_secret_expires_at INTEGER,
				application_type TEXT NOT NULL DEFAULT 'web',
				token_endpoint_auth_method TEXT NOT NULL DEFAULT 'client_secret_basic',
				grant_types TEXT NOT NULL,
				response_types TEXT NOT NULL,
				redirect_uris TEXT NOT NULL,
				post_logout_redirect_uris TEXT,
				client_uri TEXT,
				initiate_login_uri TEXT,
				logo_uri TEXT,
				advanced TEXT NOT NULL DEFAULT '{}',
				hidden INTEGER NOT NULL DEFAULT 0,
				created_at INTEGER NOT NULL,
				updated_at INTEGER NOT NULL
			);
		`);
	}),
	new Migration((db) => {
		const now = Math.floor(Date.now() / 1000);
		const rows = db
			.prepare("SELECT id, value FROM entries WHERE model = 'Client' AND (expire IS NULL OR expire >= ?)")
			.all(now);
		const insert = db.prepare(`
			INSERT OR REPLACE INTO clients (
				client_id, client_name, client_secret, client_secret_expires_at,
				application_type, token_endpoint_auth_method, grant_types, response_types,
				redirect_uris, post_logout_redirect_uris, client_uri, initiate_login_uri,
				logo_uri, advanced, hidden, created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`);

		const migrate = db.transaction(() => {
			for (const row of rows) {
				let payload;
				try {
					payload = JSON.parse(row.value);
				} catch {
					continue;
				}
				if (!payload || typeof payload !== 'object' || Array.isArray(payload)) continue;

				const clientId =
					typeof payload.client_id === 'string' && payload.client_id.trim()
						? payload.client_id.trim()
						: row.id;
				const advanced = {};
				for (const key of Object.keys(payload)) {
					if (!MANAGED_LEGACY_FIELDS.has(key)) advanced[key] = payload[key];
				}

				const clientSecret = typeof payload.client_secret === 'string' ? payload.client_secret : null;
				const arrayOr = (value, fallback) => JSON.stringify(Array.isArray(value) ? value : fallback);

				insert.run(
					clientId,
					typeof payload.client_name === 'string' ? payload.client_name : clientId,
					clientSecret,
					Number.isSafeInteger(payload.client_secret_expires_at) ? payload.client_secret_expires_at : null,
					typeof payload.application_type === 'string' ? payload.application_type : 'web',
					typeof payload.token_endpoint_auth_method === 'string'
						? payload.token_endpoint_auth_method
						: clientSecret
							? 'client_secret_basic'
							: 'none',
					arrayOr(payload.grant_types, ['authorization_code']),
					arrayOr(payload.response_types, ['code']),
					arrayOr(payload.redirect_uris, []),
					Array.isArray(payload.post_logout_redirect_uris)
						? JSON.stringify(payload.post_logout_redirect_uris)
						: null,
					typeof payload.client_uri === 'string' ? payload.client_uri : null,
					typeof payload.initiate_login_uri === 'string' ? payload.initiate_login_uri : null,
					typeof payload.logo_uri === 'string' ? payload.logo_uri : null,
					JSON.stringify(advanced),
					payload.hidden ? 1 : 0,
					now,
					now
				);
			}

			db.prepare("DELETE FROM entries WHERE model = 'Client'").run();
		});

		migrate();
	}),
]);
