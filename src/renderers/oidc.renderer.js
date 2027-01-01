/**
 * @typedef {import("express").Request} Request
 */

/**
 * @typedef {import("express").Response} Response
 */

export default {
	/**
	 * @description Renders the consent page for login authorization.
	 * Displays the requested scopes and claims for the user to authorize.
	 * @param {Request} req - The request object.
	 * @param {Response} res - The response object.
	 * @param {string} uid - The unique identifier for the interaction session.
	 * @param {string} clientId - The ID of the client requesting authorization.
	 * @param {Object} [details={}] - Requested scopes and claims from the OIDC interaction prompt.
	 */
	consent: (req, res, uid, clientId, details = {}) => {
		const ignoredClaims = new Set(['sub', 'sid', 'auth_time', 'acr', 'amr', 'iss']);
		const missingOIDCScope = details.missingOIDCScope || [];
		const scopes = missingOIDCScope.filter((scope) => scope !== 'openid' && scope !== 'offline_access');
		const claims = (details.missingOIDCClaims || []).filter((claim) => !ignoredClaims.has(claim));
		const resourceScopes = Object.entries(details.missingResourceScopes || {});
		const authorizationDetails = details.rar || [];
		const offlineAccess = missingOIDCScope.includes('offline_access');
		const hasRequestedDetails =
			scopes.length > 0 ||
			claims.length > 0 ||
			resourceScopes.length > 0 ||
			authorizationDetails.length > 0 ||
			offlineAccess;

		return res.render('pages/oidc/consent', {
			title: res.__('title.authorize'),
			clientId,
			details: {
				scopes,
				claims,
				resourceScopes,
				authorizationDetails,
				offlineAccess,
				hasRequestedDetails,
			},
			urls: {
				action: `/interaction/${uid}/confirm/`,
				abort: `/interaction/${uid}/abort/`,
			},
			layout: 'layouts/centered',
		});
	},
};
