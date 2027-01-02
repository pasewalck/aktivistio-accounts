import { doubleCsrf } from 'csrf-csrf';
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

/**
 * @description Configuration for CSRF protection middleware.
 * Uses a stateless identifier so tokens remain valid across login session regeneration.
 * @type {Object}
 */
const { generateCsrfToken, validateRequest } = doubleCsrf({
	getSecret: () => secrets,
	cookieName: env.IS_SECURE_CONTEXT ? '__Host-psifi.x-csrf-token' : 'psifi.x-csrf-token',
	cookieOptions: csrfCookieOptions,
	size: 64,
	ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
	getSessionIdentifier: () => 'stateless',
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
	if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || validateRequest(req)) {
		res.locals.csrfToken = generateCsrfToken(req, res);
		next();
	} else {
		throw new ClientError('Invalid CSRF token.');
	}
};

export default csrfProtection;
