---
title: "An AI scriptwriter on Claude: how a story becomes scenes"
date: "[ЗАПОЛНИТЬ]"
lang: en
summary: How Claude writes a script from the client's story and why the script is approved before generation.
draft: true
---
At the heart of KADR is the AI scriptwriter. The role is played by Claude, a model by Anthropic. It works in the order card in the admin panel: it sees the client's story, the characters' photos, the chosen style and the film length.

**From story to scenes.** A film is split into 10-second scenes: a one-minute film has six. For each scene Claude prepares separate fields:

- a description of the scene;
- a prompt for image generation;
- the voiceover text;
- the on-screen text;
- which characters are in the frame.

Voiceover and captions are always stored separately from the prompt: this makes them easier to edit and keeps them apart from the picture description. From the photos, Claude describes the characters' appearance the same way in every scene — this is what keeps them recognisable.

**The scriptwriter's rules.** Claude does not invent facts that are not in the client's story. If something is missing, it asks. Scenes can be edited by hand or with a chat message — Claude rewrites them based on the comment.

**Why the script is approved before generation.** Video generation is the most expensive part of production. If the story changed afterwards, everything would have to be redone. So the AI scriptwriter writes scenes based on your story, and before generation we send you the script on Telegram or WhatsApp — changes before production are free.

This way the client is sure the film tells exactly their story, and we are sure we are making what is needed.
