import fs from 'fs';
const log = (...a) => fs.appendFileSync('/tmp/opencode/dbg.txt', a.join(' ') + '\n');
log('start', process.env.SUPERADMIN_DEFAULT_PASSWORD);
import('./src/helpers/env.js').then(async ({ default: env }) => {
	log('pass', env.DEFAULT_SUPERADMIN_PASSWORD);
	const { default: accountService } = await import('./src/services/account.service.js');
	const { default: twoFactorAuth } = await import('./src/helpers/two-factor-auth.js');
	const a = accountService.find.withUsername('admin');
	log('before', !!(await accountService.checkLogin('admin', 'admin')));
	const s = twoFactorAuth.generateSecret();
	await accountService.twoFactorAuth.set(a, s);
	log('after', !!(await accountService.checkLogin('admin', 'admin')));
	log('secret', accountService.twoFactorAuth.get(a) === s);
});
