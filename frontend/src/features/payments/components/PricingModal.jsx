import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Crown, Zap, CheckCircle2, ShieldCheck, Loader2, CreditCard } from 'lucide-react';
import { useAuth } from '../../auth/context/AuthContext';
import {
  DEFAULT_PLANS,
  fetchEntitlementStatus,
  startRazorpayCheckout,
} from '../utils/razorpay';

const PricingModal = ({ isOpen, onClose, entitlement: initialEntitlement, onEntitlementUpdated, promptMessage = '' }) => {
  const { user, session } = useAuth();
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [localEntitlement, setLocalEntitlement] = useState(null);
  const [razorpayEnabled, setRazorpayEnabled] = useState(true);
  const [loadingPlanId, setLoadingPlanId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const entitlement = localEntitlement ?? initialEntitlement ?? null;

  useEffect(() => {
    if (!isOpen || !user) return;
    let active = true;

    fetchEntitlementStatus(session)
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
        if (data.entitlement) {
          setLocalEntitlement(data.entitlement);
          onEntitlementUpdated?.(data.entitlement);
        }
        setRazorpayEnabled(data.razorpayEnabled !== false);
      })
      .catch(() => {
        // Keep DEFAULT_PLANS rendered if status check fails temporarily
      });

    return () => {
      active = false;
    };
  }, [isOpen, user, session, onEntitlementUpdated]);

  const handleClose = () => {
    setErrorMsg('');
    setSuccessMsg('');
    onClose?.();
  };

  const handleSelectPlan = async (planId) => {
    setErrorMsg('');
    setSuccessMsg('');
    setLoadingPlanId(planId);

    await startRazorpayCheckout({
      planId,
      session,
      user,
      onSuccess: (data) => {
        setLoadingPlanId(null);
        if (data?.entitlement) {
          setLocalEntitlement(data.entitlement);
          onEntitlementUpdated?.(data.entitlement);
        }
        setSuccessMsg('Payment verified! Your Virtual Try-On access is now unlocked.');
      },
      onError: (msg) => {
        setLoadingPlanId(null);
        setErrorMsg(msg);
      },
      onDismiss: () => {
        setLoadingPlanId(null);
      },
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && !loadingPlanId && handleClose()}
        >
          <motion.div
            initial={{ scale: 0.94, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 20 }}
            className="bg-white w-full max-w-4xl rounded-[2.25rem] overflow-hidden shadow-2xl relative border border-gray-100 my-auto"
          >
            {/* Header */}
            <div className="p-6 sm:p-8 pb-5 border-b border-gray-100 flex items-start justify-between gap-4 bg-gradient-to-r from-gray-50 to-white">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold uppercase tracking-wider mb-2">
                  <Sparkles size={13} /> Virtual Try-On Studio Access
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                  Upgrade or Top Up Credits
                </h3>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  Pay securely via UPI, Cards, Netbanking, or Wallets powered by Razorpay.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(loadingPlanId)}
                onClick={handleClose}
                className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 transition-colors flex-shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              {/* Current Balance Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50 border border-gray-200/80 rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    entitlement?.isProActive ? 'bg-amber-100 text-amber-700' : 'bg-primary text-white'
                  }`}>
                    {entitlement?.isProActive ? <Crown size={20} /> : <Zap size={20} />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Current Balance</p>
                    <p className="text-sm font-extrabold text-gray-900">
                      {entitlement?.isProActive
                        ? `Pro Stylist Pass Active (expires ${new Date(entitlement.proExpiresAt).toLocaleDateString()})`
                        : `${entitlement?.credits ?? 0} Virtual Try-On Credit${(entitlement?.credits ?? 0) === 1 ? '' : 's'} remaining`}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-full self-start sm:self-auto">
                  <ShieldCheck size={14} /> Instant Activation
                </span>
              </div>

              {promptMessage && !successMsg && !errorMsg && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  {promptMessage}
                </div>
              )}

              {!razorpayEnabled && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  Razorpay test/live API keys are not configured on the backend yet (`RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`).
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-bold flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={18} className="flex-shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
                  >
                    Continue Try-On
                  </button>
                </div>
              )}

              {/* Plan Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((plan) => {
                  const isPro = plan.type === 'subscription';
                  const isLoading = loadingPlanId === plan.id;

                  return (
                    <div
                      key={plan.id}
                      className={`relative rounded-3xl p-6 border flex flex-col justify-between transition-all ${
                        isPro
                          ? 'bg-primary text-white border-primary shadow-xl'
                          : 'bg-white text-gray-900 border-gray-200 hover:border-gray-300 hover:shadow-md'
                      }`}
                    >
                      {plan.badge && (
                        <span
                          className={`absolute top-4 right-4 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                            isPro
                              ? 'bg-white text-primary'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {plan.badge}
                        </span>
                      )}

                      <div>
                        <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${
                          isPro ? 'text-gray-300' : 'text-gray-400'
                        }`}>
                          {isPro ? 'Monthly Pass' : 'Credit Pack'}
                        </p>
                        <h4 className="text-xl font-black mb-1">{plan.name}</h4>
                        <p className={`text-xs font-semibold mb-4 ${
                          isPro ? 'text-gray-200' : 'text-gray-600'
                        }`}>
                          {plan.subtitle}
                        </p>

                        <div className="flex items-baseline gap-1.5 mb-4">
                          <span className="text-3xl font-black">{plan.displayPrice}</span>
                          <span className={`text-xs font-medium ${
                            isPro ? 'text-gray-300' : 'text-gray-400'
                          }`}>
                            {plan.periodLabel}
                          </span>
                        </div>

                        <p className={`text-xs leading-relaxed mb-6 ${
                          isPro ? 'text-gray-300' : 'text-gray-500'
                        }`}>
                          {plan.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(loadingPlanId)}
                        onClick={() => handleSelectPlan(plan.id)}
                        className={`w-full py-3 px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 ${
                          isPro
                            ? 'bg-white text-primary hover:bg-gray-100'
                            : 'bg-primary text-white hover:bg-gray-800'
                        }`}
                      >
                        {isLoading ? (
                          <><Loader2 size={15} className="animate-spin" /> Opening Razorpay...</>
                        ) : (
                          <><CreditCard size={15} /> {isPro ? 'Activate Pro Pass' : `Buy for ${plan.displayPrice}`}</>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PricingModal;
