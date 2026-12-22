# TagReviewer

A [Stash](https://github.com/stashapp/stash) plugin that asks about the tags that look wrong, one at a time: the video or
picture in the middle, **No** on the left, **Yes** on the right.

- **No** takes the tag off the item. **Undo** puts it back.
- **Yes** keeps it, and it isn't asked about again.
- **Delete** removes the scene or picture itself, after asking as Stash's own Delete dialog does. This can't be undone.
- Keys: ← No, → Yes, ↓ Skip, Z Undo.

Open it from **Settings → Tools → TagReviewer** and press **Check tags**.

Needs [StashNet](https://github.com/evolite/stashnet) 0.40 or later with Visual search on: it finds the doubtful tags
([how](https://evolite.github.io/stashnet/developers/plugin-api/#doubts)). Many of them turn out to be right, and only
tags on 30 or more scenes and pictures are checked.

## Developing

`tagreviewer.js` is built from `tagreviewer/page/`, and the tool-page parts come from StashNet's kit (see
`.github/workflows/check.yml` for the commands).
