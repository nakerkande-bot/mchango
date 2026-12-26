import { appendAudit, type Queryable } from '../infra/database.js';
import type { StaffMember } from './staff-auth.service.js';

/** Inscrit une action de l'équipe dans le journal, au nom de son auteur. */
export const journalStaff = (q: Queryable, staff: StaffMember, action: string, payload: object) =>
  appendAudit(q, { groupId: null, actor: { type: 'staff', id: staff.id }, action, payload });
