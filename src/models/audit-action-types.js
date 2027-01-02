/**
 * Enum for Audit Action Types.
 *
 * Alert levels:
 * 0 - No data changes (e.g. successful login)
 * 1 - Low-impact data changes without security implications
 * 2 - Data changes with security implications
 * 3 - Deletions
 * 4 - Failed actions
 *
 * @readonly
 * @class
 */
export class AuditActionType {
	static REGISTER = {
		id: 0,
		type: 'REGISTER',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static LOGIN_FAIL = {
		id: 2,
		type: 'LOGIN_FAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static LOGIN_SUCCESS = {
		id: 1,
		type: 'LOGIN_SUCCESS',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.LOGIN_FAIL],
	};

	static LOGIN_2FA_FAIL = {
		id: 3,
		type: 'LOGIN_2FA_FAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_STARTED = {
		id: 4,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_STARTED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN = {
		id: 5,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_EMAIL = {
		id: 6,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_EMAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_COMPLETE = {
		id: 7,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_COMPLETE',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED,
		],
	};

	static PASSWORD_RECOVERY_WITH_TOKEN_STARTED = {
		id: 8,
		type: 'PASSWORD_RECOVERY_WITH_TOKEN_STARTED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED = {
		id: 9,
		type: 'PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL = {
		id: 10,
		type: 'PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_TOKEN_COMPLETE = {
		id: 11,
		type: 'PASSWORD_RECOVERY_WITH_TOKEN_COMPLETE',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_STARTED,
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL,
		],
	};

	static PASSWORD_RECOVERY_GRANTED_BY_ADMIN_COMPLETE = {
		id: 12,
		type: 'PASSWORD_RECOVERY_GRANTED_BY_ADMIN_COMPLETE',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED],
	};

	static TWO_FACTOR_AUTH_ENABLED = {
		id: 13,
		type: 'TWO_FACTOR_AUTH_ENABLED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED,
		],
	};

	static TWO_FACTOR_AUTH_DISABLED = {
		id: 14,
		type: 'TWO_FACTOR_AUTH_DISABLED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_CHANGED = {
		id: 15,
		type: 'PASSWORD_CHANGED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_CHANGE_FAIL = {
		id: 16,
		type: 'PASSWORD_CHANGE_FAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static RECOVERY_METHOD_UPDATE_FAIL = {
		id: 17,
		type: 'RECOVERY_METHOD_UPDATE_FAIL',
		alertLevel: 4,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static RECOVERY_METHOD_UPDATED = {
		id: 18,
		type: 'RECOVERY_METHOD_UPDATED',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static SERVICE_CREATED = {
		id: 19,
		type: 'SERVICE_CREATED',
		alertLevel: 2,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_UPDATED = {
		id: 20,
		type: 'SERVICE_UPDATED',
		alertLevel: 2,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_DELETED = {
		id: 21,
		type: 'SERVICE_DELETED',
		alertLevel: 3,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_SECRET_ROTATED = {
		id: 22,
		type: 'SERVICE_SECRET_ROTATED',
		alertLevel: 2,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SYSTEM_INVITE_CREATED = {
		id: 23,
		type: 'SYSTEM_INVITE_CREATED',
		alertLevel: 1,
		targetType: 'invite',
		replaceActionTypes: [],
	};

	static SYSTEM_INVITE_DELETED = {
		id: 24,
		type: 'SYSTEM_INVITE_DELETED',
		alertLevel: 3,
		targetType: 'invite',
		replaceActionTypes: [],
	};

	static USER_CREATED_BY_ADMIN = {
		id: 25,
		type: 'USER_CREATED_BY_ADMIN',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static USER_DELETED_BY_ADMIN = {
		id: 26,
		type: 'USER_DELETED_BY_ADMIN',
		alertLevel: 3,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN = {
		id: 27,
		type: 'ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static USER_ROLE_UPDATED_BY_ADMIN = {
		id: 28,
		type: 'USER_ROLE_UPDATED_BY_ADMIN',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static KEYSLOT_ADDED = {
		id: 29,
		type: 'KEYSLOT_ADDED',
		alertLevel: 2,
		targetType: 'keyslot',
		replaceActionTypes: [],
	};

	static KEYSLOT_REMOVED = {
		id: 30,
		type: 'KEYSLOT_REMOVED',
		alertLevel: 3,
		targetType: 'keyslot',
		replaceActionTypes: [],
	};

	static UNKNOWN = {
		id: -1,
		type: 'UNKNOWN',
		alertLevel: 0,
		targetType: 'system',
		replaceActionTypes: [],
	};

	/**
	 * @description Get all defined action types as an array.
	 * @returns {Array<Object>} - An array of all action type objects.
	 */
	static all() {
		return [
			AuditActionType.REGISTER,
			AuditActionType.LOGIN_SUCCESS,
			AuditActionType.LOGIN_FAIL,
			AuditActionType.LOGIN_2FA_FAIL,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_EMAIL,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_COMPLETE,
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_STARTED,
			AuditActionType.PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED,
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL,
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_COMPLETE,
			AuditActionType.PASSWORD_RECOVERY_GRANTED_BY_ADMIN_COMPLETE,
			AuditActionType.TWO_FACTOR_AUTH_ENABLED,
			AuditActionType.TWO_FACTOR_AUTH_DISABLED,
			AuditActionType.PASSWORD_CHANGED,
			AuditActionType.PASSWORD_CHANGE_FAIL,
			AuditActionType.RECOVERY_METHOD_UPDATE_FAIL,
			AuditActionType.RECOVERY_METHOD_UPDATED,
			AuditActionType.SERVICE_CREATED,
			AuditActionType.SERVICE_UPDATED,
			AuditActionType.SERVICE_DELETED,
			AuditActionType.SERVICE_SECRET_ROTATED,
			AuditActionType.SYSTEM_INVITE_CREATED,
			AuditActionType.SYSTEM_INVITE_DELETED,
			AuditActionType.USER_CREATED_BY_ADMIN,
			AuditActionType.USER_DELETED_BY_ADMIN,
			AuditActionType.ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN,
			AuditActionType.USER_ROLE_UPDATED_BY_ADMIN,
			AuditActionType.KEYSLOT_ADDED,
			AuditActionType.KEYSLOT_REMOVED,
		];
	}

	/**
	 * @description Retrieve a specific AuditActionType by its Id.
	 * @param {number} actionTypeId - The ID of the action type.
	 * @returns {AuditActionType} - The action type object, or the UNKNOWN fallback.
	 */
	static byId(actionTypeId) {
		return AuditActionType.all().find((actionType) => actionType.id === actionTypeId) ?? AuditActionType.UNKNOWN;
	}
}
