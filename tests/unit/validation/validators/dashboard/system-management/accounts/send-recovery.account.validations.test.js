import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../../../../../src/services/account.service.js', () => ({
	default: {
		password: { check: vi.fn() },
	},
}));

import accountService from '../../../../../../../src/services/account.service.js';
import validators from '../../../../../../../src/validation/validators/dashboard/system-management/accounts/send-recovery.account.validations.js';
import { mockReq, runValidators, errorFields } from '../../../../helpers.js';

const mockAccount = { id: 'admin-1' };

describe('send-recovery.account.validations', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('passes with correct admin password and valid email', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({
			body: { recoveryAdminPassword: 'correct-password', email: 'user@example.com' },
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(true);
	});

	it('fails when admin password is missing', async () => {
		const req = mockReq({
			body: { email: 'user@example.com' },
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('recoveryAdminPassword');
	});

	it('fails when admin password is incorrect', async () => {
		accountService.password.check.mockResolvedValue(false);
		const req = mockReq({
			body: { recoveryAdminPassword: 'wrong', email: 'user@example.com' },
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('recoveryAdminPassword');
	});

	it('fails when email is invalid', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({
			body: { recoveryAdminPassword: 'correct-password', email: 'not-an-email' },
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('email');
	});
});
