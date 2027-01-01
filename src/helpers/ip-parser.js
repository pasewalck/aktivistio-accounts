import logger from './logger.js';

/**
 * @description Parses an IP Address from supplied request
 * @param {import("express").Request} req - The request to parse
 * @returns {String|null} The IP Address found or null if not found
 */
export function parseIP(req) {
	try {
		// Use Express req.ip so proxy trust is controlled by the app's trust proxy setting
		const ip = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || null;

		if (!ip) {
			logger.warn('Unable to obtain IP Address from request');
		}
		return ip;
	} catch (error) {
		logger.warn('Error while obtaining IP Address from request:', error);
		return null;
	}
}
