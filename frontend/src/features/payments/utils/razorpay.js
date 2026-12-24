import { supabase } from '../../../config/supabase';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const DEFAULT_PLANS = [
  {
    id: 'pack_5',
    name: 'Starter Pack',
    subtitle: '5 Virtual Try-On Credits',
    description: 'Pay-as-you-go credits that never expire.',
    type: 'credits',
    credits: 5,
    displayPrice: '₹99',
    periodLabel: 'one-time',
  },
  {
    id: 'pack_15',
    name: 'Stylist Pack',
    subtitle: '15 Virtual Try-On Credits',
    description: 'Best value top-up pack for frequent outfit previews.',
    type: 'credits',
    credits: 15,
    displayPrice: '₹249',
    periodLabel: 'one-time',
    badge: 'Popular',
  },
  {
    id: 'pro_monthly',
    name: 'Pro Stylist Pass',
    subtitle: 'Unlimited Try-Ons (30 Days)',
    description: 'Unlimited virtual try-ons & priority styling access for 30 days.',
    type: 'subscription',
    durationDays: 30,
    displayPrice: '₹499',
    periodLabel: '/ 30 days',
    badge: 'Best Value',
  },
];

let razorpayScriptPromise = null;

export const loadRazorpayScript = () => {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
};

export const getAccessToken = async (session) => {
  if (session?.access_token) return session.access_token;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
};

export const fetchEntitlementStatus = async (session) => {
  const token = await getAccessToken(session);
  if (!token) return null;

  const res = await fetch(`${API_URL}/api/payments/status`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || 'Failed to load subscription status.');
  }
  return data;
};

export const startRazorpayCheckout = async ({
  planId,
  session,
  user,
  onSuccess,
  onError,
  onDismiss,
}) => {
  try {
    const token = await getAccessToken(session);
    if (!token) {
      throw new Error('Please sign in again before making a purchase.');
    }

    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded || !window.Razorpay) {
      throw new Error('Could not load Razorpay Checkout. Check your internet connection or ad-blocker.');
    }

    const orderRes = await fetch(`${API_URL}/api/payments/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ planId }),
    });

    const orderData = await orderRes.json().catch(() => ({}));
    if (!orderRes.ok) {
      throw new Error(orderData.message || 'Could not create payment order.');
    }

    const options = {
      key: orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      name: 'AI Wardrobe',
      description: orderData.plan?.subtitle || 'Virtual Try-On Access',
      order_id: orderData.order_id || orderData.orderId,
      prefill: {
        name: user?.user_metadata?.full_name || '',
        email: user?.email || '',
      },
      theme: {
        color: '#0f172a',
      },
      modal: {
        ondismiss: () => {
          onDismiss?.();
        },
      },
      handler: async (response) => {
        try {
          const verifyRes = await fetch(`${API_URL}/api/payments/verify`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });

          const verifyData = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok) {
            throw new Error(verifyData.message || 'Payment verification failed.');
          }

          if (verifyData.entitlement) {
            window.dispatchEvent(
              new CustomEvent('entitlement_updated', { detail: verifyData.entitlement })
            );
          }

          onSuccess?.(verifyData);
        } catch (verifyErr) {
          onError?.(verifyErr.message || 'Payment succeeded but verification failed.');
        }
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (resp) => {
      onError?.(resp?.error?.description || 'Payment failed. Please try again.');
    });
    rzp.open();
  } catch (err) {
    onError?.(err.message || 'Unable to start Razorpay checkout.');
  }
};
