import { generateAsciiSecret, generateTypeableCode } from '../helpers/generate-secrets.js';
import { fingerprintString } from '../helpers/fingerprint-string.js';
import userdataDriver from '../drivers/data.driver.js';
import secretService from './secret.service.js';
import accountService from './account.service.js';
import { Role } from '../models/roles.js';
/**
 * @description Retrieves invite codes for a specific account.
 * @param {Account} account - The user account.
 * @returns {Array<Invite>} - An array of Invite objects associated with the user.
 */
function getForAccount(account) {
	return userdataDriver.getInvites({ accountId: account.id });
}
/**
 * @description Retrieves invite codes for a specific account still locked due to not being valid yet.
 * @param {Account} account - The user account.
 * @returns {Array<Invite>} - An array of locked Invite objects.
 */
function getLockedForAccount(account) {
	return userdataDriver.getInvites({ accountId: account.id, includeExclusiveLocked: true });
}
/**
 * @description Retrieves all system invites.
 * @returns {Array<Invite>} - An array of system Invite objects.
 */
function getSystemInvites() {
	return userdataDriver.getInvites({ includeExclusiveSystem: true });
}
/**
 * @description Consumes (uses) a specified invite code.
 * @param {String} code - The invite code to consume.
 */
function consume(code) {
	userdataDriver.consumeInviteCode(code);
}
/**
 * @description Finds an invite, retrieves and returns als informations
 * @param {Invite} code - The invite code to find.
 * @param {{includeConsumed?: Boolean}} [options] - Optional lookup options.
 * @returns {Invite} - An invite object or null.
 */
function getByCode(code, options) {
	return userdataDriver.getInvite(code, options);
}
/**
 * @description Validates if a given invite code is valid.
 * @param {String} code - The invite code to validate.
 * @returns {Boolean} - True if the invite code is valid, false otherwise.
 */
function validate(code) {
	return userdataDriver.checkIfInviteCodeIsValid(code);
}
/**
 * @description Removes a specified invite code from the system.
 * @param {String} code - The invite code to remove.
 */
function remove(code) {
	userdataDriver.removeInviteCode(code);
}
/**
 * @description Generates a new invite code.
 * @param {Number} count
 * @param {{linkedAccount,validationDurationDays,maxUses,expireDate}} [options] - Options for invite code creation
 * @returns {Array<String>} - The generated invite codes.
 */
function generateMultiple(count = 3, options) {
	var array = [count];
	for (let i = 0; i < array.length; i++) {
		array[i] = generate(options);
	}
	return array;
}

/**
 * @description Grants an account invites to have a total count.
 * @param {Number} count
 * @param {Account} account - The user account
 * @returns {Array<String>} - The generated invite codes.
 */
function grantMultiple(count = 3, account, options) {
	var array = [Math.max(0, count - getForAccount(account.id).length)];
	for (let i = 0; i < array.length; i++) {
		array[i] = generate({ linkedAccount: account, ...options });
	}
	return array;
}

/**
 * Generates a new invite code.
 * @param {{linkedAccount: Account, validationDurationDays: Number, maxUses: Number, expireDate: Date, systemInvite: Boolean, label: String|null}} options - Options for invite code creation.
 * @param {Account} [options.linkedAccount] - The account to link the invite code to (optional).
 * @param {Number} [options.validationDurationDays=0] - The Number of days the invite code is valid (optional).
 * @param {Number} [options.maxUses=1] - The maximum Number of times the invite code can be used (optional).
 * @param {Date} [options.expireDate=null] - The expiration date of the invite code (optional).
 * @param {Boolean} [options.systemInvite=false] - Whether this is a system invite (optional).
 * @param {String|null} [options.label=null] - Optional label attached to the invite.
 * @returns {String} - The generated invite code.
 */
function generate(options = {}) {
	let code;
	const maxUses = options.maxUses || 1;

	// Generate a unique invite code that is valid
	do {
		code = generateTypeableCode(8);
	} while (!code || validate(code));

	// Calculate validation duration in seconds
	const validationDurationSeconds = (options.validationDurationDays || 0) * 60 * 60 * 24;
	// Calculate expiration date in seconds
	const expireDateSeconds = options.expireDate ? Math.floor(options.expireDate.getTime() / 1000) : null;

	// Store the invite code in the database
	userdataDriver.addInviteCode(
		code,
		maxUses,
		validationDurationSeconds,
		expireDateSeconds,
		options.systemInvite || false,
		options.label || null
	);

	// Link the invite code to the user account if provided
	if (options.linkedAccount) {
		userdataDriver.linkInviteCodeToAccountById(code, options.linkedAccount.id);
	}

	return code;
}
/**
 * @description Requests an invite code for a given email address.
 * @param {String} email - The email address to request an invite code for.
 * @returns {String|Boolean} - The invite code or false if can't request code
 */
async function requestWithEmail(email) {
	const emailFingerprint = await fingerprintString(
		email,
		await secretService.getEntry('FINGERPRINT_SALT', () => generateAsciiSecret(18))
	);

	// Get any invite code that is already linked to the email fingerprint
	let inviteCodeEntry = userdataDriver.getInviteCodeEntryByLinkedEmail(emailFingerprint);

	// If no invite code exists, generate a new one
	if (!inviteCodeEntry) {
		let inviteCode = generate();
		userdataDriver.linkInviteCodeToEmail(inviteCode, emailFingerprint);
		return inviteCode;
	} else {
		return inviteCodeEntry.code && inviteCodeEntry.code != null ? inviteCodeEntry.code : false;
	}
}

function generateMultiplierInvites() {
	accountService.getAllOfRole(Role.MULTIPLIER).forEach((account) => {
		generateMultiple(Math.max(3 - getForAccount(account).length - getLockedForAccount(account), 0), {
			linkedAccount: account,
			validationDurationDays: 1,
		});
	});
}

setInterval(generateMultiplierInvites, 1000 * 60 * 60);

export default {
	generate: {
		single: generate,
		multi: generateMultiple,
	},
	getForAccount: {
		all: getForAccount,
		allLocked: getLockedForAccount,
	},
	getSystemInvites: {
		all: getSystemInvites,
	},
	getByCode,
	consume,
	validate,
	remove,
	requestWithEmail,
	grantMultiple,
};
