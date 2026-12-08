/**
 * dsh-clear-workspace host half.
 *
 * The plugin is browser-side: it adds a button to every Workspace header in the
 * sidebar and archives conversations through the existing Workspace controller.
 * This module exists only because a Loader row must resolve to a plugin; the
 * client bundle is reached through `package.json`'s `dsh.client` declaration.
 *
 * @module dsh-clear-workspace
 */

/** Plugin name shown in the Loader inventory. */
export const name = 'dsh-clear-workspace'

/** No services: the host half owns no state. */
export const inject = []

/** No host-side behavior; the browser half does the work. */
export function apply() {}
