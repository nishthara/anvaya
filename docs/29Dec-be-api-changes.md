# BE/API changes — 29 Dec

Changes made directly across shared, api, and web on 29 Dec. BE team: please review before merging to main.

The OpenAPI spec (`docs/openapi.json`) has been regenerated with `npm run openapi` to reflect all contract changes.

---

## 1. `MemoryCard` now includes `threadId`

### What changed

**`shared/src/timeline.ts`**

New field added to the `MemoryCard` Zod schema:

```ts
/** The thread this memory was saved from, if it was saved from a story. */
threadId: ThreadId.nullable(),
```

`MemoryCard` is used in two places:

- As the `memory` field of `Entry` (returned by timeline endpoints)
- As the response body of list-memories endpoints

**`api/src/core/memories/reading.ts`**

The `readMemories` SQL query now includes a correlated subquery to populate `threadId`:

```sql
(select thread.id from memory_thing
   join turn on turn.id = memory_thing.turn_id
   join thread on thread.id = turn.thread_id
  where memory_thing.memory_id = memory.id
  limit 1) as "threadId"
```

The subquery picks the `thread.id` for the first turn linked to the memory via `memory_thing` **that the viewer may hear**. Turns the viewer cannot yet hear (e.g. a story awaiting speaker confirmation) are excluded. Memories not linked to any visible turn return `null`.

### Affected endpoints

| Method | Path                             | Response type                                               |
| ------ | -------------------------------- | ----------------------------------------------------------- |
| `GET`  | `/v1/memories`                   | `{ items: MemoryCard[] }`                                   |
| `GET`  | `/v1/circles/:circleId/memories` | `{ items: MemoryCard[] }`                                   |
| `GET`  | `/v1/me/timeline`                | `Entry[]` where each `entry.memory` is `MemoryCard \| null` |

The full `Memory` object (returned by `GET /v1/memories/:memoryId`) also inherits `threadId` via `MemoryCard.extend(...)`.

### OpenAPI schema change

`threadId` was added to the `MemoryCard` and `Memory` component schemas in `docs/openapi.json`. Both now list `threadId` as a required field (nullable).

### Why

The home page calendar shows saved memories as clickable cards. Previously there was no way to navigate from a memory card back to its conversation thread because `MemoryCard` did not carry the thread ID. The frontend now uses `entry.memory.threadId` as a fallback navigation target when `entry.turn` is null.

### Contract impact

**Additive** — `threadId` is a new nullable field. Existing consumers that ignore unknown fields (mobile apps, other web clients) are unaffected. The field is `null` for memories not linked to any turn.

---

## 2. Home page no longer calls `seeNews`

**File changed:** `web/src/navigation/open-page.ts`

**No backend change.**

The home page now fetches unanswered threads via `GET /v1/circles/:circleId/threads?waiting=true` for each circle, replacing the previous call to `seeNews`. The `seeNews` endpoint still exists and is used elsewhere.

---

## 3. New `renameMemory` endpoint

**`PATCH /v1/memories/:memoryId`** — renames a memory without changing its things, sharing, or dates.

### Request

```json
{ "title": "Pongal at grandmother's" }
```

### Response (200)

The updated `Memory` object (same shape as `createMemory` and `changeMemory`).

### Access

Same as `changeMemory`: signed in, and the memory must belong to you.

### Why

The existing `changeMemory` (`PUT`) is a full replacement — the caller must supply all things, circles, and dates. For a simple title change that is awkward and risky (easy to accidentally drop items). The new `PATCH` takes only `title` and leaves everything else untouched.

### OpenAPI

The endpoint appears in `docs/openapi.json` as `PATCH /memories/{memoryId}`.

---

## 4. Home page timeline includes all entry kinds

**File changed:** `web/src/navigation/open-page.ts`

**No backend change.**

Previously the home calendar filtered the timeline to show only `memory` and `post` entries. It now passes all `Entry` kinds to the calendar component. `story`, `question`, and `reply` entries carry `entry.turn.threadId` and are clickable on the calendar. No change to any backend query or response schema.
