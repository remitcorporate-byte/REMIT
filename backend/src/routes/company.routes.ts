import { Router } from 'express';
import {
  getCompany,
  updateCompany,
  getDashboard,
  getAdvancedStats,
  getSystemStatus,
  getAuditLog,
} from '../controllers/company.controller';
import { getPlan, startPlanCheckout, verifyPlanPayment } from '../controllers/plan.controller';
import { protect, authorizePermission } from '../middleware/auth';
import { requireActiveCompany } from '../middleware/activeCompany';

const router = Router();

router.use(protect);

router.get('/', authorizePermission('company.read'), getCompany);
router.put('/', authorizePermission('company.manage'), requireActiveCompany, updateCompany);
router.get('/plan', authorizePermission('company.read'), getPlan);
router.post('/plan/checkout', authorizePermission('company.manage'), requireActiveCompany, startPlanCheckout);
router.get('/plan/verify/:reference', authorizePermission('company.manage'), verifyPlanPayment);
router.get('/dashboard', authorizePermission('dashboard.read'), getDashboard);
router.get('/stats', authorizePermission('dashboard.read'), getAdvancedStats);
router.get('/system-status', authorizePermission('system.read'), getSystemStatus);
router.get('/audit-log', authorizePermission('audit.read'), getAuditLog);

export default router;
