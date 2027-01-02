import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditActionType } from '../../../src/models/audit-action-types.js';

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn() } }));
vi.mock('../../../src/services/account.service.js', () => ({
	default: {
		getAll: vi.fn(),
		find: { withId: vi.fn() },
	},
}));
vi.mock('../../../src/services/oidc-client.service.js', () => ({
	default: {
		list: vi.fn(),
		findForAdmin: vi.fn(),
	},
}));
vi.mock('../../../src/services/audit.service.js', () => ({
	default: {
		getAuditLogPage: vi.fn(),
		getSystemAuditLogPage: vi.fn(),
	},
}));
vi.mock('../../../src/services/invites.service.js', () => ({ default: {} }));
vi.mock('../../../src/services/launcher.service.js', () => ({
	getKeysSlots: vi.fn(() => []),
}));

import dashboardRenderer from '../../../src/renderers/dashboard.renderer.js';
import accountService from '../../../src/services/account.service.js';
import oidcClientService from '../../../src/services/oidc-client.service.js';
import auditService from '../../../src/services/audit.service.js';

const makeReq = () => ({ account: { id: 'admin1', role: 4 }, __: vi.fn((key) => key) });
const makeRes = () => ({ __: vi.fn((key) => key), render: vi.fn() });

describe('dashboard.renderer audit logs', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('marks deleted targets even when a target name snapshot exists', () => {
		auditService.getSystemAuditLogPage.mockReturnValue({
			entries: [
				{
					time: 100,
					count: 1,
					actionType: AuditActionType.USER_DELETED_BY_ADMIN,
					accountId: 'admin1',
					sourceUsername: 'admin',
					targetType: 'account',
					targetId: 'gone-user',
					targetName: 'alice',
				},
				{
					time: 90,
					count: 1,
					actionType: AuditActionType.SERVICE_UPDATED,
					accountId: 'admin1',
					sourceUsername: 'admin',
					targetType: 'service',
					targetId: 'client1',
					targetName: 'Old Name',
				},
			],
			totalEntries: 2,
			page: 1,
		});
		accountService.getAll.mockReturnValue([]);
		oidcClientService.list.mockReturnValue([{ client_id: 'client1', client_name: 'New Name' }]);
		const res = makeRes();

		dashboardRenderer.systemAuditLog(makeReq(), res, 1, 10);

		const { auditLog } = res.render.mock.calls[0][1];
		expect(auditLog[0]).toEqual(
			expect.objectContaining({ targetDeleted: true, targetName: 'alice', sourceDeleted: false })
		);
		expect(auditLog[1]).toEqual(
			expect.objectContaining({ targetDeleted: false, targetName: 'New Name', sourceDeleted: false })
		);
	});

	it('limits audit log page links to a small window around the current page', () => {
		auditService.getAuditLogPage.mockReturnValue({ entries: [], totalEntries: 2000, page: 100 });
		const res = makeRes();

		dashboardRenderer.auditLog(makeReq(), res, 100, 10);

		const { pageNumbers, totalPages, page } = res.render.mock.calls[0][1];
		expect(totalPages).toBe(200);
		expect(page).toBe(100);
		expect(pageNumbers).toEqual([98, 99, 100, 101, 102]);
	});
});
