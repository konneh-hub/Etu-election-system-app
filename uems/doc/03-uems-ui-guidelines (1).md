# UEMS UI/UX Guidelines by Role

**Applies to:** ETU-SL University Election Management System
**Version:** 1.0 | Uses tokens from `02-design-system.md`
**Note:** Page names are proposed from the UEMS requirements; the SRS does not name pages.

---

## 1. Design goals by audience

| Audience | Main need | Design response |
|---|---|---|
| Voter | Cast one vote with confidence, in a few minutes, on any phone | Linear flow, one decision per screen, large targets, no distractions |
| Candidate | Know exactly where the nomination stands | Status timeline with clear next action |
| Election staff | Configure, approve and monitor accurately | Dense but readable tables, visible state, mandatory reasons |
| Auditor / observer | Verify without changing anything | Read-only everywhere, filters, exportable evidence |
| Support | Help without seeing ballots | Limited-field lookup, clear redaction |

---

## 2. Login (all roles)

```
┌────────────────────────┬───────────────────────────┐
│ Navy panel             │  White panel              │
│ Logo badge             │  H1: Sign in              │
│ "Education,            │  Email / university ID    │
│  Entrepreneurship,     │  Password                 │
│  Technology"           │  [Sign in]                │
│ (faint gear outline)   │  Forgot password          │
│                        │  Need help? Contact desk  │
└────────────────────────┴───────────────────────────┘
```

- On mobile the navy panel collapses to a short header band above the form.
- Staff roles continue to a second step for MFA (authenticator code or passkey). Show the step as "Step 2 of 2".
- After 5 failed attempts show: "This account is locked. Contact the help desk." Do not say whether the account exists.
- Session timeout warning appears 2 minutes before expiry with a "Stay signed in" button.

---

## 3. Voter experience

Voters have **no sidebar and no dashboard clutter**. The header shows the logo and a "Help" link only.

### Flow

```
Home  ->  Election rules  ->  Ballot  ->  Review  ->  Confirm  ->  Vote accepted
```

### Voter home
- Lists only elections the voter is eligible for.
- Each card: election title, voting window in the election's timezone, and a state badge (Scheduled, Voting open, Closed, Results published).
- Primary action on an open election: **Start voting**. Not eligible or already voted: the button is replaced by plain status text.

### Election rules and candidate profiles
- Short plain-language summary first: what is being decided, how many choices are allowed, when voting closes.
- Candidate profiles use identical layout and length limits for everyone: photo, name, position, manifesto.
- Order is alphabetical by surname, or randomised per voter if the university decides so. Never ordered by submission time or popularity.

### Ballot page (one contest per screen)
- Page title names the contest. Instruction line states the limit: "Choose up to 1 candidate."
- A `StepIndicator` shows progress ("Contest 2 of 4").
- Each option is a full-width, 56 px minimum row with a radio or checkbox on the left, name and photo, and a **"View profile"** link that opens in a dialog without leaving the ballot.
- **Neutrality rules (mandatory)**
  - Identical size, spacing and colour for every option.
  - No brand gold, no pre-selected option, no emphasis on any candidate.
  - Include an explicit "Abstain" option if the university's rules allow it, styled exactly like candidates.
  - The primary button reads **Continue to review** and stays disabled only when selection rules are violated, with an explanation.

### Review selections page
- Shows each contest with the voter's choice and a **Change** link for that contest.
- Secondary text: "You can still change your selections on this page."

### Final confirmation page
- Clear warning in an info panel: "After you confirm, you cannot change or cancel your vote."
- Buttons: **Cast my vote** (primary navy) and **Go back** (secondary). Equal height; no urgency language.
- On click, disable the button and show a spinner to prevent double submission; the one-time idempotency key makes retries safe.

### Vote accepted page
```
        [check-circle icon, success colour]
        Your vote has been recorded.
        Your selections are not stored with your name.
        Reference: 7F3K-92QD   (participation receipt, reveals no choices)
        [Return to home]   [Sign out]
```
- Centred layout; no confetti, no sounds, no summary of selections.
- Never email or display the selections afterwards.

### Voter error states

| Situation | Message |
|---|---|
| Connection lost during submit | "We could not confirm your vote yet. Do not vote again. Check your connection and select Try again; your vote will not be counted twice." |
| Already voted | "You have already voted in this contest." |
| Window closed mid-flow | "Voting closed at 17:00. Your vote was not recorded." |
| Not eligible | "You are not on the voter list for this election. Contact the help desk with your student number." |

---

## 4. Candidate experience

**Pages:** nomination form, my nomination status, corrections, campaign guidelines, published results.

- **Nomination form** is a stepped form with autosave of drafts: Details, Manifesto, Photo, Supporting documents, Review and submit. Upload rules shown before the upload (PDF/JPG, size limit).
- **Status timeline** (vertical): Submitted, Under review, Needs correction or Approved or Rejected. Each step shows date and, if returned, the reviewer's reason.
- **Corrections page** highlights only the fields the reviewer asked to change and keeps the earlier version in history.
- Candidates can never see or edit another candidate's submission.

---

## 5. Election Administrator

**Pages:** dashboard, elections list, create/edit election, contests, schedule, voter-roll import, readiness checklist, operational reports.

- **Election setup** is a wizard: Basics, Contests, Eligibility, Schedule, Review and submit for approval. Each step validates before the next; the review step lists every validation result.
- **Voter-roll import** has three clear stages: Upload, Preview (rows accepted, duplicates, errors with downloadable error report), Confirm. Nothing becomes active until the Confirm stage.
- **Readiness checklist** is a list with pass or fail icons and links to fix each failure. **Submit for approval** is disabled until all required items pass.
- Once voting opens, setup screens become read-only with a banner: "Configuration is locked. Changes need an approved exception."
- The election's state badge is always visible in the page title strip.

---

## 6. Election Committee, Chair and Approvers

**Pages:** approval queue, approve/return, open and close controls, results preview, certify and publish, complaints view.

- **Approval queue** is a table: item, type, submitted by, date, state. Items you cannot approve (for example your own work) are shown but disabled with the reason.
- **Approval panel** shows a diff of what changed since the last approved version, a required reason field, and equal-weight **Approve** and **Return for correction** buttons.
- **Open and close election** actions use a two-person pattern: the first approver requests, the second confirms. The dialog names the election, shows the current time in the election timezone, and states what will happen.
- **Results preview** shows totals against the number of accepted ballots, with a validation panel (match or mismatch). **Certify** is disabled until validation passes.
- **Results published** pages use the serif display style for the contest names and tabular numerals for counts. Any correction creates a new visible version, never an overwrite.

---

## 7. Observer, Auditor and Scrutineer

**Pages:** audit log viewer, privacy-preserving audit reports, configuration version history, results versions, turnout and procedure evidence.

- A persistent banner: "Read-only access. You cannot change any data."
- Audit viewer filters: actor, action, date range, election. Show a **hash-chain status** indicator (verified or broken at entry X).
- No ballot data appears anywhere, including in exports. Turnout shows counts only.
- Exports are logged and carry a visible note of who exported and when.

---

## 8. System Administrator

**Pages:** user accounts, roles and permissions, security settings, system health, backup status.

- Passwords are never shown. Role changes require a reason and a second approver.
- Role assignment shows scope (election, faculty or contest) as chips; conflicting duty combinations are blocked with an explanation ("A person who configures an election cannot also approve it").
- A notice states that this role cannot view ballot data.

---

## 9. Support Officer

**Pages:** ticket queue, limited account lookup, assisted reset, knowledge base.

- Account lookup shows only the fields needed (name, role, status, last sign-in). Everything else displays as "Hidden for privacy".
- Assisted password reset requires identity-check confirmation before the action button enables.
- No link or path to ballot or participation data exists in this role's UI.

---

## 10. Shared patterns

### Navigation by role (desktop sidebar)

| Role | Sidebar items |
|---|---|
| Election Admin | Dashboard, Elections, Voter rolls, Reports |
| Committee | Approvals, Elections, Results, Complaints |
| Candidate | My nomination, Guidelines, Results |
| Observer | Audit log, Reports, Versions, Evidence |
| System Admin | Users, Roles, Security, Health, Backups |
| Support | Tickets, Account lookup, Help articles |

Keep to six items or fewer per role. On mobile, use a bottom bar with four items and a "More" menu.

### Confirmation rules
- Destructive or irreversible actions always open a dialog that names the object ("Close election: Student Council 2026").
- Actions that need a reason use the ReasonDialog (minimum 10 characters).
- Success feedback repeats the action's name ("Election closed").

### Loading, empty and error states
- Every list and dashboard has a skeleton, an empty state, and an error state with a retry action.
- Error messages say what happened and what to do next; they never blame the user and never apologise.

---

## 11. UX acceptance checks

- [ ] A first-time voter completes the flow unassisted in under 3 minutes on a mid-range phone.
- [ ] Ballot options are pixel-identical in size, spacing and colour (visual regression test).
- [ ] No screen, email, or log shows a voter's selections after confirmation.
- [ ] Every status shows icon, label and tint.
- [ ] Every approval and return requires a reason.
- [ ] All pages pass axe checks and keyboard-only walkthroughs.
- [ ] Layout works at 320 px width and 200% zoom.
- [ ] Time shown to voters uses the election's configured timezone.
