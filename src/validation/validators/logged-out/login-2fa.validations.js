import { body } from 'express-validator';

import localize from '../../localize.js';
import accountService from '../../../services/account.service.js';

export default [
	body('token')
		.notEmpty()
		.withMessage(localize('validation.two_factor.token.required'))
		.escape()
		.isInt()
		.withMessage(localize('validation.two_factor.token.format_invalid'))
		.custom((value, { req }) => {
			const account = accountService.find.withId(req.session.twoFactorLogin?.accountId);
			return !!account?.isActive && accountService.twoFactorAuth.check(account, value);
		})
		.withMessage(localize('validation.two_factor.token.verification_failed')),
	body('twoFactorLoginToken')
		.notEmpty()
		.withMessage(localize('validation.two_factor.login_token.required'))
		.escape()
		.custom((value, { req }) => req.session.twoFactorLogin?.loginToken == value),
];
