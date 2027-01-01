import { RateLimiterMemory } from 'rate-limiter-flexible';
import sharedRenderer from '../renderers/shared.renderer.js';
import env from '../helpers/env.js';

const loginRecoveryRateLimiterConfig = {
	points: env.RATE_LIMITER.MAX_LOGIN_ATTEMPTS,
	duration: 60 * 60,
	blockDuration: 60 * 60,
};

const registerInviteWelcomeRequestRateLimiterConfig = {
	points: env.RATE_LIMITER.MAX_REGISTER_INVITE_ATTEMPTS,
	duration: 60 * 60 * 2,
	blockDuration: 60 * 60 * 2,
};

const ipRateLimiterConfig = {
	points: env.RATE_LIMITER.MAX_GLOBAL_ATTEMPTS,
	duration: 60 * 60,
	blockDuration: 60 * 60,
};

const twoFactorLoginRateLimiterConfig = {
	points: env.RATE_LIMITER.MAX_TWOFACTOR_ATTEMPTS,
	duration: 60 * 60,
	blockDuration: 60 * 60,
};

const loginRecoveryRateLimiter = new RateLimiterMemory(loginRecoveryRateLimiterConfig);
const registerInviteWelcomeRequestRateLimiter = new RateLimiterMemory(registerInviteWelcomeRequestRateLimiterConfig);
const ipRateLimiter = new RateLimiterMemory(ipRateLimiterConfig);
const twoFactorLoginRateLimiter = new RateLimiterMemory(twoFactorLoginRateLimiterConfig);

/**
 * @description Creates a rate limiter middleware.
 * @param {RateLimiterMemory} rateLimiter - The rate limiter instance.
 * @param {Function} keyGenerator - Function to generate a unique key for each request.
 * @param {string} customMessage - Custom message to return on rate limit rejection.
 * @returns {Function} Middleware function for rate limiting.
 */
const createRateLimiterMiddleware = (rateLimiter, keyGenerator, customMessage) => {
	return async (req, res, next) => {
		const key = keyGenerator(req);
		try {
			await rateLimiter.consume(key);
			next();
		} catch (rejRes) {
			if (rejRes instanceof Error) {
				throw rejRes;
			} else {
				sharedRenderer.rateLimiter(res, rejRes.msBeforeNext, customMessage);
			}
		}
	};
};

// Key generators
const getClientIp = (req) => req.ip || '';
const loginRecoveryKeyGenerator = (req) => {
	const username = typeof req.body?.username === 'string' ? req.body.username : '';
	return `${getClientIp(req)}|${username}`;
};
const registerInviteWelcomeRequestKeyGenerator = (req) => getClientIp(req);
const ipKeyGenerator = (req) => getClientIp(req);
const twoFactorKeyGenerator = (req) => req.session?.twoFactorLogin?.accountId ?? getClientIp(req);

// Custom messages
const loginMessage = 'rate_limiter.too_many.login';
const recoveryMessage = 'rate_limiter.too_many.recovery';
const registerInviteWelcomeRequestMessage = 'rate_limiter.too_many.invite_welcome';
const ipRateLimitMessage = 'rate_limiter.too_many.ip';
const twoFactorLoginMessage = 'rate_limiter.too_many.two_factor';

// Middleware instances
const loginRateLimiterMiddleware = createRateLimiterMiddleware(
	loginRecoveryRateLimiter,
	loginRecoveryKeyGenerator,
	loginMessage
);
const recoveryRateLimiterMiddleware = createRateLimiterMiddleware(
	loginRecoveryRateLimiter,
	loginRecoveryKeyGenerator,
	recoveryMessage
);
const registerInviteWelcomeRequestRateLimiterMiddleware = createRateLimiterMiddleware(
	registerInviteWelcomeRequestRateLimiter,
	registerInviteWelcomeRequestKeyGenerator,
	registerInviteWelcomeRequestMessage
);
const ipRateLimiterMiddleware = createRateLimiterMiddleware(ipRateLimiter, ipKeyGenerator, ipRateLimitMessage);
const twoFactorLoginRateLimiterMiddleware = createRateLimiterMiddleware(
	twoFactorLoginRateLimiter,
	twoFactorKeyGenerator,
	twoFactorLoginMessage
);

export {
	loginRateLimiterMiddleware,
	recoveryRateLimiterMiddleware,
	registerInviteWelcomeRequestRateLimiterMiddleware,
	ipRateLimiterMiddleware,
	twoFactorLoginRateLimiterMiddleware,
};
