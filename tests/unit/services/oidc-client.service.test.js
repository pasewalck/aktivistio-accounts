import { describe, it, expect, afterEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import oidcClientService from '../../../src/services/oidc-client.service.js';
import { validateClientInput } from '../../../src/validation/oidc-client-validation.js';

const createdIds = [];

const makeId = () => `test-${randomUUID()}`;

const makeInput = (overrides = {}) => ({
	client_id: makeId(),
	client_name: 'Test Client',
	application_type: 'web',
	token_endpoint_auth_method: 'client_secret_basic',
	grant_types: ['authorization_code'],
	response_types: ['code'],
	redirect_uris: ['https://example.com/callback'],
	post_logout_redirect_uris: ['https://example.com/logout'],
	client_uri: 'https://example.com',
	initiate_login_uri: 'https://example.com/login',
	logo_uri: 'https://example.com/logo.png',
	advanced: '{}',
	...overrides,
});

describe('oidc-client.service', () => {
	afterEach(() => {
		while (createdIds.length) oidcClientService.remove(createdIds.pop());
	});

	it('creates a confidential client, generates a secret once, and hides it from admin views', () => {
		const input = makeInput();
		const result = oidcClientService.create(input);
		createdIds.push(result.client.client_id);

		expect(typeof result.secret).toBe('string');
		expect(result.secret.length).toBeGreaterThanOrEqual(32);
		expect(result.client.hasSecret).toBe(true);
		expect(result.client).not.toHaveProperty('client_secret');
		expect(oidcClientService.findForAdmin(input.client_id)).not.toHaveProperty('client_secret');
		expect(oidcClientService.list().find((client) => client.client_id === input.client_id)).not.toHaveProperty(
			'client_secret'
		);
		expect(oidcClientService.findMetadata(input.client_id).client_secret).toBe(result.secret);
	});

	it('creates a public client without a secret', () => {
		const input = makeInput({
			application_type: 'native',
			token_endpoint_auth_method: 'none',
		});
		const result = oidcClientService.create(input);
		createdIds.push(result.client.client_id);

		expect(result.secret).toBeNull();
		expect(result.client.hasSecret).toBe(false);
		expect(oidcClientService.findMetadata(input.client_id)).not.toHaveProperty('client_secret');
	});

	it('preserves the secret on normal updates', () => {
		const input = makeInput();
		const created = oidcClientService.create(input);
		createdIds.push(input.client_id);

		const updated = oidcClientService.update(input.client_id, {
			...input,
			client_name: 'Updated Client',
			redirect_uris: ['https://example.com/new-callback'],
		});
		expect(updated.secret).toBeNull();
		expect(oidcClientService.findMetadata(input.client_id).client_secret).toBe(created.secret);
		expect(oidcClientService.findMetadata(input.client_id).client_name).toBe('Updated Client');
	});

	it('clears the secret when moved to a public auth method and returns a new one when moved back', () => {
		const input = makeInput();
		const created = oidcClientService.create(input);
		createdIds.push(input.client_id);

		const publicUpdate = oidcClientService.update(input.client_id, {
			...input,
			token_endpoint_auth_method: 'none',
		});
		expect(publicUpdate.secret).toBeNull();
		expect(oidcClientService.findMetadata(input.client_id)).not.toHaveProperty('client_secret');

		const confidentialUpdate = oidcClientService.update(input.client_id, {
			...input,
			token_endpoint_auth_method: 'client_secret_basic',
		});
		expect(typeof confidentialUpdate.secret).toBe('string');
		expect(confidentialUpdate.secret).not.toBe(created.secret);
	});

	it('rotates secrets and invalidates the old secret', () => {
		const input = makeInput();
		const created = oidcClientService.create(input);
		createdIds.push(input.client_id);

		const rotated = oidcClientService.rotateSecret(input.client_id);
		expect(rotated.secret).not.toBe(created.secret);
		expect(oidcClientService.findMetadata(input.client_id).client_secret).toBe(rotated.secret);
	});

	it('stores advanced metadata and merges it into provider metadata', () => {
		const input = makeInput({
			advanced: JSON.stringify({ token_endpoint_auth_signing_alg: 'RS256' }),
		});
		oidcClientService.create(input);
		createdIds.push(input.client_id);

		const metadata = oidcClientService.findMetadata(input.client_id);
		expect(metadata.token_endpoint_auth_signing_alg).toBe('RS256');
		expect(JSON.parse(oidcClientService.findForAdmin(input.client_id).advanced)).toEqual({
			token_endpoint_auth_signing_alg: 'RS256',
		});
	});

	it('rejects invalid input through the shared validation layer', () => {
		const input = makeInput({ redirect_uris: ['javascript:alert(1)'] });
		expect(() => oidcClientService.create(input)).toThrow();
		expect(validateClientInput(input).errors.redirect_uris).toBeDefined();
	});

	it('rejects duplicate client IDs and changing client IDs on update', () => {
		const input = makeInput();
		oidcClientService.create(input);
		createdIds.push(input.client_id);

		expect(() => oidcClientService.create(input)).toThrow();
		expect(() => oidcClientService.update(input.client_id, { ...input, client_id: makeId() })).toThrow();
	});
});
