# VYBE — Virtual DJ MVP

A browser-based prototype for building and playing a personal DJ set.

## Run locally
1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## MVP features
- Original virtual DJ profiles
- Genre, language, mood, duration and mixing-mode selection
- Natural-language set brief
- Local audio-file library (files remain in the browser session)
- Approximate BPM and rough musical-key estimates with confidence metadata when browser decoding succeeds
- Queue and track tagging
- Two HTML audio decks routed through Web Audio API
- Configurable gain-based auto-crossfade
- Optional conservative playback-rate matching (limited to ±6%, only when BPM confidence is sufficient)
- Bass, treble, low-pass filter and echo controls
- Official SoundCloud embedded player for a pasted public track/playlist URL
- Master volume and transport controls

## Important limitations
- This is a functional front-end MVP, not a production AI DJ.
- The set builder sequences files in the local library; it does not call a generative AI model.
- BPM and key detection are rough client-side estimates. They are not validated beat-grid/key detection and may be wrong.
- Playback-rate matching changes pitch and is not pitch-preserving time-stretching. It is only applied when both BPM confidence estimates pass a conservative threshold.
- Crossfade is a volume blend, not phrase-aware beatmatching, time-stretching, harmonic mixing or vocal-aware mashup.
- The visual waveform is illustrative, not a decoded waveform.
- SoundCloud integration is limited to its official embedded player for a pasted public track/playlist URL. It is not routed into the VYBE two-deck mixer. Search/catalog API access and custom streaming require SoundCloud app credentials, current permissions, attribution and track-level access checks.
- Local audio is not uploaded by default and may be lost when the page is refreshed.
- Browser autoplay policies require a user gesture.

## Deployment
Build with `npm run build`. Deploy the generated `dist/` directory to a static host such as Vercel, Netlify or Cloudflare Pages. This creates a public web URL once deployed through an account you control. No deployment credentials are included here.

## Next engineering milestones
1. Add automated tests and fix edge cases in deck switching/crossfade.
2. Add a robust BPM/beat-grid/key analysis pipeline with confidence scores and manual correction.
3. Add pitch-preserving time-stretching and phrase-aware transitions.
4. Add licensed catalog adapters, only where the license permits the intended use.
5. Add optional Google sign-in and cloud-saved preferences.

See `SOUNDCLOUD_INTEGRATION.md` for the provider boundary and `DEPLOYMENT.md` for publishing steps.
