# Be You — a life management app

A single-page web app that turns **where you are now** and **where you want to be in five
years** into a daily plan you can actually follow — plus goals, food, exercise and money,
each with its own "what's wrong and how to fix it" panel.

No build step, no server, no dependencies. Open `index.html` and it runs.

---

## The live site

The app is deployed to GitHub Pages on every push to the default branch:

**https://rmworkwithkrishna-coder.github.io/be-you/**

`/standalone.html` on the same site is the whole app as one file.

Pages serves the `gh-pages` branch, which holds nothing but the built site.
The workflow in `.github/workflows/pages.yml` rebuilds it and force-pushes it on
every push to the default branch — never edit `gh-pages` by hand.

## Running it

```bash
# either just open the file
open index.html            # macOS   (xdg-open on Linux, double-click on Windows)

# or serve it, if you prefer a real URL
python3 -m http.server 8000
# → http://localhost:8000
```

Both work — the app is plain HTML, CSS and JavaScript.

### One file, if you want to move it around

```bash
node tools/build-single.js     # → dist/be-you.html
```

That inlines the stylesheet and every script into a single page. The only thing
it still fetches is the web font, which falls back to your system font if there is
no connection — so you can email it, drop it on any static host, or open it
straight off a USB stick. `dist/be-you.html` is committed, so you can also just
take that file as it is. Edit the sources under `assets/` and rebuild — never edit
the built file.

---

## What it does

### Sign up and the questions
Creating an account walks through seven steps: name, age and gender; what you do
(student / employed / freelancer / nothing); the hours that go with it (class times, job
times, or a freelancer's daily hours); what you do in your free time; what you do to be
happy; **where you see yourself in five years**; and finally height, weight, diet and
activity level so calories can be worked out for your body.

The five-year answer is the important one. It is scanned for eight tracks — fitness,
career, studies, business, money, creative work, peace of mind, skills — and the three
strongest ones become the backbone of your day. Say you want to be fit and a workout
appears in the planner; say you want to be debt free and expense logging does.

### Home
A minimal bar showing what percentage of today is done, a quote with a refresh button,
countdowns to your nearest goal deadlines, what you have eaten and burned today, and the
three most urgent pieces of advice pulled from every other tab.

### Planner
**Clear day** empties whichever day you are looking at. If any repeating tasks fall on
that day it asks what to do with them, and keeping them is the default — clearing a
cluttered day should not cost you your habits. Choose to clear them too and they are
only skipped for that one date, never deleted from their other days.

**Repeating tasks.** When adding a task, pick the weekdays it should come back on
(or use Every day / Weekdays). It is stored once, appears on every one of those days,
and each day's tick is remembered separately — so ticking Monday leaves Wednesday open.

A month calendar sits at the top. Each day shows a small ring — how much of that
day you finished — and an amber dot when a goal falls due. Tap any day to see it:
past days show what was actually planned and ticked, today is the working view,
and a future day builds its own plan the moment you open it. Days are kept for
120 days so the calendar has a real history behind it.

Today's plan, generated around your fixed hours — nothing is ever scheduled on top of
class or work, meals are anchored to real clock times, and everything else fills the gaps
in priority order. Every task can be edited, deleted or ticked off, and **New task** asks
for a priority (high / medium / low) and then a deadline. Tasks you add stay on the list
until you tick them, however many days that takes. **Rebuild day** regenerates the
automatic part and leaves your own tasks alone.

### Goals
Goals for the week, the month or the year, each with a live countdown that ticks down by
the second and a progress slider. They also appear on the home page.

### Food
Pick breakfast, lunch, dinner or snack and get suggestions filtered by your diet and your
body goal. They are built by combining a base, a side and a drink, so **Show me different
options** keeps producing new ones — the list does not run dry. Below that, type what you
actually ate the way you would say it out loud:

> `2 roti, a bowl of dal, 200g rice, 1 glass milk, 2 boiled eggs`

and it returns calories, protein, carbs and fat per item and as a total. It understands
counts, grams, millilitres, bowls, cups, plates, glasses, spoons, halves and fractions.

#### Scanning a pack

The Food tab also reads barcodes. Tap **Scan** to open the camera and point it at
the barcode, or type the digits underneath it. The product's name and its calories
and macros per 100 g come back from [Open Food Facts](https://world.openfoodfacts.org),
you say how many grams you ate, and it goes into the day's log.

Two things worth knowing. This is **the only part of the app that uses the network** —
everything else runs entirely offline. And every pack you look up is cached in the
browser, so scanning it again works with no connection at all. Barcode check digits
are verified before any request, so a mistyped number is caught locally.

Camera scanning uses the browser's built-in `BarcodeDetector`, which needs Chrome or
Edge on Android or desktop. Where it is missing — Firefox, and Safari on iPhone — the
Scan button is hidden and typing the number does the same job.

### Exercise
Morning workouts matched to how active you said you are, plus everyday things —
football, cricket, a walk after dinner, taking the stairs. Same free-text box:

> `ran 30 min, 30 pushups, football 1 hour, cycling 5 km`

gives calories burned, worked out from MET values scaled to your weight (rep-based moves
are counted per rep, and distances are converted using a rough pace).

### Finance
Enter your monthly income, choose a split — 50/30/20, 60/30/10, 70/20/10, 40/30/30,
80/10/10 or your own — and lock it. Locking freezes the income and the model so the split
stops being a suggestion. Log expenses into three colour-coded buckets (green needs,
amber wants, blue savings); a hand-drawn SVG chart shows every day of the month stacked by
bucket, and each bucket shows how much is left or how far over you are.

### Personal
Your profile and body numbers, your five-year answer (rewrite it and the plan rebuilds),
your free-time and happiness lists, a one-tap daily mood check-in with a two-week strip,
and account controls: change password, download all your data as JSON, delete the account.

### "What's wrong and how to fix it"
Every tab ends with this panel. It is a set of rules over your own data — overdue tasks,
a day that is only 20% done by mid-afternoon, protein below target, only two active days
this week, wants over budget, three low mood days out of the last five — and each one
names a specific fix rather than a generic tip.

---

## Layout

One design, three shapes:

| Width | Layout |
|---|---|
| under 900px | bottom tab bar, single column, dialogs slide up as sheets |
| 640–900px | two-column cards, bottom tab bar |
| 900px and up | left sidebar, up to three columns |

Light and dark themes follow the system setting and can be toggled; the choice is
remembered.

---

## Files

```
index.html                 markup for all three screens (auth, onboarding, app)
assets/css/styles.css      design tokens, components, the responsive rules
assets/js/data.js          quotes, food table, exercise METs, meal parts, plan templates
assets/js/store.js         accounts, password hashing, per-user persistence
assets/js/ui.js            DOM helpers, modal, toast, date and money formatting
assets/js/engine.js        plan generation, parsers, calorie targets, budget, advice rules
assets/js/barcode.js       barcode validation, product lookup, camera scanning
assets/js/vault.js         durable storage: localStorage mirrored into IndexedDB
assets/js/sync.js          cross-device sync over Supabase REST, with merge
assets/js/google-auth.js   Google Identity Services sign-in
assets/js/config.js        the one file you edit — your Google client ID
assets/js/auth.js          login, signup, the onboarding questionnaire
assets/js/view-*.js        one file per tab
assets/js/app.js           navigation and the once-a-day plan build
tools/build-single.js      inlines everything into dist/be-you.html
```

---

## Signing in

Two ways in, and both keep you signed in afterwards — you should never have to
make an account twice on the same browser.

**Username and password.** Passwords are hashed with PBKDF2-HMAC-SHA256 and a
random 16-byte salt — 150,000 iterations through the Web Crypto API, or 20,000
through a bundled pure-JS implementation if `crypto.subtle` is unavailable. The
plaintext password is never stored.

**Continue with Google.** Off until you add a client ID. Open
`assets/js/config.js`, follow the four steps in the comment, and paste the ID in.
The button then appears above the password form, and returning visitors are
recognised without a click. Signing in with Google replaces the password, not the
storage — the data still lives in this browser.

## Why your account used to disappear

The first version wrote to `localStorage` and ignored failures. In a private
window — or anywhere the browser blocks site data — the write silently failed and
the app carried on as though the account existed, so the next visit started from
nothing. Safari also clears `localStorage` after about a week of not visiting.

Three things now prevent that:

- **Everything is mirrored into IndexedDB.** Either store can rebuild the other,
  so clearing one does not lose the account.
- **The browser is asked to keep the data** via `navigator.storage.persist()`,
  which exempts it from routine eviction where the browser supports it.
- **A save that genuinely fails is reported.** Sign-up refuses rather than
  pretending, and a red banner explains what to change.

## The same account on your phone and your computer

Storage lives in one browser, so on its own the app cannot show your phone and your
computer the same data — there is nothing in between them. **SYNC-SETUP.md** sets that
up with a free Supabase project: one table, one SQL snippet, two values pasted into
`config.js`. About five minutes, done once.

With it configured, **Personal → Same account on your phone and computer** takes an
email and a sync password. Do that on both devices and they share one account. Syncing
happens when the app opens, when you return to the tab, and a few seconds after any
change.

Both sides are kept when two devices have diverged: entries are unioned by id, so
anything added anywhere survives, deletions are recorded as tombstones so they stay
deleted, and when the same entry was edited in both places the more recent save wins.

The `anon` key is safe to publish — the row-level security policies in the setup mean
an anonymous caller can read nothing. Never publish the `service_role` key.

Without the setup, **Download my data** in Personal moves an account across by hand.

## About the login

Passwords are hashed with PBKDF2-HMAC-SHA256 and a random 16-byte salt — 150,000
iterations through the Web Crypto API, or 20,000 through a bundled pure-JS implementation
if `crypto.subtle` is unavailable. The plaintext password is never stored.

That said, be clear about what this is: **everything lives in this browser's
localStorage**. The lock keeps another person using the same device out of your data. It
is not server-side security, there is no account recovery, and clearing site data erases
everything — so use **Download my data** in Personal if it matters to you. Turning this
into a real multi-device product means putting a backend behind the same `Store` API.

## Accuracy

Calorie figures are reference values, and the parsers estimate portion sizes when you do
not give one. Treat the numbers as a consistent way to compare your days, not as
measurements. Nothing here is medical or financial advice.
