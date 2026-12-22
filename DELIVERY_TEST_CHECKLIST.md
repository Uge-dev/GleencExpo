# Gleenc — Delivery & Payment Protection
## Two-device acceptance test checklist

Use two different buyer/seller accounts on the same local network. Use test products and test funds only. A separate Gleenc admin account is needed for the WhatsApp follow-up page.

### Activate
- Apply the latest backend patch (the earlier delivery-progress, QR/escrow, private-delivery-receipt and order-QR/WhatsApp patches must already be applied):
  `git -C ~/Desktop/Gleenc-Review/Backend apply ~/Desktop/GleencExpo/patches/backend-optional-checkout-contact.patch`
- Restart the backend and reload both development clients through Metro. No new native modules were added.
- For the manual WhatsApp receipt link, set `DELIVERY_RESPONSE_BASE_URL` to your backend's reachable origin (e.g. `http://192.168.x.x:4000` on a trusted local test network; use HTTPS in production).
- Open `<backend-origin>/api/v2/delivery-admin/login` as a Gleenc admin. Use the official Gleenc WhatsApp account to send prepared messages manually.
- Optional contact linking and out-of-app WhatsApp receipt confirmation require configured Twilio Verify credentials; ordinary checkout, payment and in-app receipt verification do not. The current local environment does not contain these settings; the automated verification test uses an isolated mocked provider.

### Test in order

| Test | Expected result |
|---|---|
| Original seller post / reshare | An original seller product can be reshared; a reshared copy cannot be reshared again. |
| Checkout | Checkout and both payment methods work with no phone number, with an unverified optional pickup number, or with a linked phone. No SMS is required before payment. Save a delivery address without a number, too. |
| Paid order | Seller receives a paid order. If provided, both buyer contact numbers are private from the seller; buyer and authorized Gleenc staff can see them. Unverified optional contacts are pickup information only. |
| Product availability | Seller confirms available or reports unavailable; buyer sees the status. |
| Packaging and dispatch | Seller confirms packaged before dispatch, adds personal or independent transport delivery details. No Gleenc rider account is needed. |
| In transit | Buyer sees dispatch and expected arrival; collection contact and private transport receipt are hidden before arrival. |
| Arrival | Seller records destination; transport collection requires instructions and a future collection deadline. Buyer sees unlocked provider contact and can call it. Arrival does not confirm receipt. |
| Optional linked contact | If the buyer wants WhatsApp updates, link a phone voluntarily and opt in. An unverified or mismatched number must not receive automated or manual WhatsApp receipt links. In-app updates still work without any number. |
| Manual collection alert | Staff opens the admin follow-up page, prepares and manually sends the arrival WhatsApp message only with buyer consent. Message includes product ID, order ID, pickup location, provider, collection name/phone, waybill, instructions and deadline. |
| Optional automatic arrival alert | With official WhatsApp Cloud API and approved utility template configured, an opted-in verified primary number gets the same arrival details. No duplicate sends; API acceptance is not proof of delivery. Disabled by default. |
| One seller-order QR | Checkout containing five physical products from one seller produces one externally usable QR after payment. Progress remains visible per product. The purchasing buyer scans after all products arrive and confirms full physical receipt. Single-group orders have one QR and a PIN fallback. |
| QR security | A different account, seller, wrong order QR, early scan before all products arrive, and repeated confirmation must be rejected. Different sellers have different orders and QR codes. |
| Alternative Yes / No | Seller reports actual collection of every product in a seller order. Buyer can select Yes or No for the whole order without scanning. Yes records receipt; No opens disputes and holds funds. |
| WhatsApp receipt link | Only buyers who elect to link a verified phone and opt into WhatsApp can receive a secure receipt link. Gleenc staff prepares and manually sends it. Opening the link does not confirm anything. Buyer requests SMS code, enters it, and chooses Yes or No. Wrong code, expired/replaced link and replay must not work. |
| Privacy and opt-out | Buyer can turn off order WhatsApp follow-up. Existing receipt links become invalid; staff cannot prepare another WhatsApp message. |
| Telephone fallback | If the buyer has a voluntarily linked verified contact, after 24 hours of unconfirmed reported pickup the admin review can record an explicit affirmative buyer response on that number with call notes. If there is no linked number, follow up in-app. No affirmative response means no manual confirmation. |
| Perishable product | New food/perishable payout remains held for at least 1 hour after verified receipt; it has no ordinary return window. Open issues continue to block payout. |
| Standard product | New standard sale/promotion proceeds remain held at least 7 days after verified receipt regardless of seller tier. Try a 14-day return policy: payout eligibility stays at 7 days with no unresolved dispute; the longer return terms remain valid. |
| High-value seller | Existing Tier 1 / Tier 2 price limits and higher verification requirements are enforced for costly products, even if the low-value rollout flag is off. Higher tier does not shorten the payout hold. |
| Dispute | Report an order problem before settlement. No release while the dispute/refund review is open. After a valid resolution, no duplicate payout. |

### Verification performed
Six backend regression tests passed (including no-phone checkout, both payment paths, buyer QR/Yes-No confirmation, and optional contact privacy): progress and order QR, escrow policy, settlement timing, paid checkout snapshots, and verified private checkout contact with receipt links, app Yes/No, and optional automatic WhatsApp arrival. External SMS and WhatsApp API calls were mocked. Real two-device testing, SMS delivery and official WhatsApp delivery remain to be validated. Do not change a real database's dates to accelerate payouts.

### Scope
Gleenc does not manage riders or integrate transport companies. The seller selects their own provider. GPS is not required and independent GPS verification, automated collection reminders, re-delivery and return-to-sender handling are not included in this patch. Existing paid legacy orders retain their records; any already released funds are not clawed back. External private-contact follow-up applies only to checkouts carrying an optionally linked verified contact snapshot; all buyers can use in-app delivery progress and receipt confirmation without a phone.


### Admin access for local testing

- Open `http://localhost:4000/api/v2/delivery-admin/login` on the Mac.
- The SQLite development database inspected contained no admin account. Bootstrap a new admin using the backend CLI; this command creates an account only when one does not yet exist.
  ```sh
  cd ~/Desktop/Gleenc-Review/Backend
  export ADMIN_BOOTSTRAP_PASSWORD="G9-$(openssl rand -hex 20)"
  npm run admin:bootstrap -- --email admin@gleenc.local
  # Only if the CLI reports "Admin account created":
  printf '%s\n' "$ADMIN_BOOTSTRAP_PASSWORD"
  unset ADMIN_BOOTSTRAP_PASSWORD
  ```
- Keep the generated password in a password manager. For an existing account, bootstrap with `--rotate-existing-password` and a newly supplied password only when rotation is intended. The script stores a bcrypt hash in the database. Do not edit the password hash or commit credentials.
- Automatic arrival alerts require the settings in Backend/.env.example (copy the new settings into your real .env, never overwrite it). Set WHATSAPP_AUTO_DELIVERY_ENABLED=true only after configuring an approved template, official phone number ID, API access token, and supported Graph API version. Keep it false during ordinary local tests.
- Approved utility template body must receive eight parameters in order: order ID, product name and ID, destination, provider, collection name, collection phone, instructions and waybill, deadline. WhatsApp receipt links are prepared and sent manually by staff; they require SMS verification. API pricing is separate from Gleenc's implementation.

## State-only delivery, price catalogue and date/time controls
- Seller: choose Edo, Delta and Lagos in the same product delivery editor; tap Done. Reopen and add/remove states, save the existing product, and reopen it to verify persistence.
- Select all: all 36 states and Abuja (FCT) are selected; clear all and verify publishing requires a selection unless shop delivery areas are selected.
- Buyer: use an address anywhere in a selected state (with or without an optional LGA), then try an unselected state. Checkout must reject the latter.
- Catalogue: open Delivery areas, choose multiple states, save, verify only the short summary is visible, then use Edit to change and save again.
- Catalogue: add an item; the editor opens on demand, saving closes the editor, and the item row can be expanded and edited.
- Catalogue: set preparation duration and ordering hours, save and reopen; verify the saved time values match.
- Product/social scheduling: choose a future calendar date and time with the device picker; save/reopen, cancel, and confirm posting now still works.
- Delivery: choose expected arrival and the last date/time for collection. Confirm the buyer sees the correct local date/time and that past selections cannot be submitted.
- Existing product LGA or shop city restrictions now cover the selected whole state. Review those listings before publishing live. Previously negotiated destination-specific delivery fees remain scoped to those destinations.
