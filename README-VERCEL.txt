BEE-HAPPY WEBSITE — VERCEL + MONGODB + PAYMENT STARTER

WHAT IS INCLUDED
- Original Bee-Happy static storefront and supplied assets retained.
- Vercel serverless API at /api/*.
- MongoDB collections used by the API: products, admins, orders.
- Admin login and basic product/order dashboard at /admin.html.
- Razorpay order creation and server-side signature verification endpoints.
- .env.example template; no real secrets are included.

IMPORTANT STATUS
This is a deployment scaffold, not a fully production-ready checkout. The existing storefront cart still uses the original WhatsApp order handoff. The Razorpay API endpoints are provided but must be connected to a customer checkout UI and tested with Razorpay test credentials before accepting payments. The admin dashboard supports login, adding products, and viewing products/orders. It does not yet support editing/deleting products, refunds, shipping integrations, tax invoices, or customer account management.

REQUIRED BEFORE DEPLOYMENT
1. Create a MongoDB Atlas database user with least-privilege access to the BeeHappy database. Keep the password private.
2. Add Vercel environment variables from .env.example: MONGODB_URI, MONGODB_DB, JWT_SECRET, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, ALLOWED_ORIGIN.
3. Create an admin account locally:
   npm install
   MONGODB_URI='your-uri' ADMIN_EMAIL='your-email' ADMIN_PASSWORD='a-long-unique-password' node scripts/create-admin.mjs
   Never commit credentials or .env files to GitHub.
4. Add the initial catalogue in /admin.html after deployment. Verify every product price, pack size, image and stock status with the business owner. The source README states displayed prices are illustrative.
5. Configure Razorpay in TEST mode first. Connect the storefront checkout form to POST /api/checkout/create-order, open Razorpay Checkout using returned orderId/keyId/amount, then POST the payment response to /api/checkout/verify. Do not mark orders paid based only on the browser callback; enable Razorpay webhooks and verify webhook signatures before production.
6. Test the complete customer journey, mobile layout, database writes, admin access, payment success/failure, and order confirmation before launch.

VERCEL
- Import this folder's Git repository into Vercel.
- Framework preset: Other.
- Build command: leave blank (static HTML + serverless functions).
- Output directory: . (project root).
- Install command: npm install.
- Add environment variables, then redeploy.
- Add bee-happy.in and www.bee-happy.in under Project Settings > Domains and follow the exact DNS records Vercel provides.

SECURITY
- Never expose MongoDB URI, Razorpay secret, JWT secret, or admin password in frontend code.
- Restrict MongoDB network access where practical; do not leave database credentials public.
- Use HTTPS, strong unique admin credentials, and rotate secrets if exposed.
