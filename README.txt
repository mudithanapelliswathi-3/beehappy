BEE-HAPPY WEBSITE — UPDATED CHECKOUT & ENQUIRIES

WHAT CHANGED (only the two requested functions)
1. Cart now opens a checkout review with order items and total. Proceed to Payment opens Razorpay Checkout with UPI, debit/credit card and netbanking methods. The server creates an order and verifies the Razorpay payment signature.
2. Enquiry form submits to beehappyorganichoney@gmail.com using FormSubmit's email delivery service and shows a success/error message.

IMPORTANT SETUP BEFORE GOING LIVE
This is now a server-backed website; do not publish it as a static-only site or open index.html directly from your computer.

RAZORPAY
1. In your Razorpay Dashboard, generate API keys (use Test Mode first).
2. Copy .env.example to .env and set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET. Never share the secret key or put it in index.html.
3. Install Node.js 18+ on your hosting server, then run: npm install
4. Start the site with: npm start
5. Deploy to a Node.js-capable host (for example Render, Railway, or a VPS). Configure the environment variables in the host dashboard instead of uploading .env.
6. Test successful, failed and cancelled payments in Razorpay Test Mode. Switch to Live API keys only after testing and account activation.

ENQUIRY EMAIL ACTIVATION
The form uses FormSubmit's AJAX endpoint to deliver enquiries to beehappyorganichoney@gmail.com. On the first submission, FormSubmit may send an activation/confirmation email to that inbox. Open it and confirm the activation link. Until the inbox is activated, the website cannot guarantee delivery. Test again after activation. FormSubmit is a third-party email delivery service.

SECURITY / PRODUCTION NOTE
- Razorpay API secret remains server-side.
- The current server validates product names and prices against the website catalogue. Update the server-side allow-list in server.js whenever you change product prices. Add a Razorpay webhook before automating fulfilment or reconciliation. The site does not yet maintain stock or fulfil orders.
- No payment credentials were included in the supplied website archive; payment cannot be completed until the merchant's own keys are configured.

Existing Bee-Happy content, product cards, assets, layout and branding have been retained.
