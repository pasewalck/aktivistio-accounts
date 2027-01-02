import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../../../../../src/services/account.service.js', () => ({
	default: {
		password: { check: vi.fn() },
	},
}));

vi.mock('../../../../../../../src/services/oidc-client.service.js', () => ({
	default: {
		exists: vi.fn(),
	},
}));

import accountService from '../../../../../../../src/services/account.service.js';
import oidcClientService from '../../../../../../../src/services/oidc-client.service.js';
import validators from '../../../../../../../src/validation/validators/dashboard/system-management/services/manage.service.update.validations.js';
import { mockReq, runValidators, errorFields } from '../../../../helpers.js';

const mockAccount = { id: 'admin-1' };
const validBody = {
	adminPassword: 'correct-password',
	client_id: 'my-client',
	client_name: 'My Client',
	application_type: 'web',
	token_endpoint_auth_method: 'client_secret_basic',
	grant_types: ['authorization_code'],
	response_types: ['code'],
	redirect_uris: 'https://example.com/callback',
	post_logout_redirect_uris: 'https://example.com/logout',
	client_uri: 'https://example.com',
	initiate_login_uri: 'https://example.com/login',
	logo_uri: 'https://example.com/logo.png',
	advanced: '{}',
};

describe('manage.service.update.validations', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		oidcClientService.exists.mockReturnValue(false);
	});

	it('passes with correct password and valid client fields', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({ body: { ...validBody }, params: {}, account: mockAccount });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(true);
	});

	it('passes when updating the same client', async () => {
		accountService.password.check.mockResolvedValue(true);
		oidcClientService.exists.mockReturnValue(true);
		const req = mockReq({
			body: { ...validBody },
			params: { id: 'my-client' },
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(true);
	});

	it('fails when adminPassword is missing', async () => {
		const body = { ...validBody };
		delete body.adminPassword;
		const req = mockReq({ body, params: {}, account: mockAccount });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('adminPassword');
	});

	it('fails when password is incorrect', async () => {
		accountService.password.check.mockResolvedValue(false);
		const req = mockReq({
			body: { ...validBody, adminPassword: 'wrong' },
			params: {},
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('adminPassword');
	});

	it('fails when client_id is missing', async () => {
		accountService.password.check.mockResolvedValue(true);
		const body = { ...validBody };
		delete body.client_id;
		const req = mockReq({ body, params: {}, account: mockAccount });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('client_id');
	});

	it('fails when client_id conflicts with an existing client', async () => {
		accountService.password.check.mockResolvedValue(true);
		oidcClientService.exists.mockReturnValue(true);
		const req = mockReq({ body: { ...validBody }, params: {}, account: mockAccount });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('client_id');
	});

	it('fails when redirect_uris are missing for authorization_code', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({
			body: { ...validBody, redirect_uris: '' },
			params: {},
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('redirect_uris');
	});

	it('fails when redirect_uris contain an unsafe scheme', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({
			body: { ...validBody, redirect_uris: 'javascript:alert(1)' },
			params: {},
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('redirect_uris');
	});

	it('fails when advanced JSON conflicts with managed fields', async () => {
		accountService.password.check.mockResolvedValue(true);
		const req = mockReq({
			body: { ...validBody, advanced: JSON.stringify({ client_secret: 'x' }) },
			params: {},
			account: mockAccount,
		});
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('advanced');
	});
});
