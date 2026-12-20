# Hosted ERS pilot

Use Node 24. Vercel builds the static admin and browser driver at /drive/ using vercel.json. The API function needs ERS_RENDER_ORIGIN set to the Render service HTTPS origin without a trailing slash. The desktop and Android builds remain unchanged.

On Render build both Node projects with npm ci --omit=dev in EmergencyBackend and EmergencyLogMonitor_Web. Start node hosting/render.cjs. Use /healthz for process readiness. The configured flag checks dispatch setup only. Require one instance and set ERS_DATA_DIR to an existing absolute directory. Temporary storage loses dispatch and pairing state on restart. Use only fictional data on the free service.

Generate a random 32-byte hex administrator key and keep it private. ERS_ADMIN_SHA256 stores only the SHA-256 digest of the lowercase hex text. Use the key in the admin login form, never in a URL. Replacing the digest revokes the previous key.

Firebase and the emergency listener are disabled on the initial deployment. Live operation requires persistent storage, always-on compute, an authorized dedicated Firebase server identity mounted as a protected file at GOOGLE_APPLICATION_CREDENTIALS, and explicit activation of ERS_LIVE_CALLS. Confirm no duplicate listener is running before enabling it. This pilot is unsuitable for emergency use.

Run node hosting/build.cjs and node --test hosting/check.test.cjs from the repository root after installing both backend dependency sets.
