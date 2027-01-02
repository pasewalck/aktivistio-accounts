import { body } from 'express-validator';

import localize from '../../../localize.js';
import invitesService from '../../../../services/invites.service.js';
import { hasPermission, Permission } from '../../../../models/roles.js';

export default [
	body('code')
		.exists({ checkFalsy: true })
		.withMessage(localize('validation.invite.code.required'))
		.bail()
		.escape()
		.isAlphanumeric()
		.withMessage(localize('validation.invite.code.format_invalid'))
		.bail()
		.custom((value, { req }) => {
			const invite = invitesService.getByCode(value, { includeConsumed: true });
			if (!invite) return false;
			if (invite.isSystemInvite()) {
				return hasPermission(req.account.role, Permission.MANAGE_SYSTEM_INVITES);
			}
			return invite.linkedAccount?.id === req.account.id;
		})
		.withMessage(localize('validation.invite.code.invalid')),
];
