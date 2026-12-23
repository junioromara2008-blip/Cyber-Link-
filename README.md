# CYBER LINK

A fresh WhatsApp-inspired messaging app starter built with Next.js, TypeScript and Supabase.

## Included and working after configuration
- Email/password sign-up and sign-in (Supabase Auth)
- User profiles created on first sign-in
- One-to-one conversations
- Real-time text message updates
- Conversation list and search
- File/image uploads to Supabase Storage
- Responsive mobile and desktop layout
- Light/dark theme toggle

## Not included yet
This is a deployable starter, not a claim of complete WhatsApp feature parity. Voice/video calling, OTP/SMS verification, push notifications, stories/status, group administration, message editing/deletion, presence, delivery/read receipts and end-to-end encryption need additional implementation and provider configuration. Do not advertise end-to-end encryption: this starter does not provide it.

## Requirements
- Node.js 20.9 or newer
- A Supabase project
- A Vercel account (optional for deployment)

## 1. Configure Supabase
1. Create a project at https://supabase.com.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Authentication > Providers, enable Email.
4. For quick testing, you may turn off email confirmation. For a public launch, keep email confirmation enabled and configure your email provider.
5. In Storage, create a bucket named `chat-files`. This starter uses public URLs for simple setup. Before real public use, change it to private and implement signed URLs plus storage access policies.

## 2. Run locally
Copy `.env.example` to `.env.local`, then fill in:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Use the Supabase Project URL and anon/public key. Never put a `service_role` key in frontend code.

Then run:
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## 3. Deploy to Vercel
1. Push this project to a new GitHub repository.
2. Import that repository at https://vercel.com.
3. Add the two environment variables in Vercel > Project Settings > Environment Variables.
4. Deploy.
5. In Supabase Authentication > URL Configuration, add your deployed domain to Site URL and Redirect URLs.

## Android / Termux
Install Node.js and Git in Termux, extract this project, then:
```bash
cd cyber-link
npm install
cp .env.example .env.local
nano .env.local
npm run dev
```
If your phone runs out of memory during build, deploy through GitHub + Vercel instead of building on the phone.

## Important production checklist
- Add rate limits and abuse reporting/moderation.
- Use private storage buckets and signed URLs.
- Add server-side validation for group membership changes.
- Add message pagination and retention controls.
- Configure email/SMS provider and domain.
- Add privacy policy, terms, account deletion and backups.
- Have an experienced developer review RLS and storage policies before real users' private data is stored.
