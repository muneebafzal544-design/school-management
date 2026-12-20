'use strict';

const express = require('express');
const { platformGuard } = require('../middleware/platformGuard');
const router  = express.Router();
const { initiate, jazzcashCallback, easypaisaCallback, getStatus, list } = require('../controllers/onlinePaymentController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

// Public callbacks — JazzCash / EasyPaisa POST to these (no JWT)
router.post('/jazzcash/callback',  jazzcashCallback);
router.post('/easypaisa/callback', easypaisaCallback);

// Status check (staff poll this after initiating a payment)
router.get('/status/:txnRef', verifyToken, platformGuard, requireRole('admin', 'teacher'), getStatus);

// Admin / teacher protected
router.post(['/', '/initiate'],  verifyToken, platformGuard, requireRole('admin', 'teacher'), initiate);
router.get('/',   verifyToken, platformGuard, requireRole('admin'), list);

module.exports = router;
