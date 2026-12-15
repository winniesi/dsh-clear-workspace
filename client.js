/**
 * dsh-clear-workspace browser half.
 *
 * Adds a "Clean up conversations" button to every real Workspace header in the
 * sidebar, immediately left of that header's "..." actions menu. Pressing it
 * confirms, then archives every conversation in that Workspace except the
 * latest ten; a success notice offers undo.
 *
 * Why it is built this way:
 *
 * - **Archive, not delete.** The Host exposes no Session deletion; archiving is
 *   the product's own way to take a conversation out of the sidebar. It is
 *   reversible (undo, or View options → All conversations), and it goes through
 *   `uiWorkspace.archiveSession`, the same path as a row's own archive button,
 *   so the main view is released when the open conversation is archived.
 * - **Same membership rule as the sidebar.** A Workspace's conversations are
 *   its `sessionIds`, read from the live Workspace snapshot; subagent children,
 *   side conversations (hidden from the sidebar since DSH 0.3.0), blanks and
 *   archived sessions are never counted. Pinned and running
 *   conversations are kept: a pin is an explicit "keep this", and archiving
 *   running work would need the Host's stop-and-archive refusal path.
 * - **The header has no slot, so the button is placed into it.** ui-workspace
 *   renders a Workspace header's actions inline, with no list seat. A
 *   `shell.overlay` entry (always mounted) watches the sidebar and keeps one
 *   host element just before each header's "..." trigger; the button itself is
 *   a React portal into that element, so it lives in this plugin's tree and
 *   keeps its state while the sidebar re-renders.
 * - **Stable hooks only.** Headers are found by `data-row-key="workspace:<id>"`
 *   and each "..." trigger by `data-context-menu-trigger` — never by a generated
 *   class name or a translated label. The button copies the shipped action
 *   geometry (24px target, compensated margin) and shows on row hover because it
 *   sits inside the header's own actions container.
 * - **No Harness Client packages as modules.** React and ReactDOM come from the
 *   page's baseline module table; tooltip, dialog and notice are small local
 *   components styled with the theme tokens, so a DSH upgrade cannot break the
 *   entry by renaming a primitive's export or props.
 *
 * Hand-authored bundle: no build step, so components use
 * `React.createElement` and styling is one injected stylesheet.
 */

window.__ModuleLoader__.load({
  id: 'dsh-clear-workspace',
  factory: (require) => {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const module = { exports: {} }
    const exports = module.exports

    /** Locale namespace this plugin owns. */
    const NS = 'dsh.clearWorkspace'
    /** Conversations kept per Workspace; edit to change the retention rule. */
    const KEEP = 10
    /** The Workspace header row (ui-workspace keys it with the Workspace id). */
    const ROW_SELECTOR = '[data-row-key^="workspace:"]'
    const ROW_PREFIX = 'workspace:'
    /** The shipped "..." menu trigger inside a header's actions container. */
    const MENU_TRIGGER = '[data-context-menu-trigger]'
    /** Marker on the host element the button is portalled into. */
    const HOST_ATTR = 'data-dsh-clear-workspace'
    /** The injected stylesheet's id, so a reload cannot stack copies. */
    const STYLE_ID = 'dsh-clear-workspace/style.css'
    /** Tooltip dwell, matching the shipped row tooltips' delay. */
    const TOOLTIP_DELAY_MS = 500
    /** Matches ui-workspace's long notice hold, so undo stays reachable. */
    const TOAST_HOLD_MS = 6000

    const CSS = `
[${HOST_ATTR}]{display:contents}

.dsh-cw-button{
  flex:none;display:inline-flex;align-items:center;justify-content:center;
  width:24px;height:24px;margin:-4px;padding:0;border:none;border-radius:var(--dsw-radius-xs,4px);
  background:transparent;cursor:pointer;
  color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,#81858c));
}
.dsh-cw-button:hover{color:var(--dsw-alias-label-primary,#111)}
.dsh-cw-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:-2px}

.dsh-cw-tip{
  position:fixed;z-index:1100;width:max-content;max-width:min(216px,calc(100vw - 24px));
  box-sizing:border-box;padding:3px 7px;border-radius:var(--dsw-radius-sm,6px);pointer-events:none;
  background:var(--dsw-alias-tooltip-bg,#2f3237);color:var(--dsw-alias-tooltip-label,#fff);
  font-size:13px;line-height:20px;white-space:pre-line;overflow-wrap:break-word;
  transform:translateX(-100%);
}

.dsh-cw-modal{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px}
.dsh-cw-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.32));backdrop-filter:var(--dsw-mask-blur,blur(2px))}
.dsh-cw-dialog{
  position:relative;width:min(380px,100%);max-height:calc(100vh - 48px);overflow:auto;
  padding:0 0 24px;border:none;border-radius:var(--dsw-radius-panel,16px);
  background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#111);
  box-shadow:var(--dsw-elevation-prominent,0 18px 48px rgba(0,0,0,.26));
}
.dsh-cw-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px}
.dsh-cw-title{margin:0;font-size:16px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-primary,#111)}
.dsh-cw-desc{margin:0;padding:0 24px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary,#111)}
.dsh-cw-list{margin:16px 0 0;padding:0 24px 0 42px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#666)}
.dsh-cw-status{margin-top:12px;padding:0 24px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#666)}
.dsh-cw-error{margin-top:12px;padding:0 24px;font-size:13px;line-height:20px;color:var(--dsw-alias-state-error-primary,#c33)}
.dsh-cw-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:20px;padding:0 24px}
.dsh-cw-close{
  flex:none;display:inline-flex;align-items:center;justify-content:center;
  width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm,6px);
  background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary,#666);font-size:14px;line-height:1;
}
.dsh-cw-close:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05))}
.dsh-cw-close:disabled{opacity:.5;cursor:default}
.dsh-cw-btn{
  box-sizing:border-box;height:36px;padding:0 14px;border-radius:var(--dsw-radius-md,8px);
  font-size:14px;line-height:22px;cursor:pointer;border:.5px solid transparent;
  background:transparent;color:var(--dsw-alias-label-primary,#111);
  box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3,rgba(0,0,0,.2));
}
.dsh-cw-btn:hover:not(:disabled):not([aria-disabled=true]){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05))}
.dsh-cw-btn:disabled,.dsh-cw-btn[aria-disabled=true]{opacity:.5;cursor:default}
.dsh-cw-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:1px}
.dsh-cw-btn--danger:not(:disabled){color:var(--dsw-alias-state-error-primary,#c33)}

.dsh-cw-toast{
  position:fixed;top:40px;left:50%;transform:translateX(-50%);z-index:1100;
  display:flex;align-items:center;gap:10px;width:max-content;max-width:min(640px,calc(100vw - 48px));
  padding:12px 16px;border-radius:var(--dsw-radius-lg,12px);
  background:var(--dsw-alias-toast-bg,var(--dsw-alias-bg-overlay,#fff));
  color:var(--dsw-alias-toast-label,var(--dsw-alias-label-primary,#111));
  box-shadow:var(--dsw-shadow-lv3,0 8px 24px rgba(0,0,0,.18));font-size:14px;line-height:22px;
  pointer-events:none;
}
.dsh-cw-toast-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary,#81858c)}
.dsh-cw-toast[data-tone=success] .dsh-cw-toast-icon{color:var(--dsw-alias-state-success-primary,#2aa25a)}
.dsh-cw-toast-dot{width:8px;height:8px;border-radius:50%;background:currentColor}
.dsh-cw-toast-text{min-width:0}
.dsh-cw-toast-action{
  padding:0;border:none;background:none;cursor:pointer;font:inherit;pointer-events:auto;
  color:var(--dsw-alias-toast-action,var(--dsw-alias-brand-primary,#4d6bfe));
}
.dsh-cw-toast-action:hover{opacity:.8}
`

    const zh = {
      'button.label': '归档较早对话（保留最近 {keep} 个）',
      'confirm.title': '归档“{name}”的较早对话',
      'confirm.desc.one': '只归档，不删除。将归档 1 个较早的对话，保留最近 {keep} 个；归档后它会从侧边栏隐藏，可在“视图选项”里的“全部对话（显示已归档）”中恢复，或点提示条上的“撤销”。',
      'confirm.desc.other': '只归档，不删除。将归档 {n} 个较早的对话，保留最近 {keep} 个；归档后它们会从侧边栏隐藏，可在“视图选项”里的“全部对话（显示已归档）”中恢复，或点提示条上的“撤销”。',
      'confirm.skipPinned.one': '1 个已置顶的对话会保留',
      'confirm.skipPinned.other': '{n} 个已置顶的对话会保留',
      'confirm.skipRunning.one': '1 个正在运行的对话会保留',
      'confirm.skipRunning.other': '{n} 个正在运行的对话会保留',
      'confirm.openNote': '当前打开的对话也会被归档并关闭',
      'confirm.action.one': '归档 1 个',
      'confirm.action.other': '归档 {n} 个',
      'confirm.pending': '正在归档 {done}/{total}…',
      cancel: '取消',
      close: '关闭',
      'toast.empty.one': '“{name}”没有可归档的对话：共 1 个，最近 {keep} 个、已置顶和运行中的对话都会保留。',
      'toast.empty.other': '“{name}”没有可归档的对话：共 {total} 个，最近 {keep} 个、已置顶和运行中的对话都会保留。',
      'toast.done.one': '已归档 1 个对话',
      'toast.done.other': '已归档 {n} 个对话',
      'toast.partial.one': '已归档 1 个对话，{failed} 个失败',
      'toast.partial.other': '已归档 {n} 个对话，{failed} 个失败',
      'toast.failed.one': '1 个对话归档失败',
      'toast.failed.other': '{failed} 个对话归档失败',
      'toast.undo': '撤销',
      'toast.undone.one': '已恢复 1 个对话',
      'toast.undone.other': '已恢复 {n} 个对话',
    }
    const en = {
      'button.label': 'Archive older conversations, keeping the latest {keep}',
      'confirm.title': 'Archive older conversations in “{name}”',
      'confirm.desc.one': 'Archives only — nothing is deleted. Archive 1 older conversation and keep the latest {keep}; it leaves the sidebar and can be restored from View options → All conversations (show archived), or with Undo on the notice.',
      'confirm.desc.other': 'Archives only — nothing is deleted. Archive {n} older conversations and keep the latest {keep}; they leave the sidebar and can be found under View options → All conversations (show archived), or restored with Undo on the notice.',
      'confirm.skipPinned.one': '1 pinned conversation is kept',
      'confirm.skipPinned.other': '{n} pinned conversations are kept',
      'confirm.skipRunning.one': '1 running conversation is kept',
      'confirm.skipRunning.other': '{n} running conversations are kept',
      'confirm.openNote': 'The conversation you have open is archived and closed too',
      'confirm.action.one': 'Archive 1',
      'confirm.action.other': 'Archive {n}',
      'confirm.pending': 'Archiving {done}/{total}…',
      cancel: 'Cancel',
      close: 'Close',
      'toast.empty.one': 'Nothing to archive in “{name}”: 1 conversation, and the latest {keep} plus pinned and running conversations are kept.',
      'toast.empty.other': 'Nothing to archive in “{name}”: {total} conversations, and the latest {keep} plus pinned and running conversations are kept.',
      'toast.done.one': 'Archived 1 conversation',
      'toast.done.other': 'Archived {n} conversations',
      'toast.partial.one': 'Archived 1 conversation; {failed} could not be archived',
      'toast.partial.other': 'Archived {n} conversations; {failed} could not be archived',
      'toast.failed.one': '1 conversation could not be archived',
      'toast.failed.other': '{failed} conversations could not be archived',
      'toast.undo': 'Undo',
      'toast.undone.one': 'Restored 1 conversation',
      'toast.undone.other': 'Restored {n} conversations',
    }

    //#region pure helpers

    /**
     * Directory basename, accepting both separators.
     * @param path - Workspace path, possibly undefined.
     * @returns the last path segment, or an empty string.
     */
    function basename(path) {
      if (typeof path !== 'string' || path === '') return ''
      const trimmed = path.replace(/[\\/]+$/, '')
      const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
      return index === -1 ? trimmed : trimmed.slice(index + 1)
    }

    /**
     * Plural-form key for a count-bearing string (`base.one` or `base.other`).
     * @param base - dictionary key prefix.
     * @param n - count deciding the form.
     * @returns the exact dictionary key.
     */
    function countKey(base, n) {
      return `${base}.${n === 1 ? 'one' : 'other'}`
    }

    /**
     * Partition one Workspace's conversations the way the sidebar sees them.
     *
     * Membership is the Workspace's own `sessionIds`. Members are kept in
     * descending recency (`updatedAt`, the latest user prompt or steer); the
     * newest `keep` are retained and every older one becomes a target.
     * Subagent children, side conversations (hidden from the sidebar since DSH
     * 0.3.0), blanks and already-archived Sessions never count; pinned and
     * running ones are reported but never archived.
     * @param workspacesSnapshot - `workspaces.list` snapshot.
     * @param sessionsSnapshot - `sessions.list` snapshot.
     * @param workspaceId - the header's Workspace.
     * @param keep - conversations kept per Workspace.
     * @returns the plan, or null when the Workspace is no longer listed.
     */
    function planWorkspace(workspacesSnapshot, sessionsSnapshot, workspaceId, keep) {
      const items = workspacesSnapshot.items ?? []
      const workspace = items.find(item => item.workspaceId === workspaceId)
      if (workspace === undefined) return null
      const archived = new Set(workspacesSnapshot.archivedSessionIds ?? [])
      const pinned = new Set(workspacesSnapshot.pinnedSessionIds ?? [])
      const byId = sessionsSnapshot.byId ?? {}
      const ordinary = []
      const keptPinned = []
      const keptRunning = []
      for (const id of workspace.sessionIds ?? []) {
        const summary = byId[id]
        if (summary === undefined) continue
        if (summary.blank === true || summary.origin === 'subagent' || summary.origin === 'side') continue
        if (archived.has(id)) continue
        if (pinned.has(id)) {
          keptPinned.push(id)
          continue
        }
        if (summary.running === true) {
          keptRunning.push(id)
          continue
        }
        ordinary.push({
          id,
          updatedAt: Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0,
          mainView: (summary.retainedBy?.mainView ?? 0) > 0,
        })
      }
      ordinary.sort((a, b) => {
        if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt
        return a.id < b.id ? -1 : 1
      })
      const label = typeof workspace.title === 'string' && workspace.title !== ''
        ? workspace.title
        : basename(workspace.path)
      return {
        workspaceId,
        label,
        keep,
        pinned: keptPinned,
        running: keptRunning,
        total: ordinary.length + keptPinned.length + keptRunning.length,
        kept: ordinary.slice(0, keep).map(entry => entry.id),
        targets: ordinary.slice(keep).map(entry => entry.id),
        openInMain: ordinary.slice(keep).some(entry => entry.mainView),
      }
    }

    /** @returns whether two seat arrays are identical in order, host and content. */
    function sameSeats(prev, next) {
      if (prev.length !== next.length) return false
      for (let i = 0; i < prev.length; i += 1) {
        if (prev[i].workspaceId !== next[i].workspaceId) return false
        if (prev[i].host !== next[i].host) return false
      }
      return true
    }

    /** @returns the header rows currently rendered in the sidebar. */
    function workspaceRowElements() {
      const sidebar = document.querySelector('[data-slot="sidebar"]')
      const scope = sidebar ?? document
      return Array.from(scope.querySelectorAll(ROW_SELECTOR))
    }

    //#endregion

    //#region seat sync

    /**
     * Keep one host element just before each Workspace header's "..." trigger
     * and report the seats that have one.
     * @returns `{ workspaceId, host }[]` in sidebar order.
     */
    function useWorkspaceSeats() {
      const [seats, setSeats] = React.useState([])
      const hosts = React.useRef(new Map())

      React.useEffect(() => {
        let frame = 0
        const sync = () => {
          frame = 0
          const next = []
          const seen = new Set()
          for (const row of workspaceRowElements()) {
            const key = row.getAttribute('data-row-key') ?? ''
            if (!key.startsWith(ROW_PREFIX)) continue
            const workspaceId = key.slice(ROW_PREFIX.length)
            if (workspaceId === '' || seen.has(workspaceId)) continue
            const trigger = row.querySelector(MENU_TRIGGER)
            if (trigger === null) continue
            const actions = Array.from(row.children).find(child => child !== trigger && child.contains(trigger))
            if (actions === undefined) continue
            let anchor = trigger
            while (anchor !== null && anchor.parentElement !== actions) {
              anchor = anchor.parentElement
            }
            if (anchor === null) continue
            let host = hosts.current.get(workspaceId)
            if (host === undefined) {
              host = document.createElement('span')
              host.setAttribute(HOST_ATTR, '')
              hosts.current.set(workspaceId, host)
            }
            if (host.parentElement !== actions || host.nextElementSibling !== anchor) {
              actions.insertBefore(host, anchor)
            }
            seen.add(workspaceId)
            next.push({ workspaceId, host })
          }
          for (const [workspaceId, host] of hosts.current) {
            if (seen.has(workspaceId)) continue
            host.remove()
            hosts.current.delete(workspaceId)
          }
          setSeats(prev => (sameSeats(prev, next) ? prev : next))
        }
        const schedule = () => {
          if (frame === 0) frame = requestAnimationFrame(sync)
        }
        const observer = new MutationObserver(schedule)
        observer.observe(document.body, { childList: true, subtree: true })
        sync()
        return () => {
          observer.disconnect()
          if (frame !== 0) cancelAnimationFrame(frame)
          for (const host of hosts.current.values()) host.remove()
          hosts.current.clear()
        }
      }, [])

      return seats
    }

    //#endregion

    //#region components

    /** Archive-box glyph at the shipped header metrics (16px box, 1px stroke). */
    function ArchiveGlyph() {
      return h(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M2.4 3.6h11.2v2.4H2.4z' }),
        h('path', { d: 'M3.6 6v7.2h8.8V6' }),
        h('path', { d: 'M6.2 8.4h3.6' }),
        h('path', { d: 'M8 10.4v1.8' }),
        h('path', { d: 'M7 11.6 8 12.6l1-1' }),
      )
    }

    /**
     * The header button: one icon, an accessible label, a local tooltip, and no
     * propagation into the header's expand toggle.
     * @param props - localized label and the press handler.
     */
    function ClearButton({ label, onClick }) {
      const [tip, setTip] = React.useState(null)
      const delayed = React.useRef(0)
      const button = React.useRef(null)
      const hide = () => {
        if (delayed.current !== 0) {
          window.clearTimeout(delayed.current)
          delayed.current = 0
        }
        setTip(null)
      }
      const show = () => {
        if (delayed.current !== 0) return
        delayed.current = window.setTimeout(() => {
          delayed.current = 0
          const node = button.current
          if (node === null) return
          const rect = node.getBoundingClientRect()
          setTip({
            left: Math.min(rect.right, window.innerWidth - 8),
            top: rect.bottom + 6,
            maxWidth: Math.max(96, Math.min(216, rect.right - 8)),
          })
        }, TOOLTIP_DELAY_MS)
      }
      React.useEffect(() => () => {
        if (delayed.current !== 0) window.clearTimeout(delayed.current)
      }, [])
      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            ref: button,
            type: 'button',
            className: 'dsh-cw-button',
            'aria-label': label,
            onPointerEnter: show,
            onPointerLeave: hide,
            onFocus: show,
            onBlur: hide,
            onPointerDown: (event) => event.stopPropagation(),
            onClick: (event) => {
              event.stopPropagation()
              hide()
              onClick()
            },
          },
          h(ArchiveGlyph),
        ),
        tip !== null && ReactDOM.createPortal(
          h('div', { className: 'dsh-cw-tip', role: 'tooltip', style: tip }, label),
          document.body,
        ),
      )
    }

    /**
     * Minimal modal: mask press and Escape dismiss, initial focus on the safe
     * action, Tab cycles inside, and focus returns to the invoking control.
     * @param props - copy, dismissal, body and footer.
     */
    function Dialog({ title, description, closeLabel, onClose, footer, children, dismissDisabled = false }) {
      const ref = React.useRef(null)
      const close = React.useRef(onClose)
      close.current = onClose
      React.useEffect(() => {
        const dialog = ref.current
        const previous = document.activeElement
        const initial = dialog?.querySelector('[data-dsh-cw-initial]')
        if (initial instanceof HTMLElement) initial.focus({ preventScroll: true })
        else if (dialog instanceof HTMLElement) dialog.focus({ preventScroll: true })
        const focusables = () => dialog === null
          ? []
          : Array.from(dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
            .filter(element => !(element instanceof HTMLButtonElement && element.disabled))
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close.current()
            return
          }
          if (event.key !== 'Tab') return
          const items = focusables()
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
        }
      }, [])
      return ReactDOM.createPortal(
        h(
          'div',
          { className: 'dsh-cw-modal' },
          h('div', { className: 'dsh-cw-mask', 'aria-hidden': 'true', onClick: onClose }),
          h(
            'div',
            {
              ref,
              className: 'dsh-cw-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': title,
              tabIndex: -1,
            },
            h('div', { className: 'dsh-cw-head' },
              h('h2', { className: 'dsh-cw-title' }, title),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-cw-close',
                  'aria-label': closeLabel,
                  disabled: dismissDisabled,
                  onClick: onClose,
                },
                '\u2715',
              ),
            ),
            description !== undefined && h('p', { className: 'dsh-cw-desc' }, description),
            children,
            h('div', { className: 'dsh-cw-footer' }, footer),
          ),
        ),
        document.body,
      )
    }

    /** Confirmation, progress and failure for one clear request. */
    function ClearDialog({ plan, run, onClose, t }) {
      const [progress, setProgress] = React.useState(null)
      const [error, setError] = React.useState(null)
      const busy = progress !== null
      const close = () => {
        if (!busy) onClose()
      }
      const confirm = () => {
        if (busy) return
        setError(null)
        setProgress(0)
        run(plan.targets, setProgress).catch((reason) => {
          setProgress(null)
          setError(reason instanceof Error ? reason.message : String(reason))
        })
      }
      const notes = []
      if (plan.pinned.length > 0) {
        notes.push(t(countKey('confirm.skipPinned', plan.pinned.length), { n: plan.pinned.length }))
      }
      if (plan.running.length > 0) {
        notes.push(t(countKey('confirm.skipRunning', plan.running.length), { n: plan.running.length }))
      }
      if (plan.openInMain) notes.push(t('confirm.openNote'))
      return h(
        Dialog,
        {
          title: t('confirm.title', { name: plan.label }),
          description: t(countKey('confirm.desc', plan.targets.length), { n: plan.targets.length, keep: plan.keep }),
          closeLabel: t('close'),
          onClose: close,
          dismissDisabled: busy,
          footer: h(
            React.Fragment,
            null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-cw-btn',
                'aria-disabled': busy ? 'true' : undefined,
                'data-dsh-cw-initial': '',
                onClick: close,
              },
              t('cancel'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-cw-btn dsh-cw-btn--danger',
                'aria-disabled': busy ? 'true' : undefined,
                onClick: confirm,
              },
              t(countKey('confirm.action', plan.targets.length), { n: plan.targets.length }),
            ),
          ),
        },
        notes.length > 0 && h(
          'ul',
          { className: 'dsh-cw-list' },
          notes.map(note => h('li', { key: note }, note)),
        ),
        busy && h(
          'div',
          { className: 'dsh-cw-status', role: 'status' },
          t('confirm.pending', { done: progress, total: plan.targets.length }),
        ),
        error !== null && h('div', { className: 'dsh-cw-error', role: 'alert' }, error),
      )
    }

    /** Transient top notice; the undo action rides in the same line. */
    function Notice({ text, tone, action, onDone }) {
      const done = React.useRef(onDone)
      done.current = onDone
      React.useEffect(() => {
        const timer = window.setTimeout(() => done.current(), TOAST_HOLD_MS)
        return () => window.clearTimeout(timer)
      }, [])
      return ReactDOM.createPortal(
        h(
          'div',
          { className: 'dsh-cw-toast', role: 'alert', 'data-tone': tone ?? 'info' },
          h(
            'span',
            { className: 'dsh-cw-toast-icon', 'aria-hidden': 'true' },
            tone === 'success'
              ? h(
                'svg',
                {
                  width: 14,
                  height: 14,
                  viewBox: '0 0 16 16',
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 1.5,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                },
                h('path', { d: 'M3.4 8.4 6.5 11.5 12.6 4.5' }),
              )
              : h('span', { className: 'dsh-cw-toast-dot' }),
          ),
          h('span', { className: 'dsh-cw-toast-text' }, text),
          action !== undefined && h(
            'button',
            { type: 'button', className: 'dsh-cw-toast-action', onClick: action.onClick },
            action.label,
          ),
        ),
        document.body,
      )
    }

    /**
     * The `shell.overlay` entry: owns every header seat, the confirmation and
     * the notice. Always mounted, so the buttons follow the sidebar everywhere.
     */
    function ClearWorkspace({ readPlan, archiveAll, unarchiveAll, t }) {
      const seats = useWorkspaceSeats()
      const [plan, setPlan] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const seq = React.useRef(0)
      const notify = (next) => setNotice({ ...next, seq: ++seq.current })

      const open = (workspaceId) => {
        const next = readPlan(workspaceId)
        if (next === null) return
        if (next.targets.length === 0) {
          notify({ kind: 'empty', label: next.label, keep: next.keep, total: next.total })
        } else {
          setPlan(next)
        }
      }
      const run = async (targets, onProgress) => {
        const result = await archiveAll(targets, onProgress)
        setPlan(null)
        notify({ kind: 'done', ...result })
      }
      const undo = (ids) => {
        setNotice(null)
        unarchiveAll(ids).then(restored => notify({ kind: 'undone', n: restored }))
      }

      let noticeNode = null
      if (notice !== null) {
        let text
        let tone
        let action
        if (notice.kind === 'done' && notice.archived.length > 0) {
          text = notice.failed === 0
            ? t(countKey('toast.done', notice.archived.length), { n: notice.archived.length })
            : t(countKey('toast.partial', notice.archived.length), {
              n: notice.archived.length,
              failed: notice.failed,
            })
          tone = notice.failed === 0 ? 'success' : 'info'
          action = { label: t('toast.undo'), onClick: () => undo(notice.archived) }
        } else if (notice.kind === 'done') {
          text = t(countKey('toast.failed', notice.failed), { failed: notice.failed })
        } else if (notice.kind === 'undone') {
          text = t(countKey('toast.undone', notice.n), { n: notice.n })
          tone = 'success'
        } else {
          text = t(countKey('toast.empty', notice.total), {
            name: notice.label,
            total: notice.total,
            keep: notice.keep,
          })
        }
        noticeNode = h(Notice, {
          key: notice.seq,
          text,
          tone,
          action,
          onDone: () => setNotice(null),
        })
      }

      return h(
        React.Fragment,
        null,
        seats.map(seat => ReactDOM.createPortal(
          h(ClearButton, {
            label: t('button.label', { keep: KEEP }),
            onClick: () => open(seat.workspaceId),
          }),
          seat.host,
          seat.workspaceId,
        )),
        plan !== null && h(ClearDialog, {
          plan,
          run,
          onClose: () => setPlan(null),
          t,
        }),
        noticeNode,
      )
    }

    //#endregion

    /** Inject the stylesheet once; the disposer removes this effect's own tag. */
    function ensureStyles() {
      if (typeof document === 'undefined') return undefined
      if (document.querySelector(`style[data-plugin-css=${JSON.stringify(STYLE_ID)}]`) !== null) return undefined
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-clear-workspace'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => tag.remove()
    }

    /**
     * Register the dictionaries and the overlay entry.
     * @param ctx - client plugin context.
     */
    function apply(ctx) {
      const workspaces = ctx.get('workspaces')
      const sessions = ctx.get('sessions')
      ctx.effect(ensureStyles, 'clear-workspace: stylesheet')
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'clear-workspace: dictionaries')

      /** Archive through ui-workspace when present, so the main view is released. */
      const archiveOne = (id) => {
        const uiWorkspace = ctx.get('uiWorkspace')
        return uiWorkspace != null ? uiWorkspace.archiveSession(id) : workspaces.archiveSession(id)
      }
      const injectProps = () => ({
        readPlan: workspaceId => planWorkspace(
          workspaces.list.getSnapshot(),
          sessions.list.getSnapshot(),
          workspaceId,
          KEEP,
        ),
        archiveAll: async (ids, onProgress) => {
          const archived = []
          let failed = 0
          for (const id of ids) {
            try {
              await archiveOne(id)
              archived.push(id)
            } catch (reason) {
              failed += 1
              console.warn('[dsh-clear-workspace] archive rejected:', id, reason)
            }
            onProgress(archived.length + failed)
          }
          return { archived, failed }
        },
        unarchiveAll: async (ids) => {
          let restored = 0
          for (const id of ids) {
            try {
              await workspaces.unarchiveSession(id)
              restored += 1
            } catch (reason) {
              console.warn('[dsh-clear-workspace] unarchive rejected:', id, reason)
            }
          }
          return restored
        },
      })
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          { name: 'shell.overlay', id: 'dsh-clear-workspace', order: 60, locale: NS, inject: injectProps },
          ClearWorkspace,
        ),
      )
    }

    exports.apply = apply
    exports.inject = ['slots', 'locale', 'workspaces', 'sessions']
    /** Seam for the offline check. */
    exports.__test = {
      NS, KEEP, CSS, zh, en, basename, planWorkspace, sameSeats,
      ClearButton, ClearDialog, Dialog, Notice, ClearWorkspace,
    }
    return module.exports
  },
})
