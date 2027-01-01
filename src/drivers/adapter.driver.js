import { doMigrations, initDatabase } from '../helpers/database.js';
import env from '../helpers/env.js';
import adapterMigration000 from '../migrations/adapter/adapter.migration.000.js';

// Initialize the database connection for the OIDC storage
const databaseName = 'oidc';
const { db } = initDatabase(databaseName, env.DATABASE_ENCRYPTION.KEYS.OIDC);
doMigrations(db, [adapterMigration000]);

/**
 * @description Remove an entry from storage by its ID.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry to remove.
 */
function removeEntry(model, id) {
	db.prepare('DELETE FROM entries WHERE model = ? AND id = ?').run(model, id);
}

/**
 * @description Retrieve the value of an entry from storage by its ID.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry to retrieve.
 * @returns {string|null} - The value of the entry, or null if not found or expired.
 */
function getEntryValue(model, id) {
	return db
		.prepare('SELECT value FROM entries WHERE model = ? AND id = ? AND (expire is null OR expire >= ?)')
		.pluck()
		.get(model, id, Math.floor(Date.now() / 1000));
}

/**
 * @description Retrieve the valuues/all entries of a model from storage.
 * @param {string} model - The model to lookup.
 * @returns {string|null} - The value of the entry, or null if not found or expired.
 */
function getEntriesValues(model) {
	return db
		.prepare('SELECT value FROM entries WHERE model = ? AND (expire is null OR expire >= ?)')
		.pluck()
		.all(model, Math.floor(Date.now() / 1000));
}

/**
 * @description Insert a new entry into storage.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry.
 * @param {string} value - The value of the entry.
 * @param {number|null} expire - Optional expiration timestamp (in seconds).
 */
function insertEntry(model, id, value, expire = null) {
	db.prepare('INSERT INTO entries (model, id, value, expire) VALUES (?, ?, ?, ?)').run(
		model,
		id,
		value,
		expire ? expire : null
	);
}
/**
 * @description Update the value of an existing entry in storage.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry to update.
 * @param {string} value - The new value for the entry.
 */
function setEntryValue(model, id, value) {
	db.prepare('UPDATE entries SET value = ? WHERE model = ? AND id = ?').run(value, model, id);
}

/**
 * @description Update the expiration timestamp of an existing entry.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry to update.
 * @param {number} expire - The new expiration timestamp (in seconds).
 */
function setEntryExpire(model, id, expire) {
	db.prepare('UPDATE entries SET expire = ? WHERE model = ? AND id = ?').run(expire, model, id);
}

/**
 * @description Add a lookup value for an entry in storage.
 * @param {string} model - The model associated with the entry.
 * @param {string} id - The ID of the entry.
 * @param {string} name - The name of the lookup lookup value.
 * @param {string} lookupValue - The lookup value of the lookup.
 */
function addLookupValueForEntry(model, id, name, lookupValue) {
	db.prepare(
		'INSERT OR IGNORE INTO entries_lookup (entry_model, entry_id, name, lookup_value) VALUES (?, ?, ?, ?)'
	).run(model, id, name, lookupValue);
}

/**
 * @description Retrieve all entry IDs and values for a model from storage.
 * @param {string} model - The model to lookup.
 * @returns {Array<{id: string, value: string}>} - An array of entry ID/value pairs.
 */
function getEntriesWithIds(model) {
	return db
		.prepare('SELECT id, value FROM entries WHERE model = ? AND (expire is null OR expire >= ?)')
		.all(model, Math.floor(Date.now() / 1000));
}

/**
 * @description Update a lookup value for an entry in storage.
 * @param {string} model - The model associated with the entry.
 * @param {string} name - The name of the lookup lookupc value to update.
 * @param {string} lookupValue - The new lookup value for the lookup.
 * @param {string} id - The new ID of the entry.
 */
function updateLookupValueForEntry(model, name, lookupValue, id) {
	db.prepare('UPDATE entries_lookup SET entry_id = ? WHERE entry_model = ? AND name = ? AND lookup_value = ?').run(
		id,
		model,
		name,
		lookupValue
	);
}

/**
 * @description Retrieve the entry ID based on a lookup value.
 * @param {string} model - The model associated with the entry.
 * @param {string} name - The name of the lookup lookup value.
 * @param {string} lookupValue - The lookup value of the lookup.
 * @returns {string|null} - The entry ID, or null if not found.
 */
function getEntryIdByLookup(model, name, lookupValue) {
	return db
		.prepare('SELECT entry_id FROM entries_lookup WHERE entry_model = ? AND name = ? AND lookup_value = ?')
		.pluck()
		.get(model, name, lookupValue);
}

/**
 * @description Retrieve the entries IDs based on a lookup value.
 * @param {string} model - The model associated with the entry.
 * @param {string} name - The name of the lookup lookup_value.
 * @param {string} lookup_value - The lookup_value of the lookup.
 * @returns {string|null} - The entry ID, or null if not found.
 */
function getEntriesIdsByLookup(model, name, lookup_value) {
	return db
		.prepare('SELECT entry_id FROM entries_lookup WHERE entry_model = ? AND name = ? AND lookup_value = ?')
		.pluck()
		.all(model, name, lookup_value);
}

/**
 * @description Remove expired entries from storage.
 */
function cleanupExpiredEntries() {
	const currentTime = Math.floor(Date.now() / 1000); // Get the current time in seconds since epoch
	db.prepare('DELETE FROM entries WHERE expire < ? AND expire is not null').run(currentTime); // Delete expired entries
}

// Schedule cleanup of expired entries every hour
setInterval(cleanupExpiredEntries, 3600000); // 3600000 milliseconds = 1 hour

export default {
	databaseName: databaseName,
	removeEntry,
	getEntryValue,
	setEntryExpire,
	setEntryValue,
	insertEntry,
	getEntriesValues,
	addLookupValueForEntry,
	getEntryIdByLookup,
	updateLookupValueForEntry,
	getEntriesIdsByLookup,
	getEntriesWithIds,
};
