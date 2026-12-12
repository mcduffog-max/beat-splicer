/* Where in-app bug reports (and, once the repository is private, app updates) go: the Beat Splicer relay, a small
   Cloudflare Worker that holds the GitHub token (see relay/README.md). Empty until it's deployed; reports then open a
   pre-filled GitHub issue in the browser instead. */
const RELAY={url:"", key:""};
/* Beat Splicer's own registration with Google (a Google Cloud project): the website's sign-in client. With it filled in,
   nobody pastes a client ID; the Android app is registered by its package name and signing key, so it needs nothing
   here. Empty until the app is registered; then a client ID typed in the app (YouTube or Drive setup) is the fallback. */
const GOOGLE={webClientId:"545369185801-dc9qetber8uq24usr3q11n629p2ji1vg.apps.googleusercontent.com"}; /* Google Cloud project "beat-splicer" (Paul's); the Android client there is com.mcduffog.beatsplicer.dev + the committed debug key */
