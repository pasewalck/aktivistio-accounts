import { doubleCsrf } from 'csrf-csrf';
import { randomUUID } from 'node:crypto';
import secretService from '../services/secret.service.js';
import { generateAsciiSecret } from '../helpers/generate-secrets.js';
import { ClientError } from '../models/errors.js';
import env from '../helpers/env.js';

// Retrieve or generate one or more CSRF secrets
const secrets = await secretService.getEntries('CSRF_SECRET', () => generateAsciiSecret(40), {
	lifeTime: 120,
	graceTime: 2,
});

const csrfCookieOptions = {
	sameSite: 'strict',
	path: '/',
	httpOnly: true,
	maxAge: 24 * 60 * 60 * 1000, // set max age to 1 day
	secure: env.IS_SECURE_CONTEXT,
};

const csrfSessionCookieName = env.IS_SECURE_CONTEXT ? '__Host-psifi.x-csrf-id' : 'psifi.x-csrf-id';

/**
 * @description Returns the dedicated CSRF identifier, independent of the login session.
 * @param {import("express").Request} req - The request object.
 * @returns {String} - The CSRF session identifier.
 */
const getCsrfSessionIdentifier = (req) => req.csrfSessionIdentifier ?? '';

/**
 * @description Configuration for CSRF protection middleware.
 * @type {Object}
 */
const { generateCsrfToken, validateRequest } = doubleCsrf({
	getSecret: () => secrets,
	cookieName: env.IS_SECURE_CONTEXT ? '__Host-psifi.x-csrf-token' : 'psifi.x-csrf-token',
	cookieOptions: csrfCookieOptions,
	size: 64,
	ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
	getSessionIdentifier: getCsrfSessionIdentifier,
	getCsrfTokenFromRequest: (req) => req.body?._csrf ?? req.headers['x-csrf-token'],
	errorConfig: {
		statusCode: 403,
		message: 'Invalid CSRF token.',
		code: 'EBADCSRFTOKEN',
	},
});

/**
 * @description Middleware to apply CSRF protection to incoming requests.
 * @param {import("express").Request} req - The request object.
 * @param {import("express").Response} res - The response object.
 * @param {import("express").NextFunction} next - The next middleware function.
 */
const csrfProtection = (req, res, next) => {
	// Keep the CSRF identifier in its own cookie so login session regeneration does not invalidate tokens
	const existingIdentifier = req.cookies?.[csrfSessionCookieName];
	if (typeof existingIdentifier === 'string' && existingIdentifier.length > 0) {
		req.csrfSessionIdentifier = existingIdentifier;
	} else {
		req.csrfSessionIdentifier = randomUUID();
		res.cookie(csrfSessionCookieName, req.csrfSessionIdentifier, csrfCookieOptions);
	}

	if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || validateRequest(req)) {
		res.locals.csrfToken = generateCsrfToken(req, res);
		next();
	} else {
		throw new ClientError('Invalid CSRF token.');
	}
};

export default csrfProtection;
