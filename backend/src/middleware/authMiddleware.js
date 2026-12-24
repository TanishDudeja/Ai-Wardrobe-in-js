const { supabase, isSupabaseConfigured } = require('../config/supabase');

/**
 * Verifies a Supabase Bearer JWT on incoming requests and attaches `req.user`.
 */
const requireAuth = async (req, res, next) => {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(503).json({
        message: 'Authentication service is not configured on the server.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        message: 'Authentication required. Please sign in to continue.',
        code: 'AUTH_REQUIRED',
      });
    }

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({
        message: 'Your session has expired. Please sign in again.',
        code: 'INVALID_TOKEN',
      });
    }

    req.user = data.user;
    return next();
  } catch (err) {
    console.error('Auth middleware error:', err.message);
    return res.status(401).json({
      message: 'Failed to verify authentication token.',
      code: 'AUTH_ERROR',
    });
  }
};

module.exports = { requireAuth };
