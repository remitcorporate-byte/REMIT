import { Router } from 'express';
import {
  deactivateTeamMember,
  getTeam,
  inviteTeamMember,
  updateTeamMemberRole,
} from '../controllers/team.controller';
import { protect, authorizePermission } from '../middleware/auth';
import { requireActiveCompany } from '../middleware/activeCompany';

const router = Router();

router.use(protect);

router.get('/', authorizePermission('team.read'), getTeam);
router.post('/invite', authorizePermission('team.manage'), requireActiveCompany, inviteTeamMember);
router.put('/:id/role', authorizePermission('team.manage'), requireActiveCompany, updateTeamMemberRole);
router.put('/:id/deactivate', authorizePermission('team.manage'), requireActiveCompany, deactivateTeamMember);

export default router;
