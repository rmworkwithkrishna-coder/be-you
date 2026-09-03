# Using the same account on your phone and your computer

Right now every browser keeps its own copy of your data. That is why signing up on
your phone does not show your computer's tasks — there is no server in between.

This sets one up. It is free, and takes about five minutes. You do it once.

---

## 1. Make a Supabase project

Go to **https://supabase.com**, sign up, and create a new project. Any name and
region will do. Wait for it to finish setting up (a minute or two).

## 2. Create the table

In the project, open **SQL Editor → New query**, paste all of this, and press Run:

```sql
-- one row per person: their whole Be You document
create table if not exists public.be_you_docs (
  id          uuid primary key references auth.users on delete cascade,
  doc         jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.be_you_docs enable row level security;

-- each person can only ever touch their own row
create policy "read own"   on public.be_you_docs for select using  (auth.uid() = id);
create policy "insert own" on public.be_you_docs for insert with check (auth.uid() = id);
create policy "update own" on public.be_you_docs for update using  (auth.uid() = id)
                                                       with check (auth.uid() = id);
```

That last part is what makes the key in step 4 safe to publish: every row is locked
to the account that owns it.

## 3. Turn off email confirmation

**Authentication → Sign In / Providers → Email**, and switch **Confirm email** off.

Without this, a new sync account cannot be used until you click a link in an email,
which makes setting up a second device fiddly. You can turn it back on later.

## 4. Paste two values into the app

**Project Settings → API** has what you need:

| Supabase calls it | Paste it into `assets/js/config.js` as |
|---|---|
| Project URL | `supabaseUrl` |
| `anon` `public` key | `supabaseAnonKey` |

```js
const CONFIG = {
  googleClientId: "",
  supabaseUrl:     "https://xxxxxxxxxxxx.supabase.co",
  supabaseAnonKey: "eyJhbGciOi..."
};
```

Commit and push. The site rebuilds itself.

---

## 5. Link your devices

On your **computer**: open the app → **Personal** → *Same account on your phone and
computer* → enter an email and a sync password → **Create sync account**.

On your **phone**: same tab, same email and sync password → **I already have one**.

That is it. Both devices now share one account. Changes sync when you open the app,
when you come back to the tab, and a few seconds after you change anything.

---

## What happens when both devices change things

Nothing is thrown away. Tasks, goals, food, exercise and expenses are merged by
entry: anything added on either device survives, and anything you deleted stays
deleted. When the same entry was edited in both places, the device that saved most
recently wins.

## Is the key really safe in a public repo?

Yes — the `anon` key only lets someone reach the API as an anonymous visitor, and
the policies in step 2 mean an anonymous visitor can read nothing. Your data is
reachable only after signing in with your sync password.

Never paste the **`service_role`** key anywhere. That one bypasses the policies.
