// What is missing from a new account, in words the student can act on, or null.
// Blank fields must never reach Supabase: it reads them as "make a guest account".
export function signUpProblem(email, password) {
  if (!/^\S+@\S+\.\S+$/.test((email || '').trim()))
    return 'Enter your email address, so you can log back in.';
  if ((password || '').length < 8) return 'Choose a password with at least 8 characters.';
  return null;
}

// Whether the first-time setup is done. A failed check (no internet) says nothing about the
// student, so it keeps what was known and otherwise lets them in instead of repeating the setup.
export function setupDone({ data, error }, known) {
  if (error) return known ?? true;
  return !!data?.onboarding_completed;
}
