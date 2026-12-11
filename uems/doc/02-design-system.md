# UEMS Design System

**Stack:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui (Radix)
**Version:** 1.0 | Builds on `01-brand-identity.md`

---

## 1. Principles

1. **Neutral first.** An election interface must never look like it favours anyone. Navy structures, white breathes, gold appears once.
2. **One flame per screen.** At most one gold element per view (the active nav marker, or a single hero accent). Never more.
3. **Clear over clever.** Plain language, large targets, linear flows for voters.
4. **Never colour alone.** Every status carries an icon and a text label.
5. **Calm under pressure.** No celebratory animation, no urgency tricks, no confetti on vote acceptance.

---

## 2. Design tokens

Put this in `src/styles/tokens.css` and import it in the root layout. Every colour in the app comes from a variable.

```css
:root {
  /* Brand (sampled from logo; confirm against official guide) */
  --brand-primary: #0A0A78;
  --brand-primary-hover: #060655;
  --brand-accent: #E5A823;
  --brand-steel: #8396B6;
  --brand-tint: #E8ECF5;

  /* Surfaces and text */
  --background: #F5F7FA;
  --surface: #FFFFFF;
  --surface-raised: #FFFFFF;
  --border: #D3D9E3;
  --border-strong: #8396B6;
  --text-primary: #111827;
  --text-muted: #4B5563;
  --text-on-brand: #FFFFFF;
  --focus-ring: #2563EB;

  /* Semantic status (fixed; do not rebrand) */
  --success-fg: #15803D;  --success-bg: #DCFCE7;
  --warning-fg: #8A5A00;  --warning-bg: #FEF3C7;
  --danger-fg:  #B91C1C;  --danger-bg:  #FEE2E2;
  --info-fg:    #1D4ED8;  --info-bg:    #DBEAFE;

  /* Type */
  --font-sans: "Public Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-serif: "Source Serif 4", Georgia, serif;

  /* Shape and space (4px base grid) */
  --radius-control: 6px;   /* inputs, buttons */
  --radius-panel: 10px;    /* panels, dialogs */
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px;
  --space-4: 16px; --space-6: 24px; --space-8: 32px; --space-12: 48px;
  --content-max: 1200px;
  --reading-max: 68ch;
}

/* Optional dark theme, separate token set. Re-check every contrast pair. */
:root[data-theme="dark"] {
  --background: #0B0B2E;
  --surface: #12123F;
  --surface-raised: #1A1A52;
  --border: #2B2B6B;
  --text-primary: #F3F4F8;
  --text-muted: #B8BED0;
  --brand-primary: #4A4AD8;
  --brand-primary-hover: #6262E8;
}
```

### Tailwind mapping (`tailwind.config.ts`)

```ts
import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "var(--brand-primary)",
          hover: "var(--brand-primary-hover)",
          accent: "var(--brand-accent)",
          steel: "var(--brand-steel)",
          tint: "var(--brand-tint)",
        },
        surface: "var(--surface)",
        background: "var(--background)",
        border: "var(--border)",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        serif: ["var(--font-serif)"],
      },
      borderRadius: {
        control: "var(--radius-control)",
        panel: "var(--radius-panel)",
      },
      maxWidth: { content: "var(--content-max)", reading: "var(--reading-max)" },
    },
  },
} satisfies Config;
```

### Loading fonts (`app/layout.tsx`)

```tsx
import { Public_Sans, Source_Serif_4 } from "next/font/google";

const sans = Public_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif", display: "swap" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body className="bg-background text-[color:var(--text-primary)] font-sans">{children}</body>
    </html>
  );
}
```

---

## 3. Typography scale

| Style | Size / line-height | Weight | Face | Use |
|---|---|---|---|---|
| Display | 36 / 44 | 600 | Source Serif 4 | Public results headline, login panel |
| H1 | 28 / 36 | 600 | Source Serif 4 | Page title |
| H2 | 22 / 30 | 600 | Source Serif 4 | Section title |
| H3 | 18 / 26 | 600 | Public Sans | Card and table group titles |
| Body | 16 / 24 | 400 | Public Sans | Default text |
| Small | 14 / 20 | 400 | Public Sans | Helper text, table cells |
| Caption | 12 / 16 | 500 | Public Sans | Timestamps, footnotes |

- Line length stays under 80 characters (`--reading-max: 68ch`) for any paragraph text.
- Serif body text gets slightly more line-height than sans.
- Use tabular numerals (`font-variant-numeric: tabular-nums`) in all tables, counts and turnout figures.
- Headings use sentence case. No tracked-out all-caps labels.

---

## 4. Layout

### App shell

```
Desktop (>= 1024px)
┌──────────────────────────────────────────────────────────┐
│ Navy header: logo badge | election selector | user menu  │
├───────────┬──────────────────────────────────────────────┤
│ Sidebar   │ Steel-tint title strip: H1 + page actions    │
│ (white)   ├──────────────────────────────────────────────┤
│ gold bar  │ Content (max 1200px, left aligned)           │
│ on active │                                              │
└───────────┴──────────────────────────────────────────────┘

Mobile (< 1024px)
┌────────────────────────┐
│ Navy header + menu     │
├────────────────────────┤
│ Title strip            │
│ Content (single column)│
├────────────────────────┤
│ Bottom nav (max 4 items)│
└────────────────────────┘
```

- Content is **left aligned**. Centre alignment is used only for the login panel and the "Vote accepted" screen.
- Voters get **no sidebar**: a single-column, linear flow with a progress indicator.
- The active nav item has a 3 px gold bar on the left edge (the "one flame"). Nothing else on that screen uses gold.
- Navy header carries the logo on a white badge so the shield stays visible.

### Radius and elevation
- Controls 6 px, panels 10 px. Use border plus a very light shadow only for dialogs and menus. Cards in lists are separated by borders, not by identical shadows.

---

## 5. Components

| Component | Rules |
|---|---|
| **Button (primary)** | Navy fill, white text, 44 px min height. Hover `--brand-primary-hover`. One primary button per view. |
| **Button (secondary)** | White fill, navy 1 px border and text. |
| **Button (destructive)** | Red text and border; always opens a confirmation dialog that names the object. |
| **Input / Select** | 44 px height, visible label above (never placeholder-only), error text below with icon. |
| **DataTable** | Sortable, filterable, paginated; sticky header; tabular numerals; row actions in a menu. |
| **StatusBadge** | Icon + text + tinted background (see section 6). |
| **StepIndicator** | Used in voter flow and election setup wizard. Numbered because the content is a true sequence. |
| **ApprovalPanel** | Shows who submitted, what changed (diff), reason field (required), Approve and Return buttons with equal weight. |
| **ReasonDialog** | Required text field; the confirm button stays disabled until a reason of at least 10 characters is entered. |
| **AuditTable** | Read-only; filters for actor, action, date; shows hash-chain verification status. |
| **Toast** | Text matches the button that triggered it ("Election opened"). Never shown for vote acceptance (use a full page). |
| **EmptyState** | One sentence stating what is missing, plus the next action if the user has permission. |
| **Skeleton** | Defined for every list and dashboard. |

Use shadcn/ui (Radix) for dialogs, menus, tabs, select, and tooltips so keyboard and screen-reader behaviour is correct by default.

---

## 6. Status and state colours

Statuses always show **icon + label + tint**.

### Election lifecycle

| State | Icon | Label | Tint |
|---|---|---|---|
| Draft | pencil | Draft | Neutral grey |
| Pending approval | hourglass | Pending approval | Warning |
| Scheduled | calendar | Scheduled | Info |
| Open | check-circle | Voting open | Success |
| Closed | lock | Closed | Neutral grey |
| Results pending | clipboard | Results pending | Warning |
| Approved | badge-check | Approved | Info |
| Published | globe | Published | Success |
| Archived | archive | Archived | Neutral grey |

### Nominations and approvals

| State | Icon | Tint |
|---|---|---|
| Submitted | inbox | Info |
| Needs correction | alert-triangle | Warning |
| Approved | check | Success |
| Rejected | x | Danger |

---

## 7. Motion

- No decorative page-load animation. Motion answers an action: a dialog opens, a row expands, a step advances.
- Durations 120 to 200 ms, ease-out.
- Respect `prefers-reduced-motion`: disable all non-essential transitions.
- No animation, sound or confetti on vote acceptance.

---

## 8. Accessibility (WCAG 2.1 AA minimum)

- All text and UI-component pairs meet 4.5:1 (body) and 3:1 (large text, icons, borders). The brand pairs in `01-brand-identity.md` have been calculated.
- Visible 2 px focus ring (`--focus-ring`) with 2 px offset on every interactive element. Never remove outlines.
- Minimum 44 x 44 px touch targets.
- Full keyboard operation, including the ballot and every dialog; logical tab order; focus returns to the trigger when a dialog closes.
- Semantic HTML first; ARIA only where needed. Ballot choices use a real `<fieldset>`, `<legend>` and radio or checkbox inputs.
- Form errors announced with `aria-live="polite"` and linked with `aria-describedby`.
- Language attribute set; support 200% zoom and 320 px width without horizontal scroll.
- Test with axe in Playwright, plus manual passes with NVDA and VoiceOver.

---

## 9. Implementation checklist

- [ ] `tokens.css` created and imported
- [ ] Tailwind config maps tokens
- [ ] Fonts loaded with `next/font`
- [ ] shadcn/ui initialised and themed from tokens
- [ ] App shell with header, sidebar, title strip, and mobile bottom nav
- [ ] StatusBadge variants for election, nomination and approval states
- [ ] Axe checks running in CI
