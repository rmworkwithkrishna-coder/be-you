/* ============================================================
   CONFIG — the one file you edit by hand.

   To switch on "Continue with Google":
     1. Go to https://console.cloud.google.com/apis/credentials
     2. Create Credentials -> OAuth client ID -> Web application
     3. Under "Authorised JavaScript origins" add exactly:
          https://rmworkwithkrishna-coder.github.io
        (and http://localhost:8000 if you test locally)
     4. Copy the Client ID it gives you and paste it below.

   Leave it empty and the Google button simply does not appear —
   username and password keep working either way.
   ============================================================ */
/* ------------------------------------------------------------
   To use the SAME ACCOUNT on your phone and your computer, this
   app needs somewhere to keep the data that both devices can
   reach. Supabase gives you that free:

     1. Sign up at https://supabase.com and create a project
     2. Open the SQL editor and run the snippet in SYNC-SETUP.md
     3. Authentication -> Providers -> Email: turn OFF
        "Confirm email" so a new sync account works straight away
     4. Project Settings -> API: copy the "Project URL" and the
        "anon public" key into the two lines below

   The anon key is safe to publish: the SQL in step 2 locks every
   row to its owner, so nobody can read your data without your
   sync password. Leave these empty and sync stays switched off.
   ------------------------------------------------------------ */
const CONFIG = {
  googleClientId: "",
  supabaseUrl: "",
  supabaseAnonKey: ""
};
