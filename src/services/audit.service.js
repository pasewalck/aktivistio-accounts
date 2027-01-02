import dataDriver from '../drivers/data.driver.js';

/**
 * @description Resolves a username for an account object or ID.
 * @param {Object|String} accountOrId - The account object or ID.
 * @returns {String|null} - The username if found.
 */
function resolveAccountName(accountOrId) {
	if (accountOrId && typeof accountOrId === 'object' && accountOrId.username) return accountOrId.username;
	const id = accountOrId && typeof accountOrId === 'object' ? accountOrId.id : accountOrId;
	if (!id) return null;
	return dataDriver.getAccountWithId(id)?.username ?? null;
}

/**
 * @description Resolves the target type, ID and name for an audit log entry.
 * @param {Object} sourceAccount - The source account object.
 * @param {Object} actionType - The audit action type.
 * @param {String|Object|null} target - Optional explicit target ID or {type, id, name}.
 * @param {String|null} targetName - Optional explicit target name.
 * @returns {{targetType: String, targetId: String|null, targetName: String|null}} - The resolved target.
 */
function resolveTarget(sourceAccount, actionType, target, targetName) {
	const defaultType = actionType.targetType ?? 'account';
	const isExplicitTarget =
		target &&
		typeof target === 'object' &&
		!Array.isArray(target) &&
		(target.id !== undefined || target.type !== undefined);

	if (isExplicitTarget) {
		const targetType = target.type ?? defaultType;
		const targetId = target.id != null ? String(target.id) : null;
		const name =
			targetName ?? target.name ?? (targetType === 'account' && targetId ? resolveAccountName(targetId) : null);
		return { targetType, targetId, targetName: name ?? null };
	}
	if (typeof target === 'string' || typeof target === 'number') {
		const targetId = String(target);
		const name = targetName ?? (defaultType === 'account' ? resolveAccountName(targetId) : null);
		return { targetType: defaultType, targetId, targetName: name ?? null };
	}
	if (defaultType === 'account') {
		return {
			targetType: 'account',
			targetId: sourceAccount.id,
			targetName: targetName ?? resolveAccountName(sourceAccount),
		};
	}
	return { targetType: defaultType, targetId: null, targetName: targetName ?? null };
}

/**
 * @description Appends an audit log entry for a given source account and action type.
 * If the account is null, the function returns early.
 * If an entry for the action type already exists for the same source and target, it increments the count;
 * otherwise, it inserts a new log entry. It also deletes any log entries
 * that match the replaceActionTypes specified in the actionType.
 * @param {Account} account - The source account object containing account details.
 * @param {AuditActionType} actionType - The type of action being logged.
 * @param {String|Object|null} [target] - Optional target ID or {type, id, name}.
 * @param {String|null} [targetName] - Optional target name snapshot.
 */
function appendAuditLog(account, actionType, target = null, targetName = null) {
	if (account == null) return;
	const resolved = resolveTarget(account, actionType, target, targetName);
	if (
		!dataDriver.incrementAuditLogCountTimeBased(
			account.id,
			actionType,
			resolved.targetType,
			resolved.targetId,
			resolved.targetName
		)
	) {
		dataDriver.insertAuditLogEntry(
			account.id,
			actionType,
			resolved.targetType,
			resolved.targetId,
			resolved.targetName
		);
	}
	actionType.replaceActionTypes.forEach((replaceAction) => {
		dataDriver.deleteAuditLogEntriesTimeBased(account.id, replaceAction, resolved.targetType, resolved.targetId);
	});
}

/**
 * @description Retrieves the audit log for a specific target account and action type since a given date.
 * @param {Account} account - The account object containing account details.
 * @param {AuditActionType} actionType - The type of action for which the log is retrieved.
 * @param {Number|null} since - The time in seconds from which to retrieve logs. Null or 0 to receive all logs.
 * @returns {Array<Object>} - An array of audit log entries.
 */
function getAuditLog(account, actionType, since) {
	return dataDriver.getAuditLog(account.id, actionType, since);
}

/**
 * @description Retrieves the full audit log targeting a specific account since a given date.
 * @param {Account} account - The account object containing account details.
 * @param {Number|null} since - The time in seconds from which to retrieve logs. Null or 0 to receive all logs.
 * @returns {Array<Object>} - An array of full audit log entries.
 */
function getFullAuditLog(account, since) {
	return dataDriver.getFullAuditLog(account.id, since);
}

/**
 * @description Retrieves a paginated audit log targeting a specific account.
 * @param {Account} account - The account object containing account details.
 * @param {Number} page - The requested page number.
 * @param {Number} limit - The maximum number of entries per page.
 * @returns {{entries: Array<Object>, totalEntries: Number, page: Number}} - Paginated audit log page.
 */
function getAuditLogPage(account, page, limit) {
	return dataDriver.getAuditLogPage(account.id, page, limit);
}

/**
 * @description Retrieves the total sum of counts of audit log entries targeting a specific account and action type since a given date.
 * @param {Account} account - The account object containing account details.
 * @param {AuditActionType} actionType - The type of action for which the count is retrieved.
 * @param {Number|null} since - The time in seconds from which to sum counts. Null or 0 to sum all counts.
 * @returns {Number} - The total sum of counts of audit log entries.
 */
function getAuditLogCount(account, actionType, since) {
	return dataDriver.sumAuditLogCounts(account.id, actionType, since);
}

/**
 * @description Retrieves the full system audit log since a given date.
 * @param {Number|null} since - The time in seconds from which to retrieve logs.
 * @returns {Array<Object>} - An array of system audit log entries.
 */
function getSystemFullAuditLog(since) {
	return dataDriver.getSystemFullAuditLog(since);
}

/**
 * @description Retrieves a paginated system audit log.
 * @param {Number} page - The requested page number.
 * @param {Number} limit - The maximum number of entries per page.
 * @returns {{entries: Array<Object>, totalEntries: Number, page: Number}} - Paginated system audit log page.
 */
function getSystemAuditLogPage(page, limit) {
	return dataDriver.getSystemAuditLogPage(page, limit);
}

export default {
	appendAuditLog,
	getAuditLog,
	getFullAuditLog,
	getAuditLogPage,
	getAuditLogCount,
	getSystemFullAuditLog,
	getSystemAuditLogPage,
};
