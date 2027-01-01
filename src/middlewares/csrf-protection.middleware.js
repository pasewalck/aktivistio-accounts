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

/**
 * @description Returns a stable session-bound identifier for CSRF token binding.
 * @param {import("express").Request} req - The request object.
 * @returns {String} - The CSRF session identifier.
 */
const getCsrfSessionIdentifier = (req) => {
	if (!req.session) return '';
	if (!req.session.csrfIdentifier) req.session.csrfIdentifier = randomUUID();
	return req.session.csrfIdentifier;
};

/**
 * @description Configuration for CSRF protection middleware.
 * @type {Object}
 */
const { generateCsrfToken, validateRequest } = doubleCsrf({
	getSecret: () => secrets,
	cookieName: env.IS_SECURE_CONTEXT ? '__Host-psifi.x-csrf-token' : 'psifi.x-csrf-token',
	cookieOptions: {
		sameSite: 'strict',
		path: '/',
		httpOnly: true,
		maxAge: 24 * 60 * 60 * 1000, // set max age to 1 day
		secure: env.IS_SECURE_CONTEXT,
	},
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
	if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || validateRequest(req)) {
		res.locals.csrfToken = generateCsrfToken(req, res);
		next();
	} else {
		throw new ClientError('Invalid CSRF token.');
	}
};

export default csrfProtection;
