const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const {
  getPlans,
  getPaymentStatus,
  createOrder,
  verifyPayment,
  handleWebhook,
} = require('../controllers/paymentController');

router.get('/plans', getPlans);
router.get('/status', requireAuth, getPaymentStatus);
router.post('/create-order', requireAuth, createOrder);
router.post('/verify', requireAuth, verifyPayment);
router.post('/webhook', handleWebhook);

module.exports = router;
