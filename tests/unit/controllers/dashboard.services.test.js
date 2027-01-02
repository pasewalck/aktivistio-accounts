import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validationResult, matchedData } from 'express-validator';
import dashboardController from '../../../src/controllers/dashboard.controller.js';
import dashboardRenderer from '../../../src/renderers/dashboard.renderer.js';
import oidcClientService from '../../../src/services/oidc-client.service.js';
import auditService from '../../../src/services/audit.service.js';
import { AuditActionType } from '../../../src/models/audit-action-types.js';
import { ClientError } from '../../../src/models/errors.js';

vi.mock('express-validator');
vi.mock('../../../src/renderers/dashboard.renderer.js');
vi.mock('../../../src/services/oidc-client.service.js');
vi.mock('../../../src/services/audit.service.js');

const makeReq = (overrides = {}) => ({ __: vi.fn((key) => key), ...overrides });
const makeRes = () => ({ __: vi.fn((key) => key), redirect: vi.fn() });

const existingClient = () => ({
	client_id: 'c1',
	client_name: 'Old Name',
	advanced: '{}',
	hasSecret: true,
});

describe('dashboard.controller services', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe('serviceAddPost', () => {
		it('shows the one-time secret page when a secret is generated', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.create.mockReturnValue({ client: { client_id: 'c1' }, secret: 'secret-value' });

			const req = makeReq({ body: {}, account: { id: 'a1' } });
			const res = makeRes();
			await dashboardController.serviceAddPost(req, res);

			expect(dashboardRenderer.serviceSecret).toHaveBeenCalledWith(req, res, 'c1', 'secret-value');
			expect(res.redirect).not.toHaveBeenCalled();
			expect(auditService.appendAuditLog).toHaveBeenCalledWith(
				req.account,
				AuditActionType.SERVICE_CREATED,
				'c1',
				null
			);
		});

		it('redirects to the edit page for public clients', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.create.mockReturnValue({ client: { client_id: 'c1' }, secret: null });

			const res = makeRes();
			await dashboardController.serviceAddPost(makeReq({ body: {}, account: { id: 'a1' } }), res);

			expect(dashboardRenderer.serviceSecret).not.toHaveBeenCalled();
			expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('services/edit/c1'));
		});

		it('maps service field errors to their fields when create rejects', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({});
			const error = new ClientError('validation.oidc_client.redirect_uris_invalid');
			error.validationErrors = { redirect_uris: 'validation.oidc_client.redirect_uris_invalid' };
			oidcClientService.create.mockImplementation(() => {
				throw error;
			});

			const req = makeReq({
				body: { client_name: 'X', adminPassword: 'pw', _csrf: 't', unexpectedField: 'drop-me' },
			});
			const res = makeRes();
			await dashboardController.serviceAddPost(req, res);

			expect(dashboardRenderer.manageService).toHaveBeenCalledWith(
				req,
				res,
				null,
				{ client_name: 'X' },
				{ redirect_uris: { msg: 'validation.oidc_client.redirect_uris_invalid' } }
			);
		});

		it('falls back to a form-level error when create rejects without field errors', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.create.mockImplementation(() => {
				throw new ClientError('adapter.client.id_conflict');
			});

			const req = makeReq({ body: {} });
			const res = makeRes();
			await dashboardController.serviceAddPost(req, res);

			expect(dashboardRenderer.manageService).toHaveBeenCalledWith(
				req,
				res,
				null,
				{},
				{ _form: { msg: 'adapter.client.id_conflict' } }
			);
		});
	});

	describe('serviceEditSavePost', () => {
		it('throws not_found when validation fails for a client that no longer exists', async () => {
			vi.mocked(validationResult).mockResolvedValue({
				isEmpty: () => false,
				array: () => [{ msg: 'adapter.client.not_found' }],
				mapped: () => ({ id: { msg: 'adapter.client.not_found' } }),
			});
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.findForAdmin.mockReturnValue(undefined);

			const res = makeRes();
			await expect(
				dashboardController.serviceEditSavePost(makeReq({ params: { id: 'gone' }, body: {} }), res)
			).rejects.toThrow('adapter.client.not_found');
			expect(dashboardRenderer.manageService).not.toHaveBeenCalled();
		});

		it('re-renders with merged client data on validation failure', async () => {
			vi.mocked(validationResult).mockResolvedValue({
				isEmpty: () => false,
				array: () => [],
				mapped: () => ({ client_name: { msg: 'validation.oidc_client.client_name_required' } }),
			});
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.findForAdmin.mockReturnValue(existingClient());

			const req = makeReq({ params: { id: 'c1' }, body: { client_name: '', adminPassword: 'pw', _csrf: 't' } });
			const res = makeRes();
			await dashboardController.serviceEditSavePost(req, res);

			expect(dashboardRenderer.manageService).toHaveBeenCalledWith(
				req,
				res,
				'c1',
				{ ...existingClient(), client_name: '' },
				{ client_name: { msg: 'validation.oidc_client.client_name_required' } }
			);
		});

		it('maps service field errors to their fields when update rejects', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.findForAdmin.mockReturnValue(existingClient());
			const error = new ClientError('validation.oidc_client.redirect_uris_invalid');
			error.validationErrors = { redirect_uris: 'validation.oidc_client.redirect_uris_invalid' };
			oidcClientService.update.mockImplementation(() => {
				throw error;
			});

			const req = makeReq({ params: { id: 'c1' }, body: { redirect_uris: 'bad', adminPassword: 'pw' } });
			const res = makeRes();
			await dashboardController.serviceEditSavePost(req, res);

			expect(dashboardRenderer.manageService).toHaveBeenCalledWith(
				req,
				res,
				'c1',
				{ ...existingClient(), redirect_uris: 'bad' },
				{ redirect_uris: { msg: 'validation.oidc_client.redirect_uris_invalid' } }
			);
		});

		it('throws not_found when update rejects for a client that vanished', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.update.mockImplementation(() => {
				throw new ClientError('adapter.client.not_found');
			});
			oidcClientService.findForAdmin.mockReturnValue(undefined);

			const res = makeRes();
			await expect(
				dashboardController.serviceEditSavePost(makeReq({ params: { id: 'c1' }, body: {} }), res)
			).rejects.toThrow('adapter.client.not_found');
		});

		it('redirects to the edit page on success', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.update.mockReturnValue({ client: {}, secret: null });

			const req = makeReq({ params: { id: 'c1' }, body: {}, account: { id: 'a1' } });
			const res = makeRes();
			await dashboardController.serviceEditSavePost(req, res);

			expect(oidcClientService.update).toHaveBeenCalledWith('c1', req.body);
			expect(auditService.appendAuditLog).toHaveBeenCalledWith(
				req.account,
				AuditActionType.SERVICE_UPDATED,
				'c1',
				null
			);
			expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('services/edit/c1'));
		});

		it('shows the one-time secret after switching to a confidential auth method', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.update.mockReturnValue({ client: {}, secret: 'new-secret' });

			const res = makeRes();
			await dashboardController.serviceEditSavePost(makeReq({ params: { id: 'c1' }, body: {} }), res);

			expect(dashboardRenderer.serviceSecret).toHaveBeenCalledWith(expect.anything(), res, 'c1', 'new-secret');
			expect(res.redirect).not.toHaveBeenCalled();
		});
	});

	describe('serviceRotateSecretPost', () => {
		it('renders the secret page after rotation', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.rotateSecret.mockReturnValue({ client: {}, secret: 'rotated-secret' });

			const req = makeReq({ params: { id: 'c1' }, body: {}, account: { id: 'a1' } });
			const res = makeRes();
			await dashboardController.serviceRotateSecretPost(req, res);

			expect(auditService.appendAuditLog).toHaveBeenCalledWith(
				req.account,
				AuditActionType.SERVICE_SECRET_ROTATED,
				'c1',
				null
			);
			expect(dashboardRenderer.serviceSecret).toHaveBeenCalledWith(req, res, 'c1', 'rotated-secret');
		});

		it('throws when the auth method does not use a client secret', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.rotateSecret.mockImplementation(() => {
				throw new ClientError('validation.oidc_client.secret_not_applicable');
			});

			const res = makeRes();
			await expect(
				dashboardController.serviceRotateSecretPost(makeReq({ params: { id: 'c1' }, body: {} }), res)
			).rejects.toThrow('validation.oidc_client.secret_not_applicable');
		});

		it('throws not_found when validation fails for a client that no longer exists', async () => {
			vi.mocked(validationResult).mockResolvedValue({
				isEmpty: () => false,
				array: () => [],
				mapped: () => ({ id: { msg: 'adapter.client.not_found' } }),
			});
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.findForAdmin.mockReturnValue(undefined);

			const res = makeRes();
			await expect(
				dashboardController.serviceRotateSecretPost(makeReq({ params: { id: 'gone' }, body: {} }), res)
			).rejects.toThrow('adapter.client.not_found');
		});
	});

	describe('serviceEditDeletePost', () => {
		it('throws not_found when validation fails for a client that no longer exists', async () => {
			vi.mocked(validationResult).mockResolvedValue({
				isEmpty: () => false,
				array: () => [],
				mapped: () => ({ id: { msg: 'adapter.client.not_found' } }),
			});
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.findForAdmin.mockReturnValue(undefined);

			const res = makeRes();
			await expect(
				dashboardController.serviceEditDeletePost(makeReq({ params: { id: 'gone' }, body: {} }), res)
			).rejects.toThrow('adapter.client.not_found');
			expect(dashboardRenderer.manageService).not.toHaveBeenCalled();
		});

		it('re-renders with merged client data on validation failure', async () => {
			vi.mocked(validationResult).mockResolvedValue({
				isEmpty: () => false,
				array: () => [],
				mapped: () => ({ deleteAdminConfirm: { msg: 'admin.delete.confirmation_required' } }),
			});
			vi.mocked(matchedData).mockResolvedValue({});
			oidcClientService.findForAdmin.mockReturnValue(existingClient());

			const req = makeReq({
				params: { id: 'c1' },
				body: { deletePermAdminPassword: 'pw', deleteAdminConfirm: '' },
			});
			const res = makeRes();
			await dashboardController.serviceEditDeletePost(req, res);

			expect(dashboardRenderer.manageService).toHaveBeenCalledWith(req, res, 'c1', existingClient(), {
				deleteAdminConfirm: { msg: 'admin.delete.confirmation_required' },
			});
			expect(oidcClientService.remove).not.toHaveBeenCalled();
		});

		it('removes the service and redirects on success', async () => {
			vi.mocked(validationResult).mockResolvedValue({ isEmpty: () => true });
			vi.mocked(matchedData).mockResolvedValue({ id: 'c1' });
			oidcClientService.findForAdmin.mockReturnValue(existingClient());

			const req = makeReq({ params: { id: 'c1' }, body: {}, account: { id: 'a1' } });
			const res = makeRes();
			await dashboardController.serviceEditDeletePost(req, res);

			expect(oidcClientService.remove).toHaveBeenCalledWith('c1');
			expect(auditService.appendAuditLog).toHaveBeenCalledWith(
				req.account,
				AuditActionType.SERVICE_DELETED,
				'c1',
				'Old Name'
			);
			expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('services'));
		});
	});
});
