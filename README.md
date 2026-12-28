# TagReviewer

[![Check](https://github.com/evolite/tagreviewer/actions/workflows/check.yml/badge.svg)](https://github.com/evolite/tagreviewer/actions/workflows/check.yml) [![Dependabot enabled](https://img.shields.io/badge/Dependabot-enabled-brightgreen?logo=dependabot)](https://github.com/evolite/tagreviewer/blob/HEAD/.github/dependabot.yml) [![License](https://img.shields.io/github/license/evolite/tagreviewer)](https://github.com/evolite/tagreviewer/blob/main/LICENSE)

A [Stash](https://github.com/stashapp/stash) plugin that asks about the tags that look wrong, one at a time: the video or
picture in the middle, **No** on the left, **Yes** on the right.

Two modes, switched at the top:

- **Wrong tags** ("Is this *tag*?"): **No** takes the tag off, **Yes** keeps it.
- **Missing tags** ("Should this have *tag*?"): your 50 most used tags, where something looks like it lacks one. **Yes** adds it, **No** leaves it off. Needs StashNet 0.41 or later.

- **Undo** takes your last answer back, and an answered question isn't asked again.
- **Delete** removes the scene or picture itself, after asking as Stash's own Delete dialog does. This can't be undone.
- Keys: ← No, → Yes, ↓ Skip, Z Undo.

Open it from **Settings → Tools → TagReviewer** and press **Check tags**.

Needs [StashNet](https://github.com/evolite/stashnet) 0.40 or later with Visual search on: it finds the doubtful tags
([how](https://evolite.github.io/stashnet/developers/plugin-api/#doubts)). Many of them turn out to be right, and only
tags on 30 or more scenes and pictures are checked.

## Developing

`tagreviewer.js` is built from `tagreviewer/page/`, and the tool-page parts come from StashNet's kit (see
`.github/workflows/check.yml` for the commands).
