import dashboardRenderer from '../renderers/dashboard.renderer.js';
import provider from '../helpers/oidc/provider.js';
import { matchedData, validationResult } from 'express-validator';
import accountService from '../services/account.service.js';
import invitesService from '../services/invites.service.js';
import adapterService from '../services/adapter.service.js';
import oidcClientService from '../services/oidc-client.service.js';
import auditService from '../services/audit.service.js';
import { AuditActionType } from '../models/audit-action-types.js';
import { ClientError } from '../models/errors.js';
import { PasswordResetChannels } from '../models/action-token-types.js';
import mailService from '../services/mail.service.js';
import env from '../helpers/env.js';
import { extendUrl } from '../helpers/url.js';
import { addKeySlot, removeKeySlot, getKeysSlots } from '../services/launcher.service.js';
import { hasPermission, Permission } from '../models/roles.js';

/**
 * @typedef {import("express").Request} Request
 * Represents an HTTP request in Express.
 */

/**
 * @typedef {import("express").Response} Response
 * Represents an HTTP response in Express.
 */
const SERVICE_FORM_FIELDS = [
	'client_id',
	'client_name',
	'description',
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
	'advanced',
];

/**
 * @description Sanitizes service form data before re-rendering after errors.
 * @param {Object} body - Raw request body.
 * @returns {Object} - Whitelisted form data without passwords, CSRF token or unknown fields.
 */
function sanitizeServiceFormData(body = {}) {
	const safe = {};
	for (const field of SERVICE_FORM_FIELDS) {
		if (body[field] !== undefined) safe[field] = body[field];
	}
	return safe;
}

/**
 * @description Converts a service ClientError into express-validator style field errors.
 * @param {Response} res - The response object (for translations).
 * @param {ClientError} error - The thrown error, optionally carrying validationErrors.
 * @returns {Object} - Mapped field errors keyed by form field name.
 */
function clientErrorToFieldErrors(res, error) {
	if (error.validationErrors) {
		return Object.fromEntries(
			Object.entries(error.validationErrors).map(([field, key]) => [field, { msg: res.__(key) }])
		);
	}
	return { _form: { msg: res.__(error.message) } };
}

export default {
	/**
	 * @description Renders the dashboard services page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	services: (req, res) => {
		dashboardRenderer.services(req, res);
	},

	/**
	 * @description Renders the user account page in the dashboard.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	account: (req, res) => {
		dashboardRenderer.account(req, res);
	},

	/**
	 * @description Renders the change password page for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountChangePassword: (req, res) => {
		dashboardRenderer.accountChangePassword(req, res);
	},

	/**
	 * @description Handles the POST request to change the user's password.
	 * Validates the request data and updates the password if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountChangePasswordPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			// Append password change fail if fail is due to incorrect password
			if (errors.mapped()['currentPassword'])
				auditService.appendAuditLog(req.account, AuditActionType.PASSWORD_CHANGE_FAIL);
			return dashboardRenderer.accountChangePassword(req, res, data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.PASSWORD_CHANGED);

		await accountService.password.set(req.account, data.newPassword);
		const currentSession = await provider.Session.get(provider.createContext(req, res));
		adapterService.logoutAllSessions(req.account.id, currentSession);
		res.redirect(extendUrl(env.BASE_URL, 'account').href);
	},

	/**
	 * @description Renders the account deletion confirmation page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountDelete: (req, res) => {
		dashboardRenderer.delete(req, res);
	},

	/**
	 * @description Handles the POST request to delete the user's account.
	 * Validates the request data and deletes the account if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountDeletePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.delete(req, res, data, errors.mapped());
		}

		await accountService.purge(req.account);
		res.redirect(extendUrl(env.BASE_URL).href);
	},

	/**
	 * @description Renders the two-factor authentication (2FA) page for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	account2fa: (req, res) => {
		dashboardRenderer.twoFactorAuth(req, res);
	},

	/**
	 * @description Renders the page to add two-factor authentication (2FA) for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountAdd2fa: (req, res) => {
		dashboardRenderer.addTwoFactorAuth(req, res);
	},

	/**
	 * @description Handles the POST request to change the user's two-factor authentication (2FA) settings.
	 * Validates the request data and updates the 2FA secret if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountChange2faPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.addTwoFactorAuth(req, res, data, errors.mapped());
		}

		auditService.appendAuditLog(
			req.account,
			data.secret ? AuditActionType.TWO_FACTOR_AUTH_ENABLED : AuditActionType.TWO_FACTOR_AUTH_DISABLED
		);

		accountService.twoFactorAuth.set(req.account, data.secret);
		res.redirect(extendUrl(env.BASE_URL, 'account', '2fa').href);
	},

	/**
	 * @description Handles the POST request to remove two-factor authentication (2FA) for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRemove2faPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.twoFactorAuth(req, res, data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.TWO_FACTOR_AUTH_DISABLED);

		accountService.twoFactorAuth.set(req.account, null);
		res.redirect(extendUrl(env.BASE_URL, 'account', '2fa').href);
	},

	/**
	 * @description Renders the account recovery page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecovery: (req, res) => {
		dashboardRenderer.recovery(req, res);
	},

	/**
	 * @description Renders the page to set the recovery email for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoverySetEmail: (req, res) => {
		dashboardRenderer.setRecoveryEmail(req, res);
	},

	/**
	 * @description Renders the page to set the recovery token for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoverySetToken: (req, res) => {
		dashboardRenderer.setRecoveryToken(req, res);
	},

	/**
	 * @description Handles the request to delete the recovery email method for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoveryDeleteEmail: (req, res) => {
		dashboardRenderer.deleteRecoveryMethod(req, res, 'email');
	},

	/**
	 * @description Handles the request to delete the recovery token method for the user account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoveryDeleteToken: (req, res) => {
		dashboardRenderer.deleteRecoveryMethod(req, res, 'token');
	},

	/**
	 * @description Handles the POST request to delete the recovery email method.
	 * Validates the request data and deletes the email if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoveryDeleteEmailPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			// Append recovery method change fail if fail is due to incorrect password
			if (errors.mapped()['currentPassword'])
				auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATE_FAIL);
			return dashboardRenderer.deleteRecoveryMethod(req, res, 'email', data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATED);

		await accountService.recovery.email.set(req.account, null);
		res.redirect(extendUrl(env.BASE_URL, 'account', 'recovery').href);
	},

	/**
	 * @description Handles the POST request to delete the recovery token method.
	 * Validates the request data and deletes the token if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoveryDeleteTokenPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			// Append recovery method change fail if fail is due to incorrect password
			if (errors.mapped()['currentPassword'])
				auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATE_FAIL);
			return dashboardRenderer.deleteRecoveryMethod(req, res, 'token', data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATED);

		await accountService.recovery.token.set(req.account, null);
		res.redirect(extendUrl(env.BASE_URL, 'account', 'recovery').href);
	},

	/**
	 * @description Handles the POST request to set the recovery email method.
	 * Validates the request data and sets the email if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoverySetEmailPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			// Append recovery method change fail if fail is due to incorrect password
			if (errors.mapped()['currentPassword'])
				auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATE_FAIL);
			return dashboardRenderer.setRecoveryEmail(req, res, data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATED);

		await accountService.recovery.email.set(req.account, data.email);
		res.redirect(extendUrl(env.BASE_URL, 'account', 'recovery').href);
	},

	/**
	 * @description Handles the POST request to set the recovery token method.
	 * Validates the request data and sets the token if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	accountRecoverySetTokenPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			// Append recovery method change fail if fail is due to incorrect password
			if (errors.mapped()['currentPassword'])
				auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATE_FAIL);
			return dashboardRenderer.setRecoveryToken(req, res, data, errors.mapped());
		}

		auditService.appendAuditLog(req.account, AuditActionType.RECOVERY_METHOD_UPDATED);

		await accountService.recovery.token.set(req.account, req.body.token);
		res.redirect(extendUrl(env.BASE_URL, 'account', 'recovery').href);
	},

	/**
	 * @description Renders the invites page in the dashboard.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	invites: (req, res) => {
		dashboardRenderer.invites(req, res);
	},

	/**
	 * @description Renders the invites page in the dashboard and animate newest invite code.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	invitesAnimateNewest: (req, res) => {
		dashboardRenderer.invites(req, res, true);
	},

	/**
	 * @description Handles the request to share an invite.
	 * Validates the request data and renders the invite share page if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	inviteShare: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}

		dashboardRenderer.inviteShare(req, res, data.invite);
	},

	/**
	 * @description Handles the POST request to generate a new invite.
	 * Validates the request data and creates the invite if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	invitesGeneratePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}

		const isSystemInvite = data.inviteMode === 'system';
		if (isSystemInvite && !hasPermission(req.account.role, Permission.MANAGE_SYSTEM_INVITES)) {
			throw new ClientError(res.__('validation.invite.system_permission_denied'));
		}

		const code = invitesService.generate.single({
			maxUses: parseInt(data.count, 10),
			linkedAccount: isSystemInvite ? null : req.account,
			expireDate: data.date ? data.date : null,
			systemInvite: isSystemInvite,
			label: data.label ? data.label : null,
		});
		if (isSystemInvite) {
			auditService.appendAuditLog(req.account, AuditActionType.SYSTEM_INVITE_CREATED, code, data.label || null);
		}
		res.redirect(extendUrl(env.BASE_URL, 'invites', 'new').href);
	},

	/**
	 * @description Handles the request to render advanved encryption page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryption: async (req, res) => {
		dashboardRenderer.advancedEncryption(req, res);
	},
	/**
	 * @description Handles the request to render advanved encryption key slot removing page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryptionKill: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}
		return dashboardRenderer.advancedEncryptionKillPage(req, res, data.idIndex);
	},
	/**
	 * @description Handles the request to delete a key slot.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryptionKillPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			if (data.idIndex)
				return dashboardRenderer.advancedEncryptionKillPage(req, res, data.idIndex, data, errors.mapped());
			else throw new ClientError(errors.array()[0].msg);
		}
		const removedSlot = getKeysSlots().find((slot) => slot.idIndex === data.idIndex);
		if (removeKeySlot(data.idIndex)) {
			auditService.appendAuditLog(
				req.account,
				AuditActionType.KEYSLOT_REMOVED,
				String(data.idIndex),
				removedSlot?.name ?? null
			);
			res.redirect(extendUrl(env.BASE_URL, 'advanced/encryption').href);
		} else throw new ClientError('Failed to remove keyslot!');
	},
	/**
	 * @description Handles the request to render advanved encryption page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryptionAddPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.advancedEncryption(req, res, data, errors.mapped());
		}
		const existingSlotIds = new Set(getKeysSlots().map((slot) => slot.idIndex));
		if (addKeySlot(data.password, data.name, data.passwordCurrent)) {
			const keySlots = getKeysSlots();
			const addedSlot =
				keySlots.find((slot) => !existingSlotIds.has(slot.idIndex)) ??
				keySlots.find((slot) => slot.name === data.name);
			auditService.appendAuditLog(
				req.account,
				AuditActionType.KEYSLOT_ADDED,
				addedSlot ? String(addedSlot.idIndex) : null,
				addedSlot?.name ?? data.name ?? null
			);
			res.redirect(extendUrl(env.BASE_URL, 'advanced/encryption').href);
		} else throw new ClientError('Password supplied was incorrect. Failed to add keyslot!');
	},

	/**
	 * @description Handles the POST request to terminate an existing invite.
	 * Validates the request data and removes the invite if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	terminateInvitePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}

		const invite = invitesService.getByCode(data.code, { includeConsumed: true });
		invitesService.remove(data.code);
		if (invite?.isSystemInvite()) {
			auditService.appendAuditLog(
				req.account,
				AuditActionType.SYSTEM_INVITE_DELETED,
				data.code,
				invite.label || null
			);
		}
		res.redirect(extendUrl(env.BASE_URL, 'invites').href);
	},

	/**
	 * @description Renders the service management page for adding a new service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceAdd: async (req, res) => {
		dashboardRenderer.manageService(req, res, null, {
			client_id: '',
			client_name: '',
			description: '',
			application_type: 'web',
			token_endpoint_auth_method: 'client_secret_basic',
			grant_types: ['authorization_code'],
			response_types: ['code'],
			redirect_uris: '',
			post_logout_redirect_uris: '',
			client_uri: '',
			initiate_login_uri: '',
			logo_uri: '',
			hidden: false,
			advanced: '{}',
			hasSecret: false,
		});
	},

	/**
	 * @description Handles the POST request to add a new service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceAddPost: async (req, res) => {
		const errors = await validationResult(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.manageService(req, res, null, sanitizeServiceFormData(req.body), errors.mapped());
		}

		let result;
		try {
			result = oidcClientService.create(req.body);
			auditService.appendAuditLog(
				req.account,
				AuditActionType.SERVICE_CREATED,
				result.client.client_id,
				result.client.client_name ?? null
			);
		} catch (error) {
			if (error instanceof ClientError) {
				return dashboardRenderer.manageService(
					req,
					res,
					null,
					sanitizeServiceFormData(req.body),
					clientErrorToFieldErrors(res, error)
				);
			}
			throw error;
		}

		if (result.secret) {
			return dashboardRenderer.serviceSecret(req, res, result.client.client_id, result.secret);
		}

		res.redirect(extendUrl(env.BASE_URL, 'services', 'edit', result.client.client_id).href);
	},

	/**
	 * @description Renders the service management page for editing an existing service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceEdit: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}

		const clientId = data.id || req.params.id;
		const client = oidcClientService.findForAdmin(clientId);
		if (!client) throw new ClientError(res.__('adapter.client.not_found'));

		dashboardRenderer.manageService(req, res, clientId, client);
	},

	/**
	 * @description Handles the POST request to save changes to an existing service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceEditSavePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);
		const clientId = req.params.id || data.id;

		if (!errors.isEmpty()) {
			if (!clientId) throw new ClientError(errors.array()[0].msg);
			const client = oidcClientService.findForAdmin(clientId);
			if (!client) throw new ClientError(res.__('adapter.client.not_found'));
			return dashboardRenderer.manageService(
				req,
				res,
				clientId,
				{ ...client, ...sanitizeServiceFormData(req.body) },
				errors.mapped()
			);
		}

		let result;
		try {
			result = oidcClientService.update(clientId, req.body);
			auditService.appendAuditLog(
				req.account,
				AuditActionType.SERVICE_UPDATED,
				clientId,
				result.client.client_name ?? null
			);
		} catch (error) {
			if (error instanceof ClientError) {
				const client = oidcClientService.findForAdmin(clientId);
				if (!client) throw new ClientError(res.__('adapter.client.not_found'));
				return dashboardRenderer.manageService(
					req,
					res,
					clientId,
					{ ...client, ...sanitizeServiceFormData(req.body) },
					clientErrorToFieldErrors(res, error)
				);
			}
			throw error;
		}

		if (result.secret) {
			return dashboardRenderer.serviceSecret(req, res, clientId, result.secret);
		}

		res.redirect(extendUrl(env.BASE_URL, 'services', 'edit', clientId).href);
	},

	/**
	 * @description Handles rotating the client secret for a service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceRotateSecretPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);
		const clientId = req.params.id || data.id;

		if (!errors.isEmpty()) {
			const client = oidcClientService.findForAdmin(clientId);
			if (!client) throw new ClientError(res.__('adapter.client.not_found'));
			return dashboardRenderer.manageService(req, res, clientId, client, errors.mapped());
		}

		let result;
		try {
			result = oidcClientService.rotateSecret(clientId);
			auditService.appendAuditLog(
				req.account,
				AuditActionType.SERVICE_SECRET_ROTATED,
				clientId,
				result.client.client_name ?? null
			);
		} catch (error) {
			if (error instanceof ClientError) {
				throw new ClientError(res.__(error.message));
			}
			throw error;
		}

		dashboardRenderer.serviceSecret(req, res, clientId, result.secret);
	},

	/**
	 * @description Handles the POST request to delete an existing service.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	serviceEditDeletePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);
		const clientId = req.params.id || data.id;

		if (!errors.isEmpty()) {
			if (!clientId) throw new ClientError(errors.array()[0].msg);
			const client = oidcClientService.findForAdmin(clientId);
			if (!client) throw new ClientError(res.__('adapter.client.not_found'));
			return dashboardRenderer.manageService(
				req,
				res,
				clientId,
				{ ...client, ...sanitizeServiceFormData(req.body) },
				errors.mapped()
			);
		}

		const client = oidcClientService.findForAdmin(clientId);
		if (!client) throw new ClientError(res.__('adapter.client.not_found'));
		oidcClientService.remove(clientId);
		auditService.appendAuditLog(req.account, AuditActionType.SERVICE_DELETED, clientId, client.client_name ?? null);
		res.redirect(extendUrl(env.BASE_URL, 'services').href);
	},

	/**
	 * @description Renders the users management page in the dashboard.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	users: async (req, res) => {
		const errors = await validationResult(req);

		if (!errors.isEmpty()) throw new ClientError(errors.array()[0].msg);
		const data = await matchedData(req);
		dashboardRenderer.users(req, res, data.search, data.page, data.limit);
	},

	/**
	 * @description Renders the user add page in the dashboard.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	addUser: async (req, res) => {
		dashboardRenderer.userAdd(req, res);
	},

	/**
	 * @description Handles user add POST request.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	addUserPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.userAdd(req, res, data, errors.mapped());
		}
		const user = await accountService.create(data.username, data.role);
		auditService.appendAuditLog(req.account, AuditActionType.USER_CREATED_BY_ADMIN, user.id, user.username);

		dashboardRenderer.manageUser(req, res, user.id);
	},

	/**
	 * @description Renders the user management page for a specific user.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	manageUser: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}

		dashboardRenderer.manageUser(req, res, data.id);
	},

	/**
	 * @description Renders the audit log overview.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	auditLog: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}
		dashboardRenderer.auditLog(req, res, data.page, data.limit);
	},

	/**
	 * @description Renders the system audit log overview.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	systemAuditLog: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			throw new ClientError(errors.array()[0].msg);
		}
		dashboardRenderer.systemAuditLog(req, res, data.page, data.limit);
	},

	/**
	 * @description Handles the POST request to update a user's role.
	 * Validates the request data and updates the user's role if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	manageUserUpdatePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.manageUser(req, res, data.id, data, errors.mapped());
		}

		const account = accountService.find.withId(data.id);
		accountService.setRole(account, data.accountUpdateRole);
		auditService.appendAuditLog(
			req.account,
			AuditActionType.USER_ROLE_UPDATED_BY_ADMIN,
			data.id,
			account?.username ?? null
		);
		res.redirect(extendUrl(env.BASE_URL, 'user', 'manage', data.id).href);
	},

	/**
	 * @description Handles the POST request to delete a user.
	 * Validates the request data and deletes the user if valid.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	manageUserDeletePost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.manageUser(req, res, data.id, data, errors.mapped());
		}

		const account = accountService.find.withId(data.id);
		accountService.purge(account);
		auditService.appendAuditLog(
			req.account,
			AuditActionType.USER_DELETED_BY_ADMIN,
			data.id,
			account?.username ?? null
		);
		res.redirect(extendUrl(env.BASE_URL, 'users').href);
	},

	/**
	 * @description
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	sendUserAccountSetupEmailPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.manageUser(req, res, data.id, data, errors.mapped());
		}

		const account = accountService.find.withId(data.id);
		if (!account) throw new ClientError(res.__('validation.account.not_found'));
		if (account.lastLogin != null) {
			throw new ClientError(res.__('validation.account.setup.already_active'));
		}

		const link = accountService.actionLink.createSetupLink(account, PasswordResetChannels.ADMIN, 60 * 60 * 24 * 7); // 7 Days
		mailService.send.setupLink(link, data.email, res.locals);
		auditService.appendAuditLog(
			req.account,
			AuditActionType.ACCOUNT_SETUP_EMAIL_SENT_BY_ADMIN,
			account.id,
			account.username
		);

		dashboardRenderer.setupEmailSent(res);
	},

	/**
	 * @description
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	sendUserAccountRecoveryEmailPost: async (req, res) => {
		const errors = await validationResult(req);
		const data = await matchedData(req);

		if (!errors.isEmpty()) {
			return dashboardRenderer.manageUser(req, res, data.id, data, errors.mapped());
		}

		const account = accountService.find.withId(data.id);
		if (!account) throw new ClientError(res.__('validation.account.not_found'));
		const link = accountService.actionLink.createRecoveryLink(account, PasswordResetChannels.ADMIN, 60 * 60 * 24);
		mailService.send.recoveryLink(link, data.email, res.locals);
		auditService.appendAuditLog(
			req.account,
			AuditActionType.PASSWORD_RECOVERY_GRANTED_BY_ADMIN_STARTED,
			account.id,
			account.username
		);

		dashboardRenderer.recoveryEmailSent(res);
	},

	/**
	 * @description Handles the POST request for user logout.
	 * Destroys the user session and redirects to the login page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	logoutPost: async (req, res) => {
		const session = await provider.Session.get(provider.createContext(req, res));
		await session.destroy();

		if (req.session) {
			delete req.session.twoFactorLogin;
			await new Promise((resolve) => req.session.destroy(() => resolve()));
		}

		res.redirect(extendUrl(env.BASE_URL, 'login').href);
	},
};
