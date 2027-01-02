import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../../../../../src/services/oidc-client.service.js', () => ({
	default: {
		exists: vi.fn(),
	},
}));

import oidcClientService from '../../../../../../../src/services/oidc-client.service.js';
import validators from '../../../../../../../src/validation/validators/dashboard/system-management/services/manage.service.get.validators.js';
import { mockReq, runValidators, errorFields } from '../../../../helpers.js';

describe('manage.service.get.validators', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('passes when client exists', async () => {
		oidcClientService.exists.mockReturnValue(true);
		const req = mockReq({ params: { id: 'my-client' } });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(true);
	});

	it('fails when id param is missing', async () => {
		const req = mockReq({ params: {} });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('id');
	});

	it('fails when id param is empty string', async () => {
		const req = mockReq({ params: { id: '' } });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('id');
	});

	it('fails when client does not exist', async () => {
		oidcClientService.exists.mockReturnValue(false);
		const req = mockReq({ params: { id: 'nonexistent-client' } });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('id');
	});

	it('fails when id contains invalid characters', async () => {
		oidcClientService.exists.mockReturnValue(true);
		const req = mockReq({ params: { id: 'bad<script>' } });
		const result = await runValidators(validators, req);
		expect(result.isEmpty()).toBe(false);
		expect(errorFields(result)).toContain('id');
		expect(oidcClientService.exists).not.toHaveBeenCalled();
	});

	it('checks existence through the OIDC client service', async () => {
		oidcClientService.exists.mockReturnValue(true);
		const req = mockReq({ params: { id: 'my-client' } });
		await runValidators(validators, req);
		expect(oidcClientService.exists).toHaveBeenCalledWith('my-client');
	});
});
