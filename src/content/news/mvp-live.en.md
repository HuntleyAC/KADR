---
title: "MVP in production: the order wizard, Kaspi payments, admin panel and Telegram"
date: "[ЗАПОЛНИТЬ]"
lang: en
summary: The first working version of KADR — what the site can do and how the order journey works.
draft: true
---
The first version of KADR is live in production. Here is what it includes.

**An 8-step order wizard.** The client goes through the steps one by one, and the draft is saved at each step:

1. Occasion — birthday, anniversary, wedding, family or other.
2. Story — guiding questions and a free-form field.
3. Characters — name, role and photos.
4. Film style.
5. Length — 30, 60 or 120 seconds.
6. Voiceover — none, Russian or Kazakh — and on-screen text.
7. Contact details.
8. Consent to processing of photos and personal data.

**Payment via Kaspi.** After placing the order the client sees the amount and the transfer details. The administrator confirms the payment in the admin panel — the simplest option for launch, with no card acquiring needed.

**Admin panel.** A list of orders filtered by status, an order card with all the data, payment confirmation, and reference tables for styles and prices. The order status changes only on the server, and every transition is logged.

**Telegram notifications.** The administrator learns about each new order right away: the number, the order parameters and the client's contact, so they can get in touch about payment. The story, characters and photos are not sent to Telegram — the administrator views them in the admin panel.

Next comes the reason it all exists: the AI scriptwriter and film generation.
