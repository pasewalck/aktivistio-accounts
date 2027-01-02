import logger from './logger.js';
import { parseBoolean } from './parse-boolean.js';

logger.info('Loaded environment variables to memory');

/**
 * @description Load a variable from the environment configuration.
 * @param {String} name - The name of the environment variable to load.
 * @param {{default: *, warning: Boolean, parse: Function}} options - Options for loading the variable.
 * @param {any} options.default - The default value to return if the variable is not set.
 * @param {Boolean} options.warning - Whether to log a warning if the variable is missing.
 * @param {Function} options.parse - Optional function for parsing the value of the variable.
 * @returns {*} The value of the environment variable, the parsed value, or the default value.
 */
function load(name, options = {}) {
	const rawValue = process.env[name]?.trim();

	// Check if the environment variable is defined
	if (rawValue === undefined) {
		if (options.warning) {
			logger.warn(`Missing environment variable "${name}"`);
		}
		return options.default; // Return the default value if the variable is not set
	} else {
		// If a parse function is provided, attempt to parse the raw value
		if (options.parse) {
			try {
				return options.parse(rawValue); // parse the raw value and return value
			} catch (error) {
				logger.error(`Error parsing environment variable "${name}": ${error.message}`);
				return options.default; // Return the default value on parse error
			}
		} else {
			return rawValue; // Return the raw value if no parsing is needed
		}
	}
}

// Exporting configuration settings loaded from environment variables
export default {
	APPLICATION_NAME: load('APP_NAME', { default: 'Unnamed Application' }),
	APPLICATION_LOGO: `configuration/${load('APP_LOGO', { default: 'app-logo.jpeg' })}`,
	BASE_URL: new URL(load('BASE_URL', { default: 'http://localhost:3000', warning: true })),
	PORT: load('PORT', { default: 3000, parse: Number }),
	SUPPORT_EMAIL: load('SUPPORT_EMAIL', { default: null }),
	MAX_PASSWORD_LENGTH: load('MAX_PASSWORD_LENGTH', {
		default: 128,
		parse: (value) => {
			const parsed = Number(value);
			if (!Number.isSafeInteger(parsed) || parsed < 1) {
				throw new Error('MAX_PASSWORD_LENGTH must be a positive integer');
			}
			return parsed;
		},
	}),
	RATE_LIMITER: {
		USE_GLOBAL_PROTECTION: load('USE_GLOBAL_PROTECTION_RATE_LIMITER', {
			default: false,
			parse: parseBoolean,
		}),
		MAX_LOGIN_ATTEMPTS: load('RATE_LIMIT_LOGIN_COUNT', { default: 20, parse: Number }),
		MAX_GLOBAL_ATTEMPTS: load('RATE_LIMIT_GLOBAL_ATTEMPTS', { default: 3000, parse: Number }),
		MAX_TWOFACTOR_ATTEMPTS: load('RATE_LIMIT_TWOFACTOR_ATTEMPTS', { default: 10, parse: Number }),
		MAX_REGISTER_INVITE_ATTEMPTS: load('RATE_LIMIT_REGISTER_INVITE_ATTEMPTS', { default: 200, parse: Number }),
	},
	IS_SECURE_CONTEXT: load('IS_SECURE', { default: false, parse: parseBoolean }),
	IS_BEHIND_PROXY: load('IS_BEHIND_PROXY', { default: false, parse: parseBoolean }),
	WHITELISTED_MAIL_PROVIDERS: load('WHITELISTED_MAIL_PROVIDERS', {
		default: [],
		warning: true,
		parse: (value) =>
			value
				.split(',')
				.map((provider) => provider.trim())
				.filter(Boolean), // Parse comma-separated values
	}),
	DEBUG_DATABASE: load('DEBUG_DATABASE', { default: false, parse: parseBoolean }),
	USE_LAUNCHER: load('USE_LAUNCHER', { default: false, parse: parseBoolean }),
	DATABASE_BACKUPS: {
		DO: load('DO_DATABASE_BACKUPS', { default: true, parse: parseBoolean }),
		CRON: load('DATABASE_BACKUP_CRON', { default: '0 0 * * *' }),
		RETENTION_DAYS: load('DATABASE_BACKUP_RETENTION_DAYS', { default: 4, parse: Number }),
	},
	AUDIT_LOG: {
		DO_CLEANUP: load('DO_AUDIT_LOG_CLEANUP', { default: true, parse: parseBoolean }),
		RETENTION_DAYS: load('AUDIT_LOG_RETENTION_DAYS', {
			default: 365,
			parse: (value) => {
				const parsed = Number(value);
				if (!Number.isSafeInteger(parsed) || parsed < 1) {
					throw new Error('AUDIT_LOG_RETENTION_DAYS must be a positive integer');
				}
				return parsed;
			},
		}),
	},
	DATABASE_ENCRYPTION: {
		USE: load('USE_DATABASE_ENCRYPTION', { default: false, parse: parseBoolean }),
		KEYS: {
			DATA: load('DATABASE_KEY_DATA'),
			OIDC: load('DATABASE_KEY_OIDC'),
			SECRETS: load('DATABASE_KEY_SECRETS'),
			SESSIONS: load('DATABASE_KEY_SESSIONS'),
		},
	},

	MAIL: {
		HOST: load('MAIL_HOST', { warning: true }),
		USER: load('MAIL_USER', { warning: true }),
		PASS: load('MAIL_PASS', { warning: true }),
		SECURE: load('MAIL_SECURE', { default: true, parse: parseBoolean }),
		PORT: load('MAIL_PORT', { default: 465, parse: Number }),
		SENDER_DISPLAY_NAME: load('MAIL_SENDER_DISPLAY_NAME', {
			default: 'Unnamed Application',
			warning: true,
		}),
	},
	DEFAULT: {
		SUPERADMIN_PASSWORD: load('SUPERADMIN_DEFAULT_PASSWORD', { default: null }),
	},
	MONITOR: {
		LOG_REGULARLY: load('MONITOR_LOG_REGULARLY', { default: true, parse: parseBoolean }),
		MONITOR_LAG: load('MONITOR_LAG', { default: true, parse: parseBoolean }),
	},
};
