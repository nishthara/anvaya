export type Param = `$${number}`
/** What time it is for letters, as SQL. */
export type Now = Param | '(select now from clock)'

/** Whoever is looking, as SQL: a parameter of the query, or a column of what it is about. */
export type Viewer = Param | 'memory.owner_id' | 'beside.person_id' | 'other.id' | 'watcher.id' | 'lifting.by_id'

/**
 * For a rule that finds everything one person may see, as SQL: where the viewer comes with each row, only this one thing.
 * Else it would find all of theirs again for every row. Asked for one person, it finds them all once.
 */
export const onlyThis = (viewer: Viewer, found: string, thing: string) =>
  viewer.startsWith('$') ? '' : ` and ${found} = ${thing}`
