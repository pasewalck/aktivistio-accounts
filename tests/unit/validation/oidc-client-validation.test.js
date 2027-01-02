import { describe, it, expect } from 'vitest';
import { isValidClientUrl, validateClientInput } from '../../../src/validation/oidc-client-validation.js';

const validInput = {
	client_id: 'my-client',
	client_name: 'My Client',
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
};

describe('oidc client URL validation', () => {
	it('allows https and loopback http URLs', () => {
		expect(isValidClientUrl('https://example.com/callback')).toBe(true);
		expect(isValidClientUrl('http://localhost:3000/callback')).toBe(true);
		expect(isValidClientUrl('http://127.0.0.1:3000/callback')).toBe(true);
	});

	it('rejects unsafe and non-loopback http URLs', () => {
		expect(isValidClientUrl('http://example.com/callback')).toBe(false);
		expect(isValidClientUrl('javascript:alert(1)')).toBe(false);
		expect(isValidClientUrl('data:text/html,hi')).toBe(false);
		expect(isValidClientUrl('https://user:pass@example.com')).toBe(false);
		expect(isValidClientUrl('https://example.com/callback#frag', { disallowFragment: true })).toBe(false);
	});
});

describe('validateClientInput', () => {
	it('accepts valid input and normalizes lists', () => {
		const { errors, data } = validateClientInput({
			...validInput,
			redirect_uris: 'https://example.com/a\nhttps://example.com/b',
			grant_types: ['authorization_code', 'refresh_token'],
		});
		expect(errors).toEqual({});
		expect(data.redirect_uris).toEqual(['https://example.com/a', 'https://example.com/b']);
		expect(data.grant_types).toEqual(['authorization_code', 'refresh_token']);
		expect(data.advanced).toEqual({});
	});

	it('splits URI lists on commas like other list fields', () => {
		const { errors, data } = validateClientInput({
			...validInput,
			redirect_uris: 'https://example.com/cb, https://example.com/cb2',
			grant_types: 'authorization_code, refresh_token',
		});
		expect(errors).toEqual({});
		expect(data.redirect_uris).toEqual(['https://example.com/cb', 'https://example.com/cb2']);
		expect(data.grant_types).toEqual(['authorization_code', 'refresh_token']);
	});

	it('applies defaults for optional fields', () => {
		const { errors, data } = validateClientInput({
			client_id: 'c1',
			client_name: 'Client',
			redirect_uris: 'https://example.com/cb',
		});
		expect(errors).toEqual({});
		expect(data.application_type).toBe('web');
		expect(data.token_endpoint_auth_method).toBe('client_secret_basic');
		expect(data.grant_types).toEqual(['authorization_code']);
		expect(data.response_types).toEqual(['code']);
	});

	it('rejects invalid client IDs and names', () => {
		const badId = validateClientInput({ ...validInput, client_id: 'bad id!' });
		expect(badId.errors.client_id).toBeDefined();
		const badName = validateClientInput({ ...validInput, client_name: '   ' });
		expect(badName.errors.client_name).toBeDefined();
	});

	it('rejects invalid application types and auth methods', () => {
		expect(
			validateClientInput({ ...validInput, application_type: 'desktop' }).errors.application_type
		).toBeDefined();
		expect(
			validateClientInput({ ...validInput, token_endpoint_auth_method: 'secret' }).errors
				.token_endpoint_auth_method
		).toBeDefined();
	});

	it('rejects invalid grant and response type combinations', () => {
		expect(validateClientInput({ ...validInput, grant_types: ['password'] }).errors.grant_types).toBeDefined();
		expect(validateClientInput({ ...validInput, response_types: ['token'] }).errors.response_types).toBeDefined();
		expect(validateClientInput({ ...validInput, response_types: [] }).errors.response_types).toBeDefined();
	});

	it('requires redirect URIs for authorization code flow and rejects unsafe URIs', () => {
		expect(validateClientInput({ ...validInput, redirect_uris: [] }).errors.redirect_uris).toBeDefined();
		expect(
			validateClientInput({ ...validInput, redirect_uris: ['javascript:alert(1)'] }).errors.redirect_uris
		).toBeDefined();
		expect(
			validateClientInput({ ...validInput, post_logout_redirect_uris: ['data:text/html,x'] }).errors
				.post_logout_redirect_uris
		).toBeDefined();
	});

	it('validates optional URL fields', () => {
		expect(
			validateClientInput({ ...validInput, client_uri: 'javascript:alert(1)' }).errors.client_uri
		).toBeDefined();
		expect(
			validateClientInput({ ...validInput, initiate_login_uri: 'http://example.com/login' }).errors
				.initiate_login_uri
		).toBeDefined();
		expect(
			validateClientInput({ ...validInput, logo_uri: 'data:image/png;base64,x' }).errors.logo_uri
		).toBeDefined();
	});

	it('parses advanced JSON and rejects managed fields/invalid JSON/oversized payloads', () => {
		const ok = validateClientInput({
			...validInput,
			advanced: JSON.stringify({ token_endpoint_auth_signing_alg: 'RS256' }),
		});
		expect(ok.errors).toEqual({});
		expect(ok.data.advanced).toEqual({ token_endpoint_auth_signing_alg: 'RS256' });

		expect(validateClientInput({ ...validInput, advanced: 'not-json' }).errors.advanced).toBeDefined();
		expect(validateClientInput({ ...validInput, advanced: { client_secret: 'x' } }).errors.advanced).toBeDefined();
		expect(
			validateClientInput({
				...validInput,
				advanced: JSON.parse('{"__proto__":{"polluted":true}}'),
			}).errors.advanced
		).toBeDefined();
		expect(
			validateClientInput({ ...validInput, advanced: { big: 'a'.repeat(11000) } }).errors.advanced
		).toBeDefined();
	});

	it('rejects changing client_id during update', () => {
		const { errors } = validateClientInput(
			{ ...validInput, client_id: 'other-client' },
			{ isUpdate: true, currentClientId: 'my-client' }
		);
		expect(errors.client_id).toBeDefined();
	});
});
