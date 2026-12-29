
const express = require('express');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const path = require('path');
const app = express();
app.use(express.json({ limit: '30kb' }));
app.use(express.static(__dirname));
const PORT = process.env.PORT || 3000;
const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;
const razorpay = KEY_ID && KEY_SECRET ? new Razorpay({ key_id: KEY_ID, key_secret: KEY_SECRET }) : null;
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
app.post('/api/create-order', async (req, res) => {
  try {
    if (!razorpay) return res.status(503).json({ error: 'Razorpay is not configured on the server yet. Add your live/test API credentials.' });
    const items = req.body.items;
    if (!Array.isArray(items) || !items.length || items.length > 30) return res.status(400).json({ error: 'Your cart is empty or invalid.' });
    let total = 0;
    for (const item of items) {
      if (!item.name || typeof item.name !== 'string' || !ALLOWED_PRODUCTS.has(item.name)) return res.status(400).json({ error: 'An item in your cart is not available.' });
      total += ALLOWED_PRODUCTS.get(item.name);
    }
    if (!Number.isSafeInteger(total) || total < 100) return res.status(400).json({ error: 'Order amount must be at least ₹1.' });
    const order = await razorpay.orders.create({ amount: total, currency: 'INR', receipt: `bh_${Date.now()}`, notes: { brand: 'Bee-Happy', items: items.map(x => x.name).join(', ').slice(0, 450) } });
    res.json({ keyId: KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency });
  } catch (error) { console.error('Create order error:', error.message); res.status(500).json({ error: 'Unable to create payment order. Please try again.' }); }
});
app.post('/api/verify-payment', (req, res) => {
  try {
    if (!KEY_SECRET) return res.status(503).json({ error: 'Payment verification is not configured.' });
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || orderId !== razorpay_order_id) return res.status(400).json({ verified: false, error: 'Missing or invalid payment details.' });
    const expected = crypto.createHmac('sha256', KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
    const a = Buffer.from(expected); const b = Buffer.from(razorpay_signature);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(400).json({ verified: false, error: 'Payment signature could not be verified.' });
    res.json({ verified: true, paymentId: razorpay_payment_id });
  } catch (error) { console.error('Verify payment error:', error.message); res.status(500).json({ verified: false, error: 'Unable to verify payment.' }); }
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.listen(PORT, () => console.log(`Bee-Happy website running on port ${PORT}`));
