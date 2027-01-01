import accountService from '../../services/account.service.js';
import localize from '../localize.js';
import env from '../../helpers/env.js';

/**
 * @param {import("express-validator").ValidationChain} [validationChain]
 * @returns {import("express-validator").ValidationChain}
 */
export default (validationChain) => {
	return validationChain
		.exists({ checkFalsy: true })
		.bail()
		.withMessage(localize('validation.password.required'))
		.isString()
		.bail()
		.isLength({ max: env.MAX_PASSWORD_LENGTH })
		.withMessage(localize('validation.password.too_long', env.MAX_PASSWORD_LENGTH))
		.bail()
		.custom(async (value, { req }) => {
			if (await accountService.password.check(req.account, value)) return true;
			else throw new Error(req.__('validation.password.incorrect'));
		});
};
