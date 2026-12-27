/** SQL over either table, for the contract's Happened. Null when nobody knows. */
export const happened = (table: 'post' | 'memory') =>
  `case when ${table}.happened_year is not null then json_strip_nulls(json_build_object(
    'year', ${table}.happened_year, 'month', ${table}.happened_month, 'day', ${table}.happened_day)) end`

/** The same as a number to sort by. "1974" comes before "June 1974", which comes before "2 June 1974". */
export const happenedOn = (table: 'post' | 'memory') =>
  `${table}.happened_year * 10000 + coalesce(${table}.happened_month, 0) * 100 + coalesce(${table}.happened_day, 0)`
