const express = require('express');
const router = express.Router();
const { generateOutfit, generateTryOn } = require('../controllers/aiController');
const { upload } = require('../config/cloudinary');
const { requireAuth } = require('../middleware/authMiddleware');
const { checkVtonAccess, hasValidChainToken } = require('../services/entitlementService');

const requireVtonAccess = async (req, res, next) => {
  try {
    const chainToken = req.headers['x-vton-chain-token'];
    if (chainToken && hasValidChainToken(chainToken, req.user.id)) {
      return next();
    }

    const { allowed, entitlement } = await checkVtonAccess(req.user.id);
    if (!allowed) {
      return res.status(402).json({
        message: 'You have 0 Virtual Try-On credits left. Buy a credit pack or upgrade to Pro to continue.',
        code: 'PAYMENT_REQUIRED',
        entitlement,
      });
    }
    return next();
  } catch (err) {
    console.error('VTON entitlement check error:', err.message);
    return res.status(500).json({
      message: 'Could not verify your Virtual Try-On subscription status.',
    });
  }
};

router.route('/generate').post(generateOutfit);
router.route('/try-on').post(requireAuth, requireVtonAccess, upload.any(), generateTryOn);

module.exports = router;
