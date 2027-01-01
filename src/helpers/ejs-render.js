import ejs from 'ejs';
import path from 'path';
import { readFileSync, realpathSync } from 'fs';
import logger from './logger.js';

const DEFAULT_VIEWS_ROOT = path.join('./src', 'views');
const MAX_INCLUDE_DEPTH = 50;

const ensureEjsExtension = (renderPath) => (renderPath.endsWith('.ejs') ? renderPath : `${renderPath}.ejs`);

/**
 * @description Resolves a template path and ensures it stays inside the allowed root.
 * @param {String} renderPath - The path to the template.
 * @param {String} root - The allowed template root directory.
 * @returns {{realRoot: String, realTarget: String}} - The resolved root and template paths.
 */
function resolveTemplatePath(renderPath, root) {
	if (typeof renderPath !== 'string' || renderPath.includes('\0')) {
		throw new Error('Invalid template path');
	}

	const realRoot = realpathSync(path.resolve(root));
	const target = path.resolve(ensureEjsExtension(renderPath));
	const realTarget = realpathSync(target);
	const relative = path.relative(realRoot, realTarget);

	if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
		throw new Error('Template path escapes the allowed template root');
	}

	return { realRoot, realTarget };
}

/**
 * @description Creates a null-prototype template data object with an internal include helper.
 * @param {Object} data - The template data.
 * @param {Function} include - The internal include helper.
 * @returns {Object} - The template data object.
 */
function createTemplateData(data, include) {
	const templateData = Object.create(null);
	if (data && typeof data === 'object') {
		for (const key of Object.keys(data)) {
			if (key === 'include') continue;
			templateData[key] = data[key];
		}
	}
	templateData.include = include;
	return templateData;
}

/**
 * @description Renders a file using EJS.
 * @param {String} renderPath - The path to the EJS file.
 * @param {Object} data - The data to be passed to the template for rendering.
 * @param {{root?: String, depth?: Number, stack?: Set<String>}} [options] - Render options.
 * @returns {String} - The rendered template as a string.
 */
export const renderEjsFile = (renderPath, data = {}, options = {}) => {
	const root = options.root || DEFAULT_VIEWS_ROOT;
	const depth = options.depth || 0;
	const stack = options.stack || new Set();

	try {
		if (depth > MAX_INCLUDE_DEPTH) {
			throw new Error('Maximum template include depth exceeded');
		}

		const { realRoot, realTarget } = resolveTemplatePath(renderPath, root);

		if (stack.has(realTarget)) {
			throw new Error('Circular template include detected');
		}

		const template = readFileSync(realTarget, 'utf8');
		const nextStack = new Set(stack);
		nextStack.add(realTarget);

		const include = (includePath, includeData = {}) => {
			if (typeof includePath !== 'string' || includePath.includes('\0') || path.isAbsolute(includePath)) {
				throw new Error('Invalid template include path');
			}

			const resolvedInclude = path.resolve(path.dirname(realTarget), includePath);
			const mergedData = Object.assign(Object.create(null), data);
			if (includeData && typeof includeData === 'object') {
				for (const key of Object.keys(includeData)) {
					if (key === 'include') continue;
					mergedData[key] = includeData[key];
				}
			}

			return renderEjsFile(resolvedInclude, mergedData, {
				root: realRoot,
				depth: depth + 1,
				stack: nextStack,
			});
		};

		return ejs.render(template, createTemplateData(data, include), {
			filename: realTarget,
			compileDebug: process.env.NODE_ENV !== 'production',
		});
	} catch (error) {
		logger.error(`Error rendering template at ${renderPath} with error:`, error);
		throw error;
	}
};

/**
 * @description Creates an emulated EJS rendering function that supports layouts.
 * @param {String} layout - The path to the layout file (default is "/layouts/main").
 * @param {String} viewsPath - The base path for the views directory (default is "./src/views").
 * @returns {{render:Function}} - An object containing the render function.
 */
export async function emulatedEjs(layout = '/layouts/main', viewsPath = DEFAULT_VIEWS_ROOT) {
	const resolvedViewsPath = path.resolve(viewsPath);

	return {
		/**
		 * @description Renders a view template wrapped in the specified layout.
		 * @param {String} renderPath - The path to the view template file.
		 * @param {Object} data - The data to be passed to both the layout and view templates.
		 * @returns {Promise<String>} - Promise for the rendered layout with the view content as string.
		 */
		render: async (renderPath, data) => {
			// Construct full paths for the layout and view templates
			const layoutTemplate = path.join(resolvedViewsPath, layout);
			const viewTemplate = path.join(resolvedViewsPath, renderPath);

			// Render the view template and pass its content to the layout. Render layout and return it
			const viewContent = renderEjsFile(viewTemplate, { ...data }, { root: resolvedViewsPath });

			return renderEjsFile(layoutTemplate, { ...data, body: viewContent }, { root: resolvedViewsPath });
		},
	};
}
