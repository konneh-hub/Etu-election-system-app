# ETU-SL Brand Identity

**Applies to:** University Election Management System (UEMS)
**Version:** 1.0 | **Status:** Draft. Colours were sampled from the supplied logo file and must be confirmed against ETU-SL's official brand guide before launch.

---

## 1. What the logo says

The ETU-SL shield carries four ideas, and the interface should echo them rather than decorate with them.

| Logo element | Meaning | How the UI uses it |
|---|---|---|
| Deep navy shield | Authority, protection, trust | Primary colour: header, buttons, navigation |
| Lit torch and flame | Knowledge, guidance | The single gold accent on each screen |
| Three gears | Technology, working systems | Sparing illustration motif (empty states, login panel) |
| Banner: Education, Entrepreneurship, Technology | The university's three pillars | Tagline in the footer and login panel |
| Pale steel band across the top | Calm, institutional order | Page-title strips, borders, tints |

**Design idea: one flame per screen.** Navy does the structural work. Gold appears once per screen, on the one thing that matters most (the active navigation item, or the primary call to action on a hero panel). Everything else stays quiet. This keeps an election system looking formal and neutral, and it means gold never competes with content.

---

## 2. Logo files and usage

**Current asset:** `EEEEEEE-removebg-preview.png`, 225 x 225 px, transparent background.

**Problems with the current file**
- Too small for a header on high-density screens, and too small for PWA or favicon sizes.
- Background-removal edges are rough, so it will show a halo on dark backgrounds.

**Request from ETU-SL (needed before launch)**
1. The original logo as **SVG** (preferred), plus a PNG at 1024 x 1024 px minimum.
2. A one-colour (all-navy) and a one-colour (all-white) version for tight spaces.
3. The official brand guide (HEX/Pantone values and approved typeface).

**Placement rules**
- Minimum size: 32 px high on screen. Below that, use the shield mark only, without the banner text.
- Clear space: keep at least half the shield's width free on all sides.
- Use on white, on light tint (`#E8ECF5`), or on navy. On navy, place the logo on a white circular or rounded-square badge, because the shield's own navy will disappear into a navy header.
- Do not recolour, stretch, rotate, add shadows, or place over photographs.
- Do not use the logo as a button or as a watermark across voting screens.

**Icon sizes to export once the SVG exists:** 16, 32, 48 (favicon), 180 (Apple touch), 192 and 512 (PWA, including a maskable version with extra padding).

---

## 3. Colour

Sampled from the logo and adjusted for screen use. Treat the HEX values as the working palette.

| Name | Token | HEX | Source in logo |
|---|---|---|---|
| ETU Navy | `--brand-primary` | `#0A0A78` | Shield body |
| Deep Navy | `--brand-primary-hover` | `#060655` | Pressed and hover states, header gradient end |
| Torch Gold | `--brand-accent` | `#E5A823` | Torch and gears (adjusted for screen) |
| Steel | `--brand-steel` | `#8396B6` | Top band of shield |
| Steel Tint | `--brand-tint` | `#E8ECF5` | Light wash of the steel band |

### Contrast (WCAG 2.1, calculated)

| Foreground on background | Ratio | Use |
|---|---|---|
| Navy `#0A0A78` on white | 15.8:1 | Body-level text and buttons: passes AAA |
| White on Navy | 15.8:1 | Text on header and primary buttons: passes AAA |
| Gold `#E5A823` on Navy | 7.5:1 | Icons and accents on the header: passes AAA |
| Navy on Gold | 7.5:1 | Text on a gold button or badge: passes AAA |
| Navy on Steel Tint `#E8ECF5` | 13.4:1 | Selected rows, title strips: passes AAA |
| **Gold on white** | **2.1:1** | **Fails. Never use gold text or thin gold lines on white.** |
| Steel `#8396B6` on white | 3.0:1 | Borders and decorative use only, never text |

**Rules**
1. Gold is a fill or an accent on navy. It is never text on a light surface.
2. Steel is never used for text.
3. Brand gold is never used for a status. The "Late/Warning" amber is a separate semantic colour (see the design system), so the two cannot be confused.
4. Candidates and ballot options never receive a brand colour (see the UEMS guidelines).

---

## 4. Typography

Typefaces are chosen to feel civic and legible rather than corporate-tech. Both are free and self-hosted through `next/font`.

| Role | Typeface | Why |
|---|---|---|
| Interface and body | **Public Sans** | Designed for public-service interfaces; clear numerals; excellent at small sizes |
| Headings, results, certificates | **Source Serif 4** | Gives published results and official notices a formal, ceremonial tone |

Fallbacks: `system-ui, -apple-system, "Segoe UI", sans-serif` and `Georgia, serif`.

If ETU-SL supplies an official licensed web typeface, it replaces both.

---

## 5. Voice and tone

The system speaks like a clear, impartial election officer: calm, direct, never promotional.

- **Plain verbs, sentence case.** "Cast your vote", not "Submit". "Approve configuration", not "Proceed".
- **One name per action, everywhere.** If the button says "Open election", the confirmation says "Election opened" and the audit log says `election.opened`.
- **Neutral about choices.** The system never encourages, thanks, or congratulates a voter for a particular selection.
- **Errors explain and direct.** State what happened and what to do next. Do not apologise or be vague.
  - Good: "You have already voted in this contest. Your vote was recorded on this election's ballot. You cannot vote again."
  - Bad: "Oops! Something went wrong."
- **Never reveal ballots.** No screen, email or message ever repeats what a voter selected.

### Sample microcopy

| Moment | Copy |
|---|---|
| Voter confirmation | "Confirm your selections. You cannot change your vote after this step." |
| Vote accepted | "Your vote has been recorded. Your selections are not stored with your name." |
| Not eligible | "You are not on the voter list for this election. Contact the help desk with your student number." |
| Voting closed | "Voting for this election closed on 14 November at 17:00." |
| Approval needs reason | "Add a reason. Every approval and return is recorded in the audit log." |
| Empty approval queue | "No items waiting for approval." |

---

## 6. Brand checklist before launch

- [ ] Official logo SVG and brand guide received
- [ ] Colour tokens confirmed or updated
- [ ] All text and background pairs re-checked for contrast
- [ ] Favicon and PWA icons exported
- [ ] Typeface approved
- [ ] Tagline wording approved by communications office
