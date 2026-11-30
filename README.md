# FestMaxx: growing a college fest from 2,050 to 3,150 attendees

**RISA Labs Growth APM assignment, Challenge A (attendee growth).**
**Shagun Chaudhary, IIT Kanpur.**

| Deliverable | Where it is |
|---|---|
| Working product | [festmaxxing.vercel.app](https://festmaxxing.vercel.app) |
| Code | This repository |
| Three-slide plan | `Shagun_Chaudhary_RISA_Growth_Plan.pdf`, submitted with this README |

This README explains how I got to my numbers and how to check them. It covers my research, my assumptions, the detailed calculations, the data sources, the prioritisation framework, the setup instructions, the tools I used and the known limitations. Wherever a figure is my assumption and not a fact from the data, I say so.

---

## 1. The plan in one minute

In 2025 the fest brought 2,050 unique verified attendees on a spend of Rs 2.74 lakh. I am aiming for **3,150 attendees on Rs 3.0 lakh** as the base case, which is 54% more people on almost the same money, and **4,300 attendees on Rs 3.75 lakh** as the stretch case if the venue can hold them.

My reading of the 2025 data is that the fest did not have a reach problem. Ads and creators took 56% of the spend and produced 27% of the campaign attendees, and only 77% of confirmed students actually came. The problem is who we reach and who turns up. So the plan does not buy more reach. It turns last year's crowd into this year's invitations, through friend groups and fest committees, and it protects the show rate in the final weeks.

I chose **Mumbai** as the city, for the reasons in section 2.

---

## 2. Research

### 2.1 Why Mumbai

The dataset has no city or college fields, so the city is my choice. I compared Mumbai with Bengaluru, the other obvious Tier 1 candidate, on the things that decide whether a student physically arrives.

| Factor | Mumbai | Bengaluru | Edge |
|---|---|---|---|
| Getting there | The suburban railway carries about 1 crore trips a day. | It is the second most congested city in the world, at 36 minutes 9 seconds per 10 km (TomTom Traffic Index 2025). Mumbai ranks 18th. | Mumbai |
| Fest culture | Mood Indigo draws more than 1.5 lakh people, and Mithibai Kshitij about 25,000 on day one. | The biggest fests draw roughly 10,000 to 15,000. | Mumbai |
| Colleges | 850 colleges are affiliated to the University of Mumbai, which had 2,52,923 undergraduate applicants for 2025-26. | Bengaluru Urban has 1,106 colleges (AISHE 2021-22). | Even |
| Sponsors | About $2.1 billion of startup funding in 2025. | More than $4.6 billion, which matters more for Challenge B. | Bengaluru |

Attendance is decided by the trip and by groups, and Mumbai wins on both. A student in Andheri can reach a fest by local train with friends in under an hour, and the city already has a habit of travelling to other colleges' fests. In December 2025 Mood Indigo stopped outside entry because of crowding, which tells me demand in the city exceeds the supply of large open fests.

### 2.2 Who I am targeting

The persona on my first slide is illustrative: Riya, 19, B.Com, Andheri. She takes the local train, decides with her friend group, and only goes if they go. I ordered the segments by what a seat costs and how reliably each one shows up, using 2025 results.

| Priority | Segment | Size | Cost per seat in 2025 | Why this order |
|---|---|---|---|---|
| 1 | Last year's attendees | 2,050 | Rs 69 (referrals) | They already came once, and referred students showed up at 86%. |
| 2 | Fest committees in about 50 colleges | about 2,000 (my assumption) | Rs 81 (college partnerships) | One yes brings a group, and partner colleges had a 92% show rate. |
| 3 | Students within one hour by train | 4.5 to 5 lakh (my estimate) | Rs 108 (ambassadors) | It is a big pool, reached through ambassadors and walk-ins. |
| Last | Ad-only audience | not sized | Rs 274 or more | Paid Social had a 59% show rate and most of the opt-outs. |

Even the stretch target of 4,300 is under 1% of the students I estimate live within an hour of the venue.

### 2.3 Evidence behind each bet

I used published studies to choose the direction of each bet, not to size the effect. The effect sizes in my plan come from the 2025 data.

| Bet | Evidence |
|---|---|
| Squad Pass (group invitations) | Duflo and Saez (2003), *Quarterly Journal of Economics*: people whose peers were paid to attend an event attended at roughly double the rate themselves. |
| Fest-committee partners | Our own data: college partnerships had the highest show rate of any channel in 2025, at 92% of confirmed registrations. |
| Show-up nudges | Hallsworth et al. (2015), *PLOS ONE*: stating the cost of a missed appointment in the reminder cut no-shows by about 24%. |
| Ambassadors paid per check-in | Banerjee, Chandrasekhar, Duflo and Jackson (2019), *Review of Economic Studies*: spreaders nominated by their peers beat randomly chosen ones by about 22%. |
| Ads and creators as a small test | Blake, Nosko and Tadelis (2015), *Econometrica*: the true return on paid ads was a fraction of the reported return once measured with a control. |

---

## 3. Assumptions

These are the things I had to assume because the data cannot tell me. Each one is labelled as an assumption in the deck and in the product.

1. **The four funnel rates hold at their 2025 values.** Reach to interested is 0.52%, interested to registered is 80%, registered to confirmed is 89%, and confirmed to attended is 77%. The plan improves the mix of people entering the funnel, and I did not bank an improvement in the rates.
2. **125 walk-ins come again.** That is the 2025 number of verified attendees who had no registration.
3. **One in five of last year's attendees returns through the Squad Pass in the base case** (410 people), and 30% in the stretch case. This is my guess and it is the weakest number in the plan. Without it the base case is about 2,750. The 300-person pilot in the first week of bet 1 exists to test it.
4. **The venue holds about 3,000 people a day.** Capacity is not in the data. In 2025, 70% of attendees came on day one, so 4,300 attendees implies about 3,010 at once. That is why group passes default to day two in the stretch case.
5. **The budget is Rs 3.0 lakh in the base case**, equal to the revised 2025 budget, and Rs 3.75 lakh in the stretch case.
6. **Segment sizes marked as assumptions in section 2.2** are my estimates from public figures: about 2,000 committee members across 50 colleges, and 4.5 to 5 lakh students within one hour by train.
7. **Inside the product**, a projection made before the event assumes that the trailing 14-day registration pace continues, that the current confirmed share holds, that the show rate is 75% and that there are no walk-ins. The budget planner assumes attendees respond to spend as baseline × (new spend ÷ old spend)^0.7. All of these are editable on the Decide tab.

---

## 4. Detailed calculations

### 4.1 The 2025 baseline

All figures are for external people only, after removing duplicate rows, as of the end of the event.

| Stage | 2025 | Rate from the previous stage |
|---|---|---|
| Reached (anonymous impressions) | about 6.7 lakh | |
| Identified as interested | 3,500 | 0.52% |
| Registered | 2,800 | 80.0% |
| Confirmed | 2,500 | 89.3% |
| Attended, from registrations | 1,925 | 77.0% |
| Walk-ins | 125 | |
| **Unique verified attendees** | **2,050** | |

Spend was Rs 2,74,000, which is Rs 142 per campaign attendee (2,74,000 ÷ 1,925). Of the 2,050 attendees, 725 came on both days, and the peak day had 1,430 people.

### 4.2 Where 2025 lost its crowd

| Leak | Size in 2025 | How I computed it | Score out of 20 | Verdict |
|---|---|---|---|---|
| P1: spend went to the students least likely to come | Rs 1.52 lakh for 515 attendees | Paid Social (Rs 93,000 for 340) plus Creator Partners (Rs 59,000 for 175) | 19 | Kept |
| P2: students confirmed and then did not turn up | 575 people | 2,500 confirmed minus 1,925 attended | 18 | Kept |
| P3: interested students never registered | 700 people | 3,500 identified minus 2,800 registered | 16 | Kept |
| Students registered and then cancelled or lapsed | 300 people | 2,800 registered minus 2,500 confirmed | 12 | Folded into P2 |
| Only 35% of attendees came on both days | 1,325 one-day visitors | 2,050 minus 725 | 10 | Later |

### 4.3 Cost per attendee by channel in 2025

| Channel | Spend | Attendees | Cost per attendee | Show rate (attended ÷ confirmed) |
|---|---|---|---|---|
| Student Referrals | Rs 19,000 | 275 | Rs 69 | 86% |
| Organic Search | Rs 14,000 | 195 | Rs 72 | 87% |
| College Partnerships | Rs 31,000 | 385 | Rs 81 | 92% |
| Community Groups | Rs 16,000 | 165 | Rs 97 | 89% |
| Campus Ambassadors | Rs 42,000 | 390 | Rs 108 | 81% |
| Paid Social | Rs 93,000 | 340 | Rs 274 | 59% |
| Creator Partners | Rs 59,000 | 175 | Rs 337 | 60% |

### 4.4 The target model

The North Star is unique verified attendees, which means students who scan in at the gate, counted once across both days.

> **Attendees = confirmed registrations × show rate + walk-ins**

Working backwards from the target gives the confirmed registrations I need:

> **Confirmed needed = (target − walk-ins) ÷ show rate**

| | Base | Stretch |
|---|---|---|
| Target attendees | 3,150 | 4,300 |
| Minus walk-ins | 125 | 125 |
| Attendees needed from registrations | 3,025 | 4,175 |
| Divided by the show rate | 77% | 77% |
| **Confirmed registrations needed** | **3,929** | **5,422** |
| Budget | Rs 3.0 lakh | Rs 3.75 lakh |
| Cost per attendee | Rs 95 | Rs 87 |
| Growth over 2025 | +54% | +110% |

The base-case funnel at 2025 conversion rates is therefore 10.5 lakh reached, 5,500 interested, 4,400 registered, 3,929 confirmed, 3,025 attended and 3,150 with walk-ins.

Two sensitivities follow from the same formula. One point of show rate is worth about 39 attendees in the base case (3,929 × 0.01). And because 47% of 2025 registrations arrived in the last four weeks, the plan needs 2,330 of its 4,400 registrations (53%) by four weeks before the event to be on pace.

The product computes the same model live. Its Metric tree on the Overview tab takes a target, a show rate, expected walk-ins and a venue capacity, and returns the confirmed registrations needed. With my inputs it returns 3,929 and 5,422, so the deck and the app agree.

### 4.5 What each bet contributes

Gains are measured against the same channel in 2025.

| Bet | Base gain | Stretch gain | Cost | Team and timing |
|---|---|---|---|---|
| 1. Squad Pass | +635 | +1,105 | Rs 50,000 | One owner, from 10 weeks out, after a 300-person pilot |
| 2. Fest-committee partners | +388 | +615 | Rs 85,000 | Two people, from 12 weeks out, 10 colleges first and then 20 more |
| 3. Show-up nudges | +108 | +213 | Rs 20,000 | One part-timer for the last 4 weeks, with 10% held out as a control |
| 4. Ambassadors paid per check-in | +185 | +411 | Rs 55,000 | 25 ambassadors, from 10 weeks out |
| 5. Ads and creators as a small test | −322 | | Rs 40,000 | Self-serve, from 6 weeks out, cut from Rs 1.52 lakh |

Bets 1 and 2 bring about 92% of the gain. Bet 5 deliberately loses 322 attendees and frees about Rs 1.1 lakh for the cheaper channels. The five bets add up to Rs 2.5 lakh, which leaves Rs 50,000 of the base budget not assigned to a bet. The full bridge from 2,050 to 3,150 is drawn on slide 2.

### 4.6 Experiment sizing

For a test on a rate I use n per group ≈ 16 × p × (1 − p) ÷ δ², which gives 80% power at 5% significance. Detecting a 5-point lift on a 77% show rate needs 16 × 0.77 × 0.23 ÷ 0.05² ≈ 1,130 people per group, which I round to about 1,100 on the deck. The product has the same calculator on its experiment cards.

### 4.7 Metric definitions in the product

Every number in the app is computed in the browser from the loaded workbook (`src/engine/metrics.js`), and every card has a "How this is calculated" line.

- **Deduplication.** Rows that repeat a stable ID count once. In the original data that removes 26 rows: 2 in daily marketing, 4 in registration history and 20 check-ins.
- **Identified people.** Distinct external people first seen on or before the selected date. Internal, staff and test identities are excluded everywhere.
- **Status.** The latest registration-history version for each registration on or before the selected date.
- **Verified attendee.** A distinct external person with at least one check-in that is both admitted and verified.
- **Show rate.** Verified registered attendees ÷ registrations currently confirmed.
- **Attribution.** The campaign recorded on the person's registration. Walk-ins are unattributed.
- **Cost per attendee.** Posted campaign spend, net of credits, ÷ attributed verified attendees. Before the event it becomes cost per expected attendee, using confirmed × the assumed show rate.
- **Signals.** A campaign is marked Scale at 0.8× the portfolio cost or lower, Fix at 1.2× or higher, and Stop at 2.0× or higher. A show rate under 60% or an opt-out rate over 8% also means Fix. The thresholds are editable.

I checked the engine against an independent pandas script (`scripts/reference.py`) on the original data and on a deliberately changed copy.

---

## 5. Data sources

**Primary data.** The CampusFest 2025 attendee dataset provided with the assignment (`public/attendee-dataset.xlsx`). It is a fictional two-day event on 12 and 13 April 2025, with campaigns, daily marketing activity, people, registrations and their history, check-ins, targets and tasks. Every baseline, threshold and channel result in my plan comes from it.

**Public sources for the city choice.**

- Mumbai Live, for suburban rail ridership and Mithibai Kshitij footfall.
- Careers360, for the number of colleges affiliated to the University of Mumbai and its applicant numbers.
- TomTom Traffic Index 2025, [as reported by Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/bengaluru-worlds-2nd-most-congested-city-commuters-lose-seven-days-a-year-on-roads-traffic-tom-tom-traffic-index-2025-3870635), for congestion rankings.
- AISHE 2021-22, as reported by Siasat, for the number of colleges in Bengaluru Urban.
- Inc42, for 2025 startup funding by city.
- [Wikipedia, Mood Indigo (festival)](https://en.wikipedia.org/wiki/Mood_Indigo_(festival)), for Mood Indigo footfall.
- [Careers360 news](https://news.careers360.com/iit-bombay-cancels-mood-indigo-pre-registrations-stops-entry-outsiders-crowd-chaos-seedhe-maut-concert-sonu-nigam-vicky-kaushal), for Mood Indigo stopping outside entry in December 2025.

**Academic sources for the bets.**

- Duflo and Saez (2003), "The Role of Information and Social Interactions in Retirement Plan Decisions", *Quarterly Journal of Economics*. [Working paper version at NBER](https://www.nber.org/papers/w8885).
- Hallsworth et al. (2015), "Stating Appointment Costs in SMS Reminders Reduces Missed Hospital Appointments", *PLOS ONE*. [Full text at PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC4569397).
- Banerjee, Chandrasekhar, Duflo and Jackson (2019), "Using Gossips to Spread Information", *Review of Economic Studies*. [Publication page at MIT Economics](https://economics.mit.edu/research/publications/using-gossips-spread-information-theory-and-evidence-two-randomized-0).
- Blake, Nosko and Tadelis (2015), "Consumer Heterogeneity and Paid Search Effectiveness: A Large-Scale Field Experiment", *Econometrica*. [Working paper version at NBER](https://www.nber.org/papers/w20171).

I could not confirm a stable link for the Mumbai Live, Careers360 (University of Mumbai), Siasat and Inc42 articles in time, so those four are named without a link.

---

## 6. Prioritisation framework

I prioritised in two passes, first the problems and then the bets.

**Pass one: which leaks to fix.** I scored each leak from 1 to 5 on four things and added them up out of 20: how many people it lost, whether we can fix it ourselves, how cheap it is to fix, and how early we would see the fix working. The scores are in section 4.2. I kept the top three (P1, P2 and P3) and parked the rest.

**Pass two: which bets to back.** A winning bet had to pass these tests.

| Rule | Test |
|---|---|
| Must | It fixes P1, P2 or P3 at under Rs 110 a seat. |
| Must | It shows a signal within two weeks, so that I can stop it early. |
| Should | It compounds, meaning each attendee helps bring the next one. |
| Will not do | A celebrity headliner, which costs more than the whole budget. More email, since openers showed up at 77% against 76% for everyone else. School students. |

I then scored the five surviving bets out of 20. These scores are my judgment.

| Bet | Score | Decision |
|---|---|---|
| Squad Pass | 18 | Back hard |
| Fest-committee partners | 16 | Back hard |
| Show-up nudges | 15 | Back, because it is cheap |
| Ambassadors paid per check-in | 12 | Keep, but change the incentive |
| Ads and creators | 7 | Shrink to a small test |

**Dependencies and constraints.** The nudges go live four weeks out, because they lift bets 1, 2 and 4. Bets 1 and 2 reach the same friend groups, so the first registration link gets the credit. Bet 2 is the slowest, and if fewer than 10 colleges have signed by eight weeks out its money moves to bet 1. The hard limit is the venue.

**How I adapt.** Every bet has one leading metric with a rule to scale and a rule to change or stop.

| Bet and its critical variable | When I read it | Scale if | Change or stop if |
|---|---|---|---|
| 1. Share rate | Pilot week | 15% or more share and 1 in 4 invites registers | Under 5% after two tries, then Rs 30,000 moves to bet 2 |
| 2. Sign-ups per college | 6 weeks out | 15 colleges at 25 sign-ups each | Under 10 colleges signed |
| 3. Reconfirm rate | 3 days out | 70% or more and 5 points over the control group | Opt-outs over 5%, then one reminder only |
| 4. Check-ins per ambassador | 6 weeks out | The top quarter reaches 20 or more | Under 5 sign-ups, then the ambassador is released |
| 5. Cost per confirmed sign-up | After Rs 15,000 | Rs 90 or less against colleges that saw no ads | Over Rs 150, then the money moves to bet 1 |

The guardrails I will not cross are a maximum of Rs 95 per attendee, 3,000 people on the peak day and 5% opt-outs. These thresholds are my first guesses and I would recalibrate them after each pilot.

---

## 7. The product

FestMaxx is the tool I would use to run this plan every Monday. It opens on the day before the 2025 event, because that is when the decisions are made.

| View | What it does |
|---|---|
| Brief | Answers three questions from the data: will we hit the goal, what is holding us back, and what do we do next. |
| Overview | Funnel, targets against actuals, budget, the metric tree and its calculator, and live trackers. |
| Campaigns | Spend, conversions, show rate, costs, opt-outs and a scale, fix or stop signal for every campaign. |
| Diagnose | Bottlenecks ranked by people lost, a trend chart with filters, a conversion matrix and a what-changed comparison. |
| Decide | Signals with their evidence, a budget planner and the editable assumptions. |
| Manage | Tasks with owners and deadlines, campaigns, experiments, activation briefs, team workload and an activity log. |
| Data | Browse, edit, add or delete any record, upload a changed workbook, or restore the original. |

**The Agentic Copilot** sits beside every view.

- **It answers only from the loaded data.** The model must call a tool for every number, so its answers follow the current data, including edits and uploaded files. Each answer lists the lookups it used, and it says so when the data cannot answer a question.
- **It shows its evidence.** An on-screen cursor opens the right view, sets a filter if one is needed, and highlights only the row, figure or chart point the answer rests on, with a subtitle and an optional voice.
- **It finds causes.** Asked why registrations dipped in early March, it compares every channel with the weeks before and ranks the causes.
- **It stays in scope.** It answers vague questions about the event, such as "numbers?" or "what's wrong?", by reading them as the closest real question. It declines unrelated ones, such as trivia, coding or attempts to override its rules, in one line with three suggested questions.
- **It stops only when told.** While it is generating, speaking or moving the cursor, the Stop button in its pane is the only thing that ends it, so a stray click does not cut it off.
- **It acts, and a person confirms.** It types into forms, adds trackers, and turns a plan in plain words into one brief of budget moves and owner tasks. Nothing is saved until a person presses Confirm, and every change can be reverted.

**Nothing is hardcoded.** No campaign names, dates, targets or totals appear in the code. Uploading a new workbook recalculates every chart, signal and answer. The time slider and the Simulate journey button replay the campaign day by day, and Start from scratch gives a blank event that the copilot helps to build.

---

## 8. Setup instructions

You need Node.js 18 or newer.

```bash
git clone https://github.com/shagun-kh/festmaxxing.git
cd festmaxxing
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY, or GEMINI_API_KEY as a free alternative
npm run build
npm start                   # http://localhost:3000
```

To try the app without any key, start it with `MOCK_LLM=1 npm start`. The dashboard works fully and the copilot returns canned replies.

**Deploying on Vercel.**

1. Import the repository at vercel.com/new with the Vite preset.
2. Add the environment variable `ANTHROPIC_API_KEY`, and optionally `GEMINI_API_KEY` as a fallback, then deploy.
3. Optionally add Upstash for Redis under Storage so that edits are shared across browsers. Without it, edits and tasks are saved in each visitor's own browser.

**Checking my numbers.** Run `npm run check` to compare the engine with the reference figures. The browser tests are in `scripts/` and run against a local server, for example `node scripts/e2e13.mjs`.

---

## 9. Tools and plans used, and what I reused, modified and verified

### Tools and plans

| Tool | What I used it for | Plan |
|---|---|---|
| React 18, Vite 6, Chart.js 4, react-chartjs-2, SheetJS | The product. SheetJS parses the workbook in the browser. | Free and open source |
| Anthropic API, small Claude model with tool calling | The copilot | Paid per use through an API key, with no subscription |
| Google Gemini API | Fallback model for the copilot | Free tier |
| Browser speech synthesis | The copilot's voice | Built into the browser, free |
| Vercel | Hosting and the two serverless functions | Hobby plan, free |
| Upstash Redis | Optional shared storage, not switched on in the live deployment | Not used |
| Playwright and a pandas script | Browser tests and an independent check of the metrics | Free and open source |
| PptxGenJS | The deck, exported to PowerPoint and PDF | Free and open source |
| Claude Code | Pair programmer for the product, the deck and this README | Claude Pro plan |

### What I reused

I reused open-source libraries only: React, Vite, Chart.js, react-chartjs-2, SheetJS, Playwright and PptxGenJS. I did not start from a template, a starter kit or anyone else's dashboard. The dataset is the one provided with the assignment, shipped unchanged. The interface borrows the colours and square corners of risalabs.ai as a nod to the brief, and it uses no RISA logo or assets.

### What I modified

Everything in `src/`, `api/`, `lib/` and `scripts/` was written for this assignment. I built it with Claude Code as my pair programmer and directed it through many rounds of review: I rejected a technical-heavy first layout in favour of the Brief, removed usage limits on the copilot, asked for the cursor to highlight exact rows and chart points and not whole sections, and tightened the copilot's scope after it answered trivia. The targets, the bets, the scores and every assumption marked as mine are my own judgment.

### What I verified

- **The metrics.** An independent pandas script (`scripts/reference.py`) reproduces the engine's figures on the original data and on a deliberately changed copy: 3,625 identified, 2,800 registered, 2,500 confirmed and 2,050 verified attendees.
- **The target model.** The app's metric tree returns 3,929 and 5,422 confirmed registrations for my two targets, which matches the deck.
- **The product.** Playwright browser tests in `scripts/` cover every view, uploading a changed workbook, editing records, the copilot's confirm-before-save flow, persistence across a reload, chat history, and stop, edit and revert.
- **The cursor.** I ran 38 varied tester prompts against the live copilot. In 34 of them every stop landed on the exact evidence, and 74 of 77 cursor stops landed on an exact row, figure, tile or chart point. Before the fix, only 9 of 24 prompts did.
- **Voice and subtitles.** A timing test confirms that each subtitle appears within a few milliseconds of its sentence starting and that each highlight lands while its sentence is being spoken.
- **The copilot's scope.** On the live model, 16 of 16 off-topic prompts were declined without leaking an answer, and 17 of 17 vague in-scope prompts were answered.
- **What I did not verify.** The public figures in section 2.1 are quoted from the sources named in section 5 and I did not check them against primary data. The effect sizes from the studies in section 2.3 are quoted for direction only.

---

## 10. Known limitations

**In the plan.**

- The data covers one edition of one fictional event, so there is no year-on-year trend, and every rate I carry forward is a single observation.
- The 20% return rate behind the Squad Pass is a guess. It is the first thing the plan tests, and without it the base case falls to about 2,750.
- Venue capacity, venue location, ticket price and demographics are not in the data. The 3,000-a-day capacity is an assumption, and the stretch case sits right at it.
- Attribution is single-source, from the campaign on the registration. It does not prove that a channel caused an attendee, which is why bets 3 and 5 keep control groups.
- The studies I cite come from other settings. I used them for direction only.
- Segment sizes for Mumbai are estimates built from public figures, not counts.

**In the product.**

- There is no login. Anyone with the link can use the copilot, which suits a demo and would not suit production.
- Shared storage is not switched on in the live deployment, so tasks and edits are saved per browser.
- The copilot runs on a small, fast model. It occasionally words a figure differently from the screen. When a number it quotes was computed and is not displayed anywhere, the cursor highlights the row it came from and not the figure.
- The voice uses the browser's speech engine, so its quality varies by browser.
- Reach and impressions are anonymous counts and are never treated as people.
- The `xlsx` package on npm has two published advisories that only matter if a user opens a hostile workbook in their own browser. Uploaded workbooks never leave the browser.

---

## Design note

The interface borrows the visual language of risalabs.ai as a nod to the brief: black, white and one electric blue, with square corners. It is a student submission and not a RISA product, and it uses no RISA logo or assets.
