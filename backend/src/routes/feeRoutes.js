const express = require('express');
const router  = express.Router();
const {
  getFeeHeads, createFeeHead, updateFeeHead, deleteFeeHead,
  getFeeStructures, upsertFeeStructure, deleteFeeStructure,
  getInvoices, getInvoice, createInvoice, generateMonthlyFees, generateAdmissionInvoice,
  updateInvoice, cancelInvoice,
  recordPayment, getPayments, voidPayment, bulkRecordPayments,
  getMonthlySummary, getOutstandingBalances, getStudentFeeHistory, exportCSV, getDashboardStats,
  getInvoicePrint, getReceiptPrint, getBulkPrintData, getByClassReport, getDailyReport,
  getConcessions, saveConcession, deleteConcession, applyScholarshipTier, applyLateFees,
  getChallanPrint, getChallanPdf, getReminderLog,
  getPaymentImportTemplate, importFeePayments, exportFeesExcel,
  sendFeeReminders,
  getSiblingGroups, getSiblingVoucher,
  getClassFeeCollection,
  getInstallments, createInstallmentPlan, deleteInstallmentPlan, payInstallment,
  bulkClassConcession,
} = require('../controllers/feeController');

const {
  getLateRules, createLateRule, updateLateRule, deleteLateRule, runLateFeeEngine,
  getFeePolicy, upsertFeePolicy,
  getStudentLedger,
  getRevenueTrend, getClassComparison, getCollectionRate, getForecast, getDefaulterHeatmap,
  getAdjustments, createAdjustment, approveAdjustment, rejectAdjustment,
  getDefaulterActions, addDefaulterAction, getDefaultersList,
  rolloverFeeStructures,
  getCollectionTargets, setCollectionTarget, deleteCollectionTarget,
  getCollectorReport,
  verifyReceipt,
} = require('../controllers/feeAdvancedController');

const { requireRole }     = require('../middleware/authMiddleware');
const { requireOwnStudent } = require('../middleware/ownership');
const { auditMiddleware } = require('../middleware/auditLog');
const { csvUpload }       = require('../middleware/upload');
const { recordPaymentValidator, createInvoiceValidator } = require('../middleware/validate');

router.use(auditMiddleware('fee'));

// Dashboard — admin + teacher can see fee stats
router.get('/dashboard-stats', requireRole('admin'), getDashboardStats);

// Fee Heads — admin only for mutations
router.get('/heads',       requireRole('admin'), getFeeHeads);
router.post('/heads',      requireRole('admin'),            createFeeHead);
router.put('/heads/:id',   requireRole('admin'),            updateFeeHead);
router.delete('/heads/:id',requireRole('admin'),            deleteFeeHead);

// Fee Structures
router.get('/structures',     requireRole('admin'), getFeeStructures);
router.post('/structures',    requireRole('admin'),            upsertFeeStructure);
router.delete('/structures/:id', requireRole('admin'),         deleteFeeStructure);

// Concessions
router.get('/concessions',             requireRole('admin'), getConcessions);
router.post('/concessions',            requireRole('admin'),            saveConcession);
router.post('/concessions/bulk-class',  requireRole('admin'), bulkClassConcession);
router.post('/concessions/apply-tier',  requireRole('admin'), applyScholarshipTier);
router.delete('/concessions/:id',      requireRole('admin'),            deleteConcession);

// Invoices
router.get('/bulk-print',                              requireRole('admin'), getBulkPrintData);
router.post('/invoices/generate-monthly',              requireRole('admin'), generateMonthlyFees);
router.post('/invoices/generate-admission/:studentId', requireRole('admin'), generateAdmissionInvoice);
router.post('/invoices/apply-late-fees',               requireRole('admin'), applyLateFees);
router.get('/invoices/:id/print',                      requireRole('admin'), getInvoicePrint);
router.get('/invoices/:id/challan',                    requireRole('admin'), getChallanPrint);
router.get('/invoices/:id/challan/pdf',                requireRole('admin'), getChallanPdf);
router.get('/invoices',                                requireRole('admin', 'student', 'parent'), requireOwnStudent(req => req.query.student_id), getInvoices);
router.post('/invoices',                               requireRole('admin'), createInvoiceValidator, createInvoice);
router.get('/invoices/:id',                            requireRole('admin'), getInvoice);
router.put('/invoices/:id',                            requireRole('admin'),            updateInvoice);
router.delete('/invoices/:id',                         requireRole('admin'),            cancelInvoice);

// Payment import
router.get('/payments/import/template', requireRole('admin'), getPaymentImportTemplate);
router.post('/payments/import',         requireRole('admin'), csvUpload.single('file'), importFeePayments);

// Payments
router.post('/payments/bulk',          requireRole('admin'),            bulkRecordPayments);
router.get('/payments/:id/receipt',    requireRole('admin'), getReceiptPrint);
router.get('/payments',                requireRole('admin'), getPayments);
router.post('/payments',               requireRole('admin'), recordPaymentValidator, recordPayment);
router.delete('/payments/:id',         requireRole('admin'),            voidPayment);

// Reports
router.get('/reports/monthly-summary',    requireRole('admin'), getMonthlySummary);
router.get('/reports/outstanding',        requireRole('admin'), getOutstandingBalances);
router.get('/reports/by-class',           requireRole('admin'), getByClassReport);
router.get('/reports/daily',              requireRole('admin'), getDailyReport);
router.get('/reports/student/:id',        requireRole('admin', 'student', 'parent'), requireOwnStudent(req => req.params.id), getStudentFeeHistory);
router.get('/reports/class-collection',   requireRole('admin'), getClassFeeCollection);
router.get('/export',                  requireRole('admin'),            exportFeesExcel);

// Fee reminders (email + SMS)
router.post('/send-reminders',         requireRole('admin'),            sendFeeReminders);
router.get ('/reminder-log',           requireRole('admin'), getReminderLog);

// Sibling vouchers (read-only, no DB writes)
router.get('/sibling-groups',  requireRole('admin'), getSiblingGroups);
router.get('/sibling-voucher', requireRole('admin'), getSiblingVoucher);

// ── ADVANCED FEE MODULE ────────────────────────────────────────────────────

// Late fee rules engine
router.get('/late-rules',          requireRole('admin'),            getLateRules);
router.post('/late-rules',         requireRole('admin'),            createLateRule);
router.put('/late-rules/:id',      requireRole('admin'),            updateLateRule);
router.delete('/late-rules/:id',   requireRole('admin'),            deleteLateRule);
router.post('/late-rules/run',     requireRole('admin'),            runLateFeeEngine);

// Fee policy (per academic year)
router.get('/policy/:year',        requireRole('admin'),            getFeePolicy);
router.put('/policy/:year',        requireRole('admin'),            upsertFeePolicy);

// Student ledger (bank-statement view)
router.get('/ledger/:studentId',   requireRole('admin'), getStudentLedger);

// Revenue analytics
router.get('/analytics/revenue-trend',    requireRole('admin'), getRevenueTrend);
router.get('/analytics/class-comparison', requireRole('admin'), getClassComparison);
router.get('/analytics/collection-rate',  requireRole('admin'), getCollectionRate);
router.get('/analytics/forecast',         requireRole('admin'), getForecast);
router.get('/analytics/defaulter-heatmap',requireRole('admin'), getDefaulterHeatmap);

// Fee adjustments (waiver / refund / correction)
router.get('/adjustments',              requireRole('admin'), getAdjustments);
router.post('/adjustments',             requireRole('admin', 'teacher'), createAdjustment);
router.post('/adjustments/:id/approve', requireRole('admin'),            approveAdjustment);
router.post('/adjustments/:id/reject',  requireRole('admin'),            rejectAdjustment);

// Defaulter workflow
router.get('/defaulters/list',    requireRole('admin'), getDefaultersList);
router.get('/defaulters/actions', requireRole('admin'), getDefaulterActions);
router.post('/defaulters/actions',requireRole('admin', 'teacher'), addDefaulterAction);

// Per-collector daily report
router.get('/reports/collector', requireRole('admin'), getCollectorReport);

// Annual rollover
router.post('/rollover', requireRole('admin'), rolloverFeeStructures);

// Collection targets
router.get('/targets',        requireRole('admin'), getCollectionTargets);
router.post('/targets',       requireRole('admin'),            setCollectionTarget);
router.delete('/targets/:id', requireRole('admin'),            deleteCollectionTarget);

// Installment plans
router.get('/invoices/:id/installments',    requireRole('admin'), getInstallments);
router.post('/invoices/:id/installments',   requireRole('admin'),            createInstallmentPlan);
router.delete('/invoices/:id/installments', requireRole('admin'),            deleteInstallmentPlan);
router.post('/installments/:id/pay',        requireRole('admin'),            payInstallment);

// Public receipt verification (no auth — for QR scanning)
router.get('/verify-receipt/:receiptNo', verifyReceipt);

module.exports = router;
