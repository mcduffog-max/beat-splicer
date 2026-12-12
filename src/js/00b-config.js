/* Where in-app bug reports (and, once the repository is private, app updates) go: the Beat Splicer relay, a small
   Cloudflare Worker that holds the GitHub token (see relay/README.md). Empty until it's deployed; reports then open a
   pre-filled GitHub issue in the browser instead. */
const RELAY={url:"", key:""};
/* Beat Splicer's own registration with Google (a Google Cloud project): the website's sign-in client. With it filled in,
   nobody pastes a client ID; the Android app is registered by its package name and signing key, so it needs nothing
   here. Empty until the app is registered; then a client ID typed in the app (YouTube or Drive setup) is the fallback. */
const GOOGLE={webClientId:""};
