import { Router } from 'express';
import {
  createPayrollDraft,
  schedulePayroll,
  getPayrolls,
  getPayroll,
  updatePayrollDraft,
  submitPayroll,
  approvePayroll,
  issueApprovalCode,
  cancelPayroll,
  retryPayroll,
  exportPayroll,
  exportSchedule,
} from '../controllers/payroll.controller';
import { protect, authorizePermission } from '../middleware/auth';
import { requireActiveCompany } from '../middleware/activeCompany';

const router = Router();

router.use(protect);

router.post('/schedule', authorizePermission('payroll.create'), requireActiveCompany, schedulePayroll);
router.post('/drafts', authorizePermission('payroll.create'), requireActiveCompany, createPayrollDraft);
router.get('/', authorizePermission('payroll.read'), getPayrolls);
router.get('/:id/export', authorizePermission('payroll.export'), exportPayroll);
// Holds tax and pension numbers, so it needs employee access as well as export.
router.get('/:id/schedules/:kind', authorizePermission('payroll.export'), authorizePermission('employee.read'), exportSchedule);
router.get('/:id', authorizePermission('payroll.read'), getPayroll);
router.put('/:id', authorizePermission('payroll.update'), requireActiveCompany, updatePayrollDraft);
router.put('/:id/submit', authorizePermission('payroll.submit'), requireActiveCompany, submitPayroll);
router.put('/:id/approve', authorizePermission('payroll.approve'), requireActiveCompany, approvePayroll);
router.post('/:id/approval-code', authorizePermission('payroll.approve'), issueApprovalCode);
router.put('/:id/cancel', authorizePermission('payroll.cancel'), requireActiveCompany, cancelPayroll);
router.put('/:id/retry', authorizePermission('payroll.retry'), requireActiveCompany, retryPayroll);

export default router;
