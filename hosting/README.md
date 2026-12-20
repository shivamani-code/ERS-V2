# Hosted ERS pilot

Use Node 24. Vercel builds the static admin and browser driver at /drive/ using vercel.json. The API function needs ERS_RENDER_ORIGIN set to the Render service HTTPS origin without a trailing slash. The desktop and Android builds remain unchanged.

On Render build both Node projects with npm ci --omit=dev in EmergencyBackend and EmergencyLogMonitor_Web. Start node hosting/render.cjs. Use /healthz for process readiness. The configured flag checks dispatch setup only. Require one instance and set ERS_DATA_DIR to an existing absolute directory. With Firebase configured, pairings, hashed device tokens and trip state persist in the server-only ers_dispatch/fleet document. Use one instance and monitor Firestore usage and document size. The free service can sleep and miss calls.

Generate a random 32-byte hex administrator key and keep it private. ERS_ADMIN_SHA256 stores only the SHA-256 digest of the lowercase hex text. Use the key in the admin login form, never in a URL. Replacing the digest revokes the previous key.

Set ERS_FIREBASE_B64 in the Render environment to the base64 representation of the dedicated service account JSON. Treat it as a private key. Never put it in a repository, logs, Vercel or the Android apps. Confirm Firestore connectivity and storage using the authenticated status endpoint before setting ERS_LIVE_CALLS=true. Run a single listener. Restarting the listener does not replay older calls. This free deployment is for supervised testing only.

Run node hosting/build.cjs and node --test hosting/check.test.cjs from the repository root after installing both backend dependency sets.
