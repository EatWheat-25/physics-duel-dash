/** Company verification (registration documents, "Verification pending"
 *  notices and badges) is switched off for now. Set to true to bring it
 *  back; the database and the admin panel still support it. */
export const SHOW_VERIFICATION = false;

/** "Continue with Facebook" on the sign-in page. Until Meta approves the
 *  business verification and the Facebook app is published (Live), only
 *  the app's owner and testers can use it; others get "App not active". */
export const SHOW_FACEBOOK_SIGN_IN = true;

/** The only account that can open the admin panel, and only after the code
 *  from the authenticator app. The database enforces the same rule
 *  (supabase/migrations/0022_admin_email.sql); change both together. */
export const ADMIN_EMAIL = "noffal@tradene.pk";
