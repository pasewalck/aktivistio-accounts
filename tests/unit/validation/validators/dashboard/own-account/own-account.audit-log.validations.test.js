import { describe, it, expect } from 'vitest';
import validators from '../../../../../../src/validation/validators/dashboard/own-account/own-account.audit-log.validations.js';
import { mockReq, runValidators } from '../../../helpers.js';

describe('own-account.audit-log.validations', () => {
	it('passes with valid page and limit values and converts them to integers', async () => {
		const req = mockReq({ query: { page: '3', limit: '25' } });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(true);
		expect(typeof req.query.page).toBe('number');
		expect(req.query.page).toBe(3);
		expect(typeof req.query.limit).toBe('number');
		expect(req.query.limit).toBe(25);
	});
});
