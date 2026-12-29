
import express from 'express';
import Razorpay from 'razorpay';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

// Serve website files and images
app.use(express.json({ limit: '30kb' }));
app.use(express.static(process.cwd()));

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

const razorpay = KEY_ID && KEY_SECRET
  ? new Razorpay({
      key_id: KEY_ID,
      key_secret: KEY_SECRET
    })
  : null;

const ALLOWED_PRODUCTS = new Map([
  ['Black Wild Honey 250g', 79900],
  ['Blossom Sunflower Honey 250g', 79900],
  ['Royal jelly 250g', 119900],
  ['Turmeric Honey 250g', 79900],
  ['Lemon Honey', 79900],
  ['Bee-Pollen', 79900],
  ['BeeHive Honey box', 1899900],
  ['BeeHive single Honey box', 299900]
]);

// Create Razorpay order
app.post('/api/create-order', async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({
        error: 'Razorpay is not configured.'
      });
    }

    const items = req.body.items;

    if (!Array.isArray(items) || !items.length || items.length > 30) {
      return res.status(400).json({
        error: 'Your cart is empty or invalid.'
      });
    }

    let total = 0;

    for (const item of items) {
      if (!item.name || !ALLOWED_PRODUCTS.has(item.name)) {
        return res.status(400).json({
          error: 'An item is unavailable.'
        });
      }

      total += ALLOWED_PRODUCTS.get(item.name);
    }

    if (!Number.isSafeInteger(total) || total < 100) {
      return res.status(400).json({
        error: 'Invalid order amount.'
      });
    }

    const order = await razorpay.orders.create({
      amount: total,
      currency: 'INR',
      receipt: `bh_${Date.now()}`
    });

    return res.json({
      keyId: KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency
    });

  } catch (error) {
    console.error('Create order error:', error.message);

    return res.status(500).json({
      error: 'Unable to create payment order.'
    });
  }
});

// Verify Razorpay payment
app.post('/api/verify-payment', (req, res) => {
  try {
    if (!KEY_SECRET) {
      return res.status(503).json({
        error: 'Payment verification is not configured.'
      });
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId
    } = req.body;

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature ||
      orderId !== razorpay_order_id
    ) {
      return res.status(400).json({
        verified: false,
        error: 'Invalid payment details.'
      });
    }

    const expected = crypto
      .createHmac('sha256', KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(razorpay_signature);

    if (
      a.length !== b.length ||
      !crypto.timingSafeEqual(a, b)
    ) {
      return res.status(400).json({
        verified: false,
        error: 'Payment verification failed.'
      });
    }

    return res.json({
      verified: true,
      paymentId: razorpay_payment_id
    });

  } catch (error) {
    console.error('Verify order error:', error.message);

    return res.status(500).json({
      verified: false,
      error: 'Unable to verify payment.'
    });
  }
});

// Website homepage and fallback
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

export default app;
