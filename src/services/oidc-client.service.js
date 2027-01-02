import { randomBytes } from 'node:crypto';
import adapterDriver from '../drivers/adapter.driver.js';
import { ClientError } from '../models/errors.js';
import {
	MANAGED_CLIENT_FIELDS,
	SECRET_AUTH_METHODS,
	validateClientInput,
} from '../validation/oidc-client-validation.js';

const parseJsonColumn = (value, fallback) => {
	if (value === null || value === undefined) return fallback;
	try {
		const parsed = JSON.parse(value);
		return parsed ?? fallback;
	} catch {
		return fallback;
	}
};

const generateClientSecret = () => randomBytes(32).toString('base64url');

const rowToMetadata = (row) => {
	if (!row) return undefined;
	const advanced = parseJsonColumn(row.advanced, {});
	const metadata = {
		...advanced,
		client_id: row.client_id,
		client_name: row.client_name,
		application_type: row.application_type,
		token_endpoint_auth_method: row.token_endpoint_auth_method,
		grant_types: parseJsonColumn(row.grant_types, []),
		response_types: parseJsonColumn(row.response_types, []),
		redirect_uris: parseJsonColumn(row.redirect_uris, []),
	};

	if (row.client_secret) metadata.client_secret = row.client_secret;
	if (row.client_secret_expires_at !== null && row.client_secret_expires_at !== undefined) {
		metadata.client_secret_expires_at = row.client_secret_expires_at;
	}
	if (row.post_logout_redirect_uris) {
		metadata.post_logout_redirect_uris = parseJsonColumn(row.post_logout_redirect_uris, []);
	}
	if (row.description) metadata.description = row.description;
	if (row.client_uri) metadata.client_uri = row.client_uri;
	if (row.initiate_login_uri) metadata.initiate_login_uri = row.initiate_login_uri;
	if (row.logo_uri) metadata.logo_uri = row.logo_uri;
	if (row.hidden) metadata.hidden = true;

	return metadata;
};

const rowToFormData = (row) => {
	if (!row) return null;
	const metadata = rowToMetadata(row);
	delete metadata.client_secret;
	delete metadata.client_secret_expires_at;
	return {
		...metadata,
		advanced: JSON.stringify(parseJsonColumn(row.advanced, {}), null, 2),
		hasSecret: Boolean(row.client_secret),
	};
};

const dataToRow = (data, secret, expiresAt, now) => ({
	client_id: data.client_id,
	client_name: data.client_name,
	description: data.description,
	client_secret: secret,
	client_secret_expires_at: expiresAt,
	application_type: data.application_type,
	token_endpoint_auth_method: data.token_endpoint_auth_method,
	grant_types: JSON.stringify(data.grant_types),
	response_types: JSON.stringify(data.response_types),
	redirect_uris: JSON.stringify(data.redirect_uris),
	post_logout_redirect_uris: data.post_logout_redirect_uris ? JSON.stringify(data.post_logout_redirect_uris) : null,
	client_uri: data.client_uri,
	initiate_login_uri: data.initiate_login_uri,
	logo_uri: data.logo_uri,
	advanced: JSON.stringify(data.advanced || {}),
	hidden: data.hidden ? 1 : 0,
	created_at: now,
	updated_at: now,
});

const throwValidationError = (errors) => {
	const error = new ClientError(Object.values(errors)[0] || 'validation.oidc_client.invalid');
	error.validationErrors = errors;
	throw error;
};

function exists(clientId) {
	return Boolean(adapterDriver.getClientRow(clientId));
}

function list() {
	return adapterDriver.getClientRows().map((row) => {
		const metadata = rowToMetadata(row);
		delete metadata.client_secret;
		delete metadata.client_secret_expires_at;
		metadata.hasSecret = Boolean(row.client_secret);
		return metadata;
	});
}

function findMetadata(clientId) {
	return rowToMetadata(adapterDriver.getClientRow(clientId));
}

function findForAdmin(clientId) {
	return rowToFormData(adapterDriver.getClientRow(clientId));
}

function create(input) {
	const { errors, data } = validateClientInput(input, { isUpdate: false });
	if (Object.keys(errors).length > 0) throwValidationError(errors);
	if (exists(data.client_id)) throw new ClientError('adapter.client.id_conflict');

	const now = Math.floor(Date.now() / 1000);
	const secret = SECRET_AUTH_METHODS.has(data.token_endpoint_auth_method) ? generateClientSecret() : null;

	adapterDriver.insertClientRow(dataToRow(data, secret, null, now));
	return { client: findForAdmin(data.client_id), secret };
}

function update(clientId, input) {
	const existing = adapterDriver.getClientRow(clientId);
	if (!existing) throw new ClientError('adapter.client.not_found');

	const { errors, data } = validateClientInput(input, {
		isUpdate: true,
		currentClientId: clientId,
	});
	if (Object.keys(errors).length > 0) throwValidationError(errors);

	let secret = existing.client_secret;
	let secretExpiresAt = existing.client_secret_expires_at;
	let generatedSecret = null;

	if (SECRET_AUTH_METHODS.has(data.token_endpoint_auth_method)) {
		if (!secret) {
			secret = generateClientSecret();
			secretExpiresAt = null;
			generatedSecret = secret;
		}
	} else {
		secret = null;
		secretExpiresAt = null;
	}

	const now = Math.floor(Date.now() / 1000);
	const row = dataToRow(data, secret, secretExpiresAt, now);
	row.created_at = existing.created_at;
	adapterDriver.updateClientRow(clientId, row);

	return { client: findForAdmin(clientId), secret: generatedSecret };
}

function rotateSecret(clientId) {
	const existing = adapterDriver.getClientRow(clientId);
	if (!existing) throw new ClientError('adapter.client.not_found');
	if (!SECRET_AUTH_METHODS.has(existing.token_endpoint_auth_method)) {
		throw new ClientError('validation.oidc_client.secret_not_applicable');
	}

	const secret = generateClientSecret();
	adapterDriver.updateClientSecretRow(clientId, secret, null);
	return { client: findForAdmin(clientId), secret };
}

function remove(clientId) {
	adapterDriver.deleteClientRow(clientId);
	adapterDriver.removeEntry('Client', clientId);
}

function upsertMetadata(clientId, payload) {
	const existing = adapterDriver.getClientRow(clientId);
	const now = Math.floor(Date.now() / 1000);
	const advanced = {};
	for (const key of Object.keys(payload || {})) {
		if (!MANAGED_CLIENT_FIELDS.has(key)) advanced[key] = payload[key];
	}

	const secret = typeof payload?.client_secret === 'string' ? payload.client_secret : null;
	const authMethod =
		typeof payload?.token_endpoint_auth_method === 'string'
			? payload.token_endpoint_auth_method
			: secret
				? 'client_secret_basic'
				: 'none';
	const row = {
		client_id: clientId,
		client_name: typeof payload?.client_name === 'string' ? payload.client_name : payload?.client_id || clientId,
		description: typeof payload?.description === 'string' ? payload.description : null,
		client_secret: secret,
		client_secret_expires_at: Number.isSafeInteger(payload?.client_secret_expires_at)
			? payload.client_secret_expires_at
			: null,
		application_type: typeof payload?.application_type === 'string' ? payload.application_type : 'web',
		token_endpoint_auth_method: authMethod,
		grant_types: JSON.stringify(Array.isArray(payload?.grant_types) ? payload.grant_types : []),
		response_types: JSON.stringify(Array.isArray(payload?.response_types) ? payload.response_types : []),
		redirect_uris: JSON.stringify(Array.isArray(payload?.redirect_uris) ? payload.redirect_uris : []),
		post_logout_redirect_uris: Array.isArray(payload?.post_logout_redirect_uris)
			? JSON.stringify(payload.post_logout_redirect_uris)
			: null,
		client_uri: typeof payload?.client_uri === 'string' ? payload.client_uri : null,
		initiate_login_uri: typeof payload?.initiate_login_uri === 'string' ? payload.initiate_login_uri : null,
		logo_uri: typeof payload?.logo_uri === 'string' ? payload.logo_uri : null,
		advanced: JSON.stringify(advanced),
		hidden: payload?.hidden ? 1 : 0,
		created_at: existing?.created_at || now,
		updated_at: now,
	};

	if (existing) adapterDriver.updateClientRow(clientId, row);
	else adapterDriver.insertClientRow(row);
}

export default {
	exists,
	list,
	findMetadata,
	findForAdmin,
	create,
	update,
	rotateSecret,
	remove,
	upsertMetadata,
};
