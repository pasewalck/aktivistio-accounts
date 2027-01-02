import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { renderEjsFile, emulatedEjs, createEjsViewEngine } from '../../../src/helpers/ejs-render.js';

describe('ejs-render', () => {
	let baseDir;
	let viewsRoot;

	beforeEach(() => {
		baseDir = mkdtempSync(path.join(tmpdir(), 'c-authy-ejs-'));
		viewsRoot = path.join(baseDir, 'views');
		mkdirSync(viewsRoot, { recursive: true });
	});

	afterEach(() => {
		rmSync(baseDir, { recursive: true, force: true });
	});

	it('renders a template and resolves relative includes inside the root', () => {
		mkdirSync(path.join(viewsRoot, 'partials'), { recursive: true });
		writeFileSync(path.join(viewsRoot, 'partials', 'part.ejs'), 'Hello <%= name %>');
		writeFileSync(path.join(viewsRoot, 'page.ejs'), "<%- include('partials/part.ejs', { name: 'World' }) %>");

		const html = renderEjsFile(path.join(viewsRoot, 'page.ejs'), {}, { root: viewsRoot });
		expect(html).toBe('Hello World');
	});

	it('does not copy option-like keys from data into EJS options', () => {
		writeFileSync(path.join(viewsRoot, 'page.ejs'), '<%= typeof client %>|<%= delimiter %>|<%= filename %>');

		const html = renderEjsFile(
			path.join(viewsRoot, 'page.ejs'),
			{ client: true, delimiter: '?', filename: '/etc/passwd' },
			{ root: viewsRoot }
		);
		expect(html).toBe('boolean|?|/etc/passwd');
	});

	it('does not allow template data to override the include helper', () => {
		writeFileSync(path.join(viewsRoot, 'part.ejs'), 'SAFE');
		writeFileSync(path.join(viewsRoot, 'page.ejs'), "<%- include('part.ejs') %>");

		const html = renderEjsFile(
			path.join(viewsRoot, 'page.ejs'),
			{ include: () => 'OVERWRITTEN' },
			{ root: viewsRoot }
		);
		expect(html).toBe('SAFE');
	});

	it('rejects include paths that escape the allowed root', () => {
		writeFileSync(path.join(baseDir, 'outside.ejs'), 'SECRET');
		writeFileSync(path.join(viewsRoot, 'page.ejs'), "<%- include('../outside.ejs') %>");

		expect(() => renderEjsFile(path.join(viewsRoot, 'page.ejs'), {}, { root: viewsRoot })).toThrow(
			/escapes the allowed template root/
		);
	});

	it('rejects absolute include paths', () => {
		writeFileSync(path.join(baseDir, 'outside.ejs'), 'SECRET');
		writeFileSync(
			path.join(viewsRoot, 'page.ejs'),
			`<%- include(${JSON.stringify(path.join(baseDir, 'outside.ejs'))}) %>`
		);

		expect(() => renderEjsFile(path.join(viewsRoot, 'page.ejs'), {}, { root: viewsRoot })).toThrow(
			/Invalid template include path/
		);
	});

	it('rejects symlink escapes from the allowed root', () => {
		writeFileSync(path.join(baseDir, 'outside.ejs'), 'SECRET');
		symlinkSync(path.join(baseDir, 'outside.ejs'), path.join(viewsRoot, 'link.ejs'));
		writeFileSync(path.join(viewsRoot, 'page.ejs'), "<%- include('link.ejs') %>");

		expect(() => renderEjsFile(path.join(viewsRoot, 'page.ejs'), {}, { root: viewsRoot })).toThrow(
			/escapes the allowed template root/
		);
	});

	it('detects circular includes', () => {
		writeFileSync(path.join(viewsRoot, 'a.ejs'), "<%- include('b.ejs') %>");
		writeFileSync(path.join(viewsRoot, 'b.ejs'), "<%- include('a.ejs') %>");

		expect(() => renderEjsFile(path.join(viewsRoot, 'a.ejs'), {}, { root: viewsRoot })).toThrow(
			/Circular template include detected/
		);
	});

	it('throws for missing templates', () => {
		expect(() => renderEjsFile(path.join(viewsRoot, 'missing.ejs'), {}, { root: viewsRoot })).toThrow();
	});

	it('emulatedEjs renders views with layouts using the safe renderer', async () => {
		mkdirSync(path.join(viewsRoot, 'layouts'), { recursive: true });
		writeFileSync(path.join(viewsRoot, 'layouts', 'main.ejs'), '<main><%- body %></main>');
		writeFileSync(path.join(viewsRoot, 'page.ejs'), 'Hello <%= name %>');

		const renderer = await emulatedEjs('/layouts/main', viewsRoot);
		const html = await renderer.render('page', { name: 'Alice' });
		expect(html).toBe('<main>Hello Alice</main>');
	});

	describe('createEjsViewEngine', () => {
		const render = (engine, filePath, locals) =>
			new Promise((resolve, reject) => {
				engine(filePath, locals, (error, html) => (error ? reject(error) : resolve(html)));
			});

		beforeEach(() => {
			mkdirSync(path.join(viewsRoot, 'layouts'), { recursive: true });
			writeFileSync(path.join(viewsRoot, 'layouts', 'main.ejs'), '<main><%- body %></main>');
			writeFileSync(path.join(viewsRoot, 'layouts', 'centered.ejs'), '<section><%- body %></section>');
			writeFileSync(path.join(viewsRoot, 'page.ejs'), 'Hello <%= name %>');
		});

		it('renders a view with the default layout', async () => {
			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			const html = await render(engine, path.join(viewsRoot, 'page.ejs'), { name: 'Alice' });
			expect(html).toBe('<main>Hello Alice</main>');
		});

		it('supports per-render layout overrides', async () => {
			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			const html = await render(engine, path.join(viewsRoot, 'page.ejs'), {
				name: 'Alice',
				layout: 'layouts/centered',
			});
			expect(html).toBe('<section>Hello Alice</section>');
		});

		it('renders the view without a layout when layout is false', async () => {
			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			const html = await render(engine, path.join(viewsRoot, 'page.ejs'), {
				name: 'Alice',
				layout: false,
			});
			expect(html).toBe('Hello Alice');
		});

		it('does not expose layout-only or Express internal options to templates', async () => {
			writeFileSync(
				path.join(viewsRoot, 'internals.ejs'),
				'<%= typeof layout %>|<%= typeof _locals %>|<%= typeof settings %>|<%= typeof cache %>'
			);
			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			const html = await render(engine, path.join(viewsRoot, 'internals.ejs'), {
				layout: false,
				_locals: {},
				settings: {},
				cache: true,
			});
			expect(html).toBe('undefined|undefined|undefined|undefined');
		});

		it('passes locals and includes to both the view and the layout', async () => {
			mkdirSync(path.join(viewsRoot, 'partials'), { recursive: true });
			writeFileSync(path.join(viewsRoot, 'partials', 'part.ejs'), '[<%= name %>]');
			writeFileSync(path.join(viewsRoot, 'page.ejs'), "Page <%- include('partials/part.ejs') %>");
			writeFileSync(
				path.join(viewsRoot, 'layouts', 'main.ejs'),
				"<main><%- include('../partials/part.ejs') %>:<%- body %></main>"
			);

			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			const html = await render(engine, path.join(viewsRoot, 'page.ejs'), { name: 'Alice' });
			expect(html).toBe('<main>[Alice]:Page [Alice]</main>');
		});

		it('forwards rendering errors to the callback', async () => {
			const engine = createEjsViewEngine({ viewsPath: viewsRoot, defaultLayout: './layouts/main' });
			await expect(
				render(engine, path.join(viewsRoot, 'page.ejs'), { name: 'Alice', layout: 'layouts/missing' })
			).rejects.toThrow();
		});
	});
});
