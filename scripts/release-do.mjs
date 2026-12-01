#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import semver from 'semver';
import { confirm, select } from '@inquirer/prompts';

const fail = (m) => {
	console.error(`✗ ${m}`);
	process.exit(1);
};
const git = (args, opts) => run('git', args, opts);
const log = (m) => console.log(m);
function run(cmd, args, opts = {}) {
	try {
		return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
	} catch (e) {
		const err = new Error(`${cmd} ${args.join(' ')} failed`);
		err.stderr = String(e.stderr ?? '').trim();
		err.stdout = String(e.stdout ?? '').trim();
		throw err;
	}
}
const detail = (e) => e.stderr || e.message;
const pkgVersion = () => {
	const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
	if (!pkg || typeof pkg.version !== 'string' || pkg.version === '') {
		throw new Error('package.json unlesbar oder ohne version-Feld');
	}
	return pkg.version;
};
const current = pkgVersion();

if (!semver.valid(current)) fail(`package.json version "${current}" is not valid SemVer`);

if (git(['status', '--porcelain'])) fail('working tree not clean — commit or stash first');

const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
if (branch === 'HEAD') fail('detached HEAD — check out a branch first');
if (branch === 'main') fail('run this from your working branch, not main');
if (!git(['branch', '--list', 'main'])) fail('local branch "main" not found — create it first');

const remotes = git(['remote'])
	.split('\n')
	.map((r) => r.trim())
	.filter(Boolean);
if (remotes.length === 0) fail('no git remotes configured');

const action = await select({
	message: 'What kind of release is this?',
	choices: [
		{ name: 'Major', value: 'major' },
		{ name: 'Minor', value: 'minor' },
		{ name: 'Patch', value: 'patch' },
	],
});

const target = semver.inc(current, action);

if (!target) fail(`cannot bump "${current}" by ${action}`);

const tag = `v${target}`;

const proceed = await confirm({
	message: `Commit ${tag} on ${branch}, merge ${branch} into main, and push main + ${tag} to ${remotes.join(', ')}?`,
	default: true,
});
if (!proceed) fail('aborted');

const primary = remotes.includes('origin') ? 'origin' : remotes[0];

try {
	git(['fetch', '--all', '--prune']);
} catch (e) {
	fail(`git fetch failed — cannot verify remotes before releasing\n${detail(e)}`);
}

if (git(['tag', '--list', tag])) fail(`tag ${tag} already exists — bump the version further or delete the tag first`);

run('pnpm', ['version', action, '--no-git-tag-version', '--silent']);
const after = pkgVersion();

if (after !== target) fail(`pnpm produced ${after}, expected ${target} — check version hooks`);

git(['add', 'package.json']);
try {
	git(['add', 'pnpm-lock.yaml']);
} catch {
	/* no lockfile */
}
git(['commit', '-m', `chore: release ${tag}`]);
log(`Committed bump on ${branch}`);

let onMain = false;
let mergeInProgress = false;
let error = null;

try {
	git(['switch', 'main']);
	onMain = true;
	log('Switched to main');

	// Bring local main up to date with the primary remote when it has not diverged.
	const remoteMain = `${primary}/main`;
	if (git(['branch', '--remotes', '--list', remoteMain])) {
		const behind = Number(git(['rev-list', '--count', `main..${remoteMain}`]));
		const ahead = Number(git(['rev-list', '--count', `${remoteMain}..main`]));

		if (behind > 0 && ahead > 0)
			throw new Error(`local main and ${remoteMain} have diverged — reconcile them manually`);

		if (behind > 0) {
			git(['merge', '--ff-only', remoteMain]);
			log(`Fast-forwarded main to ${remoteMain}`);
		}
	}

	mergeInProgress = true;
	git(['merge', '--no-ff', branch, '-m', `Merge branch '${branch}' into main`]);
	mergeInProgress = false;
	log(`Merged ${branch} into main`);

	git(['tag', '-a', tag, '-m', tag, 'main']);
	log(`Tagged ${tag} on main`);

	const refs = ['main', `refs/tags/${tag}`];
	const failed = [];
	for (const remote of remotes) {
		try {
			git(['push', '--atomic', remote, ...refs]);
			log(`✓ pushed main and ${tag} to ${remote}`);
		} catch (e) {
			if (!/does not support --atomic push/i.test(e.stderr)) {
				failed.push(remote);
				console.error(`✗ pushing main and ${tag} to ${remote} failed`);
				if (e.stderr) console.error(e.stderr);
				continue;
			}

			try {
				git(['push', remote, ...refs]);
				log(`✓ pushed main and ${tag} to ${remote} (without --atomic)`);
			} catch (retryError) {
				failed.push(remote);
				console.error(`✗ pushing main and ${tag} to ${remote} failed`);
				if (retryError.stderr) console.error(retryError.stderr);
			}
		}
	}

	if (failed.length > 0) {
		throw new Error(
			`push failed for: ${failed.join(', ')} — main and ${tag} are merged/tagged locally; ` +
				`run "git push --atomic <remote> main refs/tags/${tag}" after fixing`
		);
	}

	log(`Released ${tag}: main and tag pushed to ${remotes.join(', ')}`);
	log('The GitHub release is created by the release workflow on origin.');
} catch (e) {
	if (mergeInProgress) {
		try {
			git(['merge', '--abort']);
			log('Aborted merge into main');
		} catch {
			/* no merge to abort */
		}
	}
	error = e;
} finally {
	if (onMain) {
		try {
			git(['switch', branch]);
			log(`Switched back to ${branch}`);
		} catch (e) {
			console.error(`! could not switch back to ${branch}: ${detail(e)}`);
		}
	}
}

if (error) fail(detail(error));
