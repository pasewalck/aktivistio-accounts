import { body } from 'express-validator';
import usernameExistsValidator from '../../util-validators/username-exists.validator.js';
import accountService from '../../../services/account.service.js';
import localize from '../../localize.js';
import env from '../../../helpers/env.js';

export default [
	usernameExistsValidator(body('username')),
	body('password')
		.exists({ checkFalsy: true })
		.bail()
		.isString()
		.bail()
		.isLength({ max: env.MAX_PASSWORD_LENGTH })
		.withMessage(localize('validation.password.too_long', env.MAX_PASSWORD_LENGTH))
		.bail()
		.if(
			body('username')
				.toLowerCase()
				.custom((value) => accountService.find.withUsername(value))
		)
		.custom(async (value, { req }) => {
			if (await accountService.checkLogin(req.body.username, value)) return true;
			else throw Error(req.__('validation.login.password_incorrect'));
		}),
];
