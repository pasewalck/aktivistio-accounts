import { body } from 'express-validator';
import localize from '../../../../localize.js';
import { checkKeyslotPassword } from '../../../../../services/launcher.service.js';
import createPasswordValidator from '../../../../util-validators/create-password.validator.js';
import env from '../../../../../helpers/env.js';

export default [
	body('passwordCurrent')
		.exists({ checkFalsy: true })
		.bail()
		.withMessage(localize('validation.password.required'))
		.isString()
		.bail()
		.isLength({ max: env.MAX_PASSWORD_LENGTH })
		.withMessage(localize('validation.password.too_long', env.MAX_PASSWORD_LENGTH))
		.bail()
		.custom(async (value, { req }) => {
			if (checkKeyslotPassword(value)) return true;
			else throw new Error(req.__('validation.password.incorrect'));
		}),
	body('name').optional({ checkFalsy: true }).escape(),
	createPasswordValidator(body('password')),
];
