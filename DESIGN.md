---
name: Bildeler ERP
description: Internal tool in the bildeler.no house style — Söhne, black hairlines, beige panels, pill buttons, underline inputs.
colors:
  ink: "#000000"
  ink-2: "#646464"
  ink-3: "#949494"
  paper: "#FFFFFF"
  beige: "#F5F2ED"
  beige-2: "#ECE8E0"
  line: "#000000"
  line-soft: "#E3DFD7"
  red: "#DB2E20"
  red-2: "#D01000"
  red-4: "#B70E00"
  red-tint: "#FBE9E7"
  blue: "#2C47C6"
  blue-tint: "#DCE9FB"
  green: "#25720C"
  green-2: "#265E14"
  green-tint: "#CDEFCF"
  yellow: "#FDEC59"
  yellow-deep: "#8A6D00"
  yellow-hover: "#F3DF3A"
typography:
  title:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  section:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.3
  body:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  data:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  chip:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1
  button-lg:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1
  input-lg:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: "Söhne, Helvetica Neue, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.15px"
rounded:
  none: "0px"
  chip: "2px"
  pill: "100px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "20px"
  lg: "32px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.red-2}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.red}"
    rounded: "{rounded.pill}"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "40px"
  panel:
    backgroundColor: "{colors.beige}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "20px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "40px"
---

## Overview

The ERP is the back-office sibling of bildeler.no and borrows its identity wholesale: one typeface (Söhne Buch, with Halbfett standing in for every bold), black 1px rules as the only structural device, beige panels instead of white cards, pill buttons, and underline-only inputs. Nothing is elevated unless it floats (popover, modal, toast). Mode is **Operate** everywhere except `/login`, which is a quiet brand moment.

## Colors

- Ground is white. Secondary surfaces (filters, side panels, summaries, table-row hover) are `beige`. There is no gray-50 page background.
- `ink` for text and rules; `ink-2` for secondary text; `ink-3` for placeholders/inactive only (never body copy).
- `red` is the brand and the primary action. It is used for: primary buttons, the logo cell, section labels in navigation, the active tab underline, destructive confirmations, and "overdue" state. Never as a decorative fill.
- Semantic tints come from the webshop theme set and are always paired (bg + text): `blue-tint/blue` = planned, `green-tint/green-2` = done/success, `yellow/ink` = follow-up/warning, `red-tint/red-4` = overdue/error, `beige/ink` = neutral/new.
- Charts: `ink`, `red`, `blue`, `green`, `ink-3`. No tailwind rainbow.

## Typography

- One family. Söhne Buch 400 for everything; Halbfett is served at weights 600 and 700 so `<strong>`, `font-semibold` and `font-bold` all resolve to it. No `font-black`, no faux weights.
- Headings are *normal weight* and differentiate by size alone (this is the webshop's signature). Title 28/1.15, section 19/1.3, body 15, data (tables, dense lists) 14, small 13, chip 12, caption 11. Large scanner inputs use 22.
- No tracked uppercase eyebrows. The only uppercase is the tiny "ERP" tag beside the logo.
- Numbers in tables and stats use `tabular-nums`.

## Layout

- Desktop: 260px white sidebar with a 1px black right rule; content area scrolls independently, padded 24px (mobile) / 40px (≥md). Page header = title + lead + actions, underlined by a 1px black rule.
- Mobile (<md): 56px top bar (red logo cell + menu button), full-screen drawer.
- Sections are separated by black rules, not by card gaps. Dense tables are allowed; forms are single-column on mobile, 2–4 columns on desktop.

## Elevation & Depth

- Flat by default. Only floating UI gets a shadow: `0 12px 32px -12px rgb(0 0 0 / .25)` plus a 1px black border. Never shadow a card in flow.

## Shapes

- Radius 0 for containers, inputs, tables, modals. Pills (100px) for buttons and the status dot. 2px for chips.
- Avatars/initials: black square with white text, 2px radius.

## Components

- **Buttons**: `.btn` (red fill), `.btn-secondary` (white, red 2px border), `.btn-ghost` (black 2px border → black fill on hover), `.btn-link` (underlined text). Sizes `.btn-sm` 32px / default 40px / `.btn-lg` 48px. Focus = 4px red halo at 20%.
- **Inputs**: underline only — 1px `ink-3` bottom rule, black on focus/hover; 40px tall; caption label above in `ink-2`. On beige panels inputs get 10px horizontal padding. Selects add a chevron; checkboxes/radios are black-bordered squares/circles, red when checked.
- **Tables**: header row normal weight in `ink-2`, underlined by 1px black; rows separated by `line-soft`; row hover `beige`. Click-to-edit rows show a right-aligned text link, not a blue pill.
- **Status**: a 10px dot + label (`.status`), or a small square chip (`.chip-*`). Same five statuses everywhere.
- **Navigation**: text links; active = Halbfett + 1px underline (box-shadow). Section titles in red, 19px. Logout in red above a black rule.
- **Modals**: white, black border, black-rule header with a 36px round ghost close button, footer right-aligned buttons.
- **Toasts**: bottom-right, white, black border, small colored square for type.
- **Empty/loading**: empty states are one line of plain text plus an action; loading = beige skeleton blocks or a 1px black ring spinner.

## Do's and Don'ts

- Do use a black rule where you would have reached for a card.
- Do let the beige panel do the grouping.
- Don't use `rounded-xl/2xl`, `shadow-sm/md/xl`, gradients, colored icon circles, `border-l-4`, tailwind `*-50/100/500` palette colors, or uppercase tracked labels.
- Don't introduce a second typeface or icon set (lucide-react, 1.5px stroke, 16px, is the one icon set).
- Don't centre page content; tools read left-to-right.
