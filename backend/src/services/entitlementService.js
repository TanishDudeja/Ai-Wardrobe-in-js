const crypto = require('crypto');
const { supabase, isSupabaseConfigured } = require('../config/supabase');

const FREE_INITIAL_CREDITS = 1;
const CHAIN_TOKEN_TTL_MS = 10 * 60 * 1000;

const PLANS = {
  pack_5: {
    id: 'pack_5',
    name: 'Starter Pack',
    subtitle: '5 Virtual Try-On Credits',
    description: 'Pay-as-you-go credits that never expire.',
    type: 'credits',
    credits: 5,
    amountPaise: 9900,
    currency: 'INR',
    displayPrice: '₹99',
    periodLabel: 'one-time',
  },
  pack_15: {
    id: 'pack_15',
    name: 'Stylist Pack',
    subtitle: '15 Virtual Try-On Credits',
    description: 'Best value top-up pack for frequent outfit previews.',
    type: 'credits',
    credits: 15,
    amountPaise: 24900,
    currency: 'INR',
    displayPrice: '₹249',
    periodLabel: 'one-time',
    badge: 'Popular',
  },
  pro_monthly: {
    id: 'pro_monthly',
    name: 'Pro Stylist Pass',
    subtitle: 'Unlimited Try-Ons (30 Days)',
    description: 'Unlimited virtual try-ons & priority styling access for 30 days.',
    type: 'subscription',
    durationDays: 30,
    amountPaise: 49900,
    currency: 'INR',
    displayPrice: '₹499',
    periodLabel: '/ 30 days',
    badge: 'Best Value',
  },
};

// Single-use tokens so 2-pass "Full Outfit" try-on only deducts 1 credit
const activeChainTokens = new Map();

const pruneExpiredChainTokens = () => {
  const now = Date.now();
  for (const [token, entry] of activeChainTokens.entries()) {
    if (entry.expiresAt <= now) {
      activeChainTokens.delete(token);
    }
  }
};

const issueChainToken = (userId) => {
  pruneExpiredChainTokens();
  const token = crypto.randomBytes(24).toString('hex');
  activeChainTokens.set(token, {
    userId,
    expiresAt: Date.now() + CHAIN_TOKEN_TTL_MS,
  });
  return token;
};

const consumeChainToken = (token, userId) => {
  if (!token || !userId) return false;
  pruneExpiredChainTokens();
  const entry = activeChainTokens.get(token);
  if (!entry || entry.userId !== userId || entry.expiresAt <= Date.now()) {
    return false;
  }
  activeChainTokens.delete(token);
  return true;
};

const hasValidChainToken = (token, userId) => {
  if (!token || !userId) return false;
  pruneExpiredChainTokens();
  const entry = activeChainTokens.get(token);
  return Boolean(entry && entry.userId === userId && entry.expiresAt > Date.now());
};

const formatEntitlement = (row) => {
  const now = new Date();
  const expiresAt = row?.pro_expires_at ? new Date(row.pro_expires_at) : null;
  const isProActive = row?.plan === 'pro' && expiresAt !== null && expiresAt > now;

  return {
    userId: row.user_id,
    credits: typeof row.credits === 'number' ? row.credits : 0,
    plan: isProActive ? 'pro' : 'free',
    isProActive,
    proExpiresAt: isProActive ? expiresAt.toISOString() : null,
  };
};

const assertSupabaseReady = () => {
  if (!isSupabaseConfigured()) {
    const err = new Error('Supabase client is not configured.');
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }
};

/**
 * Fetches a user's entitlement row, creating a default row with 1 free credit if absent.
 */
const getOrInitEntitlement = async (userId) => {
  assertSupabaseReady();

  const { data: existing, error: fetchErr } = await supabase
    .from('user_entitlements')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchErr) {
    throw new Error(`Failed to load user entitlement: ${fetchErr.message}`);
  }

  if (existing) {
    return formatEntitlement(existing);
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('user_entitlements')
    .insert([
      {
        user_id: userId,
        credits: FREE_INITIAL_CREDITS,
        plan: 'free',
      },
    ])
    .select('*')
    .single();

  if (insertErr) {
    // Handle concurrent first-request insert race gracefully
    const { data: retryRow, error: retryErr } = await supabase
      .from('user_entitlements')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (retryErr || !retryRow) {
      throw new Error(`Failed to initialize user entitlement: ${insertErr.message}`);
    }
    return formatEntitlement(retryRow);
  }

  return formatEntitlement(inserted);
};

const checkVtonAccess = async (userId) => {
  const entitlement = await getOrInitEntitlement(userId);
  const allowed = entitlement.isProActive || entitlement.credits > 0;
  return { allowed, entitlement };
};

/**
 * Consumes 1 VTON credit if the user is not on an active Pro plan.
 */
const consumeVtonCredit = async (userId) => {
  const entitlement = await getOrInitEntitlement(userId);
  if (entitlement.isProActive) {
    return { consumed: false, entitlement };
  }

  if (entitlement.credits <= 0) {
    const err = new Error('No Virtual Try-On credits remaining.');
    err.code = 'PAYMENT_REQUIRED';
    throw err;
  }

  const nextCredits = entitlement.credits - 1;
  const { data: updated, error } = await supabase
    .from('user_entitlements')
    .update({
      credits: nextCredits,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .gte('credits', 1)
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to deduct try-on credit: ${error.message}`);
  }

  if (!updated) {
    const err = new Error('No Virtual Try-On credits remaining.');
    err.code = 'PAYMENT_REQUIRED';
    throw err;
  }

  return { consumed: true, entitlement: formatEntitlement(updated) };
};

/**
 * Records an unpaid Razorpay order before Checkout opens.
 */
const createPendingTransaction = async ({ userId, plan, razorpayOrderId }) => {
  assertSupabaseReady();

  const { data, error } = await supabase
    .from('payment_transactions')
    .insert([
      {
        user_id: userId,
        plan_id: plan.id,
        amount_paise: plan.amountPaise,
        currency: plan.currency,
        credits_added: plan.type === 'credits' ? plan.credits : 0,
        razorpay_order_id: razorpayOrderId,
        status: 'created',
      },
    ])
    .select('*')
    .single();

  if (error) {
    throw new Error(`Failed to record payment order: ${error.message}`);
  }
  return data;
};

/**
 * Idempotently marks a Razorpay order as paid and grants credits or 30-day Pro access.
 */
const fulfillVerifiedOrder = async ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  expectedUserId = null,
}) => {
  assertSupabaseReady();

  const { data: tx, error: txErr } = await supabase
    .from('payment_transactions')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (txErr) {
    throw new Error(`Failed to look up transaction: ${txErr.message}`);
  }
  if (!tx) {
    const err = new Error('Payment order not found.');
    err.code = 'ORDER_NOT_FOUND';
    throw err;
  }
  if (expectedUserId && tx.user_id !== expectedUserId) {
    const err = new Error('Payment order does not belong to this user.');
    err.code = 'FORBIDDEN_ORDER';
    throw err;
  }

  // Idempotency guard: if already paid, return current entitlement without double-granting
  if (tx.status === 'paid') {
    const currentEntitlement = await getOrInitEntitlement(tx.user_id);
    return { alreadyFulfilled: true, transaction: tx, entitlement: currentEntitlement };
  }

  const plan = PLANS[tx.plan_id];
  if (!plan) {
    throw new Error(`Unknown plan_id on transaction: ${tx.plan_id}`);
  }

  // Atomically claim the transaction by updating only when status === 'created'
  const { data: updatedTx, error: markErr } = await supabase
    .from('payment_transactions')
    .update({
      status: 'paid',
      razorpay_payment_id: razorpayPaymentId || tx.razorpay_payment_id,
      razorpay_signature: razorpaySignature || tx.razorpay_signature,
      paid_at: new Date().toISOString(),
    })
    .eq('id', tx.id)
    .eq('status', 'created')
    .select('*')
    .maybeSingle();

  if (markErr) {
    throw new Error(`Failed to finalize transaction: ${markErr.message}`);
  }

  if (!updatedTx) {
    // Another concurrent request (e.g. webhook vs client verify) just fulfilled it
    const currentEntitlement = await getOrInitEntitlement(tx.user_id);
    return { alreadyFulfilled: true, transaction: tx, entitlement: currentEntitlement };
  }

  const current = await getOrInitEntitlement(tx.user_id);
  const now = new Date();
  const updatePayload = {
    updated_at: now.toISOString(),
  };

  if (plan.type === 'credits') {
    updatePayload.credits = current.credits + plan.credits;
  } else if (plan.type === 'subscription') {
    const baseDate = current.proExpiresAt ? new Date(current.proExpiresAt) : now;
    const nextExpiry = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
    updatePayload.plan = 'pro';
    updatePayload.pro_expires_at = nextExpiry.toISOString();
  }

  const { data: updatedEntitlement, error: entErr } = await supabase
    .from('user_entitlements')
    .update(updatePayload)
    .eq('user_id', tx.user_id)
    .select('*')
    .single();

  if (entErr) {
    throw new Error(`Failed to grant entitlement: ${entErr.message}`);
  }

  return {
    alreadyFulfilled: false,
    transaction: updatedTx,
    entitlement: formatEntitlement(updatedEntitlement),
  };
};

const getUserTransactions = async (userId, limit = 10) => {
  assertSupabaseReady();

  const { data, error } = await supabase
    .from('payment_transactions')
    .select('id, plan_id, amount_paise, currency, credits_added, razorpay_order_id, razorpay_payment_id, status, created_at, paid_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load transactions: ${error.message}`);
  }
  return data || [];
};

module.exports = {
  PLANS,
  issueChainToken,
  consumeChainToken,
  hasValidChainToken,
  getOrInitEntitlement,
  checkVtonAccess,
  consumeVtonCredit,
  createPendingTransaction,
  fulfillVerifiedOrder,
  getUserTransactions,
};
