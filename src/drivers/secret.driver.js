import { doMigrations, initDatabase } from '../helpers/database.js';
import env from '../helpers/env.js';
import secretMigration000 from '../migrations/secrets/secret.migration.000.js';

const databaseName = 'secrets';
const { db } = initDatabase(databaseName, env.DATABASE_ENCRYPTION.KEYS.SECRETS);
doMigrations(db, [secretMigration000]);

/**
 * @description Get entry from secret storage
 * @param {String} name - The name of the secret
 * @returns {Array<{}>} - An array of secret values
 */
function getEntries(name) {
	return db.prepare('SELECT value, created FROM secrets WHERE name = ? ORDER BY created DESC, id DESC').all(name);
}

/**
 * @description Get entry from secret storage
 * @param {String} name - The name of the secret
 * @param {Integer} createdBefore - The time before which to delete entries
 * @returns {Array<{}>} - An array of secret values
 */
function cleanEntries(name, createdBefore) {
	db.prepare(`DELETE FROM secrets WHERE created < ? AND name = ?`).run(createdBefore, name);
}

/**
 * @description get entry
 * @param {String} [name]
 * @param {String} [value]
 * @returns {JSON|String}
 */
function addEntry(name, value) {
	db.prepare('INSERT INTO secrets (name,value) VALUES (?,?)').run(name, value);
}

export default {
	databaseName,
	getEntries,
	cleanEntries,
	addEntry,
};
