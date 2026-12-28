# VYBE — browser deployment guide

This project is a Vite + React web app. It is prepared for deployment to Vercel, but has not been published yet.

## 1. Push the project to GitHub

1. Create a new **private** GitHub repository named `vybe-ai-dj` (you can make it public later if you prefer).
2. Extract this ZIP on your computer.
3. Open a terminal in the extracted project folder and run:

```bash
npm install
npm test
npm run build
```

4. If all commands pass, push the folder to your GitHub repository using GitHub Desktop or the Git command line.

## 2. Deploy with Vercel

1. Sign in to Vercel using your GitHub account.
2. Choose **Add New → Project** and import `vybe-ai-dj`.
3. Select the Vite framework preset (Vercel usually detects it automatically).
4. Confirm these settings:
   - Install command: `npm install`
   - Build command: `npm run build`
   - Output directory: `dist`
5. Select **Deploy**. Vercel will provide a public `*.vercel.app` URL.

## 3. Verify the live site

Open the Vercel URL on desktop and mobile. Test file upload, browser audio permissions, both decks, queue controls, crossfade, and supported audio formats. Keep the Vercel deployment private/unshared until these checks pass.

## Current limitations

- A production build has not been verified in this workspace because npm registry access was unavailable. Run the commands above on a machine with internet access before deploying.
- This release is an MVP, not yet the complete autonomous AI DJ. BPM/key analysis is approximate and tempo matching is experimental.
- SoundCloud currently uses its official embedded player for user-provided public URLs; it is not full in-app catalogue search or a custom streaming mixer.
- No Vercel account, GitHub account, credentials, domain, or deployment token is included. Do not paste passwords or API secrets into chat.
