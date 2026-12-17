---
title: "Video generation with Higgsfield: 10-second clips and cost control"
date: "[ЗАПОЛНИТЬ]"
lang: en
summary: How scenes become video and how we keep every order within budget.
draft: true
---
Once the script is approved, production begins. Frames and video for KADR are generated with Higgsfield.

**Scene by scene.** Each scene of the film is a 10-second clip. First, a frame is created from the scene prompt and the characters' photos. A person picks the best option, and the video is made from the chosen frame. This keeps the characters looking like themselves and the scenes true to the script.

Generation runs asynchronously: the server submits a job, remembers its ID and collects the result when it is ready. Finished files are saved to our storage right away so that nothing gets lost.

**Cost control on every order.** Video generation costs money, so we keep an eye on it from the start:

- The AI scriptwriter does not launch paid generations itself. It proposes them, and a person launches them with a click.
- The cost of each generation is recorded in the order.
- Each order has a spending limit. Once it is reached, new generations stop until the administrator decides.
- The order card shows a cost summary: the AI scriptwriter and video generation separately.

This matters beyond the budget. The cost summary shows the real cost of each film — the basis of KADR's unit economics.

For now, the final edit is done by a person who assembles the best takes into the finished film.
