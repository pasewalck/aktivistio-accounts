import { body } from 'express-validator';
import currentUserPasswordValidator from '../../../../util-validators/current-user-password.validator.js';
import oidcClientService from '../../../../../services/oidc-client.service.js';
import { validateClientInput } from '../../../../../validation/oidc-client-validation.js';

const CLIENT_FIELDS = [
	'client_id',
	'client_name',
	'description',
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
];

const fieldValidators = CLIENT_FIELDS.map((field) =>
	body(field).custom((_value, { req }) => {
		const isUpdate = Boolean(req.params?.id);
		const currentClientId = req.params?.id || null;
		const { errors, data } = validateClientInput(req.body, { isUpdate, currentClientId });

		if (errors[field]) throw new Error(req.__(errors[field]));
		if (field === 'client_id' && !isUpdate && oidcClientService.exists(data.client_id)) {
			throw new Error(req.__('adapter.client.id_conflict'));
		}
		return true;
	})
);

export default [currentUserPasswordValidator(body('adminPassword')), ...fieldValidators];
