
import express from 'express';
import Razorpay from 'razorpay';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(express.json({ limit: '30kb' }));
app.use(express.static(process.cwd()));

// MongoDB connection
let mongoClientPromise;

async function getDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!mongoClientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI);
    mongoClientPromise = client.connect();
  }

  const client = await mongoClientPromise;
  return client.db(process.env.MONGODB_DB || 'BeeHappy');
}

// Gmail configuration
const mailer =
  process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.GMAIL_USER,
          pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '')
        }
      })
    : null;

// Razorpay configuration
const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

const razorpay = KEY_ID && KEY_SECRET
  ? new Razorpay({
      key_id: KEY_ID,
      key_secret: KEY_SECRET
    })
  : null;

// Bee-Happy products and prices in paise
const ALLOWED_PRODUCTS = new Map([
  ['Black Wild Honey 250g', 49900],
  ['Blossom Sunflower Honey 250g', 39900],
  ['Royal jelly 250g', 79900],
  ['Turmeric Honey 250g', 39900],
  ['Lemon Honey', 39900],
  ['Bee-Pollen', 79900],
  ['BeeHive Honey box', 1899900],
  ['BeeHive single Honey box', 299900]
]);

// Save enquiries and send Gmail notification
app.post('/api/enquiries', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const phone = String(req.body.phone || '').trim();
    const message = String(req.body.message || '').trim();

    if (!name || !email || !message) {
      return res.status(400).json({
        error: 'Name, email and message are required.'
      });
    }

    if (
      name.length > 100 ||
      email.length > 150 ||
      phone.length > 30 ||
      message.length > 2000
    ) {
      return res.status(400).json({
        error: 'Please check the length of your details.'
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: 'Please enter a valid email address.'
      });
    }

    const database = await getDatabase();

    await database.collection('enquiries').insertOne({
      name,
      email,
      phone,
      message,
      status: 'new',
      createdAt: new Date()
    });

    let emailSent = false;

    if (mailer) {
      try {
        await mailer.sendMail({
          from: `"Bee-Happy Website" <${process.env.GMAIL_USER}>`,
          to: process.env.GMAIL_USER,
          replyTo: email,
          subject: `New Bee-Happy enquiry from ${name}`,
          text: `You have received a new enquiry from your Bee-Happy website.

Name: ${name}
Email: ${email}
Phone: ${phone || 'Not provided'}

Message:
${message}

Received: ${new Date().toISOString()}`
        });

        emailSent = true;
      } catch (mailError) {
        console.error('Enquiry email error:', mailError.message);
      }
    }

    return res.status(201).json({
      success: true,
      emailSent,
      message: emailSent
        ? 'Your enquiry has been received and emailed to Bee-Happy.'
        : 'Your enquiry has been saved, but email notification could not be sent yet.'
    });

  } catch (error) {
    console.error('Enquiry error:', error.message);

    return res.status(500).json({
      error: 'Unable to save your enquiry. Please try again.'
    });
  }
});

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
      const quantity = Number(item.quantity ?? item.qty ?? 1);

      if (
        !item.name ||
        !ALLOWED_PRODUCTS.has(item.name) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 30
      ) {
        return res.status(400).json({
          error: 'An item or quantity is invalid.'
        });
      }

      total += ALLOWED_PRODUCTS.get(item.name) * quantity;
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
