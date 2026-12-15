// Offline logic check for dsh-clear-workspace's retention planner.
// Loads the browser bundle's factory with a captured ModuleLoader and a stub
// `require`, then exercises the pure helpers. No DOM or React rendering.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
let registration
const window = {
  __ModuleLoader__: {
    load(value) {
      registration = value
    },
  },
}
const sandbox = { window, console }
vm.createContext(sandbox)
vm.runInContext(source, sandbox)

assert.equal(registration.id, 'dsh-clear-workspace')
const exports = registration.factory(() => ({}))
const { planWorkspace, basename, KEEP } = exports.__test

assert.equal(KEEP, 10)

function session(id, updatedAt, extra = {}) {
  return { id, updatedAt, running: false, blank: false, ...extra }
}

function workspace(ids, extra = {}) {
  return {
    workspaceId: 'ws_1',
    path: '/Users/winniesi/Developer/demo',
    title: 'demo',
    sessionIds: ids,
    ...extra,
  }
}

function snapshotFor(items, extra = {}) {
  return { items, archivedSessionIds: [], pinnedSessionIds: [], ...extra }
}

function sessionsFor(rows) {
  return { ids: rows.map(row => row.id), byId: Object.fromEntries(rows.map(row => [row.id, row])) }
}

// 12 ordinary conversations: the two oldest become targets.
{
  const rows = Array.from({ length: 12 }, (_, index) => session(`s${String(index).padStart(2, '0')}`, 1000 + index))
  const plan = planWorkspace(snapshotFor([workspace(rows.map(r => r.id))]), sessionsFor(rows), 'ws_1', 10)
  assert.equal(plan.label, 'demo')
  assert.equal(plan.total, 12)
  assert.deepEqual([...plan.targets], ['s01', 's00'])
  assert.equal(plan.kept.length, 10)
  assert.deepEqual(plan.kept[0], 's11')
  assert.equal(plan.pinned.length, 0)
  assert.equal(plan.running.length, 0)
}

// Exactly 10 conversations: nothing to archive.
{
  const rows = Array.from({ length: 10 }, (_, index) => session(`s${index}`, index))
  const plan = planWorkspace(snapshotFor([workspace(rows.map(r => r.id))]), sessionsFor(rows), 'ws_1', 10)
  assert.deepEqual([...plan.targets], [])
  assert.equal(plan.total, 10)
}

// Pinned, running, blank, subagent, side and archived members never become targets.
{
  const rows = [
    session('keep-newest', 200),
    ...Array.from({ length: 9 }, (_, index) => session(`mid${index}`, 100 - index)),
    session('old-plain', 10),
    session('old-pinned', 5),
    session('old-running', 4, { running: true }),
    session('old-blank', 3, { blank: true }),
    session('old-subagent', 2, { origin: 'subagent' }),
    session('old-side', 2, { origin: 'side' }),
    session('old-archived', 1),
  ]
  const plan = planWorkspace(
    snapshotFor([workspace(rows.map(r => r.id))], {
      archivedSessionIds: ['old-archived'],
      pinnedSessionIds: ['old-pinned'],
    }),
    sessionsFor(rows),
    'ws_1',
    10,
  )
  assert.deepEqual([...plan.targets], ['old-plain'])
  assert.deepEqual([...plan.pinned], ['old-pinned'])
  assert.deepEqual([...plan.running], ['old-running'])
  assert.equal(plan.total, 13)
}

// Recency tie-break is the session id, mirroring ui-workspace.
{
  const rows = [0, 1, 2].map(index => session(`s${index}`, 50))
  const plan = planWorkspace(snapshotFor([workspace(rows.map(r => r.id))]), sessionsFor(rows), 'ws_1', 1)
  assert.deepEqual([...plan.targets], ['s1', 's2'])
  assert.deepEqual([...plan.kept], ['s0'])
}

// A vanished Workspace plans nothing.
{
  const plan = planWorkspace(snapshotFor([]), sessionsFor([]), 'ws_missing', 10)
  assert.equal(plan, null)
}

// Title falls back to the directory basename.
{
  const plan = planWorkspace(
    snapshotFor([workspace(['a'], { title: '', path: '/Users/me/code/some project/' })]),
    sessionsFor([session('a', 1)]),
    'ws_1',
    10,
  )
  assert.equal(plan.label, 'some project')
  assert.equal(basename('C:\\work\\demo'), 'demo')
  assert.equal(basename(''), '')
}

console.log('dsh-clear-workspace: logic check passed')
