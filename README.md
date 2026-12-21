# Super Rad Farm

An ordering app for one small farm: customers browse this week's harvest and order for market pickup or delivery, in English or Chinese. The farmer confirms, shorts or declines orders, answers delivery requests, and posts harvest.

The same code runs in two ways:

| | **Demo** | **Cloud (AWS)** |
|---|---|---|
| Where data lives | In each visitor's own browser | In AWS, shared by everyone |
| Farmer sign-in | None (one button) | Real login (Amazon Cognito) |
| Photos | Inside the browser | Amazon S3 |
| How it starts | `npm start` with no backend | When `public/amplify_outputs.json` exists |
| Good for | Trying it out, design changes | The real farm |

---

## 1. Try it on your computer (demo mode)

```
npm install
npm start          # http://localhost:3000
```

## 2. Put it on AWS

### What you need
- An AWS account.
- The project in a Git repository (GitHub, GitLab, Bitbucket or CodeCommit). Amplify builds from the repo.
- Node.js 20 or newer if you want to test from your own computer.

### Deploy (about 20 minutes)
1. Push this project to your Git repository. (`amplify_outputs.json` is ignored on purpose; Amplify creates it.)
2. In the AWS Console open **AWS Amplify** → **Create new app** → pick your Git provider → choose the repository and branch (for example `main`).
3. Accept the build settings. Amplify reads `amplify.yml` in this project, which (a) creates the database, API, login and photo storage for that branch, then (b) builds the website.
4. Click **Save and deploy**. The first deploy takes several minutes. When it finishes you get a web address like `https://main.xxxx.amplifyapp.com`.

### If the build fails
- **`npm ci` fails and prints a long help page.** The real error is at the *top* of that output. The usual cause is an npm version that does not match the lockfile. `amplify.yml` already asks the build for Node 22 and npm 11 to avoid this. If you change dependencies, regenerate the lockfile with the same npm: `npx npm@11 install --package-lock-only`, commit `package-lock.json`, and push.
- **Anything else:** open the build in the Amplify console, expand the failing step, and copy the first red error line (not the last).

### Create the farmer login (once)
Nobody can sign themselves up. You create the account:
1. AWS Console → **Amazon Cognito** → **User pools** → open the pool for this app (its name starts with `amplify-`).
2. **Users** → **Create user** → enter the farmer's email. Choose "Send an email invitation" (or set a temporary password).
3. Open the user → **Group memberships** → **Add user to group** → **farmer**.
4. On the website tap **Farmer**, sign in, and set the new password.

### First look
- Tap **Farmer → My harvest → Load sample products** to fill the shelves, or **Post harvest** to add your own.
- Tap **Customer** to see what shoppers see. Place a test order, then switch to **Farmer** to confirm it.

### Working on it from your computer against AWS (optional)
This makes a private test copy of the backend ("sandbox") that you can change quickly.
```
aws configure sso            # or any way of giving your computer AWS credentials
npx ampx sandbox --outputs-out-dir public     # also: npm run sandbox
npm start                    # in a second terminal
```
Stop the sandbox with Ctrl+C. `npx ampx sandbox delete` removes it. A sandbox deletes its database with it; a real branch deploy keeps the data even if the stack is removed.

---

## 3. How it fits together

```
 Browser (React)                         AWS
 ───────────────        ┌─────────────────────────────────────────────┐
 customers  ──guest──▶  │ AppSync API: two operations, sync and act   │
 farmer ──Cognito login─▶  │        │                                 │
                        │        ▼                                    │
                        │  Lambda "farm-api"  ──▶  DynamoDB table     │
                        │  (src/shared rules)      products, orders,  │
 photos ◀────────────── │                          messages, mailing  │
                        │  S3 bucket: product-photos/*                │
                        └─────────────────────────────────────────────┘
```

- **`sync`** returns what the screens show. The farmer gets everything. A customer gets all products plus only their own orders and messages.
- **`act`** does one thing (place an order, confirm it, change stock, ...). The server checks the rules, so a modified browser cannot cheat.
- **One set of rules.** `src/shared/` is used by both the browser demo and the Lambda, so the two cannot disagree. `core.js` holds every action, `rules.js` the pricing, stock and status rules.
- **Stock is safe.** Each product and order record has a version number. If two people change the same record at once, the second write is rejected and redone against the fresh data, so the last jar can never be sold twice.
- **Customers have no account.** Each browser makes a private random code. The server stores only a hash of it and shows a customer the orders made with that code. Clearing browser data loses the list of past orders (the farm still has them).
- **Farmer actions** need the `farmer` group; the server refuses them from anyone else.
- **Time zone.** "Today", "this Saturday" and "available until" use `FARM_TZ` in `src/shared/config.js` (currently `America/Chicago`). Change it if the farm is elsewhere.

### Where things are

```
amplify/backend.ts                 builds everything below
amplify/auth/resource.ts           Cognito login, "farmer" group, no self sign-up
amplify/data/resource.ts           the API (sync + act)
amplify/storage/resource.ts        photo bucket: anyone reads, only the farmer writes
amplify/functions/api/handler.ts   the Lambda
amplify/functions/api/dynamo.ts    DynamoDB reads and writes
amplify.yml                        build recipe for Amplify Hosting
src/shared/                        rules used by browser and server
src/api/cloudBackend.js            browser to AWS connection (loaded only in cloud mode)
src/components/FarmerGate.js       the farmer sign-in screen
src/context/AppContext.js          app state and actions
src/views/                         one file per screen
scripts/check-dynamo-layer.ts      test of the database layer
```

---

## 4. Checking your changes

```
npm run verify
```
runs: type-check of the AWS code, a test of the DynamoDB layer, all 50 tests, and a production build. Individual pieces: `npm test`, `npm run typecheck:backend`, `npm run check:backend`, `npm run build`.

**What these checks cover, and what they do not.** They exercise every screen in both modes, the server rules (including two shoppers racing for the last item), and the DynamoDB layer against a stand-in for DynamoDB. They also confirm the AWS stacks generate valid CloudFormation with the intended permissions. They cannot tell you that a real AWS account accepts everything, that the Cognito sign-in screen looks right, or that an S3 upload works from a phone. Check those on your first deploy.

---

## 5. Things to know

**Security**
- The API is open to anyone who can load the website (that is how customers order without an account). The server validates every input and caps order sizes, but it has no bot protection. If you get junk orders, add an AWS WAF rate limit to the API and/or a reserved concurrency limit on the Lambda.
- Product photos in S3 can be read by any visitor of the site (they are the public catalog). Only the farmer can add or delete them.
- Customer names and phone numbers are stored in DynamoDB. Point-in-time recovery is on, so the table can be restored to any moment in the last 35 days.

**Not built yet**
- **Real text messages.** The "Pickup" tab shows what the text would say, but nothing is sent. Next step: AWS End User Messaging SMS (Amazon Pinpoint was retired on Oct 30, 2026). In the US you must register a number (toll-free or 10DLC) before sending, which can take weeks, so start early. Handle STOP replies.
- **Weekly email to the mailing list.** The list is stored; sending needs Amazon SES.
- **Card payments.** "Card" is only a label. Use Stripe or Square.
- **Customer sign-in by phone code.** Would let customers see their orders from any device.
- **Photo cleanup.** Replaced photos stay in S3. Add a lifecycle rule if that matters.
- **Chinese text** is a machine draft and needs a native speaker's review. Farmer screens are English only.

**Cost.** At one farm's volume the AWS charges should be small. DynamoDB is pay-per-request, and the screens check for updates every 30 seconds. Check the AWS pricing pages for current numbers, and set an AWS Budget alert so you are told if anything surprises you.

**Going back to the demo.** Delete `public/amplify_outputs.json` (or just run `npm start` without a sandbox) and the app runs as the browser-only demo again.
