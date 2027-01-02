import session from 'express-session';
import betterSqlite3SessionStore from 'better-sqlite3-session-store';

import { generateAsciiSecret } from '../helpers/generate-secrets.js';
import { initDatabase } from '../helpers/database.js';

import secretService from '../services/secret.service.js';
import env from '../helpers/env.js';

// Create a session store using better-sqlite3
const SqliteStore = betterSqlite3SessionStore(session);

// Initialize the database for session storage
const { db } = initDatabase('sessions', env.DATABASE_ENCRYPTION.KEYS.SESSIONS);

/**
 * @description Regenerates the short-lived Express session and sets the provided data.
 * Always rotating the session ID defends against session fixation when storing new state.
 * @param {import("express").Request} req - The request object.
 * @param {Object} [data={}] - Session data to set on the new session.
 * @returns {Promise<Object>} - The regenerated session.
 */
export async function setSession(req, data = {}) {
	if (typeof req.session?.regenerate !== 'function') {
		if (!req.session) req.session = {};
		Object.assign(req.session, data);
		return req.session;
	}

	await new Promise((resolve, reject) => {
		req.session.regenerate((error) => (error ? reject(error) : resolve()));
	});
	Object.assign(req.session, data);
	return req.session;
}

/**
 * @description Middleware for managing user sessions in the application.
 * This middleware uses SQLite for session storage and configures various session options.
 * @type {import("express-session").SessionOptions}
 */
const shortSessionMiddleware = session({
	store: new SqliteStore({
		client: db,
		expired: {
			clear: true,
			intervalMs: 5 * 60 * 1000, // Clear expired sessions every 15 minutes
		},
	}),
	cookie: {
		secure: env.IS_SECURE_CONTEXT, // Use secure cookies in secure contexts
		httpOnly: true, // Prevent client-side JavaScript from accessing the cookie
		sameSite: 'lax', // Mitigate CSRF for session cookies
		maxAge: 10 * 60 * 1000, // Session timeout set to 10 minutes
	},
	name: 'express-session', // Name of the session cookie
	secret: await secretService.getEntries('EXPRESS_SESSION_SECRET', () => generateAsciiSecret(40), {
		lifeTime: 120,
		graceTime: 2,
	}),
	resave: false, // Do not rewrite unchanged sessions
	saveUninitialized: false, // Do not persist anonymous sessions
	proxy: env.IS_BEHIND_PROXY, // Trust the proxy if the app is behind one
});

export default shortSessionMiddleware;
