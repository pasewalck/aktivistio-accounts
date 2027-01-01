import { body } from 'express-validator';
import localize from '../../../localize.js';
import { hasPermission, Permission } from '../../../../models/roles.js';

export default [
	body('count')
		.exists()
		.withMessage(localize('validation.count.required'))
		.isInt({ gt: 0, max: 1000 })
		.withMessage(localize('validation.count.range', 1000))
		.toInt(),
	body('inviteMode')
		.optional({ checkFalsy: true })
		.isString()
		.withMessage(localize('validation.invite.mode_invalid'))
		.isIn(['private', 'system'])
		.withMessage(localize('validation.invite.mode_invalid'))
		.custom(
			(value, { req }) => value !== 'system' || hasPermission(req.account.role, Permission.MANAGE_SYSTEM_INVITES)
		)
		.withMessage(localize('validation.invite.system_permission_denied')),
	body('label').optional({ checkFalsy: true }).escape(),
	body('date').optional({ checkFalsy: true }).isDate().withMessage(localize('validation.date.invalid')).toDate(),
];
