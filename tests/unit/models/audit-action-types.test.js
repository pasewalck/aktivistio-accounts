import { describe, it, expect } from 'vitest';
import { AuditActionType } from '../../../src/models/audit-action-types.js';

describe('AuditActionType', () => {
	it('returns the matching action type by id', () => {
		expect(AuditActionType.byId(AuditActionType.LOGIN_SUCCESS.id)).toBe(AuditActionType.LOGIN_SUCCESS);
	});

	it('falls back to UNKNOWN for unknown action type ids', () => {
		expect(AuditActionType.byId(9999)).toBe(AuditActionType.UNKNOWN);
	});
});
