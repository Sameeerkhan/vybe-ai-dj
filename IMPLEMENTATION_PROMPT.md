# VYBE — Implementation-Ready Product & Engineering Prompt

Build VYBE, a public, responsive AI-assisted Virtual DJ web application. It must be a working product, not a static mockup. Users select an original DJ persona, genres, languages, mood, duration and mixing mode, then generate and play a sequenced DJ set.

## Product principles
- Create original DJ personas based on broad musical characteristics. Do not clone, impersonate, use the voice of, or imply endorsement by real DJs.
- Prioritise legal playback. Never scrape, rip, download or bypass restrictions on SoundCloud or other platforms.
- Guest mode must work without Gmail. Google OAuth is optional for saving preferences and sessions. Do not request Gmail mailbox permissions.
- Clearly label features as prototype, beta or production-ready according to actual testing.

## MVP scope — build these first
1. Responsive dark DJ-studio interface for desktop and mobile.
2. Original DJ profiles with distinct musical descriptions.
3. Multi-select genre and language preferences, mood, duration and Chill/Party/Festival modes.
4. User-owned local audio upload, browser playback, track library, queue and track tagging.
5. Track metadata display and a clearly labelled approximate BPM estimate. Do not claim exact BPM/key analysis if not validated.
6. Two-deck playback architecture using Web Audio API and gain nodes.
7. Configurable automatic crossfade between queued local tracks.
8. Transport controls, master volume, auto-mix toggle, queue management and set generation.
9. Browser-only guest mode. Do not require an account to test the MVP.

## DJ personas
Use original profiles such as:
- Desi Mainstage: Bollywood hooks, desi percussion, EDM drops.
- Mashup Architect: commercial mashup energy and quick blends.
- Punjab Club: Punjabi, dhol, hip-hop and bass-forward transitions.
- Afterglow: progressive house and long melodic blends.
- Peak Hour: festival EDM build-ups and drops.
- Night Signal: melodic electronic and atmospheric transitions.

Profiles must be original names, copy and creative direction, not direct replicas of named artists.

## Music sources and legal integration
Create a provider-adapter interface so providers can be added independently.
- Local uploads: user selects files from their device; process in-browser and do not upload them by default.
- SoundCloud: use only official, currently permitted API/player capabilities. The current MVP may embed a user-pasted public track/playlist with the official widget. For catalog search/custom streaming, verify developer terms, app registration, OAuth 2.1 / PKCE, attribution, track-level playback eligibility and whether audio processing or mixing is allowed for each use case. If the platform only permits embedded playback, keep it in its compliant player and do not route it through a custom mixing engine.
- Alternative catalogs: integrate only sources whose licenses explicitly permit the intended playback and mixing. Preserve attribution and license metadata.
- Never represent a track as “free” merely because it is searchable or playable in an embedded player.

## Mixing engine — phased implementation
Phase A: reliable dual-deck playback, gain-based crossfade, volume normalisation where permitted, queue and manual controls.
Phase B: analyse user-provided audio in-browser for approximate BPM, beat/onset grid and musical key; expose confidence scores and allow manual correction.
Phase C: beat-grid alignment, tempo adjustment/time-stretching with pitch preservation, phrase-aware transition points and harmonic-mixing suggestions.
Phase D: vocal overlap detection, EQ/bass swaps, loops, filters, echo/reverb and energy-aware transition planning.
Phase E: evaluation against a curated, licensed test set with objective transition checks and human listening review.

Do not claim “perfect beatmatching” or “professional DJ quality” until a repeatable evaluation demonstrates it. If tracks have uncertain BPM/key, fall back to a conservative crossfade rather than forcing a beatmatch.

## AI set builder
Interpret natural-language requests into a structured set plan:
- duration, genres, languages, mood, energy curve, BPM range, clean/explicit preference, DJ persona and transition character.
- Rank only tracks available from permitted sources.
- Sequence tracks using BPM/key compatibility, phrase structure, energy, genre/language constraints and repetition avoidance.
- Explain why a track is next and show the user the planned queue.
- Never invent catalog availability or claim a track is licensed without metadata.

## User experience
- Make it possible to start in guest mode within one minute.
- Clearly distinguish “generate a set” from “play a set”.
- Show the active deck, next track, queue, playback progress and audio state.
- Use accessible controls, keyboard focus, readable contrast and mobile-friendly touch targets.
- Handle browser autoplay restrictions with a clear user-initiated Play action.
- Provide helpful empty, loading, unsupported-format and playback-error states.

## Suggested architecture
Frontend: React + TypeScript + Vite or Next.js; Tailwind or CSS modules.
Audio: Web Audio API, AudioWorklet for custom DSP, HTMLMediaElement for permitted sources, a vetted pitch-preserving time-stretch library.
Backend: Node.js API only where needed for auth, catalog metadata, session sync and provider credentials.
Database: Postgres for accounts, preferences, playlists and session metadata.
Auth: Google OAuth / OIDC for sign-in only.
Hosting: static frontend hosting plus secure backend deployment.
Security: secrets only on server; validate uploads and metadata; rate-limit APIs; no arbitrary remote audio URLs.

## Acceptance criteria
- A guest can open the public URL on desktop and mobile.
- A guest can upload at least two supported audio files, play/pause, adjust volume, queue tracks and hear a configurable crossfade.
- Genre/language/mood/mode selections affect set sequencing when track metadata exists.
- User can edit track tags and see approximate BPM with an uncertainty disclaimer.
- No SoundCloud track is processed outside the rights and technical permissions of the provider.
- No Gmail mailbox permission is requested.
- All controls work and errors are visible.
- Automated tests cover queue order, state transitions, audio node setup and crossfade scheduling.
- Real devices/browsers are tested before any claim of production readiness.

## Required delivery
1. Working source code and reproducible setup instructions.
2. Environment variable example with no real secrets.
3. Architecture diagram and provider integration notes.
4. Test plan and known limitations.
5. Deployment instructions and a public URL only after an actual deployment.
6. A prioritized backlog separating shipped MVP features from planned advanced DJ features.
