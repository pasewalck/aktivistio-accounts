import { doMigrations, initDatabase } from '../helpers/database.js';
import env from '../helpers/env.js';
import userdataMigration000 from '../migrations/userdata/userdata.migration.000.js';
import userdataMigration001 from '../migrations/userdata/userdata.migration.001.js';
import userdataMigration002 from '../migrations/userdata/userdata.migration.002.js';
import userdataMigration003 from '../migrations/userdata/userdata.migration.003.js';
import userdataMigration004 from '../migrations/userdata/userdata.migration.004.js';
import { Account } from '../models/accounts.js';
import { Invite } from '../models/invite.js';
import { AuditActionType } from '../models/audit-action-types.js';

const databaseName = 'data';
const { db, isDbInit } = initDatabase(databaseName, env.DATABASE_ENCRYPTION.KEYS.DATA);
doMigrations(db, [
	userdataMigration000,
	userdataMigration001,
	userdataMigration002,
	userdataMigration003,
	userdataMigration004,
]);

const mapAuditLogRow = (log) => ({
	time: log.time,
	count: log.count,
	actionType: AuditActionType.byId(log.actionTypeId),
	accountId: log.accountId,
	targetType: log.targetType,
	targetId: log.targetId,
	targetName: log.targetName,
});

const mapSystemAuditLogRow = (log) => ({
	...mapAuditLogRow(log),
	sourceUsername: log.sourceUsername,
});

const SYSTEM_AUDIT_LOG_FILTER = `
	target_type IN ('service', 'invite', 'keyslot', 'system')
	OR (target_type = 'account' AND target_id IS NOT NULL AND target_id != account_id)
`;

export default {
	databaseName,
	/**
	 * @description Retrieves invites with flexible filtering options.
	 * @param {Object} options - Filter options
	 * @param {String} [options.accountId] - Filter by specific account ID (gets personal invites)
	 * @param {Boolean} [options.includeExclusiveLocked=false] - Include (only) locked invites (valid but not yet active)
	 * @param {Boolean} [options.includeExclusiveSystem=false] - Include (only) system invites
	 * @param {Boolean} [options.includeExpired=false] - Include expired invites
	 * @param {Boolean} [options.includeConsumed=false] - Include fully consumed invites
	 * @returns {Array<Invite>} - An array of Invite objects matching the filters
	 */
	getInvites: (options = {}) => {
		const {
			accountId = null,
			includeExclusiveLocked = false,
			includeExclusiveSystem = false,
			includeExpired = false,
			includeConsumed = false,
		} = options;

		let sql = `
            SELECT invites.validation_date as createDate,
                   invites.code,
                   invites.uses,
                   invites.max_uses as maxUses,
                   invites.last_use as lastUse,
                   invites.expire_date as expireDate,
                   invites.label,
                   invites.system_invite as systemInvite,
                   invites.validation_date,
                   accounts.id as accountId,
                   accounts.username,
                   accounts.role_id as roleId,
                   accounts.is_active as isActive,
                   accounts.last_login as lastLogin
            FROM invites
            LEFT JOIN account_invites ON invites.code = account_invites.code
            LEFT JOIN accounts ON accounts.id = account_invites.id
            WHERE 1=1
        `;

		if (!includeConsumed) {
			sql += ` AND invites.uses < invites.max_uses`;
		}

		if (!includeExclusiveSystem) {
			sql += ` AND invites.system_invite = 0`;
		} else {
			sql += ` AND invites.system_invite = 1`;
		}

		if (accountId) {
			sql += ` AND account_invites.id = ?`;
		}

		if (!includeExclusiveLocked) {
			sql += ` AND strftime('%s','now') >= invites.validation_date`;
		} else {
			sql += ` AND strftime('%s','now') < invites.validation_date`;
		}

		if (!includeExpired) {
			sql += ` AND (invites.expire_date IS NULL OR strftime('%s','now') <= invites.expire_date)`;
		}

		sql += ` ORDER BY invites.validation_date DESC`;

		const params = accountId ? [accountId] : [];
		const invites = db.prepare(sql).all(...params);

		return invites.map((invite) => {
			return new Invite(
				invite.code,
				invite.createDate,
				invite.uses,
				invite.maxUses,
				invite.expireDate,
				invite.lastUse,
				invite.accountId
					? new Account(invite.accountId, invite.username, invite.roleId, invite.isActive, invite.lastLogin)
					: null,
				invite.systemInvite === 1,
				invite.label
			);
		});
	},

	/**
	 * @description Find a single invite and retrieve all information.
	 * @param {String} code - The invite code to find.
	 * @param {{includeConsumed?: Boolean}} [options] - Optional lookup options.
	 * @returns {Invite|null} - An invite object or null.
	 */
	getInvite: (code, options = {}) => {
		const { includeConsumed = false } = options;
		let sql = `
            SELECT invites.validation_date as createDate,
                   invites.code,
                   invites.uses,
                   invites.max_uses as maxUses,
                   invites.last_use as lastUse,
                   invites.expire_date as expireDate,
                   invites.label,
                   invites.system_invite as systemInvite,
                   invites.validation_date,
                   accounts.id as accountId,
                   accounts.username,
                   accounts.role_id as roleId,
                   accounts.is_active as isActive,
                   accounts.last_login as lastLogin
            FROM invites
            LEFT JOIN account_invites ON invites.code = account_invites.code
            LEFT JOIN accounts ON accounts.id = account_invites.id
            WHERE invites.code = ?
        `;
		if (!includeConsumed) {
			sql += ` AND invites.uses < invites.max_uses`;
		}
		const invite = db.prepare(sql).get(code);

		if (!invite) return null;

		return new Invite(
			invite.code,
			invite.createDate,
			invite.uses,
			invite.maxUses,
			invite.expireDate,
			invite.lastUse,
			invite.accountId
				? new Account(invite.accountId, invite.username, invite.roleId, invite.isActive, invite.lastLogin)
				: null,
			invite.systemInvite === 1,
			invite.label
		);
	},

	/**
	 * @description Inserts a new entry into the audit log.
	 * @param {String} accountId - The ID of the source account.
	 * @param {AuditActionType} actionType - The type of action.
	 * @param {String} targetType - The type of target (account, service, invite, keyslot).
	 * @param {String|null} targetId - The target identifier.
	 * @param {String|null} targetName - A snapshot of the target name.
	 */
	insertAuditLogEntry: (accountId, actionType, targetType, targetId, targetName) => {
		return db
			.prepare(
				`
            INSERT INTO audit_log (
                account_id, target_type, target_id, target_name, action_type_id, start_time, end_time
            )
            VALUES (?, ?, ?, ?, ?, strftime('%s','now'), strftime('%s','now'))
        `
			)
			.run(accountId, targetType, targetId, targetName ?? null, actionType.id);
	},

	/**
	 * @description Saves a token with its associated metadata and expiration time
	 * @param {ActionTokenTypes} tokenType - The type of action token (e.g., password reset)
	 * @param {string} token - The unique token value to be saved
	 * @param {number} expiresAt - Unix timestamp indicating when the token expires
	 * @param {Object} payload - Additional JSON-serializable data associated with the token
	 * @returns {Object} - Database insertion result
	 */
	insertActionToken: (tokenType, token, expiresAt, payload) => {
		return db
			.prepare(
				`
            INSERT INTO action_tokens (token_type, token, expires_at, payload)
            VALUES (?, ?, ?, ?)
        `
			)
			.run(tokenType, token, expiresAt, JSON.stringify(payload));
	},

	/**
	 * @description Removes a token entry based on its type and value
	 * @param {ActionTokenTypes} tokenType - The type of action token to delete
	 * @param {string} token - The specific token value to be deleted
	 * @returns {Object} - Database deletion result
	 */
	deleteActionTokenEntry: (tokenType, token) => {
		return db
			.prepare(
				`
            DELETE FROM action_tokens WHERE token_type = ? AND token = ?
        `
			)
			.run(tokenType, token);
	},

	/**
	 * @description Fetches a token entry that matches the type and value and is not expired
	 * @param {ActionTokenTypes} tokenType - The type of action token to retrieve
	 * @param {string} token - The specific token value to search for
	 * @returns {Object|null} - Returns the token entry with parsed payload, or null if not found
	 */
	getActionTokenEntry: (tokenType, token) => {
		const entry = db
			.prepare(
				`
            SELECT token,token_type as tokenType,expires_at as expiresAt,payload FROM action_tokens
            WHERE token_type = ? AND token = ? AND expires_at > strftime('%s','now')
        `
			)
			.get(tokenType, token);
		if (entry) entry.payload = JSON.parse(entry.payload);
		return entry;
	},

	/**
	 * @description Increments the count for a specific audit log entry based on action type, source and target.
	 * @param {String} accountId - The ID of the source account.
	 * @param {AuditActionType} actionType - The type of action.
	 * @param {String} targetType - The type of target.
	 * @param {String|null} targetId - The target identifier.
	 * @param {String|null} targetName - A snapshot of the target name.
	 * @returns {Boolean} - Returns true if the count was incremented, false if no entry was found.
	 */
	incrementAuditLogCountTimeBased: (accountId, actionType, targetType, targetId, targetName) => {
		const result = db
			.prepare(
				`
            UPDATE audit_log
            SET count = count + 1, end_time = strftime('%s','now'), target_name = COALESCE(target_name, ?)
            WHERE action_type_id = ? AND account_id = ? AND target_type = ? AND target_id IS ?
              AND start_time >= strftime('%s', 'now', '-15 minutes')
        `
			)
			.run(targetName ?? null, actionType.id, accountId, targetType, targetId);

		return result.changes > 0;
	},

	/**
	 * @description Deletes entries from the audit log based on action type, source and target.
	 * @param {String} accountId - The ID of the source account.
	 * @param {AuditActionType} actionType - The type of action.
	 * @param {String} targetType - The type of target.
	 * @param {String|null} targetId - The target identifier.
	 * @returns {Boolean} - Returns true if entries were deleted, false if no entries were found.
	 */
	deleteAuditLogEntriesTimeBased: (accountId, actionType, targetType, targetId) => {
		const result = db
			.prepare(
				`
            DELETE FROM audit_log
            WHERE action_type_id = ? AND account_id = ? AND target_type = ? AND target_id IS ?
              AND start_time >= strftime('%s', 'now', '-15 minutes')
        `
			)
			.run(actionType.id, accountId, targetType, targetId);

		return result.changes > 0;
	},

	/**
	 * @description Deletes an entry from the audit log by ID.
	 * @param {Number} id - The ID of the audit log entry to delete.
	 */
	deleteAuditLogEntry: (id) => {
		return db
			.prepare(
				`
            DELETE FROM audit_log WHERE id = ?
        `
			)
			.run(id);
	},

	/**
	 * @description Retrieves the full audit log targeting a specific account, filtered by time.
	 * @param {String} accountId - The ID of the target account.
	 * @param {Number|null} since - Filter event by time.
	 * @returns {Array<Object>} - An array of objects representing audit log entries.
	 */
	getFullAuditLog: (accountId, since) => {
		const auditLogs = db
			.prepare(
				`
            SELECT end_time as time,count,action_type_id as actionTypeId, account_id as accountId,
                   target_type as targetType,target_id as targetId,target_name as targetName
            FROM audit_log
            WHERE target_type = 'account' AND target_id = ? AND end_time >= ?
        `
			)
			.all(accountId, since ? since : 0);

		return auditLogs.map(mapAuditLogRow);
	},

	/**
	 * @description Retrieves a paginated audit log targeting a specific account.
	 * @param {String} accountId - The ID of the target account.
	 * @param {Number} page - The requested page number.
	 * @param {Number} limit - The maximum number of entries per page.
	 * @returns {{entries: Array<Object>, totalEntries: Number, page: Number}} - Paginated audit log page.
	 */
	getAuditLogPage: (accountId, page = 1, limit = 10) => {
		const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 1000);
		const requestedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
		const totalEntries = db
			.prepare(
				`
            SELECT COUNT(*) as total FROM audit_log
            WHERE target_type = 'account' AND target_id = ?
        `
			)
			.get(accountId).total;
		const totalPages = Math.ceil(totalEntries / safeLimit);
		const currentPage = Math.min(requestedPage, Math.max(totalPages, 1));
		const offset = (currentPage - 1) * safeLimit;
		const auditLogs = db
			.prepare(
				`
            SELECT end_time as time,count,action_type_id as actionTypeId, account_id as accountId,
                   target_type as targetType,target_id as targetId,target_name as targetName
            FROM audit_log
            WHERE target_type = 'account' AND target_id = ?
            ORDER BY end_time DESC, id DESC
            LIMIT ? OFFSET ?
        `
			)
			.all(accountId, safeLimit, offset);

		return {
			entries: auditLogs.map(mapAuditLogRow),
			totalEntries,
			page: currentPage,
		};
	},

	/**
	 * @description Retrieves the audit log targeting a specific account, filtered by time and actionType.
	 * @param {String} accountId - The ID of the target account.
	 * @param {AuditActionType} actionType - The type of action.
	 * @param {Number|null} since - Filter event by time.
	 * @returns {Array<Object>} - An array of objects representing audit log entries.
	 */
	getAuditLog: (accountId, actionType, since) => {
		const auditLogs = db
			.prepare(
				`
            SELECT end_time as time,count,action_type_id as actionTypeId, account_id as accountId,
                   target_type as targetType,target_id as targetId,target_name as targetName
            FROM audit_log
            WHERE target_type = 'account' AND target_id = ? AND action_type_id = ? AND end_time >= ?
        `
			)
			.all(accountId, actionType.id, since ? since : 0);

		return auditLogs.map(mapAuditLogRow);
	},

	/**
	 * @description Sums up all counts of audit log entries targeting a specific account, filtered by time and actionType.
	 * @param {String} accountId - The ID of the target account.
	 * @param {AuditActionType} actionType - The type of action.
	 * @param {Number|null} since - Filter event by time.
	 * @returns {Number} - The sum of counts of audit log entries.
	 */
	sumAuditLogCounts: (accountId, actionType, since) => {
		const result = db
			.prepare(
				`
            SELECT SUM(count) as totalCount FROM audit_log
            WHERE target_type = 'account' AND target_id = ? AND action_type_id = ? AND end_time >= ?
        `
			)
			.get(accountId, actionType.id, since ? since : 0);
		return result.totalCount || 0;
	},

	/**
	 * @description Retrieves the full system audit log since a given time.
	 * System entries are service, invite, keyslot and legacy system actions plus cross-account actions.
	 * @param {Number|null} since - Filter event by time.
	 * @returns {Array<Object>} - An array of objects representing system audit log entries.
	 */
	getSystemFullAuditLog: (since) => {
		const auditLogs = db
			.prepare(
				`
            SELECT end_time as time,count,action_type_id as actionTypeId, account_id as accountId,
                   target_type as targetType,target_id as targetId,target_name as targetName, accounts.username as sourceUsername
            FROM audit_log
            LEFT JOIN accounts ON accounts.id = audit_log.account_id
            WHERE (${SYSTEM_AUDIT_LOG_FILTER}) AND end_time >= ?
        `
			)
			.all(since ? since : 0);

		return auditLogs.map(mapSystemAuditLogRow);
	},

	/**
	 * @description Retrieves a paginated system audit log.
	 * System entries are service, invite, keyslot and legacy system actions plus cross-account actions.
	 * @param {Number} page - The requested page number.
	 * @param {Number} limit - The maximum number of entries per page.
	 * @returns {{entries: Array<Object>, totalEntries: Number, page: Number}} - Paginated system audit log page.
	 */
	getSystemAuditLogPage: (page = 1, limit = 10) => {
		const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 1000);
		const requestedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
		const totalEntries = db
			.prepare(
				`
            SELECT COUNT(*) as total FROM audit_log
            WHERE ${SYSTEM_AUDIT_LOG_FILTER}
        `
			)
			.get().total;
		const totalPages = Math.ceil(totalEntries / safeLimit);
		const currentPage = Math.min(requestedPage, Math.max(totalPages, 1));
		const offset = (currentPage - 1) * safeLimit;
		const auditLogs = db
			.prepare(
				`
            SELECT end_time as time,count,action_type_id as actionTypeId, account_id as accountId,
                   target_type as targetType,target_id as targetId,target_name as targetName, accounts.username as sourceUsername
            FROM audit_log
            LEFT JOIN accounts ON accounts.id = audit_log.account_id
            WHERE ${SYSTEM_AUDIT_LOG_FILTER}
            ORDER BY end_time DESC, audit_log.id DESC
            LIMIT ? OFFSET ?
        `
			)
			.all(safeLimit, offset);

		return {
			entries: auditLogs.map(mapSystemAuditLogRow),
			totalEntries,
			page: currentPage,
		};
	},

	/**
	 * @description Finds an account by its username.
	 * @param {String} username - The username of the account.
	 * @returns {Account|null} - The account object if found, otherwise null.
	 */
	getAccountWithUsername: (username) => {
		let result = db
			.prepare(
				'SELECT id, username, role_id as role, is_active as isActive, last_login as lastLogin FROM accounts WHERE username = ?'
			)
			.get(username);
		return result
			? new Account(result.id, result.username, result.role, result.isActive == 1, result.lastLogin)
			: null;
	},

	/**
	 * @description Finds an account by its ID.
	 * @param {String} id - The ID of the account.
	 * @returns {Account|null} - The account object if found, otherwise null.
	 */
	getAccountWithId: (id) => {
		let result = db
			.prepare(
				'SELECT id, username, role_id as role, is_active as isActive, last_login as lastLogin FROM accounts WHERE id = ?'
			)
			.get(id);
		return result
			? new Account(result.id, result.username, result.role, result.isActive == 1, result.lastLogin)
			: null;
	},

	/**
	 * @description Retrieves the password hash for an account by username.
	 * @param {String} username - The username of the account.
	 * @returns {String|null} - The password hash if found, otherwise null.
	 */
	getAccountPasswordHashWithUsername: (username) => {
		return db
			.prepare('SELECT password_hash as passwordHash FROM accounts WHERE username = ?')
			.pluck()
			.get(username);
	},

	/**
	 * @description Retrieves the password hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @returns {String|null} - The password hash if found, otherwise null.
	 */
	getAccountPasswordHashWithId: (id) => {
		return db.prepare('SELECT password_hash as passwordHash FROM accounts WHERE id = ?').pluck().get(id);
	},

	/**
	 * @description Retrieves the two-factor authentication secret for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @returns {String|null} - The two-factor secret if found, otherwise null.
	 */
	getAccountTwoFactorSecretWithId: (id) => {
		return db.prepare('SELECT two_factor_secret as secret FROM accounts WHERE id = ?').pluck().get(id);
	},

	/**
	 * @description Deletes an account by ID. Audit log entries are retained so that
	 * both source and target history remains available after account deletion.
	 * @param {String} id - The ID of the account to be deleted.
	 */
	deleteAccountById: (id) => {
		db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
	},

	/**
	 * @description Creates a new user account with the specified details.
	 * @param {String} id - The ID of the new account.
	 * @param {String} username - The username for the new account.
	 * @param {number} role - The role ID associated with the new account.
	 * @param {boolean} [isActive] - Whether or not an account is active
	 * @returns {Account} - The newly created account object.
	 */
	createAccount: (id, username, role, isActive = true) => {
		db.prepare('INSERT INTO accounts (id, username, role_id, is_active) VALUES (?, ?, ?, ?)').run(
			id,
			username,
			role,
			isActive ? 1 : 0
		);
	},

	/**
	 * @description Get account recovery entries as JSON
	 * @param {string} id - The ID of the account.
	 * @returns {JSON} - JSON contsining token and email hashes/null values
	 */
	getAccountRecoveryById: (id) => {
		return db
			.prepare('SELECT recovery_email_hash as email,recovery_token_hash as token FROM accounts WHERE id = ?')
			.get(id);
	},

	/**
	 * @description Get accounts last login day (null if never logged in)
	 * @param {string} id - The ID of the account.
	 * @returns {number|null} - Integer date (YYYYMMDD) or null for no data
	 */
	getAccountLastLoginById: (id) => {
		return db.prepare('SELECT last_login as lastLogin FROM accounts WHERE id = ?').pluck().get(id) ?? null;
	},

	/**
	 * @description Retrieves the recovery email hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @returns {String|null} - The recovery email hash if found, otherwise null.
	 */
	getAccountRecoveryEmailHashById: (id) => {
		return db.prepare('SELECT recovery_email_hash FROM accounts WHERE id = ?').pluck().get(id);
	},

	/**
	 * @description Retrieves the recovery token hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @returns {String|null} - The recovery token hash if found, otherwise null.
	 */
	getAccountRecoveryTokenHashById: (id) => {
		return db.prepare('SELECT recovery_token_hash FROM accounts WHERE id = ?').pluck().get(id);
	},

	/**
	 * @description Sets the last login day of account to the current local date (YYYYMMDD).
	 * @param {String} id - The ID of the account.
	 */
	setAccountLastLogin: (id) => {
		db.prepare(
			"UPDATE accounts SET last_login = CAST(strftime('%Y%m%d','now','localtime') AS INTEGER) WHERE id = ?"
		).run(id);
	},

	/**
	 * @description Sets the recovery email hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {String|undefined} emailHash - The new recovery email hash to set.
	 */
	setAccountRecoveryEmailHashById: (id, emailHash) => {
		db.prepare('UPDATE accounts SET recovery_email_hash = ? WHERE id = ?').run(emailHash, id);
	},

	/**
	 * @description Sets the recovery token hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {String|undefined} tokenHash - The new recovery token hash to set.
	 */
	setAccountRecoveryTokenHashById: (id, tokenHash) => {
		db.prepare('UPDATE accounts SET recovery_token_hash = ? WHERE id = ?').run(tokenHash, id);
	},

	/**
	 * @description Sets the two-factor authentication secret for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {String|undefined} secret - The new two-factor authentication secret to set.
	 */
	setAccountTwoFactorAuthSecretById: (id, secret) => {
		db.prepare('UPDATE accounts SET two_factor_secret = ? WHERE id = ?').run(secret, id);
	},

	/**
	 * @description Sets the password hash for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {String} passwordHash - The new password hash to set.
	 */
	setAccountPasswordHashById: (id, passwordHash) => {
		db.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?').run(passwordHash, id);
	},

	/**
	 * @description Sets the username for an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {String} username - The new username to set.
	 */
	setAccountUsernameById: (id, username) => {
		db.prepare('UPDATE accounts SET username = ? WHERE id = ?').run(username, id);
	},

	/**
	 * @description Updates the role of an account by ID.
	 * @param {String} id - The ID of the account.
	 * @param {number} role - The new role ID to set.
	 */
	setAccountRoleById: (id, role) => {
		db.prepare('UPDATE accounts SET role_id = ? WHERE id = ?').run(role, id);
	},

	/**
	 * @description Retrieves all accounts from the database.
	 * @returns {Array<Object>} - An array of account objects containing ID, username, and role.
	 */
	getAllAccounts: () => {
		return db
			.prepare(
				'SELECT id, username, role_id as role, is_active as isActive, last_login as lastLogin FROM accounts'
			)
			.all()
			.map(
				(result) => new Account(result.id, result.username, result.role, result.isActive == 1, result.lastLogin)
			);
	},

	/**
	 * @description Retrieves all accounts from the database.
	 * @param {number} role - The role ID to look for.
	 * @returns {Array<Object>} - An array of account objects containing ID, username, and role.
	 */
	getAllAccountsOfRole: (role) => {
		return db
			.prepare(
				'SELECT id, username, role_id as role, is_active as isActive, last_login as lastLogin FROM accounts WHERE role_id = ?'
			)
			.all(role)
			.map(
				(result) => new Account(result.id, result.username, result.role, result.isActive == 1, result.lastLogin)
			);
	},

	/**
	 * @description Consumes a user invite by incrementing its usage count. Once the usage count reaches max_uses, the invite is deleted from the database.
	 * @param {String} code - The invite code to consume.
	 */
	consumeInviteCode: (code) => {
		db.prepare("UPDATE invites SET uses = uses + 1, last_use = strftime('%s', 'now') WHERE code = ?").run(code);
		db.prepare('DELETE FROM invites WHERE code = ? AND uses >= max_uses').run(code);
	},

	/**
	 * @description Checks if an invite code is valid based on its validation and expiration dates.
	 * @param {String} code - The invite code to check.
	 * @returns {boolean} - True if the invite code is valid, otherwise false.
	 */
	checkIfInviteCodeIsValid: (code) => {
		return (
			db
				.prepare(
					`
            SELECT code
            FROM invites
            WHERE code = ?
              AND strftime('%s','now') >= invites.validation_date
              AND (invites.expire_date IS NULL OR strftime('%s','now') <= invites.expire_date)
			  AND (invites.uses < invites.max_uses)
        `
				)
				.pluck()
				.get(code) != null
		);
	},

	/**
	 * @description Removes an invite code from the database.
	 * @param {String} code - The invite code to remove.
	 */
	removeInviteCode: (code) => {
		db.prepare('DELETE FROM invites WHERE code = ?').run(code);
	},

	/**
	 * @description Generates a new invite code with specified parameters and adds it to the database.
	 * @param {String} code - The invite code to add.
	 * @param {number} maxUses - The maximum number of times the invite can be used.
	 * @param {number} validationDateSeconds - The number of seconds until the invite is valid.
	 * @param {number} expireDateSeconds - The number of seconds until the invite expires (optional).
	 * @param {boolean} systemInvite - Whether this is a system invite (optional, defaults to false).
	 * @param {string|null} label - Optional label for the invite.
	 * @returns {String} - The invite code that was added.
	 */
	addInviteCode: (
		code,
		maxUses = 1,
		validationDateSeconds = Date.now() / 1000,
		expireDateSeconds = null,
		systemInvite = false,
		label = null
	) => {
		db.prepare(
			`
            INSERT INTO invites (code, max_uses, validation_date, expire_date, system_invite, label)
            VALUES (?, ?, strftime('%s','now') + ?, ?, ?, ?)
        `
		).run(code, maxUses, validationDateSeconds, expireDateSeconds, systemInvite ? 1 : 0, label);
	},

	/**
	 * @description Links an invite code to a user account by ID.
	 * @param {String} code - The invite code to link.
	 * @param {String} userId - The ID of the user account to link the invite to.
	 */
	linkInviteCodeToAccountById: (code, userId) => {
		db.prepare('INSERT INTO account_invites (code, id) VALUES (?, ?)').run(code, userId);
	},

	/**
	 * @description Retrieves an invite code linked to a given email fingerprint.
	 * @param {Blob} emailFingerprint - The fingerprint of the email to check.
	 * @returns {String|null} - The invite code if found, otherwise null.
	 */
	getInviteCodeEntryByLinkedEmail: (emailFingerprint) => {
		return db.prepare('SELECT code FROM email_invite_requests WHERE email_fingerprint = ?').get(emailFingerprint);
	},

	/**
	 * @description Links an invite code to a given email fingerprint.
	 * @param {String} inviteCode - The invite code to link.
	 * @param {String} emailFingerprint - The fingerprint of the email to link the invite to.
	 */
	linkInviteCodeToEmail: (inviteCode, emailFingerprint) => {
		db.prepare('INSERT INTO email_invite_requests (email_fingerprint, code) VALUES (?, ?)').run(
			emailFingerprint,
			inviteCode
		);
	},

	isDbInit: isDbInit,
};

function regularCleanup() {
	const now = Math.floor(Date.now() / 1000); // Current timestamp in seconds

	// Clean up expired action tokens
	db.prepare(
		`
        DELETE FROM action_tokens
        WHERE expires_at < ?
    `
	).run(now);

	// Clean up expired invites
	db.prepare(
		`
        DELETE FROM invites
        WHERE expire_date IS NOT NULL AND expire_date < ?
    `
	).run(now);

	// Clean up fully consumed invites
	db.prepare(
		`
        DELETE FROM invites
        WHERE uses >= max_uses
    `
	).run();

	// Clean up unused or expired email invite requests
	db.prepare(
		`
        DELETE FROM email_invite_requests
        WHERE code IS NULL OR code NOT IN (
            SELECT code FROM invites
            WHERE expire_date IS NULL OR expire_date > ?
        )
    `
	).run(now);

	// Optional: Clean up account invites associated with expired invites
	db.prepare(
		`
        DELETE FROM account_invites
        WHERE code NOT IN (
            SELECT code FROM invites
            WHERE expire_date IS NULL OR expire_date > ?
        )
    `
	).run(now);

	// Clean up old audit log entries when enabled
	if (env.AUDIT_LOG.DO_CLEANUP) {
		db.prepare(
			`
        DELETE FROM audit_log
        WHERE end_time < ?
    `
		).run(now - env.AUDIT_LOG.RETENTION_DAYS * 24 * 60 * 60);
	}
}

setInterval(regularCleanup, 1000 * 60 * 60); // Every hour
