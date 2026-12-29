/**
 * Clears all conversation and memory data while keeping circles, members, and accounts.
 * Run with: node scripts/clear-conversations.mjs
 * Stop the API server before running this.
 */

import { PGlite } from '@electric-sql/pglite'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PROJECT = resolve(fileURLToPath(import.meta.url), '../../')
const DB_PATH = join(PROJECT, '.data', 'database')

console.log(`Opening database at ${DB_PATH} …`)
const db = await PGlite.create(DB_PATH)

await db.transaction(async (tx) => {
  // Order matters: children before parents (FK constraints)
  await tx.exec(`
    delete from memory_thing;
    delete from memory_circle;
    delete from memory;
    delete from heard;
    delete from kept_word;
    delete from show_choice;
    delete from derived;
    delete from turn;
    delete from link;
    delete from thread;
    delete from media;
    delete from job;
    delete from event;
  `)
})

console.log('Done. Conversations, turns, memories, and media cleared.')
console.log('Circles, members, and accounts are untouched.')

await db.close()
