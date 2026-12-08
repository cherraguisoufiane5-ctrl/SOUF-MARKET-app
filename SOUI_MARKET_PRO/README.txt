SOUFI STORE PRO - Supabase edition
===================================

WHAT THIS IS
- Static website files; you do not rent or manage your own server.
- Supabase provides hosted authentication and PostgreSQL database.
- Product catalogue and orders are shared between visitors through Supabase.
- Passwords are handled by Supabase Auth; this project never stores raw passwords.
- Row Level Security policies protect tables.
- Order totals and item prices are calculated again inside PostgreSQL, not trusted from the browser.

IMPORTANT LIMITATIONS
- This package does NOT include payment processing, shipping integration, invoice/tax logic, or an email/SMS notification service.
- Do not announce paid checkout as available. The order button submits an order request; the shop owner must contact/confirm the customer outside the site.
- Supabase is a hosted backend service, so this is not literally "no backend"; it is "no server for you to install/manage".
- Review Supabase's current free-plan limits, inactivity/pause rules, data location, and terms before using it commercially.
- Use real business contact details and publish privacy/return/shipping policies before accepting real customer information.
- Never place a Supabase service_role/secret key in config.js or any public website file.
- The anon/publishable key is intended for browser use only when RLS is correctly configured.

SETUP
1. Create a Supabase account and create a new project.
2. In Supabase > SQL Editor > New query, paste the full contents of supabase.sql and run it. This version also adds compatibility columns for the earlier SOUI STORE setup and creates the exact create_order(items jsonb) RPC used by app.js.
3. In Supabase > Project Settings > API, copy:
   - Project URL
   - anon/public key (NOT service_role)
4. Open config.js and replace:
   - PASTE_YOUR_SUPABASE_PROJECT_URL_HERE
   - PASTE_YOUR_SUPABASE_ANON_PUBLIC_KEY_HERE
5. Save config.js.
6. Open Authentication > URL Configuration in Supabase:
   - Set Site URL to the final published website URL.
   - Add the local preview URL and final URL to Redirect URLs if needed.
7. In Authentication > Providers > Email, configure email confirmation as you prefer. For real public use, keep email confirmation enabled and configure SMTP so confirmation emails reliably arrive. Supabase's default email service may have limits.
8. Open index.html using a local static web server or publish the folder to a static host. Some auth redirect features work better over localhost/HTTPS than file://.
9. Create your account through the site.
10. To make YOUR account the administrator, run this in Supabase SQL Editor, replacing the email:
    update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
    where email = 'YOUR_ADMIN_EMAIL@example.com';
11. Sign out and sign in again. The admin panel should now appear.
12. The SQL setup creates the public products image bucket with admin-only upload permissions. In the admin panel, add a product with a URL or upload a JPG/PNG/WEBP image (max 5 MB), set its stock, and save.
13. Create a separate customer account, place a test order, and verify that the customer can only see their own orders. Admins can change order status from the dashboard.

PUBLISHING
- Upload index.html, style.css, app.js, and config.js to a static host such as Netlify, Cloudflare Pages, or GitHub Pages.
- Also keep supabase.sql and README.txt privately as project setup documents; they need not be published with the public site.
- Add your final HTTPS domain to Supabase Auth URL Configuration.
- Test signup, email confirmation, login, admin permissions, customer order isolation, and mobile layout before announcing the shop.

SECURITY NOTES
- Admin role is stored in auth.users.raw_app_meta_data, not user-editable user_metadata.
- RLS is enabled on all application tables.
- Only active products are public.
- Customers cannot directly insert or edit order records.
- create_order() checks auth.uid(), validates item quantities and product availability, and calculates prices from the database.
- Admin users can manage products and view orders.
- Do not add any policy that lets anon/authenticated users read all profiles or orders.
- Product images are publicly readable from the products bucket, but only authenticated admins can upload, update, or delete files.
