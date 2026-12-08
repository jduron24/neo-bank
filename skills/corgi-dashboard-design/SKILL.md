---
name: corgi-dashboard-design
description: Apply the Corgi banking dashboard visual reference to this project's owner-facing UI while keeping live banking data and workflows intact.
---

# Corgi dashboard design

Use [the dashboard reference](assets/dashboard-reference.png) when creating or revising owner-facing banking screens in this repository. The reference establishes visual direction, not banking data or product requirements.

## Design language

- Frame a white dashboard canvas with a soft blush background and a narrow near-black navigation rail.
- Use generous whitespace, dark charcoal type, fine neutral dividers, and restrained lavender and pink accents.
- Lead with a personal greeting and a large available balance. Place a violet-to-pink virtual-card illustration and compact account summaries below it.
- Use a quieter right column for the owner's profile and a small data-backed spending summary.
- Show recent transactions in a compact list with clear amounts, timestamps, and status. Keep the layout useful on narrow screens by turning the rail into a horizontal navigation row and stacking columns.

## Banking invariants

- Read balances, holds, cards, payments, and transactions from existing services. Never copy the screenshot's names, amounts, card number, chart values, or dates into the product.
- Show only a virtual card's safe metadata, such as brand and last four digits. Never display or store full credentials.
- Keep recorded, available, pending inbound, pending outbound, and authorization holds distinct. Preserve the existing sign-in, deposit, Plaid, Stripe, and operations actions and their permission boundaries.
- Label sandbox actions plainly. Make pending, completed, returned, and failed states distinguishable through text as well as color.
- Reuse the current Next.js components and styling approach. Before editing Next.js code, read the relevant installed docs in `node_modules/next/dist/docs/` as required by `AGENTS.md`.

## Review

Compare the rendered owner dashboard with the reference at desktop and mobile widths. Confirm that real values are shown, forms and navigation still work, and the project passes lint, TypeScript, and build checks.
