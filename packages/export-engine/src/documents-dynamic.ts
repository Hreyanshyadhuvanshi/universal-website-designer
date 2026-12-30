/** Documents that differ for a dynamic website (server, database, sign-in). */
import { CORE_ENV } from "@uwe/site-kit/server/config";
import { ROLES, roleMay, type ServerModule } from "@uwe/site-kit/server/contract";
import { serverModules } from "@uwe/site-kit/server/modules/index";
import type { DocContext } from "./documents";

const lines = (...parts: string[]) => `${parts.join("\n")}\n`;
const CLI = "node --import tsx src/kit/server/cli.ts";

export function dynamicDocuments({ site, version, draft, pageCount, components }: DocContext): Record<string, string> {
  const name = site.business.name;
  const modules = (site.server?.modules ?? []).map((id) => serverModules[id] as ServerModule);
  const has = (id: string) => modules.some((m) => m.id === id);
  const clinic = site.pages.some((p) => p.sections.some((s) => (s.type === "appointment" || s.type === "booking") && s.variant === "clinic"));
  // Two modules may use the same setting; it is listed once.
  const variables = [...new Map([...CORE_ENV, ...modules.flatMap((m) => m.envVars)].map((v) => [v.name, v])).values()].filter((v) => !v.secret);
  const permissions = modules.flatMap((m) => m.permissions);
  const messages = has("notifications");
  const payments = has("payments");
  const roleTable = [`| What | ${ROLES.join(" | ")} |`, `|---|${ROLES.map(() => "---|").join("")}`, ...permissions.map((p) => `| ${p.description} | ${ROLES.map((r) => (roleMay(modules, r, p.id) ? "yes" : "no")).join(" | ")} |`)];
  const features = [
    `- ${site.pages.length} pages (${pageCount} documents), languages: ${site.locales.list.join(", ")}`,
    "- Responsive layout for desktop, tablet and mobile; no scripts run in the visitor's browser",
    messages ? "- Own small web server with a SQLite database; no subscription is needed to run it. Email and automatic WhatsApp use the business's own accounts, if it sets them up" : "- Own small web server with a SQLite database; no external service or subscription",
    "- Owner and staff sign-in at `/admin` (hashed passwords, expiring sessions, protection against forged requests and password guessing); the owner adds staff, changes roles, switches accounts off and reads the activity log in the admin area; a forgotten password is reset with a one-time link sent by email (when a mail account and the public address are set up); each person can ask for a code from an authenticator app after the password",
    "- A privacy notice page (`/privacy/`), linked from the footer and written from what this website really does; it is a draft that the business must have checked against the law that applies to it",
    "- With `KEEP_REQUESTS_MONTHS` set, finished enquiries and requests older than that many months are deleted by themselves (open ones never; orders, bookings and invoices are not touched); 0 keeps everything",
    ...(has("enquiry-management") ? ["- Enquiry form on the contact page; enquiries are stored and listed in the admin area"] : []),
    ...(has("appointment-requests") ? ["- Appointment requests: visitors ask for a date and part of the day; staff confirm a time in the admin area"] : []),
    ...(has("appointment-booking") ? ["- Appointment booking: visitors take one of the free times and view or cancel it through a private link; staff run a list and a day and week calendar; working times, holidays and rules are set in the admin area"] : []),
    ...(has("class-seats") ? ["- Class seats: visitors choose a class and a day and take one or more of its seats, which are counted so a class is never sold beyond its seats; staff see each day's register, add bookings made by phone and move or cancel them"] : []),
    ...(has("table-bookings") ? ["- Table bookings: visitors say how many guests, choose a day and a time and keep a table of the right size, which can never be given to two parties at once; staff see the plan of each day, add bookings made by phone and move or cancel them"] : []),
    ...(has("online-store") ? ["- Online store: visitors put products in a cart and order them for delivery or collection, paying on delivery, at the shop or (with an online payment account) the whole amount online; the pieces in stock are counted so that none is sold twice; staff pack, send and deliver orders and set the stock"] : []),
    ...(has("room-bookings") ? ["- Room bookings: visitors choose check-in and check-out dates and the number of guests, pick a kind of room that is free for those nights and keep it, which can never be given to two stays at once; staff see the arrivals, guests staying and departures of each day, add bookings made by phone and move or cancel them"] : []),
    ...(payments ? ["- Advance payment for a booking through the business's own Razorpay or Stripe account: the visitor pays on the payment service's page (no card or bank detail reaches this website), the time is held while paying and kept only when the payment service confirms the payment"] : []),
    ...(messages ? ["- Messages about bookings and new requests: by email through the business's own mail account, and by WhatsApp either by hand from a waiting list or automatically through Meta's official service (charged by Meta); reminders, retries and a log"] : []),
    ...(has("food-requests") ? ["- Table and order requests: visitors send them through the website; staff confirm or decline in the admin area"] : []),
    ...(has("admission-enquiries") ? ["- Admission enquiries: sent through the website; staff record the status, a follow-up date and a note"] : []),
    ...(has("travel-requests") ? ["- Booking, trip or ride requests with dates: sent through the website; staff confirm, decline, complete or cancel them"] : []),
    ...(has("site-visits") ? ["- Site visit requests: sent from the visit page or from a property's own page; staff confirm a time, decline, complete or cancel and keep a private note"] : []),
    ...(has("product-enquiries") ? ["- Product enquiries: sent from the enquiry page or from a product's own page; staff mark them replied, waiting for stock, completed or closed and keep a private note"] : []),
    ...(has("invoicing") ? ["- Invoices: staff write an invoice for a customer, issue it with the next number and print it or keep it as a PDF; the owner types the business's own tax number and wording; an issued invoice is only marked as paid or cancelled, never changed"] : []),
    ...(has("custom-forms") ? ["- Forms with questions of the business's own: each has a page; every answer is checked, kept for staff (list by form and status, mark as read or closed, download one form as a spreadsheet) and announced to the business by email or WhatsApp when set up"] : []),
    ...(has("reviews") ? ["- Reviews: visitors write a review on the page /reviews (a link is in the footer); staff with the right read each one and approve it or hide it; only approved reviews are shown, with their average. Staff cannot change the words"] : []),
    ...(has("membership") ? ["- Membership: staff keep a list of members with a plan, a start and an end date; the list shows who is ending soon or has run out; staff renew, pause or end a membership and start a WhatsApp reminder by hand"] : []),
    ...(has("quotations") ? ["- Quotations: staff (owner and manager) write a quotation with lines and a last day it is valid, issue it (it gets a number and is locked), print it or save it as PDF, record that the customer accepted or declined it, and make a draft invoice from an accepted one"] : []),
    ...(has("consultation-requests") ? ["- Consultation requests: visitors choose a service, how to talk and a date; staff confirm a time, decline, mark done or cancel and keep a private note"] : []),
    ...(has("event-enquiries") ? ["- Event or project enquiries: staff reply, hold or book the days, see what else is taken then and keep a private note"] : []),
    ...(has("service-requests") ? ["- Service or pick-up requests with addresses: staff fix a day and a person, follow the job until it is done and keep a private note"] : []),
    ...(has("content-editing") ? ["- Editing of business details, opening hours, social links and lists (such as services and questions), with earlier versions"] : []),
    "- Fonts and images stored with the website (no third-party requests)",
  ];
  const banner = draft ? "> **DRAFT** — this package has not received final approval and must not be treated as a delivery.\n" : "";
  const setup = ["```", "cd website-source", "npm ci", "npm run build", "npm run migrate", `${CLI} create-user --email you@your-domain.example --name "Your name" --role owner`, "npm start", "```"];
  const env = lines(
    "# Settings of the website server. Copy to website-source/.env and fill in what you need.",
    "# There are no passwords or keys in this file; accounts are created with a command.",
    ...(messages ? ["# The mail and WhatsApp sign-ins are secrets: add them yourself on the server (see CUSTOMER_ADMIN_GUIDE.md)."] : []),
    ...(payments ? ["# The Razorpay or Stripe key secret and webhook secret are secrets: add them yourself on the server, never in this file (see CUSTOMER_ADMIN_GUIDE.md)."] : []),
    ...variables.flatMap((v) => ["", `# ${v.description}`, `${v.requiredInProduction ? "# (required when the website is public)\n" : ""}${v.name}=${v.default}`]),
  );

  return {
    "README.md": lines(
      `# ${name} — website package v${version}`,
      "",
      banner,
      "A complete dynamic website with its own server and database. It does not depend on any software or account of the developer.",
      "",
      "| Folder / file | Contents |",
      "|---|---|",
      "| website-source/ | Source code, content, images, fonts, server and tests |",
      "| assets/ | Original images as supplied |",
      "| database/ | Database definition (the data itself is created on your server) |",
      "| documentation/ | Manual, hosting needs, limitations, handover checklist |",
      "| screenshots/ | Desktop and mobile previews |",
      "| INSTALLATION.md | Run it on a computer |",
      "| DEPLOYMENT.md | Put it online |",
      "| CUSTOMER_ADMIN_GUIDE.md | Sign in and use the admin area |",
      "| BACKUP_GUIDE.md | Protect your data |",
      "| QC_REPORT.md | What was tested, with actual results |",
    ),
    "INSTALLATION.md": lines(
      "# Installation",
      "",
      "Requirement: Node.js 24 or newer (free, https://nodejs.org). Internet access is needed once to download the open-source dependencies.",
      "",
      ...setup,
      "",
      "Open http://127.0.0.1:4321/ for the website and http://127.0.0.1:4321/admin to sign in. The password is typed when the account is created (at least 12 characters) and is never shown or stored in readable form.",
      "",
      "`npm test` checks the built pages and the server (run `npm run build` first). The tests use their own temporary database.",
      "",
      "## Account commands",
      "",
      "```",
      `${CLI} list-users`,
      `${CLI} set-password --email you@your-domain.example`,
      `${CLI} disable-user --email someone@your-domain.example`,
      "```",
    ),
    "DEPLOYMENT.md": lines(
      "# Deployment",
      "",
      "This website needs a computer that keeps a Node.js program running and keeps its disk: a VPS, a Node.js host with persistent storage, or Docker with a volume. **It does not work on static or serverless hosting.** Run only one copy of the server.",
      "",
      "1. Copy `website-source` to the server and run `npm ci`, `npm run build`, `npm run migrate`.",
      "2. Create the owner account (see INSTALLATION.md).",
      "3. Put an HTTPS reverse proxy in front (example: `deploy/nginx.conf`).",
      "4. Create `website-source/.env` with `PUBLIC_ORIGIN=https://your-domain` and, behind your own proxy, `TRUST_PROXY=1`.",
      "5. Run `npm start` under a service manager so that it restarts after a reboot.",
      "",
      "The server refuses to listen on a public network address without `PUBLIC_ORIGIN`, and refuses a public address without https. The website must be at the root of its domain, not in a sub-folder.",
      "",
      "Docker: `docker build -t website website-source`, then run it with `-e PUBLIC_ORIGIN=https://your-domain -v website-data:/app/data -p 127.0.0.1:4321:4321`. Create the account with `docker exec -it <container> npm run admin -- create-user --email ... --name ...`.",
      "",
      "The proxy and Docker files are templates: they have **not** been tested against a live server.",
      "",
      "Health check: `/healthz` answers `ok`. Update: back up first, replace the source, run `npm ci`, `npm run build`, `npm run migrate`, restart. Rollback: restore the previous source and the backup.",
    ),
    "CUSTOMER_ADMIN_GUIDE.md": lines(
      "# Using the admin area",
      "",
      "Open `/admin` on your website and sign in. Sign out when you use a shared computer.",
      "",
      "## Roles",
      "",
      ...roleTable,
      "",
      ...(has("enquiry-management") ? ["## Enquiries", "", `Open **Enquiries** to read messages from the contact form, call back, and mark them read or closed. Deleting is permanent. ${messages ? "Once a mail account is set up (see **Messages**), the business gets an email for each new one; look in the admin area regularly all the same." : "The website does **not** send you an email: look in the admin area regularly."}`, ""] : []),
      ...(has("appointment-requests")
        ? [
            "## Appointments",
            "",
            "Open **Appointments**. A new entry is only a request. Open it, call the person if needed, choose a date and time and press **Confirm appointment**, or **Decline** it. The website sends the visitor **nothing** by itself: use **Open WhatsApp with a confirmation message**, or call. **upcoming** lists confirmed appointments from today. The system does not block two appointments at the same time; it only warns. Do not write medical or other sensitive information anywhere in the admin area.",
            "",
          ]
        : []),
      ...(has("appointment-booking")
        ? [
            "## Appointment bookings",
            "",
            "**Booking times** (owner and manager): tick each service that can be booked and give its length and the free time needed after it; add each person who takes appointments, the services they do and their working times for each day (a break is the gap between the first and the second time); enter holidays and leave; choose whether staff confirm each booking or it is confirmed at once; set how much notice you need, how far ahead visitors may book, until when they may cancel online, and your cancellation policy. Saving changes the free times at once. If a holiday falls on appointments already booked, they are listed for you; nothing is cancelled by itself.",
            "",
            "**Bookings**: **waiting** shows what you still have to confirm. A new booking holds its time even before you confirm it. Open it to **Confirm**, **Decline**, **Cancel**, move it to another time or person, and after the day mark it **completed** or **Did not come**. **Calendar** shows a week or one day. **Add a booking** is for people who phone or walk in; you may book outside working hours, but never on top of another appointment.",
            "",
            `${messages ? "What is told to the visitor, and how, is described under **Messages** below; where a visitor asked for neither email nor WhatsApp, call them." : "The website sends the visitor **nothing** by itself: after confirming, moving or cancelling, use **Open WhatsApp with a message** or call."} The visitor gets a private link when booking; that link and the links sent by email show their appointment, and none can be looked up in the admin area. Do not write medical or other sensitive information anywhere in the admin area. Delete bookings you no longer need.`,
            "",
          ]
        : []),
      ...(has("class-seats")
        ? [
            "## Class seats",
            "",
            "**Class times** (owner and manager): list each class with its trainer, the weekdays it is held (or one single day), its start time, length and **number of seats**; enter days when classes are not held (a holiday may close one class or all); choose whether staff confirm each booking or it is confirmed at once; set how much notice you need, how far ahead visitors may book, how many seats one booking may take, until when they may cancel online, and your cancellation policy. Saving changes what visitors can book at once. If you lower the seats or stop a class on a day that is already booked, those bookings are listed for you; nothing is cancelled by itself.",
            "",
            "**Class bookings**: **waiting** shows what you still have to confirm. A booking holds its seats even before you confirm it. Open it to **Confirm**, **Decline**, **Cancel**, move it to another class or day if the seats fit there, and after the class mark it **completed** or **Did not come**. **Classes of a day** is the register: who is coming to each class and how many seats are taken. **Add a booking** is for people who phone or walk in; it never goes past the seats of the class.",
            "",
            `The visitor gets a private link when booking; that link${messages ? " and the messages sent by email or WhatsApp" : ""} show the booking, and none can be looked up in the admin area. ${payments ? "A class can ask for an advance for each seat; it is paid and held as described under Advance payments. " : ""}Bookings made by staff take no advance. Do not write health information anywhere in the admin area. Delete bookings you no longer need.`,
            "",
          ]
        : []),
      ...(has("table-bookings")
        ? [
            "## Table bookings",
            "",
            "**Table setup** (owner and manager): list each kind of table with how many guests sit at it and how many such tables you have; give the first and the latest time a party may arrive for each weekday (leave a day empty when you take no bookings); say how long a party keeps its table; enter days when you take no bookings; choose whether staff confirm each booking or it is confirmed at once; set how much notice you need, how far ahead visitors may book, the most guests one online booking may have (bigger parties are asked to call), until when they may cancel online, and your cancellation policy. Saving changes what visitors can book at once. If you remove a table or close a day that is already booked, those bookings are listed for you; nothing is cancelled by itself.",
            "",
            "**Table bookings**: **waiting** shows what you still have to confirm. A booking holds its table even before you confirm it. Open it to **Confirm**, **Decline**, **Cancel**, move it to another day, time or number of guests if a table is free then, and afterwards mark it **arrived** or **Did not come**. **Plan of a day** lists who is coming in the order of arrival, with their table and the guests expected. **Add a booking** is for people who phone or walk in; it never takes a table that is already held. A party gets the smallest free table that holds it; tables are never joined.",
            "",
            `The visitor gets a private link when booking; that link${messages ? " and the messages sent by email or WhatsApp" : ""} show the booking, and none can be looked up in the admin area. ${payments ? "You can ask for an advance for the booking, or for each guest, from a number of guests on; it is paid and held as described under Advance payments. " : ""}Bookings made by staff take no advance. Delete bookings you no longer need.`,
            "",
          ]
        : []),
      ...(has("online-store")
        ? [
            "## Online store",
            "",
            `**Store setup** (owner and manager): give each product you sell online a **price** in the website's own currency, with cents if you use them (leave the box empty for a product you do not sell online). A choice such as a size or a colour is listed under its product: give it its own price, or leave the box empty and it costs what the product costs. Say what delivery costs and from which order amount it is free, whether customers may **pay when the order arrives**, **collect from the shop and pay there**${payments ? " or **pay the whole amount online**" : ""}, the most pieces of one product in an order, and write how long delivery takes and your delivery and returns terms in your own words: they are shown at checkout and on the order page. Saving changes the website at once.`,
            "",
            "**Stock**: enter how many pieces of each product you have. Leave the box empty for a product you do not count: it can always be ordered, up to the most pieces per order. A size or colour listed under a product can have a count of its own; with an empty box it shares the count of the product. Every order takes its pieces off by itself, so nothing is sold twice; a cancelled order puts them back. A product with no pieces left shows **out of stock** on the website and cannot be put in a cart. Count again when new goods arrive.",
            "",
            "**Orders**: **open** shows new and packed orders. Open an order to see the customer, address and pieces, then **Mark as packed**, **Mark as sent** (with a courier and tracking number if you have them), and **Mark as delivered or collected**. **Cancel** gives the pieces back; for an order that was already sent, **Returned** cancels it and puts the pieces back in stock. An order the customer is still paying for is **waiting for payment**; it goes ahead by itself when the payment arrives and is given up if it does not.",
            "",
            `The customer gets a private link when ordering; that link${messages ? " and the messages sent by email or WhatsApp" : ""} show the order. A customer can cancel an order that is not yet packed; for anything else the shop cancels it. ${payments ? "An order paid online that you cancel is **not refunded by the website**: refund it in your Razorpay account and note it under Payments. " : ""}Delete orders you no longer need.`,
            "",
          ]
        : []),
      ...(has("room-bookings")
        ? [
            "## Room bookings",
            "",
            "**Room setup** (owner and manager): list each kind of room with how many guests it holds, how many such rooms you have and, if you wish, the price of one night (visitors then see the price of their stay); say whether staff confirm each booking or it is confirmed at once; set how many days of notice you need, how far ahead visitors may book, the fewest and most nights in one booking, until how many days before check-in a visitor may cancel online, your check-in and check-out times and your cancellation policy. Enter nights when you take no bookings, for all rooms or for one kind of room. Saving changes what visitors can book at once. If you remove a room or close nights that are already booked, those bookings are listed for you; nothing is cancelled by itself.",
            "",
            "**Room bookings**: **waiting** shows what you still have to confirm. A booking holds its room even before you confirm it. Open it to **Confirm**, **Decline**, **Cancel**, move it to other dates, a different number of guests or another kind of room if a room is free then, and afterwards mark it **stayed** or **Did not come**. **Rooms by day** shows who arrives, who is staying and who leaves on a day, and how many rooms of each kind are free that night. **Add a booking** is for people who phone or walk in; it never takes a room that is already held. A stay holds one room, from the night of check-in up to the morning of check-out; two stays can follow each other in the same room on the same day.",
            "",
            `The visitor gets a private link when booking; that link${messages ? " and the messages sent by email or WhatsApp" : ""} show the booking, and none can be looked up in the admin area. ${payments ? "A kind of room can ask for an advance, as an amount or as a percentage of the price of the stay; it is paid and held as described under Advance payments. " : ""}Bookings made by staff take no advance. Delete bookings you no longer need.`,
            "",
          ]
        : []),
      ...(messages
        ? [
            "## Messages",
            "",
            "A visitor gets an email only after giving an email address, and WhatsApp messages only after ticking the box for them. Under **Messages**, then **Message settings** (owner and manager), choose for each message **Email**, **WhatsApp**, both or neither, how many hours before an appointment the reminder goes, and where the business is told.",
            "",
            "**WhatsApp by hand (free, works at once):** waiting messages are listed under **Messages**. Press **Open WhatsApp**, check the text, press send in WhatsApp, then press **I have sent it**. Reminders appear there when their time comes, so look every day.",
            "",
            "**Email:** add these lines to `website-source/.env` on the server, with the values from the business's own mail account, then restart: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `MAIL_FROM`, and the sign-in in `SMTP_USER` and `SMTP_PASSWORD` (many providers want a separate app password). Then use **Send test email** and look in the spam folder too. For reliable delivery send from your own domain and set the SPF and DKIM records your mail provider gives you. Without `PUBLIC_ORIGIN` emails carry no private link.",
            "",
            "**Automatic WhatsApp (optional, Meta charges for delivered messages):** you need your own Meta business account with the WhatsApp Business Platform, a phone number registered there, a payment method, and each message template approved in the category Utility with the wording shown under **Message settings**. Put `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_TOKEN` into `.env` and restart. From then on WhatsApp messages are sent by the server. Check Meta's current prices and rules before you start. **sent** means WhatsApp accepted the message, not that it arrived.",
            "",
            "A message that fails is tried again several times, then shown as **failed** with the reason and a **Try again** button. Messages and reminders go only while the server is running. Keep the passwords and tokens only in `.env`; never send them to anybody.",
            "",
          ]
        : []),
      ...(payments
        ? [
            "## Advance payments",
            "",
            "A service can ask for an advance before its time is kept. Under **Booking times** (owner and manager) give a service its **price** and either an **advance in rupees** or a **percentage** of the price (not both), and choose how many minutes a time is held while the visitor pays. A service with no advance books as before. Until the account below is set up, no advance is asked for.",
            ...(has("room-bookings") ? ["", "A kind of room asks for an advance **as an amount** or **as a percentage** of the price of the whole stay (a percentage needs the price of one night): under **Room setup** fill in one of the two for that kind of room. A room is held while the visitor pays and given back if the advance is not paid in time."] : []),
            ...(has("table-bookings") ? ["", "Tables ask for an advance **for the booking** or **for each guest**, from a number of guests on: under **Table setup** give the amount in rupees. A table is held while the visitor pays and given back if the advance is not paid in time."] : []),
            ...(has("class-seats") ? ["", "A class asks for its advance **for each seat**: under **Class times** give the class a price and an advance in rupees or a percentage; two seats pay twice the advance. Seats are held while the visitor pays and given back if the advance is not paid in time."] : []),
            "",
            "**What the visitor sees:** after choosing a time the visitor goes to Razorpay's own page and pays there; this website never sees a card, bank or UPI detail. The time is held while they pay. It is confirmed (or, with staff approval, waits for staff) only when Razorpay itself confirms the payment; what the visitor's browser says is never trusted. If the advance is not paid in time the time is given back automatically, and nobody is sent a message about it.",
            "",
            "**Setting it up (the business's own account, never the developer's):** the business needs its own Razorpay account with its business details verified (KYC). Razorpay charges the business a fee on every successful payment; read Razorpay's current pricing page first. Start with **test keys** (`rzp_test_…`, no real money): put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` into `website-source/.env` on the server, set `PUBLIC_ORIGIN` to the website's `https://` address, and restart. The **Payments** screen then says *test mode*. Real money needs `rzp_live_…` keys and an `https://` address, and is switched on only after the customer and the developer have tried a test booking.",
            "",
            "**Optional notice from Razorpay:** in the Razorpay dashboard add a webhook to `<your address>/payments/razorpay/webhook` for the payment link events (paid, expired, cancelled), and put its secret into `RAZORPAY_WEBHOOK_SECRET`. A notice is only a reason for the website to ask Razorpay; without it every open payment is asked about once a minute, which also works.",
            "",
            "**Using Stripe instead of Razorpay** (the business's own Stripe account, for a website whose currency Razorpay cannot take): set `PAYMENT_GATEWAY=stripe`, `STRIPE_SECRET_KEY` (`sk_test_…` to try; `sk_live_…` only with an `https://` address), `PAYMENT_CURRENCY` (the website's currency, which the Stripe account must accept) and `PUBLIC_ORIGIN`, then restart. The visitor pays on Stripe's own Checkout page; it stays open at least 30 minutes, so the website closes it itself when the held time is over. Optional notice: in the Stripe dashboard add a webhook to `<your address>/payments/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`, and put its signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`; without it every open payment is asked about once a minute. Stripe charges the business a fee on every successful payment; read Stripe's current pricing first. Currencies without cents (such as the yen) are not supported. Refund in the Stripe dashboard.",
            "",
            "**Money for a booking that was cancelled:** the **Payments** screen lists these under *Needs a decision*, also when a payment arrived after the time had been given to somebody else. The website does not refund anything: refund in the Razorpay dashboard if the cancellation policy says so, then press **I have refunded it**, or **Keep it** if nothing is to be returned. Payment records are kept; they are not deleted automatically.",
            "",
            "Keep the key secret and the webhook secret only in `.env`; never send them to anybody, and change them in Razorpay if they were shown to someone.",
            "",
          ]
        : []),
      ...(has("food-requests")
        ? [
            "## Table and order requests",
            "",
            "Open **Tables and orders**. A new entry is only a request. Open it, call the person if needed, then confirm a date (and time) or **Decline** it. The website sends the visitor **nothing** by itself: use **Open WhatsApp with a confirmation message**, or call. **upcoming** lists what is confirmed from today. The page of one request shows what else is confirmed on that day; free seats and kitchen capacity are **not** counted. No payment is taken and no delivery address is stored.",
            "",
          ]
        : []),
      ...(has("admission-enquiries")
        ? [
            "## Admission enquiries",
            "",
            "Open **Admissions**. An enquiry reserves no seat for the visitor. Open it, call back, press the status that fits (**Contacted**, **Visit planned**, **Admitted**, **Closed**) and save a follow-up date and a short note. **Follow-up due** lists open enquiries whose date has arrived; look there every day, because the website sends no reminder. If the business gave a batch a number of seats, the list shows how many students are admitted and the website refuses to admit one more when the batch is full. Enquiries may concern children: write only what you need in notes, and delete enquiries you no longer need.",
            "",
          ]
        : []),
      ...(has("travel-requests")
        ? [
            "## Booking requests",
            "",
            "Open **Bookings**. A request is not a booking until you confirm it. Open it, check your own diary (the website does **not** count free rooms, seats or vehicles; it only lists other confirmed requests for the same days), confirm the dates or **Decline**, then call or use **Open WhatsApp with a confirmation message** and add the price and your terms. The website sends the visitor **nothing** by itself. Delete requests you no longer need.",
            "",
          ]
        : []),
      ...(has("site-visits")
        ? [
            "## Site visit requests",
            "",
            "Open **Site visits**. A request is not a fixed visit until you confirm it. Open it, call the person, choose date and time and press **Confirm visit**, or **Decline** it; then use **Open WhatsApp with a confirmation message** or call. The website sends the visitor **nothing** by itself. The private note is for your team only. When something is sold or rented, open **Content**, then **Properties and projects**, and change its status: it is then marked on the website and can no longer be asked about. Delete requests you no longer need.",
            "",
          ]
        : []),
      ...(has("product-enquiries")
        ? [
            "## Product enquiries",
            "",
            "Open **Product enquiries**. An enquiry orders and reserves nothing. Open it, call the person or use **Open WhatsApp with a reply started** and write price and availability yourself, then press **Mark as replied**, **Waiting for stock**, **Mark as completed** or **Close**. The website sends the visitor **nothing** by itself and counts no stock. The private note is for your team only. When a product runs out, open **Content**, then **Products**, and set its availability to **Out of stock**. Delete enquiries you no longer need.",
            "",
          ]
        : []),
      ...(has("invoicing")
        ? [
            "## Invoices",
            "",
            "Open **Invoice settings** first (the owner only) and type what is true for the business: the name of the tax (for example GST or VAT), the business's own tax number, the start of the invoice number, the usual tax percentage, the days to pay and how to pay (for example bank details). The website knows no country's tax rules and checks no tax number: ask your accountant what an invoice must show in your country.",
            "",
            "Open **Invoices** and press **New invoice**: the customer's name and address, the lines (what, how many, the price of one without tax and the tax percentage) and the language it is printed in. **Save draft**, check it, then press **Issue invoice**: it gets the next number, keeps the business details as they are today and can no longer be changed. Open **the printable invoice** and use the browser's print command (Ctrl+P) to print it or choose Save as PDF, then send it yourself. Press **Mark as paid** with the date when the money arrives. A wrong invoice is **cancelled** with a reason and a new one is written: its number is never used again. A draft that is no longer needed can be deleted.",
            "",
            "Tax is worked out for each line and rounded to the smallest coin, and the invoice shows the tax for each percentage used. Prices are either without tax (the tax is added) or with tax inside (the tax is taken out of them): choose in the settings and on each invoice. A line with a minus sign in the price is a discount. Currencies without decimals (such as the yen) are not handled. Owners and managers see invoices; only the owner changes the settings.",
            ...(has("online-store") ? ["", "On an order of the online store press **Write an invoice for this order**: the items, the delivery charge and the discount become the lines of a draft invoice with the customer's name and address. Check it, correct it if needed and issue it like any other invoice. An order has one live invoice; if it is cancelled, a new one can be written."] : []),
            "",
          ]
        : []),
      ...(has("consultation-requests")
        ? [
            "## Consultation requests",
            "",
            "Open **Consultations**. A request is not an appointment until you confirm it. Open it, call the person, choose date and time and press **Confirm consultation**, or **Decline** it. **Open WhatsApp with a confirmation message** prepares a text that also names the documents listed for the service: check it, add the place or meeting link and send it yourself. The website sends the visitor **nothing** by itself, gives no advice and takes no payment. The private note is for your team only. To change a service's document list, open **Content**, then **Services**. Delete requests you no longer need.",
            "",
          ]
        : []),
      ...(has("service-requests")
        ? [
            "## Service requests",
            "",
            "Open **Service requests**. A request fixes nothing until you do. Open it, call the person, choose the day and time (and, if you like, who will go) and press **Fix the day**, or **Decline** it. Then use **Open WhatsApp with a confirmation message** or call, and agree your charges yourself. While the work goes on, press **Work started**, **Waiting (parts or customer)** or **Mark as done**. **today** and **upcoming** list the fixed work. The website sends the visitor **nothing** by itself and the customer cannot see the status. The private note and the name of the person going are for your team only. Addresses are personal data: delete requests you no longer need. To change the areas you list, open **Content**, then **Areas served**.",
            "",
          ]
        : []),
      ...(has("event-enquiries")
        ? [
            "## Events and projects",
            "",
            "Open **Events and projects**. An enquiry books nothing. Open it, call the person or use **Open WhatsApp with a reply started**, then choose the day (and last day) and press **Hold the date** or **Mark as booked**. The page lists what else is held or booked on those days; it warns but does not stop you. **upcoming** lists held and booked work from today. **Release the date** gives held days up; **Mark as completed**, **Cancel** and **Close** finish an enquiry. The website sends the visitor **nothing** by itself, takes no deposit and makes no contract or invoice. Visitors cannot see which days are taken. The private note is for your team only. To change the work shown on the website, open **Content**, then **Work and projects**. Delete enquiries you no longer need.",
            "",
          ]
        : []),
      ...(has("content-editing")
        ? [
            "## Changing text",
            "",
            "Open **Content**, choose a part, change it and press **Save and publish**. The website changes at once. **Earlier versions** brings back a previous state. **Use the file version** returns one part to the delivered text.",
            "",
            "Your changes are stored in the database, on top of `website-source/content/site.json`; that file is not rewritten. A developer can write the current content to a new file with:",
            "",
            "```",
            `${CLI} export-content --to content/current.json`,
            "```",
            "",
            "Pictures, page layout and colours cannot be changed in the admin area; the words on the pages can.",
          ]
        : []),
    ),
    "BACKUP_GUIDE.md": lines(
      "# Backup and recovery",
      "",
      "- Keep this delivery ZIP in two separate places.",
      "- Your data (accounts, enquiries, edits) is in the database file (default `website-source/data/site.db`). It contains personal data: protect backups.",
      "- Make a consistent copy at any time, also while the server runs: `npm run backup` (writes into `website-source/backups/`). Copy it to another place, regularly.",
      "- Do not copy the database file by hand while the server is running.",
      "- To restore: stop the server, then run `npm run restore -- --from backups/<file>.db` (the database it replaces is kept in `backups/` as `before-restore-...db`), then `npm run migrate`, then start the server. It refuses a file that is not a healthy backup of this website. Keep the `.sha256` file beside each backup: with it, a damaged copy is refused.",
      "- Also keep `website-source/content`, `website-source/custom` and `website-source/public`.",
    ),
    "FEATURE_LIST.md": lines("# Features", "", ...features, "", "## Components included", "", ...components.map((c) => `- ${c}`), "", "## Server modules", "", ...modules.map((m) => `- ${m.id} ${m.version}`)),
    ".env.example": env,
    "website-source/.env.example": env,
    "database/README.md": lines(
      "# Database",
      "",
      "SQLite, one file, created by `npm run migrate`. The numbered files in `migrations/` are copies of the ones the server applies from `website-source/src/kit/server`. No data and no demonstration data are included.",
      "",
      "| Module | Tables |",
      "|---|---|",
      "| core | schema_migrations, rate_limits |",
      ...modules.map((m) => `| ${m.id} | ${m.tables.join(", ")} |`),
      "",
      "Never edit a migration that has been applied; add a new numbered file.",
    ),
    "tests/README.md": lines("The automated tests live in `website-source/tests` and beside each server module. Run them with `npm run build` followed by `npm test` inside `website-source`."),
    "documentation/FEATURE_SUMMARY.md": lines(`# ${name}`, "", ...features),
    "documentation/HOSTING_REQUIREMENTS.md": lines(
      "# Hosting requirements",
      "",
      "- Node.js 24 or newer on the server, one running instance.",
      "- A persistent local disk for the database (not network storage).",
      "- HTTPS with a reverse proxy; about 200 MB of memory is expected for a small website (not load tested).",
      "- Not suitable: static hosting, serverless functions.",
      ...(messages ? ["- For email the server must be allowed to reach the mail server (usually port 587 or 465); for automatic WhatsApp, graph.facebook.com over HTTPS. Some hosts block mail ports."] : []),
      ...(payments ? ["- For advance payments the server must reach api.razorpay.com (or api.stripe.com, when Stripe is used) over HTTPS, and the payment service must reach the website's `https://` address (the visitor returns there; an optional notice arrives at `/payments/razorpay/webhook`)."] : []),
    ),
    "documentation/KNOWN_LIMITATIONS.md": lines(
      "# Known limitations",
      "",
      ...(has("appointment-requests") ? ["- Appointments are requests confirmed by staff: no fixed time slots, doctor calendars, holiday list, automatic confirmation or reminders."] : []),
      ...(messages ? ["- Visitors get messages only about bookings and orders they made on the website; for enquiries and requests only the business is told. No SMS or marketing messages, no delivery or reading receipts, and replies are not collected by the website. Email addresses and phone numbers are not verified. WhatsApp templates exist for English and Hindi wording and must be approved by WhatsApp."] : []),
      ...(has("appointment-booking") ? [`- Appointment booking: no ${messages ? "SMS," : "automatic SMS, WhatsApp or email, reminders,"} ${payments ? "refunds or deposits kept by the website, other payment services," : "payment or deposit,"} group or repeating appointments, waiting list or calendar connection (such as Google Calendar). The phone number is not verified, so a made-up booking is possible; limits per number and per network only slow this down. A visitor can cancel but not move an appointment online. Only services can be booked, not packages. All times are the business's own clock; in a time zone with daylight saving, check the days the clocks change.`] : []),
      ...(has("table-bookings") ? [`- Table bookings: ${payments ? "an advance is asked for the booking or for each guest but refunds are made by hand," : "no payment or deposit,"} no waiting list, table layout, joining of tables, repeating bookings or calendar connection. A party gets the smallest free table that holds it; the kitchen, the waiters and the real seating are not checked. The phone number is not verified, so a made-up booking is possible; limits per number and per network only slow this down. A visitor can cancel but not move a booking online. All times are the business's own clock.`] : []),
      ...(has("room-bookings") ? [`- Room bookings: ${payments ? "an advance is asked for a stay but refunds are made by hand," : "no payment or deposit,"} no waiting list, channel manager or connection to booking websites, calendar connection, rate plans, seasonal or weekend prices, taxes or extra charges, meals, extra beds, joining of rooms or repeating bookings. One booking holds one room: a party that needs several rooms makes one booking for each. The price shown is the price of a night times the nights; the bill is made by the hotel. A room is kept by its number among its kind, the housekeeping and the real room are not checked. The phone number is not verified, so a made-up booking is possible; limits per number and per network only slow this down. A visitor can cancel but not move a booking online. All dates are the business's own calendar.`] : []),
      ...(has("online-store") ? [`- Online store: discount codes only as one code per order taking money off the goods (no codes for one product or category, no automatic offers, no free-delivery codes; the uses of a code are kept under its name, so removing a code and adding the same name again carries on its count), no GST invoices or receipts, a different photograph for each choice, delivery by distance or weight, courier booking or live tracking, customer accounts or saved addresses, wishlist, reviews, partial payment${payments ? ", and no refunds by the website (refund in Razorpay)" : ", and no online payment"}. Prices are whole rupees and include any tax; the business makes its own bills. A flat delivery charge applies to every address; the PIN code is not checked against the places you deliver to. The phone number is not verified, so a made-up order is possible; limits per number and per network only slow this down. A visitor can cancel an order that is not packed but cannot change it. Orders taken by phone are not entered by staff.`] : []),
      ...(has("class-seats") ? [`- Class seats: ${payments ? "an advance is asked per seat but refunds are made by hand," : "no payment or deposit,"} no waiting list, passes or memberships, repeating bookings, trainer calendars or calendar connection. Seats are counted per class and day only; the room and the trainer are not checked. The phone number is not verified, so a made-up booking is possible; limits per number and per network only slow this down. A visitor can cancel but not move a booking online. All times are the business's own clock.`] : []),
      ...(has("food-requests") ? ["- Tables and orders are requests confirmed by staff: no seat or stock count, shopping cart, delivery address, order tracking or automatic confirmation."] : []),
      ...(has("travel-requests") ? ["- Booking requests only: no live availability, room, seat or vehicle inventory, fare or tariff calculation, channel manager, identity documents, cancellations by the visitor or reminders."] : []),
      ...(has("site-visits") ? ["- Site visits are requests confirmed by staff: no fixed slots, automatic confirmation, reminders, map, price search, booking amount, loan calculator or listing upload by outsiders. One picture per property."] : []),
      ...(has("product-enquiries") ? [has("online-store") ? "- Product enquiries are questions answered by staff; products are ordered through the online store (see below). One picture per product." : "- Product enquiries only: no shopping cart, order, reservation, stock count, delivery, delivery address, invoice or order tracking. Prices and availability are what the business types. One picture per product."] : []),
      ...(has("invoicing") ? ["- Invoices are written and printed by staff only: nothing is sent to the customer, there is no online payment link, no credit notes and no connection to a tax office or e-invoicing portal"] : []),
      ...(has("custom-forms") ? ["- The questions of a form are fixed in the website's configuration: the owner cannot change them in the admin area (ask the agency, which generates the website again). No file upload, no question that depends on another answer, no payment or time booking, and nothing is sent to the visitor by email"] : []),
      ...(has("reviews") ? ["- Reviews are only what visitors wrote: none are added by the agency, the words cannot be edited (show as written or hide), and no star rating is sent to search engines. No replies by the business, photos, verified purchases or review reminders. Reviews are not checked against real customers, so the business must read them before approving."] : []),
      ...(has("membership") ? ["- Membership is a list for staff only: members have no sign-in, nothing is shown on the website, no payment is taken, a plan is not tied to a price and nothing is sent by itself. The list holds names and phone numbers: keep notes short and delete members who left."] : []),
      ...(has("quotations") ? ["- Quotations are written by staff only and the figures are the ones typed: nothing is sent by the website, no stock or time is held and no price is worked out by the engine. The seller details and the tax wording come from the invoice settings and must be confirmed by the customer."] : []),
      ...(has("consultation-requests") ? ["- Consultations are requests confirmed by staff: no fixed slots, staff calendars, automatic confirmation, reminders, fees or payment, document upload, client accounts or case files. The documents listed are what the business types."] : []),
      ...(has("event-enquiries") ? ["- Event and project enquiries only: no availability calendar for visitors, automatic booking, reminders, quotation, contract, invoice, deposit or payment, file upload, client galleries or downloads. Held and booked days that overlap are listed, not blocked."] : []),
      ...(has("service-requests") ? ["- Service requests are followed by staff only: no customer-side status, automatic confirmation or reminders, staff app or sign-off, price estimate, invoice, payment, map, route planning, shipment tracking or photo upload. Listed areas are not checked against the address."] : []),
      ...(has("admission-enquiries") ? ["- Admission enquiries only: no application form, document upload, fee management, student accounts or reminders; seats are only counted for batches that have a limit."] : []),
      has("appointment-requests") || has("appointment-booking") || has("class-seats") || has("table-bookings") || has("room-bookings") || has("online-store") || has("food-requests") || has("admission-enquiries") || has("travel-requests") || has("site-visits") || has("product-enquiries") || has("consultation-requests") || has("service-requests") || has("event-enquiries") ? (payments ? "- Online payment works only after the business connects its own Razorpay or Stripe account." : "- No online payment.") : "- No online booking, shopping cart or payments.",
      messages ? "- The business is told about new requests only when a mail account (or WhatsApp) is set up and the server is running; look in the admin area regularly." : "- No email or message notification when something arrives; look in the admin area regularly.",
      messages ? "- A forgotten password can be reset by email only when a mail account and the public address are set up; otherwise an owner sets a new one in the admin area or with a command on the server." : "- No password reset by email; an owner sets a new password in the admin area or with a command on the server.",
      "- Pictures, page layout and design cannot be edited in the admin area (the words on the pages can). The admin area is in English, Hindi, Spanish or French; the Hindi, Spanish and French wording was not proof-read by a native speaker.",
      "- SQLite database, one server instance. PostgreSQL is not supported yet.",
      "- What visitors send is personal data: have the privacy notice page checked and delete what you no longer need. Nothing is deleted automatically unless `KEEP_REQUESTS_MONTHS` is set. No page with general terms and conditions is included.",
      "- Tested with Node.js 26 on Windows; other versions and operating systems, the proxy file and the Dockerfile were not tested.",
      "- The security design has automated tests but no independent security audit.",
      ...(site.locales.list.includes("hi") ? ["- Built-in Hindi labels should be proof-read by a Hindi speaker before launch."] : []),
    ),
    "documentation/HANDOVER_CHECKLIST.md": lines(
      "# Handover checklist",
      "",
      "- [ ] Business name, phone, email, address and hours confirmed by the customer",
      "- [ ] All text and prices approved",
      "- [ ] Image usage rights confirmed",
      "- [ ] Domain and server in the customer's own account",
      "- [ ] PUBLIC_ORIGIN set and HTTPS working",
      "- [ ] Owner account created by the customer with their own password",
      "- [ ] Test enquiry sent and seen in the admin area",
      ...(has("appointment-requests") ? ["- [ ] Test appointment requested and confirmed; staff know that confirmations are not sent automatically", clinic ? "- [ ] Doctors' qualifications, registration numbers and timings confirmed by the customer" : "- [ ] Staff names, timings, services, prices, plans and class times confirmed by the customer"] : []),
      ...(has("appointment-booking") ? ["- [ ] Working times, holidays, service lengths and the cancellation policy confirmed by the customer", `- [ ] Test appointment booked on a phone, confirmed, and cancelled through its private link${messages ? "" : "; staff know that nothing is sent automatically"}`, clinic ? "- [ ] Doctors' qualifications, registration numbers and timings confirmed by the customer" : "- [ ] Staff names, services, prices and plans confirmed by the customer"] : []),
      ...(has("room-bookings") ? ["- [ ] Kinds of room, guests per room, how many of each, prices, check-in and check-out times, nights and notice rules and the cancellation policy confirmed by the customer", `- [ ] Test room booked on a phone, confirmed, and cancelled through the private link${messages ? "" : "; staff know that nothing is sent automatically"}`] : []),
      ...(has("table-bookings") ? ["- [ ] Kinds of table, seats, how many of each, booking times, length of a stay and the cancellation policy confirmed by the customer", `- [ ] Test table booked on a phone, confirmed, and cancelled through the private link${messages ? "" : "; staff know that nothing is sent automatically"}`] : []),
      ...(has("class-seats") ? ["- [ ] Class names, trainers, days, times, number of seats and the cancellation policy confirmed by the customer", `- [ ] Test seats booked on a phone, confirmed, and cancelled through the private link${messages ? "" : "; staff know that nothing is sent automatically"}`] : []),
      ...(payments ? ["- [ ] Advance amounts agreed with the customer; the customer's own Razorpay account verified; a test booking paid with test keys, then a real small payment tried only with the customer's approval", "- [ ] Razorpay fees and the refund rule explained to the customer; staff know the Payments screen and where to refund", "- [ ] The privacy notice and terms mention the online advance payment and Razorpay"] : []),
      ...(messages ? ["- [ ] Message choices and reminder time agreed with the customer; staff know where waiting WhatsApp messages are", "- [ ] If email is used: the customer entered the mail sign-in on the server, the test email arrived (also checked in spam)", "- [ ] If automatic WhatsApp is used: the customer's own Meta account, payment method and approved templates; one real message received on a phone", "- [ ] The privacy notice mentions messages by email and WhatsApp"] : []),
      ...(has("food-requests") ? ["- [ ] Test table or order request sent and confirmed; staff know that confirmations are not sent automatically"] : []),
      ...(site.content.menu.length ? ["- [ ] Dish names, prices and veg / non-veg / egg marks confirmed by the customer; FSSAI licence number shown where required"] : []),
      ...(has("admission-enquiries") ? ["- [ ] Test admission enquiry sent and followed up; course names, fees, batch dates, results and affiliations confirmed by the customer"] : []),
      ...(has("online-store") ? ["- [ ] Products for sale, prices, delivery charge, ways to pay and collect, and the delivery and returns terms confirmed by the customer; the stock counted", `- [ ] Test order placed with a phone, packed, sent and delivered${payments ? "; the online payment tried with the customer's own Razorpay test keys before going live" : ""}`] : []),
      ...(has("custom-forms") ? ["- [ ] Every form of the business's own: test answer sent, seen in the admin area and downloaded; questions, options and thank-you wording confirmed by the customer"] : []),
      ...(has("reviews") ? ["- [ ] Test review written on /reviews, approved in the admin area and seen on the page, then hidden again; the wording of the consent tick confirmed by the customer"] : []),
      ...(has("membership") ? ["- [ ] Test member added, renewed and found by search; the date of today and the time zone confirmed by the customer"] : []),
      ...(has("quotations") ? ["- [ ] Test quotation written, issued, printed, accepted and turned into a draft invoice; the invoice settings (legal name, tax number, wording) confirmed by the customer"] : []),
      ...(has("invoicing") ? ["- [ ] Invoice settings (tax name and number, number prefix, payment words) confirmed by the customer and their accountant; a test invoice issued, printed or saved as PDF, and cancelled"] : []),
      ...(has("travel-requests") ? ["- [ ] Test booking request sent and confirmed; room, package or car names, rates, inclusions and cancellation terms confirmed by the customer"] : []),
      ...(has("site-visits") ? ["- [ ] Test site visit requested and confirmed"] : []),
      ...(has("product-enquiries") ? ["- [ ] Test product enquiry sent and answered; product names, prices, availability, choices, return and warranty terms and the right to show the pictures confirmed by the customer"] : []),
      ...(has("consultation-requests") ? ["- [ ] Test consultation requested and confirmed; services, fees, qualifications and every listed document confirmed by the customer; the form and wording allowed under their professional rules"] : []),
      ...(has("event-enquiries") ? ["- [ ] Test enquiry sent and booked; packages, prices, deposit and cancellation terms confirmed by the customer"] : []),
      ...(site.content.works.length || site.content.gallery.length ? ["- [ ] The right to publish every picture and video confirmed, with permission from the people shown"] : []),
      ...(has("service-requests") ? ["- [ ] Test service request sent, fixed for a day and followed to done; services, rates, areas served, licences and warranty terms confirmed by the customer"] : []),
      ...(site.content.properties.length ? ["- [ ] Every property or project confirmed by the customer: price, area and how it is measured, status, registration (such as RERA) number and the right to show its pictures"] : []),
      "- [ ] Automatic restart and regular off-server backups set up; one restore tried",
      "- [ ] Privacy notice published; legal / professional compliance reviewed",
      "- [ ] Pages checked on a real phone",
    ),
  };
}
