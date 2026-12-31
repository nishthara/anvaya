export type Param = `$${number}`
/** What time it is for letters, as SQL. */
export type Now = Param | '(select now from clock)'

/** Whoever is looking, as SQL: a parameter of the query, or a column of what it is about. */
export type Viewer = Param | 'memory.owner_id' | 'beside.person_id' | 'other.id' | 'watcher.id' | 'lifting.by_id'
