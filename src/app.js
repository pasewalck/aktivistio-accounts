import express from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import i18n from 'i18n';

import { fileURLToPath } from 'url';
import { generateAsciiSecret } from './helpers/generate-secrets.js';
import { assembleUrl, extendUrl } from './helpers/url.js';
import { ipRateLimiterMiddleware } from './middlewares/rate-limiter.middlewares.js';

import csrfProtection from './middlewares/csrf-protection.middleware.js';
import dashboardRoutes from './routes/dashboard.router.js';
import oidcRoutes from './routes/oidc.router.js';
import apiRoutes from './routes/api.router.js';
import loggedOutDashboardRouter from './routes/logged-out.dashboard.router.js';
import shortSessionMiddleware from './middlewares/session.middleware.js';
import provider from './helpers/oidc/provider.js';
import langController from './controllers/lang.controller.js';
import errorsMiddleware from './middlewares/errors.middleware.js';
import logger from './helpers/logger.js';
import { createEjsViewEngine } from './helpers/ejs-render.js';
import secretService from './services/secret.service.js';
import env from './helpers/env.js';
import { warnMissingConfigurationFiles } from './helpers/configuration-files.js';
import backupService from './services/backup.service.js';
import { version } from './helpers/version.js';

// Get the current file and directory names
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

logger.debug('Initializing express');

const app = express();

// Trust one reverse-proxy hop when running behind a proxy so req.ip reflects the client
app.set('trust proxy', env.IS_BEHIND_PROXY ? 1 : false);

// Set application locals for use in views
app.locals = {
	baseUrl: env.BASE_URL,
	urlUtils: {
		assembleUrl,
		extendUrl,
	},
	app: {
		name: env.APPLICATION_NAME,
		logo: env.APPLICATION_LOGO,
	},
	account: null,
	appUsesLauncher: env.USE_LAUNCHER,
	version: version,
	supportEmail: env.SUPPORT_EMAIL,
};

logger.debug('Initializing i18n for internationalization');

const locales = ['en', 'de'];

i18n.configure({
	locales: locales,
	directory: 'i18n',
	defaultLocale: 'de',
	cookie: 'i18n',
	objectNotation: true,
});

logger.debug('Checking required configuration files');
warnMissingConfigurationFiles([
	{ path: env.APPLICATION_LOGO, description: 'application logo' },
	...locales.map((locale) => ({
		path: `configuration/${locale}.consent.md`,
		description: `consent text for locale "${locale}"`,
	})),
]);

// Serve static files from the public directory
logger.debug('Setting public express route');
app.use(express.static('src/public'));

// Serve tailwind css file
app.use(express.static('src/tailwind/dist'));

// Session, cookie parsing and url encoding middleware
app.use(shortSessionMiddleware);
app.use(
	cookieParser(
		await secretService.getEntries('COOKIE_PARSER_SECRET', () => generateAsciiSecret(40), {
			lifeTime: 365,
			graceTime: 30,
		}),
		{
			secure: env.IS_SECURE_CONTEXT,
		}
	)
);
app.use(express.urlencoded({ extended: true }));

// Initialize i18n middleware
app.use(i18n.init);

logger.debug('Initializing express views and layouts');

// Set up view engine and layout
const viewsPath = path.join(__dirname, 'views');
app.set('views', viewsPath);
app.set('layout', './layouts/main');
app.engine(
	'ejs',
	createEjsViewEngine({
		viewsPath,
		defaultLayout: app.get('layout'),
	})
);
app.set('view engine', 'ejs');

logger.debug('Initializing middlewares');

// Global rate limiter middleware
if (env.RATE_LIMITER.USE_GLOBAL_PROTECTION) app.use(ipRateLimiterMiddleware);

// Attach OIDC callback
logger.debug('Attaching OIDC callback');
app.use('/oidc', await provider.callback());

// CSRF protection middleware
app.use(csrfProtection);

logger.debug('Initializing routers');

// Bind routes to the application
oidcRoutes(app);
dashboardRoutes(app);
apiRoutes(app);
loggedOutDashboardRouter(app);

// Health check route
logger.debug('Attaching health check route');
app.get('/health', (req, res) => {
	res.status(200).json({ status: 'OK', timestamp: new Date() });
});

//Unlock Redirect
app.get('/unlock', (req, res) => {
	res.redirect(extendUrl(env.BASE_URL).href);
});
app.post('/unlock', (req, res) => {
	res.redirect(extendUrl(env.BASE_URL).href);
});

// Attach language change controller
logger.debug('Attaching language controller');
app.get('/change-language', langController.changeLanguage);

// Attach error handling middleware
logger.debug('Attaching errors middleware');
app.use(errorsMiddleware);

backupService.init();

export default app;
