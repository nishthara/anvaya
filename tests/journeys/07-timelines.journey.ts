import { expect } from 'vitest'
import { appaTells, posts, shares, theRamans, writes } from './support/doings'
import { journey } from './support/journey'
import type { Person } from './support/person'

journey(
  'Everything in its order, on the family’s timeline and on one’s own',
  { rules: ['13.1', '13.2', '13.4', '13.5', '13.6'] },
  async (all) => {
    const { say, place, onlyTheseSee } = all
    const family = await theRamans(all)
    const { arjun, meera, ravi, nila, vikram, circle } = family
    const cousins = await meera.does('startCircle', { name: 'Cousins' })
    const onCircle = async (person: Person, more: { order?: 'happened' } = {}) => {
      const { items } = await person.does('seeCircleTimeline', { circleId: circle.id, ...more })
      return items.map(({ kind, post }) => post?.text ?? kind)
    }

    say('The family posts, Appa tells, and Meera has a second circle and a diary.')
    await posts(arjun, 'The new roof', [circle], { happened: { year: 2010 } })
    await posts(ravi, 'The old roof', [circle], { happened: { year: 1974, month: 6 } })
    await posts(arjun, 'Nobody knows when', [circle])
    await appaTells(all, family)
    await posts(meera, 'Only the cousins', [cousins])
    const diary = await posts(meera, 'Dear diary')

    say(
      'The circle shows what came last first, and Appa’s story with its question as one. By when it happened, only what somebody could date.',
    )
    const newest = ['question', 'Nobody knows when', 'The old roof', 'The new roof']
    await place.eventually(async () => {
      expect(await onCircle(ravi)).toEqual(newest)
    })
    expect(await onCircle(meera)).toEqual(newest)
    expect((await onCircle(ravi, { order: 'happened' })).filter((what) => what.includes('roof'))).toEqual([
      'The new roof',
      'The old roof',
    ])

    say(
      'Meera’s own brings both circles and her diary together, two at a time, with nothing missing and nothing twice.',
    )
    const pages: string[] = []
    let before: string | undefined
    do {
      const { items, next } = await meera.does('seeTimeline', { limit: 2, ...(before !== undefined && { before }) })
      pages.push(...items.map(({ kind, post }) => post?.text ?? kind))
      before = next ?? undefined
      if (pages.length === 2) await posts(ravi, 'Came while she was reading', [circle])
    } while (before !== undefined)
    expect(pages).toEqual(['Dear diary', 'Only the cousins', ...newest])
    await onlyTheseSee({ kind: 'post', id: diary.id }, [meera])

    say('A letter between two is on their two timelines, and never on that of the circle.')
    const letter = await writes(arjun, circle, meera, { text: 'Between us' })
    await onlyTheseSee({ kind: 'letter', id: letter.id }, [arjun, meera])

    say('Those who aren’t in the family find nothing of it, not even that there is a timeline.')
    for (const somebody of [nila, vikram]) {
      await somebody.cannot('seeCircleTimeline', { circleId: circle.id })
      expect((await somebody.does('seeTimeline')).items).toEqual([])
    }

    say('Arjun takes Ravi out. All of it is gone from Ravi’s timeline at once, except what he wrote himself.')
    await arjun.does('removeMember', { circleId: circle.id, personId: ravi.id })
    await ravi.cannot('seeCircleTimeline', { circleId: circle.id })
    const left = (await ravi.does('seeTimeline')).items.map(({ from }) => from.personId)
    expect(left.filter((id) => id !== ravi.id)).toEqual([])
  },
)

journey(
  'Meera keeps something for herself, and nobody learns of it',
  { rules: ['13.12', '13.13', '13.14', '13.15'] },
  async (all) => {
    const { say, place, onlyTheseSee } = all
    const { arjun, meera, ravi, nila, circle } = await theRamans(all)
    const justMeOf = async (person: Person) =>
      (await person.does('seeTimeline', { justMe: true })).items.map(({ post }) => post?.text)

    say('Arjun posts about the rain, and Meera writes in her journal. Only her journal is in her Just me.')
    const rain = await posts(arjun, 'Rain, at last', [circle])
    await place.eventually(() => meera.does('seePost', { postId: rain.id }))
    const journal = await posts(meera, 'Dear diary')
    expect(await justMeOf(meera)).toEqual(['Dear diary'])

    say('Nila can’t see the post, so she can’t add it either.')
    const what = { kind: 'post', id: rain.id } as const
    await nila.cannot('addToJustMe', { what })

    say('Meera adds it. Arjun sees his post just as before, and nothing in his own Just me.')
    const before = await arjun.does('seePost', { postId: rain.id })
    await meera.does('addToJustMe', { what })
    expect(await justMeOf(meera)).toEqual(['Rain, at last', 'Dear diary'])
    expect((await meera.does('seePost', { postId: rain.id })).inJustMe).toBe(true)
    expect(await arjun.does('seePost', { postId: rain.id })).toEqual(before)
    expect(await justMeOf(arjun)).toEqual([])

    say(
      'She shares the page of her journal, and it stays with her as well. Then she takes it out, and only the family has it.',
    )
    await shares(meera, { postId: journal.id }, circle)
    expect(await justMeOf(meera)).toEqual(['Rain, at last', 'Dear diary'])
    await onlyTheseSee({ kind: 'post', id: journal.id }, [arjun, meera, ravi])
    await meera.does('takeOutOfJustMe', { kind: 'post', id: journal.id })
    expect(await justMeOf(meera)).toEqual(['Rain, at last'])

    say('Arjun takes his post back. It is gone from her Just me at once.')
    await arjun.does('unsharePost', { postId: rain.id, circleId: circle.id })
    expect(await justMeOf(meera)).toEqual([])
  },
)
