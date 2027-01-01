import { hasPermission, Permission, Role } from '../models/roles.js';

import provider from '../helpers/oidc/provider.js';
import accountService from '../services/account.service.js';
import { extendUrl } from '../helpers/url.js';
import env from '../helpers/env.js';

/**
 * @description Retrieves the OIDC session for the given request and response.
 * @param {import("express").Request} req - The request object.
 * @param {import("express").Response} res - The response object.
 * @returns {Promise<provider.Session>} The session object.
 */
async function getOIDCSession(req, res) {
	return await provider.Session.get(provider.createContext(req, res));
}

/**
 * @description Retrieves the session and active account for the request, destroying sessions for inactive/missing accounts.
 * @param {import("express").Request} req - The request object.
 * @param {import("express").Response} res - The response object.
 * @returns {Promise<{session: provider.Session, account: Object|null}>} The session and active account.
 */
async function getActiveSessionAccount(req, res) {
	const session = await getOIDCSession(req, res);
	if (!session.accountId) return { session, account: null };

	const account = await accountService.find.withId(session.accountId);
	if (!account || !account.isActive) {
		if (typeof session.destroy === 'function') await session.destroy();
		return { session, account: null };
	}

	return { session, account };
}

/**
 * @description Middleware to authenticate users and set account information in the request.
 * If the user is not signed in, they are redirected to the login page.
 * @param {import("express").Request} req - The request object.
 * @param {import("express").Response} res - The response object.
 * @param {import("express").NextFunction} next - The next middleware function.
 */
export async function userAuthMiddleware(req, res, next) {
	const { session, account } = await getActiveSessionAccount(req, res);

	// Redirect to login if not signed in or account is inactive. Else modify request and response
	if (!account) {
		res.redirect(extendUrl(env.BASE_URL, 'login').href);
		return;
	}

	// Set account information in the request
	req.account = account;
	req.loginTs = session.loginTs;

	// Set account options in response locals to be used in ejsrendering
	res.locals.account = account;
	res.locals.Role = Role;
	res.locals.Permission = Permission;
	res.locals.hasPermission = hasPermission;

	next();
}

/**
 * @description Middleware to redirect signed-in users away from login or registration pages.
 * @param {import("express").Request} req - The request object.
 * @param {import("express").Response} res - The response object.
 * @param {import("express").NextFunction} next - The next middleware function.
 */
export async function userAuthMiddlewareReverse(req, res, next) {
	const { account } = await getActiveSessionAccount(req, res);

	if (account) {
		res.redirect(extendUrl(env.BASE_URL).href);
	} else {
		next();
	}
}
