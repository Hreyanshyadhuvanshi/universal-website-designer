# Integration test matrix (2026-12-23)

"Fake server" means a stand-in written in this repository that follows the provider's published documentation. A PASS there shows our code behaves as intended; it does **not** show the real provider accepts it. No sandbox account or credential is available, so every real-provider row is NOT TESTED.

| Check | Razorpay | Stripe |
|---|---|---|
| Create payment page, visitor returns (fake server) | PASS | PASS |
| Webhook signature required (fake) | PASS | PASS (also rejects an old time stamp) |
| Same notice delivered twice (fake) | PASS | PASS |
| No notice arrives: open payments asked about every minute (fake) | PASS | covered by shared code; no Stripe-specific test |
| Provider unreachable: nothing stays booked or ordered (fake) | PASS | not separately tested |
| Refunds | Recorded by staff in the admin screen; no refund is sent through the API | same |
| **Real sandbox payment, success / failure / webhook** | NOT TESTED | NOT TESTED |

| Channel | Fake server | Real provider |
|---|---|---|
| Email (SMTP): send, retry, permanent failure, password reset | PASS | NOT TESTED |
| WhatsApp Business template messages | PASS | NOT TESTED |
| WhatsApp click-to-chat button (plain link) | rendered in tests | NOT TESTED on a phone |

## What the owner must provide to test for real

- Razorpay test key id, key secret and webhook secret (or Stripe test keys), entered by the owner in the private settings of a test website, never in chat.
- An HTTPS test address the provider can reach (webhooks do not reach this PC).
- A mail account for sending (host, port, user, app password).
- A WhatsApp Business account with an approved template, if WhatsApp messages will be sold.

## Sandbox test plan

1. Pay successfully; booking or order becomes paid; one payment row.
2. Fail and abandon a payment; the held time or stock is given back after the limit.
3. Block the webhook; the minute check settles the payment.
4. Resend the webhook from the provider's dashboard; nothing changes.
5. Send a wrong signature; it is refused.
6. Refund in the provider's dashboard and record it in the admin screen; totals match the provider's statement.
7. Email and WhatsApp: one real message each to the owner's own address and number; then a wrong password, and check the message shows as failed with a reason.
