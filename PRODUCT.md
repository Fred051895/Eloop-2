# Bildeler ERP

Internal operations tool for Norsk Bildelsenter AS (bildeler.no). Three modules behind one login, gated by per-user `tilganger` claims in a JWT issued by the ERP API.

> Written from the codebase and the redesign brief; no interview was possible in this session. Facts marked *(inferred)* should be confirmed by the team.

## Platform

web — desktop-first for sales reps planning routes at a desk; warehouse screens (Locktec, Panteretur) are used on a scanner-equipped PC/tablet at a packing station *(inferred)*.

## Users and jobs

- **Selger (field sales rep)** — plans customer visits for the next day(s): find customers by region/tier/chain, build a driving route, book the visits (ICS download), keep notes/referat after meetings, follow up overdue customers. Routes: `/nytt`, `/kart`, `/kundebesok`, `/kunder`, `/kunder/[nr]`, `/paminnelser`, `/rapporter`.
- **Besøksplan admin / Administrator** — same as above for every seller, plus seller filters on the calendar and reports.
- **Warehouse / pickup-point staff** — fills Locktec parcel lockers (`/locktec`, `/locktec/fyll-paa`) and handles deposit returns (panteretur): scan EAN → storage location, scan items onto a return, print proforma invoice (`/panteretur/*`).

## Product truth to preserve

- Auth: token arrives as `?token=` on first load, is persisted to localStorage + cookie, and is re-appended to internal links. `/login` is e-mail/mobile + one-time code.
- Permissions: `ERP_Besoksplan(_Admin)`, `ERP_PickupPoint(_Admin)`, `ERP_Retur(_Admin)`; users with no `tilganger` see Pickuppoint and Panteretur.
- Customer status is a documented heuristic from `Besok_siste` / `Besok_neste` (see `utils/crm/customer.js`). Revenue is always `Netto_mnd_omsetning` via `getCustomerRevenue()`.
- Notes, reminders, referrals and e-mail logs are stored locally in the browser until a backend exists — every surface that shows them says so.
- All copy is Norwegian (bokmål). Dates `DD.MM.YYYY`, 24-hour times, NOK.

## Brand commitments

- Same brand as bildeler.no: Söhne (Buch/Halbfett), black hairlines, beige `#F5F2ED` panels, brand red `#DB2E20`, pill buttons, underline inputs. The ERP should read as an internal tool from the same house as the webshop — not a generic admin template.
