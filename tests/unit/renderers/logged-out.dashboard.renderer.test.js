import { describe, it, expect, vi } from 'vitest';
import loggedOutRenderer from '../../../src/renderers/logged-out.dashboard.renderer.js';

describe('logged-out renderer consent loading', () => {
	it('renders an empty consent text when the file is missing', async () => {
		const res = {
			__: vi.fn((key) => key),
			getLocale: () => 'missing-locale',
			render: vi.fn(),
		};

		await loggedOutRenderer.initAccountPageConsent(res, true);
		expect(res.render).toHaveBeenCalledWith(
			'pages/logged-out/init/consent',
			expect.objectContaining({ consents: '' })
		);
	});
});
