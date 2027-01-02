export const ALLOWED_APPLICATION_TYPES = new Set(['web', 'native']);
export const ALLOWED_AUTH_METHODS = new Set([
	'client_secret_basic',
	'client_secret_post',
	'client_secret_jwt',
	'none',
	'private_key_jwt',
]);
export const SECRET_AUTH_METHODS = new Set(['client_secret_basic', 'client_secret_post', 'client_secret_jwt']);
export const ALLOWED_GRANT_TYPES = new Set(['authorization_code', 'refresh_token', 'client_credentials']);
export const ALLOWED_RESPONSE_TYPES = new Set(['code']);
export const MANAGED_CLIENT_FIELDS = new Set([
	'client_id',
	'client_name',
	'description',
	'client_secret',
	'client_secret_expires_at',
	'application_type',
	'token_endpoint_auth_method',
	'grant_types',
	'response_types',
	'redirect_uris',
	'post_logout_redirect_uris',
	'client_uri',
	'initiate_login_uri',
	'logo_uri',
	'hidden',
	'advanced',
]);

const MAX_LIST_LENGTH = 20;
const MAX_ADVANCED_LENGTH = 10000;
const MAX_DESCRIPTION_LENGTH = 500;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const FORBIDDEN_ADVANCED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const normalizeList = (value) => {
	if (value === undefined || value === null) return [];
	if (typeof value === 'string') {
		return value
			.split(/[\r\n,]+/)
			.map((item) => item.trim())
			.filter(Boolean);
	}
	if (Array.isArray(value)) {
		const result = [];
		for (const item of value) {
			if (typeof item !== 'string') return null;
			for (const part of item.split(/[\r\n,]+/)) {
				const trimmed = part.trim();
				if (trimmed) result.push(trimmed);
			}
		}
		return result;
	}
	return null;
};

const normalizeBoolean = (value) =>
	value === true || value === 1 || value === '1' || value === 'true' || value === 'on';

export const isValidClientUrl = (value, { disallowFragment = false } = {}) => {
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (!trimmed || /\s/.test(trimmed)) return false;

	let url;
	try {
		url = new URL(trimmed);
	} catch {
		return false;
	}

	if (!['https:', 'http:'].includes(url.protocol)) return false;
	if (url.username || url.password) return false;
	if (disallowFragment && url.hash) return false;

	if (url.protocol === 'http:') {
		const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
		if (!LOOPBACK_HOSTS.has(hostname)) return false;
	}

	return true;
};

const validateOptionalUrl = (field, value, errors, options) => {
	if (value === undefined || value === null) return null;
	if (typeof value !== 'string') {
		errors[field] = `validation.oidc_client.${field}_invalid`;
		return null;
	}
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (!isValidClientUrl(trimmed, options)) {
		errors[field] = `validation.oidc_client.${field}_invalid`;
		return null;
	}
	return trimmed;
};

const normalizeAdvanced = (value, errors) => {
	if (value === undefined || value === null || value === '') return {};

	let advanced;
	if (typeof value === 'string') {
		try {
			advanced = JSON.parse(value);
		} catch {
			errors.advanced = 'validation.oidc_client.advanced_invalid';
			return {};
		}
	} else {
		advanced = value;
	}

	if (!isPlainObject(advanced)) {
		errors.advanced = 'validation.oidc_client.advanced_invalid';
		return {};
	}

	for (const key of Object.keys(advanced)) {
		if (MANAGED_CLIENT_FIELDS.has(key) || FORBIDDEN_ADVANCED_KEYS.has(key)) {
			errors.advanced = 'validation.oidc_client.advanced_conflict';
			return {};
		}
	}

	let serialized;
	try {
		serialized = JSON.stringify(advanced);
	} catch {
		errors.advanced = 'validation.oidc_client.advanced_invalid';
		return {};
	}
	if (serialized.length > MAX_ADVANCED_LENGTH) {
		errors.advanced = 'validation.oidc_client.advanced_too_large';
		return {};
	}

	return advanced;
};

/**
 * @description Validates and normalizes OIDC client input.
 * @param {Object} input - Raw client input.
 * @param {{isUpdate?: Boolean, currentClientId?: String|null}} [options] - Validation context.
 * @returns {{errors: Object<String,String>, data: Object}} - Field error keys and normalized client data.
 */
export function validateClientInput(input = {}, { isUpdate = false, currentClientId = null } = {}) {
	const errors = {};
	const source = isPlainObject(input) ? input : {};

	let clientId;
	if (isUpdate) {
		clientId = currentClientId;
		if (
			source.client_id !== undefined &&
			source.client_id !== null &&
			String(source.client_id).trim() !== '' &&
			String(source.client_id).trim() !== currentClientId
		) {
			errors.client_id = 'validation.oidc_client.client_id_immutable';
		}
		if (!clientId) errors.client_id = 'validation.oidc_client.client_id_required';
	} else {
		clientId = typeof source.client_id === 'string' ? source.client_id.trim() : '';
		if (!clientId) errors.client_id = 'validation.oidc_client.client_id_required';
		else if (!/^[A-Za-z0-9._:-]{1,64}$/.test(clientId)) {
			errors.client_id = 'validation.oidc_client.client_id_invalid';
		}
	}

	const clientName = typeof source.client_name === 'string' ? source.client_name.trim() : '';
	if (!clientName) errors.client_name = 'validation.oidc_client.client_name_required';
	else if (clientName.length > 128) errors.client_name = 'validation.oidc_client.client_name_invalid';

	let description = null;
	if (source.description !== undefined && source.description !== null && typeof source.description !== 'string') {
		errors.description = 'validation.oidc_client.description_invalid';
	} else if (typeof source.description === 'string') {
		const trimmedDescription = source.description.trim();
		if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
			errors.description = 'validation.oidc_client.description_invalid';
		} else if (trimmedDescription) {
			description = trimmedDescription;
		}
	}

	const applicationType =
		typeof source.application_type === 'string' && source.application_type.trim()
			? source.application_type.trim()
			: 'web';
	if (!ALLOWED_APPLICATION_TYPES.has(applicationType)) {
		errors.application_type = 'validation.oidc_client.application_type_invalid';
	}

	let authMethod =
		typeof source.token_endpoint_auth_method === 'string' && source.token_endpoint_auth_method.trim()
			? source.token_endpoint_auth_method.trim()
			: applicationType === 'native'
				? 'none'
				: 'client_secret_basic';
	if (!ALLOWED_AUTH_METHODS.has(authMethod)) {
		errors.token_endpoint_auth_method = 'validation.oidc_client.auth_method_invalid';
	}

	const grantTypesRaw = normalizeList(source.grant_types === undefined ? ['authorization_code'] : source.grant_types);
	let grantTypes = [];
	if (
		grantTypesRaw === null ||
		grantTypesRaw.length === 0 ||
		grantTypesRaw.some((type) => !ALLOWED_GRANT_TYPES.has(type))
	) {
		errors.grant_types = 'validation.oidc_client.grant_types_invalid';
	} else {
		grantTypes = [...new Set(grantTypesRaw)];
	}

	const responseTypesRaw = normalizeList(source.response_types === undefined ? ['code'] : source.response_types);
	let responseTypes = [];
	if (responseTypesRaw === null || responseTypesRaw.some((type) => !ALLOWED_RESPONSE_TYPES.has(type))) {
		errors.response_types = 'validation.oidc_client.response_types_invalid';
	} else {
		responseTypes = [...new Set(responseTypesRaw)];
	}

	if (
		!errors.grant_types &&
		!errors.response_types &&
		grantTypes.includes('authorization_code') &&
		!responseTypes.includes('code')
	) {
		errors.response_types = 'validation.oidc_client.response_types_invalid';
	}

	const redirectUrisRaw = normalizeList(source.redirect_uris);
	let redirectUris = [];
	if (redirectUrisRaw === null) {
		errors.redirect_uris = 'validation.oidc_client.redirect_uris_invalid';
	} else {
		redirectUris = [...new Set(redirectUrisRaw)];
		if (grantTypes.includes('authorization_code') && redirectUris.length === 0) {
			errors.redirect_uris = 'validation.oidc_client.redirect_uris_required';
		} else if (
			redirectUris.length > MAX_LIST_LENGTH ||
			redirectUris.some((uri) => !isValidClientUrl(uri, { disallowFragment: true }))
		) {
			errors.redirect_uris = 'validation.oidc_client.redirect_uris_invalid';
		}
	}

	const postLogoutRaw = normalizeList(source.post_logout_redirect_uris);
	let postLogoutRedirectUris = null;
	if (
		postLogoutRaw === null ||
		postLogoutRaw.length > MAX_LIST_LENGTH ||
		postLogoutRaw.some((uri) => !isValidClientUrl(uri, { disallowFragment: true }))
	) {
		errors.post_logout_redirect_uris = 'validation.oidc_client.post_logout_redirect_uris_invalid';
	} else if (postLogoutRaw.length > 0) {
		postLogoutRedirectUris = [...new Set(postLogoutRaw)];
	}

	const clientUri = validateOptionalUrl('client_uri', source.client_uri, errors);
	const initiateLoginUri = validateOptionalUrl('initiate_login_uri', source.initiate_login_uri, errors, {
		disallowFragment: true,
	});
	const logoUri = validateOptionalUrl('logo_uri', source.logo_uri, errors);
	const advanced = normalizeAdvanced(source.advanced, errors);
	const hidden = normalizeBoolean(source.hidden);

	return {
		errors,
		data: {
			client_id: clientId,
			client_name: clientName,
			description,
			application_type: applicationType,
			token_endpoint_auth_method: authMethod,
			grant_types: grantTypes,
			response_types: responseTypes,
			redirect_uris: redirectUris,
			post_logout_redirect_uris: postLogoutRedirectUris,
			client_uri: clientUri,
			initiate_login_uri: initiateLoginUri,
			logo_uri: logoUri,
			advanced,
			hidden,
		},
	};
}
