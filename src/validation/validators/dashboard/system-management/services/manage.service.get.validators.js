import { param } from 'express-validator';
import localize from '../../../../localize.js';
import oidcClientService from '../../../../../services/oidc-client.service.js';

export default [
	param('id')
		.exists({ checkFalsy: true })
		.withMessage(localize('adapter.id.required'))
		.bail()
		.isString()
		.withMessage(localize('adapter.id.invalid'))
		.bail()
		.trim()
		.matches(/^[A-Za-z0-9._:-]{1,64}$/)
		.withMessage(localize('adapter.id.invalid'))
		.bail()
		.custom(async (value, { req }) => {
			if (!oidcClientService.exists(value)) throw new Error(req.__('adapter.client.not_found'));
			return true;
		}),
];
