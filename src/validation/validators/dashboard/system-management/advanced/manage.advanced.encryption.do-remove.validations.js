import { body } from 'express-validator';
import localize from '../../../../localize.js';
import { checkKeyslotPassword, getKeysSlots } from '../../../../../services/launcher.service.js';
import env from '../../../../../helpers/env.js';

export default [
	body('idIndex')
		.exists({ checkFalsy: true })
		.withMessage(localize('validation.advanced.encryption.idIndex.required'))
		.bail()
		.escape()
		.isNumeric()
		.toInt()
		.withMessage(localize('validation.advanced.encryption.idIndex.format'))
		.bail()
		.custom((value) => {
			const keySlotsIndecies = getKeysSlots().map((v) => v.idIndex);
			return keySlotsIndecies.indexOf(value) != -1;
		})
		.withMessage(localize('validation.advanced.encryption.idIndex.invalid')),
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
];
