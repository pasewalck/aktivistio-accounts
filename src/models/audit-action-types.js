/**
 * Enum for Audit Action Types.
 * @readonly
 * @class
 */
export class AuditActionType {
	static REGISTER = {
		id: 0,
		type: 'REGISTER',
		displayName: 'User Registration Completed',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static LOGIN_FAIL = {
		id: 2,
		type: 'LOGIN_FAIL',
		displayName: 'User Login Attempt Blocked',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static LOGIN_SUCCESS = {
		id: 1,
		type: 'LOGIN_SUCCESS',
		displayName: 'User Successfully Logged In',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.LOGIN_FAIL],
	};

	static LOGIN_2FA_FAIL = {
		id: 3,
		type: 'LOGIN_2FA_FAIL',
		displayName: 'Two-Factor Authentication Failed During Login',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_STARTED = {
		id: 4,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_STARTED',
		displayName: 'Password Recovery with Email Started',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN = {
		id: 5,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_TOKEN',
		displayName: 'Password Recovery Email Token Hard Fail',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_EMAIL = {
		id: 6,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_HARD_FAIL_AT_EMAIL',
		displayName: 'Password Recovery Email Hard Fail',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_EMAIL_COMPLETE = {
		id: 7,
		type: 'PASSWORD_RECOVERY_WITH_EMAIL_COMPLETE',
		displayName: 'Password Recovery with Email Complete',
		alertLevel: 0,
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
		displayName: 'Password Recovery with Token Started',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED = {
		id: 9,
		type: 'PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED',
		displayName: 'Password Recovery granted by an admin started',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL = {
		id: 10,
		type: 'PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL',
		displayName: 'Password Recovery Token Hard Fail',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_STARTED],
	};

	static PASSWORD_RECOVERY_WITH_TOKEN_COMPLETE = {
		id: 11,
		type: 'PASSWORD_RECOVERY_WITH_TOKEN_COMPLETE',
		displayName: 'Password Recovery with Token Complete',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_STARTED,
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL,
		],
	};

	static PASSWORD_RECOVERY_GRANTED_BY_ADMIN_COMPLETE = {
		id: 12,
		type: 'PASSWORD_RECOVERY_GRANTED_BY_ADMIN_COMPLETE',
		displayName: 'Password Recovery granted by an admin Complete',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [AuditActionType.PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED],
	};

	static TWO_FACTOR_AUTH_ENABLED = {
		id: 13,
		type: 'TWO_FACTOR_AUTH_ENABLED',
		displayName: 'Two-Factor Authentication Enabled',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [
			AuditActionType.PASSWORD_RECOVERY_WITH_TOKEN_HARD_FAIL,
			AuditActionType.PASSWORD_RECOVERY_WITH_EMAIL_STARTED,
		],
	};

	static TWO_FACTOR_AUTH_DISABLED = {
		id: 14,
		type: 'TWO_FACTOR_AUTH_DISABLED',
		displayName: 'Two-Factor Authentication Disabled',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_CHANGED = {
		id: 15,
		type: 'PASSWORD_CHANGED',
		displayName: 'User Password Changed',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static PASSWORD_CHANGE_FAIL = {
		id: 16,
		type: 'PASSWORD_CHANGE_FAIL',
		displayName: 'Password Change Attempt Blocked',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static RECOVERY_METHOD_UPDATE_FAIL = {
		id: 17,
		type: 'RECOVERY_METHOD_UPDATE_FAIL',
		displayName: 'User Recovery Method Update Blocked',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static RECOVERY_METHOD_UPDATED = {
		id: 18,
		type: 'RECOVERY_METHOD_UPDATED',
		displayName: 'User Recovery Method Updated',
		alertLevel: 0,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static SERVICE_CREATED = {
		id: 19,
		type: 'SERVICE_CREATED',
		displayName: 'OIDC Service Created',
		alertLevel: 0,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_UPDATED = {
		id: 20,
		type: 'SERVICE_UPDATED',
		displayName: 'OIDC Service Updated',
		alertLevel: 1,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_DELETED = {
		id: 21,
		type: 'SERVICE_DELETED',
		displayName: 'OIDC Service Deleted',
		alertLevel: 1,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SERVICE_SECRET_ROTATED = {
		id: 22,
		type: 'SERVICE_SECRET_ROTATED',
		displayName: 'OIDC Service Secret Rotated',
		alertLevel: 1,
		targetType: 'service',
		replaceActionTypes: [],
	};

	static SYSTEM_INVITE_CREATED = {
		id: 23,
		type: 'SYSTEM_INVITE_CREATED',
		displayName: 'System Invite Created',
		alertLevel: 1,
		targetType: 'invite',
		replaceActionTypes: [],
	};

	static SYSTEM_INVITE_DELETED = {
		id: 24,
		type: 'SYSTEM_INVITE_DELETED',
		displayName: 'System Invite Deleted',
		alertLevel: 1,
		targetType: 'invite',
		replaceActionTypes: [],
	};

	static USER_CREATED_BY_ADMIN = {
		id: 25,
		type: 'USER_CREATED_BY_ADMIN',
		displayName: 'User Created by Admin',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static USER_DELETED_BY_ADMIN = {
		id: 26,
		type: 'USER_DELETED_BY_ADMIN',
		displayName: 'User Deleted by Admin',
		alertLevel: 2,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN = {
		id: 27,
		type: 'ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN',
		displayName: 'Account Setup Email Sent by Admin',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static USER_ROLE_UPDATED_BY_ADMIN = {
		id: 28,
		type: 'USER_ROLE_UPDATED_BY_ADMIN',
		displayName: 'User Role Updated by Admin',
		alertLevel: 1,
		targetType: 'account',
		replaceActionTypes: [],
	};

	static KEYSLOT_ADDED = {
		id: 29,
		type: 'KEYSLOT_ADDED',
		displayName: 'Database Encryption Key Slot Added',
		alertLevel: 1,
		targetType: 'keyslot',
		replaceActionTypes: [],
	};

	static KEYSLOT_REMOVED = {
		id: 30,
		type: 'KEYSLOT_REMOVED',
		displayName: 'Database Encryption Key Slot Removed',
		alertLevel: 2,
		targetType: 'keyslot',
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
	 * @returns {AuditActionType} - The action type object.
	 */
	static byId(actionTypeId) {
		return AuditActionType.all().find((actionType) => actionType.id === actionTypeId);
	}
}
