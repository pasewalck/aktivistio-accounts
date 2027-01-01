import { body } from 'express-validator';
import currentUserPasswordValidator from '../../../../util-validators/current-user-password.validator.js';
import sendEmailAccountValidations from './send-email.account.validations.js';

export default [currentUserPasswordValidator(body('recoveryAdminPassword')), ...sendEmailAccountValidations];
