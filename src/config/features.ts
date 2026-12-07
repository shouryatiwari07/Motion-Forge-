// Feature switches for the public build.
// These are plain `false` literals on purpose: Vite/Rollup drop every branch
// guarded by them, so the disabled code never ships in the deployed bundle.
// The source stays in the repo so a feature can be switched back on later.

/** Log in, sign up, account settings, sessions. */
export const ACCOUNTS_ENABLED = false;
/** MotionForge AI prompt studio, prompt tips and AI renders. */
export const AI_ENABLED = false;
/** Support tickets (needs accounts and a server). */
export const SUPPORT_ENABLED = false;
/** Admin console and staff tools. */
export const ADMIN_ENABLED = false;
/** Pricing and payment pages. */
export const PAYMENTS_ENABLED = false;
