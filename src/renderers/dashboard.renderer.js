import QRCode from 'qrcode';
import { generateRecoveryToken } from '../helpers/recovery-token-string.js';
import twoFactorAuth from '../helpers/two-factor-auth.js';
import accountService from '../services/account.service.js';
import env from '../helpers/env.js';
import oidcClientService from '../services/oidc-client.service.js';
import invitesService from '../services/invites.service.js';
import { extendUrl } from '../helpers/url.js';
import auditService from '../services/audit.service.js';
import { hasPermission, Permission } from '../models/roles.js';
import { getKeysSlots } from '../services/launcher.service.js';
import { isValidClientUrl } from '../validation/oidc-client-validation.js';

/**
 * @typedef {import("express").Request} Request
 * @property {import("../drivers/account.driver.js").Account} account
 */

/**
 * @typedef {import("express").Response} Response
 */

const MAX_AUDIT_LOG_LIMIT = 1000;
const AUDIT_LOG_PAGE_RADIUS = 2;

/**
 * @description Normalizes pagination query parameters.
 * @param {*} page - The requested page number.
 * @param {*} limit - The requested page size.
 * @returns {{page: number, limit: number}} - Normalized pagination values.
 */
function normalizeAuditPageParams(page, limit) {
	return {
		page: Math.max(Number.parseInt(page, 10) || 1, 1),
		limit: Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), MAX_AUDIT_LOG_LIMIT),
	};
}

/**
 * @description Builds a bounded window of page numbers around the current page.
 * @param {number} page - The current page number.
 * @param {number} totalPages - The total number of pages.
 * @returns {Array<number>} - Page numbers to render.
 */
function buildPageNumbers(page, totalPages) {
	if (totalPages <= 1) return [];
	const start = Math.max(1, Math.min(page - AUDIT_LOG_PAGE_RADIUS, totalPages - AUDIT_LOG_PAGE_RADIUS * 2));
	const end = Math.min(totalPages, start + AUDIT_LOG_PAGE_RADIUS * 2);
	const pageNumbers = [];
	for (let pageNumber = start; pageNumber <= end; pageNumber++) pageNumbers.push(pageNumber);
	return pageNumbers;
}

export default {
	/**
	 * @description Renders the services dashboard page.
	 * Displays a list of clients available in the system.
	 *
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	services: (req, res) => {
		return res.render('pages/dashboard/services', {
			title: res.__('title.services'),
			clients: oidcClientService
				.list()
				.filter((client) => !client.hidden || hasPermission(req.account.role, Permission.MANAGE_SERVICES))
				.map((client) => ({
					...client,
					client_uri: isValidClientUrl(client.client_uri) ? client.client_uri : null,
					initiate_login_uri: isValidClientUrl(client.initiate_login_uri) ? client.initiate_login_uri : null,
					logo_uri: isValidClientUrl(client.logo_uri) ? client.logo_uri : null,
				})),
		});
	},

	/**
	 * @description Renders the advanced encryption page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryption: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/advanced-encryption', {
			title: res.__('title.advanced-encryption'),
			errors: errors,
			formData: formData,
			keySlots: env.USE_LAUNCHER ? getKeysSlots() : [],
		});
	},

	/**
	 * @description Renders the advanced encryption keyslot kill page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	advancedEncryptionKillPage: (req, res, idIndex, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/advanced-encryption-kill', {
			title: res.__('title.advanced-encryption'),
			errors: errors,
			formData: formData,
			idIndex: idIndex,
		});
	},

	/**
	 * @description Renders the service management page.
	 * Allows the user to manage a specific service, including displaying any errors or pre-filled form data.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} [currentClientId] - The ID of the currently selected client (optional).
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	manageService: (req, res, currentClientId = null, formData = {}, errors = {}) => {
		const toListText = (value) => {
			if (Array.isArray(value)) return value.join(',');
			if (typeof value === 'string') return value;
			return '';
		};
		const formatAdvanced = (value) => {
			if (typeof value === 'string') {
				try {
					return JSON.stringify(JSON.parse(value), null, 2);
				} catch {
					return value;
				}
			}
			return JSON.stringify(value ?? {}, null, 2);
		};
		const viewFormData = {
			...formData,
			grant_types: toListText(formData.grant_types ?? ['authorization_code']),
			response_types: toListText(formData.response_types ?? ['code']),
			redirect_uris: toListText(formData.redirect_uris),
			post_logout_redirect_uris: toListText(formData.post_logout_redirect_uris),
			advanced: formatAdvanced(formData.advanced),
			hasSecret: Boolean(formData.hasSecret),
		};

		return res.render('pages/dashboard/service-management', {
			title: res.__('title.manage_service'),
			errors: errors,
			formData: viewFormData,
			currentClientId: currentClientId,
		});
	},

	/**
	 * @description Renders the one-time client secret display page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} clientId - The client ID.
	 * @param {String} secret - The generated client secret.
	 */
	serviceSecret: (req, res, clientId, secret) => {
		return res.render('pages/dashboard/service-secret', {
			title: res.__('admin.service.secret.title'),
			clientId,
			secret,
		});
	},

	/**
	 * @description Renders the user account page.
	 * Displays account-related information and options for the user.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	account: (req, res) => {
		return res.render('pages/dashboard/account', {
			title: res.__('account.dashboard.title'),
		});
	},

	/**
	 * @description Renders the account password change page.
	 * Allows the user to change their account password, displaying any errors or pre-filled data.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	accountChangePassword: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/password', {
			title: res.__('account.password.title'),
			errors: errors,
			formData: formData,
		});
	},

	/**
	 * @description Renders the two-factor authentication (2FA) settings page.
	 * Displays whether 2FA is enabled for the user's account.
	 *
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	twoFactorAuth: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/2fa', {
			title: res.__('account.mfa.title'),
			has2fa: accountService.twoFactorAuth.get(req.account) != null,
			formData: formData,
			errors: errors,
		});
	},

	/**
	 * @description Renders the page to add two-factor authentication (2FA) to the account.
	 * Generates a QR code for the user to scan, along with a secret key.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} [secret] - The secret key for 2FA (optional).
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	addTwoFactorAuth: async (req, res, formData = {}, errors = {}) => {
		let secret = formData.secret || twoFactorAuth.generateSecret();
		let url = twoFactorAuth.generateUrl(secret, env.APPLICATION_NAME, req.account.username);
		let qrCodeSrc = await QRCode.toDataURL(url);

		return res.render('pages/dashboard/account/add-2fa', {
			title: res.__('account.mfa.title'),
			accountInQuestion: req.account,
			secret: secret,
			url: url,
			qrCodeSrc: qrCodeSrc,
			formData: formData,
			errors: errors,
		});
	},

	/**
	 * @description Renders the account recovery settings page.
	 * Displays the current recovery options associated with the user's account.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 */
	recovery: (req, res) => {
		return res.render('pages/dashboard/account/recovery', {
			title: res.__('title.account_recovery'),
			currentRecovery: accountService.recovery.get(req.account),
		});
	},

	/**
	 * @description Renders the page to set a recovery token for the account.
	 * Displays any existing recovery token and allows the user to generate a new one if needed.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	setRecoveryToken: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/set-recovery-token', {
			title: res.__('title.account_recovery'),
			accountInQuestion: req.account,
			errors: errors,
			formData: formData,
			hasRecoveryToken: accountService.recovery.get(req.account)?.token != null,
			recoveryToken: formData.token || generateRecoveryToken(),
		});
	},

	/**
	 * @description Renders the page to set a recovery email for the account.
	 * Displays any existing recovery email and allows the user to set a new one.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	setRecoveryEmail: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/set-recovery-email', {
			title: res.__('title.account_recovery'),
			errors: errors,
			formData: formData,
			accountInQuestion: req.account,
			hasRecoveryEmail: accountService.recovery.get(req.account)?.email != null,
		});
	},

	/**
	 * @description Renders a confirmation page for deleting a recovery method.
	 * Allows the user to confirm the deletion of a specified recovery method.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} method - The recovery method to be deleted.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	deleteRecoveryMethod: (req, res, method, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/remove-recovery-confirm', {
			title: res.__('title.account_recovery'),
			accountInQuestion: req.account,
			errors: errors,
			formData: formData,
			method: method,
		});
	},

	/**
	 * @description Renders the account deletion page.
	 * Allows the user to confirm the deletion of their account, displaying any errors or pre-filled data.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	delete: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/account/delete', {
			title: res.__('account.delete.title'),
			errors: errors,
			formData: formData,
			accountInQuestion: req.account,
		});
	},

	/**
	 * @description Renders the invites page.
	 * Displays a list of invite codes associated with the user's account, including locked codes.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {boolean} animateNewest - Should newest invite be animated.
	 */
	invites: (req, res, animateNewest = false) => {
		return res.render('pages/dashboard/codes', {
			title: res.__('title.invite_codes'),
			inviteCodes: invitesService.getForAccount.all(req.account),
			animateNewest: animateNewest,
			lockedInviteCodes: invitesService.getForAccount.allLocked(req.account),
			systemInviteCodes: invitesService.getSystemInvites.all(),
		});
	},

	/**
	 * @description Renders the users management page.
	 * Displays a list of all users in the system.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {string} search - The search term.
	 * @param {number} page - The page number.
	 * @param {number} limit - The number of entries per page.
	 */
	users: (req, res, search = '', page = 1, limit = 10) => {
		limit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 10);
		page = Math.max(Number.parseInt(page, 10) || 1, 1);
		let users = accountService.getAll();

		if (search) {
			users = users.filter((user) => user.username.toLowerCase().includes(search.toLowerCase()));
		}

		users = users.sort((a, b) => b.role - a.role || b.userId - a.userId);

		const totalUsers = users.length;
		const totalPages = Math.ceil(totalUsers / limit);
		const offset = (page - 1) * limit;
		const paginatedUsers = users.slice(offset, offset + limit);

		return res.render('pages/dashboard/users', {
			title: res.__('title.users'),
			users: paginatedUsers,
			search: search,
			page: page,
			totalPages: totalPages,
			totalUsers: totalUsers,
			limit: limit,
			pageNumbers: buildPageNumbers(page, totalPages),
		});
	},

	/**
	 * @description Renders the users management page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	userAdd: (req, res, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/add-user', {
			title: res.__('admin.user_add.title'),
			formData: formData,
			errors: errors,
		});
	},

	/**
	 * @description Displays a page confirming that a recovery email has been sent to the user
	 * @param {Response} res - The response object.
	 */
	recoveryEmailSent: (res) => {
		return res.render('pages/shared/info', {
			title: res.__('email.body.recovery.title'),
			paragraph: res.__('email.body.recovery.confirmation'),
		});
	},

	/**
	 * @description Displays a page confirming that a setup email has been sent to the user
	 * @param {Response} res - The response object.
	 */
	setupEmailSent: (res) => {
		return res.render('pages/shared/info', {
			title: res.__('email.body.setup.title'),
			paragraph: res.__('email.body.setup.confirmation'),
		});
	},

	/**
	 * @description Renders the audit log page.
	 * Displays a paginated list of audit logs.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {number} page - The page number.
	 * @param {number} limit - The maximum number of entries per page.
	 */
	auditLog: (req, res, page = 1, limit = 10) => {
		const normalized = normalizeAuditPageParams(page, limit);
		const result = auditService.getAuditLogPage(req.account, normalized.page, normalized.limit);
		const totalEntries = result.totalEntries;
		const totalPages = Math.ceil(totalEntries / normalized.limit);

		return res.render('pages/dashboard/account/audit-log', {
			title: res.__('account.audit.title'),
			auditLogRetentionEnabled: env.AUDIT_LOG.DO_CLEANUP,
			auditLogRetentionDays: env.AUDIT_LOG.RETENTION_DAYS,
			auditLog: result.entries,
			page: result.page,
			limit: normalized.limit,
			totalPages,
			totalEntries,
			pageNumbers: buildPageNumbers(result.page, totalPages),
		});
	},

	/**
	 * @description Renders the system audit log page.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {number} page - The page number.
	 * @param {number} limit - The maximum number of entries per page.
	 */
	systemAuditLog: (req, res, page = 1, limit = 10) => {
		const normalized = normalizeAuditPageParams(page, limit);
		const result = auditService.getSystemAuditLogPage(normalized.page, normalized.limit);
		const paginatedEntries = result.entries;
		const totalEntries = result.totalEntries;
		const totalPages = Math.ceil(totalEntries / normalized.limit);

		const accountTargetIds = new Set(
			paginatedEntries
				.filter((entry) => entry.targetType === 'account' && entry.targetId)
				.map((entry) => entry.targetId)
		);
		const serviceTargetIds = new Set(
			paginatedEntries
				.filter((entry) => entry.targetType === 'service' && entry.targetId)
				.map((entry) => entry.targetId)
		);
		const accountsById = accountTargetIds.size
			? new Map(accountService.getAll().map((account) => [account.id, account]))
			: new Map();
		const servicesById = serviceTargetIds.size
			? new Map(oidcClientService.list().map((client) => [client.client_id, client]))
			: new Map();

		const auditLog = paginatedEntries.map((entry) => {
			let targetName = entry.targetName ?? null;
			let targetDeleted = false;
			if (entry.targetId) {
				if (entry.targetType === 'account') {
					const account = accountsById.get(entry.targetId);
					targetDeleted = !account;
					if (account) targetName = account.username ?? targetName;
				} else if (entry.targetType === 'service') {
					const service = servicesById.get(entry.targetId);
					targetDeleted = !service;
					if (service) targetName = service.client_name ?? targetName;
				}
			}
			const sourceDeleted = Boolean(entry.accountId) && !entry.sourceUsername;
			return { ...entry, targetName, targetDeleted, sourceDeleted };
		});

		return res.render('pages/dashboard/system-audit-log', {
			title: res.__('title.system_audit_log'),
			auditLogRetentionEnabled: env.AUDIT_LOG.DO_CLEANUP,
			auditLogRetentionDays: env.AUDIT_LOG.RETENTION_DAYS,
			auditLog,
			page: result.page,
			limit: normalized.limit,
			totalPages,
			totalEntries,
			pageNumbers: buildPageNumbers(result.page, totalPages),
		});
	},

	/**
	 * @description Renders the user management page for a specific user.
	 * Allows the admin to manage user details, displaying any errors or pre-filled data.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} userId - The ID of the user to be managed.
	 * @param {JSON} [formData] - Data to pre-fill the form (optional).
	 * @param {JSON} [errors] - Any validation errors to display (optional).
	 */
	manageUser: (req, res, userId, formData = {}, errors = {}) => {
		return res.render('pages/dashboard/manage-user', {
			title: res.__('admin.user_manage.title'),
			errors: errors,
			formData: formData,
			managingAccount: accountService.find.withId(userId),
		});
	},

	/**
	 * @description Renders the invite sharing page.
	 * Displays the invite link and generates a QR code for the invite URL.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {String} invite - The invite code to be shared.
	 */
	inviteShare: async (req, res, invite) => {
		var inviteURL = extendUrl(env.BASE_URL, 'register', invite).href;
		return res.render('pages/dashboard/invite-share', {
			title: res.__('auth.invite.share_page.title'),
			invite: invite,
			inviteURL: inviteURL,
			inviteQR: await QRCode.toDataURL(inviteURL, { width: 300 }),
		});
	},
};
