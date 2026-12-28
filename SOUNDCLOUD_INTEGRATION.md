# SoundCloud integration status and next steps

## Implemented in this MVP

The Library panel includes a compliant SoundCloud embed field. A user can paste a full public `soundcloud.com/...` track or playlist URL and load the official SoundCloud embedded player. The widget remains separate from VYBE's local two-deck audio graph: the MVP does not capture, download, crossfade, analyse or beatmatch the SoundCloud widget's audio.

## Why the widget is separate

SoundCloud documents both embedded-widget playback and custom streaming URLs. Custom streaming requires correct attribution to the uploader and SoundCloud, a link to the original work, and availability of a stream URL. Some tracks are restricted, geo-blocked, paywalled or only available as previews; blocked tracks do not have a usable stream URL. See:

- https://developers.soundcloud.com/docs/api/guide
- https://developers.soundcloud.com/docs/api/html5-widget/

The official widget is the safest first integration for tracks where SoundCloud permits embedding. Do not treat every searchable track as downloadable or mixable.

## To enable catalog search / custom stream support

1. Register an application with SoundCloud and obtain the approved client credentials.
2. Implement the current OAuth 2.1 flow. Use Authorization Code + PKCE for user-authorized features; use a server-side Client Credentials flow only for public-resource access where permitted.
3. Keep the client secret and tokens on the server. Never expose a client secret in frontend code or `VITE_` variables.
4. Search/fetch metadata and check each track's access state. Only consider tracks marked playable for the applicable playback method; preview and blocked states must be handled distinctly.
5. Confirm current API terms and developer approval cover the exact intended product behaviour before routing stream URLs into custom Web Audio mixing.
6. Preserve uploader attribution, SoundCloud branding and a link to the original track wherever required.
7. Do not process widget playback as if it were a raw audio source. If only the official widget is allowed, it stays outside the custom mixer.

## Credentials

See `.env.example` for placeholders. No real credentials are included. Gmail is not needed for SoundCloud playback, DJ mixing or guest access.
