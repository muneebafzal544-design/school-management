const router = require('express').Router();
const ctrl   = require('../controllers/installmentController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(verifyToken);

router.get('/',                              requireRole('admin'), asyncHandler(ctrl.getInstallments));
router.get('/upcoming',                      requireRole('admin'), asyncHandler(ctrl.getUpcomingInstallments));
router.get('/overdue',                       requireRole('admin'), asyncHandler(ctrl.getOverdueInstallments));
router.post('/create',   requireRole('admin'), asyncHandler(ctrl.createInstallmentPlan));
router.post('/:id/pay',       requireRole('admin'), asyncHandler(ctrl.payInstallment));
router.patch('/:id/reschedule', requireRole('admin'), asyncHandler(ctrl.rescheduleInstallment));
router.delete('/invoice/:invoiceId', requireRole('admin'), asyncHandler(ctrl.deleteInstallmentPlan));

module.exports = router;
