const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { requireSuperAdmin } = require('../middleware/authMiddleware');
const c = require('../controllers/platformController');

router.use(requireSuperAdmin);

router.get('/features',                  asyncHandler(c.listFeatures));
router.put('/schools/:id/features',      asyncHandler(c.setSchoolFeatures));
router.get('/schools/:id/activity',      asyncHandler(c.schoolActivity));
router.get('/blocked-ips',               asyncHandler(c.listBlockedIps));
router.post('/blocked-ips',              asyncHandler(c.blockAddress));
router.delete('/blocked-ips/:ip',        asyncHandler(c.unblockAddress));

module.exports = router;
