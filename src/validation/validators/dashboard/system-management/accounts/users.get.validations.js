import { query } from 'express-validator';
import localize from '../../../../localize.js';

export default [
	query('search').isString().trim().escape().optional().default(''),
	query('page')
		.isInt({ min: 1, max: 1000000 })
		.withMessage(localize('validation.pagination.page_invalid'))
		.toInt()
		.optional()
		.default(1),
	query('limit')
		.isInt({ min: 1, max: 1000 })
		.withMessage(localize('validation.pagination.limit_invalid'))
		.toInt()
		.optional()
		.default(10),
];
