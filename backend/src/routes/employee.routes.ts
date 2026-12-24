import { Router } from 'express';
import {
  createEmployee,
  getEmployees,
  getEmployee,
  updateEmployee,
  deleteEmployee,
  listBanks,
  verifyBank,
  reactivateEmployee,
  previewPay,
} from '../controllers/employee.controller';
import { protect, authorizePermission } from '../middleware/auth';
import { requireActiveCompany } from '../middleware/activeCompany';

const router = Router();

router.use(protect);

router.get('/banks', authorizePermission('bank.verify'), listBanks);
router.post('/verify-bank', authorizePermission('bank.verify'), verifyBank);
router.post('/pay-preview', authorizePermission('employee.read'), previewPay);
router.route('/')
  .get(authorizePermission('employee.read'), getEmployees)
  .post(authorizePermission('employee.manage'), requireActiveCompany, createEmployee);
router.route('/:id')
  .get(authorizePermission('employee.read'), getEmployee)
  .put(authorizePermission('employee.manage'), requireActiveCompany, updateEmployee)
  .delete(authorizePermission('employee.manage'), requireActiveCompany, deleteEmployee);
router.put('/:id/reactivate', authorizePermission('employee.manage'), requireActiveCompany, reactivateEmployee);

export default router;
