---
title: "December 2026: a specification in 7 phases"
date: "[ЗАПОЛНИТЬ]"
lang: en
summary: How KADR started — with a document that split the product into seven consecutive phases.
draft: true
---
In December 2026 we started KADR not with code but with a technical specification. It describes what we are building, on which stack, who plays which role and in what order everything is done.

The key decision was to split the work into seven phases. Each phase ends with a check and a clear result, and only then does the next one begin:

- **Phase 0.** Infrastructure: the project, the database, deploying an empty site.
- **Phase 1.** Database schema, access rights, email sign-in and the admin role.
- **Phase 2.** The order wizard and the order page.
- **Phase 3.** Admin panel: orders, payment confirmation, reference tables.
- **Phase 4.** The AI scriptwriter in the order card and the scene editor.
- **Phase 5.** Generating frames and video.
- **Phase 6.** Delivering the finished film to the client.

This order keeps us focused. First comes a solid foundation: access rights are covered by tests, and a client sees only their own orders. Then the client journey. And only after that, the most expensive and complex part: AI generation.

Security rules were written into the specification from day one: secret keys never end up in the code, and all requests to AI services go through the server only.

We are building the MVP as a semi-automatic system: the client side runs on its own, while film production goes through the admin panel under human control. This way we keep quality high while we learn to make films faster.
