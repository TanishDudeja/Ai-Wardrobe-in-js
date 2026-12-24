const express = require('express');
const dotenv = require('dotenv');
// Load env vars
dotenv.config({ path: './.env' });

const cors = require('cors');
const { isSupabaseConfigured } = require('./config/supabase');
const wardrobeRoutes = require('./routes/wardrobeRoutes');
const aiRoutes = require('./routes/aiRoutes');
const authRoutes = require('./routes/authRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();

// Middleware
app.use(cors());
// Keep raw body intact for Razorpay webhook HMAC verification
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());

// Routes
app.use('/api/wardrobe', wardrobeRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/payments', paymentRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'API is running',
    database: isSupabaseConfigured() ? 'supabase' : 'unconfigured',
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Global Error Handler caught:', err);
  res.status(500).json({ message: 'Internal Server Error', error: err.message || err });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
