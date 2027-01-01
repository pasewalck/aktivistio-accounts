import secretDriver from '../drivers/secret.driver.js';
/**
 * @description Get entries from secret storage
 * @param {string} name - The name of the secret
 * @param {Function} generator - A function to generate a new secret (can be async or sync)
 * @param {{lifeTime: number, graceTime: number}} [rotation] - Optional settings for secret rotation
 * @param {number} [rotation.lifeTime] - The lifetime of the secret in days. After this period a new secret is generated.
 * @param {number} [rotation.graceTime] - The grace period in days during which the secret remains valid after its lifetime has expired.
 * @returns {Promise<Array<string|JSON>>} - An array of secret values
 */
async function getEntries(name, generator, rotation = false) {
	// Fetch results from the database
	const results = secretDriver.getEntries(name);

	// If no results, generate a new secret and return it
	if (!results || results.length === 0) {
		const newEntry = await generator();
		addEntry(name, newEntry);
		return [newEntry];
	}

	// Parse the results into an array
	let array = results.map((result) => JSON.parse(result.value));

	// If rotation is enabled, rotate expired secrets and purge ones past their grace period
	if (rotation) {
		const dayMultiplier = 60 * 60 * 24;
		const now = Math.floor(Date.now() / 1000);
		const lifetimeSeconds = rotation.lifeTime * dayMultiplier;
		const graceSeconds = (rotation.graceTime ?? 0) * dayMultiplier;
		const latestCreated = results[0].created;

		// Generate a new secret once the latest one has exceeded its lifetime
		if (latestCreated + lifetimeSeconds <= now) {
			const newEntry = await generator();
			addEntry(name, newEntry);
			array.unshift(newEntry);
		}

		// Remove secrets whose lifetime and grace period have both elapsed
		secretDriver.cleanEntries(name, now - lifetimeSeconds - graceSeconds);
	}

	return array;
}
/**
 * @description Add entry to secret storage
 * @param {string} [name]
 * @param {Function} [name]
 * @returns {JSON|String}
 */
function addEntry(name, value) {
	secretDriver.addEntry(name, JSON.stringify(value));
}
/**
 * @description Get entry from secret storage
 * @param {string} [name]
 * @param {Function} [name]
 * @param {{lifeTime,graceTime}} [rotation]
 * @returns {JSON|String}
 */
async function getEntry(name, generator, rotation = false) {
	const entries = await getEntries(name, generator, rotation);
	return entries[0];
}

export default {
	getEntry,
	getEntries,
};
