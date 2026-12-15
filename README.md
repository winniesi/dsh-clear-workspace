# dsh-clear-workspace

A DeepSeek Harness Web plugin that adds one archive button to every Workspace
header in the sidebar, immediately left of that header's **…** actions menu.
The button's tooltip reads **Archive older conversations, keeping the latest 10**.

Pressing it asks for confirmation and archives that Workspace's conversations
except the latest **10**. It only archives — DSH has no session deletion, so
nothing is removed from disk. Archived conversations leave the sidebar by
default; the notice that follows offers **Undo**, and View options → **All
conversations (show archived)** keeps them recoverable later.

## What it keeps

- The 10 conversations with the most recent prompt or steer activity.
- Pinned conversations, always — a pin is an explicit "keep this".
- Conversations with running work (a live turn, subagents, background jobs),
  because the Host refuses a plain archive for them.

The confirmation also warns when the conversation you have open is among those
to be archived: archiving it releases the main view.

Subagent conversations, **side conversations** (hidden from the sidebar in
DSH 0.3), blank New Session rows and already-archived conversations are never
counted.

## Compatibility

- Requires **DSH `0.3.x`** (`engines.dsh: ^0.3.0-rc.2`); built and tested against
  `0.3.0-rc.2`. Releases up to `1.0.0` targeted DSH `0.2.x` and are refused by
  DSH 0.3.x.
- Uses React 19 and `react-dom` from the shared browser module table; it ships
  no copy of either.
- Hand-written tooltip, dialog and notice use the host theme tokens; it imports
  no Harness Client package.

## Install

The repository root is the bundle.

```sh
dsh plugin add github:winniesi/dsh-clear-workspace
```

To install from a local checkout instead, pass that directory:

```sh
dsh plugin add /path/to/dsh-clear-workspace
```

or in the Web app: Settings → Plugins → **Add plugin** → pick the directory.
The plugin activates without a restart and affects every session in the profile.
Reload the page after installing so the browser half loads.

## Use

1. Hover a Workspace header in the sidebar. The archive-box button appears left
   of the **…** menu.
2. Press it. The confirmation says that it only archives, how many conversations
   will be archived, how many stay, and how many pinned/running conversations
   are kept.
3. Confirm. A notice reports the result and offers **Undo** for 6 seconds.

## Behaviour and limits

- Archiving calls the same Workspace controller operation as a row's own archive
  action, so an open conversation's main view is released when it is archived.
  Nothing is deleted; the Host has no Session deletion.
- The button appears only on real Workspaces, not on the **Ungrouped** bucket.
  It needs that header's **…** menu to be rendered, since it is anchored to it.
- Conversations are ordered by last user prompt or steer time, the same recency
  the sidebar's **Last updated** sort uses.
- The button is a page-local affordance: it runs in the browser and does not
  add a model-facing tool. If the Host refuses an individual archive (running
  work, permissions), the notice reports the failed count instead of stopping
  the rest.
- The retention count is the `KEEP` constant in `client.js`; a Host-plugin
  `Config` cannot reach a browser bundle, so there is no setting row.

## Files

- `index.js` — Host half (no behavior; the Loader row must resolve).
- `client.js` — browser half: the header seats, confirmation, notice and the
  archive calls.
- `cordis.patch.yml` — the bundle's Loader insert.
- `locale/en.json`, `locale/zh.json` — Plugin Manager title and description.
- `icon.svg` — plugin icon.
