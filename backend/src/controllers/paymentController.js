const crypto = require('crypto');
const Razorpay = require('razorpay');
const {
  PLANS,
  getOrInitEntitlement,
  createPendingTransaction,
  fulfillVerifiedOrder,
  getUserTransactions,
} = require('../services/entitlementService');

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
};

const isRazorpayConfigured = () => {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
};

// @desc    Get available Razorpay plans
// @route   GET /api/payments/plans
// @access  Public
const getPlans = async (_req, res) => {
  return res.json({
    plans: Object.values(PLANS),
    razorpayEnabled: isRazorpayConfigured(),
  });
};

// @desc    Get current user's VTON credits, Pro status, and payment history
// @route   GET /api/payments/status
// @access  Private (Supabase JWT)
const getPaymentStatus = async (req, res) => {
  try {
    const [entitlement, transactions] = await Promise.all([
      getOrInitEntitlement(req.user.id),
      getUserTransactions(req.user.id, 10),
    ]);

    return res.json({
      entitlement,
      transactions,
      plans: Object.values(PLANS),
      razorpayEnabled: isRazorpayConfigured(),
    });
  } catch (error) {
    console.error('Get payment status error:', error.message);
    return res.status(500).json({
      message: error.message || 'Failed to fetch payment status.',
    });
  }
};

// @desc    Create a Razorpay order for credit pack or Pro monthly pass
// @route   POST /api/payments/create-order
// @access  Private (Supabase JWT)
const createOrder = async (req, res) => {
  try {
    const { planId } = req.body;
    const plan = PLANS[planId];

    if (!plan) {
      return res.status(400).json({ message: 'Invalid plan selected.' });
    }

    if (!Number.isInteger(plan.amountPaise) || plan.amountPaise < 100) {
      return res.status(400).json({ message: 'Order amount must be at least 100 paise (₹1).' });
    }

    const razorpay = getRazorpayClient();
    if (!razorpay) {
      return res.status(503).json({
        message: 'Razorpay is not configured on the server. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
        code: 'RAZORPAY_NOT_CONFIGURED',
      });
    }

    const receipt = `aw_${req.user.id.slice(0, 8)}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: plan.amountPaise,
      currency: plan.currency,
      receipt,
      notes: {
        userId: req.user.id,
        email: req.user.email || '',
        planId: plan.id,
      },
    });

    await createPendingTransaction({
      userId: req.user.id,
      plan,
      razorpayOrderId: order.id,
    });

    return res.status(201).json({
      order_id: order.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      plan,
    });
  } catch (error) {
    console.error('Create Razorpay order error:', error?.error?.description || error.message);
    const status = error?.statusCode === 401 ? 401 : 500;
    return res.status(status).json({
      message: error?.error?.description || error.message || 'Failed to initiate payment order.',
    });
  }
};

// @desc    Verify Razorpay Checkout payment signature and grant credits/Pro pass
// @route   POST /api/payments/verify
// @access  Private (Supabase JWT)
const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing Razorpay payment verification fields.' });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return res.status(503).json({
        message: 'Razorpay secret key is not configured on the server.',
        code: 'RAZORPAY_NOT_CONFIGURED',
      });
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const providedBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const isValidSignature =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!isValidSignature) {
      return res.status(400).json({ message: 'Invalid payment signature. Verification failed.' });
    }

    const result = await fulfillVerifiedOrder({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      expectedUserId: req.user.id,
    });

    return res.json({
      success: true,
      alreadyFulfilled: result.alreadyFulfilled,
      entitlement: result.entitlement,
      transaction: result.transaction,
    });
  } catch (error) {
    console.error('Verify Razorpay payment error:', error.message);
    const status = error.code === 'ORDER_NOT_FOUND' ? 404 : error.code === 'FORBIDDEN_ORDER' ? 403 : 500;
    return res.status(status).json({
      message: error.message || 'Payment verification failed.',
    });
  }
};

// @desc    Razorpay server-to-server webhook for payment.captured / order.paid
// @route   POST /api/payments/webhook
// @access  Public (HMAC-verified via RAZORPAY_WEBHOOK_SECRET)
const handleWebhook = async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).json({ message: 'Webhook secret not configured.' });
    }

    const signature = req.headers['x-razorpay-signature'];
    if (!signature) {
      return res.status(400).json({ message: 'Missing webhook signature.' });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const providedBuf = Buffer.from(String(signature), 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const isValid =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!isValid) {
      return res.status(400).json({ message: 'Invalid webhook signature.' });
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
      const paymentId = paymentEntity?.id || null;

      if (orderId) {
        await fulfillVerifiedOrder({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: null,
        });
      }
    }

    return res.json({ received: true });
  } catch (error) {
    console.error('Razorpay webhook error:', error.message);
    return res.status(500).json({ message: 'Webhook processing failed.' });
  }
};

module.exports = {
  getPlans,
  getPaymentStatus,
  createOrder,
  verifyPayment,
  handleWebhook,
};
